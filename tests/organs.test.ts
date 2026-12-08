import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { DIGESTS, GLAND_RESERVE, RECIPES, MYCELIUM_SPACING, BROOD_RESERVE, NID_REPAIR_PER_SEC, NID_RESERVE, SCAR_MAX, BASE_MODS, EVOLUTIONS, NODULE_MAX_ORES, NODULE_STOCK_CAP, ORGAN_WITHER_PER_SEC, TENTACLE, NODULE_MAX_TREES, NODULE_MIN_HOP, NODULE_RESERVE, NODULE_SPEND_SHARE, ORGAN_ORDER, ORGANS } from '../src/content/content';
import { deserialize, serialize } from '../src/sim/save';
import { evolve } from '../src/sim/evolution';
import { canPlaceOrgan, damageOrgan, isTunable, placeOrgan, sectorRadius, tickOrgans, tuneOrgan } from '../src/sim/organs';
import { damageSegment, rebuildDerived, removeAt, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { NodeKind, Terrain, TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld, setNode, setTerrain } from './_fauxMonde';
import { HEALING } from '../src/content/content';
import { meilleurParOp } from './_chrono';

// la cicatrisation automatique a ses propres tests (tentacles.test.ts, « cicatrisation ») : coupée ici
const HEAL_PER_SEC = HEALING.perSec;
beforeEach(() => { HEALING.perSec = 0; });
afterEach(() => { HEALING.perSec = HEAL_PER_SEC; });

function run(state: GameState, n: number): void {
  for (let i = 0; i < n; i++) { state.tick++; tickTentacles(state); tickOrgans(state); }
}
/** État au stade voulu, riche, avec un tentacule de (2,0) à (10,0). */
function base(stage = 3): GameState {
  const s = makeState(5000);
  s.stock.fer = 1000; s.stock.or = 1000;
  s.evo.stage = stage;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) run(s, 1);
  return s;
}
const organ = (s: GameState) => [...s.organs.values()][0];

beforeEach(() => resetWorld());

describe('pose', () => {
  it('pose une épine sur le tapis et paie', () => {
    const s = base(1);
    const bio = s.stock.biomasse;
    expect(canPlaceOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio);
    expect(placeOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio - 25);
    const o = organ(s);
    expect(o).toMatchObject({ type: 'epine', x: 8, y: 2, hp: 120, maxHp: 120, cooldown: 0, connected: true });
    expect(o.building).toBe(ORGANS.epine.buildTicks);
    expect(s.organAt.get(tkey(8, 2))).toBe(o.id);
  });

  it('applique organHp aux points de vie', () => {
    const s = base(1);
    s.evo.mods.organHp = 1.5;
    placeOrgan(s, 'epine', 8, 2);
    expect(organ(s).maxHp).toBe(180);
  });

  it('refuse les emplacements invalides pour un organe de tapis', () => {
    const s = base(1);
    setTerrain(8, 1, Terrain.Eau);
    setNode(7, 1, NodeKind.Arbre, 10);
    const cases: [number, number][] = [
      [8, 0],   // sur un segment
      [20, 20], // hors du tapis
      [1, 1],   // cerveau
      [8, 1],   // eau
      [7, 1],   // nœud
    ];
    for (const [x, y] of cases) {
      const r = canPlaceOrgan(s, 'epine', x, y);
      expect(r.ok, `${x},${y}`).toBe(false);
      expect(r.reason).toBeTruthy();
      expect(placeOrgan(s, 'epine', x, y).ok).toBe(false);
    }
    expect(s.organs.size).toBe(0);
    expect(placeOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(canPlaceOrgan(s, 'epine', 8, 2).ok).toBe(false); // déjà un organe
  });

  it('refuse si le stade ou le stock ne suffit pas', () => {
    const s = base(1);
    expect(canPlaceOrgan(s, 'paroi', 8, 2).ok).toBe(false);
    expect(canPlaceOrgan(s, 'couveuse', 8, 2).ok).toBe(false);
    s.evo.stage = 2;
    expect(canPlaceOrgan(s, 'paroi', 8, 2).ok).toBe(true);
    s.stock.fer = 5;
    const r = placeOrgan(s, 'paroi', 8, 2);
    expect(r.ok).toBe(false);
    expect(s.stock.fer).toBe(5);
    expect(s.organs.size).toBe(0);
  });

  it('le nodule se greffe sur un segment relié, un seul par segment', () => {
    const s = base(2);
    expect(canPlaceOrgan(s, 'nodule', 8, 2).ok).toBe(false); // pas un segment
    expect(placeOrgan(s, 'nodule', 8, 0).ok).toBe(true);
    const o = organ(s);
    expect(s.segments.get(tkey(8, 0))!.organ).toBe(o.id);
    expect(canPlaceOrgan(s, 'nodule', 8, 0).ok).toBe(false);
    // segment coupé : refus
    damageSegment(s, tkey(4, 0), 9999);
    run(s, 1);
    expect(canPlaceOrgan(s, 'nodule', 6, 0).ok).toBe(false);
    expect(canPlaceOrgan(s, 'nodule', 3, 0).ok).toBe(true);
  });
});

describe('vie des organes', () => {
  it('décompte la pousse', () => {
    const s = base(1);
    placeOrgan(s, 'epine', 8, 2);
    run(s, ORGANS.epine.buildTicks - 1);
    expect(organ(s).building).toBe(1);
    run(s, 5);
    expect(organ(s).building).toBe(0);
  });

  it('damageOrgan retire l\'organe à 0 hp', () => {
    const s = base(2);
    placeOrgan(s, 'nodule', 8, 0);
    const o = organ(s);
    damageOrgan(s, o.id, 100);
    expect(s.organs.size).toBe(1);
    expect(o.hp).toBe(50);
    damageOrgan(s, o.id, 100);
    expect(s.organs.size).toBe(0);
    expect(s.organAt.size).toBe(0);
    expect(s.segments.get(tkey(8, 0))!.organ).toBe(0);
    damageOrgan(s, o.id, 100); // sans effet
  });

  it('une paroi détruite libère sa tuile', () => {
    const s = base(2);
    placeOrgan(s, 'paroi', 8, 2);
    damageOrgan(s, organ(s).id, 9999);
    expect(s.organAt.has(tkey(8, 2))).toBe(false);
    expect(canPlaceOrgan(s, 'paroi', 8, 2).ok).toBe(true);
  });

  it('un organe coupé du réseau est inactif et dépérit lentement (ORGAN_WITHER_PER_SEC)', () => {
    const s = base(2);
    placeOrgan(s, 'epine', 8, 2);
    placeOrgan(s, 'nodule', 9, 0);
    damageSegment(s, tkey(5, 0), 9999);
    run(s, 1);
    const epine = [...s.organs.values()].find((o) => o.type === 'epine')!;
    expect(epine.connected).toBe(false);
    const b = epine.building;
    const hp = epine.hp;
    run(s, TPS);
    expect(epine.building).toBe(b);
    expect(epine.hp).toBeCloseTo(hp - ORGAN_WITHER_PER_SEC, 4);
    // le nodule en ligne disparaît avec son segment, qui dépérit à TENTACLE.witherPerSec
    const segLife = Math.ceil(40 / TENTACLE.witherPerSec);
    run(s, TPS * (segLife - 6));
    expect([...s.organs.values()].some((o) => o.type === 'nodule')).toBe(true);
    run(s, TPS * 8);
    expect([...s.organs.values()].some((o) => o.type === 'nodule')).toBe(false);
    // une épine tient environ une minute : le temps de rebrancher
    const life = ORGANS.epine.hp / ORGAN_WITHER_PER_SEC;
    expect(life).toBeGreaterThanOrEqual(45);
    expect(life).toBeLessThanOrEqual(90);
    expect(s.organs.size).toBe(1);
    run(s, TPS * life);
    expect(s.organs.size).toBe(0);
    expect(s.organAt.size).toBe(0);
  });

  it('un organe isolé se reconnecte quand un tentacule revient', () => {
    const s = base(1);
    placeOrgan(s, 'epine', 8, 2);
    damageSegment(s, tkey(8, 0), 9999);
    run(s, 1);
    expect(organ(s).connected).toBe(false);
    expect(startGrowth(s, { x: 7, y: 0 }, { x: 8, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(organ(s).connected).toBe(true);
  });
});

describe('couveuse', () => {
  it('fait éclore jusqu\'au plafond en payant chaque éclosion', () => {
    const s = base(3);
    placeOrgan(s, 'couveuse', 8, 2);
    const def = ORGANS.couveuse;
    run(s, def.buildTicks);
    expect(s.creatures.size).toBe(0);
    const bio = s.stock.biomasse;
    run(s, 1);
    expect(s.creatures.size).toBe(1);
    const c = [...s.creatures.values()][0];
    expect(c).toMatchObject({ type: 'rampant', x: 8.5, y: 2.5 });
    expect(s.stock.biomasse).toBe(bio - 18);
    run(s, (def.spawnTicks as number) - 1);
    expect(s.creatures.size).toBe(1);
    run(s, 2);
    expect(s.creatures.size).toBe(2);
    run(s, (def.spawnTicks as number) * 6);
    expect(s.creatures.size).toBe(def.brood);
    expect(s.stock.biomasse).toBe(bio - 18 * 4);
    // une seconde couveuse double le plafond
    placeOrgan(s, 'couveuse', 6, 2);
    run(s, (def.spawnTicks as number) * 8);
    expect(s.creatures.size).toBe(8);
  });

  it('ne fait pas éclore sous la réserve de biomasse (BROOD_RESERVE)', () => {
    const s = base(3);
    placeOrgan(s, 'couveuse', 8, 2);
    s.stock.biomasse = BROOD_RESERVE + 17;
    run(s, ORGANS.couveuse.buildTicks + 100);
    expect(s.creatures.size).toBe(0);
    expect(s.stock.biomasse).toBe(BROOD_RESERVE + 17);
    s.stock.biomasse = BROOD_RESERVE + 18;
    run(s, 1);
    expect(s.creatures.size).toBe(1);
    expect(s.stock.biomasse).toBe(BROOD_RESERVE);
  });
});

describe('matrice et plafond par type', () => {
  const countOf = (s: GameState, type: string): number => [...s.creatures.values()].filter((c) => c.type === type).length;

  it('la matrice fait éclore des broyeurs en payant biomasse et chitine', () => {
    const s = base(3);
    s.stock.chitine = 200;
    expect(placeOrgan(s, 'matrice', 8, 2).ok).toBe(true);
    const def = ORGANS.matrice;
    expect(s.stock.chitine).toBe(200 - (def.cost.chitine as number));
    const chitine = s.stock.chitine;
    run(s, def.buildTicks + 1);
    expect(countOf(s, 'broyeur')).toBe(1);
    expect(s.stock.chitine).toBe(chitine - (def.spawnCost!.chitine as number));
    run(s, (def.spawnTicks as number) * 5);
    expect(countOf(s, 'broyeur')).toBe(def.brood);
    expect(s.creatures.size).toBe(def.brood);
  });

  it('refuse la matrice sans chitine', () => {
    const s = base(3);
    expect(placeOrgan(s, 'matrice', 8, 2).ok).toBe(false);
  });

  it('le plafond se compte par type : rampants et broyeurs ne se gênent pas', () => {
    const s = base(3);
    s.stock.chitine = 500;
    placeOrgan(s, 'matrice', 8, 2);
    placeOrgan(s, 'couveuse', 6, 2);
    run(s, (ORGANS.matrice.spawnTicks as number) * 6);
    expect(countOf(s, 'rampant')).toBe(ORGANS.couveuse.brood);
    expect(countOf(s, 'broyeur')).toBe(ORGANS.matrice.brood);
    // des broyeurs en trop ne bloquent pas les rampants, et inversement
    for (const c of [...s.creatures.values()]) if (c.type === 'rampant') s.creatures.delete(c.id);
    for (let i = 0; i < 5; i++) {
      const id = s.nextId++;
      s.creatures.set(id, { id, type: 'broyeur', x: 0, y: 0, hp: 1, maxHp: 1, cooldown: 0, target: 0 });
    }
    run(s, (ORGANS.couveuse.spawnTicks as number) * 6);
    expect(countOf(s, 'rampant')).toBe(ORGANS.couveuse.brood);
    expect(countOf(s, 'broyeur')).toBe((ORGANS.matrice.brood as number) + 5);
  });

  it('chaque couveuse entretient ses propres créatures : celles parties ailleurs ne bloquent pas un autre nid', () => {
    const s = base(3);
    placeOrgan(s, 'couveuse', 8, 2);
    run(s, (ORGANS.couveuse.spawnTicks as number) * 6);
    const first = [...s.creatures.values()];
    expect(first.length).toBe(ORGANS.couveuse.brood);
    const home = first[0].home;
    expect(first.every((c) => c.home === home && home !== undefined)).toBe(true);
    // créatures sans foyer (ancienne sauvegarde) : elles ne comptent pour aucune couveuse
    for (let i = 0; i < 6; i++) { const id = s.nextId++; s.creatures.set(id, { id, type: 'rampant', x: 0, y: 0, hp: 1, maxHp: 1, cooldown: 0, target: 0 }); }
    placeOrgan(s, 'couveuse', 6, 2);
    run(s, (ORGANS.couveuse.spawnTicks as number) * 6);
    expect(countOf(s, 'rampant')).toBe(2 * (ORGANS.couveuse.brood as number) + 6);
  });

  it('couvées nombreuses : le plafond suit mods.brood', () => {
    const s = base(3);
    s.evo.mods.brood = 1.5;
    placeOrgan(s, 'couveuse', 8, 2);
    run(s, (ORGANS.couveuse.spawnTicks as number) * 10);
    expect(s.creatures.size).toBe(6);
  });

  it('une matrice en construction ou coupée ne compte pas dans le plafond', () => {
    const s = base(3);
    s.stock.chitine = 500;
    placeOrgan(s, 'couveuse', 8, 2);
    placeOrgan(s, 'couveuse', 6, 2);
    [...s.organs.values()][1].building = 1e9;
    run(s, (ORGANS.couveuse.spawnTicks as number) * 10);
    expect(s.creatures.size).toBe(ORGANS.couveuse.brood);
  });
});

describe('nodule', () => {
  const at = (s: GameState, x: number, y: number) => s.segments.get(tkey(x, y));
  /** Ligne (2,0)..(10,0) posée à la main, avec un nodule actif en (x,0). */
  function withNodule(x = 8, biomasse = 2000): GameState {
    const s = makeState(biomasse + 18 + 40);
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(placeOrgan(s, 'nodule', x, 0).ok).toBe(true);
    organ(s).building = 0;
    expect(s.stock.biomasse).toBe(biomasse);
    return s;
  }
  const autos = (s: GameState) => [...s.segments.values()].filter((g) => g.auto);

  it('est dans les premiers organes, se greffe sur un tentacule, secteur de 7 tuiles', () => {
    expect(ORGAN_ORDER.indexOf('nodule')).toBeLessThan(3);
    expect(ORGANS.nodule).toMatchObject({ name: 'Nodule', stage: 1, place: 'ligne', hp: 150, sector: 7 });
    expect(ORGANS.nodule.range).toBeUndefined();
    const s = makeState(500);
    rebuildDerived(s);
    expect(canPlaceOrgan(s, 'nodule', 5, 5).ok).toBe(false);
    expect(sectorRadius(s)).toBe(7);
    s.evo.mods.sector = 1.4;
    expect(sectorRadius(s)).toBeCloseTo(9.8);
  });

  it("(revue B2) un nodule ne rétracte pas, dans le même tic, la branche d'où un autre vient de lancer une pousse", () => {
    const s = withNodule(8);
    const a = organ(s);
    s.nextId = a.id + 15; // (décisions et rétractations des deux nodules tombent ainsi sur un même tic)
    expect(placeOrgan(s, 'nodule', 6, 0).ok).toBe(true);
    const b = [...s.organs.values()].find((o) => o.id !== a.id)!;
    b.building = 0;
    at(s, 10, 0)!.auto = true; // bout de ligne automatique, vide : B voudrait le rétracter
    setNode(14, 0, NodeKind.Arbre, 30);
    // un tic où A décide (sans rétracter) et où B rétracte
    let t = s.tick + 1;
    while (t < s.tick + 1000 && !((t + a.id * 7) % 45 === 0 && (t + a.id * 7) % 30 !== 0 && (t + b.id * 7) % 30 === 0)) t++;
    s.tick = t - 1;
    run(s, 1);
    expect(s.growth.length).toBe(1);
    expect(s.growth[0].fromKey).toBe(tkey(10, 0));
    expect(at(s, 10, 0)).toBeDefined();
    run(s, 30 * TPS);
    expect(s.events.some((e) => e.type === 'epuise' && e.x === 14 && e.y === 0)).toBe(true);
  });

  it('vide les arbres de son secteur sans intervention, puis rétracte ses branches', () => {
    const s = withNodule();
    const trees = [[8, 4], [6, -5], [12, 3], [9, -2], [8, 6]];
    for (const [x, y] of trees) setNode(x, y, NodeKind.Arbre, 6);
    const manual = s.segments.size;
    run(s, 60 * TPS);
    expect(s.stats.absorbed.biomasse).toBe(trees.length * 6);
    for (const [x, y] of trees) expect(s.events.some((e) => e.type === 'epuise' && e.x === x && e.y === y)).toBe(true);
    // les branches automatiques, vidées, se sont rétractées ; la ligne manuelle est intacte
    run(s, 60 * TPS);
    expect(autos(s).length).toBe(0);
    expect(s.segments.size).toBe(manual);
    expect(s.growth.length).toBe(0);
    expect(s.events.some((e) => e.type === 'coupe')).toBe(false);
  });

  it('une seule pousse à la fois, marquée auto et rattachée au nodule', () => {
    const s = withNodule();
    for (const [x, y] of [[8, 5], [8, -5], [11, 4], [5, 4]]) setNode(x, y, NodeKind.Arbre, 50);
    let most = 0;
    for (let i = 0; i < 400; i++) {
      run(s, 1);
      most = Math.max(most, s.growth.length);
      for (const job of s.growth) expect(job).toMatchObject({ auto: true, owner: organ(s).id });
    }
    expect(most).toBe(1);
    expect(autos(s).length).toBeGreaterThan(8);
    // les tuiles posées à la main ne sont pas marquées
    for (let x = 2; x <= 10; x++) expect(at(s, x, 0)!.auto).toBeUndefined();
  });

  it('respecte la réserve de biomasse', () => {
    const s = withNodule(8, NODULE_RESERVE + 5);
    setNode(8, 4, NodeKind.Arbre, 50);
    run(s, 300);
    // 4 tuiles = 8 de biomasse : le stock passerait sous la réserve
    expect(s.growth.length).toBe(0);
    expect(autos(s).length).toBe(0);
    expect(s.stock.biomasse).toBe(NODULE_RESERVE + 5);
    s.stock.biomasse = NODULE_RESERVE + 8;
    run(s, 300);
    expect(at(s, 8, 4)).toBeDefined();
  });

  it('ne vise pas hors de son secteur, et n\'en sort pas pour contourner', () => {
    const s = withNodule();
    setNode(8, 8, NodeKind.Arbre, 50);   // à 8 tuiles : hors secteur
    setNode(16, 0, NodeKind.GisementFer, 50);
    setNode(8, -7, NodeKind.Arbre, 50);  // dans le secteur, mais derrière un long mur
    for (let x = -4; x <= 20; x++) setTerrain(x, -3, Terrain.Roche);
    run(s, 40 * TPS);
    expect(autos(s).length).toBe(0);
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBe(2000);
    // l'échec est mémorisé sur l'organe (et sérialisable), pas retenté à chaque intervalle
    expect(Object.keys(organ(s).avoid ?? {})).toEqual([String(tkey(8, -7))]);
    // le secteur élargi par l'évolution atteint l'arbre à 8 tuiles
    s.evo.mods.sector = 1.4;
    run(s, 20 * TPS);
    expect(at(s, 8, 8)).toBeDefined();
  });

  it('priorité aux matières rares : le fer avant les arbres, même plus loin', () => {
    const s = withNodule();
    setNode(8, 2, NodeKind.Arbre, 50);
    setNode(8, -6, NodeKind.GisementFer, 50);
    run(s, 50);
    expect(s.growth.length).toBe(1);
    const end = s.growth[0].path[s.growth[0].path.length - 1];
    expect(end).toEqual({ x: 8, y: -6 });
    run(s, 20 * TPS);
    expect(at(s, 8, -6)!.rooted).toBe(true);
    expect(at(s, 8, 2)).toBeDefined();
  });

  it('rétracte une branche auto épuisée, un segment à la fois, mais jamais une branche manuelle', () => {
    const s = withNodule();
    // branche manuelle vers un arbre vite épuisé
    setNode(5, 4, NodeKind.Arbre, 2);
    expect(startGrowth(s, { x: 5, y: 0 }, { x: 5, y: 4 }).ok).toBe(true);
    // branche automatique vers un autre
    setNode(9, 5, NodeKind.Arbre, 2);
    let most = 0, guard = 0;
    while ((autos(s).length >= most || most === 0) && guard++ < 3000) { most = Math.max(most, autos(s).length); run(s, 1); }
    expect(most).toBeGreaterThanOrEqual(5);
    // la première tuile vient de se rétracter : la suivante part une seconde plus tard, pas avant
    expect(autos(s).length).toBe(most - 1);
    run(s, TPS - 1);
    expect(autos(s).length).toBe(most - 1);
    run(s, 1);
    expect(autos(s).length).toBe(most - 2);
    run(s, 10 * TPS);
    expect(autos(s).length).toBe(0);
    expect(s.stats.absorbed.biomasse).toBe(4);
    for (let y = 1; y <= 4; y++) expect(at(s, 5, y)).toBeDefined();
    expect(at(s, 5, 4)!.rooted).toBe(false);
  });

  it('deux nodules voisins ne visent jamais la même cible', () => {
    const s = withNodule(6);
    expect(placeOrgan(s, 'nodule', 9, 0).ok).toBe(true);
    for (const o of s.organs.values()) o.building = 0;
    for (const [x, y] of [[7, 4], [8, 4], [7, -4], [8, -5], [8, 3]]) setNode(x, y, NodeKind.Arbre, 40);
    for (let i = 0; i < 600; i++) {
      run(s, 1);
      const ends = s.growth.map((j) => tkey(j.path[j.path.length - 1].x, j.path[j.path.length - 1].y));
      expect(new Set(ends).size).toBe(ends.length);
      expect(new Set(s.growth.map((j) => j.owner)).size).toBe(s.growth.length);
    }
    run(s, 60 * TPS);
    expect(s.stats.absorbed.biomasse).toBe(200);
  });

  it('reste économe : une longue pousse attend que le stock dépasse largement la réserve', () => {
    const s = withNodule(8, NODULE_RESERVE + 40);
    s.evo.mods.sector = 1.5;
    setNode(8, 10, NodeKind.Arbre, 50); // 10 tuiles = 20 de biomasse : plus que NODULE_MIN_HOP et que le sixième de la marge
    expect(NODULE_MIN_HOP).toBeLessThan(20);
    run(s, 300);
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBe(NODULE_RESERVE + 40);
    s.stock.biomasse = NODULE_RESERVE + 20 / NODULE_SPEND_SHARE;
    run(s, 300);
    expect(at(s, 8, 10)).toBeDefined();
  });

  it('ne tient pas plus de NODULE_MAX_TREES arbres enracinés à la fois', () => {
    const s = withNodule();
    for (let x = 4; x <= 12; x++) for (const y of [3, -3]) setNode(x, y, NodeKind.Arbre, 60000);
    let most = 0;
    for (let i = 0; i < 40 * TPS; i++) {
      run(s, 1);
      let n = 0;
      for (const g of s.segments.values()) if (g.rooted) n++;
      most = Math.max(most, n);
    }
    expect(most).toBe(NODULE_MAX_TREES);
    // un gisement passe quand même : les matières rares ne sont pas plafonnées
    setNode(8, 5, NodeKind.GisementFer, 50);
    run(s, 10 * TPS);
    expect(at(s, 8, 5)).toBeDefined();
  });

  it('plafonds par matière : pas plus de NODULE_MAX_ORES gisements à la fois, rien si le stock est plein', () => {
    const s = withNodule();
    for (let x = 5; x <= 11; x++) setNode(x, 4, NodeKind.GisementFer, 60000);
    let most = 0;
    for (let i = 0; i < 30 * TPS; i++) {
      run(s, 1);
      let n = 0;
      for (const g of s.segments.values()) if (g.rooted) n++;
      most = Math.max(most, n);
    }
    expect(most).toBe(NODULE_MAX_ORES);
    // stock de fer (brut compris) au plafond : le nodule se rabat sur les arbres
    const t = withNodule();
    t.stock.minerai_fer = NODULE_STOCK_CAP;
    setNode(8, 4, NodeKind.GisementFer, 50);
    setNode(8, -6, NodeKind.Arbre, 5000);
    run(t, 20 * TPS);
    expect([...t.segments.values()].some((g) => g.y === 4)).toBe(false);
    expect(at(t, 8, -6)).toBeDefined();
    t.stock.minerai_fer = 0;
    run(t, 20 * TPS);
    expect([...t.segments.values()].filter((g) => g.rooted && g.y === 4).length).toBe(NODULE_MAX_ORES);
  });

  it('inactif en construction ou coupé du cerveau', () => {
    const s = withNodule();
    setNode(8, 4, NodeKind.Arbre, 50);
    organ(s).building = 1e9;
    run(s, 200);
    expect(s.growth.length).toBe(0);
    organ(s).building = 0;
    damageSegment(s, tkey(4, 0), 1e9);
    run(s, 60);
    expect(s.growth.length).toBe(0);
  });

  it('sauvegarde aller-retour en cours de pousse : même suite, tic pour tic', () => {
    const s = withNodule();
    for (const [x, y] of [[8, 5], [11, -4], [5, 4]]) setNode(x, y, NodeKind.Arbre, 5);
    setNode(8, -7, NodeKind.Arbre, 50);
    for (let x = -2; x <= 18; x++) setTerrain(x, -5, Terrain.Roche);
    while (s.growth.length === 0 || s.growth[0].index < 2) run(s, 1);
    const t = deserialize(serialize(s));
    expect(t.growth).toEqual(s.growth);
    expect(t.growth[0]).toMatchObject({ auto: true, owner: organ(s).id });
    expect([...t.segments.values()].filter((g) => g.auto).length).toBe(autos(s).length);
    expect(organ(t).avoid).toEqual(organ(s).avoid);
    // les deux parties consomment les mêmes nœuds (faux monde partagé) : on fait avancer
    // l'une, puis on compare à une seconde copie rechargée au même tic
    run(s, 15);
    const u = deserialize(serialize(s));
    expect([...u.segments]).toEqual([...s.segments]);
    expect(u.growth).toEqual(s.growth);
    run(u, 40 * TPS);
    expect(u.stats.absorbed.biomasse).toBe(15);
    expect([...u.segments.values()].filter((g) => g.auto).length).toBe(0);
  });

  it('nodules étendus : +40 % de secteur, et les anciennes sauvegardes reçoivent mods.sector', () => {
    expect(BASE_MODS.sector).toBe(1);
    const def = EVOLUTIONS.find((e) => e.id === 'nodules_etendus')!;
    expect(def).toMatchObject({ stage: 2, branch: 'tentacules' });
    const s = makeState(5000);
    s.stock.fer = 500; s.evo.stage = 2;
    rebuildDerived(s);
    expect(evolve(s, 'nodules_etendus').ok).toBe(true);
    expect(sectorRadius(s)).toBeCloseTo(7 * 1.4);
    const raw = JSON.parse(serialize(makeState(10)));
    delete raw.evo.mods.sector;
    expect(deserialize(JSON.stringify(raw)).evo.mods.sector).toBe(1);
  });

  it('100 nodules : coût négligeable par tic', () => {
    const s = makeState(1e6);
    s.evo.stage = 2; s.brain.r = 1;
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 60, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    for (let n = 0; n < 4; n++) {
      const end = [...s.segments.values()].reduce((a, b) => (b.x > a.x ? b : a));
      expect(startGrowth(s, end, { x: end.x + 60, y: 0 }).ok).toBe(true);
      while (s.growth.length > 0) run(s, 1);
    }
    for (let i = 0; i < 100; i++) expect(placeOrgan(s, 'nodule', 3 + i * 3, 0).ok).toBe(true);
    for (const o of s.organs.values()) o.building = 0;
    for (let x = 2; x < 300; x += 2) for (let y = -7; y <= 7; y += 2) if (y !== 0 && y !== 1 && y !== -1) setNode(x, y, NodeKind.Arbre, 30);
    run(s, 100);
    expect(meilleurParOp(() => { for (let i = 0; i < 200; i++) { s.tick++; tickOrgans(s); } }, 200, 0.5)).toBeLessThan(0.5);
  });
});

describe('cicatrices et nid de larves', () => {
  const at = (s: GameState, x: number, y: number) => s.segments.get(tkey(x, y));
  const find = (s: GameState, type: string) => [...s.organs.values()].find((o) => o.type === type);
  /** Stade 2, ligne (2,0)..(12,0), nid actif en (4,2) : près du cerveau, pour rester relié quand la ligne est coupée plus loin. */
  function withNid(biomasse = 3000): GameState {
    const s = makeState(biomasse + 22 + 80);
    s.stock.fer = 540; s.evo.stage = 2;
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 12, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(placeOrgan(s, 'nid', 4, 2).ok).toBe(true);
    find(s, 'nid')!.building = 0;
    expect(s.stock.biomasse).toBe(biomasse);
    return s;
  }

  it('une cicatrice est notée quand un organe meurt sous les dégâts, pas quand le joueur le retire', () => {
    const s = base(2);
    placeOrgan(s, 'epine', 8, 2);
    placeOrgan(s, 'paroi', 6, 2);
    placeOrgan(s, 'nodule', 9, 0);
    removeAt(s, 6, 2);
    expect(s.scars).toEqual([]);
    damageOrgan(s, find(s, 'epine')!.id, 50);
    expect(s.scars).toEqual([]);
    damageOrgan(s, find(s, 'epine')!.id, 9999);
    expect(s.scars).toEqual([{ type: 'epine', x: 8, y: 2 }]);
    // un organe en ligne détruit avec son segment laisse aussi une cicatrice
    damageSegment(s, tkey(9, 0), 9999);
    expect(s.scars).toContainEqual({ type: 'nodule', x: 9, y: 0 });
    // l'outil Retirer efface la cicatrice, sans toucher au reste
    const segs = s.segments.size;
    expect(removeAt(s, 8, 2).ok).toBe(true);
    expect(s.scars).toEqual([{ type: 'nodule', x: 9, y: 0 }]);
    expect(s.segments.size).toBe(segs);
    // reposer un organe à la main efface la cicatrice de la tuile ; la liste est bornée
    for (let i = 0; i < SCAR_MAX + 20; i++) s.scars.push({ type: 'epine', x: 100 + i, y: 50 });
    placeOrgan(s, 'epine', 4, 2);
    damageOrgan(s, find(s, 'epine')!.id, 9999);
    expect(s.scars.length).toBe(SCAR_MAX);
    expect(s.scars[s.scars.length - 1]).toEqual({ type: 'epine', x: 4, y: 2 });
    expect(placeOrgan(s, 'epine', 4, 2).ok).toBe(true);
    expect(s.scars.some((c) => c.x === 4 && c.y === 2)).toBe(false);
  });

  it('le nid rebranche tout seul une branche coupée, au prix normal', () => {
    const s = withNid();
    at(s, 11, 0)!.item = 'ichor';
    damageSegment(s, tkey(6, 0), 9999);
    run(s, 2);
    expect(at(s, 9, 0)!.connected).toBe(false);
    run(s, 8 * TPS);
    expect(at(s, 6, 0)).toBeDefined();
    for (const g of s.segments.values()) expect(g.connected).toBe(true);
    expect(s.stock.biomasse).toBe(3000 - 2);
    expect(s.events).toContainEqual({ type: 'jonction', x: 7, y: 0, kind: 'reconnecte' });
    run(s, 10 * TPS);
    expect(s.stock.ichor).toBe(1);
    expect(s.growth.length).toBe(0);
  });

  it('il ne rebranche pas ce qui est hors de son secteur, ni sous la réserve', () => {
    const s = withNid(NID_RESERVE + 1);
    damageSegment(s, tkey(6, 0), 9999);
    run(s, 6 * TPS);
    expect(at(s, 6, 0)).toBeUndefined();
    expect(s.stock.biomasse).toBe(NID_RESERVE + 1);
    s.stock.biomasse = NID_RESERVE + 2;
    run(s, 4 * TPS);
    expect(at(s, 6, 0)).toBeDefined();
    // loin du nid : personne ne répare
    const far = makeState(3000);
    far.stock.fer = 500; far.evo.stage = 2;
    rebuildDerived(far);
    startGrowth(far, { x: 0, y: 0 }, { x: 30, y: 0 });
    while (far.growth.length > 0) run(far, 1);
    placeOrgan(far, 'nid', 4, 2);
    find(far, 'nid')!.building = 0;
    damageSegment(far, tkey(22, 0), 9999);
    run(far, 8 * TPS);
    expect(at(far, 22, 0)).toBeUndefined();
    expect(at(far, 25, 0)!.connected).toBe(false);
  });

  it('il refait pousser les organes détruits de son secteur, plein tarif, une fois l\'emplacement valide', () => {
    const s = withNid();
    placeOrgan(s, 'epine', 9, 2);
    placeOrgan(s, 'paroi', 5, 2);
    placeOrgan(s, 'epine', 30, 30 - 30); // (30,0) : hors tapis, refusé
    const bio = s.stock.biomasse, fer = s.stock.fer;
    damageOrgan(s, find(s, 'epine')!.id, 9999);
    damageOrgan(s, find(s, 'paroi')!.id, 9999);
    expect(s.scars.length).toBe(2);
    run(s, 10 * TPS);
    expect(s.scars).toEqual([]);
    expect(find(s, 'epine')).toMatchObject({ x: 9, y: 2 });
    expect(find(s, 'paroi')).toMatchObject({ x: 5, y: 2 });
    expect(s.stock.biomasse).toBe(bio - 25 - 10);
    expect(s.stock.fer).toBe(fer - 6);
    // sous la réserve : la cicatrice attend
    damageOrgan(s, find(s, 'epine')!.id, 9999);
    s.stock.biomasse = NID_RESERVE + 24;
    run(s, 6 * TPS);
    expect(find(s, 'epine')).toBeUndefined();
    expect(s.scars.length).toBe(1);
    // emplacement pas encore valide (stade insuffisant) : elle attend aussi, sans rien casser
    s.stock.biomasse = 3000;
    s.scars.push({ type: 'cracheur', x: 6, y: 3 });
    run(s, 6 * TPS);
    expect(find(s, 'epine')).toBeDefined();
    expect(s.scars).toEqual([{ type: 'cracheur', x: 6, y: 3 }]);
  });

  it('il soigne segments et organes blessés de son secteur plus vite que la régénération', () => {
    const s = withNid();
    placeOrgan(s, 'epine', 9, 2);
    const e = find(s, 'epine')!;
    e.building = 0;
    e.hp = 20;
    at(s, 8, 0)!.hp = 5;
    const farSeg = makeState(100);
    run(s, 4 * TPS);
    void farSeg;
    expect(e.hp).toBeCloseTo(20 + 4 * NID_REPAIR_PER_SEC, 5);
    expect(at(s, 8, 0)!.hp).toBeGreaterThanOrEqual(5 + 4 * NID_REPAIR_PER_SEC);
    run(s, 60 * TPS);
    expect(e.hp).toBe(e.maxHp);
    expect(at(s, 8, 0)!.hp).toBe(at(s, 8, 0)!.maxHp);
  });

  it('une seule action à la fois, et les cicatrices survivent à la sauvegarde', () => {
    const s = withNid();
    placeOrgan(s, 'epine', 9, 2);
    placeOrgan(s, 'epine', 5, 2);
    for (const o of [...s.organs.values()]) if (o.type === 'epine') damageOrgan(s, o.id, 9999);
    damageSegment(s, tkey(6, 0), 9999);
    const t = deserialize(serialize(s));
    expect(t.scars).toEqual(s.scars);
    let most = 0;
    let rebuilt = 0;
    for (let i = 0; i < 12 * TPS; i++) {
      const before = s.organs.size;
      run(s, 1);
      most = Math.max(most, s.growth.length);
      if (s.organs.size > before) { rebuilt++; expect(s.organs.size - before).toBe(1); expect(s.growth.length).toBe(0); }
    }
    expect(most).toBe(1);
    expect(rebuilt).toBe(2);
    expect(s.scars).toEqual([]);
    for (const g of s.segments.values()) expect(g.connected).toBe(true);
  });
});

describe('mycélium', () => {
  it('produit de la biomasse en continu une fois poussé, tant qu\'il est relié', () => {
    const s = base(2);
    expect(placeOrgan(s, 'mycelium', 8, 2).ok).toBe(true);
    const def = ORGANS.mycelium;
    const bio = s.stock.biomasse, absorbed = s.stats.absorbed.biomasse;
    run(s, def.buildTicks);
    expect(s.stock.biomasse).toBe(bio);
    run(s, 10 * TPS);
    expect(s.stock.biomasse).toBeCloseTo(bio + 10 * (def.yield as number), 6);
    expect(s.stats.absorbed.biomasse).toBeCloseTo(absorbed + 10 * (def.yield as number), 6);
    // coupé du réseau : plus rien
    damageSegment(s, tkey(5, 0), 9999);
    run(s, 2);
    const cut = s.stock.biomasse;
    run(s, 5 * TPS);
    expect(s.stock.biomasse).toBe(cut);
  });
  it('pas deux mycéliums côte à côte (MYCELIUM_SPACING), stade 2 requis', () => {
    const s = base(2);
    expect(placeOrgan(s, 'mycelium', 6, 2).ok).toBe(true);
    const near = canPlaceOrgan(s, 'mycelium', 8, 2);
    expect(near).toEqual({ ok: false, reason: 'Trop près d’un autre mycélium.' });
    expect(canPlaceOrgan(s, 'epine', 8, 2).ok).toBe(true);
    expect(canPlaceOrgan(s, 'mycelium', 6 + MYCELIUM_SPACING, 2).ok).toBe(true);
    expect(canPlaceOrgan(base(1), 'mycelium', 6, 2).ok).toBe(false);
  });
});

describe('digesteur et glande : ils puisent dans le stock, à débit réglable', () => {
  const find = (s: GameState, type: string) => [...s.organs.values()].find((o) => o.type === type)!;
  /** Stade 2, ligne (2,0)..(10,0), un organe actif en (x,2), stock remis à zéro. */
  function plant(type: 'digesteur' | 'glande', x = 6): GameState {
    const s = base(2);
    expect(placeOrgan(s, type, x, 2).ok).toBe(true);
    for (const o of s.organs.values()) o.building = 0;
    for (const k in s.stock) s.stock[k as keyof typeof s.stock] = 0;
    return s;
  }

  it('contenu : sur le tapis, débit maximal, recettes', () => {
    expect(ORGANS.digesteur).toMatchObject({ place: 'tapis', maxRate: 2 });
    expect(ORGANS.glande).toMatchObject({ place: 'tapis', maxRate: 1 });
    expect(isTunable('digesteur') && isTunable('glande')).toBe(true);
    expect(isTunable('epine') || isTunable('nodule')).toBe(false);
    expect(DIGESTS).toEqual([{ in: 'minerai_fer', out: 'fer' }, { in: 'minerai_or', out: 'or' }]);
    expect(RECIPES[0]).toEqual({ out: 'chitine', in: { fer: 1, biomasse: 2 } });
    expect(RECIPES[1]).toEqual({ out: 'neurogel', in: { or: 1, methane: 2 } });
    for (const d of [ORGANS.digesteur.desc, ORGANS.glande.desc]) { expect(d).toMatch(/[Pp]uise/); expect(d).toMatch(/[Dd]ébit réglable/); expect(d).not.toMatch(/[\u2013\u2014]/); }
  });

  it('le digesteur convertit le minerai du stock à son débit maximal, puis au débit réglé', () => {
    const s = plant('digesteur');
    s.stock.minerai_fer = 100;
    run(s, 10 * TPS);
    expect(s.stock.fer).toBe(20);
    expect(s.stock.minerai_fer).toBe(80);
    expect(s.stats.produced.fer).toBe(20);
    expect(s.stats.absorbed.fer).toBe(0); // ce n'est pas une absorption
    expect(find(s, 'digesteur')).toMatchObject({ actual: 2, idle: null });
    expect(tuneOrgan(s, find(s, 'digesteur').id, 0.5).ok).toBe(true);
    run(s, 10 * TPS);
    expect(s.stock.fer).toBe(25);
    run(s, 2 * TPS);
    expect(find(s, 'digesteur').actual).toBeLessThanOrEqual(1);
  });

  it('débit 0 = arrêt ; le maximum est respecté ; la commande est bornée', () => {
    const s = plant('digesteur');
    const o = find(s, 'digesteur');
    s.stock.minerai_fer = 500;
    expect(tuneOrgan(s, o.id, 0).ok).toBe(true);
    run(s, 5 * TPS);
    expect(s.stock.fer).toBe(0);
    expect(o).toMatchObject({ actual: 0, idle: null });
    expect(tuneOrgan(s, o.id, 99).ok).toBe(true);
    expect(o.rate).toBe(2);
    expect(tuneOrgan(s, o.id, -3).ok).toBe(true);
    expect(o.rate).toBe(0);
    tuneOrgan(s, o.id, 99);
    run(s, 10 * TPS);
    expect(s.stock.fer).toBe(20);
    // recette bornée ; organe absent ou non réglable : refus avec une raison
    tuneOrgan(s, o.id, undefined, 7);
    expect(o.recipe).toBe(DIGESTS.length - 1);
    tuneOrgan(s, o.id, undefined, -9);
    expect(o.recipe).toBe(-1);
    expect(tuneOrgan(s, 999999, 1)).toMatchObject({ ok: false });
    placeOrgan(s, 'epine', 8, 2);
    s.stock.biomasse = 100;
    placeOrgan(s, 'epine', 8, 2);
    const r = tuneOrgan(s, find(s, 'epine').id, 1);
    expect(r.ok).toBe(false);
    expect(typeof r.reason).toBe('string');
  });

  it('le digesteur digère tout minerai en alternance, ou seulement celui qu\'on lui choisit', () => {
    const s = plant('digesteur');
    s.stock.minerai_fer = 10; s.stock.minerai_or = 10;
    run(s, 5 * TPS);
    expect(s.stock.fer).toBe(5);
    expect(s.stock.or).toBe(5);
    tuneOrgan(s, find(s, 'digesteur').id, undefined, 1);
    run(s, 2 * TPS);
    expect(s.stock.fer).toBe(5);
    expect(s.stock.or).toBe(9);
    run(s, 3 * TPS);
    expect(s.stock.or).toBe(10);
    expect(s.stock.minerai_fer).toBe(5);
    expect(find(s, 'digesteur').idle).toBe('stock');
  });

  it('la glande fabrique la recette choisie, et rien sans ses ingrédients', () => {
    const s = plant('glande');
    const o = find(s, 'glande');
    s.stock.fer = 10; s.stock.biomasse = GLAND_RESERVE + 8; s.stock.or = 10; s.stock.methane = 5;
    run(s, 3 * TPS);
    expect(s.stock.chitine).toBe(3);
    expect(s.stock.fer).toBe(7);
    expect(s.stock.biomasse).toBe(GLAND_RESERVE + 2);
    expect(s.stock.neurogel).toBe(0);
    expect(s.stats.produced.chitine).toBe(3);
    // recette 1 : le neurogel, tant qu'il y a du méthane
    tuneOrgan(s, o.id, undefined, 1);
    run(s, 5 * TPS);
    expect(s.stock.neurogel).toBe(2);
    expect(s.stock.methane).toBe(1);
    expect(s.stock.or).toBe(8);
    expect(o.idle).toBe('stock');
    expect(s.stock.chitine).toBe(3);
  });

  it('la glande respecte la réserve de biomasse', () => {
    const s = plant('glande');
    s.stock.fer = 50; s.stock.biomasse = GLAND_RESERVE + 5;
    run(s, 10 * TPS);
    expect(s.stock.chitine).toBe(2);
    expect(s.stock.biomasse).toBe(GLAND_RESERVE + 1);
    expect(find(s, 'glande')).toMatchObject({ idle: 'reserve', actual: 0 });
    for (const k in s.stock) expect(s.stock[k as keyof typeof s.stock]).toBeGreaterThanOrEqual(0);
  });

  it('deux organes se partagent équitablement un stock qui manque', () => {
    const s = plant('digesteur', 4);
    s.stock.biomasse = 100; s.stock.fer = 50;
    expect(placeOrgan(s, 'digesteur', 8, 2).ok).toBe(true);
    for (const o of s.organs.values()) o.building = 0;
    s.stock.fer = 0;
    const [a, b] = [...s.organs.values()];
    let da = 0, db = 0;
    // le minerai arrive au compte-gouttes : un par seconde pour deux digesteurs qui en voudraient quatre
    for (let sec = 0; sec < 40; sec++) {
      s.stock.minerai_fer += 1;
      run(s, TPS);
      da += a.actual ?? 0; db += b.actual ?? 0;
    }
    expect(s.stock.fer).toBe(40);
    expect(da + db).toBe(40);
    expect(Math.abs(da - db)).toBeLessThanOrEqual(4);
  });

  it('coupé du réseau, il ne traite rien et le dit', () => {
    const s = plant('digesteur', 8);
    s.stock.minerai_fer = 50;
    damageSegment(s, tkey(5, 0), 9999);
    run(s, 3 * TPS);
    expect(find(s, 'digesteur')).toMatchObject({ connected: false, idle: 'coupe', actual: 0 });
    expect(s.stock.fer).toBe(0);
  });

  it('en construction, il attend', () => {
    const s = plant('glande');
    find(s, 'glande').building = 60;
    s.stock.fer = 10; s.stock.biomasse = 500;
    run(s, 59);
    expect(s.stock.chitine).toBe(0);
    run(s, 2 * TPS);
    expect(s.stock.chitine).toBeGreaterThan(0);
  });

  it('ancienne sauvegarde : digesteur et glande greffés sur un segment restent en place et suivent la nouvelle règle', () => {
    const s = base(2);
    const raw = JSON.parse(serialize(s));
    delete raw.stats.produced;
    const id = raw.nextId;
    raw.organs.v.push([id, { id, type: 'digesteur', x: 4, y: 0, hp: 150, maxHp: 150, connected: true, cooldown: 3, building: 0 }]);
    raw.organs.v.push([id + 1, { id: id + 1, type: 'glande', x: 7, y: 0, hp: 180, maxHp: 180, connected: true, cooldown: 0, building: 0, buf: { fer: 3 }, pass: 1 }]);
    raw.nextId = id + 2;
    raw.stock.minerai_or = 6; raw.stock.fer = 20; raw.stock.biomasse = 1000;
    const t = deserialize(JSON.stringify(raw));
    expect(t.organs.size).toBe(2);
    expect(t.stats.produced.fer).toBe(0);
    for (const g of t.segments.values()) expect(g.organ).toBe(0); // le lien au segment est libéré
    expect((find(t, 'glande') as unknown as { buf?: unknown }).buf).toBeUndefined();
    const fer = t.stock.fer;
    run(t, 4 * TPS);
    expect(t.organs.size).toBe(2);
    expect(t.stock.minerai_or).toBe(0);
    expect(t.stats.produced.or).toBe(6);
    expect(t.stock.chitine).toBe(4);
    expect(t.stock.fer).toBe(fer - 4);
    // et la ligne passe toujours sous eux
    t.segments.get(tkey(9, 0))!.item = 'ichor';
    run(t, 8 * 10);
    expect(t.stock.ichor).toBe(1);
    // le réglage et la recette survivent à une sauvegarde
    tuneOrgan(t, find(t, 'glande').id, 0.25, 1);
    const u = deserialize(serialize(t));
    expect(find(u, 'glande')).toMatchObject({ rate: 0.25, recipe: 1 });
  });
});
