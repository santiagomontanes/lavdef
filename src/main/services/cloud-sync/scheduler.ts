import type { CloudSyncStatus } from '../../../shared/types.js';
import { featuresOf, normalizePlan } from '../../../shared/plan-features.js';
import type { CycleResult, SyncCredentials } from './types.js';

export type SchedulerDeps = {
  /** Interruptor "Nube" de Configuración (apagado por defecto). */
  isEnabled: () => Promise<boolean>;
  /** Plan de la licencia; solo se sincroniza si features.cloud es true. */
  getPlan: () => string;
  /** null si no hay licencia activada en este equipo. */
  getCredentials: () => SyncCredentials | null;
  runCycle: (credentials: SyncCredentials) => Promise<CycleResult>;
  onError?: (message: string) => void;
  now?: () => number;
  baseRetryMs?: number;
  maxRetryMs?: number;
};

/**
 * Decide cuándo corre un ciclo: solo si la nube está activada y el plan
 * de la licencia incluye la función `cloud`; nunca dos a la vez en este equipo; tras un fallo espera cada
 * vez más (1, 2, 4… min, máximo 30). Un fallo jamás se propaga: el programa
 * sigue funcionando igual sin nube.
 */
export class CloudSyncScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<CloudSyncStatus> | null = null;
  private consecutiveFailures = 0;
  private nextAttemptAt: number | null = null;
  private lastAttemptAt: number | null = null;
  private lastSuccessAt: number | null = null;
  private lastError: string | null = null;
  private pendingRows: number | null = null;
  private role: CloudSyncStatus['role'] = 'unknown';
  private enabledCache = false;

  constructor(private readonly deps: SchedulerDeps) {}

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  private retryDelay() {
    const base = this.deps.baseRetryMs ?? 60_000;
    const max = this.deps.maxRetryMs ?? 30 * 60_000;
    return Math.min(base * 2 ** Math.max(0, this.consecutiveFailures - 1), max);
  }

  start(intervalMs = 60_000, firstDelayMs = 15_000) {
    if (this.timer) return;
    const first = setTimeout(() => void this.tick(), firstDelayMs);
    first.unref?.();
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Corre un ciclo si toca. `force` ignora la espera tras fallos ("Sincronizar ahora"). */
  async tick(force = false): Promise<CloudSyncStatus> {
    if (this.running) return this.running;
    this.running = this.doTick(force).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async doTick(force: boolean): Promise<CloudSyncStatus> {
    try {
      this.enabledCache = await this.deps.isEnabled();
    } catch {
      // Sin base de datos configurada todavía: nada que hacer.
      this.enabledCache = false;
    }
    const cloudAllowed = featuresOf(this.deps.getPlan()).cloud;
    const credentials = this.deps.getCredentials();

    if (!this.enabledCache || !cloudAllowed || !credentials) return this.snapshot(false);
    if (!force && this.nextAttemptAt !== null && this.now() < this.nextAttemptAt) {
      return this.snapshot(false);
    }

    this.lastAttemptAt = this.now();
    try {
      const result = await this.deps.runCycle(credentials);
      this.consecutiveFailures = 0;
      this.nextAttemptAt = null;
      this.lastError = null;
      if (result.outcome === 'not-leader') {
        this.role = 'standby';
      } else {
        this.role = 'leader';
        this.lastSuccessAt = this.now();
        this.pendingRows = result.pendingRows;
      }
    } catch (error) {
      this.consecutiveFailures += 1;
      this.nextAttemptAt = this.now() + this.retryDelay();
      this.lastError = error instanceof Error ? error.message : String(error);
      this.deps.onError?.(this.lastError);
    }
    return this.snapshot(false);
  }

  async getStatus(): Promise<CloudSyncStatus> {
    try {
      this.enabledCache = await this.deps.isEnabled();
    } catch {
      this.enabledCache = false;
    }
    return this.snapshot(Boolean(this.running));
  }

  private snapshot(running: boolean): CloudSyncStatus {
    const plan = normalizePlan(this.deps.getPlan());
    const iso = (value: number | null) => (value === null ? null : new Date(value).toISOString());
    return {
      enabled: this.enabledCache,
      plan,
      planAllowed: featuresOf(plan).cloud,
      hasLicense: this.deps.getCredentials() !== null,
      running,
      role: this.role,
      lastAttemptAt: iso(this.lastAttemptAt),
      lastSuccessAt: iso(this.lastSuccessAt),
      pendingRows: this.pendingRows,
      lastError: this.lastError,
      consecutiveFailures: this.consecutiveFailures,
      nextAttemptAt: iso(this.nextAttemptAt)
    };
  }
}
