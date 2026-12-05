/**
 * Garde-fou de fluidité : en qualité Haute, si la moyenne des images tombe sous SEUIL_FPS pendant
 * FENETRE_MS de jeu, on propose UNE fois au joueur de passer en Auto (jamais de bascule silencieuse).
 * Logique pure, sans DOM : app.ts lui donne la durée de chaque image et affiche la proposition.
 * La fenêtre repart de zéro dès que la mesure est interrompue (qualité autre que Haute, page cachée,
 * image très longue : onglet endormi).
 */

/** Cadence moyenne en dessous de laquelle Haute est jugée injouable (images par seconde). */
export const SEUIL_FPS = 24;
/** Durée de mesure (ms). */
export const FENETRE_MS = 10000;
/** Une image plus longue que ça (ms) n'est pas de la lenteur mais une pause : la fenêtre repart. */
export const IMAGE_PAUSE_MS = 1000;

export class GardeFluidite {
  private acc = 0;
  private n = 0;
  private propose = false;

  /** Vrai si la proposition a déjà été faite (une seule fois par partie ouverte). */
  get dejaPropose(): boolean { return this.propose; }

  /** Repart de zéro (changement de qualité, page cachée). */
  reset(): void { this.acc = 0; this.n = 0; }

  /**
   * Note une image de dt ms. `actif` : qualité Haute et page visible. Rend vrai une seule fois,
   * à la fin de la première fenêtre dont la moyenne est sous le seuil.
   */
  note(dt: number, actif: boolean): boolean {
    if (this.propose) return false;
    if (!actif || !(dt > 0) || dt > IMAGE_PAUSE_MS) { this.reset(); return false; }
    this.acc += dt; this.n++;
    if (this.acc < FENETRE_MS) return false;
    const fps = (this.n * 1000) / this.acc;
    this.reset();
    if (fps >= SEUIL_FPS) return false;
    this.propose = true;
    return true;
  }
}
