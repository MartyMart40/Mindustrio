import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { BASE_MODS, BRAIN, EVOLUTIONS, TENTACLE } from '../src/content/content';
import { canEvolve, damageBrain, evolutionCost, evolve, methaneBudget, tickBrain } from '../src/sim/evolution';
import { placeOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { TPS } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function rich(stage = 1): GameState {
  const s = makeState(100000);
  s.stock.fer = 100000; s.stock.or = 100000; s.stock.methane = 100000; s.stock.ichor = 1000;
  s.stock.chitine = 100000; s.stock.neurogel = 100000;
  s.evo.stage = stage;
  rebuildDerived(s);
  return s;
}

beforeEach(() => resetWorld());

describe('évolutions', () => {
  it('achète une évolution : paie, ajoute le modificateur, événement', () => {
    const s = rich();
    expect(evolutionCost(s, 'pousse_rapide')).toEqual({ biomasse: 100 });
    expect(evolve(s, 'pousse_rapide').ok).toBe(true);
    expect(s.stock.biomasse).toBe(100000 - 100);
    expect(s.evo.mods.growthSpeed).toBeCloseTo(1.5);
    expect(s.evo.done).toEqual(['pousse_rapide']);
    expect(s.events).toContainEqual({ type: 'evolution', id: 'pousse_rapide' });
    // pas deux fois
    expect(canEvolve(s, 'pousse_rapide').ok).toBe(false);
    expect(evolve(s, 'pousse_rapide').ok).toBe(false);
    expect(s.stock.biomasse).toBe(100000 - 100);
  });

  it('refuse : id inconnu, stade insuffisant, stock insuffisant', () => {
    const s = rich();
    expect(canEvolve(s, 'nimporte').ok).toBe(false);
    expect(evolutionCost(s, 'nimporte')).toEqual({});
    expect(canEvolve(s, 'sous_eau').ok).toBe(false);
    expect(canEvolve(s, 'stade3').ok).toBe(false);
    s.stock.fer = 24;
    const r = evolve(s, 'stade2');
    expect(r.ok).toBe(false);
    expect(r.reason).toBeTruthy();
    expect(s.evo.stage).toBe(1);
    expect(s.stock.biomasse).toBe(100000);
  });

  it('change de stade, ce qui débloque la suite', () => {
    const s = rich();
    expect(evolve(s, 'stade2').ok).toBe(true);
    expect(s.evo.stage).toBe(2);
    expect(s.events).toContainEqual({ type: 'stade', stage: 2 });
    expect(s.stock.fer).toBe(100000 - 60);
    expect(canEvolve(s, 'stade2').ok).toBe(false);
    expect(evolve(s, 'sous_eau').ok).toBe(true);
    expect(s.evo.crossWater).toBe(true);
    expect(s.evo.crossRock).toBe(false);
    expect(evolve(s, 'stade3').ok).toBe(true);
    expect(evolve(s, 'sous_roche').ok).toBe(true);
    expect(s.evo.crossRock).toBe(true);
    expect(evolve(s, 'stade4').ok).toBe(true);
    expect(s.evo.stage).toBe(4);
    expect(s.events.filter((e) => e.type === 'stade').length).toBe(3);
  });

  it('mutations répétables : coût croissant, arrondi au supérieur, effets cumulés', () => {
    const s = rich(4);
    expect(evolutionCost(s, 'm_degats')).toEqual({ neurogel: 40, ichor: 2 });
    expect(evolve(s, 'm_degats').ok).toBe(true);
    expect(s.evo.levels.m_degats).toBe(1);
    expect(s.evo.done).not.toContain('m_degats');
    expect(evolutionCost(s, 'm_degats')).toEqual({ neurogel: 64, ichor: 4 }); // 3,2 -> 4
    expect(evolve(s, 'm_degats').ok).toBe(true);
    expect(evolutionCost(s, 'm_degats')).toEqual({ neurogel: 103, ichor: 6 }); // 102,4 -> 103 ; 5,12 -> 6
    expect(evolve(s, 'm_degats').ok).toBe(true);
    expect(s.evo.levels.m_degats).toBe(3);
    expect(s.evo.mods.organDamage).toBeCloseTo(1.3);
    expect(s.stock.neurogel).toBe(100000 - 40 - 64 - 103);
    expect(s.stock.ichor).toBe(1000 - 2 - 4 - 6);
    expect(evolve(s, 'm_flux').ok).toBe(true);
    expect(s.evo.mods.flowSpeed).toBeCloseTo(1.1);
    expect(s.evo.mods.absorbRate).toBeCloseTo(1.1);
  });

  it('la carapace renforce aussi les segments et organes existants', () => {
    const s = rich(2);
    startGrowth(s, { x: 0, y: 0 }, { x: 5, y: 0 });
    while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
    placeOrgan(s, 'epine', 4, 2);
    expect(evolve(s, 'carapace').ok).toBe(true);
    for (const g of s.segments.values()) {
      expect(g.maxHp).toBeCloseTo(TENTACLE.hp[1] * 1.4);
      expect(g.hp).toBeCloseTo(g.maxHp);
    }
    const o = [...s.organs.values()][0];
    expect(o.maxHp).toBeCloseTo(120 * 1.4);
  });

  it("l'évolution survit à la sauvegarde", () => {
    const s = rich(4);
    evolve(s, 'm_degats');
    evolve(s, 'pousse_rapide');
    const t = deserialize(serialize(s));
    expect(t.evo).toEqual(s.evo);
    expect(evolutionCost(t, 'm_degats')).toEqual({ neurogel: 64, ichor: 4 });
  });
});

describe('cerveau', () => {
  it('digère lentement le minerai brut, en alternant fer et or', () => {
    const s = rich();
    s.stock.fer = 0; s.stock.or = 0;
    s.stock.minerai_fer = 3; s.stock.minerai_or = 3;
    for (let i = 0; i < BRAIN.digestTicks - 1; i++) { s.tick++; tickBrain(s); }
    expect(s.stock.fer + s.stock.or).toBe(0);
    s.tick++; tickBrain(s);
    expect(s.stock.fer + s.stock.or).toBe(1);
    for (let i = 0; i < BRAIN.digestTicks * 3; i++) { s.tick++; tickBrain(s); }
    expect(s.stock.fer).toBe(2);
    expect(s.stock.or).toBe(2);
    for (let i = 0; i < BRAIN.digestTicks * 5; i++) { s.tick++; tickBrain(s); }
    expect(s.stock).toMatchObject({ fer: 3, or: 3, minerai_fer: 0, minerai_or: 0 });
  });

  it('digère un seul type de minerai sans attendre', () => {
    const s = rich();
    s.stock.or = 0;
    s.stock.minerai_or = 2;
    for (let i = 0; i < BRAIN.digestTicks * 2; i++) { s.tick++; tickBrain(s); }
    expect(s.stock.or).toBe(2);
    expect(s.stock.minerai_or).toBe(0);
  });

  it('régénère, sans dépasser le maximum', () => {
    const s = rich();
    s.brain.hp = s.brain.maxHp - 10;
    for (let i = 0; i < TPS; i++) { s.tick++; tickBrain(s); }
    expect(s.brain.hp).toBeCloseTo(s.brain.maxHp - 10 + BRAIN.regenPerSec, 5);
    for (let i = 0; i < TPS * 10; i++) { s.tick++; tickBrain(s); }
    expect(s.brain.hp).toBe(s.brain.maxHp);
  });

  it("damageBrain : événement au plus une fois par seconde", () => {
    const s = rich();
    for (let i = 0; i < TPS * 3; i++) { s.tick++; damageBrain(s, 1); damageBrain(s, 1); }
    expect(s.brain.hp).toBe(s.brain.maxHp - TPS * 6);
    expect(s.events.filter((e) => e.type === 'cerveauTouche').length).toBe(3);
    damageBrain(s, 1e9);
    expect(s.brain.hp).toBe(0);
    expect(() => serialize(s)).not.toThrow();
  });
});

describe('nouvelles matières et nouvelles évolutions', () => {
  it('les stades 3 et 4 exigent chitine et neurogel', () => {
    const cost = (id: string) => EVOLUTIONS.find((e) => e.id === id)!.cost;
    expect(cost('stade3').chitine).toBeGreaterThan(0);
    expect(cost('stade3').fer).toBeGreaterThan(0);
    expect(cost('stade3').or).toBeGreaterThan(0);
    for (const k of ['chitine', 'neurogel', 'methane', 'ichor'] as const) expect(cost('stade4')[k]).toBeGreaterThan(0);
    const s = rich(2);
    s.stock.chitine = (cost('stade3').chitine as number) - 1;
    expect(canEvolve(s, 'stade3').ok).toBe(false);
    s.stock.chitine += 1;
    expect(evolve(s, 'stade3').ok).toBe(true);
    expect(s.stock.chitine).toBe(0);
    s.stock.chitine = 1000; s.stock.neurogel = (cost('stade4').neurogel as number) - 1;
    expect(canEvolve(s, 'stade4').ok).toBe(false);
    s.stock.neurogel += 1;
    expect(evolve(s, 'stade4').ok).toBe(true);
    expect(s.stock.neurogel).toBe(0);
  });

  it('toutes les mutations répétables consomment du neurogel et de l\'ichor', () => {
    // (l'offrande, sim-04, est un puits de biomasse et d'or ouvert dès le stade 2 ; les évolutions de bibittes cb_ sont à niveaux bornés dès le stade 3 ; les rangs d'ADN se paient en ADN)
    for (const e of EVOLUTIONS) if (e.repeatable && e.id !== 'm_offrande' && !e.id.startsWith('cb_') && e.famille === undefined) {
      expect(e.cost.neurogel, e.id).toBeGreaterThan(0);
      expect(e.cost.ichor, e.id).toBeGreaterThan(0);
    }
    // les évolutions de stade 3 demandent une matière composée
    for (const e of EVOLUTIONS) if (e.stage === 3 && !e.repeatable) {
      expect((e.cost.chitine ?? 0) + (e.cost.neurogel ?? 0), e.id).toBeGreaterThan(0);
    }
  });

  it('aucun texte ne contient de tiret cadratin ou demi-cadratin', () => {
    for (const e of EVOLUTIONS) expect(e.name + e.desc).not.toMatch(/[\u2013\u2014]/);
  });

  it('chaque mod a une valeur de base, et chaque évolution ne touche que des mods connus', () => {
    for (const e of EVOLUTIONS) for (const k in e.mods ?? {}) expect(BASE_MODS).toHaveProperty(k);
    expect(new Set(EVOLUTIONS.map((e) => e.id)).size).toBe(EVOLUTIONS.length);
  });

  it('métabolisme économe : le métabolisme baisse de 30 %', () => {
    const upkeep = (evolved: boolean): number => {
      const s = rich(2);
      startGrowth(s, { x: 0, y: 0 }, { x: 30, y: 0 });
      while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
      placeOrgan(s, 'epine', 4, 2);
      if (evolved) expect(evolve(s, 'metabolisme').ok).toBe(true);
      const bio = s.stock.biomasse;
      s.tick = TPS * 10; tickBrain(s);
      // (le stock de test est énorme : on retire ce qui a pourri, voir BRAIN.rot)
      expect(s.brain.upkeep).toBeCloseTo(bio - s.stock.biomasse - (s.brain.rot ?? 0), 8);
      return s.brain.upkeep as number;
    };
    const base = upkeep(false);
    expect(base).toBeCloseTo(29 * BRAIN.upkeep.perSegment + BRAIN.upkeep.perOrgan, 8);
    expect(upkeep(true)).toBeCloseTo(base * 0.7, 8);
  });

  it('sucs gastriques : le cerveau digère deux fois plus vite', () => {
    const s = rich();
    s.stock.fer = 0;
    s.stock.minerai_fer = 100;
    expect(evolve(s, 'sucs_gastriques').ok).toBe(true);
    expect(s.evo.mods.brainDigest).toBe(2);
    for (let i = 0; i < BRAIN.digestTicks * 10; i++) { s.tick++; tickBrain(s); }
    expect(s.stock.fer).toBe(Math.floor((BRAIN.digestTicks * 10) / Math.ceil(BRAIN.digestTicks / 2)));
    expect(s.stock.fer).toBeGreaterThanOrEqual(19);
  });

  it('chair régénérante : le cerveau se régénère trois fois plus vite', () => {
    const s = rich(3);
    expect(evolve(s, 'regeneration').ok).toBe(true);
    s.brain.hp = s.brain.maxHp - 500;
    for (let i = 0; i < TPS; i++) { s.tick++; tickBrain(s); }
    expect(s.brain.hp).toBeCloseTo(s.brain.maxHp - 500 + BRAIN.regenPerSec * 3, 5);
  });

  it('dards effilés et couvées nombreuses règlent leur mod', () => {
    const s = rich(3);
    expect(evolve(s, 'dards_longs').ok).toBe(true);
    expect(s.evo.mods.organRange).toBeCloseTo(1.2);
    expect(evolve(s, 'couvees').ok).toBe(true);
    expect(s.evo.mods.brood).toBeCloseTo(1.5);
  });

  it("une ancienne sauvegarde sans les nouveaux champs se charge avec les valeurs par défaut", () => {
    const s = rich(2);
    evolve(s, 'peristaltisme');
    const raw = JSON.parse(serialize(s));
    delete raw.stock.chitine; delete raw.stock.neurogel;
    delete raw.stats.absorbed.chitine; delete raw.stats.absorbed.neurogel;
    for (const k of ['upkeep', 'organRange', 'brood', 'brainRegen', 'brainDigest', 'sector']) delete raw.evo.mods[k];
    const t = deserialize(JSON.stringify(raw));
    expect(t.stock.chitine).toBe(0);
    expect(t.stock.neurogel).toBe(0);
    expect(t.stats.absorbed.chitine).toBe(0);
    expect(t.evo.mods).toEqual({ ...BASE_MODS, flowSpeed: 1.35 });
    expect(t.stock.fer).toBe(s.stock.fer);
    for (let i = 0; i < TPS * 3; i++) { t.tick++; tickTentacles(t); tickBrain(t); }
    expect(Number.isFinite(t.stock.biomasse)).toBe(true);
    expect(Number.isFinite(t.brain.hp)).toBe(true);
  });
});

describe('budget de méthane', () => {
  it('compte le méthane du neurogel manquant en plus du coût direct', () => {
    const s = makeState(100000);
    s.stock.neurogel = 1000; s.stock.methane = 100;
    const b = methaneBudget(s, 'stade4');
    expect(b.direct).toBe(700);
    expect(b.viaGel).toBe(1000);
    expect(b.besoin).toBe(1700);
    expect(b.manque).toBe(1600);
  });
});
