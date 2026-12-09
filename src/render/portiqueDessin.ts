/**
 * Portique-largueur : dessins par code.
 *
 * Le corps (grue à portique vue de dessus : quatre trains de roues aux coins, deux longerons jaune de chantier à bandes noires, deux traverses, une cabine vitrée au
 * coin avant, l'ouverture centrale où pend la charge) est un lutin pré-rendu comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui vit se trace en
 * direct : par-dessus, les conteneurs (`surcouchePortique` : chargé, un conteneur par front à venir, rouge, bleu, vert ou orange, suspendu à son palonnier, qui se
 * balance et clignote dans les dernières secondes ; déchargé, seuls les palonniers vides pendent et le gyrophare passe au rouge) ; sous les unités (`souPortique` :
 * à l'annonce, un anneau rouge au sol à chaque point de largage, un arc qui se remplit jusqu'à l'ouverture, l'ombre d'un conteneur qui descend, un trait pointillé du
 * portique à chaque point ; déchargé, un anneau rouge qui pulse autour du portique : il est exposé, lance la meute). Tout est calculé depuis le temps de l'écran et l'état
 * du boss : aucun tirage au sol au hasard.
 */
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { portiqueDecharge, portiqueFronts } from '../sim/portique';
import { shade } from './shapes';
import { anneauDanger, contourDouble, coulDanger, coulProgres, voyant } from './signauxBoss';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#0c1418';

/** demi-côté du lutin (tuiles) */
export const PORTIQUE_DEMI = 4.2;
/** couleurs des conteneurs, dans l'ordre où ils se chargent */
const CONTENEURS = ['#c8402a', '#2f6fb8', '#3fa05a', '#d98a2b'];

/** Corps du Portique-largueur, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. Les conteneurs se tracent par-dessus. */
export function dessinerPortique(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous le châssis
  g.fillStyle = 'rgba(0,0,0,0.26)';
  g.beginPath(); g.roundRect(-3.6, -2.7, 7.4, 5.4, 0.4); g.fill();
  // quatre trains de roues aux coins : un boggie sombre avec deux galets
  for (const sx of [-2.5, 2.5]) for (const s of [-1, 1]) {
    g.fillStyle = '#23282e';
    g.beginPath(); g.roundRect(sx - 1.0, s * 2.15 - 0.42, 2.0, 0.84, 0.2); g.fill(); g.stroke();
    g.fillStyle = '#3a4048';
    for (const dx of [-0.5, 0.5]) { g.beginPath(); g.roundRect(sx + dx - 0.28, s * 2.15 - 0.36, 0.56, 0.72, 0.12); g.fill(); }
  }
  // sol visible dans l'ouverture centrale : le portique enjambe
  g.fillStyle = 'rgba(8,12,16,0.5)';
  g.beginPath(); g.roundRect(-2.7, -1.45, 5.4, 2.9, 0.2); g.fill();
  // deux longerons le long de la marche, jaune de chantier
  const jaune = '#e0a526';
  for (const s of [-1, 1]) {
    g.fillStyle = jaune;
    g.beginPath(); g.roundRect(-3.3, s * 1.95 - 0.5, 6.6, 1.0, 0.22); g.fill(); g.stroke();
    if (fin) {
      g.save();
      g.beginPath(); g.roundRect(-3.3, s * 1.95 - 0.5, 6.6, 1.0, 0.22); g.clip();
      g.fillStyle = '#1a1c20';
      for (let k = -8; k <= 8; k++) { g.beginPath(); g.moveTo(k * 0.55, s * 1.95 - 0.5); g.lineTo(k * 0.55 + 0.28, s * 1.95 - 0.5); g.lineTo(k * 0.55 + 0.7, s * 1.95 + 0.5); g.lineTo(k * 0.55 + 0.42, s * 1.95 + 0.5); g.closePath(); g.fill(); }
      g.restore();
    }
  }
  // deux traverses (le pont de la grue) et leurs pieds, en acier de la couleur du boss
  for (const sx of [-2.5, 2.5]) {
    g.fillStyle = col;
    g.beginPath(); g.roundRect(sx - 0.42, -2.0, 0.84, 4.0, 0.16); g.fill(); g.stroke();
    g.fillStyle = shade(col, 0.16);
    g.beginPath(); g.roundRect(sx - 0.26, -1.9, 0.52, 3.8, 0.1); g.fill();
    if (fin) {
      g.strokeStyle = shade(col, -0.25); g.lineWidth = 0.05;
      for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(sx - 0.26, k * 0.5); g.lineTo(sx + 0.26, k * 0.5 + 0.25); g.stroke(); }
      g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    }
  }
  // rail du chariot : une poutre centrale d'une traverse à l'autre
  g.fillStyle = shade(col, -0.1);
  g.beginPath(); g.roundRect(-2.5, -0.12, 5.0, 0.24, 0.08); g.fill(); g.stroke();
  // cabine vitrée au coin avant gauche
  g.fillStyle = '#39485f';
  g.beginPath(); g.roundRect(2.0, -2.45, 1.45, 1.1, 0.25); g.fill(); g.stroke();
  g.fillStyle = '#7fc4d8';
  g.beginPath(); g.roundRect(2.9, -2.3, 0.45, 0.8, 0.14); g.fill();
  // échelle et feu fixe au coin arrière droit
  if (fin) {
    g.strokeStyle = '#b9c0c8'; g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(-3.2, 2.1); g.lineTo(-2.2, 2.1); g.stroke();
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-3.1 + k * 0.28, 1.92); g.lineTo(-3.1 + k * 0.28, 2.28); g.stroke(); }
    g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  }
  g.restore();
}

/** Vrai pendant le départ. */
function partie(h: Human): boolean { return h.cd3 === 3; }

/** Un conteneur à plat dans le repère courant : centre (0, 0), longueur le long de +x, nervures, porte, liseré clair. */
function conteneur(g: Ctx, c: string, fin: boolean): void {
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath(); g.roundRect(-0.98 + 0.12, -0.46 + 0.14, 2.0, 0.96, 0.08); g.fill();
  g.fillStyle = c;
  g.strokeStyle = CONTOUR; g.lineWidth = 0.07;
  g.beginPath(); g.roundRect(-1.0, -0.48, 2.0, 0.96, 0.08); g.fill(); g.stroke();
  g.fillStyle = shade(c, 0.18);
  g.beginPath(); g.roundRect(-0.92, -0.4, 1.84, 0.8, 0.05); g.fill();
  if (fin) {
    g.strokeStyle = shade(c, -0.3); g.lineWidth = 0.035;
    for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(i * 0.2, -0.4); g.lineTo(i * 0.2, 0.4); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.04;
    g.beginPath(); g.moveTo(-0.9, -0.38); g.lineTo(0.9, -0.38); g.stroke();
    g.fillStyle = shade(c, -0.35);
    g.beginPath(); g.roundRect(0.78, -0.3, 0.1, 0.6, 0.03); g.fill();
  }
}

/**
 * Par-dessus le lutin : les conteneurs. Chargé : un conteneur par front du prochain largage (rouge, bleu, vert, orange), suspendu au pont par son palonnier (quatre
 * câbles) ; dans les dernières secondes ils se balancent et un liseré rouge clignote. Déchargé : seuls les palonniers vides pendent. Un gyrophare orange tourne sur la
 * cabine (rouge et plus vif quand le portique est exposé). `calm` : Effets réduits (rien d'animé). `fin` : qualité haute.
 */
export function surcouchePortique(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const vide = portiqueDecharge(h);
  const annonce = h.pts !== undefined && !vide;
  const n = portiqueFronts(h.drops ?? 0);
  g.save();
  g.translate(x, y); g.rotate(ang);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const clin = calm ? 0.8 : 0.5 + 0.5 * Math.sin(t * 12);
  // emplacements des conteneurs : deux colonnes, deux rangées, dans l'ouverture centrale
  const slots: [number, number][] = [[-1.2, -0.62], [1.2, 0.62], [1.2, -0.62], [-1.2, 0.62]];
  for (let i = 0; i < 4; i++) {
    const [px, py] = slots[i];
    const sway = annonce && !calm ? Math.sin(t * 5 + i * 1.7) * 0.07 : 0;
    g.save();
    g.translate(px, py + sway);
    if (!vide && i < n) {
      g.scale(1.07, 1.07); // soulevé : il paraît plus près de l'oeil
      conteneur(g, CONTENEURS[i], fin);
      g.strokeStyle = 'rgba(30,34,40,0.8)'; g.lineWidth = 0.05;
      for (const [cx, cy] of [[-0.85, -0.4], [0.85, -0.4], [0.85, 0.4], [-0.85, 0.4]]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(cx, cy); g.stroke(); }
      if (annonce) {
        // liseré clignotant : double contour épais, et un trait plein même en Effets réduits (il ne dépend pas du clignotement)
        const cadre = (): void => { g.beginPath(); g.roundRect(-1.04, -0.52, 2.08, 1.04, 0.1); };
        contourDouble(g, 0.1, cadre, 0.5 + 0.5 * clin);
        g.strokeStyle = coulDanger(0.55 + 0.45 * clin); g.lineWidth = 0.1;
        cadre(); g.stroke();
      }
    } else {
      // palonnier vide : un cadre gris et quatre coins
      g.strokeStyle = '#6b727c'; g.lineWidth = 0.08;
      g.beginPath(); g.roundRect(-0.9, -0.42, 1.8, 0.84, 0.06); g.stroke();
      g.fillStyle = '#4b525c';
      for (const [cx, cy] of [[-0.9, -0.42], [0.9, -0.42], [0.9, 0.42], [-0.9, 0.42]]) { g.beginPath(); g.arc(cx, cy, 0.11, 0, TAU); g.fill(); }
    }
    g.restore();
  }
  // gyrophare sur la cabine : orange chargé, rouge et vif déchargé
  g.translate(2.9, -1.85);
  const gg = vide ? Math.round(50 + 30 * clin) : Math.round(150 + 40 * clin);
  g.fillStyle = 'rgba(255,' + gg + ',30,' + (0.18 + 0.2 * clin).toFixed(3) + ')';
  g.beginPath(); g.arc(0, 0, 0.7, 0, TAU); g.fill();
  // la forme dit l'état : disque (chargé) ou triangle d'avertissement (déchargé, exposé)
  voyant(g, 0, 0, vide ? 0.34 : 0.22, vide, 'rgb(255,' + gg + ',40)');
  if (fin && !calm) {
    g.strokeStyle = 'rgba(255,230,160,' + (0.4 + 0.4 * clin).toFixed(3) + ')'; g.lineWidth = 0.07;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t * 6) * 0.9, Math.sin(t * 6) * 0.9); g.stroke();
  }
  if (partie(h)) { g.fillStyle = 'rgba(10,12,20,0.3)'; g.beginPath(); g.arc(-2.9, 1.85, 2.4, 0, TAU); g.fill(); }
  g.restore();
}

/** Marge (tuiles) autour d'un point de largage : l'anneau, son voile et ses chevrons. */
export const PORTIQUE_MARQUE_MARGE = 4;

/**
 * Vrai si une marque au sol du portique touche la vue [x0, x1] x [y0, y1] : les anneaux de largage sont posés autour du cerveau, souvent à des dizaines de tuiles du
 * portique lui-même. Ils doivent se dessiner même quand le portique est hors champ (le joueur regarde alors son cerveau, pas le boss). Pur.
 */
export function marquesPortiqueDansVue(h: Pick<Human, 'cd3' | 'pts'>, x0: number, y0: number, x1: number, y1: number): boolean {
  const pts = h.pts;
  if (pts === undefined || h.cd3 === 3 || h.cd3 === 1) return false;
  const m = PORTIQUE_MARQUE_MARGE;
  for (let i = 0; i + 1 < pts.length; i += 2) if (pts[i] >= x0 - m && pts[i] <= x1 + m && pts[i + 1] >= y0 - m && pts[i + 1] <= y1 + m) return true;
  return false;
}

/**
 * Sous les unités. À l'annonce (h.pts) : à chaque point de largage, un anneau rouge au sol avec un arc qui se remplit jusqu'à l'ouverture (`progres` : 0 à l'annonce, 1 à la
 * chute), l'ombre d'un conteneur qui descend du ciel, des chevrons qui convergent, et un trait pointillé du portique à ce point. Déchargé : un anneau rouge qui pulse autour
 * du portique, et un voile rouge pâle (il est vide et exposé : lance la meute). Chargé et sans annonce : rien, le portique roule blindé.
 */
export function souPortique(g: Ctx, h: Human, x: number, y: number, time: number, calm: boolean): void {
  const t = calm ? 0 : time;
  if (partie(h)) return;
  const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 9);
  if (portiqueDecharge(h)) {
    // vide et exposé : anneau d'alerte à flèches vers le portique, sorti du châssis (4,2 tuiles de demi-côté) pour se voir (voir signauxBoss.ts)
    anneauDanger(g, x, y, 4.7 + 0.2 * pulse, pulse, 'expose');
    return;
  }
  const pts = h.pts;
  if (pts === undefined) return;
  const marque = BOSS.portique.marque;
  const progres = Math.max(0, Math.min(1, 1 - (h.cd2 ?? 0) / marque));
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const px = pts[i], py = pts[i + 1];
    // trait pointillé du portique au point : un trait sombre dessous pour le lire sur l'herbe claire comme la nuit
    const tir = (): void => { g.beginPath(); g.moveTo(x, y); g.lineTo(px, py); };
    g.setLineDash([]);
    g.strokeStyle = 'rgba(22,6,10,0.4)'; g.lineWidth = 0.2; tir(); g.stroke();
    g.strokeStyle = coulDanger(0.55); g.lineWidth = 0.1;
    g.setLineDash([0.3, 0.35]); g.lineDashOffset = -t * 2.5;
    tir(); g.stroke();
    g.setLineDash([]);
    // zone d'atterrissage : anneau hachuré, tirets radiaux et croix de visée
    anneauDanger(g, px, py, 2.4, pulse, 'zone', 0.75 + 0.25 * progres);
    // arc de progression : trait sombre épais dessous, jaune dessus, repères aux quarts et pastille à l'extrémité (un cadran qui se remplit)
    const fin = -Math.PI / 2 + TAU * progres;
    const arc = (): void => { g.beginPath(); g.arc(px, py, 1.8, -Math.PI / 2, fin); };
    if (progres > 0.005) {
      g.strokeStyle = 'rgba(22,6,10,0.85)'; g.lineWidth = 0.4; arc(); g.stroke();
      g.strokeStyle = coulProgres(0.98); g.lineWidth = 0.22; arc(); g.stroke();
    }
    g.strokeStyle = 'rgba(22,6,10,0.8)'; g.lineWidth = 0.08;
    for (let q = 0; q < 4; q++) { const a = -Math.PI / 2 + q * Math.PI / 2; g.beginPath(); g.moveTo(px + Math.cos(a) * 1.55, py + Math.sin(a) * 1.55); g.lineTo(px + Math.cos(a) * 2.05, py + Math.sin(a) * 2.05); g.stroke(); }
    g.fillStyle = coulProgres(1); g.strokeStyle = 'rgba(22,6,10,0.9)'; g.lineWidth = 0.08;
    g.beginPath(); g.arc(px + Math.cos(fin) * 1.8, py + Math.sin(fin) * 1.8, 0.2, 0, TAU); g.fill(); g.stroke();
    // ombre du conteneur qui descend : grande et pâle au début, nette à l'arrivée
    const e = 1.7 - 0.7 * progres;
    g.save();
    g.translate(px, py); g.scale(e, e);
    g.fillStyle = 'rgba(0,0,0,' + (0.12 + 0.28 * progres).toFixed(3) + ')';
    g.beginPath(); g.roundRect(-1.0, -0.48, 2.0, 0.96, 0.08); g.fill();
    g.strokeStyle = 'rgba(255,200,140,' + (0.3 + 0.4 * progres).toFixed(3) + ')'; g.lineWidth = 0.06;
    g.beginPath(); g.roundRect(-1.0, -0.48, 2.0, 0.96, 0.08); g.stroke();
    g.restore();
    // chevrons qui convergent vers le point
    if (!calm) {
      g.strokeStyle = coulDanger(0.85); g.lineWidth = 0.1;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + Math.PI / 4, d = 3.2 - 0.9 * ((t * 1.6 + k * 0.25) % 1);
        const cx = px + Math.cos(a) * d, cy = py + Math.sin(a) * d;
        g.beginPath(); g.moveTo(cx + Math.cos(a + 2.6) * 0.32, cy + Math.sin(a + 2.6) * 0.32); g.lineTo(cx, cy); g.lineTo(cx + Math.cos(a - 2.6) * 0.32, cy + Math.sin(a - 2.6) * 0.32); g.stroke();
      }
    }
  }
}
