/**
 * Voix Web Audio des couches spéciales de la musique (thème des mégas, Pluie de météores, arpège Néon,
 * nappe cristalline des aurores). Le planning vient de musiqueMegas.ts (calcul pur).
 *
 * Les nœuds sont créés une seule fois à l'activation de la couche, réutilisés pour toutes les notes
 * (enveloppes planifiées, aucune allocation par note), puis débranchés par `libere` quand plus rien ne sonne.
 * Tout passe par le bus de la musique : réglage Musique, coupure du son et suspension sont respectés.
 */
import { coupureTension, ECART_IMPACT_S, frequenceTension, type CoupImpact, type NoteCouche, type ProfilStyleMusique } from './musiqueMegas';

const FLOOR = 0.0001;
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** niveaux de crête de chaque voix avant le gain de son groupe (les notes de base du bus montent à 0,32) */
const CRETE = { cuivre: 0.34, nappe: 0.2, grondement: 0.4, arpege: 0.07, etincelle: 0.1, cristal: 0.06, impact: 0.55, impactBruit: 0.3, drone: 0.1, souffle: 0.07, noctule: 0.11, bourdon: 0.03 };

interface Evt { at: number; note: NoteCouche; dur: number }

export interface NiveauxCouches { megas: number; meteores: number; style: number; cristal: number; noctule?: number; bourdon?: number }

export class CouchesMusique {
  /** nœuds créés, pour les essais (0 une fois libérée) */
  nodes = 0;
  /** secondes passées sans rien à jouer (la couche se libère après un long silence) */
  repos = 0;
  private libre = false;
  private tous: AudioNode[] = [];
  private file: Evt[] = [];
  private dernierImpact = -1e9;
  private alt = 0;
  private niveaux: NiveauxCouches = { megas: 0, meteores: 0, style: 0, cristal: 0 };
  // groupes
  private gMegas: GainNode; private gMet: GainNode; private gStyle: GainNode; private gCristal: GainNode;
  private gNoctule: GainNode; private gBourdon: GainNode;
  // mégas
  private cuivre: OscillatorNode[] = []; private cuivreF: BiquadFilterNode; private cuivreE: GainNode;
  private nappe: OscillatorNode[] = []; private nappeF: BiquadFilterNode; private nappeE: GainNode;
  private gronde: OscillatorNode; private grondeF: BiquadFilterNode; private grondeE: GainNode;
  // météores
  private drone: OscillatorNode; private droneF: BiquadFilterNode; private droneG: GainNode;
  private souffleF: BiquadFilterNode; private souffleG: GainNode;
  private tambour: OscillatorNode; private tambourE: GainNode;
  private chocF: BiquadFilterNode; private chocE: GainNode;
  private etOsc: OscillatorNode[] = []; private etEnv: GainNode[] = [];
  // style et aurores
  private arpOsc: OscillatorNode; private arpF: BiquadFilterNode; private arpE: GainNode;
  private crOsc: OscillatorNode[] = []; private crEnv: GainNode[] = [];
  // nuit : motifs de noctules (trois sinus qui alternent, chute de hauteur) et bourdon d'éclipse (deux sinus sourds)
  private nocOsc: OscillatorNode[] = []; private nocEnv: GainNode[] = [];
  private bourdonOsc: OscillatorNode[] = [];
  private brillance = 1;

  constructor(private ctx: AudioContext, bus: AudioNode, profil: ProfilStyleMusique) {
    const mk = <T extends AudioNode>(n: T): T => { this.tous.push(n); return n; };
    const groupe = (): GainNode => { const g = mk(ctx.createGain()); g.gain.value = FLOOR; g.connect(bus); return g; };
    const env = (dest: AudioNode): GainNode => { const g = mk(ctx.createGain()); g.gain.value = FLOOR; g.connect(dest); return g; };
    const filtre = (type: BiquadFilterType, f: number, q: number, dest: AudioNode): BiquadFilterNode => {
      const b = mk(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b;
    };
    const osc = (type: OscillatorType, f: number, detune: number, dest: AudioNode): OscillatorNode => {
      const o = mk(ctx.createOscillator()); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(dest); o.start(); return o;
    };
    this.gMegas = groupe(); this.gMet = groupe(); this.gStyle = groupe(); this.gCristal = groupe();
    this.gNoctule = groupe(); this.gBourdon = groupe();
    // bruit partagé (une seule source en boucle)
    const len = Math.floor(ctx.sampleRate * 1);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 31337;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    const bruit = mk(ctx.createBufferSource()); bruit.buffer = buf; bruit.loop = true;
    // cuivres graves : deux dents désaccordées sous un passe-bas sourd
    this.cuivreE = env(this.gMegas);
    this.cuivreF = filtre('lowpass', 600, 1, this.cuivreE);
    for (const det of [-8, 8]) this.cuivre.push(osc(profil.cuivre, 65, det, this.cuivreF));
    // nappe aérienne : sinus ou triangles doux, un étage octave
    this.nappeE = env(this.gMegas);
    this.nappeF = filtre('lowpass', 1800, 0.5, this.nappeE);
    this.nappe.push(osc(profil.nappe, 220, -6, this.nappeF), osc(profil.nappe, 220, 6, this.nappeF), osc('sine', 440, 0, this.nappeF));
    // grondement sous-marin : sinus grave plus bruit très filtré
    this.grondeE = env(this.gMegas);
    this.grondeF = filtre('lowpass', 140, 2.5, this.grondeE);
    this.gronde = osc('sine', 40, 0, this.grondeF);
    const grondeBruit = mk(ctx.createGain()); grondeBruit.gain.value = 0.35; bruit.connect(grondeBruit); grondeBruit.connect(this.grondeF);
    // météores : drone qui monte, souffle qui s'ouvre
    this.droneG = env(this.gMet);
    this.droneF = filtre('lowpass', 500, 0.8, this.droneG);
    this.drone = osc('sawtooth', 80, 0, this.droneF);
    this.souffleG = env(this.gMet);
    this.souffleF = filtre('bandpass', 300, 0.9, this.souffleG);
    bruit.connect(this.souffleF);
    // impact : tambour à chute de hauteur et choc de bruit
    this.tambourE = env(this.gMet);
    this.tambour = osc('sine', 80, 0, this.tambourE);
    this.chocE = env(this.gMet);
    this.chocF = filtre('lowpass', 420, 1, this.chocE);
    bruit.connect(this.chocF);
    // étincelles : deux sinus qui alternent (les notes peuvent se chevaucher)
    for (let i = 0; i < 2; i++) { const e = env(this.gMet); this.etEnv.push(e); this.etOsc.push(osc('sine', 1760, 0, e)); }
    // arpège de style
    this.arpE = env(this.gStyle);
    this.arpF = filtre('lowpass', 1400, 2, this.arpE);
    this.arpOsc = osc(profil.arpegeTimbre, 220, 0, this.arpF);
    // nappe cristalline : deux voix qui alternent, chacune faite de deux sinus très proches
    for (let i = 0; i < 2; i++) {
      const e = env(this.gCristal); this.crEnv.push(e);
      this.crOsc.push(osc('sine', 1000, 0, e), osc('sine', 1000, 4, e));
    }
    // noctules : sinus aigus sous un passe-bas doux, jamais au-dessus de 4 kHz
    const nocF = filtre('lowpass', 3200, 0.5, this.gNoctule);
    for (let i = 0; i < 3; i++) { const e = env(nocF); this.nocEnv.push(e); this.nocOsc.push(osc('sine', 1500, 0, e)); }
    // bourdon d'éclipse : tonique et quinte, à peine désaccordées (le battement est très lent)
    const bF = filtre('lowpass', 220, 0.5, this.gBourdon);
    const bg = mk(ctx.createGain()); bg.gain.value = 1; bg.connect(bF);
    const bq = mk(ctx.createGain()); bq.gain.value = 0.4; bq.connect(bF);
    this.bourdonOsc.push(osc('sine', 49, 0, bg), osc('sine', 73.4, 3, bq));
    bruit.start();
    this.nodes = this.tous.length;
    this.applique(profil);
  }

  /** timbres et brillance d'un style (changent sans clic : seuls les types et les coupures bougent) */
  applique(profil: ProfilStyleMusique): void {
    if (this.libre) return;
    this.brillance = profil.brillance;
    try {
      for (const o of this.cuivre) o.type = profil.cuivre;
      for (let i = 0; i < 2; i++) this.nappe[i].type = profil.nappe;
      this.arpOsc.type = profil.arpegeTimbre;
      this.drone.type = profil.id === 'encre' ? 'triangle' : 'sawtooth';
    } catch { /* rien */ }
  }

  /** niveaux de groupe (déjà bornés par la logique pure), en fondu sans clic */
  regle(n: NiveauxCouches, now: number): void {
    if (this.libre) return;
    this.niveaux = n;
    try {
      this.gMegas.gain.setTargetAtTime(Math.max(FLOOR, n.megas), now, 0.4);
      this.gMet.gain.setTargetAtTime(Math.max(FLOOR, n.meteores), now, 0.2);
      this.gStyle.gain.setTargetAtTime(Math.max(FLOOR, n.style), now, 0.4);
      this.gCristal.gain.setTargetAtTime(Math.max(FLOOR, n.cristal), now, 1.5);
      this.gNoctule.gain.setTargetAtTime(Math.max(FLOOR, n.noctule ?? 0), now, 1.5);
      this.gBourdon.gain.setTargetAtTime(Math.max(FLOOR, (n.bourdon ?? 0) * CRETE.bourdon), now, 2);
    } catch { /* rien */ }
  }

  /** hauteur du bourdon d'éclipse (MIDI) : glisse très lentement, sans à-coup */
  bourdon(midi: number, now: number): void {
    if (this.libre) return;
    try {
      this.bourdonOsc[0].frequency.setTargetAtTime(hz(midi), now, 1.5);
      this.bourdonOsc[1].frequency.setTargetAtTime(hz(midi + 7), now, 1.5);
    } catch { /* rien */ }
  }

  /** montée de tension : le drone et le souffle suivent la tension 0..1 (appelé quelques fois par seconde) */
  tension(t: number, racine: number, now: number): void {
    if (this.libre) return;
    try {
      this.drone.frequency.setTargetAtTime(frequenceTension(racine, t), now, 0.5);
      this.droneF.frequency.setTargetAtTime((300 + 900 * t) * this.brillance, now, 0.5);
      this.droneG.gain.setTargetAtTime(Math.max(FLOOR, CRETE.drone * t), now, 0.5);
      this.souffleF.frequency.setTargetAtTime(coupureTension(t) * this.brillance, now, 0.5);
      this.souffleG.gain.setTargetAtTime(Math.max(FLOOR, CRETE.souffle * t * t), now, 0.5);
    } catch { /* rien */ }
  }

  /** met en file des notes de la mesure qui commence à `debut` */
  planifie(notes: readonly NoteCouche[], debut: number, beat: number): void {
    if (this.libre) return;
    for (const n of notes) this.file.push({ at: debut + n.t * beat, note: n, dur: n.dur * beat });
  }

  /** met en file des notes à jouer dès `at` (fanfare), avec leur espacement en secondes */
  jouerDes(notes: readonly NoteCouche[], at: number, beat: number): void {
    this.planifie(notes, at, beat);
  }

  /** joue ce qui tombe avant `horizon` */
  joue(now: number, horizon: number): void {
    if (this.libre) return;
    this.file.sort((a, b) => a.at - b.at);
    while (this.file.length && this.file[0].at < now - 0.25) this.file.shift();
    while (this.file.length && this.file[0].at < horizon) {
      const e = this.file.shift()!;
      this.note(e.note, Math.max(e.at, now), e.dur);
    }
  }

  /** vrai quand il reste des notes en attente */
  get occupee(): boolean { return this.file.length > 0; }

  private note(n: NoteCouche, T: number, dur: number): void {
    const f = hz(n.midi);
    try {
      switch (n.voix) {
        case 'cuivre': {
          const e = this.cuivreE.gain, g = CRETE.cuivre * n.vel;
          this.cuivre[0].frequency.setValueAtTime(f, T); this.cuivre[1].frequency.setValueAtTime(f, T);
          this.cuivreF.frequency.setValueAtTime(420 * this.brillance, T);
          this.cuivreF.frequency.linearRampToValueAtTime(900 * this.brillance, T + Math.min(0.5, dur * 0.4));
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.18);
          e.linearRampToValueAtTime(g * 0.75, T + dur * 0.7);
          e.linearRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'nappe': {
          const e = this.nappeE.gain, g = CRETE.nappe * n.vel;
          for (const o of this.nappe) o.frequency.setValueAtTime(o === this.nappe[2] ? f * 2 : f, T);
          this.nappeF.frequency.setValueAtTime(1500 * this.brillance, T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + Math.min(0.9, dur * 0.35));
          e.linearRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'grondement': {
          const e = this.grondeE.gain, g = CRETE.grondement * n.vel;
          this.gronde.frequency.setValueAtTime(f, T);
          this.grondeF.frequency.setValueAtTime(110 * this.brillance, T);
          this.grondeF.frequency.linearRampToValueAtTime(190 * this.brillance, T + dur * 0.5);
          this.grondeF.frequency.linearRampToValueAtTime(100 * this.brillance, T + dur);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + Math.min(0.7, dur * 0.3));
          e.linearRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'arpege': {
          const e = this.arpE.gain, g = CRETE.arpege * n.vel;
          this.arpOsc.frequency.setValueAtTime(f, T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.006);
          e.exponentialRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'etincelle': {
          const i = this.alt++ % 2, e = this.etEnv[i].gain, g = CRETE.etincelle * n.vel;
          this.etOsc[i].frequency.setValueAtTime(f, T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.008);
          e.exponentialRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'noctule': {
          const i = this.alt++ % 3, e = this.nocEnv[i].gain, g = CRETE.noctule * n.vel, o = this.nocOsc[i];
          o.frequency.setValueAtTime(f, T);
          o.frequency.exponentialRampToValueAtTime(f * 0.96, T + dur);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + 0.03);
          e.exponentialRampToValueAtTime(FLOOR, T + dur);
          break;
        }
        case 'cristal': {
          const i = this.alt++ % 2, e = this.crEnv[i].gain, g = CRETE.cristal * n.vel;
          this.crOsc[i * 2].frequency.setValueAtTime(f, T); this.crOsc[i * 2 + 1].frequency.setValueAtTime(f, T);
          e.setValueAtTime(FLOOR, T);
          e.linearRampToValueAtTime(g, T + Math.min(1.4, dur * 0.35));
          e.linearRampToValueAtTime(FLOOR, T + dur);
          break;
        }
      }
    } catch { /* rien */ }
  }

  /** percussion d'un vrai impact, tout de suite (écart minimal entre deux coups) : tambour grave et choc de bruit */
  impact(c: CoupImpact, now: number): boolean {
    if (this.libre || now - this.dernierImpact < ECART_IMPACT_S) return false;
    this.dernierImpact = now;
    const T = now + 0.01;
    try {
      const e = this.tambourE.gain, g = CRETE.impact * c.vel;
      this.tambour.frequency.cancelScheduledValues(T);
      this.tambour.frequency.setValueAtTime(c.hauteur, T);
      this.tambour.frequency.exponentialRampToValueAtTime(34, T + 0.28);
      e.cancelScheduledValues(T);
      e.setValueAtTime(FLOOR, T);
      e.linearRampToValueAtTime(g, T + 0.006);
      e.exponentialRampToValueAtTime(FLOOR, T + 0.9);
      const k = this.chocE.gain;
      k.cancelScheduledValues(T);
      k.setValueAtTime(FLOOR, T);
      k.linearRampToValueAtTime(CRETE.impactBruit * c.vel, T + 0.004);
      k.exponentialRampToValueAtTime(FLOOR, T + 0.45);
    } catch { return false; }
    return true;
  }

  /** coupe net les notes en attente (arrêt ou resynchronisation) */
  vide(now: number): void {
    this.file.length = 0;
    if (this.libre) return;
    try {
      for (const g of [this.cuivreE, this.nappeE, this.grondeE, this.arpE, ...this.etEnv, ...this.crEnv, ...this.nocEnv]) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(FLOOR, now, 0.05); }
      // le bourdon est continu : on le coupe en fondu (arrêt ou suspension), le prochain réglage le rouvrira
      for (const g of [this.gBourdon, this.gNoctule]) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(FLOOR, now, 0.3); }
    } catch { /* rien */ }
  }

  /** arrête les oscillateurs et débranche tous les nœuds */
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

  get niveauxCourants(): NiveauxCouches { return this.niveaux; }
}
