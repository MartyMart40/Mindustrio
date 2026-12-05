/** Ambiance : gains des couches de météo et de nuit, cadence des sons ponctuels, écart des annonces. */
import { describe, expect, it } from 'vitest';
import {
  BAISSE_NUIT, ECART_ANNONCE_MS, cadence, gainJour, gainNuit, gainsAmbiance, gainsMeteo, nombreEvenements, peutAnnoncer,
} from '../../src/ui/ambianceMath';
import { NIVEAU_MAX } from '../../src/ui/ambiance';

describe('couche de météo', () => {
  it('est silencieuse sans épisode ou à force nulle', () => {
    expect(gainsMeteo(undefined, 1)).toEqual({ vent: 0, sable: 0, grondement: 0, pluie: 0 });
    expect(gainsMeteo('crue', 0)).toEqual({ vent: 0, sable: 0, grondement: 0, pluie: 0 });
  });
  it('active les voix propres à chaque genre', () => {
    const p = gainsMeteo('poussiere', 1);
    expect(p.vent).toBeGreaterThan(0); expect(p.sable).toBeGreaterThan(0);
    expect(p.grondement + p.pluie).toBe(0);
    const c = gainsMeteo('cendres', 1);
    expect(c.grondement).toBeGreaterThan(0);
    expect(c.vent + c.sable + c.pluie).toBe(0);
    const r = gainsMeteo('crue', 1);
    expect(r.pluie).toBeGreaterThan(0);
    expect(r.vent + r.sable + r.grondement).toBe(0);
  });
  it('suit la force en fondu, bornée à 0..1', () => {
    expect(gainsMeteo('crue', 0.5).pluie).toBeCloseTo(gainsMeteo('crue', 1).pluie / 2, 6);
    expect(gainsMeteo('crue', 7).pluie).toBe(gainsMeteo('crue', 1).pluie);
    expect(gainsMeteo('crue', -3).pluie).toBe(0);
    expect(gainsMeteo('crue', Number.NaN).pluie).toBe(0);
  });
});

describe('nuit', () => {
  it('baisse un peu le jour, au plus de BAISSE_NUIT', () => {
    expect(gainJour(0, true)).toBe(1);
    expect(gainJour(1, true)).toBeCloseTo(1 - BAISSE_NUIT, 6);
    expect(gainJour(0.5, true)).toBeLessThan(1);
    expect(gainJour(0.5, true)).toBeGreaterThan(1 - BAISSE_NUIT);
  });
  it('fait venir la couche de nuit seulement quand la nuit est franche', () => {
    expect(gainNuit(0, true)).toBe(0);
    expect(gainNuit(0.1, true)).toBe(0);
    expect(gainNuit(0.6, true)).toBeGreaterThan(0);
    expect(gainNuit(1, true)).toBe(1);
  });
  it('ne change rien si Jour et nuit est désactivé', () => {
    expect(gainJour(1, false)).toBe(1);
    expect(gainNuit(1, false)).toBe(0);
    expect(cadence(undefined, 0, 1, false).grillon).toBe(0);
  });
});

describe('gains d\'ensemble et volume', () => {
  const base = { kind: 'crue' as const, force: 1, nuit: 1, jourNuit: true };
  it('le bus suit le curseur Ambiance et vaut 0 s\'il est coupé', () => {
    expect(gainsAmbiance({ ...base, volume: 0 }, NIVEAU_MAX).bus).toBe(0);
    expect(gainsAmbiance({ ...base, volume: 1 }, NIVEAU_MAX).bus).toBeCloseTo(NIVEAU_MAX, 8);
    expect(gainsAmbiance({ ...base, volume: 0.5 }, NIVEAU_MAX).bus).toBeCloseTo(NIVEAU_MAX / 2, 8);
    expect(gainsAmbiance({ ...base, volume: 9 }, NIVEAU_MAX).bus).toBeCloseTo(NIVEAU_MAX, 8);
  });
  it('combine météo et nuit', () => {
    const g = gainsAmbiance({ ...base, volume: 1 }, NIVEAU_MAX);
    expect(g.pluie).toBeGreaterThan(0);
    expect(g.nuit).toBe(1);
    expect(g.jour).toBeCloseTo(1 - BAISSE_NUIT, 6);
  });
});

describe('sons ponctuels', () => {
  it('la cadence suit le genre et la force', () => {
    expect(cadence('crue', 1, 0, true).goutte).toBeGreaterThan(0);
    expect(cadence('crue', 1, 0, true).crepit).toBe(0);
    expect(cadence('cendres', 1, 0, true).crepit).toBeGreaterThan(0);
    expect(cadence('cendres', 1, 0, true).goutte).toBe(0);
    expect(cadence('crue', 0.5, 0, true).goutte).toBeCloseTo(cadence('crue', 1, 0, true).goutte / 2, 6);
    expect(cadence('poussiere', 1, 0, true)).toEqual({ goutte: 0, clapot: 0, crepit: 0, grillon: 0 });
    expect(cadence(undefined, 0, 1, true).grillon).toBeGreaterThan(0);
  });
  it('le nombre d\'événements reste borné et suit le tirage', () => {
    expect(nombreEvenements(0, 0.5, 0)).toBe(0);
    expect(nombreEvenements(2, 0.5, 0.99)).toBe(1);
    expect(nombreEvenements(3, 0.5, 0.2)).toBe(2);
    expect(nombreEvenements(3, 0.5, 0.9)).toBe(1);
    expect(nombreEvenements(1000, 0.5, 0)).toBe(6);
    expect(nombreEvenements(1000, 0.5, 0, 2)).toBe(2);
  });
});

describe('annonce d\'un épisode', () => {
  it('ne se répète pas avant l\'écart minimal', () => {
    expect(peutAnnoncer(1e6, -1e9)).toBe(true);
    expect(peutAnnoncer(1000 + ECART_ANNONCE_MS - 1, 1000)).toBe(false);
    expect(peutAnnoncer(1000 + ECART_ANNONCE_MS, 1000)).toBe(true);
  });
});
