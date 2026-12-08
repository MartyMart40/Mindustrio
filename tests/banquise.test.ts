// Banquise : place dans la campagne, terrain, glace, météo Blizzard, textes, sauvegarde.
import { describe, expect, it } from 'vitest';
import { BIOMES, BIOMES_BOUCLE, GLACE, METEO, METEO_WARN, biomeOf } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules } from '../src/sim/scale';
import { createGame } from '../src/sim/sim';
import { generateChunk, glaceAt, terrainAt } from '../src/sim/world';
import type { GameState } from '../src/sim/types';
import { CHUNK, TPS, Terrain } from '../src/sim/types';
import { tickWeather, weatherMult, weatherOn } from '../src/sim/weather';
import { regleLignes } from '../src/ui/regles';
import { forceMeteo, nombreFlocons, nombreParticules } from '../src/render/cielMath';
import { gainsMeteo } from '../src/ui/ambianceMath';
import { COULEURS } from '../src/ui/musique';
import { PROFILS_RYTHME } from '../src/ui/musiqueBiome';
import { Pas, PAS_CAP, VIE } from '../src/render/pas';
import { biomeStyle } from '../src/render/palette';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const PLANETE = 7;

describe('banquise : place dans la campagne', () => {
  it('prend les planètes 7, 14... et laisse toutes les autres sur leur ancien biome', () => {
    const avant = ['prairie', 'marais', 'steppe', 'massif', 'jungle', 'cendres'];
    for (let n = 1; n <= 60; n++) {
      if (n % 7 === 0) expect(biomeOf(n).id).toBe('banquise');
      else if (n % 11 === 0) expect(biomeOf(n).id).toBe('volcan');
      else if (n % 13 === 0) expect(biomeOf(n).id).toBe('toxique');
      else if (n % 17 === 0) expect(biomeOf(n).id).toBe('cristal');
      else expect(biomeOf(n).id).toBe(avant[(n - 1) % 6]);
    }
    expect(BIOMES[BIOMES_BOUCLE].id).toBe('banquise');
  });

  it('a une palette valide, des textes sans tiret long et une règle de froid', () => {
    const b = biomeOf(PLANETE);
    for (const c of Object.values(b.palette)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(b.name + b.desc + (b.regles?.nom ?? '')).not.toMatch(TIRET);
    expect(b.regles).toMatchObject({ froid: 0.7, glace: true, meteo: 'blizzard' });
    const l = regleLignes(b.regles);
    expect(l.some((t) => t.includes('Grand froid') && t.includes('30 %'))).toBe(true);
    expect(l.some((t) => t.includes('glace'))).toBe(true);
    expect(l.some((t) => t.includes('Blizzard'))).toBe(true);
    for (const t of l) { expect(t).not.toMatch(TIRET); expect(t).not.toMatch(/NaN|undefined/); }
  });
});

describe('banquise : terrain', () => {
  it('a des crevasses, des rochers, de la glace sur une part raisonnable du sol, et rien près du point de chute', () => {
    let eau = 0, roche = 0, sol = 0, glace = 0, proche = 0;
    for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
      const c = generateChunk(5, cx, cy, PLANETE);
      for (let i = 0; i < c.terrain.length; i++) {
        const t = c.terrain[i];
        if (t === Terrain.Eau) eau++; else if (t === Terrain.Roche) roche++;
        else {
          sol++;
          const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
          if (glaceAt(5, PLANETE, x, y)) { glace++; if (x * x + y * y < 576) proche++; }
        }
      }
    }
    expect(eau).toBeGreaterThan(500);
    expect(roche).toBeGreaterThan(500);
    expect(glace / sol).toBeGreaterThan(0.12);
    expect(glace / sol).toBeLessThan(0.5);
    expect(proche).toBe(0);
  });

  it('la glace est pure et propre à la banquise', () => {
    for (let i = 0; i < 200; i++) {
      const x = (i * 37) % 120 - 60, y = (i * 53) % 120 - 60;
      expect(glaceAt(9, PLANETE, x, y)).toBe(glaceAt(9, PLANETE, x, y));
      for (const p of [1, 2, 3, 4, 5, 6, 8]) expect(glaceAt(9, p, x, y)).toBe(false);
    }
  });

  it('les gisements sont plus riches que ceux de la prairie', () => {
    const minerai = (planet: number): number => {
      let s = 0;
      for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
        const c = generateChunk(5, cx, cy, planet);
        for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i] === 2 || c.nodeKind[i] === 3) s += c.nodeAmount[i];
      }
      return s;
    };
    expect(minerai(PLANETE)).toBeGreaterThan(minerai(1));
  });

  it('le monde est le même à chaque génération', () => {
    const a = generateChunk(3, 2, -1, PLANETE), b = generateChunk(3, 2, -1, PLANETE);
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(Array.from(a.nodeKind)).toEqual(Array.from(b.nodeKind));
  });
});

/** Cherche, à environ 30 tuiles du cerveau, une tuile de glace et une de neige dont les voisines sont du sol. */
function trouve(s: GameState, glace: boolean): { x: number; y: number } {
  for (let y = -30; y <= 30; y++) for (let x = 25; x <= 45; x++) {
    if (glaceAt(s.seed, s.planet, x, y) !== glace) continue;
    let ok = true;
    for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) {
      if (terrainAt(s, x + dx, y + dy) !== Terrain.Sol || glaceAt(s.seed, s.planet, x + dx, y + dy) !== glace) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('aucun emplacement');
}

describe('banquise : la glace fait glisser les humains', () => {
  const avance = (s: GameState, p: { x: number; y: number }, n: number): number => {
    const h = spawnHuman(s, 'soldat', p.x + 0.5, p.y + 0.5); h.hp = 1e9;
    const x0 = h.x, y0 = h.y;
    for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); }
    return Math.hypot(h.x - x0, h.y - y0);
  };
  it('un soldat file plus vite sur la glace que sur la neige', () => {
    const s = createGame(5, { planet: PLANETE });
    const glace = trouve(s, true), neige = trouve(s, false);
    const sur = avance(createGame(5, { planet: PLANETE }), glace, 12);
    const hors = avance(createGame(5, { planet: PLANETE }), neige, 12);
    expect(sur / hors).toBeGreaterThan(GLACE.vitesse - 0.15);
    expect(sur / hors).toBeLessThan(GLACE.vitesse + 0.15);
  });
  it('il rate une partie de ses tirs sur la glace, aucun sur la neige', () => {
    const rates = (glace: boolean): number => {
      const s = createGame(5, { planet: PLANETE });
      const p = trouve(s, glace);
      const h = spawnHuman(s, 'soldat', p.x + 0.5, p.y + 0.5); h.hp = 1e9;
      // une cible : un organe tout près
      s.organs.clear();
      const o = { id: s.nextId++, type: 'epine' as const, x: p.x + 1, y: p.y, hp: 1e9, maxHp: 1e9, connected: true, cooldown: 0, building: 0 };
      s.organs.set(o.id, o); s.organAt.set((o.x + 32768) * 65536 + (o.y + 32768), o.id);
      let tirs = 0, touches = 0;
      for (let i = 0; i < 4000; i++) {
        s.tick++; s.fx.length = 0;
        const hp = o.hp;
        tickCombat(s);
        h.x = p.x + 0.5; h.y = p.y + 0.5;
        if (s.fx.some((f) => f.kind === 'tir' && f.humain)) { tirs++; if (o.hp < hp) touches++; }
      }
      return tirs > 0 ? 1 - touches / tirs : -1;
    };
    const g = rates(true), n = rates(false);
    expect(n).toBeLessThan(0.05);
    expect(g).toBeGreaterThan(GLACE.rate - 0.15);
    expect(g).toBeLessThan(GLACE.rate + 0.15);
  });
});

describe('banquise : Blizzard', () => {
  it('dure 40 s, est annoncé 20 s avant, réduit la vision et ralentit les humains', () => {
    expect(METEO.blizzard.duree).toBe(40 * TPS);
    expect(METEO.blizzard.effets.vision).toBeLessThan(1);
    expect(METEO.blizzard.effets.humanSpeed).toBeLessThan(1);
    expect(METEO.blizzard.effets.aggro).toBeLessThan(1);
    expect(METEO.blizzard.name + METEO.blizzard.desc).not.toMatch(TIRET);
    const s = createGame(11, { planet: PLANETE });
    expect(biomeRules(s).meteo).toBe('blizzard');
    let annonce = -1, debut = -1, fin = -1;
    for (let i = 0; i < 12 * 60 * TPS && fin < 0; i++) {
      s.tick++; s.events.length = 0; tickWeather(s);
      for (const e of s.events) if (e.type === 'meteo') {
        if (e.phase === 'annonce') annonce = s.tick; else if (e.phase === 'debut') debut = s.tick; else fin = s.tick;
      }
      if (weatherOn(s)) expect(weatherMult(s, 'vision')).toBe(0.5); else expect(weatherMult(s, 'vision')).toBe(1);
    }
    expect(debut - annonce).toBe(METEO_WARN);
    expect(fin - debut).toBe(METEO.blizzard.duree);
  });

  it('sauvegarde aller-retour en plein blizzard', () => {
    const s = createGame(11, { planet: PLANETE });
    while (!weatherOn(s)) { s.tick++; tickWeather(s); }
    const copie = deserialize(serialize(s));
    expect(copie.planet).toBe(PLANETE);
    expect(copie.weather).toEqual(s.weather);
    expect(weatherMult(copie, 'humanSpeed')).toBe(0.8);
    expect(serialize(copie)).toBe(serialize(s));
  });

  it('même graine, même blizzard', () => {
    const joue = (): string => {
      const s = createGame(21, { planet: PLANETE });
      for (let i = 0; i < 9 * 60 * TPS; i++) { s.tick++; tickWeather(s); }
      return JSON.stringify(s.weather);
    };
    expect(joue()).toBe(joue());
  });
});

describe('banquise : rendu et son (logique pure)', () => {
  it('le ciel fournit une neige plafonnée, nulle en Effets réduits', () => {
    expect(nombreFlocons(0, true)).toBe(0);
    expect(nombreFlocons(0, false)).toBeGreaterThan(nombreFlocons(1, false));
    expect(nombreFlocons(1, false)).toBeGreaterThan(nombreFlocons(2, false));
    expect(nombreFlocons(0, false)).toBeLessThanOrEqual(80);
    expect(nombreParticules('blizzard', 0, true)).toBe(0);
    expect(nombreParticules('blizzard', 0, false, 1)).toBeGreaterThan(nombreParticules('blizzard', 2, false, 1));
    expect(nombreParticules('blizzard', 0, false, 1)).toBeLessThanOrEqual(160);
  });
  it('la force visible du blizzard monte et descend avec l\'épisode', () => {
    const w = { until: 1000 + METEO.blizzard.duree, next: 99999 };
    expect(forceMeteo(1000, w, METEO.blizzard.duree, METEO_WARN).force).toBe(0);
    expect(forceMeteo(1000 + 600, w, METEO.blizzard.duree, METEO_WARN).force).toBe(1);
  });
  it('le blizzard fait souffler le vent', () => {
    expect(gainsMeteo('blizzard', 1).vent).toBeGreaterThan(0.5);
    expect(gainsMeteo('blizzard', 0).vent).toBe(0);
  });
  it('la musique a son profil : gamme froide, rythme cristallin', () => {
    const c = COULEURS.banquise;
    expect(c.mode).toHaveLength(7);
    expect(c.penta).toHaveLength(5);
    expect(c.coupure).toBeGreaterThan(1);
    expect(c.racine).toBeGreaterThanOrEqual(30);
    expect(PROFILS_RYTHME.banquise.freq).toBeGreaterThan(1000);
  });
  it('le style de sol de la banquise est blanc et bleuté', () => {
    const st = biomeStyle('banquise');
    expect(st.accent[0]).toBeGreaterThan(230);
    expect(st.tone[2]).toBeGreaterThan(st.tone[0]);
    expect(st.tree).toBe('conifer');
  });
  it('les traces de pas : une par enjambée, plafonnées, effacées avec le temps', () => {
    const p = new Pas();
    for (let i = 0; i < 500; i++) p.note(1, i * 0.3, 0, 0, i * 0.1);
    let n = 0;
    const g = { fillStyle: '', globalAlpha: 1, beginPath() { /* rien */ }, ellipse() { n++; }, fill() { /* rien */ } } as unknown as CanvasRenderingContext2D;
    const vus = p.draw(g, -1e6, -1e6, 1e6, 1e6, 49.9, false);
    expect(vus).toBeGreaterThan(5);
    expect(vus).toBeLessThanOrEqual(PAS_CAP);
    expect(n).toBe(vus);
    expect(p.draw(g, -1e6, -1e6, 1e6, 1e6, 49.9 + VIE + 1, false)).toBe(0);
  });
});
