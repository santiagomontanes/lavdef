/**
 * Catálogo de tablas que suben a la nube (fase 0).
 *
 * - `rows`:   cada fila se sube por separado (upsert por sync_uuid).
 * - `block`:  las filas hijas se suben como bloque completo de su padre;
 *             la nube reemplaza el conjunto del padre. No llevan tombstone.
 *
 * El orden importa solo para que la nube reciba primero los catálogos y
 * luego lo que los referencia; la nube no exige llaves foráneas.
 *
 * Lo que NUNCA sube está en NEVER_SYNC_TABLES (las pruebas lo verifican).
 */

export type RowsTableSpec = {
  name: string;
  kind: 'rows';
  /** Columnas que nunca salen del equipo. */
  excludeColumns?: readonly string[];
};

export type BlockTableSpec = {
  name: string;
  kind: 'block';
  parentTable: string;
  /** Columna de la tabla hija que apunta al id local del padre. */
  parentKey: string;
  excludeColumns?: readonly string[];
};

export type SyncTableSpec = RowsTableSpec | BlockTableSpec;

/** Tabla local donde se registran los borrados físicos. */
export const TOMBSTONES_TABLE = 'sync_tombstones';

/** Columnas de control: no viajan dentro de `data`, van como metadatos. */
export const SYNC_CONTROL_COLUMNS = ['sync_uuid', 'sync_updated_at'] as const;

export const SYNC_TABLES: readonly SyncTableSpec[] = [
  // Catálogos y configuración
  { name: 'branches', kind: 'rows' },
  { name: 'company_settings', kind: 'rows', excludeColumns: ['logo_base64'] },
  { name: 'users', kind: 'rows', excludeColumns: ['password_hash'] },
  { name: 'payment_methods', kind: 'rows' },
  { name: 'order_statuses', kind: 'rows' },
  { name: 'service_categories', kind: 'rows' },
  { name: 'services', kind: 'rows' },
  { name: 'garment_types', kind: 'rows' },
  { name: 'price_lists', kind: 'rows' },
  { name: 'service_prices', kind: 'rows' },
  { name: 'expense_categories', kind: 'rows' },
  // Clientes
  { name: 'clients', kind: 'rows' },
  { name: 'customer_measurements', kind: 'rows' },
  // Órdenes
  { name: 'orders', kind: 'rows' },
  { name: 'order_items', kind: 'block', parentTable: 'orders', parentKey: 'order_id' },
  { name: 'order_status_history', kind: 'rows' },
  { name: 'order_logs', kind: 'rows' },
  { name: 'invoices', kind: 'rows' },
  {
    name: 'invoice_items_snapshot',
    kind: 'block',
    parentTable: 'invoices',
    parentKey: 'invoice_id'
  },
  { name: 'payments', kind: 'rows' },
  { name: 'delivery_records', kind: 'rows' },
  { name: 'warranties', kind: 'rows' },
  { name: 'warranty_status_logs', kind: 'rows' },
  // Caja y gastos
  { name: 'cash_sessions', kind: 'rows' },
  { name: 'cash_closures', kind: 'rows' },
  { name: 'cash_session_totals', kind: 'rows' },
  { name: 'cash_movements', kind: 'rows' },
  { name: 'expenses', kind: 'rows' },
  // Auditoría (solo inserción)
  { name: 'audit_logs', kind: 'rows' }
];

/** Tablas que jamás se suben. Fotos/adjuntos, tokens, respaldos, etc. */
export const NEVER_SYNC_TABLES = [
  'attachments',
  'google_drive_tokens',
  'backups',
  'printers',
  'app_settings',
  'schema_migrations',
  'message_queue'
] as const;

/** Tablas que pueden tener tombstones (borrado físico registrado). */
export const TOMBSTONE_TABLES = ['clients'] as const;

/** Nombres seguros para interpolar en SQL (vienen del catálogo, no del usuario). */
export const assertKnownTable = (name: string) => {
  if (name !== TOMBSTONES_TABLE && !SYNC_TABLES.some((spec) => spec.name === name)) {
    throw new Error(`Tabla no sincronizable: ${name}`);
  }
  if (!/^[a-z_]+$/.test(name)) {
    throw new Error(`Nombre de tabla inválido: ${name}`);
  }
  return name;
};
