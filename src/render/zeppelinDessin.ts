/**
 * Zeppelin-forteresse : dessins par code.
 *
 * Le corps (enveloppe de toile à armatures, nacelle de commande, empennage, hélice de queue) est un lutin pré-rendu comme les autres
 * humains (voir humains.ts), tourné vers l'est. Les parties qui changent d'un tic à l'autre (nacelles-canons vivantes ou détruites,
 * hélices qui tournent, projecteur, ombres d'alerte des bombes, épave en flammes) se tracent en direct, sans rien allouer par image :
 * tout passe par des tracés immédiats, des lutins mis en cache une seule fois et des tableaux fixes.
 */
import { BOSS } from '../content/content';
import { posChute } from '../sim/zeppelin';
import type { ChuteZep, Human } from '../sim/types';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** demi-longueur et demi-largeur de l'enveloppe (tuiles) */
export const ZEP_L = 6.6;
export const ZEP_W = 2.35;
/** demi-côté du lutin du corps (tuiles) : l'empennage et l'hélice de queue y tiennent */
export const ZEP_DEMI = 8.4;

/** demi-largeur de l'enveloppe à l'abscisse fx */
function larg(fx: number): number {
  const r = fx / ZEP_L;
  return ZEP_W * Math.sqrt(Math.max(0, 1 - r * r));
}

/** Position d'une nacelle dans le repère du dirigeable (tuiles, cap vers +x) : [fx, fy, côté]. Les nacelles se répartissent sur les flancs. */
export function posNacelle(i: number, n: number): [number, number, number] {
  const side = i % 2 === 0 ? -1 : 1;
  const rang = Math.floor(i / 2);
  // avec deux nacelles : une de chaque côté à mi-longueur ; au-delà, une paire en avant et une paire en arrière
  const fx = n <= 2 ? -0.4 : rang === 0 ? 2.3 : -2.7;
  return [fx, side * (larg(fx) + 0.95), side];
}

// ------------------------------------------------------------------ corps (lutin)
/** Corps du Zeppelin : enveloppe de toile, armatures, bandes blindées, nacelle de commande, empennage, hélice de queue. t : temps de l'image clé. */
export function dessinerZeppelin(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.12;
  // empennage : deux ailerons vus de dessus, gouvernail en trait
  g.fillStyle = shade(col, -0.38);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(-3.4, s * 1.75); g.lineTo(-6.7, s * 3.8); g.lineTo(-7.5, s * 3.6); g.lineTo(-6.5, s * 0.9); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = shade(col, -0.6); g.lineWidth = 0.06;
    g.beginPath(); g.moveTo(-4.6, s * 1.5); g.lineTo(-7.0, s * 3.3); g.stroke();
    g.strokeStyle = CONTOUR; g.lineWidth = 0.12;
  }
  // enveloppe : dégradé de toile éclairée par le haut
  const gr = g.createLinearGradient(0, -ZEP_W, 0, ZEP_W);
  gr.addColorStop(0, shade(col, 0.34)); gr.addColorStop(0.45, col); gr.addColorStop(1, shade(col, -0.34));
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(0, 0, ZEP_L, ZEP_W, 0, 0, TAU); g.fill(); g.stroke();
  // tout ce qui suit reste dans l'enveloppe
  g.save();
  g.beginPath(); g.ellipse(0, 0, ZEP_L - 0.05, ZEP_W - 0.05, 0, 0, TAU); g.clip();
  // armatures : couples transversaux et lisses longitudinales
  g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.065;
  for (let fx = -5.4; fx <= 5.5; fx += 1.35) {
    const w = larg(fx);
    g.beginPath(); g.moveTo(fx, -w); g.quadraticCurveTo(fx + 0.22, 0, fx, w); g.stroke();
  }
  for (const k of [-0.62, -0.3, 0.3, 0.62]) {
    g.beginPath();
    for (let fx = -ZEP_L; fx <= ZEP_L + 0.01; fx += 0.55) { const yy = larg(fx) * k; if (fx === -ZEP_L) g.moveTo(fx, yy); else g.lineTo(fx, yy); }
    g.stroke();
  }
  // bandes blindées : deux ceintures d'acier rivetées et le casque du nez
  g.fillStyle = shade(col, -0.58);
  for (const fx of [-3.2, 3.5]) g.fillRect(fx - 0.3, -ZEP_W, 0.6, ZEP_W * 2);
  g.fillRect(ZEP_L - 1.15, -ZEP_W, 2, ZEP_W * 2);
  if (fin) {
    g.fillStyle = shade(col, 0.45);
    for (const fx of [-3.2, 3.5]) for (let k = -3; k <= 3; k++) { g.beginPath(); g.arc(fx, k * 0.6, 0.05, 0, TAU); g.fill(); }
    // reprises de toile : pièces plus claires, légèrement de travers
    g.fillStyle = shade(col, 0.16);
    g.fillRect(-1.9, -1.35, 0.95, 0.7); g.fillRect(1.0, 0.55, 0.8, 0.62); g.fillRect(-5.0, 0.3, 0.7, 0.55);
  }
  // arête dorsale : câble et passerelle
  g.strokeStyle = shade(col, -0.62); g.lineWidth = 0.16;
  g.beginPath(); g.moveTo(-ZEP_L, 0); g.lineTo(ZEP_L, 0); g.stroke();
  g.restore();
  // nacelle de commande : cabine ventrale cerclée de fenêtres éclairées
  g.fillStyle = shade(col, -0.52); g.strokeStyle = CONTOUR; g.lineWidth = 0.1;
  g.beginPath(); g.roundRect(1.0, -0.8, 3.0, 1.6, 0.4); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.3);
  g.beginPath(); g.roundRect(1.3, -0.55, 2.4, 1.1, 0.3); g.fill();
  g.fillStyle = '#ffd98a';
  for (let k = 0; k < 4; k++) g.fillRect(1.45 + k * 0.58, -0.3, 0.38, 0.6);
  // tourelles de défense sur le dos
  g.fillStyle = shade(col, -0.2); g.strokeStyle = CONTOUR; g.lineWidth = 0.08;
  for (const fx of [-2.2, 4.9]) { g.beginPath(); g.arc(fx, 0, 0.34, 0, TAU); g.fill(); g.stroke(); }
  // hélice de queue : disque flou et deux pales
  g.fillStyle = 'rgba(30,40,60,0.28)';
  g.beginPath(); g.arc(-ZEP_L - 0.45, 0, 0.95, 0, TAU); g.fill();
  g.strokeStyle = '#1a2436'; g.lineWidth = 0.13;
  const a = t * 7;
  g.beginPath();
  g.moveTo(-ZEP_L - 0.45 + Math.cos(a) * 0.95, Math.sin(a) * 0.95); g.lineTo(-ZEP_L - 0.45 - Math.cos(a) * 0.95, -Math.sin(a) * 0.95);
  g.moveTo(-ZEP_L - 0.45 + Math.cos(a + 1.57) * 0.95, Math.sin(a + 1.57) * 0.95); g.lineTo(-ZEP_L - 0.45 - Math.cos(a + 1.57) * 0.95, -Math.sin(a + 1.57) * 0.95);
  g.stroke();
  g.fillStyle = '#2b3d66'; g.beginPath(); g.arc(-ZEP_L - 0.45, 0, 0.2, 0, TAU); g.fill();
  if (fin) {
    // feux de position des ailerons
    const on = Math.sin(t * 5 + 1) > -0.2;
    g.fillStyle = on ? '#ff3030' : '#601010'; g.beginPath(); g.arc(-7.2, -3.6, 0.14, 0, TAU); g.fill();
    g.fillStyle = on ? '#30ff60' : '#106030'; g.beginPath(); g.arc(-7.2, 3.6, 0.14, 0, TAU); g.fill();
  }
  g.restore();
}

// ------------------------------------------------------------------ nacelles, flammes (en direct)
/** Repères de flammes sur l'enveloppe (repère local) : quand le dirigeable est très abîmé, elles s'allument une à une. */
const FOYERS: readonly (readonly [number, number])[] = [[-1.2, -0.9], [2.2, 1.0], [-4.1, 0.6], [4.6, -0.8], [0.4, 0.2], [-2.6, -1.3]];

function flamme(g: Ctx, x: number, y: number, r: number, time: number, k: number): void {
  const p = 0.65 + 0.35 * Math.sin(time * 13 + k * 2.3);
  g.fillStyle = 'rgba(255,120,30,0.55)'; g.beginPath(); g.arc(x, y, r * (0.9 + 0.2 * p), 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,210,90,0.85)'; g.beginPath(); g.arc(x, y - r * 0.15, r * 0.55 * p, 0, TAU); g.fill();
}

function fumee(g: Ctx, x: number, y: number, r: number, time: number, k: number): void {
  for (let j = 0; j < 3; j++) {
    const ph = (time * 0.5 + k * 0.37 + j / 3) % 1;
    g.fillStyle = 'rgba(30,26,28,' + (0.38 * (1 - ph)).toFixed(3) + ')';
    g.beginPath(); g.arc(x - ph * 1.6, y - ph * 1.1, r * (0.5 + ph * 1.1), 0, TAU); g.fill();
  }
}

/**
 * Parties vivantes d'un Zeppelin, posées par-dessus son lutin : nacelles-canons (hélice qui tourne, ou épave fumante), flammes si
 * la coque est très abîmée. (x, y, ang) : position et cap à l'écran. `calm` : Effets réduits (hélices figées, pas de fumée animée).
 */
export function surcoucheZeppelin(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean, col: string): void {
  const nac = h.nac;
  g.save();
  g.translate(x, y); g.rotate(ang);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const t = calm ? 0 : time;
  if (nac !== undefined) {
    const n = nac.length;
    for (let i = 0; i < n; i++) {
      const [fx, fy, s] = posNacelle(i, n);
      const vivante = nac[i] > 0;
      // mât de liaison avec l'enveloppe
      g.strokeStyle = shade(col, -0.62); g.lineWidth = 0.2;
      g.beginPath(); g.moveTo(fx - 0.35, s * larg(fx - 0.35) * 0.8); g.lineTo(fx - 0.35, fy); g.moveTo(fx + 0.35, s * larg(fx + 0.35) * 0.8); g.lineTo(fx + 0.35, fy); g.stroke();
      // corps de la nacelle
      g.fillStyle = vivante ? shade(col, -0.5) : '#2a2422'; g.strokeStyle = CONTOUR; g.lineWidth = 0.1;
      g.beginPath(); g.roundRect(fx - 0.95, fy - 0.5, 1.9, 1.0, 0.42); g.fill(); g.stroke();
      if (vivante) {
        // canon de flanc, bouche vers l'extérieur ; blindage clair sur le dessus
        g.fillStyle = '#242c3a';
        g.fillRect(fx - 0.13, fy + (s > 0 ? 0.3 : -1.15), 0.26, 0.85);
        g.fillStyle = shade(col, -0.2);
        g.beginPath(); g.roundRect(fx - 0.6, fy - 0.3, 1.2, 0.6, 0.25); g.fill();
        // hélice : disque flou et deux pales qui tournent
        const px = fx - 1.1;
        g.fillStyle = 'rgba(30,40,60,0.28)'; g.beginPath(); g.arc(px, fy, 0.62, 0, TAU); g.fill();
        const a = t * 22 + i * 1.3;
        g.strokeStyle = '#1a2436'; g.lineWidth = 0.1;
        g.beginPath(); g.moveTo(px + Math.cos(a) * 0.62, fy + Math.sin(a) * 0.62); g.lineTo(px - Math.cos(a) * 0.62, fy - Math.sin(a) * 0.62); g.stroke();
        // pastille de santé : s'assombrit quand elle est entamée
        const hpMax = h.maxHp * BOSS.zeppelin.nacelleHp, f = Math.max(0, Math.min(1, nac[i] / hpMax));
        if (fin && f < 0.6) { g.fillStyle = 'rgba(255,140,40,' + (0.9 - f).toFixed(2) + ')'; g.beginPath(); g.arc(fx + 0.4, fy, 0.16, 0, TAU); g.fill(); }
      } else {
        // épave : tôle tordue, flamme basse et fumée
        g.fillStyle = '#17110f'; g.beginPath(); g.moveTo(fx - 0.7, fy - 0.2); g.lineTo(fx - 0.1, fy + 0.35); g.lineTo(fx + 0.6, fy - 0.3); g.closePath(); g.fill();
        if (!calm || fin) flamme(g, fx, fy, 0.34, t, i);
        if (!calm) fumee(g, fx, fy, 0.5, t, i);
      }
    }
  }
  // coque très abîmée : des foyers s'allument un à un
  const f = h.hp / h.maxHp;
  if (f < 0.55) {
    const k = Math.min(FOYERS.length, Math.ceil((0.55 - f) / 0.55 * (FOYERS.length + 1)));
    for (let i = 0; i < k; i++) { flamme(g, FOYERS[i][0], FOYERS[i][1], 0.5, t, i + 5); if (!calm) fumee(g, FOYERS[i][0], FOYERS[i][1], 0.7, t, i + 5); }
  }
  g.restore();
}

// ------------------------------------------------------------------ projecteur
let spotSprite: HTMLCanvasElement | null = null;
function lutinSpot(): HTMLCanvasElement | null {
  if (spotSprite !== null) return spotSprite;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,248,214,0.95)'); gr.addColorStop(0.55, 'rgba(255,240,190,0.55)'); gr.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (spotSprite = c);
}

/**
 * Faisceau du projecteur : un long triangle clair de la nacelle de commande jusqu'au sol, et la tache de lumière qui éclaire
 * les organes. `nuit` : 0 (jour : faisceau pâle) à 1 (nuit noire : franc). (x, y, ang) : position et cap à l'écran.
 */
export function faisceauZeppelin(g: Ctx, h: Human, x: number, y: number, ang: number, nuit: number): void {
  if (h.sx === undefined || h.sy === undefined) return;
  const R = BOSS.zeppelin.spot;
  const ox = x + Math.cos(ang) * 2.5, oy = y + Math.sin(ang) * 2.5;
  const dx = h.sx - ox, dy = h.sy - oy, d = Math.hypot(dx, dy);
  if (d < 0.5) return;
  const nx = -dy / d, ny = dx / d;
  const a = 0.07 + 0.2 * nuit;
  g.fillStyle = 'rgba(255,244,200,' + a.toFixed(3) + ')';
  g.beginPath();
  g.moveTo(ox + nx * 0.2, oy + ny * 0.2); g.lineTo(h.sx + nx * R * 0.85, h.sy + ny * R * 0.85);
  g.lineTo(h.sx - nx * R * 0.85, h.sy - ny * R * 0.85); g.lineTo(ox - nx * 0.2, oy - ny * 0.2); g.closePath(); g.fill();
  const s = lutinSpot();
  if (s !== null) {
    g.globalAlpha = 0.35 + 0.5 * nuit;
    g.drawImage(s, h.sx - R, h.sy - R, R * 2, R * 2);
    g.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ bombes : ombres d'alerte au sol
/**
 * Ombres d'alerte d'un tapis de bombes : un disque sombre et un anneau rouge qui pulse sous chaque bombe qui n'est pas encore
 * tombée, et un trait pointillé le long de la ligne pendant l'alerte (1,5 s). Deux passes groupées, aucune allocation.
 */
export function alerteBombes(g: Ctx, h: Human, time: number, calm: boolean): void {
  const rest = h.bombs ?? 0;
  if (rest <= 0 || h.bx === undefined || h.by === undefined || h.ba === undefined) return;
  const Z = BOSS.zeppelin;
  const c = Math.cos(h.ba), s = Math.sin(h.ba);
  const alerte = (h.al ?? 0) > 0;
  const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(time * (alerte ? 18 : 9));
  const i0 = Z.bombs - rest;
  g.fillStyle = 'rgba(40,6,4,' + (0.22 + 0.16 * pulse).toFixed(3) + ')';
  g.beginPath();
  for (let i = i0; i < Z.bombs; i++) { const px = h.bx + c * Z.bombGap * i, py = h.by + s * Z.bombGap * i; g.moveTo(px + Z.bombRadius * 0.9, py); g.arc(px, py, Z.bombRadius * 0.9, 0, TAU); }
  g.fill();
  g.strokeStyle = 'rgba(255,90,50,' + (0.45 + 0.4 * pulse).toFixed(3) + ')'; g.lineWidth = 0.09;
  g.beginPath();
  for (let i = i0; i < Z.bombs; i++) { const px = h.bx + c * Z.bombGap * i, py = h.by + s * Z.bombGap * i; g.moveTo(px + Z.bombRadius * 0.9, py); g.arc(px, py, Z.bombRadius * 0.9, 0, TAU); }
  g.stroke();
  if (alerte) {
    g.strokeStyle = 'rgba(255,150,90,' + (0.35 + 0.35 * pulse).toFixed(3) + ')'; g.lineWidth = 0.07;
    g.setLineDash([0.4, 0.3]);
    g.beginPath();
    g.moveTo(h.bx - c * 2, h.by - s * 2); g.lineTo(h.bx + c * (Z.bombGap * (Z.bombs - 1) + 2), h.by + s * (Z.bombGap * (Z.bombs - 1) + 2));
    g.stroke();
    g.setLineDash([]);
  }
}

// ------------------------------------------------------------------ parachutiste
/** Voilure d'un parachutiste (x, y : le soldat) : dôme rayé et suspentes ; `ouv` (0 à 1) : ouverture du dôme. */
export function parachute(g: Ctx, x: number, y: number, ouv: number, col: string): void {
  const r = 0.95 * (0.5 + 0.5 * Math.min(1, ouv)), top = y - 1.35;
  g.strokeStyle = 'rgba(20,24,34,0.8)'; g.lineWidth = 0.035;
  g.beginPath();
  g.moveTo(x - r, top + 0.15); g.lineTo(x, y - 0.12); g.moveTo(x + r, top + 0.15); g.lineTo(x, y - 0.12); g.moveTo(x, top + 0.1); g.lineTo(x, y - 0.12);
  g.stroke();
  g.fillStyle = shade(col, 0.15); g.strokeStyle = CONTOUR; g.lineWidth = 0.05;
  g.beginPath(); g.moveTo(x - r, top + 0.15); g.quadraticCurveTo(x, top - r * 1.15, x + r, top + 0.15);
  g.quadraticCurveTo(x + r * 0.5, top + 0.35, x, top + 0.15); g.quadraticCurveTo(x - r * 0.5, top + 0.35, x - r, top + 0.15);
  g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = shade(col, -0.4); g.lineWidth = 0.04;
  g.beginPath(); g.moveTo(x, top + 0.15); g.quadraticCurveTo(x - r * 0.15, top - r * 0.5, x - r * 0.1, top - r * 0.62); g.moveTo(x, top + 0.15); g.quadraticCurveTo(x + r * 0.15, top - r * 0.5, x + r * 0.1, top - r * 0.62); g.stroke();
}

// ------------------------------------------------------------------ chute de l'épave
function lisse(u: number): number { return u * u * (3 - 2 * u); }

/** Cap de l'épave au tic donné : du cap de croisière vers la diagonale de chute (nez en bas), progressivement. */
export function capChute(c: ChuteZep, u: number): number {
  let d = c.ang - c.a0;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return c.a0 + d * lisse(Math.min(1, u * 2.5));
}

/** Ombre de l'épave au sol : elle glisse de sa position décalée (hauteur) jusque sous l'épave au moment de l'impact. */
export function ombreChute(g: Ctx, c: ChuteZep, tick: number, calm: boolean): void {
  const [x, y, u] = posChute(c, tick);
  const dec = 1 - u;
  g.fillStyle = calm ? 'rgba(6,3,10,0.3)' : 'rgba(6,3,10,' + (0.3 + 0.18 * u).toFixed(3) + ')';
  g.beginPath(); g.ellipse(x + 2.2 * dec, y + 3.6 * dec, ZEP_L * (0.95 - 0.1 * u), ZEP_W * (0.9 - 0.1 * u), capChute(c, u), 0, TAU); g.fill();
}

/**
 * Fumée et flammes de l'épave : une traînée de bouffées placées le long de son trajet passé (lues sur la même courbe que la simulation),
 * des flammes sur la coque et des braises. Dessiné par-dessus le lutin. `time` : horloge de l'animation.
 */
export function embrasementChute(g: Ctx, c: ChuteZep, tick: number, time: number, calm: boolean): void {
  const [x, y, u] = posChute(c, tick);
  const cap = capChute(c, u);
  // traînée de fumée : des bouffées de plus en plus vieilles, grosses et pâles
  const N = calm ? 6 : 16;
  for (let k = N; k >= 1; k--) {
    const [px, py] = posChute(c, tick - k * 4);
    const age = k / N;
    const dr = calm ? 0 : Math.sin(time * 2 + k * 1.7) * 0.25;
    g.fillStyle = 'rgba(' + (34 + (age * 60) | 0) + ',' + (30 + (age * 54) | 0) + ',' + (32 + (age * 50) | 0) + ',' + (0.5 * (1 - age * 0.8)).toFixed(3) + ')';
    g.beginPath(); g.arc(px + dr, py - age * 1.2, 0.9 + age * 2.4, 0, TAU); g.fill();
  }
  // flammes le long de la coque (repère local)
  g.save();
  g.translate(x, y); g.rotate(cap);
  const k = FOYERS.length;
  for (let i = 0; i < k; i++) flamme(g, FOYERS[i][0] * 1.6, FOYERS[i][1] * 1.3, 0.85 + 0.25 * (i % 3), calm ? 0 : time, i);
  for (const fx of [-5.8, 5.4]) flamme(g, fx, 0, 1.0, calm ? 0 : time, fx);
  g.restore();
  if (!calm) {
    // braises qui s'envolent
    g.fillStyle = 'rgba(255,170,60,0.9)';
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      const ph = (time * 0.9 + i * 0.173) % 1, a = i * 2.399 + cap;
      const bx = x + Math.cos(a) * (1 + i % 4) - ph * 2.4, by = y + Math.sin(a) * 1.4 - ph * 3.2;
      g.moveTo(bx + 0.07, by); g.arc(bx, by, 0.07 * (1 - ph) + 0.01, 0, TAU);
    }
    g.fill();
  }
}
