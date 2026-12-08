/**
 * Descente rapide de la résolution adaptative : quand les images dépassent nettement le budget
 * (moyenne au-dessus de MOYENNE_SAUT_MS sur FENETRE_SAUT_MS), on saute directement de plusieurs crans
 * au lieu de descendre d’un cran toutes les 1,5 s. La remontée reste celle, prudente, d’app.ts (un cran à la fois).
 * Logique pure, sans DOM.
 */

/** Moyenne par image (ms) au-dessus de laquelle on saute plusieurs crans. */
export const MOYENNE_SAUT_MS = 80;
/** Durée de mesure (ms de jeu) avant de décider. */
export const FENETRE_SAUT_MS = 500;
/** Cadence visée (ms par image) pour estimer la résolution utile : environ 30 images par seconde. */
export const BUDGET_MS = 33;
/** Pause (ms de jeu) après un saut, pour laisser la mesure se rétablir et éviter tout va-et-vient. */
export const PAUSE_APRES_SAUT_MS = 3000;

/** Mesure glissante : cumul des images de la fenêtre courante. */
export interface FenetreSaut { ms: number; n: number }
export const fenetreVide = (): FenetreSaut => ({ ms: 0, n: 0 });

/**
 * Cran visé pour une moyenne `moyMs` : la résolution est ramenée à peu près à ce que coûte le budget
 * (le coût de dessin suit la surface, donc le carré de la résolution), jamais moins de deux crans de plus,
 * jamais au-delà du dernier cran.
 */
export function cranApresSaut(qIndex: number, moyMs: number, crans: readonly number[]): number {
  const dernier = crans.length - 1;
  if (qIndex >= dernier) return dernier;
  const voulu = crans[qIndex] * Math.sqrt(BUDGET_MS / Math.max(moyMs, BUDGET_MS));
  let i = qIndex + 1;
  while (i < dernier && crans[i] > voulu) i++;
  return Math.min(dernier, Math.max(qIndex + 2, i));
}

/**
 * Note une image. Rend le cran à atteindre (strictement plus bas en qualité que `qIndex`) ou null.
 * Un saut ne se produit que sur une fenêtre complète d’images lentes : une image isolée ne déclenche rien.
 */
export function noteSaut(f: FenetreSaut, dt: number, qIndex: number, crans: readonly number[]): number | null {
  f.ms += dt; f.n++;
  if (f.ms < FENETRE_SAUT_MS) return null;
  const moy = f.ms / f.n;
  f.ms = 0; f.n = 0;
  if (moy <= MOYENNE_SAUT_MS) return null;
  if (qIndex >= crans.length - 1) return null;
  return cranApresSaut(qIndex, moy, crans);
}
