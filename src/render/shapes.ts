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
  switch (type) {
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
  const big = type === 'broyeur';
  const r = (big ? 0.42 : 0.23) * u;
  const legs = big ? 4 : 3;
  const c = Math.cos(ang), s = Math.sin(ang);
  g.strokeStyle = OUTLINE; g.lineCap = 'round'; g.lineWidth = (big ? 0.08 : 0.055) * u;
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
  if (big) {
    g.strokeStyle = shade(col, 0.5); g.lineWidth = 0.07 * u;
    g.beginPath();
    g.arc(x + c * r * 1.05, y + s * r * 1.05, r * 0.5, ang - 1.3, ang - 0.25);
    g.stroke();
    g.beginPath();
    g.arc(x + c * r * 1.05, y + s * r * 1.05, r * 0.5, ang + 0.25, ang + 1.3);
    g.stroke();
  }
  g.fillStyle = '#ffd0ee';
  const e = r * 0.36;
  disc(g, x + c * r * 0.6 - s * e, y + s * r * 0.6 + c * e, r * 0.16); g.fill();
  disc(g, x + c * r * 0.6 + s * e, y + s * r * 0.6 - c * e, r * 0.16); g.fill();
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
