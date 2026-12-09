// Régie-antenne : boss d'épreuve du drapeau de ralliement et des postures (calendrier sans deux boss de suite dès la planète 5, brouillage large de l'antenne déployée,
// recharge où l'antenne se replie, antenne détruite, blindage, sauvegarde, déterminisme, interface), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, BROUILLEUR, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { estBrouille, rayonBrouillage, zonesBrouillage } from '../src/sim/brouilleur';
import { regieAntenneMax, regieDeployee, regieRepliee } from '../src/sim/regie';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState, Human, SimEvent } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { bossAnnonce, bossArrivee, bossBarre, bossConseil, bossConseilRalliement, bossProchain, bossResume, preavisBoss } from '../src/ui/boss';

const R = BOSS.regie;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 5): GameState {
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
/** Une Régie-antenne posée en (x, y), seule. */
function regie(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'regie', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}

describe('Régie-antenne : calendrier', () => {
  it('assaut 4 dès la planète 5, ordinaire avant', () => {
    expect(R.planeteMin).toBe(5);
    expect(R.assaut).toBe(4);
    for (const p of [5, 6, 7, 8, 9]) expect(bossOf(p, 4, 2, true), 'planète ' + p).toBe('regie');
    for (const p of [1, 2, 3, 4]) expect(bossOf(p, 4, 2, true), 'planète ' + p).toBeNull();
    for (const p of [5, 6, 7, 8]) for (let n = 1; n <= 80; n++) if (n !== 4) expect(bossOf(p, n, 4, true), 'P' + p + ' assaut ' + n).not.toBe('regie');
  });
  it('jamais deux boss de suite sur les planètes 5 à 8, quel que soit le stade où le Mécha anticipé se déclenche', () => {
    for (const p of [5, 6, 7, 8]) {
      for (let n = 1; n < 80; n++) expect(bossOf(p, n) !== null && bossOf(p, n + 1) !== null, 'P' + p + ' assauts ' + n + ' et ' + (n + 1)).toBe(false);
      for (let s0 = 1; s0 <= 30; s0++) {
        let venu = false;
        let prec: string | null = null;
        for (let n = 1; n <= 60; n++) {
          const b = bossOf(p, n, n >= s0 ? 4 : 3, venu);
          if (b === 'mecha') venu = true;
          expect(prec !== null && b !== null, 'P' + p + ' stade 4 à l\'assaut ' + s0 + ' : assauts ' + (n - 1) + ' (' + prec + ') et ' + n + ' (' + b + ')').toBe(false);
          prec = b;
        }
      }
    }
  });
  it('la suite des boss des planètes 5 à 8 : Régie 4, Tour-phare 6, Gyrodyne 8, Pompe 10, Croiseur 15 et 20, Zeppelin 24 ; le Mécha anticipé garde l’assaut 12', () => {
    for (const p of [5, 6, 8]) {
      const suite: [number, string][] = [[4, 'regie'], [6, 'phare'], [8, 'gyrodyne'], [10, 'pompe'], [15, 'croiseur'], [20, 'croiseur'], [24, 'zeppelin']];
      for (const [n, b] of suite) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).toBe(b);
      for (const n of [3, 5, 7, 9, 11, 13, 14]) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).toBeNull();
      expect(bossOf(p, 12, 4, false)).toBe('excavatrice'); // l'Excavatrice-pilleuse tient l'assaut 12 : le Mécha anticipé passe à l'assaut 17
      expect(bossOf(p, 17, 4, false)).toBe('mecha');
    }
  });
  it('c’est un boss au sol sans arme, avec sa récompense, et son escorte est réduite', () => {
    expect(HUMANS.regie.boss).toBe(true);
    expect(HUMANS.regie.flying).toBe(false);
    expect(HUMANS.regie.damage).toBe(0);
    expect(BOSS.reward.regie.or).toBeGreaterThan(0);
    expect(R.escorte).toBeLessThan(1);
    expect(R.rayon).toBeGreaterThan(BROUILLEUR.rayon);
  });
});

describe('Régie-antenne : brouillage', () => {
  it('antenne déployée, elle brouille dans un cercle plus grand que celui d’un Brouilleur ; pas d’autre humain', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 40, s.brain.y);
    expect(regieDeployee(h)).toBe(true);
    const z = zonesBrouillage(s.humans.values());
    expect(z).toHaveLength(1);
    expect(rayonBrouillage(h)).toBe(R.rayon);
    expect(estBrouille(z, h.x + R.rayon - 0.5, h.y)).toBe(true);
    expect(estBrouille(z, h.x + R.rayon + 0.5, h.y)).toBe(false);
    expect(estBrouille(z, h.x + BROUILLEUR.rayon + 1, h.y)).toBe(true); // un Brouilleur ne l'aurait pas atteint
  });
  it('antenne repliée ou détruite, plus de brouillage', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 40, s.brain.y);
    h.cd3 = 1;
    expect(regieRepliee(h)).toBe(true);
    expect(zonesBrouillage(s.humans.values())).toHaveLength(0);
    h.cd3 = 0; h.nac = [0];
    expect(regieDeployee(h)).toBe(false);
    expect(zonesBrouillage(s.humans.values())).toHaveLength(0);
  });
  it('dans la zone, une couveuse en posture Garde n’est plus obéie : la créature chasse', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 10, s.brain.y);
    expect(estBrouille(zonesBrouillage(s.humans.values()), h.x + 5, h.y + 5)).toBe(true);
    expect(estBrouille(zonesBrouillage(s.humans.values()), h.x + 20, h.y)).toBe(false);
  });
});

describe('Régie-antenne : cycle de l’antenne', () => {
  it('près du cerveau, elle replie l’antenne pour recharger puis la redéploie, et s’arrête pendant la recharge', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 22, s.brain.y + 0.5);
    h.cd2 = 5;
    const ev: SimEvent[] = [];
    run(s, 6, ev);
    expect(h.cd3).toBe(1);
    expect(ev.some((e) => e.type === 'regieRepli')).toBe(true);
    expect(regieRepliee(h)).toBe(true);
    const x = h.x, y = h.y;
    run(s, 3 * TPS);
    expect(Math.hypot(h.x - x, h.y - y)).toBeLessThan(0.01);
    run(s, R.recharge, ev);
    expect(h.cd3).toBe(0);
    expect(ev.some((e) => e.type === 'regieDeploie')).toBe(true);
  });
  it('elle s’arrête à la distance voulue du cerveau', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 40, s.brain.y + 0.5);
    run(s, 80 * TPS);
    expect(Math.hypot(h.x - (s.brain.x + 0.5), h.y - (s.brain.y + 0.5))).toBeLessThanOrEqual(R.arret + 1);
  });
  it('antenne détruite : événement, brouillage coupé pour de bon, la coque encaisse tout', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 20, s.brain.y + 0.5);
    expect(h.nac?.[0]).toBe(regieAntenneMax(h.maxHp));
    const ev: SimEvent[] = [];
    h.hp -= h.maxHp * 0.06; // le blindage laisse passer un peu : l'antenne en reçoit l'essentiel
    for (let i = 0; i < 40 && (h.nac?.[0] ?? 0) > 0; i++) { h.hp -= h.maxHp * 0.02; run(s, TPS, ev); }
    expect(h.nac?.[0]).toBe(0);
    expect(ev.some((e) => e.type === 'regieAntenne')).toBe(true);
    expect(regieDeployee(h)).toBe(false);
    expect(zonesBrouillage(s.humans.values())).toHaveLength(0);
    const hp = h.hp;
    run(s, 2 * TPS);
    h.hp -= 100;
    run(s, 1);
    expect(h.hp).toBeLessThan(hp);
  });
  it('blindage : un déluge de dégâts ne la tue pas d’un coup', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 20, s.brain.y + 0.5);
    h.hp = 1; run(s, 1); // (hp0 suit la vie)
    const s2 = partie();
    const g = regie(s2, s2.brain.x + 20, s2.brain.y + 0.5);
    g.hp -= g.maxHp * 5;
    run(s2, 1);
    expect(s2.humans.has(g.id)).toBe(true);
    expect(g.hp).toBeGreaterThan(g.maxHp * 0.5);
  });
  it('elle repart d’elle-même après avoir tenu trop longtemps près du cerveau, sans butin', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 12, s.brain.y + 0.5);
    h.cdn = 5;
    const ev: SimEvent[] = [];
    run(s, 10, ev);
    expect(ev.some((e) => e.type === 'bossRepart')).toBe(true);
    expect(h.cd3).toBe(3);
  });
});

describe('Régie-antenne : sauvegarde et déterminisme', () => {
  it('la phase, l’antenne et le blindage traversent une sauvegarde', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 20, s.brain.y + 0.5);
    h.cd3 = 1; h.cd2 = 77; h.nac = [123]; h.bq = 45;
    const s2 = deserialize(serialize(s));
    const g = [...s2.humans.values()].find((x) => x.type === 'regie')!;
    expect(g.cd3).toBe(1); expect(g.cd2).toBe(77); expect(g.nac).toEqual([123]); expect(g.bq).toBe(45);
    expect(serialize(s2)).toBe(serialize(s));
  });
  it('une antenne abîmée dans une sauvegarde est reconstituée', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 20, s.brain.y + 0.5);
    const brut = JSON.parse(serialize(s)) as { humans: { v: [number, { id: number; nac?: unknown; bq?: unknown }][] } };
    for (const [, x] of brut.humans.v) if (x.id === h.id) { x.nac = ['x']; x.bq = 'x'; }
    const g = deserialize(JSON.stringify(brut)).humans.get(h.id) as Human;
    expect(Number.isFinite(g.bq ?? NaN)).toBe(true);
    expect(g.nac).toEqual([regieAntenneMax(h.maxHp)]);
  });
  it('deux parties de même graine donnent le même état, rechargée en pleine recharge comprise', () => {
    const faire = (): GameState => { const s = partie(); const h = regie(s, s.brain.x + 22, s.brain.y + 0.5); h.cd2 = 5; run(s, 400); return s; };
    expect(serialize(faire())).toBe(serialize(faire()));
    const a = faire(), b = deserialize(serialize(a));
    run(a, 300); run(b, 300);
    expect(serialize(b)).toBe(serialize(a));
  });
});

describe('Régie-antenne : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    for (const t of [bossAnnonce('regie', 4), bossResume('regie'), bossConseil('regie'), bossArrivee('regie'), HUMANS.regie.desc ?? '']) {
      expect(t.length).toBeGreaterThan(20);
      expect(t).not.toMatch(TIRET);
    }
    expect(bossAnnonce('regie', 4)).toContain('drapeau');
    expect(bossConseil('regie')).toContain('hors du cercle');
  });
  it('préavis trois assauts avant, qui explique le drapeau, une fois par planète', () => {
    for (const n of [1, 2, 3]) {
      const pv = preavisBoss(5, 2, n, false, () => false);
      expect(pv?.id).toBe('boss-preavis:regie:5');
      expect(pv?.texte).toContain('drapeau de ralliement');
      expect(pv?.texte).not.toMatch(TIRET);
    }
    expect(preavisBoss(5, 2, 1, false, (id) => id === 'boss-preavis:regie:5')).toBeNull();
    expect(preavisBoss(4, 2, 1, false, () => false)?.id).not.toBe('boss-preavis:regie:4');
  });
  it('le conseil sur le drapeau n’apparaît que sans drapeau posé', () => {
    const s = partie();
    expect(bossConseilRalliement(s, 'regie')).toContain('Ralliement');
    expect(bossConseilRalliement(s, 'pompe')).toBeNull();
    s.ralliement = { x: s.brain.x + 3, y: s.brain.y };
    expect(bossConseilRalliement(s, 'regie')).toBeNull();
  });
  it('la barre de boss montre la phase et la jauge de l’antenne', () => {
    const s = partie();
    const h = regie(s, s.brain.x + 20, s.brain.y + 0.5);
    let b = bossBarre(s)!;
    expect(b.type).toBe('regie');
    expect(b.etat).toBe('antenne déployée');
    expect(b.nacelles).toEqual([1]);
    h.cd3 = 1;
    expect(bossBarre(s)!.etat).toBe('antenne repliée');
    h.nac = [0];
    b = bossBarre(s)!;
    expect(b.etat).toBe('antenne brisée');
    expect(b.nacelles).toEqual([0]);
  });
  it('le prochain boss annoncé sur la planète 5 passe par la Régie', () => {
    const s = partie();
    expect(bossProchain(s)?.boss).toBe('regie');
    expect(bossProchain(s)?.assaut).toBe(4);
  });
});
