/**
 * Fiche d'inspection fixe et choix de ce qu'on touche. Logique pure (choix de l'organe, ordre de « Suivant »,
 * choix de la ligne d'état, découpage des lignes de l'infobulle) et le panneau DOM `Fiche`, toujours au même
 * endroit, qui reste tant qu'on ne la ferme pas.
 */
import { gesteVerbe } from './geste';
import { LIBELLE_POUSSER_ICI } from './gisements';
import type { CibleEpargne, OrganId } from '../sim/types';
import type { CreatureId, PostureId } from '../sim/types';
import type { ConsigneModel } from './consignes';
import { h, setText } from './dom';

/** Ligne de l'infobulle ou de la fiche : texte et classe (vx-tip-h titre, vx-tip-ok, vx-tip-bad, vx-tip-dim). */
export interface FLine { t: string; cls?: string }

/** Hauteur minimale d'une carte du tiroir d'organes, en px. */
export const TRAY_ROW_MIN = 56;
/** Lignes de description visibles sur une carte du tiroir. */
export const TRAY_DESC_LINES = 2;
/** Aimant au doigt : l'organe dont le centre est le plus proche du point touché, à moins de ce rayon (px écran). */
export const INSPECT_SNAP_PX = 24;
/** Hauteur maximale de la fiche en portrait (part de la hauteur d'écran). */
export const FICHE_MAX_H_PORTRAIT = 0.30;
/** Hauteur maximale de la fiche en paysage téléphone, en px. */
export const FICHE_MAX_H_LANDSCAPE = 110;
/** La fiche se rafraîchit toutes les N images. */
export const FICHE_REFRESH_FRAMES = 6;
/** Appui prolongé sur un bouton d'outil de la barre : sa description sur la ligne d'outil, en ms. */
export const TOOL_HOLD_MS = 500;
/** Appui prolongé sur la carte avec un outil en main : ouvre la fiche sans agir, en ms. */
export const MAP_HOLD_MS = 480;
/** Mise en valeur d'une entrée du codex ouverte depuis une fiche, en ms. */
export const CODEX_FLASH_MS = 2000;

export interface Pos { id: number; x: number; y: number }

/**
 * L'organe le plus proche du point (wx, wy) en tuiles, à moins de `rayonTuiles` du centre de sa tuile ; 0 si aucun.
 * En cas d'égalité, le plus petit identifiant (ordre stable).
 */
export function pickOrgan(organes: Iterable<Pos>, wx: number, wy: number, rayonTuiles: number): number {
  let best = 0, bd = rayonTuiles * rayonTuiles;
  for (const o of organes) {
    const d = (o.x + 0.5 - wx) * (o.x + 0.5 - wx) + (o.y + 0.5 - wy) * (o.y + 0.5 - wy);
    if (d < bd - 1e-12 || (Math.abs(d - bd) <= 1e-12 && best !== 0 && o.id < best)) { bd = d; best = o.id; }
  }
  return best;
}

/** Second toucher au même endroit (rayon en px écran) : au lieu de redonner le même organe, on passe au voisin suivant. */
export const INSPECT_CYCLE_PX = 8;
/** Délai maximal (ms) entre deux touchers pour que le second compte comme « au même endroit ». */
export const INSPECT_CYCLE_MS = 2500;
/** Un toucher à moins de ce rayon (px) du centre d'un organe est sans ambiguïté : il ne fait jamais passer au voisin. */
export const INSPECT_CENTER_PX = 7;
/** Rayon minimal de l'aimant, en tuiles : toute la tuile touchée compte, même à fort zoom. */
export const INSPECT_MIN_TILES = 0.75;

/** Les organes à portée du point (wx, wy), du plus proche au plus loin (à égalité : plus petit identifiant). */
export function rankOrgans(organes: Iterable<Pos>, wx: number, wy: number, rayonTuiles: number): { id: number; d: number }[] {
  const out: { id: number; d: number }[] = [];
  const r2 = rayonTuiles * rayonTuiles;
  for (const o of organes) {
    const d2 = (o.x + 0.5 - wx) * (o.x + 0.5 - wx) + (o.y + 0.5 - wy) * (o.y + 0.5 - wy);
    if (d2 <= r2 + 1e-12) out.push({ id: o.id, d: Math.sqrt(d2) });
  }
  out.sort((a, b) => (Math.abs(a.d - b.d) <= 1e-9 ? a.id - b.id : a.d - b.d));
  return out;
}

/** Le dernier toucher : position écran (px), instant (ms), rang choisi parmi les voisins, et le plus proche à ce moment. */
export interface TouchMemory { x: number; y: number; t: number; k: number; base: number }

/**
 * Choisit l'organe touché : le plus proche du doigt (rayon `snapPx` ou toute la tuile touchée). Un second toucher
 * au même endroit (INSPECT_CYCLE_PX, INSPECT_CYCLE_MS) quand le premier n'était pas au centre de l'organe
 * (INSPECT_CENTER_PX) passe au voisin suivant, du plus proche au plus loin, puis reboucle.
 * Retourne l'identifiant (0 : aucun) et la nouvelle mémoire du toucher.
 */
export function pickTouch(
  organes: Iterable<Pos>, wx: number, wy: number, zoom: number, snapPx: number,
  px: number, py: number, now: number, prev: TouchMemory | null,
): { id: number; mem: TouchMemory } {
  const ranked = rankOrgans(organes, wx, wy, Math.max(snapPx / zoom, INSPECT_MIN_TILES));
  let k = 0;
  const base = ranked.length ? ranked[0].id : 0;
  // « au même endroit » : même doigt qui retouche (peu de déplacement), même voisin en tête ; un doigt qui glisse vers un autre organe le choisit tout de suite
  const same = !!prev && now - prev.t <= INSPECT_CYCLE_MS && Math.hypot(px - prev.x, py - prev.y) <= INSPECT_CYCLE_PX && prev.base === base;
  if (ranked.length > 1 && same && ranked[0].d * zoom > INSPECT_CENTER_PX) k = (prev!.k + 1) % ranked.length;
  return { id: ranked.length ? ranked[k].id : 0, mem: { x: px, y: py, t: now, k, base } };
}

/** Les organes du même type, dans l'ordre des identifiants. */
export function sameType(organes: Iterable<{ id: number; type: string }>, type: string): number[] {
  const ids: number[] = [];
  for (const o of organes) if (o.type === type) ids.push(o.id);
  return ids.sort((a, b) => a - b);
}

/** « Suivant » : l'organe qui suit `cur` dans la liste (boucle), son rang (1 à n) et le total. */
export function nextInList(ids: number[], cur: number): { id: number; rank: number; total: number } {
  const n = ids.length;
  if (!n) return { id: 0, rank: 0, total: 0 };
  const i = ids.indexOf(cur);
  const j = i < 0 ? 0 : (i + 1) % n;
  return { id: ids[j], rank: j + 1, total: n };
}

/** Libellé du bouton « Suivant » : « Suivant 3/16 » (rang du suivant), ou null s'il n'y a pas d'autre organe. */
export function nextLabel(ids: number[], cur: number): string | null {
  if (ids.length < 2) return null;
  const nx = nextInList(ids, cur);
  return 'Suivant ' + nx.rank + '/' + nx.total;
}

/** Rang de l'organe courant, pour le compteur « 2/16 » : 0 si absent. */
export function rankOf(ids: number[], cur: number): number { return ids.indexOf(cur) + 1; }

/** Les lignes d'état qui ne sont qu'un conseil et non l'état de la chose. */
const HINT = /^(?:Touche|Clique) pour/;

/** La ligne d'état la plus importante : une ligne rouge d'abord, puis une verte ; sinon null. */
export function statusLine(lines: FLine[]): FLine | null {
  for (const l of lines) if (l.cls === 'vx-tip-bad' && !HINT.test(l.t)) return l;
  for (const l of lines) if (l.cls === 'vx-tip-ok' && !HINT.test(l.t)) return l;
  return null;
}

export interface Hp { cur: number; max: number }

/** Lit « Vie : 240 / 240 » (les espaces des milliers sont ignorés). */
export function parseHp(t: string): Hp | null {
  const m = /^Vie : ([\d\s  ]+)\s*\/\s*([\d\s  ]+)$/.exec(t);
  if (!m) return null;
  const cur = Number(m[1].replace(/\D/g, '')), max = Number(m[2].replace(/\D/g, ''));
  return max > 0 ? { cur, max } : null;
}

export interface Split { title: string; hp: Hp | null; status: FLine | null; body: FLine[] }

/** Découpe les lignes de l'infobulle : titre, vie, ligne d'état, et le reste (sans les conseils d'usage). */
export function splitLines(lines: FLine[]): Split {
  let title = '';
  let hp: Hp | null = null;
  const status = statusLine(lines);
  const body: FLine[] = [];
  for (const l of lines) {
    if (!title && l.cls === 'vx-tip-h') { title = l.t; continue; }
    const q: Hp | null = !hp ? parseHp(l.t) : null;
    if (q) { hp = q; continue; }
    if (l === status || HINT.test(l.t)) continue;
    body.push(l);
  }
  return { title, hp, status, body };
}

/** Ce que la fiche affiche. `subject` change quand le sujet change (la fiche se replie alors). */
export interface FicheModel {
  subject: string;
  /** organe montré (icône), ou null */
  organ: OrganId | null;
  title: string;
  hp: Hp | null;
  status: FLine | null;
  desc: string;
  /** lignes du détail (« Plus ») */
  more: string[];
  /** libellé de « Suivant », ou null */
  next: string | null;
  tune: boolean;
  codex: boolean;
  remove: boolean;
  /** droit à l'erreur : « Annulable encore 14 s » pour un organe frais */
  annulable?: string;
  /** couveuse ou matrice : éclosion et posture (sim-06) */
  orders?: ConsigneModel | null;
  /** « Le même » : reprend l'outil de cet organe */
  same?: boolean;
  /** libellé de « Copier le groupe (n) », absent si moins de 2 organes */
  copier?: string;
  /** libellé de « Coller : ... », absent si le carnet est vide */
  coller?: string;
  /** « Autre plan » : plusieurs plans gardés */
  autrePlan?: boolean;
  /** « Pousser ici » : prépare un tracé vers cette tuile */
  pousser?: boolean;
  /** Pont aérien prêt : libellé du bouton qui arme la visée de l'autre rive */
  pont?: string;
}

export interface FicheActions {
  close(): void;
  tune(): void;
  next(): void;
  codex(): void;
  remove(): void;
  /** consigne d'une couveuse ou d'une matrice : ce qui éclot et / ou la posture */
  order(hatch?: CreatureId, posture?: PostureId): void;
  /** « Envoyer au drapeau » : 'poser' passe en mode pose du drapeau propre, 'general' le retire */
  drapeau(mode: 'poser' | 'general'): void;
  /** applique la consigne affichée à toutes les autres couveuses (ou matrices) */
  orderAll(): void;
  /** objectif d'épargne : la méga-bibitte choisie en éclosion */
  epargner(c: CibleEpargne): void;
  /** plans à coller : outil du même organe, copie du groupe, collage, plan suivant */
  same(): void;
  /** « Pousser ici » : prépare un tracé vers la tuile */
  push(): void;
  /** Pont aérien : arme la visée de l'autre rive */
  pont?(): void;
  copyPlan(): void;
  pastePlan(): void;
  nextPlan(): void;
  /** crée l'icône d'un organe (canvas de 72 px) */
  icon(organ: OrganId): HTMLElement;
}

/** Le panneau DOM : titre et vie, état, description, « Plus », actions de 44 px. */
export class Fiche {
  readonly el: HTMLElement;
  private act: FicheActions;
  private ico: HTMLElement; private title: HTMLElement; private hpBox: HTMLElement; private hpTxt: HTMLElement; private hpFill: HTMLElement;
  private status: HTMLElement; private fresh: HTMLElement; private desc: HTMLElement; private moreBox: HTMLElement; private moreBtn: HTMLButtonElement;
  private bTune: HTMLButtonElement; private bNext: HTMLButtonElement; private bCodex: HTMLButtonElement; private bRemove: HTMLButtonElement;
  private bPont: HTMLButtonElement; private bPush: HTMLButtonElement; private bSame: HTMLButtonElement; private bCopy: HTMLButtonElement; private bPaste: HTMLButtonElement; private bOther: HTMLButtonElement;
  private subject = ''; private key = ''; private expanded = false; private isOrgan = false;
  private sum: HTMLElement; private ordBox: HTMLElement; private bOrd: HTMLButtonElement;
  private ordOpen = false; private hasOrd = false;

  constructor(parent: HTMLElement, act: FicheActions) {
    this.act = act;
    this.el = h('div', 'vx-fiche vx-panel', undefined, parent);
    this.el.hidden = true;
    const head = h('div', 'vx-fiche-head', undefined, this.el);
    this.ico = h('span', 'vx-fiche-ico', undefined, head);
    const id = h('div', 'vx-fiche-id', undefined, head);
    this.title = h('b', 'vx-fiche-title', '', id);
    this.hpBox = h('div', 'vx-fiche-hp', undefined, id);
    this.hpTxt = h('span', 'vx-fiche-hptxt', '', this.hpBox);
    const bar = h('span', 'vx-fiche-bar', undefined, this.hpBox);
    this.hpFill = h('i', undefined, undefined, bar);
    this.moreBtn = h('button', 'vx-btn vx-fiche-plus', 'Plus', head);
    this.moreBtn.addEventListener('click', () => { this.expanded = !this.expanded; this.applyMore(); });
    const x = h('button', 'vx-mode-x vx-fiche-x', undefined, head);
    x.setAttribute('aria-label', 'Fermer la fiche');
    x.title = 'Fermer la fiche';
    x.addEventListener('click', () => this.act.close());
    const main = h('div', 'vx-fiche-main', undefined, this.el);
    this.status = h('div', 'vx-fiche-status', '', main);
    this.fresh = h('div', 'vx-fiche-fresh', '', main);
    this.fresh.hidden = true;
    this.desc = h('p', 'vx-fiche-desc', '', main);
    this.sum = h('div', 'vx-fiche-sum', '', main);
    this.sum.hidden = true;
    this.moreBox = h('div', 'vx-fiche-more', undefined, main);
    this.moreBox.hidden = true;
    this.ordBox = h('div', 'vx-fiche-ord', undefined, this.el);
    this.ordBox.hidden = true;
    const acts = h('div', 'vx-fiche-acts', undefined, this.el);
    const btn = (label: string, fn: () => void): HTMLButtonElement => {
      const b = h('button', 'vx-btn vx-fiche-btn', label, acts);
      b.addEventListener('click', fn);
      return b;
    };
    this.bPush = btn(LIBELLE_POUSSER_ICI, () => this.act.push());
    this.bPont = btn('Lancer le pont', () => { if (this.act.pont) this.act.pont(); });
    this.bTune = btn('Régler', () => this.act.tune());
    this.bOrd = btn('Consigne', () => { this.ordOpen = !this.ordOpen; this.applyOrd(); });
    this.bNext = btn('Suivant', () => this.act.next());
    this.bSame = btn('Le même', () => this.act.same());
    this.bCopy = btn('Copier le groupe', () => this.act.copyPlan());
    this.bPaste = btn('Coller', () => this.act.pastePlan());
    this.bOther = btn('Autre plan', () => this.act.nextPlan());
    this.bCodex = btn('Codex', () => this.act.codex());
    this.bRemove = btn('Retirer', () => this.act.remove());
    this.bRemove.classList.add('vx-danger');
  }

  get shown(): boolean { return !this.el.hidden; }

  hide(): void { this.el.hidden = true; this.subject = ''; this.key = ''; this.expanded = false; this.ordOpen = false; }

  /** Le panneau de consigne remplace le texte de la fiche tant qu'il est ouvert. */
  private applyOrd(): void {
    const open = this.hasOrd && this.ordOpen;
    this.ordBox.hidden = !open;
    this.el.classList.toggle('vx-fiche-ordopen', open);
    this.bOrd.textContent = open ? 'Retour' : 'Consigne';
    this.bOrd.classList.toggle('vx-on', open);
  }

  /** Reconstruit les boutons d'éclosion et de posture (largeur pleine, 44 px au moins). */
  private buildOrders(c: ConsigneModel): void {
    const b = this.ordBox;
    b.textContent = '';
    const row = (label: string, parent: HTMLElement, cls = ''): HTMLElement => {
      h('div', 'vx-ord-label', label, parent);
      return h('div', 'vx-ord-row' + cls, undefined, parent);
    };
    if (c.eclosion.length > 1) {
      const r = row('Éclosion', b);
      for (const e of c.eclosion) {
        const bt = h('button', 'vx-btn vx-ord-btn' + (e.actif ? ' vx-on' : ''), undefined, r);
        h('b', undefined, e.name, bt);
        if (e.cout) h('small', undefined, e.cout, bt);
        bt.setAttribute('aria-pressed', e.actif ? 'true' : 'false');
        bt.title = e.verrou ?? e.name + (e.cout ? ' : ' + e.cout : '');
        if (e.verrou) { bt.disabled = true; bt.setAttribute('aria-disabled', 'true'); h('small', undefined, e.verrou, bt); }
        bt.addEventListener('click', () => this.act.order(e.id, undefined));
      }
    }
    const r2 = row('Posture', b, ' vx-ord-post');
    for (const p of c.postures) {
      const bt = h('button', 'vx-btn vx-ord-btn' + (p.actif ? ' vx-on' : ''), p.name, r2);
      bt.setAttribute('aria-pressed', p.actif ? 'true' : 'false');
      bt.addEventListener('click', () => this.act.order(undefined, p.id));
    }
    h('p', 'vx-ord-desc', c.desc, b);
    const r3 = row('Envoyer au drapeau', b);
    const bg = h('button', 'vx-btn vx-ord-btn' + (!c.drapeau.propre ? ' vx-on' : ''), 'Drapeau général', r3);
    bg.setAttribute('aria-pressed', !c.drapeau.propre ? 'true' : 'false');
    bg.title = 'Les créatures de cette couveuse suivent le drapeau général (outil Ralliement).';
    bg.addEventListener('click', () => this.act.drapeau('general'));
    const bp = h('button', 'vx-btn vx-ord-btn' + (c.drapeau.propre ? ' vx-on' : ''), c.drapeau.poser, r3);
    bp.setAttribute('aria-pressed', c.drapeau.propre ? 'true' : 'false');
    bp.title = gesteVerbe(true) + ' un point de la carte : seules les créatures de cette couveuse s’y rallient.';
    bp.addEventListener('click', () => this.act.drapeau('poser'));
    h('p', 'vx-ord-desc', c.drapeau.texte, b);
    if (c.epargne) {
      const ep = c.epargne;
      const bt = h('button', 'vx-btn vx-ord-btn vx-ord-epargne' + (ep.actif ? ' vx-on' : ''), ep.actif ? 'Épargne en cours : ' + ep.nom : 'Épargner pour : ' + ep.nom, b);
      bt.title = 'Garde de côté le prix de l’éclosion : nodules, glandes et méga-bibittes concurrentes n’y touchent plus.';
      bt.disabled = ep.actif;
      bt.addEventListener('click', () => this.act.epargner(ep.cible));
    }
    if (c.tous) {
      const all = h('button', 'vx-btn vx-ord-btn vx-ord-all', c.tous, b);
      all.addEventListener('click', () => this.act.orderAll());
    }
  }

  private applyMore(): void {
    const has = this.moreBox.childElementCount > 0;
    this.moreBtn.hidden = !has;
    this.moreBox.hidden = !has || !this.expanded;
    this.moreBtn.textContent = this.expanded ? 'Moins' : 'Plus';
    this.el.classList.toggle('vx-fiche-open', has && this.expanded);
    this.desc.classList.toggle('vx-clamp', this.isOrgan && !(has && this.expanded));
  }

  /** Affiche ou rafraîchit la fiche ; le DOM n'est reconstruit que si le texte a changé. */
  show(m: FicheModel): void {
    const fresh = this.el.hidden || m.subject !== this.subject;
    if (fresh) { this.subject = m.subject; this.expanded = false; this.key = ''; this.ico.textContent = ''; if (m.organ) this.ico.appendChild(this.act.icon(m.organ)); this.ico.hidden = !m.organ; }
    this.el.hidden = false;
    const key = [m.title, m.hp ? m.hp.cur + '/' + m.hp.max : '', m.status ? m.status.cls + m.status.t : '', m.desc, m.more.join('\n'), m.next, m.tune, m.codex, m.remove, m.annulable || '', m.same ? 's' : '', m.copier || '', m.coller || '', m.autrePlan ? 'a' : '', m.pousser ? 'p' : '', m.pont || '', m.orders ? m.orders.resume + m.orders.autres + m.orders.drapeau.propre + m.orders.drapeau.general + m.orders.postures.map((p) => p.id + p.actif).join() + m.orders.eclosion.map((e) => e.id + e.actif + (e.verrou ? 'v' : '')).join() + (m.orders.epargne ? 'e' + m.orders.epargne.cible.id + m.orders.epargne.actif : '') : ''].join('|');
    if (key === this.key) return;
    this.key = key;
    this.isOrgan = !!m.organ;
    setText(this.title, m.title);
    this.hpBox.hidden = !m.hp;
    if (m.hp) {
      setText(this.hpTxt, 'Vie ' + m.hp.cur + ' / ' + m.hp.max);
      this.hpFill.style.width = Math.max(0, Math.min(100, (m.hp.cur / m.hp.max) * 100)).toFixed(1) + '%';
      this.hpBox.classList.toggle('vx-low', m.hp.cur / m.hp.max < 0.35);
    }
    this.status.hidden = !m.status;
    if (m.status) { setText(this.status, m.status.t); this.status.className = 'vx-fiche-status ' + (m.status.cls === 'vx-tip-bad' ? 'vx-bad' : 'vx-ok'); }
    this.fresh.hidden = !m.annulable;
    setText(this.fresh, m.annulable || '');
    this.desc.hidden = !m.desc;
    setText(this.desc, m.desc);
    this.moreBox.textContent = '';
    for (const t of m.more) h('div', undefined, t, this.moreBox);
    this.applyMore();
    this.bPush.hidden = !m.pousser;
    this.bPont.hidden = !m.pont;
    if (m.pont) setText(this.bPont, m.pont);
    this.bTune.hidden = !m.tune;
    this.bNext.hidden = !m.next;
    if (m.next) setText(this.bNext, m.next);
    this.bSame.hidden = !m.same;
    this.bCopy.hidden = !m.copier;
    if (m.copier) setText(this.bCopy, m.copier);
    this.bPaste.hidden = !m.coller;
    if (m.coller) setText(this.bPaste, m.coller);
    this.bOther.hidden = !m.autrePlan;
    this.bCodex.hidden = !m.codex;
    this.bRemove.hidden = !m.remove;
    // consigne : résumé toujours visible, boutons dans un panneau qu'on ouvre
    this.hasOrd = !!m.orders;
    this.bOrd.hidden = !m.orders;
    this.sum.hidden = !m.orders;
    if (m.orders) { setText(this.sum, m.orders.resume); this.buildOrders(m.orders); } else { this.ordBox.textContent = ''; this.ordOpen = false; }
    this.applyOrd();
  }
}
