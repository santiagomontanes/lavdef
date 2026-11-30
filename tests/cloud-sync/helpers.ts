import mysql from 'mysql2/promise';
import { sql, type Kysely } from 'kysely';
import { createDb } from '../../src/backend/db/connection';
import { runMigrations } from '../../src/backend/db/migrator';
import type { Database } from '../../src/backend/db/schema';
import type { SyncPushClient, SyncPushRequest } from '../../src/main/services/cloud-sync/types';
import { runSyncCycle, type SyncEngineOptions } from '../../src/main/services/cloud-sync/sync-engine';

export const dbConfig = () => {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
  if (!DB_NAME || !DB_USER) throw new Error('Faltan DB_NAME/DB_USER en .env.local');
  return {
    host: DB_HOST ?? '127.0.0.1',
    port: Number(DB_PORT ?? 3306),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD ?? '',
    ssl: false
  };
};

let shared: Kysely<Database> | null = null;

/** Kysely con el mismo pool que usa la app, ya migrado. */
export const getTestDb = async () => {
  if (shared) return shared;
  shared = createDb(dbConfig());
  await runMigrations(shared);
  return shared;
};

export const closeTestDb = async () => {
  await shared?.destroy();
  shared = null;
};

/** Conexión dedicada, igual que la de cloud-sync/index.ts. */
export const openConnection = () =>
  mysql.createConnection({
    ...dbConfig(),
    ssl: undefined,
    dateStrings: true,
    decimalNumbers: true,
    supportBigNumbers: true
  });

/** Cliente de nube falso: guarda lo recibido, puede fallar a pedido. */
export const createFakeCloud = () => {
  const requests: SyncPushRequest[] = [];
  let failWith: string | null = null;
  const client: SyncPushClient = {
    async push(request) {
      if (failWith) throw new Error(failWith);
      requests.push(structuredClone(request));
      return { ok: true, upserted: request.rows.length };
    }
  };
  return {
    client,
    requests,
    fail(message: string | null) {
      failWith = message;
    },
    reset() {
      requests.length = 0;
    },
    rowsFor(table: string) {
      return requests.filter((r) => r.table === table).flatMap((r) => r.rows);
    },
    tombstonesFor(table: string) {
      return requests.filter((r) => r.table === table).flatMap((r) => r.tombstones);
    }
  };
};

export const credentials = { licenseKey: 'TEST-LICENSE', machineId: 'test-machine' };

export const cycle = (push: SyncPushClient, extra: Partial<SyncEngineOptions> = {}) =>
  runSyncCycle({ openConnection, push, credentials, rereadWindowMs: 0, ...extra });

/**
 * Pone todos los cursores al día con lo que ya hay en la base (semillas y
 * pruebas anteriores), para que cada prueba vea solo sus propios cambios.
 */
export const catchUp = async () => {
  const sink = createFakeCloud();
  await cycle(sink.client);
};

/** Espera a que NOW(3) del servidor avance (marcas de tiempo distintas). */
export const tick = () => new Promise((resolve) => setTimeout(resolve, 15));

export const uniquePhone = () => `3${String(Date.now()).slice(-9)}`;

export const insertClient = async (db: Kysely<Database>, firstName = 'Prueba') => {
  const code = `T${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const result = await db
    .insertInto('clients')
    .values({ code, first_name: firstName, last_name: 'Sync', phone: uniquePhone(), email: null, address: null, notes: null })
    .executeTakeFirstOrThrow();
  return Number(result.insertId);
};

export const syncUuidOf = async (db: Kysely<Database>, table: string, id: number) => {
  const result = await sql<{ sync_uuid: string | null }>`
    SELECT sync_uuid FROM ${sql.table(table)} WHERE id = ${id}
  `.execute(db);
  return result.rows[0]?.sync_uuid ?? null;
};

export const syncTsOf = async (db: Kysely<Database>, table: string, id: number) => {
  const result = await sql<{ ts: string }>`
    SELECT DATE_FORMAT(sync_updated_at, '%Y-%m-%d %H:%i:%s.%f') AS ts FROM ${sql.table(table)} WHERE id = ${id}
  `.execute(db);
  return result.rows[0]?.ts ?? null;
};
