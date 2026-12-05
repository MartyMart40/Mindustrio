import { describe, expect, it } from 'vitest';
import {
  cadenceCerveau, compteFondu, formeCerveau, fractionVie, fissuresDeVie, lueurDeVie, stadeAffiche, stadeValide,
} from '../../src/render/cerveau';
import { cleLutin } from '../../src/render/sprites';
import { aDetail } from '../../src/render/organesDetail';

describe('forme du cerveau selon le stade', () => {
  it('gagne en circonvolutions, veines et excroissances à chaque stade', () => {
    for (const cle of ['circonvolutions', 'veines', 'excroissances'] as const) {
      for (let s = 1; s < 4; s++) expect(formeCerveau(s + 1, 1)[cle]).toBeGreaterThan(formeCerveau(s, 1)[cle] - 1e-9);
      expect(formeCerveau(4, 1)[cle]).toBeGreaterThan(formeCerveau(1, 1)[cle]);
    }
  });
  it('ne porte des tentacules courts qu\'au stade 4', () => {
    expect(formeCerveau(1, 1).tentacules).toBe(0);
    expect(formeCerveau(3, 1).tentacules).toBe(0);
    expect(formeCerveau(4, 1).tentacules).toBeGreaterThanOrEqual(8);
  });
  it('varie sans saut entre deux stades', () => {
    const a = formeCerveau(2, 1).veines, b = formeCerveau(2.5, 1).veines, c = formeCerveau(3, 1).veines;
    expect(b).toBeGreaterThan(a); expect(b).toBeLessThan(c);
  });
  it('ramène un stade invalide dans les bornes', () => {
    expect(stadeValide(NaN)).toBe(1);
    expect(stadeValide(9)).toBe(4);
    expect(stadeValide(-3)).toBe(1);
    expect(formeCerveau(99, 1)).toEqual(formeCerveau(4, 1));
  });
});

describe('blessures du cerveau', () => {
  it('ne montre rien en bonne santé', () => {
    expect(fissuresDeVie(1)).toBe(0);
    expect(fissuresDeVie(0.7)).toBe(0);
    expect(lueurDeVie(0.6)).toBe(0);
    expect(formeCerveau(3, 1).lueurRouge).toBe(0);
  });
  it('augmente quand la vie baisse et reste bornée', () => {
    expect(fissuresDeVie(0.5)).toBeGreaterThan(fissuresDeVie(0.6));
    expect(fissuresDeVie(0.1)).toBeGreaterThan(fissuresDeVie(0.5));
    expect(fissuresDeVie(0)).toBeLessThanOrEqual(7);
    expect(lueurDeVie(0.2)).toBeGreaterThan(lueurDeVie(0.5));
    expect(lueurDeVie(0)).toBeCloseTo(0.55);
  });
  it('calcule la fraction de vie avec des repères sûrs', () => {
    expect(fractionVie(50, 100)).toBe(0.5);
    expect(fractionVie(5, 0)).toBe(1);
    expect(fractionVie(-5, 100)).toBe(0);
    expect(fractionVie(500, 100)).toBe(1);
  });
});

describe('fondu et transition', () => {
  it('découpe une quantité continue en éléments et opacité du dernier', () => {
    expect(compteFondu(0)).toEqual({ n: 0, frac: 1 });
    expect(compteFondu(3)).toEqual({ n: 3, frac: 1 });
    const c = compteFondu(3.4);
    expect(c.n).toBe(4); expect(c.frac).toBeCloseTo(0.4);
  });
  it('rejoint le stade cible en douceur, sans dépasser', () => {
    let s = 2;
    let prev = s;
    for (let i = 0; i < 200; i++) { s = stadeAffiche(s, 3, 0.05); expect(s).toBeGreaterThanOrEqual(prev); expect(s).toBeLessThanOrEqual(3); prev = s; }
    expect(s).toBe(3);
    expect(stadeAffiche(2, 3, 0.016)).toBeLessThan(2.1);
    expect(stadeAffiche(2, 3, 0)).toBe(2);
  });
});

describe('battement du cerveau', () => {
  it('est plus rapide pendant un assaut et plus lent pour un gros cerveau', () => {
    expect(cadenceCerveau(1, true, 1, 0)).toBeGreaterThan(cadenceCerveau(1, false, 1, 0) * 1.5);
    expect(cadenceCerveau(3, false, 1, 0)).toBeLessThan(cadenceCerveau(1, false, 1, 0));
  });
  it('s\'emballe quand la vie est basse', () => {
    expect(cadenceCerveau(1, false, 0.2, 0)).toBeGreaterThan(cadenceCerveau(1, false, 0.9, 0));
  });
});

describe('clé de cache des lutins', () => {
  it('distingue la qualité et le mode de couleurs', () => {
    const base = cleLutin('glande', '#ff00aa', 20, true, 'normales');
    expect(cleLutin('glande', '#ff00aa', 20, false, 'normales')).not.toBe(base);
    expect(cleLutin('glande', '#ff00aa', 20, true, 'daltonisme')).not.toBe(base);
    expect(cleLutin('glande', '#ff00aa', 20, true, 'contraste')).not.toBe(base);
    expect(cleLutin('glande', '#ff00aa', 24, true, 'normales')).not.toBe(base);
    expect(cleLutin('glande', '#ff00aa', 20, true, 'normales')).toBe(base);
  });
  it('ne détaille pas les organes ajoutés ensuite', () => {
    expect(aDetail('glande')).toBe(true);
    for (const t of ['ruche', 'cocon_royal', 'terrier', 'essaimeur']) expect(aDetail(t)).toBe(false);
    expect(cleLutin('ruche', '#fff', 20, true, 'normales')).toBe(cleLutin('ruche', '#fff', 20, false, 'normales'));
  });
});
