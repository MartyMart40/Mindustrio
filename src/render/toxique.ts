/**
 * Marais toxique à l'écran : brouillard bas (les mêmes nappes que celles qui raccourcissent les tirs humains, voir brumeAt),
 * bulles de gaz qui gonflent puis éclatent en nuages toxiques. Tout se lit dans la simulation : la phase d'une bulle est une
 * fonction du tic (etatBulle, sim/toxique.ts), le brouillard est un champ fixe de la graine. La pause arrête tout, aucun hasard.
 *
 * Effets réduits : rien ne bouge (ni respiration du brouillard, ni bulles qui montent, ni tourbillon du nuage), mais les nappes,
 * l'anneau d'alerte et le nuage restent : ils portent l'information. Qualité Basse : moins de nappes et de volutes, pas de halo.
 * Modes de couleurs : le danger change de teinte (daltonisme : blanc ; contraste élevé : jaune franc). Néon : le nuage luit
 * (addition de lumière). Encre : brume lavée de gris crème, volutes cernées d'un trait de plume.
 */
import { TOXIQUE } from '../content/content';
import type { GameState } from '../sim/types';
import { CHUNK } from '../sim/types';
import { dureeNuage, etatBulle } from '../sim/toxique';
import { brumeAt, bullesDuMorceau } from '../sim/world';
import { couleurDanger } from './meteores';

const TAU = Math.PI * 2;

export interface OptionsToxique { calme: boolean; lowDetail: boolean; mode: string; style: 'classique' | 'neon' | 'encre' }

/** Teinte (r, g, b) du brouillard, du nuage et de l'anneau d'alerte selon le style. */
export function teintesToxique(style: string, mode: string): { brume: string; gaz: string; alerte: string } {
  const danger = mode === 'daltonisme' || mode === 'contraste' ? couleurDanger(mode) : null;
  if (style === 'neon') return { brume: '110,255,150', gaz: '150,255,60', alerte: danger !== null ? hexRgb(danger) : '190,255,80' };
  if (style === 'encre') return { brume: '206,198,172', gaz: '150,160,96', alerte: danger !== null ? hexRgb(danger) : '110,120,50' };
  return { brume: '200,216,150', gaz: '150,190,60', alerte: danger !== null ? hexRgb(danger) : '196,230,70' };
}
function hexRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
}

/** Opacité du nuage au fil de sa vie (p de 0 à 1) : il se forme vite, tient, puis se dissipe. */
export function opaciteNuage(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  if (p < 0.12) return p / 0.12;
  if (p > 0.65) return (1 - p) / 0.35;
  return 1;
}
/** Rayon relatif du nuage (0 à 1 du rayon des dégâts) : il s'étale vite puis reste. */
export function rayonNuage(p: number): number {
  const u = Math.max(0, Math.min(1, p / 0.25));
  return 1 - (1 - u) * (1 - u);
}

// ------------------------------------------------------------ lutins de brume (un par teinte)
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
  gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(0.45, 'rgba(' + rgb + ',0.55)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  lutins.set(rgb, c);
  return c;
}
/** Une tache douce de rayon r centrée en (x, y), d'opacité a. */
function tache(g: CanvasRenderingContext2D, rgb: string, x: number, y: number, r: number, a: number): boolean {
  if (a <= 0.004) return false;
  const l = lutin(rgb);
  g.globalAlpha = Math.min(1, a);
  if (l !== null) { g.drawImage(l, x - r, y - r, r * 2, r * 2); return true; }
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  return true;
}

/** Opacité maximale du brouillard au plus épais. */
export const ALPHA_BRUME = 0.36;
/** Nombre maximal de nappes de brouillard dessinées par image. */
const NAPPES_MAX = 260;

/** Dessine le brouillard et les bulles de gaz visibles, dans le repère monde (une unité = une tuile), par-dessus les unités. */
export function dessinerToxique(g: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, zoom: number, o: OptionsToxique): void {
  const teintes = teintesToxique(o.style, o.mode);
  g.save();
  dessinerBrume(g, state, x0, y0, x1, y1, time, o, teintes.brume);
  const tic = state.tick, nuage = dureeNuage(state);
  const cx0 = Math.floor((x0 - 4) / CHUNK), cy0 = Math.floor((y0 - 4) / CHUNK), cx1 = Math.floor((x1 + 4) / CHUNK), cy1 = Math.floor((y1 + 4) / CHUNK);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    for (const b of bullesDuMorceau(state.seed, state.planet, cx, cy)) {
      if (b.x < x0 - 4 || b.x > x1 + 4 || b.y < y0 - 4 || b.y > y1 + 4) continue;
      const e = etatBulle(b, tic, nuage);
      const x = b.x + 0.5, y = b.y + 0.5;
      if (e.phase === 'repos') dessinerRepos(g, x, y, b.decalage, time, o);
      else if (e.phase === 'gonfle') dessinerGonfle(g, x, y, e.p, time, zoom, o, teintes);
      else dessinerNuage(g, x, y, e.p, b.decalage, time, zoom, o, teintes);
    }
  }
  g.restore();
}

// ------------------------------------------------------------ brume pré-rendue (tuiles hors écran)
/** côté d'une tuile de brume en cases du monde (multiple de tous les pas possibles) et pixels par case */
const TUILE = 24;
const PPU = 6;
/** pas de grille permis : les diviseurs de TUILE, pour que chaque tuile contienne un nombre entier de nappes */
const PAS_PERMIS = [2, 3, 4, 6, 8, 12];
const TUILES_MAX = 80;
/** `canvas` est null pour une tuile sans aucune nappe : elle ne coûte plus de copie à l'image */
interface TuileBrume { canvas: HTMLCanvasElement | null; used: number }
const tuiles = new Map<number, TuileBrume>();
let sigTuiles = '';
let imageTuiles = 0;

/** Dessine dans `g` (repère monde) les nappes dont le centre de grille tombe dans [x0, x1] x [y0, y1] ; opacité sans respiration. Renvoie le nombre de nappes posées. */
function nappesDeLaZone(g: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number, pas: number, r: number, amp: number, rgb: string, resp: ((gx: number, gy: number) => number) | null): number {
  let n = 0;
  const gx0 = Math.floor((x0 - r) / pas), gx1 = Math.ceil((x1 + r) / pas), gy0 = Math.floor((y0 - r) / pas), gy1 = Math.ceil((y1 + r) / pas);
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const x = gx * pas + pas / 2, y = gy * pas + pas / 2;
    const d = brumeAt(state.seed, state.planet, Math.floor(x), Math.floor(y));
    if (d <= 0.02) continue;
    if (tache(g, rgb, x, y, r, d * amp * (resp === null ? 1 : resp(gx, gy)))) n++;
  }
  return n;
}

/** Tuile (tx, ty) de brume au pas `pas`, pré-rendue une fois (les nappes qui la touchent, opacité pleine). */
function tuileBrume(state: GameState, tx: number, ty: number, pas: number, r: number, amp: number, rgb: string): HTMLCanvasElement | null {
  const k = ((tx + 4096) * 8192 + (ty + 4096)) * 16 + PAS_PERMIS.indexOf(pas);
  const t = tuiles.get(k);
  if (t !== undefined) { t.used = imageTuiles; return t.canvas; }
  const canvas = document.createElement('canvas');
  canvas.width = TUILE * PPU; canvas.height = TUILE * PPU;
  const g = canvas.getContext('2d');
  if (g === null) return null;
  const ox = tx * TUILE, oy = ty * TUILE;
  g.setTransform(PPU, 0, 0, PPU, -ox * PPU, -oy * PPU);
  const n = nappesDeLaZone(g, state, ox, oy, ox + TUILE, oy + TUILE, pas, r, amp, rgb, null);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  // une tuile vide (aucune nappe) n'est jamais recopiée : on n'en garde que la trace
  const gardee = n > 0 ? canvas : null;
  tuiles.set(k, { canvas: gardee, used: imageTuiles });
  if (tuiles.size > TUILES_MAX) {
    for (const [kk, e] of tuiles) if (imageTuiles - e.used > 30) tuiles.delete(kk);
    if (tuiles.size > TUILES_MAX) { let n = 0; for (const kk of tuiles.keys()) { tuiles.delete(kk); if (++n > TUILES_MAX / 2) break; } }
  }
  return gardee;
}

/** Vide les tuiles de brume (nouvelle planète, changement de teinte ou de style). */
export function viderBrume(): void { tuiles.clear(); sigTuiles = ''; }

/**
 * Nappes de brouillard : des taches douces posées sur une grille, d'opacité proportionnelle à l'épaisseur du champ de la simulation.
 * Elles sont pré-rendues par tuiles de 24 cases (un canvas hors écran par tuile, pas de grille et teinte donnés) : à chaque image,
 * quelques copies de tuile au lieu d'environ 260 taches. La respiration (10 % d'opacité) s'applique à tout le champ d'un coup.
 */
function dessinerBrume(g: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, o: OptionsToxique, rgb: string): void {
  const aire = Math.max(1, (x1 - x0) * (y1 - y0));
  let pas = Math.max(o.lowDetail ? 3 : 2, Math.ceil(Math.sqrt(aire / NAPPES_MAX)));
  if (pas > 12) pas = 12;
  const r0 = pas * 1.25;
  const amp = ALPHA_BRUME * (o.lowDetail ? 0.8 : 1) * (o.style === 'encre' ? 0.8 : 1);
  if (typeof document === 'undefined') {
    const resp = (gx: number, gy: number): number => (o.calme ? 1 : 0.9 + 0.1 * Math.sin(time * 0.5 + gx * 1.7 + gy * 2.3));
    nappesDeLaZone(g, state, x0, y0, x1, y1, pas, r0, amp, rgb, resp);
    g.globalAlpha = 1;
    return;
  }
  // pas de grille : le plus petit diviseur de la tuile qui garde au plus NAPPES_MAX nappes à l'écran
  for (let i = 0; i < PAS_PERMIS.length; i++) if (PAS_PERMIS[i] >= pas || i === PAS_PERMIS.length - 1) { pas = PAS_PERMIS[i]; break; }
  const r = pas * 1.25;
  const sig = state.seed + '|' + state.planet + '|' + rgb + '|' + amp.toFixed(3);
  if (sig !== sigTuiles) { tuiles.clear(); sigTuiles = sig; }
  imageTuiles++;
  const resp = o.calme ? 1 : 0.95 + 0.05 * Math.sin(time * 0.5);
  g.globalAlpha = resp;
  g.imageSmoothingEnabled = true;
  const tx0 = Math.floor((x0 - r) / TUILE), tx1 = Math.floor((x1 + r) / TUILE), ty0 = Math.floor((y0 - r) / TUILE), ty1 = Math.floor((y1 + r) / TUILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const c = tuileBrume(state, tx, ty, pas, r, amp, rgb);
    if (c !== null) g.drawImage(c, tx * TUILE, ty * TUILE, TUILE, TUILE);
  }
  g.globalAlpha = 1;
}

/** Une bulle au repos : une petite bulle sur la boue, et des bulles minuscules qui montent (pas en Effets réduits). */
function dessinerRepos(g: CanvasRenderingContext2D, x: number, y: number, graine: number, time: number, o: OptionsToxique): void {
  g.globalAlpha = 0.55;
  g.strokeStyle = o.style === 'encre' ? 'rgba(50,46,24,0.7)' : 'rgba(210,230,130,0.6)';
  g.lineWidth = 0.05;
  g.beginPath(); g.arc(x, y, 0.2, 0, TAU); g.stroke();
  if (o.calme) { g.globalAlpha = 1; return; }
  g.fillStyle = o.style === 'encre' ? 'rgba(70,64,34,0.6)' : 'rgba(220,236,150,0.7)';
  for (let i = 0; i < 2; i++) {
    const u = (time * 0.3 + i * 0.5 + (graine % 7) * 0.13) % 1;
    g.globalAlpha = 0.5 * Math.sin(u * Math.PI);
    g.beginPath(); g.arc(x + Math.sin(u * 6 + i * 3 + graine) * 0.12, y - 0.1 - u * 0.7, 0.04 + 0.03 * u, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}

/** La bulle gonfle : elle grossit et se tend pendant 1,5 s, l'anneau du nuage à venir apparaît et pulse. */
function dessinerGonfle(g: CanvasRenderingContext2D, x: number, y: number, p: number, time: number, zoom: number, o: OptionsToxique, t: { gaz: string; alerte: string }): void {
  const R = TOXIQUE.gaz.rayon;
  const lw = Math.max(0.05, 1.6 / zoom);
  const pulse = o.calme ? 1 : 0.7 + 0.3 * Math.sin(time * 14);
  if (!o.lowDetail) tache(g, t.alerte, x, y, R, (0.12 + 0.2 * p) * pulse);
  g.globalAlpha = 1;
  g.lineWidth = lw * 1.8; g.strokeStyle = 'rgba(8,10,6,0.5)'; g.setLineDash([R * 0.28, R * 0.2]);
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  g.lineWidth = lw; g.strokeStyle = 'rgba(' + t.alerte + ',' + ((0.5 + 0.4 * p) * pulse).toFixed(3) + ')';
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  g.setLineDash([]);
  // la bulle elle-même : un dôme luisant qui tremble de plus en plus
  const tremble = o.calme ? 0 : Math.sin(time * 40) * 0.025 * p;
  const rb = 0.2 + 0.4 * p + tremble;
  g.fillStyle = 'rgba(' + t.gaz + ',0.5)'; g.beginPath(); g.ellipse(x, y - 0.05, rb, rb * 0.85, 0, 0, TAU); g.fill();
  g.lineWidth = lw; g.strokeStyle = o.style === 'encre' ? 'rgba(50,46,24,0.85)' : 'rgba(236,250,170,0.85)';
  g.beginPath(); g.ellipse(x, y - 0.05, rb, rb * 0.85, 0, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,230,0.7)'; g.beginPath(); g.ellipse(x - rb * 0.35, y - 0.05 - rb * 0.35, rb * 0.2, rb * 0.12, -0.6, 0, TAU); g.fill();
  g.globalAlpha = 1;
}

/** Le nuage : des volutes qui s'étalent jusqu'au rayon des dégâts, tournent lentement et se dissipent ; un anneau fin le délimite. */
function dessinerNuage(g: CanvasRenderingContext2D, x: number, y: number, p: number, graine: number, time: number, zoom: number, o: OptionsToxique, t: { gaz: string; alerte: string }): void {
  const R = TOXIQUE.gaz.rayon;
  const a = opaciteNuage(p), re = rayonNuage(p);
  if (a <= 0) return;
  const n = o.lowDetail ? 4 : 8;
  if (o.style === 'neon') g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + (graine % 11) + (o.calme ? 0 : time * (0.25 + (i % 3) * 0.08));
    const d = R * re * (0.25 + 0.4 * ((i * 0.618) % 1));
    const r = R * re * (0.5 + 0.18 * ((i * 0.37) % 1));
    tache(g, t.gaz, x + Math.cos(ang) * d, y + Math.sin(ang) * d, r, 0.42 * a * (o.style === 'neon' ? 0.7 : 1));
  }
  tache(g, t.gaz, x, y, R * re, 0.34 * a);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  if (o.style === 'encre') {
    g.strokeStyle = 'rgba(50,46,24,' + (0.5 * a).toFixed(3) + ')'; g.lineWidth = Math.max(0.04, 1.2 / zoom);
    for (let i = 0; i < n; i += 2) {
      const ang = (i / n) * TAU + (graine % 11);
      g.beginPath(); g.arc(x + Math.cos(ang) * R * re * 0.4, y + Math.sin(ang) * R * re * 0.4, R * re * 0.45, 0, TAU); g.stroke();
    }
  }
  // anneau du rayon des dégâts, discret tant que le nuage dure
  g.lineWidth = Math.max(0.04, 1.3 / zoom);
  g.strokeStyle = 'rgba(' + t.alerte + ',' + (0.35 * a).toFixed(3) + ')';
  g.setLineDash([R * 0.2, R * 0.16]);
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}
