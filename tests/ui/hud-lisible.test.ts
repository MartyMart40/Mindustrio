import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { refusedMatters, toastLife } from '../../src/ui/widgets';
import { LIFE_MAX_MS } from '../../src/ui/messages';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('notifications', () => {
  it('durées : selon la longueur, de 4,5 s à 11 s', () => {
    expect(toastLife('Court.')).toBe(4500);
    expect(toastLife('x'.repeat(60))).toBe(3500 + 55 * 60);
    expect(toastLife('x'.repeat(400))).toBe(LIFE_MAX_MS);
  });
  it('un refus nomme la matière qui manque', () => {
    expect(refusedMatters('Pas assez de biomasse.')).toEqual(['biomasse']);
    expect(refusedMatters('Il manque du fer et de l’or.')).toEqual(['fer', 'or']);
    expect(refusedMatters('Pas assez de minerai de fer.')).toEqual(['minerai_fer']);
    expect(refusedMatters('Ressources insuffisantes.')).toEqual([]);
    expect(refusedMatters('Tu as de la biomasse.')).toEqual([]);
  });
  it('aucun tiret long dans les textes testés', () => {
    expect(TIRET.test(String(refusedMatters('Pas assez de biomasse.')))).toBe(false);
  });
});

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('contraste des textes secondaires', () => {
  const css = readFileSync('src/ui/style.css', 'utf8') as string;
  const tok = (n: string): string => (css.match(new RegExp('--' + n + ':\\s*(#[0-9a-fA-F]{6})')) || [])[1];
  // fonds : panneau plein, carte de panneau, et le pire cas d'un panneau translucide posé sur une carte claire
  const fonds = ['#1a0f1a', '#24142a', '#2a212a'];
  for (const n of ['ink-dim', 'ink-faint']) {
    it(n + ' : au moins 4,5 contre 1', () => {
      for (const f of fonds) expect(contrast(tok(n), f)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('la feuille de style ne contient aucun tiret long', () => {
    expect(TIRET.test(css)).toBe(false);
  });
});
