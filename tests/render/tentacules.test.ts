import { describe, expect, it } from 'vitest';
import {
  DUREE_DURCISSEMENT, ZOOM_DETAIL, alphaAssombri, alphaVert, durcissement, entaillesVisibles, estTronc,
  facteurStade, grosseur, largeurTentacule, stadeTentacule, styleTentacule, textureStade, usure,
} from '../../src/render/tentacules';

describe('stade et épaisseur', () => {
  it('ramène le stade dans 1..4', () => {
    expect(stadeTentacule(0)).toBe(1);
    expect(stadeTentacule(9)).toBe(4);
    expect(stadeTentacule(NaN)).toBe(1);
    expect(stadeTentacule(2.4)).toBe(2);
  });
  it('épaissit avec le stade, sans jamais rétrécir', () => {
    for (let s = 1; s < 4; s++) expect(facteurStade(s + 1)).toBeGreaterThan(facteurStade(s) - 1e-9);
    expect(facteurStade(1)).toBe(1);
    expect(largeurTentacule(1, 4)).toBeGreaterThan(largeurTentacule(1, 1));
  });
  it('les troncs sont plus gros que les brindilles à tout stade', () => {
    for (let s = 1; s <= 4; s++) {
      expect(largeurTentacule(3, s)).toBeGreaterThan(largeurTentacule(2, s));
      expect(largeurTentacule(2, s)).toBeGreaterThan(largeurTentacule(1, s));
    }
    expect(estTronc(3)).toBe(true);
    expect(estTronc(1)).toBe(false);
    expect(grosseur(7)).toBe(3);
    expect(grosseur(-1)).toBe(1);
  });
  it('une texture par stade', () => {
    expect([1, 2, 3, 4].map(textureStade)).toEqual(['lisse', 'anneaux', 'ecailles', 'veines']);
  });
});

describe('style selon zoom et qualité', () => {
  const haute = (stade: number, zoom = 20, ronces = 0) => styleTentacule({ stade, zoom, lowDetail: false, ronces });
  it('stade 1 : lisse, aucun détail', () => {
    const s = haute(1);
    expect(s.anneaux || s.epines || s.veines).toBe(false);
  });
  it('stade 2 anneaux, stade 3 épines, stade 4 veines et épines', () => {
    expect(haute(2).anneaux).toBe(true);
    expect(haute(2).epines).toBe(false);
    expect(haute(3).epines).toBe(true);
    expect(haute(3).veines).toBe(false);
    expect(haute(4).veines).toBe(true);
    expect(haute(4).epines).toBe(true);
  });
  it('les ronces font ressortir les épines dès le stade 2', () => {
    expect(haute(2, 20, 4).epines).toBe(true);
  });
  it('coupe les détails sous le zoom limite et en qualité réduite', () => {
    const loin = haute(4, ZOOM_DETAIL - 0.5);
    expect(loin.detail).toBe(false);
    expect(loin.veines || loin.epines).toBe(false);
    const bas = styleTentacule({ stade: 4, zoom: 30, lowDetail: true });
    expect(bas.detail).toBe(false);
    expect(bas.epines || bas.veines || bas.anneaux).toBe(false);
    expect(bas.stade).toBe(4);
  });
  it('la clé change dès qu un détail apparaît ou disparaît', () => {
    const cles = new Set([haute(1).cle, haute(2).cle, haute(3).cle, haute(4).cle, haute(4, 5).cle, haute(2, 20, 4).cle]);
    expect(cles.size).toBe(6);
    expect(haute(3).cle).toBe(haute(3, 25).cle);
  });
});

describe('usure', () => {
  it('rien au dessus de 80 % de vie, croissante ensuite', () => {
    expect(usure(100, 100)).toBe(0);
    expect(usure(80, 100)).toBe(0);
    expect(usure(50, 100)).toBeGreaterThan(usure(70, 100));
    expect(usure(0, 100)).toBe(1);
    expect(usure(5, 0)).toBe(0);
  });
  it('assombrit un segment abîmé seulement', () => {
    expect(alphaAssombri(90, 100)).toBe(0);
    expect(alphaAssombri(20, 100)).toBeGreaterThan(alphaAssombri(60, 100));
  });
  it('entailles : abîmé, gros plan et qualité haute seulement', () => {
    expect(entaillesVisibles(30, 100, 20, false)).toBe(true);
    expect(entaillesVisibles(75, 100, 20, false)).toBe(false);
    expect(entaillesVisibles(30, 100, 5, false)).toBe(false);
    expect(entaillesVisibles(30, 100, 20, true)).toBe(false);
  });
});

describe('segment jeune', () => {
  it('vert au début, durci après la durée', () => {
    expect(durcissement(0)).toBe(0);
    expect(durcissement(DUREE_DURCISSEMENT)).toBe(1);
    expect(alphaVert(0)).toBeGreaterThan(0.5);
    expect(alphaVert(DUREE_DURCISSEMENT + 1)).toBe(0);
  });
  it('le vert décroît avec l âge', () => {
    expect(alphaVert(0.5)).toBeGreaterThan(alphaVert(1.5));
  });
});
