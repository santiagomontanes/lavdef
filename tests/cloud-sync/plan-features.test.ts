import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { featuresOf, normalizePlan, PLAN_FEATURES } from '../../src/shared/plan-features';

describe('mapa de funciones por plan', () => {
  it('coincide exactamente con lo acordado (no es una escalera)', () => {
    expect(PLAN_FEATURES).toEqual({
      basic: { cloud: false, whatsapp: false },
      pro: { cloud: true, whatsapp: false },
      promax: { cloud: true, whatsapp: true },
      black: { cloud: false, whatsapp: true }
    });
  });

  it('un plan ausente o desconocido es basic', () => {
    for (const value of [undefined, null, '', 'gold', 'toString', '__proto__']) {
      expect(normalizePlan(value)).toBe('basic');
      expect(featuresOf(value).cloud).toBe(false);
    }
    expect(normalizePlan(' ProMax ')).toBe('promax');
  });

  it('la copia para las Edge Functions es idéntica a la fuente', () => {
    const root = path.resolve(__dirname, '../..');
    const copy = path.join(root, 'supabase/functions/_shared/plan-features.ts');
    if (!fs.existsSync(copy)) return; // se crea con la parte B
    expect(fs.readFileSync(copy, 'utf8')).toBe(fs.readFileSync(path.join(root, 'src/shared/plan-features.ts'), 'utf8'));
  });
});
