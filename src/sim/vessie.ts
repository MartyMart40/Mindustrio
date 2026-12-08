/**
 * VESSIE-SENTINELLE : l'organe 'vessie' (greffé sur un tentacule) devient, une fois mûr, un ballon de gaz translucide qui flotte
 * au-dessus de la colonie. Elle s'élève (Vessie.z de 0 à 1), puis le joueur la mène (commande 'vessie') comme la ruche flottante :
 * elle dérive tout droit, sans s'écarter de plus de VESSIE.range tuiles d'un élément relié (un cordon la rattache à lui).
 * Défense antiaérienne : elle crache des filaments collants sur les volants humains les plus proches (jamais sur ce qui marche), qui les
 * blessent et les ralentissent. Elle repère les humains dans un grand rayon (le jeu n'a pas de brouillard : c'est le rendu qui les marque).
 * Les humains qui touchent l'air l'abattent : elle éclate et sa souche au sol est perdue.
 * Aucune part de hasard : tout vient de l'état. Le ballon vit dans Organ.vessie (sauvegardé avec l'organe).
 */
import { HUMANS, ORGANS, VESSIE, humanHitsAir } from '../content/content';
import type { CmdResult, GameState, Human, Organ, Vessie } from './types';
import { TPS } from './types';
import { damageOrgan } from './organs';
import { ancrePlusProche } from './ruche';

/** Vrai pour un volant humain vivant (drone, barge, Croiseur, Zeppelin). */
const enAir = (h: Human): boolean => h.hp > 0 && HUMANS[h.type].flying;

const isVessie = (o: Organ | undefined): o is Organ => o !== undefined && ORGANS[o.type].vessie === true;

/** Vessie en l'air et mobile (envol achevé) d'un organe, ou null. */
export function vessieEnVol(o: Organ): Vessie | null {
  return o.vessie !== undefined && o.vessie.z >= 1 ? o.vessie : null;
}

/** Vessies en l'air et mobiles (au plus VESSIE.cap : la liste est courte). */
export function vessiesEnVol(state: GameState): Vessie[] {
  const out: Vessie[] = [];
  for (const o of state.organs.values()) { const v = o.type === 'vessie' ? vessieEnVol(o) : null; if (v !== null) out.push(v); }
  return out;
}

/** Poids des vessies en l'air dans l'entretien du cerveau (en créatures). */
export function vessieCharge(state: GameState): number {
  let n = 0;
  for (const o of state.organs.values()) if (o.type === 'vessie' && o.vessie !== undefined) n++;
  return n * VESSIE.upkeep;
}

/** Ce que ferait un déplacement : accepté, ou la raison du refus (aperçu pur, sans rien modifier). */
export function planVessie(state: GameState, id: number, tx: number, ty: number): CmdResult {
  const o = state.organs.get(id);
  if (!isVessie(o)) return { ok: false, reason: 'Ce n’est pas une Vessie-sentinelle.' };
  if (o.building > 0) return { ok: false, reason: 'La vessie pousse encore.' };
  if (!o.connected) return { ok: false, reason: 'La vessie est coupée du réseau.' };
  const v = o.vessie;
  if (v === undefined || v.z < 1) return { ok: false, reason: 'La vessie s’élève encore.' };
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return { ok: false, reason: 'Choisis un point de la carte.' };
  const x = Math.floor(tx) + 0.5, y = Math.floor(ty) + 0.5;
  const a = ancrePlusProche(state, x, y);
  if (a.d > VESSIE.range) return { ok: false, reason: `Trop loin de la colonie : ${VESSIE.range} tuiles au plus d’un tentacule ou d’un organe.` };
  if (Math.hypot(x - v.x, y - v.y) < 0.6) return { ok: false, reason: 'La vessie est déjà là.' };
  return { ok: true };
}

/** Commande 'vessie' : la vessie de l'organe `id` dérive vers la tuile (tx, ty). */
export function deplacerVessie(state: GameState, id: number, tx: number, ty: number): CmdResult {
  const plan = planVessie(state, id, tx, ty);
  if (!plan.ok) return plan;
  const o = state.organs.get(id) as Organ;
  const v = o.vessie as Vessie;
  v.tx = Math.floor(tx); v.ty = Math.floor(ty);
  state.events.push({ type: 'vessieVol', x: v.x, y: v.y, tx: v.tx, ty: v.ty });
  return { ok: true };
}

/** La souche disparaît (détruite, retirée, ou vessie abattue) : la vessie éclate, petit souffle de gaz sur ce qui marche dessous. */
export function ecraserVessie(state: GameState, o: Organ): void {
  const v = o.vessie;
  if (v === undefined) return;
  delete o.vessie;
  if (v.z >= 1) {
    const R2 = VESSIE.crashR * VESSIE.crashR;
    for (const h of state.humans.values()) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      const dx = h.x - v.x, dy = h.y - v.y;
      if (dx * dx + dy * dy <= R2) h.hp -= VESSIE.crash;
    }
  }
  state.fx.push({ kind: 'mort', x1: v.x, y1: v.y, x2: v.x, y2: v.y, ttl: 20, humain: false });
  state.events.push({ type: 'vessieChute', x: v.x, y: v.y });
}

/** Sauvegarde : un ballon abîmé (valeurs non finies, filaments illisibles) est oublié ; il se reforme au tic suivant si la souche est mûre. */
export function assainirVessies(state: GameState): void {
  const fin = (...v: (number | undefined)[]): boolean => v.every((n) => n === undefined || Number.isFinite(n));
  for (const o of state.organs.values()) {
    const v = o.vessie as Vessie | undefined | null;
    if (v === undefined) continue;
    if (v === null || typeof v !== 'object' || !fin(v.x, v.y, v.hp, v.z, v.cd, v.dt, v.ax, v.ay, v.max, v.tx, v.ty) || !Array.isArray(v.tg) || !v.tg.every((n) => Number.isFinite(n))) delete o.vessie;
  }
}

/** Un tic des vessies. `humans` : les humains en vie au début du tic. */
export function tickVessies(state: GameState, humans: Human[]): void {
  if (state.organs.size === 0) return;
  for (const o of state.organs.values()) {
    if (o.type !== 'vessie' || o.building !== 0 || !o.connected) continue;
    const ox = o.x + 0.5, oy = o.y + 0.5;
    let v = o.vessie;
    if (v === undefined) {
      v = o.vessie = { x: ox, y: oy, hp: VESSIE.hp * state.evo.mods.organHp, z: 0, cd: VESSIE.strike, tg: [], dt: 0, ax: ox, ay: oy, max: 0 };
      state.events.push({ type: 'vessieEnvol', x: ox, y: oy });
    }
    if (v.dt > 0) v.dt--;
    if (v.z < 1) { v.z = Math.min(1, v.z + 1 / VESSIE.lift); continue; }

    // ceux qui touchent l'air l'abattent : toutes les hitEvery tics, une part de leur cadence
    if ((state.tick + o.id) % VESSIE.hitEvery === 0) {
      let dmg = 0;
      const rr = VESSIE.hitReach * VESSIE.hitReach;
      for (const h of humans) {
        if (h.hp <= 0) continue;
        const d = HUMANS[h.type];
        if (!d.damage || !d.cooldown || !humanHitsAir(d)) continue;
        const dx = h.x - v.x, dy = h.y - v.y;
        const reach = Math.min(d.range, VESSIE.hitReach);
        if (dx * dx + dy * dy > Math.min(rr, reach * reach)) continue;
        dmg += d.damage * (VESSIE.hitEvery / d.cooldown) * VESSIE.hitShare;
      }
      if (dmg > 0) v.hp -= dmg;
      if (v.hp <= 0) { damageOrgan(state, o.id, o.hp + 1); continue; } // la souche éclate avec elle (voir ecraserVessie)
    }

    // cordon : l'élément relié le plus proche (recalculé tous les 15 tics)
    if ((state.tick + o.id) % 15 === 0) { const a = ancrePlusProche(state, v.x, v.y); v.ax = a.x; v.ay = a.y; }

    // dérive tout droit vers la destination
    if (v.tx !== undefined && v.ty !== undefined) {
      const gx = v.tx + 0.5, gy = v.ty + 0.5, dx = gx - v.x, dy = gy - v.y, d = Math.hypot(dx, dy);
      const step = VESSIE.speed / TPS;
      if (d <= step) { v.x = gx; v.y = gy; delete v.tx; delete v.ty; } else { v.x += (dx / d) * step; v.y += (dy / d) * step; }
      const away = Math.hypot(v.x - ox, v.y - oy);
      if (away > v.max) v.max = away;
    }

    // filaments : sur les `targets` volants les plus proches dans reach, tous les strike tics
    if (v.cd > 0) { v.cd--; continue; }
    if ((state.tick + o.id) % 4 !== 0) continue;
    const R2 = VESSIE.reach * VESSIE.reach, mult = state.evo.mods.organDamage;
    const pris: { h: Human; d2: number }[] = [];
    for (const h of humans) {
      if (!enAir(h)) continue;
      const dx = h.x - v.x, dy = h.y - v.y, d2 = dx * dx + dy * dy;
      if (d2 <= R2) pris.push({ h, d2 });
    }
    if (pris.length === 0) continue;
    pris.sort((a, b) => a.d2 - b.d2 || a.h.id - b.h.id);
    const n = Math.min(VESSIE.targets, pris.length);
    v.tg = [];
    for (let i = 0; i < n; i++) {
      const h = pris[i].h;
      const avant = h.hp;
      h.hp -= VESSIE.damage * mult;
      if (avant > 0 && h.hp <= 0) state.vessieAbattus = (state.vessieAbattus ?? 0) + 1; // haut fait
      h.slow = Math.max(h.slow ?? 0, VESSIE.slow);
      v.tg.push(h.id);
    }
    v.cd = VESSIE.strike; v.dt = VESSIE.filTics;
    state.events.push({ type: 'vessieFil', x: v.x, y: v.y, n });
  }
}
