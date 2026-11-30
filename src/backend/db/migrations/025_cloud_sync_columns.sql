-- =====================================================================
-- 025_cloud_sync_columns.sql
--
-- Fase 0 de la nube opcional (plan Pro). Agrega a cada tabla que se
-- sincroniza dos columnas de control:
--
--   sync_uuid        CHAR(36) NULL: identificador estable de la fila en
--                    la nube. Queda NULL al crearse; el ciclo de
--                    sincronización lo rellena con UUID() antes de subir.
--   sync_updated_at  TIMESTAMP(3) con ON UPDATE: marca de último cambio,
--                    la mantiene MySQL sin tocar los servicios.
--
-- Índices: único en sync_uuid (NULL no colisiona) y compuesto
-- (sync_updated_at, id) para leer cambios por cursor.
--
-- Puramente aditiva: no borra, no renombra y no modifica valores
-- existentes. Patrón SET @exists / PREPARE / EXECUTE (como 020 y 023),
-- compatible con MySQL 8.0. Archivo generado; ver docs/cloud-sync.md.
-- =====================================================================

-- ---------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'clients'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE clients ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'clients'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE clients ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'clients'
    AND INDEX_NAME = 'ux_clients_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_clients_sync_uuid ON clients (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'clients'
    AND INDEX_NAME = 'ix_clients_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_clients_sync_updated ON clients (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- customer_measurements
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'customer_measurements'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE customer_measurements ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'customer_measurements'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE customer_measurements ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'customer_measurements'
    AND INDEX_NAME = 'ux_customer_measurements_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_customer_measurements_sync_uuid ON customer_measurements (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'customer_measurements'
    AND INDEX_NAME = 'ix_customer_measurements_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_customer_measurements_sync_updated ON customer_measurements (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE orders ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE orders ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders'
    AND INDEX_NAME = 'ux_orders_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_orders_sync_uuid ON orders (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders'
    AND INDEX_NAME = 'ix_orders_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_orders_sync_updated ON orders (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- order_items
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_items'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_items ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_items'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_items ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_items'
    AND INDEX_NAME = 'ux_order_items_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_order_items_sync_uuid ON order_items (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_items'
    AND INDEX_NAME = 'ix_order_items_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_order_items_sync_updated ON order_items (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- order_status_history
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_status_history'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_status_history ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_status_history'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_status_history ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_status_history'
    AND INDEX_NAME = 'ux_order_status_history_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_order_status_history_sync_uuid ON order_status_history (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_status_history'
    AND INDEX_NAME = 'ix_order_status_history_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_order_status_history_sync_updated ON order_status_history (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- order_logs
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_logs'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_logs ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_logs'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_logs ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_logs'
    AND INDEX_NAME = 'ux_order_logs_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_order_logs_sync_uuid ON order_logs (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_logs'
    AND INDEX_NAME = 'ix_order_logs_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_order_logs_sync_updated ON order_logs (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payments'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE payments ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payments'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE payments ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payments'
    AND INDEX_NAME = 'ux_payments_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_payments_sync_uuid ON payments (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payments'
    AND INDEX_NAME = 'ix_payments_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_payments_sync_updated ON payments (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- delivery_records
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'delivery_records'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE delivery_records ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'delivery_records'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE delivery_records ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'delivery_records'
    AND INDEX_NAME = 'ux_delivery_records_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_delivery_records_sync_uuid ON delivery_records (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'delivery_records'
    AND INDEX_NAME = 'ix_delivery_records_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_delivery_records_sync_updated ON delivery_records (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- warranties
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranties'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE warranties ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranties'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE warranties ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranties'
    AND INDEX_NAME = 'ux_warranties_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_warranties_sync_uuid ON warranties (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranties'
    AND INDEX_NAME = 'ix_warranties_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_warranties_sync_updated ON warranties (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- warranty_status_logs
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranty_status_logs'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE warranty_status_logs ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranty_status_logs'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE warranty_status_logs ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranty_status_logs'
    AND INDEX_NAME = 'ux_warranty_status_logs_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_warranty_status_logs_sync_uuid ON warranty_status_logs (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'warranty_status_logs'
    AND INDEX_NAME = 'ix_warranty_status_logs_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_warranty_status_logs_sync_updated ON warranty_status_logs (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- expenses
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expenses'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE expenses ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expenses'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE expenses ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expenses'
    AND INDEX_NAME = 'ux_expenses_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_expenses_sync_uuid ON expenses (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expenses'
    AND INDEX_NAME = 'ix_expenses_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_expenses_sync_updated ON expenses (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- expense_categories
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expense_categories'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE expense_categories ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expense_categories'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE expense_categories ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expense_categories'
    AND INDEX_NAME = 'ux_expense_categories_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_expense_categories_sync_uuid ON expense_categories (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'expense_categories'
    AND INDEX_NAME = 'ix_expense_categories_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_expense_categories_sync_updated ON expense_categories (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- cash_sessions
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_sessions'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_sessions ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_sessions'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_sessions ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_sessions'
    AND INDEX_NAME = 'ux_cash_sessions_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_cash_sessions_sync_uuid ON cash_sessions (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_sessions'
    AND INDEX_NAME = 'ix_cash_sessions_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_cash_sessions_sync_updated ON cash_sessions (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- cash_closures
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_closures'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_closures ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_closures'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_closures ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_closures'
    AND INDEX_NAME = 'ux_cash_closures_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_cash_closures_sync_uuid ON cash_closures (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_closures'
    AND INDEX_NAME = 'ix_cash_closures_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_cash_closures_sync_updated ON cash_closures (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- cash_session_totals
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_session_totals'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_session_totals ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_session_totals'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_session_totals ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_session_totals'
    AND INDEX_NAME = 'ux_cash_session_totals_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_cash_session_totals_sync_uuid ON cash_session_totals (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_session_totals'
    AND INDEX_NAME = 'ix_cash_session_totals_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_cash_session_totals_sync_updated ON cash_session_totals (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- cash_movements
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_movements'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_movements ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_movements'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE cash_movements ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_movements'
    AND INDEX_NAME = 'ux_cash_movements_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_cash_movements_sync_uuid ON cash_movements (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cash_movements'
    AND INDEX_NAME = 'ix_cash_movements_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_cash_movements_sync_updated ON cash_movements (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'services'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE services ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'services'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE services ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'services'
    AND INDEX_NAME = 'ux_services_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_services_sync_uuid ON services (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'services'
    AND INDEX_NAME = 'ix_services_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_services_sync_updated ON services (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- service_categories
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_categories'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE service_categories ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_categories'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE service_categories ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_categories'
    AND INDEX_NAME = 'ux_service_categories_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_service_categories_sync_uuid ON service_categories (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_categories'
    AND INDEX_NAME = 'ix_service_categories_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_service_categories_sync_updated ON service_categories (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- garment_types
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'garment_types'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE garment_types ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'garment_types'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE garment_types ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'garment_types'
    AND INDEX_NAME = 'ux_garment_types_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_garment_types_sync_uuid ON garment_types (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'garment_types'
    AND INDEX_NAME = 'ix_garment_types_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_garment_types_sync_updated ON garment_types (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- service_prices
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_prices'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE service_prices ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_prices'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE service_prices ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_prices'
    AND INDEX_NAME = 'ux_service_prices_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_service_prices_sync_uuid ON service_prices (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'service_prices'
    AND INDEX_NAME = 'ix_service_prices_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_service_prices_sync_updated ON service_prices (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- price_lists
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'price_lists'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE price_lists ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'price_lists'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE price_lists ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'price_lists'
    AND INDEX_NAME = 'ux_price_lists_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_price_lists_sync_uuid ON price_lists (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'price_lists'
    AND INDEX_NAME = 'ix_price_lists_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_price_lists_sync_updated ON price_lists (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- payment_methods
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payment_methods'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE payment_methods ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payment_methods'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE payment_methods ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payment_methods'
    AND INDEX_NAME = 'ux_payment_methods_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_payment_methods_sync_uuid ON payment_methods (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'payment_methods'
    AND INDEX_NAME = 'ix_payment_methods_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_payment_methods_sync_updated ON payment_methods (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- order_statuses
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_statuses'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_statuses ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_statuses'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE order_statuses ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_statuses'
    AND INDEX_NAME = 'ux_order_statuses_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_order_statuses_sync_uuid ON order_statuses (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_statuses'
    AND INDEX_NAME = 'ix_order_statuses_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_order_statuses_sync_updated ON order_statuses (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- branches
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'branches'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE branches ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'branches'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE branches ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'branches'
    AND INDEX_NAME = 'ux_branches_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_branches_sync_uuid ON branches (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'branches'
    AND INDEX_NAME = 'ix_branches_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_branches_sync_updated ON branches (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- invoices
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoices'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE invoices ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoices'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE invoices ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoices'
    AND INDEX_NAME = 'ux_invoices_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_invoices_sync_uuid ON invoices (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoices'
    AND INDEX_NAME = 'ix_invoices_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_invoices_sync_updated ON invoices (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- invoice_items_snapshot
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_items_snapshot'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE invoice_items_snapshot ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_items_snapshot'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE invoice_items_snapshot ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_items_snapshot'
    AND INDEX_NAME = 'ux_invoice_items_snapshot_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_invoice_items_snapshot_sync_uuid ON invoice_items_snapshot (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_items_snapshot'
    AND INDEX_NAME = 'ix_invoice_items_snapshot_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_invoice_items_snapshot_sync_updated ON invoice_items_snapshot (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- company_settings
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'company_settings'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE company_settings ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'company_settings'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE company_settings ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'company_settings'
    AND INDEX_NAME = 'ux_company_settings_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_company_settings_sync_uuid ON company_settings (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'company_settings'
    AND INDEX_NAME = 'ix_company_settings_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_company_settings_sync_updated ON company_settings (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE users ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE users ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND INDEX_NAME = 'ux_users_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_users_sync_uuid ON users (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND INDEX_NAME = 'ix_users_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_users_sync_updated ON users (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- audit_logs
-- ---------------------------------------------------------------------
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'audit_logs'
    AND COLUMN_NAME = 'sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE audit_logs ADD COLUMN sync_uuid CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'audit_logs'
    AND COLUMN_NAME = 'sync_updated_at'
);
SET @sql := IF(
  @exists = 0,
  'ALTER TABLE audit_logs ADD COLUMN sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'audit_logs'
    AND INDEX_NAME = 'ux_audit_logs_sync_uuid'
);
SET @sql := IF(
  @exists = 0,
  'CREATE UNIQUE INDEX ux_audit_logs_sync_uuid ON audit_logs (sync_uuid)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'audit_logs'
    AND INDEX_NAME = 'ix_audit_logs_sync_updated'
);
SET @sql := IF(
  @exists = 0,
  'CREATE INDEX ix_audit_logs_sync_updated ON audit_logs (sync_updated_at, id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

