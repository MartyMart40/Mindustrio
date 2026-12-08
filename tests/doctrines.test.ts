import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: () => false,
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) s.segments.delete(key);
  },
}));
vi.mock('../src/sim/organs', () => ({ damageOrgan: () => {}, sectorRadius: () => 0 }));
vi.mock('../src/sim/evolution', () => ({ damageBrain: (s: any, d: number) => { s.brain.hp -= d; } }));
vi.mock('../src/sim/world', async (importOriginal) => ({ ...(await importOriginal<object>()), nodeAt: () => null, terrainAt: () => 0 }));

import { BASE_MODS, DOCTRINES, DOCTRINE_ORDER, HUMANS, WAVES } from '../src/content/content';
import { planetTargets } from '../src/sim/world';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { emptyStock } from '../src/sim/stock';
import type { DoctrineId, GameState, HumanId, Outpost, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { computeAlerte, previewWave, tickWaves } from '../src/sim/waves';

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
    waves: { number: 1, phase: 'calme', timer: WAVES.firstDelay, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addPost(s: GameState, x: number, y: number, kind: Outpost['kind'] = 'bastion'): Outpost {
  const id = s.nextId++;
  const o: Outpost = { id, x, y, hp: 900, maxHp: 900, cooldown: 0, spawnTimer: 99999, level: 1, kind };
  s.outposts.set(id, o);
  return o;
}
function addSegment(s: GameState, x: number, y: number): Segment {
  const seg: Segment = { x, y, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: true, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
const step = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickWaves(s); } };
/** Fait finir l'assaut en cours tout de suite (file et humains vides). */
function endWave(s: GameState): void { s.waves.phase = 'assaut'; s.waves.queue = []; s.humans.clear(); s.waves.spawnTimer = 0; step(s); }
/** Force une doctrine pour l'assaut annoncé et le lance : renvoie la file. */
function startWith(s: GameState, n: number, doctrine: DoctrineId): HumanId[] {
  s.waves.number = n; s.waves.phase = 'calme'; s.waves.timer = 1;
  s.waves.doctrine = doctrine; s.waves.drawnFor = n; s.waves.mixSeed = 12345;
  step(s);
  return [...s.waves.queue];
}
const count = (q: HumanId[], t: HumanId): number => q.filter((x) => x === t).length;

describe('doctrines : tirage à l\'annonce', () => {
  it('est tirée à l\'annonce, stockée, stable jusqu\'au début de l\'assaut, annoncée par événement', () => {
    const s = makeState(7);
    addPost(s, 60, 0); addPost(s, -60, 10);
    step(s, TPS);
    expect(s.waves.drawnFor).toBe(1);
    expect(s.waves.doctrine).toBe('standard'); // assauts 1 et 2 : toujours standard
    expect(s.events.filter((e) => e.type === 'assautAnnonce')).toHaveLength(1);
    const ev = s.events.find((e) => e.type === 'assautAnnonce') as any;
    expect(ev.doctrine).toBe('standard');
    expect(ev.src).toBe(s.waves.src);
    // plusieurs secondes de répit : rien ne bouge, aucun nouveau tirage
    const rng = s.rng;
    step(s, 10 * TPS);
    expect(s.rng).toBe(rng);
    expect(s.events.filter((e) => e.type === 'assautAnnonce')).toHaveLength(1);
    s.waves.timer = 1;
    step(s);
    expect(s.events).toContainEqual({ type: 'assautDebut', number: 1, doctrine: 'standard' });
  });

  it('300 assauts à la chaîne : chaque doctrine sort au moins 5 fois, standard 35 à 60 % après le 12e, jamais deux fois la même, boss standard', () => {
    for (const seed of [1, 2, 3]) {
      const s = makeState(seed);
      addPost(s, 60, 0); addPost(s, -60, 10); addPost(s, 0, 70);
      step(s, TPS);
      const seen: DoctrineId[] = [s.waves.doctrine as DoctrineId];
      for (let i = 0; i < 299; i++) { endWave(s); seen.push(s.waves.doctrine as DoctrineId); }
      // seen[i] est la doctrine de l'assaut numéro i + 1
      expect(s.waves.number).toBe(300);
      for (const id of DOCTRINE_ORDER) expect(seen.filter((d) => d === id).length, `${id} graine ${seed}`).toBeGreaterThanOrEqual(5);
      const late = seen.slice(12);
      const std = late.filter((d) => d === 'standard').length / late.length;
      expect(std).toBeGreaterThan(0.35);
      expect(std).toBeLessThan(0.6);
      for (let i = 1; i < seen.length; i++) if (seen[i] !== 'standard') expect(seen[i]).not.toBe(seen[i - 1]);
      for (let n = 20; n <= 300; n += 10) expect(seen[n - 1]).toBe('standard'); // (l'assaut 10 est ordinaire : il tire sa doctrine)
      expect(seen[0]).toBe('standard'); expect(seen[1]).toBe('standard');
      for (let i = 0; i < seen.length; i++) expect(DOCTRINES[seen[i]].fromWave).toBeLessThanOrEqual(i + 1);
    }
  });

  it('sans site : jamais de tenaille, et tout continue de marcher (direction aléatoire)', () => {
    const s = makeState(5);
    step(s, TPS);
    const seen = new Set<DoctrineId>();
    for (let i = 0; i < 80; i++) { endWave(s); seen.add(s.waves.doctrine as DoctrineId); expect(s.waves.src2).toBeUndefined(); }
    expect(seen.has('tenaille')).toBe(false);
    expect(s.waves.incident === undefined || s.waves.incident.kind === 'commando').toBe(true);
  });
});

describe('doctrines : aperçu et composition', () => {
  it('previewWave est pur, expose doctrine et sources, et correspond à la file réelle', () => {
    for (const d of DOCTRINE_ORDER) {
      const s = makeState(11);
      addPost(s, 60, 0); addPost(s, -60, 10);
      s.waves.number = 14; s.waves.alerte = computeAlerte(s); s.waves.doctrine = d; s.waves.drawnFor = 14; s.waves.mixSeed = 99;
      if (d === 'tenaille') { s.waves.src = 1; s.waves.src2 = 2; }
      const snap = serialize(s);
      const p = previewWave(s);
      expect(serialize(s)).toBe(snap);
      expect(p.doctrine).toBe(d);
      const { etaSeconds: _e, doctrine: _d, sources: _s, ...units } = p;
      // la file réelle (l'alerte est recalculée au début de l'assaut : on la garde identique)
      s.waves.timer = 1;
      step(s);
      const real = {} as Record<HumanId, number>;
      for (const t of Object.keys(HUMANS) as HumanId[]) real[t] = 0;
      for (const t of s.waves.queue) real[t]++;
      expect(units, d).toEqual(real);
    }
  });

  it('previewWave pendant un assaut : doctrine inconnue, composition standard', () => {
    const s = makeState(3);
    addPost(s, 60, 0);
    s.waves.number = 12; s.waves.phase = 'assaut'; s.waves.doctrine = 'siege'; s.waves.drawnFor = 12; s.waves.mixSeed = 5;
    const p = previewWave(s);
    expect(p.doctrine).toBeUndefined();
    expect(p.sources).toEqual([1]);
  });

  it('aérien : au moins 60 % d\'unités volantes ; blindés : au moins deux fois plus de marcheurs', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = makeState(seed); addPost(s, 60, 0);
      s.waves.alerte = 80;
      const air = startWith(s, 19, 'aerien');
      const flying = air.filter((t) => HUMANS[t].flying).length;
      expect(flying / air.length, `aérien graine ${seed}`).toBeGreaterThanOrEqual(0.6);
      const t = makeState(seed); addPost(t, 60, 0); t.waves.alerte = 80;
      const std = startWith(t, 19, 'standard');
      const u = makeState(seed); addPost(u, 60, 0); u.waves.alerte = 80;
      const arm = startWith(u, 19, 'blindes');
      expect(count(arm, 'marcheur')).toBeGreaterThanOrEqual(2 * count(std, 'marcheur'));
    }
  });

  it('raid : plus d\'éclaireurs, budget réduit ; apparitions deux fois plus rapprochées', () => {
    const s = makeState(2); addPost(s, 60, 0); s.waves.alerte = 60;
    const raid = startWith(s, 6, 'raid');
    const t = makeState(2); addPost(t, 60, 0); t.waves.alerte = 60;
    const std = startWith(t, 6, 'standard');
    expect(count(raid, 'eclaireur')).toBeGreaterThan(count(std, 'eclaireur'));
    const cost = (q: HumanId[]): number => q.reduce((a, x) => a + HUMANS[x].cost, 0);
    expect(cost(raid)).toBeLessThan(cost(std));
    // première apparition puis écart
    step(s, 1);
    expect(s.waves.spawnTimer).toBe(WAVES.spawnEvery / 2);
    const b = makeState(2); addPost(b, 60, 0); b.waves.alerte = 60;
    const bl = startWith(b, 12, 'blindes');
    expect(bl.length).toBeGreaterThan(0);
    step(b, 1);
    expect(b.waves.spawnTimer).toBe(WAVES.spawnEvery * 2);
  });
});

describe('tenaille', () => {
  it('le second front est le site le plus éloigné en angle ; les humains sortent des deux, moitié-moitié', () => {
    const s = makeState(4);
    const a = addPost(s, 60, 0);
    addPost(s, 50, 20);            // proche de a
    const c = addPost(s, -60, 3);  // opposé
    s.waves.number = 8; s.waves.doctrine = 'tenaille'; s.waves.drawnFor = 8; s.waves.mixSeed = 1;
    s.waves.alerte = 100;
    step(s, TPS); // la source suit la rotation des bastions, le second front est recalculé
    const first = s.outposts.get(s.waves.src as number) as Outpost;
    const second = s.outposts.get(s.waves.src2 as number) as Outpost;
    expect(first.id).toBe(2); // (8 - 1) % 3 = 1 : le deuxième bastion
    expect(second.id).toBe(c.id);
    expect(s.waves.dir2).toBeCloseTo(Math.atan2(c.y, c.x), 6);
    expect(previewWave(s).sources).toEqual([first.id, c.id]);
    expect(a.id).toBe(1);
    s.waves.timer = 1; step(s);
    let near1 = 0, near2 = 0, total = 0;
    for (let i = 0; i < 4000 && (s.waves.queue.length > 0); i++) step(s);
    for (const h of s.humans.values()) {
      total++;
      if (Math.hypot(h.x - first.x, h.y - first.y) < 8) near1++;
      else if (Math.hypot(h.x - second.x, h.y - second.y) < 8) near2++;
    }
    expect(total).toBeGreaterThan(4);
    expect(near1 + near2).toBeGreaterThanOrEqual(total * 0.9);
    expect(Math.abs(near1 - near2)).toBeLessThanOrEqual(Math.max(2, total * 0.15));
  });

  it('si le second site tombe avant, tout sort du premier', () => {
    const s = makeState(4);
    const a = addPost(s, 60, 0); addPost(s, -60, 3);
    s.waves.number = 8; s.waves.doctrine = 'tenaille'; s.waves.drawnFor = 8; s.waves.mixSeed = 1;
    s.waves.alerte = 100;
    step(s, TPS);
    expect(s.waves.src2).toBeDefined();
    const first = s.outposts.get(s.waves.src as number) as Outpost;
    s.outposts.delete(s.waves.src2 as number);
    s.waves.timer = 1; step(s);
    expect(s.waves.src2).toBeUndefined();
    for (let i = 0; i < 4000 && s.waves.queue.length > 0; i++) step(s);
    expect(s.humans.size).toBeGreaterThan(5);
    for (const h of s.humans.values()) expect(Math.hypot(h.x - first.x, h.y - first.y)).toBeLessThan(8);
    expect(a.id).toBe(1);
  });

  it('un seul site : pas de tenaille, standard ou autre', () => {
    const s = makeState(4); addPost(s, 60, 0);
    step(s, TPS);
    for (let i = 0; i < 120; i++) { endWave(s); expect(s.waves.doctrine).not.toBe('tenaille'); }
  });
});

describe('incidents', () => {
  /** Programme un incident d'un genre donné au milieu du répit (assaut n terminé). */
  function schedule(s: GameState, kind: 'commando' | 'convoi' | 'largage'): void {
    s.waves.incident = { kind, at: s.tick + 100, x: 0, y: 0 };
  }

  it('est programmé au milieu du répit, à partir de l\'assaut 4, avec la probabilité voulue', () => {
    let programmed = 0, early = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = makeState(seed); addPost(s, 60, 0); addPost(s, -60, 3); addSegment(s, 5, 0);
      s.waves.number = 1; step(s, TPS);
      s.waves.number = 3; endWave(s); // finit l'assaut 3 : pas encore d'incident
      if (s.waves.incident) early++;
      s.waves.number = 8; s.tick = 1000; endWave(s);
      if (s.waves.incident) {
        programmed++;
        expect(s.waves.incident.at).toBe(s.tick + Math.floor(s.waves.timer / 2));
      }
    }
    expect(early).toBe(0);
    expect(programmed).toBeGreaterThan(200 * 0.35 - 30);
    expect(programmed).toBeLessThan(200 * 0.35 + 30);
  });

  it('commando : 3 éclaireurs et 2 soldats à 12 tuiles du bout de ligne, au tic prévu, jamais pendant un assaut', () => {
    const s = makeState(1); addPost(s, 80, 0);
    addSegment(s, 5, 0); addSegment(s, 20, 0); addSegment(s, 10, 3);
    schedule(s, 'commando');
    step(s, 99);
    expect(s.humans.size).toBe(0);
    step(s, 1);
    expect(s.humans.size).toBe(5);
    const ev = s.events.find((e) => e.type === 'incident') as any;
    expect(ev).toMatchObject({ kind: 'commando', x: 20, y: 0 });
    expect(s.waves.incident?.done).toBe(true);
    const kinds = [...s.humans.values()].map((h) => h.type).sort();
    expect(kinds).toEqual(['eclaireur', 'eclaireur', 'eclaireur', 'soldat', 'soldat']);
    for (const h of s.humans.values()) expect(Math.hypot(h.x - 32.5, h.y - 0.5)).toBeLessThan(5);
    // pas pendant un assaut : abandonné
    const t = makeState(1); addPost(t, 80, 0); addSegment(t, 20, 0);
    schedule(t, 'commando');
    t.waves.phase = 'assaut'; t.waves.queue = ['soldat']; t.waves.spawnTimer = 100000;
    step(t, 200);
    expect(t.events.some((e) => e.type === 'incident')).toBe(false);
    expect(t.waves.incident).toBeUndefined();
  });

  it('pas d\'incident quand il y a plus de 150 humains : il attend', () => {
    const s = makeState(1); addPost(s, 80, 0); addSegment(s, 20, 0);
    for (let i = 0; i < 151; i++) spawnHuman(s, 'soldat', 70 + (i % 10), (i / 10) | 0);
    schedule(s, 'commando');
    step(s, 150);
    expect(s.events.some((e) => e.type === 'incident')).toBe(false);
    s.humans.clear();
    step(s, 1);
    expect(s.events.some((e) => e.type === 'incident')).toBe(true);
  });

  it('convoi : un marcheur et six soldats portent le butin, marchent vers un autre site et disparaissent à l\'arrivée', () => {
    const s = makeState(2);
    // sites réels de la planète (reliés à pied à la zone de départ)
    const t = planetTargets(2, 1);
    const a = addPost(s, t[0].x, t[0].y); const b = addPost(s, t[1].x, t[1].y);
    schedule(s, 'convoi');
    step(s, 100);
    expect(s.humans.size).toBe(7);
    const ev = s.events.find((e) => e.type === 'incident') as any;
    expect(ev.kind).toBe('convoi');
    expect([a.x + 0.5, b.x + 0.5]).toContain(ev.x);
    const hs = [...s.humans.values()];
    expect(hs.filter((h) => h.type === 'marcheur')).toHaveLength(1);
    let fer = 0, or = 0, ichor = 0;
    for (const h of hs) { fer += h.loot?.fer ?? 0; or += h.loot?.or ?? 0; ichor += h.loot?.ichor ?? 0; expect(h.dest).toBeDefined(); }
    expect([fer, or, ichor]).toEqual([120, 80, 6]);
    // en marche : ils se rapprochent de leur destination sans toucher aux autres
    const dest = hs[0].dest as { x: number; y: number };
    const d0 = Math.hypot(dest.x - hs[1].x, dest.y - hs[1].y);
    for (let i = 0; i < 10 * TPS; i++) { s.tick++; tickCombat(s); }
    const h1 = hs[1];
    expect(Math.hypot(dest.x - h1.x, dest.y - h1.y)).toBeLessThan(d0 - 5);
    // arrivée : disparus, sans mort ni butin
    for (const h of s.humans.values()) { h.x = dest.x - 3; h.y = dest.y; }
    const stock0 = s.stock.fer;
    s.tick++; tickCombat(s);
    expect(s.humans.size).toBe(0);
    expect(s.stats.humansKilled).toBe(0);
    expect(s.stock.fer).toBe(stock0);
  });

  it('convoi : le butin arrive au stock quand un porteur meurt sur le tapis, et convoiPille est émis une fois', () => {
    const s = makeState(2);
    addPost(s, 60, 0); addPost(s, -60, 0);
    schedule(s, 'convoi');
    step(s, 100);
    const hs = [...s.humans.values()];
    const total = (): number => (s.stock.fer ?? 0) + (s.stock.or ?? 0);
    const before = total();
    // hors tapis et sans créature : rien
    hs[0].hp = 0; s.tick++; tickCombat(s);
    expect(total()).toBe(before);
    expect(s.events.some((e) => e.type === 'convoiPille')).toBe(false);
    // sur le tapis : butin versé
    s.tapis.add(tkey(Math.floor(hs[1].x), Math.floor(hs[1].y)));
    const want = (hs[1].loot?.fer ?? 0) + (hs[1].loot?.or ?? 0);
    hs[1].hp = 0; s.tick++; tickCombat(s);
    expect(total()).toBe(before + want);
    expect(s.events.filter((e) => e.type === 'convoiPille')).toHaveLength(1);
    s.tapis.add(tkey(Math.floor(hs[2].x), Math.floor(hs[2].y)));
    hs[2].hp = 0; s.tick++; tickCombat(s);
    expect(s.events.filter((e) => e.type === 'convoiPille')).toHaveLength(1);
  });

  it('convoi : tué près d\'une créature, le butin est aussi récupéré', () => {
    const s = makeState(2);
    addPost(s, 60, 0); addPost(s, -60, 0);
    schedule(s, 'convoi');
    step(s, 100);
    const h = [...s.humans.values()][3];
    const id = s.nextId++;
    s.creatures.set(id, { id, type: 'rampant', x: h.x + 2, y: h.y, hp: 50, maxHp: 50, cooldown: 0, target: 0 });
    const before = (s.stock.fer ?? 0) + (s.stock.or ?? 0);
    const want = (h.loot?.fer ?? 0) + (h.loot?.or ?? 0);
    h.hp = 0; s.tick++; tickCombat(s);
    expect((s.stock.fer ?? 0) + (s.stock.or ?? 0)).toBe(before + want);
  });

  it('convoi : programmé seulement avec deux sites debout', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = makeState(seed); addPost(s, 60, 0);
      s.waves.number = 7; step(s, TPS); endWave(s);
      expect(s.waves.incident?.kind === 'convoi').toBe(false);
    }
  });

  it('largage : caisse annoncée, avant-poste de niveau 1 (vie 600) 20 s plus tard, hors tapis, au plus trois largués', () => {
    const s = makeState(3);
    addPost(s, 60, 0);
    schedule(s, 'largage');
    step(s, 100);
    const ev = s.events.find((e) => e.type === 'incident') as any;
    expect(ev.kind).toBe('largage');
    const dist = Math.hypot(ev.x - s.brain.x, ev.y - s.brain.y);
    expect(dist).toBeGreaterThanOrEqual(24);
    expect(dist).toBeLessThanOrEqual(46);
    const before = s.outposts.size;
    step(s, 20 * TPS - 1);
    expect(s.outposts.size).toBe(before);
    step(s, 1);
    expect(s.outposts.size).toBe(before + 1);
    const o = [...s.outposts.values()].find((p) => p.dropped) as Outpost;
    expect(o).toMatchObject({ kind: 'avant-poste', level: 1, hp: 600, maxHp: 600, x: ev.x, y: ev.y });
    // plafond : avec trois largués vivants, un nouveau largage n'est ni programmé ni produit
    for (let i = 0; i < 2; i++) { const id = s.nextId++; s.outposts.set(id, { ...o, id, x: o.x + 10 * (i + 1) }); }
    s.events = [];
    schedule(s, 'largage');
    step(s, 100);
    expect(s.events.some((e) => e.type === 'incident')).toBe(false);
  });

  it('largage : jamais sur le tapis ; abandonné si aucune tuile libre', () => {
    const s = makeState(3);
    addPost(s, 60, 0);
    // tout le Sol autour est couvert de tapis : rien ne tombe
    for (let x = -50; x <= 50; x++) for (let y = -50; y <= 50; y++) s.tapis.add(tkey(x, y));
    schedule(s, 'largage');
    step(s, 100);
    expect(s.events.some((e) => e.type === 'incident')).toBe(false);
    expect(s.waves.incident).toBeUndefined();
  });
});

describe('déterminisme', () => {
  it('deux parties identiques de 20 000 tics (assauts, doctrines, incidents) donnent la même sérialisation', () => {
    const run = (): string => {
      const s = makeState(21);
      addPost(s, 60, 0); addPost(s, -60, 8); addSegment(s, 6, 0); addSegment(s, 12, 4);
      s.waves.number = 3; s.waves.timer = 200;
      for (let i = 0; i < 20000; i++) { s.tick++; tickWaves(s); tickCombat(s); s.events.length = 0; s.fx.length = 0; s.brain.hp = 1500; }
      return serialize(s);
    };
    expect(run()).toBe(run());
  });
});
