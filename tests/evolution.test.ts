import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { BRAIN, TENTACLE } from '../src/content/content';
import { canEvolve, damageBrain, evolutionCost, evolve, tickBrain } from '../src/sim/evolution';
import { placeOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { TPS } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function rich(stage = 1): GameState {
  const s = makeState(100000);
  s.stock.fer = 100000; s.stock.or = 100000; s.stock.methane = 100000; s.stock.ichor = 1000;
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
    expect(s.stock.fer).toBe(100000 - 25);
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
    expect(evolutionCost(s, 'm_degats')).toEqual({ or: 100, ichor: 2 });
    expect(evolve(s, 'm_degats').ok).toBe(true);
    expect(s.evo.levels.m_degats).toBe(1);
    expect(s.evo.done).not.toContain('m_degats');
    expect(evolutionCost(s, 'm_degats')).toEqual({ or: 160, ichor: 4 }); // 3,2 -> 4
    expect(evolve(s, 'm_degats').ok).toBe(true);
    expect(evolutionCost(s, 'm_degats')).toEqual({ or: 256, ichor: 6 }); // 5,12 -> 6
    expect(evolve(s, 'm_degats').ok).toBe(true);
    expect(s.evo.levels.m_degats).toBe(3);
    expect(s.evo.mods.organDamage).toBeCloseTo(1.3);
    expect(s.stock.or).toBe(100000 - 100 - 160 - 256);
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
    expect(evolutionCost(t, 'm_degats')).toEqual({ or: 160, ichor: 4 });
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
