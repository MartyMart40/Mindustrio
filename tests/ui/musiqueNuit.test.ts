/** Variation nocturne de la musique : partie pure (gammes, plages de fréquences, transitions monotones). */
import { describe, expect, it } from 'vitest';
import { COULEURS, MODE, BIOMES_MUSIQUE, etatInitial, makeRng, nextBar, TEMPO } from '../../src/ui/musique';
import { notesDeLaMesure, etatMeteoresInitial, type EntreeCouches } from '../../src/ui/musiqueMegas';
import {
  BOURDON_DESCENTE_S, BOURDON_MONTEE_S, COUPURE_JOUR, COUPURE_NUIT, GAMME_NOCTULE, MIDI_MAX_NOCTULE, MIDI_MIN_NOCTULE, NUIT_DESCENTE_S, NUIT_MONTEE_S,
  avanceNuit, coupureNuit, etatNuitInitial, midiBourdon, modeNocturne, modeSombre, niveauBourdon, niveauNoctule, notesNoctule, periodeNoctule, tempoNuit,
} from '../../src/ui/musiqueNuit';

const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
const RACINES = [...new Set(BIOMES_MUSIQUE.map((b) => COULEURS[b].racine))];

function partition(b: string, nuit?: number): ReturnType<typeof nextBar>[] {
  const r = makeRng(5);
  let e = etatInitial();
  return Array.from({ length: 40 }, () => { const x = nuit === undefined ? nextBar(e, 0.3, r, b) : nextBar(e, 0.3, r, b, nuit); e = x.etat; return x; });
}

describe('nuit : gamme et tonalité', () => {
  it('abaisse tierce, sixte et septième majeures sans toucher au reste', () => {
    expect(modeSombre([0, 2, 4, 5, 7, 9, 11])).toEqual([0, 2, 3, 5, 7, 8, 10]);
    for (const b of BIOMES_MUSIQUE) {
      const m = COULEURS[b].mode, s = modeSombre(m);
      expect(s).toHaveLength(7);
      m.forEach((x, i) => { expect(s[i]).toBeLessThanOrEqual(x); expect(x - s[i]).toBeLessThanOrEqual(1); });
      expect(s[2]).not.toBe(4);
      expect(s[5]).not.toBe(9);
      expect(s[6]).not.toBe(11);
    }
  });
  it('garde le mode le jour et le prend sombre une fois la nuit installée', () => {
    expect(modeNocturne(MODE, 0)).toBe(MODE);
    expect(modeNocturne([0, 2, 4, 5, 7, 9, 11], 0.49)).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(modeNocturne([0, 2, 4, 5, 7, 9, 11], 0.5)).toEqual([0, 2, 3, 5, 7, 8, 10]);
    expect(modeNocturne(MODE, Number.NaN)).toBe(MODE);
  });
  it('nextBar : inchangé de jour, et de nuit nappe et basse restent dans le mode sombre', () => {
    for (const b of BIOMES_MUSIQUE) {
      expect(partition(b, 0)).toEqual(partition(b));
      const col = COULEURS[b], sombre = modeSombre(col.mode);
      for (const x of partition(b, 1)) {
        for (const n of x.notes) if (n.voix === 'nappe' || n.voix === 'basse') expect(sombre).toContain((((n.midi - col.racine) % 12) + 12) % 12);
      }
    }
  });
});

describe('nuit : transitions lentes et monotones', () => {
  const entree = (nuit: boolean, eclipse = false) => ({ nuit, noctules: 3, eclipse });
  it('monte de 0 à 1 en NUIT_MONTEE_S secondes, par petits pas, sans jamais reculer', () => {
    let e = etatNuitInitial(), prec = 0, t = 0;
    while (e.nuit < 1 && t < 100) {
      e = avanceNuit(e, entree(true), 0.2); t += 0.2;
      expect(e.nuit).toBeGreaterThanOrEqual(prec);
      expect(e.nuit - prec).toBeLessThanOrEqual(0.2 / NUIT_MONTEE_S + 1e-9);
      prec = e.nuit;
    }
    expect(t).toBeGreaterThanOrEqual(NUIT_MONTEE_S - 0.3);
    expect(t).toBeLessThanOrEqual(NUIT_MONTEE_S + 0.3);
    expect(NUIT_MONTEE_S).toBeGreaterThanOrEqual(5);
    expect(NUIT_DESCENTE_S).toBeGreaterThanOrEqual(5);
    expect(BOURDON_MONTEE_S).toBeGreaterThanOrEqual(4);
    expect(BOURDON_DESCENTE_S).toBeGreaterThanOrEqual(4);
  });
  it('redescend le jour, en sens inverse, sans rebond', () => {
    let e = { nuit: 1, eclipse: 1 }, prec = 1;
    for (let i = 0; i < 200; i++) { e = avanceNuit(e, entree(false), 0.2); expect(e.nuit).toBeLessThanOrEqual(prec); prec = e.nuit; }
    expect(e.nuit).toBe(0);
    expect(e.eclipse).toBe(0);
  });
  it('une éclipse force la nuit et le bourdon monte', () => {
    let e = etatNuitInitial();
    for (let i = 0; i < 100; i++) e = avanceNuit(e, entree(false, true), 0.2);
    expect(e).toEqual({ nuit: 1, eclipse: 1 });
  });
  it('résiste aux pas aberrants (NaN, négatifs)', () => {
    for (const dt of [Number.NaN, -3, Infinity]) {
      const e = avanceNuit({ nuit: 0.3, eclipse: 0.2 }, entree(true), dt);
      expect(Number.isFinite(e.nuit) && Number.isFinite(e.eclipse)).toBe(true);
      expect(e.nuit).toBeGreaterThanOrEqual(0.3);
      expect(e.nuit).toBeLessThanOrEqual(1);
    }
  });
  it('coupure, tempo et niveaux sont monotones entre 0 et 1', () => {
    let c = Infinity, tp = Infinity, nn = -1, nb = -1;
    expect(coupureNuit(0)).toBeCloseTo(COUPURE_JOUR);
    expect(coupureNuit(1)).toBeCloseTo(COUPURE_NUIT);
    expect(tempoNuit(0)).toBe(1);
    for (let i = 0; i <= 100; i++) {
      const x = i / 100;
      expect(coupureNuit(x)).toBeLessThanOrEqual(c); c = coupureNuit(x);
      expect(tempoNuit(x)).toBeLessThanOrEqual(tp); tp = tempoNuit(x);
      expect(niveauNoctule(x, 5)).toBeGreaterThanOrEqual(nn); nn = niveauNoctule(x, 5);
      expect(niveauBourdon(x)).toBeGreaterThanOrEqual(nb); nb = niveauBourdon(x);
    }
    expect(tempoNuit(1)).toBeGreaterThan(0.9);
    expect(tempoNuit(1)).toBeLessThan(1);
    expect(coupureNuit(1)).toBeLessThan(4000);
    expect(niveauNoctule(1, 0)).toBe(0);
    expect(niveauNoctule(0.2, 9)).toBe(0);
    expect(niveauNoctule(1, 9)).toBeGreaterThan(niveauNoctule(1, 1));
  });
  it('le temps ne s\'allonge que de quelques millièmes de seconde par seconde de glissement', () => {
    const parSeconde = (60 / (TEMPO * tempoNuit(1)) - 60 / TEMPO) / NUIT_MONTEE_S;
    expect(parSeconde).toBeLessThan(0.01);
  });
});

describe('nuit : motifs des noctules', () => {
  it('est déterministe et vide sans noctule', () => {
    for (let m = 0; m < 40; m++) {
      expect(notesNoctule(38, m, 5)).toEqual(notesNoctule(38, m, 5));
      expect(notesNoctule(38, m, 0)).toEqual([]);
      expect(notesNoctule(38, m, Number.NaN)).toEqual([]);
    }
  });
  it('reste aigu, sous 4 kHz, dans la gamme pentatonique mineure de la racine, sur toutes les racines', () => {
    for (const racine of RACINES) {
      let total = 0;
      for (let m = 0; m < 400; m++) for (const n of [1, 3, 5, 12]) {
        for (const x of notesNoctule(racine, m, n)) {
          total++;
          expect(x.midi).toBeGreaterThanOrEqual(MIDI_MIN_NOCTULE);
          expect(x.midi).toBeLessThanOrEqual(MIDI_MAX_NOCTULE);
          expect(hz(x.midi)).toBeLessThan(4000);
          expect(hz(x.midi)).toBeGreaterThan(500);
          const pc = (((x.midi - racine) % 12) + 12) % 12;
          // la pointe occasionnelle monte d'une quarte : on accepte les deux
          expect([...GAMME_NOCTULE, ...GAMME_NOCTULE.map((d) => (d + 5) % 12)]).toContain(pc);
          expect(x.t).toBeGreaterThanOrEqual(0);
          expect(x.t + x.dur).toBeLessThanOrEqual(4 + 1.5);
          expect(x.vel).toBeGreaterThan(0);
          expect(x.vel).toBeLessThanOrEqual(0.5);
          expect(x.voix).toBe('noctule');
        }
      }
      expect(total).toBeGreaterThan(50);
    }
  });
  it('reste épars : plus rare avec peu de noctules', () => {
    const densite = (n: number): number => { let k = 0; for (let m = 0; m < 600; m++) if (notesNoctule(38, m, n).length > 0) k++; return k / 600; };
    expect(densite(1)).toBeLessThan(0.3);
    expect(densite(12)).toBeLessThanOrEqual(0.55);
    expect(densite(12)).toBeGreaterThan(densite(1));
    expect(periodeNoctule(1)).toBeGreaterThan(periodeNoctule(12));
  });
  it('s\'insère dans la partition des couches seulement la nuit et avec des noctules', () => {
    const base = (o: Partial<EntreeCouches>): EntreeCouches => ({ megas: [], meteores: etatMeteoresInitial(), style: 'classique', biome: 'prairie', nuit: 0, couvert: 0, mesure: 0, ...o });
    const nb = (o: Partial<EntreeCouches>): number => { let k = 0; for (let m = 0; m < 80; m++) k += notesDeLaMesure(base({ ...o, mesure: m }), 38).filter((n) => n.voix === 'noctule').length; return k; };
    expect(nb({})).toBe(0);
    expect(nb({ noctules: 5, nuitLisse: 0.2 })).toBe(0);
    expect(nb({ noctules: 0, nuitLisse: 1 })).toBe(0);
    expect(nb({ noctules: 5, nuitLisse: 1 })).toBeGreaterThan(5);
  });
});

describe('nuit : bourdon d\'éclipse', () => {
  it('reste grave et audible (entre 44 et 110 Hz), sur toutes les racines', () => {
    for (const r of [...RACINES, 20, 60, 90, Number.NaN]) {
      const m = midiBourdon(r);
      expect(hz(m)).toBeGreaterThan(40);
      expect(hz(m + 7)).toBeLessThan(180);
    }
  });
});
