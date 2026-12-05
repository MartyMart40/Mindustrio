// bibittes : achat des évolutions de la branche des créatures (niveaux, coûts croissants, plafond), effet sur l'état, sauvegarde.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { CREATURES, EVOLUTIONS, ORGANS } from '../src/content/content';
import { canEvolve, evolutionCost, evolve } from '../src/sim/evolution';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Organ } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

const BIBITTES = EVOLUTIONS.filter((e) => e.id.startsWith('cb_'));

function riche(stage = 3): GameState {
  const s = makeState(1e7);
  s.stock.fer = 1e6; s.stock.or = 1e6; s.stock.methane = 1e6; s.stock.ichor = 1000; s.stock.chitine = 1e6; s.stock.neurogel = 1e6;
  s.evo.stage = stage;
  rebuildDerived(s);
  return s;
}

beforeEach(() => resetWorld());

describe('branche des bibittes', () => {
  it('cinq évolutions à niveaux, dans la colonne Créatures, du stade Ganglion', () => {
    expect(BIBITTES.map((e) => e.id).sort()).toEqual(['cb_couvee', 'cb_meute', 'cb_plaques', 'cb_ailes', 'cb_venin'].sort());
    for (const e of BIBITTES) {
      expect(e.branch).toBe('creatures');
      expect(e.stage).toBe(3);
      expect(e.repeatable).toBe(true);
      expect(e.maxLevel).toBeGreaterThanOrEqual(4);
      expect(e.costGrowth).toBeGreaterThan(1);
      expect(e.name + e.desc).not.toMatch(/[–—]/);
    }
  });
  it('refusées avant le stade Ganglion', () => {
    const s = riche(2);
    for (const e of BIBITTES) expect(canEvolve(s, e.id).ok).toBe(false);
  });
  it('chaque niveau paie, ajoute son effet et coûte plus cher ; plafond au dernier niveau', () => {
    for (const e of BIBITTES) {
      const s = riche();
      const key = Object.keys(e.mods ?? {})[0] as keyof typeof s.evo.mods;
      const avant = s.evo.mods[key];
      let prec = 0;
      for (let n = 1; n <= (e.maxLevel as number); n++) {
        const cout = evolutionCost(s, e.id);
        const total = Object.values(cout).reduce((a, b) => a + (b ?? 0), 0);
        expect(total, e.id + ' niveau ' + n).toBeGreaterThan(prec);
        prec = total;
        const bio0 = s.stock.biomasse;
        expect(evolve(s, e.id).ok, e.id).toBe(true);
        expect(bio0 - s.stock.biomasse).toBe(cout.biomasse ?? 0);
        expect(s.evo.levels[e.id]).toBe(n);
        expect(s.evo.mods[key]).toBeCloseTo(avant + (e.mods?.[key] as number) * n, 9);
      }
      const reste = { ...s.stock };
      const r = evolve(s, e.id);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/maximal/);
      expect(s.stock).toEqual(reste);
      expect(s.events.filter((x) => x.type === 'evolution' && x.id === e.id)).toHaveLength(e.maxLevel as number);
    }
  });
  it("refusée sans les ressources, sans rien payer", () => {
    const s = riche();
    s.stock.chitine = 10;
    const avant = { ...s.stock };
    expect(evolve(s, 'cb_venin').ok).toBe(false);
    expect(s.stock).toEqual(avant);
    expect(s.evo.levels.cb_venin).toBeUndefined();
  });
  it('Plaques chitineuses : les créatures déjà écloses gagnent la vie en plus', () => {
    const s = riche();
    const c = spawnCreatureReel(s, 'broyeur');
    c.hp = 100;
    evolve(s, 'cb_plaques');
    evolve(s, 'cb_plaques');
    const max = Math.round(CREATURES.broyeur.hp * 1.2);
    expect(c.maxHp).toBe(max);
    expect(c.hp).toBe(100 + (max - CREATURES.broyeur.hp));
  });
  it('Couvée rapide : le délai avant la prochaine éclosion raccourcit de 12 % par niveau', () => {
    const delai = (niveaux: number): number => {
      const s = riche(3);
      s.stock.biomasse = 1e7;
      startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
      while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
      for (let i = 0; i < niveaux; i++) evolve(s, 'cb_couvee');
      expect(placeOrgan(s, 'ruche', 5, 2).ok).toBe(true);
      const o = s.organs.get(s.organAt.get(tkey(5, 2)) as number) as Organ;
      o.building = 0; o.cooldown = 0;
      s.tick++; tickOrgans(s);
      expect(s.creatures.size).toBe(1);
      return o.cooldown;
    };
    const base = delai(0);
    expect(base).toBeCloseTo(ORGANS.ruche.spawnTicks as number, 6);
    expect(delai(2)).toBeCloseTo(base / 1.24, 6);
  });
  it('la Reine-mère éclot du cocon royal sur consigne, pour son prix exact, une seule à la fois', () => {
    const s = riche(4);
    startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
    while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
    expect(placeOrgan(s, 'cocon_royal', 5, 2).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(5, 2)) as number) as Organ;
    o.building = 0; o.cooldown = 0;
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'reine', posture: 'siege' }).ok).toBe(true);
    const st0 = { ...s.stock };
    s.tick++; tickOrgans(s);
    expect([...s.creatures.values()].map((c) => c.type)).toEqual(['reine']);
    const cost = CREATURES.reine.cost!;
    for (const k of Object.keys(cost) as (keyof typeof cost)[]) expect(st0[k] - s.stock[k]).toBeCloseTo(cost[k] as number, 6);
    expect(s.events.filter((e) => e.type === 'megaEclot')).toEqual([expect.objectContaining({ creature: 'reine' })]);
    expect(o.cooldown).toBeGreaterThanOrEqual((CREATURES.reine.hatchTicks as number) - 1);
    o.cooldown = 0;
    s.tick++; tickOrgans(s);
    expect([...s.creatures.values()].filter((c) => c.type === 'reine')).toHaveLength(1);
    expect(s.creatures.size).toBe(1);
  });
  it('sauvegarde aller-retour : niveaux, effets, reine, ponte et couvée', () => {
    const s = riche();
    for (const e of BIBITTES) { evolve(s, e.id); evolve(s, e.id); }
    const q = spawnCreatureReel(s, 'reine');
    q.lay = 77;
    const p = spawnCreatureReel(s, 'rampant');
    p.mother = q.id;
    const txt = serialize(s);
    const r = deserialize(txt);
    expect(r.evo.levels).toEqual(s.evo.levels);
    expect(r.evo.mods).toEqual(s.evo.mods);
    expect(r.creatures.get(q.id)).toMatchObject({ type: 'reine', lay: 77 });
    expect(r.creatures.get(p.id)?.mother).toBe(q.id);
    expect(serialize(r)).toBe(txt);
  });
  it('une ancienne sauvegarde sans ces effets se charge avec des valeurs neutres', () => {
    const s = riche();
    const raw = JSON.parse(serialize(s));
    for (const k of ['venom', 'plates', 'wingSpeed', 'netShort', 'packBonus']) delete raw.evo.mods[k];
    const r = deserialize(JSON.stringify(raw));
    expect(r.evo.mods).toMatchObject({ venom: 0, plates: 0, wingSpeed: 0, netShort: 0, packBonus: 0 });
  });
});

/** Créature posée à la main, avec la vie que donnent les effets courants (le faux combat n'en tient pas compte). */
function spawnCreatureReel(s: GameState, type: 'broyeur' | 'reine' | 'rampant'): Creature {
  const hp = Math.round(CREATURES[type].hp * (s.evo.mods.creatureHp + s.evo.mods.plates));
  const c: Creature = { id: s.nextId++, type, x: 3, y: 3, hp, maxHp: hp, cooldown: 0, target: 0 };
  s.creatures.set(c.id, c);
  return c;
}
