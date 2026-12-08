/**
 * Vie de la colonie à l'écran : logique pure (sans canvas) des animations d'organes qui travaillent.
 * Le renderer applique le résultat par transformation au dessin (échelle du lutin), jamais en
 * redessinant le lutin : le cache des lutins reste intact. Les bulles de production sont émises par
 * Juice, qui s'appuie sur les mêmes règles de coupure.
 */

const TAU = Math.PI * 2;

/** Réglages qui coupent ou simplifient les animations de vie. */
export interface ReglagesVie {
  /** Effets réduits */
  calm: boolean;
  /** prefers-reduced-motion */
  reduced: boolean;
  /** qualité Moyenne ou Basse (ou cran adaptatif dégradé) */
  lowDetail: boolean;
}

/** Ce que la respiration lit de l'organe : états de la simulation, sans rien y modifier. */
export interface EtatOrgane {
  connected: boolean;
  building: number;
  /** débit réglé (unités par seconde), absent = débit maximal */
  rate?: number;
  /** unités traitées la dernière seconde */
  actual?: number;
  idle?: 'stock' | 'reserve' | 'coupe' | null;
}

/** Famille d'animation : usine (débit mesuré), vivant (producteur sans débit), garde (défense active). */
const FAMILLE: Record<string, 'usine' | 'vivant' | 'garde'> = {
  glande: 'usine', digesteur: 'usine',
  mycelium: 'vivant', couveuse: 'vivant', matrice: 'vivant', poche: 'vivant', spawner: 'vivant', ruche: 'vivant', perchoir: 'vivant', terrier: 'vivant', cocon_royal: 'vivant', aerodrome: 'vivant',
  epine: 'garde', nodule: 'garde',
};

/** Amplitudes de l'échelle (fraction de la taille). */
const AMP_USINE_MIN = 0.018, AMP_USINE_MAX = 0.06;
const AMP_VIVANT = 0.022;
const AMP_GARDE = 0.014;

/** Vrai si les animations de vie sont coupées (Effets réduits ou mouvement réduit du système). */
export function vieCoupee(r: ReglagesVie): boolean {
  return r.calm || r.reduced;
}

/** Vrai si ce type d'organe peut respirer. */
export function respire(type: string): boolean {
  return FAMILLE[type] !== undefined;
}

/**
 * Phase de respiration (0 à 2 pi) tirée de la position de l'organe : stable d'une image à l'autre,
 * différente d'un organe à l'autre, sans aucun hasard.
 */
export function phaseOrgane(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 4096) / 4096 * TAU;
}

/** Charge de 0 à 1 d'une usine : 0 à l'arrêt, coupée, affamée ou sans débit. */
export function chargeUsine(max: number, o: EtatOrgane): number {
  if (!(max > 0)) return 0;
  const rate = o.rate === undefined ? max : o.rate;
  if (rate <= 0 || o.idle === 'stock' || o.idle === 'reserve' || o.idle === 'coupe') return 0;
  const a = o.actual || 0;
  if (a <= 0) return 0;
  return Math.min(1, a / max);
}

/**
 * Amplitude de l'échelle de respiration de l'organe (0 = immobile). Plus marquée quand l'usine
 * produit ; nulle pour un organe en construction, coupé du réseau, à l'arrêt ou affamé ; coupée par
 * les Effets réduits et prefers-reduced-motion ; réduite de moitié en qualité réduite.
 */
export function amplitudeOrgane(type: string, maxRate: number | undefined, o: EtatOrgane, r: ReglagesVie): number {
  const fam = FAMILLE[type];
  if (fam === undefined || vieCoupee(r) || !o.connected || o.building > 0) return 0;
  let a: number;
  if (fam === 'usine') {
    const c = chargeUsine(maxRate || 0, o);
    if (c <= 0) return 0;
    a = AMP_USINE_MIN + (AMP_USINE_MAX - AMP_USINE_MIN) * c;
  } else a = fam === 'vivant' ? AMP_VIVANT : AMP_GARDE;
  return r.lowDetail ? a * 0.5 : a;
}

/** Vitesse angulaire de la respiration (radians par seconde) : plus vive à forte charge. */
export function vitesseRespiration(type: string, maxRate: number | undefined, o: EtatOrgane): number {
  if (FAMILLE[type] === 'usine') return 2.2 + 2.2 * chargeUsine(maxRate || 0, o);
  return 1.7;
}

/** Facteur d'échelle de l'organe à l'instant `t` (secondes) : 1 +/- amplitude, déphasé par `phase`. */
export function echelleRespiration(amp: number, vitesse: number, phase: number, t: number): number {
  if (amp <= 0) return 1;
  return 1 + amp * Math.sin(t * vitesse + phase);
}

/**
 * Une bulle de production est permise : jamais en Effets réduits, mouvement réduit ou qualité
 * réduite, ni au niveau de particules minimal.
 */
export function bulleAutorisee(r: ReglagesVie, niveauParticules: number): boolean {
  return !vieCoupee(r) && !r.lowDetail && niveauParticules < 2;
}

/**
 * Faut-il émettre une bulle : l'organe a traité une unité de plus (compteur `done` en hausse) et
 * son intervalle minimal `gap` depuis la dernière bulle est écoulé.
 */
export function bulleDue(doneAvant: number | undefined, done: number, dernier: number, maintenant: number, gap = 0.45): boolean {
  if (doneAvant === undefined || done <= doneAvant) return false;
  return maintenant - dernier >= gap;
}

/** Opacité du pouls de retour des tentacules (du bout vers le cerveau) : discret, coupé comme le reste. */
export function pulsRetourAlpha(r: ReglagesVie): number {
  return vieCoupee(r) || r.lowDetail ? 0 : 0.1;
}

/**
 * Position du front du pouls de retour : l'onde sortante avance avec `wave` (0 à waveL), le pouls de
 * retour fait le chemin inverse, décalé d'un tiers de période pour ne jamais coïncider avec elle.
 */
export function frontRetour(wave: number, waveL: number): number {
  if (!(waveL > 0)) return 0;
  return (((waveL - wave + waveL / 3) % waveL) + waveL) % waveL;
}
