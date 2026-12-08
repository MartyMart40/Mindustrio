/**
 * ÉCLIPSE : événement céleste rare (voir ECLIPSE dans content.ts). Au plus une par planète, à partir de la planète 3 : son moment est tiré
 * du hachage de la graine et du numéro de la planète (jamais du hasard libre, aucun tirage de state.rng), en fin de journée d'un des
 * premiers cycles de 8 minutes. Elle est annoncée une trentaine de secondes à l'avance, puis dure une minute : la lumière tombe comme
 * la nuit (estNuit, dans noctule.ts, devient vrai : les noctules se réveillent et chassent, les humains allument leurs lumières, les
 * lance-filets tirent leurs fusées éclairantes), puis tout revient au jour.
 *
 * Tout l'état tient dans state.eclipse ({ debut, fin, phase }) ; avant la planète 3 il est absent et rien d'ici ne change l'état, si bien
 * que les planètes 1 et 2 se jouent à l'identique. Le Bac à sable peut la déclencher à tout moment, sur n'importe quelle planète.
 */
import { ECLIPSE as E } from '../content/content';
import { hash2 } from './rng';
import type { EclipseEtat, GameState } from './types';
import { TPS } from './types';

/** Période du cycle jour et nuit (8 minutes), la même que celle de l'affichage et de nuitKraken. */
const PERIODE = 8 * 60 * TPS;

/** Début et fin (tics) de l'éclipse d'une planète : fin de journée du cycle cycleMin..cycleMax, juste avant le plein jour suivant. */
export function planEclipse(seed: number, planete: number): { debut: number; fin: number } {
  const k = E.cycleMin + Math.min(E.cycleMax - E.cycleMin, Math.floor(hash2(seed, planete, 4001) * (E.cycleMax - E.cycleMin + 1)));
  const debut = k * PERIODE - E.avant * TPS + Math.round(hash2(seed, planete, 4003) * E.jitter * TPS);
  return { debut, fin: debut + E.duree };
}

/** Vrai pendant l'éclipse (la lumière a baissé). */
export function eclipseEnCours(state: GameState): boolean {
  const e = state.eclipse;
  return e !== undefined && state.tick >= e.debut && state.tick < e.fin;
}

const lisse = (t: number): number => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/**
 * Pour l'affichage : `couv` (0 à 1) part de la lune qui touche le soleil, `approche` tics avant le début, et revient à 0 `fondu` tics
 * après la fin ; `ombre` (0 à 1) est la baisse de la lumière, qui suit le début et la fin de l'éclipse avec un fondu. Fonction pure du tic.
 */
export function forceEclipse(state: GameState): { couv: number; ombre: number } {
  const e = state.eclipse;
  const t = state.tick;
  if (e === undefined || e.phase === 0 || t < e.debut - E.approche || t >= e.fin + 2 * E.fondu) return { couv: 0, ombre: 0 };
  const couv = Math.min(lisse((t - (e.debut - E.approche)) / (E.approche + E.fondu)), lisse((e.fin + 2 * E.fondu - t) / (2 * E.fondu)));
  const ombre = Math.min(lisse((t - e.debut) / E.fondu), lisse((e.fin - t) / E.fondu));
  return { couv, ombre };
}

/** Secondes avant le début (annonce) ou avant la fin (en cours), pour le HUD ; null hors de l'annonce et de l'éclipse. */
export function eclipseCompte(state: GameState): { etat: 'annonce' | 'actif'; s: number } | null {
  const e = state.eclipse;
  if (e === undefined) return null;
  if (state.tick < e.debut) return e.phase === 1 ? { etat: 'annonce', s: Math.max(1, Math.ceil((e.debut - state.tick) / TPS)) } : null;
  if (state.tick < e.fin && e.phase === 2) return { etat: 'actif', s: Math.max(1, Math.ceil((e.fin - state.tick) / TPS)) };
  return null;
}

/** Appelé à chaque tic : programme l'éclipse au premier tic de la planète 3 ou plus, puis l'annonce, la déclenche et la clôt. */
export function tickEclipse(state: GameState): void {
  let e = state.eclipse;
  if (e === undefined) {
    if (state.planet < E.planete) return;
    const p = planEclipse(state.seed, state.planet);
    // une partie déjà avancée (ancienne sauvegarde) ne reçoit pas d'éclipse « en retard »
    e = state.eclipse = { debut: p.debut, fin: p.fin, phase: state.tick >= p.debut ? 3 : 0 };
  }
  if (e.phase === 3) return;
  if (e.phase === 0 && state.tick >= e.debut - E.annonce) {
    e.phase = 1;
    state.events.push({ type: 'eclipseAnnonce', n: Math.max(1, Math.round((e.debut - state.tick) / TPS)) });
  }
  if (e.phase === 1 && state.tick >= e.debut) { e.phase = 2; state.events.push({ type: 'eclipseDebut' }); }
  if (e.phase === 2 && state.tick >= e.fin) { e.phase = 3; state.events.push({ type: 'eclipseFin' }); }
}

/** Bac à sable : annonce une éclipse tout de suite (sur n'importe quelle planète), si aucune n'est annoncée ou en cours. */
export function forcerEclipse(state: GameState): { ok: boolean; reason?: string } {
  const e = state.eclipse;
  if (e !== undefined && (e.phase === 1 || e.phase === 2)) return { ok: false, reason: 'Une éclipse est déjà annoncée ou en cours.' };
  const debut = state.tick + E.annonce;
  state.eclipse = { debut, fin: debut + E.duree, phase: 1 };
  state.events.push({ type: 'eclipseAnnonce', n: Math.round(E.annonce / TPS) });
  return { ok: true };
}

/** Sauvegarde : un état abîmé est oublié ; hors Bac à sable, aucune éclipse avant la planète 3 ; une ancienne sauvegarde n'en a pas. */
export function assainirEclipse(state: GameState): void {
  const e = state.eclipse as EclipseEtat | undefined | null;
  if (e === undefined) return;
  const ok = e !== null && typeof e === 'object' && Number.isFinite(e.debut) && Number.isFinite(e.fin) && e.fin > e.debut
    && (e.phase === 0 || e.phase === 1 || e.phase === 2 || e.phase === 3);
  if (!ok || (state.planet < E.planete && state.bac === undefined)) { delete state.eclipse; return; }
  // la phase suit le tic : une sauvegarde incohérente se remet d'aplomb au prochain tic
  if (e.phase === 3 && state.tick < e.fin) e.phase = state.tick < e.debut ? 0 : 2;
}
