/**
 * Textes et décisions d'interface de la Pluie de météores (fonctions pures : annonce, journal, conseil, bilan).
 * app.ts les branche sur les événements de la simulation.
 */
import { ITEMS, METEORES, NODES } from '../content/content';
import type { FragmentCeleste, GameState, NodeKind, SimEvent } from '../sim/types';
import { TPS } from '../sim/types';

/** Groupe des messages de la pluie (niveau « combat », voir messages.ts). */
export const GROUPE_METEORES = 'meteores';

/** Conseil donné la première fois. */
export const CONSEIL_METEORES = 'Relie un fragment céleste avant les humains : un tentacule posé dessus absorbe ichor, neurogel ou or. Ils disparaissent au bout de 3 minutes.';

/** Notification d'annonce : courte. */
export function meteoresAnnonceTexte(): string {
  return 'Une pluie de météores approche';
}

/** Phrase longue gardée au journal. */
export function meteoresAnnonceJournal(n: number): string {
  return 'Une pluie de météores approche : dans ' + Math.round(METEORES.announce / TPS) + ' s, ' + n + ' météores tomberont pendant '
    + Math.round(METEORES.duree / TPS) + ' s. Une ombre grossit 2 s avant chaque impact : garde tes organes loin du cercle. '
    + 'Chaque impact laisse un fragment céleste (ichor, neurogel ou or) pendant ' + Math.round(METEORES.vie / TPS / 60) + ' minutes : relie-le avant que les humains ne le ramassent.';
}

/** Nom de la matière d'un fragment (« ichor », « neurogel », « or »). */
export function matiereTexte(kind: NodeKind): string {
  const def = NODES[kind];
  return def === undefined ? 'matière rare' : ITEMS[def.item].name.toLowerCase();
}

/** Un fragment à conseiller de relier : libre (aucun tentacule ne l'a encore relié) et qui reste encore un peu, ou null. */
export function fragmentAConseiller(state: GameState): FragmentCeleste | null {
  const m = state.meteores;
  if (m === undefined) return null;
  for (const f of m.frags) if (f.rel !== true && f.expire - state.tick > 15 * TPS) return f;
  return null;
}

export function fragmentRelieTexte(kind: NodeKind, total: number): string {
  return 'Fragment céleste relié : ' + matiereTexte(kind) + ' (' + total + (total > 1 ? ' fragments reliés' : ' fragment relié') + ').';
}

export const FRAGMENT_PRIS_TEXTE = 'Les humains ont pris un fragment céleste.';

export function impactTexte(ev: Extract<SimEvent, { type: 'meteoreImpact' }>): string | null {
  const parts: string[] = [];
  if (ev.organes > 0) parts.push(ev.organes + (ev.organes > 1 ? ' organes touchés' : ' organe touché'));
  if (ev.segments > 0) parts.push(ev.segments + (ev.segments > 1 ? ' tentacules touchés' : ' tentacule touché'));
  if (ev.humains > 0) parts.push(ev.humains + (ev.humains > 1 ? ' humains touchés' : ' humain touché'));
  if (ev.postes > 0) parts.push(ev.postes > 1 ? 'des postes humains touchés' : 'un poste humain touché');
  return parts.length === 0 ? null : 'Impact de météore : ' + parts.join(', ') + '.';
}

/** Bilan de fin de pluie : phrase courte. */
export function meteoresFinTexte(ev: Extract<SimEvent, { type: 'meteoresFin' }>): string {
  if (ev.restants === 0) return 'La pluie de météores est finie.';
  return 'La pluie de météores est finie : ' + ev.restants + (ev.restants > 1 ? ' fragments célestes restent' : ' fragment céleste reste') + ' au sol.';
}
