/**
 * Fiche de réglage d'un organe de traitement (digesteur, glande) : débit, recette,
 * débit réel et raison d'un ralentissement. Ancrée en bas sur téléphone, près de l'organe sinon.
 */
import { DIGESTS, GLAND_RESERVE, ITEMS, ORGANS, RECIPES } from '../content/content';
import { isTunable } from '../sim/organs';
import type { Command, CmdResult, GameState, Organ, OrganId } from '../sim/types';
import { h, setText } from './dom';
import { costWords, num } from './widgets';

export interface TuneActions {
  command(cmd: Command): CmdResult;
  goto(x: number, y: number): void;
}

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

export const tunable = (type: OrganId): boolean => { try { return isTunable(type); } catch { return ORGANS[type]?.maxRate !== undefined; } };

/** Ce que fait l'organe avec son réglage courant, en clair. */
export function tuneSummary(o: Organ): string {
  if (o.type === 'glande') {
    const r = RECIPES[o.recipe ?? 0] || RECIPES[0];
    return costWords(r.in) + ' donnent 1 ' + low(ITEMS[r.out].name);
  }
  const d = o.recipe !== undefined && o.recipe >= 0 ? DIGESTS[o.recipe] : undefined;
  if (d) return '1 ' + low(ITEMS[d.in].name) + ' donne 1 ' + low(ITEMS[d.out].name);
  return DIGESTS.map((x) => '1 ' + low(ITEMS[x.in].name) + ' donne 1 ' + low(ITEMS[x.out].name)).join(', ');
}

export function organRate(o: Organ): number {
  const max = ORGANS[o.type].maxRate || 0;
  return o.rate === undefined ? max : Math.max(0, Math.min(max, o.rate));
}

/** Pourquoi l'organe tourne en dessous de son réglage, ou chaîne vide. */
export function idleReason(o: Organ): string {
  if (!o.connected || o.idle === 'coupe') return 'coupé du réseau : rebranche le tapis vivant jusqu’à lui';
  if (o.building > 0) return 'encore en croissance';
  if (o.idle === 'stock') return o.type === 'glande' ? 'il manque un ingrédient dans le stock' : 'plus de minerai brut dans le stock';
  if (o.idle === 'reserve') return 'réserve de biomasse atteinte (ou épargne en cours) : il laisse ' + GLAND_RESERVE + ' de biomasse au stock';
  return '';
}

export class TuneSheet {
  readonly el: HTMLElement;
  private act: TuneActions;
  private id = 0;
  private title: HTMLElement; private what: HTMLElement; private choices: HTMLElement;
  private range: HTMLInputElement; private value: HTMLElement; private real: HTMLElement; private all: HTMLButtonElement;
  private key = '';

  constructor(parent: HTMLElement, act: TuneActions) {
    this.act = act;
    this.el = h('div', 'vx-tune vx-panel', undefined, parent);
    this.el.hidden = true;
    const head = h('div', 'vx-tune-head', undefined, this.el);
    this.title = h('b', 'vx-tune-title', '', head);
    // « Appliquer à toutes » dans la ligne de titre : la fiche gagne une rangée
    this.all = h('button', 'vx-btn vx-tune-all', '', head);
    this.all.addEventListener('click', () => this.applyAll());
    const x = h('button', 'vx-mode-x', undefined, head);
    x.setAttribute('aria-label', 'Fermer la fiche');
    x.addEventListener('click', () => this.close());
    this.what = h('p', 'vx-tune-what', '', this.el);
    this.choices = h('div', 'vx-tune-choices', undefined, this.el);
    const row = h('div', 'vx-tune-rate', undefined, this.el);
    const btn = (label: string, cls: string, fn: () => void): HTMLButtonElement => {
      const b = h('button', 'vx-btn ' + cls, label, row);
      b.addEventListener('click', fn);
      return b;
    };
    btn('Arrêt', 'vx-tune-stop', () => this.setRate(0));
    btn('-', 'vx-tune-step', () => this.step(-0.1)).setAttribute('aria-label', 'Réduire le débit');
    this.range = h('input', 'vx-range vx-tune-range', undefined, row);
    this.range.type = 'range'; this.range.min = '0'; this.range.step = '0.1';
    this.range.setAttribute('aria-label', 'Débit');
    this.range.addEventListener('input', () => this.setRate(Number(this.range.value)));
    btn('+', 'vx-tune-step', () => this.step(0.1)).setAttribute('aria-label', 'Augmenter le débit');
    btn('Max', 'vx-tune-max', () => this.setRate(Number(this.range.max)));
    // « Réglage » et « Débit réel » sur une seule ligne
    const info = h('div', 'vx-tune-info', undefined, this.el);
    this.value = h('span', 'vx-tune-value', '', info);
    this.real = h('span', 'vx-tune-real', '', info);
  }

  get openId(): number { return this.el.hidden ? 0 : this.id; }

  /** Ouvre la fiche de l'organe. at : position à l'écran de l'organe, pour l'ancrer à côté sur grand écran. */
  open(o: Organ, at?: { x: number; y: number }): void {
    this.id = o.id;
    this.key = '';
    this.el.hidden = false;
    const root = this.el.parentElement as HTMLElement;
    const wide = root.clientWidth > 720 && root.clientHeight > 520;
    this.el.classList.toggle('vx-tune-float', wide && !!at);
    if (wide && at) {
      const w = 340;
      this.el.style.left = Math.max(8, Math.min(root.clientWidth - w - 8, at.x + 26)) + 'px';
      this.el.style.top = Math.max(60, Math.min(root.clientHeight - 330, at.y - 90)) + 'px';
    } else { this.el.style.left = ''; this.el.style.top = ''; }
  }

  close(): void { this.el.hidden = true; this.id = 0; }

  private organ: Organ | null = null;
  private state: GameState | null = null;

  private setRate(v: number): void {
    const o = this.organ;
    if (!o) return;
    const max = ORGANS[o.type].maxRate || 0;
    const rate = Math.round(Math.max(0, Math.min(max, v)) * 10) / 10;
    this.act.command({ type: 'regler', id: o.id, rate } as Command);
    this.key = '';
    if (this.state) this.update(this.state);
  }
  private step(d: number): void { if (this.organ) this.setRate(organRate(this.organ) + d); }
  private setRecipe(i: number): void {
    const o = this.organ;
    if (!o) return;
    this.act.command({ type: 'regler', id: o.id, recipe: i } as Command);
    this.key = '';
    if (this.state) this.update(this.state);
  }
  private applyAll(): void {
    const o = this.organ, s = this.state;
    if (!o || !s) return;
    const rate = organRate(o);
    for (const x of s.organs.values()) {
      if (x.type !== o.type || x.id === o.id) continue;
      this.act.command({ type: 'regler', id: x.id, rate, recipe: o.recipe === undefined ? (o.type === 'glande' ? 0 : -1) : o.recipe } as Command);
    }
    this.key = '';
    this.update(s);
  }

  update(state: GameState): void {
    if (this.el.hidden) return;
    const o = state.organs.get(this.id);
    if (!o || !tunable(o.type)) { this.close(); return; }
    this.organ = o; this.state = state;
    const def = ORGANS[o.type];
    const max = def.maxRate || 0, rate = organRate(o);
    const actual = o.actual || 0;
    let same = 0;
    for (const x of state.organs.values()) if (x.type === o.type) same++;
    const key = [o.id, rate, o.recipe, Math.round(actual * 10), o.idle, o.connected, o.building > 0, same].join('|');
    if (key === this.key) return;
    this.key = key;
    setText(this.title, def.name);
    setText(this.what, tuneSummary(o).replace(/^./, (c) => c.toUpperCase()) + '.');
    // choix de la recette (glande) ou de ce qui est digéré (digesteur)
    this.choices.textContent = '';
    const cur = o.recipe === undefined ? (o.type === 'glande' ? 0 : -1) : o.recipe;
    const chip = (i: number, name: string, detail: string): void => {
      const b = h('button', 'vx-tune-chip' + (cur === i ? ' vx-on' : ''), undefined, this.choices);
      h('b', undefined, name, b);
      if (detail) h('span', undefined, detail, b);
      b.addEventListener('click', () => this.setRecipe(i));
    };
    if (o.type === 'glande') RECIPES.forEach((r, i) => chip(i, ITEMS[r.out].name, costWords(r.in)));
    else { chip(-1, 'Tout', 'tout minerai'); DIGESTS.forEach((d, i) => chip(i, ITEMS[d.out].name, 'seulement le ' + low(ITEMS[d.in].name))); }
    this.range.max = String(max);
    if (Number(this.range.value) !== rate) this.range.value = String(rate);
    setText(this.value, rate <= 0 ? 'Réglage : à l’arrêt.' : 'Réglage : ' + num(rate, 1) + ' par seconde (maximum ' + num(max, 1) + ').');
    const why = idleReason(o);
    const slow = rate > 0 && actual < rate - 0.05;
    setText(this.real, 'Débit réel : ' + num(actual, 1) + ' par seconde' + (slow && why ? ' : ' + why + '.' : rate > 0 && !slow ? ', il suit le réglage.' : '.'));
    this.real.className = 'vx-tune-real' + (rate <= 0 ? ' vx-off' : slow ? ' vx-slow' : ' vx-ok');
    this.all.hidden = same < 2;
    setText(this.all, 'Appliquer à toutes (' + same + ')');
    this.all.title = 'Appliquer à ' + (o.type === 'glande' ? 'toutes les glandes' : 'tous les digesteurs') + ' (' + same + ')';
  }
}
