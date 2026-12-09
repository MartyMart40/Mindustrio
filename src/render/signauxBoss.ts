/**
 * Signaux de danger des boss : formes et motifs communs, pour que chaque annonce reste lisible sans la couleur (daltonisme, nuit, Effets réduits).
 *
 * La couleur seule ne suffit pas : un anneau rouge sur l'herbe devient brun chez un deutéranope, et la nuit le rouge sombre se perd dans le noir. Chaque signal porte
 * donc, en plus de sa teinte, un double contour (un liseré clair et un trait sombre épais : il se lit sur fond clair comme sur fond noir), des hachures ou des
 * repères réguliers (croix de visée, flèches vers le centre, chevrons dans le sens de la menace) qui ne dépendent ni de la teinte ni de l'animation : en Effets réduits
 * ils restent fixes. Tout se trace dans le repère des tuiles (le contexte est déjà à l'échelle) ; rien n'est tiré au hasard.
 */
import { getPref } from '../ui/confort';
import { normMode } from './couleurs';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Vrai en mode Couleurs « Daltonisme » : le danger passe du rouge au rose vermillon de la barre de vie basse (couleurs.ts), plus net sur le vert et le brun. */
export function dangerDalto(): boolean {
  try { return normMode(getPref('couleurs')) === 'daltonisme'; } catch { return false; }
}

/** Couleur du danger avec son opacité : rouge en Normales, rose vermillon (#e8407c) en daltonisme. */
export function coulDanger(a: number): string {
  return (dangerDalto() ? 'rgba(232,64,124,' : 'rgba(255,60,40,') + a.toFixed(3) + ')';
}
/** Couleur claire du danger (cœur des tirets, hachures), qui se lit sur le sombre comme sur le clair. */
export function coulDangerClair(a: number): string {
  return (dangerDalto() ? 'rgba(255,214,232,' : 'rgba(255,222,205,') + a.toFixed(3) + ')';
}
/** Jaune de progression (arc du largage) : jaune pur en daltonisme (#f0e442), jaune chaud sinon. */
export function coulProgres(a: number): string {
  return (dangerDalto() ? 'rgba(240,228,66,' : 'rgba(255,230,120,') + a.toFixed(3) + ')';
}

/** Contour épais à deux couches (liseré clair puis trait sombre) : à appeler avant de tracer le chemin colorié de même forme avec `trace`. */
export function contourDouble(g: Ctx, largeur: number, trace: () => void, a = 1): void {
  g.strokeStyle = 'rgba(255,240,230,' + (0.6 * a).toFixed(3) + ')'; g.lineWidth = largeur + 0.34;
  trace(); g.stroke();
  g.strokeStyle = 'rgba(22,6,10,' + (0.85 * a).toFixed(3) + ')'; g.lineWidth = largeur + 0.18;
  trace(); g.stroke();
}

/** Hachures obliques dans un disque (la zone dangereuse est hachurée, pas seulement teintée). Opacité `a`, pas `pas` en tuiles. */
export function hachuresDisque(g: Ctx, cx: number, cy: number, r: number, a: number, pas = 0.5): void {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
  g.strokeStyle = coulDangerClair(a); g.lineWidth = 0.07;
  g.beginPath();
  for (let d = -r * 2; d <= r * 2; d += pas) { g.moveTo(cx + d - r, cy + r); g.lineTo(cx + d + r, cy - r); }
  g.stroke();
  g.restore();
}

/** Croix de visée (X) au centre d'une zone d'impact : « ici, ça tombe ». */
export function croixVisee(g: Ctx, cx: number, cy: number, r: number, a: number): void {
  const trace = (): void => { g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); };
  g.lineCap = 'round';
  contourDouble(g, 0.2, trace, a);
  g.strokeStyle = coulDanger(Math.min(1, a + 0.15)); g.lineWidth = 0.2;
  trace(); g.stroke();
}

/**
 * Anneau d'alerte : double contour épais, couleur de danger, et un motif qui dit le sens.
 * 'zone' : zone d'impact (hachures dedans, tirets radiaux dehors, croix de visée au centre) ;
 * 'expose' : cible exposée, « frappe ici » (huit flèches pleines pointées vers le centre).
 * `p` : pulsation de 0 à 1 (fixe 0,8 en Effets réduits), `a` : opacité générale.
 */
export function anneauDanger(g: Ctx, cx: number, cy: number, r: number, p: number, forme: 'zone' | 'expose', a = 1): void {
  const trace = (): void => { g.beginPath(); g.arc(cx, cy, r, 0, TAU); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = coulDanger((0.1 + 0.1 * p) * a);
  trace(); g.fill();
  hachuresDisque(g, cx, cy, r, (forme === 'zone' ? 0.38 : 0.28) * a, 0.42);
  contourDouble(g, 0.2, trace, a);
  g.strokeStyle = coulDanger((0.7 + 0.3 * p) * a); g.lineWidth = 0.2;
  trace(); g.stroke();
  if (forme === 'zone') {
    // tirets radiaux sur le pourtour : une couronne de repères, qui ne dépend pas de la teinte
    const n = 16;
    g.strokeStyle = coulDangerClair(0.95 * a); g.lineWidth = 0.12;
    g.beginPath();
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU; g.moveTo(cx + Math.cos(t) * (r + 0.1), cy + Math.sin(t) * (r + 0.1)); g.lineTo(cx + Math.cos(t) * (r + 0.5), cy + Math.sin(t) * (r + 0.5)); }
    g.stroke();
    croixVisee(g, cx, cy, Math.min(0.55, r * 0.25), a);
  } else {
    // flèches pleines vers le centre : « tire ici »
    const n = 8;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU + Math.PI / 8;
      const c = Math.cos(t), s = Math.sin(t);
      const px = cx + c * (r + 0.3), py = cy + s * (r + 0.3); // pointe, vers l'intérieur
      const bx = cx + c * (r + 1.15), by = cy + s * (r + 1.15); // base
      const tr = (): void => { g.beginPath(); g.moveTo(px - c * 0.02, py - s * 0.02); g.lineTo(bx - s * 0.42, by + c * 0.42); g.lineTo(bx + s * 0.42, by - c * 0.42); g.closePath(); };
      g.fillStyle = coulDanger(0.95 * a);
      tr(); g.fill();
      g.strokeStyle = 'rgba(22,6,10,' + (0.85 * a).toFixed(3) + ')'; g.lineWidth = 0.07;
      tr(); g.stroke();
    }
  }
}

/**
 * Bande de danger entre deux points (passe du Gyrodyne, trait de la Moissonneuse) : bord sombre et clair épais, bande de danger, tirets clairs qui défilent,
 * et des chevrons réguliers dans le sens de la menace (du départ vers l'arrivée). `largeur` : largeur de la bande en tuiles.
 */
export function bandeDanger(g: Ctx, x0: number, y0: number, x1: number, y1: number, largeur: number, p: number, t: number): void {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
  if (d < 0.01) return;
  const ux = dx / d, uy = dy / d;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const ligne = (): void => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); };
  g.strokeStyle = coulDanger(0.34 + 0.2 * p); g.lineWidth = largeur;
  ligne(); g.stroke();
  // deux bords épais en trait plein (sombre dessous, danger dessus) : la bande se lit par sa forme, et son remplissage garde son aspect
  const ox = -uy * largeur / 2, oy = ux * largeur / 2;
  for (const sg of [-1, 1]) {
    const bord = (): void => { g.beginPath(); g.moveTo(x0 + ox * sg, y0 + oy * sg); g.lineTo(x1 + ox * sg, y1 + oy * sg); };
    g.strokeStyle = 'rgba(255,240,230,0.45)'; g.lineWidth = 0.3; bord(); g.stroke();
    g.strokeStyle = 'rgba(22,6,10,0.8)'; g.lineWidth = 0.2; bord(); g.stroke();
    g.strokeStyle = coulDanger(0.95); g.lineWidth = 0.1; bord(); g.stroke();
  }
  g.strokeStyle = coulDangerClair(0.7 + 0.3 * p); g.lineWidth = 0.2;
  g.setLineDash([0.7, 0.45]); g.lineDashOffset = -t * 4;
  ligne(); g.stroke();
  g.setLineDash([]);
  // chevrons « > » sur la bande, espacés de 1,8 tuile : visibles sans la couleur
  const pas = 1.8, n = Math.min(24, Math.floor(d / pas));
  const hw = Math.min(largeur * 0.42, 0.9), hl = hw * 0.8;
  for (let i = 1; i <= n; i++) {
    const k = i * pas - pas * 0.5;
    const cx = x0 + ux * k, cy = y0 + uy * k;
    const tr = (): void => {
      g.beginPath();
      g.moveTo(cx - ux * hl - uy * hw, cy - uy * hl + ux * hw); g.lineTo(cx + ux * hl, cy + uy * hl); g.lineTo(cx - ux * hl + uy * hw, cy - uy * hl - ux * hw);
    };
    g.strokeStyle = 'rgba(22,6,10,0.8)'; g.lineWidth = 0.3; tr(); g.stroke();
    g.strokeStyle = coulDangerClair(0.95); g.lineWidth = 0.14; tr(); g.stroke();
  }
}

/**
 * Voyant à deux formes : disque pour « tout va bien / en cours », triangle d'avertissement pour « danger » : la forme porte le sens, pas seulement le vert et le rouge.
 * Centre (cx, cy), rayon r. `danger` choisit la forme.
 */
export function voyant(g: Ctx, cx: number, cy: number, r: number, danger: boolean, fond: string): void {
  g.lineJoin = 'round';
  g.fillStyle = fond;
  g.strokeStyle = 'rgba(14,16,22,0.9)'; g.lineWidth = r * 0.3;
  g.beginPath();
  if (danger) { g.moveTo(cx, cy - r * 1.15); g.lineTo(cx + r * 1.1, cy + r * 0.85); g.lineTo(cx - r * 1.1, cy + r * 0.85); g.closePath(); }
  else g.arc(cx, cy, r, 0, TAU);
  g.fill(); g.stroke();
  if (danger) {
    g.strokeStyle = 'rgba(14,16,22,0.95)'; g.lineWidth = r * 0.28; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy - r * 0.45); g.lineTo(cx, cy + r * 0.2); g.stroke();
    g.fillStyle = 'rgba(14,16,22,0.95)';
    g.beginPath(); g.arc(cx, cy + r * 0.55, r * 0.16, 0, TAU); g.fill();
  }
}
