/**
 * ARCHE VOLANTE : la merveille de stade 4 qui plane (organe 'arche', une seule par planète). Réglages : ARCHE dans content.ts.
 *
 * Vie de la merveille :
 *  - chantier : l'organe 'arche' pousse au sol, sur le tapis (3 minutes) ;
 *  - envol : le chantier achevé, l'organe disparaît et l'Arche (GameState.arche) s'élève en ARCHE.lift tics ;
 *  - en l'air : le joueur la mène (commande 'arche'), lentement, sans limite de portée. Elle sert d'ANCRE MOBILE : sa tuile et son
 *    noyau sont une source de tentacules comme le cerveau, un tapis vivant l'entoure (organes posables), et les pousses qui en partent
 *    sont reliées tant que leur racine reste dans ARCHE.rayon tuiles (le réseau est refait quand sa tuile change, voir tentacles.ts) ;
 *  - défense : dards sur les humains au sol, aura de soin des organes proches ;
 *  - abattue (les humains qui touchent l'air) : elle s'écrase, la merveille est perdue, ses pousses se coupent.
 * Aucun hasard : tout vient de l'état. Rien ne s'exécute tant que `state.arche` est absent et qu'aucun chantier n'est achevé.
 */
import { ARCHE, HUMANS, humanHitsAir } from '../content/content';
import { removeOrgan } from './organs';
import type { ArcheEtat, CmdResult, GameState, Human } from './types';
import { TPS } from './types';
import { ensureArea } from './world';

/** L'Arche si elle est en l'air et mobile (envol achevé : c'est alors une ancre du réseau), sinon null. */
export function archeAncre(state: GameState): ArcheEtat | null {
  const a = state.arche;
  return a !== undefined && a.z >= 1 ? a : null;
}

/** Vrai si (x, y) est sous le noyau de l'Arche en l'air : source de tentacules, comme une tuile du cerveau. */
export function estNoyauArche(state: GameState, x: number, y: number): boolean {
  const a = state.arche;
  if (a === undefined || a.z < 1) return false;
  return Math.abs(x - a.gx) <= ARCHE.noyau && Math.abs(y - a.gy) <= ARCHE.noyau;
}

/** Vrai si une racine d'Arche posée en (x, y) est dans la zone de l'Arche en l'air (donc reliée). */
export function racineAncree(state: GameState, x: number, y: number): boolean {
  const a = state.arche;
  if (a === undefined || a.z < 1) return false;
  const dx = x - a.gx, dy = y - a.gy, r = ARCHE.rayon + 0.5;
  return dx * dx + dy * dy <= r * r;
}

/** Vrai si la tuile est dans la zone d'ancrage de l'Arche en l'air (tapis vivant de l'Arche). */
export function zoneArche(state: GameState, x: number, y: number): boolean {
  const a = state.arche;
  if (a === undefined || a.z < 1) return false;
  const dx = x - a.gx, dy = y - a.gy;
  return dx * dx + dy * dy <= ARCHE.rayon * ARCHE.rayon;
}

/** Tentacules partis de l'Arche : racines vivantes, plus les pousses qui n'ont pas encore leur premier segment. */
export function racinesArche(state: GameState): number {
  let n = 0;
  for (const s of state.segments.values()) if (s.parent === -1 && s.ancre === true) n++;
  for (const job of state.growth) if (job.ancre === true && job.index === 0) n++;
  return n;
}

/** Note un organe ou une pousse posé grâce à l'Arche : la plus grande distance au cerveau (haut fait « Arche des cieux »). */
export function noterArcheLoin(state: GameState, x: number, y: number): void {
  if (!zoneArche(state, x, y)) return;
  const d = Math.hypot(x - state.brain.x, y - state.brain.y);
  if (d > (state.archeLoin ?? 0)) state.archeLoin = d;
}

/** Ce que ferait un déplacement : accepté, ou la raison du refus (aperçu pur). */
export function planArche(state: GameState, tx: number, ty: number): CmdResult {
  const a = state.arche;
  if (a === undefined) return { ok: false, reason: 'Il n’y a pas d’Arche en l’air.' };
  if (a.z < 1) return { ok: false, reason: 'L’Arche s’élève encore.' };
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return { ok: false, reason: 'Choisis un point de la carte.' };
  const x = Math.floor(tx) + 0.5, y = Math.floor(ty) + 0.5;
  if (Math.hypot(x - a.x, y - a.y) < 0.6) return { ok: false, reason: 'L’Arche est déjà là.' };
  return { ok: true };
}

/** Commande 'arche' : l'Arche dérive vers la tuile (tx, ty). */
export function deplacerArche(state: GameState, tx: number, ty: number): CmdResult {
  const plan = planArche(state, tx, ty);
  if (!plan.ok) return plan;
  const a = state.arche as NonNullable<GameState['arche']>;
  a.tx = Math.floor(tx); a.ty = Math.floor(ty);
  state.events.push({ type: 'archeVol', x: a.x, y: a.y, tx: a.tx, ty: a.ty });
  return { ok: true };
}

/** L'Arche tombe et s'écrase : choc et débris, la merveille est perdue, ses pousses se coupent. */
export function ecraserArche(state: GameState): void {
  const a = state.arche;
  if (a === undefined) return;
  delete state.arche;
  state.dirty = true; // tapis, racines et organes d'Arche : tout est recalculé
  if (a.z >= 0.5) {
    const R2 = ARCHE.crashR * ARCHE.crashR;
    for (const h of state.humans.values()) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      const dx = h.x - a.x, dy = h.y - a.y;
      if (dx * dx + dy * dy <= R2) h.hp -= ARCHE.crash;
    }
  }
  for (let i = 0; i < 6; i++) {
    const an = (i / 6) * Math.PI * 2, rr = i === 0 ? 0 : 2.2;
    const x = a.x + Math.cos(an) * rr, y = a.y + Math.sin(an) * rr;
    state.fx.push({ kind: 'flamme', x1: x, y1: y, x2: x, y2: y, ttl: 18 + i * 3, humain: false });
    state.fx.push({ kind: 'mort', x1: x, y1: y, x2: x, y2: y, ttl: 22 + i * 3, humain: false });
  }
  state.events.push({ type: 'archeChute', x: a.x, y: a.y });
}

/** Humains choisis pour la salve en cours (tableau réutilisé : aucune allocation par tic). */
const choisis: Human[] = [];

/** Un tic de l'Arche. `humans` : les humains en vie au début du tic. */
export function tickArche(state: GameState, humans: Human[]): void {
  let a = state.arche;
  if (a === undefined) {
    // chantier achevé : toutes les 10 tics on regarde si l'organe est mûr
    if (state.organs.size === 0 || state.tick % 10 !== 0) return;
    for (const o of state.organs.values()) {
      if (o.type !== 'arche' || o.building > 0 || !o.connected) continue;
      const maxHp = ARCHE.hp * state.evo.mods.organHp;
      a = state.arche = { x: o.x + 0.5, y: o.y + 0.5, z: 0, hp: maxHp, maxHp, cd: ARCHE.strike, dx: 0, dy: 0, dt: 0, gx: o.x, gy: o.y };
      removeOrgan(state, o); // plus de souche : l'île quitte le sol
      state.events.push({ type: 'archeEnvol', x: a.x, y: a.y });
      break;
    }
    return;
  }
  if (a.dt > 0) a.dt--;

  // ceux qui touchent l'air l'abattent : toutes les hitEvery tics, une part de leur cadence
  if (state.tick % ARCHE.hitEvery === 0) {
    let dmg = 0;
    const rr = ARCHE.hitReach * ARCHE.hitReach;
    for (const h of humans) {
      if (h.hp <= 0) continue;
      const d = HUMANS[h.type];
      if (!d.damage || !d.cooldown || !humanHitsAir(d)) continue;
      const dx = h.x - a.x, dy = h.y - a.y;
      const reach = Math.min(d.range, ARCHE.hitReach);
      if (dx * dx + dy * dy > Math.min(rr, reach * reach)) continue;
      dmg += d.damage * (ARCHE.hitEvery / d.cooldown) * ARCHE.hitShare;
    }
    if (dmg > 0) a.hp -= dmg;
    if (a.hp <= 0) { ecraserArche(state); return; }
  }

  if (a.z < 1) {
    a.z = Math.min(1, a.z + 1 / ARCHE.lift);
    if (a.z >= 1) state.dirty = true; // elle devient ancre : tapis et racines suivent
    return;
  }

  // dérive tout droit vers la destination
  if (a.tx !== undefined && a.ty !== undefined) {
    const gx = a.tx + 0.5, gy = a.ty + 0.5, dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy);
    const step = ARCHE.speed / TPS;
    if (d <= step) { a.x = gx; a.y = gy; delete a.tx; delete a.ty; } else { a.x += (dx / d) * step; a.y += (dy / d) * step; }
    const nx = Math.floor(a.x), ny = Math.floor(a.y);
    if (nx !== a.gx || ny !== a.gy) {
      a.gx = nx; a.gy = ny;
      ensureArea(state, nx, ny, ARCHE.rayon + 8);
      state.dirty = true; // le tapis, les racines et la liaison des pousses suivent la nouvelle tuile
    }
  }

  // aura : les organes proches regagnent de la vie
  if (state.tick % ARCHE.soin.every === 0) {
    const r2 = ARCHE.soin.rayon * ARCHE.soin.rayon, part = ARCHE.soin.pct * ARCHE.soin.every / TPS;
    for (const o of state.organs.values()) {
      if (o.hp >= o.maxHp) continue;
      const dx = o.x + 0.5 - a.x, dy = o.y + 0.5 - a.y;
      if (dx * dx + dy * dy <= r2) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * part);
    }
  }

  // dards : sur les `darts` humains au sol les plus proches dans reach, dégâts en zone
  if (a.cd > 0) { a.cd--; return; }
  if (state.tick % 4 !== 0 || humans.length === 0) return;
  choisis.length = 0;
  const reach2 = ARCHE.reach * ARCHE.reach, s2 = ARCHE.splash * ARCHE.splash, mult = state.evo.mods.organDamage;
  for (let n = 0; n < ARCHE.darts; n++) {
    let target: Human | null = null, best = reach2;
    for (const h of humans) {
      if (h.hp <= 0 || HUMANS[h.type].flying || choisis.includes(h)) continue;
      const dx = h.x - a.x, dy = h.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; target = h; }
    }
    if (target === null) break;
    choisis.push(target);
    const tx = target.x, ty = target.y;
    for (const h of humans) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      const dx = h.x - tx, dy = h.y - ty;
      if (dx * dx + dy * dy <= s2) h.hp -= ARCHE.damage * mult;
    }
    a.dx = tx; a.dy = ty; a.dt = ARCHE.dardTics;
    state.events.push({ type: 'archeDard', x: a.x, y: a.y, tx, ty });
  }
  if (choisis.length > 0) a.cd = ARCHE.strike;
  choisis.length = 0;
}
