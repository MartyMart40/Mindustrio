/**
 * DÉFI DU JOUR : graine et modificateur tirés de la date locale (jamais de Math.random), score de
 * 20 minutes de jeu. Fichier léger : les systèmes (waves, organs, combat, scale) n'y lisent que
 * defiMult et reglesDefi, qui rendent 1 / les règles inchangées hors défi.
 */
import type { BiomeRules } from '../content/content';
import { TPS } from './types';
import type { DefiScore, GameState } from './types';

/** Durée du défi : 20 minutes de jeu. */
export const DEFI_TICKS = 20 * 60 * TPS;

export type DefiMult = 'calm' | 'organHp' | 'hatchCost' | 'vision';

export interface DefiMod {
  id: string; nom: string; desc: string;
  /** règles de biome ajoutées (remplacent celles du biome pour les champs donnés) */
  regles?: Partial<BiomeRules>;
  /** multiplicateurs lus par la simulation */
  calm?: number; organHp?: number; hatchCost?: number; vision?: number;
  /** nuit permanente : lue par l'affichage seulement */
  nuit?: boolean;
}

export const DEFI_MODS: DefiMod[] = [
  { id: 'presses', nom: 'Humains pressés', desc: 'Les répits entre deux assauts sont 30 % plus courts : les assauts sont plus fréquents.', calm: 0.7 },
  { id: 'riche', nom: 'Terre riche', desc: 'Les gisements rendent le double de minerai.', regles: { oreYield: 2 } },
  { id: 'nuit', nom: 'Nuit éternelle', desc: 'Il fait nuit en permanence, et les humains voient 30 % moins loin.', vision: 0.7, nuit: true },
  { id: 'fragile', nom: 'Colonie fragile', desc: 'Tes organes ont 40 % de vie en moins.', organHp: 0.6 },
  { id: 'essaims', nom: 'Essaims', desc: 'Les éclosions des couveuses coûtent moitié moins de biomasse.', hatchCost: 0.5 },
  { id: 'seve', nom: 'Sève vive', desc: 'Tes tentacules poussent 40 % plus vite.', regles: { growth: 1.4 } },
  { id: 'faune', nom: 'Garde-manger', desc: 'La faune est trois fois plus nombreuse : de la biomasse partout.', regles: { fauna: 3 } },
];

/** Multiplicateur de répit du modificateur `mod` (premier répit d'une partie qui naît). */
export const defiCalm = (mod: string): number => modParId(mod)?.calm ?? 1;

/** Hachage FNV-1a d'un texte, entier non signé 32 bits. */
export function hashTexte(t: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Date locale AAAA-MM-JJ. */
export function dateLocale(d: Date = new Date()): string {
  const p = (n: number): string => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/** Graine du jour : entier strictement positif, stable pour une date. */
export function graineDuJour(date: string): number {
  return (hashTexte('voracine:graine:' + date) & 0x7fffffff) || 1;
}

/** Modificateur du jour, stable pour une date. */
export function modDuJour(date: string): DefiMod {
  return DEFI_MODS[hashTexte('voracine:mod:' + date) % DEFI_MODS.length];
}

export const modParId = (id: string): DefiMod | undefined => DEFI_MODS.find((m) => m.id === id);

const NEUTRE: DefiMod = { id: '', nom: '', desc: '' };
/** Modificateur de la partie en cours (neutre hors défi). */
export function modDe(state: GameState): DefiMod {
  return state.defi === undefined ? NEUTRE : modParId(state.defi.mod) ?? NEUTRE;
}

/** Multiplicateur du modificateur du jour (1 hors défi). */
export function defiMult(state: GameState, key: DefiMult): number {
  if (state.defi === undefined) return 1;
  return modDe(state)[key] ?? 1;
}

const memo = new WeakMap<BiomeRules, Map<string, BiomeRules>>();
/** Règles du biome avec celles du modificateur par-dessus (l'objet de base lui-même hors défi). */
export function reglesDefi(state: GameState, base: BiomeRules): BiomeRules {
  if (state.defi === undefined) return base;
  const m = modDe(state);
  if (m.regles === undefined) return base;
  let par = memo.get(base);
  if (par === undefined) { par = new Map(); memo.set(base, par); }
  let r = par.get(m.id);
  if (r === undefined) { r = { ...base, ...m.regles }; par.set(m.id, r); }
  return r;
}

/** Score calculé sur les statistiques actuelles : biomasse absorbée + humains tués x10 + sites conquis x500 + (stade - 1) x1000. */
export function calculerScore(state: GameState): DefiScore {
  const biomasse = Math.floor(state.stats.absorbed.biomasse || 0);
  const humains = state.stats.humansKilled * 10;
  let n = 0;
  for (const s of state.sites ?? []) if (s.done && s.kind !== 'fossile') n++;
  const sites = n * 500;
  const stade = Math.max(0, state.evo.stage - 1) * 1000;
  return { total: biomasse + humains + sites + stade, biomasse, humains, sites, stade };
}

/** Score à afficher : figé une fois le défi terminé. */
export function scoreDe(state: GameState): DefiScore {
  return state.defi?.fin ?? calculerScore(state);
}

/** Temps de jeu restant avant la fin du défi, en tics (0 une fois fini). */
export function resteDefi(state: GameState): number {
  return state.defi === undefined || state.defi.fin !== undefined ? 0 : Math.max(0, DEFI_TICKS - state.tick);
}

/** Fige le score (une seule fois). */
export function terminerDefi(state: GameState): void {
  const d = state.defi;
  if (d === undefined || d.fin !== undefined) return;
  d.fin = { ...calculerScore(state), tick: state.tick };
}

/** Appelée à chaque tic : fige le score à 20 minutes. */
export function tickDefi(state: GameState): void {
  if (state.defi !== undefined && state.defi.fin === undefined && state.tick >= DEFI_TICKS) terminerDefi(state);
}

/** Nombre avec espaces de milliers (« 48 210 »). */
export function nombreEspaces(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Texte à partager, sans émoji : « Voracine, défi du 2026-12-06 (Terre riche) : 48 210 points ». */
export function texteDePartage(date: string, modNom: string, total: number): string {
  return 'Voracine, défi du ' + date + ' (' + modNom + ') : ' + nombreEspaces(total) + ' points';
}
