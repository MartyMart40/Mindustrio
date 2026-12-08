/**
 * Couleur rythmique par biome, thème de boss et assourdissement d'orage de la musique : calcul pur
 * (aucun DOM, aucun WebAudio). Les gammes et timbres de nappe par biome sont dans `COULEURS` (musique.ts) ;
 * ici vivent le motif rythmique léger de chaque biome, la machine à états du thème de boss
 * et la coupure du passe-bas d'orage. Les niveaux sont relatifs et passent ensuite par le bus Musique.
 */

// ---- Motif rythmique léger par biome --------------------------------------------------------
/** Un coup du motif : t et dur en temps (noires) depuis le début de la mesure, vel entre 0 et 0,5 (reste léger). */
export interface CoupMotif { t: number; dur: number; vel: number }
/** Motif d'un biome : une ou deux mesures alternées, et réglage du filtre de la percussion sourde. */
export interface ProfilRythme {
  /** mesures du motif, jouées en alternance */
  mesures: CoupMotif[][];
  /** coupure et résonance du passe-bas de la percussion (résonance forte : timbre métallique) */
  freq: number;
  q: number;
}

export const PROFILS_RYTHME: Record<string, ProfilRythme> = {
  // prairie : lumineuse et lente, un seul souffle doux un tour sur deux
  prairie: { freq: 220, q: 0.8, mesures: [[{ t: 2, dur: 0.8, vel: 0.3 }], []] },
  // marais : grave et humide, gouttes espacées
  marais: { freq: 90, q: 2.5, mesures: [[{ t: 1.5, dur: 0.7, vel: 0.45 }, { t: 3.25, dur: 0.5, vel: 0.3 }], [{ t: 0.5, dur: 0.6, vel: 0.3 }]] },
  // steppe : petit galop sec
  steppe: { freq: 200, q: 1.2, mesures: [[{ t: 0, dur: 0.3, vel: 0.4 }, { t: 0.75, dur: 0.25, vel: 0.25 }, { t: 2, dur: 0.3, vel: 0.35 }, { t: 2.75, dur: 0.25, vel: 0.25 }]] },
  // massif : métallique, coups résonants et longs
  massif: { freq: 700, q: 8, mesures: [[{ t: 0, dur: 0.9, vel: 0.3 }, { t: 2.5, dur: 0.9, vel: 0.22 }], [{ t: 1, dur: 0.9, vel: 0.25 }]] },
  // jungle : percussive, motif dense et syncopé
  jungle: { freq: 260, q: 1.5, mesures: [[{ t: 0, dur: 0.2, vel: 0.45 }, { t: 0.5, dur: 0.15, vel: 0.22 }, { t: 1.5, dur: 0.2, vel: 0.35 }, { t: 2, dur: 0.2, vel: 0.45 }, { t: 2.75, dur: 0.15, vel: 0.25 }, { t: 3.5, dur: 0.2, vel: 0.35 }]] },
  // cendres : rares battements sourds, irréguliers
  cendres: { freq: 120, q: 3, mesures: [[{ t: 0, dur: 0.6, vel: 0.4 }, { t: 2.5, dur: 0.5, vel: 0.3 }], [{ t: 3.75, dur: 0.25, vel: 0.2 }]] },
  // volcan : percussions lourdes, coups de taiko graves et sourds qui roulent
  volcan: { freq: 85, q: 1.3, mesures: [[{ t: 0, dur: 0.6, vel: 0.5 }, { t: 1.5, dur: 0.35, vel: 0.3 }, { t: 2, dur: 0.6, vel: 0.48 }, { t: 3.5, dur: 0.3, vel: 0.3 }], [{ t: 0, dur: 0.6, vel: 0.5 }, { t: 0.75, dur: 0.3, vel: 0.28 }, { t: 2, dur: 0.6, vel: 0.46 }, { t: 2.5, dur: 0.3, vel: 0.3 }, { t: 3, dur: 0.4, vel: 0.4 }]] },
  // toxique : bulles qui crèvent, petits « bloup » graves groupés puis un silence
  toxique: { freq: 150, q: 4, mesures: [[{ t: 0.25, dur: 0.25, vel: 0.32 }, { t: 0.75, dur: 0.2, vel: 0.22 }, { t: 2.5, dur: 0.3, vel: 0.3 }], [{ t: 1.25, dur: 0.22, vel: 0.28 }, { t: 1.625, dur: 0.18, vel: 0.2 }, { t: 3.25, dur: 0.25, vel: 0.26 }]] },
  // cristal : gouttes et tintements de cristal, notes claires espacées qui résonnent
  cristal: { freq: 2100, q: 12, mesures: [[{ t: 0.75, dur: 0.3, vel: 0.2 }, { t: 1.5, dur: 0.25, vel: 0.13 }, { t: 3, dur: 0.35, vel: 0.17 }], [{ t: 2.25, dur: 0.3, vel: 0.15 }], [{ t: 0.5, dur: 0.3, vel: 0.14 }, { t: 3.25, dur: 0.3, vel: 0.18 }]] },
  // banquise : tintements de givre, rares et aigus, résonance cristalline
  banquise: { freq: 1500, q: 10, mesures: [[{ t: 0.5, dur: 0.35, vel: 0.2 }, { t: 2.25, dur: 0.3, vel: 0.15 }], [{ t: 1.75, dur: 0.4, vel: 0.18 }], []] },
};

export function profilRythme(biome: string | undefined): ProfilRythme {
  return (biome && PROFILS_RYTHME[biome]) || PROFILS_RYTHME.prairie;
}

/**
 * Coups du motif de biome pour une mesure. Rien sous forte tension (la percussion d'assaut prend le relais)
 * et rien pendant le thème de boss. Déterministe, sans hasard.
 * @param niveau niveau de tension 0, 1 ou 2
 */
export function motifBiome(biome: string | undefined, mesure: number, niveau: number, boss = false): CoupMotif[] {
  if (boss || niveau >= 2) return [];
  const p = profilRythme(biome);
  const m = Number.isFinite(mesure) ? Math.max(0, Math.floor(mesure)) : 0;
  return p.mesures[m % p.mesures.length];
}

// ---- Thème de boss --------------------------------------------------------------------------
/** niveau maximal de la couche de boss (avant le bus de la musique) */
export const GAIN_BOSS = 0.7;
/** fondu d'entrée et de sortie de la couche, en secondes */
export const MONTEE_BOSS_S = 2;
export const DESCENTE_BOSS_S = 3;
/** durée de l'accord de victoire tenu avant le retour en fondu, en secondes */
export const DUREE_VICTOIRE_S = 3.2;
/** en dessous de ce niveau la couche est considérée comme éteinte */
export const SEUIL_BOSS = 0.01;

/** absent : rien. actif : boss en jeu. victoire : accord tenu après la chute. fondu : retour à la musique normale. */
export type PhaseBoss = 'absent' | 'actif' | 'victoire' | 'fondu';
export interface EtatBoss { phase: PhaseBoss; niveau: number; reste: number }
export function etatBossInitial(): EtatBoss { return { phase: 'absent', niveau: 0, reste: 0 }; }

/**
 * Fait avancer le thème de boss.
 * @param present un boss humain est en jeu
 * @param chute le boss vient de tomber (à signaler une seule fois)
 * @param dt secondes écoulées
 */
export function avanceBoss(e: EtatBoss, present: boolean, chute: boolean, dt: number): EtatBoss {
  const d = Number.isFinite(dt) ? Math.max(0, Math.min(1, dt)) : 0;
  let { phase, niveau, reste } = e;
  if (chute && phase !== 'victoire') {
    phase = 'victoire'; reste = DUREE_VICTOIRE_S;
  } else if (phase === 'absent' && present) {
    phase = 'actif';
  } else if (phase === 'actif' && !present) {
    phase = 'fondu';
  } else if (phase === 'fondu' && present) {
    phase = 'actif';
  } else if (phase === 'victoire') {
    reste -= d;
    if (reste <= 0) { phase = 'fondu'; reste = 0; }
  }
  if (phase === 'actif' || phase === 'victoire') niveau = Math.min(1, niveau + d / MONTEE_BOSS_S);
  else if (phase === 'fondu') {
    niveau = Math.max(0, niveau - d / DESCENTE_BOSS_S);
    if (niveau <= 0) phase = 'absent';
  }
  return { phase, niveau, reste };
}

/** Gain de la couche de boss (volume Musique appliqué aussi, comme la couche d'assaut). */
export function niveauBoss(niveau: number, volMusique = 1): number {
  const n = Number.isFinite(niveau) ? Math.max(0, Math.min(1, niveau)) : 0;
  const v = Number.isFinite(volMusique) ? Math.max(0, Math.min(1, volMusique)) : 0;
  if (n < SEUIL_BOSS || v <= 0.001) return 0;
  return GAIN_BOSS * n * v;
}

/**
 * Part de la couche d'assaut conservée : elle cède la place au boss (fondu enchaîné linéaire),
 * donc la somme des deux couches ne dépasse jamais la plus forte des deux.
 */
export function facteurAssaut(niveauBossCourant: number): number {
  const n = Number.isFinite(niveauBossCourant) ? Math.max(0, Math.min(1, niveauBossCourant)) : 0;
  return 1 - n;
}

/** Vrai quand la couche d'assaut peut s'enclencher (le thème de boss la remplace tant qu'il est actif). */
export function assautPermis(phase: PhaseBoss): boolean {
  return phase === 'absent' || phase === 'fondu';
}

export interface NoteBoss { t: number; dur: number; midi: number; vel: number }
export interface CoupBoss { t: number; dur: number; voix: 'grosse' | 'caisse'; vel: number }

/** Variante du thème de boss : « marche » (Mécha-goliath, Croiseur) ou « zeppelin » (dirigeable : valse lourde, cuivres longs). */
export type VarianteBoss = 'marche' | 'zeppelin';

/**
 * Cuivres graves : fondamentale, seconde mineure et quinte, deux motifs alternés.
 * Variante Zeppelin : notes longues et planantes (fondamentale tenue, sixte mineure, quarte, triton), comme un dirigeable qui avance lentement.
 */
export function cuivresBoss(racine: number, mesure: number, variante: VarianteBoss = 'marche'): NoteBoss[] {
  const r = racine;
  if (variante === 'zeppelin') {
    if (mesure % 2 === 0) {
      return [
        { t: 0, dur: 2.4, midi: r, vel: 0.9 },
        { t: 2.5, dur: 0.7, midi: r + 8, vel: 0.7 },
        { t: 3.2, dur: 0.75, midi: r + 5, vel: 0.75 },
      ];
    }
    return [
      { t: 0, dur: 1.5, midi: r + 5, vel: 0.85 },
      { t: 1.5, dur: 1, midi: r + 6, vel: 0.75 },
      { t: 2.5, dur: 1.4, midi: r, vel: 0.85 },
    ];
  }
  if (mesure % 2 === 0) {
    return [
      { t: 0, dur: 1.6, midi: r, vel: 0.9 },
      { t: 2, dur: 0.6, midi: r, vel: 0.7 },
      { t: 3, dur: 0.9, midi: r + 7, vel: 0.8 },
    ];
  }
  return [
    { t: 0, dur: 1.6, midi: r, vel: 0.9 },
    { t: 2, dur: 1, midi: r + 1, vel: 0.75 },
    { t: 3, dur: 0.9, midi: r, vel: 0.8 },
  ];
}

/**
 * Marche : grosse caisse sur les temps 1 et 3, caisse claire sourde sur 2 et 4, petit roulement un tour sur deux.
 * Variante Zeppelin : pulsation ternaire lourde (trois grands coups de grosse caisse par mesure, aux temps 1, 2,5 et 3,5... en valse de moteurs).
 */
export function marcheBoss(mesure: number, variante: VarianteBoss = 'marche'): CoupBoss[] {
  if (variante === 'zeppelin') {
    const z: CoupBoss[] = [
      { t: 0, dur: 0.5, voix: 'grosse', vel: 0.95 },
      { t: 1.33, dur: 0.25, voix: 'caisse', vel: 0.45 },
      { t: 2.67, dur: 0.25, voix: 'caisse', vel: 0.5 },
      { t: 2, dur: 0.5, voix: 'grosse', vel: 0.7 },
    ];
    // roulement de moteurs : trois petits coups serrés une mesure sur deux
    if (mesure % 2 === 1) for (const t of [3.25, 3.5, 3.75]) z.push({ t, dur: 0.1, voix: 'caisse', vel: 0.3 });
    return z;
  }
  const c: CoupBoss[] = [
    { t: 0, dur: 0.35, voix: 'grosse', vel: 0.95 },
    { t: 1, dur: 0.2, voix: 'caisse', vel: 0.6 },
    { t: 2, dur: 0.35, voix: 'grosse', vel: 0.85 },
    { t: 3, dur: 0.2, voix: 'caisse', vel: 0.65 },
  ];
  if (mesure % 2 === 1) {
    c.push({ t: 3.5, dur: 0.12, voix: 'caisse', vel: 0.4 });
    c.push({ t: 3.75, dur: 0.12, voix: 'caisse', vel: 0.5 });
  }
  return c;
}

/** Accord majeur de victoire (fondamentale, tierce, quinte), une octave au dessus de la fondamentale du biome. */
export function accordVictoire(racine: number): number[] {
  return [racine + 12, racine + 16, racine + 19];
}

// ---- Orage : assourdissement ----------------------------------------------------------------
/** coupure du passe-bas général quand il ne fait rien (au dessus de l'audible utile) */
export const COUPURE_LIBRE = 20000;
/** coupure à pleine force d'orage : adoucit les aigus sans étouffer */
export const COUPURE_ORAGE = 2200;
/** constante de temps du fondu de la coupure, en secondes */
export const FONDU_ORAGE_S = 1.5;

/** Force d'assourdissement (0..1) selon la météo : seul l'orage compte. */
export function forceOrage(kind: string | undefined, force: number): number {
  if (kind !== 'orage') return 0;
  return Number.isFinite(force) ? Math.max(0, Math.min(1, force)) : 0;
}

/** Fréquence de coupure du passe-bas : interpolation exponentielle entre libre et orage (continue, sans saut). */
export function coupureOrage(force: number): number {
  const f = Number.isFinite(force) ? Math.max(0, Math.min(1, force)) : 0;
  return COUPURE_LIBRE * Math.pow(COUPURE_ORAGE / COUPURE_LIBRE, f);
}
