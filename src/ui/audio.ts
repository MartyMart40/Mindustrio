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
import { autoriseDepart, facteurHauteur, facteurVolume } from './sonVariation';
import { PARTS_COMETE, PARTS_IMPACT, PARTS_TONNERRE, PIC_COMETE, PIC_IMPACT, PIC_TONNERRE, echelleSfx } from './mixage';
import { NappeSpatiale, niveauNappe } from './nappeSpatiale';
import { CHRONO_VOYAGE } from './galaxie';
import { CHRONO_CHUTE } from './chute';

/** durée du sifflement de chute : il atteint son aigu à l'instant de l'impact */
const DUREE_CHUTE = CHRONO_CHUTE.impact;
import { delaiTonnerre, niveauTonnerre } from './ambianceMath';

export { getVibrations, peutVibrer, setVibrations } from './vibre';

export type SfxName =
  | 'pousse' | 'organe' | 'retire' | 'absorbe' | 'tir' | 'tirHumain' | 'acide' | 'mort'
  | 'assaut' | 'repousse' | 'cerveau' | 'evolution' | 'stade' | 'defaite' | 'refus' | 'famine' | 'croissance' | 'jonction' | 'essaim' | 'bastion' | 'forteresse' | 'conquete' | 'ui' | 'pose' | 'alerte' | 'gain' | 'explosion' | 'site' | 'debarque' | 'conseil' | 'coupe' | 'avantPoste' | 'adaptation' | 'mega' | 'surgit' | 'bombe' | 'nuee' | 'boss' | 'bossChute' | 'bossPas' | 'bossCanon' | 'arbre' | 'chute' | 'impact' | 'serpent'
  | 'criRampant' | 'criVolant' | 'rugissement' | 'stridule' | 'ruche' | 'dard'
  // escadrille : bourdonnement aigu de la libellule irisée, sifflement de chute et « ploc » acide de la bombe du scarabée
  | 'libelluleBourdon' | 'bombeChute' | 'bombePloc'
  // carte galactique : souffle de la comète de spores entre deux planètes
  | 'comete'
  // Kraken des lacs : grondement sous-marin (éveil, remontée) et claquement de tentacule (saisie, fouet)
  | 'krakenGronde' | 'krakenClaque' | 'tempeteEclair' | 'tempeteVent'
  // Arche volante : battement d'ailes grave et lent, souffle de l'envol
  | 'archeAiles' | 'archeEnvol'
  // Zeppelin-forteresse : sifflement des bombes qui annoncent le tapis, détonation sourde d'une bombe
  | 'zepSiffle' | 'zepBombe'
  // lance-ciel : « fwoump » grave et sec du tir d'une grappe d'épines
  | 'fwoump';

const MUTE_KEY = 'voracine.muet';
const VOLUME_KEY = 'voracine.volume';
const MUSIC_KEY = 'voracine.musique';
const AMBIANCE_KEY = 'voracine.ambiance';
const MAX_VOICES = 10;
/** intervalle minimal (ms) entre deux sons du même nom */
const GAP: Record<SfxName, number> = {
  pousse: 70, organe: 120, retire: 120, absorbe: 260, tir: 75, tirHumain: 95, acide: 200, mort: 110,
  assaut: 3000, repousse: 3000, cerveau: 700, evolution: 300, stade: 1000, defaite: 4000, refus: 250, famine: 6000, croissance: 1500, jonction: 400, essaim: 3000, bastion: 1500, forteresse: 3000, conquete: 3000,
  ui: 60, pose: 120, alerte: 3000, gain: 400, explosion: 120, site: 1200, debarque: 2500, conseil: 4000, coupe: 1200, avantPoste: 2000, adaptation: 1500, mega: 4000, surgit: 160, bombe: 110, nuee: 900,
  boss: 6000, bossChute: 6000, bossPas: 700, bossCanon: 1500, arbre: 8000, chute: 4000, impact: 4000, serpent: 2500,
  criRampant: 450, criVolant: 450, rugissement: 1500, stridule: 260, ruche: 2000, dard: 220,
  libelluleBourdon: 900, bombeChute: 300, bombePloc: 150,
  krakenGronde: 3500, krakenClaque: 220, tempeteEclair: 420, tempeteVent: 1800,
  archeAiles: 2200, archeEnvol: 6000,
  zepSiffle: 1200, zepBombe: 90,
  fwoump: 130,
  comete: 3000,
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

/** gamme accordée sur la tonalité de la musique (ré dorien), notes MIDI */
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
const VAR_POUSSE = [62, 65, 69];
const VAR_TIR = [79, 82, 86];
const VAR_MORT = [50, 53, 45];
const CHAINE_ABSORBE = [74, 77, 79, 81, 84, 86];

let musicVol = 0.6;
try {
  const raw = window.localStorage.getItem(MUSIC_KEY);
  if (raw !== null) { const v = Number(raw); if (Number.isFinite(v)) musicVol = Math.max(0, Math.min(1, v)); }
} catch { /* rien */ }
let ambVol = 0.4;
try {
  const raw = window.localStorage.getItem(AMBIANCE_KEY);
  if (raw !== null) { const v = Number(raw); if (Number.isFinite(v)) ambVol = Math.max(0, Math.min(1, v)); }
} catch { /* rien */ }
let courant: Sfx | null = null;

export function getAmbianceVolume(): number { return ambVol; }
/** réglage Ambiance 0..1 (bruit de fond du biome) */
export function setAmbianceVolume(v: number): void {
  ambVol = Math.max(0, Math.min(1, v));
  try { window.localStorage.setItem(AMBIANCE_KEY, String(ambVol)); } catch { /* stockage indisponible */ }
  if (courant) { courant.unlock(); courant.refreshMusic(); }
}

export function getMusicVolume(): number { return musicVol; }
/** réglage Musique 0..1 (0 arrête la planification) */
export function setMusicVolume(v: number): void {
  musicVol = Math.max(0, Math.min(1, v));
  try { window.localStorage.setItem(MUSIC_KEY, String(musicVol)); } catch { /* stockage indisponible */ }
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
  private voices = 0;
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
  private pan = 0;
  /** facteur de mixage du son en cours de synthèse (voir mixage.ts) */
  private echelle = 1;
  private lastAbsorbe = -1e9;
  private lastAnnonce = -1e9;
  private chaine = 0;
  private lastVar = new Map<string, number>();
  private departs = new Map<SfxName, number[]>();

  constructor() {
    try { this.muted = window.localStorage.getItem(MUTE_KEY) === '1'; } catch { this.muted = false; }
    try { const v = Number(window.localStorage.getItem(VOLUME_KEY)); if (v > 0 && v <= 1) this.volume = v; else if (window.localStorage.getItem(VOLUME_KEY) === '0') this.volume = 0; } catch { /* rien */ }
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
        out.connect(comp); comp.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 0.6);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let seed = 12345;
        for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
        this.ctx = ctx; this.out = out; this.noiseBuf = buf; this.comp = comp;
        try {
          const probe = (window as unknown as { __voracineProbe?: boolean }).__voracineProbe === true;
          this.music = new Musique(ctx, comp, probe);
          this.music.setBiome(this.biome);
          this.music.setTension(this.tension);
          this.music.setStade(this.stade);
          (window as unknown as { __voracineAudio?: unknown }).__voracineAudio = { ctx, music: this.music, analyser: this.music.analyser, sfx: this };
          ctx.addEventListener('statechange', () => { if (ctx.state === 'running' && this.musicOn) this.music?.resync(); });
        } catch { this.music = null; }
        try { this.decor = new Ambiance(ctx, out); this.decor.setBiome(this.biome); } catch { this.decor = null; }
        try { this.essaim = new VoixBibittes(ctx, out); this.essaim.setVisibles(this.visibles); } catch { this.essaim = null; }
        this.startAmbience();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => { /* rien */ });
      this.refreshMusic();
    } catch { this.dead = true; this.ctx = null; }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    try { window.localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* stockage indisponible */ }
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
    this.volume = Math.max(0, Math.min(1, v));
    try { window.localStorage.setItem(VOLUME_KEY, String(this.volume)); } catch { /* stockage indisponible */ }
    if (this.out && this.ctx) {
      try { this.out.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.03); } catch { /* rien */ }
    }
  }

  /** Nappe grave et discrète, qui tourne en continu : deux graves désaccordés et une quinte filtrée. */
  private startAmbience(): void {
    const ctx = this.ctx, out = this.out;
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
      if (this.moteurs === null) this.moteurs = new MoteursZeppelin(this.ctx, this.out);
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
      if (this.nappe === null) this.nappe = new NappeSpatiale(this.ctx, this.out, this.noiseBuf);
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
      if (this.voices >= MAX_VOICES - 3) return;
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
      if (this.ctx.state !== 'running' || this.voices >= MAX_VOICES - 3 || dist > 40) return;
      const v = 0.07 * ambVol * Math.max(0.1, 1 - dist / 40);
      this.noise('highpass', 2600, 1400, 0.9, v, 0, 0.8);
      this.noise('bandpass', 900, 500, 1.0, v * 0.7, 0.05, 0.6);
    } catch { /* rien */ }
  }

  /** Impact d'une bombe de lave à `dist` tuiles de la caméra : un choc grave et un éclaboussement de roche. */
  bombeLave(dist: number): void {
    try {
      if (this.muted || this.suspended || !this.ctx || !this.out || ambVol <= 0.01) return;
      if (this.ctx.state !== 'running' || this.voices >= MAX_VOICES - 3) return;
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
      if (this.ctx.state !== 'running' || this.voices >= MAX_VOICES - 3) return;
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

  /** Où brancher un son : directement la sortie, ou via un panoramique (ignoré s'il n'existe pas). */
  private route(g: GainNode): AudioNode[] {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out) return [];
    if (this.pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      try {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, this.pan));
        g.connect(p); p.connect(out);
        return [p];
      } catch { /* pas de panoramique */ }
    }
    g.connect(out);
    return [];
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    vol *= this.echelle;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    const extra = this.route(g);
    this.voices++;
    o.onended = () => { this.voices--; try { g.disconnect(); for (const e of extra) e.disconnect(); } catch { /* rien */ } };
    o.start(t); o.stop(t + dur + 0.02);
  }

  private noise(kind: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0, q = 1): void {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || !this.noiseBuf) return;
    const t = ctx.currentTime + delay;
    vol *= this.echelle;
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf;
    flt.type = kind; flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.01, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g);
    const extra = this.route(g);
    this.voices++;
    src.onended = () => { this.voices--; try { g.disconnect(); for (const e of extra) e.disconnect(); } catch { /* rien */ } };
    src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.02);
  }

  /** Joue un son. vol : 0..1, pour atténuer ce qui se passe hors de la vue. */
  /** pan : -1 (gauche) à 1 (droite), facultatif. */
  play(name: SfxName, vol = 1, pan = 0): void {
    // la vibration est un réglage distinct du son : elle part même en muet, mais pas hors de la vue
    if (vol >= 0.5) { const m = HAPTIC[name]; if (m !== undefined) vibre(m); }
    if (this.muted || !this.ctx || !this.out || vol <= 0.01) return;
    if (this.ctx.state !== 'running') return;
    const now = performance.now();
    const prev = this.last.get(name);
    if (prev !== undefined && now - prev < GAP[name]) return;
    if (this.voices >= MAX_VOICES && !PRIORITY.has(name)) return;
    // pas plus de 3 départs du même son en 100 ms (beaucoup de morts d'un coup)
    let hist = this.departs.get(name);
    if (!hist) { hist = []; this.departs.set(name, hist); }
    if (!autoriseDepart(hist, now)) return;
    this.last.set(name, now);
    if (JINGLES.has(name)) this.music?.duck();
    this.pan = Number.isFinite(pan) ? pan : 0;
    this.echelle = echelleSfx(name);
    try { this.synth(name, vol * facteurVolume(Math.random()), now); } catch { /* un son raté ne doit jamais gêner le jeu */ }
    this.pan = 0;
    this.echelle = 1;
  }

  /** variante parmi 3 (jamais deux fois la même de suite) */
  private variante(nom: string): number {
    let i = Math.floor(Math.random() * 3);
    if (i === this.lastVar.get(nom)) i = (i + 1 + Math.floor(Math.random() * 2)) % 3;
    this.lastVar.set(nom, i);
    return i;
  }

  private synth(name: SfxName, vol: number, now: number): void {
    const r = facteurHauteur(Math.random()); // légère variation de hauteur, quelques pour cent
    {
      switch (name) {
        case 'pousse': {
          const m = VAR_POUSSE[this.variante('pousse')];
          this.tone('sine', hz(m - 7) * r, hz(m) * r, 0.09, 0.16 * vol);
          this.noise('bandpass', 700, 1500, 0.06, 0.05 * vol, 0, 2);
          break;
        }
        case 'organe':
          this.tone('sine', 150 * r, 78 * r, 0.2, 0.34 * vol);
          this.tone('triangle', 420 * r, 640 * r, 0.13, 0.12 * vol, 0.07);
          this.noise('lowpass', 900, 250, 0.14, 0.1 * vol);
          break;
        case 'pose':
          this.tone('sine', 150 * r, 70 * r, 0.26, 0.4 * vol);
          this.tone('sine', 75 * r, 45 * r, 0.3, 0.22 * vol);
          this.tone('triangle', 420 * r, 640 * r, 0.14, 0.12 * vol, 0.07);
          this.tone('triangle', 587 * r, 587 * r, 0.18, 0.07 * vol, 0.13);
          this.noise('lowpass', 1000, 220, 0.18, 0.13 * vol);
          break;
        case 'ui':
          this.tone('triangle', hz(86) * r, hz(81) * r, 0.03, 0.07 * vol);
          break;
        case 'alerte':
          this.tone('triangle', hz(69), hz(69), 0.13, 0.14 * vol);
          this.tone('triangle', hz(74), hz(74), 0.18, 0.14 * vol, 0.15);
          break;
        case 'gain':
          [74, 77, 81].forEach((m, i) => this.tone('triangle', hz(m) * r, hz(m) * r, 0.2, 0.1 * vol, i * 0.06));
          break;
        case 'conseil':
          // petit appel doux et rare : deux notes montantes
          this.tone('sine', hz(81), hz(81), 0.16, 0.07 * vol);
          this.tone('sine', hz(86), hz(86), 0.26, 0.07 * vol, 0.11);
          break;
        case 'retire':
          this.noise('bandpass', 1300 * r, 320 * r, 0.16, 0.16 * vol, 0, 1.5);
          this.tone('triangle', 240 * r, 110 * r, 0.14, 0.12 * vol);
          break;
        case 'absorbe': {
          // une ligne qui débite bien monte d'un degré à chaque absorption rapprochée
          this.chaine = now - this.lastAbsorbe < 600 ? Math.min(this.chaine + 1, CHAINE_ABSORBE.length - 1) : 0;
          this.lastAbsorbe = now;
          const f = hz(CHAINE_ABSORBE[this.chaine]) * r;
          this.tone('sine', f, f * 1.06, 0.05, 0.035 * vol);
          break;
        }
        case 'tir': {
          const f = hz(VAR_TIR[this.variante('tir')]) * r;
          this.tone('square', f, f * 0.32, 0.07, 0.05 * vol);
          this.noise('highpass', 2400, 1400, 0.04, 0.05 * vol);
          break;
        }
        case 'tirHumain':
          this.tone('sawtooth', 1250 * r, 300 * r, 0.085, 0.045 * vol);
          break;
        case 'acide':
          this.noise('bandpass', 380, 1700, 0.3, 0.16 * vol, 0, 3);
          this.tone('sine', 230, 120, 0.22, 0.1 * vol);
          break;
        case 'mort': {
          const f = hz(VAR_MORT[this.variante('mort')]) * r;
          this.noise('lowpass', 1100 * (f / 130), 180, 0.2, 0.17 * vol);
          this.tone('sine', f, f * 0.42, 0.18, 0.16 * vol);
          break;
        }
        case 'assaut':
          for (let i = 0; i < 3; i++) {
            this.tone('sawtooth', 330, 440, 0.26, 0.11, i * 0.42);
            this.tone('sawtooth', 440, 330, 0.16, 0.09, i * 0.42 + 0.26);
          }
          this.tone('sine', 70, 55, 1.3, 0.22);
          break;
        case 'repousse':
          this.tone('triangle', 392, 392, 0.16, 0.14);
          this.tone('triangle', 523, 523, 0.3, 0.14, 0.14);
          break;
        case 'cerveau':
          this.tone('sine', 105 * r, 42 * r, 0.32, 0.42 * vol);
          this.noise('lowpass', 500, 110, 0.22, 0.2 * vol);
          break;
        case 'evolution':
          [392, 494, 587, 784].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.13, i * 0.085));
          break;
        case 'stade':
          [262, 330, 392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, f * 1.005, 0.36, 0.13, i * 0.11));
          this.tone('sine', 65, 131, 1.1, 0.22);
          break;
        case 'defaite':
          this.tone('sawtooth', 220, 41, 2.2, 0.16);
          this.tone('sine', 110, 30, 2.6, 0.32);
          this.noise('lowpass', 700, 60, 2.2, 0.16);
          break;
        case 'refus':
          this.tone('square', 150, 118, 0.11, 0.06);
          break;
        case 'croissance':
          // le cerveau enfle : grondement qui monte, puis chair qui s'étire
          this.tone('sine', 48, 150, 1.0, 0.34);
          this.tone('sawtooth', 70, 210, 0.9, 0.07, 0.05);
          this.noise('bandpass', 180, 1400, 0.9, 0.12, 0.1, 1.2);
          this.tone('triangle', 330, 660, 0.3, 0.1, 0.85);
          break;
        case 'jonction':
          // deux chairs qui se soudent : claquement mouillé puis accord bref
          this.noise('bandpass', 900, 300, 0.09, 0.16, 0, 2);
          this.tone('sine', 220, 330, 0.16, 0.2, 0.03);
          this.tone('triangle', 440, 440, 0.22, 0.12, 0.13);
          this.tone('triangle', 554, 554, 0.26, 0.1, 0.19);
          break;
        case 'essaim':
          // le cerveau s'arrache et s'envole : montée longue, souffle, puis accord d'arrivée
          this.tone('sine', 60, 480, 2.2, 0.3);
          this.tone('sawtooth', 90, 720, 2.2, 0.06, 0.1);
          this.noise('bandpass', 200, 3200, 2.4, 0.14, 0, 1.5);
          [330, 415, 494, 660].forEach((fq, i) => this.tone('triangle', fq, fq, 1.2, 0.11, 2.3 + i * 0.07));
          break;
        case 'bastion':
          // un bastion s'effondre : choc sourd, éboulis, sirène lointaine
          this.tone('sine', 120, 34, 0.9, 0.5);
          this.noise('lowpass', 1400, 90, 1.1, 0.3);
          this.tone('sawtooth', 520, 390, 0.5, 0.07, 0.7);
          this.tone('sawtooth', 390, 520, 0.5, 0.07, 1.2);
          break;
        case 'forteresse':
          // le bouclier se brise : verre, puis grondement
          this.noise('highpass', 5200, 1500, 0.5, 0.22);
          [1320, 990, 1480, 880].forEach((fq, i) => this.tone('triangle', fq, fq * 0.6, 0.35, 0.09, i * 0.06));
          this.tone('sine', 90, 45, 1.6, 0.36, 0.25);
          break;
        case 'conquete':
          [196, 247, 294, 392, 494, 587, 784].forEach((fq, i) => this.tone('triangle', fq, fq * 1.004, 0.7, 0.13, i * 0.13));
          this.tone('sine', 49, 98, 2.2, 0.3);
          break;
        case 'explosion':
          // souffle sourd, claquement, grondement
          this.noise('lowpass', 2400 * r, 120, 0.5, 0.34 * vol);
          this.tone('sine', 140 * r, 38, 0.45, 0.4 * vol);
          this.noise('highpass', 3000, 900, 0.12, 0.14);
          break;
        case 'site':
          // site conquis : trois notes montantes, nappe grave
          [262, 330, 392, 523].forEach((fq, i) => this.tone('triangle', fq, fq * 1.003, 0.5, 0.12, i * 0.09));
          this.tone('sine', 65, 98, 0.9, 0.22);
          break;
        case 'debarque':
          // rotors qui passent, puis choc d'atterrissage
          this.noise('bandpass', 180, 700, 0.8, 0.16);
          this.tone('sawtooth', 110, 80, 0.6, 0.07);
          this.tone('sine', 90, 42, 0.35, 0.28, 0.65);
          break;
        case 'coupe':
          // un tentacule est tranché : claquement sec, chute grave, petite plainte descendante
          this.noise('highpass', 3600 * r, 1200, 0.07, 0.2 * vol);
          this.tone('triangle', 330 * r, 120 * r, 0.22, 0.16 * vol);
          this.tone('sine', 110 * r, 55, 0.3, 0.22 * vol, 0.04);
          break;
        case 'avantPoste':
          // avant-poste détruit : choc sourd puis deux notes de victoire
          this.tone('sine', 130 * r, 50, 0.3, 0.3 * vol);
          this.noise('lowpass', 1500, 150, 0.3, 0.16 * vol);
          this.tone('triangle', hz(74) * r, hz(74) * r, 0.2, 0.1 * vol, 0.2);
          this.tone('triangle', hz(81) * r, hz(81) * r, 0.34, 0.1 * vol, 0.3);
          break;
        case 'adaptation':
          // l'essaim mute : glissando organique montant, puis tierce brillante
          this.tone('sine', 140 * r, 420 * r, 0.4, 0.16 * vol);
          this.noise('bandpass', 400, 1800, 0.35, 0.07 * vol, 0.02, 2);
          this.tone('triangle', hz(77) * r, hz(77) * r, 0.22, 0.1 * vol, 0.34);
          this.tone('triangle', hz(81) * r, hz(81) * r, 0.3, 0.1 * vol, 0.42);
          break;
        case 'mega':
          // une méga-bibitte éclot : craquement du cocon, souffle grave qui monte, puis un rugissement qui s'effondre
          this.noise('highpass', 2600, 900, 0.3, 0.16 * vol);
          this.tone('sine', 46 * r, 92 * r, 1.4, 0.4 * vol, 0.1);
          this.noise('lowpass', 500, 160, 1.3, 0.2 * vol, 0.15);
          this.tone('sawtooth', 70 * r, 38, 1.7, 0.12 * vol, 0.9);
          this.tone('sawtooth', 73 * r, 40, 1.7, 0.1 * vol, 0.92);
          this.tone('sine', 36, 30, 1.5, 0.32 * vol, 0.95);
          break;
        case 'serpent':
          // cri grave du Serpent céleste : un mugissement qui monte et se brise, puis un long grondement qui s'effondre, sur un souffle de vent
          this.tone('sawtooth', 52 * r, 104 * r, 0.7, 0.14 * vol);
          this.tone('sawtooth', 55 * r, 107 * r, 0.7, 0.1 * vol, 0.02);
          this.tone('sine', 104 * r, 36, 1.6, 0.32 * vol, 0.6);
          this.tone('sawtooth', 107 * r, 40, 1.5, 0.09 * vol, 0.62);
          this.noise('bandpass', 260, 1100, 1.3, 0.12 * vol, 0.1, 2);
          break;
        case 'tempeteEclair':
          // éclair de la Reine des tempêtes : crépitement sec, claquement, puis un court roulement de tonnerre
          this.noise('highpass', 5200 * r, 2400, 0.09, 0.16 * vol);
          this.noise('bandpass', 2600 * r, 700, 0.2, 0.2 * vol, 0.02, 0.9);
          this.tone('square', 1400 * r, 220, 0.07, 0.05 * vol, 0.01);
          this.tone('sine', 70 * r, 38, 0.9, 0.3 * vol, 0.06);
          this.noise('lowpass', 600, 90, 1.1, 0.2 * vol, 0.08, 0.7);
          break;
        case 'tempeteVent':
          // Cyclone : un vent qui monte en hurlant puis retombe, sur un souffle grave
          this.noise('bandpass', 320, 1500, 1.2, 0.2 * vol, 0, 2.2);
          this.noise('bandpass', 1500, 420, 1.4, 0.16 * vol, 1.0, 2);
          this.noise('lowpass', 260, 120, 2.4, 0.2 * vol, 0.05);
          this.tone('sine', 48, 62, 2.2, 0.16 * vol, 0.1);
          break;
        case 'krakenGronde':
          // grondement sous-marin du Kraken : un souffle étouffé sous la surface, une pulsation très grave qui monte, des bulles qui éclatent
          this.noise('lowpass', 380, 90, 1.9, 0.26 * vol, 0.02);
          this.tone('sine', 34 * r, 58 * r, 1.8, 0.4 * vol, 0.05);
          this.tone('sawtooth', 48 * r, 30, 1.7, 0.09 * vol, 0.3);
          this.noise('bandpass', 180, 520, 1.2, 0.1 * vol, 0.5, 3);
          this.noise('highpass', 1800, 700, 0.18, 0.06 * vol, 1.1);
          break;
        case 'krakenClaque':
          // claquement d'un tentacule : fouet mouillé (bruit sec qui chute), plouf sourd de la proie qui passe sous l'eau
          this.noise('highpass', 2400 * r, 900, 0.1, 0.2 * vol);
          this.tone('triangle', 260 * r, 90 * r, 0.16, 0.14 * vol, 0.01);
          this.noise('lowpass', 700, 120, 0.4, 0.2 * vol, 0.08);
          this.tone('sine', 90 * r, 40, 0.35, 0.26 * vol, 0.12);
          break;
        case 'boss':
          // arrivée d'un boss : trois coups de sirène qui descendent, grondement qui monte, claquement de métal
          for (let i = 0; i < 3; i++) {
            this.tone('sawtooth', 440, 247, 0.5, 0.13, i * 0.55);
            this.tone('square', 220, 123, 0.5, 0.05, i * 0.55);
          }
          this.tone('sine', 40, 78, 1.9, 0.42 * vol, 0.1);
          this.noise('lowpass', 420, 120, 1.7, 0.22 * vol, 0.15);
          this.tone('sine', 55, 33, 1.2, 0.34 * vol, 1.7);
          break;
        case 'bossChute':
          // chute d'un boss : déflagration, longue ruine qui s'effondre, puis un accord de victoire
          this.noise('lowpass', 2600, 90, 2.4, 0.4 * vol);
          this.tone('sine', 120 * r, 28, 2.2, 0.55 * vol);
          this.tone('sawtooth', 90 * r, 30, 1.8, 0.12 * vol, 0.1);
          this.noise('highpass', 3000, 900, 0.5, 0.18 * vol, 0.05);
          this.noise('bandpass', 700, 200, 1.2, 0.2 * vol, 0.6, 2);
          [262, 330, 392, 523, 659].forEach((fq, i) => this.tone('triangle', fq, fq * 1.003, 0.55, 0.12, 1.6 + i * 0.1));
          break;
        case 'arbre':
          // l'Arbre-monde s'achève : craquement du bois qui s'élève, souffle grave, puis un accord vivant qui s'ouvre en couronne
          this.noise('bandpass', 300, 1400, 0.6, 0.14 * vol, 0.02, 2);
          this.tone('sine', 55 * r, 110 * r, 2.2, 0.38 * vol, 0.05);
          this.noise('lowpass', 420, 140, 1.8, 0.16 * vol, 0.2);
          [hz(57), hz(61), hz(64), hz(69), hz(76)].forEach((fq, i) => this.tone('triangle', fq * r, fq * r * 1.004, 1.1, 0.1 * vol, 0.9 + i * 0.16));
          break;
        case 'chute':
          // la météorite de chair tombe : sifflement qui monte, souffle de l'air déchiré, grondement qui s'enfle
          this.tone('sine', 260, 2400, DUREE_CHUTE, 0.07 * vol);
          this.tone('triangle', 390, 3300, DUREE_CHUTE, 0.03 * vol, 0.04);
          this.noise('bandpass', 400, 3600, DUREE_CHUTE, 0.1 * vol, 0, 1.8);
          this.tone('sine', 50, 90, DUREE_CHUTE, 0.07 * vol);
          break;
        case 'comete': {
          // la comète de spores file : souffle qui s'ouvre puis se referme, sifflement doux qui glisse, grave qui porte
          const dc = CHRONO_VOYAGE.arrivee - CHRONO_VOYAGE.depart;
          this.noise('bandpass', 500, 2600, dc * 0.55, PIC_COMETE * PARTS_COMETE[0] * vol, 0, 1.2);
          this.noise('bandpass', 2600, 420, dc * 0.5, PIC_COMETE * PARTS_COMETE[0] * 0.8 * vol, dc * 0.5, 1.2);
          this.tone('sine', 520 * r, 1240 * r, dc, PIC_COMETE * PARTS_COMETE[1] * vol, 0.03);
          this.tone('sine', 62, 92, dc, PIC_COMETE * PARTS_COMETE[2] * vol);
          [hz(76), hz(81), hz(88)].forEach((fq, i) => this.tone('triangle', fq, fq * 1.002, 0.5, 0.035 * vol, dc - 0.15 + i * 0.09));
          break;
        }
        case 'impact':
          // choc grave sous le niveau de l'alerte d'assaut : coup sourd, éboulis, queue qui s'effondre
          this.tone('sine', 85 * r, 28, 0.95, PIC_IMPACT * PARTS_IMPACT[0] * vol);
          this.noise('lowpass', 1900, 80, 0.8, PIC_IMPACT * PARTS_IMPACT[1] * vol);
          this.noise('highpass', 2600, 800, 0.12, PIC_IMPACT * PARTS_IMPACT[2] * vol);
          break;
        case 'bossPas':
          // un pas du mécha : choc sourd qui fait trembler le sol
          this.tone('sine', 62 * r, 30, 0.34, 0.5 * vol);
          this.noise('lowpass', 260, 70, 0.22, 0.22 * vol);
          break;
        case 'bossCanon':
          // coup de canon lourd : claquement, grosse détonation, écho
          this.noise('highpass', 2200, 700, 0.1, 0.22 * vol);
          this.tone('sine', 150 * r, 38, 0.6, 0.5 * vol);
          this.noise('lowpass', 1400, 90, 0.6, 0.26 * vol, 0.02);
          this.tone('sine', 70, 34, 0.7, 0.2 * vol, 0.25);
          break;
        case 'surgit':
          // la fouisseuse jaillit : choc sourd de terre, éboulis, raclement de griffes
          this.tone('sine', 120 * r, 55, 0.16, 0.34 * vol);
          this.noise('lowpass', 900 * r, 220, 0.2, 0.2 * vol);
          this.noise('highpass', 2800, 1500, 0.07, 0.1 * vol, 0.03);
          break;
        case 'bombe':
          // la bombe éclate : pet mouillé, grondement qui s'effondre, éclaboussures
          this.noise('bandpass', 1900 * r, 260, 0.28, 0.3 * vol);
          this.tone('sine', 130 * r, 38, 0.5, 0.42 * vol);
          this.tone('triangle', 320 * r, 85, 0.22, 0.14 * vol, 0.02);
          this.noise('highpass', 3200, 1200, 0.14, 0.12 * vol, 0.06);
          break;
        case 'nuee':
          // bourdonnement bref : trois ailes un peu désaccordées et un souffle fin
          this.tone('sawtooth', 205 * r, 235 * r, 0.34, 0.05 * vol);
          this.tone('sawtooth', 212 * r, 248 * r, 0.34, 0.045 * vol, 0.02);
          this.tone('sawtooth', 198 * r, 226 * r, 0.3, 0.04 * vol, 0.05);
          this.noise('bandpass', 1500, 2400, 0.3, 0.05 * vol, 0, 3);
          break;
        case 'criRampant':
          // petit glapissement de carapace : deux notes brèves qui montent, claquement de pinces
          this.tone('triangle', 520 * r, 760 * r, 0.09, 0.12 * vol);
          this.tone('triangle', 640 * r, 980 * r, 0.1, 0.1 * vol, 0.07);
          this.noise('bandpass', 2600, 1800, 0.05, 0.08 * vol, 0.01, 3);
          break;
        case 'criVolant':
          // trille d'ailes de verre : sifflement aigu qui monte et petit bourdon
          this.tone('sine', 1500 * r, 2500 * r, 0.14, 0.09 * vol);
          this.tone('sine', 1800 * r, 2900 * r, 0.12, 0.06 * vol, 0.05);
          this.tone('sawtooth', 230 * r, 300 * r, 0.16, 0.035 * vol);
          break;
        case 'rugissement':
          // méga qui entre en combat : souffle rauque et grave qui s'effondre
          this.noise('lowpass', 700, 150, 0.9, 0.22 * vol, 0, 1.2);
          this.tone('sawtooth', 96 * r, 42, 1.0, 0.12 * vol);
          this.tone('sawtooth', 100 * r, 44, 1.0, 0.1 * vol, 0.02);
          this.tone('sine', 52, 34, 1.1, 0.3 * vol, 0.05);
          break;
        case 'stridule': {
          // crissement de pattes et de carapace : six minuscules impulsions rapprochées
          const f = this.hauteurStrid * r;
          for (let i = 0; i < 6; i++) this.tone('square', f * (1 + (i % 2) * 0.06), f * 0.92, 0.022, 0.025 * vol, i * 0.03);
          this.noise('highpass', 4500, 3000, 0.16, 0.04 * vol);
          break;
        }
        case 'archeAiles':
          // battement d'ailes géantes, grave et lent : un souffle d'air qui roule et deux basses très douces, sans attaque brusque
          this.tone('sine', 52 * r, 38 * r, 1.4, 0.07 * vol, 0.0);
          this.tone('triangle', 78 * r, 60 * r, 1.2, 0.03 * vol, 0.06);
          this.noise('lowpass', 520, 160, 1.5, 0.05 * vol, 0.0, 3);
          this.noise('bandpass', 300, 140, 1.2, 0.03 * vol, 0.5, 2);
          break;
        case 'archeEnvol':
          // envol de l'Arche : une longue montée grave, un grand souffle d'air et trois battements lourds
          this.tone('sine', 40 * r, 120 * r, 3.2, 0.16 * vol, 0.0);
          this.tone('triangle', 60 * r, 180 * r, 3.0, 0.07 * vol, 0.1);
          this.noise('lowpass', 300, 900, 3.0, 0.1 * vol, 0.0, 3);
          for (let i = 0; i < 3; i++) this.tone('sine', 58 * r, 34 * r, 0.9, 0.12 * vol, 0.5 + i * 0.9);
          break;
        case 'ruche':
          // bourdonnement doux et grave d'une ruche : trois ailes très désaccordées, souffle fin, long et sans attaque brusque
          this.tone('sawtooth', 96 * r, 100 * r, 2.4, 0.018 * vol, 0.0);
          this.tone('sawtooth', 101 * r, 97 * r, 2.4, 0.016 * vol, 0.05);
          this.tone('triangle', 192 * r, 198 * r, 2.2, 0.02 * vol, 0.1);
          this.noise('bandpass', 700, 900, 2.0, 0.018 * vol, 0.1, 2);
          break;
        case 'libelluleBourdon':
          // libellule irisée : bourdonnement aigu et nerveux, quatre ailes très rapides qui se désaccordent, léger frisson de souffle
          this.tone('sawtooth', 640 * r, 700 * r, 0.5, 0.03 * vol);
          this.tone('sawtooth', 668 * r, 612 * r, 0.5, 0.026 * vol, 0.02);
          this.tone('triangle', 1290 * r, 1420 * r, 0.46, 0.024 * vol, 0.04);
          this.tone('sine', 2480 * r, 2620 * r, 0.3, 0.012 * vol, 0.1);
          this.noise('bandpass', 3400, 4200, 0.4, 0.02 * vol, 0.02, 3);
          break;
        case 'bombeChute':
          // bombe d'acide qui tombe : sifflement qui plonge et un souffle fin
          this.tone('sine', 2300 * r, 360 * r, 0.62, 0.1 * vol);
          this.tone('triangle', 1500 * r, 280 * r, 0.6, 0.04 * vol, 0.03);
          this.noise('highpass', 4200, 2200, 0.5, 0.03 * vol, 0.05);
          break;
        case 'zepSiffle':
          // sifflement des bombes qui se détachent : deux notes pures qui plongent, 1,4 s, et un souffle fin qui s'éteint
          this.tone('sine', 2700 * r, 520 * r, 1.4, 0.08 * vol);
          this.tone('sine', 2250 * r, 430 * r, 1.4, 0.06 * vol, 0.12);
          this.tone('triangle', 1350 * r, 300 * r, 1.3, 0.03 * vol, 0.2);
          this.noise('highpass', 5200, 2600, 1.2, 0.03 * vol, 0.1, 2);
          break;
        case 'zepBombe':
          // bombe lourde : thump grave, craquement de tôle, grondement
          this.tone('sine', 120 * r, 38 * r, 0.42, 0.3 * vol);
          this.tone('triangle', 210 * r, 70 * r, 0.22, 0.16 * vol);
          this.noise('lowpass', 900, 160, 0.4, 0.22 * vol, 0, 1);
          this.noise('bandpass', 2400 * r, 900, 0.14, 0.1 * vol);
          break;
        case 'fwoump':
          // lance-ciel : « fwoump » grave et sec, la poche d'air qui claque, un souffle bref et les épines qui fusent
          this.tone('sine', 150 * r, 52 * r, 0.2, 0.3 * vol);
          this.tone('triangle', 96 * r, 46 * r, 0.14, 0.16 * vol);
          this.noise('lowpass', 800, 150, 0.1, 0.16 * vol, 0, 1);
          this.noise('bandpass', 2800 * r, 1700, 0.07, 0.05 * vol, 0.03, 2);
          break;
        case 'bombePloc':
          // impact acide : « ploc » rond et mouillé, éclaboussure, puis un grésillement de flaque qui ronge
          this.tone('sine', 320 * r, 90 * r, 0.14, 0.34 * vol);
          this.tone('sine', 540 * r, 170 * r, 0.09, 0.14 * vol, 0.02);
          this.noise('bandpass', 1500 * r, 700, 0.12, 0.2 * vol);
          this.noise('highpass', 4600, 2600, 0.5, 0.05 * vol, 0.1, 2);
          break;
        case 'dard':
          // dard : sifflement fin qui plonge, petit claquement à l'impact
          this.tone('sine', 1900 * r, 520 * r, 0.16, 0.07 * vol);
          this.noise('highpass', 3200, 2000, 0.05, 0.05 * vol, 0.13);
          break;
        case 'famine':
          this.tone('sine', 196, 147, 0.5, 0.2);
          this.tone('sine', 147, 98, 0.7, 0.2, 0.45);
          break;
      }
    }
  }
}
