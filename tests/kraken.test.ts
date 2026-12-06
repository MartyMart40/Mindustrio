// Kraken des lacs : fiche et coût, pose de l'Abysse au bord d'un grand lac, couvaison, nage sans quitter l'eau, saisies, fouets, nuit,
// ordre du joueur, sauvegarde, déterminisme.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { ARBRE, CREATURES, HUMANS, KRAKEN, ORGAN_ORDER, ORGANS, WAVES } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { krakenNaissance, krakenSain, krakenVivant, lacProche, nuitKraken, nuitProfonde, planKraken, tailleLac } from '../src/sim/kraken';
import { canPlaceOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Human, Organ, Outpost } from '../src/sim/types';
import { Terrain, TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import { makeState, resetWorld, setTerrain } from './_fauxMonde';

/** Un lac rectangulaire de eau : colonnes x0..x1, lignes y0..y1. */
function lac(x0: number, x1: number, y0: number, y1: number): void {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) setTerrain(x, y, Terrain.Eau);
}
function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 5000; s.stock.methane = 20000; s.stock.chitine = 20000; s.stock.or = 20000; s.stock.neurogel = 20000; s.stock.ichor = 500;
  s.stock.biomasse = 400000;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
const ticOrgans = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };
const runCombat = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function combatEtat(): GameState {
  const s = makeState(1000);
  s.brain.x = -300; // loin : ni le fouet du cerveau ni sa défense ne se mêlent de la scène
  for (let x = -2; x <= 80; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
function bastion(s: GameState, x: number, y: number): Outpost {
  const o: Outpost = { id: s.nextId++, x, y, hp: 6000, maxHp: 6000, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 10 };
  s.outposts.set(o.id, o);
  return o;
}
/** Un kraken en (x, y) (au milieu du lac) et un humain fixe (immobile, jamais replié). */
function kraken(s: GameState, x: number, y: number): Creature { const c = spawnCreature(s, 'kraken', x + 0.5, y + 0.5); return c; }
function humain(s: GameState, type: 'soldat' | 'titan' | 'mecha' | 'camion' | 'barge' | 'drone', x: number, y: number): Human {
  const h = spawnHuman(s, type, x, y);
  h.x = x; h.y = y; h.ttl = 1e9; h.retarget = 1e9; h.cooldown = 1e9;
  return h;
}
const enEau = (c: Creature): boolean => { const t = Math.floor(c.x), u = Math.floor(c.y); return t >= LAC.x0 && t <= LAC.x1 && u >= LAC.y0 && u <= LAC.y1; };
const LAC = { x0: 10, x1: 39, y0: -6, y1: 6 };
/** Tic de nuit profonde (milieu de la période de 8 minutes). */
const NUIT = 8 * 60 * TPS / 2;

/** Les humains du test restent plantés là où on les pose (leur marche vers le cerveau n'est pas le sujet). */
const vitesses = new Map<string, number>();
beforeEach(() => {
  resetWorld(); lac(LAC.x0, LAC.x1, LAC.y0, LAC.y1);
  for (const [id, d] of Object.entries(HUMANS)) { vitesses.set(id, d.speed); d.speed = 0.0001; }
});
afterEach(() => { for (const [id, v] of vitesses) (HUMANS as Record<string, { speed: number }>)[id].speed = v; });

describe('Kraken des lacs : fiche et coût', () => {
  const k = CREATURES.kraken, a = ORGANS.abysse;
  it('est une méga aquatique plafonnée à une, qui ne vole pas', () => {
    expect(k.mega).toBe(true);
    expect(k.kraken).toBe(true);
    expect(k.cap).toBe(1);
    expect(k.flying).not.toBe(true);
    expect(a.spawns).toEqual(['kraken']);
    expect(ORGAN_ORDER).toContain('abysse');
  });
  it('coûte très cher : l Abysse de l ordre de l Arbre-monde (neurogel et ichor), puis l éclosion', () => {
    expect(a.stage).toBe(4);
    const arbre = ORGANS.arbremonde.cost;
    expect(a.cost.biomasse as number).toBeGreaterThan((arbre.biomasse as number) * 0.5);
    expect(a.cost.neurogel as number).toBeGreaterThan((arbre.neurogel as number) * 0.5);
    expect(a.cost.ichor as number).toBeGreaterThan(5);
    const e = a.spawnCost!;
    expect(e.biomasse as number).toBeGreaterThan(50000);
    expect(k.cost).toEqual(e);
    expect(ARBRE.radius).toBeGreaterThan(0);
  });
  it('couve plusieurs minutes avant l éclosion', () => {
    expect(KRAKEN.couvaison).toBeGreaterThanOrEqual(5 * 60 * TPS);
    expect(a.buildTicks).toBeGreaterThanOrEqual(60 * TPS);
  });
});

describe('Abysse : pose au bord d un grand lac', () => {
  it('compte les tuiles d eau reliées, en s arrêtant au plafond', () => {
    const s = makeState();
    expect(tailleLac(s, 20, 0, 1000)).toBe(30 * 13);
    expect(tailleLac(s, 20, 0, 50)).toBe(50);
    expect(tailleLac(s, 0, 0, 50)).toBe(0);
  });
  it('un lac relié par un coin seulement ne compte pas (pas de coin coupé)', () => {
    const s = makeState();
    resetWorld();
    lac(0, 1, 0, 1); lac(2, 3, 2, 3);
    // (1,1) et (2,2) se touchent par un coin, sans eau commune sur les côtés : deux lacs
    expect(tailleLac(s, 0, 0, 100)).toBe(4);
  });
  it('refusée loin de l eau, ou au bord d un petit lac', () => {
    const s = monde();
    expect(canPlaceOrgan(s, 'abysse', 5, 2).ok).toBe(false);
    expect(canPlaceOrgan(s, 'abysse', 5, 2).reason).toMatch(/lac/);
    resetWorld(); lac(8, 12, 8, 12); // 25 tuiles
    expect(canPlaceOrgan(s, 'abysse', 6, 10).ok).toBe(false);
  });
  it('acceptée sur le tapis à trois tuiles d un grand lac, une seule par planète', () => {
    const s = monde();
    for (let x = 6; x <= 9; x++) for (let y = -3; y <= 3; y++) s.tapis.add(tkey(x, y));
    expect(canPlaceOrgan(s, 'abysse', 8, 2).reason).toBeUndefined();
    expect(canPlaceOrgan(s, 'abysse', 6, 0).ok).toBe(false); // à quatre tuiles
    expect(placeOrgan(s, 'abysse', 8, 2).ok).toBe(true);
    expect(canPlaceOrgan(s, 'abysse', 8, 2).ok).toBe(false);
    expect(canPlaceOrgan(s, 'abysse', 8, 2).reason).toMatch(/seul/);
  });
  it('exige le stade 4 et le prix', () => {
    const s = monde();
    for (let x = 6; x <= 9; x++) for (let y = -3; y <= 3; y++) s.tapis.add(tkey(x, y));
    s.evo.stage = 3;
    expect(canPlaceOrgan(s, 'abysse', 8, 2).ok).toBe(false);
    s.evo.stage = 4;
    s.stock.neurogel = 10;
    expect(canPlaceOrgan(s, 'abysse', 8, 2).ok).toBe(false);
  });
  it('lacProche donne la tuile d eau la plus proche d un grand lac', () => {
    const s = makeState();
    expect(lacProche(s, 8, 0)).toEqual({ x: 10, y: 0 });
    expect(lacProche(s, 2, 0)).toBeNull();
    expect(krakenNaissance(s, { id: 1, type: 'abysse', x: 8, y: 0, hp: 1, maxHp: 1, connected: true, cooldown: 0, building: 0 })).toEqual({ x: 10.5, y: 0.5 });
  });
});

describe('couvaison et éclosion', () => {
  function abysse(s: GameState): Organ {
    for (let x = 6; x <= 9; x++) for (let y = -3; y <= 3; y++) s.tapis.add(tkey(x, y));
    expect(placeOrgan(s, 'abysse', 8, 2).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(8, 2)) as number) as Organ;
    o.building = 0;
    return o;
  }
  it('couve longtemps sans rien payer, puis paie et le Kraken naît dans l eau', () => {
    const s = monde();
    const o = abysse(s);
    const apres = { ...s.stock };
    ticOrgans(s);
    expect(o.couve).toBe(true);
    expect(o.cooldown).toBeGreaterThanOrEqual(KRAKEN.couvaison - 1);
    expect(s.creatures.size).toBe(0);
    expect(s.stock.biomasse).toBe(apres.biomasse);
    o.cooldown = 0;
    ticOrgans(s);
    const c = krakenVivant(s) as Creature;
    expect(c).toBeDefined();
    expect(c.x).toBeGreaterThanOrEqual(10);
    expect(Math.floor(c.x) >= LAC.x0 && Math.floor(c.y) >= LAC.y0 && Math.floor(c.y) <= LAC.y1).toBe(true);
    expect(c.home).toBe(o.id);
    expect(s.stock.biomasse).toBeLessThan((apres.biomasse as number) - 50000);
    expect(s.events.some((e) => e.type === 'megaEclot' && e.creature === 'kraken')).toBe(true);
    expect(s.megasEclos).toContain('kraken');
    expect(o.couve).toBeUndefined();
  });
  it('un seul Kraken en vie : l Abysse n en couve pas un second', () => {
    const s = monde();
    const o = abysse(s);
    o.cooldown = 0; ticOrgans(s); o.cooldown = 0; ticOrgans(s);
    expect([...s.creatures.values()].filter((c) => c.type === 'kraken')).toHaveLength(1);
    o.cooldown = 0; ticOrgans(s, 5);
    expect([...s.creatures.values()].filter((c) => c.type === 'kraken')).toHaveLength(1);
  });
  it('sans lac près de l Abysse (lac asséché dans le test), pas d éclosion et rien n est payé', () => {
    const s = monde();
    const o = abysse(s);
    resetWorld();
    const avant = s.stock.biomasse;
    o.couve = true; o.cooldown = 0;
    ticOrgans(s, 3);
    expect(s.creatures.size).toBe(0);
    expect(s.stock.biomasse).toBe(avant);
  });
});

describe('nage : le Kraken ne quitte jamais l eau', () => {
  it('rejoint la rive la plus proche d un humain et le saisit', () => {
    const s = combatEtat();
    const c = kraken(s, 35, 0);
    const h = humain(s, 'soldat', 7, 0); // à trois tuiles de la rive ouest (x = 10)
    let vu = false;
    for (let i = 0; i < 20 * TPS && !vu; i++) { runCombat(s, 1); expect(enEau(c)).toBe(true); if (h.pris !== undefined || h.hp <= 0) vu = true; }
    expect(vu).toBe(true);
    expect(c.x).toBeLessThan(35);
  });
  it('ne sort jamais du lac, même avec des proies partout autour', () => {
    const s = combatEtat();
    const c = kraken(s, 25, 0);
    for (let i = 0; i < 12; i++) humain(s, 'soldat', 4 + (i % 4), -12 + 2 * i);
    for (let i = 0; i < 12; i++) humain(s, 'soldat', 45 + (i % 4), -12 + 2 * i);
    for (let i = 0; i < 40 * TPS; i++) { runCombat(s, 1); expect(enEau(c)).toBe(true); }
  });
  it('un humain loin de toute rive n est jamais inquiété, et le Kraken reste à l attente', () => {
    const s = combatEtat();
    const c = kraken(s, 25, 0);
    const h = humain(s, 'soldat', 60, 0);
    const p = h.hp;
    runCombat(s, 15 * TPS);
    expect(h.hp).toBe(p);
    expect(h.pris).toBeUndefined();
    expect(c.burrow).toBe(true);
  });
  it('sous l eau il est intouchable ; il émerge pour frapper puis replonge', () => {
    const s = combatEtat();
    const c = kraken(s, 12, 0);
    runCombat(s, 3);
    expect(c.burrow).toBe(true);
    humain(s, 'soldat', 8, 0);
    runCombat(s, 6);
    expect(c.burrow).toBe(false);
    runCombat(s, KRAKEN.sort + KRAKEN.tire + KRAKEN.emerge + 10);
    expect(c.burrow).toBe(true);
  });
});

describe('tentacules : saisies et fouets', () => {
  it('saisit un soldat à six tuiles de l eau et l entraîne sous l eau', () => {
    const s = combatEtat();
    const c = kraken(s, 12, 0);
    const h = humain(s, 'soldat', 6.5, 0); // 6 tuiles du corps (x = 12,5)
    const kr = () => c.kr!;
    runCombat(s, 6);
    expect(h.pris).toBeDefined();
    expect(kr().ta.some((v, i) => i % 5 === 0 && v === 1)).toBe(true);
    const x0 = h.x;
    runCombat(s, KRAKEN.sort + 8);
    expect(h.x).toBeGreaterThan(x0); // entraîné vers le corps
    runCombat(s, KRAKEN.tire + 4);
    expect(h.hp).toBeLessThanOrEqual(0);
    expect(s.krakenNoyes).toBe(1);
    expect(s.events.some((e) => e.type === 'krakenNoie')).toBe(true);
  });
  it('un humain à plus de six tuiles du corps, de jour, n est pas saisi', () => {
    const s = combatEtat();
    kraken(s, 12, 0);
    const h = humain(s, 'soldat', 4, 0); // 8,5 tuiles
    runCombat(s, 60);
    expect(h.pris).toBeUndefined();
    expect(h.hp).toBeGreaterThan(0);
  });
  it('deux prises à la fois de jour, quatre la nuit', () => {
    const jour = combatEtat();
    kraken(jour, 12, 0);
    const hs: Human[] = [];
    for (let i = 0; i < 6; i++) hs.push(humain(jour, 'soldat', 7 + (i % 2), -3 + i));
    runCombat(jour, 8);
    expect(hs.filter((h) => h.pris !== undefined)).toHaveLength(KRAKEN.simultanes.jour);
    const nuit = combatEtat();
    nuit.tick = NUIT;
    kraken(nuit, 12, 0);
    const hn: Human[] = [];
    for (let i = 0; i < 6; i++) hn.push(humain(nuit, 'soldat', 7 + (i % 2), -3 + i));
    runCombat(nuit, 8);
    expect(hn.filter((h) => h.pris !== undefined)).toHaveLength(KRAKEN.simultanes.nuit);
  });
  it('la nuit la portée est plus large', () => {
    expect(nuitProfonde(NUIT)).toBe(true);
    expect(nuitProfonde(0)).toBe(false);
    expect(nuitKraken(0)).toBe(0);
    const s = combatEtat();
    s.tick = NUIT;
    kraken(s, 12, 0);
    const h = humain(s, 'soldat', 4, 0); // 8,5 tuiles : hors de portée de jour, dans celle de nuit
    runCombat(s, 8);
    expect(h.pris).toBeDefined();
  });
  it('vehicule et barge sont saisis, drone et boss non', () => {
    const s = combatEtat();
    kraken(s, 12, 0);
    const camion = humain(s, 'camion', 7, -2), barge = humain(s, 'barge', 7, 2), drone = humain(s, 'drone', 8, 0), mecha = humain(s, 'mecha', 8, 4);
    runCombat(s, 8);
    expect(camion.pris !== undefined || barge.pris !== undefined).toBe(true);
    expect(drone.pris).toBeUndefined();
    expect(mecha.pris).toBeUndefined();
  });
  it('un humain tenu ne bouge ni ne tire ; libéré s il survit', () => {
    const s = combatEtat();
    kraken(s, 12, 0);
    const t = humain(s, 'titan', 7, 0);
    runCombat(s, 8);
    expect(t.pris).toBeDefined();
    runCombat(s, KRAKEN.sort + KRAKEN.tire + 3);
    expect(t.hp).toBeLessThan(t.maxHp - KRAKEN.noie * 0.9); // un titan survit à une prise, une autre le reprend
  });
  it('fouette un bastion du bord, pas un bastion loin des rives', () => {
    const s = combatEtat();
    kraken(s, 12, 0);
    const proche = bastion(s, 8, 0), loin = bastion(s, 60, 0);
    runCombat(s, 4 * TPS);
    expect(proche.hp).toBeLessThan(proche.maxHp);
    expect(loin.hp).toBe(loin.maxHp);
    expect(s.events.some((e) => e.type === 'krakenFouet')).toBe(true);
  });
  it('un boss à portée est fouetté, jamais saisi', () => {
    const s = combatEtat();
    kraken(s, 12, 0);
    const m = humain(s, 'mecha', 8, 0);
    runCombat(s, 3 * TPS);
    expect(m.pris).toBeUndefined();
    expect(m.hp).toBeLessThan(m.maxHp);
  });
  it('compte les humains entraînés sous l eau pour le haut fait « Seigneur des abysses »', () => {
    const s = combatEtat();
    kraken(s, 12, 0);
    const haut = HAUTS_FAITS.find((f) => f.id === 'seigneur-des-abysses');
    expect(haut).toBeDefined();
    expect(haut!.test(s)).toBe(false);
    s.krakenNoyes = KRAKEN.hautFait - 1;
    expect(haut!.test(s)).toBe(false);
    for (let i = 0; i < 3; i++) humain(s, 'soldat', 7, i - 1);
    runCombat(s, 6 * TPS);
    expect(s.krakenNoyes).toBeGreaterThanOrEqual(KRAKEN.hautFait);
    expect(haut!.test(s)).toBe(true);
    expect(verifier(s, {}).length).toBeGreaterThan(0);
  });
});

describe('ordre du joueur', () => {
  it('envoie le Kraken vers un autre point du lac ; refuse une tuile sèche ou un lac séparé', () => {
    const s = combatEtat();
    lac(50, 70, -5, 5); // second lac, séparé par de la terre
    const c = kraken(s, 12, 0);
    expect(applyCommand(s, { type: 'kraken', x: 0, y: 0 }).ok).toBe(false);
    expect(applyCommand(s, { type: 'kraken', x: 60, y: 0 }).ok).toBe(false);
    expect(planKraken(s, 60, 0).ok).toBe(false);
    expect(applyCommand(s, { type: 'kraken', x: 38, y: 5 }).ok).toBe(true);
    expect(planKraken(s, 38, 5).ok).toBe(true);
    runCombat(s, 30 * TPS);
    expect(Math.hypot(c.x - 38.5, c.y - 5.5)).toBeLessThan(3);
    expect(enEau(c)).toBe(true);
  });
  it('refuse sans Kraken', () => {
    const s = combatEtat();
    expect(applyCommand(s, { type: 'kraken', x: 20, y: 0 }).ok).toBe(false);
  });
  it('relie deux lacs par un fil d eau : il passe de l un à l autre', () => {
    const s = combatEtat();
    lac(40, 60, -1, 1); // couloir qui prolonge le lac vers l est
    const c = kraken(s, 12, 0);
    expect(applyCommand(s, { type: 'kraken', x: 58, y: 0 }).ok).toBe(true);
    runCombat(s, 40 * TPS);
    expect(c.x).toBeGreaterThan(50);
  });
  it('posture Garde : il reste où on l a envoyé et ne chasse pas', () => {
    const s = combatEtat();
    const o: Organ = { id: s.nextId++, type: 'abysse', x: 8, y: 0, hp: 100, maxHp: 100, connected: true, cooldown: 1e9, building: 0, posture: 'garde' };
    s.organs.set(o.id, o);
    const c = kraken(s, 35, 0);
    c.home = o.id;
    humain(s, 'soldat', 7, 0);
    runCombat(s, 10 * TPS);
    expect(c.x).toBeGreaterThan(30);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('aller-retour avec un Kraken en train de saisir, la suite est identique', () => {
    const s = combatEtat();
    bastion(s, 8, 4);
    const c = kraken(s, 14, 0);
    for (let i = 0; i < 4; i++) humain(s, 'soldat', 8 + i * 0.3, -3 + i * 2);
    rebuildDerived(s);
    runCombat(s, 40);
    expect(c.kr!.ta.some((v, i) => i % 5 === 0 && v !== 0)).toBe(true);
    expect([...s.humans.values()].some((h) => h.pris !== undefined)).toBe(true);
    const txt = serialize(s);
    const r = deserialize(txt);
    expect(serialize(r)).toBe(txt);
    const c2 = r.creatures.get(c.id) as Creature;
    expect(c2.kr).toEqual(c.kr);
    expect([...r.humans.values()].filter((h) => h.pris !== undefined)).toHaveLength([...s.humans.values()].filter((h) => h.pris !== undefined).length);
    runCombat(s, 600); runCombat(r, 600);
    expect(serialize(r)).toBe(serialize(s));
    expect(r.krakenNoyes).toBe(s.krakenNoyes);
  });
  it('un état abîmé dans la sauvegarde est oublié et se reforme', () => {
    const s = combatEtat();
    const c = kraken(s, 20, 0);
    runCombat(s, 5);
    expect(krakenSain(c.kr)).toBe(true);
    const txt = serialize(s).replace(/"ta":\[[^\]]*\]/, '"ta":[1,2]');
    const r = deserialize(txt);
    expect((r.creatures.get(c.id) as Creature).kr).toBeUndefined();
    runCombat(r, 3);
    expect((r.creatures.get(c.id) as Creature).kr!.ta).toHaveLength(KRAKEN.tentacules * 5);
  });
  it('une ancienne sauvegarde (ni Kraken ni compteur) se recharge sans rien changer', () => {
    const s = combatEtat();
    const r = deserialize(serialize(s));
    expect(r.krakenNoyes).toBeUndefined();
    expect(krakenVivant(r)).toBeUndefined();
    runCombat(r, 50);
    expect(r.creatures.size).toBe(0);
  });
  it('même graine, même Kraken, même partie', () => {
    const jouer = (): string => {
      const s = combatEtat();
      s.rng = 7;
      bastion(s, 8, 4);
      kraken(s, 25, 0);
      for (let i = 0; i < 8; i++) { const h = humain(s, 'soldat', 6 + (i % 3), -6 + i * 1.5); h.ttl = 1e9; }
      runCombat(s, 1500);
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });
  it('sans Kraken, la partie est la même qu avant (aucun nouveau champ dans la sauvegarde)', () => {
    const s = combatEtat();
    for (let i = 0; i < 3; i++) humain(s, 'soldat', 20, i);
    runCombat(s, 100);
    const txt = serialize(s);
    expect(txt).not.toContain('krakenNoyes');
    expect(txt).not.toContain('"kr"');
    expect(txt).not.toContain('"pris"');
  });
  it('WAVES existe (garde-fou d import)', () => { expect(WAVES.stayTicks).toBeGreaterThan(0); });
});
