/** Milieu de partie (contenu-01) : adaptations, pulsions, paliers proches, titre. Logique pure, sans DOM. */
import { ADAPTS, ADAPT_RULES, PALIERS } from '../content/content';
import { adaptOffer, adaptPending, pulsionStatus } from '../sim/milieu';
import { paliersStatus } from '../sim/sites';
import type { Cost, GameState } from '../sim/types';
import { costWords } from './widgets';

const mmss = (sec: number): string => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');

/** Pastille Pulsion : null s'il n'y en a pas en cours. court tient en 22 caractères. */
export function pulsionVue(state: GameState): { court: string; long: string; ratio: number } | null {
  const p = pulsionStatus(state);
  if (!p) return null;
  const have = Math.min(p.want, Math.floor(p.have));
  const court = 'Pulsion ' + have + '/' + p.want + ', ' + mmss(p.left);
  const m = Math.floor(p.left / 60), ss = String(p.left % 60).padStart(2, '0');
  const serie = p.mult > 1 ? ', série x' + p.mult.toFixed(1).replace('.', ',') : '';
  const long = p.def.name + ' : ' + p.def.desc + ' Reste ' + m + ' min ' + ss + ' s. Récompense : ' + costWords(p.def.reward as Cost) + serie + '.';
  const ratio = p.want > 0 ? Math.max(0, Math.min(1, p.have / p.want)) : 0;
  return { court, long, ratio };
}

/** Phrase de prix : vide si les adaptations ne grossissent pas les assauts. */
export function prixAdaptation(): string {
  const pct = Math.round(ADAPT_RULES.budgetPer * 100);
  return pct > 0 ? 'Chaque adaptation prise grossit les assauts de ' + pct + ' %.' : '';
}

/** Offre d'adaptation en attente : les deux choix, le nombre en attente, la phrase de prix. null si rien. */
export function adaptVue(state: GameState): { choix: { id: string; name: string; desc: string }[]; attente: number; prix: string } | null {
  const attente = adaptPending(state);
  if (attente <= 0) return null;
  const o = adaptOffer(state.seed, state.planet || 1, state.adapt?.taken.length ?? 0);
  if (!o) return null;
  const choix = o.filter((id) => ADAPTS[id] !== undefined).map((id) => ({ id, name: ADAPTS[id].name, desc: ADAPTS[id].desc }));
  if (choix.length === 0) return null;
  return { choix, attente, prix: prixAdaptation() };
}

/** Noms des adaptations prises sur cette planète. */
export function adaptPrises(state: GameState): { id: string; name: string; desc: string }[] {
  return (state.adapt?.taken ?? []).map((id) => ({ id, name: ADAPTS[id]?.name ?? id, desc: ADAPTS[id]?.desc ?? '' }));
}

/** Les n paliers non acquis les plus proches de leur seuil (rapport have / want décroissant). */
export function paliersProches(state: GameState, n: number): { id: string; name: string; desc: string; have: number; want: number; reward: Cost }[] {
  const out: { id: string; name: string; desc: string; have: number; want: number; reward: Cost; r: number }[] = [];
  for (const p of paliersStatus(state)) {
    if (p.done) continue;
    const def = PALIERS.find((q) => q.id === p.id);
    if (!def) continue;
    const have = Number.isFinite(p.have) ? p.have : 0;
    out.push({ id: def.id, name: def.name, desc: def.desc, have, want: p.want, reward: def.reward, r: Math.min(1, have / Math.max(1, p.want)) });
  }
  out.sort((a, b) => b.r - a.r);
  return out.slice(0, Math.max(0, n)).map(({ r: _r, ...rest }) => rest);
}

/** Titre de la planète, selon le style de jeu. */
export function titreDe(state: GameState): string {
  const sites = state.sites ?? [];
  const sd = sites.filter((q) => q.done).length;
  const scores: [string, number][] = [
    ['Le Fléau', state.stats.humansKilled / 600],
    ['La Toile', state.stats.segmentsGrown / 2500],
    ['Le Dévoreur', state.stats.animalsEaten / 250],
    ["L'Instinct", (state.pulsions?.done ?? 0) / 6],
    ['Le Métamorphe', (state.adapt?.taken.length ?? 0) / 5],
    ['Le Conquérant', sites.length > 0 ? sd / sites.length : 0],
  ];
  let best = scores[0];
  for (const s of scores) if (s[1] > best[1]) best = s;
  return Number.isFinite(best[1]) && best[1] >= 0.5 ? best[0] : 'La Larve';
}
