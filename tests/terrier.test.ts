// terriers et nuée au combat : fouisseuse (sous terre), bombe vivante (kamikaze), moucherons (ralentissement). Combat seul, monde factice.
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

import { BASE_MODS, CREATURES, ORGANS, creatureLoad } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, Human, HumanId, Organ, OrganId, Outpost } from '../src/sim/types';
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
function tapis(s: GameState): GameState {
  for (let x = -2; x <= 60; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } }
/** Un humain posé, très résistant, qui ne tire pas (cooldown géant). */
function cible(s: GameState, type: HumanId, x: number, y: number, hp = 1e6): Human {
  const h = spawnHuman(s, type, x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9; h.cooldown = 1e9;
  return h;
}
/** Un humain réel (vie normale), qui ne tire pas. */
function fantassin(s: GameState, x: number, y: number, type: HumanId = 'soldat'): Human {
  const h = spawnHuman(s, type, x, y);
  h.ttl = 1e9; h.cooldown = 1e9;
  return h;
}
/** Plante un humain sur place : un nid à ses pieds lui donne une cible à portée, il ne marche plus. */
function ancre(s: GameState, h: Human): Human {
  addOrgan(s, 'nid', Math.floor(h.x), Math.floor(h.y)).hp = 1e9;
  h.target = null; h.retarget = 0;
  return h;
}
const evts = (s: GameState, t: string) => s.events.filter((e) => e.type === t);

describe('contenu des terriers', () => {
  it('le terrier fait éclore la fouisseuse ou la bombe ; la ruche ajoute la nuée', () => {
    expect(ORGANS.terrier).toMatchObject({ stage: 3, spawn: 'fouisseuse', spawns: ['fouisseuse', 'bombe'] });
    expect(ORGANS.ruche.spawns).toEqual(['libellule', 'guepe', 'moucheron']);
    expect(CREATURES.fouisseuse).toMatchObject({ burrower: true, hunter: true });
    expect(CREATURES.bombe.kamikaze).toBeDefined();
    expect(CREATURES.moucheron).toMatchObject({ flying: true, hitsAir: true });
    expect(CREATURES.moucheron.swarm).toEqual({ min: 8, max: 12 });
  });
  it('coûts et puissances cohérents avec les créatures existantes', () => {
    const rampant = CREATURES.rampant, veilleur = CREATURES.veilleur, lib = CREATURES.libellule;
    // fouisseuse : plus de vie qu'un rampant, moins qu'un broyeur, prix sous celui d'une guêpe
    expect(CREATURES.fouisseuse.hp).toBeGreaterThan(rampant.hp);
    expect(CREATURES.fouisseuse.hp).toBeLessThan(CREATURES.broyeur.hp);
    expect(CREATURES.fouisseuse.cost!.biomasse as number).toBeLessThan(CREATURES.guepe.cost!.biomasse as number);
    // son premier coup vaut au moins trois morsures ordinaires
    expect(CREATURES.fouisseuse.damage * CREATURES.fouisseuse.ambush!).toBeGreaterThanOrEqual(3 * CREATURES.fouisseuse.damage);
    // les dégâts par seconde restent dans la fourchette des autres bêtes
    const dps = (c: typeof rampant) => (c.damage * TPS) / c.cooldown;
    expect(dps(CREATURES.fouisseuse)).toBeLessThanOrEqual(dps(veilleur));
    // nuée : très bon marché et très fragile, chaque moucheron coûte moins d'un tiers d'une libellule
    const m = CREATURES.moucheron;
    expect((m.cost!.biomasse as number) / m.swarm!.max).toBeLessThan((lib.cost!.biomasse as number) / 3);
    expect(m.hp * m.swarm!.min).toBeLessThan(lib.hp * 2);
    expect(m.damage).toBeLessThan(lib.damage);
    // bombe : lente, et lente à éclore
    expect(CREATURES.bombe.speed).toBeLessThan(CREATURES.rampant.speed);
    expect(CREATURES.bombe.hatchTicks!).toBeGreaterThan(ORGANS.terrier.spawnTicks!);
  });
  it("une nuée pèse peu dans l'alerte et l'entretien", () => {
    const s = makeState();
    for (let i = 0; i < 10; i++) spawnCreature(s, 'moucheron', 5, 0);
    expect(creatureLoad(s)).toBeCloseTo(10 * CREATURES.moucheron.weight!, 9);
    expect(creatureLoad(s)).toBeLessThan(2);
    spawnCreature(s, 'rampant', 5, 0);
    expect(creatureLoad(s)).toBeCloseTo(1 + 10 * CREATURES.moucheron.weight!, 9);
  });
});

describe('fouisseuse', () => {
  it('creuse sous un mur de parois : intouchable pendant le trajet, elle ressort au contact', () => {
    const s = tapis(makeState());
    for (let y = -3; y <= 3; y++) { addOrgan(s, 'paroi', 20, y); addOrgan(s, 'paroi', 21, y); }
    // trois soldats qui tirent, derrière le mur : ils ne doivent jamais la toucher tant qu'elle creuse
    for (let i = 0; i < 3; i++) { const h = spawnHuman(s, 'soldat', 40, i - 1); h.hp = 1e6; h.maxHp = 1e6; h.ttl = 1e9; h.cooldown = 0; }
    const f = spawnCreature(s, 'fouisseuse', 12, 0);
    const maxHp = f.maxHp;
    let crossed = false, surfaced = false, burrowTicks = 0;
    for (let i = 0; i < 20 * TPS && !surfaced; i++) {
      run(s, 1);
      if (f.burrow) {
        burrowTicks++;
        expect(f.hp).toBe(maxHp);
        if (f.x > 20 && f.x < 22) crossed = true;
      } else if (burrowTicks > 0) surfaced = true;
    }
    expect(burrowTicks).toBeGreaterThan(30);
    expect(crossed).toBe(true);
    expect(surfaced).toBe(true);
    expect(f.x).toBeGreaterThan(22); // elle est passée de l'autre côté sans toucher aux parois
    expect([...s.organs.values()].every((o) => o.hp === ORGANS.paroi.hp)).toBe(true);
    expect(evts(s, 'surgit')).toHaveLength(1);
  });
  it('invisible : ni les tirs ni la cible déjà verrouillée ne la touchent sous terre', () => {
    const s = tapis(makeState());
    const f = spawnCreature(s, 'fouisseuse', 14, 0);
    const lointain = cible(s, 'soldat', 40, 0);
    run(s, 2 * TPS);
    expect(f.burrow).toBe(true);
    const hp = f.hp;
    const tireur = spawnHuman(s, 'soldat', f.x + 3, f.y); tireur.hp = 1e6; tireur.ttl = 1e9; tireur.cooldown = 0; tireur.retarget = 0;
    tireur.target = { kind: 'creature', id: f.id };
    run(s, 10);
    expect(f.burrow).toBe(true);
    expect(f.hp).toBe(hp);
    expect(lointain.hp).toBe(1e6);
  });
  it('au contact elle frappe très fort du premier coup, puis normalement', () => {
    const s = tapis(makeState());
    const h = cible(s, 'artilleur', 25, 0);
    const f = spawnCreature(s, 'fouisseuse', 15, 0);
    const def = CREATURES.fouisseuse;
    let avant = h.hp;
    let premier = 0;
    for (let i = 0; i < 15 * TPS && premier === 0; i++) {
      run(s, 1);
      if (h.hp < avant) premier = avant - h.hp;
    }
    expect(f.burrow).toBeFalsy();
    expect(premier).toBeCloseTo(def.damage * def.ambush!, 6);
    // ensuite, les coups sont ceux d'une bête ordinaire
    avant = h.hp;
    run(s, 3 * def.cooldown);
    const coups = Math.round((avant - h.hp) / def.damage);
    expect(coups).toBeGreaterThanOrEqual(2);
    expect(coups).toBeLessThanOrEqual(4);
  });
  it("elle vise d'abord l'artilleur, même plus loin que des soldats", () => {
    const s = tapis(makeState());
    cible(s, 'soldat', 20, 0);
    const art = cible(s, 'artilleur', 30, 3);
    const f = spawnCreature(s, 'fouisseuse', 12, 0);
    run(s, 12);
    expect(f.target).toBe(art.id);
  });
  it("sans cible elle reste à l'air libre ; avec une cible lointaine elle creuse, prête à surgir", () => {
    const s = tapis(makeState());
    const f = spawnCreature(s, 'fouisseuse', 12, 0);
    run(s, 2 * TPS);
    expect(f.burrow).toBeFalsy();
    cible(s, 'soldat', 40, 0);
    run(s, 40);
    expect(f.burrow).toBe(true);
    expect(f.ambush).toBe(true);
  });
});

describe('bombe vivante', () => {
  it('explose sur le groupe le plus dense : dégâts de zone, bombe détruite', () => {
    const s = tapis(makeState());
    const groupe = [0, 1, 2, 3, 4, 5].map((i) => ancre(s, fantassin(s, 24 + (i % 3) * 0.6, (i >> 1) * 0.6)));
    const seul = ancre(s, fantassin(s, 18, 8));
    const loin = ancre(s, fantassin(s, 24, -10));
    const k = CREATURES.bombe.kamikaze!;
    const b = spawnCreature(s, 'bombe', 10, 0);
    run(s, 12 * TPS);
    expect(s.creatures.has(b.id)).toBe(false); // détruite par sa propre explosion
    const boum = evts(s, 'bombe');
    expect(boum).toHaveLength(1);
    expect(boum[0]).toMatchObject({ type: 'bombe', r: k.radius });
    // le groupe est anéanti (soldats à 35 de vie, 60 de dégâts au moins), les isolés sont intacts
    expect(groupe.filter((h) => s.humans.has(h.id) && h.hp > 0)).toHaveLength(0);
    expect(s.humans.has(seul.id) && seul.hp > 0).toBe(true);
    expect(s.humans.has(loin.id) && loin.hp > 0).toBe(true);
    expect(seul.hp).toBe(seul.maxHp);
  });
  it("la mèche s'allume au contact : elle gonfle un moment avant d'exploser", () => {
    const s = tapis(makeState());
    fantassin(s, 16, 0);
    const b = spawnCreature(s, 'bombe', 10, 0);
    let vue = -1;
    for (let i = 0; i < 12 * TPS && s.creatures.has(b.id); i++) {
      run(s, 1);
      if (b.fuse !== undefined && vue < 0) vue = b.fuse;
    }
    expect(vue).toBeGreaterThan(0);
    expect(vue).toBeLessThanOrEqual(CREATURES.bombe.kamikaze!.fuse);
    expect(s.creatures.has(b.id)).toBe(false);
  });
  it("la zone s'affaiblit vers le bord et épargne ce qui vole", () => {
    const s = tapis(makeState());
    const k = CREATURES.bombe.kamikaze!;
    const centre = cible(s, 'marcheur', 20, 0);
    const bord = cible(s, 'marcheur', 20 + k.radius * 0.9, 0);
    const dehors = cible(s, 'marcheur', 20 + k.radius + 1, 0);
    const drone = cible(s, 'drone', 20, 0.5);
    const b = spawnCreature(s, 'bombe', 20, 0);
    b.fuse = 1; // explose au prochain tic
    run(s, 1);
    expect(s.creatures.has(b.id)).toBe(false);
    const dc = 1e6 - centre.hp, db = 1e6 - bord.hp;
    expect(dc).toBeGreaterThan(k.damage * 0.9);
    expect(db).toBeGreaterThan(0);
    expect(db).toBeLessThan(dc);
    expect(dehors.hp).toBe(1e6);
    expect(drone.hp).toBe(1e6); // la bombe ne touche pas les volants
  });
  it("abattue avant d'avoir allumé sa mèche, elle n'explose pas", () => {
    const s = tapis(makeState());
    const g = [0, 1, 2].map((i) => fantassin(s, 30, i * 0.5));
    const b = spawnCreature(s, 'bombe', 10, 0);
    b.hp = 0;
    run(s, 2);
    expect(s.creatures.has(b.id)).toBe(false);
    expect(evts(s, 'bombe')).toHaveLength(0);
    expect(g.every((h) => h.hp === h.maxHp)).toBe(true);
  });
  it('elle ne touche jamais les organes de la colonie', () => {
    const s = tapis(makeState());
    const o = addOrgan(s, 'epine', 22, 1);
    const p = addOrgan(s, 'paroi', 23, 0);
    fantassin(s, 22.5, 0);
    const b = spawnCreature(s, 'bombe', 21, 0);
    b.fuse = 1;
    run(s, 1);
    expect(evts(s, 'bombe')).toHaveLength(1);
    expect(o.hp).toBe(ORGANS.epine.hp);
    expect(p.hp).toBe(ORGANS.paroi.hp);
  });
  it('elle frappe aussi un avant-poste', () => {
    const s = tapis(makeState());
    const post: Outpost = { id: s.nextId++, x: 24, y: 0, hp: 2000, maxHp: 2000, cooldown: 1e9, spawnTimer: 1e9, level: 1 };
    s.outposts.set(post.id, post);
    spawnCreature(s, 'bombe', 14, 0);
    run(s, 20 * TPS);
    expect(evts(s, 'bombe')).toHaveLength(1);
    expect(post.hp).toBeLessThan(2000);
  });
  it('elle ne se replie pas blessée : elle va jusqu\'au bout', () => {
    const s = tapis(makeState());
    const o = addOrgan(s, 'terrier', 2, 2);
    fantassin(s, 30, 0);
    const b = spawnCreature(s, 'bombe', 10, 0);
    b.home = o.id; b.hp = 5;
    run(s, 10);
    expect(b.retreat).toBeFalsy();
  });
});

describe('nuée de moucherons', () => {
  it("la piqûre ralentit l'humain touché, puis il repart à son pas", () => {
    const sting = CREATURES.moucheron.sting!;
    const jouer = (piqure: boolean) => {
      const s = tapis(makeState());
      const d = cible(s, 'drone', 50, 0); // il vole droit vers le cerveau, sans tirer
      if (piqure) {
        const m = spawnCreature(s, 'moucheron', 49.5, 0);
        for (let i = 0; i < 30 && d.slow === undefined; i++) run(s, 1);
        expect(d.slow).toBeGreaterThan(0);
        expect(d.slow).toBeLessThanOrEqual(sting.ticks);
        s.creatures.delete(m.id);
      }
      const x0 = d.x;
      run(s, 60);
      return { d, dist: x0 - d.x, s };
    };
    const lent = jouer(true), normal = jouer(false);
    expect(normal.dist).toBeGreaterThan(0);
    expect(lent.dist / normal.dist).toBeCloseTo(1 - sting.slow, 1);
    run(lent.s, sting.ticks + 5);
    expect(lent.d.slow).toBeUndefined();
  });
  it("plusieurs piqûres ne s'additionnent pas : la durée reste celle d'une piqûre", () => {
    const sting = CREATURES.moucheron.sting!;
    const s = tapis(makeState());
    const d = cible(s, 'soldat', 30, 0);
    for (let i = 0; i < 6; i++) spawnCreature(s, 'moucheron', 30 + i * 0.1, 0.2);
    run(s, 4 * TPS);
    expect(d.slow === undefined || d.slow <= sting.ticks).toBe(true);
    expect(d.hp).toBeLessThan(1e6); // ils piquent bien, mais faiblement
    expect(1e6 - d.hp).toBeLessThan(200);
  });
  it('les moucherons volent : les parois ne les arrêtent pas, les fusils les touchent', () => {
    const s = tapis(makeState());
    for (let y = -4; y <= 4; y++) addOrgan(s, 'paroi', 20, y);
    const h = spawnHuman(s, 'soldat', 30, 0); h.hp = 1e6; h.maxHp = 1e6; h.ttl = 1e9; h.cooldown = 0; h.retarget = 0;
    const m = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => spawnCreature(s, 'moucheron', 14, i * 0.2 - 0.8));
    run(s, 3 * TPS);
    expect(m.some((c) => c.x > 21)).toBe(true);
    expect(s.creatures.size).toBeLessThan(8); // le soldat en a abattu
  });
  it('déterminisme : deux parties identiques donnent le même état', () => {
    const jouer = () => {
      const s = tapis(makeState(11));
      for (let i = 0; i < 8; i++) fantassin(s, 26 + (i % 4), i - 4, i % 3 === 0 ? 'artilleur' : 'soldat');
      spawnCreature(s, 'fouisseuse', 10, 0); spawnCreature(s, 'bombe', 9, 1);
      for (let i = 0; i < 10; i++) spawnCreature(s, 'moucheron', 8, i * 0.1);
      run(s, 700);
      return JSON.stringify([...s.creatures.values()]) + JSON.stringify([...s.humans.values()]) + s.rng + JSON.stringify(s.events);
    };
    expect(jouer()).toBe(jouer());
  });
  it('reprise : un état copié en pleine fouille continue exactement pareil', () => {
    const s = tapis(makeState(5));
    for (let i = 0; i < 4; i++) fantassin(s, 28 + i, i - 2);
    const f = spawnCreature(s, 'fouisseuse', 10, 0);
    spawnCreature(s, 'bombe', 9, 1);
    for (let i = 0; i < 10; i++) spawnCreature(s, 'moucheron', 8, i * 0.1);
    run(s, 90);
    expect(f.burrow).toBe(true);
    const copie: GameState = structuredClone(s);
    run(s, 300); run(copie, 300);
    const dump = (x: GameState) => JSON.stringify([...x.creatures.values()]) + JSON.stringify([...x.humans.values()]) + x.rng;
    expect(dump(copie)).toBe(dump(s));
  });
});
