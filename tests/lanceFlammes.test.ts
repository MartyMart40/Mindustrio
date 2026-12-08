// Lance-flammes humain : cône de flammes sur les créatures au sol (jamais les volants), braises, explosion du réservoir,
// apparition (planète 3 et plus, assaut avancé, plus probable quand les créatures sont groupées), déterminisme, sauvegarde.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: (s: any, key: number, dmg: number) => {
    const seg = s.segments.get(key);
    if (seg && (seg.hp -= dmg) <= 0) s.segments.delete(key);
  },
  rebuildDerived: () => {},
}));
vi.mock('../src/sim/organs', () => ({
  damageOrgan: (s: any, id: number, dmg: number) => {
    const o = s.organs.get(id);
    if (o && (o.hp -= dmg) <= 0) { s.organs.delete(id); s.organAt.delete((o.x + 32768) * 65536 + (o.y + 32768)); }
  },
  sectorRadius: () => 0,
}));
vi.mock('../src/sim/evolution', () => ({ damageBrain: (s: any, d: number) => { s.brain.hp -= d; } }));
vi.mock('../src/sim/world', async (importOriginal) => ({ ...(await importOriginal<object>()), nodeAt: () => null, terrainAt: () => 0 }));

import { BASE_MODS, HUMANS, LANCEFLAMMES, WAVES, humanHitsAir } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { concentration } from '../src/sim/lanceFlammes';
import { deserialize, serialize } from '../src/sim/save';
import { emptyStock } from '../src/sim/stock';
import type { CreatureId, GameState, Human, HumanId } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { tickWaves } from '../src/sim/waves';

const TIRET = /[\u2014\u2013]/;

function makeState(seed = 1): GameState {
  return {
    version: 1, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet: 3, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0, r: 1 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 20, phase: 'calme', timer: WAVES.firstDelay, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 3, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); s.events.length = 0; } }
/** Lance-flammes posé, immobile (sa cible est donnée à la main) : il ne fait que brûler. */
function lf(s: GameState, x: number, y: number, hp = 1e6): Human {
  const h = spawnHuman(s, 'lanceflammes', x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9; h.retarget = 1e9; h.cooldown = 0;
  return h;
}
function humain(s: GameState, type: HumanId, x: number, y: number, hp = 1e6): Human {
  const h = spawnHuman(s, type, x, y);
  h.hp = hp; h.maxHp = hp; h.ttl = 1e9; h.retarget = 1e9; h.cooldown = 1e9;
  return h;
}
function bete(s: GameState, type: CreatureId, x: number, y: number, hp = 1e5) {
  const c = spawnCreature(s, type, x, y);
  c.hp = hp; c.maxHp = hp; c.cooldown = 1e9;
  return c;
}
/** Le lance-flammes `h` vise `c` : cible déjà choisie, dans la portée. */
function viser(h: Human, c: { id: number }): void { h.target = { kind: 'creature', id: c.id }; }
const D = HUMANS.lanceflammes, L = LANCEFLAMMES;

describe('contenu', () => {
  it('fantassin lourd : lent, courte portée, fragile, ne touche pas les volants', () => {
    expect(D.role).toBe('lanceflammes');
    expect(D.flying).toBe(false);
    expect(D.speed).toBeLessThan(HUMANS.soldat.speed);
    expect(D.range).toBeLessThan(HUMANS.soldat.range);
    expect(D.hp).toBeLessThan(HUMANS.marcheur.hp);
    expect(D.hp).toBeGreaterThan(HUMANS.soldat.hp);
    expect(humanHitsAir(D)).toBe(false);
    expect(L.planete).toBe(3);
    expect(D.fromWave).toBeGreaterThanOrEqual(10);
  });
  it('textes sans tiret long ni demi-cadratin, apostrophes courbes', () => {
    expect(TIRET.test(D.desc ?? '')).toBe(false);
    expect(D.desc).not.toContain("'");
    expect(TIRET.test(D.name)).toBe(false);
  });
});

describe('cône de flammes', () => {
  it('brûle toutes les créatures au sol du cône, pas celles derrière, de côté ni hors de portée', () => {
    const s = makeState();
    const h = lf(s, 0, 0);
    const devant = bete(s, 'rampant', 2, 0), diag = bete(s, 'rampant', 2, 0.9), derriere = bete(s, 'rampant', -2, 0);
    const cote = bete(s, 'rampant', 0.3, 2.5), loin = bete(s, 'rampant', 5, 0);
    viser(h, devant);
    run(s, 1);
    const dmg = D.damage * L.creature;
    expect(devant.hp).toBeLessThan(1e5);
    expect(devant.hp).toBeGreaterThanOrEqual(1e5 - dmg - 1e-9);
    expect(diag.hp).toBeLessThan(1e5);
    expect(derriere.hp).toBe(1e5);
    expect(cote.hp).toBe(1e5);
    expect(loin.hp).toBe(1e5);
    expect(s.fx.some((f) => f.kind === 'flamme' && f.id === 'lanceflammes')).toBe(true);
  });
  it('ne touche jamais les volants, même en plein dans le cône', () => {
    const s = makeState();
    const h = lf(s, 0, 0);
    const sol = bete(s, 'rampant', 2, 0), aile = bete(s, 'libellule', 1.5, 0.1), mega = bete(s, 'leviathan', 2.2, 0);
    viser(h, sol);
    run(s, 60);
    expect(sol.hp).toBeLessThan(1e5);
    expect(aile.hp).toBe(1e5);
    expect(mega.hp).toBe(1e5);
    // un volant seul n'est pas non plus une cible
    const s2 = makeState();
    const h2 = lf(s2, 20, 20);
    h2.retarget = 1;
    const a2 = bete(s2, 'libellule', 21.5, 20);
    run(s2, 60);
    expect(a2.hp).toBe(1e5);
    expect(s2.braises).toBeUndefined();
  });
  it('une salve toutes les HumanDef.cooldown tics', () => {
    const s = makeState();
    const h = lf(s, 0, 0);
    const c = bete(s, 'rampant', 2, 0);
    viser(h, c);
    run(s, D.cooldown * 3);
    const dmg = D.damage * L.creature * (1 - L.bord * (2 / L.cone.portee));
    expect(1e5 - c.hp).toBeGreaterThanOrEqual(3 * dmg - 1);
    expect(1e5 - c.hp).toBeLessThan(3 * dmg + 4 * L.braise.dps * D.cooldown * 3 / TPS);
  });
});

describe('terrain en feu', () => {
  it('la salve enflamme le sol ; la braise brûle les créatures au sol qui y restent puis s\'éteint', () => {
    const s = makeState();
    const h = lf(s, 0, 0);
    const c = bete(s, 'rampant', 2, 0);
    viser(h, c);
    run(s, 1);
    expect(s.braises).toBeDefined();
    const b = s.braises![0];
    expect(b.ttl).toBeGreaterThan(0);
    // le lance-flammes se replie : on ne garde que la braise
    s.humans.delete(h.id);
    const rester = bete(s, 'rampant', b.x, b.y);
    const voler = bete(s, 'libellule', b.x, b.y);
    run(s, TPS);
    expect(rester.hp).toBeLessThan(1e5);
    expect(voler.hp).toBe(1e5);
    run(s, L.braise.ticks + 5);
    expect(s.braises).toBeUndefined();
  });
  it('les braises voisines fusionnent et leur nombre est plafonné', () => {
    const s = makeState();
    const h = lf(s, 0, 0);
    const c = bete(s, 'rampant', 2, 0);
    viser(h, c);
    run(s, D.cooldown * 10);
    expect(s.braises!.length).toBe(1);
    for (let i = 0; i < 100; i++) { const b = bete(s, 'rampant', 1000 + i * 3, 0); const q = lf(s, 998 + i * 3, 0); viser(q, b); }
    run(s, 2);
    expect(s.braises!.length).toBeLessThanOrEqual(L.braise.max);
  });
});

describe('réservoir', () => {
  it('à sa mort, le réservoir explose : créatures au sol et humains proches touchés, pas les volants ni les lointains', () => {
    const s = makeState();
    const h = lf(s, 0, 0, 1);
    h.cooldown = 1e9;
    const sol = bete(s, 'rampant', 1, 0), aile = bete(s, 'libellule', 1, 0.5), loin = bete(s, 'rampant', 6, 0);
    const proche = humain(s, 'soldat', -1, 0.5), drone = humain(s, 'drone', 0.5, -1), distant = humain(s, 'soldat', 8, 0);
    h.hp = 0; // il tombe
    run(s, 1);
    expect(s.humans.has(h.id)).toBe(false);
    expect(sol.hp).toBeLessThan(1e5 - L.reservoir.creatures / 2 + 1);
    expect(aile.hp).toBe(1e5);
    expect(loin.hp).toBe(1e5);
    expect(proche.hp).toBeLessThan(1e6);
    expect(drone.hp).toBe(1e6);
    expect(distant.hp).toBe(1e6);
    expect(s.stats.humansKilled).toBe(1);
  });
  it('l\'explosion déclenche celle d\'un lance-flammes voisin qu\'elle achève', () => {
    const s = makeState();
    const a = lf(s, 0, 0, 1), b = lf(s, 1, 0, 1);
    a.cooldown = b.cooldown = 1e9;
    const c = bete(s, 'rampant', 0.5, 0.5, 1e5);
    const loin = bete(s, 'rampant', 3.2, 0, 1e5); // à portée de B seulement
    a.hp = 0;
    run(s, 3);
    expect(s.humans.size).toBe(0);
    expect(loin.hp).toBeLessThan(1e5);
    expect(c.hp).toBeLessThan(1e5 - L.reservoir.creatures);
  });
  it('un lance-flammes qui se replie (temps écoulé) n\'explose pas', () => {
    const s = makeState();
    const h = lf(s, 0, 0);
    h.ttl = 1;
    const c = bete(s, 'rampant', 0.5, 0);
    run(s, 2);
    expect(s.humans.has(h.id)).toBe(false);
    expect(c.hp).toBe(1e5);
  });
  it('abîme un peu les structures voisines', () => {
    const s = makeState();
    const k = tkey(1, 0);
    s.segments.set(k, { x: 1, y: 0, parent: -1, hp: 100, maxHp: 100, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
    const h = lf(s, 0, 0, 1);
    h.cooldown = 1e9;
    h.hp = 0;
    run(s, 1);
    expect(s.segments.get(k)!.hp).toBe(100 - L.reservoir.structures);
  });
});

describe('apparition dans les assauts', () => {
  const compter = (planete: number, n: number, prep: (s: GameState) => void = () => {}): number => {
    let total = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = makeState(seed);
      s.planet = planete; prep(s);
      s.waves.number = n; s.waves.phase = 'calme'; s.waves.timer = 1; s.waves.drawnFor = n; s.waves.mixSeed = seed * 7919;
      s.tick++; tickWaves(s);
      total += s.waves.queue.filter((t) => t === 'lanceflammes').length;
    }
    return total;
  };
  const avec = (prep: (s: GameState) => void): GameState => { const s = makeState(); prep(s); return s; };
  it('jamais avant la planète 3, jamais avant son assaut', () => {
    for (const p of [1, 2]) for (const n of [14, 20, 30, 40]) expect(compter(p, n)).toBe(0);
    for (let n = 1; n < D.fromWave; n++) expect(compter(3, n)).toBe(0);
  });
  it('dès la planète 3 et un assaut avancé, il fait partie des vagues', () => {
    expect(compter(3, 24)).toBeGreaterThan(0);
    expect(compter(4, 30)).toBeGreaterThan(0);
  });
  it('plus probable quand les créatures sont groupées', () => {
    const grouper = (s: GameState): void => { for (let i = 0; i < 40; i++) bete(s, 'rampant', 5 + (i % 5) * 0.4, 5 + Math.floor(i / 5) * 0.4); };
    const eparpiller = (s: GameState): void => { for (let i = 0; i < 40; i++) bete(s, 'rampant', 5 + i * 9, 5 + (i % 3) * 20); };
    expect(concentration(avec(grouper))).toBeGreaterThan(0);
    expect(concentration(avec(eparpiller))).toBe(0);
    expect(compter(3, 24, grouper)).toBeGreaterThan(compter(3, 24, eparpiller));
  });
  it('déterministe : même état, même file', () => {
    const file = (): string => {
      const s = makeState(5);
      s.waves.number = 25; s.waves.phase = 'calme'; s.waves.timer = 1; s.waves.drawnFor = 25; s.waves.mixSeed = 99;
      s.tick++; tickWaves(s);
      return s.waves.queue.join(',');
    };
    expect(file()).toBe(file());
  });
});

describe('déterminisme et sauvegarde', () => {
  function scene(): GameState {
    const s = makeState(3);
    for (let i = 0; i < 4; i++) {
      const h = lf(s, 20 + i * 3, 20, 60);
      h.retarget = 1;
    }
    for (let i = 0; i < 20; i++) bete(s, i % 4 === 0 ? 'libellule' : 'rampant', 21.5 + (i % 7) * 1.2, 19 + (i % 5) * 0.5, 400);
    return s;
  }
  it('même scène, même état final, braises comprises', () => {
    const jouer = (): string => { const s = scene(); run(s, 12 * TPS); return serialize(s); };
    expect(jouer()).toBe(jouer());
  });
  it('aller-retour avec des braises ; la partie rechargée continue comme l\'originale', () => {
    const brut = scene();
    run(brut, 40);
    expect(brut.braises?.length ?? 0).toBeGreaterThan(0);
    // (un premier rechargement complète l'état minimal du test : sites, paliers...)
    const s = deserialize(serialize(brut));
    const txt = serialize(s);
    const r = deserialize(txt);
    expect(r.braises).toEqual(brut.braises);
    expect(serialize(r)).toBe(txt);
    run(s, 120); run(r, 120);
    expect(serialize(r)).toBe(serialize(s));
  });
  it('une ancienne sauvegarde (sans braises) se recharge ; les braises abîmées sont écartées', () => {
    const s = scene();
    const o = JSON.parse(serialize(s));
    expect(o.braises).toBeUndefined();
    expect(deserialize(JSON.stringify(o)).braises).toBeUndefined();
    o.braises = [{ x: 'a', y: 1, r: 1, ttl: 3, max: 4 }, { x: 2, y: 1, r: 1.1, ttl: 30, max: 90 }];
    expect(deserialize(JSON.stringify(o)).braises).toHaveLength(1);
    o.braises = 'abîmé';
    expect(deserialize(JSON.stringify(o)).braises).toBeUndefined();
  });
});
