-- =====================================================================
-- 026_cloud_sync_tables.sql
--
-- Tablas de control de la nube opcional (fase 0). Puramente aditiva:
-- crea tablas nuevas e inserta un contador solo si no existe.
--
-- sync_state       Un registro por tabla sincronizada: cursor
--                  (sync_updated_at, id) de lo último subido con éxito
--                  y el último error. La comparten todos los PCs que
--                  usan este MySQL, así el relevo continúa donde quedó.
--
-- sync_tombstones  Borrados físicos que la nube debe conocer (hoy solo
--                  clientes). Se escribe en la misma transacción que el
--                  DELETE. Nunca se borra: es de solo inserción.
--
-- counters.delivery_orders  Serie prevista "D-0001" para domicilios
--                  pedidos desde el celular (fase posterior). Todavía no
--                  la usa ningún servicio.
-- =====================================================================

CREATE TABLE IF NOT EXISTS sync_state (
  table_name VARCHAR(64) NOT NULL PRIMARY KEY,
  cursor_ts VARCHAR(26) NULL,
  cursor_id BIGINT NOT NULL DEFAULT 0,
  last_success_at TIMESTAMP(3) NULL,
  last_error_at TIMESTAMP(3) NULL,
  last_error TEXT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sync_tombstones (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  table_name VARCHAR(64) NOT NULL,
  sync_uuid CHAR(36) NOT NULL,
  local_id BIGINT NULL,
  deleted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sync_updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX ix_sync_tombstones_sync_updated (sync_updated_at, id),
  INDEX ix_sync_tombstones_table_uuid (table_name, sync_uuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO counters (counter_key, prefix, current_value, padding)
SELECT 'delivery_orders', 'D-', 0, 4 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM counters WHERE counter_key = 'delivery_orders');
