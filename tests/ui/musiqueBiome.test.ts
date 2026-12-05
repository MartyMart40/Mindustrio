/** Musique par biome, thème de boss et assourdissement d'orage : logique pure. */
import { describe, expect, it } from 'vitest';
import { BIOMES_MUSIQUE, COULEURS, GAIN_BASSE, GAIN_BUS, GAIN_MELODIE, GAIN_NAPPE, GAIN_PERC, GAIN_STADE, semis } from '../../src/ui/musique';
import { GAIN_COUCHE } from '../../src/ui/musiqueAssaut';
import { PIC_ASSAUT, echelleSfx } from '../../src/ui/mixage';
import {
  COUPURE_LIBRE, COUPURE_ORAGE, DESCENTE_BOSS_S, DUREE_VICTOIRE_S, GAIN_BOSS, MONTEE_BOSS_S, PROFILS_RYTHME,
  accordVictoire, assautPermis, avanceBoss, coupureOrage, cuivresBoss, etatBossInitial, facteurAssaut, forceOrage,
  marcheBoss, motifBiome, niveauBoss, profilRythme,
} from '../../src/ui/musiqueBiome';
import type { EtatBoss } from '../../src/ui/musiqueBiome';

const TIRET = new RegExp('[' + String.fromCharCode(8212, 8211) + ']');

describe('profil rythmique par biome', () => {
  it('chaque biome musical a son profil, et ils diffèrent', () => {
    for (const b of BIOMES_MUSIQUE) expect(PROFILS_RYTHME[b]).toBeDefined();
    const signatures = BIOMES_MUSIQUE.map((b) => JSON.stringify(PROFILS_RYTHME[b]));
    expect(new Set(signatures).size).toBe(BIOMES_MUSIQUE.length);
  });
  it('chaque biome a aussi une gamme et un timbre propres', () => {
    const modes = new Set(BIOMES_MUSIQUE.map((b) => COULEURS[b].mode.join(',')));
    expect(modes.size).toBe(BIOMES_MUSIQUE.length);
    expect(COULEURS.marais.racine).toBeLessThan(COULEURS.prairie.racine);
    expect(COULEURS.marais.tempo).toBeLessThan(COULEURS.prairie.tempo);
  });
  it('un biome inconnu retombe sur la prairie', () => {
    expect(profilRythme('lune')).toBe(PROFILS_RYTHME.prairie);
    expect(profilRythme(undefined)).toBe(PROFILS_RYTHME.prairie);
  });
  it('le motif reste léger, dans la mesure, et la jungle est plus dense que la prairie', () => {
    for (const b of BIOMES_MUSIQUE) {
      for (let m = 0; m < 4; m++) {
        for (const c of motifBiome(b, m, 0)) {
          expect(c.t).toBeGreaterThanOrEqual(0);
          expect(c.t + c.dur).toBeLessThanOrEqual(4 + 1e-9);
          expect(c.vel).toBeGreaterThan(0);
          expect(c.vel).toBeLessThanOrEqual(0.5);
        }
      }
    }
    const n = (b: string): number => [0, 1, 2, 3].reduce((a, m) => a + motifBiome(b, m, 0).length, 0);
    expect(n('jungle')).toBeGreaterThan(n('prairie') * 2);
    expect(PROFILS_RYTHME.massif.q).toBeGreaterThan(PROFILS_RYTHME.prairie.q * 5);
    expect(PROFILS_RYTHME.marais.freq).toBeLessThan(PROFILS_RYTHME.jungle.freq);
  });
  it('pas de motif sous forte tension ni pendant un boss, et mesure invalide sans erreur', () => {
    expect(motifBiome('jungle', 0, 2)).toEqual([]);
    expect(motifBiome('jungle', 0, 0, true)).toEqual([]);
    expect(motifBiome('jungle', 0, 1).length).toBeGreaterThan(0);
    expect(() => motifBiome('jungle', Number.NaN, 0)).not.toThrow();
    expect(() => motifBiome('jungle', -5, 0)).not.toThrow();
  });
});

function joue(e: EtatBoss, present: boolean, chute: boolean, secondes: number, pas = 0.2): EtatBoss {
  let c = e;
  let first = chute;
  for (let t = 0; t < secondes - 1e-9; t += pas) { c = avanceBoss(c, present, first, pas); first = false; }
  return c;
}

describe('thème de boss', () => {
  it('monte en fondu, tient, puis redescend sans saut', () => {
    let e = etatBossInitial();
    expect(e.phase).toBe('absent');
    let prec = e.niveau;
    for (let t = 0; t < 12; t += 0.2) {
      e = avanceBoss(e, true, false, 0.2);
      expect(e.niveau - prec).toBeLessThanOrEqual(0.2 / MONTEE_BOSS_S + 1e-9);
      expect(e.niveau).toBeGreaterThanOrEqual(prec);
      prec = e.niveau;
    }
    expect(e.phase).toBe('actif');
    expect(e.niveau).toBe(1);
    // le boss disparaît sans chute : retour en fondu
    for (let t = 0; t < 12; t += 0.2) {
      e = avanceBoss(e, false, false, 0.2);
      expect(prec - e.niveau).toBeLessThanOrEqual(0.2 / DESCENTE_BOSS_S + 1e-9);
      prec = e.niveau;
    }
    expect(e.phase).toBe('absent');
    expect(e.niveau).toBe(0);
  });
  it('à la chute : accord de victoire puis fondu puis retour au normal', () => {
    let e = joue(etatBossInitial(), true, false, 5);
    expect(e.phase).toBe('actif');
    e = avanceBoss(e, false, true, 0.2);
    expect(e.phase).toBe('victoire');
    expect(e.niveau).toBe(1);
    e = joue(e, false, false, DUREE_VICTOIRE_S - 0.4);
    expect(e.phase).toBe('victoire');
    e = joue(e, false, false, 0.8);
    expect(e.phase).toBe('fondu');
    e = joue(e, false, false, DESCENTE_BOSS_S + 0.4);
    expect(e.phase).toBe('absent');
  });
  it('une chute avant même le premier démarrage joue quand même la victoire', () => {
    expect(avanceBoss(etatBossInitial(), false, true, 0.2).phase).toBe('victoire');
  });
  it('un boss qui revient pendant le fondu reprend le thème', () => {
    let e = joue(etatBossInitial(), true, false, 4);
    e = joue(e, false, false, 1);
    expect(e.phase).toBe('fondu');
    e = avanceBoss(e, true, false, 0.2);
    expect(e.phase).toBe('actif');
  });
  it('un grand dt, NaN ou négatif ne casse rien', () => {
    for (const dt of [Number.NaN, -3, 1e9, Infinity]) {
      const e = avanceBoss(joue(etatBossInitial(), true, false, 1), true, false, dt);
      expect(e.niveau).toBeGreaterThanOrEqual(0);
      expect(e.niveau).toBeLessThanOrEqual(1);
    }
  });
  it('la couche d\'assaut cède la place : permise seulement hors boss, et la somme ne dépasse pas la plus forte couche', () => {
    expect(assautPermis('absent')).toBe(true);
    expect(assautPermis('fondu')).toBe(true);
    expect(assautPermis('actif')).toBe(false);
    expect(assautPermis('victoire')).toBe(false);
    const forte = Math.max(GAIN_COUCHE, GAIN_BOSS);
    for (let n = 0; n <= 1; n += 0.05) {
      expect(GAIN_COUCHE * facteurAssaut(n) + niveauBoss(n)).toBeLessThanOrEqual(forte + 1e-9);
    }
  });
  it('niveauBoss : nul si éteint ou volume nul, plafonné sinon', () => {
    expect(niveauBoss(0)).toBe(0);
    expect(niveauBoss(1, 0)).toBe(0);
    expect(niveauBoss(1)).toBe(GAIN_BOSS);
    expect(niveauBoss(5)).toBe(GAIN_BOSS);
    expect(niveauBoss(Number.NaN)).toBe(0);
  });
  it('partition martiale : grave, dans la mesure, caisses sur les temps', () => {
    for (let m = 0; m < 4; m++) {
      for (const n of cuivresBoss(40, m)) {
        expect(n.t + n.dur).toBeLessThanOrEqual(4 + 1e-9);
        expect(n.midi).toBeLessThanOrEqual(40 + 7);
      }
      const marche = marcheBoss(m);
      expect(marche.filter((c) => c.voix === 'grosse').map((c) => c.t)).toEqual([0, 2]);
      for (const c of marche) expect(c.t + c.dur).toBeLessThanOrEqual(4 + 1e-9);
    }
  });
  it('accord de victoire majeur (tierce majeure, quinte juste)', () => {
    const [a, b, c] = accordVictoire(36);
    expect(b - a).toBe(4);
    expect(c - a).toBe(7);
  });
});

describe('orage : assourdissement', () => {
  it('seul l\'orage assourdit', () => {
    expect(forceOrage('orage', 1)).toBe(1);
    expect(forceOrage('orage', 0.4)).toBe(0.4);
    expect(forceOrage('crue', 1)).toBe(0);
    expect(forceOrage(undefined, 1)).toBe(0);
    expect(forceOrage('orage', Number.NaN)).toBe(0);
    expect(forceOrage('orage', 7)).toBe(1);
  });
  it('la coupure descend de façon continue, sans jamais étouffer la musique', () => {
    expect(coupureOrage(0)).toBe(COUPURE_LIBRE);
    expect(coupureOrage(1)).toBeCloseTo(COUPURE_ORAGE, 6);
    expect(COUPURE_ORAGE).toBeGreaterThanOrEqual(1500);
    let prec = coupureOrage(0);
    for (let f = 0.05; f <= 1.0001; f += 0.05) {
      const c = coupureOrage(f);
      expect(c).toBeLessThan(prec);
      expect(prec / c).toBeLessThan(1.4);
      prec = c;
    }
    expect(coupureOrage(Number.NaN)).toBe(COUPURE_LIBRE);
  });
});

describe('niveau de la musique face aux alertes', () => {
  it('la musique, toutes voix et couches au maximum, reste sous la crête de l\'alerte d\'assaut', () => {
    const voix = GAIN_BASSE + GAIN_NAPPE * 3 + GAIN_MELODIE * 2.2 * 1.5 + GAIN_PERC;
    const stade = Object.values(GAIN_STADE).reduce((a, b) => a + b, 0);
    const couches = Math.max(GAIN_COUCHE, GAIN_BOSS);
    const pic = GAIN_BUS * (voix + stade + couches);
    expect(pic).toBeLessThan(PIC_ASSAUT * echelleSfx('alerte'));
    expect(pic).toBeLessThan(PIC_ASSAUT * echelleSfx('boss'));
  });
  it('la couche de boss ne dépasse pas la couche d\'assaut de plus de 3 dB', () => {
    expect(20 * Math.log10(GAIN_BOSS / GAIN_COUCHE)).toBeLessThanOrEqual(3);
  });
  it('le bus reste celui réglé à la main', () => {
    expect(GAIN_BUS).toBe(0.1);
  });
  it('les gammes restent cohérentes avec semis', () => {
    expect(semis(0, COULEURS.marais.mode)).toBe(0);
  });
});

describe('typographie', () => {
  it('aucun tiret cadratin ni demi-cadratin dans les noms de profils', () => {
    for (const k of Object.keys(PROFILS_RYTHME)) expect(TIRET.test(k)).toBe(false);
  });
});
