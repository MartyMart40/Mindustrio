// Planètes, difficulté, gènes, biomes, essaimage : sur le vrai monde.
import { planetTrait } from '../src/sim/scale';
import { describe, expect, it } from 'vitest';
import { BASE_MODS, BIOMES, BIOMES_BOUCLE, BRAIN, CONQUEST, DIFFICULTIES, GENES, HUMANS, PLANET_BUDGET_AJUST, PLANET_STEP, SWARM, WAVES, biomeOf } from '../src/content/content';
import { spawnCreature } from '../src/sim/combat';
import { nodeAt, terrainAt } from '../src/sim/world';
import type { Outpost } from '../src/sim/types';
import { spawnHuman } from '../src/sim/combat';
import { canSwarm, conquestStatus, dominationProgress, planetScale, planetTargets, swarm, swarmOptions } from '../src/sim/planet';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { maxRoots } from '../src/sim/tentacles';
import type { GameState, ItemId } from '../src/sim/types';
import { Terrain } from '../src/sim/types';
import { previewWave } from '../src/sim/waves';
import { generateChunk } from '../src/sim/world';

/** Remplit les conditions d'essaimage à la main. */
function dominate(s: GameState): void {
  s.conquered = true;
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
      expect(g.mods !== undefined || g.startBiomass !== undefined || g.flag !== undefined).toBe(true);
      for (const k in g.mods ?? {}) expect(BASE_MODS).toHaveProperty(k);
    }
    expect(BIOMES.length).toBeGreaterThanOrEqual(5);
    for (const b of BIOMES) {
      for (const c of [b.palette.sol, b.palette.sol2, b.palette.roche, b.palette.eau, b.palette.arbre]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(b.name + b.desc).not.toMatch(/[–—]/);
    }
    expect(biomeOf(1)).toBe(BIOMES[0]);
    expect(biomeOf(2)).toBe(BIOMES[1]);
    expect(biomeOf(BIOMES_BOUCLE + 1 + 12)).toBe(BIOMES[0]); // planète 19 : la prairie revient (la 13 est le marais toxique)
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
    const again = sum(19);
    expect(Math.abs(again.water - prairie.water)).toBeLessThan(prairie.water * 0.02); // (les sites de conquête dégagent un peu plus de sol)
    expect(again.ore).toBeGreaterThan(prairie.ore * 1.5);
  });
});

describe('difficulté et échelle', () => {
  it('planetScale : difficulté x planète, chaque planète est nettement plus dure et plus riche', () => {
    const s = createGame(1);
    expect(planetScale(s)).toEqual({ enemy: 1, hp: 1, budget: PLANET_BUDGET_AJUST[1], richness: 1 }); // (étape 3 : hp, la vie des humains, est séparée des dégâts)
    const p2 = createGame(1, { planet: 2 });
    expect(planetScale(p2).enemy).toBeGreaterThanOrEqual(1.1);
    expect(planetScale(p2).budget).toBeGreaterThanOrEqual(1.15);
    expect(planetScale(p2).richness).toBeGreaterThan(1.1);
    const p3 = createGame(1, { planet: 3 });
    expect(planetScale(p3).enemy).toBeGreaterThan(planetScale(p2).enemy);
    // étape 3 : la vie des humains monte doucement et plafonne (le nombre grossit, pas la robustesse)
    expect(planetScale(p2).hp).toBeCloseTo(1 + PLANET_STEP.hp, 10);
    expect(planetScale(p3).hp).toBeGreaterThan(planetScale(p2).hp);
    expect(planetScale(createGame(1, { planet: 12 })).hp).toBeCloseTo(PLANET_STEP.hpCap, 10);
    expect(planetScale(createGame(1, { planet: 30 })).hp).toBeCloseTo(PLANET_STEP.hpCap, 10);
    const brutal = createGame(1, { difficulty: 'brutal' });
    const calme = createGame(1, { difficulty: 'paisible' });
    expect(planetScale(brutal).enemy).toBe(DIFFICULTIES.brutal.enemy);
    expect(planetScale(calme).budget).toBeCloseTo(DIFFICULTIES.paisible.budget * PLANET_BUDGET_AJUST[1], 10);
  });
  it('le budget des assauts croît à chaque planète (1, 3, 4, 6, 7 et 8 corrigées d’après les mesures du bot), les planètes 2 et 5 gardent l’échelle linéaire', () => {
    const budget = (n: number): number => planetScale(createGame(1, { planet: n })).budget;
    for (let n = 1; n < 8; n++) expect(budget(n + 1)).toBeGreaterThan(budget(n));
    for (const n of [2, 5]) expect(budget(n)).toBe(1 + PLANET_STEP.budget * (n - 1));
    for (const n of [1, 3, 7, 8]) expect(budget(n)).toBeCloseTo((1 + PLANET_STEP.budget * (n - 1)) * PLANET_BUDGET_AJUST[n], 10);
    expect(budget(4)).toBeCloseTo((1 + PLANET_STEP.budget * 3) * 1.06, 10);
    expect(budget(6)).toBeCloseTo((1 + PLANET_STEP.budget * 5) * 0.96, 10);
  });
  it('agit réellement : vie des humains, taille des assauts, durée du répit', () => {
    const normal = createGame(3), brutal = createGame(3, { difficulty: 'brutal' }), calme = createGame(3, { difficulty: 'paisible' }), p3 = createGame(3, { planet: 3 });
    expect(spawnHuman(normal, 'marcheur', 50, 0).hp).toBe(HUMANS.marcheur.hp);
    expect(spawnHuman(brutal, 'marcheur', 50, 0).hp).toBe(Math.round(HUMANS.marcheur.hp * 1.35));
    expect(spawnHuman(calme, 'marcheur', 50, 0).hp).toBeLessThan(HUMANS.marcheur.hp);
    expect(spawnHuman(p3, 'marcheur', 50, 0).hp).toBeGreaterThan(HUMANS.marcheur.hp * 1.05); // étape 3 : +5 % de vie par planète (avant +15 %), donc 1,10 à la planète 3 et non plus 1,30
    expect(normal.waves.timer).toBe(WAVES.firstDelay);
    expect(brutal.waves.timer).toBeLessThan(WAVES.firstDelay);
    expect(calme.waves.timer).toBeGreaterThan(WAVES.firstDelay);
    const size = (s: GameState): number => { s.waves.number = 7; return (({ etaSeconds: _e, doctrine: _d, sources: _s, ...units }) => Object.values(units).reduce((a, b) => a + b, 0))(previewWave(s)); };
    expect(size(brutal)).toBeGreaterThan(size(normal));
    expect(size(normal)).toBeGreaterThan(size(calme));
    expect(size(p3)).toBeGreaterThanOrEqual(size(normal)); // échelle adoucie : un type lourd peut remplacer plusieurs légers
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
  it('conditions : la forteresse détruite, plus le coût', () => {
    const s = createGame(11);
    const p = dominationProgress(s);
    expect(p[0]).toMatchObject({ label: 'Bastions détruits', have: 0, want: 3 });
    expect(p[1]).toMatchObject({ have: 0, want: 1 });
    expect(p.length).toBe(2 + Object.keys(SWARM.cost).length);
    expect(canSwarm(s).ok).toBe(false);
    expect(swarm(s, swarmOptions(s)[0]).ok).toBe(false);
    for (const k in SWARM.cost) s.stock[k as ItemId] = SWARM.cost[k as ItemId] as number;
    expect(canSwarm(s).ok).toBe(false); // le coût ne suffit pas : il faut la forteresse
    dominate(s);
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
    expect(s.career).toMatchObject({ planets: 1, waves: 0, humansKilled: 42, ticks: 50 });
    expect(s.conquered).toBe(false);
    expect(s.reprisal).toBe(0);
    expect(conquestStatus(s)).toMatchObject({ bastions: 0, bastionsTotal: 4, fortressOpen: false, conquered: false });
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
    for (const k of ['planet', 'difficulty', 'genes', 'career', 'scars', 'reprisal', 'conquered']) delete raw[k];
    raw.outposts.v = raw.outposts.v.filter((e: [number, { kind?: string }]) => e[1].kind === undefined);
    for (const k of ['brainHp', 'lash', 'roots']) delete raw.evo.mods[k];
    const t = deserialize(JSON.stringify(raw));
    expect(t).toMatchObject({ planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false });
    expect([...t.outposts.values()].filter((o) => o.kind === 'bastion').length).toBe(3);
    expect([...t.outposts.values()].filter((o) => o.kind === 'forteresse' && o.shielded).length).toBe(1);
    expect(t.career.planets).toBe(0);
    expect(t.evo.mods).toEqual(BASE_MODS);
    for (let i = 0; i < 60; i++) tick(t);
    expect(planetScale(t).enemy).toBe(1);
  });
});

describe('conquête : bastions et forteresse', () => {
  const posts = (s: GameState, kind: string): Outpost[] => [...s.outposts.values()].filter((o) => o.kind === kind);
  const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) tick(s); };
  /** Abat un bastion et laisse passer un tic. */
  function raze(s: GameState, p: Outpost): void { p.hp = 0; run(s, 1); }

  it('positions déterministes, connues sans charger le monde, bien réparties et de plus en plus loin', () => {
    for (const [seed, planet] of [[1, 1], [42, 1], [7, 2], [7, 6], [99, 12]]) {
      const t = planetTargets(seed, planet);
      expect(planetTargets(seed, planet)).toEqual(t);
      // (sim-08 : la colonie fortifiée ajoute un bastion)
      const n = Math.min(CONQUEST.bastionsMax, CONQUEST.bastionsBase + (planet - 1) + (planetTrait(seed, planet)?.bastions ?? 0));
      expect(t.length).toBe(n + 1);
      expect(t.filter((x) => x.kind === 'bastion').length).toBe(n);
      expect(t[n].kind).toBe('forteresse');
      const dist = t.map((x) => Math.hypot(x.x, x.y));
      expect(dist[0]).toBeGreaterThanOrEqual(70);
      expect(dist[0]).toBeLessThanOrEqual(95);
      for (let i = 1; i < n; i++) expect(dist[i]).toBeGreaterThan(dist[i - 1]);
      expect(dist[n]).toBeGreaterThan(dist[n - 1]);
      expect(dist[n]).toBeGreaterThanOrEqual(CONQUEST.fortressDist);
      // directions différentes : jamais deux sites dans le même secteur étroit
      const angles = t.map((x) => Math.atan2(x.y, x.x));
      for (let i = 0; i < angles.length; i++) for (let j = i + 1; j < angles.length; j++) {
        let d = Math.abs(angles[i] - angles[j]);
        if (d > Math.PI) d = 2 * Math.PI - d;
        expect(d).toBeGreaterThan(((2 * Math.PI) / (n + 1)) * 0.5);
      }
      t.forEach((x, i) => expect(x.index).toBe(i));
    }
    expect(planetTargets(1, 1)).not.toEqual(planetTargets(2, 1));
    expect(planetTargets(1, 1)).not.toEqual(planetTargets(1, 2).slice(0, 4));
  });

  it('ils existent dans l\'état dès le début, sur du Sol dégagé', () => {
    const s = createGame(21);
    const targets = planetTargets(21, 1);
    expect(posts(s, 'bastion').map((p) => [p.x, p.y])).toEqual(targets.slice(0, 3).map((t) => [t.x, t.y]));
    const f = posts(s, 'forteresse')[0];
    expect(f).toMatchObject({ x: targets[3].x, y: targets[3].y, shielded: true });
    expect(f.maxHp).toBe(CONQUEST.fortress.hp);
    expect(posts(s, 'bastion')[0].maxHp).toBe(CONQUEST.bastion.hp);
    expect(s.chunks.has(`${f.x >> 5},${f.y >> 5}`)).toBe(false); // son morceau n'est pas chargé
    for (const t of targets) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        if (dx * dx + dy * dy > CONQUEST.clear * CONQUEST.clear) continue;
        expect(terrainAt(s, t.x + dx, t.y + dy)).toBe(Terrain.Sol);
        expect(nodeAt(s, t.x + dx, t.y + dy)).toBe(null);
      }
    }
    expect(conquestStatus(s)).toEqual({ bastions: 0, bastionsTotal: 3, fortressOpen: false, conquered: false, reprisal: 0 });
  });

  it('la forteresse est invulnérable tant qu\'un bastion vit', () => {
    const s = createGame(21);
    const f = posts(s, 'forteresse')[0];
    f.hp = 0;
    run(s, 2);
    expect(s.outposts.has(f.id)).toBe(true);
    expect(f.hp).toBe(f.maxHp);
    expect(s.conquered).toBe(false);
    // les créatures ne s'y attaquent pas
    const c = spawnCreature(s, 'broyeur', f.x + 1.5, f.y + 0.5);
    c.hp = 1e9;
    run(s, 60);
    expect(f.hp).toBe(f.maxHp);
    expect(canSwarm(s).ok).toBe(false);
  });

  it('représailles : chaque bastion détruit renforce les autres, les assauts, et envoie une colonne', () => {
    const s = createGame(21);
    s.waves.number = 9;
    const [b1, b2, b3] = posts(s, 'bastion');
    const f = posts(s, 'forteresse')[0];
    // (poids de l'assaut en budget : le nombre d'unités seul dépend du tirage des types)
    const size = (): number => (({ etaSeconds: _e, doctrine: _d, sources: _s, ...units }) => (Object.keys(units) as (keyof typeof HUMANS)[]).reduce((a, t) => a + units[t] * HUMANS[t].cost, 0))(previewWave(s));
    const before = size();
    b2.hp = 1000;
    const fHp = f.maxHp;
    const k1 = 1 + CONQUEST.reprisal.hp, k2 = 1 + 2 * CONQUEST.reprisal.hp;
    raze(s, b1);
    expect(s.reprisal).toBe(1);
    expect(s.events).toContainEqual({ type: 'bastionDetruit', x: b1.x, y: b1.y, restants: 2 });
    expect(b3.maxHp).toBe(Math.round(CONQUEST.bastion.hp * k1));
    expect(b3.hp).toBe(b3.maxHp);
    expect(b2.hp).toBe(Math.round(1000 * k1)); // la vie courante monte aussi
    expect(f.maxHp).toBe(Math.round(fHp * k1));
    expect(f.shielded).toBe(true);
    expect(size()).toBeGreaterThan(before);
    // la colonne de représailles est sortie d'un bastion encore debout
    expect(s.humans.size).toBe(CONQUEST.column.base);
    const h = [...s.humans.values()][0];
    expect(Math.min(Math.hypot(h.x - b2.x, h.y - b2.y), Math.hypot(h.x - b3.x, h.y - b3.y))).toBeLessThan(6);
    expect(s.stock.fer).toBe(CONQUEST.bastion.loot.fer);
    expect(conquestStatus(s)).toMatchObject({ bastions: 1, bastionsTotal: 3, fortressOpen: false, reprisal: 1 });
    // le répit raccourcit
    const calm = (): number => { s.waves.phase = 'assaut'; s.waves.queue = []; s.waves.spawnTimer = -1e9; s.humans.clear(); tick(s); return s.waves.timer; };
    const c1 = calm();
    raze(s, b2);
    expect(s.humans.size).toBe(CONQUEST.column.base + CONQUEST.column.perStep);
    expect(b3.maxHp).toBe(Math.round(Math.round(CONQUEST.bastion.hp * k1) * (k2 / k1)));
    expect(calm()).toBeLessThan(c1);
    // sauvegarde aller-retour en cours de conquête
    const t = deserialize(serialize(s));
    expect(t.reprisal).toBe(2);
    expect([...t.outposts]).toEqual([...s.outposts]);
    expect(conquestStatus(t)).toEqual(conquestStatus(s));
  });

  it('le dernier bastion ouvre la forteresse ; sa destruction conquiert la planète et permet d\'essaimer', () => {
    const s = createGame(21);
    const f = posts(s, 'forteresse')[0];
    for (const b of posts(s, 'bastion')) raze(s, b);
    expect(s.reprisal).toBe(3);
    expect(f.shielded).toBe(false);
    expect(s.events).toContainEqual({ type: 'forteresseOuverte', x: f.x, y: f.y });
    expect(conquestStatus(s)).toMatchObject({ bastions: 3, fortressOpen: true, conquered: false });
    expect(dominationProgress(s)[1].label).toContain('ouverte');
    // la dernière colonne part de la forteresse
    expect(s.humans.size).toBeGreaterThan(CONQUEST.column.base);
    const open = deserialize(serialize(s));
    expect([...open.outposts.values()].find((o) => o.kind === 'forteresse')!.shielded).toBe(false);
    expect(canSwarm(s).ok).toBe(false);
    f.hp = 0;
    run(s, 1);
    expect(s.conquered).toBe(true);
    expect(s.events).toContainEqual({ type: 'planeteConquise', planet: 1 });
    expect(conquestStatus(s)).toMatchObject({ conquered: true, fortressOpen: true });
    expect(s.stock.ichor).toBeGreaterThanOrEqual(SWARM.cost.ichor as number);
    expect(canSwarm(s).ok).toBe(true);
    // la partie continue librement tant qu'on n'essaime pas
    run(s, 200);
    expect(s.gameOver).toBe(false);
    expect(s.planet).toBe(1);
    const done = deserialize(serialize(s));
    expect(done.conquered).toBe(true);
    expect(canSwarm(done).ok).toBe(true);
    expect([...done.outposts.values()].some((o) => o.kind === 'bastion' || o.kind === 'forteresse')).toBe(false);
    expect(swarm(s, swarmOptions(s)[0]).ok).toBe(true);
    expect(s.planet).toBe(2);
    expect(posts(s, 'bastion').length).toBe(4);
    expect(posts(s, 'forteresse')[0].shielded).toBe(true);
  });

  it('les créatures n\'assiègent un bastion que si le réseau en est proche ; un bastion riposte et sort sa garnison', () => {
    const s = createGame(21);
    for (const [id, o] of s.outposts) if (o.special !== undefined) s.outposts.delete(id); // l'antenne de sim-05 n'est pas l'objet de ce test
    const b = posts(s, 'bastion')[0];
    // une créature près du cerveau, réseau loin du bastion : elle reste en défense
    const idle = spawnCreature(s, 'broyeur', 3.5, 0.5);
    run(s, 90);
    expect(idle.target).toBe(0);
    expect(Math.hypot(idle.x, idle.y)).toBeLessThan(25);
    // un segment relié à moins de siegeRange du bastion : elle part l'assiéger
    const dir = Math.atan2(b.y, b.x);
    const sx = Math.round(b.x - Math.cos(dir) * 30), sy = Math.round(b.y - Math.sin(dir) * 30);
    s.segments.set((sx + 32768) * 65536 + (sy + 32768), { x: sx, y: sy, parent: -1, hp: 1e6, maxHp: 1e6, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
    s.dirty = true;
    run(s, 90);
    // ... mais celle du cerveau est trop loin pour partir, et une créature seule près du camp attend la meute
    expect(idle.target).toBe(0);
    const scout = spawnCreature(s, 'broyeur', sx + 0.5, sy + 1.5);
    run(s, 90);
    expect(scout.target).toBe(0);
    for (let i = 0; i < CONQUEST.pack - 1; i++) spawnCreature(s, 'rampant', sx + 1.5 + i, sy + 2.5);
    run(s, 90);
    expect(scout.target).toBe(b.id);
    for (const c of [...s.creatures.values()]) if (c !== idle && c !== scout) s.creatures.delete(c.id);
    // une fois lancée, elle va au bout même si la meute se disperse
    run(s, 60);
    expect(scout.target).toBe(b.id);
    s.creatures.delete(scout.id);
    // des créatures au pied du bastion : il perd de la vie, il tire, sa garnison sort
    const pack = [];
    for (let i = 0; i < 6; i++) { const c = spawnCreature(s, 'broyeur', b.x + 1.5 + (i % 3), b.y + (i < 3 ? 1.5 : -0.5)); c.hp = 5000; c.maxHp = 5000; pack.push(c); }
    b.spawnTimer = 30;
    run(s, 90);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(pack.some((c) => c.hp < 5000)).toBe(true);
    expect(s.humans.size + s.stats.humansKilled).toBeGreaterThanOrEqual(CONQUEST.bastion.garrison);
  });

  it('sim-07 : réserve de garnison dès le début, siège en cours sauvegardé à l\'identique, anciennes sauvegardes complétées', () => {
    const s = createGame(21);
    for (const b of posts(s, 'bastion')) expect(b.reserve).toBe(CONQUEST.garrisonPool.bastion);
    const f = posts(s, 'forteresse')[0];
    expect(f.reserve).toBe(CONQUEST.garrisonPool.fortress);
    for (const b of posts(s, 'bastion')) raze(s, b);
    expect(f.shielded).toBe(false);
    // la vie de la forteresse suit les représailles ; la phase reste 1 tant qu'elle n'est pas entamée
    expect(f.maxHp).toBe(Math.round(CONQUEST.fortress.hp * (1 + 3 * CONQUEST.reprisal.hp)));
    run(s, 2);
    expect(f.phase ?? 1).toBe(1);
    // siège entamé : réserve en baisse, phase 2
    f.reserve = 37;
    f.hp = Math.round(f.maxHp * 0.5);
    run(s, 2);
    expect(f.phase).toBe(2);
    expect(s.events.filter((e) => e.type === 'forteressePhase')).toHaveLength(1);
    const t = deserialize(serialize(s));
    const g = [...t.outposts.values()].find((o) => o.kind === 'forteresse')!;
    expect(g).toEqual(f);
    // ancienne sauvegarde : pas de réserve ni de phase
    const raw = JSON.parse(serialize(s));
    for (const [, o] of raw.outposts.v as [number, Record<string, unknown>][]) { delete o.reserve; delete o.phase; delete o.regen; }
    const old = deserialize(JSON.stringify(raw));
    const h = [...old.outposts.values()].find((o) => o.kind === 'forteresse')!;
    expect(h.reserve).toBe(CONQUEST.garrisonPool.fortress);
    expect(h.phase).toBe(2); // déduite de sa vie : aucun événement rejoué
    old.events.length = 0;
    tick(old);
    expect(old.events.filter((e) => e.type === 'forteressePhase')).toEqual([]);
  });

  it('sim-07 : appel à l\'aide pendant un assaut, le répit suivant est divisé par 2 une seule fois', () => {
    const s = createGame(21);
    for (const b of posts(s, 'bastion')) raze(s, b);
    const f = posts(s, 'forteresse')[0];
    const calm = (): number => { s.waves.phase = 'assaut'; s.waves.queue = []; s.waves.spawnTimer = -1e9; s.humans.clear(); tick(s); return s.waves.timer; };
    const c0 = calm();
    s.waves.phase = 'assaut';
    f.hp = Math.round(f.maxHp * 0.2);
    tick(s);
    expect(f.phase).toBe(3);
    expect(s.waves.hurry).toBe(true);
    const c1 = calm();
    expect(c1).toBe(Math.max(1, Math.floor(c0 * CONQUEST.fortressPhases.calmCut)));
    expect(calm()).toBe(c0);
    // l'assaut suivant sort de la forteresse elle-même
    expect(s.waves.src).toBe(f.id);
  });
});

describe('commande regler', () => {
  it('règle un digesteur par applyCommand, refuse le reste', () => {
    const s = createGame(3);
    s.evo.stage = 2; s.stock.biomasse = 500; s.stock.fer = 100;
    expect(applyCommand(s, { type: 'organe', organ: 'digesteur', x: 3, y: 0 }).ok).toBe(true);
    const o = [...s.organs.values()][0];
    expect(applyCommand(s, { type: 'regler', id: o.id, rate: 1.5, recipe: 0 }).ok).toBe(true);
    expect(o).toMatchObject({ rate: 1.5, recipe: 0 });
    expect(applyCommand(s, { type: 'regler', id: o.id, rate: 50 }).ok).toBe(true);
    expect(o.rate).toBe(2);
    expect(applyCommand(s, { type: 'regler', id: 424242, rate: 1 }).ok).toBe(false);
    o.building = 0;
    s.stock.minerai_fer = 20;
    for (let i = 0; i < 90; i++) tick(s);
    expect(s.stats.produced.fer).toBeGreaterThanOrEqual(5);
  });
});
