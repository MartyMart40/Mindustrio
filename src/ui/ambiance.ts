/**
 * Ambiance sonore de fond propre à chaque biome : bruit filtré, très discret, sans fichier.
 * Voix persistantes (un seul tampon de bruit, deux couches, deux oscillateurs lents) : aucun nœud créé par la suite.
 */
import type { BiomeId } from './musique';

/** une couche : un bruit filtré dont le niveau (et un peu la fréquence) respire */
export interface Couche {
  type: BiquadFilterType;
  freq: number;
  q: number;
  /** vitesse de la respiration (Hz) */
  lfo: number;
  /** profondeur sur le niveau, 0..1 */
  prof: number;
  /** variation de la fréquence du filtre, en fraction de freq */
  glisse: number;
  /** niveau de la couche */
  niveau: number;
}
export interface Decor { a: Couche; b: Couche }

export const DECORS: Record<BiomeId, Decor> = {
  // vent doux dans les herbes, un peu de frémissement aigu
  prairie: {
    a: { type: 'bandpass', freq: 500, q: 0.6, lfo: 0.12, prof: 0.5, glisse: 0.3, niveau: 1 },
    b: { type: 'highpass', freq: 4200, q: 0.5, lfo: 0.3, prof: 0.8, glisse: 0, niveau: 0.18 },
  },
  // eau qui clapote entre les roseaux
  marais: {
    a: { type: 'lowpass', freq: 320, q: 0.7, lfo: 0.08, prof: 0.4, glisse: 0.2, niveau: 1 },
    b: { type: 'bandpass', freq: 900, q: 4, lfo: 1.7, prof: 0.95, glisse: 0.25, niveau: 0.5 },
  },
  // vent sec et sable qui court
  steppe: {
    a: { type: 'bandpass', freq: 1200, q: 1.2, lfo: 0.07, prof: 0.7, glisse: 0.35, niveau: 0.9 },
    b: { type: 'highpass', freq: 5200, q: 0.5, lfo: 0.2, prof: 0.9, glisse: 0, niveau: 0.2 },
  },
  // vent d'altitude qui hurle et siffle
  massif: {
    a: { type: 'bandpass', freq: 380, q: 0.9, lfo: 0.05, prof: 0.6, glisse: 0.5, niveau: 1.1 },
    b: { type: 'bandpass', freq: 1900, q: 6, lfo: 0.09, prof: 0.8, glisse: 0.3, niveau: 0.45 },
  },
  // feuillage, insectes
  jungle: {
    a: { type: 'lowpass', freq: 650, q: 0.7, lfo: 0.2, prof: 0.5, glisse: 0.2, niveau: 0.9 },
    b: { type: 'bandpass', freq: 4300, q: 5, lfo: 5.2, prof: 0.95, glisse: 0.04, niveau: 0.4 },
  },
  // grondement de fond, braises qui grésillent
  cendres: {
    a: { type: 'lowpass', freq: 190, q: 0.8, lfo: 0.06, prof: 0.5, glisse: 0.3, niveau: 1.3 },
    b: { type: 'highpass', freq: 6000, q: 0.5, lfo: 11, prof: 1, glisse: 0, niveau: 0.22 },
  },
};

/** niveau maximal du bus (curseur à 100 %) : l'ambiance reste sous les bruitages */
export const NIVEAU_MAX = 0.1;
const FLOOR = 0.0001;

export class Ambiance {
  /** nombre de nœuds créés, pour les essais */
  readonly nodes: number;
  private master: GainNode;
  private src: AudioBufferSourceNode;
  private voix: { filtre: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode; prof: GainNode; glisse: GainNode }[] = [];
  private niveau = 0;
  private biome: BiomeId | null = null;

  constructor(private ctx: AudioContext, dest: AudioNode) {
    let n = 0;
    this.master = ctx.createGain(); n++;
    this.master.gain.value = FLOOR;
    this.master.connect(dest);
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate); n++;
    const d = buf.getChannelData(0);
    let seed = 424242;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    this.src = ctx.createBufferSource(); n++;
    this.src.buffer = buf; this.src.loop = true;
    for (let i = 0; i < 2; i++) {
      const filtre = ctx.createBiquadFilter(); n++;
      const gain = ctx.createGain(); n++;
      gain.gain.value = 0.5;
      const lfo = ctx.createOscillator(); n++;
      lfo.type = 'sine'; lfo.frequency.value = 0.1;
      const prof = ctx.createGain(); n++;
      const glisse = ctx.createGain(); n++;
      this.src.connect(filtre); filtre.connect(gain); gain.connect(this.master);
      lfo.connect(prof); prof.connect(gain.gain);
      lfo.connect(glisse); glisse.connect(filtre.frequency);
      lfo.start();
      this.voix.push({ filtre, gain, lfo, prof, glisse });
    }
    this.src.start();
    this.nodes = n;
  }

  /** niveau 0..1 (0 coupe tout) */
  setLevel(v: number): void {
    this.niveau = Math.max(0, Math.min(1, v));
    try { this.master.gain.setTargetAtTime(Math.max(FLOOR, this.niveau * NIVEAU_MAX), this.ctx.currentTime, 0.4); } catch { /* rien */ }
  }

  get biomeCourant(): BiomeId | null { return this.biome; }

  /** change de décor (fondu lent, sauf au tout premier réglage) */
  setBiome(id: string): void {
    const b: BiomeId = id in DECORS ? (id as BiomeId) : 'prairie';
    if (b === this.biome) return;
    const premier = this.biome === null;
    this.biome = b;
    try {
      const now = this.ctx.currentTime;
      const dec = DECORS[b];
      [dec.a, dec.b].forEach((c, i) => {
        const v = this.voix[i];
        const tc = premier ? 0.01 : 1.2;
        v.filtre.type = c.type;
        v.filtre.Q.setTargetAtTime(c.q, now, tc);
        v.filtre.frequency.setTargetAtTime(c.freq, now, tc);
        v.lfo.frequency.setTargetAtTime(c.lfo, now, tc);
        v.gain.gain.setTargetAtTime(c.niveau * (1 - c.prof * 0.5), now, tc);
        v.prof.gain.setTargetAtTime(c.niveau * c.prof * 0.5, now, tc);
        v.glisse.gain.setTargetAtTime(c.freq * c.glisse, now, tc);
      });
    } catch { /* rien */ }
  }
}
