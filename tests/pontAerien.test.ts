// Pont aérien : l'organe 'pont' porte une liane par-dessus l'eau (contenu, tracé, refus, vol, liane posée,
// transport, fragilité et coupure, relance, remboursement, entretien, déterminisme, sauvegarde, rendu, interface).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { HEALING, ORGANS, ORGAN_ORDER, PONT, TENTACLE } from '../src/content/content';
import { applyCommand } from '../src/sim/sim';
import { lancerPont, obstacle, planPont, pontAvance, pontCharge, pontPath, tickPont } from '../src/sim/pont';
import { deserialize, serialize } from '../src/sim/save';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { damageSegment, rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Organ } from '../src/sim/types';
import { NodeKind, Terrain, TPS, tkey } from '../src/sim/types';
import { SegIndex } from '../src/render/segindex';
import { AMPLITUDE, dessinerPontAerien, hauteurLiane, LIFT_OBSTACLE, LIFT_SOL, ondulation, positionBallon } from '../src/render/pontAerien';
import { paletteCouleurs } from '../src/render/couleurs';
import { ORGAN_CATS } from '../src/ui/trouver';
import { barrePont, conseilPont, indiceTerrain, libellePont, lignesPont } from '../src/ui/pontUi';
import { organFacts } from '../src/ui/codex';
import { makeState, resetWorld, setNode, setTerrain } from './_fauxMonde';

const TIRET = new RegExp('[\\u2014\\u2013]');
const HEAL_PER_SEC = HEALING.perSec;
beforeEach(() => { HEALING.perSec = 0; resetWorld(); });
afterEach(() => { HEALING.perSec = HEAL_PER_SEC; });

const at = (s: GameState, x: number, y: number) => s.segments.get(tkey(x, y));
const ballon = (s: GameState): Organ => [...s.organs.values()].find((o) => o.type === 'pont') as Organ;
/** un tic : tentacules, organes, ponts */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickTentacles(s); tickOrgans(s); tickPont(s); }
}
/**
 * Stade 2, tentacule du cerveau (0,0) jusqu'à (6,0), lac de (7,0) à (10,0) (la rive d'en face est en (11,0)),
 * ballon fini greffé en (6,0).
 */
function monde(biomasse = 2000): GameState {
  const s = makeState(biomasse);
  s.stock.fer = 200; s.evo.stage = 2;
  for (let x = 7; x <= 10; x++) setTerrain(x, 0, Terrain.Eau);
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 6, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) run(s, 1);
  expect(placeOrgan(s, 'pont', 6, 0).ok).toBe(true);
  ballon(s).building = 0;
  return s;
}
/** le ballon lancé vers (11,0) et arrivé : la liane est tendue de (7,0) à (11,0). */
function pontTendu(): GameState {
  const s = monde();
  expect(lancerPont(s, ballon(s).id, 11, 0).ok).toBe(true);
  run(s, PONT.fly);
  return s;
}

describe('contenu et fichiers', () => {
  it('l’organe existe : stade 2, greffé sur un tentacule, prix moyen, rangé dans le tiroir', () => {
    const d = ORGANS.pont;
    expect(d.name).toBe('Pont aérien');
    expect(d.stage).toBe(2);
    expect(d.place).toBe('ligne');
    expect(d.pont).toBe(true);
    expect(d.cost.biomasse).toBeGreaterThanOrEqual(40);
    expect(d.cost.biomasse).toBeLessThanOrEqual(120);
    expect(ORGAN_ORDER).toContain('pont');
    expect(ORGAN_CATS.some((c) => c.organs.includes('pont'))).toBe(true);
    expect(PONT.range).toBe(12);
    expect(PONT.hp).toBeLessThan(TENTACLE.hp[1]);
  });
  it('la fiche du codex dit la portée, le vol, la fragilité et la limite d’un obstacle à la fois', () => {
    const rows = organFacts('pont');
    const cles = rows.map(([k]) => k);
    expect(cles).toEqual(expect.arrayContaining(['Pont', 'Vol', 'Fragile', 'Un obstacle à la fois', 'Entretien']));
    const txt = rows.map(([, v]) => v).join(' ');
    expect(txt).toContain('12 tuiles');
    expect(txt).not.toMatch(/undefined|NaN|\[object|null/);
  });
  it('pas de Math.random, pas de process.env, jamais de tiret long ou demi-cadratin', () => {
    const src = readFileSync('src/sim/pont.ts', 'utf8');
    expect(src).not.toMatch(/Math\.random|process\.env/);
    for (const f of ['src/sim/pont.ts', 'src/render/pontAerien.ts', 'src/ui/pontUi.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(TIRET);
    expect(ORGANS.pont.desc).not.toMatch(TIRET);
    expect(organFacts('pont').flat().join(' ')).not.toMatch(TIRET);
  });
  it('la simulation avance les ballons, l’entretien les compte et la commande existe', () => {
    expect(readFileSync('src/sim/sim.ts', 'utf8')).toContain('tickPont(state)');
    expect(readFileSync('src/sim/sim.ts', 'utf8')).toContain("case 'pont'");
    expect(readFileSync('src/sim/evolution.ts', 'utf8')).toContain('pontCharge(state)');
  });
});

describe('tracé en escalier', () => {
  it('chaque pas avance d’une tuile, de la tuile voisine du départ jusqu’à l’arrivée incluse', () => {
    for (const [x1, y1] of [[5, 0], [0, -7], [-4, 3], [6, 6], [11, 1], [-9, -2], [1, 1], [0, 12]]) {
      const p = pontPath(2, 3, 2 + x1, 3 + y1);
      expect(p.length).toBe(Math.abs(x1) + Math.abs(y1));
      let px = 2, py = 3;
      for (const q of p) { expect(Math.abs(q.x - px) + Math.abs(q.y - py)).toBe(1); px = q.x; py = q.y; }
      expect(px).toBe(2 + x1);
      expect(py).toBe(3 + y1);
    }
  });
  it('est le même à chaque appel (aucun hasard)', () => {
    expect(pontPath(0, 0, 7, 4)).toEqual(pontPath(0, 0, 7, 4));
    expect(pontPath(0, 0, 0, 0)).toEqual([]);
  });
  it('une diagonale alterne les axes au lieu de faire un grand coude', () => {
    const p = pontPath(0, 0, 4, 4);
    let virages = 0;
    for (let i = 2; i < p.length; i++) if ((p[i].x - p[i - 1].x) !== (p[i - 1].x - p[i - 2].x)) virages++;
    expect(virages).toBeGreaterThanOrEqual(5);
  });
});

describe('visée et refus', () => {
  it('une visée valide : tracé de la tuile voisine jusqu’à la rive, prix par tuile neuve', () => {
    const s = monde();
    const plan = planPont(s, ballon(s).id, 11, 0);
    expect(plan.ok).toBe(true);
    expect(plan.path.map((p) => p.x)).toEqual([7, 8, 9, 10, 11]);
    expect(plan.neuves).toBe(5);
    expect(obstacle(s, 8, 0)).toBe(true);
    expect(obstacle(s, 11, 0)).toBe(false);
  });
  it('trop loin : la portée est de 12 tuiles', () => {
    const s = monde();
    const id = ballon(s).id;
    expect(planPont(s, id, 6 + PONT.range + 1, 0).reason).toMatch(/Trop loin/);
    expect(planPont(s, id, 6 + PONT.range, 0).ok).toBe(true); // pile à la portée
  });
  it('rien à franchir : le sol d’en face est atteignable à pied', () => {
    const s = monde();
    const r = planPont(s, ballon(s).id, 6, 5);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Aucun obstacle/);
  });
  it('l’arrivée doit être du sol, pas de l’eau', () => {
    const s = monde();
    expect(planPont(s, ballon(s).id, 10, 0).reason).toMatch(/sol/);
  });
  it('un tentacule, un organe ou le cerveau barre la liane', () => {
    const s = monde();
    const id = ballon(s).id;
    s.segments.set(tkey(9, 0), { x: 9, y: 0, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
    expect(planPont(s, id, 11, 0).reason).toMatch(/tentacule barre/);
    s.segments.delete(tkey(9, 0));
    s.organAt.set(tkey(9, 0), 999);
    expect(planPont(s, id, 11, 0).reason).toMatch(/organe barre/);
  });
  it('il faut de la biomasse pour la liane, et rien n’est payé en cas de refus', () => {
    const s = monde();
    s.stock.biomasse = 2;
    const r = lancerPont(s, ballon(s).id, 11, 0);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Pas assez de biomasse.');
    expect(s.stock.biomasse).toBe(2);
    expect(ballon(s).pont).toBeUndefined();
  });
  it('le ballon doit être fini, relié et au repos', () => {
    const s = monde();
    const o = ballon(s);
    o.building = 10;
    expect(planPont(s, o.id, 11, 0).reason).toMatch(/gonfle/);
    o.building = 0; o.connected = false;
    expect(planPont(s, o.id, 11, 0).reason).toMatch(/coupé/);
    o.connected = true;
    expect(lancerPont(s, o.id, 11, 0).ok).toBe(true);
    expect(planPont(s, o.id, 11, 0).reason).toMatch(/déjà en vol/);
    expect(planPont(s, 12345, 11, 0).ok).toBe(false);
  });
  it('avec les Racines noyées, l’eau n’est plus un obstacle : plus de pont à lancer', () => {
    const s = monde();
    s.evo.crossWater = true;
    expect(obstacle(s, 8, 0)).toBe(false);
    expect(planPont(s, ballon(s).id, 11, 0).reason).toMatch(/Aucun obstacle/);
  });
  it('la roche bloque aussi, jusqu’à l’Acide lithophage', () => {
    const s = monde();
    setTerrain(8, 0, Terrain.Roche);
    expect(obstacle(s, 8, 0)).toBe(true);
    s.evo.crossRock = true;
    expect(obstacle(s, 8, 0)).toBe(false);
  });
});

describe('vol et liane', () => {
  it('le lancement paie les tuiles neuves et le ballon vole PONT.fly tics', () => {
    const s = monde();
    const avant = s.stock.biomasse;
    expect(applyCommand(s, { type: 'pont', id: ballon(s).id, x: 11, y: 0 }).ok).toBe(true);
    expect(avant - s.stock.biomasse).toBeCloseTo(5 * (PONT.perTile.biomasse as number) * s.evo.mods.growthCost, 6);
    expect(ballon(s).pont).toMatchObject({ tx: 11, ty: 0, t: PONT.fly, n: PONT.fly, p: 5 });
    expect(s.events.some((e) => e.type === 'pontVol')).toBe(true);
    run(s, PONT.fly - 1);
    expect(at(s, 7, 0)).toBeUndefined();
    expect(pontAvance(ballon(s))).toBeGreaterThan(0.9);
    run(s, 1);
    expect(ballon(s).pont).toBeUndefined();
    expect(pontAvance(ballon(s))).toBe(-1);
  });
  it('à l’arrivée, une liane de segments aériens relie les deux rives : reliés, fragiles, enchaînés', () => {
    const s = pontTendu();
    expect(s.events.some((e) => e.type === 'pontRelie' && e.n === 5)).toBe(true);
    for (let x = 7; x <= 11; x++) {
      const g = at(s, x, 0);
      expect(g, 'x=' + x).toBeDefined();
      expect(g!.aerien).toBe(true);
      expect(g!.connected).toBe(true);
      expect(g!.maxHp).toBe(PONT.hp * s.evo.mods.organHp);
      expect(g!.parent).toBe(tkey(x - 1, 0));
    }
    expect(at(s, 6, 0)!.aerien).toBeUndefined();
    expect(s.tapis.has(tkey(12, 0))).toBe(true); // le tapis arrive sur l'autre rive
  });
  it('on pousse ensuite un tentacule normal depuis l’autre rive', () => {
    const s = pontTendu();
    const r = startGrowth(s, { x: 11, y: 0 }, { x: 11, y: 5 });
    expect(r.ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    expect(at(s, 11, 5)!.connected).toBe(true);
    expect(at(s, 11, 5)!.aerien).toBeUndefined();
  });
  it('elle transporte : un gisement de l’autre rive remplit le stock du cerveau', () => {
    const s = monde();
    setNode(11, 0, NodeKind.GisementFer, 50);
    expect(lancerPont(s, ballon(s).id, 11, 0).ok).toBe(true);
    run(s, PONT.fly);
    expect(at(s, 11, 0)!.rooted).toBe(true);
    const avant = s.stock.minerai_fer;
    run(s, 40 * TPS);
    expect(s.stock.minerai_fer).toBeGreaterThan(avant);
  });
  it('elle ne grossit jamais, même après des centaines de paquets', () => {
    const s = monde();
    setNode(11, 0, NodeKind.GisementFer, 5000);
    lancerPont(s, ballon(s).id, 11, 0);
    run(s, PONT.fly);
    const g = at(s, 9, 0)!;
    g.flowed = TENTACLE.thicken[2] - 1;
    for (let i = 0; i < 12000 && g.flowed < TENTACLE.thicken[2] + 5; i++) run(s, 1);
    expect(g.flowed).toBeGreaterThanOrEqual(TENTACLE.thicken[2]);
    expect(g.level).toBe(1);
    expect(g.maxHp).toBe(PONT.hp * s.evo.mods.organHp);
  });
  it('une liane déjà tendue ne se relance pas', () => {
    const s = pontTendu();
    expect(planPont(s, ballon(s).id, 11, 0).reason).toMatch(/déjà tendue/);
  });
});

describe('coupure et relance', () => {
  it('coupée au milieu, la partie d’en face est coupée du cerveau et dépérit', () => {
    const s = pontTendu();
    damageSegment(s, tkey(9, 0), 999);
    expect(s.events.some((e) => e.type === 'coupe' && e.x === 9)).toBe(true);
    rebuildDerived(s);
    expect(at(s, 8, 0)!.connected).toBe(true);
    expect(at(s, 10, 0)!.connected).toBe(false);
    expect(at(s, 11, 0)!.connected).toBe(false);
    run(s, 15 * TPS);
    expect(at(s, 10, 0)).toBeUndefined();
    expect(at(s, 11, 0)).toBeUndefined();
    expect(at(s, 8, 0)).toBeDefined();
  });
  it('relancer ne repaie que les tuiles manquantes et rebranche ce qui reste', () => {
    const s = pontTendu();
    damageSegment(s, tkey(9, 0), 999);
    rebuildDerived(s);
    const plan = planPont(s, ballon(s).id, 11, 0);
    expect(plan.ok).toBe(true);
    expect(plan.neuves).toBe(1);
    const avant = s.stock.biomasse;
    expect(lancerPont(s, ballon(s).id, 11, 0).ok).toBe(true);
    expect(avant - s.stock.biomasse).toBeCloseTo((PONT.perTile.biomasse as number) * s.evo.mods.growthCost, 6);
    run(s, PONT.fly);
    for (let x = 7; x <= 11; x++) expect(at(s, x, 0)!.connected, 'x=' + x).toBe(true);
  });
  it('toute la liane perdue : on relance, et les cinq tuiles sont repayées', () => {
    const s = pontTendu();
    damageSegment(s, tkey(7, 0), 999);
    rebuildDerived(s);
    run(s, 15 * TPS);
    for (let x = 7; x <= 11; x++) expect(at(s, x, 0)).toBeUndefined();
    expect(planPont(s, ballon(s).id, 11, 0).neuves).toBe(5);
  });
  it('si le vol échoue (un tentacule a pris la place), tout est remboursé', () => {
    const s = monde();
    const avant = s.stock.biomasse;
    expect(lancerPont(s, ballon(s).id, 11, 0).ok).toBe(true);
    s.segments.set(tkey(9, 0), { x: 9, y: 0, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
    run(s, PONT.fly);
    expect(s.events.some((e) => e.type === 'pontRate')).toBe(true);
    expect(s.stock.biomasse).toBeCloseTo(avant, 6);
    expect(at(s, 10, 0)).toBeUndefined();
    expect(ballon(s).pont).toBeUndefined();
  });
  it('le ballon disparaît avec son tentacule : rien n’est tendu', () => {
    const s = monde();
    lancerPont(s, ballon(s).id, 11, 0);
    run(s, 10);
    damageSegment(s, tkey(6, 0), 999);
    run(s, PONT.fly);
    expect([...s.organs.values()].some((o) => o.type === 'pont')).toBe(false);
    expect(at(s, 11, 0)).toBeUndefined();
  });
  it('le vol attend si le ballon est coupé du réseau', () => {
    const s = monde();
    const o = ballon(s);
    lancerPont(s, o.id, 11, 0);
    const t0 = (o.pont as NonNullable<Organ['pont']>).t;
    o.connected = false;
    tickPont(s);
    expect((o.pont as NonNullable<Organ['pont']>).t).toBe(t0);
    o.connected = true;
    tickPont(s);
    expect((o.pont as NonNullable<Organ['pont']>).t).toBe(t0 - 1);
  });
});

describe('entretien', () => {
  it('un ballon en vol pèse PONT.upkeep créature dans l’entretien du cerveau, au repos rien', () => {
    const s = monde();
    expect(pontCharge(s)).toBe(0);
    lancerPont(s, ballon(s).id, 11, 0);
    expect(pontCharge(s)).toBe(PONT.upkeep);
    run(s, PONT.fly);
    expect(pontCharge(s)).toBe(0);
  });
  it('l’organe et la liane comptent comme un organe et des segments', () => {
    const s = monde();
    const base = s.segments.size;
    lancerPont(s, ballon(s).id, 11, 0);
    run(s, PONT.fly);
    expect(s.segments.size).toBe(base + 5);
    expect([...s.segments.values()].filter((g) => g.aerien === true).length).toBe(5);
  });
});

describe('déterminisme et sauvegarde', () => {
  it('deux parties identiques donnent le même état', () => {
    const a = monde(), b = monde();
    lancerPont(a, ballon(a).id, 11, 0); lancerPont(b, ballon(b).id, 11, 0);
    run(a, PONT.fly + 200); run(b, PONT.fly + 200);
    expect(serialize(a)).toBe(serialize(b));
  });
  it('l’aller-retour garde le ballon en plein vol, et la suite est identique', () => {
    const a = monde();
    lancerPont(a, ballon(a).id, 11, 0);
    run(a, 50);
    const mid = ballon(a).pont;
    const txt = serialize(a);
    const b = deserialize(txt);
    expect(serialize(b)).toBe(txt);
    expect(ballon(b).pont).toEqual(mid);
    run(a, PONT.fly); run(b, PONT.fly);
    expect(serialize(b)).toBe(serialize(a));
    expect(at(b, 11, 0)!.aerien).toBe(true);
  });
  it('l’aller-retour garde la liane aérienne (drapeau, vie), avec une coupure en cours', () => {
    const a = pontTendu();
    damageSegment(a, tkey(9, 0), 999);
    rebuildDerived(a);
    a.segments.get(tkey(8, 0))!.hp = 5;
    const b = deserialize(serialize(a));
    for (const x of [7, 8, 10, 11]) {
      expect(at(b, x, 0)!.aerien, 'x=' + x).toBe(true);
      expect(at(b, x, 0)!.connected, 'x=' + x).toBe(at(a, x, 0)!.connected);
    }
    expect(at(b, 8, 0)!.hp).toBe(5);
    expect(at(b, 6, 0)!.aerien).toBeUndefined();
    run(a, 15 * TPS); run(b, 15 * TPS);
    expect(serialize(b)).toBe(serialize(a));
  });
  it('une ancienne sauvegarde sans liane se charge comme avant', () => {
    const s = monde();
    const b = deserialize(serialize(s));
    expect([...b.segments.values()].some((g) => g.aerien === true)).toBe(false);
    expect(ballon(b).pont).toBeUndefined();
  });
});

// ---------------------------------------------------------------- rendu
/** Contexte 2D enregistreur : compte les traits, garde les couleurs. */
function faux(): { g: CanvasRenderingContext2D; traits: string[]; fills: number } {
  const traits: string[] = [];
  const o: Record<string, unknown> = { fills: 0, strokeStyle: '', lineWidth: 1 };
  const g = new Proxy(o, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (k === 'stroke') return () => { traits.push(String(t.strokeStyle)); };
      if (k === 'fill') return () => { (t.fills as number)++; };
      return () => undefined;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  });
  return { g: g as unknown as CanvasRenderingContext2D, traits, get fills() { return o.fills as number; } };
}
const reperes: number[][] = [];
class Chemin { moveTo(): void {} lineTo(): void {} arc(): void {} quadraticCurveTo(...a: number[]): void { reperes.push(a); } }
const reg = (calm: boolean) => ({ calm, pal: paletteCouleurs('normales') });

describe('rendu de la liane', () => {
  beforeEach(() => { vi.stubGlobal('Path2D', Chemin); reperes.length = 0; });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('Effets réduits : aucune ondulation ; sinon la liane bouge, dans une amplitude bornée', () => {
    for (const t of [0, 1.3, 7.9]) expect(ondulation(t, 5, true)).toBe(0);
    expect(ondulation(0, 3, false)).not.toBe(ondulation(0.4, 3, false));
    for (let i = 0; i < 200; i++) expect(Math.abs(ondulation(i * 0.37, i, false))).toBeLessThanOrEqual(AMPLITUDE + 1e-9);
  });
  it('la liane est plus haute au-dessus de l’eau que sur le sol', () => {
    const s = monde();
    expect(hauteurLiane(s, 8, 0)).toBe(LIFT_OBSTACLE);
    expect(hauteurLiane(s, 3, 0)).toBe(LIFT_SOL);
    expect(LIFT_OBSTACLE).toBeGreaterThan(LIFT_SOL);
  });
  it('liane posée : ombre, contour et chair ; coupée, elle devient grise et rien de la chair ne reste', () => {
    const s = pontTendu();
    const a = faux();
    dessinerPontAerien(a.g, s, 0, -10, 20, 10, 1, 24, reg(false));
    expect(a.traits.length).toBeGreaterThanOrEqual(3);
    damageSegment(s, tkey(9, 0), 999);
    rebuildDerived(s);
    const b = faux();
    dessinerPontAerien(b.g, s, 0, -10, 20, 10, 1, 24, reg(false));
    expect(b.traits).toContain('#4a3c47');
    expect(a.traits).not.toContain('#4a3c47');
  });
  it('sans liane, rien n’est dessiné : pas de résidu une fois tout coupé et retiré', () => {
    const s = pontTendu();
    for (let x = 7; x <= 11; x++) s.segments.delete(tkey(x, 0));
    s.stats.segmentsGrown += 1;
    rebuildDerived(s);
    const a = faux();
    dessinerPontAerien(a.g, s, 0, -10, 20, 10, 1, 24, reg(false));
    expect(a.traits.length).toBe(0);
  });
  it('Effets réduits : la courbe de la liane ne change pas avec le temps', () => {
    const s = pontTendu();
    const f1 = faux(); dessinerPontAerien(f1.g, s, 0, -10, 20, 10, 0.5, 24, reg(true));
    const un = reperes.splice(0);
    const f2 = faux(); dessinerPontAerien(f2.g, s, 0, -10, 20, 10, 9.1, 24, reg(true));
    expect(reperes).toEqual(un);
    expect(un.length).toBeGreaterThan(0);
  });
  it('un ballon en vol se dessine sans liane posée, et finit sur la rive visée', () => {
    const s = monde();
    lancerPont(s, ballon(s).id, 11, 0);
    run(s, 60);
    const f = faux();
    dessinerPontAerien(f.g, s, 0, -10, 20, 10, 2, 24, reg(false));
    expect(f.traits.length).toBeGreaterThan(0);
    const p0 = positionBallon(ballon(s), 0.5);
    expect(p0.x).toBeGreaterThan(6.5);
    expect(p0.x).toBeLessThan(11.5);
    const fin = positionBallon(ballon(s), 1);
    expect(fin.x).toBeCloseTo(11.5, 6);
    expect(fin.y).toBeCloseTo(0.5, 6);
  });
  it('les lianes ne sont jamais dans les textures en cache : ni signature, ni chaîne, ni segment coupé gris', () => {
    const s = pontTendu();
    const idx = new SegIndex();
    idx.sync(s, 1, 0);
    // la rive de départ (0..6) est seule dans la signature des morceaux : le morceau de la liane n'a pas de texture propre
    let aerienPrimaire = 0;
    for (const [pk, ck] of idx.primary) {
      const p = s.segments.get(pk), c = s.segments.get(ck);
      if (p?.aerien === true || c?.aerien === true) aerienPrimaire++;
    }
    expect(aerienPrimaire).toBe(0);
    damageSegment(s, tkey(9, 0), 999);
    rebuildDerived(s);
    idx.sync(s, 1, 1);
    expect(idx.cutKeys.some((k) => s.segments.get(k)?.aerien === true)).toBe(false);
  });
  it('le renderer ne met jamais une liane dans une chaîne de texture', () => {
    const src = readFileSync('src/render/renderer.ts', 'utf8');
    expect(src).toContain('s0.aerien === true) return;');
    expect(src).toContain('dessinerPontAerien(');
  });
});

describe('interface', () => {
  it('le conseil nomme le Pont aérien quand on pousse vers l’eau, et reste muet sur le sol', () => {
    const s = monde();
    expect(conseilPont(s, { x: 8, y: 0 })).toContain('Un Pont aérien peut franchir l’eau');
    expect(conseilPont(s, { x: 3, y: 3 })).toBeNull();
    setTerrain(8, 1, Terrain.Roche);
    expect(conseilPont(s, { x: 8, y: 1 })).toContain('la roche');
    s.evo.crossWater = true;
    expect(conseilPont(s, { x: 8, y: 0 })).toBeNull();
  });
  it('avant le stade 2, le conseil annonce le pont au lieu de le proposer', () => {
    const s = monde();
    s.evo.stage = 1;
    expect(conseilPont(s, { x: 8, y: 0 })).toMatch(/Au stade/);
  });
  it('l’infobulle d’une tuile d’eau parle du pont, et du reste de ce qui franchit', () => {
    const s = monde();
    expect(indiceTerrain(s, Terrain.Eau)).toContain('Pont aérien');
    expect(indiceTerrain(s, Terrain.Eau)).toContain('Racines noyées');
    expect(indiceTerrain(s, Terrain.Roche)).toContain('Acide lithophage');
  });
  it('le bouton de la fiche n’existe que ballon prêt ; la barre dit le prix ou la raison du refus', () => {
    const s = monde();
    const o = ballon(s);
    expect(libellePont(o)).toBe('Lancer le pont');
    expect(barrePont(s, o.id, null).ok).toBe(false);
    const ok = barrePont(s, o.id, { x: 11, y: 0 });
    expect(ok.ok).toBe(true);
    expect(ok.text).toContain('5 tuiles');
    expect(ok.text).toContain('biomasse');
    expect(barrePont(s, o.id, { x: 8, y: 0 }).ok).toBe(false);
    lancerPont(s, o.id, 11, 0);
    expect(libellePont(o)).toBeUndefined();
    expect(lignesPont(s, o)[0].t).toContain('Ballon en vol');
  });
  it('la fiche du ballon au repos invite à désigner l’autre rive', () => {
    const s = monde();
    expect(lignesPont(s, ballon(s))[0].t).toContain('12 tuiles');
  });
});
