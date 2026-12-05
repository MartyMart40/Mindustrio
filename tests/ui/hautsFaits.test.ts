/** Hauts faits : chaque test sur un état fabriqué, mémoire avec faux stockage, textes sans tiret long. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { TPS } from '../../src/sim/types';
import type { GameState } from '../../src/sim/types';
import { HAUTS_FAITS, HAUTS_FAITS_KEY, dateDuJour, ecrireMemoire, lireMemoire, verifier } from '../../src/ui/hautsFaits';
import type { Stockage } from '../../src/ui/hautsFaits';
import { dateFr } from '../../src/ui/nouveautes';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const neuf = (): GameState => createGame(1);
const fait = (id: string) => HAUTS_FAITS.find((f) => f.id === id)!;
const ok = (id: string, s: GameState): boolean => fait(id).test(s);
const anyMap = (m: unknown): Map<number, unknown> => m as Map<number, unknown>;
const remplir = (m: unknown, n: number, make: (i: number) => unknown): void => { for (let i = 0; i < n; i++) anyMap(m).set(100000 + i, make(i)); };

function fauxStockage(): Stockage & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
}

describe('liste', () => {
  it('une vingtaine de hauts faits, ids uniques, textes sans tiret long', () => {
    expect(HAUTS_FAITS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(HAUTS_FAITS.map((f) => f.id)).size).toBe(HAUTS_FAITS.length);
    for (const f of HAUTS_FAITS) {
      expect(f.nom.length).toBeGreaterThan(0);
      expect(f.description.endsWith('.')).toBe(true);
      expect(TIRET.test(f.id + f.nom + f.description)).toBe(false);
    }
  });
  it('une partie neuve n’en débloque aucun', () => {
    const s = neuf();
    for (const f of HAUTS_FAITS) expect(f.test(s), f.id).toBe(false);
  });
});

describe('tests des hauts faits', () => {
  it('premiers pas', () => {
    const s = neuf();
    s.stats.absorbed.biomasse = 1; expect(ok('premier-arbre', s)).toBe(true);
    s.stats.absorbed.minerai_fer = 3; expect(ok('premier-fer', s)).toBe(true);
    s.stats.animalsEaten = 1; expect(ok('premier-animal', s)).toBe(true);
    anyMap(s.organs).set(1, { id: 1, type: 'epine', x: 0, y: 0 }); expect(ok('premiere-epine', s)).toBe(true);
    s.evo.stage = 2; expect(ok('stade-racine', s)).toBe(true);
    s.evo.levels['x'] = 1; expect(ok('mutation', s)).toBe(true);
  });
  it('économie', () => {
    const s = neuf();
    s.stats.absorbed.biomasse = 9999; expect(ok('biomasse-10000', s)).toBe(false);
    s.stats.absorbed.biomasse = 10000; expect(ok('biomasse-10000', s)).toBe(true);
    remplir(s.organs, 19, (i) => ({ id: i, type: 'glande' })); expect(ok('glandes-20', s)).toBe(false);
    remplir(s.organs, 20, (i) => ({ id: i, type: 'glande' })); expect(ok('glandes-20', s)).toBe(true);
    s.stats.animalsEaten = 50; expect(ok('animaux-50', s)).toBe(true);
  });
  it('défense', () => {
    const s = neuf();
    s.waves.number = 6; s.waves.phase = 'assaut'; expect(ok('assaut-5', s)).toBe(false);
    s.waves.phase = 'calme'; expect(ok('assaut-5', s)).toBe(true);
    s.waves.number = 10; s.waves.phase = 'calme'; expect(ok('assaut-10', s)).toBe(false);
    s.waves.number = 11; expect(ok('assaut-10', s)).toBe(true);
    s.stats.humansKilled = 499; expect(ok('humains-500', s)).toBe(false);
    s.stats.humansKilled = 500; expect(ok('humains-500', s)).toBe(true);
    s.stats.outpostsDestroyed = 1; expect(ok('avant-poste', s)).toBe(true);
  });
  it('audace : Ganglion avant 15 minutes', () => {
    const s = neuf();
    s.evo.stage = 3; s.tick = 14 * 60 * TPS; expect(ok('ganglion-vite', s)).toBe(true);
    s.tick = 15 * 60 * TPS; expect(ok('ganglion-vite', s)).toBe(false);
    s.evo.stage = 2; s.tick = 60; expect(ok('ganglion-vite', s)).toBe(false);
    s.evo.stage = 4; s.tick = 15 * 60 * TPS; expect(ok('stade-cortex', s)).toBe(true);
  });
  it('conquête', () => {
    const s = neuf();
    expect(ok('premier-bastion', s)).toBe(false);
    s.conquered = true; expect(ok('planete-conquise', s)).toBe(true);
    const t = neuf(); t.planet = 2;
    expect(ok('planete-conquise', t)).toBe(true);
    expect(ok('premier-bastion', t)).toBe(true);
    // un bastion tombé : on retire un bastion debout de la carte
    const u = neuf();
    let retire = false;
    for (const [k, p] of u.outposts) if (p.kind === 'bastion' && !retire) { u.outposts.delete(k); retire = true; }
    expect(ok('premier-bastion', u)).toBe(retire);
  });
  it('curiosités', () => {
    const s = neuf();
    remplir(s.segments, 999, () => ({})); expect(ok('segments-1000', s)).toBe(false);
    remplir(s.segments, 1000, () => ({})); expect(ok('segments-1000', s)).toBe(true);
    remplir(s.organs, 49, (i) => ({ id: i, type: 'epine' })); expect(ok('organes-50', s)).toBe(false);
    remplir(s.organs, 50, (i) => ({ id: i, type: 'epine' })); expect(ok('organes-50', s)).toBe(true);
    remplir(s.creatures, 29, () => ({})); expect(ok('creatures-30', s)).toBe(false);
    remplir(s.creatures, 30, () => ({})); expect(ok('creatures-30', s)).toBe(true);
  });
});

describe('vérification et mémoire', () => {
  it('verifier ne rend que les nouveaux et garde la date', () => {
    const s = neuf();
    const m: Record<string, string> = {};
    expect(verifier(s, m, '2026-12-05')).toEqual([]);
    s.stats.animalsEaten = 1;
    const a = verifier(s, m, '2026-12-05');
    expect(a.map((f) => f.id)).toEqual(['premier-animal']);
    expect(m).toEqual({ 'premier-animal': '2026-12-05' });
    expect(verifier(s, m, '2026-12-06')).toEqual([]);
    s.stats.animalsEaten = 0;
    expect(verifier(s, m, '2026-12-07')).toEqual([]);
    expect(m['premier-animal']).toBe('2026-12-05');
  });
  it('verifier ne modifie pas l’état', () => {
    const s = neuf(); s.stats.animalsEaten = 60; s.stats.absorbed.biomasse = 20000;
    const avant = JSON.stringify({ st: s.stats, evo: s.evo, w: s.waves, t: s.tick });
    verifier(s, {});
    expect(JSON.stringify({ st: s.stats, evo: s.evo, w: s.waves, t: s.tick })).toBe(avant);
  });
  it('écriture puis lecture, clé voracine.hautsFaits', () => {
    const st = fauxStockage();
    ecrireMemoire({ 'premier-fer': '2026-12-05' }, st);
    expect(Object.keys(st.data)).toEqual([HAUTS_FAITS_KEY]);
    expect(HAUTS_FAITS_KEY).toBe('voracine.hautsFaits');
    expect(lireMemoire(st)).toEqual({ 'premier-fer': '2026-12-05' });
  });
  it('stockage absent, cassé ou illisible : mémoire vide, sans erreur', () => {
    expect(lireMemoire(null)).toEqual({});
    const casse: Stockage = { getItem: () => { throw new Error('non'); }, setItem: () => { throw new Error('non'); } };
    expect(lireMemoire(casse)).toEqual({});
    expect(() => ecrireMemoire({ a: 'b' }, casse)).not.toThrow();
    const st = fauxStockage(); st.data[HAUTS_FAITS_KEY] = '{pas du json';
    expect(lireMemoire(st)).toEqual({});
    st.data[HAUTS_FAITS_KEY] = '{"a":"2026-01-01","b":3}';
    expect(lireMemoire(st)).toEqual({ a: '2026-01-01' });
  });
  it('la date du jour se lit en français', () => {
    expect(dateDuJour(new Date(2026, 11, 5))).toBe('2026-12-05');
    expect(dateFr('2026-12-05')).toBe('5 décembre 2026');
    expect(TIRET.test(dateFr(dateDuJour()))).toBe(false);
  });
});
