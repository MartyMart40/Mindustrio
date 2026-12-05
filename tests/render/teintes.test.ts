import { describe, expect, it } from 'vitest';
import { HUMANS } from '../../src/content/content';
import { eclaircir, paletteCouleurs, MODES_COULEURS } from '../../src/render/couleurs';
import type { ModeCouleurs } from '../../src/render/couleurs';
import {
  DEF_TEINTES, REFERENCES_JOUEUR, TEINTES, distanceCouleur, normTeinte, setTeinte, teinter, teinterCouleur, teinteCourante,
} from '../../src/render/teintes';
import type { Teinte } from '../../src/render/teintes';

const hex = /^#[0-9a-f]{6}$/;

/** Couleurs d'humains et de dangers telles que le mode les montre. */
function couleursHumains(mode: ModeCouleurs): string[] {
  const base: Record<string, string> = {};
  for (const id of Object.keys(HUMANS)) base[id] = HUMANS[id as keyof typeof HUMANS].color;
  const pal = paletteCouleurs(mode, { ennemis: base });
  const out = Object.keys(base).map((id) => pal.ennemis[id] ?? base[id]);
  out.push(pal.ennemi, pal.barre.ennemi, pal.tir.ennemi);
  // repères de danger du rendu : alerte, flamme, lueur d'incendie
  out.push(mode === 'contraste' ? eclaircir('#ff6b4a', 0.2) : '#ff6b4a', '#ff4a3a', '#ff9a3c', '#ffb45c');
  return out;
}

describe('palette des teintes', () => {
  it('liste cinq teintes avec une pastille valide et un nom', () => {
    expect(TEINTES).toEqual(['magenta', 'abysse', 'venin', 'braise', 'spectre']);
    for (const t of TEINTES) {
      expect(DEF_TEINTES[t].id).toBe(t);
      expect(DEF_TEINTES[t].label.length).toBeGreaterThan(2);
      expect(DEF_TEINTES[t].pastille).toMatch(hex);
    }
  });

  it('normalise une valeur de préférence inconnue en Magenta', () => {
    expect(normTeinte(null)).toBe('magenta');
    expect(normTeinte('rouge')).toBe('magenta');
    for (const t of TEINTES) expect(normTeinte(t)).toBe(t);
  });

  it('Magenta rend strictement les valeurs actuelles, dans tous les modes', () => {
    const exemples = ['#8d3b7c', '#a8407f', '#c2457f', '#ffd0ee', '#170a18', '#5fb0ff', 'rgba(255,143,192,0.16)', 'rgb(10,20,30)', '#8fd14f', 'n\'importe quoi'];
    for (const m of MODES_COULEURS) for (const c of exemples) expect(teinterCouleur(c, 'magenta', m)).toBe(c);
    setTeinte('magenta', 'normales');
    expect(teinteCourante()).toBe('magenta');
    for (const c of exemples) expect(teinter(c)).toBe(c);
  });

  it('les couleurs d\'origine du joueur sont les valeurs du jeu actuel', () => {
    expect(REFERENCES_JOUEUR.slice(0, 4)).toEqual(['#8d3b7c', '#a8407f', '#c2457f', '#d0508f']);
    expect(DEF_TEINTES.magenta.reglage).toMatchObject({ hue: 312, ecart: 1, sat: 1, dl: 0, blanc: 0, autres: 1 });
  });

  it('ne touche ni les humains, ni les matières, ni les contours sombres', () => {
    for (const t of TEINTES) {
      for (const m of MODES_COULEURS) {
        for (const c of ['#5fb0ff', '#ff9a3c', '#8fd14f', '#ffd84a', '#58d6c4', '#170a18', '#0a0a10', 'rgba(255,90,60,0.45)', '#ff6b4a']) {
          expect(teinterCouleur(c, t, m)).toBe(c);
        }
      }
    }
  });

  it('garde le format (hex, rgb, rgba) et l\'opacité', () => {
    for (const t of TEINTES.slice(1)) {
      expect(teinterCouleur('#c2457f', t, 'normales')).toMatch(hex);
      expect(teinterCouleur('rgba(255,143,192,0.16)', t, 'normales')).toMatch(/^rgba\(\d+,\d+,\d+,0\.16\)$/);
      expect(teinterCouleur('rgb(194,69,127)', t, 'normales')).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    }
  });

  it('chaque teinte change bien la chair du joueur', () => {
    for (const t of TEINTES.slice(1)) {
      for (const c of REFERENCES_JOUEUR) expect(teinterCouleur(c, t, 'normales')).not.toBe(c);
    }
  });

  it('garde les écarts de clarté entre les tons (le relief reste lisible)', () => {
    const lum = (c: string): number => { const n = parseInt(c.slice(1), 16); return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
    for (const t of TEINTES.slice(1)) {
      const sombre = teinterCouleur('#6a2060', t, 'normales'), clair = teinterCouleur('#ffd0ee', t, 'normales');
      expect(lum(clair) - lum(sombre)).toBeGreaterThan(60);
    }
  });

  it('Spectre est pâle et presque sans couleur', () => {
    const c = teinterCouleur('#a8407f', 'spectre', 'normales');
    const n = parseInt(c.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(60);
    expect(Math.min(r, g, b)).toBeGreaterThan(110);
  });

  it('le mémo donne toujours la même réponse, et change avec la teinte', () => {
    setTeinte('venin', 'normales');
    const a = teinter('#a8407f');
    expect(teinter('#a8407f')).toBe(a);
    expect(a).toBe(teinterCouleur('#a8407f', 'venin', 'normales'));
    expect(setTeinte('venin', 'normales')).toBe(false);
    expect(setTeinte('braise', 'normales')).toBe(true);
    expect(teinter('#a8407f')).not.toBe(a);
    setTeinte('magenta', 'normales');
  });
});

describe('joueur et humains restent distincts', () => {
  // Seuils de distance de couleur (delta E, CIE76). Un daltonien perd beaucoup de teinte : seuil plus bas.
  const SEUIL: Record<ModeCouleurs, number> = { normales: 14, contraste: 14, daltonisme: 10 };
  for (const t of TEINTES) {
    for (const m of MODES_COULEURS) {
      it(`${t} en mode ${m}`, () => {
        const humains = couleursHumains(m);
        let pire = Infinity, qui = '';
        for (const ref of REFERENCES_JOUEUR) {
          const joueur = teinterCouleur(ref, t, m);
          for (const h of humains) {
            const d = distanceCouleur(joueur, h, m === 'daltonisme');
            if (d < pire) { pire = d; qui = joueur + ' contre ' + h; }
          }
        }
        expect(pire, qui).toBeGreaterThanOrEqual(SEUIL[m]);
      });
    }
  }
});

describe('distance de couleur', () => {
  it('est nulle pour deux couleurs identiques et grande entre noir et blanc', () => {
    expect(distanceCouleur('#a8407f', '#a8407f')).toBeCloseTo(0, 5);
    expect(distanceCouleur('#000000', '#ffffff')).toBeGreaterThan(95);
  });
});

export type { Teinte };
