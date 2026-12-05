import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import type { Gisement } from '../../src/sim/gisements';
import type { GrowthPlan, NodeKind } from '../../src/sim/types';
import {
  AUCUN_GISEMENT, LIBELLE_AUTRE, LIBELLE_GISEMENT, LIBELLE_POUSSER_ICI, estGisement, genreDeCible, gisementSuivant, nomGisement, prioriserGenre, texteGisement,
} from '../../src/ui/gisements';
import { NOUVEAUTES } from '../../src/ui/nouveautes';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const g = (x: number, y: number, kind: number): Gisement => ({ x, y, kind: kind as NodeKind, tuiles: 5, reste: 100, dist: 10 });
const plan = (n: number, cost: number, ok = true, reason?: string): GrowthPlan =>
  ({ ok, reason, path: Array.from({ length: n }, (_, i) => ({ x: i, y: 0 })), cost }) as GrowthPlan;
const src = (p: string): string => readFileSync(p, 'utf8') as string;

describe('gisements, textes', () => {
  it('noms des types', () => {
    expect([1, 2, 3, 4, 5].map((k) => nomGisement(k as NodeKind))).toEqual(['Arbres', 'Fer', 'Or', 'Méthane', 'Ichor']);
    expect(nomGisement(99 as NodeKind)).toBe('Gisement');
  });
  it('texte de la barre', () => {
    const a = texteGisement(g(1, 1, 2), plan(12, 24), 100);
    expect(a.text).toBe('Fer, 12 tuiles : 24 de biomasse');
    expect(a.ok).toBe(true);
    expect(a.action).toBe('Pousser');
    const b = texteGisement(g(1, 1, 3), plan(12, 24, false, 'Pas assez de biomasse.'), 12);
    expect(b.ok).toBe(false);
    expect(b.text.startsWith('Or, Pas assez de biomasse')).toBe(true);
  });
  it('suivant et estGisement', () => {
    const l = [g(1, 1, 1), g(2, 2, 2), g(3, 3, 3)];
    expect(gisementSuivant([], null)).toBeNull();
    expect(gisementSuivant(l, null)).toBe(l[0]);
    expect(gisementSuivant(l, { x: 1, y: 1 })).toBe(l[1]);
    expect(gisementSuivant(l, { x: 3, y: 3 })).toBe(l[0]);
    expect(gisementSuivant(l, { x: 9, y: 9 })).toBe(l[0]);
    expect(estGisement(l, { x: 2, y: 2 })).toBe(true);
    expect(estGisement(l, { x: 2, y: 3 })).toBe(false);
    expect(estGisement(l, null)).toBe(false);
  });
  it('aucun tiret long dans les textes', () => {
    for (const t of [AUCUN_GISEMENT, LIBELLE_GISEMENT, LIBELLE_AUTRE, LIBELLE_POUSSER_ICI, texteGisement(g(1, 1, 2), plan(3, 3), 9).text]) {
      expect(t).not.toMatch(TIRET);
    }
  });
});

describe('gisements, câblage (lecture de source, valable après le lot 2)', () => {
  it('les fichiers du lot 2 les utilisent', () => {
    expect(src('src/ui/fiche.ts')).toContain('LIBELLE_POUSSER_ICI');
    const hud = src('src/ui/hud.ts');
    for (const m of ['vx-prop-alt', 'nextDeposit', 'vx-soucis']) expect(hud).toContain(m);
    const app = src('src/ui/app.ts');
    expect(app).toContain('gisementsLibres');
    expect(app).toContain('souciSuivant');
    expect(NOUVEAUTES[0].version).toBeGreaterThanOrEqual(16);
  });
});

describe('gisements, priorité de l\'objectif', () => {
  it('le genre demandé passe en tête, ordre relatif conservé', () => {
    const l = [g(1, 1, 1), g(2, 2, 2), g(3, 3, 1), g(4, 4, 2)];
    expect(prioriserGenre(l, 'fer').map((x) => x.x)).toEqual([2, 4, 1, 3]);
    expect(genreDeCible('or')).toBe(3);
    expect(genreDeCible('route')).toBeNull();
  });
  it('liste inchangée sans objectif de gisement ou sans gisement de ce genre', () => {
    const l = [g(1, 1, 1), g(2, 2, 2)];
    expect(prioriserGenre(l, undefined)).toBe(l);
    expect(prioriserGenre(l, 'route')).toBe(l);
    expect(prioriserGenre(l, 'ichor')).toBe(l);
  });
});
