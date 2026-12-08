/**
 * BROUILLEUR (humain) : technicien à antenne qui brouille les phéromones. Sans arme, fragile, il reste en retrait derrière les
 * autres humains et diffuse un brouillage de BROUILLEUR.rayon tuiles :
 *
 * - les créatures du joueur dans ce rayon ignorent le drapeau de ralliement (général ou de couveuse) et la posture de leur couveuse :
 *   elles reviennent à la Chasse simple (l'humain le plus proche) ; le guidage des couveuses vers leur drapeau est donc coupé dans la zone ;
 * - dès qu'il meurt (ou se replie), tout redevient normal au tic suivant : rien n'est mémorisé sur les créatures.
 * Aucun hasard : tout vient de l'état (positions des humains), la sauvegarde est un simple JSON.
 */
import { BOSS, BROUILLEUR, HUMANS } from '../content/content';
import { regieDeployee } from './regie';
import type { GameState, Human } from './types';

/**
 * Les sources de brouillage vivantes parmi `humains` : les brouilleurs, et les Régies-antennes dont l'antenne est déployée (liste vide la plupart du temps : le tic de
 * combat n'y perd rien). Une Régie dont l'antenne est repliée pour recharger, ou détruite, ne brouille plus.
 */
export function zonesBrouillage(humains: Iterable<Human>): Human[] {
  const out: Human[] = [];
  for (const h of humains) if (h.hp > 0 && (h.type === 'brouilleur' || (h.type === 'regie' && regieDeployee(h)))) out.push(h);
  return out;
}

/** Rayon (tuiles) de la zone d'une source de brouillage : celui du Brouilleur, ou le grand cercle de la Régie-antenne. */
export function rayonBrouillage(h: Pick<Human, 'type'>): number {
  return h.type === 'regie' ? BOSS.regie.rayon : BROUILLEUR.rayon;
}

/** Vrai si (x, y) est dans la zone d'une des sources `zones` (brouilleurs, Régies-antennes déployées). */
export function estBrouille(zones: readonly Human[], x: number, y: number): boolean {
  for (let i = 0; i < zones.length; i++) {
    const r = rayonBrouillage(zones[i]);
    const dx = zones[i].x - x, dy = zones[i].y - y;
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

/** Vrai si une créature en (x, y) est brouillée par un brouilleur vivant de l'état. Lit seulement l'état (rendu, aide). */
export function brouilleeEn(state: GameState, x: number, y: number): boolean {
  return estBrouille(zonesBrouillage(state.humans.values()), x, y);
}

/** Nombre de drapeaux posés : le général et un par couveuse (ou matrice) qui a le sien. */
export function nombreDrapeaux(state: GameState): number {
  let n = state.ralliement !== undefined ? 1 : 0;
  for (const o of state.organs.values()) if (o.drapeau !== undefined) n++;
  return n;
}

/** Poids de tirage du brouilleur : nul avant la planète BROUILLEUR.planete, puis plus fort avec le nombre de drapeaux. */
export function poidsBrouilleur(state: GameState): number {
  if (state.planet < BROUILLEUR.planete) return 0;
  return BROUILLEUR.poids + Math.min(BROUILLEUR.plafond - BROUILLEUR.poids, nombreDrapeaux(state) * BROUILLEUR.parDrapeau);
}

/**
 * Distance au cerveau (bx, by) de l'humain à pied le plus avancé (hors brouilleurs, volants, convois, escouades en vol, parachutistes),
 * ou Infinity s'il n'y en a aucun. Un seul parcours par tic, fait à la demande.
 */
export function frontHumains(state: GameState, bx: number, by: number): number {
  let best = Infinity;
  for (const o of state.humans.values()) {
    if (o.hp <= 0 || o.type === 'brouilleur' || HUMANS[o.type].flying || o.conv !== undefined || o.frag !== undefined || o.par !== undefined) continue;
    const d = Math.hypot(o.x - bx, o.y - by);
    if (d < best) best = d;
  }
  return best;
}

/** Vrai si le brouilleur `h` doit attendre : il est déjà à moins de BROUILLEUR.retrait tuiles (ou devant) de l'humain le plus avancé. */
export function doitAttendre(h: Human, front: number, bx: number, by: number): boolean {
  return front !== Infinity && Math.hypot(h.x - bx, h.y - by) <= front + BROUILLEUR.retrait;
}

/** Sauvegarde : un brouilleur abîmé (position ou vie illisible) est écarté ; rien d'autre n'est mémorisé, la zone se déduit de sa position. */
export function assainirBrouilleurs(state: GameState): void {
  for (const h of [...state.humans.values()]) {
    if (h.type === 'brouilleur' && !(Number.isFinite(h.x) && Number.isFinite(h.y) && Number.isFinite(h.hp) && Number.isFinite(h.maxHp))) state.humans.delete(h.id);
  }
}
