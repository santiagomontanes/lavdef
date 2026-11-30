import { app, dialog, ipcMain, shell } from 'electron';
import {
  checkForUpdates,
  getAutoUpdateLogPath,
  getCurrentAutoUpdateStatus,
  installDownloadedUpdate
} from '../services/auto-updater-service.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { databaseManager } from '../services/database-manager.js';
import { createClientsService } from '../../backend/modules/clients/service.js';
import { createOrdersService } from '../../backend/modules/orders/service.js';
import { createSettingsService } from '../../backend/modules/settings/service.js';
import { createAuthService } from '../../backend/modules/auth/service.js';
import { createPaymentsService } from '../../backend/modules/payments/service.js';
import { createInvoicesService } from '../../backend/modules/invoices/service.js';
import { createCashService } from '../../backend/modules/cash/service.js';
import { createDeliveriesService } from '../../backend/modules/deliveries/service.js';
import { servicesManager } from '../services/services-manager.js';
import { createExpensesService } from '../../backend/modules/expenses/service.js';
import { createWarrantiesService } from '../../backend/modules/warranties/service.js';
import { createReportsService } from '../../backend/modules/reports/service.js';
import { createUsersService } from '../../backend/modules/users/service.js';
import { createAuditService } from '../../backend/modules/audit/service.js';
import { createReadyQueueService } from '../../backend/modules/ready-queue/service.js';
import { printerService } from '../services/printer-service.js';
import { backupService } from '../services/backup-service.js';
import { licenseService } from '../services/license-service.js';
import { cloudSyncService } from '../services/cloud-sync/index.js';
import { initialSetupService } from '../services/initial-setup-service.js';
import { getRuntimeDiagnostics } from '../services/runtime-diagnostics-service.js';
import { appPreferences } from '../services/app-preferences.js';
import {
  clearCurrentSessionUser,
  getCurrentSessionUser,
  setCurrentSessionUser
} from '../services/session-context.js';
import { diagnosticLogger } from '../services/diagnostic-logger.js';

import type {
  BatchPaymentInput,
  ClientInput,
  DbConnectionConfig,
  DeliveryInput,
  ExternalLinkPayload,
  LoginInput,
  OrderInput,
  OrdersListParams,
  PaymentInput,
  VoidPaymentInput,
  SetupFinalizeInput,
  SetupRootConnectionInput
} from '../../shared/types.js';

const wrap =
  <TArgs extends unknown[], TResult>(handler: (...args: TArgs) => Promise<TResult>) =>
  async (_event: unknown, ...args: TArgs) => {
    try {
      const data = await handler(...args);
      return { success: true, data };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Error inesperado.'
      };
    }
  };

export const registerIpc = () => {
  const resolvePdfOptions = (input?: {
    pageSize?: 'A4' | 'Letter' | 'Legal' | 'Tabloid';
    landscape?: boolean;
    preferCssPageSize?: boolean;
  }) => {
    const preferCSSPageSize = Boolean(input?.preferCssPageSize);
    return {
      printBackground: true,
      preferCSSPageSize,
      ...(preferCSSPageSize ? {} : { pageSize: input?.pageSize ?? 'A4' }),
      landscape: Boolean(input?.landscape)
    };
  };

  const publicChannels = new Set([
    'app:health',
    'app:runtime-diagnostics',
    'app:check-for-updates',
    'app:update-status',
    'app:install-update',
    'setup:create-database',
    'setup:initialize-schema',
    'setup:finalize',
    'db:save-config',
    'auth:login',
    'license:status',
    'license:activate'
  ]);

  const adminOnlyPrefixes = ['services:', 'users:', 'audit:', 'cloud-sync:'];
  const adminOnlyChannels = new Set([
    'settings:update-company',
    'settings:get-auto-ready-by-due-date-enabled',
    'settings:get-disable-gpu-rendering-enabled',
    'settings:get-invoice-show-all-active-orders-enabled',
    'settings:get-order-quantity-decimals-enabled',
    'settings:get-order-protection-password',
    'settings:update-auto-ready-by-due-date-enabled',
    'settings:update-disable-gpu-rendering-enabled',
    'settings:update-invoice-show-all-active-orders-enabled',
    'settings:update-order-quantity-decimals-enabled',
    'settings:update-order-protection-password',
    'settings:update-pdf-output-dir',
    'settings:update-invoice-show-barcode-enabled',
    'settings:update-print-force-application-copies-enabled',
    'settings:update-print-force-copies-printer',
    'dashboard:summary',
    'reports:summary',
    'reports:inventory-general',
    'backup:connect-drive',
    'backup:upload-drive',
    'backup:list'
  ]);

  const logDeniedAttempt = async (channel: string, reason: string) => {
    try {
      const db = await databaseManager.getDb();
      const user = getCurrentSessionUser();
      await db
        .insertInto('audit_logs')
        .values({
          user_id: user?.id ?? null,
          action: 'SECURITY_ACCESS_DENIED',
          entity_type: 'ipc',
          entity_id: channel,
          details_json: JSON.stringify({
            reason,
            roleId: user?.roleId ?? null,
            roleName: user?.roleName ?? null
          })
        })
        .execute();
    } catch {
      // Ignorar errores de auditoría de seguridad para no romper el flujo.
    }
  };

  const isSuspiciousValue = (value: unknown): boolean => {
    if (typeof value === 'string') {
      const text = value.trim().toLowerCase();
      if (!text) return false;
      return (
        /(\bunion\b\s+\bselect\b)|(\bdrop\b\s+\btable\b)|(\binsert\b\s+\binto\b)|(\bdelete\b\s+\bfrom\b)|(\bor\b\s+1=1)|(--\s)/i.test(
          text
        )
      );
    }
    if (Array.isArray(value)) return value.some((item) => isSuspiciousValue(item));
    if (value && typeof value === 'object') {
      return Object.values(value as Record<string, unknown>).some((item) =>
        isSuspiciousValue(item)
      );
    }
    return false;
  };

  const originalHandle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = ((channel: string, listener: (...args: any[]) => any) => {
    return originalHandle(channel, async (event: unknown, ...args: any[]) => {
      const isPublic = publicChannels.has(channel);
      const needsAdmin =
        adminOnlyChannels.has(channel) ||
        adminOnlyPrefixes.some((prefix) => channel.startsWith(prefix));
      const currentUser = getCurrentSessionUser();

      if (!isPublic && !currentUser) {
        await logDeniedAttempt(channel, 'unauthenticated');
        return { success: false, error: 'Debes iniciar sesión para ejecutar esta acción.' };
      }

      // La configuración de la base de datos es pública solo para la instalación (sin sesión):
      // con alguien conectado, únicamente el administrador puede cambiarla.
      const needsAdminWhenLoggedIn = channel === 'db:save-config' && Boolean(currentUser);

      if ((needsAdmin || needsAdminWhenLoggedIn) && Number(currentUser?.roleId ?? 0) !== 1) {
        await logDeniedAttempt(channel, 'forbidden_non_admin');
        return { success: false, error: 'No tienes permisos para esta acción.' };
      }

      if (isSuspiciousValue(args)) {
        await logDeniedAttempt(channel, 'suspicious_payload');
        return {
          success: false,
          error: 'Entrada inválida detectada por política de seguridad.'
        };
      }

      return listener(event as any, ...args);
    });
  }) as typeof ipcMain.handle;

  const ensurePrintableFrameReady = async (webContents: Electron.WebContents) => {
    try {
      await webContents.executeJavaScript(
        `
          new Promise((resolve) => {
            let count = 0;
            const tick = () => { if (++count >= 4) resolve(true); else requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
          })
        `,
        true
      );
      await webContents.executeJavaScript(
        `
          (document?.fonts?.ready
            ? document.fonts.ready.then(() => true)
            : Promise.resolve(true))
        `,
        true
      );
    } catch {
      // Ignorar errores de pre-render y continuar con printToPDF.
    }

    await new Promise((resolve) => setTimeout(resolve, 350));
  };

  // License handlers (V1 Supabase system)
  ipcMain.handle(
    'license:status',
    wrap(async () => {
      const version = app.getVersion();
      return licenseService.status(version);
    })
  );

  ipcMain.handle(
    'license:activate',
    wrap(async (licenseKey: string) => {
      const version = app.getVersion();
      return licenseService.activate(licenseKey, version);
    })
  );

  // Nube opcional (plan Pro). Solo administrador (prefijo en adminOnlyPrefixes).
  ipcMain.handle('cloud-sync:status', wrap(async () => cloudSyncService.getStatus()));

  ipcMain.handle(
    'cloud-sync:set-enabled',
    wrap(async (enabled: boolean) => cloudSyncService.setEnabled(Boolean(enabled)))
  );

  ipcMain.handle('cloud-sync:run-now', wrap(async () => cloudSyncService.runNow()));

  ipcMain.handle(
    'app:runtime-diagnostics',
    wrap(async () => getRuntimeDiagnostics())
  );

  ipcMain.handle(
    'backup:connect-drive',
    wrap(async () => backupService.connectDrive())
  );

  ipcMain.handle(
    'backup:upload-drive',
    async (event) => {
      try {
        const data = await backupService.uploadBackupToDrive(undefined, (status) => {
          try { (event as Electron.IpcMainInvokeEvent).sender.send('backup:upload-progress', status); } catch {}
        });
        return { success: true, data };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Error inesperado.'
        };
      }
    }
  );

  ipcMain.handle(
    'backup:list',
    wrap(async () => backupService.listBackups())
  );

  ipcMain.handle(
    'settings:update-company',
    wrap(async (input) =>
      createSettingsService(await databaseManager.getDb()).updateCompanySettings(input)
    )
  );

  ipcMain.handle(
    'settings:get-auto-ready-by-due-date-enabled',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getAutoReadyByDueDateEnabled()
    )
  );

  ipcMain.handle(
    'settings:get-disable-gpu-rendering-enabled',
    wrap(async () => appPreferences.getDisableGpuRenderingOnStartup())
  );

  ipcMain.handle(
    'settings:get-order-protection-password',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getOrderProtectionPassword()
    )
  );

  ipcMain.handle(
    'settings:get-order-quantity-decimals-enabled',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getOrderQuantityDecimalsEnabled()
    )
  );

  ipcMain.handle(
    'settings:get-invoice-show-all-active-orders-enabled',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getInvoiceShowAllActiveOrdersEnabled()
    )
  );

  ipcMain.handle(
    'settings:get-invoice-show-barcode-enabled',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getInvoiceShowBarcodeEnabled()
    )
  );

  ipcMain.handle(
    'settings:update-invoice-show-barcode-enabled',
    wrap(async (enabled: boolean) =>
      createSettingsService(await databaseManager.getDb()).updateInvoiceShowBarcodeEnabled(Boolean(enabled))
    )
  );

  ipcMain.handle(
    'settings:get-print-force-application-copies-enabled',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getPrintForceApplicationCopiesEnabled()
    )
  );

  ipcMain.handle(
    'settings:update-print-force-application-copies-enabled',
    wrap(async (enabled: boolean) =>
      createSettingsService(await databaseManager.getDb()).updatePrintForceApplicationCopiesEnabled(
        Boolean(enabled)
      )
    )
  );

  ipcMain.handle(
    'settings:get-print-force-copies-printer',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getPrintForceCopiesPrinter()
    )
  );

  ipcMain.handle(
    'settings:update-print-force-copies-printer',
    wrap(async (value: string | null) =>
      createSettingsService(await databaseManager.getDb()).updatePrintForceCopiesPrinter(value)
    )
  );

  ipcMain.handle(
    'settings:get-pdf-output-dir',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getPdfOutputDir()
    )
  );

  ipcMain.handle(
    'settings:update-pdf-output-dir',
    wrap(async (value: string | null) =>
      createSettingsService(await databaseManager.getDb()).updatePdfOutputDir(value)
    )
  );

  ipcMain.handle(
    'settings:update-auto-ready-by-due-date-enabled',
    wrap(async (enabled: boolean) =>
      createSettingsService(await databaseManager.getDb()).updateAutoReadyByDueDateEnabled(Boolean(enabled))
    )
  );

  ipcMain.handle(
    'settings:update-disable-gpu-rendering-enabled',
    wrap(async (enabled: boolean) =>
      appPreferences.updateDisableGpuRenderingOnStartup(Boolean(enabled))
    )
  );

  ipcMain.handle(
    'settings:update-invoice-show-all-active-orders-enabled',
    wrap(async (enabled: boolean) =>
      createSettingsService(await databaseManager.getDb()).updateInvoiceShowAllActiveOrdersEnabled(Boolean(enabled))
    )
  );

  ipcMain.handle(
    'settings:update-order-quantity-decimals-enabled',
    wrap(async (enabled: boolean) =>
      createSettingsService(await databaseManager.getDb()).updateOrderQuantityDecimalsEnabled(Boolean(enabled))
    )
  );

  ipcMain.handle(
  'settings:update-order-protection-password',
  wrap(async (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) =>
    createSettingsService(await databaseManager.getDb()).updateOrderProtectionPassword(input)
  )
);

  ipcMain.handle(
    'reports:summary',
    wrap(async (from?: string, to?: string) =>
      createReportsService(await databaseManager.getDb()).summary(from, to)
    )
  );

  ipcMain.handle(
    'reports:inventory-general',
    wrap(async (from?: string, to?: string) =>
      createReportsService(await databaseManager.getDb()).inventoryGeneral(from, to)
    )
  );

  ipcMain.handle(
    'printers:list',
    wrap(async () => printerService.listPrinters())
  );

  ipcMain.handle(
    'printer:open-drawer',
    wrap(async (printerName?: string) => printerService.openDrawer(printerName))
  );

  // Impresión reforzada: un trabajo independiente por copia. El renderer
  // llama a este canal una vez por copia y espera la confirmación antes de
  // pedir la siguiente. Nunca abre el cajón de dinero.
  ipcMain.handle(
    'printer:print-copy',
    async (
      event,
      input?: { document?: string; copyIndex?: number; copiesTotal?: number }
    ) => {
      try {
        const settings = createSettingsService(await databaseManager.getDb());
        const forceApplicationCopies = await settings.getPrintForceApplicationCopiesEnabled();

        if (!forceApplicationCopies) {
          throw new Error(
            'La impresión reforzada de copias está desactivada en Configuración.'
          );
        }

        const printerName = await settings.getPrintForceCopiesPrinter();
        const copyIndex = Number(input?.copyIndex ?? 1);
        const copiesTotal = Number(input?.copiesTotal ?? 1);
        const document = String(input?.document ?? 'documento');

        if (copyIndex === 1) {
          diagnosticLogger.info(
            'print',
            `document=${document} copiesRequested=${copiesTotal} forceApplicationCopies=true`
          );
        }

        const data = await printerService.printCopy(event.sender, {
          document,
          copyIndex,
          copiesTotal,
          printerName
        });

        return { success: true, data };
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error ? error.message : 'No fue posible enviar la copia a la impresora.'
        };
      }
    }
  );

  ipcMain.handle(
    'services:list',
    wrap(async (activeOnly?: boolean) => servicesManager.list(Boolean(activeOnly)))
  );

  ipcMain.handle(
    'warranties:list',
    wrap(async () => createWarrantiesService(await databaseManager.getDb()).list())
  );

  ipcMain.handle(
    'warranties:statuses',
    wrap(async () => createWarrantiesService(await databaseManager.getDb()).listStatuses())
  );

  ipcMain.handle(
    'warranties:create',
    wrap(async (input) => createWarrantiesService(await databaseManager.getDb()).create(input))
  );

  ipcMain.handle(
    'warranties:update-status',
    wrap(async (id: number, input) =>
      createWarrantiesService(await databaseManager.getDb()).updateStatus(id, input)
    )
  );

  ipcMain.handle(
    'services:create',
    wrap(async (input) => servicesManager.create(input))
  );

  ipcMain.handle(
    'services:update',
    wrap(async (id: number, input) => servicesManager.update(id, input))
  );

  ipcMain.handle(
    'services:delete',
    wrap(async (id: number) => servicesManager.remove(id))
  );

  ipcMain.handle('app:health', wrap(async () => databaseManager.healthCheck()));

  ipcMain.handle(
    'app:version-info',
    wrap(async () => {
      const db = await databaseManager.getDb().catch(() => null);
      let appliedMigrations: string[] = [];
      let snapshotHasObservations = false;

      if (db) {
        try {
          const migrations = await db
            .selectFrom('schema_migrations')
            .select(['name'])
            .orderBy('name')
            .execute();
          appliedMigrations = migrations.map((row) => String(row.name));
        } catch {
          // schema_migrations puede no existir en la primera ejecución.
        }

        try {
          const columns = await import('kysely').then(({ sql }) =>
            sql<{ column_name: string }>`
              SELECT COLUMN_NAME AS column_name
              FROM information_schema.columns
              WHERE table_schema = DATABASE()
                AND table_name = 'invoice_items_snapshot'
                AND column_name IN ('customer_observations', 'internal_observations')
            `.execute(db)
          );
          snapshotHasObservations = columns.rows.length === 2;
        } catch {
          snapshotHasObservations = false;
        }
      }

      return {
        version: app.getVersion(),
        isPackaged: app.isPackaged,
        logPath: diagnosticLogger.getCurrentLogPath(),
        logDir: diagnosticLogger.getLogDir(),
        appliedMigrations,
        snapshotHasObservations
      };
    })
  );

  ipcMain.handle(
    'app:check-for-updates',
    wrap(async () => checkForUpdates('manual'))
  );

  ipcMain.handle(
    'app:update-status',
    wrap(async () => ({
      status: getCurrentAutoUpdateStatus(),
      currentVersion: app.getVersion(),
      logPath: getAutoUpdateLogPath()
    }))
  );

  ipcMain.handle(
    'app:install-update',
    wrap(async () => ({ launched: installDownloadedUpdate() }))
  );

  ipcMain.handle(
    'app:restart',
    wrap(async () => {
      app.relaunch();
      app.exit(0);
      return { restarted: true };
    })
  );

  ipcMain.handle(
    'app:quit',
    wrap(async () => {
      app.quit();
      return { quit: true };
    })
  );

  ipcMain.handle(
    'app:open-external',
    wrap(async ({ url }: ExternalLinkPayload) => {
      await shell.openExternal(url);
      return { opened: true };
    })
  );

  ipcMain.handle(
    'app:print-to-pdf',
    async (
      event,
      input?: {
        defaultFileName?: string;
        pageSize?: 'A4' | 'Letter' | 'Legal' | 'Tabloid';
        landscape?: boolean;
        preferCssPageSize?: boolean;
      }
    ) => {
    try {
      const webContents = event.sender;
      const defaultFileName = String(input?.defaultFileName ?? 'documento.pdf').trim() || 'documento.pdf';

      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Guardar PDF',
        defaultPath: defaultFileName.endsWith('.pdf') ? defaultFileName : `${defaultFileName}.pdf`,
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
      });

      if (canceled || !filePath) {
        return { success: true, data: { saved: false, path: null } };
      }

      await ensurePrintableFrameReady(webContents);
      const pdf = await webContents.printToPDF({
        ...resolvePdfOptions(input)
      });

      await writeFile(filePath, pdf);

      return { success: true, data: { saved: true, path: filePath } };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'No fue posible generar el PDF.'
      };
    }
  }
);

  ipcMain.handle(
    'app:print-to-pdf-auto',
    async (
      event,
      input?: {
        defaultFileName?: string;
        targetDir?: string | null;
        subfolder?: string | null;
        pageSize?: 'A4' | 'Letter' | 'Legal' | 'Tabloid';
        landscape?: boolean;
        preferCssPageSize?: boolean;
      }
    ) => {
      try {
        const webContents = event.sender;
        const defaultFileName = String(input?.defaultFileName ?? 'documento.pdf').trim() || 'documento.pdf';
        const safeName = defaultFileName.endsWith('.pdf') ? defaultFileName : `${defaultFileName}.pdf`;
        const resolvedBaseDir = String(input?.targetDir ?? '').trim() || path.join(app.getPath('documents'), 'LavaSuite');
        const subfolder = String(input?.subfolder ?? '').trim();
        const outputDir = subfolder ? path.join(resolvedBaseDir, subfolder) : resolvedBaseDir;
        const outputPath = path.join(outputDir, safeName);

        await mkdir(outputDir, { recursive: true });

        await ensurePrintableFrameReady(webContents);
        const pdf = await webContents.printToPDF({
          ...resolvePdfOptions(input)
        });

        await writeFile(outputPath, pdf);

        return { success: true, data: { saved: true, path: outputPath } };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'No fue posible generar el PDF.'
        };
      }
    }
  );

  ipcMain.handle(
    'app:select-directory',
    wrap(async () => {
      const result = await dialog.showOpenDialog({
        title: 'Seleccionar carpeta',
        properties: ['openDirectory', 'createDirectory']
      });

      if (result.canceled || !result.filePaths.length) {
        return { selected: false, path: null };
      }

      return { selected: true, path: result.filePaths[0] };
    })
  );

  // Legacy db:save-config (V1 backward compat)
  ipcMain.handle(
    'db:save-config',
    wrap(async (config: DbConnectionConfig) => {
      await databaseManager.saveConfig(config);
      await databaseManager.migrate();
      return databaseManager.healthCheck();
    })
  );

  ipcMain.handle(
    'setup:create-database',
    wrap(async (input: SetupRootConnectionInput) =>
      initialSetupService.createDatabase(input)
    )
  );

  ipcMain.handle(
    'setup:initialize-schema',
    async (event, input: SetupRootConnectionInput) => {
      try {
        const data = await initialSetupService.initializeSchema(input, (progress) => {
          event.sender.send('setup:initialize-progress', progress);
        });

        return { success: true, data };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Error inesperado.'
        };
      }
    }
  );

  ipcMain.handle(
    'setup:finalize',
    wrap(async (input: SetupFinalizeInput) =>
      initialSetupService.finalizeSetup(input)
    )
  );

  ipcMain.handle(
    'auth:verify-password',
    wrap(async (password: string) =>
      createAuthService(await databaseManager.getDb()).verifyPassword(password)
    )
  );

  ipcMain.handle(
    'auth:login',
    wrap(async (input: LoginInput) => {
      const session = await createAuthService(await databaseManager.getDb()).login(input);
      setCurrentSessionUser(session);
      return session;
    })
  );

  ipcMain.handle(
    'auth:logout',
    wrap(async () => {
      clearCurrentSessionUser();
      return { success: true };
    })
  );

  ipcMain.handle(
    'settings:company',
    wrap(async () =>
      createSettingsService(await databaseManager.getDb()).getCompanySettings()
    )
  );

  ipcMain.handle(
    'clients:list',
    wrap(async () => createClientsService(await databaseManager.getDb()).list())
  );

  ipcMain.handle(
    'clients:search',
    wrap(async (term: string, limit?: number) =>
      createClientsService(await databaseManager.getDb()).searchByName(term, limit)
    )
  );

  ipcMain.handle(
    'clients:create',
    wrap(async (input: ClientInput & { force?: boolean }) =>
      createClientsService(await databaseManager.getDb()).create(input)
    )
  );

  ipcMain.handle(
    'clients:find-similar',
    wrap(async (input: { firstName: string; lastName: string; phone: string; excludeId?: number }) =>
      createClientsService(await databaseManager.getDb()).findSimilar(input)
    )
  );

  ipcMain.handle(
    'clients:merge',
    wrap(async (primaryId: number, duplicateId: number) =>
      createClientsService(await databaseManager.getDb()).merge(primaryId, duplicateId)
    )
  );

  ipcMain.handle(
    'clients:update',
    wrap(async (id: number, input: ClientInput) =>
      createClientsService(await databaseManager.getDb()).update(id, input)
    )
  );

  ipcMain.handle(
    'clients:delete',
    wrap(async (id: number) =>
      createClientsService(await databaseManager.getDb()).remove(id)
    )
  );

  ipcMain.handle(
    'orders:list',
    wrap(async () => createOrdersService(await databaseManager.getDb()).list())
  );

  ipcMain.handle(
    'orders:list-page',
    wrap(async (params: OrdersListParams) =>
      createOrdersService(await databaseManager.getDb()).listPage(params ?? {})
    )
  );

  ipcMain.handle(
    'orders:search',
    wrap(async (term: string, limit?: number) =>
      createOrdersService(await databaseManager.getDb()).search(term, limit)
    )
  );

  ipcMain.handle(
    'orders:detail',
    wrap(async (id: number) =>
      createOrdersService(await databaseManager.getDb()).detail(id)
    )
  );

  ipcMain.handle(
    'orders:create',
    wrap(async (input: OrderInput) =>
      createOrdersService(await databaseManager.getDb()).create(input)
    )
  );

  ipcMain.handle(
    'orders:catalogs',
    wrap(async () => createOrdersService(await databaseManager.getDb()).catalogs())
  );

  ipcMain.handle(
    'orders:update-status',
    wrap(async (orderId: number, statusId: number) =>
      createOrdersService(await databaseManager.getDb()).updateStatus(orderId, statusId)
    )
  );

  ipcMain.handle(
    'orders:update',
    wrap(async (orderId: number, input: OrderInput) =>
      createOrdersService(await databaseManager.getDb()).update(orderId, input)
    )
  );

  ipcMain.handle(
    'orders:cancel',
    wrap(async (orderId: number) =>
      createOrdersService(await databaseManager.getDb()).cancel(orderId)
    )
  );

  ipcMain.handle(
    'orders:inventory-summary',
    wrap(async () => createOrdersService(await databaseManager.getDb()).inventorySummary())
  );

  ipcMain.handle(
    'payments:list',
    wrap(async (orderId?: number) =>
      createPaymentsService(await databaseManager.getDb()).list(orderId)
    )
  );

  ipcMain.handle(
    'payments:create',
    wrap(async (input: PaymentInput) =>
      createPaymentsService(await databaseManager.getDb()).create(input)
    )
  );

  ipcMain.handle(
    'payments:create-batch',
    wrap(async (input: BatchPaymentInput) =>
      createPaymentsService(await databaseManager.getDb()).createBatch(input)
    )
  );

  ipcMain.handle(
    'payments:void',
    wrap(async (input: VoidPaymentInput) =>
      createPaymentsService(await databaseManager.getDb()).voidPayment(input)
    )
  );

  ipcMain.handle(
    'invoices:list',
    wrap(async () => createInvoicesService(await databaseManager.getDb()).list())
  );

  ipcMain.handle(
    'invoices:search',
    wrap(async (term: string, limit?: number) =>
      createInvoicesService(await databaseManager.getDb()).search(term, limit)
    )
  );

  ipcMain.handle(
    'invoices:detail',
    wrap(async (id: number) =>
      createInvoicesService(await databaseManager.getDb()).detail(id)
    )
  );

  ipcMain.handle(
    'invoices:create-from-order',
    wrap(async (orderId: number) =>
      createInvoicesService(await databaseManager.getDb()).createFromOrder(orderId)
    )
  );

  ipcMain.handle(
    'invoices:update-notes',
    wrap(async (orderId: number, notes: string | null) =>
      createInvoicesService(await databaseManager.getDb()).updateNotes(orderId, notes)
    )
  );

  ipcMain.handle(
  'cash:open',
  wrap(async (input: {
    openingAmount?: number;
    openedByName: string;
    openedByPhone: string;
  }) =>
    createCashService(await databaseManager.getDb()).open(input)
  )
);

  ipcMain.handle(
    'cash:close',
    wrap(async (declaredAmount: number) =>
      createCashService(await databaseManager.getDb()).close({ declaredAmount })
    )
  );

  ipcMain.handle(
    'cash:summary',
    wrap(async () => createCashService(await databaseManager.getDb()).summary())
  );

  ipcMain.handle(
    'cash:closure-detail',
    wrap(async (closureId: number) =>
      createCashService(await databaseManager.getDb()).getClosureDetail(closureId)
    )
  );

  ipcMain.handle(
    'cash:movement',
    wrap(async (input: { type: 'CASH_IN' | 'CASH_OUT'; amount: number; notes?: string | null }) =>
      createCashService(await databaseManager.getDb()).addMovement(input)
    )
  );

  ipcMain.handle(
    'cash:movements',
    wrap(async (args?: { sessionId?: number | null; limit?: number; offset?: number }) =>
      createCashService(await databaseManager.getDb()).listMovements(args)
    )
  );

  ipcMain.handle(
    'cash:closures',
    wrap(async (filter?: { from?: string | null; to?: string | null; limit?: number; offset?: number }) =>
      createCashService(await databaseManager.getDb()).listClosures(filter)
    )
  );

  ipcMain.handle(
    'expenses:list',
    wrap(async () => createExpensesService(await databaseManager.getDb()).list())
  );

  ipcMain.handle(
    'expenses:create',
    wrap(async (input) => createExpensesService(await databaseManager.getDb()).create(input))
  );

  ipcMain.handle(
    'expenses:categories',
    wrap(async () =>
      createExpensesService(await databaseManager.getDb()).listCategories()
    )
  );

  ipcMain.handle(
    'users:list-sellers',
    wrap(async () => createUsersService(await databaseManager.getDb()).listSellers())
  );

  ipcMain.handle(
    'users:update-seller',
    wrap(async (id: number, input) =>
      createUsersService(await databaseManager.getDb()).updateSeller(id, input)
    )
  );

  ipcMain.handle(
    'users:create-seller',
    wrap(async (input) =>
      createUsersService(await databaseManager.getDb()).createSeller(input)
    )
  );

  ipcMain.handle(
    'users:delete-seller',
    wrap(async (id: number) =>
      createUsersService(await databaseManager.getDb()).removeSeller(id)
    )
  );

  ipcMain.handle(
    'deliveries:list',
    wrap(async () => createDeliveriesService(await databaseManager.getDb()).list())
  );

  ipcMain.handle(
    'deliveries:create',
    wrap(async (input: DeliveryInput) =>
      createDeliveriesService(await databaseManager.getDb()).create(input)
    )
  );

  ipcMain.handle(
    'dashboard:summary',
    wrap(async () => createOrdersService(await databaseManager.getDb()).dashboard())
  );

  ipcMain.handle(
    'audit:list-days',
    wrap(async () => createAuditService(await databaseManager.getDb()).listDays())
  );

  ipcMain.handle(
    'audit:list-by-day',
    wrap(async (date: string) => createAuditService(await databaseManager.getDb()).listByDay(date))
  );

  ipcMain.handle(
    'ready-queue:list-pending',
    wrap(async () => createReadyQueueService(await databaseManager.getDb()).listPending())
  );

  ipcMain.handle(
    'ready-queue:stats',
    wrap(async () => createReadyQueueService(await databaseManager.getDb()).getStats())
  );

  ipcMain.handle(
    'ready-queue:confirm',
    wrap(async (queueId: number) => {
      const user = getCurrentSessionUser();
      await createReadyQueueService(await databaseManager.getDb()).confirmReady(queueId, user?.id ?? 0);
      return { success: true };
    })
  );

  ipcMain.handle(
    'ready-queue:confirm-and-ready',
    wrap(async (queueId: number) => {
      const user = getCurrentSessionUser();
      const db = await databaseManager.getDb();
      return createReadyQueueService(db).confirmAndMakeReady(queueId, user?.id ?? 0);
    })
  );

  ipcMain.handle(
    'ready-queue:reschedule',
    wrap(async (queueId: number, newDueDate: string) =>
      createReadyQueueService(await databaseManager.getDb()).rescheduleOrder(queueId, newDueDate)
    )
  );

  ipcMain.handle(
    'ready-queue:skip',
    wrap(async (queueId: number, notes?: string) =>
      createReadyQueueService(await databaseManager.getDb()).skipEntry(queueId, notes)
    )
  );

  ipcMain.handle(
    'message-queue:list',
    wrap(async (date?: string) =>
      createReadyQueueService(await databaseManager.getDb()).listMessageQueue(date)
    )
  );

  ipcMain.handle(
    'message-queue:mark-sent',
    wrap(async (messageId: number) =>
      createReadyQueueService(await databaseManager.getDb()).markMessageSent(messageId)
    )
  );

  ipcMain.handle(
    'message-queue:mark-failed',
    wrap(async (messageId: number, errorMessage: string) =>
      createReadyQueueService(await databaseManager.getDb()).markMessageFailed(messageId, errorMessage)
    )
  );
};
