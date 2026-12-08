/**
 * RUCHE FLOTTANTE : l'organe 'ruchevol' (greffé sur un tentacule) devient, une fois mûr, une ruche suspendue sous un ballon de chair.
 * Elle s'élève (Ruche.z de 0 à 1), puis le joueur la mène (commande 'ruche') : elle dérive tout droit, en l'air, vers la tuile
 * désignée, sans jamais s'écarter de plus de RUCHE.range tuiles du tentacule ou de l'organe relié le plus proche (un fil de soie
 * la rattache à cet élément). Là où elle flotte, elle lâche des dards sur les humains au sol, repère ceux qui approchent
 * (le jeu n'a pas de brouillard : c'est le rendu qui les marque) et rallie les frelons sans cible. Les humains qui touchent l'air
 * l'abattent ; elle s'écrase alors et sa souche au sol est perdue.
 * Aucune part de hasard : tout vient de l'état. La ruche vit dans Organ.ruche (sauvegardée avec l'organe).
 */
import { HUMANS, ORGANS, RUCHE, humanHitsAir } from '../content/content';
import type { CmdResult, GameState, Human, Organ, Ruche } from './types';
import { TPS } from './types';
import { damageOrgan } from './organs';

const isRuche = (o: Organ | undefined): o is Organ => o !== undefined && ORGANS[o.type].ruchevol === true;

/** Ruche en l'air et mobile (envol achevé) d'un organe, ou null. */
export function rucheEnVol(o: Organ): Ruche | null {
  return o.ruche !== undefined && o.ruche.z >= 1 ? o.ruche : null;
}

/** Ruches en l'air et mobiles (au plus RUCHE.cap : la liste est courte). */
export function ruchesEnVol(state: GameState): Ruche[] {
  const out: Ruche[] = [];
  for (const o of state.organs.values()) { const r = o.type === 'ruchevol' ? rucheEnVol(o) : null; if (r !== null) out.push(r); }
  return out;
}

/** Le point de ralliement le plus proche de (x, y) : la ruche en l'air la plus proche, ou null. */
export function ruchePatrouille(state: GameState, x: number, y: number): Ruche | null {
  let best: Ruche | null = null, bd = Infinity;
  for (const r of ruchesEnVol(state)) {
    const d = (r.x - x) * (r.x - x) + (r.y - y) * (r.y - y);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

/** Poids des ruches en l'air dans l'entretien du cerveau (en créatures). */
export function rucheCharge(state: GameState): number {
  let n = 0;
  for (const o of state.organs.values()) if (o.type === 'ruchevol' && o.ruche !== undefined) n++;
  return n * RUCHE.upkeep;
}

/** Élément relié le plus proche de (x, y) : segment relié (liane comprise), organe relié ou cerveau. `d` : distance en tuiles. */
export function ancrePlusProche(state: GameState, x: number, y: number): { x: number; y: number; d: number } {
  const b = state.brain, br = b.r ?? 1;
  const bx = Math.max(b.x - br + 0.5, Math.min(x, b.x + br + 0.5)), by = Math.max(b.y - br + 0.5, Math.min(y, b.y + br + 0.5));
  let ax = bx, ay = by, best = (bx - x) * (bx - x) + (by - y) * (by - y);
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    const dx = s.x + 0.5 - x, dy = s.y + 0.5 - y, d2 = dx * dx + dy * dy;
    if (d2 < best) { best = d2; ax = s.x + 0.5; ay = s.y + 0.5; }
  }
  for (const o of state.organs.values()) {
    if (!o.connected || o.building > 0 || o.type === 'ruchevol' || o.type === 'vessie') continue;
    const dx = o.x + 0.5 - x, dy = o.y + 0.5 - y, d2 = dx * dx + dy * dy;
    if (d2 < best) { best = d2; ax = o.x + 0.5; ay = o.y + 0.5; }
  }
  return { x: ax, y: ay, d: Math.sqrt(best) };
}

/** Ce que ferait un déplacement : accepté, ou la raison du refus (aperçu pur, sans rien modifier). */
export function planRuche(state: GameState, id: number, tx: number, ty: number): CmdResult {
  const o = state.organs.get(id);
  if (!isRuche(o)) return { ok: false, reason: "Ce n'est pas une Ruche flottante." };
  if (o.building > 0) return { ok: false, reason: 'La ruche pousse encore.' };
  if (!o.connected) return { ok: false, reason: 'La ruche est coupée du réseau.' };
  const r = o.ruche;
  if (r === undefined || r.z < 1) return { ok: false, reason: "La ruche s'élève encore." };
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return { ok: false, reason: 'Choisis un point de la carte.' };
  const x = Math.floor(tx) + 0.5, y = Math.floor(ty) + 0.5;
  const a = ancrePlusProche(state, x, y);
  if (a.d > RUCHE.range) return { ok: false, reason: `Trop loin de la colonie : ${RUCHE.range} tuiles au plus d'un tentacule ou d'un organe.` };
  if (Math.hypot(x - r.x, y - r.y) < 0.6) return { ok: false, reason: 'La ruche est déjà là.' };
  return { ok: true };
}

/** Commande 'ruche' : la ruche de l'organe `id` dérive vers la tuile (tx, ty). */
export function deplacerRuche(state: GameState, id: number, tx: number, ty: number): CmdResult {
  const plan = planRuche(state, id, tx, ty);
  if (!plan.ok) return plan;
  const o = state.organs.get(id) as Organ;
  const r = o.ruche as Ruche;
  r.tx = Math.floor(tx); r.ty = Math.floor(ty);
  state.events.push({ type: 'rucheVol', x: r.x, y: r.y, tx: r.tx, ty: r.ty });
  return { ok: true };
}

/** La souche disparaît (détruite, retirée, ou ruche abattue) : la ruche tombe et s'écrase, petit choc et débris. */
export function ecraserRuche(state: GameState, o: Organ): void {
  const r = o.ruche;
  if (r === undefined) return;
  delete o.ruche;
  if (r.z >= 1) {
    const R2 = RUCHE.crashR * RUCHE.crashR;
    for (const h of state.humans.values()) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      const dx = h.x - r.x, dy = h.y - r.y;
      if (dx * dx + dy * dy <= R2) h.hp -= RUCHE.crash;
    }
  }
  state.fx.push({ kind: 'flamme', x1: r.x, y1: r.y, x2: r.x, y2: r.y, ttl: 16, humain: false });
  state.fx.push({ kind: 'mort', x1: r.x, y1: r.y, x2: r.x, y2: r.y, ttl: 20, humain: false });
  state.events.push({ type: 'rucheChute', x: r.x, y: r.y });
}

const enAir = (h: Human): boolean => HUMANS[h.type].flying;

/** Un tic des ruches. `humans` : les humains en vie au début du tic. */
export function tickRuches(state: GameState, humans: Human[]): void {
  if (state.organs.size === 0) return;
  for (const o of state.organs.values()) {
    if (o.type !== 'ruchevol' || o.building !== 0 || !o.connected) continue;
    const ox = o.x + 0.5, oy = o.y + 0.5;
    let r = o.ruche;
    if (r === undefined) {
      r = o.ruche = { x: ox, y: oy, hp: RUCHE.hp * state.evo.mods.organHp, z: 0, cd: RUCHE.strike, dx: 0, dy: 0, dt: 0, ax: ox, ay: oy, max: 0 };
      state.events.push({ type: 'rucheEnvol', x: ox, y: oy });
    }
    if (r.dt > 0) r.dt--;
    if (r.z < 1) { r.z = Math.min(1, r.z + 1 / RUCHE.lift); continue; }

    // ceux qui touchent l'air l'abattent : toutes les hitEvery tics, une part de leur cadence
    if ((state.tick + o.id) % RUCHE.hitEvery === 0) {
      let dmg = 0;
      const rr = RUCHE.hitReach * RUCHE.hitReach;
      for (const h of humans) {
        if (h.hp <= 0) continue;
        const d = HUMANS[h.type];
        if (!d.damage || !d.cooldown || !humanHitsAir(d)) continue;
        const dx = h.x - r.x, dy = h.y - r.y;
        const reach = Math.min(d.range, RUCHE.hitReach);
        if (dx * dx + dy * dy > Math.min(rr, reach * reach)) continue;
        dmg += d.damage * (RUCHE.hitEvery / d.cooldown) * RUCHE.hitShare;
      }
      if (dmg > 0) r.hp -= dmg;
      if (r.hp <= 0) { damageOrgan(state, o.id, o.hp + 1); continue; } // la souche tombe avec elle (voir ecraserRuche)
    }

    // fil de soie : l'élément relié le plus proche (recalculé tous les 15 tics)
    if ((state.tick + o.id) % 15 === 0) { const a = ancrePlusProche(state, r.x, r.y); r.ax = a.x; r.ay = a.y; }

    // dérive tout droit vers la destination
    if (r.tx !== undefined && r.ty !== undefined) {
      const gx = r.tx + 0.5, gy = r.ty + 0.5, dx = gx - r.x, dy = gy - r.y, d = Math.hypot(dx, dy);
      const step = RUCHE.speed / TPS;
      if (d <= step) { r.x = gx; r.y = gy; delete r.tx; delete r.ty; } else { r.x += (dx / d) * step; r.y += (dy / d) * step; }
      const away = Math.hypot(r.x - ox, r.y - oy);
      if (away > r.max) r.max = away;
      if (away > (state.rucheLoin ?? 0)) state.rucheLoin = away;
    }

    // dard : sur l'humain au sol le plus proche dans reach, dégâts en zone
    if (r.cd > 0) { r.cd--; continue; }
    if ((state.tick + o.id) % 4 !== 0) continue;
    let target: Human | null = null, best = RUCHE.reach * RUCHE.reach;
    for (const h of humans) {
      if (h.hp <= 0 || enAir(h)) continue;
      const dx = h.x - r.x, dy = h.y - r.y, d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; target = h; }
    }
    if (target === null) continue;
    const tx = target.x, ty = target.y, s2 = RUCHE.splash * RUCHE.splash, mult = state.evo.mods.organDamage;
    for (const h of humans) {
      if (h.hp <= 0 || enAir(h)) continue;
      const dx = h.x - tx, dy = h.y - ty;
      if (dx * dx + dy * dy <= s2) h.hp -= RUCHE.damage * mult;
    }
    r.cd = RUCHE.strike; r.dx = tx; r.dy = ty; r.dt = RUCHE.dardTics;
    state.events.push({ type: 'rucheDard', x: r.x, y: r.y, tx, ty });
  }
}
