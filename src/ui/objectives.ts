/**
 * Objectifs guidés. Un objectif accompli le reste : son id est rangé dans `state.ui.done`,
 * la mémoire de l'interface sauvegardée avec la partie.
 */
import { EVOLUTIONS, HUMANS, ITEMS, ITEM_ORDER, ORGANS, ORGAN_ORDER, TENTACLE } from '../content/content';
import { conquestStatus } from '../sim/planet';
import type { Cost, GameState, ItemId, OrganId } from '../sim/types';
import { targetList } from './planet';
import { catOf, ORGAN_CATS } from './trouver';
import { texteCibles } from './marques';

/** « 40 de biomasse et 10 de fer ». */
/** « 40 de biomasse », « 700 d’or » (élision devant une voyelle). */
const quant = (n: number, id: ItemId): string => { const nom = ITEMS[id].name.toLowerCase(); return n + (/^[aeiouyéèh]/.test(nom) ? ' d’' : ' de ') + nom; };
/** « a et b », « a, b et c » */
const enumere = (parts: string[]): string => (parts.length > 2 ? parts.slice(0, -1).join(', ') + ' et ' + parts[parts.length - 1] : parts.join(' et '));
const words = (cost: Cost): string => enumere(ITEM_ORDER.filter((id) => cost[id]).map((id) => quant(cost[id] as number, id)));

export interface Objective {
  id: string;
  text: string;
  test: (s: GameState) => boolean;
  /** tutoriel de base : seulement sur la première planète */
  base?: boolean;
  /** jalon : quand il est accompli, tout ce qui le précède est tenu pour accompli (devenu sans objet) */
  jalon?: boolean;
  /** jamais l'objectif courant du guide : il reste dans la liste, mais ne bloque pas la suite (la jonction demande un geste avancé, l'animal un hasard) */
  sauter?: boolean;
  /** facultatif : un objectif qui dépend d'un hasard ou d'un geste avancé ; dès qu'un objectif plus loin est accompli, il est tenu pour accompli (le guide ne reste pas bloqué dessus) */
  facultatif?: boolean;
  /** ce que l'objectif demande d'atteindre, pour la flèche et le bouton « Montre-moi » */
  cible?: 'arbre' | 'fer' | 'or' | 'methane' | 'ichor' | 'bastion' | 'forteresse' | 'camp' | 'route' | 'bosquet' | 'coupure' | 'perdu' | 'ligne' | 'usine' | 'fragment';
  /** le bouton à mettre en valeur tant que l'objectif est en cours : un outil, un organe ou le panneau Évolution */
  outil?: 'tentacule' | 'evolution' | OrganId;
}

/** Mémoire de l'interface dans l'état de la partie. */
export function uiState(s: GameState): { done: string[]; [k: string]: unknown } {
  const st = s as { ui?: { done?: string[]; [k: string]: unknown } };
  if (!st.ui || typeof st.ui !== 'object') st.ui = {};
  if (!Array.isArray(st.ui.done)) st.ui.done = [];
  return st.ui as { done: string[]; [k: string]: unknown };
}

const hasOrgan = (s: GameState, ...types: OrganId[]): boolean => {
  for (const o of s.organs.values()) if (types.includes(o.type)) return true;
  return false;
};
const countOrgan = (s: GameState, type: string): number => {
  let n = 0;
  for (const o of s.organs.values()) if ((o.type as string) === type) n++;
  return n;
};
const made = (s: GameState, id: ItemId): boolean => s.stats.absorbed[id] > 0 || s.stock[id] >= 1;
const survived = (s: GameState, n: number): boolean => s.waves.number > n + 1 || (s.waves.number === n + 1 && s.waves.phase === 'calme');
const iron = (s: GameState): boolean => s.stats.absorbed.minerai_fer > 0 || s.stats.absorbed.fer > 0;
const conquest = (s: GameState): { bastions: number; bastionsTotal: number; conquered: boolean } => {
  try { return conquestStatus(s); } catch { return { bastions: 0, bastionsTotal: 0, conquered: false }; }
};
const nearBastion = (s: GameState): boolean => {
  try {
    const ts = targetList(s).filter((t) => t.kind === 'bastion');
    for (const g of s.segments.values()) {
      if (!g.connected) continue;
      for (const t of ts) if (Math.abs(g.x - t.x) + Math.abs(g.y - t.y) < 26) return true;
    }
  } catch { /* contrat absent */ }
  return conquest(s).bastions > 0;
};
/** Distance (tuiles) sous laquelle une épine ou un aiguillon garde un nodule. */
export const GUARD_DIST = 9;
/** Le premier nodule sans organe de tir à portée de garde, ou null si tous sont gardés. */
export function unguardedNodule(s: GameState): { x: number; y: number } | null {
  const guards: { x: number; y: number }[] = [];
  for (const o of s.organs.values()) if (o.type === 'epine' || o.type === 'aiguillon') guards.push(o);
  for (const o of s.organs.values()) {
    if ((o.type as string) !== 'nodule') continue;
    if (!guards.some((g) => Math.hypot(g.x - o.x, g.y - o.y) <= GUARD_DIST)) return { x: o.x, y: o.y };
  }
  return null;
}
const hasNodule = 'nodule' in (ORGANS as Record<string, unknown>);

const ALL: Objective[] = [
  { id: 'arbre', base: true, cible: 'arbre', outil: 'tentacule', text: 'Outil Tentacule : trace un tentacule du cerveau jusqu’à un bosquet d’arbres', test: (s) => { for (const g of s.segments.values()) if (g.rooted) return true; return s.stats.absorbed.biomasse > 0; } },
  ...(hasNodule ? [
    { id: 'nodule', base: true, cible: 'arbre', outil: 'nodule' as OrganId, text: 'Pose un nodule sur ce tentacule, au milieu des arbres', test: (s: GameState) => countOrgan(s, 'nodule') > 0 },
    { id: 'nodule-travaille', base: true, text: 'Regarde le nodule étendre ses branches et absorber son secteur', test: (s: GameState) => { for (const g of s.segments.values()) if ((g as { auto?: boolean }).auto && g.rooted) return true; return false; } },
  ] as Objective[] : []),
  { id: 'epine', base: true, cible: 'route', outil: 'epine', text: 'Les humains attaquent bientôt (compteur Assaut) : pose une épine sur le tapis vivant', test: (s) => hasOrgan(s, 'epine') },
  { id: 'animal', base: true, facultatif: true, sauter: true, text: 'Dévore un animal : il suffit qu’il passe près d’un tentacule', test: (s) => s.stats.animalsEaten > 0 },
  { id: 'fer', cible: 'fer', outil: 'tentacule', text: 'Amène un tentacule jusqu’à un gisement de fer', test: iron },
  ...(hasNodule ? [
    { id: 'nodule-fer', base: true, facultatif: true, cible: 'fer', outil: 'nodule' as OrganId, text: 'Pose un second nodule près du fer : il reliera tout le gisement', test: (s: GameState) => countOrgan(s, 'nodule') >= 2 && iron(s) },
  ] as Objective[] : []),
  { id: 'racine', jalon: true, outil: 'evolution', text: 'Atteins le stade Racine (panneau Évolution)', test: (s) => s.evo.stage >= 2 },
  { id: 'assaut1', text: 'Survis au premier assaut', test: (s) => survived(s, 1) },
  { id: 'def-epines', base: true, cible: 'route', outil: 'epine', text: 'Pose trois épines du côté de l’assaut : bouton Sur la route', test: (s) => countOrgan(s, 'epine') >= 3 },
  { id: 'def-ligne', base: true, cible: 'ligne', outil: 'epine', text: 'Protège le début de ta ligne : une épine près de chaque nodule', test: (s) => unguardedNodule(s) === null && countOrgan(s, 'nodule') > 0 },
  { id: 'jonction', base: true, facultatif: true, sauter: true, text: 'Joins deux tentacules : choisis un départ, puis touche un autre tentacule (ou une branche grise coupée)', test: () => false },
  { id: 'digesteur', base: true, cible: 'usine', outil: 'digesteur', text: 'Pose un digesteur sur le tapis : il digère le minerai du stock', test: (s) => hasOrgan(s, 'digesteur') },
  { id: 'glande', base: true, cible: 'usine', outil: 'glande', text: 'Pose une glande de synthèse sur le tapis : elle fabrique la chitine', test: (s) => hasOrgan(s, 'glande') || made(s, 'chitine') },
  { id: 'chitine', text: 'Produis de la chitine', test: (s) => made(s, 'chitine') },
  { id: 'or', cible: 'or', text: 'Trouve un gisement d’or, plus loin du cerveau, et relie-le', test: (s) => s.stats.absorbed.minerai_or > 0 || s.stats.absorbed.or > 0 },
  { id: 'ganglion', jalon: true, outil: 'evolution', text: 'Atteins le stade Ganglion', test: (s) => s.evo.stage >= 3 },
  { id: 'couveuse', base: true, cible: 'usine', outil: 'couveuse', text: 'Pose une couveuse : ses rampants défendent seuls', test: (s) => hasOrgan(s, 'couveuse') },
  { id: 'aiguillon', base: true, cible: 'usine', outil: 'aiguillon', text: 'Pose un aiguillon avant les drones (assaut ' + HUMANS.drone.fromWave + ')', test: (s) => hasOrgan(s, 'aiguillon') },
  { id: 'methane', cible: 'methane', text: 'Capte un évent de méthane', test: (s) => s.stats.absorbed.methane > 0 },
  { id: 'neurogel', text: 'Produis du neurogel : règle une glande sur cette recette', test: (s) => made(s, 'neurogel') },
  { id: 'matrice', base: true, text: 'Fais pousser une matrice et ses broyeurs', test: (s) => hasOrgan(s, 'matrice') },
  { id: 'ichor', cible: 'ichor', text: 'Trouve une veine d’ichor et relie-la', test: (s) => s.stats.absorbed.ichor > 0 },
  { id: 'cortex', jalon: true, outil: 'evolution', text: 'Atteins le stade Cortex', test: (s) => s.evo.stage >= 4 },
  { id: 'vortex', base: true, text: 'Greffe un vortex au bout d’une longue ligne', test: (s) => hasOrgan(s, 'vortex') },
  { id: 'avant-poste', base: true, text: 'Détruis un avant-poste humain', test: (s) => s.stats.outpostsDestroyed > 0 },
  { id: 'mutation', base: true, text: 'Acquiers une mutation sans fin', test: (s) => Object.keys(s.evo.levels).some((k) => (s.evo.levels[k] || 0) > 0) },
  { id: 'vers-bastion', cible: 'bastion', text: 'Étends ton réseau vers un bastion : suis une flèche bleue au bord de l’écran', test: nearBastion },
  { id: 'bastion', jalon: true, cible: 'bastion', text: 'Bâtis un camp à 12 tuiles du bastion : bombardes, épines et couveuses (bouton Fais-le)', test: (s) => conquest(s).bastions >= 1 },
  { id: 'assaut10', text: 'Survis à l’assaut 10 et à son Mécha-goliath', test: (s) => survived(s, 10) },
  { id: 'bastions', jalon: true, cible: 'bastion', text: 'Détruis tous les bastions : attention, les humains ripostent à chaque fois', test: (s) => { const c = conquest(s); return c.bastionsTotal > 0 && c.bastions >= c.bastionsTotal; } },
  { id: 'forteresse', jalon: true, cible: 'forteresse', text: 'Le bouclier est tombé : détruis la forteresse', test: (s) => conquest(s).conquered },
  { id: 'essaimer', text: 'Essaime vers la planète suivante (panneau Domination)', test: () => false },
];

/** La liste de la planète courante : le tutoriel de base ne sert que sur la première. */
export function objectiveList(s: GameState): Objective[] {
  return (s.planet || 1) > 1 ? ALL.filter((o) => !o.base) : ALL;
}

/** Indice de l'objectif courant du guide : le premier non accompli, sans compter ceux qu'on saute. -1 si tout est fait. */
export function currentIndex(list: Objective[], done: boolean[]): number {
  for (let i = 0; i < list.length; i++) if (!done[i] && !list[i].sauter) return i;
  return done.indexOf(false);
}

export function markDone(s: GameState, id: string): void {
  const ui = uiState(s);
  if (!ui.done.includes(id)) ui.done.push(id);
}

/**
 * Met à jour les objectifs accomplis (ils ne se décochent jamais) et renvoie l'état de la liste.
 * `fresh` : ceux qui viennent d'être accomplis par leur propre condition, pour les messages.
 */
export function evaluate(s: GameState): { list: Objective[]; done: boolean[]; fresh: Objective[] } {
  const list = objectiveList(s);
  const ui = uiState(s);
  const fresh: Objective[] = [];
  const done = list.map((o) => ui.done.includes(o.id));
  for (let i = 0; i < list.length; i++) {
    if (done[i]) continue;
    let ok = false;
    try { ok = list[i].test(s); } catch { ok = false; }
    if (ok) { done[i] = true; ui.done.push(list[i].id); fresh.push(list[i]); }
  }
  // un jalon accompli rend sans objet tout ce qui le précède
  let last = -1;
  for (let i = 0; i < list.length; i++) if (done[i] && list[i].jalon) last = i;
  for (let i = 0; i < last; i++) if (!done[i]) { done[i] = true; ui.done.push(list[i].id); }
  // un objectif facultatif ne bloque pas la suite
  let lastAny = -1;
  for (let i = 0; i < list.length; i++) if (done[i] && !list[i].facultatif) lastAny = i;
  for (let i = 0; i < lastAny; i++) if (!done[i] && list[i].facultatif) { done[i] = true; ui.done.push(list[i].id); }
  return { list, done, fresh };
}

/**
 * Le guidage des premières minutes : sur la première planète, jusqu'à ce que le premier assaut
 * soit repoussé et le stade Racine atteint.
 */
export function tutorialActive(s: GameState): boolean {
  if ((s.planet || 1) > 1) return false;
  const ui = uiState(s);
  return !(ui.done.includes('assaut1') && ui.done.includes('racine'));
}

/**
 * Au doigt en pose directe (le réglage par défaut), un toucher agit tout de suite : plus de bouton Poser ni Pousser
 * à chercher. Retire ces mots des gestes (« Touche un bosquet, puis Pousser. » devient « Touche un bosquet. »).
 */
export function texteDirect(step: string, direct: boolean): string {
  // le bouton Gisement propose un tracé : il faut alors bien toucher Pousser
  return direct && !/Gisement/.test(step) ? step.replace(/,? (?:puis|et) (?:Poser|Pousser)(?= ?[.:])/g, '') : step;
}

/** « Il manque 12 de biomasse », ou null si le stock paie l'organe. */
export function manqueBiomasse(s: GameState, organ: OrganId): number {
  const def = ORGANS[organ];
  return def ? Math.max(0, Math.ceil((def.cost.biomasse || 0) - s.stock.biomasse - 1e-6)) : 0;
}

/** Le nom du bouton de catégorie qui contient l'organe, tel qu'écrit sur la barre (« Digest. » au doigt, où la place manque). */
export function nomCategorie(organ: OrganId, touch: boolean): string {
  const id = catOf(organ);
  if (id === 'production') return touch ? 'Digest.' : 'Digestion';
  return ORGAN_CATS.find((c) => c.id === id)?.name || 'Récolte';
}

/** Ce qui manque en stock pour payer l'organe : « 10 de fer », ou une chaîne vide. */
export function manqueOrgane(s: GameState, organ: OrganId): string {
  const def = ORGANS[organ];
  if (!def) return '';
  const lack: Cost = {};
  for (const id of ITEM_ORDER) { const m = Math.ceil((def.cost[id] || 0) - s.stock[id] - 1e-6); if (m > 0) lack[id] = m; }
  return words(lack);
}

/** L'outil que le joueur a en main, vu par le guidage. */
export interface HeldTool { kind: string; organ?: string }

/**
 * Le geste suivant pour l'objectif courant : une phrase courte, qui dépend de l'outil en main.
 * Seuls les objectifs des premières minutes en ont une ; ailleurs le texte de l'objectif suffit.
 */
export function nextStep(o: Objective, s: GameState, tool: HeldTool, touch: boolean): string | null {
  const tap = touch ? 'Touche' : 'Clique';
  const growing = s.growth.some((j) => !(j as { owner?: number }).owner);
  const price = (organ: OrganId): string => (ORGANS[organ] ? ' (' + words(ORGANS[organ].cost) + ')' : '');
  const holds = (organ: string): boolean => tool.kind === 'organe' && tool.organ === organ;
  // au clavier : le tentacule est sur 1, les organes suivent dans l'ordre du contenu (2 à 9, puis 0)
  const key = (organ: OrganId): string => { const i = ORGAN_ORDER.indexOf(organ); return touch || i < 0 || i > 8 ? '' : ', ou touche ' + ((i + 2) % 10); };
  const k1 = touch ? '' : ' (touche 1)';
  switch (o.id) {
    case 'arbre':
      if (growing) return 'Le tentacule pousse. Une fois dans les arbres, il les absorbe tout seul.';
      if (tool.kind !== 'tentacule') return tap + ' l’outil Tentacule' + k1 + '.';
      return touch ? 'Touche un bosquet d’arbres (le cercle vert), puis Pousser.' : tap + ' un bosquet d’arbres : le cercle vert en montre un.';
    case 'nodule': {
      const m = manqueBiomasse(s, 'nodule' as OrganId);
      if (m > 0) return 'Il manque ' + m + ' de biomasse pour le nodule : les arbres en rapportent, patiente un instant.';
      if (!holds('nodule')) return 'Ouvre Récolte et choisis Nodule' + price('nodule' as OrganId) + key('nodule' as OrganId) + '.';
      return touch ? 'Touche le tentacule près des arbres, puis Poser.' : tap + ' le tentacule, près des arbres.';
    }
    case 'nodule-travaille':
      return 'Rien à faire : il pousse seul vers les arbres de son secteur.';
    case 'animal':
      return 'Ça viendra tout seul. En attendant, pousse un tentacule vers le fer (gisements bruns).';
    case 'fer':
      if (growing) return 'Le tentacule pousse vers sa cible.';
      if (tool.kind !== 'tentacule') return 'Le fer est plus loin : bouton Voir, puis outil Tentacule' + k1 + '.';
      return touch ? 'Touche un gisement de fer, puis Pousser.' : tap + ' un gisement de fer. Chaque tuile poussée coûte ' + words(TENTACLE.cost) + '.';
    case 'nodule-fer':
      if (!holds('nodule')) return 'Ouvre Récolte et choisis Nodule' + key('nodule' as OrganId) + '.';
      return touch ? 'Touche le tentacule tout près du fer, puis Poser.' : tap + ' le tentacule tout près du fer.';
    case 'epine': {
      const m = manqueBiomasse(s, 'epine');
      if (m > 0) return 'Il manque ' + m + ' de biomasse pour l’épine : patiente un instant, les arbres en rapportent.';
      if (!holds('epine')) return 'Ouvre Défense et choisis Épine' + price('epine') + key('epine') + '.';
      return touch ? 'Touche le tapis vivant du côté d’où viendra l’assaut (bouton Voir), puis Poser.' : tap + ' le tapis vivant, du côté d’où viendra l’assaut.';
    }
    case 'racine':
    case 'ganglion':
    case 'cortex': {
      const def = EVOLUTIONS.find((e) => e.toStage === (o.id === 'racine' ? 2 : o.id === 'ganglion' ? 3 : 4));
      const miss = def ? ITEM_ORDER.filter((id) => (def.cost[id] || 0) > s.stock[id]) : [];
      if (!def || !miss.length) return 'Ouvre Évolution et choisis Évoluer : le cerveau grandit.';
      return 'Il manque ' + enumere(miss.map((id) => quant(Math.ceil((def.cost[id] || 0) - s.stock[id]), id)))
        + (miss.includes('fer') ? '. Le cerveau digère le minerai peu à peu.' : '.');
    }
    case 'def-epines': {
      const left = Math.max(0, 3 - countOrgan(s, 'epine'));
      if (!holds('epine')) return 'Ouvre Défense et choisis Épine' + price('epine') + key('epine') + '.';
      return 'Bouton Sur la route, puis ' + tap.toLowerCase() + ' le tapis vivant près du chemin, et Poser. Encore ' + left + '.';
    }
    case 'def-ligne':
      if (!holds('epine')) return 'Ouvre Défense et choisis Épine' + price('epine') + '. Bouton Voir : le nodule à garder.';
      return tap + ' le tapis vivant tout près du nodule, puis Poser : les humains coupent d’abord le début de la ligne.';
    case 'digesteur':
    case 'glande':
    case 'aiguillon':
    case 'couveuse': {
      const organ = o.id as OrganId;
      const lack = manqueOrgane(s, organ);
      if (lack) return 'Il manque ' + lack + ' pour ' + (organ === 'glande' ? 'la ' : organ === 'digesteur' ? 'le ' : organ === 'aiguillon' ? 'l’' : 'la ') + ORGANS[organ].name.toLowerCase() + ' : patiente un instant.';
      if (!holds(organ)) return 'Ouvre ' + nomCategorie(organ, touch) + ' et choisis ' + ORGANS[organ].name + price(organ) + key(organ) + '.';
      return texteCibles(s, organ, touch) + ', puis Poser.';
    }
    case 'or':
    case 'methane':
    case 'ichor': {
      const nom = o.id === 'or' ? 'l’or' : o.id === 'methane' ? 'le méthane' : 'l’ichor';
      if (tool.kind !== 'tentacule') return 'Bouton Voir pour le repérer, puis outil Tentacule' + k1 + ' et bouton Gisement : il choisit ' + nom + ' le plus proche.';
      return touch ? 'Bouton Gisement : il trouve le gisement. Puis Pousser.' : tap + ' le gisement, ou bouton Gisement.';
    }
    case 'assaut1':
      if (s.waves.phase === 'assaut') return 'Les épines tirent seules. Rebranche ensuite ce qui a été coupé.';
      return holds('epine')
        ? 'Bouton Sur la route, puis ' + tap.toLowerCase() + ' le tapis vivant près du chemin, et Poser.'
        : 'Pose deux ou trois épines du côté annoncé : Défense, Épine, puis Sur la route.';
    default:
      return null;
  }
}
