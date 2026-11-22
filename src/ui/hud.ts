/**
 * Interface : bandeau du haut, barre d'outils, panneaux, messages.
 * Tout le DOM est construit une fois puis mis à jour sur place.
 */
import {
  EVOLUTIONS, GAME_NAME, HUMANS, ITEMS, ITEM_ORDER, ORGANS, ORGAN_ORDER, STAGE_NAMES, TENTACLE,
} from '../content/content';
import type { EvolutionDef } from '../content/content';
import { NodeKind, TPS } from '../sim/types';
import type { CmdResult, Cost, GameState, HumanId, ItemId, OrganId } from '../sim/types';
import { canEvolve, evolutionCost } from '../sim/evolution';
import { previewWave } from '../sim/waves';
import { drawOrgan, drawRemoveIcon, drawTentacleIcon } from '../render/shapes';
import { compass, fmt, fmtDuration, fmtTime, h, setClass, setText } from './dom';

export type Tool =
  | { kind: 'aucun' }
  | { kind: 'tentacule' }
  | { kind: 'organe'; organ: OrganId }
  | { kind: 'retirer' };

export interface HudActions {
  setSpeed(n: number): void;
  selectTool(t: Tool): void;
  buy(id: string): CmdResult;
  goto(x: number, y: number): void;
  newGame(): void;
  saveNow(): boolean;
  loadLast(): boolean;
  hasSave(): boolean;
  exportText(): string;
  /** renvoie un message d'erreur, ou null si le chargement a réussi */
  importText(text: string): string | null;
}

export interface TipLine { t: string; cls?: string }

interface Objective { text: string; test: (s: GameState) => boolean }

const OBJECTIVES: Objective[] = [
  { text: "Trace un tentacule du cerveau jusqu'à un arbre", test: (s) => { for (const g of s.segments.values()) if (g.rooted) return true; return s.stats.absorbed.biomasse > 0; } },
  { text: 'Dévore un animal : il suffit qu’il passe près du tapis vivant', test: (s) => s.stats.animalsEaten > 0 },
  { text: 'Trouve un gisement de fer et relie-le', test: (s) => s.stats.absorbed.minerai_fer > 0 },
  { text: 'Pose une épine sur le tapis vivant', test: (s) => { for (const o of s.organs.values()) if (o.type === 'epine') return true; return false; } },
  { text: 'Atteins le stade Racine (panneau Évolution)', test: (s) => s.evo.stage >= 2 },
  { text: 'Survis au premier assaut', test: (s) => s.waves.number > 2 || (s.waves.number === 2 && s.waves.phase === 'calme') },
  { text: 'Greffe un digesteur sur un tentacule qui porte du minerai', test: (s) => { for (const o of s.organs.values()) if (o.type === 'digesteur') return true; return false; } },
  { text: "Trouve de l'or, plus loin du cerveau", test: (s) => s.stats.absorbed.minerai_or > 0 },
  { text: 'Atteins le stade Ganglion', test: (s) => s.evo.stage >= 3 },
  { text: 'Capte un évent de méthane', test: (s) => s.stats.absorbed.methane > 0 },
  { text: "Trouve une veine d'ichor", test: (s) => s.stats.absorbed.ichor > 0 },
  { text: 'Atteins le stade Cortex', test: (s) => s.evo.stage >= 4 },
];

const BRANCHES: { id: EvolutionDef['branch']; name: string }[] = [
  { id: 'cerveau', name: 'Cerveau' },
  { id: 'tentacules', name: 'Tentacules' },
  { id: 'defense', name: 'Défense' },
  { id: 'creatures', name: 'Créatures' },
];

const KEYS: [string, string][] = [
  ['ZQSD, WASD, flèches', 'déplacer la vue'],
  ['Clic droit ou molette enfoncée', 'glisser la vue'],
  ['Molette', 'zoom sur le curseur'],
  ['1 à 8', 'choisir un outil'],
  ['Échap', 'aucun outil, fermer un panneau'],
  ['Espace', 'pause'],
  ['E', 'panneau Évolution'],
  ['C ou Origine', 'recentrer sur le cerveau'],
  ['M', 'menu'],
];

function costChips(parent: HTMLElement, cost: Cost): Map<ItemId, HTMLElement> {
  const map = new Map<ItemId, HTMLElement>();
  for (const id of ITEM_ORDER) {
    const n = cost[id];
    if (!n) continue;
    const c = h('span', 'vx-cost', undefined, parent);
    c.title = ITEMS[id].name;
    const dot = h('i', 'vx-dot', undefined, c);
    dot.style.background = ITEMS[id].color;
    h('b', undefined, fmt(Math.ceil(n)), c);
    map.set(id, c);
  }
  return map;
}

function icon(draw: (g: CanvasRenderingContext2D, x: number, y: number, u: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 72; c.height = 72; c.className = 'vx-icon';
  const g = c.getContext('2d')!;
  draw(g, 36, 36, 62);
  return c;
}

interface EvoCard {
  def: EvolutionDef; root: HTMLElement; name: HTMLElement; costBox: HTMLElement; status: HTMLElement;
  btn: HTMLButtonElement; costKey: string;
}

interface ToolBtn { tool: Tool; btn: HTMLButtonElement; note: HTMLElement; chips: Map<ItemId, HTMLElement> | null; organ: OrganId | null }

export class Hud {
  private root: HTMLElement;
  private act: HudActions;
  private seen = new Set<ItemId>();
  private stockEls = new Map<ItemId, { chip: HTMLElement; num: HTMLElement }>();
  private stage!: HTMLElement;
  private hpFill!: HTMLElement; private hpNum!: HTMLElement; private hpBox!: HTMLElement;
  private alerte!: HTMLElement;
  private speedBtns: HTMLButtonElement[] = [];
  private evoBtn!: HTMLButtonElement;
  private tools: ToolBtn[] = [];
  private waveTitle!: HTMLElement; private wavePhase!: HTMLElement; private waveDir!: HTMLElement;
  private waveComp!: HTMLElement; private wavePanel!: HTMLElement; private waveCompKey = '';
  private objPanel!: HTMLElement; private objList!: HTMLElement; private objCount!: HTMLElement;
  private objDone: boolean[] = OBJECTIVES.map(() => false);
  private objKey = '';
  private toasts!: HTMLElement;
  private bannerEl!: HTMLElement; private bannerTimer = 0;
  private tipEl!: HTMLElement;
  private modal!: HTMLElement;
  private evoPanel!: HTMLElement; private evoCards: EvoCard[] = []; private evoStage!: HTMLElement;
  private menuPanel!: HTMLElement; private menuStatus!: HTMLElement; private menuText!: HTMLTextAreaElement;
  private confirmBox!: HTMLElement;
  private defeatPanel!: HTMLElement; private defeatStats!: HTMLElement; private defeatReload!: HTMLButtonElement;
  private errorEl!: HTMLElement;
  private lastToast = new Map<string, { el: HTMLElement; at: number; n: number; base: string }>();
  open: 'aucun' | 'evolution' | 'menu' | 'defaite' = 'aucun';

  constructor(root: HTMLElement, actions: HudActions, minimap: HTMLCanvasElement) {
    this.root = root; this.act = actions;
    this.buildTop();
    this.buildSide();
    this.buildToolbar();
    const mm = h('div', 'vx-minimap vx-panel', undefined, root);
    mm.appendChild(minimap);
    this.toasts = h('div', 'vx-toasts', undefined, root);
    this.bannerEl = h('div', 'vx-banner', undefined, root);
    this.tipEl = h('div', 'vx-tip', undefined, root);
    this.buildModals();
    this.errorEl = h('div', 'vx-error', undefined, root);
  }

  // ------------------------------------------------------------ construction
  private buildTop(): void {
    const top = h('div', 'vx-top', undefined, this.root);
    const brand = h('div', 'vx-brand vx-panel', undefined, top);
    h('span', 'vx-title', GAME_NAME, brand);
    this.stage = h('span', 'vx-stage', '', brand);

    const stock = h('div', 'vx-stock vx-panel', undefined, top);
    for (const id of ITEM_ORDER) {
      const chip = h('span', 'vx-chip', undefined, stock);
      chip.title = ITEMS[id].name + ' : ' + ITEMS[id].desc;
      const dot = h('i', 'vx-dot', undefined, chip);
      dot.style.background = ITEMS[id].color;
      h('span', 'vx-chip-name', ITEMS[id].name, chip);
      const num = h('b', undefined, '0', chip);
      this.stockEls.set(id, { chip, num });
    }

    const status = h('div', 'vx-status vx-panel', undefined, top);
    this.hpBox = h('div', 'vx-hp', undefined, status);
    this.hpBox.title = 'Vie du cerveau-mère';
    h('span', 'vx-label', 'Cerveau', this.hpBox);
    const bar = h('span', 'vx-bar', undefined, this.hpBox);
    this.hpFill = h('i', undefined, undefined, bar);
    this.hpNum = h('b', undefined, '', this.hpBox);
    const al = h('div', 'vx-alerte', undefined, status);
    al.title = "Niveau d'alerte des humains : plus tu t'étends, plus les assauts sont lourds";
    h('span', 'vx-label', 'Alerte', al);
    this.alerte = h('b', undefined, '0', al);

    const ctr = h('div', 'vx-controls vx-panel', undefined, top);
    const sp = h('div', 'vx-speed', undefined, ctr);
    const labels: [number, string, string][] = [[0, 'II', 'Pause (Espace)'], [1, 'x1', 'Vitesse normale'], [2, 'x2', 'Vitesse double'], [4, 'x4', 'Vitesse quadruple']];
    for (const [n, label, title] of labels) {
      const b = h('button', 'vx-btn vx-speed-btn', label, sp);
      b.title = title; b.dataset.speed = String(n);
      b.addEventListener('click', () => this.act.setSpeed(n));
      this.speedBtns.push(b);
    }
    this.evoBtn = h('button', 'vx-btn vx-btn-evo', 'Évolution', ctr);
    this.evoBtn.title = 'Panneau Évolution (E)';
    this.evoBtn.addEventListener('click', () => this.toggle('evolution'));
    const menu = h('button', 'vx-btn', 'Menu', ctr);
    menu.title = 'Menu (M)';
    menu.addEventListener('click', () => this.toggle('menu'));
  }

  private buildSide(): void {
    const side = h('div', 'vx-side', undefined, this.root);
    // assauts
    this.wavePanel = h('div', 'vx-wave vx-panel', undefined, side);
    const head = h('div', 'vx-wave-head', undefined, this.wavePanel);
    this.waveTitle = h('span', 'vx-h', 'Assaut 1', head);
    this.wavePhase = h('span', 'vx-wave-phase', '', head);
    this.waveDir = h('div', 'vx-wave-dir', '', this.wavePanel);
    this.waveComp = h('div', 'vx-wave-comp', '', this.wavePanel);
    // objectifs
    this.objPanel = h('div', 'vx-obj vx-panel', undefined, side);
    const oh = h('button', 'vx-obj-head', undefined, this.objPanel);
    h('span', 'vx-h', 'Objectifs', oh);
    this.objCount = h('span', 'vx-obj-count', '', oh);
    oh.addEventListener('click', () => this.objPanel.classList.toggle('vx-folded'));
    const body = h('div', 'vx-obj-body', undefined, this.objPanel);
    h('p', 'vx-rule', 'Règle clé : rien ne pousse sans biomasse. Absorbe des arbres et dévore la faune avant de t’étendre.', body);
    this.objList = h('ul', 'vx-obj-list', undefined, body);
  }

  private buildToolbar(): void {
    const bar = h('div', 'vx-toolbar vx-panel', undefined, this.root);
    const add = (tool: Tool, key: string, name: string, title: string, ic: HTMLCanvasElement, cost: Cost | null, organ: OrganId | null): void => {
      const b = h('button', 'vx-tool', undefined, bar);
      b.title = title;
      h('span', 'vx-key', key, b);
      b.appendChild(ic);
      h('span', 'vx-tool-name', name, b);
      const note = h('span', 'vx-tool-note', undefined, b);
      let chips: Map<ItemId, HTMLElement> | null = null;
      if (cost) {
        const box = h('span', 'vx-tool-cost', undefined, b);
        chips = costChips(box, cost);
      }
      b.addEventListener('click', () => this.act.selectTool(tool));
      this.tools.push({ tool, btn: b, note, chips, organ });
    };
    add({ kind: 'tentacule' }, '1', 'Tentacule', 'Tentacule : clic sur une cible pour pousser depuis le point relié le plus proche, ou glisser depuis un segment précis.',
      icon(drawTentacleIcon), TENTACLE.cost, null);
    this.tools[0].note.textContent = 'par tuile';
    ORGAN_ORDER.forEach((id, i) => {
      const def = ORGANS[id];
      add({ kind: 'organe', organ: id }, String(i + 2), def.name, def.name + ' : ' + def.desc + (def.place === 'ligne' ? ' Se pose sur un tentacule.' : ' Se pose sur le tapis vivant.'),
        icon((g, x, y, u) => drawOrgan(g, id, x, y, u, 0, def.color)), def.cost, id);
    });
    add({ kind: 'retirer' }, String(ORGAN_ORDER.length + 2), 'Retirer', "Retirer : supprime l'organe ou le tentacule visé (et tout ce qui en dépend).",
      icon(drawRemoveIcon), null, null);
  }

  private buildModals(): void {
    this.modal = h('div', 'vx-modal', undefined, this.root);
    this.modal.addEventListener('pointerdown', (e) => { if (e.target === this.modal && this.open !== 'defaite') this.close(); });

    // ---- évolution
    this.evoPanel = h('div', 'vx-dialog vx-evo', undefined, this.modal);
    const eh = h('div', 'vx-dialog-head', undefined, this.evoPanel);
    h('h2', undefined, 'Évolution', eh);
    this.evoStage = h('span', 'vx-evo-stage', '', eh);
    const ex = h('button', 'vx-btn vx-close', 'Fermer', eh);
    ex.addEventListener('click', () => this.close());
    const grid = h('div', 'vx-evo-grid', undefined, this.evoPanel);
    for (const br of BRANCHES) {
      const col = h('section', 'vx-evo-col', undefined, grid);
      h('h3', undefined, br.name, col);
      for (const def of EVOLUTIONS.filter((e) => e.branch === br.id)) {
        const card = h('div', 'vx-card', undefined, col);
        const name = h('div', 'vx-card-name', def.name, card);
        h('div', 'vx-card-desc', def.desc, card);
        const foot = h('div', 'vx-card-foot', undefined, card);
        const costBox = h('span', 'vx-card-cost', undefined, foot);
        const status = h('span', 'vx-card-status', '', foot);
        const btn = h('button', 'vx-btn vx-btn-buy', def.toStage ? 'Évoluer' : 'Muter', foot);
        btn.addEventListener('click', () => {
          const r = this.act.buy(def.id);
          if (!r.ok) this.toast(r.reason || 'Évolution impossible.', 'bad');
        });
        this.evoCards.push({ def, root: card, name, costBox, status, btn, costKey: '' });
      }
    }

    // ---- menu
    this.menuPanel = h('div', 'vx-dialog vx-menu', undefined, this.modal);
    const mh = h('div', 'vx-dialog-head', undefined, this.menuPanel);
    h('h2', undefined, 'Menu', mh);
    const mx = h('button', 'vx-btn vx-close', 'Reprendre', mh);
    mx.addEventListener('click', () => this.close());
    const row = h('div', 'vx-menu-row', undefined, this.menuPanel);
    const save = h('button', 'vx-btn', 'Sauvegarder maintenant', row);
    save.addEventListener('click', () => this.status(this.act.saveNow() ? 'Partie sauvegardée.' : 'Sauvegarde impossible dans ce navigateur : utilise Exporter.'));
    const ng = h('button', 'vx-btn vx-btn-danger', 'Nouvelle partie', row);
    ng.addEventListener('click', () => { this.confirmBox.hidden = false; });
    this.confirmBox = h('div', 'vx-confirm', undefined, this.menuPanel);
    this.confirmBox.hidden = true;
    h('p', undefined, 'Recommencer depuis le début ? La partie en cours et sa sauvegarde seront remplacées.', this.confirmBox);
    const cr = h('div', 'vx-menu-row', undefined, this.confirmBox);
    const yes = h('button', 'vx-btn vx-btn-danger', 'Oui, nouvelle partie', cr);
    yes.addEventListener('click', () => { this.confirmBox.hidden = true; this.close(); this.act.newGame(); });
    const no = h('button', 'vx-btn', 'Annuler', cr);
    no.addEventListener('click', () => { this.confirmBox.hidden = true; });

    h('h3', undefined, 'Exporter ou importer une partie', this.menuPanel);
    h('p', 'vx-hint', 'Exporter produit un texte à copier et à garder. Pour importer, colle ce texte ci-dessous puis choisis Importer.', this.menuPanel);
    this.menuText = h('textarea', 'vx-text', undefined, this.menuPanel);
    this.menuText.spellcheck = false;
    this.menuText.placeholder = 'Le texte de sauvegarde apparaît ou se colle ici.';
    const io = h('div', 'vx-menu-row', undefined, this.menuPanel);
    const exp = h('button', 'vx-btn', 'Exporter', io);
    exp.addEventListener('click', () => {
      try { this.menuText.value = this.act.exportText(); this.status('Texte prêt : copie-le.'); }
      catch { this.status('Export impossible.'); }
    });
    const copy = h('button', 'vx-btn', 'Copier', io);
    copy.addEventListener('click', () => {
      if (!this.menuText.value) { try { this.menuText.value = this.act.exportText(); } catch { /* rien */ } }
      const text = this.menuText.value;
      const fallback = (): void => {
        this.menuText.focus(); this.menuText.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        this.status(ok ? 'Copié dans le presse-papiers.' : 'Texte sélectionné : copie-le avec Ctrl+C.');
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => this.status('Copié dans le presse-papiers.'), fallback);
        } else fallback();
      } catch { fallback(); }
    });
    const imp = h('button', 'vx-btn', 'Importer', io);
    imp.addEventListener('click', () => {
      const t = this.menuText.value.trim();
      if (!t) { this.status("Colle d'abord un texte de sauvegarde."); return; }
      const err = this.act.importText(t);
      if (err) this.status(err); else { this.status('Partie importée.'); this.close(); }
    });
    this.menuStatus = h('div', 'vx-menu-status', '', this.menuPanel);
    h('h3', undefined, 'Touches', this.menuPanel);
    const keys = h('dl', 'vx-keys', undefined, this.menuPanel);
    for (const [k, v] of KEYS) { h('dt', undefined, k, keys); h('dd', undefined, v, keys); }

    // ---- défaite
    this.defeatPanel = h('div', 'vx-dialog vx-defeat', undefined, this.modal);
    h('div', 'vx-defeat-kicker', 'Défaite', this.defeatPanel);
    h('h2', undefined, 'Le cerveau-mère est détruit', this.defeatPanel);
    h('p', 'vx-hint', "Les humains ont repris la colonie. L'infestation se dessèche.", this.defeatPanel);
    this.defeatStats = h('dl', 'vx-stats', undefined, this.defeatPanel);
    const dr = h('div', 'vx-menu-row', undefined, this.defeatPanel);
    this.defeatReload = h('button', 'vx-btn vx-btn-evo', 'Recharger la dernière sauvegarde', dr);
    this.defeatReload.addEventListener('click', () => {
      if (this.act.loadLast()) this.close(true);
      else this.toast('Aucune sauvegarde à recharger.', 'bad');
    });
    const dn = h('button', 'vx-btn', 'Nouvelle partie', dr);
    dn.addEventListener('click', () => { this.close(true); this.act.newGame(); });
  }

  private status(t: string): void { this.menuStatus.textContent = t; }

  // ------------------------------------------------------------ panneaux
  toggle(which: 'evolution' | 'menu'): void {
    if (this.open === 'defaite') return;
    if (this.open === which) { this.close(); return; }
    this.open = which;
    this.confirmBox.hidden = true;
    this.status('');
    this.applyOpen();
  }

  /** Ferme le panneau ouvert. Renvoie vrai si quelque chose était ouvert. */
  close(force = false): boolean {
    if (this.open === 'aucun') return false;
    if (this.open === 'defaite' && !force) return false;
    this.open = 'aucun';
    this.applyOpen();
    return true;
  }

  private applyOpen(): void {
    setClass(this.modal, 'vx-open', this.open !== 'aucun');
    this.evoPanel.hidden = this.open !== 'evolution';
    this.menuPanel.hidden = this.open !== 'menu';
    this.defeatPanel.hidden = this.open !== 'defaite';
    setClass(this.evoBtn, 'vx-on', this.open === 'evolution');
  }

  showDefeat(state: GameState): void {
    this.open = 'defaite';
    this.defeatStats.textContent = '';
    const add = (k: string, v: string): void => { h('dt', undefined, k, this.defeatStats); h('dd', undefined, v, this.defeatStats); };
    add('Durée', fmtDuration(state.tick / TPS));
    const survived = Math.max(0, state.waves.number - 1 - (state.waves.phase === 'assaut' && state.waves.number > 1 ? 0 : 0));
    add('Assauts survécus', String(survived));
    add('Stade atteint', STAGE_NAMES[state.evo.stage] || String(state.evo.stage));
    const abs: string[] = [];
    for (const id of ITEM_ORDER) { const n = state.stats.absorbed[id]; if (n > 0) abs.push(fmt(n) + ' ' + ITEMS[id].name.toLowerCase()); }
    add('Matières absorbées', abs.length ? abs.join(', ') : 'aucune');
    add('Animaux dévorés', fmt(state.stats.animalsEaten));
    add('Humains tués', fmt(state.stats.humansKilled));
    add('Avant-postes détruits', fmt(state.stats.outpostsDestroyed));
    add('Segments poussés', fmt(state.stats.segmentsGrown));
    this.defeatReload.disabled = !this.act.hasSave();
    this.applyOpen();
  }

  resetGame(): void {
    this.seen.clear();
    this.objDone = OBJECTIVES.map(() => false);
    this.objKey = '';
    this.toasts.textContent = '';
    this.lastToast.clear();
    this.bannerEl.classList.remove('vx-show');
    this.setError('');
    if (this.open === 'defaite') this.close(true);
  }

  setError(msg: string): void {
    this.errorEl.textContent = msg;
    setClass(this.errorEl, 'vx-show', !!msg);
  }

  // ------------------------------------------------------------ messages
  toast(text: string, kind: 'info' | 'bad' | 'good' = 'info', goto?: { x: number; y: number }, group?: string): void {
    const now = performance.now();
    if (group) {
      const last = this.lastToast.get(group);
      if (last && now - last.at < 5000 && last.el.isConnected) {
        last.n++; last.at = now;
        const label = last.el.querySelector('.vx-toast-text') as HTMLElement;
        label.textContent = last.base + ' (x' + last.n + ')';
        if (goto) (last.el as HTMLElement & { _goto?: { x: number; y: number } })._goto = goto;
        return;
      }
    }
    const el = h('div', 'vx-toast vx-toast-' + kind) as HTMLDivElement & { _goto?: { x: number; y: number } };
    h('span', 'vx-toast-text', text, el);
    if (goto) {
      el._goto = goto;
      el.classList.add('vx-toast-go');
      h('span', 'vx-toast-link', 'Voir', el);
      el.addEventListener('click', () => { if (el._goto) this.act.goto(el._goto.x, el._goto.y); });
    }
    this.toasts.appendChild(el);
    while (this.toasts.childElementCount > 5) this.toasts.firstElementChild!.remove();
    if (group) this.lastToast.set(group, { el, at: now, n: 1, base: text });
    const life = goto ? 9000 : 5500;
    window.setTimeout(() => el.classList.add('vx-out'), life);
    window.setTimeout(() => el.remove(), life + 400);
  }

  banner(text: string): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.remove('vx-show');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('vx-show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.bannerEl.classList.remove('vx-show'), 5200);
  }

  tip(lines: TipLine[] | null, x = 0, y = 0): void {
    if (!lines || !lines.length) { setClass(this.tipEl, 'vx-show', false); return; }
    const key = lines.map((l) => (l.cls || '') + '|' + l.t).join('\n');
    if (this.tipEl.dataset.k !== key) {
      this.tipEl.dataset.k = key;
      this.tipEl.textContent = '';
      for (const l of lines) h('div', l.cls, l.t, this.tipEl);
    }
    setClass(this.tipEl, 'vx-show', true);
    const rw = this.root.clientWidth, rh = this.root.clientHeight;
    const tw = this.tipEl.offsetWidth, th = this.tipEl.offsetHeight;
    let tx = x + 18, ty = y + 18;
    if (tx + tw > rw - 6) tx = x - tw - 12;
    if (ty + th > rh - 6) ty = y - th - 12;
    this.tipEl.style.transform = `translate(${Math.max(4, tx)}px,${Math.max(4, ty)}px)`;
  }

  // ------------------------------------------------------------ mise à jour
  update(state: GameState, speed: number, tool: Tool): void {
    // stock
    for (const id of ITEM_ORDER) {
      const els = this.stockEls.get(id)!;
      const v = state.stock[id];
      if (!this.seen.has(id) && (id === 'biomasse' || v >= 1 || state.stats.absorbed[id] > 0)) this.seen.add(id);
      const show = this.seen.has(id);
      if (els.chip.hidden === show) els.chip.hidden = !show;
      if (show) {
        const up = state.brain.upkeep || 0;
        setText(els.num, id === 'biomasse' && up >= 0.05 ? fmt(v) + '  (-' + up.toFixed(1) + '/s)' : fmt(v));
        if (id === 'biomasse') els.chip.title = state.brain.famine ? 'Famine : le cerveau dépérit. Absorbe de la biomasse ou taille des branches.' : 'Métabolisme : chaque tentacule, organe et créature brûle un peu de biomasse.';
      }
    }
    setText(this.stage, 'Stade ' + state.evo.stage + ', ' + (STAGE_NAMES[state.evo.stage] || ''));
    const b = state.brain, f = Math.max(0, Math.min(1, b.hp / b.maxHp));
    this.hpFill.style.width = (f * 100).toFixed(1) + '%';
    setText(this.hpNum, fmt(Math.ceil(b.hp)));
    setClass(this.hpBox, 'vx-low', f < 0.35);
    setText(this.alerte, fmt(state.waves.alerte));
    for (const sb of this.speedBtns) setClass(sb, 'vx-on', Number(sb.dataset.speed) === speed);

    // outils
    for (const t of this.tools) {
      const on = t.tool.kind === tool.kind && (t.tool.kind !== 'organe' || (tool.kind === 'organe' && tool.organ === t.tool.organ));
      setClass(t.btn, 'vx-on', on);
      if (t.organ) {
        const def = ORGANS[t.organ];
        const locked = state.evo.stage < def.stage;
        let poor = false;
        if (t.chips) for (const [id, el] of t.chips) {
          const lack = state.stock[id] < (def.cost[id] || 0);
          setClass(el, 'vx-lack', lack && !locked);
          if (lack) poor = true;
        }
        setClass(t.btn, 'vx-locked', locked);
        setClass(t.btn, 'vx-poor', !locked && poor);
        if (t.btn.disabled !== locked) t.btn.disabled = locked;
        setText(t.note, locked ? 'Stade ' + def.stage + ' requis' : '');
      } else if (t.tool.kind === 'tentacule' && t.chips) {
        const lack = state.stock.biomasse < (TENTACLE.cost.biomasse || 0);
        for (const el of t.chips.values()) setClass(el, 'vx-lack', lack);
      }
    }

    this.updateWave(state);
    this.updateObjectives(state);
    if (this.open === 'evolution') this.updateEvolution(state);
    let avail = false;
    if (!state.gameOver) {
      for (const c of this.evoCards) {
        if (!c.def.repeatable && state.evo.done.includes(c.def.id)) continue;
        if (state.evo.stage < c.def.stage) continue;
        if (canEvolve(state, c.def.id).ok) { avail = true; break; }
      }
    }
    setClass(this.evoBtn, 'vx-notify', avail);
  }

  private updateWave(state: GameState): void {
    const w = state.waves;
    const attack = w.phase === 'assaut';
    setClass(this.wavePanel, 'vx-attack', attack);
    setText(this.waveTitle, 'Assaut ' + w.number);
    if (attack) {
      const left = w.queue.length + state.humans.size;
      setText(this.wavePhase, 'En cours');
      setText(this.waveDir, 'Depuis ' + compass(w.dir) + ', ' + left + (left > 1 ? ' humains restants' : ' humain restant'));
    } else {
      setText(this.wavePhase, 'Répit ' + fmtTime(w.timer / TPS));
      setText(this.waveDir, 'Arrivera par ' + compass(w.dir));
    }
    let comp: Record<HumanId, number> | null = null;
    try { comp = previewWave(state); } catch { comp = null; }
    let key = attack ? 'a' : 'c';
    const parts: [HumanId, number][] = [];
    if (comp) for (const id of Object.keys(HUMANS) as HumanId[]) {
      const n = comp[id] || 0;
      if (n > 0) { parts.push([id, n]); key += id + n; }
    }
    if (key !== this.waveCompKey) {
      this.waveCompKey = key;
      this.waveComp.textContent = '';
      if (attack) return;
      if (parts.length) h('span', 'vx-label', 'Prévu', this.waveComp);
      for (const [id, n] of parts) {
        const c = h('span', 'vx-unit', undefined, this.waveComp);
        const d = h('i', 'vx-sq', undefined, c);
        d.style.background = HUMANS[id].color;
        h('b', undefined, String(n), c);
        h('span', undefined, HUMANS[id].name + (n > 1 ? 's' : ''), c);
      }
    }
  }

  private updateObjectives(state: GameState): void {
    let done = 0;
    for (let i = 0; i < OBJECTIVES.length; i++) {
      if (!this.objDone[i]) { try { if (OBJECTIVES[i].test(state)) this.objDone[i] = true; } catch { /* rien */ } }
      if (this.objDone[i]) done++;
    }
    const key = this.objDone.map((d) => (d ? '1' : '0')).join('');
    if (key === this.objKey) return;
    const first = this.objKey === '';
    const before = this.objKey;
    this.objKey = key;
    setText(this.objCount, done + ' / ' + OBJECTIVES.length);
    this.objList.textContent = '';
    // la dernière accomplie, puis les trois suivantes
    let lastDone = -1;
    for (let i = 0; i < OBJECTIVES.length; i++) if (this.objDone[i]) lastDone = i;
    let shown = 0;
    for (let i = 0; i < OBJECTIVES.length && shown < 4; i++) {
      const d = this.objDone[i];
      if (d && i !== lastDone) continue;
      const li = h('li', d ? 'vx-done' : undefined, undefined, this.objList);
      h('i', 'vx-check', undefined, li);
      h('span', undefined, OBJECTIVES[i].text, li);
      shown++;
      if (d && !first && before[i] === '0') this.toast('Objectif accompli : ' + OBJECTIVES[i].text, 'good');
    }
    if (done === OBJECTIVES.length) {
      const li = h('li', 'vx-done', undefined, this.objList);
      h('i', 'vx-check', undefined, li);
      h('span', undefined, 'Tout est accompli. La planète est à toi, tiens bon.', li);
    }
  }

  private updateEvolution(state: GameState): void {
    setText(this.evoStage, 'Stade ' + state.evo.stage + ', ' + (STAGE_NAMES[state.evo.stage] || ''));
    for (const c of this.evoCards) {
      const def = c.def;
      const done = !def.repeatable && state.evo.done.includes(def.id);
      const lvl = state.evo.levels[def.id] || 0;
      setText(c.name, def.name + (def.repeatable ? ', niveau ' + lvl : ''));
      let cost: Cost = def.cost;
      try { cost = evolutionCost(state, def.id); } catch { /* garde le coût de base */ }
      const ck = JSON.stringify(cost) + (done ? 'd' : '');
      let chips: NodeListOf<HTMLElement> | null = null;
      if (ck !== c.costKey) {
        c.costKey = ck;
        c.costBox.textContent = '';
        if (!done) costChips(c.costBox, cost);
      }
      chips = c.costBox.querySelectorAll<HTMLElement>('.vx-cost');
      let st = '', cls = '';
      let can = false;
      if (done) { st = 'Acquise'; cls = 'vx-st-done'; }
      else {
        const stageLow = state.evo.stage < def.stage;
        const reqMiss = (def.requires || []).filter((r) => !state.evo.done.includes(r));
        let lack = false;
        let i = 0;
        for (const id of ITEM_ORDER) {
          const n = cost[id];
          if (!n) continue;
          const l = state.stock[id] < n;
          if (chips[i]) setClass(chips[i], 'vx-lack', l && !stageLow);
          if (l) lack = true;
          i++;
        }
        let r: CmdResult = { ok: false };
        try { r = canEvolve(state, def.id); } catch { /* rien */ }
        can = r.ok;
        if (can) { st = 'Disponible'; cls = 'vx-st-ok'; }
        else if (stageLow) { st = 'Stade ' + def.stage + ' requis (' + STAGE_NAMES[def.stage] + ')'; cls = 'vx-st-lock'; }
        else if (reqMiss.length) {
          const names = reqMiss.map((id) => EVOLUTIONS.find((e) => e.id === id)?.name || id);
          st = 'Requiert : ' + names.join(', '); cls = 'vx-st-lock';
        } else if (lack) { st = 'Trop cher'; cls = 'vx-st-poor'; }
        else { st = r.reason || 'Indisponible'; cls = 'vx-st-lock'; }
      }
      setText(c.status, st);
      if (c.status.className !== 'vx-card-status ' + cls) c.status.className = 'vx-card-status ' + cls;
      setClass(c.root, 'vx-card-done', done);
      setClass(c.root, 'vx-card-ok', can);
      setClass(c.root, 'vx-card-lock', cls === 'vx-st-lock');
      if (c.btn.hidden !== done) c.btn.hidden = done;
      if (c.btn.disabled !== !can) c.btn.disabled = !can;
    }
  }

  /** Force une mise à jour immédiate du panneau Évolution (après un achat). */
  refreshEvolution(state: GameState): void { if (this.open === 'evolution') this.updateEvolution(state); }
}

/** Nom lisible d'un nœud épuisé, pour les messages. */
export function nodeLabel(kind: NodeKind): string {
  switch (kind) {
    case NodeKind.Arbre: return 'Arbre';
    case NodeKind.GisementFer: return 'Gisement de fer';
    case NodeKind.GisementOr: return "Gisement d'or";
    case NodeKind.EventMethane: return 'Évent de méthane';
    case NodeKind.VeineIchor: return "Veine d'ichor";
    default: return 'Nœud';
  }
}
