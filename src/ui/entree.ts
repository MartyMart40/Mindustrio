/** Dernière entrée du joueur : clavier ou pointeur. Sert à écrire les consignes avec la bonne touche (K pour viser une tuile). */
let clavier = false;

/** Vrai si la dernière action du joueur était une touche du clavier (hors modificateurs). */
export function entreeClavier(): boolean { return clavier; }

/** Note une entrée : « clavier » ou « pointeur ». */
export function noterEntree(type: 'clavier' | 'pointeur'): void { clavier = type === 'clavier'; }

/** Écoute le clavier et le pointeur de la page pour tenir à jour la dernière entrée. Renvoie la fonction qui retire les écouteurs. */
export function suivreEntree(cible: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> = window): () => void {
  const clef = (e: Event): void => { const k = (e as KeyboardEvent).key; if (k !== 'Shift' && k !== 'Control' && k !== 'Alt' && k !== 'Meta') noterEntree('clavier'); };
  const ptr = (): void => noterEntree('pointeur');
  cible.addEventListener('keydown', clef, true);
  cible.addEventListener('pointerdown', ptr, true);
  return () => { cible.removeEventListener('keydown', clef, true); cible.removeEventListener('pointerdown', ptr, true); };
}

/** Ajoute la touche K à la première consigne « Clique » d'un texte (« Clique (ou touche K) ») quand le joueur est au clavier. Texte sans « clique » : inchangé. */
export function texteClavier(texte: string, clav: boolean): string {
  if (!clav || texte.includes('touche K')) return texte;
  return texte.replace(/\b([Cc])lique\b/, '$1lique (ou touche K)');
}
