// Planètes, difficulté, gènes, biomes, essaimage : sur le vrai monde.
import { describe, expect, it } from 'vitest';
import { BASE_MODS, BIOMES, BRAIN, DIFFICULTIES, GENES, HUMANS, SWARM, WAVES, biomeOf } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { canSwarm, dominationProgress, planetScale, swarm, swarmOptions } from '../src/sim/planet';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { maxRoots } from '../src/sim/tentacles';
import type { GameState, ItemId } from '../src/sim/types';
import { Terrain } from '../src/sim/types';
import { previewWave } from '../src/sim/waves';
import { generateChunk } from '../src/sim/world';

/** Remplit les conditions d'essaimage à la main. */
function dominate(s: GameState): void {
  s.evo.stage = SWARM.stage;
  s.waves.number = SWARM.waves + 1;
  s.stats.outpostsDestroyed = SWARM.outposts;
  for (const k in SWARM.cost) s.stock[k as ItemId] = (SWARM.cost[k as ItemId] as number) + 5;
}
const count = (c: { terrain: Uint8Array }, t: Terrain): number => c.terrain.reduce((n, v) => n + (v === t ? 1 : 0), 0);

describe('contenu', () => {
  it('au moins 10 gènes distincts, 5 biomes avec palette, 3 difficultés', () => {
    expect(GENES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(GENES.map((g) => g.id)).size).toBe(GENES.length);
    for (const g of GENES) {
      expect((g.name + g.desc).length).toBeGreaterThan(10);
      expect(g.name + g.desc).not.toMatch(/[–—]/);
      expect(g.mods !== undefined || g.startBiomass !== undefined).toBe(true);
      for (const k in g.mods ?? {}) expect(BASE_MODS).toHaveProperty(k);
    }
    expect(BIOMES.length).toBeGreaterThanOrEqual(5);
    for (const b of BIOMES) {
      for (const c of [b.palette.sol, b.palette.sol2, b.palette.roche, b.palette.eau, b.palette.arbre]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(b.name + b.desc).not.toMatch(/[–—]/);
    }
    expect(biomeOf(1)).toBe(BIOMES[0]);
    expect(biomeOf(2)).toBe(BIOMES[1]);
    expect(biomeOf(BIOMES.length + 1)).toBe(BIOMES[0]);
    expect(Object.keys(DIFFICULTIES)).toEqual(['paisible', 'normal', 'brutal']);
    expect(DIFFICULTIES.normal).toMatchObject({ enemy: 1, budget: 1, calm: 1 });
  });
});

describe('biomes et génération', () => {
  it('la planète 1 garde la génération actuelle, et generateChunk reste pur', () => {
    for (const [cx, cy] of [[0, 0], [2, -3], [-4, 1]]) {
      expect(generateChunk(77, cx, cy, 1)).toEqual(generateChunk(77, cx, cy));
    }
    const a = generateChunk(77, 3, 2, 2);
    generateChunk(77, 3, 2, 5); generateChunk(12, 0, 0);
    expect(generateChunk(77, 3, 2, 2)).toEqual(a);
    expect(generateChunk(77, 3, 2)).not.toEqual(a);
  });
  it('les biomes changent vraiment le monde : eau du marais, roche du massif, forêt de la jungle, steppe nue', () => {
    const sum = (planet: number) => {
      let water = 0, rock = 0, trees = 0, ore = 0;
      for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
        const c = generateChunk(5, cx, cy, planet);
        water += count(c, Terrain.Eau); rock += count(c, Terrain.Roche);
        for (let i = 0; i < c.nodeKind.length; i++) { if (c.nodeKind[i] === 1) trees++; else if (c.nodeKind[i] === 2) ore += c.nodeAmount[i]; }
      }
      return { water, rock, trees, ore };
    };
    const id = (name: string) => BIOMES.findIndex((b) => b.id === name) + 1;
    const prairie = sum(1);
    expect(sum(id('marais')).water).toBeGreaterThan(prairie.water * 1.5);
    expect(sum(id('massif')).rock).toBeGreaterThan(prairie.rock * 1.5);
    expect(sum(id('jungle')).trees).toBeGreaterThan(prairie.trees * 1.5);
    expect(sum(id('steppe')).trees).toBeLessThan(prairie.trees * 0.6);
    // même biome une boucle plus loin : même terrain, sol plus riche
    const again = sum(BIOMES.length + 1);
    expect(again.water).toBe(prairie.water);
    expect(again.ore).toBeGreaterThan(prairie.ore * 1.5);
  });
});

describe('difficulté et échelle', () => {
  it('planetScale : difficulté x planète, chaque planète est nettement plus dure et plus riche', () => {
    const s = createGame(1);
    expect(planetScale(s)).toEqual({ enemy: 1, budget: 1, richness: 1 });
    const p2 = createGame(1, { planet: 2 });
    expect(planetScale(p2).enemy).toBeGreaterThanOrEqual(1.2);
    expect(planetScale(p2).budget).toBeGreaterThanOrEqual(1.3);
    expect(planetScale(p2).richness).toBeGreaterThan(1.1);
    const p3 = createGame(1, { planet: 3 });
    expect(planetScale(p3).enemy).toBeGreaterThan(planetScale(p2).enemy);
    const brutal = createGame(1, { difficulty: 'brutal' });
    const calme = createGame(1, { difficulty: 'paisible' });
    expect(planetScale(brutal).enemy).toBe(DIFFICULTIES.brutal.enemy);
    expect(planetScale(calme).budget).toBe(DIFFICULTIES.paisible.budget);
  });
  it('agit réellement : vie des humains, taille des assauts, durée du répit', () => {
    const normal = createGame(3), brutal = createGame(3, { difficulty: 'brutal' }), calme = createGame(3, { difficulty: 'paisible' }), p3 = createGame(3, { planet: 3 });
    expect(spawnHuman(normal, 'marcheur', 50, 0).hp).toBe(HUMANS.marcheur.hp);
    expect(spawnHuman(brutal, 'marcheur', 50, 0).hp).toBe(Math.round(HUMANS.marcheur.hp * 1.35));
    expect(spawnHuman(calme, 'marcheur', 50, 0).hp).toBeLessThan(HUMANS.marcheur.hp);
    expect(spawnHuman(p3, 'marcheur', 50, 0).hp).toBeGreaterThan(HUMANS.marcheur.hp * 1.4);
    expect(normal.waves.timer).toBe(WAVES.firstDelay);
    expect(brutal.waves.timer).toBeLessThan(WAVES.firstDelay);
    expect(calme.waves.timer).toBeGreaterThan(WAVES.firstDelay);
    const size = (s: GameState): number => { s.waves.number = 9; return Object.values(previewWave(s)).reduce((a, b) => a + b, 0); };
    expect(size(brutal)).toBeGreaterThan(size(normal));
    expect(size(normal)).toBeGreaterThan(size(calme));
    expect(size(p3)).toBeGreaterThan(size(normal));
    // un humain plus fort frappe plus fort
    const hit = (s: GameState): number => {
      const h = spawnHuman(s, 'soldat', 3, 0.5);
      h.retarget = 1;
      const hp = s.brain.hp;
      for (let i = 0; i < 40; i++) tick(s);
      return hp - s.brain.hp;
    };
    expect(hit(createGame(8, { difficulty: 'brutal' }))).toBeGreaterThan(hit(createGame(8)));
  });
});

describe('gènes', () => {
  it('createGame applique les gènes : mods, biomasse de départ, vie du cerveau, racines', () => {
    const base = createGame(4);
    const s = createGame(4, { genes: ['g_absorption', 'g_reserves', 'g_cerveau', 'g_racine', 'g_metabolisme'] });
    expect(s.genes).toEqual(['g_absorption', 'g_reserves', 'g_cerveau', 'g_racine', 'g_metabolisme']);
    expect(s.evo.mods.absorbRate).toBeCloseTo(1.25);
    expect(s.evo.mods.upkeep).toBeCloseTo(0.8);
    expect(s.stock.biomasse).toBe(base.stock.biomasse + 200);
    expect(s.brain.maxHp).toBeCloseTo(BRAIN.sizes[1].hp * 1.3);
    expect(s.brain.hp).toBe(s.brain.maxHp);
    expect(maxRoots(s)).toBe(maxRoots(base) + 2);
    expect(base.evo.mods).toEqual(BASE_MODS);
  });
  it('le fouet barbelé frappe plus fort', () => {
    const lash = (genes: string[]): number => {
      const s = createGame(8, { genes });
      const h = spawnHuman(s, 'marcheur', 5.5, 0.5);
      h.cooldown = 1e9; h.retarget = 1e9;
      const hp = h.hp;
      for (let i = 0; i < 30; i++) tick(s);
      return hp - h.hp;
    };
    expect(lash(['g_fouet'])).toBeCloseTo(lash([]) * 1.6, 5);
  });
});

describe('essaimage', () => {
  it('conditions : dominationProgress et canSwarm', () => {
    const s = createGame(11);
    const p = dominationProgress(s);
    expect(p.length).toBeGreaterThanOrEqual(4);
    for (const c of p) expect(typeof c.label === 'string' && c.want > 0).toBe(true);
    expect(canSwarm(s).ok).toBe(false);
    expect(swarm(s, swarmOptions(s)[0]).ok).toBe(false);
    dominate(s);
    for (const c of dominationProgress(s)) expect(c.have).toBeGreaterThanOrEqual(c.want);
    expect(canSwarm(s).ok).toBe(true);
    s.stock.ichor = 0;
    expect(canSwarm(s).ok).toBe(false);
  });
  it('propose 3 gènes déterministes, jamais déjà acquis', () => {
    const s = createGame(11, { genes: ['g_venin', 'g_flux'] });
    const o = swarmOptions(s);
    expect(o.length).toBe(3);
    expect(new Set(o).size).toBe(3);
    expect(swarmOptions(s)).toEqual(o);
    expect(swarmOptions(createGame(11, { genes: ['g_venin', 'g_flux'] }))).toEqual(o);
    for (const g of o) expect(['g_venin', 'g_flux']).not.toContain(g);
    const all = createGame(11, { genes: GENES.map((g) => g.id) });
    expect(swarmOptions(all)).toEqual([]);
  });
  it('réinitialise l\'état en place pour la planète suivante, avec le gène et la carrière', () => {
    const s = createGame(11);
    const ref = s;
    for (let i = 0; i < 50; i++) tick(s);
    dominate(s);
    s.stats.humansKilled = 42;
    const options = swarmOptions(s);
    expect(applyCommand(s, { type: 'essaimer', gene: 'pas_un_gene' }).ok).toBe(false);
    expect(s.planet).toBe(1);
    const stockBefore = s.stock.ichor;
    expect(applyCommand(s, { type: 'essaimer', gene: options[1] }).ok).toBe(true);
    expect(s).toBe(ref);
    expect(s.planet).toBe(2);
    expect(s.genes).toEqual([options[1]]);
    expect(s.seed).not.toBe(11);
    expect(s.evo.stage).toBe(1);
    expect(s.evo.done).toEqual([]);
    expect(s.brain.r).toBe(1);
    expect(s.waves).toMatchObject({ number: 1, phase: 'calme' });
    expect(s.tick).toBe(0);
    expect(s.segments.size).toBe(0);
    expect(s.stock.ichor).toBe(0);
    expect(stockBefore).toBeGreaterThan(0);
    expect(s.career).toMatchObject({ planets: 1, waves: SWARM.waves, humansKilled: 42, ticks: 50 });
    expect(s.stats.humansKilled).toBe(0);
    expect(s.events).toContainEqual({ type: 'essaimage', planet: 2 });
    expect(s.difficulty).toBe('normal');
    // le monde neuf est celui du biome suivant, et la partie continue
    expect(s.chunks.get('0,0')).toEqual(generateChunk(s.seed, 0, 0, 2));
    for (let i = 0; i < 300; i++) tick(s);
    expect(s.gameOver).toBe(false);
    expect(canSwarm(s).ok).toBe(false);
    // sauvegarde aller-retour sur la planète 2
    const t = deserialize(serialize(s));
    expect(t.planet).toBe(2);
    expect(t.genes).toEqual(s.genes);
    expect(t.career).toEqual(s.career);
    expect(t.chunks.get('0,0')).toEqual(s.chunks.get('0,0'));
    expect(t.evo.mods).toEqual(s.evo.mods);
  });
  it('une ancienne sauvegarde reçoit planète 1, difficulté normale, aucun gène', () => {
    const raw = JSON.parse(serialize(createGame(5)));
    for (const k of ['planet', 'difficulty', 'genes', 'career', 'scars']) delete raw[k];
    for (const k of ['brainHp', 'lash', 'roots']) delete raw.evo.mods[k];
    const t = deserialize(JSON.stringify(raw));
    expect(t).toMatchObject({ planet: 1, difficulty: 'normal', genes: [], scars: [] });
    expect(t.career.planets).toBe(0);
    expect(t.evo.mods).toEqual(BASE_MODS);
    for (let i = 0; i < 60; i++) tick(t);
    expect(planetScale(t).enemy).toBe(1);
  });
});
