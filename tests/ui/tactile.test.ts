import { describe, expect, it } from 'vitest';
import { PREFS, defaultPref } from '../../src/ui/confort';
import {
  DIRECT_BIENVENUE, TRACE_PICK_TILES, boutonAnnulerOrgane, departGlisser, gesteAuMouvement, modeDoigt, poseDirecte,
} from '../../src/ui/tactile';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('mode au doigt', () => {
  it('seul confirmer vaut confirmer', () => {
    expect(modeDoigt('confirmer')).toBe('confirmer');
    for (const v of ['direct', '', 'propose']) expect(modeDoigt(v)).toBe('direct');
  });
});

describe('départ du glisser', () => {
  it('un candidat à une tuile est trouvé, à deux tuiles non', () => {
    expect(TRACE_PICK_TILES).toBeCloseTo(1.3);
    expect(departGlisser([{ x: 5, y: 5 }], 6.5, 5.5)).toEqual({ x: 5, y: 5 });
    expect(departGlisser([{ x: 5, y: 5 }], 7.5, 5.5)).toBeNull();
  });
  it('le plus proche gagne, liste vide : null', () => {
    expect(departGlisser([{ x: 5, y: 5 }, { x: 6, y: 5 }], 6.4, 5.5)).toEqual({ x: 6, y: 5 });
    expect(departGlisser([], 5, 5)).toBeNull();
  });
});

describe('geste au mouvement', () => {
  const base = { touch: true, mode: 'direct' as const, from: true, armed: false, consumed: false };
  it('sans départ ou consommé : vue', () => {
    expect(gesteAuMouvement({ ...base, from: false })).toBe('vue');
    expect(gesteAuMouvement({ ...base, consumed: true })).toBe('vue');
  });
  it('souris : trace', () => {
    expect(gesteAuMouvement({ ...base, touch: false, mode: 'confirmer' })).toBe('trace');
  });
  it('doigt direct : trace', () => {
    expect(gesteAuMouvement(base)).toBe('trace');
  });
  it('doigt confirmer : trace si armé, sinon vue', () => {
    expect(gesteAuMouvement({ ...base, mode: 'confirmer', armed: true })).toBe('trace');
    expect(gesteAuMouvement({ ...base, mode: 'confirmer', armed: false })).toBe('vue');
  });
});

describe('pose directe', () => {
  it('souris, doigt direct, série : vrai ; doigt confirmer : faux', () => {
    expect(poseDirecte(false, 'confirmer', false)).toBe(true);
    expect(poseDirecte(true, 'direct', false)).toBe(true);
    expect(poseDirecte(true, 'confirmer', false)).toBe(false);
    expect(poseDirecte(true, 'confirmer', true)).toBe(true);
  });
});

describe('textes et préférences', () => {
  it('libellé du bouton et message de bienvenue', () => {
    expect(boutonAnnulerOrgane('Épine')).toBe('Annuler : Épine (rend tout)');
    for (const t of [DIRECT_BIENVENUE, boutonAnnulerOrgane('Épine')]) {
      expect(TIRET.test(t)).toBe(false);
      expect(t.length).toBeLessThanOrEqual(110);
    }
  });
  it('préférence doigt : direct par défaut, plus de clé pousse', () => {
    expect(defaultPref('doigt', true)).toBe('direct');
    expect(defaultPref('doigt', false)).toBe('direct');
    expect(PREFS.some((p) => p.key === 'pousse')).toBe(false);
  });
});
