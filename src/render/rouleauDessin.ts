/**
 * Rouleau-forge : dessins par code.
 *
 * Le corps (deux rouleaux compacteurs d'acier, châssis orange, cabine, cheminée, soupape rouge sur le dos) est un lutin pré-rendu
 * comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui dépend de la phase (fumée noire de la chauffe, vapeur blanche
 * et ondes du sifflet à la soupape, lueur de la soupape) se trace en direct par-dessus (`surcoucheRouleau`) : tout y est calculé
 * depuis le temps de l'écran, sans aucun tirage au sort.
 */
import { anneauDanger, coulDanger } from './signauxBoss';
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** demi-longueur et demi-largeur du corps (tuiles), rouleaux compris */
export const ROULEAU_L = 2.9;
export const ROULEAU_W = 2.1;
/** demi-côté du lutin (tuiles) : la cheminée et les rouleaux y tiennent */
export const ROULEAU_DEMI = 3.6;
/** position de la soupape et de la cheminée dans le repère de l'engin (cap vers +x) */
const SOUPAPE_X = -0.95;
const CHEMINEE_X = 0.55;

/** Corps du Rouleau-forge, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile, t : temps (les rainures des rouleaux défilent). */
export function dessinerRouleau(g: Ctx, x: number, y: number, u: number, ang: number, t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous le châssis
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.roundRect(-2.35, -1.6, 4.7, 3.2, 0.3); g.fill();
  // deux rouleaux compacteurs : tambours d'acier qui dépassent de part et d'autre, rainurés
  const decal = (t * 0.9) % 0.4;
  for (const cx of [1.75, -1.85]) {
    g.fillStyle = '#7a8497';
    g.beginPath(); g.roundRect(cx - 0.55, -ROULEAU_W, 1.1, ROULEAU_W * 2, 0.16); g.fill(); g.stroke();
    g.fillStyle = '#a7b2c6';
    g.beginPath(); g.roundRect(cx - 0.4, -ROULEAU_W + 0.1, 0.4, ROULEAU_W * 2 - 0.2, 0.1); g.fill();
    if (fin) {
      g.strokeStyle = '#3c4658'; g.lineWidth = 0.05;
      g.beginPath();
      for (let k = -5; k <= 5; k++) { const yy = k * 0.4 + decal; if (Math.abs(yy) < ROULEAU_W - 0.08) { g.moveTo(cx - 0.55, yy); g.lineTo(cx + 0.55, yy); } }
      g.stroke();
      g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    }
    // bras de fourche de chaque côté
    g.fillStyle = shade(col, -0.35);
    for (const s of [-1, 1]) { g.beginPath(); g.roundRect(cx - 0.12, s * 1.15 - 0.2, 0.24, 0.55, 0.06); g.fill(); g.stroke(); }
  }
  // châssis orange
  g.fillStyle = col;
  g.beginPath(); g.roundRect(-1.45, -1.25, 2.9, 2.5, 0.28); g.fill(); g.stroke();
  // bandes de chantier jaune et noir sur les flancs
  if (fin) {
    g.save();
    g.beginPath(); g.roundRect(-1.45, -1.25, 2.9, 2.5, 0.28); g.clip();
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
      g.fillStyle = k % 2 === 0 ? '#f2c230' : '#1d2230';
      g.beginPath(); g.moveTo(-1.5 + k * 0.36, s * 1.25); g.lineTo(-1.14 + k * 0.36, s * 1.25); g.lineTo(-0.9 + k * 0.36, s * 0.92); g.lineTo(-1.26 + k * 0.36, s * 0.92); g.closePath(); g.fill();
    }
    g.restore();
  }
  // capot et cabine
  g.fillStyle = shade(col, 0.18);
  g.beginPath(); g.roundRect(-0.55, -0.85, 1.9, 1.7, 0.2); g.fill(); g.stroke();
  g.fillStyle = '#26324a';
  g.beginPath(); g.roundRect(0.7, -0.6, 0.5, 1.2, 0.1); g.fill(); g.stroke();
  g.fillStyle = '#bfe2ff';
  g.beginPath(); g.roundRect(0.85, -0.45, 0.22, 0.9, 0.06); g.fill();
  // cheminée : couronne sombre
  g.fillStyle = '#2a2f3c';
  g.beginPath(); g.arc(CHEMINEE_X, 0, 0.3, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#0d0f15';
  g.beginPath(); g.arc(CHEMINEE_X, 0, 0.17, 0, TAU); g.fill();
  // soupape rouge sur le dos : embase et bouchon
  g.fillStyle = '#5a1414';
  g.beginPath(); g.arc(SOUPAPE_X, 0, 0.5, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#d83a2a';
  g.beginPath(); g.arc(SOUPAPE_X, 0, 0.34, 0, TAU); g.fill();
  g.fillStyle = '#ff9a80';
  g.beginPath(); g.arc(SOUPAPE_X - 0.08, -0.08, 0.1, 0, TAU); g.fill();
  g.restore();
}

/** Vrai pendant la soupape ouverte. */
function ouverte(h: Human): boolean { return h.cd3 === 1; }
/** Avancement de la phase en cours, de 0 (début) à 1 (fin). */
function avancement(h: Human): number {
  const R = BOSS.rouleau;
  const total = ouverte(h) ? R.soupape : R.chauffe;
  return Math.max(0, Math.min(1, 1 - (h.cd2 ?? total) / total));
}

/**
 * Par-dessus le lutin : chauffe, fumée noire qui monte de la cheminée et soupape qui rougit de plus en plus ; soupape ouverte, panache de
 * vapeur blanche, lueur rouge de la soupape et anneaux du sifflet qui s'élargissent. (x, y, ang) : position et cap à l'écran. `calm` : Effets
 * réduits (rien d'animé : un halo fixe et une vapeur figée). `fin` : qualité haute (plus de bouffées).
 */
export function surcoucheRouleau(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const p = avancement(h);
  g.save();
  g.translate(x, y);
  const c = Math.cos(ang), s = Math.sin(ang);
  // point de l'engin (fx, fy) à l'écran, relatif au centre
  const P = (fx: number, fy: number): [number, number] => [fx * c - fy * s, fx * s + fy * c];
  if (!ouverte(h)) {
    // chauffe : lueur de la soupape qui monte, fumée noire de la cheminée (monte vers le haut de l'écran en dérivant)
    const [sx, sy] = P(SOUPAPE_X, 0);
    g.fillStyle = coulDanger(0.12 + 0.5 * p * p);
    g.beginPath(); g.arc(sx, sy, 0.5 + 0.35 * p, 0, TAU); g.fill();
    // la chauffe se lit aussi à la forme : un anneau sombre fin qui se garnit de graduations (quatre, puis huit) à mesure que la soupape monte
    g.strokeStyle = 'rgba(22,6,10,0.7)'; g.lineWidth = 0.07;
    g.beginPath(); g.arc(sx, sy, 0.62 + 0.35 * p, 0, TAU); g.stroke();
    const grad = p > 0.5 ? 8 : p > 0.15 ? 4 : 0;
    g.beginPath();
    for (let i = 0; i < grad; i++) { const a = (i / grad) * TAU; g.moveTo(sx + Math.cos(a) * (0.62 + 0.35 * p), sy + Math.sin(a) * (0.62 + 0.35 * p)); g.lineTo(sx + Math.cos(a) * (0.95 + 0.35 * p), sy + Math.sin(a) * (0.95 + 0.35 * p)); }
    g.stroke();
    const [cx, cy] = P(CHEMINEE_X, 0);
    const n = fin ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.55 + i / n) % 1 + 1) % 1;
      const r = 0.28 + k * 0.85;
      g.fillStyle = 'rgba(22,22,28,' + (0.5 * (1 - k)).toFixed(3) + ')';
      g.beginPath(); g.arc(cx + Math.sin(i * 2.3 + t) * 0.18 * k + k * 0.5, cy - k * 2.4, r, 0, TAU); g.fill();
    }
  } else {
    const [sx, sy] = P(SOUPAPE_X, 0);
    const pulse = calm ? 0.8 : 0.65 + 0.35 * Math.sin(t * 14);
    // halo rouge vif autour de la soupape : c'est là qu'il faut frapper
    // soupape ouverte : anneau d'alerte à flèches vers la soupape, plus l'anneau blanc du sifflet (voir signauxBoss.ts)
    anneauDanger(g, sx, sy, 0.95, pulse, 'expose');
    g.strokeStyle = 'rgba(255,230,200,' + (0.3 + 0.3 * pulse).toFixed(3) + ')'; g.lineWidth = 0.1;
    g.beginPath(); g.arc(sx, sy, 0.62, 0, TAU); g.stroke();
    // panache de vapeur blanche, haute et large
    const n = fin ? 12 : 7;
    for (let i = 0; i < n; i++) {
      const k = ((t * 1.1 + i / n) % 1 + 1) % 1;
      const r = 0.35 + k * 1.5;
      g.fillStyle = 'rgba(245,250,255,' + (0.62 * (1 - k) + 0.05).toFixed(3) + ')';
      g.beginPath(); g.arc(sx + Math.sin(i * 1.7 + t * 2) * 0.35 * k, sy - 0.2 - k * 3.4, r, 0, TAU); g.fill();
    }
    // sifflet : trois anneaux blancs qui s'élargissent depuis la soupape
    g.lineWidth = 0.09;
    for (let i = 0; i < 3; i++) {
      const k = ((t * 1.6 + i / 3) % 1 + 1) % 1;
      g.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - k)).toFixed(3) + ')';
      g.beginPath(); g.arc(sx, sy, 0.7 + k * 3.6, 0, TAU); g.stroke();
    }
  }
  g.restore();
}
