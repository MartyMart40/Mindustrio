/**
 * ORGANES : pose, pousse de l'organe, digesteurs, couveuses, dégâts.
 * (les tirs des organes de défense sont dans combat.ts ; la digestion en ligne
 * se fait dans tentacles.ts, au passage des paquets)
 */
import { BOSS, CREATURES, CREATURE_RULES, ECONOMY, KRAKEN, MEGA_RESERVE, OVERDRIVE, POCHE_SPILL, NUEEMERE, SERPENT, TEMPETE } from '../content/content';
import { defiMult } from './defi';
import { besoinEpargne, epargneNee, epargneOrganePose, epargneLaisse, epargneVise, glandeLaisse, mobilisationMycelium, mobilisationUsine, reserveEpargne } from './epargne';
import { overdriveOn } from './evolution';
import { adnEffet } from './adn';
import { denseOf } from './dense';
import { arbreAbattu, arbreChocEclosion, arbrePose } from './arbre';
import { DIGESTS, GLAND_RESERVE, RECIPES, MYCELIUM_SPACING, BROOD_RESERVE, NID_BRIDGE, NID_REPAIR_PER_SEC, NID_RESERVE, DIGEST, NODES, NODULE_MAX_ORES, NODULE_MAX_TREES, NODULE_STOCK_CAP, ORGAN_WITHER_PER_SEC, NODULE_MIN_HOP, NODULE_RESERVE, NODULE_SPEND_SHARE, NODULE_RETRACT_TICKS, NODULE_RETRY_TICKS, FANAL, ORGANS, RUCHE, STAGE_NAMES, VESSIE } from '../content/content';
import { spawnCreature } from './combat';
import { rand } from './rng';
import { hatchOf } from './orders';
import { noterMega, serpentDebloque } from './serpent';
import { krakenNaissance, lacProche } from './kraken';
import { invalidatePath } from './path';
import { biomeRules } from './scale';
import { canAfford, deliver, pay } from './stock';
import { ecraserRuche } from './ruche';
import { ecraserVessie } from './vessie';
import { estNoyauArche, noterArcheLoin } from './arche';
import { addScar, isBrainTile, planGrowth, retractSegment, startGrowth } from './tentacles';
import type { CmdResult, CreatureId, GameState, ItemId, Organ, OrganId, Segment } from './types';
import { NodeKind, Terrain, TPS, tkey } from './types';
import { nodeAt, terrainAt } from './world';


/** Vérifie sans rien modifier : stade, coût, emplacement. */
export function canPlaceOrgan(state: GameState, organ: OrganId, x: number, y: number, gratis = false, ignorerStade = false): CmdResult {
  const def = ORGANS[organ];
  if (!def) return { ok: false, reason: 'Organe inconnu.' };
  if (!ignorerStade && state.evo.stage < def.stage) {
    return { ok: false, reason: `Stade ${STAGE_NAMES[def.stage] ?? def.stage} requis.` };
  }
  if (!gratis && !canAfford(state, def.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
  if (def.merveille === true) {
    for (const o of state.organs.values()) if (o.type === organ) return { ok: false, reason: `Un seul ${def.name} par planète.` };
  }
  if (def.abysse === true) {
    for (const o of state.organs.values()) if (o.type === organ) return { ok: false, reason: `Un seul ${def.name} par planète.` };
  }
  if (def.arche === true) {
    if (state.arche !== undefined) return { ok: false, reason: `Un seul ${def.name} par planète.` };
    for (const o of state.organs.values()) if (o.type === organ) return { ok: false, reason: `Un seul ${def.name} par planète.` };
  }
  if (def.ruchevol === true) {
    let n = 0;
    for (const o of state.organs.values()) if (o.type === organ) n++;
    if (n >= RUCHE.cap) return { ok: false, reason: `${RUCHE.cap} ruches flottantes au plus.` };
  }
  if (def.fanal === true) {
    let n = 0;
    for (const o of state.organs.values()) if (o.type === organ) n++;
    if (n >= FANAL.cap) return { ok: false, reason: `${FANAL.cap} fanaux au plus.` };
  }
  if (def.vessie === true) {
    let n = 0;
    for (const o of state.organs.values()) if (o.type === organ) n++;
    if (n >= VESSIE.cap) return { ok: false, reason: `${VESSIE.cap} vessies-sentinelles au plus.` };
  }

  const k = tkey(x, y);
  const seg = state.segments.get(k);
  if (state.organAt.has(k) || (seg !== undefined && seg.organ !== 0)) {
    return { ok: false, reason: 'Déjà un organe ici.' };
  }
  if (def.place === 'ligne') {
    if (!seg) return { ok: false, reason: 'Se greffe sur un tentacule.' };
    if (!seg.connected) return { ok: false, reason: 'Ce tentacule est coupé du cerveau.' };
    return { ok: true };
  }
  if (seg) return { ok: false, reason: 'Un tentacule occupe cette tuile.' };
  if (isBrainTile(state, x, y)) return { ok: false, reason: 'Le cerveau occupe cette tuile.' };
  if (state.arche !== undefined && estNoyauArche(state, x, y)) return { ok: false, reason: 'Le noyau de l’Arche occupe cette tuile.' };
  if (!state.tapis.has(k)) return { ok: false, reason: 'Hors du tapis vivant.' };
  if (terrainAt(state, x, y) !== Terrain.Sol) return { ok: false, reason: 'Terrain impraticable.' };
  if (nodeAt(state, x, y) !== null) return { ok: false, reason: 'Une ressource occupe cette tuile.' };
  if (def.abysse === true && lacProche(state, x, y) === null) return { ok: false, reason: `Il faut un grand lac (${KRAKEN.lacMin} tuiles d'eau reliées) à ${KRAKEN.rayonPose} tuiles au plus.` };
  if (organ === 'mycelium') {
    const n = MYCELIUM_SPACING - 1;
    for (let dy = -n; dy <= n; dy++) {
      for (let dx = -n; dx <= n; dx++) {
        if (dx * dx + dy * dy >= MYCELIUM_SPACING * MYCELIUM_SPACING) continue;
        const oid = state.organAt.get(tkey(x + dx, y + dy));
        if (oid !== undefined && state.organs.get(oid)?.type === 'mycelium') return { ok: false, reason: 'Trop près d’un autre mycélium.' };
      }
    }
  }
  return { ok: true };
}

/** `bac` : pose du bac à sable, achevée d'emblée, sans prix ni condition de stade (voir bac.ts). */
export function placeOrgan(state: GameState, organ: OrganId, x: number, y: number, bac = false): CmdResult {
  const check = canPlaceOrgan(state, organ, x, y, bac, bac);
  if (!check.ok) return check;
  const def = ORGANS[organ];
  if (!bac && !pay(state, def.cost)) return { ok: false, reason: 'Ressources insuffisantes.' };
  // sim-03 : les parois suivent aussi wallHp (Citadelle), comme dans rescaleHp
  const maxHp = def.hp * state.evo.mods.organHp * (def.blocks ? state.evo.mods.wallHp ?? 1 : 1) * (1 + adnEffet(state.evo.mods, organ).pv) * defiMult(state, 'organHp');
  const o: Organ = {
    id: state.nextId++, type: organ, x, y,
    hp: maxHp, maxHp, connected: true, cooldown: 0, building: bac ? 0 : def.buildTicks, born: state.tick,
  };
  state.organs.set(o.id, o);
  const k = tkey(x, y);
  denseOf(state.organAt).put(k, o.id);
  for (let i = state.scars.length - 1; i >= 0; i--) if (state.scars[i].x === x && state.scars[i].y === y) state.scars.splice(i, 1);
  if (def.blocks) invalidatePath(state);
  if (def.place === 'ligne') {
    const seg = state.segments.get(k);
    if (seg) seg.organ = o.id;
  }
  if (def.merveille === true && organ === 'arbremonde') {
    arbrePose(state, o);
    if (bac && state.arbre !== undefined) { o.hp = o.maxHp; state.arbre.raid = undefined; } // bac à sable : l'Arbre-monde naît achevé, sans assaut de chantier
  }
  epargneOrganePose(state, organ);
  if (state.arche !== undefined) noterArcheLoin(state, x, y); // posé sur le tapis de l'Arche volante : haut fait « Arche des cieux »
  return { ok: true };
}

export function removeOrgan(state: GameState, o: Organ): void {
  state.organs.delete(o.id);
  if (o.ruche !== undefined) ecraserRuche(state, o); // la ruche flottante tombe avec sa souche
  if (o.vessie !== undefined) ecraserVessie(state, o); // la vessie éclate avec sa souche
  if (ORGANS[o.type].blocks) invalidatePath(state);
  const k = tkey(o.x, o.y);
  if (state.organAt.get(k) === o.id) denseOf(state.organAt).drop(k);
  const seg = state.segments.get(k);
  if (seg && seg.organ === o.id) seg.organ = 0;
  if (o.type === 'spawner') state.dirty = true; // son tapis disparaît : tout est recalculé au prochain tic
  // organAt et Segment.organ sont tenus à jour ici : rien d'autre n'est dérivé d'un
  // organe, donc pas de dirty (une reconstruction complète coûterait cher en plein assaut).
}

/** Inflige des dégâts à un organe ; le retire s'il meurt. */
export function damageOrgan(state: GameState, id: number, dmg: number): void {
  const o = state.organs.get(id);
  if (!o) return;
  // Zeppelin-forteresse : un organe éclairé par le projecteur encaisse davantage
  if (o.lit !== undefined) { if (state.tick < o.lit) dmg *= BOSS.zeppelin.litMult; else delete o.lit; }
  o.hp -= dmg;
  if (o.hp <= 0) {
    // détruit par les humains : un nid pourra le refaire pousser (sauf une merveille, trop chère pour un geste automatique)
    if (ORGANS[o.type].merveille !== true && ORGANS[o.type].ruchevol !== true && ORGANS[o.type].vessie !== true && ORGANS[o.type].abysse !== true && ORGANS[o.type].arche !== true) addScar(state, o);
    removeOrgan(state, o);
    if (o.type === 'arbremonde') arbreAbattu(state, o);
    // poche de réserve crevée : une part du stock se répand (sim-04)
    if (o.type === 'poche') {
      const perte = Math.min(POCHE_SPILL, Math.max(0, state.stock.biomasse));
      state.stock.biomasse -= perte;
      state.events.push({ type: 'pocheCrevee', x: o.x, y: o.y, perte });
    }
  }
}

// ---------------------------------------------------------------- mycéliums (sim-04)
/**
 * Biomasse par seconde rendue par n mycéliums actifs : le N-ième rend
 * yield / (1 + (N - 1) / ECONOMY.myceliumHalf). Pure, pour l'interface et le bot.
 */
export function myceliumYield(n: number): number {
  const y = ORGANS.mycelium.yield ?? 0;
  let total = 0;
  for (let k = 0; k < Math.floor(n); k++) total += y / (1 + k / ECONOMY.myceliumHalf);
  return total;
}

/** Vrai si un humain rôde à moins de ECONOMY.myceliumGuard tuiles du centre de la tuile (x,y). */
function humanNear(state: GameState, x: number, y: number): boolean {
  if (!(ECONOMY.myceliumGuard > 0)) return false;
  const cx = x + 0.5, cy = y + 0.5, r2 = ECONOMY.myceliumGuard * ECONOMY.myceliumGuard;
  for (const h of state.humans.values()) {
    const dx = h.x - cx, dy = h.y - cy;
    if (dx * dx + dy * dy < r2) return true;
  }
  return false;
}

// ---------------------------------------------------------------- digesteurs et glandes
/** Vrai si le joueur peut régler le débit de ce type d'organe (digesteur, glande). */
export function isTunable(type: OrganId): boolean {
  return ORGANS[type] !== undefined && ORGANS[type].maxRate !== undefined;
}

/** Règle le débit (borné entre 0 et le maximum) et / ou la recette (bornée aux recettes existantes) d'un organe. */
export function tuneOrgan(state: GameState, id: number, rate?: number, recipe?: number): CmdResult {
  const o = state.organs.get(id);
  if (!o) return { ok: false, reason: 'Cet organe n’existe plus.' };
  if (!isTunable(o.type)) return { ok: false, reason: 'Cet organe n’a pas de débit à régler.' };
  const max = ORGANS[o.type].maxRate as number;
  if (rate !== undefined && Number.isFinite(rate)) o.rate = Math.max(0, Math.min(max, rate));
  if (recipe !== undefined && Number.isFinite(recipe)) {
    const r = Math.round(recipe);
    o.recipe = o.type === 'glande' ? Math.max(0, Math.min(RECIPES.length - 1, r)) : Math.max(-1, Math.min(DIGESTS.length - 1, r));
  }
  return { ok: true };
}

/** Traite une unité : prend les entrées dans le stock, y dépose la sortie. Renvoie null si c'est fait, sinon la raison. */
function processOne(state: GameState, o: Organ): 'stock' | 'reserve' | null {
  const stock = state.stock;
  if (o.type === 'glande') {
    const r = RECIPES[o.recipe ?? 0] ?? RECIPES[0];
    for (const k in r.in) if (stock[k as ItemId] < (r.in[k as ItemId] as number)) return 'stock';
    if (r.in.biomasse !== undefined && stock.biomasse - r.in.biomasse < GLAND_RESERVE) return 'reserve';
    if (state.epargne !== undefined && !glandeLaisse(state, r)) return 'reserve'; // l'épargne en cours garde sa part du stock
    for (const k in r.in) stock[k as ItemId] -= r.in[k as ItemId] as number;
    stock[r.out] += 1;
    state.stats.produced[r.out] += 1;
    return null;
  }
  // digesteur : le minerai choisi, ou celui dont il reste le plus (les deux s'écoulent ainsi en alternance)
  let d = o.recipe !== undefined && o.recipe >= 0 ? DIGESTS[o.recipe] : undefined;
  if (d === undefined) {
    let most = 0;
    for (const c of DIGESTS) if (stock[c.in] > most) { most = stock[c.in]; d = c; }
  }
  if (d === undefined || stock[d.in] < 1) return 'stock';
  stock[d.in] -= 1;
  stock[d.out] += 1;
  state.stats.produced[d.out] += 1;
  return null;
}

/**
 * Digesteurs et glandes : chacun accumule son débit (Organ.rate unités par seconde, borné par
 * maxRate) et traite une unité entière à la fois en puisant dans le stock du cerveau. L'ordre de
 * passage tourne d'un tic à l'autre : quand le stock manque, ils se le partagent équitablement.
 */
function tickPlants(state: GameState, plants: Organ[]): void {
  const n = plants.length;
  const second = state.tick % TPS === 0;
  // le premier servi change à chaque unité fabriquée : personne n'a la priorité quand le stock manque
  const made = state.stats.produced;
  let turn = 0;
  for (const k in made) turn += made[k as ItemId];
  for (let i = 0; i < n; i++) {
    const o = plants[(turn + i) % n];
    const max = ORGANS[o.type].maxRate as number;
    const rate = Math.max(0, Math.min(max, o.rate ?? max));
    let idle: Organ['idle'] = null;
    if (rate > 0) {
      o.cooldown += (rate * state.evo.mods.plantRate * mobilisationUsine(state)) / TPS;
      while (o.cooldown >= 1 - 1e-9) {
        idle = processOne(state, o);
        if (idle !== null) { o.cooldown = 1; break; } // on ne met pas de retard en banque
        o.cooldown = Math.max(0, o.cooldown - 1);
        o.done = (o.done ?? 0) + 1;
      }
    } else o.cooldown = 0;
    o.idle = idle;
    if (second) { o.actual = o.done ?? 0; o.done = 0; }
  }
}

// ---------------------------------------------------------------- nodules
/** Tuiles d'un secteur circulaire (dy puis dx croissants, comme les boucles d'origine), mémorisées par rayon. */
interface Sector { n: number; dx: Int32Array; dy: Int32Array; dk: Float64Array; d2: Int32Array }
const SECTORS = new Map<number, Sector>();
function sectorOf(radius: number): Sector {
  let s = SECTORS.get(radius);
  if (s !== undefined) return s;
  const r = Math.floor(radius), r2 = radius * radius;
  const dxs: number[] = [], dys: number[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r2) { dxs.push(dx); dys.push(dy); }
  const n = dxs.length;
  s = { n, dx: Int32Array.from(dxs), dy: Int32Array.from(dys), dk: new Float64Array(n), d2: new Int32Array(n) };
  for (let i = 0; i < n; i++) { s.dk[i] = dxs[i] * 65536 + dys[i]; s.d2[i] = dxs[i] * dxs[i] + dys[i] * dys[i]; }
  SECTORS.set(radius, s);
  return s;
}

/** Rayon effectif du secteur d'un nodule (par défaut) ou d'un nid, en tuiles. */
export function sectorRadius(state: GameState, type: OrganId = 'nodule'): number {
  return (ORGANS[type].sector ?? 0) * state.evo.mods.sector;
}

/** Priorité d'un nœud pour un nodule : les matières rares d'abord, les arbres en dernier. */
const NODE_RANK: Record<number, number> = {
  // fragments célestes (temporaires) : avant tout le reste
  [NodeKind.FragmentIchor]: 5, [NodeKind.FragmentNeurogel]: 5, [NodeKind.FragmentOr]: 5,
  [NodeKind.VeineIchor]: 4, [NodeKind.EventMethane]: 3, [NodeKind.GisementOr]: 2, [NodeKind.GisementFer]: 1, [NodeKind.Arbre]: 0,
};
const SECTOR_TICKS = ORGANS.nodule.sectorTicks ?? 45;
/** un tracé de nodule ne sort pas de son secteur de plus de ce nombre de tuiles. */
const SECTOR_SLACK = 2;

/**
 * Nodules : chacun, à son tour (les décisions sont étalées selon l'id), lance au plus
 * une pousse vers le meilleur nœud libre de son secteur, et rétracte une à une les
 * branches automatiques devenues inutiles.
 */
function tickNodules(state: GameState, nodules: Organ[]): void {
  let busy: Set<number> | null = null;   // nodules qui ont déjà une pousse en cours
  let aimed: Set<number> | null = null;  // tuiles visées par une pousse
  let held: Set<number> | null = null;   // segments d'où part (ou vient d'arriver) une pousse
  const survey = (): void => {
    busy = new Set(); aimed = new Set(); held = new Set();
    for (const job of state.growth) {
      if (job.owner !== undefined) busy.add(job.owner);
      const end = job.path[job.path.length - 1];
      aimed.add(tkey(end.x, end.y));
      held.add(job.index === 0 ? job.fromKey : tkey(job.path[job.index - 1].x, job.path[job.index - 1].y));
      // la branche qu'une jonction va rejoindre est tenue, elle aussi
      if (job.join !== undefined) held.add(job.join);
    }
  };
  const radius = sectorRadius(state);
  for (const o of nodules) {
    const phase = state.tick + o.id * 7;
    const decide = phase % SECTOR_TICKS === 0;
    const retract = phase % NODULE_RETRACT_TICKS === 0;
    if (!decide && !retract) continue;
    if (busy === null) survey();
    if (retract) retractOne(state, o, radius, held as unknown as Set<number>);
    if (decide && !(busy as unknown as Set<number>).has(o.id)) {
      const target = sprout(state, o, radius, aimed as unknown as Set<number>);
      if (target >= 0) {
        (busy as unknown as Set<number>).add(o.id);
        (aimed as unknown as Set<number>).add(target);
        // le point de départ de la pousse qu'on vient de lancer : aucun nodule ne doit le rétracter ce tic-ci
        const job = state.growth[state.growth.length - 1];
        if (job !== undefined) {
          (held as unknown as Set<number>).add(job.fromKey);
          if (job.join !== undefined) (held as unknown as Set<number>).add(job.join);
        }
      }
    }
  }
}

/** Vrai si le nodule n'a pas à viser un gisement de plus de ce type : déjà assez d'enracinés, ou stock plein. */
function glutted(state: GameState, kind: NodeKind, rooted: Record<number, number>): boolean {
  if ((rooted[kind] ?? 0) >= NODULE_MAX_ORES) return true;
  const item = NODES[kind].item;
  const made = DIGEST[item];
  // (l'épargne en cours relève le plafond de ce que sa cible attend encore : l'or du Serpent ne s'arrête pas à 1500)
  return state.stock[item] + (made !== undefined ? state.stock[made] : 0) >= NODULE_STOCK_CAP + besoinEpargne(state, made ?? item);
}

/** Lance la pousse du nodule vers le meilleur nœud de son secteur. Renvoie la clé visée, ou -1. */
function sprout(state: GameState, o: Organ, radius: number, aimed: Set<number>): number {
  // l'épargne en cours garde sa part du stock : les gros sauts attendent l'excédent, les petits (NODULE_MIN_HOP) passent toujours
  const libre = state.stock.biomasse - reserveEpargne(state, 'biomasse');
  if (state.stock.biomasse < NODULE_RESERVE) return -1;
  // segments reliés du secteur (points de départ possibles) et nœuds libres
  const segs: Segment[] = [];
  let nodes: number[] = []; // x, y à plat, pour la meilleure priorité rencontrée
  let rank = -1;
  const rooted: Record<number, number> = {}; // nœuds déjà enracinés dans le secteur, par type
  const sec = sectorOf(radius);
  const base = tkey(o.x, o.y);
  const segIx = denseOf(state.segments), orgIx = denseOf(state.organAt);
  for (let i = 0; i < sec.n; i++) {
    const k = base + sec.dk[i];
    const seg = segIx.get(o.x + sec.dx[i], o.y + sec.dy[i]);
    if (seg !== undefined) {
      if (!seg.connected) continue;
      segs.push(seg);
      if (seg.rooted) {
        const under = nodeAt(state, o.x + sec.dx[i], o.y + sec.dy[i]);
        if (under !== null) rooted[under.kind] = (rooted[under.kind] ?? 0) + 1;
      }
      continue;
    }
    const x = o.x + sec.dx[i], y = o.y + sec.dy[i];
    const node = nodeAt(state, x, y);
    if (node === null || node.amount <= 0 || NODES[node.kind] === undefined) continue;
    const nr = NODE_RANK[node.kind] ?? 0;
    if (nr > 0 && glutted(state, node.kind, rooted)) continue;
    if (nr < rank || aimed.has(k) || orgIx.get(x, y) !== undefined) continue;
    if (o.avoid !== undefined) {
      const until = o.avoid[k];
      if (until !== undefined) {
        if (until > state.tick) continue;
        delete o.avoid[k];
      }
    }
    if (nr > rank) { rank = nr; nodes = []; }
    nodes.push(x, y);
  }
  if (rank < 0 || segs.length === 0) return -1;
  if (rank === 0 && (rooted[NodeKind.Arbre] ?? 0) >= NODULE_MAX_TREES) return -1; // la ligne a déjà de quoi faire
  // à priorité égale : le nœud le plus proche du réseau du secteur
  let bx = 0, by = 0, from: Segment = segs[0], bd = Infinity;
  for (let i = 0; i < nodes.length; i += 2) {
    const x = nodes[i], y = nodes[i + 1];
    for (let j = 0; j < segs.length; j++) {
      const d = Math.abs(segs[j].x - x) + Math.abs(segs[j].y - y);
      if (d < bd) { bd = d; bx = x; by = y; from = segs[j]; }
    }
  }
  const key = tkey(bx, by);
  const plan = planGrowth(state, from, { x: bx, y: by });
  const end = plan.path[plan.path.length - 1];
  let fits = plan.path.length > 0 && end.x === bx && end.y === by;
  if (fits) {
    const lim = (radius + SECTOR_SLACK) * (radius + SECTOR_SLACK);
    for (let i = 0; i < plan.path.length && fits; i++) {
      const p = plan.path[i];
      if ((p.x - o.x) * (p.x - o.x) + (p.y - o.y) * (p.y - o.y) > lim) fits = false;
      else if (i < plan.path.length - 1) {
        // ne pas s'enraciner au passage sur un gisement dont on ne veut plus
        const n = nodeAt(state, p.x, p.y);
        if (n !== null && (NODE_RANK[n.kind] ?? 0) > 0 && glutted(state, n.kind, rooted)) fits = false;
      }
    }
  }
  if (!fits) {
    // inatteignable, ou seulement par un détour hors secteur : on l'oublie un moment
    (o.avoid ??= {})[key] = state.tick + NODULE_RETRY_TICKS;
    return -1;
  }
  // on attend la biomasse : jamais sous la réserve, et jamais une grosse part du stock d'un coup
  const spare = state.stock.biomasse - NODULE_RESERVE;
  if (!plan.ok || plan.cost > spare || plan.cost > Math.max(NODULE_MIN_HOP, (libre - NODULE_RESERVE) * NODULE_SPEND_SHARE)) return -1;
  return startGrowth(state, from, { x: bx, y: by }, o.id).ok ? key : -1;
}

const NEIGHBOURS = [1, 0, -1, 0, 0, 1, 0, -1];

/** Rétracte un segment automatique du secteur devenu inutile (un seul par appel). */
function retractOne(state: GameState, o: Organ, radius: number, held: Set<number>): void {
  let best = -1, bd = -1;
  const sec = sectorOf(radius);
  const base = tkey(o.x, o.y);
  const segIx = denseOf(state.segments);
  for (let i = 0; i < sec.n; i++) {
    const d = sec.d2[i];
    if (d <= bd) continue;
    const k = base + sec.dk[i];
    const x = o.x + sec.dx[i], y = o.y + sec.dy[i];
    const seg = segIx.get(x, y);
    if (seg === undefined || seg.auto !== true || seg.rooted || seg.item !== null || seg.organ !== 0 || held.has(k)) continue;
    let leaf = true;
    for (let n = 0; n < 8 && leaf; n += 2) {
      const c = segIx.get(x + NEIGHBOURS[n], y + NEIGHBOURS[n + 1]);
      if (c !== undefined && c.parent === k) leaf = false;
    }
    if (leaf) { best = k; bd = d; }
  }
  if (best >= 0) retractSegment(state, best);
}

// ---------------------------------------------------------------- nids de larves
const NID_TICKS = ORGANS.nid.sectorTicks ?? 60;
/** tics pendant lesquels un nid oublie une branche qu'il n'a pas su rebrancher. */
const NID_RETRY_TICKS = 15 * TPS;

/**
 * Nids : à chaque décision (étalée selon l'id), un nid soigne segments et organes de son
 * secteur, puis fait UNE chose : rebrancher une branche coupée (jonction payée au prix
 * normal), sinon refaire pousser un organe détruit (plein tarif), en gardant NID_RESERVE.
 */
function tickNids(state: GameState, nids: Organ[]): void {
  const radius = sectorRadius(state, 'nid');
  const r2 = radius * radius;
  const sec = sectorOf(radius);
  const segIx = denseOf(state.segments), orgIx = denseOf(state.organAt);
  const heal = (NID_REPAIR_PER_SEC * NID_TICKS * (state.evo.mods.nidHeal ?? 1)) / TPS; // sim-03 : Symbiose
  for (const o of nids) {
    if ((state.tick + o.id * 7) % NID_TICKS !== 0) continue;
    const linked: Segment[] = [], cut: Segment[] = [];
    for (let i = 0; i < sec.n; i++) {
      const x = o.x + sec.dx[i], y = o.y + sec.dy[i];
      const seg = segIx.get(x, y);
      if (seg !== undefined) {
        if (seg.connected) {
          linked.push(seg);
          if (seg.hp < seg.maxHp) seg.hp = Math.min(seg.maxHp, seg.hp + heal);
        } else cut.push(seg);
      }
      const oid = orgIx.get(x, y);
      if (oid !== undefined) {
        const other = state.organs.get(oid);
        if (other !== undefined && other.connected && other.hp < other.maxHp) other.hp = Math.min(other.maxHp, other.hp + heal);
      }
    }
    let busy = false;
    for (const job of state.growth) if (job.owner === o.id) { busy = true; break; }
    if (busy) continue;
    if (cut.length > 0 && linked.length > 0 && rejoin(state, o, linked, cut)) continue;
    regrowScar(state, o, r2);
  }
}

/** Pousse un court pont du réseau vers la branche coupée la plus proche. Vrai si une pousse est lancée. */
function rejoin(state: GameState, o: Organ, linked: Segment[], cut: Segment[]): boolean {
  let from: Segment | null = null, to: Segment | null = null, bd = Infinity;
  for (const c of cut) {
    const k = tkey(c.x, c.y);
    if (o.avoid !== undefined) {
      const until = o.avoid[k];
      if (until !== undefined) {
        if (until > state.tick) continue;
        delete o.avoid[k];
      }
    }
    for (const l of linked) {
      const d = Math.abs(l.x - c.x) + Math.abs(l.y - c.y);
      if (d < bd) { bd = d; from = l; to = c; }
    }
  }
  if (from === null || to === null) return false;
  const plan = planGrowth(state, from, to);
  if (plan.joinKind !== 'reconnecte' || plan.path.length > NID_BRIDGE || (!plan.ok && plan.reason !== 'Pas assez de biomasse.')) {
    (o.avoid ??= {})[tkey(to.x, to.y)] = state.tick + NID_RETRY_TICKS;
    return false;
  }
  if (!plan.ok || state.stock.biomasse - plan.cost < NID_RESERVE) return false; // on attend la biomasse
  return startGrowth(state, from, to, o.id, false).ok;
}

/** Refait pousser un organe détruit du secteur, si l'emplacement est redevenu valide et le stock suffisant. */
function regrowScar(state: GameState, o: Organ, r2: number): void {
  for (const scar of state.scars) {
    if ((scar.x - o.x) * (scar.x - o.x) + (scar.y - o.y) * (scar.y - o.y) > r2) continue;
    if (state.stock.biomasse - (ORGANS[scar.type].cost.biomasse ?? 0) < NID_RESERVE) continue;
    if (!canPlaceOrgan(state, scar.type, scar.x, scar.y).ok) continue;
    placeOrgan(state, scar.type, scar.x, scar.y); // retire la cicatrice
    return;
  }
}

/** Pousse des organes en construction, nodules, nids, couveuses et matrices. */
export function tickOrgans(state: GameState): void {
  if (state.organs.size === 0) return;
  const decay = ORGAN_WITHER_PER_SEC / TPS;
  let broods: Organ[] | null = null;
  let nodules: Organ[] | null = null;
  let nids: Organ[] | null = null;
  let fungi: Organ[] | null = null;
  let plants: Organ[] | null = null;
  let due = false;
  for (const o of state.organs.values()) {
    if (!o.connected) {
      if (o.rate !== undefined || ORGANS[o.type].maxRate !== undefined) { o.idle = 'coupe'; o.actual = 0; o.done = 0; }
      o.hp -= decay;
      if (o.hp <= 0) { removeOrgan(state, o); if (o.type === 'arbremonde') arbreAbattu(state, o); }
      continue;
    }
    if (o.building > 0) {
      o.building--;
      if (o.building === 0 && o.type === 'spawner') state.dirty = true; // il pousse son tapis
      // éclosion très longue (cocon royal) : le décompte commence à la fin de la pousse, jamais d'éclosion immédiate
      if (o.building === 0 && (ORGANS[o.type].spawnTicks ?? 0) >= 120 * TPS) o.cooldown = ORGANS[o.type].spawnTicks as number;
      continue;
    }
    if (o.type === 'nodule') { (nodules ??= []).push(o); continue; }
    if (o.type === 'nid') { (nids ??= []).push(o); continue; }
    if (o.type === 'mycelium') { (fungi ??= []).push(o); continue; }
    if (ORGANS[o.type].maxRate !== undefined) { (plants ??= []).push(o); continue; }
    if (ORGANS[o.type].spawn !== undefined) {
      (broods ??= []).push(o);
      if (o.cooldown > 0) o.cooldown = Math.max(0, o.cooldown - (overdriveOn(state) ? OVERDRIVE.brood : 1) * arbreChocEclosion(state)); else due = true;
    }
  }
  // mycéliums : une fois par seconde, rendement décroissant selon le nombre de mycéliums
  // actifs ; un mycélium près duquel rôde un humain ne rend rien (sim-04)
  if (state.tick % TPS === 0) {
    let n = 0;
    if (fungi !== null) {
      if (state.humans.size === 0) n = fungi.length;
      else for (const o of fungi) if (!humanNear(state, o.x, o.y)) n++;
    }
    const got = myceliumYield(n) * (state.evo.mods.fungus ?? 1) * (biomeRules(state).fungus ?? 1) * mobilisationMycelium(state); // sim-03 : Mycose ; sim-08 : marais, cendres ; épargne : mobilisation
    if (got > 0) deliver(state, 'biomasse', got);
    state.brain.myc = got;
  }
  if (plants !== null) tickPlants(state, plants);
  if (nodules !== null) tickNodules(state, nodules);
  if (nids !== null) tickNids(state, nids);
  if (broods === null || !due) return;

  // chaque couveuse (ou matrice) entretient SES créatures : celles d'un camp de siège ne
  // comptent pas contre celles du cerveau (les créatures sans foyer, d'anciennes sauvegardes, ne comptent pas)
  const alive = new Map<number, number>();
  // nuée : les moucherons d'une ruche ne comptent pas dans sa nichée, ils ont leur propre compte
  const swarmAlive = new Map<number, number>();
  // plafond par type (méga-bibittes, nuées) : toutes couveuses confondues, même sans foyer
  const byType = new Map<CreatureId, number>();
  for (const c of state.creatures.values()) {
    const cd = CREATURES[c.type];
    if (c.home !== undefined) {
      const m = cd.swarm !== undefined ? swarmAlive : alive;
      m.set(c.home, (m.get(c.home) ?? 0) + 1);
    }
    if (cd.cap !== undefined && c.mother === undefined) byType.set(c.type, (byType.get(c.type) ?? 0) + 1); // (les larguées de la Nuée-mère ne comptent pas)
  }
  const mult = state.evo.mods.brood;
  for (const o of broods) {
    if (o.cooldown > 0) continue;
    const def = ORGANS[o.type];
    // sim-06 : la consigne choisit la créature (Organ.hatch) ; une autre que celle par défaut a son propre prix
    const t = hatchOf(o) as CreatureId;
    const n = alive.get(o.id) ?? 0;
    const cdef = CREATURES[t];
    const swarm = cdef.swarm;
    if (swarm !== undefined) {
      if ((swarmAlive.get(o.id) ?? 0) > CREATURE_RULES.swarmRefill) continue;
    } else if (n >= Math.floor((def.brood ?? 0) * mult + 1e-9)) continue;
    // plafond : une nuée entière doit tenir sous le plafond du type
    if (cdef.cap !== undefined && (byType.get(t) ?? 0) + (swarm?.max ?? 1) > cdef.cap) continue;
    if (cdef.serpent === true) {
      // Serpent céleste : verrouillé tant que deux méga-bibittes différentes ne sont pas écloses ; puis une très longue couvaison, avant le paiement
      if (!serpentDebloque(state)) continue;
      if (o.couve !== true) { o.couve = true; o.cooldown = SERPENT.couvaison / Math.max(0.1, state.evo.mods.hatch ?? 1); continue; }
    }
    // Reine des tempêtes : une longue couvaison, avant le paiement
    if (cdef.tempete === true && o.couve !== true) { o.couve = true; o.cooldown = TEMPETE.couvaison / Math.max(0.1, state.evo.mods.hatch ?? 1); continue; }
    // Nuée-mère : une longue couvaison, avant le paiement
    if (cdef.nueemere === true && o.couve !== true) { o.couve = true; o.cooldown = NUEEMERE.couvaison / Math.max(0.1, state.evo.mods.hatch ?? 1); continue; }
    // Kraken des lacs : il naît dans l'eau du grand lac voisin (sans lac, pas d'éclosion) après une longue couvaison, avant le paiement
    let nage: { x: number; y: number } | null = null;
    if (cdef.kraken === true) {
      nage = krakenNaissance(state, o);
      if (nage === null) continue;
      if (o.couve !== true) { o.couve = true; o.cooldown = KRAKEN.couvaison / Math.max(0.1, state.evo.mods.hatch ?? 1); continue; }
    }
    const price = t === def.spawn ? def.spawnCost : cdef.cost ?? def.spawnCost;
    if (price) {
      // sim-03 : Essaim, éclosions moins chères (hatchCost)
      const cm = Math.max(0, (state.evo.mods.hatchCost ?? 1) * defiMult(state, 'hatchCost'));
      // la cible de l'épargne puise dans sa réserve (sans la réserve de ponte) ; une autre méga-bibitte attend que l'épargne soit faite
      if (!epargneVise(state, t)) {
        if (state.stock.biomasse - (price.biomasse ?? 0) * cm < (cdef.mega ? MEGA_RESERVE : BROOD_RESERVE)) continue;
        if (cdef.mega && !epargneLaisse(state, price, cm)) continue;
      }
      if (!pay(state, price, cm)) continue;
    }
    if (swarm !== undefined) {
      // nuée : de min à max moucherons d'un coup, en couronne autour de la ruche
      const k = swarm.min + Math.floor(rand(state) * (swarm.max - swarm.min + 1));
      for (let i = 0; i < k; i++) {
        const a = rand(state) * Math.PI * 2, r = 0.3 + rand(state) * 0.9;
        const m = spawnCreature(state, t, o.x + 0.5 + Math.cos(a) * r, o.y + 0.5 + Math.sin(a) * r);
        m.home = o.id;
      }
      swarmAlive.set(o.id, (swarmAlive.get(o.id) ?? 0) + k);
      byType.set(t, (byType.get(t) ?? 0) + k);
      state.events.push({ type: 'nuee', x: o.x + 0.5, y: o.y + 0.5, n: k });
      o.cooldown = (cdef.hatchTicks ?? def.spawnTicks ?? 0) / Math.max(0.1, state.evo.mods.hatch ?? 1);
      continue;
    }
    const born = spawnCreature(state, t, nage !== null ? nage.x : o.x + 0.5, nage !== null ? nage.y : o.y + 0.5);
    born.home = o.id;
    if (t === 'noctule') state.noctuleEclos = (state.noctuleEclos ?? 0) + 1; // haut fait
    alive.set(o.id, n + 1);
    if (cdef.cap !== undefined) byType.set(t, (byType.get(t) ?? 0) + 1);
    if (o.couve !== undefined) delete o.couve;
    epargneNee(state, t);
    if (cdef.mega) {
      state.events.push({ type: 'megaEclot', creature: t, x: born.x, y: born.y });
      if (noterMega(state, t)) state.events.push({ type: 'serpentPret' });
    }
    o.cooldown = (cdef.hatchTicks ?? def.spawnTicks ?? 0) / Math.max(0.1, state.evo.mods.hatch ?? 1); // sim-03 : Essaim, Gestation rapide
  }
}
