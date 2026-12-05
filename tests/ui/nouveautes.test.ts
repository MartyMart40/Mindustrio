/** Journal des nouveautés : ordre, textes et dates. */
import { describe, expect, it } from 'vitest';
import { NOUVEAUTES, dateFr } from '../../src/ui/nouveautes';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

describe('journal des nouveautés', () => {
  it('les versions sont strictement décroissantes (la plus récente d’abord)', () => {
    for (let i = 1; i < NOUVEAUTES.length; i++) expect(NOUVEAUTES[i - 1].version).toBeGreaterThan(NOUVEAUTES[i].version);
  });

  it('il y a de 4 à 6 entrées, chacune avec un titre, une date ISO et au moins un point', () => {
    expect(NOUVEAUTES.length).toBeGreaterThanOrEqual(4);
    expect(NOUVEAUTES.length).toBeLessThanOrEqual(6);
    for (const n of NOUVEAUTES) {
      expect(n.titre.trim().length).toBeGreaterThan(0);
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(n.points.length).toBeGreaterThan(0);
      for (const p of n.points) expect(p.trim().length).toBeGreaterThan(0);
    }
  });

  it('la mise à jour la plus récente annonce Biomasse au travail, et il reste 6 entrées au plus', () => {
    expect(NOUVEAUTES.length).toBeLessThanOrEqual(6);
    expect(NOUVEAUTES[0].version).toBe(27);
    expect(NOUVEAUTES[0].titre).toBe('Biomasse au travail');
    expect(NOUVEAUTES[1].titre).toBe('Pouce plus libre');
    expect(NOUVEAUTES[2].titre).toBe('Six mondes, six ambiances');
    expect(NOUVEAUTES[3].titre).toBe('Moins de gestes');
    expect(NOUVEAUTES[4].titre).toBe('Spawner de tapis');
    expect(NOUVEAUTES[5].titre).toBe('Accueil et fin de partie');
  });

  it('les dates ne remontent jamais en descendant la liste', () => {
    for (let i = 1; i < NOUVEAUTES.length; i++) expect(NOUVEAUTES[i - 1].date >= NOUVEAUTES[i].date).toBe(true);
  });

  it('aucun tiret long ni demi-quadratin dans les textes', () => {
    for (const n of NOUVEAUTES) for (const t of [n.titre, ...n.points]) expect(t).not.toMatch(NO_DASH);
  });

  it('la date s’écrit en français', () => {
    expect(dateFr('2026-11-28')).toBe('28 novembre 2026');
    expect(dateFr('2026-12-01')).toBe('1er décembre 2026');
  });
});
