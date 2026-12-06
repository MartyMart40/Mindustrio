import { afterEach, describe, expect, it } from 'vitest';
import { HUMANS } from '../../src/content/content';
import { MODES_COULEURS, paletteCouleurs } from '../../src/render/couleurs';
import {
  DEF_STYLES, STYLES, aplatEncre, aplatHex, cleStyle, couleurStyle, ennemiRefStyle, ennemisStyle, fixerStyle, normStyle, paramsStyle,
  styleCourant, voilerRgb,
} from '../../src/render/style';
import { apparenceCourante, setTeinte, teinter, teinterEtre } from '../../src/render/teintes';
import { cleLutin } from '../../src/render/sprites';
import { distanceCouleur } from '../../src/render/teintes';

afterEach(() => { setTeinte('magenta', 'normales', 'classique'); });

const base: Record<string, string> = {};
for (const id of Object.keys(HUMANS)) base[id] = HUMANS[id as keyof typeof HUMANS].color;

describe('préférence de style', () => {
  it('liste Classique, Néon et Encre, chacun avec un nom et un aperçu', () => {
    expect(STYLES).toEqual(['classique', 'neon', 'encre']);
    for (const s of STYLES) {
      expect(DEF_STYLES[s].id).toBe(s);
      expect(DEF_STYLES[s].label.length).toBeGreaterThan(2);
      expect(DEF_STYLES[s].pastille.length).toBeGreaterThan(5);
    }
  });

  it('normalise une valeur inconnue en Classique', () => {
    expect(normStyle(null)).toBe('classique');
    expect(normStyle(undefined)).toBe('classique');
    expect(normStyle('')).toBe('classique');
    expect(normStyle('pastel')).toBe('classique');
    expect(normStyle('NEON')).toBe('classique');
    for (const s of STYLES) expect(normStyle(s)).toBe(s);
  });
});

describe('choix de palette', () => {
  it('Classique ne remplace rien : couleurs d\'origine et palette inchangée', () => {
    for (const m of MODES_COULEURS) {
      const p = paletteCouleurs(m, { ennemis: base }, 'classique');
      expect(p).toEqual(paletteCouleurs(m, { ennemis: base }));
    }
    expect(paramsStyle('classique').nuitVoile).toBe(1);
    expect(voilerRgb('classique', [60, 57, 40])).toEqual([60, 57, 40]);
  });

  it('Néon : humains en cyan et rouge électrique, en couleurs Normales seulement', () => {
    const p = paletteCouleurs('normales', { ennemis: base }, 'neon');
    const ids = Object.keys(base);
    expect(Object.keys(p.ennemis).sort()).toEqual(ids.sort());
    let cyan = 0, rouge = 0;
    for (const id of ids) {
      const n = parseInt(p.ennemis[id].slice(1), 16), r = (n >> 16) & 255, b = n & 255;
      if (b > r) cyan++; else rouge++;
    }
    expect(cyan).toBeGreaterThan(3);
    expect(rouge).toBeGreaterThan(3);
    expect(p.ennemi).toBe(ennemiRefStyle('neon', 'normales'));
  });

  it('le mode daltonien prime : aucune couleur d\'humain du style, même palette qu\'en Classique', () => {
    for (const s of STYLES) {
      for (const m of ['daltonisme', 'contraste'] as const) {
        expect(ennemisStyle(s, m, base)).toEqual({});
        expect(ennemiRefStyle(s, m)).toBeNull();
        const a = paletteCouleurs(m, { ennemis: base }, s), b = paletteCouleurs(m, { ennemis: base }, 'classique');
        expect(a.ennemis).toEqual(b.ennemis);
        expect(a.amis).toEqual(b.amis);
        expect(a.matieres).toEqual(b.matieres);
        expect(a.mode).toBe(m);
      }
    }
  });

  it('Néon : les humains cyan et rouges restent distincts des tentacules du joueur, même vus par un daltonien', () => {
    setTeinte('magenta', 'normales', 'neon');
    const joueur = teinter('#c2457f');
    const p = paletteCouleurs('normales', { ennemis: base }, 'neon');
    for (const id of Object.keys(base)) expect(distanceCouleur(p.ennemis[id], joueur)).toBeGreaterThan(25);
  });

  it('Encre : aplats désaturés des couleurs d\'ennemi, valides et plus ternes que l\'origine', () => {
    const p = paletteCouleurs('normales', { ennemis: base }, 'encre');
    const sat = (c: string): number => { const n = parseInt(c.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return Math.max(r, g, b) - Math.min(r, g, b); };
    for (const id of Object.keys(base)) {
      expect(p.ennemis[id]).toMatch(/^#[0-9a-f]{6}$/);
      expect(sat(p.ennemis[id])).toBeLessThanOrEqual(sat(base[id]));
    }
    expect(aplatHex('#abc')).toBe('#abc');
  });

  it('chaque style garde une palette de sol distincte', () => {
    const c: [number, number, number] = [60, 57, 40];
    const n = voilerRgb('neon', c), e = voilerRgb('encre', c);
    expect(n[2]).toBeGreaterThan(n[0]);
    expect(n[0] + n[1] + n[2]).toBeLessThan(c[0] + c[1] + c[2]);
    expect(e[0] + e[1] + e[2]).toBeGreaterThan(480);
  });

  it('paramètres : Néon allume la nuit, Encre l\'éteint au profit d\'un voile sépia', () => {
    expect(paramsStyle('neon').nuit.eclairage).toBe(true);
    expect(paramsStyle('encre').nuit.eclairage).toBe(false);
    expect(paramsStyle('encre').nuitVoile).toBeGreaterThan(paramsStyle('neon').nuitVoile);
    const v = parseInt(paramsStyle('encre').nuit.voile.slice(1), 16);
    expect((v >> 16) & 255).toBeGreaterThan(v & 255);
  });
});

describe('couleurs du style', () => {
  it('ne change jamais la teinte, seulement saturation et clarté', () => {
    for (const s of ['neon', 'encre'] as const) for (const h of [10, 120, 200, 312]) {
      expect(couleurStyle(s, h, 0.6, 0.5)[0]).toBe(h);
    }
  });

  it('Néon éclaircit et sature les tons moyens, garde les tons très sombres sombres', () => {
    const moyen = couleurStyle('neon', 312, 0.5, 0.4);
    expect(moyen[2]).toBeGreaterThan(0.4);
    expect(moyen[1]).toBeGreaterThan(0.5);
    expect(couleurStyle('neon', 312, 0.6, 0.1)[2]).toBeLessThan(0.15);
  });

  it('Encre donne des aplats clairs et désaturés', () => {
    for (const l of [0.1, 0.4, 0.8]) {
      const c = couleurStyle('encre', 312, 0.8, l);
      expect(c[1]).toBeLessThan(0.4);
      expect(c[2]).toBeGreaterThanOrEqual(0.46);
    }
    const a = aplatEncre(40, 90, 200);
    expect(Math.max(...a) - Math.min(...a)).toBeLessThan(160);
  });

  it('teinter suit le style courant, et revient à l\'identité en Magenta Classique', () => {
    const src = '#c2457f';
    expect(teinter(src)).toBe(src);
    setTeinte('magenta', 'normales', 'neon');
    const n = teinter(src);
    expect(n).not.toBe(src);
    setTeinte('magenta', 'normales', 'encre');
    const e = teinter(src);
    expect(e).not.toBe(n);
    setTeinte('magenta', 'normales', 'classique');
    expect(teinter(src)).toBe(src);
    expect(teinterEtre(src)).toBe(src);
  });

  it('le style garde la teinte choisie et le mode daltonien (la teinte du pivot reste celle de la teinte)', () => {
    const hue = (css: string): number => {
      const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(css) ?? [];
      const r = +m[1] / 255, g = +m[2] / 255, b = +m[3] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d === 0) return 0;
      const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    for (const mode of ['normales', 'daltonisme'] as const) {
      setTeinte('venin', mode, 'classique');
      const ref = hue(teinter('rgb(194,69,127)'));
      for (const s of ['neon', 'encre'] as const) {
        setTeinte('venin', mode, s);
        expect(Math.abs(hue(teinter('rgb(194,69,127)')) - ref)).toBeLessThan(6);
      }
    }
  });
});

describe('invalidation des caches', () => {
  it('fixerStyle ne signale un changement que si le style change', () => {
    fixerStyle('classique');
    expect(fixerStyle('classique')).toBe(false);
    expect(fixerStyle('neon')).toBe(true);
    expect(styleCourant()).toBe('neon');
    expect(fixerStyle('neon')).toBe(false);
    expect(fixerStyle('classique')).toBe(true);
  });

  it('setTeinte signale le changement de style, et seulement lui', () => {
    expect(setTeinte('magenta', 'normales', 'classique')).toBe(false);
    expect(setTeinte('magenta', 'normales', 'neon')).toBe(true);
    expect(setTeinte('magenta', 'normales', 'neon')).toBe(false);
    expect(setTeinte('magenta', 'normales', 'encre')).toBe(true);
    expect(setTeinte('abysse', 'normales', 'encre')).toBe(true);
    expect(setTeinte('abysse', 'normales', 'encre')).toBe(false);
    // style non précisé : celui en vigueur est gardé
    expect(setTeinte('abysse', 'daltonisme')).toBe(true);
    expect(styleCourant()).toBe('encre');
  });

  it('les clés de lutins et de caches changent avec le style, et reviennent identiques en Classique', () => {
    setTeinte('magenta', 'normales', 'classique');
    const k0 = cleLutin('glande', '#ff00aa', 20, true, 'normales');
    const a0 = apparenceCourante();
    setTeinte('magenta', 'normales', 'neon');
    const k1 = cleLutin('glande', '#ff00aa', 20, true, 'normales');
    setTeinte('magenta', 'normales', 'encre');
    const k2 = cleLutin('glande', '#ff00aa', 20, true, 'normales');
    expect(new Set([k0, k1, k2]).size).toBe(3);
    expect(apparenceCourante()).not.toBe(a0);
    setTeinte('magenta', 'normales', 'classique');
    expect(cleLutin('glande', '#ff00aa', 20, true, 'normales')).toBe(k0);
    expect(cleStyle('classique')).toBe('');
    expect(cleStyle('neon')).not.toBe(cleStyle('encre'));
  });

  it('la mémoire de couleurs est vidée au changement de style (aucune couleur périmée)', () => {
    setTeinte('magenta', 'normales', 'neon');
    const n = teinter('#a8407f');
    setTeinte('magenta', 'normales', 'encre');
    expect(teinter('#a8407f')).not.toBe(n);
    setTeinte('magenta', 'normales', 'neon');
    expect(teinter('#a8407f')).toBe(n);
  });
});
