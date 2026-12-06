/**
 * Habillage des lutins pré-rendus selon le style visuel (voir style.ts) : un halo lumineux autour de la
 * silhouette en Néon, un liseré d'encre noire en Encre. Fait une seule fois, à la fabrication de la planche
 * (jamais à l'image) : à l'écran, le lutin habillé est posé comme les autres. Réservé aux humains et aux
 * constructions humaines : les planches d'organes y perdaient plusieurs images par seconde (voir sprites.ts).
 *
 * La silhouette est la transparence du lutin ; on la teint d'une couleur unie, on la décale dans quelques
 * directions et on la pose derrière le dessin. La planche est traitée d'un coup (24 copies au plus).
 * La marge des cases est plus large que le halo, donc rien ne déborde sur la case voisine.
 */
import type { Style } from './style';

const TAU = Math.PI * 2;

function effacer(c: HTMLCanvasElement): void { const x = c.getContext('2d'); if (x) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.width, c.height); } }

let silhouette: HTMLCanvasElement | null = null;
let copie: HTMLCanvasElement | null = null;

/** Offsets entiers (pixels) d'un anneau de n points de rayon r. */
function anneau(r: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(Math.round(Math.cos((k / n) * TAU) * r), Math.round(Math.sin((k / n) * TAU) * r));
  return out;
}

/**
 * Habille la planche `canvas` (cases de plusieurs images, ou lutin seul) : `d` pixels par tuile, `col` couleur de
 * lueur (Néon). Rend la planche habillée (une copie neuve), ou `canvas` lui-même en Classique.
 */
export function habillerLutin(canvas: HTMLCanvasElement, d: number, style: Style, col: string): HTMLCanvasElement {
  if (style === 'classique' || typeof document === 'undefined') return canvas;
  const w = canvas.width, h = canvas.height;
  let s = silhouette;
  if (!s) { s = document.createElement('canvas'); silhouette = s; }
  if (s.width !== w || s.height !== h) { s.width = w; s.height = h; }
  const sg = s.getContext('2d');
  if (!sg) return canvas;
  // copie du dessin d'origine : chaque passe teinte la même silhouette, jamais celle déjà habillée
  let o = copie;
  if (!o) { o = document.createElement('canvas'); copie = o; }
  if (o.width !== w || o.height !== h) { o.width = w; o.height = h; } else effacer(o);
  const og = o.getContext('2d');
  if (!og) return canvas;
  og.drawImage(canvas, 0, 0);
  const passes: { c: string; a: number; ring: number[] }[] = [];
  if (style === 'encre') {
    // liseré d'encre noire, fin : les petits détails (filaments, étoiles) ne doivent pas être noyés
    passes.push({ c: '#15100c', a: 1, ring: anneau(Math.max(1, Math.round(d * 0.03)), 8) });
  } else {
    // halo : un liseré vif tout contre la silhouette, puis deux anneaux plus larges et plus pâles
    const r1 = Math.max(1, Math.round(d * 0.045)), r2 = Math.max(2, Math.round(d * 0.1)), r3 = Math.max(3, Math.round(d * 0.17));
    // (liste du plus près au plus loin ; elle est tracée à l'envers, le plus loin d'abord)
    passes.push({ c: '#ffffff', a: 0.32, ring: anneau(r1, 8) }, { c: col, a: 0.3, ring: anneau(r2, 8) }, { c: col, a: 0.16, ring: anneau(r3, 8) });
  }
  // planche finie : une copie neuve (halos du plus loin au plus près, puis le dessin), jamais une planche modifiée
  // après avoir servi de source de copie (le navigateur la recopierait à chaque image)
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const g = out.getContext('2d');
  if (!g) return canvas;
  // une seule copie décalée de la planche entière par point de l'anneau (les cases ont une marge plus large
  // que le halo : rien ne déborde sur la voisine) ; des centaines de petites copies par case coûtaient 80 ms
  for (let k = passes.length - 1; k >= 0; k--) {
    const p = passes[k];
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, w, h);
    sg.drawImage(o, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = p.c; sg.fillRect(0, 0, w, h);
    g.globalAlpha = p.a;
    for (let i = 0; i < p.ring.length; i += 2) g.drawImage(s, p.ring[i], p.ring[i + 1]);
  }
  g.globalAlpha = 1;
  g.drawImage(o, 0, 0);
  return out;
}
