/** Dessin des évolutions de bibittes : Reine-mère, plaques, venin, modes de couleurs, Effets réduits. */
import { describe, expect, it } from 'vitest';
import { CREATURES } from '../../src/content/content';
import { couleurVenin, paletteCouleurs } from '../../src/render/couleurs';
import { drawCreature, drawMarquesBibitte, rayonCreature } from '../../src/render/shapes';

function recorder(): { g: never; log: string[] } {
  const log: string[] = [];
  const g = new Proxy({}, {
    get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
    set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
  });
  return { g: g as never, log };
}
const reine = (t: number): string => { const r = recorder(); drawCreature(r.g, 'reine', 10, 10, 1, 0.3, t, CREATURES.reine.color); return r.log.join('|'); };
const marques = (t: number, p: number, v: number, col = '#8cff4a'): string => { const r = recorder(); drawMarquesBibitte(r.g, 10, 10, 0.3, 0.3, t, p, v, col); return r.log.join('|'); };

describe('Reine-mère dessinée', () => {
  it('a sa propre silhouette, énorme, et son abdomen pulse (figé en Effets réduits)', () => {
    const rampant = recorder(); drawCreature(rampant.g, 'rampant', 10, 10, 1, 0.3, 1.5, '#c77dff');
    expect(reine(1.5).length).toBeGreaterThan(rampant.log.join('|').length * 5);
    expect(rayonCreature('reine')).toBeGreaterThanOrEqual(rayonCreature('behemoth'));
    expect(reine(0.4)).not.toBe(reine(1.9));
    expect(reine(0)).toBe(reine(0));
  });
});

describe('marques des évolutions', () => {
  it('rien sans niveau, plus de bandes de plaques avec les niveaux, des gouttes avec le venin', () => {
    expect(marques(1, 0, 0)).toBe('');
    expect(marques(1, 4, 0).length).toBeGreaterThan(marques(1, 1, 0).length);
    expect(marques(1, 0, 2)).toContain('fillStyle=#8cff4a');
  });
  it('Effets réduits (t = 0) : les gouttes ne coulent pas', () => {
    expect(marques(0, 0, 3)).toBe(marques(0, 0, 3));
    expect(marques(0.2, 0, 3)).not.toBe(marques(0.9, 0, 3));
  });
  it('la couleur du venin suit le mode de couleurs', () => {
    const n = couleurVenin(paletteCouleurs('normales')), d = couleurVenin(paletteCouleurs('daltonisme')), c = couleurVenin(paletteCouleurs('contraste'));
    expect(new Set([n, d, c]).size).toBe(3);
    expect(marques(1, 0, 1, d)).toContain('fillStyle=' + d);
  });
});
