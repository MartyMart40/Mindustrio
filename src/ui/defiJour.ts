/**
 * Défi du jour, côté stockage local : historique des meilleurs scores par date (localStorage, rien ne
 * quitte l'appareil). Fonctions pures sur un « stock » (localStorage ou un faux dans les tests).
 */
import { BAC_SAVE_KEY } from '../sim/bac';

export const DEFI_HISTORIQUE_KEY = 'voracine.defi.historique.v1';
/** Clé de la sauvegarde de la partie de défi : jamais celle de la partie principale. */
export const DEFI_SAVE_KEY = 'voracine.defi.sauvegarde.v1';
/** Clé de la sauvegarde de la partie principale. */
export const SAVE_PRINCIPALE_KEY = 'voracine.sauvegarde.v1';
/** Clé de la sauvegarde du bac à sable (voir sim/bac.ts) : elle aussi à part. */
export { BAC_SAVE_KEY };
/** Clé où une partie s'écrit : celle du bac à sable, celle du défi pour un défi, sinon la principale. Jamais l'une pour l'autre. */
export const cleDeSauvegarde = (state: { defi?: unknown; bac?: unknown }): string => (state.bac !== undefined ? BAC_SAVE_KEY : state.defi === undefined ? SAVE_PRINCIPALE_KEY : DEFI_SAVE_KEY);

/** Combien de dates on garde au plus. */
const GARDE = 60;

export interface EntreeHistorique { score: number; mod: string }
export type Historique = Record<string, EntreeHistorique>;
export interface Stock { getItem(k: string): string | null; setItem(k: string, v: string): void }

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function stockParDefaut(): Stock | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function lireHistorique(stock: Stock | null = stockParDefaut()): Historique {
  const out: Historique = {};
  if (!stock) return out;
  try {
    const raw = JSON.parse(stock.getItem(DEFI_HISTORIQUE_KEY) || '{}') as Record<string, Partial<EntreeHistorique>>;
    for (const d of Object.keys(raw)) {
      const e = raw[d];
      if (DATE.test(d) && e && typeof e.score === 'number' && Number.isFinite(e.score) && e.score >= 0) out[d] = { score: Math.round(e.score), mod: typeof e.mod === 'string' ? e.mod : '' };
    }
  } catch { /* historique illisible : on repart de zéro */ }
  return out;
}

export function ecrireHistorique(h: Historique, stock: Stock | null = stockParDefaut()): void {
  if (!stock) return;
  const dates = Object.keys(h).sort().slice(-GARDE);
  const out: Historique = {};
  for (const d of dates) out[d] = h[d];
  try { stock.setItem(DEFI_HISTORIQUE_KEY, JSON.stringify(out)); } catch { /* stockage indisponible */ }
}

export interface Enregistrement { hist: Historique; /** vrai si ce score bat le meilleur de ce jour (ou est le premier) */ record: boolean; /** meilleur score de ce jour avant celui-ci */ avant: number | null }

/** Ajoute un score : seul le meilleur de chaque date est gardé. Ne modifie pas `h`. */
export function enregistrerScore(h: Historique, date: string, score: number, mod: string): Enregistrement {
  const avant = h[date] ? h[date].score : null;
  const s = Math.max(0, Math.round(score));
  const record = avant === null || s > avant;
  const hist: Historique = { ...h };
  if (record) hist[date] = { score: s, mod };
  return { hist, record, avant };
}

/** La date `k` jours avant `date` (AAAA-MM-JJ), sans passer par le fuseau (pas de décalage d'heure d'été). */
export function jourAvant(date: string, k: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d - k));
  const p = (n: number): string => (n < 10 ? '0' : '') + n;
  return t.getUTCFullYear() + '-' + p(t.getUTCMonth() + 1) + '-' + p(t.getUTCDate());
}

export interface JourHistorique { date: string; score: number | null; mod: string }
/** Les `n` derniers jours se terminant à `aujourdhui` (inclus), du plus récent au plus ancien. */
export function derniersJours(h: Historique, aujourdhui: string, n = 7): JourHistorique[] {
  const out: JourHistorique[] = [];
  for (let i = 0; i < n; i++) {
    const d = jourAvant(aujourdhui, i);
    out.push({ date: d, score: h[d] ? h[d].score : null, mod: h[d] ? h[d].mod : '' });
  }
  return out;
}

/** Les trois parties séparées : la principale, le défi du jour, le bac à sable. */
export type PartieKind = 'principale' | 'defi' | 'bac';
/** Ce que l accueil montre du defi du jour. `autres` : les autres parties sauvegardees, qu on peut reprendre. */
export interface InfoDefiAccueil {
  date: string; modNom: string; modDesc: string; meilleur: number | null;
  courante: PartieKind;
  autres: { kind: PartieKind; resume: string }[];
}

/** Ce que l ecran de fin de defi montre (score fige, comparaison, historique des 7 derniers jours). */
export interface ResultatDefi {
  date: string; modNom: string;
  score: { total: number; biomasse: number; humains: number; sites: number; stade: number };
  /** ce score est le meilleur de ce jour */
  record: boolean;
  /** meilleur score de ce jour avant celui-ci (null : premier essai) */
  avant: number | null;
  jours: JourHistorique[];
  /** le defi s est arrete a la defaite du cerveau, avant 20 minutes */
  defaite: boolean;
}
