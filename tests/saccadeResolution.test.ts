import { describe, expect, it } from 'vitest';
import { QUALITY } from '../src/ui/qualite';
import { FENETRE_SAUT_MS, cranApresSaut, fenetreVide, noteSaut } from '../src/ui/saccadeResolution';

function jouer(dt: number, ms: number, q: number, f = fenetreVide()): number | null {
  let r: number | null = null;
  for (let t = 0; t < ms && r === null; t += dt) r = noteSaut(f, dt, q, QUALITY);
  return r;
}

describe('saut de résolution sur forte saccade', () => {
  it('ne bouge pas à bonne cadence ni à cadence médiocre (30 à 50 ms)', () => {
    expect(jouer(16.7, 20000, 0)).toBeNull();
    expect(jouer(40, 20000, 0)).toBeNull();
    expect(jouer(79, 20000, 0)).toBeNull();
  });

  it('saute d’au moins deux crans au-dessus de 80 ms en moyenne', () => {
    const c = jouer(110, FENETRE_SAUT_MS + 200, 0);
    expect(c).not.toBeNull();
    expect(c!).toBeGreaterThanOrEqual(2);
  });

  it('une image isolée très longue ne déclenche rien', () => {
    const f = fenetreVide();
    let r = noteSaut(f, 190, 0, QUALITY);
    for (let i = 0; i < 20; i++) r = r ?? noteSaut(f, 16, 0, QUALITY);
    expect(r).toBeNull();
  });

  it('plus c’est lent, plus le cran est bas, sans dépasser le dernier', () => {
    const a = cranApresSaut(0, 90, QUALITY), b = cranApresSaut(0, 200, QUALITY), c = cranApresSaut(0, 5000, QUALITY);
    expect(a).toBeLessThanOrEqual(b);
    expect(b).toBeLessThanOrEqual(c);
    expect(c).toBe(QUALITY.length - 1);
  });

  it('descend toujours : jamais un cran plus haut ni le même', () => {
    for (let q = 0; q < QUALITY.length - 1; q++) for (const m of [81, 100, 150, 250]) expect(cranApresSaut(q, m, QUALITY)).toBeGreaterThan(q);
  });

  it('au dernier cran, aucun saut', () => {
    expect(jouer(200, 5000, QUALITY.length - 1)).toBeNull();
  });

  it('pas d’oscillation : le saut ne rend jamais un cran plus haut, même rejoué', () => {
    let q = 0;
    for (let i = 0; i < 20; i++) { const c = jouer(120, 2000, q); if (c !== null) { expect(c).toBeGreaterThan(q); q = c; } }
    expect(q).toBe(QUALITY.length - 1);
  });
});
