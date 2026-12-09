/**
 * Conseil de neurogel au stade 3 : quand le neurogel est le facteur limitant du stade 4 (Cortex), dire en combien
 * de temps il arrivera au rythme actuel, si le boss annoncé arrive avant, et quoi faire (passer d'autres glandes
 * sur le neurogel, avec un lien vers la fiche d'une glande). Logique pure, sans DOM : le HUD l'affiche dans la
 * pastille Objectifs, dans la famille « eco- » (un conseil tenu au moins 30 s), avant le conseil d'économie.
 * Il se tait quand le verdict de Production parle déjà du neurogel (matière qui baisse) et laisse au préavis du
 * boss son annonce : ici on ne compare que les durées.
 */
import { DIFFICULTIES, EVOLUTIONS, HUMANS, ORGANS, WAVES } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState, ItemId, OrganId } from '../sim/types';
import type { DefenseAdvice } from './defense';
import { fmt } from './dom';
import { bossProchain } from './boss';
import { MECHA_STADE } from '../sim/waves';
import { tutorialActive } from './objectives';

export const NEUROGEL = {
  /** en dessous de cette attente (minutes), le neurogel ne gêne pas : pas de conseil */
  attenteMin: 3,
  /** durée (minutes) qu'on vise pour réunir le neurogel : donne le nombre de glandes conseillé */
  viseeMin: 8,
  /** nombre de glandes de neurogel au-delà duquel on ne conseille plus d'en ajouter */
  glandesMax: 6,
  /** durée estimée (secondes) d'un assaut, pour dater l'arrivée d'un boss plus loin que le prochain assaut */
  dureeAssaut: 90,
  /** stock d'or et de méthane sous lesquels de nouvelles glandes tourneraient à vide : le conseil se tait */
  orMin: 10,
  methaneMin: 20,
};

export interface NeurogelCtx {
  /** revenu récent de neurogel par seconde (mesuré par l'interface) */
  revenu?: number;
  /** vrai si le verdict de Production parle déjà du neurogel : le conseil se tait */
  verdictNeurogel?: boolean;
  /** revenu récent par seconde des autres matières du stade, pour ne pas accuser le neurogel à tort */
  autres?: Partial<Record<ItemId, number>>;
}

/** « 22 min », « plus d’une heure ». */
export function dureeMin(sec: number): string {
  const min = Math.max(1, Math.round(sec / 60));
  return min >= 60 ? 'plus d’une heure' : min + ' min';
}

/** Secondes avant le début de l'assaut `n` (estimation : répit courant, puis répit et assaut moyens). */
export function secondesAvantAssaut(state: GameState, n: number): number {
  const w = state.waves;
  const diff = (DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.normal).calm;
  const repit = (WAVES.calm / TPS) * diff * (state.evo.mods.calm ?? 1) * (state.calmBonus ?? 1);
  const courant = w.phase === 'assaut' ? 0 : w.timer / TPS;
  // planète 1 : le répit qui suit l'assaut `depuis` (et les suivants) est raccourci (WAVES.foule.fin1.calm), comme dans la sim
  const F = WAVES.foule.fin1, p1 = (state.planet ?? 1) === 1;
  let total = courant;
  for (let j = w.number; j < n; j++) total += repit * (p1 && j >= F.depuis ? F.calm : 1) + NEUROGEL.dureeAssaut;
  return total;
}

/** Glandes reliées : débit réel de celles réglées sur le neurogel, et les autres (candidates au changement de recette). */
function glandes(state: GameState): { prod: number; surNeurogel: number; ailleurs: number[]; arret: boolean } {
  let prod = 0, surNeurogel = 0, arret = false;
  const ailleurs: number[] = [];
  for (const o of state.organs.values()) {
    if (o.type !== 'glande' || !o.connected || o.building > 0) continue;
    if (o.recipe === 1) {
      surNeurogel++;
      prod += o.actual || 0;
      if (o.idle === 'stock') arret = true;
    } else ailleurs.push(o.id);
  }
  return { prod, surNeurogel, ailleurs, arret };
}

/** Le conseil de neurogel du stade 3, ou null. Hors assaut, après le tutoriel, quand le neurogel retarde le stade suivant. */
export function conseilNeurogel(state: GameState, ctx: NeurogelCtx = {}): DefenseAdvice | null {
  if (state.gameOver || state.waves.phase === 'assaut' || tutorialActive(state) || ctx.verdictNeurogel === true) return null;
  const stage = state.evo.stage;
  const def = EVOLUTIONS.find((e) => e.stage === stage && e.toStage === stage + 1);
  if (stage !== 3 || !def) return null;
  const manque = Math.ceil((def.cost.neurogel || 0) - (state.stock.neurogel || 0));
  if (manque <= 0) return null;

  const g = glandes(state);
  const rate = Math.max(g.prod, ctx.revenu || 0);
  const eta = rate > 0.01 ? manque / rate : Infinity;
  // le neurogel doit être le plus long à réunir : une autre matière en retard, à un rythme connu, passe avant
  for (const id of Object.keys(def.cost) as ItemId[]) {
    if (id === 'neurogel') continue;
    const m = (def.cost[id] || 0) - (state.stock[id] || 0);
    const r = ctx.autres?.[id] ?? 0;
    if (m > 0 && r > 0 && m / r > eta) return null;
  }
  // jamais de neurogel fabriqué : l'objectif « Produis du neurogel » le demande déjà, le conseil n'en rajoute pas
  if (eta === Infinity && !((state.stats.produced.neurogel || 0) > 0)) return null;
  const boss = bossProchain(state, state.evo.stage < MECHA_STADE, true); // le Mécha-goliath ne vient qu'une fois le stade 4 atteint : il ne devance jamais ce stade ; le Rouleau-forge est une épreuve douce, sans rapport avec le neurogel
  const avantBoss = boss === null ? Infinity : secondesAvantAssaut(state, boss.assaut);
  const bossAvant = boss !== null && eta > avantBoss;
  if (eta < NEUROGEL.attenteMin * 60 && !bossAvant) return null;
  // de nouvelles glandes ne servent à rien si l'or ou le méthane manque
  if (g.arret || (state.stock.or || 0) < NEUROGEL.orMin || (state.stock.methane || 0) < NEUROGEL.methaneMin) return null;

  const cap = (ORGANS.glande.maxRate || 1) * (state.evo.mods.plantRate || 1);
  const voulu = Math.min(NEUROGEL.glandesMax, Math.max(1, Math.ceil(manque / (NEUROGEL.viseeMin * 60) / cap)));
  if (voulu <= g.surNeurogel && eta !== Infinity) return null;

  const temps = eta === Infinity
    ? 'aucune glande n’en fabrique, le stade ' + def.toStage + ' attend ' + fmt(manque)
    : 'au rythme actuel, le stade ' + def.toStage + ' dans ' + dureeMin(eta);
  const bossPlus = bossAvant && boss !== null
    ? (eta === Infinity ? ', et le ' : ', mais le ') + HUMANS[boss.boss].name + ' arrive ' + (eta === Infinity ? '' : 'avant, ') + 'à l’assaut ' + boss.assaut + ' (dans ' + dureeMin(avantBoss) + ')'
    : '';
  const action = g.ailleurs.length === 0 && g.surNeurogel === 0
    ? 'Pose des glandes réglées sur le neurogel'
    : eta === Infinity ? 'Règle une glande sur le neurogel' : 'Passe d’autres glandes sur le neurogel';
  const cible = g.ailleurs.length > 0 ? g.ailleurs[0] : undefined;
  return {
    id: 'eco-neurogel', test: () => false,
    text: 'Neurogel : ' + temps + bossPlus + '. ' + action,
    step: () => (cible !== undefined
      ? 'Bouton Voir : la fiche d’une glande. Choisis la recette neurogel (or et méthane) : il en faudrait ' + voulu + ' en tout pour viser le stade ' + def.toStage + ' en ' + NEUROGEL.viseeMin + ' min.'
      : 'Pose une glande près du cerveau, puis règle sa recette sur le neurogel (or et méthane) : il en faudrait ' + voulu + ' en tout.'),
    ...(cible !== undefined ? { voir: { type: 'glande' as OrganId, id: cible } } : {}),
  };
}
