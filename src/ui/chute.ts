/**
 * Chute du cerveau-mère : logique pure du minutage (aucun DOM, aucune simulation). La cinématique
 * (cinematique.ts) la lit pour dessiner, et app.ts pour savoir si elle se joue. Rien ici ne touche la
 * simulation : la chute est une image posée devant le jeu, le temps du jeu est simplement suspendu.
 *
 * Déroulé (secondes) : chute (une météorite de chair traverse le ciel, la vue descend et zoome),
 * impact (onde de choc, cratère, éclats, humains projetés), déploiement (le cerveau sort, ses tentacules
 * jaillissent), ouverture (l'image s'efface sur le jeu, caméra à sa place habituelle).
 */
import { TAP_DELAI } from './sequenceMonde';

export interface ChronoChute {
  /** la météorite touche le sol */
  impact: number;
  /** le cerveau commence à se déployer */
  deploie: number;
  /** le déploiement est fini, l'image s'efface sur le jeu */
  ouvre: number;
  /** fin de la séquence */
  fin: number;
}

/** Durée normale : 3,6 s, dans la fourchette 3 à 4 s voulue. */
export const CHRONO_CHUTE: ChronoChute = { impact: 1.5, deploie: 1.8, ouvre: 2.85, fin: 3.6 };
/** Effets réduits : fondu calme, sans mouvement ni flash, 1,2 s. */
export const CHRONO_CHUTE_REDUIT: ChronoChute = { impact: 0.2, deploie: 0.25, ouvre: 0.7, fin: 1.2 };

export const chronoChute = (reduit: boolean): ChronoChute => (reduit ? CHRONO_CHUTE_REDUIT : CHRONO_CHUTE);

const borne = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lisse = (p: number): number => { const q = borne(p); return q * q * (3 - 2 * q); };

/**
 * La chute se joue-t-elle ? Seulement au lancement d'une nouvelle partie (jamais à la reprise d'une
 * sauvegarde ni à l'import), et si le joueur ne l'a pas coupée dans Confort.
 */
export function jouerChute(o: { nouvellePartie: boolean; preference: string }): boolean {
  return o.nouvellePartie && o.preference !== 'non';
}

export type EtapeChute = 'chute' | 'impact' | 'deploiement' | 'ouverture' | 'fin';

export function etapeChute(t: number, c: ChronoChute): EtapeChute {
  if (t >= c.fin) return 'fin';
  if (t >= c.ouvre) return 'ouverture';
  if (t >= c.deploie) return 'deploiement';
  if (t >= c.impact) return 'impact';
  return 'chute';
}

/**
 * Temps de la séquence après un toucher à l'instant t : null si le toucher est trop tôt (le doigt qui vient
 * de lancer la partie, même délai que le voyage d'essaimage) ou si l'image s'efface déjà ; sinon la fin du
 * déploiement, d'où l'image s'efface en douceur. Un seul toucher suffit.
 */
export function apresTapChute(t: number, c: ChronoChute): number | null {
  if (t < TAP_DELAI) return null;
  if (t >= c.ouvre) return null;
  return c.ouvre;
}

/** Avancement de la météorite vers le point d'impact (0 au départ, 1 à l'impact), elle accélère. */
export function progresChute(t: number, c: ChronoChute): number {
  const p = borne(t / c.impact);
  return Math.pow(p, 1.7);
}

/** Avancement de la vue (0 : très haut, large ; 1 : cadrage habituel), lent puis rapide. */
export function progresVue(t: number, c: ChronoChute): number {
  return lisse(t / c.impact);
}

/** Part du ciel encore visible (1 : tout ciel, 0 : tout sol). */
export function partCiel(t: number, c: ChronoChute): number {
  return 1 - lisse((t / c.impact - 0.3) / 0.6);
}

/** Opacité de l'image devant le jeu : 1 jusqu'à l'ouverture, puis fondu jusqu'à la fin. */
export function opaciteVoile(t: number, c: ChronoChute): number {
  return 1 - borne((t - c.ouvre) / (c.fin - c.ouvre));
}

/** Amplitude de la secousse en pixels (nulle en Effets réduits), forte à l'impact puis amortie. */
export function secousse(t: number, c: ChronoChute, reduit: boolean): number {
  if (reduit) return 0;
  const d = t - c.impact;
  if (d < 0 || d > 0.7) return 0;
  return 9 * Math.pow(1 - d / 0.7, 2);
}

/** Éclair blanc de l'impact (0 à 1, nul en Effets réduits), très bref. */
export function eclair(t: number, c: ChronoChute, reduit: boolean): number {
  if (reduit) return 0;
  const d = t - c.impact;
  if (d < -0.03 || d > 0.28) return 0;
  return d < 0 ? 1 + d / 0.03 : 1 - d / 0.28;
}

/** Secondes écoulées depuis l'impact (0 avant) : onde de choc, cratère, éclats, poussière. */
export function depuisImpact(t: number, c: ChronoChute): number {
  return t < c.impact ? 0 : t - c.impact;
}

/** Échelle du cerveau qui se déploie (0 avant, 1 une fois sorti du cratère, un léger dépassement au milieu). */
export function echelleCerveau(t: number, c: ChronoChute): number {
  const p = borne((t - c.deploie) / 0.6);
  if (p <= 0) return 0;
  const e = p - 1;
  return 1 + 2.2 * e * e * e + 1.2 * e * e; // easeOutBack
}

/**
 * Longueur des tentacules qui jaillissent, en part de leur portée maximale : sortie rapide avec dépassement,
 * puis repli jusqu'à la longueur de repos des racines du cerveau.
 */
export function longueurTentacules(t: number, c: ChronoChute): number {
  const d = t - c.deploie;
  if (d <= 0) return 0;
  const sortie = borne(d / 0.4);
  const jaillit = 1 - Math.pow(1 - sortie, 3);
  const repli = lisse((t - (c.deploie + 0.45)) / (c.ouvre - c.deploie - 0.45));
  return jaillit * (1 - 0.7 * repli);
}

/** Opacité du cerveau en Effets réduits : il apparaît en fondu, sans mouvement. */
export function opaciteCerveauReduit(t: number, c: ChronoChute): number {
  return borne((t - c.impact) / (c.deploie - c.impact + 0.25));
}

/**
 * Rappel de fin d’une chute, appelé une seule fois : à la fin normale comme à l’annulation (chargement d’une autre partie,
 * autre cinématique). Sans cela, app.ts gardait « chutant » vrai et la simulation restait figée pour toujours.
 */
export class RappelFinChute {
  private f: (() => void) | null = null;
  arme(f: () => void): void { this.f = f; }
  /** Appelle le rappel s’il est armé (une seule fois). Vrai s’il l’a été. */
  declenche(): boolean {
    const f = this.f;
    this.f = null;
    if (!f) return false;
    f();
    return true;
  }
}
