/**
 * Tour-phare : dessins par code.
 *
 * Le corps (plate-forme roulante à quatre trains de chenilles, quatre haubans, fût de la tour à bandes de balisage rouges et blanches) est un lutin
 * pré-rendu comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui vit se trace en direct : par-dessus, la lanterne (`surcouchePhare` :
 * lentille tournée vers la tache de lumière, rouge et fumante quand la lanterne surchauffe, brisée et noire quand elle est détruite) ; sous les unités
 * (`souPhare` : le cône du faisceau qui balaie le sol, la tache de lumière, l'anneau d'alerte de la lanterne exposée) ; et les organes éclairés
 * « rougissent » (`organesEclaires`). Tout est calculé depuis le temps de l'écran et l'état du boss : aucun tirage au sort.
 */
import { BOSS } from '../content/content';
import type { GameState, Human } from '../sim/types';
import { phareAllume, phareExposee, phareLanterneVive } from '../sim/phare';
import { anneauDanger, contourDouble, coulDanger, hachuresDisque } from './signauxBoss';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0a1420';

/** demi-côté du lutin (tuiles) */
export const PHARE_DEMI = 3.3;
/** rayon de la lanterne (tuiles) */
export const PHARE_LANTERNE = 0.95;

/** Corps de la Tour-phare, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. La lanterne se trace par-dessus. */
export function dessinerPhare(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous la plate-forme
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.roundRect(-2.55, -2.25, 5.1, 4.5, 0.4); g.fill();
  // quatre trains de chenilles aux coins, maillons marqués
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    g.fillStyle = '#2b2f3a';
    g.beginPath(); g.roundRect(sx * 1.55 - 0.85, sy * 1.7 - 0.38, 1.7, 0.76, 0.36); g.fill(); g.stroke();
    if (fin) {
      g.strokeStyle = '#5b6173'; g.lineWidth = 0.05;
      g.beginPath();
      for (let k = 0; k < 4; k++) { const xx = sx * 1.55 - 0.6 + k * 0.4; g.moveTo(xx, sy * 1.7 - 0.34); g.lineTo(xx, sy * 1.7 + 0.34); }
      g.stroke();
      g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    }
  }
  // plate-forme : châssis gris-bleu, bord jaune de chantier
  g.fillStyle = '#4b5568';
  g.beginPath(); g.roundRect(-2.05, -1.65, 4.1, 3.3, 0.3); g.fill(); g.stroke();
  g.fillStyle = '#5d6980';
  g.beginPath(); g.roundRect(-1.85, -1.45, 3.7, 2.9, 0.22); g.fill();
  if (fin) {
    g.save();
    g.beginPath(); g.roundRect(-2.05, -1.65, 4.1, 3.3, 0.3); g.clip();
    g.lineWidth = 0.16;
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = k % 2 === 0 ? '#f2c230' : '#1d2230';
      const a0 = -2.1 + k * 0.3;
      g.beginPath(); g.moveTo(a0, -1.65); g.lineTo(a0 + 0.3, -1.65); g.stroke();
      g.beginPath(); g.moveTo(a0, 1.65); g.lineTo(a0 + 0.3, 1.65); g.stroke();
    }
    g.restore();
  }
  // quatre haubans du coin de la plate-forme au fût
  g.strokeStyle = CONTOUR; g.lineWidth = 0.2;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(sx * 1.6, sy * 1.25); g.lineTo(sx * 0.7, sy * 0.7); g.stroke(); }
  g.strokeStyle = '#98a2b6'; g.lineWidth = 0.1;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(sx * 1.6, sy * 1.25); g.lineTo(sx * 0.7, sy * 0.7); g.stroke(); }
  // le fût : disque de la tour, bandes de balisage rouges et blanches
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  g.fillStyle = col;
  g.beginPath(); g.arc(0, 0, 1.25, 0, TAU); g.fill(); g.stroke();
  if (fin) {
    for (let k = 0; k < 12; k++) {
      g.fillStyle = k % 2 === 0 ? '#d9302a' : '#f4f1e6';
      g.beginPath(); g.arc(0, 0, 1.18, (k / 12) * TAU, ((k + 1) / 12) * TAU); g.arc(0, 0, 0.82, ((k + 1) / 12) * TAU, (k / 12) * TAU, true); g.closePath(); g.fill();
    }
    g.strokeStyle = CONTOUR; g.lineWidth = 0.06;
    g.beginPath(); g.arc(0, 0, 1.18, 0, TAU); g.stroke();
    g.beginPath(); g.arc(0, 0, 0.82, 0, TAU); g.stroke();
  }
  g.fillStyle = shade(col, -0.25);
  g.beginPath(); g.arc(0, 0, 0.8, 0, TAU); g.fill(); g.stroke();
  // coupole de la lanterne (le cerclage ; la lentille se trace en direct)
  g.fillStyle = '#2a303e';
  g.beginPath(); g.arc(0, 0, PHARE_LANTERNE, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = shade(col, 0.15);
  g.beginPath(); g.arc(0, 0, PHARE_LANTERNE * 0.78, 0, TAU); g.fill();
  g.restore();
}

/** Vrai pendant le départ. */
function partie(h: Human): boolean { return h.cd3 === 3; }

/** Angle du faisceau : de la tour à la tache de lumière (ou le cap de la tour sans tache). */
function capFaisceau(h: Human, x: number, y: number, ang: number): number {
  if (h.sx === undefined || h.sy === undefined) return ang;
  const dx = h.sx - x, dy = h.sy - y;
  return Math.hypot(dx, dy) < 0.4 ? ang : Math.atan2(dy, dx);
}

/**
 * Par-dessus le lutin : la lanterne. Allumée : lentille blanche tournée vers la tache de lumière, avec des éclats ; surchauffée : lentille ouverte qui rougeoie,
 * vapeur blanche et fumée noire (c'est le moment de tirer dessus) ; brisée : trou noir, fumée et étincelles. (x, y, ang) : position et cap à l'écran.
 * `calm` : Effets réduits (rien d'animé). `fin` : qualité haute.
 */
export function surcouchePhare(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const vive = phareLanterneVive(h), allume = phareAllume(h), chaud = phareExposee(h);
  const a = capFaisceau(h, x, y, ang);
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (vive) {
    // lentille : un museau de lanterne tourné vers le faisceau
    g.save();
    g.rotate(a);
    g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    g.fillStyle = '#3a4152';
    g.beginPath(); g.roundRect(0.2, -0.55, 0.95, 1.1, 0.16); g.fill(); g.stroke();
    const pulse = calm ? 0.8 : 0.65 + 0.35 * Math.sin(t * 11);
    if (allume) {
      g.fillStyle = 'rgba(255,248,214,0.95)';
      g.beginPath(); g.roundRect(0.5, -0.42, 0.62, 0.84, 0.12); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath(); g.roundRect(0.72, -0.26, 0.34, 0.52, 0.08); g.fill();
    } else if (chaud) {
      g.fillStyle = 'rgba(255,' + Math.round(70 + 40 * pulse) + ',40,' + (0.75 + 0.2 * pulse).toFixed(3) + ')';
      g.beginPath(); g.roundRect(0.5, -0.42, 0.62, 0.84, 0.12); g.fill();
      g.strokeStyle = 'rgba(255,230,200,' + (0.5 * pulse).toFixed(3) + ')'; g.lineWidth = 0.08;
      g.beginPath(); g.roundRect(0.5, -0.42, 0.62, 0.84, 0.12); g.stroke();
    } else {
      g.fillStyle = '#4a2a28';
      g.beginPath(); g.roundRect(0.5, -0.42, 0.62, 0.84, 0.12); g.fill();
    }
    g.restore();
    if (allume) {
      // halo blanc de la lanterne, qui scintille un peu
      const r = PHARE_LANTERNE * (1.15 + (calm ? 0.1 : 0.08 * Math.sin(t * 9)));
      g.fillStyle = 'rgba(255,244,200,0.28)';
      g.beginPath(); g.arc(Math.cos(a) * 0.75, Math.sin(a) * 0.75, r, 0, TAU); g.fill();
    }
  } else {
    // lanterne brisée : trou noir et lueur mourante
    g.fillStyle = '#0d0f16';
    g.beginPath(); g.arc(0, 0, PHARE_LANTERNE * 0.7, 0, TAU); g.fill();
    g.strokeStyle = '#6b6f7a'; g.lineWidth = 0.07;
    g.beginPath();
    for (let i = 0; i < 6; i++) { const b = (i / 6) * TAU + 0.3; g.moveTo(Math.cos(b) * 0.2, Math.sin(b) * 0.2); g.lineTo(Math.cos(b) * PHARE_LANTERNE * 0.8, Math.sin(b) * PHARE_LANTERNE * 0.8); }
    g.stroke();
  }
  if (chaud || !vive) {
    // lanterne exposée ou brisée : lueur rouge, vapeur blanche et fumée noire
    const pulse = calm ? 0.8 : 0.65 + 0.35 * Math.sin(t * 12);
    if (chaud) {
      g.fillStyle = 'rgba(255,60,40,' + (0.2 + 0.22 * pulse).toFixed(3) + ')';
      g.beginPath(); g.arc(0, 0, PHARE_LANTERNE + 0.5, 0, TAU); g.fill();
    }
    const n = fin ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const k = ((t * 0.8 + i / n) % 1 + 1) % 1;
      const r = 0.25 + k * 1.1;
      const noir = !vive || i % 3 === 0;
      g.fillStyle = (noir ? 'rgba(26,26,32,' : 'rgba(245,250,255,') + (0.55 * (1 - k) + 0.04).toFixed(3) + ')';
      g.beginPath(); g.arc(Math.sin(i * 2.1 + t * 1.4) * 0.45 * k, -0.4 - k * 2.6, r, 0, TAU); g.fill();
    }
  }
  if (partie(h)) { g.fillStyle = 'rgba(10,12,20,0.35)'; g.beginPath(); g.arc(0, 0, PHARE_LANTERNE * 1.4, 0, TAU); g.fill(); }
  g.restore();
}

let spotSprite: HTMLCanvasElement | null = null;
/** Disque de lumière chaude, pré-rendu une fois. */
function lutinSpot(): HTMLCanvasElement | null {
  if (spotSprite !== null) return spotSprite;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,224,0.95)'); gr.addColorStop(0.5, 'rgba(255,242,196,0.6)'); gr.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (spotSprite = c);
}

/**
 * Sous les unités : le grand cône du faisceau qui balaie le sol, de la lanterne à la tache de lumière (il s'élargit, plus franc la nuit), la tache elle-même et
 * un anneau doré autour des humains qui s'y tiennent (ils frappent plus fort dans la lumière) ; lanterne exposée : anneau rouge qui pulse autour de la tour
 * (tire dessus). `nuit` : 0 (plein jour : faisceau pâle) à 1 (nuit noire : franc). `humains` : positions à l'écran des humains visibles (hors boss).
 */
export function souPhare(g: Ctx, h: Human, x: number, y: number, time: number, calm: boolean, nuit: number, humains: { x: number; y: number }[]): void {
  const t = calm ? 0 : time;
  const P = BOSS.phare;
  if (phareAllume(h) && h.sx !== undefined && h.sy !== undefined) {
    const sx = h.sx, sy = h.sy, dx = sx - x, dy = sy - y, d = Math.hypot(dx, dy);
    if (d > 0.5) {
      const nx = -dy / d, ny = dx / d;
      const a = 0.1 + 0.26 * nuit;
      // cône principal : un dégradé de la lanterne (vif) à la tache (étalé)
      const gr = g.createLinearGradient(x, y, sx, sy);
      gr.addColorStop(0, 'rgba(255,248,214,' + Math.min(0.7, a * 2).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,240,190,' + a.toFixed(3) + ')');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x + nx * 0.25, y + ny * 0.25); g.lineTo(sx + nx * P.rayon * 0.95, sy + ny * P.rayon * 0.95);
      g.lineTo(sx - nx * P.rayon * 0.95, sy - ny * P.rayon * 0.95); g.lineTo(x - nx * 0.25, y - ny * 0.25); g.closePath(); g.fill();
      // noyau plus clair, et deux traînées sur les bords qui ondulent avec le balayage
      g.fillStyle = 'rgba(255,252,236,' + (a * 0.7).toFixed(3) + ')';
      g.beginPath();
      g.moveTo(x + nx * 0.12, y + ny * 0.12); g.lineTo(sx + nx * P.rayon * 0.35, sy + ny * P.rayon * 0.35);
      g.lineTo(sx - nx * P.rayon * 0.35, sy - ny * P.rayon * 0.35); g.lineTo(x - nx * 0.12, y - ny * 0.12); g.closePath(); g.fill();
      // bords du cône : un trait net, sombre dessous et clair dessus, qui dessine le faisceau sans la couleur (le voile seul se perd en plein jour)
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        const w = calm ? 0.94 : 0.9 + 0.04 * Math.sin(t * 3 + s);
        const bord = (): void => { g.beginPath(); g.moveTo(x + nx * 0.25 * s, y + ny * 0.25 * s); g.lineTo(sx + nx * P.rayon * w * s, sy + ny * P.rayon * w * s); };
        g.strokeStyle = 'rgba(40,30,10,0.4)'; g.lineWidth = 0.2; bord(); g.stroke();
        g.strokeStyle = 'rgba(255,248,214,' + (0.45 + 0.4 * nuit).toFixed(3) + ')'; g.lineWidth = 0.09;
        g.setLineDash([0.9, 0.4]); g.lineDashOffset = -t * 1.2; bord(); g.stroke(); g.setLineDash([]);
      }
    }
    const sp = lutinSpot();
    if (sp !== null) {
      g.globalAlpha = 0.45 + 0.45 * nuit;
      g.drawImage(sp, sx - P.rayon * 1.05, sy - P.rayon * 1.05, P.rayon * 2.1, P.rayon * 2.1);
      g.globalAlpha = 1;
    }
    // la tache : anneau pointillé qui tourne
    g.strokeStyle = 'rgba(40,30,10,0.4)'; g.lineWidth = 0.22;
    g.beginPath(); g.arc(sx, sy, P.rayon, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,236,170,' + (0.55 + 0.3 * nuit).toFixed(3) + ')'; g.lineWidth = 0.1;
    g.setLineDash([0.5, 0.35]); g.lineDashOffset = -t * 1.5;
    g.beginPath(); g.arc(sx, sy, P.rayon, 0, TAU); g.stroke();
    g.setLineDash([]);
    // humains dans la lumière : double anneau (sombre dessous, doré dessus) et quatre repères en croix (ils frappent plus fort)
    for (let i = 0; i < humains.length; i++) {
      const p = humains[i];
      if ((p.x - sx) * (p.x - sx) + (p.y - sy) * (p.y - sy) <= P.rayon * P.rayon) {
        g.strokeStyle = 'rgba(40,30,10,0.6)'; g.lineWidth = 0.22; g.beginPath(); g.arc(p.x, p.y, 0.62, 0, TAU); g.stroke();
        g.strokeStyle = 'rgba(255,214,90,0.95)'; g.lineWidth = 0.11; g.beginPath(); g.arc(p.x, p.y, 0.62, 0, TAU); g.stroke();
        g.beginPath();
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.moveTo(p.x + Math.cos(a) * 0.62, p.y + Math.sin(a) * 0.62); g.lineTo(p.x + Math.cos(a) * 0.9, p.y + Math.sin(a) * 0.9); }
        g.stroke();
      }
    }
  } else if (phareExposee(h) && !partie(h)) {
    // lanterne surchauffée, faisceau éteint : l'anneau d'alerte à flèches vers la tour dit « tire sur la lanterne » (voir signauxBoss.ts)
    const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 9);
    anneauDanger(g, x, y, 2.4 + 0.2 * pulse, pulse, 'expose');
  }
}

/**
 * Ombre immense de la tour : une longue ellipse sombre qui s'étire à l'opposé du faisceau (la lumière vient de la lanterne), plus marquée la nuit. À ajouter au
 * chemin des ombres des boss (voir renderer.ts).
 */
export function ombrePhare(p: Path2D, h: Human, x: number, y: number, ang: number): void {
  const a = capFaisceau(h, x, y, ang) + Math.PI;
  const c = Math.cos(a), s = Math.sin(a);
  const cx = x + c * 3.4, cy = y + s * 3.4;
  p.moveTo(cx + 3.8, cy); p.ellipse(cx, cy, 3.8, 0.95, a, 0, TAU);
}

/** Organes éclairés par un faisceau (champ `lit` posé par la sim) : ils « rougissent », un anneau rouge-orangé pulse dessus et un voile les teinte. */
export function organesEclaires(g: Ctx, state: GameState, time: number, calm: boolean): void {
  const t = calm ? 0 : time;
  let n = 0;
  for (const o of state.organs.values()) {
    if (o.lit === undefined || o.lit <= state.tick) continue;
    if (++n > 80) break;
    const p = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 7 + o.id * 0.9);
    const cx = o.x + 0.5, cy = o.y + 0.5;
    g.fillStyle = coulDanger(0.14 + 0.1 * p);
    g.beginPath(); g.arc(cx, cy, 0.78, 0, TAU); g.fill();
    if (n <= 12) hachuresDisque(g, cx, cy, 0.78, 0.4, 0.3); // (hachures : au plus douze organes, le clip coûte)
    // organe éclairé : double contour épais en trait plein (la forme, pas seulement le rouge)
    const rond = (): void => { g.beginPath(); g.arc(cx, cy, 0.78 + 0.08 * p, 0, TAU); };
    contourDouble(g, 0.1, rond);
    g.strokeStyle = coulDanger(0.6 + 0.4 * p); g.lineWidth = 0.1;
    rond(); g.stroke();
  }
}
