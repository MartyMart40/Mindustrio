/**
 * Évolution visuelle du cerveau-mère, par stade (voir evolutionVisuelle.ts pour la logique pure) :
 *  - stade 1 : lisse ;
 *  - stade 2 : circonvolutions profondes et réseau de veinules sur la surface ;
 *  - stade 3 : couronne d'épines ou de cristaux, selon les gènes dominants ;
 *  - stade 4 : halo de filaments qui ondulent, trois yeux qui s'ouvrent et clignent.
 * Chaque élément arrive en fondu pendant la transition de stade (le stade affiché est continu).
 *
 * Compatible avec toutes les formes cosmétiques : la couronne et les filaments se posent sur le
 * contour du corps (rayon 1,66 k), les yeux et le relief sur le noyau, quelle que soit la parure.
 * Sans animation (Effets réduits, qualité réduite) : pas d'ondulation ni de clignement.
 * Les tracés du relief sont construits une fois ; couronne et filaments sont de quelques tracés groupés.
 * Quand le stade est fixe, la couronne (seize pointes pré-tournées) et le relief (une variante par pas de
 * pulsation) sont posés depuis des lutins (voir cerveauCache.ts) ; filaments et yeux restent tracés à chaque image.
 */
import type { ParureEntree } from './cerveauDessin';
import type { LutinOeil } from './cerveauCache';
import { ouvertureOeil } from './evolutionVisuelle';
import { styleCourant } from './style';
import { apparenceCourante, teinter as tc, teinterRgba as ra } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUT = '#170a18';
const ENCRE = '#2a2018';

/** Tracés du relief dans un repère où le corps a pour rayon 1 : construits une seule fois. */
let reliefSillons: Path2D | null = null;
let reliefVeinules: Path2D | null = null;

function construireRelief(): void {
  const sil = new Path2D(), vei = new Path2D();
  // sillons : petits plis sinueux répartis par l'angle d'or, puis trois arcs profonds
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399 + 0.3;
    const rad = 0.2 + ((i * 0.37) % 0.62);
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    const tx = -Math.sin(a), ty = Math.cos(a);
    const L = 0.15 + (i % 3) * 0.04, w = 0.06 * (i % 2 ? 1 : -1);
    sil.moveTo(px - tx * L, py - ty * L);
    sil.bezierCurveTo(px - tx * L * 0.3 + Math.cos(a) * w, py - ty * L * 0.3 + Math.sin(a) * w,
      px + tx * L * 0.3 - Math.cos(a) * w, py + ty * L * 0.3 - Math.sin(a) * w, px + tx * L, py + ty * L);
  }
  for (const [r, a0, span] of [[0.46, 0.4, 2.3], [0.64, 3.2, 2.2], [0.8, 1.6, 1.5]] as const) {
    const n = 9;
    for (let j = 0; j <= n; j++) {
      const a = a0 + (j / n) * span, rr = r + Math.sin(j * 1.7 + r * 9) * 0.03;
      if (j === 0) sil.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sil.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
  }
  // veinules : branches fines du bord vers le noyau, avec deux ramifications
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12 + 0.2 + (i % 2) * 0.1;
    const ca = Math.cos(a), sa = Math.sin(a), b = (i % 2 ? 1 : -1) * 0.16;
    vei.moveTo(ca * 0.93, sa * 0.93);
    vei.quadraticCurveTo(ca * 0.6 - sa * b, sa * 0.6 + ca * b, ca * 0.3, sa * 0.3);
    for (const [r, da] of [[0.7, 0.35], [0.52, -0.4]] as const) {
      const bx = ca * r - sa * b * 0.6, by = sa * r + ca * b * 0.6;
      vei.moveTo(bx, by);
      vei.lineTo(Math.cos(a + da) * (r - 0.14) - sa * b * 0.3, Math.sin(a + da) * (r - 0.14) + ca * b * 0.3);
    }
  }
  reliefSillons = sil; reliefVeinules = vei;
}

function clair(mode: ParureEntree['mode']): [number, number, number] {
  return mode === 'contraste' ? [255, 255, 255] : mode === 'daltonisme' ? [170, 225, 255] : [255, 175, 235];
}

/** Filaments qui ondulent autour du corps (stade 4) : à dessiner AVANT le corps, sous la parure du contour. */
export function dessinerFilaments(g: Ctx, e: ParureEntree): void {
  const ev = e.evo;
  if (!ev || ev.filaments <= 0.01) return;
  const { x, y, k, time } = e;
  const st = styleCourant();
  const n = 10;
  const lines = new Path2D(), tips = new Path2D();
  const live = !!e.anime;
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + 0.12;
    const ca = Math.cos(a), sa = Math.sin(a);
    const r0 = 1.8 * k, len = (1.0 + (i % 4) * 0.32) * k * ev.filaments;
    const w = (live ? Math.sin(time * 1.5 + i * 1.3) : (i % 2 ? 0.5 : -0.5)) * 0.32 * k;
    const w2 = (live ? Math.sin(time * 1.5 + i * 1.3 + 1.9) : (i % 2 ? -0.4 : 0.4)) * 0.4 * k;
    const sx = x + ca * r0, sy = y + sa * r0;
    const mx = x + ca * (r0 + len * 0.5) - sa * w * 1.4, my = y + sa * (r0 + len * 0.5) + ca * w * 1.4;
    const ex = x + ca * (r0 + len) - sa * (w + w2) * 0.8, ey = y + sa * (r0 + len) + ca * (w + w2) * 0.8;
    lines.moveTo(sx, sy);
    lines.quadraticCurveTo(x + ca * (r0 + len * 0.25) - sa * w * 1.1, y + sa * (r0 + len * 0.25) + ca * w * 1.1, mx, my);
    lines.quadraticCurveTo(x + ca * (r0 + len * 0.75) - sa * (w - w2), y + sa * (r0 + len * 0.75) + ca * (w - w2), ex, ey);
    tips.moveTo(ex + 0.07 * k, ey); tips.arc(ex, ey, 0.07 * k, 0, TAU);
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.globalAlpha = ev.filaments;
  if (st === 'encre') {
    g.strokeStyle = ENCRE; g.lineWidth = 0.05 * Math.sqrt(k); g.stroke(lines);
    g.fillStyle = ENCRE; g.fill(tips);
  } else {
    const c = clair(e.mode);
    g.strokeStyle = e.mode === 'normales' ? tc(st === 'neon' ? '#ff9aea' : '#e58ad6') : ra(c[0], c[1], c[2], 0.9); g.lineWidth = 0.095 * Math.sqrt(k); g.stroke(lines);
    g.fillStyle = e.mode === 'contraste' ? '#ffffff' : ra(255, 225, 248, 0.95); g.fill(tips);
  }
  g.globalAlpha = 1;
}

/** Couronne d'épines ou de cristaux (stade 3) : à dessiner AVANT le corps, après la parure du contour. */
export function dessinerCouronne(g: Ctx, e: ParureEntree): void {
  const ev = e.evo;
  if (!ev || ev.couronne <= 0.01) return;
  // stade fixe : pointes cachées dans de petits lutins, posées au pixel près (voir cerveauCache.ts)
  if (e.cache && e.stable) {
    const p = { k: e.k, forme: ev.forme, cosm: e.cosm ?? 'classique', style: styleCourant(), apparence: apparenceCourante(), mode: e.mode };
    if (e.cache.couronne(g, g.getTransform(), p, e.x, e.y, e.pulse, ev.forme === 'cristaux', (og, i) => tracerCouronne(og, { ...e, x: 0, y: 0, pulse: 1, evo: { ...ev, couronne: 1 } }, i))) return;
  }
  tracerCouronne(g, e);
}

/** Couronne complète (`seule` < 0) ou la seule pointe `seule`, pied sur (0, 0), déjà tournée (pour son lutin). */
function tracerCouronne(g: Ctx, e: ParureEntree, seule = -1): void {
  const ev = e.evo!;
  const { x, y, k, pulse } = e;
  const st = styleCourant();
  const n = 16, f = ev.couronne;
  const corps = new Path2D(), reflet = new Path2D();
  const cristaux = ev.forme === 'cristaux';
  for (let i = 0; i < n; i++) {
    if (seule >= 0 && i !== seule) continue;
    const a = (i * TAU) / n + 0.17;
    const ca = Math.cos(a), sa = Math.sin(a), na = -sa, nb = ca;
    const r0 = seule >= 0 ? 0 : 1.55 * k * pulse;
    const len = (0.42 + (i % 3) * 0.17) * k * f;
    const hw = (cristaux ? 0.1 : 0.12) * k;
    const bx = x + ca * r0, by = y + sa * r0;
    if (cristaux) {
      // prisme allongé : épaules larges à mi-hauteur, pointe taillée
      const mx = bx + ca * len * 0.55, my = by + sa * len * 0.55;
      corps.moveTo(bx + na * hw * 0.7, by + nb * hw * 0.7);
      corps.lineTo(mx + na * hw * 1.1, my + nb * hw * 1.1);
      corps.lineTo(bx + ca * len, by + sa * len);
      corps.lineTo(mx - na * hw * 1.1, my - nb * hw * 1.1);
      corps.lineTo(bx - na * hw * 0.7, by - nb * hw * 0.7);
      corps.closePath();
      reflet.moveTo(bx + ca * len * 0.1, by + sa * len * 0.1); reflet.lineTo(bx + ca * len * 0.9, by + sa * len * 0.9);
    } else {
      corps.moveTo(bx + na * hw, by + nb * hw);
      corps.lineTo(bx + ca * len, by + sa * len);
      corps.lineTo(bx - na * hw, by - nb * hw);
      corps.closePath();
      reflet.moveTo(bx + na * hw * 0.35 + ca * len * 0.1, by + nb * hw * 0.35 + sa * len * 0.1);
      reflet.lineTo(bx + ca * len * 0.9, by + sa * len * 0.9);
    }
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.globalAlpha = f < 1 ? 0.4 + 0.6 * f : 1;
  if (st === 'encre') {
    g.fillStyle = cristaux ? '#f1e5c4' : ENCRE; g.strokeStyle = ENCRE; g.lineWidth = 0.06;
    g.fill(corps); g.stroke(corps);
    g.strokeStyle = cristaux ? ENCRE : '#f1e5c4'; g.lineWidth = 0.025; g.stroke(reflet);
  } else {
    if (cristaux) {
      g.fillStyle = e.mode === 'contraste' ? '#f2fbff' : e.mode === 'daltonisme' ? '#ffe08a' : st === 'neon' ? '#7ff6ff' : '#9fdcff';
      g.strokeStyle = OUT; g.lineWidth = 0.06;
      g.fill(corps); g.stroke(corps);
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 0.03; g.stroke(reflet);
    } else {
      g.fillStyle = tc(st === 'neon' ? '#c050b8' : '#a8449a'); g.strokeStyle = OUT; g.lineWidth = 0.06;
      g.fill(corps); g.stroke(corps);
      g.strokeStyle = tc('rgba(255,200,240,0.6)'); g.lineWidth = 0.03; g.stroke(reflet);
    }
  }
  g.globalAlpha = 1;
}

/** Circonvolutions profondes et veinules (stades 2 à 4) : à dessiner APRÈS le noyau, avec la parure d'avant. */
export function dessinerRelief(g: Ctx, e: ParureEntree): void {
  const ev = e.evo;
  if (!ev || ev.relief <= 0.01) return;
  // stade fixe : sillons et veinules cuits dans un lutin par variante de pulsation, posé au pixel près (voir
  // cerveauCache.ts). L'éclat des veinules y est fixé à sa valeur moyenne (0,9 au lieu de 0,8 à 1).
  if (e.cache && e.stable) {
    const r = { k: e.k, relief: ev.relief, style: styleCourant(), apparence: apparenceCourante(), mode: e.mode };
    if (e.cache.reliefPose(g, g.getTransform(), r, e.x, e.y, e.pulse, (og, pulse) => tracerRelief(og, { ...e, x: 0, y: 0, pulse, anime: false }))) return;
  }
  tracerRelief(g, e);
}

function tracerRelief(g: Ctx, e: ParureEntree): void {
  const ev = e.evo!;
  if (!reliefSillons || !reliefVeinules) construireRelief();
  const { x, y, k, pulse, bp } = e;
  const st = styleCourant();
  const s = 1.62 * k * pulse, rel = ev.relief;
  g.save();
  g.translate(x, y); g.scale(s, s);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const u = 1 / s;
  if (st === 'encre') {
    g.globalAlpha = Math.min(1, rel * 1.2);
    g.strokeStyle = ENCRE; g.lineWidth = (0.045 + 0.02 * rel) * Math.sqrt(k) * u * 0.9; g.stroke(reliefSillons!);
    g.lineWidth = 0.02 * Math.sqrt(k) * u; g.stroke(reliefVeinules!);
  } else {
    g.globalAlpha = rel;
    g.strokeStyle = tc('rgba(50,8,44,0.85)'); g.lineWidth = (0.06 + 0.03 * rel) * Math.sqrt(k) * u * 0.9; g.stroke(reliefSillons!);
    const c = clair(e.mode);
    const batt = e.anime ? 0.8 + 0.2 * Math.sin(bp) : 0.9;
    g.globalAlpha = 1;
    g.strokeStyle = ra(c[0], c[1], c[2], (0.2 + 0.4 * rel) * batt * (st === 'neon' ? 1.3 : 1)); g.lineWidth = 0.034 * Math.sqrt(k) * u; g.stroke(reliefVeinules!);
  }
  g.restore();
}

/** Yeux qui s'ouvrent et clignent (stade 4) : à dessiner APRÈS les ganglions, au-dessus du noyau. */
export function dessinerYeux(g: Ctx, e: ParureEntree): void {
  const ev = e.evo;
  if (!ev || ev.yeux <= 0.04) return;
  const { x, y, k, cr, time } = e;
  const st = styleCourant();
  const encre = st === 'encre';
  const live = !!e.anime;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 - Math.PI / 2 + 0.5;
    const ex = x + Math.cos(a) * cr * 0.48, ey = y + Math.sin(a) * cr * 0.48;
    const rx = 0.23 * cr;
    const o = ouvertureOeil(ev.yeux, time, i, live);
    const ry = rx * 0.62 * o;
    g.strokeStyle = encre ? ENCRE : OUT; g.lineWidth = 0.05 * k;
    if (o < 0.08) {
      // paupière close : un trait courbe
      g.beginPath(); g.moveTo(ex - rx, ey); g.quadraticCurveTo(ex, ey + rx * 0.22, ex + rx, ey); g.stroke();
      continue;
    }
    // œil grand ouvert (hors clignement) : fond du globe et contour posés depuis deux petits lutins (cerveauCache.ts)
    let oeil: LutinOeil | null = null;
    if (e.cache && e.stable && o >= 0.999) {
      oeil = e.cache.oeil(g.getTransform(), { k, cru: cr / e.pulse, style: st, mode: e.mode }, (og, couche) => tracerOeil(og, e, couche));
    }
    if (oeil) g.drawImage(oeil.fond, ex + oeil.x0 * e.pulse, ey + oeil.y0 * e.pulse, oeil.w * e.pulse, oeil.h * e.pulse);
    else {
      g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, TAU);
      g.fillStyle = encre ? '#f1e5c4' : e.mode === 'contraste' ? '#ffffff' : '#fff0f8'; g.fill();
    }
    const dr = live ? Math.sin(time * 0.7 + i * 2.1) * 0.07 * cr : 0;
    const ix = ex + dr, iy = ey + (live ? Math.cos(time * 0.5 + i) * 0.03 * cr : 0);
    const ir = Math.min(rx * 0.4, ry * 0.8);
    g.fillStyle = encre ? '#6a5a44' : e.mode === 'daltonisme' ? '#4aa0ff' : e.mode === 'contraste' ? '#ff9a00' : tc('#ff3fae');
    g.beginPath(); g.arc(ix, iy, ir, 0, TAU); g.fill();
    g.fillStyle = encre ? ENCRE : '#14040e';
    g.beginPath(); g.ellipse(ix, iy, ir * 0.32, ir * 0.88, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(ix - ir * 0.35, iy - ir * 0.35, ir * 0.2, 0, TAU); g.fill();
    if (oeil) { g.drawImage(oeil.contour, ex + oeil.x0 * e.pulse, ey + oeil.y0 * e.pulse, oeil.w * e.pulse, oeil.h * e.pulse); continue; }
    g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, TAU); g.stroke();
    // paupière du haut : ombre sur le tiers haut, plus marquée quand l'œil se ferme
    if (!encre) {
      g.fillStyle = 'rgba(40,6,34,0.35)';
      g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill();
    }
  }
}

/** Un œil grand ouvert centré sur l'origine, pour son lutin : couche 0 le fond du globe, couche 1 le contour et la paupière. */
function tracerOeil(g: Ctx, e: ParureEntree, couche: number): void {
  const st = styleCourant(), encre = st === 'encre';
  const rx = 0.23 * (e.cr / e.pulse), ry = rx * 0.62;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (couche === 0) {
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU);
    g.fillStyle = encre ? '#f1e5c4' : e.mode === 'contraste' ? '#ffffff' : '#fff0f8'; g.fill();
    return;
  }
  g.strokeStyle = encre ? ENCRE : OUT; g.lineWidth = 0.05 * e.k;
  g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
  if (!encre) {
    g.fillStyle = 'rgba(40,6,34,0.35)';
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill();
  }
}
