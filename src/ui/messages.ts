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
export const LIFE_MAX_MS = 11000;
/** Fenêtre de regroupement d'un même groupe (ms). */
export const GROUP_WINDOW_MS = 20000;
/** Nombre d'entrées gardées dans le journal. */
export const JOURNAL_MAX = 80;
/** Fenêtre glissante du budget (ms). */
const BUDGET_WINDOW_MS = 60000;
/** Téléphone : temps minimal (ms) qu'une notification reste seule à l'écran avant qu'un message patient ne la remplace. */
export const MIN_READ_MS = 3000;
/** File d'attente des messages patients : taille et péremption (ms). Au-delà, le message reste au journal seul. */
export const QUEUE_MAX = 3;
export const QUEUE_TTL_MS = 30000;
/** Longueur au-delà de laquelle un texte de notification est trop long (pour les tests de textes). */
export const TOAST_TEXT_MAX = 60;
/** Notifications visibles en même temps pendant un assaut sur ordinateur : le combat demande les yeux, le reste attend. */
export const TOAST_MAX_ASSAUT = 2;
/** Longueur au-delà de laquelle une notification est abrégée à l'écran (le texte entier reste au journal). */
export const TOAST_ABREGE_MAX = 140;
/** Messages reportés au calme : combien en montrer au retour du calme, et combien de temps ils restent valables (ms). */
export const CALME_MONTRES_MAX = 2;
export const CALME_TTL_MS = 300000;
/** Priorité d'un message qui porte un bouton d'action (premier ADN, bulle du Codex) : il passe avant les autres au retour du calme, c'est le conseil qu'on ne doit pas perdre. */
export const PRIO_ACTION = 4;

/**
 * Durées d'affichage : tout est en temps réel (performance.now et setTimeout du navigateur), jamais en tics de jeu.
 * À vitesse x4, une notification reste donc aussi longtemps à l'écran qu'à vitesse x1 ; ce sont les événements
 * qui arrivent quatre fois plus vite, d'où le regroupement par famille et le plafond de notifications simultanées.
 */

/** Famille d'un groupe : les groupes qui disent la même chose (« epuisefer », « epuisepierre », « meteo:debut »...) se regroupent en une seule notification. */
export function familleGroupe(group: string | undefined): string | undefined {
  if (group === undefined) return undefined;
  if (group.startsWith('epuise')) return 'epuise';
  const i = group.indexOf(':');
  if (i > 0) {
    const p = group.slice(0, i);
    if (p === 'objectif' || p === 'meteo' || p === GROUPE_ANNULE) return p;
  }
  return group;
}

/** Groupe de l'événement `annule` (« annule:pousse », « annule:organe », « annule:segments ») : niveau info, mais jamais écarté par le budget. */
export const GROUPE_ANNULE = 'annule';

/**
 * Messages patients : un conseil ou un haut fait n'a rien d'urgent, mais ne doit ni se perdre ni écraser le message
 * qu'on est en train de lire. Au téléphone, ils attendent (file) la fin de la bannière ou la lecture du message affiché.
 */
export const GROUPES_PATIENTS = ['conseil', 'haut-fait'];

/** Priorité d'affichage dans la file : le conseil du guide passe avant le haut fait. */
export function prioriteFile(group: string | undefined): number {
  if (group === 'conseil' || (group !== undefined && group.startsWith('conseil:'))) return 2;
  if (group === 'haut-fait') return 1;
  return 3;
}

export function estPatient(group: string | undefined): boolean {
  if (group === undefined) return false;
  return GROUPES_PATIENTS.some((g) => group === g || group.startsWith(g + ':'));
}

/** Messages de niveau critique qui passent toujours tout de suite, par-dessus ce qui est affiché (danger immédiat). */
export const GROUPES_IMMEDIATS = ['cerveau', 'debarque', 'preavis', 'poche', 'quota', 'rame', 'conquise', 'mega', 'boss', 'forteresse', 'planete'];

/** Vrai si le message peut attendre la lecture du message affiché : conseil, haut fait, ou critique sans danger immédiat (bilan, convoi). */
export function peutAttendre(level: Level, group: string | undefined): boolean {
  if (estPatient(group)) return true;
  if (level !== 'critique') return false;
  if (group === undefined) return true;
  return !GROUPES_IMMEDIATS.some((g) => group === g || group.startsWith(g + ':'));
}

/**
 * Vrai si un message peut attendre la fin de l'assaut : une info (capture, adaptation, pulsion, palier, stade, objectif...),
 * un conseil ou un haut fait. Jamais un message critique (cerveau attaqué, boss, préavis, défaite proche), jamais la réponse à
 * un geste, jamais le droit à l'erreur (« annule »). Le message reste au journal ; il est montré au calme suivant.
 */
export function reportableAuCalme(level: Level, group: string | undefined): boolean {
  if (group !== undefined && (group === GROUPE_ANNULE || group.startsWith(GROUPE_ANNULE + ':'))) return false;
  if (estPatient(group)) return true;
  return level === 'info';
}

/** Niveau de chaque groupe. Un groupe « a:b » prend le niveau de « a » ; « epuise* » est de niveau combat. */
export const GROUP_LEVEL: Record<string, Level> = {
  cerveau: 'critique', debarque: 'critique', preavis: 'critique', poche: 'critique', quota: 'critique',
  rame: 'critique', conquise: 'critique', mega: 'critique', boss: 'critique', forteresse: 'critique', bilan: 'critique', planete: 'critique',
  cmd: 'geste', depart: 'geste', 'depart-refus': 'geste', retire: 'geste', outil: 'geste', but: 'geste',
  route: 'geste', voir: 'geste', jonction: 'geste', import: 'geste', pont: 'geste',
  coupe: 'combat', perte: 'combat', 'jonction-ratee': 'combat', 'jonction-ok': 'combat',
  'garnison-vide': 'combat', represailles: 'combat', riposte: 'combat', convoi: 'combat', meteores: 'combat', eclipse: 'combat',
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
  /** âge (ms) de la notification visible la plus récente ; absent ou Infinity : aucune */
  youngestAge?: number;
  /** un assaut est en cours : les messages sans urgence attendent le calme suivant */
  assaut?: boolean;
  /** notifications visibles au plus en même temps sur ordinateur (défaut : TOAST_MAX_DESKTOP) */
  max?: number;
}

export type Route =
  | { to: 'journal' }
  | { to: 'defer' }
  | { to: 'calme' }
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
  forget(group: string): void { this.shown.delete(familleGroupe(group) as string); }

  decide(level: Level, groupe: string | undefined, now: number, ctx: RouteCtx): Route {
    const all = ctx.mode === 'tous';
    // les groupes d'une même famille partagent une seule notification (regroupement)
    const group = familleGroupe(groupe);
    let eff: Level = level;
    if (level === 'combat') {
      if (!all) return { to: 'journal' };
      eff = 'info';
    }
    // en plein assaut : ce qui n'est pas urgent attend le calme suivant (il reste au journal en attendant)
    if (ctx.assaut && reportableAuCalme(level, group)) return { to: 'calme' };
    // conseil ou haut fait : jamais perdu au journal, jamais par-dessus un message tout juste affiché (téléphone)
    if (ctx.phone && peutAttendre(eff, group)) {
      const age = ctx.youngestAge ?? Infinity;
      if (ctx.banner || (ctx.visible >= TOAST_MAX_PHONE && age < MIN_READ_MS)) return { to: 'defer' };
      if (group) this.shown.set(group, { firstAt: now, at: now, n: 1 });
      return { to: 'toast', merge: false };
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
    const objectif = group === 'objectif';
    if (objectif && now - this.lastObjectif < OBJECTIF_GAP_MS) return { to: 'journal' };
    if (now - this.lastInfo < MIN_GAP_MS) return { to: 'journal' };
    if (ctx.phone && (ctx.banner || ctx.visible >= TOAST_MAX_PHONE)) return { to: 'journal' };
    // ordinateur : plafond de notifications simultanées, une info de plus attend au journal plutôt que d'en chasser une qu'on lit
    if (!ctx.phone && ctx.visible >= (ctx.max ?? TOAST_MAX_DESKTOP)) return { to: 'journal' };
    this.stamps.push(now);
    this.lastInfo = now;
    if (objectif) this.lastObjectif = now;
    if (group) this.shown.set(group, { firstAt: now, at: now, n: 1 });
    return { to: 'toast', merge: false };
  }

  /** Une notification différée vient d'être affichée. */
  noteShown(groupe: string | undefined, now: number): void {
    const group = familleGroupe(groupe);
    if (group) this.shown.set(group, { firstAt: now, at: now, n: 1 });
  }
}

// ---------------------------------------------------------------- file d'attente

interface Attente<T> { item: T; group?: string; prio: number; at: number }

/**
 * File des messages différés : au plus QUEUE_MAX, le plus prioritaire d'abord (à égalité, le plus ancien),
 * un message vieux de plus de QUEUE_TTL_MS est abandonné (il reste au journal).
 */
export class FileAttente<T> {
  private q: Attente<T>[] = [];

  /** Ajoute un message ; si la file déborde, le moins prioritaire (puis le plus ancien) est abandonné. */
  push(item: T, group: string | undefined, prio: number, now: number): void {
    this.q.push({ item, group, prio, at: now });
    while (this.q.length > QUEUE_MAX) {
      let w = 0;
      for (let i = 1; i < this.q.length; i++) if (this.q[i].prio < this.q[w].prio || (this.q[i].prio === this.q[w].prio && this.q[i].at < this.q[w].at)) w = i;
      this.q.splice(w, 1);
    }
  }

  /** Le prochain message à montrer, retiré de la file ; null si rien (les périmés sont jetés). */
  take(now: number): T | null {
    this.q = this.q.filter((e) => now - e.at <= QUEUE_TTL_MS);
    if (!this.q.length) return null;
    let b = 0;
    for (let i = 1; i < this.q.length; i++) if (this.q[i].prio > this.q[b].prio || (this.q[i].prio === this.q[b].prio && this.q[i].at < this.q[b].at)) b = i;
    return this.q.splice(b, 1)[0].item;
  }

  /** Retire les messages d'un groupe (un plus récent le remplace). */
  dropGroup(group: string): void { this.q = this.q.filter((e) => e.group !== group); }

  size(): number { return this.q.length; }

  clear(): void { this.q = []; }
}

// ---------------------------------------------------------------- texte abrégé et messages reportés

/**
 * Texte montré à l'écran : un message long garde sa première phrase (ou ses premiers mots) et le reste va au journal,
 * qui garde le texte entier. Un texte déjà court est rendu tel quel.
 */
export function abregeToast(text: string, max: number = TOAST_ABREGE_MAX): { court: string; abrege: boolean } {
  if (text.length <= max) return { court: text, abrege: false };
  // dernière fin de phrase qui tient, sinon dernier espace qui tient
  let cut = -1;
  for (let i = 0; i < Math.min(text.length - 1, max); i++) {
    const c = text[i];
    if ((c === '.' || c === '!' || c === '?') && text[i + 1] === ' ') cut = i + 1;
  }
  if (cut >= 40) return { court: text.slice(0, cut), abrege: true };
  const sp = text.lastIndexOf(' ', max - 1);
  const fin = sp >= 40 ? sp : max - 1;
  return { court: text.slice(0, fin).replace(/[ ,;:(]+$/, '') + '…', abrege: true };
}

interface Reporte<T> { item: T; prio: number; at: number }

/**
 * Messages reportés pendant un assaut : un seul par famille (le plus récent remplace l'ancien : « Pulsion en cours » puis
 * « La pulsion est passée » ne font plus qu'un), les plus prioritaires d'abord au calme suivant, les périmés jetés.
 */
export class FileCalme<T> {
  private m = new Map<string, Reporte<T>>();

  push(item: T, famille: string, prio: number, now: number): void { this.m.delete(famille); this.m.set(famille, { item, prio, at: now }); }

  size(): number { return this.m.size; }

  /** Au plus `n` messages (priorité décroissante, puis le plus récent) ; tout le reste est abandonné (il est au journal). */
  vider(now: number, n: number = CALME_MONTRES_MAX): T[] {
    const l = Array.from(this.m.values()).filter((e) => now - e.at <= CALME_TTL_MS);
    this.m.clear();
    l.sort((a, b) => b.prio - a.prio || b.at - a.at);
    return l.slice(0, n).map((e) => e.item);
  }

  clear(): void { this.m.clear(); }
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

/** Groupes de découverte : un fait nouveau que le joueur ne veut pas rater (l'ichor, un avant-poste, une évolution...). */
export const GROUPES_DECOUVERTE = ['ichor', 'avantposte', 'evolution', 'stade', 'heritage', 'site-capture', 'haut-fait'];

/**
 * Une entrée est importante (elle compte dans la pastille du Journal) si c'est un événement critique (combat grave, boss,
 * méga-bibitte, forteresse, bilan d'assaut...) ou une découverte. Les infos de routine restent lisibles au journal, sans pastille.
 */
export function estImportant(e: { level: Level; group?: string }): boolean {
  if (e.level === 'critique') return true;
  const g = e.group;
  if (g === undefined) return false;
  return GROUPES_DECOUVERTE.some((d) => g === d || g.startsWith(d + ':'));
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

  /** Entrées non lues et importantes : le chiffre de la pastille du Journal. */
  unreadImportant(): number { let n = 0; for (const e of this.entries) if (!e.read && estImportant(e)) n++; return n; }

  /** Vrai si une entrée importante non lue est critique : la pastille devient rouge (sinon verte, découverte). */
  hasRedImportant(): boolean { return this.entries.some((e) => !e.read && estImportant(e) && e.level === 'critique'); }

  /** Entrées non lues de niveau combat ou critique : la pastille devient rouge. */
  hasRed(): boolean { return this.entries.some((e) => !e.read && (e.level === 'combat' || e.level === 'critique')); }

  markRead(): void { for (const e of this.entries) e.read = true; }

  filtered(f: JournalFilter): JournalEntry[] {
    if (f === 'pertes') return this.entries.filter((e) => e.level === 'combat' || e.level === 'critique');
    if (f === 'bonnes') return this.entries.filter((e) => e.level === 'info');
    return this.entries.slice();
  }
}
