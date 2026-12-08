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
    const liste = focalisables(this.actif);
    if (!liste.length) { e.preventDefault(); return; }
    const i = liste.indexOf(document.activeElement as HTMLElement);
    const j = indexTab(i, liste.length, e.shiftKey);
    // seulement aux bouts (ou hors de la liste) : ailleurs, l'ordre naturel du navigateur reste
    if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === liste.length - 1)) { e.preventDefault(); liste[j].focus(); }
  }

  /** Le focus a quitté la fenêtre (par exemple vers l'interface cachée derrière) : on le ramène. */
  private dehors(e: FocusEvent): void {
    if (!this.actif) return;
    const t = e.target as HTMLElement | null;
    if (!t || this.modal.contains(t)) return;
    const cible = focalisables(this.actif)[0];
    if (cible) cible.focus({ preventScroll: true });
  }
}
