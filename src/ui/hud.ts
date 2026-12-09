/**
 * Interface : bandeau du haut, barre d'outils, panneaux, messages.
 * Tout le DOM est construit une fois puis mis à jour sur place.
 */
import { gesteVerbe, gesteMot } from './geste';
import { organesDuStade } from './stades';
import {
  BRAIN, CREATURES, DIGEST, DIGESTS, EVOLUTIONS, GAME_NAME, HUMANS, RECIPES, ITEMS, ITEM_ORDER, ORGANS, ORGAN_ORDER, RALLIEMENT, STAGE_NAMES, TENTACLE,
} from '../content/content';
import type { EvolutionDef } from '../content/content';
import { categorieEvo, categorieRepliee, compteurCategorie, evolutionsParCategorie, memoriserCategorie } from './categoriesEvo';
import type { CategorieEvoId } from './categoriesEvo';
import { NodeKind, TPS } from '../sim/types';
import type { CmdResult, Cost, CreatureId, Difficulty, GameState, HumanId, ItemId, OrganId, PostureId } from '../sim/types';
import { canEvolve, evolutionCost, methaneBudget } from '../sim/evolution';
import { rangsAdn } from '../sim/adn';
import { ADN_RANG_KEY, LIGNE_MAINTENANT_ADN, PASTILLE_ADN, aideVue } from './adnAide';
import { ligneMethane } from './methane';
import type { LigneMethane } from './methane';
import { previewWave } from '../sim/waves';
import { drawOrgan, drawRemoveIcon, drawTentacleIcon } from '../render/shapes';
import { drawDrapeauIcon } from '../render/drapeau';
import { compass, fmt, fmtDuration, fmtTime, h, pluriel, setClass, setText } from './dom';
import { brainR, brainSize } from '../render/brain';
import { getAmbianceVolume, getMusicVolume, getVibrations, peutVibrer, setAmbianceVolume, setMusicVolume, setVibrations } from './audio';
import { texteVolume } from './volumes';
import { buildCodex, organFacts } from './codex';
import { etatSurregime } from './siege';
import { currentIndex, evaluate, markDone, nextStep, objectiveList, texteDirect, tutorialActive, uiState } from './objectives';
import { EPINE_EN_ASSAUT, ligneAssaut, type LigneAssaut } from './assautLigne';
import { OBJECTIFS_SIEGE, siegeAdvice } from './conquete';
import type { Objective } from './objectives';
import { economieAdvice } from './economie';

/** secondes de jeu pendant lesquelles le conseil d'économie attend après un conseil de défense, pour ne pas alterner avec lui */
const GARDE_DEFENSE = { attente: 10 };
import { DEFENSE, defenseAdvice } from './defense';
import { conseilNeurogel } from './neurogel';
import { conseilRouleau } from './rouleauGuide';
import { conseilBoss, estConsigneCombat } from './bossGuide';
import type { DefenseAdvice } from './defense';
import { DominationPanel, StartScreen, planetName, targetList } from './planet';
import { CONSEILS_REVUS, INTRO_KEY } from './conseils';
import { entreeClavier, texteClavier } from './entree';
import { GardeFocus, marquerDialogue, toucheFermeEncart } from './focus';
import { FondTitre } from './ecranTitre';
import { conquestStatus } from '../sim/planet';
import { marchSeconds } from '../sim/path';
import { History, Meter } from './stats';
import { HAUTS_FAITS, iconeHautFait, lireMemoire } from './hautsFaits';
import type { PartieKind } from './defiJour';
import { NOUVEAUTES, dateFr, marquerVue, nouveauAVoir, type Nouveaute } from './nouveautes';
import { analyserProd, bilanOrganes, debitSigne, infobulleBiomasse, pireLigne, soldeBiomasse, texteSolde } from './bilanProd';
import { colorDot, costChips, fmtK, icon, neg, num, refusedMatters } from './widgets';
import { surregimeVisible } from './pile';
import { FileAttente, FileCalme, Journal, LIFE_MAX_MS, PRIO_ACTION, abregeToast, familleGroupe, MIN_READ_MS, Router, TOAST_MAX_ASSAUT, TOAST_MAX_DESKTOP, TOAST_MAX_PHONE, estPatient, levelOf, messageLife, prioriteFile } from './messages';
import type { JournalFilter, Kind, Level } from './messages';
import { causesDefaite, conseilDefaite } from './fin';
import { buildConfort, getPref, isCoarse, majConfort, setPref } from './confort';
import { basculerReplie, lireReplie } from './replie';
import { GLISSE_BOUTON_PX, RAPIDE_KEY, boutonsRapides, colonneRepliee, decalageColonneTiroir, lireRecents, noterRecent, rapideVisible } from './rapide';
import type { CleRapide } from './rapide';
import { modeDoigt } from './tactile';
import { pickText } from './pousse';
import { SPEED_LONG_PRESS_MS, rhythmNote, speedLabel, togglePosePref } from './rythme';
import { adaptVue, pulsionVue } from './milieu';
import { cibleOrgane, estCible, libelleLancer, noterStock, nonPayable, pourcent, texteEpargne, texteEstimation } from './epargneUi';
import type { Echantillon } from './epargneUi';
import { raisonRefus, vueEpargne } from '../sim/epargne';
import type { CibleEpargne } from '../sim/types';
import { ORGAN_CATS, Trouver, soucis, soucisTexte } from './trouver';
import { LIBELLE_GISEMENT } from './gisements';
import { CODEX_FLASH_MS, Fiche, TOOL_HOLD_MS } from './fiche';
import { FICHE_OUTIL_DELAI_MS, FICHE_COURTE_MAX, FICHE_OUTIL_RESERVE_PX, FICHE_PC_MAX_PX, FicheOutil, ROLE_ORGANE, retraitDroit } from './ficheOutil';
import type { FicheModel } from './fiche';
import { VOIE_IDS, raisonExclue, voiesStatiques, voiesVue } from './voies';
import { VOILE, meteoBadge } from './regles';
import { TOOL_KEYS, lignesAide } from './raccourcis';
export { TOOL_KEYS };
import { montrerZoneCopie, partagerDepuisClic } from './partage';
import { modDe, nombreEspaces, resteDefi, scoreDe, texteDePartage } from '../sim/defi';
import type { InfoDefiAccueil, ResultatDefi } from './defiJour';
import { bossBarre, bossProchain, bossResume, humainsRestantsHorsBoss } from './boss';
import { decoderProgression } from './progression';
import type { Entrees } from './progression';

export type Tool =
  | { kind: 'aucun' }
  | { kind: 'tentacule' }
  | { kind: 'organe'; organ: OrganId }
  | { kind: 'retirer' }
  | { kind: 'ralliement' };

export interface HudActions {
  setSpeed(n: number): void;
  selectTool(t: Tool): void;
  /** lève le drapeau de ralliement (commande sans point) */
  leverDrapeau(): void;
  /** glisser depuis un bouton de la barre rapide : début, mouvement, fin (pose à l'endroit du lâcher) ou annulation ; positions écran */
  glisserOutil(phase: 'debut' | 'bouge' | 'fin' | 'annule', t: Tool, clientX: number, clientY: number): void;
  buy(id: string): CmdResult;
  goto(x: number, y: number): void;
  newGame(difficulty?: Difficulty, seed?: number): void;
  /** défi du jour : lance celui de la date donnée (aujourd'hui par défaut), reprend l'autre partie, infos de l'accueil */
  newDefi(date?: string): void;
  /** bac à sable : lance une partie séparée (planète, stade, graine facultative) ; ouvre ou ferme son panneau d'outils */
  newBac(planete: number, stade: number, seed?: number): void;
  bacOuvrir(): void;
  reprendre(kind: PartieKind): boolean;
  infoDefi(): InfoDefiAccueil;
  swarm(gene: string): CmdResult;
  adapter(id: string): CmdResult;
  saveNow(): boolean;
  /** « Revoir les conseils » : bulles de découverte et autres conseils vus une fois */
  revoirConseils(): void;
  loadLast(): boolean;
  hasSave(): boolean;
  /** instantané du début de l'assaut précédent (ou à défaut de l'assaut en cours) */
  hasWaveSave(): boolean;
  loadWaveSave(): boolean;
  getVolume(): number;
  setVolume(v: number): void;
  exportText(): string;
  /** renvoie un message d'erreur, ou null si le chargement a réussi */
  importText(text: string): string | null;
  /** texte de toute la progression (partie en cours, carrière, hauts faits, réglages) pour changer d’appareil */
  copierProgression(): string;
  /** remplace toute la progression locale puis recharge la page ; renvoie un message d’erreur si rien n’a pu être fait */
  appliquerProgression(entrees: Entrees): string | null;
  isMuted(): boolean;
  setMuted(m: boolean): void;
  togglePause(): void;
  cycleSpeed(): void;
  zoom(factor: number): void;
  /** revient au départ automatique des tentacules */
  autoOrigin(): void;
  /** bascule « En série » (organes posés au premier toucher) ; renvoie le nouvel état */
  toggleSerie(): boolean;
  /** ouvre le choix du départ : le prochain toucher sur la carte prend le tentacule ou le cerveau le plus proche */
  pickOrigin(): void;
  recenter(): void;
  /** amène la vue sur la cible de l'objectif courant */
  showGoal(): void;
  /** centre la vue sur l'attaque en cours */
  seeAttack(): void;
  /** position du cerveau à l'écran, en pixels (centre et rayon visuel) : les notifications s'écartent de lui ; absent : pas d'écartement */
  brainEcran?(): { x: number; y: number; r: number } | null;
  /** centre la vue sur le meilleur point de la route de l'assaut pour poser une défense */
  seeRoute(): void;
  /** ouvre la fiche de réglage de l’organe d’identifiant `id`, à défaut du premier organe de ce type */
  tuneFirst(type: OrganId, id?: number): void;
  /** reprend le jeu s'il est en pause */
  resume(): void;
  /** lance le surrégime (la raison d'un refus est déjà montrée par l'interface) */
  overdrive(): CmdResult;
  /** ferme la fiche d'inspection et la fiche de réglage */
  closeInspect(): void;
  /** actions de la fiche d'inspection */
  ficheTune(): void;
  ficheNext(): void;
  ficheRemove(): void;
  /** consigne d'une couveuse ou d'une matrice (éclosion et / ou posture) */
  ficheOrder(hatch?: CreatureId, posture?: PostureId): void;
  ficheOrderAll(): void;
  /** « Envoyer au drapeau » d'une couveuse : poser son drapeau (mode pose) ou revenir au drapeau général */
  ficheDrapeau(mode: 'poser' | 'general'): void;
  /** objectif d'épargne : choisir la cible, annuler, lancer quand tout est réuni (la raison d'un refus est déjà montrée par l'interface) */
  epargner(cible: CibleEpargne): void;
  epargneAnnuler(): void;
  epargneLancer(): void;
  /** plans à coller */
  ficheSame(): void;
  /** « Pousser ici » de la fiche d'une tuile */
  fichePush(): void;
  /** Pont aérien : arme la visée de l'autre rive */
  fichePont?(): void;
  /** bouton Gisement et « Autre » : propose un tracé vers le gisement libre suivant */
  nextDeposit(): void;
  /** pastille Soucis : mène au prochain organe coupé, à sec ou blessé */
  nextTrouble(): void;
  ficheCopyPlan(): void;
  fichePastePlan(): void;
  ficheNextPlan(): void;
  /** « Fais-le » du guide de défense : pose ce que le conseil demande, après confirmation */
  doGoal(): void;
  /** « Montrer » : fait ressortir ces types d'organes ; « Voir » : mène la vue au prochain organe du type ; « Masquer » */
  showTypes(types: string[], label: string): void;
  seeType(type: string): void;
  clearFocus(): void;
  /** photo de la colonie (cadrage, bandeau, partage ou téléchargement) ; renvoie le message à montrer */
  photo(): Promise<string>;
  /** entre dans le mode photo (pause, HUD caché, filtres) */
  modePhoto(): void;
  /** ouvre la carte galactique par-dessus le menu ou l'accueil */
  carteGalactique(): void;
}

/** Les fenêtres ouvertes par la rangée de boutons du Menu, dans l'ordre de ces boutons : Échap les referme et revient au Menu. */
export const FENETRES_DU_MENU: readonly string[] = ['production', 'codex', 'nouveautes', 'hautsfaits'];
export type PanelId = 'evolution' | 'menu' | 'production' | 'codex' | 'domination' | 'accueil' | 'nouveautes' | 'journal' | 'organes' | 'hautsfaits' | 'defifin';

export interface TipLine { t: string; cls?: string }

/** Noms courts pour la barre d'outils. */
/** Libellés courts de la barre d'outils en portrait étroit (8 boutons de 44 px sur 390 px : sept lettres au plus à 11 px). */
const TOOL_SHORT: Record<string, string> = { Tentacule: 'Tentac.', Ralliement: 'Rallie.', Digestion: 'Digest.', 'Vue libre': 'Vue' };
/** Écart de défilement (px) sous lequel on ne scrolle pas la bande de stock avant le tremblement d'une matière. */
/** Paysage téléphone : places des notifications (classes de .vx-msgs, voir style.css), dans l'ordre d'essai. '' : sous les pastilles, à droite. */
const PLACES_MSGS = ['', 'vx-mp-g', 'vx-mp-gb', 'vx-mp-d', 'vx-mp-b'];
const STOCK_SCROLL_MARGIN = 8;
/** Déplacement du doigt (px) au-delà duquel un geste sur la bande de stock est un glissé, pas un toucher. */
const STOCK_DRAG_PX = 8;
const SHORT: Record<string, string> = {
  nodule: 'Nodule', nid: 'Nid', mycelium: 'Mycélium', epine: 'Épine', digesteur: 'Digesteur', glande: 'Glande', paroi: 'Paroi', couveuse: 'Couveuse',
  cracheur: 'Cracheur', aiguillon: 'Aiguillon', lanceciel: 'Lance-ciel', meduse: 'Méduse', ouvrieres: 'Ouvrières', pont: 'Pont', matrice: 'Matrice', vortex: 'Vortex', poche: 'Poche', spawner: 'Tapis', bombarde: 'Bombarde', ruche: 'Ruche', perchoir: 'Perchoir', fanal: 'Fanal', terrier: 'Terrier', cocon_royal: 'Cocon', aerodrome: 'Aérodrome', ruchevol: 'Ruche vol.', vessie: 'Vessie', arbremonde: 'Arbre-monde', arche: 'Arche', abysse: 'Abysse',
};

const BRANCHES: { id: EvolutionDef['branch']; name: string }[] = [
  { id: 'cerveau', name: 'Cerveau' },
  { id: 'tentacules', name: 'Tentacules' },
  { id: 'defense', name: 'Défense' },
  { id: 'creatures', name: 'Créatures' },
];


const svg = (d: string): string => '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
const ICON_HAND = svg('<path d="M7 11V5.5a1.2 1.2 0 0 1 2.4 0V10M9.4 10V4.2a1.2 1.2 0 0 1 2.4 0V10M11.8 10V5a1.2 1.2 0 0 1 2.4 0v6M14.2 8.4a1.2 1.2 0 0 1 2.4 0v5.1c0 3-2 5-5 5-2.4 0-3.6-1-4.8-3L4.6 12a1.2 1.2 0 0 1 2-1.3L7.6 12"/>');
const ICON_TARGET = svg('<circle cx="10" cy="10" r="5"/><circle cx="10" cy="10" r="1.2" fill="currentColor"/><path d="M10 2v3M10 15v3M2 10h3M15 10h3"/>');
const ICON_LIST = svg('<path d="M7 5h10M7 10h10M7 15h10"/><circle cx="3.6" cy="5" r="1" fill="currentColor"/><circle cx="3.6" cy="10" r="1" fill="currentColor"/><circle cx="3.6" cy="15" r="1" fill="currentColor"/>');
const ICON_MAP = svg('<path d="M3 5l4.5-2 5 2L17 3v12l-4.5 2-5-2L3 17zM7.5 3v12M12.5 5v12"/>');
const MAP_KEY = 'voracine.carte';
/** Durée (ms) pendant laquelle la colonne de vue reste dépliée hors outil, avant de rendre la place à la barre rapide. */
const CORNER_OPEN_MS = 8000;
const OBJ_KEY = 'voracine.voirObjectifs';
/** Durée (ms) pendant laquelle un objectif nouveau reste affiché en entier avant de se réduire à une ligne (portrait). */
const OBJ_NEUF_MS = 20000;
/** Hauteur gardée libre au-dessus de la barre d'outils au cadrage de départ : celle du tiroir d'organes ouvert (une rangée de cartes). */
const TIROIR_RESERVE_PX = 104;
const PULSION_KEY = 'voracine.pulsionVue';
/** La fenêtre Nouveautés ne s'ouvre pas dans les N secondes qui précèdent un assaut. */
const NEWS_BEFORE_ASSAULT_S = 60;
const USEFUL: ItemId[] = ITEM_ORDER.filter((id) => !DIGEST[id]);

const SOUND_ON = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/><path d="M12.5 7a4 4 0 0 1 0 6M14.6 4.8a7 7 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const SOUND_OFF = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/><path d="M13 7.5l5 5M18 7.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

/** Bouton d'une notification : libellé et geste (par exemple passer en qualité Auto). */
export interface ToastAction { label: string; run: () => void }
type ToastEl = HTMLDivElement & { _goto?: { x: number; y: number }; _t1?: number; _t2?: number };

interface EvoCard {
  def: EvolutionDef; root: HTMLElement; name: HTMLElement; costBox: HTMLElement; status: HTMLElement;
  btn: HTMLButtonElement; costKey: string; meth: HTMLElement; lien?: HTMLButtonElement;
}
interface CatEvoUi { id: CategorieEvoId; btn: HTMLButtonElement; body: HTMLElement; count: HTMLElement; badge: HTMLElement; sec: HTMLElement; total: number; key: string; regler?: (replie: boolean) => void }
interface VoieBox { voie: string; head: HTMLElement; note: HTMLElement; box: HTMLElement; tag: HTMLElement; stade: number }

interface ToolBtn { tool: Tool; btn: HTMLButtonElement; note: HTMLElement; chips: Map<ItemId, HTMLElement> | null; organ: OrganId | null; name: string; desc: string; cost: Cost | null; costEl?: HTMLElement; lockEl?: HTMLElement }

interface ProdRow { row: HTMLElement; stock: HTMLElement; rate: HTMLElement; total: HTMLElement; why: HTMLElement; whyTxt: HTMLElement; go: HTMLButtonElement; cause: { type: OrganId; id: number } | null }

const USAGE_KEY = 'voracine.usage';
/** Catégories de la barre d'outils. Un organe absent de toutes les listes va dans Récolte. */
const CAT_LOOK: Record<string, { icon: string; title: string }> = {
  recolte: { icon: '❀', title: 'Récolter et acheminer : nodule, mycélium, spawner de tapis, vortex' },
  production: { icon: '⚙', title: 'Transformer et garder les matières : digesteur, glande, poche' },
  defense: { icon: '⛨', title: 'Défendre et réparer : épine, paroi, cracheur, aiguillon, lance-ciel, méduse-sentinelle, nid d’ouvrières, nid' },
  attaque: { icon: '⚔', title: 'Créatures, méga-bibittes et arme de siège : couveuse, ruche ailée, terrier, matrice, cocon royal, aérodrome, bombarde' },
};
const TOOL_CATS: { id: string; name: string; icon: string; title: string; organs: OrganId[] }[] = [
  { id: 'fav', name: 'Favoris', icon: '★', title: 'Tes 5 organes les plus utilisés', organs: [] },
  ...ORGAN_CATS.map((c) => ({ id: c.id, name: c.name, icon: CAT_LOOK[c.id]?.icon || '•', title: CAT_LOOK[c.id]?.title || c.name, organs: c.organs })),
];

export class Hud {
  private root: HTMLElement;
  private act: HudActions;
  private seen = new Set<ItemId>();
  private stockEls = new Map<ItemId, { chip: HTMLElement; num: HTMLElement }>();
  private stage!: HTMLElement;
  private hpFill!: HTMLElement; private hpNum!: HTMLElement; private hpBox!: HTMLElement; private stockEl!: HTMLElement; private hpLine = '';
  private alerte!: HTMLElement;
  private evoBtn!: HTMLButtonElement;
  private tools: ToolBtn[] = [];
  private waveTitle!: HTMLElement; private wavePhase!: HTMLElement; private waveDir!: HTMLElement;
  private waveTog!: HTMLButtonElement;
  private overBtn!: HTMLButtonElement; private overLabel!: HTMLElement; private overKey = '';
  private waveHurry!: HTMLElement;
  private modeRoute!: HTMLButtonElement;
  private waveComp!: HTMLElement; private wavePanel!: HTMLElement; private waveCompKey = '';
  private objFlash!: HTMLElement; private flashTick = -999; private flashKey = '';
  private objPanel!: HTMLElement; private objList!: HTMLElement; private objCount!: HTMLElement;
  /** objectif courant (le premier non accompli), ou null quand tout est fait */
  objective: Objective | null = null;
  /** conseil de défense en cours (il remplace l'objectif de la liste tant que le besoin dure) */
  /** nodules reliés sans aucune ressource dans leur secteur (renseigné par l'application) */
  emptyNodules = 0;
  private advice: DefenseAdvice | null = null; private adviceTick = -100; private adviceShown: DefenseAdvice | null = null; private adviceShownAt = 0;
  /** dernier tic où le guide de défense avait un conseil : l'économie attend un peu après, pour ne pas clignoter */
  private defenseSeen = -1e9;
  private objGo!: HTMLButtonElement; private objVoir: { type: OrganId; id?: number } | null = null;
  private objDo!: HTMLButtonElement;
  private sideEl!: HTMLElement; private objTog!: HTMLButtonElement; private objShown = false; private bacObj = false; private objPref: '' | '0' | '1' = '';
  private objStep!: HTMLElement; private guideKey = '';
  /** instant du dernier message de refus (l'infobulle lui laisse la place) */
  badAt = 0;
  private prodTune!: HTMLElement; private prodTuneKey = '';
  private pausedEl!: HTMLElement; private fadeEl!: HTMLElement; private cornerOpen = false; private cornerKey = ''; private cornerOpenAt = 0;
  private lastSpeed = 1;
  private objKey = '';
  /** Horloge (ms) du dernier changement d’objectif ou de conseil : en portrait, la pastille se réduit à une ligne quand plus rien n’y est nouveau. */
  private objNeufAt = 0;
  private toasts!: HTMLElement; private msgs!: HTMLElement;
  private modalTimer = 0;
  private lastState: GameState | null = null;
  private flashRef = new Map<ItemId, { ref: number; at: number }>();
  private bannerEl!: HTMLElement; private bannerTimer = 0;
  private hurtEl!: HTMLElement; private hurtAt = 0;
  private tipEl!: HTMLElement;
  private modal!: HTMLElement;
  private garde!: GardeFocus; private dernierPanneau: HTMLElement | null = null;
  private evoPanel!: HTMLElement; private evoCards: EvoCard[] = []; private evoStage!: HTMLElement; private voieBoxes: VoieBox[] = []; private catsEvo: CatEvoUi[] = [];
  private evoNow!: HTMLElement; private evoNowKey = ''; private voieArme: { id: string; timer: number } | null = null;
  private meteoEl!: HTMLElement; private veilEl!: HTMLElement; private meteoKey = '';
  private menuPanel!: HTMLElement; private menuStatus!: HTMLElement; private menuText!: HTMLTextAreaElement;
  private confirmBox!: HTMLElement;
  private progBox!: HTMLElement; private progText!: HTMLTextAreaElement; private progEntrees: Entrees | null = null;
  private progNon!: HTMLButtonElement; private progMsg!: HTMLElement;
  private defeatPanel!: HTMLElement; private defeatConseil!: HTMLElement; private defeatStats!: HTMLElement; private defeatReload!: HTMLButtonElement;
  private errorEl!: HTMLElement;
  private head!: HTMLElement; private under!: HTMLElement;
  private rateEl!: HTMLElement; private bioChip!: HTMLElement;
  private famineEl!: HTMLElement; private famineText!: HTMLElement; private famineKey = '';
  /** barre de vie de boss, en haut de l'écran pendant le combat */
  private bossNomKey = ''; private bossEl!: HTMLElement; private bossName!: HTMLElement; private bossFill!: HTMLElement; private bossPct!: HTMLElement; private bossHum!: HTMLElement; private bossNac!: HTMLElement; private bossCuve!: HTMLElement; private bossCuveFill!: HTMLElement; private bossKey = '';
  private soundBtn!: HTMLButtonElement; private prodBtn!: HTMLButtonElement; private codexBtn!: HTMLButtonElement;
  private toolKey = '?';
  private modeEl!: HTMLElement; private modeRhythm!: HTMLElement; private modeRhythmLong!: HTMLElement; private modeRhythmShort!: HTMLElement; private modeH = 0; private modePose!: HTMLButtonElement; private lastSlow = 'ralenti'; private modeName!: HTMLElement; private modeDesc!: HTMLElement; private modeCost!: HTMLElement;
  private modeChips: Map<ItemId, HTMLElement> | null = null; private modeCostDef: Cost | null = null;
  private modeTool: ToolBtn | null = null;
  private modeStart!: HTMLElement; private modeAuto!: HTMLButtonElement; private modeChange!: HTMLButtonElement; private modeDeposit!: HTMLButtonElement; private modeSerie!: HTMLButtonElement; private modeLever!: HTMLButtonElement; private modeDescTimer = 0;
  private propBox!: HTMLElement; private propText!: HTMLElement; private propOkBtn!: HTMLButtonElement; private propCancelBtn!: HTMLButtonElement; private propAltBtn!: HTMLButtonElement; private propKey = '';
  private propAlt: () => void = () => { /* rien */ };
  private pulsBtn!: HTMLButtonElement; private pulsTxt!: HTMLElement; private pulsBar!: HTMLElement; private pulsTick = -1; private pulsKey = '';
  private adaptBtn!: HTMLButtonElement; private adaptNum!: HTMLElement; private adaptKey = '';
  private soucisBtn!: HTMLButtonElement; private soucisNum!: HTMLElement; private soucisTick = -1; private soucisKey = '';
  private epRoot!: HTMLElement; private epTitle!: HTMLElement; private epMiniFill!: HTMLElement; private epRows!: HTMLElement; private epEst!: HTMLElement;
  private epGo!: HTMLButtonElement; private epCancel!: HTMLButtonElement; private epTick = -1; private epKey = ''; private epRowKey = ''; private epHist: Echantillon[] = []; private epReunieVue = false;
  private epRowEls = new Map<string, { fill: HTMLElement; txt: HTMLElement }>();
  private modeEpargne!: HTMLButtonElement; private modeEpargneCible: CibleEpargne | null = null;
  private propOk: () => void = () => { /* rien */ }; private propCancel: () => void = () => { /* rien */ };
  private rootsKey = '';
  private prodRoots = '';
  private pauseBtn!: HTMLButtonElement; private speedBtn!: HTMLButtonElement;
  private freeBtn!: HTMLButtonElement;
  private corner!: HTMLElement; private toolbar!: HTMLElement;
  private introEl: HTMLElement | null = null;
  private waveShort!: HTMLElement; private objLine!: HTMLElement; private menuSound!: HTMLButtonElement;
  private prodPanel!: HTMLElement; private prodRows = new Map<ItemId, ProdRow>();
  private prodAlert!: HTMLElement; private prodAlertTxt!: HTMLElement; private prodAlertGo!: HTMLButtonElement; private prodAlertCause: { type: OrganId; id: number } | null = null;
  private prodBio!: HTMLElement; private prodCounts!: HTMLElement; private prodCountKey = '';
  private newsPanel!: HTMLElement; private newsPop!: HTMLElement; private newsPopShown = false; private newsDots: HTMLElement[] = [];
  private codexPanel!: HTMLElement; private codexBuilt = false; private codexNav!: HTMLElement; private codexBody!: HTMLElement;
  private codexRecherche: { effacerRecherche(): void } | null = null; private codexRetour!: HTMLButtonElement; private codexPos = -1;
  readonly meter = new Meter();
  readonly history = new History();
  private domPanel!: DominationPanel; private startScreen!: StartScreen; private fondTitre!: FondTitre; private confortHead!: HTMLElement; private backToStart = false; private depuisMenu: HTMLElement | null = null; private savedEl!: HTMLElement; private savedTimer = 0; private defeatDefi!: HTMLElement; private defeatCauses!: HTMLElement; private defeatRetry!: HTMLButtonElement; private defeatSeed: { d: Difficulty; seed: number } = { d: 'normal', seed: 1 }; private domBtn!: HTMLButtonElement; private domLine!: HTMLElement;
  private warpEl!: HTMLElement; private menuPlanet!: HTMLElement; private firstStart = false;
  private defeatWave!: HTMLButtonElement; private defeatChart!: HTMLCanvasElement; private defeatRecord!: HTMLElement;
  /** dernier taux net de biomasse par seconde (revenu récent moins métabolisme) */
  net = 0;
  private lastToast = new Map<string, { el: HTMLElement; firstAt: number }>();
  /** aiguille les messages : budget, regroupement, journal (voir messages.ts) */
  private router = new Router();
  private journal = new Journal();
  private journalFilter: JournalFilter = 'tout';
  private dfPanel!: HTMLElement; private dfBody!: HTMLElement; private defiEl!: HTMLElement; private defiTxt = ''; private defiRetryDate = ''; private bacRetry: { planete: number; stade: number; seed: number } | null = null; private bacEl!: HTMLButtonElement; private bacTxt = ''; private hfPanel!: HTMLElement; private hfBody!: HTMLElement; private journalPanel!: HTMLElement; private journalList!: HTMLElement; private bellBtn!: HTMLButtonElement; private bellNum!: HTMLElement;
  private journalFilters: Partial<Record<JournalFilter, HTMLButtonElement>> = {};
  private refreshGuideBtns: () => void = () => { /* construit avec le menu */ };
  /** notifications critiques en attente de la fin de la bannière (téléphone) */
  /** messages qui attendent la fin d'une bannière ou la lecture du message affiché (file, voir messages.ts) */
  private deferred = new FileAttente<{ text: string; kind: Kind; goto?: { x: number; y: number }; group?: string; short: boolean; action?: ToastAction }>();
  private drainTimer = 0;
  /** messages sans urgence reportés pendant l'assaut, montrés au calme suivant (ils sont déjà au journal) */
  private reporte = new FileCalme<{ text: string; kind: Kind; goto?: { x: number; y: number }; group?: string; short: boolean; action?: ToastAction }>();
  private enAssaut = false;
  /** instant (ms) de la dernière bannière, et dernier contrôle de la place des notifications par rapport au cerveau */
  private bannerAt = -Infinity; private placeAt = 0;
  /** instant (ms) où la notification la plus récente est apparue */
  private lastShownAt = -Infinity;
  /** ligne d'outil : messages de geste, au-dessus de la barre d'outils */
  private sayEl!: HTMLElement; private sayMsg!: HTMLElement; private sayTimer = 0; private sayGroup = ''; private sayText = ''; private sayKind: Kind = 'info';
  open: 'aucun' | PanelId | 'defaite' = 'aucun';

  constructor(root: HTMLElement, actions: HudActions, minimap: HTMLCanvasElement) {
    this.root = root; this.act = actions;
    this.buildTop();
    this.buildSide();
    this.buildToolbar();
    this.rapideEl = h('div', 'vx-rapide', undefined, root);
    this.rapideEl.hidden = true;
    try { this.rapideRecents = lireRecents(window.localStorage.getItem(RAPIDE_KEY)); } catch { this.rapideRecents = []; }
    this.buildCorner(minimap);
    this.buildFleche();
    this.undoEl = h('button', 'vx-btn vx-undo', undefined, root);
    this.undoEl.hidden = true;
    this.undoTxt = h('span', 'vx-undo-txt', '', this.undoEl);
    this.undoSec = h('span', 'vx-undo-sec', '', this.undoEl);
    this.undoEl.addEventListener('click', () => this.undoFn());
    this.focusEl = h('div', 'vx-focus vx-panel', undefined, root);
    this.focusEl.hidden = true;
    this.focusTxt = h('span', 'vx-focus-txt', '', this.focusEl);
    const fb = h('button', 'vx-btn vx-focus-btn', 'Masquer', this.focusEl);
    fb.addEventListener('click', () => this.act.clearFocus());
    this.fiche = new Fiche(root, {
      close: () => this.act.closeInspect(),
      tune: () => this.act.ficheTune(),
      next: () => this.act.ficheNext(),
      codex: () => { if (this.ficheOrgan) this.openCodex(this.ficheOrgan); },
      epargner: (c) => this.act.epargner(c),
      remove: () => this.act.ficheRemove(),
      order: (hatch, posture) => this.act.ficheOrder(hatch, posture),
      orderAll: () => this.act.ficheOrderAll(),
      drapeau: (m) => this.act.ficheDrapeau(m),
      same: () => this.act.ficheSame(),
      push: () => this.act.fichePush(),
      pont: () => { if (this.act.fichePont) this.act.fichePont(); },
      copyPlan: () => this.act.ficheCopyPlan(),
      pastePlan: () => this.act.fichePastePlan(),
      nextPlan: () => this.act.ficheNextPlan(),
      icon: (organ) => icon((g, x, y, u) => drawOrgan(g, organ, x, y, u, 0, ORGANS[organ].color)),
    });
    // une seule colonne de messages sous les pastilles : la bannière d'assaut d'abord, les notifications ensuite
    this.msgs = h('div', 'vx-msgs', undefined, this.under);
    this.bannerEl = h('div', 'vx-banner', undefined, this.msgs);
    // annonces aux lecteurs d'écran : la bannière (assaut, éclipse) et les notifications affichées, sans relire les fusions « (x3) »
    this.bannerEl.setAttribute('role', 'status');
    this.bannerEl.setAttribute('aria-live', 'polite');
    this.bannerEl.setAttribute('aria-atomic', 'true');
    this.toasts = h('div', 'vx-toasts', undefined, this.msgs);
    this.toasts.setAttribute('role', 'log');
    this.toasts.setAttribute('aria-live', 'polite');
    this.toasts.setAttribute('aria-relevant', 'additions');
    this.buildIntro();
    this.pausedEl = h('button', 'vx-paused', 'En pause, ' + (isCoarse() ? 'touche' : 'clique') + ' pour reprendre', this.msgs);
    this.pausedEl.addEventListener('click', () => this.act.resume());
    this.fadeEl = h('div', 'vx-toolfade', undefined, root);
    this.fadeEl.addEventListener('click', () => { this.toolbar.scrollBy({ left: 180, behavior: 'smooth' }); });

    this.veilEl = h('div', 'vx-veil', undefined, root);
    this.hurtEl = h('div', 'vx-hurt', undefined, root);
    this.tipEl = h('div', 'vx-tip', undefined, root);
    this.sayEl = h('div', 'vx-say', undefined, root);
    this.buildModals();
    this.refreshNewsDots();
    this.errorEl = h('div', 'vx-error', undefined, root);
    // mention « en pause » dans l'en-tête des panneaux qui arrêtent le jeu
    for (const hd of Array.from(root.querySelectorAll('.vx-dialog-head'))) { const n = h('span', 'vx-pause-note', 'jeu en pause'); hd.insertBefore(n, hd.querySelector('.vx-close')); }
  }

  // ------------------------------------------------------------ interface repliée
  private fleche!: HTMLButtonElement;
  private buildFleche(): void {
    const b = h('button', 'vx-replie-btn', undefined, this.root);
    h('i', undefined, undefined, b);
    b.addEventListener('click', () => this.basculerReplie());
    this.fleche = b;
    try { window.addEventListener('voracine-confort', () => this.appliquerReplie()); } catch { /* sans fenêtre */ }
    this.appliquerReplie();
  }
  /** Replie ou déplie l'interface (flèche, touche I) ; l'état est mémorisé avec les réglages de confort. */
  basculerReplie(): void {
    let st: Storage | null = null;
    try { st = window.localStorage; } catch { st = null; }
    const n = basculerReplie(st);
    // le stockage peut manquer : la classe suit quand même le geste
    this.poserReplie(n);
    try { window.dispatchEvent(new Event('voracine-confort')); } catch { /* sans fenêtre */ }
  }
  /** Vrai si l'interface est actuellement repliée. */
  estReplie(): boolean { return this.root.classList.contains('vx-replie'); }
  private appliquerReplie(): void {
    let st: Storage | null = null;
    try { st = window.localStorage; } catch { st = null; }
    this.poserReplie(lireReplie(st));
  }
  private poserReplie(replie: boolean): void {
    if (!replie) {
      // hauteur de la barre du haut, pour que les alertes remontent à sa place une fois repliée
      const t = this.head.querySelector('.vx-top') as HTMLElement | null;
      const hh = t ? t.offsetHeight : 0;
      if (hh > 0) this.root.style.setProperty('--vx-top-h', hh + 5 + 'px');
    }
    setClass(this.root, 'vx-replie', replie);
    const t = replie ? 'Déplier l’interface (I)' : 'Replier l’interface (I)';
    this.fleche.title = t; this.fleche.setAttribute('aria-label', t); this.fleche.setAttribute('aria-expanded', String(!replie));
  }

  // ------------------------------------------------------------ construction
  private buildTop(): void {
    this.head = h('div', 'vx-head', undefined, this.root);
    const top = h('div', 'vx-top', undefined, this.head);
    this.famineEl = h('div', 'vx-famine', undefined, this.head);
    this.famineEl.hidden = true;
    this.famineText = h('span', 'vx-famine-text', '', this.famineEl);
    const fb = h('button', 'vx-btn vx-btn-danger', 'Outil Retirer', this.famineEl);
    fb.addEventListener('click', () => this.act.selectTool({ kind: 'retirer' }));
    this.bossEl = h('div', 'vx-boss', undefined, this.head);
    this.bossEl.hidden = true;
    this.bossEl.setAttribute('role', 'progressbar');
    this.bossEl.setAttribute('aria-valuemin', '0'); this.bossEl.setAttribute('aria-valuemax', '100');
    this.bossName = h('span', 'vx-boss-name', '', this.bossEl);
    const bossBar = h('span', 'vx-boss-bar', undefined, this.bossEl);
    this.bossFill = h('i', undefined, undefined, bossBar);
    // Zeppelin : une pastille par nacelle-canon (pleine tant qu'elle tient, creuse une fois détruite)
    this.bossNac = h('span', 'vx-boss-nac', undefined, this.bossEl);
    this.bossNac.hidden = true;
    // Pompe-vampire : jauge verte de la cuve (ce qu'elle a aspiré)
    this.bossCuve = h('span', 'vx-boss-cuve', undefined, this.bossEl);
    this.bossCuve.hidden = true;
    this.bossCuveFill = h('i', undefined, undefined, this.bossCuve);
    this.bossPct = h('b', 'vx-boss-pct', '', this.bossEl);
    // portrait : les humains restants de l'assaut vivent sur la ligne du boss (la pastille « Assaut » se range alors)
    this.bossHum = h('span', 'vx-boss-hum', '', this.bossEl);
    this.under = h('div', 'vx-under', undefined, this.head);

    const status = h('div', 'vx-status vx-panel', undefined, top);
    this.stage = h('span', 'vx-stage', '', status);
    this.hpBox = h('div', 'vx-hp', undefined, status);
    this.hpBox.title = 'Vie du cerveau-mère';
    const bar = h('span', 'vx-bar', undefined, this.hpBox);
    this.hpFill = h('i', undefined, undefined, bar);
    this.hpNum = h('b', undefined, '', this.hpBox);
    // un toucher sur l'état dit la vie exacte du cerveau-mère, sur la ligne d'outil
    status.addEventListener('click', () => { const st = this.lastState; if (st) this.say('Vie du cerveau-mère : ' + fmt(Math.ceil(st.brain.hp)) + ' / ' + fmt(st.brain.maxHp), 'info', 'vie'); });
    const al = h('div', 'vx-alerte vx-hide-narrow', undefined, status);
    al.title = 'Niveau d’alerte des humains : plus tu t’étends, plus les assauts sont lourds';
    h('span', 'vx-label', 'Alerte', al);
    this.alerte = h('b', undefined, '0', al);
    // météo : badge discret, visible seulement pendant ou juste avant un épisode
    this.meteoEl = h('span', 'vx-meteo', '', status);
    this.meteoEl.hidden = true;
    this.meteoEl.addEventListener('click', () => { if (this.meteoEl.title) this.say(this.meteoEl.title, 'info', 'meteo'); });

    // seules les matières utiles : les minerais bruts sont dans le panneau Production
    const stock = h('div', 'vx-stock vx-panel', undefined, top);
    this.stockEl = stock;
    stock.title = 'Stock : ' + gesteMot('inf') + ' pour le détail (panneau Production)';
    // bande défilante : un glissé horizontal ne doit pas ouvrir Production à son arrivée
    let sx = 0, sl = 0;
    stock.addEventListener('pointerdown', (e) => { sx = e.clientX; sl = stock.scrollLeft; });
    stock.addEventListener('click', (e) => { if (Math.abs(e.clientX - sx) > STOCK_DRAG_PX || Math.abs(stock.scrollLeft - sl) > STOCK_DRAG_PX) return; this.toggle('production'); });
    for (const id of USEFUL) {
      const chip = h('span', 'vx-chip', undefined, stock);
      chip.title = ITEMS[id].name + ' : ' + ITEMS[id].desc;
      const dot = h('i', 'vx-dot', undefined, chip);
      colorDot(dot, id);
      const num = h('b', undefined, '0', chip);
      if (id === 'biomasse') { this.bioChip = chip; this.rateEl = h('em', 'vx-rate', '', chip); }
      if (id === 'adn') h('em', 'vx-rate vx-chip-nom', 'ADN', chip); // la seule matière rare dont le carré ne dit pas le nom
      this.stockEls.set(id, { chip, num });
    }

    const ctr = h('div', 'vx-controls vx-panel', undefined, top);
    this.pauseBtn = h('button', 'vx-btn vx-btn-sq', 'II', ctr);
    this.pauseBtn.title = 'Pause (Espace)';
    this.pauseBtn.setAttribute('aria-label', 'Pause');
    this.pauseBtn.setAttribute('aria-keyshortcuts', 'Space');
    this.pauseBtn.addEventListener('click', () => this.act.togglePause());
    this.speedBtn = h('button', 'vx-btn vx-speed-cycle', 'x1', ctr);
    this.speedBtn.title = 'Vitesse du jeu : x0,5, x1, x2, x4 (appui long : retour à x1)';
    // appui long : retour à x1 d'un coup ; le clic qui suit est alors ignoré
    let speedHold = 0, speedLong = false;
    this.speedBtn.addEventListener('pointerdown', () => {
      speedLong = false;
      window.clearTimeout(speedHold);
      speedHold = window.setTimeout(() => { speedLong = true; this.act.setSpeed(1); }, SPEED_LONG_PRESS_MS);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) this.speedBtn.addEventListener(ev, () => window.clearTimeout(speedHold));
    this.speedBtn.addEventListener('click', () => { if (speedLong) { speedLong = false; return; } this.act.cycleSpeed(); });
    this.evoBtn = h('button', 'vx-btn vx-btn-evo', 'Évolution', ctr);
    this.evoBtn.title = 'Panneau Évolution (E)';
    this.evoBtn.addEventListener('click', () => this.toggle('evolution'));
    this.prodBtn = h('button', 'vx-btn vx-hide-narrow', 'Production', ctr);
    this.prodBtn.title = 'Panneau Production (P)';
    this.prodBtn.addEventListener('click', () => this.toggle('production'));
    this.codexBtn = h('button', 'vx-btn vx-btn-sq vx-hide-narrow', '?', ctr);
    this.codexBtn.title = 'Codex : aide et règles du jeu (H)';
    this.codexBtn.setAttribute('aria-label', 'Codex');
    this.codexBtn.addEventListener('click', () => this.toggle('codex'));
    this.soundBtn = h('button', 'vx-btn vx-btn-sq vx-hide-narrow', undefined, ctr);
    this.soundBtn.addEventListener('click', () => { this.act.setMuted(!this.act.isMuted()); this.refreshSound(); });
    const menu = h('button', 'vx-btn vx-menu-btn', undefined, ctr);
    h('span', 'vx-hide-phone', 'Menu', menu);
    const bars = h('span', 'vx-only-phone vx-bars', undefined, menu);
    h('i', undefined, undefined, bars);
    menu.setAttribute('aria-label', 'Menu');
    this.newsDots.push(h('i', 'vx-news-dot', undefined, menu));
    menu.title = 'Menu (M)';
    menu.addEventListener('click', () => this.toggle('menu'));
  }

  private refreshSound(): void {
    const m = this.act.isMuted();
    this.soundBtn.innerHTML = m ? SOUND_OFF : SOUND_ON;
    this.soundBtn.title = m ? 'Son coupé : ' + gesteMot('inf') + ' pour le rétablir' : 'Couper le son';
    this.soundBtn.setAttribute('aria-label', m ? 'Rétablir le son' : 'Couper le son');
    setClass(this.soundBtn, 'vx-muted', m);
    if (this.menuSound) this.menuSound.textContent = m ? 'Son : coupé' : 'Son : activé';
  }

  private pill(parent: HTMLElement, cls: string): { root: HTMLElement; head: HTMLButtonElement; body: HTMLElement } {
    const root = h('div', cls + ' vx-pill vx-panel', undefined, parent);
    const head = h('button', 'vx-pill-head', undefined, root);
    const body = h('div', 'vx-pill-body', undefined, root);
    head.addEventListener('click', () => {
      root.classList.toggle('vx-unfolded');
      // une pastille dépliée et le tiroir d'organes se recouvriraient : le dernier ouvert reste seul
      if (root.classList.contains('vx-unfolded') && this.cat) this.openCat('');
    });
    return { root, head, body };
  }

  private buildSide(): void {
    const side = h('div', 'vx-side', undefined, this.under);
    // assauts : une ligne, le détail au toucher
    const w = this.pill(side, 'vx-wave');
    this.wavePanel = w.root;
    w.head.title = 'Prochain assaut : ' + gesteMot('inf') + ' pour le détail';
    this.waveTitle = h('span', 'vx-h', 'Assaut 1', w.head);
    this.wavePhase = h('span', 'vx-wave-time', '', w.head);
    this.waveShort = h('span', 'vx-pill-line', '', w.head);
    this.waveHurry = h('span', 'vx-wave-hurry', 'répit écourté', w.head);
    this.waveHurry.title = 'La forteresse a appelé à l’aide : le prochain répit est raccourci.';
    this.waveHurry.hidden = true;
    h('i', 'vx-pill-caret', undefined, w.head);
    this.waveDir = h('div', 'vx-wave-dir', '', w.body);
    this.waveComp = h('div', 'vx-wave-comp', '', w.body);
    h('p', 'vx-wave-help', 'Alerte : la vigilance des humains. Elle monte quand tu absorbes des gisements, poses des organes, élèves des créatures ou évolues. Plus elle est haute, plus l’assaut suivant est gros.', w.body);
    const see = h('button', 'vx-btn vx-wave-see', 'Voir l’attaque', w.body);
    see.addEventListener('click', () => { w.root.classList.remove('vx-unfolded'); this.act.seeAttack(); });
    // conquête : résumé d'une ligne, ouvre le panneau Domination
    this.domBtn = h('button', 'vx-dompill vx-panel', undefined, side);
    this.domBtn.title = 'Domination : bastions, forteresse, essaimage (G)';
    h('i', 'vx-dom-ico', undefined, this.domBtn);
    this.domLine = h('span', undefined, '', this.domBtn);
    this.domBtn.addEventListener('click', () => this.toggle('domination'));
    // journal des messages : pastille de compte des entrées non lues (rouge si pertes, verte sinon)
    this.bellBtn = h('button', 'vx-dompill vx-panel vx-bell', undefined, side) as HTMLButtonElement;
    this.bellBtn.title = 'Journal des messages (J)';
    h('span', undefined, 'Journal', this.bellBtn);
    this.bellNum = h('b', 'vx-bell-n', '', this.bellBtn);
    this.bellNum.hidden = true;
    this.bellBtn.addEventListener('click', () => this.toggle('journal'));
    // soucis : organes coupés, à sec ou blessés ; un toucher mène au suivant
    this.soucisBtn = h('button', 'vx-dompill vx-panel vx-bell vx-red vx-soucis', undefined, side) as HTMLButtonElement;
    h('span', undefined, 'Soucis', this.soucisBtn);
    this.soucisNum = h('b', 'vx-bell-n', '', this.soucisBtn);
    this.soucisBtn.hidden = true;
    this.soucisBtn.addEventListener('click', () => this.act.nextTrouble());
    // objectif d'épargne : une ligne (cible et avancement), le détail par matière, le temps restant et les boutons au toucher
    const ep = this.pill(side, 'vx-epargne');
    this.epRoot = ep.root;
    this.epRoot.hidden = true;
    ep.head.title = 'Objectif d’épargne : ' + gesteMot('inf') + ' pour le détail';
    this.epTitle = h('span', 'vx-h vx-ep-title', '', ep.head);
    h('i', 'vx-ep-mini', undefined, ep.head).appendChild(this.epMiniFill = h('i'));
    h('i', 'vx-pill-caret', undefined, ep.head);
    this.epRows = h('div', 'vx-ep-rows', undefined, ep.body);
    this.epEst = h('p', 'vx-ep-est', '', ep.body);
    const epActs = h('div', 'vx-ep-acts', undefined, ep.body);
    this.epGo = h('button', 'vx-btn vx-ep-go', 'Lancer', epActs);
    this.epGo.addEventListener('click', () => this.act.epargneLancer());
    this.epCancel = h('button', 'vx-btn vx-ep-cancel', 'Annuler l’épargne', epActs);
    this.epCancel.addEventListener('click', () => this.act.epargneAnnuler());
    // contenu-01 : pulsion en cours et adaptation à choisir (cachées par défaut)
    this.pulsBtn = h('button', 'vx-dompill vx-panel vx-bell vx-pulsion', undefined, side) as HTMLButtonElement;
    this.pulsTxt = h('span', undefined, '', this.pulsBtn);
    this.pulsBar = h('i', 'vx-puls-bar', undefined, this.pulsBtn);
    this.pulsBtn.hidden = true;
    this.pulsBtn.addEventListener('click', () => { const v = this.lastState ? pulsionVue(this.lastState) : null; if (v) this.toast(v.long, 'info', undefined, 'pulsion'); });
    this.adaptBtn = h('button', 'vx-dompill vx-panel vx-bell vx-green vx-adapt', undefined, side) as HTMLButtonElement;
    h('span', undefined, 'Adaptation', this.adaptBtn);
    this.adaptNum = h('b', 'vx-bell-n', '', this.adaptBtn);
    this.adaptBtn.hidden = true;
    this.adaptBtn.addEventListener('click', () => { if (this.open !== 'domination') this.toggle('domination'); });
    // Assaut et Objectifs : masqués par défaut, affichés seulement si le joueur le demande
    const pref = (key: string): boolean => { try { return window.localStorage.getItem(key) === '1'; } catch { return false; } };
    const mkToggle = (label: string, title: string, key: string, hideCls: string): HTMLButtonElement => {
      const b = h('button', 'vx-dompill vx-panel vx-tog', label, side) as HTMLButtonElement;
      b.title = title;
      const apply = (on: boolean): void => { side.classList.toggle(hideCls, !on); b.classList.toggle('vx-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
      apply(pref(key));
      b.addEventListener('click', () => {
        const on = side.classList.contains(hideCls);
        apply(on);
        try { window.localStorage.setItem(key, on ? '1' : '0'); } catch { /* stockage indisponible */ }
      });
      return b;
    };
    this.waveTog = mkToggle('Assaut', 'Afficher ou masquer le prochain assaut', 'voracine.voirAssaut', 'vx-no-wave');
    // Surrégime : discret, une jauge (durée restante, récupération ou biomasse réunie)
    this.overBtn = h('button', 'vx-dompill vx-panel vx-tog vx-over', undefined, side) as HTMLButtonElement;
    this.overBtn.hidden = true;
    this.overLabel = h('span', 'vx-over-label', 'Surrégime', this.overBtn);
    h('i', 'vx-over-bar', undefined, this.overBtn);
    this.overBtn.addEventListener('click', () => { this.act.overdrive(); });
    // Objectifs : sans choix du joueur, la pastille guide les premières minutes puis s'efface
    this.sideEl = side;
    try { const v = window.localStorage.getItem(OBJ_KEY); this.objPref = v === '1' || v === '0' ? v : ''; } catch { this.objPref = ''; }
    this.objTog = h('button', 'vx-dompill vx-panel vx-tog vx-obj-tog', 'Objectifs', side) as HTMLButtonElement;
    this.objTog.title = 'Afficher ou masquer l’objectif en cours et le guidage';
    this.objTog.addEventListener('click', () => {
      // bac à sable : le choix ne vaut que pour cette partie, il ne change pas la préférence de la partie principale
      if (this.lastState && this.lastState.bac !== undefined) { this.bacObj = !this.objShown; this.applyObjShown(this.bacObj); return; }
      this.objPref = this.objShown ? '0' : '1';
      try { window.localStorage.setItem(OBJ_KEY, this.objPref); } catch { /* stockage indisponible */ }
      this.applyObjShown(this.objPref === '1');
    });
    this.applyObjShown(this.objPref === '1');
    // objectifs : une pastille avec l'objectif courant, sur sa propre ligne en portrait
    const o = this.pill(side, 'vx-obj');
    this.objPanel = o.root;
    const oh = h('span', 'vx-obj-title', undefined, o.head);
    h('span', 'vx-h', 'Objectifs', oh);
    this.objCount = h('span', 'vx-obj-count', '', oh);
    const ot = h('span', 'vx-obj-text', undefined, o.head);
    this.objLine = h('span', 'vx-pill-line vx-obj-line', '', ot);
    this.objStep = h('span', 'vx-obj-step', '', ot);
    h('i', 'vx-pill-caret', undefined, o.head);
    // « Voir » reste dans l'en-tête : pas besoin de déplier la pastille pour trouver la cible
    this.objGo = h('button', 'vx-btn vx-obj-go', 'Voir');
    o.root.insertBefore(this.objGo, o.body);
    this.objGo.title = 'Amène la vue sur ce que l’objectif demande';
    this.objGo.hidden = true;
    this.objGo.addEventListener('click', () => { o.root.classList.remove('vx-unfolded'); const v = this.objVoir; if (v) this.act.tuneFirst(v.type, v.id); else this.act.showGoal(); });
    this.objDo = h('button', 'vx-btn vx-obj-go vx-obj-do', 'Fais-le');
    o.root.insertBefore(this.objDo, o.body);
    this.objDo.title = 'Pose pour toi ce que le guide demande, après confirmation';
    this.objDo.hidden = true;
    this.objDo.addEventListener('click', () => { o.root.classList.remove('vx-unfolded'); this.act.doGoal(); });
    h('p', 'vx-rule', 'Règle clé : rien ne pousse sans biomasse. Absorbe des arbres et dévore la faune avant de t’étendre.', o.body);
    this.objList = h('ul', 'vx-obj-list', undefined, o.body);
    // pendant un assaut la pastille se range : cette ligne garde la consigne la plus utile, sans bouton ni geste
    this.objFlash = h('div', 'vx-obj-flash', undefined, side);
    this.objFlash.hidden = true;
  }

  private buildCorner(minimap: HTMLCanvasElement): void {
    this.corner = h('div', 'vx-corner', undefined, this.root);
    const cam = h('div', 'vx-cam', undefined, this.corner);
    const btn = (html: string, title: string, fn: () => void): HTMLButtonElement => {
      const b = h('button', 'vx-btn', undefined, cam);
      b.innerHTML = html; b.title = title; b.setAttribute('aria-label', title);
      // au doigt, un appui long dit à quoi sert le bouton (sans agir) : libellé court à gauche de la colonne
      let tipTimer = 0, tipShown = false;
      const tipOff = (): void => { window.clearTimeout(tipTimer); tip.hidden = true; };
      b.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        tipShown = false;
        window.clearTimeout(tipTimer);
        tipTimer = window.setTimeout(() => {
          tipShown = true;
          tip.textContent = title.replace(/ \([A-Z]\)$/, '');
          const r = b.getBoundingClientRect(), root = this.root.getBoundingClientRect();
          tip.hidden = false;
          tip.style.top = r.top - root.top + r.height / 2 + 'px';
          tip.style.right = root.right - r.left + 6 + 'px';
          window.setTimeout(tipOff, 1800);
        }, 450);
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => window.clearTimeout(tipTimer));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.addEventListener('click', (e) => { if (tipShown) { tipShown = false; e.preventDefault(); e.stopPropagation(); return; } fn(); });
      return b;
    };
    const tip = h('div', 'vx-cam-tip', undefined, this.root);
    tip.hidden = true;
    tip.setAttribute('aria-hidden', 'true');
    btn('+', 'Zoomer', () => this.act.zoom(1.35)).classList.add('vx-cam-x');
    btn('<span style="margin-top:-3px">-</span>', 'Dézoomer', () => this.act.zoom(1 / 1.35)).classList.add('vx-cam-x');
    btn(ICON_TARGET, 'Recentrer sur le cerveau (C)', () => this.act.recenter());
    const mine = btn(ICON_LIST, 'Mes organes (O)', () => this.toggle('organes'));
    mine.classList.add('vx-cam-organes');
    const camFs = btn('<span style="font-size:17px;line-height:1">⛶</span>', 'Plein écran (F)', () => { void this.toggleFullscreen(); });
    camFs.classList.add('vx-cam-x');
    this.fsEls.push({ el: camFs, menu: false });
    const more = btn('<span style="letter-spacing:1px;margin-top:-6px">...</span>', 'Afficher les boutons de vue', () => {
      // outil en main : la colonne repliée se rouvre ; au doigt, « ... » déplie ou replie Zoomer, Dézoomer, Plein écran
      if (this.corner.classList.contains('vx-compact')) { this.cornerOpen = true; this.cornerOpenAt = performance.now(); this.corner.classList.remove('vx-compact'); return; }
      this.corner.classList.toggle('vx-expand');
    });
    more.classList.add('vx-cam-more');
    let open = (this.root.clientWidth || window.innerWidth) >= 900;
    try { const v = window.localStorage.getItem(MAP_KEY); if (v === '1') open = true; else if (v === '0') open = false; } catch { /* stockage indisponible */ }
    const mapBtn = btn(ICON_MAP, 'Afficher ou replier la mini-carte', () => {
      const off = !this.corner.classList.contains('vx-nomap');
      this.corner.classList.toggle('vx-nomap', off);
      mapBtn.classList.toggle('vx-on', !off);
      try { window.localStorage.setItem(MAP_KEY, off ? '0' : '1'); } catch { /* rien */ }
    });
    this.corner.classList.toggle('vx-nomap', !open);
    mapBtn.classList.toggle('vx-on', open);
    const mm = h('div', 'vx-minimap vx-panel', undefined, this.corner);
    mm.appendChild(minimap);
  }

  private applyObjShown(on: boolean): void {
    this.objShown = on;
    this.sideEl.classList.toggle('vx-no-obj', !on);
    this.objTog.classList.toggle('vx-on', on);
    this.objTog.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (!on) this.objPanel?.classList.remove('vx-unfolded');
    this.refreshGuideBtns();
  }
  /** Vrai quand la pastille Objectifs (et donc le guidage) est affichée. */
  guideOn(): boolean { return this.objShown; }

  /** Encart du tout premier lancement : il s'efface au premier déplacement de la vue. */
  private buildIntro(): void {
    let seen = false;
    try { seen = window.localStorage.getItem(INTRO_KEY) === '1'; } catch { seen = false; }
    if (seen) return;
    const el = h('div', 'vx-intro', undefined, this.root);
    h('h3', undefined, 'Pour commencer', el);
    const ul = h('ul', undefined, undefined, el);
    const li = (b: string, t: string): void => { const x = h('li', undefined, undefined, ul); h('b', undefined, b, x); h('span', undefined, t, x); };
    li('Suis la consigne en jaune', ' du cadre Objectifs : elle dit quoi faire, pas à pas.');
    li('Glisse', isCoarse() ? ' pour déplacer la vue, pince deux doigts pour zoomer.' : ' pour déplacer la vue, molette pour zoomer.');
    li(gesteVerbe(true) + ' une cible', (isCoarse() ? '' : ' (ou touche K, puis Entrée)') + ' : ça pose ou pousse tout de suite. Annuler reste offert 20 s.');
    h('p', 'vx-intro-pause', 'Le jeu est en pause.', el);
    const ok = h('button', 'vx-btn vx-btn-evo', 'Compris', el);
    ok.addEventListener('click', () => this.dismissIntro());
    this.introEl = el;
    // le premier toucher, où qu'il tombe, referme l'encart
    const close = (): void => { if (this.root.querySelector('.vc-chute') || document.querySelector('.vx-histoire')) return; /* ni l’histoire, ni la chute */ /* le toucher qui saute la chute n'est pas pour l'encart */ this.root.removeEventListener('pointerdown', close, true); if (this.open !== 'accueil') window.setTimeout(() => this.dismissIntro(), 0); else this.root.addEventListener('pointerdown', close, true); };
    this.root.addEventListener('pointerdown', close, true);
  }

  /** Une touche du clavier referme l’encart de départ, comme le premier toucher. Vrai si elle l’a fermé. */
  dismissIntroKey(key: string): boolean {
    if (!this.introEl || this.open === 'accueil' || !toucheFermeEncart(key) || this.root.querySelector('.vc-chute') || document.querySelector('.vx-histoire')) return false;
    this.dismissIntro();
    this.focusDepart();
    return true;
  }

  /** Après l'encart fermé au clavier : le focus va sur le premier outil (le Tentacule, premier geste du guide), à la levée de la touche pour qu'elle n'active pas le bouton. */
  private focusDepart(): void {
    const aller = (): void => {
      const a = document.activeElement;
      if (a && a !== document.body && a !== this.root) return;
      const b = (this.tools.find((t) => t.tool.kind === 'tentacule') ?? this.tools[0])?.btn;
      if (b && b.isConnected && this.open === 'aucun' && b.offsetParent !== null) b.focus({ preventScroll: true });
    };
    const fin = (): void => { document.removeEventListener('keyup', fin, true); window.setTimeout(aller, 0); };
    document.addEventListener('keyup', fin, true);
    window.setTimeout(() => document.removeEventListener('keyup', fin, true), 3000);
  }

  /** Une jonction de tentacules vient d'aboutir (pour l'objectif guidé). */
  markJoin(state: GameState): void { markDone(state, 'jonction'); }

  /** Le joueur a déplacé la vue : l'encart de départ ne reviendra plus. */
  dismissIntro(memoriser = true): void {
    const el = this.introEl;
    if (!el) return;
    this.introEl = null;
    el.classList.add('vx-out');
    window.setTimeout(() => el.remove(), 500);
    if (memoriser) { try { window.localStorage.setItem(INTRO_KEY, '1'); } catch { /* rien */ } }
  }

  /** Vrai quand la barre d'outils est en colonne à gauche (téléphone en paysage, voir style.css). */
  sideBar(): boolean {
    try { return window.getComputedStyle(this.toolbar).display === 'grid'; } catch { return false; }
  }

  /** Hauteur occupée en haut et en bas par l'interface, en pixels. */
  insets(reserveTray = false): { top: number; bottom: number; sideW: number; sideBottom: number; cornerH: number; free: { l: number; t: number; r: number; b: number } } {
    // en haut : le bandeau seul ; le bloc des pastilles n'occupe que le coin gauche
    const side = this.under.firstElementChild as HTMLElement | null;
    const top = this.head.offsetTop + this.under.offsetTop;
    let sideW = 0, sideBottom = top;
    if (side) {
      for (const c of Array.from(side.children) as HTMLElement[]) {
        if (!c.offsetWidth) continue;
        sideW = Math.max(sideW, side.offsetLeft + c.offsetLeft + c.offsetWidth + this.head.offsetLeft);
        sideBottom = Math.max(sideBottom, this.head.offsetTop + this.under.offsetTop + c.offsetTop - side.offsetTop + c.offsetHeight);
      }
    }
    // zone libre : écran moins ce que l'interface couvre (bandeau et ligne des pastilles, colonne de boutons, bandeau d'outil et barre du bas)
    const rr = this.root.getBoundingClientRect();
    let ft = 0, fb = rr.height, fr = rr.width, fl = 0;
    const col = this.sideBar();
    const seen = (el: Element | null): DOMRect | null => { if (!el) return null; const r = (el as HTMLElement).getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
    const topTop = seen(this.head.querySelector('.vx-top'));
    if (topTop) ft = Math.max(ft, topTop.bottom - rr.top);
    const fam = seen(this.famineEl.hidden ? null : this.famineEl);
    if (fam) ft = Math.max(ft, fam.bottom - rr.top);
    if (side) for (const c of Array.from(side.children)) {
      // une pastille dépliée ne compte que par son en-tête : le détail est éphémère
      const r = seen(c.classList.contains('vx-pill') ? c.querySelector('.vx-pill-head') : c);
      if (r) ft = Math.max(ft, r.bottom - rr.top);
    }
    // l'étiquette « En pause » est dans la colonne des messages : la vue ne cadre jamais une cible dessous
    const pz = seen(this.pausedEl.classList.contains('vx-show') ? this.pausedEl : null);
    if (pz) ft = Math.max(ft, pz.bottom - rr.top);
    const tb = seen(this.toolbar);
    if (tb && col) fl = tb.right - rr.left; else if (tb) fb = Math.min(fb, tb.top - rr.top);
    const md = seen(this.modeEl.classList.contains('vx-show') ? this.modeEl : null); if (md) fb = Math.min(fb, md.top - rr.top);
    const fi = seen(this.fiche && this.fiche.shown ? this.fiche.el : null); if (fi) fb = Math.min(fb, fi.top - rr.top);
    // le compteur du défi du jour, posé au-dessus de la barre du bas : les repères « attaque N cases » ne passent pas dessous
    const df = seen(this.defiEl.hidden ? null : this.defiEl); if (df) fb = Math.min(fb, df.top - rr.top);
    const bb = seen(this.bacEl.hidden ? null : this.bacEl); if (bb) fb = Math.min(fb, bb.top - rr.top);
    // cadrage de départ : le tiroir d'organes (Récolte, Défense) s'ouvre au-dessus de la barre et couvrirait le cerveau, on lui garde sa place
    if (reserveTray && (tb || md)) { const bas = tb ? tb.top - rr.top : fb; fb = Math.min(fb, bas - 12 - TIROIR_RESERVE_PX); }
    const co = seen(this.corner); if (co) fr = Math.min(fr, co.left - rr.left);
    const free = { l: fl + 14, t: ft + 14, r: fr - 10, b: fb - 14 };
    return {
      free,
      top, sideW, sideBottom, cornerH: this.corner.offsetHeight,
      bottom: (col ? 8 : this.toolbar.offsetHeight + 14) + (this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0),
    };
  }

  private tiroirOff = -2;
  /** Portrait : la colonne de vue monte au-dessus du tiroir d'organes ouvert (ou se cache s'il ne reste pas de place), voir style.css. */
  private placerColonneTiroir(): void {
    let off = 0, cache = false;
    if (this.tray.classList.contains('vx-show') && !this.sideBar()) {
      const bas = parseFloat(window.getComputedStyle(this.corner).bottom) || 76;
      const d = decalageColonneTiroir(this.tray.offsetHeight, this.corner.offsetHeight, this.root.clientHeight, bas, this.insets().free.t - 14);
      if (d === null) cache = true; else off = d;
    }
    const cle = cache ? -1 : off;
    if (cle === this.tiroirOff) return;
    this.tiroirOff = cle;
    this.root.style.setProperty('--tiroiroff', off + 'px');
    setClass(this.corner, 'vx-sous-tiroir', cache);
  }

  /** boutons de plein écran (Menu et colonne de vue) : leur libellé dit s'il faut entrer ou sortir */
  private fsEls: { el: HTMLButtonElement; menu: boolean }[] = [];
  private refreshFullscreen = (): void => {
    const d = document as Document & { webkitFullscreenElement?: Element };
    const on = !!(d.fullscreenElement || d.webkitFullscreenElement);
    for (const { el, menu } of this.fsEls) {
      if (menu) el.textContent = on ? 'Quitter le plein écran' : 'Plein écran';
      else { const t = on ? 'Quitter le plein écran (F)' : 'Plein écran (F)'; el.title = t; el.setAttribute('aria-label', t); }
    }
  };

  /** Plein écran (et paysage sur téléphone quand le navigateur le permet). */
  async toggleFullscreen(): Promise<void> {
    const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    const on = !!(d.fullscreenElement || d.webkitFullscreenElement);
    try {
      if (on) {
        try { (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.(); } catch { /* rien */ }
        await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
        return;
      }
      const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
      if (!req) throw new Error('indisponible');
      await req.call(el);
      // sur téléphone, on passe aussi en paysage si c'est permis
      if (window.matchMedia('(pointer: coarse)').matches) {
        try { await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'); } catch { /* non permis */ }
      }
    } catch {
      this.toast('Plein écran refusé. Ajoute la page à l’écran d’accueil.', 'info', undefined, 'cmd:plein');
    }
  }

  private tray!: HTMLElement; private trayHint!: HTMLElement;
  private fo!: FicheOutil; private foTimer = 0;
  private fiche!: Fiche; private ficheOrgan: OrganId | null = null;
  private organesPanel!: HTMLElement; private trouver!: Trouver;
  private focusEl!: HTMLElement; private focusTxt!: HTMLElement; private focusKey = '';

  private undoEl!: HTMLButtonElement; private undoTxt!: HTMLElement; private undoSec!: HTMLElement; private undoKey = ''; private undoFn: () => void = () => { /* rien */ };

  /**
   * Droit à l'erreur : bouton discret « Annuler la pousse (rend 18 ) » avec son compte à rebours, posé au-dessus de la ligne d'outil.
   * null : il disparaît. Appelable à chaque image : sans changement, ne touche pas au DOM.
   */
  setUndo(p: { text: string; secs: string } | null, onClick: () => void): void {
    this.undoFn = onClick;
    // rien à montrer et déjà caché : pas de lecture de mise en page (offsetHeight force un calcul à chaque image)
    if (!p && this.undoKey === '') return;
    const mode = this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0;
    // la fiche d'outil occupe la place juste au-dessus du bandeau : le bouton se pose au-dessus d'elle, jamais sur son bouton « Détails »
    const fiche = this.fo.shown ? this.fo.el.offsetHeight + 6 : 0;
    const bottom = 'calc(' + ((this.sideBar() ? 6 : this.toolbar.offsetHeight + 12) + mode + fiche) + 'px + var(--sab))';
    // le tiroir d'organes ouvert recouvrirait ses cartes : le bouton se range, et revient à la fermeture
    const cache = this.cat !== '';
    const key = p ? p.text + '|' + p.secs + '|' + bottom + '|' + (cache ? 'c' : '') : '';
    if (key === this.undoKey) return;
    this.undoKey = key;
    this.undoEl.hidden = !p || cache;
    if (!p) return;
    this.undoTxt.textContent = p.text;
    this.undoSec.textContent = p.secs;
    this.undoEl.setAttribute('aria-label', p.text + (p.secs ? ' (' + p.secs + ')' : ''));
    this.undoEl.style.bottom = bottom;
  }

  /** Pastille « Montre : Cracheur d'acide (6)  Masquer » au-dessus de la barre d'outils ; texte vide : elle disparaît. */
  showFocus(text: string): void {
    if (text === this.focusKey) return;
    this.focusKey = text;
    this.focusEl.hidden = !text;
    if (!text) return;
    this.focusTxt.textContent = text;
    const mode = this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0;
    this.focusEl.style.bottom = 'calc(' + ((this.sideBar() ? 6 : this.toolbar.offsetHeight + 12) + mode) + 'px + var(--sab))';
  }

  /** Fiche d'inspection : toujours au même endroit, au-dessus de la barre d'outils (et du bandeau d'outil s'il est affiché). */
  showFiche(m: FicheModel): void {
    this.ficheOrgan = m.organ;
    this.fiche.show(m);
    const mode = this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0;
    const b = 'calc(' + ((this.sideBar() ? 6 : this.toolbar.offsetHeight + 12) + mode) + 'px + var(--sab))';
    if (this.fiche.el.style.bottom !== b) this.fiche.el.style.bottom = b;
  }
  hideFiche(): void { if (this.fiche && this.fiche.shown) this.fiche.hide(); this.ficheOrgan = null; }
  ficheShown(): boolean { return this.fiche.shown; }

  /** Ouvre le codex sur l'entrée de cet organe, mise en valeur un instant. */
  openCodex(id: OrganId): void { this.openCodexSel('[data-organ="' + id + '"]'); }

  /** Ouvre le codex sur l'entrée désignée par ce sélecteur (data-organ, data-bestiaire ou data-cx), mise en valeur un instant. */
  openCodexSel(sel: string): void {
    this.act.closeInspect();
    if (this.open !== 'codex') this.toggle('codex');
    this.codexRecherche?.effacerRecherche(); // une recherche en cours cacherait la fiche visée
    const entry = this.codexBody.querySelector(sel) as HTMLElement | null;
    if (!entry) return;
    // deux sauts de suite : « Retour » ramène à l'endroit de la lecture d'origine, pas à la première fiche visée
    if (this.codexRetour.hidden || this.codexPos < 0) this.codexPos = this.codexBody.scrollTop;
    this.codexRetour.hidden = false;
    const go = (): void => { const d = entry.getBoundingClientRect().top - this.codexBody.getBoundingClientRect().top - 8; this.codexBody.scrollTop = Math.max(0, this.codexBody.scrollTop + d); };
    go();
    window.setTimeout(go, 60);
    entry.classList.add('vx-cx-flash');
    window.setTimeout(() => entry.classList.remove('vx-cx-flash'), CODEX_FLASH_MS);
  }
  // ---- barre rapide : les derniers outils, en colonne au bord du pouce ; un toucher prend l'outil, glisser vers la carte pose
  private rapideEl!: HTMLElement; private rapideRecents: CleRapide[] = []; private rapideKey = ''; private rapideDragAt = -1e9;
  private rapideBtns = new Map<string, HTMLButtonElement>();
  private noteRapide(tool: Tool): void {
    const cle = tool.kind === 'tentacule' ? 'tentacule' : tool.kind === 'organe' ? tool.organ : '';
    if (!cle || this.rapideKey.split(',').includes(cle)) return; // déjà visible : les boutons ne bougent pas sous le pouce
    this.rapideRecents = noterRecent(this.rapideRecents, cle);
    try { window.localStorage.setItem(RAPIDE_KEY, JSON.stringify(this.rapideRecents)); } catch { /* stockage indisponible */ }
  }
  private syncRapide(state: GameState, tool: Tool): void {
    const on = rapideVisible(getPref('rapide'), modeDoigt(getPref('doigt'))) && !state.gameOver && this.open === 'aucun'
      // ni sur le tiroir des organes, ni sur la liste d'objectifs dépliée, ni sur la carte d'accueil : elle y cacherait des lignes et des boutons
      && this.cat === '' && !this.introEl && !this.objPanel?.classList.contains('vx-unfolded')
      // ni sur la colonne de vue dépliée, qu'elle cacherait (Recentrer, Mes organes)
      && !this.cornerOpen;
    if (this.rapideEl.hidden === on) this.rapideEl.hidden = !on;
    if (!on) return;
    const list = boutonsRapides(this.rapideRecents, (c) => c === 'tentacule' || (c in ORGANS && ORGANS[c as OrganId].stage <= state.evo.stage));
    const key = list.join(',');
    if (key !== this.rapideKey) {
      this.rapideKey = key;
      this.rapideEl.textContent = '';
      this.rapideBtns.clear();
      for (const c of list) {
        const t: Tool = c === 'tentacule' ? { kind: 'tentacule' } : { kind: 'organe', organ: c as OrganId };
        const nom = c === 'tentacule' ? 'Tentacule' : ORGANS[c as OrganId].name;
        const b = h('button', 'vx-tool vx-rapide-btn', undefined, this.rapideEl);
        b.title = nom + ' : ' + gesteMot('inf') + ' pour prendre, glisser vers la carte pour poser';
        b.setAttribute('aria-label', nom);
        b.appendChild(c === 'tentacule' ? icon(drawTentacleIcon) : icon((g, x, y, u) => drawOrgan(g, c as OrganId, x, y, u, 0, ORGANS[c as OrganId].color)));
        let st: { id: number; x: number; y: number; drag: boolean } | null = null;
        b.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          st = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false };
          try { b.setPointerCapture(e.pointerId); } catch { /* rien */ }
        });
        b.addEventListener('pointermove', (e) => {
          if (!st || st.id !== e.pointerId) return;
          if (!st.drag && Math.hypot(e.clientX - st.x, e.clientY - st.y) > GLISSE_BOUTON_PX) { st.drag = true; this.openCat(''); this.act.glisserOutil('debut', t, e.clientX, e.clientY); }
          if (st.drag) this.act.glisserOutil('bouge', t, e.clientX, e.clientY);
        });
        const fin = (e: PointerEvent, annule: boolean): void => {
          if (!st || st.id !== e.pointerId) return;
          const drag = st.drag; st = null;
          if (drag) { this.rapideDragAt = performance.now(); this.act.glisserOutil(annule ? 'annule' : 'fin', t, e.clientX, e.clientY); }
        };
        b.addEventListener('pointerup', (e) => fin(e, false));
        b.addEventListener('pointercancel', (e) => fin(e, true));
        b.addEventListener('click', () => {
          if (performance.now() - this.rapideDragAt < 500) return; // le lâcher d'un glisser n'est pas un toucher
          this.openCat('');
          this.act.selectTool(b.classList.contains('vx-on') ? { kind: 'aucun' } : t);
        });
        this.rapideBtns.set(c, b);
      }
    }
    const actif = tool.kind === 'tentacule' ? 'tentacule' : tool.kind === 'organe' ? tool.organ : '';
    for (const [c, b] of this.rapideBtns) b.classList.toggle('vx-on', c === actif);
  }

  /** tutoriel au stade 1 : les organes verrouillés restent cachés du tiroir */
  private cacheVerrous = false; private stadeVu = 1;
  private cat = ''; private catBtns = new Map<string, HTMLButtonElement>();

  private usage(): Record<string, number> {
    try {
      const o = JSON.parse(window.localStorage.getItem(USAGE_KEY) || '{}') as unknown;
      const u: Record<string, number> = {};
      // un stockage abîmé (null, tableau, nombres douteux) repart de zéro
      if (o !== null && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && Number.isFinite(v) && v > 0) u[k] = v;
      return u;
    } catch { return {}; }
  }
  private bumpUsage(organ: OrganId): void {
    const u = this.usage(); u[organ] = (u[organ] || 0) + 1;
    try { window.localStorage.setItem(USAGE_KEY, JSON.stringify(u)); } catch { /* stockage indisponible */ }
  }
  /** Organes d'une catégorie ; « fav » = les 5 plus utilisés. */
  private catOrgans(id: string): OrganId[] {
    if (id === 'fav') {
      const u = this.usage();
      return ORGAN_ORDER.filter((o) => (u[o] || 0) > 0).sort((a, b) => (u[b] || 0) - (u[a] || 0)).slice(0, 5);
    }
    const c = TOOL_CATS.find((x) => x.id === id);
    return c ? ORGAN_ORDER.filter((o) => (c.organs as string[]).includes(o)) : [];
  }
  /** Fiche d'outil : l'organe survolé, ciblé au clavier ou pressé longuement. */
  private apercuOutil(organ: OrganId): void { window.clearTimeout(this.foTimer); this.fo.setApercu(organ); }
  /** Un organe vient d'être posé avec l'outil en main : la fiche d'outil se replie en titre (à la souris). */
  fichePoseReussie(organ: OrganId): void { this.fo.poseReussie(organ); }
  /** Range l'aperçu après un court délai (le temps d'atteindre la fiche à la souris). */
  private finApercuOutil(organ: OrganId, delai = FICHE_OUTIL_DELAI_MS): void {
    window.clearTimeout(this.foTimer);
    const fin = (): void => { if (this.fo.apercuId === organ) this.fo.setApercu(null); };
    if (delai > 0) this.foTimer = window.setTimeout(fin, delai); else fin();
  }

  /** Pose la fiche d'outil au-dessus du tiroir ouvert, ou du bandeau d'outil ; jamais sur la colonne de vue ni la barre rapide. */
  private placerFicheOutil(): void {
    if (!this.fo.shown) return;
    const rr = this.root.getBoundingClientRect();
    const trayOpen = this.tray.classList.contains('vx-show');
    const mode = this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0;
    const base = (this.sideBar() ? 6 : this.toolbar.offsetHeight + 12) + mode;
    const bas = trayOpen ? base + this.tray.offsetHeight + 6 : base + 6;
    const haut = Math.max(0, this.insets().free.t - 14);
    const dispo = rr.height - bas - haut - 8;
    const cap = this.fo.isCourt() ? FICHE_COURTE_MAX : window.innerWidth <= 560 ? 0.34 : 0.42;
    // à la souris, la fiche ne dépasse jamais une hauteur raisonnable : son corps défile au lieu de cacher la carte
    const hmax = Math.min(dispo, rr.height * cap, window.innerWidth >= 900 && !isCoarse() ? FICHE_PC_MAX_PX : Infinity);
    // les boutons de vue et la barre rapide restent libres : la fiche s'arrête avant leur bord gauche
    const h = Math.min(this.fo.el.offsetHeight, Math.max(44, hmax));
    const bandeBas = rr.bottom - bas, bandeHaut = bandeBas - h;
    const droite = rr.right - 6 - parseFloat(window.getComputedStyle(this.root).getPropertyValue('--sar') || '0');
    const obst: { left: number; right: number; top: number; bottom: number }[] = [];
    for (const e of [this.corner, this.rapideEl]) {
      if (e.hidden || e.classList.contains('vx-sous-tiroir')) continue;
      for (const c of Array.from(e.children) as HTMLElement[]) { const r = c.getBoundingClientRect(); if (r.width > 0 && r.height > 0) obst.push(r); }
    }
    const ret = window.innerWidth >= 900 ? 0 : retraitDroit(bandeHaut, bandeBas, Number.isFinite(droite) ? droite : rr.right - 6, obst);
    this.fo.placer(bas, hmax, ret);
  }

  /** Ouvre le tiroir d'une catégorie, ou le ferme avec ''. */
  private openCat(id: string): void {
    if (id !== this.cat) { window.clearTimeout(this.foTimer); this.fo.setApercu(null); }
    this.cat = id;
    if (id) for (const pl of Array.from(this.root.querySelectorAll('.vx-pill.vx-unfolded'))) pl.classList.remove('vx-unfolded');
    const list = id ? this.catOrgans(id) : [];
    for (const t of this.tools) if (t.organ) t.btn.hidden = !list.includes(t.organ) || (this.cacheVerrous && ORGANS[t.organ].stage > this.stadeVu);
    // dans l'ordre de la liste (utile aux favoris)
    for (const o of list) { const t = this.tools.find((x) => x.organ === o); if (t) this.tray.appendChild(t.btn); }
    this.trayHint.textContent = id === 'fav' && list.length === 0 ? 'Tes 5 organes les plus utilisés apparaîtront ici.' : '';
    this.trayHint.hidden = this.trayHint.textContent === '';
    // au-dessus de la barre, et du bandeau d'outil s'il est affiché
    const mode = this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0;
    // barre en colonne (téléphone en paysage) : le tiroir s'ouvre à côté d'elle, en bas
    this.tray.style.bottom = 'calc(' + ((this.sideBar() ? 6 : this.toolbar.offsetHeight + 12) + mode) + 'px + var(--sab))';
    this.tray.classList.toggle('vx-show', id !== '');
    if (id) {
      // le tiroir ne couvre ni le haut de l'écran ni la barre d'outils : il défile s'il dépasse. Il ferme les fiches ouvertes.
      this.act.closeInspect();
      try {
        const rh = this.root.clientHeight;
        const bottom = (this.sideBar() ? 6 : this.toolbar.offsetHeight + 12) + mode;
        const top = Math.max(0, this.insets().free.t - 14);
        // portrait téléphone : la place de la fiche d'outil reste libre au-dessus du tiroir, qui défile
        const fiche = window.innerWidth <= 560 ? FICHE_OUTIL_RESERVE_PX : 0;
        this.tray.style.maxHeight = Math.max(150, rh - bottom - top - 8 - fiche) + 'px';
      } catch { this.tray.style.maxHeight = ''; }
      this.tray.scrollTop = 0;
    }
    for (const [k, b] of this.catBtns) b.classList.toggle('vx-open', k === id);
  }

  private buildToolbar(): void {
    const bar = h('div', 'vx-toolbar vx-panel', undefined, this.root);
    this.toolbar = bar;
    // vue libre : toujours en tête
    this.freeBtn = h('button', 'vx-tool vx-tool-free', undefined, bar);
    this.freeBtn.title = 'Vue libre : glisser déplace la vue, ' + (isCoarse() ? 'un toucher' : 'un clic') + ' examine (Échap)';
    this.freeBtn.setAttribute('aria-label', 'Vue libre');
    const fi = h('span', 'vx-icon', undefined, this.freeBtn);
    fi.innerHTML = ICON_HAND;
    fi.style.display = 'flex'; fi.style.alignItems = 'center'; fi.style.justifyContent = 'center';
    h('span', 'vx-tool-name', 'Vue libre', this.freeBtn);
    h('span', 'vx-tool-short', TOOL_SHORT['Vue libre'], this.freeBtn);
    this.freeBtn.addEventListener('click', () => { this.openCat(''); this.act.selectTool({ kind: 'aucun' }); });
    // les organes vivent dans un tiroir ouvert par catégorie, pour ne pas noyer la barre
    const tray = h('div', 'vx-tray vx-panel', undefined, this.root);
    this.tray = tray;
    this.trayHint = h('p', 'vx-tray-hint', '', tray);
    // la fiche d'outil suit le tiroir dans l'ordre du clavier
    this.fo = new FicheOutil(this.root, (o) => (ORGAN_CATS.find((c) => c.organs.includes(o)) || ORGAN_CATS[0]).name, (o) => this.openCodex(o));
    this.fo.icone = (o) => icon((g, x, y, u) => drawOrgan(g, o, x, y, u, 0, ORGANS[o].color));
    this.fo.el.addEventListener('pointerenter', () => window.clearTimeout(this.foTimer));
    this.fo.el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && this.fo.apercuId) this.finApercuOutil(this.fo.apercuId); });
    const add = (tool: Tool, key: string, name: string, full: string, desc: string, ic: HTMLCanvasElement, cost: Cost | null, organ: OrganId | null): void => {
      const b = h('button', organ ? 'vx-tool vx-oc' : 'vx-tool', undefined, organ ? tray : bar);
      if (organ) b.addEventListener('click', () => { this.bumpUsage(organ); this.openCat(''); });
      // un organe n'a plus d'infobulle : sa fiche d'outil (survol, clavier, appui long) dit tout, sans attendre
      if (!organ) b.title = full + ' : ' + desc + (key ? ' (touche ' + key + ')' : '');
      if (key) { h('span', 'vx-key', key, b).setAttribute('aria-hidden', 'true'); b.setAttribute('aria-keyshortcuts', key); }
      ic.setAttribute('aria-hidden', 'true');
      // nom net pour un lecteur d'écran : sans la touche ni l'abréviation de la barre étroite
      if (!organ) b.setAttribute('aria-label', full);
      b.appendChild(ic);
      let chips: Map<ItemId, HTMLElement> | null = null, costEl: HTMLElement | undefined, lockEl: HTMLElement | undefined;
      if (organ) {
        // carte du tiroir : nom entier, coût, rôle en quelques mots (la description entière est dans la fiche d'outil)
        const body = h('span', 'vx-oc-body', undefined, b);
        h('b', 'vx-oc-name', full, body);
        costEl = h('span', 'vx-oc-cost', undefined, body);
        if (cost) chips = costChips(costEl, cost);
        lockEl = h('span', 'vx-oc-lock', '', body);
        lockEl.hidden = true;
        h('span', 'vx-oc-role', ROLE_ORGANE[organ], body);
      } else { h('span', 'vx-tool-name', name, b); const sh = TOOL_SHORT[name]; if (sh) h('span', 'vx-tool-short', sh, b); }
      // appui prolongé (au doigt) sur Tentacule ou Retirer : leur description sur la ligne d'outil, sans les prendre
      let hold = 0, held = false;
      if (organ) {
        // fiche d'outil : souris qui survole, clavier qui cible, doigt qui appuie longuement
        b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.apercuOutil(organ); });
        b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.finApercuOutil(organ); });
        b.addEventListener('focus', () => this.apercuOutil(organ));
        b.addEventListener('blur', (e) => { if (!this.fo.el.contains(e.relatedTarget as Node | null)) this.finApercuOutil(organ, 0); });
        const stopO = (): void => window.clearTimeout(hold);
        b.addEventListener('pointerdown', (e) => {
          held = false; stopO();
          if (e.pointerType !== 'touch') return;
          hold = window.setTimeout(() => { held = true; this.apercuOutil(organ); }, TOOL_HOLD_MS);
        });
        for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, stopO);
        b.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
      }
      if (!organ) {
        const stop = (): void => window.clearTimeout(hold);
        b.addEventListener('pointerdown', (e) => {
          held = false; stop();
          if (e.pointerType !== 'touch') return;
          hold = window.setTimeout(() => { held = true; this.say(full + ' : ' + desc, 'info', 'outil-desc'); }, TOOL_HOLD_MS);
        });
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, stop);
      }
      b.addEventListener('click', () => {
        if (held) { held = false; return; }
        // un outil de la barre (Tentacule, Retirer) referme le tiroir ouvert, qui cacherait la carte
        if (!organ) this.openCat('');
        // retoucher l'outil actif le range
        this.act.selectTool(b.classList.contains('vx-on') ? { kind: 'aucun' } : tool);
      });
      this.tools.push({ tool, btn: b, note: b, chips, organ, name: full, desc, cost, costEl, lockEl });
    };
    // à la souris on clique, au doigt on touche : la fiche ne dit que le geste que le joueur fait
    const tap = isCoarse() ? 'touche' : 'clique';
    add({ kind: 'tentacule' }, TOOL_KEYS[0], 'Tentacule', 'Tentacule', tap + ' une cible pour y pousser. Pour une nouvelle branche, ' + tap + ' d’abord le cerveau ou un tentacule : il devient le départ. Coût par tuile.',
      icon(drawTentacleIcon), TENTACLE.cost, null);
    // Retirer vient tout de suite après Tentacule : il doit rester visible sur téléphone
    add({ kind: 'retirer' }, 'R', 'Retirer', 'Retirer', tap + ' l’organe ou le tentacule à supprimer, avec tout ce qui en dépend. Tailler les branches mortes réduit le métabolisme.',
      icon(drawRemoveIcon), null, null);
    // Ralliement : un drapeau que les créatures en Chasse et en Assaut rejoignent (voir sim/ralliement.ts)
    add({ kind: 'ralliement' }, 'V', 'Ralliement', 'Ralliement', tap + ' un point de la carte pour y planter le drapeau : tes créatures en Chasse et en Assaut s’y rassemblent et attaquent tout ce qui est à moins de ' + RALLIEMENT.radius + ' tuiles. ' + (isCoarse() ? 'Retouche' : 'Reclique') + ' le drapeau pour le lever.',
      icon(drawDrapeauIcon), null, null);
    ORGAN_ORDER.forEach((id, i) => {
      const def = ORGANS[id];
      add({ kind: 'organe', organ: id }, TOOL_KEYS[i + 1] || '', SHORT[id] || def.name, def.name, def.desc + (def.place === 'ligne' ? ' Se pose sur un tentacule.' : ' Se pose sur le tapis vivant.'),
        icon((g, x, y, u) => drawOrgan(g, id, x, y, u, 0, def.color)), def.cost, id);
    });
    for (const c of TOOL_CATS) {
      const b = h('button', 'vx-tool vx-cat', undefined, bar);
      b.style.order = '2'; // après Vue libre, Tentacule et Retirer
      b.dataset.cat = c.id;
      b.title = c.title;
      h('span', 'vx-icon vx-cat-ico', c.icon, b).setAttribute('aria-hidden', 'true');
      b.setAttribute('aria-label', c.name);
      h('span', 'vx-tool-name', c.name, b);
      const csh = TOOL_SHORT[c.name]; if (csh) h('span', 'vx-tool-short', csh, b);
      b.addEventListener('click', () => this.openCat(this.cat === c.id ? '' : c.id));
      this.catBtns.set(c.id, b);
    }


    // bandeau du mode courant : une seule ligne (outil, coût, départ, croix)
    this.modeEl = h('div', 'vx-mode', undefined, this.root);
    h('span', 'vx-label vx-hide-phone', 'Outil', this.modeEl);
    // le nom de l'outil et, dessous, son coût puis la mention de rythme : le bandeau tient sur une ligne de 44 px
    const modeId = h('span', 'vx-mode-id', undefined, this.modeEl);
    const modeTop = h('span', 'vx-mode-top', undefined, modeId);
    this.modeName = h('span', 'vx-mode-name', '', modeTop);
    this.modeRhythm = h('span', 'vx-mode-rhythm', undefined, modeTop);
    const modeSub = h('span', 'vx-mode-sub', undefined, modeId);
    this.modeCost = h('span', 'vx-mode-cost', undefined, modeSub);
    this.modeRhythmLong = h('span', 'vx-rh-long', '', this.modeRhythm);
    this.modeRhythmShort = h('span', 'vx-rh-short', '', this.modeRhythm);
    this.modeRhythm.hidden = true;
    // bouton de bascule du ralenti de pose : met à jour la préférence Confort « Pendant la pose » sans passer par le Menu
    this.modePose = h('button', 'vx-btn vx-mode-pose', 'Lent', this.modeEl);
    this.modePose.title = 'Ralenti de pose : bascule entre temps ralenti et temps normal pendant que tu tiens un outil';
    this.modePose.addEventListener('click', () => {
      const cur = getPref('pose');
      if (cur !== 'normal') this.lastSlow = cur;
      const next = togglePosePref(cur, this.lastSlow);
      setPref('pose', next);
      this.toast(next === 'normal' ? 'Temps normal pendant la pose.' : 'Temps ralenti pendant la pose.', 'info', undefined, 'pose');
    });
    this.modeStart = h('span', 'vx-mode-start', '', this.modeEl);
    this.modeAuto = h('button', 'vx-btn vx-mode-auto vx-mode-depart', undefined, this.modeEl);
    h('span', 'vx-hide-phone', 'Départ auto', this.modeAuto);
    h('span', 'vx-only-phone', 'Auto', this.modeAuto);
    this.modeAuto.title = 'Revenir au départ automatique : le point relié le plus avantageux';
    this.modeAuto.hidden = true;
    this.modeAuto.addEventListener('click', () => this.act.autoOrigin());
    // « Changer » : choisir le départ du prochain tentacule (le bouton « Auto » y revient)
    this.modeChange = h('button', 'vx-btn vx-mode-change', 'Changer', this.modeEl);
    this.modeChange.title = 'Choisir d’où part le prochain tentacule';
    this.modeChange.hidden = true;
    this.modeChange.addEventListener('click', () => this.act.pickOrigin());
    // « Gisement » : propose un tracé vers le gisement libre le plus proche
    this.modeDeposit = h('button', 'vx-btn vx-mode-gis', LIBELLE_GISEMENT, this.modeEl);
    this.modeDeposit.title = 'Propose un tracé vers le gisement libre le plus proche';
    this.modeDeposit.hidden = true;
    this.modeDeposit.addEventListener('click', () => this.act.nextDeposit());
    // « En série » : au doigt, chaque toucher sur une tuile valide pose tout de suite (murs, rangées d'épines)
    this.modeSerie = h('button', 'vx-btn vx-mode-serie', undefined, this.modeEl);
    h('span', 'vx-hide-phone', 'En série', this.modeSerie);
    h('span', 'vx-only-phone', 'Série', this.modeSerie);
    this.modeSerie.setAttribute('aria-label', 'En série');
    this.modeSerie.title = 'Poser à chaque ' + gesteMot('nom') + ', sans confirmer : murs de parois, rangées d’épines';
    this.modeSerie.hidden = true;
    this.modeSerie.addEventListener('click', () => { this.act.toggleSerie(); });
    // « Lever le drapeau » : seulement avec l'outil Ralliement et un drapeau posé
    this.modeLever = h('button', 'vx-btn vx-mode-auto vx-mode-lever', undefined, this.modeEl);
    h('span', 'vx-hide-phone', 'Lever le drapeau', this.modeLever);
    h('span', 'vx-only-phone', 'Lever', this.modeLever);
    this.modeLever.setAttribute('aria-label', 'Lever le drapeau');
    this.modeLever.title = 'Retire le drapeau de ralliement : tes créatures reprennent leur comportement habituel';
    this.modeLever.hidden = true;
    this.modeLever.addEventListener('click', () => this.act.leverDrapeau());
    this.modeRoute = h('button', 'vx-btn vx-mode-auto vx-mode-route', undefined, this.modeEl);
    h('span', 'vx-hide-phone', 'Sur la route', this.modeRoute);
    h('span', 'vx-only-phone', 'Sur la route', this.modeRoute);
    this.modeRoute.setAttribute('aria-label', 'Sur la route');
    this.modeRoute.title = 'Centre la vue là où l’assaut annoncé croisera ton tapis';
    this.modeRoute.hidden = true;
    this.modeRoute.addEventListener('click', () => this.act.seeRoute());
    // « Épargner » : l'organe en main est trop cher pour l'instant, la colonie garde de côté ce qu'il faut
    this.modeEpargne = h('button', 'vx-btn vx-mode-epargne', 'Épargner', this.modeEl);
    this.modeEpargne.hidden = true;
    this.modeEpargne.addEventListener('click', () => { if (this.modeEpargneCible) this.act.epargner(this.modeEpargneCible); });
    const help = h('button', 'vx-btn vx-mode-help', '?', this.modeEl);
    help.title = 'Aide courte sur cet outil';
    help.setAttribute('aria-label', 'Aide sur cet outil');
    help.addEventListener('click', () => this.toggleModeHelp());
    const x = h('button', 'vx-mode-x', undefined, this.modeEl);
    x.title = 'Quitter l’outil (Échap ou clic droit)';
    x.setAttribute('aria-label', 'Quitter l’outil');
    x.addEventListener('click', () => this.act.selectTool({ kind: 'aucun' }));
    this.modeDesc = h('span', 'vx-mode-desc', '', this.modeEl);
    this.modeDesc.hidden = true;
    this.sayMsg = h('span', 'vx-mode-msg', '', this.modeEl);
    this.sayMsg.hidden = true;
    // barre de proposition : remplace toute la ligne (texte, « Annuler », bouton d'action)
    this.propBox = h('span', 'vx-prop', undefined, this.modeEl);
    this.propBox.hidden = true;
    this.propText = h('span', 'vx-prop-text', '', this.propBox);
    this.propAltBtn = h('button', 'vx-btn vx-prop-alt', 'Autre', this.propBox);
    this.propAltBtn.hidden = true;
    this.propAltBtn.addEventListener('click', () => this.propAlt());
    this.propCancelBtn = h('button', 'vx-btn vx-prop-cancel', 'Annuler', this.propBox);
    this.propCancelBtn.addEventListener('click', () => this.propCancel());
    this.propOkBtn = h('button', 'vx-btn vx-prop-ok', 'Poser', this.propBox);
    this.propOkBtn.addEventListener('click', () => { if (!this.propOkBtn.disabled) this.propOk(); });
  }

  /**
   * Barre de proposition du bandeau d'outil (tentacule, pose, retrait) : texte sur une ou deux lignes, « Annuler »,
   * puis le bouton d'action à droite. null : la barre disparaît et le bandeau retrouve sa ligne d'outil.
   * `danger` : bouton d'action rouge (retrait). Appelable à chaque image : sans changement, ne touche pas au DOM.
   */
  propose(p: { text: string; ok: boolean; action: string; danger?: boolean; cancel?: string; alt?: string } | null, onOk: () => void, onCancel: () => void, onAlt?: () => void): void {
    this.propOk = onOk; this.propCancel = onCancel; this.propAlt = onAlt || (() => { /* rien */ });
    const key = p ? p.text + '|' + p.ok + '|' + p.action + '|' + !!p.danger + '|' + (p.cancel || '') + '|' + (p.alt || '') : '';
    if (key === this.propKey) return;
    this.propKey = key;
    if (!p) {
      this.propBox.hidden = true;
      this.modeEl.classList.remove('vx-prop-on');
      // sans outil en main (geste « Fais-le »), la barre se referme avec la proposition
      this.modeEl.classList.toggle('vx-show', !!this.modeTool);
      return;
    }
    this.propText.textContent = p.text;
    this.propText.classList.toggle('vx-bad', !p.ok);
    this.propOkBtn.textContent = p.action;
    this.propAltBtn.hidden = !p.alt;
    if (p.alt) this.propAltBtn.textContent = p.alt;
    this.propCancelBtn.textContent = p.cancel || 'Annuler';
    this.propOkBtn.disabled = !p.ok;
    this.propOkBtn.classList.toggle('vx-danger', !!p.danger);
    this.propBox.hidden = false;
    this.modeEl.classList.add('vx-prop-on', 'vx-show');
  }

  /** Reflète l'état de la bascule « En série ». */
  setSerie(on: boolean): void { if (this.modeSerie.classList.contains('vx-on') !== on) { this.modeSerie.classList.toggle('vx-on', on); this.modeSerie.setAttribute('aria-pressed', on ? 'true' : 'false'); } }

  /** Vrai quand la barre de proposition est affichée. */
  proposing(): boolean { return !this.propBox.hidden; }

  /** Bandeau « Outil : ... » : dit dans quel mode on est et comment en sortir. */
  private showMode(tool: Tool): void {
    const t = this.tools.find((x) => x.tool.kind === tool.kind && (x.tool.kind !== 'organe' || (tool.kind === 'organe' && x.tool.organ === tool.organ)));
    this.modeCost.textContent = '';
    this.modeChips = null; this.modeCostDef = null;
    window.clearTimeout(this.modeDescTimer);
    this.modeDesc.hidden = true; this.modeDesc.dataset.full = '';
    this.modeTool = null;
    this.rootsKey = '';
    if (!t) { this.modeEl.classList.remove('vx-show'); return; }
    this.modeName.textContent = t.name;
    const isT = tool.kind === 'tentacule';
    if (t.cost) {
      // libellés explicites pour un nouveau joueur : « Coût 2 par tuile » plutôt qu'un chiffre nu
      h('span', 'vx-cost-pre', 'Coût', this.modeCost);
      this.modeChips = costChips(this.modeCost, t.cost); this.modeCostDef = t.cost;
      if (isT) h('span', 'vx-cost-post', 'par tuile', this.modeCost);
    }
    this.modeEl.classList.toggle('vx-tool-t', isT);
    this.modeStart.hidden = !isT;
    if (!isT) { this.modeAuto.hidden = true; this.modeChange.hidden = true; this.modeDeposit.hidden = true; }
    this.modeSerie.hidden = !(tool.kind === 'organe' && isCoarse() && getPref('doigt') === 'confirmer');
    this.modeSerie.classList.remove('vx-on');
    // l'explication longue : seulement la première fois, le Codex garde le reste
    // (la description se lit dans les cartes du tiroir ; le bouton « ? » la redonne ici)
    this.modeTool = t;
    this.modeEl.classList.add('vx-show');
  }

  /** Bouton « ? » du bandeau : ce que fait l'outil en main et ses chiffres, en quelques lignes. Un second appui referme. */
  private toggleModeHelp(): void {
    const t = this.modeTool;
    if (!t) return;
    window.clearTimeout(this.modeDescTimer);
    if (!this.modeDesc.hidden && this.modeDesc.dataset.full === '1') { this.modeDesc.hidden = true; this.modeDesc.dataset.full = ''; return; }
    this.modeDesc.textContent = t.desc.charAt(0).toUpperCase() + t.desc.slice(1);
    if (t.organ) {
      let rows: [string, string][] = [];
      try {
        const rm = this.lastState && this.lastState.evo ? (this.lastState.evo.mods as { organRange?: number }).organRange : 1;
        rows = organFacts(t.organ, typeof rm === 'number' && rm > 0 ? rm : 1);
      } catch { rows = []; }
      const f = h('span', 'vx-mode-facts', undefined, this.modeDesc);
      rows.forEach(([k, v], i) => { h('b', undefined, (i ? ' ' : '') + k + ' : ', f); h('span', undefined, v + '.', f); });
    }
    this.modeDesc.dataset.full = '1';
    this.modeDesc.hidden = false;
    if (this.cat) this.openCat(this.cat); // le tiroir ouvert suit la hauteur du bandeau
  }

  /** Montre le bouton « Sur la route » dans le bandeau d'outil (organe de défense et route connue). */
  /** Montre ou cache « Fais-le » (le guide a un geste à proposer). */
  setDo(on: boolean): void { if (this.objDo.hidden === on) this.objDo.hidden = !on; }
  /** Identifiant du conseil de défense courant (chaîne vide si aucun). */
  /** id de ce que la pastille Objectifs montre (conseil ou objectif), vide si rien */
  get guideId(): string { return this.objShown && this.objective ? this.objective.id : ''; }
  get adviceId(): string { return this.advice ? this.advice.id : ''; }
  setRouteHint(on: boolean): void { if (this.modeRoute.hidden === on) this.modeRoute.hidden = !on; }

  /** Départ du prochain tentacule et racines du cerveau, pour le bandeau de l'outil. */
  setRoots(depart: 'auto' | 'cerveau' | 'tentacule', roots: number, max: number, picking = false): void {
    const r = isFinite(max) ? roots + '/' + max : String(roots); // sert de clé
    this.prodRoots = isFinite(max) ? roots + ' sur ' + max : String(roots);
    const key = depart + r + (picking ? 'P' : '');
    if (key === this.rootsKey) return;
    this.rootsKey = key;
    const full = isFinite(max) && roots >= max;
    this.modeStart.textContent = '';
    this.modeStart.classList.toggle('vx-picking', picking);
    if (picking) {
      h('b', undefined, pickText(), this.modeStart);
      this.modeChange.hidden = true;
      this.modeDeposit.hidden = true;
      this.modeAuto.hidden = true;
      return;
    }
    const dep = h('span', 'vx-mode-dep', undefined, this.modeStart);
    h('span', undefined, 'Départ : ', dep);
    if (depart === 'tentacule') h('b', 'vx-hide-phone', 'ce ', dep);
    h('b', undefined, depart === 'auto' ? 'automatique' : depart === 'cerveau' ? 'cerveau' : 'tentacule', dep);
    if (depart !== 'auto') h('span', 'vx-hide-phone', ', ' + gesteVerbe() + ' une cible', dep);
    const rc = h('span', 'vx-mode-roots' + (full ? ' vx-full' : ''), undefined, this.modeStart);
    h('span', undefined, 'Racines ', rc);
    h('span', undefined, isFinite(max) ? roots + ' sur ' + max : String(roots), rc);
    rc.title = 'Tentacules partant du cerveau. Le maximum augmente quand le cerveau grandit, à chaque stade.';
    this.modeAuto.hidden = depart === 'auto';
    this.modeChange.hidden = this.modeStart.hidden; // seulement pour l'outil Tentacule
    this.modeDeposit.hidden = this.modeStart.hidden;
  }

  private buildModals(): void {
    this.modal = h('div', 'vx-modal', undefined, this.root);
    this.garde = new GardeFocus(this.modal);
    this.modal.addEventListener('pointerdown', (e) => { if (e.target === this.modal && this.open !== 'defaite') this.close(); });

    // ---- évolution
    this.evoPanel = h('div', 'vx-dialog vx-evo', undefined, this.modal);
    const eh = h('div', 'vx-dialog-head', undefined, this.evoPanel);
    h('h2', undefined, 'Évolution', eh);
    this.evoStage = h('span', 'vx-evo-stage', '', eh);
    const ex = h('button', 'vx-btn vx-close', 'Fermer', eh);
    ex.addEventListener('click', () => this.close());
    // « Maintenant » : un choix exclusif ouvert et ce qui est achetable, en haut, avec un lien vers la section Voies
    this.evoNow = h('div', 'vx-evo-now', undefined, this.evoPanel);
    this.evoNow.hidden = true;
    this.evoNow.setAttribute('role', 'status');
    const mkCard = (parent: HTMLElement, def: EvolutionDef, big: boolean): void => {
      const card = h('div', big ? 'vx-card vx-stage-card' : 'vx-card', undefined, parent);
      let lienCarte: HTMLButtonElement | undefined;
      const name = h('div', 'vx-card-name', def.name, card);
      h('div', 'vx-card-desc', def.desc, card);
      if (big && def.toStage) {
        const n = def.toStage;
        const sz = brainSize(n), prev = brainSize(n - 1);
        const dl = h('dl', 'vx-stage-gains', undefined, card);
        const row = (k: string, v: string): void => { h('dt', undefined, k, dl); h('dd', undefined, v, dl); };
        if (sz) {
          const side = (r: number): string => (2 * r + 1) + ' x ' + (2 * r + 1);
          row('Cerveau', side(sz.r) + ' tuiles' + (prev ? ' (au lieu de ' + side(prev.r) + ')' : ''));
          if (sz.roots) row('Racines', sz.roots + ' tentacules partant du cerveau' + (prev && prev.roots ? ' (au lieu de ' + prev.roots + ')' : ''));
          row('Vie', fmt(sz.hp) + (prev ? ' (au lieu de ' + fmt(prev.hp) + ')' : ''));
          if (sz.tapis) row('Tapis vivant', 'rayon ' + sz.tapis + ' autour du cerveau');
          row('Fouet', 'portée ' + num(sz.lash) + ' tuiles');
        }
        const organs = organesDuStade(n);
        if (organs.length) row('Organes', organs.join(', '));
        const evos = EVOLUTIONS.filter((e) => e.stage === n && !e.toStage).map((e) => e.name);
        if (evos.length) row('Évolutions', evos.length + ' : ' + evos.join(', '));
        // la voie exclusive du stade : un choix qui ferme l'autre, avec un lien vers la section Voies
        const voie = voiesStatiques().find((g) => g.titre.startsWith(def.name + ' : '));
        if (voie) {
          const paire = voie.titre.slice(def.name.length + 3);
          row('Voie', paire + ', un seul choix (l’autre se ferme)');
          const lien = h('button', 'vx-btn vx-voie-lien', 'Voir le choix : ' + paire, card);
          lien.type = 'button';
          lien.addEventListener('click', () => this.allerAuChoix(voie.voie));
          lienCarte = lien;
        }
      }
      const meth = h('div', 'vx-card-meth', undefined, card);
      meth.hidden = true;
      const foot = h('div', 'vx-card-foot', undefined, card);
      if (VOIE_IDS.has(def.id)) {
        const autre = (def.excludes || []).map((x) => EVOLUTIONS.find((e) => e.id === x)?.name || x).join(', ');
        const conf = h('p', 'vx-card-confirm', 'Irréversible : choisir ' + def.name + ' ferme ' + autre + ' sur cette planète. Appuie sur Confirmer pour valider.', card);
        conf.hidden = true;
      }
      const costBox = h('span', 'vx-card-cost', undefined, foot);
      const status = h('span', 'vx-card-status', '', foot);
      const btn = h('button', 'vx-btn vx-btn-buy', def.toStage ? 'Évoluer' : 'Muter', foot);
      btn.addEventListener('click', () => {
        // une voie est irréversible : un premier appui arme le bouton, le second confirme (clavier compris)
        if (VOIE_IDS.has(def.id) && !btn.disabled) {
          if (!this.voieArme || this.voieArme.id !== def.id) { this.armerVoie(def.id, btn); return; }
          this.desarmerVoie();
        }
        const r = this.act.buy(def.id);
        if (!r.ok) this.toast(r.reason || 'Évolution impossible.', 'bad');
      });
      btn.addEventListener('blur', () => { if (this.voieArme && this.voieArme.id === def.id) this.desarmerVoie(); });
      this.evoCards.push({ def, root: card, name, costBox, status, btn, costKey: '', meth, lien: lienCarte });
    };
    // les évolutions par catégorie : en-tête (bouton), compteur « acquises / total », corps repliable
    for (const g of evolutionsParCategorie(EVOLUTIONS)) {
      const sec = h('section', 'vx-evo-cat vx-evo-cat-' + g.cat.id, undefined, this.evoPanel);
      const hd = h('h3', 'vx-evo-cat-h', undefined, sec);
      const btnCat = h('button', 'vx-evo-cat-btn', undefined, hd) as HTMLButtonElement;
      btnCat.type = 'button';
      const fleche = h('span', 'vx-evo-cat-fleche', undefined, btnCat);
      fleche.setAttribute('aria-hidden', 'true');
      h('span', 'vx-evo-cat-nom', g.cat.nom, btnCat);
      const resume = h('span', 'vx-evo-cat-resume', g.cat.resume, btnCat);
      const badge = h('span', 'vx-evo-cat-badge', '', btnCat);
      const count = h('span', 'vx-evo-cat-count', '', btnCat);
      const body = h('div', 'vx-evo-cat-body', undefined, sec);
      body.id = 'vx-evo-cat-' + g.cat.id;
      btnCat.setAttribute('aria-controls', body.id);
      const ui: CatEvoUi = { id: g.cat.id, btn: btnCat, body, count, badge, sec, total: g.defs.length, key: '' };
      const regler = (replie: boolean): void => {
        body.hidden = replie;
        btnCat.setAttribute('aria-expanded', replie ? 'false' : 'true');
        setClass(sec, 'vx-replie', replie);
      };
      ui.regler = regler;
      regler(categorieRepliee(this.stockage(), g.cat.id));
      btnCat.addEventListener('click', () => {
        const r = !body.hidden;
        regler(r);
        memoriserCategorie(this.stockage(), g.cat.id, r);
      });
      void resume;
      this.catsEvo.push(ui);
      if (g.cat.id === 'stades') {
        h('p', 'vx-hint', 'Chaque stade fait grossir le cerveau-mère : plus de racines, plus de vie, de nouveaux organes et de nouvelles évolutions.', body);
        const sg = h('div', 'vx-stages', undefined, body);
        for (const def of g.defs.sort((x, y) => (x.toStage || 0) - (y.toStage || 0))) mkCard(sg, def, true);
      } else if (g.cat.id === 'voies') {
        // les voies exclusives : une paire de cartes par stade, avec son état (prise, fermée)
        h('p', 'vx-hint', 'À chaque stade, deux voies s’excluent : choisis-en une seule. L’autre se ferme sur cette planète. Les voies ne se transmettent pas à l’essaimage.', body);
        const wrap = h('div', 'vx-voies', undefined, body);
        for (const gv of voiesStatiques()) {
          const box = h('section', 'vx-voie', undefined, wrap);
          box.setAttribute('aria-label', gv.titre);
          const head = h('div', 'vx-voie-head', gv.titre, box);
          head.tabIndex = -1;
          const tag = h('span', 'vx-voie-etat', '', head);
          const note = h('p', 'vx-voie-note', 'Un seul choix. Il ferme l’autre voie sur cette planète.', box);
          this.voieBoxes.push({ voie: gv.voie, head, note, box, tag, stade: gv.stade });
          const pair = h('div', 'vx-voie-pair', undefined, box);
          gv.ids.forEach((id, i) => {
            if (i > 0) h('span', 'vx-voie-or', 'ou', pair);
            const def = EVOLUTIONS.find((e) => e.id === id);
            if (def) mkCard(pair, def, false);
          });
        }
      } else {
        const grid = h('div', 'vx-evo-grid', undefined, body);
        for (const def of g.defs) mkCard(grid, def, false);
      }
    }

    // ---- domination, écran de départ
    const pa = {
      goto: (x: number, y: number): void => this.act.goto(x, y),
      close: (): void => { if (!this.firstStart || this.open !== 'accueil') this.close(); },
      swarm: (gene: string): CmdResult => this.act.swarm(gene),
      adapter: (id: string): CmdResult => this.act.adapter(id),
      infoDefi: (): InfoDefiAccueil => this.act.infoDefi(),
      lancerDefi: (): void => { this.firstStart = false; this.backToStart = false; this.open = 'aucun'; this.applyOpen(); this.act.newDefi(); },
      lancerBac: (planete: number, stade: number, seed?: number): void => { this.firstStart = false; this.backToStart = false; this.open = 'aucun'; this.applyOpen(); this.act.newBac(planete, stade, seed); },
      reprendre: (kind: PartieKind): void => { if (this.act.reprendre(kind)) { this.firstStart = false; this.backToStart = false; this.close(true); } else this.toast('Cette sauvegarde est introuvable.', 'bad'); },
      start: (d: Difficulty, seed?: number): void => { this.firstStart = false; this.backToStart = false; this.open = 'aucun'; this.applyOpen(); this.act.newGame(d, seed); },
      openPanel: (which: 'nouveautes' | 'confort' | 'codex'): void => {
        this.backToStart = true; this.open = 'aucun';
        if (which === 'confort') { this.toggle('menu'); try { this.confortHead.scrollIntoView({ block: 'start' }); } catch { /* rien */ } }
        else this.toggle(which);
      },
      toast: (t: string): void => this.toast(t, 'bad'),
      carte: (): void => this.act.carteGalactique(),
    };
    this.domPanel = new DominationPanel(this.modal, pa);
    this.startScreen = new StartScreen(this.modal, GAME_NAME, pa);
    this.fondTitre = new FondTitre(this.modal, { reduit: () => this.reduceMotion() || getPref('effets') === 'reduits', leger: () => getPref('qualite') === 'basse', bas: () => { const e = this.startScreen.el.lastElementChild as HTMLElement | null; return e ? e.offsetTop + e.offsetHeight - this.startScreen.el.scrollTop + 8 : 0; } });
    this.warpEl = h('div', 'vx-warp', undefined, this.root);
    this.savedEl = h('div', 'vx-saved', 'Sauvegardé', this.root);
    this.savedEl.setAttribute('aria-hidden', 'true');

    // ---- production
    this.prodPanel = h('div', 'vx-dialog vx-prod', undefined, this.modal);
    const ph = h('div', 'vx-dialog-head', undefined, this.prodPanel);
    h('h2', undefined, 'Production', ph);
    const px = h('button', 'vx-btn vx-close', 'Fermer', ph);
    px.addEventListener('click', () => this.close());
    const mo = h('button', 'vx-btn vx-prod-mine', 'Mes organes', this.prodPanel);
    mo.addEventListener('click', () => this.toggle('organes'));
    // le verdict d’abord : quelle matière baisse, et qui la mange
    this.prodAlert = h('div', 'vx-prod-alert', undefined, this.prodPanel);
    this.prodAlert.setAttribute('role', 'status');
    this.prodAlertTxt = h('p', undefined, '', this.prodAlert);
    this.prodAlertGo = h('button', 'vx-btn', '', this.prodAlert);
    this.prodAlertGo.addEventListener('click', () => { const c = this.prodAlertCause; if (c) this.act.tuneFirst(c.type, c.id); });
    const table = h('div', 'vx-prod-table', undefined, this.prodPanel);
    const hr = h('div', 'vx-prod-row vx-prod-head', undefined, table);
    h('span', undefined, 'Matière', hr); h('span', undefined, 'Stock', hr); h('span', undefined, 'Solde par seconde', hr); h('span', undefined, 'Total absorbé', hr);
    for (const id of ITEM_ORDER) {
      const row = h('div', 'vx-prod-row', undefined, table);
      const nm = h('span', 'vx-prod-name', undefined, row);
      const dot = h('i', 'vx-dot', undefined, nm);
      colorDot(dot, id);
      h('span', undefined, ITEMS[id].name, nm);
      const stock = h('b', undefined, '0', row);
      const rate = h('span', 'vx-prod-rate', '0', row);
      const total = h('span', 'vx-prod-total', '0', row);
      const why = h('div', 'vx-prod-why', undefined, row);
      const whyTxt = h('span', undefined, '', why);
      const go = h('button', 'vx-btn vx-prod-go', 'Voir', why);
      const r: ProdRow = { row, stock, rate, total, why, whyTxt, go, cause: null };
      go.addEventListener('click', () => { if (r.cause) this.act.tuneFirst(r.cause.type, r.cause.id); });
      this.prodRows.set(id, r);
    }
    this.prodBio = h('p', 'vx-prod-bio', '', this.prodPanel);
    h('h3', undefined, 'Organes de traitement', this.prodPanel);
    this.prodTune = h('div', 'vx-prod-tune', undefined, this.prodPanel);
    h('p', 'vx-hint', 'Le solde est la variation réelle du stock par seconde de jeu, mesurée sur les 30 dernières secondes : revenus moins toutes les dépenses. Les matières qui baissent sont en tête. Une matière apparaît ici dès que tu en as trouvé.', this.prodPanel);
    h('h3', undefined, 'Infestation', this.prodPanel);
    this.prodCounts = h('dl', 'vx-stats vx-prod-counts', undefined, this.prodPanel);

    // ---- codex
    this.codexPanel = h('div', 'vx-dialog vx-codex', undefined, this.modal);
    const ch = h('div', 'vx-dialog-head', undefined, this.codexPanel);
    h('h2', undefined, 'Codex', ch);
    // après un saut vers une fiche (bulle, bouton Codex d'une fiche), ramène à l'endroit où l'on lisait
    this.codexRetour = h('button', 'vx-btn vx-cx-retour', 'Retour', ch) as HTMLButtonElement;
    this.codexRetour.type = 'button';
    this.codexRetour.hidden = true;
    this.codexRetour.title = 'Revenir à l’endroit où tu lisais';
    this.codexRetour.addEventListener('click', () => {
      if (this.codexPos >= 0) this.codexBody.scrollTop = this.codexPos;
      this.codexPos = -1;
      // le bouton disparaît : le focus clavier passe au bouton de fermeture au lieu de se perdre dans la page
      const ferme = this.codexPanel.querySelector<HTMLElement>('.vx-close');
      this.codexRetour.hidden = true;
      if (ferme) ferme.focus({ preventScroll: true });
    });
    const cx = h('button', 'vx-btn vx-close', 'Fermer', ch);
    cx.addEventListener('click', () => this.close());
    this.codexNav = h('div', 'vx-cx-navbar', undefined, this.codexPanel);
    this.codexBody = h('div', 'vx-cx-scroll', undefined, this.codexPanel);

    // ---- nouveautés
    this.newsPanel = h('div', 'vx-dialog vx-news', undefined, this.modal);
    const nh = h('div', 'vx-dialog-head', undefined, this.newsPanel);
    h('h2', undefined, 'Nouveautés', nh);
    const nx = h('button', 'vx-btn vx-close', 'Fermer', nh);
    nx.addEventListener('click', () => this.close());
    NOUVEAUTES.forEach((n, i) => this.newsEntry(this.newsPanel, n, i === 0));
    this.newsPop = h('div', 'vx-news-pop', undefined, this.root);
    this.newsPop.hidden = true;

    // ---- hauts faits
    this.hfPanel = h('div', 'vx-dialog vx-hf', undefined, this.modal);
    const hh = h('div', 'vx-dialog-head', undefined, this.hfPanel);
    h('h2', undefined, 'Hauts faits', hh);
    const hx = h('button', 'vx-btn vx-close', 'Fermer', hh);
    hx.addEventListener('click', () => this.close());
    this.hfBody = h('div', 'vx-hf-body', undefined, this.hfPanel);

    // ---- fin de défi
    this.dfPanel = h('div', 'vx-dialog vx-defifin', undefined, this.modal);
    const dfh = h('div', 'vx-dialog-head', undefined, this.dfPanel);
    h('h2', undefined, 'Défi terminé', dfh);
    h('button', 'vx-btn vx-close', 'Fermer', dfh).addEventListener('click', () => this.close(true));
    this.dfBody = h('div', 'vx-defifin-body', undefined, this.dfPanel);
    this.defiEl = h('div', 'vx-defi-compteur', '', this.root);
    this.defiEl.hidden = true;
    this.defiEl.setAttribute('aria-live', 'off');
    // bandeau discret du bac à sable : il reste affiché, et ouvre le panneau d'outils
    this.bacEl = h('button', 'vx-bac-bandeau', 'Bac à sable', this.root);
    this.bacEl.hidden = true;
    this.bacEl.type = 'button';
    this.bacEl.title = 'Bac à sable : ouvrir ou fermer le panneau d’outils';
    this.bacEl.setAttribute('aria-label', 'Bac à sable : panneau d’outils');
    this.bacEl.addEventListener('click', () => this.act.bacOuvrir());

    // ---- journal
    this.journalPanel = h('div', 'vx-dialog vx-journal', undefined, this.modal);
    const jh = h('div', 'vx-dialog-head', undefined, this.journalPanel);
    h('h2', undefined, 'Journal', jh);
    const jx = h('button', 'vx-btn vx-close', 'Fermer', jh);
    jx.addEventListener('click', () => this.close());
    const jf = h('div', 'vx-j-filters', undefined, this.journalPanel);
    for (const [f, label] of [['tout', 'Tout'], ['pertes', 'Pertes'], ['bonnes', 'Bonnes nouvelles']] as const) {
      const b = h('button', 'vx-btn vx-j-filter', label, jf);
      b.addEventListener('click', () => { this.journalFilter = f; this.renderJournal(); });
      this.journalFilters[f] = b;
    }
    this.journalList = h('div', 'vx-j-list', undefined, this.journalPanel);

    // ---- mes organes
    this.organesPanel = h('div', 'vx-dialog vx-organes', undefined, this.modal);
    const oh = h('div', 'vx-dialog-head', undefined, this.organesPanel);
    h('h2', undefined, 'Mes organes', oh);
    const ox = h('button', 'vx-btn vx-close', 'Fermer', oh);
    ox.addEventListener('click', () => this.close());
    this.trouver = new Trouver(this.organesPanel, {
      see: (t) => this.act.seeType(t),
      show: (types, label) => this.act.showTypes(types, label),
    });

    // ---- menu
    this.menuPanel = h('div', 'vx-dialog vx-menu', undefined, this.modal);
    const mh = h('div', 'vx-dialog-head', undefined, this.menuPanel);
    h('h2', undefined, 'Menu', mh);
    const mx = h('button', 'vx-btn vx-close', 'Reprendre', mh);
    mx.addEventListener('click', () => this.close());
    const nav = h('div', 'vx-menu-row vx-menu-nav', undefined, this.menuPanel);
    const mp = h('button', 'vx-btn', 'Production', nav);
    mp.addEventListener('click', () => this.toggle('production'));
    const mc = h('button', 'vx-btn', 'Codex (aide)', nav);
    mc.addEventListener('click', () => this.toggle('codex'));
    const mn = h('button', 'vx-btn vx-news-btn', 'Nouveautés', nav);
    mn.addEventListener('click', () => this.toggle('nouveautes'));
    this.newsDots.push(h('i', 'vx-news-tag', 'nouveau', mn));
    const mh2 = h('button', 'vx-btn', 'Hauts faits', nav);
    mh2.addEventListener('click', () => this.toggle('hautsfaits'));
    const mcg = h('button', 'vx-btn', 'Carte galactique', nav);
    mcg.addEventListener('click', () => this.act.carteGalactique());
    const mf = h('button', 'vx-btn', 'Plein écran', nav);
    this.fsEls.push({ el: mf, menu: true });
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, this.refreshFullscreen);
    mf.addEventListener('click', () => { this.close(); void this.toggleFullscreen(); });
    const mph = h('button', 'vx-btn', 'Photo de la colonie', nav);
    mph.addEventListener('click', () => {
      this.status('Photo en cours…');
      this.act.photo().then((m) => this.status(m), () => this.status('Photo impossible.'));
    });
    const mmp = h('button', 'vx-btn', 'Mode photo', nav);
    mmp.addEventListener('click', () => this.act.modePhoto());
    h('h3', undefined, 'Son', this.menuPanel);
    const audio = h('div', 'vx-audio-block', undefined, this.menuPanel);
    this.menuSound = h('button', 'vx-btn vx-audio-btn', '', audio);
    this.menuSound.addEventListener('click', () => { this.act.setMuted(!this.act.isMuted()); this.refreshSound(); });
    this.refreshSound();
    const slider = (label: string, value: number, set: (v: number) => void): void => {
      const row = h('label', 'vx-volume vx-audio-row', undefined, audio);
      h('span', 'vx-audio-label', label, row);
      const range = h('input', 'vx-range', undefined, row);
      range.type = 'range'; range.min = '0'; range.max = '100'; range.step = '5';
      range.setAttribute('aria-label', 'Volume : ' + label.toLowerCase());
      range.value = String(Math.round(value * 100));
      range.setAttribute('aria-valuetext', texteVolume(Number(range.value) / 100));
      const num = h('b', undefined, range.value + ' %', row);
      num.setAttribute('aria-hidden', 'true');
      range.addEventListener('input', () => { set(Number(range.value) / 100); num.textContent = range.value + ' %'; range.setAttribute('aria-valuetext', texteVolume(Number(range.value) / 100)); });
    };
    slider('Bruitages', this.act.getVolume(), (v) => this.act.setVolume(v));
    slider('Musique', getMusicVolume(), (v) => setMusicVolume(v));
    slider('Ambiance', getAmbianceVolume(), (v) => setAmbianceVolume(v));
    if (peutVibrer()) {
      const vib = h('button', 'vx-btn vx-audio-btn', '', audio);
      const refreshVib = (): void => { vib.textContent = getVibrations() ? 'Vibrations : activées' : 'Vibrations : coupées'; };
      refreshVib();
      vib.addEventListener('click', () => { setVibrations(!getVibrations()); refreshVib(); });
    }
    this.confortHead = h('h3', undefined, 'Confort', this.menuPanel);
    const confort = buildConfort(this.menuPanel, () => { try { window.dispatchEvent(new Event('voracine-confort')); } catch { /* sans fenêtre */ } });
    const guide = h('div', 'vx-confort-row', undefined, confort);
    h('span', 'vx-confort-label', 'Guide des objectifs', guide);
    const gc = h('div', 'vx-confort-choices', undefined, guide);
    gc.setAttribute('role', 'group');
    gc.setAttribute('aria-label', 'Guide des objectifs');
    const gBtns = [['Affiché', true], ['Masqué', false]] as const;
    const gEls = gBtns.map(([label, on]) => {
      const b = h('button', 'vx-btn vx-confort-btn', label, gc);
      b.addEventListener('click', () => {
        if (this.lastState && this.lastState.bac !== undefined) { this.bacObj = on; this.applyObjShown(on); return; }
        this.objPref = on ? '1' : '0';
        try { window.localStorage.setItem(OBJ_KEY, this.objPref); } catch { /* stockage indisponible */ }
        this.applyObjShown(on);
        for (let i = 0; i < gEls.length; i++) gEls[i].classList.toggle('vx-on', gBtns[i][1] === this.objShown);
      });
      return b;
    });
    this.refreshGuideBtns = () => { for (let i = 0; i < gEls.length; i++) { const on = gBtns[i][1] === this.objShown; gEls[i].classList.toggle('vx-on', on); gEls[i].setAttribute('aria-pressed', on ? 'true' : 'false'); } };
    this.refreshGuideBtns();
    const conseils = h('div', 'vx-confort-row', undefined, confort);
    h('span', 'vx-confort-label', 'Conseils', conseils);
    const cc = h('div', 'vx-confort-choices', undefined, conseils);
    const revoir = h('button', 'vx-btn vx-confort-btn', 'Revoir les conseils', cc);
    const revu = h('span', 'vx-hint vx-conseils-ok', '', conseils);
    revu.setAttribute('role', 'status');
    revoir.addEventListener('click', () => { this.act.revoirConseils(); revu.textContent = CONSEILS_REVUS; this.status(CONSEILS_REVUS); });
    h('h3', undefined, 'Partie', this.menuPanel);
    this.menuPlanet = h('p', 'vx-hint', '', this.menuPanel);
    const row = h('div', 'vx-menu-row', undefined, this.menuPanel);
    const save = h('button', 'vx-btn', 'Sauvegarder maintenant', row);
    save.addEventListener('click', () => this.status(this.act.saveNow() ? 'Partie sauvegardée.' : 'Sauvegarde impossible dans ce navigateur : utilise Exporter.'));
    const ng = h('button', 'vx-btn vx-btn-danger', 'Nouvelle partie', row);
    ng.addEventListener('click', () => this.showStart(false));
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
    this.menuText.setAttribute('aria-label', 'Texte de sauvegarde à exporter ou à importer');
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
      if (!t) { this.status('Colle d’abord un texte de sauvegarde.'); return; }
      const err = this.act.importText(t);
      if (err) this.status(err); else { this.status('Partie importée.'); this.close(); }
    });
    h('h3', undefined, 'Garder ma progression', this.menuPanel);
    h('p', 'vx-hint', 'Pour changer d’appareil ou de navigateur : copie ta progression ici, puis colle-la là-bas. Elle réunit ta partie en cours, ta carrière, tes hauts faits, tes réglages et ton bestiaire.', this.menuPanel);
    this.progText = h('textarea', 'vx-text', undefined, this.menuPanel);
    this.progText.spellcheck = false;
    this.progText.placeholder = 'Ta progression apparaît ici après « Copier ma progression », ou colle-la ici.';
    this.progText.setAttribute('aria-label', 'Texte de progression à copier ou à coller');
    const pr = h('div', 'vx-menu-row', undefined, this.menuPanel);
    const pcopy = h('button', 'vx-btn', 'Copier ma progression', pr);
    pcopy.addEventListener('click', () => {
      this.progBox.hidden = true;
      let text = '';
      try { text = this.act.copierProgression(); } catch { text = ''; }
      if (!text) { this.status('Copie impossible : ta progression n’a pas pu être lue.'); return; }
      this.progText.value = text;
      const repli = (): void => {
        this.progText.focus(); this.progText.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        this.status(ok ? 'Progression copiée dans le presse-papiers.' : 'Texte sélectionné : copie-le avec Ctrl+C, puis colle-le sur l’autre appareil.');
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => this.status('Progression copiée dans le presse-papiers.'), repli);
        else repli();
      } catch { repli(); }
    });
    const pcolle = h('button', 'vx-btn', 'Coller une progression', pr);
    const verifier = (t: string): void => {
      const r = decoderProgression(t);
      if (!r.ok) { this.progBox.hidden = true; this.progEntrees = null; this.status(r.raison); return; }
      this.progEntrees = r.entrees;
      const n = Object.keys(r.entrees).length;
      this.progMsg.textContent = 'Remplacer toute ta progression actuelle (partie, carrière, hauts faits, réglages) par celle de ce texte (' + n + ' élément' + (n > 1 ? 's' : '') + ') ? Cette action est définitive, et la page se rechargera.';
      this.progBox.hidden = false;
      this.status('');
      this.progNon.focus();
    };
    pcolle.addEventListener('click', () => {
      const t = this.progText.value.trim();
      if (t) { verifier(t); return; }
      // zone vide : on tente le presse-papiers, sinon on invite à coller dans la zone
      const invite = (): void => { this.progText.focus(); this.status('Colle ta progression dans la zone ci-dessus, puis choisis de nouveau « Coller une progression ».'); };
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then((x) => { if (x && x.trim()) { this.progText.value = x; verifier(x); } else invite(); }, invite);
        } else invite();
      } catch { invite(); }
    });
    this.progBox = h('div', 'vx-confirm', undefined, this.menuPanel);
    this.progBox.hidden = true;
    this.progBox.setAttribute('role', 'alertdialog');
    this.progBox.setAttribute('aria-label', 'Confirmer le remplacement de la progression');
    this.progMsg = h('p', undefined, '', this.progBox);
    const pcr = h('div', 'vx-menu-row', undefined, this.progBox);
    const poui = h('button', 'vx-btn vx-btn-danger', 'Oui, remplacer ma progression', pcr);
    poui.addEventListener('click', () => {
      const e = this.progEntrees;
      if (!e) { this.progBox.hidden = true; return; }
      const err = this.act.appliquerProgression(e);
      if (err) { this.progBox.hidden = true; this.status(err); } else this.status('Progression importée. Rechargement...');
    });
    this.progNon = h('button', 'vx-btn', 'Annuler', pcr);
    this.progNon.addEventListener('click', () => { this.progBox.hidden = true; this.progEntrees = null; pcolle.focus(); });
    this.menuStatus = h('div', 'vx-menu-status', '', this.menuPanel);
    h('h3', 'vx-hide-narrow', 'Touches', this.menuPanel);
    const keys = h('dl', 'vx-keys vx-hide-narrow', undefined, this.menuPanel);
    for (const [k, v] of lignesAide()) { h('dt', undefined, k, keys); h('dd', undefined, v, keys); }

    // ---- défaite
    this.defeatPanel = h('div', 'vx-dialog vx-defeat', undefined, this.modal);
    h('div', 'vx-defeat-kicker', 'Défaite', this.defeatPanel);
    h('h2', undefined, 'Le cerveau-mère est détruit', this.defeatPanel);
    h('p', 'vx-hint', 'Les humains ont repris la colonie. L’infestation se dessèche.', this.defeatPanel);
    h('h3', 'vx-defeat-h', 'Ce qui s’est passé', this.defeatPanel);
    this.defeatCauses = h('ul', 'vx-defeat-causes', undefined, this.defeatPanel);
    this.defeatConseil = h('p', 'vx-hint vx-defeat-conseil', '', this.defeatPanel);
    const dr0 = h('div', 'vx-defeat-main', undefined, this.defeatPanel);
    this.defeatRetry = h('button', 'vx-btn vx-btn-swarm', 'Réessayer, même graine', dr0);
    this.defeatRetry.addEventListener('click', () => { const s = this.defeatSeed; this.close(true); const b = this.bacRetry; if (b) this.act.newBac(b.planete, b.stade, b.seed); else if (this.defiRetryDate) this.act.newDefi(this.defiRetryDate); else this.act.newGame(s.d, s.seed); });
    const dn0 = h('button', 'vx-btn', 'Nouvelle partie', dr0);
    dn0.addEventListener('click', () => { this.close(true); this.showStart(false); });
    this.defeatDefi = h('p', 'vx-record vx-new', '', this.defeatPanel);
    this.defeatDefi.hidden = true;
    this.defeatRecord = h('p', 'vx-record', '', this.defeatPanel);
    this.defeatChart = h('canvas', 'vx-chart', undefined, this.defeatPanel);
    this.defeatChart.width = 1040; this.defeatChart.height = 320;
    const lg = h('div', 'vx-chart-legend', undefined, this.defeatPanel);
    for (const [c, t] of [['#8fd14f', 'Biomasse en stock'], ['#ffb45c', 'Alerte des humains']] as const) { const e = h('span', undefined, undefined, lg); const d = h('i', 'vx-dot', undefined, e); d.style.background = c; h('span', undefined, t, e); }
    this.defeatStats = h('dl', 'vx-stats', undefined, this.defeatPanel);
    const dr = h('div', 'vx-menu-row', undefined, this.defeatPanel);
    this.defeatReload = h('button', 'vx-btn vx-btn-evo', 'Recharger la dernière sauvegarde', dr);
    this.defeatWave = h('button', 'vx-btn', 'Revenir au début de l’assaut précédent', dr);
    this.defeatWave.addEventListener('click', () => {
      if (this.act.loadWaveSave()) this.close(true);
      else this.toast('Aucun instantané d’assaut à recharger.', 'bad');
    });
    this.defeatReload.addEventListener('click', () => {
      if (this.act.loadLast()) this.close(true);
      else this.toast('Aucune sauvegarde à recharger.', 'bad');
    });
    this.defeatChart.setAttribute('role', 'img');
    this.defeatChart.setAttribute('aria-label', 'Graphique de la partie : biomasse en stock et alerte des humains au fil du temps');
    // fenêtres : rôle dialog modal et nom donné par leur titre
    for (const d of Array.from(this.modal.children) as HTMLElement[]) if (d.classList.contains('vx-dialog')) marquerDialogue(d);
  }

  private newsEntry(parent: HTMLElement, n: Nouveaute, latest: boolean): void {
    const card = h('section', 'vx-card vx-news-entry' + (latest ? ' vx-news-latest' : ''), undefined, parent);
    const top = h('div', 'vx-news-top', undefined, card);
    h('span', 'vx-card-name', n.titre, top);
    h('small', 'vx-news-date', dateFr(n.date), top);
    const ul = h('ul', 'vx-news-list', undefined, card);
    for (const p of n.points) h('li', undefined, p, ul);
  }

  /** Liste des hauts faits : débloqués en clair avec leur date, les autres grisés. */
  private renderHautsFaits(): void {
    const mem = lireMemoire();
    this.hfBody.textContent = '';
    const n = HAUTS_FAITS.filter((f) => mem[f.id]).length;
    h('p', 'vx-hf-count', n + ' sur ' + HAUTS_FAITS.length, this.hfBody);
    for (const f of HAUTS_FAITS) {
      const date = mem[f.id];
      const card = h('section', 'vx-card vx-hf-item' + (date ? ' vx-hf-on' : ' vx-hf-off'), undefined, this.hfBody);
      const top = h('div', 'vx-hf-top', undefined, card);
      h('span', 'vx-hf-icone', iconeHautFait(f.id), top).setAttribute('aria-hidden', 'true');
      h('span', 'vx-card-name', f.nom, top);
      if (date) h('small', 'vx-news-date', dateFr(date), top);
      h('p', 'vx-hint', f.description, card);
      // progression chiffrée tant que le haut fait n'est pas débloqué (état de la partie en cours)
      if (!date && f.progres && this.lastState && this.lastState.bac === undefined) {
        let pr: { val: number; max: number } | null = null;
        try { pr = f.progres(this.lastState); } catch { pr = null; }
        if (pr) {
          const bar = h('div', 'vx-hf-bar', undefined, card);
          bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuenow', String(pr.val)); bar.setAttribute('aria-valuemax', String(pr.max));
          h('i', undefined, undefined, bar).style.width = Math.round((100 * pr.val) / pr.max) + '%';
          h('small', 'vx-hf-num', pr.val + ' / ' + pr.max, card);
        }
      }
    }
  }

  private refreshNewsDots(): void {
    const fresh = nouveauAVoir();
    for (const d of this.newsDots) d.hidden = !fresh;
  }

  private hideNewsPop(): void { this.newsPop.hidden = true; this.newsPopShown = true; }

  /** Fenêtre non bloquante à la première partie après une mise à jour : jamais pendant un assaut ni un écran plein. */
  private maybeNewsPop(state: GameState): void {
    if (this.newsPopShown || !nouveauAVoir() || !NOUVEAUTES.length) return;
    if (this.open !== 'aucun' || this.introEl || state.gameOver || state.waves.phase === 'assaut') return;
    // jamais dans les 60 s qui précèdent un assaut
    if (state.waves.timer < NEWS_BEFORE_ASSAULT_S * TPS) return;
    this.newsPopShown = true;
    const pop = this.newsPop;
    pop.textContent = '';
    const n = NOUVEAUTES[0];
    h('div', 'vx-news-pop-title', 'Nouveautés : ' + n.titre, pop);
    const ul = h('ul', 'vx-news-list', undefined, pop);
    for (const p of n.points) h('li', undefined, p, ul);
    h('p', 'vx-hint vx-news-pause', 'Le jeu est en pause.', pop);
    const row = h('div', 'vx-menu-row vx-news-pop-row', undefined, pop);
    const ok = h('button', 'vx-btn vx-news-ok', 'Compris', row);
    ok.addEventListener('click', () => { marquerVue(); this.newsPop.hidden = true; this.refreshNewsDots(); });
    const all = h('button', 'vx-btn', 'Tout voir', row);
    all.addEventListener('click', () => { this.newsPop.hidden = true; this.toggle('nouveautes'); });
    pop.hidden = false;
    // le focus va sur « Compris » : Entrée ou Espace la referment, Échap aussi
    ok.focus({ preventScroll: true });
  }

  private status(t: string): void { this.menuStatus.textContent = t; }

  // ------------------------------------------------------------ panneaux
  toggle(which: PanelId): void {
    if (this.open === 'defaite') return;
    if (this.open === which) { this.close(); return; }
    if (this.open === 'accueil' && this.firstStart) return;
    // une fenêtre ouverte depuis le Menu y revient à la fermeture (Échap compris), le focus sur le bouton qui l'a ouverte
    this.depuisMenu = this.open === 'menu' && FENETRES_DU_MENU.includes(which) ? this.boutonDuMenu(which) : null;
    this.open = which;
    this.act.closeInspect();
    if (which === 'domination') this.domPanel.opened();
    if (which === 'nouveautes') { this.hideNewsPop(); marquerVue(); this.refreshNewsDots(); }
    if (which === 'hautsfaits') this.renderHautsFaits();
    if (which === 'journal') { this.renderJournal(); this.journal.markRead(); this.refreshBell(1); }
    if (which === 'codex' && !this.codexBuilt) {
      this.codexBuilt = true;
      try { this.codexRecherche = buildCodex(this.codexNav, this.codexBody, (c) => this.act.epargner(c)); if (this.lastState) this.refreshCodexEpargne(this.lastState); } catch (e) { console.error(e); h('p', 'vx-hint', 'Le codex n’a pas pu être généré.', this.codexBody); }
    }
    this.prodCountKey = '';
    if (which === 'organes' && this.lastState) this.trouver.update(this.lastState);
    this.confirmBox.hidden = true; this.progBox.hidden = true; this.progEntrees = null;
    this.status('');
    this.applyOpen();
  }

  /** Petit écran : les panneaux y sont en plein écran et cachent le jeu. */
  private small(): boolean { return this.root.clientWidth <= 720 || this.root.clientHeight <= 520; }

  /** Vrai derrière une fenêtre modale (accueil, menu, codex, Nouveautés ou sa fenêtre du premier lancement, hauts faits, fin de défi, défaite) : les raccourcis du jeu n'y agissent pas. */
  modaleOuverte(): boolean {
    // la fenêtre Nouveautés du premier lancement met aussi le jeu en pause : ses touches n'y agissent pas
    if (!this.newsPop.hidden) return true;
    const o = this.open;
    return o === 'menu' || o === 'codex' || o === 'nouveautes' || o === 'hautsfaits' || o === 'defifin' || o === 'accueil' || o === 'defaite';
  }

  /** Vrai quand l'interface cache le jeu ou demande de lire : la simulation attend. */
  blocking(): boolean {
    if (this.introEl) return true;
    // la fenêtre Nouveautés (non bloquante avant) arrête le jeu tant qu'elle est affichée
    if (!this.newsPop.hidden) return true;
    const o = this.open;
    if (o === 'menu' || o === 'codex' || o === 'nouveautes' || o === 'hautsfaits' || o === 'defifin' || o === 'accueil' || o === 'defaite') return true;
    return o !== 'aucun' && this.small();
  }

  /** Écran de départ : choix de la difficulté. first : aucun retour possible (tout premier lancement). */
  showStart(first: boolean, current?: Difficulty, resume?: string): void {
    this.firstStart = first;
    if (first) { marquerVue(); this.hideNewsPop(); this.refreshNewsDots(); }
    this.startScreen.show(first, current, resume);
    this.open = 'accueil';
    this.applyOpen();
  }

  /**
   * Fondu d'essaimage : l'écran se couvre, `mid` fait le changement de planète et renvoie
   * le titre d'arrivée, puis l'écran se découvre.
   */
  transition(text: string, mid: () => string): void {
    const el = this.warpEl;
    el.textContent = '';
    const t1 = h('div', 'vx-warp-text', text, el);
    el.classList.add('vx-show');
    window.setTimeout(() => {
      let title = '';
      try { title = mid(); } catch (e) { console.error(e); }
      t1.textContent = title;
      t1.classList.add('vx-big');
      window.setTimeout(() => el.classList.remove('vx-show'), 1900);
    }, 1500);
  }

  /** Indicateur discret « Sauvegardé » : un fondu bref, sans message ni son. */
  flashSaved(): void {
    if (document.hidden) return;
    this.savedEl.classList.add('vx-show');
    window.clearTimeout(this.savedTimer);
    this.savedTimer = window.setTimeout(() => this.savedEl.classList.remove('vx-show'), 1400);
  }

  /** Ferme le panneau ouvert. Renvoie vrai si quelque chose était ouvert. */
  close(force = false): boolean {
    if (this.open === 'aucun') {
      // la fenêtre Nouveautés du premier lancement se ferme avec Échap, comme avec « Compris »
      if (this.newsPop.hidden) return false;
      marquerVue(); this.newsPop.hidden = true; this.refreshNewsDots();
      return true;
    }
    if (this.backToStart && this.open !== 'accueil' && !force) { this.backToStart = false; this.open = 'accueil'; this.applyOpen(); return true; }
    this.backToStart = false;
    if (this.depuisMenu && !force && FENETRES_DU_MENU.includes(this.open)) {
      const b = this.depuisMenu; this.depuisMenu = null;
      this.open = 'menu'; this.applyOpen();
      if (b.isConnected) b.focus({ preventScroll: true });
      return true;
    }
    this.depuisMenu = null;
    if (this.open === 'accueil' && this.firstStart && !force) return false;
    if (this.open === 'defaite' && !force) return false;
    this.open = 'aucun';
    this.applyOpen();
    return true;
  }

  private applyOpen(): void {
    const want = this.open !== 'aucun';
    window.clearTimeout(this.modalTimer);
    const still = !want && this.modal.classList.contains('vx-open') && !this.reduceMotion();
    if (want) { this.modal.classList.remove('vx-closing'); this.modal.classList.add('vx-open'); }
    else if (still) {
      // fermeture en 120 ms : le panneau reste affiché le temps du fondu
      this.modal.classList.add('vx-closing');
      this.modalTimer = window.setTimeout(() => { this.modal.classList.remove('vx-open', 'vx-closing'); this.hidePanels(); }, 120);
    } else { this.modal.classList.remove('vx-open', 'vx-closing'); }
    if (!still) this.hidePanels();
    setClass(this.domBtn, 'vx-on', this.open === 'domination');
    setClass(this.evoBtn, 'vx-on', this.open === 'evolution');
    setClass(this.prodBtn, 'vx-on', this.open === 'production');
    setClass(this.codexBtn, 'vx-on', this.open === 'codex');
    this.gererFocus();
  }

  /** La fenêtre actuellement ouverte, ou null. */
  private fenetreOuverte(): HTMLElement | null {
    switch (this.open) {
      case 'evolution': return this.evoPanel;
      case 'menu': return this.menuPanel;
      case 'defaite': return this.defeatPanel;
      case 'production': return this.prodPanel;
      case 'domination': return this.domPanel.el;
      case 'accueil': return this.startScreen.el;
      case 'codex': return this.codexPanel;
      case 'nouveautes': return this.newsPanel;
      case 'hautsfaits': return this.hfPanel;
      case 'defifin': return this.dfPanel;
      case 'journal': return this.journalPanel;
      case 'organes': return this.organesPanel;
      default: return null;
    }
  }

  /** Focus au clavier : entre dans la fenêtre à l'ouverture, revient à l'élément d'origine à la fermeture. */
  /** Le bouton du Menu qui ouvre cette fenêtre. */
  private boutonDuMenu(which: PanelId): HTMLElement | null {
    const i = FENETRES_DU_MENU.indexOf(which);
    return this.menuPanel.querySelectorAll<HTMLElement>('.vx-menu-nav > button')[i] ?? null;
  }

  private gererFocus(): void {
    const el = this.fenetreOuverte();
    if (!el) { this.dernierPanneau = null; this.garde.sortir(); return; }
    const changement = el !== this.dernierPanneau;
    this.dernierPanneau = el;
    this.garde.entrer(el, changement);
  }

  private reduceMotion(): boolean {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
  }

  private hidePanels(): void {
    this.codexPos = -1; if (this.codexRetour) this.codexRetour.hidden = true;
    this.evoPanel.hidden = this.open !== 'evolution';
    this.menuPanel.hidden = this.open !== 'menu';
    if (this.open === 'menu') majConfort();
    this.defeatPanel.hidden = this.open !== 'defaite';
    this.prodPanel.hidden = this.open !== 'production';
    this.domPanel.el.hidden = this.open !== 'domination';
    this.startScreen.el.hidden = this.open !== 'accueil';
    // le fond animé ne tourne que sur l'écran titre : aucun coût en jeu
    if (this.open === 'accueil') { if (!this.fondTitre.actif) this.fondTitre.demarrer(); } else if (this.fondTitre.actif) this.fondTitre.arreter();
    this.codexPanel.hidden = this.open !== 'codex';
    this.newsPanel.hidden = this.open !== 'nouveautes';
    this.hfPanel.hidden = this.open !== 'hautsfaits';
    this.dfPanel.hidden = this.open !== 'defifin';
    this.journalPanel.hidden = this.open !== 'journal';
    this.organesPanel.hidden = this.open !== 'organes';
  }

  showDefeat(state: GameState, defi: ResultatDefi | null = null): void {
    this.open = 'defaite';
    this.defiRetryDate = state.defi ? state.defi.date : '';
    this.bacRetry = state.bac ? { planete: state.planet || 1, stade: state.bac.depart ?? 1, seed: state.seed } : null;
    this.defeatDefi.hidden = !defi;
    if (defi) this.defeatDefi.textContent = 'Défi du ' + defi.date + ' (' + defi.modNom + ') : ' + nombreEspaces(defi.score.total) + ' points' + (defi.record ? ', meilleur score du jour.' : '.');
    this.defeatStats.textContent = '';
    this.defeatSeed = { d: state.difficulty, seed: state.seed };
    this.defeatCauses.textContent = '';
    try { for (const c of causesDefaite(state)) h('li', undefined, c, this.defeatCauses); } catch { /* sans cause */ }
    try { this.defeatConseil.textContent = 'Conseil : ' + conseilDefaite(state); } catch { this.defeatConseil.textContent = ''; }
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
    // sans instantané valide pour la partie courante, le bouton disparaît
    this.defeatWave.disabled = !this.act.hasWaveSave();
    this.defeatWave.hidden = this.defeatWave.disabled;
    this.drawChart(state);
    this.updateRecord(state);
    this.applyOpen();
  }

  /** Graphique de la partie : biomasse et alerte au fil du temps, chacune à sa propre échelle. */
  private drawChart(state: GameState): void {
    const c = this.defeatChart, g = c.getContext('2d');
    const d = History.data(state);
    const lg = c.nextElementSibling as HTMLElement | null;
    if (lg) lg.hidden = d.length / 3 < 3;
    if (!g) return;
    const W = c.width, H = c.height, n = d.length / 3;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#0e080e'; g.fillRect(0, 0, W, H);
    c.hidden = n < 3;
    if (n < 3) return;
    const t0 = d[0], t1 = d[d.length - 3];
    const px = (t: number): number => 46 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 62);
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { const y = 20 + (i / 4) * (H - 62); g.beginPath(); g.moveTo(46, y); g.lineTo(W - 16, y); g.stroke(); }
    g.fillStyle = '#806c7a'; g.font = '600 22px Figtree, system-ui, sans-serif'; g.textBaseline = 'top';
    g.textAlign = 'left'; g.fillText(fmtTime(t0), 46, H - 34);
    g.textAlign = 'right'; g.fillText(fmtTime(t1), W - 16, H - 34);
    g.textAlign = 'center'; g.fillText('temps de jeu', W / 2, H - 34);
    const line = (off: number, col: string): void => {
      let max = 1;
      for (let i = 0; i < n; i++) max = Math.max(max, d[i * 3 + off]);
      g.strokeStyle = col; g.lineWidth = 5; g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i < n; i++) { const X = px(d[i * 3]), Y = 20 + (1 - d[i * 3 + off] / max) * (H - 62); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
      g.stroke();
      g.fillStyle = col; g.textAlign = off === 1 ? 'left' : 'right'; g.textBaseline = 'top';
      g.fillText('max ' + fmt(max), off === 1 ? 52 : W - 22, 24);
    };
    line(1, '#8fd14f');
    line(2, '#ffb45c');
  }

  /** Record personnel : le plus grand nombre d'assauts survécus, gardé dans le navigateur. */
  private updateRecord(state: GameState): void {
    // bac à sable : le record personnel ne compte pas (ni lu, ni écrit)
    if (state.bac !== undefined) { this.defeatRecord.textContent = ''; this.defeatRecord.classList.remove('vx-new'); return; }
    const waves = Math.max(0, state.waves.number - 1);
    const planet = (state as { planet?: number }).planet || 1;
    const score = (planet - 1) * 1000 + waves;
    let best = { score: 0, waves: 0, planet: 1 };
    try { const r = JSON.parse(window.localStorage.getItem('voracine.record') || 'null'); if (r && typeof r.score === 'number' && Number.isFinite(r.score) && typeof r.waves === 'number' && Number.isFinite(r.waves) && typeof r.planet === 'number' && Number.isFinite(r.planet)) best = r; } catch { /* rien */ }
    if (waves <= 0 && planet <= 1 && best.score <= 0) { this.defeatRecord.textContent = ''; this.defeatRecord.classList.remove('vx-new'); return; }
    if (score > best.score) {
      this.defeatRecord.textContent = 'Nouveau record personnel : ' + waves + (waves > 1 ? ' assauts survécus' : ' assaut survécu') + (planet > 1 ? ' sur la planète ' + planet : '') + '.';
      this.defeatRecord.classList.add('vx-new');
      try { window.localStorage.setItem('voracine.record', JSON.stringify({ score, waves, planet })); } catch { /* rien */ }
    } else {
      this.defeatRecord.textContent = best.score > 0 ? 'Record personnel : ' + best.waves + (best.waves > 1 ? ' assauts survécus' : ' assaut survécu') + (best.planet > 1 ? ' sur la planète ' + best.planet : '') + '.' : '';
      this.defeatRecord.classList.remove('vx-new');
    }
  }

  resetGame(): void {
    this.seen.clear();
    this.objKey = '';
    this.objective = null;
    this.toasts.textContent = '';
    this.lastToast.clear();
    this.router.reset();
    this.journal.clear();
    this.deferred.clear(); window.clearTimeout(this.drainTimer);
    this.reporte.clear(); this.enAssaut = false; this.bannerAt = -Infinity;
    this.clearSay();
    this.refreshBell(0);
    if (this.open === 'journal') this.renderJournal();
    this.flashRef.clear();
    this.meter.reset();
    this.history.reset();
    this.net = 0;
    this.famineKey = '';
    this.famineEl.hidden = true;
    this.bannerEl.classList.remove('vx-show');
    this.setError('');
    if (this.open === 'defaite') this.close(true);
  }

  setError(msg: string): void {
    this.errorEl.textContent = msg;
    setClass(this.errorEl, 'vx-show', !!msg);
  }

  // ------------------------------------------------------------ messages
  /**
   * Un message. Le niveau se déduit du groupe (messages.ts) : les réponses à un geste vont sur la ligne d'outil,
   * les pertes au journal seul, les bonnes nouvelles en notification si le budget le permet.
   * journalText : texte plus long gardé au journal à la place du texte court affiché.
   */
  toast(text: string, kind: Kind = 'info', goto?: { x: number; y: number }, group?: string, short = false, level?: Level, journalText?: string, action?: ToastAction): void {
    const now = performance.now();
    const lv = level || levelOf(group, kind);
    if (kind === 'bad') { this.badAt = now; this.flashLacking(text); }
    if (lv === 'geste') { this.say(text, kind, group); return; }
    const before = this.journal.unreadImportant();
    this.journal.add({ text: journalText || text, level: lv, kind, group, goto, tick: this.lastState ? this.lastState.tick : 0, scope: this.journalScope() }, now);
    this.refreshBell(before);
    if (this.open === 'journal') this.renderJournal();
    const fam = familleGroupe(group);
    // doublon : « Boss en jeu » juste après la bannière qui dit déjà « le boss avance » (avec le même « Voir ») reste au journal
    if (group === 'boss' && kind === 'bad' && now - this.bannerAt < 1500) return;
    // texte long : sa première phrase à l'écran, le texte entier au journal (une notification à bouton garde son texte)
    const aff = action ? text : abregeToast(text).court;
    const route = this.router.decide(lv, group, now, {
      phone: this.toastPhone(), banner: this.bannerEl.classList.contains('vx-show'), visible: this.liveToasts().length,
      assaut: this.enAssaut, max: this.toastMax(),
      live: (g) => { const l = this.lastToast.get(g); return !!l && l.el.isConnected && !l.el.classList.contains('vx-out'); },
      mode: getPref('messages'),
      youngestAge: this.liveToasts().length ? now - this.lastShownAt : Infinity,
    });
    if (route.to === 'journal') return;
    if (route.to === 'calme') {
      // en plein assaut : rien d'urgent à l'écran, le message attend le calme (une seule fois par famille, le plus récent)
      this.reporte.push({ text: aff, kind, goto, group, short, action }, fam || 'sans-groupe', action ? PRIO_ACTION : prioriteFile(group), now);
      return;
    }
    if (route.to === 'defer') {
      if (group && !estPatient(group)) this.deferred.dropGroup(group);
      this.deferred.push({ text: aff, kind, goto, group, short, action }, group, prioriteFile(group), now);
      this.drain();
      return;
    }
    if (route.merge) {
      const last = fam ? this.lastToast.get(fam) : undefined;
      if (last) {
        const el = last.el as ToastEl;
        // le NOUVEAU texte s'affiche, avec le compteur, sans relancer l'animation d'entrée ni prolonger la durée
        (el.querySelector('.vx-toast-text') as HTMLElement).textContent = aff + ' (x' + route.n + ')';
        el.title = aff;
        if (goto) el._goto = goto;
        this.scheduleToast(el, Math.max(400, Math.min(messageLife(aff.length), last.firstAt + LIFE_MAX_MS - now)));
        return;
      }
    }
    this.showToast(aff, kind, goto, group, short, action);
  }

  /** Vrai si la notification de ce groupe est à l'écran en ce moment (et non perdue ou encore en file). */
  toastAffichee(group: string): boolean { const l = this.lastToast.get(familleGroupe(group) as string); return !!l && l.el.isConnected && !l.el.classList.contains('vx-out'); }

  /**
   * Les notifications (et la bannière) ne couvrent jamais le cerveau.
   * Portrait : si leur place du moment mord sur lui, elles passent de l'autre côté de l'écran (haut ou bas) quand la place y est meilleure.
   * Paysage téléphone : elles essaient quelques places (à droite en haut, à gauche, en bas, à droite en bas) et gardent la première
   * qui ne mord ni sur le cerveau ni sur la colonne d'outils, les boutons de droite ou la barre du boss ; sinon la moins mauvaise.
   * Sans notification à l'écran, rien à faire.
   */
  private placerMsgs(): void {
    if (!this.act.brainEcran) return;
    const portrait = window.innerWidth <= 560 && window.innerHeight > 520;
    const paysage = window.innerHeight <= 520 && window.innerWidth > 560;
    if (!portrait && !paysage) return;
    const els = this.liveToasts().filter((e) => e.offsetWidth > 0);
    if (this.bannerEl.classList.contains('vx-show')) els.push(this.bannerEl);
    if (!els.length) return;
    const b = this.act.brainEcran();
    if (!b) return;
    const mord = (): number => {
      let m = 0;
      for (const e of els) {
        const r = e.getBoundingClientRect();
        const dx = Math.max(r.left - b.x, 0, b.x - r.right), dy = Math.max(r.top - b.y, 0, b.y - r.bottom);
        m = Math.max(m, b.r - Math.hypot(dx, dy));
      }
      return m;
    };
    if (portrait) {
      const avant = mord();
      if (avant <= 2) return;
      this.msgs.classList.toggle('vx-msgs-inverse');
      if (mord() >= avant) this.msgs.classList.toggle('vx-msgs-inverse');
      return;
    }
    // paysage : ce qu'il ne faut pas recouvrir (colonne d'outils et sa poignée, boutons de droite, barre du boss, bandeau d'outil, fiches)
    const obst: DOMRect[] = [];
    for (const e of Array.from(this.root.querySelectorAll<HTMLElement>('.vx-toolbar, .vx-replie-btn, .vx-rapide, .vx-corner, .vx-mode, .vx-undo, .vx-fo, .vx-tune, .vx-boss'))) {
      if (e.hidden || this.msgs.contains(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden') obst.push(r);
    }
    // les places du haut commencent sous la rangée des pastilles (et la barre du boss)
    const bas = Math.max(0, ...Array.from(this.root.querySelectorAll<HTMLElement>('.vx-top, .vx-side, .vx-boss')).map((e) => (e.hidden ? 0 : e.getBoundingClientRect().bottom)));
    if (bas > 0) this.root.style.setProperty('--msgtop', Math.round(bas + 4) + 'px');
    const cout = (): number => {
      let c = Math.max(0, mord() - 2) * 50;
      for (const e of els) {
        const r = e.getBoundingClientRect();
        for (const o of obst) {
          const w = Math.min(r.right, o.right) - Math.max(r.left, o.left), h = Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top);
          if (w > 2 && h > 2) c += 10000 + w * h;
        }
      }
      return c;
    };
    // à gauche et à droite du cerveau, les notifications se resserrent (150 px au moins) plutôt que de mordre sur lui
    const largeur = (k: string): number => {
      const libre = k === 'vx-mp-d' ? window.innerWidth - 58 - (b.x + b.r + 4) : b.x - b.r - 4 - (k === 'vx-mp-g' ? 176 : 134);
      return Math.max(150, Math.min(230, Math.floor(libre)));
    };
    const place = (k: string): void => {
      for (const c of PLACES_MSGS) if (c) this.msgs.classList.toggle(c, c === k);
      if (k && k !== 'vx-mp-b') this.msgs.style.setProperty('--msgw', largeur(k) + 'px');
    };
    const actuel = PLACES_MSGS.find((c) => c && this.msgs.classList.contains(c)) || '';
    place(actuel);
    let meilleur = actuel, mc = cout();
    if (mc <= 0) return;
    for (const k of PLACES_MSGS) {
      if (k === actuel) continue;
      place(k);
      const c = cout();
      if (c < mc) { mc = c; meilleur = k; if (c <= 0) break; }
    }
    place(meilleur);
  }

  /**
   * Passage assaut / calme : au retour du calme, les messages reportés pendant l'assaut (capture, adaptation, conseil...)
   * passent par la file, un à la fois, au plus CALME_MONTRES_MAX ; le reste est déjà au journal.
   */
  private suivreAssaut(state: GameState): void {
    const as = state.waves.phase === 'assaut' && !state.gameOver;
    if (as === this.enAssaut) return;
    this.enAssaut = as;
    if (as) return;
    const now = performance.now();
    for (const m of this.reporte.vider(now)) this.deferred.push(m, m.group, m.action ? PRIO_ACTION : prioriteFile(m.group), now);
    this.drain();
  }

  private liveToasts(): HTMLElement[] { return Array.from(this.toasts.children).filter((c) => !c.classList.contains('vx-out')) as HTMLElement[]; }

  private showToast(text: string, kind: Kind, goto: { x: number; y: number } | undefined, group: string | undefined, short: boolean, action?: ToastAction): void {
    const now = performance.now();
    const el = h('div', 'vx-toast vx-toast-' + kind + (short ? ' vx-toast-short' : '')) as ToastEl;
    h('span', 'vx-toast-text', text, el);
    el.title = text;
    // un bouton d'action « Voir » fait déjà le même geste : pas de second « Voir » qui mange la place du texte
    if (goto && !(action && action.label === 'Voir')) {
      el._goto = goto;
      el.classList.add('vx-toast-go');
      const link = h('span', 'vx-toast-link', 'Voir', el);
      link.addEventListener('click', (e) => { e.stopPropagation(); if (el._goto) this.act.goto(el._goto.x, el._goto.y); });
    }
    if (action) {
      // bouton d'action (par exemple « Passer en Auto ») : un seul geste, la notification se retire ensuite
      const btn = h('button', 'vx-toast-link vx-toast-btn', action.label, el) as HTMLButtonElement;
      btn.type = 'button';
      btn.addEventListener('click', (e) => { e.stopPropagation(); window.clearTimeout(el._t1); window.clearTimeout(el._t2); el.remove(); action.run(); });
    }
    // un toucher ailleurs que sur « Voir » ouvre le journal
    el.addEventListener('click', () => this.toggle('journal'));
    this.toasts.appendChild(el);
    const max = this.toastMax();
    for (let l = this.liveToasts(); l.length > max; l = this.liveToasts()) l[0].remove();
    this.lastShownAt = now;
    const fam = familleGroupe(group);
    if (fam) { this.lastToast.set(fam, { el, firstAt: now }); this.router.noteShown(fam, now); }
    this.scheduleToast(el, action ? Math.max(LIFE_MAX_MS, 15000) : messageLife(text.length));
    this.placerMsgs();
    window.requestAnimationFrame(() => this.placerMsgs());
  }

  /** Téléphone : largeur sous 900 px ou hauteur sous 520 px. */
  private toastPhone(): boolean { return !(this.root.clientWidth >= 900 && this.root.clientHeight > 520); }

  /** Nombre de notifications visibles en même temps. */
  private toastMax(): number { return this.toastPhone() ? TOAST_MAX_PHONE : this.enAssaut ? TOAST_MAX_ASSAUT : TOAST_MAX_DESKTOP; }

  private scheduleToast(el: ToastEl, life: number): void {
    window.clearTimeout(el._t1); window.clearTimeout(el._t2);
    el.classList.remove('vx-out');
    el._t1 = window.setTimeout(() => el.classList.add('vx-out'), life);
    el._t2 = window.setTimeout(() => el.remove(), life + 400);
  }

  private journalScope(): string {
    const w = this.lastState ? this.lastState.waves : null;
    return w ? (w.phase === 'assaut' ? 'A' : 'C') + w.number : '';
  }

  // ------------------------------------------------------------ ligne d'outil
  /** Message de geste (refus, confirmation, départ choisi) : sur la ligne d'outil, là où se trouvent le doigt et les yeux. */
  say(text: string, kind: Kind = 'info', group?: string): void {
    this.sayText = text; this.sayKind = kind; this.sayGroup = group || '';
    window.clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => this.clearSay(), messageLife(text.length));
    this.placeSay(true);
  }

  private clearSay(): void {
    window.clearTimeout(this.sayTimer);
    this.sayText = ''; this.sayGroup = '';
    this.sayEl.classList.remove('vx-show');
    this.sayMsg.hidden = true;
    this.sayMsg.textContent = '';
  }

  /** Place le message dans le bandeau d'outil s'il est affiché, sinon sur une ligne seule au même endroit. */
  private placeSay(restart = false): void {
    if (!this.sayText) return;
    const inMode = this.modeEl.classList.contains('vx-show') && this.open === 'aucun';
    const on = inMode ? this.sayMsg : this.sayEl;
    const off = inMode ? this.sayEl : this.sayMsg;
    if (off === this.sayEl) this.sayEl.classList.remove('vx-show'); else { this.sayMsg.hidden = true; this.sayMsg.textContent = ''; }
    if (on.textContent !== this.sayText) on.textContent = this.sayText;
    on.classList.toggle('vx-bad', this.sayKind === 'bad');
    if (on === this.sayEl) {
      if (restart || !on.classList.contains('vx-show')) { on.classList.remove('vx-show'); void on.offsetWidth; }
      on.classList.add('vx-show');
    } else this.sayMsg.hidden = false;
  }

  /** Pastille Soucis : recalculée une fois par seconde de jeu, le DOM change seulement si le texte change. */
  private updateSoucis(state: GameState): void {
    const t = Math.floor(state.tick / 30);
    if (t === this.soucisTick) return;
    this.soucisTick = t;
    let txt = '', n = 0;
    if (!state.gameOver) { const s = soucis(state); txt = soucisTexte(s); n = s.total; }
    if (txt === this.soucisKey) return;
    this.soucisKey = txt;
    this.soucisBtn.hidden = n === 0;
    setText(this.soucisNum, String(n));
    this.soucisBtn.title = txt;
    this.soucisBtn.setAttribute('aria-label', txt);
  }

  /**
   * Pastille Épargne : une ligne « Épargne : Serpent céleste 34 % », puis une barre par matière du prix, le temps restant
   * au rythme mesuré sur les 90 dernières secondes de jeu, « Annuler » et, quand tout est réuni, « Lancer ».
   * Le DOM ne change que si le texte change ; le bouton « Épargner » du bandeau d'outil suit l'organe en main.
   */
  private updateEpargne(state: GameState): void {
    const t = Math.floor(state.tick / 15);
    // bandeau d'outil : « Épargner » seulement devant un organe trop cher, quand la cible est valable
    const mt = this.modeTool && this.modeTool.organ ? this.modeTool.organ : null;
    let bc: CibleEpargne | null = null;
    if (mt !== null && !state.gameOver && nonPayable(state, mt)) {
      const c = cibleOrgane(mt);
      if (c !== null && !estCible(state, c) && raisonRefus(state, c) === null) bc = c;
    }
    if ((bc === null) !== (this.modeEpargneCible === null) || (bc !== null && this.modeEpargneCible !== null && bc.id !== this.modeEpargneCible.id)) {
      this.modeEpargneCible = bc;
      this.modeEpargne.hidden = bc === null;
      if (bc !== null) this.modeEpargne.title = 'Épargner pour : ' + ORGANS[mt as OrganId].name + '. La colonie garde de côté ce qu’il faut ; défense et réparations continuent.';
    }
    if (t === this.epTick) return;
    this.epTick = t;
    const v = state.gameOver ? null : vueEpargne(state);
    if (v === null) {
      if (!this.epRoot.hidden) { this.epRoot.hidden = true; this.epRoot.classList.remove('vx-unfolded'); }
      this.epHist.length = 0; this.epKey = ''; this.epRowKey = ''; this.epReunieVue = false;
      this.refreshCodexEpargne(state);
      return;
    }
    noterStock(this.epHist, state, v.lignes.map((l) => l.item));
    const rowKey = v.id + ':' + v.lignes.map((l) => l.item).join(',');
    if (rowKey !== this.epRowKey) {
      this.epRowKey = rowKey;
      this.epRows.textContent = '';
      this.epRowEls.clear();
      for (const l of v.lignes) {
        const row = h('div', 'vx-ep-row', undefined, this.epRows);
        const name = h('span', 'vx-ep-name', undefined, row);
        colorDot(h('i', 'vx-dot', undefined, name), l.item);
        h('span', undefined, ITEMS[l.item].name, name);
        const bar = h('span', 'vx-ep-bar', undefined, row);
        const fill = h('i', undefined, undefined, bar);
        const txt = h('b', 'vx-ep-num', '', row);
        this.epRowEls.set(l.item, { fill, txt });
      }
    }
    const est = texteEstimation(v, this.epHist);
    const key = texteEpargne(v) + '|' + est + '|' + v.lignes.map((l) => Math.floor(l.have)).join(',') + '|' + (v.lance ? 'l' : '');
    if (key === this.epKey) return;
    this.epKey = key;
    this.epRoot.hidden = false;
    setText(this.epTitle, texteEpargne(v));
    this.epMiniFill.style.width = pourcent(v) + '%';
    for (const l of v.lignes) {
      const r = this.epRowEls.get(l.item);
      if (!r) continue;
      r.fill.style.width = Math.round(l.part * 100) + '%';
      setClass(r.fill.parentElement as HTMLElement, 'vx-ep-full', l.have >= l.need);
      setText(r.txt, fmt(l.have) + ' / ' + fmt(l.need));
    }
    setText(this.epEst, est);
    this.epGo.hidden = !v.reunie;
    setText(this.epGo, libelleLancer(v));
    setClass(this.epRoot, 'vx-ep-ok', v.reunie);
    this.epRoot.title = texteEpargne(v) + '. ' + est;
    // tout vient d'être réuni : la pastille s'ouvre d'elle-même, une seule fois
    if (v.reunie && !this.epReunieVue) { this.epReunieVue = true; this.epRoot.classList.add('vx-unfolded'); }
    if (!v.reunie) this.epReunieVue = false;
    this.refreshCodexEpargne(state);
  }

  /** Les boutons « Épargner » du Codex disent « Épargne en cours » pour la cible choisie. */
  private refreshCodexEpargne(state: GameState): void {
    if (!this.codexBuilt) return;
    const e = state.epargne;
    for (const b of Array.from(this.codexBody.querySelectorAll('button[data-epargne]')) as HTMLButtonElement[]) {
      const on = e !== undefined && b.dataset.epargne === e.kind + ':' + e.id;
      setText(b, on ? 'Épargne en cours' : 'Épargner');
      setClass(b, 'vx-on', on);
      b.disabled = on;
    }
  }

  /** Pastilles Pulsion et Adaptation : une fois par seconde de jeu, le DOM change seulement si le texte change. */
  private updateMilieu(state: GameState): void {
    const t = Math.floor(state.tick / 30);
    if (t === this.pulsTick) return;
    this.pulsTick = t;
    const v = state.gameOver ? null : pulsionVue(state);
    const key = v ? v.court : '';
    if (key !== this.pulsKey) {
      this.pulsKey = key;
      this.pulsBtn.hidden = !v;
      if (v) {
        // portrait très étroit : « Puls. » plutôt que rien, un chiffre seul ne disait pas ce qu'il compte
        const narrow = window.innerWidth < 360;
        setText(this.pulsTxt, narrow ? v.court.replace(/^Pulsion /, 'Puls. ') : v.court);
        // première apparition : une seule explication de ce que compte la pastille
        let vue = true;
        try { vue = window.localStorage.getItem(PULSION_KEY) === '1'; if (!vue) window.localStorage.setItem(PULSION_KEY, '1'); } catch { vue = true; }
        if (!vue) this.toast('Pulsion : un défi chronométré qui se renouvelle. Le compteur (par exemple 0/150) est ta progression sur le but, et le temps restant suit. ' + (isCoarse() ? 'Touche' : 'Clique') + ' la pastille pour le détail.', 'info', undefined, 'pulsion-intro');
        this.pulsBtn.title = v.long;
        this.pulsBtn.setAttribute('aria-label', v.long);
      }
    }
    if (v) this.pulsBar.style.width = Math.round(v.ratio * 100) + '%';
    const a = state.gameOver ? null : adaptVue(state);
    const ak = a ? String(a.attente) : '';
    if (ak !== this.adaptKey) {
      this.adaptKey = ak;
      this.adaptBtn.hidden = !a;
      setText(this.adaptNum, ak);
      const txt = a ? 'Adaptation à choisir : ' + a.attente + ' en attente' : '';
      this.adaptBtn.title = txt;
      this.adaptBtn.setAttribute('aria-label', txt);
    }
  }

  /** Pastille du bouton Journal : nombre d'entrées non lues, rouge s'il y a des pertes. before : compte avant le changement. */
  private refreshBell(before: number): void {
    const n = this.journal.unreadImportant();
    this.bellNum.hidden = n === 0;
    setText(this.bellNum, String(n));
    this.bellBtn.title = n ? 'Journal des messages (J) : ' + n + (n > 1 ? ' entrées importantes non lues' : ' entrée importante non lue') : 'Journal des messages (J)';
    this.bellBtn.classList.toggle('vx-red', this.journal.hasRedImportant());
    // bat une seule fois quand le compte passe de 0 à 1
    if (before === 0 && n > 0) { this.bellBtn.classList.remove('vx-beat'); void this.bellBtn.offsetWidth; this.bellBtn.classList.add('vx-beat'); }
  }

  /** Dessine le panneau Journal : heure de jeu, liseré du niveau, texte entier, compteur, bouton Voir. */
  private renderJournal(): void {
    for (const [f, b] of Object.entries(this.journalFilters)) if (b) b.classList.toggle('vx-on', f === this.journalFilter);
    const list = this.journalList;
    list.textContent = '';
    const entries = this.journal.filtered(this.journalFilter);
    if (!entries.length) { h('p', 'vx-hint', 'Rien à signaler pour l’instant.', list); return; }
    for (const e of entries) {
      const row = h('div', 'vx-j-entry vx-j-' + e.level, undefined, list);
      h('span', 'vx-j-time', fmtDuration(e.tick / TPS), row);
      h('span', 'vx-j-text', e.text, row);
      if (e.n > 1) h('b', 'vx-j-n', 'x' + e.n, row);
      if (e.goto) {
        const g = e.goto;
        const b = h('button', 'vx-btn vx-j-see', 'Voir', row);
        b.addEventListener('click', () => { this.close(); this.act.goto(g.x, g.y); });
      }
    }
  }

  /** Le compteur d'une matière tremble et rougit : une dépense vient d'être refusée faute de cette matière. */
  flashStock(id: ItemId): void {
    const els = this.stockEls.get(id);
    if (!els || els.chip.hidden) return;
    // la bande de stock défile : la matière refusée doit être en vue avant l'effet
    const sb = this.stockEl;
    if (sb && sb.scrollWidth > sb.clientWidth) {
      const l = els.chip.offsetLeft, r = l + els.chip.offsetWidth;
      if (l < sb.scrollLeft + STOCK_SCROLL_MARGIN) sb.scrollLeft = Math.max(0, l - STOCK_SCROLL_MARGIN * 2);
      else if (r > sb.scrollLeft + sb.clientWidth - STOCK_SCROLL_MARGIN) sb.scrollLeft = r - sb.clientWidth + STOCK_SCROLL_MARGIN * 2;
    }
    els.chip.classList.remove('vx-deny'); void els.chip.offsetWidth; els.chip.classList.add('vx-deny');
    window.setTimeout(() => els.chip.classList.remove('vx-deny'), 320);
  }

  /** Un refus de dépense : fait trembler le compteur de la matière nommée, ou de celles qui manquent à l'outil en main. */
  private flashLacking(text: string): void {
    const named = refusedMatters(text);
    if (named.length) { for (const id of named) this.flashStock(id); return; }
    if (!/ressources insuffisantes/i.test(text)) return;
    const st = this.lastState;
    if (st && this.modeCostDef) for (const id of ITEM_ORDER) if (st.stock[id] < (this.modeCostDef[id] || 0)) this.flashStock(id);
  }

  /** Retire tout de suite un message de ce groupe (confirmation devenue sans objet), y compris sur la ligne d'outil. */
  dropToast(group: string): void {
    for (const [k, v] of Array.from(this.lastToast)) {
      if (k !== group && !k.startsWith(group + ':')) continue;
      if (v.el.isConnected) v.el.remove();
      this.lastToast.delete(k);
      this.router.forget(k);
    }
    if (this.sayGroup && (this.sayGroup === group || this.sayGroup.startsWith(group + ':'))) this.clearSay();
  }

  /** vrai si le joueur a choisi d'afficher le suivi des assauts. */
  waveVisible(): boolean { return this.waveTog.classList.contains('vx-on'); }

  /** Le joueur a-t-il explicitement masqué le suivi d'assaut ? (jamais touché : non) */
  waveHidden(): boolean {
    if (this.waveVisible()) return false;
    try { return window.localStorage.getItem('voracine.voirAssaut') === '0'; } catch { return false; }
  }

  /** Le cerveau vient d'encaisser un coup : voile rouge bref au bord de l'écran, barre de vie qui tressaute. */
  hurt(): void {
    const now = performance.now();
    if (now - this.hurtAt < 450) return;
    this.hurtAt = now;
    for (const el of [this.hurtEl, this.hpBox]) { el.classList.remove('vx-hit'); void el.offsetWidth; el.classList.add('vx-hit'); }
  }

  /** Bannière d'assaut ou d'étape. journal : la garder aussi au journal (niveau critique). */
  banner(text: string, see = false, journal = true): void {
    if (journal) {
      const before = this.journal.unreadImportant();
      this.journal.add({ text, level: 'critique', kind: 'bad', tick: this.lastState ? this.lastState.tick : 0, scope: this.journalScope() }, performance.now());
      this.refreshBell(before);
      if (this.open === 'journal') this.renderJournal();
    }
    this.bannerAt = performance.now();
    this.bannerEl.textContent = '';
    h('span', undefined, text, this.bannerEl);
    if (see) {
      const b = h('button', 'vx-btn vx-banner-see', 'Voir', this.bannerEl);
      // la bannière surgit sur la carte : un toucher déjà parti (pose d'organe en cours) ne doit pas emmener la vue ailleurs
      const shownAt = performance.now();
      b.addEventListener('click', () => { if (performance.now() - shownAt < 700) return; this.act.seeAttack(); this.hideBanner(); });
    }
    setClass(this.bannerEl, 'vx-clickable', see);
    // téléphone : la bannière est le message en cours, aucune notification en même temps
    if (this.toastPhone()) { this.toasts.textContent = ''; this.lastToast.clear(); }
    this.bannerEl.classList.remove('vx-show');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('vx-show');
    this.placerMsgs();
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.hideBanner(), 5200);
  }

  private hideBanner(): void {
    window.clearTimeout(this.bannerTimer);
    this.bannerEl.classList.remove('vx-show');
    // les notifications que la bannière cachait reparaissent : à leur place, pas à celle de la bannière
    this.placerMsgs();
    // les notifications critiques qui attendaient la fin de la bannière
    this.drain();
  }

  /**
   * Montre le prochain message en attente, un seul à la fois : pas pendant une bannière, et pas avant que le
   * message affiché ait eu MIN_READ_MS de lecture. Se relance seul tant que la file n'est pas vide.
   */
  private drain(): void {
    window.clearTimeout(this.drainTimer);
    if (!this.deferred.size() || this.bannerEl.classList.contains('vx-show')) return;
    const now = performance.now();
    const wait = this.liveToasts().length ? MIN_READ_MS - (now - this.lastShownAt) : 0;
    if (wait > 0) { this.drainTimer = window.setTimeout(() => this.drain(), wait + 50); return; }
    const m = this.deferred.take(now);
    if (m) this.showToast(m.text, m.kind, m.goto, m.group, m.short, m.action);
    if (this.deferred.size()) this.drainTimer = window.setTimeout(() => this.drain(), MIN_READ_MS + 50);
  }

    tip(lines: TipLine[] | null, x = 0, y = 0, above = false): void {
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
    if (above) { tx = x - tw / 2; ty = y - th - 30; if (ty < 4) ty = y + 34; }
    if (tx + tw > rw - 6) tx = above ? rw - tw - 6 : x - tw - 12;
    if (ty + th > rh - 6) ty = y - th - 12;
    this.tipEl.style.transform = `translate(${Math.max(4, tx)}px,${Math.max(4, ty)}px)`;
  }

  // ------------------------------------------------------------ mise à jour
  /** Éclat clair bref du chiffre quand la matière monte de façon sensible (pas à chaque dixième de revenu). */
  private flashRise(id: ItemId, num: HTMLElement, v: number): void {
    const now = performance.now();
    const f = this.flashRef.get(id);
    if (!f) { this.flashRef.set(id, { ref: v, at: now }); return; }
    if (v < f.ref) { f.ref = v; return; }
    if (v - f.ref >= Math.max(2, f.ref * 0.02) && now - f.at > 500) {
      f.ref = v; f.at = now;
      num.classList.remove('vx-up'); void num.offsetWidth; num.classList.add('vx-up');
      window.setTimeout(() => num.classList.remove('vx-up'), 170);
    }
  }

  /**
   * Le bandeau du bac à sable reste visible : quand la barre d'outil, un message du bas ou la fiche (au téléphone) occupent
   * sa place au-dessus de la barre d'outils, il monte juste au-dessus d'eux.
   */
  private bacOff = -1;
  private placerBandeauBac(): void {
    const rr = this.root.getBoundingClientRect();
    const cx = rr.left + rr.width / 2;
    let off = 0;
    const gene = (el: HTMLElement | null): void => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.left > cx + 50 || r.right < cx - 50) return;
      off = Math.max(off, decalageBandeau(rr.bottom - r.top, rr.bottom - r.bottom));
    };
    gene(this.modeEl.classList.contains('vx-show') ? this.modeEl : null);
    gene(this.sayEl.classList.contains('vx-show') ? this.sayEl : null);
    gene(this.fiche && this.fiche.shown ? this.fiche.el : null);
    if (off === this.bacOff) return;
    this.bacOff = off;
    this.bacEl.style.setProperty('--bac-off', off + 'px');
  }

  /** Petit compteur discret du défi du jour : temps restant et score, ou score figé une fois le défi fini. */
  private majDefi(state: GameState): void {
    if (this.bacEl.hidden !== (state.bac === undefined)) this.bacEl.hidden = state.bac === undefined;
    if (state.bac !== undefined) this.placerBandeauBac();
    const d = state.defi;
    if (d === undefined) { if (!this.defiEl.hidden) { this.defiEl.hidden = true; this.defiTxt = ''; } return; }
    const pts = nombreEspaces(scoreDe(state).total) + ' pts';
    const txt = d.fin !== undefined ? 'Défi terminé, ' + pts : 'Défi ' + fmtTime(resteDefi(state) / TPS) + ', ' + pts + ' (' + modDe(state).nom + ')';
    if (txt !== this.defiTxt) { this.defiTxt = txt; this.defiEl.textContent = txt; }
    this.defiEl.hidden = false;
  }

  /** Écran de fin de défi : score, détail, comparaison avec le meilleur du jour et les 7 derniers jours, bouton Partager. */
  showDefiFin(r: ResultatDefi): void {
    const b = this.dfBody;
    b.textContent = '';
    h('div', 'vx-defeat-kicker', 'Défi du jour, ' + r.date, b);
    h('div', 'vx-defifin-mod', r.modNom, b);
    h('div', 'vx-defifin-score', nombreEspaces(r.score.total) + ' points', b);
    const dl = h('dl', 'vx-defifin-detail', undefined, b);
    const add = (k: string, v: number): void => { h('dt', undefined, k, dl); h('dd', undefined, nombreEspaces(v), dl); };
    add('Biomasse absorbée', r.score.biomasse);
    add('Humains tués (x10)', r.score.humains);
    add('Sites conquis (x500)', r.score.sites);
    add('Stade atteint (x1000 par stade)', r.score.stade);
    const cmp = r.avant === null ? 'Premier score de la journée : c’est ton meilleur du jour.'
      : r.record ? 'Nouveau meilleur score du jour, contre ' + nombreEspaces(r.avant) + ' avant.'
        : 'Meilleur score du jour : ' + nombreEspaces(r.avant) + ' points.';
    h('p', 'vx-record' + (r.record ? ' vx-new' : ''), cmp, b);
    h('h3', 'vx-defeat-h', '7 derniers jours', b);
    const ul = h('ul', 'vx-defifin-jours', undefined, b);
    for (const j of r.jours) {
      const li = h('li', j.date === r.date ? 'vx-on' : undefined, undefined, ul);
      h('span', undefined, j.date, li);
      h('b', undefined, j.score === null ? 'pas joué' : nombreEspaces(j.score) + ' pts', li);
    }
    h('p', 'vx-hint', r.defaite ? 'Le cerveau est tombé avant les 20 minutes : ce score est définitif.' : 'Tu peux continuer la partie librement : le score ne bouge plus.', b);
    const row = h('div', 'vx-defeat-main', undefined, b);
    const status = h('div', 'vx-menu-status', '', b);
    status.setAttribute('role', 'status');
    const part = h('button', 'vx-btn vx-btn-swarm', 'Partager', row);
    part.addEventListener('click', () => {
      const text = texteDePartage(r.date, r.modNom, r.score.total);
      part.disabled = true;
      partagerDepuisClic('Voracine, défi du jour', text).then((x) => {
        status.textContent = x.issue === 'copie' ? 'Copié : ' + text : x.message;
        if (x.issue === 'zone') montrerZoneCopie(b, status, text, 'vx-defifin-copie');
      }, () => { status.textContent = 'Partage impossible.'; }).then(() => { part.disabled = false; });
    });
    const go = h('button', 'vx-btn', r.defaite ? 'Fermer' : 'Continuer la partie', row);
    go.addEventListener('click', () => this.close(true));
    this.open = 'defifin';
    this.act.closeInspect();
    this.applyOpen();
  }

  update(state: GameState, speed: number, tool: Tool, eff: number = speed): void {
    this.majDefi(state);
    // stock
    for (const id of ITEM_ORDER) {
      const v = state.stock[id];
      if (!this.seen.has(id) && (id === 'biomasse' || v >= 1 || state.stats.absorbed[id] > 0 || (id === 'adn' && rangsAdn(state.evo.mods) > 0))) this.seen.add(id); // l'ADN n'apparaît qu'une fois obtenu
      const els = this.stockEls.get(id);
      if (!els) continue;
      const show = this.seen.has(id);
      if (els.chip.hidden === show) els.chip.hidden = !show;
      if (show) {
        setText(els.num, fmtK(v));
        this.flashRise(id, els.num, v);
      }
    }
    this.lastState = state;
    this.suivreAssaut(state);
    { const t = performance.now(); if (t - this.placeAt > 500) { this.placeAt = t; this.placerMsgs(); } }
    this.updateBoss(state);
    this.updateMeteo(state);
    this.updateSoucis(state);
    this.updateEpargne(state);
    this.updateMilieu(state);
    this.placeSay();
    this.maybeNewsPop(state);
    this.updateBiomass(state);
    this.modeLever.hidden = !(tool.kind === 'ralliement' && state.ralliement !== undefined);
    const tk = tool.kind + (tool.kind === 'organe' ? tool.organ : '');
    if (tk !== this.toolKey) { this.toolKey = tk; this.showMode(tool); this.noteRapide(tool); }
    // la colonne de vue repliée se referme seule hors outil, pour rendre la barre rapide qu'elle recouvre
    if (tool.kind !== this.cornerKey) { this.cornerKey = tool.kind; this.cornerOpen = false; }
    if (this.cornerOpen && tool.kind === 'aucun' && performance.now() - this.cornerOpenAt > CORNER_OPEN_MS) this.cornerOpen = false;
    this.syncRapide(state, tool);
    if (this.modeChips && this.modeCostDef) for (const [id, el] of this.modeChips) setClass(el, 'vx-lack', state.stock[id] < (this.modeCostDef[id] || 0));
    setClass(this.freeBtn, 'vx-on', tool.kind === 'aucun');
    if (this.freeBtn.getAttribute('aria-pressed') !== String(tool.kind === 'aucun')) this.freeBtn.setAttribute('aria-pressed', String(tool.kind === 'aucun'));
    // outil en main : au téléphone, seules les pastilles utiles restent (voir style.css, ux-07)
    setClass(this.root, 'vx-tooling', tool.kind !== 'aucun');
    // sans outil, la barre rapide occupe le bord du pouce : la colonne de vue se replie alors sous « ... »
    setClass(this.corner, 'vx-compact', colonneRepliee(tool.kind !== 'aucun', !this.rapideEl.hidden, this.cornerOpen));
    if (speed > 0) this.lastSpeed = speed;
    const paused = speed === 0 && this.open === 'aucun' && !this.introEl && !state.gameOver;
    setClass(this.pausedEl, 'vx-show', paused);
    setClass(this.modal, 'vx-pausing', this.blocking());
    // indice de défilement de la barre d'outils
    const tb = this.toolbar;
    setClass(this.fadeEl, 'vx-show', tb.scrollWidth - tb.clientWidth - tb.scrollLeft > 12);
    // la bande de stock défile : un fondu à droite signale les matières cachées (méthane, chitine...)
    const sk = this.stockEl;
    setClass(sk, 'vx-more', sk.scrollWidth - sk.clientWidth - sk.scrollLeft > 6);
    setText(this.stage, STAGE_NAMES[state.evo.stage] || 'Stade ' + state.evo.stage);
    const b = state.brain, f = Math.max(0, Math.min(1, b.hp / b.maxHp));
    this.hpFill.style.width = (f * 100).toFixed(1) + '%';
    setText(this.hpNum, fmt(Math.ceil(b.hp)));
    setClass(this.hpBox, 'vx-low', f < 0.35);
    setClass(this.hpBox, 'vx-full', f >= 0.9995);
    // la colonne de vue se pose au-dessus du bandeau d'outil quand celui-ci est affiché
    const mh = this.modeEl.classList.contains('vx-show') ? this.modeEl.offsetHeight + 6 : 0;
    if (mh !== this.modeH) { this.modeH = mh; this.root.style.setProperty('--modeoff', mh + 'px'); }
    this.placerColonneTiroir();
    this.fo.setChoisi(tool.kind === 'organe' ? tool.organ : null);
    this.fo.setCourt((window.innerWidth <= 560 || (window.innerHeight <= 520 && isCoarse())) && !this.fo.apercuId && tool.kind === 'organe');
    { const rm = (state.evo.mods as { organRange?: number }).organRange;
      this.fo.rafraichir({ stock: state.stock, stade: state.evo.stage, portee: typeof rm === 'number' && rm > 0 ? rm : 1 });
      this.placerFicheOutil(); }
    setText(this.alerte, fmt(state.waves.alerte));
    setText(this.pauseBtn, speed === 0 ? '▶' : 'II');
    if (this.pauseBtn.getAttribute('aria-pressed') !== String(speed === 0)) this.pauseBtn.setAttribute('aria-pressed', String(speed === 0));
    setClass(this.pauseBtn, 'vx-on', speed === 0);
    if (speed > 0) {
      const sl = speedLabel(speed);
      setText(this.speedBtn, sl);
      const al = 'Vitesse du jeu : ' + sl;
      if (this.speedBtn.getAttribute('aria-label') !== al) this.speedBtn.setAttribute('aria-label', al);
    }
    // vitesse effective différente de la vitesse choisie : mention fixe dans le bandeau d'outil, contour discret au bouton
    const note = rhythmNote(speed, eff);
    setText(this.modeRhythmLong, note);
    setText(this.modeRhythmShort, note);
    this.modeRhythm.hidden = !note;
    setClass(this.speedBtn, 'vx-slow', !!note);
    { const slow = getPref('pose') !== 'normal'; setClass(this.modePose, 'vx-on', slow); this.modePose.setAttribute('aria-pressed', slow ? 'true' : 'false'); this.modePose.setAttribute('aria-label', slow ? 'Ralenti de pose actif, ' + gesteMot('inf') + ' pour le couper' : 'Ralenti de pose coupé, ' + gesteMot('inf') + ' pour l’activer'); }

    // outils
    // apparition progressive : tant que le tutoriel est en cours au stade 1, les organes verrouillés (et les catégories qui n'ont que ça) restent cachés
    const cacher = state.evo.stage < 2 && tutorialActive(state);
    this.cacheVerrous = cacher; this.stadeVu = state.evo.stage;
    for (const [k, b] of this.catBtns) {
      setClass(b, 'vx-on', k !== 'fav' && tool.kind === 'organe' && this.catOrgans(k).includes(tool.organ));
      const vide = cacher && k !== 'fav' && this.catOrgans(k).every((o) => state.evo.stage < ORGANS[o].stage);
      if (b.hidden !== vide) b.hidden = vide;
    }
    for (const t of this.tools) {
      const on = t.tool.kind === tool.kind && (t.tool.kind !== 'organe' || (tool.kind === 'organe' && tool.organ === t.tool.organ));
      setClass(t.btn, 'vx-on', on);
      if (t.btn.getAttribute('aria-pressed') !== String(on)) t.btn.setAttribute('aria-pressed', String(on));
      let locked = false, poor = false;
      if (t.organ) {
        locked = state.evo.stage < ORGANS[t.organ].stage;
        const lock = locked ? 'Stade ' + ORGANS[t.organ].stage : '';
        if ((t.btn.dataset.lock || '') !== lock) t.btn.dataset.lock = lock;
        if (t.lockEl && t.costEl) {
          if (t.lockEl.hidden !== !locked) { t.lockEl.hidden = !locked; t.costEl.hidden = locked; }
          if (locked) setText(t.lockEl, 'Stade ' + ORGANS[t.organ].stage + ' requis (' + (STAGE_NAMES[ORGANS[t.organ].stage] || '') + ')');
        }
        if (t.chips && t.cost) for (const [id, el] of t.chips) setClass(el, 'vx-lack', state.stock[id] < (t.cost[id] || 0));
      }
      if (t.cost && !locked) for (const id of ITEM_ORDER) { const n = t.cost[id]; if (n && state.stock[id] < n) poor = true; }
      setClass(t.btn, 'vx-locked', locked);
      if (t.organ && locked && cacher && !t.btn.hidden) t.btn.hidden = true;
      const ord = locked ? '3' : t.tool.kind === 'organe' ? '2' : '1';
      if (t.btn.style.order !== ord) t.btn.style.order = ord;
      setClass(t.btn, 'vx-poor', poor);
    }

    this.updateWave(state);
    this.updateOverdrive(state);
    this.updateObjectives(state);
    setClass(this.objPanel, 'vx-calme', performance.now() - this.objNeufAt > OBJ_NEUF_MS);
    this.updateGuide(state, tool);
    this.updateAssautLigne(state);
    if (this.open === 'evolution') this.updateEvolution(state);
    if (this.open === 'production') this.updateProduction(state);
    if (this.open === 'organes') this.trouver.update(state);
    if (this.open === 'domination') { try { this.domPanel.update(state); } catch (e) { console.error(e); } }
    // résumé de la conquête
    try {
      const c = conquestStatus(state);
      const txt = c.conquered ? 'Essaimer' : c.fortressOpen ? 'Forteresse' : c.bastions + '/' + c.bastionsTotal;
      setText(this.domLine, txt);
      const dl = 'Domination : ' + txt;
      if (this.domBtn.getAttribute('aria-label') !== dl) this.domBtn.setAttribute('aria-label', dl);
      this.domBtn.dataset.k = c.conquered ? 'ok' : c.fortressOpen ? 'fort' : 'bast';
      setClass(this.domBtn, 'vx-notify', c.conquered);
      const pn = planetName(state) + '. Difficulté ' + state.difficulty + '.';
      if (this.menuPlanet.textContent !== pn) this.menuPlanet.textContent = pn;
      if (this.stage.title !== pn) this.stage.title = 'Stade ' + state.evo.stage + '. ' + pn;
    } catch { /* contrat absent */ }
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

  /** Taux net de biomasse (revenu des 10 dernières secondes moins métabolisme et glandes) et alerte de famine. */
  private updateBiomass(state: GameState): void {
    this.meter.sample(state);
    this.history.sample(state);
    const b = state.brain;
    const upkeep = b.upkeep || 0;
    const sb = soldeBiomasse(state, this.meter);
    const net = sb.net;
    this.net = net;
    const famine = !!b.famine && !state.gameOver;
    const txt = texteSolde(net);
    setText(this.rateEl, txt);
    setClass(this.rateEl, 'vx-neg', net < -0.05);
    setClass(this.rateEl, 'vx-pos', net > 0.05);
    setClass(this.bioChip, 'vx-famished', famine);
    const title = infobulleBiomasse(sb);
    if (this.bioChip.title !== title) this.bioChip.title = title;
    // bandeau : famine déclarée, ou réserve qui fond
    let key = '', text = '';
    const left = net < -0.05 ? state.stock.biomasse / -net : Infinity;
    const tight = (famine || (left < 45 && !state.gameOver && state.tick > 20 * TPS)) && this.small();
    if (famine) {
      // combien de temps le cerveau tient encore à ce rythme
      const dps = BRAIN.upkeep.famineDamagePerSec || 1;
      const mins = Math.max(1, Math.round(b.hp / dps / 60));
      key = 'famine' + mins + (tight ? 't' : '');
      text = tight
        ? 'Famine : le cerveau perd ' + dps + ' de vie par seconde, mort dans ' + mins + ' min. Relie des arbres ou taille des branches.'
        : 'Famine : plus de biomasse. Le cerveau dépérit et perd ' + dps + ' points de vie par seconde : il meurt dans ' + mins + ' min environ. '
          + 'Absorbe de la biomasse (arbres, animaux), ou taille les branches mortes avec l’outil Retirer pour alléger le métabolisme (' + neg(upkeep, 1) + '/s).';
    } else if (left < 45 && !state.gameOver && state.tick > 20 * TPS) {
      const secs = Math.max(5, Math.ceil(left / 5) * 5);
      key = 'warn' + secs + (tight ? 't' : '');
      text = tight
        ? 'La biomasse fond (' + txt + ') : à sec dans ' + secs + ' s. Relie des arbres ou taille des branches.'
        : 'La biomasse fond (' + txt + ') : à sec dans ' + secs + ' s environ. Relie des arbres ou taille les branches qui ne rapportent plus.';
    }
    if (key !== this.famineKey) {
      this.famineKey = key;
      this.famineEl.hidden = key === '';
      setClass(this.famineEl, 'vx-famine-warn', key !== '' && !key.startsWith('famine'));
      setText(this.famineText, text);
    }
  }

  private updateProduction(state: GameState): void {
    const org = bilanOrganes(state);
    const lignes = analyserProd(state, this.meter, org);
    for (const id of ITEM_ORDER) {
      const r = this.prodRows.get(id)!;
      const show = this.seen.has(id);
      if (r.row.hidden === show) r.row.hidden = !show;
      if (!show) continue;
      const l = lignes.get(id)!;
      setText(r.stock, fmt(state.stock[id]));
      // solde par seconde, comme la barre du haut ; les matières qui baissent passent en tête
      setText(r.rate, (l.etat === 'baisse' || l.etat === 'sec' ? '▼ ' : l.etat === 'monte' ? '▲ ' : '') + debitSigne(l.solde));
      setClass(r.rate, 'vx-pos', l.etat === 'monte');
      setClass(r.rate, 'vx-neg', (l.etat === 'baisse' || l.etat === 'sec') && !DIGEST[id]);
      setClass(r.row, 'vx-prod-alerte', l.alerte);
      setClass(r.row, 'vx-prod-vide', l.etat === 'sec');
      const ord = String(l.ordre);
      if (r.row.style.order !== ord) r.row.style.order = ord;
      const raw = !!DIGEST[id], cooked = Object.values(DIGEST).includes(id);
      setText(r.total, fmt(state.stats.absorbed[id] || 0) + (raw ? ' brut' : cooked ? ' digéré' : ''));
      setText(r.whyTxt, l.detail);
      const c = l.cause && l.cause.type !== 'metabolisme' && l.cause.organId !== undefined ? { type: l.cause.type, id: l.cause.organId } : null;
      r.cause = c;
      if (r.go.hidden === !!c) r.go.hidden = !c;
      if (c) setText(r.go, 'Voir : ' + ORGANS[c.type].name.toLowerCase());
      if (r.why.hidden === !l.detail) r.why.hidden = !l.detail;
    }
    // verdict en tête : la matière la plus en danger et son principal consommateur
    const pire = pireLigne(lignes);
    const ac = pire && pire.cause && pire.cause.type !== 'metabolisme' && pire.cause.organId !== undefined ? { type: pire.cause.type, id: pire.cause.organId } : null;
    this.prodAlertCause = ac;
    setText(this.prodAlertTxt, pire ? pire.phrase : 'Aucune matière ne baisse : tout est stable ou en hausse.');
    setClass(this.prodAlert, 'vx-bad', !!pire);
    if (this.prodAlertGo.hidden === !!ac) this.prodAlertGo.hidden = !ac;
    if (ac) setText(this.prodAlertGo, 'Voir : ' + ORGANS[ac.type].name.toLowerCase());
    // organes de traitement : ce qu'ils fabriquent et consomment en ce moment, par type
    const tun = new Map<OrganId, { n: number; set: number; real: number }>();
    for (const o of state.organs.values()) {
      const def = ORGANS[o.type];
      if (!def.maxRate) continue;
      const t = tun.get(o.type) || { n: 0, set: 0, real: 0 };
      t.n++; t.set += o.rate === undefined ? def.maxRate : o.rate; t.real += o.actual || 0;
      tun.set(o.type, t);
    }
    const tkey = [...tun.entries()].map(([k, t]) => k + t.n + ':' + Math.round(t.set * 10) + ':' + Math.round(t.real * 10) + ':' + (org.arrets.get(k) || []).join(',') + ':' + (org.recettes.get(k) || []).join(',')).join('|');
    if (tkey !== this.prodTuneKey) {
      this.prodTuneKey = tkey;
      this.prodTune.textContent = '';
      if (!tun.size) h('p', 'vx-hint', 'Aucun digesteur ni glande pour l’instant. Ils se posent sur le tapis vivant, puisent dans le stock, et leur débit se règle.', this.prodTune);
      for (const [type, t] of tun) {
        const row = h('div', 'vx-prod-trow', undefined, this.prodTune);
        const tx = h('div', undefined, undefined, row);
        h('b', undefined, t.n + ' ' + pluriel(ORGANS[type].name.toLowerCase(), t.n), tx);
        const rec = org.recettes.get(type);
        if (rec && rec.length) h('span', undefined, type === 'glande' ? 'Fabrique : ' + rec.join(', ') + '.' : 'Digère : ' + rec.join(', ') + '.', tx);
        h('span', undefined, 'Réglé : ' + num(t.set, 1) + ' par seconde. Réel : ' + num(t.real, 1) + ' par seconde.', tx);
        const ar = org.arrets.get(type);
        if (ar && ar.length) h('span', 'vx-prod-arret', 'À l’arrêt : ' + ar.join(', ') + '.', tx);
        const b = h('button', 'vx-btn', 'Régler', row);
        b.addEventListener('click', () => this.act.tuneFirst(type));
      }
    }
    // biomasse : même calcul que la barre du haut (revenu moins métabolisme moins glandes)
    const sb = soldeBiomasse(state, this.meter, org);
    setText(this.prodBio, 'Biomasse : revenu +' + num(sb.revenu, 1) + '/s, métabolisme ' + neg(sb.metabolisme, 1) + '/s'
      + (sb.glandes > 0.04 ? ', glandes ' + neg(sb.glandes, 1) + '/s' : '') + ', soit ' + debitSigne(sb.net) + ' comme dans la barre du haut.');
    setClass(this.prodBio, 'vx-neg', sb.net < -0.05);
    // compteurs
    let rooted = 0, cut = 0;
    const lv = [0, 0, 0, 0];
    for (const g of state.segments.values()) { if (g.rooted) rooted++; if (!g.connected) cut++; lv[g.level < 1 ? 1 : g.level > 3 ? 3 : g.level]++; }
    const organs = new Map<OrganId, number>();
    let off = 0;
    for (const o of state.organs.values()) { organs.set(o.type, (organs.get(o.type) || 0) + 1); if (!o.connected) off++; }
    const crea = new Map<CreatureId, number>();
    for (const c of state.creatures.values()) crea.set(c.type, (crea.get(c.type) || 0) + 1);
    const rows: [string, string][] = [];
    rows.push(['Segments de tentacule', fmt(state.segments.size) + ' (grosseur 1 : ' + fmt(lv[1]) + ', 2 : ' + fmt(lv[2]) + ', 3 : ' + fmt(lv[3]) + ')']);
    rows.push(['Racines du cerveau', this.prodRoots]);
    rows.push(['Segments enracinés', fmt(rooted) + (rooted === 1 ? ' qui absorbe' : ' qui absorbent')]);
    if (cut) rows.push(['Segments coupés du cerveau', fmt(cut) + ' qui dépérissent']);
    const ol = ORGAN_ORDER.filter((id) => organs.get(id)).map((id) => organs.get(id) + ' ' + pluriel(ORGANS[id].name.toLowerCase(), organs.get(id) || 0));
    rows.push(['Organes', state.organs.size ? fmt(state.organs.size) + ' : ' + ol.join(', ') + (off ? ' (' + off + ' hors réseau)' : '') : 'aucun']);
    const cl = (Object.keys(CREATURES) as CreatureId[]).filter((id) => crea.get(id)).map((id) => crea.get(id) + ' ' + CREATURES[id].name.toLowerCase() + ((crea.get(id) || 0) > 1 ? 's' : ''));
    rows.push(['Créatures', state.creatures.size ? cl.join(', ') : 'aucune']);
    rows.push(['Métabolisme', neg(sb.metabolisme, 2) + ' de biomasse par seconde']);
    rows.push(['Humains en vue', fmt(state.humans.size)]);
    rows.push(['Humains tués', fmt(state.stats.humansKilled)]);
    rows.push(['Avant-postes détruits', fmt(state.stats.outpostsDestroyed)]);
    rows.push(['Animaux dévorés', fmt(state.stats.animalsEaten)]);
    rows.push(['Segments poussés depuis le début', fmt(state.stats.segmentsGrown)]);
    rows.push(['Durée de la partie', fmtDuration(state.tick / TPS)]);
    const key = rows.map((r) => r[1]).join('|');
    if (key === this.prodCountKey) return;
    this.prodCountKey = key;
    this.prodCounts.textContent = '';
    for (const [k, v] of rows) { h('dt', undefined, k, this.prodCounts); h('dd', undefined, v, this.prodCounts); }
  }

  /** « Part du bastion N, à X cases, arrivée dans environ M min. » quand l'assaut a une source connue. */
  private waveSource(state: GameState): string {
    const w = state.waves;
    const src = w.src ? state.outposts.get(w.src) : undefined;
    if (!src) return '';
    let name = src.kind === 'forteresse' ? 'de la forteresse' : 'd’un avant-poste';
    if (src.kind === 'bastion') {
      name = 'd’un bastion';
      try { for (const t of targetList(state)) if (t.kind === 'bastion' && Math.abs(t.x - src.x) <= 3 && Math.abs(t.y - src.y) <= 3) name = 'du bastion ' + (t.index + 1); } catch { /* rien */ }
    }
    const dist = Math.round(Math.hypot(src.x - state.brain.x, src.y - state.brain.y));
    let march = 0;
    try { march = previewWave(state).etaSeconds || marchSeconds(state, HUMANS.soldat.speed, false); } catch { march = 0; }
    if (!march) march = dist / HUMANS.soldat.speed;
    const total = (w.phase === 'assaut' ? 0 : w.timer / TPS) + march;
    return 'Part ' + name + ', à ' + dist + ' tuiles, arrivée dans environ ' + Math.max(1, Math.round(total / 60)) + ' min. ';
  }

  private updateOverdrive(state: GameState): void {
    const e = etatSurregime(state);
    if (!e || !surregimeVisible(e.etat)) { if (!this.overBtn.hidden) this.overBtn.hidden = true; return; }
    if (this.overBtn.hidden) this.overBtn.hidden = false;
    const pct = Math.round(Math.max(0, Math.min(1, e.jauge)) * 100);
    const key = e.etat + '|' + e.court + '|' + pct + '|' + e.raison;
    if (key === this.overKey) return;
    this.overKey = key;
    this.overBtn.dataset.k = e.etat;
    this.overBtn.style.setProperty('--g', pct + '%');
    setText(this.overLabel, e.court);
    this.overBtn.title = e.raison;
    this.overBtn.setAttribute('aria-label', 'Surrégime. ' + e.raison);
  }

  private updateWave(state: GameState): void {
    const w = state.waves;
    { const hu = !!w.hurry && w.phase !== 'assaut'; if (this.waveHurry.hidden === hu) this.waveHurry.hidden = !hu; }
    const attack = w.phase === 'assaut';
    // pendant un assaut, la pastille Objectifs se range : la bannière et l'état d'assaut suffisent (hors tutoriel)
    setClass(this.root, 'vx-attacking', attack && !tutorialActive(state));
    setClass(this.wavePanel, 'vx-attack', attack);
    setClass(this.waveTog, 'vx-alert', attack);
    // replié, le bouton Assaut porte quand même le compte à rebours
    const soon = !attack && w.timer <= 60 * TPS;
    setClass(this.waveTog, 'vx-soon', soon);
    const imminent = !attack && w.timer <= 20 * TPS;
    setClass(this.waveTog, 'vx-imminent', imminent);
    setClass(this.wavePanel, 'vx-imminent', imminent);
    setText(this.waveTog, this.waveVisible() ? 'Assaut' : attack ? 'Assaut en cours' : 'Assaut ' + fmtTime(w.timer / TPS));
    setText(this.waveTitle, 'Assaut ' + w.number);
    if (attack) {
      const left = w.queue.length + state.humans.size;
      setText(this.wavePhase, 'en cours');
      setText(this.waveShort, left + ' par ' + compass(w.dir));
      setText(this.waveDir, 'Depuis ' + compass(w.dir) + ', ' + left + (left > 1 ? ' humains restants' : ' humain restant') + '. Alerte ' + fmt(w.alerte) + '.');
    } else {
      setText(this.wavePhase, fmtTime(w.timer / TPS));
      setText(this.waveShort, compass(w.dir, true));
      setText(this.waveDir, this.waveSource(state) + 'Arrivera par ' + compass(w.dir) + ' dans ' + fmtTime(w.timer / TPS) + (w.hurry ? ' (répit raccourci : la forteresse a appelé à l’aide)' : '') + '. Alerte ' + fmt(w.alerte) + (this.bossLine(state)));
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
        h('span', undefined, pluriel(HUMANS[id].name, n), c);
      }
    }
  }

  /** Fin de la ligne d'état du prochain assaut : annonce du boss s'il y en a un. */
  private bossLine(state: GameState): string {
    const p = bossProchain(state);
    if (p !== null && p.assaut === state.waves.number) return '. BOSS : ' + bossResume(p.boss);
    return state.waves.number % 10 === 0 ? '. Assaut de colosse : un Titan mène la charge.' : '.';
  }

  private updateObjectives(state: GameState): void {
    const { list, done, fresh } = evaluate(state);
    let n = 0;
    for (const d of done) if (d) n++;
    // le conseil de défense passe avant la liste : recalculé deux fois par seconde de jeu au plus
    if (Math.abs(state.tick - this.adviceTick) >= 15) {
      this.adviceTick = state.tick;
      try { this.advice = defenseAdvice(state, { net: this.net, empty: this.emptyNodules, wasLow: !!this.advice && this.advice.id === 'def-revenu' }); } catch { this.advice = null; }
      // le Rouleau-forge : la consigne du boss passe devant « il manque des épines » et devant un revenu bas quand le stock paie les épines, jamais devant une coupure ni un revenu à sec
      try {
        const r = conseilRouleau(state) ?? conseilBoss(state);
        // en plein combat, la consigne du boss passe devant tout ; avant, seulement devant « il manque des épines » et un revenu bas payable
        const combat = r !== null && estConsigneCombat(r.id);
        const libre = !this.advice || this.advice.id === 'def-renforcer' || (this.advice.id === 'def-revenu' && state.stock.biomasse >= DEFENSE.reserve);
        if (r !== null && (combat || (libre && (!this.advice || r.id !== 'boss-rouleau-pret')))) this.advice = r;
      } catch { /* sans consigne */ }
      if (this.advice) this.defenseSeen = state.tick;
      // la conquête est l'objectif courant : le conseil de siège dit quoi bâtir et où
      const ni = currentIndex(list, done);
      if (!this.advice && ni >= 0 && OBJECTIFS_SIEGE.includes(list[ni].id)) {
        try { this.advice = siegeAdvice(state); } catch { this.advice = null; }
        if (this.advice) this.defenseSeen = state.tick;
      }
      if (!this.advice && state.tick - this.defenseSeen >= GARDE_DEFENSE.attente * TPS && state.evo.stage === 3) {
        // le neurogel retarde le stade 4 : durée au rythme actuel et glandes à y mettre (se tait si le verdict de Production en parle déjà)
        try {
          const pire = pireLigne(analyserProd(state, this.meter));
          this.advice = conseilNeurogel(state, { revenu: this.meter.rate('neurogel', 60), verdictNeurogel: pire?.id === 'neurogel', autres: { chitine: this.meter.rate('chitine', 60), methane: this.meter.rate('methane', 60), or: this.meter.rate('or', 60), ichor: this.meter.rate('ichor', 60) } });
        } catch { this.advice = null; }
      }
      if (!this.advice && state.tick - this.defenseSeen >= GARDE_DEFENSE.attente * TPS) try { this.advice = economieAdvice(state, { parMin: { or: this.meter.rate('or', 60) * 60, fer: this.meter.rate('fer', 60) * 60 } }); } catch { this.advice = null; }
    }
    // les conseils de revenu et d'économie ne s'enchaînent pas à la volée : celui qui s'affiche reste au moins 30 s de jeu
    const nouveau = this.advice;
    if (nouveau?.id !== this.adviceShown?.id) {
      const lent = (a: DefenseAdvice | null): boolean => !!a && (a.id === 'def-revenu' || a.id.startsWith('eco-'));
      if (this.adviceShown && lent(this.adviceShown) && (nouveau === null || lent(nouveau)) && state.tick - this.adviceShownAt < 30 * TPS && !state.gameOver) this.advice = this.adviceShown;
      else { this.adviceShown = nouveau; this.adviceShownAt = state.tick; }
    } else { this.adviceShown = nouveau; }
    const adv = this.advice;
    const key = (state.planet || 1) + ':' + done.map((d) => (d ? '1' : '0')).join('') + (adv ? '|' + adv.id + '|' + adv.text : '') + (state.waves.phase === 'assaut' ? '|A' : '');
    if (key === this.objKey) return;
    const first = this.objKey === '';
    this.objKey = key;
    this.objNeufAt = performance.now();
    setText(this.objCount, n + '/' + list.length);
    const next = currentIndex(list, done);
    this.objective = adv || (next >= 0 ? list[next] : null);
    // l'avertissement « bientôt » n'a plus de sens quand l'assaut a déjà commencé
    const enCours = state.waves.phase === 'assaut' && !adv && next >= 0 && list[next].id === 'epine';
    this.texteAvecOutil(this.objLine, adv ? adv.text : enCours ? EPINE_EN_ASSAUT : next >= 0 ? list[next].text : 'Tout est accompli. La planète est à toi.');
    this.objGo.hidden = !(this.objective && (this.objective.cible || (adv && adv.voir)));
    this.objVoir = adv && adv.voir ? adv.voir : null;
    if (!first) for (const o of fresh) this.toast(o.text, 'good', undefined, 'objectif:' + o.text, true);
    this.objList.textContent = '';
    // la dernière accomplie, puis les trois suivantes
    const lastDone = done.lastIndexOf(true);
    let shown = 0;
    for (let i = 0; i < list.length && shown < 4; i++) {
      if (done[i] && i !== lastDone) continue;
      const li = h('li', done[i] ? 'vx-done' : undefined, undefined, this.objList);
      h('i', 'vx-check', undefined, li);
      h('span', undefined, list[i].text, li);
      shown++;
    }
  }

  /** La ligne d'assaut : visible quand la pastille Objectifs est rangée par l'assaut (voir updateWave) ; la consigne d'un boss en combat s'affiche même pastille masquée. */
  private updateAssautLigne(state: GameState): void {
    const ranged = state.waves.phase === 'assaut' && !tutorialActive(state) && !state.gameOver;
    if (!ranged) { if (!this.objFlash.hidden) { this.objFlash.hidden = true; this.flashKey = ''; } return; }
    if (!this.objFlash.hidden && Math.abs(state.tick - this.flashTick) < 15) return;
    this.flashTick = state.tick;
    let l: LigneAssaut | null = null;
    try { l = ligneAssaut(state, this.advice, this.advice ? null : this.objective); } catch { l = null; }
    if (l && !this.objShown && l.genre !== 'boss') l = null;
    if (!l) { if (!this.objFlash.hidden) this.objFlash.hidden = true; return; }
    const key = l.genre + '|' + l.texte;
    if (key !== this.flashKey) {
      this.flashKey = key;
      this.objFlash.dataset.k = l.genre;
      setText(this.objFlash, l.texte);
      this.objFlash.title = l.texte;
    }
    if (this.objFlash.hidden) this.objFlash.hidden = false;
  }

  /**
   * Guidage des premières minutes : la pastille Objectifs s'affiche d'elle-même pendant les premières
   * minutes (voir tutorialActive ; sauf si le joueur l'a masquée), dit le geste suivant, et le bouton
   * à toucher est mis en valeur.
   */
  private updateGuide(state: GameState, tool: Tool): void {
    if (state.bac !== undefined) {
      // bac à sable : ni objectifs ni tutoriel d'office (la bascule Objectifs, ou le Menu, les rouvre)
      if (this.introEl) this.dismissIntro(false);
      if (this.objShown !== this.bacObj) this.applyObjShown(this.bacObj);
    } else if (this.bacObj) { this.bacObj = false; this.applyObjShown(this.objPref === '1'); }
    if (state.bac === undefined && this.objPref === '') {
      // sur petit écran la bascule Objectifs est cachée (elle vit dans le Menu) : sans elle, le guide
      // resterait masqué pour toujours après le tutoriel, et le joueur n'aurait plus aucune direction
      let toggleHidden = false;
      try { toggleHidden = getComputedStyle(this.objTog).display === 'none'; } catch { toggleHidden = false; }
      // sur la première planète, le guide reste affiché jusqu'au stade Ganglion : après le tutoriel, le stade suivant demande encore de l'or et de la chitine à chercher
      const premiere = (state.planet || 1) <= 1 && state.evo.stage < 3;
      // sur une nouvelle planète (2 et plus), il s'affiche jusqu'au premier objectif validé : les objectifs repartent de zéro
      const nouvelle = (state.planet || 1) > 1 && uiState(state).done.length === 0;
      const auto = (tutorialActive(state) || premiere || nouvelle || toggleHidden || !!this.advice) && !state.gameOver;
      if (auto !== this.objShown) this.applyObjShown(auto);
    }
    const ob = this.objShown && !state.gameOver ? this.objective : null;
    // début de partie : le bandeau d'outil ne garde que l'essentiel (le ralenti, le départ, les racines et « Changer » attendent la fin du tutoriel)
    setClass(this.root, 'vx-debutant', state.evo.stage < 2 && tutorialActive(state));
    setClass(this.root, 'vx-gis-ok', !!this.objective && ['or', 'methane', 'ichor'].includes(this.objective.cible || ''));
    let step = '';
    if (ob) {
      const touch = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
      const tl = tool.kind === 'organe' ? { kind: 'organe', organ: tool.organ } : { kind: tool.kind };
      if (this.advice && ob.id === this.advice.id) step = this.advice.step(tl, touch);
      else try { step = nextStep(ob, state, tool.kind === 'organe' ? { kind: 'organe', organ: tool.organ } : { kind: tool.kind }, touch) || ''; } catch { step = ''; }
      // à la souris, ou au doigt en pose directe, un clic agit tout de suite : pas de bouton Poser ou Pousser à chercher
      let direct = !touch;
      try { direct = !touch || modeDoigt(getPref('doigt')) === 'direct'; } catch { direct = !touch; }
      step = texteClavier(texteDirect(step, direct), !touch && entreeClavier());
    }
    this.texteAvecOutil(this.objStep, step);
    setClass(this.objPanel, 'vx-has-step', step !== '');
    // le bouton à toucher : l'outil lui-même, ou la catégorie puis l'organe dans le tiroir
    const want = ob && ob.outil ? ob.outil : '';
    const held = tool.kind === 'organe' ? tool.organ : tool.kind;
    const need = want !== '' && want !== 'evolution' && held !== want && !(want !== 'tentacule' && state.evo.stage < (ORGANS[want as OrganId]?.stage || 1));
    const key = (need ? want : '') + '|' + this.cat + '|' + (want === 'evolution' ? 'e' : '');
    if (key === this.guideKey) return;
    this.guideKey = key;
    for (const t of this.tools) {
      const mine = need && (t.organ ? t.organ === want : t.tool.kind === want);
      setClass(t.btn, 'vx-guide', mine);
    }
    for (const [k, b] of this.catBtns) setClass(b, 'vx-guide', need && k !== 'fav' && this.cat !== k && this.catOrgans(k).includes(want as OrganId));
    setClass(this.evoBtn, 'vx-guide', want === 'evolution');
    // la barre défile en portrait : le bouton à toucher doit être en vue
    const tb = this.toolbar;
    const hit = tb.querySelector<HTMLElement>('.vx-guide');
    if (hit && tb.scrollWidth > tb.clientWidth + 2) {
      const to = hit.offsetLeft - (tb.clientWidth - hit.offsetWidth) / 2;
      try { tb.scrollTo({ left: Math.max(0, to), behavior: this.reduceMotion() ? 'auto' : 'smooth' }); } catch { tb.scrollLeft = Math.max(0, to); }
    }
  }

  /**
   * Texte d'objectif dont « outil Tentacule » est un vrai bouton : un toucher dessus prend l'outil (sans déplier la pastille).
   * Sans changement de texte, ne touche pas au DOM.
   */
  private texteAvecOutil(el: HTMLElement, text: string): void {
    if (el.dataset.txt === text) return;
    el.dataset.txt = text;
    el.textContent = '';
    const m = /[Oo]util Tentacule/.exec(text);
    if (!m) { el.textContent = text; return; }
    // « l’ » reste collé au bouton : la ligne ne se coupe pas entre l’article élidé et « outil Tentacule »
    const avant = text.slice(0, m.index);
    const elide = /(\S+’)$/.exec(avant);
    if (avant.length > (elide ? elide[1].length : 0)) el.appendChild(document.createTextNode(elide ? avant.slice(0, -elide[1].length) : avant));
    let parent: HTMLElement = el;
    if (elide) { parent = h('span', undefined, undefined, el); parent.style.whiteSpace = 'nowrap'; parent.appendChild(document.createTextNode(elide[1])); }
    const b = h('button', 'vx-obj-outil', m[0], parent);
    b.type = 'button';
    b.title = 'Prendre l’outil Tentacule';
    b.addEventListener('click', (e) => { e.stopPropagation(); this.act.selectTool({ kind: 'tentacule' }); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    const reste = text.slice(m.index + m[0].length);
    if (reste) el.appendChild(document.createTextNode(reste));
  }

  /** Arme le bouton d'une voie : le prochain appui confirme (un choix exclusif ne se défait pas). */
  private armerVoie(id: string, btn: HTMLButtonElement): void {
    this.desarmerVoie();
    btn.textContent = 'Confirmer';
    btn.classList.add('vx-armed');
    const conf = btn.closest('.vx-card')?.querySelector<HTMLElement>('.vx-card-confirm');
    if (conf) conf.hidden = false;
    this.voieArme = { id, timer: window.setTimeout(() => this.desarmerVoie(), 7000) };
  }

  private desarmerVoie(): void {
    const a = this.voieArme;
    if (!a) return;
    window.clearTimeout(a.timer);
    this.voieArme = null;
    const c = this.evoCards.find((x) => x.def.id === a.id);
    if (!c) return;
    c.btn.textContent = c.def.toStage ? 'Évoluer' : 'Muter';
    c.btn.classList.remove('vx-armed');
    const conf = c.root.querySelector<HTMLElement>('.vx-card-confirm');
    if (conf) conf.hidden = true;
  }

  private stockage(): Storage | null { try { return window.localStorage; } catch { return null; } }

  /** Fait défiler jusqu'à la paire de voies demandée et y place le focus clavier (sans le voler au toucher). */
  private allerAuChoix(voie: string): void {
    const bx = this.voieBoxes.find((x) => x.voie === voie);
    if (!bx) return;
    const cv = this.catsEvo.find((c) => c.id === 'voies');
    if (cv && cv.body.hidden) { cv.regler?.(false); memoriserCategorie(this.stockage(), 'voies', false); }
    try { bx.head.scrollIntoView({ block: 'start', behavior: this.reduceMotion() ? 'auto' : 'smooth' }); } catch { bx.head.scrollIntoView(); }
    try { bx.head.focus({ preventScroll: true }); } catch { /* rien */ }
  }

  /** Ouvre le panneau Évolution déplié sur la catégorie ADN (bouton du toast du premier ADN, ligne « Maintenant »). */
  ouvrirAdn(): void {
    if (this.open !== 'evolution') this.toggle('evolution');
    const go = (): void => this.allerALAdn();
    go();
    window.requestAnimationFrame(go);
  }

  private allerALAdn(): void {
    const c = this.catsEvo.find((x) => x.id === 'adn');
    if (!c) return;
    if (c.body.hidden) { c.regler?.(false); memoriserCategorie(this.stockage(), 'adn', false); }
    try { c.btn.scrollIntoView({ block: 'start', behavior: this.reduceMotion() ? 'auto' : 'smooth' }); } catch { c.btn.scrollIntoView(); }
    try { c.btn.focus({ preventScroll: true }); } catch { /* rien */ }
  }

  /** Vrai tant qu'aucun rang d'ADN n'a jamais été acheté par ce joueur (c'est la mémoire du joueur, pas celle de la partie). */
  private adnJamaisAchete(state: GameState): boolean {
    return rangsAdn(state.evo.mods) === 0 && !aideVue(this.stockage(), ADN_RANG_KEY);
  }

  /** Bandeau « Maintenant » : le choix exclusif ouvert, puis ce qui est achetable. Ne reconstruit le DOM que si le texte change. */
  private updateEvoNow(state: GameState, vue: ReturnType<typeof voiesVue>, achetables: EvoCard[]): void {
    const ouverts = vue.filter((g) => g.stade <= state.evo.stage && !g.choisie && g.options.every((o) => o.etat === 'libre'));
    const adnNeuf = this.adnJamaisAchete(state) && achetables.some((c) => categorieEvo(c.def) === 'adn');
    const key = ouverts.map((g) => g.voie).join(',') + '|' + achetables.map((c) => c.def.id).join(',') + '|' + (adnNeuf ? 'adn' : '');
    if (key === this.evoNowKey) return;
    this.evoNowKey = key;
    const el = this.evoNow;
    el.textContent = '';
    el.hidden = ouverts.length === 0 && achetables.length === 0;
    if (el.hidden) return;
    h('b', 'vx-now-title', 'Maintenant', el);
    for (const g of ouverts) {
      const row = h('div', 'vx-now-row vx-now-choix', undefined, el);
      h('span', undefined, 'Choix exclusif à faire : ' + g.options.map((o) => o.name).join(' ou ') + ' (un seul).', row);
      const go = h('button', 'vx-btn vx-now-go', 'Aller au choix', row);
      go.type = 'button';
      go.addEventListener('click', () => this.allerAuChoix(g.voie));
    }
    const stades = achetables.filter((c) => c.def.toStage);
    const autres = achetables.filter((c) => !c.def.toStage && !VOIE_IDS.has(c.def.id) && !(adnNeuf && categorieEvo(c.def) === 'adn'));
    if (stades.length) h('div', 'vx-now-row', 'Tu peux évoluer : ' + stades.map((c) => c.def.name).join(', ') + '.', el);
    if (adnNeuf) {
      const row = h('div', 'vx-now-row vx-now-choix', undefined, el);
      h('span', undefined, LIGNE_MAINTENANT_ADN, row);
      const go = h('button', 'vx-btn vx-now-go', 'Aller à l’ADN', row);
      go.type = 'button';
      go.addEventListener('click', () => this.allerALAdn());
    }
    if (autres.length) h('div', 'vx-now-row', autres.length + (autres.length > 1 ? ' mutations achetables' : ' mutation achetable') + ' : ' + autres.slice(0, 4).map((c) => c.def.name).join(', ') + (autres.length > 4 ? ', …' : '') + '.', el);
  }

  private updateEvolution(state: GameState): void {
    { const R = brainR(state); setText(this.evoStage, 'Stade ' + state.evo.stage + ', ' + (STAGE_NAMES[state.evo.stage] || '') + '. Cerveau ' + (2 * R + 1) + ' x ' + (2 * R + 1) + ', racines ' + this.prodRoots); }
    const voieEtat = new Map<string, string>();
    const vue = voiesVue(state);
    for (const g of vue) {
      for (const o of g.options) voieEtat.set(o.id, o.etat);
      const bx = this.voieBoxes.find((x) => x.voie === g.voie);
      if (bx) {
        setText(bx.note, g.choisie ? g.note : state.evo.stage >= g.stade ? 'Un seul choix, à faire maintenant. Il ferme l’autre voie sur cette planète.' : 'Un seul choix, ouvert au stade ' + g.stade + ' (' + (STAGE_NAMES[g.stade] || '') + '). Il fermera l’autre voie sur cette planète.');
        const etat = g.choisie ? 'fait' : state.evo.stage >= g.stade ? 'ouvert' : 'futur';
        setText(bx.tag, etat === 'fait' ? 'Choix fait : ' + g.choisie : etat === 'ouvert' ? 'À choisir' : 'Stade ' + g.stade + ' requis');
        if (bx.box.dataset.etat !== etat) {
          bx.box.dataset.etat = etat;
          bx.box.style.order = etat === 'ouvert' ? '0' : etat === 'futur' ? '1' : '2';
        }
      }
      // le lien de la carte de stade dit où en est le choix
      const stadeCarte = this.evoCards.find((c) => c.def.toStage === g.stade);
      if (stadeCarte && stadeCarte.lien) {
        const paire = g.options.map((o) => o.name).join(' ou ');
        setText(stadeCarte.lien, g.choisie ? 'Voie prise : ' + g.choisie : state.evo.stage >= g.stade ? 'Choisir : ' + paire : 'Voir le choix : ' + paire);
      }
    }
    const achetables: EvoCard[] = [];
    for (const c of this.evoCards) {
      const def = c.def;
      const lvl = state.evo.levels[def.id] || 0;
      const maxed = def.maxLevel !== undefined && lvl >= def.maxLevel;
      const done = (!def.repeatable && state.evo.done.includes(def.id)) || maxed;
      setText(c.name, def.name + (def.repeatable ? ', niveau ' + lvl + (def.maxLevel !== undefined ? ' sur ' + def.maxLevel : '') : ''));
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
      const closed = !done && voieEtat.get(def.id) === 'exclue';
      if (done) { st = maxed ? 'Niveau maximal' : 'Acquise'; cls = 'vx-st-done'; }
      else if (closed) { st = raisonExclue(state, def.id); cls = 'vx-st-lock'; }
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
          if (chips[i]) {
            // combien il manque de chaque matière
            // carte de stade : la matière garde son nom (sinon « manque 60 » ne dit pas quoi), le manque s’ajoute à côté
            let sm = chips[i].querySelector<HTMLElement>(def.toStage ? 'small.vx-miss' : 'small');
            if (!sm) sm = h('small', 'vx-miss', undefined, chips[i]);
            setText(sm, l && (!stageLow || !!def.toStage) ? 'manque ' + fmt(Math.ceil(n - state.stock[id])) : '');
          }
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
        } else if (lack) { st = 'Trop cher : voir ce qui manque'; cls = 'vx-st-poor'; }
        else { st = r.reason || 'Indisponible'; cls = 'vx-st-lock'; }
      }
      {
        let lm: LigneMethane | null = null;
        if (!done && !closed) { try { lm = ligneMethane(methaneBudget(state, def.id)); } catch { /* rien */ } }
        if (c.meth.hidden !== !lm) c.meth.hidden = !lm;
        if (lm) {
          const k = lm.texte + '|' + lm.conseil;
          if (c.meth.dataset.k !== k) {
            c.meth.dataset.k = k;
            c.meth.textContent = '';
            h('div', 'vx-meth-txt', lm.texte, c.meth);
            h('div', 'vx-meth-tip', lm.conseil, c.meth);
          }
        }
      }
      setText(c.status, st);
      if (c.status.className !== 'vx-card-status ' + cls) c.status.className = 'vx-card-status ' + cls;
      setClass(c.root, 'vx-card-done', done);
      setClass(c.root, 'vx-card-ok', can);
      setClass(c.root, 'vx-card-lock', cls === 'vx-st-lock' && !closed);
      setClass(c.root, 'vx-card-excl', closed);
      if (c.btn.hidden !== done) c.btn.hidden = done;
      if (c.btn.disabled !== !can) c.btn.disabled = !can;
      if (can && !done) achetables.push(c);
      if (!can && this.voieArme && this.voieArme.id === def.id) this.desarmerVoie();
    }
    for (const cu of this.catsEvo) {
      const cs = this.evoCards.filter((c) => categorieEvo(c.def) === cu.id);
      const acq = cs.filter((c) => (state.evo.levels[c.def.id] || 0) > 0 && (c.def.maxLevel === undefined || (state.evo.levels[c.def.id] || 0) >= c.def.maxLevel) || (!c.def.repeatable && state.evo.done.includes(c.def.id))).length;
      const dispo = achetables.filter((c) => categorieEvo(c.def) === cu.id).length;
      const neuf = cu.id === 'adn' && dispo > 0 && this.adnJamaisAchete(state);
      const k = acq + '|' + dispo + '|' + (neuf ? 'n' : '');
      if (k === cu.key) continue;
      cu.key = k;
      setText(cu.count, compteurCategorie(acq, cu.total));
      // l'ADN jamais dépensé : un repère plus parlant que « disponibles », jusqu'au premier rang acheté
      setText(cu.badge, neuf ? PASTILLE_ADN + ' achetable' : dispo > 0 ? dispo + (dispo > 1 ? ' disponibles' : ' disponible') : '');
      setClass(cu.badge, 'vx-evo-cat-neuf', neuf);
      cu.badge.hidden = dispo === 0;
    }
    this.updateEvoNow(state, vue, achetables);
  }

  /** Badge météo du bandeau et voile de rendu : ne touche au DOM que si l'état change. */
  /** Barre de vie du boss en haut de l'écran : nom, jauge et pourcentage ; cachée quand aucun boss n'est là. */
  private updateBoss(state: GameState): void {
    const b = bossBarre(state);
    if (b === null) {
      if (!this.bossEl.hidden) { this.bossEl.hidden = true; this.bossKey = ''; this.msgs.classList.remove('vx-msgs-inverse', ...PLACES_MSGS.filter(Boolean)); this.placerMsgs(); }
      return;
    }
    if (this.bossEl.hidden) { this.bossEl.hidden = false; this.msgs.classList.remove('vx-msgs-inverse', ...PLACES_MSGS.filter(Boolean)); this.placerMsgs(); }
    const restants = humainsRestantsHorsBoss(state);
    const key = restants + '|' + b.type + ':' + b.etat + ':' + b.pct + ':' + b.autres + ':' + b.nacelles.map((v) => Math.ceil(v * 4)).join('') + ':' + (b.cuve === null ? '' : Math.round(b.cuve * 50));
    if (key === this.bossKey) return;
    this.bossKey = key;
    if (this.bossNac.hidden !== (b.nacelles.length === 0)) this.bossNac.hidden = b.nacelles.length === 0;
    if (b.nacelles.length > 0) {
      const vivantes = b.nacelles.filter((v) => v > 0).length;
      while (this.bossNac.childElementCount < b.nacelles.length) h('i', undefined, undefined, this.bossNac);
      while (this.bossNac.childElementCount > b.nacelles.length) this.bossNac.lastElementChild?.remove();
      for (let i = 0; i < b.nacelles.length; i++) {
        const pip = this.bossNac.children[i] as HTMLElement;
        const v = b.nacelles[i];
        setClass(pip, 'vx-mort', v <= 0);
        pip.style.setProperty('--nac', v.toFixed(2));
      }
      this.bossNac.title = vivantes > 0
        ? vivantes + ' nacelle' + (vivantes > 1 ? 's' : '') + '-canon encore en état : l’enveloppe est protégée. Chaque nacelle détruite lui retire une capacité (bombes, parachutistes, projecteur, canons).'
        : 'Toutes les nacelles sont tombées : l’enveloppe est à nu.';
    }
    if (this.bossCuve.hidden !== (b.cuve === null)) this.bossCuve.hidden = b.cuve === null;
    if (b.cuve !== null) {
      this.bossCuveFill.style.width = (b.cuve * 100).toFixed(0) + '%';
      this.bossCuve.title = b.type === 'excavatrice' ? 'Benne de l’Excavatrice-pilleuse : ' + Math.round(b.cuve * 100) + ' % pleine. Abats-la : sa benne te rend toute la récolte qu’elle a détournée.' : 'Cuve de la Pompe-vampire : ' + Math.round(b.cuve * 100) + ' % pleine. Détruis-la avant qu’elle soit pleine pour récupérer l’essentiel de ce qu’elle t’a pris.';
      setClass(this.bossCuve, 'vx-pleine', b.cuve >= 0.999);
    }
    setText(this.bossPct, b.pct + ' %');
    setText(this.bossHum, restants > 0 ? restants + (restants > 1 ? ' humains' : ' humain') : '');
    // nom et état (« Rouleau-forge (blindé) ») ; si la ligne est trop étroite (téléphone), le nom seul vaut mieux qu'un état coupé en « (SOUP… » (l'état reste dans l'infobulle et la ligne de consigne)
    const plein = b.nom + (b.etat !== '' ? ' (' + b.etat + ')' : '') + (b.autres > 0 ? ' +' + b.autres : '');
    const nomKey = plein + '|' + restants + '|' + b.pct.toString().length + '|' + window.innerWidth;
    if (nomKey !== this.bossNomKey) {
      this.bossNomKey = nomKey;
      setText(this.bossName, plein);
      if (b.etat !== '' && this.bossName.scrollWidth > this.bossName.clientWidth + 1) setText(this.bossName, b.nom + (b.autres > 0 ? ' +' + b.autres : ''));
      this.bossName.title = plein;
    }
    this.bossHum.title = restants > 0 ? restants + (restants > 1 ? ' humains restants' : ' humain restant') + ' dans l’assaut' : '';
    this.bossFill.style.width = (b.frac * 100).toFixed(1) + '%';
    setClass(this.bossEl, 'vx-critique', b.critique);
    setClass(this.bossEl, 'vx-croiseur', b.type === 'croiseur');
    setClass(this.bossEl, 'vx-zeppelin', b.type === 'zeppelin');
    setClass(this.bossEl, 'vx-rouleau', b.type === 'rouleau');
    setClass(this.bossEl, 'vx-gyrodyne', b.type === 'gyrodyne');
    setClass(this.bossEl, 'vx-moissonneuse', b.type === 'moissonneuse');
    setClass(this.bossEl, 'vx-phare', b.type === 'phare');
    setClass(this.bossEl, 'vx-pompe', b.type === 'pompe');
    setClass(this.bossEl, 'vx-regie', b.type === 'regie');
    setClass(this.bossEl, 'vx-portique', b.type === 'portique');
    setClass(this.bossEl, 'vx-excavatrice', b.type === 'excavatrice');
    setClass(this.bossEl, 'vx-soupape', b.etat === 'soupape ouverte' || b.etat === 'scie surchauffée' || b.etat === 'lanterne exposée' || b.etat === 'antenne repliée' || b.etat === 'roue bourrée, exposée');
    setClass(this.bossEl, 'vx-protege', b.nacelles.some((v) => v > 0));
    this.bossEl.setAttribute('aria-valuenow', String(b.pct));
    this.bossEl.setAttribute('aria-label', b.nom + ', ' + b.pct + ' % de vie');
  }

  private updateMeteo(state: GameState): void {
    const b = meteoBadge(state);
    const key = b ? b.etat + b.text : '';
    if (key === this.meteoKey) return;
    this.meteoKey = key;
    this.meteoEl.hidden = !b;
    if (b) {
      setText(this.meteoEl, b.text);
      this.meteoEl.title = b.title;
      this.meteoEl.className = 'vx-meteo vx-' + b.etat;
      this.meteoEl.setAttribute('aria-label', b.title);
    }
    const veil = b && b.etat === 'actif' && b.kind !== 'meteores' && b.kind !== 'eclipse';
    if (veil && b && b.kind !== 'meteores' && b.kind !== 'eclipse') this.veilEl.style.background = VOILE[b.kind];
    setClass(this.veilEl, 'vx-on', !!veil);
  }

  /** Force une mise à jour immédiate du panneau Évolution (après un achat). */
  refreshEvolution(state: GameState): void { if (this.open === 'evolution') this.updateEvolution(state); }
}

/** Place du bandeau du bac à sable au-dessus du bas de l'écran (pixels), et sa hauteur prévue. */
export const BANDEAU_BAC_BAS = 84;
export const BANDEAU_BAC_HAUT = 24;
/**
 * De combien remonter le bandeau du bac à sable pour un élément dont le haut est à `haut` pixels et le bas à `bas` pixels
 * au-dessus du bas de l'écran : 0 s'il ne touche pas la bande du bandeau, sinon de quoi passer juste au-dessus.
 */
export function decalageBandeau(haut: number, bas: number): number {
  if (!(haut > bas)) return 0;
  if (bas >= BANDEAU_BAC_BAS + BANDEAU_BAC_HAUT || haut <= BANDEAU_BAC_BAS - 2) return 0;
  return Math.max(0, Math.ceil(haut + 6 - BANDEAU_BAC_BAS));
}

/** Nom lisible d'un nœud épuisé, pour les messages. */
export function nodeLabel(kind: NodeKind): string {
  switch (kind) {
    case NodeKind.Arbre: return 'Arbre';
    case NodeKind.GisementFer: return 'Gisement de fer';
    case NodeKind.GisementOr: return 'Gisement d’or';
    case NodeKind.EventMethane: return 'Évent de méthane';
    case NodeKind.VeineIchor: return 'Veine d’ichor';
    default: return 'Nœud';
  }
}
