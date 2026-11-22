import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { GLAND_BUFFER, GLAND_EVERY, GLAND_RESERVE, ORGANS, RECIPES, TENTACLE } from '../src/content/content';
import { placeOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import {
  brainRadius, damageSegment, isBrainTile, maxRoots, planGrowth, rebuildDerived, removeAt, rootCount, startGrowth, tickTentacles,
} from '../src/sim/tentacles';
import { evolve } from '../src/sim/evolution';
import { canPlaceOrgan } from '../src/sim/organs';
import { BRAIN } from '../src/content/content';
import type { GameState } from '../src/sim/types';
import { NodeKind, Terrain, TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld, setNode, setTerrain } from './_fauxMonde';

function run(state: GameState, n: number): void {
  for (let i = 0; i < n; i++) { state.tick++; tickTentacles(state); }
}
/** Pousse et attend la fin de la pousse. */
function grow(state: GameState, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const r = startGrowth(state, from, to);
  expect(r.ok).toBe(true);
  let guard = 0;
  while (state.growth.length > 0 && guard++ < 5000) run(state, 1);
  expect(state.growth.length).toBe(0);
}
const seg = (s: GameState, x: number, y: number) => s.segments.get(tkey(x, y));
/** Comme grow, pour un état dont le stock a été vidé : la pousse est offerte. */
function grow0(state: GameState, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const bio = state.stock.biomasse;
  state.stock.biomasse += 1000;
  grow(state, from, to);
  state.stock.biomasse = bio;
}

beforeEach(() => resetWorld());

describe('tracé', () => {
  it('va tout droit en terrain libre, de from (exclu) à to (inclus)', () => {
    const s = makeState();
    rebuildDerived(s);
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    expect(plan.ok).toBe(true);
    expect(plan.path).toEqual([2, 3, 4, 5, 6].map((x) => ({ x, y: 0 })));
    expect(plan.cost).toBe(5 * 2);
  });

  it('contourne la roche', () => {
    const s = makeState();
    rebuildDerived(s);
    for (let y = -3; y <= 3; y++) setTerrain(5, y, Terrain.Roche);
    const plan = planGrowth(s, { x: 1, y: 0 }, { x: 8, y: 0 });
    expect(plan.ok).toBe(true);
    const last = plan.path[plan.path.length - 1];
    expect(last).toEqual({ x: 8, y: 0 });
    // le tracé sort du cerveau par le coin (1,±1) : 6 tuiles en x, 3 + 4 en y, plus l'arrivée
    expect(plan.path.length).toBe(14);
    expect(Math.abs(plan.path[0].x) === 2 || Math.abs(plan.path[0].y) === 2).toBe(true);
    let prev = plan.path[0];
    for (const p of plan.path) {
      expect(p.x === 5 && Math.abs(p.y) <= 3).toBe(false);
      if (p !== prev) expect(Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)).toBe(1);
      prev = p;
    }
  });

  it("traverse la roche et l'eau une fois l'évolution acquise", () => {
    const s = makeState();
    rebuildDerived(s);
    for (let y = -3; y <= 3; y++) setTerrain(5, y, Terrain.Roche);
    for (let y = -3; y <= 3; y++) setTerrain(6, y, Terrain.Eau);
    s.evo.crossRock = true;
    expect(planGrowth(s, { x: 1, y: 0 }, { x: 5, y: 0 }).path.length).toBe(4);
    expect(planGrowth(s, { x: 1, y: 0 }, { x: 8, y: 0 }).path.length).toBeGreaterThan(7);
    s.evo.crossWater = true;
    expect(planGrowth(s, { x: 1, y: 0 }, { x: 8, y: 0 }).path.length).toBe(7);
  });

  it("s'arrête à la tuile atteignable la plus proche d'une cible murée", () => {
    const s = makeState();
    rebuildDerived(s);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (dx !== 0 || dy !== 0) setTerrain(10 + dx, dy, Terrain.Roche);
    }
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(plan.ok).toBe(true);
    expect(plan.path[plan.path.length - 1]).toEqual({ x: 8, y: 0 });
  });

  it('plafonne la longueur à maxPath', () => {
    const s = makeState();
    rebuildDerived(s);
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 200, y: 0 });
    expect(plan.path.length).toBe(TENTACLE.maxPath);
    expect(plan.path[plan.path.length - 1]).toEqual({ x: 1 + TENTACLE.maxPath, y: 0 });
  });

  it('refuse si le stock est insuffisant, en donnant quand même le tracé', () => {
    const s = makeState(7);
    rebuildDerived(s);
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    expect(plan.ok).toBe(false);
    expect(plan.reason).toBeTruthy();
    expect(plan.path.length).toBe(5);
    expect(plan.cost).toBe(10);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 6, y: 0 }).ok).toBe(false);
    expect(s.stock.biomasse).toBe(7);
    expect(s.growth.length).toBe(0);
  });

  it("refuse un départ qui n'est ni le cerveau ni un segment relié, et un tracé vide", () => {
    const s = makeState();
    rebuildDerived(s);
    expect(planGrowth(s, { x: 9, y: 9 }, { x: 12, y: 9 }).ok).toBe(false);
    expect(planGrowth(s, { x: 0, y: 0 }, { x: 1, y: 1 }).ok).toBe(false);
  });

  it('est pur', () => {
    const s = makeState();
    rebuildDerived(s);
    const before = serialize(s);
    planGrowth(s, { x: 0, y: 0 }, { x: 20, y: 7 });
    expect(serialize(s)).toBe(before);
  });
});

describe('pousse', () => {
  it('paie tout d\'avance et crée les segments tuile par tuile', () => {
    const s = makeState(100);
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 5, y: 0 }).ok).toBe(true);
    expect(s.stock.biomasse).toBe(100 - 4 * 2);
    expect(s.segments.size).toBe(0);
    run(s, TENTACLE.growTicks - 1);
    expect(s.segments.size).toBe(0);
    run(s, 1);
    expect(s.segments.size).toBe(1);
    expect(seg(s, 2, 0)?.parent).toBe(-1);
    run(s, TENTACLE.growTicks);
    expect(s.segments.size).toBe(2);
    expect(seg(s, 3, 0)?.parent).toBe(tkey(2, 0));
    run(s, TENTACLE.growTicks * 2);
    expect(s.segments.size).toBe(4);
    expect(s.growth.length).toBe(0);
    expect(s.stats.segmentsGrown).toBe(4);
    expect([...s.segments.values()].every((g) => g.connected)).toBe(true);
    // tapis mis à jour au fil de la pousse
    expect(s.tapis.has(tkey(5, 2))).toBe(true);
    expect(s.tapis.has(tkey(7, 0))).toBe(true);
    expect(s.tapis.has(tkey(8, 0))).toBe(false);
  });

  it('pousse plus vite avec growthSpeed', () => {
    const s = makeState(100);
    rebuildDerived(s);
    s.evo.mods.growthSpeed = 2;
    startGrowth(s, { x: 0, y: 0 }, { x: 5, y: 0 });
    run(s, TENTACLE.growTicks * 2);
    expect(s.segments.size).toBe(4);
  });

  it('une seconde pousse évite les tuiles réservées par la première', () => {
    const s = makeState(100);
    rebuildDerived(s);
    startGrowth(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 4, y: 0 });
    for (const p of plan.path) expect(p.y === 0 && p.x >= 2 && p.x <= 6).toBe(false);
  });

  it("s'arrête et rembourse le reste si la tuile suivante se bloque", () => {
    const s = makeState(100);
    rebuildDerived(s);
    startGrowth(s, { x: 0, y: 0 }, { x: 7, y: 0 }); // 6 tuiles
    expect(s.stock.biomasse).toBe(88);
    run(s, TENTACLE.growTicks * 2);
    expect(s.segments.size).toBe(2);
    setTerrain(4, 0, Terrain.Roche);
    run(s, TENTACLE.growTicks * 3);
    expect(s.segments.size).toBe(2);
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBe(88 + 4 * 2);
  });

  it("s'arrête et rembourse si le segment précédent meurt", () => {
    const s = makeState(100);
    rebuildDerived(s);
    startGrowth(s, { x: 0, y: 0 }, { x: 7, y: 0 });
    run(s, TENTACLE.growTicks * 2);
    damageSegment(s, tkey(3, 0), 9999);
    run(s, 1);
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBe(88 + 4 * 2);
  });

  it("s'enracine sur un nœud et signale l'ichor", () => {
    const s = makeState(100);
    rebuildDerived(s);
    setNode(4, 0, NodeKind.VeineIchor, 5);
    grow(s, { x: 0, y: 0 }, { x: 4, y: 0 });
    expect(seg(s, 4, 0)?.rooted).toBe(true);
    expect(seg(s, 3, 0)?.rooted).toBe(false);
    expect(s.events.some((e) => e.type === 'ichor')).toBe(true);
  });
});

describe('absorption et circulation', () => {
  it("absorbe un arbre jusqu'à épuisement et tout arrive au stock", () => {
    const s = makeState(100);
    rebuildDerived(s);
    setNode(6, 0, NodeKind.Arbre, 12);
    grow(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    const before = s.stock.biomasse;
    run(s, 12 * 8 + 5 * 8 + 60);
    expect(s.stock.biomasse).toBe(before + 12);
    expect(s.stats.absorbed.biomasse).toBe(12);
    expect(seg(s, 6, 0)?.rooted).toBe(false);
    expect(s.events.some((e) => e.type === 'epuise')).toBe(true);
    expect([...s.segments.values()].every((g) => g.item === null)).toBe(true);
  });

  it('un paquet met moveTicks par segment', () => {
    const s = makeState(100);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 4, y: 0 }); // 3 segments
    seg(s, 4, 0)!.item = 'biomasse';
    const before = s.stock.biomasse;
    run(s, TENTACLE.moveTicks[1] * 3 - 1);
    expect(s.stock.biomasse).toBe(before);
    run(s, 1);
    expect(s.stock.biomasse).toBe(before + 1);
  });

  it('la file avance sans trous : débit de 1 paquet par moveTicks', () => {
    const s = makeState(200);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 11, y: 0 }); // 10 segments
    for (const g of s.segments.values()) { g.item = 'biomasse'; g.progress = TENTACLE.moveTicks[1]; }
    const before = s.stock.biomasse;
    run(s, 1);
    // tout le monde avance d'un cran dans le même tic
    expect(s.stock.biomasse).toBe(before + 1);
    expect(seg(s, 11, 0)!.item).toBe(null);
    for (let x = 2; x <= 10; x++) expect(seg(s, x, 0)!.item).toBe('biomasse');
    run(s, TENTACLE.moveTicks[1] * 9);
    expect(s.stock.biomasse).toBe(before + 10);
  });

  it('tourniquet équitable à une jonction', () => {
    const s = makeState(200);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 4, y: 0 });
    grow(s, { x: 4, y: 0 }, { x: 4, y: 3 });
    grow(s, { x: 4, y: 0 }, { x: 4, y: -3 });
    const a = seg(s, 4, 1)!, b = seg(s, 4, -1)!;
    expect(a.parent).toBe(tkey(4, 0));
    expect(b.parent).toBe(tkey(4, 0));
    // les deux branches sont saturées en permanence
    for (let i = 0; i < 400; i++) {
      if (a.item === null) a.item = 'minerai_fer';
      if (b.item === null) b.item = 'minerai_or';
      run(s, 1);
    }
    const fer = s.stock.minerai_fer, or = s.stock.minerai_or;
    expect(Math.abs(fer - or)).toBeLessThanOrEqual(1);
    // débit du tronc : 1 paquet par moveTicks (grosseur 1)
    expect(fer + or).toBeGreaterThanOrEqual(Math.floor(400 / TENTACLE.moveTicks[1]) - 4);
    expect(a.flowed + b.flowed).toBeGreaterThan(40);
  });

  it('grossit avec le passage : plus rapide et plus solide', () => {
    const s = makeState(100);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 2, y: 0 });
    const g = seg(s, 2, 0)!;
    expect(g.level).toBe(1);
    expect(g.maxHp).toBe(TENTACLE.hp[1]);
    g.hp = 30;
    g.flowed = TENTACLE.thicken[2] - 1;
    g.item = 'biomasse';
    run(s, TENTACLE.moveTicks[1]);
    expect(g.flowed).toBe(TENTACLE.thicken[2]);
    expect(g.level).toBe(2);
    expect(g.maxHp).toBe(TENTACLE.hp[2]);
    expect(g.hp).toBeGreaterThanOrEqual(30 + TENTACLE.hp[2] - TENTACLE.hp[1]);
    // grosseur 2 : le paquet passe en moveTicks[2]
    g.item = 'biomasse';
    const before = s.stock.biomasse;
    run(s, TENTACLE.moveTicks[2]);
    expect(s.stock.biomasse).toBe(before + 1);
    g.flowed = TENTACLE.thicken[3] - 1;
    g.item = 'biomasse';
    run(s, TENTACLE.moveTicks[2]);
    expect(g.level).toBe(3);
    expect(g.maxHp).toBe(TENTACLE.hp[3]);
  });

  it('les segments reliés régénèrent 1 hp par seconde', () => {
    const s = makeState(100);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 2, y: 0 });
    const g = seg(s, 2, 0)!;
    g.hp = 10;
    run(s, TPS * 3);
    expect(g.hp).toBeCloseTo(13, 5);
  });
});

describe('coupe', () => {
  it('déconnecte le sous-arbre, qui dépérit et meurt', () => {
    const s = makeState(200);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 9, y: 0 });
    grow(s, { x: 7, y: 0 }, { x: 7, y: 4 });
    seg(s, 9, 0)!.item = 'biomasse';
    const total = s.segments.size; // 8 + 4
    expect(total).toBe(12);
    damageSegment(s, tkey(5, 0), 10);
    expect(s.segments.size).toBe(total);
    damageSegment(s, tkey(5, 0), 9999);
    expect(seg(s, 5, 0)).toBeUndefined();
    expect(s.events.some((e) => e.type === 'coupe' && e.x === 5 && e.y === 0)).toBe(true);
    expect(s.dirty).toBe(true);
    // déconnexion immédiate du sous-arbre
    expect(seg(s, 6, 0)!.connected).toBe(false);
    expect(seg(s, 7, 3)!.connected).toBe(false);
    expect(seg(s, 4, 0)!.connected).toBe(true);
    const before = s.stock.biomasse;
    run(s, 1);
    expect(s.dirty).toBe(false);
    expect(s.tapis.has(tkey(9, 2))).toBe(false);
    expect(s.tapis.has(tkey(4, 2))).toBe(true);
    // on ne peut plus pousser depuis un segment coupé
    expect(planGrowth(s, { x: 9, y: 0 }, { x: 12, y: 0 }).ok).toBe(false);
    const hp0 = seg(s, 9, 0)!.hp;
    run(s, TPS);
    expect(seg(s, 9, 0)!.hp).toBeCloseTo(hp0 - TENTACLE.witherPerSec, 4);
    run(s, Math.ceil((TENTACLE.hp[1] / TENTACLE.witherPerSec) * TPS));
    expect(s.segments.size).toBe(3); // x = 2, 3, 4
    expect(s.stock.biomasse).toBe(before); // le paquet est perdu
    run(s, 5);
  });

  it('removeAt retire le segment et tout son sous-arbre, sans remboursement', () => {
    const s = makeState(200);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 9, y: 0 });
    grow(s, { x: 7, y: 0 }, { x: 7, y: 4 });
    const stock = s.stock.biomasse;
    expect(removeAt(s, 6, 0).ok).toBe(true);
    expect(s.segments.size).toBe(4);
    expect(s.stock.biomasse).toBe(stock);
    expect(s.tapis.has(tkey(7, 4))).toBe(false);
    expect(removeAt(s, 20, 20).ok).toBe(false);
    run(s, 3);
    // on peut repousser au même endroit
    grow(s, { x: 5, y: 0 }, { x: 8, y: 0 });
    expect(seg(s, 8, 0)!.connected).toBe(true);
  });

  it('removeAt retire un organe avec 50 % du coût', () => {
    const s = makeState(200);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 5, y: 0 });
    expect(placeOrgan(s, 'epine', 4, 2).ok).toBe(true);
    const stock = s.stock.biomasse;
    expect(removeAt(s, 4, 2).ok).toBe(true);
    expect(s.organs.size).toBe(0);
    expect(s.organAt.size).toBe(0);
    expect(s.stock.biomasse).toBe(stock + (ORGANS.epine.cost.biomasse as number) / 2);
  });
});

describe('digesteur en ligne', () => {
  it('convertit minerai_fer en fer au passage', () => {
    const s = makeState(500);
    s.stock.fer = 50;
    s.evo.stage = 2;
    rebuildDerived(s);
    setNode(6, 0, NodeKind.GisementFer, 5);
    grow(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    expect(placeOrgan(s, 'digesteur', 3, 0).ok).toBe(true);
    const o = [...s.organs.values()][0];
    expect(seg(s, 3, 0)!.organ).toBe(o.id);
    const fer = s.stock.fer;
    // tant que le digesteur pousse, le minerai passe brut
    run(s, 40);
    const brut = s.stock.minerai_fer;
    expect(brut).toBeGreaterThanOrEqual(0);
    expect(brut).toBeLessThan(5);
    o.building = 0; // (le décompte de la pousse de l'organe est fait par tickOrgans)
    run(s, 5 * 20 + 200);
    expect(s.stock.minerai_fer).toBe(brut);
    expect(s.stock.fer - fer + brut).toBe(5);
    expect(s.stock.fer - fer).toBeGreaterThanOrEqual(3);
    // la biomasse traverse sans être retenue
    seg(s, 4, 0)!.item = 'biomasse';
    const bio = s.stock.biomasse;
    run(s, TENTACLE.moveTicks[2] * 3 + TENTACLE.moveTicks[1] * 3);
    expect(s.stock.biomasse).toBe(bio + 1);
  });

  it('retient le paquet digestTicks tics', () => {
    const s = makeState(500);
    s.stock.fer = 50;
    s.evo.stage = 2;
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 2, y: 0 });
    placeOrgan(s, 'digesteur', 2, 0);
    [...s.organs.values()][0].building = 0;
    seg(s, 2, 0)!.item = 'minerai_fer';
    const d = ORGANS.digesteur.digestTicks as number;
    run(s, d - 1);
    expect(s.stock.fer).toBe(40);
    expect(seg(s, 2, 0)!.item).toBe('minerai_fer');
    run(s, 1);
    expect(s.stock.fer).toBe(41);
    expect(s.stock.minerai_fer).toBe(0);
  });
});

/** Ligne de (2,0) à (len,0) avec un organe en ligne actif en (x,0). */
function lineWith(type: 'glande' | 'vortex', x: number, len = 8): GameState {
  const s = makeState(500);
  s.stock.fer = 100; s.stock.chitine = 100; s.stock.neurogel = 100; s.stock.ichor = 10;
  s.evo.stage = 4;
  rebuildDerived(s);
  grow(s, { x: 0, y: 0 }, { x: len, y: 0 });
  expect(placeOrgan(s, type, x, 0).ok).toBe(true);
  [...s.organs.values()][0].building = 0;
  for (const k of ['biomasse', 'fer', 'chitine', 'neurogel', 'ichor', 'methane', 'or'] as const) s.stock[k] = 0;
  return s;
}
const organ0 = (s: GameState) => [...s.organs.values()][0];
const chitine = RECIPES.find((r) => r.out === 'chitine')!;
const MT = TENTACLE.moveTicks[1];

describe('glande de synthèse', () => {
  /** Fait passer un paquet par la glande posée en (3,0) et attend qu'il soit traité. */
  function feed(s: GameState, item: 'fer' | 'or' | 'biomasse' | 'ichor' | 'minerai_fer' | 'chitine' | 'methane'): void {
    seg(s, 4, 0)!.item = item;
    run(s, MT * 4);
  }

  it('avale un paquet de fer sur deux, puise la biomasse au stock et relâche la chitine', () => {
    const s = lineWith('glande', 3);
    s.stock.biomasse = GLAND_RESERVE + 10;
    feed(s, 'fer');
    // le premier passe : le joueur garde la moitié de son fer
    expect(s.stock.fer).toBe(1);
    expect(organ0(s).buf).toBeUndefined();
    seg(s, 4, 0)!.item = 'fer';
    run(s, MT + 1);
    expect(seg(s, 3, 0)!.item).toBe(null); // avalé : le segment est libre
    expect(organ0(s).buf).toEqual({ fer: 1, biomasse: 2 });
    expect(s.stock.biomasse).toBe(GLAND_RESERVE + 8);
    run(s, chitine.ticks + MT * 2 + 4);
    expect(s.stock.chitine).toBe(1);
    expect(s.stats.absorbed.chitine).toBe(1);
    expect(s.stock.fer).toBe(1);
    expect(organ0(s).buf).toEqual({ fer: 0, biomasse: 0 });
    expect(GLAND_EVERY).toBe(2);
  });

  it('attend `ticks` tics une fois la recette complète', () => {
    const s = lineWith('glande', 2);
    organ0(s).buf = { fer: 1, biomasse: 2 };
    run(s, chitine.ticks);
    expect(seg(s, 2, 0)!.item).toBe(null);
    run(s, 1);
    expect(seg(s, 2, 0)!.item).toBe('chitine');
    run(s, MT);
    expect(s.stock.chitine).toBe(1);
  });

  it('respecte la réserve de biomasse du stock', () => {
    const s = lineWith('glande', 3);
    s.stock.biomasse = GLAND_RESERVE + 1;
    organ0(s).pass = 1;
    feed(s, 'fer');
    run(s, 200);
    expect(organ0(s).buf).toEqual({ fer: 1 });
    expect(s.stock.biomasse).toBe(GLAND_RESERVE + 1);
    expect(s.stock.chitine).toBe(0);
    s.stock.biomasse = GLAND_RESERVE + 2;
    run(s, 200);
    expect(s.stock.chitine).toBe(1);
    expect(s.stock.biomasse).toBe(GLAND_RESERVE);
  });

  it("fabrique le neurogel sur une ligne d'or, mais pas sans méthane en stock", () => {
    const s = lineWith('glande', 3);
    organ0(s).pass = 1;
    feed(s, 'or');
    run(s, 200);
    expect(organ0(s).buf).toEqual({ or: 1 });
    expect(s.stock.neurogel).toBe(0);
    s.stock.methane = 5;
    run(s, 200);
    expect(s.stock.neurogel).toBe(1);
    expect(s.stock.methane).toBe(3);
    expect(s.stock.or).toBe(0);
  });

  it('tampon plein : le surplus passe ; ce qui n\'est pas une matière principale passe toujours', () => {
    const s = lineWith('glande', 3);
    for (let i = 0; i < (GLAND_BUFFER + 2) * 2; i++) feed(s, 'fer');
    // sans biomasse en stock, le fer avalé attend dans le tampon, jusqu'à GLAND_BUFFER
    expect(organ0(s).buf).toEqual({ fer: GLAND_BUFFER });
    expect(s.stock.fer).toBe(GLAND_BUFFER + 4);
    // la biomasse et le méthane de la ligne ne sont jamais avalés, ni la chitine déjà faite
    for (const item of ['ichor', 'minerai_fer', 'chitine', 'biomasse', 'methane'] as const) {
      feed(s, item);
      feed(s, item);
      expect(s.stock[item]).toBe(2);
    }
    expect(organ0(s).buf).toEqual({ fer: GLAND_BUFFER });
  });

  it('ne bloque pas une ligne saturée et sort quand même son produit', () => {
    const s = lineWith('glande', 3);
    setNode(9, 0, NodeKind.Arbre, 500);
    grow0(s, { x: 8, y: 0 }, { x: 9, y: 0 });
    s.stock.biomasse = GLAND_RESERVE + 2 * GLAND_BUFFER;
    organ0(s).buf = { fer: GLAND_BUFFER };
    run(s, 600);
    expect(s.stock.chitine).toBe(GLAND_BUFFER);
    expect(organ0(s).buf!.fer).toBe(0);
    // et la biomasse continue de couler au débit normal de la ligne
    const bio = s.stock.biomasse;
    run(s, MT * 20);
    expect(s.stock.biomasse - bio).toBeGreaterThanOrEqual(18);
  });

  it('en construction ou coupée du cerveau, elle laisse tout passer', () => {
    const s = lineWith('glande', 3);
    s.stock.biomasse = 500;
    organ0(s).building = 50;
    feed(s, 'fer');
    feed(s, 'fer');
    expect(s.stock.fer).toBe(2);
    expect(organ0(s).buf).toBeUndefined();
    expect(s.stock.biomasse).toBe(500);
  });

  it('retirée ou détruite : le contenu du tampon est perdu', () => {
    const s = lineWith('glande', 3);
    organ0(s).buf = { fer: 1, biomasse: 2 };
    expect(removeAt(s, 3, 0).ok).toBe(true);
    expect(s.organs.size).toBe(0);
    const before = { ...s.stock };
    run(s, 200);
    expect(s.stock.chitine).toBe(0);
    expect(s.stock.fer).toBe(before.fer);
    // le segment est redevenu une ligne ordinaire
    feed(s, 'fer');
    feed(s, 'fer');
    expect(s.stock.fer).toBe(before.fer + 2);
  });

  it('le tampon et le compteur survivent à la sauvegarde', () => {
    const s = lineWith('glande', 3);
    s.stock.biomasse = GLAND_RESERVE + 10;
    feed(s, 'fer');
    organ0(s).buf = { or: 1 };
    const t = deserialize(serialize(s));
    expect(organ0(t).buf).toEqual({ or: 1 });
    expect(organ0(t).pass).toBe(1);
    feed(t, 'fer');
    run(t, 100);
    expect(t.stock.chitine).toBe(1);
    expect(t.stock.fer).toBe(1);
  });

  it('le tourniquet reste équitable en amont d\'une glande', () => {
    const s = makeState(2000);
    s.stock.fer = 100; s.evo.stage = 2;
    rebuildDerived(s);
    setNode(8, 0, NodeKind.Arbre, 300);
    setNode(5, 4, NodeKind.Arbre, 300);
    grow(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    grow(s, { x: 5, y: 0 }, { x: 5, y: 4 });
    placeOrgan(s, 'glande', 5, 0);
    organ0(s).building = 0;
    run(s, 300);
    const a0 = seg(s, 6, 0)!.flowed, b0 = seg(s, 5, 1)!.flowed;
    run(s, 1500);
    const a = seg(s, 6, 0)!.flowed - a0, b = seg(s, 5, 1)!.flowed - b0;
    expect(a).toBeGreaterThan(50);
    expect(Math.abs(a - b)).toBeLessThanOrEqual(2);
    expect(organ0(s).buf).toBeUndefined(); // la biomasse de la ligne n'est pas avalée
  });
});

describe('vortex', () => {
  it('livre tout de suite au cerveau contre un peu de méthane', () => {
    const s = lineWith('vortex', 7);
    s.stock.methane = 1;
    seg(s, 8, 0)!.item = 'fer';
    run(s, MT + 1);
    expect(s.stock.fer).toBe(1);
    expect(s.stats.absorbed.fer).toBe(1);
    expect(s.stock.methane).toBeCloseTo(1 - (ORGANS.vortex.ammo!.methane as number), 8);
    expect(seg(s, 7, 0)!.item).toBe(null);
  });

  it('sans méthane, le paquet continue normalement', () => {
    const s = lineWith('vortex', 7);
    seg(s, 8, 0)!.item = 'fer';
    run(s, MT + 1);
    expect(s.stock.fer).toBe(0);
    expect(seg(s, 7, 0)!.item).toBe('fer');
    run(s, MT * 6 - 2);
    expect(s.stock.fer).toBe(0);
    run(s, 2);
    expect(s.stock.fer).toBe(1);
  });

  it('avale aussi ce que son propre segment absorbe, avec un effet de temps en temps', () => {
    const s = lineWith('vortex', 8);
    s.stock.methane = 50;
    setNode(9, 0, NodeKind.Arbre, 100);
    grow0(s, { x: 8, y: 0 }, { x: 9, y: 0 });
    run(s, 9 * 100 + 60);
    expect(s.stock.biomasse).toBe(100);
    expect(seg(s, 5, 0)!.flowed).toBe(0); // rien n'a parcouru la ligne
    expect(s.stock.methane).toBeCloseTo(50 - 100 * (ORGANS.vortex.ammo!.methane as number), 6);
    expect(s.fx.filter((f) => f.kind === 'absorbe').length).toBeGreaterThan(0);
  });

  it('en construction, il ne fait rien', () => {
    const s = lineWith('vortex', 7);
    s.stock.methane = 1;
    organ0(s).building = 10;
    seg(s, 8, 0)!.item = 'fer';
    run(s, MT + 1);
    expect(s.stock.fer).toBe(0);
    expect(s.stock.methane).toBe(1);
  });
});

/** Nombre de changements de direction le long d'un tracé (depuis `from`). */
function turns(path: { x: number; y: number }[]): number {
  let n = 0;
  for (let i = 2; i < path.length; i++) {
    const ax = path[i - 1].x - path[i - 2].x, ay = path[i - 1].y - path[i - 2].y;
    const bx = path[i].x - path[i - 1].x, by = path[i].y - path[i - 1].y;
    if (ax !== bx || ay !== by) n++;
  }
  return n;
}

describe('tracés droits', () => {
  it('en terrain libre : deux segments droits et un seul coude, sans allonger', () => {
    const s = makeState();
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 5, y: 0 });
    for (const [tx, ty] of [[25, 17], [30, -9], [-12, 20], [5, 30], [-20, -3]]) {
      const plan = planGrowth(s, { x: 5, y: 0 }, { x: tx, y: ty });
      expect(plan.ok).toBe(true);
      expect(plan.path.length).toBe(Math.abs(tx - 5) + Math.abs(ty));
      expect(turns([{ x: 5, y: 0 }, ...plan.path])).toBeLessThanOrEqual(1);
      expect(plan.path[plan.path.length - 1]).toEqual({ x: tx, y: ty });
    }
  });

  it('depuis le cerveau : un seul coude au plus', () => {
    const s = makeState();
    rebuildDerived(s);
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 22, y: 13 });
    expect(plan.path.length).toBe(21 + 12);
    expect(turns(plan.path)).toBeLessThanOrEqual(1);
  });

  it('autour d\'un obstacle : toujours un plus court chemin, avec peu de virages', () => {
    const s = makeState();
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 3, y: 0 });
    // mur vertical en x = 10, de y = -6 à y = 6
    for (let y = -6; y <= 6; y++) setTerrain(10, y, Terrain.Roche);
    const plan = planGrowth(s, { x: 3, y: 0 }, { x: 20, y: 0 });
    expect(plan.ok).toBe(true);
    // plus court chemin : 17 de large + 2 x 7 de détour
    expect(plan.path.length).toBe(17 + 14);
    expect(turns([{ x: 3, y: 0 }, ...plan.path])).toBeLessThanOrEqual(4);
    expect(plan.path[plan.path.length - 1]).toEqual({ x: 20, y: 0 });
    for (const p of plan.path) expect(p.x === 10 && Math.abs(p.y) <= 6).toBe(false);
  });

  it('la longueur reste celle du plus court chemin dans un terrain encombré', () => {
    const s = makeState();
    rebuildDerived(s);
    // semis déterministe de rochers
    const rock = new Set<number>();
    let h = 12345;
    for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) {
      h = (Math.imul(h, 1103515245) + 12345) | 0;
      if (((h >>> 16) & 7) < 2 && (Math.abs(x) > 2 || Math.abs(y) > 2)) { setTerrain(x, y, Terrain.Roche); rock.add(tkey(x, y)); }
    }
    for (const [tx, ty] of [[15, 9], [-14, 12], [8, -16], [-17, -15]]) {
      if (rock.has(tkey(tx, ty))) continue;
      // largeur d'abord, depuis les 9 tuiles du cerveau
      const dist = new Map<number, number>();
      const queue: number[][] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { dist.set(tkey(dx, dy), 0); queue.push([dx, dy]); }
      for (let i = 0; i < queue.length; i++) {
        const [x, y] = queue[i];
        const d = dist.get(tkey(x, y))!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = tkey(nx, ny);
          if (Math.abs(nx) > 30 || Math.abs(ny) > 30 || dist.has(k) || rock.has(k)) continue;
          dist.set(k, d + 1); queue.push([nx, ny]);
        }
      }
      const want = dist.get(tkey(tx, ty));
      if (want === undefined) continue;
      const plan = planGrowth(s, { x: 0, y: 0 }, { x: tx, y: ty });
      expect(plan.path.length).toBe(want);
      expect(plan.path[plan.path.length - 1]).toEqual({ x: tx, y: ty });
    }
  });

  it("l'aperçu reste rapide (tracé de 60 tuiles en terrain libre)", () => {
    const s = makeState();
    rebuildDerived(s);
    planGrowth(s, { x: 0, y: 0 }, { x: 35, y: 26 });
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) planGrowth(s, { x: 0, y: 0 }, { x: 35 - (i % 5), y: 26 });
    expect((performance.now() - t0) / 50).toBeLessThan(3);
  });
});

describe('cerveau qui grandit', () => {
  /** État au stade 1 prêt à passer au stade 2, avec une ligne (2,0)..(8,0) et une branche (2,1)..(2,5). */
  function ready(): GameState {
    const s = makeState(5000);
    s.stock.fer = 500;
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    grow(s, { x: 2, y: 0 }, { x: 2, y: 5 });
    return s;
  }

  it('limite le nombre de tentacules qui partent du cerveau', () => {
    const s = makeState(5000);
    rebuildDerived(s);
    expect(brainRadius(s)).toBe(1);
    expect(maxRoots(s)).toBe(BRAIN.sizes[1].roots);
    expect(rootCount(s)).toBe(0);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 8, y: 0 }).ok).toBe(true);
    expect(rootCount(s)).toBe(1); // la pousse compte avant même son premier segment
    expect(startGrowth(s, { x: 0, y: 0 }, { x: -8, y: 0 }).ok).toBe(true);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 0, y: 8 }).ok).toBe(true);
    expect(rootCount(s)).toBe(3);
    const plan = planGrowth(s, { x: 0, y: 0 }, { x: 0, y: -8 });
    expect(plan.ok).toBe(false);
    expect(plan.reason).toBe('Le cerveau ne peut porter que 3 tentacules à ce stade. Fais-le évoluer, ou branche-toi sur un tentacule existant.');
    expect(plan.path.length).toBe(7); // le tracé reste fourni pour l'aperçu
    const bio = s.stock.biomasse;
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 0, y: -8 }).ok).toBe(false);
    expect(s.stock.biomasse).toBe(bio);
    while (s.growth.length > 0) run(s, 1);
    expect(rootCount(s)).toBe(3);
    // se brancher sur un tentacule existant reste permis
    expect(startGrowth(s, { x: 4, y: 0 }, { x: 4, y: -6 }).ok).toBe(true);
    // un stade de plus : le cerveau porte plus de tentacules
    s.evo.stage = 2;
    expect(maxRoots(s)).toBe(BRAIN.sizes[2].roots);
    expect(planGrowth(s, { x: 0, y: 0 }, { x: 0, y: -8 }).ok).toBe(true);
  });

  it('au passage de stade, absorbe les segments sous lui et fait de leurs enfants des racines', () => {
    const s = ready();
    seg(s, 2, 0)!.item = 'fer';
    seg(s, 2, 2)!.item = 'biomasse';
    seg(s, 5, 0)!.item = 'fer';
    const fer = s.stock.fer, hp = s.brain.hp;
    s.brain.hp = hp - 100;
    expect(evolve(s, 'stade2').ok).toBe(true);
    expect(brainRadius(s)).toBe(2);
    expect(isBrainTile(s, 2, 2)).toBe(true);
    expect(isBrainTile(s, 3, 0)).toBe(false);
    for (const [x, y] of [[2, 0], [2, 1], [2, 2]]) expect(seg(s, x, y)).toBeUndefined();
    expect(seg(s, 3, 0)).toMatchObject({ parent: -1, connected: true });
    expect(seg(s, 2, 3)).toMatchObject({ parent: -1, connected: true });
    expect(seg(s, 4, 0)!.parent).toBe(tkey(3, 0));
    expect(rootCount(s)).toBe(2);
    // paquets en transit sous le cerveau : livrés (le fer du stade est payé à part)
    const cost = 60;
    expect(s.stock.fer).toBe(fer - cost + 1);
    expect(seg(s, 5, 0)!.item).toBe('fer');
    // points de vie : le maximum monte, la vie gagne la différence
    expect(s.brain.maxHp).toBe(BRAIN.sizes[2].hp);
    expect(s.brain.hp).toBe(hp - 100 + BRAIN.sizes[2].hp - BRAIN.sizes[1].hp);
    // le tapis du cerveau s'élargit
    expect(s.tapis.has(tkey(0, -BRAIN.sizes[2].tapis))).toBe(true);
    // et le réseau tourne toujours : le paquet arrive au cerveau
    run(s, 60);
    expect(s.stock.fer).toBe(fer - cost + 2);
    // tout est cohérent après une reconstruction complète
    const snap = JSON.stringify([...s.segments]);
    s.dirty = true; rebuildDerived(s);
    expect(JSON.stringify([...s.segments])).toBe(snap);
  });

  it('rembourse en entier les organes, avale les nœuds et annule les pousses sous le cerveau agrandi', () => {
    const s = ready();
    expect(placeOrgan(s, 'epine', -2, 2).ok).toBe(true);
    expect(placeOrgan(s, 'epine', 4, 2).ok).toBe(true);
    setNode(-2, -2, NodeKind.Arbre, 20);
    setNode(1, -2, NodeKind.GisementFer, 7);
    // une pousse qui longe le cerveau, à travers la future zone
    expect(startGrowth(s, { x: 3, y: 0 }, { x: 3, y: -1 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(startGrowth(s, { x: 3, y: -1 }, { x: -6, y: -2 }).ok).toBe(true);
    const job = s.growth[0];
    expect(job.path.some((p) => Math.abs(p.x) <= 2 && Math.abs(p.y) <= 2)).toBe(true);
    const bio = s.stock.biomasse, left = job.path.length;
    expect(evolve(s, 'stade2').ok).toBe(true);
    expect(s.growth.length).toBe(0);
    expect(s.organs.size).toBe(1);
    expect([...s.organs.values()][0]).toMatchObject({ x: 4, y: 2 });
    expect(s.organAt.has(tkey(-2, 2))).toBe(false);
    // 150 du stade, + 25 de l'épine, + 20 de l'arbre, + la pousse annulée
    expect(s.stock.biomasse).toBe(bio - 300 + 25 + 20 + left * 2);
    expect(s.stock.minerai_fer).toBe(7);
    expect(canPlaceOrgan(s, 'epine', -2, 2).ok).toBe(false);
    expect(canPlaceOrgan(s, 'epine', -3, 2).ok).toBe(true);
  });

  it('le nombre de racines peut dépasser le maximum après la croissance : seul l\'ajout est bloqué', () => {
    const s = makeState(50000);
    s.stock.fer = 5000; s.stock.or = 5000; s.stock.chitine = 5000;
    s.evo.stage = 2;
    s.brain.r = 2;
    rebuildDerived(s);
    // un peigne de 7 branches part d'un tronc qui longe le cerveau
    grow(s, { x: 0, y: 0 }, { x: 3, y: -3 });
    for (let y = -3; y <= 3; y++) if (!seg(s, 3, y)) grow(s, { x: 3, y: y - 1 }, { x: 3, y });
    for (let y = -3; y <= 3; y++) grow(s, { x: 3, y }, { x: 6, y });
    for (let y = 4; y <= 8; y++) grow(s, { x: 3, y: y - 1 }, { x: 3, y });
    for (let y = 4; y <= 8; y++) grow(s, { x: 3, y }, { x: 6, y });
    expect(evolve(s, 'stade3').ok).toBe(true);
    expect(brainRadius(s)).toBe(3);
    // 7 branches coupées net par le bord du cerveau, plus le tronc qui continue en dessous
    expect(rootCount(s)).toBe(8);
    s.evo.stage = 2; // (pour le test : un maximum plus bas que le nombre de racines)
    expect(rootCount(s)).toBeGreaterThan(maxRoots(s));
    expect(planGrowth(s, { x: 0, y: 0 }, { x: -8, y: 0 }).ok).toBe(false);
    expect(planGrowth(s, { x: 6, y: 0 }, { x: 9, y: 0 }).ok).toBe(true);
    for (const g of s.segments.values()) expect(g.connected).toBe(true);
  });

  it('sauvegarde aller-retour avec un cerveau de rayon 2', () => {
    const s = ready();
    evolve(s, 'stade2');
    run(s, 5);
    const t = deserialize(serialize(s));
    expect(t.brain).toEqual(s.brain);
    expect(brainRadius(t)).toBe(2);
    expect([...t.tapis].sort()).toEqual([...s.tapis].sort());
    expect([...t.segments]).toEqual([...s.segments]);
    expect(rootCount(t)).toBe(2);
    expect(isBrainTile(t, -2, 2)).toBe(true);
  });

  it('ancienne sauvegarde sans rayon : le cerveau prend la taille de son stade au chargement', () => {
    const s = ready();
    s.evo.stage = 2; // ancien jeu : stade 2 mais cerveau de 3x3
    seg(s, 2, 1)!.item = 'fer';
    const raw = JSON.parse(serialize(s));
    delete raw.brain.r;
    const t = deserialize(JSON.stringify(raw));
    expect(t.brain.r).toBe(2);
    expect(t.brain.maxHp).toBe(BRAIN.sizes[2].hp);
    expect(seg(t, 2, 0)).toBeUndefined();
    expect(seg(t, 3, 0)).toMatchObject({ parent: -1, connected: true });
    expect(seg(t, 2, 3)).toMatchObject({ parent: -1, connected: true });
    expect(t.stock.fer).toBe(s.stock.fer + 1);
    // une sauvegarde de stade 1 sans rayon reste en 3x3
    const u = ready();
    const raw1 = JSON.parse(serialize(u));
    delete raw1.brain.r;
    const v = deserialize(JSON.stringify(raw1));
    expect(v.brain.r).toBe(1);
    expect(v.segments.size).toBe(u.segments.size);
  });
});

describe('enracinement', () => {
  it('un tracé ne s\'enracine pas sur un gisement qu\'il ne fait que traverser, mais bien sur les arbres et sur sa dernière tuile', () => {
    const s = makeState(2000);
    rebuildDerived(s);
    setNode(4, 0, NodeKind.GisementFer, 50);
    setNode(6, 0, NodeKind.Arbre, 5);
    setNode(9, 0, NodeKind.GisementOr, 4);
    grow(s, { x: 0, y: 0 }, { x: 9, y: 0 });
    expect(seg(s, 4, 0)!.rooted).toBe(false);
    expect(seg(s, 6, 0)!.rooted).toBe(true);
    expect(seg(s, 9, 0)!.rooted).toBe(true);
    run(s, 600);
    expect(s.stock.minerai_or).toBe(4);
    expect(s.stock.biomasse).toBeGreaterThan(0);
    expect(s.stock.minerai_fer).toBe(0);
    // viser le gisement lui-même l'enracine : c'est le bout du tracé
    setNode(4, 3, NodeKind.GisementFer, 3);
    grow(s, { x: 4, y: 0 }, { x: 4, y: 3 });
    expect(seg(s, 4, 3)!.rooted).toBe(true);
    run(s, 400);
    expect(s.stock.minerai_fer).toBe(3);
  });
});

describe('jonctions', () => {
  const key = (x: number, y: number) => tkey(x, y);
  /** Profondeur par la chaîne des parents ; échoue s'il y a un cycle. */
  function depth(s: GameState, x: number, y: number): number {
    let d = 0;
    for (let k = key(x, y); k !== -1; d++) {
      expect(d).toBeLessThanOrEqual(s.segments.size);
      const g = s.segments.get(k);
      expect(g).toBeDefined();
      k = g!.parent;
    }
    return d;
  }
  /** Toutes les chaînes de parents mènent au cerveau : c'est toujours un arbre. */
  function expectTree(s: GameState): void {
    for (const g of s.segments.values()) {
      expect(depth(s, g.x, g.y)).toBeGreaterThan(0);
      expect(g.connected).toBe(true);
    }
  }
  /** Tronc (2,0)..(3,0), puis une grande boucle (3,1)..(3,6)..(8,6)..(8,0) : (8,0) est à 19 segments du cerveau. */
  function loop(): GameState {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 3, y: 0 });
    grow(s, { x: 3, y: 0 }, { x: 3, y: 6 });
    grow(s, { x: 3, y: 6 }, { x: 8, y: 6 });
    grow(s, { x: 8, y: 6 }, { x: 8, y: 0 });
    expect(depth(s, 8, 0)).toBe(19);
    return s;
  }

  it('reconnecte une branche coupée : elle cesse de dépérir et ses paquets remontent', () => {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 12, y: 0 });
    grow(s, { x: 4, y: 0 }, { x: 4, y: 2 });
    grow(s, { x: 4, y: 2 }, { x: 7, y: 2 });
    expect(placeOrgan(s, 'epine', 11, 2).ok).toBe(true);
    const o = [...s.organs.values()][0];
    seg(s, 10, 0)!.item = 'ichor';
    damageSegment(s, key(5, 0), 1e9);
    run(s, 30);
    expect(seg(s, 7, 0)!.connected).toBe(false);
    expect(o.connected).toBe(false);
    expect(s.tapis.has(key(12, 2))).toBe(false);
    const hurt = seg(s, 9, 0)!.hp;
    expect(hurt).toBeLessThan(40);

    const plan = planGrowth(s, { x: 7, y: 2 }, { x: 7, y: 0 });
    expect(plan).toMatchObject({ ok: true, join: key(7, 0), joinKind: 'reconnecte', path: [{ x: 7, y: 1 }], cost: 2 });
    expect(startGrowth(s, { x: 7, y: 2 }, { x: 7, y: 0 }).ok).toBe(true);
    expect(s.growth[0].join).toBe(key(7, 0));
    run(s, 10);
    expect(s.growth.length).toBe(0);
    // le segment visé pend au tracé, et l'ancienne chaîne qui montait depuis lui est inversée
    expect(s.events.filter((e) => e.type === 'jonction')).toEqual([{ type: 'jonction', x: 7, y: 0, kind: 'reconnecte' }]);
    expect(seg(s, 7, 0)!.parent).toBe(key(7, 1));
    expect(seg(s, 6, 0)!.parent).toBe(key(7, 0));
    expect(seg(s, 8, 0)!.parent).toBe(key(7, 0));
    expectTree(s);
    expect(o.connected).toBe(true);
    expect(s.tapis.has(key(12, 2))).toBe(true);
    // elle ne dépérit plus, et le paquet resté en transit arrive au cerveau
    run(s, 600);
    for (let x = 6; x <= 12; x++) expect(seg(s, x, 0)).toBeDefined();
    expect(seg(s, 9, 0)!.hp).toBeGreaterThan(hurt);
    expect(s.stock.ichor).toBe(1);
  });

  it('reconnecte en repoussant sur la tuile même du segment détruit', () => {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 10, y: 0 });
    damageSegment(s, key(5, 0), 1e9);
    run(s, 5);
    expect(startGrowth(s, { x: 4, y: 0 }, { x: 6, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(seg(s, 5, 0)!.parent).toBe(key(4, 0));
    expect(seg(s, 6, 0)!.parent).toBe(key(5, 0));
    expectTree(s);
    expect(depth(s, 10, 0)).toBe(9);
  });

  it('tracé vide entre deux segments voisins : jonction immédiate et gratuite', () => {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 10, y: 0 });
    grow(s, { x: 4, y: 0 }, { x: 4, y: 1 });
    grow(s, { x: 4, y: 1 }, { x: 8, y: 1 });
    damageSegment(s, key(5, 0), 1e9);
    run(s, 5);
    const bio = s.stock.biomasse;
    const plan = planGrowth(s, { x: 7, y: 1 }, { x: 7, y: 0 });
    expect(plan).toMatchObject({ ok: true, path: [], cost: 0, join: key(7, 0), joinKind: 'reconnecte' });
    expect(startGrowth(s, { x: 7, y: 1 }, { x: 7, y: 0 }).ok).toBe(true);
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBe(bio);
    expect(seg(s, 7, 0)!.parent).toBe(key(7, 1));
    expectTree(s);
  });

  it('raccourci : le segment visé prend le bout du tracé pour parent', () => {
    const s = loop();
    seg(s, 8, 2)!.item = 'ichor';
    const plan = planGrowth(s, { x: 3, y: 0 }, { x: 8, y: 0 });
    expect(plan).toMatchObject({ ok: true, join: key(8, 0), joinKind: 'raccourci' });
    expect(plan.path).toEqual([4, 5, 6, 7].map((x) => ({ x, y: 0 })));
    expect(startGrowth(s, { x: 3, y: 0 }, { x: 8, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(s.events).toContainEqual({ type: 'jonction', x: 8, y: 0, kind: 'raccourci' });
    expect(seg(s, 8, 0)!.parent).toBe(key(7, 0));
    expect(depth(s, 8, 0)).toBe(7);
    // l'ancien tronçon amont reste en place et coule toujours vers le cerveau
    expect(seg(s, 8, 1)!.parent).toBe(key(8, 2));
    expectTree(s);
    run(s, 400);
    expect(s.stock.ichor).toBe(1);
  });

  it('cas inverse : le tracé (et son origine) coule vers le segment visé, sans cycle sur une boucle', () => {
    const s = loop();
    // du bout de la boucle vers son propre ancêtre (3,0)
    const plan = planGrowth(s, { x: 8, y: 0 }, { x: 3, y: 0 });
    expect(plan).toMatchObject({ ok: true, join: key(3, 0), joinKind: 'raccourci' });
    expect(plan.path).toEqual([7, 6, 5, 4].map((x) => ({ x, y: 0 })));
    expect(startGrowth(s, { x: 8, y: 0 }, { x: 3, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(seg(s, 4, 0)!.parent).toBe(key(3, 0));
    expect(seg(s, 7, 0)!.parent).toBe(key(6, 0));
    expect(seg(s, 8, 0)!.parent).toBe(key(7, 0));
    expect(depth(s, 8, 0)).toBe(7);
    expectTree(s);
    // le reste de la boucle se partage : chacun garde son chemin d'origine
    expect(seg(s, 8, 1)!.parent).toBe(key(8, 2));
    seg(s, 8, 0)!.item = 'ichor';
    run(s, 8 * 7 + 4);
    expect(s.stock.ichor).toBe(1);
    // refermer encore la boucle ne crée jamais de cycle
    startGrowth(s, { x: 8, y: 1 }, { x: 8, y: 0 });
    startGrowth(s, { x: 8, y: 0 }, { x: 8, y: 1 });
    startGrowth(s, { x: 3, y: 1 }, { x: 4, y: 0 });
    run(s, 50);
    expectTree(s);
  });

  it("cas inverse partiel : chaque tuile du tracé coule du côté le plus court, l'origine reste où elle est", () => {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 8, y: 0 });   // (8,0) à 7 segments
    grow(s, { x: 0, y: 0 }, { x: 0, y: 3 });   // (0,3) à 2 segments
    const plan = planGrowth(s, { x: 8, y: 0 }, { x: 0, y: 3 });
    expect(plan).toMatchObject({ ok: true, join: key(0, 3), joinKind: 'raccourci' });
    const path = plan.path, len = path.length;
    expect(startGrowth(s, { x: 8, y: 0 }, { x: 0, y: 3 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expectTree(s);
    expect(seg(s, 8, 0)!.parent).toBe(key(7, 0));
    let flipped = 0;
    for (let i = 0; i < len; i++) {
      const viaFrom = 7 + i + 1, viaTarget = 2 + (len - i);
      expect(depth(s, path[i].x, path[i].y)).toBe(Math.min(viaFrom, viaTarget));
      if (viaTarget < viaFrom) flipped++;
    }
    expect(flipped).toBeGreaterThan(0);
    expect(flipped).toBeLessThan(len);
  });

  it('refuse quand rien ne serait raccourci, en donnant le tracé', () => {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    grow(s, { x: 2, y: 0 }, { x: 2, y: 1 });
    grow(s, { x: 2, y: 1 }, { x: 8, y: 1 });
    const near = planGrowth(s, { x: 8, y: 1 }, { x: 8, y: 0 });
    expect(near).toMatchObject({ ok: false, path: [], join: key(8, 0), joinKind: 'raccourci' });
    expect(near.reason).toBe('Ces deux tentacules sont déjà reliés au cerveau par un chemin plus court.');
    grow(s, { x: 8, y: 1 }, { x: 8, y: 3 });
    grow(s, { x: 8, y: 0 }, { x: 10, y: 0 });
    grow(s, { x: 10, y: 0 }, { x: 10, y: 2 });
    const far = planGrowth(s, { x: 8, y: 3 }, { x: 10, y: 2 });
    expect(far.ok).toBe(false);
    expect(far.path.length).toBeGreaterThan(0);
    expect(far.join).toBe(key(10, 2));
    const snap = JSON.stringify([...s.segments]);
    expect(startGrowth(s, { x: 8, y: 3 }, { x: 10, y: 2 }).ok).toBe(false);
    expect(JSON.stringify([...s.segments])).toBe(snap);
    // viser son propre parent ou son propre enfant ne change rien non plus
    expect(planGrowth(s, { x: 5, y: 0 }, { x: 4, y: 0 }).ok).toBe(false);
    expect(planGrowth(s, { x: 5, y: 0 }, { x: 6, y: 0 }).ok).toBe(false);
  });

  it('rejoindre le cerveau respecte la limite de racines', () => {
    const s = makeState(5000);
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 4, y: 0 });
    grow(s, { x: 0, y: 0 }, { x: -4, y: 0 });
    grow(s, { x: 0, y: 0 }, { x: 0, y: -4 });
    grow(s, { x: 3, y: 0 }, { x: 3, y: 2 });
    grow(s, { x: 3, y: 2 }, { x: 0, y: 2 });
    expect(depth(s, 0, 2)).toBe(7);
    const full = planGrowth(s, { x: 0, y: 0 }, { x: 0, y: 2 });
    expect(full).toMatchObject({ ok: false, path: [], join: key(0, 2) });
    expect(full.reason).toContain('Le cerveau ne peut porter que 3 tentacules');
    s.evo.stage = 2; // (cerveau laissé en 3x3 pour le test : seule la limite change)
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 0, y: 2 }).ok).toBe(true);
    expect(seg(s, 0, 2)!.parent).toBe(-1);
    expect(rootCount(s)).toBe(4);
    expectTree(s);
  });

  it('une jonction devenue impossible pendant la pousse est simplement abandonnée', () => {
    const s = loop();
    expect(startGrowth(s, { x: 3, y: 0 }, { x: 8, y: 0 }).ok).toBe(true);
    run(s, 3);
    removeAt(s, 8, 0);
    while (s.growth.length > 0) run(s, 1);
    expect(seg(s, 7, 0)).toBeDefined();
    expect(s.events).toContainEqual({ type: 'jonctionRatee', x: 8, y: 0 });
    expect(s.events.some((e) => e.type === 'jonction')).toBe(false);
    expectTree(s);
  });

  it('sauvegarde aller-retour avec une pousse en cours qui porte join', () => {
    const s = loop();
    expect(startGrowth(s, { x: 3, y: 0 }, { x: 8, y: 0 }).ok).toBe(true);
    run(s, 8);
    expect(s.growth[0].index).toBeGreaterThan(0);
    const t = deserialize(serialize(s));
    expect(t.growth).toEqual(s.growth);
    expect(t.growth[0].join).toBe(key(8, 0));
    while (t.growth.length > 0) run(t, 1);
    expect(seg(t, 8, 0)!.parent).toBe(key(7, 0));
    expectTree(t);
    while (s.growth.length > 0) run(s, 1);
    expect([...t.segments]).toEqual([...s.segments]);
  });
});

describe('sauvegarde', () => {
  it('aller-retour : le réseau est conservé et continue de tourner à l\'identique', () => {
    const s = makeState(300);
    rebuildDerived(s);
    setNode(8, 0, NodeKind.Arbre, 200);
    setNode(5, 4, NodeKind.Arbre, 200);
    grow(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    grow(s, { x: 5, y: 0 }, { x: 5, y: 4 });
    placeOrgan(s, 'epine', 3, 2);
    startGrowth(s, { x: 8, y: 0 }, { x: 12, y: 0 });
    run(s, 37);
    s.events = []; s.fx = [];
    const sorted = (g: GameState): string => {
      g.tapis = new Set([...g.tapis].sort());
      return serialize(g);
    };
    const text = sorted(s);
    const t = deserialize(text);
    expect(t.segments.size).toBe(s.segments.size);
    expect(t.growth).toEqual(s.growth);
    expect([...t.tapis].sort()).toEqual([...s.tapis].sort());
    expect([...t.organAt]).toEqual([...s.organAt]);
    expect(sorted(t)).toBe(text);
    // même état initial des nœuds pour les deux : on fait tourner l'un puis l'autre
    // sur des segments non enracinés pour comparer la circulation pure
    for (const g of s.segments.values()) g.rooted = false;
    for (const g of t.segments.values()) g.rooted = false;
    run(s, 80);
    run(t, 80);
    s.events = []; s.fx = []; t.events = []; t.fx = [];
    expect(sorted(t)).toBe(sorted(s));
    expect(t.stock.biomasse).toBeGreaterThan(0);
  });

  it('rebuildDerived retrouve connected, tapis et organes', () => {
    const s = makeState(300);
    s.stock.fer = 50;
    s.evo.stage = 2;
    rebuildDerived(s);
    grow(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    placeOrgan(s, 'digesteur', 7, 0);
    placeOrgan(s, 'epine', 7, 2);
    // coupe « à la main » : le segment 5 disparaît
    s.segments.delete(tkey(5, 0));
    for (const g of s.segments.values()) g.connected = true;
    s.tapis.clear(); s.organAt.clear();
    rebuildDerived(s);
    expect(seg(s, 4, 0)!.connected).toBe(true);
    expect(seg(s, 6, 0)!.connected).toBe(false);
    expect(s.tapis.has(tkey(0, -6))).toBe(true); // rayon du tapis du cerveau au stade 2
    expect(s.tapis.has(tkey(5, 5))).toBe(false);
    expect(s.tapis.has(tkey(5, 0))).toBe(true);
    expect(s.tapis.has(tkey(7, 2))).toBe(false);
    expect(s.organAt.size).toBe(2);
    expect([...s.organs.values()].every((o) => !o.connected)).toBe(true);
    expect(s.dirty).toBe(false);
  });
});

describe('performance', () => {
  it('5000 segments : un tic en moins de 1 ms en moyenne', () => {
    const s = makeState(1e6);
    rebuildDerived(s);
    // peigne : un tronc et des branches, tout enraciné sur des arbres aux extrémités
    let y = 0;
    grow(s, { x: 0, y: 0 }, { x: 50, y: 0 });
    while (s.segments.size < 5000) {
      y += 3;
      grow(s, { x: 50, y: y - 3 }, { x: 50, y });
      setNode(1, y, NodeKind.Arbre, 60000);
      setNode(99, y, NodeKind.Arbre, 60000);
      grow(s, { x: 50, y }, { x: 1, y });
      grow(s, { x: 50, y }, { x: 99, y });
    }
    expect(s.segments.size).toBeGreaterThanOrEqual(5000);
    run(s, 300);
    const t0 = performance.now();
    run(s, 600);
    const ms = (performance.now() - t0) / 600;
    expect(s.stats.absorbed.biomasse).toBeGreaterThan(0);
    expect(ms).toBeLessThan(1);
    // reconstruction complète après une coupe : rare, mais doit rester légère
    const t1 = performance.now();
    for (let i = 0; i < 20; i++) { s.dirty = true; rebuildDerived(s); }
    const rebuild = (performance.now() - t1) / 20;
    expect(rebuild).toBeLessThan(15);
    // coupes en plein assaut : voie incrémentale, puis comparaison avec une reconstruction complète
    const keys = [...s.segments.keys()];
    const t2 = performance.now();
    let cuts = 0;
    for (let i = keys.length - 7; i > 300 && cuts < 60; i -= 83) { // des extrémités vers le tronc
      if (!s.segments.get(keys[i])?.connected) continue;
      damageSegment(s, keys[i], 9999);
      if (cuts % 2 === 0) run(s, 1); // parfois deux coupes dans le même tic
      cuts++;
    }
    run(s, 1);
    const cut = (performance.now() - t2) / cuts;
    expect(cuts).toBeGreaterThan(20);
    expect(cut).toBeLessThan(3);
    const snap = (g: GameState): string => JSON.stringify([
      [...g.tapis].sort(), [...g.segments.values()].map((x) => x.connected),
    ]);
    const incremental = snap(s);
    s.dirty = true;
    rebuildDerived(s);
    expect(snap(s)).toBe(incremental);
    run(s, 50);
    console.log(`coupe + tic: ${cut.toFixed(3)} ms (${cuts} coupes)`);
    console.log(`tic: ${ms.toFixed(3)} ms, reconstruction: ${rebuild.toFixed(2)} ms, segments: ${s.segments.size}`);
  });
});
