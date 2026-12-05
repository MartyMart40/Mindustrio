import { describe, expect, it } from 'vitest';
import { PLAFOND_CANVAS, TAILLES_TEXTE, echelleCanvas, echelleTexte, normTaille } from '../../src/ui/texte';

describe('taille du texte', () => {
  it('normalise les valeurs inconnues vers normale', () => {
    expect(normTaille(undefined)).toBe('normale');
    expect(normTaille(null)).toBe('normale');
    expect(normTaille('énorme')).toBe('normale');
    expect(normTaille('grande')).toBe('grande');
    expect(normTaille('tres-grande')).toBe('tres-grande');
  });
  it('donne un facteur croissant pour l\'interface', () => {
    const f = TAILLES_TEXTE.map((t) => echelleTexte(t));
    expect(f[0]).toBe(1);
    expect(f[1]).toBeGreaterThan(f[0]);
    expect(f[2]).toBeGreaterThan(f[1]);
    expect(echelleTexte('inconnue')).toBe(1);
  });
  it('plafonne le facteur du canvas', () => {
    for (const t of TAILLES_TEXTE) {
      expect(echelleCanvas(t)).toBeLessThanOrEqual(PLAFOND_CANVAS);
      expect(echelleCanvas(t)).toBeLessThanOrEqual(echelleTexte(t));
    }
    expect(echelleCanvas('tres-grande')).toBe(PLAFOND_CANVAS);
    expect(echelleCanvas('normale')).toBe(1);
  });
});
