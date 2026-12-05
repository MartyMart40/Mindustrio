/** Grands moments à l'écran : courbes pures du liseré, de la lueur et de l'onde de stade. */
import { describe, expect, it } from 'vitest';
import { COULEURS_STADE, LISERE_DUREE, LUEUR_DUREE, ONDE_PORTEE, couleurStade, lisereAlpha, lueurAlpha, ondeRayon, poidsBords } from '../../src/render/moments';
import { Juice } from '../../src/render/juice';
import { createGame } from '../../src/sim/sim';

describe('liseré d\'assaut', () => {
  it('est nul avant, après la durée et monte puis retombe', () => {
    expect(lisereAlpha(-1, false)).toBe(0);
    expect(lisereAlpha(LISERE_DUREE, false)).toBe(0);
    expect(lisereAlpha(0.3, true)).toBeGreaterThan(0.3);
    expect(lisereAlpha(LISERE_DUREE - 0.1, true)).toBeLessThan(lisereAlpha(1, true));
  });
  it('la version sobre est un fondu sans pulsation (monotone après la montée)', () => {
    let prev = 1;
    for (let a = 0.6; a < LISERE_DUREE; a += 0.1) { const v = lisereAlpha(a, true); expect(v).toBeLessThanOrEqual(prev + 1e-9); prev = v; }
  });
  it('la version complète pulse', () => {
    const v: number[] = [];
    for (let a = 0.6; a < 2; a += 0.05) v.push(lisereAlpha(a, false));
    let hausses = 0;
    for (let i = 1; i < v.length; i++) if (v[i] > v[i - 1]) hausses++;
    expect(hausses).toBeGreaterThan(2);
  });
  it('choisit le bord du côté de la direction', () => {
    expect(poidsBords(0).droite).toBe(1);
    expect(poidsBords(0).gauche).toBe(0);
    expect(poidsBords(Math.PI / 2).bas).toBeCloseTo(1);
    expect(poidsBords(Math.PI).gauche).toBeCloseTo(1);
    expect(poidsBords(-Math.PI / 2).haut).toBeCloseTo(1);
    const d = poidsBords(Math.PI / 4);
    expect(d.droite).toBeCloseTo(d.bas);
  });
});

describe('passage de stade', () => {
  it('la lueur monte vite puis s\'éteint', () => {
    expect(lueurAlpha(0)).toBe(0);
    expect(lueurAlpha(0.24)).toBeCloseTo(1, 1);
    expect(lueurAlpha(LUEUR_DUREE + 0.01)).toBe(0);
  });
  it('le rayon de l\'onde croît jusqu\'à sa portée', () => {
    expect(ondeRayon(0, 1.6)).toBe(0);
    expect(ondeRayon(0.8, 1.6)).toBeGreaterThan(ondeRayon(0.4, 1.6));
    expect(ondeRayon(5, 1.6)).toBe(ONDE_PORTEE);
  });
  it('une couleur par stade, bornée', () => {
    expect(couleurStade(1)).toBe(COULEURS_STADE[0]);
    expect(couleurStade(99)).toBe(COULEURS_STADE[COULEURS_STADE.length - 1]);
    expect(couleurStade(0)).toBe(COULEURS_STADE[0]);
  });
});

describe('Juice et grands moments', () => {
  it('le passage de stade émet une onde, sobre en Effets réduits', () => {
    const s = createGame(1);
    const j = new Juice(); j.reduced = false;
    j.onEvent({ type: 'stade', stage: 2 }, s);
    expect(j.count()).toBeGreaterThan(20);
    const k = new Juice(); k.reduced = false; k.calm = true;
    k.onEvent({ type: 'stade', stage: 2 }, s);
    expect(k.count()).toBe(0);
  });
  it('rien ne se passe sans évènement', () => {
    const j = new Juice();
    j.update(0.1);
    expect(j.count()).toBe(0);
  });
  it('un bastion détruit fait plus de particules qu\'un avant-poste', () => {
    const s = createGame(1);
    const a = new Juice(); a.reduced = false; a.onEvent({ type: 'avantPosteDetruit', x: 5, y: 5 }, s);
    const b = new Juice(); b.reduced = false; b.onEvent({ type: 'bastionDetruit', x: 5, y: 5, restants: 1 }, s);
    expect(b.count()).toBeGreaterThan(a.count());
  });
});
