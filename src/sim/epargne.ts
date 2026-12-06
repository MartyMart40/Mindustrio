/**
 * OBJECTIF D'ÉPARGNE : le joueur choisit une cible très chère (un organe à poser, ou une méga-bibitte à faire éclore),
 * une seule à la fois. Mécanisme : une RÉSERVE égale au prix de la cible, matière par matière. Les dépenses
 * facultatives de la colonie (nodules qui font de gros sauts (les petits passent), glandes qui transforment, pontes de méga-bibittes concurrentes,
 * gestes « Fais-le » d'usine ou de siège) considèrent cette part du stock comme indisponible.
 *
 * Restent permis : l'entretien du cerveau, les réparations (nids, ouvrières, cicatrisation), les organes de défense
 * et les pontes ordinaires des couveuses (c'est la défense de la colonie), et tout ce que le joueur commande
 * à la main (l'interface l'avertit si cela entame l'épargne). La cible elle-même puise dans sa réserve :
 * l'organe est payé à la pose, la méga-bibitte à l'éclosion (sans la réserve de ponte habituelle).
 *
 * MOBILISATION (fin de partie) : tant que l'épargne est active au stade Cortex, la colonie travaille pour la cible : mycéliums
 * plus généreux, digesteurs et glandes plus rapides, entretien réduit (jeûne), et les nodules visent au-delà de leur plafond
 * les matières que la cible attend (voir MOBILISATION dans content.ts, `mobilisee` et `besoinEpargne` ci-dessous).
 *
 * Pas d'aléa, pas de lecture de l'heure : une partie sans épargne est strictement identique à avant
 * (la réserve vaut 0 partout tant que `state.epargne` est absent).
 */
import { CREATURES, MOBILISATION, ORGANS, RECIPES } from '../content/content';
import type { OrganDef } from '../content/content';
import { defiMult } from './defi';
import { setOrders, hatchOf } from './orders';
import type { CibleEpargne, CmdResult, Cost, CreatureId, EpargneEtat, GameState, ItemId, OrganId } from './types';
import { TPS } from './types';

/** L'organe (couveuse, cocon, abysse, aérodrome) qui fait éclore cette créature, ou undefined. */
export function organeCouveur(id: CreatureId): { id: OrganId; def: OrganDef } | undefined {
  for (const k of Object.keys(ORGANS) as OrganId[]) {
    const d = ORGANS[k];
    if (d.spawns !== undefined && d.spawns.includes(id)) return { id: k, def: d };
  }
  return undefined;
}

/** Prix d'une éclosion, tel que la ponte le paie (sim-03 : Essaim et défi du jour comptent). Vide si la créature n'éclot nulle part. */
export function prixEclosion(state: GameState, id: CreatureId): { cost: Cost; mult: number } | null {
  const og = organeCouveur(id);
  if (og === undefined) return null;
  const cdef = CREATURES[id];
  const cost = id === og.def.spawn ? og.def.spawnCost : cdef.cost ?? og.def.spawnCost;
  if (cost === undefined) return null;
  return { cost, mult: Math.max(0, (state.evo.mods.hatchCost ?? 1) * defiMult(state, 'hatchCost')) };
}

/** Le prix de la cible, matière par matière (copie). Null si la cible n'existe pas. */
export function coutCible(state: GameState, kind: 'organe' | 'creature', id: string): Cost | null {
  if (kind === 'organe') {
    const d = (ORGANS as Record<string, OrganDef | undefined>)[id];
    return d === undefined ? null : { ...d.cost };
  }
  if (!(id in CREATURES)) return null;
  const p = prixEclosion(state, id as CreatureId);
  if (p === null) return null;
  const out: Cost = {};
  for (const k of Object.keys(p.cost) as ItemId[]) out[k] = (p.cost[k] as number) * p.mult;
  return out;
}

/** Nom lisible de la cible (« Serpent céleste », « Abysse »). */
export function nomCible(kind: 'organe' | 'creature', id: string): string {
  if (kind === 'organe') return (ORGANS as Record<string, OrganDef | undefined>)[id]?.name ?? id;
  return (CREATURES as Record<string, { name: string } | undefined>)[id]?.name ?? id;
}

/**
 * Part du stock de cette matière réservée à l'épargne : le prix de la cible dans cette matière (0 sans épargne).
 * Les dépenses facultatives ne touchent pas à cette part.
 */
export function reserveEpargne(state: GameState, item: ItemId): number {
  const e = state.epargne;
  if (e === undefined) return 0;
  if (e.kind === 'organe') {
    const d = (ORGANS as Record<string, OrganDef | undefined>)[e.id];
    return d === undefined ? 0 : (d.cost[item] as number | undefined) ?? 0;
  }
  const p = e.id in CREATURES ? prixEclosion(state, e.id as CreatureId) : null;
  return p === null ? 0 : ((p.cost[item] as number | undefined) ?? 0) * p.mult;
}

/** Mobilisation : une épargne est active et le cerveau est au Cortex (voir MOBILISATION). Toute la colonie travaille pour la cible. */
export function mobilisee(state: GameState): boolean {
  return state.epargne !== undefined && state.evo.stage >= MOBILISATION.stage;
}
/** Mobilisation : multiplicateur du débit des digesteurs et des glandes (1 sans épargne). */
export function mobilisationUsine(state: GameState): number {
  return mobilisee(state) ? MOBILISATION.plantRate : 1;
}
/** Mobilisation : multiplicateur du rendement des mycéliums (1 sans épargne). */
export function mobilisationMycelium(state: GameState): number {
  return mobilisee(state) ? MOBILISATION.fungus : 1;
}
/** Mobilisation : multiplicateur de l'entretien du cerveau, le jeûne (1 sans épargne). */
export function jeuneEpargne(state: GameState): number {
  return mobilisee(state) ? MOBILISATION.jeune : 1;
}

/**
 * Ce que l'épargne en cours attend encore de cette matière PREMIÈRE, glandes comprises : sa part du prix, plus ce que les glandes
 * en consommeront pour fabriquer la chitine ou le neurogel du prix qui manquent encore. 0 sans épargne. Les nodules s'en servent
 * pour continuer à viser l'or, le méthane ou le fer au-delà de leur plafond habituel : sans cela les matières rares stagnent.
 */
export function besoinEpargne(state: GameState, item: ItemId): number {
  if (state.epargne === undefined) return 0;
  let n = reserveEpargne(state, item);
  for (const r of RECIPES) {
    const q = r.in[item];
    if (q !== undefined) n += q * Math.max(0, reserveEpargne(state, r.out) - state.stock[r.out]);
  }
  return n;
}

/** Vrai si la cible de l'épargne est cette méga-bibitte (sa propre ponte puise dans la réserve). */
export function epargneVise(state: GameState, id: CreatureId): boolean {
  const e = state.epargne;
  return e !== undefined && e.kind === 'creature' && e.id === id;
}

/** Vrai si payer `cost` (multiplié par `mult`) laisse intacte la réserve d'épargne : une dépense facultative n'a le droit de passer que dans ce cas. */
export function epargneLaisse(state: GameState, cost: Cost, mult = 1): boolean {
  if (state.epargne === undefined) return true;
  for (const k of Object.keys(cost) as ItemId[]) {
    const c = ((cost[k] as number) ?? 0) * mult;
    if (c > 0 && state.stock[k] - c < reserveEpargne(state, k)) return false;
  }
  return true;
}

/**
 * Une glande peut-elle traiter une unité de cette recette sans écorner la réserve ? Elle fabrique une matière du prix de la
 * cible tant qu'il en manque : cette fabrication-là sert l'épargne, donc sa biomasse (et celle-là seule) peut venir de la réserve.
 * Les autres ingrédients, et toute recette dont le produit n'est pas (ou plus) attendu, laissent la réserve intacte.
 */
export function glandeLaisse(state: GameState, r: { in: Cost; out: ItemId }): boolean {
  const attendue = state.stock[r.out] < reserveEpargne(state, r.out);
  for (const k of Object.keys(r.in) as ItemId[]) {
    if (k === 'biomasse' && attendue) continue;
    if (state.stock[k] - ((r.in[k] as number) ?? 0) < reserveEpargne(state, k)) return false;
  }
  return true;
}

/** Raison pour laquelle cette cible ne peut pas être épargnée maintenant, ou null. */
export function raisonRefus(state: GameState, c: CibleEpargne): string | null {
  if (state.gameOver) return 'La partie est terminée.';
  if (c.kind === 'organe') {
    const d = (ORGANS as Record<string, OrganDef | undefined>)[c.id];
    if (d === undefined) return 'Cette cible n’existe pas.';
    if (state.evo.stage < d.stage) return 'Stade ' + d.stage + ' requis pour ' + d.name + '.';
    if (c.id === 'arbremonde' && state.arbre !== undefined && state.arbre.id !== 0) return 'Il y a déjà un Arbre-monde sur cette planète.';
    if (d.arche === true) {
      if (state.arche !== undefined) return 'Il y a déjà une ' + d.name + ' sur cette planète.';
      for (const o of state.organs.values()) if (o.type === c.id) return 'Il y a déjà une ' + d.name + ' sur cette planète.';
    }
    if (d.abysse === true) for (const o of state.organs.values()) if (o.type === c.id) return 'Il y a déjà un ' + d.name + ' sur cette planète.';
    return null;
  }
  const cd = (CREATURES as Record<string, { name: string; mega?: boolean; cap?: number } | undefined>)[c.id];
  if (cd === undefined || cd.mega !== true) return 'Seules les méga-bibittes s’épargnent.';
  if (prixEclosion(state, c.id) === null) return 'Cette créature n’éclot nulle part.';
  if (cd.cap !== undefined) {
    let n = 0;
    for (const k of state.creatures.values()) if (k.type === c.id) n++;
    if (n >= cd.cap) return 'Il y a déjà ' + (cd.cap === 1 ? 'un ' : '') + cd.name + ' en vie.';
  }
  return null;
}

/** Vrai si tout est réuni pour la cible : chaque matière du prix est au stock. */
export function toutReuni(state: GameState, e: EpargneEtat): boolean {
  const c = coutCible(state, e.kind, e.id);
  if (c === null) return false;
  for (const k of Object.keys(c) as ItemId[]) if (state.stock[k] < ((c[k] as number) ?? 0)) return false;
  return true;
}

export interface LigneEpargne { item: ItemId; have: number; need: number; part: number }
export interface VueEpargne {
  kind: 'organe' | 'creature';
  id: string;
  nom: string;
  /** une ligne par matière du prix, dans l'ordre du prix */
  lignes: LigneEpargne[];
  /** avancement global, entre 0 et 1 : la matière la plus en retard (c'est elle qui décide de la date) */
  part: number;
  reunie: boolean;
  lance: boolean;
}

/** Ce que l'interface, le bot et les tests lisent : l'avancement de l'épargne en cours, ou null. Lecture seule. */
export function vueEpargne(state: GameState): VueEpargne | null {
  const e = state.epargne;
  if (e === undefined) return null;
  const c = coutCible(state, e.kind, e.id);
  if (c === null) return null;
  const lignes: LigneEpargne[] = [];
  let part = 1;
  for (const k of Object.keys(c) as ItemId[]) {
    const need = (c[k] as number) ?? 0;
    if (need <= 0) continue;
    const have = Math.max(0, state.stock[k]);
    const p = Math.min(1, have / need);
    lignes.push({ item: k, have, need, part: p });
    if (p < part) part = p;
  }
  return { kind: e.kind, id: e.id, nom: nomCible(e.kind, e.id), lignes, part, reunie: lignes.every((l) => l.have >= l.need), lance: e.lance === true };
}

/** Commande 'epargne' : choisit la cible (remplace la précédente) ou l'annule (`cible` nul). */
export function epargner(state: GameState, cible: CibleEpargne | null): CmdResult {
  if (cible === null) {
    const e = state.epargne;
    if (e === undefined) return { ok: false, reason: 'Aucune épargne en cours.' };
    delete state.epargne;
    state.events.push({ type: 'epargneFinie', kind: e.kind, id: e.id, atteinte: false });
    return { ok: true };
  }
  const refus = raisonRefus(state, cible);
  if (refus !== null) return { ok: false, reason: refus };
  const avant = state.epargne;
  if (avant !== undefined && avant.kind === cible.kind && avant.id === cible.id) return { ok: true };
  state.epargne = { kind: cible.kind, id: cible.id, depuis: state.tick, reunie: false };
  state.epargne.reunie = toutReuni(state, state.epargne);
  return { ok: true };
}

/**
 * Commande 'epargneLancer'. Méga-bibitte : règle la consigne d'une couveuse capable (reliée, achevée) sur la cible ; l'épargne
 * reste active jusqu'à la naissance (la couvaison précède le paiement). Organe : rien à lancer d'ici, c'est au joueur de le poser.
 */
export function lancerEpargne(state: GameState): CmdResult {
  const e = state.epargne;
  if (e === undefined) return { ok: false, reason: 'Aucune épargne en cours.' };
  if (e.kind === 'organe') return { ok: false, reason: 'Pose ' + nomCible(e.kind, e.id).toLowerCase() + ' toi-même : choisis-le dans le tiroir d’organes.' };
  const t = e.id as CreatureId;
  const og = organeCouveur(t);
  let pick: number | undefined;
  for (const o of state.organs.values()) {
    if (!o.connected || o.building > 0 || og === undefined || o.type !== og.id) continue;
    if (hatchOf(o) === t) { pick = pick === undefined || o.id < pick ? o.id : pick; }
  }
  if (pick === undefined) {
    for (const o of state.organs.values()) {
      if (!o.connected || o.building > 0 || og === undefined || o.type !== og.id) continue;
      if (pick === undefined || o.id < pick) pick = o.id;
    }
  }
  if (pick === undefined) return { ok: false, reason: 'Il te faut d’abord un ' + (og?.def.name ?? 'couveur') + ' relié et achevé.' };
  const r = setOrders(state, pick, t);
  if (!r.ok) return r;
  e.lance = true;
  return { ok: true };
}

function finir(state: GameState, atteinte: boolean): void {
  const e = state.epargne;
  if (e === undefined) return;
  delete state.epargne;
  state.events.push({ type: 'epargneFinie', kind: e.kind, id: e.id, atteinte });
}

/** Un organe vient d'être posé (placeOrgan) : si c'est la cible, l'épargne est accomplie. */
export function epargneOrganePose(state: GameState, organ: OrganId): void {
  const e = state.epargne;
  if (e !== undefined && e.kind === 'organe' && e.id === organ) finir(state, true);
}

/** Une méga-bibitte vient d'éclore : si c'est la cible, l'épargne est accomplie. */
export function epargneNee(state: GameState, creature: CreatureId): void {
  const e = state.epargne;
  if (e !== undefined && e.kind === 'creature' && e.id === creature) finir(state, true);
}

/** Une fois par seconde de jeu : la cible reste-t-elle valable, tout est-il réuni (annonce une seule fois) ? */
export function tickEpargne(state: GameState): void {
  const e = state.epargne;
  if (e === undefined || state.tick % TPS !== 0) return;
  const refus = raisonRefus(state, { kind: e.kind, id: e.id } as CibleEpargne);
  // la cible est devenue impossible (déjà posée, déjà en vie) : l'épargne s'arrête
  if (refus !== null) { finir(state, false); return; }
  const r = toutReuni(state, e);
  if (r && !e.reunie) state.events.push({ type: 'epargneReunie', kind: e.kind, id: e.id });
  e.reunie = r;
}

/** Sauvegarde : un état abîmé est oublié. */
export function epargneSaine(e: unknown): e is EpargneEtat {
  if (typeof e !== 'object' || e === null) return false;
  const v = e as Record<string, unknown>;
  if (v.kind !== 'organe' && v.kind !== 'creature') return false;
  if (typeof v.id !== 'string') return false;
  if (v.kind === 'organe' ? !(v.id in ORGANS) : !(v.id in CREATURES)) return false;
  return Number.isFinite(v.depuis) && typeof v.reunie === 'boolean';
}
