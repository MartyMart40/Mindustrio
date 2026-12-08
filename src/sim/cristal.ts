/**
 * CAVERNE DE CRISTAL (planètes 17, 34...) : ce que la résonance des grappes fait à la partie.
 *
 * La position des grappes vient de la génération (world.ts) ; ici vit l'effet, déterministe et SANS ÉTAT (aucun hasard, rien à
 * sauvegarder : tout se lit sur le tic) :
 *  - une grappe se charge CRISTAL.grappe.charge tics (elle luit de plus en plus), libère un éclat, puis garde un écho de
 *    CRISTAL.grappe.echo tics ; la phase est lue sur le tic et la période propre à chaque grappe, le rendu lit la même ;
 *  - au tic de l'éclat, chaque humain à pied dans le rayon de la grappe perd CRISTAL.grappe.humain pv d'un coup ; la colonie
 *    (organes, tentacules, créatures) n'en souffre pas, les volants non plus.
 * Rien n'est calculé hors caverne de cristal : tickCristal sort tout de suite sur les autres biomes.
 */
import { CRISTAL, HUMANS } from '../content/content';
import { biomeRules } from './scale';
import type { GameState } from './types';
import { grappesDuMorceau } from './world';
import type { Grappe } from './world';

export type PhaseGrappe = 'repos' | 'charge' | 'echo';
export interface EtatGrappe { phase: PhaseGrappe; /** avancement dans la phase, 0 à 1 */ p: number }
const ETAT: EtatGrappe = { phase: 'repos', p: 0 };

/** Vrai au tic exact où la grappe libère son éclat. */
export function eclatAuTic(g: Grappe, tick: number): boolean {
  return (tick + g.decalage) % g.periode === 0;
}

/** État d'une grappe au tic donné. Objet partagé (aucune allocation) : le lire tout de suite. */
export function etatGrappe(g: Grappe, tick: number): EtatGrappe {
  const t = (tick + g.decalage) % g.periode;
  const C = CRISTAL.grappe;
  if (t < C.echo) { ETAT.phase = 'echo'; ETAT.p = t / C.echo; }
  else if (t >= g.periode - C.charge) { ETAT.phase = 'charge'; ETAT.p = (t - (g.periode - C.charge)) / C.charge; }
  else { ETAT.phase = 'repos'; ETAT.p = 0; }
  return ETAT;
}

// ------------------------------------------------------------ grappes chargées
let chargees: { chunks: GameState['chunks']; taille: number; planete: number; seed: number; liste: Grappe[] } | null = null;
/** Grappes des morceaux chargés. */
export function grappesChargees(state: GameState): readonly Grappe[] {
  const c = chargees;
  if (c !== null && c.chunks === state.chunks && c.taille === state.chunks.size && c.planete === state.planet && c.seed === state.seed) return c.liste;
  const liste: Grappe[] = [];
  for (const k of state.chunks.keys()) {
    const v = k.indexOf(',');
    for (const g of grappesDuMorceau(state.seed, state.planet, Number(k.slice(0, v)), Number(k.slice(v + 1)))) liste.push(g);
  }
  chargees = { chunks: state.chunks, taille: state.chunks.size, planete: state.planet, seed: state.seed, liste };
  return liste;
}

// ------------------------------------------------------------ boucle
/** Appelé à chaque tic, après la météo. Sort tout de suite hors d'une caverne de cristal. */
export function tickCristal(state: GameState): void {
  if (biomeRules(state).resonance !== true) return;
  const tick = state.tick;
  const C = CRISTAL.grappe;
  const R2 = C.rayon * C.rayon;
  const grappes = grappesChargees(state);
  for (let i = 0; i < grappes.length; i++) {
    const g = grappes[i];
    if (!eclatAuTic(g, tick)) continue;
    const px = g.x + 0.5, py = g.y + 0.5;
    state.events.push({ type: 'eclatCristal', x: px, y: py });
    for (const h of state.humans.values()) {
      if (h.hp <= 0 || HUMANS[h.type].flying) continue;
      const dx = h.x - px, dy = h.y - py;
      if (dx * dx + dy * dy > R2) continue;
      h.hp -= C.humain;
      if (h.hp <= 0) state.cristalTues = (state.cristalTues ?? 0) + 1; // haut fait : tué par l'éclat (compteur seul)
    }
  }
}
