import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { decalageColonneTiroir } from '../../src/ui/rapide';

const css = readFileSync('src/ui/style.css', 'utf8');

describe('colonne de vue et tiroir d’organes (portrait)', () => {
  it('sans tiroir ouvert, la colonne ne bouge pas', () => {
    expect(decalageColonneTiroir(0, 180, 664, 76, 150)).toBe(0);
  });
  it('un tiroir ouvert la fait monter juste au-dessus de lui', () => {
    expect(decalageColonneTiroir(85, 180, 664, 76, 150)).toBe(91);
    expect(decalageColonneTiroir(84.2, 180, 664, 76, 150)).toBe(91);
  });
  it('faute de place sous le haut libre, elle se cache (null)', () => {
    expect(decalageColonneTiroir(200, 180, 664, 76, 250)).toBeNull();
    expect(decalageColonneTiroir(85, 180, 400, 76, 150)).toBeNull();
  });
});

describe('seuils d’écran du téléphone', () => {
  it('aucun trou entre le portrait compact (largeur 560 au plus) et le paysage (largeur 561 au moins)', () => {
    // un téléphone en paysage de 561 à 599 px de large (iPhone SE 568 x 320) ne recevait ni l’une ni l’autre des mises en page
    expect(css).not.toMatch(/min-width:\s*600px/);
    expect(css).not.toMatch(/max-width:\s*599px/);
    expect(css).toMatch(/\(max-height:\s*520px\)\s*and\s*\(min-width:\s*561px\)/);
    expect(css).toMatch(/@media \(max-width:\s*560px\)/);
  });
});
