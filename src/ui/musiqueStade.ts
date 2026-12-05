/**
 * Musique qui grandit avec la colonie : calcul pur (aucun DOM, aucun WebAudio).
 * La partition du biome reste la base. Selon le stade du cerveau (state.evo.stage, de 1 à 4),
 * des voix s'ajoutent : stade 1 sobre, stade 2 contre-chant, stade 3 arpège, stade 4 nappe grave
 * et accent rythmique léger. Les niveaux sont relatifs et passent ensuite par le bus Musique.
 */

/** dernier stade pris en compte (au delà, on reste sur la partition du stade 4) */
export const STADE_MAX = 4;
/** durée caractéristique du fondu d'entrée d'une voix, en secondes (constante de temps) */
export const FONDU_ENTREE_S = 2.5;
/** durée caractéristique du fondu de sortie, en secondes */
export const FONDU_SORTIE_S = 1.2;

/** Niveaux relatifs (0..1) des voix ajoutées et multiplicateur de tempo. */
export interface PlanStade { contre: number; arpege: number; grave: number; accent: number; tempo: number }
export type VoixStade = 'contre' | 'arpege' | 'grave' | 'accent';
/** t et dur en temps (noires) depuis le début de la mesure */
export interface NoteStade { t: number; dur: number; midi: number; voix: VoixStade; vel: number }

/** Stade ramené dans 1..STADE_MAX (valeur invalide : stade 1). */
export function stadeValide(stade: number): number {
  if (!Number.isFinite(stade)) return 1;
  return Math.max(1, Math.min(STADE_MAX, Math.floor(stade)));
}

/**
 * Quelles couches à quel stade, et à quel niveau relatif.
 * Le tempo monte très légèrement : +1 % par stade au dessus du premier.
 */
export function planStade(stade: number): PlanStade {
  const s = stadeValide(stade);
  return {
    contre: s >= 2 ? 0.55 : 0,
    arpege: s >= 3 ? 0.5 : 0,
    grave: s >= 4 ? 0.7 : 0,
    accent: s >= 4 ? 0.45 : 0,
    tempo: 1 + 0.01 * (s - 1),
  };
}

/** Demi-tons d'un degré du mode (au delà de l'octave compris). */
function semisDeg(mode: number[], deg: number): number {
  const o = Math.floor(deg / 7);
  return mode[deg - o * 7] + 12 * o;
}

/**
 * Notes des voix de stade pour une mesure de 4 temps.
 * @param stade stade de la colonie
 * @param racine fondamentale MIDI du biome
 * @param mode mode de 7 marches du biome
 * @param degAccord degré de la fondamentale de l'accord courant
 * @param mesure numéro de mesure (varie le contre-chant un tour sur deux)
 * Déterministe, sans hasard.
 */
export function notesStade(stade: number, racine: number, mode: number[], degAccord: number, mesure: number): NoteStade[] {
  const p = planStade(stade);
  const sm = (d: number): number => racine + semisDeg(mode, degAccord + d);
  const notes: NoteStade[] = [];
  if (p.contre > 0) {
    const impair = mesure % 2 !== 0;
    const a = impair ? [2, 1] : [4, 2];
    notes.push({ t: impair ? 1 : 0.5, dur: 1.5, midi: sm(a[0]) + 24, voix: 'contre', vel: 0.7 });
    notes.push({ t: 2.5, dur: 1.5, midi: sm(a[1]) + 24, voix: 'contre', vel: 0.55 });
  }
  if (p.arpege > 0) {
    const motif = [0, 2, 4, 7, 4, 2, 4, 2];
    motif.forEach((d, k) => notes.push({ t: k * 0.5, dur: 0.45, midi: sm(d) + 12, voix: 'arpege', vel: k % 4 === 0 ? 0.85 : 0.55 }));
  }
  if (p.grave > 0) {
    let m = racine - 12 + (semisDeg(mode, degAccord) % 12);
    if (m < 28) m += 12;
    notes.push({ t: 0, dur: 4, midi: m, voix: 'grave', vel: 0.9 });
  }
  if (p.accent > 0) {
    notes.push({ t: 1, dur: 0.25, midi: racine + 12, voix: 'accent', vel: 0.5 });
    notes.push({ t: 3, dur: 0.25, midi: racine + 12, voix: 'accent', vel: 0.4 });
  }
  notes.sort((x, y) => x.t - y.t);
  return notes;
}
