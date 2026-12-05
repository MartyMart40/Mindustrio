import { describe, expect, it } from 'vitest';
import { FENETRE_MS, GardeFluidite, SEUIL_FPS } from '../../src/ui/gardeFluidite';

/** Joue des images de dt ms pendant ms millisecondes ; rend le nombre de propositions. */
function jouer(g: GardeFluidite, dt: number, ms: number, actif = true): number {
  let n = 0;
  for (let t = 0; t < ms; t += dt) if (g.note(dt, actif)) n++;
  return n;
}

describe('garde-fou de fluidité (Haute)', () => {
  it('propose une seule fois quand la moyenne reste sous 24 fps pendant 10 s', () => {
    const g = new GardeFluidite();
    expect(jouer(g, 1000 / 7, FENETRE_MS * 3)).toBe(1);
    expect(g.dejaPropose).toBe(true);
  });
  it('ne propose rien à bonne cadence', () => {
    const g = new GardeFluidite();
    expect(jouer(g, 1000 / 40, FENETRE_MS * 3)).toBe(0);
    expect(jouer(g, 1000 / SEUIL_FPS - 1, FENETRE_MS * 2)).toBe(0);
  });
  it('ne propose pas avant la fin de la fenêtre', () => {
    const g = new GardeFluidite();
    expect(jouer(g, 1000 / 7, FENETRE_MS - 500)).toBe(0);
  });
  it('repart de zéro hors Haute, page cachée ou après une pause', () => {
    const g = new GardeFluidite();
    expect(jouer(g, 1000 / 7, FENETRE_MS - 500)).toBe(0);
    expect(g.note(100, false)).toBe(false);
    expect(jouer(g, 1000 / 7, FENETRE_MS - 500)).toBe(0);
    expect(g.note(5000, true)).toBe(false);
    expect(jouer(g, 1000 / 7, FENETRE_MS - 500)).toBe(0);
  });
  it('une fenêtre rapide suivie d\'une fenêtre lente propose quand même', () => {
    const g = new GardeFluidite();
    expect(jouer(g, 1000 / 40, FENETRE_MS)).toBe(0);
    expect(jouer(g, 1000 / 10, FENETRE_MS * 2)).toBe(1);
  });
});
