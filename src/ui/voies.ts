/**
 * Voies d'évolution : le choix exclusif d'un stade (une paire d'options, on n'en prend qu'une).
 * Logique pure : l'état vient de voies(state) côté simulation, ce module y ajoute les noms,
 * les descriptions et la raison d'une option fermée.
 */
import { EVOLUTIONS, STAGE_NAMES } from '../content/content';
import type { EvolutionDef } from '../content/content';
import { voies } from '../sim/evolution';
import type { VoieEtat } from '../sim/evolution';
import type { GameState } from '../sim/types';

const BY_ID = new Map<string, EvolutionDef>(EVOLUTIONS.map((e) => [e.id, e]));

export interface VoieOption { id: string; name: string; desc: string; etat: VoieEtat; raison?: string }
export interface VoieGroupe {
  voie: string;
  /** stade qui ouvre le choix */
  stade: number;
  /** « Stade Racine : Ronces ou Mycose » */
  titre: string;
  options: VoieOption[];
  /** nom de l'option prise, s'il y en a une */
  choisie?: string;
  /** une phrase sur l'état du choix */
  note: string;
}

/** Raison d'une option fermée : « Incompatible avec : Ronces. » (même phrase que la simulation). */
export function raisonExclue(state: GameState, id: string): string {
  const def = BY_ID.get(id);
  const pris = (def?.excludes ?? []).filter((x) => state.evo.done.includes(x)).map((x) => BY_ID.get(x)?.name ?? x);
  return 'Incompatible avec : ' + (pris.length ? pris.join(', ') : 'l’autre voie') + '.';
}

/** Les paires de voies, dans l'ordre du contenu, avec l'état de chaque option. */
export function voiesVue(state: GameState): VoieGroupe[] {
  return voies(state).map((p) => {
    const options: VoieOption[] = p.options.map((o) => {
      const def = BY_ID.get(o.id);
      return {
        id: o.id, name: def?.name ?? o.id, desc: def?.desc ?? '', etat: o.etat,
        raison: o.etat === 'exclue' ? raisonExclue(state, o.id) : undefined,
      };
    });
    const stade = BY_ID.get(p.options[0]?.id ?? '')?.stage ?? 0;
    const prise = options.find((o) => o.etat === 'prise');
    return {
      voie: p.voie, stade,
      titre: 'Stade ' + (STAGE_NAMES[stade] ?? stade) + ' : ' + options.map((o) => o.name).join(' ou '),
      options, choisie: prise?.name,
      note: prise ? 'Tu as pris ' + prise.name + ' : l’autre voie est fermée sur cette planète.' : 'Un seul choix. Il ferme l’autre voie sur cette planète.',
    };
  });
}

/** La structure des voies sans état de partie : clé, titre et options (pour construire le DOM une fois). */
export function voiesStatiques(): { voie: string; titre: string; stade: number; ids: string[] }[] {
  const out: { voie: string; titre: string; stade: number; ids: string[] }[] = [];
  for (const e of EVOLUTIONS) {
    if (e.voie === undefined) continue;
    let g = out.find((x) => x.voie === e.voie);
    if (g === undefined) { g = { voie: e.voie, titre: '', stade: e.stage, ids: [] }; out.push(g); }
    g.ids.push(e.id);
  }
  for (const g of out) g.titre = 'Stade ' + (STAGE_NAMES[g.stade] ?? g.stade) + ' : ' + g.ids.map((id) => BY_ID.get(id)?.name ?? id).join(' ou ');
  return out;
}

/** Les voies (id d'évolution) : utile pour les écarter des colonnes ordinaires. */
export const VOIE_IDS: ReadonlySet<string> = new Set(EVOLUTIONS.filter((e) => e.voie !== undefined).map((e) => e.id));
