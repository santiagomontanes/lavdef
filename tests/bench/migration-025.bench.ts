/**
 * Medición de las migraciones 025/026 y del primer ciclo de sincronización
 * sobre una base grande. NO corre con `npm run test:sync`.
 *
 *   npx vitest run --config vitest.bench.config.ts
 *
 * Necesita Docker: un MySQL 8.0 en 127.0.0.1:33307 (contenedor
 * lavasuite-bench, root/bench) y la imagen postgres:17 para medir el tamaño
 * en la nube. Borra y recrea las bases bench_*. Variables opcionales:
 * BENCH_DB_HOST/PORT/USER/PASSWORD, BENCH_OUT_DIR.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import zlib from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import mysql from 'mysql2/promise';
import { sql } from 'kysely';
import { describe, it } from 'vitest';
import { createDb } from '../../src/backend/db/connection';
import { runMigrations } from '../../src/backend/db/migrator';
import { runSyncCycle } from '../../src/main/services/cloud-sync/sync-engine';
import { SYNC_TABLES } from '../../src/main/services/cloud-sync/tables';
import type { SyncPushClient, SyncPushRequest } from '../../src/main/services/cloud-sync/types';

const SIZES = { clients: 20_000, orders: 100_000, itemsPerOrder: 3, paymentsPerOrder: 1, auditLogs: 500_000 };

const base = {
  host: process.env.BENCH_DB_HOST ?? '127.0.0.1',
  port: Number(process.env.BENCH_DB_PORT ?? 33307),
  user: process.env.BENCH_DB_USER ?? 'root',
  password: process.env.BENCH_DB_PASSWORD ?? 'bench'
};

const OUT_DIR = process.env.BENCH_OUT_DIR ?? path.join(os.tmpdir(), 'lavasuite-bench-out');
const repoMigrations = path.resolve(__dirname, '../../src/backend/db/migrations');
const allFiles = fs.readdirSync(repoMigrations).filter((f) => f.endsWith('.sql')).sort();

/** Raíz falsa de la app con solo las migraciones hasta `last` (inclusive). */
const migrationsRootUpTo = (last: string) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lavasuite-bench-'));
  const dir = path.join(root, 'src', 'backend', 'db', 'migrations');
  fs.mkdirSync(dir, { recursive: true });
  for (const file of allFiles.filter((f) => f <= last)) fs.copyFileSync(path.join(repoMigrations, file), path.join(dir, file));
  return root;
};

const useMigrationsUpTo = (last: string) => {
  const root = migrationsRootUpTo(last);
  (app as unknown as { getAppPath: () => string }).getAppPath = () => root;
};

const log = (...args: unknown[]) => console.log('[bench]', ...args);
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

const admin = () => mysql.createConnection({ ...base, multipleStatements: true });

const recreate = async (name: string) => {
  const conn = await admin();
  await conn.query(`DROP DATABASE IF EXISTS ${name}; CREATE DATABASE ${name} CHARACTER SET utf8mb4`);
  await conn.end();
};

const seed = async (name: string) => {
  const conn = await mysql.createConnection({ ...base, database: name, multipleStatements: true });
  const t0 = Date.now();
  await conn.query(`
    SET SESSION cte_max_recursion_depth = 1000000;
    DROP TABLE IF EXISTS bench_numbers;
    CREATE TABLE bench_numbers (n INT PRIMARY KEY);
    INSERT INTO bench_numbers (n)
      WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < ${SIZES.auditLogs})
      SELECT n FROM seq;
  `);
  await conn.query(`
    INSERT INTO clients (code, first_name, last_name, phone, email, address, notes, created_at)
    SELECT CONCAT('C', n),
           ELT(1 + n MOD 12, 'María', 'José', 'Luz Ángela', 'Carlos', 'Diana', 'Andrés', 'Paola', 'Jorge', 'Sandra', 'Luis', 'Claudia', 'Felipe'),
           CONCAT(ELT(1 + (n DIV 12) MOD 10, 'Gómez', 'Rodríguez', 'Martínez', 'López', 'García', 'Hernández', 'Pérez', 'Sánchez', 'Ramírez', 'Torres'), ' ',
                  ELT(1 + (n DIV 120) MOD 8, 'Díaz', 'Moreno', 'Rojas', 'Vargas', 'Castro', 'Ortiz', 'Muñoz', 'Suárez')),
           CONCAT('3', LPAD(FLOOR(RAND(n) * 999999999), 9, '0')),
           IF(n MOD 3 = 0, CONCAT(LOWER(SUBSTRING(MD5(n), 1, 8)), '@correo.co'), NULL),
           CONCAT(ELT(1 + n MOD 4, 'Calle ', 'Carrera ', 'Diagonal ', 'Avenida '), 1 + FLOOR(RAND(n + 7) * 150), ' # ', 1 + FLOOR(RAND(n + 9) * 99), '-', 1 + FLOOR(RAND(n + 3) * 99)),
           IF(n MOD 5 = 0, 'Cliente frecuente, avisar por WhatsApp', NULL),
           NOW() - INTERVAL (n MOD 900) DAY
    FROM bench_numbers WHERE n <= ${SIZES.clients};
  `);
  await conn.query(`
    INSERT INTO orders (order_number, client_id, status_id, notes, subtotal, discount_total, total, paid_total,
                        balance_due, due_date, created_at)
    SELECT CONCAT('ORD-', LPAD(n, 7, '0')), 1 + (n MOD ${SIZES.clients}),
           (SELECT id FROM order_statuses WHERE code = 'DELIVERED' LIMIT 1),
           IF(n MOD 4 = 0, CONCAT('Entregar ', ELT(1 + n MOD 3, 'en la mañana', 'después de las 4', 'el sábado'), ' - ref ', SUBSTRING(MD5(n), 1, 6)), NULL),
           10000 + (n MOD 37) * 2500, 0, 10000 + (n MOD 37) * 2500, 10000 + (n MOD 37) * 2500, 0,
           NOW() - INTERVAL (n MOD 900) DAY, NOW() - INTERVAL (n MOD 900) DAY
    FROM bench_numbers WHERE n <= ${SIZES.orders};
  `);
  // Los ítems de una orden se insertan juntos (ids seguidos), como hace el programa.
  await conn.query(`
    INSERT INTO order_items (order_id, description, quantity, color, brand, unit_price, subtotal, total,
                             stains, customer_observations)
    SELECT o.id,
           ELT(1 + (o.id * 7 + k.k) MOD 12, 'Camisa', 'Pantalón', 'Vestido', 'Chaqueta', 'Saco', 'Falda', 'Blusa',
               'Cobija', 'Edredón', 'Corbata', 'Abrigo', 'Jean'),
           1 + (o.id + k.k) MOD 3,
           ELT(1 + (o.id + k.k * 5) MOD 10, 'Azul', 'Negro', 'Blanco', 'Rojo', 'Gris', 'Beige', 'Verde', 'Café', 'Rosado', 'Vinotinto'),
           IF((o.id + k.k) MOD 3 = 0, NULL, ELT(1 + (o.id * 3 + k.k) MOD 8, 'Arturo Calle', 'Zara', 'Studio F', 'Levis', 'Tennis', 'H&M', 'Pat Primo', 'Koaj')),
           5000 + ((o.id * k.k) MOD 23) * 1000, 5000 + ((o.id * k.k) MOD 23) * 1000, 5000 + ((o.id * k.k) MOD 23) * 1000,
           IF((o.id + k.k) MOD 4 = 0, ELT(1 + o.id MOD 4, 'Mancha de grasa en manga', 'Vino en el frente', 'Óxido en cuello', 'Tinta en bolsillo'), NULL),
           IF((o.id * k.k) MOD 5 = 0, CONCAT('Cliente pide ', ELT(1 + o.id MOD 5, 'planchar con vapor', 'no usar blanqueador', 'arreglar dobladillo', 'cambiar botón', 'lavado delicado'), ' (', SUBSTRING(MD5(o.id * 10 + k.k), 1, 5), ')'), NULL)
    FROM orders o
    JOIN (SELECT 1 AS k UNION ALL SELECT 2 UNION ALL SELECT 3) k
    ORDER BY o.id, k.k;
  `);
  await conn.query(`
    INSERT INTO payments (order_id, payment_method_id, amount, reference, status, created_at)
    SELECT id, (SELECT id FROM payment_methods LIMIT 1), 45000, NULL, 'ACTIVE', created_at FROM orders;
  `);
  await conn.query(`
    INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details_json, created_at)
    SELECT 1, ELT(1 + n MOD 6, 'ORDER_UPDATE', 'ORDER_STATUS_CHANGE', 'PAYMENT_CREATE', 'ORDER_CREATE', 'INVOICE_REFRESH', 'DELIVERY_CREATE'), 'order', CAST(1 + (n MOD ${SIZES.orders}) AS CHAR),
           JSON_OBJECT('actorName', ELT(1 + n MOD 4, 'Administrador', 'Caja 1', 'Paola', 'Andrés'),
                       'orderNumber', CONCAT('ORD-', LPAD(1 + (n MOD ${SIZES.orders}), 7, '0')),
                       'changes', JSON_OBJECT('from', ELT(1 + n MOD 5, 'CREATED', 'IN_PROGRESS', 'READY', 'PARTIAL_DELIVERY', 'DELIVERED'),
                                              'to', ELT(1 + (n + 1) MOD 5, 'CREATED', 'IN_PROGRESS', 'READY', 'PARTIAL_DELIVERY', 'DELIVERED'),
                                              'amount', 1000 * FLOOR(RAND(n) * 200), 'ref', SUBSTRING(MD5(n), 1, 10))),
           NOW() - INTERVAL (n MOD 900) DAY
    FROM bench_numbers WHERE n <= ${SIZES.auditLogs};
    DROP TABLE bench_numbers;
    ANALYZE TABLE clients, orders, order_items, payments, audit_logs;
  `);
  const [sizes] = await conn.query(`
    SELECT TABLE_NAME AS t, TABLE_ROWS AS rowsApprox, ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024) AS mb
    FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN ('clients','orders','order_items','payments','audit_logs') ORDER BY mb DESC
  `);
  await conn.end();
  log(`semilla en ${name}: ${secs(Date.now() - t0)}`, JSON.stringify(sizes));
};

const exactCounts = async (name: string) => {
  const conn = await mysql.createConnection({ ...base, database: name });
  const out: Record<string, number> = {};
  for (const t of ['clients', 'orders', 'order_items', 'payments', 'audit_logs']) {
    const [r] = await conn.query(`SELECT COUNT(*) AS c FROM ${t}`);
    out[t] = Number((r as Array<{ c: number }>)[0].c);
  }
  await conn.end();
  return out;
};

describe('medición 025 en base grande', () => {
  it('A) migrador real: 025 y 026, con escrituras concurrentes de "otro PC"', async () => {
    const name = 'bench_a';
    await recreate(name);
    const db = createDb({ ...base, database: name, ssl: false });

    useMigrationsUpTo('024_orders_listing_indexes.sql');
    await runMigrations(db);
    await seed(name);
    log('filas', JSON.stringify(await exactCounts(name)));

    // "Otro PC" con la versión anterior sigue trabajando durante la migración:
    // inserta órdenes y audit_logs por su propia conexión y mide la latencia.
    const other = await mysql.createConnection({ ...base, database: name });
    let stop = false;
    const latencies: number[] = [];
    const failures: string[] = [];
    const otherPc = (async () => {
      let i = 0;
      while (!stop) {
        i += 1;
        const t = Date.now();
        try {
          await other.query(
            `INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (1, 'BENCH', 'bench', ?)`,
            [String(i)]
          );
          await other.query(
            `INSERT INTO orders (order_number, client_id, status_id, subtotal, discount_total, total, paid_total, balance_due)
             VALUES (?, 1, 1, 0, 0, 0, 0, 0)`,
            [`OTHER-${i}`]
          );
          await other.query('SELECT id FROM orders ORDER BY id DESC LIMIT 20');
        } catch (error) {
          failures.push((error as Error).message);
        }
        latencies.push(Date.now() - t);
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    })();

    // Y, en el mismo pool que el migrador, consultas como la reconciliación de main.ts.
    let poolStop = false;
    const poolErrors: string[] = [];
    const poolNoise = (async () => {
      while (!poolStop) {
        await sql`SELECT COUNT(*) FROM order_statuses`.execute(db).catch((e: Error) => poolErrors.push(e.message));
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    })();

    useMigrationsUpTo('025_cloud_sync_columns.sql');
    let t0 = Date.now();
    let migrationError: string | null = null;
    try {
      await runMigrations(db);
    } catch (error) {
      migrationError = (error as Error).message;
    }
    const t025 = Date.now() - t0;
    log(`025 con el migrador real: ${secs(t025)}${migrationError ? ` — FALLÓ: ${migrationError}` : ' — OK'}`);

    poolStop = true;
    await poolNoise;

    if (migrationError) {
      // Reintento sin ruido en el pool: lo que pasaría en el siguiente arranque.
      t0 = Date.now();
      await runMigrations(db);
      log(`025 reintento sin consultas concurrentes en el pool: ${secs(Date.now() - t0)} — OK`);
    }

    useMigrationsUpTo('026_cloud_sync_tables.sql');
    t0 = Date.now();
    await runMigrations(db);
    log(`026: ${secs(Date.now() - t0)}`);

    stop = true;
    await otherPc;
    await other.end();
    const sorted = [...latencies].sort((a, b) => a - b);
    log(
      `"otro PC" durante la migración: ${latencies.length} rondas, fallos=${failures.length}`,
      `p50=${sorted[Math.floor(sorted.length / 2)]} ms`,
      `p95=${sorted[Math.floor(sorted.length * 0.95)]} ms`,
      `máx=${sorted[sorted.length - 1]} ms`,
      failures.slice(0, 3).join(' | ')
    );
    log(`errores en el pool durante la migración: ${poolErrors.length}`);

    // Primer ciclo completo de sincronización (rellena 1,6M de uuid y lee todo).
    // La nube falsa mide bytes por tabla (JSON y gzip) y guarda las filas en
    // NDJSON para cargarlas después en un Postgres real (prueba C).
    let pushedRows = 0;
    let batches = 0;
    let capture = true;
    const stats = new Map<string, { rows: number; batches: number; raw: number; gzip: number; gzipMs: number }>();
    const auditAge = { last6: 0, last12: 0, total: 0, rows6: 0, rows12: 0 };
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const now = Date.now();
    const push: SyncPushClient = {
      async push(request: SyncPushRequest) {
        pushedRows += request.rows.length;
        batches += 1;
        if (!capture) return { ok: true };
        const body = Buffer.from(JSON.stringify(request));
        const g0 = performance.now();
        const gz = zlib.gzipSync(body);
        const gzipMs = performance.now() - g0;
        const entry = stats.get(request.table) ?? { rows: 0, batches: 0, raw: 0, gzip: 0, gzipMs: 0 };
        entry.rows += request.rows.length;
        entry.batches += 1;
        entry.raw += body.length;
        entry.gzip += gz.length;
        entry.gzipMs += gzipMs;
        stats.set(request.table, entry);
        if (request.table === 'audit_logs') {
          for (const row of request.rows) {
            const bytes = Buffer.byteLength(JSON.stringify(row));
            const ageDays = (now - new Date(String(row.data.created_at)).getTime()) / 86_400_000;
            auditAge.total += bytes;
            if (ageDays <= 183) { auditAge.last6 += bytes; auditAge.rows6 += 1; }
            if (ageDays <= 366) { auditAge.last12 += bytes; auditAge.rows12 += 1; }
          }
        }
        fs.appendFileSync(
          path.join(OUT_DIR, `${request.table}.ndjson`),
          request.rows.map((row) => JSON.stringify(row)).join('\n') + (request.rows.length ? '\n' : '')
        );
        return { ok: true };
      }
    };
    const openConnection = () =>
      mysql.createConnection({ ...base, database: name, dateStrings: true, decimalNumbers: true, supportBigNumbers: true });
    t0 = Date.now();
    const result = await runSyncCycle({ openConnection, push, credentials: { licenseKey: 'B', machineId: 'B' } });
    log(`primer ciclo completo: ${secs(Date.now() - t0)} filas=${pushedRows} lotes=${batches}`, JSON.stringify(result));
    capture = false;
    const mb = (b: number) => (b / 1024 / 1024).toFixed(1);
    let totalRaw = 0;
    let totalGzip = 0;
    let totalGzipMs = 0;
    const ordered = [...stats.entries()].sort((a, b) => b[1].raw - a[1].raw);
    for (const [table, e] of ordered) {
      totalRaw += e.raw;
      totalGzip += e.gzip;
      totalGzipMs += e.gzipMs;
      if (e.raw > 64 * 1024) {
        log(`  envío ${table}: filas=${e.rows} lotes=${e.batches} JSON=${mb(e.raw)} MB gzip=${mb(e.gzip)} MB (${((e.gzip / e.raw) * 100).toFixed(0)}%)`);
      }
    }
    log(`envío total: JSON=${mb(totalRaw)} MB gzip=${mb(totalGzip)} MB lotes=${batches} cpu gzip=${secs(totalGzipMs)}`);
    log(
      `audit_logs por antigüedad: total=${mb(auditAge.total)} MB`,
      `últimos 6 meses=${mb(auditAge.last6)} MB (${auditAge.rows6} filas)`,
      `últimos 12 meses=${mb(auditAge.last12)} MB (${auditAge.rows12} filas)`
    );
    fs.writeFileSync(path.join(OUT_DIR, 'stats.json'), JSON.stringify({ stats: Object.fromEntries(stats), auditAge, batches }, null, 2));

    t0 = Date.now();
    const second = await runSyncCycle({ openConnection, push, credentials: { licenseKey: 'B', machineId: 'B' } });
    log(`ciclo siguiente sin cambios: ${secs(Date.now() - t0)}`, JSON.stringify(second));

    await db.destroy();
  }, 3_600_000);

  it('B) desglose por tabla de la 025 (mismas sentencias, una conexión)', async () => {
    const name = 'bench_b';
    await recreate(name);
    const db = createDb({ ...base, database: name, ssl: false });
    useMigrationsUpTo('024_orders_listing_indexes.sql');
    await runMigrations(db);
    await db.destroy();
    await seed(name);

    const conn = await mysql.createConnection({ ...base, database: name });
    const content = fs.readFileSync(path.join(repoMigrations, '025_cloud_sync_columns.sql'), 'utf8');
    const statements = content.split(/;\s*\n/g).map((s) => s.trim()).filter(Boolean);
    const perTable = new Map<string, number>();
    const t0 = Date.now();
    for (const statement of statements) {
      const body = statement.replace(/^(?:--[^\n]*(?:\n|$)\s*)+/, '');
      const table = body.match(/^ALTER TABLE ([a-z_]+)/)?.[1] ?? body.match(/ ON ([a-z_]+) \(/)?.[1];
      const started = Date.now();
      // Mismo trato que el migrador: cada ADD COLUMN IF NOT EXISTS es un ALTER aparte.
      if (/^ALTER TABLE/.test(body)) {
        for (const clause of body.replace(/^ALTER TABLE [a-z_]+\s+/, '').split(/,\s*(?=ADD COLUMN IF NOT EXISTS)/)) {
          await conn.query(`ALTER TABLE ${table} ${clause.replace('ADD COLUMN IF NOT EXISTS', 'ADD COLUMN')}`);
        }
      } else {
        await conn.query(body);
      }
      const key = table ?? lastTable;
      perTable.set(key, (perTable.get(key) ?? 0) + (Date.now() - started));
      if (table) lastTable = table;
    }
    log(`025 total (una conexión): ${secs(Date.now() - t0)}`);
    const top = [...perTable.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    for (const [table, ms] of top) log(`  ${table}: ${secs(ms)}`);

    const [algo] = await conn.query(`
      SELECT TABLE_NAME AS t, ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024) AS mb
      FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('orders','order_items','payments','audit_logs') ORDER BY mb DESC`);
    log('tamaño después de la 025 (MB):', JSON.stringify(algo));
    await conn.end();
  }, 3_600_000);

  it('C) tamaño en Postgres de lo enviado (tablas espejo tipadas)', async () => {
    const PG = 'lavasuite-bench-pg';
    const docker = (args: string[], input?: string) =>
      execFileSync('docker', args, { input, maxBuffer: 64 * 1024 * 1024 }).toString();
    const running = docker(['ps', '--format', '{{.Names}}']).split('\n').includes(PG);
    if (!running) {
      docker(['rm', '-f', PG]).toString();
      docker(['run', '-d', '--name', PG, '-e', 'POSTGRES_PASSWORD=bench', 'postgres:17']);
    }
    const psql = (sqlText: string) =>
      docker(['exec', '-i', PG, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], sqlText);
    for (let i = 0; i < 60; i += 1) {
      try {
        psql('select 1');
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    psql('drop schema if exists bench cascade; create schema bench;');

    const pgType = (mysqlType: string) => {
      switch (mysqlType) {
        case 'tinyint':
        case 'smallint':
          return 'smallint';
        case 'int':
        case 'integer':
        case 'mediumint':
          return 'integer';
        case 'bigint':
          return 'bigint';
        case 'decimal':
          return 'numeric';
        case 'float':
        case 'double':
          return 'double precision';
        case 'json':
          return 'jsonb';
        case 'datetime':
        case 'timestamp':
          return 'timestamptz';
        case 'date':
          return 'date';
        case 'time':
          return 'time';
        default:
          return 'text';
      }
    };

    const conn = await mysql.createConnection({ ...base, database: 'bench_a' });
    const { dataColumns, getColumns } = await import('../../src/main/services/cloud-sync/change-reader');
    const sizes: Array<{ table: string; rows: number; data: number; index: number; total: number }> = [];

    for (const spec of SYNC_TABLES) {
      const file = path.join(OUT_DIR, `${spec.name}.ndjson`);
      if (!fs.existsSync(file) || fs.statSync(file).size === 0) continue;
      const cols = dataColumns(spec, await getColumns(conn as never, spec.name)).filter((c) => c.name !== 'id');
      const block = spec.kind === 'block';
      const ddl = [
        'tenant_id uuid not null',
        'sync_uuid uuid not null',
        'local_id bigint not null',
        ...(block ? ['parent_sync_uuid uuid not null'] : []),
        ...cols.map((c) => `"${c.name}" ${pgType(c.dataType)}`),
        // Prefijo sync_: las tablas locales ya tienen created_at/updated_at propios.
        'sync_updated_at timestamptz not null',
        'sync_received_at timestamptz not null default now()',
        'sync_deleted_at timestamptz',
        'primary key (tenant_id, sync_uuid)'
      ];
      const exprs = cols.map((c) =>
        pgType(c.dataType) === 'jsonb'
          ? `(j->'data'->'${c.name}')`
          : `(j->'data'->>'${c.name}')::${pgType(c.dataType)}`
      );
      psql(`
        create table bench."${spec.name}" (${ddl.join(', ')});
        ${block ? `create index on bench."${spec.name}" (tenant_id, parent_sync_uuid);` : ''}
        create unlogged table bench."_stg_${spec.name}" (j jsonb);
      `);
      docker(['cp', file, `${PG}:/tmp/${spec.name}.ndjson`]);
      psql(`
        copy bench."_stg_${spec.name}" (j) from '/tmp/${spec.name}.ndjson' with (format csv, quote e'\x01', delimiter e'\x02');
        insert into bench."${spec.name}" (tenant_id, sync_uuid, local_id, ${block ? 'parent_sync_uuid, ' : ''}${cols.map((c) => `"${c.name}"`).join(', ')}${cols.length ? ', ' : ''}sync_updated_at)
        select '00000000-0000-0000-0000-000000000001', (j->>'sync_uuid')::uuid, (j->>'local_id')::bigint,
               ${block ? "(j->>'parent_sync_uuid')::uuid, " : ''}${exprs.join(', ')}${exprs.length ? ', ' : ''}(j->>'updated_at')::timestamptz
        from bench."_stg_${spec.name}"
        -- Un bloque partido entre dos páginas llega dos veces: igual que el upsert de la nube.
        on conflict (tenant_id, sync_uuid) do nothing;
        drop table bench."_stg_${spec.name}";
        vacuum analyze bench."${spec.name}";
      `);
      docker(['exec', PG, 'rm', '-f', `/tmp/${spec.name}.ndjson`]);
      const [rows, data, index, total] = psql(`
        select (select count(*) from bench."${spec.name}"), pg_table_size('bench."${spec.name}"'),
               pg_indexes_size('bench."${spec.name}"'), pg_total_relation_size('bench."${spec.name}"');
      `).trim().split('|').map(Number);
      sizes.push({ table: spec.name, rows, data, index, total });
    }
    await conn.end();

    const mb = (b: number) => (b / 1024 / 1024).toFixed(1);
    sizes.sort((a, b) => b.total - a.total);
    let sum = 0;
    for (const s of sizes) {
      sum += s.total;
      if (s.total > 1024 * 1024) log(`  postgres ${s.table}: filas=${s.rows} datos=${mb(s.data)} MB índices=${mb(s.index)} MB total=${mb(s.total)} MB`);
    }
    log(`postgres total del cliente: ${mb(sum)} MB`);
    fs.writeFileSync(path.join(OUT_DIR, 'pg-sizes.json'), JSON.stringify(sizes, null, 2));
  }, 3_600_000);
});

let lastTable = '';
