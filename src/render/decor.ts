/**
 * Décor composé par morceau : terrain, tapis vivant et arbres d'un morceau de CHUNK x CHUNK tuiles
 * réunis sur un seul canvas hors écran, à la résolution de l'écran (pixels réels par tuile, arrondis
 * à un palier). Une seule copie par morceau et par image au lieu de deux copies et de milliers
 * d'arcs : c'est le plus gros poste du rendu sur téléphone (pixels à mélanger, tracés à remplir).
 *
 * Quand un morceau est-il redessiné ?
 *  - sa signature change : palier de résolution, mode éloigné ou simplifié (forme des arbres),
 *    tapis redessiné (ChunkCache.tapisDrawn), arbres présents dans le morceau et sa bordure
 *    (somme de contrôle des arbres vivants, nodeAmount > 0, recalculée pour chaque morceau vu à
 *    chaque image : quelques centaines de lectures) ;
 *  - au plus BUILD_MAX morceaux par image : les autres, s'ils ne sont pas à jour, sont dessinés
 *    couche par couche comme avant (jamais d'image fausse, seulement plus lente).
 * Purge : un morceau non vu depuis PURGE_AFTER images est oublié, et jamais plus de MAX_TEX canvas.
 * reset() vide tout (nouvelle partie, chargement, nouvelle planète).
 */
import { CHUNK, NodeKind } from '../sim/types';
import type { GameState } from '../sim/types';
import { ChunkCache, hash2 } from './terrain';

const TAU = Math.PI * 2;
/** paliers de résolution (pixels par tuile) ; au-delà du dernier, le décor est dessiné couche par couche */
const STEPS = [8, 12, 16, 20, 24, 28, 32];
const MAX_TEX = 40;
const PURGE_AFTER = 60;
const BUILD_MAX = 2;

interface Entry { canvas: HTMLCanvasElement; p: number; sig: number; used: number }

/** Palier de résolution pour d pixels réels par tuile, ou 0 si le décor doit rester dessiné en direct. */
export function decorStep(d: number): number {
  for (const p of STEPS) if (p >= d - 0.25) return p;
  return 0;
}


const circ = (p: Path2D, x: number, y: number, r: number): void => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
const ell = (p: Path2D, x: number, y: number, rx: number, ry: number): void => { p.moveTo(x + rx, y); p.ellipse(x, y, rx, ry, 0, 0, TAU); };
const tri = (p: Path2D, x: number, y: number, hw: number, top: number, bot: number): void => { p.moveTo(x, y + top); p.lineTo(x + hw, y + bot); p.lineTo(x - hw, y + bot); p.closePath(); };

/** Arbre d'un biome à silhouette propre (même quatre tracés que l'arbre rond : ombre, foncé, moyen, clair). */
function shapedTree(shape: string, x: number, y: number, r: number, hh: number, lod: boolean, tShadow: Path2D, tDark: Path2D, tMid: Path2D, tLight: Path2D): void {
  switch (shape) {
    case 'conifer':
      if (!lod) ell(tShadow, x + 0.1, y + r * 0.8, r * 1.2, r * 0.45);
      tri(tDark, x, y, r * 1.15, -r * 1.7, r * 0.9);
      tri(tMid, x - 0.03, y, r * 0.8, -r * 1.35, r * 0.55);
      if (!lod) tri(tLight, x - 0.04, y, r * 0.42, -r * 1.2, r * 0.05);
      break;
    case 'acacia':
      if (!lod) ell(tShadow, x + 0.08, y + r * 0.35, r * 1.6, r * 0.6);
      ell(tDark, x, y - 0.04, r * 1.6, r * 0.82);
      ell(tMid, x - 0.05, y - 0.1, r * 1.15, r * 0.52);
      if (!lod) ell(tLight, x - 0.18 + hh * 0.1, y - 0.16, r * 0.5, r * 0.2);
      break;
    case 'canopy': {
      const k = r * 1.1;
      if (!lod) circ(tShadow, x + 0.08, y + 0.1, k * 1.5);
      circ(tDark, x - k * 0.55, y + k * 0.15, k * 0.9); circ(tDark, x + k * 0.55, y + k * 0.15, k * 0.9); circ(tDark, x, y - k * 0.5, k * 0.9);
      circ(tMid, x - k * 0.55, y + k * 0.05, k * 0.62); circ(tMid, x + k * 0.55, y + k * 0.05, k * 0.62); circ(tMid, x, y - k * 0.6, k * 0.62);
      if (!lod) { circ(tLight, x - k * 0.2, y - k * 0.75, k * 0.3); circ(tLight, x - k * 0.7, y - k * 0.1, k * 0.24); }
      break;
    }
    case 'fungus': // caverne de cristal : champignon géant, pied épais et large chapeau
      if (!lod) ell(tShadow, x + 0.08, y + r * 0.6, r * 1.3, r * 0.5);
      ell(tDark, x, y + r * 0.35, r * 0.36, r * 0.72);
      ell(tDark, x, y - r * 0.1, r * 1.45, r * 0.88);
      ell(tMid, x - 0.04, y - r * 0.2, r * 1.15, r * 0.62);
      if (!lod) { circ(tLight, x - r * 0.45, y - r * 0.38, r * 0.2); circ(tLight, x + r * 0.35, y - r * 0.22, r * 0.14); }
      break;
    case 'swamp': // marais toxique : surtout des arbres morts, quelques palétuviers fatigués
      shapedTree(hh < 0.62 ? 'dead' : 'mangrove', x, y, r, hh, lod, tShadow, tDark, tMid, tLight);
      break;
    case 'mangrove':
      if (!lod) ell(tShadow, x + 0.06, y + r * 0.5, r * 1.5, r * 1.05);
      circ(tDark, x - r * 0.95, y + r * 0.75, r * 0.32); circ(tDark, x + r * 0.95, y + r * 0.75, r * 0.32); circ(tDark, x, y + r * 0.9, r * 0.3);
      ell(tDark, x, y - 0.03, r * 1.4, r * 0.98);
      ell(tMid, x - 0.05, y - 0.1, r * 1.02, r * 0.68);
      if (!lod) circ(tLight, x - 0.14, y - 0.16, r * 0.34);
      break;
    default: { // 'dead' : un tronc maigre et des branches nues
      const a0 = hh * 6.28, n = 6;
      for (let i = 0; i < n; i++) {
        const a = a0 + i * (TAU / n), a2 = a + TAU / (2 * n);
        const ro = r * (1.35 - (i % 2) * 0.35);
        if (i === 0) tDark.moveTo(x + Math.cos(a) * ro, y + Math.sin(a) * ro); else tDark.lineTo(x + Math.cos(a) * ro, y + Math.sin(a) * ro);
        tDark.lineTo(x + Math.cos(a2) * r * 0.3, y + Math.sin(a2) * r * 0.3);
      }
      tDark.closePath();
      if (!lod) { tShadow.moveTo(x + 0.08 + r * 0.6, y + 0.1); tShadow.arc(x + 0.08, y + 0.1, r * 0.6, 0, TAU); }
      for (let i = 0; i < n; i += 2) {
        const a = a0 + i * (TAU / n), a2 = a + TAU / (2 * n);
        if (i === 0) tMid.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); else tMid.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
        tMid.lineTo(x + Math.cos(a2) * r * 0.25, y + Math.sin(a2) * r * 0.25);
      }
      tMid.closePath();
      if (!lod) circ(tLight, x - 0.03, y - 0.03, r * 0.2);
    }
  }
}

/**
 * Ajoute aux quatre tracés (ombre, foncé, moyen, clair) les arbres vivants du morceau (cx, cy)
 * qui tombent dans la boîte [bx0, bx1] x [by0, by1] (bornes incluses, en tuiles).
 * Même dessin que le rendu direct : carrés en vue éloignée, sans ombre ni reflet en vue simplifiée.
 */
export function addTrees(chunks: ChunkCache, state: GameState, cx: number, cy: number, bx0: number, by0: number, bx1: number, by1: number,
  far: boolean, lod: boolean, tShadow: Path2D, tDark: Path2D, tMid: Path2D, tLight: Path2D): boolean {
  const c = chunks.chunk(state, cx, cy);
  const list = chunks.nodeList(cx, cy, c);
  const ox = cx * CHUNK, oy = cy * CHUNK;
  let any = false;
  for (let n = 0; n < list.length; n++) {
    const i = list[n];
    if (c.nodeKind[i] !== NodeKind.Arbre || c.nodeAmount[i] <= 0) continue;
    const lx = i % CHUNK, ly = (i - lx) / CHUNK;
    const wx = ox + lx, wy = oy + ly;
    if (wx < bx0 || wx > bx1 || wy < by0 || wy > by1) continue;
    const hh = hash2(wx, wy, 77);
    const x = wx + 0.5, y = wy + 0.5, r = 0.3 + hh * 0.1;
    any = true;
    if (far) { tDark.rect(x - r, y - r, r * 2, r * 2); tMid.rect(x - r, y - r, r * 1.3, r * 1.3); continue; }
    if (chunks.treeShape !== 'round') { shapedTree(chunks.treeShape, x, y, r, hh, lod, tShadow, tDark, tMid, tLight); continue; }
    if (!lod) { tShadow.moveTo(x + 0.06 + r * 1.15, y + 0.1); tShadow.arc(x + 0.06, y + 0.1, r * 1.15, 0, TAU); }
    tDark.moveTo(x + r * 1.12, y); tDark.arc(x, y, r * 1.12, 0, TAU);
    tMid.moveTo(x - 0.08 + r * 0.82, y - 0.07); tMid.arc(x - 0.08, y - 0.07, r * 0.82, 0, TAU);
    if (!lod) { const hx = x - 0.13 + hh * 0.08; tLight.moveTo(hx + r * 0.42, y - 0.14); tLight.arc(hx, y - 0.14, r * 0.42, 0, TAU); }
  }
  return any;
}

/** Remplit les quatre tracés d'arbres dans l'ordre du dessin. */
export function fillTrees(g: CanvasRenderingContext2D, chunks: ChunkCache, lod: boolean, tShadow: Path2D, tDark: Path2D, tMid: Path2D, tLight: Path2D): void {
  if (!lod) { g.fillStyle = 'rgba(10,14,8,0.45)'; g.fill(tShadow); }
  g.fillStyle = chunks.treeDark; g.fill(tDark);
  g.fillStyle = chunks.treeMid; g.fill(tMid);
  if (!lod) { g.fillStyle = chunks.treeLight; g.fill(tLight); }
}

export class DecorCache {
  private tex = new Map<number, Entry>();
  /** somme de contrôle des arbres vivants par morceau, valable pour l'image `sumFrame` */
  private sums = new Map<number, number>();
  private sumFrame = -1;
  private frame = 0;
  private built = 0;
  /** nombre de morceaux redessinés depuis le début (mesures) */
  builds = 0;

  reset(): void { this.tex.clear(); this.sums.clear(); this.sumFrame = -1; }

  beginFrame(): void {
    this.frame++;
    this.built = 0;
    if (this.tex.size > MAX_TEX / 2 || this.frame % 30 === 0) this.purge();
  }

  private purge(): void {
    for (const [k, e] of this.tex) if (this.frame - e.used > PURGE_AFTER) this.tex.delete(k);
    while (this.tex.size > MAX_TEX) {
      let oldK = 0, old = Infinity;
      for (const [k, e] of this.tex) if (e.used < old) { old = e.used; oldK = k; }
      this.tex.delete(oldK);
    }
  }

  /** Somme de contrôle des arbres vivants d'un morceau (cachée pour l'image en cours). */
  private treeSum(chunks: ChunkCache, state: GameState, cx: number, cy: number): number {
    if (this.sumFrame !== this.frame) { this.sums.clear(); this.sumFrame = this.frame; }
    const k = (cx + 4096) * 8192 + (cy + 4096);
    let s = this.sums.get(k);
    if (s !== undefined) return s;
    const c = chunks.chunk(state, cx, cy);
    const list = chunks.nodeList(cx, cy, c);
    s = 0;
    for (let n = 0; n < list.length; n++) {
      const i = list[n];
      if (c.nodeKind[i] === NodeKind.Arbre && c.nodeAmount[i] > 0) s = (s + Math.imul(i + 1, 2654435761)) >>> 0;
    }
    this.sums.set(k, s);
    return s;
  }

  /** Signature de ce que montre le sol du morceau (tapis visé, arbres vivants du morceau et de ses huit voisins) : change quand il doit être refait. */
  chunkRev(chunks: ChunkCache, state: GameState, cx: number, cy: number): number {
    let h = chunks.tapisSig(cx, cy) + 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      h = (Math.imul(h ^ this.treeSum(chunks, state, cx + dx, cy + dy), 3266489917) + dx * 7 + dy * 13) >>> 0;
    }
    return h || 1;
  }

  /**
   * Canvas du décor du morceau (cx, cy) au palier p, à jour, ou null s'il n'est pas prêt
   * (terrain pas encore construit, ou budget de l'image épuisé) : dessiner alors en direct.
   */
  get(chunks: ChunkCache, state: GameState, cx: number, cy: number, p: number, far: boolean, lod: boolean): HTMLCanvasElement | null {
    const terrain = chunks.terrainTex(state, cx, cy, far);
    if (!terrain) return null;
    const tapis = chunks.tapisTex(state, cx, cy);
    let sig = (p * 4 + (far ? 1 : 0) + (lod ? 2 : 0)) >>> 0;
    sig = (Math.imul(sig ^ chunks.tapisDrawn(cx, cy), 2246822519) + 1) >>> 0;
    // arbres du morceau et de ses huit voisins (ceux du bord débordent d'une fraction de tuile)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      sig = (Math.imul(sig ^ this.treeSum(chunks, state, cx + dx, cy + dy), 3266489917) + dx * 7 + dy * 13) >>> 0;
    }
    const k = (cx + 4096) * 8192 + (cy + 4096);
    let e = this.tex.get(k);
    if (e && e.sig === sig) { e.used = this.frame; return e.canvas; }
    if (this.built >= BUILD_MAX) return null;
    this.built++;
    this.builds++;
    const size = CHUNK * p;
    const canvas = e && e.p === p ? e.canvas : document.createElement('canvas');
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const g = canvas.getContext('2d', { alpha: false })!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = true;
    g.drawImage(terrain, 0, 0, size, size);
    if (tapis) { g.globalAlpha = 0.9; g.drawImage(tapis, 0, 0, size, size); g.globalAlpha = 1; }
    const ox = cx * CHUNK, oy = cy * CHUNK;
    g.setTransform(p, 0, 0, p, -ox * p, -oy * p);
    const tShadow = new Path2D(), tDark = new Path2D(), tMid = new Path2D(), tLight = new Path2D();
    let any = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (addTrees(chunks, state, cx + dx, cy + dy, ox - 1, oy - 1, ox + CHUNK, oy + CHUNK, far, lod, tShadow, tDark, tMid, tLight)) any = true;
    }
    if (any) fillTrees(g, chunks, lod, tShadow, tDark, tMid, tLight);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (e) { e.canvas = canvas; e.p = p; e.sig = sig; e.used = this.frame; }
    else this.tex.set(k, { canvas, p, sig, used: this.frame });
    return canvas;
  }
}
