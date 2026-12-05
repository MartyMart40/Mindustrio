/**
 * Couche d'ambiance « essaim » : bourdonnement des volants, grouillement des rampants, ronron des méga-bibittes.
 * Tous les nœuds sont créés une fois (oscillateurs et bruit en boucle) ; seuls des gains et des fréquences lissés
 * bougent, quelques fois par seconde, d'après ce qui est à l'écran. dispose() libère tout.
 * La logique (courbes, plafonds) est dans voixBibittesMath.ts.
 */
import { PARTS_ESSAIM, PIC_ESSAIM } from './mixage';
import { gainsEssaim, niveauGlobalEssaim, type GainsEssaim, type Visibles } from './voixBibittesMath';

const FLOOR = 0.0001;
const NUL: GainsEssaim = { bourdon: 0, pattes: 0, ronron: 0, battement: 7, ecart: 6, fourmille: 9 };

export class VoixBibittes {
  /** nombre de nœuds créés, pour les essais */
  readonly nodes: number;
  /** derniers gains demandés, lisibles pour les essais */
  gains: GainsEssaim = NUL;
  private master: GainNode;
  private niveau = 0;
  private bourdon: GainNode;
  private pattes: GainNode;
  private ronron: GainNode;
  private ailes: OscillatorNode[] = [];
  private battement: OscillatorNode;
  private fourmille: OscillatorNode[] = [];
  private sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
  private tous: AudioNode[] = [];
  private vivant = true;

  constructor(private ctx: AudioContext, dest: AudioNode) {
    let n = 0;
    const noeud = <T extends AudioNode>(x: T): T => { n++; this.tous.push(x); return x; };
    const osc = (type: OscillatorType, freq: number): OscillatorNode => {
      const o = noeud(ctx.createOscillator());
      o.type = type; o.frequency.value = freq;
      this.sources.push(o);
      return o;
    };
    this.master = noeud(ctx.createGain());
    this.master.gain.value = FLOOR;
    this.master.connect(dest);
    // bruit partagé (2 s en boucle)
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate); n++;
    const d = buf.getChannelData(0);
    let seed = 777001;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    const bruit = noeud(ctx.createBufferSource());
    bruit.buffer = buf; bruit.loop = true;
    this.sources.push(bruit);

    // bourdon des volants : trois ailes désaccordées, hachées par un battement, et un souffle fin
    const bb = noeud(ctx.createGain()); bb.gain.value = 1.6;
    const bf = noeud(ctx.createBiquadFilter()); bf.type = 'lowpass'; bf.frequency.value = 1100; bf.Q.value = 0.8;
    this.bourdon = noeud(ctx.createGain()); this.bourdon.gain.value = 0;
    for (const f of [188, 203, 221]) { const o = osc('sawtooth', f); o.connect(bf); this.ailes.push(o); }
    bf.connect(bb); bb.connect(this.bourdon);
    const sf = noeud(ctx.createBiquadFilter()); sf.type = 'bandpass'; sf.frequency.value = 1900; sf.Q.value = 2.5;
    const sg = noeud(ctx.createGain()); sg.gain.value = 0.35;
    bruit.connect(sf); sf.connect(sg); sg.connect(bb);
    this.battement = osc('sine', 7);
    const bp = noeud(ctx.createGain()); bp.gain.value = 0.38;
    this.battement.connect(bp); bp.connect(bb.gain);
    this.bourdon.connect(this.master);

    // grouillement des rampants : bruit de pattes, haché par deux oscillateurs lents non commensurables
    const pf = noeud(ctx.createBiquadFilter()); pf.type = 'bandpass'; pf.frequency.value = 3600; pf.Q.value = 1.3;
    const ph = noeud(ctx.createBiquadFilter()); ph.type = 'highpass'; ph.frequency.value = 1800; ph.Q.value = 0.5;
    const pg = noeud(ctx.createGain()); pg.gain.value = 8;
    this.pattes = noeud(ctx.createGain()); this.pattes.gain.value = 0;
    bruit.connect(pf); pf.connect(ph); ph.connect(pg); pg.connect(this.pattes);
    for (const k of [1, 1.618]) {
      const o = osc('sine', 9 * k);
      const dg = noeud(ctx.createGain()); dg.gain.value = 0.3;
      o.connect(dg); dg.connect(pg.gain);
      this.fourmille.push(o);
    }
    this.pattes.connect(this.master);

    // ronron des méga : deux graves un peu désaccordés, respiration lente
    const rf = noeud(ctx.createBiquadFilter()); rf.type = 'lowpass'; rf.frequency.value = 150; rf.Q.value = 1;
    const rg = noeud(ctx.createGain()); rg.gain.value = 1.8;
    this.ronron = noeud(ctx.createGain()); this.ronron.gain.value = 0;
    osc('sine', 46).connect(rf);
    osc('triangle', 69.5).connect(rf);
    osc('sawtooth', 92.4).connect(rf);
    rf.connect(rg); rg.connect(this.ronron);
    const rl = osc('sine', 0.55);
    const rp = noeud(ctx.createGain()); rp.gain.value = 0.25;
    rl.connect(rp); rp.connect(rg.gain);
    this.ronron.connect(this.master);

    for (const s of this.sources) s.start();
    this.nodes = n;
  }

  /** curseur Ambiance 0..1 (0 coupe tout) */
  setLevel(v: number): void {
    this.niveau = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    this.appliquer(this.gains, 0.4);
  }

  /** À appeler quelques fois par seconde avec le décompte des bibittes visibles. */
  setVisibles(v: Visibles): void {
    this.gains = gainsEssaim(v);
    this.appliquer(this.gains, 0.6);
  }

  private appliquer(g: GainsEssaim, tc: number): void {
    if (!this.vivant) return;
    try {
      const now = this.ctx.currentTime;
      const [pb, pp, pr] = PARTS_ESSAIM;
      this.master.gain.setTargetAtTime(Math.max(FLOOR, this.niveau * PIC_ESSAIM), now, 0.4);
      this.bourdon.gain.setTargetAtTime(g.bourdon * pb, now, tc);
      this.pattes.gain.setTargetAtTime(g.pattes * pp, now, tc);
      this.ronron.gain.setTargetAtTime(g.ronron * pr, now, 1.2);
      this.battement.frequency.setTargetAtTime(g.battement, now, 1);
      this.ailes.forEach((o, i) => o.detune.setTargetAtTime((i - 1) * g.ecart, now, 1));
      this.fourmille.forEach((o, i) => o.frequency.setTargetAtTime(g.fourmille * (i === 0 ? 1 : 1.618), now, 1));
    } catch { /* rien */ }
  }

  /** niveau global courant (0 à 1) de la couche, avant le curseur Ambiance : pour les essais */
  get niveauCouche(): number { return niveauGlobalEssaim(this.gains); }

  /** Arrête et déconnecte tous les nœuds. */
  dispose(): void {
    if (!this.vivant) return;
    this.vivant = false;
    for (const s of this.sources) { try { s.stop(); } catch { /* déjà arrêté */ } }
    for (const x of this.tous) { try { x.disconnect(); } catch { /* rien */ } }
  }
}
