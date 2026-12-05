import { describe, expect, it } from 'vitest';
import { construireEau, cranHerbe, cycleOnde, echelleCrue, opaciteOnde, refletsCiel, reglagesEau, semerBords, semerHerbe, semerSol } from '../../src/render/eau';

/** carte de test : eau dans [x0, x1[ x [y0, y1[, sol ailleurs */
const lac = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number): boolean => x >= x0 && x < x1 && y >= y0 && y < y1;

describe('reglagesEau', () => {
  it('Basse garde le rendu d\'avant', () => {
    const r = reglagesEau('basse', 'complets', false, false);
    expect(r).toEqual({ niveau: 0, anim: false, herbe: false, jolie: false });
  });
  it('Moyenne : eau animée sobre, sans herbe animée', () => {
    const r = reglagesEau('moyenne', 'complets', false, true);
    expect(r).toEqual({ niveau: 1, anim: true, herbe: false, jolie: true });
  });
  it('Haute : tout', () => {
    expect(reglagesEau('haute', 'complets', false, false)).toEqual({ niveau: 2, anim: true, herbe: true, jolie: true });
  });
  it('Effets réduits et mouvement réduit : rien ne bouge mais le sol reste soigné', () => {
    for (const r of [reglagesEau('haute', 'reduits', false, false), reglagesEau('haute', 'complets', true, false)]) {
      expect(r.anim).toBe(false);
      expect(r.herbe).toBe(false);
      expect(r.jolie).toBe(true);
    }
  });
  it('en Auto, le mode simplifié passe au niveau Moyenne', () => {
    expect(reglagesEau('auto', 'complets', false, false).niveau).toBe(2);
    expect(reglagesEau('auto', 'complets', false, true).niveau).toBe(1);
  });
});

describe('reflets, crue, dérive, herbe', () => {
  it('les reflets du ciel disparaissent la nuit', () => {
    expect(refletsCiel(0)).toBe(1);
    expect(refletsCiel(1)).toBe(0);
    expect(refletsCiel(0.5)).toBeGreaterThan(0);
    expect(refletsCiel(0.5)).toBeLessThan(1);
  });
  it('la crue renforce l\'eau sans la masquer', () => {
    expect(echelleCrue(0)).toBe(1);
    expect(echelleCrue(1)).toBeGreaterThan(1);
    expect(echelleCrue(1)).toBeLessThan(2);
    expect(echelleCrue(5)).toBe(echelleCrue(1));
  });
  it('une onde naît, brille au milieu de sa vie et s\'efface', () => {
    expect(opaciteOnde(0)).toBeCloseTo(0, 5);
    expect(opaciteOnde(1)).toBeCloseTo(0, 5);
    expect(opaciteOnde(0.5)).toBeCloseTo(1, 5);
    for (let t = 0; t < 50; t += 0.7) {
      const u = cycleOnde(t, 0.37, 0.15);
      expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThan(1);
    }
    // continue d'un instant à l'autre (hors du passage de 1 à 0)
    expect(Math.abs(cycleOnde(3.01, 0.2, 0.1) - cycleOnde(3, 0.2, 0.1))).toBeLessThan(0.01);
    // deux phases différentes ne sont pas synchrones
    expect(cycleOnde(5, 0.1, 0.13)).not.toBeCloseTo(cycleOnde(5, 0.6, 0.13), 2);
  });
  it('le cran d\'herbe reste dans 0 à 4, et la tempête penche plus fort', () => {
    let somme1 = 0, somme3 = 0;
    for (let t = 0; t < 200; t += 0.37) {
      const c1 = cranHerbe(t, 12, 7, 0.3, 1), c3 = cranHerbe(t, 12, 7, 0.3, 3);
      for (const c of [c1, c3]) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(4); expect(Number.isInteger(c)).toBe(true); }
      somme1 += c1; somme3 += c3;
    }
    expect(somme3).toBeGreaterThan(somme1);
  });
});

describe('construireEau', () => {
  const eau = lac(2, 2, 8, 6);
  const geo = construireEau(eau, eau, 0, 0, 16, 5);
  it('compte les tuiles d\'eau libre', () => {
    expect(geo.tuiles).toBe(6 * 4);
  });
  it('les rectangles restent dans l\'eau et reculés des rives', () => {
    expect(geo.rects.length % 4).toBe(0);
    let aire = 0;
    for (let i = 0; i < geo.rects.length; i += 4) {
      const [x, y, w, h] = [geo.rects[i], geo.rects[i + 1], geo.rects[i + 2], geo.rects[i + 3]];
      expect(x).toBeGreaterThanOrEqual(2.19); expect(y).toBeGreaterThanOrEqual(2.19);
      expect(x + w).toBeLessThanOrEqual(7.81); expect(y + h).toBeLessThanOrEqual(5.81);
      aire += w * h;
    }
    expect(aire).toBeCloseTo((6 - 0.4) * (4 - 0.4), 5);
  });
  it('l\'écume longe les rives : des courbes de six nombres, toutes près de l\'eau', () => {
    expect(geo.rive.length).toBeGreaterThan(0);
    expect(geo.rive.length % 6).toBe(0);
    for (let i = 0; i < geo.rive.length; i += 2) {
      expect(geo.rive[i]).toBeGreaterThanOrEqual(1.9); expect(geo.rive[i]).toBeLessThanOrEqual(8.1);
      expect(geo.rive[i + 1]).toBeGreaterThanOrEqual(1.9); expect(geo.rive[i + 1]).toBeLessThanOrEqual(6.1);
    }
  });
  it('une tuile prise par le tapis ou un tentacule est laissée de côté, sans écume autour', () => {
    const pris = (x: number, y: number): boolean => x === 4 && y === 3;
    const libre = (x: number, y: number): boolean => eau(x, y) && !pris(x, y);
    const g2 = construireEau(libre, eau, 0, 0, 16, 5);
    expect(g2.tuiles).toBe(6 * 4 - 1);
    // aucun rectangle ne recouvre la tuile prise
    for (let i = 0; i < g2.rects.length; i += 4) {
      const [x, y, w, h] = [g2.rects[i], g2.rects[i + 1], g2.rects[i + 2], g2.rects[i + 3]];
      const recouvre = x < 5 && x + w > 4 && y < 4 && y + h > 3;
      expect(recouvre).toBe(false);
    }
    // l'écume n'a pas de courbe de plus que pour le lac entier : la tuile prise n'est pas une berge de terre
    expect(g2.rive.length).toBeLessThanOrEqual(geo.rive.length);
  });
  it('un morceau sans eau ne donne rien', () => {
    const rien = () => false;
    const g0 = construireEau(rien, rien, 0, 0, 16, 5);
    expect(g0.tuiles).toBe(0);
    expect(g0.rects).toEqual([]);
    expect(g0.rive).toEqual([]);
  });
});

describe('semis du décor', () => {
  const type = (x: number, y: number): number => (x >= 4 && x < 9 && y >= 4 && y < 9 ? 2 : x >= 12 && x < 14 && y >= 0 && y < 16 ? 1 : 0);
  it('les bords sont déterministes et ne tombent que sur la terre ferme', () => {
    const a = semerBords(type, 0, 0, 16, 7), b = semerBords(type, 0, 0, 16, 7);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
    expect(a.length % 5).toBe(0);
    for (let i = 0; i < a.length; i += 5) {
      expect(type(Math.floor(a[i]), Math.floor(a[i + 1]))).toBe(0);
      expect([0, 1, 2]).toContain(a[i + 3]);
    }
  });
  it('les cailloux et feuilles évitent les tuiles occupées et l\'eau', () => {
    const nu = (x: number): boolean => x !== 3;
    const l = semerSol(type, nu, 0, 0, 16, 7, true, 0.2);
    expect(l.length).toBeGreaterThan(0);
    for (let i = 0; i < l.length; i += 5) {
      const tx = Math.floor(l[i]), ty = Math.floor(l[i + 1]);
      expect(type(tx, ty)).toBe(0);
      expect(tx).not.toBe(3);
    }
    const sansFeuilles = semerSol(type, nu, 0, 0, 16, 7, false, 0.2);
    for (let i = 2; i < sansFeuilles.length; i += 5) expect(sansFeuilles[i]).toBe(0);
  });
  it('l\'herbe pousse au bord des tuiles de sol, jamais sous l\'eau ni au-dessus d\'elle, avec un plafond', () => {
    const h = semerHerbe(type, () => true, 0, 0, 16, 7, 60);
    expect(h.length % 4).toBe(0);
    expect(h.length / 4).toBeLessThanOrEqual(60);
    expect(h.length).toBeGreaterThan(0);
    for (let i = 0; i < h.length; i += 4) {
      const x = h[i], y = h[i + 1];
      expect(type(Math.floor(x), Math.floor(y - 0.001))).toBe(0);
      expect(h[i + 2]).toBeGreaterThanOrEqual(0); expect(h[i + 2]).toBeLessThan(3);
    }
    expect(semerHerbe(type, () => true, 0, 0, 16, 7, 5).length / 4).toBeLessThanOrEqual(5);
  });
});
