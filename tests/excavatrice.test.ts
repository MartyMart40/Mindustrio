// Excavatrice-pilleuse : boss d'épreuve de la récolte sous pression (calendrier sans deux boss de suite dès la planète 3, choix de la racine, cycle creuse puis
// bourrage, récolte détournée vers la benne et rendue, blindage, départ, aucun dégât, sauvegarde, déterminisme, interface), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS, NODES } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { excavatriceBenne, excavatriceBourree, excavatriceCible, excavatriceCreuse, excavatricePrise, excavatriceRemplissage, excavatriceTotal, excavatriceVisee } from '../src/sim/excavatrice';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS, tkey } from '../src/sim/types';
import type { GameState, Human, Segment, SimEvent } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { nodeAt } from '../src/sim/world';
import { bossAnnonce, bossArrivee, bossBarre, bossConseil, bossConseilRecolte, bossProchain, bossResume, preavisBoss } from '../src/ui/boss';
import { bossPlanete } from '../src/ui/galaxie';
import { rayonLointain, contourLointain } from '../src/render/humains';
import { sonsBoss } from '../src/ui/sonsBoss';

const E = BOSS.excavatrice;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 3): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9; // aucun assaut ne vient troubler l'essai
  return s;
}
function run(s: GameState, n: number, ev?: SimEvent[]): void {
  for (let i = 0; i < n; i++) {
    tick(s);
    if (ev !== undefined) for (const e of s.events) ev.push(e);
    s.events.length = 0;
  }
}
/** Une Excavatrice-pilleuse posée en (x, y), seule. */
function excavatrice(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'excavatrice', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}
/** Les tuiles de gisement (nœud non vide) entre d0 et d1 tuiles du cerveau, les plus proches du cerveau d'abord. */
function gisements(s: GameState, d0: number, d1: number): { x: number; y: number; d: number }[] {
  const out: { x: number; y: number; d: number }[] = [];
  const bx = s.brain.x, by = s.brain.y;
  for (let y = by - 61; y <= by + 61; y++) for (let x = bx - 61; x <= bx + 61; x++) {
    const d = Math.hypot(x + 0.5 - (bx + 0.5), y + 0.5 - (by + 0.5));
    if (d < d0 || d > d1) continue;
    const n = nodeAt(s, x, y);
    if (n !== null && n.amount > 3 && NODES[n.kind] !== undefined) out.push({ x, y, d });
  }
  return out.sort((a, b) => a.d - b.d || a.x - b.x || a.y - b.y);
}
/** Pose une racine qui récolte sur la tuile (x, y) : un segment enraciné et relié. */
function racine(s: GameState, x: number, y: number): Segment {
  const g: Segment = { x, y, parent: -1, hp: 40, maxHp: 40, flowed: 0, level: 1, item: null, progress: 0, rooted: true, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), g);
  return g;
}

describe('Excavatrice-pilleuse : calendrier', () => {
  it('assaut 12 dès la planète 3, jamais avant', () => {
    expect(E.planeteMin).toBe(3);
    expect(E.assaut).toBe(12);
    for (const p of [3, 4, 5, 6, 7, 8, 9]) expect(bossOf(p, 12, 3, true), 'planète ' + p).toBe('excavatrice');
    for (const p of [1, 2]) for (let n = 1; n <= 60; n++) expect(bossOf(p, n, 4, false), 'P' + p + ' assaut ' + n).not.toBe('excavatrice');
    for (const p of [3, 4, 5, 6, 7, 8]) for (let n = 1; n <= 80; n++) if (n !== 12) expect(bossOf(p, n, 4, true), 'P' + p + ' assaut ' + n).not.toBe('excavatrice');
  });
  it('les assauts 11 et 13 restent ordinaires, quel que soit le stade où le Mécha anticipé se déclenche', () => {
    for (const p of [3, 4, 5, 6, 7, 8]) for (const stade of [undefined, 3, 4]) for (const mechaDone of [false, true]) {
      expect(bossOf(p, 11, stade, mechaDone), 'P' + p + ' a11 stade ' + stade).toBeNull();
      expect(bossOf(p, 13, stade, mechaDone), 'P' + p + ' a13 stade ' + stade).toBeNull();
    }
  });
  it('jamais deux boss de suite sur les planètes 3 à 8, Mécha anticipé compris, à tous les stades d’arrivée', () => {
    for (const p of [3, 4, 5, 6, 7, 8]) {
      for (let n = 1; n < 80; n++) expect(bossOf(p, n) !== null && bossOf(p, n + 1) !== null, 'P' + p + ' assauts ' + n + ' et ' + (n + 1)).toBe(false);
      for (let s0 = 1; s0 <= 40; s0++) {
        let venu = false;
        let prec: string | null = null;
        for (let n = 1; n <= 60; n++) {
          const b = bossOf(p, n, n >= s0 ? 4 : 3, venu);
          if (b === 'mecha') venu = true;
          expect(prec !== null && b !== null, 'P' + p + ' stade 4 à l’assaut ' + s0 + ' : assauts ' + (n - 1) + ' (' + prec + ') et ' + n + ' (' + b + ')').toBe(false);
          prec = b;
        }
      }
    }
  });
  it('le Mécha anticipé se décale : au stade 4 avant l’assaut 12, il vient à l’assaut 17 (14 et 16 touchent le Croiseur 15)', () => {
    for (const p of [3, 4, 5]) {
      for (const n of [11, 12, 13, 14, 15, 16]) expect(bossOf(p, n, 4, false), 'P' + p + ' assaut ' + n).not.toBe('mecha');
      expect(bossOf(p, 17, 4, false), 'planète ' + p).toBe('mecha');
    }
    // il vient toujours, quel que soit le moment où le stade 4 arrive
    for (const p of [3, 4, 5, 6]) for (let s0 = 1; s0 <= 28; s0++) {
      let venu = false;
      for (let n = 1; n <= 30 && !venu; n++) if (bossOf(p, n, n >= s0 ? 4 : 3, false) === 'mecha') venu = true;
      expect(venu, 'P' + p + ' stade 4 à l’assaut ' + s0).toBe(true);
    }
  });
  it('la suite des boss de la planète 3 : Phare 6, Gyrodyne 8, Excavatrice 12, Croiseur 15 et 20', () => {
    const suite: [number, string][] = [[6, 'phare'], [8, 'gyrodyne'], [12, 'excavatrice'], [15, 'croiseur'], [20, 'croiseur']];
    for (const [n, b] of suite) expect(bossOf(3, n, 3, true), 'assaut ' + n).toBe(b);
    expect(bossOf(3, 10, 3, true)).toBeNull();
    expect(bossOf(4, 10, 3, true)).toBe('pompe');
  });
  it('c’est un boss au sol sans arme, avec sa récompense, son escorte est réduite', () => {
    expect(HUMANS.excavatrice.boss).toBe(true);
    expect(HUMANS.excavatrice.flying).toBe(false);
    expect(HUMANS.excavatrice.damage).toBe(0);
    expect(HUMANS.excavatrice.name).toBe('Excavatrice-pilleuse');
    expect(BOSS.reward.excavatrice.or).toBeGreaterThan(0);
    expect(BOSS.reward.excavatrice.adn).toBeGreaterThan(0);
    expect(E.escorte).toBeLessThan(1);
  });
  it('la carte des planètes 3 et 4 annonce l’excavatrice à l’assaut 12', () => {
    expect(bossPlanete(3).find((b) => b.id === 'excavatrice')?.assaut).toBe(12);
    expect(bossPlanete(4).find((b) => b.id === 'excavatrice')?.assaut).toBe(12);
    expect(bossPlanete(2).some((b) => b.id === 'excavatrice')).toBe(false);
  });
});

describe('Excavatrice-pilleuse : choix de la racine', () => {
  it('sans racine, aucune cible ; elle s’arrête à `arret` tuiles du cerveau et creuse à vide', () => {
    const s = partie();
    expect(excavatriceCible(s, { x: s.brain.x + 20, y: s.brain.y })).toBeNull();
    const h = excavatrice(s, s.brain.x + 20, s.brain.y + 0.5);
    const ev: SimEvent[] = [];
    run(s, 40 * TPS, ev);
    expect(ev.some((e) => e.type === 'excavPlante')).toBe(true);
    expect(Math.hypot(h.x - s.brain.x - 0.5, h.y - s.brain.y - 0.5)).toBeGreaterThan(E.arret - 2.5);
    expect(excavatriceTotal(h)).toBe(0);
  });
  it('elle prend la racine la plus proche d’elle, dans la bande permise, puis toujours plus près du cerveau', () => {
    const s = partie();
    const g = gisements(s, E.proche + 1, E.portee - 1);
    expect(g.length).toBeGreaterThan(3);
    const loin = g[g.length - 1];
    // une seconde racine du même côté du cerveau, nettement plus près de lui
    const cote = (c: { x: number; y: number; d: number }): number => ((c.x - s.brain.x) * (loin.x - s.brain.x) + (c.y - s.brain.y) * (loin.y - s.brain.y)) / (c.d * loin.d);
    const pres = g.find((c) => c.d <= loin.d - E.pas - 2 && cote(c) > 0.85)!;
    expect(pres).toBeDefined();
    racine(s, loin.x, loin.y); racine(s, pres.x, pres.y);
    // trop près et trop loin du cerveau : jamais visées
    const c = excavatriceCible(s, { x: loin.x + 3, y: loin.y });
    expect(c).not.toBeNull();
    expect(c!.x).toBe(loin.x + 0.5); expect(c!.y).toBe(loin.y + 0.5);
    expect(c!.d).toBeGreaterThanOrEqual(E.proche); expect(c!.d).toBeLessThanOrEqual(E.portee);
    // une fois la plus lointaine creusée, seule une racine plus proche du cerveau reste permise
    const c2 = excavatriceCible(s, { x: loin.x + 3, y: loin.y }, loin.d - E.pas);
    expect(c2).not.toBeNull();
    expect(c2!.x).toBe(pres.x + 0.5);
    expect(excavatriceCible(s, { x: loin.x, y: loin.y }, pres.d - 0.5)).toBeNull();
    expect(excavatriceCible(s, { x: 3, y: 4 })).toEqual(excavatriceCible(s, { x: 3, y: 4 })); // pur
  });
  it('jamais une racine de l’autre côté du cerveau : elle ne traverse pas la colonie', () => {
    const s = partie();
    const g = gisements(s, E.proche + 2, E.portee - 2);
    const c = g[Math.floor(g.length / 2)];
    racine(s, c.x, c.y);
    const bx = s.brain.x + 0.5, by = s.brain.y + 0.5;
    const ux = (c.x + 0.5 - bx) / c.d, uy = (c.y + 0.5 - by) / c.d;
    // du même côté : visée ; depuis le côté opposé : aucune cible
    expect(excavatriceCible(s, { x: bx + ux * 60, y: by + uy * 60 })).not.toBeNull();
    expect(excavatriceCible(s, { x: bx - ux * 60, y: by - uy * 60 })).toBeNull();
    // depuis le cerveau (interface) : toutes les racines de la bande comptent
    expect(excavatriceCible(s, { x: bx, y: by })).not.toBeNull();
  });
  it('sa cible disparaît alors qu’elle est trop près du cerveau : elle recule à `arret` tuiles avant de creuser à vide', () => {
    const s = partie();
    const h = excavatrice(s, s.brain.x + 0.5 + 9, s.brain.y + 0.5);
    const ev: SimEvent[] = [];
    run(s, 30 * TPS, ev);
    const plante = ev.find((e) => e.type === 'excavPlante') as Extract<SimEvent, { type: 'excavPlante' }>;
    expect(plante).toBeDefined();
    expect(Math.hypot(plante.x - s.brain.x - 0.5, plante.y - s.brain.y - 0.5)).toBeGreaterThanOrEqual(E.arret - 1.6);
    expect(h.cd3 === 1 || h.cd3 === 2).toBe(true);
  });
  it('une racine coupée du réseau ou épuisée n’est pas une cible', () => {
    const s = partie();
    const g = gisements(s, E.proche + 1, E.portee - 1);
    const r = racine(s, g[0].x, g[0].y);
    expect(excavatriceCible(s, { x: g[0].x, y: g[0].y })).not.toBeNull();
    r.connected = false;
    expect(excavatriceCible(s, { x: g[0].x, y: g[0].y })).toBeNull();
    r.connected = true; r.rooted = false;
    expect(excavatriceCible(s, { x: g[0].x, y: g[0].y })).toBeNull();
  });
});

describe('Excavatrice-pilleuse : cycle et récolte détournée', () => {
  it('le godet prend au rythme naturel de la racine, en entiers, sans reste perdu', () => {
    for (const a of [8, 20, 25, 30, 90]) {
      let tot = 0;
      for (let k = 0; k < 90; k++) { const v = excavatricePrise(k, a); expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); tot += v; }
      expect(tot).toBe(Math.floor(90 * E.godet / a));
    }
  });
  it('elle vise, se plante, creuse `creuse` tics puis sa roue se bourre `bourrage` tics, et repart', () => {
    const s = partie();
    const g = gisements(s, E.proche + 2, E.portee - 2);
    const cible = g[Math.floor(g.length / 2)];
    const r = racine(s, cible.x, cible.y);
    const h = excavatrice(s, cible.x + 0.5 + 6, cible.y + 0.5);
    const ev: SimEvent[] = [];
    let t = 0;
    while (!excavatriceCreuse(h) && t < 60 * TPS) { run(s, 1, ev); t++; }
    expect(excavatriceCreuse(h), 'elle doit se planter').toBe(true);
    expect(ev.some((e) => e.type === 'excavVise')).toBe(true);
    expect(ev.some((e) => e.type === 'excavPlante')).toBe(true);
    expect(Math.hypot(h.x - cible.x - 0.5, h.y - cible.y - 0.5)).toBeLessThanOrEqual(E.atteinte + 0.6);
    const x0 = h.x, y0 = h.y;
    const avant = nodeAt(s, cible.x, cible.y)!.amount;
    const porte = r.item === null ? 0 : 1; // un paquet déjà absorbé avant qu'elle se plante finit son chemin
    run(s, E.creuse - 2, ev);
    expect(excavatriceCreuse(h)).toBe(true);
    // la racine ensevelie ne livre plus rien, et la benne a pris au gisement ce qu'elle aurait récolté
    expect(r.item).toBeNull();
    expect(porte).toBeLessThanOrEqual(1);
    expect(excavatriceTotal(h)).toBeGreaterThan(0);
    const apres = nodeAt(s, cible.x, cible.y);
    expect(avant - (apres === null ? 0 : apres.amount)).toBe(excavatriceTotal(h));
    expect(excavatriceRemplissage(h)).toBeGreaterThan(0);
    run(s, 4, ev);
    expect(excavatriceBourree(h)).toBe(true);
    expect(ev.filter((e) => e.type === 'excavBourrage')).toHaveLength(1);
    run(s, E.bourrage - 6, ev);
    expect(excavatriceBourree(h)).toBe(true);
    expect(Math.hypot(h.x - x0, h.y - y0)).toBeLessThan(0.8); // elle ne roule ni en creusant ni bourrée
    run(s, 10, ev);
    expect(excavatriceBourree(h)).toBe(false);
    expect(h.cd3).toBe(0);
    expect(h.ba).toBeLessThanOrEqual(cible.d - E.pas + 1e-6);
  });
  it('blindée en creusant, exposée quand la roue est bourrée ; la perte de vie est plafonnée', () => {
    const s = partie();
    const h = excavatrice(s, s.brain.x + 20, s.brain.y + 0.5);
    h.cd3 = 1; h.cd2 = 1e6; h.goal = 2;
    run(s, 5 * TPS); // la réserve de blindage est pleine
    const a = h.hp;
    h.hp -= 100; run(s, 1);
    expect(a - h.hp).toBeCloseTo(100 * E.blinde, 3);
    h.cd3 = 2; h.cd2 = 1e6;
    const b = h.hp;
    h.hp -= 100; run(s, 1);
    expect(b - h.hp).toBeCloseTo(100 * E.ouvert, 3);
    // un coup énorme : jamais plus que la réserve (banque secondes de plafond), fois le facteur de la phase
    run(s, 10 * TPS);
    const c = h.hp;
    h.hp -= 1e6; run(s, 1);
    expect(h.hp).toBeGreaterThan(0);
    expect(c - h.hp).toBeLessThanOrEqual(h.maxHp * E.plafond * E.banque * E.ouvert + 1);
  });
  it('abattue, elle rend toute sa benne et son butin ; l’événement le dit', () => {
    const s = partie();
    const h = excavatrice(s, s.brain.x + 20, s.brain.y + 0.5);
    h.cuve = [40, 12, 0, 0, 0];
    expect(excavatriceBenne(h)).toEqual({ biomasse: 40, minerai_fer: 12 });
    const bio = s.stock.biomasse, fer = s.stock.minerai_fer, or = s.stock.or;
    const ev: SimEvent[] = [];
    h.hp = 5; h.hp0 = 5;
    for (let i = 0; i < 400 && s.humans.has(h.id); i++) { h.hp -= 1e6; run(s, 1, ev); }
    expect(s.humans.has(h.id)).toBe(false);
    expect(ev.some((e) => e.type === 'bossTombe' && e.boss === 'excavatrice')).toBe(true);
    const rend = ev.find((e) => e.type === 'excavRend') as Extract<SimEvent, { type: 'excavRend' }>;
    expect(rend.rendu).toEqual({ biomasse: 40, minerai_fer: 12 });
    expect(s.stock.biomasse).toBeGreaterThanOrEqual(bio + 40);
    expect(s.stock.minerai_fer).toBeGreaterThanOrEqual(fer + 12);
    expect(s.stock.or).toBe(or + (BOSS.reward.excavatrice.or as number));
    expect(s.bossSlain).toContain('excavatrice');
  });
  it('la benne ne dépasse jamais `benneMax`', () => {
    const s = partie();
    const g = gisements(s, E.proche + 2, E.portee - 2);
    const cible = g[0];
    racine(s, cible.x, cible.y);
    const h = excavatrice(s, cible.x + 0.5, cible.y + 0.5);
    h.cuve = [E.benneMax - 1, 0, 0, 0, 0];
    run(s, 10 * TPS);
    expect(excavatriceTotal(h)).toBeLessThanOrEqual(E.benneMax);
    expect(excavatriceRemplissage(h)).toBeLessThanOrEqual(1);
  });
  it('elle ne blesse ni le cerveau, ni les organes, ni les tentacules, et repart d’elle-même après `tenue`', () => {
    const s = partie();
    const g = gisements(s, E.proche + 2, E.portee - 2);
    const segs: Segment[] = [];
    for (const c of [g[0], g[Math.floor(g.length / 2)], g[g.length - 1]]) segs.push(racine(s, c.x, c.y));
    const h = excavatrice(s, s.brain.x + 26, s.brain.y + 0.5);
    const cerveau = s.brain.hp;
    const ev: SimEvent[] = [];
    let t = 0;
    while (s.humans.has(h.id) && t < 400 * TPS) { run(s, 1, ev); t++; }
    expect(s.humans.has(h.id)).toBe(false);
    const rep = ev.filter((e) => e.type === 'bossRepart');
    expect(rep).toHaveLength(1);
    expect(ev.some((e) => e.type === 'bossTombe')).toBe(false);
    expect(s.brain.hp).toBe(cerveau);
    for (const sg of segs) expect(sg.hp).toBe(sg.maxHp);
    // jamais plus près du cerveau que `proche`, moins la portée de sa flèche
    expect(ev.filter((e) => e.type === 'excavPlante').length).toBeGreaterThanOrEqual(2);
    for (const e of ev) if (e.type === 'excavPlante') expect(Math.hypot(e.x - s.brain.x - 0.5, e.y - s.brain.y - 0.5)).toBeGreaterThan(E.proche - E.atteinte - 0.6);
  });
});

describe('Excavatrice-pilleuse : sauvegarde et déterminisme', () => {
  function scene(): { s: GameState; h: Human } {
    const s = partie(7);
    const g = gisements(s, E.proche + 2, E.portee - 2);
    for (const c of [g[0], g[Math.floor(g.length / 2)], g[g.length - 1]]) racine(s, c.x, c.y);
    const h = excavatrice(s, s.brain.x + 24, s.brain.y + 3.5);
    return { s, h };
  }
  it('une partie sauvée en plein creusement reprend à l’identique', () => {
    const { s, h } = scene();
    let t = 0;
    while (!excavatriceCreuse(h) && t < 90 * TPS) { run(s, 1); t++; }
    run(s, 3 * TPS);
    const copie = deserialize(serialize(s));
    run(s, 40 * TPS); run(copie, 40 * TPS);
    const a = [...s.humans.values()].find((o) => o.type === 'excavatrice'), b = [...copie.humans.values()].find((o) => o.type === 'excavatrice');
    expect(b).toBeDefined();
    expect(b!.x).toBe(a!.x); expect(b!.y).toBe(a!.y); expect(b!.hp).toBe(a!.hp);
    expect(b!.cd3).toBe(a!.cd3); expect(b!.cd2).toBe(a!.cd2); expect(b!.cuve).toEqual(a!.cuve); expect(b!.ba).toBe(a!.ba);
  });
  it('deux parties identiques restent identiques', () => {
    const a = scene(), b = scene();
    run(a.s, 60 * TPS); run(b.s, 60 * TPS);
    expect(serialize(a.s)).toBe(serialize(b.s));
  });
  it('une sauvegarde abîmée est réparée (benne, blindage, cible)', () => {
    const { s, h } = scene();
    run(s, 5 * TPS);
    const brut = JSON.parse(serialize(s)) as { humans: { v: [number, Record<string, unknown>][] } };
    for (const [, x] of brut.humans.v) if (x.id === h.id) { x.cuve = 'x'; x.bq = 'x'; x.hp0 = 'x'; x.goal = 1; x.bx = 'x'; x.ba = 'x'; }
    const c = deserialize(JSON.stringify(brut));
    const r = c.humans.get(h.id) as Human;
    expect(r.cuve).toEqual(E.matieres.map(() => 0));
    expect(Number.isFinite(r.bq ?? NaN)).toBe(true);
    expect(r.goal).toBe(0);
    expect(r.ba).toBe(E.portee);
    run(c, 20 * TPS);
    expect(c.humans.has(h.id)).toBe(true);
  });
});

describe('Excavatrice-pilleuse : interface, dessin et sons', () => {
  it('la barre dit la phase et montre la benne', () => {
    const s = partie();
    const h = excavatrice(s, s.brain.x + 20, s.brain.y + 0.5);
    h.goal = 1; h.bx = 3; h.by = 3;
    expect(bossBarre(s)!.etat).toBe('vise une racine');
    expect(excavatriceVisee(h)).toEqual({ x: 3, y: 3 });
    h.cd3 = 1;
    expect(bossBarre(s)!.etat).toBe('creuse, blindée');
    h.cd3 = 2;
    expect(bossBarre(s)!.etat).toBe('roue bourrée, exposée');
    h.cd3 = 3;
    expect(bossBarre(s)!.etat).toBe('repart');
    expect(excavatriceVisee(h)).toBeNull();
    h.cuve = [E.benneMax / 2, 0, 0, 0, 0];
    expect(bossBarre(s)!.cuve).toBeCloseTo(0.5, 5);
    expect(bossBarre(s)!.nom).toBe('Excavatrice-pilleuse');
  });
  it('préavis trois assauts avant, une seule fois, sur les planètes où elle vient', () => {
    for (const n of [9, 10, 11]) {
      const p = preavisBoss(3, 3, n, true);
      expect(p, 'assaut ' + n).not.toBeNull();
      expect(p!.id).toBe('boss-preavis:excavatrice:3');
      expect(p!.texte).toContain('Excavatrice-pilleuse');
      expect(p!.texte).toContain('tuiles');
    }
    expect(preavisBoss(3, 3, 9, true, (id) => id === 'boss-preavis:excavatrice:3')?.id).not.toBe('boss-preavis:excavatrice:3');
    expect(preavisBoss(3, 3, 8, true)?.id).not.toBe('boss-preavis:excavatrice:3');
    expect(preavisBoss(2, 3, 10, true)?.id).not.toBe('boss-preavis:excavatrice:2');
  });
  it('textes : annonce, résumé, conseil, arrivée, sans tiret long, avec « tuiles » et l’apostrophe courbe', () => {
    const textes = [bossAnnonce('excavatrice', 12), bossResume('excavatrice'), bossConseil('excavatrice'), bossArrivee('excavatrice'), HUMANS.excavatrice.desc as string, preavisBoss(3, 3, 10, true)!.texte];
    for (const t of textes) {
      expect(t.length).toBeGreaterThan(20);
      expect(TIRET.test(t)).toBe(false);
      expect(t.includes("'")).toBe(false);
      expect(/\b(clique|touche|cases?)\b/i.test(t)).toBe(false);
    }
    expect(bossConseil('excavatrice')).toContain(String(Math.round(E.creuse / TPS)));
    expect(bossConseil('excavatrice')).toContain('tuiles');
    expect(bossAnnonce('excavatrice', 12)).toContain('Assaut 12');
  });
  it('conseil conditionnel : sans racine à portée, puis avec une racine sans défense', () => {
    const s = partie();
    expect(bossConseilRecolte(s, 'portique')).toBeNull();
    expect(bossConseilRecolte(s, 'excavatrice')).toContain('à vide');
    const g = gisements(s, E.proche + 2, E.portee - 2);
    racine(s, g[g.length - 1].x, g[g.length - 1].y);
    const t = bossConseilRecolte(s, 'excavatrice')!;
    expect(t).toContain('1 de tes racines récolte');
    expect(t).toContain('rien ne la défend');
    expect(TIRET.test(t)).toBe(false);
  });
  it('elle compte parmi les boss d’épreuve du prochain boss', () => {
    const s = partie(4, 3);
    s.waves.number = 12; s.waves.phase = 'calme';
    s.waves.boss = undefined;
    const b = bossProchain(s, true, false);
    expect(b).not.toBeNull();
    expect(bossProchain(s, true, true)?.boss).not.toBe('excavatrice');
  });
  it('silhouette lointaine à la taille du corps, contour propre', () => {
    const c = contourLointain('excavatrice');
    let r = 0;
    for (let i = 0; i < c.length; i += 2) r = Math.max(r, Math.hypot(c[i], c[i + 1]));
    const taille = r * rayonLointain('excavatrice');
    expect(taille).toBeGreaterThan(2.5);
    expect(taille).toBeLessThan(5.2);
  });
  it('signature sonore : arrivée, roue qui mord, bourrage, benne rendue, et rien de loin', () => {
    expect(sonsBoss({ type: 'bossArrive', boss: 'excavatrice', id: 1, x: 0, y: 0 }, 0, 0)).toEqual([{ nom: 'arriveExcav', vol: 1 }]);
    expect(sonsBoss({ type: 'excavPlante', x: 1, y: 1 }, 0, 0)[0].nom).toBe('excavCreuse');
    expect(sonsBoss({ type: 'excavBourrage', x: 1, y: 1 }, 0, 0)[0].nom).toBe('excavBourrage');
    expect(sonsBoss({ type: 'excavRend', x: 1, y: 1, rendu: {} }, 0, 0)[0].nom).toBe('pompeRend');
    expect(sonsBoss({ type: 'excavBourrage', x: 300, y: 0 }, 0, 0)).toEqual([]);
    expect(sonsBoss({ type: 'excavGodet', x: 1, y: 1, n: 2 }, 0, 0)).toEqual([]);
  });
});
