// Cinématiques : pendant qu'une cinématique est à l'écran, les touches du jeu (m, g, r...) n'arrivent plus jusqu'à lui, comme pendant le récapitulatif.
import { describe, expect, it } from 'vitest';
import { bloquerClavier } from '../../src/ui/cinematique';

type Touche = Event & { key?: string; stoppee?: boolean };

function touche(cible: EventTarget, type: string, key: string): Touche {
  const e: Touche = new Event(type, { cancelable: true });
  e.key = key;
  e.stopPropagation = () => { e.stoppee = true; };
  cible.dispatchEvent(e);
  return e;
}

describe('blocage du clavier pendant les cinématiques', () => {
  it('arrête keydown et keyup tant que la cinématique est là, sans bloquer l\'action par défaut', () => {
    const cible = new EventTarget();
    const retire = bloquerClavier(cible, () => true);
    for (const k of ['m', 'g', 'r', ' ', 'Escape']) {
      expect(touche(cible, 'keydown', k).stoppee).toBe(true);
      expect(touche(cible, 'keyup', k).stoppee).toBe(true);
    }
    expect(touche(cible, 'keydown', 'Tab').defaultPrevented).toBe(false);
    retire();
  });
  it('rend les touches au jeu quand la cinématique est finie, et une fois le filtre retiré', () => {
    const cible = new EventTarget();
    let actif = true;
    const retire = bloquerClavier(cible, () => actif);
    actif = false;
    expect(touche(cible, 'keydown', 'm').stoppee).toBeUndefined();
    actif = true;
    retire();
    expect(touche(cible, 'keydown', 'm').stoppee).toBeUndefined();
  });
});
