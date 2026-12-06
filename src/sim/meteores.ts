/**
 * PLUIE DE MÉTÉORES : événement rare qui crée une course au trésor.
 *
 * Toutes les 12 à 20 minutes à partir du stade 2, une pluie est annoncée 20 s à l'avance (jamais pendant un assaut ni
 * un convoi, et le convoi ne part pas pendant la pluie). Pendant 30 s, 6 à 10 météores tombent : les points d'impact
 * sont tirés à l'annonce (au moins un près de la colonie, la plupart plus loin) et gardés dans state.meteores.cur, si
 * bien que le rendu (ombre, traînée, flash) ne lit que l'état. Chaque impact blesse en zone (organes, tentacules,
 * humains, postes) puis laisse un fragment céleste : un gisement temporaire de matière rare (ichor, neurogel ou or),
 * posé comme un vrai nœud de ressource sur la tuile (un tentacule qui s'y enracine l'absorbe comme n'importe quel
 * gisement), qui disparaît au bout de 3 minutes. Les humains envoient une petite escouade, du site le plus proche, vers
 * les fragments : si elle l'atteint, le fragment disparaît.
 *
 * Déterminisme : le hasard vient de rng.ts (jamais appelé hors d'une annonce, d'un impact ou d'un départ d'escouade).
 * Tout l'état (minuterie, pluie, fragments) est dans state.meteores ; les fragments sont aussi inscrits dans les
 * morceaux du monde (nœuds), que la sauvegarde sait restituer (voir save.ts) ; une sauvegarde en pleine pluie se
 * recharge à l'identique.
 */
import { METEORES, NODES } from '../content/content';
import { convoyStep, spawnHuman } from './combat';
import { damageOrgan } from './organs';
import { solid } from './path';
import { rand, randInt } from './rng';
import { damageSegment, isBrainTile } from './tentacles';
import type { FragmentCeleste, GameState, Human, ImpactMeteore, MeteoresState, Pt } from './types';
import { NodeKind, TPS, Terrain, tkey } from './types';
import { getChunk, nodeAt, terrainAt } from './world';

/** Les trois matières d'un fragment, dans l'ordre des poids de METEORES.poids. */
const KINDS = [NodeKind.FragmentIchor, NodeKind.FragmentNeurogel, NodeKind.FragmentOr] as const;
const QUANTITE: Record<number, number> = {
  [NodeKind.FragmentIchor]: METEORES.quantite.ichor,
  [NodeKind.FragmentNeurogel]: METEORES.quantite.neurogel,
  [NodeKind.FragmentOr]: METEORES.quantite.or,
};

/** Vrai si ce nœud est un fragment céleste. */
export function estFragment(kind: number): boolean {
  return kind === NodeKind.FragmentIchor || kind === NodeKind.FragmentNeurogel || kind === NodeKind.FragmentOr;
}

/** État de la pluie, créé au besoin (ancienne sauvegarde). */
export function meteoresOf(state: GameState): MeteoresState {
  return state.meteores ?? (state.meteores = { next: -1, count: 0, relies: 0, voles: 0, frags: [] });
}

/** Écart tiré entre deux pluies (tics). */
function gap(state: GameState): number {
  return Math.round(METEORES.gapMin + rand(state) * (METEORES.gapMax - METEORES.gapMin));
}

/** Vrai si la tuile (x,y) est du sol praticable. */
function sol(state: GameState, x: number, y: number): boolean {
  return terrainAt(state, x, y) === Terrain.Sol;
}

/** Vrai si le morceau qui contient la tuile est déjà chargé (l'impact ne réveille pas une zone du monde neuve si on peut l'éviter). */
function chargee(state: GameState, x: number, y: number): boolean {
  return state.chunks.has((x >> 5) + ',' + (y >> 5));
}

/** Tire un point d'impact à une distance du cerveau comprise dans [dmin, dmax], sur du sol libre (hors cerveau). */
function tirePoint(state: GameState, dmin: number, dmax: number, deja: readonly ImpactMeteore[]): Pt | null {
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  for (let essai = 0; essai < 18; essai++) {
    const a = rand(state) * Math.PI * 2;
    const d = dmin + rand(state) * (dmax - dmin);
    const x = Math.floor(bx + Math.cos(a) * d), y = Math.floor(by + Math.sin(a) * d);
    if (!sol(state, x, y) || isBrainTile(state, x, y)) continue;
    if (essai < 12 && !chargee(state, x, y)) continue; // d'abord les zones déjà connues
    let proche = false;
    for (const im of deja) if (Math.hypot(im.x - x - 0.5, im.y - y - 0.5) < 7) { proche = true; break; }
    if (proche) continue;
    return { x: x + 0.5, y: y + 0.5 };
  }
  return null;
}

/** Tire les impacts de la pluie : null si le monde n'offre pas assez de sol. */
function planImpacts(state: GameState, startAt: number): ImpactMeteore[] | null {
  const n = randInt(state, METEORES.n.min, METEORES.n.max);
  const pts: ImpactMeteore[] = [];
  const nearAt = randInt(state, 1, Math.min(3, n - 1));
  for (let i = 0; i < n; i++) {
    const near = i === nearAt;
    const p = near
      ? tirePoint(state, METEORES.proche.min, METEORES.proche.max, pts)
      : tirePoint(state, METEORES.loin.min, METEORES.loin.max, pts);
    if (p === null) continue;
    const slot = METEORES.duree / n;
    const at = startAt + Math.round(i * slot + rand(state) * slot * 0.7);
    const ang = -Math.PI / 2 + (rand(state) - 0.5) * 1.5;
    pts.push({ x: p.x, y: p.y, at, near, done: false, ang });
  }
  if (pts.length < METEORES.n.min || !pts.some((p) => p.near)) return null;
  pts.sort((a, b) => a.at - b.at);
  return pts;
}

/** Le fragment le plus proche d'un point, ou null. */
export function fragmentProche(state: GameState, x: number, y: number): FragmentCeleste | null {
  let best: FragmentCeleste | null = null, bd = Infinity;
  for (const f of state.meteores?.frags ?? []) {
    const d = (f.x + 0.5 - x) ** 2 + (f.y + 0.5 - y) ** 2;
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

/** Retire le nœud d'un fragment du monde (sans événement d'épuisement). */
function effacerNoeud(state: GameState, f: FragmentCeleste): void {
  const c = getChunk(state, f.x >> 5, f.y >> 5);
  const i = ((f.y & 31) << 5) | (f.x & 31);
  if (estFragment(c.nodeKind[i])) { c.nodeKind[i] = NodeKind.Aucun; c.nodeAmount[i] = 0; }
}

/** Tuile libre (sol, ni tentacule, ni organe, ni cerveau) la plus proche de (x,y) à 2 tuiles près, ou null. */
function tuileLibre(state: GameState, x: number, y: number): Pt | null {
  let best: Pt | null = null, bd = Infinity;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const tx = x + dx, ty = y + dy, k = tkey(tx, ty);
    if (!sol(state, tx, ty) || state.segments.has(k) || state.organAt.has(k) || isBrainTile(state, tx, ty)) continue;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = { x: tx, y: ty }; }
  }
  return best;
}

/** Tire la matière d'un fragment (ichor, neurogel, or) selon les poids. */
function tireMatiere(state: GameState): NodeKind {
  const w = METEORES.poids;
  let r = rand(state) * (w[0] + w[1] + w[2]);
  for (let i = 0; i < 3; i++) { r -= w[i]; if (r < 0) return KINDS[i]; }
  return KINDS[2];
}

/** Pose un fragment sur la tuile : nœud de ressource ordinaire (écrase ce qui s'y trouvait) et entrée de la liste. */
function poserFragment(state: GameState, m: MeteoresState, x: number, y: number): void {
  const kind = tireMatiere(state);
  const c = getChunk(state, x >> 5, y >> 5);
  const i = ((y & 31) << 5) | (x & 31);
  c.nodeKind[i] = kind;
  c.nodeAmount[i] = QUANTITE[kind];
  state.dirty = true;
  m.frags.push({ id: state.nextId++, x, y, kind, born: state.tick, expire: state.tick + METEORES.vie });
}

/** Un impact : souffle en zone, puis fragment. */
function impact(state: GameState, m: MeteoresState, im: ImpactMeteore): void {
  const R = METEORES.rayon;
  const x = im.x, y = im.y;
  const fall = (d: number): number => 1 - 0.5 * Math.min(1, d / R);
  let organes = 0, segments = 0, humains = 0, postes = 0;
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
        if (o !== undefined && o.hp > 0) { damageOrgan(state, oid, o.maxHp * METEORES.organe * fall(d)); organes++; }
      }
      if (state.segments.has(k)) { damageSegment(state, k, METEORES.segment * fall(d)); segments++; }
    }
  }
  for (const h of state.humans.values()) {
    const d = Math.hypot(h.x - x, h.y - y);
    if (h.hp > 0 && d <= R) { h.hp -= METEORES.humain * fall(d); humains++; }
  }
  for (const p of state.outposts.values()) {
    const d = Math.hypot(p.x + 0.5 - x, p.y + 0.5 - y);
    if (p.hp > 0 && d <= R + 1.5) { if (!p.shielded) p.hp -= p.maxHp * METEORES.poste * fall(Math.min(d, R)); postes++; }
  }
  const t = tuileLibre(state, Math.floor(x), Math.floor(y));
  if (t !== null) poserFragment(state, m, t.x, t.y);
  im.done = true;
  state.events.push({ type: 'meteoreImpact', x, y, organes, segments, humains, postes });
}

/** Sites humains debout d'où peut partir une escouade (avant-postes, bastions, forteresse), triés par id. */
function sitesDepart(state: GameState): { id: number; x: number; y: number }[] {
  const out: { id: number; x: number; y: number }[] = [];
  for (const o of state.outposts.values()) if (o.hp > 0 && o.special === undefined) out.push({ id: o.id, x: o.x + 0.5, y: o.y + 0.5 });
  return out.sort((a, b) => a.id - b.id);
}

/** Envoie, au plus, METEORES.maxEscouades escouades vers les fragments les plus proches d'un site humain. */
function envoyerEscouades(state: GameState, m: MeteoresState): void {
  if (state.bac?.sansHumains === true || state.humans.size > METEORES.maxHumans || state.waves.phase !== 'calme' || state.waves.timer < 40 * TPS) return; // jamais dans un assaut ni juste avant
  const candidats = m.frags.filter((f) => f.squad !== true && state.tick - f.born >= METEORES.delaiEscouade);
  if (candidats.length === 0) return;
  const sites = sitesDepart(state);
  const actives = new Set<number>();
  for (const h of state.humans.values()) if (h.frag !== undefined && h.hp > 0) actives.add(h.frag);
  const paires: { f: FragmentCeleste; s: { id: number; x: number; y: number }; d: number }[] = [];
  for (const f of candidats) {
    let best: { id: number; x: number; y: number } | null = null, bd = Infinity;
    for (const s of sites) {
      const d = Math.hypot(s.x - f.x - 0.5, s.y - f.y - 0.5);
      if (d < bd) { bd = d; best = s; }
    }
    if (best === null || bd > METEORES.portee) { f.squad = true; continue; } // personne d'assez proche : ce fragment est à toi
    paires.push({ f, s: best, d: bd });
  }
  paires.sort((a, b) => a.d - b.d || a.f.id - b.f.id);
  for (const p of paires) {
    if (actives.size >= METEORES.maxEscouades) break;
    p.f.squad = true;
    actives.add(p.f.id);
    const nb = randInt(state, METEORES.soldats.min, METEORES.soldats.max);
    const life = Math.round((p.d / METEORES.vitesse) * TPS * METEORES.lifeMult) + 20 * TPS;
    for (let i = 0; i < nb; i++) {
      const h = spawnHuman(state, 'soldat', p.s.x, p.s.y);
      h.frag = p.f.id;
      h.dest = { x: p.f.x + 0.5, y: p.f.y + 0.5 };
      h.ttl = life;
    }
  }
}

/** Un membre d'escouade est arrivé : le fragment disparaît, l'escouade s'en va. */
function prendre(state: GameState, m: MeteoresState, f: FragmentCeleste): void {
  effacerNoeud(state, f);
  m.frags.splice(m.frags.indexOf(f), 1);
  m.voles++;
  state.events.push({ type: 'fragmentPris', x: f.x + 0.5, y: f.y + 0.5 });
}

/** Marche d'un soldat d'escouade (appelé par combat.ts) : tout droit vers son fragment ; arrivé, il le ramasse et disparaît. */
export function escouadeTick(state: GameState, h: Human): void {
  const m = state.meteores;
  const f = m === undefined ? undefined : m.frags.find((x) => x.id === h.frag);
  if (m === undefined || f === undefined) { state.humans.delete(h.id); return; } // le fragment n'est plus là : l'escouade rentre
  const dest = { x: f.x + 0.5, y: f.y + 0.5 };
  if (Math.hypot(dest.x - h.x, dest.y - h.y) < METEORES.ramassage) {
    state.humans.delete(h.id);
    prendre(state, m, f);
    return;
  }
  h.dest = dest;
  convoyStep(state, h, METEORES.vitesse / TPS);
}

/** Un assaut commence : les escouades de fragments rentrent (elles ne comptent pas parmi les humains de l'assaut). */
function rappelerEscouades(state: GameState): void {
  for (const h of [...state.humans.values()]) if (h.frag !== undefined) state.humans.delete(h.id);
}

/** Entretien des fragments : disparition, premier lien d'un tentacule, escouades. Une fois sur dix, l'état change peu. */
function tickFragments(state: GameState, m: MeteoresState): void {
  for (let i = m.frags.length - 1; i >= 0; i--) {
    const f = m.frags[i];
    const node = nodeAt(state, f.x, f.y);
    if (node === null || node.amount <= 0 || node.kind !== f.kind) { m.frags.splice(i, 1); continue; } // épuisé (absorbé en entier)
    if (state.tick >= f.expire) { effacerNoeud(state, f); m.frags.splice(i, 1); continue; }
    if (f.rel !== true) {
      const s = state.segments.get(tkey(f.x, f.y));
      if (s !== undefined && s.connected && s.rooted) {
        f.rel = true;
        m.relies++;
        state.events.push({ type: 'fragmentRelie', x: f.x + 0.5, y: f.y + 0.5, kind: f.kind, total: m.relies });
      }
    }
  }
  envoyerEscouades(state, m);
}

/** Annonce une pluie si le calme est assez long pour qu'elle ait fini avant l'assaut. */
function announce(state: GameState, m: MeteoresState, forcer = false): boolean {
  if (!forcer && METEORES.announce + METEORES.duree + METEORES.ombre + METEORES.margin > state.waves.timer) return false;
  const startAt = state.tick + METEORES.announce;
  const impacts = planImpacts(state, startAt);
  if (impacts === null) return false;
  m.count++;
  const last = impacts[impacts.length - 1].at;
  m.cur = { id: m.count, phase: 'annonce', startAt, endAt: last + Math.round(1.5 * TPS), impacts };
  const near = impacts.find((p) => p.near) as ImpactMeteore;
  state.events.push({ type: 'meteoresAnnonce', x: near.x, y: near.y, n: impacts.length });
  return true;
}

/** Bac à sable : annonce une pluie tout de suite (même avant le stade 2, sans attendre le répit). */
export function forcerPluie(state: GameState): { ok: boolean; reason?: string } {
  const m = meteoresOf(state);
  if (m.cur !== undefined) return { ok: false, reason: 'Une pluie de météores est déjà annoncée ou en cours.' };
  if (state.waves.phase === 'assaut') return { ok: false, reason: 'Pas pendant un assaut.' };
  if (!announce(state, m, true)) return { ok: false, reason: 'Pas assez de sol libre autour du cerveau pour y faire tomber des météores.' };
  return { ok: true };
}

/** Appelé à chaque tic, après le convoi. */
export function tickMeteores(state: GameState): void {
  // bac à sable : une pluie forcée avant le stade 2 (ou ses fragments) va quand même jusqu'au bout
  if (state.evo.stage < METEORES.fromStage && !(state.bac !== undefined && (state.meteores?.cur !== undefined || (state.meteores?.frags.length ?? 0) > 0))) return;
  const m = meteoresOf(state);
  if (m.next < 0) m.next = state.tick + gap(state); // la minuterie se tire une fois, au stade 2
  if (m.frags.length > 0 && state.tick % 10 === 0) tickFragments(state, m);
  if (state.waves.phase === 'assaut' && state.tick % TPS === 0 && state.humans.size > 0) rappelerEscouades(state);
  const cur = m.cur;
  if (cur === undefined) {
    if (state.tick < m.next || state.tick % TPS !== 0) return;
    const w = state.waves;
    // jamais pendant un assaut, ni un convoi, ni avec un incident surprise en préparation, ni dans une foule
    if (w.phase !== 'calme' || (w.incident !== undefined && !w.incident.done) || state.convoi?.cur !== undefined || state.humans.size > METEORES.maxHumans) return;
    if (!announce(state, m)) m.next = state.tick + 20 * TPS; // pas de sol ou pas assez de répit : on réessaie bientôt
    return;
  }
  if (cur.phase === 'annonce') {
    if (state.waves.phase === 'assaut' || state.convoi?.cur !== undefined) { m.cur = undefined; m.next = state.tick + gap(state); return; } // (ne devrait pas arriver)
    if (state.tick >= cur.startAt) { cur.phase = 'pluie'; state.events.push({ type: 'meteoresDebut' }); }
    else return;
  }
  for (const im of cur.impacts) {
    if (im.done || state.tick < im.at) continue;
    impact(state, m, im);
  }
  if (state.tick >= cur.endAt) {
    state.events.push({ type: 'meteoresFin', relies: m.relies, pris: m.voles, restants: m.frags.length });
    m.cur = undefined;
    m.next = state.tick + gap(state);
  }
}

/** Nom d'une matière de fragment, pour les messages. */
export function matiereDe(kind: NodeKind): string {
  return NODES[kind]?.item ?? '';
}
