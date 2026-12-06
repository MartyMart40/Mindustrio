import { describe, expect, it } from 'vitest';
import { CREATURES } from '../../src/content/content';
import {
  CREUX_ATTERRI, DELAI_IMPACT, DUREE_TASSE, ETIRE_MAX, TASSE_MIN, V_DEBUT, V_PLEIN,
  etirable, etirementVitesse, facteursEtirement, negligeable, tassement,
} from '../../src/render/etirement';
import type { Etirement } from '../../src/render/etirement';

const out = (): Etirement => ({ along: 1, across: 1 });

describe('étirement selon la vitesse', () => {
  it('aucun étirement à l\'arrêt et sous le seuil', () => {
    expect(etirementVitesse(0)).toBe(1);
    expect(etirementVitesse(V_DEBUT)).toBe(1);
  });
  it('proportionnel entre le seuil et la vitesse pleine', () => {
    const mi = etirementVitesse((V_DEBUT + V_PLEIN) / 2);
    expect(mi).toBeCloseTo(1 + (ETIRE_MAX - 1) / 2, 6);
    expect(etirementVitesse(2)).toBeLessThan(etirementVitesse(4));
  });
  it('plafonné à ETIRE_MAX', () => {
    expect(etirementVitesse(V_PLEIN)).toBeCloseTo(ETIRE_MAX, 6);
    expect(etirementVitesse(50)).toBeCloseTo(ETIRE_MAX, 6);
    expect(ETIRE_MAX).toBe(1.25);
  });
});

describe('tassement', () => {
  it('rien avant le contact ni une fois fini', () => {
    expect(tassement(-0.1, 0.15)).toBe(1);
    expect(tassement(DUREE_TASSE, 0.15)).toBe(1);
    expect(tassement(5, 0.15)).toBe(1);
  });
  it('creux maximal au contact, remontée jusqu\'à 1 puis léger rebond (au plus 1,05)', () => {
    expect(tassement(0, 0.15)).toBeCloseTo(0.85, 6);
    let prec = tassement(0, 0.15);
    for (let u = 0.05; u <= 0.55; u += 0.05) {
      const t = tassement(u * DUREE_TASSE, 0.15);
      expect(t).toBeGreaterThan(prec);
      prec = t;
    }
    for (let u = 0.6; u < 1; u += 0.05) expect(tassement(u * DUREE_TASSE, 0.15)).toBeLessThanOrEqual(1.05);
  });
  it('jamais sous 1 - creux', () => {
    for (let a = 0; a < DUREE_TASSE; a += 0.005) expect(tassement(a, 0.12)).toBeGreaterThanOrEqual(0.88 - 1e-9);
  });
});

describe('facteurs d\'une bibitte', () => {
  it('aire conservée dans tous les cas', () => {
    const e = out();
    for (const v of [0, 1, 3, 6, 40]) for (const am of [-1, 0, 0.1, 0.2, 0.3, 1e9]) for (const ap of [0, 0.1, 1e9]) {
      facteursEtirement(v, am, ap, e);
      expect(e.along * e.across).toBeCloseTo(1, 9);
    }
  });
  it('plafonné entre TASSE_MIN et ETIRE_MAX', () => {
    const e = out();
    for (const v of [0, 2, 5.2, 99]) for (let am = 0; am < 0.4; am += 0.01) for (const ap of [0, 0.05, 0.15, 1e9]) {
      facteursEtirement(v, am, ap, e);
      expect(e.along).toBeGreaterThanOrEqual(TASSE_MIN - 1e-9);
      expect(e.along).toBeLessThanOrEqual(ETIRE_MAX + 1e-9);
      expect(e.across).toBeGreaterThanOrEqual(1 / ETIRE_MAX - 1e-9);
      expect(e.across).toBeLessThanOrEqual(1 / TASSE_MIN + 1e-9);
    }
  });
  it('à l\'arrêt et sans geste : forme intacte, transformation négligeable', () => {
    const e = facteursEtirement(0, 1e9, 1e9, out());
    expect(e.along).toBe(1);
    expect(negligeable(e)).toBe(true);
  });
  it('une bibitte rapide s\'allonge, une morsure la tasse après DELAI_IMPACT', () => {
    expect(facteursEtirement(5, 1e9, 1e9, out()).along).toBeGreaterThan(1.2);
    expect(facteursEtirement(0, DELAI_IMPACT, 1e9, out()).along).toBeCloseTo(0.85, 6);
    expect(facteursEtirement(0, 0.01, 1e9, out()).along).toBe(1);
  });
  it('l\'atterrissage tasse de CREUX_ATTERRI et élargit en travers', () => {
    const e = facteursEtirement(0, 1e9, 0, out());
    expect(e.along).toBeCloseTo(1 - CREUX_ATTERRI, 6);
    expect(e.across).toBeGreaterThan(1);
  });
  it('réutilise l\'objet de sortie', () => {
    const o = out();
    expect(facteursEtirement(3, 1e9, 1e9, o)).toBe(o);
  });
});

describe('qui peut s\'étirer', () => {
  it('les mégas et boss n\'ont pas d\'étirement', () => {
    for (const id of ['serpent', 'kraken', 'nueemere', 'reine', 'meduseceleste', 'tempete', 'behemoth', 'leviathan', 'portenuee'] as const) {
      expect(etirable(CREATURES[id], id === 'serpent'), id).toBe(false);
    }
  });
  it('les bibittes ordinaires s\'étirent, pas les nuées ni les bombes à mèche', () => {
    for (const id of ['rampant', 'veilleur', 'cracheuse', 'libellule', 'guepe', 'irisee', 'spore'] as const) expect(etirable(CREATURES[id]), id).toBe(true);
    expect(etirable(CREATURES.moucheron)).toBe(false);
    expect(etirable(CREATURES.bombe)).toBe(false);
  });
});
