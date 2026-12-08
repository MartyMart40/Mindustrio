/**
 * Fusée éclairante humaine (voir sim/fusee.ts) : pendant la montée, une étincelle file vers le ciel en laissant une traînée ; une fois
 * éclatée, un éclat flotte, oscille et descend lentement, avec une flaque de lumière sur le sol. Trois styles (classique, néon, encre).
 * Tout se calcule depuis l'état (`f.t`) et l'heure d'affichage ; `calme` (Effets réduits) fige l'oscillation et la dérive, `simple`
 * (qualité Basse ou rendu simplifié) supprime les dégradés et la traînée détaillée.
 */
import { FUSEE } from '../content/content';
import { avancementEclat, fuseeAllumee, hauteurFusee, positionFusee, VIE_FUSEE } from '../sim/fusee';
import type { Fusee } from '../sim/types';
import type { Style } from './style';

const TAU = Math.PI * 2;

export interface OptsFusee { style: Style; calme: boolean; simple: boolean }

interface Teinte { corps: string; coeur: string; halo: string; traine: string; contour: string }
const TEINTES: Record<Style, Teinte> = {
  classique: { corps: '#ff8a3a', coeur: '#fff3c8', halo: '255,170,80', traine: '255,200,120', contour: '#2a0e08' },
  neon: { corps: '#ff3ea5', coeur: '#eaffff', halo: '60,230,255', traine: '120,240,255', contour: '#050a24' },
  encre: { corps: '#4a3b2c', coeur: '#f1e5c4', halo: '241,229,196', traine: '74,59,44', contour: '#15100c' },
};

/** Part de lumière restante : pleine presque tout l'éclat, qui s'éteint dans la dernière seconde et demie. */
export function intensiteFusee(f: Fusee): number {
  if (!fuseeAllumee(f)) return 0;
  return Math.min(1, (VIE_FUSEE - f.t) / 45);
}

/** Position de l'éclat à l'écran (tuiles) : un peu de dérive et d'oscillation autour du point d'éclat, nulle en Effets réduits. */
export function posEclat(f: Fusee, t: number, calme: boolean): { x: number; y: number; haut: number } {
  const haut = hauteurFusee(f), p = positionFusee(f);
  const dx = calme ? 0 : Math.sin(t * 1.3 + f.x * 2.1) * 0.22 + Math.sin(t * 3.1 + f.y) * 0.06;
  const dy = calme ? 0 : Math.sin(t * 2.2 + f.y * 1.7) * 0.07;
  return { x: p.x + dx, y: p.y + dy, haut };
}

/** Dessine la fusée `f` (montée avec traînée, ou éclat qui flotte) dans le repère du monde (une unité = une tuile). */
export function drawFusee(g: CanvasRenderingContext2D, f: Fusee, t: number, o: OptsFusee): void {
  const te = TEINTES[o.style];
  if (f.t < FUSEE.montee) drawMontee(g, f, te, o);
  else drawEclat(g, f, t, te, o);
}

function drawMontee(g: CanvasRenderingContext2D, f: Fusee, te: Teinte, o: OptsFusee): void {
  const p = positionFusee(f), h = hauteurFusee(f);
  const px = p.x, py = p.y - h;
  // ombre sur le sol
  g.fillStyle = 'rgba(8,4,10,0.2)';
  g.beginPath(); g.ellipse(p.x + 0.1, p.y + 0.08, 0.1, 0.06, 0, 0, TAU); g.fill();
  // traînée : quelques points échelonnés vers l'arrière, qui s'effacent
  const n = o.simple ? 3 : 8;
  g.lineCap = 'round';
  for (let i = n; i >= 1; i--) {
    const d = { ...f, t: Math.max(0, f.t - i * 1.4) }, e = { ...f, t: Math.max(0, f.t - (i - 1) * 1.4) };
    const q = positionFusee(d), r = positionFusee(e);
    const a = (1 - i / (n + 1)) * 0.6;
    g.strokeStyle = o.style === 'neon' ? `rgba(${te.halo},${a})` : `rgba(${te.traine},${a})`;
    g.lineWidth = 0.1 * (1 - i / (n + 2)) + 0.02;
    g.beginPath(); g.moveTo(q.x, q.y - hauteurFusee(d)); g.lineTo(r.x, r.y - hauteurFusee(e)); g.stroke();
  }
  g.lineCap = 'butt';
  // tête
  g.fillStyle = te.contour; g.beginPath(); g.arc(px, py, 0.13, 0, TAU); g.fill();
  g.fillStyle = te.coeur; g.beginPath(); g.arc(px, py, 0.085, 0, TAU); g.fill();
}

function drawEclat(g: CanvasRenderingContext2D, f: Fusee, t: number, te: Teinte, o: OptsFusee): void {
  const k = intensiteFusee(f);
  if (k <= 0) return;
  const e = posEclat(f, t, o.calme), s = avancementEclat(f);
  const ey = e.y - e.haut;
  const R = FUSEE.rayon;
  // flaque de lumière sur le sol : s'éteint à la fin, plus pâle quand l'éclat descend
  const pa = k * (0.2 - 0.06 * s);
  if (o.style === 'encre') {
    g.strokeStyle = `rgba(21,16,12,${0.5 * k})`; g.lineWidth = 0.05; g.setLineDash([0.25, 0.2]);
    g.beginPath(); g.arc(f.x, f.y, R * 0.97, 0, TAU); g.stroke(); g.setLineDash([]);
  } else if (o.simple) {
    g.fillStyle = `rgba(${te.halo},${pa * 0.8})`;
    g.beginPath(); g.arc(f.x, f.y, R * 0.9, 0, TAU); g.fill();
  } else {
    const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
    gr.addColorStop(0, `rgba(${te.halo},${pa})`); gr.addColorStop(0.7, `rgba(${te.halo},${pa * 0.55})`); gr.addColorStop(1, `rgba(${te.halo},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, R, 0, TAU); g.fill();
  }
  if (o.style === 'neon') { g.strokeStyle = `rgba(${te.halo},${0.35 * k})`; g.lineWidth = 0.05; g.beginPath(); g.arc(f.x, f.y, R * 0.97, 0, TAU); g.stroke(); }
  // ombre de l'éclat sur le sol
  g.fillStyle = `rgba(8,4,10,${0.14 * k})`;
  g.beginPath(); g.ellipse(e.x + 0.15, f.y + 0.1, 0.18, 0.1, 0, 0, TAU); g.fill();
  // halo de l'éclat (pas en simple)
  const pulse = o.calme ? 1 : 1 + 0.12 * Math.sin(t * 9 + f.x) + 0.06 * Math.sin(t * 23 + f.y);
  if (!o.simple && o.style !== 'encre') {
    const hr = 1.5 * pulse;
    const gr = g.createRadialGradient(e.x, ey, 0, e.x, ey, hr);
    gr.addColorStop(0, `rgba(${te.halo},${0.55 * k})`); gr.addColorStop(1, `rgba(${te.halo},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(e.x, ey, hr, 0, TAU); g.fill();
  }
  // rayons en croix qui tournent doucement (figés en Effets réduits)
  const rot = o.calme ? 0.4 : t * 0.9 + f.x;
  g.strokeStyle = o.style === 'encre' ? `rgba(21,16,12,${0.8 * k})` : `rgba(${te.halo},${0.7 * k})`;
  g.lineWidth = o.style === 'encre' ? 0.06 : 0.05; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = rot + (i * TAU) / 4, L = (i % 2 === 0 ? 0.62 : 0.4) * pulse;
    g.beginPath(); g.moveTo(e.x + Math.cos(a) * 0.14, ey + Math.sin(a) * 0.14); g.lineTo(e.x + Math.cos(a) * L, ey + Math.sin(a) * L); g.stroke();
  }
  g.lineCap = 'butt';
  // corps de l'éclat
  g.fillStyle = te.contour; g.beginPath(); g.arc(e.x, ey, 0.27 * pulse, 0, TAU); g.fill();
  g.fillStyle = o.style === 'encre' ? te.coeur : te.corps; g.beginPath(); g.arc(e.x, ey, 0.21 * pulse, 0, TAU); g.fill();
  g.fillStyle = te.coeur; g.beginPath(); g.arc(e.x - 0.03, ey - 0.03, 0.11 * pulse, 0, TAU); g.fill();
}
