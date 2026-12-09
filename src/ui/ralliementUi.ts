/**
 * Drapeau de ralliement côté interface : où toucher pour le retirer, la commande d'un toucher sur la carte, les textes
 * (infobulle, message, conseil). Logique pure et textes, sans DOM ; l'outil lui-même vit dans app.ts et hud.ts.
 */
import { gesteVerbe, regesteVerbe } from './geste';
import { RALLIEMENT } from '../content/content';
import type { Command, GameState, Pt } from '../sim/types';

/** Libellé du bouton qui retire le drapeau. */
export const LIBELLE_LEVER = 'Lever le drapeau';

/**
 * Vrai si le point (wx, wy) du monde touche le drapeau posé : sa tuile, ses voisines et la hampe au-dessus
 * (la silhouette dépasse d'une tuile et demie au-dessus du sol, et le doigt est large).
 */
export function surDrapeau(state: GameState, wx: number, wy: number): boolean {
  const r = state.ralliement;
  if (r === undefined) return false;
  return Math.abs(wx - (r.x + 0.5)) <= 1.1 && wy >= r.y - 1.4 && wy <= r.y + 1.6;
}

/** Commande d'un toucher sur la carte en main de l'outil : retoucher le drapeau le lève, sinon on le pose (ou le déplace) sur la tuile. */
export function commandeToucher(state: GameState, tuile: Pt, wx: number, wy: number): Command {
  return surDrapeau(state, wx, wy) ? { type: 'ralliement', pt: null } : { type: 'ralliement', pt: { x: tuile.x, y: tuile.y } };
}

/** Ligne de l'infobulle de l'outil sous le curseur. */
export function ligneRalliement(state: GameState, wx: number, wy: number): string {
  return surDrapeau(state, wx, wy) ? 'Lever le drapeau' : state.ralliement !== undefined ? 'Déplacer le drapeau ici' : 'Planter le drapeau ici';
}

/** Message après une pose (ou un déplacement) réussie. */
export function messagePose(deplace: boolean): string {
  return (deplace ? 'Drapeau déplacé' : 'Drapeau planté') + ' : tes créatures en Chasse et en Assaut s’y rassemblent et attaquent tout ce qui est à moins de ' + RALLIEMENT.radius + ' tuiles.';
}

/** Message après avoir levé le drapeau. */
export const MESSAGE_LEVE = 'Drapeau levé : tes créatures reprennent leur comportement habituel.';

/** Conseil donné la première fois qu'on prend l'outil. */
export function conseilRalliement(): string {
  return 'Ralliement : ' + gesteVerbe() + ' la carte pour planter un drapeau. Tes créatures en Chasse et en Assaut, sans ennemi sous la dent, s’y rendent et frappent humains, avant-postes, bastions et forteresses à moins de ' + RALLIEMENT.radius + ' tuiles. Garde et Patrouille des lignes l’ignorent. ' + regesteVerbe(true) + ' le drapeau pour le lever.';
}
