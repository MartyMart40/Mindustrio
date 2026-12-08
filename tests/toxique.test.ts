// Marais toxique : place dans la campagne, terrain (vase, bulles, brouillard), vase, gaz, brouillard, Miasmes, déterminisme, sauvegarde, rendu pur.
import { describe, expect, it } from 'vitest';
import { BIOMES, BIOMES_BOUCLE, METEO, METEO_WARN, TOXIQUE, biomeOf } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules } from '../src/sim/scale';
import { createGame, tick } from '../src/sim/sim';
import { dansNuage, dureeNuage, etatBulle, porteeBrouillard, tickToxique } from '../src/sim/toxique';
import { brumeAt, bullesDuMorceau, ensureArea, generateChunk, planetTargets, terrainAt, terrainGrid, vaseAt } from '../src/sim/world';
import type { BulleGaz } from '../src/sim/world';
import type { GameState, Organ, Segment } from '../src/sim/types';
import { CHUNK, NodeKind, TPS, Terrain, tkey } from '../src/sim/types';
import { denseOf } from '../src/sim/dense';
import { tickWeather, weatherMult } from '../src/sim/weather';
import { regleLignes } from '../src/ui/regles';
import { forceMeteo, nombreParticules } from '../src/render/cielMath';
import { gainsMeteo } from '../src/ui/ambianceMath';
import { COULEURS } from '../src/ui/musique';
import { PROFILS_RYTHME, motifBiome } from '../src/ui/musiqueBiome';
import { DECORS } from '../src/ui/ambiance';
import { biomeStyle } from '../src/render/palette';
import { detailAnime, detailFixe } from '../src/render/ambiance';
import { ALPHA_BRUME, opaciteNuage, rayonNuage, teintesToxique } from '../src/render/toxique';
import { biomePlanete } from '../src/ui/galaxie';
import { planetesBac } from '../src/ui/bacUi';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const PLANETE = 13;
const SEED = 3;

/** Les bulles de gaz des morceaux de -4 à 3. */
function toutesLesBulles(seed = SEED, planete = PLANETE): BulleGaz[] {
  const out: BulleGaz[] = [];
  for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) for (const b of bullesDuMorceau(seed, planete, cx, cy)) out.push(b);
  return out;
}

/** Un état de marais toxique avec le monde chargé autour de (x, y). */
function monde(x: number, y: number): GameState {
  const s = createGame(SEED, { planet: PLANETE });
  ensureArea(s, x, y, 12);
  return s;
}

/** Un tic où la bulle `b` est en plein nuage (tic multiple de `ecart` pour que les dégâts tombent). */
function ticNuage(b: BulleGaz, apres = 10): number {
  const G = TOXIQUE.gaz;
  // (tick + decalage) % periode = apres, avec tick multiple de G.ecart
  let t = b.periode - b.decalage + apres;
  t += G.ecart * b.periode; // assez loin pour éviter les valeurs négatives
  while (t % G.ecart !== 0 || (t + b.decalage) % b.periode !== apres) t += b.periode;
  return t;
}

describe('marais toxique : place dans la campagne', () => {
  it('prend les planètes 13, 26... après la banquise (7) et le volcan (11) ; les douze premières ne changent pas', () => {
    const avant = ['prairie', 'marais', 'steppe', 'massif', 'jungle', 'cendres'];
    for (let n = 1; n <= 200; n++) {
      if (n % 7 === 0) expect(biomeOf(n).id).toBe('banquise');
      else if (n % 11 === 0) expect(biomeOf(n).id).toBe('volcan');
      else if (n % 13 === 0) expect(biomeOf(n).id).toBe('toxique');
      else if (n % 17 === 0) expect(biomeOf(n).id).toBe('cristal');
      else expect(biomeOf(n).id).toBe(avant[(n - 1) % 6]);
    }
    expect(biomeOf(91).id).toBe('banquise');
    expect(biomeOf(143).id).toBe('volcan');
    expect(BIOMES[BIOMES_BOUCLE + 2].id).toBe('toxique');
    // les planètes 1 et 2 (et toutes les autres, jusqu'à la 12) gardent leur biome et n'ont aucune règle de marais toxique
    expect(biomeOf(1).id).toBe('prairie');
    expect(biomeOf(2).id).toBe('marais');
    for (let n = 1; n <= 12; n++) {
      expect(biomeOf(n).regles?.vase).toBeUndefined();
      expect(biomeOf(n).regles?.brouillard).toBeUndefined();
    }
  });

  it('a une palette valide, des textes sans tiret long, ses règles et la météo Miasmes', () => {
    const b = biomeOf(PLANETE);
    expect(b.name).toBe('Marais toxique');
    for (const c of Object.values(b.palette)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(b.name + b.desc + (b.regles?.nom ?? '')).not.toMatch(TIRET);
    expect(b.regles).toMatchObject({ vase: true, brouillard: true, meteo: 'miasmes' });
    const l = regleLignes(b.regles);
    expect(l.some((t) => t.includes('Vase') && t.includes('30 %'))).toBe(true);
    expect(l.some((t) => t.includes('Brouillard'))).toBe(true);
    expect(l.some((t) => t.includes('Miasmes'))).toBe(true);
    expect(l.some((t) => t.includes('Bastions') && t.includes('15 %'))).toBe(true);
    for (const t of l) { expect(t).not.toMatch(TIRET); expect(t).not.toMatch(/NaN|undefined/); }
    expect(METEO.miasmes.name + METEO.miasmes.desc).not.toMatch(TIRET);
    expect(METEO.miasmes.duree).toBeGreaterThan(0);
  });

  it('se voit sur la carte galactique et dans le Bac à sable', () => {
    expect(biomePlanete(13)).toBe('toxique');
    expect(biomePlanete(26)).toBe('toxique');
    const p = planetesBac();
    expect(p.find((e) => e.n === 13)?.nom).toBe('13. Marais toxique');
    expect(p.find((e) => e.n === 26)?.nom).toBe('26. Marais toxique');
    expect(p.find((e) => e.n === 1)?.nom).toBe('1. Prairie');
    expect(createGame(1, { planet: 13, bac: { stade: 1 } }).planet).toBe(13);
  });

  it('a sa couleur de musique, son rythme, son ambiance sonore et son style de rendu', () => {
    expect(COULEURS.toxique).toBeDefined();
    expect(PROFILS_RYTHME.toxique).toBeDefined();
    expect(DECORS.toxique).toBeDefined();
    expect(motifBiome('toxique', 0, 0).length).toBeGreaterThan(0);
    expect(biomeStyle('toxique').tree).toBe('swamp');
    expect(biomeStyle('toxique').details.length).toBeGreaterThan(3);
    // lucioles de nuit et nénuphars
    const kinds = new Set<string>();
    for (let i = 0; i < 400; i++) { const k = detailAnime('toxique', 0, i / 400, false); if (k !== null) kinds.add(k); }
    expect(kinds.has('luciole')).toBe(true);
    expect(detailFixe('toxique', 2, 0.01)).toBe('nenuphar');
    expect(detailFixe('toxique', 0, 0.01)).toBeNull();
  });
});

describe('marais toxique : terrain', () => {
  it('a de l\'eau, de la roche, de la vase sur une part raisonnable du sol, et aucune vase près du point de chute', () => {
    let eau = 0, roche = 0, sol = 0, vase = 0, proche = 0;
    for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
      const c = generateChunk(SEED, cx, cy, PLANETE);
      for (let i = 0; i < c.terrain.length; i++) {
        const t = c.terrain[i];
        if (t === Terrain.Eau) eau++; else if (t === Terrain.Roche) roche++;
        else {
          sol++;
          const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
          if (vaseAt(SEED, PLANETE, x, y)) { vase++; if (x * x + y * y < 576) proche++; }
        }
      }
    }
    expect(eau).toBeGreaterThan(500);
    expect(roche).toBeGreaterThan(300);
    expect(vase / sol).toBeGreaterThan(0.15);
    expect(vase / sol).toBeLessThan(0.5);
    expect(proche).toBe(0);
  });

  it('la vase et le brouillard sont purs et propres au marais toxique', () => {
    for (let i = 0; i < 200; i++) {
      const x = (i * 37) % 160 - 80, y = (i * 53) % 160 - 80;
      expect(vaseAt(9, PLANETE, x, y)).toBe(vaseAt(9, PLANETE, x, y));
      expect(brumeAt(9, PLANETE, x, y)).toBe(brumeAt(9, PLANETE, x, y));
      for (const p of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
        expect(vaseAt(9, p, x, y)).toBe(false);
        expect(brumeAt(9, p, x, y)).toBe(0);
      }
    }
  });

  it('la génération est déterministe, et les planètes ordinaires n\'ont aucune bulle de gaz', () => {
    const a = generateChunk(SEED, 1, -2, PLANETE), b = generateChunk(SEED, 1, -2, PLANETE);
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(Array.from(a.nodeKind)).toEqual(Array.from(b.nodeKind));
    expect(Array.from(a.nodeAmount)).toEqual(Array.from(b.nodeAmount));
    for (const planet of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      for (let cy = -2; cy < 2; cy++) for (let cx = -2; cx < 2; cx++) expect(bullesDuMorceau(SEED, planet, cx, cy)).toHaveLength(0);
    }
  });

  it('les sites de conquête restent atteignables à pied malgré l\'eau', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = terrainGrid(seed, PLANETE);
      const sites = planetTargets(seed, PLANETE);
      expect(sites.length).toBeGreaterThan(0);
      for (const s of sites) expect(g.reach[(s.y + g.r) * g.size + s.x + g.r]).toBe(1);
    }
  });

  it('les arbres sont plus rares que dans le marais ordinaire (arbres morts) et le sol des bulles est nu', () => {
    const arbres = (planet: number): number => {
      let n = 0;
      for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
        const c = generateChunk(SEED, cx, cy, planet);
        for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i] === NodeKind.Arbre) n++;
      }
      return n;
    };
    expect(arbres(PLANETE)).toBeLessThan(arbres(2));
    expect(arbres(PLANETE)).toBeGreaterThan(100);
    for (const b of toutesLesBulles()) {
      const c = generateChunk(SEED, Math.floor(b.x / CHUNK), Math.floor(b.y / CHUNK), PLANETE);
      const i = (b.y - Math.floor(b.y / CHUNK) * CHUNK) * CHUNK + (b.x - Math.floor(b.x / CHUNK) * CHUNK);
      expect(c.terrain[i]).toBe(Terrain.Sol);
      expect(c.nodeKind[i]).toBe(NodeKind.Aucun);
    }
  });
});

describe('marais toxique : bulles de gaz', () => {
  it('sont nombreuses, posées sur de la vase de sol, jamais près du point de chute, avec une période propre', () => {
    const bulles = toutesLesBulles();
    expect(bulles.length).toBeGreaterThan(20);
    const G = TOXIQUE.gaz;
    for (const b of bulles) {
      expect(vaseAt(SEED, PLANETE, b.x, b.y)).toBe(true);
      expect(b.x * b.x + b.y * b.y).toBeGreaterThanOrEqual(G.distMin * G.distMin);
      expect(b.periode).toBeGreaterThanOrEqual(G.periode[0]);
      expect(b.periode).toBeLessThan(G.periode[1]);
      expect(b.decalage).toBeGreaterThanOrEqual(0);
      expect(b.decalage).toBeLessThan(b.periode);
    }
    expect(new Set(bulles.map((b) => b.periode)).size).toBeGreaterThan(10);
    expect(toutesLesBulles()).toEqual(bulles); // pur et mémorisé
    expect(toutesLesBulles(SEED + 1)).not.toEqual(bulles);
  });

  it('suivent le cycle repos, gonflement (1,5 s), nuage, et la phase se lit sur le tic', () => {
    const b = toutesLesBulles()[0];
    const nuage = TOXIQUE.gaz.nuage;
    const phases = new Set<string>();
    let gonfleDebut = -1;
    for (let t = 0; t < b.periode; t++) {
      const e = etatBulle(b, t + b.periode - b.decalage, nuage);
      phases.add(e.phase);
      if (e.phase === 'gonfle' && gonfleDebut < 0) gonfleDebut = t;
      expect(e.p).toBeGreaterThanOrEqual(0);
      expect(e.p).toBeLessThanOrEqual(1);
    }
    expect([...phases].sort()).toEqual(['gonfle', 'nuage', 'repos']);
    expect(etatBulle(b, b.periode - b.decalage, nuage).phase).toBe('nuage');
    expect(etatBulle(b, b.periode - b.decalage - 1, nuage).phase).toBe('gonfle');
    expect(etatBulle(b, b.periode - b.decalage + nuage, nuage).phase).toBe('repos');
    expect(etatBulle(b, 2 * b.periode - b.decalage - TOXIQUE.gaz.gonfle, nuage).phase).toBe('gonfle');
    expect(etatBulle(b, 2 * b.periode - b.decalage - TOXIQUE.gaz.gonfle - 1, nuage).phase).toBe('repos');
  });

  it('le nuage dure plus longtemps pendant les Miasmes', () => {
    const s = monde(0, 0);
    expect(dureeNuage(s)).toBe(TOXIQUE.gaz.nuage);
    s.tick = 1;
    s.weather = { kind: 'miasmes', until: 500, next: 2000 };
    expect(dureeNuage(s)).toBe(TOXIQUE.gaz.nuageMiasmes);
    s.tick = 500;
    expect(dureeNuage(s)).toBe(TOXIQUE.gaz.nuage);
    expect(TOXIQUE.gaz.nuageMiasmes).toBeGreaterThan(TOXIQUE.gaz.nuage);
  });
});

describe('marais toxique : le gaz', () => {
  function trouve(): { s: GameState; b: BulleGaz } {
    const b = toutesLesBulles().find((e) => Math.hypot(e.x, e.y) < 60) ?? toutesLesBulles()[0];
    const s = monde(b.x, b.y);
    return { s, b };
  }

  it('blesse légèrement les humains à pied dans le nuage, pas ceux qui sont loin, ni ceux qui volent', () => {
    const { s, b } = trouve();
    const dedans = spawnHuman(s, 'soldat', b.x + 0.5 + 1, b.y + 0.5);
    const vol = spawnHuman(s, 'drone', b.x + 0.5, b.y + 0.5 + 1);
    const loin = spawnHuman(s, 'soldat', b.x + 0.5 + TOXIQUE.gaz.rayon + 1.5, b.y + 0.5);
    const hp = [dedans.hp, vol.hp, loin.hp];
    s.tick = ticNuage(b);
    expect(dansNuage(s, b.x + 1.5, b.y + 0.5)).toBe(true);
    tickToxique(s);
    expect(dedans.hp).toBeCloseTo(hp[0] - TOXIQUE.gaz.humain, 6);
    expect(vol.hp).toBe(hp[1]);
    expect(loin.hp).toBe(hp[2]);
    // léger : un soldat survit à tout un nuage passé dedans (6 s)
    expect(TOXIQUE.gaz.humain * (TOXIQUE.gaz.nuage / TOXIQUE.gaz.ecart)).toBeLessThan(hp[0]);
    // entre deux impulsions : rien
    s.tick += 1;
    tickToxique(s);
    expect(dedans.hp).toBeCloseTo(hp[0] - TOXIQUE.gaz.humain, 6);
  });

  it('ne fait rien avant l\'éclatement ni après la fin du nuage', () => {
    const { s, b } = trouve();
    const h = spawnHuman(s, 'soldat', b.x + 0.5, b.y + 0.5);
    const hp = h.hp;
    for (const apres of [-TOXIQUE.gaz.gonfle - 5, -3, TOXIQUE.gaz.nuage + 15]) {
      s.tick = ticNuage(b, ((apres % b.periode) + b.periode) % b.periode);
      expect(dansNuage(s, b.x + 0.5, b.y + 0.5)).toBe(false);
      tickToxique(s);
      expect(h.hp).toBe(hp);
    }
  });

  it('la colonie y résiste : organes, tentacules et créatures ne perdent rien', () => {
    const { s, b } = trouve();
    const o: Organ = { id: 900, type: 'mycelium', x: b.x, y: b.y + 1, hp: 160, maxHp: 160, connected: true, cooldown: 0, building: 0 };
    s.organs.set(900, o); s.organAt.set(tkey(o.x, o.y), 900);
    const seg: Segment = { x: b.x + 1, y: b.y, parent: tkey(s.brain.x, s.brain.y), hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
    denseOf(s.segments).put(tkey(seg.x, seg.y), seg);
    const c = spawnCreature(s, 'rampant', b.x + 0.5, b.y + 0.5);
    const hc = c.hp;
    s.tick = ticNuage(b);
    tickToxique(s);
    expect(o.hp).toBe(160);
    expect(seg.hp).toBe(40);
    expect(c.hp).toBe(hc);
  });

  it('un assaut qui traverse le marais perd des soldats en partie (le gaz tue des blessés)', () => {
    const { s, b } = trouve();
    const h = spawnHuman(s, 'eclaireur', b.x + 0.5, b.y + 0.5);
    h.hp = 1;
    s.tick = ticNuage(b);
    tickToxique(s);
    expect(h.hp).toBeLessThanOrEqual(0);
  });

  it('émet un événement à l\'éclatement', () => {
    const { s, b } = trouve();
    s.tick = ticNuage(b, 0);
    s.events.length = 0;
    tickToxique(s);
    expect(s.events.some((e) => e.type === 'bulleGaz')).toBe(true);
  });

  it('ne fait rien hors marais toxique', () => {
    for (const planet of [1, 2, 7, 11]) {
      const s = createGame(SEED, { planet });
      ensureArea(s, 20, 20, 12);
      const h = spawnHuman(s, 'soldat', 20.5, 20.5);
      const hp = h.hp;
      for (let t = 0; t < 400; t++) { s.tick = t; tickToxique(s); }
      expect(h.hp).toBe(hp);
      expect(s.events.some((e) => e.type === 'bulleGaz')).toBe(false);
    }
  });
});

describe('marais toxique : la vase', () => {
  /** Une tuile de sol dont les huit voisines sont du sol, avec ou sans vase. */
  function tuile(state: GameState, vase: boolean): { x: number; y: number } {
    for (let r = 30; r < 120; r += 3) for (let a = 0; a < 360; a += 7) {
      const x = Math.round(Math.cos((a * Math.PI) / 180) * r), y = Math.round(Math.sin((a * Math.PI) / 180) * r);
      ensureArea(state, x, y, 6);
      let ok = true;
      for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (terrainAt(state, x + dx, y + dy) !== Terrain.Sol || vaseAt(SEED, PLANETE, x + dx, y + dy) !== vase) { ok = false; break; }
      }
      if (ok) return { x, y };
    }
    throw new Error('pas de tuile');
  }

  /** Distance parcourue en un tic d'un humain posé en (x, y). */
  function pas(vase: boolean, type: 'soldat' | 'eclaireur'): number {
    const s = createGame(SEED, { planet: PLANETE });
    const t = tuile(s, vase);
    const h = spawnHuman(s, type, t.x + 0.5, t.y + 0.5);
    h.retarget = 1000;
    const x0 = h.x, y0 = h.y;
    s.tick = 5;
    tickCombat(s);
    return Math.hypot(h.x - x0, h.y - y0);
  }

  it('ralentit les humains à pied : même tic, même type, moins de chemin sur la vase', () => {
    for (const type of ['soldat', 'eclaireur'] as const) {
      const sur = pas(true, type), hors = pas(false, type);
      expect(hors).toBeGreaterThan(0);
      expect(sur / hors).toBeGreaterThan(TOXIQUE.vase.humain - 0.06);
      expect(sur / hors).toBeLessThan(TOXIQUE.vase.humain + 0.06);
    }
  });

  it('ralentit un peu les créatures au sol, moins que les humains', () => {
    const dist = (vase: boolean): number => {
      const s = createGame(SEED, { planet: PLANETE });
      const t = tuile(s, vase);
      const h = spawnHuman(s, 'soldat', t.x + 0.5 + 12, t.y + 0.5);
      h.retarget = 1000; h.ttl = 100000;
      const c = spawnCreature(s, 'rampant', t.x + 0.5, t.y + 0.5);
      const x0 = c.x, y0 = c.y;
      for (let i = 0; i < 6; i++) { s.tick = 5 + i; tickCombat(s); }
      return Math.hypot(c.x - x0, c.y - y0);
    };
    const sur = dist(true), hors = dist(false);
    expect(hors).toBeGreaterThan(0.3);
    expect(sur).toBeLessThan(hors);
    expect(sur / hors).toBeGreaterThan(TOXIQUE.vase.creature - 0.08);
    expect(TOXIQUE.vase.creature).toBeGreaterThan(TOXIQUE.vase.humain);
  });

  it('les humains volants ne s\'enlisent pas', () => {
    const s = createGame(SEED, { planet: PLANETE });
    const t = tuile(s, true), u = tuile(s, false);
    const a = spawnHuman(s, 'drone', t.x + 0.5, t.y + 0.5), b = spawnHuman(s, 'drone', u.x + 0.5, u.y + 0.5);
    a.retarget = 1000; b.retarget = 1000;
    const a0 = Math.hypot(a.x, a.y), b0 = Math.hypot(b.x, b.y);
    s.tick = 5;
    tickCombat(s);
    // les deux se rapprochent du cerveau de la même distance (leur vitesse)
    const da = a0 - Math.hypot(a.x, a.y), db = b0 - Math.hypot(b.x, b.y);
    expect(Math.abs(da - db)).toBeLessThan(0.3);
  });
});

describe('marais toxique : le brouillard', () => {
  it('forme des nappes : de larges zones claires et des zones épaisses, jamais hors de [0, 1]', () => {
    let clair = 0, epais = 0, n = 0;
    for (let y = -120; y < 120; y += 3) for (let x = -120; x < 120; x += 3) {
      const d = brumeAt(SEED, PLANETE, x, y);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(1);
      n++;
      if (d === 0) clair++;
      if (d > 0.6) epais++;
    }
    expect(clair / n).toBeGreaterThan(0.3);
    expect(epais / n).toBeGreaterThan(0.03);
    expect(epais / n).toBeLessThan(0.4);
  });

  it('réduit la portée de tir des humains à pied, jusqu\'à la réduction prévue, et jamais ailleurs', () => {
    const s = createGame(SEED, { planet: PLANETE });
    let min = 1;
    for (let y = -120; y < 120; y += 2) for (let x = -120; x < 120; x += 2) {
      const f = porteeBrouillard(s, x, y);
      expect(f).toBeLessThanOrEqual(1);
      expect(f).toBeGreaterThanOrEqual(1 - TOXIQUE.brume.reduc - 1e-9);
      if (f < min) min = f;
    }
    expect(min).toBeLessThan(1 - TOXIQUE.brume.reduc * 0.9);
    const autre = createGame(SEED, { planet: 2 });
    for (let i = 0; i < 100; i++) expect(porteeBrouillard(autre, i * 3 - 150, i * 5 - 250)).toBe(1);
  });

  /** Un humain sur une tuile (clair ou épais) visant un organe à `d` tuiles : a-t-il tiré (son délai de rechargement est reparti) ? */
  function tire(epais: boolean, rapport: number): boolean {
    const s = createGame(SEED, { planet: PLANETE });
    let pos: { x: number; y: number } | null = null;
    for (let y = -90; y < 90 && pos === null; y += 2) for (let x = -90; x < 90; x += 2) {
      if (Math.hypot(x, y) < 40) continue;
      const d = brumeAt(SEED, PLANETE, x, y);
      if (epais ? d > 0.97 : d === 0) { pos = { x, y }; break; }
    }
    expect(pos).not.toBeNull();
    const p = pos as { x: number; y: number };
    ensureArea(s, p.x, p.y, 8);
    const h = spawnHuman(s, 'soldat', p.x + 0.5, p.y + 0.5);
    const f = porteeBrouillard(s, h.x, h.y);
    const portee = 4; // portée de base du soldat
    const o: Organ = { id: 901, type: 'mycelium', x: p.x + Math.round(portee * rapport * f), y: p.y, hp: 1e6, maxHp: 1e6, connected: true, cooldown: 0, building: 0 };
    s.organs.set(901, o); s.organAt.set(tkey(o.x, o.y), 901);
    h.target = { kind: 'organe', id: 901 };
    h.retarget = 1000; h.cooldown = 0; h.ttl = 100000;
    s.tick = 7;
    tickCombat(s);
    return h.cooldown > 0;
  }

  it('un humain dans une nappe épaisse ne tire pas à sa portée normale, mais tire à la portée réduite', () => {
    // en plein brouillard (réduction maximale) : cible placée à 80 % de sa portée normale, soit au-delà de la portée réduite
    expect(tire(true, 1 / (1 - TOXIQUE.brume.reduc) * 0.85)).toBe(false);
    expect(tire(true, 0.8)).toBe(true);
    // à l'air libre : portée normale
    expect(tire(false, 0.9)).toBe(true);
  });
});

describe('marais toxique : météo Miasmes', () => {
  it('est la météo du biome, annoncée à l\'avance, et réduit la vision des humains', () => {
    const s = createGame(SEED, { planet: PLANETE });
    expect(biomeRules(s).meteo).toBe('miasmes');
    const evts: string[] = [];
    for (let i = 1; i < 20 * 60 * TPS && !evts.includes('debut'); i++) {
      s.tick = i; s.events.length = 0; tickWeather(s);
      for (const e of s.events) if (e.type === 'meteo') evts.push(e.phase);
    }
    expect(evts).toEqual(['annonce', 'debut']);
    expect(weatherMult(s, 'vision')).toBe(0.6);
    expect(weatherMult(s, 'aggro')).toBeLessThan(1);
    expect(METEO.miasmes.pause[0]).toBeGreaterThan(METEO_WARN);
  });

  it('a un ciel, un son et des particules propres', () => {
    expect(nombreParticules('miasmes', 0, false, 1)).toBeGreaterThan(0);
    expect(nombreParticules('miasmes', 0, true, 1)).toBe(0);
    expect(forceMeteo(100, { until: 500, next: 1000 }, METEO.miasmes.duree, METEO_WARN)).not.toBeNull();
    const g = gainsMeteo('miasmes', 1);
    expect(g.grondement).toBeGreaterThan(0);
    expect(g.pluie).toBe(0);
  });
});

describe('marais toxique : équilibre', () => {
  it('les bastions sont plus solides, mais la planète reste jouable (la règle ne retire rien à la colonie)', () => {
    expect(biomeRules(createGame(SEED, { planet: PLANETE })).bastionHp).toBe(1.15);
    const r = biomeRules(createGame(SEED, { planet: PLANETE }));
    expect(r.growth).toBeUndefined();
    expect(r.fungus).toBeUndefined();
    expect(TOXIQUE.brume.reduc).toBeLessThanOrEqual(0.35);
    expect(TOXIQUE.vase.humain).toBeGreaterThanOrEqual(0.6);
    // un nuage ne tue pas un soldat (35 pv) qui le traverse en entier
    expect(TOXIQUE.gaz.humain * (TOXIQUE.gaz.nuageMiasmes / TOXIQUE.gaz.ecart)).toBeLessThan(35);
  });
});

describe('marais toxique : rendu pur', () => {
  it('le nuage se forme, tient puis se dissipe ; son rayon croît puis reste', () => {
    expect(opaciteNuage(0)).toBe(0);
    expect(opaciteNuage(1)).toBe(0);
    expect(opaciteNuage(0.3)).toBe(1);
    expect(opaciteNuage(0.06)).toBeCloseTo(0.5, 6);
    expect(opaciteNuage(0.9)).toBeLessThan(opaciteNuage(0.7));
    expect(rayonNuage(0)).toBe(0);
    expect(rayonNuage(0.25)).toBe(1);
    expect(rayonNuage(0.9)).toBe(1);
    expect(rayonNuage(0.1)).toBeLessThan(rayonNuage(0.2));
    expect(ALPHA_BRUME).toBeLessThan(0.4);
  });

  it('les teintes suivent le style et les modes de couleurs, sans rien de vide', () => {
    for (const st of ['classique', 'neon', 'encre']) for (const m of ['normales', 'daltonisme', 'contraste']) {
      const t = teintesToxique(st, m);
      for (const v of [t.brume, t.gaz, t.alerte]) expect(v).toMatch(/^\d+,\d+,\d+$/);
    }
    expect(teintesToxique('classique', 'daltonisme').alerte).toBe('255,255,255');
    expect(teintesToxique('classique', 'contraste').alerte).toBe('255,224,102');
    expect(teintesToxique('neon', 'normales').gaz).not.toBe(teintesToxique('encre', 'normales').gaz);
  });
});

describe('marais toxique : déterminisme et sauvegarde', () => {
  /** Un état de marais où une bulle éclate bientôt, avec des humains qui avancent dedans. */
  function partie(): GameState {
    const s = createGame(SEED, { planet: PLANETE });
    const b = toutesLesBulles().find((e) => Math.hypot(e.x, e.y) < 50) ?? toutesLesBulles()[0];
    ensureArea(s, b.x, b.y, 14);
    for (let i = 0; i < 6; i++) spawnHuman(s, 'soldat', b.x + 0.5 + (i - 3) * 0.7, b.y + 0.5 + (i % 2));
    return s;
  }
  const empreinte = (s: GameState): string => JSON.stringify([s.tick, Math.round(s.stock.biomasse * 1000), Math.round(s.brain.hp * 1000), [...s.humans.values()].map((h) => [Math.round(h.x * 1000), Math.round(h.y * 1000), Math.round(h.hp * 1000)])]);

  it('deux parties identiques restent identiques pendant trois minutes', () => {
    const a = partie(), b = partie();
    for (let i = 0; i < 3 * 60 * TPS; i++) { tick(a); tick(b); }
    expect(empreinte(a)).toBe(empreinte(b));
  });

  it('sauvegarde et rechargement en plein nuage : même planète, même monde, même suite', () => {
    const s = partie();
    for (let i = 0; i < 20 * TPS; i++) tick(s);
    const back = deserialize(serialize(s));
    expect(back.planet).toBe(PLANETE);
    expect(biomeRules(back).vase).toBe(true);
    ensureArea(back, 40, 40, 20);
    for (let y = 20; y < 60; y += 5) for (let x = 20; x < 60; x += 5) expect(terrainAt(back, x, y)).toBe(terrainAt(s, x, y));
    for (let i = 0; i < 4 * 60 * TPS; i++) { tick(s); tick(back); }
    expect(empreinte(back)).toBe(empreinte(s));
    expect(back.weather?.kind).toBe(s.weather?.kind);
  });

  it('une sauvegarde faite en Miasmes se recharge avec la météo en cours', () => {
    const s = createGame(SEED, { planet: PLANETE });
    s.tick = 1000;
    s.weather = { kind: 'miasmes', until: 1000 + METEO.miasmes.duree, next: 99999 };
    const back = deserialize(serialize(s));
    expect(back.weather?.kind).toBe('miasmes');
    back.tick = 1100;
    expect(dureeNuage(back)).toBe(TOXIQUE.gaz.nuageMiasmes);
  });
});
