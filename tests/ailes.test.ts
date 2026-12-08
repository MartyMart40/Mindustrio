// ailes : créatures volantes et méga-bibittes au combat (combat seul, monde factice).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) { s.segments.delete(key); s.events.push({ type: 'coupe', x: seg.x, y: seg.y }); }
  },
}));
vi.mock('../src/sim/organs', () => ({
  damageOrgan: (s: any, id: number, dmg: number) => {
    const o = s.organs.get(id);
    if (o && (o.hp -= dmg) <= 0) { s.organs.delete(id); s.organAt.delete((o.x + 32768) * 65536 + (o.y + 32768)); }
  },
  sectorRadius: () => 0,
}));
vi.mock('../src/sim/evolution', () => ({
  damageBrain: (s: any, dmg: number) => { s.brain.hp -= dmg; },
}));
vi.mock('../src/sim/world', () => ({}));

import { BASE_MODS, CONQUEST, CREATURES, HUMANS, ORGANS, humanHitsAir } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { garrisonMax } from '../src/sim/scale';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId, Organ, OrganId, Outpost } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

function makeState(seed = 1): GameState {
  return {
    version: 1, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 1, phase: 'calme', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 4, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
/** Tapis vivant sous toute la scène : les créatures en chasse poursuivent alors les humains (laisse de 24 tuiles). */
function tapis(s: GameState): GameState {
  for (let x = -2; x <= 45; x++) for (let y = -6; y <= 6; y++) s.tapis.add(tkey(x, y));
  return s;
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function addPost(s: GameState, kind: 'bastion' | 'forteresse', x: number, y: number, hp: number): Outpost {
  const o: Outpost = {
    id: s.nextId++, x, y, hp, maxHp: hp, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind,
    patrolTimer: 1e9, sorties: 0, reserve: garrisonMax(s, kind),
  };
  s.outposts.set(o.id, o);
  return o;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
/** Un humain posé, très résistant ; son tir ne part que si on lui rend la main (cooldown). */
function calm(s: GameState, type: HumanId, x: number, y: number, hp = 1e6) {
  const h = spawnHuman(s, type, x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9;
  return h;
}

describe('contenu des ailes', () => {
  it('les volantes ont des ailes, les méga sont plafonnées et très chères (10 à 20 fois le cocon de colosse)', () => {
    expect(CREATURES.libellule.flying).toBe(true);
    expect(CREATURES.libellule.hitsAir).toBe(true);
    expect(CREATURES.guepe).toMatchObject({ flying: true, ranged: true, hitsAir: true });
    expect(CREATURES.leviathan).toMatchObject({ flying: true, mega: true, cap: 1 });
    expect(CREATURES.behemoth).toMatchObject({ mega: true, cap: 1 });
    expect(CREATURES.behemoth.flying).toBeUndefined();
    const colosse = 1500; // cocon de colosse : 1500 de biomasse
    for (const id of ['leviathan', 'behemoth'] as const) {
      const bio = CREATURES[id].cost?.biomasse as number;
      expect(bio).toBeGreaterThanOrEqual(10 * colosse);
      expect(bio).toBeLessThanOrEqual(20 * colosse);
    }
    expect(ORGANS.ruche.stage).toBe(3);
    expect(ORGANS.cocon_royal.stage).toBe(4);
    expect(ORGANS.cocon_royal.spawns).toEqual(['leviathan', 'behemoth', 'reine', 'tempete', 'serpent', 'nueemere']);
    expect(ORGANS.ruche.spawns).toEqual(['libellule', 'guepe', 'moucheron']);
  });
  it('seuls les humains à distance touchent les volants (ni incinérateur, ni sapeur, ni artilleur, ni barge)', () => {
    const touche = (Object.keys(HUMANS) as HumanId[]).filter((k) => humanHitsAir(HUMANS[k])).sort();
    expect(touche).toEqual(['chasseur', 'drone', 'eclaireur', 'lancefilets', 'marcheur', 'soldat', 'titan']);
  });
});

describe('combat volant', () => {
  it("une libellule attaque un drone en l'air : volant contre volant", () => {
    const s = tapis(makeState());
    const d = calm(s, 'drone', 14, 0, 40);
    d.cooldown = 1e9; // le drone ne riposte pas : on mesure la morsure seule
    const l = spawnCreature(s, 'libellule', 10, 0);
    run(s, 3 * TPS);
    expect(d.hp).toBeLessThan(40);
    expect(Math.hypot(l.x - d.x, l.y - d.y)).toBeLessThan(HUMANS.drone.range);
    expect(s.fx.some((f) => f.kind === 'morsure' && !f.humain)).toBe(true);
  });
  it("un drone touche une libellule (volant contre volant dans l'autre sens)", () => {
    const s = tapis(makeState());
    const d = calm(s, 'drone', 16, 0);
    d.cooldown = 0;
    const l = spawnCreature(s, 'libellule', 12, 0);
    l.hp = 1e6; l.maxHp = 1e6;
    run(s, 2 * TPS);
    expect(l.hp).toBeLessThan(1e6);
  });
  it('un soldat la touche ; un incinérateur et un sapeur ne la voient pas', () => {
    const s = tapis(makeState());
    const l = spawnCreature(s, 'libellule', 40, 0);
    l.hp = 1e6; l.maxHp = 1e6; l.cooldown = 1e9; // elle ne mord pas
    const sol = calm(s, 'soldat', 43, 0); sol.retarget = 0;
    run(s, 3 * TPS);
    expect(l.hp).toBeLessThan(1e6);

    const s2 = tapis(makeState());
    const l2 = spawnCreature(s2, 'libellule', 40, 0);
    l2.hp = 1e6; l2.maxHp = 1e6; l2.cooldown = 1e9;
    const inc = calm(s2, 'incinerateur', 40.8, 0); inc.retarget = 0;
    const sap = calm(s2, 'sapeur', 40, 0.8); sap.retarget = 0;
    run(s2, 3 * TPS);
    expect(l2.hp).toBe(1e6);
    expect(s2.humans.size).toBe(2); // le sapeur n'a pas explosé : aucun organe
  });
  it('elle vole au-dessus des parois : un avant-poste muré est mordu quand même', () => {
    const s = tapis(makeState());
    for (let x = 18; x <= 22; x++) for (let y = -2; y <= 2; y++) {
      if (Math.abs(x - 20) === 2 || Math.abs(y) === 2) addOrgan(s, 'paroi', x, y);
    }
    const p: Outpost = { id: s.nextId++, x: 20, y: 0, hp: 500, maxHp: 500, cooldown: 1e9, spawnTimer: 1e9, level: 1 };
    s.outposts.set(p.id, p);
    const l = spawnCreature(s, 'libellule', 10, 0.5);
    run(s, 6 * TPS);
    expect(p.hp).toBeLessThan(500);
    expect(l.x).toBeGreaterThan(17); // elle a franchi la ligne des parois
  });
  it('la guêpe crache à distance sur un volant', () => {
    const s = tapis(makeState());
    const d = calm(s, 'drone', 16, 0, 400); d.cooldown = 1e9;
    const g = spawnCreature(s, 'guepe', 10, 0);
    run(s, 3 * TPS);
    expect(d.hp).toBeLessThan(400);
    expect(Math.hypot(g.x - d.x, g.y - d.y)).toBeGreaterThan(2);
    expect(s.fx.some((f) => f.kind === 'acide')).toBe(true);
  });
});

describe('méga-bibittes', () => {
  it("le léviathan souffle une zone : la cible et ses voisins, au sol comme en l'air", () => {
    const s = tapis(makeState());
    const a = calm(s, 'soldat', 20.5, 0.5); a.cooldown = 1e9;
    const b = calm(s, 'soldat', 21.5, 0.5); b.cooldown = 1e9;
    const dr = calm(s, 'drone', 20.5, 1.5); dr.cooldown = 1e9;
    const far = calm(s, 'soldat', 30.5, 0.5); far.cooldown = 1e9;
    spawnCreature(s, 'leviathan', 14, 0.5);
    run(s, 2 * TPS);
    expect(a.hp).toBeLessThan(1e6);
    expect(b.hp).toBeLessThan(1e6);
    expect(dr.hp).toBeLessThan(1e6);
    expect(far.hp).toBe(1e6);
  });
  it("le béhémoth part seul au siège et brise un bastion plus vite qu'un colosse", () => {
    const test = (type: 'behemoth' | 'colosse') => {
      const s = tapis(makeState());
      const p = addPost(s, 'bastion', 30, 0, 6000);
      p.cooldown = 1e9;
      const home = addOrgan(s, 'cocon_royal', 0, 3);
      home.posture = 'siege';
      const c = spawnCreature(s, type, 24, 0);
      c.hp = 1e9; c.maxHp = 1e9; c.home = home.id;
      let t = 0;
      while (p.hp > 0 && t < 120 * TPS) { run(s, 1); t++; }
      return { t, hp: p.hp };
    };
    const b = test('behemoth');
    expect(b.hp).toBeLessThanOrEqual(0);
    expect(b.t).toBeLessThan(test('colosse').t);
  });
  it("équilibre : seule, une méga brise un bastion mais pas la forteresse en moins de 4 minutes", () => {
    const duel = (type: 'behemoth' | 'leviathan', kind: 'bastion' | 'forteresse', secondes: number) => {
      const s = tapis(makeState());
      const def = kind === 'bastion' ? CONQUEST.bastion : CONQUEST.fortress;
      const p: Outpost = { id: s.nextId++, x: 30, y: 0, hp: def.hp, maxHp: def.hp, cooldown: 0, spawnTimer: def.garrisonTicks, level: 1, kind, patrolTimer: 1e9, sorties: 0, reserve: garrisonMax(s, kind), phase: 1 };
      s.outposts.set(p.id, p);
      const home = addOrgan(s, 'cocon_royal', 0, 3);
      home.posture = 'siege';
      const c = spawnCreature(s, type, 22, 0);
      c.home = home.id;
      let t = 0;
      while (p.hp > 0 && c.hp > 0 && t < secondes * TPS) { run(s, 1); t++; }
      return { t: t / TPS, post: p.hp, bete: c.hp };
    };
    expect(duel('behemoth', 'bastion', 180).post).toBeLessThanOrEqual(0);
    expect(duel('behemoth', 'forteresse', 240).post).toBeGreaterThan(0);
    expect(duel('leviathan', 'forteresse', 240).post).toBeGreaterThan(0);
  });
  it('déterminisme : deux parties identiques donnent le même état', () => {
    const jouer = () => {
      const s = tapis(makeState(7));
      addPost(s, 'bastion', 30, 0, 6000);
      for (let i = 0; i < 6; i++) spawnHuman(s, i % 2 ? 'soldat' : 'drone', 20 + i, i - 3);
      spawnCreature(s, 'libellule', 8, 0); spawnCreature(s, 'guepe', 9, 1); spawnCreature(s, 'leviathan', 6, 2);
      run(s, 600);
      return JSON.stringify([...s.creatures.values()]) + JSON.stringify([...s.humans.values()]) + s.rng;
    };
    expect(jouer()).toBe(jouer());
  });
});
