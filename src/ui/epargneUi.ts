/**
 * Objectif d'épargne, côté interface : logique pure (texte de la pastille, estimation du temps restant au rythme actuel,
 * avertissement quand un geste entame l'épargne, conseil devant une fiche trop chère). Le DOM vit dans hud.ts.
 */
import { gesteVerbe } from './geste';
import { CREATURES, ORGANS } from '../content/content';
import { evolutionCost } from '../sim/evolution';
import { reserveEpargne, vueEpargne } from '../sim/epargne';
import type { VueEpargne } from '../sim/epargne';
import { planGrowth } from '../sim/tentacles';
import type { CibleEpargne, Command, CreatureId, GameState, ItemId, OrganId } from '../sim/types';
import { TPS } from '../sim/types';

/** Un organe ou une éclosion coûtant au moins cette biomasse mérite un objectif d'épargne (bouton « Épargner »). */
export const EPARGNE_SEUIL_BIOMASSE = 1500;
/** Fenêtre de mesure du rythme : secondes de jeu gardées, et durée minimale avant d'estimer. */
export const RYTHME_FENETRE = 90;
export const RYTHME_MIN = 10;

/** Un échantillon de stock : instant (secondes de jeu) et quantités. */
export interface Echantillon { t: number; stock: Partial<Record<ItemId, number>> }

/** Ajoute un échantillon (au plus un par seconde de jeu) et oublie les plus vieux. Renvoie la liste. */
export function noterStock(hist: Echantillon[], state: GameState, lignes: ItemId[]): Echantillon[] {
  const t = state.tick / TPS;
  const last = hist[hist.length - 1];
  if (last !== undefined && t < last.t) hist.length = 0; // partie rechargée ou retour en arrière : on repart de zéro
  else if (last !== undefined && t - last.t < 1) return hist;
  const stock: Partial<Record<ItemId, number>> = {};
  for (const k of lignes) stock[k] = state.stock[k];
  hist.push({ t, stock });
  while (hist.length > 1 && t - hist[0].t > RYTHME_FENETRE) hist.shift();
  return hist;
}

/** Rythme net d'une matière (unités par seconde de jeu) sur la fenêtre, ou null s'il manque de recul. */
export function rythme(hist: Echantillon[], item: ItemId): number | null {
  if (hist.length < 2) return null;
  const a = hist[0], b = hist[hist.length - 1];
  const dt = b.t - a.t;
  if (dt < RYTHME_MIN) return null;
  return ((b.stock[item] ?? 0) - (a.stock[item] ?? 0)) / dt;
}

/** Temps restant (secondes de jeu) : celui de la matière qui arrivera la dernière ; null si inconnu ou si une matière ne monte pas. */
export function tempsRestant(v: VueEpargne, hist: Echantillon[]): { secondes: number | null; limite: ItemId | null } {
  let worst = 0;
  let limite: ItemId | null = null;
  for (const l of v.lignes) {
    const reste = l.need - l.have;
    if (reste <= 0) continue;
    const r = rythme(hist, l.item);
    if (r === null) return { secondes: null, limite: null };
    if (r <= 1e-6) return { secondes: null, limite: l.item };
    const s = reste / r;
    if (s > worst) { worst = s; limite = l.item; }
  }
  return { secondes: worst, limite };
}

/** « 12 min », « 1 h 05 », « moins d'une minute » : une durée de jeu lisible. */
export function dureeCourte(sec: number): string {
  if (!(sec > 0)) return 'tout de suite';
  if (sec < 60) return 'moins d’une minute';
  const m = Math.round(sec / 60);
  if (m < 60) return m + ' min';
  if (m >= 100 * 60) return 'plus de 100 h';
  const h = Math.floor(m / 60), r = m % 60;
  return h + ' h ' + (r < 10 ? '0' : '') + r;
}

/** Pourcentage entier affiché (jamais 100 tant que tout n'est pas réuni). */
export function pourcent(v: VueEpargne): number {
  const p = Math.floor(v.part * 100 + 1e-9);
  return v.reunie ? 100 : Math.min(99, p);
}

/** Texte de la tête de la pastille : « Épargne : Serpent céleste 34 % ». */
export function texteEpargne(v: VueEpargne): string {
  if (v.reunie) return 'Épargne réunie : ' + v.nom;
  return 'Épargne : ' + v.nom + ' ' + pourcent(v) + ' %';
}

/** Ligne d'estimation sous les barres. */
export function texteEstimation(v: VueEpargne, hist: Echantillon[]): string {
  if (v.reunie) return v.kind === 'organe' ? 'Tout est réuni : pose-le quand tu veux.' : v.lance ? 'Couvaison lancée : l’épargne reste jusqu’à la naissance.' : 'Tout est réuni : lance la couvaison.';
  const t = tempsRestant(v, hist);
  if (t.secondes !== null) return 'Reste environ ' + dureeCourte(t.secondes) + ' au rythme actuel.';
  if (t.limite !== null) return 'Au rythme actuel, ça n’arrive pas : la matière « ' + t.limite.replace('_', ' ') + ' » ne monte pas.';
  return 'Estimation dans quelques secondes…';
}

/** Libellé du bouton d'action quand tout est réuni. */
export function libelleLancer(v: VueEpargne): string {
  return v.kind === 'organe' ? 'Poser' : v.lance ? 'Relancer' : 'Lancer';
}

/** La cible d'une carte d'organe ou d'une éclosion, ou null si elle ne vaut pas un objectif d'épargne. */
export function cibleOrgane(organ: OrganId): CibleEpargne | null {
  const d = ORGANS[organ];
  return (d.cost.biomasse ?? 0) >= EPARGNE_SEUIL_BIOMASSE ? { kind: 'organe', id: organ } : null;
}

/** La méga-bibitte d'une éclosion (fiche d'un Cocon royal, d'un Abysse, d'un Aérodrome), ou null. */
export function cibleCreature(id: CreatureId): CibleEpargne | null {
  return CREATURES[id].mega === true ? { kind: 'creature', id } : null;
}

/** Vrai si cet organe n'est pas payable maintenant (pour proposer « Épargner »). */
export function nonPayable(state: GameState, organ: OrganId): boolean {
  const c = ORGANS[organ].cost;
  for (const k of Object.keys(c) as ItemId[]) if (state.stock[k] < ((c[k] as number) ?? 0)) return true;
  return false;
}

/** Vrai si la cible donnée est celle de l'épargne en cours. */
export function estCible(state: GameState, c: CibleEpargne | null): boolean {
  return c !== null && state.epargne !== undefined && state.epargne.kind === c.kind && state.epargne.id === c.id;
}

/** Ce qu'une commande va dépenser, matière par matière (organe, pousse, évolution) ; null pour les autres commandes. */
function depense(state: GameState, cmd: Command): Partial<Record<ItemId, number>> | null {
  try {
    if (cmd.type === 'organe') return ORGANS[cmd.organ].cost;
    if (cmd.type === 'evoluer') return evolutionCost(state, cmd.id);
    if (cmd.type === 'pousser') { const p = planGrowth(state, cmd.from, cmd.to); return p.path.length > 0 ? { biomasse: p.cost } : null; }
  } catch { /* commande douteuse : le jeu la refusera lui-même */ }
  return null;
}

/**
 * Avertissement quand une commande de la main du joueur entame la part du stock réservée à l'épargne, ou null.
 * La cible elle-même (poser l'organe épargné) ne déclenche rien.
 */
export function avertissementEpargne(state: GameState, cmd: Command): string | null {
  const e = state.epargne;
  if (e === undefined) return null;
  if (cmd.type === 'organe' && e.kind === 'organe' && e.id === cmd.organ) return null;
  const c = depense(state, cmd);
  if (c === null) return null;
  const v = vueEpargne(state);
  const nom = v === null ? 'ta cible' : v.nom;
  for (const k of Object.keys(c) as ItemId[]) {
    const n = (c[k] as number) ?? 0;
    if (n > 0 && state.stock[k] - n < reserveEpargne(state, k)) return 'Ce geste entame ton épargne pour ' + nom + '.';
  }
  return null;
}

/** Conseil devant une fiche trop chère, une seule fois par cible : à quoi sert « Épargner ». */
export function conseilTropCher(nom: string): string {
  return nom + ' est trop cher pour l’instant. ' + gesteVerbe(true) + ' « Épargner » : la colonie garde alors de côté ce qu’il faut (nodules, glandes et méga-bibittes concurrentes attendent), pendant que défense et réparations continuent.';
}
