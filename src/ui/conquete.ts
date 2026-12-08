/**
 * Conseil de siège : ce que le joueur doit faire pour abattre le bastion (ou la forteresse ouverte) visé.
 * Un tentacule jusqu'à un camp à SIEGE.camp cases de la cible, des bombardes à portée (au delà du tir de ses
 * canons), des épines et des couveuses pour les couvrir. Logique pure, sans DOM : la pastille Objectifs l'affiche,
 * et « Fais-le » pose les organes ou trace le tentacule avec les planificateurs de src/sim/auto.ts.
 */
import { CONQUEST } from '../content/content';
import { SIEGE, distanceDeFeu, porteeBombarde } from '../sim/auto';
import type { CibleSiege, OrganeSiege } from '../sim/auto';
import type { GameState } from '../sim/types';
import type { DefenseAdvice } from './defense';
import { targetList } from './planet';

/** Les objectifs du guide pendant lesquels le conseil de siège remplace le texte générique. */
export const OBJECTIFS_SIEGE: readonly string[] = ['vers-bastion', 'bastion', 'bastions', 'forteresse'];

export interface CibleNommee extends CibleSiege {
  index: number;
  /** distance au cerveau, en cases */
  dist: number;
  /** « le bastion 2 » ou « la forteresse » */
  nom: string;
  /** « du bastion 2 » ou « de la forteresse » */
  de: string;
  hp: number;
  maxHp: number;
}

/** La cible que le bot attaque d'abord : le bastion debout le plus proche du cerveau, sinon la forteresse ouverte. */
export function cibleDeSiege(state: GameState): CibleNommee | null {
  let best: CibleNommee | null = null;
  let list: ReturnType<typeof targetList> = [];
  try { list = targetList(state); } catch { list = []; }
  for (const t of list) {
    if (!t.alive || t.shielded) continue;
    // un bastion debout passe avant la forteresse, même plus lointaine
    const rank = t.kind === 'bastion' ? t.dist : 1e6 + t.dist;
    const bestRank = best ? (best.kind === 'bastion' ? best.dist : 1e6 + best.dist) : Infinity;
    if (rank >= bestRank) continue;
    const fort = t.kind === 'forteresse';
    best = {
      x: t.x, y: t.y, kind: t.kind, index: t.index, dist: t.dist,
      nom: fort ? 'la forteresse' : 'le bastion ' + (t.index + 1),
      de: fort ? 'de la forteresse' : 'du bastion ' + (t.index + 1),
      hp: t.hp, maxHp: t.maxHp,
    };
  }
  return best;
}

export interface EtatSiege {
  cible: CibleNommee;
  /** distance du segment relié le plus proche (ou du cerveau) à la cible */
  reseau: number;
  /** le réseau est arrivé au camp */
  camp: boolean;
  bombardes: number;
  epines: number;
  couveuses: number;
  methane: number;
}

/** Rayon autour de la cible dans lequel un organe compte pour le camp (la garnison sort à cette distance). */
const RAYON_CAMP = 20;

export function etatSiege(state: GameState, cible: CibleNommee): EtatSiege {
  let reseau = Math.hypot(state.brain.x - cible.x, state.brain.y - cible.y);
  for (const g of state.segments.values()) {
    if (!g.connected) continue;
    const d = Math.hypot(g.x - cible.x, g.y - cible.y);
    if (d < reseau) reseau = d;
  }
  const portee = porteeBombarde(state) + 0.3;
  let bombardes = 0, epines = 0, couveuses = 0;
  for (const o of state.organs.values()) {
    if (!o.connected) continue;
    const d = Math.hypot(o.x - cible.x, o.y - cible.y);
    if (o.type === 'bombarde' && d <= portee) bombardes++;
    else if (d <= RAYON_CAMP) {
      if (o.type === 'epine') epines++;
      else if (o.type === 'couveuse') couveuses++;
    }
  }
  return { cible, reseau, camp: reseau <= SIEGE.camp + 2, bombardes, epines, couveuses, methane: state.stock.methane };
}

/** Le besoin le plus pressant du siège : de quoi bâtir (organe, nombre) ou « route » (tentacule), ou « feu » quand tout est en place. */
export interface BesoinSiege {
  id: 'siege-route' | 'siege-methane' | 'siege-bombarde' | 'siege-epine' | 'siege-couveuse' | 'siege-feu';
  organ?: OrganeSiege;
  n: number;
  etat: EtatSiege;
}

/** Le méthane sous lequel les bombardes risquent de se taire. */
const METHANE_MIN = 60;

export function besoinSiege(state: GameState): BesoinSiege | null {
  if (state.gameOver || state.waves.phase === 'assaut') return null;
  const cible = cibleDeSiege(state);
  if (!cible) return null;
  const e = etatSiege(state, cible);
  const veut = SIEGE.veut[cible.kind];
  // le camp se défend avant de tirer : la garnison sort dès qu'on approche et coupe le bout du tentacule
  if (!e.camp) return { id: 'siege-route', n: 1, etat: e };
  if (e.epines < veut.epine) return { id: 'siege-epine', organ: 'epine', n: veut.epine - e.epines, etat: e };
  if (e.bombardes < veut.bombarde) return { id: 'siege-bombarde', organ: 'bombarde', n: veut.bombarde - e.bombardes, etat: e };
  if (e.methane < METHANE_MIN) return { id: 'siege-methane', n: 1, etat: e };
  if (e.couveuses < veut.couveuse) return { id: 'siege-couveuse', organ: 'couveuse', n: veut.couveuse - e.couveuses, etat: e };
  return { id: 'siege-feu', n: 0, etat: e };
}

const pl = (n: number, one: string, many: string): string => n + ' ' + (n > 1 ? many : one);
const tap = (touch: boolean): string => (touch ? 'Touche' : 'Clique');

/**
 * Le conseil de siège, ou null (pas de cible, pendant un assaut). Même forme que les conseils de défense :
 * la pastille Objectifs l'affiche à la place du texte du guide tant que l'objectif courant est la conquête.
 */
export function siegeAdvice(state: GameState): DefenseAdvice | null {
  const b = besoinSiege(state);
  if (!b) return null;
  const never = (): boolean => false;
  const e = b.etat, c = e.cible;
  const holds = (tool: { kind: string; organ?: string }, organ: string): boolean => tool.kind === 'organe' && tool.organ === organ;
  const feu = Math.ceil(distanceDeFeu(c)), tir = Math.floor(porteeBombarde(state));
  const canon = (c.kind === 'forteresse' ? CONQUEST.fortress : CONQUEST.bastion).range;
  switch (b.id) {
    case 'siege-route':
      return {
        id: b.id, cible: 'camp', outil: 'tentacule', test: never,
        text: 'Mène un tentacule à ' + Math.round(SIEGE.camp) + ' tuiles ' + c.de + ' (encore ' + Math.max(1, Math.round(e.reseau - SIEGE.camp)) + ' tuiles)',
        step: (tool, touch) => (tool.kind === 'tentacule'
          ? tap(touch) + ' le point marqué, côté cerveau : ses canons tirent à ' + canon + ' tuiles. Ou bouton Fais-le.'
          : 'Bouton Voir : le point à viser. Outil Tentacule, puis ' + tap(touch).toLowerCase() + '-le. Ou bouton Fais-le.'),
      };
    case 'siege-bombarde':
      return {
        id: b.id, cible: 'camp', outil: 'bombarde', test: never, poses: b.n,
        text: 'Pose ' + pl(b.n, 'bombarde', 'bombardes') + ' à ' + feu + ' à ' + tir + ' tuiles ' + c.de,
        step: (tool, touch) => (holds(tool, 'bombarde')
          ? tap(touch) + ' le tapis vivant à ' + feu + ' à ' + tir + ' tuiles, puis Poser. Plus près, ses canons tirent dessus.'
          : 'Ouvre Attaque, choisis Bombarde (elle tire à ' + tir + ' tuiles, sans viser les humains). Ou bouton Fais-le.'),
      };
    case 'siege-methane':
      return {
        id: b.id, cible: 'methane', test: never,
        text: 'Les bombardes n’ont presque plus de méthane (' + Math.floor(e.methane) + ')',
        step: () => 'Bouton Voir : l’évent le plus proche. Pousse un tentacule jusqu’à lui.',
      };
    case 'siege-epine':
      return {
        id: b.id, cible: 'camp', outil: 'epine', test: never, poses: b.n,
        text: 'Garde le camp : pose ' + pl(b.n, 'épine', 'épines') + ' à ' + feu + ' à ' + (feu + 4) + ' tuiles ' + c.de,
        step: (tool, touch) => (holds(tool, 'epine')
          ? tap(touch) + ' le tapis vivant du camp, puis Poser. La garnison sort quand tu approches : les épines la retiennent.'
          : 'Ouvre Défense, choisis Épine, ou bouton Fais-le.'),
      };
    case 'siege-couveuse':
      return {
        id: b.id, cible: 'camp', outil: 'couveuse', test: never, poses: b.n,
        text: 'Pose ' + pl(b.n, 'couveuse', 'couveuses') + ' au camp : leurs rampants harcèlent ' + c.nom,
        step: (tool, touch) => (holds(tool, 'couveuse')
          ? tap(touch) + ' le tapis vivant près des bombardes, puis Poser.'
          : 'Ouvre Attaque, choisis Couveuse, ou bouton Fais-le.'),
      };
    default: {
      const pct = c.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((c.hp / c.maxHp) * 100))) : 100;
      return {
        id: b.id, cible: c.kind, test: never,
        text: 'Siège ' + c.de + ' en cours : ' + pct + ' % de vie restante',
        step: () => 'Rien à faire : les bombardes tirent seules. Garde du méthane en stock et rebranche ce qui est coupé.',
      };
    }
  }
}
