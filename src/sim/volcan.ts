/**
 * VOLCAN (planètes 11, 22...) : ce que la lave, la chaleur, les fumerolles et l'éruption font à la partie.
 *
 * Le terrain (coulées de lave, champs d'obsidienne, position des fumerolles) vient de la génération (world.ts) ; ici vivent
 * les effets, tous déterministes (aucun hasard hors des bombes de l'éruption, tirées avec rng.ts) :
 *  - brûlure : les humains à pied et les tentacules sur une tuile voisine de la lave perdent quelques pv (toutes les
 *    VOLCAN.brulure.ecart tics) ;
 *  - Chaleur (règle du biome) : un organe à moins de VOLCAN.chaleur.rayon tuiles de la lave produit plus (mycélium,
 *    digesteurs, glandes) mais perd lentement des pv ;
 *  - fumerolles : un geyser jaillit toutes les `periode` tics (phase propre à chaque geyser, donc lue sur le tic seul) et
 *    blesse en zone ; le rendu lit le même état pour l'annoncer 1 s avant ;
 *  - éruption : les bombes de lave de l'épisode météo, tirées au début et gardées dans state.weather.bombes.
 * Rien n'est calculé hors volcan : tickVolcan sort tout de suite sur les autres biomes.
 */
import { ERUPTION, ORGANS, VOLCAN, HUMANS } from '../content/content';
import { damageOrgan, myceliumYield } from './organs';
import { rand, randInt } from './rng';
import { biomeRules } from './scale';
import { deliver } from './stock';
import { damageSegment, isBrainTile } from './tentacles';
import type { GameState, ImpactMeteore } from './types';
import { CHUNK, TPS, Terrain, tkey } from './types';
import { fumerollesDuMorceau, terrainAt } from './world';
import type { Fumerolle } from './world';

// ------------------------------------------------------------ fumerolles : phase lue sur le tic
export type PhaseFumerolle = 'repos' | 'alerte' | 'jet';
export interface EtatFumerolle { phase: PhaseFumerolle; /** avancement dans la phase, 0 à 1 */ p: number }
const ETAT: EtatFumerolle = { phase: 'repos', p: 0 };

/** État d'une fumerolle au tic donné. Objet partagé (aucune allocation) : le lire tout de suite. */
export function etatFumerolle(f: Fumerolle, tick: number): EtatFumerolle {
  const t = (tick + f.decalage) % f.periode;
  const A = VOLCAN.fumerolle.alerte, J = VOLCAN.fumerolle.jet;
  if (t < J) { ETAT.phase = 'jet'; ETAT.p = t / J; }
  else if (t >= f.periode - A) { ETAT.phase = 'alerte'; ETAT.p = (t - (f.periode - A)) / A; }
  else { ETAT.phase = 'repos'; ETAT.p = 0; }
  return ETAT;
}

// ------------------------------------------------------------ zones de lave des morceaux chargés
interface Zones { cx: number; cy: number; /** tuiles de sol voisines de la lave (clés de tuile) */ bord: number[]; /** tuiles à moins de `rayon` de la lave */ chaud: number[] }
const zonesMemo = new Map<string, Zones | null>();
let chargees: { chunks: GameState['chunks']; taille: number; planete: number; seed: number; liste: Zones[] } | null = null;

/** Zones de lave du morceau (null : pas de lave dans ou près du morceau). Pur (graine + planète), mémorisé. */
function zonesDuMorceau(state: GameState, cx: number, cy: number): Zones | null {
  const key = state.seed + ':' + state.planet + ':' + cx + ',' + cy;
  const memo = zonesMemo.get(key);
  if (memo !== undefined) return memo;
  const R = VOLCAN.chaleur.rayon, M = R + 1;
  const ox = cx * CHUNK, oy = cy * CHUNK, W = CHUNK + 2 * M;
  const lave = new Uint8Array(W * W);
  let any = false;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    if (terrainAt(state, ox + i - M, oy + j - M) === Terrain.Lave) { lave[j * W + i] = 1; any = true; }
  }
  let z: Zones | null = null;
  if (any) {
    const bord: number[] = [], chaud: number[] = [];
    for (let ly = 0; ly < CHUNK; ly++) for (let lx = 0; lx < CHUNK; lx++) {
      const i = lx + M, j = ly + M;
      if (lave[j * W + i] === 1) continue;
      let proche = false, voisin = false;
      for (let dy = -R; dy <= R && !voisin; dy++) for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > R * R + 1 || lave[(j + dy) * W + i + dx] === 0) continue;
        proche = true;
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) { voisin = true; break; }
      }
      const k = tkey(ox + lx, oy + ly);
      if (voisin) bord.push(k);
      if (proche) chaud.push(k);
    }
    z = { cx, cy, bord, chaud };
  }
  if (zonesMemo.size > 800) zonesMemo.clear();
  zonesMemo.set(key, z);
  return z;
}

/** Zones des morceaux chargés qui touchent de la lave (recalculées quand le nombre de morceaux change). */
function zonesChargees(state: GameState): Zones[] {
  const c = chargees;
  if (c !== null && c.chunks === state.chunks && c.taille === state.chunks.size && c.planete === state.planet && c.seed === state.seed) return c.liste;
  const liste: Zones[] = [];
  for (const k of state.chunks.keys()) {
    const v = k.indexOf(',');
    const z = zonesDuMorceau(state, Number(k.slice(0, v)), Number(k.slice(v + 1)));
    if (z !== null) liste.push(z);
  }
  chargees = { chunks: state.chunks, taille: state.chunks.size, planete: state.planet, seed: state.seed, liste };
  return liste;
}

/** Vrai si une tuile voisine (huit directions) de (x, y) est de la lave. */
export function bordeLave(state: GameState, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx !== 0 || dy !== 0) && terrainAt(state, x + dx, y + dy) === Terrain.Lave) return true;
  }
  return false;
}

// ------------------------------------------------------------ fumerolles chargées
let ventsCharges: { chunks: GameState['chunks']; taille: number; planete: number; seed: number; liste: Fumerolle[] } | null = null;
/** Fumerolles des morceaux chargés. */
export function fumerollesChargees(state: GameState): readonly Fumerolle[] {
  const c = ventsCharges;
  if (c !== null && c.chunks === state.chunks && c.taille === state.chunks.size && c.planete === state.planet && c.seed === state.seed) return c.liste;
  const liste: Fumerolle[] = [];
  for (const k of state.chunks.keys()) {
    const v = k.indexOf(',');
    for (const f of fumerollesDuMorceau(state.seed, state.planet, Number(k.slice(0, v)), Number(k.slice(v + 1)))) liste.push(f);
  }
  ventsCharges = { chunks: state.chunks, taille: state.chunks.size, planete: state.planet, seed: state.seed, liste };
  return liste;
}

/** Jaillissement d'une fumerolle : dégâts en zone légers. */
function jaillit(state: GameState, f: Fumerolle): void {
  const F = VOLCAN.fumerolle, R = F.rayon, R2 = R * R;
  const px = f.x + 0.5, py = f.y + 0.5;
  for (const h of state.humans.values()) {
    if (h.hp <= 0 || HUMANS[h.type].flying) continue;
    const dx = h.x - px, dy = h.y - py;
    if (dx * dx + dy * dy <= R2) h.hp -= F.humain;
  }
  for (const c of state.creatures.values()) {
    const dx = c.x - px, dy = c.y - py;
    if (c.hp > 0 && c.perche !== true && dx * dx + dy * dy <= R2) c.hp -= F.creature; // la noctule endormie est à l’abri sous son perchoir
  }
  const vus = new Set<number>();
  const n = Math.ceil(R);
  for (let ty = f.y - n; ty <= f.y + n; ty++) for (let tx = f.x - n; tx <= f.x + n; tx++) {
    const dx = tx + 0.5 - px, dy = ty + 0.5 - py;
    if (dx * dx + dy * dy > R2) continue;
    const k = tkey(tx, ty);
    const oid = state.organAt.get(k);
    if (oid !== undefined && !vus.has(oid)) {
      vus.add(oid);
      const o = state.organs.get(oid);
      if (o !== undefined && o.hp > 0) damageOrgan(state, oid, o.maxHp * F.organe);
    }
    const s = state.segments.get(k);
    if (s !== undefined && s.aerien !== true) brule(state, k, F.segment);
  }
  state.events.push({ type: 'fumerolle', x: px, y: py });
}

/** Retire des pv à un segment sans réveiller l'alarme des créatures (la lave n'est pas un humain) ; le coupe s'il tombe à 0. */
function brule(state: GameState, key: number, dmg: number): void {
  const s = state.segments.get(key);
  if (s === undefined) return;
  s.hp -= dmg;
  if (s.hp <= 0) damageSegment(state, key, 0);
}

// ------------------------------------------------------------ éruption : bombes de lave
function tirePoint(state: GameState, deja: readonly ImpactMeteore[]): { x: number; y: number } | null {
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  for (let essai = 0; essai < 20; essai++) {
    const a = rand(state) * Math.PI * 2;
    const d = ERUPTION.zoneMin + rand(state) * (ERUPTION.zone - ERUPTION.zoneMin);
    const x = Math.floor(bx + Math.cos(a) * d), y = Math.floor(by + Math.sin(a) * d);
    if (terrainAt(state, x, y) !== Terrain.Sol || isBrainTile(state, x, y)) continue;
    let proche = false;
    for (const im of deja) if (Math.hypot(im.x - x - 0.5, im.y - y - 0.5) < 5) { proche = true; break; }
    if (proche) continue;
    return { x: x + 0.5, y: y + 0.5 };
  }
  return null;
}

/** Tire les bombes de l'épisode qui vient de commencer (jusqu'au tic `fin`). */
function planBombes(state: GameState, w: NonNullable<GameState['weather']>): void {
  const n = randInt(state, ERUPTION.n.min, ERUPTION.n.max);
  const debut = state.tick + ERUPTION.ombre;
  const slot = Math.max(1, (w.until - debut - TPS) / n);
  const pts: ImpactMeteore[] = [];
  for (let i = 0; i < n; i++) {
    const p = tirePoint(state, pts);
    if (p === null) continue;
    const at = debut + Math.round(i * slot + rand(state) * slot * 0.7);
    pts.push({ x: p.x, y: p.y, at, near: false, done: false, ang: -Math.PI / 2 + (rand(state) - 0.5) * 1.2 });
  }
  pts.sort((a, b) => a.at - b.at);
  w.bombes = pts;
  w.bombesFin = w.until;
}

/** Une bombe tombe : souffle en zone (organes, tentacules, humains, bastions, créatures). */
function impact(state: GameState, im: ImpactMeteore): void {
  const R = ERUPTION.rayon;
  const x = im.x, y = im.y;
  const fall = (d: number): number => 1 - 0.5 * Math.min(1, d / R);
  const vus = new Set<number>();
  const n = Math.ceil(R);
  const fx0 = Math.floor(x), fy0 = Math.floor(y);
  for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
    for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d > R) continue;
      const k = tkey(tx, ty);
      const oid = state.organAt.get(k);
      if (oid !== undefined && !vus.has(oid)) {
        vus.add(oid);
        const o = state.organs.get(oid);
        if (o !== undefined && o.hp > 0) damageOrgan(state, oid, o.maxHp * ERUPTION.organe * fall(d));
      }
      if (state.segments.has(k)) damageSegment(state, k, ERUPTION.segment * fall(d));
    }
  }
  for (const h of state.humans.values()) {
    const d = Math.hypot(h.x - x, h.y - y);
    if (h.hp > 0 && d <= R) h.hp -= ERUPTION.humain * fall(d);
  }
  for (const c of state.creatures.values()) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (c.hp > 0 && c.perche !== true && d <= R) c.hp -= ERUPTION.creature * fall(d); // la noctule endormie est à l’abri sous son perchoir
  }
  for (const p of state.outposts.values()) {
    const d = Math.hypot(p.x + 0.5 - x, p.y + 0.5 - y);
    if (p.hp > 0 && d <= R + 1.5 && !p.shielded) p.hp -= p.maxHp * ERUPTION.poste * fall(Math.min(d, R));
  }
  im.done = true;
  state.events.push({ type: 'bombeLave', x, y });
}

// ------------------------------------------------------------ boucle
/** Appelé à chaque tic, après la météo. Sort tout de suite hors d'un biome à lave. */
export function tickVolcan(state: GameState): void {
  const r = biomeRules(state);
  if (r.lave !== true) return;
  const tick = state.tick;

  // fumerolles : un jaillissement quand la phase repasse à zéro
  const vents = fumerollesChargees(state);
  for (let i = 0; i < vents.length; i++) {
    const f = vents[i];
    if ((tick + f.decalage) % f.periode === 0) jaillit(state, f);
  }

  // éruption : tirage des bombes au début de l'épisode, puis impacts
  const w = state.weather;
  if (w !== undefined && w.kind === 'eruption') {
    if (tick < w.until && w.bombesFin !== w.until) planBombes(state, w);
    const b = w.bombes;
    if (b !== undefined) for (const im of b) if (!im.done && tick >= im.at) impact(state, im);
  }

  // brûlure : humains à pied et tentacules le long de la lave
  if (tick % VOLCAN.brulure.ecart === 0) {
    for (const h of state.humans.values()) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      if (bordeLave(state, Math.floor(h.x), Math.floor(h.y))) h.hp -= VOLCAN.brulure.humain;
    }
    const zones = zonesChargees(state);
    for (let i = 0; i < zones.length; i++) {
      const bord = zones[i].bord;
      for (let j = 0; j < bord.length; j++) {
        const s = state.segments.get(bord[j]);
        if (s !== undefined && s.aerien !== true) brule(state, bord[j], VOLCAN.brulure.segment);
      }
    }
  }

  // Chaleur : une fois par seconde, les organes près de la lave produisent plus et perdent des pv
  if (r.chaleur === true && tick % TPS === 0 && state.organs.size > 0) {
    const zones = zonesChargees(state);
    const bonus = VOLCAN.chaleur.prod - 1;
    const vus = new Set<number>();
    for (let i = 0; i < zones.length; i++) {
      const chaud = zones[i].chaud;
      for (let j = 0; j < chaud.length; j++) {
        const oid = state.organAt.get(chaud[j]);
        if (oid === undefined || vus.has(oid)) continue;
        vus.add(oid);
        const o = state.organs.get(oid);
        if (o === undefined || o.hp <= 0) continue;
        if (o.connected && o.building <= 0) {
          if (o.type === 'mycelium') deliver(state, 'biomasse', bonus * myceliumYield(1) * (state.evo.mods.fungus ?? 1) * (r.fungus ?? 1));
          else if (ORGANS[o.type].maxRate !== undefined) {
            const max = ORGANS[o.type].maxRate as number;
            const rate = Math.max(0, Math.min(max, o.rate ?? max));
            if (rate > 0) o.cooldown += bonus * rate * state.evo.mods.plantRate;
          }
        }
        damageOrgan(state, oid, VOLCAN.chaleur.pv);
      }
    }
  }
}
