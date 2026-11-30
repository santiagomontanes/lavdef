import type { Connection, RowDataPacket } from 'mysql2/promise';

/**
 * Liderazgo entre varios PCs que comparten el mismo MySQL: solo quien
 * obtiene GET_LOCK sincroniza. El bloqueo pertenece a la conexión: si el PC
 * se apaga o pierde la red, MySQL lo libera al cerrar la sesión.
 *
 * Para que eso no tarde horas (wait_timeout por defecto = 8 h), la conexión
 * dedicada baja su wait_timeout: una sesión muerta se cierra a los ~3 min
 * y otro PC toma el relevo en su siguiente ciclo.
 */

export const CLOUD_SYNC_LOCK_NAME = 'lavasuite_cloud_sync';
export const LOCK_SESSION_WAIT_TIMEOUT_S = 180;

/** Prepara la sesión dedicada del ciclo: UTC y wait_timeout corto. */
export const prepareSyncSession = async (conn: Connection) => {
  await conn.query(
    `SET SESSION wait_timeout = ${LOCK_SESSION_WAIT_TIMEOUT_S}, SESSION time_zone = '+00:00'`
  );
};

/** true si esta conexión quedó como líder. No espera (timeout 0). */
export const tryAcquireLeadership = async (conn: Connection) => {
  const [rows] = await conn.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS acquired', [
    CLOUD_SYNC_LOCK_NAME
  ]);
  return Number(rows[0]?.acquired ?? 0) === 1;
};

export const releaseLeadership = async (conn: Connection) => {
  await conn.query('SELECT RELEASE_LOCK(?)', [CLOUD_SYNC_LOCK_NAME]);
};

/** ¿Algún PC tiene el bloqueo ahora mismo? (para mostrar estado) */
export const isLeadershipTaken = async (conn: Connection) => {
  const [rows] = await conn.query<RowDataPacket[]>('SELECT IS_USED_LOCK(?) AS holder', [
    CLOUD_SYNC_LOCK_NAME
  ]);
  return rows[0]?.holder !== null && rows[0]?.holder !== undefined;
};
