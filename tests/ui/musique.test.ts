/** Musique générative : partie pure (partition d'une mesure), sans WebAudio. */
import { describe, expect, it } from 'vitest';
import { BIOMES_MUSIQUE, COULEURS, RACINE, MODE, couleurDe, etatInitial, makeRng, nextBar, niveauTension } from '../../src/ui/musique';
import type { Etat, Note } from '../../src/ui/musique';

const NO_DASH = new RegExp(String.fromCharCode(8212));

function suite(graine: number, tension: number, n: number, biome?: string): { notes: Note[]; etat: Etat }[] {
  const rng = makeRng(graine);
  let etat = etatInitial();
  const out: { notes: Note[]; etat: Etat }[] = [];
  for (let i = 0; i < n; i++) {
    const r = nextBar(etat, tension, rng, biome);
    etat = r.etat;
    out.push(r);
  }
  return out;
}

describe('musique générative', () => {
  it('est déterministe pour une graine donnée', () => {
    expect(suite(42, 0.35, 60)).toEqual(suite(42, 0.35, 60));
    expect(JSON.stringify(suite(42, 0.35, 60))).not.toBe(JSON.stringify(suite(43, 0.35, 60)));
  });

  it('ne joue que des notes du mode (ré dorien)', () => {
    for (const t of [0, 0.35, 1]) {
      for (const { notes } of suite(7, t, 200)) {
        for (const n of notes) expect(MODE).toContain((((n.midi - RACINE) % 12) + 12) % 12);
      }
    }
  });

  it('aucune note ne déborde de sa durée prévue', () => {
    for (const t of [0, 0.35, 1]) {
      for (const { notes } of suite(9, t, 200)) {
        for (const n of notes) {
          expect(n.t).toBeGreaterThanOrEqual(0);
          expect(n.t).toBeLessThan(4);
          expect(n.dur).toBeGreaterThan(0);
          // la nappe tient 2 mesures, toutes les autres voix restent dans la mesure
          expect(n.t + n.dur).toBeLessThanOrEqual(n.voix === 'nappe' ? 8 : 4 + 1e-9);
        }
      }
    }
  });

  it('plus de notes par mesure sous tension 1 qu à tension 0', () => {
    const total = (t: number): number => suite(5, t, 200).reduce((a, r) => a + r.notes.length, 0);
    expect(total(1)).toBeGreaterThan(total(0) * 1.5);
    expect(suite(5, 1, 20).some((r) => r.notes.some((n) => n.voix === 'perc'))).toBe(true);
    expect(suite(5, 0, 50).some((r) => r.notes.some((n) => n.voix === 'perc'))).toBe(false);
  });

  it('500 mesures enchaînées : ni NaN ni hauteur hors de [28, 96]', () => {
    const rng = makeRng(123);
    let etat = etatInitial();
    for (let i = 0; i < 500; i++) {
      const r = nextBar(etat, (i % 7) / 6, rng);
      etat = r.etat;
      for (const n of r.notes) {
        for (const v of [n.t, n.dur, n.midi, n.vel]) expect(Number.isFinite(v)).toBe(true);
        expect(n.midi).toBeGreaterThanOrEqual(28);
        expect(n.midi).toBeLessThanOrEqual(96);
        expect(n.vel).toBeGreaterThan(0);
        expect(n.vel).toBeLessThanOrEqual(1);
      }
    }
  });

  it('au moins 25 % des mesures de mélodie sont vides à tension 0', () => {
    const s = suite(11, 0, 500);
    const vides = s.filter((r) => !r.notes.some((n) => n.voix === 'melodie')).length;
    expect(vides / s.length).toBeGreaterThanOrEqual(0.25);
  });

  it('la nappe change d accord toutes les 2 mesures, avec 2 ou 3 notes', () => {
    const s = suite(3, 0, 40);
    s.forEach((r, i) => {
      const pad = r.notes.filter((n) => n.voix === 'nappe');
      if (i % 2 === 0) expect(pad.length === 2 || pad.length === 3).toBe(true);
      else expect(pad.length).toBe(0);
    });
  });

  it('niveaux de tension et absence de tiret long', () => {
    expect(niveauTension(0)).toBe(0);
    expect(niveauTension(0.35)).toBe(1);
    expect(niveauTension(1)).toBe(2);
    expect(NO_DASH.test(JSON.stringify(suite(1, 1, 5)))).toBe(false);
  });

  it('sans biome, le comportement reste celui de la prairie (ré dorien)', () => {
    expect(suite(42, 0.35, 60)).toEqual(suite(42, 0.35, 60, 'prairie'));
    expect(suite(42, 0.35, 60)).toEqual(suite(42, 0.35, 60, 'inconnu'));
    expect(COULEURS.prairie.racine).toBe(RACINE);
    expect(COULEURS.prairie.mode).toEqual(MODE);
  });

  it('dix biomes aux couleurs distinctes', () => {
    expect(BIOMES_MUSIQUE).toHaveLength(10);
    const sig = new Set(BIOMES_MUSIQUE.map((b) => JSON.stringify([COULEURS[b].racine, COULEURS[b].mode])));
    expect(sig.size).toBe(10);
    const tempos = new Set(BIOMES_MUSIQUE.map((b) => COULEURS[b].tempo));
    expect(tempos.size).toBeGreaterThanOrEqual(5);
    for (const b of BIOMES_MUSIQUE) {
      const c = couleurDe(b);
      expect(c.tempo).toBeGreaterThan(0.85);
      expect(c.tempo).toBeLessThan(1.15);
      expect(c.mode).toHaveLength(7);
      expect(c.penta).toHaveLength(5);
      for (const p of c.penta) expect(c.mode).toContain(p);
      expect([...c.penta].sort((a, b) => a - b)).toEqual(c.penta);
    }
  });

  it('chaque biome reste dans son mode, dans les bornes et sans tiret long', () => {
    for (const b of BIOMES_MUSIQUE) {
      const c = COULEURS[b];
      for (const t of [0, 0.35, 1]) {
        const s = suite(21, t, 200, b);
        for (const { notes } of s) {
          for (const n of notes) {
            expect(c.mode).toContain((((n.midi - c.racine) % 12) + 12) % 12);
            for (const v of [n.t, n.dur, n.midi, n.vel]) expect(Number.isFinite(v)).toBe(true);
            expect(n.midi).toBeGreaterThanOrEqual(28);
            expect(n.midi).toBeLessThanOrEqual(96);
            expect(n.t + n.dur).toBeLessThanOrEqual(n.voix === 'nappe' ? 8 : 4 + 1e-9);
          }
        }
        expect(NO_DASH.test(JSON.stringify(s))).toBe(false);
      }
    }
  });

  it('chaque biome est déterministe et sonne différemment des autres', () => {
    const empreintes = new Set<string>();
    for (const b of BIOMES_MUSIQUE) {
      expect(suite(8, 0.35, 40, b)).toEqual(suite(8, 0.35, 40, b));
      empreintes.add(JSON.stringify(suite(8, 0.35, 40, b)));
    }
    expect(empreintes.size).toBe(10);
  });

  it('la jungle a plus de mélodie que le marais à tension 0', () => {
    const mel = (b: string): number => suite(11, 0, 500, b).filter((r) => r.notes.some((n) => n.voix === 'melodie')).length;
    expect(mel('jungle')).toBeGreaterThan(mel('marais'));
  });
});
