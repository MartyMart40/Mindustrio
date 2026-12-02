/** Fiche d'inspection : choix de l'organe, ordre de « Suivant », ligne d'état, découpage des lignes. */
import { describe, expect, it } from 'vitest';
import { INSPECT_SNAP_PX, nextInList, nextLabel, parseHp, pickOrgan, rankOf, sameType, splitLines, statusLine } from '../../src/ui/fiche';
import type { FLine } from '../../src/ui/fiche';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

describe('pickOrgan', () => {
  const organs = [{ id: 3, x: 10, y: 10 }, { id: 5, x: 12, y: 10 }];
  it('prend le plus proche du point touché', () => {
    expect(pickOrgan(organs, 10.6, 10.5, 1.5)).toBe(3);
    expect(pickOrgan(organs, 12.4, 10.5, 1.5)).toBe(5);
  });
  it('rend 0 quand rien n’est dans le rayon', () => {
    expect(pickOrgan(organs, 20, 20, 1.5)).toBe(0);
    expect(pickOrgan([], 0, 0, 5)).toBe(0);
  });
  it('à égalité, le plus petit identifiant', () => {
    expect(pickOrgan(organs, 11.5, 10.5, 2)).toBe(3);
    expect(pickOrgan([...organs].reverse(), 11.5, 10.5, 2)).toBe(3);
  });
  it('le rayon est en tuiles : l’aimant tactile vaut INSPECT_SNAP_PX pixels', () => {
    const zoom = 16.7;
    const one = [{ id: 3, x: 10, y: 10 }];
    expect(pickOrgan(one, 10.5 + (INSPECT_SNAP_PX - 2) / zoom, 10.5, INSPECT_SNAP_PX / zoom)).toBe(3);
    expect(pickOrgan(one, 10.5 - (INSPECT_SNAP_PX + 2) / zoom, 10.5, INSPECT_SNAP_PX / zoom)).toBe(0);
  });
});

describe('Suivant', () => {
  const orgs = [{ id: 9, type: 'epine' }, { id: 2, type: 'nid' }, { id: 4, type: 'epine' }, { id: 7, type: 'epine' }];
  const ids = sameType(orgs, 'epine');
  it('liste les organes du même type dans l’ordre des identifiants', () => { expect(ids).toEqual([4, 7, 9]); });
  it('passe au suivant puis boucle', () => {
    expect(nextInList(ids, 4)).toEqual({ id: 7, rank: 2, total: 3 });
    expect(nextInList(ids, 9)).toEqual({ id: 4, rank: 1, total: 3 });
    expect(nextInList([], 1).id).toBe(0);
  });
  it('le libellé dit le rang du suivant, et manque quand il est seul', () => {
    expect(nextLabel(ids, 4)).toBe('Suivant 2/3');
    expect(nextLabel([4], 4)).toBeNull();
    expect(rankOf(ids, 7)).toBe(2);
  });
});

describe('ligne d’état et découpage', () => {
  const lines: FLine[] = [
    { t: 'Cracheur d’acide', cls: 'vx-tip-h' },
    { t: 'Vie : 1 240 / 3 000', cls: 'vx-tip-dim' },
    { t: 'Portée 7 tuiles', cls: 'vx-tip-dim' },
    { t: 'Touche pour régler son débit', cls: 'vx-tip-ok' },
    { t: 'Produit +0,5 de biomasse par seconde', cls: 'vx-tip-ok' },
  ];
  it('le rouge passe avant le vert, et un conseil n’est pas un état', () => {
    expect(statusLine(lines)!.t).toBe('Produit +0,5 de biomasse par seconde');
    const bad = [...lines, { t: 'À sec : il ne tire plus, le stock manque', cls: 'vx-tip-bad' }];
    expect(statusLine(bad)!.t).toMatch(/^À sec/);
    expect(statusLine([{ t: 'x', cls: 'vx-tip-dim' }])).toBeNull();
  });
  it('lit la vie malgré les espaces des milliers', () => {
    expect(parseHp('Vie : 1 240 / 3 000')).toEqual({ cur: 1240, max: 3000 });
    expect(parseHp('Vie : 240 / 240')).toEqual({ cur: 240, max: 240 });
    expect(parseHp('Portée 7')).toBeNull();
  });
  it('sépare titre, vie, état et le reste', () => {
    const s = splitLines(lines);
    expect(s.title).toBe('Cracheur d’acide');
    expect(s.hp).toEqual({ cur: 1240, max: 3000 });
    expect(s.status!.t).toMatch(/^Produit/);
    expect(s.body.map((l) => l.t)).toEqual(['Portée 7 tuiles']);
  });
  it('aucun tiret long ni demi-quadratin dans les textes des fiches', () => {
    for (const t of ['Suivant 2/3', nextLabel([1, 2, 3], 1) || '']) expect(t).not.toMatch(NO_DASH);
  });
});
