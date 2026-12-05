import { describe, expect, it } from 'vitest';
import { CAP_HAUTE, Traces, hacher, opaciteTrace, reglagesTraces } from '../../src/render/traces';
import type { Fx } from '../../src/sim/types';

const fx = (kind: Fx['kind'], x: number, y: number, humain: boolean, id?: string, x1 = x, y1 = y): Fx => ({ kind, x1, y1, x2: x, y2: y, ttl: 10, humain, ...(id ? { id } : {}) });

/** Traces prêtes : un premier passage synchronise le temps, comme au chargement d'une partie. */
function prete(qualite = 'haute', lowDetail = false, calm = false): Traces {
  const T = new Traces();
  T.regler(reglagesTraces(qualite, lowDetail, calm));
  T.observer([], 0);
  return T;
}

describe('réglages par qualité', () => {
  it('Haute : plafond 160 et tous les types', () => {
    const r = reglagesTraces('haute', false, false);
    expect(r.cap).toBe(CAP_HAUTE);
    expect(r.cap).toBe(160);
    expect(r.kinds.size).toBe(8);
  });
  it('Basse : presque rien, seulement cratères et débris', () => {
    const r = reglagesTraces('basse', false, false);
    expect(r.cap).toBeLessThanOrEqual(30);
    expect([...r.kinds].sort()).toEqual(['crater', 'debris']);
  });
  it('Moyenne : moitié moins, sans ailes', () => {
    const r = reglagesTraces('moyenne', false, false);
    expect(r.cap).toBe(80);
    expect(r.kinds.has('aile')).toBe(false);
    expect(r.kinds.has('cadavreH')).toBe(true);
  });
  it('Auto : Haute tant que la résolution adaptative ne baisse pas, Moyenne ensuite', () => {
    expect(reglagesTraces('auto', false, false).cap).toBe(160);
    expect(reglagesTraces('auto', true, false).cap).toBe(80);
  });
  it('Effets réduits : pas d\'animation, même plafond', () => {
    const r = reglagesTraces('haute', false, true);
    expect(r.anime).toBe(false);
    expect(r.cap).toBe(160);
    expect(reglagesTraces('haute', false, false).anime).toBe(true);
  });
});

describe('estompage', () => {
  it('opaque au début, nul à la fin, décroissant entre les deux', () => {
    expect(opaciteTrace(0, 30)).toBe(1);
    expect(opaciteTrace(11, 30)).toBe(1);
    expect(opaciteTrace(30, 30)).toBe(0);
    expect(opaciteTrace(45, 30)).toBe(0);
    let prev = 1;
    for (let a = 12; a < 30; a += 1) { const o = opaciteTrace(a, 30); expect(o).toBeLessThanOrEqual(prev); prev = o; }
    expect(opaciteTrace(21, 30)).toBeGreaterThan(0.2);
    expect(opaciteTrace(21, 30)).toBeLessThan(0.8);
  });
  it('durée invalide : rien', () => {
    expect(opaciteTrace(1, 0)).toBe(0);
    expect(opaciteTrace(1, NaN)).toBe(0);
  });
  it('les traces expirent et sont purgées au fil des tics', () => {
    const T = prete();
    T.ajouter('crater', 'bombe', 5, 5, 1.2);
    expect(T.liste.length).toBe(1);
    // le cratère dure 45 s de jeu (30 tics par seconde)
    let tic = 0;
    while (tic < 30 * 50) { tic += 30; T.observer([], tic); }
    expect(T.liste.length).toBe(0);
  });
  it('un cadavre dure entre 20 et 40 secondes', () => {
    const T = prete();
    for (let i = 0; i < 40; i++) T.ajouter('cadavreH', 'soldat', i * 3, 2, 0.6);
    for (const t of T.liste) { expect(t.dur).toBeGreaterThanOrEqual(20); expect(t.dur).toBeLessThanOrEqual(40); }
    const durees = new Set(T.liste.map((t) => Math.round(t.dur)));
    expect(durees.size).toBeGreaterThan(5);
  });
});

describe('plafond strict', () => {
  it('jamais plus de 160 traces, les plus vieilles partent d\'abord', () => {
    const T = prete();
    for (let i = 0; i < 400; i++) T.ajouter('cadavreH', 'soldat', (i % 40) * 3, Math.floor(i / 40) * 3, 0.6);
    expect(T.liste.length).toBe(160);
    // les 160 dernières sont conservées (la plus ancienne gardée est la 241e ajoutée)
    expect(T.liste[0].x).toBe((240 % 40) * 3);
    expect(T.liste[0].y).toBe(Math.floor(240 / 40) * 3);
  });
  it('baisser la qualité retire tout de suite le surplus et les types refusés', () => {
    const T = prete();
    for (let i = 0; i < 100; i++) T.ajouter('cadavreB', 'rampant', i * 2, 0, 0.5);
    T.ajouter('crater', 'bombe', 300, 300, 1.5);
    T.regler(reglagesTraces('basse', false, false));
    expect(T.liste.length).toBe(1);
    expect(T.liste[0].kind).toBe('crater');
  });
  it('en Basse, un cadavre est refusé et le plafond reste respecté', () => {
    const T = prete('basse');
    T.ajouter('cadavreH', 'soldat', 1, 1, 0.6);
    expect(T.liste.length).toBe(0);
    for (let i = 0; i < 100; i++) T.ajouter('crater', 'bombe', i * 5, 0, 1.2);
    expect(T.liste.length).toBe(24);
  });
  it('les flaques répétées au même endroit se fusionnent et ne chassent pas les cadavres', () => {
    const T = prete();
    T.ajouter('cadavreH', 'soldat', 0, 0, 0.6);
    for (let i = 0; i < 200; i++) T.ajouter('flaque', 'acide', 10 + (i % 2) * 0.1, 10, 0.5);
    expect(T.liste.filter((t) => t.kind === 'flaque').length).toBe(1);
    for (let i = 0; i < 200; i++) T.ajouter('flaque', 'acide', 20 + i * 3, 10, 0.5);
    expect(T.liste.filter((t) => t.kind === 'flaque').length).toBeLessThanOrEqual(50);
    expect(T.liste.some((t) => t.kind === 'cadavreH')).toBe(true);
  });
});

describe('naissance depuis la simulation', () => {
  it('mort d\'une bibitte au sol : carapace ; volante : carapace et deux ailes', () => {
    const T = prete();
    T.observer([fx('mort', 4, 4, false, 'rampant')], 1);
    expect(T.liste.map((t) => t.kind)).toEqual(['cadavreB']);
    T.observer([fx('mort', 9, 9, false, 'libellule')], 2);
    expect(T.liste.filter((t) => t.kind === 'aile').length).toBe(2);
    expect(T.liste.filter((t) => t.kind === 'cadavreB').length).toBe(2);
  });
  it('bombe vivante : un cratère par événement, pas de carapace', () => {
    const T = prete();
    T.observer([fx('mort', 4, 4, false, 'bombe')], 1);
    expect(T.liste.length).toBe(0);
    T.depuisEvenement({ type: 'bombe', x: 4, y: 4, r: 3 });
    expect(T.liste.map((t) => t.kind)).toEqual(['crater']);
  });
  it('mort d\'un humain : cadavre ; boss : rien ; bastion : débris', () => {
    const T = prete();
    T.observer([fx('mort', 1, 1, true, 'soldat'), fx('mort', 30, 1, true, 'mecha'), fx('mort', 60, 1, true, 'bastion')], 1);
    expect(T.liste.map((t) => t.kind).sort()).toEqual(['cadavreH', 'debris']);
  });
  it('crachat : flaque ; lance-flammes : brûlure ; obus : cratère ; tentacule coupé : sève', () => {
    const T = prete();
    T.observer([fx('acide', 3, 3, false), fx('flamme', 20, 3, true, undefined, 19, 3), fx('tir', 40, 3, true, 'artilleur', 30, 3)], 1);
    T.depuisEvenement({ type: 'coupe', x: 70, y: 3 });
    T.depuisEvenement({ type: 'explosion', x: 90, y: 3 });
    expect(T.liste.map((t) => t.kind)).toEqual(['flaque', 'brulure', 'crater', 'seve', 'crater']);
  });
  it('un effet n\'est lu qu\'une fois', () => {
    const T = prete();
    const a = fx('mort', 4, 4, false, 'rampant');
    T.observer([a], 1); T.observer([a], 2); T.observer([a], 3);
    expect(T.liste.length).toBe(1);
  });
  it('un retour en arrière du temps (chargement) vide tout sans rejouer les effets', () => {
    const T = prete();
    const a = fx('mort', 4, 4, false, 'rampant');
    T.observer([], 100);
    T.observer([a], 101);
    expect(T.liste.length).toBe(1);
    const b = fx('mort', 5, 5, false, 'rampant');
    T.observer([b], 5);
    expect(T.liste.length).toBe(0);
  });
  it('Basse : aucune flaque ni cadavre ne naît', () => {
    const T = prete('basse');
    T.observer([fx('acide', 3, 3, false), fx('mort', 4, 4, true, 'soldat')], 1);
    expect(T.liste.length).toBe(0);
  });
});

describe('hachage', () => {
  it('stable et dans [0, 1[', () => {
    expect(hacher(3.5, 8, 2)).toBe(hacher(3.5, 8, 2));
    for (let i = 0; i < 200; i++) { const h = hacher(i, i * 7, i % 5); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(1); }
    expect(hacher(1, 2)).not.toBe(hacher(2, 1));
  });
});
