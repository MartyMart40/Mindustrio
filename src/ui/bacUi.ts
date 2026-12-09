/**
 * Mode bac à sable, côté interface : le panneau d'outils (ressources, apparitions, événements, organes achevés, humains,
 * vitesse, heure), la visée « touche la carte », les textes. Le panneau ne touche jamais à la simulation : chaque geste
 * passe par une commande `bac` que l'application envoie (rejouable, sauvegardable). Le haut du fichier est pur.
 */
import { gesteVerbe, gesteMot } from './geste';
import { CREATURES, HUMANS, METEO, ORGANS, ORGAN_ORDER, STAGE_NAMES, biomeOf } from '../content/content';
import { BAC_PLANETES, BAC_PLUS, BAC_STADES, creaturesBac, bossBac, humainsBac } from '../sim/bac';
import type { BacAct, CreatureId, GameState, HumanId, MeteoId, OrganId } from '../sim/types';
import { h, num } from './dom';

/** Ce que le prochain toucher sur la carte fait apparaître. */
export type Visee =
  | { k: 'creature'; id: CreatureId }
  | { k: 'boss'; id: HumanId }
  | { k: 'organe'; id: OrganId };

/** Vitesses du bac à sable : jusqu'à x8. */
export const VITESSES_BAC = [0.5, 1, 2, 4, 8];

/** Vitesse suivante du bouton de vitesse en bac à sable (x0,5, x1, x2, x4, x8, puis retour). */
export function vitesseSuivanteBac(cur: number): number {
  const i = VITESSES_BAC.indexOf(cur);
  return i < 0 ? 1 : VITESSES_BAC[(i + 1) % VITESSES_BAC.length];
}

/** Nom lisible de la visée. */
export function nomVisee(v: Visee): string {
  if (v.k === 'creature') return CREATURES[v.id].name;
  if (v.k === 'boss') return HUMANS[v.id].name;
  return ORGANS[v.id].name;
}

/** Texte de la barre du bas quand une visée est armée. */
export function texteVisee(v: Visee): string {
  const n = nomVisee(v);
  if (v.k === 'organe') return 'Bac à sable : ' + gesteVerbe() + ' une tuile du tapis pour poser ' + n + ' achevé. Chaque ' + gesteMot('nom') + ' en pose un.';
  if (v.k === 'creature' && CREATURES[v.id].kraken === true) return 'Bac à sable : ' + gesteVerbe() + ' un grand lac pour y faire naître ' + n + '.';
  if (v.k === 'creature' && CREATURES[v.id].flying !== true) return 'Bac à sable : ' + gesteVerbe() + ' le sol pour faire apparaître ' + n + '. Chaque ' + gesteMot('nom') + ' en fait un.';
  return 'Bac à sable : ' + gesteVerbe() + ' la carte pour faire apparaître ' + n + '. Chaque ' + gesteMot('nom') + ' en fait un.';
}

/** La commande qui répond à un toucher en (x, y) avec la visée v. */
export function actionVisee(v: Visee, x: number, y: number): BacAct {
  if (v.k === 'creature') return { k: 'creature', id: v.id, x, y };
  if (v.k === 'boss') return { k: 'boss', id: v.id, x, y };
  return { k: 'organe', id: v.id, x, y };
}

/** Les planètes du choix de l'accueil : « 7. Banquise », jusqu'à BAC_PLANETES. */
export function planetesBac(): { n: number; nom: string }[] {
  const out: { n: number; nom: string }[] = [];
  for (let n = 1; n <= BAC_PLANETES; n++) out.push({ n, nom: n + '. ' + biomeOf(n).name });
  return out;
}

/** Les stades du choix de l'accueil : « 1. Larve » à « 4. Cortex ». */
export function stadesBac(): { n: number; nom: string }[] {
  const out: { n: number; nom: string }[] = [];
  for (let n = 1; n <= BAC_STADES; n++) out.push({ n, nom: n + '. ' + (STAGE_NAMES[n] || '') });
  return out;
}

/** Résumé de deux ou trois lignes d'une partie de bac à sable sauvegardée, pour l'accueil. */
export function resumeBac(planete: number, stade: number, graine: number, secondes: number, duree: (s: number) => string): string {
  let biome = '';
  try { biome = biomeOf(planete).name; } catch { biome = ''; }
  return 'Bac à sable\nPlanète ' + planete + (biome ? ', ' + biome : '') + '\nStade ' + (STAGE_NAMES[stade] || stade) + '\n' + duree(secondes) + ' de jeu\nGraine ' + graine;
}

const METEOS: MeteoId[] = ['poussiere', 'cendres', 'crue', 'orage', 'blizzard', 'eruption', 'miasmes'];

/** Ce que le panneau demande à l'application. */
export interface BacActions {
  /** envoie une commande `bac` ; vrai si elle a réussi */
  commande(a: BacAct): boolean;
  /** arme la visée : le prochain toucher sur la carte */
  viser(v: Visee): void;
  vitesse(n: number): void;
  fermer(): void;
}

/** Panneau d'outils du bac à sable : une carte flottante (à droite sur grand écran, en bas sur téléphone) qui ne bloque pas la carte. */
export class BacPanel {
  readonly el: HTMLElement;
  private act: BacActions;
  private illim!: HTMLButtonElement; private sans!: HTMLButtonElement;
  private heures = new Map<string, HTMLButtonElement>();
  private vit = new Map<number, HTMLButtonElement>();
  private cle = '';

  constructor(parent: HTMLElement, act: BacActions) {
    this.act = act;
    this.el = h('div', 'vx-bac', undefined, parent);
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Bac à sable');
    const head = h('div', 'vx-bac-head', undefined, this.el);
    h('h2', undefined, 'Bac à sable', head);
    const tete = h('div', 'vx-bac-btns', undefined, head);
    const red = h('button', 'vx-btn vx-bac-reduire', 'Réduire', tete);
    red.type = 'button';
    red.setAttribute('aria-expanded', 'true');
    red.addEventListener('click', () => {
      const r = !this.el.classList.contains('vx-reduit');
      this.el.classList.toggle('vx-reduit', r);
      red.textContent = r ? 'Déplier' : 'Réduire';
      red.setAttribute('aria-expanded', r ? 'false' : 'true');
    });
    const x = h('button', 'vx-btn vx-close', 'Fermer', tete);
    x.addEventListener('click', () => act.fermer());
    h('p', 'vx-hint', 'Partie à part : rien ici ne compte pour les hauts faits, les records ni les statistiques.', this.el);
    const body = h('div', 'vx-bac-body', undefined, this.el);

    const section = (titre: string, ouvert = true): HTMLElement => {
      const d = h('details', 'vx-bac-sec', undefined, body);
      d.open = ouvert;
      h('summary', undefined, titre, d);
      return h('div', 'vx-bac-grid', undefined, d);
    };
    const bouton = (parent: HTMLElement, texte: string, fn: () => void, cls = '', titre = ''): HTMLButtonElement => {
      const b = h('button', 'vx-btn vx-bac-btn' + (cls ? ' ' + cls : ''), texte, parent);
      if (titre) b.title = titre;
      b.addEventListener('click', fn);
      return b;
    };

    const res = section('Ressources');
    this.illim = bouton(res, 'Ressources illimitées', () => this.act.commande({ k: 'illimite', on: !this.illim.classList.contains('vx-on') }), 'vx-bac-switch', 'Les stocks se remplissent tout seuls : plus rien ne manque.');
    bouton(res, '+' + String(BAC_PLUS).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' de tout', () => this.act.commande({ k: 'ressources' }), '', 'Ajoute ' + BAC_PLUS + ' de chaque matière au stock.');

    const crea = section('Faire apparaître : créatures');
    const ids = creaturesBac();
    for (const id of ids) {
      const d = CREATURES[id];
      bouton(crea, d.name, () => this.act.viser({ k: 'creature', id }), d.mega === true ? 'vx-bac-mega' : '', (d.desc ? d.desc + ' ' : '') + (d.kraken === true ? 'Se ' + gesteVerbe() + ' sur un grand lac.' : 'Se pose en ' + gesteMot('ger') + ' la carte.'));
    }

    const boss = section('Faire apparaître : boss');
    for (const id of bossBac()) bouton(boss, HUMANS[id].name, () => this.act.viser({ k: 'boss', id }), 'vx-bac-mega', HUMANS[id].desc ?? '');

    const hrare = section('Faire apparaître : humains rares');
    for (const id of humainsBac()) bouton(hrare, HUMANS[id].name, () => this.act.viser({ k: 'boss', id }), '', (HUMANS[id].desc ?? '') + ' Se pose en touchant le sol.');

    const ev = section('Événements');
    bouton(ev, 'Assaut immédiat', () => this.act.commande({ k: 'assaut' }), '', 'Lance l’assaut suivant tout de suite.');
    bouton(ev, 'Pluie de météores', () => this.act.commande({ k: 'meteores' }), '', 'Annonce une pluie de météores : elle tombe dans une vingtaine de secondes.');
    bouton(ev, 'Éclipse', () => this.act.commande({ k: 'eclipse' }), '', 'Annonce une éclipse : la lumière tombe comme la nuit dans une trentaine de secondes, pendant une minute.');
    for (const id of METEOS) bouton(ev, METEO[id].name, () => this.act.commande({ k: 'meteo', id }), '', METEO[id].desc);

    const org = section('Poser achevé : organes et merveilles', false);
    const merv = ORGAN_ORDER.filter((id) => ORGANS[id].merveille === true || ORGANS[id].arche === true || ORGANS[id].abysse === true);
    const autres = ORGAN_ORDER.filter((id) => !merv.includes(id));
    for (const id of [...merv, ...autres]) {
      const d = ORGANS[id];
      bouton(org, d.name, () => this.act.viser({ k: 'organe', id }), merv.includes(id) ? 'vx-bac-mega' : '', 'Se pose achevé sur une tuile du tapis, sans prix ni condition de stade.');
    }

    const hum = section('Humains');
    this.sans = bouton(hum, 'Humains désactivés', () => this.act.commande({ k: 'sansHumains', on: !this.sans.classList.contains('vx-on') }), 'vx-bac-switch', 'Plus d’assauts, de convois ni d’incidents ; les humains présents tombent.');

    const vit = section('Vitesse');
    for (const v of VITESSES_BAC) this.vit.set(v, bouton(vit, 'x' + num(v), () => this.act.vitesse(v)));

    const heure = section('Heure');
    for (const [id, nom] of [['jour', 'Jour'], ['nuit', 'Nuit'], ['auto', 'Cycle normal']] as const) {
      this.heures.set(id, bouton(heure, nom, () => this.act.commande({ k: 'heure', heure: id })));
    }
  }

  get ouvert(): boolean { return !this.el.hidden; }
  ouvrir(): void { this.el.hidden = false; this.cle = ''; }
  fermer(): void { this.el.hidden = true; }

  /** Reflète l'état (interrupteurs, heure, vitesse choisie). Sans changement, ne touche pas au DOM. */
  maj(state: GameState, vitesse: number): void {
    if (this.el.hidden) return;
    const b = state.bac;
    const cle = [b?.illimite ? 1 : 0, b?.sansHumains ? 1 : 0, b?.heure ?? 'auto', vitesse].join('|');
    if (cle === this.cle) return;
    this.cle = cle;
    const on = (e: HTMLButtonElement, v: boolean): void => { e.classList.toggle('vx-on', v); e.setAttribute('aria-pressed', v ? 'true' : 'false'); };
    on(this.illim, b?.illimite === true);
    on(this.sans, b?.sansHumains === true);
    for (const [id, e] of this.heures) on(e, (b?.heure ?? 'auto') === id);
    for (const [v, e] of this.vit) on(e, v === vitesse);
  }
}
