import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { ORGANS, TENTACLE } from '../src/content/content';
import { placeOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import {
  damageSegment, planGrowth, rebuildDerived, removeAt, startGrowth, tickTentacles,
} from '../src/sim/tentacles';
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
    expect(s.tapis.has(tkey(0, -4))).toBe(true); // rayon du cerveau
    expect(s.tapis.has(tkey(4, 4))).toBe(false);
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
