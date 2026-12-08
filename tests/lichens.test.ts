import { describe, expect, it } from 'vitest';
import { densiteLichens, etatOndulation, ZOOM_LICHEN_MIN, ZOOM_PLEIN } from '../src/render/lichens';
import { rafaleVent } from '../src/render/ambianceBiomeMath';

describe('lichens du Massif au vent', () => {
  it('l’état d’ondulation reste dans la planche et suit l’onde', () => {
    expect(etatOndulation(-5)).toBe(0);
    expect(etatOndulation(5)).toBe(8);
    expect(etatOndulation(0)).toBe(4);
    for (let s = -1; s <= 1; s += 0.05) expect(etatOndulation(s)).toBeGreaterThanOrEqual(etatOndulation(s - 0.05));
  });

  it('la densité monte avec le zoom : rien au loin, tout de près', () => {
    expect(densiteLichens(ZOOM_LICHEN_MIN)).toBe(0);
    expect(densiteLichens(ZOOM_PLEIN)).toBe(1);
    expect(densiteLichens(40)).toBe(1);
    expect(densiteLichens(8)).toBeGreaterThan(0);
    expect(densiteLichens(8)).toBeLessThan(1);
  });

  it('la rafale reste entre 0 et 1 (amplitude bornée)', () => {
    for (let t = 0; t < 200; t += 0.7) { const r = rafaleVent(t); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); }
  });
});
