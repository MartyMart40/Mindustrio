// Joueur automatique, pour mesurer l'équilibrage :
//   npx vite-node scripts/bot.ts [graine] [minutes] [--quiet]
// Il joue « correctement » sans plus : il dévore les arbres proches, relie le fer puis l'or,
// greffe digesteurs et glandes, passe les stades, pose ses défenses autour du cerveau et
// taille les branches mortes. La dernière ligne (RESUME ...) sert aux tableaux de mesures.
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { generateChunk, nodeAt } from '../src/sim/world';
import { canPlaceOrgan } from '../src/sim/organs';
import { canEvolve, evolutionCost } from '../src/sim/evolution';
import { planGrowth } from '../src/sim/tentacles';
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
}

/** cibles déjà visées : clé -> tic limite pour y arriver ; -1 = abandonnée. */
const aimed = new Map<number, number>();
const failures = new Map<number, number>();

// ------------------------------------------------------------ lecture du réseau
const BIT: Record<ItemId, number> = {
  biomasse: 1, minerai_fer: 2, minerai_or: 4, fer: 8, or: 16, methane: 32, ichor: 64, chitine: 128, neurogel: 256,
};
const ORE = BIT.minerai_fer | BIT.minerai_or;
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
function nearestFrom(net: Net, to: Pt, need = 0): { from: Pt; d2: number } {
  let best: Pt = { x: 0, y: 0 }, bd = need === 0 ? to.x * to.x + to.y * to.y : Infinity;
  for (const g of net.order) {
    if (need !== 0 && ((net.mask.get(keyOf(g)) ?? 0) & need) === 0) continue;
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
  if (reaches) aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 10 * TPS);
  else {
    // étape intermédiaire : on repartira du bout
    const f = (failures.get(k) ?? 0) + 1;
    failures.set(k, f);
    if (f > 6) aimed.set(k, -1);
  }
  return true;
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
      const sc = Math.abs(d - 3.5) + Math.hypot(x, y) * 0.05;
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
    // quelques tuiles en aval : un seul digesteur sert tout l'amas
    let cur = g;
    for (let i = 0; i < 6 && cur.parent !== -1; i++) {
      const p = s.segments.get(cur.parent);
      if (!p || p.organ !== 0) break;
      cur = p;
    }
    if (cur.organ !== 0) continue;
    if (applyCommand(s, { type: 'organe', organ: 'digesteur', x: cur.x, y: cur.y }).ok) return true;
  }
  return false;
}

/** Glande en service pour ces deux matières, s'il y en a une. */
function glandFor(net: Net, need: number): Segment | null {
  for (const o of s.organs.values()) {
    if (o.type !== 'glande') continue;
    const g = s.segments.get(tkey(o.x, o.y));
    if (g && g.connected && ((net.mask.get(keyOf(g)) ?? 0) & need) === need) return g;
  }
  return null;
}
/** Greffe une glande là où les deux matières se rejoignent, le plus près possible du cerveau. */
function placeGland(net: Net, need: number): boolean {
  if (s.evo.stage < 2 || !canAffordCost(ORGANS.glande.cost)) return false;
  let best: Segment | null = null, bd = Infinity;
  for (const g of net.order) {
    const k = keyOf(g);
    if (g.organ !== 0 || ((net.mask.get(k) ?? 0) & need) !== need) continue;
    const d = net.depth.get(k) as number;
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
    if (s.tick - since < 25 * TPS || cuts >= 3) continue;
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

function evolveStep(reserve: Cost): void {
  const next = NEXT_STAGE[s.evo.stage];
  if (next && canEvolve(s, next).ok) { applyCommand(s, { type: 'evoluer', id: next }); return; }
  for (const e of EVOLUTIONS) {
    if (e.toStage !== undefined || !canEvolve(s, e.id).ok) continue;
    if (!canAffordCost(evolutionCost(s, e.id), reserve)) continue;
    applyCommand(s, { type: 'evoluer', id: e.id });
    return;
  }
}

// ------------------------------------------------------------ boucle
const stats = { cuts: 0, organsLost: 0, organsPlaced: 0, famine: 0, pruned: 0, stageAt: [0, 0, 0, 0, 0], bioSum: 0, bioMax: 0, samples: 0, minBrain: s.brain.hp, upkeepSum: 0 };
const total = minutes * 60 * TPS;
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

  // ce qu'il faut garder de côté pour le prochain stade
  const next = NEXT_STAGE[stage];
  const reserve: Cost = next ? { ...evolutionCost(s, next) } : {};
  delete reserve.biomasse;
  evolveStep(reserve);

  // --- transformation
  const wave = s.waves.number;
  const bio = st.biomasse;
  if (i % 60 === 0 && bio > 80) placeDigester(net);
  const CHITINE = BIT.fer | BIT.biomasse, NEUROGEL = BIT.or | BIT.methane;
  // la glande à chitine dévore la biomasse : on la retire dès qu'il y a assez de chitine
  const wantChitine = (reserve.chitine ?? 0) + (stage === 2 ? 10 : 120);
  if (stage >= 2 && i % 90 === 0) {
    const g = glandFor(net, CHITINE);
    const gn = stage >= 3 ? glandFor(net, NEUROGEL) : null;
    if (g === null && st.chitine < wantChitine && st.fer >= 40 && bio > 120) placeGland(net, CHITINE);
    else if (g !== null && g !== gn && (st.chitine >= wantChitine * 1.25 || bio < 40)) applyCommand(s, { type: 'retirer', x: g.x, y: g.y });
    if (stage >= 3 && gn === null && bio > 120) placeGland(net, NEUROGEL);
  }

  // --- défense : réactive d'abord, puis un socle autour du cerveau qui suit les assauts
  defend(reserve);
  const rich = bio > 700;
  if (count('epine') < Math.min(rich ? 70 : 36, 3 + wave * 2 + (rich ? 20 : 0)) && bio > 90) placeNear('epine');
  if (count('aiguillon') < Math.min(16, wave - 3) && bio > 130 && canAffordCost(ORGANS.aiguillon.cost, reserve)) placeNear('aiguillon', 0.9);
  if (stage >= 3) {
    if (count('couveuse') < (rich ? 5 : 3) && bio > 200 && canAffordCost(ORGANS.couveuse.cost, reserve)) placeNear('couveuse', 1.2);
    if (count('matrice') < 2 && bio > 450 && canAffordCost(ORGANS.matrice.cost, reserve)) placeNear('matrice', 1.2);
    if (count('cracheur') < Math.min(10, Math.floor(wave / 3)) && st.methane > 30 && bio > 150 && canAffordCost(ORGANS.cracheur.cost, reserve)) placeNear('cracheur', 0.8);
  }

  // --- pousse : chaque matière a sa propre pousse, les arbres passent quand la biomasse manque
  const r = 26 + Math.floor(min) * 4;
  const free = (): boolean => s.growth.length < 4;
  const ferTotal = st.fer + st.minerai_fer;
  const orTotal = st.or + st.minerai_or;
  if (free() && bio >= 12 && bio < 1000) grow(net, T.Arbre, r, 0.5);
  if (free() && bio > 250 && bio < 1000) grow(net, T.Arbre, r, 0.5);
  // fer : dès le début, tant que le stock n'est pas confortable
  if (free() && live(T.GisementFer) < (stage >= 2 ? 3 : 2) && ferTotal < 450 && bio > 60) grow(net, T.GisementFer, r + 40, 0, 0, 30);
  // or : tôt, dès que la racine tient debout (l'aiguillon en demande)
  if (free() && (stage >= 2 || ferTotal >= 25) && live(T.GisementOr) < 3 && orTotal < 300 && bio > 140) grow(net, T.GisementOr, scanned, 0, 0, 50);
  // méthane, de préférence branché sur une ligne d'or pour que la glande voie les deux
  if (free() && stage >= 3 && live(T.EventMethane) < 3 && st.methane < 600 && bio > 200) {
    if (!grow(net, T.EventMethane, scanned, 0, BIT.or | BIT.minerai_or, 80)) grow(net, T.EventMethane, scanned, 0, 0, 80);
  }
  if (free() && stage >= 3 && live(T.VeineIchor) < 2 && st.ichor < 60 && bio > 240) grow(net, T.VeineIchor, scanned, 0, 0, 100);

  if (i % 150 === 0) prune(net);
}

for (let i = 0; i < total && !s.gameOver; i++) {
  const stage = s.evo.stage;
  const organs = s.organs.size;
  tick(s);
  for (const e of s.events) if (e.type === 'coupe') stats.cuts++;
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
    console.log(`${String(i / TPS / 60).padStart(3)} min | stade ${s.evo.stage} | bio ${st.biomasse | 0} fer ${st.fer | 0} or ${st.or | 0} ch4 ${st.methane | 0} chit ${st.chitine | 0} gel ${st.neurogel | 0} ichor ${st.ichor | 0} | seg ${s.segments.size} org ${s.organs.size} cre ${s.creatures.size} | assaut ${s.waves.number} ${s.waves.phase} alerte ${s.waves.alerte | 0} hum ${s.humans.size} | cerveau ${s.brain.hp | 0} | entretien ${(s.brain.upkeep ?? 0).toFixed(1)}/s | tués ${s.stats.humansKilled} mangés ${s.stats.animalsEaten} taillés ${stats.pruned}`);
  }
}
const tally = (it: Iterable<{ type: string }>): string => {
  const n: Record<string, number> = {};
  for (const x of it) n[x.type] = (n[x.type] ?? 0) + 1;
  return Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ') || 'aucun';
};
if (!quiet) console.log(`organes : ${tally(s.organs.values())} | créatures : ${tally(s.creatures.values())} | humains : ${tally(s.humans.values())}`);
const f1 = (n: number): string => (n > 0 ? n.toFixed(1) : '-');
if (!quiet) console.log(s.gameOver ? `DÉFAITE à ${(s.tick / TPS / 60).toFixed(1)} min, assaut ${s.waves.number}` : `survécu ${minutes} min, assaut ${s.waves.number}`);
console.log(`RESUME graine ${seed} | survie ${(s.tick / TPS / 60).toFixed(1)} min${s.gameOver ? ' (défaite)' : ''} | stade ${s.evo.stage} | stade2 ${f1(stats.stageAt[2])} stade3 ${f1(stats.stageAt[3])} stade4 ${f1(stats.stageAt[4])} | assaut ${s.waves.number} | bio moy ${(stats.bioSum / stats.samples) | 0} max ${stats.bioMax | 0} | entretien moy ${(stats.upkeepSum / stats.samples).toFixed(1)}/s | cerveau min ${stats.minBrain | 0} | évolutions ${s.evo.done.length} | tués ${s.stats.humansKilled} | coupes ${stats.cuts} organes perdus ${stats.organsLost} | famine ${stats.famine} s`);
