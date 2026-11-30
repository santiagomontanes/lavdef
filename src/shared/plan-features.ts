/**
 * Funciones incluidas en cada plan de licencia. FUENTE ÚNICA.
 *
 * Los planes NO son una escalera: nunca comparar "plan >= pro".
 * Preguntar siempre por la función concreta (features.cloud, features.whatsapp).
 *
 * Este archivo se copia tal cual a supabase/functions/_shared/plan-features.ts
 * (Deno no puede importar fuera de supabase/functions). Una prueba verifica
 * que ambas copias sean idénticas: editar SOLO este y correr
 * `npm run sync:shared`.
 */

export type LicensePlan = 'basic' | 'pro' | 'promax' | 'black';

export type PlanFeatures = {
  readonly cloud: boolean;
  readonly whatsapp: boolean;
};

export const PLAN_FEATURES: Readonly<Record<LicensePlan, PlanFeatures>> = {
  basic: { cloud: false, whatsapp: false },
  pro: { cloud: true, whatsapp: false },
  promax: { cloud: true, whatsapp: true },
  black: { cloud: false, whatsapp: true }
};

/** Valor desconocido o ausente (servidores anteriores) → 'basic'. */
export const normalizePlan = (value: unknown): LicensePlan => {
  const plan = String(value ?? '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PLAN_FEATURES, plan) ? (plan as LicensePlan) : 'basic';
};

export const featuresOf = (value: unknown): PlanFeatures => PLAN_FEATURES[normalizePlan(value)];
