// Reine des tempêtes dans une vraie partie (monde réel, bac à sable) : apparition, tempête sur un assaut, Cyclone,
// sauvegarde aller-retour en pleine tempête et pendant un Cyclone (la suite est identique à l'original), anciennes sauvegardes.
import { describe, expect, it } from 'vitest';
import { TEMPETE } from '../src/content/content';
import { deserialize, serialize } from '../src/sim/save';
import { spawnHuman } from '../src/sim/combat';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { reineTempete } from '../src/sim/tempete';
import type { BacAct, Creature, GameState } from '../src/sim/types';

const bac = (planet = 1, seed = 3): GameState => createGame(seed, { difficulty: 'normal', planet, bac: { stade: 4 } });
const act = (s: GameState, a: BacAct): { ok: boolean; reason?: string } => applyCommand(s, { type: 'bac', act: a });
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) tick(s); };
/** Sauvegarde sans événements, clés triées (l'ordre des clés d'un objet peut changer au rechargement sans que l'état diffère). */
const trie = (v: unknown): unknown => (Array.isArray(v) ? v.map(trie) : v !== null && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, trie((v as Record<string, unknown>)[k])])) : v);
const brut = (s: GameState): string => { s.events.length = 0; s.fx.length = 0; return serialize(s); };
const net = (s: GameState): string => JSON.stringify(trie(JSON.parse(brut(s))));

/** Une Reine près du cerveau, et un assaut lancé sur elle. */
function scene(planet = 1): { s: GameState; q: Creature } {
  const s = bac(planet);
  expect(act(s, { k: 'creature', id: 'tempete', x: s.brain.x + 6, y: s.brain.y }).ok).toBe(true);
  expect(act(s, { k: 'assaut' }).ok).toBe(true);
  return { s, q: reineTempete(s) as Creature };
}

describe('Reine des tempêtes en partie', () => {
  it('apparaît au bac à sable avec son annonce, une seule à la fois', () => {
    const { s, q } = scene();
    expect(q).toBeDefined();
    expect(s.events.some((e) => e.type === 'megaEclot' && e.creature === 'tempete')).toBe(true);
    expect(s.megasEclos).toContain('tempete');
    expect(act(s, { k: 'creature', id: 'tempete', x: s.brain.x - 6, y: s.brain.y }).ok).toBe(false);
  });

  it('sauvegarde en pleine tempête puis pendant un Cyclone : la partie rechargée continue comme l originale', () => {
    const { s, q } = scene();
    // les humains de l'assaut arrivent : on avance jusqu'au premier éclair
    let garde = 0;
    while (q.tp?.arc === undefined && garde++ < 6000) tick(s);
    expect(q.tp?.arc).toBeDefined();
    const r1 = deserialize(brut(s));
    expect((reineTempete(r1) as Creature).tp).toEqual(q.tp);
    run(s, 150); run(r1, 150);
    expect(net(r1)).toBe(net(s));
    // pendant un Cyclone
    expect(applyCommand(s, { type: 'cyclone', x: Math.floor(q.x) + 8, y: Math.floor(q.y) }).ok).toBe(true);
    run(s, 25);
    expect(q.tp?.cy).toBeDefined();
    const r2 = deserialize(brut(s));
    const q2 = reineTempete(r2) as Creature;
    expect(q2.tp?.cy).toEqual(q.tp?.cy);
    expect(q2.cooldown).toBe(q.cooldown);
    run(s, 400); run(r2, 400);
    expect(net(r2)).toBe(net(s));
    expect(q.tp?.cy).toBeUndefined();
    expect(q.cooldown).toBeGreaterThan(0);
  }, 30000);

  it('une sauvegarde d avant la Reine des tempêtes se recharge sans rien perdre', () => {
    const s = bac();
    run(s, 50);
    const vieux = JSON.parse(brut(s)) as Record<string, unknown>;
    expect('foudroyes' in vieux).toBe(false);
    const r = deserialize(JSON.stringify(vieux));
    expect(r.foudroyes).toBeUndefined();
    expect(reineTempete(r)).toBeUndefined();
    run(r, 50);
    expect(act(r, { k: 'creature', id: 'tempete', x: r.brain.x + 6, y: r.brain.y }).ok).toBe(true);
    run(r, TEMPETE.eclair.ecart * 2);
    expect((reineTempete(r) as Creature).tp).toBeDefined();
  });

  it('deux parties identiques restent identiques (déterminisme)', () => {
    const partie = (): string => {
      const { s, q } = scene(2);
      run(s, 900);
      applyCommand(s, { type: 'cyclone', x: Math.floor(q.x) - 7, y: Math.floor(q.y) + 3 });
      run(s, 300);
      return net(s);
    };
    expect(partie()).toBe(partie());
  }, 30000);

  it('la foudre glisse sur un chasseur de colosses seul dans la tempête (harnais isolant)', () => {
    const s = bac();
    expect(act(s, { k: 'creature', id: 'tempete', x: s.brain.x + 6, y: s.brain.y }).ok).toBe(true);
    const q = reineTempete(s) as Creature;
    const h = spawnHuman(s, 'chasseur', q.x + 7, q.y);
    const pv = h.hp;
    run(s, TEMPETE.eclair.ecart * 8);
    expect(q.tp?.arc?.t).toBeGreaterThan(0); // elle a bien foudroyé
    expect(h.hp).toBe(pv);
  });
});
