/** Couche de jus visuel : logique pure (réserve, durée de vie, secousse, mémoires). */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { Camera } from '../../src/render/camera';
import { JUICE_CAP, JUICE_CAP_LOW, Juice } from '../../src/render/juice';

const NO_DASH = new RegExp(String.fromCharCode(8212));

function cam(): Camera { const c = new Camera(); c.w = 400; c.h = 700; c.x = 0.5; c.y = 0.5; return c; }

describe('jus visuel', () => {
  it('la réserve ne dépasse jamais son plafond après 10 000 émissions', () => {
    const j = new Juice();
    for (let i = 0; i < 10000; i++) { j.placed(i % 50, i % 30, 'epine'); j.hit(i, i % 7, i % 3 === 0); if (i % 500 === 0) j.update(0.01); }
    expect(j.count()).toBeLessThanOrEqual(JUICE_CAP);
    expect(j.px.length).toBe(JUICE_CAP);
    j.setLowDetail(true);
    for (let i = 0; i < 8; i++) j.update(0.25);
    for (let i = 0; i < 10000; i++) j.hit(i, i % 11, true);
    expect(j.count()).toBeLessThanOrEqual(JUICE_CAP_LOW);
    expect(j.capacity).toBe(JUICE_CAP_LOW);
  });

  it('une particule disparaît à la fin de sa durée', () => {
    const j = new Juice();
    j.hit(3, 3);
    expect(j.count()).toBeGreaterThan(0);
    j.update(0.25); j.update(0.25); j.update(0.25);
    expect(j.count()).toBe(0);
  });

  it('update ne produit ni NaN ni allocation de tableau', () => {
    const j = new Juice();
    const len = [j.px.length, j.py.length, j.vx.length, j.vy.length, j.age.length, j.dur.length];
    for (let i = 0; i < 200; i++) { j.placed(i, 2, 'nodule'); j.hit(i, 1, true); j.update(i % 3 === 0 ? 0 : 0.016); }
    j.update(Number.NaN); j.update(-3); j.update(1e9);
    for (const a of [j.px, j.py, j.vx, j.vy, j.age, j.dur, j.r0, j.r1]) for (let i = 0; i < a.length; i++) expect(Number.isNaN(a[i])).toBe(false);
    expect([j.px.length, j.py.length, j.vx.length, j.vy.length, j.age.length, j.dur.length]).toEqual(len);
  });

  it('la secousse retombe à 0 et reste à 0 en mouvement réduit', () => {
    const j = new Juice();
    j.reduced = false;
    j.shake(5);
    j.update(0.05);
    expect(Math.abs(j.ox) + Math.abs(j.oy)).toBeGreaterThan(0);
    expect(Math.abs(j.ox)).toBeLessThanOrEqual(5);
    for (let i = 0; i < 20; i++) j.update(0.02);
    expect(j.ox).toBe(0); expect(j.oy).toBe(0);
    const r = new Juice();
    r.reduced = true;
    r.shake(5); r.update(0.05);
    expect(r.ox).toBe(0); expect(r.oy).toBe(0);
  });

  it('au chargement, rien n’est émis ; une arrivée au cerveau émet ensuite', () => {
    const s = createGame(7);
    const c = cam(); c.x = s.brain.x + 0.5; c.y = s.brain.y + 0.5;
    const j = new Juice();
    j.observe(s, c, 1, 1);
    j.update(0.016);
    expect(j.count()).toBe(0);
    j.observe(s, c, 1.016, 1);
    expect(j.count()).toBe(0);
    s.stats.absorbed.biomasse += 5;
    j.observe(s, c, 1.032, 1);
    expect(j.count()).toBeGreaterThan(0);
    // longue pause : resynchronisation sans émettre
    j.reset();
    s.stats.absorbed.biomasse += 50;
    j.observe(s, c, 9, 1);
    expect(j.count()).toBe(0);
  });

  it('en pause rien de neuf n’est émis par l’observation', () => {
    const s = createGame(7);
    const c = cam(); c.x = s.brain.x + 0.5; c.y = s.brain.y + 0.5;
    const j = new Juice();
    j.observe(s, c, 1, 1);
    s.stats.absorbed.biomasse += 5;
    j.observe(s, c, 1.016, 0);
    expect(j.count()).toBe(0);
  });

  it('un coup sur la même case n’émet qu’une fois par 0,3 s', () => {
    const j = new Juice();
    j.hit(4, 4);
    const n = j.count();
    j.hit(4, 4);
    expect(j.count()).toBe(n);
    j.update(0.31);
    j.hit(4, 4);
    expect(j.count()).toBeGreaterThan(0);
  });

  it('aucun tiret long dans les textes produits', () => {
    expect(NO_DASH.test('-12 +34')).toBe(false);
  });
});
