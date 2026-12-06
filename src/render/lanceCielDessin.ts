/**
 * Lance-ciel : tout ce qui s'anime autour de l'organe, purement visuel (rien ici ne touche la simulation).
 *
 *  - angle de visée lissé de chaque tige (une entrée par organe, jamais d'allocation après la première image) ;
 *  - `kickLanceCiel` : la contraction du bulbe avant le tir et le recul après, déduits de Organ.charge ;
 *  - grappes d'épines en vol : cinq épines en éventail qui montent en cloche, traînée, ombre au sol, cible qui s'affirme.
 *
 * Le corps de l'organe passe par la planche pré-rendue (sprites.ts, 48 angles) ; seuls la contraction et le recul sont dessinés
 * en direct (quelques tics par tir). Les couleurs passent par `teinter` (teinte de la colonie, mode Couleurs, style visuel) ;
 * Effets réduits : l'angle saute à la cible, la traînée est plus courte et sans scintillement.
 */
import { LANCECIEL } from '../content/content';
import { hauteurLance, RECUL } from '../sim/lanceCiel';
import type { Lance, Organ } from '../sim/types';
import { styleCourant } from './style';
import { teinter as tc } from './teintes';

const TAU = Math.PI * 2;
/** angle d'une tige qui n'a encore rien visé : vers le haut de l'écran */
const REPOS = -Math.PI / 2;
/** part de l'écart d'angle rattrapée à chaque image */
const SUIVI = 0.22;
const MAX_TIGES = 256;
/** décalage de l'angle passé à drawOrgan : t = 0 (icônes) donne une tige vers le haut à droite (voir shapes.ts) */
export const POSE_ICONE = 0.8;

/** Valeur de `kick` pour drawOrgan : négative pendant la contraction du bulbe, positive pendant le recul, 0 au repos. */
export function kickLanceCiel(charge: number | undefined): number {
  if (charge === undefined || charge === 0) return 0;
  if (charge > 0) return -Math.min(1, (LANCECIEL.charge - charge + 1) / LANCECIEL.charge);
  return Math.min(1, -charge / RECUL);
}

/** Écart d'angle ramené entre -pi et pi. */
function ecart(a: number): number {
  a %= TAU;
  if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU;
  return a;
}

/** Angle de chaque tige, lissé d'une image à l'autre. */
export class AnglesLanceCiel {
  private ang = new Map<number, number>();

  reset(): void { this.ang.clear(); }

  /** Angle à passer à drawOrgan (et aux planches) pour l'organe : il rattrape Organ.aim ; `net` (Effets réduits) le pose d'un coup. */
  de(o: Organ, net: boolean): number {
    const cible = o.aim ?? REPOS;
    let cur = this.ang.get(o.id);
    if (cur === undefined || net) cur = cible;
    else {
      const d = ecart(cible - cur);
      cur = Math.abs(d) < 0.01 ? cible : cur + d * SUIVI;
    }
    if (this.ang.size >= MAX_TIGES && !this.ang.has(o.id)) this.ang.clear();
    this.ang.set(o.id, cur);
    return cur + POSE_ICONE;
  }
}

/** couleurs de la grappe passées par la teinte : changent avec la teinte, le mode Couleurs et le style (pas de texte neuf par image) */
const C_OMBRE = '#08040a', C_CIBLE = '#d6ff78', C_NEON = '#aaff5a', C_TRAINEE = '#d6ff8c', C_CONTOUR = '#170a18', C_EPINE = '#e6ffa0', C_ECLAT = '#fafedc';

/** Écart (tuiles) de chaque épine de la grappe à l'axe de vol, et décalage le long de l'axe : un éventail serré qui s'ouvre en montant. */
const FAN = [-2, -1, 0, 1, 2];

/**
 * Grappe en vol. `a` : fraction de tic écoulée depuis le dernier tic de simulation (0 à 1), pour un vol fluide ;
 * `t` : horloge (secondes, 0 en Effets réduits) ; `sobre` : Effets réduits.
 * Rien n'est alloué : deux tracés par grappe (traînées, têtes).
 */
export function dessinerLance(g: CanvasRenderingContext2D, l: Lance, a: number, t: number, sobre: boolean): void {
  const s = Math.min(1, (l.t + a) / l.dur);
  const s0 = Math.max(0, s - (sobre ? 0.1 : 0.18));
  const dx = l.x1 - l.x0, dy = l.y1 - l.y0;
  const x = l.x0 + dx * s, y = l.y0 + dy * s, z = hauteurLance(s);
  const xp = l.x0 + dx * s0, yp = l.y0 + dy * s0, zp = hauteurLance(s0);
  const sx = x, sy = y - z, px = xp, py = yp - zp;
  let vx = sx - px, vy = sy - py;
  const n = Math.hypot(vx, vy);
  if (n < 1e-6) { vx = 0; vy = -1; } else { vx /= n; vy /= n; }
  // ombre au sol : petite, elle grandit à mesure que la grappe descend
  g.globalAlpha = 0.2; g.fillStyle = tc(C_OMBRE);
  g.beginPath(); g.ellipse(x + 0.1, y + 0.08, 0.16 + 0.06 * (1 - Math.min(1, z / 2)), 0.08, 0, 0, TAU); g.fill();
  g.globalAlpha = 1;
  // cible : un anneau pâle qui s'affirme en approchant (au point visé, en l'air)
  if (s > 0.55) {
    g.globalAlpha = 0.2 + 0.8 * (s - 0.55);
    g.strokeStyle = tc(C_CIBLE); g.lineWidth = 0.05;
    g.beginPath(); g.arc(l.x1, l.y1, LANCECIEL.rayon * (1.15 - 0.25 * s), 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }
  const ouv = 0.075 + 0.1 * Math.min(1, s * 1.4);
  // traînées : un seul tracé pour les cinq épines
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < FAN.length; i++) {
    const k = FAN[i] * ouv, ox = -vy * k, oy = vx * k;
    g.moveTo(px + ox * 0.5 - vx * 0.1, py + oy * 0.5 - vy * 0.1); g.lineTo(sx + ox - vx * 0.4, sy + oy - vy * 0.4);
  }
  if (styleCourant() === 'neon') { g.globalAlpha = 0.18; g.strokeStyle = tc(C_NEON); g.lineWidth = 0.2; g.stroke(); g.globalAlpha = 1; }
  g.globalAlpha = sobre ? 0.4 : 0.34; g.strokeStyle = tc(C_TRAINEE); g.lineWidth = 0.035; g.stroke(); g.globalAlpha = 1;
  // têtes : cinq épines pâles à pointe claire, tournées dans le sens du vol
  g.beginPath();
  for (let i = 0; i < FAN.length; i++) {
    const k = FAN[i] * ouv, ox = -vy * k, oy = vx * k;
    // l'épine du milieu mène : la grappe forme une flèche
    const ar = (FAN[i] < 0 ? -FAN[i] : FAN[i]) * 0.09;
    g.moveTo(sx + ox - vx * (0.38 + ar), sy + oy - vy * (0.38 + ar)); g.lineTo(sx + ox + vx * (0.08 - ar), sy + oy + vy * (0.08 - ar));
  }
  g.strokeStyle = tc(C_CONTOUR); g.lineWidth = 0.1; g.stroke();
  g.strokeStyle = tc(C_EPINE); g.lineWidth = 0.055; g.stroke();
  g.lineCap = 'butt';
  // éclat de la pointe, qui scintille un peu (figé en Effets réduits)
  const p = t === 0 ? 0.5 : 0.5 + Math.sin(t * 22 + l.tid) * 0.5;
  g.globalAlpha = 0.5 + 0.3 * p; g.fillStyle = tc(C_ECLAT);
  g.beginPath(); g.arc(sx + vx * 0.02, sy + vy * 0.02, 0.09 + 0.04 * p, 0, TAU); g.fill();
  g.globalAlpha = 1;
}
