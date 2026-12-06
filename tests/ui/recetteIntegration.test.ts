// Recette d'intégration des nouveautés : textes du codex, barres de visée courtes, découpe du Kraken à l'eau.
import { describe, expect, it } from 'vitest';
import { ORGANS } from '../../src/content/content';
import { organFacts, vitesseTexte } from '../../src/ui/codex';
import { barreKraken } from '../../src/ui/krakenUi';
import { barreRuche } from '../../src/ui/rucheUi';
import { couperAuxEaux } from '../../src/render/krakenDessin';
import type { OrganId } from '../../src/sim/types';

const TIRETS = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('codex des nouveautés', () => {
  it('aucune fiche d\'organe n\'a deux lignes de même titre', () => {
    for (const id of Object.keys(ORGANS) as OrganId[]) {
      const cles = organFacts(id).map(([k]) => k);
      expect(new Set(cles).size, id + ' : ' + cles.join(', ')).toBe(cles.length);
    }
  });
  it('la ruche flottante ne s\'appelle pas autrement dans ses lignes', () => {
    const cles = organFacts('ruchevol').map(([k]) => k);
    expect(cles).not.toContain('Ruche volante');
    expect(cles).toContain('Fil de soie');
  });
  it('l\'Abysse a une seule ligne « Pose » et une ligne pour le lac', () => {
    const cles = organFacts('abysse').map(([k]) => k);
    expect(cles.filter((k) => k === 'Pose').length).toBe(1);
    expect(cles).toContain('Au bord du lac');
  });
  it('la vitesse prend le pluriel dès 2 tuiles par seconde', () => {
    expect(vitesseTexte(0.7)).toBe('0,7 tuile par seconde');
    expect(vitesseTexte(1.5)).toBe('1,5 tuile par seconde');
    expect(vitesseTexte(2.2)).toBe('2,2 tuiles par seconde');
    expect(vitesseTexte(6.4)).toBe('6,4 tuiles par seconde');
  });
  it('aucun tiret long dans les lignes de fiche', () => {
    for (const id of Object.keys(ORGANS) as OrganId[]) for (const [k, v] of organFacts(id)) expect(TIRETS.test(k + v), id + ' ' + k).toBe(false);
  });
});

describe('barres de visée de la ruche et du Kraken', () => {
  it('la consigne tient sur la barre du bas d\'un téléphone (70 signes au plus, trois lignes)', () => {
    // la barre garde de la place pour Annuler et le bouton d'action : un texte long est coupé
    const s = { tick: 0, creatures: new Map(), organs: new Map() } as never;
    expect(barreKraken(s, null).text.length).toBeLessThanOrEqual(70);
    expect(barreRuche(s, 1, null).text.length).toBeLessThanOrEqual(70);
    expect(TIRETS.test(barreKraken(s, null).text + barreRuche(s, 1, null).text)).toBe(false);
  });
});

/** Un contexte 2D factice : note les rectangles de la découpe. */
function faux(): { g: CanvasRenderingContext2D; rects: number[][]; ops: string[] } {
  const rects: number[][] = [];
  const ops: string[] = [];
  const g = {
    save: () => ops.push('save'), restore: () => ops.push('restore'), beginPath: () => ops.push('begin'), clip: () => ops.push('clip'),
    rect: (x: number, y: number, w: number, h: number) => { rects.push([x, y, w, h]); },
  } as unknown as CanvasRenderingContext2D;
  return { g, rects, ops };
}

describe('découpe du corps du Kraken aux tuiles d\'eau', () => {
  it('sans test d\'eau, rien n\'est découpé', () => {
    const { g, ops } = faux();
    expect(couperAuxEaux(g, 5.5, 5.5, null)).toBe(false);
    expect(ops).toEqual([]);
  });
  it('les tuiles d\'eau d\'une même rangée forment un seul rectangle, la rive est exclue', () => {
    const { g, rects, ops } = faux();
    // lac : x de 0 à 9, y de 0 à 9 ; la rive commence à x = 10
    const eau = (tx: number, ty: number): boolean => tx >= 0 && tx <= 9 && ty >= 0 && ty <= 9;
    expect(couperAuxEaux(g, 8.5, 5.5, eau)).toBe(true);
    expect(ops[0]).toBe('save');
    expect(ops[ops.length - 1]).toBe('clip');
    expect(rects.length).toBeGreaterThan(0);
    for (const [x, , w] of rects) expect(x + w).toBeLessThanOrEqual(10);
    // une rangée entière du lac = un rectangle (pas un par tuile)
    const rangee = rects.filter((r) => r[1] === 5);
    expect(rangee.length).toBe(1);
  });
  it('aucune eau alentour : la découpe ne laisse rien dessiner (pas de corps sur la rive)', () => {
    const { g, rects } = faux();
    couperAuxEaux(g, 5.5, 5.5, () => false);
    expect(rects.length).toBe(1);
    expect(rects[0][2]).toBeLessThan(0.1);
  });
});
