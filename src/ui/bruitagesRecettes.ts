/**
 * Recettes des bruitages : une fonction par son, faite de couches (attaque, corps, queue) posées sur le Bruiteur.
 * Identité sonore : la colonie est organique et visqueuse (succions, gargouillis en FM lente, craquements de chitine),
 * les humains mécaniques (FM inharmonique du métal, moteurs, cliquetis), les mégas énormes (graves profonds, sous-graves doux).
 * Les notes viennent de la tonalité de la musique (ré dorien). Les niveaux relatifs entre sons sont dans mixage.ts.
 */
import type { Bruiteur } from './bruitagesSynth';
import type { Variation } from './bruitages';
import { PARTS_COMETE, PARTS_IMPACT, PIC_COMETE, PIC_IMPACT } from './mixage';
import { CHRONO_VOYAGE } from './galaxie';
import { CHRONO_CHUTE } from './chute';

/** durée du sifflement de chute : il atteint son aigu à l'instant de l'impact */
const DUREE_CHUTE = CHRONO_CHUTE.impact;

/** gamme accordée sur la tonalité de la musique (ré dorien), notes MIDI */
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
const VAR_POUSSE = [62, 65, 69];
const VAR_TIR = [79, 82, 86];
const VAR_MORT = [50, 53, 45];
export const CHAINE_ABSORBE: readonly number[] = [74, 77, 79, 81, 84, 86];

/** Ce qu'une recette lit de l'état du jeu sonore. */
export interface ContexteRecette {
  /** degré courant de la chaîne d'absorptions (indice dans CHAINE_ABSORBE) */
  chaine: number;
  /** hauteur de la stridulation en cours (Hz) */
  strid: number;
}

/**
 * Pose les couches du son `nom` sur le Bruiteur (un son doit être ouvert). vol : 0..1 ; va : variation de ce déclenchement.
 * Un nom inconnu ne fait rien.
 */
export function jouerRecette(b: Bruiteur, nom: string, vol: number, va: Variation, x: ContexteRecette): void {
  const r = va.hauteur;
  const T = (type: OscillatorType, f0: number, f1: number, dur: number, v: number, delay = 0, attaque = 0.012): void => b.ton(type, f0, f1, dur, v, delay, attaque);
  const N = (kind: BiquadFilterType, f0: number, f1: number, dur: number, v: number, delay = 0, q = 1, attaque = 0.01): void => b.bruit(kind, f0, f1, dur, v, delay, q, attaque);
  const C = (kind: BiquadFilterType, f0: number, f1: number, dur: number, v: number, delay = 0, q = 1, vitesse = 1): void => b.craque(kind, f0, f1, dur, v, delay, q, vitesse);
  const F = (f0: number, f1: number, rapport: number, indice: number, dur: number, v: number, delay = 0, attaque = 0.008, type: OscillatorType = 'sine'): void => b.fm(f0, f1, rapport, indice, dur, v, delay, attaque, type);
  switch (nom) {
    case 'pousse': {
      // un tentacule s'allonge : succion brève qui monte, chair qui glisse, un grain de chitine
      const m = VAR_POUSSE[va.variante];
      N('bandpass', 420 * r, 1500 * r, 0.085, 0.133 * vol, 0, 5, 0.02);
      F(hz(m - 7) * r, hz(m) * r, 0.5, 0.5, 0.1, 0.189 * vol, 0, 0.018);
      if (va.u[1] > 0.4) C('bandpass', 2200, 1600, 0.06, 0.085 * vol, 0.02, 2);
      break;
    }
    case 'organe':
      // un organe se pose : « plop » visqueux, corps grave, gargouillis qui se referme, chitine qui se tasse
      T('sine', 150 * r, 78 * r, 0.2, 0.3 * vol, 0, 0.008);
      N('lowpass', 900, 250, 0.14, 0.1 * vol);
      F(330 * r, 210 * r, 0.11, 0.45, 0.17, 0.07 * vol, 0.05, 0.02);
      T('triangle', 420 * r, 640 * r, 0.12, 0.07 * vol, 0.07, 0.02);
      C('bandpass', 1700, 900, 0.12, 0.05 * vol, 0.06, 1.5);
      break;
    case 'pose':
      // plusieurs organes d'un coup : le même plop, plus large, deux temps de chair, une tierce qui s'ouvre
      T('sine', 150 * r, 70 * r, 0.26, 0.36 * vol, 0, 0.008);
      T('sine', 75 * r, 45 * r, 0.3, 0.2 * vol);
      N('lowpass', 1000, 220, 0.18, 0.12 * vol);
      F(330 * r, 200 * r, 0.11, 0.5, 0.2, 0.07 * vol, 0.05, 0.02);
      T('triangle', 420 * r, 640 * r, 0.14, 0.08 * vol, 0.07, 0.02);
      T('triangle', 587 * r, 587 * r, 0.18, 0.06 * vol, 0.13, 0.02);
      C('bandpass', 1700, 800, 0.2, 0.04 * vol, 0.05, 1.5);
      break;
    case 'ui':
      // toucher d'interface : un tic doux, très court
      T('sine', hz(86) * r, hz(84) * r, 0.03, 0.09 * vol, 0, 0.004);
      N('bandpass', 3200, 2600, 0.014, 0.027 * vol, 0, 2, 0.003);
      break;
    case 'uiOuvre':
      // un panneau s'ouvre : petite quinte qui monte, souffle fin
      T('sine', hz(74), hz(74), 0.05, 0.067 * vol, 0, 0.006);
      T('sine', hz(81), hz(81), 0.07, 0.063 * vol, 0.04, 0.006);
      N('bandpass', 1800, 3200, 0.07, 0.017 * vol, 0, 1.5, 0.02);
      break;
    case 'uiFerme':
      // un panneau se ferme : la même quinte, à l'envers, plus discrète
      T('sine', hz(81), hz(81), 0.045, 0.055 * vol, 0, 0.006);
      T('sine', hz(74), hz(74), 0.07, 0.055 * vol, 0.035, 0.006);
      N('bandpass', 3000, 1500, 0.06, 0.015 * vol, 0, 1.5, 0.015);
      break;
    case 'uiOutil':
      // un outil en main : tic mat et sa note
      N('bandpass', 2400, 1800, 0.016, 0.038 * vol, 0, 2, 0.003);
      T('triangle', hz(79), hz(79), 0.045, 0.092 * vol, 0.004, 0.005);
      break;
    case 'uiValide':
      // validation : deux notes montantes, accordées à la musique
      T('sine', hz(74), hz(74), 0.06, 0.053 * vol, 0, 0.006);
      T('sine', hz(81), hz(81), 0.11, 0.053 * vol, 0.055, 0.006);
      T('sine', hz(86), hz(86), 0.09, 0.018 * vol, 0.06, 0.01);
      break;
    case 'refus':
      // refus : deux coups mats et graves, sans agressivité
      T('triangle', 165, 125, 0.06, 0.07 * vol, 0, 0.005);
      T('triangle', 150, 108, 0.085, 0.065 * vol, 0.085, 0.005);
      N('lowpass', 500, 250, 0.03, 0.02 * vol, 0, 1, 0.003);
      break;
    case 'alerte':
      // alerte : deux notes nettes, doublées d'un grave qui les assoit
      T('triangle', hz(69), hz(69), 0.13, 0.14 * vol);
      T('triangle', hz(74), hz(74), 0.18, 0.14 * vol, 0.15);
      T('sine', hz(57), hz(57), 0.3, 0.05 * vol, 0, 0.02);
      break;
    case 'gain':
      // gain : trois petites cloches de chair, accordées
      [74, 77, 81].forEach((m, i) => F(hz(m) * r, hz(m) * r, 2, 0.35, 0.22, 0.054 * vol, i * 0.06, 0.006));
      break;
    case 'retire':
      // arrachement : succion à l'envers, chair qui cède, chitine qui craque, petit « pop » final
      N('bandpass', 1300 * r, 320 * r, 0.16, 0.196 * vol, 0, 3.5);
      T('triangle', 240 * r, 110 * r, 0.14, 0.14 * vol);
      C('bandpass', 2000, 1100, 0.12, 0.063 * vol, 0.01, 1.5);
      T('sine', 480 * r, 860 * r, 0.035, 0.049 * vol, 0.13, 0.005);
      break;
    case 'absorbe': {
      // une ligne qui débite bien monte d'un degré à chaque absorption rapprochée : petite bulle qui remonte
      const f = hz(CHAINE_ABSORBE[x.chaine]) * r;
      T('sine', f * 0.82, f * 1.22, 0.05, 0.056 * vol, 0, 0.008);
      T('sine', f * 0.41, f * 0.56, 0.055, 0.024 * vol, 0, 0.01);
      break;
    }
    case 'tir': {
      // épine crachée par la colonie : « fpt » mouillé, corps bref qui plonge, éclat de chitine
      const f = hz(VAR_TIR[va.variante]) * r;
      N('bandpass', 2600 * r, 900, 0.055, 0.15 * vol, 0, 2.5, 0.004);
      T('triangle', f, f * 0.34, 0.065, 0.102 * vol, 0, 0.004);
      if (va.u[1] > 0.35) C('highpass', 3200, 2400, 0.035, 0.106 * vol, 0.012, 1);
      break;
    }
    case 'tirHumain':
      // arme humaine : claquement sec de culasse, résonance de métal, détonation courte
      N('highpass', 1900, 1500, 0.028, 0.062 * vol, 0, 1, 0.002);
      F(430 * r, 190 * r, 2.76, 1.1, 0.065, 0.048 * vol, 0, 0.003);
      T('square', 118 * r, 72 * r, 0.045, 0.029 * vol, 0.004, 0.003);
      break;
    case 'acide':
      // jet d'acide : chuintement qui s'ouvre, gargouillis, grésillement de ce qui ronge
      N('bandpass', 380, 1700, 0.3, 0.13 * vol, 0, 3, 0.03);
      F(230 * r, 120 * r, 0.13, 0.6, 0.24, 0.08 * vol, 0, 0.02);
      C('highpass', 3600, 2600, 0.3, 0.035 * vol, 0.05, 1, 1.4);
      break;
    case 'mort': {
      // quelque chose tombe : chute sourde, souffle qui s'affaisse, un craquement
      const f = hz(VAR_MORT[va.variante]) * r;
      N('lowpass', 1100 * (f / 130), 180, 0.2, 0.14 * vol);
      T('sine', f, f * 0.42, 0.18, 0.14 * vol, 0, 0.008);
      C('bandpass', 1900, 900, 0.09, 0.055 * vol, 0.015, 1.5);
      break;
    }
    case 'assaut':
      // sirène humaine : trois appels, un grave de moteurs, cliquetis de l'armée qui s'ébranle
      for (let i = 0; i < 3; i++) {
        T('sawtooth', 330, 440, 0.26, 0.11, i * 0.42);
        T('sawtooth', 440, 330, 0.16, 0.09, i * 0.42 + 0.26);
      }
      T('sine', 70, 55, 1.3, 0.22);
      F(55, 48, 0.25, 0.5, 1.3, 0.05, 0.05, 0.1, 'triangle');
      C('highpass', 2400, 1800, 1.1, 0.02, 0.1, 1, 0.8);
      break;
    case 'repousse':
      // assaut repoussé : deux notes claires sur un grave apaisé
      T('triangle', 392, 392, 0.16, 0.14);
      T('triangle', 523, 523, 0.3, 0.14, 0.14);
      T('sine', 131, 131, 0.5, 0.05, 0, 0.03);
      break;
    case 'cerveau':
      // le cerveau est touché : coup sourd dans la chair, souffle, gargouillis de douleur
      T('sine', 105 * r, 42 * r, 0.32, 0.4 * vol, 0, 0.006);
      N('lowpass', 500, 110, 0.22, 0.18 * vol);
      F(190 * r, 95 * r, 0.1, 0.5, 0.26, 0.06 * vol, 0.03, 0.02);
      break;
    case 'explosion':
      // souffle sourd, claquement, grondement, débris qui retombent
      N('lowpass', 2400 * r, 120, 0.5, 0.3 * vol, 0, 1, 0.004);
      T('sine', 140 * r, 38, 0.45, 0.36 * vol, 0, 0.005);
      N('highpass', 3000, 900, 0.1, 0.1 * vol, 0, 1, 0.002);
      C('lowpass', 2600, 700, 0.4, 0.07 * vol, 0.07, 0.7, 0.8);
      break;
    case 'debarque':
      // rotors qui passent (pales hachées), puis choc d'atterrissage et tôle qui sonne
      N('bandpass', 180, 700, 0.8, 0.14);
      F(110, 80, 0.16, 0.7, 0.65, 0.07, 0, 0.05, 'sawtooth');
      T('sine', 90, 42, 0.35, 0.28, 0.65);
      F(260, 170, 2.76, 1.6, 0.22, 0.045, 0.66, 0.003);
      break;
    case 'coupe':
      // un tentacule est tranché : claquement sec, chair qui se déchire, chute grave
      N('highpass', 3600 * r, 1200, 0.07, 0.18 * vol, 0, 1, 0.003);
      C('bandpass', 1500, 600, 0.16, 0.06 * vol, 0.01, 1.2);
      T('triangle', 330 * r, 120 * r, 0.22, 0.15 * vol);
      T('sine', 110 * r, 55, 0.3, 0.22 * vol, 0.04);
      break;
    case 'mega':
      // une méga-bibitte éclot : le cocon craque, un souffle grave monte, puis un rugissement qui s'effondre sur un sous-grave
      C('bandpass', 2200, 700, 0.45, 0.14 * vol, 0, 1.2, 0.7);
      N('highpass', 2600, 900, 0.25, 0.1 * vol);
      T('sine', 46 * r, 92 * r, 1.4, 0.4 * vol, 0.1, 0.05);
      N('lowpass', 500, 160, 1.3, 0.17 * vol, 0.15, 1, 0.08);
      F(70 * r, 38, 0.5, 1.1, 1.7, 0.16 * vol, 0.9, 0.06, 'sawtooth');
      T('sine', 36, 29, 1.6, 0.34 * vol, 0.95, 0.08);
      break;
    case 'rugissement':
      // méga qui entre en combat : souffle rauque, gorge qui racle, grave qui s'effondre
      N('lowpass', 700, 150, 0.9, 0.18 * vol, 0, 1.2, 0.05);
      F(96 * r, 42, 0.5, 1.3, 1.0, 0.144 * vol, 0, 0.04, 'sawtooth');
      C('lowpass', 900, 300, 0.7, 0.045 * vol, 0.05, 1, 0.5);
      T('sine', 52, 33, 1.15, 0.27 * vol, 0.05, 0.05);
      break;
    case 'bossPas':
      // un pas du mécha : choc sourd qui fait trembler le sol, vérin qui grince, tôles qui cliquettent
      T('sine', 62 * r, 30, 0.34, 0.46 * vol, 0, 0.006);
      N('lowpass', 260, 70, 0.22, 0.2 * vol);
      F(250 * r, 205 * r, 2.76, 1.4, 0.1, 0.035 * vol, 0.02, 0.004);
      C('highpass', 2600, 2000, 0.14, 0.018 * vol, 0.09, 1, 1.2);
      break;
    case 'bossCanon':
      // coup de canon lourd : claquement, grosse détonation, tube qui résonne, écho
      N('highpass', 2200, 700, 0.1, 0.2 * vol, 0, 1, 0.002);
      T('sine', 150 * r, 38, 0.6, 0.48 * vol, 0, 0.005);
      N('lowpass', 1400, 90, 0.6, 0.24 * vol, 0.02);
      F(520 * r, 470 * r, 1.41, 0.9, 0.32, 0.035 * vol, 0.01, 0.004);
      T('sine', 70, 34, 0.7, 0.2 * vol, 0.25);
      break;
    case 'surgit':
      // la fouisseuse jaillit : choc sourd de terre, éboulis, griffes qui raclent
      T('sine', 120 * r, 55, 0.16, 0.32 * vol, 0, 0.006);
      N('lowpass', 900 * r, 220, 0.2, 0.18 * vol);
      C('highpass', 2400, 1500, 0.12, 0.07 * vol, 0.02, 1, 1.3);
      break;
    case 'bombe':
      // la bombe vivante éclate : pet mouillé, grondement qui s'effondre, gargouillis, éclaboussures
      N('bandpass', 1900 * r, 260, 0.28, 0.28 * vol, 0, 1.5);
      T('sine', 130 * r, 38, 0.5, 0.4 * vol, 0, 0.006);
      F(320 * r, 85, 0.12, 0.6, 0.24, 0.12 * vol, 0.02, 0.01);
      N('highpass', 3200, 1200, 0.14, 0.1 * vol, 0.06);
      break;
    case 'criRampant':
      // petit glapissement de carapace : deux notes brèves qui montent, pinces qui claquent
      F(520 * r, 760 * r, 1.5, 0.7, 0.09, 0.1 * vol, 0, 0.008, 'triangle');
      F(640 * r, 980 * r, 1.5, 0.7, 0.1, 0.085 * vol, 0.07, 0.008, 'triangle');
      C('bandpass', 2600, 1800, 0.07, 0.05 * vol, 0.01, 3, 1.5);
      break;
    case 'stridule': {
      // crissement de pattes et de carapace : des grains très serrés qui résonnent à la hauteur de la famille
      const f = x.strid * r;
      C('bandpass', f, f * 0.9, 0.19, 0.28 * vol, 0, 9, 2.2);
      N('bandpass', 5500, 3800, 0.16, 0.07 * vol, 0, 0.6);
      break;
    }
    case 'zepBombe':
      // bombe lourde : thump grave, tôle qui se froisse, grondement
      T('sine', 120 * r, 38 * r, 0.42, 0.3 * vol, 0, 0.005);
      T('triangle', 210 * r, 70 * r, 0.22, 0.14 * vol);
      N('lowpass', 900, 160, 0.4, 0.2 * vol, 0, 1);
      F(340 * r, 150 * r, 2.76, 2.2, 0.16, 0.06 * vol, 0, 0.003);
      break;
    case 'bombePloc':
      // impact acide : « ploc » rond et mouillé, éclaboussure, puis une flaque qui grésille et ronge
      T('sine', 320 * r, 90 * r, 0.14, 0.32 * vol, 0, 0.006);
      T('sine', 540 * r, 170 * r, 0.09, 0.13 * vol, 0.02);
      N('bandpass', 1500 * r, 700, 0.12, 0.18 * vol, 0, 2);
      C('highpass', 4200, 2600, 0.5, 0.04 * vol, 0.1, 1, 1.5);
      break;
    case 'famine':
      // la colonie a faim : deux notes qui tombent, un ventre qui gargouille
      T('sine', 196, 147, 0.5, 0.2, 0, 0.03);
      T('sine', 147, 98, 0.7, 0.2, 0.45, 0.03);
      F(120, 78, 0.09, 0.8, 0.7, 0.06, 0.2, 0.05);
      break;
    case 'bastion':
      // un bastion s'effondre : choc sourd, éboulis, poutrelles qui sonnent, sirène lointaine
      T('sine', 120, 34, 0.9, 0.5, 0, 0.006);
      N('lowpass', 1400, 90, 1.1, 0.26, 0, 1, 0.005);
      F(310, 150, 2.76, 2, 0.5, 0.06, 0.05, 0.004);
      C('lowpass', 2400, 500, 0.9, 0.06, 0.15, 0.7, 0.7);
      T('sawtooth', 520, 390, 0.5, 0.07, 0.7);
      T('sawtooth', 390, 520, 0.5, 0.07, 1.2);
      break;
    case 'boss':
      // arrivée d'un boss : trois coups de sirène qui descendent, grondement de machines qui monte, métal qui claque
      for (let i = 0; i < 3; i++) {
        T('sawtooth', 440, 247, 0.5, 0.13, i * 0.55);
        T('square', 220, 123, 0.5, 0.05, i * 0.55);
      }
      T('sine', 40, 78, 1.9, 0.42 * vol, 0.1, 0.08);
      N('lowpass', 420, 120, 1.7, 0.18 * vol, 0.15, 1, 0.1);
      F(190, 95, 3.5, 1.8, 0.6, 0.08 * vol, 1.7, 0.004);
      T('sine', 55, 33, 1.2, 0.34 * vol, 1.7);
      break;
    case 'croissance':
      // le cerveau enfle : grondement qui monte, chair qui s'étire, chitine qui craque
      T('sine', 48, 150, 1.0, 0.34, 0, 0.05);
      T('sawtooth', 70, 210, 0.9, 0.07, 0.05, 0.05);
      N('bandpass', 180, 1400, 0.9, 0.11, 0.1, 1.2, 0.06);
      C('bandpass', 1300, 2200, 0.6, 0.05, 0.25, 1.5);
      T('triangle', 330, 660, 0.3, 0.1, 0.85);
      break;
    case 'jonction':
      // deux chairs qui se soudent : claquement mouillé, succion, puis accord bref
      N('bandpass', 900, 300, 0.09, 0.16, 0, 4);
      T('sine', 220, 330, 0.16, 0.2, 0.03);
      T('triangle', 440, 440, 0.22, 0.12, 0.13);
      T('triangle', 554, 554, 0.26, 0.1, 0.19);
      break;
    case 'conseil':
      // petit appel doux et rare : deux notes montantes
      T('sine', hz(81), hz(81), 0.16, 0.056 * vol);
      T('sine', hz(86), hz(86), 0.26, 0.056 * vol, 0.11);
      break;
    case 'evolution':
      [392, 494, 587, 784].forEach((f, i) => T('triangle', f, f, 0.2, 0.195, i * 0.085));
      break;
    case 'stade':
      [262, 330, 392, 523, 659, 784].forEach((f, i) => T('triangle', f, f * 1.005, 0.36, 0.13, i * 0.11));
      T('sine', 65, 131, 1.1, 0.22);
      break;
    case 'defaite':
      T('sawtooth', 220, 41, 2.2, 0.16);
      T('sine', 110, 30, 2.6, 0.32);
      N('lowpass', 700, 60, 2.2, 0.16);
      break;
    case 'essaim':
      // le cerveau s'arrache et s'envole : montée longue, souffle, puis accord d'arrivée
      T('sine', 60, 480, 2.2, 0.3);
      T('sawtooth', 90, 720, 2.2, 0.06, 0.1);
      N('bandpass', 200, 3200, 2.4, 0.14, 0, 1.5);
      [330, 415, 494, 660].forEach((fq, i) => T('triangle', fq, fq, 1.2, 0.11, 2.3 + i * 0.07));
      break;
    case 'forteresse':
      // le bouclier se brise : verre, puis grondement
      N('highpass', 5200, 1500, 0.5, 0.22);
      [1320, 990, 1480, 880].forEach((fq, i) => T('triangle', fq, fq * 0.6, 0.35, 0.09, i * 0.06));
      T('sine', 90, 45, 1.6, 0.36, 0.25);
      break;
    case 'conquete':
      [196, 247, 294, 392, 494, 587, 784].forEach((fq, i) => T('triangle', fq, fq * 1.004, 0.7, 0.13, i * 0.13));
      T('sine', 49, 98, 2.2, 0.3);
      break;
    case 'site':
      // site conquis : trois notes montantes, nappe grave
      [262, 330, 392, 523].forEach((fq, i) => T('triangle', fq, fq * 1.003, 0.5, 0.12, i * 0.09));
      T('sine', 65, 98, 0.9, 0.22);
      break;
    case 'avantPoste':
      // avant-poste détruit : choc sourd puis deux notes de victoire
      T('sine', 130 * r, 50, 0.3, 0.42 * vol);
      N('lowpass', 1500, 150, 0.3, 0.224 * vol);
      T('triangle', hz(74) * r, hz(74) * r, 0.2, 0.14 * vol, 0.2);
      T('triangle', hz(81) * r, hz(81) * r, 0.34, 0.14 * vol, 0.3);
      break;
    case 'adaptation':
      // l'essaim mute : glissando organique montant, puis tierce brillante
      T('sine', 140 * r, 420 * r, 0.4, 0.16 * vol);
      N('bandpass', 400, 1800, 0.35, 0.07 * vol, 0.02, 2);
      T('triangle', hz(77) * r, hz(77) * r, 0.22, 0.1 * vol, 0.34);
      T('triangle', hz(81) * r, hz(81) * r, 0.3, 0.1 * vol, 0.42);
      break;
    case 'serpent':
      // cri grave du Serpent céleste : un mugissement qui monte et se brise, puis un long grondement qui s'effondre, sur un souffle de vent
      T('sawtooth', 52 * r, 104 * r, 0.7, 0.14 * vol);
      T('sawtooth', 55 * r, 107 * r, 0.7, 0.1 * vol, 0.02);
      T('sine', 104 * r, 36, 1.6, 0.32 * vol, 0.6);
      T('sawtooth', 107 * r, 40, 1.5, 0.09 * vol, 0.62);
      N('bandpass', 260, 1100, 1.3, 0.12 * vol, 0.1, 2);
      break;
    case 'tempeteEclair':
      // éclair de la Reine des tempêtes : crépitement sec, claquement, puis un court roulement de tonnerre
      N('highpass', 5200 * r, 2400, 0.09, 0.16 * vol);
      N('bandpass', 2600 * r, 700, 0.2, 0.2 * vol, 0.02, 0.9);
      T('square', 1400 * r, 220, 0.07, 0.05 * vol, 0.01);
      T('sine', 70 * r, 38, 0.9, 0.3 * vol, 0.06);
      N('lowpass', 600, 90, 1.1, 0.2 * vol, 0.08, 0.7);
      break;
    case 'tempeteVent':
      // Cyclone : un vent qui monte en hurlant puis retombe, sur un souffle grave
      N('bandpass', 320, 1500, 1.2, 0.2 * vol, 0, 2.2);
      N('bandpass', 1500, 420, 1.4, 0.16 * vol, 1.0, 2);
      N('lowpass', 260, 120, 2.4, 0.2 * vol, 0.05);
      T('sine', 48, 62, 2.2, 0.16 * vol, 0.1);
      break;
    case 'krakenGronde':
      // grondement sous-marin du Kraken : un souffle étouffé sous la surface, une pulsation très grave qui monte, des bulles qui éclatent
      N('lowpass', 380, 90, 1.9, 0.26 * vol, 0.02);
      T('sine', 34 * r, 58 * r, 1.8, 0.4 * vol, 0.05);
      T('sawtooth', 48 * r, 30, 1.7, 0.09 * vol, 0.3);
      N('bandpass', 180, 520, 1.2, 0.1 * vol, 0.5, 3);
      N('highpass', 1800, 700, 0.18, 0.06 * vol, 1.1);
      break;
    case 'eclipse':
      // le soleil s'éteint : grondement très grave et lent qui descend, souffle sourd qui se referme, quinte profonde tenue en dessous
      T('sine', 62 * r, 38, 4.2, 0.3 * vol, 0.05, 0.4);
      T('sine', 93 * r, 57, 3.6, 0.1 * vol, 0.3, 0.5);
      N('lowpass', 420, 110, 3.4, 0.14 * vol, 0.1, 1, 0.6);
      T('triangle', 31, 29, 4, 0.08 * vol, 0.2, 0.6);
      break;
    case 'krakenClaque':
      // claquement d'un tentacule : fouet mouillé (bruit sec qui chute), plouf sourd de la proie qui passe sous l'eau
      N('highpass', 2400 * r, 900, 0.1, 0.2 * vol);
      T('triangle', 260 * r, 90 * r, 0.16, 0.14 * vol, 0.01);
      N('lowpass', 700, 120, 0.4, 0.2 * vol, 0.08);
      T('sine', 90 * r, 40, 0.35, 0.26 * vol, 0.12);
      break;
    case 'bossChute':
      // chute d'un boss : déflagration, longue ruine qui s'effondre, puis un accord de victoire
      N('lowpass', 2600, 90, 2.4, 0.4 * vol);
      T('sine', 120 * r, 28, 2.2, 0.55 * vol);
      T('sawtooth', 90 * r, 30, 1.8, 0.12 * vol, 0.1);
      N('highpass', 3000, 900, 0.5, 0.18 * vol, 0.05);
      N('bandpass', 700, 200, 1.2, 0.2 * vol, 0.6, 2);
      [262, 330, 392, 523, 659].forEach((fq, i) => T('triangle', fq, fq * 1.003, 0.55, 0.12, 1.6 + i * 0.1));
      break;
    case 'arbre':
      // l'Arbre-monde s'achève : craquement du bois qui s'élève, souffle grave, puis un accord vivant qui s'ouvre en couronne
      N('bandpass', 300, 1400, 0.6, 0.14 * vol, 0.02, 2);
      T('sine', 55 * r, 110 * r, 2.2, 0.38 * vol, 0.05);
      N('lowpass', 420, 140, 1.8, 0.16 * vol, 0.2);
      [hz(57), hz(61), hz(64), hz(69), hz(76)].forEach((fq, i) => T('triangle', fq * r, fq * r * 1.004, 1.1, 0.1 * vol, 0.9 + i * 0.16));
      break;
    case 'chute':
      // la météorite de chair tombe : sifflement qui monte, souffle de l'air déchiré, grondement qui s'enfle
      T('sine', 260, 2400, DUREE_CHUTE, 0.07 * vol);
      T('triangle', 390, 3300, DUREE_CHUTE, 0.03 * vol, 0.04);
      N('bandpass', 400, 3600, DUREE_CHUTE, 0.1 * vol, 0, 1.8);
      T('sine', 50, 90, DUREE_CHUTE, 0.07 * vol);
      break;
    case 'comete': {
      // la comète de spores file : souffle qui s'ouvre puis se referme, sifflement doux qui glisse, grave qui porte
      const dc = CHRONO_VOYAGE.arrivee - CHRONO_VOYAGE.depart;
      N('bandpass', 500, 2600, dc * 0.55, PIC_COMETE * PARTS_COMETE[0] * vol, 0, 1.2);
      N('bandpass', 2600, 420, dc * 0.5, PIC_COMETE * PARTS_COMETE[0] * 0.8 * vol, dc * 0.5, 1.2);
      T('sine', 520 * r, 1240 * r, dc, PIC_COMETE * PARTS_COMETE[1] * vol, 0.03);
      T('sine', 62, 92, dc, PIC_COMETE * PARTS_COMETE[2] * vol);
      [hz(76), hz(81), hz(88)].forEach((fq, i) => T('triangle', fq, fq * 1.002, 0.5, 0.035 * vol, dc - 0.15 + i * 0.09));
      break;
    }
    case 'impact':
      // choc grave sous le niveau de l'alerte d'assaut : coup sourd, éboulis, queue qui s'effondre
      T('sine', 85 * r, 28, 0.95, PIC_IMPACT * PARTS_IMPACT[0] * vol);
      N('lowpass', 1900, 80, 0.8, PIC_IMPACT * PARTS_IMPACT[1] * vol);
      N('highpass', 2600, 800, 0.12, PIC_IMPACT * PARTS_IMPACT[2] * vol);
      break;
    case 'nuee':
      // bourdonnement bref : trois ailes un peu désaccordées et un souffle fin
      T('sawtooth', 205 * r, 235 * r, 0.34, 0.05 * vol);
      T('sawtooth', 212 * r, 248 * r, 0.34, 0.045 * vol, 0.02);
      T('sawtooth', 198 * r, 226 * r, 0.3, 0.04 * vol, 0.05);
      N('bandpass', 1500, 2400, 0.3, 0.05 * vol, 0, 3);
      break;
    case 'criVolant':
      // trille d'ailes de verre : sifflement aigu qui monte et petit bourdon
      T('sine', 1500 * r, 2500 * r, 0.14, 0.09 * vol);
      T('sine', 1800 * r, 2900 * r, 0.12, 0.06 * vol, 0.05);
      T('sawtooth', 230 * r, 300 * r, 0.16, 0.035 * vol);
      break;
    case 'archeAiles':
      // battement d'ailes géantes, grave et lent : un souffle d'air qui roule et deux basses très douces, sans attaque brusque
      T('sine', 52 * r, 38 * r, 1.4, 0.07 * vol, 0.0);
      T('triangle', 78 * r, 60 * r, 1.2, 0.03 * vol, 0.06);
      N('lowpass', 520, 160, 1.5, 0.05 * vol, 0.0, 3);
      N('bandpass', 300, 140, 1.2, 0.03 * vol, 0.5, 2);
      break;
    case 'archeEnvol':
      // envol de l'Arche : une longue montée grave, un grand souffle d'air et trois battements lourds
      T('sine', 40 * r, 120 * r, 3.2, 0.16 * vol, 0.0);
      T('triangle', 60 * r, 180 * r, 3.0, 0.07 * vol, 0.1);
      N('lowpass', 300, 900, 3.0, 0.1 * vol, 0.0, 3);
      for (let i = 0; i < 3; i++) T('sine', 58 * r, 34 * r, 0.9, 0.12 * vol, 0.5 + i * 0.9);
      break;
    case 'ruche':
      // bourdonnement doux et grave d'une ruche : trois ailes très désaccordées, souffle fin, long et sans attaque brusque
      T('sawtooth', 96 * r, 100 * r, 2.4, 0.018 * vol, 0.0);
      T('sawtooth', 101 * r, 97 * r, 2.4, 0.016 * vol, 0.05);
      T('triangle', 192 * r, 198 * r, 2.2, 0.02 * vol, 0.1);
      N('bandpass', 700, 900, 2.0, 0.018 * vol, 0.1, 2);
      break;
    case 'libelluleBourdon':
      // libellule irisée : bourdonnement aigu et nerveux, quatre ailes très rapides qui se désaccordent, léger frisson de souffle
      T('sawtooth', 640 * r, 700 * r, 0.5, 0.03 * vol);
      T('sawtooth', 668 * r, 612 * r, 0.5, 0.026 * vol, 0.02);
      T('triangle', 1290 * r, 1420 * r, 0.46, 0.024 * vol, 0.04);
      T('sine', 2480 * r, 2620 * r, 0.3, 0.012 * vol, 0.1);
      N('bandpass', 3400, 4200, 0.4, 0.02 * vol, 0.02, 3);
      break;
    case 'noctuleReveil': {
      // l’essaim se réveille à la tombée de la nuit : une volée de cris très aigus et brefs, qui plongent, décalés au hasard
      for (let i = 0; i < 4; i++) {
        const d = 0.03 + i * 0.075 + va.u[i % 3] * 0.04, f = (5600 + i * 520 + va.u[(i + 1) % 3] * 700) * r;
        T('sine', f, f * 0.58, 0.07, 0.05 * vol, d, 0.005);
        T('triangle', f * 1.5, f * 0.9, 0.05, 0.018 * vol, d + 0.005, 0.004);
      }
      N('bandpass', 2400, 1500, 0.22, 0.02 * vol, 0.02, 1.4, 0.04);
      break;
    }
    case 'noctuleAiles':
      // froissement d’ailes de cuir : souffle mat qui claque deux fois, très discret
      N('bandpass', 700 * r, 1300 * r, 0.12, 0.05 * vol, 0, 1.6, 0.03);
      N('bandpass', 1300 * r, 800 * r, 0.1, 0.04 * vol, 0.13, 1.6, 0.025);
      C('highpass', 3200, 2400, 0.1, 0.02 * vol, 0.04, 1, 1.4);
      break;
    case 'noctuleEbloui':
      // éblouie : un petit cri perçant qui s’étrangle, la lumière qui la frappe
      T('sine', 7400 * r, 3000 * r, 0.1, 0.08 * vol, 0, 0.004);
      T('triangle', 5200 * r, 2400 * r, 0.08, 0.03 * vol, 0.02, 0.004);
      N('highpass', 5000, 3000, 0.05, 0.02 * vol, 0.01);
      break;
    case 'noctuleEclot':
      // éclosion au perchoir : petit « plop » mouillé, puis le premier cri qui monte
      T('sine', 240 * r, 110 * r, 0.09, 0.2 * vol, 0, 0.006);
      N('lowpass', 800, 260, 0.08, 0.06 * vol);
      T('sine', 2800 * r, 5600 * r, 0.12, 0.06 * vol, 0.09, 0.01);
      T('triangle', 4200 * r, 6400 * r, 0.08, 0.02 * vol, 0.12, 0.008);
      break;
    case 'bombeChute':
      // bombe d'acide qui tombe : sifflement qui plonge et un souffle fin
      T('sine', 2300 * r, 360 * r, 0.62, 0.1 * vol);
      T('triangle', 1500 * r, 280 * r, 0.6, 0.04 * vol, 0.03);
      N('highpass', 4200, 2200, 0.5, 0.03 * vol, 0.05);
      break;
    case 'rouleauSifflet':
      // sifflet de la soupape : une note aiguë qui monte et se tient 1,6 s, sa quinte, et un long jet de vapeur qui s'étire
      T('sine', 1500 * r, 2100 * r, 1.6, 0.11 * vol, 0, 0.05);
      T('triangle', 2250 * r, 3150 * r, 1.5, 0.05 * vol, 0.03, 0.05);
      T('sine', 760 * r, 1050 * r, 1.4, 0.05 * vol, 0.02, 0.05);
      N('highpass', 3800, 2400, 1.7, 0.09 * vol, 0, 1.2, 0.06);
      N('bandpass', 1800, 1200, 1.2, 0.04 * vol, 0.1, 0.8);
      break;
    case 'moissonScie':
      // ronflement de la scie : une dent qui mord en rafale rapide, une plainte métallique aiguë, un grondement de moteur dessous
      for (let k = 0; k < 8; k++) N('highpass', 3000, 2000, 0.03, 0.05 * vol, k * 0.045, 1, 0.002);
      T('sawtooth', 520 * r, 600 * r, 0.4, 0.04 * vol, 0, 0.03);
      T('sine', 74 * r, 68 * r, 0.4, 0.05 * vol, 0, 0.04);
      break;
    case 'moissonCoupe':
      // coupe d'un tentacule : un claquement net de la scie qui tranche, puis un flac mouillé de sève qui gicle
      N('highpass', 2600, 1200, 0.07, 0.1 * vol, 0, 1, 0.002);
      T('square', 240 * r, 90 * r, 0.1, 0.06 * vol, 0, 0.002);
      N('bandpass', 700, 300, 0.22, 0.08 * vol, 0.05, 1.4, 0.01);
      T('sine', 160 * r, 70 * r, 0.25, 0.07 * vol, 0.05, 0.01);
      break;
    case 'moissonSurchauffe':
      // la scie surchauffe : un long chuintement de vapeur et une note métallique qui retombe
      N('highpass', 3200, 1800, 1.4, 0.08 * vol, 0, 1.2, 0.05);
      T('sawtooth', 600 * r, 160 * r, 1.0, 0.04 * vol, 0, 0.03);
      N('bandpass', 1500, 900, 1.0, 0.04 * vol, 0.1, 0.8);
      break;
    case 'regieRepli':
      // l'antenne se replie : un glissando grave descendant (l'onde qui s'éteint), un claquement de vérins et un souffle de vapeur
      T('sawtooth', 520 * r, 90 * r, 0.7, 0.05 * vol, 0, 0.02);
      T('sine', 260 * r, 60 * r, 0.8, 0.07 * vol, 0.05, 0.02);
      N('highpass', 3000, 1500, 0.5, 0.05 * vol, 0.3, 0.9, 0.05);
      break;
    case 'regieAntenne':
      // l'antenne éclate : un craquement électrique, un fracas de métal, un grondement qui retombe
      for (let k = 0; k < 4; k++) N('bandpass', 2600 - k * 400, 900, 0.05, 0.06 * vol, k * 0.04, 1.6, 0.002);
      N('lowpass', 1600, 250, 0.8, 0.09 * vol, 0.05, 0.6, 0.01);
      T('sawtooth', 700 * r, 90 * r, 0.5, 0.05 * vol, 0, 0.01);
      break;
    case 'pompePlante':
      // la pompe se plante : un coup sourd de masse dans le sol, un grincement de vérins, puis le sifflement d'une vanne qui s'ouvre
      T('sine', 90 * r, 38 * r, 0.7, 0.12 * vol, 0, 0.004);
      N('lowpass', 500, 200, 0.5, 0.08 * vol, 0, 0.6, 0.004);
      T('sawtooth', 180 * r, 130 * r, 0.7, 0.04 * vol, 0.15, 0.05);
      N('highpass', 3200, 1800, 0.9, 0.05 * vol, 0.6, 1.0, 0.1);
      break;
    case 'pompeAspire':
      // aspiration : un gargouillis liquide qui monte, un ronflement de moteur de pompe
      T('sawtooth', 70 * r, 90 * r, 0.5, 0.035 * vol, 0, 0.05);
      T('sine', 180 * r, 420 * r, 0.45, 0.05 * vol, 0, 0.03);
      N('bandpass', 700, 1300, 0.5, 0.05 * vol, 0.05, 1.5, 0.05);
      break;
    case 'pompeRend':
      // la cuve éclate : fracas de verre, grande gerbe d'eau qui retombe
      for (let k = 0; k < 5; k++) N('highpass', 3800 - k * 300, 2400, 0.05, 0.06 * vol, k * 0.03, 1.4, 0.002);
      N('lowpass', 1800, 300, 0.9, 0.09 * vol, 0.04, 0.6, 0.01);
      T('sine', 120 * r, 50 * r, 0.5, 0.08 * vol, 0.03, 0.01);
      break;
    case 'phareBourdon':
      // le projecteur qui ronronne : un bourdonnement de transformateur, une note aiguë de lampe à arc qui vacille
      T('sawtooth', 100 * r, 100 * r, 0.9, 0.04 * vol, 0, 0.1);
      T('sine', 200 * r, 204 * r, 0.9, 0.04 * vol, 0, 0.1);
      N('bandpass', 2400, 2600, 0.9, 0.02 * vol, 0, 3, 0.15);
      break;
    case 'phareExtinction':
      // la lanterne surchauffe : un claquement de disjoncteur, une note qui s'effondre, puis un long chuintement de vapeur
      N('highpass', 2000, 900, 0.06, 0.1 * vol, 0, 1, 0.002);
      T('sawtooth', 520 * r, 60 * r, 0.9, 0.06 * vol, 0.04, 0.01);
      N('highpass', 3000, 1600, 1.3, 0.06 * vol, 0.3, 1.2, 0.08);
      break;
    case 'phareLanterne':
      // la lanterne éclate : un fracas de verre qui se brise, un gong d'acier et un grondement
      for (let k = 0; k < 7; k++) N('highpass', 4200 - k * 300, 2600, 0.05, 0.07 * vol, k * 0.035, 1.4, 0.002);
      T('triangle', 310 * r, 120 * r, 0.6, 0.07 * vol, 0.05, 0.004);
      T('sine', 70 * r, 40 * r, 0.5, 0.09 * vol, 0.05, 0.02);
      break;
    case 'gyroAlerte':
      // klaxon d'alerte de passe : trois notes carrées qui montent, nettes, de quoi se retourner
      for (let k = 0; k < 3; k++) { T('square', 640 * r * (1 + k * 0.12), 640 * r * (1 + k * 0.12), 0.16, 0.05 * vol, k * 0.22, 0.004); T('triangle', 320 * r * (1 + k * 0.12), 320 * r * (1 + k * 0.12), 0.16, 0.05 * vol, k * 0.22, 0.004); }
      break;
    case 'gyroRafale':
      // mitraillage : six claquements secs et rapprochés, un grondement de culasse dessous
      for (let k = 0; k < 6; k++) { N('highpass', 2300, 1500, 0.035, 0.07 * vol, k * 0.055, 1, 0.002); T('square', 150 * r, 80 * r, 0.04, 0.03 * vol, k * 0.055, 0.002); }
      N('lowpass', 420, 200, 0.4, 0.05 * vol, 0, 1, 0.02);
      break;
    case 'gyroRotor':
      // battement des rotors : coups graves et sourds qui se suivent, un ronflement de turbine par-dessus
      for (let k = 0; k < 6; k++) N('lowpass', 300, 180, 0.09, 0.09 * vol, k * 0.1, 1, 0.01);
      T('triangle', 82 * r, 74 * r, 0.7, 0.05 * vol, 0, 0.05);
      N('bandpass', 900, 700, 0.7, 0.02 * vol, 0, 2, 0.1);
      break;
    case 'arriveRouleau':
      // arrivée du Rouleau-forge : un grondement de chenille très grave et deux coups d'enclume sourds, 0,9 s
      T('sine', 56 * r, 46 * r, 0.9, 0.07 * vol, 0, 0.08);
      N('lowpass', 260, 120, 0.8, 0.05 * vol, 0, 0.7, 0.1);
      T('triangle', 190 * r, 120 * r, 0.3, 0.05 * vol, 0.25, 0.004);
      T('triangle', 170 * r, 105 * r, 0.3, 0.05 * vol, 0.55, 0.004);
      break;
    case 'arriveGyro':
      // arrivée du Gyrodyne : des coups de rotor graves qui se rapprochent (de plus en plus serrés), 0,8 s
      for (let k = 0; k < 5; k++) N('lowpass', 320, 190, 0.08, (0.03 + k * 0.012) * vol, k * (0.17 - k * 0.02), 1, 0.01);
      T('triangle', 78 * r, 96 * r, 0.8, 0.04 * vol, 0, 0.1);
      break;
    case 'arriveMoisson':
      // arrivée de la Moissonneuse : une scie qui monte en régime et mord, 0,7 s
      T('sawtooth', 90 * r, 280 * r, 0.6, 0.035 * vol, 0, 0.1);
      for (let k = 0; k < 6; k++) N('highpass', 3000, 2200, 0.03, 0.035 * vol, 0.2 + k * 0.07, 1, 0.002);
      break;
    case 'arrivePhare':
      // arrivée de la Tour-phare : une lampe qui chauffe, deux notes pures en quinte qui montent, 0,8 s
      T('sine', 220 * r, 440 * r, 0.8, 0.05 * vol, 0, 0.2);
      T('sine', 330 * r, 660 * r, 0.7, 0.03 * vol, 0.1, 0.2);
      N('bandpass', 2400, 3200, 0.6, 0.015 * vol, 0.1, 3, 0.2);
      break;
    case 'arrivePompe':
      // arrivée de la Pompe-vampire : une gorgée visqueuse qui descend et des bulles, 0,7 s
      T('sine', 170 * r, 80 * r, 0.5, 0.06 * vol, 0, 0.03);
      N('bandpass', 700, 300, 0.6, 0.045 * vol, 0.05, 1.8, 0.05);
      C('bandpass', 1100, 600, 0.4, 0.03 * vol, 0.2, 2, 0.8);
      break;
    case 'arriveRegie':
      // arrivée de la Régie-antenne : parasites de radio, puis deux bips d'accroche aigus, 0,6 s
      C('highpass', 3000, 2200, 0.3, 0.04 * vol, 0, 1.2, 2);
      T('square', 1200 * r, 1200 * r, 0.08, 0.025 * vol, 0.3, 0.004);
      T('square', 1600 * r, 1600 * r, 0.1, 0.025 * vol, 0.42, 0.004);
      break;
    case 'arrivePortique':
      // arrivée du Portique : un claquement de rail, un choc de poutre qui descend et un grondement, 0,9 s
      N('highpass', 2200, 1000, 0.06, 0.07 * vol, 0, 1, 0.002);
      T('triangle', 210 * r, 90 * r, 0.5, 0.06 * vol, 0.02, 0.004);
      T('sine', 62 * r, 44 * r, 0.9, 0.06 * vol, 0.05, 0.05);
      break;
    case 'arriveExcav':
      // arrivée de l'Excavatrice : un moteur diesel qui monte, puis trois claquements de godets de plus en plus rapprochés, 0,9 s
      T('sawtooth', 48 * r, 74 * r, 0.8, 0.045 * vol, 0, 0.1);
      N('lowpass', 300, 500, 0.8, 0.04 * vol, 0, 0.8, 0.1);
      for (let k = 0; k < 3; k++) T('triangle', 320 * r, 180 * r, 0.07, 0.05 * vol, 0.3 + k * (0.22 - k * 0.04), 0.003);
      break;
    case 'excavCreuse':
      // la roue mord le sol : un grincement d'acier qui descend, des gravats qui roulent et un choc sourd, 0,8 s
      T('sawtooth', 190 * r, 70 * r, 0.6, 0.05 * vol, 0, 0.02);
      C('bandpass', 900, 400, 0.7, 0.06 * vol, 0.05, 1.5, 1.4);
      T('sine', 80 * r, 40 * r, 0.4, 0.1 * vol, 0.02, 0.004);
      break;
    case 'excavBourrage':
      // la roue se bourre : un grincement qui ralentit et cale, un clac, puis deux coups de klaxon grave (le signal de la fenêtre), 1 s
      T('sawtooth', 240 * r, 60 * r, 0.45, 0.05 * vol, 0, 0.01);
      N('highpass', 1800, 900, 0.07, 0.07 * vol, 0.45, 1, 0.002);
      T('square', 196 * r, 196 * r, 0.16, 0.05 * vol, 0.55, 0.01);
      T('square', 196 * r, 196 * r, 0.22, 0.05 * vol, 0.78, 0.01);
      break;
    case 'portiqueBip':
      // avertissement de largage : trois bips purs et nets (sine aiguë, ni le klaxon carré du Gyrodyne ni la sirène), 0,45 s
      for (let k = 0; k < 3; k++) T('sine', 1480 * r, 1480 * r, 0.09, 0.07 * vol, k * 0.15, 0.004);
      break;
    case 'portiqueImpact':
      // impact des conteneurs : un choc grave, un clang de tôle et la poussière qui retombe, 0,6 s
      T('sine', 95 * r, 36 * r, 0.5, 0.14 * vol, 0, 0.004);
      N('lowpass', 700, 200, 0.45, 0.08 * vol, 0, 0.7, 0.004);
      T('triangle', 240 * r, 110 * r, 0.35, 0.05 * vol, 0.02, 0.004);
      N('highpass', 2800, 1500, 0.12, 0.05 * vol, 0, 1, 0.002);
      break;
    case 'phareFaisceau':
      // faisceau de la Tour-phare : un trait de lumière, une note fine qui file vers l'aigu et un grésillement, 0,35 s
      T('sine', 900 * r, 2400 * r, 0.32, 0.05 * vol, 0, 0.02);
      T('triangle', 450 * r, 1200 * r, 0.3, 0.02 * vol, 0.01, 0.02);
      C('highpass', 3500, 3000, 0.25, 0.025 * vol, 0.03, 1, 2);
      break;
    case 'zepSiffle':
      // sifflement des bombes qui se détachent : deux notes pures qui plongent, 1,4 s, et un souffle fin qui s'éteint
      T('sine', 2700 * r, 520 * r, 1.4, 0.08 * vol);
      T('sine', 2250 * r, 430 * r, 1.4, 0.06 * vol, 0.12);
      T('triangle', 1350 * r, 300 * r, 1.3, 0.03 * vol, 0.2);
      N('highpass', 5200, 2600, 1.2, 0.03 * vol, 0.1, 2);
      break;
    case 'fwoump':
      // lance-ciel : « fwoump » grave et sec, la poche d'air qui claque, un souffle bref et les épines qui fusent
      T('sine', 150 * r, 52 * r, 0.2, 0.3 * vol);
      T('triangle', 96 * r, 46 * r, 0.14, 0.16 * vol);
      N('lowpass', 800, 150, 0.1, 0.16 * vol, 0, 1);
      N('bandpass', 2800 * r, 1700, 0.07, 0.05 * vol, 0.03, 2);
      break;
    case 'flamme':
      // lance-flammes : souffle qui rugit (bruit filtré qui monte puis retombe), grondement de gaz et crépitement d'étincelles
      N('bandpass', 700 * r, 1500, 0.3, 0.12 * vol, 0, 1.2, 0.05);
      N('lowpass', 420, 220, 0.3, 0.1 * vol, 0, 1, 0.04);
      T('sawtooth', 70 * r, 55 * r, 0.26, 0.03 * vol, 0, 0.04);
      C('highpass', 3800, 2800, 0.24, 0.03 * vol, 0.04, 1, 1.6);
      break;
    case 'brouille':
      // brouilleur : grésillement discret d'antenne (parasites filtrés qui crépitent), bourdonnement électrique ténu et petit glissando aigu
      C('highpass', 3200, 2400, 0.5, 0.05 * vol, 0, 1.2, 2.2);
      N('bandpass', 1500 * r, 2300 * r, 0.45, 0.035 * vol, 0.02, 2.5, 0.08);
      T('square', 118 * r, 112 * r, 0.42, 0.012 * vol, 0, 0.06);
      T('sine', 2600 * r, 3400 * r, 0.16, 0.012 * vol, 0.12, 0.03);
      break;
    case 'fuseeSiffle':
      // fusée éclairante qui part : sifflement fin qui monte, un souffle de poudre qui crépite
      T('sine', 900 * r, 2600 * r, 0.7, 0.06 * vol, 0, 0.03);
      T('triangle', 1350 * r, 3100 * r, 0.6, 0.025 * vol, 0.04, 0.03);
      N('highpass', 2600, 4200, 0.65, 0.035 * vol, 0.02, 1.4);
      break;
    case 'fuseePop':
      // éclatement : « pop » sec, un souffle bref et une note claire qui retombe (la lumière qui s'allume)
      T('sine', 420 * r, 130 * r, 0.1, 0.2 * vol, 0, 0.004);
      N('bandpass', 2400 * r, 1200, 0.08, 0.08 * vol, 0, 1.2);
      T('sine', 3200 * r, 2100 * r, 0.25, 0.03 * vol, 0.04, 0.01);
      break;
    case 'fanalAllume':
      // le fanal s'allume : deux notes claires et rondes qui montent comme une lueur qui gonfle, un souffle humide au départ
      T('sine', 520 * r, 780 * r, 0.5, 0.07 * vol, 0, 0.06);
      T('sine', 1040 * r, 1560 * r, 0.42, 0.035 * vol, 0.05, 0.06);
      T('triangle', 780 * r, 1170 * r, 0.3, 0.02 * vol, 0.12, 0.05);
      N('lowpass', 900, 400, 0.12, 0.03 * vol, 0, 1);
      break;
    case 'fanalEteint':
      // le fanal s'éteint, touché fort : la lueur retombe d'un trait et se tait, un petit claquement mouillé
      T('sine', 700 * r, 190 * r, 0.32, 0.08 * vol, 0, 0.004);
      T('triangle', 420 * r, 120 * r, 0.26, 0.03 * vol, 0.02, 0.004);
      N('lowpass', 1200, 200, 0.16, 0.05 * vol, 0, 1);
      break;
    case 'dard':
      // dard : sifflement fin qui plonge, petit claquement à l'impact
      T('sine', 1900 * r, 520 * r, 0.16, 0.07 * vol);
      N('highpass', 3200, 2000, 0.05, 0.05 * vol, 0.13);
      break;
  }
}
