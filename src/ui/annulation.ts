/**
 * Le droit à l'erreur dans l'interface : textes et calculs purs (sans DOM) du bouton « Annuler la pousse »,
 * de la barre de retrait d'un organe frais ou d'une pousse jeune, de la fiche d'inspection et du message
 * de l'événement `annule`. La simulation décide de ce qui est annulable (apercuAnnulation) ; ici on dit.
 */
import { ANNULATION, ITEMS, ITEM_ORDER } from '../content/content';
import type { Cost } from '../sim/types';

/** Le bouton d'annulation se rafraîchit toutes les N images (le calcul de la simulation parcourt les segments). */
export const UNDO_REFRESH_FRAMES = 6;
/** Hauteur minimale du bouton « Annuler la pousse », en pixels (cible tactile). */
export const UNDO_BTN_PX = 44;
/** Part rendue par un retrait ordinaire (organe plus vieux que la fenêtre), en pourcentage. */
export const PART_RENDUE_PCT = Math.round(ANNULATION.removeShare * 100);

/** Secondes entières affichées pour un temps restant (jamais 0 tant que c'est annulable). */
export function secondesEntieres(secondes: number): number { return Math.max(1, Math.ceil(secondes - 1e-6)); }

/** Matières d'un remboursement : « 18 biomasse », « 10 fer et 5 chitine ». Quantités arrondies, matières absentes omises. */
export function renduParts(rendu: Cost): string[] {
  const parts: string[] = [];
  for (const id of ITEM_ORDER) {
    const n = Math.round(rendu[id] || 0);
    if (n > 0) parts.push(n + ' ' + ITEMS[id].name.toLowerCase());
  }
  return parts;
}

/** Montant court pour le bouton : « 18 » pour de la biomasse seule, sinon « 10 fer et 5 chitine ». */
export function renduCourt(rendu: Cost): string {
  const parts = renduParts(rendu);
  if (parts.length > 4) return parts[0] + ' et ' + (parts.length - 1) + ' autres matières';
  if (parts.length === 1 && parts[0].endsWith(' biomasse')) return parts[0].slice(0, -' biomasse'.length);
  return parts.join(' et ');
}

/** Le bouton de la ligne d'outil : « Annuler la pousse (rend 18) ». */
export function boutonAnnuler(rendu: Cost): string { return 'Annuler la pousse (rend ' + renduCourt(rendu) + ')'; }

/** Le compte à rebours du bouton : « 14 s ». */
export function compteARebours(secondes: number): string { return secondesEntieres(secondes) + ' s'; }

/** Retrait d'un organe frais : « Retirer : Nom, rend 100 % (reste 14 s) ». */
export function retraitFrais(nom: string, secondes: number): string {
  return 'Retirer : ' + nom + ', rend 100 % (reste ' + secondesEntieres(secondes) + ' s)';
}

/** Retrait d'un organe qui n'est plus frais : la part habituelle, « Retirer : Nom, rend 50 % ». */
export function retraitPart(nom: string): string { return 'Retirer : ' + nom + ', rend ' + PART_RENDUE_PCT + ' %'; }

/** Barre d'un tentacule jeune touché avec l'outil Retirer : proposer d'annuler la pousse. */
export function retraitPousse(rendu: Cost, secondes: number): string {
  return 'Annuler la pousse : rend ' + renduCourt(rendu) + ' (reste ' + secondesEntieres(secondes) + ' s)';
}

/** Ligne de la fiche d'inspection d'un organe frais. */
export function ligneFiche(secondes: number): string { return 'Annulable encore ' + secondesEntieres(secondes) + ' s'; }

/** Le message de l'événement `annule` (notification courte et journal). */
export function messageAnnule(ev: { kind: 'pousse' | 'organe' | 'segments'; rendu: Cost }): string {
  let parts = renduParts(ev.rendu).map((p) => '+' + p);
  // une merveille rend sept matières : la première, puis le compte des autres
  if (parts.length > 4) parts = [parts[0], '+' + (parts.length - 1) + ' autres matières'];
  const montant = parts.length ? ' : ' + parts.join(', ') : '';
  if (ev.kind === 'pousse') return 'Pousse annulée' + montant;
  if (ev.kind === 'organe') return 'Organe retiré' + montant;
  return 'Pousse récente retirée' + montant;
}

/** Fenêtre (secondes de jeu) pour annuler un retrait direct : l'organe est reposé au coût normal. */
export const RETRAIT_ANNULE_S = 5;

/** Bouton qui remet l'organe qu'on vient de retirer : « Annuler le retrait : Épine ». */
export function boutonAnnulerRetrait(nom: string): string { return 'Annuler le retrait : ' + nom; }

/** Vrai si le retrait part tout de suite au doigt, sans barre de confirmation (un seul organe, ni tentacule ni pousse). */
export function retraitDirect(r: { kind: string; segments: number; annul?: { genre: string } }): boolean {
  return r.kind === 'organe' && r.segments === 0 && !(r.annul && r.annul.genre === 'pousse');
}
