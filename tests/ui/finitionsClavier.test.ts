// Finitions du curseur au clavier : consignes avec la touche K, repère visible, retour au Menu.
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { entreeClavier, noterEntree, suivreEntree, texteClavier } from '../../src/ui/entree';
import { FENETRES_DU_MENU } from '../../src/ui/hud';

describe('consignes avec la touche K', () => {
  it('au clavier, la première consigne « Clique » mentionne K', () => {
    expect(texteClavier('Clique un bosquet d’arbres.', true)).toBe('Clique (ou touche K) un bosquet d’arbres.');
    expect(texteClavier('Bouton Voir, puis clique le tapis vivant.', true)).toBe('Bouton Voir, puis clique (ou touche K) le tapis vivant.');
  });
  it('sans clavier, ou sans « clique », le texte ne change pas ; pas de doublon', () => {
    expect(texteClavier('Clique un bosquet.', false)).toBe('Clique un bosquet.');
    expect(texteClavier('Ouvre Récolte.', true)).toBe('Ouvre Récolte.');
    expect(texteClavier('Clique (ou touche K) un bosquet.', true)).toBe('Clique (ou touche K) un bosquet.');
  });
  it('la dernière entrée suit le clavier puis le pointeur', () => {
    const cible = new EventTarget();
    const retire = suivreEntree(cible);
    noterEntree('pointeur');
    const k = new Event('keydown'); (k as Event & { key: string }).key = 'a'; cible.dispatchEvent(k);
    expect(entreeClavier()).toBe(true);
    const m = new Event('keydown'); (m as Event & { key: string }).key = 'Shift'; cible.dispatchEvent(m);
    expect(entreeClavier()).toBe(true);
    cible.dispatchEvent(new Event('pointerdown'));
    expect(entreeClavier()).toBe(false);
    retire();
  });
  it('l’encart de départ cite la touche K', () => {
    expect(readFileSync('src/ui/hud.ts', 'utf8')).toContain("' (ou touche K, puis Entrée)'");
  });
});

describe('repère du curseur', () => {
  const css = readFileSync('src/ui/style.css', 'utf8');
  it('contour épais, halo et pulsation, coupés en mouvement réduit', () => {
    expect(css).toMatch(/\.vx-curseur \{[^}]*border: 4px solid/);
    expect(css).toMatch(/\.vx-curseur \{[^}]*animation: vx-curseur-pulse/);
    expect(css).toContain('.vx-curseur.vx-calme { animation: none; }');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.vx-curseur \{ animation: none; \} \}/);
  });
});

describe('fenêtres du Menu', () => {
  it('Production, Codex, Nouveautés et Hauts faits reviennent au Menu', () => {
    expect(FENETRES_DU_MENU).toEqual(['production', 'codex', 'nouveautes', 'hautsfaits']);
  });
});
