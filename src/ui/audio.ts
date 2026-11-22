/**
 * Sons synthétisés en WebAudio, sans aucun fichier.
 * Le contexte audio n'est créé qu'après un premier geste du joueur (unlock).
 */
export type SfxName =
  | 'pousse' | 'organe' | 'retire' | 'absorbe' | 'tir' | 'tirHumain' | 'acide' | 'mort'
  | 'assaut' | 'repousse' | 'cerveau' | 'evolution' | 'stade' | 'defaite' | 'refus' | 'famine' | 'croissance' | 'jonction';

const MUTE_KEY = 'voracine.muet';
const MAX_VOICES = 10;
/** intervalle minimal (ms) entre deux sons du même nom */
const GAP: Record<SfxName, number> = {
  pousse: 70, organe: 120, retire: 120, absorbe: 260, tir: 75, tirHumain: 95, acide: 200, mort: 110,
  assaut: 3000, repousse: 3000, cerveau: 700, evolution: 300, stade: 1000, defaite: 4000, refus: 250, famine: 6000, croissance: 1500, jonction: 400,
};
/** sons qui passent même quand toutes les voix sont prises */
const PRIORITY = new Set<SfxName>(['assaut', 'defaite', 'stade', 'evolution', 'cerveau', 'famine', 'croissance']);

type Ctor = typeof AudioContext;

export class Sfx {
  muted = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private voices = 0;
  private last = new Map<SfxName, number>();
  private dead = false;

  constructor() {
    try { this.muted = window.localStorage.getItem(MUTE_KEY) === '1'; } catch { this.muted = false; }
  }

  /** À appeler depuis un clic ou une touche : crée ou réveille le contexte audio. */
  unlock(): void {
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
        out.gain.value = this.muted ? 0 : 0.42;
        out.connect(comp); comp.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 0.6);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let seed = 12345;
        for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
        this.ctx = ctx; this.out = out; this.noiseBuf = buf;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => { /* rien */ });
    } catch { this.dead = true; this.ctx = null; }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    try { window.localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* stockage indisponible */ }
    if (this.out && this.ctx) {
      try { this.out.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.02); } catch { /* rien */ }
    }
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    this.voices++;
    o.onended = () => { this.voices--; try { g.disconnect(); } catch { /* rien */ } };
    o.start(t); o.stop(t + dur + 0.02);
  }

  private noise(kind: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0, q = 1): void {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || !this.noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf;
    flt.type = kind; flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.01, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(out);
    this.voices++;
    src.onended = () => { this.voices--; try { g.disconnect(); } catch { /* rien */ } };
    src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.02);
  }

  /** Joue un son. vol : 0..1, pour atténuer ce qui se passe hors de la vue. */
  play(name: SfxName, vol = 1): void {
    if (this.muted || !this.ctx || !this.out || vol <= 0.01) return;
    if (this.ctx.state !== 'running') return;
    const now = performance.now();
    const prev = this.last.get(name);
    if (prev !== undefined && now - prev < GAP[name]) return;
    if (this.voices >= MAX_VOICES && !PRIORITY.has(name)) return;
    this.last.set(name, now);
    const r = 0.92 + Math.random() * 0.16; // légère variation de hauteur
    try {
      switch (name) {
        case 'pousse':
          this.tone('sine', 190 * r, 330 * r, 0.09, 0.16 * vol);
          this.noise('bandpass', 700, 1500, 0.06, 0.05 * vol, 0, 2);
          break;
        case 'organe':
          this.tone('sine', 150, 78, 0.2, 0.34 * vol);
          this.tone('triangle', 420, 640, 0.13, 0.12 * vol, 0.07);
          this.noise('lowpass', 900, 250, 0.14, 0.1 * vol);
          break;
        case 'retire':
          this.noise('bandpass', 1300, 320, 0.16, 0.16 * vol, 0, 1.5);
          this.tone('triangle', 240, 110, 0.14, 0.12 * vol);
          break;
        case 'absorbe':
          this.tone('sine', 660 * r, 900 * r, 0.05, 0.035 * vol);
          break;
        case 'tir':
          this.tone('square', 760 * r, 240 * r, 0.07, 0.05 * vol);
          this.noise('highpass', 2400, 1400, 0.04, 0.05 * vol);
          break;
        case 'tirHumain':
          this.tone('sawtooth', 1250 * r, 300 * r, 0.085, 0.045 * vol);
          break;
        case 'acide':
          this.noise('bandpass', 380, 1700, 0.3, 0.16 * vol, 0, 3);
          this.tone('sine', 230, 120, 0.22, 0.1 * vol);
          break;
        case 'mort':
          this.noise('lowpass', 1100 * r, 180, 0.2, 0.17 * vol);
          this.tone('sine', 130 * r, 55, 0.18, 0.16 * vol);
          break;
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
          this.tone('sine', 105, 42, 0.32, 0.42 * vol);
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
        case 'famine':
          this.tone('sine', 196, 147, 0.5, 0.2);
          this.tone('sine', 147, 98, 0.7, 0.2, 0.45);
          break;
      }
    } catch { /* un son raté ne doit jamais gêner le jeu */ }
  }
}
