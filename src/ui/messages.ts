/**
 * Messages calmes : niveaux, budget de notifications, regroupement et journal.
 * Logique pure, sans DOM : le HUD s'en sert pour décider où va chaque message.
 * Principe : au téléphone, un seul message à la fois, peu souvent, et tout le reste
 * est rangé dans un journal que le joueur ouvre quand il veut.
 */

export type Level = 'critique' | 'geste' | 'combat' | 'info';
export type Kind = 'info' | 'bad' | 'good';

/** Les quatre niveaux, du plus pressant au plus discret. */
export const LEVELS: Level[] = ['critique', 'geste', 'combat', 'info'];

/** Notifications visibles en même temps : téléphone. */
export const TOAST_MAX_PHONE = 1;
/** Notifications visibles en même temps : ordinateur. */
export const TOAST_MAX_DESKTOP = 3;
/** Notifications de niveau info par minute (fenêtre glissante, temps réel). */
export const BUDGET_PER_MIN = 4;
/** Budget par minute quand le joueur choisit « Tous » dans Confort. */
export const BUDGET_PER_MIN_ALL = 12;
/** Écart minimal entre deux notifications info (ms). */
export const MIN_GAP_MS = 2500;
/** Écart minimal entre deux notifications d'objectif accompli (ms) : à vitesse x4 les objectifs s'enchaînent, le reste va au journal. */
export const OBJECTIF_GAP_MS = 20000;
/** Durée d'une notification : base, par caractère, bornes (ms). */
export const LIFE_BASE_MS = 3500;
export const LIFE_PER_CHAR_MS = 55;
export const LIFE_MIN_MS = 4500;
export const LIFE_MAX_MS = 9000;
/** Fenêtre de regroupement d'un même groupe (ms). */
export const GROUP_WINDOW_MS = 20000;
/** Nombre d'entrées gardées dans le journal. */
export const JOURNAL_MAX = 80;
/** Fenêtre glissante du budget (ms). */
const BUDGET_WINDOW_MS = 60000;
/** Longueur au-delà de laquelle un texte de notification est trop long (pour les tests de textes). */
export const TOAST_TEXT_MAX = 60;

/** Groupe de l'événement `annule` (« annule:pousse », « annule:organe », « annule:segments ») : niveau info, mais jamais écarté par le budget. */
export const GROUPE_ANNULE = 'annule';

/** Niveau de chaque groupe. Un groupe « a:b » prend le niveau de « a » ; « epuise* » est de niveau combat. */
export const GROUP_LEVEL: Record<string, Level> = {
  cerveau: 'critique', debarque: 'critique', preavis: 'critique', poche: 'critique', quota: 'critique',
  rame: 'critique', conquise: 'critique', mega: 'critique', boss: 'critique', forteresse: 'critique', bilan: 'critique', planete: 'critique',
  cmd: 'geste', depart: 'geste', 'depart-refus': 'geste', retire: 'geste', outil: 'geste', but: 'geste',
  route: 'geste', voir: 'geste', jonction: 'geste', import: 'geste',
  coupe: 'combat', perte: 'combat', 'jonction-ratee': 'combat', 'jonction-ok': 'combat',
  'garnison-vide': 'combat', represailles: 'combat', riposte: 'combat', convoi: 'combat',
  // sim-08 : la météo a son badge dans le bandeau, ses messages restent au journal (ou en info avec « Tous »)
  meteo: 'combat',
  palier: 'info', adapt: 'info', pulsion: 'info', heritage: 'info', 'site-capture': 'info', ichor: 'info', surregime: 'info', stade: 'info', evolution: 'info',
  avantposte: 'info', conseil: 'info', objectif: 'info', annule: 'info',
  // automatisation au doigt : un geste voulu, et le message groupé de la règle
  geste: 'geste', 'consigne-tous': 'geste', 'auto-remplace': 'info',
};

/** Niveau d'un message : table des groupes, sinon un refus est une réponse à un geste, le reste est une info. */
export function levelOf(group: string | undefined, kind: Kind): Level {
  if (group) {
    const l = GROUP_LEVEL[group];
    if (l) return l;
    const i = group.indexOf(':');
    if (i > 0) { const p = GROUP_LEVEL[group.slice(0, i)]; if (p) return p; }
    if (group.startsWith('epuise')) return 'combat';
  }
  return kind === 'bad' ? 'geste' : 'info';
}

/** Durée d'affichage d'un message selon sa longueur. */
export function messageLife(length: number): number {
  const v = LIFE_BASE_MS + LIFE_PER_CHAR_MS * length;
  return Math.min(LIFE_MAX_MS, Math.max(LIFE_MIN_MS, v));
}

/** Bilan court de fin d'assaut (une notification critique), par exemple « Assaut 21 repoussé : 14 coupures, 2 organes perdus ». */
export function waveShort(number: number, t: { organs: number; cuts: number }): string {
  const parts: string[] = [];
  if (t.cuts) parts.push(t.cuts + (t.cuts > 1 ? ' coupures' : ' coupure'));
  if (t.organs) parts.push(t.organs + (t.organs > 1 ? ' organes perdus' : ' organe perdu'));
  return 'Assaut ' + number + ' repoussé' + (parts.length ? ' : ' + parts.join(', ') : ' sans perte');
}

// ---------------------------------------------------------------- routage des notifications

export interface RouteCtx {
  phone: boolean;
  /** la bannière d'assaut est affichée */
  banner: boolean;
  /** notifications actuellement visibles */
  visible: number;
  /** une notification de ce groupe est encore affichée (regroupement possible) */
  live: (group: string) => boolean;
  /** « essentiels » (défaut) ou « tous » */
  mode: string;
}

export type Route =
  | { to: 'journal' }
  | { to: 'defer' }
  | { to: 'toast'; merge: false }
  | { to: 'toast'; merge: true; n: number; firstAt: number };

interface Shown { firstAt: number; at: number; n: number }

/** Décide où va un message de niveau critique, combat ou info (les gestes ne passent pas ici). */
export class Router {
  private stamps: number[] = [];
  private lastInfo = -Infinity;
  private lastObjectif = -Infinity;
  private shown = new Map<string, Shown>();

  reset(): void { this.stamps = []; this.lastInfo = -Infinity; this.lastObjectif = -Infinity; this.shown.clear(); }

  /** Oublie un groupe (message retiré). */
  forget(group: string): void { this.shown.delete(group); }

  decide(level: Level, group: string | undefined, now: number, ctx: RouteCtx): Route {
    const all = ctx.mode === 'tous';
    let eff: Level = level;
    if (level === 'combat') {
      if (!all) return { to: 'journal' };
      eff = 'info';
    }
    // même groupe encore affiché : mise à jour sur place, sans animation ni durée prolongée
    if (group) {
      const s = this.shown.get(group);
      if (s && now - s.at < GROUP_WINDOW_MS && ctx.live(group)) {
        s.n++; s.at = now;
        return { to: 'toast', merge: true, n: s.n, firstAt: s.firstAt };
      }
    }
    // droit à l'erreur : la réponse directe à un « Annuler » du joueur, hors budget (sinon le geste resterait muet)
    if (group !== undefined && (group === GROUPE_ANNULE || group.startsWith(GROUPE_ANNULE + ':'))) {
      if (ctx.phone && ctx.banner) return { to: 'journal' };
      this.shown.set(group, { firstAt: now, at: now, n: 1 });
      return { to: 'toast', merge: false };
    }
    if (eff === 'critique') {
      if (ctx.phone && ctx.banner) return { to: 'defer' };
      if (group) this.shown.set(group, { firstAt: now, at: now, n: 1 });
      return { to: 'toast', merge: false };
    }
    // info : budget par minute, écart minimal, une seule à la fois au téléphone
    const budget = all ? BUDGET_PER_MIN_ALL : BUDGET_PER_MIN;
    this.stamps = this.stamps.filter((t) => now - t < BUDGET_WINDOW_MS);
    if (this.stamps.length >= budget) return { to: 'journal' };
    const objectif = group !== undefined && group.startsWith('objectif');
    if (objectif && now - this.lastObjectif < OBJECTIF_GAP_MS) return { to: 'journal' };
    if (now - this.lastInfo < MIN_GAP_MS) return { to: 'journal' };
    if (ctx.phone && (ctx.banner || ctx.visible >= TOAST_MAX_PHONE)) return { to: 'journal' };
    this.stamps.push(now);
    this.lastInfo = now;
    if (objectif) this.lastObjectif = now;
    if (group) this.shown.set(group, { firstAt: now, at: now, n: 1 });
    return { to: 'toast', merge: false };
  }

  /** Une notification différée vient d'être affichée. */
  noteShown(group: string | undefined, now: number): void {
    if (group) this.shown.set(group, { firstAt: now, at: now, n: 1 });
  }
}

// ---------------------------------------------------------------- journal

export interface JournalEntry {
  id: number;
  level: Level;
  kind: Kind;
  text: string;
  group?: string;
  n: number;
  goto?: { x: number; y: number };
  /** tic de jeu de la dernière occurrence */
  tick: number;
  /** instant réel de la dernière occurrence (ms) */
  at: number;
  /** portée du regroupement des messages de combat (un assaut) */
  scope: string;
  read: boolean;
}

export interface JournalInput {
  text: string; level: Level; kind: Kind; group?: string; goto?: { x: number; y: number }; tick: number; scope: string;
}

export type JournalFilter = 'tout' | 'pertes' | 'bonnes';

/** Les dernières entrées, la plus récente en premier. */
export class Journal {
  entries: JournalEntry[] = [];
  private nextId = 1;

  clear(): void { this.entries = []; }

  /** Ajoute un message, ou met à jour l'entrée du même groupe. Renvoie l'entrée. */
  add(m: JournalInput, now: number): JournalEntry {
    if (m.group) {
      const e = this.entries.find((x) => x.group === m.group && (m.level === 'combat' ? x.scope === m.scope : now - x.at < GROUP_WINDOW_MS));
      if (e) {
        e.n++; e.text = m.text; e.goto = m.goto || e.goto; e.tick = m.tick; e.at = now; e.read = false; e.level = m.level; e.kind = m.kind;
        this.entries.splice(this.entries.indexOf(e), 1);
        this.entries.unshift(e);
        return e;
      }
    }
    const e: JournalEntry = { id: this.nextId++, level: m.level, kind: m.kind, text: m.text, group: m.group, n: 1, goto: m.goto, tick: m.tick, at: now, scope: m.scope, read: false };
    this.entries.unshift(e);
    if (this.entries.length > JOURNAL_MAX) this.entries.length = JOURNAL_MAX;
    return e;
  }

  unread(): number { let n = 0; for (const e of this.entries) if (!e.read) n++; return n; }

  /** Entrées non lues de niveau combat ou critique : la pastille devient rouge. */
  hasRed(): boolean { return this.entries.some((e) => !e.read && (e.level === 'combat' || e.level === 'critique')); }

  markRead(): void { for (const e of this.entries) e.read = true; }

  filtered(f: JournalFilter): JournalEntry[] {
    if (f === 'pertes') return this.entries.filter((e) => e.level === 'combat' || e.level === 'critique');
    if (f === 'bonnes') return this.entries.filter((e) => e.level === 'info');
    return this.entries.slice();
  }
}
