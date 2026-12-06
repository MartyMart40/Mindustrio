import { describe, expect, it } from 'vitest';
import {
  CELLULE, MAX_HAUTE, MAX_MOYENNE, NB_FORMES, VENT_X, hash01, lumiereJour, maxNuages, nuagesDansLaVue, ombresActives, paramsOmbres,
} from '../src/render/ombresNuages';
import type { Nuage } from '../src/render/ombresNuages';
import {
  DUREE_REBOND, NB_VEINES, eclat, echelleBourgeon, nbEclats, niveauBourgeon, opaciteBourgeon, rebondEnCours, rebondFin, sortieVeine, veine,
} from '../src/render/bourgeon';

describe('ombres des nuages', () => {
  it('hash01 est déterministe et dans [0, 1)', () => {
    for (let i = -20; i < 20; i++) for (let j = -5; j < 5; j++) {
      const v = hash01(i, j, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(hash01(i, j, 3)).toBe(v);
    }
  });

  it('les nuages dérivent avec le vent, à forme identique', () => {
    const a: Nuage[] = [], b: Nuage[] = [];
    const na = nuagesDansLaVue(0, 0, 60, 40, 0, 50, a);
    const nb = nuagesDansLaVue(0, 0, 60, 40, 10, 50, b);
    expect(na).toBeGreaterThan(0);
    // chaque nuage de la vue à t = 10 existe, décalé du vent, dans la vue élargie à t = 0
    const grande: Nuage[] = [];
    const ng = nuagesDansLaVue(-100, -40, 160, 80, 0, 500, grande);
    for (let k = 0; k < nb; k++) {
      const m = grande.slice(0, ng).find(c => Math.abs(c.x + 0 - (b[k].x - VENT_X * 10)) < 1e-6 && c.forme === b[k].forme);
      expect(m).toBeDefined();
    }
  });

  it('même vue, même instant : même résultat ; plafond respecté ; rien si max = 0', () => {
    const a: Nuage[] = [], b: Nuage[] = [];
    const n1 = nuagesDansLaVue(-300, -300, 300, 300, 5, MAX_HAUTE, a);
    const n2 = nuagesDansLaVue(-300, -300, 300, 300, 5, MAX_HAUTE, b);
    expect(n1).toBe(MAX_HAUTE);
    expect(n2).toBe(n1);
    for (let k = 0; k < n1; k++) expect(a[k]).toEqual(b[k]);
    expect(nuagesDansLaVue(0, 0, 50, 50, 0, 0, [])).toBe(0);
  });

  it('les paramètres des nuages restent dans des bornes sûres', () => {
    const out: Nuage[] = [];
    const n = nuagesDansLaVue(-500, -500, 500, 500, 123.4, 1000, out);
    for (let k = 0; k < n; k++) {
      const c = out[k];
      expect(c.rx).toBeGreaterThan(0);
      expect(c.rx).toBeLessThan(CELLULE);
      expect(c.ry).toBeGreaterThan(0);
      expect(c.a).toBeGreaterThan(0);
      expect(c.a).toBeLessThanOrEqual(1);
      expect(c.forme).toBeGreaterThanOrEqual(0);
      expect(c.forme).toBeLessThan(NB_FORMES);
    }
  });

  it('la lumière du jour suit la nuit et les ombres sont coupées selon la qualité', () => {
    expect(lumiereJour(0)).toBe(1);
    expect(lumiereJour(1)).toBe(0);
    expect(lumiereJour(NaN)).toBe(1);
    expect(lumiereJour(0.3)).toBeGreaterThan(lumiereJour(0.6));
    expect(ombresActives('basse', false, 0)).toBe(false);
    expect(ombresActives('moyenne', false, 0)).toBe(true);
    expect(ombresActives('haute', true, 0)).toBe(false);
    expect(ombresActives('haute', false, 1)).toBe(false);
    expect(maxNuages('basse')).toBe(0);
    expect(maxNuages('moyenne')).toBe(MAX_MOYENNE);
    expect(maxNuages('haute')).toBe(MAX_HAUTE);
  });

  it('chaque style a une teinte et une opacité modérée', () => {
    for (const s of ['classique', 'neon', 'encre'] as const) {
      const p = paramsOmbres(s);
      expect(p.alpha).toBeGreaterThan(0);
      expect(p.alpha).toBeLessThan(0.7);
    }
  });
});

describe('croissance organique des organes', () => {
  it('niveaux selon la qualité et les Effets réduits', () => {
    expect(niveauBourgeon('basse', false)).toBe('ancien');
    expect(niveauBourgeon('moyenne', false)).toBe('bourgeon');
    expect(niveauBourgeon('haute', false)).toBe('complet');
    expect(niveauBourgeon('haute', true)).toBe('fixe');
  });

  it('Basse et Effets réduits gardent l\'échelle linéaire d\'avant', () => {
    for (const n of ['ancien', 'fixe'] as const) {
      expect(echelleBourgeon(0, 3, 7, n)).toBeCloseTo(0.55);
      expect(echelleBourgeon(1, 3, 7, n)).toBeCloseTo(1);
      expect(echelleBourgeon(0.5, 1.234, 7, n)).toBeCloseTo(0.775);
    }
  });

  it('le bourgeon grandit, pulse sans dépasser de beaucoup, et arrive à 1 sans à-coup', () => {
    let prev = 0;
    for (let f = 0; f <= 1; f += 0.1) {
      const lisse = echelleBourgeon(f, 0, 3, 'complet');
      expect(lisse).toBeGreaterThanOrEqual(0.55 - 1e-9);
      expect(lisse).toBeLessThanOrEqual(1.08);
      for (let t = 0; t < 4; t += 0.05) {
        const e = echelleBourgeon(f, t, 3, 'bourgeon');
        expect(e).toBeGreaterThanOrEqual(0.55 + f * 0.45 - 1e-9);
        expect(e).toBeLessThanOrEqual((0.55 + f * 0.45) * 1.08);
      }
      expect(lisse).toBeGreaterThanOrEqual(prev - 0.03);
      prev = lisse;
    }
    expect(echelleBourgeon(NaN, 1, 1, 'complet')).toBeGreaterThan(0);
    expect(opaciteBourgeon(0)).toBeCloseTo(0.45);
    expect(opaciteBourgeon(1)).toBeCloseTo(0.85);
  });

  it('le rebond de fin part de 1, dépasse un peu, puis se résorbe', () => {
    expect(rebondFin(0)).toBe(1);
    expect(rebondFin(-1)).toBe(1);
    expect(rebondFin(DUREE_REBOND)).toBe(1);
    expect(rebondFin(9)).toBe(1);
    let max = 0, min = 9;
    for (let a = 0; a < DUREE_REBOND; a += 0.01) { const v = rebondFin(a); max = Math.max(max, v); min = Math.min(min, v); }
    expect(max).toBeGreaterThan(1.05);
    expect(max).toBeLessThan(1.25);
    expect(min).toBeGreaterThan(0.85);
    expect(rebondEnCours(0.1)).toBe(true);
    expect(rebondEnCours(DUREE_REBOND)).toBe(false);
    expect(rebondEnCours(-0.1)).toBe(false);
  });

  it('les veines sont déterministes et sortent puis se résorbent', () => {
    const a = { ang: 0, courbe: 0, long: 0 }, b = { ang: 0, courbe: 0, long: 0 };
    for (let k = 0; k < NB_VEINES; k++) {
      veine(42, k, a); veine(42, k, b);
      expect(a).toEqual(b);
      expect(a.long).toBeGreaterThan(0.25);
      expect(a.long).toBeLessThan(0.6);
    }
    expect(sortieVeine(0)).toBe(0);
    expect(sortieVeine(0.55)).toBeCloseTo(1);
    expect(sortieVeine(1)).toBeCloseTo(0);
    expect(sortieVeine(0.3)).toBeGreaterThan(0);
  });

  it('l\'éclatement : plus de morceaux en Haute et quand c\'est violent, rien en Basse, déterministe', () => {
    expect(nbEclats('ancien', true)).toBe(0);
    expect(nbEclats('fixe', false)).toBe(0);
    expect(nbEclats('fixe', true)).toBeGreaterThan(0);
    expect(nbEclats('complet', true)).toBeGreaterThan(nbEclats('bourgeon', true));
    expect(nbEclats('complet', true)).toBeGreaterThan(nbEclats('complet', false));
    const a = { ang: 0, vit: 0, taille: 0, teinte: 0 }, b = { ang: 0, vit: 0, taille: 0, teinte: 0 };
    for (let k = 0; k < 10; k++) {
      eclat(5, k, 10, a); eclat(5, k, 10, b);
      expect(a).toEqual(b);
      expect(a.vit).toBeGreaterThan(1);
      expect(a.taille).toBeGreaterThan(0.04);
    }
  });
});
