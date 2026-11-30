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
-- existentes. Idempotente sin variables de sesión (no depende de que el
-- pool use siempre la misma conexión):
--   - ADD COLUMN IF NOT EXISTS: el migrador consulta INFORMATION_SCHEMA y
--     ejecuta un ALTER normal solo si la columna falta (MySQL 8.0).
--   - CREATE INDEX con @safe-if-exists: si el índice ya existe, se ignora.
-- Archivo generado; ver docs/cloud-sync.md.
-- =====================================================================

-- ---------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_clients_sync_uuid ON clients (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_clients_sync_updated ON clients (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- customer_measurements
-- ---------------------------------------------------------------------
ALTER TABLE customer_measurements
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_customer_measurements_sync_uuid ON customer_measurements (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_customer_measurements_sync_updated ON customer_measurements (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_orders_sync_uuid ON orders (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_orders_sync_updated ON orders (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- order_items
-- ---------------------------------------------------------------------
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_order_items_sync_uuid ON order_items (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_order_items_sync_updated ON order_items (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- order_status_history
-- ---------------------------------------------------------------------
ALTER TABLE order_status_history
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_order_status_history_sync_uuid ON order_status_history (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_order_status_history_sync_updated ON order_status_history (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- order_logs
-- ---------------------------------------------------------------------
ALTER TABLE order_logs
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_order_logs_sync_uuid ON order_logs (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_order_logs_sync_updated ON order_logs (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_payments_sync_uuid ON payments (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_payments_sync_updated ON payments (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- delivery_records
-- ---------------------------------------------------------------------
ALTER TABLE delivery_records
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_delivery_records_sync_uuid ON delivery_records (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_delivery_records_sync_updated ON delivery_records (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- warranties
-- ---------------------------------------------------------------------
ALTER TABLE warranties
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_warranties_sync_uuid ON warranties (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_warranties_sync_updated ON warranties (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- warranty_status_logs
-- ---------------------------------------------------------------------
ALTER TABLE warranty_status_logs
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_warranty_status_logs_sync_uuid ON warranty_status_logs (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_warranty_status_logs_sync_updated ON warranty_status_logs (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- expenses
-- ---------------------------------------------------------------------
ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_expenses_sync_uuid ON expenses (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_expenses_sync_updated ON expenses (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- expense_categories
-- ---------------------------------------------------------------------
ALTER TABLE expense_categories
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_expense_categories_sync_uuid ON expense_categories (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_expense_categories_sync_updated ON expense_categories (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- cash_sessions
-- ---------------------------------------------------------------------
ALTER TABLE cash_sessions
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_cash_sessions_sync_uuid ON cash_sessions (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_cash_sessions_sync_updated ON cash_sessions (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- cash_closures
-- ---------------------------------------------------------------------
ALTER TABLE cash_closures
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_cash_closures_sync_uuid ON cash_closures (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_cash_closures_sync_updated ON cash_closures (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- cash_session_totals
-- ---------------------------------------------------------------------
ALTER TABLE cash_session_totals
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_cash_session_totals_sync_uuid ON cash_session_totals (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_cash_session_totals_sync_updated ON cash_session_totals (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- cash_movements
-- ---------------------------------------------------------------------
ALTER TABLE cash_movements
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_cash_movements_sync_uuid ON cash_movements (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_cash_movements_sync_updated ON cash_movements (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_services_sync_uuid ON services (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_services_sync_updated ON services (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- service_categories
-- ---------------------------------------------------------------------
ALTER TABLE service_categories
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_service_categories_sync_uuid ON service_categories (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_service_categories_sync_updated ON service_categories (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- garment_types
-- ---------------------------------------------------------------------
ALTER TABLE garment_types
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_garment_types_sync_uuid ON garment_types (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_garment_types_sync_updated ON garment_types (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- service_prices
-- ---------------------------------------------------------------------
ALTER TABLE service_prices
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_service_prices_sync_uuid ON service_prices (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_service_prices_sync_updated ON service_prices (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- price_lists
-- ---------------------------------------------------------------------
ALTER TABLE price_lists
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_price_lists_sync_uuid ON price_lists (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_price_lists_sync_updated ON price_lists (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- payment_methods
-- ---------------------------------------------------------------------
ALTER TABLE payment_methods
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_payment_methods_sync_uuid ON payment_methods (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_payment_methods_sync_updated ON payment_methods (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- order_statuses
-- ---------------------------------------------------------------------
ALTER TABLE order_statuses
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_order_statuses_sync_uuid ON order_statuses (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_order_statuses_sync_updated ON order_statuses (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- branches
-- ---------------------------------------------------------------------
ALTER TABLE branches
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_branches_sync_uuid ON branches (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_branches_sync_updated ON branches (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- invoices
-- ---------------------------------------------------------------------
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_invoices_sync_uuid ON invoices (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_invoices_sync_updated ON invoices (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- invoice_items_snapshot
-- ---------------------------------------------------------------------
ALTER TABLE invoice_items_snapshot
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_invoice_items_snapshot_sync_uuid ON invoice_items_snapshot (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_invoice_items_snapshot_sync_updated ON invoice_items_snapshot (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- company_settings
-- ---------------------------------------------------------------------
ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_company_settings_sync_uuid ON company_settings (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_company_settings_sync_updated ON company_settings (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_users_sync_uuid ON users (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_users_sync_updated ON users (sync_updated_at, id);

-- ---------------------------------------------------------------------
-- audit_logs
-- ---------------------------------------------------------------------
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS sync_uuid CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3);

-- @safe-if-exists
CREATE UNIQUE INDEX ux_audit_logs_sync_uuid ON audit_logs (sync_uuid);

-- @safe-if-exists
CREATE INDEX ix_audit_logs_sync_updated ON audit_logs (sync_updated_at, id);
