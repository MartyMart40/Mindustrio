// Format de sauvegarde (revue B4, C1) : version 2 compacte, lecture de la version 1, valeurs par défaut.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { SAVE_VERSION, deserialize, serialize } from '../src/sim/save';
import type { GameState } from '../src/sim/types';
import { spawnHuman } from '../src/sim/combat';

/** Une partie avec un gros réseau. */
function big(): GameState {
  const s = createGame(21);
  s.stock.biomasse = 1e6;
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    const segs = [...s.segments.values()];
    const from = segs.length > 0 && a >= 3 ? segs[(a * 37) % segs.length] : { x: 0, y: 0 };
    applyCommand(s, { type: 'pousser', from: { x: from.x, y: from.y }, to: { x: from.x + Math.round(Math.cos(ang) * 30), y: from.y + Math.round(Math.sin(ang) * 30) } });
    for (let i = 0; i < 120; i++) tick(s);
  }
  for (let i = 0; i < 600; i++) tick(s);
  return s;
}

/** Ce qu'aurait écrit la version 1 : segments en objets dans une Map. */
function serializeV1(s: GameState): string {
  const raw = JSON.parse(serialize(s));
  raw.version = 1;
  raw.segments = { __t: 'Map', v: [...s.segments.entries()] };
  return JSON.stringify(raw);
}

describe('sauvegarde', () => {
  it(`version ${SAVE_VERSION} : segments compactés, au moins trois fois plus petits`, () => {
    const s = big();
    expect(s.segments.size).toBeGreaterThan(300);
    const v2 = JSON.stringify(JSON.parse(serialize(s)).segments).length;
    const v1 = JSON.stringify(JSON.parse(serializeV1(s)).segments).length;
    expect(v1 / v2).toBeGreaterThan(3);
    const t = deserialize(serialize(s));
    expect(t.version).toBe(SAVE_VERSION);
    expect([...t.segments.entries()].map(([k, g]) => [k, g.parent, g.hp, g.item, g.connected, g.organ])).toEqual(
      [...s.segments.entries()].map(([k, g]) => [k, g.parent, g.hp, g.item, g.connected, g.organ]));
  }, 60000);

  it('lit toujours une sauvegarde de version 1, qui continue à l’identique', () => {
    const s = big();
    const a = deserialize(serializeV1(s)), b = deserialize(serialize(s));
    for (let i = 0; i < 900; i++) { tick(a); tick(b); }
    expect(serialize(a)).toBe(serialize(b));
  }, 60000);

  it('une sauvegarde à qui il manque des champs se charge avec des valeurs par défaut, et tourne', () => {
    const s = createGame(4);
    for (let i = 0; i < 100; i++) tick(s);
    const raw = JSON.parse(serialize(s));
    for (const k of ['outposts', 'animals', 'creatures', 'humans', 'growth', 'nextId', 'rng', 'organs']) delete raw[k];
    delete raw.evo.done; delete raw.evo.levels; delete raw.waves.queue;
    const t = deserialize(JSON.stringify(raw));
    expect(t.evo.done).toEqual([]);
    expect(t.outposts.size).toBe(0);
    expect(t.nextId).toBeGreaterThan(0);
    for (let i = 0; i < 300; i++) tick(t);
    t.stock.biomasse = 500;
    expect(applyCommand(t, { type: 'evoluer', id: 'pousse_rapide' }).ok).toBe(true);
    expect(() => deserialize('{"version":7}')).toThrow();
    expect(() => deserialize('{"version":2,"seed":1}')).toThrow();
  });

  it('sim-01 : Human.goal et Human.stuck se sauvegardent ; une ancienne sauvegarde sans eux tourne avec les nouveaux humains', () => {
    const s = createGame(5);
    for (let i = 0; i < 60; i++) tick(s);
    const h = spawnHuman(s, 'eclaireur', s.brain.x + 20.5, s.brain.y + 0.5);
    h.goal = 12345; h.stuck = 7;
    spawnHuman(s, 'barge', s.brain.x + 30.5, s.brain.y + 0.5);
    const t = deserialize(serialize(s));
    expect(t.humans.get(h.id)?.goal).toBe(12345);
    expect(t.humans.get(h.id)?.stuck).toBe(7);
    // ancienne sauvegarde : humains sans ces champs
    const raw = JSON.parse(serialize(s));
    for (const [, u] of raw.humans.v) { delete u.goal; delete u.stuck; }
    const o = deserialize(JSON.stringify(raw));
    expect(o.humans.get(h.id)?.goal).toBeUndefined();
    for (let i = 0; i < 300; i++) tick(o);
  });
});
