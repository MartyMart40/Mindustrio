/**
 * Passer une cinématique : logique commune (touches, bouton « Passer », garde contre les gestes accidentels).
 * Rien ici ne touche la simulation : on avance seulement l’horloge de l’image, jamais les étapes qui
 * changent l’état du jeu (le changement de monde se fait toujours, une seule fois, à son heure).
 */
import './passer.css';
import { h } from './dom';
import { TAP_DELAI } from './sequenceMonde';

/** Échap, Espace et Entrée passent une cinématique (Espace s’écrit aussi « Spacebar » sur de vieux navigateurs). */
export function estTouchePasser(key: string): boolean {
  return key === 'Escape' || key === ' ' || key === 'Spacebar' || key === 'Enter';
}

/** Une touche maintenue (répétition automatique) ne passe rien : un seul appui, un seul saut. */
export function toucheAcceptee(e: { key: string; repeat?: boolean }): boolean {
  return estTouchePasser(e.key) && !e.repeat;
}

/**
 * Bouton « Passer » discret : un vrai bouton (clavier, lecteur d’écran), posé en haut à droite, d’au moins 44 px.
 * Il n’est actif qu’après le délai de garde, pour qu’un doigt qui vient de lancer la séquence ne la passe pas.
 */
export function creerBoutonPasser(parent: HTMLElement, surPasser: () => void, delaiMs = Math.round(TAP_DELAI * 1000)): HTMLButtonElement {
  const b = h('button', 'passer-btn', 'Passer', parent) as HTMLButtonElement;
  b.type = 'button';
  b.setAttribute('aria-label', 'Passer la cinématique');
  b.disabled = true;
  window.setTimeout(() => { b.disabled = false; b.classList.add('passer-on'); }, delaiMs);
  b.addEventListener('click', (e) => { e.stopPropagation(); if (!b.disabled) surPasser(); });
  return b;
}

/**
 * Après un saut au toucher, le doigt est encore posé : on garde l’écran capteur jusqu’à son relâchement
 * (et un court instant ensuite), pour que ni le pointerup ni le clic synthétisé n’atteignent le jeu dessous.
 * `liberer` est appelé à la fin de la garde.
 */
export function garderJusquAuRelachement(liberer: () => void, delaiMs = 350): void {
  let fini = false;
  let garde = 0;
  const fin = (): void => {
    if (fini) return;
    fini = true;
    window.removeEventListener('pointerup', relache, true);
    window.removeEventListener('pointercancel', relache, true);
    window.clearTimeout(garde);
    liberer();
  };
  const relache = (): void => { window.setTimeout(fin, delaiMs); };
  window.addEventListener('pointerup', relache, true);
  window.addEventListener('pointercancel', relache, true);
  garde = window.setTimeout(fin, 2500); // doigt perdu : la garde ne reste jamais indéfiniment
}
