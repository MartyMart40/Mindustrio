/**
 * Nuée-mère côté interface : textes de l'annonce d'éclosion, du conseil et de la pastille de phase. Logique pure et textes, sans
 * DOM ; elle n'a aucune commande (c'est une méga qui agit seule), l'interface ne fait que la montrer.
 */
import { NUEEMERE } from '../content/content';
import { nueeMere, nueeOuverte } from '../sim/nueemere';
import type { GameState } from '../sim/types';
import { TPS } from '../sim/types';

/** Annonce affichée quand elle éclôt. */
export function annonceNueeMere(): string {
  return 'La Nuée-mère vient d’éclore : elle plane lentement et largue sans cesse des essaims de libellules irisées sur les humains. Son ventre ouvert est son point faible.';
}

/** Conseil donné quand elle éclôt. */
export function conseilNueeMere(): string {
  return 'La Nuée-mère ne frappe pas elle-même : tout vient des essaims qu’elle largue ' + Math.round(NUEEMERE.ecart / TPS * 10) / 10 + ' s d’intervalle, jusqu’à ' + NUEEMERE.cap + ' en vie. Pendant ' + Math.round(NUEEMERE.largage / TPS) + ' s à chaque largage son ventre luit d’orangé : elle encaisse alors bien plus de dégâts, et les humains en profitent pour la viser. Ventre fermé, sa carapace la protège. Garde tes défenses antiaériennes près d’elle.';
}

/** Pastille de l'écran : phase de la Nuée-mère tant qu'elle vit (null sinon). `pct` : part de la phase en cours déjà écoulée, 0 à 100. */
export function pastilleNueeMere(state: GameState): { label: string; etat: 'ferme' | 'ouvert'; pct: number; raison: string } | null {
  const c = nueeMere(state);
  if (c === undefined || c.nm === undefined || state.gameOver) return null;
  const ouv = nueeOuverte(c);
  const total = ouv ? NUEEMERE.largage : NUEEMERE.calme;
  const reste = Math.max(0, Math.ceil(c.nm.ph / TPS));
  return ouv
    ? { label: 'Ventre ouvert ' + reste + ' s', etat: 'ouvert', pct: Math.round(100 * (1 - c.nm.ph / total)), raison: 'La Nuée-mère largue ses essaims : elle encaisse ' + Math.round((NUEEMERE.fragile - 1) * 100) + ' % de dégâts en plus.' }
    : { label: 'Carapace ' + reste + ' s', etat: 'ferme', pct: Math.round(100 * (1 - c.nm.ph / total)), raison: 'Ventre fermé : la carapace du dos absorbe ' + Math.round((1 - NUEEMERE.carapace) * 100) + ' % des dégâts. Le prochain largage dans ' + reste + ' s.' };
}
