import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RowDataPacket } from 'mysql2/promise';
import {
  CLOUD_SYNC_LOCK_NAME,
  LOCK_SESSION_WAIT_TIMEOUT_S,
  prepareSyncSession
} from '../../src/main/services/cloud-sync/leader-lock';
import { closeTestDb, createFakeCloud, cycle, getTestDb, insertClient, openConnection } from './helpers';

beforeAll(async () => {
  await getTestDb();
});
afterAll(closeTestDb);

const holdLock = async () => {
  const conn = await openConnection();
  const [rows] = await conn.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS got', [CLOUD_SYNC_LOCK_NAME]);
  expect(Number(rows[0].got)).toBe(1);
  return conn;
};

describe('liderazgo con GET_LOCK', () => {
  it('si otro PC tiene el bloqueo, este no sincroniza nada', async () => {
    const db = await getTestDb();
    await insertClient(db, 'Lider');
    const otherPc = await holdLock();

    const cloud = createFakeCloud();
    expect(await cycle(cloud.client)).toEqual({ outcome: 'not-leader' });
    expect(cloud.requests).toHaveLength(0);

    await otherPc.end();
    const result = await cycle(cloud.client);
    expect(result.outcome).toBe('ok');
    expect(cloud.requests.length).toBeGreaterThan(0);
  });

  it('si el PC líder se cae (conexión perdida), otro toma el relevo', async () => {
    const otherPc = await holdLock();
    expect((await cycle(createFakeCloud().client)).outcome).toBe('not-leader');

    // Simula apagado brusco: el socket se corta sin RELEASE_LOCK.
    otherPc.destroy();
    let outcome = 'not-leader';
    for (let attempt = 0; attempt < 20 && outcome === 'not-leader'; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      outcome = (await cycle(createFakeCloud().client)).outcome;
    }
    expect(outcome).toBe('ok');
  });

  it('el ciclo libera el bloqueo al terminar, también cuando falla', async () => {
    const cloud = createFakeCloud();
    const db = await getTestDb();
    await insertClient(db, 'Falla');
    cloud.fail('caída');
    await expect(cycle(cloud.client)).rejects.toThrow('caída');

    const probe = await openConnection();
    const [rows] = await probe.query<RowDataPacket[]>('SELECT IS_USED_LOCK(?) AS holder', [CLOUD_SYNC_LOCK_NAME]);
    expect(rows[0].holder).toBeNull();
    await probe.end();
    cloud.fail(null);
    await cycle(cloud.client);
  });

  it('la sesión dedicada usa UTC y un wait_timeout corto para liberar el bloqueo rápido', async () => {
    const conn = await openConnection();
    await prepareSyncSession(conn);
    const [rows] = await conn.query<RowDataPacket[]>('SELECT @@session.wait_timeout AS wt, @@session.time_zone AS tz');
    expect(Number(rows[0].wt)).toBe(LOCK_SESSION_WAIT_TIMEOUT_S);
    expect(rows[0].tz).toBe('+00:00');
    await conn.end();
  });
});
