/** Musique qui grandit avec la colonie : choix pur des couches par stade. */
import { describe, expect, it } from 'vitest';
import { STADE_MAX, notesStade, planStade, stadeValide } from '../../src/ui/musiqueStade';
import { COULEURS } from '../../src/ui/musique';

describe('musique par stade', () => {
  it('stade 1 sobre : aucune voix ajoutée', () => {
    const p = planStade(1);
    expect([p.contre, p.arpege, p.grave, p.accent]).toEqual([0, 0, 0, 0]);
    expect(p.tempo).toBe(1);
    expect(notesStade(1, 38, COULEURS.prairie.mode, 0, 0)).toEqual([]);
  });

  it('une voix de plus par stade, jamais retirée en montant', () => {
    const nb = (s: number): number => { const p = planStade(s); return [p.contre, p.arpege, p.grave, p.accent].filter((x) => x > 0).length; };
    expect(planStade(2).contre).toBeGreaterThan(0);
    expect(planStade(2).arpege).toBe(0);
    expect(planStade(3).arpege).toBeGreaterThan(0);
    expect(planStade(3).grave).toBe(0);
    expect(planStade(4).grave).toBeGreaterThan(0);
    expect(planStade(4).accent).toBeGreaterThan(0);
    for (let s = 1; s < STADE_MAX; s++) expect(nb(s + 1)).toBeGreaterThan(nb(s));
    for (let s = 1; s < STADE_MAX; s++) {
      const a = planStade(s), b = planStade(s + 1);
      expect(b.contre).toBeGreaterThanOrEqual(a.contre);
      expect(b.arpege).toBeGreaterThanOrEqual(a.arpege);
      expect(b.grave).toBeGreaterThanOrEqual(a.grave);
    }
  });

  it('niveaux relatifs dans 0..1, tempo qui monte très légèrement', () => {
    let prec = 0;
    for (let s = 1; s <= STADE_MAX; s++) {
      const p = planStade(s);
      for (const v of [p.contre, p.arpege, p.grave, p.accent]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(p.tempo).toBeGreaterThan(prec);
      expect(p.tempo).toBeLessThanOrEqual(1.05);
      prec = p.tempo;
    }
  });

  it('stades hors bornes ou invalides ramenés dans 1..4', () => {
    expect(stadeValide(NaN)).toBe(1);
    expect(stadeValide(0)).toBe(1);
    expect(stadeValide(9)).toBe(STADE_MAX);
    expect(planStade(5)).toEqual(planStade(4));
    expect(planStade(undefined as unknown as number)).toEqual(planStade(1));
  });

  it('notes valides, dans la mesure, et seulement des voix actives', () => {
    for (const [id, c] of Object.entries(COULEURS)) {
      for (let s = 1; s <= STADE_MAX; s++) {
        for (let m = 0; m < 4; m++) {
          for (const deg of [0, 3, 6, 4, 2]) {
            const p = planStade(s);
            for (const n of notesStade(s, c.racine, c.mode, deg, m)) {
              expect(Number.isFinite(n.midi), id).toBe(true);
              expect(n.midi).toBeGreaterThanOrEqual(24);
              expect(n.midi).toBeLessThan(110);
              expect(n.t).toBeGreaterThanOrEqual(0);
              expect(n.t + n.dur).toBeLessThanOrEqual(4.01);
              expect(p[n.voix]).toBeGreaterThan(0);
            }
          }
        }
      }
    }
  });

  it('déterministe', () => {
    expect(notesStade(4, 38, COULEURS.prairie.mode, 3, 1)).toEqual(notesStade(4, 38, COULEURS.prairie.mode, 3, 1));
  });
});
