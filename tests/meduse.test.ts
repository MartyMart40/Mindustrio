// Méduse-sentinelle : nid antiaérien, méduse flottante qui ne touche que l'air (contenu, dérive, filaments, mort et renaissance,
// ralentissement du Croiseur, entretien, déterminisme, sauvegarde, conseil, rendu).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/tentacles', () => ({
  isBrainTile: (s: any, x: number, y: number) => Math.abs(x - s.brain.x) <= (s.brain.r ?? 1) && Math.abs(y - s.brain.y) <= (s.brain.r ?? 1),
  damageSegment: () => {},
  rebuildDerived: () => {},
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

import { BASE_MODS, BOSS, PALIERS_V, HUMANS, MEDUSE, ORGANS, ORGAN_ORDER } from '../src/content/content';
import { tickCombat } from '../src/sim/combat';
import { meduseCharge, meduseVivante } from '../src/sim/meduse';
import { deserialize, serialize } from '../src/sim/save';
import { emptyStock } from '../src/sim/stock';
import type { GameState, Human, HumanId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { ORGAN_CATS } from '../src/ui/trouver';
import { aDefenseAerienne, bossConseilAerien } from '../src/ui/boss';
import { croissanceMeduse, ondulation } from '../src/render/meduse';

const TIRET = /[\u2014\u2013]/;

function makeState(seed = 1): GameState {
  return {
    version: 1, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0, r: 1 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 10, phase: 'assaut', timer: 100000, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 3, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    sites: [], boons: [], paliers: ['p_assaut5', 'p_stade3'], calmBonus: 1, paliersV: PALIERS_V, events: [], fx: [], gameOver: false,
  };
}
function nid(s: GameState, x: number, y: number, over: Partial<Organ> = {}): Organ {
  const def = ORGANS.meduse;
  const o: Organ = { id: s.nextId++, type: 'meduse', x, y, hp: def.hp, maxHp: def.hp, connected: true, cooldown: 0, building: 0, ...over };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function humain(s: GameState, type: HumanId, x: number, y: number): Human {
  const hp = HUMANS[type].hp;
  const h: Human = { id: s.nextId++, type, x, y, hp, maxHp: hp, cooldown: 0, retarget: 1e9, target: null, ttl: 1e9 };
  s.humans.set(h.id, h);
  return h;
}
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
/** nid fini, méduse née (la première est offerte) */
function avecMeduse(s: GameState, x = 20, y = 20): Organ {
  const o = nid(s, x, y);
  run(s, MEDUSE.first + 2);
  expect(meduseVivante(o)).not.toBeNull();
  return o;
}

describe('contenu', () => {
  it('un organe de défense de stade 3, dans le tiroir Défense, à prix raisonnable', () => {
    const d = ORGANS.meduse;
    expect(d.stage).toBe(3);
    expect(d.sentinelle).toBe(true);
    expect(d.place).toBe('tapis');
    expect(ORGAN_ORDER).toContain('meduse');
    expect(ORGAN_CATS.find((c) => c.id === 'defense')?.organs).toContain('meduse');
    // pas une méga : moins cher que la matrice et la bombarde
    expect(d.cost.biomasse as number).toBeLessThan(ORGANS.matrice.cost.biomasse as number);
    expect(d.cost.chitine as number).toBeLessThan(ORGANS.bombarde.cost.chitine as number);
    // elle n'est pas un organe de tir : ses dégâts passent par ses filaments
    expect(d.range).toBeUndefined();
    expect(d.hitsGround).toBeUndefined();
  });
  it('les textes sont en français, sans tiret long', () => {
    expect(TIRET.test(ORGANS.meduse.name + ORGANS.meduse.desc)).toBe(false);
    expect(bossConseilAerien(makeState(), 'croiseur') as string).not.toMatch(TIRET);
  });
});

describe('naissance et mort', () => {
  it('le nid couve la première méduse sans rien payer', () => {
    const s = makeState();
    s.stock.biomasse = 500;
    const o = nid(s, 20, 20);
    run(s, MEDUSE.first - 2);
    expect(meduseVivante(o)).toBeNull();
    run(s, 4);
    const m = meduseVivante(o);
    expect(m).not.toBeNull();
    expect(m?.hp).toBe(MEDUSE.hp);
    expect(s.stock.biomasse).toBe(500);
  });
  it('un nid en construction ou coupé du réseau ne couve rien', () => {
    const s = makeState();
    const a = nid(s, 20, 20, { building: 50 }), b = nid(s, 30, 20, { connected: false });
    run(s, MEDUSE.first + 10);
    expect(a.med).toBeUndefined();
    expect(b.med).toBeUndefined();
  });
  it('morte sous le tir des humains, elle est refaite après le délai contre un peu de biomasse', () => {
    const s = makeState();
    s.stock.biomasse = 500;
    const o = avecMeduse(s);
    const m = o.med as NonNullable<Organ['med']>;
    const tireurs = Array.from({ length: 24 }, (_, i) => humain(s, 'soldat', 20.5 + (i % 4) * 0.2, 20.5));
    for (let i = 0; i < 600 && meduseVivante(o) !== null; i++) { for (const t of tireurs) { t.x = 21.5; t.y = 20.5; } run(s, 1); } // ils tirent sans bouger
    expect(m.hp).toBe(0);
    expect(meduseVivante(o)).toBeNull();
    expect(s.organs.has(o.id)).toBe(true); // le nid reste
    s.humans.clear();
    const bio = s.stock.biomasse;
    run(s, MEDUSE.respawn - 5);
    expect(meduseVivante(o)).toBeNull();
    run(s, 10);
    expect(meduseVivante(o)).not.toBeNull();
    expect(m.hp).toBe(MEDUSE.hp);
    expect(bio - s.stock.biomasse).toBe(MEDUSE.rebirth.biomasse);
  });
  it('sans biomasse, la renaissance attend', () => {
    const s = makeState();
    const o = avecMeduse(s);
    const m = o.med as NonNullable<Organ['med']>;
    m.hp = 0; m.re = 3; m.rb = true;
    s.stock.biomasse = 0;
    run(s, 60);
    expect(meduseVivante(o)).toBeNull();
    s.stock.biomasse = 100;
    run(s, 2);
    expect(meduseVivante(o)).not.toBeNull();
  });
  it('le nid détruit emporte sa méduse', () => {
    const s = makeState();
    const o = avecMeduse(s);
    expect(meduseCharge(s)).toBe(1);
    s.organs.delete(o.id);
    expect(meduseCharge(s)).toBe(0);
  });
});

describe('dérive et filaments', () => {
  it('elle dérive vers le drone le plus proche dans le rayon de garde, puis rentre au nid', () => {
    const s = makeState();
    const o = avecMeduse(s);
    const m = o.med as NonNullable<Organ['med']>;
    const d = humain(s, 'drone', 20.5 + 6, 20.5);
    const x0 = m.x;
    run(s, 3 * TPS);
    expect(m.tg).toBe(d.id);
    expect(m.x).toBeGreaterThan(x0 + 1);
    expect(m.x - x0).toBeLessThan(MEDUSE.speed * 3 + 0.5); // lente
    s.humans.clear();
    run(s, 12 * TPS);
    expect(Math.hypot(m.x - (o.x + 0.5), m.y - (o.y + 0.5))).toBeLessThan(0.1);
    expect(m.tg).toBe(0);
  });
  it('un volant hors du rayon de garde est ignoré', () => {
    const s = makeState();
    const o = avecMeduse(s);
    const m = o.med as NonNullable<Organ['med']>;
    const d = humain(s, 'drone', 20.5 + MEDUSE.guard + 3, 20.5);
    for (let i = 0; i < 2 * TPS; i++) { d.x = 20.5 + MEDUSE.guard + 3; d.y = 20.5; run(s, 1); } // il reste là où il est
    expect(m.tg).toBe(0);
    expect(m.x).toBeCloseTo(20.5, 5);
    expect(d.hp).toBe(HUMANS.drone.hp);
  });
  it('ses filaments ralentissent et brûlent un drone, et seulement lui', () => {
    const s = makeState();
    const o = avecMeduse(s);
    const d = humain(s, 'drone', 21.5, 20.5);
    const sol = humain(s, 'incinerateur', 20.8, 20.8);
    const hpSol = sol.hp;
    run(s, 2 * TPS);
    expect(d.hp).toBeLessThan(HUMANS.drone.hp);
    expect(d.slow).toBeDefined();
    expect(d.brule).toBeDefined();
    // le sol est hors d'atteinte des filaments : ni coup, ni ralentissement, ni brûlure
    expect(sol.hp).toBe(hpSol);
    expect(sol.slow).toBeUndefined();
    expect(sol.brule).toBeUndefined();
    expect((o.med as NonNullable<Organ['med']>).zap).toBeGreaterThanOrEqual(0);
  });
  it('la brûlure continue après le contact, puis cesse', () => {
    const s = makeState();
    avecMeduse(s);
    const d = humain(s, 'barge', 21.5, 20.5);
    run(s, 40);
    d.x = 80.5; // sorti du rayon
    const hp = d.hp;
    run(s, MEDUSE.burn.ticks - 5);
    expect(d.hp).toBeLessThan(hp);
    run(s, 20);
    const hp2 = d.hp;
    run(s, 30);
    expect(d.hp).toBe(hp2);
    expect(d.brule).toBeUndefined();
  });
  it('le Croiseur pris dans les filaments avance moins vite, et brûle', () => {
    const essai = (avecMed: boolean): { x: number; hp: number } => {
      const s = makeState();
      if (avecMed) avecMeduse(s, 20, 0);
      else run(s, MEDUSE.first + 2);
      const h = humain(s, 'croiseur', 22.5, 0.5);
      h.cd2 = 1e9; h.cd3 = 1e9;
      run(s, 90);
      return { x: h.x, hp: h.hp };
    };
    const libre = essai(false), pris = essai(true);
    expect(22.5 - pris.x).toBeLessThan(22.5 - libre.x);
    expect(pris.hp).toBeLessThan(libre.hp);
    expect(BOSS.croiseur.holdDist).toBeLessThan(MEDUSE.guard); // il se fige à portée d'un nid posé près du cerveau
  });
  it('un nid coupé du réseau ne frappe plus', () => {
    const s = makeState();
    const o = avecMeduse(s);
    o.connected = false;
    const d = humain(s, 'drone', 21.5, 20.5);
    run(s, 2 * TPS);
    expect(d.hp).toBe(HUMANS.drone.hp);
  });
});

describe('entretien', () => {
  it('chaque méduse vivante compte, une méduse morte ou à naître non', () => {
    const s = makeState();
    avecMeduse(s, 20, 20);
    const b = avecMeduse(s, 30, 20);
    expect(meduseCharge(s)).toBe(2);
    (b.med as NonNullable<Organ['med']>).hp = 0;
    expect(meduseCharge(s)).toBe(1);
  });
});

describe('déterminisme et sauvegarde', () => {
  function partie(): GameState {
    const s = makeState(7);
    s.stock.biomasse = 300;
    avecMeduse(s, 20, 20);
    avecMeduse(s, 26, 24);
    for (let i = 0; i < 6; i++) { const d = humain(s, 'drone', 24 + i, 19 + i * 0.7); d.retarget = 1; }
    for (let i = 0; i < 5; i++) humain(s, 'soldat', 21 + i * 0.3, 21);
    return s;
  }
  it('deux parties identiques donnent le même état', () => {
    const a = partie(), b = partie();
    run(a, 500); run(b, 500);
    expect(serialize(a)).toBe(serialize(b));
  });
  it('aller-retour de sauvegarde en pleine action : la suite est identique', () => {
    const a = partie();
    run(a, 150);
    const med = [...a.organs.values()].map((o) => o.med);
    expect(med.some((m) => m !== undefined && m.hp > 0)).toBe(true);
    const txt = serialize(a);
    const b = deserialize(txt);
    for (const o of b.organs.values()) b.organAt.set(tkey(o.x, o.y), o.id); // dérivé : rebuildDerived le refait dans le vrai jeu (ici simulé)
    expect(serialize(b)).toBe(txt);
    expect([...b.organs.values()].map((o) => o.med)).toEqual(med);
    run(a, 400); run(b, 400);
    expect(serialize(b)).toBe(serialize(a));
  });
  it('un humain brûlé garde sa brûlure à la sauvegarde', () => {
    const a = partie();
    run(a, 60);
    const brules = [...a.humans.values()].filter((h) => h.brule !== undefined).map((h) => [h.id, h.brule]);
    expect(brules.length).toBeGreaterThan(0);
    const b = deserialize(serialize(a));
    expect([...b.humans.values()].filter((h) => h.brule !== undefined).map((h) => [h.id, h.brule])).toEqual(brules);
  });
});

describe('conseil du Croiseur', () => {
  it("sans aucune défense antiaérienne, un conseil propose l'aiguillon et la méduse", () => {
    const s = makeState();
    expect(aDefenseAerienne(s)).toBe(false);
    const t = bossConseilAerien(s, 'croiseur') as string;
    expect(t).toContain('méduse');
    expect(t).toContain('aiguillon');
    s.evo.stage = 2;
    expect(bossConseilAerien(s, 'croiseur') as string).not.toContain('méduse');
  });
  it('pas de conseil pour un autre boss, ni avec une défense antiaérienne reliée et finie', () => {
    const s = makeState();
    expect(bossConseilAerien(s, 'mecha')).toBeNull();
    const o = nid(s, 5, 5, { building: 30 });
    expect(aDefenseAerienne(s)).toBe(false);
    o.building = 0;
    expect(aDefenseAerienne(s)).toBe(true);
    expect(bossConseilAerien(s, 'croiseur')).toBeNull();
    o.connected = false;
    expect(bossConseilAerien(s, 'croiseur')).not.toBeNull();
  });
});

describe('rendu (logique pure)', () => {
  it('Effets réduits : aucune ondulation des filaments ; sinon ils bougent', () => {
    for (let k = 1; k <= 4; k++) expect(ondulation(2, k, 3.7, true)).toBe(0);
    expect(Math.abs(ondulation(2, 3, 3.7, false))).toBeGreaterThan(0);
    expect(ondulation(2, 3, 0.2, false)).not.toBe(ondulation(2, 3, 1.4, false));
  });
  it('le bourgeon grandit pendant la couvaison', () => {
    const m = { x: 0, y: 0, hp: 0, re: MEDUSE.respawn, zap: 0, cd: 0, tg: 0, rb: true as const };
    expect(croissanceMeduse(m)).toBe(0);
    m.re = MEDUSE.respawn / 2;
    expect(croissanceMeduse(m)).toBeCloseTo(0.5, 5);
    m.re = 0;
    expect(croissanceMeduse(m)).toBe(1);
  });
});
