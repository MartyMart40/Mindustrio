/**
 * Couches musicales spéciales : thème des méga-bibittes, Pluie de météores, couleur des styles visuels
 * et nappe cristalline des nuits sous les aurores. Logique pure (aucun DOM, aucun WebAudio) : les voix
 * Web Audio vivent dans musiqueCouches.ts et ne font que jouer ce que ce module planifie.
 *
 * Toutes les notes sont données en temps (noires) depuis le début d'une mesure de 4 temps, et en notes MIDI
 * depuis la fondamentale du biome. Déterministe, sans hasard.
 */
import type { Style } from '../render/style';
import { notesNoctule } from './musiqueNuit';

// ---------------------------------------------------------------------------------------------
// Types communs

export type VoixCouche = 'cuivre' | 'nappe' | 'grondement' | 'etincelle' | 'cristal' | 'arpege' | 'noctule';

/** Une note de couche : t et dur en temps depuis le début de la mesure. */
export interface NoteCouche { t: number; dur: number; midi: number; vel: number; voix: VoixCouche }

const borne = (v: number, a: number, b: number): number => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a);

// ---------------------------------------------------------------------------------------------
// 1. Thème des mégas

export type MegaId = 'leviathan' | 'behemoth' | 'reine' | 'portenuee' | 'serpent' | 'kraken' | 'tempete' | 'nueemere';

/** Ordre de priorité (le plus imposant d'abord) : décide qui ouvre la rotation des thèmes. */
export const MEGAS: readonly MegaId[] = ['serpent', 'nueemere', 'tempete', 'kraken', 'behemoth', 'leviathan', 'reine', 'portenuee'];

export function estMega(t: string): t is MegaId { return (MEGAS as readonly string[]).includes(t); }

/** Les mégas vivantes parmi des types de créatures, sans doublon, dans l'ordre de priorité. */
export function megasVivantes(types: Iterable<string>): MegaId[] {
  const vus = new Set<string>();
  for (const t of types) if (estMega(t)) vus.add(t);
  return MEGAS.filter((m) => vus.has(m));
}

export interface ProfilMega {
  /** voix qui porte le motif : cuivres graves, nappe aérienne, grondement sous-marin */
  voix: 'cuivre' | 'nappe' | 'grondement';
  /** notes du motif (2 à 4) : demi-tons depuis la fondamentale du biome, avant l'octave */
  degres: number[];
  /** instant de chaque note (temps) et durée (temps) */
  temps: number[];
  durees: number[];
  /** décalage d'octaves par rapport à la fondamentale du biome */
  octave: number;
  vel: number;
  /** fanfare d'éclosion : notes (demi-tons), espacement et durée en temps */
  fanfare: { degres: number[]; pas: number; dur: number };
}

/** Un motif propre à chaque méga : 2 à 4 notes, lentes, une mesure sur deux. */
export const PROFILS_MEGA: Readonly<Record<MegaId, ProfilMega>> = {
  // Béhémoth : cuivres graves, quarte puis quinte, pas lourd
  behemoth: { voix: 'cuivre', degres: [0, 5, 7], temps: [0, 1.5, 2.5], durees: [1.4, 1, 1.4], octave: -12, vel: 0.9, fanfare: { degres: [0, 7, 12], pas: 0.5, dur: 1.2 } },
  // Léviathan : cuivres plus sombres encore, seconde mineure menaçante
  leviathan: { voix: 'cuivre', degres: [0, 1, 0, -5], temps: [0, 1, 2, 3], durees: [0.9, 0.9, 0.9, 1], octave: -12, vel: 0.8, fanfare: { degres: [0, 1, 7], pas: 0.6, dur: 1.3 } },
  // Reine-mère : nappe chorale mineure, tierce et quinte
  reine: { voix: 'nappe', degres: [0, 3, 7], temps: [0, 1.5, 3], durees: [1.8, 1.8, 1.8], octave: 0, vel: 0.75, fanfare: { degres: [0, 3, 7, 12], pas: 0.45, dur: 1.6 } },
  // Porte-nuée : nappe haute et mobile, quarte et sixte
  portenuee: { voix: 'nappe', degres: [5, 9, 12], temps: [0, 1, 2], durees: [1.6, 1.6, 1.8], octave: 0, vel: 0.65, fanfare: { degres: [5, 9, 12], pas: 0.4, dur: 1.5 } },
  // Serpent céleste : nappe aérienne, notes très lentes et ouvertes
  serpent: { voix: 'nappe', degres: [0, 7, 14], temps: [0, 2, 3], durees: [2.6, 2.4, 3], octave: 12, vel: 0.7, fanfare: { degres: [0, 7, 14, 19], pas: 0.5, dur: 2 } },
  // Reine des tempêtes : cordes graves (dents de scie sourdes) en tierce mineure et triton, un roulement de tonnerre leur répond (voir tonnerreMega)
  tempete: { voix: 'cuivre', degres: [0, 3, 6, 3], temps: [0, 1, 2, 3], durees: [1.1, 1.1, 1.1, 0.9], octave: -24, vel: 0.85, fanfare: { degres: [0, 3, 6, 12], pas: 0.35, dur: 1.6 } },
  // Nuée-mère : nappe scintillante et large, quinte puis septième majeure, comme un banc de lueurs qui s'élève
  nueemere: { voix: 'nappe', degres: [0, 7, 11, 14], temps: [0, 1, 2.2, 3], durees: [2.2, 2, 2, 2.6], octave: 12, vel: 0.68, fanfare: { degres: [0, 7, 11, 14, 19], pas: 0.4, dur: 2 } },
  // Kraken : grondement sous-marin, deux longues notes graves
  kraken: { voix: 'grondement', degres: [0, -2], temps: [0, 2], durees: [2.2, 2.2], octave: -12, vel: 0.95, fanfare: { degres: [0, -2, -7], pas: 0.7, dur: 1.8 } },
};

/** Mégas qui jouent à tour de rôle : un thème par bloc de 2 mesures. */
export const MESURES_PAR_THEME = 2;

/** La méga dont c'est le tour à cette mesure (null s'il n'y en a aucune). */
export function megaDeLaMesure(vivantes: readonly MegaId[], mesure: number): MegaId | null {
  if (vivantes.length === 0) return null;
  const bloc = Math.floor(Math.max(0, Number.isFinite(mesure) ? mesure : 0) / MESURES_PAR_THEME);
  return vivantes[bloc % vivantes.length];
}

/** Motif d'une méga : la basse lente et majestueuse, jouée une mesure sur deux (la mesure suivante respire). */
export function motifMega(mega: MegaId, racine: number, mesure: number): NoteCouche[] {
  if (Math.floor(Math.max(0, mesure)) % MESURES_PAR_THEME !== 0) return [];
  const p = PROFILS_MEGA[mega];
  return p.degres.map((d, i) => ({ t: p.temps[i], dur: p.durees[i], midi: racine + p.octave + d, vel: p.vel, voix: p.voix }));
}

/**
 * Tonnerre de la Reine des tempêtes : sur la mesure qui respire (celle où le motif se tait), un long roulement grave puis
 * un second plus sourd, joués par la voix de grondement. Vide pour les autres mégas.
 */
export function tonnerreMega(mega: MegaId, racine: number, mesure: number): NoteCouche[] {
  if (mega !== 'tempete' || Math.floor(Math.max(0, mesure)) % MESURES_PAR_THEME !== 1) return [];
  return [
    { t: 0, dur: 2.4, midi: racine - 24, vel: 0.9, voix: 'grondement' },
    { t: 2.5, dur: 1.4, midi: racine - 29, vel: 0.6, voix: 'grondement' },
  ];
}

/** Fanfare brève de l'éclosion : les notes montent en arpège serré, tenues ensemble. */
export function fanfareMega(mega: MegaId, racine: number): NoteCouche[] {
  const p = PROFILS_MEGA[mega];
  return p.fanfare.degres.map((d, i) => ({ t: i * p.fanfare.pas, dur: p.fanfare.dur, midi: racine + p.octave + d + (p.voix === 'grondement' ? 0 : 12), vel: Math.min(1, p.vel + 0.1), voix: p.voix }));
}

/** La note de l'éclipse : une quinte grave et tenue (la tonique du biome et sa quinte), très douce, qui n'a pas de rythme (jouée une fois, au début). */
export function noteEclipse(racine: number): NoteCouche[] {
  return [
    { t: 0, dur: 4, midi: racine, vel: 0.5, voix: 'nappe' },
    { t: 0.25, dur: 3.5, midi: racine + 7, vel: 0.35, voix: 'nappe' },
  ];
}

/** Niveau cible de la couche des mégas (0 sans méga). Le thème de boss le baisse pour ne pas se battre avec lui. */
export const NIVEAU_MEGAS = 0.8;
export function niveauMegas(nVivantes: number, niveauBoss = 0): number {
  if (!(nVivantes > 0)) return 0;
  return NIVEAU_MEGAS * (1 - 0.6 * borne(niveauBoss, 0, 1));
}

/** Avance un niveau vers sa cible, linéairement, avec une montée et une descente propres (secondes). */
export function avanceNiveau(courant: number, cible: number, dt: number, montee: number, descente: number): number {
  const c = borne(courant, 0, 1), t = borne(cible, 0, 1), d = Math.max(0, Number.isFinite(dt) ? dt : 0);
  if (c < t) return Math.min(t, c + d / Math.max(0.01, montee));
  if (c > t) return Math.max(t, c - d / Math.max(0.01, descente));
  return c;
}

// ---------------------------------------------------------------------------------------------
// 2. Pluie de météores

/** Durée de l'annonce (secondes), identique à celle de la simulation. */
export const ANNONCE_S = 20;
/** Durée de la retombée scintillante après la fin de la pluie (secondes). */
export const RETOMBEE_S = 14;

export type PhaseMeteores = 'aucune' | 'annonce' | 'pluie' | 'retombee';
export interface EtatMeteores { phase: PhaseMeteores; /** montée de tension 0..1 pendant l'annonce */ tension: number; /** secondes restantes de la retombée */ reste: number }
export const etatMeteoresInitial = (): EtatMeteores => ({ phase: 'aucune', tension: 0, reste: 0 });

/** Entrée de la machine : phase lue dans l'état du jeu (null : pas de pluie), secondes avant le début, et fin signalée. */
export interface EntreeMeteores { phase: 'annonce' | 'pluie' | null; avantDebut: number }

/** Tension de l'annonce : monte de 0 à 1 sur les 20 s, en courbe douce (lente au début, serrée à la fin). */
export function tensionAnnonce(avantDebut: number): number {
  const p = 1 - borne(avantDebut, 0, ANNONCE_S) / ANNONCE_S;
  return p * p * (3 - 2 * p);
}

/** Fait avancer la machine : annonce, pluie, retombée de RETOMBEE_S puis rien. */
export function avanceMeteores(e: EtatMeteores, entree: EntreeMeteores, dt: number): EtatMeteores {
  const d = Math.max(0, Number.isFinite(dt) ? dt : 0);
  if (entree.phase === 'annonce') return { phase: 'annonce', tension: tensionAnnonce(entree.avantDebut), reste: 0 };
  if (entree.phase === 'pluie') return { phase: 'pluie', tension: 1, reste: 0 };
  // plus de pluie dans l'état du jeu : la retombée commence (ou continue), même si on n'avait rien vu venir
  if (e.phase === 'pluie') return { phase: 'retombee', tension: 0, reste: RETOMBEE_S };
  if (e.phase === 'retombee') {
    const reste = e.reste - d;
    return reste > 0 ? { phase: 'retombee', tension: 0, reste } : etatMeteoresInitial();
  }
  return etatMeteoresInitial();
}

export interface NiveauxMeteores {
  /** drone de tension (montée de l'annonce, maintenu bas pendant la pluie) */
  tension: number;
  /** percussions d'impact autorisées */
  impacts: boolean;
  /** scintillement de la retombée, qui s'éteint */
  scintille: number;
}

export function niveauxMeteores(e: EtatMeteores): NiveauxMeteores {
  switch (e.phase) {
    case 'annonce': return { tension: e.tension, impacts: false, scintille: 0 };
    case 'pluie': return { tension: 0.45, impacts: true, scintille: 0 };
    case 'retombee': return { tension: 0, impacts: false, scintille: borne(e.reste / RETOMBEE_S, 0, 1) };
    default: return { tension: 0, impacts: false, scintille: 0 };
  }
}

/** Fréquence du drone de tension (Hz) : glisse de la grave vers l'aigu avec la tension. */
export function frequenceTension(racineMidi: number, tension: number): number {
  const m = racineMidi + 12 + 12 * borne(tension, 0, 1);
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Coupure du bruit de la montée (Hz) : le souffle s'ouvre avec la tension. */
export function coupureTension(tension: number): number { return 300 + 2700 * borne(tension, 0, 1); }

export interface CoupImpact { /** force 0..1 */ vel: number; /** hauteur de départ du coup (Hz) */ hauteur: number }

/**
 * Percussion d'un vrai impact : plus forte et plus grave s'il tombe près de la caméra, jamais muette.
 * `distance` en tuiles.
 */
export function coupImpact(distance: number, organes = 0): CoupImpact {
  const d = Math.max(0, Number.isFinite(distance) ? distance : 80);
  const proche = 1 - Math.min(1, d / 80);
  const vel = 0.35 + 0.5 * proche + (organes > 0 ? 0.1 : 0);
  return { vel: Math.min(1, vel), hauteur: 70 + 50 * (1 - proche) };
}

/** Écart minimal entre deux percussions d'impact (s) : une salve d'impacts ne sature rien. */
export const ECART_IMPACT_S = 0.09;

/** Gamme scintillante de la retombée (demi-tons depuis la fondamentale, deux octaves au-dessus). */
const GAMME_ETINCELLES = [0, 2, 7, 9, 14, 16];

/**
 * Notes scintillantes d'une mesure de retombée : quelques notes aiguës de plus en plus rares.
 * @param progression 0 au début de la retombée, 1 à la fin (le nombre de notes diminue)
 */
export function etincellesRetombee(racine: number, mesure: number, progression: number): NoteCouche[] {
  const p = borne(progression, 0, 1);
  const n = Math.max(1, Math.round(5 - 4 * p));
  const notes: NoteCouche[] = [];
  for (let i = 0; i < n; i++) {
    const k = (mesure * 3 + i * 5) % GAMME_ETINCELLES.length;
    notes.push({ t: (i * 4) / n + (i % 2) * 0.125, dur: 0.9, midi: racine + 24 + GAMME_ETINCELLES[k], vel: 0.7 * (1 - 0.6 * p), voix: 'etincelle' });
  }
  return notes;
}

// ---------------------------------------------------------------------------------------------
// 3. Styles visuels

export interface ProfilStyleMusique {
  id: Style;
  /** timbres des voix de couche */
  cuivre: OscillatorType;
  nappe: OscillatorType;
  /** timbre de la nappe et de la mélodie du biome (null : celui du biome) */
  nappeBiome: OscillatorType | null;
  melodieBiome: OscillatorType | null;
  /** arpège synthétique ajouté à la musique */
  arpege: boolean;
  arpegeTimbre: OscillatorType;
  /** facteur sur la réinjection de l'écho (moins d'effets en Encre) */
  echo: number;
  /** facteur sur le niveau des couches spéciales */
  niveau: number;
  /** facteur sur la coupure des filtres de couche : Néon plus brillant, Encre plus sourd */
  brillance: number;
  /** désaccord de la nappe ajouté (centièmes) : la couleur « chorus » du Néon, nulle en Encre */
  desaccord: number;
}

const PROFILS_STYLE: Readonly<Record<Style, ProfilStyleMusique>> = {
  classique: { id: 'classique', cuivre: 'sawtooth', nappe: 'sine', nappeBiome: null, melodieBiome: null, arpege: false, arpegeTimbre: 'sawtooth', echo: 1, niveau: 1, brillance: 1, desaccord: 0 },
  neon: { id: 'neon', cuivre: 'sawtooth', nappe: 'sawtooth', nappeBiome: 'sawtooth', melodieBiome: 'sawtooth', arpege: true, arpegeTimbre: 'sawtooth', echo: 1.25, niveau: 1, brillance: 1.5, desaccord: 5 },
  encre: { id: 'encre', cuivre: 'triangle', nappe: 'sine', nappeBiome: 'triangle', melodieBiome: 'sine', arpege: false, arpegeTimbre: 'triangle', echo: 0.4, niveau: 0.85, brillance: 0.7, desaccord: 0 },
};

export function profilStyleMusique(s: Style | string | undefined): ProfilStyleMusique {
  return s === 'neon' || s === 'encre' ? PROFILS_STYLE[s] : PROFILS_STYLE.classique;
}

/** Motif d'arpège du Néon : croches montantes sur la fondamentale, la quinte et l'octave, accent tournant. */
const ARPEGE_NEON = [0, 7, 12, 7, 15, 12, 7, 3];
export function arpegeStyle(style: Style | string | undefined, racine: number, mesure: number): NoteCouche[] {
  if (!profilStyleMusique(style).arpege) return [];
  const notes: NoteCouche[] = [];
  const decalage = (Math.floor(Math.max(0, mesure)) % 2) * 2;
  for (let k = 0; k < 8; k++) {
    const d = ARPEGE_NEON[(k + decalage) % ARPEGE_NEON.length];
    notes.push({ t: k * 0.5, dur: 0.35, midi: racine + 12 + d, vel: k % 4 === 0 ? 0.9 : 0.55, voix: 'arpege' });
  }
  return notes;
}

// ---------------------------------------------------------------------------------------------
// 4. Nuit sous les aurores

/** Part de la nuit (0..1) à partir de laquelle la nappe cristalline apparaît, et ciel couvert qui l'étouffe. */
export function forceCristal(biome: string, nuit: number, couvert: number): number {
  if (biome !== 'banquise') return 0;
  const n = borne((nuit - 0.5) / 0.45, 0, 1);
  const lisse = n * n * (3 - 2 * n);
  return lisse * (1 - borne(couvert, 0, 1));
}

/** Notes de la nappe cristalline : deux notes hautes, longues, qui changent toutes les deux mesures. */
const GAMME_CRISTAL = [12, 14, 19, 21, 26];
export function notesCristal(racine: number, mesure: number): NoteCouche[] {
  const m = Math.floor(Math.max(0, mesure));
  if (m % 2 !== 0) return [];
  const a = GAMME_CRISTAL[(m / 2) % GAMME_CRISTAL.length];
  const b = GAMME_CRISTAL[((m / 2) * 2 + 2) % GAMME_CRISTAL.length];
  return [
    { t: 0, dur: 4, midi: racine + 12 + a, vel: 0.6, voix: 'cristal' },
    { t: 2, dur: 4, midi: racine + 12 + b, vel: 0.45, voix: 'cristal' },
  ];
}

// ---------------------------------------------------------------------------------------------
// Choix des couches

export interface EntreeCouches {
  megas: readonly MegaId[];
  meteores: EtatMeteores;
  style: Style | string | undefined;
  biome: string;
  /** nuit 0..1 et ciel couvert 0..1 */
  nuit: number;
  couvert: number;
  mesure: number;
  /** noctules vivantes et nuit lissée 0..1 (variation nocturne) ; absents : rien */
  noctules?: number;
  nuitLisse?: number;
}

export interface Couches {
  /** la méga qui joue cette mesure */
  mega: MegaId | null;
  meteores: PhaseMeteores;
  arpege: boolean;
  cristal: number;
}

/** Quelles couches sonnent maintenant : pur, testé. */
export function choixCouches(e: EntreeCouches): Couches {
  return {
    mega: megaDeLaMesure(e.megas, e.mesure),
    meteores: e.meteores.phase,
    arpege: profilStyleMusique(e.style).arpege,
    cristal: forceCristal(e.biome, e.nuit, e.couvert),
  };
}

/** Toutes les notes à planifier pour une mesure, selon les couches (la file est triée par le temps). */
export function notesDeLaMesure(e: EntreeCouches, racine: number): NoteCouche[] {
  const c = choixCouches(e);
  const notes: NoteCouche[] = [];
  if (c.mega !== null) notes.push(...motifMega(c.mega, racine, e.mesure), ...tonnerreMega(c.mega, racine, e.mesure));
  if (c.arpege) notes.push(...arpegeStyle(e.style, racine, e.mesure));
  if (c.cristal > 0.02) notes.push(...notesCristal(racine, e.mesure));
  if ((e.noctules ?? 0) > 0 && (e.nuitLisse ?? 0) > 0.4) notes.push(...notesNoctule(racine, e.mesure, e.noctules ?? 0));
  if (c.meteores === 'retombee') notes.push(...etincellesRetombee(racine, e.mesure, 1 - borne(e.meteores.reste / RETOMBEE_S, 0, 1)));
  return notes.sort((a, b) => a.t - b.t);
}
