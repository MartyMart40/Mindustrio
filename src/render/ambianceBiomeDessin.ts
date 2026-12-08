/**
 * Ambiances de biome du ciel, partie dessin : ciel orangé, pluie de cendres et braises des Terres de cendres, givre et
 * poudrerie de la banquise, brume au ras de l'eau et libellules du marais, poussière et boules d'herbe sèche de la
 * steppe, brume de crête, rapaces, éboulis et rafales froides du massif, gouttes, rayons obliques, insectes, oiseaux, vapeur
 * et champignons luisants de la jungle. Dessinées dans le calque d'ambiance du ciel (ambianceCiel.ts, demi-résolution), donc sans voile de nuit par-dessus.
 *
 * Coût : lutins pré-rendus (un par style), tampons préalloués, aucune allocation par image ; les positions viennent
 * de ambianceBiomeMath.ts (sans état, hachage). La logique (intensités, trajectoires) y est testée.
 */
import type { Camera } from './camera';
import type { Style } from './style';
import { hash01 } from './ambianceCielMath';
import {
  BRAISES_MAX, BRINS_MAX, CAILLOUX_MAX, CENDRES_MAX, CHAMPIS_MAX, ETOILES_NETTES_MAX, GOUTTES_MAX, INSECTES_PAR_NUEE,
  ECLATS_MAX, LIBELLULES_MAX, LUCIOLES_PLUS_MAX, NAPPES_MAX, NUEES_MAX, OISEAUX_MAX, POUDRE_MAX, RAFALES_MAX, RAPACES_MAX, RAYONS_MAX,
  VAPEURS_MAX,
  braiseEn, brinEn, cailloutEn, cendreEn, deriveVent, eclatCaveEn, etoileNetteEn, goutteEn, insecteEn, libelluleEn, modPos, nappeEn,
  oiseauEn, pulseChampi, rafaleFroideEn, rafaleVent, rapaceEn, rayonJungleEn, vapeurEn,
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
  /** massif : brume du jour et de la nuit, rapace, caillou, étoile nette, rafale */
  brumeM: string; brumeB: string; rapace: string; caillou: string; etoileN: string; rafale: string;
  /** jungle : goutte, rayon, insecte, vapeur, champignon, luciole, trois oiseaux */
  goutte: string; rayonJ: string; insecte: string; vapeurC: string; champi: string; luciolePlus: string; ois: string[];
  /** caverne de cristal : voile des profondeurs, éclat de poussière */
  cave: string; eclatC: string;
  /** part de l'intensité de la teinte du ciel et des nappes dans ce style */
  teinte: number;
}
const COUL: Record<Style, Coul> = {
  classique: {
    ciel: '#ff8a3c', cendre: '#b4aaac', cendre2: '#7c7076', braise: '#ff9a40', givre: '#eaf6ff', givre2: '#9cc8f0', brume: '#a9c2ae',
    libelle: '#2fd6c0', aile: '#eafcff', poussiere: '#f2d49a', brin: '#5e3f1e', teinte: 1,
    brumeM: '#e4ecf2', brumeB: '#5f7fd0', rapace: '#2b2622', caillou: '#8c8279', etoileN: '#ffffff', rafale: '#eaf6ff',
    goutte: '#c4ecff', rayonJ: '#fff0a8', insecte: '#2a2418', vapeurC: '#fff1c8', champi: '#52ffc4', luciolePlus: '#d4ff5c',
    ois: ['#ff3b2e', '#2e9cff', '#ffd52e'],
    cave: '#1c1240', eclatC: '#b8a4ff',
  },
  neon: {
    ciel: '#ff3ad2', cendre: '#d2b4ff', cendre2: '#8a6cff', braise: '#ff3ad2', givre: '#18ffd6', givre2: '#7a8cff', brume: '#2cffd0',
    libelle: '#42ffd8', aile: '#c4fff4', poussiere: '#ff9be0', brin: '#ffe14a', teinte: 0.9,
    brumeM: '#7affee', brumeB: '#7a6cff', rapace: '#ff3ad2', caillou: '#a58cff', etoileN: '#c4fff4', rafale: '#bff6ff',
    goutte: '#42ffd8', rayonJ: '#ff9be0', insecte: '#ffe14a', vapeurC: '#ff9be0', champi: '#ff3ad2', luciolePlus: '#42ffd8',
    ois: ['#ff3ad2', '#18ffd6', '#ffe14a'],
    cave: '#16063a', eclatC: '#5affff',
  },
  encre: {
    ciel: '#a8986c', cendre: '#4a3b2c', cendre2: '#3a2c1e', braise: '#3a2c1e', givre: '#4a3b2c', givre2: '#4a3b2c', brume: '#a8986c',
    libelle: '#3a2c1e', aile: '#4a3b2c', poussiere: '#a8986c', brin: '#4a3b2c', teinte: 0.5,
    brumeM: '#a8986c', brumeB: '#a8986c', rapace: '#3a2c1e', caillou: '#4a3b2c', etoileN: '#4a3b2c', rafale: '#4a3b2c',
    goutte: '#4a3b2c', rayonJ: '#a8986c', insecte: '#3a2c1e', vapeurC: '#a8986c', champi: '#3a2c1e', luciolePlus: '#3a2c1e',
    ois: ['#3a2c1e', '#4a3b2c', '#3a2c1e'],
    cave: '#4a3b2c', eclatC: '#3a2c1e',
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
  /** massif : brume claire et brume bleutée de nuit (nappes) ; jungle : volute de vapeur, rayon oblique, halos de champignon et de luciole */
  brumeM: HTMLCanvasElement;
  brumeB: HTMLCanvasElement;
  vapeur: HTMLCanvasElement;
  rayon: HTMLCanvasElement;
  champi: HTMLCanvasElement;
  luciole: HTMLCanvasElement;
  /** caverne de cristal : voile vertical violet (4 x 128) et halo d'un éclat de poussière */
  cave: HTMLCanvasElement;
  eclat: HTMLCanvasElement;
}

/** Halo rond doux de côté `n`. */
function halo(col: string, n: number): HTMLCanvasElement | null {
  const r = creer(n, n);
  if (!r) return null;
  const g = r[1], m = n / 2;
  const gr = g.createRadialGradient(m, m, 0, m, m, m);
  gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.3, rgba(col, 0.5)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  return r[0];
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
  const brumeM = nappe(c.brumeM), brumeB = nappe(c.brumeB);
  const vapeur = halo(c.vapeurC, 64), champi = halo(c.champi, 32), luciole = halo(c.luciolePlus, 32);
  if (!brumeM || !brumeB || !vapeur || !champi || !luciole) return null;
  r = creer(36, 256);
  if (!r) return null;
  const rayon = r[0];
  {
    const g = r[1];
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, rgba(c.rayonJ, 0.95)); gr.addColorStop(0.55, rgba(c.rayonJ, 0.4)); gr.addColorStop(1, rgba(c.rayonJ, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 36, 256);
    g.globalCompositeOperation = 'destination-in';
    const gh = g.createLinearGradient(0, 0, 36, 0);
    gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.5, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gh; g.fillRect(0, 0, 36, 256);
  }
  r = creer(4, 128);
  const eclat = halo(c.eclatC, 32);
  if (!r || !eclat) return null;
  const cave = r[0];
  {
    const g = r[1];
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, rgba(c.cave, 0.5)); gr.addColorStop(0.5, rgba(c.cave, 0.16)); gr.addColorStop(1, rgba(c.cave, 0.46));
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  }
  return { ciel, givre, brume, poussiere, trainee, braise, brumeM, brumeB, vapeur, rayon, champi, luciole, cave, eclat };
}

/** Points d'eau relevés autour de la vue (coordonnées monde, en tuiles), prêtés par AmbianceCiel. */
export interface PointsEau { x: Float32Array; y: Float32Array; n: number }
/** Points d'ancrage du relief : eau, plus tuiles de forêt (jungle : champignons, lucioles) et de roche (massif : brume, éboulis). */
export interface PointsBiome extends PointsEau {
  fx: Float32Array; fy: Float32Array; fn: number;
  rx: Float32Array; ry: Float32Array; rn: number;
}

export class AmbianceBiome {
  private lutins = new Map<Style, Lutins>();
  private tmp = new Float32Array(4);
  private tmp2 = new Float32Array(4);
  /** position écran et cap des libellules de l'image (tampons préalloués) */
  private lx = new Float32Array(LIBELLULES_MAX);
  private ly = new Float32Array(LIBELLULES_MAX);
  private lcap = new Float32Array(LIBELLULES_MAX);
  /** gouttes de l'image : 4 valeurs par goutte */
  private gout = new Float32Array(GOUTTES_MAX * 4);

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
  dessiner(g: CanvasRenderingContext2D, cam: Camera, w: number, h: number, t: number, style: Style, s: EtatBiome, fige: boolean, eau: PointsBiome): void {
    const L = this.lutinsDe(style);
    if (L === null) return;
    const c = COUL[style];
    // Terres de cendres : un ciel orangé sur tout l'écran
    if (s.cielCendres > 0.01) {
      g.globalAlpha = Math.min(1, s.cielCendres) * 0.3 * c.teinte;
      g.drawImage(L.ciel, 0, 0, w, h);
    }
    // caverne de cristal : un voile violet sur tout l'écran, puis la poussière qui scintille
    if (s.voileCave > 0.01) {
      g.globalAlpha = Math.min(1, s.voileCave) * 0.4 * (style === 'encre' ? 0.5 : 1);
      g.drawImage(L.cave, 0, 0, w, h);
    }
    if (s.eclatsCave > 0.01 && !fige) this.eclatsCave(g, L, w, h, t, s.eclatsCave, c, style);
    if (s.poussiere > 0.01) this.poussiere(g, L, w, h, t, s.poussiere, c, fige);
    if (s.brumeMarais > 0.01) this.brumeMarais(g, L, cam, w, h, t, s.brumeMarais, eau, fige, style);
    if (s.pluieCendres > 0.01 && !fige) this.cendres(g, L, w, h, t, s, c, style);
    if (s.brins > 0.01 && !fige) this.brins(g, cam, w, h, t, s.brins, c);
    if (s.libellules > 0.01 && !fige && eau.n > 0) this.libellules(g, cam, w, h, t, s.libellules, eau, c);
    if (s.poudrerie > 0.01 && !fige) this.poudrerie(g, L, w, h, t, s.poudrerie);
    if (s.brumeCrete > 0.01) this.brumeCrete(g, L, cam, w, h, t, s, eau, fige);
    if (s.etoilesNettes > 0.01) this.etoilesNettes(g, w, h, t, s.etoilesNettes, c);
    if (s.ventFroid > 0.01 && !fige) this.rafalesFroides(g, L, w, h, t, s.ventFroid);
    if (s.rapaces > 0.01 && !fige) this.rapaces(g, w, h, t, s.rapaces, c);
    if (s.eboulis > 0.01 && !fige && eau.rn > 0) this.eboulis(g, cam, t, s.eboulis, eau, c);
    if (s.rayonsJungle > 0.01) this.rayonsJungle(g, L, w, h, t, s.rayonsJungle, style);
    if (s.vapeur > 0.01) this.vapeur(g, L, w, h, t, s.vapeur, fige);
    if (s.gouttes > 0.01 && !fige) this.gouttes(g, w, h, t, s.gouttes, c);
    if (s.insectes > 0.01 && !fige) this.insectes(g, w, h, t, s.insectes, c);
    if (s.oiseaux > 0.01 && !fige) this.oiseaux(g, w, h, t, s.oiseaux, c);
    if (s.champis > 0.01 && eau.fn > 0) this.champis(g, L, cam, w, h, t, s.champis, eau, c, style);
    if (s.luciolesPlus > 0.01 && !fige && eau.fn > 0) this.luciolesPlus(g, L, cam, w, h, t, s.luciolesPlus, eau, c, style);
    if (s.givre > 0.01) {
      g.globalAlpha = Math.min(1, s.givre) * (fige ? 0.9 : 0.9 + 0.1 * Math.sin(t * 0.4));
      g.drawImage(L.givre, 0, 0, w, h);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------- massif

  /** Brume du massif : quelques nappes lentes, plus une nappe qui s'accroche à chaque point de roche (les crêtes) et glisse. Bleutée la nuit. */
  private brumeCrete(g: CanvasRenderingContext2D, L: Lutins, cam: Camera, w: number, h: number, t: number, s: EtatBiome, eau: PointsBiome, fige: boolean): void {
    const o = this.tmp;
    const b = s.brumeBleue;
    const jour = 1 - b;
    const lw = Math.max(150, cam.zoom * 9), lh = lw * 0.3;
    for (let pass = 0; pass < 2; pass++) {
      const k = pass === 0 ? jour : b;
      if (k < 0.02) continue;
      const img = pass === 0 ? L.brumeM : L.brumeB;
      const a = Math.min(0.7, s.brumeCrete * 0.36 * k);
      g.globalAlpha = a;
      for (let i = 0; i < 3; i++) {
        nappeEn(i, t, w, h, 3, 0.1, 500, o);
        g.drawImage(img, o[0], o[1] - o[3] / 2, o[2], o[3]);
      }
      const n = fige ? eau.rn : Math.min(eau.rn, 8);
      for (let i = 0; i < n; i++) {
        const sx = cam.sx(eau.rx[i]) + (fige ? 0 : 22 * Math.sin(t * 0.07 + i * 1.9));
        const sy = cam.sy(eau.ry[i]) - 0.35 * cam.zoom;
        if (sx < -lw || sx > w + lw || sy < -lh || sy > h + lh) continue;
        g.globalAlpha = Math.min(0.75, a * 1.15 * (0.8 + 0.2 * Math.sin(t * 0.25 + i * 2.3)));
        g.drawImage(img, sx - lw / 2, sy - lh / 2, lw, lh);
      }
    }
  }

  /** Étoiles de la nuit en altitude : points nets, quelques-uns plus vifs. */
  private etoilesNettes(g: CanvasRenderingContext2D, w: number, h: number, t: number, f: number, c: Coul): void {
    const o = this.tmp;
    const n = Math.ceil(ETOILES_NETTES_MAX * Math.min(1, f));
    g.fillStyle = c.etoileN;
    for (let pass = 0; pass < 2; pass++) {
      g.globalAlpha = Math.min(1, f) * (pass === 0 ? 0.55 : 0.95);
      g.beginPath();
      for (let i = 0; i < n; i++) {
        etoileNetteEn(i, t, w, h, o);
        if ((o[2] > 0.7) !== (pass === 1)) continue;
        const r = pass === 1 ? 1.6 : 1.1;
        g.rect(o[0] - r / 2, o[1] - r / 2, r, r);
        if (pass === 1) { g.rect(o[0] - 2.4, o[1] - 0.35, 4.8, 0.7); g.rect(o[0] - 0.35, o[1] - 2.4, 0.7, 4.8); }
      }
      g.fill();
    }
  }

  /** Rafales froides : grandes volutes claires qui traversent l'écran quand le vent monte (le même vent que la steppe). */
  private rafalesFroides(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number): void {
    const a = f * rafaleVent(t);
    if (a < 0.04) return;
    const o = this.tmp;
    for (let i = 0; i < RAFALES_MAX; i++) {
      rafaleFroideEn(i, t, w, h, o);
      g.globalAlpha = Math.min(0.5, a * 0.55);
      g.drawImage(L.trainee, o[0], o[1] + o[3], o[2], 7 + 4 * hash01(i + 740));
    }
  }

  /** Silhouette de rapace aux ailes tendues : cap `a`, demi-envergure `S`. Ajoute au tracé courant. */
  private silhouette(g: CanvasRenderingContext2D, x: number, y: number, a: number, S: number): void {
    const fx = Math.cos(a), fy = Math.sin(a), px = -fy, py = fx;
    g.moveTo(x + px * S - fx * S * 0.55, y + py * S - fy * S * 0.55);
    g.lineTo(x + px * S * 0.35 + fx * S * 0.15, y + py * S * 0.35 + fy * S * 0.15);
    g.lineTo(x + fx * S * 0.55, y + fy * S * 0.55);
    g.lineTo(x - px * S * 0.35 + fx * S * 0.15, y - py * S * 0.35 + fy * S * 0.15);
    g.lineTo(x - px * S - fx * S * 0.55, y - py * S - fy * S * 0.55);
    g.lineTo(x - px * S * 0.2 - fx * S * 0.2, y - py * S * 0.2 - fy * S * 0.2);
    g.lineTo(x - fx * S * 0.55, y - fy * S * 0.55);
    g.lineTo(x + px * S * 0.2 - fx * S * 0.2, y + py * S * 0.2 - fy * S * 0.2);
    g.closePath();
  }

  /** Rapaces qui planent en cercles très haut : leur ombre glisse sur le sol, plus grande et floue. */
  private rapaces(g: CanvasRenderingContext2D, w: number, h: number, t: number, f: number, c: Coul): void {
    const o = this.tmp;
    const n = Math.max(1, Math.round(RAPACES_MAX * Math.min(1, f)));
    g.fillStyle = '#000000';
    g.globalAlpha = 0.14 * Math.min(1, f + 0.3);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      rapaceEn(i, t, w, h, o);
      this.silhouette(g, o[0] + 46, o[1] + h * 0.3 + 40, o[2], o[3] * 0.8);
    }
    g.fill();
    g.fillStyle = c.rapace;
    g.globalAlpha = 0.85;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      rapaceEn(i, t, w, h, o);
      this.silhouette(g, o[0], o[1], o[2], o[3] * 0.55);
    }
    g.fill();
  }

  /** Éboulis : de rares cailloux qui roulent du pied d'une paroi, avec leur ombre. */
  private eboulis(g: CanvasRenderingContext2D, cam: Camera, t: number, f: number, eau: PointsBiome, c: Coul): void {
    const o = this.tmp;
    const R = Math.max(2.2, Math.min(4.2, cam.zoom * 0.2));
    for (let i = 0; i < CAILLOUX_MAX; i++) {
      const rang = cailloutEn(i, t, o);
      if (o[3] < 0.02) continue;
      const j = Math.min(eau.rn - 1, Math.floor(rang * eau.rn));
      const x = cam.sx(eau.rx[j]) + o[0], y = cam.sy(eau.ry[j]) + 0.4 * cam.zoom + o[1] - o[2];
      g.globalAlpha = 0.18 * o[3];
      g.fillStyle = '#000000';
      g.beginPath(); g.ellipse(x + 1, y + o[2] + R * 0.8, R, R * 0.4, 0, 0, TAU); g.fill();
      g.globalAlpha = 0.9 * o[3];
      g.fillStyle = c.caillou;
      g.beginPath(); g.arc(x, y, R, 0, TAU); g.arc(x - R * 1.9, y + R * 0.9 - o[2] * 0.2, R * 0.55, 0, TAU); g.fill();
    }
  }

  // ---------------------------------------------------------------- jungle

  /** Rayons de lumière obliques qui percent le feuillage (lumière ajoutée ; Encre : traits pâles). */
  private rayonsJungle(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number, style: Style): void {
    const o = this.tmp;
    const encre = style === 'encre';
    g.globalCompositeOperation = encre ? 'source-over' : 'lighter';
    for (let i = 0; i < RAYONS_MAX; i++) {
      rayonJungleEn(i, t, w, h, o);
      g.globalAlpha = Math.min(0.6, f * o[2] * (encre ? 0.22 : 0.3));
      g.save();
      g.translate(o[0], -8);
      g.rotate(-0.32);
      g.drawImage(L.rayon, -o[1] / 2, 0, o[1], o[3]);
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  }

  /** Vapeur chaude qui monte du sol en s'élargissant. */
  private vapeur(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number, fige: boolean): void {
    const o = this.tmp;
    for (let i = 0; i < VAPEURS_MAX; i++) {
      vapeurEn(i, fige ? 1.5 + i * 2.3 : t, w, h, o);
      g.globalAlpha = Math.min(0.5, f * 0.3 * o[3]);
      g.drawImage(L.vapeur, o[0] - o[2], o[1] - o[2], o[2] * 2, o[2] * 2);
    }
  }

  /** Gouttes de la canopée : un trait fin qui tombe, puis un petit anneau d'éclaboussure. */
  private gouttes(g: CanvasRenderingContext2D, w: number, h: number, t: number, f: number, c: Coul): void {
    const o = this.tmp, b = this.gout;
    const n = Math.ceil(GOUTTES_MAX * Math.min(1, f));
    for (let i = 0; i < n; i++) {
      goutteEn(i, t, w, h, o);
      b[i * 4] = o[0]; b[i * 4 + 1] = o[1]; b[i * 4 + 2] = o[2]; b[i * 4 + 3] = o[3];
    }
    g.strokeStyle = c.goutte;
    g.lineCap = 'round';
    g.lineWidth = 1.3;
    g.globalAlpha = 0.75;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      if (b[i * 4 + 2] >= 0) continue;
      g.moveTo(b[i * 4], b[i * 4 + 1] - 7); g.lineTo(b[i * 4], b[i * 4 + 1]);
    }
    g.stroke();
    g.lineWidth = 1;
    for (let pass = 0; pass < 2; pass++) {
      g.globalAlpha = pass === 0 ? 0.7 : 0.32;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const u = b[i * 4 + 2];
        if (u < 0 || (u < 0.45) !== (pass === 0)) continue;
        const r = 1 + u * 7;
        g.moveTo(b[i * 4] + r, b[i * 4 + 1]);
        g.ellipse(b[i * 4], b[i * 4 + 1], r, r * 0.4, 0, 0, TAU);
      }
      g.stroke();
    }
  }

  /** Nuées d'insectes : des points qui vibrionnent autour d'un centre qui dérive. */
  private insectes(g: CanvasRenderingContext2D, w: number, h: number, t: number, f: number, c: Coul): void {
    const o = this.tmp;
    const nu = Math.max(1, Math.round(NUEES_MAX * Math.min(1, f)));
    g.fillStyle = c.insecte;
    g.globalAlpha = Math.min(0.9, 0.45 + f * 0.45);
    g.beginPath();
    for (let k = 0; k < nu; k++) {
      for (let j = 0; j < INSECTES_PAR_NUEE; j++) {
        insecteEn(k, j, t, w, h, o);
        g.rect(o[0], o[1], 1.8, 1.8);
      }
    }
    g.fill();
  }

  /** Oiseaux colorés qui traversent parfois, ailes battantes. */
  private oiseaux(g: CanvasRenderingContext2D, w: number, h: number, t: number, f: number, c: Coul): void {
    const o = this.tmp;
    const n = Math.max(1, Math.round(OISEAUX_MAX * Math.min(1, f)));
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      oiseauEn(i, t, w, h, o);
      if (o[0] < -100) continue;
      const x = o[0], y = o[1], d = o[3], fl = o[2];
      g.globalAlpha = 0.95;
      g.strokeStyle = c.ois[i % 3];
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(x - 11, y - fl * 8 - 2); g.lineTo(x - 2, y); g.lineTo(x + 7, y - fl * 8 - 2);
      g.moveTo(x - 2, y); g.lineTo(x - d * 11, y + 2);
      g.stroke();
      g.fillStyle = c.ois[i % 3];
      g.beginPath(); g.arc(x + d * 5, y - 0.5, 2.6, 0, TAU); g.fill();
    }
  }

  /** Poussière de cristal : de petits éclats qui montent lentement et scintillent (Encre : points d'encre). */
  private eclatsCave(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number, c: Coul, style: Style): void {
    const n = Math.max(1, Math.round(ECLATS_MAX * Math.min(1, f)));
    const encre = style === 'encre';
    const o = this.tmp;
    if (!encre) g.globalCompositeOperation = 'lighter';
    g.fillStyle = c.eclatC;
    for (let i = 0; i < n; i++) {
      eclatCaveEn(i, t, w, h, o);
      const a = f * (0.12 + 0.88 * o[2]);
      if (a < 0.05) continue;
      g.globalAlpha = Math.min(1, a);
      if (encre) { g.fillRect(o[0] - 1, o[1] - 1, 2.2, 2.2); continue; }
      const sz = 5 + 7 * o[2];
      g.drawImage(L.eclat, o[0] - sz, o[1] - sz, sz * 2, sz * 2);
      g.fillRect(o[0] - 0.9, o[1] - 0.9, 1.8, 1.8);
    }
    g.globalCompositeOperation = 'source-over';
  }

  /** Champignons bioluminescents au pied des arbres : de petits halos qui pulsent (Encre : points d'encre). */
  private champis(g: CanvasRenderingContext2D, L: Lutins, cam: Camera, w: number, h: number, t: number, f: number, eau: PointsBiome, c: Coul, style: Style): void {
    const n = Math.max(1, Math.round(Math.min(eau.fn * 2, CHAMPIS_MAX) * Math.min(1, f)));
    const encre = style === 'encre';
    const R = Math.max(14, cam.zoom * 1.1);
    if (!encre) g.globalCompositeOperation = 'lighter';
    g.fillStyle = c.champi;
    for (let i = 0; i < n; i++) {
      const j = i % eau.fn;
      const x = cam.sx(eau.fx[j] + (hash01(i * 7 + 2200) - 0.5) * 1.6), y = cam.sy(eau.fy[j] + 0.35 + 0.5 * hash01(i * 7 + 2201));
      if (x < -R || x > w + R || y < -R || y > h + R) continue;
      const p = pulseChampi(i, t);
      g.globalAlpha = Math.min(1, f * (0.3 + 0.7 * p));
      if (encre) { g.fillRect(x - 1.5, y - 1.5, 3, 3); g.fillRect(x - 3.5, y, 7, 0.8); continue; }
      const sz = R * (0.6 + 0.5 * p);
      g.drawImage(L.champi, x - sz, y - sz, sz * 2, sz * 2);
      g.globalAlpha = Math.min(1, f * (0.6 + 0.4 * p));
      g.fillRect(x - 1.2, y - 1.2, 2.6, 2.2);
    }
    g.globalCompositeOperation = 'source-over';
  }

  /** Lucioles en plus (la jungle en a plus que les autres forêts) : elles vagabondent autour des arbres et clignent. */
  private luciolesPlus(g: CanvasRenderingContext2D, L: Lutins, cam: Camera, w: number, h: number, t: number, f: number, eau: PointsBiome, c: Coul, style: Style): void {
    const n = Math.max(1, Math.round(Math.min(eau.fn * 2, LUCIOLES_PLUS_MAX) * Math.min(1, f)));
    const encre = style === 'encre';
    const R = Math.max(14, cam.zoom * 1.2);
    if (!encre) g.globalCompositeOperation = 'lighter';
    g.fillStyle = c.luciolePlus;
    for (let i = 0; i < n; i++) {
      const j = (i * 3 + 1) % eau.fn;
      const v = 0.6 + 0.8 * hash01(i * 9 + 2301), p = hash01(i * 9 + 2302) * TAU;
      const wx = eau.fx[j] + (hash01(i * 9 + 2303) - 0.5) * 3.4 + 0.9 * Math.sin(t * 0.4 * v + p) + 0.35 * Math.sin(t * 1.1 * v + p * 3);
      const wy = eau.fy[j] + (hash01(i * 9 + 2304) - 0.5) * 2.6 + 0.7 * Math.cos(t * 0.33 * v + p * 2) - 0.3;
      const x = cam.sx(wx), y = cam.sy(wy);
      if (x < -R || x > w + R || y < -R || y > h + R) continue;
      const pu = pulseChampi(i + 40, t * 1.3);
      const a = f * (0.15 + 0.85 * pu);
      if (a < 0.05) continue;
      g.globalAlpha = Math.min(1, a);
      if (encre) { g.fillRect(x - 1.2, y - 1.2, 2.6, 2.6); continue; }
      const sz = R * (0.45 + 0.35 * pu);
      g.drawImage(L.luciole, x - sz, y - sz, sz * 2, sz * 2);
    }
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
