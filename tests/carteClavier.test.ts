/** Carte galactique au clavier : parcours des planètes et Tab gardé dans la fenêtre. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { planeteVoisine } from '../src/ui/galaxie';

describe('carte galactique au clavier', () => {
  it('les flèches passent à la planète voisine, bornée aux deux bouts', () => {
    expect(planeteVoisine('ArrowRight', 3, 33)).toBe(4);
    expect(planeteVoisine('ArrowDown', 3, 33)).toBe(4);
    expect(planeteVoisine('ArrowLeft', 3, 33)).toBe(2);
    expect(planeteVoisine('ArrowLeft', 1, 33)).toBe(1);
    expect(planeteVoisine('ArrowRight', 33, 33)).toBe(33);
    expect(planeteVoisine('Home', 9, 33)).toBe(1);
    expect(planeteVoisine('End', 9, 33)).toBe(33);
    expect(planeteVoisine('Tab', 9, 33)).toBeNull();
    expect(planeteVoisine('Escape', 9, 33)).toBeNull();
  });

  it('la carte garde Tab dans sa fenêtre et lit planeteVoisine', () => {
    const src = readFileSync('src/ui/carteGalactique.ts', 'utf8') as string;
    expect(src).toContain('boucleTab(e, this.layer)');
    expect(src).toContain('planeteVoisine(');
  });
});
