/**
 * Accessibilité des fenêtres : rôle dialog, focus d'entrée, retour du focus à l'élément d'origine, Tab qui boucle dans la fenêtre.
 * La logique de bouclage est pure (indexTab) pour être testée sans DOM.
 */

/** Index du prochain élément au Tab : boucle aux deux bouts. courant < 0 : le focus est hors de la liste. */
export function indexTab(courant: number, n: number, retour: boolean): number {
  if (n <= 0) return -1;
  if (courant < 0) return retour ? n - 1 : 0;
  return retour ? (courant - 1 + n) % n : (courant + 1) % n;
}

/**
 * Que faire d'un Tab dans une fenêtre de n éléments : null pour laisser le navigateur suivre l'ordre naturel, sinon l'index
 * à focaliser de force (aux bouts de la liste ou quand le focus est dehors), ou -1 s'il n'y a rien à atteindre (Tab bloqué).
 */
export function cibleTab(courant: number, n: number, retour: boolean): number | null {
  if (n <= 0) return -1;
  if (courant < 0 || (retour && courant === 0) || (!retour && courant === n - 1)) return indexTab(courant, n, retour);
  return null;
}

const FOCALISABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

function visible(e: HTMLElement): boolean {
  if ((e as HTMLButtonElement).disabled) return false;
  for (let a: HTMLElement | null = e; a; a = a.parentElement) if (a.hidden) return false;
  return e.getClientRects().length > 0;
}

/** Les éléments atteignables au clavier dans une fenêtre, dans l'ordre du document. */
export function focalisables(racine: HTMLElement): HTMLElement[] {
  return Array.from(racine.querySelectorAll<HTMLElement>(FOCALISABLE)).filter(visible);
}

/** Donne à une fenêtre son rôle dialog modal et son nom (le premier titre h1 ou h2). Sans effet si déjà fait. */
export function marquerDialogue(el: HTMLElement): void {
  if (el.getAttribute('role') === 'dialog') return;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  const titre = el.querySelector<HTMLElement>('h1, h2');
  if (titre) {
    if (!titre.id) titre.id = 'vx-titre-' + Math.random().toString(36).slice(2, 8);
    el.setAttribute('aria-labelledby', titre.id);
  }
}

/** Tab (et Maj+Tab) boucle dans la fenêtre : seulement aux bouts de la liste, ailleurs l'ordre naturel du navigateur reste. */
export function boucleTab(e: KeyboardEvent, fenetre: HTMLElement): void {
  const liste = focalisables(fenetre);
  const c = cibleTab(liste.indexOf(document.activeElement as HTMLElement), liste.length, e.shiftKey);
  if (c === null) return;
  e.preventDefault();
  if (c >= 0) liste[c].focus();
}

/**
 * Garde le focus dans une fenêtre modale pendant qu'elle est ouverte. entrer() place le focus dans la fenêtre et retient
 * l'élément d'origine ; sortir() le lui rend. Un changement de fenêtre sans fermeture ne perd pas l'origine.
 */
export class GardeFocus {
  private origine: HTMLElement | null = null;
  private actif: HTMLElement | null = null;

  constructor(private readonly modal: HTMLElement) {
    modal.addEventListener('keydown', (e) => this.touche(e));
    document.addEventListener('focusin', (e) => this.dehors(e));
  }

  entrer(fenetre: HTMLElement, changement: boolean): void {
    const a = document.activeElement as HTMLElement | null;
    if (!this.actif && a && a !== document.body && !this.modal.contains(a)) this.origine = a;
    this.actif = fenetre;
    if (changement || !fenetre.contains(a)) {
      const cible = focalisables(fenetre)[0];
      if (cible) cible.focus({ preventScroll: true });
      else { fenetre.tabIndex = -1; fenetre.focus({ preventScroll: true }); }
    }
  }

  sortir(): void {
    if (!this.actif) return;
    this.actif = null;
    const o = this.origine;
    this.origine = null;
    if (o && o.isConnected && visible(o)) o.focus({ preventScroll: true });
    else if (document.activeElement && this.modal.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }

  private touche(e: KeyboardEvent): void {
    if (e.key !== 'Tab' || !this.actif) return;
    boucleTab(e, this.actif);
  }

  /** Le focus a quitté la fenêtre (par exemple vers l'interface cachée derrière) : on le ramène. */
  private dehors(e: FocusEvent): void {
    if (!this.actif) return;
    const t = e.target as HTMLElement | null;
    if (!t || this.modal.contains(t)) return;
    // la carte galactique est une fenêtre à part, posée par-dessus : son focus n'est pas à ramener
    if (t.closest('.vg-layer')) return;
    const cible = focalisables(this.actif)[0];
    if (cible) cible.focus({ preventScroll: true });
  }
}

/** Les touches qui ne referment pas l’encart de départ : Tab sert à y naviguer, les modificateurs ne sont pas une action. */
const TOUCHES_NEUTRES = new Set(['Tab', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'ContextMenu', 'Dead', 'Unidentified']);

/** Une touche referme l’encart « Pour commencer » (comme le premier toucher), sauf Tab et les modificateurs. */
export function toucheFermeEncart(key: string): boolean {
  return !TOUCHES_NEUTRES.has(key);
}

/** La touche qui referme l’encart n’a alors pas d’autre effet : Espace (pause), Entrée (confirmation) et Échap (annulation) servent à le fermer. */
export function toucheSeuleFermeEncart(key: string): boolean {
  return key === ' ' || key === 'Spacebar' || key === 'Enter' || key === 'Escape';
}

/** Échap dans une zone de texte ou un champ : il en retire le focus, et il ferme aussi la fenêtre ouverte (un seul Échap suffit). */
export function echapDansChamp(key: string, cible: { tagName: string } | null): boolean {
  return key === 'Escape' && cible !== null && (cible.tagName === 'TEXTAREA' || cible.tagName === 'INPUT');
}

/** Espace pendant qu'une fenêtre est ouverte et qu'un bouton a le focus : il active le bouton (usage standard), il ne met pas le jeu en pause. */
export function espaceActiveBouton(fenetreOuverte: boolean, cible: { tagName: string } | null): boolean {
  return fenetreOuverte && cible !== null && cible.tagName === 'BUTTON';
}

/** Un champ où l'on tape du texte (ou choisit au clavier) : aucun raccourci du jeu ne s'y déclenche. */
export function estChampDeSaisie(cible: { tagName: string; isContentEditable?: boolean }): boolean {
  return cible.tagName === 'TEXTAREA' || cible.tagName === 'INPUT' || cible.tagName === 'SELECT' || cible.isContentEditable === true;
}
