/**
 * Fond animé de l'écran titre : un cerveau de Voracine qui pulse, des tentacules qui rampent depuis les
 * bords, des spores qui flottent, des silhouettes de bibittes volantes au loin. Un seul canvas léger,
 * créé derrière la fenêtre de départ. Aucune animation hors de l'écran titre : `arreter` coupe la boucle
 * quand on lance la partie. Les couleurs passent par `teinter` (teinte de colonie choisie). En Effets
 * réduits ou prefers-reduced-motion : une image fixe, dessinée une fois.
 *
 * Le haut du fichier est de la logique pure (testée dans tests/ui/ecranTitre.test.ts) ; le dessin suit.
 */
import { teinter } from '../render/teintes';

/** Instant (s) de l'image fixe en mode réduit : cerveau au repos, tentacules à mi-course. */
export const T_FIXE = 3.2;
/** Période du battement du cerveau, en secondes. */
export const PERIODE_CERVEAU = 2.8;
/** Images par seconde visées : le fond est lent, 30 suffisent. */
export const FPS_FOND = 30;

const TAU = Math.PI * 2;

/** Le fond s'anime-t-il ? Non en effets réduits, ni onglet caché, ni écran quitté. */
export function doitAnimer(reduit: boolean, visible: boolean, cache: boolean): boolean {
  return !reduit && visible && !cache;
}

/** Instant utilisé pour dessiner : l'instant réel, ou l'image fixe en mode réduit. */
export function instantDessin(t: number, reduit: boolean): number { return reduit ? T_FIXE : t; }

/** Battement du cerveau (0 à 1) : une pulsation franche puis un petit écho, une fois par période. */
export function battement(t: number): number {
  const p = (((t / PERIODE_CERVEAU) % 1) + 1) % 1;
  const a = Math.exp(-Math.pow((p - 0.12) / 0.09, 2));
  const b = 0.45 * Math.exp(-Math.pow((p - 0.34) / 0.1, 2));
  return Math.min(1, a + b);
}

/** Avancée d'un tentacule vers le centre (0 à 1) : il rampe et recule lentement, chacun à son rythme. */
export function avanceeTentacule(t: number, i: number): number {
  const ph = i * 1.9, per = 11 + (i % 3) * 3;
  return 0.3 + 0.17 * Math.sin((t / per) * TAU + ph) + Math.min(0.12, t * 0.004);
}

/** Génère n valeurs pseudo-aléatoires déterministes (le fond est le même d'un affichage à l'autre). */
export function suite(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export interface Spore { x: number; y: number; v: number; r: number; ph: number; vert: boolean }
export interface Bibitte { y: number; v: number; s: number; ph: number; x0: number }
export interface TentaculeDef { bord: 0 | 1 | 2 | 3; pos: number; amp: number; ph: number; ep: number }

export interface Decor { spores: Spore[]; bibittes: Bibitte[]; tentacules: TentaculeDef[] }

/** Éléments du fond, selon la place disponible (moins sur petit écran ou en qualité basse). */
export function creerDecor(w: number, h: number, leger: boolean): Decor {
  const r = suite(4242);
  const nS = leger || Math.min(w, h) < 520 ? 26 : 44;
  const spores = Array.from({ length: nS }, () => ({ x: r(), y: r(), v: 0.012 + r() * 0.03, r: 1 + r() * 2.2, ph: r() * TAU, vert: r() < 0.3 }));
  const bibittes = Array.from({ length: 5 }, (_, i) => ({ y: 0.12 + r() * 0.55, v: (0.012 + r() * 0.02) * (i % 2 ? 1 : -1), s: 5 + r() * 5, ph: r() * TAU, x0: r() }));
  const n = 8;
  const tentacules = Array.from({ length: n }, (_, i) => ({ bord: (i % 4) as 0 | 1 | 2 | 3, pos: 0.12 + r() * 0.76, amp: 0.05 + r() * 0.06, ph: r() * TAU, ep: 9 + r() * 7 }));
  void w; void h;
  return { spores, bibittes, tentacules };
}

/** Position (0 à 1) d'une bibitte à l'instant t : elle traverse l'écran lentement et reboucle hors champ. */
export function xBibitte(b: Bibitte, t: number): number {
  const m = 1.3;
  const x = (((b.x0 + b.v * t) % m) + m) % m;
  return x - 0.15;
}

// ------------------------------------------------------------------ dessin

function couleur(css: string, a = 1): string {
  const c = teinter(css);
  if (a >= 1) return c;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (m) return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
  const n = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
  return n ? `rgba(${n[1]},${n[2]},${n[3]},${a})` : c;
}

/** bas : bas du contenu de la fenêtre de départ (px), pour poser le cerveau dans la place libre */
export interface OptionsFond { reduit(): boolean; leger(): boolean; bas?(): number }

/**
 * Centre et rayon du cerveau : dans la place libre sous le contenu quand il y en a assez (téléphone haut),
 * sinon en haut de l'écran, derrière le titre.
 */
export function placeCerveau(w: number, h: number, bas: number): { cx: number; cy: number; R: number } {
  const libre = h - bas;
  if (libre > h * 0.24 && libre > 150) {
    const R = Math.min(w * 0.27, libre * 0.27);
    return { cx: w / 2, cy: bas + libre * 0.5, R };
  }
  const portrait = h > w;
  return { cx: w / 2, cy: portrait ? h * 0.2 : h * 0.4, R: Math.min(w, h * (portrait ? 0.6 : 1)) * 0.2 };
}

export class FondTitre {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D | null;
  private raf = 0;
  private t0 = 0;
  private derniere = 0;
  private actif_ = false;
  private decor: Decor | null = null;
  private w = 0; private h = 0;
  /** nombre d'images dessinées depuis le dernier démarrage (outil d'essai) */
  images = 0;

  constructor(parent: HTMLElement, private opt: OptionsFond) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'vx-start-fond';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.hidden = true;
    parent.insertBefore(this.canvas, parent.firstChild);
    this.g = this.canvas.getContext('2d');
    window.addEventListener('resize', this.surRedim);
    document.addEventListener('visibilitychange', this.surVisibilite);
  }

  get actif(): boolean { return this.actif_; }
  get enCours(): boolean { return this.actif_ && this.raf !== 0; }

  /** Affiche le fond : animé, ou fixe en mode réduit. */
  demarrer(): void {
    this.canvas.hidden = false;
    this.actif_ = true;
    this.t0 = performance.now();
    this.derniere = 0;
    this.images = 0;
    this.dimensionner();
    if (this.opt.reduit()) { this.dessiner(T_FIXE); return; }
    this.planifier();
  }

  /** Coupe tout : plus de boucle, canvas masqué. À appeler dès que la partie se lance. */
  arreter(): void {
    this.actif_ = false;
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.canvas.hidden = true;
  }

  private planifier(): void {
    if (!this.raf && doitAnimer(this.opt.reduit(), !document.hidden, !this.actif_)) this.raf = requestAnimationFrame(this.boucle);
  }

  private boucle = (now: number): void => {
    this.raf = 0;
    if (!doitAnimer(this.opt.reduit(), !document.hidden, !this.actif_)) return;
    if (now - this.derniere >= 1000 / FPS_FOND - 2) {
      this.derniere = now;
      this.dessiner((now - this.t0) / 1000);
    }
    this.planifier();
  };

  private surRedim = (): void => {
    if (!this.actif_) return;
    this.dimensionner();
    if (this.opt.reduit() || !this.raf) this.dessiner(instantDessin((performance.now() - this.t0) / 1000, this.opt.reduit()));
  };

  private surVisibilite = (): void => { if (this.actif_ && !document.hidden) this.planifier(); };

  private dimensionner(): void {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    // résolution plafonnée : un fond flou et sombre n'a pas besoin de plus
    const k = Math.min(1, 900 / Math.max(w, h)) * Math.min(1.5, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    if (this.canvas.width !== pw || this.canvas.height !== ph) { this.canvas.width = pw; this.canvas.height = ph; }
    this.w = w; this.h = h;
    this.decor = creerDecor(w, h, this.opt.leger());
  }

  /** Dessine une image à l'instant t (secondes). */
  dessiner(t: number): void {
    const g = this.g;
    if (!g || !this.decor) return;
    this.images++;
    const w = this.w, h = this.h;
    g.setTransform(this.canvas.width / w, 0, 0, this.canvas.height / h, 0, 0);
    const { cx, cy, R } = placeCerveau(w, h, this.opt.bas ? this.opt.bas() : 0);
    const bat = battement(t);

    // fond : nuit teintée, lueur du cerveau
    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.85);
    bg.addColorStop(0, couleur('#3a1238')); bg.addColorStop(0.5, couleur('#1a0a1f')); bg.addColorStop(1, '#05020a');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);

    this.dessinerBibittes(g, t, w, h);
    this.dessinerTentacules(g, t, w, h, cx, cy);
    this.dessinerCerveau(g, t, cx, cy, R, bat);
    this.dessinerSpores(g, t, w, h);
  }

  private dessinerBibittes(g: CanvasRenderingContext2D, t: number, w: number, h: number): void {
    if (!this.decor) return;
    g.fillStyle = couleur('#0c0510', 0.8);
    for (const b of this.decor.bibittes) {
      const x = xBibitte(b, t) * w, y = b.y * h + Math.sin(t * 0.7 + b.ph) * 8;
      const dir = b.v < 0 ? -1 : 1;
      const batt = Math.sin(t * 9 + b.ph), s = b.s;
      g.save(); g.translate(x, y); g.scale(dir, 1);
      g.globalAlpha = 0.55;
      g.beginPath(); g.ellipse(0, 0, s * 0.9, s * 0.38, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(s * 0.95, -s * 0.05, s * 0.3, s * 0.26, 0, 0, TAU); g.fill();
      for (const sg of [-1, 1]) {
        g.beginPath(); g.ellipse(-s * 0.1, sg * s * 0.2 * (0.4 + 0.6 * Math.abs(batt)) - sg * s * 0.25, s * 0.75, s * 0.2 * (0.35 + 0.65 * Math.abs(batt)), sg * 0.5 * batt, 0, TAU); g.fill();
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  private dessinerTentacules(g: CanvasRenderingContext2D, t: number, w: number, h: number, cx: number, cy: number): void {
    if (!this.decor) return;
    const diag = Math.hypot(w, h);
    this.decor.tentacules.forEach((d, i) => {
      const bx = d.bord === 0 ? 0 : d.bord === 2 ? w : d.pos * w;
      const by = d.bord === 1 ? 0 : d.bord === 3 ? h : d.pos * h;
      const dx = cx - bx, dy = cy - by, dist = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx), nx = -Math.sin(ang), ny = Math.cos(ang);
      const len = dist * avanceeTentacule(t, i);
      const N = 16;
      const pts: { x: number; y: number; r: number }[] = [];
      for (let k = 0; k <= N; k++) {
        const f = k / N;
        const sway = Math.sin(f * 5 - t * 0.9 + d.ph) * d.amp * diag * 0.1 * f + Math.sin(f * 2.2 + d.ph) * diag * d.amp * 0.5 * f;
        pts.push({ x: bx + dx / dist * len * f + nx * sway, y: by + dy / dist * len * f + ny * sway, r: d.ep * Math.pow(1 - f, 0.8) + 1.2 });
      }
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [col, k] of [['#3d1238', 1.5], ['#7b2a72', 1], ['#c2457f', 0.35]] as const) {
        g.strokeStyle = couleur(col, col === '#c2457f' ? 0.6 : 1);
        for (let j = 1; j < pts.length; j++) {
          g.lineWidth = Math.max(1, pts[j].r * 2 * k);
          g.beginPath(); g.moveTo(pts[j - 1].x, pts[j - 1].y); g.lineTo(pts[j].x, pts[j].y); g.stroke();
        }
      }
      // ventouses le long du tentacule
      g.fillStyle = couleur('#ff9ad6', 0.35);
      for (let k = 3; k < N; k += 3) { const p = pts[k]; g.beginPath(); g.arc(p.x, p.y, Math.max(1, p.r * 0.35), 0, TAU); g.fill(); }
    });
  }

  private dessinerCerveau(g: CanvasRenderingContext2D, t: number, cx: number, cy: number, R: number, bat: number): void {
    const s = 1 + 0.07 * bat;
    const halo = g.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * (2.6 + bat * 0.5));
    halo.addColorStop(0, couleur('#ff4fb4', 0.28 + 0.2 * bat)); halo.addColorStop(1, couleur('#ff4fb4', 0));
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 3.2, 0, TAU); g.fill();
    // lobes : une grappe de cercles, deux hémisphères
    const lobes: [number, number, number][] = [
      [-0.55, -0.15, 0.62], [0.55, -0.15, 0.62], [-0.3, -0.5, 0.5], [0.3, -0.5, 0.5], [-0.62, 0.3, 0.5], [0.62, 0.3, 0.5], [0, 0.1, 0.62], [-0.28, 0.5, 0.42], [0.28, 0.5, 0.42],
    ];
    g.save(); g.translate(cx, cy); g.scale(s, s * 0.92);
    for (const [col, k, dy] of [['#6b2468', 1.06, 0.05], ['#a8407f', 1, 0], ['#d0508f', 0.8, -0.1]] as const) {
      g.fillStyle = couleur(col);
      for (const [lx, ly, lr] of lobes) { g.beginPath(); g.arc(lx * R, (ly + dy) * R, lr * R * k, 0, TAU); g.fill(); }
    }
    // sillons
    g.strokeStyle = couleur('#5a1c58', 0.8); g.lineWidth = Math.max(1.2, R * 0.05); g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -R * 0.95); g.quadraticCurveTo(R * 0.12, 0, 0, R * 0.85); g.stroke();
    for (const sg of [-1, 1]) {
      g.beginPath(); g.moveTo(sg * R * 0.15, -R * 0.35); g.quadraticCurveTo(sg * R * 0.7, -R * 0.45, sg * R * 0.9, -R * 0.1); g.stroke();
      g.beginPath(); g.moveTo(sg * R * 0.2, R * 0.2); g.quadraticCurveTo(sg * R * 0.6, R * 0.2, sg * R * 0.85, R * 0.5); g.stroke();
    }
    // vaisseaux lumineux qui battent
    g.strokeStyle = couleur('#ff9ad6', 0.25 + 0.4 * bat); g.lineWidth = Math.max(1, R * 0.03);
    g.beginPath(); g.moveTo(-R * 0.6, -R * 0.2); g.quadraticCurveTo(-R * 0.1, -R * 0.55, R * 0.4, -R * 0.1); g.stroke();
    g.beginPath(); g.moveTo(R * 0.55, R * 0.35); g.quadraticCurveTo(R * 0.1, R * 0.1, -R * 0.4, R * 0.4); g.stroke();
    g.restore();
    void t;
  }

  private dessinerSpores(g: CanvasRenderingContext2D, t: number, w: number, h: number): void {
    if (!this.decor) return;
    for (const p of this.decor.spores) {
      const y = (((p.y - p.v * t) % 1) + 1) % 1;
      const x = p.x + Math.sin(t * 0.6 + p.ph) * 0.02;
      const tw = 0.45 + 0.35 * Math.sin(t * 1.4 + p.ph);
      g.fillStyle = p.vert ? couleur('#aaffc8', tw * 0.55) : couleur('#ffaae6', tw);
      g.beginPath(); g.arc(x * w, y * h, p.r, 0, TAU); g.fill();
    }
  }
}
