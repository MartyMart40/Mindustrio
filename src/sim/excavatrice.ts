/**
 * Excavatrice-pilleuse : fonctions pures partagées par la simulation, l'affichage et l'interface (voir BOSS.excavatrice dans content.ts). Le pas de l'excavatrice
 * elle-même (marche vers une racine, creusement, bourrage, départ) est dans combat.ts, comme celui des autres boss. Aucune part de hasard.
 *
 * Champs de Human utilisés : cd3 = phase (0 en route : flèche relevée ; 1 elle creuse : roue baissée, blindée ; 2 roue bourrée : arrêtée et exposée ; 3 départ),
 * cd2 = tics restants de la phase, cdp = tics avant le prochain godet, cdn = tics de combat restants avant le départ, drops = godets versés, bombs = racines déjà
 * creusées, goal = 0 sans cible (à choisir), 1 une racine visée en (bx, by), 2 aucune racine à prendre (elle va creuser à vide près du cerveau), ba = distance au
 * cerveau que la prochaine racine ne doit pas dépasser, st et sy et stuck = contournement d'un obstacle, hp0 et bq = blindage, cuve = contenu de la benne par
 * matière (ordre de BOSS.excavatrice.matieres).
 */
import { BOSS, NODES } from '../content/content';
import type { Cost, GameState, Human, ItemId, Pt } from './types';
import { TPS } from './types';
import { nodeAt } from './world';

/** Vrai tant qu'elle creuse (roue baissée, blindée : les racines autour ne livrent plus rien). */
export function excavatriceCreuse(h: Pick<Human, 'cd3'>): boolean {
  return h.cd3 === 1;
}

/** Vrai pendant le bourrage : la roue est bloquée, l'excavatrice arrêtée subit davantage de dégâts. */
export function excavatriceBourree(h: Pick<Human, 'cd3'>): boolean {
  return h.cd3 === 2;
}

/** Racine visée (centre de la tuile), ou null si elle n'en vise aucune. */
export function excavatriceVisee(h: Pick<Human, 'goal' | 'bx' | 'by' | 'cd3'>): Pt | null {
  return h.goal === 1 && h.cd3 !== 3 && h.bx !== undefined && h.by !== undefined ? { x: h.bx, y: h.by } : null;
}

/**
 * La racine que l'excavatrice va creuser : parmi les segments enracinés et reliés (hors lianes aériennes) situés entre `proche` et `dMax` tuiles du cerveau, la plus
 * proche de `depuis` (à égalité : la plus petite clé, pour rester déterministe), et jamais de l'autre côté du cerveau (le trajet droit resterait à `proche` tuiles de lui
 * au moins). `dMax` ne dépasse jamais `portee`. Renvoie le centre de la tuile et sa distance au cerveau, ou null s'il n'y en a pas. Pur.
 */
export function excavatriceCible(state: GameState, depuis: Pt, dMax: number = BOSS.excavatrice.portee): { x: number; y: number; d: number; key: number } | null {
  const E = BOSS.excavatrice;
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const max = Math.min(dMax, E.portee);
  const loin = Math.hypot(depuis.x - bx, depuis.y - by) >= E.proche; // (depuis le cerveau lui-même, pour l'interface : toutes les racines de la bande comptent)
  let best: { x: number; y: number; d: number; key: number } | null = null, bd = Infinity;
  for (const [k, s] of state.segments) {
    if (!s.rooted || !s.connected || s.aerien === true) continue;
    const x = s.x + 0.5, y = s.y + 0.5;
    const d = Math.hypot(x - bx, y - by);
    if (d < E.proche || d > max) continue;
    const dd = Math.hypot(x - depuis.x, y - depuis.y);
    // jamais une racine de l'autre côté du cerveau : le trajet en ligne droite ne doit pas passer à moins de `proche` tuiles de lui
    if (loin && dd > 1e-6) {
      const t = Math.max(0, Math.min(1, ((bx - depuis.x) * (x - depuis.x) + (by - depuis.y) * (y - depuis.y)) / (dd * dd)));
      if (Math.hypot(depuis.x + (x - depuis.x) * t - bx, depuis.y + (y - depuis.y) * t - by) < E.proche - 1e-6) continue;
    }
    if (dd < bd - 1e-9 || (Math.abs(dd - bd) <= 1e-9 && best !== null && k < best.key)) { bd = dd; best = { x, y, d, key: k }; }
  }
  return best;
}

/** Contenu de la benne, matière par matière (vide tant qu'elle n'a rien pris). */
export function excavatriceBenne(h: Pick<Human, 'cuve'>): Cost {
  const out: Cost = {};
  const c = h.cuve;
  if (c === undefined) return out;
  BOSS.excavatrice.matieres.forEach((m, i) => { if (c[i] > 0) out[m] = c[i]; });
  return out;
}

/** Total des unités dans la benne. */
export function excavatriceTotal(h: Pick<Human, 'cuve'>): number {
  const c = h.cuve;
  if (c === undefined) return 0;
  let n = 0;
  for (let i = 0; i < BOSS.excavatrice.matieres.length; i++) n += c[i] ?? 0;
  return n;
}

/** Remplissage de la benne, de 0 (vide) à 1 (pleine : elle ne prend plus rien). */
export function excavatriceRemplissage(h: Pick<Human, 'cuve'>): number {
  return Math.max(0, Math.min(1, excavatriceTotal(h) / BOSS.excavatrice.benneMax));
}

/**
 * Unités que le godet numéro `k` (0 pour le premier) prend à une racine posée sur un gisement dont une absorption dure `absorbTicks` tics : le rythme naturel de
 * la racine (godet / absorbTicks par godet), réparti en entiers sans reste perdu. Pur.
 */
export function excavatricePrise(k: number, absorbTicks: number): number {
  const r = BOSS.excavatrice.godet / Math.max(1, absorbTicks);
  return Math.floor((k + 1) * r) - Math.floor(k * r);
}

/** Matière que donne la tuile (x, y) si c'est un gisement que la benne sait contenir : son rang dans `matieres` et la durée d'une absorption, ou null. */
export function excavatriceMatiere(state: GameState, x: number, y: number): { i: number; item: ItemId; absorbTicks: number } | null {
  const n = nodeAt(state, x, y);
  if (n === null || n.amount <= 0) return null;
  const def = NODES[n.kind];
  if (def === undefined) return null;
  const i = BOSS.excavatrice.matieres.indexOf(def.item);
  return i < 0 ? null : { i, item: def.item, absorbTicks: def.absorbTicks };
}

/** Secondes restantes de la phase en cours (creusement ou bourrage) ; 0 en route. */
export function excavatriceSecondes(h: Pick<Human, 'cd3' | 'cd2'>): number {
  return h.cd3 === 1 || h.cd3 === 2 ? Math.max(0, Math.ceil((h.cd2 ?? 0) / TPS)) : 0;
}
