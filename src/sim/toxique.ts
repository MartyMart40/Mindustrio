/**
 * MARAIS TOXIQUE (planètes 13, 26...) : ce que les bulles de gaz et le brouillard font à la partie.
 *
 * Le terrain (vase, nappes de brouillard, position des bulles) vient de la génération (world.ts) ; ici vivent les effets,
 * tous déterministes et SANS ÉTAT (aucun hasard, rien à sauvegarder : tout se lit sur le tic) :
 *  - une bulle de gaz gonfle TOXIQUE.gaz.gonfle tics, éclate, puis son nuage toxique dure TOXIQUE.gaz.nuage tics (plus long
 *    pendant la météo Miasmes) ; la phase est lue sur le tic et la période propre à chaque bulle, le rendu lit la même ;
 *  - tant que le nuage dure, les humains à pied dans son rayon perdent TOXIQUE.gaz.humain pv toutes les `ecart` tics ; la
 *    colonie (organes, tentacules, créatures) y résiste ;
 *  - la vase (vitesse des humains et des créatures) et le brouillard (portée de tir des humains) sont lus par combat.ts.
 * Rien n'est calculé hors marais toxique : tickToxique sort tout de suite sur les autres biomes.
 */
import { HUMANS, TOXIQUE } from '../content/content';
import { biomeRules } from './scale';
import type { GameState } from './types';
import { brumeAt, bullesDuMorceau } from './world';
import type { BulleGaz } from './world';

// ------------------------------------------------------------ bulles : phase lue sur le tic
export type PhaseBulle = 'repos' | 'gonfle' | 'nuage';
export interface EtatBulle { phase: PhaseBulle; /** avancement dans la phase, 0 à 1 */ p: number }
const ETAT: EtatBulle = { phase: 'repos', p: 0 };

/** Durée (tics) du nuage : plus longue pendant la météo Miasmes. */
export function dureeNuage(state: GameState): number {
  const w = state.weather;
  return w !== undefined && w.kind === 'miasmes' && state.tick < w.until ? TOXIQUE.gaz.nuageMiasmes : TOXIQUE.gaz.nuage;
}

/** État d'une bulle au tic donné, pour un nuage de `nuage` tics. Objet partagé (aucune allocation) : le lire tout de suite. */
export function etatBulle(b: BulleGaz, tick: number, nuage: number): EtatBulle {
  const t = (tick + b.decalage) % b.periode;
  const G = TOXIQUE.gaz.gonfle;
  if (t < nuage) { ETAT.phase = 'nuage'; ETAT.p = t / nuage; }
  else if (t >= b.periode - G) { ETAT.phase = 'gonfle'; ETAT.p = (t - (b.periode - G)) / G; }
  else { ETAT.phase = 'repos'; ETAT.p = 0; }
  return ETAT;
}

// ------------------------------------------------------------ bulles chargées
let chargees: { chunks: GameState['chunks']; taille: number; planete: number; seed: number; liste: BulleGaz[] } | null = null;
/** Bulles de gaz des morceaux chargés. */
export function bullesChargees(state: GameState): readonly BulleGaz[] {
  const c = chargees;
  if (c !== null && c.chunks === state.chunks && c.taille === state.chunks.size && c.planete === state.planet && c.seed === state.seed) return c.liste;
  const liste: BulleGaz[] = [];
  for (const k of state.chunks.keys()) {
    const v = k.indexOf(',');
    for (const b of bullesDuMorceau(state.seed, state.planet, Number(k.slice(0, v)), Number(k.slice(v + 1)))) liste.push(b);
  }
  chargees = { chunks: state.chunks, taille: state.chunks.size, planete: state.planet, seed: state.seed, liste };
  return liste;
}

/** Portée de tir d'un humain à pied en (x, y) : multiplicateur dû au brouillard bas (1 hors marais toxique ou en plein air clair). */
export function porteeBrouillard(state: GameState, x: number, y: number): number {
  return 1 - TOXIQUE.brume.reduc * brumeAt(state.seed, state.planet, Math.floor(x), Math.floor(y));
}

/** Vrai si (x, y) est dans un nuage toxique en cours. */
export function dansNuage(state: GameState, x: number, y: number): boolean {
  const bulles = bullesChargees(state);
  const nuage = dureeNuage(state), R2 = TOXIQUE.gaz.rayon * TOXIQUE.gaz.rayon;
  for (let i = 0; i < bulles.length; i++) {
    const b = bulles[i];
    const dx = x - b.x - 0.5, dy = y - b.y - 0.5;
    if (dx * dx + dy * dy <= R2 && etatBulle(b, state.tick, nuage).phase === 'nuage') return true;
  }
  return false;
}

// ------------------------------------------------------------ boucle
/** Appelé à chaque tic, après la météo. Sort tout de suite hors d'un biome à vase. */
export function tickToxique(state: GameState): void {
  if (biomeRules(state).vase !== true) return;
  const tick = state.tick;
  const G = TOXIQUE.gaz;
  const bulles = bullesChargees(state);
  const nuage = dureeNuage(state);
  const R2 = G.rayon * G.rayon;
  const frappe = tick % G.ecart === 0;
  for (let i = 0; i < bulles.length; i++) {
    const b = bulles[i];
    const e = etatBulle(b, tick, nuage);
    if (e.phase !== 'nuage') continue;
    if ((tick + b.decalage) % b.periode === 0) state.events.push({ type: 'bulleGaz', x: b.x + 0.5, y: b.y + 0.5 });
    if (!frappe) continue;
    const px = b.x + 0.5, py = b.y + 0.5;
    for (const h of state.humans.values()) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      const dx = h.x - px, dy = h.y - py;
      if (dx * dx + dy * dy > R2) continue;
      const avant = h.hp;
      h.hp -= G.humain;
      if (avant > 0 && h.hp <= 0) state.gazTues = (state.gazTues ?? 0) + 1; // haut fait : tué par le gaz
    }
  }
}
