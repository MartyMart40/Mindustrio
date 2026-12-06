/**
 * ZEPPELIN-FORTERESSE : la chute de l'épave (la conduite du boss vivant est dans combat.ts, zeppelinStep).
 *
 * À sa mort, le Zeppelin ne disparaît pas : une épave embrasée tombe lentement en diagonale (state.chutesZep, lue par le rendu,
 * qui n'a besoin que du tic courant) puis s'écrase. L'impact blesse les humains tout près et pose des débris : des gisements
 * de fer ordinaires (nœuds de ressource) que les tentacules peuvent absorber, comme les fragments des météores.
 * Aucune part de hasard hors de rng.ts, tirée seulement à l'impact : le rejeu et la sauvegarde en pleine chute sont identiques.
 */
import { BOSS } from '../content/content';
import { rand } from './rng';
import { isBrainTile } from './tentacles';
import type { ChuteZep, GameState, Human } from './types';
import { NodeKind, Terrain, tkey } from './types';
import { getChunk, nodeAt, terrainAt } from './world';

const Z = BOSS.zeppelin;

/** Lance la chute de l'épave d'un Zeppelin détruit (en diagonale, le sens dépend de l'id). */
export function lancerChute(state: GameState, h: Human): void {
  const sx = h.id % 2 === 0 ? 1 : -1;
  const ang = Math.atan2(0.72, 0.7 * sx);
  const c: ChuteZep = {
    x0: h.x, y0: h.y, x1: h.x + Math.cos(ang) * Z.fallDist, y1: h.y + Math.sin(ang) * Z.fallDist,
    t0: state.tick, dur: Z.fall, ang, a0: Math.atan2(h.y - state.brain.y, h.x - state.brain.x) + Math.PI / 2,
  };
  (state.chutesZep ??= []).push(c);
  state.events.push({ type: 'zepChute', x: h.x, y: h.y });
}

/** Position de l'épave au tic donné : [x, y, avancement 0..1]. Pure, partagée avec le rendu. */
export function posChute(c: ChuteZep, tick: number): [number, number, number] {
  const u = Math.max(0, Math.min(1, (tick - c.t0) / c.dur));
  // elle prend de la vitesse en tombant
  const e = u * u * (0.35 + 0.65 * u);
  return [c.x0 + (c.x1 - c.x0) * e, c.y0 + (c.y1 - c.y0) * e, u];
}

/** Tuile où poser un débris : sol nu, sans tentacule, organe, cerveau ni ressource. */
function libre(state: GameState, x: number, y: number): boolean {
  if (terrainAt(state, x, y) !== Terrain.Sol || nodeAt(state, x, y) !== null) return false;
  const k = tkey(x, y);
  return !state.segments.has(k) && !state.organAt.has(k) && !isBrainTile(state, x, y);
}

function impact(state: GameState, c: ChuteZep): void {
  const x = c.x1, y = c.y1;
  state.events.push({ type: 'zepImpact', x, y });
  state.fx.push({ kind: 'flamme', x1: x, y1: y, x2: x, y2: y, ttl: 30, humain: true });
  // les humains tout près de l'impact sont fauchés
  for (const h of state.humans.values()) if (h.hp > 0 && Math.hypot(h.x - x, h.y - y) < 5 && h.type !== 'zeppelin') h.hp -= 400;
  // débris de fer
  let posees = 0;
  for (let essai = 0; essai < Z.debris * 4 && posees < Z.debris; essai++) {
    const a = rand(state) * Math.PI * 2, r = 1.5 + rand(state) * (Z.debrisR - 1.5);
    const tx = Math.floor(x + Math.cos(a) * r), ty = Math.floor(y + Math.sin(a) * r);
    if (!libre(state, tx, ty)) continue;
    const ch = getChunk(state, tx >> 5, ty >> 5);
    const i = ((ty & 31) << 5) | (tx & 31);
    ch.nodeKind[i] = NodeKind.GisementFer;
    ch.nodeAmount[i] = Z.debrisAmount;
    posees++;
  }
  if (posees > 0) state.dirty = true;
}

/** Fait avancer les épaves : celles qui touchent le sol s'écrasent. Ne fait rien (et ne coûte rien) sans épave. */
export function tickChutesZep(state: GameState): void {
  const l = state.chutesZep;
  if (l === undefined) return;
  for (let i = l.length - 1; i >= 0; i--) {
    const c = l[i];
    if (state.tick < c.t0 + c.dur) continue;
    l.splice(i, 1);
    impact(state, c);
  }
  if (l.length === 0) delete state.chutesZep;
}

/** Sauvegarde : écarte les épaves abîmées. */
export function assainirChutes(state: GameState): void {
  if (state.chutesZep === undefined) return;
  const l = (Array.isArray(state.chutesZep) ? state.chutesZep : []).filter((c) => c !== null && typeof c === 'object'
    && [c.x0, c.y0, c.x1, c.y1, c.t0, c.dur, c.ang, c.a0].every((v) => Number.isFinite(v)) && c.dur > 0);
  if (l.length === 0) delete state.chutesZep; else state.chutesZep = l;
}
