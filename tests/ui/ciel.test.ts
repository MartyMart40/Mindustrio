/** Ciel : fondu de la météo, teinte du cycle jour et nuit, nombre de particules. */
import { describe, expect, it } from 'vitest';
import { AVANT_MAX, CIEL_CAP, FONDU_TICS, NUIT_ALPHA, PERIODE_JOUR, alphaNuit, forceMeteo, nombreParticules, teinteCycle } from '../../src/render/cielMath';
import { fxSettings } from '../../src/ui/qualite';
import { getPref, PREFS } from '../../src/ui/confort';

const DUREE = 1350, WARN = 600;
// épisode de 1000 à 2350, prochain en 5000
const EPI = { until: 1000 + DUREE, next: 5000 };

describe('fondu de la météo', () => {
  it('monte au début, plein au milieu, descend à la fin', () => {
    expect(forceMeteo(1000, EPI, DUREE, WARN).force).toBe(0);
    const a = forceMeteo(1000 + FONDU_TICS / 2, EPI, DUREE, WARN).force;
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1);
    expect(forceMeteo(1700, EPI, DUREE, WARN).force).toBe(1);
    expect(forceMeteo(EPI.until - FONDU_TICS / 2, EPI, DUREE, WARN).force).toBeLessThan(1);
    expect(forceMeteo(EPI.until, EPI, DUREE, WARN).avant).toBe(0);
  });
  it('est monotone pendant la montée', () => {
    let prev = -1;
    for (let t = 1000; t <= 1000 + FONDU_TICS; t += 5) {
      const f = forceMeteo(t, EPI, DUREE, WARN).force;
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
  });
  it('donne un signe avant-coureur léger pendant l\'annonce seulement', () => {
    expect(forceMeteo(3000, EPI, DUREE, WARN)).toEqual({ force: 0, avant: 0 });
    const a = forceMeteo(5000 - 300, EPI, DUREE, WARN);
    expect(a.force).toBe(0);
    expect(a.avant).toBeGreaterThan(0);
    expect(forceMeteo(4999, EPI, DUREE, WARN).avant).toBeLessThanOrEqual(AVANT_MAX);
  });
  it('est nul sans météo', () => {
    expect(forceMeteo(10, undefined, DUREE, WARN)).toEqual({ force: 0, avant: 0 });
  });
});

describe('cycle jour et nuit', () => {
  it('commence en plein jour, atteint la nuit à mi-période, revient', () => {
    expect(teinteCycle(0).nuit).toBe(0);
    expect(teinteCycle(PERIODE_JOUR / 2).nuit).toBe(1);
    expect(teinteCycle(PERIODE_JOUR).nuit).toBeCloseTo(0, 6);
  });
  it('est stable (même tic, même teinte) et reste dans 0 à 1', () => {
    for (let t = 0; t < PERIODE_JOUR * 2; t += 97) {
      const c = teinteCycle(t);
      expect(c).toEqual(teinteCycle(t));
      expect(c.nuit).toBeGreaterThanOrEqual(0);
      expect(c.nuit).toBeLessThanOrEqual(1);
      expect(c.chaud).toBeGreaterThanOrEqual(0);
      expect(c.chaud).toBeLessThanOrEqual(1);
    }
  });
  it('a une transition lente (jamais de saut brutal)', () => {
    let prev = teinteCycle(0).nuit, max = 0;
    for (let t = 1; t < PERIODE_JOUR; t++) { const n = teinteCycle(t).nuit; max = Math.max(max, Math.abs(n - prev)); prev = n; }
    expect(max).toBeLessThan(0.002);
  });
  it('le voile reste discret et plus doux en effets réduits', () => {
    expect(alphaNuit(1, false)).toBe(NUIT_ALPHA);
    expect(NUIT_ALPHA).toBeLessThanOrEqual(0.3);
    expect(alphaNuit(1, true)).toBeLessThan(alphaNuit(1, false));
    expect(alphaNuit(0, false)).toBe(0);
  });
  it('la préférence existe, Oui par défaut', () => {
    expect(PREFS.some((p) => p.key === 'jourNuit')).toBe(true);
    expect(getPref('jourNuit')).toBe('oui');
  });
});

describe('nombre de particules', () => {
  it('est borné et décroît avec le niveau', () => {
    for (const k of ['poussiere', 'cendres', 'crue'] as const) {
      const n0 = nombreParticules(k, 0, false), n1 = nombreParticules(k, 1, false), n2 = nombreParticules(k, 2, false);
      expect(n0).toBeLessThanOrEqual(CIEL_CAP);
      expect(n0).toBeGreaterThan(n1);
      expect(n1).toBeGreaterThan(n2);
      expect(n2).toBeGreaterThan(0);
    }
  });
  it('est nul en effets réduits ou sans force', () => {
    expect(nombreParticules('crue', 0, true)).toBe(0);
    expect(nombreParticules('crue', 0, false, 0)).toBe(0);
  });
  it('suit les réglages réels', () => {
    const calm = fxSettings('reduits', 'haute');
    expect(nombreParticules('cendres', calm.particleLevel, calm.calm)).toBe(0);
    const basse = fxSettings('complets', 'basse');
    expect(nombreParticules('cendres', basse.particleLevel, basse.calm)).toBeLessThan(nombreParticules('cendres', 0, false));
  });
});
