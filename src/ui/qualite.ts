/**
 * Qualité graphique et effets : logique pure, sans DOM.
 * app.ts applique le résultat (résolution du canvas, mode simplifié, particules, brume).
 */

/** Crans de la résolution adaptative du mode Auto (indice = qIndex). */
export const QUALITY = [1, 1, 0.8, 0.65, 0.5];

/**
 * Densité de pixels maximale (pixels du canvas par pixel CSS) : 2 partout, 1,75 en Haute. À pleine
 * densité 2 le canvas compte 4 fois la surface de la vue ; 1,75 en retire 23 % pour un grain à peine
 * perceptible sur un écran de 2 à 3 pixels par pixel CSS, et c'est ce qui rend Haute jouable sur un téléphone moyen.
 */
export const DENSITE_MAX = 2;
export const DENSITE_MAX_HAUTE = 1.75;

export type QualityPref = 'auto' | 'haute' | 'moyenne' | 'basse';
export type FxPref = 'complets' | 'reduits';

export interface QualitySettings {
  /** facteur appliqué à la densité de pixels (dpr, plafonné à 2 par l'appelant) */
  resolution: number;
  /** décor en cache et formes simples */
  lowDetail: boolean;
  /** vrai : la résolution adaptative peut monter et baisser qIndex */
  auto: boolean;
}

export interface FxSettings {
  /** niveau de particules : 0 normal, 1 réduit, 2 minimal */
  particleLevel: 0 | 1 | 2;
  /** brume d'ambiance du biome dessinée sur le sol */
  haze: boolean;
  /** animations décoratives (pulsations, pointillés qui défilent) coupées */
  calm: boolean;
}

export function normQuality(pref: string): QualityPref {
  return pref === 'haute' || pref === 'moyenne' || pref === 'basse' ? pref : 'auto';
}

export function normFx(pref: string): FxPref {
  return pref === 'reduits' ? 'reduits' : 'complets';
}

/** Réglages de rendu selon la préférence et le cran adaptatif courant. */
export function qualitySettings(pref: string, qIndex: number): QualitySettings {
  switch (normQuality(pref)) {
    case 'haute': return { resolution: 1, lowDetail: false, auto: false };
    case 'moyenne': return { resolution: 0.8, lowDetail: true, auto: false };
    case 'basse': return { resolution: 0.5, lowDetail: true, auto: false };
    default: {
      const i = Math.max(0, Math.min(QUALITY.length - 1, Math.floor(qIndex) || 0));
      return { resolution: QUALITY[i], lowDetail: i > 0, auto: true };
    }
  }
}

/** Plafond de la densité de pixels pour la préférence de qualité (voir DENSITE_MAX_HAUTE). */
export function plafondDensite(pref: string): number {
  return normQuality(pref) === 'haute' ? DENSITE_MAX_HAUTE : DENSITE_MAX;
}

/** Réglages des effets : le niveau Basse de qualité allège aussi les particules. */
export function fxSettings(fxPref: string, qualityPref: string): FxSettings {
  const reduced = normFx(fxPref) === 'reduits';
  const low = normQuality(qualityPref) === 'basse';
  return {
    particleLevel: reduced && low ? 2 : reduced ? 1 : low ? 1 : 0,
    haze: !reduced,
    calm: reduced,
  };
}
