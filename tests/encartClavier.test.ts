import { describe, expect, it } from 'vitest';
import { cibleTab, toucheFermeEncart, toucheSeuleFermeEncart } from '../src/ui/focus';

describe('encart « Pour commencer » au clavier', () => {
  it('une touche du jeu le referme, pas Tab ni les modificateurs', () => {
    for (const k of ['1', 'r', ' ', 'Enter', 'Escape', 'ArrowLeft', 'z']) expect(toucheFermeEncart(k)).toBe(true);
    for (const k of ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']) expect(toucheFermeEncart(k)).toBe(false);
  });

  it('Espace, Entrée et Échap ne font alors que le fermer', () => {
    for (const k of [' ', 'Enter', 'Escape']) expect(toucheSeuleFermeEncart(k)).toBe(true);
    for (const k of ['1', 'r', 'ArrowLeft', 'Tab']) expect(toucheSeuleFermeEncart(k)).toBe(false);
  });
});

describe('Tab dans une fenêtre modale (récap, panneaux)', () => {
  it('boucle aux bouts, laisse l’ordre naturel ailleurs', () => {
    expect(cibleTab(2, 3, false)).toBe(0);
    expect(cibleTab(0, 3, true)).toBe(2);
    expect(cibleTab(1, 3, false)).toBeNull();
    expect(cibleTab(1, 3, true)).toBeNull();
  });

  it('un focus hors de la fenêtre y est ramené, une fenêtre sans élément bloque Tab', () => {
    expect(cibleTab(-1, 3, false)).toBe(0);
    expect(cibleTab(-1, 3, true)).toBe(2);
    expect(cibleTab(0, 0, false)).toBe(-1);
  });

  it('une fenêtre à un seul bouton garde le focus dessus', () => {
    expect(cibleTab(0, 1, false)).toBe(0);
    expect(cibleTab(0, 1, true)).toBe(0);
  });
});
