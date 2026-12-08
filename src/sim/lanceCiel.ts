/**
 * LANCE-CIEL : organe antiaérien à longue portée. Il ne vise QUE les volants humains (drones, barges, Croiseur, Zeppelin...).
 *
 * Un tir se fait en trois temps, tous lus dans l'état (aucune variable de module ne survit au tic, la sauvegarde est un JSON) :
 *  1. visée : l'organe choisit le volant le plus proche à portée, se tourne vers lui (Organ.aim) et son bulbe se contracte
 *     pendant LANCECIEL.charge tics (Organ.charge > 0) ;
 *  2. tir : la cible est rechoisie, la munition payée, une grappe d'épines (GameState.lances) part en cloche ; l'organe recule
 *     (Organ.charge < 0 compte les tics de recul) puis recharge ;
 *  3. vol : la grappe suit sa cible tant qu'elle vit ; au toucher, tous les volants à moins de LANCECIEL.rayon du point
 *     d'impact reçoivent les dégâts (x2,6 sur les nacelles du Zeppelin, x2 sur son enveloppe une fois les nacelles tombées).
 * Aucun hasard : le choix de la cible suit l'ordre des humains, le reste est arithmétique.
 */
import { HUMANS, LANCECIEL, ORGANS } from '../content/content';
import { canAfford, pay } from './stock';
import type { GameState, Human, Lance, Organ } from './types';

const L = LANCECIEL;
/** tics de recul de l'organe après un tir (valeur négative de Organ.charge) */
export const RECUL = 5;
/** demi-longueur ajoutée au rayon d'impact contre le Zeppelin (sa coque est énorme) */
const COQUE_ZEP = 2.5;

/** Vrai si le Zeppelin garde au moins une nacelle debout. */
function aNacelle(h: Human): boolean {
  if (h.nac === undefined) return false;
  for (let i = 0; i < h.nac.length; i++) if (h.nac[i] > 0) return true;
  return false;
}

/** Multiplicateur des dégâts d'une grappe sur ce volant (Zeppelin : nacelles d'abord, puis enveloppe). */
export function multContre(h: Human): number {
  if (h.type !== 'zeppelin') return 1;
  return aNacelle(h) ? L.vsZepNacelle : L.vsZepEnveloppe;
}

/** Le volant vivant le plus proche de (x, y) dans le rayon r, ou null (le premier de la liste à égalité). */
function viser(humans: readonly Human[], x: number, y: number, r: number): Human | null {
  let best: Human | null = null, bd = r * r;
  for (let i = 0; i < humans.length; i++) {
    const h = humans[i];
    if (h.hp <= 0 || !HUMANS[h.type].flying) continue;
    const dx = h.x - x, dy = h.y - y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = h; }
  }
  return best;
}

/** Tics de vol d'une grappe sur la distance d (tuiles). */
export function dureeVol(d: number): number { return Math.max(4, Math.round(L.volBase + L.volParTuile * d)); }

/** Hauteur (tuiles) d'une grappe en vol : montée en cloche, `s` entre 0 et 1. Partagée avec le rendu. */
export function hauteurLance(s: number): number { return 4 * L.hauteur * s * (1 - s) + 0.5 * (1 - s); }

/**
 * Un tic d'un lance-ciel. `humans` : humains vivants du tic ; `mult`, `reach`, `fireRate` : mutations (dégâts, portée, cadence) ;
 * `reload` : calcul du rechargement du combat (voir combat.ts).
 */
export function tickLanceCiel(state: GameState, o: Organ, humans: readonly Human[], mult: number, reach: number, fireRate: number,
  reload: (left: number, cd: number, rate: number) => number): void {
  if (!o.connected || o.building !== 0) { if (o.charge !== undefined) delete o.charge; return; }
  const def = ORGANS.lanceciel;
  const ox = o.x + 0.5, oy = o.y + 0.5, portee = (def.range ?? 0) * reach;
  let c = o.charge ?? 0;
  if (c > 0) {
    // bulbe qui se contracte : le dernier tic est le tir
    if (c > 1) { o.charge = c - 1; return; }
    delete o.charge;
    const t = viser(humans, ox, oy, portee);
    if (t === null) { o.cooldown = 6; return; }
    if (def.ammo !== undefined) { if (!canAfford(state, def.ammo)) { o.cooldown = 6; return; } pay(state, def.ammo); }
    tirer(state, o, t, (def.damage ?? 0) * mult);
    o.cooldown = Math.max(0, Math.round(reload(o.cooldown, def.cooldown ?? 60, fireRate)) - L.charge);
    o.charge = -RECUL;
    return;
  }
  if (c < 0) { c++; if (c === 0) delete o.charge; else o.charge = c; }
  if (o.cooldown > 0) { o.cooldown--; return; }
  if (def.ammo !== undefined && !canAfford(state, def.ammo)) return;
  const t = viser(humans, ox, oy, portee);
  if (t === null) { o.cooldown = 4; return; } // rien en l'air : on ne cherche pas à chaque tic
  o.aim = Math.atan2(t.y - oy, t.x - ox);
  o.charge = L.charge;
}

/** Lance la grappe de `o` sur `t` : dégâts `d` (mutations comprises, avant le bonus contre le Zeppelin). */
function tirer(state: GameState, o: Organ, t: Human, d: number): void {
  const ox = o.x + 0.5, oy = o.y + 0.5;
  o.aim = Math.atan2(t.y - oy, t.x - ox);
  const l = (state.lances ??= []);
  if (l.length >= L.max) l.shift();
  l.push({ x0: ox, y0: oy, x1: t.x, y1: t.y, t: 0, dur: dureeVol(Math.hypot(t.x - ox, t.y - oy)), tid: t.id, d });
  state.events.push({ type: 'lanceCiel', x: ox, y: oy, tx: t.x, ty: t.y });
}

/** Position au sol et hauteur d'une grappe en vol. */
export function etatLance(l: Lance): { x: number; y: number; z: number; s: number } {
  const s = Math.min(1, Math.max(0, l.t / l.dur));
  return { x: l.x0 + (l.x1 - l.x0) * s, y: l.y0 + (l.y1 - l.y0) * s, z: hauteurLance(s), s };
}

/** Une grappe touche : dégâts à tous les volants près du point d'impact. */
function impact(state: GameState, l: Lance, humans: readonly Human[]): void {
  let zep = false;
  for (let i = 0; i < humans.length; i++) {
    const h = humans[i];
    if (h.hp <= 0 || !HUMANS[h.type].flying) continue;
    const r = L.rayon + (h.type === 'zeppelin' ? COQUE_ZEP : 0);
    const dx = h.x - l.x1, dy = h.y - l.y1;
    if (dx * dx + dy * dy > r * r) continue;
    const avant = h.hp;
    h.hp -= l.d * multContre(h);
    if (avant > 0 && h.hp <= 0) state.lancesAbattus = (state.lancesAbattus ?? 0) + 1; // haut fait
    if (h.type === 'zeppelin') zep = true;
  }
  state.events.push({ type: 'lanceImpact', x: l.x1, y: l.y1, zep });
}

/** Un tic des grappes en vol : elles suivent leur cible, puis touchent à la fin du vol. */
export function tickLances(state: GameState, humans: readonly Human[]): void {
  const ls = state.lances;
  if (ls === undefined) return;
  let w = 0;
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const h = state.humans.get(l.tid);
    if (h !== undefined && h.hp > 0 && HUMANS[h.type].flying) { l.x1 = h.x; l.y1 = h.y; }
    if (++l.t >= l.dur) impact(state, l, humans);
    else ls[w++] = l;
  }
  ls.length = w;
  if (w === 0) delete state.lances;
}

/** Sauvegarde : écarte les grappes abîmées et remet d'aplomb les champs du lance-ciel ; une ancienne sauvegarde n'en a pas. */
export function assainirLances(state: GameState): void {
  const ok = (...v: number[]): boolean => v.every((n) => Number.isFinite(n));
  if (Array.isArray(state.lances)) {
    state.lances = state.lances.filter((l: Lance) => l && ok(l.x0, l.y0, l.x1, l.y1, l.t, l.dur, l.tid, l.d) && l.dur > 0 && l.t >= 0);
    if (state.lances.length === 0) delete state.lances;
  } else delete state.lances;
  for (const o of state.organs.values()) {
    if (o.charge !== undefined && !(Number.isFinite(o.charge) && o.charge <= L.charge && o.charge >= -RECUL)) delete o.charge;
    if (o.aim !== undefined && !Number.isFinite(o.aim)) delete o.aim;
    if (o.type !== 'lanceciel') { delete o.charge; delete o.aim; }
  }
}
