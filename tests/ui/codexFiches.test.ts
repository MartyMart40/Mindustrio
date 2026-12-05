import { describe, expect, it } from 'vitest';
import { CREATURES, ORGANS } from '../../src/content/content';
import { organFacts } from '../../src/ui/codex';
import type { OrganId } from '../../src/sim/types';

describe('fiches d\'organes du codex', () => {
  const ids = Object.keys(ORGANS) as OrganId[];
  it('chaque organe a une description et des lignes sans texte manquant', () => {
    for (const id of ids) {
      expect(ORGANS[id].desc.length, id).toBeGreaterThan(10);
      const lignes = organFacts(id);
      expect(lignes.length, id).toBeGreaterThan(0);
      for (const [k, v] of lignes) {
        expect(k.length, id).toBeGreaterThan(0);
        expect(v, id + ' ' + k).not.toMatch(/undefined|NaN|\[object|null/);
      }
    }
  });
  it('les nouveaux organes ont leurs fiches (méduse, nid d\'ouvrières, aérodrome)', () => {
    const cles = (id: OrganId): string[] => organFacts(id).map(([k]) => k);
    expect(cles('meduse')).toContain('Filaments');
    expect(cles('ouvrieres')).toContain('Soin');
    expect(cles('aerodrome')).toContain('Éclosion');
  });
  it('l\'éclosion s\'écrit avec le bon genre : une fouisseuse, une libellule, un frelon', () => {
    const eclosion = (id: OrganId): string => organFacts(id).find(([k]) => k === 'Éclosion')![1];
    expect(eclosion('terrier')).toMatch(/^un[e]? /);
    expect(eclosion('terrier')).toContain('une ' + CREATURES.fouisseuse.name.toLowerCase());
    expect(eclosion('ruche')).toContain('une libellule');
    expect(eclosion('aerodrome')).toContain('un frelon de siège');
  });
});
