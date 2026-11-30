/** Fila tal como viaja a la nube. */
export type SyncRowPayload = {
  sync_uuid: string;
  local_id: number;
  /** ISO-8601 UTC de sync_updated_at. */
  updated_at: string;
  /** Solo en tablas bloque: sync_uuid del padre (orden o factura). */
  parent_sync_uuid?: string;
  data: Record<string, unknown>;
};

export type SyncTombstonePayload = {
  sync_uuid: string;
  local_id: number | null;
  /** ISO-8601 UTC. */
  deleted_at: string;
};

/** Cuerpo de la función en la nube `sync-push`. */
export type SyncPushRequest = {
  licenseKey: string;
  machineId: string;
  appVersion?: string;
  table: string;
  rows: SyncRowPayload[];
  tombstones: SyncTombstonePayload[];
  /**
   * Solo en tablas bloque: padres cuyo conjunto de hijas se reemplaza
   * completo con `rows` (las hijas que no vengan se eliminan en la nube).
   */
  replaceParents?: string[];
};

export type SyncPushResponse = {
  ok: boolean;
  upserted?: number;
  deleted?: number;
  message?: string;
};

/** Envío a la nube. Se inyecta para poder probar sin red. */
export interface SyncPushClient {
  push(request: SyncPushRequest): Promise<SyncPushResponse>;
}

export type SyncCredentials = {
  licenseKey: string;
  machineId: string;
  appVersion?: string;
};

export type SyncCursor = {
  /** 'YYYY-MM-DD HH:MM:SS.ffffff' en UTC, o null si nunca se ha subido. */
  ts: string | null;
  id: number;
};

export type CycleResult =
  | { outcome: 'not-leader' }
  | {
      outcome: 'ok';
      pushedRows: number;
      pushedTombstones: number;
      batches: number;
      pendingRows: number;
      durationMs: number;
    };
