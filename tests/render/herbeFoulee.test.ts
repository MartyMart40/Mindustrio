import { describe, expect, it } from 'vitest';
import {
  ChampFoulee, GARDE, MAX_UNITES, PLAT_MAX, RAYON_MAX, RAYON_MIN, TAU,
  aplatissementHerbe, forcePietinement, inclinaisonHerbe, rayonPietinement, redressement,
} from '../../src/render/herbeFoulee';
import type { LectureHerbe } from '../../src/render/herbeFoulee';
import { cranCouche } from '../../src/render/eau';

const lec = (): LectureHerbe => ({ pente: 0, plat: 0 });

describe('couchage de l\'herbe (calcul pur)', () => {
  it('force : pleine au centre, nulle au rayon et au-delà', () => {
    expect(forcePietinement(0, 1)).toBe(1);
    expect(forcePietinement(1, 1)).toBe(0);
    expect(forcePietinement(2, 1)).toBe(0);
    expect(forcePietinement(0.3, 1)).toBeGreaterThan(forcePietinement(0.7, 1));
  });
  it('redressement : tenu un instant, puis décroissance douce vers 0', () => {
    expect(redressement(0)).toBe(1);
    expect(redressement(GARDE)).toBe(1);
    expect(redressement(GARDE + TAU)).toBeCloseTo(Math.exp(-1), 6);
    expect(redressement(10)).toBeLessThan(0.01);
    expect(redressement(1)).toBeGreaterThan(redressement(2));
  });
  it('rayon borné', () => {
    expect(rayonPietinement(0)).toBe(RAYON_MIN);
    expect(rayonPietinement(10)).toBe(RAYON_MAX);
  });
  it('inclinaison : poussée du côté opposé à l\'unité, nulle sous elle, bornée', () => {
    expect(inclinaisonHerbe(0, 1)).toBe(0);
    expect(inclinaisonHerbe(0.5, 1)).toBeGreaterThan(0);
    expect(inclinaisonHerbe(-0.5, 1)).toBeLessThan(0);
    expect(inclinaisonHerbe(0.5, 0)).toBe(0);
    expect(Math.abs(inclinaisonHerbe(99, 5))).toBeLessThanOrEqual(1);
    expect(inclinaisonHerbe(0.5, 0.4)).toBeLessThan(inclinaisonHerbe(0.5, 1));
  });
  it('aplatissement : 0 debout, PLAT_MAX au plus', () => {
    expect(aplatissementHerbe(0)).toBe(0);
    expect(aplatissementHerbe(1)).toBe(PLAT_MAX);
    expect(aplatissementHerbe(9)).toBe(PLAT_MAX);
  });
  it('cran de touffe couchée : poussé vers le bon côté, de 0 à 4', () => {
    expect(cranCouche(2, 0)).toBe(2);
    expect(cranCouche(2, 1)).toBe(4);
    expect(cranCouche(2, -1)).toBe(0);
    expect(cranCouche(4, 1)).toBe(4);
    expect(cranCouche(0, -1)).toBe(0);
  });
});

describe('champ de foulées', () => {
  it('l\'herbe est debout sans passage', () => {
    const F = new ChampFoulee();
    F.debut(0);
    expect(F.lire(5, 5, 0, lec())).toBe(false);
  });
  it('couchée au passage, poussée à l\'opposé, puis redressée', () => {
    const F = new ChampFoulee();
    F.debut(10);
    F.marquer(5, 5, 0.3, 10);
    const o = lec();
    expect(F.lire(5.3, 5.05, 10.1, o)).toBe(true);
    expect(o.pente).toBeGreaterThan(0);
    expect(o.plat).toBeGreaterThan(0);
    expect(F.lire(4.7, 5.05, 10.1, o)).toBe(true);
    expect(o.pente).toBeLessThan(0);
    const plat0 = o.plat;
    expect(F.lire(4.7, 5.05, 11.5, o)).toBe(true);
    expect(o.plat).toBeLessThan(plat0);
    expect(F.lire(4.7, 5.05, 30, o)).toBe(false);
  });
  it('rien hors du rayon', () => {
    const F = new ChampFoulee();
    F.marquer(5, 5, 0.3, 0);
    expect(F.lire(9, 9, 0.1, lec())).toBe(false);
  });
  it('plafond d\'unités par image, remis à zéro à chaque image', () => {
    const F = new ChampFoulee();
    F.debut(0);
    let ok = 0;
    for (let i = 0; i < MAX_UNITES + 20; i++) if (F.marquer(i * 3, 0, 0.3, 0)) ok++;
    expect(ok).toBe(MAX_UNITES);
    expect(F.traitees).toBe(MAX_UNITES);
    F.debut(0.016);
    expect(F.traitees).toBe(0);
    expect(F.marquer(0, 0, 0.3, 0.016)).toBe(true);
  });
  it('le champ s\'éteint seul quand tout s\'est redressé, et si l\'horloge recule', () => {
    const F = new ChampFoulee();
    F.marquer(1, 1, 0.3, 5);
    expect(F.actif).toBe(true);
    F.debut(60);
    expect(F.actif).toBe(false);
    F.marquer(1, 1, 0.3, 100);
    F.debut(2);
    expect(F.actif).toBe(false);
  });
});
