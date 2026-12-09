/**
 * Humains ennemis à l'écran : choix de la silhouette, taille, repère de danger et balancement de marche
 * (fonctions pures, sans canvas), puis cache des lutins par type, couleur et taille écran.
 *
 * Un lutin est pré-rendu une fois, tourné vers l'est, sans ombre : le renderer le pose avec une rotation
 * (cap de l'unité plus balancement) au lieu de redessiner des dizaines de tracés par unité et par image.
 * La couleur du lutin vient de la palette du mode Couleurs (Normales, Daltonisme, Contraste élevé),
 * donc chaque mode a ses propres lutins.
 */
import type { HumanId } from '../sim/types';
import { estBoss } from '../content/content';
import type { ModeCouleurs } from './couleurs';
import { drawHuman } from './shapes';
import { ZEP_DEMI } from './zeppelinDessin';
import { ROULEAU_DEMI } from './rouleauDessin';
import { MOISSON_DEMI } from './moissonneuseDessin';
import { PHARE_DEMI } from './phareDessin';
import { POMPE_DEMI } from './pompeDessin';
import { REGIE_DEMI } from './regieDessin';
import { PORTIQUE_DEMI } from './portiqueDessin';
import { EXCAV_DEMI } from './excavatriceDessin';
import { GYRO_DEMI } from './gyrodyneDessin';
import { FASES, tempsImage } from './animations';
import { habillerLutin } from './styleLutin';
import { cleStyle, styleCourant } from './style';

const TAU = Math.PI * 2;

export type FormeHumain =
  | 'fantassin' | 'coureur' | 'lanceFlammes' | 'quadrirotor' | 'marcheur'
  | 'sapeur' | 'mortier' | 'colosse' | 'aeronef' | 'lanceur' | 'chien' | 'harponneur' | 'ignifuge' | 'antenne'
  // boss : marcheur géant (Mécha-goliath), énorme volant (Croiseur aérien)
  | 'goliath' | 'croiseur' | 'zeppelin' | 'rouleau' | 'gyrodyne' | 'moissonneuse' | 'phare' | 'pompe' | 'regie' | 'portique' | 'excavatrice'
  // convoi de ravitaillement : camion blindé
  | 'camion';

/** Réglages qui coupent ou simplifient l'animation : Effets réduits, prefers-reduced-motion, qualité. */
export interface ReglagesMarche {
  calm: boolean;
  reduced: boolean;
  lowDetail: boolean;
}

/** Silhouette de chaque type : choisit forme de lutin et gabarit. */
const FORMES: Record<HumanId, FormeHumain> = {
  soldat: 'fantassin', eclaireur: 'coureur', incinerateur: 'lanceFlammes', drone: 'quadrirotor',
  marcheur: 'marcheur', sapeur: 'sapeur', artilleur: 'mortier', titan: 'colosse', barge: 'aeronef', lancefilets: 'lanceur', renifleur: 'chien', chasseur: 'harponneur', lanceflammes: 'ignifuge', brouilleur: 'antenne',
  mecha: 'goliath', croiseur: 'croiseur', zeppelin: 'zeppelin', rouleau: 'rouleau', gyrodyne: 'gyrodyne', moissonneuse: 'moissonneuse', phare: 'phare', pompe: 'pompe', regie: 'regie', portique: 'portique', excavatrice: 'excavatrice', camion: 'camion',
};
export function formeHumain(type: HumanId): FormeHumain { return FORMES[type]; }

/** Rayon (en tuiles) du corps : sert au socle, à l'ombre et au repère de danger. */
const RAYONS: Record<FormeHumain, number> = {
  fantassin: 0.44, coureur: 0.38, lanceFlammes: 0.5, quadrirotor: 0.5, marcheur: 0.85,
  sapeur: 0.46, mortier: 0.56, colosse: 1.6, aeronef: 0.85, lanceur: 0.5, chien: 0.4, harponneur: 0.52, ignifuge: 0.52, antenne: 0.48,
  goliath: 3.4, croiseur: 3.8, zeppelin: 3.6, rouleau: 2.6, gyrodyne: 2.4, moissonneuse: 2.5, phare: 2.3, pompe: 2.5, regie: 2.5, portique: 2.7, excavatrice: 2.6, camion: 0.62,
};
export function rayonHumain(type: HumanId): number { return RAYONS[FORMES[type]]; }

/** Demi-côté (tuiles) du lutin : doit contenir tout le dessin, canon du titan compris. */
export function demiLutin(type: HumanId): number {
  const f = FORMES[type];
  if (f === 'goliath') return 5.6;
  if (f === 'croiseur') return 6.2;
  if (f === 'zeppelin') return ZEP_DEMI;
  if (f === 'rouleau') return ROULEAU_DEMI;
  if (f === 'moissonneuse') return MOISSON_DEMI;
  if (f === 'phare') return PHARE_DEMI;
  if (f === 'pompe') return POMPE_DEMI;
  if (f === 'regie') return REGIE_DEMI;
  if (f === 'portique') return PORTIQUE_DEMI;
  if (f === 'excavatrice') return EXCAV_DEMI;
  if (f === 'gyrodyne') return GYRO_DEMI;
  if (f === 'camion') return 1.0;
  if (f === 'antenne') return 0.95;
  return f === 'colosse' ? 2.2 : f === 'marcheur' || f === 'aeronef' ? 1.15 : f === 'mortier' ? 1.15 : f === 'lanceur' || f === 'harponneur' ? 1.0 : 0.8;
}

/** Les types qui menacent le plus les organes : boss, titan, artilleur, incinérateur. */
export function estDangereux(type: HumanId): boolean {
  return estBoss(type) || type === 'titan' || type === 'artilleur' || type === 'incinerateur' || type === 'lanceflammes';
}

/** Les boss (HUMANS[type].boss). */
export { estBoss };

/** Les trois types de riposte aux armes du joueur : lance-filets (volants), chien renifleur (fouisseuses), chasseur de colosses (mégas). */
export function estRiposte(type: HumanId): boolean {
  return type === 'lancefilets' || type === 'renifleur' || type === 'chasseur';
}

export interface ReperDanger {
  /** couleur du contour ou du halo */
  couleur: string;
  /** épaisseur du trait (tuiles) */
  largeur: number;
  /** opacité du halo (le repère reste discret) */
  alpha: number;
}

/**
 * Repère des types dangereux selon le mode de couleurs, ou null pour un type sans danger particulier.
 * Normales : halo orangé. Daltonisme : halo blanc (le jaune et l'orange des ennemis restent lisibles,
 * le blanc se détache par la clarté). Contraste élevé : halo jaune plus épais, en plus de l'anneau blanc.
 */
export function reperDanger(type: HumanId, mode: ModeCouleurs): ReperDanger | null {
  // riposte : un halo vert menthe discret (blanc en daltonisme, jaune en contraste) pour les repérer dans la foule
  if (estRiposte(type)) {
    if (mode === 'daltonisme') return { couleur: '#ffffff', largeur: 0.05, alpha: 0.6 };
    if (mode === 'contraste') return { couleur: '#ffe066', largeur: 0.1, alpha: 1 };
    return { couleur: '#5fe3a8', largeur: 0.05, alpha: 0.65 };
  }
  if (!estDangereux(type)) return null;
  const g = estBoss(type) ? 2.4 : type === 'titan' ? 1.4 : 1;
  if (mode === 'daltonisme') return { couleur: '#ffffff', largeur: 0.07 * g, alpha: 0.75 };
  if (mode === 'contraste') return { couleur: '#ffe066', largeur: 0.12 * g, alpha: 1 };
  return { couleur: '#ff8a3c', largeur: 0.06 * g, alpha: 0.7 };
}

const REPERES = new Map<string, ReperDanger | null>();
/** Comme reperDanger, mais mémorisé : le même objet à chaque appel (aucune allocation par unité et par image, et il sert de clé de regroupement des tracés). */
export function reperDangerMemo(type: HumanId, mode: ModeCouleurs): ReperDanger | null {
  const k = mode + type;
  let r = REPERES.get(k);
  if (r === undefined) { r = reperDanger(type, mode); REPERES.set(k, r); }
  return r;
}

/** Rayon du halo de danger : un peu au-delà du corps. */
export function rayonHalo(type: HumanId): number { return rayonHumain(type) + 0.12; }

export interface Balancement {
  /** amplitude de rotation (radians) */
  rot: number;
  /** amplitude du rebond vertical (tuiles) */
  bob: number;
  /** pulsation (rad/s) */
  freq: number;
}
const AUCUN: Balancement = { rot: 0, bob: 0, freq: 0 };

/**
 * Amplitude du balancement de marche. Nulle en Effets réduits et en prefers-reduced-motion ; en qualité
 * Basse, balancement de rotation seul et plus faible (pas de rebond). Les machines lourdes bougent peu,
 * les volants flottent (rebond sans roulis), les coureurs se balancent davantage.
 */
export function balancementMarche(type: HumanId, r: ReglagesMarche): Balancement {
  if (r.calm || r.reduced) return AUCUN;
  let b: Balancement;
  switch (FORMES[type]) {
    case 'goliath': b = { rot: 0.006, bob: 0.03, freq: 3.2 }; break;
    case 'croiseur': b = { rot: 0, bob: 0.05, freq: 1.4 }; break;
    case 'zeppelin': b = { rot: 0.004, bob: 0.07, freq: 0.9 }; break;
    case 'rouleau': b = { rot: 0.003, bob: 0.02, freq: 2.4 }; break;
    case 'moissonneuse': b = { rot: 0.004, bob: 0.025, freq: 2.8 }; break;
    case 'phare': b = { rot: 0.002, bob: 0.015, freq: 2.2 }; break;
    case 'regie': b = { rot: 0.003, bob: 0.016, freq: 2.2 }; break;
    case 'portique': b = { rot: 0.002, bob: 0.014, freq: 2.0 }; break;
    case 'excavatrice': b = { rot: 0.003, bob: 0.02, freq: 2.4 }; break;
    case 'pompe': b = { rot: 0.002, bob: 0.018, freq: 2.0 }; break;
    case 'gyrodyne': b = { rot: 0.004, bob: 0.05, freq: 2.6 }; break;
    case 'colosse': b = { rot: 0.012, bob: 0.015, freq: 5 }; break;
    case 'marcheur': b = { rot: 0.035, bob: 0.03, freq: 7 }; break;
    case 'mortier': b = { rot: 0.07, bob: 0.015, freq: 7 }; break;
    case 'coureur': b = { rot: 0.14, bob: 0.03, freq: 17 }; break;
    case 'quadrirotor': case 'aeronef': b = { rot: 0, bob: 0.06, freq: 4 }; break;
    case 'lanceFlammes': b = { rot: 0.09, bob: 0.02, freq: 9 }; break;
    case 'chien': b = { rot: 0.1, bob: 0.03, freq: 15 }; break;
    case 'lanceur': b = { rot: 0.06, bob: 0.02, freq: 8 }; break;
    case 'harponneur': b = { rot: 0.03, bob: 0.015, freq: 5 }; break;
    case 'ignifuge': b = { rot: 0.035, bob: 0.012, freq: 6 }; break;
    case 'antenne': b = { rot: 0.05, bob: 0.015, freq: 8 }; break;
    case 'camion': b = { rot: 0.01, bob: 0.012, freq: 14 }; break;
    default: b = { rot: 0.1, bob: 0.025, freq: 11 };
  }
  return r.lowDetail ? { rot: b.rot * 0.5, bob: 0, freq: b.freq } : b;
}

/** Rotation et rebond à l'instant t pour l'unité de phase `phase` ; zéro si l'unité ne bouge pas. */
export function poseMarche(b: Balancement, t: number, phase: number, enMarche: boolean): { rot: number; dy: number } {
  if (!enMarche || b.freq === 0) return { rot: 0, dy: 0 };
  const a = t * b.freq + phase;
  return { rot: Math.sin(a) * b.rot, dy: -Math.abs(Math.sin(a * 0.5)) * b.bob };
}

/** Phase de marche stable d'une unité, entre 0 et 2 pi. */
export function phaseHumain(id: number): number { return ((id * 2654435761) % 1000003) / 1000003 * TAU; }

/** Vrai si le lutin sert à cette taille (pixels par tuile) ; sinon dessin direct. */
export function lutinServi(d: number): boolean { return d >= 6 && d <= 96; }

/** Silhouette de la vue éloignée : points (x, y) du contour, dans une case unité, facteur de rayon. */
export function contourLointain(type: HumanId): readonly number[] {
  let c = CONTOURS.get(type);
  if (c === undefined) { c = contourBrut(type); CONTOURS.set(type, c); }
  return c;
}
/** une seule liste de points par type (la vue éloignée la relit pour chaque humain, à chaque image) */
const CONTOURS = new Map<HumanId, number[]>();
function contourBrut(type: HumanId): number[] {
  switch (FORMES[type]) {
    case 'coureur': return [1.2, 0, -0.8, 0.5, -0.4, 0, -0.8, -0.5];
    case 'lanceFlammes': return [0.9, 0.9, -0.9, 0.9, -0.9, -0.9, 0.9, -0.9];
    case 'quadrirotor': return [1, 0, 0.35, 0.35, 0, 1, -0.35, 0.35, -1, 0, -0.35, -0.35, 0, -1, 0.35, -0.35];
    case 'marcheur': return [1, 0, 0.5, 0.87, -0.5, 0.87, -1, 0, -0.5, -0.87, 0.5, -0.87];
    case 'sapeur': return [0.6, 0.8, -0.8, 0.8, -0.8, -0.8, 0.6, -0.8, 1, 0];
    case 'mortier': return [1.3, 0.25, 0.3, 0.9, -0.9, 0.5, -0.9, -0.5, 0.3, -0.9, 1.3, -0.25];
    case 'goliath': return [1.5, 0.3, 0.7, 0.45, 0.6, 1, -0.4, 1, -1, 0.6, -1, -0.6, -0.4, -1, 0.6, -1, 0.7, -0.45, 1.5, -0.3];
    case 'croiseur': return [1.4, 0, 0.5, 0.55, -0.4, 1, -1, 0.6, -1, -0.6, -0.4, -1, 0.5, -0.55];
    case 'zeppelin': return [1.9, 0, 1.4, 0.5, 0.4, 0.62, -0.8, 0.62, -1.1, 1.0, -1.35, 1.0, -1.15, 0.2, -1.15, -0.2, -1.35, -1.0, -1.1, -1.0, -0.8, -0.62, 0.4, -0.62, 1.4, -0.5];
    case 'gyrodyne': return [2.5, 0, 0.6, 1.05, -1.9, 0.5, -4.4, 0.95, -4.4, -0.95, -1.9, -0.5, 0.6, -1.05];
    case 'regie': return [3.1, 1.1, 3.1, -1.1, -3.0, -1.5, -3.0, 1.5];
    case 'portique': return [3.5, 2.6, 3.5, -2.6, -3.5, -2.6, -3.5, 2.6];
    case 'excavatrice': return [1.9, 2.3, 1.9, 0.9, 3.3, 1.1, 4.3, 0.5, 4.3, -0.5, 3.3, -1.1, 1.9, -0.9, 1.9, -2.3, -3.4, -2.3, -3.4, 2.3];
    case 'pompe': return [3.1, 1.2, 3.1, -1.2, -2.9, -1.7, -2.9, 1.7];
    case 'phare': return [2.3, 1.1, 2.3, -1.1, 0, -2.2, -2.3, -1.1, -2.3, 1.1, 0, 2.2];
    case 'moissonneuse': return [3.9, 0, 3.4, 1.4, 1.5, 1.6, -2.7, 1.7, -2.7, -1.7, 1.5, -1.6, 3.4, -1.4];
    case 'rouleau': return [1.45, 0.9, 1.45, -0.9, 0.2, -1, -1.45, -0.9, -1.45, 0.9, 0.2, 1];
    case 'colosse': return [1.6, 0.55, 0.6, 0.55, 0.6, 1, -0.8, 1, -1, 0.5, -1, -0.5, -0.8, -1, 0.6, -1, 0.6, -0.55, 1.6, -0.55];
    case 'aeronef': return [1.2, 0, 0.3, 0.9, -0.9, 0.7, -0.9, -0.7, 0.3, -0.9];
    case 'lanceur': return [1.2, 0.8, 0.3, 0.3, -0.8, 0.8, -0.8, -0.8, 0.3, -0.3, 1.2, -0.8];
    case 'harponneur': return [1.3, 0.12, 0.4, 0.5, -0.8, 0.7, -0.8, -0.7, 0.4, -0.5, 1.3, -0.12];
    case 'ignifuge': return [1.25, 0.1, 0.5, 0.55, -0.55, 0.95, -1, 0.5, -1, -0.5, -0.55, -0.95, 0.5, -0.55, 1.25, -0.1];
    case 'antenne': return [1.1, 0.12, 0.4, 0.5, -0.5, 0.5, -1.15, 0.4, -1.15, -0.4, -0.5, -0.5, 0.4, -0.5, 1.1, -0.12];
    case 'chien': return [1.3, 0, 0.3, 0.45, -0.7, 0.3, -1.1, 0, -0.7, -0.3, 0.3, -0.45];
    case 'camion': return [1.1, 0.45, 1.1, -0.45, -1, -0.55, -1, 0.55];
    default: return [1.1, 0, -0.8, 0.8, -0.4, 0, -0.8, -0.8];
  }
}

/**
 * Rayon de la silhouette éloignée (tuiles) : un peu plus petit que le corps, pour rester net. Le contour de la Régie, de la Pompe, du Phare, de la Moissonneuse, du Gyrodyne et du
 * Portique est déjà écrit en tuiles (demi-longueur du corps) : leur rayon est donc proche de 1 (à 2,5 ils s'affichaient deux fois trop grands dès qu'on dézoomait).
 */
export function rayonLointain(type: HumanId): number {
  const f = FORMES[type];
  if (f === 'goliath') return 3.2;
  if (f === 'croiseur') return 3.6;
  if (f === 'zeppelin') return 3.4;
  if (f === 'rouleau') return 2.3;
  if (f === 'moissonneuse') return 1.0;
  if (f === 'phare') return 1.05;
  if (f === 'pompe') return 1.0;
  if (f === 'regie') return 0.85;
  if (f === 'portique') return 1.0;
  if (f === 'excavatrice') return 1.0;
  if (f === 'gyrodyne') return 1.05;
  if (f === 'camion') return 0.62;
  return f === 'colosse' ? 1.5 : f === 'marcheur' || f === 'aeronef' ? 0.7 : f === 'mortier' ? 0.5 : f === 'coureur' ? 0.32 : 0.38;
}

// ------------------------------------------------------------------ cache des lutins
const MAX_SHEETS = 96;
const PURGE_AFTER = 180;
/** images de lutin construites au plus par image d'écran (une planche animée en coûte FASES) */
const BUILD_MAX = 6;
/** au-delà de ce nombre de pixels (toutes images), la planche animée est remplacée par l'image fixe */
const MAX_PIXELS_ANIME = 4_000_000;

interface Lutin { canvas: HTMLCanvasElement; size: number; frames: number; used: number }

export class HumanSprites {
  private lutins = new Map<string, Lutin>();
  private frame = 0;
  private built = 0;
  /** sortie de get() : lutin, coin source horizontal et côté en pixels */
  canvas: HTMLCanvasElement | null = null;
  size = 0;
  sx = 0;

  /** habillage d'hiver (banquise) : parkas, dans la clé des lutins */
  hiver = false;

  reset(): void { this.lutins.clear(); }

  beginFrame(): void {
    this.frame++;
    this.built = 0;
    if (this.frame % 60 === 0 || this.lutins.size > MAX_SHEETS) {
      for (const [k, s] of this.lutins) if (this.frame - s.used > PURGE_AFTER) this.lutins.delete(k);
      while (this.lutins.size > MAX_SHEETS) {
        let oldK = '', old = Infinity;
        for (const [k, s] of this.lutins) if (s.used < old) { old = s.used; oldK = k; }
        this.lutins.delete(oldK);
      }
    }
  }

  /**
   * Prépare le lutin du type `type` de couleur `col` pour d pixels réels par tuile (fin : détails
   * complets, sinon silhouette simplifiée). Vrai si canvas, sx et size sont prêts, faux s'il faut dessiner en direct.
   * `image` : -1 pour le lutin d'avant (fixe, sans membres) ; 0 à FASES - 1 pour l'image clé de la planche
   * animée (jambes, rotors, roues), construite d'un coup à la première demande. Si la planche serait trop
   * grande (types géants en gros plan), seule l'image 0 est gardée. `casque` : variante avec casque (voir humainsVie.ts).
   */
  get(type: HumanId, col: string, d: number, fin: boolean, image = -1, casque = false): boolean {
    if (!lutinServi(d)) return false;
    const dq = Math.round(d * 2) / 2;
    const anim = image >= 0;
    const key = type + col + dq + (fin ? 'f' : 's') + (this.hiver ? 'h' : '') + (anim ? 'a' : '') + (casque ? 'c' : '') + cleStyle();
    let s = this.lutins.get(key);
    if (!s) {
      const half = demiLutin(type);
      const size = Math.ceil(2 * half * dq) + 2;
      const frames = anim && size * size * FASES <= MAX_PIXELS_ANIME ? FASES : 1;
      if (this.built >= BUILD_MAX) return false;
      this.built += frames;
      const canvas = document.createElement('canvas');
      canvas.width = size * frames; canvas.height = size;
      const g = canvas.getContext('2d')!;
      for (let k = 0; k < frames; k++) {
        g.setTransform(dq, 0, 0, dq, k * size + size / 2, size / 2);
        if (anim) drawHuman(g, type, 0, 0, 1, 0, tempsImage(type, k), col, fin, this.hiver, k, casque);
        else drawHuman(g, type, 0, 0, 1, 0, 0, col, fin, this.hiver, -1, casque);
      }
      const fini = habillerLutin(canvas, dq, styleCourant(), col);
      s = { canvas: fini, size, frames, used: 0 };
      this.lutins.set(key, s);
    }
    s.used = this.frame;
    this.canvas = s.canvas; this.size = s.size;
    this.sx = anim && s.frames > 1 ? (image % s.frames) * s.size : 0;
    return true;
  }
}
