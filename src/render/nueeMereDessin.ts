/**
 * Dessin de la Nuée-mère : une immense raie organique vue de dessus, vers l'est dans son repère local. Deux grandes ailes
 * (nageoires pectorales) qui ondulent d'avant en arrière en se propageant de l'épaule vers la pointe, un corps losangé à
 * l'arête dorsale, deux lobes de tête qui s'ouvrent devant, une longue queue fouettante, des rangées de motifs
 * bioluminescents qui pulsent, et, sous le ventre, une fente par où sortent les petites bibittes.
 *
 * Point faible lisible : pendant les largages (`ouvert` de 0 à 1) la fente s'ouvre, luit d'orange vif, des chairs rouges
 * apparaissent autour et un halo pulse ; fermée, le dos est couvert de plaques sombres (la carapace). Les bibittes qui
 * s'échappent sont de petits losanges clairs, ailes battantes, qui s'écartent du ventre.
 *
 * Tout est tracé en vectoriel à chaque image (une seule créature à l'écran, quelques dizaines de chemins) : aucun lutin,
 * aucune allocation de tableau. Les teintes partent de la couleur reçue (déjà teintée par la colonie ou le mode de couleurs)
 * et de `teinter` pour les lueurs. Néon : lueurs plus vives et contour sombre ; Encre : aplats pâles, contour à la plume,
 * hachures, sans lueur. Effets réduits (`calm`) : ailes, motifs et bibittes figés, ni halo pulsant ni traînée.
 */
import type { Style } from './style';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUTLINE = '#0e1418';

/** Ce que la silhouette lit de la Nuée-mère. */
export interface EtatNuee {
  /** ventre ouvert : 0 (fermé, carapace) à 1 (largage en cours) */
  ouvert: number;
  /** 0 à 1 : avancement du cycle de largage, anime la sortie des bibittes */
  salve: number;
  /** Effets réduits : tout est figé */
  calm: boolean;
  style: Style;
  /** altitude : 1 en croisière (l'ombre est loin) */
  alt: number;
}

/** Demi-envergure en tuiles : sert au cadrage, au rayon de sélection et aux marges de visibilité. */
export const NUEE_ENVERGURE = 5.2;
/** Longueur du corps, de la pointe de la tête au départ de la queue, en tuiles. */
export const NUEE_LONGUEUR = 6.4;

function ton(hex: string, k: number): string {
  if (hex.length !== 7 || hex.charCodeAt(0) !== 35) return hex;
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Dégradé linéaire entre deux points ; une couleur unie (la médiane) si le contexte ne sait pas en faire. */
function degrade(g: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient | string {
  const gr = typeof g.createLinearGradient === 'function' ? g.createLinearGradient(x0, y0, x1, y1) : undefined;
  if (!gr || typeof gr.addColorStop !== 'function') return stops[Math.floor(stops.length / 2)][1];
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

/**
 * Profil d'une aile à l'abscisse s (0 : épaule, 1 : pointe) : { b } bord d'attaque, { f } bord de fuite, en unités locales
 * (x vers l'avant, y vers le flanc). `ph` : phase de l'ondulation ; la vague part de l'épaule et gagne la pointe, où elle bat
 * plus large (la pointe avance et recule, l'aile semble se plier en perspective).
 */
function profil(s: number, ph: number, out: number[]): void {
  const vague = Math.sin(ph - s * 2.6);
  const amp = 0.1 + 0.75 * s * s;
  // croissant de manta : le bord d'attaque file vers l'arrière, le bord de fuite reste presque droit, la corde s'effile vers la pointe
  const lead = 1.7 - 3.5 * Math.pow(s, 1.35) + vague * amp * 0.45;
  const feston = 0.09 * Math.sin(s * 21 + ph * 0.5) * s;
  const trail = -2.3 - 0.5 * Math.pow(s, 1.2) - 0.25 * Math.sin(Math.PI * s) + vague * amp * 0.85 + feston;
  out[0] = lead; out[1] = Math.min(trail, lead - 0.5);
}

const P_AILE = [0, 0];
const P_TACHE = [0, 0];
const PAS_AILE = 14;

/** Trace le contour d'une aile droite (y > 0) autour de l'origine, à l'échelle k ; `sg` : -1 pour l'aile gauche. */
function traceAile(g: Ctx, k: number, ph: number, sg: number, envergure: number): void {
  g.beginPath();
  profil(0, ph, P_AILE);
  g.moveTo(P_AILE[0] * k, 0);
  for (let i = 1; i <= PAS_AILE; i++) {
    const s = i / PAS_AILE;
    profil(s, ph, P_AILE);
    g.lineTo(P_AILE[0] * k, sg * s * envergure * k);
  }
  for (let i = PAS_AILE; i >= 0; i--) {
    const s = i / PAS_AILE;
    profil(s, ph, P_AILE);
    g.lineTo(P_AILE[1] * k, sg * s * envergure * k);
  }
  g.closePath();
}

/** Rangées de taches lumineuses le long d'une aile : trois rangs qui suivent l'ondulation, chaque tache pulse décalée. */
function motifsAile(g: Ctx, k: number, ph: number, sg: number, envergure: number, t: number, lum: string, calm: boolean, ouvert: number): void {
  g.fillStyle = lum;
  const ptr = P_TACHE;
  for (let rang = 0; rang < 3; rang++) {
    const n = 9 - rang * 2;
    for (let i = 1; i <= n; i++) {
      const s = (i / (n + 1)) * (0.95 - rang * 0.12);
      profil(s, ph, ptr);
      const mid = ptr[1] + (ptr[0] - ptr[1]) * (0.3 + rang * 0.22);
      const pulse = calm ? 0.6 : 0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.7 + rang);
      g.globalAlpha = 0.28 + 0.62 * pulse * (0.55 + 0.45 * ouvert);
      const r = (0.06 + 0.05 * (1 - s)) * k * (0.8 + 0.4 * pulse);
      g.beginPath(); g.arc(mid * k, sg * s * envergure * k, r, 0, TAU); g.fill();
    }
  }
  g.globalAlpha = 1;
}

/** Nervures de l'aile : quelques lignes de l'épaule vers le bord de fuite. */
function nervures(g: Ctx, k: number, ph: number, sg: number, envergure: number): void {
  const ptr = P_TACHE;
  g.beginPath();
  for (let j = 0; j < 5; j++) {
    const f = 0.2 + j * 0.16;
    g.moveTo(0.2 * k, sg * 0.1 * k);
    for (let i = 1; i <= 8; i++) {
      const s = (i / 8) * (0.35 + f * 0.65);
      profil(s, ph, ptr);
      g.lineTo((ptr[0] * (1 - f) + ptr[1] * f) * k, sg * s * envergure * k);
    }
  }
  g.stroke();
}

/** Une petite bibitte qui s'échappe du ventre : losange clair aux ailes qui battent, en repère local à (x, y). */
function bibitte(g: Ctx, x: number, y: number, r: number, a: number, bat: number, col: string): void {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = col;
  // deux ailes en goutte
  for (const s of [-1, 1]) {
    g.beginPath(); g.ellipse(-r * 0.1, s * r * 0.75, r * 0.55, r * (0.28 + 0.18 * bat), s * 0.5, 0, TAU); g.fill();
  }
  g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, 0, r * 0.7, r * 0.25, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff6c0'; g.beginPath(); g.arc(r * 0.45, 0, r * 0.14, 0, TAU); g.fill();
  g.restore();
}

/**
 * La Nuée-mère. (x, y) : son centre, `u` : l'échelle (1 en jeu), `ang` : son cap, `t` : horloge (0 : figée), `col` : sa couleur.
 * Sans `e` (icône du Codex) : croisière, ventre à demi ouvert pour montrer le point faible et les bibittes.
 */
export function drawNueeMere(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, e?: EtatNuee): void {
  const ouvert = e !== undefined ? e.ouvert : 0.65;
  const salve = e !== undefined ? e.salve : 0.5;
  const calm = e !== undefined ? e.calm : t === 0;
  const style: Style = e?.style ?? 'classique';
  const alt = e !== undefined ? e.alt : 1;
  const encre = style === 'encre', neon = style === 'neon';
  const k = u; // 1 unité locale = 1 tuile
  const A = NUEE_ENVERGURE;
  const T = calm ? 0 : t;
  const ph = T * 1.5; // ondulation lente, majestueuse

  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';

  // ------- ombre portée au sol : la même silhouette, décalée, étirée, plus diffuse quand elle vole haut
  g.save();
  g.translate(x + (0.9 + 1.4 * alt) * u, y + (1.4 + 2.2 * alt) * u); g.rotate(ang);
  g.fillStyle = `rgba(6,10,12,${(encre ? 0.2 : 0.3 - 0.07 * alt).toFixed(3)})`;
  g.scale(1.05, 1);
  traceAile(g, k, ph * 0.5, 1, A * 0.97); g.fill();
  traceAile(g, k, ph * 0.5, -1, A * 0.97); g.fill();
  g.beginPath(); g.ellipse(-0.2 * k, 0, 1.9 * k, 0.9 * k, 0, 0, TAU); g.fill();
  g.restore();

  g.translate(x, y); g.rotate(ang);

  // ------- queue : un long fouet qui ondule, deux anneaux de sections
  g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * k;
  g.fillStyle = ton(col, -0.25);
  const qn = 14;
  g.beginPath();
  g.moveTo(-1.9 * k, 0);
  for (let i = 1; i <= qn; i++) {
    const f = i / qn;
    g.lineTo((-1.9 - f * 4.2) * k, Math.sin(T * 1.6 - f * 3.4) * 0.5 * f * k + (0.28 * (1 - f) + 0.02) * k);
  }
  for (let i = qn; i >= 1; i--) {
    const f = i / qn;
    g.lineTo((-1.9 - f * 4.2) * k, Math.sin(T * 1.6 - f * 3.4) * 0.5 * f * k - (0.28 * (1 - f) + 0.02) * k);
  }
  g.closePath(); g.fill(); g.stroke();
  if (!encre) {
    g.fillStyle = tc('#9affd8'); g.globalAlpha = calm ? 0.7 : 0.45 + 0.4 * Math.sin(T * 2.4);
    for (let i = 2; i < qn; i += 3) {
      const f = i / qn;
      g.beginPath(); g.arc((-1.9 - f * 4.2) * k, Math.sin(T * 1.6 - f * 3.4) * 0.5 * f * k, 0.05 * k, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  // ------- ailes
  const lumCol = encre ? '#22313a' : tc('#7affd8');
  for (const sg of [1, -1]) {
    traceAile(g, k, ph, sg, A);
    const gr = degrade(g, 0, 0, 0, sg * A * k, [[0, ton(col, encre ? 0.2 : 0.1)], [0.5, ton(col, encre ? 0.45 : 0.28)], [1, ton(col, encre ? 0.6 : 0.5)]]);
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * k * (encre ? 1.5 : 1);
    g.stroke();
    // membrane : reflet clair sur la moitié avant, nervures
    g.save(); traceAile(g, k, ph, sg, A); g.clip();
    g.globalAlpha = encre ? 0.12 : 0.2; g.fillStyle = ton(col, 0.55);
    g.beginPath(); g.ellipse(0.3 * k, sg * A * 0.35 * k, 0.6 * k, A * 0.4 * k, 0, 0, TAU); g.fill();
    g.globalAlpha = encre ? 0.7 : 0.5; g.strokeStyle = encre ? OUTLINE : ton(col, -0.5); g.lineWidth = 0.035 * k;
    nervures(g, k, ph, sg, A);
    g.restore();
    g.globalAlpha = 1;
    // taches bioluminescentes
    if (!encre) motifsAile(g, k, ph, sg, A, T, lumCol, calm, ouvert);
    else {
      // Encre : hachures sombres au lieu des lueurs
      g.strokeStyle = OUTLINE; g.lineWidth = 0.03 * k; g.globalAlpha = 0.55;
      g.beginPath();
      for (let i = 1; i < 14; i++) {
        const sf = i / 15, p = P_AILE;
        profil(sf, ph, p);
        g.moveTo(p[1] * k, sg * sf * A * k); g.lineTo((p[1] + (p[0] - p[1]) * 0.25) * k, sg * sf * A * k);
      }
      g.stroke(); g.globalAlpha = 1;
    }
  }

  // ------- corps losangé et lobes de tête
  const cx0 = 2.2, cx1 = -1.9;
  g.fillStyle = degrade(g, 0, -1.3 * k, 0, 1.3 * k, [[0, ton(col, -0.3)], [0.5, ton(col, encre ? 0.4 : 0.1)], [1, ton(col, -0.3)]]);
  g.strokeStyle = OUTLINE; g.lineWidth = 0.08 * k * (encre ? 1.4 : 1);
  g.beginPath();
  g.moveTo(cx0 * k, 0);
  g.quadraticCurveTo(1.2 * k, -1.35 * k, -0.5 * k, -1.2 * k);
  g.quadraticCurveTo(cx1 * k, -0.6 * k, cx1 * k, 0);
  g.quadraticCurveTo(cx1 * k, 0.6 * k, -0.5 * k, 1.2 * k);
  g.quadraticCurveTo(1.2 * k, 1.35 * k, cx0 * k, 0);
  g.closePath(); g.fill(); g.stroke();
  // lobes céphaliques : deux cornes souples devant la tête qui se déploient avec l'ouverture du ventre
  const lobe = 0.25 + 0.55 * ouvert + (calm ? 0 : 0.08 * Math.sin(T * 1.8));
  g.fillStyle = ton(col, 0.1);
  for (const sg of [1, -1]) {
    g.beginPath();
    g.moveTo(1.75 * k, sg * 0.25 * k);
    g.quadraticCurveTo(2.6 * k, sg * (0.5 + lobe) * k, 3.3 * k, sg * (0.35 + lobe * 1.4) * k);
    g.quadraticCurveTo(2.7 * k, sg * (0.25 + lobe * 0.5) * k, 2.2 * k, sg * 0.1 * k);
    g.closePath(); g.fill(); g.stroke();
  }
  // carapace du dos : plaques sombres en chevrons, d'autant plus visibles que le ventre est fermé
  const carapace = 1 - ouvert;
  if (carapace > 0.02) {
    g.globalAlpha = 0.25 + 0.7 * carapace;
    g.fillStyle = encre ? '#8a8f8c' : ton(col, -0.55);
    for (let i = 0; i < 5; i++) {
      const px = (1.4 - i * 0.62) * k, w = (0.95 - i * 0.1) * k;
      g.beginPath();
      g.moveTo(px + 0.35 * k, 0);
      g.quadraticCurveTo(px, -w * 0.9, px - 0.3 * k, -w * 0.78);
      g.quadraticCurveTo(px - 0.05 * k, 0, px - 0.3 * k, w * 0.78);
      g.quadraticCurveTo(px, w * 0.9, px + 0.35 * k, 0);
      g.closePath(); g.fill(); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // arête dorsale lumineuse
  g.strokeStyle = lumCol; g.globalAlpha = encre ? 0.9 : calm ? 0.7 : 0.55 + 0.35 * Math.sin(T * 2);
  g.lineWidth = 0.06 * k;
  g.beginPath(); g.moveTo(2.0 * k, 0); g.lineTo(-1.7 * k, 0); g.stroke();
  g.globalAlpha = 1;
  // yeux : deux perles sombres sur les lobes, un reflet pâle
  for (const sg of [1, -1]) {
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(1.5 * k, sg * 0.55 * k, 0.17 * k, 0.12 * k, sg * 0.3, 0, TAU); g.fill();
    g.fillStyle = tc('#e8fff4'); g.beginPath(); g.arc(1.55 * k, sg * 0.53 * k, 0.045 * k, 0, TAU); g.fill();
  }

  // ------- le ventre : la fente, point faible. Au repos un trait sombre ; ouverte, une bouche lumineuse qui laisse sortir les bibittes
  const fw = (0.1 + 1.0 * ouvert) * k;
  const fenteX = -0.2 * k, fenteL = 1.5 * k;
  if (ouvert > 0.02) {
    if (!encre && !calm) {
      // halo orangé qui pulse autour de la fente
      const pul = 0.5 + 0.5 * Math.sin(T * 5);
      for (let i = 0; i < 3; i++) {
        g.fillStyle = `rgba(255,${120 + i * 30},60,${((0.1 + 0.05 * pul) * ouvert).toFixed(3)})`;
        g.beginPath(); g.ellipse(fenteX, 0, fenteL * (1.45 - i * 0.2), fw * (2.3 - i * 0.4), 0, 0, TAU); g.fill();
      }
    }
    // chairs rouges autour
    g.fillStyle = encre ? '#444' : '#7a1a22';
    g.beginPath(); g.ellipse(fenteX, 0, fenteL * 0.62, fw * 0.9 + 0.05 * k, 0, 0, TAU); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * k; g.stroke();
    // l'intérieur brûle d'orangé vif
    g.fillStyle = encre ? '#e8e0cc' : neon ? '#ffe0a0' : '#ffb45c';
    g.beginPath(); g.ellipse(fenteX, 0, fenteL * 0.5, fw * 0.62, 0, 0, TAU); g.fill();
    g.fillStyle = encre ? '#fff' : '#fff2c4';
    g.beginPath(); g.ellipse(fenteX, 0, fenteL * 0.3, fw * 0.28, 0, 0, TAU); g.fill();
    // les bibittes qui s'échappent : elles partent du ventre en s'écartant vers l'avant et les flancs
    if (ouvert > 0.3) {
      const nb = 7;
      for (let i = 0; i < nb; i++) {
        const f = ((salve * 3 + i / nb) % 1);
        const dir = (i % 2 === 0 ? 1 : -1) * (0.45 + 0.3 * ((i * 37) % 10) / 10);
        const dist = f * (2.6 + (i % 3) * 0.7) * k;
        const bx = fenteX + Math.cos(dir) * dist * 0.8 + (i % 3 - 1) * 0.15 * k;
        const by = Math.sin(dir) * dist * 1.1;
        g.globalAlpha = Math.min(1, f * 4) * (1 - 0.35 * f) * Math.min(1, ouvert * 1.4);
        bibitte(g, bx, by, (0.17 + 0.05 * (1 - f)) * k, dir, calm ? 0.5 : 0.5 + 0.5 * Math.sin(T * 22 + i * 1.7), encre ? '#c9c1a5' : tc('#bff8ff'));
      }
      g.globalAlpha = 1;
    }
  } else {
    g.strokeStyle = OUTLINE; g.lineWidth = 0.05 * k;
    g.beginPath(); g.moveTo(fenteX - fenteL * 0.5, 0); g.lineTo(fenteX + fenteL * 0.5, 0); g.stroke();
  }

  // ------- lueur de contour (Néon) : un liseré clair le long du bord des ailes
  if (neon) {
    g.strokeStyle = tc('#7affd8'); g.globalAlpha = 0.55; g.lineWidth = 0.05 * k;
    for (const sg of [1, -1]) { traceAile(g, k, ph, sg, A); g.stroke(); }
    g.globalAlpha = 1;
  }
  g.restore();
}
