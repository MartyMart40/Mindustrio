/**
 * Nappe spatiale de la carte galactique : un accord tenu, très doux, qui respire lentement, avec un souffle
 * de vide filtré. Les nœuds Web Audio n'existent que tant que la carte est à l'écran : créés à l'ouverture,
 * éteints en fondu puis débranchés à la fermeture (`dispose`). Suit le curseur Ambiance.
 */
import { PIC_NAPPE, PARTS_NAPPE } from './mixage';

/** Accord de la nappe (Hz) : quinte creuse et neuvième, sans tierce, pour rester neutre sous toutes les planètes. */
export const ACCORD_NAPPE: readonly number[] = [55, 82.41, 123.47, 164.81];
/** Durée du fondu de sortie, en secondes. */
export const FONDU_NAPPE = 0.6;

/** Gain de la nappe selon le curseur Ambiance (0 à 1) : nul en muet, jamais au-dessus du pic. Pure. */
export function niveauNappe(ambiance: number, muet: boolean): number {
  if (muet || !(ambiance > 0)) return 0;
  return PIC_NAPPE * Math.min(1, ambiance / 0.4);
}

export class NappeSpatiale {
  /** nœuds créés, pour les essais (0 une fois libérée) */
  nodes = 0;
  private gain: GainNode;
  private tous: AudioNode[] = [];
  private libre = false;

  constructor(private ctx: AudioContext, bus: AudioNode, bruit: AudioBuffer | null) {
    const mk = <T extends AudioNode>(n: T): T => { this.tous.push(n); return n; };
    this.gain = mk(ctx.createGain());
    this.gain.gain.value = 0.0001;
    this.gain.connect(bus);
    const filtre = mk(ctx.createBiquadFilter());
    filtre.type = 'lowpass'; filtre.frequency.value = 520; filtre.Q.value = 0.5;
    const voix = mk(ctx.createGain());
    voix.gain.value = PARTS_NAPPE[0];
    filtre.connect(voix); voix.connect(this.gain);
    // chaque note est doublée, à peine désaccordée : le battement fait respirer l'accord
    ACCORD_NAPPE.forEach((f, i) => {
      for (const d of [-0.18, 0.21]) {
        const o = mk(ctx.createOscillator());
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f * (1 + d / 100 * (i + 1));
        const g = mk(ctx.createGain());
        g.gain.value = 0.32 / (i + 1.4);
        o.connect(g); g.connect(filtre); o.start();
      }
    });
    // le filtre s'ouvre et se referme très lentement
    const lfo = mk(ctx.createOscillator());
    lfo.type = 'sine'; lfo.frequency.value = 0.07;
    const prof = mk(ctx.createGain());
    prof.gain.value = 180;
    lfo.connect(prof); prof.connect(filtre.frequency); lfo.start();
    // souffle du vide
    if (bruit) {
      const src = mk(ctx.createBufferSource());
      src.buffer = bruit; src.loop = true;
      const bp = mk(ctx.createBiquadFilter());
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
      const gs = mk(ctx.createGain());
      gs.gain.value = PARTS_NAPPE[1] * 0.5;
      src.connect(bp); bp.connect(gs); gs.connect(this.gain); src.start();
    }
    this.nodes = this.tous.length;
  }

  /** niveau (gain) en fondu lent, sans clic */
  regle(niveau: number, now: number): void {
    if (this.libre) return;
    try { this.gain.gain.setTargetAtTime(Math.max(0.0001, niveau), now, 0.5); } catch { /* rien */ }
  }

  /** fondu de sortie, puis arrêt des oscillateurs et débranchement de tous les nœuds */
  dispose(): void {
    if (this.libre) return;
    this.libre = true;
    const fin = (): void => {
      for (const n of this.tous) {
        try { if ('stop' in n) (n as OscillatorNode).stop(); } catch { /* déjà arrêté */ }
        try { n.disconnect(); } catch { /* déjà débranché */ }
      }
    };
    try {
      this.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, FONDU_NAPPE / 4);
      setTimeout(fin, FONDU_NAPPE * 1000 + 100);
    } catch { fin(); }
    this.nodes = 0;
  }
}
