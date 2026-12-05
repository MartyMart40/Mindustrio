/** Automatisation au doigt (lot 2) : gestes du guide, textes, préférence, consigne pour toutes. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { createGame } from '../../src/sim/sim';
import { canOrder } from '../../src/sim/orders';
import { serialize } from '../../src/sim/save';
import type { GameState, Organ, OrganId } from '../../src/sim/types';
import { tkey } from '../../src/sim/types';
import { bilanGeste, gesteDuGuide, messageRegle, texteGeste } from '../../src/ui/auto';
import type { Geste } from '../../src/ui/auto';
import { PREFS, defaultPref } from '../../src/ui/confort';
import { consigneModel, consignesAuxAutres } from '../../src/ui/consignes';
import { NOUVEAUTES } from '../../src/ui/nouveautes';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');
const hudSrc = readFileSync('src/ui/hud.ts', 'utf8') as string;
const css = readFileSync('src/ui/style.css', 'utf8') as string;

let nextId = 7000;
function addOrgan(s: GameState, type: OrganId, x: number, y: number, extra: Partial<Organ> = {}): Organ {
  const o = { id: nextId++, type, x, y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0, ...extra } as Organ;
  s.organs.set(o.id, o);
  return o;
}
function game(wave: number): GameState {
  const s = createGame(7);
  s.waves.number = wave;
  s.waves.phase = 'calme';
  s.waves.dir = 0;
  s.stock.biomasse = 500;
  return s;
}
const plan = (n: number, valides = n) => ({
  poses: Array.from({ length: n }, (_, i) => ({ organ: 'epine' as OrganId, x: i, y: 0 })),
  cout: { biomasse: 25 * n },
  valides,
});

describe('gesteDuGuide', () => {
  it('null pour les conseils sans geste et sans conseil', () => {
    const s = game(5);
    expect(gesteDuGuide(s, 'def-revenu')).toBeNull();
    expect(gesteDuGuide(s, 'def-rebrancher')).toBeNull(); // rien de coupé
    expect(gesteDuGuide(s, undefined)).toBeNull();
    expect(gesteDuGuide(s, '')).toBeNull();
  });
  it('null pendant un assaut, après la défaite et sans stock', () => {
    const s = game(5);
    s.waves.phase = 'assaut';
    expect(gesteDuGuide(s, 'def-renforcer')).toBeNull();
    const t = game(5);
    t.gameOver = true as never;
    expect(gesteDuGuide(t, 'def-renforcer')).toBeNull();
    const u = game(5);
    u.stock.biomasse = 0;
    expect(gesteDuGuide(u, 'def-renforcer')).toBeNull();
  });
  it('renforcer : des épines et un plan qui ne modifie pas l’état', () => {
    const s = game(5);
    const avant = serialize(s);
    const g = gesteDuGuide(s, 'def-renforcer');
    if (g) {
      expect(g.genre).toBe('renforcer');
      expect(g.organ).toBe('epine');
      expect(g.plan.poses.length).toBeGreaterThan(0);
    }
    expect(serialize(s)).toBe(avant);
  });
});

describe('textes du geste', () => {
  const r = (n: number, valides?: number): Geste => ({ genre: 'remplacer', plan: plan(n, valides) });
  const e = (n: number, organ: OrganId = 'epine', manque = n): Geste => ({ genre: 'renforcer', plan: { ...plan(n), poses: plan(n).poses.map((p) => ({ ...p, organ })) }, organ, manque });
  it('remplacer : pluriel, singulier, partiel', () => {
    expect(texteGeste(r(3)).text).toBe('Remplacer 3 organes : 75 de biomasse');
    expect(texteGeste(r(1)).text).toBe('Remplacer 1 organe : 25 de biomasse');
    expect(texteGeste(r(2, 5)).text).toBe('Remplacer 2 organes : 50 de biomasse (2 sur 5)');
    expect(texteGeste(r(3)).action).toBe('Poser');
  });
  it('renforcer : épines, aiguillons, partiel', () => {
    expect(texteGeste(e(3)).text).toBe('3 épines sur la route : 75 de biomasse');
    expect(texteGeste(e(1)).text).toBe('1 épine sur la route : 25 de biomasse');
    expect(texteGeste(e(2, 'aiguillon')).text).toMatch(/^2 aiguillons sur la route/);
    expect(texteGeste(e(2, 'epine', 5)).text).toMatch(/\(2 sur 5\)$/);
  });
  it('bilans et règle', () => {
    expect(bilanGeste(r(3), 3)).toBe('3 organes remplacés.');
    expect(bilanGeste(r(1), 1)).toBe('1 organe remplacé.');
    expect(bilanGeste(e(3), 3)).toBe('3 épines posées sur la route.');
    expect(bilanGeste(e(3), 0)).toBe('Rien n’a pu être posé.');
    expect(messageRegle(2, { biomasse: 50 })).toBe('Remplacé seul : 2 organes, 50 de biomasse.');
  });
  it('aucun tiret long dans les textes', () => {
    for (const g of [r(3), r(1), r(2, 5), e(3), e(2, 'aiguillon', 4)]) {
      expect(texteGeste(g).text).not.toMatch(NO_DASH);
      expect(bilanGeste(g, 0)).not.toMatch(NO_DASH);
      expect(bilanGeste(g, 2)).not.toMatch(NO_DASH);
    }
    expect(messageRegle(1, { biomasse: 25 })).not.toMatch(NO_DASH);
    expect(PREFS.find((p) => p.key === 'autoRemplace')!.label).not.toMatch(NO_DASH);
    expect(JSON.stringify(NOUVEAUTES)).not.toMatch(NO_DASH);
  });
  it('les messages restent courts', () => {
    expect(messageRegle(2, { biomasse: 50 }).length).toBeLessThanOrEqual(60);
    expect(bilanGeste(e(6, 'aiguillon'), 6).length).toBeLessThanOrEqual(60);
  });
});

describe('préférence Remplacer seul', () => {
  it('existe, allumée au doigt, éteinte à la souris', () => {
    const p = PREFS.find((q) => q.key === 'autoRemplace');
    expect(p).toBeDefined();
    expect(p!.choices.map((c) => c.value)).toEqual(['non', 'oui']);
    expect(defaultPref('autoRemplace', true)).toBe('oui');
    expect(defaultPref('autoRemplace', false)).toBe('non');
  });
});

describe('consigne pour les autres', () => {
  it('trois couveuses dont une conforme : une seule commande valide', () => {
    const s = game(5);
    const a = addOrgan(s, 'couveuse', 6, 0, { posture: 'garde' } as Partial<Organ>);
    const b = addOrgan(s, 'couveuse', 8, 0, { posture: 'garde' } as Partial<Organ>);
    const c = addOrgan(s, 'couveuse', 10, 0);
    const cmds = consignesAuxAutres(s.organs, a.id);
    expect(cmds.length).toBe(1);
    expect(cmds[0]).toMatchObject({ type: 'consigne', id: c.id, posture: 'garde' });
    for (const cm of cmds) { const k = cm as { id: number; hatch?: never; posture?: never }; expect(canOrder(s, k.id, k.hatch, k.posture).ok).toBe(true); }
    expect(b.id).not.toBe(c.id);
  });
  it('une épine : rien', () => {
    const s = game(5);
    const e = addOrgan(s, 'epine', 6, 0);
    addOrgan(s, 'epine', 8, 0);
    expect(consignesAuxAutres(s.organs, e.id)).toEqual([]);
  });
  it('libellés du bouton', () => {
    const s = game(5);
    const a = addOrgan(s, 'couveuse', 6, 0, { posture: 'garde' } as Partial<Organ>);
    addOrgan(s, 'couveuse', 8, 0);
    expect(consigneModel(a, 1)!.tous).toBe('Appliquer à l’autre couveuse');
    expect(consigneModel(a, 2)!.tous).toBe('Appliquer aux 2 autres couveuses');
    expect(consigneModel(a, 0)!.tous).toBe('');
  });
});

describe('nouveautés et sources', () => {
  it('la version 16 ou plus est en tête, la plus ancienne part', () => {
    expect(NOUVEAUTES[0].version).toBeGreaterThanOrEqual(16);
    expect(NOUVEAUTES.length).toBeGreaterThan(0);
    expect(NOUVEAUTES.length).toBeLessThanOrEqual(6);
  });
  it('le bouton Fais-le est dans le HUD et la feuille de style', () => {
    expect(hudSrc).toContain('Fais-le');
    expect(hudSrc).toContain('vx-obj-do');
    expect(css).toContain('.vx-obj-do');
    expect(css).toContain('.vx-ord-all');
  });
});

describe('spawner suggéré pour un gisement hors du tapis', () => {
  it('null si la cible est sur le tapis, plan d’un spawner au bord sinon, sans toucher à l’état', async () => {
    const { planSpawner } = await import('../../src/sim/auto');
    const { gesteSpawner } = await import('../../src/ui/auto');
    const { tkey } = await import('../../src/sim/types');
    const s = game(1);
    s.evo.stage = 2;
    s.stock.fer = 100;
    const sur = [...s.tapis][0];
    const x0 = Math.floor(sur / 65536) - 32768, y0 = (sur % 65536) - 32768;
    expect(planSpawner(s, { x: x0, y: y0 }).poses.length).toBe(0);
    let cible = { x: 0, y: 0 };
    let maxX = -1e9;
    for (const k of s.tapis) { const x = Math.floor(k / 65536) - 32768; if (x > maxX) { maxX = x; cible = { x: x + 6, y: (k % 65536) - 32768 }; } }
    expect(s.tapis.has(tkey(cible.x, cible.y))).toBe(false);
    const avant = s.tapis.size;
    const p = planSpawner(s, cible);
    const p2 = planSpawner(s, cible);
    expect(p).toEqual(p2);
    expect(s.tapis.size).toBe(avant);
    if (p.poses.length) {
      expect(p.poses[0].organ).toBe('spawner');
      const g = gesteSpawner(s, cible, 2);
      expect(g).not.toBeNull();
      const t = texteGeste(g as Geste);
      expect(t.action).toBe('Poser');
      expect(NO_DASH.test(t.text + bilanGeste(g as Geste, 1))).toBe(false);
    }
    s.stock.biomasse = 0;
    expect(planSpawner(s, cible).poses.length).toBe(0);
  });
  it('la préférence existe et la suggestion est offerte par défaut au doigt', () => {
    expect(defaultPref('suggSpawner', true)).toBe('oui');
  });
});

describe('geste Rebrancher', () => {
  function coupe(s: GameState, n: number, dx = 9, dy = 3): void {
    const bx = s.brain.x + dx, by = s.brain.y + dy;
    for (let i = 0; i < n; i++) s.segments.set(tkey(bx + i, by), { x: bx + i, y: by, parent: i ? tkey(bx + i - 1, by) : -1, hp: 10, maxHp: 10, flowed: 0, level: 1, connected: false } as never);
  }
  it('propose un tentacule qui reconnecte la branche, sans toucher à l’état, et le dit dans la barre', () => {
    const s = game(5);
    coupe(s, 6);
    const avant = serialize(s);
    const g = gesteDuGuide(s, 'def-rebrancher')!;
    expect(g).not.toBeNull();
    expect(serialize(s)).toEqual(avant);
    expect(g.genre).toBe('rebrancher');
    expect(g.rebranche!.pousses.length).toBe(1);
    const t = texteGeste(g);
    expect(t.action).toBe('Pousser');
    expect(t.text).toMatch(/^Rebrancher 1 branche coupée \(6 segments\) : /);
    expect(t.text).toMatch(/biomasse/);
    expect(bilanGeste(g, 1)).toMatch(/rebranchée/);
    expect(bilanGeste(g, 2)).toMatch(/2 branches rebranchées/);
    expect(bilanGeste(g, 0)).toBe('Rien n’a pu être posé.');
    for (const x of [t.text, bilanGeste(g, 1), bilanGeste(g, 2)]) expect(x).not.toMatch(NO_DASH);
  });
  it('null sans biomasse ou pendant un assaut', () => {
    const s = game(5);
    coupe(s, 6);
    s.stock.biomasse = 0;
    expect(gesteDuGuide(s, 'def-rebrancher')).toBeNull();
    const t = game(5);
    coupe(t, 6);
    t.waves.phase = 'assaut';
    expect(gesteDuGuide(t, 'def-rebrancher')).toBeNull();
  });
});
