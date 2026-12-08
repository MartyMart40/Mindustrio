/**
 * Un rythme fait pour les doigts : vitesse effective (ralenti pendant la pose, temps arrêté pendant
 * une décision), cycle des vitesses, caméra douce, échelle des secousses. Logique pure, sans DOM.
 * La simulation reste déterministe : seul le nombre de tics par image change.
 */

import { num } from './dom';

/** Vitesses proposées par le bouton de vitesse. */
export const SPEEDS = [0.5, 1, 2, 4];
/** Vitesse maximale du jeu avec un outil de construction en main (ralenti de pose). */
export const TOOL_SPEED = 0.25;
/** Ralenti « Doux » : la vitesse choisie est multipliée par ce facteur, sans plafond fixe (x4 devient x1). */
export const SOFT_FACTOR = 0.25;
/**
 * Règle du temps pendant une proposition en attente (retrait, pose montrée au doigt, réglage ouvert) :
 * hors assaut, le temps reste arrêté aussi longtemps que le joueur réfléchit. Pendant un assaut, un
 * joueur resté sans toucher l'écran depuis PENDING_IDLE_MS voit le temps repartir au ralenti
 * ASSAULT_IDLE_SPEED (soit 0,1 x TPS tics par seconde) : le jeu ne fige pas indéfiniment et une
 * proposition oubliée ne permet pas d'esquiver un assaut. Toucher l'écran rend l'arrêt complet.
 */
export const PENDING_IDLE_MS = 20000;
/** Vitesse du temps pendant un assaut après PENDING_IDLE_MS d'inactivité devant une proposition. */
export const ASSAULT_IDLE_SPEED = 0.1;
/** Durée d'une infobulle épinglée par un toucher, en ms. */
export const TIP_PIN_TOUCH_MS = 8000;
/** Durée minimale d'une infobulle épinglée par un appui prolongé, en ms. */
export const TIP_PIN_HOLD_MS = 6000;
/** Durée de la caméra douce, en ms. */
export const GLIDE_MS = 280;
/** Échelle des secousses d'écran quand le dernier pointeur était tactile. */
export const SHAKE_TOUCH = 0.5;
/** Vitesse à laquelle un assaut ramène le jeu (préférence « Revenir à x1 »). */
export const ASSAULT_MAX_SPEED = 1;
/** Appui long sur le bouton de vitesse : retour à x1, en ms. */
export const SPEED_LONG_PRESS_MS = 500;

export type PosePref = 'normal' | 'ralenti' | 'doux' | 'pause';

export interface SpeedCtx {
  /** un outil de construction est en main (tentacule, organe, retirer) */
  tool: boolean;
  /** une confirmation attend la réponse du joueur */
  pending: boolean;
  /** un tracé maintenu est en cours */
  tracing: boolean;
  pref: PosePref;
  /** un assaut est en cours */
  assault?: boolean;
  /** durée sans geste du joueur, en ms */
  idleMs?: number;
}

/** Vitesse réellement appliquée, selon la vitesse choisie et ce que fait le joueur. */
export function effectiveSpeed(base: number, ctx: SpeedCtx): number {
  if (base <= 0) return 0;
  if (ctx.pref === 'normal') return base;
  if (ctx.pending || ctx.tracing) {
    // arrêt complet, sauf assaut abandonné devant une proposition : ralenti très fort
    if (ctx.pending && !ctx.tracing && ctx.assault && (ctx.idleMs ?? 0) >= PENDING_IDLE_MS) return Math.min(base, ASSAULT_IDLE_SPEED);
    return 0;
  }
  if (ctx.tool) {
    if (ctx.pref === 'pause') return 0;
    return ctx.pref === 'doux' ? base * SOFT_FACTOR : Math.min(base, TOOL_SPEED);
  }
  return base;
}

/** Vitesse suivante du bouton : 0,5 puis 1, 2, 4, puis retour à 0,5. */
export function nextSpeed(cur: number): number {
  const i = SPEEDS.indexOf(cur);
  if (i < 0) return 1;
  return SPEEDS[(i + 1) % SPEEDS.length];
}

/** Libellé du bouton : « x0,5 », « x1 », « x4 ». */
export function speedLabel(v: number): string {
  return 'x' + num(v);
}

/** Mention du bandeau d'outil (« temps x0,25 ») quand la vitesse effective diffère de la vitesse choisie, sinon une chaîne vide. */
export function rhythmNote(base: number, eff: number): string {
  if (base <= 0 || Math.abs(eff - base) < 1e-9) return '';
  return eff <= 0 ? 'temps arrêté' : 'temps ' + speedLabel(Math.round(eff * 1000) / 1000);
}

/** Bascule du bouton de pose : de « normal » vers le dernier ralenti choisi (ralenti par défaut), sinon vers « normal ». */
export function togglePosePref(cur: string, last: string): PosePref {
  if (cur === 'normal') return last === 'doux' || last === 'pause' ? last : 'ralenti';
  return 'normal';
}

/** Interpolation douce : 1 - (1 - t)^3. */
export function easeOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export interface Glide { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t0: number }

/** Position de la vue à l'instant `now` (ms) : fini vrai quand l'arrivée est atteinte. */
export function glideAt(g: Glide, now: number): { x: number; y: number; zoom: number; done: boolean } {
  const t = (now - g.t0) / GLIDE_MS;
  if (t >= 1) return { x: g.x1, y: g.y1, zoom: g.z1, done: true };
  const e = easeOut(t);
  return { x: g.x0 + (g.x1 - g.x0) * e, y: g.y0 + (g.y1 - g.y0) * e, zoom: g.z0 + (g.z1 - g.z0) * e, done: false };
}

/** Échelle des secousses : 0 si coupées, outil en main ou doigt posé ; réduite au doigt ; 1 sinon. */
export function shakeScale(pref: string, tool: boolean, fingerDown: boolean, lastWasTouch: boolean): number {
  if (pref === 'non' || tool || fingerDown) return 0;
  return lastWasTouch ? SHAKE_TOUCH : 1;
}
