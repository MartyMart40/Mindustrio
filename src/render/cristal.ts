/**
 * Caverne de cristal à l'écran : la forme des grappes (cuite dans le sol, voir terrain.ts) et leur résonance animée.
 *
 * Tout se lit dans la simulation : la phase d'une grappe est une fonction du tic (etatGrappe, sim/cristal.ts). La pause arrête
 * tout, aucun hasard (les formes viennent d'un hachage de la graine de la grappe).
 *  - repos : un halo discret qui respire (la grappe luit dans le noir) ;
 *  - charge : le halo grossit, les cristaux s'éclairent, un anneau pointillé marque la zone de l'éclat ;
 *  - écho : l'éclat part en onde et en éclats rayonnants, puis s'éteint.
 *
 * Effets réduits : rien ne respire ni ne tremble, mais l'anneau, la charge et l'éclat restent (ils portent l'information).
 * Qualité Basse : pas de halos au repos, moins de rayons. Modes de couleurs : le danger change de teinte (daltonisme : blanc ;
 * contraste élevé : jaune franc). Néon : les cristaux luisent (addition de lumière) et leurs arêtes s'allument. Encre : les
 * cristaux sont cernés d'un trait de plume, l'onde est tracée à l'encre.
 */
import { CRISTAL } from '../content/content';
import type { GameState } from '../sim/types';
import { CHUNK } from '../sim/types';
import { etatGrappe } from '../sim/cristal';
import { grappesDuMorceau } from '../sim/world';
import { couleurDanger } from './meteores';

const TAU = Math.PI * 2;

export interface OptionsCristal { calme: boolean; lowDetail: boolean; mode: string; style: 'classique' | 'neon' | 'encre' }

/** Un cristal d'une grappe : décalage horizontal et vertical de son pied (tuiles), hauteur, demi-largeur, inclinaison du sommet. */
export interface Cristal { dx: number; dy: number; h: number; w: number; lean: number }

/** Hachage d'un entier vers [0, 1) (sans état, sans Math.random). */
function hash(n: number, k: number): number {
  let h = (n * 374761393 + k * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Cristaux d'une grappe, du plus lointain au plus proche (ordre de dessin). Le premier est le grand cristal du centre ; les
 * autres l'entourent. `detail` : nombre de cristaux (5 en qualité normale, 3 en Basse). Dimensions en tuiles.
 */
export function cristauxDeLaGrappe(graine: number, detail = 5): Cristal[] {
  const n = Math.max(2, detail);
  const out: Cristal[] = [];
  out.push({ dx: (hash(graine, 1) - 0.5) * 0.2, dy: -0.12, h: 2 + 0.6 * hash(graine, 2), w: 0.33 + 0.06 * hash(graine, 3), lean: (hash(graine, 4) - 0.5) * 0.22 });
  for (let i = 1; i < n; i++) {
    const a = (i / (n - 1)) * TAU + hash(graine, 10 + i) * 0.9;
    const d = 0.5 + 0.28 * hash(graine, 20 + i);
    out.push({
      dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.55 + 0.06,
      h: 0.8 + 0.95 * hash(graine, 30 + i), w: 0.19 + 0.12 * hash(graine, 40 + i), lean: (Math.cos(a) * 0.5 + (hash(graine, 50 + i) - 0.5) * 0.3) * 0.5,
    });
  }
  out.sort((p, q) => p.dy - q.dy);
  return out;
}

/** Teintes (r, g, b) du halo, de la charge et de l'onde selon le style et le mode de couleurs. */
export function teintesCristal(style: string, mode: string): { halo: string; charge: string; onde: string; encre: string } {
  const danger = mode === 'daltonisme' || mode === 'contraste' ? hexRgb(couleurDanger(mode)) : null;
  if (style === 'neon') return { halo: '120,90,255', charge: danger ?? '90,255,255', onde: danger ?? '230,120,255', encre: '0,0,0' };
  if (style === 'encre') return { halo: '70,60,110', charge: danger ?? '60,50,90', onde: danger ?? '40,30,70', encre: '34,26,20' };
  return { halo: '130,110,255', charge: danger ?? '170,150,255', onde: danger ?? '210,190,255', encre: '0,0,0' };
}
function hexRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
}

/** Opacité de l'écho au fil de sa vie (p de 0 à 1) : un flash franc puis une extinction douce. */
export function opaciteEcho(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return p < 0.15 ? p / 0.15 : (1 - p) / 0.85;
}
/** Rayon relatif de l'onde (0 à 1 du rayon des dégâts) : elle part vite, puis s'étale. */
export function rayonEcho(p: number): number {
  const u = Math.max(0, Math.min(1, p / 0.5));
  return 1 - (1 - u) * (1 - u);
}

// ------------------------------------------------------------ lutins de halo (un par teinte)
const lutins = new Map<string, HTMLCanvasElement>();
function lutin(rgb: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let c = lutins.get(rgb);
  if (c !== undefined) return c;
  c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  if (g === null) return null;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(0.4, 'rgba(' + rgb + ',0.5)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  lutins.set(rgb, c);
  return c;
}
function tache(g: CanvasRenderingContext2D, rgb: string, x: number, y: number, r: number, a: number): void {
  if (a <= 0.004) return;
  const l = lutin(rgb);
  g.globalAlpha = Math.min(1, a);
  if (l !== null) { g.drawImage(l, x - r, y - r, r * 2, r * 2); return; }
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

/** Contour d'un cristal planté en (x, y) dans le repère monde (pied au centre de la base). */
function tracerCristal(g: CanvasRenderingContext2D, x: number, y: number, c: Cristal): void {
  const sx = x + c.dx, sy = y + c.dy;
  g.moveTo(sx - c.w, sy);
  g.lineTo(sx - c.w * 0.9 + c.lean, sy - c.h * 0.72);
  g.lineTo(sx + c.lean, sy - c.h);
  g.lineTo(sx + c.w * 0.9 + c.lean, sy - c.h * 0.72);
  g.lineTo(sx + c.w, sy);
  g.closePath();
}

/** Dessine les grappes visibles, dans le repère monde (une unité = une tuile), par-dessus les unités. */
export function dessinerCristal(g: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, o: OptionsCristal): void {
  const teintes = teintesCristal(o.style, o.mode);
  const tic = state.tick;
  const cx0 = Math.floor((x0 - 4) / CHUNK), cy0 = Math.floor((y0 - 4) / CHUNK), cx1 = Math.floor((x1 + 4) / CHUNK), cy1 = Math.floor((y1 + 4) / CHUNK);
  g.save();
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    for (const gr of grappesDuMorceau(state.seed, state.planet, cx, cy)) {
      if (gr.x < x0 - 4 || gr.x > x1 + 4 || gr.y < y0 - 4 || gr.y > y1 + 4) continue;
      const e = etatGrappe(gr, tic);
      const x = gr.x + 0.5, y = gr.y + 0.5;
      const respire = o.calme ? 1 : 0.8 + 0.2 * Math.sin(time * 1.3 + gr.graine);
      if (e.phase === 'repos') dessinerRepos(g, gr.graine, x, y, zoom, respire, o, teintes);
      else if (e.phase === 'charge') dessinerCharge(g, gr.graine, x, y, e.p, time, zoom, o, teintes);
      else dessinerEcho(g, gr.graine, x, y, e.p, zoom, o, teintes);
    }
  }
  g.restore();
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

/** Arêtes des cristaux : Néon, un trait lumineux ; Encre, un trait de plume ; Classique, rien (le sol les porte déjà). */
function aretes(g: CanvasRenderingContext2D, graine: number, x: number, y: number, zoom: number, o: OptionsCristal, t: { halo: string; charge: string; encre: string }, force: number): void {
  if (o.style === 'classique') return;
  const cr = cristauxDeLaGrappe(graine, o.lowDetail ? 3 : 5);
  g.beginPath();
  for (const c of cr) tracerCristal(g, x, y, c);
  if (o.style === 'neon') {
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(0.05, 3.2 / zoom); g.strokeStyle = 'rgba(' + t.halo + ',' + (0.18 * force).toFixed(3) + ')'; g.globalAlpha = 1; g.stroke();
    g.lineWidth = Math.max(0.03, 1.2 / zoom); g.strokeStyle = 'rgba(' + t.charge + ',' + (0.75 * force).toFixed(3) + ')'; g.stroke();
    g.globalCompositeOperation = 'source-over';
  } else {
    g.lineJoin = 'round';
    g.lineWidth = Math.max(0.04, 1.4 / zoom); g.strokeStyle = 'rgba(' + t.encre + ',' + (0.8 * force).toFixed(3) + ')'; g.globalAlpha = 1; g.stroke();
  }
}

/** Au repos : une lueur douce au pied des cristaux (Néon : plus vive). */
function dessinerRepos(g: CanvasRenderingContext2D, graine: number, x: number, y: number, zoom: number, respire: number, o: OptionsCristal, t: { halo: string; charge: string; encre: string }): void {
  if (!o.lowDetail && o.style !== 'encre') {
    g.globalCompositeOperation = 'lighter';
    tache(g, t.halo, x, y - 0.5, 1.9, (o.style === 'neon' ? 0.42 : 0.22) * respire);
    g.globalCompositeOperation = 'source-over';
  }
  aretes(g, graine, x, y, zoom, o, t, respire);
  g.globalAlpha = 1;
}

/** La grappe se charge : lueur de plus en plus forte, cristaux éclairés, anneau pointillé de la zone de l'éclat qui pulse. */
function dessinerCharge(g: CanvasRenderingContext2D, graine: number, x: number, y: number, p: number, time: number, zoom: number, o: OptionsCristal, t: { halo: string; charge: string; encre: string }): void {
  const R = CRISTAL.grappe.rayon;
  const lw = Math.max(0.06, 2.2 / zoom);
  const pulse = o.calme ? 1 : 0.7 + 0.3 * Math.sin(time * 16);
  if (o.style !== 'encre') {
    g.globalCompositeOperation = 'lighter';
    tache(g, t.charge, x, y - 0.5, 1.6 + 1.6 * p, (0.2 + 0.4 * p) * pulse);
    // les cristaux s'éclairent de l'intérieur
    const cr = cristauxDeLaGrappe(graine, o.lowDetail ? 3 : 5);
    g.beginPath();
    for (const c of cr) tracerCristal(g, x, y, c);
    g.globalAlpha = (0.12 + 0.4 * p) * pulse; g.fillStyle = 'rgb(' + t.charge + ')'; g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  aretes(g, graine, x, y, zoom, o, t, 1);
  g.globalAlpha = 1;
  g.lineWidth = lw * 1.8; g.strokeStyle = 'rgba(8,6,20,0.5)'; g.setLineDash([R * 0.28, R * 0.2]);
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  g.lineWidth = lw; g.strokeStyle = 'rgba(' + (o.style === 'encre' ? t.encre : t.charge) + ',' + ((0.5 + 0.4 * p) * pulse).toFixed(3) + ')';
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}

/** L'éclat : un flash au pied de la grappe, une onde qui part jusqu'au rayon des dégâts, des éclats qui rayonnent. */
function dessinerEcho(g: CanvasRenderingContext2D, graine: number, x: number, y: number, p: number, zoom: number, o: OptionsCristal, t: { halo: string; charge: string; onde: string; encre: string }): void {
  const R = CRISTAL.grappe.rayon;
  const a = opaciteEcho(p), re = rayonEcho(p);
  if (a <= 0) return;
  const encre = o.style === 'encre';
  if (!encre) {
    g.globalCompositeOperation = 'lighter';
    tache(g, t.onde, x, y - 0.5, 1.2 + 1.4 * (1 - p), 0.7 * a);
    tache(g, t.onde, x, y, R * re, 0.22 * a);
  }
  g.globalAlpha = 1;
  g.lineWidth = Math.max(0.05, 2.2 / zoom) * (1.3 - re * 0.5);
  g.strokeStyle = 'rgba(' + (encre ? t.encre : t.onde) + ',' + (0.85 * a).toFixed(3) + ')';
  g.beginPath(); g.arc(x, y, R * re, 0, TAU); g.stroke();
  // éclats : des traits qui partent du centre et s'allongent avec l'onde
  const n = o.lowDetail ? 6 : 12;
  g.lineWidth = Math.max(0.04, 1.3 / zoom);
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + hash(graine, 70 + i) * 0.4;
    const d0 = R * re * 0.55, d1 = R * re * (0.95 + 0.1 * hash(graine, 90 + i));
    g.moveTo(x + Math.cos(ang) * d0, y + Math.sin(ang) * d0 * 0.8);
    g.lineTo(x + Math.cos(ang) * d1, y + Math.sin(ang) * d1 * 0.8);
  }
  g.strokeStyle = 'rgba(' + (encre ? t.encre : t.charge) + ',' + (0.75 * a).toFixed(3) + ')';
  g.stroke();
  g.globalCompositeOperation = 'source-over';
  aretes(g, graine, x, y, zoom, o, t, 1);
  g.globalAlpha = 1;
}
