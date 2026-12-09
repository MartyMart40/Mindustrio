/**
 * La ligne d’assaut : pendant un assaut la pastille Objectifs se range pour qu’on voie l’action, mais le joueur
 * garde une consigne d’une ligne, courte et sans bouton. Logique pure, sans DOM : le HUD l’affiche.
 * Ordre : la consigne du boss en plein combat, puis une coupure à rebrancher, puis l’objectif en cours.
 */
import { coupures, vautLaPeine } from '../sim/auto';
import type { GameState } from '../sim/types';
import { COURT_BOSS } from './bossGuide';
import { DEFENSE, type DefenseAdvice } from './defense';
import type { Objective } from './objectives';

export interface LigneAssaut {
  /** la consigne : une phrase courte, jamais de verbe de pointage (la ligne n’a pas de geste à faire) */
  texte: string;
  /** boss : le combat se joue maintenant (ligne mise en valeur) ; coupure : une branche à rebrancher ; objectif : le guide, discret */
  genre: 'boss' | 'coupure' | 'objectif';
}

/** Les consignes du boss qui ont une forme courte écrite à la main ; les autres gardent le texte du conseil. */
const COURT: Record<string, string> = {
  'boss-rouleau-blinde': 'Blindé : tiens les parois, attends la soupape',
  'boss-rouleau-soupape': 'Soupape ouverte : frappe maintenant',
  // les autres boss : une forme courte par phase (bossGuide.ts, 45 caractères au plus)
  ...COURT_BOSS,
};

/** L’objectif « pose une épine » pendant l’assaut : l’avertissement « attaquent bientôt » de la liste n’a plus de sens une fois l’assaut commencé (même phrase que la pastille). */
export const EPINE_EN_ASSAUT = 'L’assaut est en cours : pose une épine sur le tapis vivant';

/** Organes inactifs et segments coupés du réseau, comme les compte le conseil de défense (rien sous le seuil). */
function coupe(state: GameState): number | null {
  let cut = 0;
  for (const g of state.segments.values()) if (!g.connected) cut++;
  if (cut === 0) return null;
  const branches = coupures(state);
  let organes = 0;
  for (const c of branches) organes += c.organes;
  if (!((cut >= DEFENSE.cutMin || organes > 0) && branches.some((c) => vautLaPeine(c, DEFENSE.cutMin)))) return null;
  return organes;
}

/**
 * La consigne la plus utile en plein assaut, ou null hors assaut (ou sans rien à dire).
 * `conseil` : le conseil de défense affiché (en assaut, seulement celui du boss compte) ; `objectif` : l’objectif courant de la liste du guide
 * (null quand un conseil d’économie le remplace : une phrase de revenu n’aide pas en plein combat).
 */
export function ligneAssaut(state: GameState, conseil: DefenseAdvice | null, objectif: Objective | null): LigneAssaut | null {
  if (state.waves.phase !== 'assaut' || state.gameOver) return null;
  if (conseil && conseil.id.startsWith('boss-')) return { texte: COURT[conseil.id] || conseil.text, genre: 'boss' };
  const organes = coupe(state);
  if (organes !== null) return { texte: 'Branche coupée : rebranche-la' + (organes ? ' (' + organes + (organes > 1 ? ' organes inactifs' : ' organe inactif') + ')' : ''), genre: 'coupure' };
  if (objectif) return { texte: objectif.id === 'epine' ? EPINE_EN_ASSAUT : objectif.text, genre: 'objectif' };
  return null;
}
