import { app } from 'electron';
import mysql from 'mysql2/promise';
import { sql } from 'kysely';
import { databaseManager } from '../database-manager.js';
import { diagnosticLogger } from '../diagnostic-logger.js';
import {
  getMachineId,
  licenseService,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL
} from '../license-service.js';
import type { CloudSyncStatus, DbConnectionConfig } from '../../../shared/types.js';
import { createHttpPushClient } from './push-client.js';
import { CloudSyncScheduler } from './scheduler.js';
import { runSyncCycle } from './sync-engine.js';

export { runSyncCycle } from './sync-engine.js';
export { CloudSyncScheduler } from './scheduler.js';

/** Clave en app_settings (tabla local que NO sube a la nube). */
export const CLOUD_SYNC_ENABLED_KEY = 'cloud_sync_enabled';

/**
 * Solo en desarrollo se puede apuntar a otro proyecto (p. ej. Supabase
 * local): la versión instalada usa siempre el proyecto de licencias y la
 * llave pública.
 */
const resolveCloudEndpoint = () => {
  if (!app.isPackaged && process.env.LAVASUITE_CLOUD_URL && process.env.LAVASUITE_CLOUD_PUBLIC_KEY) {
    return { supabaseUrl: process.env.LAVASUITE_CLOUD_URL, publicKey: process.env.LAVASUITE_CLOUD_PUBLIC_KEY };
  }
  return { supabaseUrl: SUPABASE_URL, publicKey: SUPABASE_PUBLISHABLE_KEY };
};

const openDedicatedConnection = async () => {
  const config = databaseManager.getConfig() as DbConnectionConfig | undefined;
  if (!config) throw new Error('La base de datos no está configurada.');
  return mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    ssl: config.ssl ? {} : undefined,
    dateStrings: true,
    decimalNumbers: true,
    supportBigNumbers: true,
    connectTimeout: 10_000
  });
};

const isEnabled = async () => {
  const db = await databaseManager.getDb();
  const row = await db
    .selectFrom('app_settings')
    .select('setting_value')
    .where('setting_key', '=', CLOUD_SYNC_ENABLED_KEY)
    .executeTakeFirst();
  return row?.setting_value === '1';
};

const getPlan = () => String(licenseService.getCached()?.plan ?? 'basic');

const getCredentials = () => {
  const cached = licenseService.getCached();
  if (!cached?.licenseKey) return null;
  return { licenseKey: cached.licenseKey, machineId: getMachineId(), appVersion: app.getVersion() };
};

const scheduler = new CloudSyncScheduler({
  isEnabled,
  getPlan,
  getCredentials,
  runCycle: async (credentials) => {
    const result = await runSyncCycle({
      openConnection: openDedicatedConnection,
      push: createHttpPushClient(resolveCloudEndpoint()),
      credentials
    });
    if (result.outcome === 'ok' && (result.pushedRows || result.pushedTombstones)) {
      diagnosticLogger.info('cloud-sync', 'Ciclo de sincronización completado', result);
    }
    return result;
  },
  onError: (message) => diagnosticLogger.warn('cloud-sync', 'Ciclo de sincronización fallido', { message })
});

const readSharedLastSuccess = async () => {
  try {
    const db = await databaseManager.getDb();
    // UNIX_TIMESTAMP no depende de la zona horaria de la sesión.
    const result = await sql<{ last: string | number | null }>`
      SELECT UNIX_TIMESTAMP(MAX(last_success_at)) AS last FROM sync_state
    `.execute(db);
    const value = result.rows[0]?.last;
    return value === null || value === undefined ? null : new Date(Number(value) * 1000).toISOString();
  } catch {
    return null;
  }
};

const withShared = async (status: CloudSyncStatus): Promise<CloudSyncStatus> => ({
  ...status,
  sharedLastSuccessAt: await readSharedLastSuccess()
});

export const cloudSyncService = {
  start() {
    scheduler.start();
  },

  stop() {
    scheduler.stop();
  },

  async getStatus() {
    return withShared(await scheduler.getStatus());
  },

  async setEnabled(enabled: boolean) {
    const value = enabled ? '1' : '0';
    const db = await databaseManager.getDb();
    await db
      .insertInto('app_settings')
      .values({ setting_key: CLOUD_SYNC_ENABLED_KEY, setting_value: value })
      .onDuplicateKeyUpdate({ setting_value: value })
      .execute();
    return withShared(await scheduler.getStatus());
  },

  /** "Sincronizar ahora": ignora la espera por fallos previos. */
  async runNow() {
    return withShared(await scheduler.tick(true));
  }
};
