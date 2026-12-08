// sim-08 : planètes suivantes sur le vrai monde (météo, caractère de la colonie, héritage, essaimage).
import { describe, expect, it } from 'vitest';
import { BIOMES, CARACTERES, CONQUEST, EVOLUTIONS, METEO, METEO_WARN, WAVES, biomeOf } from '../src/content/content';
import { evolutionCost, evolve } from '../src/sim/evolution';
import { swarmOptions, swarmPreview } from '../src/sim/planet';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules, nextSeed, planetTrait, prevSeed, rawTargets, traitOf } from '../src/sim/scale';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import type { GameState, MeteoId, SimEvent } from '../src/sim/types';
import { NodeKind, TPS } from '../src/sim/types';
import { previewWave } from '../src/sim/waves';
import { tickWeather, weatherMult, weatherOn } from '../src/sim/weather';
import { generateChunk } from '../src/sim/world';

/** Une graine dont la planète `planet` a le caractère `id`. */
function seedWith(id: string, planet = 2): number {
  for (let s = 1; s < 5000; s++) if (planetTrait(s, planet)?.id === id) return s;
  throw new Error('aucune graine');
}
/** Essaime tout de suite (conquête simulée). */
function swarmNow(s: GameState): void {
  s.conquered = true; s.stock.ichor = 100;
  const r = applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] });
  expect(r.ok).toBe(true);
}
const rich = (s: GameState): void => {
  for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 1e6;
};

describe('planète 1 : rien ne change', () => {
  it('pas de caractère ni d\'héritage, seul le ciel d\'orage, et le premier assaut garde son délai', () => {
    const s = createGame(5);
    expect(biomeRules(s)).toEqual({ nom: 'Ciel d’orage', meteo: 'orage' });
    expect(traitOf(s)).toBeNull();
    expect(s.legacy).toBeUndefined();
    expect(s.waves.timer).toBe(WAVES.firstDelay);
    for (let i = 0; i < 5000; i++) tick(s);
    // la première pause d'orage est d'au moins 4 minutes : rien n'a encore commencé
    expect(s.weather?.kind).toBe('orage');
    expect(weatherOn(s)).toBe(false);
    expect(createGame(5, { planet: 2 }).waves.timer).toBe(WAVES.firstDelayLater);
  });
  it('les biomes ont chacun leur règle nommée, la prairie seulement son orage', () => {
    expect(Object.keys(BIOMES[0].regles ?? {}).sort()).toEqual(['meteo', 'nom']);
    for (const b of BIOMES) {
      expect(b.regles?.nom).toBeTruthy();
      expect(b.desc + b.regles?.nom).not.toMatch(/[–—]/);
    }
    for (const m of Object.values(METEO)) expect(m.name + m.desc).not.toMatch(/[–—]/);
    for (const c of CARACTERES) expect(c.name + c.desc).not.toMatch(/[–—]/);
  });
});

describe('jungle et cendres sur le vrai monde', () => {
  it('jungle : la forêt repousse trois fois plus vite (10 min simulées)', () => {
    const regrown = (regrow: number): number => {
      const jungle = BIOMES.find((b) => b.id === 'jungle')!;
      const keep = jungle.regles!.regrow;
      jungle.regles!.regrow = regrow;
      try {
        const s = createGame(31, { planet: 5 });
        expect(biomeOf(5).id).toBe('jungle');
        ensureArea(s, 0, 0, 260); // beaucoup de morceaux : peu de tuiles tirées deux fois
        let cut = 0;
        for (const c of s.chunks.values()) {
          for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i] === NodeKind.Arbre) { c.nodeKind[i] = NodeKind.Aucun; c.nodeAmount[i] = 0; cut++; }
        }
        expect(cut).toBeGreaterThan(500);
        // tickWorld seul (pas d'assaut, pas de pousse) : on avance l'horloge
        for (let i = 0; i < 10 * 60 * TPS; i++) { s.tick++; if (s.tick % (4 * TPS) === 0) tickWorldOnly(s); }
        let n = 0;
        for (const c of s.chunks.values()) for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i] === NodeKind.Arbre) n++;
        return n;
      } finally { jungle.regles!.regrow = keep; }
    };
    const a = regrown(1), b = regrown(3);
    expect(a).toBeGreaterThan(50);
    expect(b / a).toBeGreaterThan(2.3);
    expect(b / a).toBeLessThan(3.2);
  });

  it('cendres : les veines d\'ichor portent deux fois plus, rien d\'autre ne change', () => {
    const cendres = BIOMES.find((b) => b.id === 'cendres')!;
    expect(biomeOf(6)).toBe(cendres);
    let veins = 0, base = 0, doubled = 0;
    for (let cx = -6; cx <= 6; cx++) for (let cy = -6; cy <= 6; cy++) {
      const with2 = generateChunk(77, cx, cy, 6);
      const keep = cendres.regles!.ichor;
      cendres.regles!.ichor = 1;
      const with1 = generateChunk(77, cx, cy, 6);
      cendres.regles!.ichor = keep;
      expect(with2.terrain).toEqual(with1.terrain);
      expect(with2.nodeKind).toEqual(with1.nodeKind);
      for (let i = 0; i < with1.nodeKind.length; i++) {
        if (with1.nodeKind[i] === NodeKind.VeineIchor) { veins++; base += with1.nodeAmount[i]; doubled += with2.nodeAmount[i]; }
        else expect(with2.nodeAmount[i]).toBe(with1.nodeAmount[i]);
      }
    }
    expect(veins).toBeGreaterThan(5);
    expect(doubled / base).toBeGreaterThan(1.95);
    expect(doubled / base).toBeLessThan(2.05); // (arrondis inférieurs)
  });
});

// (repousse seule, sans repeuplement ni autre tirage : la fonction n'est pas exportée, on passe par tickWorld)
import { ensureArea, tickWorld } from '../src/sim/world';
function tickWorldOnly(s: GameState): void { tickWorld(s); }

describe('météo', () => {
  for (const [planet, kind] of [[1, 'orage'], [2, 'crue'], [3, 'poussiere'], [6, 'cendres']] as [number, MeteoId][]) {
    it(`${kind} : annonce 20 s avant, durée exacte, pause dans les bornes, sur 50 épisodes`, () => {
      const s = createGame(11, { planet });
      const def = METEO[kind];
      const seen: { t: number; e: SimEvent }[] = [];
      let on = 0;
      while (seen.filter((x) => x.e.type === 'meteo' && x.e.phase === 'fin').length < 50) {
        s.tick++;
        s.events.length = 0;
        tickWeather(s);
        for (const e of s.events) seen.push({ t: s.tick, e });
        if (weatherOn(s)) {
          on++;
          expect(weatherMult(s, Object.keys(def.effets)[0] as never)).toBe(Object.values(def.effets)[0]);
        } else expect(weatherMult(s, Object.keys(def.effets)[0] as never)).toBe(1);
      }
      const at = (p: string): number[] => seen.filter((x) => x.e.type === 'meteo' && x.e.phase === p).map((x) => x.t);
      const ann = at('annonce'), deb = at('debut'), fin = at('fin');
      expect(deb.length).toBeGreaterThanOrEqual(50);
      for (let i = 0; i < 50; i++) {
        expect(deb[i] - ann[i]).toBe(METEO_WARN);
        expect(fin[i] - deb[i]).toBe(def.duree);
        if (i > 0) {
          expect(deb[i] - fin[i - 1]).toBeGreaterThanOrEqual(def.pause[0]);
          expect(deb[i] - fin[i - 1]).toBeLessThanOrEqual(def.pause[1]);
        }
      }
      expect(on).toBe(50 * def.duree);
      expect(seen.every((x) => x.e.type !== 'meteo' || x.e.kind === kind)).toBe(true);
    });
  }

  it('l\'épisode en cours survit à la sauvegarde', () => {
    const s = createGame(12, { planet: 3 });
    while (!weatherOn(s)) { s.tick++; tickWeather(s); }
    for (let i = 0; i < 100; i++) { s.tick++; tickWeather(s); }
    const t = deserialize(serialize(s));
    expect(t.weather).toEqual(s.weather);
    expect(weatherOn(t)).toBe(true);
    expect(weatherMult(t, 'fly')).toBe(0);
  });
});

describe('caractère de la colonie', () => {
  it('pur, nul en planète 1, jamais deux fois de suite le même le long d\'une chaîne d\'essaimages', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(planetTrait(seed, 1)).toBeNull();
      let s = seed, prev: string | undefined;
      for (let p = 1; p <= 20; p++) {
        const t = planetTrait(s, p);
        expect(planetTrait(s, p)).toBe(t);
        if (p > 1) { expect(t).not.toBeNull(); expect(t!.id).not.toBe(prev); }
        prev = t?.id;
        expect(prevSeed(nextSeed(s, p), p)).toBe(s);
        s = nextSeed(s, p);
      }
    }
    // les cinq caractères sortent
    const ids = new Set<string>();
    for (let s = 1; s < 200; s++) ids.add(planetTrait(s, 2)!.id);
    expect(ids.size).toBe(CARACTERES.length);
  });

  it('colonie fortifiée : un bastion de plus, 20 % plus solides', () => {
    const f = seedWith('forteresse'), o = seedWith('aviation');
    const n = (seed: number): number => rawTargets(seed, 2).filter((t) => t.kind === 'bastion').length;
    expect(n(f)).toBe(Math.min(CONQUEST.bastionsMax, n(o) + 1));
    const hpOf = (seed: number): number => {
      const s = createGame(seed, { planet: 2 });
      return Math.max(...[...s.outposts.values()].filter((p) => p.kind === 'bastion').map((p) => p.maxHp));
    };
    expect(hpOf(f) / hpOf(o)).toBeCloseTo(1.2, 6);
  });

  it('base aérienne : des drones dès le troisième assaut et bien plus nombreux sur 100 assauts', () => {
    const drones = (seed: number, n: number): number => {
      const s = createGame(seed, { planet: 2 });
      s.waves.number = n;
      let total = 0;
      for (let i = 0; i < 100; i++) { s.rng = (i * 7919 + 1) | 0; total += previewWave(s).drone; }
      return total;
    };
    const a = seedWith('aviation'), o = seedWith('prospecteurs');
    expect(drones(a, 3)).toBeGreaterThan(0);
    expect(drones(o, 3)).toBe(0);
    expect(drones(a, 9)).toBeGreaterThan(1.5 * drones(o, 9));
  });

  it('francs-tireurs : répits 25 % plus courts', () => {
    const calmAfter = (seed: number): number => {
      const s = createGame(seed, { planet: 2 });
      s.waves.timer = 1;
      let n = 0;
      while (s.waves.phase === 'calme' && n++ < 100) tick(s);
      n = 0;
      while (s.waves.phase === 'assaut' && n++ < 20000) {
        tick(s);
        s.waves.queue.length = 0;
        for (const h of s.humans.values()) h.hp = 0;
      }
      return s.waves.timer;
    };
    expect(calmAfter(seedWith('guerilla')) / calmAfter(seedWith('aviation'))).toBeCloseTo(0.75, 2);
  });

  it('swarmPreview annonce la planète suivante sans rien modifier', () => {
    const s = createGame(8);
    const before = serialize(s);
    const p = swarmPreview(s);
    expect(serialize(s)).toBe(before);
    expect(p.planet).toBe(2);
    expect(p.biome.id).toBe('marais');
    swarmNow(s);
    expect(traitOf(s)?.id).toBe(p.trait?.id);
    expect([...s.outposts.values()].filter((o) => o.kind === 'bastion').length).toBe(p.bastions);
  });
});

describe('héritage', () => {
  it('les évolutions de stade 1 sont actives au tic 1 sans rien payer, et se signalent', () => {
    const s = createGame(3);
    rich(s);
    expect(evolve(s, 'pousse_rapide').ok).toBe(true);
    expect(evolve(s, 'sucs_gastriques').ok).toBe(true);
    swarmNow(s);
    expect(s.planet).toBe(2);
    expect(s.evo.done).toEqual(expect.arrayContaining(['pousse_rapide', 'sucs_gastriques']));
    expect(s.evo.mods.growthSpeed).toBeCloseTo(1.5, 9);
    expect(s.legacy).toBeUndefined();
    const ev = s.events.filter((e) => e.type === 'heritage').map((e) => (e as { id: string }).id);
    expect(ev).toEqual(['pousse_rapide', 'sucs_gastriques']);
    expect(s.events.filter((e) => e.type === 'evolution').length).toBe(2);
    // rien n'a été payé : le stock de départ est intact
    // (l'ADN non dépensé, lui, voyage : ici 1 000 000, donné par rich)
    expect(s.stock.adn).toBe(1e6);
    expect({ ...s.stock, adn: 0 }).toEqual(createGame(s.seed, { planet: 2 }).stock);
  });

  it('une évolution de stade 2 attend le stade 2, les voies ne sont pas héritées, les répétables repartent à moitié au Cortex', () => {
    const s = createGame(4);
    rich(s);
    s.evo.stage = 4;
    const st2 = EVOLUTIONS.find((e) => e.stage === 2 && !e.repeatable && !e.toStage && !e.voie && !e.requires && !e.flag)!;
    expect(evolve(s, st2.id).ok).toBe(true);
    expect(evolve(s, 'voie_mycose').ok).toBe(true);
    for (let i = 0; i < 5; i++) expect(evolve(s, 'm_degats').ok).toBe(true);
    swarmNow(s);
    expect(s.evo.stage).toBe(1);
    expect(s.legacy).toEqual([st2.id]);
    expect(s.legacyLevels).toEqual({ m_degats: 2 });
    expect(s.evo.done).not.toContain('voie_mycose');
    expect(s.evo.mods.tapisRadius).toBe(0);
    // sauvegarde avec héritage en attente
    const t = deserialize(serialize(s));
    expect(t.legacy).toEqual([st2.id]);
    rich(t);
    // stade 2 à moitié prix
    const full = EVOLUTIONS.find((e) => e.id === 'stade2')!.cost;
    expect(evolutionCost(t, 'stade2')).toEqual(Object.fromEntries(Object.entries(full).map(([k, v]) => [k, Math.ceil((v as number) / 2)])));
    expect(evolutionCost(createGame(4), 'stade2')).toEqual(full);
    t.events.length = 0;
    expect(evolve(t, 'stade2').ok).toBe(true);
    expect(t.evo.done).toContain(st2.id);
    expect(t.legacy).toBeUndefined();
    expect(t.events.some((e) => e.type === 'heritage' && e.id === st2.id)).toBe(true);
    expect(t.legacyLevels).toEqual({ m_degats: 2 });
    const dmg = t.evo.mods.organDamage;
    expect(evolve(t, 'stade3').ok).toBe(true);
    expect(evolve(t, 'stade4').ok).toBe(true);
    expect(t.evo.levels.m_degats).toBe(2);
    expect(t.legacyLevels).toBeUndefined();
    expect(t.evo.mods.organDamage).toBeGreaterThan(dmg);
  });

  it('aucun champ de l\'ancienne planète ne survit à l\'essaimage', () => {
    const s = createGame(9, { planet: 3 });
    for (let i = 0; i < 2000; i++) tick(s);
    s.weather = { kind: 'poussiere', until: s.tick + 500, next: s.tick + 9000 };
    s.alarm = { x: 3, y: 4, tick: s.tick };
    s.young = new Map([[1, { tick: 1 } as never]]);
    s.brain.overdrive = { until: s.tick + 10, ready: s.tick + 100 };
    s.waves.incident = { kind: 'commando', at: 1, x: 0, y: 0 };
    s.legacyLevels = { m_flux: 1 };
    swarmNow(s);
    const fresh = createGame(s.seed, { planet: 4, genes: s.genes, legacyLevels: { m_flux: 1 } });
    expect(Object.keys(s).sort()).toEqual(Object.keys(JSON.parse(serialize(fresh))).sort().filter((k) => k in s));
    expect(s.weather).toBeUndefined();
    expect(s.alarm).toBeUndefined();
    expect(s.young).toBeUndefined();
    expect(s.brain.overdrive).toBeUndefined();
    expect(s.waves.incident).toBeUndefined();
    expect(s.legacyLevels).toEqual({ m_flux: 1 });
  });

  it('déterminisme : deux essaimages identiques donnent le même état', () => {
    const play = (): string => {
      const s = createGame(21);
      rich(s);
      evolve(s, 'pousse_rapide');
      for (let i = 0; i < 300; i++) tick(s);
      swarmNow(s);
      for (let i = 0; i < 3000; i++) tick(s);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});
