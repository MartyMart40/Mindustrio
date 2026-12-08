// Robustesse des sauvegardes et du stockage local : JSON corrompu, ancien format, types inattendus,
// stockage qui lève, valeurs hors bornes. Le jeu ne plante jamais et retombe sur un état jouable.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import type { GameState } from '../src/sim/types';
import { Bulles } from '../src/ui/bulles';
import { Registre } from '../src/ui/bestiaire';
import { lireHistorique, ecrireHistorique } from '../src/ui/defiJour';
import { lireRecords, ecrireRecords } from '../src/ui/galaxie';
import { lireMemoire, ecrireMemoire } from '../src/ui/hautsFaits';
import { lireJournal, ecrireJournal, lirePhoto, ecrirePhoto } from '../src/ui/recapPlanete';
import { lireRecents } from '../src/ui/rapide';

/** Une partie avancée, sur la planète 3 (éclipse, fusées, noctules possibles), au stade 4. */
function avancee(): GameState {
  const s = createGame(77, { difficulty: 'normal', planet: 3, bac: { stade: 4 } });
  s.stock.biomasse = 1e5;
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    applyCommand(s, { type: 'pousser', from: { x: s.brain.x, y: s.brain.y }, to: { x: s.brain.x + Math.round(Math.cos(ang) * 12), y: s.brain.y + Math.round(Math.sin(ang) * 12) } });
  }
  for (let i = 0; i < 900; i++) tick(s);
  return s;
}
const texte = serialize(avancee());

function finiPartout(o: unknown, chemin: string, vus = new Set<unknown>()): string | null {
  if (typeof o === 'number') return Number.isFinite(o) ? null : chemin;
  if (o === null || typeof o !== 'object' || vus.has(o)) return null;
  vus.add(o);
  const it: Iterable<[unknown, unknown]> = o instanceof Map ? o.entries() : o instanceof Set ? [...o].map((v, i) => [i, v] as [unknown, unknown]) : Object.entries(o);
  for (const [k, v] of it) { const r = finiPartout(v, chemin + '.' + String(k), vus); if (r) return r; }
  return null;
}

/** Charge, joue un peu : doit soit refuser proprement, soit tourner sans exception. */
function joue(brut: string, tics = 200): GameState | null {
  let t: GameState;
  try { t = deserialize(brut); } catch (e) { expect((e as Error).message.length).toBeGreaterThan(0); return null; }
  for (let i = 0; i < tics; i++) tick(t);
  serialize(t);
  return t;
}

describe('sauvegarde : texte corrompu ou inattendu', () => {
  it('JSON corrompu ou de mauvais type : refus propre (exception), jamais autre chose', () => {
    for (const brut of ['', '   ', '{', '{"version":2', 'null', 'true', '42', '"x"', '[]', '[1,2]', '{}', '{"version":2}', '{"version":"2","seed":1}',
      '{"version":2,"seed":null}', '{"version":2,"seed":"abc"}', '{"version":99,"seed":1}', texte.slice(0, texte.length >> 1), 'ceci n’est pas du json']) {
      expect(() => deserialize(brut)).toThrow();
    }
  });

  it('un cerveau absent, tronqué ou sans position est refusé', () => {
    for (const v of [null, 'x', 5, [], {}, { hp: 10 }, { hp: 10, x: null, y: 0, maxHp: 10 }, { hp: 10, x: 0, y: 0, maxHp: 0 }]) {
      const r = JSON.parse(texte); r.brain = v;
      expect(() => deserialize(JSON.stringify(r))).toThrow();
    }
  });

  it('les tables d’entités abîmées perdent seulement les entrées abîmées, la partie tourne', () => {
    const r = JSON.parse(texte);
    const pourri = [null, 'x', -1e9, [], {}, { type: 'inconnu', x: 1, y: 1, hp: 1, maxHp: 1 }];
    for (const k of ['animals', 'creatures', 'humans', 'organs', 'outposts']) {
      const base = r[k]?.v ?? [];
      r[k] = { __t: 'Map', v: [...base, ...pourri.map((p, i) => [900000 + i, p])] };
    }
    r.sites = [...(r.sites ?? []), null, 'x', 5, { kind: 'relique' }];
    const t = joue(JSON.stringify(r), 300);
    expect(t).not.toBeNull();
    for (const m of [t!.animals, t!.creatures, t!.humans, t!.organs]) for (const id of m.keys()) expect(id < 900000 || id > 900005).toBe(true);
    expect(t!.brain.hp).toBeGreaterThan(0);
  });

  it('états annexes abîmés (convoi, météores, météo, alarme) : oubliés, la partie tourne', () => {
    for (const k of ['convoi', 'meteores', 'weather', 'alarm', 'eclipse', 'fanaux', 'noctules', 'fusees', 'brouilleurs', 'epargne', 'ralliement', 'arche', 'arbre']) {
      for (const v of [null, 'x', -1, [], {}]) {
        const r = JSON.parse(texte); r[k] = v;
        expect(() => joue(JSON.stringify(r), 120), `${k} = ${JSON.stringify(v)}`).not.toThrow();
      }
    }
  }, 120000);

  it('type inattendu sur les champs de premier niveau : la partie se charge ou se refuse, sans planter', () => {
    const r0 = JSON.parse(texte);
    for (const k of Object.keys(r0)) {
      if (k === 'chunks') continue;
      for (const v of [null, 'x', -1e9, [], {}, true]) {
        const r = JSON.parse(texte); r[k] = v;
        expect(() => joue(JSON.stringify(r), 60), `${k} = ${JSON.stringify(v)}`).not.toThrow();
      }
    }
  }, 300000);

  it('morceaux de carte abîmés : ignorés', () => {
    const r = JSON.parse(texte);
    r.chunks = [null, 'x', [1], [null, null, 5], [0, 0, 'x'], [0, 0, [999999999, 5, 1, null, 'a']], ...r.chunks];
    const t = joue(JSON.stringify(r), 60);
    expect(t).not.toBeNull();
  });
});

describe('sauvegarde : valeurs hors bornes', () => {
  it('stock et compteurs négatifs, textes ou null : ramenés à zéro, jamais de NaN', () => {
    const r = JSON.parse(texte);
    for (const k of Object.keys(r.stock)) r.stock[k] = [-5, null, 'x', {}, 1e308][Object.keys(r.stock).indexOf(k) % 5];
    for (const k of Object.keys(r.stats)) if (typeof r.stats[k] === 'number') r.stats[k] = -3;
    r.stats.absorbed = null; r.stats.produced = 'x';
    for (const k of Object.keys(r.career)) r.career[k] = null;
    r.reprisal = -4; r.tick = -10; r.planet = -2; r.calmBonus = -1;
    r.waves.timer = null; r.waves.number = -7; r.waves.phase = 'n’importe quoi'; r.waves.queue = ['inconnu', 'soldat', 5];
    r.evo.stage = null; r.evo.mods = { growthSpeed: 'vite', flowSpeed: null };
    r.brain.hp = 1e30;
    const t = joue(JSON.stringify(r), 300)!;
    expect(t).not.toBeNull();
    for (const v of Object.values(t.stock)) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
    expect(t.stats.humansKilled).toBeGreaterThanOrEqual(0);
    expect(t.planet).toBeGreaterThanOrEqual(1);
    expect(t.waves.number).toBeGreaterThanOrEqual(1);
    expect(t.brain.hp).toBeLessThanOrEqual(t.brain.maxHp);
    expect(t.evo.mods.growthSpeed).toBe(1);
    expect(finiPartout(t.stock, 'stock')).toBeNull();
  });

  it('un segment abîmé est écarté, les autres restent reliés', () => {
    const r = JSON.parse(texte);
    const v: unknown[] = r.segments.v;
    expect(v.length).toBeGreaterThan(26);
    const avant = deserialize(texte).segments.size;
    v[3] = null; // vie du premier segment
    v[13] = 'x'; // abscisse du second
    v[17] = 0; // maxHp du second... (indice 13 + 4)
    const t = joue(JSON.stringify(r), 100)!;
    expect(t.segments.size).toBeLessThan(avant + 1);
    expect(t.segments.size).toBeGreaterThan(0);
    for (const g of t.segments.values()) { expect(Number.isFinite(g.hp)).toBe(true); expect(Number.isFinite(g.x)).toBe(true); }
  });
});

describe('sauvegarde : ancien format', () => {
  it('sans aucun champ récent (noctules, fusées, éclipse, fanaux, brouilleurs, cristal, bulles…) : jouable', () => {
    const motif = /noctule|fusee|eclipse|fanal|fanaux|brouill|cristal|bulle|braise|lance|vessie|escadrille|bombes|flaques|chutes|krakenNoyes|nuit|epargne|ralliement|drapeau/i;
    const nettoie = (o: unknown): void => {
      if (Array.isArray(o)) { for (const x of o) nettoie(x); return; }
      if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (motif.test(k)) delete (o as Record<string, unknown>)[k]; else nettoie((o as Record<string, unknown>)[k]); }
    };
    const r = JSON.parse(texte);
    nettoie(r);
    for (const k of ['convoi', 'meteores', 'weather', 'sites', 'paliers', 'boons', 'paliersV', 'calmBonus', 'adapt', 'pulsions', 'intake', 'young', 'megasEclos', 'ui']) delete r[k];
    delete r.brain.r;
    const t = joue(JSON.stringify(r), 600)!;
    expect(t).not.toBeNull();
    expect(t.brain.hp).toBeGreaterThan(0);
    expect(t.segments.size).toBeGreaterThan(0);
    expect(finiPartout(t.stock, 'stock')).toBeNull();
    // et la sauvegarde relue de l’état tourne à l’identique
    const a = deserialize(serialize(t)), b = deserialize(serialize(t));
    for (let i = 0; i < 100; i++) { tick(a); tick(b); }
    expect(serialize(a)).toBe(serialize(b));
  }, 60000);
});

// ------------------------------------------------------------------ stockage local de l'interface
/** Faux stockage dont toutes les opérations lèvent (mode privé, quota plein). */
const quiLeve = {
  getItem(): string | null { throw new Error('SecurityError'); },
  setItem(): void { throw new Error('QuotaExceededError'); },
  removeItem(): void { throw new Error('SecurityError'); },
};
/** Faux stockage qui rend toujours la même valeur brute. */
const rend = (v: string | null) => ({ getItem: () => v, setItem: () => undefined, removeItem: () => undefined });
const VALEURS = ['', 'null', '[]', '5', '"x"', 'true', '{', '{"a":1}', '[1,"a",null]', '{"__proto__":{"x":1}}', '{"vus":5}', '{"plans":"x"}', '\u0000', '{"principale":{"id":5}}', '{"2026-01-01":null}', '{"1":{"tics":"x"}}', '{"id":"a","url":5}'];

describe('stockage local : valeurs corrompues, jamais de plantage', () => {
  it('chaque lecteur retombe sur un état sain', () => {
    for (const v of VALEURS) {
      const st = rend(v);
      expect(() => lireHistorique(st), v).not.toThrow();
      expect(() => lireRecords(st), v).not.toThrow();
      expect(() => lireMemoire(st), v).not.toThrow();
      expect(() => lireJournal('principale', st), v).not.toThrow();
      expect(() => lirePhoto('x', st), v).not.toThrow();
      expect(() => new Registre(st), v).not.toThrow();
      expect(() => new Bulles(st), v).not.toThrow();
      expect(() => lireRecents(v), v).not.toThrow();
      expect(Array.isArray(lireRecents(v))).toBe(true);
      expect(typeof lireHistorique(st)).toBe('object');
      expect(new Registre(st).taille).toBeGreaterThanOrEqual(0);
      expect(new Bulles(st).enAttente()).toEqual([]);
    }
  });

  it('stockage qui lève (mode privé, quota plein) : lecture vide, écriture ignorée', () => {
    expect(lireHistorique(quiLeve)).toEqual({});
    expect(lireRecords(quiLeve)).toEqual({});
    expect(lireMemoire(quiLeve)).toEqual({});
    expect(lireJournal('bac', quiLeve)).toBeNull();
    expect(lirePhoto('x', quiLeve)).toBeNull();
    expect(new Registre(quiLeve).taille).toBe(0);
    expect(new Bulles(quiLeve).a('fusee')).toBe(false);
    expect(() => ecrireHistorique({ '2026-01-01': { score: 3, mod: 'a' } }, quiLeve)).not.toThrow();
    expect(() => ecrireRecords({}, quiLeve)).not.toThrow();
    expect(() => ecrireMemoire({}, quiLeve)).not.toThrow();
    expect(() => ecrireJournal('principale', null, quiLeve)).not.toThrow();
    expect(() => ecrirePhoto(null, quiLeve)).not.toThrow();
    const reg = new Registre(quiLeve);
    expect(() => reg.noter('rampant')).not.toThrow();
    const b = new Bulles(quiLeve);
    b.signaler('fusee');
    expect(() => b.confirmer(0)).not.toThrow();
  });

  it('historique du défi : scores négatifs ou non numériques écartés, valides gardés', () => {
    const h = lireHistorique(rend(JSON.stringify({ '2026-01-01': { score: -5, mod: 'a' }, '2026-01-02': { score: 'x' }, '2026-01-03': { score: 12.4, mod: 7 }, 'pas une date': { score: 1 } })));
    expect(h).toEqual({ '2026-01-03': { score: 12, mod: '' } });
  });
});
