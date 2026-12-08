/**
 * FUSÉE ÉCLAIRANTE : la contre-mesure humaine aux noctules (voir FUSEE dans content.ts). La nuit, à partir de la planète 2, un lance-filets
 * qui voit une créature volante approcher tire une fusée (GameState.fusees) : elle monte, éclate, puis éclaire une zone en descendant
 * lentement. Sa lumière compte comme celle d'un projecteur (voir lumieres dans noctule.ts) : les noctules y sont éblouies, les humains
 * qui s'y tiennent ne sont plus « hors lumière ». Rien ne dépend du hasard libre : le point d'éclat vient du hachage, tout le reste de l'état.
 */
import { CREATURES, FUSEE as F, HUMANS } from '../content/content';
import { hash2 } from './rng';
import type { Creature, Fusee, GameState, Human } from './types';

/** Durée de vie totale d'une fusée (tics) : montée puis éclat. */
export const VIE_FUSEE = F.montee + F.eclat;

/** Vrai tant que la fusée éclaire (elle a éclaté et brûle encore). */
export function fuseeAllumee(f: Fusee): boolean {
  return f.t >= F.montee && f.t < VIE_FUSEE;
}

/** Part de l'éclat écoulée, de 0 (éclatement) à 1 (extinction) ; 0 pendant la montée. */
export function avancementEclat(f: Fusee): number {
  return Math.min(1, Math.max(0, (f.t - F.montee) / F.eclat));
}

/** Hauteur (tuiles) de la fusée : monte vite en ralentissant, puis redescend lentement pendant l'éclat. */
export function hauteurFusee(f: Fusee): number {
  if (f.t < F.montee) { const s = Math.max(0, f.t) / F.montee; return F.haut * (1 - (1 - s) * (1 - s)); }
  return F.haut * (1 - F.chute * avancementEclat(f));
}

/** Position au sol : le long de la montée, de la bouche du tireur au point d'éclat. */
export function positionFusee(f: Fusee): { x: number; y: number } {
  const s = f.t >= F.montee ? 1 : Math.max(0, f.t) / F.montee;
  return { x: f.x0 + (f.x - f.x0) * s, y: f.y0 + (f.y - f.y0) * s };
}

/** Vrai si (x, y) est dans la lumière d'une fusée allumée. */
export function eclaireParFusee(state: GameState, x: number, y: number): boolean {
  const fs = state.fusees;
  if (fs === undefined) return false;
  for (const f of fs) { const dx = x - f.x, dy = y - f.y; if (fuseeAllumee(f) && dx * dx + dy * dy <= F.rayon * F.rayon) return true; }
  return false;
}

/** Les créatures volantes éveillées (celles qui peuvent déclencher une fusée), rassemblées une fois par tic pour tous les tireurs. */
function volantsEveilles(state: GameState): Creature[] {
  const out: Creature[] = [];
  for (const c of state.creatures.values()) if (c.hp > 0 && c.perche !== true && c.burrow !== true && CREATURES[c.type].flying) out.push(c);
  return out;
}

/** La créature volante la plus proche de `h` à moins de FUSEE.detect tuiles (la première en cas d'égalité), ou null. */
function volantProche(volants: readonly Creature[], h: Human): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = F.detect * F.detect;
  for (const c of volants) {
    const dx = c.x - h.x, dy = c.y - h.y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = { x: c.x, y: c.y }; }
  }
  return best;
}

/** Le tireur `h` lance une fusée vers (tx, ty) : elle éclate un peu plus loin sur la ligne, jamais au-delà de la créature. */
export function tirerFusee(state: GameState, h: Human, tx: number, ty: number): void {
  const dx = tx - h.x, dy = ty - h.y, d = Math.hypot(dx, dy) || 1;
  const k = Math.min(F.decalage, d * 0.6) / d;
  const jx = (hash2(h.id, state.tick, 71) - 0.5) * 1.2, jy = (hash2(h.id, state.tick, 73) - 0.5) * 1.2;
  const x = h.x + dx * k + jx, y = h.y + dy * k + jy;
  (state.fusees ??= []).push({ x0: h.x, y0: h.y, x, y, t: 0 });
  h.fus = state.tick + F.recharge;
  state.events.push({ type: 'fuseeTir', x: h.x, y: h.y, tx: x, ty: y });
}

/**
 * Un tic : les fusées avancent (éclat à la fin de la montée, extinction à la fin de l'éclat) et, la nuit seulement (`nuit`), les
 * lance-filets prêts en tirent une si un volant approche, qu'aucune lumière ne les couvre déjà et que le plafond n'est pas atteint.
 * Sans effet avant la planète FUSEE.planete.
 */
export function tickFusees(state: GameState, humans: readonly Human[], nuit: () => boolean): void {
  if (state.planet < F.planete) return;
  const fs = state.fusees;
  if (fs !== undefined) {
    let w = 0;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i];
      if (++f.t === F.montee) state.events.push({ type: 'fuseePop', x: f.x, y: f.y });
      if (f.t < VIE_FUSEE) fs[w++] = f;
    }
    fs.length = w;
    if (w === 0) delete state.fusees;
  }
  let nuitOk: boolean | undefined, volants: Creature[] | undefined;
  for (const h of humans) {
    if (h.hp <= 0 || HUMANS[h.type].fusee !== true) continue;
    nuitOk ??= nuit();
    if (!nuitOk || (state.fusees?.length ?? 0) >= F.max) return;
    if (h.fus !== undefined && state.tick < h.fus) continue;
    if (eclaireParFusee(state, h.x, h.y)) continue;
    const c = volantProche(volants ??= volantsEveilles(state), h);
    if (c !== null) tirerFusee(state, h, c.x, c.y);
  }
}

/** Sauvegarde : fusées abîmées écartées, plafond rétabli, recharges abîmées oubliées ; avant la planète 2, aucune fusée. */
export function assainirFusees(state: GameState): void {
  const ok = (...v: number[]): boolean => v.every((n) => Number.isFinite(n));
  if (Array.isArray(state.fusees) && state.planet >= F.planete) {
    const bonnes = state.fusees.filter((f: Fusee) => f && ok(f.x0, f.y0, f.x, f.y, f.t) && f.t >= 0 && f.t < VIE_FUSEE);
    state.fusees = bonnes.slice(0, F.max);
    if (state.fusees.length === 0) delete state.fusees;
  } else delete state.fusees;
  for (const h of state.humans.values()) if (h.fus !== undefined && !Number.isFinite(h.fus)) delete h.fus;
}
