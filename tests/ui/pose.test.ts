import { describe, expect, it } from 'vitest';
import { ORGANS } from '../../src/content/content';
import {
  GHOST_CONFIRM_TILES, GHOST_SNAP_TILES, costText, countSubtree, isGhostConfirm, lackText, pickRemovable, poseText, removalText, snapFree,
} from '../../src/ui/pose';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('texte de la pose', () => {
  it('Épine ici : coût en mots', () => {
    const t = poseText('Épine', { biomasse: 25 }, { ok: true }, { biomasse: 100 });
    expect(t).toEqual({ text: 'Épine ici : 25 de biomasse', ok: true, action: 'Poser' });
  });
  it('plusieurs matières', () => {
    expect(costText({ biomasse: 20, fer: 5 })).toBe('20 de biomasse et 5 de fer');
  });
  it('matière manquante : il manque N de ...', () => {
    expect(lackText({ biomasse: 25 }, { biomasse: 13 })).toBe('12 de biomasse');
    expect(lackText({ biomasse: 25, fer: 5 }, { biomasse: 100, fer: 2 })).toBe('3 de fer');
    expect(lackText({ biomasse: 25 }, { biomasse: 25 })).toBe('');
    const t = poseText('Épine', { biomasse: 25 }, { ok: false, reason: 'Ressources insuffisantes.' }, { biomasse: 13 });
    expect(t).toEqual({ text: 'Épine : il manque 12 de biomasse.', ok: false, action: 'Poser' });
  });
  it('autre refus : la raison de la simulation', () => {
    const t = poseText('Épine', { biomasse: 25 }, { ok: false, reason: 'Hors du tapis vivant.' }, { biomasse: 100 });
    expect(t).toEqual({ text: 'Hors du tapis vivant.', ok: false, action: 'Poser' });
  });
  it('les noms et coûts des vrais organes ne contiennent aucun tiret long', () => {
    for (const def of Object.values(ORGANS)) {
      const t = poseText(def.name, def.cost, { ok: true }, {});
      expect(TIRET.test(t.text), def.name).toBe(false);
      expect(t.text.length, def.name).toBeLessThanOrEqual(80);
    }
  });
});

describe('texte du retrait', () => {
  it('organe, cicatrice', () => {
    expect(removalText({ kind: 'organe', name: 'Épine', segments: 0, organs: 0 })).toEqual({ text: 'Retirer : Épine', ok: true, action: 'Retirer', danger: true });
    expect(removalText({ kind: 'cicatrice', name: '', segments: 0, organs: 0 }).text).toBe('Effacer cette cicatrice');
  });
  it('un segment, plusieurs, organes greffés (singulier et pluriel)', () => {
    expect(removalText({ kind: 'segments', name: '', segments: 1, organs: 0 }).text).toBe('Retirer 1 segment');
    expect(removalText({ kind: 'segments', name: '', segments: 10, organs: 0 }).text).toBe('Retirer 10 segments');
    expect(removalText({ kind: 'segments', name: '', segments: 10, organs: 2 }).text).toBe('Retirer 10 segments et 2 organes greffés');
    expect(removalText({ kind: 'segments', name: '', segments: 4, organs: 1 }).text).toBe('Retirer 4 segments et 1 organe greffé');
  });
  it('comptage du sous-arbre : segments et organes greffés', () => {
    const segs = new Map<number, { organ: number }>([[1, { organ: 0 }], [2, { organ: 7 }], [3, { organ: 0 }], [4, { organ: 9 }]]);
    expect(countSubtree(segs, [1, 2, 3])).toEqual({ segments: 3, organs: 1 });
    expect(countSubtree(segs, [1, 2, 3, 4, 99])).toEqual({ segments: 4, organs: 2 });
  });
  it('aucun tiret long', () => {
    for (const r of [{ kind: 'segments' as const, name: '', segments: 10, organs: 2 }, { kind: 'cicatrice' as const, name: '', segments: 0, organs: 0 }]) {
      expect(TIRET.test(removalText(r).text)).toBe(false);
    }
  });
});

describe('gestes', () => {
  it('toucher le fantôme confirme, plus loin déplace', () => {
    const g = { x: 10, y: 10 };
    expect(isGhostConfirm(g, 10.5, 10.5)).toBe(true);
    expect(isGhostConfirm(g, 10.5 + GHOST_CONFIRM_TILES - 0.05, 10.5)).toBe(true);
    expect(isGhostConfirm(g, 10.5 + GHOST_CONFIRM_TILES + 0.1, 10.5)).toBe(false);
  });
  it('tuile invalide : la tuile libre la plus proche du doigt, sinon la même', () => {
    const can = (q: { x: number; y: number }): boolean => q.x >= 12;
    expect(snapFree({ x: 11, y: 5 }, 11.9, 5.5, can)).toEqual({ x: 12, y: 5 });
    expect(snapFree({ x: 12, y: 5 }, 12.5, 5.5, can)).toEqual({ x: 12, y: 5 });
    expect(snapFree({ x: 5, y: 5 }, 5.5, 5.5, can)).toEqual({ x: 5, y: 5 });
    expect(GHOST_SNAP_TILES).toBeGreaterThan(1);
  });
  it('retrait : la chose la plus proche à moins de 1,5 tuile', () => {
    const has = (x: number, y: number): boolean => x === 20 && y === 20;
    expect(pickRemovable(has, { x: 20, y: 20 }, 20.5, 20.5)).toEqual({ x: 20, y: 20 });
    expect(pickRemovable(has, { x: 21, y: 20 }, 21.5, 20.5)).toEqual({ x: 20, y: 20 });
    expect(pickRemovable(has, { x: 23, y: 20 }, 23.5, 20.5)).toBeNull();
  });
});
