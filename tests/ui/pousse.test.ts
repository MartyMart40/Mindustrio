import { describe, expect, it } from 'vitest';
import type { GrowthPlan } from '../../src/sim/types';
import { tkey } from '../../src/sim/types';
import {
  CONFIRM_SNAP_TILES, ORIGIN_PICK_TILES, PICK_FAIL, pickText, coutEntier, ecartAuBut, isConfirmTap, manque, pickOrigin, prefereCerveau,
  planEnd, planGenre, planLabelText, proposalText, tuiles,
} from '../../src/ui/pousse';
import type { Proposition } from '../../src/ui/pousse';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const path = (n: number): { x: number; y: number }[] => Array.from({ length: n }, (_, i) => ({ x: 10 + i, y: 4 }));
const pousse = (n: number, cost: number, ok = true, reason?: string): GrowthPlan => ({ ok, reason, path: path(n), cost });
const join = (n: number, cost: number, kind: 'reconnecte' | 'raccourci'): GrowthPlan =>
  ({ ok: true, path: path(n), cost, join: tkey(20, 7), joinKind: kind }) as GrowthPlan;

describe('textes de la proposition', () => {
  it('pousse : pluriel, singulier, coût arrondi au-dessus', () => {
    expect(proposalText(pousse(12, 24), 100)).toEqual({ text: '12 tuiles : 24 de biomasse', ok: true, action: 'Pousser' });
    expect(proposalText(pousse(1, 1.2), 100).text).toBe('1 tuile : 2 de biomasse');
    expect(tuiles(1)).toBe('1 tuile');
    expect(tuiles(3)).toBe('3 tuiles');
    expect(coutEntier(pousse(3, 2.0000001))).toBe(2);
  });

  it('jonction et rebranchement', () => {
    expect(proposalText(join(12, 12, 'raccourci'), 100)).toEqual({ text: 'Joindre : chemin plus court, 12 de biomasse', ok: true, action: 'Joindre' });
    expect(proposalText(join(0, 0, 'raccourci'), 100).text).toBe('Joindre : gratuit, ils se touchent');
    expect(proposalText(join(6, 6, 'reconnecte'), 100)).toEqual({ text: 'Rebrancher la branche grise : 6 de biomasse', ok: true, action: 'Rebrancher' });
    expect(planGenre(join(1, 1, 'reconnecte'))).toBe('rebranche');
    expect(planGenre(pousse(2, 2))).toBe('pousse');
  });

  it('refus : la raison de la simulation, et le manque de biomasse chiffré', () => {
    const p = pousse(12, 24, false, 'Pas assez de biomasse.');
    expect(manque(p, 12)).toBe(12);
    expect(manque(p, 30)).toBe(0);
    expect(proposalText(p, 12)).toEqual({ text: 'Pas assez de biomasse : il manque 12.', ok: false, action: 'Pousser' });
    expect(proposalText(pousse(12, 24.4, false, 'Pas assez de biomasse.'), 3).text).toBe('Pas assez de biomasse : il manque 22.');
    expect(proposalText(pousse(0, 0, false, 'Aucun passage par ici.'), 50).text).toBe('Aucun passage par ici.');
  });

  it('étiquette de la carte', () => {
    expect(planLabelText(pousse(12, 24))).toBe('12 tuiles, 24');
    expect(planLabelText(pousse(1, 2))).toBe('1 tuile, 2');
    expect(planLabelText(pousse(3, 6, false, 'x'))).toBe('impossible');
    expect(planLabelText(join(0, 0, 'raccourci'))).toBe('Joindre, gratuit');
    expect(planLabelText(join(4, 4, 'reconnecte'))).toBe('Rebrancher, 4');
  });

  it('aucun tiret long dans les textes produits', () => {
    const plans = [pousse(12, 24), pousse(1, 2), pousse(5, 10, false, 'Pas assez de biomasse.'), join(3, 3, 'raccourci'), join(0, 0, 'raccourci'), join(3, 3, 'reconnecte'), pousse(0, 0, false, 'Aucun passage par ici.')];
    for (const pl of plans) {
      expect(TIRET.test(proposalText(pl, 1).text)).toBe(false);
      expect(TIRET.test(planLabelText(pl))).toBe(false);
    }
    expect(TIRET.test(pickText(true)) || TIRET.test(pickText(false))).toBe(false);
    expect(TIRET.test(PICK_FAIL)).toBe(false);
    expect(pickText(true)).toBe('Touche le tentacule ou le cerveau d’où partir');
    expect(pickText(false)).toBe('Clique le tentacule ou le cerveau d’où partir');
    expect(pickText(true).length).toBeLessThanOrEqual(60);
  });
});

describe('confirmer en touchant près du bout', () => {
  const prop: Proposition = { from: { x: 9, y: 4 }, to: { x: 21, y: 4 }, plan: pousse(12, 24), auto: true };
  it('le bout est la dernière tuile du tracé', () => {
    expect(planEnd(prop.plan, prop.to)).toEqual({ x: 21, y: 4 });
    expect(planEnd(join(2, 2, 'raccourci'), { x: 0, y: 0 })).toEqual({ x: 20, y: 7 });
    expect(planEnd(pousse(0, 0, false), { x: 5.7, y: 6.2 })).toEqual({ x: 5, y: 6 });
  });
  it('à moins de CONFIRM_SNAP_TILES : confirme, au-delà : non', () => {
    expect(isConfirmTap(prop, 21.5, 4.5)).toBe(true);
    expect(isConfirmTap(prop, 21.5 + CONFIRM_SNAP_TILES - 0.05, 4.5)).toBe(true);
    expect(isConfirmTap(prop, 21.5 + CONFIRM_SNAP_TILES + 0.1, 4.5)).toBe(false);
    expect(isConfirmTap(prop, 15.5, 4.5)).toBe(false);
  });
});

describe('choix du départ', () => {
  const cands = [{ x: 10, y: 10 }, { x: 12, y: 10 }, { x: 20, y: 20 }];
  it('prend le plus proche du doigt', () => {
    expect(pickOrigin(cands, 11.9, 10.5)).toEqual({ x: 12, y: 10 });
    expect(pickOrigin(cands, 10.2, 10.4)).toEqual({ x: 10, y: 10 });
  });
  it('rien à moins de la tolérance : abandon', () => {
    expect(pickOrigin(cands, 15.5, 15.5)).toBeNull();
    expect(pickOrigin(cands, 10.5 + ORIGIN_PICK_TILES + 0.01, 10.5)).toEqual({ x: 12, y: 10 });
    expect(pickOrigin([], 1, 1)).toBeNull();
  });
});

describe('départ automatique : le cerveau n’est préféré que s’il arrive aussi près de la cible', () => {
  const fin = (x: number, y: number, n: number, ok = true): GrowthPlan => ({ ok, path: [...Array.from({ length: n - 1 }, (_, i) => ({ x: i, y: 0 })), { x, y }], cost: n });
  const cible = { x: 62, y: -37 };

  it('un tracé du cerveau qui s’arrête loin de la cible perd contre un tracé qui l’atteint', () => {
    const atteint = fin(62, -37, 31);
    const loin = fin(-6, -29, 29);
    expect(ecartAuBut(atteint, cible)).toBe(0);
    expect(ecartAuBut(loin, cible)).toBe(76);
    expect(prefereCerveau(loin, atteint, cible, 4)).toBe(false);
  });

  it('à arrivée égale, le cerveau gagne s’il ne coûte que quelques tuiles de plus', () => {
    const atteint = fin(62, -37, 31);
    expect(prefereCerveau(fin(62, -37, 34), atteint, cible, 4)).toBe(true);
    expect(prefereCerveau(fin(62, -37, 36), atteint, cible, 4)).toBe(false);
  });

  it('sans autre tracé, un tracé du cerveau valide est pris ; un tracé refusé jamais', () => {
    expect(prefereCerveau(fin(10, 10, 5), null, cible, 4)).toBe(true);
    expect(prefereCerveau(fin(62, -37, 5, false), null, cible, 4)).toBe(false);
  });
});
