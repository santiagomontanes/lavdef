import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { readCursor } from '../../src/main/services/cloud-sync/change-reader';
import { NEVER_SYNC_TABLES, SYNC_TABLES } from '../../src/main/services/cloud-sync/tables';
import {
  catchUp,
  closeTestDb,
  createFakeCloud,
  cycle,
  getTestDb,
  insertClient,
  openConnection,
  syncTsOf,
  syncUuidOf,
  tick
} from './helpers';

beforeAll(async () => {
  await getTestDb();
});
afterAll(closeTestDb);
beforeEach(catchUp);

describe('detección de cambios', () => {
  it('sube una fila nueva con sync_uuid asignado y metadatos', async () => {
    const db = await getTestDb();
    const id = await insertClient(db, 'Nueva');
    expect(await syncUuidOf(db, 'clients', id)).toBeNull();

    const cloud = createFakeCloud();
    const result = await cycle(cloud.client);
    expect(result.outcome).toBe('ok');

    const uuid = await syncUuidOf(db, 'clients', id);
    expect(uuid).toMatch(/^[0-9a-f-]{36}$/);

    const row = cloud.rowsFor('clients').find((r) => r.local_id === id);
    expect(row).toBeDefined();
    expect(row!.sync_uuid).toBe(uuid);
    expect(row!.data.first_name).toBe('Nueva');
    expect(row!.updated_at).toMatch(/Z$/);
    // DATETIME del negocio viaja con el desfase de Colombia.
    expect(String(row!.data.created_at)).toMatch(/-05:00$/);
    // Columnas de control no van dentro de data.
    expect(row!.data).not.toHaveProperty('sync_uuid');
    expect(row!.data).not.toHaveProperty('sync_updated_at');
    // Credenciales en cada envío.
    expect(cloud.requests[0]).toMatchObject({ licenseKey: 'TEST-LICENSE', machineId: 'test-machine' });
  });

  it('asignar sync_uuid no mueve sync_updated_at', async () => {
    const db = await getTestDb();
    const id = await insertClient(db);
    const before = await syncTsOf(db, 'clients', id);
    await tick();
    await cycle(createFakeCloud().client);
    expect(await syncTsOf(db, 'clients', id)).toBe(before);
  });

  it('vuelve a subir una fila actualizada y nada si no cambió', async () => {
    const db = await getTestDb();
    const id = await insertClient(db, 'Antes');
    await cycle(createFakeCloud().client);

    const quiet = createFakeCloud();
    await cycle(quiet.client);
    expect(quiet.rowsFor('clients').some((r) => r.local_id === id)).toBe(false);

    await tick();
    await db.updateTable('clients').set({ first_name: 'Después' }).where('id', '=', id).execute();

    const cloud = createFakeCloud();
    await cycle(cloud.client);
    const rows = cloud.rowsFor('clients').filter((r) => r.local_id === id);
    expect(rows).toHaveLength(1);
    expect(rows[0].data.first_name).toBe('Después');
  });

  it('pagina sin bucles cuando muchas filas comparten la misma marca de tiempo', async () => {
    const db = await getTestDb();
    const stamp = `S${Date.now()}`;
    // Un solo INSERT: todas las filas quedan con el mismo sync_updated_at.
    await sql`
      INSERT INTO clients (code, first_name, last_name, phone)
      SELECT CONCAT(${stamp}, n), 'Lote', 'Igual', CONCAT('300', LPAD(n, 7, '0'))
      FROM (
        SELECT a.n + b.n * 5 AS n FROM
          (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4) a,
          (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4) b
      ) t
    `.execute(db);

    const ids = await db.selectFrom('clients').select('id').where('code', 'like', `${stamp}%`).execute();
    expect(ids).toHaveLength(25);

    const stamps = await sql<{ distinctTs: number }>`
      SELECT COUNT(DISTINCT sync_updated_at) AS distinctTs FROM clients WHERE code LIKE ${`${stamp}%`}
    `.execute(db);
    expect(Number(stamps.rows[0].distinctTs)).toBe(1);

    const cloud = createFakeCloud();
    const result = await cycle(cloud.client, { batchSize: 10 });
    expect(result.outcome).toBe('ok');

    const pushed = cloud.rowsFor('clients').filter((r) => String(r.data.code).startsWith(stamp));
    expect(new Set(pushed.map((r) => r.local_id)).size).toBe(25);
    expect(pushed).toHaveLength(25);
    expect(cloud.requests.filter((r) => r.table === 'clients').every((r) => r.rows.length <= 10)).toBe(true);
    if (result.outcome === 'ok') expect(result.pendingRows).toBe(0);

    const again = createFakeCloud();
    await cycle(again.client, { batchSize: 10 });
    expect(again.rowsFor('clients')).toHaveLength(0);
  });
});

describe('cursores', () => {
  it('no avanza el cursor si el envío falla, y lo reintenta después', async () => {
    const db = await getTestDb();
    const conn = await openConnection();
    const before = await readCursor(conn, 'clients');

    const id = await insertClient(db, 'Reintento');
    const cloud = createFakeCloud();
    cloud.fail('Sin conexión con la nube.');
    await expect(cycle(cloud.client)).rejects.toThrow('Sin conexión con la nube.');

    expect(await readCursor(conn, 'clients')).toEqual(before);
    const [state] = await conn.query('SELECT last_error FROM sync_state WHERE table_name = ?', ['clients']);
    expect((state as Array<{ last_error: string }>)[0].last_error).toContain('Sin conexión');

    cloud.fail(null);
    await cycle(cloud.client);
    expect(cloud.rowsFor('clients').some((r) => r.local_id === id)).toBe(true);
    const [cleared] = await conn.query('SELECT last_error FROM sync_state WHERE table_name = ?', ['clients']);
    expect((cleared as Array<{ last_error: string | null }>)[0].last_error).toBeNull();
    await conn.end();
  });

  it('la ventana de re-lectura vuelve a enviar lo cambiado en los últimos 2 minutos', async () => {
    const db = await getTestDb();
    const id = await insertClient(db, 'Ventana');

    const first = createFakeCloud();
    await cycle(first.client, { rereadWindowMs: 120_000 });
    expect(first.rowsFor('clients').some((r) => r.local_id === id)).toBe(true);

    // Cursor guardado ≤ NOW-2min: la fila reciente se vuelve a leer (idempotente).
    const second = createFakeCloud();
    await cycle(second.client, { rereadWindowMs: 120_000 });
    expect(second.rowsFor('clients').some((r) => r.local_id === id)).toBe(true);

    // Sin ventana el cursor queda al día y ya no se reenvía.
    await cycle(createFakeCloud().client);
    const third = createFakeCloud();
    await cycle(third.client);
    expect(third.rowsFor('clients').some((r) => r.local_id === id)).toBe(false);
  });
});

describe('ciclo largo (primera carga)', () => {
  it('lo leído hace más que la ventana no se vuelve a enviar en el ciclo siguiente', async () => {
    const db = await getTestDb();
    const stamp = `L${Date.now()}`;
    // 30 filas con la misma marca de tiempo, como deja la migración 025.
    await sql`
      INSERT INTO clients (code, first_name, last_name, phone)
      SELECT CONCAT(${stamp}, n), 'Carga', 'Inicial', CONCAT('301', LPAD(n, 7, '0'))
      FROM (SELECT a.n + b.n * 6 AS n FROM
        (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5) a,
        (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4) b) t
    `.execute(db);

    // Nube lenta: cada lote tarda 700 ms; ventana de 1 s y lotes de 10.
    // Las páginas leídas después de 1 s ya quedan fuera de la ventana.
    const slow = createFakeCloud();
    const slowClient = {
      push: async (request: Parameters<typeof slow.client.push>[0]) => {
        await new Promise((resolve) => setTimeout(resolve, 700));
        return slow.client.push(request);
      }
    };
    await cycle(slowClient, { batchSize: 10, rereadWindowMs: 1000 });
    expect(slow.rowsFor('clients').filter((r) => String(r.data.code).startsWith(stamp))).toHaveLength(30);

    const next = createFakeCloud();
    await cycle(next.client, { batchSize: 10, rereadWindowMs: 1000 });
    expect(next.rowsFor('clients').filter((r) => String(r.data.code).startsWith(stamp))).toHaveLength(0);
  });
});

describe('bloques (order_items)', () => {
  const createOrder = async () => {
    const db = await getTestDb();
    const clientId = await insertClient(db, 'Orden');
    const status = await db.selectFrom('order_statuses').select('id').where('code', '=', 'CREATED').executeTakeFirstOrThrow();
    const order = await db
      .insertInto('orders')
      .values({ order_number: `TST-${Date.now()}`, client_id: clientId, status_id: status.id } as never)
      .executeTakeFirstOrThrow();
    const orderId = Number(order.insertId);
    await db
      .insertInto('order_items')
      .values([
        { order_id: orderId, description: 'Camisa' },
        { order_id: orderId, description: 'Pantalón' }
      ] as never)
      .execute();
    return orderId;
  };

  it('sube el bloque completo de la orden y reemplaza al cambiar los ítems', async () => {
    const db = await getTestDb();
    const orderId = await createOrder();

    const cloud = createFakeCloud();
    await cycle(cloud.client);
    const orderUuid = await syncUuidOf(db, 'orders', orderId);
    const blockRequest = cloud.requests.find((r) => r.table === 'order_items' && r.replaceParents?.includes(orderUuid!));
    expect(blockRequest).toBeDefined();
    const items = blockRequest!.rows.filter((r) => r.parent_sync_uuid === orderUuid);
    expect(items.map((r) => r.data.description).sort()).toEqual(['Camisa', 'Pantalón']);

    // Mismo patrón que orders/service.ts: borrar e insertar los ítems.
    await tick();
    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom('order_items').where('order_id', '=', orderId).execute();
      await trx.insertInto('order_items').values({ order_id: orderId, description: 'Vestido' } as never).execute();
    });

    const after = createFakeCloud();
    await cycle(after.client);
    const replaced = after.requests.find((r) => r.table === 'order_items' && r.replaceParents?.includes(orderUuid!));
    expect(replaced).toBeDefined();
    expect(replaced!.rows.filter((r) => r.parent_sync_uuid === orderUuid).map((r) => r.data.description)).toEqual(['Vestido']);
  });
});

describe('qué sube y qué no', () => {
  it('nunca envía password_hash, logo_base64 ni tablas excluidas', async () => {
    const db = await getTestDb();
    await tick();
    // Forzar que users y company_settings cambien.
    await sql`UPDATE users SET full_name = CONCAT(full_name, '') , sync_updated_at = NOW(3)`.execute(db);
    await sql`UPDATE company_settings SET sync_updated_at = NOW(3)`.execute(db);

    const cloud = createFakeCloud();
    await cycle(cloud.client);

    const users = cloud.rowsFor('users');
    const settings = cloud.rowsFor('company_settings');
    expect(users.length).toBeGreaterThan(0);
    expect(settings.length).toBeGreaterThan(0);
    for (const row of users) expect(row.data).not.toHaveProperty('password_hash');
    for (const row of settings) expect(row.data).not.toHaveProperty('logo_base64');

    const sentTables = new Set(cloud.requests.map((r) => r.table));
    for (const table of NEVER_SYNC_TABLES) expect(sentTables.has(table)).toBe(false);
    const allowed = new Set(SYNC_TABLES.map((spec) => spec.name));
    for (const table of sentTables) expect(allowed.has(table), table).toBe(true);
  });
});
