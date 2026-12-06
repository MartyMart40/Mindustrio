/**
 * Volcan à l'écran : fumerolles (geysers de vapeur annoncés 1 s avant leur jet) et bombes de lave de l'éruption (ombre rouge qui
 * grossit au point d'impact, boule de feu qui tombe, éclat, tache de lave qui refroidit). Tout se lit dans la simulation :
 * la phase d'une fumerolle est une fonction du tic (etatFumerolle, sim/volcan.ts), les bombes sont dans state.weather.bombes
 * (tirées au début de l'épisode). La pause arrête tout, rien n'est tiré au hasard.
 *
 * Effets réduits : l'anneau d'alerte et la colonne de vapeur restent (ils portent l'information) mais sans souffle ni
 * ondulation, et la vapeur au repos disparaît ; la boule de feu devient un trait fixe. Qualité Basse : pas de halos.
 * Modes de couleurs : le danger change de teinte (daltonisme : blanc ; contraste élevé : jaune franc), voir couleurDanger.
 */
import { ERUPTION, VOLCAN } from '../content/content';
import type { GameState, ImpactMeteore } from '../sim/types';
import { CHUNK, TPS } from '../sim/types';
import { etatFumerolle } from '../sim/volcan';
import { fumerollesDuMorceau } from '../sim/world';
import { couleurDanger } from './meteores';

const TAU = Math.PI * 2;

export interface OptionsVolcan { calme: boolean; lowDetail: boolean; mode: string; neon: boolean }

/** Avancement (0 à 1) de l'ombre d'une bombe au tic donné : 0 quand elle apparaît, 1 à l'impact ; null hors de sa fenêtre. */
export function progresOmbreBombe(im: ImpactMeteore, tic: number): number | null {
  const d = im.at - tic;
  if (d > ERUPTION.ombre || d < 0) return null;
  return 1 - d / ERUPTION.ombre;
}
/** Avancement (0 à 1) de la chute de la boule de lave ; null hors de sa fenêtre. */
export function progresChuteBombe(im: ImpactMeteore, tic: number): number | null {
  const d = im.at - tic;
  if (d > ERUPTION.chute || d < 0) return null;
  return 1 - d / ERUPTION.chute;
}
/** Durée de l'éclat de l'impact et de la tache de lave qui refroidit (tics). */
export const DUREE_ECLAT = Math.round(0.6 * TPS);
export const DUREE_TACHE = 6 * TPS;
/** Âge (0 à 1) de l'éclat ; null hors de sa fenêtre. */
export function ageEclat(im: ImpactMeteore, tic: number): number | null {
  const a = tic - im.at;
  return a < 0 || a >= DUREE_ECLAT ? null : a / DUREE_ECLAT;
}
/** Âge (0 à 1) de la tache de lave au sol ; null hors de sa fenêtre. */
export function ageTache(im: ImpactMeteore, tic: number): number | null {
  const a = tic - im.at;
  return a < 0 || a >= DUREE_TACHE ? null : a / DUREE_TACHE;
}
/** Position de la boule de lave dans le ciel à l'avancement p : elle vient du haut, penchée, et rejoint le sol. */
export function positionBombe(im: ImpactMeteore, p: number): { x: number; y: number } {
  const reste = Math.pow(1 - p, 1.3) * 16;
  return { x: im.x + Math.cos(im.ang) * reste, y: im.y + Math.sin(im.ang) * reste };
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
}

/** Dessine les fumerolles et les bombes de lave visibles, dans le repère monde (une unité = une tuile), par-dessus les unités. */
export function dessinerVolcan(g: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, o: OptionsVolcan): void {
  const tic = state.tick;
  const danger = couleurDanger(o.mode);
  const cx0 = Math.floor((x0 - 3) / CHUNK), cy0 = Math.floor((y0 - 5) / CHUNK), cx1 = Math.floor((x1 + 3) / CHUNK), cy1 = Math.floor((y1 + 3) / CHUNK);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    for (const f of fumerollesDuMorceau(state.seed, state.planet, cx, cy)) {
      if (f.x < x0 - 3 || f.x > x1 + 3 || f.y < y0 - 5 || f.y > y1 + 3) continue;
      const e = etatFumerolle(f, tic);
      dessinerFumerolle(g, f.x + 0.5, f.y + 0.5, e.phase, e.p, time, zoom, danger, o);
    }
  }
  const w = state.weather;
  const bombes = w !== undefined && w.kind === 'eruption' ? w.bombes : undefined;
  if (bombes === undefined) return;
  for (const im of bombes) {
    const ombre = progresOmbreBombe(im, tic), chute = progresChuteBombe(im, tic), eclat = ageEclat(im, tic), tache = ageTache(im, tic);
    if (ombre === null && chute === null && tache === null) continue;
    const marge = chute !== null ? 20 : 4;
    if (im.x < x0 - marge || im.x > x1 + marge || im.y < y0 - marge || im.y > y1 + marge) continue;
    if (tache !== null) dessinerTache(g, im, tache, o);
    if (ombre !== null) dessinerOmbreBombe(g, im, ombre, danger, zoom);
    if (chute !== null) dessinerChuteBombe(g, im, chute, o);
    if (eclat !== null) dessinerEclat(g, im, eclat, o);
  }
}

/** Une fumerolle : au repos un filet de vapeur ; à l'alerte un anneau de danger qui pulse ; au jet une colonne de vapeur et un souffle. */
function dessinerFumerolle(g: CanvasRenderingContext2D, x: number, y: number, phase: string, p: number, time: number, zoom: number, danger: string, o: OptionsVolcan): void {
  const R = VOLCAN.fumerolle.rayon;
  const lw = Math.max(0.05, 1.8 / zoom);
  g.save();
  if (phase === 'repos') {
    if (!o.calme) {
      // un filet de vapeur qui monte, à peine visible
      g.fillStyle = '#d8d4d8';
      for (let i = 0; i < 3; i++) {
        const u = (time * 0.22 + i / 3) % 1;
        g.globalAlpha = 0.16 * Math.sin(u * Math.PI);
        g.beginPath(); g.arc(x + Math.sin(u * 5 + i) * 0.1, y - 0.15 - u * 1.1, 0.1 + 0.2 * u, 0, TAU); g.fill();
      }
    }
    g.restore();
    return;
  }
  if (phase === 'alerte') {
    // le sol rougeoie, l'anneau de danger se resserre et pulse : 1 s pour s'écarter
    const pulse = o.calme ? 1 : 0.65 + 0.35 * Math.sin(time * 16);
    if (!o.lowDetail) {
      const gr = g.createRadialGradient(x, y, 0.1, x, y, R);
      gr.addColorStop(0, rgba(danger, (0.25 + 0.3 * p) * pulse)); gr.addColorStop(1, rgba(danger, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    }
    g.lineWidth = lw * 1.8; g.strokeStyle = 'rgba(8,6,12,0.55)'; g.setLineDash([R * 0.28, R * 0.2]);
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
    g.lineWidth = lw; g.strokeStyle = rgba(danger, (0.55 + 0.4 * p) * pulse);
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
    g.setLineDash([]);
    if (!o.calme) {
      g.fillStyle = '#e8e4e8'; g.globalAlpha = 0.4 * p;
      for (let i = 0; i < 3; i++) { const u = (time * 1.6 + i / 3) % 1; g.beginPath(); g.arc(x + Math.sin(u * 9 + i * 2) * 0.1, y - u * 0.8, 0.07 + 0.1 * u, 0, TAU); g.fill(); }
    }
    g.restore();
    return;
  }
  // jet : colonne de vapeur qui monte et s'évase, souffle qui s'élargit jusqu'au rayon des dégâts
  const H = 2.9;
  const n = o.lowDetail ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const t = Math.max(0, Math.min(1, p * 1.5 - (i / n) * 0.55));
    if (t <= 0) continue;
    const e = 1 - (1 - t) * (1 - t);
    const wob = o.calme ? 0 : Math.sin(time * 7 + i * 1.7) * 0.06 * t;
    g.globalAlpha = (1 - t) * 0.78;
    g.fillStyle = i % 2 === 0 ? '#f2f0f4' : '#c9c4cc';
    g.beginPath(); g.arc(x + wob, y - 0.1 - e * H, 0.2 + 0.45 * e, 0, TAU); g.fill();
  }
  if (!o.lowDetail) {
    g.globalAlpha = (1 - p) * 0.4; g.lineWidth = lw * 2; g.strokeStyle = '#f4f0f4';
    g.beginPath(); g.arc(x, y, R * (0.25 + 0.75 * p), 0, TAU); g.stroke();
  }
  g.restore();
}

/** Ombre d'une bombe : disque sombre qui grossit, anneau de danger à la portée du souffle, croix au centre. */
function dessinerOmbreBombe(g: CanvasRenderingContext2D, im: ImpactMeteore, p: number, danger: string, zoom: number): void {
  const R = ERUPTION.rayon;
  const r = R * (0.25 + 0.75 * p);
  g.save();
  const gr = g.createRadialGradient(im.x, im.y, 0, im.x, im.y, r);
  gr.addColorStop(0, 'rgba(60,6,4,' + (0.4 + 0.4 * p).toFixed(3) + ')');
  gr.addColorStop(1, 'rgba(60,6,4,' + (0.12 + 0.2 * p).toFixed(3) + ')');
  g.fillStyle = gr;
  g.beginPath(); g.arc(im.x, im.y, r, 0, TAU); g.fill();
  const lw = Math.max(0.06, 2 / zoom);
  g.lineWidth = lw * 1.8; g.strokeStyle = 'rgba(8,6,12,0.55)'; g.setLineDash([R * 0.3, R * 0.22]);
  g.beginPath(); g.arc(im.x, im.y, R, 0, TAU); g.stroke();
  g.lineWidth = lw; g.strokeStyle = rgba(danger, 0.55 + 0.4 * p);
  g.beginPath(); g.arc(im.x, im.y, R, 0, TAU); g.stroke();
  g.setLineDash([]);
  g.lineWidth = lw * 1.4; g.strokeStyle = rgba(danger, 0.5 + 0.5 * p);
  const c = 0.3 + 0.3 * p;
  g.beginPath(); g.moveTo(im.x - c, im.y); g.lineTo(im.x + c, im.y); g.moveTo(im.x, im.y - c); g.lineTo(im.x, im.y + c); g.stroke();
  g.restore();
}

/** Boule de lave en chute : traînée de feu et corps incandescent. */
function dessinerChuteBombe(g: CanvasRenderingContext2D, im: ImpactMeteore, p: number, o: OptionsVolcan): void {
  const pos = positionBombe(im, p);
  const rm = 0.22 + 0.34 * p;
  const L = 3 + 5 * p;
  const dx = im.x - pos.x, dy = im.y - pos.y, dl = Math.hypot(dx, dy) || 1;
  const ux = dx / dl, uy = dy / dl;
  const tail = { x: pos.x - ux * L, y: pos.y - uy * L };
  g.save();
  g.lineCap = 'round';
  if (o.calme) {
    g.strokeStyle = 'rgba(255,120,40,0.85)'; g.lineWidth = rm * 1.6;
    g.beginPath(); g.moveTo(pos.x, pos.y); g.lineTo(tail.x, tail.y); g.stroke();
    g.fillStyle = '#ffd890';
    g.beginPath(); g.arc(pos.x, pos.y, rm * 0.8, 0, TAU); g.fill();
    g.restore();
    return;
  }
  if (!o.lowDetail) {
    const halo = g.createRadialGradient(pos.x, pos.y, rm * 0.4, pos.x, pos.y, rm * 4);
    halo.addColorStop(0, 'rgba(255,120,40,0.55)'); halo.addColorStop(1, 'rgba(255,40,20,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(pos.x, pos.y, rm * 4, 0, TAU); g.fill();
  }
  const tr = g.createLinearGradient(pos.x, pos.y, tail.x, tail.y);
  tr.addColorStop(0, 'rgba(255,190,70,0.95)'); tr.addColorStop(0.4, 'rgba(255,80,30,0.7)'); tr.addColorStop(1, 'rgba(90,20,20,0)');
  g.strokeStyle = tr; g.lineWidth = rm * 2;
  g.beginPath(); g.moveTo(pos.x, pos.y); g.lineTo(tail.x, tail.y); g.stroke();
  const corps = g.createRadialGradient(pos.x - rm * 0.3, pos.y - rm * 0.3, rm * 0.1, pos.x, pos.y, rm);
  corps.addColorStop(0, '#fff0b0'); corps.addColorStop(0.5, '#ff7a28'); corps.addColorStop(1, '#3a0e08');
  g.fillStyle = corps; g.beginPath(); g.arc(pos.x, pos.y, rm, 0, TAU); g.fill();
  g.restore();
}

/** Éclat de l'impact : flash orange qui retombe, onde de choc jusqu'à la portée du souffle. */
function dessinerEclat(g: CanvasRenderingContext2D, im: ImpactMeteore, a: number, o: OptionsVolcan): void {
  const R = ERUPTION.rayon, k = 1 - a;
  g.save();
  const r = R * (o.calme ? 0.9 : 0.55 + 0.8 * a);
  const gr = g.createRadialGradient(im.x, im.y, 0, im.x, im.y, r);
  gr.addColorStop(0, 'rgba(255,240,200,' + (0.9 * k).toFixed(3) + ')');
  gr.addColorStop(0.4, 'rgba(255,120,40,' + (0.6 * k).toFixed(3) + ')');
  gr.addColorStop(1, 'rgba(200,30,20,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(im.x, im.y, r, 0, TAU); g.fill();
  if (!o.calme) {
    g.strokeStyle = 'rgba(255,190,120,' + (0.7 * k).toFixed(3) + ')'; g.lineWidth = 0.16 * k + 0.04;
    g.beginPath(); g.arc(im.x, im.y, R * (0.3 + 0.9 * a), 0, TAU); g.stroke();
  }
  g.restore();
}

/** Tache de lave qui refroidit au sol : croûte sombre qui gagne du terrain, cœur qui s'éteint. */
function dessinerTache(g: CanvasRenderingContext2D, im: ImpactMeteore, a: number, o: OptionsVolcan): void {
  const r = ERUPTION.rayon * 0.42;
  g.save();
  g.fillStyle = 'rgba(30,10,8,' + (0.5 * Math.min(1, 0.4 + a)).toFixed(3) + ')';
  g.beginPath(); g.ellipse(im.x, im.y, r * 1.15, r * 0.85, 0.4, 0, TAU); g.fill();
  const chaud = Math.max(0, 1 - a * 1.2);
  if (chaud > 0) {
    g.fillStyle = 'rgba(255,' + Math.round(70 + 90 * chaud) + ',24,' + (0.75 * chaud).toFixed(3) + ')';
    g.beginPath(); g.ellipse(im.x, im.y, r * (0.4 + 0.5 * chaud), r * (0.3 + 0.4 * chaud) , 0.4, 0, TAU); g.fill();
  }
  if (o.neon) { g.strokeStyle = 'rgba(255,80,200,' + (0.5 * chaud).toFixed(3) + ')'; g.lineWidth = 0.05; g.beginPath(); g.ellipse(im.x, im.y, r, r * 0.75, 0.4, 0, TAU); g.stroke(); }
  g.restore();
}
