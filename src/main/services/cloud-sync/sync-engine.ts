import type { Connection } from 'mysql2/promise';
import {
  countPending,
  dataColumns,
  fillMissingUuids,
  getColumns,
  minCursor,
  readBlocksPage,
  readClampTs,
  readCursor,
  readRowsPage,
  readTombstonesPage,
  writeCursor,
  writeError,
  type BlockGroup,
  type TombstoneItem
} from './change-reader.js';
import { prepareSyncSession, releaseLeadership, tryAcquireLeadership } from './leader-lock.js';
import { SYNC_TABLES, TOMBSTONES_TABLE, type SyncTableSpec } from './tables.js';
import type {
  CycleResult,
  SyncCredentials,
  SyncCursor,
  SyncPushClient,
  SyncPushRequest
} from './types.js';

export type SyncEngineOptions = {
  /** Abre una conexión NUEVA y dedicada (no del pool de la app). */
  openConnection: () => Promise<Connection>;
  push: SyncPushClient;
  credentials: SyncCredentials;
  /** Máximo de filas por envío. */
  batchSize?: number;
  /** Ventana de re-lectura: el cursor guardado nunca pasa de NOW(3) - ventana. */
  rereadWindowMs?: number;
  tables?: readonly SyncTableSpec[];
};

export const DEFAULT_BATCH_SIZE = 500;
export const DEFAULT_REREAD_WINDOW_MS = 2 * 60 * 1000;

export class SyncPushError extends Error {
  constructor(
    message: string,
    readonly table: string
  ) {
    super(message);
  }
}

/**
 * Un ciclo de sincronización. Sin estado entre ciclos: todo lo persistente
 * vive en sync_state (compartida por los PCs del mismo MySQL).
 *
 * Garantías:
 *  - Solo corre con GET_LOCK; si otro PC lo tiene, devuelve 'not-leader'.
 *  - El cursor de una tabla avanza solo después de un envío exitoso.
 *  - El cursor guardado se limita a NOW(3) - ventana (medido antes de leer
 *    cada página): lo cambiado en los últimos 2 minutos se vuelve a leer (las subidas son idempotentes por
 *    sync_uuid), cubriendo transacciones que confirman tarde.
 *  - Dentro del ciclo se pagina por (sync_updated_at, id), así que muchas
 *    filas con la misma marca de tiempo no producen un bucle.
 */
export const runSyncCycle = async (options: SyncEngineOptions): Promise<CycleResult> => {
  const startedAt = Date.now();
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const rereadWindowMs = options.rereadWindowMs ?? DEFAULT_REREAD_WINDOW_MS;
  const tables = options.tables ?? SYNC_TABLES;

  const conn = await options.openConnection();
  let leader = false;

  try {
    await prepareSyncSession(conn);
    leader = await tryAcquireLeadership(conn);
    if (!leader) return { outcome: 'not-leader' };

    const progress = new Map<string, SyncCursor>();

    let pushedRows = 0;
    let pushedTombstones = 0;
    let batches = 0;

    const send = async (request: Omit<SyncPushRequest, keyof SyncCredentials>) => {
      const response = await options.push
        .push({ ...options.credentials, ...request })
        .catch((error: unknown) => {
          throw new SyncPushError(error instanceof Error ? error.message : String(error), request.table);
        });
      if (!response?.ok) {
        throw new SyncPushError(response?.message || 'La nube rechazó el envío.', request.table);
      }
      batches += 1;
    };

    // Tope del cursor guardado: NOW(3) - ventana, tomado JUSTO ANTES de leer
    // cada página. Así lo leído hace más de 2 min no se vuelve a enviar,
    // aunque el ciclo sea largo (p. ej. la primera carga de una base grande).
    const readClamp = async (): Promise<SyncCursor> => ({ ts: await readClampTs(conn, rereadWindowMs), id: 0 });

    const advance = async (table: string, last: SyncCursor, clamp: SyncCursor) => {
      progress.set(table, last);
      await writeCursor(conn, table, minCursor(last, clamp));
    };

    try {
      // 1) uuid para todo lo nuevo, antes de leer.
      for (const spec of tables) {
        await fillMissingUuids(conn, spec.name);
      }

      // 2) filas y bloques, tabla por tabla.
      for (const spec of tables) {
        const columns = dataColumns(spec, await getColumns(conn, spec.name));
        let cursor = await readCursor(conn, spec.name);

        if (spec.kind === 'rows') {
          for (;;) {
            const clamp = await readClamp();
            const page = await readRowsPage(conn, spec, columns, cursor, batchSize);
            if (!page.last) break;
            await send({ table: spec.name, rows: page.items, tombstones: [] });
            pushedRows += page.items.length;
            await advance(spec.name, page.last, clamp);
            cursor = page.last;
            if (page.items.length < batchSize) break;
          }
        } else {
          for (;;) {
            const clamp = await readClamp();
            const page = await readBlocksPage(conn, spec, columns, cursor, batchSize);
            if (page.items.length) {
              for (const chunk of chunkBlocks(page.items, batchSize)) {
                await send({
                  table: spec.name,
                  rows: chunk.flatMap((group) => group.rows),
                  tombstones: [],
                  replaceParents: chunk.map((group) => group.parentSyncUuid)
                });
                pushedRows += chunk.reduce((sum, group) => sum + group.rows.length, 0);
              }
            }
            if (!page.last) break;
            await advance(spec.name, page.last, clamp);
            cursor = page.last;
            if (page.scanned < batchSize) break;
          }
        }
        if (!progress.has(spec.name)) progress.set(spec.name, cursor);
      }

      // 3) tombstones, después de las filas.
      let cursor = await readCursor(conn, TOMBSTONES_TABLE);
      for (;;) {
        const clamp = await readClamp();
        const page = await readTombstonesPage(conn, cursor, batchSize);
        if (!page.last) break;
        for (const [table, items] of groupByTable(page.items)) {
          await send({ table, rows: [], tombstones: items });
          pushedTombstones += items.length;
        }
        await advance(TOMBSTONES_TABLE, page.last, clamp);
        cursor = page.last;
        if (page.items.length < batchSize) break;
      }
      if (!progress.has(TOMBSTONES_TABLE)) progress.set(TOMBSTONES_TABLE, cursor);
    } catch (error) {
      if (error instanceof SyncPushError) {
        await writeError(conn, error.table, error.message).catch(() => undefined);
      }
      throw error;
    }

    // Pendientes contra el progreso real (no contra el cursor recortado).
    let pendingRows = 0;
    for (const [table, cursor] of progress) {
      pendingRows += await countPending(conn, table, cursor);
    }

    return {
      outcome: 'ok',
      pushedRows,
      pushedTombstones,
      batches,
      pendingRows,
      durationMs: Date.now() - startedAt
    };
  } finally {
    if (leader) await releaseLeadership(conn).catch(() => undefined);
    await conn.end().catch(() => conn.destroy());
  }
};

/** Agrupa bloques sin partir ninguno: un bloque mayor que el lote va solo. */
export const chunkBlocks = (groups: BlockGroup[], batchSize: number) => {
  const chunks: BlockGroup[][] = [];
  let current: BlockGroup[] = [];
  let size = 0;
  for (const group of groups) {
    if (current.length && size + group.rows.length > batchSize) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(group);
    size += group.rows.length;
  }
  if (current.length) chunks.push(current);
  return chunks;
};

const groupByTable = (items: TombstoneItem[]) => {
  const map = new Map<string, Omit<TombstoneItem, 'table'>[]>();
  for (const { table, ...rest } of items) {
    const list = map.get(table) ?? [];
    list.push(rest);
    map.set(table, list);
  }
  return map;
};
