// Défi du jour : graine et modificateur stables, score, fin à 20 minutes, historique, séparation des sauvegardes.
import { describe, expect, it } from 'vitest';
import { createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules } from '../src/sim/scale';
import { BIOMES } from '../src/content/content';
import {
  DEFI_MODS, DEFI_TICKS, calculerScore, dateLocale, defiMult, graineDuJour, modDuJour, nombreEspaces, scoreDe, texteDePartage,
} from '../src/sim/defi';
import {
  DEFI_SAVE_KEY, SAVE_PRINCIPALE_KEY, cleDeSauvegarde, derniersJours, ecrireHistorique, enregistrerScore, jourAvant, lireHistorique,
} from '../src/ui/defiJour';
import type { Stock } from '../src/ui/defiJour';
import { TPS } from '../src/sim/types';

const defiDe = (date: string, modId?: string) => createGame(graineDuJour(date), { difficulty: 'normal', defi: { date, mod: modId ?? modDuJour(date).id } });

function fauxStock(): Stock & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
}

describe('graine et modificateur du jour', () => {
  it('sont stables pour une date et varient avec elle', () => {
    expect(graineDuJour('2026-12-06')).toBe(graineDuJour('2026-12-06'));
    expect(graineDuJour('2026-12-06')).toBeGreaterThan(0);
    expect(modDuJour('2026-12-06').id).toBe(modDuJour('2026-12-06').id);
    const graines = new Set<number>(), mods = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const date = '2026-11-' + (d < 10 ? '0' : '') + d;
      graines.add(graineDuJour(date)); mods.add(modDuJour(date).id);
    }
    expect(graines.size).toBe(28);
    expect(mods.size).toBeGreaterThanOrEqual(5); // tous les modificateurs reviennent au fil des jours
  });
  it('la date locale s’écrit AAAA-MM-JJ', () => {
    expect(dateLocale(new Date(2026, 11, 6, 23, 59))).toBe('2026-12-06');
    expect(dateLocale(new Date(2026, 0, 3))).toBe('2026-01-03');
  });
  it('la liste est lisible : noms, descriptions, sans tiret long ni émoji', () => {
    for (const m of DEFI_MODS) {
      expect(m.nom.length).toBeGreaterThan(3);
      expect(m.desc.length).toBeGreaterThan(10);
      expect(m.nom + m.desc).not.toMatch(/[\u2013\u2014]/);
    }
  });
  it('le même défi donne exactement le même monde et la même suite', () => {
    const a = defiDe('2026-12-06'), b = defiDe('2026-12-06');
    for (let i = 0; i < 600; i++) { tick(a); tick(b); }
    expect(serialize(a)).toBe(serialize(b));
  });
});

describe('effets du modificateur', () => {
  it('une partie normale n’a ni défi ni effet', () => {
    const s = createGame(5);
    expect(s.defi).toBeUndefined();
    expect('defi' in s).toBe(false);
    for (const k of ['calm', 'organHp', 'hatchCost', 'vision'] as const) expect(defiMult(s, k)).toBe(1);
  });
  it('les règles de biome du défi se posent par-dessus celles du biome', () => {
    const riche = defiDe('2026-12-06', 'riche');
    expect(biomeRules(riche).oreYield).toBe(2);
    expect(biomeRules(createGame(graineDuJour('2026-12-06'))).oreYield).toBeUndefined();
    expect(biomeRules(defiDe('2026-12-06', 'faune')).fauna).toBe(3);
    // la règle du biome (orage de la prairie) reste
    expect(biomeRules(riche).meteo).toBe(BIOMES[0].regles?.meteo);
  });
  it('humains pressés : premier répit plus court ; colonie fragile et essaims : multiplicateurs lus', () => {
    const normal = createGame(graineDuJour('2026-12-06'));
    const presses = defiDe('2026-12-06', 'presses');
    expect(presses.waves.timer).toBeLessThan(normal.waves.timer);
    expect(defiMult(defiDe('2026-12-06', 'fragile'), 'organHp')).toBeLessThan(1);
    expect(defiMult(defiDe('2026-12-06', 'essaims'), 'hatchCost')).toBeLessThan(1);
    expect(defiMult(defiDe('2026-12-06', 'nuit'), 'vision')).toBeLessThan(1);
  });
});

describe('score', () => {
  it('biomasse absorbée + humains x10 + sites x500 + (stade - 1) x1000', () => {
    const s = defiDe('2026-12-06');
    expect(calculerScore(s).total).toBe(0);
    s.stats.absorbed.biomasse = 1234.7;
    s.stats.humansKilled = 7;
    s.evo.stage = 3;
    s.sites = [
      { id: 1, kind: 'relique', x: 0, y: 0, progress: 0, done: true },
      { id: 2, kind: 'relique', x: 5, y: 0, progress: 0, done: false },
      { id: 3, kind: 'couvain', x: 9, y: 0, progress: 0, done: true },
    ];
    const sc = calculerScore(s);
    expect(sc).toEqual({ total: 1234 + 70 + 1000 + 2000, biomasse: 1234, humains: 70, sites: 1000, stade: 2000 });
  });
  it('se fige à 20 minutes de jeu, puis ne bouge plus', () => {
    const s = defiDe('2026-12-06');
    s.stats.humansKilled = 4;
    s.tick = DEFI_TICKS - 2;
    tick(s);
    expect(s.defi?.fin).toBeUndefined();
    tick(s);
    expect(s.defi?.fin?.tick).toBe(DEFI_TICKS);
    const figé = scoreDe(s).total;
    s.stats.humansKilled = 400;
    s.stats.absorbed.biomasse = 99999;
    for (let i = 0; i < 5; i++) tick(s);
    expect(scoreDe(s).total).toBe(figé);
    expect(calculerScore(s).total).toBeGreaterThan(figé);
    expect(DEFI_TICKS).toBe(20 * 60 * TPS);
  });
  it('le défi et son score survivent à une sauvegarde', () => {
    const s = defiDe('2026-12-06', 'nuit');
    s.tick = DEFI_TICKS - 1; tick(s);
    const t = deserialize(serialize(s));
    expect(t.defi).toEqual(s.defi);
    expect(t.defi?.fin?.total).toBe(s.defi?.fin?.total);
  });
  it('texte de partage, sans émoji ni tiret long', () => {
    const t = texteDePartage('2026-12-06', 'Terre riche', 48210);
    expect(t).toBe('Voracine, défi du 2026-12-06 (Terre riche) : 48 210 points');
    expect(t).not.toMatch(/[\u2013\u2014\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u);
    expect(nombreEspaces(7)).toBe('7');
    expect(nombreEspaces(1234567)).toBe('1 234 567');
  });
});

describe('historique local', () => {
  it('garde le meilleur score de chaque jour', () => {
    let r = enregistrerScore({}, '2026-12-06', 1000, 'riche');
    expect(r.record).toBe(true); expect(r.avant).toBeNull();
    r = enregistrerScore(r.hist, '2026-12-06', 800, 'riche');
    expect(r.record).toBe(false); expect(r.avant).toBe(1000);
    expect(r.hist['2026-12-06'].score).toBe(1000);
    r = enregistrerScore(r.hist, '2026-12-06', 1500, 'riche');
    expect(r.record).toBe(true); expect(r.hist['2026-12-06'].score).toBe(1500);
  });
  it('les 7 derniers jours : du plus récent au plus ancien, trous compris, à travers les mois et années', () => {
    expect(jourAvant('2026-01-02', 3)).toBe('2025-12-30');
    expect(jourAvant('2024-03-01', 1)).toBe('2024-02-29');
    let h = enregistrerScore({}, '2026-12-06', 500, 'a').hist;
    h = enregistrerScore(h, '2026-12-03', 900, 'b').hist;
    h = enregistrerScore(h, '2026-11-20', 4000, 'c').hist; // trop ancien
    const j = derniersJours(h, '2026-12-06');
    expect(j.map((x) => x.date)).toEqual(['2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01', '2026-11-30']);
    expect(j.map((x) => x.score)).toEqual([500, null, null, 900, null, null, null]);
  });
  it('s’écrit et se relit dans le stockage local, et résiste à un contenu abîmé', () => {
    const st = fauxStock();
    ecrireHistorique(enregistrerScore({}, '2026-12-06', 321, 'riche').hist, st);
    expect(lireHistorique(st)['2026-12-06']).toEqual({ score: 321, mod: 'riche' });
    st.setItem('voracine.defi.historique.v1', '{pas du json');
    expect(lireHistorique(st)).toEqual({});
    st.setItem('voracine.defi.historique.v1', JSON.stringify({ '2026-12-06': { score: -4 }, 'x': { score: 3 }, '2026-12-05': { score: 12.4, mod: 'nuit' } }));
    expect(lireHistorique(st)).toEqual({ '2026-12-05': { score: 12, mod: 'nuit' } });
    expect(lireHistorique(null)).toEqual({});
  });
  it('ne garde pas plus de 60 dates', () => {
    const st = fauxStock();
    let h = {};
    for (let i = 0; i < 80; i++) h = enregistrerScore(h, jourAvant('2026-12-06', i), i, 'x').hist;
    ecrireHistorique(h, st);
    expect(Object.keys(lireHistorique(st)).length).toBe(60);
    expect(lireHistorique(st)['2026-12-06']).toBeDefined();
  });
});

describe('séparation des sauvegardes', () => {
  it('un défi s’écrit sous sa propre clé, la partie principale sous la sienne', () => {
    expect(cleDeSauvegarde(createGame(1))).toBe(SAVE_PRINCIPALE_KEY);
    expect(cleDeSauvegarde(defiDe('2026-12-06'))).toBe(DEFI_SAVE_KEY);
    expect(DEFI_SAVE_KEY).not.toBe(SAVE_PRINCIPALE_KEY);
    expect(DEFI_SAVE_KEY.startsWith(SAVE_PRINCIPALE_KEY)).toBe(false);
  });
  it('écrire un défi ne touche pas la partie principale, et chacune se relit à l’identique', () => {
    const st = fauxStock();
    const principale = createGame(77);
    for (let i = 0; i < 300; i++) tick(principale);
    st.setItem(cleDeSauvegarde(principale), serialize(principale));
    const avant = st.getItem(SAVE_PRINCIPALE_KEY);
    const defi = defiDe('2026-12-06');
    for (let i = 0; i < 100; i++) tick(defi);
    st.setItem(cleDeSauvegarde(defi), serialize(defi));
    expect(st.getItem(SAVE_PRINCIPALE_KEY)).toBe(avant);
    const p2 = deserialize(st.getItem(SAVE_PRINCIPALE_KEY) as string);
    const d2 = deserialize(st.getItem(DEFI_SAVE_KEY) as string);
    expect(p2.defi).toBeUndefined();
    expect(p2.seed).toBe(77);
    expect(d2.defi?.date).toBe('2026-12-06');
    expect(d2.seed).toBe(graineDuJour('2026-12-06'));
  });
});
