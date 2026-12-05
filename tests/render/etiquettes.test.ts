import { describe, expect, it } from 'vitest';
import { placerEtiquettes, type Etiquette } from '../../src/render/etiquettes';

const zone = { l: 0, t: 0, r: 400, b: 300 };
function e(x: number, y: number, w: number, h: number, prio: number, facultative = false): Etiquette {
  return { x, y, w, h, prio, facultative, px: 0, py: 0, vue: false };
}
function chevauche(a: Etiquette, b: Etiquette): boolean {
  return Math.abs(a.px - b.px) < (a.w + b.w) / 2 && Math.abs(a.py - b.py) < (a.h + b.h) / 2;
}

describe('placerEtiquettes', () => {
  it('laisse en place une étiquette libre', () => {
    const a = e(100, 100, 60, 16, 1);
    placerEtiquettes([a], 1, zone, [], 0);
    expect(a.vue).toBe(true);
    expect(a.px).toBe(100);
    expect(a.py).toBe(100);
  });

  it('décale la moins prioritaire quand deux étiquettes se chevauchent', () => {
    const bas = e(200, 150, 80, 16, 1);
    const haut = e(205, 152, 80, 16, 5);
    placerEtiquettes([bas, haut], 2, zone, [], 0);
    expect(haut.px).toBe(205);
    expect(haut.py).toBe(152);
    expect(bas.vue).toBe(true);
    expect(chevauche(bas, haut)).toBe(false);
  });

  it('omet une étiquette facultative sans place, jamais une obligatoire', () => {
    const grosse = e(50, 50, 100, 100, 9);
    const f = e(50, 50, 20, 10, 1, true);
    const o = e(50, 50, 20, 10, 0, false);
    placerEtiquettes([f, grosse, o], 3, { l: 0, t: 0, r: 100, b: 100 }, [], 0);
    expect(f.vue).toBe(false);
    expect(o.vue).toBe(true);
  });

  it('reste entièrement dans la zone', () => {
    const a = e(-30, 500, 90, 20, 1);
    const b = e(399, 2, 90, 20, 1);
    placerEtiquettes([a, b], 2, zone, [], 0);
    for (const x of [a, b]) {
      expect(x.px - x.w / 2).toBeGreaterThanOrEqual(zone.l);
      expect(x.px + x.w / 2).toBeLessThanOrEqual(zone.r);
      expect(x.py - x.h / 2).toBeGreaterThanOrEqual(zone.t);
      expect(x.py + x.h / 2).toBeLessThanOrEqual(zone.b);
    }
  });

  it('évite les obstacles', () => {
    const a = e(100, 100, 40, 16, 1, true);
    placerEtiquettes([a], 1, zone, [80, 92, 120, 108], 4);
    expect(a.vue).toBe(true);
    expect(a.px === 100 && a.py === 100).toBe(false);
  });

  it('trie par priorité décroissante sur place', () => {
    const l = [e(0, 0, 1, 1, 1), e(0, 0, 1, 1, 3), e(0, 0, 1, 1, 2)];
    placerEtiquettes(l, 3, zone, [], 0);
    expect(l.map(x => x.prio)).toEqual([3, 2, 1]);
  });
});
