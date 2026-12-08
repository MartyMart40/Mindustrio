/**
 * Gyrodyne-faucheur : dessins par code.
 *
 * Le corps (fuselage olive, cockpit vitré, poutre de queue, ailerons à pods de roquettes, mitrailleuse sous le nez, deux moyeux de rotor
 * superposés) est un lutin pré-rendu comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui bouge se trace en direct par-dessus
 * (`surcoucheGyrodyne` : les deux rotors contrarotatifs et leur disque flou, les fumigènes sous 30 % de vie) et sous les unités
 * (`sousGyrodyne` : souffle du rotor, ligne rouge de la passe annoncée, projecteurs rouges du ventre).
 * Tout est calculé depuis le temps de l'écran et l'état du boss : aucun tirage au sort.
 */
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** rayon des rotors (tuiles) */
export const GYRO_ROTOR = 3.5;
/** demi-côté du lutin (tuiles) : fuselage et queue y tiennent (le rotor se trace en direct, il peut dépasser) */
export const GYRO_DEMI = 4.4;
/** position du moyeu dans le repère de l'appareil (cap vers +x) */
const MOYEU_X = 0.15;

/** Corps du Gyrodyne-faucheur, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. Sans rotor : il se trace par-dessus. */
export function dessinerGyrodyne(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // poutre de queue et dérive
  g.fillStyle = shade(col, -0.25);
  g.beginPath(); g.moveTo(-0.6, -0.34); g.lineTo(-3.9, -0.16); g.lineTo(-3.9, 0.16); g.lineTo(-0.6, 0.34); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.4);
  g.beginPath(); g.moveTo(-3.3, -0.12); g.lineTo(-4.2, -0.95); g.lineTo(-4.4, -0.7); g.lineTo(-3.85, 0); g.lineTo(-4.4, 0.7); g.lineTo(-4.2, 0.95); g.lineTo(-3.3, 0.12); g.closePath(); g.fill(); g.stroke();
  // ailerons courts et pods de roquettes
  for (const s of [-1, 1]) {
    g.fillStyle = shade(col, -0.2);
    g.beginPath(); g.moveTo(0.2, s * 0.7); g.lineTo(-0.9, s * 2.1); g.lineTo(-1.5, s * 2.1); g.lineTo(-1.1, s * 0.7); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#2b3140';
    g.beginPath(); g.roundRect(-1.55, s * 2.1 - 0.28, 1.05, 0.56, 0.14); g.fill(); g.stroke();
    if (fin) { g.fillStyle = '#c9ced8'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(-0.55, s * 2.1 - 0.16 + k * 0.16, 0.05, 0, TAU); g.fill(); } }
  }
  // fuselage : goutte allongée, nez à droite
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(2.5, 0); g.quadraticCurveTo(2.2, -0.85, 0.6, -1.05); g.lineTo(-1.2, -0.95); g.quadraticCurveTo(-1.9, -0.5, -1.9, 0);
  g.quadraticCurveTo(-1.9, 0.5, -1.2, 0.95); g.lineTo(0.6, 1.05); g.quadraticCurveTo(2.2, 0.85, 2.5, 0);
  g.closePath(); g.fill(); g.stroke();
  // plaques de blindage
  g.fillStyle = shade(col, 0.16);
  g.beginPath(); g.roundRect(-1.3, -0.62, 1.7, 1.24, 0.2); g.fill();
  if (fin) {
    g.strokeStyle = shade(col, -0.45); g.lineWidth = 0.04;
    g.beginPath(); g.moveTo(-0.45, -0.95); g.lineTo(-0.45, 0.95); g.moveTo(0.3, -1.0); g.lineTo(0.3, 1.0); g.stroke();
    g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  }
  // cockpit vitré
  g.fillStyle = '#1f2c44';
  g.beginPath(); g.moveTo(2.2, 0); g.quadraticCurveTo(1.95, -0.62, 0.95, -0.7); g.lineTo(0.95, 0.7); g.quadraticCurveTo(1.95, 0.62, 2.2, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#9fd6ff';
  g.beginPath(); g.moveTo(2.0, 0); g.quadraticCurveTo(1.8, -0.4, 1.2, -0.46); g.lineTo(1.2, -0.1); g.lineTo(1.9, -0.06); g.closePath(); g.fill();
  // mitrailleuse rotative sous le nez, qui dépasse
  g.fillStyle = '#20242e';
  g.beginPath(); g.roundRect(2.2, -0.12, 0.7, 0.24, 0.08); g.fill(); g.stroke();
  // moyeu : embase des deux rotors superposés
  g.fillStyle = '#2a2f3c';
  g.beginPath(); g.arc(MOYEU_X, 0, 0.42, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#0d0f15';
  g.beginPath(); g.arc(MOYEU_X, 0, 0.2, 0, TAU); g.fill();
  g.restore();
}

/** Phase du cycle : 0 approche, 1 alerte, 2 passe, 3 stationnaire, 4 retrait, 5 départ. */
function phase(h: Human): number { return h.cd3 ?? 0; }
/** Vrai sous le seuil de rage : fumigènes. */
export function gyroRage(h: Human): boolean { return h.hp < BOSS.gyrodyne.rage * h.maxHp; }

/**
 * Par-dessus le lutin : les deux rotors contrarotatifs (disque flou et pales), plus des fumigènes sous 30 % de vie. (x, y, ang) : position et cap à
 * l'écran. `calm` : Effets réduits (pales à l'arrêt, disque fixe, pas de fumée animée). `fin` : qualité haute.
 */
export function surcoucheGyrodyne(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const c = Math.cos(ang), s = Math.sin(ang);
  const mx = x + MOYEU_X * c, my = y + MOYEU_X * s;
  g.save();
  // fumigènes : panaches gris qui sortent de la queue et s'étirent derrière
  if (gyroRage(h)) {
    const n = fin ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.9 + i / n) % 1 + 1) % 1;
      const d = 3.4 + k * 4.2;
      g.fillStyle = 'rgba(210,214,222,' + (0.5 * (1 - k)).toFixed(3) + ')';
      g.beginPath(); g.arc(x - c * d + Math.sin(i * 2.1 + t * 2) * 0.35 * k, y - s * d - k * 0.6, 0.35 + k * 1.1, 0, TAU); g.fill();
    }
  }
  // disque des rotors : halo flou, bien plus grand que le fuselage
  g.fillStyle = 'rgba(205,220,235,0.1)';
  g.beginPath(); g.arc(mx, my, GYRO_ROTOR, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(235,245,255,0.38)'; g.lineWidth = 0.07;
  g.beginPath(); g.arc(mx, my, GYRO_ROTOR, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(235,245,255,0.18)'; g.lineWidth = 0.05;
  g.beginPath(); g.arc(mx, my, GYRO_ROTOR * 0.72, 0, TAU); g.stroke();
  // deux jeux de pales contrarotatifs (quatre pales chacun), l'un par-dessus l'autre
  g.lineCap = 'round';
  for (let r = 0; r < 2; r++) {
    const rayon = GYRO_ROTOR * (r === 0 ? 1 : 0.8);
    const base = (r === 0 ? 1 : -1) * t * (calm ? 0 : 15) + r * 0.4;
    g.strokeStyle = r === 0 ? 'rgba(20,26,36,0.8)' : 'rgba(60,70,86,0.8)';
    g.lineWidth = r === 0 ? 0.17 : 0.2;
    g.beginPath();
    for (let b = 0; b < 4; b++) {
      const a = base + b * Math.PI / 2;
      g.moveTo(mx + Math.cos(a) * 0.35, my + Math.sin(a) * 0.35);
      g.lineTo(mx + Math.cos(a) * rayon, my + Math.sin(a) * rayon);
    }
    g.stroke();
  }
  // capuchon du moyeu
  g.fillStyle = '#d6dbe4';
  g.beginPath(); g.arc(mx, my, 0.2, 0, TAU); g.fill();
  g.restore();
}

/**
 * Sous les unités, à l'emplacement de l'ombre : le souffle du rotor (anneaux de poussière qui s'élargissent sans cesse sous l'appareil), les
 * projecteurs rouges du ventre pendant l'alerte et la passe, et la ligne rouge de la passe annoncée (de (bx, by) vers le cap, du départ à l'arrivée).
 * (x, y) : position à l'écran (tuiles) ; le point du sol sous l'appareil est décalé comme son ombre.
 */
export function sousGyrodyne(g: Ctx, h: Human, x: number, y: number, time: number, calm: boolean): void {
  const t = calm ? 0 : time;
  const ph = phase(h);
  const sx = x + 1.1, sy = y + 1.9;
  g.save();
  // ligne rouge de la passe : épaisse et pulsée à l'alerte, qui se raccourcit pendant la passe
  if ((ph === 1 || ph === 2) && h.bx !== undefined && h.by !== undefined && h.ba !== undefined) {
    const G = BOSS.gyrodyne;
    const a0x = ph === 2 ? h.x : h.bx, a0y = ph === 2 ? h.y : h.by;
    const ex = h.bx + Math.cos(h.ba) * G.longueur, ey = h.by + Math.sin(h.ba) * G.longueur;
    const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 12);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,30,20,' + (0.34 + 0.2 * pulse).toFixed(3) + ')'; g.lineWidth = G.rayon * 2.2;
    g.beginPath(); g.moveTo(a0x, a0y); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = 'rgba(255,210,190,' + (0.7 + 0.3 * pulse).toFixed(3) + ')'; g.lineWidth = 0.2;
    g.setLineDash([0.7, 0.45]); g.lineDashOffset = -t * 4;
    g.beginPath(); g.moveTo(a0x, a0y); g.lineTo(ex, ey); g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(255,80,60,' + (0.4 + 0.4 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(ex, ey, 0.45, 0, TAU); g.fill();
    // projecteurs rouges sous le ventre : deux disques de lumière sur le sol
    g.fillStyle = 'rgba(255,50,40,' + (0.18 + 0.16 * pulse).toFixed(3) + ')';
    for (const dy of [-0.9, 0.9]) { g.beginPath(); g.arc(sx + 0.6, sy + dy, 1.1, 0, TAU); g.fill(); }
  }
  // souffle du rotor : anneaux de poussière qui s'élargissent depuis le point sous l'appareil
  const n = calm ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const k = ((t * 0.8 + i / n) % 1 + 1) % 1;
    g.strokeStyle = 'rgba(214,200,170,' + (0.34 * (1 - k)).toFixed(3) + ')'; g.lineWidth = 0.12 + 0.12 * (1 - k);
    g.beginPath(); g.ellipse(sx, sy, GYRO_ROTOR * (0.55 + 0.75 * k), GYRO_ROTOR * (0.5 + 0.7 * k) * 0.85, 0, 0, TAU); g.stroke();
  }
  g.restore();
}
