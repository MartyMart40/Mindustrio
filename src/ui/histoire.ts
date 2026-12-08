/**
 * Petite histoire au lancement d’une partie neuve : quelques pages à faire défiler avec « Suivant ».
 * Purement visuelle : la simulation attend la fin (l’appelant la suspend), rien d’autre ne change.
 */
import './histoire.css';
import { h } from './dom';

/** Les pages, dans l’ordre ; la dernière est la chute. */
export const PAGES_HISTOIRE: readonly string[] = [
  'Il était une fois…',
  'Il était une fois une race gluante qui voulait survivre. Elle erra longtemps entre les étoiles, affamée, visqueuse et franchement pas jolie. Puis, un beau jour, elle trouva une petite planète bleue remplie d’humains croustillants : la planète Terre. Tout allait pour le mieux… jusqu’au jour où…',
  'Marc, t’es un noob.',
];

/** Affiche l’histoire par-dessus le jeu ; `fin` est appelé une seule fois, à la dernière page ou si on la passe (Échap). */
export function montrerHistoire(parent: HTMLElement, fin: () => void, pages: readonly string[] = PAGES_HISTOIRE): void {
  if (pages.length === 0) { fin(); return; }
  const fond = h('div', 'vx-histoire', undefined, parent);
  fond.setAttribute('role', 'dialog');
  fond.setAttribute('aria-modal', 'true');
  fond.setAttribute('aria-label', 'Histoire');
  const boite = h('div', 'vx-histoire-boite', undefined, fond);
  let texte = h('p', 'vx-histoire-texte', '', boite);
  texte.setAttribute('aria-live', 'polite');
  const pied = h('div', 'vx-histoire-pied', undefined, boite);
  const points = h('span', 'vx-histoire-points', '', pied);
  const suivant = h('button', 'vx-btn vx-btn-swarm', 'Suivant', pied) as HTMLButtonElement;
  suivant.type = 'button';
  let i = 0, fini = false;
  const terminer = (): void => {
    if (fini) return;
    fini = true;
    window.removeEventListener('keydown', touche, true);
    fond.remove();
    fin();
  };
  const montrer = (): void => {
    // un nouvel élément à chaque page pour rejouer l’apparition
    const neuf = h('p', 'vx-histoire-texte' + (i === pages.length - 1 && pages.length > 1 ? ' vx-histoire-fin' : ''), pages[i]);
    neuf.setAttribute('aria-live', 'polite');
    texte.replaceWith(neuf);
    texte = neuf;
    points.textContent = (i + 1) + ' / ' + pages.length;
    suivant.textContent = i === pages.length - 1 ? 'Jouer' : 'Suivant';
  };
  const avancer = (): void => { if (i < pages.length - 1) { i++; montrer(); } else terminer(); };
  const touche = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); terminer(); }
    else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); e.stopPropagation(); avancer(); }
  };
  suivant.addEventListener('click', (e) => { e.stopPropagation(); avancer(); });
  fond.addEventListener('pointerdown', (e) => e.stopPropagation());
  window.addEventListener('keydown', touche, true);
  montrer();
  suivant.focus();
}
