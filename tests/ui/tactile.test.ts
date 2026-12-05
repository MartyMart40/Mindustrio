import { describe, expect, it } from 'vitest';
import { PREFS, defaultPref } from '../../src/ui/confort';
import {
  ASTUCE_GLISSE, ASTUCE_GLISSE_ID, ASTUCE_PEINDRE, ASTUCE_PEINDRE_ID, DIRECT_BIENVENUE, TRACE_PICK_TILES, astuceApresPose, boutonAnnulerOrgane, departGlisser, gesteAuMouvement, modeDoigt, poseDirecte,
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

describe('astuces tactiles contextuelles', () => {
  it('la première pose montre l’astuce du glisser, une seule fois', () => {
    expect(astuceApresPose([], false)?.id).toBe(ASTUCE_GLISSE_ID);
    expect(astuceApresPose([ASTUCE_GLISSE_ID], false)).toBeNull();
  });
  it('une épine ou une paroi montre d’abord l’astuce de la peinture', () => {
    expect(astuceApresPose([], true)?.id).toBe(ASTUCE_PEINDRE_ID);
    expect(astuceApresPose([ASTUCE_PEINDRE_ID], true)?.id).toBe(ASTUCE_GLISSE_ID);
    expect(astuceApresPose([ASTUCE_PEINDRE_ID, ASTUCE_GLISSE_ID], true)).toBeNull();
  });
  it('les textes sont ceux demandés, sans tiret long', () => {
    expect(ASTUCE_GLISSE).toBe('Glisse depuis le réseau pour tracer, ou depuis un bouton pour poser ailleurs.');
    expect(ASTUCE_PEINDRE).toBe('Appuie puis glisse pour peindre plusieurs épines d’un coup.');
    expect(TIRET.test(ASTUCE_GLISSE + ASTUCE_PEINDRE)).toBe(false);
  });
});

describe('zoom à un doigt', () => {
  it('arme sur un second toucher rapide au même endroit seulement', async () => {
    const { doubleToucher, ZOOM_DOIGT } = await import('../../src/ui/tactile');
    const prec = { x: 100, y: 100, t: 1000 };
    expect(doubleToucher(null, 100, 100, 1100)).toBe(false);
    expect(doubleToucher(prec, 110, 105, 1000 + ZOOM_DOIGT.delai)).toBe(true);
    expect(doubleToucher(prec, 100, 100, 1001 + ZOOM_DOIGT.delai)).toBe(false);
    expect(doubleToucher(prec, 100 + ZOOM_DOIGT.ecart + 1, 100, 1100)).toBe(false);
  });
  it('glisser vers le bas rapproche, vers le haut éloigne, et le pas est borné', async () => {
    const { facteurZoomDoigt } = await import('../../src/ui/tactile');
    expect(facteurZoomDoigt(20)).toBeGreaterThan(1);
    expect(facteurZoomDoigt(-20)).toBeLessThan(1);
    expect(facteurZoomDoigt(0)).toBe(1);
    expect(facteurZoomDoigt(5000)).toBe(facteurZoomDoigt(120));
  });
});
