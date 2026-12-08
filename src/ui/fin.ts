/** Écran de fin de partie : causes de la défaite et graine saisie à l'accueil (fonctions pures). */
import { DOCTRINES, HUMANS } from '../content/content';
import type { GameState } from '../sim/types';
import { pluriel } from './dom';

/** Rayon (en tuiles) autour du cerveau dans lequel un humain compte comme « sur place ». */
export const RAYON_CAUSE = 16;

/**
 * Ce qui a tué le cerveau, en phrases courtes : la famine si le stock était à sec,
 * les humains présents près du cerveau, puis l'assaut en cours (numéro et doctrine).
 */
export function causesDefaite(state: GameState): string[] {
  const out: string[] = [];
  const b = state.brain;
  if (b.famine) out.push('Famine : le stock de biomasse était à sec et le cerveau se digérait lui-même.');
  const near = new Map<string, number>();
  for (const hu of state.humans.values()) {
    if (hu.hp <= 0) continue;
    if (Math.abs(hu.x - b.x) > RAYON_CAUSE || Math.abs(hu.y - b.y) > RAYON_CAUSE) continue;
    near.set(hu.type, (near.get(hu.type) || 0) + 1);
  }
  const list = [...near.entries()].sort((a, c) => c[1] - a[1]).slice(0, 3)
    .map(([id, n]) => n + ' ' + pluriel((HUMANS[id as keyof typeof HUMANS] ? HUMANS[id as keyof typeof HUMANS].name : id).toLowerCase(), n));
  if (list.length) out.push('Sur place à la chute : ' + list.join(', ') + '.');
  else if (!b.famine) out.push('Aucun humain en vue : le cerveau a cédé sous les coups des derniers tirs.');
  const w = state.waves;
  const n = w.number - 1;
  if (w.phase === 'assaut' && n >= 0) {
    const d = w.doctrine && DOCTRINES[w.doctrine] ? DOCTRINES[w.doctrine].name : '';
    out.push('Dernière vague : assaut n° ' + Math.max(1, n) + (d && w.doctrine !== 'standard' ? ' (' + d.toLowerCase() + ')' : '') + '.');
  } else if (n <= 0) out.push('Aucun assaut n’avait encore eu lieu : le premier n’avait pas commencé.');
  else out.push('Dernière vague repoussée : assaut n° ' + n + '. Le suivant n’avait pas commencé.');
  return out;
}

/** Un conseil pour la partie suivante, selon la cause : la famine, ou sinon la défense (bouton « Défense » de la barre d’outils). */
export function conseilDefaite(state: GameState): string {
  if (state.brain.famine) return 'Garde de la biomasse en réserve : pose des nodules sur les tentacules au milieu des arbres pour que le stock ne tombe pas à sec.';
  return 'Avant l’assaut, ouvre « Défense » dans la barre d’outils : le guide dit quoi bâtir autour du cerveau.';
}

/** Graine saisie : vide = aléatoire (null) ; un entier positif ; sinon invalide (undefined). Un texte quelconque donne une graine stable. */
export function lireGraine(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (/^\d{1,9}$/.test(t)) { const n = parseInt(t, 10); return n > 0 ? n : undefined; }
  if (t.length > 24) return undefined;
  let hh = 2166136261;
  for (let i = 0; i < t.length; i++) { hh ^= t.charCodeAt(i); hh = Math.imul(hh, 16777619); }
  return ((hh >>> 0) % 0x7ffffffe) + 1;
}
