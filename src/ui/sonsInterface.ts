/**
 * Sons d'interface : un panneau qui s'ouvre ou se ferme. Lecture seule du DOM (un observateur sur la fenêtre modale),
 * pour ne rien changer au HUD. La décision est pure (transitionPanneau) ; l'outil pris en main et la validation
 * sont joués par l'appelant.
 */

export type SonPanneau = 'uiOuvre' | 'uiFerme' | null;

/**
 * Son à jouer quand la fenêtre modale passe de l'état `avant` à l'état `apres` (ouverte ou non).
 * Changer de panneau sans fermer ne fait aucun bruit.
 */
export function transitionPanneau(avant: boolean, apres: boolean): SonPanneau {
  if (avant === apres) return null;
  return apres ? 'uiOuvre' : 'uiFerme';
}

/** Vrai si la fenêtre modale est ouverte (pas en train de se fermer). */
export function panneauOuvert(classes: { contains(c: string): boolean }): boolean {
  return classes.contains('vx-open') && !classes.contains('vx-closing');
}

/** Branche les sons de panneau sur la fenêtre modale du HUD, dès qu'elle existe. Ne fait rien sans DOM. */
export function brancherSonsInterface(racine: HTMLElement, sfx: { play(nom: 'uiOuvre' | 'uiFerme'): void }): void {
  try {
    if (typeof MutationObserver !== 'function') return;
    let modale: Element | null = null;
    let ouvert = false;
    const regarde = (): void => {
      if (!modale) return;
      const etat = panneauOuvert(modale.classList);
      const son = transitionPanneau(ouvert, etat);
      ouvert = etat;
      if (son) { try { sfx.play(son); } catch { /* rien */ } }
    };
    const surModale = new MutationObserver(regarde);
    const attache = (): boolean => {
      modale = racine.querySelector('.vx-modal');
      if (!modale) return false;
      ouvert = panneauOuvert(modale.classList);
      surModale.observe(modale, { attributes: true, attributeFilter: ['class'] });
      return true;
    };
    if (attache()) return;
    // le HUD n'est pas encore construit : on attend sa fenêtre modale
    const attente = new MutationObserver(() => { if (attache()) attente.disconnect(); });
    attente.observe(racine, { childList: true, subtree: true });
  } catch { /* pas de sons de panneau */ }
}
