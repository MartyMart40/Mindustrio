/**
 * Petits lutins posés au pixel près : paquets de matière, voyants d'état des organes, socles figés de quelques organes.
 *
 * Mesuré en rendu logiciel, le contour d'un cercle (stroke d'un arc) coûte des dizaines de fois plus cher que la
 * recopie d'un petit canvas calé sur le pixel : deux cents paquets ronds avec leur contour, c'est plusieurs
 * millisecondes par image contre une fraction de milliseconde en lutins. Chaque lutin est tracé une fois, à
 * l'échelle exacte de l'écran, dans un petit canvas ; à l'écran, le centre est arrondi au pixel (écart d'au plus un
 * demi-pixel d'écran).
 *
 * Un lutin est refait quand sa clé change (forme, couleurs, échelle au quart de pixel). Pendant un zoom qui bouge,
 * l'échelle change à chaque image : le budget de constructions par image est borné, et l'appelant dessine en direct
 * ce qui n'est pas prêt. Les lutins non servis depuis un moment sont oubliés.
 */

type Ctx = CanvasRenderingContext2D;

/** lutins construits au plus par image d'écran */
const BUILD_MAX = 10;
/** nombre de lutins gardés au plus ; au-delà, les plus anciens sont oubliés */
const MAX = 240;
/** images sans service avant l'oubli */
const PURGE_AFTER = 240;

interface Lutin { canvas: HTMLCanvasElement; size: number; used: number }

export class PetitsLutins {
  private m = new Map<string, Lutin>();
  private frame = 0;
  private built = 0;
  /** sortie de get() : lutin et son côté en pixels */
  canvas: HTMLCanvasElement | null = null;
  size = 0;

  beginFrame(): void {
    this.frame++;
    this.built = 0;
    if (this.m.size > MAX || this.frame % 120 === 0) {
      for (const [k, l] of this.m) if (this.frame - l.used > PURGE_AFTER) this.m.delete(k);
      while (this.m.size > MAX) {
        let oldK = '', old = Infinity;
        for (const [k, l] of this.m) if (l.used < old) { old = l.used; oldK = k; }
        this.m.delete(oldK);
      }
    }
  }

  reset(): void { this.m.clear(); }

  get count(): number { return this.m.size; }

  /**
   * Prépare le lutin `cle` pour `ta` pixels réels par tuile ; `demi` est son demi-côté en tuiles (marge de contour comprise).
   * `dessiner` le trace dans un repère en tuiles centré sur (0, 0) (l'échelle est déjà posée). Vrai si canvas et size
   * sont prêts ; faux si le budget de constructions de l'image est épuisé (dessin direct).
   */
  get(cle: string, ta: number, demi: number, dessiner: (g: Ctx) => void): boolean {
    const dq = Math.round(ta * 4) / 4;
    const k = cle + '@' + dq;
    let l = this.m.get(k);
    if (!l) {
      if (this.built >= BUILD_MAX) return false;
      this.built++;
      const size = 2 * Math.ceil(demi * dq) + 2;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const g = canvas.getContext('2d')!;
      g.setTransform(dq, 0, 0, dq, size / 2, size / 2);
      dessiner(g);
      l = { canvas, size, used: 0 };
      this.m.set(k, l);
    }
    l.used = this.frame;
    this.canvas = l.canvas; this.size = l.size;
    return true;
  }
}
