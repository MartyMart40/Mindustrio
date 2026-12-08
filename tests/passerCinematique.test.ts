import { describe, expect, it } from 'vitest';
import { CHRONO, CHRONO_REDUIT, TAP_DELAI, apresPasser } from '../src/ui/sequenceMonde';
import { CHRONO_VOYAGE, CHRONO_VOYAGE_REDUIT, apresPasserVoyage } from '../src/ui/galaxie';
import { apresTapChute, CHRONO_CHUTE } from '../src/ui/chute';
import { estTouchePasser, toucheAcceptee } from '../src/ui/passer';
import { bloquerClavier } from '../src/ui/cinematique';

describe('passer une cinématique', () => {
  it('Échap, Espace et Entrée passent ; une autre touche non ; la répétition automatique non', () => {
    for (const k of ['Escape', ' ', 'Enter']) expect(estTouchePasser(k)).toBe(true);
    for (const k of ['a', 'Tab', 'ArrowUp', 'Shift']) expect(estTouchePasser(k)).toBe(false);
    expect(toucheAcceptee({ key: 'Enter', repeat: false })).toBe(true);
    expect(toucheAcceptee({ key: 'Enter', repeat: true })).toBe(false);
  });

  it('essaimage : trop tôt ignoré, sinon saut à l’ouverture, jamais au-delà ; le changement de monde reste à son heure', () => {
    for (const c of [CHRONO, CHRONO_REDUIT]) {
      expect(apresPasser(TAP_DELAI - 0.01, c)).toBeNull();
      expect(apresPasser(TAP_DELAI, c)).toBe(c.iris);
      expect(apresPasser(c.iris, c)).toBeNull();
      // le saut ne dépasse jamais l’ouverture : le temps sauté n’efface aucune étape de simulation (mid est franchi par la boucle)
      expect(c.iris).toBeGreaterThanOrEqual(c.mid);
      expect(c.iris).toBeLessThan(c.fin);
    }
  });

  it('voyage galactique : trop tôt ignoré, sinon saut au zoom final', () => {
    for (const c of [CHRONO_VOYAGE, CHRONO_VOYAGE_REDUIT]) {
      expect(apresPasserVoyage(0.1, c)).toBeNull();
      expect(apresPasserVoyage(TAP_DELAI, c)).toBe(c.zoom);
      expect(apresPasserVoyage(c.zoom + 0.1, c)).toBeNull();
      expect(c.zoom).toBeGreaterThanOrEqual(c.mid);
    }
  });

  it('chute : un seul saut jusqu’à l’ouverture, ignoré trop tôt', () => {
    expect(apresTapChute(0.1, CHRONO_CHUTE)).toBeNull();
    expect(apresTapChute(1, CHRONO_CHUTE)).toBe(CHRONO_CHUTE.ouvre);
    expect(apresTapChute(CHRONO_CHUTE.ouvre + 0.1, CHRONO_CHUTE)).toBeNull();
  });

  it('le filtre de touches avertit la cinématique d’un appui (keydown seulement) tant qu’elle est active', () => {
    const ecouteurs: Record<string, ((e: Event) => void)[]> = {};
    const cible = {
      addEventListener: (t: string, f: EventListenerOrEventListenerObject) => { (ecouteurs[t] ||= []).push(f as (e: Event) => void); },
      removeEventListener: (t: string, f: EventListenerOrEventListenerObject) => { ecouteurs[t] = (ecouteurs[t] || []).filter((x) => x !== f); },
    };
    let actif = true;
    const vus: string[] = [];
    const retire = bloquerClavier(cible, () => actif, (e) => vus.push(e.key));
    let arrete = 0;
    const ev = (type: string, key: string): Event => ({ type, key, stopPropagation: () => { arrete++; } } as unknown as Event);
    for (const f of ecouteurs.keydown) f(ev('keydown', 'Escape'));
    for (const f of ecouteurs.keyup) f(ev('keyup', 'Escape'));
    expect(vus).toEqual(['Escape']);
    expect(arrete).toBe(2);
    actif = false;
    for (const f of ecouteurs.keydown) f(ev('keydown', 'Enter'));
    expect(vus).toEqual(['Escape']);
    expect(arrete).toBe(2);
    retire();
    expect(ecouteurs.keydown.length).toBe(0);
  });
});
