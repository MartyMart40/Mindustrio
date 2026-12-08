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
  sectorRadius: (_s: unknown, t: string) => (t === 'nodule' ? 7 : 0),
}));
vi.mock('../src/sim/evolution', () => ({
  damageBrain: (s: any, dmg: number) => { s.brain.hp -= dmg; },
}));
vi.mock('../src/sim/world', () => ({}));

import { BASE_MODS, BRAIN, CONQUEST, CORPSE_BIOMASS, CORPSE_REACH, HUMANS, ORGANS, OUTPOST, TACTICS, WAVES } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId, Organ, OrganId, Outpost, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { meilleurParOp } from './_chrono';

export function makeState(seed = 1): GameState {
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
    evo: { stage: 1, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}
function addOrgan(s: GameState, type: OrganId, x: number, y: number, over: Partial<Organ> = {}): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0, ...over };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function addSegment(s: GameState, x: number, y: number): Segment {
  const seg: Segment = { x, y, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}
function addOutpost(s: GameState, x: number, y: number, level = 1): Outpost {
  const o: Outpost = { id: s.nextId++, x, y, hp: 20, maxHp: 20, cooldown: 0, spawnTimer: 100000, level };
  s.outposts.set(o.id, o);
  return o;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}

describe('organes de défense', () => {
  it('un nodule fouette tout seul ce qui entre dans son secteur, sans munition', () => {
    const s = makeState();
    s.stock.biomasse = 0;
    addOrgan(s, 'nodule', 40, 0, { hp: 1e9 });
    const dans = spawnHuman(s, 'soldat', 44.5, 0.5);
    const dehors = spawnHuman(s, 'soldat', 60.5, 0.5);
    dans.hp = 1000; dehors.hp = 1000;
    run(s, 60);
    expect(dans.hp).toBeLessThan(1000);
    expect(dehors.hp).toBe(1000);
  });
  it('les organes à portée protègent un tentacule attaqué loin du cerveau', () => {
    const s = makeState();
    s.stock.biomasse = 100;
    for (let x = 30; x <= 40; x++) addSegment(s, x, 0);
    addOrgan(s, 'epine', 36, 3);
    const h = spawnHuman(s, 'incinerateur', 40.5, 1.5); // il ronge le bout de ligne
    run(s, 10);
    expect(h.target?.kind).toBe('segment');
    run(s, 200);
    expect(s.humans.size).toBe(0);
    expect(s.segments.size).toBeGreaterThanOrEqual(6); // quelques segments perdus, pas toute la ligne
  });
  it('une épine tue un soldat à portée et consomme de la biomasse', () => {
    const s = makeState();
    s.stock.biomasse = 10;
    addOrgan(s, 'epine', 40, 0);
    spawnHuman(s, 'soldat', 44.5, 0.5);
    run(s, 120);
    expect(s.humans.size).toBe(0);
    expect(s.stats.humansKilled).toBe(1);
    expect(s.stock.biomasse).toBeLessThan(10);
    expect(s.stock.biomasse).toBeCloseTo(10 - 4 * 0.15, 5); // 35 pv, 9 par dard
    expect(s.fx.some((f) => f.kind === 'mort')).toBe(true);
  });
  it('ne tire pas sans stock, ni déconnectée, ni en construction', () => {
    for (const over of [{}, { connected: false }, { building: 10 }] as Partial<Organ>[]) {
      const s = makeState();
      s.stock.biomasse = Object.keys(over).length ? 10 : 0;
      addOrgan(s, 'epine', 40, 0, { hp: 1e9, ...over });
      const h = spawnHuman(s, 'soldat', 44.5, 0.5);
      run(s, 60);
      expect(h.hp).toBe(HUMANS.soldat.hp);
    }
  });
  it("une épine n'atteint pas un drone, un aiguillon oui", () => {
    const s = makeState();
    s.stock.biomasse = 10;
    addOrgan(s, 'epine', 40, 0, { hp: 1e9 });
    const d = spawnHuman(s, 'drone', 43.5, 0.5);
    run(s, 60);
    expect(d.hp).toBe(HUMANS.drone.hp);
    expect(s.stock.biomasse).toBe(10);

    const s2 = makeState();
    s2.stock.biomasse = 10;
    addOrgan(s2, 'aiguillon', 40, 0, { hp: 1e9 });
    const d2 = spawnHuman(s2, 'drone', 43.5, 0.5);
    const sol = spawnHuman(s2, 'soldat', 43.5, 1.5);
    run(s2, 60);
    expect(d2.hp).toBeLessThanOrEqual(0);
    expect(s2.humans.has(d2.id)).toBe(false);
    expect(sol.hp).toBe(HUMANS.soldat.hp);
  });
  it("le cracheur touche tout un groupe au sol", () => {
    const s = makeState();
    s.stock.methane = 5;
    addOrgan(s, 'cracheur', 40, 0, { hp: 1e9 });
    const a = spawnHuman(s, 'marcheur', 46.5, 0.5);
    const b = spawnHuman(s, 'marcheur', 47.5, 0.5);
    run(s, 1);
    expect(a.hp).toBe(HUMANS.marcheur.hp - 22);
    expect(b.hp).toBe(HUMANS.marcheur.hp - 22);
    expect(s.stock.methane).toBe(4.5);
    expect(s.fx[0].kind).toBe('acide');
  });
});

describe('portée et titan', () => {
  it('dards effilés : organRange allonge la portée des organes de défense', () => {
    const shoots = (range: number): boolean => {
      const s = makeState();
      s.stock.biomasse = 10;
      s.evo.mods.organRange = range;
      addOrgan(s, 'epine', 40, 0);
      const h = spawnHuman(s, 'soldat', 40.5 + (ORGANS.epine.range as number) + 0.8, 0.5);
      h.cooldown = 1e9; h.retarget = 1e9; // immobile et inoffensif le temps du test
      const hp = h.hp;
      const x = h.x;
      run(s, 3);
      expect(h.x).toBeLessThanOrEqual(x);
      return h.hp < hp;
    };
    expect(shoots(1)).toBe(false);
    expect(shoots(1.2)).toBe(true);
  });
  it('un titan encaisse 4500 points de vie puis meurt comme les autres', () => {
    const s = makeState();
    s.stock.biomasse = 1000;
    for (let i = 0; i < 12; i++) addOrgan(s, 'epine', 38 + (i % 4), -1 + Math.floor(i / 4));
    const h = spawnHuman(s, 'titan', 43.5, 0.5);
    expect(h.hp).toBe(HUMANS.titan.hp);
    expect(h.maxHp).toBe(4500);
    run(s, 30);
    expect(h.hp).toBeLessThan(4500);
    expect(s.humans.size).toBe(1);
    h.hp = 5;
    run(s, 60);
    expect(s.humans.size).toBe(0);
    expect(s.stats.humansKilled).toBe(1);
  });
  it('un titan abat un organe en quelques coups et entame le cerveau', () => {
    const s = makeState();
    const o = addOrgan(s, 'epine', 5, 0);
    const h = spawnHuman(s, 'titan', 9.5, 0.5);
    run(s, 400);
    expect(s.organs.has(o.id)).toBe(false);
    run(s, 1200);
    expect(s.brain.hp).toBeLessThan(1500);
    expect(h.hp).toBeGreaterThan(0);
  });
});

describe('cerveau agrandi', () => {
  it('le fouet porte plus loin avec le stade', () => {
    const hit = (stage: number): boolean => {
      const s = makeState();
      s.evo.stage = stage;
      const h = spawnHuman(s, 'marcheur', 0.5 + BRAIN.sizes[1].lash + 1, 0.5);
      h.cooldown = 1e9; h.retarget = 1e9;
      const hp = h.hp;
      run(s, 6);
      return h.hp < hp;
    };
    expect(hit(1)).toBe(false);
    expect(hit(2)).toBe(true);
  });
  it('les humains visent le bord du cerveau agrandi', () => {
    const s = makeState();
    s.brain.r = 3;
    s.evo.stage = 3;
    const h = spawnHuman(s, 'soldat', 3.5 + HUMANS.soldat.range + 0.4, 0.5);
    run(s, 40);
    // à portée du bord (x = 4), bien avant d'être à portée du centre
    expect(s.brain.hp).toBeLessThan(1500);
    expect(h.x).toBeGreaterThan(4);
  });
});

describe('dépouilles', () => {
  it('un humain tué sur le tapis vivant rend de la biomasse, pas ailleurs', () => {
    const kill = (onTapis: boolean): number => {
      const s = makeState();
      if (onTapis) s.tapis.add(tkey(44, 0));
      const h = spawnHuman(s, 'marcheur', 44.5, 0.5);
      h.hp = 0;
      run(s, 1);
      expect(s.humans.size).toBe(0);
      return s.stock.biomasse;
    };
    expect(kill(false)).toBe(0);
    expect(kill(true)).toBe(HUMANS.marcheur.cost * CORPSE_BIOMASS);
  });
});

describe('repli et dépouilles à portée', () => {
  it('un humain qui survit à son temps d\'assaut se replie : ni tué, ni dépouille', () => {
    const s = makeState();
    s.tapis.add(tkey(60, 0));
    const h = spawnHuman(s, 'soldat', 60.5, 0.5);
    // le séjour s'ajoute au temps de marche jusqu'au cerveau
    expect(h.ttl).toBe(WAVES.stayTicks + Math.round(Math.hypot(60.5, 0.5) / HUMANS.soldat.speed * TPS));
    expect(spawnHuman(s, 'titan', 90.5, 0.5).ttl).toBeGreaterThan(WAVES.titanStayTicks);
    h.ttl = 3;
    run(s, 2);
    expect(s.humans.has(h.id)).toBe(true);
    run(s, 1);
    expect(s.humans.has(h.id)).toBe(false);
    expect(s.stats.humansKilled).toBe(0);
    expect(s.stock.biomasse).toBe(0);
    // une ancienne sauvegarde sans ce champ reçoit la durée par défaut
    const old = spawnHuman(s, 'soldat', 70.5, 0.5);
    delete old.ttl;
    run(s, 1);
    expect(old.ttl).toBe(WAVES.stayTicks - 1);
  });
  it('une dépouille est digérée si elle tombe à moins de CORPSE_REACH tuiles du tapis', () => {
    const kill = (x: number): number => {
      const s = makeState();
      s.tapis.add(tkey(44, 0));
      spawnHuman(s, 'marcheur', x + 0.5, 0.5).hp = 0;
      run(s, 1);
      return s.stock.biomasse;
    };
    expect(kill(44 + CORPSE_REACH)).toBe(HUMANS.marcheur.cost * CORPSE_BIOMASS);
    expect(kill(44 + 2)).toBe(HUMANS.marcheur.cost * CORPSE_BIOMASS);
    expect(kill(44 + CORPSE_REACH + 3)).toBe(0);
  });
});

describe('humains', () => {
  it("un soldat marche vers le cerveau et l'endommage", () => {
    const s = makeState();
    const h = spawnHuman(s, 'soldat', 15.5, 0.5); h.hp = 1e6;
    run(s, 30);
    expect(h.x).toBeCloseTo(15.5 - HUMANS.soldat.speed, 3);
    run(s, 400);
    expect(s.brain.hp).toBeLessThan(s.brain.maxHp);
    expect(h.target).toEqual({ kind: 'cerveau' });
    expect(s.fx.some((f) => f.humain)).toBe(true);
  });
  it('un humain attaque le segment sur son chemin', () => {
    const s = makeState();
    addSegment(s, 20, 0);
    spawnHuman(s, 'soldat', 30.5, 0.5);
    run(s, 400);
    expect(s.segments.size).toBe(0);
  });
  it('une paroi bloque un soldat mais pas un drone', () => {
    const s = makeState();
    for (let y = -40; y <= 40; y++) addOrgan(s, 'paroi', 10, y, { hp: 1e9 });
    const wallHp = [...s.organs.values()].reduce((a, o) => a + o.hp, 0);
    const sol = spawnHuman(s, 'incinerateur', 20.5, 0.5);
    const dr = spawnHuman(s, 'drone', 20.5, 3.5);
    for (const h of [sol, dr]) h.hp = 1e9;
    run(s, 600);
    expect(sol.x).toBeGreaterThanOrEqual(11);
    expect([...s.organs.values()].reduce((a, o) => a + o.hp, 0)).toBeLessThan(wallHp);
    expect(sol.target?.kind).toBe('organe');

    // drone seul, paroi hors de vue des cibles : il passe par-dessus
    const s2 = makeState();
    addOrgan(s2, 'paroi', 10, 0, { hp: 1e9 });
    const d2 = spawnHuman(s2, 'drone', 12.5, 0.5);
    d2.retarget = 1e9; // ne cherche pas de cible : vol en ligne droite vers le cerveau
    const s3 = makeState();
    addOrgan(s3, 'paroi', 10, 0, { hp: 1e9 });
    const g3 = spawnHuman(s3, 'soldat', 12.5, 0.5);
    g3.retarget = 1e9;
    run(s2, 60); run(s3, 60);
    expect(d2.x).toBeLessThan(10);
    expect(g3.x).toBeGreaterThanOrEqual(11);
    expect(g3.target).toEqual({ kind: 'organe', id: [...s3.organs.keys()][0] });
  });
  it("les humains ne s'empilent pas au même point", () => {
    const s = makeState();
    const a = spawnHuman(s, 'soldat', 50.6, 0.6);
    const b = spawnHuman(s, 'soldat', 50.6, 0.6);
    run(s, 30);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.1);
  });
});

describe('créatures', () => {
  it("une créature attaque l'humain le plus proche et ignore les drones", () => {
    const s = makeState();
    const c = spawnCreature(s, 'rampant', 50.5, 0.5);
    const drone = spawnHuman(s, 'drone', 51.5, 0.5);
    const far = spawnHuman(s, 'marcheur', 80.5, 0.5);
    const near = spawnHuman(s, 'marcheur', 60.5, 0.5);
    for (const h of [drone, far, near]) h.retarget = 1e9;
    drone.hp = far.hp = near.hp = 1e6;
    s.brain.x = -500; // les humains ne tirent pas : pas de cible en vue avant longtemps
    // (sim-06 : les créatures ne poursuivent que les humains proches du réseau, et cherchent tous les 10 tics)
    for (let x = 40; x <= 90; x++) s.tapis.add(tkey(x, 0));
    run(s, 10);
    expect(c.target).toBe(near.id);
    run(s, 300);
    expect(near.hp).toBeLessThan(1e6);
    expect(far.hp).toBe(1e6);
    expect(drone.hp).toBe(1e6);
    expect(s.fx.some((f) => f.kind === 'morsure') || near.hp < 1e6).toBe(true);
  });
  it('points de vie et dégâts suivent les mutations', () => {
    const s = makeState();
    s.evo.mods.creatureHp = 1.5;
    expect(spawnCreature(s, 'rampant', 0, 0).maxHp).toBe(105);
  });
  it("sans ennemi, elle se poste du côté annoncé de l'assaut", () => {
    const s = makeState();
    s.waves.dir = Math.PI / 2;
    const c = spawnCreature(s, 'rampant', 0.5, 0.5);
    run(s, 600);
    expect(c.y).toBeGreaterThan(6);
    expect(Math.abs(c.x)).toBeLessThan(7);
  });
  it('près d\'une cible de siège, une créature seule attend la meute au rassemblement au lieu de rentrer', () => {
    const s = makeState();
    s.waves.dir = Math.PI; // le côté annoncé est à l'opposé
    const b: Outpost = { id: s.nextId++, x: 60, y: 0, hp: 2400, maxHp: 2400, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', patrolTimer: 1e9 };
    s.outposts.set(b.id, b);
    addSegment(s, 30, 0); // le réseau assiège
    const c = spawnCreature(s, 'rampant', 38.5, 3.5);
    run(s, 900);
    const d = Math.hypot(c.x - 60.5, c.y - 0.5);
    const muster = CONQUEST.bastion.garrisonRange + CONQUEST.musterMargin;
    expect(d).toBeGreaterThan(muster - 6);
    expect(d).toBeLessThan(muster + 6);
    expect(b.hp).toBe(2400); // seule, elle n'attaque pas
    // loin de toute cible de siège : retour au poste du côté annoncé
    const far = spawnCreature(s, 'rampant', -100.5, 0.5);
    run(s, 1500);
    expect(far.x).toBeGreaterThan(-20);
  });
  it('avant-poste détruit : butin, statistique et événement', () => {
    const s = makeState();
    const o = addOutpost(s, 60, 0, 2);
    o.cooldown = 1e9;
    spawnCreature(s, 'broyeur', 55.5, 0.5);
    run(s, 300);
    expect(s.outposts.size).toBe(0);
    expect(s.stock.fer).toBe((OUTPOST.loot.fer as number) * 2);
    expect(s.stock.or).toBe((OUTPOST.loot.or as number) * 2);
    expect(s.stats.outpostsDestroyed).toBe(1);
    expect(s.events).toContainEqual({ type: 'avantPosteDetruit', x: 60, y: 0 });
  });
});

describe('avant-postes', () => {
  it('tire sur les créatures à portée et envoie une patrouille si l’infestation est proche', () => {
    const s = makeState();
    const o = addOutpost(s, 45, 0, 2);
    o.hp = 1e9; o.spawnTimer = 5; s.waves.number = 3;
    const c = spawnCreature(s, 'broyeur', 51.5, 0.5);
    run(s, 5);
    expect(c.hp).toBeLessThan(c.maxHp);
    expect(s.humans.size).toBe(6);
    expect([...s.humans.values()].filter((h) => h.type === 'incinerateur').length).toBe(1);
    expect(o.spawnTimer).toBe(OUTPOST.patrolTicks);

    const s2 = makeState();
    const o2 = addOutpost(s2, 200, 0, 1);
    o2.spawnTimer = 1;
    run(s2, 3);
    expect(s2.humans.size).toBe(0);
  });
});

describe('déterminisme', () => {
  it('même état initial + mêmes tics = même résultat', () => {
    const play = (): string => {
      const s = makeState(7);
      s.stock.biomasse = 50;
      for (let i = 0; i < 6; i++) addSegment(s, 3 + i, 0);
      addOrgan(s, 'epine', 6, 2);
      addOrgan(s, 'paroi', 9, 1);
      const o = addOutpost(s, 30, 5, 1); o.hp = 500; o.spawnTimer = 20;
      for (let i = 0; i < 12; i++) spawnHuman(s, i % 4 === 0 ? 'drone' : 'soldat', 18 + (i % 3), -4 + i);
      for (let i = 0; i < 5; i++) spawnCreature(s, 'rampant', 2, 2 + i * 0.1);
      run(s, 500);
      return JSON.stringify([[...s.humans], [...s.creatures], [...s.organs], [...s.segments], [...s.outposts], s.brain, s.stock, s.stats, s.rng, s.nextId]);
    };
    expect(play()).toBe(play());
  });
});

describe('unités à tactique (sim-01)', () => {
  it("un éclaireur file vers le bout de ligne lointain, ignore épine et cerveau, et coupe un segment", () => {
    const s = makeState();
    for (let x = 3; x <= 30; x++) addSegment(s, x, 0);
    const ep = addOrgan(s, 'epine', 15, 4, { building: 999 }); // ne tire pas : seul l'éclaireur compte
    const h = spawnHuman(s, 'eclaireur', 15.5, 7.5); h.hp = 1e6;
    run(s, 30);
    expect(h.goal).toBe(tkey(30, 0));
    expect(h.x).toBeGreaterThan(15.6); // il s'éloigne du cerveau, vers le bout de ligne
    run(s, 600);
    const cuts = s.events.filter((e) => e.type === 'coupe');
    expect(cuts.length).toBeGreaterThan(0);
    expect((cuts[0] as { x: number }).x).toBeGreaterThan(18);
    expect(ep.hp).toBe(ep.maxHp);
    expect(s.brain.hp).toBe(s.brain.maxHp);
  });
  it("bloqué plus de 3 s (eau, roche ou paroi), l'éclaireur renonce à sa ligne", () => {
    const s = makeState();
    for (let x = 3; x <= 30; x++) addSegment(s, x, 0);
    const h = spawnHuman(s, 'eclaireur', 15.5, 7.5); h.hp = 1e6;
    h.goal = tkey(30, 0); h.retarget = 1e9;
    // aucun pas possible : on le cerne de parois (solides comme l'eau pour lui)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) addOrgan(s, 'paroi', 15 + dx, 7 + dy, { hp: 1e9 });
    run(s, TACTICS.eclaireur.stuckTicks + 40);
    expect(h.goal).toBe(-1);
  });
  it('cinq sapeurs abattent une paroi de 450 points de vie et disparaissent en explosant', () => {
    const s = makeState();
    for (let y = -10; y <= 10; y++) addOrgan(s, 'paroi', 10, y);
    const mid = s.organAt.get(tkey(10, 0))!;
    for (let i = 0; i < 5; i++) {
      spawnHuman(s, 'sapeur', 20.5, 0.5);
      run(s, 300);
      expect(s.humans.size).toBe(0);
    }
    expect(s.events.filter((e) => e.type === 'explosion').length).toBe(5);
    expect(s.organs.has(mid)).toBe(false);
    expect(s.stats.humansKilled).toBe(0); // explosé : ni tué, ni dépouille
    expect(s.brain.hp).toBe(s.brain.maxHp);
  });
  it("un sapeur tué par les épines avant le contact n'explose pas", () => {
    const s = makeState();
    s.stock.biomasse = 100;
    for (let y = -1; y <= 1; y++) addOrgan(s, 'epine', 5, y);
    spawnHuman(s, 'sapeur', 20.5, 0.5);
    run(s, 400);
    expect(s.events.some((e) => e.type === 'explosion')).toBe(false);
    expect(s.stats.humansKilled).toBe(1);
    expect(s.organs.size).toBe(3);
  });
  it("un artilleur à 10 tuiles d'une épine l'endommage sans subir de tir ; une créature au contact le fait taire", () => {
    const s = makeState();
    s.stock.biomasse = 100;
    const ep = addOrgan(s, 'epine', 30, 0, { hp: 1e6, maxHp: 1e6 });
    const a = spawnHuman(s, 'artilleur', 40.5, 0.5);
    run(s, 400);
    expect(ep.hp).toBeLessThan(ep.maxHp);
    expect(a.hp).toBe(a.maxHp);
    expect(a.x).toBeCloseTo(40.5, 0); // déjà à portée : il ne bouge pas
    const c = spawnCreature(s, 'rampant', a.x + 1, a.y); c.hp = 1e6;
    a.hp = 1e6;
    for (let x = 20; x <= 50; x++) s.tapis.add(tkey(x, 0)); // (sim-06 : un humain près du réseau)
    run(s, 5);
    const before = ep.hp;
    run(s, 300);
    expect(ep.hp).toBe(before);
  });
  it('une barge intacte passe la paroi et débarque 6 soldats près du cerveau', () => {
    const s = makeState();
    for (let y = -40; y <= 40; y++) addOrgan(s, 'paroi', 20, y, { hp: 1e9 });
    const b = spawnHuman(s, 'barge', 40.5, 0.5);
    for (let i = 0; i < 900 && !s.events.some((e) => e.type === 'debarquement'); i++) run(s, 1);
    const ev = s.events.find((e) => e.type === 'debarquement') as { x: number; n: number } | undefined;
    expect(ev?.n).toBe(6);
    expect(ev!.x).toBeLessThan(20);
    expect(s.humans.has(b.id)).toBe(false);
    expect(s.stats.humansKilled).toBe(0);
    const types = [...s.humans.values()].map((h) => h.type);
    expect(types.length).toBe(6);
    expect(types.every((t) => t === 'soldat')).toBe(true);
  });
  it("à partir de l'assaut 20, deux incinérateurs parmi les débarqués ; abîmée, atterrissage forcé avec 3 soldats", () => {
    const s = makeState();
    s.waves.number = 20;
    spawnHuman(s, 'barge', 10.5, 0.5);
    run(s, 2);
    const count = (t: HumanId): number => [...s.humans.values()].filter((h) => h.type === t).length;
    expect(count('incinerateur')).toBe(2);
    expect(count('soldat')).toBe(4);

    const s2 = makeState();
    const b2 = spawnHuman(s2, 'barge', 60.5, 0.5);
    b2.hp = Math.floor(b2.maxHp * 0.3);
    run(s2, 2);
    const ev = s2.events.find((e) => e.type === 'debarquement') as { x: number; n: number } | undefined;
    expect(ev?.n).toBe(3);
    expect(ev!.x).toBeGreaterThan(55); // sur place
    expect(s2.humans.size).toBe(3);
  });
  it('une barge abattue en route ne débarque personne : un humain tué ordinaire', () => {
    const s = makeState();
    const b = spawnHuman(s, 'barge', 40.5, 0.5);
    run(s, 10);
    b.hp = 0;
    run(s, 1);
    expect(s.events.some((e) => e.type === 'debarquement')).toBe(false);
    expect(s.humans.size).toBe(0);
    expect(s.stats.humansKilled).toBe(1);
  });
  it('les créatures prennent en chasse éclaireurs et artilleurs', () => {
    const s = makeState();
    const e = spawnHuman(s, 'eclaireur', 20.5, 0.5); e.retarget = 1e9;
    const a = spawnHuman(s, 'artilleur', 20.5, 10.5); a.retarget = 1e9;
    const c1 = spawnCreature(s, 'rampant', 10, 0);
    const c2 = spawnCreature(s, 'rampant', 10, 10);
    for (let x = 0; x <= 30; x++) for (let y = 0; y <= 12; y++) s.tapis.add(tkey(x, y)); // (sim-06 : laisse)
    run(s, 10);
    expect([c1.target, c2.target].sort()).toEqual([e.id, a.id].sort());
  });
});

describe('performance', () => {
  it('500 humains et 300 créatures : un tic de combat en moins de 2 ms en moyenne', () => {
    const s = makeState(9);
    s.stock.biomasse = 1e9; s.stock.methane = 1e9;
    for (let i = 0; i < 400; i++) addSegment(s, 3 + (i % 100), -20 + Math.floor(i / 100) * 13);
    for (let i = 0; i < 60; i++) addOrgan(s, i % 3 === 0 ? 'aiguillon' : i % 3 === 1 ? 'cracheur' : 'epine', -12 + (i % 12) * 2, 4 + Math.floor(i / 12) * 2);
    const types = ['soldat', 'soldat', 'incinerateur', 'drone', 'marcheur'] as const;
    for (let i = 0; i < 500; i++) spawnHuman(s, types[i % 5], 30 + (i % 25) * 1.3, -15 + Math.floor(i / 25) * 1.5).hp = 1e7;
    for (let i = 0; i < 300; i++) spawnCreature(s, i % 4 === 0 ? 'broyeur' : 'rampant', 10 + (i % 20), -14 + Math.floor(i / 20) * 2).hp = 1e7;
    run(s, 30);
    const ms = meilleurParOp(() => run(s, 100), 100, 2);
    expect(s.humans.size).toBe(500);
    expect(s.creatures.size).toBe(300);
    expect(ms).toBeLessThan(2);
  });
  it('variante sim-01 : 100 de chaque nouveau type parmi les 500 humains, toujours sous 2 ms', () => {
    const s = makeState(9);
    s.stock.biomasse = 1e9; s.stock.methane = 1e9;
    for (let i = 0; i < 400; i++) addSegment(s, 3 + (i % 100), -20 + Math.floor(i / 100) * 13);
    for (let i = 0; i < 60; i++) addOrgan(s, i % 3 === 0 ? 'aiguillon' : i % 3 === 1 ? 'cracheur' : 'epine', -12 + (i % 12) * 2, 4 + Math.floor(i / 12) * 2, { hp: 1e9 });
    const types = ['eclaireur', 'sapeur', 'artilleur', 'barge', 'soldat'] as const;
    for (let i = 0; i < 500; i++) {
      const h = spawnHuman(s, types[i % 5], 30 + (i % 25) * 1.3, -15 + Math.floor(i / 25) * 1.5);
      h.hp = 1e7; h.maxHp = 1e7;
    }
    for (let i = 0; i < 300; i++) spawnCreature(s, i % 4 === 0 ? 'broyeur' : 'rampant', 10 + (i % 20), -14 + Math.floor(i / 20) * 2).hp = 1e7;
    run(s, 30);
    const ms = meilleurParOp(() => run(s, 100), 100, 2);
    expect(s.humans.size).toBeGreaterThan(300);
    expect(ms).toBeLessThan(2);
  });
});

describe('ADN : rangs par famille d’organes', () => {
  type Mods = GameState['evo']['mods'];
  const premierTir = (type: OrganId, mods: Partial<Mods>, cible: HumanId = 'titan', dx = 3.5): number => {
    const s = makeState();
    s.stock.biomasse = 100; s.stock.methane = 100;
    Object.assign(s.evo.mods, mods);
    addOrgan(s, type, 40, 0, { hp: 1e9 });
    const h = spawnHuman(s, cible, 40.5 + dx, 0.5);
    h.hp = 1e6;
    run(s, 1);
    return 1e6 - h.hp;
  };
  const dommages = (type: OrganId, mods: Partial<Mods>, n: number): number => {
    const s = makeState();
    s.stock.biomasse = 1e5; s.stock.methane = 1e5;
    Object.assign(s.evo.mods, mods);
    addOrgan(s, type, 40, 0, { hp: 1e9 });
    const h = spawnHuman(s, 'titan', 43.5, 0.5);
    h.hp = 1e9;
    run(s, n);
    return 1e9 - h.hp;
  };
  it('épine rang 1 : +30 % de dégâts ; rang 0 : inchangé', () => {
    expect(premierTir('epine', {})).toBe(9);
    expect(premierTir('epine', { adnEpine: 1 })).toBeCloseTo(9 * 1.3, 9);
  });
  it('épine rang 2 : cadence +20 %, portée +1 tuile', () => {
    const r1 = dommages('epine', { adnEpine: 1 }, 600), r2 = dommages('epine', { adnEpine: 2 }, 600);
    expect(r2 / r1).toBeGreaterThan(1.15);
    expect(r2 / r1).toBeLessThan(1.25);
    // à 6,4 tuiles : hors de portée au rang 1 (6), à portée au rang 2 (7)
    expect(premierTir('epine', { adnEpine: 1 }, 'titan', 6.4)).toBe(0);
    expect(premierTir('epine', { adnEpine: 2 }, 'titan', 6.4)).toBeGreaterThan(0);
  });
  it('seuls les organes de la famille reçoivent le bonus', () => {
    const autres = { adnEpine: 5, adnAiguillon: 5, adnFouet: 5, adnParoi: 5 };
    expect(premierTir('cracheur', autres)).toBe(ORGANS.cracheur.damage);
    expect(premierTir('cracheur', { adnAcide: 1 })).toBeCloseTo((ORGANS.cracheur.damage as number) * 1.3, 9);
    expect(premierTir('epine', { adnAcide: 5, adnAiguillon: 5, adnFouet: 5, adnParoi: 5 })).toBe(9);
    expect(premierTir('aiguillon', { adnEpine: 5 }, 'drone')).toBe(ORGANS.aiguillon.damage);
    expect(premierTir('aiguillon', { adnAiguillon: 1 }, 'drone')).toBeCloseTo((ORGANS.aiguillon.damage as number) * 1.3, 9);
  });
  it('nodule et fouet du cerveau : famille des Fouets', () => {
    const fouet = (mods: Partial<Mods>): number => {
      const s = makeState();
      Object.assign(s.evo.mods, mods);
      addOrgan(s, 'nodule', 40, 0, { hp: 1e9 });
      const h = spawnHuman(s, 'titan', 43.5, 0.5);
      h.hp = 1e6;
      run(s, 1);
      return 1e6 - h.hp;
    };
    expect(fouet({})).toBe(ORGANS.nodule.lash!.damage);
    expect(fouet({ adnFouet: 1 })).toBeCloseTo(ORGANS.nodule.lash!.damage * 1.3, 9);
    expect(fouet({ adnEpine: 5 })).toBe(ORGANS.nodule.lash!.damage);
    const cerveau = (mods: Partial<Mods>): number => {
      const s = makeState();
      Object.assign(s.evo.mods, mods);
      const h = spawnHuman(s, 'titan', 1.5, 0.5);
      h.hp = 1e6;
      run(s, 1);
      return 1e6 - h.hp;
    };
    expect(cerveau({ adnFouet: 1 }) / cerveau({})).toBeCloseTo(1.3, 9);
  });
});
