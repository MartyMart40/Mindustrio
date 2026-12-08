/**
 * Musique d'ambiance générée, sans fichier.
 * Deux parties : `nextBar` (pure, testable, produit la partition d'une mesure) et la classe `Musique`
 * (joue la partition en WebAudio avec des voix persistantes : aucun nœud créé par note).
 */

import { FONDU_ENTREE_S, FONDU_SORTIE_S, notesStade, planStade, type NoteStade, type PlanStade, type VoixStade } from './musiqueStade';
import type { VarianteBoss } from './musiqueBiome';
import { avanceNuit, coupureNuit, etatNuitInitial, midiBourdon, modeNocturne, niveauBourdon, niveauNoctule, tempoNuit, type EntreeNuit, type EtatNuit } from './musiqueNuit';
import { assautPermis, avanceBoss, coupureOrage, etatBossInitial, facteurAssaut, forceOrage, motifBiome, niveauBoss, profilRythme, FONDU_ORAGE_S, type EtatBoss } from './musiqueBiome';
import { CoucheBoss } from './musiqueBoss';
import { CouchesMusique } from './musiqueCouches';
import {
  avanceMeteores, avanceNiveau, coupImpact, etatMeteoresInitial, fanfareMega, noteEclipse, forceCristal, megasVivantes, niveauMegas, niveauxMeteores,
  notesDeLaMesure, profilStyleMusique, type EntreeMeteores, type EtatMeteores, type MegaId, type ProfilStyleMusique,
} from './musiqueMegas';
import { avanceIntensite, cibleIntensite, niveauCouche, rythmeAssaut, SEUIL_COUCHE, type CoupCouche } from './musiqueAssaut';

// ---- Réglages faciles à retoucher ----------------------------------------------------------
/** tempo, battements par minute (56 à 64 conseillé) */
export const TEMPO = 60;
/** fondamentale (MIDI 38 = ré 2) */
export const RACINE = 38;
/** ré dorien, en demi-tons depuis la fondamentale */
export const MODE = [0, 2, 3, 5, 7, 9, 10];
/** pentatonique mineure (incluse dans le mode) */
export const PENTA = [0, 3, 5, 7, 10];
/** gain de bus (la musique reste sous les bruitages) : 0,35 saturait le compresseur maître, 0,07 mesuré idéal mais très discret au téléphone, 0,1 en compromis */
export const GAIN_BUS = 0.1;
/** niveau de chaque voix avant le bus */
export const GAIN_BASSE = 0.32;
export const GAIN_NAPPE = 0.035;
export const GAIN_MELODIE = 0.15;
export const GAIN_PERC = 0.4;
/** niveaux de base des voix de stade (avant leur niveau relatif et le bus) */
export const GAIN_STADE: Record<VoixStade, number> = { contre: 0.1, arpege: 0.08, grave: 0.22, accent: 0.2 };
/** écho de la mélodie */
export const ECHO_DELAI = 0.33;
export const ECHO_REINJECTION = 0.3;
/** nappe : coupure du passe-bas (calme puis tendu), attaque et relâchement en secondes */
export const NAPPE_COUPURE = [600, 520, 380];
export const NAPPE_ATTAQUE = 0.4;
export const NAPPE_RELACHE = 1.5;
/** baisse pendant un jingle : fraction conservée, durée en ms */
export const DUCK_FACTEUR = 0.3;
export const DUCK_MS = 3000;
/** planification : période et horizon, en secondes */
const PERIODE_MS = 200;
const HORIZON = 0.6;

// ---- Couleurs par biome ---------------------------------------------------------------------
export type BiomeId = 'prairie' | 'marais' | 'steppe' | 'massif' | 'jungle' | 'cendres' | 'banquise' | 'volcan' | 'toxique' | 'cristal';
/** Couleur musicale d'un biome : tonalité, tempo, timbres, densité. */
export interface Couleur {
  /** fondamentale MIDI (au moins 30) */
  racine: number;
  /** mode de 7 marches, en demi-tons depuis la fondamentale */
  mode: number[];
  /** 5 notes du mode (croissantes) pour la mélodie */
  penta: number[];
  /** multiplicateur du tempo */
  tempo: number;
  /** timbre de la nappe et de la mélodie */
  nappe: OscillatorType;
  melodie: OscillatorType;
  /** désaccord des dents de la nappe, en centièmes */
  desaccord: number;
  /** niveau de la mélodie (facteur) */
  melGain: number;
  /** ajout à la probabilité de mesure de mélodie vide (négatif : plus dense) */
  vide: number;
  /** facteur sur la coupure du passe-bas de la nappe */
  coupure: number;
  /** écho de la mélodie : délai (s) et réinjection */
  echoDelai: number;
  echoReinj: number;
}

export const COULEURS: Record<BiomeId, Couleur> = {
  // ré dorien : l'ancienne couleur, inchangée
  prairie: { racine: 38, mode: [0, 2, 3, 5, 7, 9, 10], penta: [0, 3, 5, 7, 10], tempo: 1, nappe: 'sawtooth', melodie: 'triangle', desaccord: 7, melGain: 1, vide: 0, coupure: 1, echoDelai: 0.33, echoReinj: 0.3 },
  // do phrygien : lent, sourd, mélodie en sinus clairsemée
  marais: { racine: 36, mode: [0, 1, 3, 5, 7, 8, 10], penta: [0, 3, 5, 7, 8], tempo: 0.9, nappe: 'triangle', melodie: 'sine', desaccord: 9, melGain: 1.2, vide: 0.15, coupure: 0.8, echoDelai: 0.44, echoReinj: 0.36 },
  // mi phrygien dominant : chaud, un peu plus vif, dents de scie sèches
  steppe: { racine: 40, mode: [0, 1, 4, 5, 7, 8, 10], penta: [0, 1, 4, 7, 8], tempo: 1.06, nappe: 'square', melodie: 'sawtooth', desaccord: 5, melGain: 0.6, vide: 0.05, coupure: 0.9, echoDelai: 0.28, echoReinj: 0.25 },
  // fa lydien : large, froid, très lent, long écho cristallin
  massif: { racine: 41, mode: [0, 2, 4, 6, 7, 9, 11], penta: [0, 2, 4, 7, 9], tempo: 0.93, nappe: 'triangle', melodie: 'sine', desaccord: 4, melGain: 1.1, vide: 0.12, coupure: 1.5, echoDelai: 0.6, echoReinj: 0.5 },
  // sol mixolydien : vivant, dense, timbre carré doux
  jungle: { racine: 43, mode: [0, 2, 4, 5, 7, 9, 10], penta: [0, 2, 4, 7, 10], tempo: 1.1, nappe: 'sawtooth', melodie: 'square', desaccord: 11, melGain: 0.5, vide: -0.12, coupure: 1.1, echoDelai: 0.22, echoReinj: 0.28 },
  // ré dièse locrien : tendu, désaccordé, sombre
  cendres: { racine: 37, mode: [0, 1, 3, 5, 6, 8, 10], penta: [0, 1, 3, 6, 8], tempo: 0.97, nappe: 'sawtooth', melodie: 'sawtooth', desaccord: 16, melGain: 0.5, vide: 0.05, coupure: 0.7, echoDelai: 0.37, echoReinj: 0.4 },
  // la lydien augmenté : froid, aérien, cristallin ; nappe en sinus, tempo lent, long écho de clochettes de givre
  // do mineur harmonique : sombre et lourd, nappe en dents de scie étouffée, long écho grave
  volcan: { racine: 36, mode: [0, 2, 3, 5, 7, 8, 11], penta: [0, 3, 5, 7, 11], tempo: 0.9, nappe: 'sawtooth', melodie: 'square', desaccord: 13, melGain: 0.55, vide: 0.2, coupure: 0.55, echoDelai: 0.42, echoReinj: 0.42 },
  // la# mineur hongrois : gluant, tordu, nappe en triangle qui s'épaissit, mélodie carrée étouffée, écho lent qui barbote
  toxique: { racine: 34, mode: [0, 2, 3, 6, 7, 8, 11], penta: [0, 3, 6, 8, 11], tempo: 0.88, nappe: 'triangle', melodie: 'square', desaccord: 14, melGain: 0.55, vide: 0.18, coupure: 0.62, echoDelai: 0.47, echoReinj: 0.4 },
  // mi bémol mineur mélodique : voûte sonore, nappe en sinus très lente, mélodie en triangle qui tinte, long écho cristallin
  cristal: { racine: 39, mode: [0, 2, 3, 5, 7, 9, 11], penta: [0, 3, 5, 9, 11], tempo: 0.87, nappe: 'sine', melodie: 'triangle', desaccord: 5, melGain: 1.1, vide: 0.3, coupure: 1.4, echoDelai: 0.62, echoReinj: 0.55 },
  banquise: { racine: 45, mode: [0, 2, 4, 6, 8, 9, 11], penta: [0, 4, 6, 9, 11], tempo: 0.86, nappe: 'sine', melodie: 'triangle', desaccord: 3, melGain: 1.3, vide: 0.22, coupure: 1.9, echoDelai: 0.52, echoReinj: 0.5 },
};
export const BIOMES_MUSIQUE = Object.keys(COULEURS) as BiomeId[];
export function couleurDe(id: string | undefined): Couleur {
  return (id && (COULEURS as Record<string, Couleur>)[id]) || COULEURS.prairie;
}

// ---- Partie pure ----------------------------------------------------------------------------
export type Voix = 'basse' | 'nappe' | 'melodie' | 'perc';
/** t et dur en temps (noires), depuis le début de la mesure */
export interface Note { t: number; dur: number; midi: number; voix: Voix; vel: number }
export interface Etat { bar: number; accord: number; restantes: number; mel: number }
export type Rng = () => number;

/** degrés (marches du mode) de la fondamentale de chaque accord : i, IV, VII, v, III */
const ACCORDS = [0, 3, 6, 4, 2];
/** marche aléatoire pondérée entre les accords */
const TRANS = [
  [1, 3, 2, 2, 1],
  [3, 0, 2, 1, 1],
  [3, 2, 0, 1, 2],
  [3, 1, 2, 0, 2],
  [2, 2, 2, 1, 0],
];
/** probabilité d'une mesure de mélodie vide, selon le niveau de tension (0, 1, 2) */
const MEL_VIDE = [0.4, 0.33, 0.2];

export function etatInitial(): Etat { return { bar: 0, accord: -1, restantes: 0, mel: 2 }; }

/** Générateur à graine (mulberry32). */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 calme, 1 assaut imminent, 2 assaut en cours */
export function niveauTension(t: number): 0 | 1 | 2 {
  return t < 0.2 ? 0 : t < 0.7 ? 1 : 2;
}

export function semis(deg: number, mode: number[] = MODE): number {
  const o = Math.floor(deg / 7);
  return mode[deg - o * 7] + 12 * o;
}

function pick(rng: Rng, w: number[]): number {
  let s = 0;
  for (const x of w) s += x;
  let r = rng() * s;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
  return w.length - 1;
}

export function nextBar(etat: Etat, tension: number, rng: Rng, biome: string = 'prairie', nuit = 0): { notes: Note[]; etat: Etat } {
  const col = couleurDe(biome);
  const RACINE = col.racine;
  const modeJouer = modeNocturne(col.mode, nuit);
  const sm = (d: number): number => semis(d, modeJouer);
  const PENTA = col.penta;
  const lvl = niveauTension(Number.isFinite(tension) ? tension : 0);
  const notes: Note[] = [];
  let { accord, restantes } = etat;
  let nouveau = false;
  if (restantes <= 0) {
    accord = accord < 0 ? 0 : pick(rng, TRANS[accord]);
    restantes = 2;
    nouveau = true;
  }
  const rootDeg = ACCORDS[accord];
  // basse : fondamentale ou quinte de l'accord, ramenée dans le grave
  let bassRoot = RACINE + sm(rootDeg);
  if (bassRoot > RACINE + 7) bassRoot -= 12;
  const quinte = bassRoot + (sm(rootDeg + 4) - sm(rootDeg));
  if (lvl === 0) {
    if (rng() < 0.4) {
      notes.push({ t: 0, dur: 2, midi: bassRoot, voix: 'basse', vel: 0.9 });
      notes.push({ t: 2, dur: 2, midi: quinte, voix: 'basse', vel: 0.7 });
    } else {
      notes.push({ t: 0, dur: 4, midi: bassRoot, voix: 'basse', vel: 0.9 });
    }
  } else if (lvl === 1) {
    const m = [bassRoot, bassRoot, quinte, bassRoot];
    m.forEach((midi, i) => notes.push({ t: i, dur: 0.9, midi, voix: 'basse', vel: i === 0 ? 0.95 : 0.7 }));
  } else {
    const m = [bassRoot, bassRoot, quinte, bassRoot, bassRoot, bassRoot, quinte, bassRoot];
    m.forEach((midi, i) => notes.push({ t: i / 2, dur: 0.45, midi, voix: 'basse', vel: i % 2 === 0 ? 0.95 : 0.65 }));
    for (let i = 0; i < 4; i++) notes.push({ t: i, dur: 0.15, midi: RACINE, voix: 'perc', vel: i === 0 ? 0.95 : 0.6 });
  }
  // nappe : un accord toutes les 2 mesures (dur 8 temps), plus grave et plus sombre sous tension
  if (nouveau) {
    const base = lvl === 2 ? RACINE : RACINE + 12;
    const deux = lvl === 0 && rng() < 0.5;
    const degs = deux ? [rootDeg, rootDeg + 4] : [rootDeg, rootDeg + 2, rootDeg + 4];
    for (const d of degs) notes.push({ t: 0, dur: 8, midi: base + sm(d), voix: 'nappe', vel: 0.8 });
  }
  // mélodie clairsemée, pentatonique, avec des silences
  let mel = etat.mel;
  if (rng() >= Math.max(0, Math.min(0.8, MEL_VIDE[lvl] + col.vide))) {
    const haut = lvl === 2 ? 5 : 7;
    const base = lvl === 2 ? RACINE + 12 : RACINE + 24;
    const n = lvl === 0 ? 1 + Math.floor(rng() * 2) : lvl === 1 ? 1 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 2);
    const pas = lvl === 2 ? 0.5 : lvl === 1 ? 1 : 1;
    const nSlots = Math.floor(4 / pas);
    const slots: number[] = [];
    while (slots.length < n) {
      const s = Math.floor(rng() * nSlots) * pas;
      if (!slots.includes(s)) slots.push(s);
    }
    slots.sort((a, b) => a - b);
    const prefere = lvl === 0 ? 2 : lvl === 1 ? 1.5 : 0.75;
    slots.forEach((t, i) => {
      const fin = i + 1 < slots.length ? slots[i + 1] : 4;
      const pasK = [-2, -1, -1, 1, 1, 2][pick(rng, [1, 2, 2, 2, 2, 1])];
      mel = Math.max(0, Math.min(haut, mel + pasK));
      const midi = base + PENTA[mel % 5] + 12 * Math.floor(mel / 5);
      notes.push({ t, dur: Math.max(0.25, Math.min(prefere, fin - t)), midi, voix: 'melodie', vel: 0.6 + rng() * 0.35 });
    });
  }
  notes.sort((a, b) => a.t - b.t);
  return { notes, etat: { bar: etat.bar + 1, accord, restantes: restantes - 1, mel } };
}

// ---- Partie jouée ---------------------------------------------------------------------------
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
const FLOOR = 0.0001;
/** les enveloppes finissent juste avant la note suivante : pas de chevauchement, même quand le tempo glisse (l’ordre des événements Web Audio ne doit jamais s’inverser) */
const FIN_NOTE = 0.995;

/** `beat` : durée d'un temps au moment de la planification (le tempo glisse la nuit : une note garde la durée prévue, sans chevauchement) */
interface Pending { at: number; note: Note; chord?: number[]; beat: number }
interface PendingStade { at: number; note: NoteStade; beat: number }
interface PendingCouche { at: number; coup: CoupCouche; beat: number }

export class Musique {
  /** nombre de nœuds créés (voix persistantes), pour les essais */
  readonly nodes: number;
  readonly analyser: AnalyserNode | null = null;
  private bus: GainNode;
  /** passe-bas général entre le bus et la sortie : s'abaisse pendant un orage */
  private tempete: BiquadFilterNode;
  private pf: BiquadFilterNode;
  private orage = 0;
  // thème de boss : machine à états pure + couche créée seulement pendant le thème
  private etatBoss: EtatBoss = etatBossInitial();
  private bossPresent = false;
  private bossVariante: VarianteBoss = 'marche';
  private bossChute = false;
  private boss: CoucheBoss | null = null;
  private dernierBoss = 0;
  // couches spéciales : mégas, météores, style, aurores (voix créées à la demande, libérées après un long silence)
  private couches: CouchesMusique | null = null;
  private megas: MegaId[] = [];
  private niveauMega = 0;
  private fanfareJusqua = 0;
  private entreeMet: EntreeMeteores = { phase: null, avantDebut: 0 };
  private etatMet: EtatMeteores = etatMeteoresInitial();
  private profil: ProfilStyleMusique = profilStyleMusique('classique');
  private nuit = 0;
  private entreeNuit: EntreeNuit = { nuit: false, noctules: 0, eclipse: false };
  private etatNuit: EtatNuit = etatNuitInitial();
  private dernierNuit = 0;
  private nuitF: BiquadFilterNode;
  private couvert = 0;
  private mesureSpeciale = 0;
  private dernierSpecial = 0;
  private level = 0;
  private ducked = false;
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private queue: Pending[] = [];
  private nextBarAt = 0;
  private padFresh = true;
  private etat: Etat = etatInitial();
  private tension = 0;
  private rng: Rng;
  private biome: BiomeId = 'prairie';
  private col: Couleur = COULEURS.prairie;
  private beat = 60 / TEMPO;
  private echo: DelayNode;
  private echoFb: GainNode;
  // voix
  private padOsc: OscillatorNode[] = [];
  private padGain: GainNode;
  private padFilter: BiquadFilterNode;
  private bassF: OscillatorNode[] = [];
  private bassEnv: GainNode;
  private melOsc: OscillatorNode;
  private melEnv: GainNode;
  private percEnv: GainNode;
  // couche d'assaut : basse pulsée et toms, avec son propre gain pour le fondu
  private coucheGain: GainNode;
  private coucheOsc: OscillatorNode;
  private coucheEnv: GainNode;
  private tomOsc: OscillatorNode;
  private tomEnv: GainNode;
  private queueCouche: PendingCouche[] = [];
  private intensite = 0;
  private assaut = false;
  private dernierTick = 0;
  private mesureCouche = 0;
  // voix de stade : une voix persistante par couche, avec un gain de fondu et une enveloppe par note
  private stade = 1;
  private plan: PlanStade = planStade(1);
  private stFondu: Record<VoixStade, GainNode>;
  private stEnv: Record<VoixStade, GainNode>;
  private stOsc: Record<VoixStade, OscillatorNode>;
  private queueStade: PendingStade[] = [];
  private mesureStade = 0;

  constructor(private ctx: AudioContext, dest: AudioNode, probe: boolean) {
    this.rng = makeRng((Date.now() ^ 0x5bd1e995) >>> 0);
    let n = 0;
    const bus = ctx.createGain(); n++;
    bus.gain.value = FLOOR;
    const tempete = ctx.createBiquadFilter(); n++;
    tempete.type = 'lowpass'; tempete.frequency.value = coupureOrage(0); tempete.Q.value = 0.707;
    // passe-bas de la nuit : grand ouvert le jour (transparent), se ferme en quelques secondes la nuit
    const nuitF = ctx.createBiquadFilter(); n++;
    nuitF.type = 'lowpass'; nuitF.frequency.value = coupureNuit(0); nuitF.Q.value = 0.5;
    this.nuitF = nuitF;
    bus.connect(nuitF); nuitF.connect(tempete); tempete.connect(dest);
    this.tempete = tempete;
    this.bus = bus;
    if (probe) { const an = ctx.createAnalyser(); an.fftSize = 2048; bus.connect(an); this.analyser = an; n++; }
    // nappe : 3 notes x 2 dents de scie désaccordées, un seul passe-bas, un seul gain
    this.padFilter = ctx.createBiquadFilter(); n++;
    this.padFilter.type = 'lowpass'; this.padFilter.frequency.value = NAPPE_COUPURE[0]; this.padFilter.Q.value = 0.6;
    this.padGain = ctx.createGain(); n++;
    this.padGain.gain.value = FLOOR;
    this.padFilter.connect(this.padGain); this.padGain.connect(bus);
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(); n++;
      o.type = 'sawtooth'; o.detune.value = i % 2 === 0 ? -7 : 7; o.frequency.value = 146.8;
      o.connect(this.padFilter); o.start();
      this.padOsc.push(o);
    }
    // basse : sinus + triangle une octave au-dessus à faible niveau, monophonique
    this.bassEnv = ctx.createGain(); n++;
    this.bassEnv.gain.value = FLOOR;
    this.bassEnv.connect(bus);
    const tri = ctx.createGain(); n++;
    tri.gain.value = 0.25; tri.connect(this.bassEnv);
    for (const [type, dest2] of [['sine', this.bassEnv], ['triangle', tri]] as const) {
      const o = ctx.createOscillator(); n++;
      o.type = type; o.frequency.value = 73; o.connect(dest2); o.start();
      this.bassF.push(o);
    }
    // mélodie : triangle avec un écho créé une seule fois
    this.melOsc = ctx.createOscillator(); n++;
    this.melOsc.type = 'triangle'; this.melOsc.frequency.value = 440;
    this.melEnv = ctx.createGain(); n++;
    this.melEnv.gain.value = FLOOR;
    this.melOsc.connect(this.melEnv); this.melOsc.start();
    this.melEnv.connect(bus);
    const delay = ctx.createDelay(1); n++;
    this.echo = delay;
    delay.delayTime.value = ECHO_DELAI;
    const fb = ctx.createGain(); n++;
    fb.gain.value = ECHO_REINJECTION;
    this.echoFb = fb;
    const wet = ctx.createGain(); n++;
    wet.gain.value = 0.5;
    this.melEnv.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(bus);
    // percussion sourde : bruit en boucle filtré, enveloppe par coup
    const len = Math.floor(ctx.sampleRate * 1);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 987654;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    const src = ctx.createBufferSource(); n++;
    src.buffer = buf; src.loop = true;
    const pf = ctx.createBiquadFilter(); n++;
    pf.type = 'lowpass'; pf.frequency.value = 160; pf.Q.value = 1.2;
    this.pf = pf;
    this.percEnv = ctx.createGain(); n++;
    this.percEnv.gain.value = FLOOR;
    src.connect(pf); pf.connect(this.percEnv); this.percEnv.connect(bus); src.start();
    // couche d'assaut, créée une seule fois : branchée sur le bus, donc soumise au volume Musique
    this.coucheGain = ctx.createGain(); n++;
    this.coucheGain.gain.value = FLOOR;
    this.coucheGain.connect(bus);
    this.coucheEnv = ctx.createGain(); n++;
    this.coucheEnv.gain.value = FLOOR;
    this.coucheEnv.connect(this.coucheGain);
    this.coucheOsc = ctx.createOscillator(); n++;
    this.coucheOsc.type = 'sine'; this.coucheOsc.frequency.value = 36;
    this.coucheOsc.connect(this.coucheEnv); this.coucheOsc.start();
    this.tomEnv = ctx.createGain(); n++;
    this.tomEnv.gain.value = FLOOR;
    this.tomEnv.connect(this.coucheGain);
    this.tomOsc = ctx.createOscillator(); n++;
    this.tomOsc.type = 'triangle'; this.tomOsc.frequency.value = 90;
    this.tomOsc.connect(this.tomEnv); this.tomOsc.start();
    // voix de stade, créées une seule fois et branchées sur le bus (volume et coupure du son respectés)
    const types: Record<VoixStade, OscillatorType> = { contre: 'sine', arpege: 'triangle', grave: 'sine', accent: 'triangle' };
    const fondu = {} as Record<VoixStade, GainNode>;
    const env = {} as Record<VoixStade, GainNode>;
    const osc = {} as Record<VoixStade, OscillatorNode>;
    for (const v of ['contre', 'arpege', 'grave', 'accent'] as VoixStade[]) {
      const f = ctx.createGain(); n++;
      f.gain.value = FLOOR; f.connect(bus);
      const e = ctx.createGain(); n++;
      e.gain.value = FLOOR; e.connect(f);
      const o = ctx.createOscillator(); n++;
      o.type = types[v]; o.frequency.value = 110; o.connect(e); o.start();
      fondu[v] = f; env[v] = e; osc[v] = o;
    }
    this.stFondu = fondu; this.stEnv = env; this.stOsc = osc;
    this.nodes = n;
  }

  /** durée d'un temps : tempo du biome, du stade, ralenti par la nuit lissée */
  private beatCourant(plan: PlanStade = this.plan, col: Couleur = this.col): number {
    return 60 / (TEMPO * col.tempo * plan.tempo * tempoNuit(this.etatNuit.nuit));
  }

  /** variation nocturne : la nuit (noctule.ts, éclipse comprise), le nombre de noctules et l'éclipse ; les effets glissent en plusieurs secondes */
  setNocturne(nuit: boolean, noctules: number, eclipse: boolean): void {
    this.entreeNuit = { nuit, noctules: Number.isFinite(noctules) ? Math.max(0, Math.floor(noctules)) : 0, eclipse };
  }

  /** niveaux lissés de la nuit et de l'éclipse (0..1), pour les essais */
  get nuitLissee(): EtatNuit { return this.etatNuit; }

  /** fait avancer la nuit lissée, règle le passe-bas et le tempo (appelé à chaque tic, avant la planification) */
  private majNuit(now: number): void {
    const dt = this.dernierNuit > 0 ? Math.min(1, Math.max(0, now - this.dernierNuit)) : 0;
    this.dernierNuit = now;
    this.etatNuit = avanceNuit(this.etatNuit, this.entreeNuit, dt);
    this.beat = this.beatCourant();
    try { this.nuitF.frequency.setTargetAtTime(coupureNuit(this.etatNuit.nuit), now, 1.2); } catch { /* rien */ }
  }

  /** stade de la colonie : les voix s'ajoutent en fondu, le tempo monte très légèrement */
  setStade(stade: number): void {
    const plan = planStade(stade);
    this.stade = stade;
    this.plan = plan;
    this.beat = this.beatCourant(plan);
    try {
      const now = this.ctx.currentTime;
      for (const v of ['contre', 'arpege', 'grave', 'accent'] as VoixStade[]) {
        const cible = plan[v] > 0 ? GAIN_STADE[v] * plan[v] : FLOOR;
        this.stFondu[v].gain.setTargetAtTime(Math.max(FLOOR, cible), now, plan[v] > 0 ? FONDU_ENTREE_S : FONDU_SORTIE_S);
      }
    } catch { /* rien */ }
  }

  /** niveaux relatifs actuels des voix de stade, pour les essais */
  get planCourant(): PlanStade { return this.plan; }

  /** Active ou coupe la couche d'intensité d'un assaut (fondu d'entrée et de sortie, volume Musique via le bus). */
  setAssaut(on: boolean): void { this.assaut = on; }

  /** Un boss humain est en jeu (vrai) ou non : le thème martial remplace la couche d'assaut en fondu. */
  setBoss(present: boolean, variante: VarianteBoss = 'marche'): void { this.bossPresent = present; if (present) this.bossVariante = variante; }

  /** Le boss vient de tomber : accord de victoire puis retour à la musique normale en fondu. */
  bossVictoire(): void { this.bossChute = true; }

  /** Types des créatures vivantes (seules les mégas comptent) : le thème des mégas sonne tant qu'une vit. */
  setMegas(types: Iterable<string>): void { this.megas = megasVivantes(types); }

  /** Fanfare brève à l'éclosion d'une méga (sans effet si la musique est à l'arrêt). */
  fanfare(creature: string): void {
    if (!this.timer || !this.ctx || this.ctx.state !== 'running') return;
    if (!(megasVivantes([creature]).length)) return;
    const now = this.ctx.currentTime;
    this.fanfareJusqua = now + 6;
    this.assureCouches();
    this.couches?.jouerDes(fanfareMega(creature as MegaId, this.col.racine), now + 0.05, this.beat);
  }

  /** Début d'une éclipse : une seule note grave et douce (sans effet si la musique est à l'arrêt). */
  eclipse(): void {
    if (!this.timer || !this.ctx || this.ctx.state !== 'running') return;
    this.assureCouches();
    this.couches?.jouerDes(noteEclipse(this.col.racine), this.ctx.currentTime + 0.1, this.beat);
  }

  /** Pluie de météores : phase lue dans l'état du jeu (null : aucune pluie) et secondes avant le début. */
  setMeteores(phase: 'annonce' | 'pluie' | null, avantDebut: number): void { this.entreeMet = { phase, avantDebut }; }

  /** Un vrai impact de météore : percussion immédiate, plus forte s'il tombe près de la caméra (distance en tuiles). */
  impactMeteore(distance: number, organes = 0): void {
    if (!this.timer || !this.ctx || this.ctx.state !== 'running') return;
    if (this.etatMet.phase !== 'pluie' && this.entreeMet.phase !== 'pluie') return;
    this.assureCouches();
    this.couches?.impact(coupImpact(distance, organes), this.ctx.currentTime);
  }

  /** Style visuel (lecture seule de la préférence) : couleur synthétique en Néon, sobre et acoustique en Encre. */
  setStyle(style: string | undefined): void {
    const p = profilStyleMusique(style);
    if (p.id === this.profil.id) return;
    this.profil = p;
    this.appliqueStyle();
    try { this.couches?.applique(p); } catch { /* rien */ }
  }

  /** Nuit (0..1) et ciel couvert (0..1) : la nappe cristalline des aurores de la banquise. */
  setCiel(nuit: number, couvert: number): void { this.nuit = nuit; this.couvert = couvert; }

  /** couches spéciales vivantes, pour les essais */
  get noeudsCouches(): number { return this.couches?.nodes ?? 0; }

  /** phase courante des météores, pour les essais */
  get phaseMeteores(): EtatMeteores { return this.etatMet; }

  /** phase courante du thème de boss, pour les essais */
  get phaseBoss(): EtatBoss { return this.etatBoss; }

  /** nœuds de la couche de boss actuellement vivants, pour les essais */
  get noeudsBoss(): number { return this.boss?.nodes ?? 0; }

  /** Météo : la musique s'assourdit pendant un orage (passe-bas général, fondu), rien pour les autres météos. */
  setOrage(kind: string | undefined, force: number): void {
    this.orage = forceOrage(kind, force);
    try { this.tempete.frequency.setTargetAtTime(coupureOrage(this.orage), this.ctx.currentTime, FONDU_ORAGE_S); } catch { /* rien */ }
  }

  /** niveau courant de l'intensité de la couche (0..1), pour les essais */
  get intensiteCouche(): number { return this.intensite; }

  /** niveau du bus (0 coupe tout) */
  setLevel(v: number): void { this.level = Math.max(0, v); this.applyLevel(); }

  private applyLevel(): void {
    const g = this.level * (this.ducked ? DUCK_FACTEUR : 1);
    try { this.bus.gain.setTargetAtTime(Math.max(FLOOR, g), this.ctx.currentTime, this.ducked ? 0.08 : 0.15); } catch { /* rien */ }
  }

  /** baisse la musique 3 s pour laisser passer un jingle */
  duck(): void {
    this.ducked = true; this.applyLevel();
    if (this.duckTimer) clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => { this.ducked = false; this.duckTimer = null; this.applyLevel(); }, DUCK_MS);
  }

  setTension(t: number): void {
    this.tension = t;
    this.applyCutoff(1.2);
  }

  private applyCutoff(tc: number): void {
    try { this.padFilter.frequency.setTargetAtTime(NAPPE_COUPURE[niveauTension(this.tension)] * this.col.coupure, this.ctx.currentTime, tc); } catch { /* rien */ }
  }

  get biomeCourant(): BiomeId { return this.biome; }

  /** change de couleur musicale (tonalité, tempo, timbres) et repart sur une mesure propre */
  setBiome(id: string): void {
    const b: BiomeId = (BIOMES_MUSIQUE as string[]).includes(id) ? (id as BiomeId) : 'prairie';
    if (b === this.biome) return;
    this.biome = b;
    const c = this.col = COULEURS[b];
    this.beat = this.beatCourant(this.plan, c);
    try {
      for (let i = 0; i < this.padOsc.length; i++) {
        const o = this.padOsc[i];
        o.type = c.nappe; o.detune.value = (i % 2 === 0 ? -1 : 1) * c.desaccord;
      }
      this.melOsc.type = c.melodie;
      this.echo.delayTime.value = c.echoDelai;
      this.echoFb.gain.value = c.echoReinj;
      this.appliqueStyle();
      const pr = profilRythme(b), now = this.ctx.currentTime;
      this.pf.frequency.setTargetAtTime(pr.freq, now, 0.3);
      this.pf.Q.setTargetAtTime(pr.q, now, 0.3);
    } catch { /* rien */ }
    this.applyCutoff(0.5);
    this.etat = etatInitial();
    if (this.timer) this.resync();
  }

  get running(): boolean { return this.timer !== null; }

  /** couleur du style sur les voix du biome : timbres de la nappe et de la mélodie, désaccord, quantité d'écho */
  private appliqueStyle(): void {
    const p = this.profil, c = this.col;
    try {
      for (let i = 0; i < this.padOsc.length; i++) {
        const o = this.padOsc[i];
        o.type = p.nappeBiome ?? c.nappe;
        o.detune.value = (i % 2 === 0 ? -1 : 1) * (c.desaccord + p.desaccord);
      }
      this.melOsc.type = p.melodieBiome ?? c.melodie;
      this.echoFb.gain.value = Math.min(0.55, c.echoReinj * p.echo);
    } catch { /* rien */ }
  }

  start(): void {
    if (this.timer) return;
    this.resync();
    this.timer = setInterval(() => this.tick(), PERIODE_MS);
    this.tick();
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.queue.length = 0;
    this.queueCouche.length = 0;
    this.queueStade.length = 0;
    this.dernierTick = 0;
    try {
      const now = this.ctx.currentTime;
      this.boss?.vide(now);
      this.couches?.vide(now);
      for (const g of [this.bassEnv, this.melEnv, this.percEnv, this.coucheEnv, this.tomEnv, ...Object.values(this.stEnv)]) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(FLOOR, now, 0.05); }
      this.coucheGain.gain.cancelScheduledValues(now); this.coucheGain.gain.setTargetAtTime(FLOOR, now, 0.1);
      this.padGain.gain.cancelScheduledValues(now);
      this.padGain.gain.setTargetAtTime(FLOOR, now, NAPPE_RELACHE / 3);
    } catch { /* rien */ }
    this.padFresh = true;
  }

  /** repart proprement sur une nouvelle mesure, sans notes en retard */
  resync(): void {
    this.queue.length = 0;
    this.queueCouche.length = 0;
    this.queueStade.length = 0;
    this.dernierTick = 0;
    try {
      const now = this.ctx.currentTime;
      this.boss?.vide(now);
      this.couches?.vide(now);
      for (const g of [this.bassEnv, this.melEnv, this.percEnv, this.coucheEnv, this.tomEnv, ...Object.values(this.stEnv)]) { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(FLOOR, now); }
      this.padGain.gain.cancelScheduledValues(now);
      this.padGain.gain.setValueAtTime(FLOOR, now);
      this.nextBarAt = now + 0.15;
    } catch { this.nextBarAt = 0; }
    this.padFresh = true;
    this.etat = { ...this.etat, restantes: 0 };
  }

  private tick(): void {
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // notes restées en retard (onglet gelé) : on les jette
    while (this.queue.length && this.queue[0].at < now - 0.25) this.queue.shift();
    if (this.nextBarAt < now - 0.05) { this.queue.length = 0; this.nextBarAt = now + 0.1; this.padFresh = true; this.etat = { ...this.etat, restantes: 0 }; }
    while (this.nextBarAt < now + HORIZON) {
      const r = nextBar(this.etat, this.tension, this.rng, this.biome, this.etatNuit.nuit);
      this.etat = r.etat;
      const accord = r.notes.filter((x) => x.voix === 'nappe');
      for (const note of r.notes) {
        if (note.voix === 'nappe') continue;
        this.queue.push({ at: this.nextBarAt + note.t * this.beat, note, beat: this.beat });
      }
      if (accord.length) this.queue.push({ at: this.nextBarAt, note: accord[0], chord: accord.map((x) => x.midi), beat: this.beat });
      const bossActif = this.etatBoss.phase !== 'absent';
      for (const c of motifBiome(this.biome, r.etat.bar, niveauTension(this.tension), bossActif)) {
        this.queue.push({ at: this.nextBarAt + c.t * this.beat, note: { t: c.t, dur: c.dur, midi: 0, voix: 'perc', vel: c.vel }, beat: this.beat });
      }
      this.planifieCouche(this.nextBarAt);
      if (this.boss) this.boss.planifie(this.nextBarAt, this.beat, this.col.racine);
      this.planifieStade(this.nextBarAt, r.etat.accord);
      this.planifieSpeciales(this.nextBarAt);
      this.nextBarAt += 4 * this.beat;
    }
    this.majNuit(now);
    this.majBoss(now);
    this.majSpeciales(now);
    this.couches?.joue(now, now + HORIZON);
    this.majCouche(now);
    this.boss?.joue(now, now + HORIZON, this.beat);
    this.queueCouche.sort((a, b) => a.at - b.at);
    while (this.queueCouche.length && this.queueCouche[0].at < now - 0.25) this.queueCouche.shift();
    while (this.queueCouche.length && this.queueCouche[0].at < now + HORIZON) {
      const p = this.queueCouche.shift()!;
      this.jouerCoup(p.coup, Math.max(p.at, now), p.beat);
    }
    this.queueStade.sort((a, b) => a.at - b.at);
    while (this.queueStade.length && this.queueStade[0].at < now - 0.25) this.queueStade.shift();
    while (this.queueStade.length && this.queueStade[0].at < now + HORIZON) {
      const p = this.queueStade.shift()!;
      this.jouerStade(p.note, Math.max(p.at, now), p.beat);
    }
    this.queue.sort((a, b) => a.at - b.at);
    while (this.queue.length && this.queue[0].at < now + HORIZON) {
      const p = this.queue.shift()!;
      if (p.chord) this.playPad(p.chord, Math.max(p.at, now), p.note.vel);
      else this.play(p.note, Math.max(p.at, now), p.beat);
    }
  }

  /** fait avancer l'intensité vers sa cible et règle le gain de la couche (fondu) */
  private majCouche(now: number): void {
    const dt = this.dernierTick > 0 ? Math.min(1, Math.max(0, now - this.dernierTick)) : 0;
    this.dernierTick = now;
    const permis = assautPermis(this.etatBoss.phase);
    this.intensite = avanceIntensite(this.intensite, cibleIntensite(this.assaut && permis ? 'assaut' : 'calme'), dt);
    try { this.coucheGain.gain.setTargetAtTime(Math.max(FLOOR, niveauCouche(this.intensite) * facteurAssaut(this.etatBoss.niveau)), now, 0.25); } catch { /* rien */ }
  }

  /** vrai si une couche spéciale a quelque chose à faire (sinon ses voix sont libérées après un long silence) */
  private besoinSpecial(now: number): boolean {
    return this.megas.length > 0 || now < this.fanfareJusqua || this.etatMet.phase !== 'aucune' || this.entreeMet.phase !== null
      || this.profil.arpege || forceCristal(this.biome, this.nuit, this.couvert) > 0.02
      || (this.entreeNuit.noctules > 0 && this.etatNuit.nuit > 0.02) || this.etatNuit.eclipse > 0.01 || (this.entreeNuit.eclipse && this.etatNuit.eclipse < 1);
  }

  private assureCouches(): void {
    if (this.couches) return;
    try { this.couches = new CouchesMusique(this.ctx, this.bus, this.profil); } catch { this.couches = null; }
  }

  /** met en file les notes des couches spéciales pour la mesure qui commence à `debut` */
  private planifieSpeciales(debut: number): void {
    const now = this.ctx.currentTime;
    if (!this.couches && this.besoinSpecial(now)) this.assureCouches();
    const c = this.couches;
    if (!c) return;
    const m = this.mesureSpeciale++;
    c.planifie(notesDeLaMesure({ megas: this.megas, meteores: this.etatMet, style: this.profil.id, biome: this.biome, nuit: this.nuit, couvert: this.couvert, mesure: m, noctules: this.entreeNuit.noctules, nuitLisse: this.etatNuit.nuit }, this.col.racine), debut, this.beat);
  }

  /** machines à états et niveaux des couches spéciales (quelques fois par seconde) */
  private majSpeciales(now: number): void {
    const dt = this.dernierSpecial > 0 ? Math.min(1, Math.max(0, now - this.dernierSpecial)) : 0;
    this.dernierSpecial = now;
    this.etatMet = avanceMeteores(this.etatMet, this.entreeMet, dt);
    const fanfare = now < this.fanfareJusqua;
    const cible = Math.max(niveauMegas(this.megas.length, this.etatBoss.niveau), fanfare ? 0.6 : 0);
    this.niveauMega = avanceNiveau(this.niveauMega, cible, dt, 3, 5);
    if (!this.couches) { if (this.besoinSpecial(now)) this.assureCouches(); if (!this.couches) return; }
    const c = this.couches, p = this.profil, met = niveauxMeteores(this.etatMet);
    const cristal = forceCristal(this.biome, this.nuit, this.couvert);
    c.regle({
      megas: this.niveauMega * p.niveau,
      meteores: this.etatMet.phase !== 'aucune' ? p.niveau : 0,
      style: p.arpege ? 1 : 0,
      cristal: cristal * p.niveau,
      noctule: niveauNoctule(this.etatNuit.nuit, this.entreeNuit.noctules) * p.niveau,
      bourdon: niveauBourdon(this.etatNuit.eclipse),
    }, now);
    c.bourdon(midiBourdon(this.col.racine), now);
    c.tension(met.tension, this.col.racine, now);
    const actif = this.besoinSpecial(now) || c.occupee || this.niveauMega > 0.01;
    c.repos = actif ? 0 : c.repos + dt;
    if (c.repos > 15) { c.libere(); this.couches = null; }
  }

  /** thème de boss : machine à états, création et libération de la couche, accord de victoire */
  private majBoss(now: number): void {
    const dt = this.dernierBoss > 0 ? Math.min(1, Math.max(0, now - this.dernierBoss)) : 0;
    this.dernierBoss = now;
    const avant = this.etatBoss.phase;
    const chute = this.bossChute;
    this.bossChute = false;
    this.etatBoss = avanceBoss(this.etatBoss, this.bossPresent, chute, dt);
    const phase = this.etatBoss.phase;
    if (phase !== 'absent' && !this.boss) {
      try { this.boss = new CoucheBoss(this.ctx, this.bus); this.boss.regle(0, now); } catch { this.boss = null; }
    }
    if (this.boss) {
      this.boss.variante = this.bossVariante;
      if (phase === 'victoire' && avant !== 'victoire') this.boss.victoire(now + 0.05, this.col.racine, this.etatBoss.reste);
      this.boss.regle(niveauBoss(this.etatBoss.niveau), now);
      if (phase === 'absent') { this.boss.libere(); this.boss = null; }
    }
  }

  /** met en file les coups de la couche pour la mesure qui commence à `debut` (rien si éteinte) */
  private planifieCouche(debut: number): void {
    if (this.intensite < SEUIL_COUCHE && !this.assaut) { this.mesureCouche = 0; return; }
    const coups = rythmeAssaut(Math.max(this.intensite, this.assaut ? 0.1 : 0), this.col.racine, this.mesureCouche++);
    for (const coup of coups) this.queueCouche.push({ at: debut + coup.t * this.beat, coup, beat: this.beat });
  }

  /** met en file les notes des voix de stade pour la mesure qui commence à `debut` */
  private planifieStade(debut: number, accord: number): void {
    if (this.plan.contre <= 0) return;
    const deg = ACCORDS[Math.max(0, accord)] ?? 0;
    for (const note of notesStade(this.stade, this.col.racine, modeNocturne(this.col.mode, this.etatNuit.nuit), deg, this.mesureStade++)) this.queueStade.push({ at: debut + note.t * this.beat, note, beat: this.beat });
  }

  private jouerStade(n: NoteStade, T: number, beat: number = this.beat): void {
    const dur = n.dur * beat;
    try {
      const e = this.stEnv[n.voix].gain, o = this.stOsc[n.voix];
      if (n.voix === 'accent') {
        o.frequency.setValueAtTime(hz(n.midi) * 1.5, T);
        o.frequency.exponentialRampToValueAtTime(hz(n.midi), T + 0.06);
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(n.vel, T + 0.005);
        e.exponentialRampToValueAtTime(FLOOR, T + dur * FIN_NOTE);
      } else if (n.voix === 'grave') {
        o.frequency.setTargetAtTime(hz(n.midi), T, 0.2);
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(n.vel, T + dur * 0.35);
        e.linearRampToValueAtTime(FLOOR, T + dur * 0.98);
      } else {
        o.frequency.setValueAtTime(hz(n.midi), T);
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(n.vel, T + 0.02);
        e.exponentialRampToValueAtTime(FLOOR, T + dur * FIN_NOTE);
      }
    } catch { /* rien */ }
  }

  private jouerCoup(c: CoupCouche, T: number, beat: number = this.beat): void {
    const dur = c.dur * beat;
    try {
      if (c.voix === 'pulse') {
        const e = this.coucheEnv.gain;
        this.coucheOsc.frequency.setValueAtTime(hz(c.midi), T);
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(c.vel, T + 0.015);
        e.exponentialRampToValueAtTime(FLOOR, T + dur * FIN_NOTE);
      } else {
        const e = this.tomEnv.gain;
        this.tomOsc.frequency.setValueAtTime(hz(c.midi) * 1.5, T);
        this.tomOsc.frequency.exponentialRampToValueAtTime(hz(c.midi), T + 0.08);
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(c.vel * 0.6, T + 0.006);
        e.exponentialRampToValueAtTime(FLOOR, T + dur * FIN_NOTE);
      }
    } catch { /* rien */ }
  }

  private play(n: Note, T: number, beat: number = this.beat): void {
    const dur = n.dur * beat;
    try {
      switch (n.voix) {
        case 'basse': {
          const f = hz(n.midi), g = GAIN_BASSE * n.vel, e = this.bassEnv.gain;
          this.bassF[0].frequency.setValueAtTime(f, T);
          this.bassF[1].frequency.setValueAtTime(f * 2, T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.03);
          e.linearRampToValueAtTime(g * 0.8, T + dur * 0.6);
          e.linearRampToValueAtTime(FLOOR, T + dur * 0.98);
          break;
        }
        case 'melodie': {
          const g = GAIN_MELODIE * this.col.melGain * n.vel, e = this.melEnv.gain;
          this.melOsc.frequency.setValueAtTime(hz(n.midi), T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.02);
          e.exponentialRampToValueAtTime(FLOOR, T + dur * FIN_NOTE);
          break;
        }
        case 'perc': {
          const g = GAIN_PERC * n.vel, e = this.percEnv.gain;
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.004);
          e.exponentialRampToValueAtTime(FLOOR, T + dur * FIN_NOTE);
          break;
        }
        case 'nappe': break; // jouée par accord (voir playPad)
      }
    } catch { /* rien */ }
  }

  /** un accord : 3 voix (la troisième double la première à l'octave si l'accord n'a que 2 notes) */
  private playPad(midis: number[], T: number, vel: number): void {
    try {
      const ms = midis.length >= 3 ? midis : [midis[0], midis[1] ?? midis[0], midis[0] + 12];
      for (let i = 0; i < 3; i++) {
        const f = hz(ms[i]);
        for (const o of [this.padOsc[i * 2], this.padOsc[i * 2 + 1]]) {
          if (this.padFresh) o.frequency.setValueAtTime(f, T);
          else o.frequency.setTargetAtTime(f, T, 0.3);
        }
      }
      this.padGain.gain.setTargetAtTime(GAIN_NAPPE * vel, T, NAPPE_ATTAQUE);
      this.padFresh = false;
    } catch { /* rien */ }
  }
}
