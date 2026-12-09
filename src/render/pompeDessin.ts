/**
 * Pompe-vampire : dessins par code.
 *
 * Le corps (camion-citerne sur deux chenilles, cabine vitrée à l'avant, grande cuve de verre à l'arrière, collecteur de tuyaux) est un lutin pré-rendu comme
 * les autres humains (voir humains.ts), tourné vers l'est. Ce qui vit se trace en direct : par-dessus, la cuve qui se remplit de liquide vert à mesure
 * qu'elle aspire, les quatre tuyaux qui plongent dans le sol une fois la pompe plantée et son voyant ; sous les unités (`souPompe`), le long tuyau
 * qui la relie au cerveau, avec des gouttes de matière qui y coulent vers la cuve. Tout est calculé depuis le temps de l'écran et l'état du boss : aucun
 * tirage au sort.
 */
import type { Human } from '../sim/types';
import { pompeRemplissage } from '../sim/pompe';
import { shade } from './shapes';
import { coulDanger, voyant } from './signauxBoss';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** demi-côté du lutin (tuiles) */
export const POMPE_DEMI = 3.6;
/** cuve : de x = CUVE_X0 à CUVE_X1, demi-largeur CUVE_Y (repère de l'engin, cap vers +x) */
const CUVE_X0 = -2.7, CUVE_X1 = 1.25, CUVE_Y = 0.92;
/** couleurs du liquide volé */
const VERT = '#7ed957', VERT_SOMBRE = '#2f8f3a';

/** Vrai quand la pompe est plantée (elle aspire ou ferme ses vannes). */
function plantee(h: Pick<Human, 'cd3'>): boolean { return h.cd3 === 1 || h.cd3 === 2; }

/** Corps de la Pompe-vampire, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. Le liquide de la cuve et les tuyaux se tracent par-dessus. */
export function dessinerPompe(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous le châssis
  g.fillStyle = 'rgba(0,0,0,0.26)';
  g.beginPath(); g.roundRect(-3.0, -1.95, 6.2, 3.9, 0.35); g.fill();
  // deux chenilles larges, maillons marqués
  for (const s of [-1, 1]) {
    g.fillStyle = '#2b2f3a';
    g.beginPath(); g.roundRect(-2.85, s * 1.55 - 0.46, 5.5, 0.92, 0.44); g.fill(); g.stroke();
    if (fin) {
      g.strokeStyle = '#5b6173'; g.lineWidth = 0.05;
      g.beginPath();
      for (let k = 0; k < 13; k++) { const xx = -2.55 + k * 0.4; g.moveTo(xx, s * 1.55 - 0.42); g.lineTo(xx, s * 1.55 + 0.42); }
      g.stroke();
      g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    }
  }
  // châssis : plaque olive, bord de chantier
  g.fillStyle = col;
  g.beginPath(); g.roundRect(-2.8, -1.4, 5.5, 2.8, 0.32); g.fill(); g.stroke();
  g.fillStyle = shade(col, -0.18);
  g.beginPath(); g.roundRect(-2.6, -1.2, 5.1, 2.4, 0.22); g.fill();
  // cuve : coque de verre sombre (le liquide se trace en direct par-dessus), embouts d'acier
  g.fillStyle = '#16241c';
  g.beginPath(); g.roundRect(CUVE_X0, -CUVE_Y, CUVE_X1 - CUVE_X0, CUVE_Y * 2, 0.45); g.fill(); g.stroke();
  g.fillStyle = '#5f6b78';
  g.beginPath(); g.roundRect(CUVE_X0 - 0.12, -CUVE_Y - 0.08, 0.42, CUVE_Y * 2 + 0.16, 0.2); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(CUVE_X1 - 0.3, -CUVE_Y - 0.08, 0.42, CUVE_Y * 2 + 0.16, 0.2); g.fill(); g.stroke();
  // collecteur de tuyaux sur le toit de la cabine de pompage : trois embouts et une grosse vanne
  g.fillStyle = '#7a8594';
  for (const dy of [-0.55, 0, 0.55]) { g.beginPath(); g.roundRect(1.3, dy - 0.17, 0.62, 0.34, 0.12); g.fill(); g.stroke(); }
  g.fillStyle = '#c4352b';
  g.beginPath(); g.arc(1.62, 0, 0.26, 0, TAU); g.fill(); g.stroke();
  // cabine à l'avant : toit, pare-brise bleuté, phares
  g.fillStyle = shade(col, 0.18);
  g.beginPath(); g.roundRect(1.95, -1.02, 1.1, 2.04, 0.3); g.fill(); g.stroke();
  g.fillStyle = '#8fb6d4';
  g.beginPath(); g.roundRect(2.62, -0.82, 0.34, 1.64, 0.12); g.fill(); g.stroke();
  g.fillStyle = '#ffe9a0';
  for (const s of [-1, 1]) { g.beginPath(); g.arc(3.0, s * 0.82, 0.13, 0, TAU); g.fill(); }
  if (fin) {
    // bandes de chantier sur le pare-chocs arrière
    g.save();
    g.beginPath(); g.roundRect(-2.8, -1.4, 5.5, 2.8, 0.32); g.clip();
    g.lineWidth = 0.14;
    for (let k = 0; k < 10; k++) {
      g.strokeStyle = k % 2 === 0 ? '#f2c230' : '#1d2230';
      g.beginPath(); g.moveTo(-2.8, -1.4 + k * 0.28); g.lineTo(-2.8, -1.4 + (k + 1) * 0.28); g.stroke();
    }
    g.restore();
  }
  g.restore();
}

/** Courbe du tuyau : de (x, y) au cerveau (bx, by), avec un léger affaissement ; renvoie le point à la fraction k (0 = pompe, 1 = cerveau). */
function pointTuyau(x: number, y: number, bx: number, by: number, k: number): [number, number] {
  const dx = bx - x, dy = by - y, d = Math.max(1e-6, Math.hypot(dx, dy));
  const cx = (x + bx) / 2 - (dy / d) * d * 0.1, cy = (y + by) / 2 + (dx / d) * d * 0.1;
  const a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, c = k * k;
  return [a * x + b * cx + c * bx, a * y + b * cy + c * by];
}

/**
 * Par-dessus le lutin : la cuve (liquide vert qui monte avec l'aspiration, bulles, reflet), le voyant (vert qui clignote pendant l'aspiration, rouge quand les vannes
 * se ferment) et, plantée, les quatre tuyaux qui plongent dans le sol aux coins de l'engin. (x, y, ang) : position et cap à l'écran. `calm` : Effets réduits
 * (rien d'animé). `fin` : qualité haute.
 */
export function surcouchePompe(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const f = pompeRemplissage(h);
  const pl = plantee(h);
  g.save();
  g.translate(x, y); g.rotate(ang);
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (pl) {
    // quatre tuyaux plongeants : ils sortent des coins du châssis et s'enfoncent dans le sol, une bague de terre soulevée à leur pied
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const ox = sx * 1.9, oy = sy * 1.35, ex = sx * 2.55, ey = sy * 2.55;
      g.strokeStyle = CONTOUR; g.lineWidth = 0.42;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = '#8b95a3'; g.lineWidth = 0.26;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke();
      g.fillStyle = 'rgba(40,26,14,0.55)';
      g.beginPath(); g.ellipse(ex, ey, 0.62, 0.46, 0, 0, TAU); g.fill();
      g.fillStyle = '#3a3f4a'; g.strokeStyle = CONTOUR; g.lineWidth = 0.08;
      g.beginPath(); g.arc(ex, ey, 0.26, 0, TAU); g.fill(); g.stroke();
      if (h.cd3 === 1 && !calm) {
        // la terre tremble autour du tube : anneau qui pulse
        const p = (t * 1.6 + (sx + 1) * 0.25 + (sy + 1) * 0.12) % 1;
        g.strokeStyle = 'rgba(126,217,87,' + (0.4 * (1 - p)).toFixed(3) + ')'; g.lineWidth = 0.1;
        g.beginPath(); g.arc(ex, ey, 0.3 + p * 0.9, 0, TAU); g.stroke();
      }
    }
  }
  // liquide : de l'arrière vers l'avant, à hauteur du remplissage
  const L = CUVE_X1 - CUVE_X0;
  g.save();
  g.beginPath(); g.roundRect(CUVE_X0 + 0.05, -CUVE_Y + 0.07, L - 0.1, CUVE_Y * 2 - 0.14, 0.4); g.clip();
  // fond vide : reflet du verre
  g.fillStyle = 'rgba(180,230,200,0.10)';
  g.fillRect(CUVE_X0, -CUVE_Y, L, CUVE_Y * 2);
  if (f > 0.005) {
    const fx = CUVE_X0 + L * f;
    const gr = g.createLinearGradient(0, -CUVE_Y, 0, CUVE_Y);
    gr.addColorStop(0, VERT); gr.addColorStop(0.5, VERT_SOMBRE); gr.addColorStop(1, '#1d6a2c');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(CUVE_X0, -CUVE_Y);
    // surface qui ondule un peu
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const yy = -CUVE_Y + (i / n) * CUVE_Y * 2;
      g.lineTo(fx + (calm ? 0 : 0.07 * Math.sin(t * 5 + i * 1.3)), yy);
    }
    g.lineTo(CUVE_X0, CUVE_Y); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(220,255,200,0.7)'; g.lineWidth = 0.07;
    g.beginPath();
    for (let i = 0; i <= n; i++) { const yy = -CUVE_Y + (i / n) * CUVE_Y * 2; const xx = fx + (calm ? 0 : 0.07 * Math.sin(t * 5 + i * 1.3)); if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); }
    g.stroke();
    if (h.cd3 === 1 && !calm) {
      // bulles qui montent dans la masse
      const nb = fin ? 7 : 3;
      g.fillStyle = 'rgba(235,255,225,0.55)';
      for (let i = 0; i < nb; i++) {
        const k = (t * 0.7 + i / nb) % 1;
        g.beginPath(); g.arc(CUVE_X0 + 0.3 + ((i * 0.618) % 1) * Math.max(0.1, L * f - 0.5), CUVE_Y - 0.12 - k * (CUVE_Y * 2 - 0.3), 0.07 + 0.05 * ((i * 7) % 3) / 2, 0, TAU); g.fill();
      }
    }
  }
  g.restore();
  // cerclages d'acier de la cuve et reflet de verre
  g.strokeStyle = '#6a7686'; g.lineWidth = 0.13;
  for (const bx of [CUVE_X0 + L * 0.28, CUVE_X0 + L * 0.58, CUVE_X0 + L * 0.86]) { g.beginPath(); g.moveTo(bx, -CUVE_Y); g.lineTo(bx, CUVE_Y); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.1;
  g.beginPath(); g.moveTo(CUVE_X0 + 0.5, -CUVE_Y + 0.22); g.lineTo(CUVE_X1 - 0.5, -CUVE_Y + 0.22); g.stroke();
  // voyant sur la vanne : vert clignotant (aspiration), rouge fixe (vannes en fermeture), éteint sinon
  const vx = 1.62, vy = 0;
  if (h.cd3 === 1 || h.cd3 === 2) {
    const clign = h.cd3 === 2 ? 1 : calm ? 0.8 : 0.5 + 0.5 * Math.sin(t * 9);
    // la forme dit l'état : disque vert (aspiration en cours), triangle d'avertissement rouge (vannes en fermeture)
    voyant(g, vx, vy, 0.46, h.cd3 === 2, h.cd3 === 2 ? coulDanger(0.7 + 0.3 * clign) : 'rgba(150,255,110,' + (0.55 + 0.45 * clign).toFixed(3) + ')');
  }
  if (h.cd3 === 3) { g.fillStyle = 'rgba(10,12,20,0.3)'; g.beginPath(); g.roundRect(-2.8, -1.4, 5.5, 2.8, 0.3); g.fill(); }
  g.restore();
}

/**
 * Sous les unités : le long tuyau qui relie la pompe plantée au cerveau (tracé vert luisant, bague de succion autour du cerveau) et les gouttes de matière
 * qui y coulent vers la cuve, du cerveau à la pompe. Vannes en fermeture : le tuyau reste là, sans écoulement. (x, y) : la pompe ; (bx, by) : le cerveau,
 * à l'écran, en tuiles.
 */
export function souPompe(g: Ctx, h: Human, x: number, y: number, bx: number, by: number, time: number, calm: boolean): void {
  if (!plantee(h)) return;
  const t = calm ? 0 : time;
  const aspire = h.cd3 === 1;
  const dist = Math.hypot(bx - x, by - y);
  if (dist < 1) return;
  const segs = 18;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  const trace = (): void => {
    g.beginPath();
    for (let i = 0; i <= segs; i++) { const [px, py] = pointTuyau(x, y, bx, by, i / segs); if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); }
  };
  // tuyau : contour sombre, corps vert, reflet
  g.strokeStyle = 'rgba(8,28,16,0.85)'; g.lineWidth = 0.5; trace(); g.stroke();
  g.strokeStyle = aspire ? 'rgba(96,190,70,0.85)' : 'rgba(96,140,86,0.6)'; g.lineWidth = 0.32; trace(); g.stroke();
  g.strokeStyle = 'rgba(220,255,200,0.35)'; g.lineWidth = 0.08; trace(); g.stroke();
  // colliers réguliers
  g.strokeStyle = 'rgba(14,40,22,0.9)'; g.lineWidth = 0.09;
  const nc = Math.max(3, Math.round(dist / 2.2));
  for (let i = 1; i < nc; i++) {
    const k = i / nc, [px, py] = pointTuyau(x, y, bx, by, k), [qx, qy] = pointTuyau(x, y, bx, by, Math.min(1, k + 0.01));
    const a = Math.atan2(qy - py, qx - px) + Math.PI / 2;
    g.beginPath(); g.moveTo(px - Math.cos(a) * 0.2, py - Math.sin(a) * 0.2); g.lineTo(px + Math.cos(a) * 0.2, py + Math.sin(a) * 0.2); g.stroke();
  }
  // bague de succion autour du cerveau
  const pulse = calm || !aspire ? 0.7 : 0.55 + 0.45 * Math.sin(t * 8);
  g.strokeStyle = 'rgba(126,217,87,' + (aspire ? 0.45 + 0.4 * pulse : 0.3).toFixed(3) + ')'; g.lineWidth = 0.18;
  g.beginPath(); g.arc(bx, by, 1.5 + (aspire ? 0.15 * pulse : 0), 0, TAU); g.stroke();
  if (aspire) {
    // gouttes de matière qui coulent du cerveau vers la cuve
    const n = Math.min(40, Math.max(5, Math.round(dist / 1.1)));
    for (let i = 0; i < n; i++) {
      const k = 1 - (((calm ? 0.37 : t * 0.75) + i / n) % 1);
      const [px, py] = pointTuyau(x, y, bx, by, k);
      const taille = 0.13 + 0.07 * ((i * 5) % 3) / 2;
      g.fillStyle = 'rgba(235,255,210,0.9)';
      g.beginPath(); g.arc(px, py, taille, 0, TAU); g.fill();
      g.fillStyle = 'rgba(126,217,87,0.35)';
      g.beginPath(); g.arc(px, py, taille * 2, 0, TAU); g.fill();
    }
  }
  g.restore();
}
