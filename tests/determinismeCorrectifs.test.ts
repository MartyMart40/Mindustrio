// Correctifs de déterminisme (revue 2) : mémoire de siège, phase de forteresse, ancienne sauvegarde.
import { describe, expect, it } from 'vitest';
import { ORGANS, PALIERS } from '../src/content/content';
import { siegeTargets } from '../src/sim/combat';
import { createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { tickSites } from '../src/sim/sites';
import type { GameState, OrganId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

function addOrgan(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
const bastions = (s: GameState) => [...s.outposts.values()].filter((p) => p.kind === 'bastion');

describe('mémoire de siège hors état (revue 2 point 2)', () => {
  it("retirer la couveuse après une première réponse : partie continue et rechargée répondent pareil", () => {
    const s = createGame(3);
    const b = bastions(s)[0];
    const nid = (Object.keys(ORGANS) as OrganId[]).find((k) => ORGANS[k].spawn !== undefined) as OrganId;
    const o = addOrgan(s, nid, b.x + 5, b.y);
    expect(siegeTargets(s)).toEqual([b.id]);
    s.organs.delete(o.id); s.organAt.delete(tkey(o.x, o.y));
    const t = deserialize(serialize(s));
    expect(siegeTargets(t)).toEqual([]);
    expect(siegeTargets(s)).toEqual(siegeTargets(t));
  });
});

describe('phase de la forteresse (revue 2 point 6)', () => {
  it("à l'ouverture, la phase est posée à 1 : même état qu'après un rechargement", () => {
    const s = createGame(4);
    const f = [...s.outposts.values()].find((p) => p.kind === 'forteresse')!;
    expect(f.shielded).toBe(true);
    for (const b of bastions(s)) b.hp = 0;
    for (let i = 0; i < 600 && f.shielded; i++) { tick(s); s.events.length = 0; }
    expect(f.shielded).toBeFalsy();
    expect(f.phase).toBe(1);
    const t = deserialize(serialize(s));
    expect(serialize(t)).toBe(serialize(s));
  });
});

describe('ancienne sauvegarde sans sites ni paliers (revue 2 point 8)', () => {
  function stripped(s: GameState, fields: string[]): GameState {
    const raw = JSON.parse(serialize(s));
    for (const f of fields) delete raw[f];
    return deserialize(JSON.stringify(raw));
  }
  it("les paliers déjà atteints sont acquis sans récompense versée", () => {
    const s = createGame(5);
    s.stats.animalsEaten = 12; s.stats.humansKilled = 60; s.waves.number = 7; s.evo.stage = 3;
    const old = stripped(s, ['sites', 'boons', 'paliers', 'calmBonus']);
    for (const id of ['p_mange10', 'p_tues50', 'p_assaut5', 'p_stade3']) expect(old.paliers).toContain(id);
    expect(old.paliers).not.toContain('p_tues250');
    const before = { ...old.stock };
    old.tick = TPS * 100; old.events.length = 0;
    tickSites(old);
    expect(old.stock).toEqual(before);
    expect(old.events.filter((e) => e.type === 'palier')).toEqual([]);
    // un palier encore à venir paie normalement, une seule fois
    old.stats.humansKilled = 250;
    tickSites(old);
    expect(old.events.filter((e) => e.type === 'palier')).toHaveLength(1);
    expect(old.stock.chitine).toBe(before.chitine + (PALIERS.find((p) => p.id === 'p_tues250')!.reward.chitine ?? 0));
  });
  it("les reliques déjà prises reprennent leur place dans `boons`, sans second effet sur les mods", () => {
    const s = createGame(5);
    const relic = s.sites!.find((x) => x.kind === 'relique')!;
    relic.done = true; s.boons = [relic.boon!];
    const mods = JSON.stringify(s.evo.mods);
    const old = stripped(s, ['boons', 'paliers', 'calmBonus']);
    expect(old.boons).toEqual([relic.boon]);
    expect(JSON.stringify(old.evo.mods)).toBe(mods);
    expect(old.paliers).toContain('p_site1');
  });
  it("une sauvegarde récente (champs présents) n'est pas touchée", () => {
    const s = createGame(5);
    s.stats.humansKilled = 60;
    const t = deserialize(serialize(s));
    expect(t.paliers).toEqual([]);
  });
});
