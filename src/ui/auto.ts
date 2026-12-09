/**
 * Automatisation au doigt : logique et textes purs (sans DOM).
 * Le geste « Fais-le » du guide de défense et la règle « Remplacer seul » s'appuient sur les
 * planificateurs de la simulation, puis envoient des commandes ordinaires.
 */
import { ORGANS } from '../content/content';
import { planCamp, planRebrancher, planRemplacer, planRenfort, planSiege, planSpawner, planUsine } from '../sim/auto';
import type { AutoPlan, PlanRebranche } from '../sim/auto';
import type { Cost, GameState, GrowthPlan, OrganId, Pt } from '../sim/types';
import { nomGisement } from './gisements';
import { DEFENSE, defenseReport } from './defense';
import { economieAdvice } from './economie';
import { besoinSiege } from './conquete';
import { costText } from './pose';
import { coutEntier, tuiles } from './pousse';
import { rouleauManque } from './rouleauGuide';

export type GenreGeste = 'remplacer' | 'renforcer' | 'spawner' | 'usine' | 'siege' | 'camp' | 'rebrancher';
export interface Geste { genre: GenreGeste; plan: AutoPlan; organ?: OrganId; /** manque annoncé par le guide (renforcer) */ manque?: number; /** spawner : le gisement visé et son nom */ cible?: Pt; nomCible?: string; /** camp : le tentacule à pousser vers le camp de siège */ pousse?: { from: Pt; to: Pt; plan: GrowthPlan }; /** rebrancher : les tentacules qui reconnectent les branches coupées */ rebranche?: PlanRebranche; /** le conseil du guide qui a proposé ce geste */ conseil?: string }

/** Le geste que « Fais-le » ferait pour ce conseil, ou null (conseil sans geste, ou rien de payable). */
export function gesteDuGuide(state: GameState, adviceId: string | undefined): Geste | null {
  if (!adviceId || state.gameOver || state.waves.phase === 'assaut') return null;
  let g: Geste | null = null;
  if (adviceId === 'def-remplacer') {
    g = { genre: 'remplacer', plan: planRemplacer(state) };
  } else if (adviceId === 'def-renforcer') {
    const rep = defenseReport(state);
    if (!rep) return null;
    const organ: OrganId = rep.epinesShort > 0 ? 'epine' : 'aiguillon';
    const n = rep.epinesShort > 0 ? rep.epinesShort : rep.aiguillonsShort;
    if (n <= 0) return null;
    g = { genre: 'renforcer', plan: planRenfort(state, organ, n), organ, manque: n };
  } else if (adviceId === 'boss-rouleau-prepare') {
    // la consigne du Rouleau-forge : « Fais-le » pose les épines manquantes (les parois se posent à la main, le bouton Voir montre où)
    const n = rouleauManque(state).epines;
    if (n <= 0) return null;
    g = { genre: 'renforcer', plan: planRenfort(state, 'epine', n), organ: 'epine', manque: n };
  } else if (adviceId === 'def-rebrancher') {
    const rb = planRebrancher(state, { segMin: DEFENSE.cutMin });
    if (rb.pousses.length === 0) return null;
    return { genre: 'rebrancher', plan: { poses: [], cout: rb.cout, valides: rb.pousses.length }, rebranche: rb, conseil: adviceId };
  } else if (adviceId.startsWith('siege-')) {
    const b = besoinSiege(state);
    if (!b || b.id !== adviceId) return null;
    const c = b.etat.cible;
    if (b.id === 'siege-route') {
      const pc = planCamp(state, c);
      if (!pc || !pc.plan.ok) return null;
      return { genre: 'camp', plan: { poses: [], cout: {}, valides: 1 }, pousse: pc, cible: pc.to, nomCible: c.de, conseil: adviceId };
    }
    if (!b.organ) return null;
    g = { genre: 'siege', plan: planSiege(state, c, b.organ, b.n), organ: b.organ, manque: b.n, nomCible: c.de };
  } else if (adviceId === 'eco-glande' || adviceId === 'eco-digesteur') {
    const adv = economieAdvice(state);
    if (!adv || adv.id !== adviceId || !adv.poses) return null;
    const organ: OrganId = adviceId === 'eco-glande' ? 'glande' : 'digesteur';
    g = { genre: 'usine', plan: planUsine(state, organ, adv.poses), organ, manque: adv.poses };
  }
  if (!g || g.plan.poses.length === 0) return null;
  g.conseil = adviceId;
  return g;
}

/** Suggestion en un toucher : un spawner de tapis au bord du tapis pour un gisement qui en est hors. Jamais posé seul. */
export function gesteSpawner(state: GameState, cible: Pt, kind: number): Geste | null {
  if (state.gameOver || state.waves.phase === 'assaut') return null;
  const plan = planSpawner(state, cible);
  if (plan.poses.length === 0) return null;
  return { genre: 'spawner', plan, organ: 'spawner', cible, nomCible: nomGisement(kind) };
}
export const LIBELLE_POUSSER_PLUTOT = 'Pousser';

function nomOrgane(organ: OrganId, n: number): string {
  const nom = ORGANS[organ].name.toLowerCase();
  if (n <= 1) return nom;
  // « glande de synthèse » : le pluriel porte sur le premier mot
  const i = nom.indexOf(' de ');
  return i > 0 ? nom.slice(0, i) + 's' + nom.slice(i) : nom + 's';
}

function compte(g: Geste, n: number): string {
  if (g.genre === 'remplacer') return n + (n > 1 ? ' organes' : ' organe');
  if (g.genre === 'spawner') return 'Spawner de tapis';
  return n + ' ' + nomOrgane(g.organ as OrganId, n);
}

/** Texte de la barre de confirmation. */
export function texteGeste(g: Geste): { text: string; ok: boolean; action: string } {
  const n = g.plan.poses.length;
  const cout = costText(g.plan.cout);
  let text: string;
  let partiel = '';
  if (g.genre === 'spawner') {
    return { text: 'Spawner de tapis près de ' + (g.nomCible || 'ce gisement').toLowerCase() + ' : ' + cout, ok: true, action: 'Poser' };
  }
  if (g.genre === 'camp' && g.pousse) {
    return { text: 'Tentacule vers le camp de siège ' + (g.nomCible || 'de la cible') + ' : ' + tuiles(g.pousse.plan.path.length) + ', ' + coutEntier(g.pousse.plan) + ' de biomasse', ok: true, action: 'Pousser' };
  }
  if (g.genre === 'rebrancher' && g.rebranche) {
    const r = g.rebranche, k = r.pousses.length;
    let seg = 0, org = 0;
    for (const p of r.pousses) { seg += p.coupure.segments.length; org += p.coupure.organes; }
    const tot = r.coupures;
    return {
      text: 'Rebrancher ' + k + (k > 1 ? ' branches coupées' : ' branche coupée') + (k < tot ? ' sur ' + tot : '') + ' (' + seg + (seg > 1 ? ' segments' : ' segment') + (org ? ', ' + org + (org > 1 ? ' organes' : ' organe') : '') + ') : ' + costText(r.cout),
      ok: true, action: 'Pousser',
    };
  }
  if (g.genre === 'siege') {
    text = compte(g, n) + ' au camp de siège ' + (g.nomCible || 'de la cible') + ' : ' + cout;
    const m = g.manque ?? n;
    if (n < m) partiel = ' (' + n + ' sur ' + m + ')';
  } else if (g.genre === 'remplacer') {
    text = 'Remplacer ' + compte(g, n) + ' : ' + cout;
    if (n < g.plan.valides) partiel = ' (' + n + ' sur ' + g.plan.valides + ')';
  } else if (g.genre === 'usine') {
    text = compte(g, n) + ' près du cerveau : ' + cout;
    const m = g.manque ?? n;
    if (n < m) partiel = ' (' + n + ' sur ' + m + ')';
  } else {
    text = compte(g, n) + ' sur la route : ' + cout;
    const m = g.manque ?? n;
    if (n < m) partiel = ' (' + n + ' sur ' + m + ')';
  }
  return { text: text + partiel, ok: true, action: 'Poser' };
}

/** Message après le geste (n = poses réussies). */
export function bilanGeste(g: Geste, n: number): string {
  if (n <= 0) return 'Rien n’a pu être posé.';
  if (g.genre === 'spawner') return 'Spawner posé : le tapis va s’étendre vers le gisement.';
  if (g.genre === 'remplacer') return n + (n > 1 ? ' organes remplacés.' : ' organe remplacé.');
  if (g.genre === 'rebrancher') return n + (n > 1 ? ' branches rebranchées : elles vont revivre.' : ' branche rebranchée : elle va revivre.');
  if (g.genre === 'camp') return 'Tentacule lancé vers le camp de siège.';
  if (g.genre === 'siege') return n + ' ' + nomOrgane(g.organ as OrganId, n) + (n > 1 ? ' posées' : ' posée') + ' au camp de siège.';
  if (g.genre === 'usine') return n + ' ' + nomOrgane(g.organ as OrganId, n) + ' ' + (g.organ === 'glande' ? 'posée' : 'posé') + (n > 1 ? 's' : '') + ' près du cerveau.';
  return n + ' ' + nomOrgane(g.organ as OrganId, n) + (n > 1 ? ' posées' : ' posée') + ' sur la route.';
}

/** Message de la règle automatique. */
export function messageRegle(n: number, cout: Cost): string {
  return 'Remplacé seul : ' + n + (n > 1 ? ' organes, ' : ' organe, ') + costText(cout) + '.';
}
