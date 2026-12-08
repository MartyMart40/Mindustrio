// ADN : matière, rangs par famille, héritage plein, sources, sauvegarde, foule (étape 1).
import { describe, expect, it } from 'vitest';
import { ADN, BOON_ORDER, BOONS, BOSS, CONQUEST, EVOLUTIONS, FAMILLES_ADN, ITEMS, ITEM_ORDER, ORGANS, SITE_RULES } from '../src/content/content';
import { adnEffet, adnEffetRang, familleAdn, rangsAdn } from '../src/sim/adn';
import { canEvolve, evolutionCost, evolve } from '../src/sim/evolution';
import { adaptBudget } from '../src/sim/milieu';
import { swarmOptions } from '../src/sim/planet';
import { fouleDe } from '../src/sim/waves';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame } from '../src/sim/sim';
import { emptyStock } from '../src/sim/stock';
import type { GameState } from '../src/sim/types';
import { categorieEvo } from '../src/ui/categoriesEvo';

function swarmNow(s: GameState): void {
  s.conquered = true; s.stock.ichor = 100;
  expect(applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] }).ok).toBe(true);
}

describe('ADN : matière et rangs', () => {
  it('la matière existe, ambre, rangée dans l’ordre d’affichage, stock vide à 0', () => {
    expect(ITEMS.adn.name).toBe('ADN fossile');
    expect(ITEMS.adn.color).toBe('#ffb454');
    expect(ITEM_ORDER).toContain('adn');
    expect(emptyStock().adn).toBe(0);
    expect(createGame(1).stock.adn).toBe(0);
  });

  it('cinq familles, répétables à cinq rangs, coûts 4, 6, 9, 14, 21 ADN, rangées dans la catégorie ADN', () => {
    expect(FAMILLES_ADN.length).toBe(5);
    for (const id of FAMILLES_ADN) {
      const def = EVOLUTIONS.find((e) => e.id === 'adn_' + id)!;
      expect(def.repeatable).toBe(true);
      expect(def.maxLevel).toBe(5);
      expect(def.plein).toBe(true);
      expect(categorieEvo(def)).toBe('adn');
      const s = createGame(1);
      s.evo.stage = 4;
      s.stock.adn = 1000;
      const couts: number[] = [];
      for (let r = 0; r < 5; r++) {
        const c = evolutionCost(s, def.id);
        expect(Object.keys(c)).toEqual(['adn']);
        couts.push(c.adn as number);
        expect(evolve(s, def.id).ok).toBe(true);
      }
      expect(couts).toEqual([4, 6, 9, 14, 21]);
      expect(s.stock.adn).toBe(1000 - 54);
      expect(s.evo.levels[def.id]).toBe(5);
      expect(s.evo.mods[ADN.familles[id].mod]).toBe(5);
      expect(canEvolve(s, def.id).ok).toBe(false); // niveau maximal
    }
  });

  it('chaque famille exige son stade et de l’ADN', () => {
    const s = createGame(1);
    expect(canEvolve(s, 'adn_epine').ok).toBe(false); // pas d'ADN
    s.stock.adn = 100;
    expect(canEvolve(s, 'adn_epine').ok).toBe(true);
    expect(canEvolve(s, 'adn_fouet').ok).toBe(true);
    for (const id of ['adn_aiguillon', 'adn_paroi', 'adn_acide']) expect(canEvolve(s, id).ok, id).toBe(false);
    s.evo.stage = 2;
    expect(canEvolve(s, 'adn_aiguillon').ok).toBe(true);
    expect(canEvolve(s, 'adn_paroi').ok).toBe(true);
    expect(canEvolve(s, 'adn_acide').ok).toBe(false);
    s.evo.stage = 3;
    expect(canEvolve(s, 'adn_acide').ok).toBe(true);
  });

  it('les familles ciblent des organes réels, sans recouvrement', () => {
    const vus = new Set<string>();
    for (const id of FAMILLES_ADN) for (const o of ADN.familles[id].organes) {
      expect(ORGANS[o], o).toBeDefined();
      expect(vus.has(o), o).toBe(false);
      vus.add(o);
      expect(familleAdn(o)).toBe(id);
    }
    expect(familleAdn('epine')).toBe('epine');
    expect(familleAdn('cracheur')).toBe('acide');
    expect(familleAdn('mycelium')).toBeUndefined();
  });

  it('effets cumulés : R1 +30 % dégâts, R2 cadence et portée, R4 dégâts et vie', () => {
    expect(adnEffetRang('epine', 0)).toMatchObject({ degats: 0, cadence: 0, portee: 0, pv: 0, perce: 1, arc: 1, zone: 0, ronces: 0 });
    expect(adnEffetRang('epine', 1).degats).toBeCloseTo(0.3, 9);
    expect(adnEffetRang('epine', 2).cadence).toBeCloseTo(0.2, 9);
    expect(adnEffetRang('epine', 2).portee).toBe(1);
    expect(adnEffetRang('epine', 4).pv).toBeCloseTo(0.25, 9);
    expect(adnEffetRang('epine', 4).degats).toBeCloseTo(0.3 + 0.35, 9);
    expect(adnEffetRang('paroi', 1).pv).toBeCloseTo(0.25, 9);
    expect(adnEffetRang('paroi', 2).pv).toBeCloseTo(0.5, 9);
    // hors rang : borné
    expect(adnEffetRang('epine', 99)).toEqual(adnEffetRang('epine', 5));
    const s = createGame(1);
    s.evo.mods.adnEpine = 2;
    expect(adnEffet(s.evo.mods, 'epine').portee).toBe(1);
    expect(adnEffet(s.evo.mods, 'cracheur').portee).toBe(0);
  });

  it('la vie des organes de la famille suit les rangs, même ceux déjà posés', () => {
    const s = createGame(1);
    s.evo.stage = 4;
    s.stock.adn = 1000; s.stock.biomasse = 1e5; s.stock.fer = 1e5;
    const o = { id: s.nextId++, type: 'paroi' as const, x: 5, y: 5, hp: ORGANS.paroi.hp, maxHp: ORGANS.paroi.hp, connected: true, cooldown: 0, building: 0 };
    s.organs.set(o.id, o);
    expect(evolve(s, 'adn_paroi').ok).toBe(true);
    expect(o.maxHp).toBeCloseTo(ORGANS.paroi.hp * 1.25, 6);
    expect(o.hp).toBeCloseTo(o.maxHp, 6);
    expect(evolve(s, 'adn_paroi').ok).toBe(true);
    expect(o.maxHp).toBeCloseTo(ORGANS.paroi.hp * 1.5, 6);
    // une autre famille ne touche pas la paroi
    expect(evolve(s, 'adn_acide').ok).toBe(true);
    expect(o.maxHp).toBeCloseTo(ORGANS.paroi.hp * 1.5, 6);
  });
});

describe('ADN : sources', () => {
  it('bastions, forteresse, antenne, boss et relique donnent de l’ADN', () => {
    expect(CONQUEST.bastion.loot.adn).toBeGreaterThan(0);
    expect(CONQUEST.fortress.loot.adn).toBeGreaterThan(0);
    expect(SITE_RULES.antenne.loot.adn).toBeGreaterThan(0);
    for (const b of Object.keys(BOSS.reward) as (keyof typeof BOSS.reward)[]) expect(BOSS.reward[b].adn, b).toBeGreaterThan(0);
    expect(BOONS.b_adn.gain?.adn).toBeGreaterThan(0);
    expect(BOON_ORDER).not.toContain('b_ichor');
  });
});

describe('ADN : persistance', () => {
  it('à l’essaimage : rangs pleins réveillés dès leur stade, ADN non dépensé conservé', () => {
    const s = createGame(4);
    s.evo.stage = 4;
    s.stock.adn = 200;
    for (let i = 0; i < 3; i++) expect(evolve(s, 'adn_epine').ok).toBe(true);
    for (let i = 0; i < 2; i++) expect(evolve(s, 'adn_paroi').ok).toBe(true);
    expect(evolve(s, 'adn_acide').ok).toBe(true);
    const reste = s.stock.adn;
    swarmNow(s);
    expect(s.planet).toBe(2);
    expect(s.stock.adn).toBe(reste);
    // stade 1 : les Dards sont là tout de suite, pas les familles de stade 2 et 3
    expect(s.evo.levels.adn_epine).toBe(3);
    expect(s.evo.mods.adnEpine).toBe(3);
    expect(s.evo.levels.adn_paroi).toBeUndefined();
    expect(s.legacyLevels).toEqual({ adn_paroi: 2, adn_acide: 1 });
    // coût du rang suivant : on repart du niveau gardé
    expect(evolutionCost(s, 'adn_epine')).toEqual({ adn: 14 });
    // sauvegarde et chargement avec rangs en attente
    const t = deserialize(serialize(s));
    expect(t.legacyLevels).toEqual({ adn_paroi: 2, adn_acide: 1 });
    expect(t.stock.adn).toBe(reste);
    expect(t.evo.mods.adnEpine).toBe(3);
    // stade 2 : la Carapace est réveillée (rang 2), pas encore l'Acide
    t.stock.biomasse = 1e5; t.stock.fer = 1e5;
    expect(evolve(t, 'stade2').ok).toBe(true);
    expect(t.evo.levels.adn_paroi).toBe(2);
    expect(t.evo.mods.adnParoi).toBe(2);
    expect(t.legacyLevels).toEqual({ adn_acide: 1 });
    // un second essaimage avant le réveil emporte encore les rangs pleins
    const u = createGame(4);
    u.evo.stage = 4; u.stock.adn = 200;
    for (let i = 0; i < 4; i++) evolve(u, 'adn_acide');
    swarmNow(u);
    expect(u.legacyLevels).toEqual({ adn_acide: 4 });
    swarmNow(u);
    expect(u.legacyLevels).toEqual({ adn_acide: 4 });
  });

  it('une ancienne sauvegarde sans ADN se charge avec 0 ADN et aucun rang', () => {
    const s = createGame(2);
    const o = JSON.parse(serialize(s));
    delete o.stock.adn;
    delete o.stats.absorbed.adn;
    for (const k of ['adnEpine', 'adnAiguillon', 'adnAcide', 'adnFouet', 'adnParoi']) delete o.evo.mods[k];
    const t = deserialize(JSON.stringify(o));
    expect(t.stock.adn).toBe(0);
    expect(t.evo.mods.adnEpine).toBe(0);
    expect(t.evo.mods.adnParoi).toBe(0);
    expect(rangsAdn(t.evo.mods)).toBe(0);
  });

  it('une vieille relique « Poche d’ichor » devient « Gène fossile »', () => {
    const s = createGame(3);
    const o = JSON.parse(serialize(s));
    o.boons = ['b_ichor'];
    const site = o.sites.find((x: { kind: string }) => x.kind === 'relique');
    site.boon = 'b_ichor';
    const t = deserialize(JSON.stringify(o));
    expect(t.boons).toEqual(['b_adn']);
    expect(t.sites!.find((x) => x.kind === 'relique')!.boon).toBe('b_adn');
  });
});

describe('ADN : foule', () => {
  it('fouleDe : +2 % de foule par rang d’ADN acquis (adaptBudget ne porte plus l’ADN : il ne grossit que les légers, voir waves.ts)', () => {
    const s = createGame(1);
    expect(adaptBudget(s)).toBe(1);
    const f0 = fouleDe(s, 3);
    s.evo.stage = 4; s.stock.adn = 500;
    for (let i = 0; i < 5; i++) evolve(s, 'adn_epine');
    for (let i = 0; i < 3; i++) evolve(s, 'adn_fouet');
    expect(rangsAdn(s.evo.mods)).toBe(8);
    expect(adaptBudget(s)).toBe(1);
    expect(fouleDe(s, 3) / f0).toBeCloseTo(1 + 0.02 * 8, 9);
  });
});
