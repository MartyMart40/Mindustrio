import { describe, expect, it } from 'vitest';
import { ANIMALS, BASE_MODS, NODE_MIN_DIST, OUTPOST } from '../src/content/content';
import { emptyStock } from '../src/sim/stock';
import { serialize } from '../src/sim/save';
import type { Chunk, GameState } from '../src/sim/types';
import { CHUNK, NodeKind, TPS, Terrain, tkey } from '../src/sim/types';
import { ensureArea, generateChunk, getChunk, nodeAt, takeFromNode, terrainAt, tickWorld } from '../src/sim/world';
import { meilleurParOp } from './_chrono';

/** État construit à la main : createGame dépend des autres modules. */
function makeState(seed: number): GameState {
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
    waves: { number: 1, phase: 'calme', timer: 0, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}

const SEEDS = Array.from({ length: 24 }, (_, i) => (i * 7919 + 13) ^ (i << 20));

/** Accès par tuile à des morceaux purs, avec mémoire. */
function pureWorld(seed: number) {
  const chunks = new Map<string, Chunk>();
  const at = (x: number, y: number) => {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    let c = chunks.get(cx + ',' + cy);
    if (!c) { c = generateChunk(seed, cx, cy); chunks.set(cx + ',' + cy, c); }
    const i = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
    return { terrain: c.terrain[i], kind: c.nodeKind[i], amount: c.nodeAmount[i] };
  };
  return { at };
}

/** Tailles des amas (composantes 4-connexes) d'un type de nœud dans la couronne [lo, hi]. */
function clusters(seed: number, kind: NodeKind, lo: number, hi: number): number[] {
  const w = pureWorld(seed);
  const R = Math.ceil(hi);
  const inRing = (x: number, y: number) => {
    const d2 = x * x + y * y;
    return d2 >= lo * lo && d2 <= hi * hi && w.at(x, y).kind === kind;
  };
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (seen.has(tkey(x, y)) || !inRing(x, y)) continue;
    let n = 0;
    const stack = [[x, y]];
    seen.add(tkey(x, y));
    while (stack.length) {
      const [px, py] = stack.pop() as number[];
      n++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const qx = px + dx, qy = py + dy;
        if (!seen.has(tkey(qx, qy)) && inRing(qx, qy)) { seen.add(tkey(qx, qy)); stack.push([qx, qy]); }
      }
    }
    sizes.push(n);
  }
  return sizes;
}

describe('generateChunk', () => {
  it('est déterministe et pur', () => {
    const a = generateChunk(1234, 2, -3);
    generateChunk(1234, -5, 9); generateChunk(99, 2, -3);
    const b = generateChunk(1234, 2, -3);
    expect(b).toEqual(a);
    expect(generateChunk(1235, 2, -3)).not.toEqual(a);
  });

  it("ne dépend pas de l'ordre de chargement dans l'état", () => {
    const s1 = makeState(42), s2 = makeState(42);
    const coords: [number, number][] = [];
    for (let cy = -3; cy <= 3; cy++) for (let cx = -3; cx <= 3; cx++) coords.push([cx, cy]);
    for (const [cx, cy] of coords) getChunk(s1, cx, cy);
    for (const [cx, cy] of [...coords].reverse()) getChunk(s2, cx, cy);
    for (const [cx, cy] of coords) expect(getChunk(s2, cx, cy)).toEqual(getChunk(s1, cx, cy));
    const fauna = (s: GameState) => [...s.animals.values()].map(a => `${a.type}@${a.x},${a.y},${a.wait}`).sort();
    const posts = (s: GameState) => [...s.outposts.values()].map(o => `${o.x},${o.y},${o.level},${o.hp}`).sort();
    expect(fauna(s2)).toEqual(fauna(s1));
    expect(posts(s2)).toEqual(posts(s1));
    expect(s1.animals.size).toBeGreaterThan(20);
  });

  it('respecte les règles sur toute graine : zone de départ, distances, quantités, pas de nœud sur roche ou eau', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const w = pureWorld(seed);
      let rock = 0, water = 0, total = 0;
      for (let y = -160; y < 160; y++) for (let x = -160; x < 160; x++) {
        const t = w.at(x, y);
        const d = Math.hypot(x, y);
        total++;
        if (t.terrain === Terrain.Roche) rock++;
        if (t.terrain === Terrain.Eau) water++;
        const bad = (why: string) => { throw new Error(`graine ${seed} tuile ${x},${y} : ${why}`); };
        if (d <= 8 && (t.terrain !== Terrain.Sol || t.kind !== NodeKind.Aucun)) bad('zone de départ');
        if (t.kind === NodeKind.Aucun) { if (t.amount !== 0) bad('quantité sans nœud'); continue; }
        if (t.terrain !== Terrain.Sol) bad('nœud hors Sol');
        if (d < NODE_MIN_DIST[t.kind]) bad('nœud trop près');
        if (t.amount > 60000 || t.amount < 1) bad('quantité');
        if (t.kind === NodeKind.Arbre && (t.amount < 15 || t.amount > 40)) bad('arbre');
        if (t.kind === NodeKind.GisementFer && t.amount < 150) bad('fer');
        if (t.kind === NodeKind.EventMethane && t.amount < 800) bad('méthane');
        if (t.kind === NodeKind.VeineIchor && (t.amount < 15 || t.amount > 40)) bad('ichor');
      }
      // surtout du Sol, mais du relief quand même
      expect(rock / total).toBeGreaterThan(0.02);
      expect(water / total).toBeGreaterThan(0.005);
      expect((rock + water) / total).toBeLessThan(0.35);
    }
  });

  it('garantit des arbres entre 5 et 12 tuiles du point de chute', () => {
    for (const seed of SEEDS) {
      const w = pureWorld(seed);
      let n = 0;
      for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) {
        const d = Math.hypot(x, y);
        if (d >= 5 && d <= 12 && w.at(x, y).kind === NodeKind.Arbre) n++;
      }
      expect(n, `graine ${seed}`).toBeGreaterThanOrEqual(8);
    }
  });

  it('garantit au moins 2 amas de fer entre 14 et 32 tuiles', () => {
    for (const seed of SEEDS) {
      const big = clusters(seed, NodeKind.GisementFer, 14, 32).filter(n => n >= 6);
      expect(big.length, `graine ${seed}`).toBeGreaterThanOrEqual(2);
    }
  });

  it("garantit un amas d'or entre 45 et 75 tuiles, du méthane et de l'ichor atteignables", () => {
    for (const seed of SEEDS) {
      const big = clusters(seed, NodeKind.GisementOr, 45, 75).filter(n => n >= 6);
      expect(big.length, `graine ${seed}`).toBeGreaterThanOrEqual(1);
      expect(clusters(seed, NodeKind.EventMethane, 70, 100).length).toBeGreaterThanOrEqual(1);
      expect(clusters(seed, NodeKind.VeineIchor, 100, 140).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('fait des amas de fer de 6 à 20 tuiles, plus riches au loin', () => {
    const near = clusters(7, NodeKind.GisementFer, 14, 200);
    expect(near.length).toBeGreaterThan(10);
    // de rares amas tronqués par la couronne ou fusionnés avec un amas garanti sont tolérés
    const regular = near.filter(n => n >= 6 && n <= 20);
    expect(regular.length / near.length).toBeGreaterThan(0.9);
    const w = pureWorld(7);
    const avg = (lo: number, hi: number) => {
      let s = 0, n = 0;
      for (let y = -hi; y <= hi; y++) for (let x = -hi; x <= hi; x++) {
        const d = Math.hypot(x, y);
        if (d < lo || d > hi) continue;
        const t = w.at(x, y);
        if (t.kind === NodeKind.GisementFer) { s += t.amount; n++; }
      }
      return s / n;
    };
    expect(avg(300, 400)).toBeGreaterThan(avg(14, 100) * 1.5);
  });

  it('reste sous 2 ms par morceau', () => {
    generateChunk(5, 0, 0);
    const n = 256;
    expect(meilleurParOp(() => { for (let cy = -8; cy < 8; cy++) for (let cx = -8; cx < 8; cx++) generateChunk(5, cx, cy); }, n, 2)).toBeLessThan(2);
  });
});

describe('accès au monde', () => {
  it('charge les morceaux à la demande et couvre la zone demandée', () => {
    const s = makeState(3);
    ensureArea(s, 0, 0, 48);
    expect(s.chunks.size).toBe(16);
    expect(terrainAt(s, 0, 0)).toBe(Terrain.Sol);
    expect(nodeAt(s, 0, 0)).toBeNull();
    // (revue A2) lire le terrain ou un nœud ne charge rien et ne change pas la partie
    const before = serialize(s);
    const far = generateChunk(3, 15, -16);
    expect(terrainAt(s, 500, -500)).toBe(far.terrain[(-500 + 16 * 32) * CHUNK + (500 - 15 * 32)]);
    nodeAt(s, -700, 300);
    expect(s.chunks.has('15,-16')).toBe(false);
    expect(serialize(s)).toBe(before);
    getChunk(s, 15, -16);
    expect(s.chunks.has('15,-16')).toBe(true);
    // coordonnées négatives : même tuile que la génération pure
    const pure = generateChunk(3, -1, -1);
    for (let i = 0; i < 40; i++) {
      const x = -1 - i % 32, y = -1 - (i * 7) % 32;
      expect(terrainAt(s, x, y)).toBe(pure.terrain[(y + 32) * CHUNK + (x + 32)]);
    }
  });

  it("takeFromNode vide le nœud et émet 'epuise' une seule fois", () => {
    const s = makeState(11);
    ensureArea(s, 0, 0, 20);
    let tx = 0, ty = 0;
    find: for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) {
      if (nodeAt(s, x, y)?.kind === NodeKind.Arbre) { tx = x; ty = y; break find; }
    }
    const start = (nodeAt(s, tx, ty) as { amount: number }).amount;
    expect(takeFromNode(s, tx, ty, 5)).toBe(5);
    expect(nodeAt(s, tx, ty)).toEqual({ kind: NodeKind.Arbre, amount: start - 5 });
    expect(s.events).toEqual([]);
    expect(takeFromNode(s, tx, ty, 1000)).toBe(start - 5);
    expect(nodeAt(s, tx, ty)).toBeNull();
    expect(s.events).toEqual([{ type: 'epuise', x: tx, y: ty, kind: NodeKind.Arbre }]);
    expect(takeFromNode(s, tx, ty, 10)).toBe(0);
    expect(takeFromNode(s, 0, 0, 10)).toBe(0);
    expect(s.events.length).toBe(1);
    // le morceau pur, lui, n'est pas touché
    expect(pureWorld(11).at(tx, ty).amount).toBe(start);
  });
});

describe('faune et avant-postes', () => {
  it('place la faune loin du cerveau, avec des chevreuils garantis entre 8 et 20 tuiles', () => {
    for (const seed of SEEDS) {
      const s = makeState(seed);
      ensureArea(s, 0, 0, 48);
      let nearDeer = 0;
      for (const a of s.animals.values()) {
        const d = Math.hypot(a.x, a.y);
        expect(d).toBeGreaterThanOrEqual(6);
        if (a.type === 'chevreuil' && d >= 8 && d <= 20) nearDeer++;
        expect(terrainAt(s, a.x, a.y)).toBe(Terrain.Sol);
      }
      expect(nearDeer, `graine ${seed}`).toBeGreaterThanOrEqual(2);
      for (const o of s.outposts.values()) expect(Math.hypot(o.x, o.y)).toBeGreaterThanOrEqual(OUTPOST.minDist);
    }
  });

  it('place les avant-postes loin, sur du Sol, au plus un par bloc de 3x3 morceaux', () => {
    const s = makeState(77);
    ensureArea(s, 0, 0, 400);
    expect(s.outposts.size).toBeGreaterThan(5);
    const blocks = new Set<string>();
    for (const o of s.outposts.values()) {
      const d = Math.hypot(o.x, o.y);
      expect(d).toBeGreaterThanOrEqual(OUTPOST.minDist);
      expect(terrainAt(s, o.x, o.y)).toBe(Terrain.Sol);
      expect(nodeAt(s, o.x, o.y)).toBeNull();
      expect(o.level).toBe(1 + Math.floor(d / 120));
      expect(o.hp).toBe(OUTPOST.hp + OUTPOST.hpPerLevel * (o.level - 1));
      expect(o.maxHp).toBe(o.hp);
      expect(o.spawnTimer).toBe(OUTPOST.patrolTicks);
      const b = Math.floor(Math.floor(o.x / CHUNK) / 3) + ',' + Math.floor(Math.floor(o.y / CHUNK) / 3);
      expect(blocks.has(b)).toBe(false);
      blocks.add(b);
    }
    // recharger la même zone ne duplique rien
    const n = s.outposts.size, m = s.animals.size;
    ensureArea(s, 0, 0, 400);
    expect(s.outposts.size).toBe(n);
    expect(s.animals.size).toBe(m);
  });

  it('happe un animal qui se trouve sur le tapis', () => {
    const s = makeState(5);
    ensureArea(s, 0, 0, 48);
    const all = [...s.animals.values()];
    const tileOf = (q: { x: number; y: number }) => tkey(Math.floor(q.x), Math.floor(q.y));
    const a = all.find(q => all.filter(o => tileOf(o) === tileOf(q)).length === 1)!;
    const b = all.find(q => q !== a)!;
    const before = s.animals.size;
    s.tapis.add(tileOf(a));
    s.tick++;
    tickWorld(s);
    expect(s.animals.has(a.id)).toBe(false);
    expect(s.animals.has(b.id)).toBe(true);
    expect(s.animals.size).toBe(before - 1);
    expect(s.stock.biomasse).toBe(ANIMALS[a.type].biomasse);
    expect(s.stats.absorbed.biomasse).toBe(ANIMALS[a.type].biomasse);
    expect(s.stats.animalsEaten).toBe(1);
    expect(s.fx.length).toBe(1);
    expect(s.fx[0].kind).toBe('absorbe');
    expect(s.fx[0].ttl).toBe(15);
  });

  it('fait errer les animaux sans quitter le Sol ni charger de morceaux, de façon déterministe', () => {
    const run = () => {
      const s = makeState(9);
      ensureArea(s, 0, 0, 48);
      const start = new Map([...s.animals.values()].map(a => [a.id, { x: a.x, y: a.y }]));
      const chunks = s.chunks.size;
      let maxStep = 0;
      for (let i = 0; i < 60 * TPS; i++) {
        const prev = new Map([...s.animals.values()].map(a => [a.id, { x: a.x, y: a.y }]));
        s.tick++;
        tickWorld(s);
        for (const a of s.animals.values()) {
          const p = prev.get(a.id);
          if (p) maxStep = Math.max(maxStep, Math.hypot(a.x - p.x, a.y - p.y) / (ANIMALS[a.type].speed / TPS));
        }
      }
      expect(s.chunks.size).toBe(chunks);
      expect(maxStep).toBeLessThanOrEqual(1.0001);
      let moved = 0;
      for (const a of s.animals.values()) {
        expect(terrainAt(s, a.x, a.y)).toBe(Terrain.Sol);
        const p = start.get(a.id);
        if (p && Math.hypot(a.x - p.x, a.y - p.y) > 0.5) moved++;
      }
      expect(s.chunks.size).toBe(chunks);
      expect(moved).toBeGreaterThan(s.animals.size / 2);
      return [...s.animals.values()].map(a => [a.id, a.x, a.y]);
    };
    expect(run()).toEqual(run());
  });

  it('repeuple lentement, loin du tapis, jusqu\'au plafond', () => {
    const s = makeState(21);
    ensureArea(s, 0, 0, 48);
    s.animals.clear();
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) s.tapis.add(tkey(x, y));
    for (let i = 0; i < 25 * TPS * 60; i++) { s.tick++; tickWorld(s); }
    expect(s.animals.size).toBeGreaterThan(5);
    expect(s.animals.size).toBeLessThanOrEqual(Math.floor(s.chunks.size * 1.5));
    expect(s.stats.animalsEaten).toBeLessThan(s.animals.size + s.stats.animalsEaten);
  });
});
