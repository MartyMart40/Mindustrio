/**
 * Couche de boss de la musique : cuivres synthétiques graves et percussions de marche.
 * Les nœuds Web Audio n'existent que pendant le thème de boss : créés à l'activation,
 * coupés et débranchés à la fin (`libere`). Le planning des notes vient de musiqueBiome.ts (calcul pur).
 */
import { accordVictoire, cuivresBoss, marcheBoss, type CoupBoss, type NoteBoss, type VarianteBoss } from './musiqueBiome';

const FLOOR = 0.0001;
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

type Evt = { at: number; beat: number; note: NoteBoss } | { at: number; beat: number; coup: CoupBoss };

export class CoucheBoss {
  /** nœuds créés, pour les essais (0 une fois libérée) */
  nodes = 0;
  private gain: GainNode;
  private osc: OscillatorNode[] = [];
  private filtre: BiquadFilterNode;
  private env: GainNode;
  private drum: OscillatorNode;
  private drumEnv: GainNode;
  private bruit: AudioBufferSourceNode;
  private bruitFiltre: BiquadFilterNode;
  private bruitEnv: GainNode;
  private tous: AudioNode[] = [];
  private file: Evt[] = [];
  private mesure = 0;
  private victoireEnCours = false;
  private libre = false;
  /** thème en cours : la marche des Mécha et Croiseur, ou la valse lourde du Zeppelin */
  variante: VarianteBoss = 'marche';

  constructor(private ctx: AudioContext, bus: AudioNode) {
    const mk = <T extends AudioNode>(n: T): T => { this.tous.push(n); return n; };
    this.gain = mk(ctx.createGain());
    this.gain.gain.value = FLOOR;
    this.gain.connect(bus);
    // cuivres : 3 dents de scie sous un passe-bas sourd, une enveloppe
    this.filtre = mk(ctx.createBiquadFilter());
    this.filtre.type = 'lowpass'; this.filtre.frequency.value = 650; this.filtre.Q.value = 1.1;
    this.env = mk(ctx.createGain());
    this.env.gain.value = FLOOR;
    this.filtre.connect(this.env); this.env.connect(this.gain);
    for (let i = 0; i < 3; i++) {
      const o = mk(ctx.createOscillator());
      o.type = 'sawtooth'; o.detune.value = i === 0 ? -9 : i === 1 ? 9 : 0; o.frequency.value = 65;
      o.connect(this.filtre); o.start();
      this.osc.push(o);
    }
    // grosse caisse : triangle à chute de hauteur
    this.drumEnv = mk(ctx.createGain());
    this.drumEnv.gain.value = FLOOR;
    this.drumEnv.connect(this.gain);
    this.drum = mk(ctx.createOscillator());
    this.drum.type = 'triangle'; this.drum.frequency.value = 60;
    this.drum.connect(this.drumEnv); this.drum.start();
    // caisse claire sourde : bruit filtré en boucle
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 424242;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    this.bruit = mk(ctx.createBufferSource());
    this.bruit.buffer = buf; this.bruit.loop = true;
    this.bruitFiltre = mk(ctx.createBiquadFilter());
    this.bruitFiltre.type = 'bandpass'; this.bruitFiltre.frequency.value = 1500; this.bruitFiltre.Q.value = 0.8;
    this.bruitEnv = mk(ctx.createGain());
    this.bruitEnv.gain.value = FLOOR;
    this.bruit.connect(this.bruitFiltre); this.bruitFiltre.connect(this.bruitEnv); this.bruitEnv.connect(this.gain);
    this.bruit.start();
    this.nodes = this.tous.length;
  }

  /** niveau de la couche (déjà borné par niveauBoss), en fondu sans clic */
  regle(niveau: number, now: number): void {
    if (this.libre) return;
    try { this.gain.gain.setTargetAtTime(Math.max(FLOOR, niveau), now, 0.3); } catch { /* rien */ }
  }

  /** met en file la mesure qui commence à `debut` (rien pendant l'accord de victoire) */
  planifie(debut: number, beat: number, racine: number): void {
    if (this.libre || this.victoireEnCours) return;
    const m = this.mesure++;
    for (const note of cuivresBoss(racine, m, this.variante)) this.file.push({ at: debut + note.t * beat, note, beat });
    for (const coup of marcheBoss(m, this.variante)) this.file.push({ at: debut + coup.t * beat, coup, beat });
  }

  /** joue ce qui tombe avant `horizon` */
  joue(now: number, horizon: number, beat: number): void {
    if (this.libre) return;
    this.file.sort((a, b) => a.at - b.at);
    while (this.file.length && this.file[0].at < now - 0.25) this.file.shift();
    while (this.file.length && this.file[0].at < horizon) {
      const e = this.file.shift()!;
      const T = Math.max(e.at, now);
      if ('note' in e) this.cuivre(e.note, T, e.beat); else this.frappe(e.coup, T, e.beat);
    }
  }

  private cuivre(n: NoteBoss, T: number, beat: number): void {
    const dur = n.dur * beat, f = hz(n.midi), e = this.env.gain;
    try {
      this.osc[0].frequency.setValueAtTime(f, T);
      this.osc[1].frequency.setValueAtTime(f, T);
      this.osc[2].frequency.setValueAtTime(f / 2, T);
      e.setValueAtTime(FLOOR, T);
      e.linearRampToValueAtTime(0.5 * n.vel, T + 0.07);
      e.linearRampToValueAtTime(0.4 * n.vel, T + dur * 0.7);
      e.linearRampToValueAtTime(FLOOR, T + dur * 0.97);
    } catch { /* rien */ }
  }

  private frappe(c: CoupBoss, T: number, beat: number): void {
    const dur = c.dur * beat;
    try {
      if (c.voix === 'grosse') {
        const e = this.drumEnv.gain;
        this.drum.frequency.setValueAtTime(110, T);
        this.drum.frequency.exponentialRampToValueAtTime(48, T + 0.12);
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(c.vel, T + 0.006);
        e.exponentialRampToValueAtTime(FLOOR, T + dur);
      } else {
        const e = this.bruitEnv.gain;
        e.setValueAtTime(FLOOR, T);
        e.linearRampToValueAtTime(0.3 * c.vel, T + 0.004);
        e.exponentialRampToValueAtTime(FLOOR, T + dur);
      }
    } catch { /* rien */ }
  }

  /** accord de victoire : la marche s'arrête, les cuivres tiennent un accord majeur (enveloppe douce, sans clic) */
  victoire(T: number, racine: number, duree: number): void {
    if (this.libre) return;
    this.victoireEnCours = true;
    this.file.length = 0;
    try {
      const e = this.env.gain;
      const midis = accordVictoire(racine);
      for (let i = 0; i < 3; i++) this.osc[i].frequency.setValueAtTime(hz(midis[i]), T);
      this.filtre.frequency.setValueAtTime(650, T);
      this.filtre.frequency.linearRampToValueAtTime(1400, T + 0.4);
      e.cancelScheduledValues(T);
      e.setTargetAtTime(0.45, T, 0.08);
      e.setValueAtTime(0.45, T + duree * 0.75);
      e.linearRampToValueAtTime(FLOOR, T + duree);
      const g = this.drumEnv.gain;
      g.cancelScheduledValues(T);
      g.setTargetAtTime(FLOOR, T, 0.05);
      g.setValueAtTime(FLOOR, T + 0.4);
      g.linearRampToValueAtTime(0.9, T + 0.405);
      g.exponentialRampToValueAtTime(FLOOR, T + 1.2);
      this.drum.frequency.setValueAtTime(110, T + 0.4);
      this.drum.frequency.exponentialRampToValueAtTime(48, T + 0.52);
    } catch { /* rien */ }
  }

  /** coupe net les notes en attente (arrêt ou resynchronisation) */
  vide(now: number): void {
    this.file.length = 0;
    if (this.libre) return;
    try {
      for (const g of [this.env, this.drumEnv, this.bruitEnv]) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(FLOOR, now, 0.05); }
    } catch { /* rien */ }
  }

  /** arrête les oscillateurs et débranche tous les nœuds : la couche ne sert plus */
  libere(): void {
    if (this.libre) return;
    this.libre = true;
    this.file.length = 0;
    for (const n of this.tous) {
      try { if ('stop' in n) (n as OscillatorNode).stop(); } catch { /* déjà arrêté */ }
      try { n.disconnect(); } catch { /* déjà débranché */ }
    }
    this.nodes = 0;
  }
}
