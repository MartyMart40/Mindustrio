/**
 * Parure du cerveau-mère : excroissances, tentacules courts, circonvolutions, veines lumineuses,
 * fissures et lueur des blessures. Les quantités viennent de formeCerveau (cerveau.ts) et sont
 * continues : le dernier élément d'un groupe apparaît en fondu pendant la transition de stade.
 * Tout est tracé en direct dans le repère des tuiles (une seule image du cerveau par image d'écran).
 */
import { compteFondu } from './cerveau';
import type { FormeCerveau } from './cerveau';
import type { ModeCouleurs } from './couleurs';
import { teinter as tc, teinterRgba as ra } from './teintes';
import type { FormeCerveauId } from './cosmetiques';
import { dessinerFormeArriere, dessinerFormeAvant } from './cerveauFormes';
import type { EvolutionCerveau } from './evolutionVisuelle';
import type { CacheCerveau } from './cerveauCache';
import { dessinerCouronne, dessinerFilaments, dessinerRelief } from './evolutionCerveau';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUT = '#170a18';

export interface ParureEntree {
  forme: FormeCerveau;
  x: number; y: number;
  /** échelle du cerveau (1 pour 3x3) */
  k: number;
  /** battement courant (échelle du corps) */
  pulse: number;
  time: number;
  /** phase cumulée du battement */
  bp: number;
  /** animations vivantes (faux en qualité réduite) */
  live: boolean;
  mode: ModeCouleurs;
  /** rayon du noyau dessiné, en tuiles */
  cr: number;
  /** forme cosmétique du cerveau (Classique si absente) */
  cosm?: FormeCerveauId;
  /** mouvements autorisés : faux en qualité réduite et en Effets réduits */
  anime?: boolean;
  /** évolution visuelle selon le stade (relief, couronne, filaments, yeux), voir evolutionCerveau.ts */
  evo?: EvolutionCerveau;
  /** lutins de la couronne et du relief, servis quand `stable` (voir cerveauCache.ts) */
  cache?: CacheCerveau;
  /** stade fixe et pas de croissance en cours : les lutins peuvent servir */
  stable?: boolean;
}

/** Excroissances sur le contour et tentacules courts, à dessiner AVANT le corps. */
export function dessinerParureArriere(g: Ctx, e: ParureEntree): void {
  const { forme: f, x, y, k, pulse, time, bp, live } = e;
  dessinerFilaments(g, e);
  if (e.cosm && e.cosm !== 'classique') { dessinerFormeArriere(g, e); dessinerCouronne(g, e); return; }
  g.lineCap = 'round'; g.lineJoin = 'round';
  // tentacules courts de la couronne (stade 4) : ondulent doucement, tracés groupés (3 traits en tout)
  const t = compteFondu(f.tentacules);
  if (t.n > 0) {
    const tp = new Path2D(), tips = new Path2D();
    for (let i = 0; i < t.n; i++) {
      const a = (i * TAU) / t.n + 0.18;
      const ca = Math.cos(a), sa = Math.sin(a);
      const r0 = 1.5 * k, len = (1.05 + (i % 3) * 0.2) * k;
      const wig = live ? Math.sin(time * 1.9 + i * 1.7) * 0.4 * k : 0.2 * k * (i % 2 ? 1 : -1);
      const mx = x + ca * (r0 + len * 0.55) - sa * wig, my = y + sa * (r0 + len * 0.55) + ca * wig;
      const ex = x + ca * (r0 + len) - sa * wig * 1.7, ey = y + sa * (r0 + len) + ca * wig * 1.7;
      tp.moveTo(x + ca * r0, y + sa * r0); tp.quadraticCurveTo(mx, my, ex, ey);
      tips.moveTo(ex + 0.11 * k, ey); tips.arc(ex, ey, 0.11 * k, 0, TAU);
    }
    g.globalAlpha = t.n > 1 || t.frac >= 1 ? 1 : t.frac;
    g.strokeStyle = OUT; g.lineWidth = 0.3 * k; g.stroke(tp);
    g.strokeStyle = tc('#b84ca0'); g.lineWidth = 0.17 * k; g.stroke(tp);
    g.strokeStyle = tc('rgba(255,200,240,0.4)'); g.lineWidth = 0.045 * k; g.stroke(tp);
    g.fillStyle = e.mode === 'contraste' ? tc('#fff0fa') : tc('#ffb0e4'); g.fill(tips);
    g.globalAlpha = 1;
  }
  // excroissances : bulbes qui dépassent du contour et gonflent au rythme du cœur (un seul tracé)
  const x1 = compteFondu(f.excroissances);
  if (x1.n > 0) {
    const bp1 = new Path2D(), hl = new Path2D();
    for (let i = 0; i < x1.n; i++) {
      const a = (i * TAU) / x1.n + 0.4 + (i % 2) * 0.05;
      const p = 1 + (live ? Math.sin(bp - i * 0.9) * 0.08 : 0);
      const rr = (0.24 + (i % 3) * 0.05) * k * p;
      const bx = x + Math.cos(a) * 1.68 * k * pulse, by = y + Math.sin(a) * 1.68 * k * pulse;
      bp1.moveTo(bx + rr, by); bp1.arc(bx, by, rr, 0, TAU);
      const hr = rr * 0.28;
      hl.moveTo(bx - rr * 0.3 + hr, by - rr * 0.3); hl.arc(bx - rr * 0.3, by - rr * 0.3, hr, 0, TAU);
    }
    g.globalAlpha = x1.n > 1 || x1.frac >= 1 ? 1 : x1.frac;
    g.fillStyle = tc('#a63e8e'); g.strokeStyle = OUT; g.lineWidth = 0.06;
    g.fill(bp1); g.stroke(bp1);
    g.fillStyle = tc('rgba(255,200,240,0.45)'); g.fill(hl);
    g.globalAlpha = 1;
  }
  dessinerCouronne(g, e);
}

/** Point d'une courbe de Bézier quadratique. */
function bez(p0: number, p1: number, p2: number, s: number): number {
  const u = 1 - s;
  return u * u * p0 + 2 * u * s * p1 + s * s * p2;
}

/** Circonvolutions, veines, fissures et lueur rouge, à dessiner APRÈS le noyau et les sillons. */
export function dessinerParureAvant(g: Ctx, e: ParureEntree): void {
  const { forme: f, x, y, k, bp, live, cr } = e;
  g.lineCap = 'round'; g.lineJoin = 'round';
  // lueur rouge des blessures (orange en daltonisme : lisible sans distinguer rouge et vert)
  if (f.lueurRouge > 0.01) {
    const col = e.mode === 'daltonisme' ? '255,176,0' : '255,40,50';
    const batt = live ? 0.75 + 0.25 * Math.sin(bp * 1.3) : 0.85;
    g.fillStyle = `rgba(${col},${f.lueurRouge * 0.5 * batt})`;
    g.beginPath(); g.arc(x, y, 1.58 * k * e.pulse, 0, TAU); g.fill();
    g.strokeStyle = `rgba(${col},${Math.min(0.9, f.lueurRouge * 1.5 * batt)})`;
    g.lineWidth = 0.08 * Math.sqrt(k);
    g.beginPath(); g.arc(x, y, 1.66 * k * e.pulse, 0, TAU); g.stroke();
  }
  if (e.cosm && e.cosm !== 'classique') dessinerFormeAvant(g, e);
  dessinerRelief(g, e);
  // circonvolutions : petits plis sinueux de chaque hémisphère, ombre et reflet décalé (relief)
  const c = compteFondu(f.circonvolutions);
  if (c.n > 0) {
    const sombre = new Path2D(), clair = new Path2D();
    for (let i = 0; i < c.n; i++) {
      const a = i * 2.399 + 0.5; // angle d'or : répartition régulière sans motif visible
      const rad = (0.32 + ((i * 0.37) % 0.5)) * cr;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      const tx = -Math.sin(a), ty = Math.cos(a);
      const L = 0.2 * cr, w = 0.09 * cr * (i % 2 ? 1 : -1);
      for (const [p, dy] of [[sombre, 0], [clair, 0.035 * k]] as const) {
        p.moveTo(px - tx * L, py - ty * L + dy);
        p.bezierCurveTo(px - tx * L * 0.3 + Math.cos(a) * w, py - ty * L * 0.3 + Math.sin(a) * w + dy,
          px + tx * L * 0.3 - Math.cos(a) * w, py + ty * L * 0.3 - Math.sin(a) * w + dy, px + tx * L, py + ty * L + dy);
      }
    }
    g.globalAlpha = c.frac === 1 ? 1 : 0.65 + 0.35 * c.frac;
    g.strokeStyle = tc('rgba(255,200,240,0.4)'); g.lineWidth = 0.05 * Math.sqrt(k); g.stroke(clair);
    g.strokeStyle = tc('rgba(50,8,44,0.8)'); g.lineWidth = 0.06 * Math.sqrt(k); g.stroke(sombre);
    g.globalAlpha = 1;
  }
  // veines lumineuses : partent du noyau, un point brillant les parcourt au rythme du battement
  const v = compteFondu(f.veines);
  const clairV = e.mode === 'contraste' ? [255, 255, 255] : e.mode === 'daltonisme' ? [170, 225, 255] : [255, 175, 235];
  if (v.n > 0) {
    const vp = new Path2D(), dots = new Path2D();
    for (let i = 0; i < v.n; i++) {
      const a = (i * TAU) / v.n + 0.9 + (i % 2) * 0.12;
      const ca = Math.cos(a), sa = Math.sin(a);
      const bend = (i % 2 ? 1 : -1) * 0.28;
      const sx = x + ca * cr * 0.18, sy = y + sa * cr * 0.18;
      const ex = x + ca * cr * 0.93, ey = y + sa * cr * 0.93;
      const mx = x + ca * cr * 0.55 - sa * cr * bend, my = y + sa * cr * 0.55 + ca * cr * bend;
      vp.moveTo(sx, sy); vp.quadraticCurveTo(mx, my, ex, ey);
      if (live) {
        const s = (bp / TAU * 0.7 + i / v.n) % 1;
        const dx = bez(sx, mx, ex, s), dy = bez(sy, my, ey, s);
        dots.moveTo(dx + 0.07 * k, dy); dots.arc(dx, dy, 0.07 * k, 0, TAU);
      }
    }
    const fade = v.n > 1 ? 1 : v.frac;
    const base = (live ? 0.55 + 0.3 * Math.sin(bp) : 0.6) * f.eclatVeines * fade;
    g.strokeStyle = ra(clairV[0], clairV[1], clairV[2], base * 0.28); g.lineWidth = 0.15 * Math.sqrt(k); g.stroke(vp);
    g.strokeStyle = ra(clairV[0], clairV[1], clairV[2], base); g.lineWidth = 0.055 * Math.sqrt(k); g.stroke(vp);
    if (live) { g.fillStyle = ra(255,245,252,0.75 * f.eclatVeines * fade); g.fill(dots); }
  }
  // fissures : traits brisés depuis le bord, avec un fond rouge qui luit
  const fi = compteFondu(f.fissures);
  if (fi.n > 0) {
    const noir = new Path2D(), lueur = new Path2D();
    for (let i = 0; i < fi.n; i++) {
      const a = i * 2.399 * 1.7 + 1.1;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = (0.45 + (i % 3) * 0.15) * k;
      for (const p of [noir, lueur]) {
        let r = 1.58 * k * e.pulse;
        p.moveTo(x + ca * r, y + sa * r);
        for (let j = 1; j <= 3; j++) {
          r -= len / 3;
          const off = ((i + j) % 2 ? 1 : -1) * 0.07 * cr;
          p.lineTo(x + ca * r - sa * off, y + sa * r + ca * off);
        }
      }
    }
    g.globalAlpha = fi.frac === 1 ? 1 : 0.5 + 0.5 * fi.frac;
    g.strokeStyle = '#1c0410'; g.lineWidth = 0.075 * Math.sqrt(k); g.stroke(noir);
    g.strokeStyle = e.mode === 'contraste' ? '#ffffff' : e.mode === 'daltonisme' ? '#ffd060' : '#ff6a5a';
    g.lineWidth = 0.032 * Math.sqrt(k); g.stroke(lueur);
    g.globalAlpha = 1;
  }
}
