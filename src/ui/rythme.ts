/**
 * Un rythme fait pour les doigts : vitesse effective (ralenti pendant la pose, temps arrêté pendant
 * une décision), cycle des vitesses, caméra douce, échelle des secousses. Logique pure, sans DOM.
 * La simulation reste déterministe : seul le nombre de tics par image change.
 */

/** Vitesses proposées par le bouton de vitesse. */
export const SPEEDS = [0.5, 1, 2, 4];
/** Vitesse maximale du jeu avec un outil de construction en main (ralenti de pose). */
export const TOOL_SPEED = 0.25;
/** Durée d'une confirmation en attente (retrait, pose montrée au doigt), en ms. */
export const CONFIRM_MS = 12000;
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

export type PosePref = 'normal' | 'ralenti' | 'pause';

export interface SpeedCtx {
  /** un outil de construction est en main (tentacule, organe, retirer) */
  tool: boolean;
  /** une confirmation attend la réponse du joueur */
  pending: boolean;
  /** un tracé maintenu est en cours */
  tracing: boolean;
  pref: PosePref;
}

/** Vitesse réellement appliquée, selon la vitesse choisie et ce que fait le joueur. */
export function effectiveSpeed(base: number, ctx: SpeedCtx): number {
  if (base <= 0) return 0;
  if (ctx.pref === 'normal') return base;
  if (ctx.pending || ctx.tracing) return 0;
  if (ctx.tool) return ctx.pref === 'pause' ? 0 : Math.min(base, TOOL_SPEED);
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
  return 'x' + String(v).replace('.', ',');
}

/** Mention du bandeau d'outil quand la vitesse effective diffère de la vitesse choisie, sinon une chaîne vide. */
export function rhythmNote(base: number, eff: number): string {
  if (base <= 0 || Math.abs(eff - base) < 1e-9) return '';
  return eff <= 0 ? 'temps arrêté' : 'temps ralenti';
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
