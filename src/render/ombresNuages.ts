/**
 * Ombres des nuages : de grandes taches sombres et douces qui glissent lentement sur la carte, poussées
 * par le vent, de jour seulement (elles s'effacent à la tombée de la nuit). Purement visuel : rien ici ne
 * lit ni n'écrit l'état de la simulation, et aucun hasard n'est tiré : chaque nuage vient d'un hash de
 * sa cellule, donc la carte est infinie, sans couture, et identique d'une image à l'autre.
 *
 * Principe : la carte est découpée en cellules de CELLULE tuiles dans un repère qui dérive avec le vent
 * (x - vx * t). Chaque cellule porte, selon son hash, zéro ou un nuage (position, rayon, forme, opacité).
 * Le calcul est pur (voir `nuagesDansLaVue`) ; le dessin copie un lutin flou pré-rendu, une fois par nuage.
 *
 * Coût : au plus MAX_HAUTE nuages (une copie d'image chacun, soit bien moins de 0,1 ms), rien en Basse.
 * Effets réduits : nuages figés (pas de dérive), à peine plus pâles. Contraste élevé : aucune ombre.
 */
import type { Style } from './style';

/** côté d'une cellule, en tuiles */
export const CELLULE = 46;
/** vitesse de dérive (tuiles par seconde) : vers la droite et un peu vers le bas */
export const VENT_X = 0.55;
export const VENT_Y = 0.17;
/** plafond de nuages dessinés par image selon la qualité */
export const MAX_HAUTE = 24;
export const MAX_MOYENNE = 9;

export type QualiteOmbres = 'basse' | 'moyenne' | 'haute';

export function maxNuages(q: QualiteOmbres): number { return q === 'haute' ? MAX_HAUTE : q === 'moyenne' ? MAX_MOYENNE : 0; }

/** hash entier déterministe de deux entiers et d'un sel, résultat dans [0, 1) */
export function hash01(i: number, j: number, sel: number): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(sel | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** Part de la lumière du jour qui reste (0 la nuit, 1 en plein jour) : les ombres suivent le soleil. */
export function lumiereJour(nuit: number): number {
  if (!Number.isFinite(nuit)) return 1;
  const k = 1 - Math.min(1, Math.max(0, nuit * 1.25));
  return k * k * (3 - 2 * k);
}

export interface ParamsOmbres {
  /** couleur de l'ombre (r, g, b) */
  rgb: [number, number, number];
  /** opacité maximale d'un nuage en plein jour */
  alpha: number;
}

/** Réglage par style : Classique bleu nuit doux, Néon violet profond et léger, Encre brun sépia. */
export function paramsOmbres(style: Style): ParamsOmbres {
  if (style === 'neon') return { rgb: [20, 6, 54], alpha: 0.42 };
  if (style === 'encre') return { rgb: [70, 48, 28], alpha: 0.42 };
  return { rgb: [8, 20, 34], alpha: 0.6 };
}

/** Ombres actives ? Jamais en Basse, jamais avec le contraste élevé, plus quand la nuit est tombée. */
export function ombresActives(q: QualiteOmbres, contraste: boolean, nuit: number): boolean {
  return q !== 'basse' && !contraste && lumiereJour(nuit) > 0.02;
}

export interface Nuage {
  /** centre en tuiles (monde) et demi-largeur, demi-hauteur */
  x: number; y: number; rx: number; ry: number;
  /** forme du lutin, 0 à NB_FORMES - 1 */
  forme: number;
  /** opacité relative, 0 à 1 */
  a: number;
}

export const NB_FORMES = 3;
const PRESENCE = 0.5;

/**
 * Nuages dont l'ombre touche la vue [x0, x1] x [y0, y1] à l'instant `t` (secondes ; 0 pour des nuages figés).
 * Rempli dans `out` (réutilisé : aucune allocation par image), au plus `max` nuages. Retourne leur nombre.
 */
export function nuagesDansLaVue(x0: number, y0: number, x1: number, y1: number, t: number, max: number, out: Nuage[]): number {
  if (max <= 0) return 0;
  const dx = VENT_X * t, dy = VENT_Y * t;
  const marge = CELLULE * 0.62;
  const i0 = Math.floor((x0 - dx - marge) / CELLULE), i1 = Math.floor((x1 - dx + marge) / CELLULE);
  const j0 = Math.floor((y0 - dy - marge) / CELLULE), j1 = Math.floor((y1 - dy + marge) / CELLULE);
  let n = 0;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      if (hash01(i, j, 1) > PRESENCE) continue;
      if (n >= max) return n;
      let c = out[n];
      if (!c) { c = { x: 0, y: 0, rx: 0, ry: 0, forme: 0, a: 0 }; out[n] = c; }
      const r = CELLULE * (0.3 + 0.28 * hash01(i, j, 2));
      c.x = (i + 0.2 + 0.6 * hash01(i, j, 3)) * CELLULE + dx;
      c.y = (j + 0.2 + 0.6 * hash01(i, j, 4)) * CELLULE + dy;
      c.rx = r * (1.1 + 0.4 * hash01(i, j, 5));
      c.ry = r * (0.75 + 0.3 * hash01(i, j, 6));
      c.forme = Math.min(NB_FORMES - 1, Math.floor(hash01(i, j, 7) * NB_FORMES));
      c.a = 0.55 + 0.45 * hash01(i, j, 8);
      n++;
    }
  }
  return n;
}

// ------------------------------------------------------------------ dessin

const LUTIN = 128;
let lutins: (HTMLCanvasElement | null)[] = [];
let cleLutins = '';

/** Lutin flou d'un nuage : quelques lobes qui se recouvrent, du centre plein vers un bord qui s'efface. Hash fixe par forme. */
function lutin(forme: number, rgb: [number, number, number]): HTMLCanvasElement | null {
  const cle = rgb.join(',');
  if (cle !== cleLutins) { lutins = []; cleLutins = cle; }
  let c = lutins[forme];
  if (c !== undefined) return c;
  if (typeof document === 'undefined') { lutins[forme] = null; return null; }
  c = document.createElement('canvas');
  c.width = LUTIN; c.height = LUTIN;
  const g = c.getContext('2d');
  if (!g) { lutins[forme] = null; return null; }
  const lobes = 4 + forme;
  for (let k = 0; k < lobes; k++) {
    const a = hash01(k, forme, 11) * Math.PI * 2, d = 0.1 + 0.26 * hash01(k, forme, 12);
    const x = LUTIN / 2 + Math.cos(a) * d * LUTIN, y = LUTIN / 2 + Math.sin(a) * d * LUTIN * 0.8;
    const r = LUTIN * (0.2 + 0.14 * hash01(k, forme, 13));
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.95)`);
    gr.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.55)`);
    gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, LUTIN, LUTIN);
  }
  lutins[forme] = c;
  return c;
}

export function purgerLutinsOmbres(): void { lutins = []; cleLutins = ''; }

export interface OptsOmbres {
  qualite: QualiteOmbres;
  style: Style;
  contraste: boolean;
  /** Effets réduits : nuages figés */
  calme: boolean;
  nuit: number;
}

const tampon: Nuage[] = [];

/** Tampon basse résolution : les nuages sont des taches floues, on les compose en petit puis on étire une seule fois. */
let tamponBas: HTMLCanvasElement | null = null;
/** diamètre minimal, en pixels du tampon, d'un nuage composé en basse résolution */
const PX_MIN_NUAGE = 48;
const FACTEUR_MAX = 4;

/** Pose les ombres dans le repère monde courant (une tuile = une unité). Retourne le nombre de nuages dessinés. */
export function dessinerOmbresNuages(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, time: number, o: OptsOmbres): number {
  if (!ombresActives(o.qualite, o.contraste, o.nuit)) return 0;
  const p = paramsOmbres(o.style);
  const n = nuagesDansLaVue(x0, y0, x1, y1, o.calme ? 0 : time, maxNuages(o.qualite), tampon);
  if (n === 0) return 0;
  const k = p.alpha * lumiereJour(o.nuit) * (o.calme ? 0.8 : 1);
  const prec = g.globalAlpha;
  // Un nuage mesure des dizaines de tuiles : de près, il couvre l'écran entier et sa copie coûte cher en remplissage.
  // On compose donc les nuages dans un tampon réduit d'un facteur f, puis on l'étire d'un coup sur l'écran.
  const m = g.getTransform();
  let plusPetit = Infinity;
  for (let i = 0; i < n; i++) { const d = 2 * Math.min(tampon[i].rx, tampon[i].ry); if (d < plusPetit) plusPetit = d; }
  const f = Math.max(1, Math.min(FACTEUR_MAX, Math.floor(plusPetit * m.a / PX_MIN_NUAGE)));
  const cv = g.canvas;
  if (f > 1 && typeof document !== 'undefined' && cv.width > 0 && cv.height > 0) {
    const bw = Math.ceil(cv.width / f), bh = Math.ceil(cv.height / f);
    let t = tamponBas;
    if (!t) { t = document.createElement('canvas'); tamponBas = t; }
    if (t.width !== bw || t.height !== bh) { t.width = bw; t.height = bh; }
    const tg = t.getContext('2d');
    if (tg) {
      tg.setTransform(1, 0, 0, 1, 0, 0);
      tg.globalAlpha = 1;
      tg.clearRect(0, 0, bw, bh);
      tg.setTransform(m.a / f, 0, 0, m.d / f, m.e / f, m.f / f);
      let ok = true;
      for (let i = 0; i < n; i++) {
        const c = tampon[i], s = lutin(c.forme, p.rgb);
        if (!s) { ok = false; break; }
        tg.globalAlpha = Math.min(1, k * c.a);
        tg.drawImage(s, c.x - c.rx, c.y - c.ry, c.rx * 2, c.ry * 2);
      }
      if (ok) {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
        // sans lissage : l'étirement lissé est très lent sans GPU, et les nuages sont déjà des dégradés très doux
        const lisse = g.imageSmoothingEnabled;
        g.imageSmoothingEnabled = false;
        g.drawImage(t, 0, 0, bw, bh, 0, 0, bw * f, bh * f);
        g.imageSmoothingEnabled = lisse;
        g.restore();
        g.globalAlpha = prec;
        return n;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const c = tampon[i], s = lutin(c.forme, p.rgb);
    if (!s) break;
    g.globalAlpha = Math.min(1, k * c.a);
    g.drawImage(s, c.x - c.rx, c.y - c.ry, c.rx * 2, c.ry * 2);
  }
  g.globalAlpha = prec;
  return n;
}
