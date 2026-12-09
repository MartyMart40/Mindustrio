/**
 * Régie-antenne : dessins par code.
 *
 * Le corps (semi-remorque de commandement sur six roues, cabine à l'avant, remorque bleu-gris hérissée de petites paraboles, embase du mât) est un lutin
 * pré-rendu comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui vit se trace en direct : par-dessus, le mât et la grande antenne
 * (`surcoucheRegie` : déployée, dressée avec des arcs bleus entre les mâts ; repliée, couchée et rouge, fumante ; détruite, tordue et noire) ; sous les
 * unités (`souRegie` : le grand cercle de brouillage au sol, ses ondes qui s'élargissent, un trait d'ordre vers chaque humain de l'escorte coordonnée ;
 * antenne repliée, le cercle s'éteint et un anneau rouge dit « lance la meute »). Tout est calculé depuis le temps de l'écran et l'état du boss : aucun
 * tirage au sort.
 */
import { anneauDanger } from './signauxBoss';
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { regieAntenneVive, regieDeployee, regieRepliee } from '../sim/regie';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** demi-côté du lutin (tuiles) */
export const REGIE_DEMI = 3.5;
/** position de l'embase du mât dans le repère de l'engin (cap vers +x) */
const MAT_X = -0.7;

/** Corps de la Régie-antenne, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. Le mât et l'antenne se tracent par-dessus. */
export function dessinerRegie(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous le châssis
  g.fillStyle = 'rgba(0,0,0,0.26)';
  g.beginPath(); g.roundRect(-3.1, -1.75, 6.3, 3.5, 0.35); g.fill();
  // six roues : deux essieux sous la remorque, un à la cabine
  g.fillStyle = '#23262e';
  for (const sx of [-2.2, -1.2, 1.9]) for (const s of [-1, 1]) { g.beginPath(); g.roundRect(sx - 0.45, s * 1.5 - 0.22, 0.9, 0.44, 0.16); g.fill(); g.stroke(); }
  // remorque : caisson bleu-gris, bande jaune de chantier
  g.fillStyle = col;
  g.beginPath(); g.roundRect(-3.0, -1.4, 4.4, 2.8, 0.25); g.fill(); g.stroke();
  g.fillStyle = shade(col, 0.14);
  g.beginPath(); g.roundRect(-2.8, -1.2, 4.0, 2.4, 0.18); g.fill();
  if (fin) {
    g.fillStyle = '#f2c230';
    for (const s of [-1, 1]) { g.beginPath(); g.roundRect(-2.8, s * 1.3 - 0.07, 4.0, 0.14, 0.05); g.fill(); }
    // petites paraboles du toit
    for (const [px, py, r] of [[-2.3, -0.85, 0.34], [-2.3, 0.85, 0.34], [0.6, -0.85, 0.3], [0.6, 0.85, 0.3]] as [number, number, number][]) {
      g.fillStyle = '#d6dce8'; g.strokeStyle = CONTOUR; g.lineWidth = 0.06;
      g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#6e7a92';
      g.beginPath(); g.arc(px + r * 0.15, py, r * 0.38, 0, TAU); g.fill();
    }
    g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  }
  // cabine : vitre sombre
  g.fillStyle = '#39485f';
  g.beginPath(); g.roundRect(1.5, -1.2, 1.55, 2.4, 0.3); g.fill(); g.stroke();
  g.fillStyle = '#7fb4e8';
  g.beginPath(); g.roundRect(2.3, -0.95, 0.6, 1.9, 0.18); g.fill();
  // embase du mât : disque d'acier
  g.fillStyle = '#4b5568';
  g.beginPath(); g.arc(MAT_X, 0, 0.78, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#2a303e';
  g.beginPath(); g.arc(MAT_X, 0, 0.5, 0, TAU); g.fill();
  g.restore();
}

/** Vrai pendant le départ. */
function partie(h: Human): boolean { return h.cd3 === 3; }

/**
 * Par-dessus le lutin : le mât et la grande antenne. Déployée : quatre bras de mât en croix qui tournent, arcs électriques entre eux, grande parabole bleue qui
 * pulse ; repliée : antenne couchée, rouge, vapeur (c'est le moment de lancer la meute) ; détruite : trou noir, mât tordu, fumée. `calm` : Effets réduits
 * (rien d'animé). `fin` : qualité haute.
 */
export function surcoucheRegie(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const vive = regieAntenneVive(h), deployee = regieDeployee(h), repliee = regieRepliee(h);
  g.save();
  g.translate(x, y); g.rotate(ang);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.translate(MAT_X, 0);
  const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 8);
  if (deployee) {
    g.rotate(calm ? 0.3 : t * 0.9);
    g.strokeStyle = CONTOUR; g.lineWidth = 0.2;
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 1.7, Math.sin(a) * 1.7); g.stroke(); }
    g.strokeStyle = '#aeb8cc'; g.lineWidth = 0.1;
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 1.7, Math.sin(a) * 1.7); g.stroke(); }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      g.fillStyle = 'rgba(150,215,255,' + (0.55 + 0.4 * pulse).toFixed(3) + ')';
      g.beginPath(); g.arc(Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.2, 0, TAU); g.fill();
      if (fin) {
        const b = ((k + 1) / 4) * TAU;
        const mx = (Math.cos(a) + Math.cos(b)) * 0.85, my = (Math.sin(a) + Math.sin(b)) * 0.85;
        g.strokeStyle = 'rgba(190,235,255,' + (0.35 + 0.5 * pulse).toFixed(3) + ')'; g.lineWidth = 0.06;
        g.beginPath(); g.moveTo(Math.cos(a) * 1.7, Math.sin(a) * 1.7);
        g.lineTo(mx * 1.1 + Math.sin(t * 17 + k) * 0.14, my * 1.1 + Math.cos(t * 13 + k) * 0.14);
        g.lineTo(Math.cos(b) * 1.7, Math.sin(b) * 1.7); g.stroke();
      }
    }
    g.rotate(calm ? -0.3 : -t * 0.9);
    g.fillStyle = '#2a303e'; g.beginPath(); g.arc(0, 0, 0.62, 0, TAU); g.fill();
    g.fillStyle = 'rgba(120,200,255,' + (0.8 + 0.15 * pulse).toFixed(3) + ')'; g.beginPath(); g.arc(0, 0, 0.5, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(0, 0, 0.16, 0, TAU); g.fill();
    g.fillStyle = 'rgba(120,200,255,' + (0.14 + 0.1 * pulse).toFixed(3) + ')'; g.beginPath(); g.arc(0, 0, 1.0 + 0.1 * pulse, 0, TAU); g.fill();
  } else if (repliee) {
    g.strokeStyle = CONTOUR; g.lineWidth = 0.2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-1.5, 0); g.stroke();
    g.strokeStyle = '#aeb8cc'; g.lineWidth = 0.1;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-1.5, 0); g.stroke();
    g.fillStyle = 'rgba(255,' + Math.round(70 + 40 * pulse) + ',40,' + (0.7 + 0.25 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(-1.5, 0, 0.3, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,60,40,' + (0.18 + 0.2 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(0, 0, 1.3, 0, TAU); g.fill();
    g.fillStyle = '#5a2a28'; g.beginPath(); g.arc(0, 0, 0.5, 0, TAU); g.fill();
  } else if (!vive) {
    g.fillStyle = '#0d0f16'; g.beginPath(); g.arc(0, 0, 0.6, 0, TAU); g.fill();
    g.strokeStyle = '#6b6f7a'; g.lineWidth = 0.08;
    g.beginPath();
    for (let i = 0; i < 5; i++) { const b = (i / 5) * TAU + 0.5; g.moveTo(Math.cos(b) * 0.2, Math.sin(b) * 0.2); g.lineTo(Math.cos(b) * 1.1, Math.sin(b) * 1.1 + 0.2); }
    g.stroke();
  }
  if (repliee || !vive) {
    // vapeur blanche et fumée noire
    const n = fin ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.8 + i / n) % 1 + 1) % 1;
      const noir = !vive || i % 3 === 0;
      g.fillStyle = (noir ? 'rgba(26,26,32,' : 'rgba(245,250,255,') + (0.5 * (1 - k) + 0.04).toFixed(3) + ')';
      g.beginPath(); g.arc(Math.sin(i * 2.1 + t * 1.4) * 0.4 * k, -0.3 - k * 2.4, 0.22 + k * 0.9, 0, TAU); g.fill();
    }
  }
  if (partie(h)) { g.fillStyle = 'rgba(10,12,20,0.3)'; g.beginPath(); g.arc(0, 0, 1.2, 0, TAU); g.fill(); }
  g.restore();
}

/**
 * Sous les unités : le grand cercle de brouillage (bord pointillé qui tourne, deux anneaux qui s'élargissent depuis l'antenne, voile bleu pâle) et, vers chaque
 * humain de l'escorte qui s'y tient, un trait d'ordre pointillé et un anneau (il frappe plus fort). Antenne repliée : le cercle n'est plus qu'un trait fin gris,
 * et un anneau rouge qui pulse autour de la Régie dit « elle est exposée : lance ta meute ». `humains` : positions à l'écran des humains visibles (hors boss).
 */
export function souRegie(g: Ctx, h: Human, x: number, y: number, time: number, calm: boolean, humains: { x: number; y: number }[]): void {
  const t = calm ? 0 : time;
  const R = BOSS.regie.rayon;
  if (partie(h)) return;
  if (regieDeployee(h)) {
    g.fillStyle = 'rgba(110,170,255,0.07)';
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    // bord de la zone : un trait plein sombre dessous (il se lit de nuit et sur l'herbe claire), puis le pointillé bleu
    g.strokeStyle = 'rgba(10,18,40,0.45)'; g.lineWidth = 0.3;
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(160,210,255,0.95)'; g.lineWidth = 0.14;
    g.setLineDash([0.7, 0.45]); g.lineDashOffset = -t * 0.8;
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
    g.setLineDash([]);
    for (let k = 0; k < 2; k++) {
      const p = calm ? (k + 1) / 3 : ((t / 3.4) + k / 2) % 1;
      const a = calm ? 0.3 : 0.55 * (1 - p) * Math.min(1, p * 6);
      if (a < 0.02) continue;
      g.strokeStyle = 'rgba(170,220,255,' + a.toFixed(3) + ')'; g.lineWidth = 0.16;
      g.beginPath(); g.arc(x, y, 0.8 + (R - 0.8) * p, 0, TAU); g.stroke();
    }
    // ordres : un trait pointillé de l'antenne à chaque humain de l'escorte dans la zone, un anneau bleu sous lui
    g.strokeStyle = 'rgba(160,215,255,0.55)'; g.lineWidth = 0.07;
    g.setLineDash([0.25, 0.3]); g.lineDashOffset = -t * 1.6;
    let n = 0;
    for (let i = 0; i < humains.length && n < 40; i++) {
      const p = humains[i], d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d2 > R * R || d2 < 1) continue;
      n++;
      g.beginPath(); g.moveTo(x, y); g.lineTo(p.x, p.y); g.stroke();
    }
    g.setLineDash([]);
    g.strokeStyle = 'rgba(130,200,255,0.9)'; g.lineWidth = 0.11;
    n = 0;
    for (let i = 0; i < humains.length && n < 40; i++) {
      const p = humains[i];
      if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) > R * R) continue;
      n++;
      g.beginPath(); g.arc(p.x, p.y, 0.62, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(p.x - 0.62, p.y - 0.62 - 0.12); g.lineTo(p.x, p.y - 0.62 - 0.42); g.lineTo(p.x + 0.62, p.y - 0.62 - 0.12); g.stroke(); // chevron « renforcé » au-dessus
    }
  } else if (regieRepliee(h)) {
    g.strokeStyle = 'rgba(170,175,190,0.4)'; g.lineWidth = 0.08;
    g.setLineDash([0.3, 0.5]);
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
    g.setLineDash([]);
    const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 9);
    anneauDanger(g, x, y, 2.6 + 0.2 * pulse, pulse, 'expose'); // « elle est exposée » : flèches vers l'antenne (voir signauxBoss.ts)
  }
}
