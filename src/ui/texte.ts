/**
 * Taille du texte (Menu, Confort) : logique pure. La préférence donne un facteur d'échelle pour l'interface HTML
 * (variable CSS --ts) et un facteur plafonné pour les étiquettes dessinées au canvas.
 */

export type TailleTexte = 'normale' | 'grande' | 'tres-grande';

export const TAILLES_TEXTE: TailleTexte[] = ['normale', 'grande', 'tres-grande'];

const ECHELLE: Record<TailleTexte, number> = { 'normale': 1, 'grande': 1.15, 'tres-grande': 1.3 };

/** Plafond du facteur pour le canvas : les étiquettes grossissent moins vite que l'interface. */
export const PLAFOND_CANVAS = 1.2;

/** Valeur inconnue ou absente : taille normale. */
export function normTaille(v: string | null | undefined): TailleTexte {
  return v === 'grande' || v === 'tres-grande' ? v : 'normale';
}

/** Facteur d'échelle de l'interface HTML. */
export function echelleTexte(v: string | null | undefined): number {
  return ECHELLE[normTaille(v)];
}

/** Facteur d'échelle des étiquettes du canvas, plafonné. */
export function echelleCanvas(v: string | null | undefined): number {
  return Math.min(PLAFOND_CANVAS, echelleTexte(v));
}

/** Facteur courant du canvas, tenu à jour par confort.ts (1 par défaut). */
let canvasCourant = 1;
export function setEchelleCanvas(f: number): void { canvasCourant = f; }
export function echelleCanvasCourante(): number { return canvasCourant; }
