/**
 * Formes cosmétiques du cerveau (hors Classique) : Corail, Oursin, Méduse, Nébuleuse.
 * Chacune garde le corps, les lobes, le noyau, les veines, les fissures et la lueur des blessures du
 * dessin d'origine (donc les stades et les blessures restent lisibles) : elle remplace seulement la
 * parure du contour (excroissances et tentacules courts) et ajoute sa propre touche.
 *
 * Les stades se lisent par la taille et le nombre des éléments (quantité continue `forme.excroissances`,
 * 0 au stade 1 jusqu'à 12 au stade 4). Les tracés sont construits une fois par taille dans un repère
 * réduit (rayon du corps = 1,66) puis posés par changement de repère : une seule passe de trait par
 * image, sans calcul de géométrie. Seuls les filaments de la Méduse sont recalculés (peu de points).
 */
import type { ParureEntree } from './cerveauDessin';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUT = '#170a18';
/** rayon du corps du cerveau dans le repère réduit */
const R0 = 1.66;

const groupes = new Map<string, Path2D[]>();
const degrades = new Map<string, CanvasGradient>();

/** Vide les tracés et dégradés gardés (changement de cosmétique, de teinte ou de mode). */
export function viderFormesCerveau(): void { groupes.clear(); degrades.clear(); }

function borne(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }

function cache(cle: string, fabrique: () => Path2D[]): Path2D[] {
  let v = groupes.get(cle);
  if (!v) { if (groupes.size > 80) groupes.clear(); v = fabrique(); groupes.set(cle, v); }
  return v;
}

function degrade(g: Ctx, cle: string, fabrique: (g: Ctx) => CanvasGradient): CanvasGradient {
  let v = degrades.get(cle);
  if (!v) { v = fabrique(g); degrades.set(cle, v); }
  return v;
}

/** Pose le repère réduit : origine au centre du cerveau, une unité = 1/1,66 du rayon du corps. */
function entrer(g: Ctx, e: ParureEntree, rot = 0): number {
  const s = e.k * e.pulse;
  g.save();
  g.translate(e.x, e.y);
  g.scale(s, s);
  if (rot) g.rotate(rot);
  g.lineCap = 'round'; g.lineJoin = 'round';
  return s;
}

/** Avancement du stade de 0 (stade 1) à 1 (stade 4), lu dans la forme. */
function avancement(e: ParureEntree): number { return borne(e.forme.excroissances / 12, 0, 1); }

/** Vrai si le cerveau est blessé : les accents lumineux se calment pour laisser lire les fissures. */
function blesse(e: ParureEntree): number { return borne(e.forme.lueurRouge / 0.55, 0, 1); }

// ------------------------------------------------------------------ Corail

function tracesCorail(n: number): Path2D[] {
  const tige = new Path2D(), pointes = new Path2D();
  const t = borne((n - 5) / 12, 0, 1);
  const fourche = (x: number, y: number, a: number, len: number, prof: number): void => {
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    const bend = 0.18 * len;
    tige.moveTo(x, y);
    tige.quadraticCurveTo((x + ex) / 2 - Math.sin(a) * bend, (y + ey) / 2 + Math.cos(a) * bend, ex, ey);
    if (prof > 0) {
      fourche(ex, ey, a + 0.62, len * 0.5, prof - 1);
      fourche(ex, ey, a - 0.62, len * 0.5, prof - 1);
    } else { pointes.moveTo(ex + 0.1, ey); pointes.arc(ex, ey, 0.1, 0, TAU); }
  };
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + 0.25 + (((i * 37) % 11) / 11 - 0.5) * 0.14;
    const len = 0.5 + 0.38 * t + (i % 3) * 0.1;
    const x0 = Math.cos(a) * (R0 - 0.16), y0 = Math.sin(a) * (R0 - 0.16);
    // tige principale, puis deux fourches au milieu ; une fourche de plus par bout à partir de 10 branches
    const mx = Math.cos(a) * (R0 - 0.16 + len * 0.55), my = Math.sin(a) * (R0 - 0.16 + len * 0.55);
    const bend = (i % 2 ? 1 : -1) * 0.12;
    tige.moveTo(x0, y0);
    tige.quadraticCurveTo(mx - Math.sin(a) * bend, my + Math.cos(a) * bend, mx, my);
    fourche(mx, my, a + 0.55, len * 0.62, n >= 10 ? 1 : 0);
    fourche(mx, my, a - 0.55, len * 0.62, n >= 10 ? 1 : 0);
    const ex = Math.cos(a) * (R0 - 0.16 + len), ey = Math.sin(a) * (R0 - 0.16 + len);
    tige.moveTo(mx, my); tige.lineTo(ex, ey);
    pointes.moveTo(ex + 0.12, ey); pointes.arc(ex, ey, 0.12, 0, TAU);
  }
  return [tige, pointes];
}

function corailArriere(g: Ctx, e: ParureEntree): void {
  const n = 5 + Math.round(e.forme.excroissances);
  const [tige, pointes] = cache('corail|' + n, () => tracesCorail(n));
  const bl = blesse(e);
  entrer(g, e, e.anime ? Math.sin(e.time * 0.6) * 0.012 : 0);
  g.strokeStyle = OUT; g.lineWidth = 0.34; g.stroke(tige);
  g.strokeStyle = bl > 0.5 ? '#9a3a58' : tc('#d9487e'); g.lineWidth = 0.2; g.stroke(tige);
  g.strokeStyle = tc('rgba(255,200,230,0.45)'); g.lineWidth = 0.05; g.stroke(tige);
  g.fillStyle = bl > 0.5 ? '#c46a82' : e.mode === 'contraste' ? tc('#fff0fa') : tc('#ffb3d6');
  g.strokeStyle = OUT; g.lineWidth = 0.05;
  g.fill(pointes); g.stroke(pointes);
  g.restore();
}

// ------------------------------------------------------------------ Oursin

function tracesOursin(n: number): Path2D[] {
  const longs = new Path2D(), brillance = new Path2D();
  const t = borne((n - 14) / 24, 0, 1);
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + 0.1;
    const ca = Math.cos(a), sa = Math.sin(a);
    const len = 0.6 + 0.4 * t + ((i * 5) % 4) * 0.17;
    const r0 = R0 - 0.2, r1 = R0 - 0.2 + len;
    const hw = 0.13 + 0.03 * ((i + 1) % 2);
    longs.moveTo(ca * r0 - sa * hw, sa * r0 + ca * hw);
    longs.lineTo(ca * r1, sa * r1);
    longs.lineTo(ca * r0 + sa * hw, sa * r0 - ca * hw);
    longs.closePath();
    brillance.moveTo(ca * (r0 + 0.1) - sa * hw * 0.2, sa * (r0 + 0.1) + ca * hw * 0.2);
    brillance.lineTo(ca * (r1 - 0.04), sa * (r1 - 0.04));
  }
  return [longs, brillance];
}

function oursinArriere(g: Ctx, e: ParureEntree): void {
  const n = 14 + 2 * Math.round(e.forme.excroissances);
  const [longs, brillance] = cache('oursin|' + n, () => tracesOursin(n));
  const bl = blesse(e);
  entrer(g, e, e.anime ? Math.sin(e.time * 0.7) * 0.02 : 0);
  g.fillStyle = bl > 0.5 ? '#5a2236' : tc('#9a6ae0');
  g.strokeStyle = OUT; g.lineWidth = 0.09;
  g.fill(longs); g.stroke(longs);
  g.strokeStyle = e.mode === 'contraste' ? '#ffffff' : tc('rgba(245,225,255,0.85)'); g.lineWidth = 0.04;
  g.stroke(brillance);
  g.restore();
}

// ------------------------------------------------------------------ Méduse

const RY = 0.45;

function cloche(e: ParureEntree): Path2D[] {
  const t = avancement(e);
  const W = 2.0 + 0.1 * t, H = 2.55 + 0.1 * t;
  const m = 6 + Math.round(e.forme.excroissances * 0.5);
  const cle = 'meduse|' + m + '|' + Math.round(t * 20);
  return cache(cle, () => {
    const p = new Path2D();
    p.ellipse(0, RY, W, H, 0, Math.PI, TAU);
    // bord festonné, de droite à gauche
    for (let j = 0; j < m; j++) {
      const xa = W - (2 * W * j) / m, xb = W - (2 * W * (j + 1)) / m;
      p.quadraticCurveTo((xa + xb) / 2, RY + 0.42, xb, RY);
    }
    p.closePath();
    const rim = new Path2D();
    rim.ellipse(0, RY, W, H, 0, Math.PI, TAU);
    for (let j = 0; j < m; j++) {
      const xa = W - (2 * W * j) / m, xb = W - (2 * W * (j + 1)) / m;
      rim.quadraticCurveTo((xa + xb) / 2, RY + 0.42, xb, RY);
    }
    // nervures de la cloche : quelques arcs fins du sommet vers le bord
    const ribs = new Path2D();
    for (let j = 1; j < m; j++) {
      const xb = W - (2 * W * j) / m;
      ribs.moveTo(xb * 0.18, -H + RY + 0.15);
      ribs.quadraticCurveTo(xb * 0.75, -H * 0.35, xb, RY - 0.05);
    }
    return [p, rim, ribs];
  });
}

function filaments(g: Ctx, e: ParureEntree, W: number): void {
  const t = avancement(e);
  const n = 6 + Math.round(e.forme.excroissances * 0.9);
  const fl = new Path2D();
  const ph = e.anime ? e.time : 0;
  for (let j = 0; j < n; j++) {
    const u = n === 1 ? 0 : j / (n - 1);
    const x0 = (u - 0.5) * 2 * W * 0.86;
    const y0 = RY + 0.12;
    const len = 1.1 + 0.8 * t + ((j * 7) % 3) * 0.45;
    const w1 = Math.sin(ph * 1.5 + j * 1.3) * 0.22, w2 = Math.sin(ph * 1.5 + j * 1.3 - 1.4) * 0.3;
    fl.moveTo(x0, y0);
    fl.quadraticCurveTo(x0 + w1, y0 + len * 0.5, x0 + w2, y0 + len);
  }
  g.strokeStyle = OUT; g.globalAlpha = 0.5; g.lineWidth = 0.17; g.stroke(fl);
  g.globalAlpha = 1;
  g.strokeStyle = tc('rgba(200,175,255,0.35)'); g.lineWidth = 0.14; g.stroke(fl);
  g.strokeStyle = e.mode === 'contraste' ? '#ffffff' : tc('rgba(235,225,255,0.85)'); g.lineWidth = 0.05; g.stroke(fl);
}

function meduseArriere(g: Ctx, e: ParureEntree): void {
  const [dome, rim] = cloche(e);
  const W = 2.0 + 0.1 * avancement(e);
  entrer(g, e);
  filaments(g, e, W);
  g.fillStyle = tc('rgba(185,160,255,0.30)'); g.fill(dome);
  g.strokeStyle = OUT; g.globalAlpha = 0.55; g.lineWidth = 0.15; g.stroke(rim);
  g.globalAlpha = 1;
  g.strokeStyle = e.mode === 'contraste' ? '#ffffff' : tc('rgba(235,225,255,0.8)'); g.lineWidth = 0.065; g.stroke(rim);
  g.restore();
}

function meduseAvant(g: Ctx, e: ParureEntree): void {
  const [dome, , ribs] = cloche(e);
  entrer(g, e);
  // voile translucide devant le cerveau (léger : lobes, veines et fissures restent lisibles dessous)
  g.fillStyle = tc('rgba(205,185,255,0.13)'); g.fill(dome);
  g.strokeStyle = tc('rgba(240,232,255,0.3)'); g.lineWidth = 0.04; g.stroke(ribs);
  // reflet de la cloche
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.11;
  g.beginPath(); g.arc(0, RY, 2.0, Math.PI * 1.12, Math.PI * 1.42); g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ Nébuleuse

function tracesSpirale(bras: number): Path2D[] {
  const arms = new Path2D(), etoiles = new Path2D();
  const PAS = 18, TH = 3.5;
  for (let j = 0; j < bras; j++) {
    const off = (j * TAU) / bras;
    for (let s = 0; s <= PAS; s++) {
      const u = s / PAS;
      const r = 0.2 + Math.pow(u, 0.85) * 2.1;
      const th = off + u * TH;
      const px = Math.cos(th) * r, py = Math.sin(th) * r;
      if (s === 0) arms.moveTo(px, py); else arms.lineTo(px, py);
      if (s > 2 && (s + j) % 3 === 0) {
        const rr = 0.03 + 0.045 * ((s * 7 + j * 3) % 4) / 3;
        etoiles.moveTo(px + rr, py); etoiles.arc(px, py, rr, 0, TAU);
      }
    }
  }
  return [arms, etoiles];
}

function tracesPoussiere(n: number): Path2D {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + 0.4, r = 1.95 + ((i * 13) % 7) * 0.13;
    const rr = 0.025 + ((i * 5) % 3) * 0.02;
    p.moveTo(Math.cos(a) * r + rr, Math.sin(a) * r); p.arc(Math.cos(a) * r, Math.sin(a) * r, rr, 0, TAU);
  }
  return p;
}

function nebuleuseArriere(g: Ctx, e: ParureEntree): void {
  const n = 6 + Math.round(e.forme.excroissances * 1.5);
  entrer(g, e, e.anime ? e.time * 0.05 : 0);
  if (e.live) {
    const gr = degrade(g, 'nebuleuse-halo', (c) => {
      const d = c.createRadialGradient(0, 0, 1.3, 0, 0, 3.1);
      d.addColorStop(0, tc('rgba(140,110,255,0.5)'));
      d.addColorStop(0.55, tc('rgba(110,90,235,0.2)'));
      d.addColorStop(1, tc('rgba(90,70,220,0)'));
      return d;
    });
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 3.1, 0, TAU); g.fill();
  }
  // poussière d'étoiles autour du cerveau
  g.fillStyle = e.mode === 'contraste' ? '#ffffff' : 'rgba(190,225,255,0.85)';
  g.fill(cache('poussiere|' + n, () => [tracesPoussiere(n)])[0]);
  g.restore();
}

function nebuleuseAvant(g: Ctx, e: ParureEntree): void {
  const bras = 2 + Math.round(avancement(e) * 3);
  const [arms, etoiles] = cache('spirale|' + bras, () => tracesSpirale(bras));
  const bl = blesse(e);
  // teinte bleutée du corps, plus dense vers le bord
  if (e.live) {
    entrer(g, e);
    const gr = degrade(g, 'nebuleuse-voile', (c) => {
      const d = c.createRadialGradient(0, 0, 0.3, 0, 0, R0);
      d.addColorStop(0, tc('rgba(120,100,255,0)'));
      d.addColorStop(1, tc('rgba(100,80,240,0.42)'));
      return d;
    });
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R0 - 0.02, 0, TAU); g.fill();
    g.restore();
  }
  entrer(g, e, e.anime ? e.time * 0.14 : 0);
  g.globalAlpha = 1 - 0.45 * bl;
  g.strokeStyle = tc('rgba(120,100,255,0.22)'); g.lineWidth = 0.42; g.stroke(arms);
  g.strokeStyle = e.mode === 'contraste' ? 'rgba(255,255,255,0.9)' : tc('rgba(190,170,255,0.8)'); g.lineWidth = 0.1; g.stroke(arms);
  g.fillStyle = e.mode === 'contraste' ? '#ffffff' : 'rgba(215,240,255,0.95)'; g.fill(etoiles);
  g.globalAlpha = 1;
  g.restore();
}

// ------------------------------------------------------------------ entrées

/** Parure du contour de la forme choisie, à dessiner AVANT le corps (remplace celle du Classique). */
export function dessinerFormeArriere(g: Ctx, e: ParureEntree): void {
  switch (e.cosm) {
    case 'corail': corailArriere(g, e); break;
    case 'oursin': oursinArriere(g, e); break;
    case 'meduse': meduseArriere(g, e); break;
    case 'nebuleuse': nebuleuseArriere(g, e); break;
    default: break;
  }
}

/** Touche de la forme sur le corps, à dessiner après la lueur des blessures et avant veines et fissures. */
export function dessinerFormeAvant(g: Ctx, e: ParureEntree): void {
  switch (e.cosm) {
    case 'meduse': meduseAvant(g, e); break;
    case 'nebuleuse': nebuleuseAvant(g, e); break;
    default: break;
  }
}
