/**
 * Formes dessinées par code : organes, nœuds, unités.
 * Toutes prennent un centre (x, y) et une unité u (taille d'une tuile),
 * ce qui permet de les réutiliser pour les icônes de l'interface.
 */
import { NodeKind } from '../sim/types';
import type { AnimalId, CreatureId, HumanId, OrganId } from '../sim/types';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const OUTLINE = '#170a18';

function disc(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
}
function poly(g: Ctx, x: number, y: number, pts: number[], u: number, rot = 0): void {
  const c = Math.cos(rot), s = Math.sin(rot);
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] * u, py = pts[i + 1] * u;
    const X = x + px * c - py * s, Y = y + px * s + py * c;
    if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
  }
  g.closePath();
}

/** éclaircit ou assombrit une couleur #rrggbb */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, gr = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; gr += (255 - gr) * k; b += (255 - b) * k; }
  else { r *= 1 + k; gr *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${gr | 0},${b | 0})`;
}

// ------------------------------------------------------------------ organes
export function drawOrgan(g: Ctx, type: OrganId, x: number, y: number, u: number, t: number, col: string): void {
  g.lineJoin = 'round';
  g.lineWidth = 0.055 * u;
  g.strokeStyle = OUTLINE;
  switch (type as string) {
    case 'nodule': {
      // un petit cerveau : rappel du cerveau-mère, avec son propre battement
      const p = 1 + Math.sin(t * 3.4) * 0.05;
      g.fillStyle = 'rgba(255,79,180,0.22)';
      disc(g, x, y, 0.5 * u); g.fill();
      g.fillStyle = OUTLINE;
      disc(g, x, y, 0.41 * u * p); g.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        const q = 1 + Math.sin(t * 3.4 - i * 0.9) * 0.07;
        g.fillStyle = i % 2 ? '#8a2f78' : '#a8408a';
        disc(g, x + Math.cos(a) * 0.23 * u * p, y + Math.sin(a) * 0.23 * u * p, 0.155 * u * q); g.fill();
      }
      g.fillStyle = '#d95a9c';
      disc(g, x, y, 0.235 * u * p); g.fill();
      g.fillStyle = '#ffb3d9';
      disc(g, x - 0.06 * u, y - 0.07 * u, 0.09 * u); g.fill();
      g.strokeStyle = 'rgba(70,16,60,0.8)'; g.lineWidth = 0.035 * u; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y - 0.22 * u * p);
      g.bezierCurveTo(x + 0.07 * u, y - 0.08 * u, x - 0.07 * u, y + 0.08 * u, x, y + 0.22 * u * p);
      g.stroke();
      g.lineCap = 'butt';
      break;
    }
    case 'epine': {
      g.fillStyle = '#3d1838';
      disc(g, x, y, 0.3 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 5 + Math.sin(t * 1.6 + i * 2) * 0.06;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.beginPath();
        g.moveTo(x + ca * 0.5 * u, y + sa * 0.5 * u);
        g.lineTo(x + (ca * 0.12 - sa * 0.12) * u, y + (sa * 0.12 + ca * 0.12) * u);
        g.lineTo(x + (ca * 0.12 + sa * 0.12) * u, y + (sa * 0.12 - ca * 0.12) * u);
        g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = shade(col, 0.45);
      disc(g, x, y, 0.09 * u); g.fill();
      break;
    }
    case 'digesteur': {
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y, 0.44 * u, 0.38 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = shade(col, -0.55);
      const r = (0.2 + Math.sin(t * 3) * 0.025) * u;
      disc(g, x, y, r); g.fill();
      g.strokeStyle = shade(col, 0.4); g.lineWidth = 0.05 * u;
      g.beginPath(); g.arc(x, y, 0.31 * u, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
      g.beginPath(); g.arc(x, y, 0.31 * u, Math.PI * 0.1, Math.PI * 0.45); g.stroke();
      g.fillStyle = shade(col, 0.6);
      disc(g, x + 0.05 * u, y - 0.03 * u, 0.05 * u); g.fill();
      break;
    }
    case 'paroi': {
      const a = 0.43 * u, r = 0.13 * u;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x - a + r, y - a); g.lineTo(x + a - r, y - a); g.quadraticCurveTo(x + a, y - a, x + a, y - a + r);
      g.lineTo(x + a, y + a - r); g.quadraticCurveTo(x + a, y + a, x + a - r, y + a);
      g.lineTo(x - a + r, y + a); g.quadraticCurveTo(x - a, y + a, x - a, y + a - r);
      g.lineTo(x - a, y - a + r); g.quadraticCurveTo(x - a, y - a, x - a + r, y - a);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = shade(col, -0.4); g.lineWidth = 0.05 * u;
      g.beginPath();
      g.moveTo(x - 0.26 * u, y - 0.12 * u); g.lineTo(x + 0.26 * u, y - 0.12 * u);
      g.moveTo(x - 0.26 * u, y + 0.12 * u); g.lineTo(x + 0.26 * u, y + 0.12 * u);
      g.stroke();
      g.fillStyle = shade(col, -0.4);
      disc(g, x - 0.26 * u, y - 0.12 * u, 0.055 * u); g.fill();
      disc(g, x + 0.26 * u, y - 0.12 * u, 0.055 * u); g.fill();
      disc(g, x - 0.26 * u, y + 0.12 * u, 0.055 * u); g.fill();
      disc(g, x + 0.26 * u, y + 0.12 * u, 0.055 * u); g.fill();
      break;
    }
    case 'couveuse': {
      g.fillStyle = '#34163f';
      disc(g, x, y, 0.44 * u); g.fill(); g.stroke();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const ex = x + Math.cos(a) * 0.19 * u, ey = y + Math.sin(a) * 0.19 * u;
        const r = (0.17 + Math.sin(t * 2 + i * 2.1) * 0.012) * u;
        g.fillStyle = col;
        disc(g, ex, ey, r); g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.55);
        disc(g, ex - 0.05 * u, ey - 0.05 * u, 0.045 * u); g.fill();
      }
      break;
    }
    case 'cracheur': {
      g.fillStyle = '#28340f';
      disc(g, x, y, 0.44 * u); g.fill(); g.stroke();
      g.strokeStyle = col; g.lineWidth = 0.12 * u;
      disc(g, x, y, 0.28 * u); g.stroke();
      g.fillStyle = shade(col, 0.45);
      disc(g, x, y, (0.14 + Math.sin(t * 2.4) * 0.02) * u); g.fill();
      g.fillStyle = OUTLINE;
      for (let i = 0; i < 3; i++) {
        const a = t * 0.3 + (i * TAU) / 3;
        disc(g, x + Math.cos(a) * 0.28 * u, y + Math.sin(a) * 0.28 * u, 0.045 * u); g.fill();
      }
      break;
    }
    case 'aiguillon': {
      g.strokeStyle = col; g.lineWidth = 0.045 * u;
      disc(g, x, y, 0.33 * u); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.055 * u;
      g.fillStyle = col;
      poly(g, x, y, [0, -0.5, 0.11, -0.11, 0.3, 0, 0.11, 0.11, 0, 0.5, -0.11, 0.11, -0.3, 0, -0.11, -0.11], u);
      g.fill(); g.stroke();
      g.fillStyle = '#f4fdff';
      disc(g, x, y, 0.07 * u); g.fill();
      break;
    }
    case 'glande': {
      // trèfle de trois vésicules autour d'un noyau clair
      g.fillStyle = shade(col, -0.62);
      disc(g, x, y, 0.3 * u); g.fill(); g.stroke();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const r = (0.185 + Math.sin(t * 2.6 + i * 2.1) * 0.014) * u;
        const ex = x + Math.cos(a) * 0.24 * u, ey = y + Math.sin(a) * 0.24 * u;
        g.fillStyle = i === 0 ? col : shade(col, i === 1 ? -0.16 : -0.3);
        disc(g, ex, ey, r); g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.6);
        disc(g, ex - 0.05 * u, ey - 0.06 * u, 0.04 * u); g.fill();
      }
      g.fillStyle = '#fff3fa';
      disc(g, x, y, (0.1 + Math.sin(t * 5.2) * 0.02) * u); g.fill(); g.stroke();
      break;
    }
    case 'matrice': {
      // gros cocon cerclé de chitine, fente lumineuse
      g.fillStyle = '#1d0b2c';
      disc(g, x, y, 0.47 * u); g.fill(); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.ellipse(x, y, 0.3 * u, 0.4 * u, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = '#e8c9a0'; g.lineWidth = 0.055 * u; g.lineCap = 'round';
      for (const k of [-0.2, 0, 0.2]) {
        const w = Math.sqrt(Math.max(0, 1 - (k / 0.4) * (k / 0.4))) * 0.3;
        g.beginPath();
        g.moveTo(x - w * u, y + k * u);
        g.quadraticCurveTo(x, y + (k + 0.09) * u, x + w * u, y + k * u);
        g.stroke();
      }
      const p = 0.55 + Math.sin(t * 1.8) * 0.35;
      g.fillStyle = `rgba(255,170,250,${p})`;
      g.beginPath(); g.ellipse(x, y - 0.02 * u, 0.045 * u, 0.25 * u, 0, 0, TAU); g.fill();
      g.lineCap = 'butt';
      break;
    }
    case 'vortex': {
      // spirale qui tourne dans un anneau sombre
      g.fillStyle = '#0c2028';
      disc(g, x, y, 0.45 * u); g.fill(); g.stroke();
      g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.05 * u;
      disc(g, x, y, 0.37 * u); g.stroke();
      g.strokeStyle = col; g.lineWidth = 0.075 * u; g.lineCap = 'round';
      const rot = t * 2.2;
      for (let i = 0; i < 3; i++) {
        const a0 = rot + (i * TAU) / 3;
        g.beginPath();
        for (let k = 0; k <= 6; k++) {
          const f = k / 6, a = a0 + f * 2.4, r = (0.07 + f * 0.27) * u;
          const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
          if (k === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
        }
        g.stroke();
      }
      g.fillStyle = '#eafffb';
      disc(g, x, y, (0.075 + Math.sin(t * 6) * 0.015) * u); g.fill();
      g.lineCap = 'butt';
      break;
    }
  }
}

// ------------------------------------------------------------------ nœuds
/** h : valeur stable 0..1 propre à la tuile, pour varier les formes. */
export function drawNode(g: Ctx, kind: number, x: number, y: number, u: number, t: number, h: number): void {
  g.lineJoin = 'round';
  switch (kind) {
    case NodeKind.Arbre: {
      const r = (0.3 + h * 0.1) * u;
      g.fillStyle = 'rgba(10,14,8,0.45)';
      disc(g, x + 0.06 * u, y + 0.1 * u, r * 1.15); g.fill();
      g.fillStyle = '#28572b';
      disc(g, x, y, r * 1.12); g.fill();
      g.fillStyle = '#3a7636';
      disc(g, x - 0.08 * u, y - 0.07 * u, r * 0.82); g.fill();
      g.fillStyle = '#5c9549';
      disc(g, x - 0.13 * u + h * 0.08 * u, y - 0.14 * u, r * 0.42); g.fill();
      break;
    }
    case NodeKind.GisementFer: {
      g.fillStyle = 'rgba(14,10,8,0.6)';
      disc(g, x, y, 0.46 * u); g.fill();
      g.strokeStyle = '#2a1710'; g.lineWidth = 0.04 * u;
      const rot = h * 6;
      g.fillStyle = '#8a5236';
      poly(g, x - 0.12 * u, y + 0.08 * u, [-0.2, 0.1, -0.12, -0.2, 0.12, -0.24, 0.24, 0.02, 0.1, 0.2], u, rot); g.fill(); g.stroke();
      g.fillStyle = '#b0764f';
      poly(g, x + 0.14 * u, y - 0.1 * u, [-0.17, 0.08, -0.08, -0.17, 0.13, -0.15, 0.18, 0.06, 0.02, 0.17], u, rot + 1); g.fill(); g.stroke();
      g.fillStyle = '#d99a6c';
      poly(g, x + 0.14 * u, y - 0.12 * u, [-0.07, 0.0, -0.02, -0.1, 0.08, -0.06, 0.03, 0.05], u, rot + 1); g.fill();
      break;
    }
    case NodeKind.GisementOr: {
      g.fillStyle = 'rgba(14,10,8,0.6)';
      disc(g, x, y, 0.46 * u); g.fill();
      g.strokeStyle = '#2a2110'; g.lineWidth = 0.04 * u;
      g.fillStyle = '#6a5a3a';
      poly(g, x, y + 0.03 * u, [-0.3, 0.14, -0.2, -0.2, 0.1, -0.28, 0.3, -0.04, 0.2, 0.24, -0.1, 0.27], u, h * 6); g.fill(); g.stroke();
      const tw = 0.75 + Math.sin(t * 3 + h * 20) * 0.25;
      g.fillStyle = '#ffd84a';
      poly(g, x - 0.1 * u, y - 0.05 * u, [0, -0.13, 0.09, 0, 0, 0.13, -0.09, 0], u); g.fill();
      poly(g, x + 0.13 * u, y + 0.08 * u, [0, -0.1, 0.07, 0, 0, 0.1, -0.07, 0], u); g.fill();
      g.fillStyle = `rgba(255,246,190,${tw})`;
      poly(g, x + 0.05 * u, y - 0.15 * u, [0, -0.07, 0.05, 0, 0, 0.07, -0.05, 0], u); g.fill();
      break;
    }
    case NodeKind.EventMethane: {
      g.fillStyle = '#16201f';
      disc(g, x, y, 0.45 * u); g.fill();
      g.strokeStyle = '#3d5a55'; g.lineWidth = 0.08 * u;
      disc(g, x, y, 0.36 * u); g.stroke();
      g.fillStyle = '#58d6c4';
      disc(g, x, y, 0.17 * u); g.fill();
      g.strokeStyle = 'rgba(140,240,225,0.75)'; g.lineWidth = 0.035 * u;
      for (let i = 0; i < 2; i++) {
        const p = (t * 0.6 + h + i * 0.5) % 1;
        g.globalAlpha = 1 - p;
        disc(g, x, y, (0.17 + p * 0.3) * u); g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case NodeKind.VeineIchor: {
      const pulse = 0.6 + Math.sin(t * 2.2 + h * 9) * 0.4;
      g.fillStyle = `rgba(255,79,216,${0.14 + pulse * 0.12})`;
      disc(g, x, y, 0.62 * u); g.fill();
      g.fillStyle = '#1c0a1a';
      disc(g, x, y, 0.45 * u); g.fill();
      g.strokeStyle = '#ff4fd8'; g.lineWidth = 0.09 * u; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - 0.3 * u, y + 0.22 * u); g.lineTo(x - 0.08 * u, y + 0.02 * u);
      g.lineTo(x + 0.05 * u, y + 0.12 * u); g.lineTo(x + 0.3 * u, y - 0.24 * u);
      g.moveTo(x - 0.08 * u, y + 0.02 * u); g.lineTo(x - 0.16 * u, y - 0.26 * u);
      g.stroke();
      g.strokeStyle = `rgba(255,214,246,${pulse})`; g.lineWidth = 0.03 * u;
      g.stroke();
      g.lineCap = 'butt';
      break;
    }
  }
}

// ------------------------------------------------------------------ unités
export function drawAnimal(g: Ctx, type: AnimalId, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const k = type === 'vache' ? 1.35 : 1;
  const c = Math.cos(ang), s = Math.sin(ang);
  const step = Math.sin(t * 7 + x * 3 + y) * 0.04;
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u * k; g.lineCap = 'round';
  g.beginPath();
  for (const [fx, fy] of [[0.14, 0.13], [0.14, -0.13], [-0.14, 0.13], [-0.14, -0.13]] as const) {
    const bx = x + (fx * c - fy * s) * u * k, by = y + (fx * s + fy * c) * u * k;
    const ex = fx + (fy > 0 ? step : -step), ey = fy * 1.75;
    g.moveTo(bx, by);
    g.lineTo(x + (ex * c - ey * s) * u * k, y + (ex * s + ey * c) * u * k);
  }
  g.stroke();
  g.lineWidth = 0.035 * u;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x, y, 0.26 * u * k, 0.15 * u * k, ang, 0, TAU); g.fill(); g.stroke();
  if (type === 'vache') {
    g.fillStyle = '#4a3c36';
    disc(g, x - c * 0.08 * u, y - s * 0.08 * u, 0.07 * u); g.fill();
  }
  g.fillStyle = shade(col, -0.18);
  disc(g, x + c * 0.27 * u * k, y + s * 0.27 * u * k, 0.1 * u * k); g.fill(); g.stroke();
  g.lineCap = 'butt';
}

export function drawCreature(g: Ctx, type: CreatureId, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  if (type === 'broyeur') { drawBroyeur(g, x, y, u, ang, t, col); return; }
  const r = 0.23 * u;
  const legs = 3;
  const c = Math.cos(ang), s = Math.sin(ang);
  g.strokeStyle = OUTLINE; g.lineCap = 'round'; g.lineWidth = 0.055 * u;
  g.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < legs; i++) {
      const f = (i / (legs - 1) - 0.5) * 1.5;
      const w = Math.sin(t * 12 + i * 2 + side) * 0.18;
      const ax = f * r, ay = side * r * 0.7;
      const bx = (f + w) * r * 1.25, by = side * r * 1.75;
      g.moveTo(x + ax * c - ay * s, y + ax * s + ay * c);
      g.lineTo(x + bx * c - by * s, y + bx * s + by * c);
    }
  }
  g.stroke();
  g.lineWidth = 0.04 * u;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x, y, r * 1.1, r * 0.85, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#ffd0ee';
  const e = r * 0.36;
  disc(g, x + c * r * 0.6 - s * e, y + s * r * 0.6 + c * e, r * 0.16); g.fill();
  disc(g, x + c * r * 0.6 + s * e, y + s * r * 0.6 - c * e, r * 0.16); g.fill();
  g.lineCap = 'butt';
}

/** Broyeur : gros scarabée blindé, plaques de chitine et mandibules. */
function drawBroyeur(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // ombre
  g.fillStyle = 'rgba(8,4,10,0.35)';
  g.beginPath(); g.ellipse(x + 0.05 * u, y + 0.09 * u, 0.6 * u, 0.48 * u, ang, 0, TAU); g.fill();
  // pattes épaisses
  g.strokeStyle = OUTLINE; g.lineWidth = 0.13 * u;
  g.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 3; i++) {
      const f = (i - 1) * 0.3;
      const w = Math.sin(t * 7 + i * 2.1 + side) * 0.07;
      const [ax, ay] = P(f, side * 0.3), [kx, ky] = P(f + w * 0.5, side * 0.56), [bx, by] = P(f + w - 0.06, side * 0.72);
      g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(bx, by);
    }
  }
  g.stroke();
  g.strokeStyle = shade(col, -0.35); g.lineWidth = 0.06 * u; g.stroke();
  // mandibules
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.fillStyle = '#f0dcc0';
  const bite = 0.05 + Math.abs(Math.sin(t * 5)) * 0.07;
  for (let side = -1; side <= 1; side += 2) {
    const [a1, a2] = P(0.36, side * 0.2), [b1, b2] = P(0.74, side * (0.2 + bite)), [c1, c2] = P(0.8, side * bite), [d1, d2] = P(0.42, side * 0.06);
    g.beginPath(); g.moveTo(a1, a2); g.quadraticCurveTo(b1, b2, c1, c2); g.lineTo(d1, d2); g.closePath(); g.fill(); g.stroke();
  }
  // abdomen
  g.fillStyle = col;
  const [bx0, by0] = P(-0.1, 0);
  g.beginPath(); g.ellipse(bx0, by0, 0.44 * u, 0.36 * u, ang, 0, TAU); g.fill(); g.stroke();
  // plaques de chitine
  g.strokeStyle = '#e8c9a0'; g.lineWidth = 0.05 * u;
  for (const f of [-0.3, -0.12, 0.06]) {
    const w = Math.sqrt(Math.max(0, 1 - ((f + 0.1) / 0.44) * ((f + 0.1) / 0.44))) * 0.3;
    const [p1, p2] = P(f, -w), [q1, q2] = P(f + 0.07, 0), [r1, r2] = P(f, w);
    g.beginPath(); g.moveTo(p1, p2); g.quadraticCurveTo(q1, q2, r1, r2); g.stroke();
  }
  // tête blindée
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * u;
  g.fillStyle = shade(col, -0.4);
  const [hx, hy] = P(0.3, 0);
  g.beginPath(); g.ellipse(hx, hy, 0.19 * u, 0.25 * u, ang, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#ffd0ee';
  for (let side = -1; side <= 1; side += 2) { const [ex, ey] = P(0.38, side * 0.12); disc(g, ex, ey, 0.045 * u); g.fill(); }
  g.lineCap = 'butt';
}

export function drawHuman(g: Ctx, type: HumanId, x: number, y: number, u: number, ang: number, t: number, col: string): void {
  g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u; g.lineJoin = 'miter';
  switch (type) {
    case 'soldat':
      g.fillStyle = col;
      poly(g, x, y, [0.36, 0, -0.24, 0.24, -0.12, 0, -0.24, -0.24], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#eaf6ff';
      disc(g, x + Math.cos(ang) * 0.08 * u, y + Math.sin(ang) * 0.08 * u, 0.055 * u); g.fill();
      break;
    case 'incinerateur':
      g.fillStyle = '#39485c';
      poly(g, x, y, [0.24, 0.24, -0.24, 0.24, -0.24, -0.24, 0.24, -0.24], u, ang); g.fill(); g.stroke();
      g.fillStyle = col;
      poly(g, x, y, [0.42, 0.07, 0.1, 0.12, 0.1, -0.12, 0.42, -0.07], u, ang); g.fill(); g.stroke();
      poly(g, x, y, [-0.06, 0.14, -0.2, 0.14, -0.2, -0.14, -0.06, -0.14], u, ang); g.fill();
      break;
    case 'drone': {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.beginPath(); g.ellipse(x + 0.2 * u, y + 0.35 * u, 0.24 * u, 0.13 * u, 0, 0, TAU); g.fill();
      g.strokeStyle = col; g.lineWidth = 0.05 * u;
      const ra = t * 18;
      g.beginPath();
      for (const [dx, dy] of [[0.26, 0.26], [-0.26, 0.26], [0.26, -0.26], [-0.26, -0.26]] as const) {
        const px = x + dx * u, py = y + dy * u;
        g.moveTo(x, y); g.lineTo(px, py);
        g.moveTo(px - Math.cos(ra) * 0.12 * u, py - Math.sin(ra) * 0.12 * u);
        g.lineTo(px + Math.cos(ra) * 0.12 * u, py + Math.sin(ra) * 0.12 * u);
      }
      g.stroke();
      g.strokeStyle = '#0a1420';
      g.fillStyle = col;
      poly(g, x, y, [0.2, 0, 0, 0.14, -0.2, 0, 0, -0.14], u, ang); g.fill(); g.stroke();
      break;
    }
    case 'titan': {
      const c = Math.cos(ang), s = Math.sin(ang);
      const P = (fx: number, fy: number): [number, number] => [x + (fx * c - fy * s) * u, y + (fx * s + fy * c) * u];
      g.lineJoin = 'round';
      // ombre portée
      g.fillStyle = 'rgba(0,0,0,0.38)';
      disc(g, x + 0.18 * u, y + 0.26 * u, 1.42 * u); g.fill();
      // quatre jambes massives
      const st = Math.sin(t * 2.2) * 0.14;
      g.lineCap = 'round';
      for (const [dx, dy, o] of [[0.75, 0.85, st], [-0.75, 0.85, -st], [0.75, -0.85, -st], [-0.75, -0.85, st]] as const) {
        const [ax, ay] = P(dx * 0.7, dy * 0.7), [bx, by] = P(dx * 1.25 + o, dy * 1.45);
        g.strokeStyle = '#0a1420'; g.lineWidth = 0.36 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        g.strokeStyle = '#2b3d66'; g.lineWidth = 0.22 * u;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        g.fillStyle = '#8ea3c8'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
        disc(g, bx, by, 0.22 * u); g.fill(); g.stroke();
      }
      g.lineCap = 'butt';
      // deux canons longs
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.07 * u;
      for (const side of [-1, 1]) {
        g.fillStyle = '#c9d6ee';
        poly(g, x, y, [0.5, side * 0.62, 1.95, side * 0.56, 1.95, side * 0.36, 0.5, side * 0.3], u, ang); g.fill(); g.stroke();
        g.fillStyle = '#ff9a3c';
        poly(g, x, y, [1.72, side * 0.6, 2.02, side * 0.6, 2.02, side * 0.32, 1.72, side * 0.32], u, ang); g.fill(); g.stroke();
      }
      // coque octogonale
      g.fillStyle = col; g.lineWidth = 0.09 * u;
      poly(g, x, y, [1.15, 0.48, 0.48, 1.15, -0.48, 1.15, -1.15, 0.48, -1.15, -0.48, -0.48, -1.15, 0.48, -1.15, 1.15, -0.48], u, ang); g.fill(); g.stroke();
      g.fillStyle = shade(col, 0.22); g.lineWidth = 0.05 * u;
      poly(g, x, y, [0.8, 0.33, 0.33, 0.8, -0.33, 0.8, -0.8, 0.33, -0.8, -0.33, -0.33, -0.8, 0.33, -0.8, 0.8, -0.33], u, ang); g.fill(); g.stroke();
      // chevrons d'avertissement à l'avant
      g.fillStyle = '#ffcf4a';
      for (const k of [-0.3, 0, 0.3]) {
        poly(g, x, y, [0.86, k - 0.1, 1.06, k - 0.1, 1.12, k + 0.02, 0.92, k + 0.02], u, ang); g.fill();
      }
      // réacteur
      const p = 0.6 + Math.sin(t * 4) * 0.4;
      g.fillStyle = '#0a1420';
      disc(g, x, y, 0.44 * u); g.fill();
      g.fillStyle = `rgba(255,${90 + (p * 80) | 0},60,1)`;
      disc(g, x, y, (0.28 + p * 0.05) * u); g.fill();
      g.fillStyle = '#fff1d0';
      disc(g, x, y, 0.11 * u); g.fill();
      g.strokeStyle = `rgba(255,120,70,${0.25 + p * 0.3})`; g.lineWidth = 0.06 * u;
      disc(g, x, y, (0.55 + p * 0.06) * u); g.stroke();
      // modules d'épaule
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.05 * u; g.fillStyle = '#8ea3c8';
      for (const side of [-1, 1]) { const [mx, my] = P(-0.72, side * 0.5); disc(g, mx, my, 0.17 * u); g.fill(); g.stroke(); }
      break;
    }
    case 'marcheur': {
      const st = Math.sin(t * 4) * 0.08;
      g.strokeStyle = '#1b2a44'; g.lineWidth = 0.13 * u;
      g.beginPath();
      for (const [dx, dy, o] of [[0.5, 0.5, st], [-0.5, 0.5, -st], [0.5, -0.5, -st], [-0.5, -0.5, st]] as const) {
        g.moveTo(x + dx * 0.5 * u, y + dy * 0.5 * u);
        g.lineTo(x + (dx * 1.25 + o) * u, y + dy * 1.2 * u);
      }
      g.stroke();
      g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
      g.fillStyle = col;
      poly(g, x, y, [0.55, 0, 0.28, 0.48, -0.28, 0.48, -0.55, 0, -0.28, -0.48, 0.28, -0.48], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#dbe8ff';
      poly(g, x, y, [0.95, 0.07, 0.2, 0.1, 0.2, -0.1, 0.95, -0.07], u, ang); g.fill(); g.stroke();
      g.fillStyle = '#ff9a3c';
      disc(g, x, y, 0.12 * u); g.fill();
      break;
    }
  }
}

export function drawOutpost(g: Ctx, x: number, y: number, u: number, level: number, t: number): void {
  const a = 1.15 * u;
  g.lineJoin = 'miter';
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(x - a + 0.15 * u, y - a + 0.2 * u, a * 2, a * 2);
  g.fillStyle = '#2a3a52'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.08 * u;
  g.fillRect(x - a, y - a, a * 2, a * 2); g.strokeRect(x - a, y - a, a * 2, a * 2);
  g.fillStyle = '#3d6fd9';
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    poly(g, x + dx * a, y + dy * a, [0, -0.36, 0.36, 0, 0, 0.36, -0.36, 0], u); g.fill(); g.stroke();
  }
  g.fillStyle = '#5fb0ff';
  poly(g, x, y, [0, -0.62, 0.54, -0.31, 0.54, 0.31, 0, 0.62, -0.54, 0.31, -0.54, -0.31], u); g.fill(); g.stroke();
  g.fillStyle = `rgba(255,154,60,${0.65 + Math.sin(t * 3) * 0.3})`;
  disc(g, x, y, 0.2 * u); g.fill();
  g.fillStyle = '#eaf6ff';
  for (let i = 0; i < Math.min(level, 6); i++) g.fillRect(x - a + (0.16 + i * 0.24) * u, y + a - 0.3 * u, 0.15 * u, 0.15 * u);
}

/** Petite icône de tentacule pour la barre d'outils. */
export function drawTentacleIcon(g: Ctx, x: number, y: number, u: number): void {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const path = (): void => {
    g.beginPath();
    g.moveTo(x - 0.38 * u, y + 0.36 * u);
    g.bezierCurveTo(x - 0.3 * u, y - 0.2 * u, x + 0.1 * u, y + 0.3 * u, x + 0.36 * u, y - 0.34 * u);
  };
  g.strokeStyle = OUTLINE; g.lineWidth = 0.3 * u; path(); g.stroke();
  g.strokeStyle = '#b8437f'; g.lineWidth = 0.2 * u; path(); g.stroke();
  g.fillStyle = '#8fd14f';
  disc(g, x + 0.02 * u, y + 0.03 * u, 0.07 * u); g.fill();
}

export function drawRemoveIcon(g: Ctx, x: number, y: number, u: number): void {
  g.lineCap = 'round';
  g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.14 * u;
  g.beginPath();
  g.moveTo(x - 0.28 * u, y - 0.28 * u); g.lineTo(x + 0.28 * u, y + 0.28 * u);
  g.moveTo(x + 0.28 * u, y - 0.28 * u); g.lineTo(x - 0.28 * u, y + 0.28 * u);
  g.stroke();
}
