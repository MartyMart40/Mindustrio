/**
 * Lutins des traces de bataille : chaque forme est dessinée une seule fois sur un petit canvas hors
 * écran (repère [-1, 1] sur les deux axes, orientée vers l'est), puis posée par le renderer avec une
 * seule copie d'image. La couleur vient du résolveur (modes de couleurs, teinte de la colonie) et fait
 * partie de la clé du cache : un changement de mode ou de teinte change le `stamp`, donc les lutins.
 */
import type { KindTrace } from './traces';

export interface ResolveurCouleurs {
  /** couleur d'une bibitte (teinte de colonie et mode de couleurs appliqués) */
  ami(id: string): string;
  /** couleur d'un humain (mode de couleurs appliqué) */
  ennemi(id: string): string;
  venin(): string;
  seve(): string;
}

const TAU = Math.PI * 2;
const MAX_LUTINS = 140;

function h01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

type Dessin = (g: CanvasRenderingContext2D, v: number, id: string, c: ResolveurCouleurs) => void;

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU);
}

/** Tache irrégulière : rayon perturbé par un hachage, courbe lissée. */
function tache(g: CanvasRenderingContext2D, r: number, v: number, n: number, bruit: number, sx = 1, sy = 1): void {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, rr = r * (1 - bruit + bruit * 2 * h01(v * 17 + i, n));
    pts.push(Math.cos(a) * rr * sx, Math.sin(a) * rr * sy);
  }
  g.beginPath();
  const mx = (pts[(n - 1) * 2] + pts[0]) / 2, my = (pts[(n - 1) * 2 + 1] + pts[1]) / 2;
  g.moveTo(mx, my);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[j * 2]) / 2, (pts[i * 2 + 1] + pts[j * 2 + 1]) / 2);
  }
  g.closePath();
}

/** Voile terne sur ce qui est déjà dessiné : un cadavre ne doit pas se confondre avec une unité vivante. */
function fane(g: CanvasRenderingContext2D): void {
  g.save(); g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(28,20,26,0.42)'; g.fillRect(-1, -1, 2, 2);
  g.restore();
}

const DESSINS: Record<KindTrace, Dessin> = {
  // humain couché sur le dos ou le côté, tête vers l'est
  cadavreH(g, v, id, c) {
    const col = c.ennemi(id), s = v === 1 ? -1 : 1;
    g.fillStyle = 'rgba(30,0,10,0.32)'; ellipse(g, -0.05, 0.05, 0.62, 0.3); g.fill();
    g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = 0.13;
    g.beginPath(); g.moveTo(-0.3, 0.07 * s); g.lineTo(-0.72, 0.2 * s + (v - 1) * 0.04); g.moveTo(-0.3, -0.07 * s); g.lineTo(-0.7, -0.1 * s); g.stroke();
    g.beginPath(); g.moveTo(0.15, 0.16 * s); g.lineTo(0.5, 0.42 * s); g.moveTo(0.18, -0.15 * s); g.lineTo(0.2 + v * 0.1, -0.5 * s); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.06;
    g.beginPath(); g.moveTo(-0.3, 0.07 * s); g.lineTo(-0.72, 0.2 * s + (v - 1) * 0.04); g.moveTo(0.15, 0.16 * s); g.lineTo(0.5, 0.42 * s); g.stroke();
    g.fillStyle = col; ellipse(g, -0.02, 0, 0.4, 0.22); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.28)'; ellipse(g, -0.1, 0.07 * s, 0.3, 0.1); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(0.44, 0.02 * s, 0.15, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.arc(0.46, -0.03 * s, 0.07, 0, TAU); g.fill();
    g.fillStyle = 'rgba(70,0,20,0.4)'; ellipse(g, 0.05, 0.1 * s, 0.16, 0.08, 0.4); g.fill();
    fane(g);
  },
  // carapace vide : coque évidée, pattes recroquevillées
  cadavreB(g, v, id, c) {
    const col = c.ami(id);
    g.fillStyle = 'rgba(10,0,16,0.3)'; ellipse(g, 0, 0.06, 0.78, 0.5); g.fill();
    g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = 0.07;
    for (let i = 0; i < 3; i++) {
      const x = -0.35 + i * 0.3;
      for (const s of [1, -1]) {
        g.beginPath(); g.moveTo(x, 0.3 * s); g.quadraticCurveTo(x + 0.12, 0.62 * s, x - 0.1 + (v - 1) * 0.06, 0.55 * s); g.stroke();
      }
    }
    g.fillStyle = col; ellipse(g, 0, 0, 0.7, 0.45); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.05; ellipse(g, 0, 0, 0.7, 0.45); g.stroke();
    g.fillStyle = 'rgba(12,4,16,0.72)'; ellipse(g, 0.02, 0.02 * (v - 1), 0.5, 0.29, 0.06 * (v - 1)); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 0.035;
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 0.25, -0.22); g.lineTo(i * 0.25 + 0.04, 0.22); g.stroke(); }
    g.fillStyle = col; g.beginPath(); g.arc(0.66, 0, 0.19, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.04; g.stroke();
    g.fillStyle = 'rgba(12,4,16,0.7)'; g.beginPath(); g.arc(0.71, 0.07, 0.05, 0, TAU); g.arc(0.71, -0.07, 0.05, 0, TAU); g.fill();
    fane(g);
  },
  // aile arrachée : membrane claire, nervures, bord déchiré
  aile(g, v, id, c) {
    const col = c.ami(id);
    g.save(); g.rotate(v * 0.5);
    g.fillStyle = 'rgba(225,245,255,0.45)'; g.strokeStyle = col; g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(-0.7, 0); g.bezierCurveTo(-0.3, -0.5, 0.4, -0.45, 0.78, -0.1); g.lineTo(0.55, 0.02); g.lineTo(0.6, 0.1); g.lineTo(0.3, 0.12); g.bezierCurveTo(0.1, 0.25, -0.4, 0.2, -0.7, 0); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.025;
    g.beginPath(); g.moveTo(-0.65, 0); g.lineTo(0.7, -0.1); g.moveTo(-0.4, -0.05); g.lineTo(0.2, -0.38); g.moveTo(-0.3, 0.02); g.lineTo(0.35, -0.22); g.stroke();
    g.restore();
  },
  flaque(g, v, _id, c) {
    const venin = c.venin();
    tache(g, 0.72, v, 9, 0.28, 1, 0.86);
    g.fillStyle = 'rgba(15,35,10,0.5)'; g.fill();
    g.save(); g.clip();
    g.fillStyle = venin; g.globalAlpha = 0.7; g.fillRect(-1, -1, 2, 2);
    g.globalAlpha = 0.45; g.fillStyle = 'rgba(0,0,0,0.5)'; ellipse(g, -0.05, 0.05, 0.3, 0.22); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.035; tache(g, 0.72, v, 9, 0.28, 1, 0.86); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(-0.25, -0.22, 0.07, 0, TAU); g.arc(0.2, 0.12, 0.045, 0, TAU); g.fill();
    g.fillStyle = venin; g.globalAlpha = 0.8;
    for (let i = 0; i < 3; i++) { const a = h01(v, i) * TAU; g.beginPath(); g.arc(Math.cos(a) * 0.86, Math.sin(a) * 0.8, 0.045 + 0.03 * h01(i, v), 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  },
  crater(g, v) {
    const gr = g.createRadialGradient(0, 0, 0.05, 0, 0, 0.95);
    gr.addColorStop(0, 'rgba(8,5,4,0.92)'); gr.addColorStop(0.55, 'rgba(26,18,13,0.75)'); gr.addColorStop(0.85, 'rgba(40,28,20,0.3)'); gr.addColorStop(1, 'rgba(40,28,20,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.95, 0, TAU); g.fill();
    g.lineCap = 'round'; g.strokeStyle = 'rgba(14,8,6,0.5)'; g.lineWidth = 0.035;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + h01(v, i) * 0.4, r0 = 0.6 + 0.1 * h01(i, 3), r1 = 0.82 + 0.15 * h01(i, v + 5);
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
    }
    g.strokeStyle = 'rgba(150,115,80,0.55)'; g.lineWidth = 0.06;
    tache(g, 0.62, v + 3, 12, 0.1); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.04;
    tache(g, 0.5, v + 4, 10, 0.1, 1, 0.92); g.stroke();
    g.fillStyle = 'rgba(95,70,50,0.7)';
    for (let i = 0; i < 6; i++) { const a = h01(v, i + 9) * TAU, r = 0.7 + 0.2 * h01(i, 11); g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 0.04 + 0.035 * h01(i, 5), 0, TAU); g.fill(); }
  },
  brulure(g, v) {
    const gr = g.createRadialGradient(0, 0, 0.05, 0, 0, 0.9);
    gr.addColorStop(0, 'rgba(8,5,5,0.95)'); gr.addColorStop(0.6, 'rgba(20,12,10,0.7)'); gr.addColorStop(1, 'rgba(22,14,12,0)');
    g.fillStyle = gr; tache(g, 0.95, v, 10, 0.2); g.fill();
    g.fillStyle = 'rgba(255,120,30,0.5)';
    for (let i = 0; i < 5; i++) { const a = h01(v, i) * TAU, r = 0.45 * h01(i, v + 2); g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 0.04 + 0.03 * h01(i, 8), 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,200,90,0.45)';
    for (let i = 0; i < 3; i++) { const a = h01(v + 4, i) * TAU, r = 0.3 * h01(i, v + 6); g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 0.025, 0, TAU); g.fill(); }
  },
  seve(g, v, _id, c) {
    tache(g, 0.7, v + 1, 8, 0.3, 1, 0.8);
    g.fillStyle = c.seve(); g.globalAlpha = 0.8; g.fill();
    g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.035; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(-0.2, -0.18, 0.08, 0, TAU); g.fill();
    g.fillStyle = c.seve(); g.globalAlpha = 0.85;
    for (let i = 0; i < 4; i++) { const a = h01(v, i + 1) * TAU; g.beginPath(); g.arc(Math.cos(a) * 0.86, Math.sin(a) * 0.78, 0.04 + 0.03 * h01(i, v), 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  },
  // débris de bastion, d'avant-poste ou de machine volante : plaques tordues sur une tache de suie
  debris(g, v) {
    const gr = g.createRadialGradient(0, 0, 0.05, 0, 0, 0.95);
    gr.addColorStop(0, 'rgba(12,10,12,0.6)'); gr.addColorStop(1, 'rgba(12,10,12,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.95, 0, TAU); g.fill();
    const cols = ['#5b6a88', '#3d4863', '#7b869e', '#2a3148'];
    for (let i = 0; i < 9; i++) {
      const a = h01(v * 31 + i, 1) * TAU, r = 0.62 * Math.sqrt(h01(i, v + 3));
      g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(h01(i, v + 7) * TAU);
      const w = 0.1 + 0.16 * h01(i, 13), hh = 0.06 + 0.09 * h01(i, 17);
      g.fillStyle = cols[i % 4]; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.025;
      g.beginPath(); g.moveTo(-w, -hh); g.lineTo(w, -hh * 0.7); g.lineTo(w * 0.8, hh); g.lineTo(-w, hh * 0.8); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.fillStyle = 'rgba(255,150,50,0.35)'; g.beginPath(); g.arc(0.1 * (v - 1), 0.08, 0.05, 0, TAU); g.fill();
  },
};

/** Taille du canvas selon le type : les grandes taches douces se contentent de moins de pixels. */
const PIXELS: Partial<Record<KindTrace, number>> = { crater: 96, brulure: 80, debris: 96, flaque: 80, seve: 64, aile: 64 };

export class LutinsTraces {
  private cache = new Map<string, HTMLCanvasElement | null>();

  obtenir(kind: KindTrace, variant: number, id: string, stamp: string, coul: ResolveurCouleurs): HTMLCanvasElement | null {
    // seules les formes teintées par l'identité portent l'id dans la clé
    const porteId = kind === 'cadavreH' || kind === 'cadavreB' || kind === 'aile';
    const cle = kind + '|' + variant + '|' + (porteId ? id : '') + '|' + stamp;
    let s = this.cache.get(cle);
    if (s !== undefined) return s;
    if (this.cache.size >= MAX_LUTINS) this.cache.clear();
    s = null;
    if (typeof document !== 'undefined') {
      const N = PIXELS[kind] ?? 72;
      const cv = document.createElement('canvas');
      cv.width = N; cv.height = N;
      const g = cv.getContext('2d');
      if (g) {
        g.translate(N / 2, N / 2); g.scale(N / 2, N / 2);
        try { DESSINS[kind](g, variant, id, coul); s = cv; } catch { s = null; }
      }
    }
    this.cache.set(cle, s);
    return s;
  }
}
