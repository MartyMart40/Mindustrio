/**
 * MÉDUSE-SENTINELLE : un nid (organe 'meduse') garde une méduse flottante qui ne touche que l'air.
 * Aucune part de hasard : tout vient de l'état (positions, tics), donc le rejeu est identique.
 * La méduse vit dans Organ.med (sauvegardée avec l'organe) ; elle disparaît avec son nid.
 */
import { HUMANS, MEDUSE, ORGANS, humanHitsAir } from '../content/content';
import { canAfford, pay } from './stock';
import type { GameState, Human, Meduse, Organ } from './types';
import { TPS } from './types';

/** Vrai pour un volant humain vivant (drone, barge, Croiseur). */
const enAir = (h: Human): boolean => h.hp > 0 && HUMANS[h.type].flying;

/** Méduse vivante d'un organe, ou null. */
export function meduseVivante(o: Organ): Meduse | null {
  return o.med !== undefined && o.med.hp > 0 ? o.med : null;
}

/** Nombre de méduses vivantes et actives (reliées) : elles pèsent comme des créatures dans l'entretien du cerveau. */
export function meduseCharge(state: GameState): number {
  let n = 0;
  for (const o of state.organs.values()) if (ORGANS[o.type].sentinelle && o.med !== undefined && o.med.hp > 0) n++;
  return n;
}

/** Fait avancer toutes les méduses d'un tic. `humans` : les humains en vie au début du tic. */
export function tickMeduses(state: GameState, humans: Human[]): void {
  for (const o of state.organs.values()) {
    if (!ORGANS[o.type].sentinelle || o.building !== 0 || !o.connected) continue;
    const hx = o.x + 0.5, hy = o.y + 0.5;
    let m = o.med;
    if (m === undefined) m = o.med = { x: hx, y: hy, hp: 0, re: MEDUSE.first, zap: 0, cd: 0, tg: 0 };
    if (m.hp <= 0) {
      // le nid couve la suivante : la première est offerte, les suivantes coûtent un peu de biomasse
      if (m.re > 0) { m.re--; continue; }
      if (m.rb === true) {
        if (!canAfford(state, MEDUSE.rebirth)) continue;
        pay(state, MEDUSE.rebirth);
      }
      m.hp = MEDUSE.hp; m.x = hx; m.y = hy; m.tg = 0; m.cd = MEDUSE.strike; m.zap = 0; delete m.rb;
      continue;
    }
    if (m.zap > 0) m.zap--;

    // tir de ceux qui touchent l'air : toutes les hitEvery tics, une part de leur cadence
    if ((state.tick + o.id) % MEDUSE.hitEvery === 0) {
      let dmg = 0;
      const r2 = MEDUSE.hitReach * MEDUSE.hitReach;
      for (const h of humans) {
        if (h.hp <= 0) continue;
        const d = HUMANS[h.type];
        if (!d.damage || !d.cooldown || !humanHitsAir(d)) continue;
        const dx = h.x - m.x, dy = h.y - m.y;
        const rr = Math.min(d.range, MEDUSE.hitReach);
        if (dx * dx + dy * dy > Math.min(r2, rr * rr)) continue;
        dmg += d.damage * (MEDUSE.hitEvery / d.cooldown) * MEDUSE.hitShare;
      }
      if (dmg > 0) m.hp -= dmg;
      if (m.hp <= 0) {
        m.hp = 0; m.re = MEDUSE.respawn; m.rb = true; m.tg = 0;
        state.fx.push({ kind: 'mort', x1: m.x, y1: m.y, x2: m.x, y2: m.y, ttl: 14, humain: false });
        continue;
      }
    }

    // cible : le volant le plus proche du nid dans le rayon de garde (recherche toutes les 10 tics, ou si la cible a disparu)
    let target: Human | null = null;
    if (m.tg !== 0) { const t = state.humans.get(m.tg); if (t !== undefined && enAir(t) && Math.hypot(t.x - hx, t.y - hy) <= MEDUSE.guard) target = t; }
    if (target === null && (m.tg !== 0 || (state.tick + o.id) % 10 === 0)) {
      let best = MEDUSE.guard * MEDUSE.guard;
      for (const h of humans) {
        if (!enAir(h)) continue;
        const dx = h.x - hx, dy = h.y - hy, d2 = dx * dx + dy * dy;
        if (d2 < best) { best = d2; target = h; }
      }
    }
    m.tg = target === null ? 0 : target.id;

    // dérive : vers la cible (elle s'arrête à portée de filaments), sinon retour au nid
    const gx = target === null ? hx : target.x, gy = target === null ? hy : target.y;
    const dx = gx - m.x, dy = gy - m.y, d = Math.hypot(dx, dy);
    const stop = target === null ? 0.05 : MEDUSE.reach * 0.5;
    if (d > stop) {
      const step = Math.min(MEDUSE.speed / TPS, d - stop);
      m.x += (dx / d) * step; m.y += (dy / d) * step;
    }

    // filaments : tout volant à portée est ralenti et brûlé
    if (m.cd > 0) { m.cd--; continue; }
    const rr = MEDUSE.reach * MEDUSE.reach;
    const mult = state.evo.mods.organDamage;
    let touche = false;
    for (const h of humans) {
      if (!enAir(h)) continue;
      const ex = h.x - m.x, ey = h.y - m.y;
      if (ex * ex + ey * ey > rr) continue;
      h.hp -= MEDUSE.damage * mult;
      h.slow = Math.max(h.slow ?? 0, MEDUSE.slow);
      h.brule = Math.max(h.brule ?? 0, MEDUSE.burn.ticks);
      touche = true;
    }
    if (touche) { m.zap = MEDUSE.zapTicks; m.cd = MEDUSE.strike; } else m.cd = 3;
  }
}
