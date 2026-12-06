// Cerveau du stade 4 figé en pause et en Effets réduits ; voile d'éruption allégé de jour.
import { describe, expect, it } from 'vitest';
import { cerveauFige, ouvertureOeil } from '../src/render/evolutionVisuelle';
import { VOILE, attenuationVoile } from '../src/ui/regles';

describe('cerveau du stade 4 figé', () => {
  it('se fige en pause, en Effets réduits et en mouvement réduit', () => {
    expect(cerveauFige(4, false, false, true)).toBe(true);
    expect(cerveauFige(4, true, false, false)).toBe(true);
    expect(cerveauFige(4, false, true, false)).toBe(true);
  });
  it('reste animé sinon, et les stades inférieurs ne sont pas concernés', () => {
    expect(cerveauFige(4, false, false, false)).toBe(false);
    expect(cerveauFige(3, true, true, true)).toBe(false);
    expect(cerveauFige(NaN, true, true, true)).toBe(false);
  });
  it('les yeux ne clignent pas sans animation', () => {
    for (let t = 0; t < 10; t += 0.05) expect(ouvertureOeil(1, t, 0, false)).toBe(1);
    expect([...Array(200).keys()].some((i) => ouvertureOeil(1, i * 0.05, 0, true) < 1)).toBe(true);
  });
});

describe('voile de l éruption', () => {
  const alpha = (c: string): number => Number(/,\s*([\d.]+)\)$/.exec(c)![1]);
  it('est plus léger de jour qu avant (0,2), sans disparaître', () => {
    expect(alpha(VOILE.eruption)).toBeLessThanOrEqual(0.12);
    expect(alpha(VOILE.eruption)).toBeGreaterThan(0.05);
  });
  it('garde l atténuation de nuit', () => {
    expect(attenuationVoile(0)).toBe(1);
    expect(attenuationVoile(1)).toBeLessThan(0.4);
    expect(alpha(VOILE.eruption) * attenuationVoile(1)).toBeLessThan(alpha(VOILE.eruption));
  });
});
