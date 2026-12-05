/**
 * Arbre-monde : dessin de la merveille. Un arbre organique colossal, vu comme un lutin dressé sur sa tuile : racines qui
 * s'étalent sur le sol, tronc veiné qui monte, couronne de lobes qui pulse dans la teinte de la colonie, spores lumineuses.
 * Pendant le chantier, un échafaudage de chair monte avec la pousse ; abattu, il laisse une ruine calcinée.
 *
 * Tout est du dessin pur (aucun accès à l'état du jeu) et déterministe : les écarts d'un lobe, d'une racine ou d'une spore
 * viennent de tables fixes. `t` (secondes) anime : en Effets réduits l'appelant passe 0, et plus rien ne bouge ni ne pulse
 * (les spores restent figées en place). Les couleurs de la chair passent par `teinter`, donc suivent la teinte choisie et
 * les modes de couleurs ; seuls quelques éclats (lueur claire) sont posés en blanc teinté.
 */
import { OUTLINE, shade } from './shapes';
import { teinter as tc, teinterEtre as te, teinterRgba as ra } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Hauteur du tronc (tuiles), rayon de la couronne et portée des racines : l'arbre tient dans environ 12 x 14 tuiles. */
export const ARBRE_DIM = { tronc: 6.4, couronne: 2.7, racines: 5, large: 7, haut: 12.5 };

/** Couronne : centre (en tuiles, relatif au sommet du tronc), rayon, phase de pulsation. */
const LOBES: readonly (readonly [number, number, number, number])[] = [
  [0, -1.2, 2.5, 0.0], [-2.1, -0.4, 1.9, 1.1], [2.2, -0.5, 1.95, 2.3], [-1.3, -2.2, 1.7, 3.4], [1.4, -2.3, 1.75, 4.2],
  [-3.0, 0.7, 1.35, 5.0], [3.1, 0.6, 1.4, 0.7], [0, -3.2, 1.5, 2.9], [-0.5, 0.2, 1.8, 1.6],
];
/** Racines : angle sur le sol (0 : à l'est), longueur relative, courbure. */
const RACINES: readonly (readonly [number, number, number])[] = [
  [0.1, 1.0, 0.5], [0.85, 0.8, -0.4], [1.55, 0.7, 0.3], [2.3, 0.95, -0.5], [3.05, 1.0, 0.4], [3.8, 0.75, -0.3], [4.55, 0.65, 0.4], [5.4, 0.9, -0.45],
];
/** Spores : abscisse relative, phase de montée, vitesse. */
const SPORES: readonly (readonly [number, number, number])[] = [
  [-2.6, 0.05, 0.55], [-1.7, 0.4, 0.4], [-0.6, 0.75, 0.5], [0.4, 0.2, 0.45], [1.5, 0.6, 0.6], [2.5, 0.9, 0.35],
  [-3.2, 0.5, 0.42], [3.3, 0.3, 0.5], [-0.1, 0.55, 0.38], [1.0, 0.95, 0.47], [-1.2, 0.1, 0.52], [2.0, 0.7, 0.41],
];

function disque(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
}

/** Vrai si un point (relatif à la base de l'arbre, en tuiles) est dans l'emprise de l'arbre : sert au culling et aux tests. */
export function dansEmprise(dx: number, dy: number): boolean {
  return dx >= -ARBRE_DIM.large && dx <= ARBRE_DIM.large && dy >= -ARBRE_DIM.haut && dy <= ARBRE_DIM.racines * 0.6;
}

/** Une racine : courbe sombre puis clair, de la base vers l'extérieur, aplatie (vue de dessus du sol). */
function racine(g: Ctx, a: number, len: number, bend: number, col: string, veine: number): void {
  const L = len * ARBRE_DIM.racines;
  const ex = Math.cos(a) * L, ey = Math.sin(a) * L * 0.42;
  const mx = Math.cos(a + bend) * L * 0.55, my = Math.sin(a + bend) * L * 0.55 * 0.42;
  g.lineCap = 'round';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.62;
  g.beginPath(); g.moveTo(0, 0.1); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
  g.strokeStyle = shade(col, -0.3); g.lineWidth = 0.46;
  g.stroke();
  g.strokeStyle = shade(col, 0.1); g.lineWidth = 0.2;
  g.stroke();
  if (veine > 0) {
    g.strokeStyle = ra(255, 170, 225, veine); g.lineWidth = 0.07;
    g.stroke();
  }
  g.lineCap = 'butt';
}

/** Contour du tronc à la hauteur h (0 : base, 1 : sommet) : demi-largeur en tuiles, avec une légère ondulation. */
function demiLargeur(h: number): number {
  return 1.2 - 0.55 * h + 0.35 * Math.pow(1 - h, 4);
}

/** Chemin du tronc jusqu'à la fraction `p` (0 à 1) de sa hauteur. */
function cheminTronc(g: Ctx, p: number, sway: number): void {
  const n = 8;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const h = (i / n) * p;
    const y = -ARBRE_DIM.tronc * h;
    const x = -demiLargeur(h) + sway * h * h;
    if (i === 0) g.moveTo(x, 0.25); else g.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const h = (i / n) * p;
    const y = -ARBRE_DIM.tronc * h;
    g.lineTo(demiLargeur(h) + sway * h * h, i === 0 ? 0.25 : y);
  }
  g.closePath();
}

/**
 * L'arbre. (x, y) : centre de la tuile de pose (la base du tronc), u : échelle (1 = une tuile), t : secondes (0 : rien ne
 * bouge), prog : avancement du chantier de 0 à 1 (1 : achevé), pv : part de vie restante (0 à 1), col : couleur de la chair.
 * Dessine à partir de la base vers le haut (le sommet est à environ 12 tuiles au-dessus de la tuile).
 */
export function drawArbreMonde(g: Ctx, x: number, y: number, u: number, t: number, prog: number, pv: number, col: string): void {
  col = te(col);
  const p = Math.max(0.04, Math.min(1, prog));
  const fini = prog >= 1;
  const anime = t !== 0;
  const pouls = anime ? 0.5 + 0.5 * Math.sin(t * 1.7) : 0.5;
  const sway = anime ? Math.sin(t * 0.6) * 0.16 : 0;
  g.save();
  g.translate(x, y); g.scale(u, u);
  g.lineJoin = 'round';

  // ombre portée sur le sol, large
  g.fillStyle = 'rgba(8,4,10,0.32)';
  g.beginPath(); g.ellipse(0.4, 0.45, 3.2 + 1.6 * p, 0.95 + 0.4 * p, 0, 0, TAU); g.fill();

  // racines : elles s'étalent avec le chantier
  const rp = 0.25 + 0.75 * p;
  for (let i = 0; i < RACINES.length; i++) {
    const [a, len, bend] = RACINES[i];
    racine(g, a, len * rp, bend, col, fini ? 0.3 + 0.35 * (anime ? 0.5 + 0.5 * Math.sin(t * 1.7 - i * 0.7) : 0.5) : 0.12);
  }
  // nœuds de racines : petites boules lumineuses au bout des plus longues
  if (fini) {
    g.fillStyle = ra(255, 190, 235, 0.55 + 0.25 * pouls);
    for (let i = 0; i < RACINES.length; i += 2) {
      const [a, len] = RACINES[i];
      disque(g, Math.cos(a) * len * ARBRE_DIM.racines * rp, Math.sin(a) * len * ARBRE_DIM.racines * rp * 0.42, 0.16); g.fill();
    }
  }

  // le fantôme de l'arbre fini, pendant le chantier : on voit où il va monter
  if (!fini) {
    g.globalAlpha = 0.22;
    g.strokeStyle = tc('#f0b4dc'); g.lineWidth = 0.06; g.setLineDash([0.28, 0.24]);
    cheminTronc(g, 1, 0); g.stroke();
    g.beginPath(); g.ellipse(0, -ARBRE_DIM.tronc - 1.3, ARBRE_DIM.couronne + 1.2, ARBRE_DIM.couronne + 0.6, 0, 0, TAU); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }

  // tronc : dégradé de profondeur, contour sombre, veines qui luisent
  const tp = Math.min(1, p / 0.62);
  const gr = g.createLinearGradient(-1.4, 0, 1.4, 0);
  gr.addColorStop(0, shade(col, -0.55)); gr.addColorStop(0.35, shade(col, -0.12)); gr.addColorStop(0.62, shade(col, 0.1)); gr.addColorStop(1, shade(col, -0.5));
  g.fillStyle = gr; g.strokeStyle = OUTLINE; g.lineWidth = 0.13;
  cheminTronc(g, tp, sway); g.fill(); g.stroke();
  // écorce : arcs sombres en travers
  g.strokeStyle = ra(20, 6, 22, 0.35); g.lineWidth = 0.05;
  for (let k = 1; k < 9; k++) {
    const h = (k / 9) * tp;
    const w = demiLargeur(h);
    const cy = -ARBRE_DIM.tronc * h;
    g.beginPath(); g.moveTo(-w * 0.85 + sway * h * h, cy + 0.05); g.quadraticCurveTo(sway * h * h, cy - 0.28 * (k % 2 ? 1 : -1), w * 0.85 + sway * h * h, cy + 0.05); g.stroke();
  }
  // veines : trois lignes sinueuses qui luisent, une impulsion claire qui monte
  for (let v = 0; v < 3; v++) {
    const off = (v - 1) * 0.42;
    g.strokeStyle = ra(255, 150, 215, (fini ? 0.5 : 0.28) + (fini ? 0.25 * pouls : 0)); g.lineWidth = 0.075;
    g.beginPath();
    for (let i = 0; i <= 10; i++) {
      const h = (i / 10) * tp;
      const px = off * (1 - 0.5 * h) + Math.sin(h * 7 + v * 2) * 0.12 + sway * h * h;
      const py = -ARBRE_DIM.tronc * h;
      if (i === 0) g.moveTo(px, 0.1); else g.lineTo(px, py);
    }
    g.stroke();
    if (anime && fini) {
      const h = (((t * 0.32 + v * 0.33) % 1) * tp);
      const px = off * (1 - 0.5 * h) + Math.sin(h * 7 + v * 2) * 0.12 + sway * h * h;
      g.fillStyle = tc('#ffe4f6');
      disque(g, px, -ARBRE_DIM.tronc * h, 0.11); g.fill();
    }
  }

  // branches maîtresses : de l'arbre vers les lobes (une fois le tronc arrivé au tiers du chantier)
  const cp = Math.max(0, Math.min(1, (p - 0.5) / 0.5));
  const top = -ARBRE_DIM.tronc + 0.1;
  if (cp > 0) {
    g.lineCap = 'round';
    for (let i = 1; i < LOBES.length; i++) {
      const [lx, ly] = LOBES[i];
      const ex = lx * cp * 0.9 + sway, ey = top + (ly + 0.3) * cp * 0.7;
      g.strokeStyle = OUTLINE; g.lineWidth = 0.34;
      g.beginPath(); g.moveTo(sway, top + 0.9); g.quadraticCurveTo(ex * 0.35, ey + 0.8, ex, ey); g.stroke();
      g.strokeStyle = shade(col, -0.18); g.lineWidth = 0.2;
      g.stroke();
    }
    g.lineCap = 'butt';
  }

  // couronne : lobes qui se chevauchent, du fond vers l'avant ; elle pulse (échelle et lueur) quand l'arbre est fini
  if (cp > 0) {
    const cx = sway, cy = top;
    // halo
    if (fini) {
      const R = ARBRE_DIM.couronne + 2.6;
      const hg = g.createRadialGradient(cx, cy - 1.5, 0.3, cx, cy - 1.5, R);
      hg.addColorStop(0, ra(255, 120, 200, 0.22 + 0.12 * pouls)); hg.addColorStop(1, ra(255, 120, 200, 0));
      g.fillStyle = hg; disque(g, cx, cy - 1.5, R); g.fill();
    }
    for (let i = 0; i < LOBES.length; i++) {
      const [lx, ly, lr, ph] = LOBES[i];
      const s = cp * (fini && anime ? 1 + 0.035 * Math.sin(t * 1.6 + ph) : 1);
      const px = cx + lx * cp, py = cy + ly * cp;
      const r = lr * s;
      g.fillStyle = OUTLINE; disque(g, px, py + 0.06, r + 0.07); g.fill();
      const clair = 0.02 + 0.07 * (i % 3) + (fini ? 0.07 * pouls : 0);
      g.fillStyle = shade(col, clair);
      disque(g, px, py, r); g.fill();
      // reflet en haut à gauche, creux en bas à droite
      g.fillStyle = shade(col, 0.28 + (fini ? 0.1 * pouls : 0));
      g.globalAlpha = 0.5;
      disque(g, px - r * 0.28, py - r * 0.3, r * 0.5); g.fill();
      g.fillStyle = shade(col, -0.4);
      g.globalAlpha = 0.28;
      disque(g, px + r * 0.3, py + r * 0.34, r * 0.55); g.fill();
      g.globalAlpha = 1;
    }
    // nervures et fruits lumineux dans la couronne
    if (fini) {
      for (let i = 0; i < LOBES.length; i += 2) {
        const [lx, ly, lr, ph] = LOBES[i];
        const px = cx + lx * cp, py = cy + ly * cp;
        const a = 0.55 + 0.35 * (anime ? Math.sin(t * 2.1 + ph) : 0);
        g.fillStyle = ra(255, 225, 245, a);
        disque(g, px + lr * 0.2, py + lr * 0.1, 0.13); g.fill();
        g.fillStyle = ra(255, 130, 210, a * 0.5);
        disque(g, px + lr * 0.2, py + lr * 0.1, 0.3); g.fill();
      }
    }
  }

  // spores lumineuses qui montent autour de la couronne (figées en place en Effets réduits)
  if (fini) {
    for (let i = 0; i < SPORES.length; i++) {
      const [sx, ph, sp] = SPORES[i];
      const f = anime ? (ph + t * sp * 0.18) % 1 : ph;
      const px = sx * (0.7 + 0.5 * f) + (anime ? Math.sin(t * 0.9 + i * 1.7) * 0.35 : 0);
      const py = -ARBRE_DIM.tronc - 1.0 - f * 5.2;
      const a = Math.sin(f * Math.PI);
      g.fillStyle = ra(255, 170, 230, 0.35 * a);
      disque(g, px, py, 0.32); g.fill();
      g.fillStyle = tc('#fff0fa');
      g.globalAlpha = 0.4 + 0.6 * a;
      disque(g, px, py, 0.1); g.fill();
      g.globalAlpha = 1;
    }
  }

  // échafaudage de chair : montants et croisillons autour du tronc, jusqu'à la hauteur atteinte
  if (!fini) {
    const hh = ARBRE_DIM.tronc * Math.min(1, p / 0.62 + 0.12);
    const os = shade(col, 0.4);
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      const bx = side * 2.0;
      g.strokeStyle = OUTLINE; g.lineWidth = 0.2;
      g.beginPath(); g.moveTo(bx, 0.35); g.lineTo(bx * 0.82, -hh); g.stroke();
      g.strokeStyle = os; g.lineWidth = 0.1;
      g.stroke();
    }
    const paliers = Math.max(1, Math.floor(hh / 1.1));
    for (let k = 0; k <= paliers; k++) {
      const yy = -(k / paliers) * hh;
      const wl = 2.0 - 0.18 * (k / paliers) * 2;
      g.strokeStyle = OUTLINE; g.lineWidth = 0.16;
      g.beginPath(); g.moveTo(-wl, yy); g.lineTo(wl, yy); g.stroke();
      g.strokeStyle = os; g.lineWidth = 0.075;
      g.stroke();
      if (k < paliers) {
        const y2 = -((k + 1) / paliers) * hh, w2 = 2.0 - 0.18 * ((k + 1) / paliers) * 2;
        g.strokeStyle = shade(col, 0.2); g.lineWidth = 0.06;
        g.beginPath(); g.moveTo(-wl, yy); g.lineTo(w2, y2); g.moveTo(wl, yy); g.lineTo(-w2, y2); g.stroke();
      }
    }
    g.lineCap = 'butt';
    // la pointe du chantier : une lueur de travail qui bat
    const wy = -hh;
    g.fillStyle = ra(255, 220, 240, 0.5 + (anime ? 0.3 * Math.sin(t * 5) : 0));
    disque(g, 0, wy, 0.28); g.fill();
    g.fillStyle = ra(255, 140, 210, 0.25);
    disque(g, 0, wy, 0.75); g.fill();
  }

  // blessures : l'arbre très abîmé se craquelle et s'assombrit
  if (pv < 0.5) {
    g.fillStyle = 'rgba(10,4,10,' + ((0.5 - pv) * 0.6).toFixed(3) + ')';
    cheminTronc(g, tp, sway); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = 0.07;
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const yy = -0.9 - k * 1.3;
      g.moveTo(-0.5 + (k % 2) * 0.4, yy); g.lineTo(0.1 + (k % 2) * 0.2, yy - 0.5); g.lineTo(-0.2, yy - 0.95);
    }
    g.stroke();
  }
  g.restore();
}

/** Marqueur de vue lointaine : une grosse pastille de couronne et un anneau (pointillé tant que le chantier dure). */
export function drawArbreLoin(g: Ctx, x: number, y: number, prog: number, col: string, ruine = false): void {
  col = te(col);
  const fini = prog >= 1;
  g.save();
  g.lineJoin = 'round';
  g.fillStyle = OUTLINE; disque(g, x, y - 0.6, 1.75); g.fill();
  g.fillStyle = ruine ? tc('#4a3446') : shade(col, fini ? 0.05 : -0.25);
  disque(g, x, y - 0.6, 1.5); g.fill();
  if (!ruine) {
    g.fillStyle = shade(col, 0.32); g.globalAlpha = 0.6;
    disque(g, x - 0.4, y - 1.0, 0.7); g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = tc('#ffd0ee'); g.lineWidth = 0.18;
    if (!fini) g.setLineDash([0.45, 0.35]);
    disque(g, x, y - 0.6, 2.25); g.stroke();
    g.setLineDash([]);
  }
  g.restore();
}

/** Ruine d'un Arbre-monde abattu : souche brisée et calcinée, racines mortes, cendres. `t` : secondes (0 : braises figées). */
export function drawArbreRuine(g: Ctx, x: number, y: number, u: number, t: number): void {
  g.save();
  g.translate(x, y); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // cendres au sol
  g.fillStyle = 'rgba(14,8,14,0.4)';
  g.beginPath(); g.ellipse(0.2, 0.35, 3.4, 1.15, 0, 0, TAU); g.fill();
  // racines mortes : grises et brisées
  const os = tc('#4a3a46'), cl = tc('#6e5a68');
  for (let i = 0; i < RACINES.length; i += 1) {
    const [a, len, bend] = RACINES[i];
    const L = len * ARBRE_DIM.racines * 0.55;
    const ex = Math.cos(a) * L, ey = Math.sin(a) * L * 0.42;
    const mx = Math.cos(a + bend) * L * 0.55, my = Math.sin(a + bend) * L * 0.55 * 0.42;
    g.strokeStyle = OUTLINE; g.lineWidth = 0.5;
    g.beginPath(); g.moveTo(0, 0.1); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    g.strokeStyle = os; g.lineWidth = 0.32; g.stroke();
    g.strokeStyle = cl; g.lineWidth = 0.1; g.stroke();
  }
  // souche : un tronc coupé court, sommet en dents de scie
  const w = 1.2;
  const dents = [-1.0, -0.55, -0.9, -0.2, -1.35, 0.1, -0.85, 0.5, -1.1, 0.9, -0.7];
  g.beginPath();
  g.moveTo(-w - 0.15, 0.3);
  g.lineTo(-w, -0.6);
  for (let i = 0; i < dents.length; i += 2) g.lineTo(-w + (i / (dents.length - 1)) * 2 * w, dents[i] - 0.3);
  g.lineTo(w, -0.7);
  g.lineTo(w + 0.15, 0.3);
  g.closePath();
  const gr = g.createLinearGradient(-w, 0, w, 0);
  gr.addColorStop(0, tc('#1c1018')); gr.addColorStop(0.5, tc('#4a3446')); gr.addColorStop(1, tc('#1c1018'));
  g.fillStyle = gr; g.strokeStyle = OUTLINE; g.lineWidth = 0.12; g.fill(); g.stroke();
  // fibres brisées sur le dessus
  g.strokeStyle = tc('#7a6272'); g.lineWidth = 0.06;
  g.beginPath(); g.moveTo(-0.6, -0.9); g.lineTo(-0.5, -1.5); g.moveTo(0.1, -0.8); g.lineTo(0.3, -1.7); g.moveTo(0.7, -0.8); g.lineTo(0.62, -1.25); g.stroke();
  // une grosse branche tombée
  g.strokeStyle = OUTLINE; g.lineWidth = 0.46;
  g.beginPath(); g.moveTo(1.5, 0.4); g.lineTo(3.4, 0.9); g.stroke();
  g.strokeStyle = os; g.lineWidth = 0.28; g.stroke();
  // braises qui couvent (figées en Effets réduits)
  const b = t === 0 ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.3);
  g.fillStyle = ra(255, 110, 70, 0.35 + 0.35 * b);
  for (const [bx, by] of [[-0.5, -0.5], [0.4, -0.3], [-0.9, 0.1], [0.9, 0.05]] as const) { disque(g, bx, by, 0.09); g.fill(); }
  g.restore();
}
