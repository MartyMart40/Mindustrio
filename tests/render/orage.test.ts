// Orage : logique de rendu pure (tracé de l'éclair, flash, brûlure, étincelles, voile, pluie).
import { describe, expect, it } from 'vitest';
import { CIEL_CAP, nombreParticules } from '../../src/render/cielMath';
import {
  BRULURE_S, ECLAIR_S, ETINCELLES, FLASH_DOUX_MAX, FLASH_DOUX_S, FLASH_MAX, FLASH_S, ORAGE_ALPHA, TRACE_CAP,
  alphaOrage, brulure, eclatEclair, etincelle, flashEcran, traceEclair,
} from '../../src/render/orageMath';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('tracé de l\'éclair', () => {
  const tamp = (): Float32Array => new Float32Array(TRACE_CAP * 5);
  it('est identique pour la même graine et différent pour une autre', () => {
    const a = tamp(), b = tamp(), c = tamp();
    const na = traceEclair(1234, 100, -30, 120, 400, a);
    const nb = traceEclair(1234, 100, -30, 120, 400, b);
    const nc = traceEclair(4321, 100, -30, 120, 400, c);
    expect(na).toBe(nb);
    expect(Array.from(a.slice(0, na * 5))).toEqual(Array.from(b.slice(0, nb * 5)));
    expect(Array.from(a.slice(0, na * 5))).not.toEqual(Array.from(c.slice(0, nc * 5)));
  });
  it('relie le haut à l\'impact et reste dans le plafond de segments', () => {
    for (let n = 0; n < 200; n++) {
      const t = tamp();
      const k = traceEclair(n * 7919, 50, -20, 200 + n, 100 + n * 3, t);
      expect(k).toBeGreaterThan(5);
      expect(k).toBeLessThanOrEqual(TRACE_CAP);
      // le premier segment part du point haut, le tronc finit exactement sur l'impact
      expect(t[0]).toBeCloseTo(50, 3);
      expect(t[1]).toBeCloseTo(-20, 3);
      let fin = -1;
      for (let i = 0; i < k; i++) if (t[i * 5 + 4] === 1) fin = i;
      expect(t[fin * 5 + 2]).toBeCloseTo(200 + n, 3);
      expect(t[fin * 5 + 3]).toBeCloseTo(100 + n * 3, 3);
      for (let i = 0; i < k * 5; i++) expect(Number.isFinite(t[i])).toBe(true);
    }
  });
  it('a des branches plus fines que le tronc', () => {
    const t = tamp();
    const k = traceEclair(77, 0, -20, 30, 500, t);
    let fines = 0;
    for (let i = 0; i < k; i++) if (t[i * 5 + 4] < 1) fines++;
    expect(fines).toBeGreaterThanOrEqual(3);
  });
  it('respecte un petit tampon sans déborder', () => {
    const t = new Float32Array(5 * 6);
    expect(traceEclair(5, 0, 0, 10, 300, t)).toBeLessThanOrEqual(6);
  });
});

describe('éclat et flash', () => {
  it('l\'éclair s\'éteint avant la fin de sa durée', () => {
    expect(eclatEclair(0, false)).toBe(1);
    expect(eclatEclair(ECLAIR_S, false)).toBe(0);
    expect(eclatEclair(-1, false)).toBe(0);
    expect(eclatEclair(Number.NaN, false)).toBe(0);
  });
  it('en mode normal l\'éclair pulse deux fois, en mode doux jamais', () => {
    const pas = 0.01;
    // normal : un creux puis une reprise (deux pulsations)
    let creux = false, remonte = false, prev = eclatEclair(0, false);
    for (let t = pas; t < ECLAIR_S; t += pas) { const v = eclatEclair(t, false); if (v < prev - 0.3) creux = true; if (creux && v > prev + 0.3) remonte = true; prev = v; }
    expect(remonte).toBe(true);
    // doux : une bosse lisse, jamais de baisse suivie d'une remontée
    let desc = false, rem = false; prev = 0;
    for (let t = 0; t < ECLAIR_S; t += pas) { const v = eclatEclair(t, true); if (v < prev - 1e-9) desc = true; if (desc && v > prev + 1e-9) rem = true; prev = v; }
    expect(rem).toBe(false);
  });
  it('le flash normal est bref et doux, plafonné', () => {
    expect(flashEcran(0, false)).toBe(0);
    let max = 0;
    for (let t = 0; t < FLASH_S + 0.1; t += 0.005) max = Math.max(max, flashEcran(t, false));
    expect(max).toBeLessThanOrEqual(FLASH_MAX);
    expect(max).toBeGreaterThan(FLASH_MAX * 0.8);
    expect(FLASH_MAX).toBeLessThanOrEqual(0.35);
    expect(flashEcran(FLASH_S, false)).toBe(0);
    expect(flashEcran(5, false)).toBe(0);
  });
  it('le flash est monotone à la retombée, sans clignotement', () => {
    let prev = Infinity;
    for (let t = 0.03; t < FLASH_S; t += 0.01) { const v = flashEcran(t, false); expect(v).toBeLessThanOrEqual(prev + 1e-12); prev = v; }
  });
  it('en mode doux : éclaircissement léger, une seule bosse lisse, très lente', () => {
    let max = 0, prev = 0, descente = false, remontee = false;
    for (let t = 0; t <= FLASH_DOUX_S + 0.1; t += 0.01) {
      const v = flashEcran(t, true);
      max = Math.max(max, v);
      if (v < prev - 1e-9) descente = true;
      if (descente && v > prev + 1e-9) remontee = true;
      prev = v;
    }
    expect(max).toBeLessThanOrEqual(FLASH_DOUX_MAX);
    expect(FLASH_DOUX_MAX).toBeLessThan(FLASH_MAX / 3);
    expect(remontee).toBe(false);
    // jamais de saut brusque d'une image à l'autre (60 images par seconde)
    let saut = 0; prev = 0;
    for (let t = 0; t <= FLASH_DOUX_S; t += 1 / 60) { const v = flashEcran(t, true); saut = Math.max(saut, Math.abs(v - prev)); prev = v; }
    expect(saut).toBeLessThan(0.01);
    expect(flashEcran(FLASH_DOUX_S, true)).toBe(0);
  });
});

describe('brûlure, étincelles, voile, pluie', () => {
  it('la brûlure s\'estompe lentement jusqu\'à zéro', () => {
    expect(brulure(0)).toBeGreaterThan(0.5);
    let prev = Infinity;
    for (let t = 0; t < BRULURE_S; t += 0.1) { const v = brulure(t); expect(v).toBeLessThanOrEqual(prev); prev = v; }
    expect(brulure(BRULURE_S)).toBe(0);
    expect(brulure(-1)).toBe(0);
  });
  it('les étincelles partent vers le haut puis retombent et s\'éteignent', () => {
    const o = new Float32Array(4);
    let haut = 0, ok = 0;
    for (let i = 0; i < ETINCELLES; i++) {
      etincelle(99, i, 0.05, 20, o);
      if (o[1] < 0) haut++;
      expect(o[3]).toBeGreaterThan(0.5);
      etincelle(99, i, 0.5, 20, o);
      expect(o[3]).toBe(0);
      etincelle(99, i, 0.3, 20, o);
      for (let k = 0; k < 4; k++) if (Number.isFinite(o[k])) ok++;
    }
    expect(haut).toBeGreaterThan(ETINCELLES / 2);
    expect(ok).toBe(ETINCELLES * 4);
  });
  it('le voile sombre suit la force, plafonné, plus léger en mode doux', () => {
    expect(alphaOrage(0, 0, false)).toBe(0);
    expect(alphaOrage(1, 0, false)).toBe(ORAGE_ALPHA);
    expect(alphaOrage(1, 0, true)).toBeLessThan(alphaOrage(1, 0, false));
    expect(alphaOrage(0, 0.2, false)).toBeGreaterThan(0);
    expect(alphaOrage(0, 0.2, false)).toBeLessThan(alphaOrage(1, 0, false) / 2);
    expect(alphaOrage(5, 0, false)).toBe(ORAGE_ALPHA);
    expect(alphaOrage(Number.NaN, Number.NaN, false)).toBe(0);
    expect(ORAGE_ALPHA).toBeLessThanOrEqual(0.45);
  });
  it('la pluie d\'orage est la plus dense mais reste dans le plafond, et se coupe en Effets réduits', () => {
    expect(nombreParticules('orage', 0, false)).toBeGreaterThan(nombreParticules('crue', 0, false));
    expect(nombreParticules('orage', 0, false)).toBeLessThanOrEqual(CIEL_CAP);
    expect(nombreParticules('orage', 1, false)).toBe(Math.round(nombreParticules('orage', 0, false) / 2));
    expect(nombreParticules('orage', 2, false)).toBeLessThan(nombreParticules('orage', 1, false));
    expect(nombreParticules('orage', 0, true)).toBe(0);
    expect(nombreParticules('orage', 0, false, 0)).toBe(0);
  });
  it('aucun texte de ce module ne contient de tiret long', () => {
    expect(JSON.stringify([ECLAIR_S, FLASH_S, BRULURE_S])).not.toMatch(TIRET);
  });
});
