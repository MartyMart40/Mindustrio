/** Parcours d'un débutant au téléphone : les gestes dits par l'écran sont ceux qui marchent. */
import { describe, expect, it } from 'vitest';
import { gisementsLibres } from '../../src/sim/gisements';
import { tkey, tkeyX, tkeyY } from '../../src/sim/types';
import { pointSurTapis } from '../../src/ui/guideCible';
import { createGame } from '../../src/sim/sim';
import { gisementsVoulus } from '../../src/ui/gisements';
import { currentIndex, manqueBiomasse, manqueOrgane, nextStep, nomCategorie, objectiveList, texteDirect } from '../../src/ui/objectives';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('texteDirect : la pose directe n\'a ni Poser ni Pousser', () => {
  it('retire « puis Pousser » et « puis Poser » en pose directe', () => {
    expect(texteDirect('Touche un bosquet d’arbres (le cercle vert), puis Pousser.', true)).toBe('Touche un bosquet d’arbres (le cercle vert).');
    expect(texteDirect('Touche le tentacule près des arbres, puis Poser.', true)).toBe('Touche le tentacule près des arbres.');
    expect(texteDirect('Touche le tapis vivant tout près du nodule, puis Poser : les humains coupent', true)).toBe('Touche le tapis vivant tout près du nodule : les humains coupent');
    expect(texteDirect('Bouton Sur la route, puis touche le tapis vivant près du chemin, et Poser. Encore 3.', true)).toBe('Bouton Sur la route, puis touche le tapis vivant près du chemin. Encore 3.');
    expect(texteDirect('Touche le tapis vivant près du cerveau, puis Poser. Ou bouton Fais-le.', true)).toBe('Touche le tapis vivant près du cerveau. Ou bouton Fais-le.');
  });
  it('ne change rien en pose avec confirmation, ni les autres phrases', () => {
    const t = 'Touche un gisement de fer, puis Pousser.';
    expect(texteDirect(t, false)).toBe(t);
    expect(texteDirect('Ouvre Récolte et choisis Nodule (40 de biomasse).', true)).toBe('Ouvre Récolte et choisis Nodule (40 de biomasse).');
    expect(texteDirect('Bouton Sur la route, puis ouvre le tiroir.', true)).toBe('Bouton Sur la route, puis ouvre le tiroir.');
  });
  it('tous les gestes tactiles du tutoriel restent lisibles en pose directe, sans tiret long', () => {
    const s = createGame(7);
    for (const o of objectiveList(s)) {
      for (const tool of [{ kind: 'aucun' }, { kind: 'tentacule' }, { kind: 'organe', organ: 'nodule' }, { kind: 'organe', organ: 'epine' }]) {
        const t = nextStep(o, s, tool, true);
        if (!t) continue;
        const d = texteDirect(t, true);
        // seul le bouton Gisement demande vraiment un Pousser (il propose un tracé)
        if (!/Gisement/.test(d)) expect(d, o.id).not.toMatch(/\b(Poser|Pousser)\b/);
        expect(d, o.id).not.toMatch(TIRET);
        expect(d, o.id).not.toMatch(/ \.|,\./);
      }
    }
  });
});

describe('biomasse qui manque pour le geste demandé', () => {
  it('le nodule dit combien il manque, au lieu de renvoyer vers un tiroir sans effet', () => {
    const s = createGame(7);
    const o = objectiveList(s).find((x) => x.id === 'nodule')!;
    s.stock.biomasse = 25;
    expect(manqueBiomasse(s, 'nodule')).toBe(15);
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toMatch(/^Il manque 15 de biomasse pour le nodule/);
    s.stock.biomasse = 40;
    expect(manqueBiomasse(s, 'nodule')).toBe(0);
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toMatch(/^Ouvre Récolte et choisis Nodule/);
  });
  it('l’épine aussi', () => {
    const s = createGame(7);
    const o = objectiveList(s).find((x) => x.id === 'epine')!;
    s.stock.biomasse = 10;
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toMatch(/^Il manque 15 de biomasse pour l’épine/);
  });
});

describe('objectifs sur un gisement lointain : un geste pour chaque outil', () => {
  it('or, méthane, ichor : un geste suivant selon l’outil, sans Poser en pose directe', () => {
    const s = createGame(7);
    for (const id of ['or', 'methane', 'ichor']) {
      const o = objectiveList(s).find((x) => x.id === id)!;
      expect(nextStep(o, s, { kind: 'aucun' }, true), id).toMatch(/outil Tentacule/);
      expect(nextStep(o, s, { kind: 'aucun' }, true), id).toMatch(/Voir/);
      const t = nextStep(o, s, { kind: 'tentacule' }, true)!;
      expect(texteDirect(t, true), id).toMatch(/^Bouton Gisement.*Puis Pousser\.$/);
      expect(nextStep(o, s, { kind: 'tentacule' }, false), id).toMatch(/^Clique le gisement/);
    }
  });
});

describe('bouton Gisement : le genre voulu par l’objectif, même loin de la vue', () => {
  it('un gisement d’or hors de la vue passe quand même en tête', () => {
    const s = createGame(7);
    const centre = { x: s.brain.x, y: s.brain.y };
    // un gisement d'or existe quelque part autour du cerveau, mais pas dans le carré de la vue
    const loin = gisementsLibres(s, centre, { rayon: 64, max: 60 }).filter((g) => (g.kind as number) === 3);
    if (!loin.length) return; // pas d'or à portée sur cette graine : rien à vérifier
    const vue = { x: centre.x + (loin[0].x > centre.x ? -60 : 60), y: centre.y + (loin[0].y > centre.y ? -60 : 60) };
    const liste = gisementsVoulus(s, vue, 'or', null);
    expect(liste.length).toBeGreaterThan(0);
    expect((liste[0].kind as number)).toBe(3);
  });
  it('sinon la cible que montre le bouton Voir sert de gisement', () => {
    const s = createGame(7);
    // l'ichor est rare : on cherche une vue sans ichor, ni près d'elle ni autour du cerveau
    const rien = (c: { x: number; y: number }, r: number): boolean => !gisementsLibres(s, c, { rayon: r, max: 80 }).some((g) => (g.kind as number) === 5);
    if (!rien({ x: s.brain.x, y: s.brain.y }, 64)) return;
    let vue: { x: number; y: number } | null = null;
    for (let i = 1; i < 20 && !vue; i++) { const c = { x: s.brain.x + 400 * i, y: s.brain.y }; if (rien(c, 26)) vue = c; }
    if (!vue) return;
    const but = { x: s.brain.x + 40, y: s.brain.y + 3 };
    const liste = gisementsVoulus(s, vue, 'ichor', but);
    expect(liste[0]).toMatchObject({ x: but.x, y: but.y });
    expect((liste[0].kind as number)).toBe(5);
  });
  it('un objectif sans gisement ne change pas la liste', () => {
    const s = createGame(7);
    const centre = { x: s.brain.x, y: s.brain.y };
    expect(gisementsVoulus(s, centre, undefined, { x: 1, y: 1 })).toEqual(gisementsLibres(s, centre));
    expect(gisementsVoulus(s, centre, 'arbre', { x: 1, y: 1 })).toEqual(gisementsLibres(s, centre));
  });
});

describe('digesteur, glande, aiguillon, couveuse : un geste dit avec le nom écrit sur le bouton', () => {
  it('au doigt la catégorie s’appelle « Digest. » comme sur la barre', () => {
    expect(nomCategorie('digesteur', true)).toBe('Digest.');
    expect(nomCategorie('glande', false)).toBe('Digestion');
    expect(nomCategorie('epine', true)).toBe('Défense');
    expect(nomCategorie('nodule', true)).toBe('Récolte');
  });
  it('le geste suivant suit l’outil en main, et dit ce qui manque', () => {
    const s = createGame(7);
    const o = objectiveList(s).find((x) => x.id === 'digesteur')!;
    s.stock.biomasse = 100; s.stock.fer = 0;
    expect(manqueOrgane(s, 'digesteur')).toBe('10 de fer');
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toMatch(/^Il manque 10 de fer pour le digesteur/);
    s.stock.fer = 20;
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toMatch(/^Ouvre Digest\. et choisis Digesteur/);
    expect(texteDirect(nextStep(o, s, { kind: 'organe', organ: 'digesteur' }, true)!, true)).toBe('Touche le tapis vivant près du cerveau.');
    expect(nextStep(o, s, { kind: 'aucun' }, false)).toMatch(/^Ouvre Digestion et choisis Digesteur/);
  });
  it('l’épine du tutoriel peut être montrée par le bouton Voir (le côté de l’assaut)', () => {
    const s = createGame(7);
    const o = objectiveList(s).find((x) => x.id === 'epine')!;
    expect(o.cible).toBe('route');
    s.stock.biomasse = 100;
    expect(nextStep(o, s, { kind: 'organe', organ: 'epine' }, true)).toMatch(/bouton Voir/);
  });
});

describe('bouton Voir : une cible sur le tapis', () => {
  it('ramène un point hors tapis sur une tuile de tapis libre, hors du cerveau', () => {
    const s = createGame(7);
    const R = (s.brain.r ?? 1) + 1;
    const loin = { x: s.brain.x + 12, y: s.brain.y };
    const p = pointSurTapis(s, loin);
    expect(s.tapis.has(tkey(p.x, p.y))).toBe(true);
    expect(Math.abs(p.x - s.brain.x) <= R && Math.abs(p.y - s.brain.y) <= R).toBe(false);
    for (const k of s.tapis) {
      const x = tkeyX(k), y = tkeyY(k);
      if (Math.abs(x - s.brain.x) <= R && Math.abs(y - s.brain.y) <= R) continue;
      expect((x - loin.x) ** 2 + (y - loin.y) ** 2).toBeGreaterThanOrEqual((p.x - loin.x) ** 2 + (p.y - loin.y) ** 2);
    }
  });
  it('rend le point visé tel quel quand il n’y a pas de tapis', () => {
    const s = createGame(7);
    s.tapis.clear();
    expect(pointSurTapis(s, { x: 5, y: 6 })).toEqual({ x: 5, y: 6 });
  });
});

describe('stades Ganglion et Cortex : le guide dit quoi faire', () => {
  it('dit ce qui manque, puis où toucher', () => {
    const s = createGame(7);
    const o = objectiveList(s).find((x) => x.id === 'ganglion')!;
    s.stock.biomasse = 5000; s.stock.fer = 900; s.stock.or = 100; s.stock.chitine = 0;
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toBe('Il manque 600 d’or et 600 de chitine.');
    s.stock.or = 700; s.stock.chitine = 600;
    expect(nextStep(o, s, { kind: 'aucun' }, true)).toMatch(/^Ouvre Évolution et choisis Évoluer/);
    expect(nextStep(objectiveList(s).find((x) => x.id === 'cortex')!, s, { kind: 'aucun' }, true)).toMatch(/^Il manque /);
  });
});

describe('ordre des premiers objectifs', () => {
  it('l’épine passe avant le fer : le premier assaut arrive à 3 minutes', () => {
    const ids = objectiveList(createGame(7)).map((o) => o.id);
    expect(ids.indexOf('epine')).toBeGreaterThan(ids.indexOf('nodule-travaille'));
    expect(ids.indexOf('epine')).toBeLessThan(ids.indexOf('fer'));
    expect(objectiveList(createGame(7)).find((o) => o.id === 'epine')!.text).toMatch(/Assaut/);
  });
  it('« Dévore un animal » dépend du hasard : le guide ne s’y arrête jamais', () => {
    const list = objectiveList(createGame(7));
    const done = list.map((o) => ['arbre', 'nodule', 'nodule-travaille', 'epine'].includes(o.id));
    expect(list[currentIndex(list, done)].id).toBe('fer');
  });
});
