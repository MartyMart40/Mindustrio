import { describe, expect, it } from 'vitest';
import { ANIMALS, CREATURES, HUMANS, ITEMS, ORGANS } from '../../src/content/content';
import { axeBleuJaune, couleurAmi, couleurEnnemi, couleurMatiere, eclaircir, luminance, normMode, paletteCouleurs } from '../../src/render/couleurs';
import { PREFS } from '../../src/ui/confort';

const col = (src: Record<string, { color: string }>): Record<string, string> => {
  const o: Record<string, string> = {};
  for (const k of Object.keys(src)) o[k] = src[k].color;
  return o;
};
const BASE = { matieres: col(ITEMS), amis: col(CREATURES), ennemis: col(HUMANS) };

describe('couleurs : préférence vers palette', () => {
  it('la préférence existe dans Confort, Normales par défaut', () => {
    const p = PREFS.find((d) => d.key === 'couleurs')!;
    expect(p.choices.map((c) => c.value)).toEqual(['normales', 'daltonisme', 'contraste']);
    expect(p.defTouch).toBe('normales');
    expect(p.defMouse).toBe('normales');
  });
  it('une valeur inconnue donne Normales', () => {
    expect(normMode('zzz')).toBe('normales');
    expect(normMode(null)).toBe('normales');
    expect(normMode('daltonisme')).toBe('daltonisme');
    expect(normMode('contraste')).toBe('contraste');
  });
  it('Normales ne remplace aucune couleur du contenu', () => {
    const p = paletteCouleurs('normales', BASE);
    expect(p.matieres).toEqual({});
    expect(p.amis).toEqual({});
    expect(p.ennemis).toEqual({});
    expect(p.contourEnnemi).toBeNull();
    expect(p.contourCerveau).toBeNull();
    for (const id of Object.keys(ITEMS)) expect(couleurMatiere(p, id, ITEMS[id as keyof typeof ITEMS].color)).toBe(ITEMS[id as keyof typeof ITEMS].color);
    expect(p.barre).toEqual({ bon: '#8fd14f', moyen: '#f0b64a', bas: '#ff6b4a', ennemi: '#5fb0ff' });
  });
  it('Daltonisme : ami et ennemi ne diffèrent pas que par le rouge-vert', () => {
    const p = paletteCouleurs('daltonisme', BASE);
    // axe bleu-jaune : les amis du côté bleu, les ennemis du côté jaune, avec un écart net
    expect(axeBleuJaune(p.ami)).toBeGreaterThan(40);
    expect(axeBleuJaune(p.ennemi)).toBeLessThan(-40);
    expect(axeBleuJaune(p.ami) - axeBleuJaune(p.ennemi)).toBeGreaterThan(120);
    for (const id of Object.keys(CREATURES)) expect(axeBleuJaune(couleurAmi(p, id, CREATURES[id as keyof typeof CREATURES].color)), id).toBeGreaterThan(40);
    for (const id of Object.keys(HUMANS)) expect(axeBleuJaune(couleurEnnemi(p, id, HUMANS[id as keyof typeof HUMANS].color)), id).toBeLessThan(-40);
    // tirs : même séparation
    expect(axeBleuJaune(p.tir.ami)).toBeGreaterThan(axeBleuJaune(p.tir.ennemi) + 120);
  });
  it('Daltonisme : la composante rouge-vert seule ne sépare pas ami et ennemi (clarté et bleu aussi)', () => {
    const p = paletteCouleurs('daltonisme', BASE);
    const rg = (h: string): number => { const n = parseInt(h.slice(1), 16); return (n >> 16) & 255; };
    // le bleu les sépare même si l'on ignore le canal rouge
    const bleu = (h: string): number => parseInt(h.slice(1), 16) & 255;
    expect(Math.abs(bleu(p.ami) - bleu(p.ennemi))).toBeGreaterThan(100);
    expect(rg(p.ami)).toBeLessThan(rg(p.ennemi));
  });
  it('Daltonisme : chaque matière a une couleur propre et les barres évitent rouge contre vert', () => {
    const p = paletteCouleurs('daltonisme', BASE);
    const ids = Object.keys(ITEMS);
    const cols = ids.map((id) => couleurMatiere(p, id, ITEMS[id as keyof typeof ITEMS].color));
    expect(new Set(cols).size).toBe(ids.length);
    expect(p.barre.bon).not.toBe(p.barre.bas);
    expect(axeBleuJaune(p.barre.bon)).toBeGreaterThan(0);
    expect(Math.abs(luminance(p.barre.bon) - luminance(p.barre.bas))).toBeGreaterThan(0.1);
  });
  it('Contraste élevé : contours blancs, couleurs plus claires', () => {
    const p = paletteCouleurs('contraste', BASE);
    expect(p.contourEnnemi).toBe('#ffffff');
    expect(p.contourCerveau).toBe('#ffffff');
    expect(p.largeurPaquet).toBeGreaterThan(paletteCouleurs('normales').largeurPaquet);
    for (const id of Object.keys(HUMANS)) {
      expect(luminance(couleurEnnemi(p, id, ''))).toBeGreaterThan(luminance(HUMANS[id as keyof typeof HUMANS].color));
    }
    for (const id of Object.keys(ITEMS)) {
      expect(luminance(couleurMatiere(p, id, ''))).toBeGreaterThanOrEqual(luminance(ITEMS[id as keyof typeof ITEMS].color));
    }
  });
  it('eclaircir borne et garde le format', () => {
    expect(eclaircir('#000000', 1)).toBe('#ffffff');
    expect(eclaircir('#123456', 0)).toBe('#123456');
  });
  it('les animaux restent hors palette (aucun remplacement)', () => {
    expect(Object.keys(ANIMALS).length).toBeGreaterThan(0);
    expect(paletteCouleurs('daltonisme').amis.chevreuil).toBeUndefined();
  });
  it('daltonisme : la méduse et les ouvrières (organes à bibittes) passent au bleu, jamais au jaune des ennemis', () => {
    const p = paletteCouleurs('daltonisme', BASE);
    for (const id of ['meduse', 'ouvrieres'] as const) {
      const c = couleurAmi(p, id, ORGANS[id].color);
      expect(c, id).not.toBe(ORGANS[id].color);
      expect(axeBleuJaune(c), id).toBeGreaterThan(0);
    }
  });
});
