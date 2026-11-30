import { afterAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { runMigrations } from '../../src/backend/db/migrator';
import { NEVER_SYNC_TABLES, SYNC_TABLES } from '../../src/main/services/cloud-sync/tables';
import { closeTestDb, getTestDb } from './helpers';

afterAll(closeTestDb);

const columnsOf = async (table: string) => {
  const db = await getTestDb();
  const result = await sql<{ name: string; type: string; extra: string; nullable: string }>`
    SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, EXTRA AS extra, IS_NULLABLE AS nullable
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${table}
  `.execute(db);
  return new Map(result.rows.map((row) => [row.name, row]));
};

const indexesOf = async (table: string) => {
  const db = await getTestDb();
  const result = await sql<{ name: string; nonUnique: number; columns: string }>`
    SELECT INDEX_NAME AS name, MIN(NON_UNIQUE) AS nonUnique,
           GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columns
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${table}
    GROUP BY INDEX_NAME
  `.execute(db);
  return new Map(result.rows.map((row) => [row.name, row]));
};

describe('migraciones 025/026', () => {
  it('agrega sync_uuid y sync_updated_at con sus índices a cada tabla sincronizada', async () => {
    for (const spec of SYNC_TABLES) {
      const columns = await columnsOf(spec.name);
      expect(columns.size, `la tabla ${spec.name} debe existir`).toBeGreaterThan(0);

      expect(columns.get('sync_uuid')?.type).toBe('char(36)');
      expect(columns.get('sync_uuid')?.nullable).toBe('YES');
      expect(columns.get('sync_updated_at')?.type).toBe('timestamp(3)');
      expect(columns.get('sync_updated_at')?.extra.toUpperCase()).toContain('ON UPDATE CURRENT_TIMESTAMP(3)');

      const indexes = await indexesOf(spec.name);
      expect(Number(indexes.get(`ux_${spec.name}_sync_uuid`)?.nonUnique)).toBe(0);
      expect(indexes.get(`ix_${spec.name}_sync_updated`)?.columns).toBe('sync_updated_at,id');
    }
  });

  it('no toca las tablas que nunca suben', async () => {
    for (const table of NEVER_SYNC_TABLES) {
      const columns = await columnsOf(table);
      if (columns.size === 0) continue; // p. ej. una tabla que esta base no tiene
      expect(columns.has('sync_uuid'), table).toBe(false);
      expect(columns.has('sync_updated_at'), table).toBe(false);
    }
  });

  it('crea sync_state, sync_tombstones y el contador previsto D-', async () => {
    expect((await columnsOf('sync_state')).has('cursor_ts')).toBe(true);
    expect((await columnsOf('sync_tombstones')).has('sync_uuid')).toBe(true);

    const db = await getTestDb();
    const counter = await db
      .selectFrom('counters')
      .select(['prefix', 'padding'])
      .where('counter_key', '=', 'delivery_orders')
      .executeTakeFirst();
    expect(counter).toEqual({ prefix: 'D-', padding: 4 });
  });

  it('es idempotente: volver a correr 025 y 026 no falla ni duplica nada', async () => {
    const db = await getTestDb();
    await db
      .deleteFrom('schema_migrations')
      .where('name', 'in', ['025_cloud_sync_columns.sql', '026_cloud_sync_tables.sql'])
      .execute();

    await expect(runMigrations(db)).resolves.toBeUndefined();

    const counters = await db
      .selectFrom('counters')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('counter_key', '=', 'delivery_orders')
      .executeTakeFirstOrThrow();
    expect(Number(counters.count)).toBe(1);
  });
});
