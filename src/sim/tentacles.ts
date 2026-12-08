/**
 * TENTACULES : tracé, pousse, enracinement, absorption, circulation des paquets,
 * grossissement, coupures, tapis vivant.
 *
 * Le réseau est un arbre enraciné au cerveau. Un cache (hors sauvegarde) garde
 * l'ordre de parcours « parent avant enfant » des segments reliés ; il est
 * complété au fil de la pousse et reconstruit après une coupe ou un retrait.
 */
import { tapisChanged } from './tapisVersion';
import { denseOf } from './dense';
import { ANNULATION, ARCHE, SCAR_MAX, BRAIN, HEALING, NODES, ORGANS, OVERDRIVE, TENTACLE } from '../content/content';
import { invalidatePath } from './path';
import { rand } from './rng';
import { biomeRules } from './scale';
import { weatherMult } from './weather';
import { overdriveOn } from './evolution';
import { arbreChocPousse } from './arbre';
import { archeAncre, estNoyauArche, racineAncree, racinesArche } from './arche';
import { canAfford, deliver, gain, pay } from './stock';
import type { ArcheEtat, CmdResult, Cost, GameState, GrowthJob, GrowthPlan, ItemId, Organ, Pt, Segment } from './types';
import { NodeKind, Terrain, TPS, tkey, tkeyX, tkeyY } from './types';
import { ensureArea, nodeAt, takeFromNode, terrainAt } from './world';

// ---------------------------------------------------------------- cache dérivé
interface Cache {
  /** taille attendue de state.segments : si elle diffère, le cache est périmé. */
  n: number;
  /** segments reliés, parent toujours avant ses enfants. */
  order: Segment[];
  /** enfants reliés de order[i], ou null. */
  kids: (Segment[] | null)[];
  /** clé de tuile -> indice dans order. */
  index: Map<number, number>;
  /** segments dont le parent est le cerveau. */
  roots: Segment[];
  /** segments coupés du cerveau, qui dépérissent. */
  orphans: Segment[];
  /** vrai si une pousse vient de se poser sous des orphelins : reconstruction complète en fin de pousse. */
  reattach?: boolean;
  /** nombre de segments reliés (ou le cerveau) qui couvrent chaque tuile de tapis. */
  cover: Map<number, number>;
  /** segments qui viennent de perdre le lien au cerveau, pas encore retirés du cache. */
  lost: Segment[];
}
const caches = new WeakMap<GameState, Cache>();

function disc(radius: number): number[] {
  const out: number[] = [];
  const r = Math.ceil(radius);
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      if (dx * dx + dy * dy <= radius * radius) out.push(dx * 65536 + dy);
    }
  }
  return out;
}
/** Décalages de clé des tuiles de tapis autour d'un segment / du cerveau (selon son stade). */
const TAPIS_OFFSETS = disc(TENTACLE.tapisRadius);
/** sim-03 : décalages du tapis selon mods.tapisRadius (Mycose) ; table pure par rayon. */
const TAPIS_BY_EXTRA: number[][] = [TAPIS_OFFSETS];
function tapisOffsets(state: GameState): number[] {
  const extra = Math.max(0, Math.round(state.evo.mods.tapisRadius ?? 0));
  if (extra === 0) return TAPIS_OFFSETS;
  return TAPIS_BY_EXTRA[extra] ??= disc(TENTACLE.tapisRadius + extra);
}
const BRAIN_OFFSETS = BRAIN.sizes.map((z) => disc(z.tapis));
/** Décalages du tapis vivant de l'Arche volante (voir arche.ts). */
const ARCHE_OFFSETS = disc(ARCHE.rayon);

/** Plafond du débit du cerveau en paquets par minute (infini tant que BRAIN.sizes[].intake est neutre). */
export function intakeCap(state: GameState): number {
  const cap = brainSize(state).intake * Math.max(0, state.evo.mods.intake ?? 1);
  return cap;
}
/** Le cerveau peut-il avaler un paquet de plus ? Sans plafond : toujours, sans rien compter. */
function takeIntake(state: GameState, cap: number): boolean {
  if (cap === Infinity) return true;
  const credit = state.intake ?? 0;
  if (credit < 1) return false;
  state.intake = credit - 1;
  return true;
}

/** Taille du cerveau à son stade courant (voir BRAIN.sizes). */
function brainSize(state: GameState): (typeof BRAIN.sizes)[number] {
  return BRAIN.sizes[state.evo.stage] ?? BRAIN.sizes[1];
}
/** Rayon du cerveau en tuiles (1 = 3x3). */
export function brainRadius(state: GameState): number {
  return state.brain.r ?? 1;
}
/** Nombre maximal de tentacules qui peuvent partir directement du cerveau à ce stade. */
export function maxRoots(state: GameState): number {
  return brainSize(state).roots + Math.round(state.evo.mods.roots);
}
/** Tentacules qui partent du cerveau : segments racines, plus les pousses qui n'ont pas encore leur premier segment. */
export function rootCount(state: GameState): number {
  let n = 0;
  for (const s of state.segments.values()) if (s.parent === -1 && s.ancre !== true) n++;
  for (const job of state.growth) if (job.fromKey === -1 && job.index === 0 && job.ancre !== true) n++;
  return n;
}

/** Vrai si (x,y) fait partie des tuiles du cerveau-mère. */
export function isBrainTile(state: GameState, x: number, y: number): boolean {
  const r = state.brain.r ?? 1;
  return Math.abs(x - state.brain.x) <= r && Math.abs(y - state.brain.y) <= r;
}

// ---------------------------------------------------------------- tracé
/** Vrai si un tentacule peut occuper la tuile. */
function passable(state: GameState, x: number, y: number, reserved: Set<number> | null): boolean {
  if (isBrainTile(state, x, y)) return false;
  if (state.arche !== undefined && estNoyauArche(state, x, y)) return false; // le noyau de l'Arche volante occupe sa tuile
  const k = tkey(x, y);
  if (state.segments.has(k) || state.organAt.has(k)) return false;
  if (reserved !== null && reserved.has(k)) return false;
  const t = terrainAt(state, x, y);
  if (t === Terrain.Roche) return state.evo.crossRock;
  if (t === Terrain.Eau) return state.evo.crossWater;
  if (t === Terrain.Lave) return false; // volcan : la lave ne se traverse jamais (seul le Pont aérien passe au-dessus)
  return true;
}

function reservedTiles(state: GameState): Set<number> | null {
  if (state.growth.length === 0) return null;
  const set = new Set<number>();
  for (const job of state.growth) {
    for (let i = job.index; i < job.path.length; i++) set.add(tkey(job.path[i].x, job.path[i].y));
  }
  return set;
}

/** Nombre maximal de tuiles explorées par un tracé. */
const MAX_EXPAND = 6000;
const DIRS = [1, 0, -1, 0, 0, 1, 0, -1];

function tileCost(state: GameState, tiles: number): number {
  return tiles * (TENTACLE.cost.biomasse ?? 0) * state.evo.mods.growthCost;
}

/**
 * Aperçu PUR (ne modifie rien) d'un tracé de `from` à `to`.
 * `from` doit être une tuile du cerveau ou un segment relié existant.
 * Le chemin évite ce qui est infranchissable et s'arrête au besoin avant `to`.
 */
export function planGrowth(state: GameState, from: Pt, to: Pt): GrowthPlan {
  const fx = Math.floor(from.x), fy = Math.floor(from.y);
  const tx = Math.floor(to.x), ty = Math.floor(to.y);

  // sources : toutes les tuiles du cerveau, ou le segment d'origine
  const sources: number[] = [];
  const fromBrain = isBrainTile(state, fx, fy);
  const fromAncre = !fromBrain && state.arche !== undefined && estNoyauArche(state, fx, fy);
  if (fromAncre) {
    // l'Arche volante est un second cerveau : le pourtour de son noyau suffit
    const a = archeAncre(state) as ArcheEtat, r = ARCHE.noyau;
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r) sources.push(tkey(a.gx + dx, a.gy + dy));
      }
    }
  } else if (fromBrain) {
    // le pourtour du cerveau suffit : l'intérieur n'a pas de voisin libre
    const r = brainRadius(state);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r) sources.push(tkey(state.brain.x + dx, state.brain.y + dy));
      }
    }
  } else {
    const seg = state.segments.get(tkey(fx, fy));
    if (!seg || !seg.connected) {
      return { ok: false, reason: 'Il faut partir du cerveau ou d’un tentacule relié.', path: [], cost: 0 };
    }
    sources.push(tkey(fx, fy));
  }

  // viser un segment existant, c'est vouloir s'y joindre : le tracé s'arrête à côté de lui
  const targetKey = tkey(tx, ty);
  if (fromAncre && state.segments.has(targetKey)) {
    return { ok: false, reason: 'Le cordon de l’Arche ne se greffe pas sur un tentacule existant : vise une tuile libre.', path: [], cost: 0 };
  }
  const joining = state.segments.has(targetKey) && (fromBrain || targetKey !== tkey(fx, fy));
  if (joining) {
    for (const k of sources) {
      if (Math.abs(tkeyX(k) - tx) + Math.abs(tkeyY(k) - ty) === 1) return finishJoin(state, fromBrain, fromBrain ? -1 : tkey(fx, fy), [], targetKey);
    }
  }

  const reserved = reservedTiles(state);
  const maxPath = TENTACLE.maxPath;
  // départages, trop petits pour changer la longueur : d'abord peu de virages
  // (longs segments droits), puis le plus avancé (on file au but sans tout explorer)
  const epsTurn = 0.5 / (maxPath + 2);
  const epsDeep = epsTurn / (maxPath + 2);
  const g = new Map<number, number>();
  const came = new Map<number, number>();
  /** par tuile : nombre de virages du meilleur chemin connu * 4 + direction d'arrivée (0..3). */
  const turn = new Map<number, number>();
  const closed = new Set<number>();
  const walls = new Set<number>();
  // tas binaire (clé, priorité)
  const hk: number[] = [];
  const hp: number[] = [];
  const push = (k: number, p: number): void => {
    let i = hk.length;
    hk.push(k); hp.push(p);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (hp[up] <= p) break;
      hk[i] = hk[up]; hp[i] = hp[up];
      i = up;
    }
    hk[i] = k; hp[i] = p;
  };
  const pop = (): number => {
    const top = hk[0];
    const lk = hk.pop() as number;
    const lp = hp.pop() as number;
    const n = hk.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && hp[c + 1] < hp[c]) c++;
        if (hp[c] >= lp) break;
        hk[i] = hk[c]; hp[i] = hp[c];
        i = c;
      }
      hk[i] = lk; hp[i] = lp;
    }
    return top;
  };

  let h0 = Infinity;
  for (const k of sources) {
    const h = Math.abs(tkeyX(k) - tx) + Math.abs(tkeyY(k) - ty);
    if (h < h0) h0 = h;
    g.set(k, 0);
    push(k, h);
  }
  /** on ne peut pas faire mieux que cette distance restante en maxPath tuiles. */
  const floorH = Math.max(0, h0 - maxPath);
  let best = -1, bestH = h0, bestG = 0;
  let expanded = 0;

  while (hk.length > 0 && expanded < MAX_EXPAND) {
    const k = pop();
    if (closed.has(k)) continue;
    closed.add(k);
    expanded++;
    const x = tkeyX(k), y = tkeyY(k);
    const gk = g.get(k) as number;
    const h = Math.abs(x - tx) + Math.abs(y - ty);
    if (gk > 0 && (h < bestH || (h === bestH && best !== -1 && gk < bestG))) {
      best = k; bestH = h; bestG = gk;
      if (h === floorH || (joining && h === 1)) break;
    }
    if (gk >= maxPath) continue;
    const tk = turn.get(k);
    const turns = tk === undefined ? 0 : tk >> 2;
    const dir = tk === undefined ? -1 : tk & 3;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[2 * d], ny = y + DIRS[2 * d + 1];
      const nk = tkey(nx, ny);
      if (closed.has(nk)) continue;
      const ng = gk + 1;
      const nt = dir === -1 || dir === d ? turns : turns + 1;
      const old = g.get(nk);
      if (old !== undefined && (old < ng || (old === ng && (turn.get(nk) as number) >> 2 <= nt))) continue;
      if (old === undefined) {
        if (walls.has(nk)) continue;
        if (!passable(state, nx, ny, reserved)) { walls.add(nk); continue; }
      }
      g.set(nk, ng);
      came.set(nk, k);
      turn.set(nk, nt * 4 + d);
      const nh = Math.abs(nx - tx) + Math.abs(ny - ty);
      push(nk, ng + nh + nt * epsTurn - ng * epsDeep);
    }
  }

  const path: Pt[] = [];
  for (let k = best; k !== -1 && came.has(k); k = came.get(k) as number) {
    path.push({ x: tkeyX(k), y: tkeyY(k) });
  }
  path.reverse();

  if (joining) {
    const end = path[path.length - 1];
    if (end === undefined || Math.abs(end.x - tx) + Math.abs(end.y - ty) !== 1) {
      return { ok: false, reason: 'Aucun passage par ici.', path, cost: tileCost(state, path.length) };
    }
    return finishJoin(state, fromBrain, fromBrain ? -1 : tkey(fx, fy), path, targetKey);
  }

  const cost = tileCost(state, path.length);
  if (path.length === 0) return { ok: false, reason: 'Aucun passage par ici.', path, cost };
  if (fromAncre && racinesArche(state) >= ARCHE.racines) {
    return { ok: false, path, cost, reason: `L'Arche ne porte que ${ARCHE.racines} tentacules. Branche-toi sur l'un d'eux.` };
  }
  if (fromBrain && rootCount(state) >= maxRoots(state)) {
    return {
      ok: false, path, cost,
      reason: `Le cerveau ne peut porter que ${maxRoots(state)} tentacules à ce stade. Fais-le évoluer, ou branche-toi sur un tentacule existant.`,
    };
  }
  if (!canAfford(state, TENTACLE.cost, path.length * state.evo.mods.growthCost)) {
    return { ok: false, reason: 'Pas assez de biomasse.', path, cost };
  }
  return { ok: true, path, cost };
}

// ---------------------------------------------------------------- jonctions
/** Nombre de segments entre ce segment et le cerveau (une racine vaut 1 ; -1 si la chaîne est rompue). */
function depthOf(state: GameState, key: number): number {
  let d = 0;
  for (let k = key; k !== -1; d++) {
    const s = state.segments.get(k);
    if (s === undefined || d > state.segments.size) return -1;
    k = s.parent;
  }
  return d;
}

/** Vrai si `key` est `ancestor` ou l'un de ses descendants (on remonte la chaîne des parents). */
function isUnder(state: GameState, key: number, ancestor: number): boolean {
  let n = 0;
  for (let k = key; k !== -1; n++) {
    if (k === ancestor) return true;
    const s = state.segments.get(k);
    if (s === undefined || n > state.segments.size) return false;
    k = s.parent;
  }
  return false;
}

const ALREADY_LINKED = 'Ces deux tentacules sont déjà reliés au cerveau par un chemin plus court.';
const rootsFull = (state: GameState): string =>
  `Le cerveau ne peut porter que ${maxRoots(state)} tentacules à ce stade. Fais-le évoluer, ou branche-toi sur un tentacule existant.`;

/**
 * Ce que ferait la jonction d'un tracé de `len` tuiles parti de `fromKey` (-1 : le cerveau)
 * avec le segment `targetKey`. 'cible' : le segment visé prend le bout du tracé pour parent ;
 * 'trace' : c'est le tracé (et `from` si son chemin raccourcit aussi) qui coule vers le
 * segment visé. null : rien ne serait raccourci.
 */
function shortcut(state: GameState, fromKey: number, len: number, targetKey: number): 'cible' | 'trace' | null {
  const dFrom = fromKey === -1 ? 0 : depthOf(state, fromKey);
  const dT = depthOf(state, targetKey);
  if (dFrom < 0 || dT < 0) return null;
  const dL = dFrom + len;
  if (dL + 1 < dT) return 'cible';
  // l'inverse : sans tracé, c'est `from` lui-même qui doit y gagner (et ce ne peut pas être le cerveau)
  if (dT + 1 < dL && (len > 0 || fromKey !== -1)) return 'trace';
  return null;
}

/** Termine un plan de jonction : nature de la jonction, limite de racines, coût. */
function finishJoin(state: GameState, fromBrain: boolean, fromKey: number, path: Pt[], targetKey: number): GrowthPlan {
  const cost = tileCost(state, path.length);
  const target = state.segments.get(targetKey) as Segment;
  const joinKind = target.connected ? 'raccourci' : 'reconnecte';
  const base = { path, cost, join: targetKey, joinKind } as const;
  if (fromBrain && rootCount(state) >= maxRoots(state)) return { ok: false, reason: rootsFull(state), ...base };
  if (target.connected && shortcut(state, fromKey, path.length, targetKey) === null) {
    return { ok: false, reason: ALREADY_LINKED, ...base };
  }
  if (!canAfford(state, TENTACLE.cost, path.length * state.evo.mods.growthCost)) {
    return { ok: false, reason: 'Pas assez de biomasse.', ...base };
  }
  return { ok: true, ...base };
}

/**
 * Applique la jonction d'un tracé terminé (`path` entièrement poussé, éventuellement vide)
 * avec le segment `targetKey`, si elle est encore valable. Le réseau reste un arbre : on ne
 * fait que changer des parents, jamais vers un descendant. Renvoie vrai si quelque chose a changé.
 */
function applyJoin(state: GameState, fromKey: number, path: Pt[], targetKey: number): boolean {
  const target = state.segments.get(targetKey);
  if (target === undefined) return false;
  const len = path.length;
  const lastKey = len > 0 ? tkey(path[len - 1].x, path[len - 1].y) : fromKey;
  // le bout du tracé doit exister, être relié, et toucher le segment visé
  if (lastKey === -1) {
    const b = state.brain, r = brainRadius(state);
    const dx = Math.max(Math.abs(target.x - b.x) - r, 0), dy = Math.max(Math.abs(target.y - b.y) - r, 0);
    if (dx + dy !== 1) return false;
  } else {
    const last = state.segments.get(lastKey);
    if (last === undefined || !last.connected) return false;
    if (Math.abs(last.x - target.x) + Math.abs(last.y - target.y) !== 1) return false;
  }
  for (const p of path) if (!state.segments.has(tkey(p.x, p.y))) return false;

  const wasCut = !target.connected;
  if (wasCut) {
    // 'reconnecte' : toute la branche coupée est ré-enracinée par le segment visé
    if (lastKey === -1 && rootCount(state) >= maxRoots(state)) return false;
    let parent = lastKey;
    for (let cur: Segment | undefined = target, n = 0; cur !== undefined && n <= state.segments.size; n++) {
      const up: number = cur.parent;
      cur.parent = parent;
      cur.rr = 0;
      parent = tkey(cur.x, cur.y);
      cur = up === -1 ? undefined : state.segments.get(up);
      // on ne remonte que la branche coupée : le pont peut occuper la tuile du segment disparu
      if (cur !== undefined && cur.connected) cur = undefined;
    }
  } else {
    const how = shortcut(state, fromKey, len, targetKey);
    if (how === null) return false;
    if (how === 'cible') {
      if (lastKey === -1 ? rootCount(state) >= maxRoots(state) : isUnder(state, lastKey, targetKey)) return false;
      const old = state.segments.get(target.parent);
      if (old) old.rr = 0;
      target.parent = lastKey;
    } else {
      // chaque tuile du tracé coule du côté le plus court ; `from` suit si son chemin raccourcit aussi
      const dFrom = fromKey === -1 ? 0 : depthOf(state, fromKey);
      const dT = depthOf(state, targetKey);
      let parent = targetKey;
      for (let i = len - 1; i >= 0; i--) {
        if (dT + (len - i) >= dFrom + i + 1) break; // d'ici jusqu'à `from`, le chemin d'origine reste le plus court
        const s = state.segments.get(tkey(path[i].x, path[i].y)) as Segment;
        s.parent = parent;
        s.rr = 0;
        parent = tkey(s.x, s.y);
      }
      if (fromKey !== -1 && dT + len + 1 < dFrom && !isUnder(state, targetKey, fromKey)) {
        const f = state.segments.get(fromKey) as Segment;
        const old = state.segments.get(f.parent);
        if (old) old.rr = 0;
        f.parent = parent;
        f.rr = 0;
      }
    }
    target.rr = 0;
  }
  if (lastKey !== -1) (state.segments.get(lastKey) as Segment).rr = 0;
  state.events.push({ type: 'jonction', x: target.x, y: target.y, kind: wasCut ? 'reconnecte' : 'raccourci' });
  state.dirty = true;
  rebuildDerived(state);
  return true;
}

/** Lance la pousse (paie le coût). Un tracé vide vers un segment voisin le joint tout de suite. */
export function startGrowth(state: GameState, from: Pt, to: Pt, owner?: number, auto = owner !== undefined): CmdResult {
  const plan = planGrowth(state, from, to);
  if (!plan.ok) return { ok: false, reason: plan.reason };
  if (plan.join !== undefined && plan.path.length === 0) {
    const ffx = Math.floor(from.x), ffy = Math.floor(from.y);
    return applyJoin(state, isBrainTile(state, ffx, ffy) ? -1 : tkey(ffx, ffy), [], plan.join)
      ? { ok: true }
      : { ok: false, reason: ALREADY_LINKED };
  }
  if (!pay(state, TENTACLE.cost, plan.path.length * state.evo.mods.growthCost)) {
    return { ok: false, reason: 'Pas assez de biomasse.' };
  }
  const fx = Math.floor(from.x), fy = Math.floor(from.y);
  const ancre = state.arche !== undefined && !isBrainTile(state, fx, fy) && estNoyauArche(state, fx, fy);
  state.growth.push({
    id: state.nextId++,
    path: plan.path,
    index: 0,
    progress: 0,
    fromKey: ancre || isBrainTile(state, fx, fy) ? -1 : tkey(fx, fy),
  });
  const job = state.growth[state.growth.length - 1];
  if (ancre) job.ancre = true;
  if (plan.join !== undefined) job.join = plan.join;
  if (owner !== undefined) job.owner = owner;
  if (auto) job.auto = true;
  job.mult = state.evo.mods.growthCost; // droit à l'erreur : ce qui a été payé par tuile
  if (biomeRules(state).froid !== undefined) {
    // banquise : le tapis déjà posé garde sa chaleur, le froid mord à partir de la première tuile hors du tapis
    let k = 0;
    while (k < job.path.length && state.tapis.has(tkey(job.path[k].x, job.path[k].y))) k++;
    job.dehors = k;
  }
  return { ok: true };
}

// ---------------------------------------------------------------- retraits et dégâts
/** Note qu'un organe vient d'être détruit par les humains : un nid de larves pourra le refaire pousser. */
export function addScar(state: GameState, o: Organ): void {
  const scars = state.scars;
  for (let i = scars.length - 1; i >= 0; i--) if (scars[i].x === o.x && scars[i].y === o.y) scars.splice(i, 1);
  scars.push({ type: o.type, x: o.x, y: o.y });
  if (scars.length > SCAR_MAX) scars.splice(0, scars.length - SCAR_MAX);
}

/** Retire l'organe (sans remboursement) et nettoie les index. */
function dropOrgan(state: GameState, o: Organ): void {
  state.organs.delete(o.id);
  if (ORGANS[o.type].blocks) invalidatePath(state);
  const k = tkey(o.x, o.y);
  if (state.organAt.get(k) === o.id) denseOf(state.organAt).drop(k);
  const seg = state.segments.get(k);
  if (seg && seg.organ === o.id) seg.organ = 0;
  if (o.type === 'spawner') state.dirty = true; // son tapis disparaît
}

/** Retire un segment de la carte, avec son organe en ligne. */
function dropSegment(state: GameState, key: number, seg: Segment): void {
  denseOf(state.segments).drop(key);
  const oid = seg.organ !== 0 ? seg.organ : state.organAt.get(key);
  if (oid !== undefined && oid !== 0) {
    const o = state.organs.get(oid);
    if (o && ORGANS[o.type].place === 'ligne') dropOrgan(state, o);
  }
  seg.organ = 0;
  seg.connected = false;
}

/** Tous les descendants (sans la racine) du segment de clé `key`. */
function descendants(state: GameState, key: number): Segment[] {
  const byParent = new Map<number, Segment[]>();
  for (const s of state.segments.values()) {
    if (s.parent === -1) continue;
    const list = byParent.get(s.parent);
    if (list) list.push(s); else byParent.set(s.parent, [s]);
  }
  const out: Segment[] = [];
  const first = byParent.get(key);
  if (first) for (const s of first) out.push(s);
  for (let i = 0; i < out.length; i++) {
    const ks = byParent.get(tkey(out[i].x, out[i].y));
    if (ks) for (const s of ks) out.push(s);
  }
  return out;
}

/** Retire ce qui se trouve sur la tuile : organe, sinon segment (et tout son sous-arbre). */
export function removeAt(state: GameState, x: number, y: number): CmdResult {
  const k = tkey(x, y);
  let oid = state.organAt.get(k);
  if (oid === undefined) {
    for (const o of state.organs.values()) if (o.x === x && o.y === y) { oid = o.id; break; }
  }
  const organ = oid !== undefined ? state.organs.get(oid) : undefined;
  if (organ) {
    // droit à l'erreur : un organe frais rend tout son coût
    const fresh = organFresh(state, organ) > 0;
    gain(state, ORGANS[organ.type].cost, fresh ? 1 : ANNULATION.removeShare);
    if (fresh) state.events.push({ type: 'annule', kind: 'organe', x, y, rendu: { ...ORGANS[organ.type].cost }, segments: 0 });
    dropOrgan(state, organ);
    if (ORGANS[organ.type].blocks) state.dirty = true;
    return { ok: true };
  }
  // une cicatrice (organe détruit qu'un nid referait pousser) s'efface avant de toucher au tentacule
  const scar = state.scars.findIndex((c) => c.x === x && c.y === y);
  if (scar >= 0) { state.scars.splice(scar, 1); return { ok: true }; }
  const seg = state.segments.get(k);
  if (!seg) return { ok: false, reason: 'Rien à retirer ici.' };
  let subtree = descendants(state, k);
  if (subtree.length > 0 && seg.connected) {
    // maillage : les descendants que d'autres tentacules gardent reliés restent
    const gone = new Set<number>([k]);
    for (const m of subtree) gone.add(tkey(m.x, m.y));
    const saved = meshSaved(state, subtree, gone, k);
    if (saved !== null) subtree = subtree.filter((m) => !saved.has(tkey(m.x, m.y)));
  }
  subtree.push(seg);
  const rendu = refundYoung(state, subtree);
  if (rendu > 0) state.events.push({ type: 'annule', kind: 'segments', x, y, rendu: { biomasse: rendu }, segments: subtree.length });
  for (const s of subtree) dropSegment(state, tkey(s.x, s.y), s);
  state.dirty = true;
  rebuildDerived(state);
  return { ok: true };
}

/** Inflige des dégâts à un segment. S'il meurt : coupure, événement 'coupe', dirty. */
export function damageSegment(state: GameState, key: number, dmg: number): void {
  const seg = state.segments.get(key);
  if (!seg) return;
  seg.hp -= dmg;
  // sim-06 : alarme pour les créatures en 'escorte' (au plus une mise à jour par seconde)
  if (seg.connected && (state.alarm === undefined || state.tick - state.alarm.tick >= TPS || state.tick < state.alarm.tick)) {
    state.alarm = { x: seg.x, y: seg.y, tick: state.tick };
  }
  if (seg.hp > 0) return;
  state.events.push({ type: 'coupe', x: seg.x, y: seg.y });
  if (seg.organ !== 0) {
    const o = state.organs.get(seg.organ);
    if (o) addScar(state, o);
  }
  cutSegment(state, key, seg);
}

/** Rétracte un segment (nodule) : comme une coupe, mais sans événement ni alerte. */
export function retractSegment(state: GameState, key: number): void {
  const seg = state.segments.get(key);
  if (seg) cutSegment(state, key, seg);
}

/** Vrai si la coupe de ce segment relié laisserait des descendants que le maillage garde reliés (voie lente : reconstruction). */
function cutMeshed(state: GameState, cache: Cache, key: number): boolean {
  const i = cache.index.get(key);
  if (i === undefined || cache.kids[i] === null) return false;
  const members: Segment[] = [];
  const gone = new Set<number>([key]);
  const first = cache.kids[i] as Segment[];
  for (const c of first) members.push(c);
  for (let j = 0; j < members.length; j++) {
    gone.add(tkey(members[j].x, members[j].y));
    const ks = cache.kids[cache.index.get(tkey(members[j].x, members[j].y)) as number];
    if (ks) for (const c of ks) members.push(c);
  }
  return meshSaved(state, members, gone, key) !== null;
}

/** Retire le segment et note la perte de son sous-arbre. */
function cutSegment(state: GameState, key: number, seg: Segment): void {
  const wasConnected = seg.connected;

  // voie rapide : le cache est à jour (aux coupes en attente près), on y note
  // les segments perdus ; tickTentacles retirera leur tapis sans tout refaire.
  const cache = caches.get(state);
  const i = cache !== undefined ? cache.index.get(key) : undefined;
  if (cache !== undefined && cache.n === state.segments.size && (!state.dirty || cache.lost.length > 0)
    && !hasSpawner(state) && !(wasConnected && cutMeshed(state, cache, key))
    && (!wasConnected || (i !== undefined && cache.order[i] === seg))) {
    dropSegment(state, key, seg);
    cache.n = state.segments.size;
    if (!wasConnected) return; // un segment déjà coupé : rien d'autre ne change
    const lost = cache.lost;
    let from = lost.length;
    lost.push(seg);
    for (; from < lost.length; from++) {
      const ks = cache.kids[cache.index.get(tkey(lost[from].x, lost[from].y)) as number];
      if (ks === null) continue;
      for (const c of ks) {
        if (!c.connected) continue;
        c.connected = false;
        lost.push(c);
      }
    }
    state.dirty = true;
    // tapis, organes et ordre de parcours suivent tout de suite : le reste du tic (dépouilles,
    // pose d'organes, interface) ne voit jamais un réseau à moitié coupé
    applyCuts(state, cache);
    return;
  }

  dropSegment(state, key, seg);
  if (wasConnected) for (const s of descendants(state, key)) s.connected = false;
  if (cache !== undefined) cache.n = -1; // cache périmé : reconstruction complète
  state.dirty = true;
}

/** Un point faible du réseau : un segment dont la coupe priverait du cerveau tout un sous-arbre (voir branchesFragiles). */
export interface BrancheFragile {
  key: number; x: number; y: number;
  /** organes finis, reliés, nourris par ce sous-arbre (ceux du segment compris). */
  organes: number;
  /** segments du sous-arbre, le segment compris. */
  segments: number;
  /** vrai si un maillage (un autre tentacule voisin) garde une partie du sous-arbre reliée : la coupe est moins grave. */
  redondante: boolean;
  /** note de gravité (plus haut : plus attirant pour la Moissonneuse-trancheuse). */
  score: number;
}

/**
 * Points faibles du réseau, du plus grave au moins grave : pour chaque segment relié (hors lianes aériennes et à plus de `distMin` tuiles du cerveau),
 * le nombre d'organes et de segments qu'une coupe laisserait sans lien. Les `verif` meilleures branches sont vérifiées contre le maillage (une branche
 * doublée par un autre tentacule est dite redondante et perd la plupart de sa note). `de` : position de l'observateur (la note baisse avec la distance), ou null.
 * Déterministe : parcours dans l'ordre du cache, égalités départagées par la clé. Pur sur l'état de jeu (ne le modifie pas, hors reconstruction du cache).
 */
export function branchesFragiles(state: GameState, de: Pt | null, max: number, distMin = 0, verif = 8): BrancheFragile[] {
  const cache = freshCache(state);
  const { order, index } = cache;
  const n = order.length;
  if (n === 0) return [];
  const organes = new Int32Array(n), taille = new Int32Array(n);
  const r = TENTACLE.tapisRadius;
  for (const o of state.organs.values()) {
    if (o.building !== 0 || !o.connected) continue;
    let i = index.get(tkey(o.x, o.y));
    if (i === undefined) {
      let bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const j = index.get(tkey(o.x + dx, o.y + dy));
        const d = dx * dx + dy * dy;
        if (j !== undefined && d < bd) { bd = d; i = j; }
      }
    }
    if (i !== undefined) organes[i]++;
  }
  for (let i = n - 1; i >= 0; i--) {
    taille[i]++;
    const p = order[i].parent;
    const pi = p === -1 ? undefined : index.get(p);
    if (pi !== undefined) { taille[pi] += taille[i]; organes[pi] += organes[i]; }
  }
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const out: BrancheFragile[] = [];
  for (let i = 0; i < n; i++) {
    const s = order[i];
    if (s.aerien === true || s.ancre === true) continue;
    if (distMin > 0 && Math.hypot(s.x + 0.5 - bx, s.y + 0.5 - by) < distMin) continue;
    const brut = organes[i] * 10 + taille[i];
    const dist = de === null ? 0 : Math.hypot(s.x + 0.5 - de.x, s.y + 0.5 - de.y);
    out.push({ key: tkey(s.x, s.y), x: s.x, y: s.y, organes: organes[i], segments: taille[i], redondante: false, score: brut / (1 + dist / 25) });
  }
  out.sort((a, b) => b.score - a.score || a.key - b.key);
  const m = Math.min(verif, out.length);
  for (let i = 0; i < m; i++) {
    if (out[i].segments > 1 && cutMeshed(state, cache, out[i].key)) { out[i].redondante = true; out[i].score *= 0.15; }
  }
  out.sort((a, b) => b.score - a.score || a.key - b.key);
  return out.length > max ? out.slice(0, max) : out;
}

/** Retire du cache et du tapis les segments notés par damageSegment. */
function applyCuts(state: GameState, cache: Cache): void {
  tapisChanged();
  const { lost, cover } = cache;
  const tapis = state.tapis;
  const offs = tapisOffsets(state);
  for (const s of lost) {
    const k = tkey(s.x, s.y);
    for (let j = 0; j < offs.length; j++) {
      const t = k + offs[j];
      const c = (cover.get(t) as number) - 1;
      if (c > 0) { cover.set(t, c); continue; }
      cover.delete(t);
      tapis.delete(t);
      const oid = state.organAt.get(t);
      if (oid !== undefined) {
        const o = state.organs.get(oid);
        if (o && ORGANS[o.type].place === 'tapis') o.connected = false;
      }
    }
    if (state.segments.get(k) === s) {
      cache.orphans.push(s);
      if (s.organ !== 0) {
        const o = state.organs.get(s.organ);
        if (o) o.connected = false;
      }
    }
  }
  lost.length = 0;

  // l'ordre de parcours garde les segments encore reliés, dans le même ordre
  const { order, kids, index } = cache;
  // (index : clé -> rang dans l'ordre ; seuls les segments retirés sortent de l'index et seuls ceux qui changent de rang y sont réécrits)
  let n = 0;
  for (let i = 0; i < order.length; i++) {
    const s = order[i];
    if (!s.connected) { index.delete(tkey(s.x, s.y)); continue; }
    let ks = kids[i];
    if (ks !== null) {
      let m = 0;
      for (let j = 0; j < ks.length; j++) if (ks[j].connected) ks[m++] = ks[j];
      ks.length = m;
      if (m === 0) ks = null;
    }
    order[n] = s; kids[n] = ks;
    if (n !== i) index.set(tkey(s.x, s.y), n);
    n++;
  }
  order.length = n; kids.length = n;
  let r = 0;
  for (let i = 0; i < cache.roots.length; i++) if (cache.roots[i].connected) cache.roots[r++] = cache.roots[i];
  cache.roots.length = r;
  cache.n = state.segments.size;
  state.dirty = false;
}

// ---------------------------------------------------------------- spawners de tapis
const SPAWNER_OFFSETS: Record<number, number[]> = {};
function spawnerOffsets(radius: number): number[] {
  return SPAWNER_OFFSETS[radius] ??= disc(radius);
}

/** Vrai s'il y a au moins un spawner de tapis (même pas encore poussé) : les coupes passent alors par la reconstruction complète. */
function hasSpawner(state: GameState): boolean {
  for (const o of state.organs.values()) if (o.type === 'spawner') return true;
  return false;
}

/**
 * Les spawners poussés et posés sur du tapis étalent leur propre tapis ; un spawner qui tombe sur le
 * tapis d'un autre s'allume à son tour (point fixe, dans l'ordre des organes : déterministe).
 */
function spreadSpawners(state: GameState, cover: Map<number, number>): void {
  let list: Organ[] | null = null;
  for (const o of state.organs.values()) {
    if (o.type !== 'spawner' || o.building > 0) continue;
    (list ??= []).push(o);
  }
  if (list === null) return;
  const lit = new Set<number>();
  for (let again = true; again;) {
    again = false;
    for (const o of list) {
      if (lit.has(o.id)) continue;
      const k = tkey(o.x, o.y);
      if (!state.tapis.has(k)) continue;
      lit.add(o.id);
      again = true;
      const offs = spawnerOffsets(ORGANS.spawner.tapisRadius ?? 4);
      for (let j = 0; j < offs.length; j++) {
        const t = k + offs[j];
        state.tapis.add(t);
        cover.set(t, (cover.get(t) ?? 0) + 1);
      }
    }
  }
}

// ---------------------------------------------------------------- maillage
/**
 * Les tentacules qui se touchent forment un réseau maillé : le flux suit un arbre de plus court
 * chemin (BFS depuis les racines, voisins dans l'ordre fixe de DIRS) sur les segments voisins.
 * Un parent déjà au bon rang est gardé ; sinon le segment prend le premier voisin au rang inférieur.
 * Les branches coupées qui touchent le réseau y sont rebranchées. Renvoie vrai si un parent a changé.
 */
function meshParents(segs: Map<number, Segment>, roots: Segment[]): boolean {
  const dist = new Map<number, number>();
  const queue: Segment[] = [];
  for (const r of roots) { dist.set(tkey(r.x, r.y), 0); queue.push(r); }
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    const d = (dist.get(tkey(s.x, s.y)) as number) + 1;
    for (let q = 0; q < 8; q += 2) {
      const nk = tkey(s.x + DIRS[q], s.y + DIRS[q + 1]);
      if (dist.has(nk)) continue;
      const n = segs.get(nk);
      if (n === undefined) continue;
      dist.set(nk, d);
      queue.push(n);
    }
  }
  let changed = false;
  for (let i = roots.length; i < queue.length; i++) {
    const s = queue[i];
    const d = dist.get(tkey(s.x, s.y)) as number;
    if (dist.get(s.parent) === d - 1) continue;
    for (let q = 0; q < 8; q += 2) {
      const nk = tkey(s.x + DIRS[q], s.y + DIRS[q + 1]);
      if (dist.get(nk) !== d - 1) continue;
      s.parent = nk;
      s.rr = 0;
      changed = true;
      break;
    }
  }
  return changed;
}

/**
 * Parmi `members` (sous-arbre qu'une coupe allait perdre, `gone` : tuiles retirées), ceux que le
 * maillage garde reliés : ils touchent un segment relié hors du sous-arbre, directement ou de proche en proche.
 */
function meshSaved(state: GameState, members: Segment[], gone: Set<number>, cutKey: number): Set<number> | null {
  let saved: Set<number> | null = null;
  const stack: Segment[] = [];
  const segs = state.segments;
  for (const m of members) {
    const mk = tkey(m.x, m.y);
    for (let q = 0; q < 8; q += 2) {
      const nk = tkey(m.x + DIRS[q], m.y + DIRS[q + 1]);
      if (gone.has(nk)) continue;
      const n = segs.get(nk);
      if (n !== undefined && n.connected) { (saved ??= new Set()).add(mk); stack.push(m); break; }
    }
  }
  while (stack.length > 0) {
    const m = stack.pop() as Segment;
    for (let q = 0; q < 8; q += 2) {
      const nk = tkey(m.x + DIRS[q], m.y + DIRS[q + 1]);
      if (nk === cutKey || !gone.has(nk) || (saved as Set<number>).has(nk)) continue;
      const n = segs.get(nk);
      if (n === undefined) continue;
      (saved as Set<number>).add(nk);
      stack.push(n);
    }
  }
  return saved;
}


// ---------------------------------------------------------------- couverture du tapis (grille de comptage)
/** Décalages (dx, dy) d'une table de décalages de clé, mémorisés par table. */
const OFFSET_XY = new WeakMap<number[], { dx: Int32Array; dy: Int32Array; r: number }>();
function offsetXY(offs: number[]): { dx: Int32Array; dy: Int32Array; r: number } {
  let e = OFFSET_XY.get(offs);
  if (e === undefined) {
    const n = offs.length;
    const dx = new Int32Array(n), dy = new Int32Array(n);
    let r = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.round(offs[i] / 65536);
      dx[i] = x; dy[i] = offs[i] - x * 65536;
      r = Math.max(r, Math.abs(dx[i]), Math.abs(dy[i]));
    }
    e = { dx, dy, r };
    OFFSET_XY.set(offs, e);
  }
  return e;
}
let coverGrid = new Int32Array(0);
const COVER_MAX_CELLS = 1 << 23;

/**
 * Remplit `cover` (nombre de sources qui couvrent chaque tuile : cerveau, Arche, segments reliés) avec la même
 * table, dans le même ordre d'insertion, que la boucle Map d'origine, mais en comptant dans une grille à plat :
 * une écriture de Map par tuile distincte au lieu d'une lecture et d'une écriture par tuile et par source.
 * Renvoie faux (cover intacte) si la boîte englobante est trop grande : l'appelant garde alors la boucle d'origine.
 */
function coverDense(state: GameState, cover: Map<number, number>, order: Segment[], brainOffs: number[], arche: { gx: number; gy: number } | null, offs: number[]): boolean {
  const bo = offsetXY(brainOffs), so = offsetXY(offs), ao = arche !== null ? offsetXY(ARCHE_OFFSETS) : null;
  const bx = state.brain.x, by = state.brain.y;
  if (!Number.isInteger(bx) || !Number.isInteger(by)) return false;
  if (arche !== null && (!Number.isInteger(arche.gx) || !Number.isInteger(arche.gy))) return false;
  let x0 = bx - bo.r, x1 = bx + bo.r, y0 = by - bo.r, y1 = by + bo.r;
  if (arche !== null && ao !== null) {
    x0 = Math.min(x0, arche.gx - ao.r); x1 = Math.max(x1, arche.gx + ao.r);
    y0 = Math.min(y0, arche.gy - ao.r); y1 = Math.max(y1, arche.gy + ao.r);
  }
  const n = order.length;
  for (let i = 0; i < n; i++) {
    const s = order[i];
    if ((s.x | 0) !== s.x || (s.y | 0) !== s.y) return false;
    if (s.x - so.r < x0) x0 = s.x - so.r;
    if (s.x + so.r > x1) x1 = s.x + so.r;
    if (s.y - so.r < y0) y0 = s.y - so.r;
    if (s.y + so.r > y1) y1 = s.y + so.r;
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (!(w * h <= COVER_MAX_CELLS)) return false;
  if (coverGrid.length < w * h) coverGrid = new Int32Array(Math.max(w * h, coverGrid.length * 2));
  const g = coverGrid;
  const seq: number[] = [];
  const add = (cx: number, cy: number, e: { dx: Int32Array; dy: Int32Array }): void => {
    const base = (cx - x0) * h + (cy - y0);
    for (let j = 0; j < e.dx.length; j++) {
      const i = base + e.dx[j] * h + e.dy[j];
      if (g[i]++ === 0) seq.push(i);
    }
  };
  add(bx, by, bo);
  if (arche !== null && ao !== null) add(arche.gx, arche.gy, ao);
  // (segments : la boucle chaude, décalages précalculés pour cette hauteur de grille)
  const m = so.dx.length;
  const oi = new Int32Array(m);
  for (let j = 0; j < m; j++) oi[j] = so.dx[j] * h + so.dy[j];
  for (let k = 0; k < n; k++) {
    const s = order[k];
    const base = (s.x - x0) * h + (s.y - y0);
    for (let j = 0; j < m; j++) {
      const i = base + oi[j];
      if (g[i]++ === 0) seq.push(i);
    }
  }
  for (let q = 0; q < seq.length; q++) {
    const i = seq[q];
    const cx = Math.floor(i / h);
    cover.set(tkey(x0 + cx, y0 + (i - cx * h)), g[i]);
    g[i] = 0;
  }
  return true;
}

// ---------------------------------------------------------------- dérivés
/**
 * Recalcule tout ce qui est dérivé : Segment.connected, state.tapis,
 * state.organAt, Organ.connected. Appelé après un chargement et quand dirty.
 */
export function rebuildDerived(state: GameState): void {
  const segs = state.segments;
  const byParent = new Map<number, Segment[]>();
  const roots: Segment[] = [];
  for (const s of segs.values()) {
    s.connected = false;
    s.organ = 0;
    if (s.parent === -1) {
      // racine d'Arche : reliée seulement tant que l'Arche plane au-dessus ; sinon elle reste, coupée (orpheline)
      if (s.ancre !== true || racineAncree(state, s.x, s.y)) roots.push(s);
    } else {
      const list = byParent.get(s.parent);
      if (list) list.push(s); else byParent.set(s.parent, [s]);
    }
  }
  if (roots.length > 0 && segs.size > roots.length) {
    // maillage : l'arbre est un arbre de plus court chemin du graphe d'adjacence ; on change les parents, jamais les segments
    if (meshParents(segs, roots)) {
      byParent.clear();
      for (const s of segs.values()) {
        if (s.parent === -1) continue;
        const list = byParent.get(s.parent);
        if (list) list.push(s); else byParent.set(s.parent, [s]);
      }
    }
  }
  const order: Segment[] = roots.slice();
  const kids: (Segment[] | null)[] = [];
  const index = new Map<number, number>();
  for (let i = 0; i < order.length; i++) {
    const s = order[i];
    const k = tkey(s.x, s.y);
    s.connected = true;
    index.set(k, i);
    const ks = byParent.get(k) ?? null;
    kids.push(ks);
    if (ks) for (const c of ks) order.push(c);
  }
  const orphans: Segment[] = [];
  if (order.length !== segs.size) for (const s of segs.values()) if (!s.connected) orphans.push(s);

  // tapis vivant
  const tapis = state.tapis;
  tapisChanged();
  tapis.clear();
  const cover = new Map<number, number>();
  const arche = archeAncre(state);
  const offs = tapisOffsets(state);
  const brainOffsets = BRAIN_OFFSETS[state.evo.stage] ?? BRAIN_OFFSETS[1];
  if (!coverDense(state, cover, order, brainOffsets, arche, offs)) {
    const bk = tkey(state.brain.x, state.brain.y);
    for (let j = 0; j < brainOffsets.length; j++) cover.set(bk + brainOffsets[j], 1);
    if (arche !== null) {
      // l'Arche volante étend son propre tapis vivant sous elle (on y pose des organes comme près du cerveau)
      const ak = tkey(arche.gx, arche.gy);
      for (let j = 0; j < ARCHE_OFFSETS.length; j++) { const t = ak + ARCHE_OFFSETS[j]; cover.set(t, (cover.get(t) ?? 0) + 1); }
    }
    for (let i = 0; i < order.length; i++) {
      const k = tkey(order[i].x, order[i].y);
      for (let j = 0; j < offs.length; j++) {
        const t = k + offs[j];
        cover.set(t, (cover.get(t) ?? 0) + 1);
      }
    }
  }
  for (const t of cover.keys()) tapis.add(t);
  spreadSpawners(state, cover);

  // organes
  state.organAt.clear();
  denseOf(state.organAt).invalidate();
  for (const o of state.organs.values()) {
    const k = tkey(o.x, o.y);
    state.organAt.set(k, o.id);
    if (ORGANS[o.type].place === 'ligne') {
      const seg = segs.get(k);
      if (seg) seg.organ = o.id;
      o.connected = seg !== undefined && seg.connected;
    } else {
      o.connected = tapis.has(k);
    }
  }

  caches.set(state, { n: segs.size, order, kids, index, roots, orphans, cover, lost: [] });
  state.dirty = false;
}

/**
 * Remet à jour le dérivé (tapis, connexion, organAt) s'il est en retard d'une coupe. Appelée en fin de tic : une
 * coupe tardive (combat, foudre) laissait sinon le dérivé périmé jusqu'au tic suivant, et ce que voient les
 * commandes et l'interface différait de ce que voit une sauvegarde rechargée (dérivé frais, via deserialize).
 */
export function refreshDerived(state: GameState): void {
  if (state.dirty) freshCache(state);
}

function freshCache(state: GameState): Cache {
  const cache = caches.get(state);
  if (cache !== undefined && cache.n === state.segments.size) {
    if (!state.dirty) return cache;
    if (cache.lost.length > 0) { applyCuts(state, cache); return cache; }
  }
  rebuildDerived(state);
  return caches.get(state) as Cache;
}

// ---------------------------------------------------------------- croissance du cerveau
/**
 * Le cerveau prend la taille de son stade : il absorbe ce qui se trouve sous lui.
 * Segments retirés (leurs enfants hors cerveau deviennent des racines, les paquets
 * en transit sont livrés), organes remboursés en entier, nœuds avalés d'un coup,
 * pousses qui traversent la zone annulées et remboursées. Le nombre de racines peut
 * alors dépasser le maximum : seul l'ajout de nouvelles racines est bloqué.
 */
export function growBrain(state: GameState): void {
  const size = brainSize(state);
  const brain = state.brain;
  const maxHp = size.hp * state.evo.mods.brainHp;
  if (maxHp > brain.maxHp) { brain.hp += maxHp - brain.maxHp; brain.maxHp = maxHp; }
  const r = Math.max(size.r, brain.r ?? 1);
  brain.r = r;

  const gone = new Set<number>();
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = brain.x + dx, y = brain.y + dy;
      const k = tkey(x, y);
      const node = nodeAt(state, x, y);
      if (node !== null && node.amount > 0 && NODES[node.kind] !== undefined) {
        const got = takeFromNode(state, x, y, node.amount);
        if (got > 0) deliver(state, NODES[node.kind].item, got);
      }
      const seg = state.segments.get(k);
      if (seg !== undefined) {
        if (seg.item !== null) deliver(state, seg.item);
        seg.item = null;
        gone.add(k);
      }
    }
  }
  // organes sous le cerveau (en ligne ou sur le tapis) : remboursés à 100 %
  for (const o of [...state.organs.values()]) {
    if (!isBrainTile(state, o.x, o.y)) continue;
    gain(state, ORGANS[o.type].cost, 1);
    dropOrgan(state, o);
  }
  for (const k of gone) dropSegment(state, k, state.segments.get(k) as Segment);
  if (gone.size > 0) {
    for (const s of state.segments.values()) if (s.parent !== -1 && gone.has(s.parent)) s.parent = -1;
  }
  // pousses qui traversent la zone, ou qui partaient d'un segment absorbé
  for (let j = state.growth.length - 1; j >= 0; j--) {
    const job = state.growth[j];
    let hit = gone.has(job.fromKey);
    for (let i = job.index; i < job.path.length && !hit; i++) hit = isBrainTile(state, job.path[i].x, job.path[i].y);
    if (!hit) continue;
    gain(state, TENTACLE.cost, (job.path.length - job.index) * state.evo.mods.growthCost);
    state.growth.splice(j, 1);
  }
  invalidatePath(state);
  state.dirty = true;
  rebuildDerived(state);
}

// ---------------------------------------------------------------- pousse
/** Crée le segment d'une pousse et met à jour les dérivés de façon incrémentale. */
function addSegment(state: GameState, cache: Cache, x: number, y: number, parent: number, wide: boolean, auto: boolean, last: boolean, ancre = false): void {
  if (wide) ensureArea(state, x, y, 40);
  const k = tkey(x, y);
  const node = nodeAt(state, x, y);
  const maxHp = TENTACLE.hp[1] * state.evo.mods.organHp;
  const seg: Segment = {
    x, y, parent, hp: maxHp, maxHp,
    flowed: 0, level: 1, item: null, progress: 0,
    // un tracé ne s'enracine que sur les arbres qu'il traverse et sur sa dernière tuile :
    // les gisements de minerai simplement traversés sont laissés tranquilles
    rooted: node !== null && node.amount > 0 && NODES[node.kind] !== undefined && (last || node.kind === NodeKind.Arbre),
    absorbTimer: 0, connected: true, organ: 0, rr: 0,
  };
  if (auto) seg.auto = true;
  if (ancre) seg.ancre = true;
  denseOf(state.segments).put(k, seg);
  // repousser sur la tuile d'un segment détruit répare la coupure : ses enfants orphelins (qui
  // désignent toujours cette tuile comme parent) sont rebranchés tout de suite, comme le ferait
  // un rechargement de la partie (rebuildDerived)
  // maillage : toucher un segment coupé, ou un segment relié dont le chemin est plus court d'au moins 2 de
  // ce côté (ou plus long), change l'arbre de plus court chemin : reconstruction en fin de pousse
  let dSelf = -1;
  for (let d = 0; d < 8; d += 2) {
    const nk = tkey(x + DIRS[d], y + DIRS[d + 1]);
    const c = state.segments.get(nk);
    if (c === undefined || nk === parent) continue;
    if (!c.connected) { cache.reattach = true; break; }
    if (cache.reattach === true) break;
    if (dSelf < 0) dSelf = depthOf(state, k);
    const dc = depthOf(state, nk);
    if (dc >= 0 && Math.abs(dc - dSelf) >= 2) { cache.reattach = true; break; }
  }
  state.stats.segmentsGrown++;
  if (seg.rooted && node !== null && node.kind === NodeKind.VeineIchor) {
    state.events.push({ type: 'ichor', x, y });
  }

  // cache : un nouveau segment est toujours une feuille, donc en fin d'ordre
  if (parent === -1) cache.roots.push(seg);
  else {
    const pi = cache.index.get(parent) as number;
    const ks = cache.kids[pi];
    if (ks) ks.push(seg); else cache.kids[pi] = [seg];
  }
  cache.index.set(k, cache.order.length);
  cache.order.push(seg);
  cache.kids.push(null);
  cache.n = state.segments.size;

  // tapis, et organes isolés que le tapis rejoint
  tapisChanged();
  const offs = tapisOffsets(state);
  for (let j = 0; j < offs.length; j++) {
    const t = k + offs[j];
    state.tapis.add(t);
    cache.cover.set(t, (cache.cover.get(t) ?? 0) + 1);
    const oid = state.organAt.get(t);
    if (oid !== undefined) {
      const o = state.organs.get(oid);
      if (o && !o.connected && ORGANS[o.type].place === 'tapis') {
        o.connected = true;
        if (o.type === 'spawner') cache.reattach = true; // son tapis se rallume : reconstruction complète
      }
    }
  }
}

/** Renvoie vrai si une jonction a refait les dérivés (le cache de l'appelant est alors périmé). */
function tickGrowth(state: GameState, cache: Cache): boolean {
  let joined = false;
  const jobs = state.growth;
  const speed = state.evo.mods.growthSpeed * (overdriveOn(state) ? OVERDRIVE.growth : 1)
    * (biomeRules(state).growth ?? 1) * weatherMult(state, 'growth') // sim-08 : marais, pluie de cendres
    * arbreChocPousse(state); // choc de la chute de l'Arbre-monde
  const froid = biomeRules(state).froid ?? 1;
  for (let j = 0; j < jobs.length; j++) {
    const job = jobs[j];
    // banquise : le froid ralentit la pousse hors du tapis (le tapis de la colonie garde la chaleur)
    const gel = froid !== 1 && job.index >= (job.dehors ?? 0) ? froid : 1;
    job.progress += speed * gel;
    let done = false;
    for (;;) {
      if (job.index >= job.path.length) { done = true; break; }
      const p = job.path[job.index];
      const prevKey = job.index === 0
        ? job.fromKey
        : tkey(job.path[job.index - 1].x, job.path[job.index - 1].y);
      let blocked = false;
      if (prevKey !== -1) {
        const prev = state.segments.get(prevKey);
        blocked = prev === undefined || !prev.connected || !cache.index.has(prevKey);
      } else if (job.ancre === true) blocked = !racineAncree(state, p.x, p.y); // l'Arche s'est éloignée : la pousse s'arrête
      if (blocked || !passable(state, p.x, p.y, null)) {
        // la pousse s'arrête : le reste est remboursé
        gain(state, TENTACLE.cost, (job.path.length - job.index) * state.evo.mods.growthCost);
        done = true;
        break;
      }
      if (job.progress < TENTACLE.growTicks) break;
      job.progress -= TENTACLE.growTicks;
      const last = job.index === job.path.length - 1;
      addSegment(state, cache, p.x, p.y, prevKey, last || job.index % 8 === 0, job.auto === true, last, job.ancre === true && job.index === 0);
      (state.young ??= new Map()).set(tkey(p.x, p.y), [state.tick, job.mult ?? state.evo.mods.growthCost, job.id]);
      job.index++;
    }
    let healed = false;
    const tgt0 = cache.reattach === true && job.join !== undefined ? state.segments.get(job.join) : undefined;
    const wasCut = tgt0 !== undefined && !tgt0.connected;
    if (cache.reattach === true) {
      cache.reattach = false;
      state.dirty = true;
      rebuildDerived(state);
      cache = caches.get(state) as Cache;
      joined = true;
      healed = true;
    }
    if (done) {
      jobs.splice(j, 1); j--;
      const target = job.join !== undefined ? state.segments.get(job.join) : undefined;
      if (healed && target !== undefined && target.connected && job.index >= job.path.length) {
        // le tracé a repris la tuile perdue : la branche visée est déjà rebranchée
        state.events.push({ type: 'jonction', x: target.x, y: target.y, kind: wasCut ? 'reconnecte' : 'raccourci' });
      } else if (job.join !== undefined && job.index >= job.path.length) {
        if (applyJoin(state, job.fromKey, job.path, job.join)) {
          joined = true;
          cache = freshCache(state);
        } else {
          state.events.push({ type: 'jonctionRatee', x: tkeyX(job.join), y: tkeyY(job.join) });
        }
      }
    }
  }
  return joined;
}

// ---------------------------------------------------------------- circulation
const VORTEX_AMMO = ORGANS.vortex.ammo ?? {};
/** plafond de débit du tic en cours (posé par tickTentacles pour le vortex). */
let intakeNow = Infinity;

/**
 * Un paquet vient d'arriver sur un segment qui porte un vortex actif : il est livré tout
 * de suite au cerveau, contre un peu de méthane ; sinon il continue normalement.
 */
function arrive(state: GameState, s: Segment): void {
  const o = state.organs.get(s.organ);
  if (o === undefined || o.type !== 'vortex' || !o.connected || o.building > 0) return;
  const item = s.item as ItemId;
  if (intakeNow !== Infinity && !takeIntake(state, intakeNow)) return; // débit du cerveau atteint : le paquet suit la route normale
  if (!pay(state, VORTEX_AMMO)) return;
  deliver(state, item);
  s.item = null;
  s.progress = 0;
  if ((state.tick + s.x * 7 + s.y * 13) % 8 === 0) {
    state.fx.push({
      kind: 'absorbe', x1: s.x + 0.5, y1: s.y + 0.5, x2: state.brain.x + 0.5, y2: state.brain.y + 0.5,
      ttl: 10, humain: false,
    });
  }
}

/** Fait avancer le paquet du segment. */
function advance(s: Segment, flow: number): void {
  const mt = TENTACLE.moveTicks[s.level];
  if (s.progress < mt) {
    s.progress += flow;
    if (s.progress > mt) s.progress = mt;
  }
}

/** Vrai si le paquet du segment peut passer au parent. */
function ready(s: Segment): boolean {
  return s.item !== null && s.progress >= TENTACLE.moveTicks[s.level];
}

/** Le paquet quitte le segment : il grossit à force d'en voir passer. */
function leave(state: GameState, s: Segment): void {
  s.item = null;
  s.progress = 0;
  s.flowed++;
  if (s.level < 3 && s.aerien !== true && // une liane aérienne ne grossit jamais : elle reste fragile
 s.flowed >= TENTACLE.thicken[s.level + 1]) {
    s.level++;
    const maxHp = TENTACLE.hp[s.level] * state.evo.mods.organHp;
    if (maxHp > s.maxHp) { s.hp += maxHp - s.maxHp; s.maxHp = maxHp; }
  }
}

function absorb(state: GameState, s: Segment): void {
  const node = nodeAt(state, s.x, s.y);
  const def = node !== null ? NODES[node.kind] : undefined;
  if (node === null || def === undefined || node.amount <= 0) { s.rooted = false; return; }
  const got = takeFromNode(state, s.x, s.y, 1);
  if (got <= 0) { s.rooted = false; return; }
  s.item = def.item;
  s.progress = 0;
  s.absorbTimer = def.absorbTicks / (state.evo.mods.absorbRate * (overdriveOn(state) ? OVERDRIVE.absorb : 1) * weatherMult(state, 'absorb'));
  if (node.amount - got <= 0 || nodeAt(state, s.x, s.y) === null) s.rooted = false;
  // sim-08 : roche vive (massif), une chance de livrer un minerai de plus
  const oy = biomeRules(state).oreYield ?? 1;
  if (oy > 1 && def.item !== 'biomasse' && rand(state) < oy - 1) deliver(state, def.item);
  if ((state.tick + s.x * 7 + s.y * 13) % 8 === 0) {
    state.fx.push({
      kind: 'absorbe', x1: s.x + 0.5, y1: s.y + 0.5, x2: s.x + 0.5, y2: s.y + 0.5,
      ttl: 10, humain: false,
    });
  }
}

// ---------------------------------------------------------------- forêt vorace (sim-08)
/** Secondes entre deux morsures de la jungle sur un même segment. */
const DEVOUR_EVERY = 5;
/**
 * Jungle : chaque seconde, un segment sur DEVOUR_EVERY (selon sa clé) est examiné ; une branche de nodule
 * (auto) reliée, non enracinée, qui n'a jamais transporté de paquet, perd `devour` pv. Les lignes du joueur
 * (sièges, sites, tapis pour bâtir) ne sont jamais rongées : seules les pousses automatiques inutiles le sont.
 */
function devour(state: GameState): void {
  const dmg = biomeRules(state).devour ?? 0;
  const turn = Math.floor(state.tick / TPS) % DEVOUR_EVERY;
  const hit: number[] = [];
  for (const [k, s] of state.segments) {
    if (!s.auto || s.rooted || s.flowed !== 0 || !s.connected) continue;
    if (((k % DEVOUR_EVERY) + DEVOUR_EVERY) % DEVOUR_EVERY !== turn) continue;
    hit.push(k);
  }
  const alarm = state.alarm; // (la jungle n'est pas une attaque : pas d'alarme)
  for (const k of hit) damageSegment(state, k, dmg);
  state.alarm = alarm;
}

/** Pousse, absorption, circulation, grossissement, dépérissement des segments coupés. */
export function tickTentacles(state: GameState): void {
  let cache = freshCache(state);
  if (state.growth.length > 0 && tickGrowth(state, cache)) cache = freshCache(state);

  if (state.young !== undefined && state.tick % TPS === 5) pruneYoung(state);

  const flow = state.evo.mods.flowSpeed;
  const regen = 1 / TPS;
  // sim-08 : crue, les segments posés sur l'eau transportent plus vite ; forêt vorace
  const wet = weatherMult(state, 'waterFlow');
  const fl = (c: Segment): number => (wet !== 1 && c.aerien !== true && terrainAt(state, c.x, c.y) === Terrain.Eau ? flow * wet : flow);
  if (state.tick % TPS === 0 && (biomeRules(state).devour ?? 0) > 0) devour(state);

  // débit du cerveau : le crédit de paquets se recharge à chaque tic (réserve d'au plus 10 s de débit)
  const cap = intakeCap(state);
  if (cap !== Infinity) {
    const per = cap / (60 * TPS);
    state.intake = Math.min((state.intake ?? 0) + per, Math.max(1, per * TPS * 10));
  } else if (state.intake !== undefined) delete state.intake;
  intakeNow = cap;

  // le cerveau avale tout ce qui arrive (au plus le débit du cerveau : un paquet refusé attend sur la racine)
  const roots = cache.roots;
  for (let i = 0; i < roots.length; i++) {
    const c = roots[i];
    if (c.item === null) continue;
    advance(c, c.ancre === true ? fl(c) * ARCHE.cordon : fl(c)); // le cordon aérien de l'Arche est plus lent
    if (ready(c) && takeIntake(state, cap)) {
      deliver(state, c.item as ItemId);
      leave(state, c);
    }
  }

  // du cerveau vers les extrémités : un segment vidé se remplit dans le même tic
  const order = cache.order;
  const kids = cache.kids;
  for (let i = 0; i < order.length; i++) {
    const s = order[i];
    if (s.hp < s.maxHp) {
      s.hp += regen;
      if (s.hp > s.maxHp) s.hp = s.maxHp;
    }
    const ks = kids[i];
    if (ks !== null) {
      const n = ks.length;
      if (n === 1) {
        const c = ks[0];
        if (c.item !== null) {
          advance(c, fl(c));
          if (s.item === null && ready(c)) {
            s.item = c.item; s.progress = 0;
            leave(state, c);
            if (s.organ !== 0) arrive(state, s);
          }
        }
      } else {
        for (let j = 0; j < n; j++) if (ks[j].item !== null) advance(ks[j], fl(ks[j]));
        if (s.item === null) {
          const start = s.rr % n;
          // matières rares d'abord : un paquet de biomasse ne passe que si aucun paquet rare n'est prêt
          let rare = false;
          if (TENTACLE.priorite) for (let j = 0; j < n; j++) { const c = ks[j]; if (c.item !== null && c.item !== 'biomasse' && ready(c)) { rare = true; break; } }
          for (let j = 0; j < n; j++) {
            const ci = (start + j) % n;
            const c = ks[ci];
            if (ready(c) && (!rare || c.item !== 'biomasse')) {
              s.item = c.item; s.progress = 0;
              leave(state, c);
              s.rr = (ci + 1) % n;
              if (s.organ !== 0) arrive(state, s);
              break;
            }
          }
        }
      }
    }
    if (s.rooted) {
      if (s.absorbTimer > 0) s.absorbTimer--;
      // (un paquet rare arrive juste derrière : la case lui est gardée)
      let garde = false;
      if (TENTACLE.priorite && TENTACLE.gardeRare && ks !== null && s.item === null) for (let j = 0; j < ks.length; j++) { const it = ks[j].item; if (it !== null && it !== 'biomasse') { garde = true; break; } }
      if (s.item === null && s.absorbTimer <= 0 && !garde) {
        absorb(state, s);
        if (s.organ !== 0 && s.item !== null) arrive(state, s);
      }
    }
  }

  // segments coupés : ils dépérissent, leurs paquets sont perdus
  const orphans = cache.orphans;
  if (orphans.length > 0) {
    const wither = TENTACLE.witherPerSec / TPS;
    let kept = 0;
    for (let i = 0; i < orphans.length; i++) {
      const s = orphans[i];
      const k = tkey(s.x, s.y);
      if (state.segments.get(k) !== s) continue;
      s.hp -= wither;
      if (s.hp <= 0) {
        s.item = null;
        dropSegment(state, k, s);
        continue;
      }
      orphans[kept++] = s;
    }
    orphans.length = kept;
    cache.n = state.segments.size;
    if (kept > 0 && state.tick % TPS === 11) healCuts(state, orphans);
  }
}

/**
 * Cicatrisation (voir HEALING) : chaque branche coupée dont la plaie est calme est rebranchée
 * par le plus court pont vers un segment relié voisin. Peu de plaies par seconde, chacune une
 * jonction ordinaire (événement 'jonction', 'reconnecte').
 */
function healCuts(state: GameState, orphans: Segment[]): void {
  let done = 0;
  const g2 = HEALING.guard * HEALING.guard, r = HEALING.bridge;
  // (copie : une jonction refait le cache et la liste des orphelins)
  const heads: Segment[] = [];
  const pending = new Set<number>();
  for (const job of state.growth) if (job.join !== undefined) pending.add(job.join);
  for (const s of orphans) if (s.parent !== -1 && !state.segments.has(s.parent) && !pending.has(tkey(s.x, s.y))) heads.push(s);
  // ordre canonique (la liste des orphelins dépend de l'historique : partie continue ou rechargée)
  heads.sort((a, b) => tkey(a.x, a.y) - tkey(b.x, b.y));
  for (const s of heads) {
    if (done >= HEALING.perSec) return;
    const k = tkey(s.x, s.y);
    if (state.segments.get(k) !== s || s.connected) continue;
    if (state.stock.biomasse < HEALING.reserve + 2 * r * state.evo.mods.growthCost) return;
    let calm = true;
    for (const h of state.humans.values()) {
      const dx = h.x - s.x - 0.5, dy = h.y - s.y - 0.5;
      if (dx * dx + dy * dy < g2) { calm = false; break; }
    }
    if (!calm) continue;
    // segment relié le plus proche (ou le cerveau), à portée de pont
    let from: Pt | null = null, bd = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d === 0 || d > r + 1 || d >= bd) continue;
        const x = s.x + dx, y = s.y + dy;
        const o = state.segments.get(tkey(x, y));
        if ((o !== undefined && o.connected) || isBrainTile(state, x, y)) { bd = d; from = { x, y }; }
      }
    }
    if (from === null) continue;
    const plan = planGrowth(state, from, s);
    if (!plan.ok || plan.joinKind !== 'reconnecte' || plan.path.length > r) continue;
    if (startGrowth(state, from, s, undefined, false).ok) done++;
  }
}

// ---------------------------------------------------------------- droit à l'erreur (annulation)
/*
 * Un geste raté se rattrape pendant ANNULATION.windowTicks : une pousse en cours ou récente
 * s'annule (annulerPousse) et rend tout ce qu'elle a coûté ; un organe frais retiré rend 100 %
 * de son coût ; un segment jeune retiré rend son prix de pousse. state.young garde, pour chaque
 * segment récent, son tic de naissance, le prix payé et l'id de sa pousse : on ne rend jamais
 * plus que ce qui a été payé, une seule fois.
 */
const NO_RECENT = 'Aucune pousse récente ici.';
const TOO_LATE = `Trop tard : cette pousse a plus de ${Math.round(ANNULATION.windowTicks / TPS)} secondes. Retire-la plutôt.`;

/** Tics pendant lesquels l'organe rend encore tout son coût s'il est retiré (0 : plus frais). */
function organFresh(state: GameState, o: Organ): number {
  if (o.born === undefined) return 0;
  return Math.max(0, ANNULATION.windowTicks - (state.tick - o.born));
}

/** Rembourse les segments encore jeunes de la liste (prix payé pour chacun) et oublie leur jeunesse. Renvoie la biomasse rendue. */
function refundYoung(state: GameState, segs: Segment[]): number {
  const young = state.young;
  if (young === undefined) return 0;
  let mult = 0;
  for (const s of segs) {
    const k = tkey(s.x, s.y);
    const y = young.get(k);
    if (y === undefined) continue;
    young.delete(k);
    if (state.segments.get(k) === s && state.tick - y[0] < ANNULATION.windowTicks) mult += y[1];
  }
  if (mult > 0) gain(state, TENTACLE.cost, mult);
  return mult * (TENTACLE.cost.biomasse ?? 0);
}

/** Oublie les segments qui ne sont plus jeunes (ou plus là), sauf ceux d'une pousse encore en cours. */
function pruneYoung(state: GameState): void {
  const young = state.young as Map<number, [number, number, number]>;
  let active: Set<number> | null = null;
  for (const [k, y] of young) {
    if (state.tick - y[0] < ANNULATION.windowTicks && state.segments.has(k)) continue;
    if (state.segments.has(k)) {
      active ??= new Set(state.growth.map((j) => j.id));
      if (active.has(y[2])) continue;
    }
    young.delete(k);
  }
}

/** Id de la pousse qui a créé le segment de la tuile, ou qui doit encore la faire pousser. */
function jobAt(state: GameState, x: number, y: number): number | undefined {
  const k = tkey(x, y);
  const yv = state.young?.get(k);
  if (yv !== undefined && state.segments.has(k)) return yv[2];
  for (const job of state.growth) {
    for (let i = job.index; i < job.path.length; i++) if (job.path[i].x === x && job.path[i].y === y) return job.id;
  }
  return undefined;
}

interface CancelPlan {
  ok: boolean; reason?: string;
  /** tics restants pour annuler. */
  left: number;
  job?: GrowthJob;
  /** segments à retirer : ceux de la pousse et les jeunes branches qui en partent. */
  segs: Segment[];
  /** multiplicateur de TENTACLE.cost rendu. */
  mult: number;
  x: number; y: number;
}

/** Ce que ferait l'annulation de la pousse `id` (PUR). */
function planCancel(state: GameState, id: number): CancelPlan {
  const fail = (reason: string, left = 0): CancelPlan => ({ ok: false, reason, left, segs: [], mult: 0, x: 0, y: 0 });
  const job = state.growth.find((j) => j.id === id);
  if (job !== undefined && job.owner !== undefined) return fail('Cette pousse est conduite par un organe (nodule ou nid) : elle ne s’annule pas.');
  const young = state.young;
  const own: Segment[] = [];
  let newest = -Infinity;
  if (young !== undefined) {
    for (const [k, y] of young) {
      if (y[2] !== id) continue;
      const s = state.segments.get(k);
      if (s === undefined) continue;
      if (s.auto === true) return fail('Cette pousse est conduite par un nodule : elle ne s’annule pas.');
      own.push(s);
      if (y[0] > newest) newest = y[0];
    }
  }
  if (job === undefined && own.length === 0) return fail(NO_RECENT);
  const left = job !== undefined ? ANNULATION.windowTicks : ANNULATION.windowTicks - (state.tick - newest);
  if (left <= 0) return fail(TOO_LATE);

  // tout ce qui pend sous la pousse part avec elle : seulement des jeunes branches, sans organe greffé
  const byParent = new Map<number, Segment[]>();
  for (const s of state.segments.values()) {
    if (s.parent === -1) continue;
    const list = byParent.get(s.parent);
    if (list) list.push(s); else byParent.set(s.parent, [s]);
  }
  const ownKeys = new Set<number>();
  for (const s of own) ownKeys.add(tkey(s.x, s.y));
  const segs = own.slice();
  const seen = new Set(ownKeys);
  for (let i = 0; i < segs.length; i++) {
    const ks = byParent.get(tkey(segs[i].x, segs[i].y));
    if (ks === undefined) continue;
    for (const c of ks) {
      const ck = tkey(c.x, c.y);
      if (seen.has(ck)) continue;
      seen.add(ck);
      segs.push(c);
    }
  }
  let mult = 0;
  for (const s of segs) {
    if (s.organ !== 0) return fail('Un organe est greffé sur cette pousse : retire-le d’abord.', left);
    const k = tkey(s.x, s.y);
    const y = (young as Map<number, [number, number, number]>).get(k);
    if (!ownKeys.has(k) && (y === undefined || state.tick - y[0] >= ANNULATION.windowTicks)) {
      return fail('Une branche plus ancienne tient à cette pousse : retire-la plutôt.', left);
    }
    mult += (y as [number, number, number])[1];
  }
  if (job !== undefined) mult += (job.path.length - job.index) * (job.mult ?? state.evo.mods.growthCost);
  // tuile repère : le bout de la pousse
  let x = 0, y = 0;
  if (job !== undefined) {
    const p = job.path[Math.max(0, Math.min(job.index, job.path.length) - 1)];
    if (p !== undefined) { x = p.x; y = p.y; }
  } else {
    for (const s of own) if ((young as Map<number, [number, number, number]>).get(tkey(s.x, s.y))?.[0] === newest) { x = s.x; y = s.y; }
  }
  return { ok: true, left, job, segs, mult, x, y };
}

/** Ce que l'interface désigne : une pousse (id), un organe (id), ou une tuile. */
export type CibleAnnulation = { pousse: number } | { organe: number } | { x: number; y: number };

export interface ApercuAnnulation extends CmdResult {
  /** secondes restantes pour annuler sans perte (0 si impossible). */
  secondes: number;
  /** ce qui reviendrait au stock. */
  rendu: Cost;
  /** 'pousse' : annulerPousse ; 'organe' : retirer rend 100 %. */
  kind?: 'pousse' | 'organe';
}

/** Aperçu PUR de l'annulation de la cible : possible ou non (avec la raison), temps restant, ce qui serait rendu. */
export function apercuAnnulation(state: GameState, cible: CibleAnnulation): ApercuAnnulation {
  const none = (reason: string): ApercuAnnulation => ({ ok: false, reason, secondes: 0, rendu: {} });
  let organ: Organ | undefined;
  let id: number | undefined;
  if ('organe' in cible) {
    organ = state.organs.get(cible.organe);
    if (organ === undefined) return none('Organe introuvable.');
  } else if ('pousse' in cible) {
    id = cible.pousse;
  } else {
    const oid = state.organAt.get(tkey(cible.x, cible.y));
    organ = oid !== undefined ? state.organs.get(oid) : undefined;
    if (organ === undefined) id = jobAt(state, cible.x, cible.y);
    if (organ === undefined && id === undefined) return none(NO_RECENT);
  }
  if (organ !== undefined) {
    const left = organFresh(state, organ);
    if (left <= 0) return { ...none('Cet organe n’est plus tout frais : le retirer ne rend que la moitié de son coût.'), kind: 'organe' };
    return { ok: true, secondes: left / TPS, rendu: { ...ORGANS[organ.type].cost }, kind: 'organe' };
  }
  const plan = planCancel(state, id as number);
  if (!plan.ok) return { ok: false, reason: plan.reason, secondes: 0, rendu: {}, kind: 'pousse' };
  const rendu: Cost = {};
  for (const k in TENTACLE.cost) rendu[k as ItemId] = (TENTACLE.cost[k as ItemId] as number) * plan.mult;
  return { ok: true, secondes: plan.left / TPS, rendu, kind: 'pousse' };
}

/** Secondes restantes pour annuler la cible sans perte (0 : plus annulable). */
export function annulable(state: GameState, cible: CibleAnnulation): number {
  return apercuAnnulation(state, cible).secondes;
}

/** Commande annulerPousse : retire la pousse (et ses jeunes branches) et rend tout ce qu'elle a coûté. */
export function cancelGrowth(state: GameState, id?: number, x?: number, y?: number): CmdResult {
  let jid = id;
  if (jid === undefined && Number.isFinite(x) && Number.isFinite(y)) jid = jobAt(state, Math.floor(x as number), Math.floor(y as number));
  if (jid === undefined) return { ok: false, reason: NO_RECENT };
  const plan = planCancel(state, jid);
  if (!plan.ok) return { ok: false, reason: plan.reason };
  if (plan.job !== undefined) state.growth.splice(state.growth.indexOf(plan.job), 1);
  const gone = new Set<number>();
  for (const s of plan.segs) {
    const k = tkey(s.x, s.y);
    gone.add(k);
    state.young?.delete(k);
    s.item = null; // le paquet en transit est perdu, comme pour un retrait
    dropSegment(state, k, s);
  }
  // les cicatrices d'organes en ligne sur ces tuiles n'ont plus de support
  for (let i = state.scars.length - 1; i >= 0; i--) {
    const c = state.scars[i];
    if (gone.has(tkey(c.x, c.y)) && ORGANS[c.type].place === 'ligne') state.scars.splice(i, 1);
  }
  gain(state, TENTACLE.cost, plan.mult);
  state.events.push({
    type: 'annule', kind: 'pousse', x: plan.x, y: plan.y,
    rendu: { biomasse: plan.mult * (TENTACLE.cost.biomasse ?? 0) }, segments: plan.segs.length,
  });
  state.dirty = true;
  rebuildDerived(state);
  return { ok: true };
}
