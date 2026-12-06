/**
 * Moteur des bruitages ponctuels (WebAudio, aucun fichier) : primitives de synthèse (ton, FM douce, bruit filtré,
 * craquements), un bus par catégorie, une réverbération courte partagée (un seul ConvolverNode, créé une fois).
 * Un son ouvre un groupe (volume, passe-bas de distance, panoramique : trois nœuds au plus pour toutes ses couches) ;
 * chaque couche se libère à la fin de sa source, le groupe à la fin de sa dernière couche. Les nœuds vivants sont comptés.
 * Les décisions (catégories, atténuation, limites) sont dans bruitages.ts.
 */
import { CATEGORIES, COUPURE_MAX, ENVOI_REVERB, SEUIL_FILTRE, type Categorie } from './bruitages';
import { COUPE_GRAVE_HZ, enveloppeSfx } from './niveauxSfx';

interface Groupe {
  entree: GainNode;
  noeuds: AudioNode[];
  restant: number;
  ferme: boolean;
}

/** durée de la réponse de la réverbération (s) et constante de décroissance */
const REVERB_S = 0.34;
const REVERB_TAU = 0.075;
/** niveau du retour de réverbération */
const REVERB_RETOUR = 0.9;

export class Bruiteur {
  /** sources en cours (une par couche) */
  couches = 0;
  /** nœuds vivants des sons ponctuels (hors nœuds fixes), et leur pic depuis le dernier remiseDuPic() */
  vivants = 0;
  picVivants = 0;
  /** nœuds ponctuels créés depuis le début */
  crees = 0;
  /** nœuds fixes : bus, envois, réverbération */
  readonly fixes: number;
  /** facteur de niveau des couches à venir (mixage du son en cours) */
  echelle = 1;
  /** facteur de durée des couches à venir (variation) et retard commun (richesse d'un groupe) */
  etire = 1;
  retard = 0;
  /** décalage de lecture du bruit, 0..1 (variation) */
  decalage = 0;
  /** fin (s, horloge du contexte) de la couche la plus tardive depuis le dernier ouvrir() */
  fin = 0;

  private bus = new Map<Categorie, GainNode>();
  private fixesListe: AudioNode[] = [];
  private groupe: Groupe | null = null;
  private craquement: AudioBuffer;
  private vivant = true;

  constructor(private ctx: AudioContext, sortie: AudioNode, private bruitBuf: AudioBuffer) {
    const fixe = <T extends AudioNode>(n: T): T => { this.fixesListe.push(n); return n; };
    // coupe les sous-graves inaudibles (et tout décalage continu) avant la sortie : bus et réverbération passent par là
    const grave = fixe(ctx.createBiquadFilter());
    grave.type = 'highpass'; grave.frequency.value = COUPE_GRAVE_HZ; grave.Q.value = 0.5;
    grave.connect(sortie);
    const conv = fixe(ctx.createConvolver());
    conv.normalize = false;
    conv.buffer = reponseReverb(ctx);
    const retour = fixe(ctx.createGain());
    retour.gain.value = REVERB_RETOUR;
    conv.connect(retour); retour.connect(grave);
    for (const c of CATEGORIES) {
      const b = fixe(ctx.createGain());
      b.connect(grave);
      const envoi = fixe(ctx.createGain());
      envoi.gain.value = ENVOI_REVERB[c];
      b.connect(envoi); envoi.connect(conv);
      this.bus.set(c, b);
    }
    this.craquement = tamponCraquements(ctx);
    this.fixes = this.fixesListe.length;
  }

  private compte(n: number): void {
    this.crees += n; this.vivants += n;
    if (this.vivants > this.picVivants) this.picVivants = this.vivants;
  }

  remiseDuPic(): void { this.picVivants = this.vivants; }

  /**
   * Ouvre un son : toutes les couches jusqu'à fermer() passent par un même gain (volume, distance), un passe-bas
   * si la coupure est basse, un panoramique s'il n'est pas centré.
   */
  ouvrir(cat: Categorie, gain: number, pan: number, coupure: number): void {
    this.fermer();
    this.fin = 0;
    const ctx = this.ctx;
    const bus = this.bus.get(cat);
    if (!this.vivant || !bus) return;
    const entree = ctx.createGain();
    entree.gain.value = Math.max(0, Number.isFinite(gain) ? gain : 1);
    const noeuds: AudioNode[] = [entree];
    let fil: AudioNode = entree;
    if (coupure < SEUIL_FILTRE) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = 0.5;
      f.frequency.value = Math.max(200, Math.min(COUPURE_MAX, coupure));
      fil.connect(f); fil = f; noeuds.push(f);
    }
    if (pan !== 0 && Number.isFinite(pan) && typeof ctx.createStereoPanner === 'function') {
      try {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        fil.connect(p); fil = p; noeuds.push(p);
      } catch { /* pas de panoramique */ }
    }
    fil.connect(bus);
    this.compte(noeuds.length);
    this.groupe = { entree, noeuds, restant: 0, ferme: false };
  }

  /** Ferme le son en cours : ses nœuds partiront avec sa dernière couche (tout de suite s'il n'en a aucune). */
  fermer(): void {
    const g = this.groupe;
    this.groupe = null;
    this.echelle = 1; this.etire = 1; this.retard = 0; this.decalage = 0;
    if (!g) return;
    g.ferme = true;
    if (g.restant <= 0) this.libereGroupe(g);
  }

  private libereGroupe(g: Groupe): void {
    for (const n of g.noeuds) { try { n.disconnect(); } catch { /* rien */ } }
    this.vivants -= g.noeuds.length;
    g.noeuds.length = 0;
  }

  /** Branche une couche (sa source et ses nœuds) au son en cours, ou droit au bus d'ambiance, et prépare sa libération. */
  private couche(source: AudioScheduledSourceNode, sortie: AudioNode, noeuds: AudioNode[], t: number, dur: number, autres: AudioScheduledSourceNode[] = [], depart = -1): void {
    const g = this.groupe;
    const dest = g ? g.entree : this.bus.get('ambiant');
    if (!dest) return;
    sortie.connect(dest);
    this.compte(noeuds.length);
    this.couches++;
    if (g) g.restant++;
    const fin = t + dur + 0.02;
    if (fin > this.fin) this.fin = fin;
    source.onended = () => {
      this.couches--;
      for (const n of noeuds) { try { n.disconnect(); } catch { /* rien */ } }
      this.vivants -= noeuds.length;
      if (g) { g.restant--; if (g.restant <= 0 && g.ferme) this.libereGroupe(g); }
    };
    if (depart >= 0) (source as AudioBufferSourceNode).start(t, depart); else source.start(t);
    source.stop(fin);
    for (const a of autres) { a.start(t); a.stop(fin); }
  }

  private enveloppe(g: GainNode, t: number, dur: number, vol: number, attaque: number): void {
    const e = enveloppeSfx(dur, vol, attaque);
    g.gain.setValueAtTime(e.plancher, t);
    g.gain.exponentialRampToValueAtTime(e.pic, t + e.attaque);
    g.gain.exponentialRampToValueAtTime(e.plancher, t + dur);
  }

  /** Oscillateur simple qui glisse de f0 à f1. */
  ton(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, attaque = 0.012): void {
    if (!this.vivant) return;
    const ctx = this.ctx;
    dur *= this.etire;
    const t = ctx.currentTime + this.retard + delay * this.etire;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this.enveloppe(g, t, dur, vol * this.echelle, attaque);
    o.connect(g);
    this.couche(o, g, [o, g], t, dur);
  }

  /**
   * FM douce : une porteuse qui glisse de f0 à f1, modulée par un oscillateur de fréquence f x rapport.
   * Un rapport très bas (0,05 à 0,2) donne un gargouillis, un rapport inharmonique (1,41 ; 2,76) du métal.
   * L'indice (profondeur relative) retombe pendant le son : l'attaque est riche, la queue pure.
   */
  fm(f0: number, f1: number, rapport: number, indice: number, dur: number, vol: number, delay = 0, attaque = 0.008, type: OscillatorType = 'sine'): void {
    if (!this.vivant) return;
    const ctx = this.ctx;
    dur *= this.etire;
    const t = ctx.currentTime + this.retard + delay * this.etire;
    const o = ctx.createOscillator(), m = ctx.createOscillator(), prof = ctx.createGain(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    m.type = 'sine';
    m.frequency.setValueAtTime(Math.max(1, f0 * rapport), t);
    if (f1 !== f0) m.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * rapport), t + dur);
    const p0 = Math.max(0.01, f0 * indice);
    prof.gain.setValueAtTime(p0, t);
    prof.gain.exponentialRampToValueAtTime(Math.max(0.005, p0 * 0.25), t + dur);
    m.connect(prof); prof.connect(o.frequency);
    this.enveloppe(g, t, dur, vol * this.echelle, attaque);
    o.connect(g);
    this.couche(o, g, [o, m, prof, g], t, dur, [m]);
  }

  private source(buf: AudioBuffer, kind: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay: number, q: number, attaque: number, vitesse: number): void {
    if (!this.vivant) return;
    const ctx = this.ctx;
    dur *= this.etire;
    const t = ctx.currentTime + this.retard + delay * this.etire;
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; src.loop = true;
    src.playbackRate.value = vitesse;
    flt.type = kind; flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    this.enveloppe(g, t, dur, vol * this.echelle, attaque);
    src.connect(flt); flt.connect(g);
    // le décalage change à chaque couche : deux bruits d'un même son ne sont jamais corrélés
    this.decalage = (this.decalage * 1.618 + 0.137) % 1;
    this.couche(src, g, [src, flt, g], t, dur, [], this.decalage * buf.duration * 0.6);
  }

  /** Bruit blanc filtré, la fréquence du filtre glisse de f0 à f1. */
  bruit(kind: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0, q = 1, attaque = 0.01): void {
    this.source(this.bruitBuf, kind, f0, f1, dur, vol, delay, q, attaque, 1);
  }

  /** Craquements épars filtrés (chitine, débris, grésillement, cliquetis) ; vitesse : densité et hauteur des grains. */
  craque(kind: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, delay = 0, q = 1, vitesse = 1): void {
    this.source(this.craquement, kind, f0, f1, dur, vol, delay, q, 0.004, vitesse);
  }

  /** Arrête tout : déconnecte les bus et la réverbération (les couches en cours s'éteignent d'elles-mêmes). */
  dispose(): void {
    if (!this.vivant) return;
    this.vivant = false;
    this.groupe = null;
    for (const n of this.fixesListe) { try { n.disconnect(); } catch { /* rien */ } }
  }
}

/** Réponse impulsionnelle courte (petite cavité) : bruit décroissant, deux canaux décorrélés, énergie normalisée. */
function reponseReverb(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * REVERB_S);
  const buf = ctx.createBuffer(2, n, sr);
  let seed = 424243;
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let passe = 0, e = 0;
    const debut = Math.floor(sr * 0.006);
    for (let i = 0; i < n; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const b = seed / 0x3fffffff - 1;
      // la queue s'assourdit : passe-bas dont la coupure descend avec le temps
      const k = 0.55 * Math.exp(-i / (sr * 0.12)) + 0.08;
      passe += k * (b - passe);
      const v = i < debut ? 0 : passe * Math.exp(-(i - debut) / (sr * REVERB_TAU));
      d[i] = v; e += v * v;
    }
    const norme = e > 0 ? 1 / Math.sqrt(e) : 0;
    for (let i = 0; i < n; i++) d[i] *= norme;
  }
  return buf;
}

/** Une seconde de craquements épars : des grains très brefs, d'amplitude et d'écart irréguliers. */
function tamponCraquements(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = sr;
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  let seed = 90210;
  const alea = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let i = Math.floor(alea() * 200);
  while (i < n) {
    const amp = (0.35 + 0.65 * alea()) * (alea() < 0.5 ? -1 : 1);
    const long = Math.floor(sr * (0.0006 + 0.0022 * alea()));
    for (let k = 0; k < long && i + k < n; k++) d[i + k] += amp * Math.exp(-k / (long * 0.3)) * (alea() * 2 - 1);
    i += Math.floor(sr * (0.002 + 0.016 * alea() * alea()));
  }
  return buf;
}
