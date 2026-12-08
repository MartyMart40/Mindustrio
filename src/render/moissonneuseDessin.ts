/**
 * Moissonneuse-trancheuse : dessins par code.
 *
 * Le corps (châssis orange et rouge, cabine vitrée, trémie jaune, chenilles, barre de coupe et grande scie circulaire orange à l'avant) est un lutin
 * pré-rendu comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui bouge se trace en direct par-dessus (`surcoucheMoissonneuse` : la scie
 * qui tourne et ses étincelles, la fumée et la vapeur de la surchauffe) et sous les unités (`sousMoissonneuse` : trait rouge pulsé jusqu'à la branche
 * visée, avec un anneau d'alerte à son pied, et la trace des chenilles dans le sol). Tout est calculé depuis le temps de l'écran et l'état du boss :
 * aucun tirage au sort ; seules les traces gardent un peu de mémoire d'affichage (jamais lue par la simulation).
 */
import type { Human } from '../sim/types';
import { tkeyX, tkeyY } from '../sim/types';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** rayon de la scie (tuiles) */
export const MOISSON_SCIE = 1.45;
/** position du centre de la scie dans le repère de l'engin (cap vers +x) */
const SCIE_X = 2.55;
/** demi-côté du lutin (tuiles) : châssis et scie y tiennent */
export const MOISSON_DEMI = 4.2;

/** Corps de la Moissonneuse-trancheuse, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. La scie se trace par-dessus. */
export function dessinerMoissonneuse(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous le châssis
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.roundRect(-2.7, -1.75, 5.2, 3.5, 0.3); g.fill();
  // deux chenilles larges de chaque côté, maillons marqués
  for (const s of [-1, 1]) {
    g.fillStyle = '#2b2f3a';
    g.beginPath(); g.roundRect(-2.3, s * 1.45 - 0.42, 3.6, 0.84, 0.4); g.fill(); g.stroke();
    if (fin) {
      g.strokeStyle = '#5b6173'; g.lineWidth = 0.05;
      g.beginPath();
      for (let k = 0; k < 9; k++) { const xx = -2.0 + k * 0.4; g.moveTo(xx, s * 1.45 - 0.38); g.lineTo(xx, s * 1.45 + 0.38); }
      g.stroke();
      g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    }
  }
  // trémie à grain à l'arrière : cuve jaune
  g.fillStyle = '#e0b83a';
  g.beginPath(); g.roundRect(-2.65, -1.05, 1.9, 2.1, 0.3); g.fill(); g.stroke();
  g.fillStyle = '#f5d667';
  g.beginPath(); g.roundRect(-2.5, -0.9, 0.8, 1.8, 0.2); g.fill();
  // châssis principal orange
  g.fillStyle = col;
  g.beginPath(); g.roundRect(-1.1, -1.2, 3.1, 2.4, 0.3); g.fill(); g.stroke();
  // bandes de chantier sur les flancs
  if (fin) {
    g.save();
    g.beginPath(); g.roundRect(-1.1, -1.2, 3.1, 2.4, 0.3); g.clip();
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
      g.fillStyle = k % 2 === 0 ? '#f2c230' : '#1d2230';
      g.beginPath(); g.moveTo(-1.2 + k * 0.38, s * 1.2); g.lineTo(-0.84 + k * 0.38, s * 1.2); g.lineTo(-0.6 + k * 0.38, s * 0.9); g.lineTo(-0.96 + k * 0.38, s * 0.9); g.closePath(); g.fill();
    }
    g.restore();
  }
  // cabine vitrée à l'avant du châssis
  g.fillStyle = shade(col, 0.2);
  g.beginPath(); g.roundRect(-0.2, -0.78, 1.5, 1.56, 0.22); g.fill(); g.stroke();
  g.fillStyle = '#26324a';
  g.beginPath(); g.roundRect(0.35, -0.6, 0.78, 1.2, 0.12); g.fill(); g.stroke();
  g.fillStyle = '#bfe2ff';
  g.beginPath(); g.roundRect(0.5, -0.46, 0.5, 0.92, 0.08); g.fill();
  // gyrophare rouge sur le toit
  g.fillStyle = '#7a1c14';
  g.beginPath(); g.arc(-0.45, 0, 0.26, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#ff5a3c';
  g.beginPath(); g.arc(-0.45, 0, 0.16, 0, TAU); g.fill();
  // barre de coupe : bras articulés vers la scie
  g.fillStyle = shade(col, -0.35);
  for (const s of [-1, 1]) { g.beginPath(); g.roundRect(1.9, s * 0.72 - 0.16, 0.85, 0.32, 0.08); g.fill(); g.stroke(); }
  g.fillStyle = '#4a4f5c';
  g.beginPath(); g.roundRect(2.3, -1.0, 0.3, 2.0, 0.1); g.fill(); g.stroke();
  g.restore();
}

/** Vrai pendant la surchauffe de la scie. */
function surchauffe(h: Human): boolean { return h.cd3 === 2; }
/** Vrai pendant le départ. */
function partie(h: Human): boolean { return h.cd3 === 3; }

/** Dents de la scie : disque d'acier orange, dents en couronne, moyeu. (cx, cy) : centre dans le repère courant, a : angle de rotation. */
function disque(g: Ctx, cx: number, cy: number, a: number, vif: number): void {
  const n = 14;
  g.save();
  g.translate(cx, cy); g.rotate(a);
  g.lineJoin = 'round';
  g.fillStyle = 'rgba(255,110,40,' + (0.28 + 0.2 * vif).toFixed(3) + ')';
  g.beginPath(); g.arc(0, 0, MOISSON_SCIE + 0.2, 0, TAU); g.fill();
  g.fillStyle = '#d9561a'; g.strokeStyle = CONTOUR; g.lineWidth = 0.08;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 0.5) / n) * TAU, a2 = ((i + 1) / n) * TAU;
    const r0 = MOISSON_SCIE * 0.84, r1 = MOISSON_SCIE;
    if (i === 0) g.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0); else g.lineTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
    g.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
    g.lineTo(Math.cos(a2) * r0, Math.sin(a2) * r0);
  }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#f08a3a';
  g.beginPath(); g.arc(0, 0, MOISSON_SCIE * 0.62, 0, TAU); g.fill();
  g.strokeStyle = '#8a3510'; g.lineWidth = 0.07;
  g.beginPath();
  for (let i = 0; i < 4; i++) { const b = (i / 4) * TAU; g.moveTo(Math.cos(b) * 0.2, Math.sin(b) * 0.2); g.lineTo(Math.cos(b) * MOISSON_SCIE * 0.6, Math.sin(b) * MOISSON_SCIE * 0.6); }
  g.stroke();
  g.fillStyle = '#2a2f3c';
  g.beginPath(); g.arc(0, 0, 0.2, 0, TAU); g.fill();
  g.restore();
}

/**
 * Par-dessus le lutin : la scie qui tourne (floue et vive en chasse, immobile et noircie à la surchauffe) avec ses étincelles ; surchauffée, fumée noire et
 * panache de vapeur blanche, lueur rouge. (x, y, ang) : position et cap à l'écran. `calm` : Effets réduits (scie immobile, rien d'animé). `fin` : qualité haute.
 */
export function surcoucheMoissonneuse(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const chaud = surchauffe(h);
  g.save();
  g.translate(x, y);
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [fx * c - fy * s, fx * s + fy * c];
  const [sx, sy] = P(SCIE_X, 0);
  disque(g, sx, sy, chaud ? 0.3 : t * 22, 0.5 + 0.5 * Math.sin(t * 9));
  if (!chaud && !partie(h)) {
    // étincelles : de petits traits orange qui jaillissent du bord de la scie, du côté de la coupe (calculés depuis le temps seulement)
    const n = fin ? 9 : 5;
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const k = ((t * 2.2 + i / n) % 1 + 1) % 1;
      const a = ang + (i % 2 === 0 ? -1 : 1) * (0.3 + 0.5 * (((i * 7) % 5) / 5)) + (i - n / 2) * 0.08;
      const r0 = MOISSON_SCIE * 0.95 + k * 1.3;
      g.strokeStyle = 'rgba(255,' + Math.round(210 - 90 * k) + ',80,' + (0.9 * (1 - k)).toFixed(3) + ')'; g.lineWidth = 0.09;
      g.beginPath(); g.moveTo(sx + Math.cos(a) * r0, sy + Math.sin(a) * r0); g.lineTo(sx + Math.cos(a) * (r0 + 0.35), sy + Math.sin(a) * (r0 + 0.35)); g.stroke();
    }
  }
  if (chaud) {
    const pulse = calm ? 0.8 : 0.65 + 0.35 * Math.sin(t * 12);
    // la scie rougeoie : c'est le moment de frapper
    g.fillStyle = 'rgba(255,60,40,' + (0.22 + 0.25 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(sx, sy, MOISSON_SCIE + 0.35, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,235,210,' + (0.5 * pulse).toFixed(3) + ')'; g.lineWidth = 0.1;
    g.beginPath(); g.arc(sx, sy, MOISSON_SCIE + 0.12, 0, TAU); g.stroke();
    // vapeur blanche et fumée noire
    const n = fin ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.9 + i / n) % 1 + 1) % 1;
      const r = 0.3 + k * 1.2;
      g.fillStyle = (i % 3 === 0 ? 'rgba(30,30,36,' : 'rgba(245,250,255,') + (0.55 * (1 - k) + 0.04).toFixed(3) + ')';
      g.beginPath(); g.arc(sx + Math.sin(i * 1.9 + t * 1.6) * 0.4 * k, sy - 0.3 - k * 2.8, r, 0, TAU); g.fill();
    }
  }
  g.restore();
}

/** traces de chenilles : mémoire d'affichage seulement (jamais lue par la simulation) */
const TRACES = new Map<number, { x: number; y: number; a: number }[]>();
const TRACE_MAX = 70;
const TRACE_PAS = 0.4;

/**
 * Sous les unités : trace des chenilles dans le sol, trait rouge pulsé de la Moissonneuse à la branche visée avec un anneau d'alerte à son pied
 * (c'est la branche qu'elle va trancher : double-la ou défends-la). (x, y) : position de la Moissonneuse.
 */
export function sousMoissonneuse(g: Ctx, h: Human, x: number, y: number, time: number, calm: boolean): void {
  const t = calm ? 0 : time;
  let tr = TRACES.get(h.id);
  if (tr === undefined) { if (TRACES.size > 8) TRACES.clear(); tr = []; TRACES.set(h.id, tr); }
  const der = tr.length > 0 ? tr[tr.length - 1] : null;
  if (der === null || Math.hypot(x - der.x, y - der.y) >= TRACE_PAS) {
    if (der !== null && Math.hypot(x - der.x, y - der.y) > 6) tr.length = 0;
    tr.push({ x, y, a: der === null ? 0 : Math.atan2(y - der.y, x - der.x) });
    if (tr.length > TRACE_MAX) tr.shift();
  }
  g.save();
  g.lineCap = 'round';
  // deux sillons parallèles, de plus en plus pâles vers l'arrière
  for (let i = 1; i < tr.length; i++) {
    const p = tr[i], q = tr[i - 1], k = i / tr.length;
    const nx = -Math.sin(p.a) * 1.45, ny = Math.cos(p.a) * 1.45;
    g.strokeStyle = 'rgba(40,26,14,' + (0.4 * k).toFixed(3) + ')'; g.lineWidth = 0.5;
    for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(q.x + nx * sg, q.y + ny * sg); g.lineTo(p.x + nx * sg, p.y + ny * sg); g.stroke(); }
  }
  // trait rouge vers la branche visée
  if (h.goal !== undefined && h.goal >= 0 && !surchauffe(h) && !partie(h)) {
    const tx = tkeyX(h.goal) + 0.5, ty = tkeyY(h.goal) + 0.5;
    const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 10);
    g.strokeStyle = 'rgba(255,30,20,' + (0.3 + 0.2 * pulse).toFixed(3) + ')'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
    g.strokeStyle = 'rgba(255,210,190,' + (0.6 + 0.3 * pulse).toFixed(3) + ')'; g.lineWidth = 0.16;
    g.setLineDash([0.6, 0.4]); g.lineDashOffset = -t * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,60,40,' + (0.5 + 0.4 * pulse).toFixed(3) + ')'; g.lineWidth = 0.16;
    g.beginPath(); g.arc(tx, ty, 0.9 + 0.2 * pulse, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,80,60,' + (0.25 + 0.3 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(tx, ty, 0.55, 0, TAU); g.fill();
  }
  g.restore();
}
