/** Textes des règles : biomes, caractère, météo (badge et messages), héritage. */
import { describe, expect, it } from 'vitest';
import { BIOMES, CARACTERES, GENES, METEO, METEO_WARN } from '../../src/content/content';
import { createGame } from '../../src/sim/sim';
import { TPS } from '../../src/sim/types';
import { GROUP_LEVEL, Router, levelOf } from '../../src/ui/messages';
import {
  apercuEssaimage, caractereActuel, heritageMessage, heritageVue, listeCourte, meteoBadge, meteoMessage, premierePhrase, regleLignes, reglesDuBiome,
} from '../../src/ui/regles';

const NO_DASH = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('règles de biome', () => {
  it('la prairie n’a que son orage, tous les biomes ont au moins une phrase', () => {
    expect(reglesDuBiome(createGame(1))).toEqual({ nom: 'Ciel d\'orage', lignes: ['Météo : Orage.'] });
    for (const b of BIOMES) {
      expect(b.regles?.nom).toBeTruthy();
      expect(regleLignes(b.regles).length).toBeGreaterThan(0);
    }
  });
  it('les chiffres sont lisibles', () => {
    const l = regleLignes(BIOMES.find((b) => b.id === 'marais')!.regles);
    expect(l).toContain('Humains à pied 20 % plus lents.');
    expect(l).toContain('Tes tentacules poussent 25 % moins vite.');
    expect(l).toContain('Mycéliums : 50 % de plus.');
    expect(l).toContain('Météo : Crue.');
  });
  it('aucun tiret long, ni NaN, dans toutes les règles', () => {
    for (const b of BIOMES) for (const t of regleLignes(b.regles)) { expect(t).not.toMatch(NO_DASH); expect(t).not.toMatch(/NaN|undefined/); }
  });
  it('les gènes qui changent une règle l’annoncent en une phrase', () => {
    const g = GENES.filter((x) => x.regle);
    expect(g.length).toBe(7);
    for (const x of g) { expect((x.regle ?? '').length).toBeLessThan(60); expect(x.regle).not.toMatch(NO_DASH); }
  });
});

describe('caractère et aperçu de la planète suivante', () => {
  it('pas de caractère sur la planète 1, un sur la 2', () => {
    expect(caractereActuel(createGame(1))).toBeNull();
    const s = createGame(5, { planet: 2 });
    const c = caractereActuel(s)!;
    expect(CARACTERES.some((x) => x.name === c.nom)).toBe(true);
  });
  it('l’aperçu donne planète, biome, règle, caractère et bastions', () => {
    const a = apercuEssaimage(createGame(1));
    expect(a.planete).toBe(2);
    expect(a.biome.nom).toBe('Marais');
    expect(a.biome.regle).toBe('Sol spongieux');
    expect(a.biome.lignes.length).toBeGreaterThan(0);
    expect(a.biome.desc).toBe("De l'eau partout, des forêts touffues entre les bras morts.");
    expect(a.caractere).not.toBeNull();
    expect(a.bastions).toBeGreaterThan(0);
  });
});

describe('première phrase', () => {
  it('coupe au premier point suivi d’un espace', () => {
    expect(premierePhrase('Une phrase. Une autre.')).toBe('Une phrase.');
    expect(premierePhrase('Sans point final')).toBe('Sans point final');
    expect(premierePhrase('Sol à 20 % de moins. Suite.')).toBe('Sol à 20 % de moins.');
  });
});

describe('météo', () => {
  const on = (kind: 'poussiere' | 'cendres' | 'crue', tick: number, until: number, next: number) => {
    const s = createGame(1);
    s.tick = tick;
    s.weather = { kind, until, next };
    return s;
  };
  it('pas de badge sans météo ni entre deux épisodes', () => {
    expect(meteoBadge(createGame(1))).toBeNull();
    expect(meteoBadge(on('crue', 5000, 4000, 5000 + METEO_WARN + 10))).toBeNull();
  });
  it('annonce dans les 20 secondes avant l’épisode', () => {
    const b = meteoBadge(on('poussiere', 1000, 0, 1000 + 12 * TPS))!;
    expect(b.etat).toBe('annonce');
    expect(b.text).toBe('Poussière dans 12 s');
    expect(b.title).toMatch(/Tempête de poussière annoncée/);
  });
  it('épisode en cours : temps restant', () => {
    const b = meteoBadge(on('cendres', 1000, 1000 + 38 * TPS, 9e9))!;
    expect(b.etat).toBe('actif');
    expect(b.text).toBe('Cendres 38 s');
  });
  it('messages courts, un par phase, sans tiret long', () => {
    for (const k of Object.keys(METEO) as (keyof typeof METEO)[]) {
      for (const p of ['annonce', 'debut', 'fin'] as const) {
        const m = meteoMessage(k, p);
        expect(m.length).toBeLessThanOrEqual(70);
        expect(m).not.toMatch(NO_DASH);
      }
    }
    expect(meteoMessage('crue', 'annonce')).toBe('Crue dans 20 s.');
    expect(meteoMessage('crue', 'fin')).toBe('Crue terminée.');
    expect(meteoMessage('orage', 'annonce')).toBe('Orage dans 20 s.');
    expect(meteoMessage('orage', 'debut')).toContain('foudre');
  });
  it('budget : les messages météo sont de niveau bas et n’encombrent pas le téléphone', () => {
    expect(GROUP_LEVEL.meteo).toBe('combat');
    expect(levelOf('meteo:annonce', 'info')).toBe('combat');
    const r = new Router();
    const ctx = { phone: true, banner: false, visible: 0, live: () => false, mode: 'essentiels' };
    expect(r.decide('combat', 'meteo:debut', 0, ctx)).toEqual({ to: 'journal' });
    // avec « Tous », ils passent par le budget des infos (une seule à la fois au téléphone)
    const all = { ...ctx, mode: 'tous' };
    expect(r.decide('combat', 'meteo:annonce', 10000, all)).toEqual({ to: 'toast', merge: false });
    expect(r.decide('combat', 'meteo:debut', 10100, { ...all, visible: 1 })).toEqual({ to: 'journal' });
  });
});

describe('héritage', () => {
  it('un seul message pour un lot', () => {
    expect(heritageMessage([])).toBeNull();
    expect(heritageMessage(['absorb_1'])?.court).toMatch(/^Héritage réveillé : /);
    const m = heritageMessage(['a', 'b', 'b', 'c'])!;
    expect(m.court).toBe('Héritage réveillé : 3 évolutions.');
    expect(m.long).not.toMatch(NO_DASH);
  });
  it('la vue : en attente et ce qui sera emporté', () => {
    const s = createGame(1);
    expect(heritageVue(s)).toEqual({ attente: [], emporte: [] });
    s.legacy = ['voie_ronces'];
    expect(heritageVue(s).attente.length).toBe(1);
  });
  it('liste courte', () => {
    expect(listeCourte(['A', 'B'])).toBe('A, B');
    expect(listeCourte(['A', 'B', 'C', 'D'])).toBe('A, B, C et 1 autre');
    expect(listeCourte(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C et 2 autres');
  });
});
