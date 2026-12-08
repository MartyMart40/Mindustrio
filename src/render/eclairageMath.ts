/**
 * Éclairage de nuit : logique pure (sans canvas). Choix du niveau selon la qualité, réglages, tri et
 * plafond des lumières. eclairage.ts les applique ; tests/render/eclairage.test.ts les vérifie.
 *
 * Principe : la nuit, une couche d'obscurité (à demi résolution) est percée par des lumières. Les
 * lumières candidates sont ramassées dans un tampon préalloué, triées par priorité puis par proximité
 * du centre de l'écran, et plafonnées.
 */

export type GenreLumiere =
  | 'cerveau' | 'organe' | 'veine' | 'bibitte'
  | 'projecteur' | 'lampe' | 'feu' | 'explosion' | 'eclair' | 'humain' | 'lave' | 'fanal';

/** Priorité de chaque genre (plus grand = gardé en premier quand le plafond coupe). */
export const PRIORITE: Record<GenreLumiere, number> = {
  eclair: 9, explosion: 8, cerveau: 7, projecteur: 6, feu: 6, humain: 5, fanal: 5, lampe: 4, organe: 3, lave: 2, veine: 1, bibitte: 1,
};

/** Niveau d'éclairage : 0 aucun (comportement d'avant), 1 lumières principales à basse résolution, 2 tout. */
export type NiveauEclairage = 0 | 1 | 2;

/** Niveau selon la préférence de qualité, le mode simplifié et la résolution adaptative courante. */
export function niveauEclairage(pref: string, lowDetail: boolean, resolution: number): NiveauEclairage {
  if (pref === 'basse') return 0;
  if (pref === 'moyenne') return 1;
  if (pref === 'haute') return 2;
  // Auto : suit le cran adaptatif (plein détail : tout ; simplifié : principales ; très réduit : rien)
  if (!lowDetail) return 2;
  return resolution <= 0.5 ? 0 : 1;
}

export interface ReglagesEclairage {
  niveau: NiveauEclairage;
  /** nombre maximal de lumières percées par image */
  cap: number;
  /** taille de la couche, en part des pixels CSS */
  echelle: number;
  /** les veines des tentacules et les bibittes émettent aussi (niveau 2) */
  fines: boolean;
  /** scintillement des lumières (coupé en Effets réduits) */
  scintille: boolean;
  /** opacité maximale de l'obscurité */
  alphaMax: number;
}

/** Obscurité maximale : plus profonde qu'avant puisque des lumières la percent. */
export const ALPHA_ECLAIRAGE = 0.6;
/** Contraste élevé : la nuit reste peu sombre. */
export const ALPHA_CONTRASTE = 0.24;

export function reglagesEclairage(niveau: NiveauEclairage, calm: boolean, contraste: boolean): ReglagesEclairage {
  const alpha = contraste ? ALPHA_CONTRASTE : calm ? ALPHA_ECLAIRAGE * 0.72 : ALPHA_ECLAIRAGE;
  if (niveau === 0) return { niveau, cap: 0, echelle: 0, fines: false, scintille: false, alphaMax: 0 };
  if (niveau === 1) return { niveau, cap: 24, echelle: 0.3, fines: false, scintille: !calm, alphaMax: alpha };
  return { niveau, cap: 72, echelle: 0.5, fines: true, scintille: !calm, alphaMax: alpha };
}

/** Obscurité à l'instant (0 de jour). */
export function obscurite(nuit: number, r: ReglagesEclairage): number {
  if (r.niveau === 0) return 0;
  return r.alphaMax * Math.max(0, Math.min(1, nuit));
}

/** Les lumières ne s'allument qu'au crépuscule avancé : au-dessous, la couche ne fait rien du tout. */
export function eclairageActif(nuit: number, r: ReglagesEclairage): boolean {
  return r.niveau > 0 && nuit > 0.06;
}

/** Part d'intensité des lumières selon la nuit (douce au crépuscule, pleine la nuit). */
export function forceLumiere(nuit: number): number {
  return Math.max(0, Math.min(1, (nuit - 0.06) / 0.5));
}

/** Scintillement lent et doux (1 si coupé), propre à chaque source. */
export function scintillement(time: number, graine: number, actif: boolean): number {
  if (!actif) return 1;
  return 1 + 0.07 * Math.sin(time * 2.1 + graine * 1.7) + 0.04 * Math.sin(time * 5.3 + graine * 3.1);
}

export interface Lumiere {
  genre: GenreLumiere;
  /** position en pixels CSS (repère écran) */
  x: number; y: number;
  /** rayon en pixels CSS */
  rayon: number;
  /** 0 à 1 */
  force: number;
  /** cône : cap en radians et demi-ouverture ; demi = 0 pour une lumière ronde */
  cap: number; demi: number;
  /** graine du scintillement */
  graine: number;
}

/** Tampon de lumières préalloué : `ajouter` réutilise les objets, `n` est le nombre valide. */
export class TamponLumieres {
  readonly liste: Lumiere[] = [];
  n = 0;
  private scores = new Float32Array(256);
  vider(): void { this.n = 0; }
  ajouter(genre: GenreLumiere, x: number, y: number, rayon: number, force: number, cap = 0, demi = 0, graine = 0): void {
    if (this.n >= this.liste.length) this.liste.push({ genre, x, y, rayon, force, cap, demi, graine });
    const l = this.liste[this.n++];
    l.genre = genre; l.x = x; l.y = y; l.rayon = rayon; l.force = force; l.cap = cap; l.demi = demi; l.graine = graine;
  }

  /**
   * Écarte les lumières hors de l'écran w x h, trie le reste par score décroissant (priorité du genre,
   * puis proximité du centre de l'écran) et ramène le compte au plafond. Renvoie le nombre gardé.
   */
  choisir(w: number, h: number, cap: number): number {
    const a = this.liste;
    let m = 0;
    for (let i = 0; i < this.n; i++) {
      if (visible(a[i], w, h)) { const t = a[m]; a[m] = a[i]; a[i] = t; m++; }
    }
    if (cap <= 0 || m === 0) { this.n = 0; return 0; }
    if (this.scores.length < cap) this.scores = new Float32Array(cap * 2);
    const sc = this.scores;
    // tri par insertion (stable, sans allocation), limité aux `cap` meilleures : une lumière qui ne bat pas la
    // dernière retenue est écartée d'un coup (même résultat que le tri complet, sans le coût en m au carré)
    let k = 0;
    for (let i = 0; i < m; i++) {
      const l = a[i], s = Math.fround(scoreLumiere(l, w, h));
      if (k === cap && sc[k - 1] >= s) continue;
      let j = k < cap ? k : k - 1;
      // plein : la dernière retenue sort de la liste, mais son objet reste dans le lot (rangé à la place de `l`)
      if (k === cap) a[i] = a[j];
      while (j > 0 && sc[j - 1] < s) { a[j] = a[j - 1]; sc[j] = sc[j - 1]; j--; }
      a[j] = l; sc[j] = s;
      if (k < cap) k++;
    }
    this.n = k;
    return k;
  }
}

/** Vrai si la lumière touche l'écran w x h (son disque d'influence coupe le rectangle). */
export function visible(l: { x: number; y: number; rayon: number }, w: number, h: number): boolean {
  return l.x + l.rayon > 0 && l.x - l.rayon < w && l.y + l.rayon > 0 && l.y - l.rayon < h;
}

/** Score de tri : la priorité du genre domine, puis la proximité du centre de l'écran. Plus grand = gardé d'abord. */
export function scoreLumiere(l: { genre: GenreLumiere; x: number; y: number }, w: number, h: number): number {
  const dx = (l.x - w / 2) / w, dy = (l.y - h / 2) / h;
  const proche = 1 - Math.min(0.99, Math.sqrt(dx * dx + dy * dy));
  return PRIORITE[l.genre] + proche * 0.9;
}

/** Intensité d'un éclair d'orage (0 à 1) selon son âge en tics : vif puis rapide à retomber. */
export function forceEclair(ageTics: number): number {
  if (ageTics < 0 || ageTics > 9) return 0;
  return ageTics < 2 ? 1 : Math.max(0, 1 - (ageTics - 2) / 7);
}

/** Intensité d'une explosion (0 à 1) selon la part de vie restante de l'effet (1 = juste après le choc). */
export function forceExplosion(reste: number): number {
  return Math.max(0, Math.min(1, reste));
}
