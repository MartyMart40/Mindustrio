/**
 * Panneau Production : logique pure (sans DOM). Pour chaque matière, un solde par seconde (variation réelle du
 * stock), ce qui la produit et ce qui la consomme (organes de traitement, métabolisme), l’état (à sec, baisse,
 * stable, monte) et la phrase qui répond à « pourquoi mon fer tombe à 0 ? ».
 */
import { DIGEST, DIGESTS, ITEM_ORDER, ITEMS, ORGANS, RECIPES } from '../content/content';
import type { GameState, ItemId, OrganId } from '../sim/types';
import { neg, num } from './widgets';
import { fmtTime, pluriel } from './dom';

/** Une source ou un puits d’une matière : n organes d’un type, pour un débit total par seconde. */
export interface Partie { type: OrganId | 'metabolisme'; n: number; debit: number; /** l’organe de ce type qui pèse le plus (pour s’y rendre) */ organId?: number }

export type EtatProd = 'sec' | 'baisse' | 'stable' | 'monte';

export interface LigneProd {
  id: ItemId;
  stock: number;
  /** variation réelle du stock, par seconde (revenus moins toutes les dépenses) */
  solde: number;
  /** revenu récent, par seconde */
  revenu: number;
  fabrique: Partie[];
  consomme: Partie[];
  etat: EtatProd;
  /** secondes avant d’arriver à 0 au rythme actuel (null si le stock ne baisse pas) */
  tenue: number | null;
  /** le principal consommateur, s’il y en a un qui explique la baisse */
  cause: Partie | null;
  /** clé de tri : plus petit = plus urgent ; à égalité l’ordre habituel des matières */
  ordre: number;
  /** détail d’une ligne : revenu, producteurs, consommateurs */
  detail: string;
  /** à signaler : à sec, ou qui tombe à 0 d’ici moins de 10 minutes (hors minerais bruts, que le digesteur épuise par métier) */
  alerte: boolean;
  /** diagnostic en une phrase (vide hors alerte) */
  phrase: string;
}

/** Fenêtre de mesure du solde et du revenu, en secondes de jeu. */
export const FENETRE_PROD = 30;
/** En dessous, un débit est du bruit. */
const SEUIL = 0.04;
/** Sous cette tenue (secondes), une baisse passe devant les autres dans le tri. */
export const TENUE_URGENTE = 120;
/** Une baisse qui laisse plus que cela (secondes) n’est pas signalée comme une alerte. */
export const TENUE_ALERTE = 600;

interface Mesure { rate(id: ItemId, seconds: number): number; net(id: ItemId, seconds: number): number }

export interface BilanOrganes {
  fabrique: Map<ItemId, Map<OrganId, Partie>>;
  consomme: Map<ItemId, Map<OrganId, Partie>>;
  /** par type d’organe : raisons pour lesquelles certains sont à l’arrêt (ex. « manque de fer ») */
  arrets: Map<OrganId, string[]>;
  /** par type d’organe : recettes en cours (ex. « 2 chitine ») */
  recettes: Map<OrganId, string[]>;
}

function ajoute(m: Map<ItemId, Map<OrganId, Partie>>, id: ItemId, type: OrganId, organId: number, debit: number, max: Map<string, number>): void {
  let mm = m.get(id);
  if (!mm) { mm = new Map(); m.set(id, mm); }
  const p = mm.get(type) || { type, n: 0, debit: 0 };
  p.n++; p.debit += debit;
  const k = id + ':' + type;
  if (p.organId === undefined || debit > (max.get(k) ?? 0)) { p.organId = organId; max.set(k, debit); }
  mm.set(type, p);
}

/** Ce que les digesteurs et les glandes fabriquent et consomment en ce moment, par matière et par type d’organe. */
export function bilanOrganes(state: GameState): BilanOrganes {
  const fabrique = new Map<ItemId, Map<OrganId, Partie>>(), consomme = new Map<ItemId, Map<OrganId, Partie>>();
  const arrets = new Map<OrganId, string[]>(), recettes = new Map<OrganId, string[]>();
  const pese = new Map<string, number>();
  const dit = (m: Map<OrganId, string[]>, t: OrganId, s: string): void => { const l = m.get(t) || []; if (!l.includes(s)) l.push(s); m.set(t, l); };
  for (const o of state.organs.values()) {
    const def = ORGANS[o.type];
    if (!def.maxRate) continue;
    const a = o.actual || 0;
    const glande = o.type === 'glande';
    const r = glande ? (RECIPES[o.recipe ?? 0] || RECIPES[0]) : null;
    // recettes en place (même à l’arrêt)
    if (r) dit(recettes, o.type, ITEMS[r.out].name.toLowerCase());
    else if (o.recipe !== undefined && o.recipe >= 0 && DIGESTS[o.recipe]) dit(recettes, o.type, ITEMS[DIGESTS[o.recipe].in].name.toLowerCase());
    // à l’arrêt : ce qui manque
    if (o.idle === 'stock') {
      const manque: string[] = [];
      if (r) { for (const id of ITEM_ORDER) { const q = r.in[id]; if (q && state.stock[id] < q) manque.push(ITEMS[id].name.toLowerCase()); } }
      else {
        const d = o.recipe !== undefined && o.recipe >= 0 ? DIGESTS[o.recipe] : undefined;
        manque.push(d ? ITEMS[d.in].name.toLowerCase() : 'minerai');
      }
      if (manque.length) dit(arrets, o.type, 'manque de ' + manque.join(' et de '));
    } else if (o.idle === 'reserve') dit(arrets, o.type, 'réserve de biomasse à garder');
    if (a <= 0) continue;
    if (r) {
      ajoute(fabrique, r.out, o.type, o.id, a, pese);
      for (const id of ITEM_ORDER) { const q = r.in[id]; if (q) ajoute(consomme, id, o.type, o.id, a * q, pese); }
    } else {
      const list = o.recipe !== undefined && o.recipe >= 0 && DIGESTS[o.recipe] ? [DIGESTS[o.recipe]] : DIGESTS.filter((d) => state.stock[d.in] >= 1);
      for (const d of list) {
        ajoute(fabrique, d.out, o.type, o.id, a / list.length, pese);
        ajoute(consomme, d.in, o.type, o.id, a / list.length, pese);
      }
    }
  }
  return { fabrique, consomme, arrets, recettes };
}

const triees = (m: Map<OrganId, Partie> | undefined): Partie[] => (m ? [...m.values()] : []).filter((p) => p.debit > SEUIL).sort((x, y) => y.debit - x.debit);

/** « 2 glandes de synthèse », « le métabolisme ». */
export function nomPartie(p: Partie, article = false): string {
  if (p.type === 'metabolisme') return article ? 'le métabolisme' : 'métabolisme';
  const nom = ORGANS[p.type].name.toLowerCase();
  return p.n + ' ' + pluriel(nom, p.n);
}

/** Débit signé par seconde, à la française : « +0,5/s », « -1,2/s », « 0/s ». */
export function debitSigne(n: number): string {
  if (Math.abs(n) < 0.05) return '0/s';
  return (n > 0 ? '+' + num(n, 1) : neg(-n, 1)) + '/s';
}

function duree(s: number): string {
  return s < 90 ? Math.max(1, Math.round(s)) + ' s' : fmtTime(s) + ' min';
}

/** Une ligne par matière (à afficher seulement celles déjà vues). */
export function analyserProd(state: GameState, mesure: Mesure, organes: BilanOrganes = bilanOrganes(state)): Map<ItemId, LigneProd> {
  const out = new Map<ItemId, LigneProd>();
  const upkeep = state.brain.upkeep || 0;
  ITEM_ORDER.forEach((id, idx) => {
    const stock = state.stock[id] || 0;
    const nom = ITEMS[id].name;
    const solde = mesure.net(id, FENETRE_PROD);
    const revenu = mesure.rate(id, FENETRE_PROD);
    const fabrique = triees(organes.fabrique.get(id));
    const consomme = triees(organes.consomme.get(id));
    if (id === 'biomasse' && upkeep > SEUIL) consomme.push({ type: 'metabolisme', n: 1, debit: upkeep });
    consomme.sort((x, y) => y.debit - x.debit);
    const pris = consomme.reduce((t, p) => t + p.debit, 0);
    const donne = Math.max(revenu, fabrique.reduce((t, p) => t + p.debit, 0));
    // à sec : le stock est vide et quelque chose le réclame (ou des organes attendent justement cette matière)
    const sec = stock < 1 && (pris > SEUIL || [...organes.arrets.values()].some((l) => l.some((s) => s.includes(nom.toLowerCase()))));
    let etat: EtatProd = solde > SEUIL ? 'monte' : solde < -SEUIL ? 'baisse' : 'stable';
    if (sec) etat = 'sec';
    const tenue = solde < -SEUIL && stock >= 1 ? stock / -solde : null;
    // un minerai brut qui s’épuise sous le digesteur, c’est son travail : pas d’alerte
    const brut = !!DIGEST[id];
    const tete = consomme[0];
    // la cause est nommée quand elle pèse au moins le tiers de ce qui sort du stock ; sinon, ce sont des dépenses sans organe
    const cause = !brut && (etat === 'sec' || etat === 'baisse') && tete && tete.debit >= Math.max(SEUIL, 0.3 * Math.max(pris, -solde)) ? tete : null;
    const attendent = [...organes.arrets.entries()].filter(([, l]) => l.some((x) => x.includes(nom.toLowerCase()))).map(([t]) => ORGANS[t].name.toLowerCase());
    const alerte = !brut && (etat === 'sec' || (etat === 'baisse' && tenue !== null && tenue < TENUE_ALERTE));
    let phrase = '';
    if (!alerte) phrase = '';
    else if (etat === 'sec') {
      if (cause) {
        phrase = nom + ' à 0 : ' + (cause.type === 'metabolisme' ? 'le métabolisme en brûle ' : nomPartie(cause) + (cause.n > 1 ? ' en consomment ' : ' en consomme '))
          + num(cause.debit, 1) + '/s, ' + (donne >= 0.9 * cause.debit ? 'et tout ce qui arrive y passe (' + num(donne, 1) + '/s). ' : (donne > SEUIL ? 'et il n’en arrive que ' + num(donne, 1) + '/s. ' : 'et plus rien n’en arrive. ')) + conseil(id, cause);
      } else if (donne > SEUIL) phrase = nom + ' à 0 : tout ce qui arrive est dépensé aussitôt (' + num(donne, 1) + '/s de revenu). ' + conseil(id, null);
      else phrase = nom + ' à 0 : plus rien n’arrive' + (attendent.length ? ', ' + attendent.join(' et ') + ' attend' + (attendent.length > 1 ? 'ent' : '') + ' d’en avoir' : '') + '. ' + conseil(id, null);
    } else if (etat === 'baisse') {
      const fin = tenue !== null ? ', à sec dans ' + duree(tenue) : '';
      phrase = nom + ' baisse de ' + num(-solde, 1) + '/s' + fin + '. ' + (cause
        ? 'Principal consommateur : ' + nomPartie(cause) + ' (' + neg(cause.debit, 1) + '/s). ' + conseil(id, cause)
        : 'Aucun organe ne l’explique : constructions, munitions ou créatures.');
    }
    phrase = phrase.trim();
    const parts: string[] = [];
    if (revenu > SEUIL) parts.push('revenu +' + num(revenu, 1) + '/s');
    for (const p of fabrique.slice(0, 2)) parts.push(nomPartie(p) + ' +' + num(p.debit, 1) + '/s');
    for (const p of consomme.slice(0, 2)) parts.push(nomPartie(p) + ' ' + neg(p.debit, 1) + '/s');
    if (etat === 'sec') parts.unshift('à sec');
    else if (tenue !== null && tenue < TENUE_URGENTE) parts.unshift('à sec dans ' + duree(tenue));
    const urgent = brut ? 3 : etat === 'sec' ? 0 : etat === 'baisse' ? (tenue !== null && tenue < TENUE_URGENTE ? 1 : 2) : 3;
    out.set(id, { id, stock, solde, revenu, fabrique, consomme, etat, tenue, cause, ordre: urgent * 100 + idx, detail: parts.join(' · '), alerte, phrase });
  });
  return out;
}

/** Que faire, selon la matière et le coupable. */
function conseil(id: ItemId, cause: Partie | null): string {
  if (cause && cause.type === 'metabolisme') return 'Taille les branches inutiles ou récolte plus d’arbres.';
  if (cause && cause.type === 'glande') return 'Baisse le débit de la glande, ou ouvre-lui plus de ' + ITEMS[id].name.toLowerCase() + '.';
  if (cause && cause.type === 'digesteur') return 'Baisse le débit du digesteur, ou récolte plus de minerai.';
  return 'Récolte-en davantage, ou réduis ce qui en consomme.';
}

/** Le diagnostic le plus urgent (baisse ou à sec), ou null quand rien ne baisse. */
export function pireLigne(lignes: Map<ItemId, LigneProd>): LigneProd | null {
  let pire: LigneProd | null = null;
  for (const l of lignes.values()) if (l.alerte && (!pire || l.ordre < pire.ordre)) pire = l;
  return pire;
}

/** Fenêtre du revenu affiché dans la barre du haut, en secondes de jeu. */
export const FENETRE_BARRE = 10;

export interface SoldeBiomasse {
  /** ce qui rentre, par seconde */
  revenu: number;
  /** ce que brûle le cerveau (tentacules, organes, créatures), par seconde */
  metabolisme: number;
  /** ce que les organes de traitement (glandes de synthèse) prennent, par seconde */
  glandes: number;
  /** constructions et autres dépenses ponctuelles : écart mesuré sur 30 s entre le solde réel et le calcul (négatif ou nul) */
  constructions: number;
  /** solde affiché : revenu moins métabolisme moins glandes */
  net: number;
}

/** Solde de biomasse par seconde : la source unique de la barre du haut, du panneau Production et des conseils. */
export function soldeBiomasse(state: GameState, mesure: Mesure, organes: BilanOrganes = bilanOrganes(state)): SoldeBiomasse {
  const metabolisme = state.brain.upkeep || 0;
  const glandes = [...(organes.consomme.get('biomasse')?.values() ?? [])].reduce((t, p) => t + p.debit, 0);
  const revenu = mesure.rate('biomasse', FENETRE_BARRE);
  const net = revenu - metabolisme - glandes;
  const attendu30 = mesure.rate('biomasse', FENETRE_PROD) - metabolisme - glandes;
  const constructions = Math.min(0, mesure.net('biomasse', FENETRE_PROD) - attendu30);
  return { revenu, metabolisme, glandes, constructions, net };
}

/** « +1,2/s » ou « -0,8/s » pour la barre du haut (vide de signe sous le bruit). */
export function texteSolde(net: number): string {
  return (Math.abs(net) < 0.05 ? '' : net > 0 ? '+' : '-') + num(Math.abs(net), 1) + '/s';
}

/** Infobulle de la biomasse : revenu, métabolisme, glandes, constructions, solde. */
export function infobulleBiomasse(b: SoldeBiomasse): string {
  return 'Biomasse. Revenu récent : +' + num(b.revenu, 1) + '/s. Métabolisme : ' + neg(b.metabolisme, 2) + '/s (tentacules, organes et créatures brûlent de la biomasse). '
    + 'Glandes de synthèse : ' + neg(b.glandes, 2) + '/s. '
    + 'Constructions et autres dépenses : ' + (b.constructions < -0.05 ? neg(-b.constructions, 2) + '/s' : '0/s') + ' (déjà dans le stock). '
    + 'Solde : ' + texteSolde(b.net) + (b.net < -0.05 ? ', la réserve baisse.' : '.');
}
