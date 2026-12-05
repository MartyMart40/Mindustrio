/**
 * Finitions détaillées des organes pour les lutins en qualité Haute : après la forme de base
 * (drawOrgan), une couche de membranes dégradées, de petites veines et de reflets humides.
 * Appelé seulement à la fabrication d'une planche de lutins (jamais à chaque image), donc sans souci
 * de coût à l'écran. Ne couvre que les organes animés d'origine : les autres (Ruche ailée, Cocon
 * royal, Terrier, Essaimeur...) gardent leur dessin.
 */
import { shade } from './shapes';
import type { ModeCouleurs } from './couleurs';
import { teinter as tc, teinterRgba as ra, teinterEtre as te } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Types dont le lutin reçoit les finitions détaillées. */
const DETAILLES = new Set(['mycelium', 'nodule', 'epine', 'digesteur', 'couveuse', 'glande', 'matrice', 'poche', 'spawner']);

/** Vrai si ce type a une version détaillée de son lutin. */
export function aDetail(type: string): boolean { return DETAILLES.has(type); }

/** Force des reflets et veines : plus marquée en contraste élevé pour rester lisible. */
export function forceDetail(mode: ModeCouleurs): number { return mode === 'contraste' ? 1.4 : 1; }

function ellipse(g: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU);
}

/** Membrane : ombre sombre sur le bord qui laisse le centre intact, donne du volume. */
function membrane(g: Ctx, x: number, y: number, rx: number, ry: number, fort: number, teinte = '20,4,24'): void {
  const gr = g.createRadialGradient(x - rx * 0.3, y - ry * 0.35, Math.min(rx, ry) * 0.1, x, y, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, `rgba(255,255,255,${0.3 * fort})`);
  gr.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  gr.addColorStop(0.85, `rgba(${teinte},${0.2 * fort})`);
  gr.addColorStop(1, `rgba(${teinte},${0.4 * fort})`);
  g.fillStyle = gr;
  ellipse(g, x, y, rx, ry); g.fill();
  // liseré de lumière transmise sur le bord bas, comme une peau fine éclairée par derrière
  g.strokeStyle = ra(255,235,245,0.28 * fort); g.lineWidth = Math.min(rx, ry) * 0.07;
  g.beginPath(); g.ellipse(x, y, rx * 0.92, ry * 0.92, 0, 0.35, Math.PI - 0.35); g.stroke();
}

/** Reflet humide : tache claire en haut à gauche qui s'efface, et un petit point brillant. */
function reflet(g: Ctx, x: number, y: number, rx: number, ry: number, fort: number, rot = -0.6): void {
  const gr = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
  gr.addColorStop(0, `rgba(255,255,255,${0.75 * fort})`);
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  ellipse(g, x, y, rx, ry, rot); g.fill();
  g.fillStyle = `rgba(255,255,255,${Math.min(1, 0.9 * fort)})`;
  g.beginPath(); g.arc(x - rx * 0.35, y - ry * 0.25, Math.max(0.012, rx * 0.16), 0, TAU); g.fill();
}

/** Petites veines : courbes fines qui partent d'un centre vers un rayon, de la couleur sombre donnée. */
function veines(g: Ctx, x: number, y: number, n: number, r0: number, r1: number, a0: number, coul: string, larg: number): void {
  g.strokeStyle = coul; g.lineWidth = larg; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * TAU) / n, ca = Math.cos(a), sa = Math.sin(a), b = (i % 2 ? 1 : -1) * 0.35;
    g.moveTo(x + ca * r0, y + sa * r0);
    g.quadraticCurveTo(x + ca * (r0 + r1) * 0.5 - sa * b * (r1 - r0), y + sa * (r0 + r1) * 0.5 + ca * b * (r1 - r0), x + ca * r1, y + sa * r1);
    // petite ramification
    const m = r0 + (r1 - r0) * 0.55;
    g.moveTo(x + ca * m, y + sa * m);
    g.lineTo(x + Math.cos(a + 0.5) * (m + (r1 - r0) * 0.3), y + Math.sin(a + 0.5) * (m + (r1 - r0) * 0.3));
  }
  g.stroke();
}

/** Dessine les finitions de l'organe `type` (centre x, y ; unité u = une tuile) par-dessus sa forme de base. */
export function drawFinition(g: Ctx, type: string, x: number, y: number, u: number, t: number, col: string, mode: ModeCouleurs): void {
  col = te(col);
  const f = forceDetail(mode);
  g.save();
  g.translate(x, y); g.scale(u, u);
  g.lineCap = 'round';
  switch (type) {
    case 'mycelium': {
      // halo de spores au sol, chapeaux luisants, spores qui flottent
      const gr = g.createRadialGradient(0, 0.05, 0.05, 0, 0.05, 0.62);
      gr.addColorStop(0, `rgba(255,255,255,${0.1 * f})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0.05, 0.62, 0, TAU); g.fill();
      for (const [cx, cy, k] of [[-0.17, 0.08, 0.8], [0.18, 0.1, 0.72], [0, -0.1, 1.05]] as const) {
        const hy = cy - 0.03 * k;
        g.fillStyle = `rgba(30,6,30,${0.28 * f})`;
        g.beginPath(); g.ellipse(cx, hy, 0.19 * k, 0.13 * k, 0, 0.15, Math.PI - 0.15); g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.35 * f})`; g.lineWidth = 0.018;
        g.beginPath(); g.ellipse(cx, hy, 0.15 * k, 0.095 * k, 0, Math.PI * 1.1, Math.PI * 1.75); g.stroke();
        g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.014;
        for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * 0.05 * k, hy + 0.01); g.lineTo(cx + i * 0.07 * k, hy + 0.045 * k); g.stroke(); }
        reflet(g, cx - 0.05 * k, hy - 0.05 * k, 0.07 * k, 0.035 * k, f, -0.3);
      }
      for (let i = 0; i < 5; i++) {
        const ph = (t * 2.1 / TAU + i / 5) % 1;
        g.fillStyle = `rgba(255,245,200,${(1 - ph) * 0.8 * f})`;
        g.beginPath(); g.arc(Math.sin(i * 2.3) * 0.3 + Math.sin(ph * TAU) * 0.03, 0.1 - ph * 0.5, 0.02 + (1 - ph) * 0.012, 0, TAU); g.fill();
      }
      break;
    }
    case 'nodule': {
      // petit cerveau luisant : membrane, veines pulsantes, reflet
      membrane(g, 0, 0, 0.41, 0.41, f);
      const p = 0.5 + Math.sin(t * 3.4) * 0.5;
      veines(g, 0, 0, 5, 0.05, 0.34, 0.5, ra(255,190,235,(0.4 + 0.35 * p) * f), 0.016);
      reflet(g, -0.13, -0.15, 0.13, 0.07, f);
      break;
    }
    case 'epine': {
      // pointes : arête claire du côté du reflet, gouttelette humide au bout, membrane à la base
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 5 + Math.sin(t * 1.6 + i * 2) * 0.06;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.strokeStyle = `rgba(255,255,255,${0.42 * f})`; g.lineWidth = 0.02;
        g.beginPath(); g.moveTo(ca * 0.17 - sa * 0.05, sa * 0.17 + ca * 0.05); g.lineTo(ca * 0.46, sa * 0.46); g.stroke();
        g.strokeStyle = shade(col, -0.5); g.lineWidth = 0.016;
        g.beginPath(); g.moveTo(ca * 0.17 + sa * 0.05, sa * 0.17 - ca * 0.05); g.lineTo(ca * 0.44, sa * 0.44); g.stroke();
        g.fillStyle = `rgba(255,255,255,${0.85 * f})`;
        g.beginPath(); g.arc(ca * 0.43, sa * 0.43, 0.018, 0, TAU); g.fill();
      }
      membrane(g, 0, 0, 0.3, 0.3, f);
      veines(g, 0, 0, 4, 0.1, 0.27, 0.3, ra(255,160,210,0.5 * f), 0.018);
      break;
    }
    case 'digesteur': {
      // estomac : paroi translucide, acide qui bouillonne, bulles qui montent
      membrane(g, 0, 0, 0.44, 0.38, f);
      const gr = g.createRadialGradient(0, 0.02, 0.01, 0, 0, 0.2);
      gr.addColorStop(0, shade(col, 0.55)); gr.addColorStop(0.5, shade(col, 0.1)); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.55 * f; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.2, 0, TAU); g.fill(); g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const ph = (t * 3 / TAU + i / 4) % 1;
        g.strokeStyle = `rgba(255,255,255,${(1 - ph) * 0.7 * f})`; g.lineWidth = 0.012;
        g.beginPath(); g.arc(Math.sin(i * 1.9) * 0.1, 0.12 - ph * 0.24, 0.016 + 0.014 * ((i * 3) % 3) / 2, 0, TAU); g.stroke();
      }
      veines(g, 0, 0, 6, 0.24, 0.4, 0.2, ra(60,10,40,0.5 * f), 0.018);
      reflet(g, -0.17, -0.17, 0.12, 0.055, f);
      break;
    }
    case 'couveuse': {
      // nid sombre à la paroi veinée, oeufs translucides avec un embryon qui bouge
      membrane(g, 0, 0, 0.44, 0.44, f, '10,0,20');
      veines(g, 0, 0, 7, 0.34, 0.43, 0.1, ra(220,140,250,0.55 * f), 0.018);
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const ex = Math.cos(a) * 0.19, ey = Math.sin(a) * 0.19;
        const r = 0.17 + Math.sin(t * 2 + i * 2.1) * 0.012;
        membrane(g, ex, ey, r, r, f, '30,0,40');
        g.fillStyle = shade(col, -0.45);
        g.beginPath(); g.ellipse(ex + 0.02, ey + 0.035, 0.05, 0.035 + Math.sin(t * 2 * 2 + i) * 0.008, 0.5, 0, TAU); g.fill();
        reflet(g, ex - 0.06, ey - 0.07, 0.06, 0.03, f);
      }
      break;
    }
    case 'glande': {
      // trois vésicules translucides reliées au noyau par des canaux fins
      g.strokeStyle = ra(255,220,240,0.4 * f); g.lineWidth = 0.018;
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        g.beginPath(); g.moveTo(Math.cos(a) * 0.08, Math.sin(a) * 0.08); g.lineTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2); g.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 3;
        const ex = Math.cos(a) * 0.24, ey = Math.sin(a) * 0.24;
        const r = 0.185 + Math.sin(t * 2.6 + i * 2.1) * 0.014;
        membrane(g, ex, ey, r, r, f, '40,0,30');
        veines(g, ex, ey, 3, 0.03, r * 0.8, a + 1, `rgba(255,255,255,${0.4 * f})`, 0.015);
        reflet(g, ex - 0.07, ey - 0.08, 0.065, 0.032, f);
      }
      g.fillStyle = `rgba(255,255,255,${0.8 * f})`;
      g.beginPath(); g.arc(-0.02, -0.025, 0.025, 0, TAU); g.fill();
      break;
    }
    case 'matrice': {
      // cocon : fils de chitine, ombre cylindrique, fente qui rayonne
      const gr = g.createLinearGradient(-0.3, 0, 0.3, 0);
      gr.addColorStop(0, `rgba(10,0,20,${0.4 * f})`); gr.addColorStop(0.4, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, `rgba(10,0,20,${0.5 * f})`);
      g.fillStyle = gr; ellipse(g, 0, 0, 0.3, 0.4); g.fill();
      g.strokeStyle = `rgba(240,215,170,${0.3 * f})`; g.lineWidth = 0.012;
      for (const k of [-0.3, -0.1, 0.1, 0.3]) {
        const w = Math.sqrt(Math.max(0, 1 - (k / 0.4) * (k / 0.4))) * 0.3;
        g.beginPath(); g.moveTo(-w, k + 0.03); g.quadraticCurveTo(0, k - 0.04, w, k + 0.03); g.stroke();
      }
      const p = 0.55 + Math.sin(t * 1.8) * 0.35;
      const h = g.createRadialGradient(0, -0.02, 0.01, 0, -0.02, 0.2);
      h.addColorStop(0, ra(255,190,255,0.5 * p * f)); h.addColorStop(1, tc('rgba(255,170,250,0)'));
      g.fillStyle = h; g.beginPath(); g.arc(0, -0.02, 0.2, 0, TAU); g.fill();
      reflet(g, -0.12, -0.2, 0.07, 0.035, f);
      break;
    }
    case 'poche': {
      // sac de chair : membrane tendue, réseau de veines, liquide qui ondule, reflet
      const br = 1 + Math.sin(t * 1.4) * 0.035;
      membrane(g, -0.015, 0, 0.37 * br, 0.34 * br, f, '60,0,20');
      veines(g, 0, 0, 5, 0.07, 0.32, 0.4, ra(80,6,36,0.55 * f), 0.02);
      g.strokeStyle = `rgba(255,255,255,${0.22 * f})`; g.lineWidth = 0.014;
      g.beginPath();
      for (let i = 0; i <= 8; i++) { const xx = -0.25 + i * 0.0625; const yy = 0.1 + Math.sin(i * 1.3 + t * 1.4 * 2) * 0.012; if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); }
      g.stroke();
      reflet(g, -0.13, -0.14, 0.12, 0.06, f);
      break;
    }
    case 'spawner': {
      // bulbe visqueux : dégradé de matière, gouttes de glue qui perlent
      membrane(g, 0, -0.02, 0.28, 0.28, f, '10,40,20');
      veines(g, 0, -0.02, 5, 0.05, 0.24, 0.2, `rgba(255,255,255,${0.4 * f})`, 0.015);
      for (let i = 0; i < 3; i++) {
        const ph = (t * 2.4 / TAU + i / 3) % 1;
        g.fillStyle = `rgba(255,255,255,${(1 - ph) * 0.5 * f})`;
        g.beginPath(); g.ellipse(-0.14 + i * 0.14, 0.17 + ph * 0.1, 0.014, 0.022, 0, 0, TAU); g.fill();
      }
      reflet(g, -0.09, -0.12, 0.09, 0.045, f);
      break;
    }
    default: break;
  }
  g.restore();
}
