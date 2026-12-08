/**
 * Bulles de découverte : la première fois que le joueur rencontre une nouveauté, une courte explication (une ou deux phrases)
 * s'affiche une seule fois, avec un bouton « Codex » qui ouvre la fiche. Elles passent par le même canal que les conseils
 * (notification patiente avec bouton d'action, voir Hud.toast). Logique pure : la mémoire est dans localStorage, par joueur
 * et non par partie ; la simulation n'est que lue.
 */
import { estNuit } from '../sim/noctule';
import type { GameState } from '../sim/types';
import { ficheDe } from './bestiaire';
import { tutorialActive } from './objectives';

export const BULLES_KEY = 'voracine.bulles.v1';
/** Écart minimal entre deux bulles (ms, temps réel) : les autres attendent dans la file. */
export const BULLE_ECART_MS = 20000;
/** Au plus autant de bulles en attente ; au-delà, la nouveauté se représentera plus tard. */
export const BULLE_FILE_MAX = 8;

export type BulleId = 'brouilleur' | 'fusee' | 'eclipse' | 'noctules' | 'lanceflammes' | 'nuage' | 'cristaux' | 'fanal';

export interface DefBulle {
  id: BulleId;
  texte: string;
  /** sélecteur de l'entrée du Codex à ouvrir (data-bestiaire, data-organ ou data-cx) */
  cible: string;
}

const fiche = (type: 'creature' | 'humain', id: string): string => '[data-bestiaire="' + ficheDe(type, id) + '"]';

export const BULLES: Record<BulleId, DefBulle> = {
  brouilleur: { id: 'brouilleur', texte: 'Un Brouilleur brouille tes drapeaux et tes postures. Abats-le en premier.', cible: fiche('humain', 'brouilleur') },
  fusee: { id: 'fusee', texte: 'Cette fusée éclairante éblouit tes noctules. Éloigne-les de sa lueur.', cible: fiche('humain', 'lancefilets') },
  eclipse: { id: 'eclipse', texte: 'Une éclipse arrive : c’est la nuit en plein jour, tes noctules chassent.', cible: '[data-cx="eclipse"]' },
  noctules: { id: 'noctules', texte: 'La nuit, tes noctules chassent, surtout hors de la lumière.', cible: fiche('creature', 'noctule') },
  lanceflammes: { id: 'lanceflammes', texte: 'Un Lance-flammes brûle les créatures serrées. Disperse ta meute.', cible: fiche('humain', 'lanceflammes') },
  nuage: { id: 'nuage', texte: 'Un nuage toxique blesse les humains à pied, pas ta colonie. Attire-les dedans.', cible: '[data-cx="gaz"]' },
  cristaux: { id: 'cristaux', texte: 'Ces cristaux résonnent et blessent les humains à pied autour. Attire-les près d’eux.', cible: '[data-cx="cristal"]' },
  fanal: { id: 'fanal', texte: 'Le Fanal n’agit que la nuit : il attire alors les humains loin de tes organes.', cible: '[data-organ="fanal"]' },
};

/** Ce dont la mémoire a besoin du stockage (localStorage, ou un faux dans les tests). */
export interface StockageBulles {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}

function stockageDefaut(): StockageBulles | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Pourquoi une bulle ne doit pas s'afficher maintenant. */
export interface ContexteBulle {
  /** tutoriel du stade 1 en cours */
  tutoriel: boolean;
  /** récapitulatif de planète, écran de fin ou partie perdue */
  recap: boolean;
  /** cinématique (chute, essaimage, conquête) */
  cinematique: boolean;
  /** un panneau plein est ouvert (Codex, menu, journal…) */
  panneau: boolean;
}

export function bloquee(c: ContexteBulle): boolean { return c.tutoriel || c.recap || c.cinematique || c.panneau; }

/** Une bulle confiée à l'interface qui n'est pas encore affichée (file des notifications) est rendue après ce délai (ms). */
export const BULLE_ATTENTE_MAX_MS = 40000;

/** Une bulle retirée de l'écran avant ce temps de lecture (ms), par un message plus pressant, n'a pas été lue : elle reviendra. */
export const BULLE_LECTURE_MIN_MS = 8000;

/**
 * Les bulles déjà montrées (mémoire du joueur) et la file de celles qui attendent leur tour.
 * Une bulle n'est notée vue qu'une fois réellement à l'écran (`confirmer`) : si l'interface la perd (file des
 * notifications pleine, message trop vieux), elle est rendue (`suivante` la reprend) et reviendra.
 */
export class Bulles {
  private vues = new Set<BulleId>();
  private file: BulleId[] = [];
  private dernier = -Infinity;
  private vol: { id: BulleId; depuis: number } | null = null;
  private lecture: { id: BulleId; depuis: number } | null = null;

  constructor(private st: StockageBulles | null = stockageDefaut(), private ecart = BULLE_ECART_MS) {
    if (!st) return;
    try {
      const raw = st.getItem(BULLES_KEY);
      const o = raw ? JSON.parse(raw) as unknown : null;
      if (Array.isArray(o)) for (const k of o) if (typeof k === 'string' && k in BULLES) this.vues.add(k as BulleId);
    } catch { /* mémoire illisible : on repart vide */ }
  }

  a(id: BulleId): boolean { return this.vues.has(id); }
  enAttente(): readonly BulleId[] { return this.file; }
  /** La bulle confiée à l'interface et pas encore confirmée à l'écran. */
  enCours(): BulleId | null { return this.vol ? this.vol.id : null; }

  /** La bulle affichée dont on surveille encore la lecture. */
  enLecture(): BulleId | null { return this.lecture ? this.lecture.id : null; }

  /** Une nouveauté vient d'être vue : elle prend sa place dans la file, sauf si elle a déjà été montrée ou attend déjà. */
  signaler(id: BulleId): void {
    if (this.vues.has(id) || this.file.includes(id) || (this.vol !== null && this.vol.id === id) || this.file.length >= BULLE_FILE_MAX) return;
    this.file.push(id);
  }

  /** La bulle à montrer maintenant, ou null : rien en attente, trop tôt, contexte bloquant, ou une bulle encore en route. `now` en ms. */
  suivante(now: number, ctx: ContexteBulle): DefBulle | null {
    if (this.vol !== null) {
      if (now - this.vol.depuis < BULLE_ATTENTE_MAX_MS) return null;
      this.file.unshift(this.vol.id); this.vol = null; // perdue en route : elle reviendra
    }
    if (this.file.length === 0 || bloquee(ctx) || now - this.dernier < this.ecart) return null;
    const id = this.file.shift() as BulleId;
    this.vol = { id, depuis: now };
    return BULLES[id];
  }

  /** La bulle confiée est à l'écran : elle est notée vue pour toujours, et l'écart de 20 s part de maintenant. */
  confirmer(now: number): void {
    if (this.vol === null) return;
    this.vues.add(this.vol.id);
    this.dernier = now;
    this.lecture = { id: this.vol.id, depuis: now };
    this.vol = null;
    this.ecrire();
  }

  /** Le joueur a agi sur la bulle (bouton « Codex ») : elle est lue, quoi qu'il arrive ensuite. */
  lue(): void { this.lecture = null; }

  /** Surveille la bulle affichée : chassée de l'écran avant le temps de lecture, elle est rendue (pas lue, donc pas vue). */
  surveiller(now: number, affichee: boolean): void {
    const l = this.lecture;
    if (l === null) return;
    if (affichee) { if (now - l.depuis >= BULLE_LECTURE_MIN_MS) this.lecture = null; return; }
    this.lecture = null;
    if (now - l.depuis >= BULLE_LECTURE_MIN_MS) return;
    this.vues.delete(l.id);
    this.file.unshift(l.id);
    this.ecrire();
  }

  /** « Revoir les conseils » : oublie ce qui a été vu et vide la file. */
  reinitialiser(): void {
    this.vues.clear(); this.file = []; this.dernier = -Infinity; this.vol = null; this.lecture = null;
    if (!this.st) return;
    try { if (this.st.removeItem) this.st.removeItem(BULLES_KEY); else this.st.setItem(BULLES_KEY, '[]'); } catch { /* rien */ }
  }

  private ecrire(): void {
    if (!this.st) return;
    try { this.st.setItem(BULLES_KEY, JSON.stringify(Array.from(this.vues))); } catch { /* stockage indisponible : la mémoire de la session suffit */ }
  }
}

/** Le contexte du moment : lecture seule de l'état de jeu. */
export function contexteBulle(state: GameState, o: { recap: boolean; cinematique: boolean; panneau: boolean }): ContexteBulle {
  return { tutoriel: state.evo.stage < 2 && tutorialActive(state), recap: o.recap || state.gameOver, cinematique: o.cinematique, panneau: o.panneau };
}

/** Les nouveautés visibles dans l'état (lecture seule). `enVue` : vrai si la tuile est à l'écran. */
export function nouveautesVues(state: GameState, enVue: (x: number, y: number) => boolean): BulleId[] {
  const out: BulleId[] = [];
  for (const hu of state.humans.values()) {
    if (hu.hp <= 0 || !enVue(hu.x, hu.y)) continue;
    if (hu.type === 'brouilleur' && !out.includes('brouilleur')) out.push('brouilleur');
    else if (hu.type === 'lanceflammes' && !out.includes('lanceflammes')) out.push('lanceflammes');
  }
  if (state.fusees !== undefined) for (const f of state.fusees) if (enVue(f.x, f.y)) { out.push('fusee'); break; }
  if (state.eclipse !== undefined && (state.eclipse.phase === 1 || state.eclipse.phase === 2)) out.push('eclipse');
  let noctule = false;
  for (const c of state.creatures.values()) if (c.type === 'noctule' && c.hp > 0) { noctule = true; break; }
  if (noctule && estNuit(state)) out.push('noctules');
  for (const o of state.organs.values()) if (o.type === 'fanal') { out.push('fanal'); break; }
  return out;
}
