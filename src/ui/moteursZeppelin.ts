/**
 * Bourdonnement grave des moteurs du Zeppelin-forteresse : un ronflement d'hélices, très bas, qui s'amplifie à son approche.
 * Les nœuds Web Audio n'existent que tant qu'un Zeppelin est assez près : créés à la demande, arrêtés et débranchés ensuite (`dispose`).
 */

/** distance (tuiles) au-delà de laquelle on ne l'entend pas, et en deçà de laquelle il est à pleine force */
export const PORTEE_MOTEURS = 70;
export const PLEIN_MOTEURS = 9;
/** gain maximal de la couche */
export const GAIN_MOTEURS = 0.16;

/** Niveau (0 à 1) des moteurs selon la distance du Zeppelin le plus proche (null : aucun) : croît à l'approche, courbe douce. Pure. */
export function niveauMoteurs(dist: number | null): number {
  if (dist === null || !Number.isFinite(dist)) return 0;
  if (dist >= PORTEE_MOTEURS) return 0;
  if (dist <= PLEIN_MOTEURS) return 1;
  const u = (PORTEE_MOTEURS - dist) / (PORTEE_MOTEURS - PLEIN_MOTEURS);
  return u * u * (3 - 2 * u);
}

/** Hauteur du ronflement (Hz) : un peu plus aiguë de près (les hélices tournent plus vite dans l'oreille). Pure. */
export function hauteurMoteurs(niveau: number): number {
  return 36 + 8 * Math.max(0, Math.min(1, niveau));
}

export class MoteursZeppelin {
  /** nœuds créés, pour les essais (0 une fois libérée) */
  nodes = 0;
  private gain: GainNode;
  private filtre: BiquadFilterNode;
  private osc: OscillatorNode[] = [];
  private tous: AudioNode[] = [];
  private libre = false;

  constructor(private ctx: AudioContext, bus: AudioNode) {
    const mk = <T extends AudioNode>(n: T): T => { this.tous.push(n); return n; };
    this.gain = mk(ctx.createGain());
    this.gain.gain.value = 0.0001;
    this.gain.connect(bus);
    this.filtre = mk(ctx.createBiquadFilter());
    this.filtre.type = 'lowpass'; this.filtre.frequency.value = 150; this.filtre.Q.value = 0.9;
    this.filtre.connect(this.gain);
    // quatre moteurs un peu désaccordés : leur battement donne le ronflement lent des hélices
    for (const [type, f] of [['sawtooth', 36], ['sawtooth', 36.9], ['triangle', 72.4], ['sawtooth', 54.6]] as const) {
      const o = mk(ctx.createOscillator());
      o.type = type; o.frequency.value = f;
      o.connect(this.filtre); o.start();
      this.osc.push(o);
    }
    // pulsation des pales : la tension du gain suit un LFO lent
    const lfo = mk(ctx.createOscillator());
    lfo.type = 'sine'; lfo.frequency.value = 5.2;
    const prof = mk(ctx.createGain());
    prof.gain.value = 0.22;
    lfo.connect(prof); prof.connect(this.gain.gain); lfo.start();
    this.osc.push(lfo);
    this.nodes = this.tous.length;
  }

  /** niveau 0..1 (déjà selon la distance), en fondu sans clic ; `vol` : curseur de volume ambiant */
  regle(niveau: number, vol: number, now: number): void {
    if (this.libre) return;
    try {
      this.gain.gain.setTargetAtTime(Math.max(0.0001, GAIN_MOTEURS * niveau * vol), now, 0.35);
      const f = hauteurMoteurs(niveau);
      this.osc[0].frequency.setTargetAtTime(f, now, 0.5);
      this.osc[1].frequency.setTargetAtTime(f * 1.025, now, 0.5);
      this.osc[2].frequency.setTargetAtTime(f * 2.01, now, 0.5);
      this.osc[3].frequency.setTargetAtTime(f * 1.52, now, 0.5);
      this.filtre.frequency.setTargetAtTime(120 + 140 * niveau, now, 0.5);
    } catch { /* rien */ }
  }

  /** arrête les oscillateurs et débranche tous les nœuds */
  dispose(): void {
    if (this.libre) return;
    this.libre = true;
    for (const n of this.tous) {
      try { if ('stop' in n) (n as OscillatorNode).stop(); } catch { /* déjà arrêté */ }
      try { n.disconnect(); } catch { /* déjà débranché */ }
    }
    this.nodes = 0;
  }
}
