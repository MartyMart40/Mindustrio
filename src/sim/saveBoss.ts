import { BOSS, HUMANS } from '../content/content';
import { gyroLigne } from './combat';
import { TPS } from './types';
import type { GameState, Human, HumanId } from './types';

/**
 * Assainissement des boss en vie d'une sauvegarde lue (Rouleau, Gyrodyne, Moissonneuse, Phare, Pompe, Régie, Portique, Zeppelin, Excavatrice) : un champ propre au boss
 * absent, non fini (NaN devenu null), d'un autre type ou hors bornes reprend la valeur qu'il a à l'arrivée du boss ; une phase inconnue redevient la phase 0.
 * Une valeur saine n'est jamais touchée : une sauvegarde intacte se recharge à l'identique. Aucun tirage au sort.
 */

type Cles = 'cd2' | 'cd3' | 'cdp' | 'cdn' | 'al' | 'st' | 'goal' | 'drops' | 'bombs' | 'stuck' | 'sx' | 'sy' | 'bx' | 'by' | 'ba' | 'hp0' | 'bq';

const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const BOSS_IDS: readonly HumanId[] = ['rouleau', 'gyrodyne', 'moissonneuse', 'phare', 'pompe', 'regie', 'portique', 'zeppelin', 'excavatrice'];
const BORNE = 1e9; // un minuteur de 1e9 tics est celui d'une lanterne ou d'une antenne brisée (voir combat.ts)

/** Phases permises de cd3 par boss (le Zeppelin n'a pas de phase : son cd3 est un compte à rebours). */
const PHASES: Partial<Record<HumanId, readonly number[]>> = {
  rouleau: [0, 1], gyrodyne: [0, 1, 2, 3, 4, 5], moissonneuse: [0, 2, 3], phare: [0, 1, 3], pompe: [0, 1, 2, 3], regie: [0, 1, 3], portique: [0, 1, 3], excavatrice: [0, 1, 2, 3],
};

/** Plus longue durée de phase (cd2) de chaque boss, doublée : au-delà, la valeur est ramenée à cette borne. */
function borneCd2(h: Human): number {
  const T = h.type;
  const lanterneBrisee = (T === 'phare' || T === 'regie') && h.cd3 === 1 && Array.isArray(h.nac) && h.nac.length === 1 && h.nac[0] <= 0;
  if (lanterneBrisee) return BORNE;
  switch (T) {
    case 'rouleau': return 2 * Math.max(BOSS.rouleau.chauffe, BOSS.rouleau.soupape);
    case 'gyrodyne': return 2 * Math.max(BOSS.gyrodyne.alerte, BOSS.gyrodyne.stationne, BOSS.gyrodyne.retrait);
    case 'moissonneuse': return 2 * BOSS.moissonneuse.surchauffe;
    case 'phare': return 2 * Math.max(BOSS.phare.balayage, BOSS.phare.extinction);
    case 'pompe': return 2 * Math.max(BOSS.pompe.aspire, BOSS.pompe.fermeture);
    case 'regie': return 2 * Math.max(BOSS.regie.deploie, BOSS.regie.recharge);
    case 'portique': return 2 * Math.max(BOSS.portique.charge, BOSS.portique.decharge);
    case 'excavatrice': return 2 * Math.max(BOSS.excavatrice.creuse, BOSS.excavatrice.bourrage);
    default: return BORNE; // Zeppelin : cd2 est le compte à rebours des parachutistes, que le jeu peut repousser très loin (plus de largage)
  }
}

/** Valeur d'arrivée de chaque champ obligatoire, par boss ; `undefined` : le champ n'existe pas pour ce boss. */
function arrivee(state: GameState, h: Human): Partial<Record<Cles, number>> {
  const hp = h.maxHp;
  switch (h.type) {
    case 'rouleau': return { cd2: BOSS.rouleau.chauffe, cd3: 0, cdp: BOSS.rouleau.ecrase, hp0: h.hp };
    case 'gyrodyne': return { cd2: 0, cd3: 0, cdp: 0, cdn: BOSS.gyrodyne.tenue, drops: 0, hp0: h.hp, sx: hp * BOSS.gyrodyne.plafond * BOSS.gyrodyne.banque };
    case 'moissonneuse': return {
      cd2: 0, cd3: 0, cdp: BOSS.moissonneuse.scie, cdn: BOSS.moissonneuse.tenue, drops: 0, bombs: 0, sx: state.tick, goal: -1, stuck: 0, hp0: h.hp,
      bq: hp * BOSS.moissonneuse.plafond * BOSS.moissonneuse.banque, bx: h.x, by: h.y,
    };
    case 'phare': return { cd2: BOSS.phare.balayage, cd3: 0, cdp: BOSS.phare.cadence, cdn: BOSS.phare.tenue, al: 0, st: 0, goal: 0, hp0: h.hp, bq: hp * BOSS.phare.plafond * BOSS.phare.banque, sx: h.x, sy: h.y };
    case 'regie': return { cd2: BOSS.regie.deploie, cd3: 0, cdn: BOSS.regie.tenue, hp0: h.hp, bq: hp * BOSS.regie.plafond * BOSS.regie.banque };
    case 'portique': return { cd2: BOSS.portique.charge, cd3: 0, cdn: BOSS.portique.tenue, drops: 0, hp0: h.hp, bq: hp * BOSS.portique.plafond * BOSS.portique.banque, sx: h.x, sy: h.y };
    case 'pompe': return { cd2: 0, cd3: 0, cdp: TPS, cdn: BOSS.pompe.tenue, hp0: h.hp, bq: hp * BOSS.pompe.blindage * BOSS.pompe.banque, sx: h.x, sy: h.y };
    case 'excavatrice': return {
      cd2: 0, cd3: 0, cdp: BOSS.excavatrice.godet, cdn: BOSS.excavatrice.tenue, drops: 0, bombs: 0, goal: 0, ba: BOSS.excavatrice.portee, st: 0, sy: 1e9, stuck: 0,
      hp0: h.hp, bq: hp * BOSS.excavatrice.plafond * BOSS.excavatrice.banque,
    };
    case 'zeppelin': return { cd2: BOSS.zeppelin.dropFirst, cd3: BOSS.zeppelin.bombFirst, cdp: 0, cdn: BOSS.zeppelin.gunEvery, hp0: h.hp, sx: h.x, sy: h.y };
    default: return {};
  }
}

/** Champs facultatifs (présents seulement dans certaines phases) : un champ abîmé est simplement retiré. */
const FACULTATIFS: Cles[] = ['al', 'st', 'goal', 'drops', 'bombs', 'stuck', 'sx', 'sy', 'bx', 'by', 'ba', 'bq', 'hp0'];

/** Assainit les boss vivants (et les champs communs de tous les humains : tout humain doit avoir des minuteries finies). */
export function assainirBosses(state: GameState): void {
  for (const h of state.humans.values()) {
    const o = h as unknown as Record<string, unknown>;
    if (h.maxHp <= 0) { h.maxHp = HUMANS[h.type].hp; h.hp = Math.min(h.hp, h.maxHp); } // vie maximale abîmée : celle du type (la vie courante la suit)
    if (!fini(h.cooldown)) h.cooldown = 0;
    if (!fini(h.retarget)) h.retarget = 1;
    if (h.target !== null && (typeof h.target !== 'object' || h.target === undefined || typeof (h.target as { kind?: unknown }).kind !== 'string')) h.target = null;
    if (h.ttl !== undefined && !fini(h.ttl)) delete h.ttl;
    if (!BOSS_IDS.includes(h.type)) continue;

    h.hp = Math.max(0, Math.min(h.hp, h.maxHp));
    const dep = arrivee(state, h);
    const phases = PHASES[h.type];
    // phase : une valeur inconnue redevient la phase d'arrivée (le Zeppelin : un compte à rebours fini)
    if (phases !== undefined && !(typeof h.cd3 === 'number' && phases.includes(h.cd3))) h.cd3 = 0;
    // minuteurs et compteurs : un champ absent ou non fini reprend sa valeur d'arrivée ; trop grand, il est ramené à sa borne
    for (const k of Object.keys(dep) as Cles[]) {
      const v = o[k];
      const d = dep[k] as number;
      if (!fini(v)) o[k] = d;
      else if (k === 'cd2') { if (v > borneCd2(h)) o[k] = borneCd2(h); }
      else if (k === 'cdn') { if (v > (h.type === 'zeppelin' ? BORNE : d)) o[k] = h.type === 'zeppelin' ? BORNE : d; }
      else if (k === 'drops' || k === 'bombs' || k === 'stuck') { if (v < 0) o[k] = 0; }
      else if (k === 'ba' && h.type === 'excavatrice') { if (v < 0) o[k] = 0; else if (v > (d as number)) o[k] = d; }
      else if (k === 'bq') { if (v < 0) o[k] = 0; else if (v > (d as number)) o[k] = d; }
      else if (k === 'sx' && h.type === 'gyrodyne') { if (v < 0) o[k] = 0; else if (v > (d as number)) o[k] = d; }
      else if (k === 'cdp') { if (v > BORNE) o[k] = BORNE; }
      else if (k === 'cd3' && h.type === 'zeppelin') { if (v > BORNE) o[k] = BORNE; }
    }
    if (h.hp0 !== undefined && h.hp0 > h.maxHp) h.hp0 = h.maxHp; // la vie du tic précédent ne dépasse jamais la vie maximale (sinon le blindage la ferait remonter)
    for (const k of FACULTATIFS) if (!(k in dep) && o[k] !== undefined && !fini(o[k])) delete o[k];
    // Gyrodyne : la ligne de la passe prévue (départ et cap) se recalcule si elle est abîmée
    if (h.type === 'gyrodyne' && !(fini(h.bx) && fini(h.by) && fini(h.ba))) gyroLigne(state, h);
    // Excavatrice : l'état de la cible est 0 (à choisir), 1 (racine visée) ou 2 (rien à prendre) ; sans racine lisible, elle en choisira une autre ; la benne est finie et bornée
    if (h.type === 'excavatrice') {
      if (h.goal !== 0 && h.goal !== 1 && h.goal !== 2) h.goal = 0;
      if (h.goal === 1 && !(fini(h.bx) && fini(h.by))) h.goal = 0;
      if (Array.isArray(h.cuve)) h.cuve = h.cuve.map((v) => (fini(v) ? Math.max(0, Math.min(BOSS.excavatrice.benneMax, v)) : 0));
    }
    // Moissonneuse : la clé du segment visé est entière (-1 : aucun)
    if (h.type === 'moissonneuse' && !Number.isInteger(h.goal)) h.goal = -1;
    // Zeppelin : les canons des nacelles sont des minuteries finies ; hors du cas ci-dessus, `al` (tics d'alerte) est facultatif
  }
}
