import { describe, expect, it } from 'vitest';
import { autoriseDepart, facteurHauteur, facteurVolume, VAR_HAUTEUR, VAR_VOLUME } from '../../src/ui/sonVariation';
import { avanceIntensite, cibleIntensite, DESCENTE_S, GAIN_COUCHE, MONTEE_S, niveauCouche, rythmeAssaut } from '../../src/ui/musiqueAssaut';

describe('variation des bruitages', () => {
  it('reste dans quelques pour cent', () => {
    for (const u of [0, 0.25, 0.5, 0.99, 1]) {
      expect(Math.abs(facteurHauteur(u) - 1)).toBeLessThanOrEqual(VAR_HAUTEUR + 1e-9);
      expect(Math.abs(facteurVolume(u) - 1)).toBeLessThanOrEqual(VAR_VOLUME + 1e-9);
    }
    expect(facteurHauteur(0.5)).toBeCloseTo(1, 9);
    expect(facteurHauteur(NaN)).toBeCloseTo(1, 9);
  });
  it('limite à 3 départs en 100 ms', () => {
    const h: number[] = [];
    const r = [0, 10, 20, 30, 99].map((t) => autoriseDepart(h, t));
    expect(r).toEqual([true, true, true, false, false]);
    expect(autoriseDepart(h, 100)).toBe(true);
  });
});

describe('couche d\'assaut', () => {
  it('cible 1 seulement pendant un assaut en cours', () => {
    expect(cibleIntensite('assaut')).toBe(1);
    expect(cibleIntensite('assaut', true)).toBe(0);
    expect(cibleIntensite('repit')).toBe(0);
    expect(cibleIntensite(undefined)).toBe(0);
  });
  it('monte et descend en fondu, bornée à 0..1', () => {
    let i = 0;
    i = avanceIntensite(i, 1, MONTEE_S / 2);
    expect(i).toBeCloseTo(0.5, 9);
    i = avanceIntensite(i, 1, 100);
    expect(i).toBe(1);
    i = avanceIntensite(i, 0, DESCENTE_S / 4);
    expect(i).toBeCloseTo(0.75, 9);
    expect(avanceIntensite(i, 0, 100)).toBe(0);
    expect(avanceIntensite(NaN, 1, 1)).toBeGreaterThanOrEqual(0);
  });
  it('respecte le volume Musique', () => {
    expect(niveauCouche(1, 1)).toBeCloseTo(GAIN_COUCHE, 9);
    expect(niveauCouche(1, 0.5)).toBeCloseTo(GAIN_COUCHE / 2, 9);
    expect(niveauCouche(1, 0)).toBe(0);
    expect(niveauCouche(0, 1)).toBe(0);
  });
  it('rythme : vide hors assaut, plus riche quand l\'intensité monte, déterministe', () => {
    expect(rythmeAssaut(0, 38)).toEqual([]);
    const doux = rythmeAssaut(0.1, 38);
    const moyen = rythmeAssaut(0.6, 38);
    const fort = rythmeAssaut(1, 38);
    expect(doux.length).toBeLessThan(moyen.length);
    expect(moyen.length).toBeLessThan(fort.length);
    expect(rythmeAssaut(1, 38, 3)).toEqual(rythmeAssaut(1, 38, 3));
    for (const c of fort) { expect(c.t).toBeGreaterThanOrEqual(0); expect(c.t).toBeLessThan(4); expect(c.midi).toBeGreaterThan(0); }
  });
});
