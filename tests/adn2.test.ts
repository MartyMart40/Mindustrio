// ADN étape 2 : effets de mécanique des rangs 3 et 5 (tir perforant, grappe, zone d'acide, fouet en arc, ronces).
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

import { ADN, BASE_MODS, EVOLUTIONS, FAMILLES_ADN, ORGANS, ciblesFamilleAdn, texteRangAdn } from '../src/content/content';
import { adnEffetRang } from '../src/sim/adn';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { emptyStock } from '../src/sim/stock';
import type { GameState, HumanId, Organ, OrganId } from '../src/sim/types';
import { tkey } from '../src/sim/types';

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
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
}
const PV = 1e6;
const perdu = (h: { hp: number }): number => PV - h.hp;
/** Humain très résistant : on lit les dégâts reçus dans ses points de vie. */
function sol(s: GameState, x: number, y: number, type: HumanId = 'soldat') {
  const h = spawnHuman(s, type, x, y);
  h.hp = PV;
  return h;
}

describe('ADN étape 2 : effets des rangs 3 et 5', () => {
  it('Dards R3 : tir perforant, le second humain aligné prend 70 %, le troisième rien ; hors couloir, rien', () => {
    const s = makeState();
    s.stock.biomasse = 10;
    s.evo.mods.adnEpine = 3;
    addOrgan(s, 'epine', 40, 0, { hp: 1e9 });
    const a = sol(s, 44.5, 0.5), b = sol(s, 45.5, 0.5), c = sol(s, 46.5, 0.5), d = sol(s, 45.5, 3.5);
    run(s, 1);
    const dmg = ORGANS.epine.damage! * (1 + adnEffetRang('epine', 3).degats);
    expect(perdu(a)).toBeCloseTo(dmg, 6);
    expect(perdu(b)).toBeCloseTo(dmg * 0.7, 6);
    expect(perdu(c)).toBe(0);
    expect(perdu(d)).toBe(0);
    const tr = s.fx.find((f) => f.kind === 'tir' && f.id === 'perce');
    expect(tr).toBeDefined();
    expect(tr!.x2).toBeGreaterThan(45.5); // le trait traverse jusqu'au dernier touché
  });

  it('Dards R5 : quatre humains alignés à pleins dégâts, pas le cinquième', () => {
    const s = makeState();
    s.stock.biomasse = 10;
    s.evo.mods.adnEpine = 5;
    addOrgan(s, 'epine', 40, 0, { hp: 1e9 });
    const hs = [44.5, 45.3, 46.1, 46.9, 47.7].map((x) => sol(s, x, 0.5));
    run(s, 1);
    const dmg = ORGANS.epine.damage! * (1 + adnEffetRang('epine', 5).degats);
    for (let i = 0; i < 4; i++) expect(perdu(hs[i]), 'cible ' + i).toBeCloseTo(dmg, 6);
    expect(perdu(hs[4])).toBe(0);
  });

  it('sans rang 3, un dard ne touche que sa cible', () => {
    const s = makeState();
    s.stock.biomasse = 10;
    s.evo.mods.adnEpine = 2;
    addOrgan(s, 'epine', 40, 0, { hp: 1e9 });
    const a = sol(s, 44.5, 0.5), b = sol(s, 45.5, 0.5);
    run(s, 1);
    expect(perdu(a)).toBeGreaterThan(0);
    expect(perdu(b)).toBe(0);
  });

  it('à égalité, le même humain est perforé quel que soit l’ordre de création (tri par distance puis id)', () => {
    const choisi = (ordre: number[]): number => {
      const s = makeState();
      s.stock.biomasse = 10;
      s.evo.mods.adnEpine = 3;
      addOrgan(s, 'epine', 40, 0, { hp: 1e9 });
      const xs = [44.5, 45.5, 45.5];
      const hs = ordre.map((i) => ({ i, h: sol(s, xs[i], 0.5) }));
      run(s, 1);
      const touches = hs.filter((p) => p.i > 0 && perdu(p.h) > 0);
      expect(touches.length).toBe(1);
      return touches[0].h.id - hs[0].h.id;
    };
    // l'id le plus petit parmi les deux ex aequo est touché : l'écart d'id à la cible est le même dans les deux ordres
    expect(Math.abs(choisi([0, 1, 2]))).toBe(1);
    expect(Math.abs(choisi([0, 2, 1]))).toBe(1);
  });

  it('Dards du ciel R3 : la grappe touche 2 autres volants à 70 %, pas les humains au sol', () => {
    const s = makeState();
    s.stock.biomasse = 10;
    s.evo.stage = 2;
    s.evo.mods.adnAiguillon = 3;
    addOrgan(s, 'aiguillon', 40, 0, { hp: 1e9 });
    const a = sol(s, 43.5, 0.5, 'drone'), b = sol(s, 44.2, 1.0, 'drone'), c = sol(s, 44.6, 0.2, 'drone'), d = sol(s, 44.4, 0.9, 'drone');
    const g = sol(s, 43.9, 0.6);
    run(s, 1);
    const dmg = ORGANS.aiguillon.damage! * (1 + adnEffetRang('aiguillon', 3).degats);
    expect(perdu(a)).toBeCloseTo(dmg, 6);
    const autres = [b, c, d].map(perdu).filter((x) => x > 0);
    expect(autres.length).toBe(2);
    for (const x of autres) expect(x).toBeCloseTo(dmg * 0.7, 6);
    expect(perdu(g)).toBe(0);
  });

  it('Acides : la flaque s’élargit de 40 % au rang 3 et de 80 % au rang 5', () => {
    const touche = (rang: number, dx: number): boolean => {
      const s = makeState();
      s.stock.methane = 5;
      s.evo.stage = 3;
      s.evo.mods.adnAcide = rang;
      addOrgan(s, 'cracheur', 40, 0, { hp: 1e9 });
      sol(s, 46.5, 0.5, 'marcheur');
      const b = sol(s, 46.5 + dx, 0.5, 'marcheur');
      run(s, 1);
      return b.hp < PV;
    };
    expect(ORGANS.cracheur.splash).toBe(2);
    expect(touche(0, 1.9)).toBe(true);
    expect(touche(0, 2.5)).toBe(false);
    expect(touche(2, 2.5)).toBe(false);
    expect(touche(3, 2.5)).toBe(true); // rayon 2,8
    expect(touche(3, 3.2)).toBe(false);
    expect(touche(5, 3.2)).toBe(true); // rayon 3,6
    expect(touche(5, 3.9)).toBe(false);
    const s = makeState();
    s.stock.methane = 5; s.evo.mods.adnAcide = 3;
    addOrgan(s, 'cracheur', 40, 0, { hp: 1e9 });
    sol(s, 46.5, 0.5, 'marcheur');
    run(s, 1);
    expect(s.fx.find((f) => f.kind === 'acide')!.id).toBe('zone1.4');
  });

  it('Fouets R3 : le nodule fouette 3 autres humains proches à 70 %, R5 : 5 autres à 100 %', () => {
    const essai = (rang: number) => {
      const s = makeState();
      s.evo.mods.adnFouet = rang;
      addOrgan(s, 'nodule', 40, 0, { hp: 1e9 });
      const t = sol(s, 44.5, 0.5);
      const voisins = [0.5, 0.8, 1.1, 1.4, 1.6, 1.7, 1.75].map((d, i) => sol(s, 44.5 + d * 0.9, 0.5 + (i % 2 ? 0.1 : -0.1)));
      const loin = sol(s, 44.5, 4.5);
      run(s, 1);
      return { t, voisins, loin };
    };
    const dmg = ORGANS.nodule.lash!.damage;
    const r3 = essai(3);
    const pertes3 = r3.voisins.map(perdu).filter((x) => x > 0);
    expect(pertes3.length).toBe(3);
    const base = perdu(r3.t);
    expect(base).toBeCloseTo(dmg * (1 + adnEffetRang('fouet', 3).degats), 6);
    for (const x of pertes3) expect(x).toBeCloseTo(base * 0.7, 6);
    expect(perdu(r3.loin)).toBe(0);
    const r5 = essai(5);
    const pertes5 = r5.voisins.map(perdu).filter((x) => x > 0);
    expect(pertes5.length).toBe(5);
    for (const x of pertes5) expect(x).toBeCloseTo(perdu(r5.t), 6);
    expect(essai(2).voisins.every((h) => perdu(h) === 0)).toBe(true);
  });

  it('Carapaces R3 et R5 : ronces 4 puis 8 contre l’humain qui frappe la paroi', () => {
    const perte = (rang: number): number => {
      const s = makeState();
      s.evo.mods.adnParoi = rang;
      const w = addOrgan(s, 'paroi', 40, 0, { hp: 1e9, maxHp: 1e9 });
      const h = sol(s, 41.5, 0.5, 'incinerateur');
      h.hunt = w.id;
      run(s, 40);
      return perdu(h);
    };
    const p0 = perte(0), p3 = perte(3), p5 = perte(5);
    expect(p0).toBe(0);
    expect(p3).toBeGreaterThan(0);
    expect(p3 % 4).toBe(0);
    expect(p5 / p3).toBeCloseTo(2, 6); // même nombre de coups, deux fois plus de ronces
  });
});

describe('ADN étape 2 : textes calculés depuis les données', () => {
  it('chaque rang à effet de mécanique est décrit, sans mention provisoire', () => {
    for (const id of FAMILLES_ADN) {
      const f = ADN.familles[id];
      const def = EVOLUTIONS.find((e) => e.id === 'adn_' + id)!;
      for (let i = 0; i < f.rangs.length; i++) {
        const r = f.rangs[i];
        const t = texteRangAdn(r, id);
        expect(t.length, id + i).toBeGreaterThan(5);
        expect(t).not.toMatch(/provisoire|prévu|—|–/);
        if (r.perce) expect(t).toContain('traverse jusqu’à ' + r.perce.n);
        if (r.arc) expect(t).toContain('jusqu’à ' + r.arc.n);
        if (r.zone) expect(t).toContain('+' + Math.round(r.zone * 100) + ' % de rayon');
        if (r.ronces) expect(t).toContain(String(r.ronces) + ' points de vie');
      }
      expect(def.desc).toContain(texteRangAdn(f.rangs[2], id));
      expect(def.desc).toContain(texteRangAdn(f.rangs[4], id));
      expect(ciblesFamilleAdn(id).length).toBeGreaterThan(0);
    }
  });
});
