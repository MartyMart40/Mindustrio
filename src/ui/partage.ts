/**
 * Partage de texte (récap de planète, fin de défi) : feuille de partage du système si elle existe, sinon presse-papiers,
 * sinon zone de texte sélectionnée. Le joueur reçoit toujours un message clair. La logique est pure (dépendances
 * injectées) pour être testée sans navigateur.
 */

export type Moyen = 'partage' | 'presse-papiers' | 'zone';

/** Premier moyen à tenter selon ce que le navigateur offre. */
export function choisirMoyen(dispo: { partage: boolean; presse: boolean }): Moyen {
  if (dispo.partage) return 'partage';
  return dispo.presse ? 'presse-papiers' : 'zone';
}

export interface IssuePartage {
  /** partage : feuille système ; copie : dans le presse-papiers ; zone : à copier à la main ; annule : le joueur a fermé la feuille */
  issue: 'partage' | 'copie' | 'zone' | 'annule';
  message: string;
}

export interface DepsPartage {
  /** feuille de partage du système (absente si non disponible) */
  partager?: (donnees: { title: string; text: string }) => Promise<void>;
  /** écriture asynchrone dans le presse-papiers (absente si non disponible) */
  ecrire?: (texte: string) => Promise<void>;
  /** ancienne méthode (execCommand) : vrai si la copie a réussi */
  copierAncien?: (texte: string) => boolean;
}

export const MSG_PARTAGE = 'Partagé.';
export const MSG_COPIE = 'Copié dans le presse-papiers.';
export const MSG_ANNULE = 'Partage annulé.';
export const MSG_ZONE = 'Copie automatique impossible : le texte est sélectionné, copie-le avec Ctrl+C (ou en le touchant longuement).';

const estAnnulation = (e: unknown): boolean => typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';

/** Tente les moyens dans l'ordre ; ne rejette jamais. */
export async function partagerTexte(titre: string, texte: string, d: DepsPartage): Promise<IssuePartage> {
  if (d.partager) {
    try {
      await d.partager({ title: titre, text: texte });
      return { issue: 'partage', message: MSG_PARTAGE };
    } catch (e) {
      if (estAnnulation(e)) return { issue: 'annule', message: MSG_ANNULE };
      /* feuille refusée (iframe, permission) : on se rabat sur la copie */
    }
  }
  if (d.ecrire) {
    try { await d.ecrire(texte); return { issue: 'copie', message: MSG_COPIE }; } catch { /* repli suivant */ }
  }
  if (d.copierAncien) {
    try { if (d.copierAncien(texte)) return { issue: 'copie', message: MSG_COPIE }; } catch { /* repli suivant */ }
  }
  return { issue: 'zone', message: MSG_ZONE };
}

/** Dépendances réelles du navigateur, avec détection prudente (jamais d'exception). */
export function depsNavigateur(texte: string, titre: string): DepsPartage {
  const d: DepsPartage = {};
  try {
    const nav = navigator as Navigator & { canShare?: (x: ShareData) => boolean };
    if (typeof nav.share === 'function' && (typeof nav.canShare !== 'function' || nav.canShare({ title: titre, text: texte }))) {
      d.partager = (x) => nav.share(x);
    }
  } catch { /* pas de feuille de partage */ }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') d.ecrire = (t) => navigator.clipboard.writeText(t);
  } catch { /* pas de presse-papiers */ }
  d.copierAncien = (t) => {
    const ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  };
  return d;
}

/** Partage depuis un bouton (à appeler directement dans le clic : le geste du joueur doit rester valide). */
export function partagerDepuisClic(titre: string, texte: string): Promise<IssuePartage> {
  return partagerTexte(titre, texte, depsNavigateur(texte, titre));
}

/**
 * Affiche, dans `parent` avant `avant`, une zone de texte en lecture seule contenant le texte, sélectionnée.
 * Une seule zone à la fois (la précédente est réutilisée).
 */
export function montrerZoneCopie(parent: HTMLElement, avant: Node | null, texte: string, cls: string): HTMLTextAreaElement {
  let ta = parent.querySelector<HTMLTextAreaElement>('textarea[data-partage]');
  if (!ta) {
    ta = document.createElement('textarea');
    ta.setAttribute('data-partage', '1');
    ta.readOnly = true; ta.className = cls; ta.rows = 6;
    ta.setAttribute('aria-label', 'Texte à copier');
    parent.insertBefore(ta, avant);
  }
  ta.value = texte;
  try { ta.focus(); } catch { /* rien */ }
  try { ta.scrollIntoView({ block: 'nearest' }); } catch { /* rien */ }
  ta.select();
  return ta;
}
