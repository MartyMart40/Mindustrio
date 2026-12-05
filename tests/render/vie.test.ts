import { describe, expect, it } from 'vitest';
import {
  amplitudeOrgane, bulleAutorisee, bulleDue, chargeUsine, echelleRespiration, frontRetour,
  phaseOrgane, pulsRetourAlpha, respire, vieCoupee, vitesseRespiration,
} from '../../src/render/vie';

const PLEIN = { calm: false, reduced: false, lowDetail: false };
const actif = { connected: true, building: 0, actual: 1.5, idle: null as null };

describe('phase des organes', () => {
  it('est stable et dépend de la position', () => {
    expect(phaseOrgane(12, 7)).toBe(phaseOrgane(12, 7));
    const ph = new Set<number>();
    for (let i = 0; i < 20; i++) ph.add(phaseOrgane(i, i * 3 + 1));
    expect(ph.size).toBeGreaterThan(15);
    for (const p of ph) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThan(Math.PI * 2); }
  });
});

describe('amplitude de respiration', () => {
  it('est plus marquée quand l\'usine produit davantage', () => {
    const peu = amplitudeOrgane('glande', 3, { ...actif, actual: 0.5 }, PLEIN);
    const bcp = amplitudeOrgane('glande', 3, { ...actif, actual: 3 }, PLEIN);
    expect(peu).toBeGreaterThan(0);
    expect(bcp).toBeGreaterThan(peu);
  });
  it('est nulle à l\'arrêt, affamée, coupée ou en construction', () => {
    expect(amplitudeOrgane('digesteur', 3, { ...actif, rate: 0 }, PLEIN)).toBe(0);
    expect(amplitudeOrgane('digesteur', 3, { ...actif, actual: 0 }, PLEIN)).toBe(0);
    expect(amplitudeOrgane('digesteur', 3, { ...actif, idle: 'stock' }, PLEIN)).toBe(0);
    expect(amplitudeOrgane('digesteur', 3, { ...actif, connected: false }, PLEIN)).toBe(0);
    expect(amplitudeOrgane('digesteur', 3, { ...actif, building: 5 }, PLEIN)).toBe(0);
  });
  it('se coupe en Effets réduits et en mouvement réduit, et se simplifie en qualité réduite', () => {
    expect(amplitudeOrgane('glande', 3, actif, { ...PLEIN, calm: true })).toBe(0);
    expect(amplitudeOrgane('glande', 3, actif, { ...PLEIN, reduced: true })).toBe(0);
    const pleine = amplitudeOrgane('glande', 3, actif, PLEIN);
    expect(amplitudeOrgane('glande', 3, actif, { ...PLEIN, lowDetail: true })).toBeCloseTo(pleine / 2);
  });
  it('ignore les organes qui ne respirent pas', () => {
    expect(respire('paroi')).toBe(false);
    expect(amplitudeOrgane('paroi', undefined, actif, PLEIN)).toBe(0);
    expect(respire('mycelium')).toBe(true);
    expect(amplitudeOrgane('mycelium', undefined, actif, PLEIN)).toBeGreaterThan(0);
  });
  it('charge d\'usine bornée', () => {
    expect(chargeUsine(3, { ...actif, actual: 9 })).toBe(1);
    expect(chargeUsine(0, actif)).toBe(0);
    expect(vitesseRespiration('glande', 3, { ...actif, actual: 3 })).toBeGreaterThan(vitesseRespiration('glande', 3, { ...actif, actual: 0.3 }));
  });
});

describe('échelle de respiration', () => {
  it('reste dans 1 +/- amplitude, et vaut 1 sans amplitude', () => {
    for (let t = 0; t < 10; t += 0.1) {
      const e = echelleRespiration(0.05, 3, 1, t);
      expect(e).toBeGreaterThanOrEqual(0.95 - 1e-9);
      expect(e).toBeLessThanOrEqual(1.05 + 1e-9);
    }
    expect(echelleRespiration(0, 3, 1, 4.2)).toBe(1);
  });
  it('est déphasée d\'un organe à l\'autre', () => {
    expect(echelleRespiration(0.05, 3, phaseOrgane(1, 1), 2)).not.toBe(echelleRespiration(0.05, 3, phaseOrgane(9, 4), 2));
  });
});

describe('bulles de production', () => {
  it('sont permises seulement en pleins effets et pleine qualité', () => {
    expect(bulleAutorisee(PLEIN, 0)).toBe(true);
    expect(bulleAutorisee(PLEIN, 1)).toBe(true);
    expect(bulleAutorisee(PLEIN, 2)).toBe(false);
    expect(bulleAutorisee({ ...PLEIN, calm: true }, 0)).toBe(false);
    expect(bulleAutorisee({ ...PLEIN, reduced: true }, 0)).toBe(false);
    expect(bulleAutorisee({ ...PLEIN, lowDetail: true }, 0)).toBe(false);
  });
  it('partent sur une hausse du compteur, avec un intervalle minimal', () => {
    expect(bulleDue(undefined, 1, -10, 5)).toBe(false);
    expect(bulleDue(2, 2, -10, 5)).toBe(false);
    expect(bulleDue(2, 3, -10, 5)).toBe(true);
    expect(bulleDue(2, 3, 4.9, 5)).toBe(false);
  });
});

describe('pouls de retour des tentacules', () => {
  it('est coupé comme le reste et discret sinon', () => {
    expect(pulsRetourAlpha({ ...PLEIN, calm: true })).toBe(0);
    expect(pulsRetourAlpha({ ...PLEIN, reduced: true })).toBe(0);
    expect(pulsRetourAlpha({ ...PLEIN, lowDetail: true })).toBe(0);
    expect(pulsRetourAlpha(PLEIN)).toBeGreaterThan(0);
    expect(pulsRetourAlpha(PLEIN)).toBeLessThan(0.2);
    expect(vieCoupee(PLEIN)).toBe(false);
  });
  it('recule quand l\'onde sortante avance, et reste dans la période', () => {
    const L = 30;
    const a = frontRetour(5, L), b = frontRetour(6, L);
    expect(b).toBeCloseTo(a - 1);
    for (let w = 0; w < L; w += 0.7) {
      const f = frontRetour(w, L);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(L);
    }
    expect(frontRetour(1, 0)).toBe(0);
  });
});
