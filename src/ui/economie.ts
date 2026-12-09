/**
 * Conseil d'économie : quand la biomasse dort au stock et que le stade suivant attend une autre matière,
 * dire quoi faire de cette biomasse (glandes, digesteurs, pousser vers un gisement). Logique pure, sans DOM :
 * le HUD l'affiche dans la pastille Objectifs quand le guide de défense n'a rien de plus pressant.
 */
import { gesteVerbe } from './geste';
import { EVOLUTIONS, ORGANS } from '../content/content';
import { canEvolve, canOverdrive, evolutionCost } from '../sim/evolution';
import { OVERDRIVE } from '../content/content';
import { nodeAt } from '../sim/world';
import { NodeKind, TPS } from '../sim/types';
import type { GameState, ItemId } from '../sim/types';
import type { DefenseAdvice } from './defense';
import { tutorialActive } from './objectives';
import { texteCibles } from './marques';

export const ECO = {
  /** biomasse au stock à partir de laquelle on la dit « dormante » */
  dormante: 500,
  /** horizon (secondes) : assez de glandes pour combler la chitine manquante en ce temps */
  horizon: 150,
  /** minerai brut en attente au stock qui appelle un digesteur de plus, par digesteur déjà posé */
  mineraiParDigesteur: 150,
  /** organes proposés au plus par conseil */
  maxPoses: 3,
  /** biomasse au stock à partir de laquelle elle « déborde » : l'Offrande au cerveau-mère est proposée */
  deborde: 2500,
  /** biomasse au stock à partir de laquelle le surrégime est proposé quand l'or ou le fer traîne */
  surregime: 1500,
  /** minutes d'attente au rythme actuel au-delà desquelles l'or ou le fer arrive « au compte-gouttes » */
  attenteMax: 6,
  /** tuiles de gisement d'or ou de fer absorbées sous lesquelles on conseille d'en relier un autre */
  tuilesMin: 6,
};

const pl = (n: number, one: string, many: string): string => n + ' ' + (n > 1 ? many : one);

/** Ce qui manque au prochain stade, matière par matière (vide si aucun stade à venir). */
export function manqueStade(state: GameState): { nom: string; manque: Partial<Record<ItemId, number>> } | null {
  const stage = state.evo.stage;
  const def = EVOLUTIONS.find((e) => e.toStage === stage + 1 && e.stage === stage);
  if (!def) return null;
  const manque: Partial<Record<ItemId, number>> = {};
  for (const id of Object.keys(def.cost) as ItemId[]) {
    const m = Math.ceil((def.cost[id] || 0) - (state.stock[id] || 0));
    if (m > 0) manque[id] = m;
  }
  return { nom: def.name, manque };
}

/** Nombre de tuiles de gisement absorbées par un tentacule relié, par genre. */
function tuilesVives(state: GameState): { fer: number; or: number } {
  let fer = 0, or = 0;
  for (const g of state.segments.values()) {
    if (!g.rooted || !g.connected) continue;
    let k: NodeKind = NodeKind.Aucun;
    try { k = nodeAt(state, g.x, g.y)?.kind ?? NodeKind.Aucun; } catch { k = NodeKind.Aucun; }
    if (k === NodeKind.GisementFer) fer++;
    else if (k === NodeKind.GisementOr) or++;
  }
  return { fer, or };
}

/** Nombre de glandes de chitine et de digesteurs (reliés ou en construction). */
function usines(state: GameState): { glandes: number; digesteurs: number } {
  let glandes = 0, digesteurs = 0;
  for (const o of state.organs.values()) {
    if (!o.connected) continue;
    if (o.type === 'glande' && (o.recipe ?? 0) === 0) glandes++;
    else if (o.type === 'digesteur') digesteurs++;
  }
  return { glandes, digesteurs };
}

/**
 * Le conseil d'économie, ou null. Seulement hors assaut, après le tutoriel, et quand la biomasse dort.
 * Ordre : digérer le minerai qui attend, synthétiser la chitine qui manque, relier l'or ou le fer qui manque.
 */
export interface EcoCtx {
  /** rythme d'arrivée récent par minute (mesuré par l'interface), pour juger qu'une matière arrive trop lentement */
  parMin?: Partial<Record<ItemId, number>>;
}

export function economieAdvice(state: GameState, ctx: EcoCtx = {}): DefenseAdvice | null {
  if (state.gameOver || state.waves.phase === 'assaut' || tutorialActive(state)) return null;
  if ((state.stock.biomasse || 0) < ECO.dormante) return null;
  const st = manqueStade(state);
  if (!st) return null;
  const m = st.manque;
  const never = (): boolean => false;
  const tap = (touch: boolean): string => (touch ? 'Touche' : 'Clique');
  const holds = (tool: { kind: string; organ?: string }, organ: string): boolean => tool.kind === 'organe' && tool.organ === organ;
  const u = usines(state);
  const stage = state.evo.stage;

  // 1. du minerai brut attend au stock alors que le stade manque de fer ou d'or : des digesteurs
  const brut = (m.fer ? state.stock.minerai_fer || 0 : 0) + (m.or ? state.stock.minerai_or || 0 : 0);
  if (stage >= (ORGANS.digesteur.stage || 1) && brut >= ECO.mineraiParDigesteur * (u.digesteurs + 1)) {
    const n = Math.max(1, Math.min(ECO.maxPoses, Math.floor(brut / ECO.mineraiParDigesteur) - u.digesteurs));
    return {
      id: 'eco-digesteur', outil: 'digesteur', cible: 'usine', test: never, poses: n,
      text: Math.floor(brut) + ' de minerai attend au stock : ' + pl(n, 'digesteur de plus', 'digesteurs de plus') + ' pour le stade ' + st.nom.replace(/^Stade /, ''),
      step: (tool, touch) => (holds(tool, 'digesteur')
        ? texteCibles(state, 'digesteur', touch) + ', puis Poser. Ou bouton Fais-le.'
        : 'Bouton Fais-le : ' + pl(n, 'digesteur', 'digesteurs') + ' près du cerveau. Ou ouvre Digestion.'),
    };
  }
  // 2. la chitine manque et les glandes n'y suffiront pas avant longtemps : des glandes, qui brûlent la biomasse dormante
  if (m.chitine && stage >= (ORGANS.glande.stage || 1) && (state.stock.fer || 0) >= 20) {
    const voulu = Math.ceil(m.chitine / (ECO.horizon * (ORGANS.glande.maxRate || 1)));
    if (voulu > u.glandes) {
      const n = Math.min(ECO.maxPoses, voulu - u.glandes);
      return {
        id: 'eco-glande', outil: 'glande', cible: 'usine', test: never, poses: n,
        text: 'Biomasse qui dort (' + Math.floor(state.stock.biomasse / 100) * 100 + ') : ' + pl(n, 'glande de plus', 'glandes de plus') + ' pour les ' + m.chitine + ' de chitine du stade ' + st.nom.replace(/^Stade /, ''),
        step: (tool, touch) => (holds(tool, 'glande')
          ? texteCibles(state, 'glande', touch) + ', puis Poser. Ou bouton Fais-le.'
          : 'Bouton Fais-le : ' + pl(n, 'glande', 'glandes') + ' près du cerveau. Chacune change 2 de biomasse et 1 de fer en chitine.'),
      };
    }
  }
  // 3. l'or ou le fer manque et peu de gisements sont reliés : pousser vers un autre gisement
  const vifs = tuilesVives(state);
  const goutte = (id: 'or' | 'fer'): number => { const r = ctx.parMin?.[id] ?? 0; return r > 0 && (m[id] || 0) / r > ECO.attenteMax ? r : 0; };
  const genre: 'or' | 'fer' | null = m.or && (vifs.or < ECO.tuilesMin * 2 || goutte('or')) ? 'or' : m.fer && (vifs.fer < ECO.tuilesMin || goutte('fer')) ? 'fer' : null;
  if (genre) {
    const aucun = vifs[genre] === 0;
    const r = goutte(genre);
    if (r && !aucun) {
      return {
        id: 'eco-' + genre, cible: genre, outil: 'tentacule', test: never,
        text: (genre === 'or' ? 'L’or' : 'Le fer') + ' arrive au compte-gouttes (' + Math.round(r) + ' par minute) : relie un autre gisement ' + (genre === 'or' ? 'd’or' : 'de fer'),
        step: (tool, touch) => (tool.kind === 'tentacule'
          ? 'Bouton Gisement : il trouve le gisement. Puis Pousser.'
          : 'Outil Tentacule, puis bouton Gisement : il choisit ' + (genre === 'or' ? 'l’or' : 'le fer') + ' le plus proche. Ta biomasse paie la pousse.'),
      };
    }
    return {
      id: 'eco-' + genre, cible: genre, outil: 'tentacule', test: never,
      text: 'Le stade ' + st.nom.replace(/^Stade /, '') + ' attend ' + m[genre] + ' ' + (genre === 'or' ? 'd’or' : 'de fer') + ' : ' + (aucun ? 'relie un gisement' : 'relie un deuxième gisement') + (genre === 'or' ? ' d’or' : ' de fer'),
      step: (tool, touch) => (tool.kind === 'tentacule'
        ? 'Bouton Gisement : il trouve le gisement. Puis Pousser.'
        : 'Outil Tentacule, puis bouton Gisement : il choisit ' + (genre === 'or' ? 'l’or' : 'le fer') + ' le plus proche. Ta biomasse paie la pousse.'),
    };
  }
  // 4. l'or ou le fer arrive déjà, mais trop lentement : le surrégime l'accélère en brûlant la biomasse qui dort
  let surregime = false;
  try { surregime = canOverdrive(state).ok; } catch { surregime = false; }
  const lent: 'or' | 'fer' | null = m.or && vifs.or > 0 ? 'or' : m.fer && vifs.fer > 0 ? 'fer' : null;
  const gardeStade = EVOLUTIONS.find((e) => e.toStage === stage + 1 && e.stage === stage)?.cost.biomasse || 0;
  if (lent && surregime && state.stock.biomasse >= Math.max(ECO.surregime, gardeStade + OVERDRIVE.cost)) {
    return {
      id: 'eco-surregime', test: never,
      text: 'Le stade ' + st.nom.replace(/^Stade /, '') + ' attend ' + m[lent] + ' ' + (lent === 'or' ? 'd’or' : 'de fer') + ' : lance le Surrégime',
      step: (_tool, touch) => gesteVerbe(true, touch) + ' le bouton Surrégime : absorption plus rapide de moitié pendant ' + Math.round(OVERDRIVE.ticks / TPS) + ' s, pour ' + OVERDRIVE.cost + ' de biomasse.',
    };
  }
  // 5. la biomasse déborde et rien d'autre ne la réclame : l'offrande au cerveau-mère, en gardant de quoi passer le stade
  const garde = (EVOLUTIONS.find((e) => e.toStage === stage + 1 && e.stage === stage)?.cost.biomasse || 0);
  let offrande = false;
  try { offrande = canEvolve(state, 'm_offrande').ok && (state.stock.biomasse - (evolutionCost(state, 'm_offrande').biomasse || 0)) >= Math.max(garde, ECO.deborde - 1000); } catch { offrande = false; }
  // une matière du stade jamais trouvée (méthane, ichor...) : la liste d'objectifs montre où chercher, elle passe d'abord
  const jamais = (['fer', 'or', 'methane', 'ichor'] as ItemId[]).some((id) => m[id] !== undefined && !(state.stats.absorbed[id] > 0) && !((state.stock[id] || 0) > 0));
  if (state.stock.biomasse >= ECO.deborde && offrande && !jamais) {
    const niveau = (state.evo.levels.m_offrande || 0) + 1;
    const prix = evolutionCost(state, 'm_offrande').biomasse || 0;
    return {
      id: 'eco-offrande', outil: 'evolution', test: never,
      text: 'Ta biomasse déborde (' + Math.floor(state.stock.biomasse / 100) * 100 + ') : Offrande au cerveau-mère, niveau ' + niveau + ', pour ' + prix,
      step: () => 'Ouvre Évolution, puis Offrande : plus de vie pour le cerveau et un fouet plus fort.',
    };
  }
  return null;
}
