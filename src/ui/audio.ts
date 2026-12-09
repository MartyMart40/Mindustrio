/**
 * Sons synthétisés en WebAudio, sans aucun fichier.
 * Le contexte audio n'est créé qu'après un premier geste du joueur (unlock).
 */
import { couvertMeteo } from '../render/ambianceCielMath';
import { GAIN_BUS as GAIN_BUS_DEFAUT, Musique } from './musique';
import { Ambiance } from './ambiance';
import { VoixBibittes } from './voixBibittes';
import { MoteursZeppelin, niveauMoteurs } from './moteursZeppelin';
import { hauteurStridulation, type Famille, type Visibles } from './voixBibittesMath';
import { peutAnnoncer } from './ambianceMath';
import type { MeteoId } from '../sim/types';
import { armeVibrations, vibre } from './vibre';
import { PARTS_TONNERRE, PIC_TONNERRE, SONS_ALERTE, echelleSfx } from './mixage';
import {
  COUPURE_MAX, LimiteurCategories, MAX_NOEUDS, Variateur, attenuationMonde, attenuationZoom, canardAmbiance, categorieDe,
  distanceEstimee, ecouteDe, estSonDeMonde, regrouper, ZOOM_REF, type Cadre, type Demande, type Groupe,
} from './bruitages';
import { Bruiteur } from './bruitagesSynth';
import { CHAINE_ABSORBE, jouerRecette } from './bruitagesRecettes';
import { NappeSpatiale, niveauNappe } from './nappeSpatiale';
import { AntiRafale, LimiteurParSon, courbeEcretage } from './niveauxSfx';
import { delaiTonnerre, niveauTonnerre } from './ambianceMath';
import { CLE_AMBIANCE, CLE_MUSIQUE, CLE_VOLUME, ecrireMuet, ecrireVolume, lireMuet, lireVolume, volumeValide } from './volumes';

export { getVibrations, peutVibrer, setVibrations } from './vibre';

export type SfxName =
  | 'pousse' | 'organe' | 'retire' | 'absorbe' | 'tir' | 'tirHumain' | 'acide' | 'mort'
  | 'assaut' | 'repousse' | 'cerveau' | 'evolution' | 'stade' | 'defaite' | 'refus' | 'famine' | 'croissance' | 'jonction' | 'essaim' | 'bastion' | 'forteresse' | 'conquete' | 'ui' | 'pose' | 'alerte' | 'gain' | 'explosion' | 'site' | 'debarque' | 'conseil' | 'coupe' | 'avantPoste' | 'adaptation' | 'mega' | 'surgit' | 'bombe' | 'nuee' | 'boss' | 'bossChute' | 'bossPas' | 'bossCanon' | 'arbre' | 'chute' | 'impact' | 'serpent'
  | 'criRampant' | 'criVolant' | 'rugissement' | 'stridule' | 'ruche' | 'dard'
  // noctule (chauve-souris du Perchoir) : cris aigus du réveil de l’essaim, froissement d’ailes, petit cri d’éblouissement, éclosion
  | 'noctuleReveil' | 'noctuleAiles' | 'noctuleEbloui' | 'noctuleEclot'
  // escadrille : bourdonnement aigu de la libellule irisée, sifflement de chute et « ploc » acide de la bombe du scarabée
  | 'libelluleBourdon' | 'bombeChute' | 'bombePloc'
  // carte galactique : souffle de la comète de spores entre deux planètes
  | 'comete'
  // éclipse : grondement très grave et lent, quand le jour s'éteint
  | 'eclipse'
  // Kraken des lacs : grondement sous-marin (éveil, remontée) et claquement de tentacule (saisie, fouet)
  | 'krakenGronde' | 'krakenClaque' | 'tempeteEclair' | 'tempeteVent'
  // Arche volante : battement d'ailes grave et lent, souffle de l'envol
  | 'archeAiles' | 'archeEnvol'
  // Zeppelin-forteresse : sifflement des bombes qui annoncent le tapis, détonation sourde d'une bombe
  | 'zepSiffle' | 'zepBombe'
  // Rouleau-forge : sifflet de la soupape qui s'ouvre
  | 'rouleauSifflet'
  // Gyrodyne-faucheur : klaxon de l'alerte de passe, rafale de mitraillage, battement des rotors
  | 'gyroAlerte' | 'gyroRafale' | 'gyroRotor'
  // Moissonneuse-trancheuse : ronflement de la scie, coupe d'un tentacule, sifflement de la surchauffe
  | 'moissonScie' | 'moissonCoupe' | 'moissonSurchauffe'
  // Tour-phare : ronronnement du projecteur, extinction de la lanterne qui surchauffe, éclatement de la lanterne
  | 'phareBourdon' | 'phareExtinction' | 'phareLanterne'
  // Pompe-vampire : plantation (coup sourd et sifflement), aspiration (gargouillis de succion), cuve qui éclate
  | 'pompePlante' | 'pompeAspire' | 'pompeRend'
  // Régie-antenne : l'antenne se replie (extinction de l'onde), l'antenne éclate
  | 'regieRepli' | 'regieAntenne'
  // signatures d'arrivée des boss d'épreuve (courtes, sous le grondement générique du boss)
  | 'arriveRouleau' | 'arriveGyro' | 'arriveMoisson' | 'arrivePhare' | 'arrivePompe' | 'arriveRegie' | 'arrivePortique' | 'arriveExcav'
  // Excavatrice-pilleuse : la roue descend et mord (grincement et gravats), la roue se bourre (grincement qui cale, deux coups de klaxon grave)
  | 'excavCreuse' | 'excavBourrage'
  // Portique-largueur : bip d'avertissement des anneaux, impact des conteneurs ; Tour-phare : trait du faisceau
  | 'portiqueBip' | 'portiqueImpact' | 'phareFaisceau'
  // lance-ciel : « fwoump » grave et sec du tir d'une grappe d'épines
  | 'fwoump'
  // lance-flammes humain : souffle de flamme qui rugit et crépite
  | 'flamme'
  // brouilleur humain : grésillement discret de l'antenne qui brouille les phéromones
  | 'brouille'
  // fusée éclairante humaine : sifflement qui monte au tir, « pop » sec à l'éclatement
  | 'fuseeSiffle' | 'fuseePop'
  // fanal (lumière-leurre de la colonie) : note claire qui monte quand il s'allume, souffle qui retombe quand il s'éteint
  | 'fanalAllume' | 'fanalEteint'
  // interface : panneau qui s'ouvre ou se ferme, outil pris en main, validation
  | 'uiOuvre' | 'uiFerme' | 'uiOutil' | 'uiValide';

const VOLUME_KEY = CLE_VOLUME;
const MUSIC_KEY = CLE_MUSIQUE;
const AMBIANCE_KEY = CLE_AMBIANCE;
const stockage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
/** couches (sources) en cours au-delà desquelles les sons non prioritaires sont refusés (les annonces d'ambiance un peu avant) */
const MAX_COUCHES = 22;
/** part d'un son comptée par le limiteur de catégorie (ms) : sa queue ne bloque pas les suivants */
const DUREE_COMPTEE_MS = 600;
const ALERTES = new Set<string>(SONS_ALERTE);
/** sons dont un groupe simultané s'enrichit de couches (courts et fréquents) */
const RICHES = new Set<SfxName>(['tir', 'tirHumain', 'mort', 'acide', 'explosion', 'dard', 'fwoump', 'stridule', 'criRampant', 'criVolant', 'noctuleEbloui', 'bombe', 'bombePloc', 'zepBombe', 'surgit']);
/** intervalle minimal (ms) entre deux sons du même nom */
export const GAP_SFX: Record<SfxName, number> = {
  pousse: 70, organe: 120, retire: 120, absorbe: 260, tir: 75, tirHumain: 95, acide: 200, mort: 110,
  assaut: 3000, repousse: 3000, cerveau: 700, evolution: 300, stade: 1000, defaite: 4000, refus: 250, famine: 6000, croissance: 1500, jonction: 400, essaim: 3000, bastion: 1500, forteresse: 3000, conquete: 3000,
  ui: 60, pose: 120, alerte: 3000, gain: 400, explosion: 120, site: 1200, debarque: 2500, conseil: 4000, coupe: 1200, avantPoste: 2000, adaptation: 1500, mega: 4000, surgit: 160, bombe: 110, nuee: 900,
  boss: 6000, bossChute: 6000, bossPas: 700, bossCanon: 1500, arbre: 8000, chute: 4000, impact: 4000, serpent: 2500,
  criRampant: 450, criVolant: 450, rugissement: 1500, stridule: 260, ruche: 2000, dard: 220,
  libelluleBourdon: 900, bombeChute: 300, bombePloc: 150,
  noctuleReveil: 3500, noctuleAiles: 1600, noctuleEbloui: 320, noctuleEclot: 700,
  krakenGronde: 3500, krakenClaque: 220, tempeteEclair: 420, tempeteVent: 1800,
  archeAiles: 2200, archeEnvol: 6000,
  zepSiffle: 1200, zepBombe: 90, rouleauSifflet: 3000, gyroAlerte: 1800, gyroRafale: 1500, gyroRotor: 800, moissonScie: 700, moissonCoupe: 250, moissonSurchauffe: 2500, phareBourdon: 900, phareExtinction: 1800, phareLanterne: 600, pompePlante: 2500, pompeAspire: 900, pompeRend: 800, regieRepli: 2500, regieAntenne: 800,
  arriveRouleau: 6000, arriveGyro: 6000, arriveMoisson: 6000, arrivePhare: 6000, arrivePompe: 6000, arriveRegie: 6000, arrivePortique: 6000, portiqueBip: 2500, portiqueImpact: 700, phareFaisceau: 700, arriveExcav: 6000, excavCreuse: 2500, excavBourrage: 2500,
  fwoump: 130, flamme: 240, brouille: 1800, fuseeSiffle: 900, fuseePop: 900, fanalAllume: 1400, fanalEteint: 1400,
  comete: 3000, eclipse: 8000,
  uiOuvre: 90, uiFerme: 90, uiOutil: 70, uiValide: 150,
};
/** sons qui passent même quand toutes les voix sont prises */
const PRIORITY = new Set<SfxName>(['assaut', 'defaite', 'stade', 'evolution', 'cerveau', 'famine', 'croissance', 'essaim', 'bastion', 'forteresse', 'conquete', 'alerte', 'site', 'debarque', 'adaptation', 'mega', 'boss', 'bossChute', 'arbre', 'chute', 'impact', 'serpent', 'krakenGronde']);

type Ctor = typeof AudioContext;

/** motifs de vibration par son (rien pour les sons trop fréquents : pousse, absorbe, tir, mort) */
const HAPTIC: Partial<Record<SfxName, number | number[]>> = {
  organe: 10, pose: 10, retire: 8, refus: [12, 40, 12], jonction: [8, 30, 8], cerveau: 25,
  assaut: [30, 60, 30, 60, 60], stade: [15, 40, 15, 40, 40], evolution: 15, bastion: 40,
  forteresse: [20, 30, 60], conquete: [20, 40, 20, 40, 20, 40, 80], defaite: 120,
  croissance: [10, 30, 20, 30, 40], explosion: 20, site: [15, 40, 30], debarque: [20, 40, 20],
  coupe: [25, 30, 25], avantPoste: [15, 40, 30], adaptation: [10, 30, 20], mega: [40, 50, 80, 50, 120], bombe: 25,
  boss: [60, 40, 60, 40, 140], bossChute: [40, 30, 40, 30, 40, 30, 160], bossPas: 18, bossCanon: 30, arbre: [30, 40, 50, 40, 90, 40, 140], impact: [80, 30, 120],
};
/** sons qui baissent la musique le temps de passer */
const JINGLES = new Set<SfxName>(['conquete', 'defaite', 'stade', 'essaim']);

let musicVol = lireVolume(stockage(), MUSIC_KEY, 0.6);
let ambVol = lireVolume(stockage(), AMBIANCE_KEY, 0.4);
let courant: Sfx | null = null;

export function getAmbianceVolume(): number { return ambVol; }
/** réglage Ambiance 0..1 (bruit de fond du biome) */
export function setAmbianceVolume(v: number): void {
  ambVol = volumeValide(v, ambVol);
  ecrireVolume(stockage(), AMBIANCE_KEY, ambVol);
  if (courant) { courant.unlock(); courant.refreshMusic(); }
}

export function getMusicVolume(): number { return musicVol; }
/** réglage Musique 0..1 (0 arrête la planification) */
export function setMusicVolume(v: number): void {
  musicVol = volumeValide(v, musicVol);
  ecrireVolume(stockage(), MUSIC_KEY, musicVol);
  if (courant) { courant.unlock(); courant.refreshMusic(); }
}

export class Sfx {
  muted = false;
  /** volume général 0..1 */
  volume = 0.7;
  private amb: { gain: GainNode; filter: BiquadFilterNode; lfo: OscillatorNode; high: GainNode } | null = null;
  private tension = 0;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  /** moteur des bruitages ponctuels (bus par catégorie, réverbération partagée) */
  private b: Bruiteur | null = null;
  /** bus de l'ambiance (biome, essaim, nappes) : un creux léger pendant les alertes */
  private ambBus: GainNode | null = null;
  private variateur = new Variateur();
  private limiteur = new LimiteurCategories();
  private parSon = new LimiteurParSon();
  /** anti-rafale des sons d'ambiance déclenchés directement (vapeur, cristal, lave, tonnerre) */
  private rafale = new AntiRafale();
  private file: Demande[] = [];
  private videPrevu = false;
  private cadre: Cadre = { x: 0, y: 0, w: 1000, h: 600, zoom: ZOOM_REF };
  private compteurs = { demandes: 0, joues: 0, regroupes: 0, refusIntervalle: 0, refusCategorie: 0, refusNoeuds: 0 };
  /** couches (sources) des bruitages en cours */
  private get voices(): number { return this.b ? this.b.couches : 0; }
  private last = new Map<SfxName, number>();
  private dead = false;
  private comp: DynamicsCompressorNode | null = null;
  private music: Musique | null = null;
  private stade = 1;
  private decor: Ambiance | null = null;
  /** couche continue des bibittes à l'écran (bourdon, pattes, ronron) : suit le curseur Ambiance */
  private essaim: VoixBibittes | null = null;
  /** ronflement des moteurs du Zeppelin : créé seulement quand l'un d'eux est assez près */
  private moteurs: MoteursZeppelin | null = null;
  /** nappe spatiale de la carte galactique : n'existe que tant que la carte est à l'écran */
  private nappe: NappeSpatiale | null = null;
  private nappeVoulue = false;
  private visibles: Visibles = { volants: 0, rampants: 0, megas: 0 };
  private hauteurStrid = 3300;
  private biome = 'prairie';
  private suspended = false;
  private musicOn = false;
  /** facteur de mixage du son en cours de synthèse (voir mixage.ts) */
  private echelle = 1;
  private lastAbsorbe = -1e9;
  private lastAnnonce = -1e9;
  private chaine = 0;

  constructor() {
    this.muted = lireMuet(stockage());
    this.volume = lireVolume(stockage(), VOLUME_KEY, this.volume);
    courant = this;
  }

  /** À appeler depuis un clic ou une touche : crée ou réveille le contexte audio. */
  unlock(): void {
    armeVibrations();
    if (this.dead) return;
    try {
      if (!this.ctx) {
        const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
        const C = w.AudioContext || w.webkitAudioContext;
        if (!C) { this.dead = true; return; }
        const ctx = new C();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 6;
        comp.attack.value = 0.004; comp.release.value = 0.18;
        const out = ctx.createGain();
        out.gain.value = this.level();
        // écrêtage doux en dernier : même au pire empilement, la sortie ne sature jamais (±1)
        const secu = ctx.createWaveShaper();
        secu.curve = courbeEcretage(); secu.oversample = '2x';
        out.connect(comp); comp.connect(secu); secu.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 2);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let seed = 12345;
        for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
        this.ctx = ctx; this.out = out; this.noiseBuf = buf; this.comp = comp;
        const ambBus = ctx.createGain();
        ambBus.connect(out);
        this.ambBus = ambBus;
        try { this.b = new Bruiteur(ctx, out, buf); } catch { this.b = null; }
        try {
          const probe = (window as unknown as { __voracineProbe?: boolean }).__voracineProbe === true;
          this.music = new Musique(ctx, comp, probe);
          this.music.setBiome(this.biome);
          this.music.setTension(this.tension);
          this.music.setStade(this.stade);
          (window as unknown as { __voracineAudio?: unknown }).__voracineAudio = { ctx, music: this.music, analyser: this.music.analyser, sfx: this };
          ctx.addEventListener('statechange', () => { if (ctx.state === 'running' && this.musicOn) this.music?.resync(); });
        } catch { this.music = null; }
        try { this.decor = new Ambiance(ctx, ambBus); this.decor.setBiome(this.biome); } catch { this.decor = null; }
        try { this.essaim = new VoixBibittes(ctx, ambBus); this.essaim.setVisibles(this.visibles); } catch { this.essaim = null; }
        this.startAmbience();
      }
      if (this.ctx.state === 'suspended' && !this.suspended) void this.ctx.resume().catch(() => { /* rien */ });
      this.refreshMusic();
    } catch { this.dead = true; this.ctx = null; }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    ecrireMuet(stockage(), m);
    if (this.out && this.ctx) {
      try { this.out.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.02); } catch { /* rien */ }
    }
    this.refreshMusic();
  }

  /** Applique les réglages de musique (muet, volume, suspension) : démarre ou arrête la planification. */
  refreshMusic(): void {
    try { this.decor?.setLevel(this.muted || this.suspended ? 0 : ambVol); } catch { /* rien */ }
    try { this.essaim?.setLevel(this.muted || this.suspended ? 0 : ambVol); } catch { /* rien */ }
    if (this.nappeVoulue || this.nappe !== null) this.setNappeSpatiale(this.nappeVoulue);
    const m = this.music;
    if (!m || !this.ctx) return;
    const on = !this.muted && !this.suspended && musicVol > 0.001;
    this.musicOn = on;
    m.setLevel(this.muted ? 0 : GAIN_BUS_DEFAUT * (musicVol / 0.6));
    if (on) m.start(); else m.stop();
    this.applyAmbience();
  }

  /** niveau de la nappe grave : baissée de moitié quand la musique joue */
  private ambTarget(): number { return (0.012 + this.tension * 0.007) * (this.musicOn ? 0.5 : 1); }

  private applyAmbience(): void {
    if (!this.amb || !this.ctx) return;
    try { this.amb.gain.gain.setTargetAtTime(this.ambTarget(), this.ctx.currentTime, 0.8); } catch { /* rien */ }
  }

  private level(): number { return this.muted ? 0 : 0.6 * this.volume; }

  setVolume(v: number): void {
    this.volume = volumeValide(v, this.volume);
    ecrireVolume(stockage(), VOLUME_KEY, this.volume);
    if (this.out && this.ctx) {
      try { this.out.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.03); } catch { /* rien */ }
    }
  }

  /** Nappe grave et discrète, qui tourne en continu : deux graves désaccordés et une quinte filtrée. */
  private startAmbience(): void {
    const ctx = this.ctx, out = this.ambBus ?? this.out;
    if (!ctx || !out || this.amb) return;
    try {
      const gain = ctx.createGain(); gain.gain.value = 0.0001;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 170; filter.Q.value = 0.7;
      const high = ctx.createGain(); high.gain.value = 0;
      for (const [type, freq, dest] of [['sine', 55, filter], ['sine', 55.7, filter], ['triangle', 82.4, filter], ['sawtooth', 110.6, high]] as const) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
        o.connect(dest); o.start();
      }
      high.connect(filter);
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.13;
      const depth = ctx.createGain(); depth.gain.value = 0.018;
      lfo.connect(depth); depth.connect(gain.gain); lfo.start();
      filter.connect(gain); gain.connect(out);
      gain.gain.setTargetAtTime(this.ambTarget(), ctx.currentTime, 2.5);
      this.amb = { gain, filter, lfo, high };
    } catch { this.amb = null; }
  }

  /** biome de la planète courante : couleur de la musique et décor sonore */
  setBiome(id: string): void {
    if (id === this.biome) return;
    this.biome = id;
    try { this.music?.setBiome(id); this.decor?.setBiome(id); } catch { /* rien */ }
  }

  /** météo (genre et force 0..1 du fondu) et nuit (0..1) : couches de l'ambiance, quelques fois par seconde */
  setEtat(kind: MeteoId | undefined, force: number, nuit: number, jourNuit: boolean): void {
    try { this.decor?.setEtat(kind, force, nuit, jourNuit); } catch { /* rien */ }
    try { this.music?.setOrage(kind, force); } catch { /* rien */ }
    try { this.music?.setCiel(nuit, couvertMeteo(kind, force)); } catch { /* rien */ }
  }

  /** mégas vivantes (types des créatures) : le thème des mégas sonne tant qu'une vit */
  setMegas(types: Iterable<string>): void {
    try { this.music?.setMegas(types); } catch { /* rien */ }
  }

  /** fanfare brève à l'éclosion d'une méga */
  fanfareMega(creature: string): void {
    try { this.music?.fanfare(creature); } catch { /* rien */ }
  }

  /** variation nocturne de la musique : nuit (éclipse comprise), noctules vivantes, éclipse en cours ; sans effet si la musique est coupée */
  setNocturne(nuit: boolean, noctules: number, eclipse: boolean): void {
    try { this.music?.setNocturne(nuit, noctules, eclipse); } catch { /* rien */ }
  }

  /** éclipse : une note grave et discrète de la musique, quand le jour s'éteint */
  eclipseNote(): void {
    try { this.music?.eclipse(); } catch { /* rien */ }
  }

  /** Pluie de météores : phase de l'état du jeu (null : aucune) et secondes avant le début de la pluie */
  setMeteores(phase: 'annonce' | 'pluie' | null, avantDebut: number): void {
    try { this.music?.setMeteores(phase, avantDebut); } catch { /* rien */ }
  }

  /** percussion d'un vrai impact de météore (distance à la caméra en tuiles) */
  impactMeteore(distance: number, organes = 0): void {
    try { this.music?.impactMeteore(distance, organes); } catch { /* rien */ }
  }

  /** style visuel courant (lecture seule de la préférence) : couleur de la musique */
  setStyleMusique(style: string | undefined): void {
    try { this.music?.setStyle(style); } catch { /* rien */ }
  }

  /** bibittes visibles à l'écran (volants, rampants, méga) : pilote la couche essaim, quelques fois par seconde */
  setBibittes(v: Visibles): void {
    this.visibles = v;
    try { this.essaim?.setVisibles(v); } catch { /* rien */ }
  }

  /** stridulation d'une bibitte qui meurt : plus aiguë pour les volants (limitée par l'intervalle du son) */
  stridule(f: Famille, vol = 1, pan = 0): void {
    const h = hauteurStridulation(f);
    if (h === null) return;
    this.hauteurStrid = h;
    this.play('stridule', vol, pan);
  }

  /**
   * Zeppelin-forteresse : distance (tuiles) du plus proche à la vue, ou null s'il n'y en a pas. Le ronflement des moteurs
   * s'amplifie à l'approche ; les nœuds ne vivent que le temps de sa présence.
   */
  setZeppelin(dist: number | null): void {
    try {
      const niv = this.muted || this.suspended ? 0 : niveauMoteurs(dist);
      if (niv <= 0.001) {
        if (this.moteurs !== null) { this.moteurs.dispose(); this.moteurs = null; }
        return;
      }
      if (!this.ctx || !this.out || this.ctx.state !== 'running') return;
      if (this.moteurs === null) this.moteurs = new MoteursZeppelin(this.ctx, this.ambBus ?? this.out);
      this.moteurs.regle(niv, Math.max(0.35, ambVol / 0.4), this.ctx.currentTime);
    } catch { /* rien */ }
  }

  /**
   * Carte galactique à l'écran ou non : la nappe spatiale s'installe en fondu et s'éteint à la fermeture. À rappeler
   * sans crainte (par exemple après un changement de volume) : rien ne se crée deux fois.
   */
  setNappeSpatiale(on: boolean): void {
    this.nappeVoulue = on;
    try {
      const niv = on ? niveauNappe(ambVol, this.muted || this.suspended) : 0;
      if (niv <= 0) {
        if (this.nappe !== null) { this.nappe.dispose(); this.nappe = null; }
        return;
      }
      if (!this.ctx || !this.out || this.ctx.state !== 'running') return;
      if (this.nappe === null) this.nappe = new NappeSpatiale(this.ctx, this.ambBus ?? this.out, this.noiseBuf);
      this.nappe.regle(niv, this.ctx.currentTime);
    } catch { /* rien */ }
  }

  /** libère la couche essaim (arrêt des oscillateurs) */
  arreterEssaim(): void {
    try { this.essaim?.dispose(); } catch { /* rien */ }
    this.essaim = null;
  }

  /** thème de boss : vrai tant qu'un boss humain est en jeu (la couche martiale remplace la couche d'assaut) */
  setBoss(present: boolean, variante: 'marche' | 'zeppelin' = 'marche'): void {
    try { this.music?.setBoss(present, variante); } catch { /* rien */ }
  }

  /** chute du boss : accord de victoire, puis retour à la musique normale en fondu */
  bossVictoire(): void {
    try { this.music?.bossVictoire(); } catch { /* rien */ }
  }

  /** gains courants de l'ambiance (lecture seule, pour les essais) */
  get gainsAmbiance(): unknown { return this.decor?.gains ?? null; }

  /** petit signal à l'annonce d'un épisode météo : discret, jamais répété à moins de ECART_ANNONCE_MS */
  annonceMeteo(kind: MeteoId): void {
    try {
      if (this.muted || this.suspended || !this.ctx || !this.out || ambVol <= 0.01) return;
      if (this.ctx.state !== 'running') return;
      const now = performance.now();
      if (!peutAnnoncer(now, this.lastAnnonce)) return;
      if (this.voices >= MAX_COUCHES - 4) return;
      this.lastAnnonce = now;
      const v = 0.05 * ambVol;
      if (kind === 'poussiere') {
        this.noise('bandpass', 500, 1500, 1.4, v * 1.6, 0, 1.2);
        this.tone('sine', 330, 300, 0.9, v * 0.8, 0.1);
      } else if (kind === 'blizzard') {
        this.noise('bandpass', 900, 2600, 1.2, v * 1.6, 0, 1.4);
        this.tone('sine', 1320, 1180, 0.8, v * 0.5, 0.1);
        this.tone('sine', 990, 880, 1.0, v * 0.4, 0.4);
      } else if (kind === 'eruption') {
        this.tone('sine', 58, 36, 2.4, v * 2.6);
        this.tone('sine', 43, 32, 2.8, v * 1.6, 0.3);
        this.noise('lowpass', 280, 80, 2.0, v * 1.6, 0.1);
      } else if (kind === 'miasmes') {
        this.tone('sine', 150, 90, 0.5, v * 1.2);
        this.tone('sine', 190, 110, 0.45, v * 0.9, 0.3);
        this.noise('lowpass', 260, 140, 1.4, v * 1.0, 0.1);
      } else if (kind === 'orage') {
        this.tone('sine', 70, 48, 1.8, v * 2);
        this.noise('lowpass', 500, 120, 1.6, v * 1.4, 0.15);
      } else if (kind === 'cendres') {
        this.tone('sine', 110, 85, 1.5, v * 1.8);
        this.noise('lowpass', 300, 150, 1.2, v * 1.2, 0.1);
      } else {
        this.tone('sine', 880, 760, 0.35, v * 0.9);
        this.tone('sine', 660, 570, 0.5, v * 0.7, 0.28);
        this.noise('highpass', 3000, 4500, 1.0, v, 0.1, 0.6);
      }
    } catch { /* rien */ }
  }

  /** Jet d'une fumerolle à `dist` tuiles de la caméra : un sifflement de vapeur qui s'éteint (rien au-delà de 40 tuiles). */
  vapeur(dist: number): void {
    try {
      if (this.muted || this.suspended || !this.ctx || !this.out || ambVol <= 0.01) return;
      if (this.ctx.state !== 'running' || this.voices >= MAX_COUCHES - 4 || dist > 40) return;
      if (!this.rafale.permet('vapeur', performance.now())) return;
      const v = 0.07 * ambVol * Math.max(0.1, 1 - dist / 40);
      this.noise('highpass', 2600, 1400, 0.9, v, 0, 0.8);
      this.noise('bandpass', 900, 500, 1.0, v * 0.7, 0.05, 0.6);
    } catch { /* rien */ }
  }

  /** Éclat d'une grappe de cristal à `dist` tuiles de la caméra : un tintement clair et une résonance qui s'éteint (rien au-delà de 40 tuiles). */
  eclatCristal(dist: number): void {
    try {
      if (this.muted || this.suspended || !this.ctx || !this.out || ambVol <= 0.01) return;
      if (this.ctx.state !== 'running' || this.voices >= MAX_COUCHES - 4 || dist > 40) return;
      if (!this.rafale.permet('eclatCristal', performance.now())) return;
      const v = 0.09 * ambVol * Math.max(0.1, 1 - dist / 40);
      this.tone('sine', 1320, 1180, 0.9, v);
      this.tone('sine', 1980, 1760, 0.7, v * 0.6, 0.02);
      this.tone('triangle', 2640, 2400, 0.5, v * 0.3, 0.04);
    } catch { /* rien */ }
  }

  /** Impact d'une bombe de lave à `dist` tuiles de la caméra : un choc grave et un éclaboussement de roche. */
  bombeLave(dist: number): void {
    try {
      if (this.muted || this.suspended || !this.ctx || !this.out || ambVol <= 0.01) return;
      if (this.ctx.state !== 'running' || this.voices >= MAX_COUCHES - 4) return;
      if (!this.rafale.permet('bombeLave', performance.now())) return;
      const n = niveauTonnerre(dist);
      const v = 0.16 * ambVol * n;
      this.echelle = echelleSfx('tonnerre');
      this.tone('sine', 74, 34, 1.1, 0.5 * v);
      this.noise('lowpass', 700, 120, 0.9, 0.4 * v, 0.02, 0.6);
      if (dist < 22) this.noise('bandpass', 1800, 400, 0.3, 0.2 * v, 0, 0.7);
      this.echelle = 1;
    } catch { this.echelle = 1; }
  }

  /**
   * Tonnerre d'un éclair tombé à `dist` tuiles de la caméra : roulement décalé selon la distance, plus sourd au loin.
   * Suit le curseur Ambiance (muet à 0), reste sous l'alerte d'assaut (voir mixage.ts).
   */
  tonnerre(dist: number): void {
    try {
      if (this.muted || this.suspended || !this.ctx || !this.out || ambVol <= 0.01) return;
      if (this.ctx.state !== 'running' || this.voices >= MAX_COUCHES - 4) return;
      if (!this.rafale.permet('tonnerre', performance.now())) return;
      const d = delaiTonnerre(dist), n = niveauTonnerre(dist);
      const v = PIC_TONNERRE * ambVol * n;
      const [grave, roule, craque] = PARTS_TONNERRE;
      this.echelle = echelleSfx('tonnerre');
      this.tone('sine', 64, 36, 2.6, grave * v, d + 0.05);
      this.noise('lowpass', 800, 90, 2.2, roule * v, d, 0.7);
      this.noise('lowpass', 300, 60, 3.4, roule * 0.5 * v, d + 0.8, 0.7);
      if (dist < 22) this.noise('bandpass', 2400, 350, 0.22, craque * v, d, 0.8);
      this.echelle = 1;
    } catch { this.echelle = 1; }
  }

  /** 0 : calme. 1 : assaut en cours, la nappe se tend (plus aiguë, plus rapide). */
  setTension(t: number): void {
    const v = Math.max(0, Math.min(1, t));
    if (Math.abs(v - this.tension) < 0.02) return;
    this.tension = v;
    this.music?.setTension(v);
    if (!this.amb || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      this.amb.filter.frequency.setTargetAtTime(170 + v * 520, now, 1.2);
      this.amb.lfo.frequency.setTargetAtTime(0.13 + v * 1.9, now, 1.2);
      this.amb.high.gain.setTargetAtTime(v * 0.22, now, 1.2);
      this.amb.gain.gain.setTargetAtTime(this.ambTarget(), now, 1.2);
    } catch { /* rien */ }
  }

  /** Stade de la colonie : la musique s'enrichit d'une voix par stade (le jingle du passage est déjà le bruitage « stade »). */
  setStade(stade: number): void {
    if (stade === this.stade) return;
    this.stade = stade;
    try { this.music?.setStade(stade); } catch { /* rien */ }
  }

  /** Couche d'intensité de la musique : vrai pendant un assaut (fondu d'entrée et de sortie côté Musique). */
  setAssaut(on: boolean): void {
    try { this.music?.setAssaut(on); } catch { /* rien */ }
  }

  /** Suspend ou reprend tout le son (application en arrière-plan). */
  setSuspended(s: boolean): void {
    this.suspended = s;
    if (!this.ctx) return;
    try { if (s) void this.ctx.suspend(); else void this.ctx.resume(); } catch { /* rien */ }
    this.refreshMusic();
  }

  /** Couche hors d'un son ouvert (météo, tonnerre, vapeur) : elle va droit au bus d'ambiance des bruitages. */
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    const b = this.b;
    if (!b) return;
    b.echelle = this.echelle;
    b.ton(type, f0, f1, dur, vol, delay);
    b.echelle = 1;
  }

  private noise(kind: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0, q = 1): void {
    const b = this.b;
    if (!b) return;
    b.echelle = this.echelle;
    b.decalage = Math.random();
    b.bruit(kind, f0, f1, dur, vol, delay, q);
    b.echelle = 1;
  }

  /** Vue courante (centre en tuiles, taille en pixels, zoom en pixels par tuile) : à donner à chaque image. */
  setCadre(c: Cadre): void {
    this.cadre.x = c.x; this.cadre.y = c.y; this.cadre.w = c.w; this.cadre.h = c.h; this.cadre.zoom = c.zoom;
  }

  /**
   * Joue un son de monde à la position (wx, wy) en tuiles : volume, passe-bas et panoramique suivent la distance
   * au centre de l'écran et le zoom (voir attenuationMonde). vol : 0..1, niveau propre au son.
   */
  playMonde(name: SfxName, wx: number, wy: number, vol = 1): void {
    const e = ecouteDe(wx, wy, this.cadre);
    this.demande(name, vol, e.pan, e.dist);
  }

  /** Joue un son. vol : 0..1, pour atténuer ce qui se passe hors de la vue. */
  /** pan : -1 (gauche) à 1 (droite), facultatif. */
  play(name: SfxName, vol = 1, pan = 0): void {
    this.demande(name, vol, pan, null);
  }

  /**
   * Met la demande en attente : toutes celles d'un même instant (une image du jeu) sont fondues par vider(),
   * appelé tout seul juste après le code en cours. Dix tirs dans la même image donnent un seul tir, plus riche.
   */
  private demande(name: SfxName, vol: number, pan: number, dist: number | null): void {
    // la vibration est un réglage distinct du son : elle part même en muet, mais pas hors de la vue
    if (vol >= 0.5 && (dist === null || dist <= 1)) { const m = HAPTIC[name]; if (m !== undefined) vibre(m); }
    if (this.muted || !this.ctx || !this.out || !this.b || vol <= 0.01) return;
    if (this.ctx.state !== 'running') return;
    this.compteurs.demandes++;
    if (this.file.length >= 64) return;
    this.file.push({ nom: name, vol, pan: Number.isFinite(pan) ? pan : 0, dist });
    if (!this.videPrevu) {
      this.videPrevu = true;
      try { queueMicrotask(() => this.vider()); } catch { this.vider(); }
    }
  }

  /** Joue les sons en attente, regroupés (appelé tout seul ; public pour les essais et le rendu hors ligne). */
  vider(): void {
    this.videPrevu = false;
    if (!this.file.length) return;
    const groupes = regrouper(this.file);
    this.file.length = 0;
    for (const g of groupes) {
      try { this.joue(g); } catch { /* un son raté ne doit jamais gêner le jeu */ }
      try { this.b?.fermer(); } catch { /* rien */ }
    }
    this.echelle = 1;
  }

  private joue(g: Groupe): void {
    const b = this.b, ctx = this.ctx;
    if (!b || !ctx || this.muted || ctx.state !== 'running') return;
    const name = g.nom as SfxName;
    const c = this.compteurs;
    const now = performance.now();
    const prev = this.last.get(name);
    if (prev !== undefined && now - prev < GAP_SFX[name]) { c.refusIntervalle++; return; }
    const prio = PRIORITY.has(name);
    if (!prio && (b.vivants >= MAX_NOEUDS || b.couches >= MAX_COUCHES)) { c.refusNoeuds++; return; }
    const cat = categorieDe(name);
    if (!this.limiteur.libre(cat, now, prio) || !this.parSon.libre(name, now)) { c.refusCategorie++; return; }
    this.last.set(name, now);
    c.joues++;
    if (g.n > 1) c.regroupes += g.n - 1;
    if (JINGLES.has(name)) this.music?.duck();
    this.canard(name);
    // distance et zoom : seulement pour les sons de monde
    let gain = 1, coupure = COUPURE_MAX;
    // (une alerte sans position, comme l'éclosion d'une méga, s'adresse au joueur : jamais assourdie)
    if (estSonDeMonde(name) && (g.dist !== null || !ALERTES.has(name))) {
      if (g.dist !== null) { const a = attenuationMonde(g.dist, this.cadre.zoom); gain = a.gain; coupure = a.coupure; }
      else {
        // ancien appel (volume et panoramique seulement) : le volume porte déjà la distance, on n'ajoute que le zoom et le filtre
        gain = attenuationZoom(this.cadre.zoom).gain;
        coupure = attenuationMonde(distanceEstimee(g.vol, g.pan), this.cadre.zoom).coupure;
      }
    }
    b.ouvrir(cat, gain, g.pan, coupure);
    const echelle = echelleSfx(name);
    const riche = RICHES.has(name) ? g.richesse : 1;
    if (name === 'absorbe') {
      // une ligne qui débite bien monte d'un degré à chaque absorption rapprochée
      this.chaine = now - this.lastAbsorbe < 600 ? Math.min(this.chaine + 1, CHAINE_ABSORBE.length - 1) : 0;
      this.lastAbsorbe = now;
    }
    const x = { chaine: this.chaine, strid: this.hauteurStrid };
    let retard = 0;
    for (let k = 0; k < riche; k++) {
      // richesse d'un groupe : la recette rejouée plus bas, un peu plus tard, avec une autre variation
      const va = this.variateur.suivante(name);
      b.echelle = echelle * Math.pow(0.6, k);
      b.etire = va.duree;
      b.retard = retard;
      b.decalage = va.u[0];
      jouerRecette(b, name, g.vol * va.volume, va, x);
      retard += 0.022 + 0.03 * va.u[2];
    }
    const duree = Math.max(0, b.fin - ctx.currentTime) * 1000;
    b.fermer();
    // la queue d'un son long ne bloque pas sa catégorie : on ne compte que son début
    this.limiteur.occuper(cat, now + Math.min(duree, DUREE_COMPTEE_MS));
    this.parSon.occuper(name, now + duree);
  }

  /** Creux léger de l'ambiance (biome, essaim, nappe) pendant une alerte, puis retour en fondu. */
  private canard(name: SfxName): void {
    const k = canardAmbiance(name);
    if (k.facteur >= 1 || !this.ambBus || !this.ctx) return;
    try {
      const t = this.ctx.currentTime, p = this.ambBus.gain;
      p.cancelScheduledValues(t);
      p.setTargetAtTime(k.facteur, t, 0.06);
      p.setTargetAtTime(1, t + k.duree, 0.5);
    } catch { /* rien */ }
  }

  /** Nœuds des bruitages ponctuels : couches en cours, nœuds vivants, pic, nœuds fixes, créés depuis le début. */
  mesure(): { couches: number; vivants: number; pic: number; fixes: number; crees: number } {
    const b = this.b;
    return b ? { couches: b.couches, vivants: b.vivants, pic: b.picVivants, fixes: b.fixes, crees: b.crees } : { couches: 0, vivants: 0, pic: 0, fixes: 0, crees: 0 };
  }

  /** Compteurs de densité depuis le début : demandes, sons joués, demandes fondues dans un groupe, refus par cause. */
  stats(): Readonly<Record<string, number>> { return { ...this.compteurs }; }
}
