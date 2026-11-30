import { sql, type Kysely, type Transaction } from 'kysely';
import type { Database } from './schema.js';

/**
 * Registra el borrado físico de un cliente para que la nube lo conozca.
 * Debe llamarse DENTRO de la misma transacción y ANTES del DELETE.
 *
 * FOR UPDATE bloquea la fila: si el ciclo de sincronización intenta
 * asignarle sync_uuid al mismo tiempo, espera a que esta transacción
 * termine (y entonces la fila ya no existe). Si el cliente nunca recibió
 * sync_uuid, nunca llegó a la nube y no hace falta tombstone.
 */
export const recordClientTombstone = async (
  trx: Transaction<Database> | Kysely<Database>,
  clientId: number
) => {
  const result = await sql<{ sync_uuid: string | null }>`
    SELECT sync_uuid FROM clients WHERE id = ${clientId} FOR UPDATE
  `.execute(trx);
  const syncUuid = result.rows[0]?.sync_uuid;
  if (!syncUuid) return;

  await trx
    .insertInto('sync_tombstones')
    .values({ table_name: 'clients', sync_uuid: syncUuid, local_id: clientId })
    .execute();
};
