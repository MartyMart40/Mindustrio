// sim-03 : voies d'évolution exclusives et nouveaux mods (organes, tapis, évolution), sur le faux monde.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { BASE_MODS, EVOLUTIONS, GENES, ORGANS, TENTACLE } from '../src/content/content';
import { canEvolve, evolve, voies } from '../src/sim/evolution';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function rich(stage = 2): GameState {
  const s = makeState(100000);
  s.stock.fer = 100000; s.stock.or = 100000; s.stock.methane = 100000; s.stock.ichor = 1000;
  s.stock.chitine = 100000; s.stock.neurogel = 100000;
  s.evo.stage = stage;
  rebuildDerived(s);
  return s;
}
/** Fait pousser une ligne droite du cerveau vers (x, 0). */
function line(s: GameState, x: number): void {
  startGrowth(s, { x: 0, y: 0 }, { x, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
}
function ready(o: Organ | undefined): Organ {
  if (!o) throw new Error('organe absent');
  o.building = 0;
  return o;
}
const organAtTile = (s: GameState, x: number, y: number): Organ | undefined => s.organs.get(s.organAt.get(tkey(x, y)) ?? -1);

beforeEach(() => resetWorld());

describe('voies exclusives', () => {
  it('trois paires, une par stade, chaque voie exclut l\'autre et dit son prix', () => {
    const pairs = new Map<string, string[]>();
    for (const e of EVOLUTIONS) if (e.voie) pairs.set(e.voie, [...(pairs.get(e.voie) ?? []), e.id]);
    expect([...pairs.keys()]).toEqual(['stade2', 'stade3', 'stade4']);
    for (const ids of pairs.values()) {
      expect(ids.length).toBe(2);
      const [a, b] = ids.map((id) => EVOLUTIONS.find((e) => e.id === id)!);
      expect(a.excludes).toEqual([b.id]);
      expect(b.excludes).toEqual([a.id]);
      expect(a.repeatable).toBeFalsy();
      expect(a.toStage).toBeUndefined();
      expect(a.desc.length).toBeGreaterThan(40);
    }
  });

  it('acheter Ronces rend Mycose inachetable avec la bonne raison, et inversement', () => {
    const s = rich(2);
    expect(canEvolve(s, 'voie_mycose').ok).toBe(true);
    expect(evolve(s, 'voie_ronces').ok).toBe(true);
    expect(canEvolve(s, 'voie_mycose')).toEqual({ ok: false, reason: 'Incompatible avec : Ronces.' });
    expect(s.evo.mods.thorns).toBe(4);
    const t = rich(2);
    expect(evolve(t, 'voie_mycose').ok).toBe(true);
    expect(canEvolve(t, 'voie_ronces')).toEqual({ ok: false, reason: 'Incompatible avec : Mycose.' });
  });

  it('les voies demandent leur stade', () => {
    const s = rich(2);
    expect(canEvolve(s, 'voie_essaim').ok).toBe(false);
    expect(canEvolve(s, 'voie_predateur').ok).toBe(false);
    s.evo.stage = 4;
    expect(canEvolve(s, 'voie_essaim').ok).toBe(true);
    expect(canEvolve(s, 'voie_predateur').ok).toBe(true);
  });

  it('voies(state) donne les états, qui survivent à la sauvegarde', () => {
    const s = rich(4);
    expect(voies(s).map((v) => v.options.map((o) => o.etat))).toEqual([['libre', 'libre'], ['libre', 'libre'], ['libre', 'libre']]);
    evolve(s, 'voie_mycose');
    evolve(s, 'voie_essaim');
    const v = voies(s);
    expect(v[0]).toEqual({ voie: 'stade2', options: [{ id: 'voie_ronces', etat: 'exclue' }, { id: 'voie_mycose', etat: 'prise' }] });
    expect(v[1].options).toEqual([{ id: 'voie_essaim', etat: 'prise' }, { id: 'voie_bastion', etat: 'exclue' }]);
    expect(v[2].options.every((o) => o.etat === 'libre')).toBe(true);
    const r = deserialize(serialize(s));
    expect(voies(r)).toEqual(v);
    expect(r.evo.mods.tapisRadius).toBe(1);
    expect(r.evo.mods.hatch).toBe(2);
    expect(canEvolve(r, 'voie_ronces').reason).toBe('Incompatible avec : Mycose.');
  });

  it('Symbiose borne les dépouilles à zéro ; Prédateur les multiplie par 2,5', () => {
    const s = rich(4);
    evolve(s, 'voie_symbiose');
    expect(s.evo.mods.corpse).toBe(0);
    expect(s.evo.mods.stealth).toBeCloseTo(0.75, 9);
    expect(s.evo.mods.nidHeal).toBe(2);
    const t = rich(4);
    evolve(t, 'voie_predateur');
    expect(t.evo.mods.corpse).toBe(2.5);
    expect(t.evo.mods.leech).toBe(3);
    expect(t.evo.mods.upkeep).toBeCloseTo(1.25, 9);
  });
});

describe('effets des voies sur les organes et le tapis', () => {
  it('Mycose : le tapis s\'étend d\'une tuile autour des segments, tout de suite', () => {
    const s = rich(2);
    line(s, 20);
    const far = tkey(15, TENTACLE.tapisRadius + 1);
    expect(s.tapis.has(far)).toBe(false);
    const before = s.tapis.size;
    expect(evolve(s, 'voie_mycose').ok).toBe(true);
    expect(s.tapis.has(far)).toBe(true);
    expect(s.tapis.size).toBeGreaterThan(before);
    // une pousse suivante couvre aussi la tuile en plus
    startGrowth(s, { x: 20, y: 0 }, { x: 30, y: 0 });
    while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
    expect(s.tapis.has(tkey(28, TENTACLE.tapisRadius + 1))).toBe(true);
    // et le tapis reste cohérent après une reconstruction complète
    const size = s.tapis.size;
    s.dirty = true; rebuildDerived(s);
    expect(s.tapis.size).toBe(size);
  });

  it('Mycose : les mycéliums rendent 40 % de plus', () => {
    const yieldOf = (mycose: boolean): number => {
      const s = rich(2);
      line(s, 10);
      if (mycose) evolve(s, 'voie_mycose');
      expect(placeOrgan(s, 'mycelium', 5, 2).ok).toBe(true);
      ready(organAtTile(s, 5, 2));
      s.tick = TPS * 100;
      tickOrgans(s);
      return s.brain.myc ?? 0;
    };
    expect(yieldOf(false)).toBeCloseTo(ORGANS.mycelium.yield ?? 0, 9);
    expect(yieldOf(true)).toBeCloseTo((ORGANS.mycelium.yield ?? 0) * 1.4, 9);
  });

  it('Citadelle : parois 60 % plus solides à la pose, et le bonus survit à la Carapace', () => {
    const s = rich(3);
    line(s, 10);
    evolve(s, 'voie_bastion');
    placeOrgan(s, 'paroi', 4, 2);
    placeOrgan(s, 'epine', 6, 2);
    expect(organAtTile(s, 4, 2)!.maxHp).toBeCloseTo(ORGANS.paroi.hp * 1.6, 6);
    expect(organAtTile(s, 6, 2)!.maxHp).toBe(ORGANS.epine.hp);
    evolve(s, 'carapace');
    expect(organAtTile(s, 4, 2)!.maxHp).toBeCloseTo(ORGANS.paroi.hp * 1.6 * 1.4, 6);
    expect(organAtTile(s, 4, 2)!.hp).toBeCloseTo(ORGANS.paroi.hp * 1.6 * 1.4, 6);
    expect(organAtTile(s, 6, 2)!.maxHp).toBeCloseTo(ORGANS.epine.hp * 1.4, 6);
    // une paroi posée avant la voie la suit aussi
    const t = rich(3);
    line(t, 10);
    placeOrgan(t, 'paroi', 4, 2);
    evolve(t, 'voie_bastion');
    expect(organAtTile(t, 4, 2)!.maxHp).toBeCloseTo(ORGANS.paroi.hp * 1.6, 6);
  });

  it('Essaim : une couveuse incube deux fois plus vite et l\'éclosion coûte 30 % de moins', () => {
    const run = (essaim: boolean): { n: number; spent: number } => {
      const s = rich(3);
      line(s, 10);
      if (essaim) evolve(s, 'voie_essaim');
      s.evo.mods.brood = 100; // pas de plafond pendant l'essai
      placeOrgan(s, 'couveuse', 5, 2);
      ready(organAtTile(s, 5, 2));
      const bio = s.stock.biomasse;
      for (let i = 0; i < 60 * TPS; i++) { s.tick++; tickOrgans(s); }
      return { n: s.creatures.size, spent: bio - s.stock.biomasse };
    };
    const base = run(false), fast = run(true);
    // (une éclosion tous les spawnTicks + 1 tics, la première tout de suite)
    expect(base.n).toBe(5);
    expect(fast.n).toBe(10);
    expect(fast.spent / fast.n).toBeCloseTo((ORGANS.couveuse.spawnCost!.biomasse as number) * 0.7, 6);
    expect(base.spent / base.n).toBeCloseTo(ORGANS.couveuse.spawnCost!.biomasse as number, 6);
  });

  it('Symbiose : les nids soignent deux fois plus vite', () => {
    const heal = (symbiose: boolean): number => {
      const s = rich(4);
      line(s, 10);
      if (symbiose) evolve(s, 'voie_symbiose');
      placeOrgan(s, 'nid', 5, 2);
      ready(organAtTile(s, 5, 2));
      const seg = s.segments.get(tkey(5, 0))!;
      seg.hp = 1;
      for (let i = 0; i < 4 * TPS; i++) { s.tick++; tickOrgans(s); }
      return seg.hp - 1;
    };
    const a = heal(false), b = heal(true);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeCloseTo(Math.min(2 * a, TENTACLE.hp[1] - 1), 6);
  });
});

describe('gènes qui changent une règle', () => {
  it('au moins 20 gènes, ids uniques, mods connus, et sous_eau refusée si l\'eau est déjà traversable', () => {
    expect(GENES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(GENES.map((g) => g.id)).size).toBe(GENES.length);
    for (const g of GENES) for (const k in g.mods ?? {}) expect(BASE_MODS).toHaveProperty(k);
    for (const g of GENES) expect(g.name + g.desc + (g.regle ?? '')).not.toMatch(/[–—]/);
    for (const e of EVOLUTIONS) expect(e.name + e.desc).not.toMatch(/[–—]/);
    const s = rich(2);
    s.evo.crossWater = true;
    expect(canEvolve(s, 'sous_eau')).toEqual({ ok: false, reason: 'Déjà acquise.' });
  });
});
