import { describe, expect, it } from 'vitest';
import { correspond, filtrer, normaliser } from '../src/ui/codexRecherche';

describe('recherche du Codex', () => {
  it('normalise accents, casse, apostrophes et espaces', () => {
    expect(normaliser('  Épine   Noctule ')).toBe('epine noctule');
    expect(normaliser('Œuf d’abeille')).toBe('oeuf d\u0027abeille');
    expect(normaliser('Tir en cloche')).toBe('tir en cloche');
  });
  it('requête vide : tout passe', () => {
    expect(correspond('Épine', '')).toBe(true);
    expect(correspond('Épine', '   ')).toBe(true);
  });
  it('insensible aux accents et à la casse, dans les deux sens', () => {
    expect(correspond('Épine', 'epine')).toBe(true);
    expect(correspond('Epine', 'ÉPINE')).toBe(true);
    expect(correspond('Brouilleur', 'brouil')).toBe(true);
  });
  it('tous les mots doivent figurer, dans n’importe quel ordre', () => {
    expect(correspond('Pluie de météores', 'meteores pluie')).toBe(true);
    expect(correspond('Pluie de météores', 'pluie eclipse')).toBe(false);
  });
  it('filtre en gardant l’ordre', () => {
    const noms = ['Noctule', 'Épine', 'Brouilleur', 'Épine tordue'];
    expect(filtrer(noms, 'epine', (n) => n)).toEqual(['Épine', 'Épine tordue']);
    expect(filtrer(noms, 'zzz', (n) => n)).toEqual([]);
  });
});
