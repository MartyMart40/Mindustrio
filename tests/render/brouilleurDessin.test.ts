// Dessin du Brouilleur : silhouette lisible (mât, bulbe, couleur de l'unité), balise qui clignote, immobile en Effets réduits et en qualité Basse.
import { describe, expect, it } from 'vitest';
import { BALISE, BALISE_PERIODE, dessinerBalise, eclatBalise } from '../../src/render/brouillage';
import { demiLutin } from '../../src/render/humains';
import { drawHuman } from '../../src/render/shapes';
import type { Style } from '../../src/render/style';

const COL = '#e6d36a';
function recorder(): { g: never; log: string[]; arcs: [number, number, number][] } {
  const log: string[] = [], arcs: [number, number, number][] = [];
  const g = new Proxy({}, {
    get: (_t, k: string) => (...a: unknown[]) => {
      log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')');
      if (k === 'arc') arcs.push([a[0] as number, a[1] as number, a[2] as number]);
      return { addColorStop: () => undefined };
    },
    set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
  });
  return { g: g as never, log, arcs };
}
const sprite = (fin: boolean, t = 0) => { const r = recorder(); drawHuman(r.g, 'brouilleur', 0, 0, 1, 0, t, COL, fin); return r; };

describe('lutin du Brouilleur', () => {
  it('prend la couleur de l\'unité et dessine un bulbe au bout du mât, dans le lutin', () => {
    for (const fin of [true, false]) {
      const r = sprite(fin);
      expect(r.log.some((l) => l === 'fillStyle=' + COL)).toBe(true);
      expect(r.arcs.some(([x, y]) => Math.abs(x - BALISE.fx) < 1e-9 && Math.abs(y - BALISE.fy) < 1e-9)).toBe(true);
      // tout rond dessiné reste dans le carré du lutin
      for (const [x, y, rad] of r.arcs) expect(Math.max(Math.abs(x), Math.abs(y)) + rad).toBeLessThanOrEqual(demiLutin('brouilleur') + 1e-9);
    }
  });
  it('l\'antenne dépasse nettement derrière le corps, sans gros personnage', () => {
    expect(BALISE.fx).toBeLessThan(-0.6);
    expect(demiLutin('brouilleur')).toBeLessThanOrEqual(1);
  });
  it('qualité Basse (sans détail) : sans arcs d\'ondes, mais mât et bulbe gardés', () => {
    const fin = sprite(true), simple = sprite(false);
    expect(fin.log.filter((l) => l.startsWith('arc(')).length).toBeGreaterThan(simple.log.filter((l) => l.startsWith('arc(')).length);
    expect(simple.arcs.some(([x]) => Math.abs(x - BALISE.fx) < 1e-9)).toBe(true);
  });
  it('lutin fixe : le même dessin à tout instant', () => {
    expect(sprite(true, 0.3).log.join('|')).toBe(sprite(true, 4.1).log.join('|'));
  });
});

describe('balise de l\'antenne', () => {
  it('clignote : éclat bref puis creux, périodique, toujours entre 0 et 1', () => {
    const vals = Array.from({ length: 50 }, (_, i) => eclatBalise(i * BALISE_PERIODE / 50, false));
    expect(Math.max(...vals)).toBeGreaterThan(0.9);
    expect(Math.min(...vals)).toBeLessThan(0.3);
    for (const v of vals) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(eclatBalise(0.37, false)).toBeCloseTo(eclatBalise(0.37 + 3 * BALISE_PERIODE, false), 9);
  });
  it('fixe (Effets réduits, qualité Basse) : constante', () => {
    expect(eclatBalise(0, true)).toBe(eclatBalise(7.7, true));
    expect(eclatBalise(0, true)).toBeGreaterThan(0.3);
  });
  it('dessinée au bout du mât, tournée avec l\'unité, pour les trois styles ; immobile si fixe', () => {
    for (const st of ['classique', 'neon', 'encre'] as Style[]) {
      const a = recorder(); dessinerBalise(a.g, 5, 7, 0, 1, 0.1, COL, false, st);
      expect(a.arcs.length).toBe(2);
      expect(a.arcs[0][0]).toBeCloseTo(5 + BALISE.fx, 9);
      expect(a.arcs[0][1]).toBeCloseTo(7, 9);
      const b = recorder(); dessinerBalise(b.g, 5, 7, Math.PI / 2, 1, 0.1, COL, false, st);
      expect(b.arcs[0][0]).toBeCloseTo(5, 9);
      expect(b.arcs[0][1]).toBeCloseTo(7 + BALISE.fx, 9);
      const f1 = recorder(); dessinerBalise(f1.g, 5, 7, 0, 1, 0.1, COL, true, st);
      const f2 = recorder(); dessinerBalise(f2.g, 5, 7, 0, 1, 0.9, COL, true, st);
      expect(f1.log.join('|')).toBe(f2.log.join('|'));
      const m1 = recorder(); dessinerBalise(m1.g, 5, 7, 0, 1, 0.05, COL, false, st);
      const m2 = recorder(); dessinerBalise(m2.g, 5, 7, 0, 1, 0.6, COL, false, st);
      expect(m1.log.join('|')).not.toBe(m2.log.join('|'));
    }
  });
});
