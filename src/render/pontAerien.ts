/**
 * Pont aérien (voir sim/pont.ts) : liane aérienne, ballon en vol et visée.
 * La liane (segments `aerien`) n'est jamais dans les textures de tentacules mises en cache : elle est redessinée à chaque
 * image, donc rien ne reste quand elle est coupée. Elle ondule un peu au-dessus de l'eau et jette son ombre sur le sol ;
 * coupée du cerveau, elle pend, grise et clignotante, comme un tentacule coupé. Couleurs de colonie (teinter) et modes de
 * couleurs (couleurAmi pour le ballon). Effets réduits (`calm`) : aucune ondulation, aucune pulsation, tracés fixes.
 * Rien ici ne touche la simulation.
 */
import { ORGANS, PONT } from '../content/content';
import { obstacle, pontAvance, pontPath } from '../sim/pont';
import type { GameState, Organ, Pt, Segment } from '../sim/types';
import { tkeyX, tkeyY } from '../sim/types';
import { couleurAmi } from './couleurs';
import type { PaletteCouleurs } from './couleurs';
import { OUTLINE } from './shapes';
import { teinter as tc, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** hauteur (tuiles) de la liane au-dessus de son ombre : sur un obstacle, et sur le sol */
export const LIFT_OBSTACLE = 0.16;
export const LIFT_SOL = 0.04;
/** hauteur du ballon en vol, et son ombre portée (décalage en tuiles) */
const LIFT_BALLON = 0.55;
const OMBRE = { x: 0.16, y: 0.2 };
/** amplitude (tuiles) de l'ondulation de la liane */
export const AMPLITUDE = 0.07;

export interface ReglagesPont {
  /** Effets réduits (ou prefers-reduced-motion) : rien ne bouge */
  calm: boolean;
  pal: PaletteCouleurs;
}

/** Visée en cours : le ballon de l'organe `id`, la tuile survolée (ou null) et ce que dirait le plan. */
export interface VisePont { id: number; to: Pt | null; ok: boolean }

/** Décalage latéral (tuiles) de la liane au nœud n, au temps t : nul en Effets réduits. */
export function ondulation(t: number, n: number, calm: boolean): number {
  return calm ? 0 : Math.sin(t * 1.7 + n * 0.9) * AMPLITUDE;
}

/** Hauteur (tuiles) de la liane au-dessus du sol : plus haut sur un obstacle. */
export function hauteurLiane(state: GameState, x: number, y: number): number {
  return obstacle(state, x, y) ? LIFT_OBSTACLE : LIFT_SOL;
}

/** Position du ballon en vol : le long du tracé, à la fraction f (0 à 1) ; z = hauteur au-dessus du sol. */
export function positionBallon(o: Organ, f: number): { x: number; y: number; z: number } {
  const v = o.pont;
  if (v === undefined) return { x: o.x + 0.5, y: o.y + 0.5, z: 0 };
  const chemin = pontPath(o.x, o.y, v.tx, v.ty);
  if (chemin.length === 0) return { x: o.x + 0.5, y: o.y + 0.5, z: 0 };
  const d = Math.max(0, Math.min(1, f)) * chemin.length;
  const i = Math.min(chemin.length - 1, Math.floor(d)), r = d - i;
  const ax = i === 0 ? o.x + 0.5 : chemin[i - 1].x + 0.5, ay = i === 0 ? o.y + 0.5 : chemin[i - 1].y + 0.5;
  const bx = chemin[i].x + 0.5, by = chemin[i].y + 0.5;
  return { x: ax + (bx - ax) * r, y: ay + (by - ay) * r, z: LIFT_BALLON * Math.min(1, f * 6) * (0.8 + 0.2 * Math.sin(Math.min(1, f) * Math.PI)) };
}

// ---------------------------------------------------------------- lianes posées
/** Liste des segments aériens, refaite quand le réseau change (identité, taille, compteur de pousses) ou toutes les 120 images. */
const cache: { ref: Map<number, Segment> | null; size: number; grown: number; frame: number; liste: Segment[] } = { ref: null, size: -1, grown: -1, frame: 0, liste: [] };
let image = 0;

function lianes(state: GameState): Segment[] {
  image++;
  const grown = state.stats ? state.stats.segmentsGrown | 0 : 0;
  if (cache.ref !== state.segments || cache.size !== state.segments.size || cache.grown !== grown || image - cache.frame > 120) {
    cache.ref = state.segments; cache.size = state.segments.size; cache.grown = grown; cache.frame = image;
    const l: Segment[] = [];
    for (const s of state.segments.values()) if (s.aerien === true) l.push(s);
    cache.liste = l;
  }
  return cache.liste;
}

/** Tracé d'un tronçon de a vers b : les deux bouts tenus, le milieu écarté de `off` sur le côté et levé de `lm`. */
function troncon(p: Path2D, ax: number, ay: number, bx: number, by: number, la: number, lb: number, off: number, ox = 0, oy = 0): void {
  const dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy) || 1;
  const nx = -dy / n, ny = dx / n;
  const lm = (la + lb) / 2;
  p.moveTo(ax + ox, ay - la + oy);
  p.quadraticCurveTo((ax + bx) / 2 + nx * off + ox, (ay + by) / 2 + ny * off - lm + oy, bx + ox, by - lb + oy);
}

/** Dessine les lianes posées et les ballons en vol. À appeler avant les paquets : ils passent sur la liane. */
export function dessinerPontAerien(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, rg: ReglagesPont): void {
  const liste = lianes(state);
  const vol: Organ[] = [];
  for (const o of state.organs.values()) if (o.pont !== undefined && o.x > x0 - 16 && o.x < x1 + 16 && o.y > y0 - 16 && o.y < y1 + 16) vol.push(o);
  if (liste.length === 0 && vol.length === 0) return;
  const t = rg.calm ? 0 : time;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (liste.length > 0) {
    const ombre = new Path2D(), vive = new Path2D(), coupee = new Path2D(), noeuds = new Path2D();
    let any = false, anyCut = false;
    for (const s of liste) {
      if (s.x < x0 - 2 || s.x > x1 + 2 || s.y < y0 - 2 || s.y > y1 + 2) continue;
      const par = state.segments.get(s.parent);
      if (par === undefined) continue;
      const ax = par.x + 0.5, ay = par.y + 0.5, bx = s.x + 0.5, by = s.y + 0.5;
      const la = par.aerien === true ? hauteurLiane(state, par.x, par.y) : 0;
      const lb = hauteurLiane(state, s.x, s.y);
      const k = tkeyX(s.parent) * 7 + tkeyY(s.parent) * 13;
      if (s.connected) {
        const off = ondulation(t, k, rg.calm);
        troncon(ombre, ax, ay, bx, by, 0, 0, off * 0.5, OMBRE.x, OMBRE.y);
        troncon(vive, ax, ay, bx, by, la, lb, off);
        noeuds.moveTo(bx + 0.045, by - lb); noeuds.arc(bx, by - lb, 0.045, 0, TAU);
        any = true;
      } else {
        // coupée : elle pend, droite et basse, sans ondulation
        troncon(ombre, ax, ay, bx, by, 0, 0, 0, OMBRE.x * 0.5, OMBRE.y * 0.5);
        troncon(coupee, ax, ay, bx, by, la * 0.4, lb * 0.4, 0);
        anyCut = true;
      }
    }
    if (any || anyCut) {
      g.strokeStyle = 'rgba(4,10,24,0.26)'; g.lineWidth = 0.17;
      g.stroke(ombre);
    }
    if (any) {
      g.strokeStyle = OUTLINE; g.lineWidth = 0.15;
      g.stroke(vive);
      g.strokeStyle = tc('#d85b9c'); g.lineWidth = 0.095;
      g.stroke(vive);
      if (zoom >= 12) { g.strokeStyle = tc('rgba(255,210,236,0.6)'); g.lineWidth = 0.03; g.stroke(vive); }
      g.fillStyle = tc('#ff9ac6');
      g.fill(noeuds);
    }
    if (anyCut) {
      const bl = rg.calm ? 0.5 : 0.5 + Math.sin(time * 5) * 0.5;
      g.strokeStyle = OUTLINE; g.lineWidth = 0.15; g.stroke(coupee);
      g.strokeStyle = '#4a3c47'; g.lineWidth = 0.09; g.stroke(coupee);
      g.strokeStyle = `rgba(${170 + Math.round(bl * 70)},${150 - Math.round(bl * 40)},${160 - Math.round(bl * 60)},${0.7 + bl * 0.3})`;
      g.lineWidth = 0.05; g.setLineDash([0.2, 0.16]); g.stroke(coupee); g.setLineDash([]);
    }
  }
  for (const o of vol) dessinerVol(g, o, t, rg);
  g.restore();
}

/** Un ballon en vol : liane qui se déroule derrière lui, ombre sur le sol, repère sur la rive visée. */
function dessinerVol(g: Ctx, o: Organ, t: number, rg: ReglagesPont): void {
  const v = o.pont;
  if (v === undefined) return;
  const f = pontAvance(o);
  const chemin = pontPath(o.x, o.y, v.tx, v.ty);
  const b = positionBallon(o, f);
  // repère d'arrivée : un losange qui pulse sur la rive visée
  const rx = v.tx + 0.5, ry = v.ty + 0.5, pr = rg.calm ? 0.34 : 0.32 + Math.sin(t * 4) * 0.05;
  g.strokeStyle = tc('rgba(255,170,215,0.9)'); g.lineWidth = 0.05; g.setLineDash([0.12, 0.1]);
  g.beginPath(); g.moveTo(rx, ry - pr); g.lineTo(rx + pr, ry); g.lineTo(rx, ry + pr); g.lineTo(rx - pr, ry); g.closePath(); g.stroke();
  g.setLineDash([]);
  // liane déroulée : de la nacelle au ballon, par les centres des tuiles
  const trace = new Path2D(), ombre = new Path2D();
  const d = f * chemin.length;
  let px = o.x + 0.5, py = o.y + 0.5, pl = 0;
  trace.moveTo(px, py); ombre.moveTo(px + OMBRE.x, py + OMBRE.y);
  const n = Math.min(chemin.length, Math.ceil(d));
  for (let i = 0; i < n; i++) {
    const cx = i === n - 1 && d < n ? b.x : chemin[i].x + 0.5, cy = i === n - 1 && d < n ? b.y : chemin[i].y + 0.5;
    const lz = i === n - 1 && d < n ? b.z : Math.min(LIFT_OBSTACLE, 0.05 + i * 0.05);
    const off = ondulation(t, i * 3 + o.id, rg.calm);
    const dx = cx - px, dy = cy - py, nn = Math.hypot(dx, dy) || 1;
    trace.quadraticCurveTo((px + cx) / 2 - dy / nn * off, (py + cy) / 2 + dx / nn * off - (pl + lz) / 2, cx, cy - lz);
    ombre.lineTo(cx + OMBRE.x, cy + OMBRE.y);
    px = cx; py = cy; pl = lz;
  }
  g.strokeStyle = 'rgba(4,10,24,0.22)'; g.lineWidth = 0.14; g.stroke(ombre);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.13; g.stroke(trace);
  g.strokeStyle = tc('#d85b9c'); g.globalAlpha = 0.9; g.lineWidth = 0.08; g.stroke(trace);
  g.globalAlpha = 1;
  // ballon : ombre ovale sur le sol, puis corps translucide qui pulse
  g.fillStyle = 'rgba(4,10,24,0.2)';
  g.beginPath(); g.ellipse(b.x + OMBRE.x * 1.4, b.y + OMBRE.y * 1.4, 0.2, 0.1, 0, 0, TAU); g.fill();
  const pul = rg.calm ? 0 : Math.sin(t * 2.6);
  const col = te(couleurAmi(rg.pal, 'pont', ORGANS.pont.color));
  const cy = b.y - b.z - 0.12, rx2 = 0.27 + pul * 0.022, ry2 = 0.3 - pul * 0.016;
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
  g.fillStyle = 'rgba(190,230,255,0.5)';
  g.beginPath(); g.ellipse(b.x, cy, rx2, ry2, 0, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = tc('rgba(194,69,127,0.55)'); g.lineWidth = 0.035;
  for (const k of [-0.5, 0, 0.5]) {
    g.beginPath(); g.moveTo(b.x, cy - ry2 * 0.96);
    g.quadraticCurveTo(b.x + k * rx2 * 1.5, cy, b.x + k * rx2 * 0.4, cy + ry2 * 0.95); g.stroke();
  }
  g.fillStyle = col; g.beginPath(); g.arc(b.x, cy + ry2 + 0.01, 0.045, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.65)';
  g.beginPath(); g.ellipse(b.x - 0.09, cy - 0.1, 0.045, 0.08, -0.5, 0, TAU); g.fill();
}

// ---------------------------------------------------------------- visée
/** Portée (losange : longueur du tracé au plus PONT.range), tracé proposé et tuile visée, pour la commande 'pont' en attente. */
export function dessinerVisee(g: Ctx, state: GameState, v: VisePont, time: number, calm: boolean): void {
  const o = state.organs.get(v.id);
  if (o === undefined) return;
  const cx = o.x + 0.5, cy = o.y + 0.5, R = PONT.range;
  const t = calm ? 0 : time;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = tc('rgba(255,190,225,0.55)'); g.lineWidth = 0.06; g.setLineDash([0.4, 0.3]);
  if (!calm) g.lineDashOffset = -t * 0.6;
  g.beginPath(); g.moveTo(cx + R, cy); g.lineTo(cx, cy + R); g.lineTo(cx - R, cy); g.lineTo(cx, cy - R); g.closePath(); g.stroke();
  g.setLineDash([]); g.lineDashOffset = 0;
  g.fillStyle = 'rgba(255,190,225,0.05)'; g.fill();
  if (v.to !== null) {
    const chemin = pontPath(o.x, o.y, v.to.x, v.to.y);
    const col = v.ok ? 'rgba(150,255,170,0.95)' : 'rgba(255,110,90,0.95)';
    g.strokeStyle = col; g.lineWidth = 0.08; g.setLineDash([0.2, 0.14]);
    g.beginPath(); g.moveTo(cx, cy);
    for (const p of chemin) g.lineTo(p.x + 0.5, p.y + 0.5);
    g.stroke(); g.setLineDash([]);
    const q = v.to, r = 0.4 + (calm ? 0 : Math.sin(t * 5) * 0.03);
    g.lineWidth = 0.07;
    g.beginPath(); g.arc(q.x + 0.5, q.y + 0.5, r, 0, TAU); g.stroke();
    if (!v.ok) { g.beginPath(); g.moveTo(q.x + 0.25, q.y + 0.25); g.lineTo(q.x + 0.75, q.y + 0.75); g.moveTo(q.x + 0.75, q.y + 0.25); g.lineTo(q.x + 0.25, q.y + 0.75); g.stroke(); }
  }
  g.restore();
}
