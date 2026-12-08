/**
 * Pompe-vampire : fonctions pures partagées par la simulation, l'affichage et l'interface (voir BOSS.pompe dans content.ts). Le pas de la pompe elle-même
 * (marche, plantation, aspiration, départ) est dans combat.ts, comme celui des autres boss. Aucune part de hasard.
 *
 * Champs de Human utilisés : cd3 = phase (0 en route, 1 plantée : elle aspire, 2 cuve pleine : vannes en fermeture, 3 départ), cd2 = tics restants de la phase
 * (aspiration ou fermeture), cdp = tics avant la prochaine aspiration, cdn = tics de combat restants avant le départ, hp0 et bq = blindage, et `cuve` :
 * [pris 0, pris 1, pris 2, réserve de départ 0, 1, 2] pour les matières de BOSS.pompe.matieres (le « pris » est le contenu de la cuve).
 */
import { BOSS } from '../content/content';
import type { Cost, Human, ItemId, Stock } from './types';

/** Vrai tant que la pompe aspire (plantée, vannes ouvertes). */
export function pompeAspire(h: Pick<Human, 'cd3'>): boolean {
  return h.cd3 === 1;
}

/** Plafond de vol d'une matière : la part `plafond` de la réserve de départ, jamais plus de `plafondAbs` unités. */
export function pompePlafondMatiere(depart: number): number {
  const P = BOSS.pompe;
  return Math.max(0, Math.min(depart * P.plafond, P.plafondAbs));
}

/** Contenu de la cuve, matière par matière (vide avant la plantation). */
export function pompeCuve(h: Pick<Human, 'cuve'>): Cost {
  const out: Cost = {};
  const c = h.cuve;
  if (c === undefined) return out;
  BOSS.pompe.matieres.forEach((m, i) => { if (c[i] > 0) out[m] = c[i]; });
  return out;
}

/** Total des matières déjà aspirées (unités). */
export function pompeVolTotal(h: Pick<Human, 'cuve'>): number {
  const c = h.cuve;
  if (c === undefined) return 0;
  let n = 0;
  for (let i = 0; i < BOSS.pompe.matieres.length; i++) n += c[i];
  return n;
}

/** Plafond de vol total de la plantation (somme des plafonds par matière), pour normaliser la jauge de la cuve. */
export function pompePlafondTotal(h: Pick<Human, 'cuve'>): number {
  const c = h.cuve;
  if (c === undefined) return 0;
  let n = 0;
  for (let i = 0; i < BOSS.pompe.matieres.length; i++) n += pompePlafondMatiere(c[BOSS.pompe.matieres.length + i]);
  return n;
}

/** Remplissage de la cuve, de 0 (vide) à 1 (pleine : tout ce qu'elle avait le droit de prendre). Une pompe plantée devant un stock vide est « pleine ». */
export function pompeRemplissage(h: Pick<Human, 'cuve'>): number {
  const tot = pompePlafondTotal(h);
  return tot <= 0 ? (h.cuve === undefined ? 0 : 1) : Math.max(0, Math.min(1, pompeVolTotal(h) / tot));
}

/** Pose la cuve vide à la plantation, en mesurant la réserve de départ de chaque matière. */
export function pompePlanter(h: Human, stock: Stock): void {
  const P = BOSS.pompe;
  h.cuve = [0, 0, 0, 0, 0, 0];
  P.matieres.forEach((m, i) => { h.cuve![P.matieres.length + i] = Math.max(0, stock[m]); });
}

/**
 * Une aspiration (une par seconde) : retire du stock `taux` de la réserve de départ de chaque matière, sans dépasser son plafond, sans jamais descendre la
 * biomasse sous `plancherBio`, et verse dans la cuve. Renvoie ce qui vient d'être pris (vide si rien). Modifie `stock` et `h.cuve`.
 */
export function pompeAspirer(h: Human, stock: Stock): Cost {
  const P = BOSS.pompe, n = P.matieres.length;
  const out: Cost = {};
  const c = h.cuve;
  if (c === undefined) return out;
  for (let i = 0; i < n; i++) {
    const m: ItemId = P.matieres[i];
    const reste = pompePlafondMatiere(c[n + i]) - c[i];
    const dispo = Math.max(0, stock[m] - (m === 'biomasse' ? P.plancherBio : 0));
    const v = Math.min(c[n + i] * P.taux, reste, dispo);
    if (v <= 1e-9) continue;
    stock[m] -= v; c[i] += v; out[m] = v;
  }
  return out;
}

/** Vrai quand la cuve a pris tout ce qu'elle pouvait (chaque matière à son plafond). */
export function pompePleine(h: Pick<Human, 'cuve'>): boolean {
  const c = h.cuve;
  if (c === undefined) return false;
  const n = BOSS.pompe.matieres.length;
  for (let i = 0; i < n; i++) if (pompePlafondMatiere(c[n + i]) - c[i] > 1e-6) return false;
  return true;
}
