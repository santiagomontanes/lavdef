import type { SyncPushClient, SyncPushRequest, SyncPushResponse } from './types.js';

export type HttpPushClientOptions = {
  /** https://<ref>.supabase.co */
  supabaseUrl: string;
  /** Llave PÚBLICA (anon/publishable). Nunca la service_role. */
  publicKey: string;
  functionName?: string;
  timeoutMs?: number;
};

/**
 * Envía un lote a la función `sync-push`. Sin internet o con error del
 * servidor lanza una excepción: el ciclo la registra y reintenta luego.
 */
export const createHttpPushClient = (options: HttpPushClientOptions): SyncPushClient => {
  const url = `${options.supabaseUrl.replace(/\/$/, '')}/functions/v1/${options.functionName ?? 'sync-push'}`;
  const timeoutMs = options.timeoutMs ?? 30_000;

  return {
    async push(request: SyncPushRequest): Promise<SyncPushResponse> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: options.publicKey,
            Authorization: `Bearer ${options.publicKey}`
          },
          body: JSON.stringify(request),
          signal: controller.signal
        });
        const body = (await response.json().catch(() => null)) as SyncPushResponse | null;
        if (!response.ok) {
          return { ok: false, message: body?.message || `La nube respondió ${response.status}.` };
        }
        return body ?? { ok: false, message: 'Respuesta vacía de la nube.' };
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') {
          throw new Error('La nube no respondió a tiempo.');
        }
        throw new Error('Sin conexión con la nube.');
      } finally {
        clearTimeout(timer);
      }
    }
  };
};
