/**
 * Récapitulatif de planète : logique pure (aucun DOM). Pendant la partie, l'interface tient un petit journal
 * de la planète en cours : un relevé toutes les 10 s de jeu (biomasse absorbée, humains tués), borné en
 * mémoire, et les événements marquants (stades, assauts, boss, météores, éruptions, éclosions). Le journal vit
 * dans localStorage, à part de la sauvegarde : la simulation ne le connaît pas. Il est effacé au changement de
 * planète. À l'essaimage, on en tire l'écran « Planète N conquise » (recapPlaneteUi.ts).
 */
import { dureeTexte } from './galaxie';
import type { RecordPlanete, Stockage } from './galaxie';

export const RECAP_KEY = 'voracine.recap.v1';
export const PHOTO_KEY = 'voracine.recap.photo.v1';

/** Secondes de jeu entre deux relevés, au départ : le pas double chaque fois que le journal est plein. */
export const PAS_INITIAL = 10;
/** Nombre de relevés gardés au plus (au-delà : un sur deux, et le pas double). */
export const MAX_RELEVES = 180;
/** Nombre d'événements gardés au plus. */
export const MAX_EVENEMENTS = 140;

export type GenreEvt = 'stade' | 'assaut' | 'bastion' | 'boss' | 'meteores' | 'eruption' | 'eclosion' | 'eclipse' | 'nuit' | 'fusee';

export interface Evt {
  /** seconde de jeu */
  t: number;
  k: GenreEvt;
  /** numéro (assaut, stade) */
  n?: number;
  /** nom affiché (boss, méga-bibitte, stade) */
  nom?: string;
  /** boss : vrai quand il tombe (sinon il arrive) */
  chute?: boolean;
}

export interface ConqueteNotee {
  /** tic de la chute de la forteresse, et assauts repoussés alors */
  tics: number;
  assauts: number;
  /** record de la planète avant cette conquête : null s'il n'y en avait pas, absent s'il n'est pas tenu (défi, bac à sable) */
  avant?: RecordPlanete | null;
}

export interface Journal {
  /** partie et planète suivies : graine, deux-points, planète */
  id: string;
  /** secondes de jeu entre deux relevés */
  pas: number;
  /** relevés à plat : seconde de jeu, biomasse absorbée, humains tués */
  pts: number[];
  evts: Evt[];
  /** organes perdus (détruits, pas retirés par le joueur) */
  organes: number;
  /** noms des hauts faits gagnés sur cette planète */
  faits: string[];
  conquete?: ConqueteNotee;
}

export function journalVide(id: string): Journal {
  return { id, pas: PAS_INITIAL, pts: [], evts: [], organes: 0, faits: [] };
}

export const idJournal = (graine: number, planete: number): string => graine + ':' + Math.max(1, Math.floor(planete || 1));

// ------------------------------------------------------------------ relevés

/** Retire du journal tout ce qui est postérieur à la seconde t (partie rechargée à un moment plus ancien). */
export function tronquer(j: Journal, t: number): void {
  let n = j.pts.length;
  while (n >= 3 && j.pts[n - 3] > t) n -= 3;
  j.pts.length = n;
  j.evts = j.evts.filter((e) => e.t <= t);
}

/**
 * Ajoute un relevé s'il s'est écoulé au moins un pas depuis le dernier (ou si `force`). Vrai si le journal a
 * changé. Le journal reste borné : plein, il ne garde qu'un relevé sur deux et espace les suivants.
 */
export function relever(j: Journal, t: number, biomasse: number, tues: number, force = false): boolean {
  if (!Number.isFinite(t) || t < 0) return false;
  const n = j.pts.length;
  if (n >= 3 && t < j.pts[n - 3]) tronquer(j, t);
  const m = j.pts.length;
  if (m >= 3) {
    const dt = t - j.pts[m - 3];
    if (dt <= 0) { if (!force) return false; j.pts[m - 2] = Math.round(biomasse); j.pts[m - 1] = Math.round(tues); return true; }
    if (!force && dt < j.pas) return false;
  }
  j.pts.push(Math.floor(t), Math.max(0, Math.round(biomasse)), Math.max(0, Math.round(tues)));
  if (j.pts.length > 3 * MAX_RELEVES) {
    const k: number[] = [];
    const dernier = j.pts.length - 3;
    for (let i = 0; i < j.pts.length; i += 6) k.push(j.pts[i], j.pts[i + 1], j.pts[i + 2]);
    // le tout dernier relevé reste (c'est le présent)
    if (k[k.length - 3] !== j.pts[dernier]) k.push(j.pts[dernier], j.pts[dernier + 1], j.pts[dernier + 2]);
    j.pts = k; j.pas *= 2;
  }
  return true;
}

// ------------------------------------------------------------------ événements

/** Délai (secondes de jeu) sous lequel deux événements du même genre n'en font qu'un (bombes de lave, impacts...). */
const ANTI_REBOND: Partial<Record<GenreEvt, number>> = { eruption: 60, meteores: 30, fusee: 25, eclipse: 30 };
/** Les genres qu'on sacrifie en premier quand le journal est plein. */
const SACRIFICE: GenreEvt[] = ['fusee', 'assaut', 'eruption', 'meteores'];

/** Note un événement marquant. Faux s'il est ignoré (doublon proche). Le journal reste borné. */
export function noter(j: Journal, e: Evt): boolean {
  if (!Number.isFinite(e.t) || e.t < 0) return false;
  const delai = ANTI_REBOND[e.k];
  for (let i = j.evts.length - 1; i >= 0; i--) {
    const o = j.evts[i];
    if (o.k !== e.k) continue;
    if (delai !== undefined && e.t - o.t < delai) return false;
    if (o.t === e.t && o.n === e.n && o.nom === e.nom && !!o.chute === !!e.chute) return false;
    break;
  }
  j.evts.push({ ...e, t: Math.floor(e.t) });
  while (j.evts.length > MAX_EVENEMENTS) {
    let i = -1;
    for (const g of SACRIFICE) { i = j.evts.findIndex((o) => o.k === g); if (i >= 0) break; }
    j.evts.splice(i >= 0 ? i : 0, 1);
  }
  return true;
}

/** Ce qu'on lit d'un événement de la simulation (forme libre : on ne dépend pas du type exact). */
export interface EvtSim { type: string; number?: number; stage?: number; boss?: string; creature?: string; kind?: string; phase?: string }

/**
 * Traduit un événement de la simulation en événement de frise, ou null s'il n'est pas marquant.
 * `nom` rend le nom affiché d'un stade, d'un boss ou d'une créature.
 */
export function evenementDe(brut: { type: string }, t: number, nom: (genre: 'stade' | 'boss' | 'creature', id: string) => string): Evt | null {
  const ev = brut as EvtSim;
  switch (ev.type) {
    case 'stade': return { t, k: 'stade', n: ev.stage, nom: nom('stade', String(ev.stage ?? '')) };
    case 'assautDebut': return { t, k: 'assaut', n: ev.number };
    case 'bastionDetruit': return { t, k: 'bastion' };
    case 'bossArrive': return { t, k: 'boss', nom: nom('boss', ev.boss ?? '') };
    case 'bossTombe': return { t, k: 'boss', nom: nom('boss', ev.boss ?? ''), chute: true };
    case 'meteoresDebut': return { t, k: 'meteores' };
    case 'bombeLave': return { t, k: 'eruption' };
    case 'meteo': return ev.kind === 'eruption' && ev.phase === 'debut' ? { t, k: 'eruption' } : null;
    case 'eclipseDebut': return { t, k: 'eclipse' };
    case 'fuseeTir': return { t, k: 'fusee' };
    case 'megaEclot': return { t, k: 'eclosion', nom: nom('creature', ev.creature ?? '') };
    default: return null;
  }
}

// ------------------------------------------------------------------ mémoire (localStorage, à part de la sauvegarde)

function stockageDefaut(): Stockage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

const GENRES: GenreEvt[] = ['stade', 'assaut', 'bastion', 'boss', 'meteores', 'eruption', 'eclosion', 'eclipse', 'nuit', 'fusee'];
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Relit un journal (objet déjà décodé) : tout ce qui est douteux est écarté, les bornes sont rétablies. */
export function assainir(o: unknown): Journal | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Partial<Journal>;
  if (typeof r.id !== 'string' || !r.id) return null;
  const j = journalVide(r.id);
  if (nombre(r.pas) && r.pas >= PAS_INITIAL) j.pas = r.pas;
  if (Array.isArray(r.pts)) {
    const n = Math.min(r.pts.length - (r.pts.length % 3), 3 * MAX_RELEVES + 3);
    let dernier = -1;
    for (let i = 0; i < n; i += 3) {
      const t = r.pts[i], b = r.pts[i + 1], k = r.pts[i + 2];
      if (!nombre(t) || !nombre(b) || !nombre(k) || t <= dernier) continue;
      j.pts.push(t, b, k); dernier = t;
    }
  }
  if (Array.isArray(r.evts)) {
    for (const e of r.evts.slice(-MAX_EVENEMENTS)) {
      if (!e || !nombre(e.t) || !GENRES.includes(e.k)) continue;
      const x: Evt = { t: e.t, k: e.k };
      if (nombre(e.n)) x.n = e.n;
      if (typeof e.nom === 'string') x.nom = e.nom.slice(0, 60);
      if (e.chute === true) x.chute = true;
      j.evts.push(x);
    }
  }
  if (nombre(r.organes) && r.organes > 0) j.organes = Math.floor(r.organes);
  if (Array.isArray(r.faits)) j.faits = r.faits.filter((f): f is string => typeof f === 'string').slice(0, 40);
  const c = r.conquete;
  if (c && nombre(c.tics) && c.tics > 0) {
    j.conquete = { tics: c.tics, assauts: nombre(c.assauts) ? c.assauts : 0 };
    const a = c.avant;
    if (a === null) j.conquete.avant = null;
    else if (a && nombre(a.tics) && a.tics > 0) j.conquete.avant = { tics: a.tics, assauts: nombre(a.assauts) ? a.assauts : 0, fois: nombre(a.fois) ? a.fois : 1 };
  }
  return j;
}

/** Les journaux gardés : un par sorte de partie (principale, défi du jour, bac à sable), qui ont chacune leur sauvegarde. */
export type Sorte = 'principale' | 'defi' | 'bac';

export function lireJournal(sorte: Sorte, st: Stockage | null = stockageDefaut()): Journal | null {
  if (!st) return null;
  try {
    const o = JSON.parse(st.getItem(RECAP_KEY) || 'null') as Record<string, unknown> | null;
    return o && typeof o === 'object' ? assainir(o[sorte]) : null;
  } catch { return null; }
}

export function ecrireJournal(sorte: Sorte, j: Journal | null, st: Stockage | null = stockageDefaut()): void {
  if (!st) return;
  try {
    let o: Record<string, unknown> = {};
    try { const v = JSON.parse(st.getItem(RECAP_KEY) || 'null') as unknown; if (v && typeof v === 'object') o = v as Record<string, unknown>; } catch { o = {}; }
    if (j) o[sorte] = j; else delete o[sorte];
    st.setItem(RECAP_KEY, JSON.stringify(o));
  } catch { /* stockage plein ou bloqué */ }
}

/** État minimal dont le suivi a besoin. */
export interface Releve { sorte: Sorte; graine: number; planete: number; t: number; biomasse: number; tues: number }

/**
 * Suivi de la planète en cours : tient le journal de la partie affichée, le relit au chargement, le remet à
 * zéro quand la planète ou la partie change, et l'écrit dans le stockage à chaque relevé.
 */
export class Suivi {
  private st: Stockage | null;
  private j: Journal | null = null;
  private sorte: Sorte = 'principale';
  private sale = false;

  constructor(st: Stockage | null = stockageDefaut()) { this.st = st; }

  /** Le journal de la partie décrite par `r` (relu du stockage, ou neuf si la planète a changé). */
  journal(r: Releve): Journal {
    const id = idJournal(r.graine, r.planete);
    if (!this.j || this.j.id !== id || this.sorte !== r.sorte) {
      if (this.j && this.sale) ecrireJournal(this.sorte, this.j, this.st);
      const lu = lireJournal(r.sorte, this.st);
      this.sorte = r.sorte;
      if (lu && lu.id === id) this.j = lu;
      else { this.j = journalVide(id); ecrireJournal(r.sorte, this.j, this.st); }
      this.sale = false;
    }
    return this.j;
  }

  /** À appeler souvent : ne fait rien entre deux relevés. */
  suivre(r: Releve): void {
    const j = this.journal(r);
    if (relever(j, r.t, r.biomasse, r.tues)) { this.sale = false; ecrireJournal(this.sorte, j, this.st); }
  }

  evenement(r: Releve, e: Evt | null): void {
    if (!e) return;
    const j = this.journal(r);
    if (j.pts.length >= 3 && r.t < j.pts[j.pts.length - 3]) tronquer(j, r.t);
    if (noter(j, e)) this.sale = true;
  }

  /** Note un événement de genre donné une seule fois par planète (ex. la première nuit des noctules). */
  evenementUnique(r: Releve, e: Evt): void {
    const j = this.journal(r);
    if (j.evts.some((o) => o.k === e.k)) return;
    this.evenement(r, e);
  }

  organesPerdus(r: Releve, n: number): void { if (n > 0) { this.journal(r).organes += n; this.sale = true; } }

  hautsFaits(r: Releve, noms: string[]): void {
    const j = this.journal(r);
    for (const n of noms) if (!j.faits.includes(n)) { j.faits.push(n); this.sale = true; }
  }

  conquete(r: Releve, c: ConqueteNotee): void {
    const j = this.journal(r);
    j.conquete = c;
    relever(j, r.t, r.biomasse, r.tues, true);
    this.ecrire();
  }

  /** Dernier relevé (forcé) avant d'afficher le récapitulatif. */
  clore(r: Releve): Journal {
    const j = this.journal(r);
    relever(j, r.t, r.biomasse, r.tues, true);
    this.ecrire();
    return j;
  }

  ecrire(): void { if (this.j) { ecrireJournal(this.sorte, this.j, this.st); this.sale = false; } }

  /** Changement de planète : le journal de cette sorte de partie est effacé, avec sa photo. */
  effacer(sorte: Sorte): void {
    if (this.sorte === sorte) { this.j = null; this.sale = false; }
    ecrireJournal(sorte, null, this.st);
    ecrirePhoto(null, this.st);
  }
}

// ------------------------------------------------------------------ photo de la conquête

export interface PhotoNotee { id: string; url: string }

export function lirePhoto(id: string, st: Stockage | null = stockageDefaut()): string | null {
  if (!st) return null;
  try {
    const o = JSON.parse(st.getItem(PHOTO_KEY) || 'null') as Partial<PhotoNotee> | null;
    return o && o.id === id && typeof o.url === 'string' && o.url.startsWith('data:image/') ? o.url : null;
  } catch { return null; }
}

export function ecrirePhoto(p: PhotoNotee | null, st: Stockage | null = stockageDefaut()): void {
  if (!st) return;
  try { st.setItem(PHOTO_KEY, p ? JSON.stringify(p) : 'null'); } catch { /* stockage plein : pas de photo, tant pis */ }
}

/**
 * Partie de l'image (pixels de la source) à garder pour la vignette : une bande centrée au format voulu
 * (largeur sur hauteur), la plus grande possible.
 */
export function bandePhoto(w: number, h: number, format = 1.6): { x: number; y: number; w: number; h: number } {
  const W = Math.max(1, w), H = Math.max(1, h);
  if (W / H >= format) { const lw = Math.round(H * format); return { x: Math.round((W - lw) / 2), y: 0, w: lw, h: H }; }
  const lh = Math.round(W / format);
  return { x: 0, y: Math.round((H - lh) / 2), w: W, h: lh };
}

// ------------------------------------------------------------------ record personnel

export interface Comparaison {
  /** cette conquête est le meilleur temps de la planète */
  nouveau: boolean;
  titre: string;
  detail: string;
}

/**
 * Compare la conquête au record personnel. `avant` : le record d'avant cette conquête (null : aucun ; absent :
 * inconnu, on se rabat sur `actuel`, le registre tel qu'il est maintenant).
 */
export function comparerRecord(tics: number, avant: RecordPlanete | null | undefined, actuel: RecordPlanete | undefined, tps: number): Comparaison {
  const d = (n: number): string => dureeTexte(Math.max(0, n) / tps);
  if (avant === null) return { nouveau: true, titre: 'Premier record', detail: 'Première conquête de cette planète : ' + d(tics) + ' à battre.' };
  if (avant) {
    if (tics < avant.tics) return { nouveau: true, titre: 'Nouveau record', detail: d(avant.tics - tics) + ' de mieux que ton ancien record (' + d(avant.tics) + ').' };
    if (tics === avant.tics) return { nouveau: false, titre: 'Record égalé', detail: 'Ton record reste ' + d(avant.tics) + '.' };
    return { nouveau: false, titre: 'Record personnel : ' + d(avant.tics), detail: 'Cette fois : ' + d(tics - avant.tics) + ' de plus.' };
  }
  if (actuel) {
    if (tics <= actuel.tics) return { nouveau: true, titre: 'Record personnel', detail: 'Cette conquête est ton meilleur temps : ' + d(actuel.tics) + '.' };
    return { nouveau: false, titre: 'Record personnel : ' + d(actuel.tics), detail: 'Cette fois : ' + d(tics - actuel.tics) + ' de plus.' };
  }
  return { nouveau: false, titre: 'Pas de record', detail: 'Les records ne sont tenus que pour la partie principale.' };
}

// ------------------------------------------------------------------ le récapitulatif

export interface EntreeRecap {
  planete: number;
  biome: string;
  /** tic actuel de la partie et tics par seconde */
  tics: number;
  tps: number;
  assauts: number;
  tues: number;
  bastions: number;
  bastionsTotal: number;
  biomasse: number;
  journal: Journal;
  /** record de la planète dans le registre, tel qu'il est maintenant */
  record?: RecordPlanete;
  /** compteurs de la simulation (absents : zéro) ; seuls les non nuls donnent une ligne */
  extras?: Extras;
}

/** Compteurs de la planète tenus par la simulation (state.noctuleTues, etc.), lus tels quels. */
export interface Extras {
  noctuleTues?: number;
  noctuleEclos?: number;
  vessieAbattus?: number;
  tireursEteints?: number;
  fanalTues?: number;
  ralliementChutes?: number;
  gazTues?: number;
}

export interface Chiffre { k: string; v: string }

export interface Recap {
  planete: number;
  titre: string;
  sousTitre: string;
  /** durée de la conquête (secondes) et durée totale passée sur la planète */
  duree: number;
  dureeTotale: number;
  chiffres: Chiffre[];
  faits: string[];
  record: Comparaison;
  /** petite mention humoristique selon le style de jeu */
  mention: Mention;
}

const milliers = (n: number): string => String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const entier = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Lignes de chiffres des nouveautés : seulement celles dont la valeur n'est pas nulle, dans un ordre fixe. */
export function chiffresExtras(x: Extras | undefined): Chiffre[] {
  const e = x || {};
  const defs: [string, number][] = [
    ['Tués par les noctules', entier(e.noctuleTues)],
    ['Noctules écloses', entier(e.noctuleEclos)],
    ['Volants abattus par les vessies', entier(e.vessieAbattus)],
    ['Lance-filets éteints sous leur fusée', entier(e.tireursEteints)],
    ['Tués près d’un fanal allumé', entier(e.fanalTues)],
    ['Chutes au drapeau', entier(e.ralliementChutes)],
    ['Tués par le gaz', entier(e.gazTues)],
  ];
  return defs.filter(([, n]) => n > 0).map(([k, n]) => ({ k, v: milliers(n) }));
}

export interface Mention { titre: string; texte: string }

/** Les styles de jeu reconnus : le style au score le plus haut (valeur sur seuil, au moins 1) l'emporte. */
const MENTIONS: { seuil: number; valeur: (e: Extras) => number; titre: string; texte: string }[] = [
  { seuil: 20, valeur: (e) => entier(e.noctuleTues), titre: 'Seigneur de la nuit', texte: 'Les noctules ont fait le plus gros du travail : les humains ont appris à craindre le noir.' },
  { seuil: 20, valeur: (e) => entier(e.noctuleEclos), titre: 'Gardien du Perchoir', texte: 'Tant de noctules écloses que le plafond du Perchoir s’en plaignait.' },
  { seuil: 5, valeur: (e) => entier(e.tireursEteints), titre: 'Souffleur de bougies', texte: 'Tu éteins les lance-filets au moment où leur fusée les éclaire : un peu de lumière, beaucoup de regret.' },
  { seuil: 25, valeur: (e) => entier(e.fanalTues), titre: 'Gardien du phare', texte: 'Les humains ont suivi la lueur du fanal jusque dans tes épines : un phare, mais pour les imprudents.' },
  { seuil: 10, valeur: (e) => entier(e.vessieAbattus), titre: 'Maître des nuages', texte: 'Les vessies ont fait pleuvoir des volants : le ciel te doit une fière chandelle.' },
  { seuil: 30, valeur: (e) => entier(e.gazTues), titre: 'Chimiste du marais', texte: 'Ça sentait mauvais, ça a très bien marché.' },
  { seuil: 3, valeur: (e) => entier(e.ralliementChutes), titre: 'Porte-drapeau', texte: 'Là où ton drapeau flottait, les bastions tombaient comme des quilles.' },
];

/** Mention par défaut, selon la violence de la planète (humains tués). */
function mentionDefaut(tues: number): Mention {
  if (tues >= 1000) return { titre: 'Moissonneur', texte: 'Plus de mille humains tués : la planète te garde un souvenir mitigé.' };
  if (tues >= 200) return { titre: 'Colon efficace', texte: 'Ni tendre ni gratuit : une conquête menée avec méthode.' };
  return { titre: 'Jardinier discret', texte: 'Une conquête tout en retenue, presque en jardinage.' };
}

/**
 * Mention humoristique de fin de récapitulatif, choisie sans hasard à partir des chiffres : le style de jeu au
 * score le plus fort l'emporte, l'ordre de la liste départage les égalités. Aucun style marqué : une mention
 * selon le nombre d'humains tués.
 */
export function choisirMention(x: Extras | undefined, tues = 0): Mention {
  const e = x || {};
  let best: (typeof MENTIONS)[number] | null = null, bs = 1;
  for (const m of MENTIONS) {
    const sc = m.valeur(e) / m.seuil;
    if (sc >= 1 && (best === null || sc > bs)) { best = m; bs = sc; }
  }
  return best ? { titre: best.titre, texte: best.texte } : mentionDefaut(tues);
}

export function construireRecap(e: EntreeRecap): Recap {
  const j = e.journal;
  const ticsConquete = j.conquete && j.conquete.tics > 0 && j.conquete.tics <= e.tics ? j.conquete.tics : e.tics;
  const duree = ticsConquete / e.tps, dureeTotale = e.tics / e.tps;
  const megas = j.evts.filter((x) => x.k === 'eclosion').length;
  const boss = j.evts.filter((x) => x.k === 'boss' && x.chute).length;
  const chiffres: Chiffre[] = [
    { k: 'Durée', v: dureeTexte(duree) },
    { k: 'Assauts repoussés', v: milliers(e.assauts) },
    { k: 'Humains tués', v: milliers(e.tues) },
    { k: 'Bastions conquis', v: e.bastions + ' / ' + e.bastionsTotal },
    { k: 'Biomasse absorbée', v: milliers(e.biomasse) },
    { k: 'Organes perdus', v: milliers(j.organes) },
    { k: 'Mégas écloses', v: milliers(megas) },
    { k: 'Boss abattus', v: milliers(boss) },
    ...chiffresExtras(e.extras),
  ];
  return {
    planete: e.planete,
    titre: 'Planète ' + e.planete + ' conquise',
    sousTitre: e.biome,
    duree, dureeTotale, chiffres,
    faits: j.faits.slice(),
    record: comparerRecord(ticsConquete, j.conquete ? j.conquete.avant : undefined, e.record, e.tps),
    mention: choisirMention(e.extras, e.tues),
  };
}

/** Résumé en texte brut, à copier ou partager. */
export function resumeTexte(r: Recap): string {
  const l: string[] = ['Voracine : ' + r.titre.toLowerCase() + (r.sousTitre ? ' (' + r.sousTitre + ')' : '')];
  for (const c of r.chiffres) l.push(c.k + ' : ' + c.v);
  if (r.faits.length) l.push('Hauts faits : ' + r.faits.join(', '));
  l.push(r.record.titre + '. ' + r.record.detail);
  l.push('Mention : ' + r.mention.titre + '. ' + r.mention.texte);
  return l.join('\n');
}

// ------------------------------------------------------------------ courbes

/** Graduation ronde au-dessus de v (1, 2, 5 fois une puissance de dix). */
export function plafond(v: number): number {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

/** « 12 k », « 1,5 k », « 340 » : pour les graduations. */
export function court(n: number): string {
  if (n >= 1e6) return String(Math.round(n / 1e5) / 10).replace('.', ',') + ' M';
  if (n >= 1000) return String(Math.round(n / 100) / 10).replace('.', ',') + ' k';
  return String(Math.round(n));
}

export interface Courbe {
  /** points à l'écran, à plat (x, y), dans un cadre de w sur h */
  xy: number[];
  /** valeur du haut de l'axe et dernière valeur */
  max: number;
  fin: number;
}

/**
 * Courbe d'une colonne des relevés (1 : biomasse, 2 : humains tués) dans un cadre de w sur h pixels. L'axe du
 * temps va de 0 à `duree` secondes ; celui des valeurs de 0 à une graduation ronde.
 */
export function courbe(pts: number[], col: 1 | 2, duree: number, w: number, h: number): Courbe {
  let maxV = 0;
  for (let i = 0; i + 2 < pts.length; i += 3) if (pts[i + col] > maxV) maxV = pts[i + col];
  const max = plafond(maxV), d = Math.max(1, duree);
  const xy: number[] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) {
    xy.push(Math.round(Math.min(1, pts[i] / d) * w * 10) / 10, Math.round((h - (pts[i + col] / max) * h) * 10) / 10);
  }
  const n = pts.length - (pts.length % 3);
  return { xy, max, fin: n >= 3 ? pts[n - 3 + col] : 0 };
}

/** Nombre d'assauts notés dans la liste d'événements. */
export function compterAssauts(evts: Evt[]): number {
  return evts.filter((e) => e.k === 'assaut').length;
}

/** Plus grande valeur d'une colonne des relevés (1 : biomasse, 2 : humains tués). */
export function maxReleves(pts: number[], col: 1 | 2): number {
  let m = 0;
  for (let i = 0; i + 2 < pts.length; i += 3) if (pts[i + col] > m) m = pts[i + col];
  return m;
}

/** Texte alternatif de la courbe de biomasse : maximum, valeur finale et nombre d'assauts. */
export function resumeCourbeTexte(titre: string, pts: number[], evts: Evt[]): string {
  const n = Math.floor(pts.length / 3);
  if (n < 3) return titre + ' : pas assez de relevés.';
  const fin = pts[(n - 1) * 3 + 1];
  const a = compterAssauts(evts);
  return titre + ' au fil du temps : maximum ' + Math.round(maxReleves(pts, 1)) + ', ' + Math.round(fin) + ' à la fin, ' + a + (a > 1 ? ' assauts.' : ' assaut.');
}

/** Relevé le plus proche de la seconde t : indice (dans la liste à plat), ou -1 si le journal est vide. */
export function releveProche(pts: number[], t: number): number {
  let best = -1, bd = Infinity;
  for (let i = 0; i + 2 < pts.length; i += 3) { const d = Math.abs(pts[i] - t); if (d < bd) { bd = d; best = i; } }
  return best;
}

/** Graduations de l'axe du temps : au plus `max` repères ronds (secondes), sans le zéro. */
export function graduationsTemps(duree: number, max = 5): number[] {
  const pas = [60, 120, 300, 600, 900, 1800, 3600, 7200, 14400];
  const p = pas.find((x) => duree / x <= max) ?? Math.ceil(duree / max / 14400) * 14400;
  const out: number[] = [];
  for (let t = p; t < duree * 0.985; t += p) out.push(t);
  return out;
}

/** « 12 min », « 1 h 30 » : étiquette courte d'une graduation de temps. */
export function tempsCourt(s: number): string {
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
}

// ------------------------------------------------------------------ frise

export interface Marque {
  /** position (pixels) sur l'axe du temps */
  x: number;
  /** nombre d'événements regroupés */
  n: number;
  /** texte lu au survol ou au toucher */
  texte: string;
  /** marque pleine (un boss abattu) ou creuse (un boss qui arrive) */
  plein: boolean;
}
export interface LigneFrise { k: GenreEvt; titre: string; total: number; marques: Marque[] }

const TITRES: Record<GenreEvt, string> = { stade: 'Stades', assaut: 'Assauts', bastion: 'Bastions', boss: 'Boss', meteores: 'Météores', eruption: 'Éruptions', eclosion: 'Éclosions', eclipse: 'Éclipses', nuit: 'Noctules', fusee: 'Fusées' };
const ORDRE: GenreEvt[] = ['stade', 'assaut', 'bastion', 'boss', 'meteores', 'eruption', 'eclosion', 'eclipse', 'nuit', 'fusee'];

const minutes = (s: number): string => { const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ' min ' + String(r).padStart(2, '0'); };

function texteEvt(e: Evt): string {
  switch (e.k) {
    case 'stade': return 'Stade ' + (e.nom || e.n || '');
    case 'assaut': return 'Assaut ' + (e.n ?? '');
    case 'bastion': return 'Bastion détruit';
    case 'boss': return (e.nom || 'Boss') + (e.chute ? ' abattu' : ' en approche');
    case 'meteores': return 'Pluie de météores';
    case 'eruption': return 'Éruption';
    case 'eclosion': return 'Éclosion : ' + (e.nom || 'méga-bibitte');
    case 'eclipse': return 'Éclipse';
    case 'nuit': return 'Première nuit des noctules';
    case 'fusee': return 'Fusée éclairante';
  }
}

function texteGroupe(g: Evt[]): string {
  if (g.length === 1) return minutes(g[0].t) + ' : ' + texteEvt(g[0]);
  const a = g[0], b = g[g.length - 1];
  const quand = minutes(a.t) + ' à ' + minutes(b.t) + ' : ';
  if (a.k === 'assaut' && a.n !== undefined && b.n !== undefined) return quand + 'assauts ' + a.n + ' à ' + b.n;
  if (a.k === 'boss' || a.k === 'eclosion' || a.k === 'stade' || a.k === 'nuit') return quand + g.map(texteEvt).join(', ');
  return quand + g.length + ' ' + TITRES[a.k].toLowerCase();
}

/**
 * Frise : une ligne par genre d'événement (les genres absents sont omis), les événements placés sur l'axe du
 * temps (0 à `duree` secondes sur `largeur` pixels). Deux événements d'une même ligne à moins de `ecart`
 * pixels l'un de l'autre sont regroupés en une seule marque.
 */
export function frise(evts: Evt[], duree: number, largeur: number, ecart = 12): LigneFrise[] {
  const d = Math.max(1, duree);
  const out: LigneFrise[] = [];
  for (const k of ORDRE) {
    const liste = evts.filter((e) => e.k === k).sort((a, b) => a.t - b.t);
    if (!liste.length) continue;
    const marques: Marque[] = [];
    let groupe: Evt[] = [], x0 = 0;
    const fermer = (): void => {
      if (!groupe.length) return;
      const xs = groupe.map((e) => Math.min(1, e.t / d) * largeur);
      const x = Math.round(((xs[0] + xs[xs.length - 1]) / 2) * 10) / 10;
      marques.push({ x, n: groupe.length, texte: texteGroupe(groupe), plein: k !== 'boss' || groupe.some((e) => e.chute === true) });
      groupe = [];
    };
    for (const e of liste) {
      const x = Math.min(1, e.t / d) * largeur;
      if (groupe.length && x - x0 >= ecart) fermer();
      if (!groupe.length) x0 = x;
      groupe.push(e);
    }
    fermer();
    out.push({ k, titre: TITRES[k], total: liste.length, marques });
  }
  return out;
}
