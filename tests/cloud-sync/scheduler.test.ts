import { describe, expect, it, vi } from 'vitest';
import { CloudSyncScheduler } from '../../src/main/services/cloud-sync/scheduler';
import type { CycleResult } from '../../src/main/services/cloud-sync/types';

const okResult: CycleResult = { outcome: 'ok', pushedRows: 1, pushedTombstones: 0, batches: 1, pendingRows: 0, durationMs: 5 };

const make = (overrides: Partial<ConstructorParameters<typeof CloudSyncScheduler>[0]> = {}) => {
  let now = 1_000_000;
  const runCycle = vi.fn(async (): Promise<CycleResult> => okResult);
  const scheduler = new CloudSyncScheduler({
    isEnabled: async () => true,
    getPlan: () => 'pro',
    getCredentials: () => ({ licenseKey: 'K', machineId: 'M' }),
    runCycle,
    now: () => now,
    ...overrides
  });
  return { scheduler, runCycle, advance: (ms: number) => (now += ms) };
};

describe('planificador', () => {
  it('apagado por defecto: si "Nube" no está activada no corre', async () => {
    const { scheduler, runCycle } = make({ isEnabled: async () => false });
    const status = await scheduler.tick();
    expect(runCycle).not.toHaveBeenCalled();
    expect(status.enabled).toBe(false);
  });

  it('planes sin features.cloud (basic, black, desconocido) no sincronizan aunque esté activada', async () => {
    for (const plan of ['basic', 'black', '', 'gold']) {
      const { scheduler, runCycle } = make({ getPlan: () => plan });
      const status = await scheduler.tick(true);
      expect(runCycle, plan).not.toHaveBeenCalled();
      expect(status.planAllowed, plan).toBe(false);
    }
  });

  it('sin licencia activada no sincroniza', async () => {
    const { scheduler, runCycle } = make({ getCredentials: () => null });
    expect((await scheduler.tick(true)).hasLicense).toBe(false);
    expect(runCycle).not.toHaveBeenCalled();
  });

  it('sin base de datos configurada no falla', async () => {
    const { scheduler, runCycle } = make({ isEnabled: async () => Promise.reject(new Error('no config')) });
    await expect(scheduler.tick()).resolves.toMatchObject({ enabled: false });
    expect(runCycle).not.toHaveBeenCalled();
  });

  it('pro y promax (features.cloud) sincronizan', async () => {
    for (const plan of ['pro', 'promax', 'PRO']) {
      const { scheduler, runCycle } = make({ getPlan: () => plan });
      await scheduler.tick();
      expect(runCycle, plan).toHaveBeenCalledTimes(1);
    }
  });

  it('sin internet: no lanza, guarda el error y espera cada vez más', async () => {
    const runCycle = vi.fn(async (): Promise<CycleResult> => {
      throw new Error('Sin conexión con la nube.');
    });
    const { scheduler, advance } = make({ runCycle });

    const first = await scheduler.tick();
    expect(first.lastError).toBe('Sin conexión con la nube.');
    expect(first.consecutiveFailures).toBe(1);

    // Dentro de la espera (1 min) no reintenta.
    advance(30_000);
    await scheduler.tick();
    expect(runCycle).toHaveBeenCalledTimes(1);

    advance(31_000);
    const second = await scheduler.tick();
    expect(runCycle).toHaveBeenCalledTimes(2);
    expect(new Date(second.nextAttemptAt!).getTime() - new Date(second.lastAttemptAt!).getTime()).toBe(120_000);

    // "Sincronizar ahora" ignora la espera.
    await scheduler.tick(true);
    expect(runCycle).toHaveBeenCalledTimes(3);
  });

  it('la espera tiene tope de 30 minutos y se reinicia tras un éxito', async () => {
    let fail = true;
    const runCycle = vi.fn(async (): Promise<CycleResult> => {
      if (fail) throw new Error('caída');
      return okResult;
    });
    const { scheduler } = make({ runCycle });
    let status = await scheduler.tick(true);
    for (let i = 0; i < 10; i += 1) status = await scheduler.tick(true);
    expect(new Date(status.nextAttemptAt!).getTime() - new Date(status.lastAttemptAt!).getTime()).toBe(30 * 60_000);

    fail = false;
    status = await scheduler.tick(true);
    expect(status).toMatchObject({ consecutiveFailures: 0, lastError: null, nextAttemptAt: null, role: 'leader' });
  });

  it('nunca corre dos ciclos a la vez en el mismo equipo', async () => {
    let release!: () => void;
    const runCycle = vi.fn(
      () => new Promise<CycleResult>((resolve) => (release = () => resolve(okResult)))
    );
    const { scheduler } = make({ runCycle });
    const a = scheduler.tick(true);
    const b = scheduler.tick(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    await Promise.all([a, b]);
    expect(runCycle).toHaveBeenCalledTimes(1);
  });

  it('otro PC con el turno se muestra como standby', async () => {
    const { scheduler } = make({ runCycle: async () => ({ outcome: 'not-leader' }) });
    expect((await scheduler.tick()).role).toBe('standby');
  });
});
