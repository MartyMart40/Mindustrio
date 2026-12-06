/**
 * Planificateurs de l'automatisation au doigt.
 * Tout est PUR ici : lecture seule de l'état (jamais d'écriture dans `state`), aucun
 * `rngNext`, aucun événement. L'interface envoie ensuite des commandes ordinaires.
 */
import { CONQUEST, ORGANS, TENTACLE } from '../content/content';
import { canPlaceOrgan } from './organs';
import { reserveEpargne } from './epargne';
import { assaultRoute } from './path';
import { brainRadius, planGrowth } from './tentacles';
import type { Cost, GameState, GrowthPlan, OrganId } from './types';
import type { Pt } from './types';
import { TPS, tkey, tkeyX, tkeyY } from './types';

export const AUTO = {
  /** organes posés au plus par un geste « Fais-le » */
  maxParGeste: 6,
  /** biomasse que la règle automatique ne dépense jamais */
  reserve: 120,
  /** organes posés au plus par passage de la règle automatique */
  maxRegle: 2,
  /** tics de jeu entre deux passages de la règle, et repos du bouton après un geste */
  regleTicks: 2 * TPS,
  reposTicks: 4 * TPS,
  /** renfort : nombre de tuiles de route sur le tapis examinées depuis l'entrée */
  front: 24,
  /** renfort : écart minimal (distance de Tchebychev) entre deux poses d'un même plan */
  ecart: 2,
};

export interface AutoPose { organ: OrganId; x: number; y: number }
export interface AutoPlan {
  /** poses payables, dans l'ordre où les envoyer */
  poses: AutoPose[];
  /** coût total des poses */
  cout: Cost;
  /** emplacements valides trouvés, payables ou non (toujours >= poses.length) */
  valides: number;
}
/** `epargne` : la dépense est facultative, elle respecte la réserve de l'objectif d'épargne (usine, siège, spawner : oui ; défense et réparations : non). */
export interface AutoOpts { reserve?: number; max?: number; epargne?: boolean }

/** Voisines en anneau (Tchebychev 1 puis 2), triées par distance, puis dy, puis dx. */
const ANNEAU: { dx: number; dy: number }[] = (() => {
  const l: { dx: number; dy: number }[] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx !== 0 || dy !== 0) l.push({ dx, dy });
  const ring = (o: { dx: number; dy: number }): number => Math.max(Math.abs(o.dx), Math.abs(o.dy));
  l.sort((a, b) => ring(a) - ring(b) || a.dx * a.dx + a.dy * a.dy - (b.dx * b.dx + b.dy * b.dy) || a.dy - b.dy || a.dx - b.dx);
  return l;
})();

function vide(): AutoPlan { return { poses: [], cout: {}, valides: 0 }; }

/** Budget : copie du stock, la réserve ne protège que la biomasse ; `epargne` ajoute la part réservée par l'objectif d'épargne, matière par matière. */
export class Budget {
  private readonly stock: Record<string, number>;
  private readonly gardee: Record<string, number> | null;
  constructor(state: GameState, private readonly reserve: number, epargne = false) {
    this.stock = { ...state.stock } as Record<string, number>;
    this.gardee = null;
    if (epargne && state.epargne !== undefined) {
      this.gardee = {};
      for (const m of Object.keys(state.stock)) this.gardee[m] = reserveEpargne(state, m as keyof GameState['stock']);
    }
  }
  payable(cost: Cost): boolean {
    for (const m of Object.keys(cost)) {
      const c = (cost as Record<string, number>)[m] ?? 0;
      if ((this.stock[m] ?? 0) - c < (m === 'biomasse' ? this.reserve : 0) + (this.gardee !== null ? this.gardee[m] ?? 0 : 0)) return false;
    }
    return true;
  }
  retirer(cost: Cost, total: Cost): void {
    for (const m of Object.keys(cost)) {
      const c = (cost as Record<string, number>)[m] ?? 0;
      this.stock[m] = (this.stock[m] ?? 0) - c;
      (total as Record<string, number>)[m] = ((total as Record<string, number>)[m] ?? 0) + c;
    }
  }
}

/** Reposer les organes détruits (cicatrices), de la plus récente à la plus ancienne. */
export function planRemplacer(state: GameState, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const max = opts.max ?? AUTO.maxParGeste;
  const budget = new Budget(state, opts.reserve ?? 0);
  for (let i = state.scars.length - 1; i >= 0; i--) {
    const c = state.scars[i];
    const def = ORGANS[c.type];
    if (!def) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, c.type, c.x, c.y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    plan.valides++;
    if (plan.poses.length < max && budget.payable(def.cost)) {
      budget.retirer(def.cost, plan.cout);
      plan.poses.push({ organ: c.type, x: c.x, y: c.y });
    }
  }
  return plan;
}

/** Poser n organes de tir (épines, aiguillons) près de la route de l'assaut, sur le tapis. */
export function planRenfort(state: GameState, organ: OrganId, n: number, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS[organ];
  if (n <= 0 || !def || def.range === undefined || def.damage === undefined || def.place === 'ligne') return plan;
  let pts: { x: number; y: number }[] = [];
  try { pts = assaultRoute(state); } catch { pts = []; }
  if (pts.length === 0) return plan;

  // route densifiée tuile par tuile (comme drawRoute du rendu)
  const surRoute = new Set<number>();
  const ordre: { x: number; y: number }[] = [];
  const vu = new Set<number>();
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], m = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = 0; k < m; k++) {
      const tx = Math.floor(a.x + ((b.x - a.x) * k) / m), ty = Math.floor(a.y + ((b.y - a.y) * k) / m);
      const key = tkey(tx, ty);
      surRoute.add(key);
      if (!vu.has(key)) { vu.add(key); ordre.push({ x: tx, y: ty }); }
    }
  }
  const R = brainRadius(state) + 1;
  const front: { x: number; y: number }[] = [];
  for (const t of ordre) {
    if (front.length >= AUTO.front) break;
    if (!state.tapis.has(tkey(t.x, t.y))) continue;
    if (Math.abs(t.x - state.brain.x) <= R && Math.abs(t.y - state.brain.y) <= R) continue;
    front.push(t);
  }

  const budget = new Budget(state, opts.reserve ?? 0);
  const cible = Math.min(n, opts.max ?? AUTO.maxParGeste);
  for (const t of front) {
    if (plan.poses.length >= cible) break;
    for (const o of ANNEAU) {
      const x = t.x + o.dx, y = t.y + o.dy;
      if (surRoute.has(tkey(x, y))) continue;
      let loin = true;
      for (const p of plan.poses) if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < AUTO.ecart) { loin = false; break; }
      if (!loin) continue;
      let ok = false;
      try { ok = canPlaceOrgan(state, organ, x, y, true).ok; } catch { ok = false; }
      if (!ok) continue;
      plan.valides++;
      if (!budget.payable(def.cost)) return plan;
      budget.retirer(def.cost, plan.cout);
      plan.poses.push({ organ, x, y });
      break;
    }
  }
  return plan;
}

/**
 * Spawner de tapis pour atteindre une cible hors du tapis : la tuile de tapis valide la plus proche de la cible
 * (égalité : y puis x les plus petits). Plan vide si la cible est déjà sur le tapis, si aucune tuile ne convient
 * ou si elle reste hors de portée (plus de deux fois le rayon du tapis du spawner). Lecture seule.
 */
export function planSpawner(state: GameState, cible: Pt, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS.spawner;
  if (!def || state.tapis.has(tkey(cible.x, cible.y))) return plan;
  const portee = 2 * (def.tapisRadius ?? 4);
  let best: Pt | null = null;
  let bestD = Infinity;
  for (const k of state.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    const d = (x - cible.x) ** 2 + (y - cible.y) ** 2;
    if (d > portee * portee || d > bestD) continue;
    if (d === bestD && best && (y > best.y || (y === best.y && x > best.x))) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, 'spawner', x, y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    best = { x, y }; bestD = d;
  }
  if (!best) return plan;
  plan.valides = 1;
  const budget = new Budget(state, opts.reserve ?? 0, opts.epargne ?? true);
  if (budget.payable(def.cost)) { budget.retirer(def.cost, plan.cout); plan.poses.push({ organ: 'spawner', x: best.x, y: best.y }); }
  return plan;
}

/**
 * Organes d'usine (glandes, digesteurs) sur le tapis, au plus près du cerveau : les tuiles les plus proches
 * d'abord (égalité : y puis x les plus petits), hors du cerveau, écartées de AUTO.ecart entre elles. Lecture seule.
 */
export function planUsine(state: GameState, organ: OrganId, n: number, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS[organ];
  if (n <= 0 || !def || def.place !== 'tapis') return plan;
  const R = brainRadius(state) + 1;
  const bx = state.brain.x, by = state.brain.y;
  const cand: { x: number; y: number; d: number }[] = [];
  for (const k of state.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    if (Math.abs(x - bx) <= R && Math.abs(y - by) <= R) continue;
    cand.push({ x, y, d: (x - bx) ** 2 + (y - by) ** 2 });
  }
  cand.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  const budget = new Budget(state, opts.reserve ?? 0, opts.epargne ?? true);
  const cible = Math.min(n, opts.max ?? AUTO.maxParGeste);
  for (const t of cand) {
    if (plan.poses.length >= cible) break;
    let loin = true;
    for (const p of plan.poses) if (Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) < AUTO.ecart) { loin = false; break; }
    if (!loin) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, organ, t.x, t.y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    plan.valides++;
    if (!budget.payable(def.cost)) return plan;
    budget.retirer(def.cost, plan.cout);
    plan.poses.push({ organ, x: t.x, y: t.y });
  }
  return plan;
}

// ------------------------------------------------------------ siège d'un bastion ou de la forteresse
/** Ce que le siège demande du camp : distance du bout du tentacule à la cible, et organes voulus selon la cible. */
export const SIEGE = {
  /** distance (tuiles) du camp à la cible : hors de portée de ses canons, à portée des bombardes */
  camp: 11.5,
  /** marge (tuiles) entre la portée d'un canon humain et le plus proche des organes de siège */
  marge: 1.5,
  /** organes voulus au camp : le bastion se prend avec peu, la forteresse demande un camp plus fourni */
  veut: {
    bastion: { bombarde: 2, epine: 3, couveuse: 2 },
    forteresse: { bombarde: 5, epine: 6, couveuse: 2 },
  } as Record<'bastion' | 'forteresse', Record<'bombarde' | 'epine' | 'couveuse', number>>,
};
export type OrganeSiege = 'bombarde' | 'epine' | 'couveuse';
export interface CibleSiege { x: number; y: number; kind: 'bastion' | 'forteresse' }

/** Portée utile d'une bombarde (tuiles) : celle de l'organe, plus les mutations, moins une marge. */
export function porteeBombarde(state: GameState): number {
  return (ORGANS.bombarde.range as number) * state.evo.mods.organRange - 0.3;
}
/** Distance sous laquelle un organe de siège est sous le feu de la cible. */
export function distanceDeFeu(cible: CibleSiege): number {
  return (cible.kind === 'forteresse' ? CONQUEST.fortress : CONQUEST.bastion).range + SIEGE.marge;
}

/**
 * Le point du camp de siège : à SIEGE.camp tuiles de la cible, sur la ligne qui la joint au point du réseau
 * le plus proche (le segment relié, ou le cerveau). `from` est ce point du réseau, `dist` sa distance à la cible.
 * Lecture seule.
 */
export function pointDuCamp(state: GameState, cible: CibleSiege): { from: Pt; to: Pt; dist: number } {
  let from: Pt | null = null, best = Infinity;
  for (const g of state.segments.values()) {
    if (!g.connected) continue;
    const d = (g.x - cible.x) ** 2 + (g.y - cible.y) ** 2;
    if (d < best || (d === best && from && (g.y < from.y || (g.y === from.y && g.x < from.x)))) { best = d; from = { x: g.x, y: g.y }; }
  }
  const brain = { x: state.brain.x, y: state.brain.y };
  const db = (brain.x - cible.x) ** 2 + (brain.y - cible.y) ** 2;
  if (from === null || db < best) { from = brain; best = db; }
  const dist = Math.sqrt(best);
  const k = dist > SIEGE.camp ? SIEGE.camp / dist : 1;
  return { from, to: { x: Math.round(cible.x + (from.x - cible.x) * k), y: Math.round(cible.y + (from.y - cible.y) * k) }, dist };
}

/**
 * Le tentacule qui mène au camp de siège (voir pointDuCamp). Renvoie null si le réseau y est déjà (un segment
 * relié à moins de SIEGE.camp + 2 tuiles) ou si le tracé est vide. Le tracé peut ne pas être payable (plan.ok faux).
 * Lecture seule.
 */
export function planCamp(state: GameState, cible: CibleSiege): { from: Pt; to: Pt; plan: GrowthPlan } | null {
  const { from, to, dist } = pointDuCamp(state, cible);
  if (dist <= SIEGE.camp + 2) return null;
  let plan: GrowthPlan;
  try { plan = planGrowth(state, from, to); } catch { return null; }
  if (plan.path.length === 0) return null;
  return { from, to, plan };
}

/**
 * Organes de siège sur le tapis, autour de la cible : bombardes entre la distance de feu et leur portée
 * (le plus loin possible), épines et couveuses près d'elles. Écartés de AUTO.ecart entre eux ; les tuiles
 * sont triées par préférence puis y puis x : le résultat ne dépend pas de l'ordre d'insertion. Lecture seule.
 */
export function planSiege(state: GameState, cible: CibleSiege, organ: OrganeSiege, n: number, opts: AutoOpts = {}): AutoPlan {
  const plan = vide();
  const def = ORGANS[organ];
  if (n <= 0 || !def) return plan;
  const feu = distanceDeFeu(cible);
  const portee = porteeBombarde(state);
  const rmax = organ === 'bombarde' ? portee : organ === 'epine' ? feu + 4 : feu + 8;
  const cand: { x: number; y: number; r: number }[] = [];
  for (const k of state.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    const r = Math.hypot(x - cible.x, y - cible.y);
    if (r < feu || r > rmax) continue;
    cand.push({ x, y, r });
  }
  // bombardes et couveuses : le plus loin possible ; épines : tout près du feu, pour couvrir les bombardes
  const sens = organ === 'epine' ? 1 : -1;
  cand.sort((a, b) => sens * (a.r - b.r) || a.y - b.y || a.x - b.x);
  const budget = new Budget(state, opts.reserve ?? 0, opts.epargne ?? true);
  const max = Math.min(n, opts.max ?? AUTO.maxParGeste);
  for (const t of cand) {
    if (plan.poses.length >= max) break;
    let loin = true;
    for (const p of plan.poses) if (Math.max(Math.abs(p.x - t.x), Math.abs(p.y - t.y)) < AUTO.ecart) { loin = false; break; }
    if (!loin) continue;
    let ok = false;
    try { ok = canPlaceOrgan(state, organ, t.x, t.y, true).ok; } catch { ok = false; }
    if (!ok) continue;
    plan.valides++;
    if (!budget.payable(def.cost)) return plan;
    budget.retirer(def.cost, plan.cout);
    plan.poses.push({ organ, x: t.x, y: t.y });
  }
  return plan;
}

// ------------------------------------------------------------ rebrancher les branches coupées
/** Une branche coupée du réseau : ses segments (liés par parenté) et les organes inactifs qui en dépendent. */
export interface Coupure {
  /** clés des segments de la branche, triées */
  segments: number[];
  /** nombre d'organes inactifs rattachés à cette branche (le plus proche segment coupé) */
  organes: number;
  /** valeur de la branche : un organe pèse POIDS_ORGANE segments */
  valeur: number;
}
export interface PousseRebranche { from: Pt; to: Pt; plan: GrowthPlan; coupure: Coupure }
export interface PlanRebranche {
  /** tentacules à pousser, dans l'ordre (les plus précieuses d'abord) */
  pousses: PousseRebranche[];
  /** biomasse totale des pousses */
  cout: Cost;
  /** branches coupées examinées */
  coupures: number;
  /** pourquoi rien ne peut être rebranché : 'loin' (hors de portée d'un tentacule), 'biomasse' (trop cher), ou null */
  raison: 'loin' | 'biomasse' | null;
  /** biomasse du moins cher des rebranchements possibles, si 'biomasse' */
  besoin: number;
}

/** Valeur d'un organe inactif, en segments, pour classer les branches. */
export const POIDS_ORGANE = 8;

/**
 * Les branches coupées : composantes des segments non reliés, selon leurs liens de parenté, chacune avec les organes
 * inactifs rattachés au segment coupé le plus proche. Ordre : la plus précieuse d'abord, puis la plus proche du cerveau,
 * puis la plus petite clé. Lecture seule.
 */
export function coupures(state: GameState): Coupure[] {
  const cut: number[] = [];
  for (const [k, g] of state.segments) if (!g.connected) cut.push(k);
  if (cut.length === 0) return [];
  cut.sort((a, b) => a - b);
  // union-find sur les liens de parenté entre segments coupés
  const racine = new Map<number, number>();
  for (const k of cut) racine.set(k, k);
  const trouve = (k: number): number => {
    let r = k;
    while ((racine.get(r) as number) !== r) r = racine.get(r) as number;
    while ((racine.get(k) as number) !== r) { const n = racine.get(k) as number; racine.set(k, r); k = n; }
    return r;
  };
  for (const k of cut) {
    const p = (state.segments.get(k) as { parent: number }).parent;
    if (p !== -1 && racine.has(p)) { const a = trouve(k), b = trouve(p); if (a !== b) racine.set(Math.max(a, b), Math.min(a, b)); }
  }
  const groupes = new Map<number, Coupure>();
  for (const k of cut) {
    const r = trouve(k);
    let c = groupes.get(r);
    if (!c) { c = { segments: [], organes: 0, valeur: 0 }; groupes.set(r, c); }
    c.segments.push(k);
  }
  // un organe n'est « coupé » que si rebrancher la branche le réveillerait : posé sur un segment coupé (organe de ligne),
  // ou dans le tapis d'un segment coupé. Sinon il est hors tapis (le segment qui le portait a disparu) : rebrancher n'y change rien.
  const rayon = TENTACLE.tapisRadius + Math.max(0, Math.round(state.evo.mods.tapisRadius ?? 0));
  for (const o of state.organs.values()) {
    if (o.connected || o.building > 0) continue;
    const ligne = ORGANS[o.type].place === 'ligne';
    let best = -1, bd = Infinity;
    for (const k of cut) {
      const g = state.segments.get(k) as { x: number; y: number };
      const d = (g.x - o.x) ** 2 + (g.y - o.y) ** 2;
      if (ligne ? d !== 0 : d > rayon * rayon) continue;
      if (d < bd) { bd = d; best = k; }
    }
    if (best !== -1) (groupes.get(trouve(best)) as Coupure).organes++;
  }
  const bx = state.brain.x, by = state.brain.y;
  const dist = new Map<Coupure, number>();
  const l = [...groupes.values()];
  for (const c of l) {
    c.valeur = c.segments.length + POIDS_ORGANE * c.organes;
    let d = Infinity;
    for (const k of c.segments) { const g = state.segments.get(k) as { x: number; y: number }; d = Math.min(d, (g.x - bx) ** 2 + (g.y - by) ** 2); }
    dist.set(c, d);
  }
  l.sort((a, b) => b.valeur - a.valeur || (dist.get(a) as number) - (dist.get(b) as number) || a.segments[0] - b.segments[0]);
  return l;
}

/**
 * Une branche coupée vaut la peine d'être rebranchée si elle porte un organe ou compte au moins `segMin` segments
 * (quelques segments isolés sans organe ne méritent pas un conseil : la cicatrisation et les nids de larves s'en chargent).
 */
export function vautLaPeine(c: Coupure, segMin: number): boolean {
  return c.organes > 0 || c.segments.length >= segMin;
}

/**
 * Tentacules qui reconnectent au réseau les branches coupées les plus précieuses, dans la limite du budget en
 * biomasse. Pour chaque branche : les couples (segment relié ou cerveau, segment coupé) les plus proches, un tracé
 * payable (planGrowth, joinKind 'reconnecte'). Les branches sont prises par valeur décroissante ; une branche trop
 * chère laisse la place à une moins chère. Lecture seule : l'état n'est jamais modifié.
 */
export function planRebrancher(state: GameState, opts: AutoOpts & { segMin?: number } = {}): PlanRebranche {
  const res: PlanRebranche = { pousses: [], cout: {}, coupures: 0, raison: null, besoin: 0 };
  const liste = coupures(state).filter(c => opts.segMin === undefined || vautLaPeine(c, opts.segMin));
  res.coupures = liste.length;
  if (liste.length === 0) return res;
  const src: Pt[] = [];
  for (const g of state.segments.values()) if (g.connected) src.push({ x: g.x, y: g.y });
  src.sort((a, b) => a.y - b.y || a.x - b.x);
  const b = state.brain, rb = brainRadius(state);
  const budget = new Budget(state, opts.reserve ?? 0);
  const max = opts.max ?? AUTO.maxParGeste;
  let loin = 0, cher = 0, moinsCher = Infinity;
  for (const c of liste) {
    if (res.pousses.length >= max) break;
    const couples: { from: Pt; to: Pt; d: number }[] = [];
    for (const k of c.segments) {
      const t = state.segments.get(k) as { x: number; y: number };
      let bf: Pt | null = null, bd = Infinity;
      for (const f of src) {
        const d = Math.abs(f.x - t.x) + Math.abs(f.y - t.y);
        if (d < bd) { bd = d; bf = f; }
      }
      const db = Math.max(Math.abs(t.x - b.x) - rb, 0) + Math.max(Math.abs(t.y - b.y) - rb, 0);
      if (db < bd) { bd = db; bf = { x: b.x, y: b.y }; }
      if (bf) couples.push({ from: bf, to: { x: t.x, y: t.y }, d: bd });
    }
    couples.sort((p, q) => p.d - q.d || p.to.y - q.to.y || p.to.x - q.to.x);
    let pris = false, chere = false;
    for (const cp of couples.slice(0, 3)) {
      if (cp.d > TENTACLE.maxPath) break;
      let plan: GrowthPlan;
      try { plan = planGrowth(state, cp.from, cp.to); } catch { continue; }
      if (plan.joinKind !== 'reconnecte') continue;
      const cout = { biomasse: plan.cost } as Cost;
      if (!plan.ok) {
        if (plan.reason === 'Pas assez de biomasse.') { chere = true; moinsCher = Math.min(moinsCher, plan.cost); }
        continue;
      }
      if (!budget.payable(cout)) { chere = true; moinsCher = Math.min(moinsCher, plan.cost); continue; }
      budget.retirer(cout, res.cout);
      res.pousses.push({ from: cp.from, to: cp.to, plan, coupure: c });
      pris = true;
      break;
    }
    if (!pris) { if (chere) cher++; else loin++; }
  }
  if (res.pousses.length === 0) {
    res.raison = cher > 0 ? 'biomasse' : loin > 0 ? 'loin' : null;
    if (res.raison === 'biomasse') res.besoin = Math.ceil(moinsCher);
  }
  return res;
}
