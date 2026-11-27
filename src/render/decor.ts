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
