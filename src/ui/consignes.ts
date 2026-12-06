/**
 * Consignes des couveuses et matrices (sim-06) : ce qui éclot et la posture des créatures.
 * Logique pure : le modèle que la fiche affiche, et la commande que ses boutons envoient.
 */
import { CREATURES, ORGANS, POSTURES, POSTURE_ORDER } from '../content/content';
import { hatchOf, postureOf } from '../sim/orders';
import { serpentDebloque } from '../sim/serpent';
import type { CibleEpargne, Command, CreatureId, GameState, Organ, PostureId } from '../sim/types';
import { raisonRefus } from '../sim/epargne';
import { cibleCreature, estCible } from './epargneUi';
import { costWords } from './widgets';

/** Hauteur minimale des boutons de consigne, en px (cible tactile). */
export const CONSIGNE_BTN_MIN = 44;

export interface ChoixEclosion { id: CreatureId; name: string; cout: string; actif: boolean;
  /** raison du verrouillage (Serpent céleste avant deux méga différentes écloses) ; absent : choisissable */
  verrou?: string }
export interface ChoixPosture { id: PostureId; name: string; actif: boolean }
/** « Épargner pour : Serpent céleste » sur la fiche d'un couveur : la méga-bibitte choisie, et si l'épargne la vise déjà. */
export interface EpargneFiche { cible: CibleEpargne; nom: string; actif: boolean }
export interface ConsigneModel {
  /** méga-bibitte choisie en éclosion : bouton « Épargner pour » (absent pour une créature ordinaire ou une cible impossible) */
  epargne?: EpargneFiche;
  /** les créatures possibles ; vide ou une seule : pas de choix à proposer */
  eclosion: ChoixEclosion[];
  postures: ChoixPosture[];
  /** « Éclot : Rampant. Posture : Chasse. » */
  resume: string;
  /** description de la posture active */
  desc: string;
  /** nombre d'autres organes du même type dont la consigne diffère */
  autres: number;
  /** libellé du bouton « Appliquer aux autres » (vide s'il n'y en a pas) */
  tous: string;
}

/** Vrai pour une couveuse ou une matrice (un organe qui fait éclore). */
export function recoitConsigne(type: string): boolean {
  const d = (ORGANS as Record<string, { spawn?: CreatureId }>)[type];
  return d !== undefined && d.spawn !== undefined;
}

/** Le modèle de la fiche pour cet organe, ou null s'il ne reçoit pas de consigne. */
export function consigneModel(o: Organ, autres = 0, etat?: GameState): ConsigneModel | null {
  if (!recoitConsigne(o.type)) return null;
  const def = ORGANS[o.type];
  const cur = hatchOf(o);
  const post = postureOf(o);
  const liste = def.spawns ?? (def.spawn !== undefined ? [def.spawn] : []);
  const eclosion = liste.map((id): ChoixEclosion => {
    const cost = id === def.spawn ? def.spawnCost : CREATURES[id].cost ?? def.spawnCost;
    const ch: ChoixEclosion = { id, name: CREATURES[id].name, cout: cost ? costWords(cost) : '', actif: id === cur };
    if (CREATURES[id].serpent === true && etat !== undefined && !serpentDebloque(etat)) ch.verrou = 'Verrouillé : fais d’abord éclore deux méga-bibittes différentes.';
    return ch;
  });
  const postures = POSTURE_ORDER.map((id): ChoixPosture => ({ id, name: POSTURES[id].name, actif: id === post }));
  const parts: string[] = [];
  if (cur !== undefined) parts.push('Éclot : ' + CREATURES[cur].name + (CREATURES[cur].cap === 1 ? ' (une seule en vie à la fois)' : '') + '.');
  parts.push('Posture : ' + POSTURES[post].name + '.');
  const nom = def.name.toLowerCase();
  const tous = autres <= 0 ? '' : autres === 1 ? 'Appliquer à l’autre ' + nom : 'Appliquer aux ' + autres + ' autres ' + nom + 's';
  const model: ConsigneModel = { eclosion, postures, resume: parts.join(' '), desc: POSTURES[post].desc, autres, tous };
  if (etat !== undefined && cur !== undefined) {
    const c = cibleCreature(cur);
    // proposé si la cible est valable (ou déjà choisie) : pas devant un Serpent encore verrouillé ni une méga déjà en vie
    if (c !== null && (estCible(etat, c) || raisonRefus(etat, c) === null)) model.epargne = { cible: c, nom: CREATURES[cur].name, actif: estCible(etat, c) };
  }
  return model;
}

/** Les commandes qui copient la consigne de cet organe sur les autres du même type (ceux qui diffèrent). */
export function consignesAuxAutres(organs: Map<number, Organ>, id: number): Command[] {
  const src = organs.get(id);
  if (!src || !recoitConsigne(src.type)) return [];
  const hatch = hatchOf(src), posture = postureOf(src);
  const out: Command[] = [];
  const ids = Array.from(organs.keys()).sort((a, b) => a - b);
  for (const k of ids) {
    if (k === id) continue;
    const o = organs.get(k);
    if (!o || o.type !== src.type) continue;
    if (hatchOf(o) === hatch && postureOf(o) === posture) continue;
    out.push(commandeConsigne(k, hatch, posture));
  }
  return out;
}

/** La commande d'un bouton de consigne. */
export function commandeConsigne(id: number, hatch?: CreatureId, posture?: PostureId): Command {
  const c: { type: 'consigne'; id: number; hatch?: CreatureId; posture?: PostureId } = { type: 'consigne', id };
  if (hatch !== undefined) c.hatch = hatch;
  if (posture !== undefined) c.posture = posture;
  return c;
}
