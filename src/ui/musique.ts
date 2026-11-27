/**
 * Musique d'ambiance générée, sans fichier.
 * Deux parties : `nextBar` (pure, testable, produit la partition d'une mesure) et la classe `Musique`
 * (joue la partition en WebAudio avec des voix persistantes : aucun nœud créé par note).
 */

// ---- Réglages faciles à retoucher ----------------------------------------------------------
/** tempo, battements par minute (56 à 64 conseillé) */
export const TEMPO = 60;
/** fondamentale (MIDI 38 = ré 2) */
export const RACINE = 38;
/** ré dorien, en demi-tons depuis la fondamentale */
export const MODE = [0, 2, 3, 5, 7, 9, 10];
/** pentatonique mineure (incluse dans le mode) */
export const PENTA = [0, 3, 5, 7, 10];
/** gain de bus (la musique reste sous les bruitages) */
export const GAIN_BUS = 0.35;
/** niveau de chaque voix avant le bus */
export const GAIN_BASSE = 0.32;
export const GAIN_NAPPE = 0.035;
export const GAIN_MELODIE = 0.15;
export const GAIN_PERC = 0.4;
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

export function semis(deg: number): number {
  const o = Math.floor(deg / 7);
  return MODE[deg - o * 7] + 12 * o;
}

function pick(rng: Rng, w: number[]): number {
  let s = 0;
  for (const x of w) s += x;
  let r = rng() * s;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
  return w.length - 1;
}

export function nextBar(etat: Etat, tension: number, rng: Rng): { notes: Note[]; etat: Etat } {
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
  let bassRoot = RACINE + semis(rootDeg);
  if (bassRoot > RACINE + 7) bassRoot -= 12;
  const quinte = bassRoot + (semis(rootDeg + 4) - semis(rootDeg));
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
    for (const d of degs) notes.push({ t: 0, dur: 8, midi: base + semis(d), voix: 'nappe', vel: 0.8 });
  }
  // mélodie clairsemée, pentatonique, avec des silences
  let mel = etat.mel;
  if (rng() >= MEL_VIDE[lvl]) {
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
const BEAT = 60 / TEMPO;
const BAR = 4 * BEAT;

interface Pending { at: number; note: Note; chord?: number[] }

export class Musique {
  /** nombre de nœuds créés (voix persistantes), pour les essais */
  readonly nodes: number;
  readonly analyser: AnalyserNode | null = null;
  private bus: GainNode;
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
  // voix
  private padOsc: OscillatorNode[] = [];
  private padGain: GainNode;
  private padFilter: BiquadFilterNode;
  private bassF: OscillatorNode[] = [];
  private bassEnv: GainNode;
  private melOsc: OscillatorNode;
  private melEnv: GainNode;
  private percEnv: GainNode;

  constructor(private ctx: AudioContext, dest: AudioNode, probe: boolean) {
    this.rng = makeRng((Date.now() ^ 0x5bd1e995) >>> 0);
    let n = 0;
    const bus = ctx.createGain(); n++;
    bus.gain.value = FLOOR;
    bus.connect(dest);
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
    delay.delayTime.value = ECHO_DELAI;
    const fb = ctx.createGain(); n++;
    fb.gain.value = ECHO_REINJECTION;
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
    this.percEnv = ctx.createGain(); n++;
    this.percEnv.gain.value = FLOOR;
    src.connect(pf); pf.connect(this.percEnv); this.percEnv.connect(bus); src.start();
    this.nodes = n;
  }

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
    try { this.padFilter.frequency.setTargetAtTime(NAPPE_COUPURE[niveauTension(t)], this.ctx.currentTime, 1.2); } catch { /* rien */ }
  }

  get running(): boolean { return this.timer !== null; }

  start(): void {
    if (this.timer) return;
    this.resync();
    this.timer = setInterval(() => this.tick(), PERIODE_MS);
    this.tick();
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.queue.length = 0;
    try {
      const now = this.ctx.currentTime;
      for (const g of [this.bassEnv, this.melEnv, this.percEnv]) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(FLOOR, now, 0.05); }
      this.padGain.gain.cancelScheduledValues(now);
      this.padGain.gain.setTargetAtTime(FLOOR, now, NAPPE_RELACHE / 3);
    } catch { /* rien */ }
    this.padFresh = true;
  }

  /** repart proprement sur une nouvelle mesure, sans notes en retard */
  resync(): void {
    this.queue.length = 0;
    try {
      const now = this.ctx.currentTime;
      for (const g of [this.bassEnv, this.melEnv, this.percEnv]) { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(FLOOR, now); }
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
      const r = nextBar(this.etat, this.tension, this.rng);
      this.etat = r.etat;
      const accord = r.notes.filter((x) => x.voix === 'nappe');
      for (const note of r.notes) {
        if (note.voix === 'nappe') continue;
        this.queue.push({ at: this.nextBarAt + note.t * BEAT, note });
      }
      if (accord.length) this.queue.push({ at: this.nextBarAt, note: accord[0], chord: accord.map((x) => x.midi) });
      this.nextBarAt += BAR;
    }
    this.queue.sort((a, b) => a.at - b.at);
    while (this.queue.length && this.queue[0].at < now + HORIZON) {
      const p = this.queue.shift()!;
      if (p.chord) this.playPad(p.chord, Math.max(p.at, now), p.note.vel);
      else this.play(p.note, Math.max(p.at, now));
    }
  }

  private play(n: Note, T: number): void {
    const dur = n.dur * BEAT;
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
          const g = GAIN_MELODIE * n.vel, e = this.melEnv.gain;
          this.melOsc.frequency.setValueAtTime(hz(n.midi), T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.02);
          e.exponentialRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'perc': {
          const g = GAIN_PERC * n.vel, e = this.percEnv.gain;
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.004);
          e.exponentialRampToValueAtTime(FLOOR, T + dur);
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
