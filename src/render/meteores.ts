/**
 * Pluie de météores à l'écran : ombre qui grossit au point d'impact 2 s avant (repère de danger), traînée de feu dans
 * le ciel (le style de la chute du cerveau, src/ui/chuteDessin.ts, en version légère), flash de l'impact, fragments
 * célestes qui scintillent. Tout se lit dans state.meteores (impacts tirés à l'annonce, fragments) et dans le tic de la
 * simulation : la pause arrête tout, et rien n'est tiré au hasard. Les fonctions pures sont testées dans tests/meteores.test.ts.
 *
 * Effets réduits (et prefers-reduced-motion) : l'ombre et le flash restent (ils portent l'information), mais la
 * traînée est un simple trait fixe, sans halo ni flammèches, et les fragments ne scintillent pas. Qualité Basse :
 * pas de halo, une seule couche de traînée. Modes de couleurs : le danger change de teinte (daltonisme : blanc ; contraste élevé : jaune franc).
 */
import { METEORES, NODES } from '../content/content';
import type { FragmentCeleste, GameState, ImpactMeteore } from '../sim/types';
import { NodeKind, TPS } from '../sim/types';
import { styleCourant } from './style';

const TAU = Math.PI * 2;

/** Couleur du danger (ombre, anneau de la minicarte) selon le mode de couleurs. */
export function couleurDanger(mode: string): string {
  return mode === 'daltonisme' ? '#ffffff' : mode === 'contraste' ? '#ffe066' : '#ff6a3c';
}

/** Couleur d'un fragment selon sa matière et le mode de couleurs (le blanc se détache en daltonisme et en contraste élevé). */
export function couleurFragment(kind: NodeKind, mode: string): string {
  if (mode === 'daltonisme') return '#ffffff';
  if (mode === 'contraste') return '#7fffe0';
  return NODES[kind]?.color ?? '#ffffff';
}

/** Avancement (0 à 1) de l'ombre d'un impact au tic donné : 0 quand elle apparaît, 1 à l'impact ; null hors de sa fenêtre. */
export function progresOmbre(im: ImpactMeteore, tic: number): number | null {
  if (im.done && tic >= im.at) return null;
  const d = im.at - tic;
  if (d > METEORES.ombre || d < 0) return null;
  return 1 - d / METEORES.ombre;
}

/** Avancement (0 à 1) de la chute du météore : 0 en haut du ciel, 1 à l'impact ; null hors de sa fenêtre. */
export function progresChute(im: ImpactMeteore, tic: number): number | null {
  const d = im.at - tic;
  if (d > METEORES.chute || d < 0) return null;
  return 1 - d / METEORES.chute;
}

/** Âge (0 à 1) du flash d'impact : 0 à l'impact, 1 quand il s'est éteint ; null hors de sa fenêtre. */
export const DUREE_FLASH = Math.round(0.7 * TPS);
export function ageFlash(im: ImpactMeteore, tic: number): number | null {
  const a = tic - im.at;
  if (a < 0 || a >= DUREE_FLASH) return null;
  return a / DUREE_FLASH;
}

/** Position du météore dans le ciel à l'avancement p : il vient du haut, penché selon l'angle de l'impact, et rejoint le sol. */
export function positionMeteore(im: ImpactMeteore, p: number): { x: number; y: number } {
  const reste = Math.pow(1 - p, 1.25) * 34;
  return { x: im.x + Math.cos(im.ang) * reste, y: im.y + Math.sin(im.ang) * reste };
}

/** Opacité du fragment : pleine, puis il clignote pendant ses 30 dernières secondes. */
export function opaciteFragment(f: FragmentCeleste, tic: number, calme: boolean): number {
  const reste = f.expire - tic;
  if (reste <= 0) return 0;
  if (reste > 30 * TPS) return 1;
  if (calme) return 0.35 + 0.65 * (reste / (30 * TPS));
  return reste % 20 < 10 ? 1 : 0.45;
}

/** Fragment le plus proche d'un point (repère de bord d'écran, bouton Voir), ou null. */
export function fragmentLePlusProche(state: GameState, x: number, y: number): FragmentCeleste | null {
  let best: FragmentCeleste | null = null, bd = Infinity;
  for (const f of state.meteores?.frags ?? []) {
    const d = (f.x + 0.5 - x) ** 2 + (f.y + 0.5 - y) ** 2;
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

/** Cible du bouton « Voir » : le fragment le plus proche du joueur, sinon l'impact à venir le plus proche de la colonie (qui laissera un fragment). */
export function cibleVoir(state: GameState): { x: number; y: number } | null {
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const f = fragmentLePlusProche(state, bx, by);
  if (f !== null) return { x: f.x + 0.5, y: f.y + 0.5 };
  const cur = state.meteores?.cur;
  if (cur === undefined) return null;
  let best: ImpactMeteore | null = null, bd = Infinity;
  for (const im of cur.impacts) {
    const d = (im.x - bx) ** 2 + (im.y - by) ** 2;
    if (d < bd) { bd = d; best = im; }
  }
  return best === null ? null : { x: best.x, y: best.y };
}

/** Vrai s'il y a quelque chose à dessiner (pluie annoncée ou en cours, ou fragments au sol). */
export function pluieVisible(state: GameState): boolean {
  const m = state.meteores;
  return m !== undefined && (m.cur !== undefined || m.frags.length > 0);
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
}

export interface OptionsMeteores { calme: boolean; lowDetail: boolean; mode: string }

/** Dessine la pluie dans le repère monde (une unité = une tuile) : ombres, météores et flashs, puis fragments. */
export function dessinerMeteores(g: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, o: OptionsMeteores): void {
  const m = state.meteores;
  if (m === undefined) return;
  const tic = state.tick;
  const cur = m.cur;
  const danger = couleurDanger(o.mode);
  if (cur !== undefined) {
    for (const im of cur.impacts) {
      const ombre = progresOmbre(im, tic);
      const chute = progresChute(im, tic);
      const flash = ageFlash(im, tic);
      if (ombre === null && chute === null && flash === null) continue;
      const marge = chute !== null ? 40 : 6;
      if (im.x < x0 - marge || im.x > x1 + marge || im.y < y0 - marge || im.y > y1 + marge) continue;
      if (ombre !== null) dessinerOmbre(g, im, ombre, danger, zoom);
      if (chute !== null) dessinerChute(g, im, chute, o);
      if (flash !== null) dessinerFlash(g, im, flash, o);
    }
  }
  for (const f of m.frags) {
    if (f.x < x0 - 2 || f.x > x1 + 2 || f.y < y0 - 2 || f.y > y1 + 2) continue;
    dessinerFragment(g, f, tic, time, o);
  }
}

/** Ombre qui grossit : disque sombre, anneau de danger à la portée du souffle, croix au centre. */
function dessinerOmbre(g: CanvasRenderingContext2D, im: ImpactMeteore, p: number, danger: string, zoom: number): void {
  const R = METEORES.rayon;
  const r = R * (0.25 + 0.75 * p);
  g.save();
  const gr = g.createRadialGradient(im.x, im.y, 0, im.x, im.y, r);
  gr.addColorStop(0, 'rgba(6,4,10,' + (0.35 + 0.4 * p).toFixed(3) + ')');
  gr.addColorStop(1, 'rgba(6,4,10,' + (0.12 + 0.18 * p).toFixed(3) + ')');
  g.fillStyle = gr;
  g.beginPath(); g.arc(im.x, im.y, r, 0, TAU); g.fill();
  // anneau de la portée finale, en pointillé fixe : lisible sans animation
  const lw = Math.max(0.06, 2 / zoom);
  g.lineWidth = lw * 1.8; g.strokeStyle = 'rgba(8,6,12,0.55)';
  g.setLineDash([R * 0.3, R * 0.22]);
  g.beginPath(); g.arc(im.x, im.y, R, 0, TAU); g.stroke();
  g.lineWidth = lw; g.strokeStyle = rgba(danger, 0.55 + 0.4 * p);
  g.beginPath(); g.arc(im.x, im.y, R, 0, TAU); g.stroke();
  g.setLineDash([]);
  g.lineWidth = lw * 1.4; g.strokeStyle = rgba(danger, 0.5 + 0.5 * p);
  const c = 0.35 + 0.35 * p;
  g.beginPath(); g.moveTo(im.x - c, im.y); g.lineTo(im.x + c, im.y); g.moveTo(im.x, im.y - c); g.lineTo(im.x, im.y + c); g.stroke();
  g.restore();
}

/** Traînée de feu et corps du météore (la chute du cerveau, allégée). */
function dessinerChute(g: CanvasRenderingContext2D, im: ImpactMeteore, p: number, o: OptionsMeteores): void {
  const pos = positionMeteore(im, p);
  const rm = 0.3 + 0.5 * p;
  const L = 7 + 12 * p;
  const dx = im.x - pos.x, dy = im.y - pos.y, dl = Math.hypot(dx, dy) || 1;
  const ux = dx / dl, uy = dy / dl;
  const tail = { x: pos.x - ux * L, y: pos.y - uy * L };
  g.save();
  g.lineCap = 'round';
  if (o.calme) {
    // Effets réduits : un trait fixe et un point, sans halo ni scintillement
    g.strokeStyle = 'rgba(255,150,60,0.8)'; g.lineWidth = rm * 1.6;
    g.beginPath(); g.moveTo(pos.x, pos.y); g.lineTo(tail.x, tail.y); g.stroke();
    g.fillStyle = '#ffe9b0';
    g.beginPath(); g.arc(pos.x, pos.y, rm * 0.8, 0, TAU); g.fill();
    g.restore();
    return;
  }
  if (!o.lowDetail) {
    const halo = g.createRadialGradient(pos.x, pos.y, rm * 0.4, pos.x, pos.y, rm * 4);
    halo.addColorStop(0, 'rgba(255,170,70,0.55)'); halo.addColorStop(1, 'rgba(255,60,30,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(pos.x, pos.y, rm * 4, 0, TAU); g.fill();
  }
  const tr = g.createLinearGradient(pos.x, pos.y, tail.x, tail.y);
  tr.addColorStop(0, 'rgba(255,200,90,0.9)'); tr.addColorStop(0.35, 'rgba(255,100,40,0.65)'); tr.addColorStop(1, 'rgba(210,40,120,0)');
  g.strokeStyle = tr; g.lineWidth = rm * 2.1;
  g.beginPath(); g.moveTo(pos.x, pos.y); g.lineTo(tail.x, tail.y); g.stroke();
  if (!o.lowDetail) {
    g.lineWidth = rm * 0.9; g.strokeStyle = 'rgba(255,240,200,0.55)';
    g.beginPath(); g.moveTo(pos.x, pos.y); g.lineTo(pos.x - ux * L * 0.55, pos.y - uy * L * 0.55); g.stroke();
  }
  const corps = g.createRadialGradient(pos.x - rm * 0.3, pos.y - rm * 0.3, rm * 0.1, pos.x, pos.y, rm);
  corps.addColorStop(0, '#fff0c8'); corps.addColorStop(0.55, '#ff9a3c'); corps.addColorStop(1, '#6a2410');
  g.fillStyle = corps; g.beginPath(); g.arc(pos.x, pos.y, rm, 0, TAU); g.fill();
  g.restore();
}

/** Flash de l'impact : éclat blanc-orangé qui retombe, onde de choc qui s'élargit jusqu'à la portée du souffle. */
function dessinerFlash(g: CanvasRenderingContext2D, im: ImpactMeteore, a: number, o: OptionsMeteores): void {
  const R = METEORES.rayon;
  const k = 1 - a;
  g.save();
  const r = R * (o.calme ? 0.9 : 0.6 + 0.8 * a);
  const gr = g.createRadialGradient(im.x, im.y, 0, im.x, im.y, r);
  gr.addColorStop(0, 'rgba(255,250,225,' + (0.95 * k).toFixed(3) + ')');
  gr.addColorStop(0.4, 'rgba(255,170,70,' + (0.6 * k).toFixed(3) + ')');
  gr.addColorStop(1, 'rgba(255,70,30,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(im.x, im.y, r, 0, TAU); g.fill();
  if (!o.calme) {
    g.strokeStyle = 'rgba(255,220,160,' + (0.7 * k).toFixed(3) + ')'; g.lineWidth = 0.18 * k + 0.04;
    g.beginPath(); g.arc(im.x, im.y, R * (0.3 + 0.9 * a), 0, TAU); g.stroke();
  }
  g.restore();
}

/** Un fragment céleste : cristal dont la forme et la couleur disent la matière, halo qui pulse, éclat qui scintille. */
function dessinerFragment(g: CanvasRenderingContext2D, f: FragmentCeleste, tic: number, time: number, o: OptionsMeteores): void {
  const alpha = opaciteFragment(f, tic, o.calme);
  if (alpha <= 0) return;
  const x = f.x + 0.5, y = f.y + 0.5;
  const col = couleurFragment(f.kind, o.mode);
  const h = ((f.x * 73856093) ^ (f.y * 19349663)) >>> 0;
  const ph = (h % 628) / 100;
  const pulse = o.calme ? 0.6 : 0.5 + 0.5 * Math.sin(time * 2.4 + ph);
  g.save();
  g.globalAlpha = alpha;
  if (!o.lowDetail) {
    const gr = g.createRadialGradient(x, y, 0.05, x, y, 0.95);
    gr.addColorStop(0, rgba(col, 0.35 + 0.3 * pulse)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 0.95, 0, TAU); g.fill();
  }
  // ombre au sol puis cristal : la FORME dit la matière (goutte d'ichor, étoile de neurogel, losange d'or), la couleur la confirme
  g.fillStyle = 'rgba(8,6,14,0.45)';
  g.beginPath(); g.ellipse(x + 0.05, y + 0.32, 0.3, 0.1, 0, 0, TAU); g.fill();
  g.lineJoin = 'round';
  // Encre : fond clair, le cristal pâle disparaîtrait : contour d'encre plus épais, un peu plus grand
  const encre = styleCourant() === 'encre';
  const forme = formeFragment(f.kind);
  const cy = y - 0.04;
  g.fillStyle = encre ? '#15100c' : '#1a1226';
  traceFragment(g, forme, x, cy, encre ? 0.46 : 0.41);
  g.fill();
  g.strokeStyle = g.fillStyle; g.lineWidth = encre ? 0.09 : 0.05; g.stroke();
  g.fillStyle = col;
  traceFragment(g, forme, x, cy, 0.33);
  g.fill();
  // facette claire : la moitié gauche de la forme
  g.save();
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath(); g.moveTo(x - 0.4, cy - 0.4); g.lineTo(x + 0.03, cy - 0.4); g.lineTo(x - 0.09, cy + 0.4); g.lineTo(x - 0.4, cy + 0.4); g.closePath(); g.fill();
  g.restore();
  if (!o.calme) {
    const tw = 0.5 + 0.5 * Math.sin(time * 5.2 + ph * 2);
    if (tw > 0.2) {
      const sr = 0.1 + 0.2 * tw;
      g.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.65 * tw).toFixed(3) + ')'; g.lineWidth = 0.04; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + 0.12 - sr, y - 0.2); g.lineTo(x + 0.12 + sr, y - 0.2); g.moveTo(x + 0.12, y - 0.2 - sr); g.lineTo(x + 0.12, y - 0.2 + sr); g.stroke();
    }
  }
  g.restore();
}

export type FormeFragment = 'goutte' | 'etoile' | 'losange';

/**
 * Forme d'un fragment selon sa matière : goutte pour l'ichor, étoile pour le neurogel, losange pour l'or.
 * En daltonisme et en contraste élevé les trois matières ont la même couleur : seule la forme les distingue.
 */
export function formeFragment(kind: NodeKind): FormeFragment {
  return kind === NodeKind.FragmentIchor ? 'goutte' : kind === NodeKind.FragmentNeurogel ? 'etoile' : 'losange';
}

/** Sommets du contour d'une forme (centre 0,0, rayon 1, y vers le bas). La goutte est tracée en arc par traceFragment. */
export function contourFragment(forme: FormeFragment): { x: number; y: number }[] {
  if (forme === 'losange') return [{ x: 0, y: -1 }, { x: 0.7, y: 0 }, { x: 0, y: 1 }, { x: -0.7, y: 0 }];
  const pts: { x: number; y: number }[] = [];
  if (forme === 'etoile') {
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 4, r = i % 2 === 0 ? 1 : 0.42;
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return pts;
  }
  // goutte : pointe en haut, ventre rond en bas
  pts.push({ x: 0, y: -1 });
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI * 0.18 + (i / 8) * Math.PI * 1.36;
    pts.push({ x: Math.cos(a) * 0.72, y: 0.28 + Math.sin(a) * 0.72 });
  }
  return pts;
}

/** Trace (beginPath compris) la forme d'un fragment : centre (cx, cy), rayon r. */
export function traceFragment(g: CanvasRenderingContext2D, forme: FormeFragment, cx: number, cy: number, r: number): void {
  g.beginPath();
  if (forme === 'goutte') {
    g.moveTo(cx, cy - r);
    g.arc(cx, cy + 0.28 * r, 0.72 * r, -Math.PI * 0.18, Math.PI * 1.18);
    g.closePath();
    return;
  }
  const pts = contourFragment(forme);
  g.moveTo(cx + pts[0].x * r, cy + pts[0].y * r);
  for (let i = 1; i < pts.length; i++) g.lineTo(cx + pts[i].x * r, cy + pts[i].y * r);
  g.closePath();
}

/** Étoile à quatre branches pour la minicarte et les repères (centre cx,cy, rayon r). */
export function traceEtoile(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.beginPath();
  g.moveTo(cx, cy - r); g.lineTo(cx + r * 0.34, cy - r * 0.34); g.lineTo(cx + r, cy); g.lineTo(cx + r * 0.34, cy + r * 0.34);
  g.lineTo(cx, cy + r); g.lineTo(cx - r * 0.34, cy + r * 0.34); g.lineTo(cx - r, cy); g.lineTo(cx - r * 0.34, cy - r * 0.34);
  g.closePath();
}
