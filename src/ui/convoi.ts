/**
 * Textes et décisions d'interface du convoi de ravitaillement (fonctions pures : le journal, les notifications
 * et le conseil). app.ts les branche sur les événements de la simulation.
 */
import { CONVOI, CREATURES } from '../content/content';
import type { Cost, GameState, SimEvent } from '../sim/types';
import { TPS } from '../sim/types';
import { costWords } from './widgets';

/** Groupe des messages du convoi (niveau « combat », voir messages.ts). */
export const GROUPE_CONVOI = 'convoi';

/** Le côté annoncé avec sa préposition : « au nord », « à l'est », « au centre ». */
export function cotePhrase(side: string): string {
  if (side === 'est' || side === 'ouest') return 'à l’' + side;
  if (side === 'centre') return 'au centre';
  return 'au ' + side;
}

/** Notification d'annonce : courte, avec l'ordre d'intercepter. */
export function convoiAnnonceTexte(side: string): string {
  return 'Un convoi traverse ' + cotePhrase(side) + ' : intercepte-le !';
}

/** Phrase longue gardée au journal. */
export function convoiAnnonceJournal(side: string, trucks: number): string {
  return 'Un convoi de ' + trucks + ' camions blindés, escortés de soldats, traverse ' + cotePhrase(side) + ' dans '
    + Math.round(CONVOI.announce / TPS) + ' s : son trajet est en pointillé jaune sur la carte et la minicarte. Il ne cherche pas le combat, mais l’escorte riposte. '
    + 'Chaque camion détruit lâche son butin ; s’il arrive, le bastion visé est renforcé.';
}

/** Vrai si le joueur a de quoi attaquer : au moins trois créatures qui mordent ou tirent (hors nuées de moucherons). */
export function aDesBibittesDAttaque(state: GameState): boolean {
  let n = 0;
  for (const c of state.creatures.values()) {
    const d = CREATURES[c.type];
    if (d !== undefined && d.damage > 0 && d.swarm === undefined && ++n >= 3) return true;
  }
  return false;
}

/** Conseil au joueur qui a des bibittes d'attaque (la posture Chasse est celle des couveuses par défaut). */
export const CONSEIL_CONVOI = 'Envoie tes bibittes sur le convoi : en posture Chasse, elles le rejoignent. Le butin est pour toi.';

/** Camion détruit : le butin versé, en une ligne. */
export function convoiCamionTexte(loot: Cost): string {
  return 'Camion détruit : ' + costWords(loot) + '.';
}

/** Texte de l'arrivée d'un camion. */
export function convoiArriveTexte(renfort: boolean): string {
  return renfort ? 'Un camion est arrivé : le bastion visé est renforcé.' : 'Un camion est arrivé à destination.';
}

/** Bilan de fin de convoi : notification courte et phrase longue du journal. */
export function convoiBilan(ev: Extract<SimEvent, { type: 'convoiFin' }>): { court: string; long: string; bon: boolean } {
  if (ev.detruit) {
    return {
      court: 'Convoi pillé en entier : Pillard !',
      long: 'Convoi pillé en entier : ' + ev.tues + ' camions détruits. Butin des camions : ' + costWords(ev.butin) + '. Bonus de pillage : ' + costWords(ev.bonus) + '. Haut fait Pillard.',
      bon: true,
    };
  }
  const butin = ev.tues > 0 ? ' Butin : ' + costWords(ev.butin) + '.' : ' Aucun butin.';
  const court = ev.camions > 0 ? 'Convoi passé : ' + ev.camions + (ev.camions > 1 ? ' camions arrivés' : ' camion arrivé') : 'Convoi dispersé';
  return {
    court,
    long: 'Convoi terminé : ' + ev.camions + ' camions arrivés, ' + ev.tues + ' détruits.' + butin + (ev.camions > 0 ? ' Le bastion visé est un peu plus solide.' : ''),
    bon: ev.tues > 0,
  };
}
