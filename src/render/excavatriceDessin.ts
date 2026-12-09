/**
 * Excavatrice-pilleuse : dessins par code.
 *
 * Le corps (excavatrice à roue-pelle vue de dessus : deux larges chenilles, un châssis jaune de chantier à bandes noires, une cabine vitrée, un contrepoids, le
 * cadre de la benne à l'arrière) est un lutin pré-rendu comme les autres humains (voir humains.ts), tourné vers l'est. Ce qui vit se trace en direct : par-dessus
 * (`surcoucheExcavatrice`), la flèche en treillis et sa roue à godets, le tapis roulant qui ramène la récolte, le tas qui monte dans la benne, la trappe de curage
 * et le gyrophare. Trois poses, reconnaissables à la forme seule (mode daltonisme) : EN ROUTE, flèche courte et roue immobile ; ELLE CREUSE, flèche longue, roue qui
 * tourne, gerbe de terre et tapis en marche ; ROUE BOURRÉE, flèche relevée de travers, roue arrêtée et engorgée, trappe ouverte sur le flanc et triangle d'alerte.
 * Sous les unités (`souExcavatrice`) : la racine visée est encadrée par quatre équerres de chantier et reliée par un pointillé ; pendant le creusement, un cercle
 * hachuré montre la zone où les racines ne livrent plus rien ; roue bourrée, un anneau rouge qui pulse et quatre triangles pointés vers elle : c'est le moment de frapper.
 * Tout est calculé depuis le temps de l'écran et l'état du boss : aucun tirage au hasard.
 */
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { excavatriceBourree, excavatriceCreuse, excavatriceRemplissage, excavatriceVisee } from '../sim/excavatrice';
import { shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CONTOUR = '#14120c';

/** demi-côté du lutin (tuiles) */
export const EXCAV_DEMI = 3.9;

/** Corps de l'Excavatrice-pilleuse, vu de dessus, tourné vers +x. (x, y) : centre à l'écran, u : taille d'une tuile. La flèche et la roue se tracent par-dessus. */
export function dessinerExcavatrice(g: Ctx, x: number, y: number, u: number, ang: number, _t: number, col: string, fin: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(u, u);
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
  // ombre propre sous le châssis
  g.fillStyle = 'rgba(0,0,0,0.26)';
  g.beginPath(); g.roundRect(-3.3, -2.3, 5.4, 4.8, 0.4); g.fill();
  // deux larges chenilles, avec leurs patins
  for (const s of [-1, 1]) {
    g.fillStyle = '#23262b';
    g.beginPath(); g.roundRect(-3.0, s * 1.75 - 0.55, 4.9, 1.1, 0.32); g.fill(); g.stroke();
    g.fillStyle = '#3b4047';
    g.beginPath(); g.roundRect(-2.8, s * 1.75 - 0.36, 4.5, 0.72, 0.2); g.fill();
    if (fin) {
      g.strokeStyle = '#17191d'; g.lineWidth = 0.06;
      for (let k = 0; k < 11; k++) { const px = -2.65 + k * 0.42; g.beginPath(); g.moveTo(px, s * 1.75 - 0.5); g.lineTo(px, s * 1.75 + 0.5); g.stroke(); }
      g.strokeStyle = CONTOUR; g.lineWidth = 0.09;
    }
  }
  // contrepoids à l'arrière : un bloc sombre boulonné
  g.fillStyle = '#4a4d52';
  g.beginPath(); g.roundRect(-3.45, -0.9, 0.9, 1.8, 0.18); g.fill(); g.stroke();
  // châssis : jaune de chantier (la couleur du boss), capot plus clair
  g.fillStyle = col;
  g.beginPath(); g.roundRect(-2.7, -1.3, 4.1, 2.6, 0.3); g.fill(); g.stroke();
  g.fillStyle = shade(col, 0.16);
  g.beginPath(); g.roundRect(-2.5, -1.12, 3.7, 2.24, 0.22); g.fill();
  // bandes noires de danger sur le pare-chocs avant
  g.save();
  g.beginPath(); g.roundRect(1.05, -1.3, 0.35, 2.6, 0.1); g.clip();
  g.fillStyle = '#1a1c20';
  for (let k = -6; k <= 6; k++) { g.beginPath(); g.moveTo(1.05, k * 0.42); g.lineTo(1.4, k * 0.42 + 0.22); g.lineTo(1.4, k * 0.42 + 0.43); g.lineTo(1.05, k * 0.42 + 0.21); g.closePath(); g.fill(); }
  g.restore();
  // cadre de la benne, à l'arrière : une caisse ouverte (son contenu se trace par-dessus)
  g.fillStyle = '#2a2622';
  g.beginPath(); g.roundRect(-2.35, -0.85, 1.7, 1.7, 0.12); g.fill(); g.stroke();
  g.fillStyle = '#15130f';
  g.beginPath(); g.roundRect(-2.2, -0.7, 1.4, 1.4, 0.08); g.fill();
  // tourelle de la flèche : une couronne d'orientation au centre avant
  g.fillStyle = '#5a5e66';
  g.beginPath(); g.arc(0.35, 0, 0.72, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#7b808a';
  g.beginPath(); g.arc(0.35, 0, 0.42, 0, TAU); g.fill();
  // cabine vitrée, à gauche de la tourelle
  g.fillStyle = '#39485f';
  g.beginPath(); g.roundRect(-0.4, -1.22, 1.3, 0.62, 0.18); g.fill(); g.stroke();
  g.fillStyle = '#7fc4d8';
  g.beginPath(); g.roundRect(0.35, -1.14, 0.45, 0.46, 0.1); g.fill();
  if (fin) {
    // grilles du moteur et boulons du contrepoids
    g.strokeStyle = shade(col, -0.3); g.lineWidth = 0.05;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-0.3 + k * 0.22, 0.72); g.lineTo(-0.3 + k * 0.22, 1.08); g.stroke(); }
    g.fillStyle = '#23262b';
    for (const s of [-0.6, 0, 0.6]) { g.beginPath(); g.arc(-3.0, s, 0.07, 0, TAU); g.fill(); }
  }
  g.restore();
}

/** Vrai pendant le départ. */
function partie(h: Human): boolean { return h.cd3 === 3; }

/** La roue à godets dans le repère courant : centre (0, 0), rayon 1, `rot` son angle, `n` godets carrés ; `engorge` : des paquets de matière collés entre les godets. */
function roue(g: Ctx, rot: number, fin: boolean, engorge: boolean): void {
  // ombre
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath(); g.arc(0.12, 0.16, 1.05, 0, TAU); g.fill();
  // godets : des pelles carrées tout autour (c'est la silhouette de l'engin)
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    g.save();
    g.rotate(a); g.translate(1.0, 0);
    g.fillStyle = '#8a8f98'; g.strokeStyle = CONTOUR; g.lineWidth = 0.06;
    g.beginPath(); g.moveTo(-0.16, -0.24); g.lineTo(0.3, -0.2); g.lineTo(0.38, 0.24); g.lineTo(-0.16, 0.24); g.closePath(); g.fill(); g.stroke();
    if (fin) { g.fillStyle = '#d7dbe2'; g.beginPath(); g.moveTo(0.3, -0.2); g.lineTo(0.42, -0.26); g.lineTo(0.38, 0.0); g.closePath(); g.fill(); }
    g.restore();
  }
  // jante et moyeu
  g.fillStyle = '#4b5058'; g.strokeStyle = CONTOUR; g.lineWidth = 0.08;
  g.beginPath(); g.arc(0, 0, 0.9, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#2b2e34';
  g.beginPath(); g.arc(0, 0, 0.66, 0, TAU); g.fill();
  g.strokeStyle = '#9aa0aa'; g.lineWidth = 0.09;
  for (let i = 0; i < 4; i++) { const a = rot + (i / 4) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2); g.lineTo(Math.cos(a) * 0.82, Math.sin(a) * 0.82); g.stroke(); }
  g.fillStyle = '#c9a227'; g.strokeStyle = CONTOUR; g.lineWidth = 0.06;
  g.beginPath(); g.arc(0, 0, 0.24, 0, TAU); g.fill(); g.stroke();
  if (engorge) {
    // bourrage : des paquets de matière vivante coincés entre les godets
    for (let i = 0; i < n; i += 2) {
      const a = rot + ((i + 0.5) / n) * TAU;
      g.fillStyle = i % 4 === 0 ? '#7a3f8a' : '#4f8a3a'; g.strokeStyle = CONTOUR; g.lineWidth = 0.05;
      g.beginPath(); g.arc(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.26, 0, TAU); g.fill(); g.stroke();
    }
  }
}

/**
 * Par-dessus le lutin : la flèche, la roue, le tapis, la benne, la trappe et le gyrophare. En route : flèche courte, roue immobile. Elle creuse : flèche longue, roue qui
 * tourne, terre projetée, chevrons du tapis qui reculent vers la benne. Roue bourrée : flèche relevée de travers, roue arrêtée et engorgée, trappe de curage ouverte sur le
 * flanc droit avec un triangle d'alerte, gyrophare rouge. La benne montre le tas pris. `calm` : Effets réduits (rien d'animé). `fin` : qualité haute.
 */
export function surcoucheExcavatrice(g: Ctx, h: Human, x: number, y: number, ang: number, time: number, calm: boolean, fin: boolean): void {
  const t = calm ? 0 : time;
  const creuse = excavatriceCreuse(h), bourree = excavatriceBourree(h);
  const clin = calm ? 0.8 : 0.5 + 0.5 * Math.sin(t * 12);
  g.save();
  g.translate(x, y); g.rotate(ang);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // benne : le tas monte avec le remplissage (un tas brun et vert, bosselé)
  const plein = excavatriceRemplissage(h);
  if (plein > 0.005) {
    const r = 0.25 + 0.45 * Math.sqrt(plein);
    g.fillStyle = '#6b4a2a'; g.strokeStyle = CONTOUR; g.lineWidth = 0.05;
    g.beginPath(); g.arc(-1.5, 0, r, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#5f9a3e';
    g.beginPath(); g.arc(-1.62, -0.1, r * 0.55, 0, TAU); g.fill();
    g.fillStyle = '#b0764f';
    g.beginPath(); g.arc(-1.36, 0.14, r * 0.4, 0, TAU); g.fill();
  }
  // tapis roulant : de la tourelle à la benne ; ses chevrons reculent quand elle creuse
  g.fillStyle = '#1d1f23'; g.strokeStyle = CONTOUR; g.lineWidth = 0.06;
  g.beginPath(); g.roundRect(-1.0, -0.2, 1.2, 0.4, 0.08); g.fill(); g.stroke();
  g.strokeStyle = creuse ? '#e8d27a' : '#6b6f76'; g.lineWidth = 0.06;
  const dec = creuse && !calm ? (t * 1.6) % 0.3 : 0;
  for (let k = 0; k < 4; k++) { const px = 0.05 - k * 0.3 - dec; if (px < -0.92) continue; g.beginPath(); g.moveTo(px + 0.1, -0.13); g.lineTo(px, 0); g.lineTo(px + 0.1, 0.13); g.stroke(); }
  // flèche : courte en route, longue quand elle creuse, relevée de travers quand la roue est bourrée
  const portee = creuse ? 3.55 : bourree ? 2.75 : 2.9;
  const biais = bourree ? -0.42 : 0;
  g.save();
  g.translate(0.35, 0); g.rotate(biais);
  if (bourree) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.roundRect(0.3, 0.1, portee - 0.2, 0.6, 0.1); g.fill(); }
  const L = portee - 0.35;
  g.fillStyle = '#c9a227'; g.strokeStyle = CONTOUR; g.lineWidth = 0.07;
  g.beginPath(); g.moveTo(0, -0.34); g.lineTo(L, -0.2); g.lineTo(L, 0.2); g.lineTo(0, 0.34); g.closePath(); g.fill(); g.stroke();
  // treillis : des croisillons sombres dans la flèche
  g.strokeStyle = '#3a2f10'; g.lineWidth = 0.05;
  const nb = fin ? 6 : 3;
  for (let k = 0; k < nb; k++) {
    const a0 = (k / nb) * L, a1 = ((k + 1) / nb) * L;
    const w0 = 0.3 - 0.12 * (k / nb), w1 = 0.3 - 0.12 * ((k + 1) / nb);
    g.beginPath(); g.moveTo(a0, -w0); g.lineTo(a1, w1); g.moveTo(a0, w0); g.lineTo(a1, -w1); g.stroke();
  }
  // roue à godets au bout de la flèche
  g.translate(L + 0.55, 0);
  const sc = bourree ? 1.08 : 1; // relevée : elle paraît plus près de l'oeil
  g.scale(sc, sc);
  roue(g, creuse && !calm ? t * 4.2 : 0.2, fin, bourree);
  if (creuse && !calm) {
    // gerbe de terre : des mottes qui partent de la roue, vers l'avant et sur les côtés
    for (let k = 0; k < (fin ? 7 : 4); k++) {
      const p = (t * 1.7 + k * 0.37) % 1;
      const a = -1.1 + k * 0.36;
      const d = 1.2 + p * 1.5;
      g.fillStyle = 'rgba(' + (k % 2 === 0 ? '120,86,52' : '86,128,60') + ',' + (0.85 * (1 - p)).toFixed(3) + ')';
      g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.16 * (1 - 0.5 * p), 0, TAU); g.fill();
    }
  }
  g.restore();
  if (bourree) {
    // trappe de curage ouverte sur le flanc droit : un volet rabattu, l'intérieur rouge, et un triangle d'alerte (forme, pas seulement couleur)
    g.fillStyle = 'rgba(255,60,40,' + (0.6 + 0.35 * clin).toFixed(3) + ')'; g.strokeStyle = CONTOUR; g.lineWidth = 0.06;
    g.beginPath(); g.roundRect(-0.75, 0.55, 1.1, 0.6, 0.08); g.fill(); g.stroke();
    g.fillStyle = '#c9a227';
    g.beginPath(); g.moveTo(-0.75, 1.15); g.lineTo(0.35, 1.15); g.lineTo(0.5, 1.75); g.lineTo(-0.9, 1.75); g.closePath(); g.fill(); g.stroke();
    g.save();
    g.translate(-1.5, 0); g.rotate(-ang); // le triangle d'alerte reste droit à l'écran, au-dessus de la benne
    g.fillStyle = 'rgba(255,225,90,' + (0.75 + 0.25 * clin).toFixed(3) + ')'; g.strokeStyle = CONTOUR; g.lineWidth = 0.08;
    g.beginPath(); g.moveTo(0, -0.62); g.lineTo(0.6, 0.42); g.lineTo(-0.6, 0.42); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = CONTOUR;
    g.beginPath(); g.roundRect(-0.06, -0.3, 0.12, 0.42, 0.04); g.fill();
    g.beginPath(); g.arc(0, 0.26, 0.07, 0, TAU); g.fill();
    g.restore();
  }
  // gyrophare sur la cabine : orange au travail, rouge et vif quand la roue est bourrée
  g.translate(0.0, -0.9);
  const gg = bourree ? Math.round(50 + 30 * clin) : Math.round(150 + 40 * clin);
  g.fillStyle = 'rgba(255,' + gg + ',30,' + (0.16 + 0.2 * clin).toFixed(3) + ')';
  g.beginPath(); g.arc(0, 0, 0.6, 0, TAU); g.fill();
  g.fillStyle = 'rgb(255,' + gg + ',40)';
  g.beginPath(); g.arc(0, 0, 0.2, 0, TAU); g.fill();
  if (fin && !calm) {
    g.strokeStyle = 'rgba(255,230,160,' + (0.4 + 0.4 * clin).toFixed(3) + ')'; g.lineWidth = 0.07;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t * 6) * 0.8, Math.sin(t * 6) * 0.8); g.stroke();
  }
  if (partie(h)) { g.fillStyle = 'rgba(10,12,20,0.3)'; g.beginPath(); g.arc(0, 0.9, 2.6, 0, TAU); g.fill(); }
  g.restore();
}

/** Une équerre de chantier (deux traits à angle droit) au coin (cx, cy), ouverte vers le centre. */
function equerre(g: Ctx, cx: number, cy: number, sx: number, sy: number, l: number): void {
  g.beginPath(); g.moveTo(cx - sx * l, cy); g.lineTo(cx, cy); g.lineTo(cx, cy - sy * l); g.stroke();
}

/**
 * Sous les unités. En route avec une racine visée : un pointillé de l'excavatrice à la racine, et quatre équerres jaunes qui encadrent la racine (elles se resserrent
 * en battant), avec un chevron qui descend dessus. Elle creuse : un cercle hachuré brun de `rayon` tuiles (les racines dedans ne livrent plus rien) et un arc clair qui
 * se vide jusqu'au bourrage. Roue bourrée : un anneau rouge qui pulse et quatre triangles pleins pointés vers elle (frappe maintenant), l'arc se vide jusqu'au redémarrage.
 */
export function souExcavatrice(g: Ctx, h: Human, x: number, y: number, time: number, calm: boolean): void {
  const t = calm ? 0 : time;
  if (partie(h)) return;
  const E = BOSS.excavatrice;
  const pulse = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 9);
  if (excavatriceBourree(h)) {
    const reste = Math.max(0, Math.min(1, (h.cd2 ?? 0) / E.bourrage));
    g.fillStyle = 'rgba(255,80,60,' + (0.07 + 0.09 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,60,40,' + (0.45 + 0.4 * pulse).toFixed(3) + ')'; g.lineWidth = 0.16;
    g.beginPath(); g.arc(x, y, 3.5 + 0.2 * pulse, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,230,120,0.95)'; g.lineWidth = 0.2;
    g.beginPath(); g.arc(x, y, 3.05, -Math.PI / 2, -Math.PI / 2 + TAU * reste); g.stroke();
    // quatre triangles pleins pointés vers elle : le signal de la fenêtre, lisible sans la couleur
    g.fillStyle = 'rgba(255,90,60,' + (0.7 + 0.3 * pulse).toFixed(3) + ')'; g.strokeStyle = 'rgba(20,10,8,0.9)'; g.lineWidth = 0.1;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI / 4, d = 5.0 - 0.4 * pulse;
      const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d;
      g.beginPath();
      g.moveTo(cx - Math.cos(a) * 0.95, cy - Math.sin(a) * 0.95);
      g.lineTo(cx + Math.cos(a + 2.1) * 0.75, cy + Math.sin(a + 2.1) * 0.75);
      g.lineTo(cx + Math.cos(a - 2.1) * 0.75, cy + Math.sin(a - 2.1) * 0.75);
      g.closePath(); g.fill(); g.stroke();
    }
    return;
  }
  if (excavatriceCreuse(h)) {
    const reste = Math.max(0, Math.min(1, (h.cd2 ?? 0) / E.creuse));
    g.fillStyle = 'rgba(96,64,32,0.16)';
    g.beginPath(); g.arc(x, y, E.rayon, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(214,170,90,0.8)'; g.lineWidth = 0.12;
    g.setLineDash([0.5, 0.35]); g.lineDashOffset = -t * 1.2;
    g.beginPath(); g.arc(x, y, E.rayon, 0, TAU); g.stroke();
    g.setLineDash([]);
    // hachures courtes vers l'intérieur : la zone ensevelie
    g.strokeStyle = 'rgba(214,170,90,0.55)'; g.lineWidth = 0.08;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU + (calm ? 0 : t * 0.15);
      g.beginPath(); g.moveTo(x + Math.cos(a) * E.rayon, y + Math.sin(a) * E.rayon); g.lineTo(x + Math.cos(a + 0.12) * (E.rayon - 0.55), y + Math.sin(a + 0.12) * (E.rayon - 0.55)); g.stroke();
    }
    g.strokeStyle = 'rgba(255,240,180,0.9)'; g.lineWidth = 0.18;
    g.beginPath(); g.arc(x, y, E.rayon - 0.9, -Math.PI / 2, -Math.PI / 2 + TAU * reste); g.stroke();
    return;
  }
  const c = excavatriceVisee(h);
  if (c === null) return;
  // pointillé de l'excavatrice à la racine visée
  g.strokeStyle = 'rgba(255,200,70,0.55)'; g.lineWidth = 0.1;
  g.setLineDash([0.4, 0.4]); g.lineDashOffset = -t * 2.5;
  g.beginPath(); g.moveTo(x, y); g.lineTo(c.x, c.y); g.stroke();
  g.setLineDash([]);
  // quatre équerres de chantier qui encadrent la racine, et un voile pâle
  const e = 1.25 + 0.2 * pulse;
  g.fillStyle = 'rgba(255,190,60,0.12)';
  g.beginPath(); g.rect(c.x - e, c.y - e, e * 2, e * 2); g.fill();
  g.strokeStyle = 'rgba(20,14,6,0.85)'; g.lineWidth = 0.3;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) equerre(g, c.x + sx * e, c.y + sy * e, sx, sy, 0.7);
  g.strokeStyle = 'rgba(255,205,70,0.98)'; g.lineWidth = 0.17;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) equerre(g, c.x + sx * e, c.y + sy * e, sx, sy, 0.7);
  // chevron qui descend sur la racine : « elle vient creuser ici »
  const p = calm ? 0.5 : (t * 1.4) % 1;
  g.strokeStyle = 'rgba(255,225,120,' + (0.95 - 0.5 * p).toFixed(3) + ')'; g.lineWidth = 0.16;
  for (let k = 0; k < 2; k++) {
    const cy = c.y - 2.5 + p * 0.7 + k * 0.5;
    g.beginPath(); g.moveTo(c.x - 0.45, cy); g.lineTo(c.x, cy + 0.4); g.lineTo(c.x + 0.45, cy); g.stroke();
  }
}
