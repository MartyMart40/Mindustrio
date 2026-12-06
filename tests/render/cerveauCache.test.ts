import { describe, expect, it } from 'vitest';
import {
  CacheCerveau, ECHELLE_MAX, cleOeil, IMAGES_STABLES, NB_POINTES, PAS_PULSE, SuiviZoom, anglePointe, boitePointe, cleCouronne, cleRelief,
  demiCoteRelief, pulseDeVariante, stadeStable, variantePulse,
} from '../../src/render/cerveauCache';
import type { ParamsCle } from '../../src/render/cerveauCache';

const base: ParamsCle = { k: 2, echelle: 57, forme: 'epines', cosm: 'classique', style: 'classique', apparence: 'magenta', mode: 'normales' };
const rel = { k: 2, echelle: 57, relief: 0.775, style: 'classique', apparence: 'magenta', mode: 'normales' };

describe('clé du lutin de la couronne', () => {
  it('est stable pour les mêmes paramètres', () => {
    expect(cleCouronne({ ...base })).toBe(cleCouronne({ ...base }));
  });
  it('change avec tout ce qui change l\'image', () => {
    const c0 = cleCouronne(base);
    for (const diff of [{ k: 3 }, { echelle: 80 }, { forme: 'cristaux' }, { cosm: 'epineux' }, { style: 'neon' }, { apparence: 'cyan' }, { mode: 'contraste' }]) {
      expect(cleCouronne({ ...base, ...diff })).not.toBe(c0);
    }
  });
  it('ignore les écarts d\'échelle sous le centième de pixel et du millième de k', () => {
    expect(cleCouronne({ ...base, echelle: 57.001 })).toBe(cleCouronne(base));
    expect(cleCouronne({ ...base, k: 2.0001 })).toBe(cleCouronne(base));
  });
});

describe('clé du lutin du relief', () => {
  it('change avec le relief (stade), l\'échelle, le style, la teinte, le mode et la taille', () => {
    const c0 = cleRelief(rel);
    for (const diff of [{ relief: 1 }, { echelle: 60 }, { style: 'encre' }, { apparence: 'cyan' }, { mode: 'daltonisme' }, { k: 3 }]) {
      expect(cleRelief({ ...rel, ...diff })).not.toBe(c0);
    }
    expect(cleRelief({ ...rel })).toBe(c0);
  });
  it('la pulsation choisit la variante, pas la clé', () => {
    expect(variantePulse(1)).toBe(0);
    expect(variantePulse(1 + 0.035)).toBe(Math.round(0.035 / PAS_PULSE));
    expect(variantePulse(1 - 0.05)).toBe(-Math.round(0.05 / PAS_PULSE));
    // deux pulsations voisines tombent dans la même variante, et la variante s'écarte de moins d'un demi-pas
    expect(variantePulse(1.0011)).toBe(variantePulse(1.0014));
    for (const p of [0.96, 0.985, 1, 1.0123, 1.034]) expect(Math.abs(pulseDeVariante(variantePulse(p)) - p)).toBeLessThanOrEqual(PAS_PULSE / 2 + 1e-12);
  });
  it('le lutin couvre le relief à la pulsation maximale', () => {
    const k = 3, s = 57;
    expect(demiCoteRelief(k, s)).toBeGreaterThan(1.62 * k * 1.05 * s);
  });
});

describe('clé du lutin de l\'œil', () => {
  const o = { k: 3, cru: 2.6, echelle: 57, style: 'classique', mode: 'normales' };
  it('change avec la taille, le zoom, le style et le mode, pas avec le reste', () => {
    const c0 = cleOeil(o);
    for (const diff of [{ k: 2 }, { cru: 2.2 }, { echelle: 70 }, { style: 'encre' }, { mode: 'contraste' }]) expect(cleOeil({ ...o, ...diff })).not.toBe(c0);
    expect(cleOeil({ ...o })).toBe(c0);
  });
  it('le lutin est construit une fois, deux couches, et refait seulement si la clé change', () => {
    (globalThis as { document?: unknown }).document = { createElement: toile };
    try {
      const c = new CacheCerveau();
      const T = matrice(57);
      let couches = 0;
      const tr = (): void => { couches++; };
      for (let i = 0; i < IMAGES_STABLES - 1; i++) expect(c.oeil(T, { k: 3, cru: 2.6, style: 'classique', mode: 'normales' }, tr)).toBeNull();
      const l = c.oeil(T, { k: 3, cru: 2.6, style: 'classique', mode: 'normales' }, tr);
      expect(l).not.toBeNull();
      expect(couches).toBe(2);
      expect(l!.w).toBeGreaterThan(2 * 0.23 * 2.6);
      expect(l!.x0).toBeLessThan(-0.23 * 2.6);
      for (let i = 0; i < 20; i++) c.oeil(T, { k: 3, cru: 2.6, style: 'classique', mode: 'normales' }, tr);
      expect(couches).toBe(2);
      for (let i = 0; i < IMAGES_STABLES + 1; i++) c.oeil(T, { k: 3, cru: 2.6, style: 'neon', mode: 'normales' }, tr);
      expect(couches).toBe(4);
    } finally { delete (globalThis as { document?: unknown }).document; }
  });
});

describe('boîtes des pointes', () => {
  it('seize pointes, trois longueurs qui se répètent, angles répartis', () => {
    expect(NB_POINTES).toBe(16);
    expect(anglePointe(1) - anglePointe(0)).toBeCloseTo(Math.PI / 8, 10);
  });
  it('la boîte contient la pointe et son contour, et grandit avec k', () => {
    for (const cristaux of [false, true]) for (let i = 0; i < NB_POINTES; i++) {
      const b = boitePointe(i, 2, cristaux);
      const len = (0.42 + (i % 3) * 0.17) * 2;
      const a = anglePointe(i);
      // la pointe (len, 0) tournée est dans la boîte avec la marge du contour
      const tx = Math.cos(a) * len, ty = Math.sin(a) * len;
      expect(tx).toBeGreaterThanOrEqual(b.x0 + 0.06); expect(tx).toBeLessThanOrEqual(b.x1 - 0.06);
      expect(ty).toBeGreaterThanOrEqual(b.y0 + 0.06); expect(ty).toBeLessThanOrEqual(b.y1 - 0.06);
      const g = boitePointe(i, 3, cristaux);
      expect(g.x1 - g.x0).toBeGreaterThan(b.x1 - b.x0 - 1e-9);
    }
  });
});

describe('stade stable', () => {
  it('vrai aux stades entiers hors croissance, faux en transition ou pendant la croissance', () => {
    expect(stadeStable(3, false)).toBe(true);
    expect(stadeStable(3.0004, false)).toBe(true);
    expect(stadeStable(3.2, false)).toBe(false);
    expect(stadeStable(3, true)).toBe(false);
    expect(stadeStable(NaN, false)).toBe(false);
  });
});

describe('suivi du zoom', () => {
  it('ne se déclare stable qu\'après quelques images au même zoom, et repart de zéro à chaque changement', () => {
    const z = new SuiviZoom();
    let ok = false;
    for (let i = 0; i < IMAGES_STABLES - 1; i++) ok = z.maj(57);
    expect(ok).toBe(false);
    expect(z.maj(57)).toBe(true);
    expect(z.maj(57.5)).toBe(false);
    expect(z.maj(57.5)).toBe(false);
    for (let i = 0; i < IMAGES_STABLES - 1; i++) z.maj(57.5);
    expect(z.maj(57.5)).toBe(true);
  });
  it('un zoom qui bouge à chaque image ne devient jamais stable', () => {
    const z = new SuiviZoom();
    for (let i = 0; i < 100; i++) expect(z.maj(50 + i * 0.1)).toBe(false);
  });
});

/** Faux contexte : compte les dessins, sans canvas. */
function fauxContexte(): { g: CanvasRenderingContext2D; blits: number[][]; transforms: number } {
  const blits: number[][] = [];
  let transforms = 0;
  const g = {
    setTransform: () => { transforms++; },
    drawImage: (_c: unknown, x: number, y: number) => { blits.push([x, y]); },
  } as unknown as CanvasRenderingContext2D;
  return { g, blits, get transforms() { return transforms; } } as { g: CanvasRenderingContext2D; blits: number[][]; transforms: number };
}
const matrice = (s: number, e = 0, f = 0): DOMMatrix => ({ a: s, b: 0, c: 0, d: s, e, f }) as unknown as DOMMatrix;
const toile = (): HTMLCanvasElement => ({ width: 0, height: 0, getContext: () => ({ setTransform: () => undefined }) }) as unknown as HTMLCanvasElement;

describe('invalidation du cache (sans canvas réel)', () => {
  const pose = (c: CacheCerveau, g: CanvasRenderingContext2D, T: DOMMatrix, p: Omit<ParamsCle, 'echelle'>, tr: () => void): boolean =>
    c.couronne(g, T, p, 5, 5, 1, false, tr);
  const { echelle: _e, ...p0 } = base;
  void _e;

  it('trace en direct (faux) tant que le zoom n\'est pas stable, puis construit une seule fois', () => {
    (globalThis as { document?: unknown }).document = { createElement: toile };
    try {
      const c = new CacheCerveau();
      const { g } = fauxContexte();
      let tracés = 0;
      const tr = (): void => { tracés++; };
      for (let i = 0; i < IMAGES_STABLES - 1; i++) expect(pose(c, g, matrice(57), p0, tr)).toBe(false);
      expect(c.rebuilds).toBe(0);
      expect(pose(c, g, matrice(57), p0, tr)).toBe(true);
      expect(c.rebuilds).toBe(1);
      expect(tracés).toBe(NB_POINTES);
      // images suivantes : aucun nouveau tracé
      for (let i = 0; i < 30; i++) expect(pose(c, g, matrice(57), p0, tr)).toBe(true);
      expect(c.rebuilds).toBe(1);
      expect(tracés).toBe(NB_POINTES);
    } finally { delete (globalThis as { document?: unknown }).document; }
  });

  it('reconstruit au changement de style, de forme, de mode ou de zoom (une fois le zoom stable)', () => {
    (globalThis as { document?: unknown }).document = { createElement: toile };
    try {
      const c = new CacheCerveau();
      const { g } = fauxContexte();
      const tr = (): void => undefined;
      const stable = (T: DOMMatrix, p: Omit<ParamsCle, 'echelle'>): boolean => { let ok = false; for (let i = 0; i < IMAGES_STABLES + 1; i++) ok = pose(c, g, T, p, tr); return ok; };
      expect(stable(matrice(57), p0)).toBe(true);
      expect(c.rebuilds).toBe(1);
      expect(stable(matrice(57), { ...p0, style: 'neon' })).toBe(true);
      expect(c.rebuilds).toBe(2);
      expect(stable(matrice(57), { ...p0, style: 'neon', forme: 'cristaux' })).toBe(true);
      expect(c.rebuilds).toBe(3);
      expect(stable(matrice(57), { ...p0, style: 'neon', forme: 'cristaux', mode: 'contraste' })).toBe(true);
      expect(c.rebuilds).toBe(4);
      expect(stable(matrice(80), { ...p0, style: 'neon', forme: 'cristaux', mode: 'contraste' })).toBe(true);
      expect(c.rebuilds).toBe(5);
      // un changement de zoom en cours de pincement : tracé direct, pas de reconstruction
      expect(pose(c, g, matrice(81), { ...p0, style: 'neon', forme: 'cristaux', mode: 'contraste' }, tr)).toBe(false);
      expect(c.rebuilds).toBe(5);
    } finally { delete (globalThis as { document?: unknown }).document; }
  });

  it('refuse (tracé direct) un repère qui n\'est pas une simple échelle ou une échelle démesurée', () => {
    const c = new CacheCerveau();
    const { g } = fauxContexte();
    const tr = (): void => undefined;
    expect(pose(c, g, { a: 57, b: 1, c: 0, d: 57, e: 0, f: 0 } as unknown as DOMMatrix, p0, tr)).toBe(false);
    expect(pose(c, g, { a: 57, b: 0, c: 0, d: 40, e: 0, f: 0 } as unknown as DOMMatrix, p0, tr)).toBe(false);
    expect(pose(c, g, matrice(ECHELLE_MAX + 1), p0, tr)).toBe(false);
    expect(pose(c, g, matrice(0), p0, tr)).toBe(false);
    expect(c.rebuilds).toBe(0);
  });

  it('pose chaque pointe sur un pixel entier', () => {
    (globalThis as { document?: unknown }).document = { createElement: toile };
    try {
      const c = new CacheCerveau();
      const f = fauxContexte();
      for (let i = 0; i < IMAGES_STABLES + 1; i++) c.couronne(f.g, matrice(57.3, 10.4, 20.7), p0, 5.123, 5.456, 1.013, false, () => undefined);
      const derniers = f.blits.slice(-NB_POINTES);
      expect(derniers).toHaveLength(NB_POINTES);
      for (const [x, y] of derniers) { expect(Number.isInteger(x)).toBe(true); expect(Number.isInteger(y)).toBe(true); }
    } finally { delete (globalThis as { document?: unknown }).document; }
  });

  it('le relief : une variante par pas de pulsation, construite une fois', () => {
    (globalThis as { document?: unknown }).document = { createElement: toile };
    try {
      const c = new CacheCerveau();
      const { g } = fauxContexte();
      const r = { k: rel.k, relief: rel.relief, style: rel.style, apparence: rel.apparence, mode: rel.mode };
      let tracés = 0;
      const tr = (): void => { tracés++; };
      for (let i = 0; i < IMAGES_STABLES - 1; i++) expect(c.reliefPose(g, matrice(57), r, 5, 5, 1, tr)).toBe(false);
      expect(c.reliefPose(g, matrice(57), r, 5, 5, 1, tr)).toBe(true);
      expect(tracés).toBe(1);
      expect(c.reliefPose(g, matrice(57), r, 5, 5, 1.0012, tr)).toBe(true); // même variante
      expect(tracés).toBe(1);
      expect(c.reliefPose(g, matrice(57), r, 5, 5, 1.03, tr)).toBe(true); // nouvelle variante
      expect(tracés).toBe(2);
      expect(c.reliefPose(g, matrice(57), r, 5, 5, 1.03, tr)).toBe(true);
      expect(tracés).toBe(2);
      // changement de stade (relief) : tout est refait
      const r2 = { ...r, relief: 1 };
      expect(c.reliefPose(g, matrice(57), r2, 5, 5, 1.03, tr)).toBe(true);
      expect(tracés).toBe(3);
      // trop grand (gros zoom) : tracé direct
      expect(c.reliefPose(g, matrice(300), r2, 5, 5, 1, tr)).toBe(false);
    } finally { delete (globalThis as { document?: unknown }).document; }
  });
});
