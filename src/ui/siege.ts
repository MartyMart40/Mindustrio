/** Textes du siège : garnisons, phases de la forteresse, surrégime. Logique pure, testée sans DOM. */
import { OVERDRIVE } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState, Outpost } from '../sim/types';
import { canOverdrive } from '../sim/evolution';
import { fortressPhaseOf, garrisonMax } from '../sim/scale';

export interface Garnison { reste: number; max: number; part: number; texte: string }

/** Garnison d'un bastion ou de la forteresse (réserve absente : pleine). */
export function garnison(state: GameState, o: Outpost): Garnison | null {
  if (o.kind !== 'bastion' && o.kind !== 'forteresse') return null;
  const max = garrisonMax(state, o.kind);
  const reste = Math.max(0, Math.min(max, Math.round(o.reserve ?? max)));
  return { reste, max, part: max > 0 ? reste / max : 0, texte: 'Garnison ' + reste + ' / ' + max };
}

export const PHASE_NOMS: Record<1 | 2 | 3, string> = {
  1: 'phase 1 sur 3 : le siège commence',
  2: 'phase 2 sur 3 : elle contre-attaque vers ton camp',
  3: 'phase 3 sur 3 : elle appelle à l’aide',
};

/** Phase de la forteresse ouverte (déduite de ses points de vie si la simulation ne l'a pas encore posée). */
export function phaseForteresse(o: Outpost): 1 | 2 | 3 | null {
  if (o.kind !== 'forteresse' || o.shielded) return null;
  return o.phase ?? fortressPhaseOf(o.hp, o.maxHp);
}

export interface EtatSurregime {
  /** 'pret', 'actif', 'recupere', 'refus' */
  etat: 'pret' | 'actif' | 'recupere' | 'refus';
  /** jauge de 0 à 1 : durée restante en actif, récupération écoulée sinon */
  jauge: number;
  /** texte court du bouton */
  court: string;
  /** raison lisible (info-bulle) */
  raison: string;
}

/** État du bouton Surrégime. Renvoie null tant que l'organe n'est pas encore pertinent (stade trop bas). */
export function etatSurregime(state: GameState): EtatSurregime | null {
  if (state.evo.stage < OVERDRIVE.stage) return null;
  const od = state.brain.overdrive;
  if (od !== undefined && state.tick < od.until) {
    const left = od.until - state.tick;
    return { etat: 'actif', jauge: left / OVERDRIVE.ticks, court: 'Surrégime ' + Math.ceil(left / TPS) + ' s', raison: 'Le cerveau tourne à plein régime encore ' + Math.ceil(left / TPS) + ' s.' };
  }
  if (od !== undefined && state.tick < od.ready) {
    const left = od.ready - state.tick;
    return { etat: 'recupere', jauge: 1 - left / OVERDRIVE.recover, court: 'Récupère ' + Math.ceil(left / TPS) + ' s', raison: 'Le cerveau récupère encore ' + Math.ceil(left / TPS) + ' s.' };
  }
  const chk = canOverdrive(state);
  if (!chk.ok) {
    return { etat: 'refus', jauge: Math.min(1, state.stock.biomasse / OVERDRIVE.cost), court: 'Surrégime', raison: chk.reason || 'Impossible pour l’instant.' };
  }
  return {
    etat: 'pret', jauge: 1, court: 'Surrégime',
    raison: 'Brûle ' + OVERDRIVE.cost + ' de biomasse : pousse, absorption, éclosions et régénération montent pendant ' + Math.round(OVERDRIVE.ticks / TPS) + ' s, puis le cerveau récupère ' + Math.round(OVERDRIVE.recover / TPS) + ' s.',
  };
}
