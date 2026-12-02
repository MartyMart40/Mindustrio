/**
 * INCIDENTS SURPRISE (sim-02) : un événement entre deux assauts (commando, convoi, largage)
 * programmé à la fin d'un assaut pour le milieu du répit.
 */
import { HUMANS, OUTPOST, WAVES } from '../content/content';
import { spawnHuman } from './combat';
import { rand } from './rng';
import { traitOf } from './scale';
import { terrainAt, nodeAt } from './world';
import type { Cost, GameState, Human, IncidentId, ItemId, Outpost } from './types';
import { NodeKind, Terrain, tkey } from './types';

const R = WAVES.incidents;

/** Sites debout d'où peut partir un convoi (bastions et forteresse), triés par id. */
function sites(state: GameState): Outpost[] {
  const out: Outpost[] = [];
  for (const o of state.outposts.values()) if (o.hp > 0 && (o.kind === 'bastion' || o.kind === 'forteresse')) out.push(o);
  return out.sort((a, b) => a.id - b.id);
}

function droppedAlive(state: GameState): number {
  let n = 0;
  for (const o of state.outposts.values()) if (o.dropped && o.hp > 0) n++;
  return n;
}

/** Bout de ligne relié le plus éloigné du cerveau, ou null. Parcours unique, au moment de l'incident. */
function lineEnd(state: GameState): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bd = -1;
  const bx = state.brain.x, by = state.brain.y;
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    const d = (s.x - bx) ** 2 + (s.y - by) ** 2;
    if (d > bd) { bd = d; best = { x: s.x, y: s.y }; }
  }
  return best;
}

function available(state: GameState, kind: IncidentId): boolean {
  switch (kind) {
    case 'commando': return lineEnd(state) !== null;
    case 'convoi': return sites(state).length >= 2;
    case 'largage': return state.outposts.size > 0 && droppedAlive(state) < R.largage.maxAlive;
  }
}

/** Programme (ou non) un incident pour le milieu du répit qui commence. n : numéro de l'assaut qui vient de finir. */
export function scheduleIncident(state: GameState, n: number): void {
  const w = state.waves;
  if (w.incident && w.incident.appear === undefined) w.incident = undefined;
  if (n < R.fromWave || w.incident) return;
  if (rand(state) >= R.chance) return;
  const kinds = (Object.keys(R.kinds) as IncidentId[]).filter((k) => R.kinds[k].fromWave <= n && available(state, k));
  if (kinds.length === 0) return;
  let total = 0;
  const wt = (k: IncidentId): number => R.kinds[k].weight * (k === 'commando' ? traitOf(state)?.commando ?? 1 : 1); // sim-08 : francs-tireurs
  for (const k of kinds) total += wt(k);
  let r = rand(state) * total;
  let kind = kinds[kinds.length - 1];
  for (const k of kinds) { r -= wt(k); if (r < 0) { kind = k; break; } }
  w.incident = { kind, at: state.tick + Math.floor(w.timer / 2), x: 0, y: 0 };
}

/** Répartit un butin sur n humains (le total est exact). */
function splitLoot(total: Cost, n: number, i: number): Cost {
  const out: Cost = {};
  for (const k of Object.keys(total) as ItemId[]) {
    const q = total[k] ?? 0;
    const v = Math.floor(q / n) + (i < q % n ? 1 : 0);
    if (v > 0) out[k] = v;
  }
  return out;
}

function fireCommando(state: GameState): { x: number; y: number } | null {
  const end = lineEnd(state);
  if (!end) return null;
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  let dx = end.x + 0.5 - bx, dy = end.y + 0.5 - by;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  const C = R.commando;
  const px = end.x + 0.5 + dx * C.dist, py = end.y + 0.5 + dy * C.dist;
  const scouts: 'eclaireur' | 'soldat' = HUMANS.eclaireur !== undefined ? 'eclaireur' : 'soldat';
  for (let i = 0; i < C.scouts; i++) spawnHuman(state, scouts, px + (rand(state) - 0.5) * 3, py + (rand(state) - 0.5) * 3);
  for (let i = 0; i < C.soldiers; i++) spawnHuman(state, 'soldat', px + (rand(state) - 0.5) * 3, py + (rand(state) - 0.5) * 3);
  return end;
}

function fireConvoi(state: GameState): { x: number; y: number } | null {
  const list = sites(state);
  if (list.length < 2) return null;
  const from = list[Math.floor(rand(state) * list.length)];
  const others = list.filter((o) => o !== from);
  const to = others[Math.floor(rand(state) * others.length)];
  const C = R.convoi;
  const n = C.walkers + C.soldiers;
  const dest = { x: to.x + 0.5, y: to.y + 0.5 };
  for (let i = 0; i < n; i++) {
    const h: Human = spawnHuman(state, i < C.walkers ? 'marcheur' : 'soldat',
      from.x + 0.5 + (rand(state) - 0.5) * 4, from.y + 0.5 + (rand(state) - 0.5) * 4);
    h.loot = splitLoot(C.loot, n, i);
    h.dest = dest;
    h.ttl = C.ttl;
  }
  return { x: from.x + 0.5, y: from.y + 0.5 };
}

/** Cherche une tuile de Sol libre, hors tapis, à minDist..maxDist du cerveau. */
function findDropTile(state: GameState): { x: number; y: number } | null {
  const L = R.largage;
  for (let t = 0; t < L.tries; t++) {
    const a = rand(state) * Math.PI * 2;
    const d = L.minDist + rand(state) * (L.maxDist - L.minDist);
    const x = Math.floor(state.brain.x + Math.cos(a) * d), y = Math.floor(state.brain.y + Math.sin(a) * d);
    if (terrainAt(state, x, y) !== Terrain.Sol) continue;
    const node = nodeAt(state, x, y);
    if (node && node.kind !== NodeKind.Aucun) continue;
    const k = tkey(x, y);
    if (state.tapis.has(k) || state.segments.has(k) || state.organAt.has(k)) continue;
    let taken = false;
    for (const o of state.outposts.values()) if (Math.abs(o.x - x) < 4 && Math.abs(o.y - y) < 4) { taken = true; break; }
    if (!taken) return { x, y };
  }
  return null;
}

/** Appelé à chaque tic de tickWaves : produit l'incident prévu, ou fait apparaître l'avant-poste largué. */
export function tickIncident(state: GameState): void {
  const w = state.waves;
  const inc = w.incident;
  if (!inc) return;
  if (inc.done) {
    if (inc.appear !== undefined && state.tick >= inc.appear) {
      inc.appear = undefined;
      const hp = R.largage.hp;
      const id = state.nextId++;
      state.outposts.set(id, { id, x: inc.x, y: inc.y, hp, maxHp: hp, cooldown: 0, spawnTimer: OUTPOST.patrolTicks, level: 1, kind: 'avant-poste', dropped: true });
    }
    return;
  }
  if (state.tick < inc.at) return;
  if (w.phase === 'assaut') { w.incident = undefined; return; }
  if (state.humans.size > R.maxHumans) return; // on attend que la place se libère (abandon au début de l'assaut)
  let at: { x: number; y: number } | null = null;
  switch (inc.kind) {
    case 'commando': at = fireCommando(state); break;
    case 'convoi': at = fireConvoi(state); break;
    case 'largage':
      if (droppedAlive(state) < R.largage.maxAlive) {
        at = findDropTile(state);
        if (at) inc.appear = state.tick + R.largage.delay;
      }
      break;
  }
  if (!at) { w.incident = undefined; return; }
  inc.done = true;
  inc.x = at.x; inc.y = at.y;
  state.events.push({ type: 'incident', kind: inc.kind, x: at.x, y: at.y });
}
