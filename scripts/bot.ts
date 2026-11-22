// Joueur automatique, pour mesurer l'équilibrage :
//   npx vite-node scripts/bot.ts [graine] [minutes] [--quiet]
// Il joue « correctement » sans plus : il dévore les arbres proches, relie le fer puis l'or,
// greffe digesteurs et glandes, passe les stades, pose ses défenses autour du cerveau et
// taille les branches mortes. La dernière ligne (RESUME ...) sert aux tableaux de mesures.
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { generateChunk, nodeAt } from '../src/sim/world';
import { canPlaceOrgan } from '../src/sim/organs';
import { canEvolve, evolutionCost } from '../src/sim/evolution';
import { maxRoots, planGrowth, rootCount } from '../src/sim/tentacles';
import { CHUNK, NodeKind, TPS, tkey } from '../src/sim/types';
import type { Cost, ItemId, OrganId, Pt, Segment } from '../src/sim/types';
import { EVOLUTIONS, HUMANS, NODES, ORGANS, TENTACLE } from '../src/content/content';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiet = process.argv.includes('--quiet');
const seed = Number(args[0] ?? 1), minutes = Number(args[1] ?? 30);
const s = createGame(seed);

// ------------------------------------------------------------ connaissance de la carte
/** `value` : quantité du nœud, ou de tout le bosquet autour pour un arbre. */
interface Spot { x: number; y: number; kind: NodeKind; amount: number; d: number; value: number }
/** nœuds connus par type, triés par distance au cerveau (lecture PURE de la carte : ne charge rien). */
const spots = new Map<NodeKind, Spot[]>();
let scanned = 0;
/** arbres rangés par case de 8 x 8 tuiles, pour chercher ceux qui bordent le réseau. */
const groves = new Map<number, Spot[]>();
function scan(radius: number): void {
  if (radius <= scanned) return;
  scanned = radius;
  spots.clear();
  const c0 = Math.floor(-radius / CHUNK), c1 = Math.floor(radius / CHUNK);
  for (let cy = c0; cy <= c1; cy++) for (let cx = c0; cx <= c1; cx++) {
    const c = generateChunk(seed, cx, cy);
    for (let i = 0; i < c.nodeKind.length; i++) {
      const kind = c.nodeKind[i] as NodeKind;
      if (kind === NodeKind.Aucun) continue;
      const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
      const list = spots.get(kind) ?? [];
      list.push({ x, y, kind, amount: c.nodeAmount[i], d: Math.hypot(x, y), value: c.nodeAmount[i] });
      spots.set(kind, list);
    }
  }
  for (const list of spots.values()) list.sort((a, b) => a.d - b.d);
  // un arbre vaut aussi par ses voisins : on accepte un long trajet vers un bosquet
  const trees = spots.get(NodeKind.Arbre) ?? [];
  const at = new Map<number, number>();
  for (const sp of trees) at.set(tkey(sp.x, sp.y), sp.amount);
  for (const sp of trees) {
    let v = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) v += at.get(tkey(sp.x + dx, sp.y + dy)) ?? 0;
    sp.value = v;
  }
  groves.clear();
  for (const sp of trees) {
    const c = tkey(sp.x >> 3, sp.y >> 3);
    const l = groves.get(c);
    if (l) l.push(sp); else groves.set(c, [sp]);
  }
}

/** cibles déjà visées : clé -> tic limite pour y arriver ; -1 = abandonnée. */
const aimed = new Map<number, number>();
const failures = new Map<number, number>();
/** tracé resté en chemin (plus de maxPath tuiles) : cible -> bout d'où repartir. */
const relay = new Map<number, Pt>();

// ------------------------------------------------------------ lecture du réseau
const BIT: Record<ItemId, number> = {
  biomasse: 1, minerai_fer: 2, minerai_or: 4, fer: 8, or: 16, methane: 32, ichor: 64, chitine: 128, neurogel: 256,
};
const ORE = BIT.minerai_fer | BIT.minerai_or;
const MINERAL = ORE | BIT.fer | BIT.or | BIT.methane | BIT.ichor;
interface Net {
  order: Segment[];
  kids: Map<number, Segment[]>;
  /** matières qui sortent du segment vers le cerveau. */
  mask: Map<number, number>;
  depth: Map<number, number>;
  /** vrai s'il y a un digesteur sur le segment ou en aval. */
  digested: Map<number, boolean>;
  /** nombre de bouts de ligne enracinés, par type de nœud. */
  rooted: Map<NodeKind, number>;
}
const keyOf = (g: Segment): number => tkey(g.x, g.y);

function readNet(): Net {
  const kids = new Map<number, Segment[]>();
  const order: Segment[] = [];
  for (const g of s.segments.values()) {
    if (!g.connected) continue;
    if (g.parent === -1) order.push(g);
    else { const l = kids.get(g.parent); if (l) l.push(g); else kids.set(g.parent, [g]); }
  }
  const depth = new Map<number, number>(), digested = new Map<number, boolean>();
  for (let i = 0; i < order.length; i++) {
    const g = order[i], k = keyOf(g);
    const o = g.organ !== 0 ? s.organs.get(g.organ) : undefined;
    depth.set(k, g.parent === -1 ? 0 : (depth.get(g.parent) as number) + 1);
    digested.set(k, (o !== undefined && o.type === 'digesteur') || (g.parent !== -1 && digested.get(g.parent) === true));
    const ks = kids.get(k);
    if (ks) for (const c of ks) order.push(c);
  }
  const mask = new Map<number, number>();
  const rooted = new Map<NodeKind, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const g = order[i], k = keyOf(g);
    let m = mask.get(k) ?? 0;
    if (g.rooted) {
      const n = nodeAt(s, g.x, g.y);
      if (n && NODES[n.kind]) {
        m |= BIT[NODES[n.kind].item];
        // un nœud traversé par une ligne chargée n'absorbe presque rien : seuls les bouts comptent
        if (!kids.has(k)) rooted.set(n.kind, (rooted.get(n.kind) ?? 0) + 1);
      }
    }
    const o = g.organ !== 0 ? s.organs.get(g.organ) : undefined;
    if (o !== undefined && o.type === 'digesteur') {
      if (m & BIT.minerai_fer) m = (m & ~BIT.minerai_fer) | BIT.fer;
      if (m & BIT.minerai_or) m = (m & ~BIT.minerai_or) | BIT.or;
    }
    mask.set(k, m);
    if (g.parent !== -1) mask.set(g.parent, (mask.get(g.parent) ?? 0) | m);
  }
  return { order, kids, mask, depth, digested, rooted };
}

// ------------------------------------------------------------ pousse
/** Segment relié le plus proche de la cible (parmi ceux qui portent `need`, si donné). */
function nearestFrom(net: Net, to: Pt, need = 0, avoid = 0, maxDepth = Infinity): { from: Pt; d2: number } {
  // le cerveau ne porte qu'un nombre limité de tentacules : ensuite on se branche sur l'existant
  const fromBrain = need === 0 && (net.order.length === 0 || rootCount(s) < maxRoots(s));
  let best: Pt = { x: 0, y: 0 }, bd = fromBrain ? to.x * to.x + to.y * to.y : Infinity;
  for (const g of net.order) {
    const m = net.mask.get(keyOf(g)) ?? 0;
    if ((need !== 0 && (m & need) === 0) || (m & avoid) !== 0 || (net.depth.get(keyOf(g)) as number) > maxDepth) continue;
    const d = (g.x - to.x) ** 2 + (g.y - to.y) ** 2;
    if (d < bd) { bd = d; best = g; }
  }
  return { from: { x: best.x, y: best.y }, d2: bd };
}

/**
 * Pousse vers le nœud libre de ce type le plus proche du réseau. `worth` : part de la
 * quantité du nœud que le trajet a le droit de coûter (0 = peu importe).
 */
function grow(net: Net, kind: NodeKind, maxR: number, worth = 0, need = 0, keep = 0): boolean {
  const list = spots.get(kind);
  if (!list) return false;
  let best: Spot | null = null, bestFrom: Pt = { x: 0, y: 0 }, bd = Infinity, tried = 0;
  for (const sp of list) {
    if (sp.d > maxR) break;
    const k = tkey(sp.x, sp.y);
    if (aimed.has(k) || s.segments.has(k)) continue;
    const near = nearestFrom(net, sp, need);
    if (near.d2 < bd) { bd = near.d2; best = sp; bestFrom = near.from; }
    if (++tried >= 40) break;
  }
  if (best === null) return false;
  const k = tkey(best.x, best.y);
  const tip = relay.get(k);
  if (tip !== undefined) {
    const g = s.segments.get(tkey(tip.x, tip.y));
    if (g !== undefined && g.connected) bestFrom = tip; else relay.delete(k);
  }
  const plan = planGrowth(s, bestFrom, best);
  if (plan.path.length === 0) { aimed.set(k, -1); return false; }
  const end = plan.path[plan.path.length - 1];
  const reaches = end.x === best.x && end.y === best.y;
  // détour trop long, ou cul-de-sac : on oublie ce nœud
  const before = Math.abs(bestFrom.x - best.x) + Math.abs(bestFrom.y - best.y);
  const after = Math.abs(end.x - best.x) + Math.abs(end.y - best.y);
  if (!reaches && after > before - 10) { aimed.set(k, -1); return false; }
  if (worth > 0 && plan.cost > best.value * worth) { aimed.set(k, -1); return false; }
  if (!plan.ok || s.stock.biomasse - plan.cost < keep) return false; // pas assez de biomasse : on attend
  if (!applyCommand(s, { type: 'pousser', from: bestFrom, to: best }).ok) return false;
  if (reaches) { aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 10 * TPS); relay.delete(k); }
  else {
    // étape intermédiaire : on repartira du bout
    relay.set(k, end);
    const f = (failures.get(k) ?? 0) + 1;
    failures.set(k, f);
    if (f > 6) aimed.set(k, -1);
  }
  return true;
}

/** Lance une pousse vers ce nœud ; note l'échec si le chemin n'existe pas. */
function growTo(from: Pt, sp: Spot, keep: number, budget = Infinity): boolean {
  const k = tkey(sp.x, sp.y);
  const plan = planGrowth(s, from, sp);
  const end = plan.path[plan.path.length - 1];
  if (plan.path.length === 0 || end.x !== sp.x || end.y !== sp.y) {
    const f = (failures.get(k) ?? 0) + 1;
    failures.set(k, f);
    if (plan.path.length === 0 || f > 2) { aimed.set(k, -1); return false; }
  }
  if (plan.cost > budget) { aimed.set(k, s.tick + 60 * TPS); return false; } // trop cher d'ici : on y repensera
  if (!plan.ok || s.stock.biomasse - plan.cost < keep) return false;
  if (!applyCommand(s, { type: 'pousser', from, to: sp }).ok) return false;
  if (end.x === sp.x && end.y === sp.y) aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 10 * TPS);
  return true;
}

/**
 * Arbres : d'abord ceux qui bordent le réseau (quelques tuiles de trajet), sinon une
 * expédition vers le bosquet le plus rentable. `n` pousses au plus.
 */
function growTrees(net: Net, n: number, maxR: number): number {
  // cases occupées par le réseau (et le cerveau), avec leurs segments
  const cells = new Map<number, Pt[]>();
  if (net.order.length === 0 || rootCount(s) < maxRoots(s)) cells.set(tkey(0, 0), [{ x: 0, y: 0 }]);
  const growing = new Set<number>();
  for (const job of s.growth) for (const p of job.path) growing.add(tkey(p.x, p.y));
  for (const g of net.order) {
    // jamais d'arbres en amont d'une ligne de minerai (ils s'y étoufferaient), ni au bout
    // d'une ligne interminable, ni sur une pousse en cours dont on ignore encore le rôle
    const k = keyOf(g);
    if (((net.mask.get(k) ?? 0) & MINERAL) !== 0 || (net.depth.get(k) as number) > 110 || growing.has(k)) continue;
    const c = tkey(g.x >> 3, g.y >> 3);
    const l = cells.get(c);
    if (l) l.push(g); else cells.set(c, [g]);
  }
  const found: { sp: Spot; from: Pt; d: number }[] = [];
  const seen = new Set<number>();
  for (const c of cells.keys()) {
    const cx = Math.floor(c / 65536) - 32768, cy = (c % 65536) - 32768;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nc = tkey(cx + dx, cy + dy);
      if (seen.has(nc)) continue;
      seen.add(nc);
      const trees = groves.get(nc);
      if (!trees) continue;
      for (const sp of trees) {
        const k = tkey(sp.x, sp.y);
        if (aimed.has(k) || s.segments.has(k)) continue;
        let bd = Infinity, from: Pt = sp;
        for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) {
          const segs = cells.get(tkey(cx + dx + ex, cy + dy + ey));
          if (!segs) continue;
          for (const g of segs) {
            const d = Math.abs(g.x - sp.x) + Math.abs(g.y - sp.y);
            if (d < bd) { bd = d; from = g; }
          }
        }
        if (bd * 2 <= sp.amount * 0.5 + 1) found.push({ sp, from: { x: from.x, y: from.y }, d: bd });
      }
    }
  }
  let done = 0;
  if (found.length > 0) {
    found.sort((a, b) => a.d - b.d || a.sp.d - b.sp.d);
    for (let i = 0; i < found.length && done < n && i < 12; i++) if (growTo(found[i].from, found[i].sp, 0, found[i].sp.amount * 0.5 + 1)) done++;
    if (done > 0) return done;
  }
  // rien à portée de main : expédition vers un bosquet
  let best: Spot | null = null, bestFrom: Pt = { x: 0, y: 0 }, bs = 0, tried = 0;
  for (const sp of spots.get(NodeKind.Arbre) ?? []) {
    if (sp.d > maxR) break;
    if (sp.value < 120) continue;
    const k = tkey(sp.x, sp.y);
    if (aimed.has(k) || s.segments.has(k)) continue;
    const near = nearestFrom(net, sp, 0, MINERAL, 80);
    const score = sp.value * 0.5 - Math.sqrt(near.d2) * 2.6;
    if (score > bs) { bs = score; best = sp; bestFrom = near.from; }
    if (++tried >= 60) break;
  }
  if (best !== null && growTo(bestFrom, best, 0, best.value * 0.5)) done++;
  return done;
}

// ------------------------------------------------------------ organes
const count = (t: OrganId): number => { let n = 0; for (const o of s.organs.values()) if (o.type === t) n++; return n; };

/** Pose un organe de tapis près du cerveau, du côté de l'assaut annoncé. */
function placeNear(type: OrganId, spread = 0.6): boolean {
  if (s.evo.stage < ORGANS[type].stage) return false;
  const a = s.waves.dir;
  let bx = 0, by = 0, bs = -Infinity;
  for (let y = -15; y <= 15; y++) for (let x = -15; x <= 15; x++) {
    const sc = (x * Math.cos(a) + y * Math.sin(a)) - Math.hypot(x, y) * spread;
    if (sc <= bs || !canPlaceOrgan(s, type, x, y).ok) continue;
    bs = sc; bx = x; by = y;
  }
  if (bs === -Infinity) return false;
  return applyCommand(s, { type: 'organe', organ: type, x: bx, y: by }).ok;
}

/**
 * Défense réactive : une épine (ou un aiguillon contre ce qui vole) près de chaque
 * humain qui ronge l'infestation hors de portée des organes déjà posés.
 */
function defend(reserve: Cost): void {
  if (s.humans.size === 0) return;
  let placed = 0, looked = 0;
  for (const h of s.humans.values()) {
    if (placed >= 2 || looked >= 8) break;
    const def = HUMANS[h.type];
    const type: OrganId = def.flying ? 'aiguillon' : 'epine';
    const odef = ORGANS[type];
    if (s.evo.stage < odef.stage || !canAffordCost(odef.cost, def.flying ? reserve : {})) continue;
    if (s.stock.biomasse < (odef.cost.biomasse ?? 0) + 30) continue;
    const hx = Math.floor(h.x), hy = Math.floor(h.y);
    // encore loin de l'infestation : on attend qu'il arrive
    let close = false;
    for (let d = 0; d <= 6 && !close; d += 3) {
      close = s.tapis.has(tkey(hx + d, hy)) || s.tapis.has(tkey(hx - d, hy)) || s.tapis.has(tkey(hx, hy + d)) || s.tapis.has(tkey(hx, hy - d));
    }
    if (!close) continue;
    looked++;
    const reach = (odef.range as number) * s.evo.mods.organRange;
    let cover = 0;
    for (const o of s.organs.values()) {
      const od = ORGANS[o.type];
      if (!od.range || (def.flying ? !od.hitsAir : !od.hitsGround)) continue;
      if (Math.hypot(o.x + 0.5 - h.x, o.y + 0.5 - h.y) <= od.range * s.evo.mods.organRange) cover++;
    }
    if (cover >= (def.hp > 1000 ? 14 : def.hp > 200 ? 5 : 2)) continue;
    let bx = 0, by = 0, bs = Infinity;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const x = hx + dx, y = hy + dy;
      const d = Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y);
      if (d < 2 || d > reach - 0.5) continue;
      // plutôt du côté du cerveau : l'humain vient vers nous
      const sc = Math.abs(d - 4.5) + Math.hypot(x, y) * 0.05;
      if (sc >= bs || !canPlaceOrgan(s, type, x, y).ok) continue;
      bs = sc; bx = x; by = y;
    }
    if (bs === Infinity) continue;
    if (applyCommand(s, { type: 'organe', organ: type, x: bx, y: by }).ok) { placed++; stats.organsPlaced++; }
  }
}

/** Digesteur sur chaque ligne de minerai qui n'en a pas encore en aval. */
function placeDigester(net: Net): boolean {
  if (s.evo.stage < 2 || !canAffordCost(ORGANS.digesteur.cost)) return false;
  for (const g of net.order) {
    if (!g.rooted || net.digested.get(keyOf(g))) continue;
    if (((net.mask.get(keyOf(g)) ?? 0) & ORE) === 0) continue;
    const n = nodeAt(s, g.x, g.y);
    if (!n || (n.kind !== NodeKind.GisementFer && n.kind !== NodeKind.GisementOr)) continue;
    // en aval tant que la ligne ne porte que du minerai : un seul digesteur sert tout l'amas,
    // sans ralentir une ligne de biomasse (il retient chaque paquet de minerai)
    let cur = g;
    while (cur.parent !== -1) {
      const p = s.segments.get(cur.parent);
      if (!p || p.organ !== 0 || ((net.mask.get(cur.parent) ?? 0) & ~ORE) !== 0) break;
      cur = p;
    }
    if (cur.organ !== 0) continue;
    if (applyCommand(s, { type: 'organe', organ: 'digesteur', x: cur.x, y: cur.y }).ok) return true;
  }
  return false;
}

/**
 * Greffe une glande là où les deux matières se rejoignent, le plus près possible du cerveau.
 * `avoid` : recette dont on ne veut pas (une glande fabrique tout ce qu'elle peut) ; on
 * cherche d'abord un segment où elle est impossible.
 */
function placeGland(net: Net, need: number, avoid = 0): boolean {
  if (s.evo.stage < 2 || !canAffordCost(ORGANS.glande.cost)) return false;
  let best: Segment | null = null, bd = Infinity;
  for (const g of net.order) {
    const k = keyOf(g);
    const m = net.mask.get(k) ?? 0;
    if (g.organ !== 0 || (m & need) !== need) continue;
    const d = (net.depth.get(k) as number) + (avoid !== 0 && (m & avoid) === avoid ? 100000 : 0);
    if (d < bd) { bd = d; best = g; }
  }
  return best !== null && applyCommand(s, { type: 'organe', organ: 'glande', x: best.x, y: best.y }).ok;
}

// ------------------------------------------------------------ taille des branches mortes
const deadSince = new Map<number, number>();
function prune(net: Net): void {
  const busy = new Set<number>();
  for (const job of s.growth) {
    busy.add(job.fromKey);
    for (let i = 0; i < job.index; i++) busy.add(tkey(job.path[i].x, job.path[i].y));
  }
  const idle = (g: Segment): boolean =>
    !g.rooted && g.organ === 0 && g.item === null && !busy.has(keyOf(g)) && g.x * g.x + g.y * g.y > 18 * 18;
  let cuts = 0;
  for (const g of net.order) {
    const k = keyOf(g);
    if (net.kids.has(k) || !idle(g)) { deadSince.delete(k); continue; }
    const since = deadSince.get(k);
    if (since === undefined) { deadSince.set(k, s.tick); continue; }
    if (s.tick - since < 10 * TPS || cuts >= 4) continue;
    // remonte la branche tant qu'elle ne sert qu'à ce bout mort
    let cur = g;
    for (;;) {
      const p = cur.parent === -1 ? undefined : s.segments.get(cur.parent);
      if (!p || !idle(p) || (net.kids.get(cur.parent) as Segment[]).length !== 1) break;
      cur = p;
    }
    deadSince.delete(k);
    applyCommand(s, { type: 'retirer', x: cur.x, y: cur.y });
    stats.pruned++;
    cuts++;
  }
  if (deadSince.size > 4 * s.segments.size + 100) {
    for (const k of deadSince.keys()) if (!s.segments.has(k)) deadSince.delete(k);
  }
}

// ------------------------------------------------------------ dépenses
function canAffordCost(cost: Cost, reserve: Cost = {}): boolean {
  for (const k in cost) {
    if (s.stock[k as ItemId] - (cost[k as ItemId] as number) < (reserve[k as ItemId] ?? 0)) return false;
  }
  return true;
}
const NEXT_STAGE = ['', 'stade2', 'stade3', 'stade4'];

function evolveStep(reserve: Cost, saving: boolean): void {
  const next = NEXT_STAGE[s.evo.stage];
  if (next && canEvolve(s, next).ok) {
    // pas en plein assaut, et sans vider la réserve de biomasse qui paie la défense
    const cost = evolutionCost(s, next);
    if (s.evo.stage === 1 || (s.waves.phase === 'calme' && s.stock.biomasse >= (cost.biomasse ?? 0) + 150)) {
      applyCommand(s, { type: 'evoluer', id: next });
    }
    return;
  }
  if (saving) return;
  reserve = { ...reserve, biomasse: 150 };
  for (const e of EVOLUTIONS) {
    if (e.toStage !== undefined || !canEvolve(s, e.id).ok) continue;
    if (!canAffordCost(evolutionCost(s, e.id), reserve)) continue;
    applyCommand(s, { type: 'evoluer', id: e.id });
    return;
  }
}

// ------------------------------------------------------------ boucle
const stats = { placed: 0, cuts: 0, organsLost: 0, organsPlaced: 0, famine: 0, pruned: 0, stageAt: [0, 0, 0, 0, 0], bioSum: 0, bioMax: 0, samples: 0, minBrain: s.brain.hp, upkeepSum: 0 };
const total = minutes * 60 * TPS;
let lastAbs = 0, lastTrees = 0;
const T = NodeKind;

function think(i: number): void {
  const min = i / TPS / 60;
  const st = s.stock;
  const stage = s.evo.stage;
  scan(64 + Math.floor(min / 4) * 32);
  for (const [k, limit] of aimed) {
    if (limit !== -1 && s.tick > limit && !s.segments.has(k)) {
      const f = (failures.get(k) ?? 0) + 1;
      failures.set(k, f);
      if (f > 3) aimed.set(k, -1); else aimed.delete(k);
    }
  }
  const net = readNet();
  const live = (k: NodeKind): number => net.rooted.get(k) ?? 0;
  lastTrees = live(NodeKind.Arbre);

  // ce qu'il faut garder de côté pour le prochain stade
  const next = NEXT_STAGE[stage];
  const reserve: Cost = next ? { ...evolutionCost(s, next) } : {};
  delete reserve.biomasse;
  // tout est réuni sauf la biomasse : on met de côté au lieu de la dépenser en confort
  const stageBio = next ? (evolutionCost(s, next).biomasse ?? 0) + 150 : 0;
  const saving = next !== undefined && next !== '' && stage >= 2 && canAffordCost(reserve) && s.stock.biomasse < stageBio;
  evolveStep(reserve, saving);

  // --- transformation
  const wave = s.waves.number;
  const bio = st.biomasse;
  if (i % 60 === 0 && bio > 80) placeDigester(net);
  const CHITINE = BIT.fer | BIT.biomasse, NEUROGEL = BIT.or | BIT.methane;
  // glandes : une par recette voulue, là où ses deux matières se rejoignent. La glande à
  // chitine dévore la biomasse : on la retire dès qu'il y a assez de chitine.
  const wantChitine = (reserve.chitine ?? 0) + (stage === 2 ? 10 : 120);
  const wantGel = stage >= 3 && st.neurogel < (reserve.neurogel ?? 0) + 120;
  if (stage >= 2 && i % 90 === 0) {
    const needChit = st.chitine < wantChitine * 1.25 && bio >= 40;
    let chit = false, gel = false;
    for (const o of [...s.organs.values()]) {
      if (o.type !== 'glande') continue;
      const m = net.mask.get(tkey(o.x, o.y)) ?? 0;
      const canChit = (m & CHITINE) === CHITINE, canGel = (m & NEUROGEL) === NEUROGEL;
      // à retirer : inutile, ou en train de transformer la biomasse en chitine dont on ne veut plus
      if ((canChit && !needChit) || !((canGel && wantGel) || (canChit && needChit))) {
        applyCommand(s, { type: 'retirer', x: o.x, y: o.y });
        continue;
      }
      chit ||= canChit;
      gel ||= canGel;
    }
    if (!chit && st.chitine < wantChitine && st.fer >= 40 && bio > 120) placeGland(net, CHITINE);
    if (wantGel && !gel && bio > 120) placeGland(net, NEUROGEL, needChit ? 0 : CHITINE);
  }

  // --- disette : on abat les épines perdues au loin, leur entretien n'est plus payé
  if (bio < 25 && i % 150 === 0) {
    let far: { x: number; y: number } | null = null, fd = 20 * 20;
    for (const o of s.organs.values()) {
      const d = o.x * o.x + o.y * o.y;
      if (ORGANS[o.type].place === 'tapis' && d > fd) { fd = d; far = o; }
    }
    if (far) applyCommand(s, { type: 'retirer', x: far.x, y: far.y });
  }

  // --- défense : réactive d'abord, puis un socle autour du cerveau qui suit les assauts
  defend(reserve);
  const rich = bio > 700;
  if (!saving) {
  // (à partir du stade 3, le confort passe après les lignes lointaines : méthane, ichor)
  const spare = stage >= 3 ? 260 : 90;
  if (count('epine') < Math.min(rich ? 70 : 36, 3 + wave * 2 + (rich ? 20 : 0)) && bio > spare) placeNear('epine');
  // les aiguillons collés au cerveau : c'est lui que les drones visent
  if (count('aiguillon') < Math.min(16, wave - 3) && bio > spare + 40 && canAffordCost(ORGANS.aiguillon.cost, reserve)) placeNear('aiguillon', 1.6);
  if (stage >= 3) {
    if (count('couveuse') < 3 && bio > 400 && canAffordCost(ORGANS.couveuse.cost, reserve)) placeNear('couveuse', 1.2);
    if (count('matrice') < 2 && bio > 600 && canAffordCost(ORGANS.matrice.cost, reserve)) placeNear('matrice', 1.2);
    if (count('cracheur') < Math.min(10, Math.floor(wave / 3)) && st.methane > 30 && bio > spare && canAffordCost(ORGANS.cracheur.cost, reserve)) placeNear('cracheur', 0.8);
  }
  }

  // --- pousse : chaque matière a sa propre pousse, les arbres passent quand la biomasse manque
  const r = 26 + Math.floor(min) * 4;
  const free = (): boolean => s.growth.length < 5;
  const ferTotal = st.fer + st.minerai_fer;
  const orTotal = st.or + st.minerai_or;
  // inutile d'enraciner plus d'arbres que les lignes ne peuvent en écouler
  if (free() && bio >= 8 && live(T.Arbre) < 24 + 12 * stage) growTrees(net, bio > 60 ? 3 : 1, r + 30);
  // fer : dès le début, tant que le stock n'est pas confortable
  if (free() && live(T.GisementFer) < (stage >= 2 ? 3 : 2) && ferTotal < 450 && bio > 60) grow(net, T.GisementFer, r + 40, 0, 0, 30);
  // or : tôt, dès que la racine tient debout
  if (free() && (stage >= 2 || ferTotal >= 25) && live(T.GisementOr) < 3 && bio > 140) {
    // pour le neurogel, l'or doit rejoindre une ligne de méthane (les évents durent, l'or s'épuise vite)
    if (wantGel && live(T.EventMethane) > 0) {
      if (!grow(net, T.GisementOr, scanned, 0, BIT.methane, 50)) grow(net, T.GisementOr, scanned, 0, 0, 50);
    } else if (orTotal < 400) grow(net, T.GisementOr, scanned, 0, 0, 50);
  }
  if (free() && stage >= 3 && live(T.EventMethane) < 2 && (wantGel || st.methane < 400) && bio > 150) {
    if (!grow(net, T.EventMethane, scanned, 0, BIT.or | BIT.minerai_or, 30)) grow(net, T.EventMethane, scanned, 0, 0, 30);
  }
  if (free() && stage >= 3 && live(T.VeineIchor) < 2 && st.ichor < (reserve.ichor ?? 0) + 30 && bio > 150) grow(net, T.VeineIchor, scanned, 0, 0, 30);

  if (i % 90 === 0) prune(net);
}

for (let i = 0; i < total && !s.gameOver; i++) {
  const stage = s.evo.stage;
  const organs = s.organs.size;
  tick(s);
  for (const e of s.events) if (e.type === 'coupe') stats.cuts++;
  if (s.organs.size > organs) stats.placed += s.organs.size - organs;
  s.events.length = 0;
  if (s.organs.size < organs) stats.organsLost += organs - s.organs.size;
  if (s.brain.famine && i % TPS === 0) stats.famine++;
  if (i % 30 === 0) think(i);
  if (s.evo.stage !== stage) stats.stageAt[s.evo.stage] = i / TPS / 60;
  if (s.brain.hp < stats.minBrain) stats.minBrain = s.brain.hp;
  if (i % TPS === 0) {
    stats.bioSum += s.stock.biomasse; stats.samples++;
    stats.upkeepSum += s.brain.upkeep ?? 0;
    if (s.stock.biomasse > stats.bioMax) stats.bioMax = s.stock.biomasse;
  }
  if (!quiet && i % (60 * TPS) === 0) {
    const st = s.stock;
    console.log(`${String(i / TPS / 60).padStart(3)} min | stade ${s.evo.stage} | bio ${st.biomasse | 0} fer ${st.fer | 0} or ${st.or | 0} ch4 ${st.methane | 0} chit ${st.chitine | 0} gel ${st.neurogel | 0} ichor ${st.ichor | 0} | seg ${s.segments.size} org ${s.organs.size} cre ${s.creatures.size} | assaut ${s.waves.number} ${s.waves.phase} alerte ${s.waves.alerte | 0} hum ${s.humans.size} | cerveau ${s.brain.hp | 0} | entretien ${(s.brain.upkeep ?? 0).toFixed(1)}/s | tués ${s.stats.humansKilled} mangés ${s.stats.animalsEaten} taillés ${stats.pruned} | jobs ${s.growth.length} arbres vifs ${lastTrees} bio absorbée ${(s.stats.absorbed.biomasse - lastAbs) | 0}/min`);
    lastAbs = s.stats.absorbed.biomasse;
  }
}
const tally = (it: Iterable<{ type: string }>): string => {
  const n: Record<string, number> = {};
  for (const x of it) n[x.type] = (n[x.type] ?? 0) + 1;
  return Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ') || 'aucun';
};
if (!quiet) console.log(`bilan biomasse : absorbée ${s.stats.absorbed.biomasse | 0} | pousse ${s.stats.segmentsGrown * 2} | entretien ${(stats.upkeepSum) | 0}`);
if (!quiet) console.log(`organes : ${tally(s.organs.values())} | créatures : ${tally(s.creatures.values())} | humains : ${tally(s.humans.values())}`);
const f1 = (n: number): string => (n > 0 ? n.toFixed(1) : '-');
if (!quiet) console.log(s.gameOver ? `DÉFAITE à ${(s.tick / TPS / 60).toFixed(1)} min, assaut ${s.waves.number}` : `survécu ${minutes} min, assaut ${s.waves.number}`);
console.log(`RESUME graine ${seed} | survie ${(s.tick / TPS / 60).toFixed(1)} min${s.gameOver ? ' (défaite)' : ''} | stade ${s.evo.stage} | stade2 ${f1(stats.stageAt[2])} stade3 ${f1(stats.stageAt[3])} stade4 ${f1(stats.stageAt[4])} | assaut ${s.waves.number} | bio moy ${(stats.bioSum / stats.samples) | 0} max ${stats.bioMax | 0} | entretien moy ${(stats.upkeepSum / stats.samples).toFixed(1)}/s | cerveau min ${stats.minBrain | 0} | évolutions ${s.evo.done.length} | tués ${s.stats.humansKilled} | coupes ${stats.cuts} organes perdus ${stats.organsLost} | famine ${stats.famine} s`);
