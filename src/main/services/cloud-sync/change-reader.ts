import type { Connection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import {
  assertKnownTable,
  SYNC_CONTROL_COLUMNS,
  type BlockTableSpec,
  type SyncTableSpec
} from './tables.js';
import type { SyncCursor, SyncRowPayload, SyncTombstonePayload } from './types.js';

/**
 * Lectura de cambios sobre una conexión dedicada de mysql2.
 *
 * La conexión del ciclo trabaja con time_zone = '+00:00' (ver leader-lock),
 * así que los TIMESTAMP se leen y comparan en UTC. Los DATETIME del negocio
 * se guardan en hora de Colombia (igual que connection.ts) y se envían con
 * su desfase explícito.
 */

/** Desfase con el que la aplicación escribe los DATETIME (ver connection.ts). */
export const LOCAL_DATETIME_OFFSET = '-05:00';

/** Formato del cursor: ordena igual como texto que como fecha. */
const TS_FORMAT = "'%Y-%m-%d %H:%i:%s.%f'";

export type ColumnInfo = { name: string; dataType: string };

const quote = (identifier: string) => `\`${identifier.replace(/`/g, '')}\``;

/** Comparación de cursores (ts, id). null = antes de todo. */
export const compareCursor = (a: SyncCursor, b: SyncCursor) => {
  if (a.ts === b.ts) return a.id - b.id;
  if (a.ts === null) return -1;
  if (b.ts === null) return 1;
  return a.ts < b.ts ? -1 : 1;
};

export const minCursor = (a: SyncCursor, b: SyncCursor) => (compareCursor(a, b) <= 0 ? a : b);

/**
 * Asigna UUID() a las filas que aún no tienen sync_uuid.
 * `sync_updated_at = sync_updated_at` evita que el ON UPDATE mueva la marca:
 * así el primer ciclo no convierte toda la tabla en "recién cambiada".
 */
export const fillMissingUuids = async (conn: Connection, table: string, chunk = 1000) => {
  const name = quote(assertKnownTable(table));
  let total = 0;
  for (;;) {
    const [result] = await conn.query<ResultSetHeader>(
      `UPDATE ${name} SET sync_uuid = UUID(), sync_updated_at = sync_updated_at
       WHERE sync_uuid IS NULL LIMIT ${Number(chunk)}`
    );
    total += result.affectedRows;
    if (result.affectedRows < chunk) return total;
  }
};

export const getColumns = async (conn: Connection, table: string): Promise<ColumnInfo[]> => {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME AS name, DATA_TYPE AS dataType
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [assertKnownTable(table)]
  );
  return rows.map((row) => ({ name: String(row.name), dataType: String(row.dataType).toLowerCase() }));
};

/** Columnas de datos que viajan: sin las de control ni las excluidas. */
export const dataColumns = (spec: SyncTableSpec, columns: ColumnInfo[]) => {
  const excluded = new Set<string>([...SYNC_CONTROL_COLUMNS, ...(spec.excludeColumns ?? [])]);
  return columns.filter((column) => !excluded.has(column.name));
};

const isZeroDate = (value: string) => value.startsWith('0000-00-00');

/** 'YYYY-MM-DD HH:MM:SS[.fff]' en UTC → ISO con Z. */
export const utcTsToIso = (value: string) => `${value.replace(' ', 'T').replace(/(\.\d{3})\d*$/, '$1')}Z`;

export const serializeValue = (value: unknown, dataType: string): unknown => {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return value.toString('base64');
  if (typeof value !== 'string') return value;

  switch (dataType) {
    case 'datetime':
      return isZeroDate(value) ? null : `${value.replace(' ', 'T')}${LOCAL_DATETIME_OFFSET}`;
    case 'timestamp':
      return isZeroDate(value) ? null : utcTsToIso(value);
    case 'date':
      return isZeroDate(value) ? null : value;
    default:
      return value;
  }
};

type RawRow = RowDataPacket & { __ts: string; id: number; sync_uuid: string };

const toPayload = (row: RawRow, columns: ColumnInfo[]): SyncRowPayload => {
  const data: Record<string, unknown> = {};
  for (const column of columns) {
    data[column.name] = serializeValue(row[column.name], column.dataType);
  }
  return {
    sync_uuid: String(row.sync_uuid),
    local_id: Number(row.id),
    updated_at: utcTsToIso(row.__ts),
    data
  };
};

const cursorWhere = (cursor: SyncCursor, alias = '') => {
  if (cursor.ts === null) return { clause: '1 = 1', params: [] as unknown[] };
  const p = alias ? `${alias}.` : '';
  // ">=" primero para que MySQL use el índice (sync_updated_at, id) como rango.
  return {
    clause: `${p}sync_updated_at >= ? AND (${p}sync_updated_at > ? OR ${p}id > ?)`,
    params: [cursor.ts, cursor.ts, cursor.id] as unknown[]
  };
};

/** `scanned`: filas leídas del índice; si es menor que el límite, no hay más. */
export type Page<T> = { items: T[]; last: SyncCursor | null; scanned: number };

/** Página de filas cambiadas después del cursor, en orden (sync_updated_at, id). */
export const readRowsPage = async (
  conn: Connection,
  spec: SyncTableSpec,
  columns: ColumnInfo[],
  cursor: SyncCursor,
  limit: number
): Promise<Page<SyncRowPayload>> => {
  const table = quote(assertKnownTable(spec.name));
  const where = cursorWhere(cursor);
  const select = columns.map((column) => quote(column.name)).join(', ');
  const [rows] = await conn.query<RawRow[]>(
    `SELECT ${select}${select ? ', ' : ''}id, sync_uuid, DATE_FORMAT(sync_updated_at, ${TS_FORMAT}) AS __ts
     FROM ${table}
     WHERE sync_uuid IS NOT NULL AND ${where.clause}
     ORDER BY sync_updated_at, id
     LIMIT ${Number(limit)}`,
    where.params
  );
  const last = rows.length ? { ts: rows[rows.length - 1].__ts, id: Number(rows[rows.length - 1].id) } : null;
  return { items: rows.map((row) => toPayload(row, columns)), last, scanned: rows.length };
};

export type BlockGroup = { parentSyncUuid: string; parentLocalId: number; rows: SyncRowPayload[] };

/**
 * Tablas bloque: busca qué padres tienen hijas cambiadas después del cursor
 * y devuelve, por cada padre, el conjunto COMPLETO de sus hijas actuales.
 * Los padres sin sync_uuid todavía se omiten: sus hijas se volverán a leer
 * en el siguiente ciclo porque el cursor guardado nunca pasa de NOW-2min.
 */
export const readBlocksPage = async (
  conn: Connection,
  spec: BlockTableSpec,
  columns: ColumnInfo[],
  cursor: SyncCursor,
  limit: number
): Promise<Page<BlockGroup>> => {
  const child = quote(assertKnownTable(spec.name));
  const parent = quote(assertKnownTable(spec.parentTable));
  const key = quote(spec.parentKey);
  const where = cursorWhere(cursor, 'c');

  const [changed] = await conn.query<RowDataPacket[]>(
    `SELECT c.id, c.${key} AS parent_id, DATE_FORMAT(c.sync_updated_at, ${TS_FORMAT}) AS __ts
     FROM ${child} c
     WHERE ${where.clause}
     ORDER BY c.sync_updated_at, c.id
     LIMIT ${Number(limit)}`,
    where.params
  );
  if (!changed.length) return { items: [], last: null, scanned: 0 };

  const last = { ts: String(changed[changed.length - 1].__ts), id: Number(changed[changed.length - 1].id) };
  const parentIds = [...new Set(changed.map((row) => Number(row.parent_id)))];

  const [parents] = await conn.query<RowDataPacket[]>(
    `SELECT id, sync_uuid FROM ${parent} WHERE id IN (?) AND sync_uuid IS NOT NULL`,
    [parentIds]
  );
  if (!parents.length) return { items: [], last, scanned: changed.length };

  const select = columns.map((column) => `c.${quote(column.name)}`).join(', ');
  const [children] = await conn.query<RawRow[]>(
    `SELECT ${select}${select ? ', ' : ''}c.id, c.sync_uuid, c.${key} AS __parent_id,
            DATE_FORMAT(c.sync_updated_at, ${TS_FORMAT}) AS __ts
     FROM ${child} c
     WHERE c.${key} IN (?)
     ORDER BY c.${key}, c.id`,
    [parents.map((row) => Number(row.id))]
  );

  const groups = new Map<number, BlockGroup>();
  for (const row of parents) {
    groups.set(Number(row.id), { parentSyncUuid: String(row.sync_uuid), parentLocalId: Number(row.id), rows: [] });
  }

  let incomplete = false;
  for (const row of children) {
    const group = groups.get(Number(row.__parent_id));
    if (!group) continue;
    // Una hija sin uuid aún: el bloque quedaría incompleto. Se reintenta luego.
    if (!row.sync_uuid) {
      incomplete = true;
      groups.delete(group.parentLocalId);
      continue;
    }
    group.rows.push({ ...toPayload(row, columns), parent_sync_uuid: group.parentSyncUuid });
  }

  return { items: [...groups.values()], last: incomplete ? null : last, scanned: changed.length };
};

type RawTombstone = RowDataPacket & {
  id: number;
  table_name: string;
  sync_uuid: string;
  local_id: number | null;
  __deleted: string;
  __ts: string;
};

export type TombstoneItem = SyncTombstonePayload & { table: string };

export const readTombstonesPage = async (
  conn: Connection,
  cursor: SyncCursor,
  limit: number
): Promise<Page<TombstoneItem>> => {
  const where = cursorWhere(cursor);
  const [rows] = await conn.query<RawTombstone[]>(
    `SELECT id, table_name, sync_uuid, local_id,
            DATE_FORMAT(deleted_at, ${TS_FORMAT}) AS __deleted,
            DATE_FORMAT(sync_updated_at, ${TS_FORMAT}) AS __ts
     FROM sync_tombstones
     WHERE ${where.clause}
     ORDER BY sync_updated_at, id
     LIMIT ${Number(limit)}`,
    where.params
  );
  const last = rows.length ? { ts: rows[rows.length - 1].__ts, id: Number(rows[rows.length - 1].id) } : null;
  return {
    items: rows.map((row) => ({
      table: String(row.table_name),
      sync_uuid: String(row.sync_uuid),
      local_id: row.local_id === null ? null : Number(row.local_id),
      deleted_at: utcTsToIso(row.__deleted)
    })),
    last,
    scanned: rows.length
  };
};

/** Filas que faltan por subir: sin uuid o después del cursor. */
export const countPending = async (conn: Connection, table: string, cursor: SyncCursor) => {
  const name = quote(assertKnownTable(table));
  const where = cursorWhere(cursor);
  const uuidClause = table === 'sync_tombstones' ? '' : 'sync_uuid IS NULL OR ';
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS pending FROM ${name} WHERE ${uuidClause}(${where.clause})`,
    where.params
  );
  return Number(rows[0]?.pending ?? 0);
};

// ---------------------------------------------------------------------------
// sync_state
// ---------------------------------------------------------------------------

export const readCursor = async (conn: Connection, table: string): Promise<SyncCursor> => {
  const [rows] = await conn.query<RowDataPacket[]>(
    'SELECT cursor_ts, cursor_id FROM sync_state WHERE table_name = ?',
    [table]
  );
  const row = rows[0];
  return row ? { ts: row.cursor_ts ? String(row.cursor_ts) : null, id: Number(row.cursor_id ?? 0) } : { ts: null, id: 0 };
};

export const writeCursor = async (conn: Connection, table: string, cursor: SyncCursor) => {
  await conn.query(
    `INSERT INTO sync_state (table_name, cursor_ts, cursor_id, last_success_at, last_error, last_error_at)
     VALUES (?, ?, ?, NOW(3), NULL, NULL)
     ON DUPLICATE KEY UPDATE cursor_ts = VALUES(cursor_ts), cursor_id = VALUES(cursor_id),
       last_success_at = NOW(3), last_error = NULL, last_error_at = NULL`,
    [table, cursor.ts, cursor.id]
  );
};

export const writeError = async (conn: Connection, table: string, message: string) => {
  await conn.query(
    `INSERT INTO sync_state (table_name, last_error, last_error_at) VALUES (?, ?, NOW(3))
     ON DUPLICATE KEY UPDATE last_error = VALUES(last_error), last_error_at = NOW(3)`,
    [table, message.slice(0, 2000)]
  );
};

/** Hora del servidor MySQL menos la ventana de re-lectura, en formato de cursor. */
export const readClampTs = async (conn: Connection, rereadWindowMs: number) => {
  const seconds = Math.max(0, Math.round(rereadWindowMs / 1000));
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(NOW(3) - INTERVAL ${seconds} SECOND, ${TS_FORMAT}) AS clamp`
  );
  return String(rows[0].clamp);
};
