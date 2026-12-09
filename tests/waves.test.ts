import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({ isBrainTile: () => false, damageSegment: () => {} }));
vi.mock('../src/sim/organs', () => ({ damageOrgan: () => {} }));
vi.mock('../src/sim/evolution', () => ({ damageBrain: (s: any, d: number) => { s.brain.hp -= d; } }));
vi.mock('../src/sim/world', () => ({ nodeAt: () => null }));

import { BASE_MODS, HUMANS, ORGANS, WAVES } from '../src/content/content';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId, OrganId, Segment } from '../src/sim/types';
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
function addSegment(s: GameState, x: number, y: number, rooted: boolean, connected = true): Segment {
  const seg: Segment = { x, y, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted, absorbTimer: 0, connected, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number): void {
  const id = s.nextId++;
  s.organs.set(id, { id, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 });
  s.organAt.set(tkey(x, y), id);
}
const step = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickWaves(s); } };
const cost = (q: HumanId[]): number => q.reduce((a, t) => a + HUMANS[t].cost, 0);
/** Lance l'assaut numéro n tout de suite et renvoie sa file. */
function startWave(s: GameState, n: number): HumanId[] {
  s.waves.number = n; s.waves.phase = 'calme'; s.waves.timer = 1;
  step(s);
  return [...s.waves.queue];
}

describe('alerte', () => {
  it('monte avec les segments enracinés reliés, les organes, le stade, le temps', () => {
    const s = makeState();
    expect(computeAlerte(s)).toBe(0);
    addSegment(s, 3, 0, false);
    expect(computeAlerte(s)).toBe(0);
    addSegment(s, 4, 0, true);
    addSegment(s, 5, 0, true);
    addSegment(s, 6, 0, true, false); // coupé : ne compte pas
    expect(computeAlerte(s)).toBe(2 * WAVES.alerte.perRooted);
    const before = computeAlerte(s);
    addOrgan(s, 'epine', 2, 2);
    s.evo.stage = 2; s.evo.done.push('stade2'); s.evo.levels.m_flux = 2;
    s.stats.outpostsDestroyed = 1;
    s.tick = 60 * TPS;
    const a = WAVES.alerte;
    expect(computeAlerte(s)).toBeCloseTo(before + a.perOrgan + a.perStage + 3 * a.perEvolution + a.perOutpostKilled + a.perMinute, 6);
  });
  it('est recalculée toutes les 30 tics dans state.waves.alerte, et computeAlerte est pur', () => {
    const s = makeState();
    addSegment(s, 4, 0, true);
    const snap = JSON.stringify(s.waves) + s.rng;
    computeAlerte(s);
    expect(JSON.stringify(s.waves) + s.rng).toBe(snap);
    step(s, 29);
    expect(s.waves.alerte).toBe(0);
    step(s, 1);
    expect(s.waves.alerte).toBeGreaterThan(0);
  });
});

describe('assauts', () => {
  it('le budget et la taille des assauts croissent', () => {
    const q1 = startWave(makeState(), 1);
    const q2 = startWave(makeState(), 2);
    const q5 = startWave(makeState(), 5);
    expect(q1.length).toBe(Math.floor((WAVES.budgetBase + WAVES.budgetPerWave) * Math.min(1, WAVES.rampStart + WAVES.rampPerWave)));
    expect(q1.every((t) => t === 'soldat')).toBe(true);
    expect(q2.length).toBeGreaterThan(q1.length);
    expect(cost(q5)).toBeGreaterThan(cost(q2));
    // l'alerte augmente le budget
    const s = makeState();
    for (let i = 0; i < 40; i++) addSegment(s, 3 + i, 0, true);
    expect(cost(startWave(s, 2))).toBeGreaterThan(cost(q2));
    // assaut de boss
    expect(cost(startWave(makeState(), 20))).toBeGreaterThan(1.15 * cost(startWave(makeState(), 19))); // (BOSS.budgetDizaine)
    // l'assaut 10 n'a plus de boss : son budget n'est pas doublé
    const p2 = (n: number): HumanId[] => { const t = makeState(); t.planet = 2; return startWave(t, n); }; // (planète 1 : la foule de fin de planète grossit de l’assaut 8 à 11)
    expect(cost(p2(10))).toBeLessThan(1.3 * cost(p2(9)));
    // jamais de type avant son assaut
    for (let n = 1; n < 12; n++) for (const t of startWave(makeState(n), n)) expect(HUMANS[t].fromWave).toBeLessThanOrEqual(n);
  });
  it('le nombre plutôt que la robustesse : les lourds ne pèsent que 30 % du budget de base, les légers grossissent avec la foule, jamais plus de 300 par assaut', () => {
    const lourd = (q: HumanId[]): number => q.filter((t) => HUMANS[t].cost >= WAVES.foule.lourdCout && HUMANS[t].cost > 0 && t !== 'titan').reduce((a, t) => a + HUMANS[t].cost, 0);
    const nbLegers = (q: HumanId[]): number => q.filter((t) => HUMANS[t].cost > 0 && HUMANS[t].cost < WAVES.foule.lourdCout).length;
    for (const n of [12, 14, 18]) {
      for (const planet of [1, 5]) {
        const s = makeState(n); s.planet = planet;
        const q = startWave(s, n);
        expect(q.filter((t) => t !== 'titan' && HUMANS[t].cost > 0).length).toBeLessThanOrEqual(300);
        // part lourde : au plus lourdPart du budget total (la doctrine tirée par défaut est « standard » : état sans tirage)
        expect(lourd(q)).toBeLessThanOrEqual(cost(q) * WAVES.foule.lourdPart + 14);
      }
    }
    // même alerte, plus de planète : plus de légers (foule) et au plus le même nombre de lourds par part de budget
    const s1 = makeState(3); const s5 = makeState(3); s5.planet = 5;
    expect(nbLegers(startWave(s5, 7))).toBeGreaterThan(1.5 * nbLegers(startWave(s1, 7))); // (le budget des lourds ne bouge pas : seuls les légers suivent la foule ; les légers tirés sont aussi plus chers quand le budget grossit)
    // le nombre d'humains par assaut croît avec le numéro d'assaut
    const sa = makeState(3), sb = makeState(3);
    expect(startWave(sb, 25).length).toBeGreaterThan(startWave(sa, 10).length);
  });
  it('plafond de vivants : la file attend sous vivantsMax, et la cadence se resserre avec la taille de la file', () => {
    const s = makeState(2); s.planet = 5;
    startWave(s, 40);
    expect(s.waves.queue.length).toBeGreaterThan(200);
    expect(s.waves.cadence).toBeLessThan(WAVES.spawnEvery);
    expect(s.waves.cadence).toBeGreaterThanOrEqual(WAVES.foule.minEvery);
    // une petite file garde la cadence d'avant
    const p = makeState(2); startWave(p, 2);
    expect(p.waves.cadence).toBe(WAVES.spawnEvery);
  });
  it("s'adapte à la défense : parois → incinérateurs, épines → drones", () => {
    const count = (prep: (s: GameState) => void, type: HumanId): number => {
      let n = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const s = makeState(seed); prep(s);
        n += startWave(s, 12).filter((t) => t === type).length;
      }
      return n;
    };
    // même nombre d'organes (donc même alerte) dans les deux cas
    const digesteurs = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'digesteur', i, 5); };
    const parois = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'paroi', i, 5); };
    const epines = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'epine', i, 5); };
    expect(count(parois, 'incinerateur')).toBeGreaterThan(count(digesteurs, 'incinerateur') * 1.3);
    expect(count(epines, 'drone')).toBeGreaterThan(count(digesteurs, 'drone') * 1.3);
  });
  it('les unités apparaissent au-delà de l’infestation, dans la direction annoncée', () => {
    const s = makeState();
    for (let i = 2; i <= 20; i++) addSegment(s, i, 0, false);
    addSegment(s, 60, 0, false, false); // coupé : ignoré
    s.waves.timer = 3;
    step(s, 2);
    expect(s.waves.phase).toBe('calme');
    step(s, 1);
    expect(s.waves.phase).toBe('assaut');
    expect(s.events).toContainEqual({ type: 'assautDebut', number: 1 });
    const total = s.waves.queue.length;
    step(s, 1);
    expect(s.humans.size).toBe(1);
    step(s, WAVES.spawnEvery * total);
    expect(s.humans.size).toBe(total);
    expect(s.waves.queue.length).toBe(0);
    for (const h of s.humans.values()) {
      expect(h.x).toBeCloseTo(0.5 + 20 + WAVES.spawnMargin, 6);
      expect(Math.abs(h.y - 0.5)).toBeLessThanOrEqual(8);
    }
  });
  it("l'assaut se termine et le répit redémarre", () => {
    const s = makeState();
    s.waves.timer = 1;
    step(s, 1);
    const total = s.waves.queue.length;
    step(s, 1 + WAVES.spawnEvery * total);
    expect(s.waves.phase).toBe('assaut'); // des humains sont encore en vie
    s.humans.clear();
    step(s, 1);
    expect(s.waves.phase).toBe('calme');
    expect(s.waves.timer).toBe(WAVES.calm);
    expect(s.waves.number).toBe(2);
    expect(s.waves.dir).toBeGreaterThanOrEqual(0);
    expect(s.waves.dir).toBeLessThan(Math.PI * 2);
    expect(s.events).toContainEqual({ type: 'assautFin', number: 1 });
    const dir = s.waves.dir;
    step(s, WAVES.calm - 1);
    expect(s.waves.phase).toBe('calme');
    expect(s.waves.dir).toBe(dir); // annoncée pendant tout le répit
    step(s, 1);
    expect(s.waves.phase).toBe('assaut');
  });
  it('se termine après 90 s même si des humains survivent', () => {
    const s = makeState();
    s.waves.timer = 1;
    step(s, 1);
    step(s, 1 + WAVES.spawnEvery * s.waves.queue.length);
    expect(s.humans.size).toBeGreaterThan(0);
    step(s, 90 * TPS - 20);
    expect(s.waves.phase).toBe('assaut');
    step(s, 25);
    expect(s.waves.phase).toBe('calme');
  });
  it("previewWave est pur et annonce l'assaut qui vient", () => {
    const s = makeState(42);
    s.waves.number = 9;
    const snap = JSON.stringify(s.waves) + '|' + s.rng;
    const p = previewWave(s);
    expect(JSON.stringify(s.waves) + '|' + s.rng).toBe(snap);
    expect(previewWave(s)).toEqual(p);
    const q = startWave(s, 9);
    const real = {} as Record<HumanId, number>;
    for (const t of Object.keys(HUMANS) as HumanId[]) real[t] = 0;
    for (const t of q) real[t]++;
    const { etaSeconds, doctrine: _d, sources: _s, ...units } = p;
    expect(units).toEqual(real);
    expect(etaSeconds).toBeGreaterThanOrEqual(0);
  });
  it('assauts de boss : floor(n / 10) - 1 titans puis le boss en fin de file, hors budget, jamais ailleurs', () => {
    const count = (q: HumanId[], t: HumanId = 'titan'): number => q.filter((x) => x === t).length;
    const q10 = startWave(makeState(), 10);
    expect(count(q10)).toBe(0);
    expect(q10).not.toContain('mecha'); // l'assaut 10 est ordinaire
    const stade4 = makeState(); stade4.evo.stage = 4; stade4.planet = 3; // (planète 3 : pas de Moissonneuse à l'assaut 11)
    const q11 = startWave(stade4, 17); // (l'Excavatrice-pilleuse tient l'assaut 12, le Croiseur le 15 : premier assaut libre, le 17)
    expect(count(q11)).toBe(0);
    expect(q11[q11.length - 1]).toBe('mecha'); // le premier Mécha anticipé, une fois le stade 4 atteint
    const q20 = startWave(makeState(), 20);
    expect(count(q20)).toBe(1);
    expect(q20.slice(-2)).toEqual(['titan', 'croiseur']);
    expect(q20.slice(0, -2)).not.toContain('titan');
    const q30 = startWave(makeState(), 30);
    expect(count(q30)).toBe(2);
    expect(q30.slice(-3)).toEqual(['titan', 'titan', 'mecha']);
    // hors budget : le reste de la file est le même tirage que sans boss
    const rest = q11.slice(0, -1);
    const ordinaire = makeState(); ordinaire.planet = 3;
    expect(cost(rest)).toBeGreaterThan(1.1 * cost(startWave(ordinaire, 11))); // (BOSS.mecha.budget)
    // jamais dans le tirage ordinaire, même avec un budget énorme
    for (const n of [9, 11, 14, 16, 19, 21, 25, 39]) {
      const s = makeState(n);
      for (let i = 0; i < 400; i++) addSegment(s, 3 + i, 0, true);
      const q = startWave(s, n);
      expect(count(q) + count(q, 'mecha') + count(q, 'croiseur'), 'assaut ' + n).toBe(0);
    }
  });
  it('previewWave montre le titan et le boss du prochain assaut de boss', () => {
    const s = makeState(7);
    s.waves.number = 20;
    expect(previewWave(s).titan).toBe(1);
    expect(previewWave(s).croiseur).toBe(1);
    expect(previewWave(s).mecha).toBe(0);
    s.waves.number = 19;
    expect(previewWave(s).titan).toBe(0);
    expect(previewWave(s).croiseur).toBe(0);
    // pendant l'assaut 19, le prochain est le 20
    s.waves.phase = 'assaut';
    expect(previewWave(s).titan).toBe(1);
    expect(previewWave(s).croiseur).toBe(1);
    s.planet = 3; // (planète 3 : pas de Moissonneuse à l'assaut 11)
    s.waves.number = 9; s.waves.phase = 'calme';
    expect(previewWave(s).mecha).toBe(0);
    s.waves.number = 16; s.waves.phase = 'assaut'; s.evo.stage = 3; // le prochain est le 17 (premier assaut libre après l'Excavatrice 12 et le Croiseur 15), avant le stade 4 : pas de Mécha
    expect(previewWave(s).mecha).toBe(0);
    s.evo.stage = 4;
    expect(previewWave(s).mecha).toBe(1);
    expect(previewWave(s).titan).toBe(0);
  });
  it('déterminisme', () => {
    const play = (): string => {
      const s = makeState(5);
      for (let i = 2; i < 12; i++) addSegment(s, i, 0, i % 2 === 0);
      s.waves.timer = 10;
      for (let i = 0; i < 4000; i++) { step(s, 1); if (i % 700 === 0) s.humans.clear(); }
      return JSON.stringify([s.waves, [...s.humans], s.rng, s.nextId, s.events]);
    };
    expect(play()).toBe(play());
  });
});

describe('nouvelles unités (sim-01)', () => {
  const NEW: HumanId[] = ['eclaireur', 'sapeur', 'artilleur', 'barge'];
  it("n'apparaissent jamais avant leur assaut, et apparaissent aux assauts 15 à 30", () => {
    for (let i = 0; i < 200; i++) {
      const n = 1 + (i % 16);
      for (const t of startWave(makeState(i + 1), n)) expect(HUMANS[t].fromWave).toBeLessThanOrEqual(n);
    }
    const seen = new Map<HumanId, number>();
    for (let i = 0; i < 50; i++) {
      const s = makeState(1000 + i);
      for (let k = 0; k < 10; k++) addOrgan(s, 'epine', k, 5);
      for (const t of startWave(s, 15 + (i % 16))) seen.set(t, (seen.get(t) ?? 0) + 1);
    }
    for (const t of NEW) expect(seen.get(t) ?? 0).toBeGreaterThan(0);
  });
  it("s'adaptent : parois → sapeurs, défenses au sol → artilleurs, grand réseau → éclaireurs, aiguillons → moins de barges", () => {
    const count = (prep: (s: GameState) => void, type: HumanId): number => {
      let n = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const s = makeState(seed); prep(s);
        n += startWave(s, 30).filter((t) => t === type).length; // assaut 30 (et non 16) : les lourds (artilleurs, barges) ne tirent que sur 30 % du budget, il en faut assez pour que le tirage pèse
      }
      return n;
    };
    const digesteurs = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'digesteur', i, 5); };
    const parois = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'paroi', i, 5); };
    const epines = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'epine', i, 5); };
    const aiguillons = (s: GameState) => { for (let i = 0; i < 30; i++) addOrgan(s, 'aiguillon', i, 5); };
    expect(count(parois, 'sapeur')).toBeGreaterThan(count(digesteurs, 'sapeur') * 1.3);
    expect(count(epines, 'artilleur')).toBeGreaterThan(count(digesteurs, 'artilleur') * 1.3);
    expect(count(digesteurs, 'barge')).toBeGreaterThan(count(aiguillons, 'barge') * 1.5);
    // même alerte : des segments reliés mais non enracinés ne la changent pas
    const reseau = (s: GameState) => { for (let i = 0; i < 900; i++) addSegment(s, i % 30, 10 + Math.floor(i / 30), false); };
    const petit = (s: GameState) => { for (let i = 0; i < 100; i++) addSegment(s, i % 30, 10 + Math.floor(i / 30), false); };
    expect(count(reseau, 'eclaireur')).toBeGreaterThan(count(petit, 'eclaireur') * 1.3);
  });
  it('previewWave compte tous les types de HUMANS', () => {
    const p = previewWave(makeState(3));
    for (const t of Object.keys(HUMANS) as HumanId[]) expect(typeof p[t]).toBe('number');
  });
});

describe('assauts depuis les bastions', () => {
  const bastion = (s: GameState, id: number, x: number, y: number) =>
    s.outposts.set(id, { id, x, y, hp: 100, maxHp: 100, cooldown: 0, spawnTimer: 0, level: 1, kind: 'bastion' } as any);

  it("annonce un bastion debout, fait sortir les humains de là, et change quand il tombe", () => {
    const s = makeState();
    bastion(s, 10, 80, 0); bastion(s, 11, 0, 100);
    s.waves.timer = 100;
    for (let i = 0; i < TPS * 2; i++) { s.tick++; tickWaves(s); }
    expect(s.waves.src).toBe(10);
    expect(Math.abs(s.waves.dir)).toBeLessThan(0.01); // à l'est
    s.waves.timer = 1;
    for (let i = 0; i < TPS * 3; i++) { s.tick++; tickWaves(s); }
    expect(s.humans.size).toBeGreaterThan(0);
    for (const h of s.humans.values()) expect(Math.hypot(h.x - 80.5, h.y - 0.5)).toBeLessThan(5);
    // le bastion est détruit pendant le répit suivant : l'autre prend le relais
    s.outposts.delete(10);
    s.waves.phase = 'calme'; s.waves.timer = 1e6; s.waves.queue = [];
    for (let i = 0; i < TPS * 2; i++) { s.tick++; tickWaves(s); }
    expect(s.waves.src).toBe(11);
    expect(Math.abs(s.waves.dir - Math.PI / 2)).toBeLessThan(0.01);
  });

  it("sans aucun site, la direction reste aléatoire comme avant", () => {
    const s = makeState();
    s.waves.timer = 1;
    for (let i = 0; i < TPS * 3; i++) { s.tick++; tickWaves(s); }
    expect(s.waves.src ?? 0).toBe(0);
    expect(s.humans.size).toBeGreaterThan(0);
  });
});
