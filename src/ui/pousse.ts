/**
 * Le tentacule prévisible au doigt : le premier toucher PROPOSE (tracé, départ, coût), rien n'est dépensé,
 * puis le joueur confirme. Logique pure et textes, sans DOM ; l'état de la proposition vit dans app.ts.
 */
import { gesteVerbe } from './geste';
import type { GrowthPlan, Pt } from '../sim/types';
import { tkeyX, tkeyY } from '../sim/types';

/** Toucher à moins de cette distance (en tuiles) du bout proposé confirme la pousse. */
export const CONFIRM_SNAP_TILES = 1.2;
/** Tolérance (en tuiles) du choix de départ avec le bouton « Changer ». */
export const ORIGIN_PICK_TILES = 2.5;
/** Épaisseur du tracé proposé, en tuiles. */
export const PLAN_W = 0.3;
/** Épaisseur minimale du tracé proposé à l'écran, en pixels. */
export const PLAN_MIN_PX = 3;
/** Taille du texte de l'étiquette posée près du bout du tracé, en pixels. */
export const LABEL_PX = 13;
/** Hauteur au-dessus du doigt de l'étiquette pendant un tracé maintenu, en pixels. */
export const LABEL_FINGER_PX = 56;

/** Une pousse proposée : départ, cible, tracé calculé par la simulation, et vrai si le départ est choisi par le jeu. */
export interface Proposition { from: Pt; to: Pt; plan: GrowthPlan; auto: boolean }

/** Ce que contient la barre : texte, faisabilité, libellé du bouton de confirmation. */
export interface BarreProposition { text: string; ok: boolean; action: string }

export type GenrePlan = 'pousse' | 'jonction' | 'rebranche';

type JoinPlan = GrowthPlan & { join?: number; joinKind?: string };

export function planGenre(plan: GrowthPlan): GenrePlan {
  const jp = plan as JoinPlan;
  if (jp.join === undefined) return 'pousse';
  return jp.joinKind === 'reconnecte' ? 'rebranche' : 'jonction';
}

/** « 1 tuile », « 12 tuiles ». */
export function tuiles(n: number): string { return n + (n > 1 ? ' tuiles' : ' tuile'); }

/** Coût arrondi au-dessus, en entier. */
export function coutEntier(plan: GrowthPlan): number { return Math.max(0, Math.ceil(plan.cost - 1e-6)); }

/** Biomasse manquante pour ce tracé (0 si le stock suffit). */
export function manque(plan: GrowthPlan, biomasse: number): number { return Math.max(0, Math.ceil(plan.cost - biomasse - 1e-6)); }

/** Le texte de la barre de proposition. */
export function proposalText(plan: GrowthPlan, biomasse: number): BarreProposition {
  const genre = planGenre(plan);
  const action = genre === 'pousse' ? 'Pousser' : genre === 'jonction' ? 'Joindre' : 'Rebrancher';
  if (!plan.ok) {
    let text = plan.reason || 'Tracé impossible.';
    if (text === 'Pas assez de biomasse.') text = 'Pas assez de biomasse : il manque ' + manque(plan, biomasse) + '.';
    return { text, ok: false, action };
  }
  const cout = coutEntier(plan);
  if (genre === 'pousse') return { text: tuiles(plan.path.length) + ' : ' + cout + ' de biomasse', ok: true, action };
  if (genre === 'rebranche') return { text: 'Rebrancher la branche grise : ' + (plan.path.length ? cout + ' de biomasse' : 'gratuit'), ok: true, action };
  return { text: plan.path.length ? 'Joindre : chemin plus court, ' + cout + ' de biomasse' : 'Joindre : gratuit, ils se touchent', ok: true, action };
}

/** Étiquette courte posée sur la carte : « 12 tuiles, 24 » ou « impossible ». */
export function planLabelText(plan: GrowthPlan): string {
  if (!plan.ok) return 'impossible';
  const genre = planGenre(plan);
  const cout = coutEntier(plan);
  if (genre === 'pousse') return tuiles(plan.path.length) + ', ' + cout;
  const nom = genre === 'rebranche' ? 'Rebrancher' : 'Joindre';
  return nom + (plan.path.length ? ', ' + cout : ', gratuit');
}

/** Le bout du tracé : la tuile visée pour une jonction, sinon la dernière tuile poussée, sinon la cible. */
export function planEnd(plan: GrowthPlan, to: Pt): Pt {
  const jp = plan as JoinPlan;
  if (jp.join !== undefined) return { x: tkeyX(jp.join), y: tkeyY(jp.join) };
  const e = plan.path[plan.path.length - 1];
  return e ? { x: e.x, y: e.y } : { x: Math.floor(to.x), y: Math.floor(to.y) };
}

/** Distance de Manhattan entre le bout d'un tracé et la cible visée. */
export function ecartAuBut(plan: GrowthPlan, to: Pt): number {
  const e = planEnd(plan, to);
  return Math.abs(e.x - Math.floor(to.x)) + Math.abs(e.y - Math.floor(to.y));
}

/**
 * Faut-il préférer une nouvelle branche partant du cerveau au meilleur tracé trouvé ? Oui si elle ne coûte
 * que `bonus` tuiles de plus ET n'arrive pas moins près de la cible : une cible lointaine dépasse la longueur
 * maximale d'une pousse, et la branche du cerveau pouvait alors s'arrêter à l'opposé, loin de ce qu'on visait.
 */
export function prefereCerveau(cerveau: GrowthPlan, meilleur: GrowthPlan | null, to: Pt, bonus: number): boolean {
  if (!cerveau.ok) return false;
  if (!meilleur) return true;
  if (ecartAuBut(cerveau, to) > ecartAuBut(meilleur, to)) return false;
  return cerveau.path.length <= meilleur.path.length + bonus;
}

/** Vrai si un toucher au point monde (wx, wy) est assez près du bout proposé pour confirmer. */
export function isConfirmTap(p: Proposition, wx: number, wy: number): boolean {
  const e = planEnd(p.plan, p.to);
  return Math.hypot(e.x + 0.5 - wx, e.y + 0.5 - wy) <= CONFIRM_SNAP_TILES;
}

/** Le point de départ le plus proche du point monde (wx, wy), à moins de `tol` tuiles, ou null. */
export function pickOrigin(cands: Pt[], wx: number, wy: number, tol = ORIGIN_PICK_TILES): Pt | null {
  let best: Pt | null = null, bd = tol;
  for (const c of cands) {
    const d = Math.hypot(c.x + 0.5 - wx, c.y + 0.5 - wy);
    if (d <= bd) { bd = d; best = c; }
  }
  return best;
}

/** Le texte de la ligne du bandeau quand on choisit le départ. */
export const pickText = (coarse?: boolean): string => gesteVerbe(true, coarse) + ' le tentacule ou le cerveau d’où partir';
export const PICK_FAIL = 'Aucun tentacule relié ici.';
