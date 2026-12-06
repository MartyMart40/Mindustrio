/**
 * Lutins du cerveau évolué : les parties statiques de la couronne (stade 3 et plus) sont tracées une fois dans
 * de petits canvas hors écran, puis posées à chaque image par un drawImage sans aucun rééchelonnage.
 * Seul ce qui bouge reste tracé en direct (filaments, yeux, relief).
 *
 * Pourquoi des lutins pré-tournés, posés au pixel près, plutôt qu'un grand lutin mis à l'échelle de la pulsation :
 * mesuré en rendu logiciel, un drawImage rééchelonné, tourné ou posé à une fraction de pixel coûte de 6 à 10 fois
 * plus cher qu'une recopie au pixel près (jusqu'à plus cher que le tracé vectoriel de traits fins). Les seize
 * pointes de la couronne ne changent jamais d'orientation ni de longueur (la pulsation ne déplace que leur pied),
 * donc chacune est préparée telle qu'elle apparaît, à l'échelle exacte de l'écran, et posée sur un pixel entier
 * (écart d'au plus un demi-pixel d'écran, invisible).
 *
 * Ce fichier contient la logique pure (clés, boîtes, suivi du zoom) et la classe qui garde les canvas. Un lutin
 * est refait quand sa clé change : échelle d'écran, taille du cerveau, forme de la couronne (gènes dominants),
 * forme cosmétique, style, teinte, mode de couleurs. Tant que le zoom bouge, ou pendant une transition
 * (stade fractionnaire, croissance), rien n'est mis en cache : tracé direct, comme avant, sans reconstruction par image.
 */

export const NB_POINTES = 16;
/** Images de zoom immobile avant de (re)construire les lutins : pendant un pincement, tracé direct. */
export const IMAGES_STABLES = 6;
/** Pas de quantification de la pulsation pour le lutin du relief (échelle du corps) : 0,005 vaut environ un pixel et demi au zoom courant. */
export const PAS_PULSE = 0.005;
/** Côté maximal du lutin du relief, en pixels d'écran : au-delà (gros zoom), tracé direct. */
export const COTE_RELIEF_MAX = 700;
/** Au-delà de cette échelle d'écran (pixels par tuile) les lutins seraient énormes : tracé direct. */
export const ECHELLE_MAX = 400;

/** Boîte d'une pointe, en tuiles, dans un repère centré sur le pied de la pointe (axes de l'écran). */
export interface Boite { x0: number; y0: number; x1: number; y1: number }

/** Angle de la pointe i autour du cerveau. */
export function anglePointe(i: number): number { return (i * Math.PI * 2) / NB_POINTES + 0.17; }

/**
 * Boîte englobante de la pointe i (épine ou cristal) d'un cerveau d'échelle k, tournée de son angle réel.
 * Les sommets suivent tracerCouronne (evolutionCerveau.ts) : pied large, épaules du cristal, pointe.
 */
export function boitePointe(i: number, k: number, cristaux: boolean): Boite {
  const a = anglePointe(i);
  const ca = Math.cos(a), sa = Math.sin(a);
  const len = (0.42 + (i % 3) * 0.17) * k;
  const hw = (cristaux ? 0.1 : 0.12) * k;
  // points dans le repère de la pointe (u vers la pointe, v en travers), puis tournés
  const pts: Array<[number, number]> = cristaux
    ? [[0, hw * 0.7], [len * 0.55, hw * 1.1], [len, 0], [len * 0.55, -hw * 1.1], [0, -hw * 0.7]]
    : [[0, hw], [len, 0], [0, -hw]];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [u, v] of pts) {
    const x = ca * u - sa * v, y = sa * u + ca * v;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  // marge : contour (0,06 de large, jointures rondes) et reflet
  const pad = 0.07;
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

/** Tout ce qui change l'image d'une pointe. */
export interface ParamsCle {
  /** échelle du cerveau (au repos : fixée par le stade) */
  k: number;
  /** échelle d'écran : pixels par tuile du repère courant */
  echelle: number;
  /** forme de la couronne, selon les gènes dominants */
  forme: string;
  /** forme cosmétique du cerveau */
  cosm: string;
  /** style visuel (classique, néon, encre) */
  style: string;
  /** teinte + style (apparenceCourante) */
  apparence: string;
  /** mode de couleurs (normales, daltonisme, contraste) */
  mode: string;
}

const r3 = (v: number): string => (Math.round(v * 1000) / 1000).toString();

/** Clé de cache des seize pointes. */
export function cleCouronne(p: ParamsCle): string {
  return r3(p.k) + '|' + Math.round(p.echelle * 100) + '|' + p.forme + '|' + p.cosm + '|' + p.style + '|' + p.apparence + '|' + p.mode;
}

/** Vrai si le stade affiché est à un palier entier : la couronne est alors fixe (pas de transition en cours). */
export function stadeStable(stade: number, croissance: boolean): boolean {
  return !croissance && Number.isFinite(stade) && Math.abs(stade - Math.round(stade)) < 1e-3;
}

/** Indice de la variante de pulsation (0 au repos) et pulsation que cette variante représente. */
export function variantePulse(pulse: number): number { return Math.round((pulse - 1) / PAS_PULSE); }
export function pulseDeVariante(v: number): number { return 1 + v * PAS_PULSE; }

/** Clé du lutin du relief (sillons et veinules cuits ensemble) : tout sauf la pulsation, qui choisit la variante. */
export function cleRelief(r: { k: number; echelle: number; relief: number; style: string; apparence: string; mode: string }): string {
  return r3(r.k) + '|' + Math.round(r.echelle * 100) + '|' + r3(r.relief) + '|' + r.style + '|' + r.apparence + '|' + r.mode;
}

/** Demi-côté du lutin du relief en pixels, pour un cerveau d'échelle k à l'échelle d'écran s, pulsation maximale comprise. */
export function demiCoteRelief(k: number, s: number): number { return Math.ceil(1.62 * k * 1.06 * s * 1.03) + 2; }

/** Compte les images consécutives où l'échelle d'écran n'a pas bougé. */
export class SuiviZoom {
  private vu = NaN;
  images = 0;
  /** à appeler une fois par image ; vrai quand le zoom est immobile depuis assez d'images */
  maj(echelle: number): boolean {
    if (Math.abs(echelle - this.vu) < 1e-3) { if (this.images < 1e6) this.images++; } else { this.vu = echelle; this.images = 1; }
    return this.images >= IMAGES_STABLES;
  }
}

/** Lutin d'un œil ouvert : fond du globe et contour, boîte en tuiles relative au centre de l'œil (à pulsation 1). */
export interface LutinOeil { fond: HTMLCanvasElement; contour: HTMLCanvasElement; x0: number; y0: number; w: number; h: number }

/** Clé du lutin de l'œil : rayon du noyau sans pulsation, échelle d'écran, style (couleurs et paupière), mode. */
export function cleOeil(p: { k: number; cru: number; echelle: number; style: string; mode: string }): string {
  return r3(p.k) + '|' + r3(p.cru) + '|' + Math.round(p.echelle * 100) + '|' + p.style + '|' + p.mode;
}

interface Pointe { canvas: HTMLCanvasElement; dx: number; dy: number }

/** Garde les seize canvas de la couronne et les refait quand leur clé change. */
export class CacheCerveau {
  private pointes: Pointe[] = [];
  private cle = '';
  private zoom = new SuiviZoom();
  /** nombre de reconstructions (mesure et tests) */
  rebuilds = 0;

  private relief = new Map<number, HTMLCanvasElement>();
  private cleRel = '';
  private zoomRel = new SuiviZoom();
  private oeilLutin: LutinOeil | null = null;
  private cleOe = '';
  private zoomOe = new SuiviZoom();

  reset(): void { this.cle = ''; this.cleRel = ''; this.relief.clear(); this.cleOe = ''; }

  /**
   * Pose la couronne si les lutins sont prêts (ou peuvent l'être : zoom immobile) ; rend faux sinon, l'appelant
   * trace alors en direct. `T` est le repère courant (tuiles vers pixels), de simple échelle. `tracer(og, i)`
   * dessine la pointe i, déjà tournée, pied sur l'origine, dans un contexte mis à l'échelle ; appelé seulement
   * si la clé a changé.
   */
  couronne(g: CanvasRenderingContext2D, T: DOMMatrix, p: Omit<ParamsCle, 'echelle'>, x: number, y: number, pulse: number,
    cristaux: boolean, tracer: (og: CanvasRenderingContext2D, i: number) => void): boolean {
    const s = T.a;
    if (!(s > 0) || s > ECHELLE_MAX || T.b !== 0 || T.c !== 0 || Math.abs(T.d - s) > 1e-6) return false;
    const stable = this.zoom.maj(s);
    const cle = cleCouronne({ ...p, echelle: s });
    if (cle !== this.cle) {
      if (!stable) return false;
      for (let i = 0; i < NB_POINTES; i++) {
        const b = boitePointe(i, p.k, cristaux);
        const w = Math.max(2, Math.ceil((b.x1 - b.x0) * s) + 1), h = Math.max(2, Math.ceil((b.y1 - b.y0) * s) + 1);
        const pt = this.pointes[i] ?? { canvas: document.createElement('canvas'), dx: 0, dy: 0 };
        this.pointes[i] = pt;
        pt.canvas.width = w; pt.canvas.height = h; // efface aussi
        const og = pt.canvas.getContext('2d')!;
        og.setTransform(s, 0, 0, s, -b.x0 * s, -b.y0 * s);
        tracer(og, i);
        pt.dx = b.x0 * s; pt.dy = b.y0 * s;
      }
      this.cle = cle;
      this.rebuilds++;
    }
    const r0 = 1.55 * p.k * pulse;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < NB_POINTES; i++) {
      const a = anglePointe(i);
      const bx = x + Math.cos(a) * r0, by = y + Math.sin(a) * r0;
      const pt = this.pointes[i];
      g.drawImage(pt.canvas, Math.round(s * bx + T.e + pt.dx), Math.round(s * by + T.f + pt.dy));
    }
    g.setTransform(T);
    return true;
  }

  /**
   * Pose le relief (sillons et veinules) du cerveau : un lutin par variante de pulsation (quantifiée), posé au
   * pixel près. Les variantes se construisent à la demande, au fil du battement. Rend faux (tracé direct) si le zoom
   * bouge ou si le lutin serait trop grand. `tracer(og, pulse)` dessine le relief centré sur l'origine, déjà à l'échelle.
   */
  reliefPose(g: CanvasRenderingContext2D, T: DOMMatrix, r: { k: number; relief: number; style: string; apparence: string; mode: string },
    x: number, y: number, pulse: number, tracer: (og: CanvasRenderingContext2D, pulse: number) => void): boolean {
    const s = T.a;
    if (!(s > 0) || s > ECHELLE_MAX || T.b !== 0 || T.c !== 0 || Math.abs(T.d - s) > 1e-6) return false;
    const h = demiCoteRelief(r.k, s);
    if (2 * h + 1 > COTE_RELIEF_MAX) return false;
    const stable = this.zoomRel.maj(s);
    const cle = cleRelief({ ...r, echelle: s });
    if (cle !== this.cleRel) {
      if (!stable) return false;
      for (const c of this.relief.values()) { c.width = 0; c.height = 0; }
      this.relief.clear();
      this.cleRel = cle;
    }
    const v = variantePulse(pulse);
    let c = this.relief.get(v);
    if (!c) {
      c = document.createElement('canvas');
      c.width = 2 * h + 1; c.height = 2 * h + 1;
      const og = c.getContext('2d')!;
      og.setTransform(s, 0, 0, s, h, h);
      tracer(og, pulseDeVariante(v));
      this.relief.set(v, c);
      this.rebuilds++;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(c, Math.round(s * x + T.e) - h, Math.round(s * y + T.f) - h);
    g.setTransform(T);
    return true;
  }

  /**
   * Lutins d'un œil grand ouvert (le même pour les trois yeux), ou null si le zoom bouge (tracé direct).
   * `tracer(og, couche)` dessine la couche 0 (fond) ou 1 (contour, paupière), œil centré sur l'origine, échelle déjà posée.
   */
  oeil(T: DOMMatrix, p: { k: number; cru: number; style: string; mode: string }, tracer: (og: CanvasRenderingContext2D, couche: number) => void): LutinOeil | null {
    const s = T.a;
    if (!(s > 0) || s > ECHELLE_MAX || T.b !== 0 || T.c !== 0 || Math.abs(T.d - s) > 1e-6) return null;
    const stable = this.zoomOe.maj(s);
    const cle = cleOeil({ ...p, echelle: s });
    if (cle !== this.cleOe || !this.oeilLutin) {
      if (!stable) return null;
      const rx = 0.23 * p.cru, ry = rx * 0.62, pad = 0.05 * p.k + 0.04;
      const x0 = -(rx + pad), y0 = -(ry + pad);
      const w = Math.max(2, Math.ceil(2 * (rx + pad) * s) + 1), h = Math.max(2, Math.ceil(2 * (ry + pad) * s) + 1);
      const l = this.oeilLutin ?? { fond: document.createElement('canvas'), contour: document.createElement('canvas'), x0: 0, y0: 0, w: 0, h: 0 };
      const cvs = [l.fond, l.contour];
      for (let c = 0; c < 2; c++) {
        cvs[c].width = w; cvs[c].height = h;
        const og = cvs[c].getContext('2d')!;
        og.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
        tracer(og, c);
      }
      l.x0 = x0; l.y0 = y0; l.w = w / s; l.h = h / s;
      this.oeilLutin = l; this.cleOe = cle;
      this.rebuilds++;
    }
    return this.oeilLutin;
  }
}
