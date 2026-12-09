/**
 * Fiche d'outil : le panneau posé au-dessus du tiroir d'organes (ou du bandeau d'outil) qui dit tout d'un organe,
 * sans survol à attendre : nom, rôle, description entière, coût, chiffres clés tirés des données, lieu de pose,
 * stade requis. Logique pure (rôles, chiffres, placement) et panneau DOM `FicheOutil`.
 */
import { CREATURES, KRAKEN, ORGANS, ORGAN_ORDER, STAGE_NAMES } from '../content/content';
import { TPS } from '../sim/types';
import type { Cost, CreatureId, ItemId, OrganId } from '../sim/types';
import { ITEM_ORDER, ITEMS } from '../content/content';
import { fmt, h, num, setClass, setText } from './dom';
import { isCoarse } from './confort';
import { costChips, costWords, icon } from './widgets';

/** Clé de mémoire (localStorage) : la fiche repliée en barre de titre. */
export const FICHE_OUTIL_KEY = 'voracine.ficheOutil.replie';
/** Clé de mémoire : « Détails » déplié dans la fiche courte (portrait, organe en main). */
export const FICHE_OUTIL_DETAILS_KEY = 'voracine.ficheOutil.details';
/** Part de la hauteur d'écran que la fiche courte ne dépasse pas. */
export const FICHE_COURTE_MAX = 0.22;
/** Hauteur de la fiche (px) à la souris : au-delà, le corps défile au lieu de cacher la carte. */
export const FICHE_PC_MAX_PX = 170;
/** Rappel sous le nom de l'organe en main, après une pose, à la souris. */
export const ASTUCE_LACHER = 'Clic droit ou Échap pour lâcher l’outil';
/** Délai avant de ranger la fiche quand la souris quitte la carte survolée (le temps d'atteindre la fiche), en ms. */
export const FICHE_OUTIL_DELAI_MS = 280;

/** Place gardée pour la fiche au-dessus du tiroir en portrait téléphone, en px (le tiroir défile dans le reste). */
export const FICHE_OUTIL_RESERVE_PX = 170;

/** Rôle en 2 à 4 mots, lisible sous le nom de chaque carte du tiroir. */
export const ROLE_ORGANE: Record<OrganId, string> = {
  epine: 'Tire au sol',
  nodule: 'Pousse seul',
  digesteur: 'Digère le minerai',
  glande: 'Fabrique des matières',
  paroi: 'Barre le passage',
  couveuse: 'Couve des rampants',
  cracheur: 'Acide en zone',
  aiguillon: 'Tire en l’air',
  nid: 'Soigne et rebranche',
  mycelium: 'Produit de la biomasse',
  spawner: 'Étend le tapis',
  matrice: 'Couve des broyeurs',
  vortex: 'Téléporte au cerveau',
  poche: 'Garde la biomasse',
  ruche: 'Couve des volantes',
  perchoir: 'Couve des noctules',
  fanal: 'Leurre de nuit',
  terrier: 'Couve des fouisseuses',
  cocon_royal: 'Couve les méga-bibittes',
  aerodrome: 'Couve des frelons',
  ruchevol: 'Ruche mobile',
  vessie: 'Sentinelle volante',
  meduse: 'Sentinelle de l’air',
  ouvrieres: 'Répare et bâtit',
  pont: 'Franchit un obstacle',
  arbremonde: 'Merveille unique',
  arche: 'Base volante',
  abysse: 'Couve le Kraken',
  lanceciel: 'Antiaérien longue portée',
  bombarde: 'Détruit les bastions',
};

/** Rôle d'un organe : sa catégorie puis son rôle, pour l'en-tête de la fiche. */
export function ligneRole(id: OrganId, categorie: string): string {
  return categorie + ' : ' + ROLE_ORGANE[id].charAt(0).toLowerCase() + ROLE_ORGANE[id].slice(1);
}

const sec = (ticks: number): string => num(ticks / TPS, 1) + ' s';

const nomCreature = (c: CreatureId): string => (CREATURES[c] ? CREATURES[c].name : c);

/** Où l'organe se pose, en une phrase tirée des données. */
export function lieuDePose(id: OrganId): string {
  const d = ORGANS[id];
  if (d.abysse) return 'sur le tapis, à ' + KRAKEN.rayonPose + ' tuiles au plus d’un grand lac (' + KRAKEN.lacMin + ' tuiles d’eau reliées). Un seul par planète';
  if (d.pont) return 'sur un tentacule relié, au bord de l’eau, d’une crevasse ou d’une roche';
  if (d.merveille || d.arche) return 'sur une tuile libre du tapis vivant. Un seul par planète';
  return d.place === 'ligne' ? 'sur un tentacule relié' : 'sur une tuile libre du tapis vivant';
}

/** Ce que l'organe touche : le sol, l'air, les deux, ou les bastions (arme de siège). Null s'il ne tire pas. */
export function cibleTouchee(id: OrganId): string | null {
  const d = ORGANS[id];
  if (!d.range) return null;
  if (d.siege) return 'bastions et forteresse seulement';
  if (d.hitsGround && d.hitsAir) return 'le sol et l’air';
  if (d.hitsAir) return 'l’air seulement';
  return 'le sol seulement';
}

/** Chiffres clés d'un organe, tous calculés depuis les données. `reach` : bonus de portée des évolutions. */
export function chiffresCles(id: OrganId, reach = 1): [string, string][] {
  const d = ORGANS[id];
  const rows: [string, string][] = [];
  if (d.damage) rows.push(['Dégâts', num(d.damage) + (d.splash ? ', en zone de ' + num(d.splash) + (d.splash < 2 ? ' tuile' : ' tuiles') : '')]);
  if (d.cooldown) rows.push(['Cadence', 'un tir toutes les ' + sec(d.cooldown)]);
  if (d.range) rows.push(['Portée', num(Math.round(d.range * reach * 10) / 10, 1) + ' tuiles']);
  const cible = cibleTouchee(id);
  if (cible) rows.push(['Touche', cible]);
  if (d.ammo) rows.push([d.range ? 'Par tir' : 'Par paquet', costWords(d.ammo)]);
  if (d.yield) rows.push(['Production', num(d.yield) + ' de biomasse par seconde']);
  if (d.maxRate) rows.push(['Débit', 'jusqu’à ' + num(d.maxRate) + ' par seconde, réglable']);
  if (d.tapisRadius) rows.push(['Tapis', 'sur ' + num(d.tapisRadius) + ' tuiles autour']);
  if (d.sector) rows.push(['Secteur', num(d.sector) + ' tuiles autour']);
  if (d.lash) rows.push(['Fouet', num(d.lash.damage) + ' dégâts toutes les ' + sec(d.lash.cooldown)]);
  if (d.spawns && d.spawns.length) {
    rows.push(['Couve', d.spawns.map(nomCreature).join(', ')]);
    if (d.spawnTicks) rows.push(['Éclosion', 'toutes les ' + sec(d.spawnTicks) + (d.spawnCost ? ', ' + costWords(d.spawnCost) : '')]);
  }
  if (d.blocks) rows.push(['Effet', 'bloque les humains au sol']);
  rows.push(['Vie', num(d.hp) + ' points']);
  rows.push(['Pousse', 'en ' + sec(d.buildTicks)]);
  return rows;
}

/** Ce qui manque pour payer `cost` avec `stock` : « 12 de fer, 5 de biomasse », ou '' si tout y est. */
export function manque(cost: Cost | null, stock: Partial<Record<ItemId, number>>): string {
  if (!cost) return '';
  const parts: string[] = [];
  for (const id of ITEM_ORDER) {
    const n = cost[id];
    if (!n) continue;
    const m = n - (stock[id] || 0);
    if (m > 1e-9) parts.push(fmt(Math.ceil(m)) + ' ' + ITEMS[id].name.toLowerCase());
  }
  return parts.join(', ');
}

/** Phrase du stade requis quand l'organe est verrouillé, '' sinon. */
export function texteVerrou(id: OrganId, stade: number): string {
  const s = ORGANS[id].stage;
  return stade < s ? 'Verrouillé : stade ' + s + ' requis (' + (STAGE_NAMES[s] || '') + ')' : '';
}

/** Un rectangle d'écran (px). */
export interface Rect { left: number; right: number; top: number; bottom: number }

/**
 * Retrait à droite (px) pour que la fiche, de bande verticale [top, bottom] et de bord droit `droite`, ne recouvre
 * aucun des rectangles `obstacles` (colonne de vue, barre rapide) : leur bord gauche, plus une marge.
 */
export function retraitDroit(top: number, bottom: number, droite: number, obstacles: Rect[], marge = 6): number {
  let limite = droite;
  for (const r of obstacles) {
    if (r.bottom <= top || r.top >= bottom) continue;
    if (r.left < limite) limite = r.left - marge;
  }
  return Math.max(0, droite - limite);
}

/** Ce que la fiche lit de la partie, à chaque image. */
export interface EtatFiche { stock: Partial<Record<ItemId, number>>; stade: number; portee: number }

/** Le panneau DOM. Il ne sait pas où se poser : le HUD lui donne le bas et la hauteur permise (voir `placer`). */
export class FicheOutil {
  readonly el: HTMLElement;
  private head: HTMLElement; private ico: HTMLElement; private nom: HTMLElement; private role: HTMLElement;
  private body: HTMLElement; private desc: HTMLElement; private cout: HTMLElement; private manqueEl: HTMLElement; private verrou: HTMLElement; private facts: HTMLElement;
  private astuce: HTMLElement; private plie: HTMLButtonElement; private codex: HTMLButtonElement;
  private id: OrganId | null = null;
  private chips: Map<ItemId, HTMLElement> | null = null;
  private replie: boolean;
  private choisi: OrganId | null = null; private apercu: OrganId | null = null;
  private cle = '';
  /** repli décidé par la fiche après une première pose (jamais écrit en mémoire) et rappel « lâcher l'outil » */
  private repliAuto = false; private poseFaite = false;
  private court = false; private details: boolean; private det: HTMLButtonElement;

  constructor(parent: HTMLElement, private cats: (id: OrganId) => string, private ouvrirCodex: (id: OrganId) => void) {
    this.el = h('section', 'vx-fo vx-panel', undefined, parent);
    this.el.hidden = true;
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', 'Fiche de l’organe');
    // annoncée : le contenu ne change que quand l'organe change (les couleurs de manque ne passent pas par le texte)
    this.el.setAttribute('aria-live', 'polite');
    this.el.setAttribute('aria-atomic', 'false');
    this.head = h('div', 'vx-fo-head', undefined, this.el);
    this.ico = h('span', 'vx-fo-ico', undefined, this.head);
    const idEl = h('span', 'vx-fo-id', undefined, this.head);
    this.nom = h('b', 'vx-fo-name', '', idEl);
    this.role = h('span', 'vx-fo-role', '', idEl);
    this.astuce = h('span', 'vx-fo-astuce', ASTUCE_LACHER, idEl);
    this.astuce.hidden = true;
    this.codex = h('button', 'vx-btn vx-fo-codex', 'Codex', this.head);
    this.codex.type = 'button';
    this.codex.title = 'Ouvrir la fiche de cet organe dans le Codex';
    this.codex.addEventListener('click', () => { if (this.id) this.ouvrirCodex(this.id); });
    this.plie = h('button', 'vx-btn vx-fo-fold', undefined, this.head);
    this.plie.type = 'button';
    this.plie.addEventListener('click', () => this.setReplie(!this.isReplie()));
    this.body = h('div', 'vx-fo-body', undefined, this.el);
    this.desc = h('p', 'vx-fo-desc', '', this.body);
    const ligneCout = h('div', 'vx-fo-line', undefined, this.body);
    h('span', 'vx-label', 'Coût', ligneCout);
    this.cout = h('span', 'vx-fo-cost', undefined, ligneCout);
    this.manqueEl = h('span', 'vx-fo-lack', '', ligneCout);
    this.verrou = h('p', 'vx-fo-lock', '', this.body);
    this.det = h('button', 'vx-btn vx-fo-det', 'Détails', this.body);
    this.det.type = 'button';
    this.det.addEventListener('click', () => this.setDetails(!this.details));
    this.facts = h('dl', 'vx-fo-facts', undefined, this.body);
    let r = false;
    try { r = window.localStorage.getItem(FICHE_OUTIL_KEY) === '1'; } catch { /* stockage indisponible */ }
    this.replie = r;
    let dt = false;
    try { dt = window.localStorage.getItem(FICHE_OUTIL_DETAILS_KEY) === '1'; } catch { /* stockage indisponible */ }
    this.details = dt;
    this.appliquerReplie();
    this.appliquerDetails();
  }

  get shown(): boolean { return !this.el.hidden; }
  get organe(): OrganId | null { return this.id; }
  /** Vrai si le corps de la fiche est masqué : choix du joueur, ou repli automatique après une pose (sauf aperçu d'une carte). */
  isReplie(): boolean { return this.replie || (this.repliAuto && !this.apercu); }

  /**
   * Un organe vient d'être posé avec l'outil en main : à la souris, la fiche se replie en titre pour libérer la carte
   * et rappelle comment lâcher l'outil. Un joueur qui a lui-même déplié la fiche (clé replie à 0) ou ouvert « Détails » garde sa fiche.
   */
  poseReussie(id: OrganId): void {
    if (id !== this.choisi || this.court || isCoarse()) return;
    this.poseFaite = true;
    let choixDeplie = false;
    try { choixDeplie = window.localStorage.getItem(FICHE_OUTIL_KEY) === '0' || window.localStorage.getItem(FICHE_OUTIL_DETAILS_KEY) === '1'; } catch { /* stockage indisponible */ }
    if (!choixDeplie) this.repliAuto = true;
    this.appliquerReplie();
  }

  setReplie(v: boolean): void {
    this.replie = v;
    this.repliAuto = false;
    try { window.localStorage.setItem(FICHE_OUTIL_KEY, v ? '1' : '0'); } catch { /* stockage indisponible */ }
    this.appliquerReplie();
  }
  /** Version courte (téléphone, organe en main) : les chiffres clés se déplient avec « Détails ». */
  setCourt(v: boolean): void { this.court = v; this.appliquerDetails(); }
  isCourt(): boolean { return this.court; }
  setDetails(v: boolean): void {
    this.details = v;
    try { window.localStorage.setItem(FICHE_OUTIL_DETAILS_KEY, v ? '1' : '0'); } catch { /* stockage indisponible */ }
    this.appliquerDetails();
  }
  private appliquerDetails(): void {
    const masque = this.court && !this.details;
    if (this.facts.hidden !== masque) this.facts.hidden = masque;
    // fiche courte : la description se lit aussi sous « Détails » (le tiroir et le bandeau d'outil disent déjà le rôle et le coût)
    if (this.desc.hidden !== masque) this.desc.hidden = masque;
    if (this.det.hidden !== !this.court) this.det.hidden = !this.court;
    const t = this.details ? 'Moins' : 'Détails';
    if (this.det.textContent !== t) this.det.textContent = t;
    this.det.setAttribute('aria-expanded', String(this.details));
    setClass(this.el, 'vx-fo-court', this.court);
  }
  private appliquerReplie(): void {
    const r = this.isReplie();
    if (this.body.hidden !== r) this.body.hidden = r;
    setClass(this.el, 'vx-fo-replie', r);
    const t = r ? 'Déplier' : 'Replier';
    if (this.plie.textContent !== t) this.plie.textContent = t;
    this.plie.setAttribute('aria-expanded', String(!r));
    const montrer = this.poseFaite && !this.apercu && this.choisi !== null && !isCoarse();
    if (this.astuce.hidden === montrer) this.astuce.hidden = !montrer;
    this.plie.title = r ? 'Déplier la fiche d’outil' : 'Replier la fiche d’outil (elle reste en barre de titre)';
  }

  /** L'organe en main (null : aucun). */
  setChoisi(id: OrganId | null): void {
    if (id === this.choisi) return;
    this.choisi = id;
    // un autre organe (ou plus d'outil) : la fiche reprend sa taille et le rappel repart de zéro
    this.repliAuto = false; this.poseFaite = false;
    this.appliquerReplie();
  }
  /** L'organe survolé, ciblé au clavier ou pressé longuement (null : aucun). Il passe avant celui en main. */
  setApercu(id: OrganId | null): void {
    if (id === this.apercu) return;
    this.apercu = id;
    this.appliquerReplie();
  }
  get apercuId(): OrganId | null { return this.apercu; }
  /** L'organe que la fiche montre. */
  courant(): OrganId | null { return this.apercu ?? this.choisi; }

  private construire(id: OrganId): void {
    const d = ORGANS[id];
    this.id = id;
    this.ico.textContent = '';
    this.ico.appendChild(this.icone(id));
    setText(this.nom, d.name);
    setText(this.role, ligneRole(id, this.cats(id)));
    setText(this.desc, d.desc);
    this.cout.textContent = '';
    this.chips = Object.keys(d.cost).length ? costChips(this.cout, d.cost) : null;
    if (!this.chips) h('span', undefined, 'gratuit', this.cout);
    this.facts.textContent = '';
    this.cle = '';
  }
  /** Dessin de l'icône : fourni par le HUD (le dessin des organes vit dans le rendu). */
  icone: (id: OrganId) => HTMLElement = () => icon(() => { /* sans dessin */ }, 8);

  /** Met la fiche à jour : organe montré, couleurs de manque, verrou, chiffres. Retourne vrai si elle est visible. */
  rafraichir(etat: EtatFiche): boolean {
    const id = this.courant();
    if (!id) { if (!this.el.hidden) { this.el.hidden = true; this.id = null; } return false; }
    if (id !== this.id) this.construire(id);
    const d = ORGANS[id];
    const cle = id + '|' + num(etat.portee, 3) + '|' + (etat.stade < d.stage ? 'v' : '');
    if (cle !== this.cle) {
      this.cle = cle;
      this.facts.textContent = '';
      const lignes: [string, string][] = [['Pose', lieuDePose(id)], ...chiffresCles(id, etat.portee)];
      for (const [k, v] of lignes) { const f = h('div', 'vx-fo-fact', undefined, this.facts); h('dt', undefined, k, f); h('dd', undefined, v, f); }
    }
    const verrou = texteVerrou(id, etat.stade);
    setText(this.verrou, verrou);
    this.verrou.hidden = verrou === '';
    const m = verrou ? '' : manque(d.cost, etat.stock);
    setText(this.manqueEl, m ? 'Il manque ' + m : '');
    this.manqueEl.hidden = m === '';
    if (this.chips) for (const [it, el] of this.chips) setClass(el, 'vx-lack', (etat.stock[it] || 0) < (d.cost[it] || 0));
    if (this.el.hidden) this.el.hidden = false;
    return true;
  }

  /**
   * Pose la fiche : `bas` = distance du bas de la zone au bas de la fiche, `hauteurMax` = place disponible au-dessus,
   * `retraitDroit` = marge à droite pour ne pas recouvrir les boutons de vue ni la barre rapide.
   */
  placer(bas: number, hauteurMax: number, retraitD: number): void {
    const s = this.el.style;
    const b = 'calc(' + Math.round(bas) + 'px + var(--sab))', mh = Math.max(44, Math.floor(hauteurMax)) + 'px', r = Math.round(retraitD) + 'px';
    if (s.bottom !== b) s.bottom = b;
    if (s.maxHeight !== mh) s.maxHeight = mh;
    if (this.el.style.getPropertyValue('--fo-r') !== r) this.el.style.setProperty('--fo-r', r);
  }
}

/** Tous les organes ont leur rôle (utile aux tests). */
export function organesSansRole(): OrganId[] {
  return ORGAN_ORDER.filter((o) => !ROLE_ORGANE[o]);
}
