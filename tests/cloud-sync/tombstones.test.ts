import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createClientsService } from '../../src/backend/modules/clients/service';
import { catchUp, closeTestDb, createFakeCloud, cycle, getTestDb, insertClient, syncUuidOf } from './helpers';

beforeAll(async () => {
  await getTestDb();
});
afterAll(closeTestDb);
beforeEach(catchUp);

const tombstonesFor = async (uuid: string) => {
  const db = await getTestDb();
  return db.selectFrom('sync_tombstones').selectAll().where('sync_uuid', '=', uuid).execute();
};

describe('tombstones de clientes', () => {
  it('eliminar un cliente ya sincronizado registra el tombstone y la nube lo recibe', async () => {
    const db = await getTestDb();
    const id = await insertClient(db, 'Borrar');
    await cycle(createFakeCloud().client);
    const uuid = (await syncUuidOf(db, 'clients', id))!;
    expect(uuid).toBeTruthy();

    await createClientsService(db).remove(id);

    const rows = await tombstonesFor(uuid);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ table_name: 'clients', local_id: id });

    const cloud = createFakeCloud();
    await cycle(cloud.client);
    const sent = cloud.tombstonesFor('clients');
    expect(sent.map((t) => t.sync_uuid)).toContain(uuid);
    expect(sent.find((t) => t.sync_uuid === uuid)!.deleted_at).toMatch(/Z$/);
    // Las filas se envían antes que los tombstones.
    const tombstoneIndex = cloud.requests.findIndex((r) => r.tombstones.length > 0);
    expect(cloud.requests.slice(tombstoneIndex).every((r) => r.rows.length === 0)).toBe(true);

    // Una sola vez.
    const again = createFakeCloud();
    await cycle(again.client);
    expect(again.tombstonesFor('clients').map((t) => t.sync_uuid)).not.toContain(uuid);
  });

  it('un cliente que nunca llegó a la nube no deja tombstone', async () => {
    const db = await getTestDb();
    const id = await insertClient(db, 'Nunca');
    expect(await syncUuidOf(db, 'clients', id)).toBeNull();
    const before = await db.selectFrom('sync_tombstones').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirstOrThrow();

    await createClientsService(db).remove(id);

    const after = await db.selectFrom('sync_tombstones').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirstOrThrow();
    expect(Number(after.n)).toBe(Number(before.n));
  });

  it('si el borrado no procede (cliente con historial), no queda tombstone', async () => {
    const db = await getTestDb();
    const id = await insertClient(db, 'Historial');
    const status = await db.selectFrom('order_statuses').select('id').where('code', '=', 'CREATED').executeTakeFirstOrThrow();
    await db.insertInto('orders').values({ order_number: `TSH-${Date.now()}`, client_id: id, status_id: status.id } as never).execute();
    await cycle(createFakeCloud().client);
    const uuid = (await syncUuidOf(db, 'clients', id))!;

    await expect(createClientsService(db).remove(id)).rejects.toThrow(/historial/);
    expect(await tombstonesFor(uuid)).toHaveLength(0);
  });

  it('fusionar un duplicado registra el tombstone del duplicado dentro de la transacción', async () => {
    const db = await getTestDb();
    const primaryId = await insertClient(db, 'Principal');
    const duplicateId = await insertClient(db, 'Duplicado');
    await cycle(createFakeCloud().client);
    const duplicateUuid = (await syncUuidOf(db, 'clients', duplicateId))!;
    const primaryUuid = (await syncUuidOf(db, 'clients', primaryId))!;

    await createClientsService(db).merge(primaryId, duplicateId);

    expect(await tombstonesFor(duplicateUuid)).toHaveLength(1);
    expect(await tombstonesFor(primaryUuid)).toHaveLength(0);
    expect(await db.selectFrom('clients').select('id').where('id', '=', duplicateId).executeTakeFirst()).toBeUndefined();
  });
});
