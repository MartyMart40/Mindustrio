// Caverne de cristal : place dans la campagne, terrain (grappes), résonance, colonie épargnée, déterminisme, sauvegarde, rendu pur.
import { describe, expect, it } from 'vitest';
import { BIOMES, BIOMES_BOUCLE, CRISTAL, biomeOf } from '../src/content/content';
import { spawnCreature, spawnHuman } from '../src/sim/combat';
import { eclatAuTic, etatGrappe, grappesChargees, tickCristal } from '../src/sim/cristal';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules } from '../src/sim/scale';
import { createGame, tick } from '../src/sim/sim';
import { ensureArea, generateChunk, grappesDuMorceau, planetTargets, terrainAt, terrainGrid } from '../src/sim/world';
import type { Grappe } from '../src/sim/world';
import type { GameState, Organ, Segment } from '../src/sim/types';
import { CHUNK, NodeKind, TPS, Terrain, tkey } from '../src/sim/types';
import { denseOf } from '../src/sim/dense';
import { regleLignes } from '../src/ui/regles';
import { COULEURS } from '../src/ui/musique';
import { PROFILS_RYTHME, motifBiome } from '../src/ui/musiqueBiome';
import { DECORS } from '../src/ui/ambiance';
import { biomeStyle } from '../src/render/palette';
import { detailAnime } from '../src/render/ambiance';
import { etatBiome, nouvelEtatBiome, eclatCaveEn, ECLATS_MAX } from '../src/render/ambianceBiomeMath';
import { cristauxDeLaGrappe, opaciteEcho, rayonEcho, teintesCristal } from '../src/render/cristal';
import { biomePlanete } from '../src/ui/galaxie';
import { planetesBac } from '../src/ui/bacUi';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const PLANETE = 17;
const SEED = 3;

/** Les grappes des morceaux de -4 à 3. */
function toutesLesGrappes(seed = SEED, planete = PLANETE): Grappe[] {
  const out: Grappe[] = [];
  for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) for (const g of grappesDuMorceau(seed, planete, cx, cy)) out.push(g);
  return out;
}

/** Un état de caverne avec le monde chargé autour de (x, y). */
function monde(x: number, y: number): GameState {
  const s = createGame(SEED, { planet: PLANETE });
  ensureArea(s, x, y, 12);
  return s;
}

/** Un tic où la grappe libère son éclat. */
function ticEclat(g: Grappe, tour = 3): number {
  return g.periode * tour - g.decalage;
}

describe('caverne de cristal : place dans la campagne', () => {
  it('prend les planètes 17, 34... après la banquise, le volcan et le marais toxique ; les autres ne changent pas', () => {
    const avant = ['prairie', 'marais', 'steppe', 'massif', 'jungle', 'cendres'];
    for (let n = 1; n <= 400; n++) {
      if (n % 7 === 0) expect(biomeOf(n).id).toBe('banquise');
      else if (n % 11 === 0) expect(biomeOf(n).id).toBe('volcan');
      else if (n % 13 === 0) expect(biomeOf(n).id).toBe('toxique');
      else if (n % 17 === 0) expect(biomeOf(n).id).toBe('cristal');
      else expect(biomeOf(n).id).toBe(avant[(n - 1) % 6]);
    }
    expect(biomeOf(17).id).toBe('cristal');
    expect(biomeOf(34).id).toBe('cristal');
    expect(biomeOf(119).id).toBe('banquise');
    expect(biomeOf(187).id).toBe('volcan');
    expect(biomeOf(221).id).toBe('toxique');
    expect(BIOMES[BIOMES_BOUCLE + 3].id).toBe('cristal');
    for (let n = 1; n <= 16; n++) expect(biomeOf(n).regles?.resonance).toBeUndefined();
    expect(biomeOf(1).id).toBe('prairie');
    expect(biomeOf(2).id).toBe('marais');
  });

  it('a une palette valide, des textes sans tiret long et sa règle dans la liste des règles', () => {
    const b = biomeOf(PLANETE);
    expect(b.name).toBe('Caverne de cristal');
    for (const c of Object.values(b.palette)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(b.name + b.desc + (b.regles?.nom ?? '')).not.toMatch(TIRET);
    expect(b.regles).toMatchObject({ resonance: true, nom: 'Résonance' });
    const l = regleLignes(b.regles);
    expect(l.some((t) => t.includes('Résonance') && t.includes(String(CRISTAL.grappe.humain)))).toBe(true);
    for (const t of l) { expect(t).not.toMatch(TIRET); expect(t).not.toMatch(/NaN|undefined/); }
  });

  it('se voit sur la carte galactique et dans le Bac à sable', () => {
    expect(biomePlanete(17)).toBe('cristal');
    expect(biomePlanete(34)).toBe('cristal');
    const p = planetesBac();
    expect(p.find((e) => e.n === 17)?.nom).toBe('17. Caverne de cristal');
    expect(p.find((e) => e.n === 16)?.nom).toBe('16. ' + biomeOf(16).name);
    const s = createGame(1, { planet: 17, bac: { stade: 1 } });
    expect(s.planet).toBe(17);
    expect(biomeRules(s).resonance).toBe(true);
  });

  it('a sa couleur de musique, son rythme, son ambiance sonore, son style de rendu et son ambiance de ciel', () => {
    expect(COULEURS.cristal).toBeDefined();
    expect(PROFILS_RYTHME.cristal).toBeDefined();
    expect(DECORS.cristal).toBeDefined();
    expect(motifBiome('cristal', 0, 0).length).toBeGreaterThan(0);
    expect(biomeStyle('cristal').tree).toBe('fungus');
    expect(biomeStyle('cristal').details.some((d) => d.kind === 'shard')).toBe(true);
    const kinds = new Set<string>();
    for (let i = 0; i < 400; i++) { const k = detailAnime('cristal', 0, i / 400, false); if (k !== null) kinds.add(k); }
    expect(kinds.has('scintille')).toBe(true);
    // ambiance de ciel : voile et poussière de jour comme de nuit, coupés ailleurs
    for (const nuit of [0, 1]) {
      const e = etatBiome({ biome: 'cristal', nuit, couvert: 0, meteo: undefined, meteoForce: 0, contraste: false }, 1, nouvelEtatBiome());
      expect(e.voileCave).toBeGreaterThan(0.5);
      expect(e.eclatsCave).toBeGreaterThan(0.5);
      expect(e.actif).toBe(true);
    }
    const prairie = etatBiome({ biome: 'prairie', nuit: 0, couvert: 0, meteo: undefined, meteoForce: 0, contraste: false }, 1, nouvelEtatBiome());
    expect(prairie.voileCave).toBe(0);
    expect(prairie.eclatsCave).toBe(0);
    const o = new Float32Array(4);
    for (let i = 0; i < ECLATS_MAX; i++) {
      eclatCaveEn(i, 12.5, 800, 450, o);
      expect(o[0]).toBeGreaterThanOrEqual(0); expect(o[0]).toBeLessThan(800);
      expect(o[1]).toBeGreaterThanOrEqual(0); expect(o[1]).toBeLessThan(450);
      expect(o[2]).toBeGreaterThanOrEqual(0); expect(o[2]).toBeLessThanOrEqual(1);
    }
  });
});

describe('caverne de cristal : terrain', () => {
  it('a de l\'eau, de la roche, du sol et des arbres (champignons) en quantité raisonnable', () => {
    let eau = 0, roche = 0, sol = 0, arbres = 0;
    for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) {
      const c = generateChunk(SEED, cx, cy, PLANETE);
      for (let i = 0; i < c.terrain.length; i++) {
        const t = c.terrain[i];
        if (t === Terrain.Eau) eau++; else if (t === Terrain.Roche) roche++; else sol++;
        if (c.nodeKind[i] === NodeKind.Arbre) arbres++;
      }
    }
    expect(eau).toBeGreaterThan(300);
    expect(roche).toBeGreaterThan(1000);
    expect(sol).toBeGreaterThan(roche);
    expect(arbres).toBeGreaterThan(150);
  });

  it('la génération est déterministe, et les planètes ordinaires n\'ont aucune grappe', () => {
    const a = generateChunk(SEED, 1, -2, PLANETE), b = generateChunk(SEED, 1, -2, PLANETE);
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(Array.from(a.nodeKind)).toEqual(Array.from(b.nodeKind));
    expect(Array.from(a.nodeAmount)).toEqual(Array.from(b.nodeAmount));
    for (let planet = 1; planet <= 16; planet++) {
      for (let cy = -2; cy < 2; cy++) for (let cx = -2; cx < 2; cx++) expect(grappesDuMorceau(SEED, planet, cx, cy)).toHaveLength(0);
    }
  });

  it('les sites de conquête restent atteignables à pied', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = terrainGrid(seed, PLANETE);
      const sites = planetTargets(seed, PLANETE);
      expect(sites.length).toBeGreaterThan(0);
      for (const s of sites) expect(g.reach[(s.y + g.r) * g.size + s.x + g.r]).toBe(1);
    }
  });

  it('les grappes sont nombreuses, sur du sol nu, dans leur morceau, loin du point de chute, avec une période propre', () => {
    const grappes = toutesLesGrappes();
    expect(grappes.length).toBeGreaterThan(30);
    const G = CRISTAL.grappe;
    for (const g of grappes) {
      expect(g.x * g.x + g.y * g.y).toBeGreaterThanOrEqual(G.distMin * G.distMin);
      expect(g.periode).toBeGreaterThanOrEqual(G.periode[0]);
      expect(g.periode).toBeLessThan(G.periode[1]);
      expect(g.decalage).toBeGreaterThanOrEqual(0);
      expect(g.decalage).toBeLessThan(g.periode);
      const cx = Math.floor(g.x / CHUNK), cy = Math.floor(g.y / CHUNK);
      expect(grappesDuMorceau(SEED, PLANETE, cx, cy)).toContain(g);
      const lx = g.x - cx * CHUNK, ly = g.y - cy * CHUNK;
      expect(lx).toBeGreaterThanOrEqual(2); expect(lx).toBeLessThanOrEqual(CHUNK - 3);
      expect(ly).toBeGreaterThanOrEqual(3); expect(ly).toBeLessThanOrEqual(CHUNK - 3);
      const c = generateChunk(SEED, cx, cy, PLANETE);
      expect(c.terrain[ly * CHUNK + lx]).toBe(Terrain.Sol);
      expect(c.nodeKind[ly * CHUNK + lx]).toBe(NodeKind.Aucun);
    }
    expect(new Set(grappes.map((g) => g.periode)).size).toBeGreaterThan(10);
    expect(toutesLesGrappes()).toEqual(grappes); // pur et mémorisé
    expect(toutesLesGrappes(SEED + 1)).not.toEqual(grappes);
  });
});

describe('caverne de cristal : résonance', () => {
  function trouve(): { s: GameState; g: Grappe } {
    const g = toutesLesGrappes().find((e) => Math.hypot(e.x, e.y) < 60) ?? toutesLesGrappes()[0];
    const s = monde(g.x, g.y);
    return { s, g };
  }

  it('suit le cycle repos, charge, éclat, et la phase se lit sur le tic', () => {
    const g = toutesLesGrappes()[0];
    const C = CRISTAL.grappe;
    const phases = new Set<string>();
    for (let t = 0; t < g.periode; t++) {
      const e = etatGrappe(g, t + g.periode - g.decalage);
      phases.add(e.phase);
      expect(e.p).toBeGreaterThanOrEqual(0);
      expect(e.p).toBeLessThanOrEqual(1);
    }
    expect([...phases].sort()).toEqual(['charge', 'echo', 'repos']);
    const t0 = ticEclat(g);
    expect(eclatAuTic(g, t0)).toBe(true);
    expect(eclatAuTic(g, t0 + 1)).toBe(false);
    expect(etatGrappe(g, t0).phase).toBe('echo');
    expect(etatGrappe(g, t0 - 1).phase).toBe('charge');
    expect(etatGrappe(g, t0 - C.charge).phase).toBe('charge');
    expect(etatGrappe(g, t0 - C.charge - 1).phase).toBe('repos');
    expect(etatGrappe(g, t0 + C.echo).phase).toBe('repos');
  });

  it('blesse d\'un coup les humains à pied dans le rayon, pas ceux qui sont loin, ni ceux qui volent', () => {
    const { s, g } = trouve();
    const C = CRISTAL.grappe;
    const dedans = spawnHuman(s, 'soldat', g.x + 0.5 + 1, g.y + 0.5);
    const bord = spawnHuman(s, 'soldat', g.x + 0.5, g.y + 0.5 + C.rayon - 0.1);
    const vol = spawnHuman(s, 'drone', g.x + 0.5, g.y + 0.5 + 1);
    const loin = spawnHuman(s, 'soldat', g.x + 0.5 + C.rayon + 1.5, g.y + 0.5);
    const hp = [dedans.hp, bord.hp, vol.hp, loin.hp];
    s.tick = ticEclat(g);
    s.events.length = 0;
    tickCristal(s);
    expect(dedans.hp).toBeCloseTo(hp[0] - C.humain, 6);
    expect(bord.hp).toBeCloseTo(hp[1] - C.humain, 6);
    expect(vol.hp).toBe(hp[2]);
    expect(loin.hp).toBe(hp[3]);
    expect(s.events.filter((e) => e.type === 'eclatCristal').length).toBeGreaterThanOrEqual(1);
    // un seul éclat par période : le tic suivant ne fait rien
    s.tick += 1;
    tickCristal(s);
    expect(dedans.hp).toBeCloseTo(hp[0] - C.humain, 6);
    // le coup tue un blessé
    const faible = spawnHuman(s, 'eclaireur', g.x + 0.5, g.y + 0.5);
    faible.hp = 1;
    s.tick = ticEclat(g, 5);
    tickCristal(s);
    expect(faible.hp).toBeLessThanOrEqual(0);
  });

  it('compte les humains tués par l\'éclat (haut fait), pas les blessés ; le compteur survit à la sauvegarde', () => {
    const { s, g } = trouve();
    expect(s.cristalTues).toBeUndefined();
    const fort = spawnHuman(s, 'soldat', g.x + 0.5, g.y + 0.5);
    fort.hp = fort.maxHp = 1e6;
    const faible = spawnHuman(s, 'eclaireur', g.x + 0.5 + 1, g.y + 0.5);
    faible.hp = 1;
    s.tick = ticEclat(g);
    tickCristal(s);
    expect(s.cristalTues).toBe(1);
    s.cristalTues = 5;
    expect(deserialize(serialize(s)).cristalTues).toBe(5);
    expect(deserialize(serialize(trouve().s)).cristalTues).toBeUndefined();
    expect(deserialize(serialize(s).replace('"cristalTues":5', '"cristalTues":-2')).cristalTues).toBeUndefined();
  });

  it('ne fait rien entre deux éclats', () => {
    const { s, g } = trouve();
    const h = spawnHuman(s, 'soldat', g.x + 0.5, g.y + 0.5);
    const hp = h.hp;
    for (const d of [1, 5, 40, g.periode - 3]) {
      s.tick = ticEclat(g) + d;
      tickCristal(s);
      expect(h.hp).toBe(hp);
    }
  });

  it('la colonie y résiste : organes, tentacules et créatures ne perdent rien', () => {
    const { s, g } = trouve();
    const o: Organ = { id: 900, type: 'mycelium', x: g.x, y: g.y + 1, hp: 160, maxHp: 160, connected: true, cooldown: 0, building: 0 };
    s.organs.set(900, o); s.organAt.set(tkey(o.x, o.y), 900);
    const seg: Segment = { x: g.x + 1, y: g.y, parent: tkey(s.brain.x, s.brain.y), hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
    denseOf(s.segments).put(tkey(seg.x, seg.y), seg);
    const c = spawnCreature(s, 'rampant', g.x + 0.5, g.y + 0.5);
    const hc = c.hp;
    s.tick = ticEclat(g);
    tickCristal(s);
    expect(o.hp).toBe(160);
    expect(seg.hp).toBe(40);
    expect(c.hp).toBe(hc);
  });

  it('les grappes chargées sont celles des morceaux du monde chargé', () => {
    const { s, g } = trouve();
    expect(grappesChargees(s)).toContain(g);
    expect(grappesChargees(s).length).toBeGreaterThan(0);
  });

  it('ne fait rien hors caverne de cristal', () => {
    for (const planet of [1, 2, 7, 11, 13, 16, 18]) {
      const s = createGame(SEED, { planet });
      ensureArea(s, 20, 20, 12);
      const h = spawnHuman(s, 'soldat', 20.5, 20.5);
      const hp = h.hp;
      for (let t = 0; t < 600; t++) { s.tick = t; tickCristal(s); }
      expect(h.hp).toBe(hp);
      expect(s.events.some((e) => e.type === 'eclatCristal')).toBe(false);
    }
  });
});

describe('caverne de cristal : équilibre', () => {
  it('les bastions sont plus solides et la règle ne retire rien à la colonie', () => {
    const r = biomeRules(createGame(SEED, { planet: PLANETE }));
    expect(r.bastionHp).toBe(1.1);
    expect(r.growth).toBeUndefined();
    expect(r.fungus).toBeUndefined();
    expect(r.humanSpeed).toBeUndefined();
    // un éclat blesse sans tuer un soldat sain (35 pv, avant l'échelle de planète) ni un fantassin ordinaire
    expect(CRISTAL.grappe.humain).toBeLessThan(35);
    expect(CRISTAL.grappe.charge).toBeGreaterThanOrEqual(TPS);
  });
});

describe('caverne de cristal : rendu pur', () => {
  it('les grappes ont de grands cristaux au centre, plus petits autour, et la forme ne dépend que de la graine', () => {
    const a = cristauxDeLaGrappe(1234), b = cristauxDeLaGrappe(1234);
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(cristauxDeLaGrappe(1234, 3)).toHaveLength(3);
    expect(cristauxDeLaGrappe(1235)).not.toEqual(a);
    const grand = Math.max(...a.map((c) => c.h));
    expect(grand).toBeGreaterThan(1.5);
    for (const c of a) { expect(c.h).toBeGreaterThan(0.5); expect(c.w).toBeGreaterThan(0.1); }
    // du fond vers l'avant
    for (let i = 1; i < a.length; i++) expect(a[i].dy).toBeGreaterThanOrEqual(a[i - 1].dy);
  });

  it('l\'écho s\'allume vite, s\'éteint doucement ; l\'onde part vite puis s\'étale', () => {
    expect(opaciteEcho(0)).toBe(0);
    expect(opaciteEcho(1)).toBe(0);
    expect(opaciteEcho(0.15)).toBeCloseTo(1, 6);
    expect(opaciteEcho(0.9)).toBeLessThan(opaciteEcho(0.5));
    expect(rayonEcho(0)).toBe(0);
    expect(rayonEcho(0.5)).toBe(1);
    expect(rayonEcho(1)).toBe(1);
    expect(rayonEcho(0.1)).toBeLessThan(rayonEcho(0.3));
  });

  it('les teintes suivent le style et les modes de couleurs, sans rien de vide', () => {
    for (const st of ['classique', 'neon', 'encre']) for (const m of ['normales', 'daltonisme', 'contraste']) {
      const t = teintesCristal(st, m);
      for (const v of [t.halo, t.charge, t.onde, t.encre]) expect(v).toMatch(/^\d+,\d+,\d+$/);
    }
    expect(teintesCristal('classique', 'daltonisme').charge).toBe('255,255,255');
    expect(teintesCristal('classique', 'contraste').onde).toBe('255,224,102');
    expect(teintesCristal('neon', 'normales').charge).not.toBe(teintesCristal('encre', 'normales').charge);
  });
});

describe('caverne de cristal : déterminisme et sauvegarde', () => {
  /** Un état de caverne où une grappe éclate bientôt, avec des humains qui avancent dedans. */
  function partie(): GameState {
    const s = createGame(SEED, { planet: PLANETE });
    const g = toutesLesGrappes().find((e) => Math.hypot(e.x, e.y) < 50) ?? toutesLesGrappes()[0];
    ensureArea(s, g.x, g.y, 14);
    for (let i = 0; i < 6; i++) spawnHuman(s, 'soldat', g.x + 0.5 + (i - 3) * 0.7, g.y + 0.5 + (i % 2));
    return s;
  }
  const empreinte = (s: GameState): string => JSON.stringify([s.tick, Math.round(s.stock.biomasse * 1000), Math.round(s.brain.hp * 1000), [...s.humans.values()].map((h) => [Math.round(h.x * 1000), Math.round(h.y * 1000), Math.round(h.hp * 1000)])]);

  it('deux parties identiques restent identiques pendant trois minutes', () => {
    const a = partie(), b = partie();
    for (let i = 0; i < 3 * 60 * TPS; i++) { tick(a); tick(b); }
    expect(empreinte(a)).toBe(empreinte(b));
  });

  it('sauvegarde et rechargement : même planète, même monde, même suite', () => {
    const s = partie();
    for (let i = 0; i < 20 * TPS; i++) tick(s);
    const back = deserialize(serialize(s));
    expect(back.planet).toBe(PLANETE);
    expect(biomeRules(back).resonance).toBe(true);
    ensureArea(back, 40, 40, 20);
    for (let y = 20; y < 60; y += 5) for (let x = 20; x < 60; x += 5) expect(terrainAt(back, x, y)).toBe(terrainAt(s, x, y));
    for (let i = 0; i < 2 * 60 * TPS; i++) { tick(s); tick(back); }
    expect(empreinte(back)).toBe(empreinte(s));
  });
});
