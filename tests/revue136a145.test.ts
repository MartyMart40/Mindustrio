// Revue des versions 136 à 145 : un essai par bogue prouvé puis corrigé.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState, Human } from '../src/sim/types';
import { marquesPortiqueDansVue, PORTIQUE_MARQUE_MARGE } from '../src/render/portiqueDessin';
import { EPINE_EN_ASSAUT, ligneAssaut } from '../src/ui/assautLigne';
import { bossRepartTexte } from '../src/ui/boss';
import { portiqueBlindageTexte } from '../src/ui/codex';
import { num } from '../src/ui/dom';
import { objectiveList } from '../src/ui/objectives';

const P = BOSS.portique;

function portiqueSeul(s: GameState, x: number, y: number): Human {
  s.waves.timer = 1e9;
  const h = spawnHuman(s, 'portique', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}

describe('Portique-largueur : les anneaux de largage se voient même quand le portique est hors champ', () => {
  it('à l’annonce, les points sont autour du cerveau, loin du portique : une vue centrée sur le cerveau ne contient pas le portique', () => {
    const s = createGame(4, { planet: 4 });
    const h = portiqueSeul(s, s.brain.x + 0.5, s.brain.y + 27);
    h.cd2 = P.marque + 2;
    for (let i = 0; i < 4 && h.pts === undefined; i++) { tick(s); s.events.length = 0; }
    expect(h.pts).toBeDefined();
    // vue de 58 x 36 tuiles centrée sur le cerveau (1280 x 800 au zoom 22) : le portique en est sorti, ses anneaux y sont
    const bx = s.brain.x + 0.5, by = s.brain.y + 0.5;
    const x0 = bx - 29, x1 = bx + 29, y0 = by - 18, y1 = by + 18;
    expect(h.y > y1 + 3).toBe(true);
    expect(marquesPortiqueDansVue(h, x0, y0, x1, y1)).toBe(true);
  });
  it('rien à dessiner sans annonce, une fois déchargé, au départ, ou quand les points sont hors de la vue', () => {
    const pts = [10, 0, -10, 0];
    expect(marquesPortiqueDansVue({ cd3: 0, pts: undefined }, -50, -50, 50, 50)).toBe(false);
    expect(marquesPortiqueDansVue({ cd3: 1, pts }, -50, -50, 50, 50)).toBe(false);
    expect(marquesPortiqueDansVue({ cd3: 3, pts }, -50, -50, 50, 50)).toBe(false);
    expect(marquesPortiqueDansVue({ cd3: 0, pts }, 30, 30, 60, 60)).toBe(false);
    expect(marquesPortiqueDansVue({ cd3: 0, pts }, 10 + PORTIQUE_MARQUE_MARGE - 0.5, -5, 40, 5)).toBe(true);
    expect(marquesPortiqueDansVue({ cd3: 0, pts: [] }, -50, -50, 50, 50)).toBe(false);
  });
});

describe('Portique-largueur : le texte du blindage dit ce que la simulation applique', () => {
  /** Perte de vie par seconde (part de la vie maximale) sous un déluge de dégâts, dans la phase `phase`, une fois la réserve vidée. */
  function perteParSeconde(phase: 0 | 1): number {
    const s = createGame(4, { planet: 4 });
    const h = portiqueSeul(s, s.brain.x + 24, s.brain.y + 0.5);
    h.cd3 = phase; h.cd2 = 1e6; h.cdn = 1e9;
    for (let i = 0; i < 5 * TPS; i++) { h.hp -= h.maxHp; tick(s); s.events.length = 0; }
    const hp = h.hp;
    for (let i = 0; i < 10 * TPS; i++) { h.hp -= h.maxHp; tick(s); s.events.length = 0; }
    return (hp - h.hp) / h.maxHp / 10;
  }
  it('chargé : plafond x blinde par seconde ; déchargé : plafond x ouvert (plus que le plafond seul)', () => {
    expect(perteParSeconde(0)).toBeCloseTo(P.plafond * P.blinde, 5);
    expect(perteParSeconde(1)).toBeCloseTo(P.plafond * P.ouvert, 5);
    expect(perteParSeconde(1)).toBeGreaterThan(P.plafond);
  });
  it('le Codex annonce ces deux plafonds, pas le plafond brut', () => {
    const t = portiqueBlindageTexte();
    const pct = (v: number): string => num(v * 100, 2);
    expect(t).toContain(pct(P.plafond * P.blinde) + ' %');
    expect(t).toContain(pct(P.plafond * P.ouvert) + ' %');
    expect(t).not.toMatch(new RegExp('plus de ' + pct(P.plafond) + ' %'));
    expect(t).not.toMatch(new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']'));
  });
});

describe('Ligne d’assaut : l’objectif « épine » ne dit plus « bientôt » en plein assaut', () => {
  it('pendant l’assaut, la ligne reprend la phrase de la pastille', () => {
    const s = createGame(7);
    const epine = objectiveList(s).find((o) => o.id === 'epine');
    expect(epine).toBeDefined();
    expect(epine!.text).toMatch(/bientôt/); // la phrase de la liste, valable en calme
    s.waves.phase = 'assaut';
    const l = ligneAssaut(s, null, epine!);
    expect(l?.genre).toBe('objectif');
    expect(l?.texte).toBe(EPINE_EN_ASSAUT);
    expect(l?.texte).not.toMatch(/bientôt/);
  });
});

describe('Boss qui repart : le conseil suit le boss', () => {
  it('le Portique-largueur, boss au sol, repart de lui-même : aucun conseil antiaérien', () => {
    const s = createGame(4, { planet: 4 });
    const h = portiqueSeul(s, s.brain.x + 20, s.brain.y + 0.5);
    h.cdn = 2;
    const ev: string[] = [];
    for (let i = 0; i < 5; i++) { tick(s); for (const e of s.events) if (e.type === 'bossRepart') ev.push(e.boss); s.events.length = 0; }
    expect(ev).toEqual(['portique']);
    expect(HUMANS.portique.flying).toBe(false);
    const t = bossRepartTexte('portique');
    expect(t).toContain(HUMANS.portique.name);
    expect(t).toContain('pas de butin');
    expect(t).not.toMatch(/antiaérienne/);
    expect(t).toMatch(/déchargé/);
  });
  it('les boss volants gardent le conseil antiaérien, les autres boss au sol ne l’ont pas', () => {
    expect(bossRepartTexte('gyrodyne')).toMatch(/antiaérienne/);
    expect(bossRepartTexte('zeppelin')).toMatch(/antiaérienne/);
    for (const b of ['regie', 'phare', 'moissonneuse', 'excavatrice'] as const) expect(bossRepartTexte(b)).not.toMatch(/antiaérienne/);
    expect(bossRepartTexte('excavatrice')).toContain(HUMANS.excavatrice.name);
    expect(bossRepartTexte('excavatrice')).toContain('pas de butin');
    expect(bossRepartTexte('excavatrice')).toMatch(/bourre/);
    const tiret = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');
    for (const b of ['portique', 'gyrodyne', 'regie', 'excavatrice'] as const) expect(bossRepartTexte(b)).not.toMatch(tiret);
  });
});

describe('Portique-largueur : une minuterie de phase illisible dans une sauvegarde ne fige pas le cycle', () => {
  it('cd2 abîmé : il repart d’une charge entière et largue de nouveau', () => {
    const s = createGame(4, { planet: 4 });
    const h = portiqueSeul(s, s.brain.x + 24, s.brain.y + 0.5);
    const brut = JSON.parse(serialize(s)) as { humans: { v: [number, { id: number; cd2?: unknown }][] } };
    for (const [, x] of brut.humans.v) if (x.id === h.id) x.cd2 = 'x';
    const s2 = deserialize(JSON.stringify(brut));
    const g = s2.humans.get(h.id) as Human;
    expect(g.cd2).toBe(P.charge);
    let largages = 0;
    for (let i = 0; i < P.charge + 2 * TPS; i++) { tick(s2); for (const e of s2.events) if (e.type === 'portiqueLargue') largages++; s2.events.length = 0; }
    expect(Number.isFinite(g.cd2)).toBe(true);
    expect(largages).toBeGreaterThan(0);
  });
});
