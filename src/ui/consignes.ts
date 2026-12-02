/**
 * Consignes des couveuses et matrices (sim-06) : ce qui éclot et la posture des créatures.
 * Logique pure : le modèle que la fiche affiche, et la commande que ses boutons envoient.
 */
import { CREATURES, ORGANS, POSTURES, POSTURE_ORDER } from '../content/content';
import { hatchOf, postureOf } from '../sim/orders';
import type { Command, CreatureId, Organ, PostureId } from '../sim/types';
import { costWords } from './widgets';

/** Hauteur minimale des boutons de consigne, en px (cible tactile). */
export const CONSIGNE_BTN_MIN = 44;

export interface ChoixEclosion { id: CreatureId; name: string; cout: string; actif: boolean }
export interface ChoixPosture { id: PostureId; name: string; actif: boolean }
export interface ConsigneModel {
  /** les créatures possibles ; vide ou une seule : pas de choix à proposer */
  eclosion: ChoixEclosion[];
  postures: ChoixPosture[];
  /** « Éclot : Rampant. Posture : Chasse. » */
  resume: string;
  /** description de la posture active */
  desc: string;
}

/** Vrai pour une couveuse ou une matrice (un organe qui fait éclore). */
export function recoitConsigne(type: string): boolean {
  const d = (ORGANS as Record<string, { spawn?: CreatureId }>)[type];
  return d !== undefined && d.spawn !== undefined;
}

/** Le modèle de la fiche pour cet organe, ou null s'il ne reçoit pas de consigne. */
export function consigneModel(o: Organ): ConsigneModel | null {
  if (!recoitConsigne(o.type)) return null;
  const def = ORGANS[o.type];
  const cur = hatchOf(o);
  const post = postureOf(o);
  const liste = def.spawns ?? (def.spawn !== undefined ? [def.spawn] : []);
  const eclosion = liste.map((id): ChoixEclosion => {
    const cost = id === def.spawn ? def.spawnCost : CREATURES[id].cost ?? def.spawnCost;
    return { id, name: CREATURES[id].name, cout: cost ? costWords(cost) : '', actif: id === cur };
  });
  const postures = POSTURE_ORDER.map((id): ChoixPosture => ({ id, name: POSTURES[id].name, actif: id === post }));
  const parts: string[] = [];
  if (cur !== undefined) parts.push('Éclot : ' + CREATURES[cur].name + '.');
  parts.push('Posture : ' + POSTURES[post].name + '.');
  return { eclosion, postures, resume: parts.join(' '), desc: POSTURES[post].desc };
}

/** La commande d'un bouton de consigne. */
export function commandeConsigne(id: number, hatch?: CreatureId, posture?: PostureId): Command {
  const c: { type: 'consigne'; id: number; hatch?: CreatureId; posture?: PostureId } = { type: 'consigne', id };
  if (hatch !== undefined) c.hatch = hatch;
  if (posture !== undefined) c.posture = posture;
  return c;
}
