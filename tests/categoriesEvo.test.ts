import { describe, it, expect } from 'vitest';
import { EVOLUTIONS } from '../src/content/content';
import { CATEGORIES_EVO, categorieEvo, evolutionsParCategorie, compteurCategorie, categorieRepliee, memoriserCategorie } from '../src/ui/categoriesEvo';

describe('catégories du panneau Évolution', () => {
  it('toute évolution tombe dans une catégorie connue, une seule fois', () => {
    const ids = new Set(CATEGORIES_EVO.map((c) => c.id));
    for (const e of EVOLUTIONS) expect(ids.has(categorieEvo(e)), e.id).toBe(true);
    const groupes = evolutionsParCategorie(EVOLUTIONS);
    expect(groupes.reduce((n, g) => n + g.defs.length, 0)).toBe(EVOLUTIONS.length);
    expect(new Set(groupes.flatMap((g) => g.defs.map((d) => d.id))).size).toBe(EVOLUTIONS.length);
  });
  it('aucune catégorie n’est vide', () => {
    expect(evolutionsParCategorie(EVOLUTIONS).length).toBe(CATEGORIES_EVO.length);
  });
  it('classe selon les données', () => {
    const cat = (id: string): string => categorieEvo(EVOLUTIONS.find((e) => e.id === id)!);
    expect(cat('stade2')).toBe('stades');
    expect(cat('voie_ronces')).toBe('voies');
    expect(cat('m_degats')).toBe('sansfin');
    expect(cat('cb_venin')).toBe('creatures');
    expect(cat('sous_eau')).toBe('croissance');
  });
  it('compteur et mémoire', () => {
    expect(compteurCategorie(0, 3)).toBe('0 / 3 acquise');
    expect(compteurCategorie(2, 3)).toBe('2 / 3 acquises');
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    expect(categorieRepliee(st, 'defense')).toBe(false);
    memoriserCategorie(st, 'defense', true);
    expect(categorieRepliee(st, 'defense')).toBe(true);
    expect([...m.keys()].every((k) => k.startsWith('voracine.'))).toBe(true);
    expect(categorieRepliee(null, 'defense')).toBe(false);
  });
});
