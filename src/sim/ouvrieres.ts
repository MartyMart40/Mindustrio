/**
 * NID D'OUVRIÈRES : un nid (organe 'ouvrieres') entretient quelques ouvrières ailées, non combattantes, qui soignent les organes
 * blessés, pressent les chantiers et referment les tentacules coupés (réglages : OUVRIERES dans content.ts).
 * Aucune part de hasard : tout vient de l'état (positions, tics, balayages dans un ordre fixe), donc le rejeu est identique.
 * Les ouvrières vivent dans Organ.ouv (sauvegardées avec l'organe) ; elles disparaissent avec leur nid.
 */
import { HUMANS, NID_RESERVE, ORGANS, OUVRIERES as OV, humanHitsAir } from '../content/content';
import { pay } from './stock';
import { denseOf } from './dense';
import { brainRadius, planGrowth, startGrowth } from './tentacles';
import type { GameState, Human, Organ, Ouvriere, Pt } from './types';
import { TPS, tkey } from './types';

/** tâches */
export const SOIN = 1, CHANTIER = 2, COUPURE = 3;
/** au plus ce nombre d'ouvrières du même nid sur la même cible de soin ou de chantier */
const PAR_CIBLE = 2;
/** ordre de préférence des tâches selon le rang de l'ouvrière : elles se répartissent d'elles-mêmes */
const ORDRES: number[][] = [[COUPURE, SOIN, CHANTIER], [SOIN, CHANTIER, COUPURE], [CHANTIER, SOIN, COUPURE]];
/** un chantier de moins de ce nombre de tics n'a pas besoin d'aide */
const CHANTIER_MIN = 20;
/** plans de reconnexion essayés au plus à chaque choix (le calcul du tracé coûte) */
const ESSAIS = 2;

/** Ouvrières vivantes d'un organe. */
export function ouvrieresVivantes(o: Organ): Ouvriere[] {
  return o.ouv === undefined ? [] : o.ouv.filter((w) => w.hp > 0);
}

/** Poids des ouvrières vivantes dans l'entretien du cerveau (en créatures). */
export function ouvriereCharge(state: GameState): number {
  let n = 0;
  for (const o of state.organs.values()) if (ORGANS[o.type].ouvrieres === true && o.ouv !== undefined) for (const w of o.ouv) if (w.hp > 0) n++;
  return n * OV.upkeep;
}

/** Vrai si un humain vivant est à moins de `r` tuiles de (x, y). */
export function humainProche(humans: readonly Human[], x: number, y: number, r: number): boolean {
  const r2 = r * r;
  for (const h of humans) {
    if (h.hp <= 0) continue;
    const dx = h.x - x, dy = h.y - y;
    if (dx * dx + dy * dy < r2) return true;
  }
  return false;
}

function nouvelle(hx: number, hy: number, rang: number): Ouvriere {
  return { x: hx, y: hy, hp: 0, m: 0, k: 0, c: 0, tx: hx, ty: hy, t: 0, re: OV.first * (rang + 1) };
}

/** Le point de départ d'une pousse qui rejoindrait le segment coupé (gx, gy) : segment relié le plus proche, ou le cerveau. */
function pont(state: GameState, gx: number, gy: number): Pt | null {
  let best: Pt | null = null, bd = Infinity;
  const r = OV.bridge;
  const segIx = denseOf(state.segments);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d >= bd || d === 0) continue;
      const s = segIx.get(gx + dx, gy + dy);
      if (s !== undefined && s.connected) { bd = d; best = { x: s.x, y: s.y }; }
    }
  }
  const b = state.brain, rb = brainRadius(state);
  const db = Math.max(Math.abs(gx - b.x) - rb, 0) + Math.max(Math.abs(gy - b.y) - rb, 0);
  if (db < bd && db <= r) best = { x: b.x, y: b.y };
  return best;
}

/** Compte les ouvrières du nid (autres que `moi`) déjà parties sur cette cible. */
function reservee(ws: Ouvriere[], moi: Ouvriere, k: number, c: number): number {
  let n = 0;
  for (const w of ws) if (w !== moi && w.hp > 0 && w.k === k && w.c === c && w.m !== 0 && w.m !== 3) n++;
  return n;
}

/** Une autre ouvrière du nid travaille-t-elle déjà sur une coupure voisine (même branche, en général) ? */
function coupureVoisine(ws: Ouvriere[], moi: Ouvriere, x: number, y: number): boolean {
  for (const w of ws) {
    if (w === moi || w.hp <= 0 || w.k !== COUPURE || w.m === 0 || w.m === 3) continue;
    if (Math.abs(w.tx - x) <= OV.bridge + 2 && Math.abs(w.ty - y) <= OV.bridge + 2) return true;
  }
  return false;
}

/** Choisit une tâche pour l'ouvrière `w` (rang `i`) : renvoie vrai et la note dans `w`. */
function choisir(state: GameState, o: Organ, ws: Ouvriere[], w: Ouvriere, i: number, humans: readonly Human[]): boolean {
  const hx = o.x + 0.5, hy = o.y + 0.5;
  const r2 = OV.radius * OV.radius;
  const dans = (x: number, y: number): boolean => (x - hx) * (x - hx) + (y - hy) * (y - hy) <= r2;
  for (const kind of ORDRES[i % ORDRES.length]) {
    if (kind === SOIN || kind === CHANTIER) {
      if (kind === SOIN && state.stock.biomasse < OV.reserve) continue;
      let best: Organ | null = null, score = -Infinity;
      for (const t of state.organs.values()) {
        if (!t.connected || !dans(t.x + 0.5, t.y + 0.5)) continue;
        if (kind === SOIN ? t.building > 0 || t.hp >= t.maxHp * OV.healBelow : t.building < CHANTIER_MIN) continue;
        if (reservee(ws, w, kind, t.id) >= PAR_CIBLE) continue;
        if (humainProche(humans, t.x + 0.5, t.y + 0.5, OV.danger)) continue;
        const sc = kind === SOIN ? 1 - t.hp / t.maxHp : t.building;
        if (sc > score) { score = sc; best = t; }
      }
      if (best !== null) { w.k = kind; w.c = best.id; w.tx = best.x + 0.5; w.ty = best.y + 0.5; w.t = 0; w.m = 1; return true; }
    } else {
      if (state.stock.biomasse - NID_RESERVE < 1) continue;
      const r = Math.floor(OV.radius);
      const cx = Math.floor(hx), cy = Math.floor(hy);
      const cuts: { k: number; x: number; y: number; d: number }[] = [];
      const segIx = denseOf(state.segments);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const s = segIx.get(cx + dx, cy + dy);
          if (s === undefined || s.connected) continue;
          const k = tkey(cx + dx, cy + dy);
          if (!dans(s.x + 0.5, s.y + 0.5)) continue;
          if (o.avoid !== undefined && (o.avoid[k] ?? 0) > state.tick) continue;
          cuts.push({ k, x: s.x, y: s.y, d: dx * dx + dy * dy });
        }
      }
      if (cuts.length === 0) continue;
      cuts.sort((a, b) => a.d - b.d || a.k - b.k);
      let essais = 0;
      for (const c of cuts) {
        if (coupureVoisine(ws, w, c.x + 0.5, c.y + 0.5)) continue;
        if (humainProche(humans, c.x + 0.5, c.y + 0.5, OV.danger)) continue;
        if (essais++ >= ESSAIS) break;
        const p = pont(state, c.x, c.y);
        let ok = false;
        if (p !== null) {
          const plan = planGrowth(state, p, { x: c.x, y: c.y });
          ok = plan.joinKind === 'reconnecte' && plan.path.length <= OV.bridge && (plan.ok || plan.reason === 'Pas assez de biomasse.');
        }
        if (!ok) { (o.avoid ??= {})[c.k] = state.tick + OV.retryTicks; continue; }
        w.k = COUPURE; w.c = c.k; w.tx = c.x + 0.5; w.ty = c.y + 0.5; w.t = 0; w.m = 1;
        return true;
      }
    }
  }
  return false;
}

/** La cible de l'ouvrière est-elle toujours à servir ? */
function cibleValide(state: GameState, w: Ouvriere): boolean {
  if (w.k === COUPURE) {
    const s = state.segments.get(w.c);
    return s !== undefined && !s.connected;
  }
  const t = state.organs.get(w.c);
  if (t === undefined || !t.connected) return false;
  return w.k === SOIN ? t.building === 0 && t.hp < t.maxHp : t.building > 1;
}

function voler(w: Ouvriere, gx: number, gy: number, stop: number): boolean {
  const dx = gx - w.x, dy = gy - w.y, d = Math.hypot(dx, dy);
  if (d <= stop) return true;
  const step = Math.min(OV.speed / TPS, d - stop);
  w.x += (dx / d) * step; w.y += (dy / d) * step;
  return d - step <= stop + 1e-9;
}

/** Referme la coupure visée si c'est encore possible. Renvoie vrai si une pousse est lancée. */
function refermer(state: GameState, o: Organ, w: Ouvriere): boolean {
  for (const job of state.growth) if (job.owner === o.id) return false; // une pousse de ce nid est déjà en route
  const s = state.segments.get(w.c);
  if (s === undefined || s.connected) return false;
  const p = pont(state, s.x, s.y);
  if (p === null) { (o.avoid ??= {})[w.c] = state.tick + OV.retryTicks; return false; }
  const plan = planGrowth(state, p, { x: s.x, y: s.y });
  if (plan.joinKind !== 'reconnecte' || plan.path.length > OV.bridge || (!plan.ok && plan.reason !== 'Pas assez de biomasse.')) {
    (o.avoid ??= {})[w.c] = state.tick + OV.retryTicks;
    return false;
  }
  if (!plan.ok || state.stock.biomasse - plan.cost < NID_RESERVE) return false; // on attend la biomasse
  return startGrowth(state, p, { x: s.x, y: s.y }, o.id, false).ok;
}

/** Fait avancer toutes les ouvrières d'un tic. `humans` : les humains en vie au début du tic. */
export function tickOuvrieres(state: GameState, humans: readonly Human[]): void {
  for (const o of state.organs.values()) {
    if (ORGANS[o.type].ouvrieres !== true || o.building !== 0 || !o.connected) continue;
    const hx = o.x + 0.5, hy = o.y + 0.5;
    const ws = o.ouv ??= Array.from({ length: OV.count }, (_, i) => nouvelle(hx, hy, i));
    const heal = (OV.heal * (state.evo.mods.nidHeal ?? 1)) / TPS;
    let periln = -1; // danger au nid (même réponse pour toutes ses ouvrières au repos, les humains ne bougent pas ici)
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (w.hp <= 0) {
        // le nid couve la suivante : la première couvée est offerte, les suivantes coûtent un peu de biomasse
        if (w.re > 0) { w.re--; continue; }
        if (w.rb === true) {
          if (!pay(state, OV.rebirth)) continue;
        }
        w.hp = OV.hp; w.x = hx; w.y = hy; w.m = 0; w.k = 0; w.t = 0; delete w.rb;
        continue;
      }

      // tir de ceux qui touchent l'air : toutes les hitEvery tics, une part de leur cadence
      if (humans.length > 0 && (state.tick + o.id + i) % OV.hitEvery === 0) {
        let dmg = 0;
        for (const h of humans) {
          if (h.hp <= 0) continue;
          const d = HUMANS[h.type];
          if (!d.damage || !d.cooldown || !humanHitsAir(d)) continue;
          const rr = Math.min(d.range, OV.hitReach);
          const dx = h.x - w.x, dy = h.y - w.y;
          if (dx * dx + dy * dy > rr * rr) continue;
          dmg += d.damage * (OV.hitEvery / d.cooldown) * OV.hitShare;
        }
        if (dmg > 0) w.hp -= dmg;
        if (w.hp <= 0) {
          w.hp = 0; w.re = OV.respawn; w.rb = true; w.m = 0; w.k = 0;
          state.fx.push({ kind: 'mort', x1: w.x, y1: w.y, x2: w.x, y2: w.y, ttl: 10, humain: false });
          continue;
        }
      }

      if (w.m === 0) {
        w.x = hx; w.y = hy;
        if (humans.length > 0) {
          if (periln < 0) periln = humainProche(humans, hx, hy, OV.danger) ? 1 : 0;
          if (periln === 1) continue;
        }
        if ((state.tick + o.id * 3 + i * 4) % 10 !== 0) continue;
        choisir(state, o, ws, w, i, humans);
        continue;
      }
      if (w.m === 3) {
        if (voler(w, hx, hy, 0.05)) { w.m = 0; w.k = 0; w.t = 0; }
        continue;
      }
      // en route (1) ou au travail (2) : la fuite et la cible qui disparaît ramènent au nid
      if (humans.length > 0 && (humainProche(humans, w.x, w.y, OV.danger) || humainProche(humans, w.tx, w.ty, OV.danger))) { w.m = 3; continue; }
      if (!cibleValide(state, w)) { w.m = 3; continue; }
      if (w.m === 1) {
        if (voler(w, w.tx, w.ty, 0.4)) w.m = 2;
        continue;
      }
      if (w.k === SOIN) {
        const t = state.organs.get(w.c) as Organ;
        if (state.stock.biomasse - heal * OV.healCost < OV.reserve) { w.m = 3; continue; }
        const dh = Math.min(heal, t.maxHp - t.hp);
        state.stock.biomasse -= dh * OV.healCost;
        t.hp += dh;
      } else if (w.k === CHANTIER) {
        const t = state.organs.get(w.c) as Organ;
        w.t += OV.build;
        const n = Math.floor(w.t);
        w.t -= n;
        // jamais jusqu'à zéro : c'est tickOrgans qui achève la pousse (tapis du spawner, éclosion du cocon)
        t.building = Math.max(1, t.building - n);
      } else if (++w.t >= OV.seal) {
        refermer(state, o, w);
        w.m = 3; w.t = 0;
      }
    }
  }
}
