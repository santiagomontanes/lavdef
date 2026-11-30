import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CloudSyncStatus, SessionUser } from '@shared/types';
import { api } from '@renderer/services/api';
import { Button, DataTable, Input, PageHeader } from '@renderer/ui/components';

export const SettingsPage = ({ user }: { user: SessionUser }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<any>({});
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [pdfDirInput, setPdfDirInput] = useState('');
  const [pdfDirError, setPdfDirError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ['company-settings'],
    queryFn: api.companySettings,
    enabled: unlocked
  });

  const { data: backups = [] } = useQuery({
    queryKey: ['backups'],
    queryFn: api.listBackups,
    enabled: unlocked
  });

  const {
    data: runtimeDiagnostics,
    refetch: refetchRuntimeDiagnostics,
    isFetching: isRuntimeDiagnosticsLoading
  } = useQuery({
    queryKey: ['runtime-diagnostics'],
    queryFn: api.runtimeDiagnostics,
    enabled: unlocked
  });

  const { data: pdfOutputDir } = useQuery({
    queryKey: ['pdf-output-dir'],
    queryFn: async () => {
      try {
        return await api.getPdfOutputDir();
      } catch {
        return null;
      }
    },
    enabled: unlocked
  });

  const { data: autoReadyByDueDateEnabled = true } = useQuery({
    queryKey: ['auto-ready-by-due-date-enabled'],
    queryFn: api.getAutoReadyByDueDateEnabled,
    enabled: unlocked
  });

  const { data: invoiceShowAllActiveOrdersEnabled = true } = useQuery({
    queryKey: ['invoice-show-all-active-orders-enabled'],
    queryFn: api.getInvoiceShowAllActiveOrdersEnabled,
    enabled: unlocked
  });

  const { data: invoiceShowBarcodeEnabled = true } = useQuery({
    queryKey: ['invoice-show-barcode-enabled'],
    queryFn: api.getInvoiceShowBarcodeEnabled,
    enabled: unlocked
  });

  const { data: orderQuantityDecimalsEnabled = false } = useQuery({
    queryKey: ['order-quantity-decimals-enabled'],
    queryFn: api.getOrderQuantityDecimalsEnabled,
    enabled: unlocked
  });

  const { data: disableGpuRenderingEnabled = false } = useQuery({
    queryKey: ['disable-gpu-rendering-enabled'],
    queryFn: api.getDisableGpuRenderingEnabled,
    enabled: unlocked
  });

  const { data: printForceApplicationCopies = false } = useQuery({
    queryKey: ['print-force-application-copies-enabled'],
    queryFn: api.getPrintForceApplicationCopiesEnabled,
    enabled: unlocked
  });

  const { data: printForceCopiesPrinter = null } = useQuery({
    queryKey: ['print-force-copies-printer'],
    queryFn: api.getPrintForceCopiesPrinter,
    enabled: unlocked
  });

  const { data: availablePrinters = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: async () => {
      try {
        return await api.listPrinters();
      } catch {
        return [];
      }
    },
    enabled: unlocked
  });

  useEffect(() => {
    if (unlocked && data) setForm(data);
  }, [unlocked, data]);

  useEffect(() => {
    if (!unlocked) return;
    setPdfDirInput(pdfOutputDir ?? '');
  }, [unlocked, pdfOutputDir]);

  const [driveUploadStatus, setDriveUploadStatus] = useState<'idle' | 'uploading' | 'refreshing' | 'reauth-required'>('idle');

  const connectDriveMutation = useMutation({
    mutationFn: api.connectDriveBackup,
    onSuccess: () => setDriveUploadStatus('idle')
  });

  const uploadBackupMutation = useMutation({
    mutationFn: () => {
      setDriveUploadStatus('uploading');
      const unsubscribe = (window.desktopApi as any).onBackupUploadProgress?.((status: string) => {
        if (status === 'refreshing') setDriveUploadStatus('refreshing');
      });
      return api.uploadBackupToDrive().finally(() => { try { unsubscribe?.(); } catch {} });
    },
    onSuccess: async () => {
      setDriveUploadStatus('idle');
      await queryClient.invalidateQueries({ queryKey: ['backups'] });
    },
    onError: (error: Error) => {
      if (error.message.startsWith('REAUTH_REQUIRED:')) {
        setDriveUploadStatus('reauth-required');
      } else {
        setDriveUploadStatus('idle');
      }
    }
  });

  const updateAdminPasswordMutation = useMutation({
    mutationFn: api.updateOrderProtectionPassword,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['order-protection-password'] });

      setCurrentAdminPassword('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
    }
  });

  const updatePdfDirMutation = useMutation({
    mutationFn: api.updatePdfOutputDir,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['pdf-output-dir'] });
    }
  });

  const updateAutoReadyMutation = useMutation({
    mutationFn: api.updateAutoReadyByDueDateEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auto-ready-by-due-date-enabled'] });
    }
  });

  const updateInvoiceActiveOrdersModeMutation = useMutation({
    mutationFn: api.updateInvoiceShowAllActiveOrdersEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['invoice-show-all-active-orders-enabled'] });
    }
  });

  const updateInvoiceShowBarcodeMutation = useMutation({
    mutationFn: api.updateInvoiceShowBarcodeEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['invoice-show-barcode-enabled'] });
    }
  });

  const updateOrderQuantityDecimalsMutation = useMutation({
    mutationFn: api.updateOrderQuantityDecimalsEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['order-quantity-decimals-enabled'] });
    }
  });

  const { data: cloudSync } = useQuery({
    queryKey: ['cloud-sync-status'],
    queryFn: api.getCloudSyncStatus,
    enabled: unlocked,
    refetchInterval: unlocked ? 5000 : false
  });

  const setCloudSyncEnabledMutation = useMutation({
    mutationFn: api.setCloudSyncEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['cloud-sync-status'] });
    }
  });

  const runCloudSyncNowMutation = useMutation({
    mutationFn: api.runCloudSyncNow,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['cloud-sync-status'] });
    }
  });

  const updateDisableGpuRenderingMutation = useMutation({
    mutationFn: api.updateDisableGpuRenderingEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['disable-gpu-rendering-enabled'] });
    }
  });

  const updatePrintForceCopiesMutation = useMutation({
    mutationFn: api.updatePrintForceApplicationCopiesEnabled,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['print-force-application-copies-enabled'] });
    }
  });

  const updatePrintForceCopiesPrinterMutation = useMutation({
    mutationFn: api.updatePrintForceCopiesPrinter,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['print-force-copies-printer'] });
    }
  });

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwLoading(true);
    try {
      await api.login({ username: user.username, password: pwInput });
      setUnlocked(true);
    } catch {
      setPwError('Contraseña incorrecta. Intenta de nuevo.');
    } finally {
      setPwLoading(false);
    }
  };

  if (!unlocked) {
    return (
      <section className="stack-gap">
        <PageHeader title="Configuración" subtitle="Se requiere tu contraseña para continuar." />
        <div className="card-panel narrow-panel">
          <form className="stack-gap" onSubmit={handleUnlock}>
            <label>
              <span>Contraseña</span>
              <Input
                type="password"
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                placeholder="Ingresa tu contraseña de sesión"
                autoFocus
              />
            </label>
            {pwError && <p className="error-text">{pwError}</p>}
            <div className="form-actions">
              <Button type="submit" disabled={pwLoading || !pwInput.trim()}>
                {pwLoading ? 'Verificando...' : 'Confirmar y continuar'}
              </Button>
            </div>
          </form>
        </div>
      </section>
    );
  }

  const handleSave = async () => {
    setSaveSuccess(false);
    await api.updateCompanySettings(form);
    await refetch();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();

    reader.onload = () => {
      setForm((prev: any) => ({
        ...prev,
        logoBase64: reader.result
      }));
    };

    reader.readAsDataURL(file);
  };

  return (
    <section className="stack-gap">
      <PageHeader
        title="Configuración"
        subtitle="Datos del negocio, políticas, seguridad y backups."
      />

      <div className="card-panel stack-gap">
        <label>
          <span>Nombre comercial</span>
          <Input
            value={form.companyName || ''}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          />
        </label>

        <label>
          <span>NIT</span>
          <Input
            value={form.nit || ''}
            onChange={(e) => setForm({ ...form, nit: e.target.value })}
          />
        </label>

        <label>
          <span>Nombre legal</span>
          <Input
            value={form.legalName || ''}
            onChange={(e) => setForm({ ...form, legalName: e.target.value })}
          />
        </label>

        <label>
          <span>Teléfono</span>
          <Input
            value={form.phone || ''}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </label>

        <label>
          <span>Email</span>
          <Input
            value={form.email || ''}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>

        <label>
          <span>Dirección</span>
          <Input
            value={form.address || ''}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </label>

        <label>
          <span>Logo</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                handleLogoUpload(e.target.files[0]);
              }
            }}
          />
        </label>

        {form.logoBase64 && (
          <div className="card-panel card-muted">
            <p className="form-subtitle">Vista previa del logo</p>
            <img
              src={form.logoBase64}
              alt="Logo del negocio"
              className="logo-preview"
            />
          </div>
        )}

        <label>
          <span>Políticas del negocio (factura y WhatsApp)</span>
          <textarea
            rows={6}
            value={form.invoicePolicies || ''}
            onChange={(e) =>
              setForm({ ...form, invoicePolicies: e.target.value })
            }
            placeholder="Ej: No nos hacemos responsables por prendas no reclamadas en 30 días..."
            className="field notes-field"
          />
        </label>

        <div className="form-actions">
          <Button onClick={handleSave}>
            Guardar configuración
          </Button>
        </div>
        {saveSuccess && (
          <p className="success-text" role="status">Configuración guardada correctamente</p>
        )}
      </div>

      <div className="card-panel stack-gap">
  <h3>Seguridad de órdenes</h3>

  <label>
    <span>Contraseña administrativa actual</span>
    <Input
      type="password"
      value={currentAdminPassword}
      onChange={(e) => setCurrentAdminPassword(e.target.value)}
      placeholder="Ingresa la contraseña actual"
    />
  </label>

  <label>
    <span>Nueva contraseña administrativa</span>
    <Input
      type="password"
      value={newAdminPassword}
      onChange={(e) => setNewAdminPassword(e.target.value)}
      placeholder="Ingresa la nueva contraseña"
    />
  </label>

  <label>
    <span>Confirmar nueva contraseña</span>
    <Input
      type="password"
      value={confirmAdminPassword}
      onChange={(e) => setConfirmAdminPassword(e.target.value)}
      placeholder="Repite la nueva contraseña"
    />
  </label>

  <div className="form-actions">
    <Button
      onClick={() =>
        updateAdminPasswordMutation.mutate({
          currentPassword: currentAdminPassword,
          newPassword: newAdminPassword,
          confirmPassword: confirmAdminPassword
        })
      }
      disabled={updateAdminPasswordMutation.isPending}
    >
      {updateAdminPasswordMutation.isPending
        ? 'Guardando...'
        : 'Actualizar contraseña'}
    </Button>
  </div>

  {updateAdminPasswordMutation.isError && (
    <p className="error-text">
      {(updateAdminPasswordMutation.error as Error).message}
    </p>
  )}

  {updateAdminPasswordMutation.isSuccess && (
    <p className="success-text" role="status">
      Contraseña administrativa actualizada correctamente.
    </p>
  )}
</div>

      <div className="card-panel stack-gap">
        <h3>Automatización de órdenes</h3>

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={autoReadyByDueDateEnabled}
            onChange={(e) => updateAutoReadyMutation.mutate(e.target.checked)}
            disabled={updateAutoReadyMutation.isPending}
          />
          <div>
            <strong>Cambio automático a "Lista" por fecha promesa</strong>
            <p className="toggle-desc">
              Si se desactiva, las órdenes vencidas seguirán apareciendo para revisión,
              pero no cambiarán automáticamente a "Lista".
            </p>
          </div>
        </label>

        {updateAutoReadyMutation.isError && (
          <p className="error-text">
            {(updateAutoReadyMutation.error as Error).message}
          </p>
        )}

        {updateAutoReadyMutation.isSuccess && (
          <p className="success-text" role="status">
            Preferencia de automatización actualizada correctamente.
          </p>
        )}
      </div>

      <div className="card-panel stack-gap">
        <h3>Automatización de cantidades</h3>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={orderQuantityDecimalsEnabled}
            onChange={(e) => updateOrderQuantityDecimalsMutation.mutate(e.target.checked)}
            disabled={updateOrderQuantityDecimalsMutation.isPending}
          />
          <div>
            <strong>Permitir cantidades decimales en órdenes</strong>
            <p className="toggle-desc">
              Si se activa, la cantidad podrá usar valores como 1.5 o 1.8. Si se desactiva, la captura nueva usará solo enteros.
            </p>
          </div>
        </label>

        {updateOrderQuantityDecimalsMutation.isError && (
          <p className="error-text">
            {(updateOrderQuantityDecimalsMutation.error as Error).message}
          </p>
        )}

        {updateOrderQuantityDecimalsMutation.isSuccess && (
          <p className="success-text" role="status">
            Preferencia de cantidades actualizada correctamente.
          </p>
        )}
      </div>

      <div className="card-panel stack-gap">
        <h3>Compatibilidad de video</h3>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={disableGpuRenderingEnabled}
            onChange={(e) => updateDisableGpuRenderingMutation.mutate(e.target.checked)}
            disabled={updateDisableGpuRenderingMutation.isPending}
          />
          <div>
            <strong>Iniciar sin renderizado por GPU</strong>
            <p className="toggle-desc">
              Si se activa, el programa arrancará usando CPU en lugar de aceleración por hardware.
              Úsalo si este computador presenta fallas de video, congelamientos o pantallazos azules.
            </p>
          </div>
        </label>

        <p className="field-hint is-warning">
          Este cambio aplica en el siguiente reinicio de la aplicación.
        </p>

        <div className="form-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() => api.restartApp()}
          >
            Reiniciar ahora
          </Button>
        </div>

        {updateDisableGpuRenderingMutation.isError && (
          <p className="error-text">
            {(updateDisableGpuRenderingMutation.error as Error).message}
          </p>
        )}

        {updateDisableGpuRenderingMutation.isSuccess && (
          <p className="success-text" role="status">
            Preferencia de video actualizada correctamente.
          </p>
        )}
      </div>

      <div className="card-panel stack-gap">
        <h3>Impresión</h3>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={printForceApplicationCopies}
            onChange={(e) => updatePrintForceCopiesMutation.mutate(e.target.checked)}
            disabled={updatePrintForceCopiesMutation.isPending}
          />
          <div>
            <strong>Forzar múltiples copias desde la aplicación</strong>
            <p className="toggle-desc">
              Activa esta opción si tu impresora ignora la cantidad de copias seleccionada. La
              aplicación enviará cada copia como un trabajo de impresión independiente.
            </p>
            <p className="toggle-desc">
              Con la opción activada la factura se envía directo a la impresora (sin el diálogo de
              Windows) y en la pantalla de factura podrás elegir cuántas copias imprimir.
            </p>
          </div>
        </label>

        {printForceApplicationCopies && (
          <label>
            <span>Impresora para la impresión reforzada</span>
            <select
              className="field"
              value={printForceCopiesPrinter ?? ''}
              onChange={(e) =>
                updatePrintForceCopiesPrinterMutation.mutate(e.target.value || null)
              }
              disabled={updatePrintForceCopiesPrinterMutation.isPending}
            >
              <option value="">Impresora predeterminada de Windows</option>
              {availablePrinters.map((printer) => (
                <option key={printer.name} value={printer.name}>
                  {printer.name}
                  {printer.isDefault ? ' (predeterminada)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        {(updatePrintForceCopiesMutation.isError ||
          updatePrintForceCopiesPrinterMutation.isError) && (
          <p className="error-text">
            {
              ((updatePrintForceCopiesMutation.error ??
                updatePrintForceCopiesPrinterMutation.error) as Error).message
            }
          </p>
        )}

        {(updatePrintForceCopiesMutation.isSuccess ||
          updatePrintForceCopiesPrinterMutation.isSuccess) && (
          <p className="success-text" role="status">
            Preferencia de impresión actualizada correctamente.
          </p>
        )}
      </div>

      <div className="card-panel stack-gap">
        <h3>PDF y Facturas</h3>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={invoiceShowAllActiveOrdersEnabled}
            onChange={(e) => updateInvoiceActiveOrdersModeMutation.mutate(e.target.checked)}
            disabled={updateInvoiceActiveOrdersModeMutation.isPending}
          />
          <div>
            <strong>Mostrar todas las órdenes pendientes del cliente en la factura</strong>
            <p className="toggle-desc">
              Si se desactiva, la factura solo mostrará un resumen corto de las órdenes por reclamar.
            </p>
          </div>
        </label>

        {updateInvoiceActiveOrdersModeMutation.isError && (
          <p className="error-text">
            {(updateInvoiceActiveOrdersModeMutation.error as Error).message}
          </p>
        )}

        {updateInvoiceActiveOrdersModeMutation.isSuccess && (
          <p className="success-text" role="status">
            Preferencia de visualización de facturas actualizada correctamente.
          </p>
        )}

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={invoiceShowBarcodeEnabled}
            onChange={(e) => updateInvoiceShowBarcodeMutation.mutate(e.target.checked)}
            disabled={updateInvoiceShowBarcodeMutation.isPending}
          />
          <div>
            <strong>Mostrar el código de barras en la factura</strong>
            <p className="toggle-desc">
              Si se desactiva, la factura no imprime el código de barras y se ahorra espacio de papel.
            </p>
          </div>
        </label>

        {updateInvoiceShowBarcodeMutation.isError && (
          <p className="error-text">
            {(updateInvoiceShowBarcodeMutation.error as Error).message}
          </p>
        )}

        {updateInvoiceShowBarcodeMutation.isSuccess && (
          <p className="success-text" role="status">
            Preferencia del código de barras actualizada correctamente.
          </p>
        )}

        <label>
          <span>Carpeta de guardado PDF (facturas/reportes)</span>
          <Input
            value={pdfDirInput}
            onChange={(e) => setPdfDirInput(e.target.value)}
            placeholder="Ej: /Users/tuusuario/Documents/LavaSuite/Facturas"
          />
        </label>
        <div className="form-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              setPdfDirError('');
              try {
                const result = await api.selectDirectory();
                if (result.selected && result.path) {
                  setPdfDirInput(result.path);
                }
              } catch (error) {
                setPdfDirError((error as Error).message);
              }
            }}
          >
            Seleccionar carpeta
          </Button>
          <Button
            type="button"
            onClick={() => {
              setPdfDirError('');
              updatePdfDirMutation.mutate(pdfDirInput || null);
            }}
            disabled={updatePdfDirMutation.isPending}
          >
            {updatePdfDirMutation.isPending ? 'Guardando...' : 'Guardar carpeta PDF'}
          </Button>
        </div>
        <p className="field-hint">
          Aquí se guarda automáticamente la exportación de facturas y reportes.
        </p>
        {updatePdfDirMutation.isError && (
          <p className="error-text">{(updatePdfDirMutation.error as Error).message}</p>
        )}
        {pdfDirError && <p className="error-text">{pdfDirError}</p>}
        {updatePdfDirMutation.isSuccess && (
          <p className="success-text" role="status">Carpeta PDF actualizada.</p>
        )}
      </div>

      <div className="card-panel stack-gap">
        <h3>Diagnóstico runtime (build autocontenida)</h3>
        <p className="muted-text">
          Estado de dependencias críticas para instalación Windows.
        </p>

        <div className="form-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() => refetchRuntimeDiagnostics()}
            disabled={isRuntimeDiagnosticsLoading}
          >
            {isRuntimeDiagnosticsLoading ? 'Verificando...' : 'Revalidar diagnóstico'}
          </Button>
        </div>

        {runtimeDiagnostics ? (
          <>
            <div className="runtime-info">
              <span><strong>Plataforma:</strong> {runtimeDiagnostics.platform}</span>
              <span><strong>Empaquetada:</strong> {runtimeDiagnostics.isPackaged ? 'Sí' : 'No'}</span>
              <span><strong>appPath:</strong> {runtimeDiagnostics.appPath}</span>
              <span><strong>resourcesPath:</strong> {runtimeDiagnostics.resourcesPath}</span>
            </div>

            <DataTable
              rows={runtimeDiagnostics.checks}
              columns={[
                {
                  key: 'check',
                  header: 'Chequeo',
                  render: (row) => row.key
                },
                {
                  key: 'status',
                  header: 'Estado',
                  render: (row) => (
                    <span
                      className={`check-pill ${
                        row.status === 'ok' ? 'is-ok' : row.status === 'warning' ? 'is-warning' : 'is-error'
                      }`}
                    >
                      {row.status}
                    </span>
                  )
                },
                {
                  key: 'required',
                  header: 'Requerido',
                  render: (row) => (row.required ? 'Sí' : 'No')
                },
                {
                  key: 'message',
                  header: 'Mensaje',
                  render: (row) => row.message
                },
                {
                  key: 'path',
                  header: 'Ruta detectada',
                  render: (row) => row.resolvedPath || '—'
                }
              ]}
            />
          </>
        ) : (
          <p className="muted-text">
            Ejecuta “Revalidar diagnóstico” para obtener el estado actual.
          </p>
        )}
      </div>

      <div className="card-panel stack-gap">
        <h3>Backups en Google Drive</h3>

        {driveUploadStatus === 'reauth-required' && (
          <div className="alert-warning">
            Tu conexión con Google Drive expiró. Por favor haz clic en{' '}
            <strong>"Conectar Google Drive"</strong> para reconectar.
          </div>
        )}

        <div className="form-actions">
          <Button
            onClick={() => {
              setDriveUploadStatus('idle');
              connectDriveMutation.mutate();
            }}
            disabled={connectDriveMutation.isPending}
          >
            {connectDriveMutation.isPending ? 'Conectando...' : 'Conectar Google Drive'}
          </Button>

          <Button
            variant="secondary"
            onClick={() => uploadBackupMutation.mutate()}
            disabled={uploadBackupMutation.isPending || driveUploadStatus === 'reauth-required'}
          >
            {driveUploadStatus === 'refreshing'
              ? 'Reconectando con Google Drive...'
              : uploadBackupMutation.isPending
                ? 'Subiendo...'
                : 'Crear backup y subir'}
          </Button>
        </div>

        {connectDriveMutation.isError && (
          <p className="error-text">
            {(connectDriveMutation.error as Error).message}
          </p>
        )}

        {uploadBackupMutation.isError && driveUploadStatus !== 'reauth-required' && (
          <p className="error-text">
            {(uploadBackupMutation.error as Error).message.replace(/^REAUTH_REQUIRED:\s*/, '')}
          </p>
        )}

        {connectDriveMutation.data && (
          <p>{connectDriveMutation.data.message}</p>
        )}

        {uploadBackupMutation.data && (
          <p>{uploadBackupMutation.data.message}</p>
        )}

        <DataTable
          rows={backups}
          columns={[
            {
              key: 'file',
              header: 'Archivo',
              render: (row) => row.file_name
            },
            {
              key: 'status',
              header: 'Estado',
              render: (row) => row.status
            },
            {
              key: 'message',
              header: 'Mensaje',
              render: (row) => row.message || '—'
            },
            {
              key: 'date',
              header: 'Fecha',
              render: (row) =>
                row.created_at
                  ? new Date(row.created_at).toLocaleString('es-CO')
                  : '—'
            }
          ]}
        />
      </div>

      <CloudSyncPanel
        status={cloudSync}
        onToggle={(enabled) => setCloudSyncEnabledMutation.mutate(enabled)}
        toggling={setCloudSyncEnabledMutation.isPending}
        onRunNow={() => runCloudSyncNowMutation.mutate()}
        runningNow={runCloudSyncNowMutation.isPending}
        error={
          (setCloudSyncEnabledMutation.error as Error | null)?.message ??
          (runCloudSyncNowMutation.error as Error | null)?.message ??
          null
        }
      />
    </section>
  );
};

const formatDateTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString('es-CO') : '—';

const CloudSyncPanel = ({
  status,
  onToggle,
  toggling,
  onRunNow,
  runningNow,
  error
}: {
  status: CloudSyncStatus | undefined;
  onToggle: (enabled: boolean) => void;
  toggling: boolean;
  onRunNow: () => void;
  runningNow: boolean;
  error: string | null;
}) => {
  const planAllowed = Boolean(status?.planAllowed);
  const enabled = Boolean(status?.enabled);

  const stateLabel = !status
    ? 'Cargando…'
    : !planAllowed
      ? 'No incluida en tu plan'
      : !enabled
        ? 'Desactivada'
        : status.running || runningNow
          ? 'Sincronizando…'
          : status.lastError
            ? 'Con errores (se reintentará)'
            : status.role === 'standby'
              ? 'Activa en otro equipo'
              : 'Activa';

  return (
    <div className="card-panel stack-gap">
      <h3>Nube</h3>

      <label className="toggle-row">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggle(e.target.checked)}
          disabled={toggling || !planAllowed}
        />
        <div>
          <strong>Copia en la nube</strong>
          <p className="toggle-desc">
            Envía una copia de órdenes, clientes, pagos y caja a la nube cada minuto. El programa
            sigue trabajando igual sin internet: los cambios se envían cuando vuelva la conexión.
            Las fotos y adjuntos nunca se suben.
          </p>
        </div>
      </label>

      {status && !planAllowed && (
        <p className="field-hint is-warning">
          La nube está incluida en los planes Pro y ProMax (plan actual: {status.plan}).
        </p>
      )}

      {status && planAllowed && !status.hasLicense && (
        <p className="field-hint is-warning">Activa la licencia en este equipo para usar la nube.</p>
      )}

      <dl className="cloud-sync-status">
        <dt>Estado</dt>
        <dd>{stateLabel}</dd>
        <dt>Último envío correcto</dt>
        <dd>{formatDateTime(status?.sharedLastSuccessAt ?? status?.lastSuccessAt)}</dd>
        <dt>Pendientes</dt>
        <dd>{status?.pendingRows ?? '—'}</dd>
        {status?.lastError && (
          <>
            <dt>Último error</dt>
            <dd>{status.lastError}</dd>
            <dt>Próximo intento</dt>
            <dd>{formatDateTime(status.nextAttemptAt)}</dd>
          </>
        )}
      </dl>

      <div className="form-actions">
        <Button
          type="button"
          variant="secondary"
          onClick={onRunNow}
          disabled={!planAllowed || !enabled || runningNow || Boolean(status?.running)}
        >
          {runningNow ? 'Sincronizando…' : 'Sincronizar ahora'}
        </Button>
      </div>

      {error && <p className="error-text">{error}</p>}
    </div>
  );
};
