// Volcan : place dans la campagne, terrain (lave, obsidienne, fumerolles), brûlure, Chaleur, éruption, textes, sauvegarde, rendu pur.
import { describe, expect, it } from 'vitest';
import { BIOMES, BIOMES_BOUCLE, ERUPTION, METEO, METEO_WARN, VOLCAN, biomeOf } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { denseOf } from '../src/sim/dense';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules } from '../src/sim/scale';
import { createGame, tick } from '../src/sim/sim';
import { planGrowth } from '../src/sim/tentacles';
import { bordeLave, etatFumerolle, tickVolcan } from '../src/sim/volcan';
import { ensureArea, fumerollesDuMorceau, generateChunk, obsidienneAt, planetTargets, terrainAt, terrainGrid } from '../src/sim/world';
import type { GameState, Organ, Segment } from '../src/sim/types';
import { CHUNK, NodeKind, TPS, Terrain, tkey } from '../src/sim/types';
import { tickWeather } from '../src/sim/weather';
import { regleLignes } from '../src/ui/regles';
import { forceMeteo, nombreParticules } from '../src/render/cielMath';
import { gainsMeteo } from '../src/ui/ambianceMath';
import { COULEURS } from '../src/ui/musique';
import { PROFILS_RYTHME, motifBiome } from '../src/ui/musiqueBiome';
import { DECORS } from '../src/ui/ambiance';
import { biomeStyle } from '../src/render/palette';
import { chaleurMotif, varianteLave } from '../src/render/lave';
import { DUREE_ECLAT, ageEclat, positionBombe, progresChuteBombe, progresOmbreBombe } from '../src/render/volcan';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const PLANETE = 11;
const SEED = 3;

/** Une tuile de sol voisine de la lave, à plus de `dmin` tuiles de l'origine. */
function bordLave(state: GameState, dmin = 30): { x: number; y: number } {
  for (let r = dmin; r < 110; r += 2) {
    for (let a = 0; a < 360; a += 3) {
      const x = Math.round(Math.cos((a * Math.PI) / 180) * r), y = Math.round(Math.sin((a * Math.PI) / 180) * r);
      ensureArea(state, x, y, 4);
      if (terrainAt(state, x, y) === Terrain.Sol && bordeLave(state, x, y) && !state.organAt.has(tkey(x, y))) return { x, y };
    }
  }
  throw new Error('pas de lave trouvée');
}

describe('volcan : place dans la campagne', () => {
  it('prend les planètes 11, 22... ; la banquise garde les 7, 14... et 77 ; les dix premières ne changent pas', () => {
    const avant = ['prairie', 'marais', 'steppe', 'massif', 'jungle', 'cendres'];
    for (let n = 1; n <= 160; n++) {
      if (n % 7 === 0) expect(biomeOf(n).id).toBe('banquise');
      else if (n % 11 === 0) expect(biomeOf(n).id).toBe('volcan');
      else if (n % 13 === 0) expect(biomeOf(n).id).toBe('toxique');
      else if (n % 17 === 0) expect(biomeOf(n).id).toBe('cristal');
      else expect(biomeOf(n).id).toBe(avant[(n - 1) % 6]);
    }
    expect(biomeOf(77).id).toBe('banquise');
    expect(BIOMES[BIOMES_BOUCLE + 1].id).toBe('volcan');
    for (let n = 1; n <= 10; n++) expect(biomeOf(n).regles?.lave).toBeUndefined();
  });

  it('a une palette valide, des textes sans tiret long, la règle Chaleur et la météo Éruption', () => {
    const b = biomeOf(PLANETE);
    for (const c of Object.values(b.palette)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(b.name + b.desc + (b.regles?.nom ?? '')).not.toMatch(TIRET);
    expect(b.regles).toMatchObject({ nom: 'Chaleur', lave: true, chaleur: true, meteo: 'eruption' });
    expect(b.desc).toContain('Chaleur');
    expect(b.desc).toContain('30 %');
    const l = regleLignes(b.regles);
    expect(l.some((t) => t.includes('Chaleur') && t.includes('30 %'))).toBe(true);
    expect(l.some((t) => t.includes('lave'))).toBe(true);
    expect(l.some((t) => t.includes('Éruption'))).toBe(true);
    for (const t of l) { expect(t).not.toMatch(TIRET); expect(t).not.toMatch(/NaN|undefined/); }
    expect(METEO.eruption.name + METEO.eruption.desc).not.toMatch(TIRET);
    // rare : la pause entre deux éruptions dépasse largement celle des autres météos
    expect(METEO.eruption.pause[0]).toBeGreaterThanOrEqual(8 * 60 * TPS);
  });
});

describe('volcan : terrain', () => {
  it('a des coulées de lave sur une part raisonnable du monde, de la roche, pas d\'eau, et rien près du point de chute', () => {
    let lave = 0, roche = 0, eau = 0, tot = 0, proche = 0;
    for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
      const c = generateChunk(SEED, cx, cy, PLANETE);
      for (let i = 0; i < c.terrain.length; i++) {
        tot++;
        const t = c.terrain[i];
        if (t === Terrain.Lave) {
          lave++;
          const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
          if (x * x + y * y < 400) proche++;
        } else if (t === Terrain.Roche) roche++;
        else if (t === Terrain.Eau) eau++;
      }
    }
    expect(lave / tot).toBeGreaterThan(0.05);
    expect(lave / tot).toBeLessThan(0.2);
    expect(roche / tot).toBeGreaterThan(0.05);
    expect(eau).toBe(0);
    expect(proche).toBe(0);
  });

  it('la génération est déterministe et les planètes ordinaires n\'ont ni lave, ni obsidienne, ni fumerolle', () => {
    const a = generateChunk(SEED, 1, -2, PLANETE), b = generateChunk(SEED, 1, -2, PLANETE);
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(Array.from(a.nodeKind)).toEqual(Array.from(b.nodeKind));
    expect(Array.from(a.nodeAmount)).toEqual(Array.from(b.nodeAmount));
    for (const planet of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      for (let cy = -2; cy < 2; cy++) for (let cx = -2; cx < 2; cx++) {
        const c = generateChunk(SEED, cx, cy, planet);
        expect(c.terrain.includes(Terrain.Lave)).toBe(false);
        expect(fumerollesDuMorceau(SEED, planet, cx, cy)).toHaveLength(0);
      }
      expect(obsidienneAt(SEED, planet, 40, 40)).toBe(false);
    }
  });

  it('les sites de conquête restent atteignables à pied malgré la lave', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = terrainGrid(seed, PLANETE);
      const sites = planetTargets(seed, PLANETE);
      expect(sites.length).toBeGreaterThan(0);
      for (const s of sites) expect(g.reach[(s.y + g.r) * g.size + s.x + g.r]).toBe(1);
      // la lave n'est jamais du sol praticable
      let lave = 0;
      for (let i = 0; i < g.terrain.length; i++) if (g.terrain[i] === Terrain.Lave) { lave++; expect(g.reach[i]).toBe(0); }
      expect(lave).toBeGreaterThan(1000);
    }
  });

  it('les champs d\'obsidienne portent bien plus de gisements de fer et d\'or que le reste du sol', () => {
    let dedans = 0, nDedans = 0, dehors = 0, nDehors = 0;
    for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
      const c = generateChunk(SEED, cx, cy, PLANETE);
      for (let i = 0; i < c.terrain.length; i++) {
        if (c.terrain[i] !== Terrain.Sol) continue;
        const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
        if (x * x + y * y < 576) continue;
        const minerai = c.nodeKind[i] === NodeKind.GisementFer || c.nodeKind[i] === NodeKind.GisementOr;
        if (obsidienneAt(SEED, PLANETE, x, y)) { nDedans++; if (minerai) dedans++; } else { nDehors++; if (minerai) dehors++; }
      }
    }
    expect(nDedans).toBeGreaterThan(1000);
    expect(dedans / nDedans).toBeGreaterThan(3 * (dehors / nDehors));
  });

  it('peu d\'arbres : bien moins que la prairie', () => {
    const arbres = (planet: number): number => {
      let n = 0;
      for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
        const c = generateChunk(SEED, cx, cy, planet);
        for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i] === NodeKind.Arbre) n++;
      }
      return n;
    };
    expect(arbres(PLANETE)).toBeLessThan(arbres(1) * 0.5);
  });

  it('les fumerolles sont pures, sur du sol nu, loin du point de chute, et portent une période propre', () => {
    let vues = 0;
    for (let cy = -5; cy < 5; cy++) for (let cx = -5; cx < 5; cx++) {
      const l = fumerollesDuMorceau(SEED, PLANETE, cx, cy);
      expect(fumerollesDuMorceau(SEED, PLANETE, cx, cy)).toEqual(l);
      const c = generateChunk(SEED, cx, cy, PLANETE);
      for (const f of l) {
        vues++;
        expect(f.x * f.x + f.y * f.y).toBeGreaterThanOrEqual(VOLCAN.fumerolle.distMin ** 2);
        expect(Math.floor(f.x / CHUNK)).toBe(cx);
        const i = (f.y - cy * CHUNK) * CHUNK + (f.x - cx * CHUNK);
        expect(c.terrain[i]).toBe(Terrain.Sol);
        expect(c.nodeKind[i]).toBe(NodeKind.Aucun);
        expect(f.periode).toBeGreaterThanOrEqual(VOLCAN.fumerolle.periode[0]);
        expect(f.periode).toBeLessThanOrEqual(VOLCAN.fumerolle.periode[1]);
        expect(f.decalage).toBeLessThan(f.periode);
      }
    }
    expect(vues).toBeGreaterThan(10);
  });

  it('une fumerolle est annoncée une seconde avant son jet, puis jaillit, puis se repose', () => {
    const f = { x: 40, y: 40, periode: 20 * TPS, decalage: 0 };
    const phases = new Set<string>();
    let alerteDebut = -1, jetDebut = -1;
    for (let t = 0; t < f.periode; t++) {
      const e = etatFumerolle(f, t);
      phases.add(e.phase);
      if (e.phase === 'alerte' && alerteDebut < 0) alerteDebut = t;
      if (e.phase === 'jet' && jetDebut < 0) jetDebut = t;
      expect(e.p).toBeGreaterThanOrEqual(0);
      expect(e.p).toBeLessThanOrEqual(1);
    }
    expect([...phases].sort()).toEqual(['alerte', 'jet', 'repos']);
    expect(f.periode - alerteDebut).toBe(VOLCAN.fumerolle.alerte); // l'alerte dure 1 s et finit pile au jet
    expect(jetDebut).toBe(0);
    expect(etatFumerolle(f, f.periode - 1).phase).toBe('alerte');
    expect(etatFumerolle(f, f.periode).phase).toBe('jet');
    expect(etatFumerolle(f, f.periode + VOLCAN.fumerolle.jet).phase).toBe('repos');
  });
});

describe('volcan : la lave', () => {
  it('est infranchissable : pas de chemin à travers pour les tentacules, ni pour les humains (grille de marche)', () => {
    const state = createGame(SEED, { planet: PLANETE });
    const b = bordLave(state);
    let lave: { x: number; y: number } | null = null;
    for (let dy = -1; dy <= 1 && !lave; dy++) for (let dx = -1; dx <= 1; dx++) if (terrainAt(state, b.x + dx, b.y + dy) === Terrain.Lave) { lave = { x: b.x + dx, y: b.y + dy }; break; }
    expect(lave).not.toBeNull();
    const plan = planGrowth(state, { x: state.brain.x, y: state.brain.y }, lave as { x: number; y: number });
    for (const q of plan.path) expect(terrainAt(state, q.x, q.y)).not.toBe(Terrain.Lave);
    expect(plan.path.some((q) => q.x === (lave as { x: number }).x && q.y === (lave as { y: number }).y)).toBe(false);
    // un tracé vers une tuile de sol ne passe jamais sur de la lave
    const vers = planGrowth(state, { x: state.brain.x, y: state.brain.y }, { x: b.x, y: b.y });
    for (const p of vers.path) expect(terrainAt(state, p.x, p.y)).not.toBe(Terrain.Lave);
    const g = terrainGrid(SEED, PLANETE);
    expect(g.terrain[((lave as { y: number }).y + g.r) * g.size + (lave as { x: number }).x + g.r]).toBe(Terrain.Lave);
  });

  it('brûle les humains qui la longent, pas ceux qui sont plus loin ni ceux qui volent', () => {
    const state = createGame(SEED, { planet: PLANETE });
    const b = bordLave(state);
    const h = spawnHuman(state, 'soldat', b.x + 0.5, b.y + 0.5);
    const vol = spawnHuman(state, 'drone', b.x + 0.5, b.y + 0.5);
    // un autre soldat, loin de toute lave
    const loin = spawnHuman(state, 'soldat', 3.5, 3.5);
    const hp0 = h.hp, hpVol = vol.hp, hpLoin = loin.hp;
    state.tick = VOLCAN.brulure.ecart * 40;
    tickVolcan(state);
    expect(h.hp).toBeCloseTo(hp0 - VOLCAN.brulure.humain, 5);
    expect(vol.hp).toBe(hpVol);
    expect(loin.hp).toBe(hpLoin);
    // entre deux impulsions : rien
    state.tick += 1;
    tickVolcan(state);
    expect(h.hp).toBeCloseTo(hp0 - VOLCAN.brulure.humain, 5);
  });

  it('brûle les tentacules posés le long de la lave, et les coupe quand leur vie tombe à zéro', () => {
    const state = createGame(SEED, { planet: PLANETE });
    const b = bordLave(state);
    const k = tkey(b.x, b.y);
    const seg: Segment = { x: b.x, y: b.y, parent: tkey(state.brain.x, state.brain.y), hp: 0.2, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
    denseOf(state.segments).put(k, seg);
    state.tick = VOLCAN.brulure.ecart * 40;
    tickVolcan(state);
    expect(state.segments.has(k)).toBe(false); // 0,2 pv moins 0,35 : coupé
  });
});

describe('volcan : Chaleur', () => {
  function organe(state: GameState, type: 'mycelium' | 'digesteur', x: number, y: number, id: number): Organ {
    const o: Organ = { id, type, x, y, hp: 160, maxHp: 160, connected: true, cooldown: 0, building: 0 };
    state.organs.set(id, o);
    state.organAt.set(tkey(x, y), id);
    return o;
  }

  /** Une tuile de sol à 2 tuiles de la lave au plus (mais pas voisine). */
  function pres(state: GameState): { x: number; y: number } {
    for (let r = 30; r < 110; r += 2) for (let a = 0; a < 360; a += 3) {
      const x = Math.round(Math.cos((a * Math.PI) / 180) * r), y = Math.round(Math.sin((a * Math.PI) / 180) * r);
      ensureArea(state, x, y, 4);
      if (terrainAt(state, x, y) !== Terrain.Sol || state.organAt.has(tkey(x, y))) continue;
      let lavePres = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5 && terrainAt(state, x + dx, y + dy) === Terrain.Lave) lavePres = true;
      if (lavePres) return { x, y };
    }
    throw new Error('rien près de la lave');
  }

  it('un mycélium près de la lave rend 30 % de plus et perd lentement des pv ; loin de la lave, rien ne change', () => {
    const state = createGame(SEED, { planet: PLANETE });
    const p = pres(state);
    const chaud = organe(state, 'mycelium', p.x, p.y, 9001);
    const froid = organe(state, 'mycelium', 2, 2, 9002);
    const bio0 = state.stock.biomasse;
    state.tick = TPS * 50;
    tickVolcan(state);
    const y = (biomeRules(state).fungus ?? 1) * (state.evo.mods.fungus ?? 1) * 0.5;
    expect(state.stock.biomasse - bio0).toBeCloseTo((VOLCAN.chaleur.prod - 1) * y, 5);
    expect(chaud.hp).toBeCloseTo(160 - VOLCAN.chaleur.pv, 5);
    expect(froid.hp).toBe(160);
    // lent : plus de deux minutes pour user l'organe
    expect(160 / VOLCAN.chaleur.pv).toBeGreaterThan(120);
  });

  it('un digesteur près de la lave avance plus vite', () => {
    const state = createGame(SEED, { planet: PLANETE });
    const p = pres(state);
    const o = organe(state, 'digesteur', p.x, p.y, 9003);
    state.tick = TPS * 50;
    tickVolcan(state);
    expect(o.cooldown).toBeGreaterThan(0);
  });
});

describe('volcan : Éruption', () => {
  function eruption(state: GameState): void {
    // force le début de l'épisode : la pause est déjà tirée, on la ramène à maintenant
    tickWeather(state);
    const w = state.weather as NonNullable<GameState['weather']>;
    expect(w.kind).toBe('eruption');
    w.next = state.tick;
    tickWeather(state);
  }

  it('commence après une pause tirée (annonce 20 s avant), tire des bombes autour du cerveau et les fait tomber', () => {
    const state = createGame(SEED, { planet: PLANETE });
    state.tick = 1;
    tickWeather(state);
    const w0 = state.weather as NonNullable<GameState['weather']>;
    expect(w0.next).toBeGreaterThanOrEqual(METEO.eruption.pause[0]);
    eruption(state);
    const w = state.weather as NonNullable<GameState['weather']>;
    expect(state.tick).toBeLessThan(w.until);
    tickVolcan(state);
    const bombes = w.bombes;
    expect(bombes).toBeDefined();
    const n = (bombes ?? []).length;
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(ERUPTION.n.max);
    for (const im of bombes ?? []) {
      const d = Math.hypot(im.x - state.brain.x - 0.5, im.y - state.brain.y - 0.5);
      expect(d).toBeLessThanOrEqual(ERUPTION.zone + 1);
      expect(d).toBeGreaterThanOrEqual(ERUPTION.zoneMin - 1);
      expect(im.at).toBeGreaterThanOrEqual(state.tick + ERUPTION.ombre);
      expect(im.at).toBeLessThanOrEqual(w.until);
      expect(terrainAt(state, Math.floor(im.x), Math.floor(im.y))).toBe(Terrain.Sol);
    }
    // les tirs ne sont faits qu'une fois par épisode
    const avant = JSON.stringify(bombes);
    tickVolcan(state);
    expect(JSON.stringify(w.bombes)).toBe(avant);
    // un humain à l'endroit d'un impact est blessé
    const premiere = (bombes as NonNullable<typeof bombes>)[0];
    const h = spawnHuman(state, 'soldat', premiere.x, premiere.y);
    const hp0 = h.hp;
    state.tick = premiere.at;
    tickVolcan(state);
    expect(premiere.done).toBe(true);
    expect(h.hp).toBeLessThan(hp0);
    expect(state.events.some((e) => e.type === 'bombeLave')).toBe(true);
  });

  it('se rejoue à l\'identique avec la même graine (déterminisme)', () => {
    const faire = (): string => {
      const s = createGame(SEED, { planet: PLANETE });
      s.tick = 1;
      tickWeather(s);
      eruption(s);
      tickVolcan(s);
      return JSON.stringify((s.weather as NonNullable<GameState['weather']>).bombes);
    };
    expect(faire()).toBe(faire());
  });

  it('sauvegarde et rechargement en pleine éruption, sur une planète volcan', () => {
    const state = createGame(SEED, { planet: PLANETE });
    state.tick = 1;
    tickWeather(state);
    eruption(state);
    tickVolcan(state);
    for (let i = 0; i < 40; i++) tick(state);
    const back = deserialize(serialize(state));
    expect(back.planet).toBe(PLANETE);
    expect(back.weather?.kind).toBe('eruption');
    expect(back.weather?.bombes).toEqual(state.weather?.bombes);
    expect(back.weather?.bombesFin).toBe(state.weather?.bombesFin);
    // le monde est le même (lave, minerai de l'obsidienne) et la suite de la partie aussi
    ensureArea(back, 40, 40, 20);
    for (let y = 20; y < 60; y += 5) for (let x = 20; x < 60; x += 5) expect(terrainAt(back, x, y)).toBe(terrainAt(state, x, y));
    for (let i = 0; i < 120; i++) { tick(state); tick(back); }
    expect(back.tick).toBe(state.tick);
    expect(back.stock.biomasse).toBeCloseTo(state.stock.biomasse, 6);
    expect(back.brain.hp).toBeCloseTo(state.brain.hp, 6);
  });

  it('la partie volcan tourne trois minutes sans erreur et reste déterministe', () => {
    const jouer = (): string => {
      const s = createGame(SEED, { planet: PLANETE });
      for (let i = 0; i < TPS * 180; i++) tick(s);
      return s.tick + ':' + Math.round(s.stock.biomasse) + ':' + Math.round(s.brain.hp);
    };
    expect(jouer()).toBe(jouer());
  });
});

describe('volcan : rendu pur, son et musique', () => {
  it('le motif de la lave est périodique, borné, et change d\'une image à l\'autre', () => {
    let somme = 0;
    for (let i = 0; i < 40; i++) {
      const u = (i * 0.137) % 1, v = (i * 0.291) % 1;
      const h = chaleurMotif(u, v, 0.7);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(1);
      expect(chaleurMotif(u + 1, v, 0.7)).toBeCloseTo(h, 9);
      expect(chaleurMotif(u, v + 1, 0.7)).toBeCloseTo(h, 9);
      expect(chaleurMotif(u, v, 0.7 + 2 * Math.PI)).toBeCloseTo(h, 9);
      somme += Math.abs(chaleurMotif(u, v, 0.7) - chaleurMotif(u, v, 2.4));
    }
    expect(somme).toBeGreaterThan(1);
  });

  it('la variante de la lave suit le style, et le contraste élevé prime', () => {
    expect(varianteLave('classique', 'normales')).toBe('classique');
    expect(varianteLave('neon', 'normales')).toBe('neon');
    expect(varianteLave('encre', 'normales')).toBe('encre');
    expect(varianteLave('neon', 'contraste')).toBe('contraste');
    expect(varianteLave('encre', 'daltonisme')).toBe('encre');
  });

  it('les bombes ont une ombre, une chute, un éclat, et la boule vient du ciel', () => {
    const im = { x: 10.5, y: 10.5, at: 1000, near: false, done: false, ang: -1.2 };
    expect(progresOmbreBombe(im, 1000 - ERUPTION.ombre - 1)).toBeNull();
    expect(progresOmbreBombe(im, 1000 - ERUPTION.ombre)).toBe(0);
    expect(progresOmbreBombe(im, 1000)).toBe(1);
    expect(progresOmbreBombe(im, 1001)).toBeNull();
    expect(progresChuteBombe(im, 1000 - ERUPTION.chute)).toBe(0);
    expect(progresChuteBombe(im, 1000 - ERUPTION.chute - 1)).toBeNull();
    expect(ageEclat(im, 999)).toBeNull();
    expect(ageEclat(im, 1000)).toBe(0);
    expect(ageEclat(im, 1000 + DUREE_ECLAT)).toBeNull();
    const haut = positionBombe(im, 0), sol = positionBombe(im, 1);
    expect(sol.x).toBeCloseTo(im.x, 9);
    expect(sol.y).toBeCloseTo(im.y, 9);
    expect(haut.y).toBeLessThan(im.y - 5);
  });

  it('la météo Éruption a ses particules, son voile, son grondement et son annonce', () => {
    expect(nombreParticules('eruption', 0, false, 1)).toBeGreaterThan(0);
    expect(nombreParticules('eruption', 0, true, 1)).toBe(0);
    expect(gainsMeteo('eruption', 1).grondement).toBeGreaterThan(0.5);
    expect(forceMeteo(0, { until: 0, next: 10 * TPS }, METEO.eruption.duree, METEO_WARN).force).toBe(0);
  });

  it('a une couleur de musique, un décor sonore grave, des percussions lourdes et un style de terrain', () => {
    expect(COULEURS.volcan.racine).toBeLessThan(COULEURS.prairie.racine);
    expect(COULEURS.volcan.coupure).toBeLessThan(1);
    expect(DECORS.volcan.a.freq).toBeLessThan(200);
    expect(PROFILS_RYTHME.volcan.freq).toBeLessThan(150);
    const coups = [0, 1].flatMap((m) => motifBiome('volcan', m, 0));
    expect(coups.length).toBeGreaterThanOrEqual(8);
    for (const c of coups) expect(c.vel).toBeLessThanOrEqual(0.5);
    expect(motifBiome('volcan', 0, 2)).toEqual([]); // sous forte tension, la percussion d'assaut prend le relais
    const st = biomeStyle('volcan');
    expect(st.tree).toBe('charred');
    expect(st.details.some((d) => d.kind === 'glowcrack')).toBe(true);
  });

  it('le volcan reste fidèle au biome : les biomes existants gardent leur style', () => {
    expect(biomeStyle('banquise').tree).toBe('conifer');
    expect(biomeStyle('prairie').tree).toBe('round');
    expect(BIOMES.map((b) => b.id)).toContain('volcan');
  });
});
