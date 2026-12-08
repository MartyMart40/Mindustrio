/**
 * Planètes : écran de départ (choix de la difficulté) et panneau Domination
 * (bastions, forteresse, représailles, essaimage, gènes, carrière).
 */
import { BIOMES, BOONS, CONQUEST, DIFFICULTIES, GENES, PALIERS, SITES, STAGE_NAMES, biomeOf } from '../content/content';
import { TPS } from '../sim/types';
import type { CmdResult, Difficulty, GameState } from '../sim/types';
import { canSwarm, conquestStatus, dominationProgress, planetTargets, swarmOptions } from '../sim/planet';
import { paliersStatus } from '../sim/sites';
import { adaptPrises, adaptVue, paliersProches } from './milieu';
import { compass, fmt, fmtDuration, h } from './dom';
import { costWords, num } from './widgets';
import { apercuEssaimage, caractereActuel, heritageVue, reglesDuBiome } from './regles';
import { lireGraine } from './fin';

export interface PlanetActions {
  goto(x: number, y: number): void;
  close(): void;
  swarm(gene: string): CmdResult;
  adapter(id: string): CmdResult;
  start(difficulty: Difficulty, seed?: number): void;
  /** défi du jour : infos de l'accueil, lancement, reprise de l'autre partie */
  infoDefi(): InfoDefiAccueil;
  lancerDefi(): void;
  reprendre(kind: PartieKind): void;
  /** bac à sable : nouvelle partie séparée sur la planète et au stade choisis (graine facultative) */
  lancerBac(planete: number, stade: number, seed?: number): void;
  /** ouvre un panneau (Nouveautés, Confort, Aide) depuis l'accueil */
  openPanel(which: 'nouveautes' | 'confort' | 'codex'): void;
  toast(text: string): void;
  /** ouvre la carte galactique */
  carte(): void;
}

export function planetName(state: GameState): string {
  let biome = '';
  try { biome = biomeOf(state.planet || 1).name; } catch { biome = ''; }
  return 'Planète ' + (state.planet || 1) + (biome ? ', ' + biome : '');
}

/** Les cibles de conquête de la planète et leur état, vues depuis le cerveau. */
export function targetList(state: GameState): { kind: 'bastion' | 'forteresse'; index: number; x: number; y: number; alive: boolean; shielded: boolean; hp: number; maxHp: number; dist: number; dir: string }[] {
  const out = [];
  for (const t of planetTargets(state.seed, state.planet || 1)) {
    let alive = false, shielded = false, hp = 0, maxHp = 1;
    for (const o of state.outposts.values()) {
      if (o.kind !== t.kind || Math.abs(o.x - t.x) > 3 || Math.abs(o.y - t.y) > 3) continue;
      alive = o.hp > 0; shielded = !!o.shielded; hp = o.hp; maxHp = o.maxHp;
    }
    const dx = t.x - state.brain.x, dy = t.y - state.brain.y;
    out.push({ kind: t.kind, index: t.index, x: t.x, y: t.y, alive, shielded, hp, maxHp, dist: Math.round(Math.hypot(dx, dy)), dir: compass(Math.atan2(dy, dx)) });
  }
  return out;
}

export class DominationPanel {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private act: PlanetActions;
  private key = '';
  private choosing = false;
  private picked = '';
  /** section Paliers et bienfaits dépliée (gardée d'une reconstruction à l'autre) */
  private palOpen = false;

  constructor(parent: HTMLElement, act: PlanetActions) {
    this.act = act;
    this.el = h('div', 'vx-dialog vx-dom', undefined, parent);
    const head = h('div', 'vx-dialog-head', undefined, this.el);
    h('h2', undefined, 'Domination', head);
    const x = h('button', 'vx-btn vx-close', 'Fermer', head);
    x.addEventListener('click', () => this.act.close());
    this.body = h('div', 'vx-dom-body', undefined, this.el);
  }

  /** À l'ouverture : on repart de la vue normale. */
  opened(): void { this.choosing = false; this.picked = ''; this.key = ''; }

  update(state: GameState): void {
    const c = conquestStatus(state);
    const targets = targetList(state);
    const prog = dominationProgress(state);
    const can = canSwarm(state);
    const options = swarmOptions(state);
    const key = [state.planet, state.seed, c.bastions, c.fortressOpen, c.conquered, c.reprisal, can.ok, this.choosing, this.picked,
      targets.map((t) => (t.alive ? 1 : 0) + ':' + Math.ceil((t.hp / t.maxHp) * 20)).join(','), prog.map((p) => p.have + '/' + p.want).join(','),
      state.genes.join(','), (state.adapt?.taken ?? []).join(',') + ':' + (state.adapt?.offers ?? 0), (state.legacy ?? []).join(','), state.evo.done.length, (state.boons ?? []).join(','), paliersStatus(state).map((p) => (p.done ? 'o' : Math.min(p.have, p.want))).join(','),
      (state.sites ?? []).map((q) => (q.done ? 1 : Math.floor(q.progress / 300))).join(''), Math.floor(state.tick / (TPS * 10))].join('|');
    if (key === this.key) return;
    this.key = key;
    const b = this.body;
    b.textContent = '';
    if (this.choosing) { this.buildChoice(state, options); return; }

    // ---- adaptation à choisir (en tête : c'est la seule décision en attente)
    const av = adaptVue(state);
    if (av) {
      h('h3', undefined, 'Adaptation à choisir' + (av.attente > 1 ? ', encore ' + (av.attente - 1) + ' après' : ''), b);
      const al = h('div', 'vx-dom-genes vx-adapt-list', undefined, b);
      for (const c of av.choix) {
        const card = h('div', 'vx-dom-gene vx-adapt-card', undefined, al);
        h('b', undefined, c.name, card);
        h('span', undefined, c.desc, card);
        const go = h('button', 'vx-btn vx-btn-swarm', 'Prendre', card);
        go.addEventListener('click', () => {
          const r = this.act.adapter(c.id);
          if (!r.ok) this.act.toast(r.reason || 'Adaptation impossible.');
          this.key = '';
          this.update(state);
        });
      }
      h('p', 'vx-hint', 'Tu gardes l’une, l’autre est perdue pour cette planète.' + (av.prix ? ' ' + av.prix : ''), b);
    }

    // ---- la planète
    let biome = BIOMES[0];
    try { biome = biomeOf(state.planet || 1); } catch { /* garde le premier */ }
    const pl = h('div', 'vx-dom-planet', undefined, b);
    // fond accordé au biome : un dégradé du sol vers l'eau, très sombre pour garder le texte lisible
    pl.style.background = `linear-gradient(160deg, ${biome.palette.sol2}cc 0%, ${biome.palette.sol}99 55%, ${biome.palette.eau}66 100%)`;
    pl.style.borderLeft = `4px solid ${biome.palette.arbre}`;
    h('div', 'vx-dom-name', 'Planète ' + (state.planet || 1) + ' : ' + biome.name, pl);
    h('p', 'vx-hint', biome.desc, pl);
    const rb = reglesDuBiome(state);
    if (rb.nom) {
      h('div', 'vx-regle-nom', 'Règle du biome : ' + rb.nom, pl);
      const ul = h('ul', 'vx-regles', undefined, pl);
      for (const t of rb.lignes) h('li', undefined, t, ul);
    }
    const tr = caractereActuel(state);
    if (tr) {
      const bx = h('div', 'vx-trait', undefined, pl);
      h('b', undefined, 'Colonie humaine : ' + tr.nom + '. ', bx);
      h('span', undefined, tr.desc, bx);
    }
    const d = DIFFICULTIES[state.difficulty] || DIFFICULTIES.normal;
    h('p', 'vx-dom-diff', 'Difficulté : ' + d.name + '. ' + d.desc, pl);

    // ---- conquête
    h('h3', undefined, 'Conquête', b);
    h('p', 'vx-hint', c.conquered
      ? 'La forteresse est tombée : cette planète est à toi. Il ne reste qu’à essaimer.'
      : c.fortressOpen
        ? 'Tous les bastions sont tombés : le bouclier de la forteresse a cédé. Détruis-la pour conquérir la planète : même camp que pour un bastion, en plus gros.'
        : 'Détruis les ' + c.bastionsTotal + ' bastions pour faire tomber le bouclier de la forteresse, puis détruis la forteresse. Pousse un tentacule jusqu’à 12 tuiles d’un bastion, puis pose des bombardes (Attaque), des épines et des couveuses : le conseil de la pastille Objectifs te guide.', b);
    const list = h('div', 'vx-dom-targets', undefined, b);
    for (const t of targets) {
      const fort = t.kind === 'forteresse';
      const row = h('div', 'vx-dom-target' + (t.alive ? '' : ' vx-down') + (fort ? ' vx-fort' : ''), undefined, list);
      const mark = h('i', 'vx-dom-mark', undefined, row);
      mark.style.background = !t.alive ? '#4a3c47' : fort ? (t.shielded ? '#7fdcff' : '#ff9a3c') : '#5fb0ff';
      const txt = h('div', 'vx-dom-ttxt', undefined, row);
      h('b', undefined, fort ? 'Forteresse' : 'Bastion ' + (t.index + 1), txt);
      const state1 = fort
        ? (c.conquered || (!t.alive && c.fortressOpen) ? 'Détruite' : t.shielded ? 'Protégée par son bouclier' : 'Ouverte : à détruire')
        : (t.alive ? 'Debout' : 'Détruit');
      h('span', 'vx-dom-state', state1 + (t.alive && t.hp < t.maxHp ? ', vie ' + Math.ceil((t.hp / t.maxHp) * 100) + ' %' : ''), txt);
      h('span', 'vx-dom-where', 'À ' + t.dist + ' tuiles du cerveau, vers ' + t.dir, txt);
      const go = h('button', 'vx-btn', 'Voir', row);
      go.addEventListener('click', () => { this.act.close(); this.act.goto(t.x, t.y); });
    }
    const rp = CONQUEST.reprisal;
    const rep = h('p', 'vx-dom-rep' + (c.reprisal > 0 ? ' vx-hot' : ''), undefined, b);
    h('b', undefined, 'Représailles : cran ' + c.reprisal + '. ', rep);
    h('span', undefined, c.reprisal > 0
      ? 'Les humains ripostent : bastions et forteresse restants ont +' + Math.round(rp.hp * c.reprisal * 100) + ' % de vie et +' + Math.round(rp.damage * c.reprisal * 100) + ' % de dégâts, et les assauts sont +' + Math.round(rp.budget * c.reprisal * 100) + ' % plus gros.'
      : 'Chaque bastion détruit renforce les autres (+' + Math.round(rp.hp * 100) + ' % de vie, +' + Math.round(rp.damage * 100) + ' % de dégâts) et grossit les assauts (+' + Math.round(rp.budget * 100) + ' %).', rep);

    // ---- conditions de l'essaimage
    h('h3', undefined, 'Essaimage', b);
    const bars = h('div', 'vx-dom-bars', undefined, b);
    for (const p of prog) {
      const row = h('div', 'vx-dom-bar' + (p.have >= p.want ? ' vx-ok' : ''), undefined, bars);
      h('span', undefined, p.label, row);
      const bar = h('span', 'vx-bar', undefined, row);
      const fill = h('i', undefined, undefined, bar);
      fill.style.width = Math.max(0, Math.min(100, (p.have / Math.max(1, p.want)) * 100)).toFixed(0) + '%';
      h('b', undefined, fmt(Math.min(p.have, p.want)) + ' / ' + fmt(p.want), row);
    }
    const sw = h('div', 'vx-dom-swarm', undefined, b);
    if (can.ok) {
      appendApercu(sw, state);
      h('p', undefined, 'Une portion du cerveau-mère peut s’élancer vers la planète suivante. Tu y repars de zéro, plus fort d’un gène, face à des humains plus coriaces.', sw);
      const go = h('button', 'vx-btn vx-btn-swarm', 'Essaimer vers la planète ' + ((state.planet || 1) + 1), sw);
      go.addEventListener('click', () => { this.choosing = true; this.picked = ''; this.key = ''; this.update(state); });
    } else {
      h('p', 'vx-hint', c.conquered ? (can.reason || 'Essaimage impossible pour l’instant.') : 'L’essaimage s’ouvre quand la forteresse est détruite.', sw);
    }

    // ---- sites, bienfaits et paliers (repliés : on ne les ouvre que pour consulter)
    this.buildPaliers(state, b);

    // ---- gènes et carrière
    h('h3', undefined, 'Gènes acquis', b);
    if (state.genes.length) {
      const gl = h('div', 'vx-dom-genes', undefined, b);
      for (const id of state.genes) {
        const g = GENES.find((x) => x.id === id);
        const card = h('div', 'vx-dom-gene', undefined, gl);
        h('b', undefined, g ? g.name : id, card);
        if (g && g.regle) h('span', 'vx-gene-regle', g.regle, card);
        h('span', undefined, g ? g.desc : '', card);
      }
    } else h('p', 'vx-hint', 'Aucun pour l’instant : chaque essaimage en apporte un, gardé pour toujours.', b);
    this.buildHeritage(state, b);
    h('h3', undefined, 'Carrière', b);
    const dl = h('dl', 'vx-stats', undefined, b);
    const cr = state.career;
    const add = (k: string, v: string): void => { h('dt', undefined, k, dl); h('dd', undefined, v, dl); };
    add('Planètes dominées', fmt(cr ? cr.planets : 0));
    add('Stade actuel', STAGE_NAMES[state.evo.stage] || String(state.evo.stage));
    add('Assauts survécus', fmt((cr ? cr.waves : 0) + Math.max(0, state.waves.number - 1)));
    add('Humains tués', fmt((cr ? cr.humansKilled : 0) + state.stats.humansKilled));
    add('Bastions et avant-postes détruits', fmt((cr ? cr.outpostsDestroyed : 0) + state.stats.outpostsDestroyed));
    add('Animaux dévorés', fmt((cr ? cr.animalsEaten : 0) + state.stats.animalsEaten));
    add('Segments poussés', fmt((cr ? cr.segmentsGrown : 0) + state.stats.segmentsGrown));
    add('Temps de jeu', fmtDuration(((cr ? cr.ticks : 0) + state.tick) / TPS));
  }

  /** Sites conquis, bienfaits obtenus et paliers, dans une section repliable. */
  private buildPaliers(state: GameState, parent: HTMLElement): void {
    const sites = state.sites ?? [];
    const st = paliersStatus(state);
    const nDone = st.filter((p) => p.done).length;
    const boons = state.boons ?? [];
    const sd = sites.filter((q) => q.done).length;
    const det = h('details', 'vx-pal', undefined, parent);
    det.open = this.palOpen;
    det.addEventListener('toggle', () => { this.palOpen = det.open; });
    const prises = adaptPrises(state);
    h('summary', undefined, 'Sites, adaptations et paliers : ' + sd + ' / ' + sites.length + ' sites, ' + prises.length + ' adaptations, ' + nDone + ' / ' + st.length + ' paliers', det);
    h('h4', undefined, 'Adaptations', det);
    if (prises.length) {
      const al = h('div', 'vx-dom-genes', undefined, det);
      for (const a of prises) {
        const card = h('div', 'vx-dom-gene', undefined, al);
        h('b', undefined, a.name, card);
        h('span', undefined, a.desc, card);
      }
    } else h('p', 'vx-hint', 'Aucune pour l’instant : la première offre arrive après 4 assauts repoussés.', det);
    h('h4', undefined, 'Bienfaits obtenus', det);
    if (boons.length) {
      const gl = h('div', 'vx-dom-genes', undefined, det);
      for (const id of boons) {
        const bd = BOONS[id];
        const card = h('div', 'vx-dom-gene', undefined, gl);
        h('b', undefined, bd ? bd.name : id, card);
        h('span', undefined, bd ? bd.desc : '', card);
      }
    } else h('p', 'vx-hint', 'Aucun pour l’instant : capture une relique pour en obtenir un, valable toute la planète.', det);
    h('h4', undefined, 'Sites de la carte', det);
    const sl = h('div', 'vx-pal-list', undefined, det);
    for (const q of sites) {
      const row = h('div', 'vx-pal-row' + (q.done ? ' vx-ok' : ''), undefined, sl);
      const d = SITES[q.kind];
      h('b', undefined, d.name, row);
      const dist = Math.round(Math.hypot(q.x - state.brain.x, q.y - state.brain.y));
      const pct = d.captureTicks > 0 ? Math.floor((q.progress / d.captureTicks) * 100) : 0;
      h('span', undefined, (q.done ? (q.kind === 'antenne' ? 'Détruite' : 'Capturé') : pct > 0 ? 'Capture ' + pct + ' %' : q.kind === 'antenne' ? 'À détruire' : 'À capturer') + ', à ' + dist + ' tuiles', row);
    }
    const ligne = (parent: HTMLElement, def: { name: string; desc: string; reward: typeof PALIERS[number]['reward'] }, p: { have: number; want: number; done: boolean }): void => {
      const row = h('div', 'vx-pal-row' + (p.done ? ' vx-ok' : ''), undefined, parent);
      h('b', undefined, def.name, row);
      h('span', undefined, def.desc + ' ' + (p.done ? 'Fait.' : fmt(Math.min(p.have, p.want)) + ' / ' + fmt(p.want) + '.') + ' Récompense : ' + costWords(def.reward) + '.', row);
      if (!p.done) {
        const bar = h('span', 'vx-bar', undefined, row);
        const fill = h('i', undefined, undefined, bar);
        fill.style.width = Math.max(0, Math.min(100, (p.have / Math.max(1, p.want)) * 100)).toFixed(0) + '%';
      }
    };
    h('h4', undefined, 'À portée', det);
    const near = h('div', 'vx-pal-list', undefined, det);
    for (const q of paliersProches(state, 3)) ligne(near, q, { have: q.have, want: q.want, done: false });
    h('h4', undefined, 'Paliers', det);
    const pl = h('div', 'vx-pal-list', undefined, det);
    for (const p of st) {
      const def = PALIERS.find((q) => q.id === p.id);
      if (def) ligne(pl, def, p);
    }
  }

  /** Héritage : ce qui est déjà réveillé n'y figure pas ; on voit ce qui attend un stade et ce que l'essaimage emporterait. */
  private buildHeritage(state: GameState, parent: HTMLElement): void {
    const v = heritageVue(state);
    if (!v.attente.length && !v.emporte.length) return;
    h('h3', undefined, 'Héritage', parent);
    if (v.attente.length) {
      const p = h('p', 'vx-heritage', undefined, parent);
      h('b', undefined, 'Reçu des planètes précédentes, en attente d’un stade : ', p);
      h('span', undefined, v.attente.join(', ') + '.', p);
    }
    if (v.emporte.length) {
      const p = h('p', 'vx-heritage', undefined, parent);
      h('b', undefined, 'Emporté à l’essaimage : ', p);
      h('span', undefined, v.emporte.join(', ') + '.', p);
    }
  }

  /** Choix d'un gène parmi les trois proposés, puis confirmation. */
  private buildChoice(state: GameState, options: string[]): void {
    const b = this.body;
    h('h3', undefined, 'Choisis un gène pour la suite', b);
    h('p', 'vx-hint', 'Il est acquis pour toujours et s’ajoute à ceux que tu portes déjà. L’essaimage abandonne cette planète : tu repars avec le stock de départ sur la planète ' + ((state.planet || 1) + 1) + '.', b);
    appendApercu(b, state);
    const gl = h('div', 'vx-dom-genes vx-dom-pick', undefined, b);
    if (!options.length) h('p', 'vx-hint', 'Tu portes déjà tous les gènes connus : l’essaimage se fera sans nouveau gène.', b);
    for (const id of options) {
      const g = GENES.find((x) => x.id === id);
      const card = h('button', 'vx-dom-gene' + (this.picked === id ? ' vx-on' : ''), undefined, gl);
      h('b', undefined, g ? g.name : id, card);
      if (g && g.regle) h('span', 'vx-gene-regle', g.regle, card);
      h('span', undefined, g ? g.desc : '', card);
      card.addEventListener('click', () => { this.picked = id; this.key = ''; this.update(state); });
    }
    const row = h('div', 'vx-menu-row vx-dom-confirm', undefined, b);
    const ok = h('button', 'vx-btn vx-btn-swarm', 'Confirmer l’essaimage', row);
    ok.disabled = options.length > 0 && !this.picked;
    ok.addEventListener('click', () => {
      const r = this.act.swarm(this.picked || '');
      if (!r.ok) this.act.toast(r.reason || 'Essaimage impossible.');
      else { this.choosing = false; this.picked = ''; this.key = ''; }
    });
    const no = h('button', 'vx-btn', 'Annuler', row);
    no.addEventListener('click', () => { this.choosing = false; this.picked = ''; this.key = ''; this.update(state); });
  }
}

import { nombreEspaces } from '../sim/defi';
import type { InfoDefiAccueil, PartieKind } from './defiJour';
import { planetesBac, stadesBac } from './bacUi';

/** Écran de départ : titre, ambiance, choix de la difficulté. Sert aussi à « Nouvelle partie ». */
export class StartScreen {
  readonly el: HTMLElement;
  private cancel: HTMLButtonElement;
  private resumeBox: HTMLElement; private resumeText: HTMLElement; private newTitle: HTMLElement; private go: HTMLButtonElement;
  private warn: HTMLElement; private seedIn!: HTMLInputElement; private seedErr!: HTMLElement;
  private cards: { id: Difficulty; el: HTMLButtonElement }[] = [];
  private defiBox: HTMLElement; private defiTitre: HTMLElement; private defiMod: HTMLElement; private defiDesc: HTMLElement; private defiBest: HTMLElement; private defiGo: HTMLButtonElement; private autresBox: HTMLElement;
  private resumeLabel: HTMLElement; private rapideBox: HTMLElement;
  private bacOpen!: HTMLButtonElement; private bacForm!: HTMLElement; private bacPlanete!: HTMLSelectElement; private bacStade!: HTMLSelectElement; private bacSeed!: HTMLInputElement; private bacErr!: HTMLElement;
  private act: PlanetActions;
  private picked: Difficulty = 'normal';

  constructor(parent: HTMLElement, title: string, act: PlanetActions) {
    this.act = act;
    this.el = h('div', 'vx-dialog vx-start', undefined, parent);
    h('div', 'vx-start-title', title, this.el);
    h('p', 'vx-start-lead', 'Un cerveau-mère tombe du ciel sur une colonie humaine. Étends tes tentacules, dévore ce monde, brise ses bastions, puis essaime vers le suivant.', this.el);
    // premier lancement : le bouton qui démarre tout de suite, avant les modes pour habitués (le grand « Lancer la partie » est tout en bas)
    this.rapideBox = h('div', 'vx-start-rapide', undefined, this.el);
    const rapide = h('button', 'vx-btn vx-btn-swarm', 'Commencer à jouer', this.rapideBox);
    h('p', 'vx-defi-desc', 'Difficulté Normal, conseillée pour débuter. Les autres réglages sont plus bas.', this.rapideBox);
    rapide.addEventListener('click', () => act.start('normal', undefined));
    this.resumeBox = h('div', 'vx-start-resume', undefined, this.el);
    this.resumeLabel = h('span', 'vx-label', 'Partie sauvegardée', this.resumeBox);
    this.resumeText = h('p', undefined, '', this.resumeBox);
    const cont = h('button', 'vx-btn vx-btn-swarm', 'Continuer', this.resumeBox);
    cont.addEventListener('click', () => act.close());
    // les autres parties sauvegardées (principale, défi, bac à sable : celles qui ne sont pas en cours)
    this.autresBox = h('div', 'vx-start-autres', undefined, this.el);
    // défi du jour
    this.defiBox = h('div', 'vx-start-defi', undefined, this.el);
    this.defiTitre = h('span', 'vx-label', 'Défi du jour', this.defiBox);
    this.defiMod = h('b', 'vx-defi-mod', '', this.defiBox);
    this.defiDesc = h('p', 'vx-defi-desc', '', this.defiBox);
    this.defiBest = h('p', 'vx-defi-best', '', this.defiBox);
    this.defiGo = h('button', 'vx-btn', 'Défi du jour', this.defiBox);
    this.defiGo.addEventListener('click', () => act.lancerDefi());
    // bac à sable : une partie séparée où tout est permis (planète, stade et graine au choix)
    const bacBox = h('div', 'vx-start-bac', undefined, this.el);
    h('span', 'vx-label', 'Bac à sable', bacBox);
    h('p', 'vx-defi-desc', 'Essaie tout sans enjeu : ressources à volonté, mégas, boss, merveilles, météos, biomes lointains. Partie séparée : elle n’écrase pas ta partie, et ne compte ni pour les hauts faits ni pour les records.', bacBox);
    const bacOpen = this.bacOpen = h('button', 'vx-btn', 'Bac à sable', bacBox);
    this.bacForm = h('div', 'vx-start-bacform', undefined, bacBox);
    this.bacForm.hidden = true;
    bacOpen.addEventListener('click', () => { this.bacForm.hidden = !this.bacForm.hidden; bacOpen.setAttribute('aria-expanded', this.bacForm.hidden ? 'false' : 'true'); });
    bacOpen.setAttribute('aria-expanded', 'false');
    const champ = (titre: string): HTMLLabelElement => { const l = h('label', 'vx-start-seed', undefined, this.bacForm); h('span', undefined, titre, l); return l; };
    this.bacPlanete = h('select', 'vx-start-seedin', undefined, champ('Planète (le biome change tout)'));
    for (const p of planetesBac()) { const o = h('option', undefined, p.nom, this.bacPlanete); o.value = String(p.n); }
    this.bacStade = h('select', 'vx-start-seedin', undefined, champ('Stade de départ'));
    for (const s of stadesBac()) { const o = h('option', undefined, s.nom, this.bacStade); o.value = String(s.n); }
    this.bacSeed = h('input', 'vx-start-seedin', undefined, champ('Graine (facultatif)'));
    this.bacSeed.type = 'text'; this.bacSeed.inputMode = 'text'; this.bacSeed.maxLength = 24; this.bacSeed.autocomplete = 'off'; this.bacSeed.placeholder = 'vide = au hasard';
    this.bacErr = h('p', 'vx-start-warn', 'Graine invalide : un nombre positif ou un mot de 24 signes au plus.', this.bacForm);
    this.bacErr.hidden = true;
    const bacGo = h('button', 'vx-btn vx-btn-swarm', 'Lancer le bac à sable', this.bacForm);
    bacGo.addEventListener('click', () => {
      const g = lireGraine(this.bacSeed.value);
      if (g === undefined) { this.bacErr.hidden = false; this.bacSeed.focus(); return; }
      this.bacErr.hidden = true;
      act.lancerBac(Number(this.bacPlanete.value) || 1, Number(this.bacStade.value) || 1, g === null ? undefined : g);
    });
    // carte galactique : les planètes conquises, celle où l'on est, celles qui attendent
    const carteBox = h('div', 'vx-start-bac vx-start-carte', undefined, this.el);
    h('span', 'vx-label', 'Carte galactique', carteBox);
    h('p', 'vx-defi-desc', 'Les 33 planètes de la spirale : biome, règle, météo, boss attendus et tes records sur chacune.', carteBox);
    h('button', 'vx-btn', 'Carte galactique', carteBox).addEventListener('click', () => act.carte());
    this.newTitle = h('h3', 'vx-start-new', 'Nouvelle partie', this.el);
    this.warn = h('p', 'vx-start-warn', 'Commencer une nouvelle partie remplace la partie principale et sa sauvegarde (le défi du jour et le bac à sable ont la leur).', this.el);
    h('h3', undefined, 'Difficulté', this.el);
    const list = h('div', 'vx-start-list', undefined, this.el);
    for (const id of Object.keys(DIFFICULTIES) as Difficulty[]) {
      const d = DIFFICULTIES[id];
      const card = h('button', 'vx-start-card', undefined, list);
      h('b', undefined, d.name, card);
      h('span', undefined, d.desc, card);
      h('small', undefined, 'Humains x' + num(d.enemy) + ', assauts x' + num(d.budget) + ', répit x' + num(d.calm), card);
      card.addEventListener('click', () => this.pick(id));
      this.cards.push({ id, el: card });
    }
    const sl = h('label', 'vx-start-seed', undefined, this.el);
    h('span', undefined, 'Graine (facultatif)', sl);
    this.seedIn = h('input', 'vx-start-seedin', undefined, sl);
    this.seedIn.type = 'text'; this.seedIn.inputMode = 'text'; this.seedIn.maxLength = 24; this.seedIn.autocomplete = 'off';
    this.seedIn.placeholder = 'vide = au hasard';
    this.seedErr = h('p', 'vx-start-warn', 'Graine invalide : un nombre positif ou un mot de 24 signes au plus.', this.el);
    this.seedErr.hidden = true;
    const row = h('div', 'vx-menu-row vx-start-go', undefined, this.el);
    const go = h('button', 'vx-btn vx-btn-swarm', 'Lancer la partie', row);
    this.go = go;
    go.addEventListener('click', () => {
      const g = lireGraine(this.seedIn.value);
      if (g === undefined) { this.seedErr.hidden = false; this.seedIn.focus(); return; }
      this.seedErr.hidden = true;
      act.start(this.picked, g === null ? undefined : g);
    });
    this.cancel = h('button', 'vx-btn', 'Annuler', row);
    this.cancel.addEventListener('click', () => act.close());
    const quick = h('div', 'vx-start-quick', undefined, this.el);
    for (const [label, id] of [['Nouveautés', 'nouveautes'], ['Confort', 'confort'], ['Aide', 'codex']] as const) {
      const b = h('button', 'vx-btn', label, quick);
      b.addEventListener('click', () => act.openPanel(id));
    }
    this.pick('normal');
  }

  private pick(id: Difficulty): void {
    this.picked = id;
    for (const c of this.cards) c.el.classList.toggle('vx-on', c.id === id);
  }

  /**
   * first : tout premier lancement, sans partie à perdre ni retour possible.
   * resume : résumé de la partie sauvegardée, qui fait apparaître « Continuer ».
   */
  show(first: boolean, current?: Difficulty, resume?: string): void {
    let info: InfoDefiAccueil | null = null;
    try { info = this.act.infoDefi(); } catch { info = null; }
    this.defiBox.hidden = !info;
    this.autresBox.textContent = '';
    this.bacSeed.value = ''; this.bacErr.hidden = true; this.bacForm.hidden = true; this.bacOpen.setAttribute('aria-expanded', 'false');
    if (info) {
      this.defiTitre.textContent = 'Défi du jour, ' + info.date;
      this.defiMod.textContent = info.modNom;
      this.defiDesc.textContent = info.modDesc + ' Graine fixe, difficulté Normal, le plus de points en 20 minutes de jeu.';
      this.defiBest.textContent = info.meilleur === null ? 'Pas encore tenté aujourd’hui.' : 'Ton meilleur score du jour : ' + nombreEspaces(info.meilleur) + ' points.';
      this.defiGo.textContent = 'Lancer le défi du jour';
      for (const a of info.autres) {
        const box = h('div', 'vx-start-resume vx-start-autre', undefined, this.autresBox);
        h('span', 'vx-label', a.kind === 'defi' ? 'Défi sauvegardé' : a.kind === 'bac' ? 'Bac à sable sauvegardé' : 'Partie principale sauvegardée', box);
        h('p', undefined, a.resume, box);
        const btn = h('button', 'vx-btn', a.kind === 'defi' ? 'Reprendre le défi' : a.kind === 'bac' ? 'Reprendre le bac à sable' : 'Reprendre la partie principale', box);
        btn.addEventListener('click', () => this.act.reprendre(a.kind));
      }
    }
    this.resumeLabel.textContent = info && info.courante === 'defi' ? 'Défi en cours' : info && info.courante === 'bac' ? 'Bac à sable en cours' : 'Partie sauvegardée';
    this.resumeBox.hidden = !resume;
    this.rapideBox.hidden = !!resume || !first;
    this.seedIn.value = ''; this.seedErr.hidden = true;
    this.resumeText.textContent = resume || '';
    this.newTitle.hidden = !resume;
    this.cancel.hidden = first || !!resume;
    this.warn.hidden = first;
    this.go.textContent = resume ? 'Lancer une nouvelle partie' : 'Lancer la partie';
    this.go.classList.toggle('vx-btn-swarm', !resume);
    this.pick(current && DIFFICULTIES[current] ? current : 'normal');
  }
}

/** Aperçu de la planète suivante : biome et sa règle, caractère de la colonie, nombre de bastions. */
function appendApercu(parent: HTMLElement, state: GameState): void {
  const a = apercuEssaimage(state);
  const box = h('div', 'vx-preview', undefined, parent);
  h('h4', undefined, 'Planète ' + a.planete + ' : ' + a.biome.nom, box);
  h('p', undefined, a.biome.desc, box);
  if (a.biome.regle) {
    h('div', 'vx-regle-nom', 'Règle du biome : ' + a.biome.regle, box);
    const ul = h('ul', 'vx-regles', undefined, box);
    for (const t of a.biome.lignes) h('li', undefined, t, ul);
  }
  if (a.caractere) {
    const bx = h('div', 'vx-trait', undefined, box);
    h('b', undefined, 'Colonie humaine : ' + a.caractere.nom + '. ', bx);
    h('span', undefined, a.caractere.desc, bx);
  }
  h('p', undefined, a.bastions + (a.bastions > 1 ? ' bastions' : ' bastion') + ' à détruire avant la forteresse.', box);
}
