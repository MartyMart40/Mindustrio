/**
 * Ambiance sonore de fond propre à chaque biome : bruit filtré, très discret, sans fichier.
 * Voix persistantes (un seul tampon de bruit, deux couches, deux oscillateurs lents) : aucun nœud créé par la suite.
 */
import type { MeteoId } from '../sim/types';
import type { BiomeId } from './musique';
import { cadence, gainsAmbiance, nombreEvenements, type SortieAmbiance } from './ambianceMath';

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
  // grondement sourd du volcan, crépitement de la lave qui refroidit
  volcan: {
    a: { type: 'lowpass', freq: 95, q: 1.4, lfo: 0.07, prof: 0.55, glisse: 0.3, niveau: 1.7 },
    b: { type: 'bandpass', freq: 3400, q: 1.8, lfo: 7.5, prof: 1, glisse: 0.2, niveau: 0.16 },
  },
  // marais toxique : eau lourde et stagnante, bulles qui crèvent par intervalles, bourdonnement de moustiques
  toxique: {
    a: { type: 'lowpass', freq: 240, q: 1.1, lfo: 0.06, prof: 0.45, glisse: 0.25, niveau: 1.1 },
    b: { type: 'bandpass', freq: 520, q: 7, lfo: 0.9, prof: 1, glisse: 0.5, niveau: 0.42 },
  },
  // caverne de cristal : grand silence creux, gouttes d'eau lointaines, résonance cristalline aiguë qui tinte
  cristal: {
    a: { type: 'lowpass', freq: 180, q: 1.6, lfo: 0.05, prof: 0.4, glisse: 0.2, niveau: 1.0 },
    b: { type: 'bandpass', freq: 2600, q: 14, lfo: 0.35, prof: 1, glisse: 0.15, niveau: 0.22 },
  },
  // vent glacé qui siffle sur la neige, souffle long et aigu
  banquise: {
    a: { type: 'bandpass', freq: 640, q: 0.8, lfo: 0.06, prof: 0.7, glisse: 0.45, niveau: 1.1 },
    b: { type: 'bandpass', freq: 3100, q: 4, lfo: 0.13, prof: 0.85, glisse: 0.35, niveau: 0.3 },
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
  /** bus de l'ambiance de biome (baisse un peu la nuit) */
  private jour: GainNode;
  /** voix de météo : vent, sable, grondement, pluie */
  private meteo: { gain: GainNode }[] = [];
  /** voix ponctuelles : clic (gouttes, clapotis, crépitements) et grillon, plus le bourdonnement de nuit */
  private clic: { filtre: BiquadFilterNode; gain: GainNode };
  private grillon: { osc: OscillatorNode; gain: GainNode };
  private bourdon: GainNode;
  private prochain = 0;
  /** derniers gains demandés, lisibles pour les essais */
  gains: SortieAmbiance = { vent: 0, sable: 0, grondement: 0, pluie: 0, jour: 1, nuit: 0, bus: 0 };
  private biome: BiomeId | null = null;

  constructor(private ctx: AudioContext, dest: AudioNode) {
    let n = 0;
    this.master = ctx.createGain(); n++;
    this.master.gain.value = FLOOR;
    this.master.connect(dest);
    this.jour = ctx.createGain(); n++;
    this.jour.connect(this.master);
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
      this.src.connect(filtre); filtre.connect(gain); gain.connect(this.jour);
      lfo.connect(prof); prof.connect(gain.gain);
      lfo.connect(glisse); glisse.connect(filtre.frequency);
      lfo.start();
      this.voix.push({ filtre, gain, lfo, prof, glisse });
    }
    // couche de météo : quatre voix de bruit filtré, seuls les gains bougent (rafales par oscillateur lent)
    const METEO_VOIX: { type: BiquadFilterType; freq: number; q: number; lfo: number; prof: number; glisse: number }[] = [
      { type: 'bandpass', freq: 850, q: 1.4, lfo: 0.17, prof: 0.9, glisse: 0.4 },
      { type: 'bandpass', freq: 3800, q: 3, lfo: 0.43, prof: 0.9, glisse: 0.15 },
      { type: 'lowpass', freq: 130, q: 0.8, lfo: 0.09, prof: 0.4, glisse: 0.25 },
      { type: 'highpass', freq: 2600, q: 0.5, lfo: 0.6, prof: 0.15, glisse: 0 },
    ];
    for (const v of METEO_VOIX) {
      const filtre = ctx.createBiquadFilter(); n++;
      filtre.type = v.type; filtre.frequency.value = v.freq; filtre.Q.value = v.q;
      const mod = ctx.createGain(); n++;
      mod.gain.value = 1 - v.prof / 2;
      const gain = ctx.createGain(); n++;
      gain.gain.value = 0;
      const lfo = ctx.createOscillator(); n++;
      lfo.type = 'sine'; lfo.frequency.value = v.lfo;
      const prof = ctx.createGain(); n++;
      prof.gain.value = v.prof / 2;
      const glisse = ctx.createGain(); n++;
      glisse.gain.value = v.freq * v.glisse;
      this.src.connect(filtre); filtre.connect(mod); mod.connect(gain); gain.connect(this.master);
      lfo.connect(prof); prof.connect(mod.gain);
      lfo.connect(glisse); glisse.connect(filtre.frequency);
      lfo.start();
      this.meteo.push({ gain });
    }
    // voix de clic : bruit bref très filtré, enveloppe posée à la demande
    const cf = ctx.createBiquadFilter(); n++;
    cf.type = 'bandpass'; cf.frequency.value = 3000; cf.Q.value = 2;
    const cg = ctx.createGain(); n++;
    cg.gain.value = 0;
    this.src.connect(cf); cf.connect(cg); cg.connect(this.master);
    this.clic = { filtre: cf, gain: cg };
    // grillon : sinus aigu doux, enveloppes en rafales
    const go = ctx.createOscillator(); n++;
    go.type = 'sine'; go.frequency.value = 4300;
    const gg = ctx.createGain(); n++;
    gg.gain.value = 0;
    go.connect(gg); gg.connect(this.master); go.start();
    this.grillon = { osc: go, gain: gg };
    // bourdonnement grave de nuit
    const bf = ctx.createBiquadFilter(); n++;
    bf.type = 'lowpass'; bf.frequency.value = 160; bf.Q.value = 1.2;
    this.bourdon = ctx.createGain(); n++;
    this.bourdon.gain.value = 0;
    this.src.connect(bf); bf.connect(this.bourdon); this.bourdon.connect(this.master);
    this.src.start();
    this.nodes = n;
  }

  /** niveau 0..1 (0 coupe tout) */
  setLevel(v: number): void {
    this.niveau = Math.max(0, Math.min(1, v));
    try { this.master.gain.setTargetAtTime(Math.max(FLOOR, this.niveau * NIVEAU_MAX), this.ctx.currentTime, 0.4); } catch { /* rien */ }
  }

  /**
   * Météo et nuit, à appeler quelques fois par seconde : ne touche que des gains (lissés) et pose au plus quelques
   * enveloppes sur les voix ponctuelles. `force` 0..1 du fondu de l'épisode, `nuit` 0..1.
   */
  setEtat(kind: MeteoId | undefined, force: number, nuit: number, jourNuit: boolean): void {
    const g = gainsAmbiance({ kind, force, nuit, jourNuit, volume: this.niveau }, NIVEAU_MAX);
    this.gains = g;
    try {
      const now = this.ctx.currentTime;
      this.jour.gain.setTargetAtTime(g.jour, now, 1.5);
      const m = [g.vent, g.sable, g.grondement, g.pluie];
      for (let i = 0; i < 4; i++) this.meteo[i].gain.gain.setTargetAtTime(m[i] * 0.9, now, 0.8);
      this.bourdon.gain.setTargetAtTime(g.nuit * 0.22, now, 1.5);
      if (this.niveau <= 0.001 || now < this.prochain) return;
      const dt = 0.5;
      this.prochain = now + dt;
      const c = cadence(kind, force, nuit, jourNuit);
      for (let k = nombreEvenements(c.goutte, dt, Math.random()); k > 0; k--) this.ping(now + Math.random() * dt, 2200 + Math.random() * 3500, 0.35, 0.03, 4);
      for (let k = nombreEvenements(c.clapot, dt, Math.random()); k > 0; k--) this.ping(now + Math.random() * dt, 500 + Math.random() * 400, 0.55, 0.12, 3);
      for (let k = nombreEvenements(c.crepit, dt, Math.random()); k > 0; k--) this.ping(now + Math.random() * dt, 3500 + Math.random() * 3500, 0.5, 0.015, 2);
      for (let k = nombreEvenements(c.grillon, dt, Math.random(), 2); k > 0; k--) this.rafale(now + Math.random() * dt);
    } catch { /* rien */ }
  }

  /** petit clic de bruit filtré (enveloppe posée sur la voix persistante) */
  private ping(t: number, freq: number, vol: number, dur: number, q: number): void {
    const { filtre, gain } = this.clic;
    filtre.frequency.setValueAtTime(freq, t);
    filtre.Q.setValueAtTime(q, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    gain.gain.setValueAtTime(0, t + dur + 0.005);
  }

  /** rafale de grillon : quelques bips doux et rapprochés */
  private rafale(t: number): void {
    const { osc, gain } = this.grillon;
    osc.frequency.setValueAtTime(3900 + Math.random() * 900, t);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const ti = t + i * 0.075;
      gain.gain.setValueAtTime(0, ti);
      gain.gain.linearRampToValueAtTime(0.03, ti + 0.012);
      gain.gain.linearRampToValueAtTime(0, ti + 0.05);
    }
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
