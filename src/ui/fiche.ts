/**
 * Fiche d'inspection fixe et choix de ce qu'on touche. Logique pure (choix de l'organe, ordre de « Suivant »,
 * choix de la ligne d'état, découpage des lignes de l'infobulle) et le panneau DOM `Fiche`, toujours au même
 * endroit, qui reste tant qu'on ne la ferme pas.
 */
import type { OrganId } from '../sim/types';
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
const HINT = /^Touche pour/;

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
}

export interface FicheActions {
  close(): void;
  tune(): void;
  next(): void;
  codex(): void;
  remove(): void;
  /** crée l'icône d'un organe (canvas de 72 px) */
  icon(organ: OrganId): HTMLElement;
}

/** Le panneau DOM : titre et vie, état, description, « Plus », actions de 44 px. */
export class Fiche {
  readonly el: HTMLElement;
  private act: FicheActions;
  private ico: HTMLElement; private title: HTMLElement; private hpBox: HTMLElement; private hpTxt: HTMLElement; private hpFill: HTMLElement;
  private status: HTMLElement; private desc: HTMLElement; private moreBox: HTMLElement; private moreBtn: HTMLButtonElement;
  private bTune: HTMLButtonElement; private bNext: HTMLButtonElement; private bCodex: HTMLButtonElement; private bRemove: HTMLButtonElement;
  private subject = ''; private key = ''; private expanded = false; private isOrgan = false;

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
    this.desc = h('p', 'vx-fiche-desc', '', main);
    this.moreBox = h('div', 'vx-fiche-more', undefined, main);
    this.moreBox.hidden = true;
    const acts = h('div', 'vx-fiche-acts', undefined, this.el);
    const btn = (label: string, fn: () => void): HTMLButtonElement => {
      const b = h('button', 'vx-btn vx-fiche-btn', label, acts);
      b.addEventListener('click', fn);
      return b;
    };
    this.bTune = btn('Régler', () => this.act.tune());
    this.bNext = btn('Suivant', () => this.act.next());
    this.bCodex = btn('Codex', () => this.act.codex());
    this.bRemove = btn('Retirer', () => this.act.remove());
    this.bRemove.classList.add('vx-danger');
  }

  get shown(): boolean { return !this.el.hidden; }

  hide(): void { this.el.hidden = true; this.subject = ''; this.key = ''; this.expanded = false; }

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
    const key = [m.title, m.hp ? m.hp.cur + '/' + m.hp.max : '', m.status ? m.status.cls + m.status.t : '', m.desc, m.more.join('\n'), m.next, m.tune, m.codex, m.remove].join('|');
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
    this.desc.hidden = !m.desc;
    setText(this.desc, m.desc);
    this.moreBox.textContent = '';
    for (const t of m.more) h('div', undefined, t, this.moreBox);
    this.applyMore();
    this.bTune.hidden = !m.tune;
    this.bNext.hidden = !m.next;
    if (m.next) setText(this.bNext, m.next);
    this.bCodex.hidden = !m.codex;
    this.bRemove.hidden = !m.remove;
  }
}
