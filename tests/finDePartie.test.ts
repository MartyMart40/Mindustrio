// Fin de partie : la mobilisation de la colonie pendant une épargne active au stade Cortex (mycéliums, glandes et digesteurs,
// jeûne, plafond des nodules), et rien de changé sans épargne ni avant le stade 4. Faux monde : terrain et nœuds en mémoire.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, MOBILISATION, NODULE_STOCK_CAP, ORGANS, RECIPES } from '../src/content/content';
import { besoinEpargne, jeuneEpargne, mobilisationMycelium, mobilisationUsine, mobilisee, reserveEpargne } from '../src/sim/epargne';
import { tickBrain } from '../src/sim/evolution';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { CibleEpargne, GameState, Organ, OrganId } from '../src/sim/types';
import { NodeKind, TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld, setNode } from './_fauxMonde';

const ARBRE: CibleEpargne = { kind: 'organe', id: 'arbremonde' };
const SERPENT: CibleEpargne = { kind: 'creature', id: 'serpent' };
const BEHEMOTH: CibleEpargne = { kind: 'creature', id: 'behemoth' };

beforeEach(() => resetWorld());

function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickTentacles(s); tickOrgans(s); } }
/** Tentacule de (0,0) à (14,0), stock rempli de tout sauf de biomasse (réglée par le test), au stade voulu. */
function monde(stage: number, bio = 5000): GameState {
  const s = makeState(bio);
  s.evo.stage = stage;
  for (const k of ['fer', 'or', 'methane', 'chitine', 'neurogel', 'ichor'] as const) s.stock[k] = 100000;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) run(s, 1);
  return s;
}
function poser(s: GameState, type: OrganId, x: number, y: number): Organ {
  expect(placeOrgan(s, type, x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const epargner = (s: GameState, c: CibleEpargne): void => { expect(applyCommand(s, { type: 'epargne', cible: c }).ok).toBe(true); };
const annuler = (s: GameState): void => { expect(applyCommand(s, { type: 'epargne', cible: null }).ok).toBe(true); };

describe('réglages', () => {
  it('la mobilisation est celle du stade 4, et ses bonus restent mesurés', () => {
    expect(MOBILISATION.stage).toBe(4);
    expect(MOBILISATION.fungus).toBeGreaterThan(1);
    expect(MOBILISATION.fungus).toBeLessThanOrEqual(2);
    expect(MOBILISATION.plantRate).toBeGreaterThan(1);
    expect(MOBILISATION.plantRate).toBeLessThanOrEqual(3);
    expect(MOBILISATION.jeune).toBeGreaterThan(0.3);
    expect(MOBILISATION.jeune).toBeLessThan(1);
  });

  it('les merveilles restent très chères : des dizaines de milliers de biomasse et des milliers de matières rares', () => {
    expect(CREATURES.serpent.cost?.biomasse ?? 0).toBeGreaterThanOrEqual(60000);
    expect(ORGANS.arche.cost.biomasse ?? 0).toBeGreaterThanOrEqual(45000);
    expect(ORGANS.arbremonde.cost.biomasse ?? 0).toBeGreaterThanOrEqual(30000);
    expect(ORGANS.abysse.spawnCost?.biomasse ?? 0).toBeGreaterThanOrEqual(45000);
    expect(CREATURES.portenuee.cost?.biomasse ?? 0).toBeGreaterThanOrEqual(20000);
    // le Serpent reste la plus chère de toutes
    for (const id of ['behemoth', 'leviathan', 'reine', 'portenuee', 'kraken'] as const) {
      expect(CREATURES.serpent.cost?.biomasse ?? 0).toBeGreaterThan(CREATURES[id].cost?.biomasse ?? 0);
    }
    expect(CREATURES.serpent.cost?.neurogel ?? 0).toBeGreaterThanOrEqual(1500);
  });
});

describe('mobilisation', () => {
  it('neutre sans épargne à tous les stades, et neutre avant le stade 4 même avec une épargne', () => {
    for (const st of [1, 2, 3, 4]) {
      const s = makeState();
      s.evo.stage = st;
      expect(mobilisee(s)).toBe(false);
      expect(mobilisationUsine(s)).toBe(1);
      expect(mobilisationMycelium(s)).toBe(1);
      expect(jeuneEpargne(s)).toBe(1);
    }
    // (une épargne ne se prend pas avant le stade 4 ; un état forcé à la main reste neutre)
    const s = makeState();
    s.evo.stage = 3;
    s.epargne = { kind: 'organe', id: 'arbremonde', depuis: 0, reunie: false };
    expect(mobilisee(s)).toBe(false);
    expect(mobilisationUsine(s)).toBe(1);
    expect(mobilisationMycelium(s)).toBe(1);
    expect(jeuneEpargne(s)).toBe(1);
  });

  it('active au stade 4 dès que l\'épargne est choisie, quelle que soit la cible, et coupée à l\'annulation', () => {
    for (const c of [ARBRE, SERPENT, BEHEMOTH]) {
      const s = monde(4);
      if (c === SERPENT) s.megasEclos = ['behemoth', 'leviathan'];
      epargner(s, c);
      expect(mobilisee(s)).toBe(true);
      expect(mobilisationUsine(s)).toBe(MOBILISATION.plantRate);
      expect(mobilisationMycelium(s)).toBe(MOBILISATION.fungus);
      expect(jeuneEpargne(s)).toBe(MOBILISATION.jeune);
      annuler(s);
      expect(mobilisee(s)).toBe(false);
      expect(mobilisationUsine(s)).toBe(1);
    }
  });

  it('un mycélium rend son rendement de base sans épargne, multiplié pendant l\'épargne', () => {
    const rendu = (epargne: boolean): number => {
      const s = monde(4);
      poser(s, 'mycelium', 6, 1);
      if (epargne) epargner(s, ARBRE);
      const avant = s.stats.absorbed.biomasse;
      run(s, 20 * TPS);
      return (s.stats.absorbed.biomasse - avant) / 20;
    };
    const base = ORGANS.mycelium.yield as number;
    expect(rendu(false)).toBeCloseTo(base, 6);
    expect(rendu(true)).toBeCloseTo(base * MOBILISATION.fungus, 6);
  });

  it('digesteur et glande travaillent plus vite pendant l\'épargne (la chitine attendue par la cible)', () => {
    const fabrique = (epargne: boolean, type: 'glande' | 'digesteur'): number => {
      const s = monde(4, 50000);
      s.stock.minerai_fer = 100000;
      s.stock.chitine = 0;
      poser(s, type, 6, 1);
      if (epargne) epargner(s, ARBRE);
      const p = s.stats.produced;
      const avant = p.chitine + p.fer;
      run(s, 30 * TPS);
      return (p.chitine + p.fer - avant) / 30;
    };
    expect(fabrique(false, 'glande')).toBeCloseTo(ORGANS.glande.maxRate as number, 1);
    expect(fabrique(true, 'glande')).toBeCloseTo((ORGANS.glande.maxRate as number) * MOBILISATION.plantRate, 1);
    expect(fabrique(false, 'digesteur')).toBeCloseTo(ORGANS.digesteur.maxRate as number, 1);
    expect(fabrique(true, 'digesteur')).toBeCloseTo((ORGANS.digesteur.maxRate as number) * MOBILISATION.plantRate, 1);
  });

  it('le débit réglé par le joueur reste proportionnel : à zéro, rien ne sort', () => {
    const s = monde(4, 50000);
    s.stock.chitine = 0;
    const g = poser(s, 'glande', 6, 1);
    epargner(s, ARBRE);
    expect(applyCommand(s, { type: 'regler', id: g.id, rate: 0, recipe: 0 }).ok).toBe(true);
    const avant = s.stats.produced.chitine;
    run(s, 10 * TPS);
    expect(s.stats.produced.chitine).toBe(avant);
  });
});

describe('jeûne', () => {
  const entretien = (s: GameState): number => { s.tick = TPS; tickBrain(s); return s.brain.upkeep ?? 0; };

  it('une épargne active réduit l\'entretien du cerveau, et l\'annuler le rétablit', () => {
    const a = monde(4), b = monde(4);
    for (const s of [a, b]) for (let x = 2; x <= 10; x += 2) poser(s, 'epine', x, 1);
    epargner(b, ARBRE);
    const ua = entretien(a), ub = entretien(b);
    expect(ua).toBeGreaterThan(0);
    expect(ub).toBeCloseTo(ua * MOBILISATION.jeune, 9);
    annuler(b);
    expect(entretien(b)).toBeCloseTo(ua, 9);
  });
});

describe('ce que la cible attend encore', () => {
  it('zéro sans épargne', () => {
    const s = monde(4);
    for (const k of ['or', 'methane', 'fer', 'ichor'] as const) expect(besoinEpargne(s, k)).toBe(0);
  });

  it('compte la part du prix et ce que les glandes consommeront pour le neurogel et la chitine qui manquent', () => {
    const s = monde(4);
    s.megasEclos = ['behemoth', 'leviathan'];
    s.stock.neurogel = 100;
    s.stock.chitine = 0;
    epargner(s, SERPENT);
    const c = CREATURES.serpent.cost as Record<string, number>;
    const gel = RECIPES.find((r) => r.out === 'neurogel'), chit = RECIPES.find((r) => r.out === 'chitine');
    expect(reserveEpargne(s, 'or')).toBe(c.or);
    expect(besoinEpargne(s, 'or')).toBe(c.or + (gel?.in.or ?? 0) * (c.neurogel - 100));
    expect(besoinEpargne(s, 'methane')).toBe(c.methane + (gel?.in.methane ?? 0) * (c.neurogel - 100));
    expect(besoinEpargne(s, 'fer')).toBe((chit?.in.fer ?? 0) * c.chitine);
    // le neurogel une fois réuni, il ne reste que la part du prix
    s.stock.neurogel = c.neurogel + 5;
    expect(besoinEpargne(s, 'or')).toBe(c.or);
  });

  /** Ligne (0,0)..(10,0) avec un nodule en (8,0) et un gisement d'or dans son secteur. */
  function avecNodule(): GameState {
    const s = makeState(3000);
    s.evo.stage = 4;
    s.megasEclos = ['behemoth', 'leviathan'];
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    poser(s, 'nodule', 8, 0);
    setNode(8, 4, NodeKind.GisementOr, 60000);
    return s;
  }
  const versOr = (s: GameState): boolean => [...s.segments.values()].some((g) => g.y === 4);

  it('sans épargne, un nodule ne vise plus l\'or quand le stock est au plafond', () => {
    const s = avecNodule();
    s.stock.or = NODULE_STOCK_CAP;
    run(s, 20 * TPS);
    expect(versOr(s)).toBe(false);
  });

  it('avec une épargne qui attend de l\'or, le nodule continue au-delà du plafond, puis s\'arrête une fois le prix couvert', () => {
    const s = avecNodule();
    s.stock.or = NODULE_STOCK_CAP;
    s.stock.biomasse = 200000; // la réserve de biomasse de la cible ne doit pas retenir le saut du nodule
    epargner(s, SERPENT);
    run(s, 20 * TPS);
    expect(versOr(s)).toBe(true);
    const t = avecNodule();
    t.stock.biomasse = 200000;
    t.stock.neurogel = 100000;
    epargner(t, SERPENT);
    t.stock.or = NODULE_STOCK_CAP + besoinEpargne(t, 'or');
    run(t, 20 * TPS);
    expect(versOr(t)).toBe(false);
  });
});

describe('déterminisme et sauvegarde', () => {
  function partie(epargne: boolean): GameState {
    const s = monde(4, 60000);
    s.stock.minerai_fer = 500;
    s.stock.chitine = 0;
    poser(s, 'mycelium', 6, 1);
    poser(s, 'glande', 3, 1);
    poser(s, 'digesteur', 10, 1);
    if (epargne) epargner(s, ARBRE);
    for (let i = 0; i < 20 * TPS; i++) { s.tick++; tickTentacles(s); tickOrgans(s); tickBrain(s); }
    return s;
  }

  it('deux parties identiques donnent le même état, avec ou sans épargne', () => {
    expect(serialize(partie(true))).toBe(serialize(partie(true)));
    expect(serialize(partie(false))).toBe(serialize(partie(false)));
  });

  it('l\'épargne change bien le cours de la partie : plus de chitine, plus de biomasse absorbée', () => {
    const a = partie(false), b = partie(true);
    expect(b.stats.produced.chitine).toBeGreaterThan(a.stats.produced.chitine);
    expect(b.stats.absorbed.biomasse).toBeGreaterThan(a.stats.absorbed.biomasse);
  });

  it('la mobilisation survit à la sauvegarde (lue d\'après l\'épargne et le stade, pas d\'après un mod enregistré)', () => {
    const s = deserialize(serialize(partie(true)));
    expect(s.evo.stage).toBe(4);
    expect(mobilisee(s)).toBe(true);
    expect(mobilisationUsine(s)).toBe(MOBILISATION.plantRate);
    expect(mobilisationMycelium(s)).toBe(MOBILISATION.fungus);
    expect(jeuneEpargne(s)).toBe(MOBILISATION.jeune);
    expect(s.evo.mods.plantRate).toBe(1);
    expect(s.evo.mods.fungus).toBe(1);
  });
});
