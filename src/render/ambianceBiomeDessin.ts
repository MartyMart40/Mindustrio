/**
 * Ambiances de biome du ciel, partie dessin : ciel orangé, pluie de cendres et braises des Terres de cendres, givre et
 * poudrerie de la banquise, brume au ras de l'eau et libellules du marais, poussière et boules d'herbe sèche de la
 * steppe. Dessinées dans le calque d'ambiance du ciel (ambianceCiel.ts, demi-résolution), donc sans voile de nuit par-dessus.
 *
 * Coût : lutins pré-rendus (un par style), tampons préalloués, aucune allocation par image ; les positions viennent
 * de ambianceBiomeMath.ts (sans état, hachage). La logique (intensités, trajectoires) y est testée.
 */
import type { Camera } from './camera';
import type { Style } from './style';
import { hash01 } from './ambianceCielMath';
import {
  BRAISES_MAX, BRINS_MAX, CENDRES_MAX, LIBELLULES_MAX, NAPPES_MAX, POUDRE_MAX,
  braiseEn, brinEn, cendreEn, deriveVent, libelluleEn, modPos, nappeEn, rafaleVent,
} from './ambianceBiomeMath';
import type { EtatBiome } from './ambianceBiomeMath';

const TAU = Math.PI * 2;
/** taille du lutin de givre (étiré sur l'écran) */
const FW = 1024, FH = 576;

function creer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? [c, g] : null;
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

/** Couleurs par style. Encre : traits et taches d'encre sépia, sans lumière colorée. */
interface Coul {
  ciel: string; cendre: string; cendre2: string; braise: string; givre: string; givre2: string; brume: string;
  libelle: string; aile: string; poussiere: string; brin: string;
  /** part de l'intensité de la teinte du ciel et des nappes dans ce style */
  teinte: number;
}
const COUL: Record<Style, Coul> = {
  classique: {
    ciel: '#ff8a3c', cendre: '#b4aaac', cendre2: '#7c7076', braise: '#ff9a40', givre: '#eaf6ff', givre2: '#9cc8f0', brume: '#a9c2ae',
    libelle: '#2fd6c0', aile: '#eafcff', poussiere: '#f2d49a', brin: '#5e3f1e', teinte: 1,
  },
  neon: {
    ciel: '#ff3ad2', cendre: '#d2b4ff', cendre2: '#8a6cff', braise: '#ff3ad2', givre: '#18ffd6', givre2: '#7a8cff', brume: '#2cffd0',
    libelle: '#42ffd8', aile: '#c4fff4', poussiere: '#ff9be0', brin: '#ffe14a', teinte: 0.9,
  },
  encre: {
    ciel: '#a8986c', cendre: '#4a3b2c', cendre2: '#3a2c1e', braise: '#3a2c1e', givre: '#4a3b2c', givre2: '#4a3b2c', brume: '#a8986c',
    libelle: '#3a2c1e', aile: '#4a3b2c', poussiere: '#a8986c', brin: '#4a3b2c', teinte: 0.5,
  },
};

interface Lutins {
  /** voile vertical orangé (4 x 128) */
  ciel: HTMLCanvasElement;
  /** givre : vignette cristalline aux bords de l'écran */
  givre: HTMLCanvasElement;
  /** nappes molles : brume du marais, poussière de la steppe */
  brume: HTMLCanvasElement;
  poussiere: HTMLCanvasElement;
  /** traînée de neige poussée (tête à droite) */
  trainee: HTMLCanvasElement;
  /** halo de braise */
  braise: HTMLCanvasElement;
}

function nappe(col: string): HTMLCanvasElement | null {
  const r = creer(256, 96);
  if (!r) return null;
  const g = r[1];
  g.translate(128, 48); g.scale(1, 0.375);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 128);
  gr.addColorStop(0, rgba(col, 0.95)); gr.addColorStop(0.5, rgba(col, 0.5)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(-128, -128, 256, 256);
  return r[0];
}

/** Un cristal de givre : une branche qui se divise deux fois, à partir de (x, y) dans la direction `a`. */
function cristal(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, prof: number): void {
  const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
  g.moveTo(x, y); g.lineTo(x2, y2);
  if (prof <= 0 || len < 4) return;
  const mx = x + Math.cos(a) * len * 0.55, my = y + Math.sin(a) * len * 0.55;
  cristal(g, mx, my, a + 0.95, len * 0.5, prof - 1);
  cristal(g, mx, my, a - 0.95, len * 0.5, prof - 1);
  cristal(g, x2, y2, a, len * 0.35, prof - 1);
}

function fabriquer(style: Style): Lutins | null {
  const c = COUL[style];
  let r = creer(4, 128);
  if (!r) return null;
  const ciel = r[0];
  {
    const g = r[1];
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, rgba(c.ciel, 0.62)); gr.addColorStop(0.45, rgba(c.ciel, 0.2)); gr.addColorStop(1, rgba(c.ciel, 0.34));
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  }
  r = creer(FW, FH);
  if (!r) return null;
  const givre = r[0];
  {
    const g = r[1];
    if (style !== 'encre') {
      // buée blanche et bleutée qui monte des bords
      g.save();
      g.translate(FW / 2, FH / 2); g.scale(1, FH / FW);
      const gr = g.createRadialGradient(0, 0, 400, 0, 0, 600);
      gr.addColorStop(0, rgba(c.givre2, 0)); gr.addColorStop(0.55, rgba(c.givre2, 0.22)); gr.addColorStop(1, rgba(c.givre, 0.62));
      g.fillStyle = gr; g.fillRect(-FW / 2, -FW / 2, FW, FW);
      g.restore();
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const per = 2 * (FW + FH);
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = rgba(pass === 0 ? c.givre2 : c.givre, pass === 0 ? 0.5 : 0.9);
      g.lineWidth = pass === 0 ? 4 : 1.8;
      g.beginPath();
      for (let i = 0; i < 260; i++) {
        const u = hash01(i * 5 + 1) * per;
        let x: number, y: number, n: number;
        if (u < FW) { x = u; y = 0; n = Math.PI / 2; } else if (u < FW + FH) { x = FW; y = u - FW; n = Math.PI; } else if (u < 2 * FW + FH) { x = 2 * FW + FH - u; y = FH; n = -Math.PI / 2; } else { x = 0; y = per - u; n = 0; }
        // les cristaux sont plus longs dans les coins et plus courts au milieu des côtés
        const a = n + (hash01(i * 5 + 2) - 0.5) * 0.9;
        const dc = Math.min(Math.min(x, FW - x) / FW, Math.min(y, FH - y) / FH);
        const len = 12 + 40 * hash01(i * 5 + 3) * (1.1 - Math.min(0.8, dc * 3));
        cristal(g, x, y, a, len, pass === 0 ? 1 : 2);
      }
      g.stroke();
    }
  }
  const brume = nappe(c.brume), poussiere = nappe(c.poussiere);
  if (!brume || !poussiere) return null;
  r = creer(160, 12);
  if (!r) return null;
  const trainee = r[0];
  {
    const g = r[1];
    const gr = g.createLinearGradient(0, 0, 160, 0);
    const col = style === 'encre' ? '#4a3b2c' : style === 'neon' ? '#bff6ff' : '#ffffff';
    gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.8, rgba(col, 0.6)); gr.addColorStop(1, rgba(col, 0.15));
    g.fillStyle = gr; g.fillRect(0, 0, 160, 12);
    g.globalCompositeOperation = 'destination-in';
    const gv = g.createLinearGradient(0, 0, 0, 12);
    gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(0.5, 'rgba(0,0,0,1)'); gv.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gv; g.fillRect(0, 0, 160, 12);
  }
  r = creer(24, 24);
  if (!r) return null;
  const braise = r[0];
  {
    const g = r[1];
    const gr = g.createRadialGradient(12, 12, 0, 12, 12, 12);
    gr.addColorStop(0, rgba(c.braise, 1)); gr.addColorStop(0.3, rgba(c.braise, 0.5)); gr.addColorStop(1, rgba(c.braise, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 24, 24);
  }
  return { ciel, givre, brume, poussiere, trainee, braise };
}

/** Points d'eau relevés autour de la vue (coordonnées monde, en tuiles), prêtés par AmbianceCiel. */
export interface PointsEau { x: Float32Array; y: Float32Array; n: number }

export class AmbianceBiome {
  private lutins = new Map<Style, Lutins>();
  private tmp = new Float32Array(4);
  private tmp2 = new Float32Array(4);
  /** position écran et cap des libellules de l'image (tampons préalloués) */
  private lx = new Float32Array(LIBELLULES_MAX);
  private ly = new Float32Array(LIBELLULES_MAX);
  private lcap = new Float32Array(LIBELLULES_MAX);

  private lutinsDe(s: Style): Lutins | null {
    let l = this.lutins.get(s);
    if (l) return l;
    l = fabriquer(s) ?? undefined;
    if (l) this.lutins.set(s, l);
    return l ?? null;
  }

  /**
   * Dessine les ambiances de biome. `g` est déjà à l'échelle du calque (coordonnées en pixels CSS, w x h). `t` : temps
   * d'animation en secondes (figé en Effets réduits : `fige` coupe alors toute particule, seuls la teinte, le givre et
   * les nappes restent, immobiles).
   */
  dessiner(g: CanvasRenderingContext2D, cam: Camera, w: number, h: number, t: number, style: Style, s: EtatBiome, fige: boolean, eau: PointsEau): void {
    const L = this.lutinsDe(style);
    if (L === null) return;
    const c = COUL[style];
    // Terres de cendres : un ciel orangé sur tout l'écran
    if (s.cielCendres > 0.01) {
      g.globalAlpha = Math.min(1, s.cielCendres) * 0.3 * c.teinte;
      g.drawImage(L.ciel, 0, 0, w, h);
    }
    if (s.poussiere > 0.01) this.poussiere(g, L, w, h, t, s.poussiere, c, fige);
    if (s.brumeMarais > 0.01) this.brumeMarais(g, L, cam, w, h, t, s.brumeMarais, eau, fige, style);
    if (s.pluieCendres > 0.01 && !fige) this.cendres(g, L, w, h, t, s, c, style);
    if (s.brins > 0.01 && !fige) this.brins(g, cam, w, h, t, s.brins, c);
    if (s.libellules > 0.01 && !fige && eau.n > 0) this.libellules(g, cam, w, h, t, s.libellules, eau, c);
    if (s.poudrerie > 0.01 && !fige) this.poudrerie(g, L, w, h, t, s.poudrerie);
    if (s.givre > 0.01) {
      g.globalAlpha = Math.min(1, s.givre) * (fige ? 0.9 : 0.9 + 0.1 * Math.sin(t * 0.4));
      g.drawImage(L.givre, 0, 0, w, h);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** Nappes de poussière dorée poussées par le vent (plus vite aux coups de vent). */
  private poussiere(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number, c: Coul, fige: boolean): void {
    const o = this.tmp;
    const tt = fige ? 3.7 : t;
    for (let i = 0; i < NAPPES_MAX; i++) {
      nappeEn(i, tt, w, h, 38, 0.05, 400, o);
      g.globalAlpha = Math.min(0.8, f * 0.8 * c.teinte * (0.75 + 0.25 * Math.sin(tt * 0.3 + i)));
      g.drawImage(L.poussiere, o[0], o[1] - o[3] / 2, o[2], o[3]);
    }
    if (fige) return;
    // coup de vent : une grande traînée de poussière qui traverse
    const r = rafaleVent(t);
    if (r > 0.15) {
      for (let i = 0; i < 3; i++) {
        const lw = w * (0.5 + 0.3 * hash01(i + 450));
        const x = modPos(hash01(i + 460) * (w + lw) + deriveVent(t, 150) * (0.7 + 0.5 * hash01(i + 470)), w + lw) - lw;
        g.globalAlpha = Math.min(0.65, f * r * 0.55 * c.teinte);
        g.drawImage(L.poussiere, x, h * (0.15 + 0.3 * i) - lw * 0.1, lw, lw * 0.22);
      }
    }
  }

  /** Brume au ras de l'eau : une nappe plate sur chaque point d'eau visible, plus quelques nappes lentes en bas de l'écran. */
  private brumeMarais(g: CanvasRenderingContext2D, L: Lutins, cam: Camera, w: number, h: number, t: number, f: number, eau: PointsEau, fige: boolean, style: Style): void {
    const tt = fige ? 3.7 : t;
    const o = this.tmp;
    const base = style === 'encre' ? 0.26 : 0.4;
    for (let i = 0; i < 4; i++) {
      nappeEn(i, tt, w, h, 4, 0.55, 300, o);
      g.globalAlpha = Math.min(0.7, f * base * 0.8);
      g.drawImage(L.brume, o[0], o[1] - o[3] / 2, o[2], o[3]);
    }
    const lw = Math.max(130, cam.zoom * 8), lh = lw * 0.3;
    for (let i = 0; i < eau.n; i++) {
      const sx = cam.sx(eau.x[i]) + (fige ? 0 : 10 * Math.sin(tt * 0.22 + i * 1.9));
      const sy = cam.sy(eau.y[i]) + 0.25 * cam.zoom;
      if (sx < -lw || sx > w + lw || sy < -lh || sy > h + lh) continue;
      g.globalAlpha = Math.min(0.7, f * base * (0.8 + 0.2 * Math.sin(tt * 0.3 + i * 2.3)));
      g.drawImage(L.brume, sx - lw / 2, sy - lh / 2, lw, lh);
    }
  }

  /** Pluie de cendres (flocons gris, deux tons) et braises qui montent (lumière ajoutée ; Encre : points d'encre). */
  private cendres(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, s: EtatBiome, c: Coul, style: Style): void {
    const o = this.tmp;
    const n = Math.ceil(CENDRES_MAX * Math.min(1, s.pluieCendres));
    for (let pass = 0; pass < 2; pass++) {
      g.globalAlpha = pass === 0 ? 0.6 : 0.8;
      g.fillStyle = pass === 0 ? c.cendre2 : c.cendre;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        cendreEn(i, t, w, h, o);
        if ((o[3] < 0.5) !== (pass === 0)) continue;
        g.rect(o[0], o[1], o[2] * 1.8, o[2] * 1.8);
      }
      g.fill();
    }
    const nb = Math.ceil(BRAISES_MAX * Math.min(1, s.braises));
    if (nb === 0) return;
    const encre = style === 'encre';
    if (!encre) g.globalCompositeOperation = 'lighter';
    g.fillStyle = c.braise;
    for (let i = 0; i < nb; i++) {
      braiseEn(i, t, w, h, o);
      const a = o[2] * Math.min(1, s.braises + 0.2);
      if (a < 0.04) continue;
      g.globalAlpha = Math.min(1, a);
      if (encre) { g.fillRect(o[0], o[1], o[3] + 0.8, o[3] + 0.8); continue; }
      const sz = 7 + 6 * o[3];
      g.drawImage(L.braise, o[0] - sz, o[1] - sz, sz * 2, sz * 2);
      g.globalAlpha = Math.min(1, a * 1.6);
      g.fillRect(o[0] - 0.7, o[1] - 0.7, o[3] + 0.6, o[3] + 0.6);
    }
    g.globalCompositeOperation = 'source-over';
  }

  /** Boules d'herbe sèche qui roulent dans le vent, avec leur ombre. */
  private brins(g: CanvasRenderingContext2D, cam: Camera, w: number, h: number, t: number, f: number, c: Coul): void {
    const o = this.tmp;
    const n = Math.min(BRINS_MAX, Math.max(1, Math.round(BRINS_MAX * f)));
    const R = Math.max(9, Math.min(18, cam.zoom * 0.75));
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      brinEn(i, t, w, h, o);
      if (o[0] < -R) continue;
      const x = o[0], y = o[1] - o[2];
      g.globalAlpha = 0.16 * Math.min(1, f + 0.3);
      g.fillStyle = '#000000';
      g.beginPath(); g.ellipse(x, o[1] + R * 0.5, R * 0.9, R * 0.3, 0, 0, TAU); g.fill();
      g.globalAlpha = 0.85 * Math.min(1, f + 0.3);
      g.strokeStyle = c.brin;
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(x, y, R, 0, TAU);
      for (let k = 0; k < 4; k++) {
        const a = o[3] + k * 0.79;
        const ca = Math.cos(a) * R, sa = Math.sin(a) * R;
        g.moveTo(x - ca, y - sa); g.lineTo(x + ca, y + sa);
      }
      g.stroke();
    }
  }

  /** Libellules : par groupes autour des points d'eau, elles filent par à-coups entre des haltes où leurs ailes vibrent. */
  private libellules(g: CanvasRenderingContext2D, cam: Camera, w: number, h: number, t: number, f: number, eau: PointsEau, c: Coul): void {
    const n = Math.max(1, Math.min(LIBELLULES_MAX, Math.round(Math.min(eau.n * 2, LIBELLULES_MAX) * f)));
    const o = this.tmp2;
    const sc = Math.max(8, Math.min(16, cam.zoom * 0.6));
    // corps, puis ailes (deux tracés pour tout le groupe)
    g.lineCap = 'round';
    g.strokeStyle = c.libelle; g.lineWidth = 2.4; g.globalAlpha = Math.min(1, f + 0.15);
    g.beginPath();
    let nb = 0;
    const x0 = this.lx, y0 = this.ly;
    for (let i = 0; i < n; i++) {
      const j = i % eau.n;
      libelluleEn(i, t, eau.x[j], eau.y[j], o);
      const x = cam.sx(o[0]), y = cam.sy(o[1]) - 0.45 * cam.zoom;
      if (x < -sc || x > w + sc || y < -sc || y > h + sc) { x0[i] = -1e4; continue; }
      const ca = Math.cos(o[2]), sa = Math.sin(o[2]);
      x0[i] = x; y0[i] = y; this.lcap[i] = o[2];
      g.moveTo(x - ca * sc * 0.55, y - sa * sc * 0.55); g.lineTo(x + ca * sc * 0.5, y + sa * sc * 0.5);
      nb++;
    }
    g.stroke();
    if (nb === 0) return;
    g.strokeStyle = c.aile; g.lineWidth = 3;
    for (let pass = 0; pass < 2; pass++) {
      // les ailes vibrent : deux phases qui alternent très vite
      g.globalAlpha = Math.min(1, f) * (pass === 0 ? 0.75 : 0.45);
      g.beginPath();
      for (let i = 0; i < n; i++) {
        if (x0[i] < -1000) continue;
        const a = this.lcap[i];
        const ca = Math.cos(a), sa = Math.sin(a);
        const vib = 0.55 + 0.45 * Math.sin(t * 48 + i * 2.4 + pass * 1.6);
        const px = -sa, py = ca;
        const L = sc * 0.95 * vib;
        const bx = x0[i] + ca * sc * (0.18 - pass * 0.2), by = y0[i] + sa * sc * (0.18 - pass * 0.2);
        g.moveTo(bx - px * L, by - py * L); g.lineTo(bx + px * L, by + py * L);
      }
      g.stroke();
    }
  }

  /** Poudrerie : des traînées de neige poussée qui filent au ras du sol, surtout aux coups de vent. */
  private poudrerie(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number): void {
    const r = rafaleVent(t);
    const a = f * r;
    if (a < 0.03) return;
    for (let i = 0; i < POUDRE_MAX; i++) {
      const lw = 130 + 190 * hash01(i + 600);
      const x = modPos(hash01(i + 610) * (w + lw) + deriveVent(t, 210) * (0.6 + 0.8 * hash01(i + 620)), w + lw) - lw;
      const y = h * hash01(i + 630);
      g.globalAlpha = Math.min(0.55, a * 0.6 * (0.6 + 0.4 * hash01(i + 640)));
      g.drawImage(L.trainee, x, y, lw, 8 + 6 * hash01(i + 650));
    }
  }
}
