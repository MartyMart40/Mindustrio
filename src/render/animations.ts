/**
 * Animations des personnages : marche des humains, battements et morsures des bibittes, recul au tir,
 * chute des morts. Purement visuel : rien ici ne lit ni n'écrit l'état sauvegardé de la simulation.
 *
 * Principe de coût : les humains passent par des planches de lutins pré-rendues (4 images clés par type,
 * voir humains.ts) ; ici on ne fait que choisir l'image (calcul pur) et suivre, par unité, une petite
 * fiche réutilisée d'une image à l'autre (aucune allocation par unité et par image). Les « vient de
 * tirer », « vient de mordre » et « vient de mourir » viennent des effets `Fx` que la simulation émet
 * déjà : l'émetteur est retrouvé par sa position (x1, y1), le mort par sa dernière position dessinée.
 *
 * Niveaux : Basse = comportement d'avant (aucune animation) ; Moyenne = marche et ailes ; Haute = tout
 * (recul, éclair de bouche, morsure, chutes) ; Effets réduits = pose fixe.
 */
import type { Fx, HumanId } from '../sim/types';
import { CREATURES, HUMANS } from '../content/content';
import type { CreatureId } from '../sim/types';
import { DUREE_DOUILLE, ejecteDouilles, lancerDouille } from './humainsVie';
import type { Douille } from './humainsVie';

const TAU = Math.PI * 2;

/** nombre d'images clés d'un cycle de marche (ou de rotor) */
export const FASES = 4;
/** durée de la chute d'un humain et du recroquevillement d'une bibitte (secondes) */
export const DUREE_CHUTE = 0.3;
export const DUREE_RECUL = 0.14;
export const DUREE_ECLAIR = 0.08;
export const DUREE_MORSURE = 0.24;
/** vitesse lissée (tuiles par seconde) sous laquelle une unité est considérée à l'arrêt */
export const SEUIL_ARRET = 0.08;

export type NiveauAnim = 'ancien' | 'fixe' | 'marche' | 'complet';

/**
 * Niveau d'animation selon la préférence de qualité. Effets réduits (ou prefers-reduced-motion) : pose
 * fixe. Basse : comportement d'avant. En Auto, la résolution adaptative qui baisse donne Moyenne.
 */
export function niveauAnimation(qualite: string, lowDetail: boolean, calm: boolean): NiveauAnim {
  if (calm) return 'fixe';
  if (qualite === 'basse') return 'ancien';
  if (qualite === 'moyenne' || (qualite !== 'haute' && lowDetail)) return 'marche';
  return 'complet';
}

/** Vrai si la marche, les ailes et les rotors sont animés (Moyenne et Haute). */
export function marcheAnimee(n: NiveauAnim): boolean { return n === 'marche' || n === 'complet'; }
/** Vrai si recul, éclair, morsure et chutes sont animés (Haute). */
export function actionsAnimees(n: NiveauAnim): boolean { return n === 'complet'; }

// ------------------------------------------------------------------ humains : choix de l'image
/**
 * pied : jambes et bras dessinés par image ; pattes : pattes déjà articulées dans le dessin (pilotées par t) ;
 * roues : chenilles de roues qui défilent ; vol : rotors et tuyères, toujours en mouvement.
 */
export type ModeAnim = 'pied' | 'pattes' | 'roues' | 'vol';

const MODES: Record<HumanId, ModeAnim> = {
  soldat: 'pied', eclaireur: 'pied', incinerateur: 'pied', sapeur: 'pied', artilleur: 'pied', lancefilets: 'pied', chasseur: 'pied', lanceflammes: 'pied', brouilleur: 'pied',
  renifleur: 'pattes', marcheur: 'pattes', titan: 'pattes', mecha: 'pattes',
  camion: 'roues', rouleau: 'roues', moissonneuse: 'roues', phare: 'roues', pompe: 'roues', regie: 'roues', portique: 'roues', excavatrice: 'roues',
  drone: 'vol', barge: 'vol', croiseur: 'vol', zeppelin: 'vol', gyrodyne: 'vol',
};
export function modeAnim(type: HumanId): ModeAnim { return MODES[type]; }

/** Longueur (tuiles) d'un cycle complet de marche : la cadence suit la vitesse réelle, pas l'horloge. */
const FOULEE: Record<HumanId, number> = {
  soldat: 0.8, eclaireur: 1.3, incinerateur: 0.7, sapeur: 0.75, artilleur: 0.7, lancefilets: 0.75, chasseur: 0.75, lanceflammes: 0.6, brouilleur: 0.7,
  renifleur: 1.0, marcheur: 1.4, titan: 2.2, mecha: 2.6,
  camion: 0.14, rouleau: 0.5, moissonneuse: 0.4, phare: 0.45, pompe: 0.42, regie: 0.4, portique: 0.45, excavatrice: 0.42,
  drone: 0, barge: 0, croiseur: 0, zeppelin: 0, gyrodyne: 0,
};
export function fouleeHumain(type: HumanId): number { return FOULEE[type]; }

/** Cycles par seconde des rotors et tuyères (types qui volent). */
const CADENCE_VOL: Partial<Record<HumanId, number>> = { drone: 6, barge: 4.5, croiseur: 2.5, zeppelin: 1.2, gyrodyne: 3 };
export function cadenceVol(type: HumanId): number { return CADENCE_VOL[type] ?? 0; }

/** Pulsation (rad/s) du balancement de pattes déjà dans le dessin (sin(t * w)). */
const PULSATION: Partial<Record<HumanId, number>> = { renifleur: 16, marcheur: 4, titan: 2.2, mecha: 1.6 };

/**
 * Temps passé au dessin pour l'image clé k (0 à 3) : une image par quart de cycle. Pour les types à pattes
 * pilotées par t, un quart de la période de leur balancement ; pour les rotors, un quart du motif qui se
 * répète ; pour les autres, un décalage léger qui fait aussi clignoter la mèche du sapeur.
 */
export function tempsImage(type: HumanId, k: number): number {
  const q = (((k % FASES) + FASES) % FASES) / FASES;
  const w = PULSATION[type];
  if (w !== undefined) return q * TAU / w;
  switch (type) {
    case 'drone': return q * Math.PI / 18;
    case 'barge': return q * (TAU / 3) / 22;
    case 'croiseur': return q * TAU / 12;
    case 'zeppelin': return q * TAU / 14;
    default: return k * 0.3;
  }
}

/** Phase de marche (en cycles) après avoir parcouru `dist` tuiles ; tout déplacement irréaliste (téléport) est ignoré. */
export function avancerPhase(phase: number, dist: number, foulee: number): number {
  if (!(foulee > 0) || !(dist > 0) || dist > 2) return phase;
  return phase + dist / foulee;
}

/** Image clé (0 à 3) d'une phase en cycles. */
export function imageDePhase(phase: number): number {
  const k = Math.floor(phase * FASES);
  return ((k % FASES) + FASES) % FASES;
}

/** Vitesse lissée (tuiles par seconde) : la vitesse d'une image à l'autre, amortie pour ne pas trembler. */
export function vitesseLissee(prec: number, dist: number, dt: number): number {
  if (!(dt > 1e-4) || dist > 2) return prec;
  const inst = dist / dt;
  const k = 1 - Math.exp(-dt * 12);
  return prec + (inst - prec) * k;
}

export function enMarche(v: number): boolean { return v > SEUIL_ARRET; }

/** Image clé à poser pour une unité : 0 (pose immobile) à 3. Les volants tournent toujours. */
export function imageHumain(type: HumanId, phase: number, v: number): number {
  if (MODES[type] === 'vol') return imageDePhase(phase);
  return enMarche(v) ? imageDePhase(phase) : 0;
}

/** Vrai si ce type tombe en mourant : les fantassins et le chien, pas les machines ni les volants ni les boss. */
export function tombeEnMourant(type: HumanId): boolean {
  return (MODES[type] === 'pied' || type === 'renifleur') && HUMANS[type].flying !== true;
}

// ------------------------------------------------------------------ bibittes : horloge par unité
/**
 * Horloge de pas d'une bibitte (le « t » de son dessin) : les volantes battent des ailes tout le temps,
 * les rampantes ne font avancer leurs pattes qu'en proportion de leur vitesse réelle (v / vitesse
 * nominale, plafonnée), donc elles s'arrêtent net et accélèrent avec la course.
 */
export function avancerHorloge(ta: number, dt: number, v: number, vNominale: number, vole: boolean): number {
  if (!(dt > 0) || dt > 0.25) return ta;
  if (vole) return ta + dt;
  const r = vNominale > 0 ? v / vNominale : 0;
  if (r < 0.04) return ta;
  return ta + dt * Math.min(2, r);
}

/** Départ de l'horloge d'une unité : décalé par identifiant, jamais nul (zéro est la pose fixe du dessin). */
export function departHorloge(id: number): number { return 0.37 + ((id * 2654435761) % 1000003) / 1000003 * 6; }

// ------------------------------------------------------------------ gestes ponctuels (recul, éclair, morsure, chute)
const lisse = (u: number): number => u * u * (3 - 2 * u);

/** Recul au tir : 0 à 1 puis retour à 0 pendant DUREE_RECUL (montée vive, retour doux). */
export function courbeRecul(age: number): number {
  if (!(age >= 0) || age >= DUREE_RECUL) return 0;
  const u = age / DUREE_RECUL;
  return u < 0.25 ? u / 0.25 : 1 - lisse((u - 0.25) / 0.75);
}

/** Éclat de bouche : opacité de 1 à 0 pendant DUREE_ECLAIR. */
export function courbeEclair(age: number): number {
  if (!(age >= 0) || age >= DUREE_ECLAIR) return 0;
  return 1 - age / DUREE_ECLAIR;
}

/** Morsure : avancée de la tête, 0 à 1 puis retour à 0 (aller rapide, retour plus lent). */
export function courbeMorsure(age: number): number {
  if (!(age >= 0) || age >= DUREE_MORSURE) return 0;
  const u = age / DUREE_MORSURE;
  return u < 0.35 ? lisse(u / 0.35) : 1 - lisse((u - 0.35) / 0.65);
}

/** Avancement (0 à 1) de la chute d'âge `age` ; 1 une fois finie. */
export function avancementChute(age: number): number {
  if (!(age > 0)) return 0;
  return age >= DUREE_CHUTE ? 1 : age / DUREE_CHUTE;
}
/** Rotation (radians) d'un humain qui tombe : rapide au début (ralentit en touchant le sol). */
export function rotationChute(u: number, sens: number): number { const e = 1 - (1 - u) * (1 - u); return sens * 1.35 * e; }
/** Affaissement : échelle de 1 à 0,68. */
export function echelleChute(u: number): number { const e = 1 - (1 - u) * (1 - u); return 1 - 0.32 * e; }
/** Opacité : pleine, puis fondu sur la dernière moitié pour laisser place à la trace au sol. */
export function opaciteChute(u: number): number { return u < 0.5 ? 1 : Math.max(0, 1 - (u - 0.5) / 0.5); }
/** Recroquevillement d'une bibitte : écrasement (sx, sy) selon l'avancement. */
export function recroquevillement(u: number): { sx: number; sy: number } {
  const e = 1 - (1 - u) * (1 - u);
  return { sx: 1 - 0.38 * e, sy: 1 - 0.2 * e };
}

/** Éclair de bouche : distance (tuiles) de la bouche du canon au centre, et rayon de l'éclair. */
const BOUCHE: Partial<Record<HumanId, [number, number]>> = {
  soldat: [0.5, 0.15], eclaireur: [0.5, 0.1], drone: [0.32, 0.1], marcheur: [1.0, 0.3], titan: [2.05, 0.45], mecha: [5.0, 1.0], artilleur: [1.05, 0.3],
};
export function boucheHumain(type: HumanId): [number, number] | null { return BOUCHE[type] ?? null; }
/** Recul (tuiles) de chaque type au tir ; les lourds reculent plus. */
const RECUL: Partial<Record<HumanId, number>> = { soldat: 0.05, eclaireur: 0.03, incinerateur: 0.02, drone: 0.03, marcheur: 0.08, titan: 0.12, mecha: 0.22, artilleur: 0.12, lancefilets: 0.07, chasseur: 0.09, lanceflammes: 0.04 };
export function reculHumain(type: HumanId): number { return RECUL[type] ?? 0; }

// ------------------------------------------------------------------ fiches par unité
/** Ce que le rendu retient d'une unité d'une image à l'autre : objet réutilisé, jamais recréé. */
export interface Fiche {
  humain: boolean;
  type: string;
  /** dernière position et cap dessinés */
  x: number; y: number; ang: number;
  /** horloge d'animation de la dernière image (secondes) */
  t: number;
  /** phase de marche en cycles (humains) */
  phase: number;
  /** vitesse lissée (tuiles par seconde) */
  v: number;
  /** horloge de pas des bibittes */
  ta: number;
  /** instants du dernier tir et de la dernière morsure (secondes d'horloge de dessin) */
  tir: number; mord: number;
  /** instant du dernier atterrissage (étirement et tassement, voir etirement.ts) et état précédent (1 : creuse, 2 : clouée au sol) */
  pose: number; sol: number;
  /** numéro de la dernière image où l'unité a été dessinée */
  vu: number;
  /** dernière couleur de dessin (pour la chute) */
  col: string;
  /** points de vie à la dernière image (-1 : inconnus) et instant du dernier coup reçu (flash et recul) */
  hp: number; touche: number;
}

export interface Chute {
  actif: boolean;
  humain: boolean;
  type: string;
  x: number; y: number; ang: number;
  t0: number; ta: number; sens: number;
  col: string;
}

const CAP_CHUTES = 48;
const CAP_DOUILLES = 40;
/** rayon (tuiles) de recherche de l'émetteur d'un effet */
const R_EMETTEUR = 0.5;
const R_MORT = 1.2;
/** une unité vue dans les N dernières images compte comme présente à l'écran */
const IMAGES_RECENTES = 4;

interface Positionnee { x: number; y: number; type: string }

export class Animations {
  private fiches = new Map<number, Fiche>();
  readonly chutes: Chute[] = [];
  private tete = 0;
  private dernierTic = -1;
  private vus = new WeakSet<Fx>();
  /** nombre de chutes actives au dernier passage (pour sauter le dessin à vide) */
  nbChutes = 0;
  /** douilles éjectées au tir (réserve fixe, jamais réallouée) et nombre d'actives au dernier passage */
  readonly douilles: Douille[] = [];
  private teteDouille = 0;
  private graineDouille = 0;
  nbDouilles = 0;

  constructor() {
    for (let i = 0; i < CAP_DOUILLES; i++) this.douilles.push({ actif: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0, t0: 0 });
    for (let i = 0; i < CAP_CHUTES; i++) this.chutes.push({ actif: false, humain: true, type: '', x: 0, y: 0, ang: 0, t0: 0, ta: 0, sens: 1, col: '' });
  }

  reset(): void {
    this.fiches.clear();
    for (const c of this.chutes) c.actif = false;
    for (const d of this.douilles) d.actif = false;
    this.nbDouilles = 0;
    this.nbChutes = 0; this.tete = 0; this.dernierTic = -1; this.vus = new WeakSet<Fx>();
  }

  /** Fiche de l'unité `id` (créée à la première vue, ensuite réutilisée). */
  fiche(id: number, type: string, humain: boolean, x: number, y: number, ang: number, t: number): Fiche {
    let f = this.fiches.get(id);
    if (f === undefined) {
      if (this.fiches.size > 3000) this.fiches.clear();
      f = { humain, type, x, y, ang, t, phase: ((id * 2654435761) % 1000003) / 1000003, v: 0, ta: departHorloge(id), tir: -1e9, mord: -1e9, pose: -1e9, sol: 0, vu: 0, col: '', hp: -1, touche: -1e9 };
      this.fiches.set(id, f);
    }
    return f;
  }

  /** Efface les fiches des unités qu'on n'a pas vues depuis longtemps (appelé de temps en temps). */
  purger(image: number): void {
    for (const [id, f] of this.fiches) if (image - f.vu > 600) this.fiches.delete(id);
  }

  /**
   * Lit les nouveaux effets : tirs des humains (recul et éclair), morsures des bibittes, morts à l'écran
   * (chute ou recroquevillement). À appeler une fois par image, avant le dessin des unités, au niveau complet.
   */
  observer(fxs: readonly Fx[], tic: number, time: number, image: number, humans: ReadonlyMap<number, Positionnee>, creatures: ReadonlyMap<number, Positionnee>): void {
    if (tic < this.dernierTic || this.dernierTic < 0 || tic - this.dernierTic > 60) {
      for (const f of fxs) this.vus.add(f);
      this.dernierTic = tic;
      return;
    }
    this.dernierTic = tic;
    let n = 0;
    for (let i = 0; i < fxs.length; i++) {
      const f = fxs[i];
      if (this.vus.has(f)) continue;
      this.vus.add(f);
      if (++n > 40) continue;
      switch (f.kind) {
        case 'tir': case 'flamme': case 'harpon': case 'filet': {
          if (!f.humain) break;
          const id = plusProche(humans, f.x1, f.y1, R_EMETTEUR, f.id);
          if (id >= 0) {
            const fi = this.fiches.get(id);
            if (fi !== undefined) {
              fi.tir = time;
              if (f.kind === 'tir' && ejecteDouilles(fi.type as HumanId)) this.ejecter(fi, time);
            }
          }
          break;
        }
        case 'morsure': {
          if (f.humain) break;
          const id = plusProche(creatures, f.x1, f.y1, 0.35, undefined);
          if (id >= 0) { const fi = this.fiches.get(id); if (fi !== undefined) fi.mord = time; }
          break;
        }
        case 'mort': {
          if (f.id === undefined) break;
          this.mort(f, time, image);
          break;
        }
        default: break;
      }
    }
  }

  /** Éjecte une douille de l'arme de l'unité (réserve circulaire : la plus ancienne est remplacée). */
  private ejecter(fi: Fiche, time: number): void {
    const d = this.douilles[this.teteDouille];
    this.teteDouille = (this.teteDouille + 1) % CAP_DOUILLES;
    lancerDouille(d, fi.x, fi.y, fi.ang, ++this.graineDouille * 2654435761 + (fi.x * 131 + fi.y * 71) * 1000 | 0, time);
  }

  /** Compte les douilles encore en vol ou au sol et libère les finies. */
  tenirDouilles(time: number): number {
    let n = 0;
    for (const d of this.douilles) {
      if (!d.actif) continue;
      if (time - d.t0 >= DUREE_DOUILLE || time < d.t0) d.actif = false; else n++;
    }
    this.nbDouilles = n;
    return n;
  }

  private mort(f: Fx, time: number, image: number): void {
    // les machines, volants, boss, kamikazes, nuées et géantes ne tombent pas : leur trace suffit
    if (f.humain) { const h = HUMANS[f.id as HumanId]; if (!h || !tombeEnMourant(f.id as HumanId)) return; }
    else { const c = CREATURES[f.id as CreatureId]; if (!c || !seRecroqueville(c)) return; }
    // la fiche la plus proche du même type, vue il y a un instant : c'est elle qui vient de mourir
    let best: Fiche | null = null, bid = -1, bd = R_MORT * R_MORT;
    for (const [id, fi] of this.fiches) {
      if (fi.type !== f.id || fi.humain !== f.humain || image - fi.vu > IMAGES_RECENTES) continue;
      const dx = fi.x - f.x2, dy = fi.y - f.y2, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = fi; bid = id; }
    }
    if (best === null) return;
    this.fiches.delete(bid);
    const c = this.chutes[this.tete];
    this.tete = (this.tete + 1) % CAP_CHUTES;
    c.actif = true; c.humain = best.humain; c.type = best.type;
    c.x = best.x; c.y = best.y; c.ang = best.ang; c.t0 = time; c.ta = best.ta; c.col = best.col;
    c.sens = ((bid * 2654435761) >>> 0) % 2 === 0 ? 1 : -1;
  }

  /** Compte les chutes encore en cours et libère les terminées. */
  tenirChutes(time: number): number {
    let n = 0;
    for (const c of this.chutes) {
      if (!c.actif) continue;
      if (time - c.t0 >= DUREE_CHUTE || time < c.t0) c.actif = false; else n++;
    }
    this.nbChutes = n;
    return n;
  }
}

/** Identifiant de l'unité la plus proche de (x, y) dans le rayon r (et de ce type si donné), ou -1. */
function plusProche(m: ReadonlyMap<number, Positionnee>, x: number, y: number, r: number, type: string | undefined): number {
  let best = -1, bd = r * r;
  for (const [id, u] of m) {
    if (type !== undefined && u.type !== type) continue;
    const dx = u.x - x, dy = u.y - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

/** Types de bibittes qui peuvent se recroqueviller : ni volantes, ni kamikazes, ni nuées, ni fouisseuses, ni géantes. */
export function seRecroqueville(cd: { flying?: boolean; kamikaze?: unknown; swarm?: unknown; burrower?: boolean; mega?: boolean }): boolean {
  return cd.flying !== true && cd.kamikaze === undefined && cd.swarm === undefined && cd.burrower !== true && cd.mega !== true;
}
