/**
 * ARBRE-MONDE : la merveille de stade 4 (organe 'arbremonde', un seul vivant par planète). Réglages : ARBRE dans content.ts.
 *
 * Vie de la merveille :
 *  - pose : l'état `state.arbre` est créé, le chantier commence (la vie monte avec la pousse) et un assaut spécial est annoncé ;
 *  - chantier : groupes d'humains qui marchent droit sur l'arbre (Human.hunt), les autres humains qui passent à portée le
 *    prennent aussi pour cible prioritaire (voir arbreCible) ;
 *  - achevé : aura (régénération, entretien réduit), volée de spores toutes les 30 s, conquête accélérée (arbreSiege, arbreCapture) ;
 *  - abattu : ruine, choc temporaire (arbreChoc), plus aucun bienfait.
 *
 * Tout est déterministe : aucun Math.random, le hasard vient de hash2 (graine, tic) et jamais du générateur de la partie,
 * donc une partie sans Arbre-monde est strictement identique à avant. Rien ne s'exécute tant que `state.arbre` est absent.
 */
import { ARBRE, BRAIN, HUMANS, ORGANS } from '../content/content';
import { spawnCreature, spawnHuman } from './combat';
import { hash2 } from './rng';
import { planetScale } from './scale';
import type { ArbreState, GameState, Human, HumanId, Organ, TargetRef } from './types';
import { TPS, tkey } from './types';

/** L'organe de l'Arbre-monde vivant (chantier ou achevé), ou undefined. */
export function arbreOrgane(state: GameState): Organ | undefined {
  const a = state.arbre;
  if (a === undefined || a.id === 0) return undefined;
  return state.organs.get(a.id);
}

/** Vrai si l'Arbre-monde est achevé, relié et debout : ses bienfaits sont actifs. */
export function arbreActif(state: GameState): boolean {
  return state.arbre?.on === true;
}

/** Multiplicateur des dégâts des créatures et des bombardes contre les structures humaines. */
export function arbreSiege(state: GameState): number {
  return state.arbre?.on === true ? ARBRE.siege : 1;
}

/** Multiplicateur de la vitesse de capture des sites. */
export function arbreCapture(state: GameState): number {
  return state.arbre?.on === true ? ARBRE.capture : 1;
}

/** Force du choc en cours (0 : aucun, 1 : plein, 0.5 : chantier abattu), pour l'interface et les tests. */
export function arbreChoc(state: GameState): number {
  const a = state.arbre;
  if (a === undefined || a.choc === undefined || state.tick >= a.choc) return 0;
  return a.fini ? 1 : 0.5;
}

/** Multiplicateur de l'entretien du cerveau pendant le choc (1 hors choc). */
export function arbreChocEntretien(state: GameState): number {
  return arbreChoc(state) > 0 ? ARBRE.choc.upkeep : 1;
}
/** Multiplicateur de la vitesse de pousse des tentacules pendant le choc (1 hors choc). */
export function arbreChocPousse(state: GameState): number {
  return arbreChoc(state) > 0 ? ARBRE.choc.growth : 1;
}
/** Multiplicateur de la vitesse d'éclosion pendant le choc (1 hors choc). */
export function arbreChocEclosion(state: GameState): number {
  return arbreChoc(state) > 0 ? ARBRE.choc.hatch : 1;
}

/** Entretien (biomasse par seconde) économisé par l'aura : segments et organes reliés couverts, réduits de ARBRE.upkeepCut. */
export function arbreRabais(state: GameState): number {
  const a = state.arbre;
  if (a === undefined || a.on !== true) return 0;
  const u = BRAIN.upkeep;
  return (a.couv[0] * u.perSegment + a.couv[1] * u.perOrgan) * state.evo.mods.upkeep * ARBRE.upkeepCut;
}

/**
 * Cible prioritaire d'un humain : l'organe de l'Arbre-monde, s'il est à moins de ARBRE.attire tuiles ou si l'humain est
 * un chasseur de l'assaut spécial (Human.hunt vers l'arbre). 0 sinon. Les éclaireurs gardent leur tactique (les lignes).
 */
export function arbreCible(state: GameState, h: Human): number {
  const a = state.arbre;
  if (a === undefined || a.id === 0) return 0;
  const role = HUMANS[h.type].role;
  if (role === 'eclaireur') return 0;
  const o = state.organs.get(a.id);
  if (o === undefined) return 0;
  if (h.hunt === a.id) return a.id;
  const dx = o.x + 0.5 - h.x, dy = o.y + 0.5 - h.y;
  return dx * dx + dy * dy <= ARBRE.attire * ARBRE.attire ? a.id : 0;
}

/** Cible de combat vers l'arbre (voir arbreCible), ou null. */
export function arbreRef(state: GameState, h: Human): TargetRef | null {
  const id = arbreCible(state, h);
  return id === 0 ? null : { kind: 'organe', id };
}

function neuf(id: number, tick: number): ArbreState {
  return { id, fini: false, on: false, volee: tick + ARBRE.volee.every, couv: [0, 0], acheves: 0, abattus: 0, spores: 0 };
}

/**
 * Le chantier commence (appelé par placeOrgan après la pose). La vie de départ est réduite, la ruine d'un arbre précédent
 * s'efface, et l'assaut spécial est annoncé : le premier groupe sort ARBRE.assaut.delay tics plus tard.
 */
export function arbrePose(state: GameState, o: Organ): void {
  const prev = state.arbre;
  const a = prev ?? neuf(o.id, state.tick);
  a.id = o.id; a.fini = false; a.on = false; a.volee = state.tick + ARBRE.volee.every; a.couv = [0, 0];
  a.ruine = undefined; a.choc = undefined;
  a.raid = { next: state.tick + ARBRE.assaut.delay, group: 0, left: [] };
  state.arbre = a;
  o.hp = Math.max(1, Math.round(o.maxHp * ARBRE.chantier.start));
  state.events.push({ type: 'arbreAssaut', x: o.x + 0.5, y: o.y + 0.5 });
}

/**
 * L'Arbre-monde est détruit par les humains, ou meurt coupé du réseau (appelé par organs.ts) : ruine, choc.
 * Un arbre achevé blesse tout ce qui vivait dans son aura et ampute le stock ; un chantier ne laisse qu'un demi-choc.
 */
export function arbreAbattu(state: GameState, o: Organ): void {
  const a = state.arbre;
  if (a === undefined || a.id !== o.id) return;
  const fini = a.fini;
  const C = ARBRE.choc;
  a.id = 0; a.on = false; a.abattus++; a.couv = [0, 0];
  a.ruine = { x: o.x, y: o.y, t: state.tick };
  a.choc = state.tick + Math.round(fini ? C.ticks : C.ticks / 2);
  a.raid = undefined;
  if (fini) {
    // onde de choc : tout ce qui était dans l'aura perd une part de sa vie (sans jamais en mourir) ; le stock est amputé
    const r = ARBRE.radius, r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const k = tkey(o.x + dx, o.y + dy);
        const oid = state.organAt.get(k);
        if (oid !== undefined) {
          const p = state.organs.get(oid);
          if (p !== undefined && p.id !== o.id) p.hp = Math.max(1, p.hp * (1 - C.wound));
        }
        const g = state.segments.get(k);
        if (g !== undefined) g.hp = Math.max(1, g.hp * (1 - C.wound));
      }
    }
    state.stock.biomasse = Math.max(0, state.stock.biomasse * (1 - C.stock));
  }
  state.events.push({ type: 'arbreAbattu', x: o.x + 0.5, y: o.y + 0.5, fini });
}

// ---------------------------------------------------------------- assaut spécial
/** Budget d'un groupe de l'assaut spécial (unités de coût des humains). */
export function arbreBudget(state: GameState, group: number): number {
  const B = ARBRE.assaut.budget;
  const total = (B.base + B.perWave * state.waves.number + B.perAlerte * state.waves.alerte) * planetScale(state).budget;
  const share = ARBRE.assaut.shares[Math.min(group, ARBRE.assaut.shares.length - 1)] ?? 0.3;
  return Math.max(4, Math.floor(total * share));
}

/** Compose un groupe : tirage pondéré (hash2 de la graine, du tic et du rang), plus un titan par tranche de budget une fois les titans connus. */
function composer(state: GameState, group: number): HumanId[] {
  const wave = state.waves.number;
  let budget = arbreBudget(state, group);
  const out: HumanId[] = [];
  const mix = ARBRE.assaut.mix;
  const pool = (Object.keys(mix) as HumanId[]).filter((t) => HUMANS[t].fromWave <= wave && (mix[t] ?? 0) > 0);
  if (pool.length === 0) pool.push('soldat');
  if (wave >= HUMANS.titan.fromWave) {
    let n = Math.floor(budget / ARBRE.assaut.titanEvery);
    while (n-- > 0 && budget >= HUMANS.titan.cost) { out.push('titan'); budget -= HUMANS.titan.cost; }
  }
  let i = 0;
  while (out.length < ARBRE.assaut.maxUnits) {
    const ok = pool.filter((t) => HUMANS[t].cost <= budget);
    if (ok.length === 0) break;
    let total = 0;
    for (const t of ok) total += mix[t] ?? 0;
    let r = hash2(state.seed, state.tick + group * 977, i++ + 31) * total;
    let pick = ok[0];
    for (const t of ok) { pick = t; r -= mix[t] ?? 0; if (r < 0) break; }
    out.push(pick);
    budget -= HUMANS[pick].cost;
  }
  return out;
}

/** Point d'où sort l'assaut : le bastion (ou la forteresse) le plus proche de l'arbre, sinon un point sur le cercle ARBRE.assaut.dist. */
function origine(state: GameState, o: Organ): { x: number; y: number } {
  let best: { x: number; y: number } | null = null, bd = Infinity;
  for (const p of state.outposts.values()) {
    if ((p.kind !== 'bastion' && p.kind !== 'forteresse') || p.hp <= 0) continue;
    const d = (p.x - o.x) ** 2 + (p.y - o.y) ** 2;
    if (d < bd) { bd = d; best = { x: p.x + 0.5, y: p.y + 0.5 }; }
  }
  if (best !== null) return best;
  const ang = hash2(state.seed, state.planet, 4411) * Math.PI * 2;
  return { x: o.x + 0.5 + Math.cos(ang) * ARBRE.assaut.dist, y: o.y + 0.5 + Math.sin(ang) * ARBRE.assaut.dist };
}

function tickRaid(state: GameState, a: ArbreState, o: Organ): void {
  const r = a.raid;
  if (r === undefined) return;
  if (r.left.length === 0) {
    if (r.group >= ARBRE.assaut.groups) { a.raid = undefined; return; }
    if (state.tick < r.next) return;
    r.left = composer(state, r.group);
    r.group++;
    r.next = state.tick + ARBRE.assaut.gap;
  }
  if (state.tick % ARBRE.assaut.every !== 0) return;
  const type = r.left.shift() as HumanId;
  const src = origine(state, o);
  const k = state.tick + r.left.length;
  const h = spawnHuman(state, type, src.x + (hash2(state.seed, k, 51) * 2 - 1) * 3, src.y + (hash2(state.seed, k, 52) * 2 - 1) * 3);
  h.hunt = o.id;
}

// ---------------------------------------------------------------- aura et spores
/** Une fois par seconde : régénération dans l'aura, et décompte de ce qu'elle couvre (entretien réduit). */
function aura(state: GameState, a: ArbreState, o: Organ): void {
  const R = ARBRE.radius, r2 = R * R;
  const G = ARBRE.regen;
  let segs = 0, orgs = 0;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const k = tkey(o.x + dx, o.y + dy);
      const oid = state.organAt.get(k);
      if (oid !== undefined && oid !== o.id) {
        const p = state.organs.get(oid);
        if (p !== undefined && p.connected) {
          orgs++;
          if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * G.organe);
        }
      }
      const g = state.segments.get(k);
      if (g !== undefined && g.connected) {
        segs++;
        if (g.hp < g.maxHp) g.hp = Math.min(g.maxHp, g.hp + g.maxHp * G.segment);
      }
    }
  }
  a.couv = [segs, orgs];
  if (o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * G.arbre);
}

/** Volée de spores : si un humain est à portée de l'arbre, lâche ARBRE.volee.n spores (dans la limite du plafond de vivantes). */
function volee(state: GameState, a: ArbreState, o: Organ): void {
  const V = ARBRE.volee;
  if (state.tick < a.volee) return;
  const cx = o.x + 0.5, cy = o.y + 0.5, r2 = V.reach * V.reach;
  let proche = false;
  for (const h of state.humans.values()) {
    if (h.hp <= 0) continue;
    const dx = h.x - cx, dy = h.y - cy;
    if (dx * dx + dy * dy <= r2) { proche = true; break; }
  }
  if (!proche) { a.volee = state.tick + V.retry; return; }
  let vivantes = 0;
  for (const c of state.creatures.values()) if (c.type === 'spore') vivantes++;
  const n = Math.min(V.n, V.cap - vivantes);
  if (n <= 0) { a.volee = state.tick + V.retry; return; }
  for (let i = 0; i < n; i++) {
    const ang = (i / V.n) * Math.PI * 2 + hash2(state.seed, state.tick, 61) * 0.6;
    const d = 1.5 + hash2(state.seed, state.tick, 62 + i) * 1.5;
    const c = spawnCreature(state, 'spore', cx + Math.cos(ang) * d, cy - 3 + Math.sin(ang) * d);
    c.ttl = V.ttl;
  }
  a.spores += n;
  a.volee = state.tick + V.every;
  state.events.push({ type: 'arbreVolee', x: cx, y: cy, n });
}

/** Un tic de l'Arbre-monde (après tickOrgans). Sans effet tant que `state.arbre` est absent. */
export function tickArbre(state: GameState): void {
  const a = state.arbre;
  if (a === undefined) return;
  if (a.id === 0) return;
  const o = state.organs.get(a.id);
  if (o === undefined) {
    // retiré par le joueur (démonté) : ni ruine ni choc, le chantier s'efface
    a.id = 0; a.on = false; a.raid = undefined; a.couv = [0, 0];
    return;
  }
  if (o.building > 0) {
    // chantier : la vie monte jusqu'au plein au fil de la pousse (sans jamais effacer les dégâts reçus)
    const def = ORGANS.arbremonde;
    if (o.connected) o.hp = Math.min(o.maxHp, o.hp + (o.maxHp * (1 - ARBRE.chantier.start)) / (def.buildTicks || 1));
    tickRaid(state, a, o);
    return;
  }
  if (!a.fini) {
    a.fini = true;
    a.acheves++;
    a.volee = state.tick + ARBRE.volee.every;
    state.events.push({ type: 'arbreAcheve', x: o.x + 0.5, y: o.y + 0.5 });
  }
  const on = o.connected;
  a.on = on;
  tickRaid(state, a, o);
  if (!on) { a.couv = [0, 0]; return; }
  if (state.tick % TPS === 0) aura(state, a, o);
  volee(state, a, o);
}
