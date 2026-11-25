// Chemins des humains à pied : sur le vrai monde.
import { describe, expect, it } from 'vitest';
import { BIOMES, CONQUEST, HUMANS, ORGANS, WAVES } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { assaultRoute, invalidatePath, rebuildPath, routeVersion, walkable, walkDistance, FAR } from '../src/sim/path';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { swarmOptions } from '../src/sim/planet';
import { previewWave } from '../src/sim/waves';
import type { GameState, Human, Pt } from '../src/sim/types';
import { Terrain, TPS, tkey } from '../src/sim/types';
import { planetTargets, terrainAt, terrainGrid } from '../src/sim/world';

/** Partie sans assaut ni avant-poste gênant : seuls les humains qu'on pose bougent. */
function quiet(seed: number, planet = 1): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9;
  s.outposts.clear();
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function wall(s: GameState, x: number, y: number): number {
  const id = s.nextId++;
  s.organs.set(id, { id, type: 'paroi', x, y, hp: ORGANS.paroi.hp, maxHp: ORGANS.paroi.hp, connected: true, cooldown: 0, building: 0 });
  s.organAt.set(tkey(x, y), id);
  return id;
}
/** Un point d'où la ligne droite vers le cerveau traverse de l'eau, mais d'où l'on peut venir à pied. */
function behindLake(s: GameState): Pt {
  const g = terrainGrid(s.seed, s.planet);
  for (let d = 30; d < 120; d += 3) {
    for (let a = 0; a < 64; a++) {
      const x = Math.round(Math.cos(a / 64 * Math.PI * 2) * d), y = Math.round(Math.sin(a / 64 * Math.PI * 2) * d);
      if (g.reach[(y + g.r) * g.size + x + g.r] !== 1) continue;
      let wet = 0;
      for (let t = 0.05; t < 1; t += 0.01) if (g.terrain[(Math.round(y * t) + g.r) * g.size + Math.round(x * t) + g.r] === Terrain.Eau) wet++;
      if (wet >= 30) return { x, y };
    }
  }
  throw new Error('pas de lac trouvé');
}

describe('terrain et sites', () => {
  it('40 graines x 6 biomes : bastions et forteresse atteignables à pied, départ jamais enfermé', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (let planet = 1; planet <= BIOMES.length; planet++) {
        const g = terrainGrid(seed, planet);
        let open = 0;
        for (let i = 0; i < g.reach.length; i++) open += g.reach[i];
        expect(open / g.reach.length, `départ enfermé : graine ${seed}, planète ${planet}`).toBeGreaterThan(0.4);
        for (const t of planetTargets(seed, planet)) {
          expect(g.reach[(t.y + g.r) * g.size + t.x + g.r], `site hors d'atteinte : graine ${seed}, planète ${planet}, ${t.kind} ${t.index}`).toBe(1);
          expect(Math.max(Math.abs(t.x), Math.abs(t.y))).toBeLessThan(g.r - CONQUEST.clear);
        }
      }
    }
  }, 120000);

  it('la grille suit le vrai terrain, et un site est entouré de Sol relié', () => {
    const s = quiet(9, 2);
    const g = terrainGrid(9, 2);
    for (const [x, y] of [[40, 3], [-25, 60], [100, -80], [7, -90]]) {
      const real = terrainAt(s, x, y);
      const grid = g.terrain[(y + g.r) * g.size + x + g.r];
      // (un nœud force du Sol dans le vrai monde : la grille peut être plus prudente, jamais l'inverse)
      if (grid === Terrain.Sol) expect(real).toBe(Terrain.Sol);
    }
    expect(planetTargets(9, 2)).toEqual(planetTargets(9, 2));
    const t = planetTargets(9, 2)[0];
    expect(walkable(s, t.x + 2, t.y)).toBe(true);
    expect(walkDistance(s, t.x, t.y)).toBeLessThan(FAR);
    expect(walkDistance(s, t.x, t.y)).toBeGreaterThanOrEqual(Math.floor(Math.hypot(t.x, t.y) * 0.9));
  });
});

describe('humains à pied', () => {
  it('un soldat contourne le lac sans jamais marcher sur l\'eau ni la roche ; un drone va tout droit', () => {
    const s = quiet(5, 2); // un marais
    const start = behindLake(s);
    const soldier = spawnHuman(s, 'soldat', start.x + 0.5, start.y + 0.5);
    const drone = spawnHuman(s, 'drone', start.x + 0.5, start.y + 0.5);
    soldier.ttl = 1e9; drone.ttl = 1e9;
    const straight = Math.hypot(start.x, start.y);
    let droneWet = false, walked = 0, arrived = -1;
    let px = soldier.x, py = soldier.y;
    for (let i = 0; i < 30 * 400 && arrived < 0; i++) {
      run(s, 1);
      expect(terrainAt(s, soldier.x, soldier.y), `soldat sur du non-Sol en ${soldier.x},${soldier.y}`).toBe(Terrain.Sol);
      walked += Math.hypot(soldier.x - px, soldier.y - py);
      px = soldier.x; py = soldier.y;
      if (s.humans.has(drone.id) && terrainAt(s, drone.x, drone.y) === Terrain.Eau) droneWet = true;
      if (s.brain.hp < s.brain.maxHp && Math.hypot(soldier.x, soldier.y) < 8) arrived = i;
      if (soldier.hp <= 0 || !s.humans.has(soldier.id)) break;
    }
    expect(droneWet).toBe(true);
    // il est arrivé au contact du cerveau, par un chemin plus long que la ligne droite
    expect(Math.hypot(soldier.x, soldier.y)).toBeLessThan(12);
    expect(walked).toBeGreaterThan((straight - 7) * 1.1);
  });

  it("(revue B5) le temps de séjour compte la marche réelle, détour compris", () => {
    const s = quiet(5, 2);
    const start = behindLake(s);
    const h = spawnHuman(s, 'soldat', start.x + 0.5, start.y + 0.5);
    const walk = walkDistance(s, h.x, h.y);
    expect(walk).toBeGreaterThan(Math.hypot(h.x, h.y) * 1.1);
    expect(h.ttl).toBe(WAVES.stayTicks + Math.round(walk / HUMANS.soldat.speed * TPS));
  });

  it('un humain posé dans l\'eau apparaît sur la tuile praticable la plus proche', () => {
    const s = quiet(5, 2);
    const g = terrainGrid(5, 2);
    let wet: Pt | null = null;
    for (let x = 30; x < 120 && !wet; x++) for (let y = -60; y < 60; y++) {
      if (g.terrain[(y + g.r) * g.size + x + g.r] === Terrain.Eau && g.terrain[(y + g.r) * g.size + x + 1 + g.r] === Terrain.Eau) { wet = { x, y }; break; }
    }
    expect(wet).not.toBeNull();
    const h = spawnHuman(s, 'marcheur', wet!.x + 0.5, wet!.y + 0.5);
    expect(terrainAt(s, h.x, h.y)).toBe(Terrain.Sol);
    expect(Math.hypot(h.x - wet!.x, h.y - wet!.y)).toBeLessThan(26);
    expect(walkDistance(s, h.x, h.y)).toBeLessThan(FAR);
    // un drone, lui, reste où on le pose
    const d = spawnHuman(s, 'drone', wet!.x + 0.5, wet!.y + 0.5);
    expect([d.x, d.y]).toEqual([wet!.x + 0.5, wet!.y + 0.5]);
  });

  it('une paroi oblige un détour ; quand elle ferme tout, elle est attaquée', () => {
    const s = quiet(3);
    // muraille carrée à 5 tuiles du cerveau, avec une seule porte au nord
    const ring: number[] = [];
    for (let d = -5; d <= 5; d++) for (const [x, y] of [[d, -5], [d, 5], [-5, d], [5, d]]) {
      if (s.organAt.has(tkey(x, y)) || (x === 0 && y === -5)) continue;
      ring.push(wall(s, x, y));
    }
    rebuildPath(s);
    expect(walkable(s, 5, 0)).toBe(false);
    expect(walkable(s, 0, -5)).toBe(true);
    // depuis le sud, le chemin fait le tour jusqu'à la porte
    const south = walkDistance(s, 0, 9);
    expect(south).toBeGreaterThan(20);
    // (un incinérateur : il doit venir au contact, il ne peut pas tirer par-dessus la muraille)
    const h = spawnHuman(s, 'incinerateur', 0.5, 9.5);
    h.ttl = 1e9; h.hp = 1e9; // (le fouet du cerveau ne doit pas l'arrêter en route)
    let viaDoor = false;
    for (let i = 0; i < 30 * 60 && s.brain.hp === s.brain.maxHp; i++) {
      run(s, 1);
      if (Math.floor(h.x) === 0 && Math.floor(h.y) === -5) viaDoor = true;
    }
    expect(viaDoor).toBe(true);
    expect(s.organs.size).toBe(ring.length); // aucune paroi touchée
    // la porte se ferme : plus aucun chemin, les parois deviennent la route (au prix fort)
    s.humans.clear();
    s.brain.hp = s.brain.maxHp;
    const door = wall(s, 0, -5);
    const v = routeVersion(s);
    invalidatePath(s);
    s.tick += 100;
    expect(walkDistance(s, 0, 9)).toBeLessThan(south);
    expect(routeVersion(s)).toBeGreaterThanOrEqual(v);
    const g2 = spawnHuman(s, 'incinerateur', 0.5, 9.5);
    g2.ttl = 1e9; g2.hp = 1e9;
    for (let i = 0; i < 30 * 240 && s.brain.hp === s.brain.maxHp; i++) run(s, 1);
    expect(s.organs.size).toBeLessThan(ring.length + 1); // une paroi a été abattue
    expect(s.organs.has(door) || s.organs.size === ring.length).toBe(true);
    expect(s.brain.hp).toBeLessThan(s.brain.maxHp);
  });
});

describe('tracé annoncé', () => {
  it('va de la source de l\'assaut au cerveau en restant sur le Sol, et ne change de version que si le tracé change', () => {
    const s = createGame(12, { planet: 2 });
    for (let i = 0; i < 40; i++) tick(s);
    expect(s.waves.src).toBeGreaterThan(0);
    const src = s.outposts.get(s.waves.src as number)!;
    const route = assaultRoute(s);
    expect(route.length).toBeGreaterThan(10);
    expect(Math.hypot(route[0].x - src.x, route[0].y - src.y)).toBeLessThan(3);
    const end = route[route.length - 1];
    expect(Math.hypot(end.x - s.brain.x, end.y - s.brain.y)).toBeLessThan(2);
    for (let i = 0; i < route.length - 1; i++) {
      expect(terrainAt(s, route[i].x, route[i].y)).toBe(Terrain.Sol);
      expect(Math.hypot(route[i + 1].x - route[i].x, route[i + 1].y - route[i].y)).toBeLessThan(6);
    }
    const v = routeVersion(s);
    for (let i = 0; i < 60; i++) tick(s);
    expect(routeVersion(s)).toBe(v);
    expect(assaultRoute(s)).toBe(route);
    // une paroi loin du tracé : le champ est refait, le tracé et sa version ne bougent pas
    const far = route[Math.floor(route.length / 2)];
    wall(s, -Math.sign(far.x || 1) * 15, -Math.sign(far.y || 1) * 15);
    invalidatePath(s);
    for (let i = 0; i < 70; i++) tick(s);
    expect(routeVersion(s)).toBe(v);
    expect(assaultRoute(s)).toBe(route);
    // une paroi sur le tracé : il change, la version aussi
    const mid = route[Math.floor(route.length * 0.8)];
    for (let d = -3; d <= 3; d++) wall(s, Math.floor(mid.x) + d, Math.floor(mid.y));
    invalidatePath(s);
    for (let i = 0; i < 70; i++) tick(s);
    expect(routeVersion(s)).not.toBe(v);
    expect(assaultRoute(s)).not.toEqual(route);
  });

  it('sauvegarde aller-retour : même champ, même tracé', () => {
    const s = createGame(12, { planet: 2 });
    for (let i = 0; i < 40; i++) tick(s);
    wall(s, 6, 0); wall(s, 6, 1);
    rebuildPath(s);
    const t = deserialize(serialize(s));
    expect(assaultRoute(t)).toEqual(assaultRoute(s));
    for (const [x, y] of [[6, 0], [30, 10], [-50, 70], [120, -40]]) {
      expect(walkable(t, x, y)).toBe(walkable(s, x, y));
      expect(walkDistance(t, x, y)).toBe(walkDistance(s, x, y));
    }
  });
});

describe('cache du champ', () => {
  it("après un essaimage, le champ est celui de la nouvelle planète, pas un monde périmé", () => {
    const s = createGame(12, { planet: 1 });
    for (let i = 0; i < 40; i++) tick(s);
    const before = assaultRoute(s);
    expect(before.length).toBeGreaterThan(0);
    s.conquered = true;
    s.stock.ichor = 100;
    expect(applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] }).ok).toBe(true);
    expect(s.planet).toBe(2);
    for (let i = 0; i < 40; i++) tick(s);
    // une partie neuve sur la même planète donne exactement le même champ
    const ref = createGame(s.seed, { planet: 2 });
    for (let i = 0; i < 40; i++) tick(ref);
    for (const t of planetTargets(s.seed, 2)) expect(walkDistance(s, t.x, t.y)).toBe(walkDistance(ref, t.x, t.y));
    for (const [x, y] of [[20, 0], [-40, 33], [90, -60]]) expect(walkable(s, x, y)).toBe(walkable(ref, x, y));
    expect(assaultRoute(s)).toEqual(assaultRoute(ref));
  });

  it('quand le cerveau grandit, le champ suit sa nouvelle taille', () => {
    const s = quiet(4);
    expect(walkDistance(s, 4, 0)).toBe(3); // anneau du cerveau (r = 1) en x = 2
    s.brain.r = 2; // (la croissance appelle aussi invalidatePath ; le rayon suffit à refaire le champ)
    expect(walkDistance(s, 4, 0)).toBe(2);
    expect(walkDistance(s, 3, 0)).toBe(1);
  });

  it("previewWave annonce un temps de marche cohérent avec le chemin", () => {
    const s = createGame(12, { planet: 2 });
    for (let i = 0; i < 40; i++) tick(s);
    const src = s.outposts.get(s.waves.src as number)!;
    const p = previewWave(s);
    const straight = Math.hypot(src.x - s.brain.x, src.y - s.brain.y);
    expect(p.etaSeconds).toBeGreaterThan(0);
    // pas plus rapide que l'unité la plus rapide en ligne droite, pas absurde non plus
    let fastest = 0;
    for (const t of Object.keys(HUMANS) as (keyof typeof HUMANS)[]) if (p[t] > 0) fastest = Math.max(fastest, HUMANS[t].speed);
    expect(p.etaSeconds).toBeGreaterThanOrEqual(Math.floor(straight / fastest) - 1);
    expect(p.etaSeconds).toBeLessThan(straight / 0.5 * 2);
  });
});

describe('rechargement (revue A3)', () => {
  it('une paroi posée juste avant une sauvegarde : partie continue et partie rechargée marchent pareil', () => {
    const s = quiet(3);
    const hs: Human[] = [];
    for (let i = 0; i < 6; i++) { const h = spawnHuman(s, 'soldat', 14.5 + i, 3.5); h.ttl = 1e9; h.hp = 1e9; hs.push(h); }
    run(s, 30);
    walkDistance(s, 20, 0); // l'interface interroge le champ
    wall(s, 6, 2); wall(s, 6, 3); wall(s, 6, 4);
    invalidatePath(s);
    run(s, 5);
    const t = deserialize(serialize(s));
    run(s, 300); run(t, 300);
    const pos = (g: GameState): string => JSON.stringify([...g.humans.values()].map((h) => [h.x, h.y]));
    expect(pos(t)).toBe(pos(s));
    for (let dx = -6; dx <= 6; dx++) expect(walkDistance(t, 3 + dx, 2)).toBe(walkDistance(s, 3 + dx, 2));
  });
});

describe('déterminisme et performance', () => {
  it('mêmes commandes, mêmes positions', () => {
    const play = (): string => {
      const s = quiet(5, 2);
      const start = behindLake(s);
      const hs: Human[] = [];
      for (let i = 0; i < 12; i++) hs.push(spawnHuman(s, i % 3 === 0 ? 'marcheur' : 'soldat', start.x + 0.5 + (i % 4), start.y + 0.5 + Math.floor(i / 4)));
      run(s, 900);
      return JSON.stringify(hs.map((h) => [h.x, h.y, h.hp]));
    };
    expect(play()).toBe(play());
  });

  it('le champ se recalcule en moins de 15 ms, et 400 humains coûtent moins de 2 ms par tic', () => {
    const s = quiet(7, 3);
    rebuildPath(s); // (la grille de terrain de la planète est calculée une fois, à part)
    let best = Infinity;
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      rebuildPath(s);
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(15);
    const types = ['soldat', 'soldat', 'incinerateur', 'marcheur'] as const;
    for (let i = 0; i < 400; i++) {
      const a = (i / 400) * Math.PI * 2, d = 60 + (i % 7) * 12;
      spawnHuman(s, types[i % 4], Math.cos(a) * d, Math.sin(a) * d).ttl = 1e9;
    }
    run(s, 30);
    const t0 = performance.now();
    run(s, 300);
    expect((performance.now() - t0) / 300).toBeLessThan(2);
    expect(s.humans.size).toBe(400);
    for (const h of s.humans.values()) if (!HUMANS[h.type].flying) expect(terrainAt(s, h.x, h.y)).toBe(Terrain.Sol);
  });
});
