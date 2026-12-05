/**
 * Emplacements marqués à l'écran quand le guide demande de poser un organe d'usine sur le tapis vivant
 * (glande, digesteur, aiguillon, couveuse) : le joueur au doigt voit où toucher. Logique pure, sans DOM.
 * Les emplacements viennent du planificateur de la simulation (planUsine, lecture seule).
 */
import { ORGANS } from '../content/content';
import { planUsine } from '../sim/auto';
import type { GameState, OrganId, Pt } from '../sim/types';

/** Nombre d'emplacements marqués au plus. */
export const MARQUES_MAX = 3;

/** Les organes dont le conseil dit « près du cerveau » : leur id est celui de l'objectif, ou « eco-<id> » pour le conseil d'économie. */
const ORGANES_MARQUES: OrganId[] = ['digesteur', 'glande', 'aiguillon', 'couveuse'];

/** L'organe que le guide demande de poser (objectif ou conseil courant), ou null s'il n'en demande aucun d'usine. */
export function organeAttendu(guideId: string | undefined): OrganId | null {
  if (!guideId) return null;
  const id = guideId.startsWith('eco-') ? guideId.slice(4) : guideId;
  return ORGANES_MARQUES.find((o) => o === id) ?? null;
}

/** L'organe à marquer : celui que le guide attend, s'il est justement dans la main du joueur. Null sinon (aucun bruit). */
export function organeAMarquer(guideId: string | undefined, tool: { kind: string; organ?: string }): OrganId | null {
  const attendu = organeAttendu(guideId);
  return attendu !== null && tool.kind === 'organe' && tool.organ === attendu ? attendu : null;
}

/**
 * Les meilleurs emplacements (2 ou 3) pour l'organe : ceux de planUsine, indépendamment du stock (le guide
 * dit déjà ce qui manque). Ne modifie pas l'état. Liste vide si le tapis n'offre rien.
 */
export function emplacements(state: GameState, organ: OrganId, n = MARQUES_MAX): Pt[] {
  if (!ORGANS[organ] || state.gameOver) return [];
  const riche: Record<string, number> = {};
  for (const k of Object.keys(state.stock)) riche[k] = 1e9;
  const vue = { ...state, stock: riche } as unknown as GameState;
  try { return planUsine(vue, organ, n).poses.map((p) => ({ x: p.x, y: p.y })); } catch { return []; }
}

/** Les emplacements à dessiner ce tour-ci : rien tant que le joueur n'a pas l'outil, ou qu'un autre geste est en attente. */
export function marquesDuGuide(state: GameState, guideId: string | undefined, tool: { kind: string; organ?: string }, occupe = false): { organ: OrganId; pts: Pt[] } | null {
  if (occupe || state.gameOver || state.waves.phase === 'assaut') return null;
  const organ = organeAMarquer(guideId, tool);
  if (!organ) return null;
  const pts = emplacements(state, organ);
  return pts.length ? { organ, pts } : null;
}

/** Le premier emplacement du guide (cible du bouton Voir), même sans l'outil en main. */
export function premierEmplacement(state: GameState, guideId: string | undefined): Pt | null {
  const organ = organeAttendu(guideId);
  return organ ? emplacements(state, organ)[0] ?? null : null;
}

/** Début de la phrase du conseil : « Touche un des cercles près du cerveau » s'il y en a, sinon l'ancien texte. */
export function texteCibles(state: GameState, organ: OrganId, touch: boolean): string {
  const verbe = touch ? 'Touche' : 'Clique';
  return emplacements(state, organ).length > 0 ? verbe + ' un des cercles près du cerveau' : verbe + ' le tapis vivant près du cerveau';
}
