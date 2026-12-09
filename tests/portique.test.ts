// Portique-largueur : boss d'épreuve des plusieurs fronts (calendrier sans deux boss de suite dès la planète 4, points de largage annoncés au sol, escouades,
// cycle chargé puis déchargé, blindage, départ, sauvegarde, déterminisme, interface), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { portiqueDecharge, portiqueEscouade, portiqueFronts, portiquePoints } from '../src/sim/portique';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState, Human, SimEvent } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { bossAnnonce, bossArrivee, bossBarre, bossConseil, bossProchain, bossResume, preavisBoss } from '../src/ui/boss';
import { bossPlanete } from '../src/ui/galaxie';

const P = BOSS.portique;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 4): GameState {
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
/** Un Portique-largueur posé en (x, y), seul. */
function portique(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'portique', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}
function hors(s: GameState, h: Human): number { return [...s.humans.values()].filter((o) => o.id !== h.id).length; }

describe('Portique-largueur : calendrier', () => {
  it('assaut 22 dès la planète 4, ordinaire avant', () => {
    expect(P.planeteMin).toBe(4);
    expect(P.assaut).toBe(22);
    for (const p of [4, 5, 6, 7, 8, 9]) expect(bossOf(p, 22, 3, true), 'planète ' + p).toBe('portique');
    for (const p of [1, 2, 3]) expect(bossOf(p, 22, 3, true), 'planète ' + p).not.toBe('portique');
    for (const p of [4, 5, 6, 7, 8]) for (let n = 1; n <= 80; n++) if (n !== 22) expect(bossOf(p, n, 4, true), 'P' + p + ' assaut ' + n).not.toBe('portique');
  });
  it('les assauts 21 et 23 restent ordinaires, quel que soit le stade où le Mécha anticipé se déclenche', () => {
    for (const p of [4, 5, 6, 7, 8]) {
      for (const stade of [undefined, 3, 4]) for (const mechaDone of [false, true]) {
        expect(bossOf(p, 21, stade, mechaDone), 'P' + p + ' a21 stade ' + stade).toBeNull();
        expect(bossOf(p, 23, stade, mechaDone), 'P' + p + ' a23 stade ' + stade).toBeNull();
      }
    }
  });
  it('jamais deux boss de suite sur les planètes 4 à 8, Mécha anticipé compris, à tous les stades d’arrivée', () => {
    for (const p of [4, 5, 6, 7, 8]) {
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
  it('la suite des boss de la planète 4 : Phare 6, Gyrodyne 8, Pompe 10, Croiseur 15 et 20, Portique 22, Zeppelin 24 ; le Mécha anticipé garde l’assaut 12', () => {
    const suite: [number, string][] = [[6, 'phare'], [8, 'gyrodyne'], [10, 'pompe'], [15, 'croiseur'], [20, 'croiseur'], [22, 'portique'], [24, 'zeppelin']];
    for (const [n, b] of suite) expect(bossOf(4, n, 3, true), 'assaut ' + n).toBe(b);
    expect(bossOf(4, 12, 4, false)).toBe('excavatrice');
    expect(bossOf(4, 17, 4, false)).toBe('mecha');
    expect(bossOf(5, 4, 3, true)).toBe('regie');
  });
  it('c’est un boss au sol sans arme, avec sa récompense, son escorte est réduite', () => {
    expect(HUMANS.portique.boss).toBe(true);
    expect(HUMANS.portique.flying).toBe(false);
    expect(HUMANS.portique.damage).toBe(0);
    expect(BOSS.reward.portique.or).toBeGreaterThan(0);
    expect(BOSS.reward.portique.adn).toBeGreaterThan(0);
    expect(P.escorte).toBeLessThan(1);
  });
  it('la carte de la planète 4 annonce le portique à l’assaut 22', () => {
    expect(bossPlanete(4).find((b) => b.id === 'portique')?.assaut).toBe(22);
    expect(bossPlanete(3).some((b) => b.id === 'portique')).toBe(false);
  });
});

describe('Portique-largueur : fronts et points de largage', () => {
  it('deux fronts, puis trois, puis quatre, jamais plus', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(portiqueFronts)).toEqual([2, 2, 3, 3, 4, 4, 4, 4]);
  });
  it('les points sont sur le cercle, bien répartis, et changent de place d’un largage à l’autre', () => {
    for (let k = 0; k < 6; k++) {
      const pts = portiquePoints(100, 50, 160, 50, k);
      expect(pts).toHaveLength(2 * portiqueFronts(k));
      for (let i = 0; i < pts.length; i += 2) {
        const d = Math.hypot(pts[i] - 100, pts[i + 1] - 50);
        expect(d).toBeGreaterThanOrEqual(P.anneau - 1e-9);
        expect(d).toBeLessThanOrEqual(P.anneau + 2 + 1e-9);
      }
    }
    expect(portiquePoints(0, 0, 50, 0, 0)).not.toEqual(portiquePoints(0, 0, 50, 0, 1));
    expect(portiquePoints(0, 0, 50, 0, 2)).toEqual(portiquePoints(0, 0, 50, 0, 2)); // pur
  });
  it('l’escouade grossit : un marcheur de plus dès le largage voulu', () => {
    expect(portiqueEscouade(0)).toHaveLength(P.soldats + P.incinerateurs);
    expect(portiqueEscouade(P.marcheurDes)).toHaveLength(P.soldats + P.incinerateurs + 1);
    expect(portiqueEscouade(P.marcheurDes)).toContain('marcheur');
  });
});

describe('Portique-largueur : cycle', () => {
  it('chargé, il avance et ne pose rien ; les points sont annoncés `marque` tics avant le largage', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    expect(h.cd3).toBe(0);
    const ev: SimEvent[] = [];
    run(s, 5 * TPS, ev);
    expect(h.pts).toBeUndefined();
    expect(ev.some((e) => e.type === 'portiqueMarque')).toBe(false);
    h.cd2 = P.marque + 3;
    run(s, 5, ev);
    expect(h.pts).toBeDefined();
    expect(h.pts).toHaveLength(2 * portiqueFronts(0));
    expect(ev.filter((e) => e.type === 'portiqueMarque')).toHaveLength(1);
  });
  it('au largage, une escouade tombe à chaque point, puis il est déchargé, arrêté, et les points disparaissent', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    h.cd2 = 3;
    const ev: SimEvent[] = [];
    run(s, 1, ev);
    expect(h.pts).toBeDefined(); // annoncé d'un coup si on arrive tard
    run(s, 4, ev);
    expect(ev.filter((e) => e.type === 'portiqueLargue')).toHaveLength(portiqueFronts(0));
    expect(ev.some((e) => e.type === 'debarquement')).toBe(true);
    expect(hors(s, h)).toBe(portiqueFronts(0) * portiqueEscouade(0).length);
    expect(h.drops).toBe(1);
    expect(h.cd3).toBe(1);
    expect(portiqueDecharge(h)).toBe(true);
    expect(h.pts).toBeUndefined();
    const x = h.x, y = h.y;
    run(s, 2 * TPS);
    expect(Math.hypot(h.x - x, h.y - y)).toBeLessThan(0.01);
  });
  it('vide pendant `decharge` tics, puis il se recharge et le cycle reprend avec un front de plus au bon moment', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    for (let k = 0; k < 3; k++) {
      h.cd2 = 2;
      run(s, 3);
      expect(h.cd3, 'largage ' + k).toBe(1);
      expect(h.drops).toBe(k + 1);
      h.cd2 = 2;
      run(s, 3);
      expect(h.cd3).toBe(0);
      expect(h.cd2).toBeGreaterThan(P.charge - 5);
    }
    expect(portiqueFronts(h.drops ?? 0)).toBe(3);
  });
  it('rien n’est largué quand le monde est déjà trop peuplé', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    for (let i = 0; i < P.foule + 5; i++) spawnHuman(s, 'soldat', s.brain.x + 30, s.brain.y + 30).ttl = 1e9;
    const avant = s.humans.size;
    h.cd2 = 2;
    run(s, 3);
    expect(h.cd3).toBe(1);
    expect(s.humans.size).toBeLessThanOrEqual(avant);
  });
  it('il s’arrête à la distance voulue du cerveau et ne le touche jamais', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 40, s.brain.y + 0.5);
    const pv = s.brain.hp, foule = P.foule;
    P.foule = 0; // sans ses escouades (qui sont des humains ordinaires), seul le portique agit : il ne touche jamais au cerveau
    try { run(s, 80 * TPS); } finally { P.foule = foule; }
    expect(Math.hypot(h.x - (s.brain.x + 0.5), h.y - (s.brain.y + 0.5))).toBeLessThanOrEqual(P.arret + 1);
    expect(h.drops).toBeGreaterThan(0);
    expect(s.brain.hp).toBe(pv);
  });
  it('hors de portée du cerveau, le cycle ne tourne pas', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 50, s.brain.y + 0.5);
    const cd = h.cd2;
    run(s, 10);
    expect(h.cd2).toBe(cd);
  });
});

describe('Portique-largueur : blindage et départ', () => {
  it('chargé il ne garde que `blinde` des dégâts, déchargé il en subit `ouvert` fois', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    const hp = h.hp;
    h.hp -= 100; run(s, 1);
    expect(hp - h.hp).toBeCloseTo(100 * P.blinde, 3);
    h.cd3 = 1; h.cd2 = 1e6;
    const hp2 = h.hp;
    h.hp -= 100; run(s, 1);
    expect(hp2 - h.hp).toBeCloseTo(100 * P.ouvert, 3);
  });
  it('un déluge de dégâts ne le tue pas d’un coup', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    h.hp -= h.maxHp * 5;
    run(s, 1);
    expect(s.humans.has(h.id)).toBe(true);
    expect(h.hp).toBeGreaterThan(h.maxHp * 0.5);
  });
  it('il repart de lui-même après avoir tenu trop longtemps près du cerveau, sans butin', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 20, s.brain.y + 0.5);
    h.cdn = 5;
    const ev: SimEvent[] = [];
    run(s, 10, ev);
    expect(ev.some((e) => e.type === 'bossRepart')).toBe(true);
    expect(h.cd3).toBe(3);
    expect(h.pts).toBeUndefined();
  });
});

describe('Portique-largueur : sauvegarde et déterminisme', () => {
  it('la phase, les points annoncés, les largages et le blindage traversent une sauvegarde', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    h.cd2 = P.marque + 2;
    run(s, 4);
    expect(h.pts).toBeDefined();
    const s2 = deserialize(serialize(s));
    const g = [...s2.humans.values()].find((x) => x.type === 'portique')!;
    expect(g.pts).toEqual(h.pts); expect(g.cd2).toBe(h.cd2); expect(g.cd3).toBe(h.cd3); expect(g.drops).toBe(h.drops); expect(g.bq).toBe(h.bq);
    expect(serialize(s2)).toBe(serialize(s));
  });
  it('un exemplaire abîmé dans une sauvegarde est reconstitué', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    h.pts = [1, 2];
    const brut = JSON.parse(serialize(s)) as { humans: { v: [number, { id: number; pts?: unknown; bq?: unknown; sx?: unknown; drops?: unknown }][] } };
    for (const [, x] of brut.humans.v) if (x.id === h.id) { x.pts = ['x', 1, 2]; x.bq = 'x'; x.sx = 'x'; x.drops = -3; }
    const g = deserialize(JSON.stringify(brut)).humans.get(h.id) as Human;
    expect(g.pts).toBeUndefined();
    expect(Number.isFinite(g.bq ?? NaN)).toBe(true);
    expect(g.sx).toBe(g.x);
    expect(g.drops).toBe(0);
  });
  it('deux parties de même graine donnent le même état, rechargée en pleine annonce comprise', () => {
    const faire = (): GameState => { const s = partie(); const h = portique(s, s.brain.x + 24, s.brain.y + 0.5); h.cd2 = P.marque + 20; run(s, 60); return s; };
    expect(serialize(faire())).toBe(serialize(faire()));
    const a = faire(), b = deserialize(serialize(a));
    run(a, 400); run(b, 400);
    expect(serialize(b)).toBe(serialize(a));
  });
});

describe('Portique-largueur : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    for (const t of [bossAnnonce('portique', 22), bossResume('portique'), bossConseil('portique'), bossArrivee('portique'), HUMANS.portique.desc ?? '']) {
      expect(t.length).toBeGreaterThan(20);
      expect(t).not.toMatch(TIRET);
      expect(t).not.toContain("'");
    }
    expect(bossAnnonce('portique', 22)).toContain('plusieurs fronts');
    expect(bossConseil('portique')).toContain('anneaux rouges');
  });
  it('préavis trois assauts avant, une fois par planète', () => {
    for (const n of [19, 20, 21]) {
      const pv = preavisBoss(4, 3, n, true, () => false);
      expect(pv?.id).toBe('boss-preavis:portique:4');
      expect(pv?.texte).toContain('plusieurs côtés');
      expect(pv?.texte).not.toMatch(TIRET);
    }
    expect(preavisBoss(4, 3, 19, true, (id) => id === 'boss-preavis:portique:4')).toBeNull();
    expect(preavisBoss(3, 3, 19, true, () => false)?.id).not.toBe('boss-preavis:portique:3');
    expect(preavisBoss(4, 3, 18, true, () => false)?.id).not.toBe('boss-preavis:portique:4');
  });
  it('la barre de boss montre la phase', () => {
    const s = partie();
    const h = portique(s, s.brain.x + 24, s.brain.y + 0.5);
    let b = bossBarre(s)!;
    expect(b.type).toBe('portique');
    expect(b.etat).toBe('chargé, blindé');
    h.pts = [0, 0, 1, 1];
    expect(bossBarre(s)!.etat).toContain('largage');
    h.cd3 = 1;
    b = bossBarre(s)!;
    expect(b.etat).toBe('déchargé, exposé');
    h.cd3 = 3;
    expect(bossBarre(s)!.etat).toBe('repart');
  });
  it('le prochain boss annoncé sur la planète 4, une fois le Croiseur passé, est le portique', () => {
    const s = partie();
    s.waves.number = 21;
    s.waves.phase = 'calme';
    expect(bossProchain(s)?.boss).toBe('portique');
    expect(bossProchain(s)?.assaut).toBe(22);
  });
});
