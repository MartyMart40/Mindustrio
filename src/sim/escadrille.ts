/**
 * ESCADRILLE de l'Aérodrome : la libellule irisée (éclaireuse) et le scarabée-bombardier.
 *
 * - Marque : une libellule irisée repère les humains proches (Human.mark, quelques secondes) ; toute la meute leur fait
 *   un peu plus de dégâts (voir `bonusMarque`).
 * - Esquive : un tir humain qui vise une libellule irisée la rate avec une chance fixe, tirée du hachage (jamais de hasard libre).
 * - Bombe : le scarabée lâche une bombe d'acide (GameState.bombes) qui tombe en cloche, puis laisse une flaque
 *   (GameState.flaques) qui ronge les humains au sol et les bastions quelques secondes.
 * Tout vient de l'état : aucune variable de module ne survit au tic, la sauvegarde est un simple JSON.
 */
import { CREATURES, ESCADRILLE, HUMANS } from '../content/content';
import { hash2 } from './rng';
import type { Bombe, Creature, Flaque, GameState, Human } from './types';
import { TPS } from './types';

const B = ESCADRILLE.bombe;

/** Multiplicateur de dégâts de la meute contre un humain marqué. */
export function bonusMarque(h: Human): number {
  return h.mark !== undefined && h.mark > 0 ? 1 + ESCADRILLE.marque.bonus : 1;
}

/** Vrai si le tir de l'humain `tireur` sur la créature `c`, à ce tic, est esquivé (tirage déterministe). */
export function tirEsquive(state: GameState, tireur: Human, c: Creature): boolean {
  const d = CREATURES[c.type].dodge;
  if (d === undefined || d <= 0) return false;
  return hash2(tireur.id * 7919 + 13, state.tick, c.id + 131) < d;
}

/** Le scarabée `c` lâche sa bombe sur (tx, ty) ; elle part de sa position. */
export function lacherBombe(state: GameState, c: Creature, tx: number, ty: number): void {
  const l = (state.bombes ??= []);
  if (l.length >= B.max) l.shift();
  l.push({ x0: c.x, y0: c.y, x1: tx, y1: ty, t: 0, dur: B.vol });
  state.events.push({ type: 'bombeAcide', x: c.x, y: c.y, tx, ty });
}

/** Position au sol et hauteur (tuiles) d'une bombe en vol : une cloche qui retombe de la hauteur de lancer. */
export function etatBombe(b: Bombe): { x: number; y: number; z: number } {
  const s = Math.min(1, Math.max(0, b.t / b.dur));
  return { x: b.x0 + (b.x1 - b.x0) * s, y: b.y0 + (b.y1 - b.y0) * s, z: 1.4 * (1 - s) + 4 * B.hauteur * s * (1 - s) };
}

/** Reach d'un bâtiment humain (tuiles) autour de son centre. */
const portee = (kind: string | undefined): number => (kind === 'forteresse' ? 2.2 : kind === 'bastion' ? 1.4 : 0.7);

/** Une bombe touche le sol : dégâts de zone aux humains au sol (la moitié au bord), aux bastions, et une flaque naît. */
function impact(state: GameState, b: Bombe, humans: readonly Human[], mult: number): void {
  const R = B.rayon;
  for (const h of humans) {
    if (h.hp <= 0 || HUMANS[h.type].flying) continue;
    const dx = h.x - b.x1, dy = h.y - b.y1, d2 = dx * dx + dy * dy;
    if (d2 > R * R) continue;
    h.hp -= B.degats * mult * bonusMarque(h) * (1 - 0.5 * Math.sqrt(d2) / R);
  }
  for (const p of state.outposts.values()) {
    if (p.hp <= 0 || p.shielded) continue;
    const dx = p.x + 0.5 - b.x1, dy = p.y + 0.5 - b.y1, r = R + portee(p.kind);
    if (dx * dx + dy * dy <= r * r) p.hp -= B.degats * mult * B.vsPost;
  }
  (state.flaques ??= []).push({ x: b.x1, y: b.y1, r: R, ttl: B.flaque.ticks, max: B.flaque.ticks });
  state.events.push({ type: 'bombeImpact', x: b.x1, y: b.y1, r: R });
}

/**
 * Un tic : les bombes avancent (impact à la fin du vol), les flaques rongent. `humans` : tous les humains vivants du tic
 * (liste de combat), `mult` : multiplicateur de dégâts de la meute (évolutions).
 */
export function tickEscadrille(state: GameState, humans: readonly Human[], mult: number): void {
  const bs = state.bombes;
  if (bs !== undefined && bs.length > 0) {
    let w = 0;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (++b.t >= b.dur) impact(state, b, humans, mult);
      else bs[w++] = b;
    }
    bs.length = w;
    if (w === 0) delete state.bombes;
  }
  const fl = state.flaques;
  if (fl !== undefined && fl.length > 0) {
    const dps = (B.flaque.dps * mult) / TPS;
    let w = 0;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (--f.ttl <= 0) continue;
      fl[w++] = f;
      const R2 = f.r * f.r;
      for (const h of humans) {
        if (h.hp <= 0 || HUMANS[h.type].flying) continue;
        const dx = h.x - f.x, dy = h.y - f.y;
        if (dx * dx + dy * dy <= R2) h.hp -= dps * bonusMarque(h);
      }
      for (const p of state.outposts.values()) {
        if (p.hp <= 0 || p.shielded) continue;
        const dx = p.x + 0.5 - f.x, dy = p.y + 0.5 - f.y, r = f.r + portee(p.kind);
        if (dx * dx + dy * dy <= r * r) p.hp -= dps * B.vsPost;
      }
    }
    fl.length = w;
    if (w === 0) delete state.flaques;
  }
}

/** Nombre de frelons, de libellules irisées et de scarabées en vie en ce moment. */
export function compteEscadrille(state: GameState): { frelon: number; irisee: number; scarabee: number } {
  const n = { frelon: 0, irisee: 0, scarabee: 0 };
  for (const c of state.creatures.values()) if (c.hp > 0 && (c.type === 'frelon' || c.type === 'irisee' || c.type === 'scarabee')) n[c.type]++;
  return n;
}

/** Haut fait « Escadrille » : au moins 3 frelons, 3 libellules irisées et 2 scarabées en vie en même temps. */
export function escadrilleComplete(state: GameState): boolean {
  const n = compteEscadrille(state), H = ESCADRILLE.hautFait;
  return n.frelon >= H.frelon && n.irisee >= H.irisee && n.scarabee >= H.scarabee;
}

/** Sauvegarde : écarte bombes et flaques abîmées, supprime les listes vides ou absentes. */
export function assainirEscadrille(state: GameState): void {
  const ok = (...v: number[]): boolean => v.every((n) => Number.isFinite(n));
  if (Array.isArray(state.bombes)) {
    state.bombes = state.bombes.filter((b: Bombe) => b && ok(b.x0, b.y0, b.x1, b.y1, b.t, b.dur) && b.dur > 0);
    if (state.bombes.length === 0) delete state.bombes;
  } else delete state.bombes;
  if (Array.isArray(state.flaques)) {
    state.flaques = state.flaques.filter((f: Flaque) => f && ok(f.x, f.y, f.r, f.ttl, f.max) && f.max > 0);
    if (state.flaques.length === 0) delete state.flaques;
  } else delete state.flaques;
  for (const c of state.creatures.values()) if (c.rec !== undefined && !Number.isFinite(c.rec)) delete c.rec;
  for (const h of state.humans.values()) if (h.mark !== undefined && !Number.isFinite(h.mark)) delete h.mark;
}
