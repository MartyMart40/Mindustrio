// Aérodrome vivant, Porte-nuée (méga volante très chère, qui largue des libellules) et Frelon de siège.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, HUMANS, MEGA_RESERVE, ORGANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 5000; s.stock.chitine = 5000; s.stock.or = 5000; s.stock.neurogel = 1000; s.stock.ichor = 50;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function pose(s: GameState, x: number, y: number): Organ {
  expect(placeOrgan(s, 'aerodrome', x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const ticOrgans = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };
function combatEtat(): GameState {
  const s = makeState(1000);
  for (let x = -2; x <= 45; x++) for (let y = -6; y <= 6; y++) s.tapis.add(tkey(x, y));
  return s;
}
const runCombat = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
const pondues = (s: GameState, mere: Creature): Creature[] => [...s.creatures.values()].filter((c) => c.mother === mere.id);

beforeEach(() => resetWorld());

describe('Porte-nuée : fiche et coût', () => {
  const p = CREATURES.portenuee;
  it('est une méga volante plafonnée à une, lente, avec des PV énormes', () => {
    expect(p.mega).toBe(true);
    expect(p.flying).toBe(true);
    expect(p.cap).toBe(1);
    expect(p.speed).toBeLessThan(CREATURES.reine.speed);
    for (const id of ['leviathan', 'behemoth', 'reine'] as const) expect(p.hp).toBeGreaterThan(CREATURES[id].hp);
  });
  it('coûte nettement plus que la Reine-mère, matière par matière, et plus que toute autre méga en biomasse', () => {
    const r = CREATURES.reine.cost!, c = p.cost!;
    expect(c.biomasse as number).toBeGreaterThan((r.biomasse as number) * 1.5);
    for (const k of ['chitine', 'or', 'methane', 'neurogel'] as const) expect(c[k] as number).toBeGreaterThan(r[k] as number);
    for (const id of ['leviathan', 'behemoth', 'reine'] as const) expect(c.biomasse as number).toBeGreaterThan(CREATURES[id].cost!.biomasse as number);
  });
  it("l'Aérodrome est un organe de stade 4 qui fait éclore frelon (par défaut) et Porte-nuée", () => {
    const a = ORGANS.aerodrome;
    expect(a.stage).toBe(4);
    expect(a.spawn).toBe('frelon');
    expect(a.spawns).toEqual(['frelon', 'irisee', 'scarabee', 'portenuee', 'meduseceleste']);
  });
});

describe('Aérodrome : éclosion', () => {
  it('fait éclore des frelons à leur prix, puis le Porte-nuée sur consigne, au prix exact', () => {
    const s = monde();
    s.stock.biomasse = 100000;
    const o = pose(s, 5, 2);
    const bio = s.stock.biomasse;
    ticOrgans(s);
    expect([...s.creatures.values()].map((c) => c.type)).toEqual(['frelon']);
    expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.frelon.cost!.biomasse as number, 6);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'portenuee', posture: 'siege' }).ok).toBe(true);
    o.cooldown = 0;
    const st0 = { ...s.stock };
    ticOrgans(s);
    expect([...s.creatures.values()].map((c) => c.type)).toEqual(['frelon', 'portenuee']);
    const cost = CREATURES.portenuee.cost!;
    for (const k of Object.keys(cost) as (keyof typeof cost)[]) expect(st0[k] - s.stock[k]).toBeCloseTo(cost[k] as number, 6);
    const ev = s.events.filter((e) => e.type === 'megaEclot');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ creature: 'portenuee' });
  });
  it('un seul Porte-nuée à la fois, même avec deux aérodromes ; il renaît une fois détruit', () => {
    const s = monde();
    s.stock.biomasse = 200000;
    s.stock.neurogel = 5000;
    const a = pose(s, 5, 2), b = pose(s, 7, 2);
    for (const o of [a, b]) applyCommand(s, { type: 'consigne', id: o.id, hatch: 'portenuee' });
    a.cooldown = 0; b.cooldown = 0;
    ticOrgans(s);
    expect([...s.creatures.values()].filter((c) => c.type === 'portenuee')).toHaveLength(1);
    b.cooldown = 0;
    ticOrgans(s, 5);
    expect([...s.creatures.values()].filter((c) => c.type === 'portenuee')).toHaveLength(1);
    for (const c of [...s.creatures.values()]) s.creatures.delete(c.id);
    a.cooldown = 0;
    ticOrgans(s);
    expect([...s.creatures.values()].filter((c) => c.type === 'portenuee')).toHaveLength(1);
  });
  it('rien ne naît sans la fortune ni sans la réserve de biomasse laissée au cerveau', () => {
    const s = monde();
    const o = pose(s, 5, 2);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'portenuee' });
    o.cooldown = 0;
    const prix = CREATURES.portenuee.cost!.biomasse as number;
    s.stock.biomasse = prix - 1;
    ticOrgans(s, 10);
    expect(s.creatures.size).toBe(0);
    s.stock.biomasse = prix + MEGA_RESERVE - 1;
    ticOrgans(s, 10);
    expect(s.creatures.size).toBe(0);
    s.stock.biomasse += 1;
    ticOrgans(s);
    expect(s.creatures.size).toBe(1);
  });
});

describe('Porte-nuée : largage de libellules', () => {
  const lays = CREATURES.portenuee.lays!;
  it('largue des libellules gratuites à intervalle régulier', () => {
    expect(lays.type).toBe('libellule');
    expect(lays.cap).toBeGreaterThanOrEqual(8);
    expect(lays.every).toBeGreaterThanOrEqual(2 * TPS);
    const s = combatEtat();
    const stock = { ...s.stock };
    const p = spawnCreature(s, 'portenuee', 8, 0);
    runCombat(s, lays.every - 2);
    expect(pondues(s, p)).toHaveLength(0);
    runCombat(s, 4);
    const l = pondues(s, p);
    expect(l).toHaveLength(1);
    expect(l[0].type).toBe('libellule');
    expect(Math.hypot(l[0].x - p.x, l[0].y - p.y)).toBeLessThan(3);
    expect(s.stock).toEqual(stock);
    expect(s.events.some((e) => e.type === 'nuee')).toBe(true);
  });
  it('ne dépasse jamais son plafond, et reprend dès qu une place se libère', () => {
    const s = combatEtat();
    const p = spawnCreature(s, 'portenuee', 8, 0);
    for (let i = 0; i < lays.cap + 6; i++) {
      runCombat(s, lays.every);
      for (const c of pondues(s, p)) { c.hp = 1e9; c.maxHp = 1e9; c.cooldown = 1e9; }
      expect(pondues(s, p).length).toBeLessThanOrEqual(lays.cap);
    }
    expect(pondues(s, p)).toHaveLength(lays.cap);
    s.creatures.delete(pondues(s, p)[0].id);
    runCombat(s, 2);
    expect(pondues(s, p)).toHaveLength(lays.cap);
  });
  it('déterministe : même graine, mêmes libellules aux mêmes positions', () => {
    const jouer = (): string => {
      const s = combatEtat();
      s.rng = 7;
      spawnCreature(s, 'portenuee', 8, 0);
      runCombat(s, lays.every * 5);
      return JSON.stringify([...s.creatures.values()].map((c) => [c.type, +c.x.toFixed(6), +c.y.toFixed(6)]));
    };
    expect(jouer()).toBe(jouer());
  });
});

describe('Frelon de siège et lance-filets', () => {
  it('frappe fort les structures, faiblement les soldats, et vole', () => {
    const f = CREATURES.frelon;
    expect(f.flying).toBe(true);
    expect(f.vsPost).toBeGreaterThan(1);
    expect(f.vsHuman).toBeLessThan(1);
    const s = combatEtat();
    const h = spawnHuman(s, 'soldat', 40, 0);
    h.hp = 1e6; h.maxHp = 1e6; h.ttl = 1e9; h.cooldown = 1e9;
    const c = spawnCreature(s, 'frelon', 39.5, 0);
    c.cooldown = 0;
    runCombat(s, 12);
    expect(1e6 - h.hp).toBeCloseTo(f.damage * (f.vsHuman as number), 6);
  });
  it('un lance-filets cloue le frelon au sol, mais pas le Porte-nuée (méga)', () => {
    expect(HUMANS.lancefilets.net).toBeGreaterThan(0);
    const s = combatEtat();
    const fr = spawnCreature(s, 'frelon', 10, 0); fr.hp = 1e6; fr.maxHp = 1e6; fr.cooldown = 1e9;
    const po = spawnCreature(s, 'portenuee', 10, 1); po.hp = 1e9; po.maxHp = 1e9; po.cooldown = 1e9;
    const h = spawnHuman(s, 'lancefilets', 6, 0);
    h.hp = 1e6; h.maxHp = 1e6; h.ttl = 1e9; h.retarget = 1;
    runCombat(s, 4);
    expect(fr.net).toBeGreaterThan(0);
    expect(po.net).toBeUndefined();
  });
});

describe('sauvegarde et déterminisme', () => {
  it('aller-retour : Porte-nuée, libellules larguées, aérodrome et consigne', () => {
    const s = monde();
    s.stock.biomasse = 100000;
    const o = pose(s, 5, 2);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'portenuee', posture: 'siege' });
    o.cooldown = 0;
    ticOrgans(s);
    const p = [...s.creatures.values()].find((c) => c.type === 'portenuee') as Creature;
    p.lay = 33;
    const l = spawnCreature(s, 'libellule', 9, 0);
    l.mother = p.id;
    const txt = serialize(s);
    const r = deserialize(txt);
    expect(r.organs.get(o.id)).toMatchObject({ type: 'aerodrome', hatch: 'portenuee', posture: 'siege' });
    expect(r.creatures.get(p.id)).toMatchObject({ type: 'portenuee', lay: 33 });
    expect(r.creatures.get(l.id)).toMatchObject({ type: 'libellule', mother: p.id });
    expect(serialize(r)).toBe(txt);
    // le plafond du Porte-nuée tient après rechargement
    const o2 = r.organs.get(o.id) as Organ;
    o2.cooldown = 0;
    tickOrgans(r);
    expect([...r.creatures.values()].filter((c) => c.type === 'portenuee')).toHaveLength(1);
  });
  it('déterminisme de la couvée : même partie, même état', () => {
    const jouer = (): string => {
      const s = monde();
      s.stock.biomasse = 200000;
      const o = pose(s, 5, 2);
      for (let i = 0; i < 600; i++) {
        if (i % 30 === 0) o.cooldown = 0;
        if (i === 300) applyCommand(s, { type: 'consigne', id: o.id, hatch: 'portenuee' });
        ticOrgans(s);
      }
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });
});
