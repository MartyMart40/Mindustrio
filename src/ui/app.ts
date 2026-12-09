/**
 * Point d'entrée de l'interface : construit le DOM, fait tourner la boucle,
 * traduit les gestes du joueur en commandes pour la simulation.
 */
import { gesteVerbe } from './geste';
import { ARCHE, FANAL, METEO, METEO_WARN, ADAPTS, PULSIONS, BOONS, GENES, PALIERS, SITES, SITE_RULES, biomeOf, ANIMALS, CONQUEST, CREATURES, MYCELIUM_SPACING, POCHE_SPILL, ORGAN_ORDER as ALL_ORGANS, OUTPOST, EVOLUTIONS, HUMANS, BOSS, estBoss, NODULE_RESERVE, ITEMS, ITEM_ORDER, NODES, ORGANS, ORGAN_ORDER, RECIPES, STAGE_NAMES, TENTACLE } from '../content/content';
import { TPS, Terrain, tkey, tkeyX, tkeyY } from '../sim/types';
import type { CibleEpargne, CmdResult, Command, Cost, CreatureId, Difficulty, Fx, GameState, GrowthPlan, Organ, OrganId, PostureId, Pt } from '../sim/types';
import { canSwarm } from '../sim/planet';
import { estNuit } from '../sim/noctule';
import { zonesBrouillage } from '../sim/brouilleur';
import { planetName, targetList } from './planet';
import { BAC_SAVE_KEY, DEFI_SAVE_KEY, SAVE_PRINCIPALE_KEY, cleDeSauvegarde, derniersJours, ecrireHistorique, enregistrerScore, lireHistorique } from './defiJour';
import type { InfoDefiAccueil, PartieKind, ResultatDefi } from './defiJour';
import { BacPanel, VITESSES_BAC, actionVisee, resumeBac, texteVisee, vitesseSuivanteBac } from './bacUi';
import type { Visee } from './bacUi';
import type { BacAct } from '../sim/types';
import { dateLocale, graineDuJour, modDe, modDuJour, nombreEspaces, scoreDe, terminerDefi } from '../sim/defi';
import { organFacts } from './codex';
import { COMFORT_TOUCH_MIN, FOCUS_MS, decisionZoomConfort, focusText, nextOrgan, orderedOrgans, soucis, souciSuivant } from './trouver';
import { pointSurTapis } from './guideCible';
import { marquesDuGuide, premierEmplacement } from './marques';
import { AUCUN_GISEMENT, LIBELLE_AUTRE, estGisement, genreDeCible, gisementSuivant, gisementsVoulus, texteGisement } from './gisements';
import type { Gisement } from '../sim/gisements';
import { TuneSheet, idleReason, organRate, tunable, tuneSummary } from './reglage';
import { markDone, tutorialActive, uiState, unguardedNodule } from './objectives';
import { ADN_FOSSILE_KEY, ADN_PREMIER_KEY, ADN_RANG_KEY, aideVue, fossileProche, noterAide, texteFossileCapte, texteFossileProche, textePremierAdn, textePremierRang } from './adnAide';
import { rangsAdn } from '../sim/adn';
import { warning } from './defense';
import { Losses, waveSummary } from './pertes';
import { GROUPE_ANNULE, waveShort } from './messages';
import { methaneBudget } from '../sim/evolution';
import { conseilStade3 } from './methane';
import { getPref, isCoarse, setPref } from './confort';
import { GardeFluidite } from './gardeFluidite';
import { PAUSE_APRES_SAUT_MS, fenetreVide, noteSaut } from './saccadeResolution';
import { avecEclipse, cycleForce, forceMeteo, teinteCycle } from '../render/cielMath';
import { eclipseEnCours, forceEclipse } from '../sim/eclipse';
import { normStyle, paramsStyle } from '../render/style';
import { niveauBourgeon } from '../render/bourgeon';
import { PosPrecedentes } from '../render/posPrecedentes';
import { qualiteEvo } from '../render/evolutionVisuelle';
import { AmbianceCiel } from '../render/ambianceCiel';
import { niveauAmbianceCiel } from '../render/ambianceCielMath';
import { Ciel, VOILE_CHAUD, VOILE_FLASH, VOILE_NUIT, VOILE_ORAGE } from '../render/ciel';
import { normMode } from '../render/couleurs';
import type { ModeCouleurs } from '../render/couleurs';
import { formeCerveau } from '../render/cerveau';
import { QUALITY, fxSettings, plafondDensite, qualitySettings } from './qualite';
import { DIRECT_BIENVENUE, DIRECT_VU_KEY, VIBRE_ANNULE, VIBRE_LOT, VIBRE_PLAN, VIBRE_POUSSE, VIBRE_TRACE, astuceApresPose, boutonAnnulerOrgane, departGlisser, doubleToucher, facteurZoomDoigt, gesteAuMouvement, modeDoigt, poseDirecte } from './tactile';
import type { ModeDoigt } from './tactile';
import { DECALE_VISEE_PX, PEINTURE_ARME_MS, PEINTURE_MAX, boutonAnnulerLot, defilementBord, etiquetteGlisse, lotPeinture, messageLot, peintureArmable, tuilesEntre } from './rapide';
import { vibre } from './vibre';
import { LINE_SNAP_TILES, countSubtree, isGhostConfirm, pickRemovable, poseText, removalText, snapFree } from './pose';
import type { Retrait } from './pose';
import { commandeConsigne, commandeDrapeauGeneral, commandeDrapeauPropre, consigneModel, consignesAuxAutres } from './consignes';
import { avertissementEpargne, cibleOrgane, conseilTropCher, nonPayable } from './epargneUi';
import { nomCible, raisonRefus } from '../sim/epargne';
import { AUTO, planRemplacer, pointDuCamp } from '../sim/auto';
import { cibleDeSiege } from './conquete';
import { LIBELLE_POUSSER_PLUTOT, bilanGeste, gesteDuGuide, gesteSpawner, messageRegle, texteGeste } from './auto';
import type { Geste } from './auto';
import { apercuDuGeste, boiteCadrable, boiteVisible, cadrerApercu } from './apercu';
import type { Vue } from './apercu';
import { capturerPlan, planColler, reglagesDuPlan } from '../sim/plans';
import type { CollePlan, PlanItem } from '../sim/plans';
import { ajouterPlan, bilanColle, ecrireCarnet, libelleColler, libelleCopier, lireCarnet, planCourant, planSuivant, resumePlan, texteColle } from './plans';
import { annonceArrivee, attenuationVoile, heritageMessage, meteoMessage, premierePhrase } from './regles';
import { apparenceCourante } from '../render/teintes';
import { FICHE_REFRESH_FRAMES, INSPECT_SNAP_PX, MAP_HOLD_MS, nextInList, nextLabel, pickTouch, splitLines } from './fiche';
import type { TouchMemory } from './fiche';
import type { FicheModel } from './fiche';
import { RETRAIT_ANNULE_S, UNDO_REFRESH_FRAMES, boutonAnnuler, boutonAnnulerRetrait, retraitDirect, compteARebours, ligneFiche, messageAnnule } from './annulation';
import { barrePont, conseilPont, indiceTerrain, libellePont, lignesPont } from './pontUi';
import { planPont } from '../sim/pont';
import { planRuche, ruchesEnVol } from '../sim/ruche';
import { archeAncre, estNoyauArche, planArche, racinesArche } from '../sim/arche';
import { barreArche, centreArche, conseilArche, conseilStadeArche, libelleArche, lignesArche, toucheArche } from './archeUi';
import { krakenVivant, planKraken } from '../sim/kraken';
import { conseilEscadrille } from './escadrilleUi';
import { conseilVolantHumain } from './lanceCielUi';
import { annonceTempete, barreCyclone, conseilTempete, libelleCyclone, lignesTempete, pastilleCyclone } from './tempeteUi';
import { planCyclone, reineTempete } from '../sim/tempete';
import { annonceNueeMere, conseilNueeMere, pastilleNueeMere } from './nueeMereUi';
import { barreKraken, conseilKraken, conseilKrakenEclos, conseilStadeKraken, grandLacRelie, libelleKraken, lignesAbysse } from './krakenUi';
import { commandeToucher, conseilRalliement, ligneRalliement, messagePose, MESSAGE_LEVE } from './ralliementUi';
import { barreRuche, conseilRuche, conseilStadeRuche, libelleRuche, lignesRuche } from './rucheUi';
import { planVessie } from '../sim/vessie';
import { conseilFanal, conseilStadeFanal, lignesFanal } from './fanalUi';
import { barreVessie, conseilStadeVessie, conseilVessie, libelleVessie, lignesVessie } from './vessieUi';
import { PICK_FAIL, isConfirmTap, pickOrigin, planLabelText, prefereCerveau, proposalText } from './pousse';
import type { Proposition } from './pousse';
import { stalePointerIds } from './pointeurs';
import { toucheSeuleFermeEncart } from './focus';
import { suivreEntree } from './entree';
import { ASSAULT_MAX_SPEED, SPEEDS, effectiveSpeed, glideAt, nextSpeed, shakeScale } from './rythme';
import type { Glide, PosePref } from './rythme';
import { CHUNK, NodeKind } from '../sim/types';
import { applyCommand, createGame, tick } from '../sim/sim';
import { deserialize, serialize } from '../sim/save';
import { appliquerEntrees, encoderProgression, degeler, geler, gele, lireEntrees } from './progression';
import type { Entrees } from './progression';
import { apercuAnnulation, isBrainTile, planGrowth } from '../sim/tentacles';
import { canPlaceOrgan } from '../sim/organs';
import { brainR, brainSize, lashRange, maxRoots, noduleSector, rootCount } from '../render/brain';
import { Camera } from '../render/camera';
import { observerRencontres } from './bestiaire';
import { reinitialiserConseils } from './conseils';
import { echapDansChamp, espaceActiveBouton, estChampDeSaisie } from './focus';
import { Bulles, contexteBulle, nouveautesVues } from './bulles';
import { SessionPhoto, composerPrise, dateDuJour, dessinerChaleur, echelleSortie, etatInitial, heureForcee, unitesChaudes } from './modePhoto';
import { InterfacePhoto } from './modePhotoUi';
import { bandeauLignes, boiteEnglobante, cadrer, margePour, nomFichier, preparerEnregistreur, proposer, tuilesColonie } from './photo';
import { Minimap } from '../render/minimap';
import { Renderer } from '../render/renderer';
import { Juice } from '../render/juice';
import { drawMinimapSites, siteLines, siteNear } from '../render/sites';
import { ORGAN_SHAPES } from '../render/shapes';
import type { Overlay } from '../render/renderer';
import { compass, fmt, fmtDuration, fmtTime, h, num } from './dom';
import { brancherSonsInterface } from './sonsInterface';
import { Sfx } from './audio';
import { SuiviBibittes } from './bibittesSon';
import { Cinematique } from './cinematique';
import { CarteGalactique } from './carteGalactique';
import { ecrireRecords, jouerVoyage, lireRecords, noterConquete } from './galaxie';
import { Suivi, bandePhoto, construireRecap, ecrirePhoto, evenementDe, idJournal, lirePhoto } from './recapPlanete';
import type { Releve } from './recapPlanete';
import { EcranRecap } from './recapPlaneteUi';
import { couleurColonie } from './galaxieDessin';
import { conquestStatus } from '../sim/planet';
import { jouerChute } from './chute';
import { montrerHistoire } from './histoire';
import type { Palette } from './cinematique';
import { planetReport } from './bilan';
import { reglagesAmbiance } from '../render/ambiance';
import { reglagesEau } from '../render/eau';
import { ecrireMemoire, lireMemoire, verifier } from './hautsFaits';
import { suiviAssautVide, suivreAssautReplie } from './replie';
import { Hud, nodeLabel } from './hud';
import { TOOL_KEYS, TOUCHES_ACTIONS, TOUCHES_PANNEAUX, TOUCHES_VUE, directionCurseur } from './raccourcis';
import { sonsBoss } from './sonsBoss';
import { preavisBoss, bossAnnonce, bossArrivee, bossChute, bossConseil, bossConseilAerien, bossConseilReseau, bossConseilNuit, bossConseilStock, bossConseilRalliement, bossRepartTexte, bossConseilRecolte, branchesFragilesIndice, recompenseTexte } from './boss';
import { PHASE_NOMS, garnison, phaseForteresse } from './siege';
import { costWords, neg } from './widgets';
import { CONSEIL_CONVOI, GROUPE_CONVOI, aDesBibittesDAttaque, convoiAnnonceJournal, convoiAnnonceTexte, convoiArriveTexte, convoiBilan, convoiCamionTexte } from './convoi';
import { cibleRepere } from '../render/convoi';
import { cibleVoir, fragmentLePlusProche } from '../render/meteores';
import { CONSEIL_ECLIPSE, ECLIPSE_DEBUT_TEXTE, ECLIPSE_FIN_TEXTE, GROUPE_ECLIPSE, eclipseAnnonceJournal, eclipseAnnonceTexte } from './eclipseUi';
import { CONSEIL_METEORES, FRAGMENT_PRIS_TEXTE, GROUPE_METEORES, fragmentRelieTexte, impactTexte, meteoresAnnonceJournal, meteoresAnnonceTexte, meteoresFinTexte } from './meteores';
import type { TipLine, Tool } from './hud';

const SAVE_KEY = SAVE_PRINCIPALE_KEY;
/** quelle sauvegarde était active à la dernière écriture (« defi » ou « principale ») : c'est celle qu'on rouvre */
const ACTIF_KEY = 'voracine.actif.v1';
/** début de l'assaut en cours, et début de l'assaut d'avant : pour revenir en arrière après une défaite */
const WAVE_KEY = 'voracine.assaut.v1';
const PREV_KEY = 'voracine.assautPrec.v1';
const AUTOSAVE_MS = 60000;
const MAX_TICKS_PER_FRAME = 12;
/** en départ automatique, le cerveau est préféré s'il ne coûte pas plus que ce nombre de tuiles en plus */
const BRAIN_BONUS = 4;

interface TestHook { readonly proposal: Proposition | null; readonly overlay: Overlay; readonly state: GameState; readonly cam: Camera; readonly tool: Tool; readonly renderer: Renderer; readonly juice: Juice; readonly carte: CarteGalactique; readonly recap: EcranRecap; readonly cine: { readonly busy: boolean; readonly rafs: number; readonly gray: boolean; readonly started: number }; readonly quality: number; readonly speed: number; readonly perf: { draw: number; draws: number; tick: number; ticks: number; frame: number; frames: number }; setSpeed(n: number): void; newGame(seed?: number): void; newBac(planete: number, stade: number, seed?: number): void }
/** données conservées par le rechargement à chaud de la page publiée */
interface HotData { save?: string; speed?: number }
interface HotApi { snapshot?(fn: () => HotData): void; ready?(fn: (data?: HotData | null) => void): void; data?: HotData | null }
declare global { interface Window { __voracine?: TestHook; claude?: { hot?: HotApi } } }

export function mount(root: HTMLElement): void {
  // la visionneuse d’Artifact répond plus tard : on demande la capacité d’enregistrement dès le départ
  void preparerEnregistreur();
  root.textContent = '';
  const wrap = h('div', 'vx-root', undefined, root);
  const canvas = h('canvas', 'vx-canvas', undefined, wrap);
  canvas.tabIndex = -1;

  const cam = new Camera();
  const renderer = new Renderer(canvas);
  const juice = new Juice();
  const cine = new Cinematique(wrap, canvas, { lowDetail: () => renderer.lowDetail, recenter: () => { cam.x = game.brain.x + 0.5; cam.y = game.brain.y + 0.5; } });
  // carte galactique (Menu, accueil) et voyage de la comète à l'essaimage : purement visuel, lit l'état sans y toucher
  const carte = new CarteGalactique(wrap, {
    etat: () => ({ actuelle: game ? game.planet || 1 : 1, conquise: !!game && game.conquered === true, tics: game ? game.tick : 0, tps: TPS, records: lireRecords() }),
    style: () => normStyle(getPref('style')),
    mode: () => normMode(getPref('couleurs')),
    apparence: () => apparenceCourante(),
    leger: () => renderer.lowDetail || getPref('qualite') === 'basse',
    reduit: () => getPref('effets') === 'reduits' || (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })(),
    nappe: (on) => { try { sfx.setNappeSpatiale(on); } catch { /* rien */ } },
    son: (nom) => { try { sfx.play(nom); } catch { /* rien */ } },
  });
  // récapitulatif de planète : journal léger de la planète en cours (localStorage, à part de la sauvegarde) et écran montré à l'essaimage
  const suiviRecap = new Suivi();
  const recapUi = new EcranRecap(wrap);
  const releveRecap = (): Releve => ({ sorte: game.bac !== undefined ? 'bac' : game.defi !== undefined ? 'defi' : 'principale', graine: game.seed, planete: game.planet || 1, t: Math.max(0, game.tick / TPS), biomasse: game.stats.absorbed.biomasse || 0, tues: game.stats.humansKilled || 0 });
  let chutant = false; // la chute du cerveau-mère est à l'écran : le temps du jeu est suspendu, rien d'autre ne change
  let swarming = false; // le changement de monde de l'essaimage appelle setGame sans couper sa propre cinématique
  const jg = canvas.getContext('2d')!; // le même contexte que le moteur de rendu
  const minimap = new Minimap(168);
  minimap.canvas.className = 'vx-minimap-canvas';

  let game!: GameState;
  let speed = 1;
  let lastSpeed = 1;
  let tool: Tool = { kind: 'aucun' };
  const sfx = new Sfx();
  brancherSonsInterface(wrap, sfx);
  const voixBibittes = new SuiviBibittes();
  let dernierConseil = '';
  /** annonce météo déjà signalée au son (genre et début de l'épisode) */
  let annonceCle = '';
  const seenFx = new WeakSet<Fx>();
  let lastGrown = 0, lastAbsorbed = 0, wasFamine = false, lastR = 0;
  let memSave: string | null = null;
  let memDefi: string | null = null;
  let memBac: string | null = null;
  /** la partie séparée à laquelle appartient un état : principale, défi du jour ou bac à sable */
  const kindDe = (st: GameState): PartieKind => (st.bac !== undefined ? 'bac' : st.defi !== undefined ? 'defi' : 'principale');
  let lastAutosave = performance.now();
  /** instant de la dernière écriture réussie de la partie (jamais : -Infinity), pour ne pas sauter l'écriture de pagehide à tort */
  let lastWrite = -Infinity;
  let defeatShown = false;
  const hautsFaits = lireMemoire();
  let hautsFaitsTick = -1e9;
  // haut fait « Le calme dans la tempête » : l'interface est-elle restée repliée pendant tout l'assaut ?
  const suiviReplie = suiviAssautVide();
  let suiviReplieTick = 0;
  // après un import, ce que la partie importée a déjà accompli est noté sans message
  let hautsFaitsMuets = false;
  let fatal = false;
  let version = 0; // augmente à chaque commande : invalide les aperçus
  const losses = new Losses();
  /** numéro du dernier assaut annoncé une minute à l'avance */
  let warnedWave = 0;

  const posPrec = new PosPrecedentes();
  const overlay: Overlay = {
    hover: null, plan: null, planFrom: null, planTo: null, planLabel: '', planFixed: false, planFinger: null, dragLabel: null, organ: null, ghost: null, colle: null, gestePlans: null, removeAt: null, organCheck: null,
    removeKeys: null, removeOrgan: 0, rangeOrgan: 0, selected: null, focus: null,
    prevX: posPrec.x, prevY: posPrec.y, alpha: 1, waveLabel: '',
    origin: null, originBrain: false, brainRange: false, rangeAt: null, goal: null, alertAt: null, armed: null, safeTop: 70, safeBottom: 80, sideW: 0, sideBottom: 70, cornerH: 0, showRoute: false, routeHints: false, showWave: false, free: null,
  };

  // ------------------------------------------------------------ sauvegarde
  let quotaWarned = false;
  const mem: Record<string, string | null> = {};
  /** Écrit dans le stockage local, avec repli en mémoire. Prévient une seule fois si le navigateur refuse. */
  function store(key: string, text: string): boolean {
    if (gele()) return false; // import de progression en cours : rien ne doit réécrire par-dessus
    mem[key] = text;
    try { window.localStorage.setItem(key, text); return true; } catch {
      if (!quotaWarned) {
        quotaWarned = true;
        hud.toast('Sauvegarde locale refusée par le navigateur (stockage plein ou bloqué). Ta partie n’est gardée que tant que cette page reste ouverte : ouvre le Menu et choisis Exporter pour en garder une copie en texte.', 'bad', undefined, 'quota');
      }
      return false;
    }
  }
  function fetchKey(key: string): string | null {
    try { const t = window.localStorage.getItem(key); if (t) return t; } catch { /* stockage indisponible */ }
    return mem[key] || null;
  }
  let onSaved: (() => void) | null = null;
  function writeSave(): boolean {
    if (!game || game.gameOver || fatal || gele()) return false;
    let text: string;
    try { saveView(); text = serialize(game); } catch { return false; }
    const kind = kindDe(game);
    if (kind === 'bac') memBac = text; else if (kind === 'defi') memDefi = text; else memSave = text;
    lastAutosave = performance.now();
    const ok = store(cleDeSauvegarde(game), text);
    store(ACTIF_KEY, kind);
    if (ok) lastWrite = performance.now();
    if (ok && onSaved) onSaved();
    return ok;
  }
  const gameTag = (st: GameState): string => st.seed + '|' + (st.planet || 1);
  /** Au début d'un assaut : l'instantané précédent recule d'un cran, le nouveau prend sa place. */
  /** `base` : texte déjà sérialisé de la partie, pour éviter une seconde sérialisation. */
  function writeWaveSave(base?: string): void {
    if (!game || game.gameOver || fatal || game.defi !== undefined || game.bac !== undefined) return; // le défi et le bac à sable n'ont pas d'instantané d'assaut : ceux de la partie principale restent intacts
    let text: string;
    try { if (base === undefined) saveView(); text = gameTag(game) + '\n' + (base ?? serialize(game)); } catch { return; }
    const prev = fetchKey(WAVE_KEY);
    if (prev) { mem[PREV_KEY] = prev; try { window.localStorage.setItem(PREV_KEY, prev); } catch { /* le repli en mémoire suffit */ } }
    mem[WAVE_KEY] = text;
    try { window.localStorage.setItem(WAVE_KEY, text); } catch { /* idem */ }
  }
  /** Instantané d'assaut utilisable : seulement s'il appartient à la partie courante (même graine, même planète). */
  function waveSave(): string | null {
    if (game && (game.bac !== undefined || game.defi !== undefined)) return null; // les instantanés d'assaut sont ceux de la partie principale
    for (const key of [PREV_KEY, WAVE_KEY]) {
      const t = fetchKey(key);
      if (!t) continue;
      const nl = t.indexOf('\n');
      if (nl > 0 && game && t.slice(0, nl) === gameTag(game)) return t.slice(nl + 1);
    }
    return null;
  }
  function clearWaveSaves(): void {
    for (const key of [PREV_KEY, WAVE_KEY]) { mem[key] = null; try { window.localStorage.removeItem(key); } catch { /* rien */ } }
  }
  /** Vue et vitesse rangées dans la partie, pour les retrouver au rechargement. */
  function saveView(): void {
    if (!game) return;
    uiState(game).view = { x: Math.round(cam.x * 100) / 100, y: Math.round(cam.y * 100) / 100, z: Math.round(cam.zoom * 10) / 10, v: speed || lastSpeed || 1 };
  }
  /** Sauvegarde de la partie `kind` (par défaut celle de la partie en cours). */
  function readSave(kind: PartieKind = game ? kindDe(game) : 'principale'): string | null {
    const key = kind === 'bac' ? BAC_SAVE_KEY : kind === 'defi' ? DEFI_SAVE_KEY : SAVE_KEY;
    try { const t = window.localStorage.getItem(key); if (t) return t; } catch { /* stockage indisponible */ }
    return kind === 'bac' ? memBac : kind === 'defi' ? memDefi : memSave;
  }
  function setGame(state: GameState): void {
    if (!swarming) { cine.cancel(); carte.annuler(); recapUi.fermer(); }
    game = state;
    voixBibittes.reset();
    emptyNod.clear(); hud.emptyNodules = 0;
    fatal = false;
    defeatShown = false;
    acc = 0;
    version++;
    posPrec.clear();
    overlay.plan = null; overlay.planFrom = null; overlay.removeKeys = null; overlay.removeOrgan = 0;
    overlay.origin = null; overlay.originBrain = false;
    previewKey = '';
    down = null; sel = null; overlay.selected = null; hud.hideFiche();
    bacVise = null; bacPanel.fermer();
    glideSt = null;
    proposal = null; picking = false; propKey = ''; gis = null; dernierSouci = 0;
    lastR = brainR(state);
    losses.reset(state); warnedWave = 0;
    // on repart toujours en vue libre : construire est un choix explicite
    tool = { kind: 'aucun' };
    canvas.dataset.tool = tool.kind;
    lastGrown = state.stats.segmentsGrown; lastAbsorbed = absorbedTotal(state); wasFamine = !!state.brain.famine;
    renderer.reset(state.seed, state.planet || 1);
    { const cy = cycleDefi(); renderer.forceCycle = cy; ciel.cycleForce = cy; }
    juice.reset();
    cam.x = state.brain.x + 0.5; cam.y = state.brain.y + 0.5;
    hud.resetGame();
    lastAutosave = performance.now();
    if (speed === 0) speed = lastSpeed || 1;
    goal = null; goalKey = ''; ghost = null; removal = null; remKey = ''; undo = null; undoOrg = null; undoRet = null; geste = null; vueAvant = null; colle = null; gesteRepos = 0; dernierAuto = 0;
    tune.close();
    overlay.goal = null; overlay.alertAt = null; overlay.armed = null;
    const v = uiState(state).view as { x?: number; y?: number; z?: number; v?: number } | undefined;
    if (v && typeof v.x === 'number' && typeof v.y === 'number' && typeof v.z === 'number' && state.tick > 0) {
      // partie reprise : on retrouve la vue et la vitesse laissées
      cam.x = v.x; cam.y = v.y; cam.zoom = Math.max(6, Math.min(44, v.z));
      if (typeof v.v === 'number' && (SPEEDS.includes(v.v) || (state.bac !== undefined && VITESSES_BAC.includes(v.v)))) { speed = v.v; lastSpeed = v.v; }
    } else frameStart();
  }
  /** Cadrage de départ : le cerveau et le bosquet le plus proche tiennent dans l'écran, même sur téléphone. */
  function refreshInsets(reserveTray = false): void {
    const ins = hud.insets(reserveTray);
    overlay.safeTop = ins.top; overlay.safeBottom = ins.bottom; overlay.sideW = ins.sideW; overlay.sideBottom = ins.sideBottom; overlay.cornerH = ins.cornerH; overlay.free = ins.free;
  }
  /**
   * Le bosquet (au moins trois arbres voisins) le plus proche du cerveau, en décalage de tuiles.
   * wx, wy : poids des deux axes, pour préférer ce qui tient dans un écran large ou haut.
   */
  function nearGrove(wx = 1, wy = 1): Pt | null {
    const b = game.brain;
    let best = 1e9, tx = 0, ty = 0;
    try {
      for (let dy = -22; dy <= 22; dy++) for (let dx = -22; dx <= 22; dx++) {
        if (dx * dx + dy * dy < 9) continue;
        const d = dx * dx * wx * wx + dy * dy * wy * wy;
        if (d >= best) continue;
        const nd = renderer.chunks.nodeAt(game, b.x + dx, b.y + dy);
        if (!nd || nd.kind !== NodeKind.Arbre || nd.amount <= 0) continue;
        let n = 0;
        for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) { const m = renderer.chunks.nodeAt(game, b.x + dx + ex, b.y + dy + ey); if (m && m.kind === NodeKind.Arbre) n++; }
        if (n < 3) continue;
        best = d; tx = dx; ty = dy;
      }
    } catch { best = 1e9; }
    return best >= 1e9 ? null : { x: tx, y: ty };
  }
  /** Zone libre de l'écran, ou un repli tant que l'interface n'est pas mesurée. */
  function freeArea(): { l: number; t: number; r: number; b: number } {
    return overlay.free && overlay.free.r - overlay.free.l > 120 && overlay.free.b - overlay.free.t > 100 ? overlay.free : { l: 0, t: overlay.sideBottom, r: cam.w, b: cam.h - overlay.safeBottom };
  }
  /** Le bosquet du départ : en paysage on en préfère un à l'est ou à l'ouest, en portrait au nord ou au sud. */
  function startGrove(): Pt | null {
    const fr = freeArea();
    return nearGrove(1 / Math.max(60, (fr.r - fr.l) / 2 - 10), 1 / Math.max(60, (fr.b - fr.t) / 2 - 4));
  }
  function frameStart(): void {
    try { refreshInsets(true); } catch { /* interface pas encore prête */ }
    const b = game.brain;
    cam.zoom = 22;
    // la zone que l'interface laisse libre (elle n'est pas centrée : barre d'outils en bas ou sur le côté)
    const fr = freeArea();
    const halfW = Math.max(60, (fr.r - fr.l) / 2 - 10), halfH = Math.max(60, (fr.b - fr.t) / 2 - 4);
    const gr = startGrove();
    if (!gr) return;
    const tx = gr.x, ty = gr.y;
    // on cadre le milieu entre le cerveau et le bosquet
    const need = Math.max((Math.abs(tx) / 2 + 4) / halfW, (Math.abs(ty) / 2 + 4) / halfH);
    cam.zoom = Math.max(11, Math.min(22, 1 / need));
    cam.x = b.x + 0.5 + tx / 2 - ((fr.l + fr.r) / 2 - cam.w / 2) / cam.zoom;
    cam.y = b.y + 0.5 + ty / 2 - ((fr.t + fr.b) / 2 - cam.h / 2) / cam.zoom;
    // quoi qu'il arrive, le cerveau reste dans la zone libre
    const m = 2.5 * cam.zoom;
    const bx = cam.sx(b.x + 0.5), by = cam.sy(b.y + 0.5);
    if (bx < fr.l + m) cam.x -= (fr.l + m - bx) / cam.zoom; else if (bx > fr.r - m) cam.x += (bx - fr.r + m) / cam.zoom;
    if (by < fr.t + m) cam.y -= (fr.t + m - by) / cam.zoom; else if (by > fr.b - m) cam.y += (by - fr.b + m) / cam.zoom;
  }
  function absorbedTotal(st: GameState): number {
    let n = 0;
    for (const id of ITEM_ORDER) n += st.stats.absorbed[id] || 0;
    return n;
  }
  function newGame(seed?: number, difficulty?: Difficulty, ecrire = true, chute = false): void {
    const s = seed === undefined ? ((Math.random() * 0x7fffffff) | 0) + 1 : seed | 0;
    // une partie de défi ou de bac à sable en cours est gardée telle quelle avant d'être quittée (elle a sa sauvegarde à elle)
    if (game && kindDe(game) !== 'principale' && !game.gameOver && !fatal && game.tick > 0) writeSave();
    setGame(createGame(s, { difficulty: difficulty || (game ? game.difficulty : undefined) || 'normal' }));
    clearWaveSaves();
    if (ecrire) writeSave();
    if (chute) { chutant = true; montrerHistoire(wrap, () => { chutant = false; chuteCerveau(); }); }
  }
  /**
   * Chute du cerveau-mère, au lancement d'une partie neuve ou à l'arrivée sur une nouvelle planète (jamais à la reprise
   * d'une sauvegarde). Purement visuelle : l'état du jeu est déjà celui de la partie neuve (tic 0), seule la simulation
   * attend la fin de l'image (`chutant`), sans toucher à la vitesse. Se lance aussi en Effets réduits, en version calme.
   */
  function chuteCerveau(passee = false): void {
    if (!jouerChute({ nouvellePartie: true, preference: getPref('chute') })) return;
    let eauProche = false;
    const b = game.brain;
    try {
      for (let dy = -6; dy <= 6 && !eauProche; dy++) for (let dx = -6; dx <= 6; dx++) {
        if (dx * dx + dy * dy <= 36 && renderer.chunks.terrainAt(game, b.x + dx, b.y + dy) === Terrain.Eau) { eauProche = true; break; }
      }
    } catch { eauProche = false; }
    const humains: { dx: number; dy: number }[] = [];
    for (const hu of game.humans.values()) {
      const dx = hu.x - (b.x + 0.5), dy = hu.y - (b.y + 0.5);
      if (dx * dx + dy * dy <= 100) humains.push({ dx, dy });
    }
    const bi = biomeOf(game.planet || 1);
    let mode: ModeCouleurs = 'normales';
    try { mode = normMode(getPref('couleurs')); } catch { mode = 'normales'; }
    chutant = true;
    cine.chute({
      reduit: reducedMotion() || getPref('effets') === 'reduits',
      centre: { x: cam.sx(b.x + 0.5), y: cam.sy(b.y + 0.5) },
      zoom: cam.zoom,
      k: (brainR(game) + 0.5) / 1.5,
      biome: bi.id, palette: bi.palette, eauProche, humains,
      forme: formeCerveau(game.evo.stage, 1), mode, graine: game.seed,
      passee,
      son: (nom) => sfx.play(nom),
      end: () => { chutant = false; },
    });
  }
  // ------------------------------------------------------------ défi du jour
  /** Résumé de deux ou trois lignes d'une partie sauvegardée, pour l'accueil. */
  function resumeDe(st: GameState): string {
    if (st.bac !== undefined) return resumeBac(st.planet || 1, st.evo.stage, st.seed, st.tick / TPS, fmtDuration);
    if (st.defi !== undefined) {
      return 'Défi du ' + st.defi.date + ' (' + modDe(st).nom + ')\n' + fmtDuration(st.tick / TPS) + ' de jeu, ' + nombreEspaces(scoreDe(st).total) + ' points' + (st.defi.fin !== undefined ? ', défi terminé' : '');
    }
    return planetName(st) + '\nStade ' + (STAGE_NAMES[st.evo.stage] || st.evo.stage) + '\n' + fmtDuration(st.tick / TPS) + ' de jeu, ' + (st.waves.number - 1) + ' assaut(s) survécu(s)\nGraine ' + st.seed;
  }
  /** Ce que l'accueil montre du défi : date, modificateur, meilleur score du jour, et l'autre partie à reprendre. */
  function infoDefi(): InfoDefiAccueil {
    const date = dateLocale();
    const m = modDuJour(date);
    const h = lireHistorique();
    const cur = kindDe(game);
    const info: InfoDefiAccueil = { date, modNom: m.nom, modDesc: m.desc, meilleur: h[date] ? h[date].score : null, courante: cur, autres: [] };
    for (const autre of ['principale', 'defi', 'bac'] as PartieKind[]) {
      if (autre === cur) continue;
      const t = readSave(autre);
      if (!t) continue;
      try {
        const st = deserialize(t);
        if (st && st.brain && st.segments && !st.gameOver) info.autres.push({ kind: autre, resume: resumeDe(st) });
      } catch { /* sauvegarde illisible : pas proposée */ }
    }
    return info;
  }
  /** Lance le défi du jour (ou celui de la date donnée, pour « Réessayer »). La partie en cours est d'abord sauvegardée, intacte. */
  function newDefi(date?: string): void {
    if (game && !game.gameOver && !fatal && game.tick > 0) writeSave(); // une partie encore vierge n'a rien à garder
    const d = date || dateLocale();
    setGame(createGame(graineDuJour(d), { difficulty: 'normal', defi: { date: d, mod: modDuJour(d).id } }));
    writeSave();
    chuteCerveau();
  }
  /** Lance un bac à sable : partie séparée, sur la planète et au stade choisis. La partie en cours est d'abord sauvegardée, intacte. */
  function newBac(planete: number, stade: number, seed?: number): void {
    if (game && !game.gameOver && !fatal && game.tick > 0) writeSave();
    const s = seed === undefined ? ((Math.random() * 0x7fffffff) | 0) + 1 : seed | 0;
    setGame(createGame(s, { difficulty: 'normal', planet: planete, bac: { stade } }));
    writeSave();
    chuteCerveau();
  }
  /** Reprend l'autre partie (principale, défi ou bac à sable) : la partie en cours est sauvegardée d'abord. Faux si elle est introuvable. */
  function reprendre(kind: PartieKind): boolean {
    if (kindDe(game) === kind) return true;
    const t = readSave(kind);
    if (!t) return false;
    let st: GameState;
    try { st = deserialize(t); } catch { return false; }
    if (!st || !st.brain || !st.segments || st.gameOver) return false;
    if (!game.gameOver && !fatal && game.tick > 0) writeSave();
    setGame(st);
    writeSave(); // marque cette partie comme la dernière active
    return true;
  }
  /** Fin de défi (20 minutes ou défaite) : score figé, meilleur du jour et historique mis à jour une seule fois. */
  function clotureDefi(st: GameState): ResultatDefi | null {
    const d = st.defi;
    if (d === undefined) return null;
    terminerDefi(st);
    const fin = scoreDe(st);
    const r = enregistrerScore(lireHistorique(), d.date, fin.total, d.mod);
    if (r.record) ecrireHistorique(r.hist);
    d.vu = true;
    return { date: d.date, modNom: modDe(st).nom, score: fin, record: r.record, avant: r.avant, jours: derniersJours(r.hist, d.date), defaite: st.gameOver };
  }
  /** Petite photo de la colonie pour le récapitulatif (même composition que la Photo de la colonie, sans bandeau), gardée à part. */
  function photoRecap(): string | null {
    if (!game || fatal) return null;
    const boite = boiteEnglobante(tuilesColonie(game));
    if (!boite) return null;
    const c0 = { x: cam.x, y: cam.y, zoom: cam.zoom };
    let url: string | null = null;
    try {
      // la colonie est cadrée dans une bande centrale au format paysage, seule gardée
      const bande = bandePhoto(cam.w, cam.h);
      const cadre = cadrer(boite, bande.w, bande.h, margePour(boite));
      cam.x = cadre.x; cam.y = cadre.y; cam.zoom = cadre.zoom;
      const couches = dessinerPourPhoto(performance.now() / 1000);
      const image = composerPrise({ source: renderer.canvas, couches, etat: { ...etatInitial(), cadre: false }, echelle: 1, lignes: { titre: '', detail: '' } });
      const b = bandePhoto(image.width, image.height);
      const petit = document.createElement('canvas');
      petit.width = 640; petit.height = 400;
      const g = petit.getContext('2d');
      if (g) { g.imageSmoothingQuality = 'high'; g.drawImage(image, b.x, b.y, b.w, b.h, 0, 0, 640, 400); url = petit.toDataURL('image/jpeg', 0.78); }
    } catch (e) {
      console.error(e);
    } finally {
      cam.x = c0.x; cam.y = c0.y; cam.zoom = c0.zoom;
    }
    if (url) ecrirePhoto({ id: idJournal(game.seed, game.planet || 1), url });
    return url;
  }
  /** Essaimage : d'abord le récapitulatif « Planète N conquise », puis (Continuer) le voyage vers la planète suivante. */
  function swarm(gene: string): CmdResult {
    let chk: CmdResult;
    try { chk = canSwarm(game); } catch (e) { chk = { ok: false, reason: e instanceof Error ? e.message : 'Essaimage impossible.' }; }
    if (!chk.ok) return chk;
    try {
      const rel = releveRecap();
      const journal = suiviRecap.clore(rel);
      const planete = game.planet || 1;
      const cs = conquestStatus(game);
      let biome = '';
      try { biome = biomeOf(planete).name; } catch { biome = ''; }
      const recap = construireRecap({
        planete, biome, tics: game.tick, tps: TPS, assauts: Math.max(0, (game.waves.number || 1) - 1), tues: game.stats.humansKilled || 0,
        bastions: cs.bastions, bastionsTotal: cs.bastionsTotal, biomasse: game.stats.absorbed.biomasse || 0, journal, record: lireRecords()[String(planete)],
        extras: { noctuleTues: game.noctuleTues, noctuleEclos: game.noctuleEclos, vessieAbattus: game.vessieAbattus, tireursEteints: game.tireursEteints, fanalTues: game.fanalTues, ralliementChutes: game.ralliementChutes, gazTues: game.gazTues },
      });
      const style = normStyle(getPref('style'));
      hud.close();
      setSpeed(0);
      recapUi.montrer({
        recap, journal, photo: lirePhoto(journal.id) ?? photoRecap(), style, contraste: normMode(getPref('couleurs')) === 'contraste',
        reduit: getPref('effets') === 'reduits' || reducedMotion(), couleur: couleurColonie(style),
      }, {
        continuer: () => { const r = essaimerVraiment(gene); if (!r.ok) { hud.toast(r.reason || 'Essaimage impossible.', 'bad'); if (speed === 0 && game && !game.gameOver) setSpeed(lastSpeed || 1); } },
      });
      return { ok: true };
    } catch (e) {
      console.error(e); // le récapitulatif ne doit jamais empêcher d'essaimer
      recapUi.fermer();
      return essaimerVraiment(gene);
    }
  }
  /** Fondu, changement de planète (l'état est réinitialisé en place), arrivée. */
  function essaimerVraiment(gene: string): CmdResult {
    let chk: CmdResult;
    try { chk = canSwarm(game); } catch (e) { chk = { ok: false, reason: e instanceof Error ? e.message : 'Essaimage impossible.' }; }
    if (!chk.ok) return chk;
    hud.close();
    sfx.play('essaim');
    setSpeed(0);
    const bc = game.brain;
    let depart: { nom: string; palette: Palette; water: number; planet: number } | undefined;
    try { const b0 = biomeOf(game.planet || 1); depart = { nom: planetName(game).replace(', ', ' : '), palette: b0.palette, water: b0.water, planet: game.planet || 1 }; } catch { depart = undefined; }
    // la chute s'enchaîne après l'arrivée (nom de la planète) au lieu de l'ouverture en iris ; pas si l'essaimage a échoué
    const swarmChute = jouerChute({ nouvellePartie: true, preference: getPref('chute') });
    let arrive = false;
    const milieu = (): { title: string; sub: string; gene: string; palette: Palette; water: number; planet: number } | null => {
      swarming = true;
      try {
        const r = command({ type: 'essaimer', gene } as Command, true);
        if (!r.ok) { hud.toast(r.reason || 'Essaimage impossible.', 'bad'); return null; }
        // les événements de la création de la planète sont jetés, sauf l'héritage réveillé : il garde son message à l'arrivée
        const herites = game.events.filter((e) => e.type === 'heritage').map((e) => (e as { id: string }).id);
        game.events.splice(0, game.events.length, ...game.events.filter((e) => e.type === 'heritage' || (e.type === 'evolution' && herites.includes(e.id))));
        (game as { ui?: unknown }).ui = {}; // nouvelle planète : objectifs, historique et vue repartent de zéro
        clearWaveSaves();
        suiviRecap.effacer(game.bac !== undefined ? 'bac' : game.defi !== undefined ? 'defi' : 'principale'); // le journal de la planète quittée s'efface
        setGame(game); // même objet, nouveau monde : tous les caches repartent de zéro
        setSpeed(0); // la vitesse revient à la fin de la séquence
        writeSave();
      } finally { swarming = false; }
      hud.toast('Nouvelle planète. Tu repars de zéro, avec un gène de plus.', 'good', undefined, 'planete');
      arrive = true;
      const bi = biomeOf(game.planet || 1);
      const gd = GENES.find((x) => x.id === gene);
      return { title: planetName(game).replace(', ', ' : '), sub: bi.desc, gene: gd ? 'Gène : ' + gd.name : '', palette: bi.palette, water: bi.water, planet: game.planet || 1 };
    };
    const fin = (passee = false): void => { try { const an = game && !game.gameOver ? annonceArrivee(game) : null; if (an) hud.toast(an.court, 'info', undefined, 'planete:regles', false, undefined, an.long); } catch { /* l’annonce reste facultative */ } if (speed === 0 && game && !game.gameOver) setSpeed(lastSpeed || 1); if (swarmChute && arrive && game && !game.gameOver) chuteCerveau(passee); };
    if (jouerVoyage(getPref('chute'))) {
      // carte galactique : la comète de spores file de la planète conquise à la suivante, puis la chute prend la suite
      carte.voyage({
        de: game.planet || 1,
        enchaine: swarmChute,
        phrase: 'L’essaim quitte ' + (depart ? depart.nom.replace(/^Planète/, 'la planète') : 'la planète') + '...',
        mid: () => { const r = milieu(); return r ? { titre: r.title, sub: premierePhrase(r.sub), gene: r.gene } : null; },
        end: fin,
      });
      return { ok: true };
    }
    cine.swarm({
      depart,
      enchaine: swarmChute,
      phrase: 'Le cerveau-mère s’arrache du sol…',
      center: () => ({ x: cam.sx(bc.x + 0.5), y: cam.sy(bc.y + 0.5) }),
      mid: milieu,
      end: fin,
    });
    return { ok: true };
  }
  function loadText(text: string): string | null {
    const bad = 'Ce texte n’est pas une sauvegarde valide. Colle le texte entier produit par Exporter, sans rien ajouter ni couper.';
    let st: GameState;
    try { st = deserialize(text.trim()); } catch { return bad; }
    if (!st || !st.brain || !st.segments || !st.stock) return bad;
    setGame(st);
    return null;
  }

  // ------------------------------------------------------------ commandes
  function command(cmd: Command, quiet = false): CmdResult {
    let r: CmdResult;
    // objectif d'épargne : un geste de la main du joueur reste permis, mais on prévient s'il entame la réserve
    let entame: string | null = null;
    if (game.epargne !== undefined) { try { entame = avertissementEpargne(game, cmd); } catch { entame = null; } }
    try { r = applyCommand(game, cmd); } catch (e) { r = { ok: false, reason: e instanceof Error ? e.message : 'Erreur.' }; }
    version++;
    if (r.ok && entame !== null) hud.toast(entame, 'info', undefined, 'epargne-entame');
    if (r.ok) { undo = null; undoOrg = null; undoRet = null; } // une autre action commence : le bouton « Annuler la pousse » s'efface (grow() le rearme)
    if (!r.ok && !quiet) { hud.toast(r.reason || 'Action impossible.', 'bad', undefined, 'cmd:' + (r.reason || '')); sfx.play('refus'); }
    else if (r.ok && cmd.type === 'organe') { sfx.play('organe'); juice.placed(cmd.x, cmd.y, cmd.organ); hud.fichePoseReussie(cmd.organ); }
    // un retrait voulu n'est pas une perte
    if (r.ok && cmd.type === 'retirer') losses.sync(game);
    if (r.ok && cmd.type !== 'evoluer') hud.dismissIntro();
    else if (r.ok && cmd.type === 'retirer') sfx.play('retire');
    return r;
  }
  /** vitesse choisie avant qu'un assaut la ramène à x1 (0 = rien à rendre) ; pas sauvegardée, purement d'interface */
  let vitesseAvantAssaut = 0;
  function setSpeed(n: number): void {
    speed = n;
    if (n > 0) lastSpeed = n;
  }
  /** Lève le drapeau de ralliement (bouton « Lever le drapeau »). */
  function leverDrapeau(): void {
    if (game.ralliement === undefined) return;
    if (command({ type: 'ralliement', pt: null }).ok) { hud.say(MESSAGE_LEVE, 'info', 'cmd:ralliement'); sfx.play('ui'); }
  }
  function selectTool(t: Tool, sansZoom = false): void {
    if (t.kind === 'organe' && game.evo.stage < ORGANS[t.organ].stage) {
      hud.toast('Stade ' + ORGANS[t.organ].stage + ' requis (' + STAGE_NAMES[ORGANS[t.organ].stage] + ').', 'bad', undefined, 'outil');
      return;
    }
    if (t.kind !== 'aucun' && !sansZoom && (tool.kind !== t.kind || t.kind === 'organe')) sfx.play('uiOutil');
    tool = t;
    // devant un organe très cher qu'on ne peut pas encore payer : un conseil, une seule fois, vers « Épargner »
    if (t.kind === 'organe' && game.epargne === undefined && !game.gameOver) {
      const c = cibleOrgane(t.organ);
      if (c !== null && nonPayable(game, t.organ) && raisonRefus(game, c) === null) adviseOnce('conseil-epargne', conseilTropCher(ORGANS[t.organ].name));
    }
    if (t.kind === 'ralliement') adviseOnce('conseil-ralliement', conseilRalliement());
    down = null;
    ghost = null; removal = null; remKey = ''; serie = false; geste = null; vueAvant = null; colle = null;
    proposal = null; picking = false; propKey = '';
    if (t.kind !== 'tentacule') gis = null;
    hud.dropToast('cmd:retirer'); hud.dropToast('depart'); hud.dropToast('depart-refus');
    if (t.kind !== 'aucun') tune.close();
    hud.dismissIntro();
    overlay.origin = null; overlay.originBrain = false;
    sel = null; overlay.selected = null; hud.hideFiche();
    clearFocus();
    previewKey = '';
    canvas.dataset.tool = t.kind;
    // zoom de confort : au doigt, prendre un outil de construction rapproche la vue (une tuile fait alors COMFORT_ZOOM px)
    if (!sansZoom && (t.kind === 'tentacule' || t.kind === 'organe') && getPref('zoomPose') === 'oui') {
      // la vue qui sera la vraie dans un instant (un glissement est peut-être en cours) et la cible visée par Voir ou le conseil
      const fin = glideSt ? { cx: glideSt.x1, cy: glideSt.y1, zoom: glideSt.z1 } : { cx: cam.x, cy: cam.y, zoom: cam.zoom };
      const f = freeArea();
      const dec = decisionZoomConfort({ ...fin, w: cam.w, h: cam.h }, goal, f);
      if (dec) {
        const z1 = dec.zoom;
        if (dec.ancre) {
          const sx = cam.w / 2 + (dec.ancre.x + 0.5 - fin.cx) * fin.zoom, sy = cam.h / 2 + (dec.ancre.y + 0.5 - fin.cy) * fin.zoom;
          glide(dec.ancre.x + 0.5 - (sx - cam.w / 2) / z1, dec.ancre.y + 0.5 - (sy - cam.h / 2) / z1, z1);
        } else {
          const fx = (f.l + f.r) / 2, fy = (f.t + f.b) / 2;
          const wx = fin.cx + (fx - cam.w / 2) / fin.zoom, wy = fin.cy + (fy - cam.h / 2) / fin.zoom;
          glide(wx - (fx - cam.w / 2) / z1, wy - (fy - cam.h / 2) / z1, z1);
        }
      }
    }
  }
  // caméra douce : la vue glisse en GLIDE_MS vers sa cible (saut immédiat en mouvement réduit)
  let glideSt: Glide | null = null;
  let vuOutil = 'aucun', verifBut = 0;
  const reducedMotion = (): boolean => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  function cancelGlide(): void { glideSt = null; }
  function glide(x: number, y: number, zoom?: number): void {
    const z1 = zoom === undefined ? cam.zoom : zoom;
    if (reducedMotion()) { glideSt = null; cam.x = x; cam.y = y; cam.zoom = z1; return; }
    glideSt = { x0: cam.x, y0: cam.y, z0: cam.zoom, x1: x, y1: y, z1, t0: performance.now() };
  }
  function goto(x: number, y: number): void { glide(x + 0.5, y + 0.5, cam.zoom < 14 ? 18 : undefined); }
  function recenter(): void { glide(game.brain.x + 0.5, game.brain.y + 0.5); }
  /**
   * Bouton Voir d'un objectif : on cadre le cerveau ET la cible quand les deux tiennent dans la zone libre à un zoom
   * encore confortable (COMFORT_TOUCH_MIN) ; sinon on centre la cible seule dans la zone libre, sans la glisser sous l'interface.
   * `seulSiCache` : ne bouge que si la cible est à l'écran mais cachée par l'interface (bandeau d'outil qui vient d'apparaître).
   */
  function voirBut(seulSiCache = false): void {
    if (!goal) return;
    try { refreshInsets(); } catch { /* interface pas encore prête */ }
    const f = freeArea();
    const fin = glideSt ? { x: glideSt.x1, y: glideSt.y1, zoom: glideSt.z1 } : { x: cam.x, y: cam.y, zoom: cam.zoom };
    const bg = boiteEnglobante([{ x: goal.x, y: goal.y }]);
    if (!bg) return;
    if (seulSiCache) {
      const sx = cam.w / 2 + (goal.x + 0.5 - fin.x) * fin.zoom, sy = cam.h / 2 + (goal.y + 0.5 - fin.y) * fin.zoom;
      const surEcran = sx >= 0 && sx <= cam.w && sy >= 0 && sy <= cam.h;
      if (!surEcran || boiteVisible(bg, fin, cam.w, cam.h, f, 1)) return;
    }
    const bc = boiteEnglobante([{ x: game.brain.x, y: game.brain.y, r: brainR(game) }]);
    if (bc) {
      const both = { minX: Math.min(bc.minX, bg.minX), minY: Math.min(bc.minY, bg.minY), maxX: Math.max(bc.maxX, bg.maxX), maxY: Math.max(bc.maxY, bg.maxY) };
      const marge = 2;
      const tient = (both.maxX - both.minX + 2 * marge) * COMFORT_TOUCH_MIN <= f.r - f.l && (both.maxY - both.minY + 2 * marge) * COMFORT_TOUCH_MIN <= f.b - f.t;
      if (tient) {
        const v = cadrerApercu(both, fin, cam.w, cam.h, f, marge, COMFORT_TOUCH_MIN);
        if (v) glide(v.x, v.y, v.zoom);
        return;
      }
    }
    const z = fin.zoom < 14 ? 18 : fin.zoom;
    glide(goal.x + 0.5 - ((f.l + f.r) / 2 - cam.w / 2) / z, goal.y + 0.5 - ((f.t + f.b) / 2 - cam.h / 2) / z, z);
  }

  /** Overlay sans aucune aide de jeu (survol, plans, sélection, repères) : pour la photo et le mode photo. */
  function overlayPropre(): Overlay {
    return {
      ...overlay, hover: null, plan: null, planFrom: null, planTo: null, planLabel: '', planFinger: null, dragLabel: null, organ: null, ghost: null, colle: null,
      removeAt: null, organCheck: null, removeKeys: null, removeOrgan: 0, rangeOrgan: 0, selected: null, focus: null, origin: null, brainRange: false, gestePlans: null,
      rangeAt: null, goal: null, alertAt: null, armed: null, showRoute: false, routeHints: false, showWave: false, free: null, waveLabel: '', alpha: 1, hideTargets: true, visePont: null,
    };
  }

  /**
   * Dessin complet d'une image pour une photo : carte, effets, ciel (voile et particules de météo), puis les calques posés
   * sur la carte dans l'ordre (voiles de nuit, éclairage, ambiance du ciel) et enfin le voile de météo de l'interface.
   */
  function dessinerPourPhoto(t: number): Element[] {
    renderer.draw(game, cam, overlayPropre(), t);
    juice.draw(jg, cam, renderer.canvas.width / cam.w, t, renderer.lowDetail);
    ciel.eclActif = renderer.eclActif;
    ciel.draw(jg, cam, renderer.canvas.width / cam.w, t, game);
    ambCiel.dessiner(cam, t, game, ciel.cycleForce);
    const couches: Element[] = [];
    for (let el = canvas.nextElementSibling; el && el.classList.contains('vx-voile'); el = el.nextElementSibling) couches.push(el);
    majVoileMeteo();
    const veil = wrap.querySelector('.vx-veil');
    if (veil) couches.push(veil);
    return couches;
  }

  /** Photo : la caméra cadre toute la colonie le temps d'un dessin synchrone (la partie ne bouge pas), puis revient. */
  function takePhoto(): Promise<string> {
    if (!game || fatal) return Promise.resolve('Photo impossible pour le moment.');
    const boite = boiteEnglobante(tuilesColonie(game));
    if (!boite) return Promise.resolve('Rien à photographier.');
    const c0 = { x: cam.x, y: cam.y, zoom: cam.zoom };
    const cadre = cadrer(boite, cam.w, cam.h, margePour(boite));
    let image: HTMLCanvasElement;
    try {
      cam.x = cadre.x; cam.y = cadre.y; cam.zoom = cadre.zoom;
      // même composition que le mode photo : sans elle la nuit, l'éclairage et la météo manquaient à l'image
      const couches = dessinerPourPhoto(performance.now() / 1000);
      image = composerPrise({
        source: renderer.canvas, couches, etat: etatInitial(), echelle: 1,
        lignes: bandeauLignes(planetName(game), STAGE_NAMES[game.evo.stage] || String(game.evo.stage), fmtDuration(Math.max(0, game.tick / TPS))),
      });
    } catch (e) {
      console.error(e);
      return Promise.resolve('Photo impossible.');
    } finally {
      cam.x = c0.x; cam.y = c0.y; cam.zoom = c0.zoom;
    }
    return proposer(image, nomFichier(planetName(game)));
  }

  // ------------------------------------------------------------ mode photo
  // Pause, HUD caché, caméra libre au zoom élargi, filtres et options. Tout est d'affichage : la simulation, les préférences
  // et le cycle jour-nuit de la partie ne sont jamais modifiés ; la sortie rétablit caméra, vitesse et HUD.
  const session = new SessionPhoto({ cam, vitesse: () => speed, fixerVitesse: (n) => setSpeed(n) });
  const photoUi = new InterfacePhoto(wrap, {
    changer: (e) => { session.etat = e; appliquerPhoto(); },
    declencher: () => { void declencherPhoto(); },
    quitter: () => sortirPhoto(),
  });
  /** Défi « Nuit éternelle » : la nuit imposée à l'affichage (null sinon, ou si le joueur a coupé le cycle jour-nuit). */
  /** force de la nuit pour l'ambiance sonore : l'heure imposée du bac à sable, sinon le cycle */
  const nuitSon = (): number => avecEclipse({ nuit: game.bac?.heure !== undefined ? (game.bac.heure === 'nuit' ? 1 : 0) : teinteCycle(game.tick).nuit, chaud: 0 }, forceEclipse(game).ombre)?.nuit ?? 0;
  function cycleDefi(): ReturnType<typeof cycleForce> | null {
    if (game && game.bac?.heure !== undefined) return cycleForce(game.bac.heure); // bac à sable : heure choisie
    return game && game.defi !== undefined && modDe(game).nuit === true && getPref('jourNuit') !== 'non' ? cycleForce('nuit') : null;
  }
  function lignesPhoto(): { titre: string; detail: string } {
    return bandeauLignes(planetName(game), STAGE_NAMES[game.evo.stage] || String(game.evo.stage), fmtDuration(Math.max(0, game.tick / TPS)), dateDuJour());
  }
  function appliquerPhoto(): void {
    const e = session.etat;
    renderer.cacherHumains = !e.humains; renderer.cacherBibittes = !e.bibittes;
    const hf = heureForcee(e);
    const cy = hf ? cycleForce(hf) : cycleDefi();
    renderer.forceCycle = cy; ciel.cycleForce = cy;
    photoUi.maj(e);
  }
  function entrerPhoto(): void {
    if (!game || fatal || session.actif) return;
    hud.close();
    cancelGlide();
    clearDown();
    if (!session.entrer()) return;
    session.etat = { ...etatInitial(), ...session.etat };
    wrap.classList.add('vx-modephoto');
    photoUi.montrer(session.etat, lignesPhoto());
    appliquerPhoto();
  }
  function sortirPhoto(): void {
    if (!session.sortir()) return;
    renderer.cacherHumains = false; renderer.cacherBibittes = false;
    renderer.forceCycle = cycleDefi(); ciel.cycleForce = cycleDefi();
    wrap.classList.remove('vx-modephoto');
    photoUi.cacher();
    cancelGlide();
    keys.clear();
    hud.toggle('menu'); // retour au Menu d'où l'on vient
  }
  /** Aperçu de l'infrarouge : taches chaudes sur les humains et les bibittes, par-dessus le filtre. */
  function chaleurApercu(): void {
    const e = session.etat, cv = photoUi.chaleur;
    if (cv.hidden) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    photoUi.ajuster(cam.w, cam.h, dpr);
    const g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    dessinerChaleur(g, unitesChaudes(game, e.humains, e.bibittes), (x) => cam.sx(x), (y) => cam.sy(y), cam.zoom, cam.w, cam.h, cv.width / cam.w);
  }
  /** Enregistre l'image : résolution de l'écran fois la densité de pixels (4096 pixels de côté au plus), filtre compris. */
  async function declencherPhoto(): Promise<void> {
    if (!game || fatal || !session.actif) return;
    photoUi.occupe(true);
    photoUi.dire('Photo en cours…');
    let image: HTMLCanvasElement | null = null;
    const e = { ...session.etat };
    const echelle = echelleSortie(cam.w, cam.h, window.devicePixelRatio || 1);
    try {
      renderer.resize(cam.w, cam.h, echelle);
      const couches = dessinerPourPhoto(performance.now() / 1000);
      image = composerPrise({
        source: renderer.canvas, couches, etat: e, echelle, lignes: lignesPhoto(),
        chaleur: (g, k) => dessinerChaleur(g, unitesChaudes(game, e.humains, e.bibittes), (x) => cam.sx(x), (y) => cam.sy(y), cam.zoom, cam.w, cam.h, k),
      });
    } catch (err) {
      console.error(err);
    }
    let msg = 'Photo impossible.';
    if (image) { try { msg = await proposer(image, nomFichier(planetName(game))); } catch { msg = 'Photo impossible.'; } }
    resize(); // rend au dessin sa résolution habituelle
    photoUi.occupe(false);
    photoUi.dire(msg);
  }

  const hud = new Hud(wrap, {
    modePhoto: () => entrerPhoto(),
    carteGalactique: () => carte.ouvrir(),
    setSpeed, selectTool, leverDrapeau, goto, showTypes, seeType, clearFocus,
    epargner, epargneAnnuler, epargneLancer,
    closeInspect, fichePush, fichePont, nextDeposit, nextTrouble, ficheNext, ficheRemove, ficheOrder, ficheOrderAll, ficheDrapeau, doGoal, ficheSame, ficheCopyPlan, fichePastePlan, ficheNextPlan,
    ficheTune: () => { const o = sel && sel.organ ? game.organs.get(sel.organ) : undefined; if (o) openTune(o); },
    buy: (id) => { const r = command({ type: 'evoluer', id }, true); hud.refreshEvolution(game); return r; },
    newGame: (d, seed) => newGame(seed, d, true, true),
    newDefi, newBac, reprendre, infoDefi,
    bacOuvrir: () => { if (game.bac !== undefined) { if (bacPanel.ouvert) bacPanel.fermer(); else bacPanel.ouvrir(); } },
    swarm,
    adapter: (id) => command({ type: 'adapter', id }, true),
    overdrive: () => command({ type: 'surregime' }),
    saveNow: () => writeSave(),
    revoirConseils: () => reinitialiserConseils(bulles),
    photo: () => takePhoto(),
    loadLast: () => { const t = readSave(); return !!t && loadText(t) === null; },
    hasWaveSave: () => !!waveSave(),
    loadWaveSave: () => { const t = waveSave(); return !!t && loadText(t) === null; },
    tuneFirst: (type, id) => { let cible: Organ | undefined; for (const o of game.organs.values()) if (o.type === type && (id === undefined || o.id === id)) { cible = o; break; } if (!cible && id !== undefined) for (const o of game.organs.values()) if (o.type === type) { cible = o; break; } if (cible) { hud.close(); goto(cible.x, cible.y); tune.open(cible); tune.update(game); } },
    showGoal: () => { if (goal) { voirBut(); } else hud.toast('Rien de précis à montrer pour cet objectif.', 'info', undefined, 'but'); },
    seeAttack,
    brainEcran: () => (game ? { x: cam.sx(game.brain.x), y: cam.sy(game.brain.y), r: (brainR(game) + 1) * cam.zoom } : null),
    seeRoute: () => { const s = renderer.routeSpots[0]; if (s) goto(s.x, s.y); else hud.toast('La route de l’assaut ne croise pas encore ton tapis.', 'info', undefined, 'route'); },
    resume: () => { if (speed === 0 && game && !game.gameOver) setSpeed(lastSpeed || 1); },
    getVolume: () => sfx.volume,
    setVolume: (v) => { sfx.unlock(); sfx.setVolume(v); },
    hasSave: () => !!readSave(),
    exportText: () => serialize(game),
    importText: (t) => {
      const err = loadText(t);
      if (!err) { hautsFaitsMuets = true; hautsFaitsTick = -1e9; clearWaveSaves(); writeSave(); hud.toast('Partie importée : ' + planetName(game) + ', stade ' + (STAGE_NAMES[game.evo.stage] || game.evo.stage) + '.', 'good', undefined, 'import'); }
      return err;
    },
    copierProgression: () => {
      writeSave();
      let e: Entrees = {};
      try { e = lireEntrees(window.localStorage); } catch { e = {}; }
      // stockage bloqué : la partie en mémoire est tout de même copiée
      const cle = cleDeSauvegarde(game);
      if (!e[cle] && !game.gameOver && !fatal) { try { saveView(); e = { ...e, [cle]: serialize(game) }; } catch { /* rien de plus à ajouter */ } }
      return encoderProgression(e);
    },
    appliquerProgression: (entrees) => {
      // une partie contenue dans le texte doit se relire : sinon rien n'est touché
      for (const k of [SAVE_KEY, DEFI_SAVE_KEY, BAC_SAVE_KEY]) {
        const t = entrees[k];
        if (t === undefined) continue;
        try { const st = deserialize(t); if (!st || !st.brain || !st.segments || !st.stock) throw new Error('vide'); } catch { return 'La partie contenue dans ce texte est abîmée ou d’une version incompatible. Rien n’a été changé.'; }
      }
      geler();
      const err = appliquerEntrees(window.localStorage, entrees);
      if (err) { degeler(); return err; }
      try { window.location.reload(); } catch { /* sans rechargement possible, l'utilisateur recharge à la main */ }
      return null;
    },
    isMuted: () => sfx.muted,
    setMuted: (m) => { sfx.unlock(); sfx.setMuted(m); },
    togglePause: () => { if (game && !game.gameOver) setSpeed(speed === 0 ? lastSpeed || 1 : 0); },
    cycleSpeed: () => { const v = speed || lastSpeed || 1; setSpeed(game.bac !== undefined ? vitesseSuivanteBac(v) : nextSpeed(v)); },
    zoom: (f) => { cam.zoomAt(cam.w / 2, cam.h / 2, f); hud.dismissIntro(); },
    autoOrigin: () => { overlay.origin = null; overlay.originBrain = false; previewKey = ''; picking = false; },
    glisserOutil: (phase, t, cx, cy) => glisserOutil(phase, t, cx, cy),
    toggleSerie: () => { serie = !serie; ghost = null; previewKey = ''; return serie; },
    pickOrigin: () => { if (tool.kind === 'tentacule' && !game.gameOver) { picking = !picking; } },
    recenter,
  }, minimap.canvas);
  /** panneau d'outils du bac à sable (carte flottante : la carte reste touchable) */
  const bacPanel = new BacPanel(wrap, {
    commande: commandeBac,
    viser: viserBac,
    vitesse: (n) => setSpeed(n),
    fermer: () => bacPanel.fermer(),
  });
  // en développement : tout organe du contenu doit avoir une forme, sinon on le signale (il reçoit la pastille de repli)
  try {
    if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
      for (const id of ALL_ORGANS) if (!ORGAN_SHAPES.has(id)) console.warn('Voracine : l’organe « ' + id + ' » n’a pas de forme dédiée dans shapes.ts (pastille de repli utilisée).');
    }
  } catch { /* sans importance */ }
  const tune = new TuneSheet(wrap, {
    command: (cmd) => command(cmd, true),
    goto,
  });
  onSaved = () => hud.flashSaved();
  // le son ne peut démarrer qu'après un geste du joueur
  const unlock = (): void => sfx.unlock();
  window.addEventListener('pointerdown', unlock, true);
  // dernier geste du joueur : sert à ne pas figer le temps indéfiniment pendant un assaut (voir rythme.ts)
  let lastActive = performance.now();
  const touched = (): void => { lastActive = performance.now(); };
  window.addEventListener('pointerdown', touched, true);
  window.addEventListener('pointermove', touched, true);
  window.addEventListener('keydown', touched, true);
  window.addEventListener('keydown', unlock, true);
  canvas.dataset.tool = tool.kind;

  // ------------------------------------------------------------ démarrage
  let acc = 0;
  let previewKey = '';
  /** une partie existe : l'accueil propose de la continuer */
  function proposerReprise(): void {
    hud.showStart(false, game.difficulty, resumeDe(game));
  }
  /** Reprend data.save si présent (rechargement à chaud), sinon la sauvegarde locale, sinon une nouvelle partie. */
  function start(data?: HotData | null): void {
    try {
      const tryLoad = (text: string): boolean => {
        try {
          const st = deserialize(text);
          if (st && st.brain && st.segments && !st.gameOver) { setGame(st); return true; }
        } catch (e) { console.warn('Sauvegarde illisible :', e instanceof Error ? e.message : e); }
        return false;
      };
      let ok = false;
      if (data && typeof data.save === 'string' && data.save) ok = tryLoad(data.save);
      if (!ok) {
        // la partie qui était active à la dernière écriture, sinon l'autre
        const actif = fetchKey(ACTIF_KEY);
        const ordre: PartieKind[] = actif === 'bac' ? ['bac', 'principale', 'defi'] : actif === 'defi' ? ['defi', 'principale', 'bac'] : ['principale', 'defi', 'bac'];
        for (const k of ordre) { const saved = readSave(k); if (saved && tryLoad(saved)) { ok = true; break; } }
      }
      const hot = !!(data && typeof data.save === 'string' && data.save);
      if (!ok) {
        // une sauvegarde qui ne se charge pas n'est pas écrasée par la nouvelle partie : copie de secours sous une autre clé
        const perdue = readSave('principale');
        if (perdue) store(SAVE_KEY + '.illisible', perdue);
        // pas d'écriture immédiate : la première sauvegarde viendra de l'autosauvegarde ou de la fermeture de la page
        newGame(undefined, undefined, false); hud.showStart(true);
      }
      else if (!hot) proposerReprise();
      if (data && typeof data.speed === 'number' && (data.speed === 0 || SPEEDS.includes(data.speed))) setSpeed(data.speed);
    } catch (e) {
      fatal = true;
      hud.setError('La simulation n’a pas pu démarrer : ' + (e instanceof Error ? e.message : String(e)));
    }
  }
  // ------------------------------------------------------------ taille
  const ciel = new Ciel();
  const ambCiel = new AmbianceCiel();
  let voileNuitEl: HTMLElement | null = null;
  {
    // voiles de nuit : calques HTML juste au-dessus de la carte, sous l'interface
    const voile = (couleur: string): HTMLElement => {
      const d = document.createElement('div');
      d.className = 'vx-voile';
      d.style.background = couleur;
      d.style.opacity = '0';
      return d;
    };
    const nuit = voile(VOILE_NUIT);
    voileNuitEl = nuit;
    const chaud = voile(VOILE_CHAUD), orage = voile(VOILE_ORAGE), flash = voile(VOILE_FLASH);
    canvas.insertAdjacentElement('afterend', flash);
    canvas.insertAdjacentElement('afterend', orage);
    canvas.insertAdjacentElement('afterend', chaud);
    canvas.insertAdjacentElement('afterend', nuit);
    ciel.voileDom = { nuit, chaud, orage, flash };
    // aurores, brouillard, arc-en-ciel, lucioles : calque au-dessus des voiles (pas assombri par la nuit)
    const air = ambCiel.canvas;
    if (air) { air.className = 'vx-voile vx-eclairage'; air.style.display = 'none'; flash.insertAdjacentElement('afterend', air); }
    // couche d'éclairage de nuit : au-dessus du voile de nuit simple, éteinte de jour et en qualité Basse
    const ecl = renderer.ecl.canvas;
    if (ecl) {
      ecl.className = 'vx-voile vx-eclairage';
      ecl.style.display = 'none';
      nuit.insertAdjacentElement('afterend', ecl);
    }
  }
  /**
   * Voile de météo de l'interface : atténué la nuit. Sur une scène sombre, un voile de couleur plein écran prend toute la
   * place (l'éruption rougissait tout et noyait la lave et les bombes) : la variable CSS suit la nuit, forcée ou non.
   */
  let voileMeteoA = -1;
  function majVoileMeteo(): void {
    if (!game) return;
    const cyc = avecEclipse(ciel.cycleForce ?? (ciel.jourNuit ? teinteCycle(game.tick) : null), forceEclipse(game).ombre);
    const a = Math.round(attenuationVoile(cyc !== null ? cyc.nuit : 0) * 50) / 50;
    if (a === voileMeteoA) return;
    voileMeteoA = a;
    const veil = wrap.querySelector('.vx-veil') as HTMLElement | null;
    if (veil) veil.style.setProperty('--vx-veil-a', String(a));
  }
  let qIndex = 0;
  function resize(): void {
    const w = wrap.clientWidth || 1, hh = wrap.clientHeight || 1;
    cam.w = w; cam.h = hh;
    const qs = qualitySettings(getPref('qualite'), qIndex);
    const fx = fxSettings(getPref('effets'), getPref('qualite'));
    renderer.resize(w, hh, Math.min(plafondDensite(getPref('qualite')), window.devicePixelRatio || 1) * qs.resolution);
    renderer.lowDetail = qs.lowDetail;
    renderer.calm = fx.calm;
    wrap.classList.toggle('vx-fxcalm', fx.calm);
    renderer.jourNuit = getPref('jourNuit') !== 'non';
    juice.calm = fx.calm;
    juice.niveauOrganes = niveauBourgeon(qualiteEvo(getPref('qualite'), qs.lowDetail), fx.calm);
    renderer.setAmbiance(reglagesAmbiance(getPref('qualite'), getPref('effets'), false, qs.lowDetail, getPref('jourNuit') !== 'non'));
    renderer.setEau(reglagesEau(getPref('qualite'), getPref('effets'), false, qs.lowDetail));
    renderer.chunks.setHaze(fx.haze);
    juice.setLowDetail(qs.lowDetail);
    juice.setParticleLevel(fx.particleLevel);
    ciel.calm = fx.calm;
    ciel.lowDetail = qs.lowDetail;
    ciel.level = fx.particleLevel;
    ciel.jourNuit = getPref('jourNuit') !== 'non';
    ambCiel.jourNuit = ciel.jourNuit;
    ambCiel.regler(niveauAmbianceCiel(getPref('qualite'), qs.lowDetail, qs.resolution), fx.calm);
    renderer.reglerEclairage(getPref('qualite'), qs.lowDetail, qs.resolution, fx.calm, normMode(getPref('couleurs')) === 'contraste');
    // voile de nuit simple selon le style (Encre : sépia, Néon : bleu nuit profond)
    const pst = paramsStyle(normStyle(getPref('style')));
    ciel.echelleNuit = pst.nuitVoile;
    if (voileNuitEl) (voileNuitEl as HTMLElement).style.background = pst.nuit.voile;
  }
  resize();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(wrap);
  window.addEventListener('resize', resize);
  // qualité et effets : le changement dans le Menu s'applique tout de suite
  window.addEventListener('voracine-confort', resize);

  // ------------------------------------------------------------ pointeur
  // Règle unique, souris comme doigt : glisser déplace la vue, un clic ou toucher court agit
  // avec l'outil courant (sans outil : il examine). Seule exception : avec l'outil Tentacule,
  // glisser depuis un segment relié ou le cerveau trace une pousse depuis ce point.
  interface Ptr { x: number; y: number; type: string; /** dernier appui ou mouvement */ t: number }
  interface Down {
    id: number; x0: number; y0: number; type: string; button: number;
    mode: 'attente' | 'vue' | 'trace' | 'serie' | 'peinture' | 'zoom'; last: number; moved: boolean; from: Pt | null; timer: number; consumed: boolean;
    /** instant de l'appui, et vrai quand un appui maintenu a armé le tracé au doigt */
    t0: number; armed: boolean;
    /** second toucher rapide en vue libre : glisser zoome au lieu de déplacer */
    zoomArme?: boolean;
    /** peinture en série au doigt : organes déjà posés par ce geste, et dernière tuile traitée */
    lot: Pt[]; lastT: Pt | null;
  }
  const pointers = new Map<number, Ptr>();
  /** position de la souris sur le canvas (survol), ou du doigt pendant un tracé */
  let mouse: { x: number; y: number } | null = null;
  let pinch: { d: number } | null = null;
  /** fin du dernier toucher simple, pour le zoom à un doigt */
  let dernierToucher: { x: number; y: number; t: number } | null = null;
  let down: Down | null = null;
  /** ce que la fiche d'inspection montre : un organe (id), ou ce qui se trouve en un point de la carte */
  interface Sel { organ: number; tx: number; ty: number; wx: number; wy: number; /** vrai pour l'Arche volante (pas d'organe : la fiche montre l'île) */ arche?: boolean; /** réglage ouvert à la place de la fiche */ tuning: boolean; /** vue à recadrer au prochain affichage */ fresh: boolean; /** recadrer même si l'organe est déjà visible */ force?: boolean }
  let sel: Sel | null = null;
  let inspectTouch: TouchMemory | null = null;
  /** jonctions lancées, en attente d'aboutir : pour l'effet et le son au moment de la soudure */
  type JoinPlan = GrowthPlan & { join?: number; joinKind?: string };
  /** dernier contact tactile : les faux mouvements de souris qui le suivent sont ignorés */
  let lastTouch = -1e9;
  let seenMouse: { x: number; y: number } | null = null;
  /** Après un contact tactile, une souris n'est crue que si elle bouge vraiment (deux positions distinctes). */
  const realMouse = (e: PointerEvent): boolean => {
    if (e.pointerType === 'touch') return false;
    if (performance.now() - lastTouch < 900) return false;
    const was = seenMouse;
    seenMouse = { x: e.clientX, y: e.clientY };
    return !!was && (was.x !== e.clientX || was.y !== e.clientY);
  };

  const local = (e: PointerEvent | WheelEvent): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const tileAt = (sx: number, sy: number): Pt => ({ x: Math.floor(cam.wx(sx)), y: Math.floor(cam.wy(sy)) });
  const doigt = (): ModeDoigt => modeDoigt(getPref('doigt'));
  const isOrigin = (x: number, y: number): boolean => {
    if (isBrainTile(game, x, y)) return true;
    if (game.arche !== undefined && estNoyauArche(game, x, y)) return true; // noyau de l'Arche volante : un second cerveau
    const s = game.segments.get(tkey(x, y));
    return !!s && s.connected;
  };

  /** Les points reliés (segments ou tuiles du cerveau) les plus proches de la cible. */
  function nearestOrigins(to: Pt, count: number): Pt[] {
    const best: { x: number; y: number; d: number }[] = [];
    const push = (x: number, y: number): void => {
      const d = (x - to.x) * (x - to.x) + (y - to.y) * (y - to.y);
      if (best.length === count && d >= best[count - 1].d) return;
      let i = best.length;
      while (i > 0 && best[i - 1].d > d) i--;
      best.splice(i, 0, { x, y, d });
      if (best.length > count) best.pop();
    };
    const b = game.brain, R = brainR(game);
    const free = rootCount(game) < maxRoots(game);
    for (const s of game.segments.values()) if (s.connected) push(s.x, s.y);
    const ar = archeAncre(game);
    if (ar !== null && racinesArche(game) < ARCHE.racines) {
      const n = ARCHE.noyau;
      for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === n) push(ar.gx + dx, ar.gy + dy);
    }
    if (free || !best.length) {
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === R) push(b.x + dx, b.y + dy);
    }
    return best;
  }

  function bestPlan(to: Pt): { plan: GrowthPlan; from: Pt } | null {
    let first: { plan: GrowthPlan; from: Pt } | null = null;
    let best: { plan: GrowthPlan; from: Pt } | null = null;
    for (const from of nearestOrigins(to, 3)) {
      let plan: GrowthPlan;
      try { plan = planGrowth(game, from, to); } catch { continue; }
      if (!first) first = { plan, from };
      if (plan.ok && (!best || plan.cost < best.plan.cost)) best = { plan, from };
      if (plan.ok && best && best.from === from && first.from === from) break; // le plus proche convient
    }
    // tant qu'il reste des racines libres, on préfère une nouvelle branche partant du cerveau
    // si elle ne coûte que quelques tuiles de plus
    if (rootCount(game) < maxRoots(game)) {
      const from = { x: game.brain.x, y: game.brain.y };
      try {
        const plan = planGrowth(game, from, to);
        if (prefereCerveau(plan, best ? best.plan : null, to, BRAIN_BONUS)) return { plan, from };
      } catch { /* on garde le reste */ }
    }
    return best || first;
  }

  /**
   * Organe en ligne : viser une tuile précise au doigt est difficile, on prend donc
   * le segment relié et libre le plus proche du point visé (tolérance 1,5 tuile).
   */
  function snapLine(t: Pt, wx: number, wy: number): Pt {
    if (tool.kind !== 'organe' || ORGANS[tool.organ].place !== 'ligne') return t;
    const here = game.segments.get(tkey(t.x, t.y));
    if (here && here.connected && here.organ === 0) return t;
    let best: Pt | null = null, bd = LINE_SNAP_TILES * LINE_SNAP_TILES;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const s = game.segments.get(tkey(t.x + dx, t.y + dy));
      if (!s || !s.connected || s.organ !== 0) continue;
      const d = (s.x + 0.5 - wx) * (s.x + 0.5 - wx) + (s.y + 0.5 - wy) * (s.y + 0.5 - wy);
      if (d < bd) { bd = d; best = { x: s.x, y: s.y }; }
    }
    return best || t;
  }

  /** Nœuds de ressource encore pleins dans le secteur d'un nodule (compté par l'interface). */
  let sectorCache = { id: 0, at: -1000, n: 0 };
  function sectorNodes(id: number, x: number, y: number, r: number): number {
    if (sectorCache.id === id && Math.abs(game.tick - sectorCache.at) < 30) return sectorCache.n;
    let n = 0;
    const R = Math.ceil(r);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const nd = renderer.chunks.nodeAt(game, x + dx, y + dy);
      if (nd && nd.amount > 0) n++;
    }
    sectorCache = { id, at: game.tick, n };
    return n;
  }

  /** nodules déjà signalés comme vides (un seul message groupé, pas un par nodule) */
  const emptyNod = new Set<number>();
  function checkEmptyNodules(): void {
    const r = noduleSector(game);
    if (r <= 0) { emptyNod.clear(); hud.emptyNodules = 0; return; }
    const now: { id: number; x: number; y: number }[] = [];
    for (const o of game.organs.values()) {
      if ((o.type as string) !== 'nodule' || o.building > 0 || !o.connected) continue;
      if (sectorNodes(o.id, o.x, o.y, r) === 0) now.push(o);
    }
    hud.emptyNodules = now.length;
    const fresh = now.filter((o) => !emptyNod.has(o.id));
    emptyNod.clear();
    for (const o of now) emptyNod.add(o.id);
    if (!fresh.length) return;
    const many = now.length > 1;
    hud.toast(many ? now.length + ' nodules sans ressource : branches rétractées.' : 'Nodule sans ressource : il rétracte ses branches.', 'info', { x: fresh[0].x, y: fresh[0].y }, 'nodule-vide', false, undefined,
      (many ? now.length + ' nodules n’ont plus' : 'Un nodule n’a plus') + ' d’arbre ni de gisement plein dans son secteur : ' + (many ? 'ils rétractent leurs branches et ne rapportent' : 'il rétracte ses branches et ne rapporte') + ' plus rien, le revenu retombe. Retire-' + (many ? 'les' : 'le') + ' et pose un nodule près d’autres arbres.');
  }

  /** le dernier pointeur posé sur la carte était un doigt (règle l'échelle des secousses) */
  let lastPtrTouch = false;
  // ---- pose et retrait en deux temps (ux-04) : un fantôme ou un retrait proposé attend « Poser » ou « Retirer »
  /** tuile du fantôme de l'organe en main, ou null */
  let ghost: Pt | null = null;
  /** « En série » : au doigt, chaque toucher sur une tuile valide pose tout de suite */
  let serie = false;
  /** retrait proposé : ce qui est surligné en rouge, et ses comptes */
  interface Removal { key: number; keys: number[]; organId: number; r: Retrait }
  let removal: Removal | null = null;
  let remKey = '';
  const scarAt = (kk: number): boolean => { for (const sc of game.scars || []) if (tkey(sc.x, sc.y) === kk) return true; return false; };
  function ghostCheck(q: Pt): CmdResult {
    if (tool.kind !== 'organe') return { ok: false };
    try { return canPlaceOrgan(game, tool.organ, q.x, q.y); } catch { return { ok: false }; }
  }
  function confirmGhost(): void {
    if (!ghost || tool.kind !== 'organe' || game.gameOver) return;
    const r = command({ type: 'organe', organ: tool.organ, x: ghost.x, y: ghost.y });
    if (r.ok) ghost = null;
    previewKey = '';
  }
  function describeRemoval(rk: number): Removal | null {
    const oid = game.organAt.get(rk);
    if (oid) {
      const o = game.organs.get(oid);
      if (!o) return null;
      // droit à l'erreur : un organe frais rend 100 %, sinon la part habituelle
      const ap = apercuAnnulation(game, { organe: oid });
      const annul = ap.ok ? { genre: 'frais' as const, secondes: ap.secondes, rendu: ap.rendu } : { genre: 'part' as const, secondes: 0, rendu: {} };
      return { key: rk, keys: [], organId: oid, r: { kind: 'organe', name: ORGANS[o.type].name, segments: 0, organs: 0, annul } };
    }
    if (game.segments.has(rk)) {
      const keys = subtree(rk);
      const c = countSubtree(game.segments, keys);
      // un tentacule jeune : la barre propose d'annuler la pousse (rend tout ce qu'elle a coûté)
      const ap = apercuAnnulation(game, { x: tkeyX(rk), y: tkeyY(rk) });
      const annul = ap.ok && ap.kind === 'pousse' ? { genre: 'pousse' as const, secondes: ap.secondes, rendu: ap.rendu } : undefined;
      return { key: rk, keys, organId: 0, r: { kind: 'segments', name: '', segments: c.segments, organs: c.organs, annul } };
    }
    if (scarAt(rk)) return { key: rk, keys: [], organId: 0, r: { kind: 'cicatrice', name: '', segments: 0, organs: 0 } };
    return null;
  }
  /** Efface toute proposition en attente (tentacule, fantôme, retrait) : rien n'est dépensé. */
  // « Fais-le » : le geste proposé (confirmation dans la barre), et le tic avant lequel le bouton reste caché
  let geste: Geste | null = null;
  /** la vue d'avant le cadrage de l'aperçu : rendue si le joueur annule, oubliée s'il confirme */
  let vueAvant: Vue | null = null;
  let gesteRepos = 0;
  let dernierAuto = 0;
  // plans à coller : le carnet (localStorage) et le plan en main
  let carnet = lireCarnet();
  let colle: { items: PlanItem[]; at: Pt | null; plan: CollePlan | null; key: string } | null = null;
  /** Pont aérien : organe dont on vise l'autre rive (0 : aucun) et tuile choisie (confirmée par la barre ou par un second toucher) */
  let pontVise = 0;
  let pontCible: Pt | null = null;
  /** Ruche flottante : organe qu'on mène (0 : aucun) et point choisi (confirmé par la barre ou par un second toucher) */
  let rucheVise = 0;
  /** pose du drapeau propre d'une couveuse : id de la couveuse (0 : pas en pose) ; un toucher sur la carte le plante */
  let drapeauVise = 0;
  let rucheCible: Pt | null = null;
  /** Arche volante : vrai quand on vise où la mener, et point choisi (confirmé par la barre ou par un second toucher) */
  let archeVise = false;
  let archeCible: Pt | null = null;
  /** Kraken des lacs : vrai quand on vise le lac où l'envoyer, et tuile d'eau choisie (confirmée par la barre ou par un second toucher) */
  let krakenVise = false;
  let krakenCible: Pt | null = null;
  /** Reine des tempêtes : vrai quand on vise la direction du Cyclone, et tuile choisie (confirmée par la barre ou par un second toucher) */
  let cycloneVise = false;
  let cycloneCible: Pt | null = null;
  /** bac à sable : ce que le prochain toucher sur la carte fait apparaître (reste armé jusqu'à « Terminé ») */
  let bacVise: Visee | null = null;
  const clearPending = (): void => { clearProposal(); ghost = null; removal = null; remKey = ''; geste = null; colle = null; pontVise = 0; pontCible = null; rucheVise = 0; rucheCible = null; drapeauVise = 0; archeVise = false; archeCible = null; krakenVise = false; krakenCible = null; cycloneVise = false; cycloneCible = null; bacVise = null; };
  /** « Lancer le pont » : ferme la fiche et attend la tuile de l'autre rive. */
  function fichePont(): void {
    const s = sel;
    if (s && s.arche) {
      // « Déplacer » : la visée est celle de l'Arche volante
      if (libelleArche(game) === undefined || game.gameOver) return;
      closeInspect();
      selectTool({ kind: 'aucun' });
      clearPending();
      archeVise = true; archeCible = null;
      return;
    }
    const o = s && s.organ ? game.organs.get(s.organ) : undefined;
    if (o && !game.gameOver && o.type === 'abysse') {
      // « Envoyer le Kraken » : la visée est celle d'un lac relié au sien
      if (libelleKraken(game, o) === undefined) return;
      closeInspect();
      selectTool({ kind: 'aucun' });
      clearPending();
      krakenVise = true; krakenCible = null;
      return;
    }
    if (o && !game.gameOver && o.type === 'cocon_royal') {
      // « Cyclone » : la visée est celle de la Reine des tempêtes
      if (libelleCyclone(game, o) === undefined) return;
      viserCyclone();
      return;
    }
    if (o && !game.gameOver && o.type === 'ruchevol') {
      // « Déplacer » : même bouton de fiche, la visée est celle de la ruche flottante
      if (libelleRuche(o) === undefined) return;
      closeInspect();
      selectTool({ kind: 'aucun' });
      clearPending();
      rucheVise = o.id; rucheCible = null;
      return;
    }
    if (o && !game.gameOver && o.type === 'vessie') {
      // « Déplacer » : même bouton de fiche, la visée est celle de la vessie-sentinelle (partagée avec la ruche)
      if (libelleVessie(o) === undefined) return;
      closeInspect();
      selectTool({ kind: 'aucun' });
      clearPending();
      rucheVise = o.id; rucheCible = null;
      return;
    }
    if (!o || game.gameOver || libellePont(o) === undefined) return;
    closeInspect();
    selectTool({ kind: 'aucun' });
    clearPending();
    pontVise = o.id; pontCible = null;
  }
  /** Un toucher en visée : la tuile devient la cible ; retoucher une cible valide lance le ballon. */
  function actPont(t: Pt): void {
    const o = game.organs.get(pontVise);
    if (!o || o.pont !== undefined) { pontVise = 0; pontCible = null; return; }
    if (pontCible && pontCible.x === t.x && pontCible.y === t.y && planPont(game, pontVise, t.x, t.y).ok) { confirmPont(); return; }
    pontCible = { x: t.x, y: t.y };
  }
  function confirmPont(): void {
    if (!pontVise || !pontCible || game.gameOver) return;
    const r = command({ type: 'pont', id: pontVise, x: pontCible.x, y: pontCible.y });
    if (r.ok) {
      pontVise = 0; pontCible = null;
      hud.toast('Le ballon s’envole vers l’autre rive.', 'good', undefined, 'pont');
      sfx.play('organe');
    }
  }
  /** Un toucher en visée de ruche : le point devient la cible ; retoucher une cible valide lance la dérive. */
  /** Plan d'un déplacement en l'air : la visée sert à la ruche flottante comme à la vessie-sentinelle. */
  const planVol = (id: number, x: number, y: number): CmdResult => game.organs.get(id)?.type === 'vessie' ? planVessie(game, id, x, y) : planRuche(game, id, x, y);
  function actRuche(t: Pt): void {
    const o = game.organs.get(rucheVise);
    if (!o || (o.ruche === undefined && o.vessie === undefined)) { rucheVise = 0; rucheCible = null; return; }
    if (rucheCible && rucheCible.x === t.x && rucheCible.y === t.y && planVol(rucheVise, t.x, t.y).ok) { confirmRuche(); return; }
    rucheCible = { x: t.x, y: t.y };
  }
  /** Un toucher en visée de l'Arche : le point devient la cible ; retoucher une cible valide lance la dérive. */
  function actArche(t: Pt): void {
    if (game.arche === undefined) { archeVise = false; archeCible = null; return; }
    if (archeCible && archeCible.x === t.x && archeCible.y === t.y && planArche(game, t.x, t.y).ok) { confirmArche(); return; }
    archeCible = { x: t.x, y: t.y };
  }
  function confirmArche(): void {
    if (!archeVise || !archeCible || game.gameOver) return;
    const r = command({ type: 'arche', x: archeCible.x, y: archeCible.y });
    if (r.ok) { archeVise = false; archeCible = null; sfx.play('organe'); }
    else hud.toast(r.reason || 'L’Arche ne peut pas y aller.', 'bad');
  }
  /** Un toucher en visée du Kraken : la tuile devient la cible ; retoucher une cible valide l'envoie. */
  function actKraken(t: Pt): void {
    if (krakenCible && krakenCible.x === t.x && krakenCible.y === t.y && barreKraken(game, krakenCible).ok) { confirmKraken(); return; }
    krakenCible = { x: t.x, y: t.y };
  }
  function confirmKraken(): void {
    if (!krakenVise || !krakenCible || game.gameOver) return;
    const r = command({ type: 'kraken', x: krakenCible.x, y: krakenCible.y });
    if (r.ok) { krakenVise = false; krakenCible = null; sfx.play('uiValide'); }
    else hud.toast(r.reason || 'Le Kraken ne peut pas y aller.', 'bad');
  }
  /** Arme la visée du Cyclone (fiche du Cocon royal ou pastille de l'écran). */
  function viserCyclone(): void {
    if (game.gameOver || reineTempete(game) === undefined) return;
    closeInspect();
    selectTool({ kind: 'aucun' });
    clearPending();
    cycloneVise = true; cycloneCible = null;
  }
  /** Un toucher en visée du Cyclone : la tuile devient la cible ; retoucher une cible valide le lance. */
  function actCyclone(t: Pt): void {
    if (cycloneCible && cycloneCible.x === t.x && cycloneCible.y === t.y && barreCyclone(game, cycloneCible).ok) { confirmCyclone(); return; }
    cycloneCible = { x: t.x, y: t.y };
  }
  function confirmCyclone(): void {
    if (!cycloneVise || !cycloneCible || game.gameOver) return;
    const r = command({ type: 'cyclone', x: cycloneCible.x, y: cycloneCible.y });
    if (r.ok) { cycloneVise = false; cycloneCible = null; }
    else hud.toast(r.reason || 'Le Cyclone ne peut pas partir.', 'bad');
  }
  /** Un toucher en visée du bac à sable : la créature, le boss ou l'organe apparaît là (la visée reste armée). */
  function actBac(t: Pt): void {
    if (!bacVise || game.bac === undefined) { bacVise = null; return; }
    const r = command({ type: 'bac', act: actionVisee(bacVise, t.x, t.y) });
    if (r.ok) sfx.play(bacVise.k === 'organe' ? 'organe' : 'ui');
  }
  /** Arme la visée du bac à sable : le panneau se range, la carte est libre pour le toucher. */
  function viserBac(v: Visee): void {
    if (game.bac === undefined) return;
    closeInspect();
    selectTool({ kind: 'aucun' });
    clearPending();
    bacVise = v;
    bacPanel.fermer();
  }
  /** Commande du bac à sable envoyée depuis le panneau, avec ses petits retours. */
  function commandeBac(a: BacAct): boolean {
    const r = command({ type: 'bac', act: a });
    if (!r.ok) return false;
    if (a.k === 'heure' && !session.actif) { const cy = cycleDefi(); renderer.forceCycle = cy; ciel.cycleForce = cy; }
    if (a.k === 'meteores') hud.toast('Une pluie de météores approche.', 'info', undefined, 'bac');
    else if (a.k === 'eclipse') hud.toast('Une éclipse approche.', 'info', undefined, 'bac');
    else if (a.k === 'assaut') hud.toast('L’assaut part.', 'info', undefined, 'bac');
    else if (a.k === 'meteo') hud.toast(METEO[a.id].name + ' : l’épisode commence.', 'info', undefined, 'bac');
    else if (a.k === 'ressources') hud.toast('+10 000 de chaque matière.', 'good', undefined, 'bac');
    sfx.play('ui');
    return true;
  }
  function confirmRuche(): void {
    if (!rucheVise || !rucheCible || game.gameOver) return;
    const r = command({ type: game.organs.get(rucheVise)?.type === 'vessie' ? 'vessie' : 'ruche', id: rucheVise, x: rucheCible.x, y: rucheCible.y });
    if (r.ok) {
      rucheVise = 0; rucheCible = null;
      sfx.play('organe');
    }
  }
  function prendrePlan(items: PlanItem[] | null, at: Pt | null): void {
    if (!items || !items.length) return;
    closeInspect();
    selectTool({ kind: 'aucun' });
    clearPending();
    colle = { items, at, plan: null, key: '' };
  }
  /** « Pousser ici » : l'outil Tentacule en main et la proposition vers la tuile de la fiche. */
  function fichePush(): void {
    const s = sel;
    if (!s || game.gameOver) return;
    const t = { x: s.tx, y: s.ty };
    selectTool({ kind: 'tentacule' });
    const np = proposeAt(t);
    if (np) { proposal = np; propKey = ''; previewKey = ''; }
    else hud.say('Aucun point relié d’où pousser.', 'bad', 'cmd:depart');
  }
  function ficheSame(): void {
    const s = sel;
    const o = s && s.organ ? game.organs.get(s.organ) : undefined;
    if (!o) return;
    const organ = o.type;
    closeInspect();
    selectTool({ kind: 'organe', organ });
  }
  function ficheCopyPlan(): void {
    const s = sel;
    if (!s || !s.organ) return;
    let items: PlanItem[] = [];
    try { items = capturerPlan(game, s.organ); } catch { items = []; }
    if (items.length < 2) return;
    carnet = ajouterPlan(carnet, items);
    ecrireCarnet(carnet);
    sfx.play('ui'); vibre(VIBRE_PLAN);
    prendrePlan(items, null);
    hud.toast('Plan copié : ' + resumePlan(items) + '. ' + gesteVerbe(true) + ' où le coller.', 'good', undefined, 'plan');
  }
  function ficheNextPlan(): void {
    carnet = planSuivant(carnet);
    ecrireCarnet(carnet);
    const lines = selLinesNow();
    if (lines) hud.showFiche(ficheModel(lines));
  }
  function fichePastePlan(): void {
    const s = sel;
    if (!s) return;
    prendrePlan(planCourant(carnet), { x: s.tx, y: s.ty });
  }
  function confirmColle(): void {
    if (!colle || !colle.at) return;
    let plan: CollePlan;
    try { plan = planColler(game, colle.items, colle.at.x, colle.at.y); } catch { return; }
    const n = poserPlan(plan.poses, true);
    try { for (const c of reglagesDuPlan(game, plan.poses)) command(c, true); } catch { /* réglage refusé : la pose reste */ }
    hud.toast(bilanColle(n, plan.total), n ? 'good' : 'bad', plan.poses[0], 'plan');
    colle.at = null; colle.plan = null; colle.key = '';
  }
  function doGoal(): void {
    const g = gesteDuGuide(game, hud.adviceId);
    if (!g) { hud.toast(hud.adviceId === 'def-rebrancher' ? 'Rien à rebrancher pour l’instant : voir le conseil.' : 'Rien à poser pour ce conseil.', 'info', undefined, 'geste'); return; }
    const avant = vueAvant;
    clearPending();
    geste = g; vueAvant = avant;
    // l'aperçu du geste doit tenir à l'écran, dans la zone que la barre de confirmation laisse libre
    const boite = boiteCadrable(apercuDuGeste(g), freeArea());
    const fin = glideSt ? { x: glideSt.x1, y: glideSt.y1, zoom: glideSt.z1 } : { x: cam.x, y: cam.y, zoom: cam.zoom };
    const cadre = boite ? cadrerApercu(boite, fin, cam.w, cam.h, freeArea()) : null;
    if (cadre) { vueAvant = avant || fin; glide(cadre.x, cadre.y, cadre.zoom); }
    else if (!boite) {
      const p = g.rebranche ? g.rebranche.pousses[0].to : g.pousse ? g.pousse.to : g.plan.poses[0];
      goto(p.x, p.y);
    }
  }
  /** Envoie les poses du plan comme le ferait le doigt ; renvoie le nombre de réussites. */
  function poserPlan(poses: { organ: OrganId; x: number; y: number }[], sons: boolean): number {
    let n = 0;
    for (const p of poses) {
      try {
        const r = applyCommand(game, { type: 'organe', organ: p.organ, x: p.x, y: p.y });
        if (r.ok) { n++; juice.placed(p.x, p.y, p.organ); }
      } catch { /* pose refusée : on passe à la suivante */ }
    }
    version++;
    if (n > 0) { undo = null; if (sons) { sfx.play(n > 1 ? 'pose' : 'organe'); hud.dismissIntro(); } }
    else if (sons && poses.length > 0) sfx.play('refus');
    return n;
  }
  function confirmGeste(): void {
    const vu = geste;
    geste = null; vueAvant = null;
    if (!vu) return;
    if (vu.genre === 'spawner') {
      const sg = vu.cible ? gesteSpawner(game, vu.cible, 0) : null;
      if (!sg) { hud.toast(bilanGeste(vu, 0), 'bad', undefined, 'geste'); return; }
      const n = poserPlan(sg.plan.poses, true);
      if (n) clearProposal();
      hud.toast(bilanGeste(sg, n), n ? 'good' : 'bad', sg.plan.poses[0], 'geste');
      return;
    }
    const g = gesteDuGuide(game, vu.conseil || (vu.genre === 'remplacer' ? 'def-remplacer' : 'def-renforcer'));
    if (!g) { hud.toast(bilanGeste(vu, 0), 'bad', undefined, 'geste'); return; }
    if (g.genre === 'rebrancher' && g.rebranche) {
      let n = 0;
      for (const p of g.rebranche.pousses) { if (grow(p.from, p.to).ok) n++; }
      hud.toast(bilanGeste(g, n), n ? 'good' : 'bad', g.rebranche.pousses[0].to, 'geste');
      gesteRepos = game.tick + AUTO.reposTicks;
      return;
    }
    if (g.genre === 'camp' && g.pousse) {
      const r = grow(g.pousse.from, g.pousse.to);
      hud.toast(r.ok ? bilanGeste(g, 1) : (r.reason || bilanGeste(g, 0)), r.ok ? 'good' : 'bad', g.pousse.to, 'geste');
      gesteRepos = game.tick + AUTO.reposTicks;
      return;
    }
    const n = poserPlan(g.plan.poses, true);
    hud.toast(bilanGeste(g, n), n ? 'good' : 'bad', g.plan.poses[0], 'geste');
    gesteRepos = game.tick + AUTO.reposTicks;
  }
  /** cible de l'objectif courant (flèche, halo, bouton « Montre-moi ») */
  let goal: Pt | null = null;
  let goalKey = '';
  let goalAt = -1e9;


  // ---- droit à l'erreur : « Annuler la pousse » reste offert tant que la fenêtre de la simulation est ouverte
  /** la dernière pousse lancée par le joueur : son id, et le tic où la fenêtre se ferme (recalculé toutes les UNDO_REFRESH_FRAMES images) */
  let undo: { id: number; until: number; rendu: Cost } | null = null;
  function armUndo(): void {
    const j = game.growth[game.growth.length - 1];
    undo = j && j.owner === undefined ? { id: j.id, until: game.tick, rendu: {} } : null;
    undoNow();
  }
  /** Interroge la simulation : la pousse est-elle encore annulable, de combien, pour combien. */
  function undoNow(): void {
    if (!undo) return;
    const ap = apercuAnnulation(game, { pousse: undo.id });
    if (!ap.ok) { undo = null; return; }
    undo.until = game.tick + Math.round(ap.secondes * TPS);
    undo.rendu = ap.rendu;
  }
  /** le dernier organe posé en pose directe : retrait rendu à 100 % par la simulation tant que la fenêtre est ouverte */
  let undoOrg: { id: number; x: number; y: number; nom: string; until: number; /** peinture en série : tout le lot, dans l'ordre de pose */ lot?: Pt[] } | null = null;
  function noteOrgane(t: Pt, organ: OrganId): void {
    const id = game.organAt.get(tkey(t.x, t.y));
    if (!id) return;
    undoOrg = { id, x: t.x, y: t.y, nom: ORGANS[organ].name, until: game.tick };
    undoOrgNow();
  }
  function undoOrgNow(): void {
    if (!undoOrg) return;
    const ap = apercuAnnulation(game, { organe: undoOrg.id });
    if (!ap.ok) { undoOrg = null; return; }
    undoOrg.until = game.tick + Math.round(ap.secondes * TPS);
  }
  function undoOrgane(): void {
    const u = undoOrg;
    if (!u || game.gameOver) return;
    undoOrg = null;
    // un lot de peinture rend tout, organe par organe, par la commande ordinaire
    const lot = u.lot && u.lot.length > 1 ? u.lot : [{ x: u.x, y: u.y }];
    lot.forEach((q, i) => { command({ type: 'retirer', x: q.x, y: q.y }, i > 0); });
    previewKey = '';
  }
  /** Retrait direct : l'organe retiré peut être reposé (coût normal) pendant RETRAIT_ANNULE_S secondes de jeu. */
  let undoRet: { organ: OrganId; x: number; y: number; nom: string; until: number } | null = null;
  function undoRetrait(): void {
    const u = undoRet;
    if (!u || game.gameOver) return;
    undoRet = null;
    const r = command({ type: 'organe', organ: u.organ, x: u.x, y: u.y });
    if (!r.ok) hud.toast(r.reason || 'Impossible de remettre l’organe.', 'bad', undefined, 'retrait-annule');
    previewKey = '';
  }
  function undoPush(): void {
    const u = undo;
    if (!u || game.gameOver) return;
    undo = null;
    const r = command({ type: 'annulerPousse', id: u.id });
    if (r.ok) { sfx.play('retire'); vibre(VIBRE_ANNULE); }
    previewKey = '';
  }

  /** Lance une pousse. Si elle vise un segment existant, c'est une jonction : on la suit jusqu'à la soudure. */
  function grow(from: Pt, to: Pt): CmdResult {
    let plan: JoinPlan | null = null;
    if (game.segments.has(tkey(to.x, to.y))) { try { plan = planGrowth(game, from, to) as JoinPlan; } catch { plan = null; } }
    const r = command({ type: 'pousser', from, to });
    if (r.ok) { armUndo(); vibre(VIBRE_POUSSE); }
    // vers une rive que rien ne laisse franchir : le Pont aérien (et l'évolution) existent
    { const cp = conseilPont(game, to); if (cp !== null) adviseOnce('conseil-pont', cp); }
    if (r.ok && plan && plan.ok && plan.join !== undefined) {
      hud.toast(plan.joinKind === 'reconnecte' ? 'Rebranchement lancé : la branche grise va revivre.' : 'Jonction lancée : chemin le plus court.', 'good', undefined, 'jonction');
      overlay.origin = null; overlay.originBrain = false;
    }
    return r;
  }

  // ---- tentacule proposé au doigt : premier toucher = proposition, rien n'est dépensé, puis « Pousser »
  /** la proposition affichée (tracé, départ, cible), ou null */
  let proposal: Proposition | null = null;
  /** « Changer » a été touché : le prochain toucher choisit le départ */
  let picking = false;
  /** clé de la dernière version de l'état pour laquelle la proposition a été calculée */
  let propKey = '';
  const clearProposal = (): void => { proposal = null; picking = false; propKey = ''; previewKey = ''; };
  /** Gisements libres proposés par le bouton Gisement : la liste reste la même pendant qu'on fait défiler avec « Autre ». */
  let gis: { liste: Gisement[] } | null = null;
  /** L'objectif en cours demande de relier un gisement par un tentacule : un spawner proposé en premier ferait échouer le geste. */
  const objectifGisement = (): boolean => genreDeCible(hud.objective ? hud.objective.cible : undefined) !== null;
  function nextDeposit(): void {
    if (game.gameOver) return;
    if (tool.kind !== 'tentacule') selectTool({ kind: 'tentacule' });
    if (geste && geste.genre === 'spawner') geste = null;
    const cur = proposal ? proposal.to : null;
    if (!gis || !estGisement(gis.liste, cur)) {
      const f = freeArea();
      const centre = { x: Math.floor(cam.wx((f.l + f.r) / 2)), y: Math.floor(cam.wy((f.t + f.b) / 2)) };
      // l'objectif en cours demande du fer, de l'or...: ce genre de gisement passe en premier, même loin de la vue
      gis = { liste: gisementsVoulus(game, centre, hud.objective ? hud.objective.cible : undefined, goal) };
    }
    let from: Pt | null = estGisement(gis.liste, cur) ? cur : null;
    for (let i = 0; i < gis.liste.length; i++) {
      const g = gisementSuivant(gis.liste, from);
      if (!g) break;
      from = { x: g.x, y: g.y };
      const np = proposeAt(from);
      if (np && (np.plan.ok || np.plan.reason === 'Pas assez de biomasse.')) {
        proposal = np; picking = false; propKey = ''; previewKey = '';
        // gisement hors du tapis : un spawner en un toucher d'abord (le joueur peut préférer pousser)
        geste = getPref('suggSpawner') === 'oui' && !objectifGisement() ? gesteSpawner(game, from, g.kind) : null;
        ensureVisible(g.x + 0.5, g.y + 0.5, false);
        return;
      }
    }
    gis = null;
    hud.say(AUCUN_GISEMENT, 'info', 'cmd:gisement');
  }
  function planFor(from: Pt, to: Pt): GrowthPlan | null { try { return planGrowth(game, from, to); } catch { return null; } }
  /** Calcule une proposition vers `to` : depuis `fixedFrom` s'il est donné, sinon le départ choisi, sinon le meilleur point relié. */
  function makeProposal(to: Pt, fixedFrom?: Pt): Proposition | null {
    const o = fixedFrom || overlay.origin;
    if (o) { const plan = planFor(o, to); return plan ? { from: o, to, plan, auto: false } : null; }
    const bp = bestPlan(to);
    return bp ? { from: bp.from, to, plan: bp.plan, auto: true } : null;
  }
  /** Proposition vers une tuile touchée : une branche grise se rebranche depuis le départ choisi si cela marche, sinon du meilleur point. */
  function proposeAt(t: Pt, fixedFrom?: Pt): Proposition | null {
    const seg = game.segments.get(tkey(t.x, t.y));
    if (seg && !seg.connected) {
      const o = fixedFrom || overlay.origin;
      if (o) { const plan = planFor(o, t); if (plan && plan.ok) return { from: o, to: t, plan, auto: false }; }
      const bp = bestPlan(t);
      return bp ? { from: bp.from, to: t, plan: bp.plan, auto: true } : null;
    }
    return makeProposal(t, fixedFrom);
  }
  /** Confirme la proposition affichée : la pousse part, la proposition s'efface. */
  function confirmProposal(): void {
    const pr = proposal;
    if (!pr || !pr.plan.ok || game.gameOver) return;
    const r = grow(pr.from, pr.to);
    if (r.ok) {
      // le cerveau reste choisi ; un tentacule choisi rend la main au départ automatique
      if (overlay.origin && !overlay.originBrain && overlay.origin.x === pr.from.x && overlay.origin.y === pr.from.y) overlay.origin = null;
      clearProposal();
    } else { propKey = ''; }
    previewKey = '';
  }
  /** Choix du départ au toucher : le tentacule relié ou la tuile du cerveau le plus proche du doigt. */
  function pickOriginAt(p: { x: number; y: number }): void {
    picking = false;
    const wx = cam.wx(p.x), wy = cam.wy(p.y);
    const cx = Math.floor(wx), cy = Math.floor(wy);
    const cands: Pt[] = [];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = cx + dx, y = cy + dy;
      if (isBrainTile(game, x, y) || (game.arche !== undefined && estNoyauArche(game, x, y))) { cands.push({ x, y }); continue; }
      const sg = game.segments.get(tkey(x, y));
      if (sg && sg.connected) cands.push({ x, y });
    }
    const pk = pickOrigin(cands, wx, wy);
    if (!pk) { hud.say(PICK_FAIL, 'bad', 'cmd:depart'); sfx.play('refus'); return; }
    if (isBrainTile(game, pk.x, pk.y)) { overlay.origin = { x: game.brain.x, y: game.brain.y }; overlay.originBrain = true; }
    else { overlay.origin = pk; overlay.originBrain = false; }
    if (proposal) { const np = makeProposal(proposal.to); if (np) proposal = np; propKey = ''; }
    previewKey = '';
  }
  /** Un toucher sur la carte, outil Tentacule en main, mode « proposer puis confirmer ». */
  function actTentacleTouch(t: Pt, p: { x: number; y: number }): void {
    const wx = cam.wx(p.x), wy = cam.wy(p.y);
    const seg = game.segments.get(tkey(t.x, t.y));
    const brainTile = isBrainTile(game, t.x, t.y);
    const connected = !!seg && seg.connected;
    if (proposal) {
      if (isConfirmTap(proposal, wx, wy)) { confirmProposal(); return; }
      if (brainTile || connected) {
        // un autre départ, la même cible
        if (brainTile) { overlay.origin = { x: game.brain.x, y: game.brain.y }; overlay.originBrain = true; }
        else { overlay.origin = t; overlay.originBrain = false; }
        const np = makeProposal(proposal.to);
        if (np) proposal = np;
      } else {
        // une autre cible, le même départ
        const np = proposeAt(t, proposal.auto ? undefined : proposal.from);
        if (np) proposal = np; else hud.say('Aucun point relié d’où pousser.', 'bad', 'cmd:depart');
      }
      propKey = ''; previewKey = '';
      return;
    }
    if (brainTile) { overlay.origin = { x: game.brain.x, y: game.brain.y }; overlay.originBrain = true; return; }
    if (connected) {
      const o = overlay.origin;
      if (o && !overlay.originBrain && o.x === t.x && o.y === t.y) overlay.origin = null; // retoucher le départ l'annule
      else if (o && !overlay.originBrain) {
        // un tentacule est déjà le départ : toucher un autre segment propose de les joindre
        const plan = planFor(o, t);
        if (plan && plan.ok) { proposal = { from: o, to: t, plan, auto: false }; propKey = ''; }
        else {
          overlay.origin = t; overlay.originBrain = false;
          hud.say((plan && plan.reason ? plan.reason + ' ' : '') + 'Ce tentacule devient le départ.', 'info', 'depart-refus:' + (plan && plan.reason ? plan.reason : ''));
        }
      } else { overlay.origin = t; overlay.originBrain = false; }
      previewKey = '';
      return;
    }
    const np = proposeAt(t);
    if (np) { proposal = np; propKey = ''; }
    else hud.say(seg ? 'Aucun point relié d’où rebrancher cette branche.' : 'Aucun point relié d’où pousser.', 'bad', 'cmd:depart');
    previewKey = '';
  }

  /** Première pose ou pousse directe au doigt : une explication, une seule fois. */
  function bienvenueDirect(): boolean {
    try {
      if (window.localStorage.getItem(DIRECT_VU_KEY)) return false;
      window.localStorage.setItem(DIRECT_VU_KEY, '1');
    } catch { return false; }
    hud.toast(DIRECT_BIENVENUE, 'info', undefined, 'direct');
    return true;
  }
  /** Astuce tactile après une pose au doigt : une seule fois par geste, jamais en même temps que la bienvenue. */
  function astuceTactile(organ: OrganId | null): void {
    const a = astuceApresPose(uiState(game).done, organ === 'epine' || organ === 'paroi');
    if (a) adviseOnce(a.id, a.texte);
  }

  /** Clic ou toucher court sur la tuile t. */
  function act(t0: Pt, p: { x: number; y: number }, touch: boolean): void {
    if (game.gameOver) return;
    if (colle) { colle.at = { x: t0.x, y: t0.y }; colle.key = ''; return; }
    if (pontVise) { actPont(t0); return; }
    if (drapeauVise) {
      // un toucher plante (ou déplace) le drapeau propre de la couveuse, puis la fiche revient
      const id = drapeauVise;
      if (command(commandeDrapeauPropre(id, t0)).ok) {
        drapeauVise = 0;
        hud.say('Drapeau de la couveuse planté : ses créatures en Chasse et en Assaut s’y rassemblent.', 'good', 'cmd:drapeau-couveuse');
        sfx.play('uiValide');
        const lines = selLinesNow();
        if (lines) hud.showFiche(ficheModel(lines));
      }
      return;
    }
    if (rucheVise) { actRuche(t0); return; }
    if (archeVise) { actArche(t0); return; }
    if (krakenVise) { actKraken(t0); return; }
    if (cycloneVise) { actCyclone(t0); return; }
    if (bacVise) { actBac(t0); return; }
    if (tool.kind === 'ralliement') {
      // un toucher plante (ou déplace) le drapeau ; retoucher le drapeau le lève
      const had = game.ralliement !== undefined;
      const cmd = commandeToucher(game, t0, cam.wx(p.x), cam.wy(p.y));
      if (command(cmd).ok) {
        if (cmd.type === 'ralliement' && cmd.pt === null) hud.say(MESSAGE_LEVE, 'info', 'cmd:ralliement');
        else hud.say(messagePose(had), 'good', 'cmd:ralliement');
        sfx.play('uiValide');
      }
      return;
    }
    const t = snapLine(t0, cam.wx(p.x), cam.wy(p.y));
    const k = tkey(t.x, t.y);
    if (tool.kind === 'aucun') {
      // un organe de traitement : sa fiche de réglage plutôt que l'infobulle
      const oid = game.organAt.get(k);
      const org = oid ? game.organs.get(oid) : undefined;
      // à la souris, un organe réglable ouvre directement sa fiche de réglage ; au doigt, la fiche d'inspection propose « Régler »
      if (org && tunable(org.type) && !touch) { openTune(org); return; }
      tune.close();
      selectAt(t0, p, touch);
      return;
    }
    if (tool.kind === 'tentacule') {
      if (picking) { pickOriginAt(p); return; }
      if (touch && doigt() === 'confirmer') { actTentacleTouch(t, p); return; }
      const bienvenue = touch ? bienvenueDirect() : false;
      const undo0 = undo;
      const o = overlay.origin;
      const seg = game.segments.get(k);
      if (isBrainTile(game, t.x, t.y)) {
        // le cerveau devient le départ, et le reste jusqu'à nouvel ordre
        overlay.origin = { x: game.brain.x, y: game.brain.y }; overlay.originBrain = true;
      } else if (game.arche !== undefined && estNoyauArche(game, t.x, t.y)) {
        // le noyau de l'Arche volante devient le départ (un second cerveau)
        overlay.origin = { x: t.x, y: t.y }; overlay.originBrain = false;
      } else if (seg && !seg.connected) {
        // branche coupée : on la rebranche, depuis le départ choisi ou le point relié le plus proche
        let from: Pt | null = null;
        if (o) { try { if (planGrowth(game, o, t).ok) from = o; } catch { from = null; } }
        if (!from) { const bp = bestPlan(t); if (bp) from = bp.from; }
        if (from) grow(from, t);
        else { hud.toast('Aucun point relié d’où rebrancher cette branche.', 'bad', undefined, 'cmd:depart'); sfx.play('refus'); }
      } else if (seg) {
        if (o && !overlay.originBrain && o.x === t.x && o.y === t.y) overlay.origin = null; // retoucher le départ l'annule
        else if (o && overlay.originBrain) {
          overlay.origin = t; overlay.originBrain = false;
        } else if (o) {
          // un départ est choisi : toucher un autre segment les joint, si cela raccourcit quelque chose
          let plan: JoinPlan | null = null;
          try { plan = planGrowth(game, o, t) as JoinPlan; } catch { plan = null; }
          if (plan && plan.ok) grow(o, t);
          else {
            overlay.origin = t; overlay.originBrain = false;
            hud.say((plan && plan.reason ? plan.reason + ' ' : '') + 'Ce tentacule devient le départ.', 'info', 'depart-refus:' + (plan && plan.reason ? plan.reason : ''));
          }
        }
        else {
          overlay.origin = t; overlay.originBrain = false;
        }
      } else if (o) {
        // une pousse réussie depuis un tentacule rend la main au départ automatique ; le cerveau, lui, reste choisi
        if (grow(o, t).ok && !overlay.originBrain) overlay.origin = null;
      } else {
        const bp = bestPlan(t);
        if (bp) grow(bp.from, t);
        else { hud.toast('Aucun point relié d’où pousser.', 'bad', undefined, 'cmd:depart'); sfx.play('refus'); }
      }
      previewKey = '';
      if (touch && !bienvenue && undo && undo !== undo0) astuceTactile(null);
    } else if (tool.kind === 'organe') {
      const wx = cam.wx(p.x), wy = cam.wy(p.y);
      const organ = tool.organ;
      if (!touch) { command({ type: 'organe', organ, x: t.x, y: t.y }); return; } // souris : un clic pose
      const direct = poseDirecte(touch, doigt(), serie);
      // doigt : le premier toucher montre un fantôme, « Poser » (ou un toucher sur le fantôme) confirme
      const can = (q: Pt): boolean => ghostCheck(q).ok;
      if (!direct && ghost && isGhostConfirm(ghost, wx, wy) && can(ghost)) { confirmGhost(); return; }
      const target = ORGANS[organ].place === 'ligne' ? t : snapFree(t0, wx, wy, can);
      if (direct && can(target)) {
        const r = command({ type: 'organe', organ, x: target.x, y: target.y });
        if (r.ok) { noteOrgane(target, organ); if (!bienvenueDirect()) astuceTactile(organ); }
        ghost = null; previewKey = ''; return;
      }
      ghost = target; // en série, un toucher invalide ne fait qu'afficher sa raison dans la barre
      previewKey = '';
    } else if (tool.kind === 'retirer') {
      // on vise large : la chose retirable la plus proche à moins de REMOVE_SNAP_TILES
      const rt = pickRemovable((x, y) => { const kk = tkey(x, y); return game.organAt.has(kk) || game.segments.has(kk) || scarAt(kk); }, t0, cam.wx(p.x), cam.wy(p.y));
      if (!rt) { removal = null; hud.say('Rien à retirer ici.', 'info', 'cmd:retirer'); return; }
      const rm = describeRemoval(tkey(rt.x, rt.y));
      if (!rm) { removal = null; return; }
      // au doigt tout retrait se confirme ; à la souris, seulement un tentacule de plusieurs segments
      // (un organe seul part tout de suite, avec un bouton Annuler pendant quelques secondes)
      if (!retraitDirect(rm.r) && (touch || rm.r.segments > 1 || (rm.r.annul && rm.r.annul.genre === 'pousse'))) { removal = rm; remKey = ''; previewKey = ''; return; }
      removal = rm;
      confirmRemoval();
    }
  }

  // ---- fiche d'inspection fixe (ux-05)
  /** Ferme la fiche d'inspection et la fiche de réglage. */
  function closeInspect(): void { sel = null; overlay.selected = null; hud.hideFiche(); tune.close(); }
  function openTune(org: { id: number; x: number; y: number; type: string }): void {
    const o = game.organs.get(org.id);
    if (!o) return;
    sel = { organ: o.id, tx: o.x, ty: o.y, wx: o.x + 0.5, wy: o.y + 0.5, tuning: true, fresh: false };
    hud.hideFiche();
    tune.open(o, { x: cam.sx(o.x + 0.5), y: cam.sy(o.y + 0.5) });
    tune.update(game);
  }
  /** Choisit ce qu'on touche : l'organe le plus proche du doigt, sinon ce qui est sous lui ; du sol nu ferme la fiche. */
  function selectAt(t0: Pt, p: { x: number; y: number }, touch: boolean): void {
    const wx = cam.wx(p.x), wy = cam.wy(p.y);
    let id = 0;
    if (game.arche !== undefined && toucheArche(game, wx, wy)) {
      // l'île de l'Arche volante passe au-dessus de tout : la toucher ouvre sa fiche
      const c = centreArche(game) as Pt;
      sel = { organ: 0, arche: true, tx: game.arche.gx, ty: game.arche.gy, wx: c.x, wy: c.y, tuning: false, fresh: true };
      return;
    }
    if (touch) {
      // doigt : le plus proche du point touché ; un second toucher au même endroit passe au voisin suivant
      const r = pickTouch(game.organs.values(), wx, wy, cam.zoom, INSPECT_SNAP_PX, p.x, p.y, performance.now(), inspectTouch);
      inspectTouch = r.mem; id = r.id;
    } else id = game.organAt.get(tkey(t0.x, t0.y)) || 0;
    if (id) {
      const o = game.organs.get(id);
      if (o) { sel = { organ: id, tx: o.x, ty: o.y, wx: o.x + 0.5, wy: o.y + 0.5, tuning: false, fresh: true }; return; }
    }
    const lines = buildTip(t0, wx, wy, true);
    if (!lines.length) { closeInspect(); overlay.rangeOrgan = 0; overlay.brainRange = false; overlay.rangeAt = null; return; }
    sel = { organ: 0, tx: t0.x, ty: t0.y, wx, wy, tuning: false, fresh: true };
  }
  /** Place un point du monde au centre de la zone libre, si l'interface le cache ou s'il est hors de la vue. */
  function ensureVisible(wx: number, wy: number, force: boolean): void {
    try { refreshInsets(); } catch { /* interface pas prête */ }
    const f = freeArea();
    const x = cam.sx(wx), y = cam.sy(wy), m = 30;
    if (!force && x >= f.l + m && x <= f.r - m && y >= f.t + m && y <= f.b - m) return;
    const fx = (f.l + f.r) / 2, fy = (f.t + f.b) / 2;
    glide(wx - (fx - cam.w / 2) / cam.zoom, wy - (fy - cam.h / 2) / cam.zoom);
  }
  /** Les lignes de la chose choisie ; règle aussi la portée et l'anneau. null (et la fiche se ferme) si elle a disparu. */
  function selLinesNow(): TipLine[] | null {
    const s = sel;
    if (!s) return null;
    let lines: TipLine[];
    if (s.arche) {
      const c = centreArche(game);
      if (c === null) return null;
      s.wx = c.x; s.wy = c.y;
      overlay.selected = { x: c.x, y: c.y, r: 3.6 };
      return lignesArche(game);
    }
    if (s.organ) {
      const o = game.organs.get(s.organ);
      if (!o) return null;
      s.tx = o.x; s.ty = o.y; s.wx = o.x + 0.5; s.wy = o.y + 0.5;
    }
    lines = buildTip({ x: s.tx, y: s.ty }, s.wx, s.wy, true);
    overlay.selected = { x: s.organ ? s.wx : s.tx + 0.5, y: s.organ ? s.wy : s.ty + 0.5, r: 0.62 };
    return lines.length || s.organ ? lines : null;
  }
  /** « Annulable encore N s » pour un organe frais (droit à l'erreur), sinon rien. */
  function ficheFraiche(id: number): string | undefined {
    const ap = apercuAnnulation(game, { organe: id });
    return ap.ok ? ligneFiche(ap.secondes) : undefined;
  }
  function copierLabel(id: number): string | undefined {
    try { const n = capturerPlan(game, id).length; return n >= 2 ? libelleCopier(n) : undefined; } catch { return undefined; }
  }
  function ficheModel(lines: TipLine[]): FicheModel {
    const s = sel!;
    const sp = splitLines(lines);
    const o = s.organ ? game.organs.get(s.organ) : undefined;
    if (s.arche && game.arche !== undefined) {
      const def = ORGANS.arche, a = game.arche;
      return {
        subject: 'arche', organ: 'arche', title: def.name, hp: { cur: Math.ceil(a.hp), max: Math.ceil(a.maxHp) }, status: sp.status,
        desc: def.desc, more: sp.body.map((l) => l.t), next: null, tune: false, codex: true, remove: false, pont: libelleArche(game),
      };
    }
    if (o) {
      const def = ORGANS[o.type];
      const more = sp.body.map((l) => l.t);
      let rows: [string, string][] = [];
      try { rows = organFacts(o.type, ((game.evo.mods as { organRange?: number }).organRange) || 1); } catch { rows = []; }
      for (const [k, v] of rows) more.push(k + ' : ' + v + '.');
      const ids = orderedOrgans(game, o.type);
      return {
        subject: 'o' + o.id, organ: o.type, title: def.name, hp: { cur: Math.ceil(o.hp), max: Math.ceil(o.maxHp) }, status: sp.status,
        desc: def.desc, more, next: nextLabel(ids, o.id), tune: tunable(o.type), codex: true, remove: true,
        annulable: ficheFraiche(o.id), orders: consigneModel(o, consignesAuxAutres(game.organs, o.id).length, game),
        same: true, copier: copierLabel(o.id), pont: libelleKraken(game, o) ?? libelleCyclone(game, o) ?? libelleRuche(o) ?? libelleVessie(o) ?? libellePont(o),
      };
    }
    const k = tkey(s.tx, s.ty);
    return {
      subject: 'p' + s.tx + ',' + s.ty, organ: null, title: sp.title || 'Ici', hp: sp.hp, status: sp.status,
      desc: sp.body.slice(0, 2).map((l) => l.t).join('\n'), more: sp.body.slice(2).map((l) => l.t), next: null, tune: false, codex: false, remove: game.segments.has(k),
      coller: libelleColler(carnet) || undefined, autrePlan: carnet.plans.length > 1,
      pousser: !game.gameOver && !isBrainTile(game, s.tx, s.ty) && !(game.segments.get(k)?.connected),
    };
  }
  /** Chaque image : portée et anneau de la chose choisie ; la fiche se rafraîchit toutes les FICHE_REFRESH_FRAMES images. */
  function refreshSel(n: number): TipLine[] | null {
    const s = sel;
    if (!s || game.gameOver) { if (s) closeInspect(); return null; }
    const lines = selLinesNow();
    if (!lines) { closeInspect(); return null; }
    if (s.tuning) { if (!tune.openId) { sel = null; overlay.selected = null; } return lines; }
    if (drapeauVise === 0 && (s.fresh || n % FICHE_REFRESH_FRAMES === 0)) {
      hud.showFiche(ficheModel(lines));
      if (s.fresh) { s.fresh = false; ensureVisible(s.organ ? s.wx : s.tx + 0.5, s.organ ? s.wy : s.ty + 0.5, !!s.force); }
    }
    return lines;
  }
  /** « Montrer » : fait ressortir des types d'organes, puis s'efface seul. */
  function showTypes(types: string[], label: string): void {
    let n = 0;
    for (const o of game.organs.values()) if (types.includes(o.type)) n++;
    focusInfo = focusText(label, n);
    overlay.focus = { types: new Set(types), until: performance.now() + FOCUS_MS };
    minimap.focus = overlay.focus;
    hud.close();
    closeInspect();
  }
  let focusInfo = '';
  function clearFocus(): void { overlay.focus = null; minimap.focus = null; }
  /** « Voir » : mène la vue au prochain organe du type (problèmes d'abord) et l'ouvre dans la fiche. */
  const seenLast = new Map<string, number>();
  function seeType(type: string): void {
    const id = nextOrgan(game, type, seenLast.get(type) || 0);
    const o = game.organs.get(id);
    if (!o) return;
    seenLast.set(type, id);
    hud.close();
    sel = { organ: id, tx: o.x, ty: o.y, wx: o.x + 0.5, wy: o.y + 0.5, tuning: false, fresh: true, force: true };
    tune.close();
  }
  /** Pastille Soucis : mène au prochain organe coupé, à sec ou blessé et ouvre sa fiche. */
  let dernierSouci = 0;
  function nextTrouble(): void {
    const id = souciSuivant(soucis(game), dernierSouci);
    const o = game.organs.get(id);
    if (!o) return;
    dernierSouci = id;
    hud.close();
    sel = { organ: id, tx: o.x, ty: o.y, wx: o.x + 0.5, wy: o.y + 0.5, tuning: false, fresh: true, force: true };
    tune.close();
  }
  function ficheNext(): void {
    const s = sel;
    if (!s || !s.organ) return;
    const o = game.organs.get(s.organ);
    if (!o) return;
    const nx = nextInList(orderedOrgans(game, o.type), o.id);
    const n = game.organs.get(nx.id);
    if (!n) return;
    sel = { organ: n.id, tx: n.x, ty: n.y, wx: n.x + 0.5, wy: n.y + 0.5, tuning: false, fresh: false };
    ensureVisible(n.x + 0.5, n.y + 0.5, true);
  }
  // ------------------------------------------------------------ objectif d'épargne
  /** Choisit la cible d'épargne (la précédente est remplacée) ; le toast dit pourquoi si c'est impossible. */
  function epargner(cible: CibleEpargne): void {
    const refus = raisonRefus(game, cible);
    if (refus !== null) { hud.toast(refus, 'bad', undefined, 'epargne'); sfx.play('refus'); return; }
    const avant = game.epargne;
    const r = command({ type: 'epargne', cible });
    if (!r.ok) return;
    sfx.play('uiValide');
    if (avant !== undefined && avant.kind === cible.kind && avant.id === cible.id) return;
    const nom = nomCible(cible.kind, cible.id);
    hud.toast('Épargne pour : ' + nom + '. Nodules, glandes et méga-bibittes concurrentes laissent le prix de côté ; défense, réparations et entretien continuent.', 'good', undefined, 'epargne');
    const lines = selLinesNow();
    if (lines && sel) hud.showFiche(ficheModel(lines));
  }
  function epargneAnnuler(): void {
    const e = game.epargne;
    if (e === undefined) return;
    if (!command({ type: 'epargne', cible: null }).ok) return;
    sfx.play('ui');
    hud.toast('Épargne annulée : ' + nomCible(e.kind, e.id) + '.', 'info', undefined, 'epargne');
    const lines = selLinesNow();
    if (lines && sel) hud.showFiche(ficheModel(lines));
  }
  /** « Lancer » : une méga-bibitte reçoit sa consigne de couveuse ; un organe passe en main, à toi de choisir l'emplacement. */
  function epargneLancer(): void {
    const e = game.epargne;
    if (e === undefined) return;
    if (e.kind === 'organe') {
      selectTool({ kind: 'organe', organ: e.id as OrganId });
      hud.toast('Choisis l’emplacement de ' + nomCible(e.kind, e.id).toLowerCase() + ' : il est payé à la pose.', 'info', undefined, 'epargne');
      return;
    }
    const r = command({ type: 'epargneLancer' });
    if (r.ok) hud.toast('Couvaison lancée pour ' + nomCible(e.kind, e.id) + ' : l’épargne reste jusqu’à la naissance, le prix est payé à l’éclosion.', 'good', undefined, 'epargne');
  }
  /** Boutons de consigne de la fiche : une commande, puis la fiche se rafraîchit tout de suite. */
  function ficheOrder(hatch?: CreatureId, posture?: PostureId): void {
    const s = sel;
    if (!s || !s.organ) return;
    const r = command(commandeConsigne(s.organ, hatch, posture));
    if (!r.ok) return;
    sfx.play('ui');
    const lines = selLinesNow();
    if (lines) hud.showFiche(ficheModel(lines));
  }
  /** « Envoyer au drapeau » : retour au drapeau général, ou passage en mode pose du drapeau propre. */
  function ficheDrapeau(mode: 'poser' | 'general'): void {
    const s = sel;
    if (!s || !s.organ) return;
    if (mode === 'general') {
      if (!command(commandeDrapeauGeneral(s.organ)).ok) return;
      sfx.play('ui');
      const lines = selLinesNow();
      if (lines) hud.showFiche(ficheModel(lines));
      return;
    }
    const id = s.organ, garde = s;
    selectTool({ kind: 'aucun' });
    clearPending();
    hud.hideFiche();
    // la couveuse reste sélectionnée : son trait vers le drapeau se voit pendant la pose
    sel = garde; overlay.selected = { x: garde.wx, y: garde.wy, r: 0.62 };
    drapeauVise = id;
  }
  /** « Appliquer aux autres » : une commande de consigne par organe qui diffère. */
  function ficheOrderAll(): void {
    const s = sel;
    if (!s || !s.organ) return;
    let n = 0;
    for (const c of consignesAuxAutres(game.organs, s.organ)) if (command(c, true).ok) n++;
    if (n === 0) return;
    sfx.play('ui');
    hud.toast('Consigne appliquée à ' + n + (n > 1 ? ' organes.' : ' organe.'), 'good', undefined, 'consigne-tous');
    const lines = selLinesNow();
    if (lines) hud.showFiche(ficheModel(lines));
  }
  function ficheRemove(): void {
    const s = sel;
    if (!s) return;
    const rm = describeRemoval(tkey(s.tx, s.ty));
    if (!rm) return;
    selectTool({ kind: 'retirer' });
    removal = rm; remKey = ''; previewKey = '';
    if (retraitDirect(rm.r)) { closeInspect(); confirmRemoval(); selectTool({ kind: 'aucun' }); }
  }

  /** Retire ce que la proposition montre, puis dit ce qui est revenu. */
  function confirmRemoval(): void {
    const rm = removal;
    removal = null; remKey = ''; previewKey = '';
    if (!rm || game.gameOver) return;
    const oid = game.organAt.get(rm.key);
    const organ = oid ? game.organs.get(oid) : undefined;
    const before = { ...game.stock };
    // une pousse jeune proposée : on l'annule en entier (rendu intégral), l'événement `annule` le dit
    if (rm.r.annul && rm.r.annul.genre === 'pousse') { command({ type: 'annulerPousse', x: tkeyX(rm.key), y: tkeyY(rm.key) }); return; }
    const r = command({ type: 'retirer', x: tkeyX(rm.key), y: tkeyY(rm.key) });
    if (r.ok && organ) undoRet = { organ: organ.type, x: organ.x, y: organ.y, nom: ORGANS[organ.type].name, until: game.tick + RETRAIT_ANNULE_S * TPS };
    // un remboursement intégral est déjà dit par l'événement `annule` : pas de second message
    const dit = game.events.some((e) => e.type === 'annule');
    if (r.ok && !dit) {
      if (organ) {
        const back: string[] = [];
        for (const id of ITEM_ORDER) { const d = Math.floor(game.stock[id] - before[id] + 0.01); if (d > 0) back.push(d + ' de ' + ITEMS[id].name.toLowerCase()); }
        hud.toast('Organe retiré' + (back.length ? ', ' + back.join(' et ') + (back.length > 1 ? ' rendus' : ' rendue') : '') + '.', 'info', undefined, 'retire');
      } else if (rm.r.segments > 1) hud.toast(rm.r.segments + ' segments retirés.', 'info', undefined, 'retire');
    }
  }

  // ---- peinture en série au doigt : maintenir puis glisser pose les organes valides le long du trajet (PEINTURE_MAX au plus)
  function peindre(d: Down, p: { x: number; y: number }): void {
    if (tool.kind !== 'organe' || game.gameOver) return;
    const organ = tool.organ;
    const t = tileAt(p.x, p.y);
    const chemin = d.lastT ? tuilesEntre(d.lastT, t) : [tileAt(d.x0, d.y0), ...tuilesEntre(tileAt(d.x0, d.y0), t)];
    d.lastT = t;
    if (!chemin.length) return;
    const valide = (q: Pt): boolean => { try { return canPlaceOrgan(game, organ, q.x, q.y).ok; } catch { return false; } };
    for (const q of lotPeinture(chemin, valide, d.lot.length)) {
      if (!command({ type: 'organe', organ, x: q.x, y: q.y }, true).ok) break; // stock épuisé : on s'arrête
      d.lot.push(q);
    }
  }
  /** Fin de la peinture : un seul message groupé, un seul bouton Annuler pour tout le lot. */
  function finPeinture(d: Down): void {
    if (tool.kind !== 'organe') return;
    const organ = tool.organ, n = d.lot.length;
    previewKey = '';
    if (n === 0) { hud.say(messageLot('', 0, {}), 'info', 'peinture'); return; }
    hud.toast(messageLot(ORGANS[organ].name, n, ORGANS[organ].cost), 'good', undefined, 'peinture');
    const first = d.lot[0];
    const id = game.organAt.get(tkey(first.x, first.y));
    if (!id) return;
    undoOrg = { id, x: first.x, y: first.y, nom: ORGANS[organ].name, until: game.tick, lot: d.lot.slice() };
    undoOrgNow();
    vibre(VIBRE_LOT);
    if (!bienvenueDirect()) astuceTactile(organ);
  }
  // ---- glisser depuis un bouton de la barre rapide : la visée est décalée au-dessus du doigt, lâcher sur la carte pose
  let btnDrag = false;
  const memeOutil = (a: Tool, b: Tool): boolean => a.kind === b.kind && (a.kind !== 'organe' || (b.kind === 'organe' && a.organ === b.organ));
  function glisserOutil(phase: 'debut' | 'bouge' | 'fin' | 'annule', t: Tool, cx: number, cy: number): void {
    if (!game || game.gameOver) { btnDrag = false; mouse = null; return; }
    const r = canvas.getBoundingClientRect();
    const p = { x: cx - r.left, y: cy - r.top - DECALE_VISEE_PX };
    if (phase === 'debut') {
      if (!memeOutil(tool, t)) selectTool(t, true);
      if (!memeOutil(tool, t)) { btnDrag = false; return; } // outil refusé (stade trop bas)
      btnDrag = true; hud.dismissIntro(); clearDown();
    }
    if (!btnDrag) return;
    if (phase === 'debut' || phase === 'bouge') { mouse = p; return; }
    btnDrag = false; mouse = null; previewKey = '';
    const sur = document.elementFromPoint(cx, cy) === canvas;
    if (phase === 'fin' && sur && memeOutil(tool, t)) { lastPtrTouch = true; renderer.touchView = true; act(tileAt(p.x, p.y), p, true); }
  }
  const clearDown = (): void => { if (down) window.clearTimeout(down.timer); down = null; };
  /** abandonne tout geste en cours : pointeurs, pincement, appui */
  const dropGestures = (): void => {
    pointers.clear(); pinch = null; clearDown(); mouse = null;
    overlay.armed = null; delete canvas.dataset.pan;
  };

  // pas de menu d'appui long ni de zoom natif du navigateur sur le jeu
  wrap.addEventListener('contextmenu', (e) => { const t = e.target as HTMLElement | null; if (!t || t.tagName !== 'TEXTAREA') e.preventDefault(); });
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) wrap.addEventListener(ev, (e) => e.preventDefault());
  canvas.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  wrap.addEventListener('dblclick', (e) => e.preventDefault());
  // ---- curseur au clavier : une tuile visée sans souris (K), les flèches la déplacent, Entrée agit comme un clic
  let curseur: Pt | null = null;
  const curseurEl = h('div', 'vx-curseur', undefined, wrap);
  curseurEl.hidden = true; curseurEl.setAttribute('aria-hidden', 'true');
  const curseurPx = (c: Pt): { x: number; y: number } => ({ x: cam.sx(c.x + 0.5), y: cam.sy(c.y + 0.5) });
  /** Place le repère sur la tuile visée et fait suivre la « souris » du jeu (fantôme, infobulle, aperçu). */
  /** Mouvement réduit : réglage du système ou réglage d'effets du jeu. */
  const mouvementReduit = (): boolean => reducedMotion() || getPref('effets') === 'reduits';
  function curseurSync(): void {
    if (!curseur) { curseurEl.hidden = true; return; }
    const p = curseurPx(curseur);
    mouse = p;
    const z = Math.max(cam.zoom, 26); // jamais plus petit qu'un doigt de repère : bien visible même très dézoomé
    curseurEl.hidden = false;
    curseurEl.classList.toggle('vx-calme', mouvementReduit());
    curseurEl.style.width = curseurEl.style.height = z + 'px';
    curseurEl.style.transform = 'translate(' + (p.x - z / 2) + 'px,' + (p.y - z / 2) + 'px)';
  }
  function curseurAllumer(): void {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    const fr = freeArea();
    curseur = mouse ? tileAt(mouse.x, mouse.y) : tileAt((fr.l + fr.r) / 2, (fr.t + fr.b) / 2);
    curseurSync();
    hud.say('Curseur au clavier : flèches ou ZQSD pour viser (Maj : 5 tuiles), Entrée pour agir, K ou Échap pour le ranger.', 'info', 'curseur');
  }
  function curseurEteindre(): void { if (!curseur) return; curseur = null; mouse = null; previewKey = ''; curseurSync(); }
  function curseurBouger(dx: number, dy: number): void {
    if (!curseur) return;
    curseur = { x: curseur.x + dx, y: curseur.y + dy };
    // le repère reste dans la zone libre : la vue suit quand il en sort
    const fr = freeArea(), m = 30;
    const p = curseurPx(curseur);
    const ex = p.x < fr.l + m ? p.x - (fr.l + m) : p.x > fr.r - m ? p.x - (fr.r - m) : 0;
    const ey = p.y < fr.t + m ? p.y - (fr.t + m) : p.y > fr.b - m ? p.y - (fr.b - m) : 0;
    if (ex || ey) { cancelGlide(); cam.x += ex / cam.zoom; cam.y += ey / cam.zoom; }
    curseurSync();
  }
  suivreEntree();
  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    if (!game) return;
    curseurEteindre();
    hud.dismissIntro(); // l'encart d'accueil s'efface dès qu'on touche la carte
    cancelGlide();
    const p = local(e);
    const touch = e.pointerType === 'touch';
    lastPtrTouch = touch; renderer.touchView = touch;
    const nowPd = performance.now();
    // un doigt perdu sans pointerup ne doit pas avaler les touchers suivants
    const stale = stalePointerIds(pointers, nowPd);
    if (stale.length) { for (const id of stale) pointers.delete(id); if (pointers.size < 2) pinch = null; if (!pointers.size) dropGestures(); }
    pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType, t: nowPd });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
    if (touch) { lastTouch = performance.now(); mouse = null; seenMouse = null; } else mouse = p;
    if (touch && pointers.size >= 2) {
      // deuxième doigt : pincement, on abandonne le geste en cours
      clearDown();
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      }
      mouse = null;
      return;
    }
    clearDown();
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    const t = tileAt(p.x, p.y);
    const d: Down = {
      id: e.pointerId, x0: p.x, y0: p.y, type: e.pointerType, button: e.button,
      mode: e.button === 0 ? 'attente' : 'vue', last: -1, moved: false, consumed: false, timer: 0, t0: performance.now(), armed: false, lot: [], lastT: null,
      from: e.button === 0 && tool.kind === 'tentacule' && !game.gameOver && isOrigin(t.x, t.y) ? t : null,
    };
    if (touch && e.button === 0 && tool.kind === 'tentacule' && !game.gameOver && doigt() === 'direct') {
      const wx = cam.wx(p.x), wy = cam.wy(p.y);
      const cands: Pt[] = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = t.x + dx, y = t.y + dy;
        if (isOrigin(x, y)) cands.push({ x, y });
      }
      d.from = departGlisser(cands, wx, wy);
    }
    if (session.actif) { d.mode = 'vue'; d.from = null; down = d; return; } // mode photo : on ne fait que déplacer la vue
    if (e.button !== 0) e.preventDefault();
    if (e.button === 0 && e.shiftKey && !touch && tool.kind === 'organe' && !game.gameOver) {
      // Maj + glisser : pose en série (murs de parois, rangées d'épines)
      d.mode = 'serie'; d.last = tkey(t.x, t.y);
      command({ type: 'organe', organ: tool.organ, x: t.x, y: t.y });
    }
    if (touch && d.from && doigt() === 'confirmer') {
      // au doigt, tracer depuis un point demande un court appui maintenu : sinon, glisser déplace la vue
      d.timer = window.setTimeout(() => {
        if (down === d && !d.moved) { d.armed = true; overlay.armed = d.from; }
      }, 250);
    } else if (touch && peintureArmable(touch, doigt(), tool.kind === 'organe' && !game.gameOver ? tool.organ : null)) {
      // organe en ligne ou mur : un court appui maintenu arme la peinture en série ; plus long, la fiche comme d'habitude
      d.timer = window.setTimeout(() => {
        if (down !== d || d.moved) return;
        d.armed = true; vibre(VIBRE_TRACE);
        d.timer = window.setTimeout(() => {
          if (down === d && !d.moved) { d.consumed = true; selectAt(tileAt(d.x0, d.y0), { x: d.x0, y: d.y0 }, true); }
        }, Math.max(0, MAP_HOLD_MS - PEINTURE_ARME_MS));
      }, PEINTURE_ARME_MS);
    } else if (touch) {
      // appui prolongé : la fiche de ce qui est sous le doigt, sans agir (même avec un outil en main)
      d.timer = window.setTimeout(() => {
        if (down === d && !d.moved) { d.consumed = true; selectAt(tileAt(d.x0, d.y0), { x: d.x0, y: d.y0 }, true); }
      }, MAP_HOLD_MS);
    }
    // zoom à un doigt : en vue libre, un second toucher aussitôt au même endroit, puis glisser
    if (touch && e.button === 0 && tool.kind === 'aucun' && doubleToucher(dernierToucher, p.x, p.y, nowPd)) d.zoomArme = true;
    dernierToucher = null;
    down = d;
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    const prev = pointers.get(e.pointerId);
    if (prev) prev.t = performance.now();
    if (e.pointerType === 'touch') lastTouch = performance.now();
    else if (realMouse(e) || prev) { curseurEteindre(); mouse = p; }
    if (!prev) return;
    if (pinch && pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      const d = Math.hypot(p.x - other.x, p.y - other.y);
      const mx = (p.x + other.x) / 2, my = (p.y + other.y) / 2;
      if (pinch.d > 0 && d > 0) cam.zoomAt(mx, my, d / pinch.d);
      cam.x -= (p.x - prev.x) / 2 / cam.zoom; cam.y -= (p.y - prev.y) / 2 / cam.zoom;
      pinch.d = d;
      hud.dismissIntro();
    } else if (down && down.id === e.pointerId) {
      const d = down;
      if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) > (d.type === 'touch' ? 9 : 5)) {
        d.moved = true;
        window.clearTimeout(d.timer);
        if (d.mode === 'attente' && d.zoomArme) {
          window.clearTimeout(d.timer); d.mode = 'zoom'; d.consumed = true; hud.dismissIntro();
        } else if (d.mode === 'attente' && d.armed && !d.from && tool.kind === 'organe' && peintureArmable(d.type === 'touch', doigt(), tool.organ)) {
          d.mode = 'peinture';
        } else if (d.mode === 'attente') {
          d.mode = gesteAuMouvement({ touch: d.type === 'touch', mode: doigt(), from: !!d.from, armed: d.armed, consumed: d.consumed });
          if (d.mode === 'trace' && d.type === 'touch') { overlay.armed = d.from; vibre(VIBRE_TRACE); }
        }
        if (d.mode !== 'trace') overlay.armed = null;
        if (d.mode === 'serie') d.moved = true;
        if (d.mode === 'vue') { hud.dismissIntro(); canvas.dataset.pan = '1'; }
      }
      if (d.mode === 'zoom') {
        cam.zoomAt(d.x0, d.y0, facteurZoomDoigt(p.y - prev.y));
      } else if (d.moved && d.mode === 'vue') {
        cam.x -= (p.x - prev.x) / cam.zoom; cam.y -= (p.y - prev.y) / cam.zoom;
      } else if (d.mode === 'trace') mouse = p;
      else if (d.mode === 'peinture') { mouse = p; peindre(d, p); }
      else if (d.mode === 'serie' && tool.kind === 'organe') {
        const t = tileAt(p.x, p.y), tk = tkey(t.x, t.y);
        if (tk !== d.last) {
          d.last = tk;
          let ok = false;
          try { ok = canPlaceOrgan(game, tool.organ, t.x, t.y).ok; } catch { ok = false; }
          if (ok) command({ type: 'organe', organ: tool.organ, x: t.x, y: t.y }, true);
        }
      }
    }
    prev.x = p.x; prev.y = p.y;
  });
  const release = (e: PointerEvent, cancel: boolean): void => {
    const p = local(e);
    const had = pointers.delete(e.pointerId);
    if (pinch && pointers.size < 2) {
      pinch = null;
      // le doigt restant continue en déplacement de vue
      const rest = [...pointers.entries()][0];
      if (rest) down = { id: rest[0], x0: rest[1].x, y0: rest[1].y, type: 'touch', button: 0, mode: 'vue', last: -1, moved: true, from: null, timer: 0, consumed: true, t0: 0, armed: false, lot: [], lastT: null };
    }
    const d = down;
    if (d && d.id === e.pointerId) {
      window.clearTimeout(d.timer);
      down = null;
      overlay.armed = null;
      delete canvas.dataset.pan;
      if (!cancel && had && game && !game.gameOver) {
        const t = tileAt(p.x, p.y);
        if (d.mode === 'peinture') {
          peindre(d, p); finPeinture(d);
        } else if (d.mode === 'trace' && d.from) {
          if (d.from.x !== t.x || d.from.y !== t.y) {
            if (d.type === 'touch' && doigt() === 'confirmer') {
              // au doigt, le tracé maintenu devient une proposition : rien n'est dépensé avant « Pousser »
              const from = isBrainTile(game, d.from.x, d.from.y) ? { x: game.brain.x, y: game.brain.y } : d.from;
              const plan = planFor(from, t);
              if (plan) { proposal = { from, to: t, plan, auto: false }; picking = false; propKey = ''; }
            } else grow(d.from, t);
          }
          previewKey = '';
        } else if (d.mode === 'attente' && !d.consumed) {
          if (d.type === 'touch' && !d.moved) dernierToucher = { x: p.x, y: p.y, t: performance.now() };
          // une flèche de bastion au bord de l'écran : on y va
          let jumped = false;
          // (seulement en vue libre : avec un outil en main, un toucher près du bord doit agir)
          if (tool.kind === 'aucun') for (const a of renderer.arrowHits) {
            if (Math.hypot(a.sx - p.x, a.sy - p.y) < 24) { glide(a.wx, a.wy); jumped = true; break; }
          }
          if (!jumped) act(t, p, d.type === 'touch');
        } else if (d.mode === 'vue' && !d.moved && d.button === 2 && tool.kind !== 'aucun') {
          selectTool({ kind: 'aucun' }); // clic droit : on range l'outil
        }
      }
    }
    if (e.pointerType === 'touch') { mouse = null; lastTouch = performance.now(); }
  };
  canvas.addEventListener('pointerup', (e) => release(e, false));
  canvas.addEventListener('pointercancel', (e) => release(e, true));
  canvas.addEventListener('lostpointercapture', (e) => { if (pointers.has(e.pointerId)) release(e, true); });
  canvas.addEventListener('touchcancel', () => dropGestures());
  window.addEventListener('blur', () => dropGestures());
  canvas.addEventListener('pointerleave', (e) => { if (!pointers.has(e.pointerId)) mouse = null; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelGlide();
    const p = local(e);
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    cam.zoomAt(p.x, p.y, Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.0016));
    hud.dismissIntro();
  }, { passive: false });

  // mini-carte
  const mmMove = (e: PointerEvent): void => {
    cancelGlide();
    const r = minimap.canvas.getBoundingClientRect();
    const w = minimap.toWorld(game, ((e.clientX - r.left) / r.width) * minimap.size, ((e.clientY - r.top) / r.height) * minimap.size);
    cam.x = w.x; cam.y = w.y;
  };
  minimap.canvas.addEventListener('pointerdown', (e) => { try { minimap.canvas.setPointerCapture(e.pointerId); } catch { /* rien */ } mmMove(e); });
  minimap.canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1 || e.pointerType === 'touch') mmMove(e); });

  // ------------------------------------------------------------ clavier
  const keys = new Set<string>();
  const TOOLS: Tool[] = [{ kind: 'tentacule' }, ...ORGAN_ORDER.map((o) => ({ kind: 'organe', organ: o }) as Tool)];
  window.addEventListener('keydown', (e) => {
    const tg = e.target as HTMLElement | null;
    if (tg && estChampDeSaisie(tg)) { if (echapDansChamp(e.key, tg)) { tg.blur(); hud.close(); } return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !hud.modaleOuverte() && (undo || undoOrg || undoRet)) { e.preventDefault(); if (undo) undoPush(); else if (undoRet) undoRetrait(); else undoOrgane(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // l’encart « Pour commencer » retient le jeu en pause : au clavier, une touche le referme (Espace, Entrée et Échap ne font alors que cela)
    if (hud.dismissIntroKey(e.key) && toucheSeuleFermeEncart(e.key)) { if (!(e.key === 'Enter' && tg && tg.tagName === 'BUTTON')) e.preventDefault(); return; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (session.actif) {
      // mode photo : Échap quitte, les touches de déplacement bougent la vue, le reste est ignoré
      if (k === 'Escape') { sortirPhoto(); return; }
      if (k.startsWith('Arrow')) e.preventDefault();
      keys.add(k);
      return;
    }
    if (k === 'Escape') {
      // la fenêtre du dessus d'abord ; derrière une fenêtre modale qui refuse de se fermer, Échap n'atteint pas le jeu
      if (hud.close() || hud.modaleOuverte()) return;
      if (drapeauVise) { clearPending(); const lines = selLinesNow(); if (lines) hud.showFiche(ficheModel(lines)); return; }
      if (sel || tune.openId) { closeInspect(); return; }
      // d'abord la proposition ou le choix du départ, puis l'outil
      if (proposal || picking || ghost || removal || geste || colle || pontVise || rucheVise || drapeauVise || archeVise || krakenVise || cycloneVise || bacVise) { clearPending(); return; }
      if (bacPanel.ouvert) { bacPanel.fermer(); return; }
      if (curseur && tool.kind === 'aucun') { curseurEteindre(); return; }
      selectTool({ kind: 'aucun' });
      return;
    }
    // derrière une fenêtre modale, seule la touche du panneau ouvert (qui le referme) agit ; Espace et Entrée gardent leur rôle de bouton
    if (hud.modaleOuverte()) { const ouvert = TOUCHES_PANNEAUX[k]; if (ouvert && ouvert === hud.open) hud.toggle(ouvert); return; }
    if (k === 'Enter' && rucheVise && hud.open === 'aucun' && !(tg && tg.tagName === 'BUTTON')) { e.preventDefault(); confirmRuche(); return; }
    if (k === 'Enter' && archeVise && hud.open === 'aucun' && !(tg && tg.tagName === 'BUTTON')) { e.preventDefault(); confirmArche(); return; }
    if (k === 'Enter' && krakenVise && hud.open === 'aucun' && !(tg && tg.tagName === 'BUTTON')) { e.preventDefault(); confirmKraken(); return; }
    if (k === 'Enter' && cycloneVise && hud.open === 'aucun' && !(tg && tg.tagName === 'BUTTON')) { e.preventDefault(); confirmCyclone(); return; }
    if (k === 'Enter' && pontVise && hud.open === 'aucun' && !(tg && tg.tagName === 'BUTTON')) { e.preventDefault(); confirmPont(); return; }
    if (k === 'Enter' && hud.open === 'aucun' && (proposal || ghost || removal || geste || colle) && !(tg && tg.tagName === 'BUTTON')) {
      e.preventDefault();
      if (colle) confirmColle(); else if (proposal) confirmProposal(); else if (geste) confirmGeste(); else if (ghost) confirmGhost(); else confirmRemoval();
      return;
    }
    if (k === 'Enter' && curseur && hud.open === 'aucun' && !(tg && tg.tagName === 'BUTTON')) { e.preventDefault(); act(curseur, curseurPx(curseur), false); return; }
    if (!game) return;
    if (k === ' ' || e.code === 'Space') {
      // fenêtre ouverte et bouton focalisé : Espace active le bouton (le navigateur s’en charge), pas de pause
      if (espaceActiveBouton(hud.open !== 'aucun', tg)) return;
      e.preventDefault();
      if (!game.gameOver) setSpeed(speed === 0 ? lastSpeed || 1 : 0);
      return;
    }
    if (hud.open === 'defaite') return;
    const panneau = TOUCHES_PANNEAUX[k];
    if (panneau) { hud.toggle(panneau); return; }
    const action = TOUCHES_ACTIONS[k];
    if (action === 'replier') { hud.basculerReplie(); return; }
    if (action === 'pleinEcran') { void hud.toggleFullscreen(); return; }
    if (action === 'curseur') { if (curseur) curseurEteindre(); else curseurAllumer(); return; }
    if (action === 'ralliement') { selectTool(tool.kind === 'ralliement' ? { kind: 'aucun' } : { kind: 'ralliement' }); return; }
    if (action === 'retirer') { selectTool(tool.kind === 'retirer' ? { kind: 'aucun' } : { kind: 'retirer' }); return; }
    if (action === 'recentrer') { recenter(); e.preventDefault(); return; }
    const m = /^(Digit|Numpad)([0-9])$/.exec(e.code);
    if (m) {
      const t = TOOLS[TOOL_KEYS.indexOf(m[2])];
      if (t) selectTool(t);
      return;
    }
    const dir = curseur ? directionCurseur(k, e.shiftKey) : null;
    if (dir) { e.preventDefault(); curseurBouger(dir.dx, dir.dy); return; }
    if (k.startsWith('Arrow')) e.preventDefault();
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
  window.addEventListener('blur', () => keys.clear());
  // un bouton cliqué ne doit pas garder le clavier (Espace = pause)
  wrap.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    // seulement au pointeur : un clic du clavier (Entrée, détail 0) garde le focus, sinon Tab repart du début
    if (b && e.detail > 0) b.blur();
  });

  // ------------------------------------------------------------ événements de la simulation
  function processEvents(now: number): void {
    if (!game.events.length) return;
    const evs = game.events.splice(0, game.events.length);
    // sim-08 : l'héritage réveille des évolutions d'un coup ; un seul message pour tout le lot, et pas un par évolution
    const herites: string[] = [];
    for (const ev of evs) if (ev.type === 'heritage') herites.push(ev.id);
    for (const ev of evs) {
      try { suiviRecap.evenement(releveRecap(), evenementDe(ev, game.tick / TPS, (g, id) => (g === 'stade' ? STAGE_NAMES[Number(id)] : g === 'boss' ? HUMANS[id as keyof typeof HUMANS]?.name : CREATURES[id as keyof typeof CREATURES]?.name) || id)); } catch { /* journal indisponible */ }
      juice.onEvent(ev, game);
      renderer.traces.depuisEvenement(ev);
      // boss d'épreuve : signatures d'arrivée et sons de leurs moments clés (aiguillage pur dans sonsBoss.ts)
      for (const sb of sonsBoss(ev, cam.x, cam.y)) sfx.play(sb.nom, sb.vol);
      switch (ev.type) {
        case 'assautDebut':
          if (!hud.waveHidden()) hud.banner('Assaut ' + ev.number + ' : les humains arrivent par ' + compass(game.waves.dir), true);
          losses.startWave(game);
          vitesseAvantAssaut = 0;
          if (speed > ASSAULT_MAX_SPEED && getPref('assautLent') === 'oui') {
            vitesseAvantAssaut = speed;
            setSpeed(ASSAULT_MAX_SPEED);
            hud.toast('Vitesse ramenée à x1 pour l’assaut.', 'info', undefined, 'cmd:vitesse');
          }
          sfx.play('assaut');
          writeSave();
          writeWaveSave(memSave || undefined);
          break;
        case 'assautFin':
          // la vitesse d'avant l'assaut revient d'elle-même, sauf si le joueur l'a changée entre-temps
          if (vitesseAvantAssaut > 0 && speed === ASSAULT_MAX_SPEED && !game.gameOver) setSpeed(vitesseAvantAssaut);
          vitesseAvantAssaut = 0;
          {
            const t = losses.waveTally(game);
            const hurt = t.organs + t.cuts > 0;
            // une phrase courte en notification critique, la phrase longue au journal
            const longText = waveSummary(ev.number, t) + (hurt ? ' Répare pendant le répit.' : ' Profite du répit pour t’étendre.');
            hud.toast(waveShort(ev.number, t), hurt ? 'info' : 'good', hurt && t.last ? t.last : undefined, 'bilan', false, undefined, longText);
          }
          sfx.play('repousse');
          break;
        case 'stade':
          hud.banner('Nouveau stade : ' + (STAGE_NAMES[ev.stage] || ev.stage), false, false);
          sfx.play('stade');
          hud.toast('Le cerveau-mère atteint le stade ' + (STAGE_NAMES[ev.stage] || ev.stage) + '.', 'good', undefined, 'stade');
          if (ev.stage === 3) { const cm = conseilStade3(methaneBudget(game, 'stade4')); if (cm) adviseOnce('conseil-methane-s4', cm); }
          { const cr = conseilStadeRuche(ev.stage); if (cr !== null) adviseOnce('conseil-ruche-stade', cr); }
          { const cv = conseilStadeVessie(ev.stage); if (cv !== null) adviseOnce('conseil-vessie-stade', cv); }
          { const cf = conseilStadeFanal(ev.stage); if (cf !== null) adviseOnce('conseil-fanal-stade', cf); }
          { const ca = conseilStadeArche(ev.stage); if (ca !== null) adviseOnce('conseil-arche-stade', ca); }
          { const ck = conseilStadeKraken(ev.stage); if (ck !== null && grandLacRelie(game) !== null) adviseOnce('conseil-kraken', conseilKraken()); }
          break;
        case 'evolution': {
          const def = EVOLUTIONS.find((d) => d.id === ev.id);
          if (def && !def.toStage && !herites.includes(ev.id)) { hud.toast('Évolution acquise : ' + def.name + '.', 'good', undefined, 'evolution'); sfx.play('evolution'); }
          break;
        }
        case 'meteo':
          // niveau bas : le badge du bandeau dit l'essentiel, le message va au journal (budget respecté)
          hud.toast(meteoMessage(ev.kind, ev.phase), 'info', undefined, 'meteo:' + ev.phase);
          break;
        case 'fumerolle':
          sfx.vapeur(Math.hypot(ev.x - cam.x, ev.y - cam.y));
          break;
        case 'bulleGaz':
          if (enVueMonde(ev.x, ev.y)) bulles.signaler('nuage');
          break;
        case 'eclatCristal':
          if (enVueMonde(ev.x, ev.y)) bulles.signaler('cristaux');
          sfx.eclatCristal(Math.hypot(ev.x - cam.x, ev.y - cam.y));
          break;
        case 'bombeLave': {
          const d = Math.hypot(ev.x - cam.x, ev.y - cam.y);
          if (d < 60) sfx.play('explosion');
          sfx.bombeLave(d);
          overlay.alertAt = { x: ev.x, y: ev.y, until: now + 2500 };
          break;
        }
        case 'foudre':
          // l'éclair se voit tout de suite, le tonnerre arrive après un délai qui dépend de la distance à la caméra
          sfx.tonnerre(Math.hypot(ev.x - cam.x, ev.y - cam.y));
          break;
        case 'cerveauTouche':
          hud.toast('Le cerveau-mère est attaqué !', 'bad', { x: game.brain.x, y: game.brain.y }, 'cerveau');
          sfx.play('cerveau');
          break;
        case 'annule':
          hud.toast(messageAnnule(ev), 'info', undefined, GROUPE_ANNULE + ':' + ev.kind);
          break;
        case 'coupe':
          hud.toast('Tentacule coupé : rebranche la branche grise.', 'bad', { x: ev.x, y: ev.y }, 'coupe');
          overlay.alertAt = { x: ev.x + 0.5, y: ev.y + 0.5, until: now + 9000 };
          losses.noteCut(ev.x, ev.y);
          renderer.hitFx(ev.x, ev.y, now / 1000, true);
          juice.hit(ev.x, ev.y, true);
          sfx.play('coupe');
          adviseOnce('conseil-epines', 'Conseil : pose des épines là où ils attaquent.');
          break;
        case 'epuise':
          if (NODES[ev.kind] && NODES[ev.kind].item !== 'biomasse') hud.toast(nodeLabel(ev.kind) + ' épuisé', 'info', { x: ev.x, y: ev.y }, 'epuise' + ev.kind);
          break;
        case 'ichor':
          hud.toast('Veine d’ichor atteinte : la matière que ta race traque.', 'good', { x: ev.x, y: ev.y }, 'ichor');
          break;
        case 'avantPosteDetruit':
          hud.toast('Avant-poste humain détruit. Butin absorbé.', 'good', { x: ev.x, y: ev.y }, 'avantposte');
          sfx.play('avantPoste');
          break;
        case 'defaite':
          sfx.play('defaite');
          break;
        case 'jonction':
          // jonction aboutie, qu'elle vienne du joueur ou d'un organe
          renderer.noteJoin(game);
          renderer.joinFx(ev.x, ev.y, now / 1000);
          sfx.play('jonction');
          hud.markJoin(game);
          hud.toast(ev.kind === 'reconnecte' ? 'Branche rebranchée : elle revit.' : 'Tentacules joints : chemin raccourci.', 'good', { x: ev.x, y: ev.y }, 'jonction-ok');
          break;
        case 'pontRelie':
          // le ballon est arrivé : la liane est tendue, même son d'arrivée qu'une jonction
          renderer.joinFx(ev.tx, ev.ty, now / 1000);
          sfx.play('jonction');
          hud.toast('Pont aérien tendu : l’autre rive est reliée.', 'good', { x: ev.tx, y: ev.ty }, 'pont');
          break;
        case 'rucheEnvol':
          sfx.play('organe');
          hud.toast('Ta ruche s’élève dans le ciel.', 'good', { x: ev.x, y: ev.y }, 'ruche');
          adviseOnce('conseil-ruche', conseilRuche());
          break;
        case 'rucheVol':
          hud.toast('La ruche dérive vers sa destination.', 'good', { x: ev.tx, y: ev.ty }, 'ruche');
          break;
        case 'vessieEnvol':
          sfx.play('organe');
          hud.toast('Ta vessie-sentinelle se gonfle et s’élève.', 'good', { x: ev.x, y: ev.y }, 'vessie');
          adviseOnce('conseil-vessie', conseilVessie());
          break;
        case 'vessieVol':
          hud.toast('La vessie flotte vers sa destination.', 'good', { x: ev.tx, y: ev.ty }, 'vessie');
          break;
        case 'vessieFil': {
          // les filaments s'entendent (à peine hors de la vue), plus ou moins à gauche ou à droite selon leur place à l'écran
          const sxv = cam.sx(ev.x), syv = cam.sy(ev.y);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play('dard', vue ? 0.7 : 0.15, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'vessieChute':
          sfx.play('explosion', 0.7);
          hud.toast('La vessie-sentinelle éclate !', 'bad', { x: ev.x, y: ev.y }, 'vessie');
          break;
        case 'rucheDard': {
          // le dard s'entend (à peine hors de la vue), plus ou moins à gauche ou à droite selon sa place à l'écran
          const sxv = cam.sx(ev.tx), syv = cam.sy(ev.ty);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play('dard', vue ? 1 : 0.2, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'bombeAcide': {
          // sifflement de chute, entendu à peine hors de la vue ; le « ploc » suit à l'impact
          const sxv = cam.sx(ev.tx), syv = cam.sy(ev.ty);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play('bombeChute', vue ? 1 : 0.25, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'lanceCiel': {
          // fwoump du tir : plus discret hors de la vue, placé selon la position de l'organe
          const sxv = cam.sx(ev.x), syv = cam.sy(ev.y);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play('fwoump', vue ? 1 : 0.3, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'fuseeTir':
        case 'fuseePop': {
          // sifflement du départ, pop de l'éclatement : plus discrets hors de la vue, placés selon leur position à l'écran
          const sxv = cam.sx(ev.x), syv = cam.sy(ev.y);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play(ev.type === 'fuseeTir' ? 'fuseeSiffle' : 'fuseePop', vue ? 1 : 0.25, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'fanalAllume':
        case 'fanalEteint': {
          // la lueur qui monte ou qui retombe : plus discrète hors de la vue, placée selon la position du fanal à l'écran
          const sxv = cam.sx(ev.x), syv = cam.sy(ev.y);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play(ev.type, vue ? 1 : 0.2, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          if (ev.type === 'fanalAllume') adviseOnce('conseil-fanal', conseilFanal());
          if (ev.type === 'fanalEteint') hud.toast('Un fanal s’éteint, touché fort : il se recharge.', 'bad', { x: ev.x, y: ev.y }, 'fanal');
          break;
        }
        case 'bombeImpact': {
          const sxv = cam.sx(ev.x), syv = cam.sy(ev.y);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play('bombePloc', vue ? 1 : 0.25, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'archeEnvol':
          sfx.play('archeEnvol');
          hud.banner('L’Arche s’élève', true);
          hud.toast('Ton Arche s’élève dans le ciel : une seconde base mobile.', 'good', { x: ev.x, y: ev.y }, 'arche');
          adviseOnce('conseil-arche', conseilArche());
          writeSave();
          break;
        case 'archeVol':
          hud.toast('L’Arche dérive vers sa destination.', 'good', { x: ev.tx, y: ev.ty }, 'arche');
          break;
        case 'archeDard': {
          const sxv = cam.sx(ev.tx), syv = cam.sy(ev.ty);
          const vue = sxv >= 0 && sxv <= cam.w && syv >= 0 && syv <= cam.h;
          sfx.play('dard', vue ? 1 : 0.2, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
        case 'archeChute':
          hud.banner('L’Arche s’est écrasée', true);
          hud.toast('L’Arche volante s’écrase : la merveille est perdue et ses pousses sont coupées. Tu peux la rebâtir.', 'bad', { x: ev.x, y: ev.y }, 'arche');
          overlay.alertAt = { x: ev.x, y: ev.y, until: now + 9000 };
          sfx.play('explosion', 1, 0);
          sfx.play('bossChute');
          writeSave();
          break;
        case 'rucheChute':
          sfx.play('explosion');
          hud.toast('La ruche flottante s’écrase !', 'bad', { x: ev.x, y: ev.y }, 'ruche');
          break;
        case 'pontRate':
          sfx.play('refus');
          hud.toast('Le ballon n’a pas pu se poser : la liane est remboursée.', 'bad', { x: ev.x, y: ev.y }, 'pont');
          break;
        case 'bastionDetruit':
          hud.banner('Bastion détruit ! ' + (ev.restants > 0 ? 'Encore ' + ev.restants + ' avant la forteresse' : 'Tous les bastions sont tombés'));
          sfx.play('bastion');
          hud.toast('Riposte : bastions renforcés, assauts plus lourds.', 'bad', { x: ev.x, y: ev.y }, 'represailles');
          writeSave();
          break;
        case 'forteresseOuverte':
          window.setTimeout(() => {
            hud.banner('Le bouclier de la forteresse est tombé');
            sfx.play('forteresse');
          }, 2600);
          hud.toast('Forteresse vulnérable : détruis-la pour conquérir.', 'good', { x: ev.x, y: ev.y }, 'forteresse');
          break;
        case 'pocheCrevee':
          hud.toast('Une poche de réserve a été crevée : ' + Math.round(ev.perte) + ' de biomasse perdue.', 'bad', { x: ev.x, y: ev.y }, 'poche');
          overlay.alertAt = { x: ev.x + 0.5, y: ev.y + 0.5, until: now + 6000 };
          sfx.play('refus');
          break;
        case 'garnisonVide':
          hud.toast('La garnison est à court d’hommes.', 'good', { x: ev.x, y: ev.y }, 'garnison-vide');
          break;
        case 'forteressePhase':
          if (ev.phase === 3) hud.banner('La forteresse appelle à l’aide');
          else hud.banner('Contre-attaque vers ton camp');
          sfx.play('forteresse');
          overlay.alertAt = { x: ev.x + 0.5, y: ev.y + 0.5, until: now + 8000 };
          break;
        case 'surregime':
          hud.toast(ev.on ? 'Surrégime : le cerveau tourne à plein régime.' : 'Fin du surrégime : le cerveau récupère.', ev.on ? 'good' : 'info', undefined, 'surregime');
          if (ev.on) sfx.play('evolution');
          break;
        case 'heritage': {
          if (ev !== evs.find((e) => e.type === 'heritage')) break; // un seul message par lot
          const m = heritageMessage(herites);
          if (m) hud.toast(m.court, 'good', undefined, 'heritage', false, undefined, m.long);
          break;
        }
        case 'planeteConquise':
          sfx.play('conquete');
          // record personnel de la planète (carte galactique) : la partie principale seulement
          {
            const assautsRecap = Math.max(0, game.waves.number - 1);
            let avantRecap: { tics: number; assauts: number; fois: number } | null | undefined;
            if (game.bac === undefined && game.defi === undefined) { try { const rec = lireRecords(); const a = rec[String(game.planet || 1)]; avantRecap = a ? { ...a } : null; noterConquete(rec, game.planet || 1, game.tick, assautsRecap); ecrireRecords(rec); } catch { /* rien */ } }
            // récapitulatif : instant de la conquête, record d'avant, et photo de la colonie à cet instant
            try { suiviRecap.conquete(releveRecap(), { tics: game.tick, assauts: assautsRecap, avant: avantRecap }); photoRecap(); } catch { /* rien */ }
          }
          hud.toast('La planète est à toi. Ouvre Domination pour essaimer.', 'good', undefined, 'conquise');
          writeSave();
          if (speed > 1) setSpeed(1);
          cine.conquest(planetReport(game), planetName(game), {
            essaimer: () => { if (game && !game.gameOver && hud.open !== 'domination') { if (hud.open !== 'aucun') hud.close(); hud.toggle('domination'); } },
            rester: () => { /* le jeu continue */ },
          });
          break;
        case 'explosion':
          { const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h; sfx.play('explosion', on ? 0.8 : 0.3, on ? (sx / cam.w) * 2 - 1 : 0); }
          break;
        case 'surgit': case 'bombe': case 'nuee': {
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play(ev.type, on ? 0.8 : 0.3, on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'megaEclot': {
          sfx.play('mega');
          sfx.fanfareMega(ev.creature);
          const d = CREATURES[ev.creature];
          if (ev.creature === 'serpent') {
            // l'ultime : cri grave, annonce plus solennelle
            sfx.play('serpent');
            hud.banner('Le Serpent céleste s’éveille', true);
            hud.toast(d.name + ' vient d’éclore : il plonge sur les bastions et écrase tout sous son corps, puis se recharge longuement. Une seule barre de vie, mais son corps raccourcit quand elle baisse.', 'good', { x: ev.x, y: ev.y }, 'mega');
            break;
          }
          if (ev.creature === 'tempete') {
            // la Reine des tempêtes s'éveille : coup de tonnerre tout proche, annonce, conseil sur le Cyclone
            sfx.tonnerre(0);
            sfx.play('tempeteEclair');
            hud.banner('La Reine des tempêtes s’éveille', true);
            hud.toast(annonceTempete(), 'good', { x: ev.x, y: ev.y }, 'mega');
            adviseOnce('conseil-tempete', conseilTempete());
            break;
          }
          if (ev.creature === 'nueemere') {
            // la Nuée-mère s'éveille : cri aigu et vibrant de nuée, annonce, conseil sur son point faible
            sfx.play('nuee', 1);
            hud.banner('La Nuée-mère s’éveille', true);
            hud.toast(annonceNueeMere(), 'good', { x: ev.x, y: ev.y }, 'mega');
            adviseOnce('conseil-nueemere', conseilNueeMere());
            break;
          }
          if (ev.creature === 'kraken') {
            // le Kraken s'éveille : grondement sous-marin, annonce, conseil sur ses limites
            sfx.play('krakenGronde');
            hud.banner('Le Kraken des lacs s’éveille', true);
            hud.toast(d.name + ' vient d’éclore : il nage d’un lac relié à l’autre et saisit tout ce qui passe à six tuiles et demie des rives. Hors de portée des rives, il ne sert à rien.', 'good', { x: ev.x, y: ev.y }, 'mega');
            adviseOnce('conseil-kraken-eclos', conseilKrakenEclos());
            break;
          }
          hud.banner(d.name + ' vient d’éclore');
          hud.toast(d.name + ' vient d’éclore. Une seule à la fois : prends-en soin.', 'good', { x: ev.x, y: ev.y }, 'mega');
          break;
        }
        case 'nueeOuvre': case 'nueeSalve': {
          // bourdonnement de la salve, plus fort s'il est dans la vue
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('nuee', (on ? 0.8 : 0.25) * (ev.type === 'nueeOuvre' ? 1 : 0.7), on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'tempeteEclair': {
          // crépitement et claquement localisés : plus forts et placés à gauche ou à droite quand l'impact est dans la vue
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('tempeteEclair', on ? 0.8 : 0.22, on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'tempeteCyclone': case 'tempeteCycloneFin': {
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('tempeteVent', (on ? 0.9 : 0.35) * (ev.type === 'tempeteCyclone' ? 1 : 0.6), on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'krakenSurgit': {
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('krakenGronde', on ? 0.8 : 0.3, on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'krakenSaisit': case 'krakenFouet': {
          const sx = cam.sx(ev.tx), sy = cam.sy(ev.ty); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('krakenClaque', on ? 0.85 : 0.3, on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'serpentPret':
          // deux méga-bibittes différentes sont écloses : le Cocon royal peut couver le Serpent céleste
          adviseOnce('serpent-pret', 'Deux méga-bibittes différentes sont écloses : sur la fiche d’un Cocon royal, choisis maintenant le Serpent céleste. Couvaison de plusieurs minutes et prix colossal (or, neurogel, ichor), mais c’est la plus terrible de toutes.');
          break;
        case 'serpentPlonge': {
          // cri grave du plongeon, plus fort s'il est dans la vue
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('serpent', on ? 0.9 : 0.35, on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'serpentImpact': {
          const sx = cam.sx(ev.x), sy = cam.sy(ev.y); const on = sx > 0 && sx < cam.w && sy > 0 && sy < cam.h;
          sfx.play('bossCanon', on ? 0.8 : 0.3, on ? (sx / cam.w) * 2 - 1 : 0);
          break;
        }
        case 'riposte':
          // première fois : une explication au journal ; ensuite, un message court (les suivants se regroupent)
          if (ev.kind === 'chasseur') {
            forgeHarpons({ x: ev.x, y: ev.y });
            hud.toast('Chasseur de colosses en vue : il vise tes méga-bibittes.', 'bad', { x: ev.x, y: ev.y }, 'riposte');
          } else if (ev.kind === 'lancefilets') {
            adviseOnce('riposte-dca', 'Les humains ripostent à tes ailes : des lance-filets cloueront tes volants au sol. Abats-les en premier.');
            hud.toast('Lance-filets en vue : ils visent tes volants.', 'bad', { x: ev.x, y: ev.y }, 'riposte');
          } else {
            adviseOnce('riposte-flair', 'Les humains ripostent à tes terriers : des renifleurs révèlent tes fouisseuses sous terre. Abats-les avant qu’elles ne surgissent.');
            hud.toast('Renifleurs en vue : ils révèlent tes fouisseuses.', 'bad', { x: ev.x, y: ev.y }, 'riposte');
          }
          overlay.alertAt = { x: ev.x + 0.5, y: ev.y + 0.5, until: now + 4000 };
          break;
        case 'baliste':
          forgeHarpons({ x: ev.x, y: ev.y });
          hud.toast('Un bastion arme une baliste lourde contre tes colosses.', 'bad', { x: ev.x, y: ev.y }, 'riposte');
          break;
        case 'assautAnnonce':
          // préavis du premier boss de la planète, quelques assauts avant : une seule fois
          { const pv = preavisBoss(game.planet || 1, game.evo.stage, ev.number, game.waves.mechaDone, (id) => uiState(game).done.includes(id)); if (pv !== null && !uiState(game).done.includes(pv.id)) { markDone(game, pv.id); hud.toast(pv.texte, 'bad', undefined, 'boss:preavis', false, undefined, pv.texte); } }
          // un boss est annoncé à l'avance : alerte spéciale, et le conseil d'affrontement la première fois
          if (ev.boss !== undefined) {
            hud.toast('BOSS annoncé : ' + HUMANS[ev.boss].name + ', assaut ' + ev.number, 'bad', undefined, 'boss:annonce', false, undefined, bossAnnonce(ev.boss, ev.number));
            adviseOnce('boss-' + ev.boss, bossConseil(ev.boss));
            { const rs = bossConseilReseau(game, ev.boss); if (rs !== null) adviseOnce('boss-reseau', rs); }
            { const nu = bossConseilNuit(game, ev.boss); if (nu !== null) adviseOnce('boss-nuit', nu); }
            { const ra = bossConseilRalliement(game, ev.boss); if (ra !== null) adviseOnce('boss-ralliement', ra); }
            { const st = bossConseilStock(game, ev.boss); if (st !== null) adviseOnce('boss-stock', st); }
            { const rc = bossConseilRecolte(game, ev.boss); if (rc !== null) adviseOnce('boss-recolte', rc); }
            { const dca = bossConseilAerien(game, ev.boss); if (dca !== null) adviseOnce(ev.boss === 'gyrodyne' ? 'boss-dca-gyrodyne' : 'boss-dca', dca); }
            sfx.play('alerte');
          }
          break;
        case 'convoiAnnonce':
          // trajet visible 20 s avant le départ : bouton « Voir » sur l'annonce, conseil si le joueur a des bibittes d'attaque
          hud.toast(convoiAnnonceTexte(ev.side), 'info', { x: ev.x, y: ev.y }, GROUPE_CONVOI + ':annonce', false, 'critique', convoiAnnonceJournal(ev.side, ev.trucks), { label: 'Voir', run: seeConvoy });
          if (aDesBibittesDAttaque(game)) adviseOnce('convoi-bibittes', CONSEIL_CONVOI);
          sfx.play('alerte');
          break;
        case 'convoiCamion':
          hud.toast(convoiCamionTexte(ev.loot), 'good', { x: ev.x, y: ev.y }, GROUPE_CONVOI + ':camion');
          sfx.play('gain');
          break;
        case 'convoiArrive':
          hud.toast(convoiArriveTexte(ev.renfort), 'bad', { x: ev.x, y: ev.y }, GROUPE_CONVOI + ':arrive');
          break;
        case 'convoiFin': {
          const b = convoiBilan(ev);
          hud.toast(b.court, b.bon ? 'good' : 'info', undefined, GROUPE_CONVOI + ':fin', false, undefined, b.long);
          if (ev.detruit) { hud.banner('Convoi pillé en entier : Pillard !'); sfx.play('bossChute'); }
          break;
        }
        case 'meteoresAnnonce':
          // l'ombre et le badge disent le reste : bouton « Voir » vers l'impact (puis le fragment) le plus proche de la colonie
          hud.toast(meteoresAnnonceTexte(), 'info', { x: ev.x, y: ev.y }, GROUPE_METEORES + ':annonce', false, 'critique', meteoresAnnonceJournal(ev.n), { label: 'Voir', run: seeMeteores });
          sfx.play('alerte');
          break;
        case 'meteoresDebut':
          hud.toast('La pluie de météores commence : fuis les ombres.', 'bad', undefined, GROUPE_METEORES + ':debut');
          adviseOnce('meteores-conseil', CONSEIL_METEORES);
          break;
        case 'meteoreImpact': {
          const d = Math.hypot(ev.x - cam.x, ev.y - cam.y);
          if (d < 60) sfx.play('explosion');
          sfx.impactMeteore(d, ev.organes);
          const txt = impactTexte(ev);
          if (txt !== null) { hud.toast(txt, 'bad', { x: ev.x, y: ev.y }, GROUPE_METEORES + ':impact'); overlay.alertAt = { x: ev.x, y: ev.y, until: now + 3000 }; }
          break;
        }
        case 'fragmentRelie':
          hud.toast(fragmentRelieTexte(ev.kind, ev.total), 'good', { x: ev.x, y: ev.y }, GROUPE_METEORES + ':relie');
          sfx.play('gain');
          break;
        case 'fragmentPris':
          hud.toast(FRAGMENT_PRIS_TEXTE, 'bad', { x: ev.x, y: ev.y }, GROUPE_METEORES + ':pris');
          break;
        case 'meteoresFin':
          hud.toast(meteoresFinTexte(ev), 'info', undefined, GROUPE_METEORES + ':fin');
          break;
        case 'eclipseAnnonce':
          hud.toast(eclipseAnnonceTexte(), 'info', undefined, GROUPE_ECLIPSE + ':annonce', false, 'critique', eclipseAnnonceJournal(ev.n));
          sfx.play('alerte');
          break;
        case 'eclipseDebut':
          hud.toast(ECLIPSE_DEBUT_TEXTE, 'bad', undefined, GROUPE_ECLIPSE + ':debut');
          sfx.play('eclipse');
          sfx.eclipseNote();
          adviseOnce('eclipse-conseil', CONSEIL_ECLIPSE);
          break;
        case 'eclipseFin':
          hud.toast(ECLIPSE_FIN_TEXTE, 'info', undefined, GROUPE_ECLIPSE + ':fin');
          break;
        case 'bossArrive':
          hud.banner(bossArrivee(ev.boss), true);
          hud.toast('Boss en jeu : ' + HUMANS[ev.boss].name, 'bad', { x: ev.x, y: ev.y }, 'boss');
          overlay.alertAt = { x: ev.x, y: ev.y, until: now + 9000 };
          sfx.play('boss');
          sfx.setBoss(true, ev.boss === 'zeppelin' || ev.boss === 'gyrodyne' ? 'zeppelin' : 'marche');
          break;
        case 'bossTombe':
          hud.banner(HUMANS[ev.boss].name + ' terrassé !', true);
          hud.toast(HUMANS[ev.boss].name + ' terrassé, butin versé', 'good', { x: ev.x, y: ev.y }, 'boss', false, undefined, bossChute(ev.boss, ev.reward));
          sfx.play('bossChute');
          sfx.bossVictoire();
          writeSave();
          break;
        case 'bossPas':
          if (Math.hypot(ev.x - cam.x, ev.y - cam.y) < 45) sfx.play('bossPas');
          break;
        case 'rouleauSoupape':
          // la soupape siffle : il s'arrête et encaisse davantage, c'est le moment de frapper
          adviseOnce('rouleau-soupape', 'La soupape du Rouleau-forge est ouverte (vapeur blanche, sifflet) : il s’arrête et subit ' + Math.round(BOSS.rouleau.ouvert * 100) + ' % des dégâts pendant ' + Math.round(BOSS.rouleau.soupape / TPS) + ' s. Frappe maintenant, avec tout ce que tu as.');
          break;
        case 'phareExtinction':
          // la lanterne de la Tour-phare surchauffe : faisceau éteint, lanterne rouge, c'est le moment de tirer dessus
          adviseOnce('phare-extinction', 'La lanterne de la Tour-phare surchauffe : le faisceau est éteint, la tour s’arrête et la lanterne (anneau rouge) encaisse ' + Math.round(BOSS.phare.ouvert * 100) + ' % des coups au lieu de ' + Math.round(BOSS.phare.ferme * 100) + ' %. Frappe-la pendant ' + Math.round(BOSS.phare.extinction / TPS) + ' s : sans lanterne, plus de lumière.');
          break;
        case 'phareLeurre':
          // un fanal allumé a capté le faisceau : la tour s'arrête à quelques tuiles de lui
          adviseOnce('phare-leurre', 'Ton Fanal a capté le faisceau de la Tour-phare : elle s’arrête près de lui et ne fragilise plus tes autres organes. Entoure-le d’épines et de noctules, et garde-le en vie (touché fort, il s’éteint ' + Math.round(FANAL.calme / TPS) + ' s).');
          break;
        case 'phareLanterne':
          adviseOnce('phare-lanterne', 'La lanterne de la Tour-phare est brisée : plus de faisceau, plus de canon-lampe, et la tour encaisse tous les coups. Achève-la.');
          break;
        case 'moissonVise':
          // la Moissonneuse a choisi sa branche : trait rouge au sol, anneau rouge à son pied
          adviseOnce('moissonneuse-vise', 'Un trait rouge relie la Moissonneuse-trancheuse à la branche qu’elle va trancher. Fais toucher un second tentacule à cette branche (une boucle la sauve), ou défends-la avec tes créatures et tes organes.');
          break;
        case 'moissonCoupe':
          break;
        case 'moissonSurchauffe':
          adviseOnce('moissonneuse-surchauffe', 'La scie de la Moissonneuse-trancheuse surchauffe (vapeur blanche) : elle s’arrête et subit ' + Math.round(BOSS.moissonneuse.ouvert * 100) + ' % des dégâts pendant ' + Math.round(BOSS.moissonneuse.surchauffe / TPS) + ' s. Frappe maintenant, avec tout ce que tu as.');
          break;
        case 'gyroAlerte':
          // ligne rouge au sol : la passe de mitraillage part dans deux secondes
          adviseOnce('gyrodyne-alerte', 'Une ligne rouge au sol : le Gyrodyne-faucheur va mitrailler tout ce qui s’y trouve dans deux secondes. Éloigne tes créatures, et laisse tes aiguillons et lance-ciel le toucher quand il plane au-dessus du cerveau.');
          break;
        case 'gyroPasse':
          break;
        case 'gyroRage':
          hud.toast('Le Gyrodyne-faucheur fume : il est presque à terre, mais il accélère ses passes.', 'good', { x: ev.x, y: ev.y }, 'boss-rage');
          break;
        case 'excavVise':
          // l'excavatrice choisit une racine : cadre jaune au sol, le temps de sortir la défendre
          adviseOnce('excav-vise', 'Quatre équerres jaunes au sol : l’Excavatrice-pilleuse roule vers cette racine pour y creuser. Tant qu’elle creuse, les racines autour d’elle ne te livrent plus rien. Envoie ta meute là-bas avec le drapeau de ralliement, ou pose des épines à côté.');
          break;
        case 'excavPlante':
          hud.toast('L’Excavatrice-pilleuse creuse : les racines dans le cercle hachuré ne te livrent plus rien, leur récolte part dans sa benne.', 'bad', { x: ev.x, y: ev.y }, 'excav-plante');
          break;
        case 'excavBourrage':
          // la roue se bourre : l'excavatrice est arrêtée et exposée, c'est le moment de lancer la meute
          adviseOnce('excav-bourrage', 'La roue de l’Excavatrice-pilleuse est bourrée : flèche relevée, trappe ouverte, triangles rouges pointés vers elle. Elle est arrêtée ' + Math.round(BOSS.excavatrice.bourrage / TPS) + ' s et subit ' + Math.round(BOSS.excavatrice.ouvert * 100) + ' % des dégâts : frappe maintenant.');
          hud.toast('Roue bourrée : l’Excavatrice-pilleuse est exposée, frappe maintenant !', 'good', { x: ev.x, y: ev.y }, 'excav-bourrage');
          break;
        case 'excavRend':
          { const t = recompenseTexte(ev.rendu); if (t !== '') hud.toast('La benne de l’Excavatrice-pilleuse se renverse : ' + t + ' te reviennent.', 'good', { x: ev.x, y: ev.y }, 'excav-rend'); }
          break;
        case 'portiqueMarque':
          // le portique annonce ses points de largage : anneaux rouges au sol, quelques secondes pour réagir
          adviseOnce('portique-marque', 'Des anneaux rouges au sol : le Portique-largueur va lâcher une escouade sur chaque point dans ' + Math.round(BOSS.portique.marque / TPS) + ' s, sur plusieurs côtés de ton cerveau. Déplace ton drapeau de ralliement vers le front le plus faible, puis lance ta meute sur le portique quand il est vide.');
          break;
        case 'regieRepli':
          // l'antenne de la Régie se replie : brouillage coupé, la Régie est exposée, c'est le moment de lancer la meute
          adviseOnce('regie-repli', 'L’antenne de la Régie se replie pour recharger : le brouillage est coupé (le cercle bleu s’éteint), la Régie s’arrête et la coque encaisse ' + Math.round(BOSS.regie.fuiteRepli * 100) + ' % des dégâts (anneau rouge). Lance ta meute dessus, ton drapeau de ralliement les regroupe !');
          break;
        case 'regieDeploie':
          hud.toast('L’antenne de la Régie se redéploie : le brouillage reprend dans le cercle bleu, drapeau et postures y sont coupés.', 'bad', { x: ev.x, y: ev.y }, 'regie-deploie');
          break;
        case 'regieAntenne':
          adviseOnce('regie-antenne', 'L’antenne de la Régie est brisée : plus de brouillage ni d’ordres, et la coque encaisse tous les coups. Achève-la.');
          break;
        case 'pompePlante':
          // la Pompe-vampire se plante : le sol tremble, les tuyaux plongent et la cuve s'ouvre
          adviseOnce('pompe-plante', 'La Pompe-vampire s’est plantée près de ton cerveau : un tuyau vert l’y relie et sa cuve de verre va se remplir de ton stock. Plus tu l’abats vite, moins elle prend, et ' + Math.round(BOSS.pompe.rendu * 100) + ' % de sa cuve te revient à sa chute.');
          break;
        case 'pompeAspire':
          adviseOnce('pompe-aspire', 'La Pompe-vampire aspire ton stock (les chiffres au-dessus du cerveau). Elle ne prend jamais plus de ' + Math.round(BOSS.pompe.plafond * 100) + ' % de ce que tu avais, ni ta dernière biomasse : la jauge verte sous sa barre montre sa cuve. Détruis-la avant qu’elle soit pleine.');
          break;
        case 'pompePleine':
          hud.toast('La cuve de la Pompe-vampire est pleine : elle ferme ses vannes et va repartir avec. Abats-la encore pour récupérer ce qu’elle a pris.', 'bad', { x: ev.x, y: ev.y }, 'pompe-pleine');
          break;
        case 'pompeRend':
          // la cuve éclate : une bonne part du stock volé revient
          { const t = recompenseTexte(ev.rendu); if (t !== '') hud.toast('La cuve de la Pompe-vampire éclate : ' + t + ' te reviennent.', 'good', { x: ev.x, y: ev.y }, 'pompe-rend'); }
          break;
        case 'bossRepart':
          hud.banner(HUMANS[ev.boss].name + ' repart', false);
          if (ev.boss === 'excavatrice') { hud.toast('L’Excavatrice-pilleuse repart avec sa benne : la récolte qu’elle a détournée est perdue. Des épines près de tes racines, ou une meute envoyée sur elle quand sa roue se bourre, l’auraient abattue.', 'info', { x: ev.x, y: ev.y }, 'boss'); break; }
          if (ev.boss === 'pompe') { hud.toast('La Pompe-vampire repart avec sa cuve : ce qu’elle a aspiré est perdu. Plus de défense autour du cerveau l’aurait abattue à temps.', 'info', { x: ev.x, y: ev.y }, 'boss'); break; }
          hud.toast(bossRepartTexte(ev.boss), 'info', { x: ev.x, y: ev.y }, 'boss');
          break;
        case 'zepAlerte':
          // les bombes se détachent : sifflement, et une alerte au journal la première fois
          if (Math.hypot(ev.x - cam.x, ev.y - cam.y) < 60) sfx.play('zepSiffle', 0.9);
          adviseOnce('zeppelin-bombes', 'Des ombres rouges au sol : un tapis de bombes tombe dans une seconde et demie, tout le long de la ligne. Éloigne tes créatures, les organes sur la ligne seront touchés.');
          break;
        case 'bossBombe':
          if (Math.hypot(ev.x - cam.x, ev.y - cam.y) < 40) sfx.play('zepBombe', 0.8);
          break;
        case 'zepParachutes':
          hud.toast('Parachutistes : ils atterrissent derrière tes défenses.', 'bad', { x: ev.x, y: ev.y }, 'zeppelin-para');
          sfx.play('debarque');
          break;
        case 'zepNacelle':
          hud.toast('Nacelle détruite : le Zeppelin perd une capacité.', 'good', { x: ev.x, y: ev.y }, 'zeppelin-nacelle');
          sfx.play('explosion', 0.9);
          break;
        case 'zepChute':
          hud.banner('Le Zeppelin s’embrase et s’écrase !', true);
          break;
        case 'zepImpact':
          sfx.play('explosion', Math.hypot(ev.x - cam.x, ev.y - cam.y) < 60 ? 1 : 0.4);
          sfx.play('impact', 0.8);
          hud.toast('Débris de ferraille : un tentacule peut les absorber.', 'good', { x: ev.x, y: ev.y }, 'zeppelin-debris');
          break;
        case 'bossCanon':
          if (Math.hypot(ev.tx - cam.x, ev.ty - cam.y) < 45) sfx.play('bossCanon');
          break;
        case 'arbreAssaut':
          hud.banner('Les humains veulent abattre l’Arbre-monde', true);
          hud.toast('Le chantier de l’Arbre-monde est visible de loin : un assaut spécial marche sur lui. Défends-le jusqu’à son achèvement.', 'bad', { x: ev.x, y: ev.y }, 'arbre');
          adviseOnce('arbre-assaut', 'L’Arbre-monde est fragile pendant son chantier et les humains le savent : ils arrivent par groupes, droit sur lui. Garde tes défenses et tes créatures à son pied.');
          overlay.alertAt = { x: ev.x, y: ev.y, until: now + 9000 };
          sfx.play('alerte');
          break;
        case 'epargneReunie': {
          const nom = nomCible(ev.kind, ev.id);
          hud.banner('Épargne réunie', true);
          hud.toast('Épargne réunie pour ' + nom + ' : ' + (ev.kind === 'organe' ? gesteVerbe() + ' « Poser » dans la pastille Épargne, puis choisis l’emplacement.' : gesteVerbe() + ' « Lancer » dans la pastille Épargne (la couvaison commence, le prix est payé à la naissance).'), 'good', undefined, 'epargne');
          sfx.play('ui');
          break;
        }
        case 'epargneFinie':
          if (ev.atteinte) hud.toast('Épargne accomplie : ' + nomCible(ev.kind, ev.id) + '. L’objectif s’arrête, le stock est de nouveau libre.', 'good', undefined, 'epargne');
          break;
        case 'arbreAcheve':
          hud.banner('Arbre-monde dressé', true);
          hud.toast('Arbre-monde dressé : il régénère la colonie alentour, lâche des spores et hâte la conquête.', 'good', { x: ev.x, y: ev.y }, 'arbre');
          sfx.play('arbre');
          writeSave();
          break;
        case 'arbreVolee':
          if (Math.hypot(ev.x - cam.x, ev.y - cam.y) < 45) sfx.play('nuee', 0.6);
          break;
        case 'arbreAbattu':
          hud.banner(ev.fini ? 'L’Arbre-monde est tombé' : 'Le chantier de l’Arbre-monde est abattu', true);
          hud.toast(ev.fini ? 'L’Arbre-monde est tombé : un choc affaiblit toute la colonie un moment. Tu peux le rebâtir.' : 'Chantier abattu : demi-choc, les matières sont perdues. Tu peux le rebâtir.', 'bad', { x: ev.x, y: ev.y }, 'arbre');
          overlay.alertAt = { x: ev.x, y: ev.y, until: now + 9000 };
          sfx.play('explosion', 1, 0);
          sfx.play('bossChute');
          writeSave();
          break;
        case 'debarquement':
          hud.toast('Des soldats débarquent près du cerveau.', 'bad', { x: ev.x, y: ev.y }, 'debarque');
          sfx.play('debarque');
          break;
        case 'siteCapture': {
          sfx.play('site');
          if (ev.kind === 'relique') {
            const b = ev.boon !== undefined ? BOONS[ev.boon] : undefined;
            hud.toast('Relique conquise' + (b ? ' : ' + b.name + '.' : '.'), 'good', { x: ev.x, y: ev.y }, 'site-capture', false, undefined, 'Relique conquise' + (b ? ' : ' + b.name + '. ' + b.desc : '.'));
          } else if (ev.kind === 'couvain') hud.toast('Couvain conquis : des créatures éclosent à ton service.', 'good', { x: ev.x, y: ev.y }, 'site-capture');
          else if (ev.kind === 'fossile') {
            hud.toast('Fossile génétique : +' + SITE_RULES.fossile.adn + ' ADN fossile.', 'good', { x: ev.x, y: ev.y }, 'site-capture');
            // le premier ADN est expliqué une fois (où le dépenser) ; les captures suivantes disent seulement qu’il en reste
            if (!aidePremierAdn()) adviseOnce('conseil-fossile-capte', texteFossileCapte());
          } else if (ev.kind === 'cocon') hud.toast('Le colosse naît du cocon : il partira aux sièges.', 'good', { x: ev.x, y: ev.y }, 'site-capture');
          else hud.toast('Antenne détruite : répit allongé. Butin absorbé.', 'good', { x: ev.x, y: ev.y }, 'site-capture');
          writeSave();
          break;
        }
        case 'palier': {
          const p = PALIERS.find((q) => q.id === ev.id);
          if (p) hud.toast('Palier : ' + p.name + '. ' + costWords(p.reward) + ' offerts.', 'good', undefined, 'palier');
          sfx.play('gain');
          break;
        }
        case 'adaptOffre':
          hud.toast('Ton essaim peut s’adapter : ' + gesteVerbe() + ' Adaptation pour choisir.', 'good', undefined, 'adapt');
          sfx.play('gain');
          break;
        case 'adaptPrise': {
          const a = ADAPTS[ev.id];
          hud.toast('Adaptation : ' + (a ? a.name + '. ' + a.desc : ev.id), 'good', undefined, 'adapt');
          sfx.play('adaptation');
          writeSave();
          break;
        }
        case 'pulsion': {
          const d = PULSIONS.find((q) => q.id === ev.id);
          if (ev.etat === 'debut') hud.toast('Pulsion : ' + (d ? d.name + '. ' + d.desc : ev.id), 'info', undefined, 'pulsion');
          else if (ev.etat === 'reussie') { hud.toast('Pulsion assouvie : ' + costWords(ev.gain ?? {}) + ' offerts.', 'good', undefined, 'pulsion'); sfx.play('gain'); }
          else hud.toast('La pulsion est passée. La série repart de zéro.', 'info', undefined, 'pulsion');
          break;
        }
        case 'jonctionRatee':
          hud.toast('Jonction abandonnée : la pousse a échoué.', 'bad', { x: ev.x, y: ev.y }, 'jonction-ratee');
          sfx.play('refus');
          break;
      }
    }
  }

  /** Centre la vue sur les humains les plus proches du cerveau (là où l'attaque se joue). */
  function seeAttack(): void {
    let best: { x: number; y: number } | null = null, bd = Infinity;
    for (const u of game.humans.values()) {
      const d = (u.x - game.brain.x) ** 2 + (u.y - game.brain.y) ** 2;
      if (d < bd) { bd = d; best = { x: u.x, y: u.y }; }
    }
    if (best) glide(best.x, best.y, cam.zoom < 13 ? 16 : undefined);
    else if (overlay.alertAt) glide(overlay.alertAt.x, overlay.alertAt.y);
    else hud.toast('Aucun humain en vue pour l’instant : ils arrivent par ' + compass(game.waves.dir) + '.', 'info', undefined, 'voir');
  }
  /** Bouton « Voir » de l'annonce du convoi : la caméra va au départ, puis suit le camion de tête. */
  function seeConvoy(): void {
    const cur = game.convoi?.cur;
    if (cur === undefined) { hud.toast('Le convoi est passé.', 'info', undefined, 'voir'); return; }
    const t = cibleRepere(game, cur);
    if (t !== null) glide(t.x, t.y, cam.zoom < 13 ? 14 : undefined);
  }
  /** Bouton « Voir » de l'annonce de la pluie : la caméra va au fragment le plus proche, sinon à l'impact à venir le plus proche. */
  function seeMeteores(): void {
    const t = cibleVoir(game);
    if (t === null) { hud.toast('La pluie de météores est passée.', 'info', undefined, 'voir'); return; }
    glide(t.x, t.y, cam.zoom < 13 ? 14 : undefined);
  }
  /** Riposte aux méga-bibittes (chasseurs, balistes) : la première fois, une annonce et une ligne au journal. */
  function forgeHarpons(at: { x: number; y: number }): void {
    if (uiState(game).done.includes('riposte-harpon')) return;
    hud.banner('Les humains forgent des harpons contre tes colosses');
    adviseOnce('riposte-harpon', 'Les humains forgent des harpons contre tes colosses : des chasseurs lents mais redoutables, et une baliste lourde sur chaque bastion, visent tes méga-bibittes. Garde-les à l’abri et abats les chasseurs en premier.');
    overlay.alertAt = { x: at.x + 0.5, y: at.y + 0.5, until: performance.now() + 4000 };
  }

  /** Pastille « Cyclone » : à côté du Surrégime tant qu'une Reine des tempêtes vit (créée à la première Reine). */
  let pastCyclone: HTMLButtonElement | null = null;
  let pastCycloneLabel: HTMLElement | null = null;
  let pastCycloneCle = '';
  function majPastilleCyclone(): void {
    if (frameNo % 6 !== 0) return;
    const m = pastilleCyclone(game);
    if (m === null) { if (pastCyclone && !pastCyclone.hidden) { pastCyclone.hidden = true; pastCycloneCle = ''; } return; }
    if (!pastCyclone) {
      const voisin = wrap.querySelector('.vx-over');
      const hote = voisin && voisin.parentElement ? voisin.parentElement : wrap;
      pastCyclone = document.createElement('button');
      pastCyclone.className = 'vx-dompill vx-panel vx-tog vx-over vx-cyclone';
      pastCycloneLabel = document.createElement('span');
      pastCycloneLabel.className = 'vx-over-label';
      pastCyclone.appendChild(pastCycloneLabel);
      const barre = document.createElement('i');
      barre.className = 'vx-over-bar';
      pastCyclone.appendChild(barre);
      pastCyclone.addEventListener('click', () => { if (cycloneVise) clearPending(); else viserCyclone(); });
      hote.appendChild(pastCyclone);
    }
    const cle = m.label + m.etat + m.pct + (cycloneVise ? 'v' : '');
    if (cle === pastCycloneCle && !pastCyclone.hidden) return;
    pastCycloneCle = cle;
    pastCyclone.hidden = false;
    if (pastCycloneLabel) pastCycloneLabel.textContent = m.label;
    pastCyclone.dataset.k = m.etat;
    pastCyclone.style.setProperty('--g', m.pct + '%');
    pastCyclone.title = m.raison;
    pastCyclone.setAttribute('aria-label', m.label + '. ' + m.raison);
    pastCyclone.setAttribute('aria-pressed', cycloneVise ? 'true' : 'false');
  }

  /** Pastille de phase de la Nuée-mère (carapace fermée ou ventre ouvert) : créée à la première éclosion, sans clic. */
  let pastNuee: HTMLDivElement | null = null;
  let pastNueeLabel: HTMLElement | null = null;
  let pastNueeCle = '';
  function majPastilleNuee(): void {
    if (frameNo % 6 !== 0) return;
    const m = pastilleNueeMere(game);
    if (m === null) { if (pastNuee && !pastNuee.hidden) { pastNuee.hidden = true; pastNueeCle = ''; } return; }
    if (!pastNuee) {
      const voisin = wrap.querySelector('.vx-over');
      const hote = voisin && voisin.parentElement ? voisin.parentElement : wrap;
      pastNuee = document.createElement('div');
      pastNuee.className = 'vx-dompill vx-panel vx-tog vx-over vx-nuee';
      pastNuee.setAttribute('role', 'status');
      pastNueeLabel = document.createElement('span');
      pastNueeLabel.className = 'vx-over-label';
      pastNuee.appendChild(pastNueeLabel);
      const barre = document.createElement('i');
      barre.className = 'vx-over-bar';
      pastNuee.appendChild(barre);
      hote.appendChild(pastNuee);
    }
    const cle = m.label + m.etat + m.pct;
    if (cle === pastNueeCle && !pastNuee.hidden) return;
    pastNueeCle = cle;
    pastNuee.hidden = false;
    if (pastNueeLabel) pastNueeLabel.textContent = m.label;
    pastNuee.dataset.k = m.etat;
    pastNuee.style.setProperty('--g', m.pct + '%');
    pastNuee.title = m.raison;
    pastNuee.setAttribute('aria-label', m.label + '. ' + m.raison);
  }

  // bulles de découverte : une explication la première fois (par joueur), file d'attente, jamais pendant tutoriel, récap ou cinématique
  const bulles = new Bulles();
  const enVueMonde = (x: number, y: number): boolean => { const sx = cam.sx(x), sy = cam.sy(y); return sx >= 0 && sx <= cam.w && sy >= 0 && sy <= cam.h; };
  /** Premier ADN du joueur : un toast qui dit où le dépenser, une seule fois (mémoire du joueur). Vrai s'il vient de s'afficher. */
  function aidePremierAdn(): boolean {
    let st: Storage | null = null;
    try { st = window.localStorage; } catch { st = null; }
    if (game.gameOver || tutorialActive(game) || game.stock.adn < 1 || aideVue(st, ADN_PREMIER_KEY)) return false;
    noterAide(st, ADN_PREMIER_KEY);
    hud.toast(textePremierAdn(game.stock.adn), 'good', undefined, 'conseil:adn', false, 'critique', undefined, { label: 'Évolution', run: () => hud.ouvrirAdn() });
    return true;
  }

  /** Les aides de l'ADN : premier ADN, premier fossile en vue ou proche, premier rang acheté. Appelée environ 4 fois par seconde. */
  function aidesAdn(): void {
    if (game.gameOver) return;
    let st: Storage | null = null;
    try { st = window.localStorage; } catch { st = null; }
    if (rangsAdn(game.evo.mods) > 0 && !aideVue(st, ADN_RANG_KEY)) {
      // sauvegarde d'avant ces aides : des rangs sont déjà là, on ne l'explique pas comme une nouveauté
      const connu = aideVue(st, ADN_PREMIER_KEY);
      noterAide(st, ADN_RANG_KEY); noterAide(st, ADN_PREMIER_KEY);
      if (connu) hud.toast(textePremierRang(), 'info', undefined, 'conseil:adn-rang', false, 'critique');
    }
    aidePremierAdn();
    // premier fossile génétique en vue ou proche : un conseil léger avec un renvoi vers lui (jamais pendant le tutoriel)
    if (!tutorialActive(game) && !aideVue(st, ADN_FOSSILE_KEY) && !uiState(game).done.includes('conseil-fossile-vu')) {
      const q = fossileProche(game, enVueMonde);
      if (q !== null) {
        noterAide(st, ADN_FOSSILE_KEY);
        markDone(game, 'conseil-fossile-vu');
        hud.toast(texteFossileProche(), 'info', { x: q.x + 0.5, y: q.y + 0.5 }, 'conseil');
      }
    }
  }

  function pomperBulles(): void {
    if (game.gameOver) return;
    aidesAdn();
    const now = performance.now();
    const vol = bulles.enCours();
    if (vol !== null && hud.toastAffichee('conseil:bulle-' + vol)) bulles.confirmer(now);
    const lec = bulles.enLecture();
    if (lec !== null) bulles.surveiller(now, hud.toastAffichee('conseil:bulle-' + lec));
    for (const id of nouveautesVues(game, enVueMonde)) bulles.signaler(id);
    const b = bulles.suivante(now, contexteBulle(game, { recap: recapUi.ouvert, cinematique: cine.busy, panneau: hud.blocking() }));
    if (b) hud.toast(b.texte, 'info', undefined, 'conseil:bulle-' + b.id, false, 'critique', undefined, { label: 'Codex', run: () => { bulles.lue(); hud.openCodexSel(b.cible); } });
  }

  function adviseOnce(id: string, text: string): void {
    const ui = uiState(game);
    if (ui.done.includes(id)) return;
    markDone(game, id);
    hud.toast(text, 'info', undefined, 'conseil');
  }

  /** Cible de l'objectif courant : le bosquet, le gisement ou le bastion le plus proche. Recalculée rarement. */
  function updateGoal(now: number): void {
    const ob = hud.objective;
    const key = ob && ob.cible ? ob.id + ':' + game.seed + ':' + (game.planet || 1) : '';
    if (key === goalKey && now - goalAt < 6000) return;
    goalKey = key; goalAt = now; goal = null;
    if (!ob || !ob.cible) { overlay.goal = null; return; }
    const b = game.brain;
    if (ob.cible === 'route') {
      // le côté annoncé : là où la route croise le tapis, sinon un point à douze tuiles dans la direction
      const sp = renderer.routeSpots[0];
      const wv = game.waves;
      goal = sp ? { x: sp.x, y: sp.y } : pointSurTapis(game, { x: Math.round(b.x + Math.cos(wv.dir) * 12), y: Math.round(b.y + Math.sin(wv.dir) * 12) });
    } else if (ob.cible === 'coupure') {
      let bd = Infinity;
      for (const g of game.segments.values()) {
        if (g.connected) continue;
        const d = (g.x - b.x) ** 2 + (g.y - b.y) ** 2;
        if (d < bd) { bd = d; goal = { x: g.x, y: g.y }; }
      }
      if (!goal) for (const o of game.organs.values()) if (!o.connected) { goal = { x: o.x, y: o.y }; break; }
    } else if (ob.cible === 'bosquet') {
      // un bosquet encore plein, loin du réseau relié : le plus proche du cerveau
      const pts: { x: number; y: number }[] = [];
      for (const g of game.segments.values()) if (g.connected) pts.push(g);
      let bd = Infinity;
      const bcx = Math.floor(b.x / CHUNK), bcy = Math.floor(b.y / CHUNK);
      for (let cy = bcy - 2; cy <= bcy + 2; cy++) for (let cx = bcx - 2; cx <= bcx + 2; cx++) {
        const c = renderer.chunks.chunk(game, cx, cy);
        for (let i = 0; i < c.nodeKind.length; i++) {
          if (c.nodeKind[i] !== NodeKind.Arbre || c.nodeAmount[i] <= 0) continue;
          const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
          let near = Infinity;
          for (const g of pts) near = Math.min(near, Math.abs(g.x - x) + Math.abs(g.y - y));
          if (near < 7) continue;
          const d = (x - b.x) ** 2 + (y - b.y) ** 2;
          if (d < bd) { bd = d; goal = { x, y }; }
        }
      }
    } else if (ob.cible === 'perdu') {
      const sc = game.scars && game.scars.length ? game.scars[game.scars.length - 1] : null;
      if (sc) goal = { x: sc.x, y: sc.y };
    } else if (ob.cible === 'ligne') {
      goal = unguardedNodule(game);
    } else if (ob.cible === 'usine') {
      goal = premierEmplacement(game, ob.id);
    } else if (ob.id === 'nodule') {
      // le nodule se greffe là où le tentacule s'est enraciné
      let bd = Infinity;
      for (const g of game.segments.values()) {
        if (!g.rooted || !g.connected || g.organ !== 0) continue;
        const d = (g.x - b.x) ** 2 + (g.y - b.y) ** 2;
        if (d < bd) { bd = d; goal = { x: g.x, y: g.y }; }
      }
    } else if (ob.cible === 'camp') {
      // le camp de siège : à 11 cases de la cible, du côté du réseau
      const c = cibleDeSiege(game);
      if (c) goal = pointDuCamp(game, c).to;
    } else if (ob.cible === 'bastion' || ob.cible === 'forteresse') {
      let bd = Infinity;
      try { for (const t of targetList(game)) if (t.kind === ob.cible && t.alive && t.dist < bd) { bd = t.dist; goal = { x: t.x, y: t.y }; } } catch { goal = null; }
    } else if (ob.cible === 'fragment') {
      const f = fragmentLePlusProche(game, b.x + 0.5, b.y + 0.5);
      if (f) goal = { x: f.x, y: f.y };
    } else if (ob.cible === 'arbre' && startGrove()) {
      // un bosquet plutôt qu'un arbre isolé : c'est là que le nodule servira (le même que le cadrage de départ)
      const gr = startGrove()!;
      goal = { x: b.x + gr.x, y: b.y + gr.y };
    } else {
      const kind = ob.cible === 'arbre' ? NodeKind.Arbre : ob.cible === 'fer' ? NodeKind.GisementFer : ob.cible === 'or' ? NodeKind.GisementOr : ob.cible === 'methane' ? NodeKind.EventMethane : NodeKind.VeineIchor;
      const R = ob.cible === 'arbre' ? 1 : ob.cible === 'fer' ? 2 : ob.cible === 'or' ? 3 : 5;
      const bcx = Math.floor(b.x / CHUNK), bcy = Math.floor(b.y / CHUNK);
      let bd = Infinity;
      // second nodule près du fer : le gisement que le tentacule a atteint, pas le plus proche du cerveau
      const reached = ob.id === 'nodule-fer' ? [...game.segments.values()].filter((g) => g.connected) : [];
      for (let cy = bcy - R; cy <= bcy + R; cy++) for (let cx = bcx - R; cx <= bcx + R; cx++) {
        const c = renderer.chunks.chunk(game, cx, cy);
        for (let i = 0; i < c.nodeKind.length; i++) {
          if (c.nodeKind[i] !== kind || c.nodeAmount[i] <= 0) continue;
          const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
          let d = (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y);
          if (reached.length) { d = Infinity; for (const g of reached) d = Math.min(d, (x - g.x) ** 2 + (y - g.y) ** 2); if (d < bd) { bd = d; goal = { x, y }; } continue; }
          if (d < bd && d > 6) { bd = d; goal = { x, y }; }
        }
      }
    }
    overlay.goal = goal;
  }

  /** Sons tirés de ce que la simulation vient de produire : pousse, absorption, tirs, morts. */
  function playSimSounds(): void {
    const grown = game.stats.segmentsGrown;
    if (grown > lastGrown) sfx.play('pousse');
    lastGrown = grown;
    const abs = absorbedTotal(game);
    if (abs > lastAbsorbed) sfx.play('absorbe');
    lastAbsorbed = abs;
    const R = brainR(game);
    if (R > lastR && lastR > 0) sfx.play('croissance');
    lastR = R;
    const fam = !!game.brain.famine;
    if (fam && !wasFamine) sfx.play('famine');
    wasFamine = fam;
    if (!game.fx.length) return;
    const x0 = cam.wx(0) - 3, x1 = cam.wx(cam.w) + 3, y0 = cam.wy(0) - 3, y1 = cam.wy(cam.h) + 3;
    for (const f of game.fx) {
      if (seenFx.has(f)) continue;
      seenFx.add(f);
      // ce qui se passe hors de la vue s'entend à peine
      const vol = f.x2 >= x0 && f.x2 <= x1 && f.y2 >= y0 && f.y2 <= y1 ? 1 : 0.22;
      if (f.kind === 'tir') sfx.playMonde(f.humain ? 'tirHumain' : 'tir', f.x2, f.y2);
      else if (f.kind === 'flamme' && f.humain && f.id === 'lanceflammes' && f.x1 !== f.x2) sfx.playMonde('flamme', f.x1, f.y1);
      else if (f.kind === 'acide') sfx.playMonde('acide', f.x2, f.y2);
      else if (f.kind === 'mort') { sfx.playMonde('mort', f.x2, f.y2); if (!f.humain) voixBibittes.mort(sfx, f.id, vol === 1, performance.now(), Math.random()); }
    }
  }

  // ------------------------------------------------------------ aperçus et infobulle
  function subtree(rootKey: number): number[] {
    const kids = new Map<number, number[]>();
    for (const [k, s] of game.segments) {
      if (s.parent === -1) continue;
      const l = kids.get(s.parent);
      if (l) l.push(k); else kids.set(s.parent, [k]);
    }
    const out: number[] = [rootKey];
    for (let i = 0; i < out.length; i++) { const l = kids.get(out[i]); if (l) for (const k of l) out.push(k); }
    return out;
  }

  function updatePreview(hover: Pt | null): void {
    overlay.planFinger = (btnDrag || (down && down.mode === 'trace' && down.type === 'touch')) && mouse ? { x: mouse.x, y: mouse.y } : null;
    overlay.ghost = null; overlay.removeAt = null;
    if (ghost && tool.kind === 'organe') {
      // un fantôme posé : silhouette, portée et couverture comme au survol, plus l'anneau qui respire
      overlay.hover = null; overlay.organ = tool.organ; overlay.organCheck = ghostCheck(ghost); overlay.ghost = ghost;
      overlay.plan = null; overlay.planFrom = null; overlay.planTo = null; overlay.planLabel = ''; overlay.planFixed = false;
      overlay.removeKeys = null; overlay.removeOrgan = 0;
      previewKey = '';
      return;
    }
    if (removal && tool.kind === 'retirer') {
      // un retrait proposé : surbrillance rouge fixe (organe, sous-arbre du tentacule, cicatrice)
      overlay.hover = null; overlay.organ = null; overlay.organCheck = null;
      overlay.plan = null; overlay.planFrom = null; overlay.planTo = null; overlay.planLabel = ''; overlay.planFixed = false;
      overlay.removeKeys = removal.keys.length ? removal.keys : null; overlay.removeOrgan = removal.organId;
      overlay.removeAt = removal.r.kind === 'cicatrice' ? { x: tkeyX(removal.key), y: tkeyY(removal.key) } : null;
      previewKey = '';
      return;
    }
    if (proposal && tool.kind === 'tentacule') {
      // une proposition posée alimente seule l'aperçu : tracé, départ, étiquette, anneau qui respire
      overlay.hover = null; overlay.organ = null; overlay.organCheck = null; overlay.removeKeys = null; overlay.removeOrgan = 0;
      overlay.plan = proposal.plan; overlay.planFrom = proposal.from; overlay.planTo = proposal.to;
      overlay.planLabel = planLabelText(proposal.plan); overlay.planFixed = true; overlay.planFinger = null;
      previewKey = '';
      return;
    }
    overlay.planFixed = false;
    overlay.hover = hover;
    overlay.organ = tool.kind === 'organe' ? tool.organ : null;
    const planFrom = down && down.mode !== 'vue' && down.from ? down.from : overlay.origin;
    const key = !hover ? '' : tool.kind + (tool.kind === 'organe' ? tool.organ : '') + ':' + hover.x + ',' + hover.y + ':' +
      (planFrom ? planFrom.x + ',' + planFrom.y : '') + ':' + version + ':' + Math.floor(game.tick / 10) + ':' + game.segments.size;
    if (!hover) {
      // plus de survol : aucun aperçu ne doit traîner
      previewKey = '';
      overlay.plan = null; overlay.planFrom = null; overlay.planTo = null; overlay.planLabel = ''; overlay.organCheck = null;
      overlay.removeKeys = null; overlay.removeOrgan = 0;
      return;
    }
    if (key === previewKey) return;
    previewKey = key;
    overlay.plan = null; overlay.planFrom = null; overlay.planTo = null; overlay.planLabel = ''; overlay.organCheck = null;
    overlay.removeKeys = null; overlay.removeOrgan = 0;
    if (!hover || game.gameOver) return;
    if (tool.kind === 'tentacule') {
      if (planFrom) {
        if (planFrom.x !== hover.x || planFrom.y !== hover.y) {
          try { overlay.plan = planGrowth(game, planFrom, hover); overlay.planFrom = planFrom; } catch { overlay.plan = null; }
        }
      } else if (!isOrigin(hover.x, hover.y)) {
        const bp = bestPlan(hover);
        if (bp) { overlay.plan = bp.plan; overlay.planFrom = bp.from; }
      }
      if (overlay.plan) { overlay.planLabel = planLabelText(overlay.plan); overlay.planTo = hover; }
    } else if (tool.kind === 'organe') {
      try { overlay.organCheck = canPlaceOrgan(game, tool.organ, hover.x, hover.y); } catch { overlay.organCheck = { ok: false }; }
    } else if (tool.kind === 'retirer') {
      const k = tkey(hover.x, hover.y);
      const oid = game.organAt.get(k);
      if (oid) overlay.removeOrgan = oid;
      else if (game.segments.has(k)) overlay.removeKeys = subtree(k);
    }
  }

  function buildTip(hover: Pt, wx: number, wy: number, noTool = false): TipLine[] {
    const lines: TipLine[] = [];
    const head = (t: string): void => { lines.push({ t, cls: 'vx-tip-h' }); };
    const dim = (t: string): void => { lines.push({ t, cls: 'vx-tip-dim' }); };
    const hp = (a: number, b: number): string => 'Vie : ' + fmt(Math.ceil(a)) + ' / ' + fmt(Math.ceil(b));
    // unités sous le curseur
    let bestD = 0.75 * 0.75, found = false;
    let unit: TipLine[] = [];
    for (const u of game.humans.values()) {
      if (estBoss(u.type)) {
        if ((u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy) < (u.type === 'zeppelin' ? 6.5 * 6.5 : 3.6 * 3.6)) {
          found = true; bestD = 0;
          unit = [{ t: HUMANS[u.type].name + ' (BOSS)', cls: 'vx-tip-h' }, { t: hp(u.hp, u.maxHp), cls: 'vx-tip-dim' }, { t: HUMANS[u.type].desc ?? '', cls: 'vx-tip-bad' }];
        }
        continue;
      }
      if (u.type !== 'titan') continue;
      if ((u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy) < 1.6 * 1.6) {
        found = true; bestD = 0;
        unit = [{ t: HUMANS.titan.name + ' (colosse humain)', cls: 'vx-tip-h' }, { t: hp(u.hp, u.maxHp), cls: 'vx-tip-dim' }, { t: 'Lent, mais il rase tentacules et organes.', cls: 'vx-tip-bad' }];
      }
    }
    for (const u of game.humans.values()) {
      const d = (u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy);
      if (d < bestD) {
        bestD = d; found = true; unit = [{ t: HUMANS[u.type].name + ' (humain)', cls: 'vx-tip-h' }, { t: hp(u.hp, u.maxHp), cls: 'vx-tip-dim' }];
        if (HUMANS[u.type].role) unit.push({ t: HUMANS[u.type].desc ?? '', cls: 'vx-tip-dim' });
      }
    }
    for (const u of game.creatures.values()) {
      const d = (u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy);
      if (d < bestD) { bestD = d; found = true; unit = [{ t: CREATURES[u.type].name, cls: 'vx-tip-h' }, { t: hp(u.hp, u.maxHp), cls: 'vx-tip-dim' }]; }
    }
    for (const u of game.animals.values()) {
      const d = (u.x - wx) * (u.x - wx) + (u.y - wy) * (u.y - wy);
      if (d < bestD) { bestD = d; found = true; unit = [{ t: ANIMALS[u.type].name, cls: 'vx-tip-h' }, { t: 'Vaut ' + ANIMALS[u.type].biomasse + ' de biomasse', cls: 'vx-tip-dim' }]; }
    }
    overlay.rangeAt = null;
    if (!found) for (const o of game.outposts.values()) {
      const ox = Number.isInteger(o.x) ? o.x + 0.5 : o.x, oy = Number.isInteger(o.y) ? o.y + 0.5 : o.y;
      const half = o.kind === 'forteresse' ? 3.2 : o.kind === 'bastion' ? 2 : 1.4;
      if (Math.abs(ox - wx) < half && Math.abs(oy - wy) < half) {
        found = true;
        if (o.kind === 'forteresse') {
          unit = [{ t: 'Forteresse humaine', cls: 'vx-tip-h' }, { t: hp(o.hp, o.maxHp), cls: 'vx-tip-dim' },
            { t: 'Tire à ' + CONQUEST.fortress.range + ' tuiles, en zone', cls: 'vx-tip-dim' },
            { t: 'À ' + Math.round(Math.hypot(o.x - game.brain.x, o.y - game.brain.y)) + ' tuiles du cerveau. Garnisons sorties : ' + (o.sorties || 0) + '. Représailles : cran ' + (game.reprisal || 0), cls: 'vx-tip-dim' },
            o.shielded ? { t: 'Bouclier actif : détruis d’abord tous les bastions', cls: 'vx-tip-bad' } : { t: 'Bouclier tombé : la détruire conquiert la planète', cls: 'vx-tip-ok' }];
          { const ph = phaseForteresse(o); if (ph) unit.push({ t: PHASE_NOMS[ph].replace(/^./, (c) => c.toUpperCase()), cls: ph === 1 ? 'vx-tip-dim' : 'vx-tip-bad' }); }
          { const gn = garnison(game, o); if (gn) unit.push({ t: gn.reste > 0 ? gn.texte : gn.texte + ' : à court d’hommes', cls: gn.reste > 0 ? 'vx-tip-dim' : 'vx-tip-ok' }); }
          overlay.rangeAt = { x: ox, y: oy, r: CONQUEST.fortress.range };
        } else if (o.kind === 'bastion') {
          unit = [{ t: 'Bastion humain', cls: 'vx-tip-h' }, { t: hp(o.hp, o.maxHp), cls: 'vx-tip-dim' },
            { t: 'Tire à ' + CONQUEST.bastion.range + ' tuiles. Sa garnison sort si tu approches à ' + CONQUEST.bastion.garrisonRange + ' tuiles', cls: 'vx-tip-dim' },
            { t: 'À ' + Math.round(Math.hypot(o.x - game.brain.x, o.y - game.brain.y)) + ' tuiles du cerveau. Garnisons sorties : ' + (o.sorties || 0), cls: 'vx-tip-dim' },
            { t: 'Représailles : cran ' + (game.reprisal || 0) + '. Le détruire renforce les autres', cls: (game.reprisal || 0) > 0 ? 'vx-tip-bad' : 'vx-tip-dim' }];
          { const gn = garnison(game, o); if (gn) unit.splice(2, 0, { t: gn.reste > 0 ? gn.texte : gn.texte + ' : à court d’hommes', cls: gn.reste > 0 ? 'vx-tip-dim' : 'vx-tip-ok' }); }
          overlay.rangeAt = { x: ox, y: oy, r: CONQUEST.bastion.range };
        } else if (o.special === 'antenne') {
          unit = [{ t: SITES.antenne.name + ', niveau ' + o.level, cls: 'vx-tip-h' }, { t: hp(o.hp, o.maxHp), cls: 'vx-tip-dim' }, { t: SITES.antenne.desc, cls: 'vx-tip-dim' }];
          overlay.rangeAt = { x: ox, y: oy, r: OUTPOST.range };
        } else {
          unit = [{ t: 'Avant-poste humain, niveau ' + o.level, cls: 'vx-tip-h' }, { t: hp(o.hp, o.maxHp), cls: 'vx-tip-dim' }];
          overlay.rangeAt = { x: ox, y: oy, r: OUTPOST.range };
        }
      }
    }
    lines.push(...unit);
    if (!found) {
      const site = siteNear(game, wx, wy, 1.6);
      if (site && site.kind !== 'antenne') {
        found = true;
        for (const l of siteLines(game, site)) lines.push({ t: l.t, cls: l.cls === 'h' ? 'vx-tip-h' : l.cls === 'ok' ? 'vx-tip-ok' : l.cls === 'bad' ? 'vx-tip-bad' : 'vx-tip-dim' });
      }
    }
    const k = tkey(hover.x, hover.y);
    const oid = game.organAt.get(k);
    const organ = oid ? game.organs.get(oid) : undefined;
    overlay.rangeOrgan = organ ? organ.id : 0;
    overlay.brainRange = false;
    const seg = game.segments.get(k);
    if (organ) {
      head(ORGANS[organ.type].name);
      dim(hp(organ.hp, organ.maxHp));
      if (organ.building > 0) dim('En croissance, ' + fmtTime(organ.building / TPS));
      else if (!organ.connected) lines.push({ t: 'Coupé du réseau : inactif', cls: 'vx-tip-bad' });
      const od = ORGANS[organ.type];
      if ((organ.type as string) === 'nodule') {
        const r = noduleSector(game);
        if (r > 0) {
          const left = sectorNodes(organ.id, organ.x, organ.y, r);
          dim('Secteur : ' + num(r, 1) + ' tuiles, ' + (left ? left + (left > 1 ? ' ressources restantes' : ' ressource restante') : 'plus aucune ressource'));
          let growing = false;
          for (const j of game.growth) if ((j as { owner?: number }).owner === organ.id) { growing = true; break; }
          if (organ.building > 0) { /* déjà dit plus haut */ }
          else if (!organ.connected) { /* déjà dit plus haut */ }
          else if (growing) lines.push({ t: 'Pousse en cours', cls: 'vx-tip-ok' });
          else if (!left) {
            // l'explication complète : sans elle, un revenu à 0 par seconde reste incompréhensible
            lines.push({ t: 'Secteur vide : il ne rapporte plus rien', cls: 'vx-tip-bad' });
            dim('Plus d’arbre ni de gisement : il rétracte ses branches.');
            dim('Retire-le, puis pose-en un près d’autres arbres.');
          }
          else if (game.stock.biomasse < NODULE_RESERVE + (TENTACLE.cost.biomasse || 0)) lines.push({ t: 'En attente de biomasse (il garde ' + NODULE_RESERVE + ' en réserve)', cls: 'vx-tip-bad' });
          else dim('Cherche sa prochaine cible');
        }
      } else if (tunable(organ.type)) {
        dim(tuneSummary(organ).replace(/^./, (c) => c.toUpperCase()));
        const rate = organRate(organ);
        dim('Réglage : ' + (rate <= 0 ? 'à l’arrêt' : num(rate) + ' par seconde') + ', réel : ' + num(organ.actual || 0, 1) + ' par seconde');
        const why = idleReason(organ);
        if (why && rate > 0 && (organ.actual || 0) < rate - 0.05) lines.push({ t: why.replace(/^./, (c) => c.toUpperCase()), cls: 'vx-tip-bad' });
        if (tool.kind === 'aucun') lines.push({ t: (isCoarse() ? 'Touche' : 'Clique') + ' pour régler son débit', cls: 'vx-tip-ok' });
      } else if (od.spawn) {
        dim('Fait éclore : ' + CREATURES[od.spawn].name.toLowerCase() + (od.spawnCost ? ' (' + costWords(od.spawnCost) + ')' : ''));
        if (organ.building <= 0 && organ.connected && organ.cooldown > 0) dim('Prochaine éclosion dans ' + fmtTime(organ.cooldown / TPS));
      } else if ((organ.type as string) === 'mycelium') {
        const y = (od as { yield?: number }).yield || 0;
        if (organ.building <= 0 && organ.connected) lines.push({ t: 'Produit +' + num(y) + ' de biomasse par seconde', cls: 'vx-tip-ok' });
        else dim('Produira +' + num(y) + ' de biomasse par seconde');
        dim('Pas deux mycéliums à moins de ' + MYCELIUM_SPACING + ' tuiles');
      } else if (organ.type === 'poche') {
        dim('Réserve de biomasse : retarde le pourrissement du stock');
        dim('Les humains la visent. Crevée, elle répand ' + POCHE_SPILL + ' de biomasse');
      } else if (od.pont) {
        for (const l of lignesPont(game, organ)) lines.push(l);
      } else if (od.ruchevol) {
        for (const l of lignesRuche(organ)) lines.push(l);
      } else if (od.vessie) {
        for (const l of lignesVessie(organ)) lines.push(l);
      } else if (od.fanal) {
        for (const l of lignesFanal(game, organ)) lines.push(l);
      } else if (od.abysse) {
        for (const l of lignesAbysse(game, organ)) lines.push(l);
      } else if (organ.type === 'cocon_royal') {
        dim('Fait éclore : ' + CREATURES[organ.hatch ?? 'leviathan'].name.toLowerCase());
        for (const l of lignesTempete(game, organ)) lines.push(l);
      } else if (organ.type === 'vortex') {
        dim('Envoie chaque paquet droit au cerveau' + (od.ammo ? ' pour ' + costWords(od.ammo) : ''));
      } else if (od.range && od.damage && od.cooldown) {
        // fiche d'un organe de défense
        const dmg = Math.round(od.damage * game.evo.mods.organDamage * 10) / 10;
        const reach = (game.evo.mods as { organRange?: number }).organRange || 1;
        dim('Portée ' + num(od.range * reach, 1) + ' tuiles (cercle), ' + num(dmg) + ' dégâts toutes les ' + num(od.cooldown / TPS, 1) + ' s' + (od.splash ? ', en zone de ' + od.splash + ' tuiles' : ''));
        dim('Vise ' + (od.siege ? 'seulement les bastions et la forteresse ouverte' : od.hitsGround && od.hitsAir ? 'sol et air' : od.hitsAir ? 'ce qui vole seulement' : 'ce qui marche seulement'));
        if (od.ammo) {
          dim('Consomme ' + costWords(od.ammo) + ' par tir');
          let dry = false;
          for (const id of ITEM_ORDER) { const q = od.ammo[id]; if (q && game.stock[id] < q) dry = true; }
          if (dry) lines.push({ t: 'À sec : il ne tire plus, le stock manque', cls: 'vx-tip-bad' });
        }
      }
      if ((organ.type as string) === 'nodule') {
        const ls = (od as { lash?: { damage: number; cooldown: number } }).lash;
        if (ls) dim('Fouet : ' + num(ls.damage, 1) + ' dégâts toutes les ' + num(ls.cooldown / TPS, 1) + ' s sur ce qui approche');
      }
    }
    if (seg) {
      head(seg.aerien ? 'Liane aérienne' : 'Tentacule, grosseur ' + seg.level);
      dim('Paquets passés : ' + fmt(seg.flowed));
      if (seg.aerien) dim('Fragile : les volants et les tireurs antiaériens la coupent');
      else if (seg.level < 3) dim('Grossit à ' + fmt(TENTACLE.thicken[seg.level + 1]) + ' paquets');
      if (seg.hp < seg.maxHp) dim(hp(seg.hp, seg.maxHp));
      if (!seg.connected) lines.push({ t: 'Coupé du cerveau : il dépérit', cls: 'vx-tip-bad' });
      else if (seg.rooted) lines.push({ t: 'Enraciné : il absorbe', cls: 'vx-tip-ok' });
    } else if (isBrainTile(game, hover.x, hover.y) && !found) {
      const R = brainR(game), mr = maxRoots(game);
      head('Cerveau-mère, ' + (2 * R + 1) + ' x ' + (2 * R + 1) + ' tuiles');
      dim(hp(game.brain.hp, game.brain.maxHp));
      dim('Racines : ' + rootCount(game) + (isFinite(mr) ? ' / ' + mr : '') + (brainSize(game.evo.stage + 1) ? ', il grandit au prochain stade' : ''));
      dim('Métabolisme : ' + neg(game.brain.upkeep || 0, 2) + ' de biomasse par seconde');
      dim('Fouette ce qui approche à ' + num(lashRange(game)) + ' tuiles');
      if (game.brain.famine) lines.push({ t: 'Famine : il dépérit', cls: 'vx-tip-bad' });
      overlay.brainRange = true;
    }
    const node = renderer.chunks.nodeAt(game, hover.x, hover.y);
    if (node && node.amount > 0 && NODES[node.kind]) {
      head(NODES[node.kind].name);
      dim('Reste : ' + fmt(node.amount));
    } else if (!lines.length) {
      const t = renderer.chunks.terrainAt(game, hover.x, hover.y);
      if (t === Terrain.Eau) dim(game.evo.crossWater ? 'Eau' : indiceTerrain(game, t));
      else if (t === Terrain.Roche) dim(game.evo.crossRock ? 'Roche' : indiceTerrain(game, t));
    }
    // ligne de l'outil
    if (noTool) return lines;
    if (tool.kind === 'tentacule' && overlay.plan) {
      const p = overlay.plan;
      const jp = p as JoinPlan;
      // la ligne d'outil passe en première ligne : le coût se lit avant les détails du segment
      if (jp.join !== undefined && p.ok) {
        const cost = p.path.length ? fmt(Math.ceil(p.cost)) + ' de biomasse' : 'gratuit, ils se touchent déjà';
        lines.unshift({ t: (jp.joinKind === 'reconnecte' ? 'Reconnecter cette branche : ' : 'Joindre : chemin plus court, ') + cost, cls: 'vx-tip-ok' });
      } else if (p.ok) lines.unshift({ t: 'Pousser ' + p.path.length + (p.path.length > 1 ? ' tuiles' : ' tuile') + ' : ' + fmt(Math.ceil(p.cost)) + ' de biomasse', cls: 'vx-tip-ok' });
      else lines.unshift({ t: p.reason || 'Tracé impossible', cls: 'vx-tip-bad' });
    } else if (tool.kind === 'organe') {
      const c = overlay.organCheck;
      if (c && c.ok) lines.push({ t: 'Poser : ' + ORGANS[tool.organ].name, cls: 'vx-tip-ok' });
      else lines.push({ t: (c && c.reason) || 'Pose impossible ici', cls: 'vx-tip-bad' });
    } else if (tool.kind === 'ralliement') {
      lines.push({ t: ligneRalliement(game, wx, wy), cls: 'vx-tip-ok' });
    } else if (tool.kind === 'retirer') {
      if (overlay.removeOrgan) lines.push({ t: 'Retirer l’organe', cls: 'vx-tip-bad' });
      else if (overlay.removeKeys) lines.push({ t: 'Retirer ' + overlay.removeKeys.length + (overlay.removeKeys.length > 1 ? ' segments' : ' segment'), cls: 'vx-tip-bad' });
    }
    return lines;
  }

  // Résolution adaptative : si les images traînent, on réduit la résolution interne du canvas
  // (le plus gros levier sur téléphone) ; on la remonte quand l'appareil suit largement.
  // premier cran : même résolution, mais le décor passe par un cache (voir Renderer.lowDetail)
  let slow = 0, fast = 0, qHold = 0;
  const fenetreSaut = fenetreVide();
  function adaptQuality(dt: number): void {
    if (dt > 200 || document.hidden) { fenetreSaut.ms = 0; fenetreSaut.n = 0; return; }
    if (!qualitySettings(getPref('qualite'), qIndex).auto) { slow = 0; fast = 0; return; }
    if (qHold > 0) { qHold -= dt; fenetreSaut.ms = 0; fenetreSaut.n = 0; return; }
    // forte saccade (plus de 80 ms par image en moyenne sur 0,5 s) : on saute plusieurs crans d'un coup
    const saut = noteSaut(fenetreSaut, dt, qIndex, QUALITY);
    if (saut !== null) { qIndex = saut; slow = 0; fast = 0; qHold = PAUSE_APRES_SAUT_MS; resize(); return; }
    if (dt > 30) { slow += dt; fast = 0; } else if (dt < 19) { fast += dt; slow = Math.max(0, slow - dt * 0.5); } else { fast = 0; slow = Math.max(0, slow - dt * 0.25); }
    if (slow > 1500 && qIndex < QUALITY.length - 1) { qIndex++; slow = 0; fast = 0; qHold = 1200; resize(); }
    else if (fast > 12000 && qIndex > 0) { qIndex--; slow = 0; fast = 0; qHold = 3000; resize(); }
  }

  // garde-fou : en Haute, si le jeu rame durablement, on propose (une fois) de passer en Auto
  const garde = new GardeFluidite();
  let hauteActive = false;
  function surveillerFluidite(dt: number): void {
    if (garde.dejaPropose) return;
    if (frameNo % 30 === 0) hauteActive = getPref('qualite') === 'haute'; // pas de lecture du stockage à chaque image
    if (!garde.note(dt, hauteActive && !document.hidden)) return;
    hud.toast('Le jeu rame : passer en qualité Auto ?', 'info', undefined, 'rame', false, undefined, undefined, {
      label: 'Oui',
      run: () => { setPref('qualite', 'auto'); try { window.dispatchEvent(new Event('voracine-confort')); } catch { /* sans fenêtre */ } },
    });
  }

  /** cumul des temps (ms) pour les mesures de performance : rendu, simulation, image entière */
  const perf = { draw: 0, draws: 0, tick: 0, ticks: 0, frame: 0, frames: 0 };

  // ------------------------------------------------------------ boucle
  let last = performance.now();
  let frameNo = 0;
  let lacTapisVu = -1000;
  let lacJeu: GameState | null = null;

  function snapshot(): void {
    posPrec.clear();
    for (const u of game.humans.values()) posPrec.set(u.id, u.x, u.y);
    for (const u of game.creatures.values()) posPrec.set(u.id, u.x, u.y);
    for (const u of game.animals.values()) posPrec.set(u.id, u.x, u.y);
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(250, Math.max(0, now - last));
    last = now;
    frameNo++;
    if (fatal || !game) return;
    adaptQuality(dt);
    surveillerFluidite(dt);

    // caméra au clavier
    const typing = hud.open === 'menu';
    if (!typing && keys.size) {
      const v = (620 / cam.zoom) * (dt / 1000) * (keys.has('Shift') ? 2 : 1);
      if (keys.has('z') || keys.has('w') || keys.has('ArrowUp')) cam.y -= v;
      if (keys.has('s') || keys.has('ArrowDown')) cam.y += v;
      if (keys.has('q') || keys.has('a') || keys.has('ArrowLeft')) cam.x -= v;
      if (keys.has('d') || keys.has('ArrowRight')) cam.x += v;
    }

    // caméra douce
    if (glideSt) {
      if (keys.size && !typing && TOUCHES_VUE.some((k) => keys.has(k))) glideSt = null;
      else { const g = glideAt(glideSt, now); cam.x = g.x; cam.y = g.y; cam.zoom = g.zoom; if (g.done) glideSt = null; }
    }

    // simulation à pas fixe : la vitesse effective ralentit ou arrête le temps pendant la pose
    const eff = effectiveSpeed(speed, {
      tool: tool.kind !== 'aucun',
      pending: !!proposal || !!ghost || !!removal || !!geste || !!colle || pontVise !== 0 || rucheVise !== 0 || drapeauVise !== 0 || archeVise || krakenVise || cycloneVise || tune.openId !== 0,
      tracing: !!down && down.mode === 'trace',
      pref: getPref('pose') as PosePref,
      assault: game.waves.phase === 'assaut',
      idleMs: now - lastActive,
    });
    juice.shakeScale = shakeScale(getPref('secousses'), tool.kind !== 'aucun', pointers.size > 0, lastPtrTouch);
    const running = eff > 0 && !game.gameOver && !hud.blocking() && !chutant;
    if (running) {
      acc += (dt / 1000) * TPS * eff;
      let n = Math.floor(acc);
      if (n > MAX_TICKS_PER_FRAME) { n = MAX_TICKS_PER_FRAME; acc = n; }
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        snapshot();
        try { tick(game); } catch (e) {
          fatal = true;
          hud.setError('Erreur dans la simulation : ' + (e instanceof Error ? e.message : String(e)));
          console.error(e);
          return;
        }
        acc -= 1;
        perf.ticks++;
        if (performance.now() - t0 > 28) { if (acc > 1) acc = 1; break; }
      }
      perf.tick += performance.now() - t0;
      overlay.alpha = Math.max(0, Math.min(1, acc));
    } else overlay.alpha = 1;
    try { processEvents(now); playSimSounds(); } catch (e) { console.error(e); }
    // règle « Remplacer seul » : pendant le répit seulement, deux organes au plus, la réserve intacte
    if (running && getPref('autoRemplace') === 'oui' && !game.gameOver && game.waves.phase === 'calme'
      && game.waves.number >= 2 && game.scars.length > 0 && game.tick - dernierAuto >= AUTO.regleTicks) {
      dernierAuto = game.tick;
      try {
        const plan = planRemplacer(game, { reserve: AUTO.reserve, max: AUTO.maxRegle });
        if (plan.poses.length > 0) {
          const n = poserPlan(plan.poses, false);
          if (n > 0) hud.toast(messageRegle(n, plan.cout), 'info', plan.poses[0], 'auto-remplace', true);
        }
      } catch (e) { console.error(e); }
      hautsFaitsMuets = false;
    }

    if (game.gameOver && !defeatShown) {
      defeatShown = true;
      clearDown();
      const lost = game;
      const defi = lost.defi !== undefined && !lost.defi.vu ? clotureDefi(lost) : null;
      cine.defeat(() => { if (game === lost && game.gameOver) hud.showDefeat(game, defi); });
    }
    // défi du jour : à 20 minutes de jeu, l'écran de fin (une fois, quand rien d'autre n'est ouvert)
    if (game.defi !== undefined && game.defi.fin !== undefined && !game.defi.vu && !game.gameOver && hud.open === 'aucun') {
      const r = clotureDefi(game);
      if (r) { writeSave(); hud.showDefiFin(r); }
    }
    if (!game.gameOver && now - lastAutosave > AUTOSAVE_MS) writeSave();

    // survol à la souris, tracé en cours, ou infobulle épinglée par un toucher
    if (overlay.alertAt && now > overlay.alertAt.until) overlay.alertAt = null;
    if (frameNo % 90 === 17 && !game.gameOver) { try { checkEmptyNodules(); } catch { /* secteur indisponible */ } }
    if (frameNo % 40 === 5) { try { updateGoal(now); } catch { overlay.goal = null; } }
    // un outil vient d'être pris : le bandeau d'outil apparaît et peut couvrir la cible de l'objectif, on la remet à l'écran
    if (tool.kind !== vuOutil) { vuOutil = tool.kind; verifBut = tool.kind === 'aucun' ? 0 : now + 350; }
    if (verifBut && now >= verifBut) { verifBut = 0; if (goal && !down) { try { voirBut(true); } catch { /* cadrage impossible */ } } }
    if (frameNo % 30 === 11 && !game.gameOver && !swarming) {
      try {
        suiviRecap.suivre(releveRecap());
        // première nuit où des noctules veillent (la simulation n'en fait pas un événement)
        if (estNuit(game)) { let n = false; for (const c of game.creatures.values()) if (c.type === 'noctule') { n = true; break; } if (n) suiviRecap.evenementUnique(releveRecap(), { t: game.tick / TPS, k: 'nuit' }); }
      } catch { /* journal indisponible */ }
    }
    if (frameNo % 6 === 2 && !game.gameOver) {
      // dégâts et pertes depuis le dernier passage : éclats sur la carte, messages, voile rouge
      const sc = losses.scan(game);
      if (sc.lost.length) suiviRecap.organesPerdus(releveRecap(), sc.lost.length);
      for (const q of sc.hits) { renderer.hitFx(q.x, q.y, now / 1000); juice.hit(q.x, q.y); }
      for (const q of sc.lost) {
        renderer.hitFx(q.x, q.y, now / 1000, true);
        juice.hit(q.x, q.y, true);
        hud.toast('Organe perdu : ' + ORGANS[q.type].name.toLowerCase() + '.', 'bad', { x: q.x, y: q.y }, 'perte:' + q.type);
      }
      // la famine ronge le cerveau en continu : son bandeau suffit, le voile est pour les coups
      if (sc.brain > 0 && !game.brain.famine) hud.hurt();
      overlay.hideTargets = tutorialActive(game) && game.evo.stage < 2;
      // préavis : une minute avant l'assaut, d'où il vient et où regarder
      const wv = game.waves;
      if (wv.phase !== 'assaut' && wv.timer > 0 && wv.timer <= 60 * TPS && warnedWave !== wv.number) {
        warnedWave = wv.number;
        const spot = renderer.routeSpots[0];
        const far = { x: Math.round(game.brain.x + Math.cos(wv.dir) * 12), y: Math.round(game.brain.y + Math.sin(wv.dir) * 12) };
        // rappel discret : dit ce qu'il manque face à l'aperçu d'assaut, ou que la défense tient
        let wn = { text: 'Assaut ' + wv.number + ' par ' + compass(wv.dir) + '. Renforce ce côté.', short: true };
        try { wn = warning(game); } catch { /* garde le texte simple */ }
        hud.toast(wn.text.replace(/^Assaut (\d+)/, 'Assaut $1 sous 1 min'), wn.short ? 'bad' : 'info', spot || far, 'preavis');
        sfx.play('cerveau', 0.5);
      }
    }
    // proposition de tentacule : recalculée quand l'état change, effacée si son départ disparaît ou l'outil change
    if (proposal) {
      if (tool.kind !== 'tentacule' || game.gameOver) clearProposal();
      else if (!proposal.auto && !isOrigin(proposal.from.x, proposal.from.y)) clearProposal();
      else {
        const pk = version + ':' + Math.floor(game.tick / 10) + ':' + game.segments.size;
        if (pk !== propKey) {
          propKey = pk;
          const np = makeProposal(proposal.to, proposal.auto ? undefined : proposal.from);
          if (np) proposal = np; else clearProposal();
        }
      }
    }
    if (picking && (tool.kind !== 'tentacule' || game.gameOver)) picking = false;
    if (ghost && (tool.kind !== 'organe' || game.gameOver)) ghost = null;
    if (pontVise) {
      const po = game.organs.get(pontVise);
      if (game.gameOver || !po || po.pont !== undefined || tool.kind !== 'aucun') { pontVise = 0; pontCible = null; }
    }
    if (drapeauVise && (game.gameOver || !game.organs.has(drapeauVise) || tool.kind !== 'aucun')) drapeauVise = 0;
    overlay.organeSel = sel?.organ ? sel.organ : undefined;
    overlay.viseDrapeau = drapeauVise ? { id: drapeauVise, to: overlay.hover } : null;
    if (rucheVise) {
      const ro = game.organs.get(rucheVise);
      if (game.gameOver || !ro || (ro.ruche === undefined && ro.vessie === undefined) || tool.kind !== 'aucun') { rucheVise = 0; rucheCible = null; }
    }
    if (archeVise && (game.gameOver || tool.kind !== 'aucun' || archeAncre(game) === null)) { archeVise = false; archeCible = null; }
    {
      const ato = archeVise ? (archeCible ?? overlay.hover) : null;
      overlay.viseArche = archeVise ? { to: ato, ok: ato !== null && planArche(game, ato.x, ato.y).ok } : null;
    }
    if (krakenVise && (game.gameOver || tool.kind !== 'aucun' || krakenVivant(game) === undefined)) { krakenVise = false; krakenCible = null; }
    if (cycloneVise && (game.gameOver || tool.kind !== 'aucun' || reineTempete(game) === undefined)) { cycloneVise = false; cycloneCible = null; }
    {
      const cto = cycloneVise ? (cycloneCible ?? overlay.hover) : null;
      overlay.viseCyclone = cycloneVise ? { to: cto, ok: cto !== null && planCyclone(game, cto.x, cto.y).ok } : null;
    }
    majPastilleCyclone();
    majPastilleNuee();
    {
      const kto = krakenVise ? (krakenCible ?? overlay.hover) : null;
      overlay.viseKraken = krakenVise ? { to: kto, ok: kto !== null && planKraken(game, kto.x, kto.y).ok } : null;
    }
    overlay.viseRalliement = tool.kind === 'ralliement' && !game.gameOver ? overlay.hover : null;
    {
      const rto = rucheVise ? (rucheCible ?? overlay.hover) : null;
      overlay.viseRuche = rucheVise ? { id: rucheVise, to: rto, ok: rto !== null && planVol(rucheVise, rto.x, rto.y).ok } : null;
    }
    {
      const to = pontVise ? (pontCible ?? overlay.hover) : null;
      overlay.visePont = pontVise ? { id: pontVise, to, ok: to !== null && planPont(game, pontVise, to.x, to.y).ok } : null;
    }
    if (geste && (game.gameOver || game.waves.phase === 'assaut')) geste = null;
    if (colle && game.gameOver) colle = null;
    if (colle && colle.at) {
      const ck = version + ':' + Math.floor(game.tick / 10) + ':' + colle.at.x + ',' + colle.at.y;
      if (ck !== colle.key) {
        colle.key = ck;
        try { colle.plan = planColler(game, colle.items, colle.at.x, colle.at.y); } catch { colle.plan = null; }
      }
    }
    overlay.colle = colle && colle.at && colle.plan
      ? [...colle.plan.poses.map((p) => ({ organ: p.organ, x: p.x, y: p.y, ok: true })), ...colle.plan.refus.map((p) => ({ organ: p.organ, x: p.x, y: p.y, ok: false }))]
      : null;
    // le guide attend un organe d'usine et le joueur le tient : les meilleurs emplacements, en fantômes et anneaux
    overlay.marques = null;
    // préavis de la Moissonneuse-trancheuse : les branches fragiles du réseau (sans second chemin), recalculées deux fois par seconde de jeu au plus
    if (frameNo % 15 === 7) overlay.fragiles = game.gameOver || cine.busy ? null : (() => { const f = branchesFragilesIndice(game); return f.length > 0 ? f : null; })();
    {
      const mq = marquesDuGuide(game, hud.guideId, tool, !!(geste || colle || ghost || proposal || removal));
      if (mq) {
        overlay.colle = [...(overlay.colle || []), ...mq.pts.map((p) => ({ organ: mq.organ, x: p.x, y: p.y, ok: true }))];
        overlay.marques = mq.pts;
      }
    }
    // aperçu du geste en attente : fantômes des organes (comme un plan collé) et tracés des tentacules
    overlay.gestePlans = null;
    if (geste) {
      const ap = apercuDuGeste(geste);
      if (ap.organes.length) overlay.colle = [...(overlay.colle || []), ...ap.organes];
      if (ap.traces.length) overlay.gestePlans = ap.traces;
    } else if (vueAvant) {
      // geste annulé (ou abandonné) : la vue d'avant revient
      glide(vueAvant.x, vueAvant.y, vueAvant.zoom);
      vueAvant = null;
    }
    if (removal) {
      // le retrait proposé suit l'état : comptes recalculés, effacé si la chose a disparu
      if (tool.kind !== 'retirer' || game.gameOver) { removal = null; remKey = ''; }
      else {
        const rk = version + ':' + Math.floor(game.tick / 10) + ':' + game.segments.size + ':' + game.organs.size;
        if (rk !== remKey) {
          remKey = rk;
          const nd = describeRemoval(removal.key);
          if (nd && nd.r.kind === removal.r.kind) removal = nd; else { removal = null; remKey = ''; }
        }
      }
    }
    if (curseur) curseurSync();
    const panning = !!down && down.mode === 'vue' && down.moved;
    const at = hud.open !== 'aucun' || panning || pinch ? null : mouse;
    const hover = at ? snapLine(tileAt(at.x, at.y), cam.wx(at.x), cam.wy(at.y)) : null;
    updatePreview(hover);
    {
      // glisser (depuis un bouton, tracé ou peinture) : approcher le bord de la zone libre fait défiler la vue
      const glisse = !!mouse && (btnDrag || (!!down && (down.mode === 'peinture' || (down.mode === 'trace' && down.type === 'touch'))));
      if (glisse && mouse && !pinch) {
        const v = defilementBord(mouse.x, mouse.y, freeArea());
        if (v.dx || v.dy) {
          cancelGlide();
          cam.x += (v.dx * dt) / 1000 / cam.zoom; cam.y += (v.dy * dt) / 1000 / cam.zoom;
          if (down && down.mode === 'peinture') peindre(down, mouse);
        }
      }
      // étiquette de coût près du doigt : glisser depuis un bouton (organe), ou peinture en cours
      overlay.dragLabel = null;
      if (mouse && tool.kind === 'organe' && !game.gameOver) {
        const od = ORGANS[tool.organ];
        if (btnDrag && overlay.hover && overlay.organCheck) overlay.dragLabel = { text: etiquetteGlisse(od.name, od.cost, overlay.organCheck.ok, overlay.organCheck.reason), x: mouse.x, y: mouse.y - 44, bad: !overlay.organCheck.ok };
        else if (down && down.mode === 'peinture') overlay.dragLabel = { text: down.lot.length + '/' + PEINTURE_MAX + ' : ' + etiquetteGlisse(od.name, od.cost, true), x: mouse.x, y: mouse.y - 56, bad: false };
      }
    }
    // pendant un tracé au doigt ou une proposition, l'étiquette du dessin et la barre suffisent : pas d'infobulle
    const noTip = !!proposal || !!ghost || !!removal || !!geste || !!colle || pontVise !== 0 || rucheVise !== 0 || drapeauVise !== 0 || archeVise || krakenVise || cycloneVise || (!!down && down.mode === 'trace' && down.type === 'touch') || btnDrag || (!!down && down.mode === 'peinture');
    // « Montrer » : la pastille suit, et le voile s'efface après FOCUS_MS (temps réel)
    if (overlay.focus && now > overlay.focus.until) clearFocus();
    hud.showFocus(overlay.focus ? focusInfo : '');
    // la fiche d'inspection : portée de ce qui est choisi, anneau sur la carte, contenu rafraîchi à son rythme
    const selLines = sel ? refreshSel(frameNo) : null;
    if (hover && at && !game.gameOver && noTip) hud.tip(null);
    else if (hover && at && !game.gameOver) {
      const lines = buildTip(hover, cam.wx(at.x), cam.wy(at.y));
      hud.tip(lines, at.x, at.y, !!down && down.type === 'touch');
    } else { if (!selLines) { overlay.rangeOrgan = 0; overlay.brainRange = false; overlay.rangeAt = null; } hud.tip(null); }
    // le départ choisi disparaît avec son segment
    if (overlay.origin && !overlay.originBrain && !isOrigin(overlay.origin.x, overlay.origin.y)) overlay.origin = null;
    if (tool.kind !== 'tentacule') { overlay.origin = null; overlay.originBrain = false; }
    hud.setRoots(overlay.origin ? (overlay.originBrain ? 'cerveau' : 'tentacule') : 'auto', rootCount(game), maxRoots(game), picking);
    {
      // une seule barre de confirmation pour les trois propositions : tracé, pose, retrait
      let bar: { text: string; ok: boolean; action: string; danger?: boolean; alt?: string } | null = null;
      let onOk: () => void = confirmProposal, onNo: () => void = clearProposal, onAlt: (() => void) | undefined;
      if (!game.gameOver) {
        if (colle) { bar = texteColle(colle.at ? colle.plan : null); onOk = confirmColle; onNo = clearPending; }
        else if (geste) {
          bar = texteGeste(geste); onOk = confirmGeste; onNo = clearPending;
          if (geste.genre === 'spawner' && proposal) { bar.alt = LIBELLE_POUSSER_PLUTOT; onAlt = () => { geste = null; }; }
        }
        else if (proposal && tool.kind === 'tentacule') {
          const g = gis && gis.liste.find((q) => q.x === proposal!.to.x && q.y === proposal!.to.y);
          if (g && gis) { bar = texteGisement(g, proposal.plan, game.stock.biomasse); if (gis.liste.length > 1) bar.alt = LIBELLE_AUTRE; onAlt = nextDeposit; }
          else bar = proposalText(proposal.plan, game.stock.biomasse);
        }
        else if (pontVise) { bar = barrePont(game, pontVise, pontCible); onOk = confirmPont; onNo = clearPending; }
        else if (drapeauVise) { bar = { text: gesteVerbe(true) + ' un point de la carte pour y planter le drapeau de cette couveuse.', ok: true, action: 'Annuler' }; onOk = clearPending; onNo = clearPending; }
        else if (rucheVise) { bar = game.organs.get(rucheVise)?.type === 'vessie' ? barreVessie(game, rucheVise, rucheCible) : barreRuche(game, rucheVise, rucheCible); onOk = confirmRuche; onNo = clearPending; }
        else if (archeVise) { bar = barreArche(game, archeCible); onOk = confirmArche; onNo = clearPending; }
        else if (krakenVise) { bar = barreKraken(game, krakenCible); onOk = confirmKraken; onNo = clearPending; }
        else if (cycloneVise) { bar = barreCyclone(game, cycloneCible); onOk = confirmCyclone; onNo = clearPending; }
        else if (bacVise) { bar = { text: texteVisee(bacVise), ok: true, action: 'Terminé' }; onOk = clearPending; onNo = clearPending; }
        else if (ghost && tool.kind === 'organe') { bar = poseText(ORGANS[tool.organ].name, ORGANS[tool.organ].cost, ghostCheck(ghost), game.stock); onOk = confirmGhost; onNo = clearPending; }
        else if (removal && tool.kind === 'retirer') { bar = removalText(removal.r); onOk = confirmRemoval; onNo = clearPending; }
      }
      hud.propose(bar, onOk, onNo, onAlt);
      hud.setSerie(serie);
      // « Annuler la pousse » : seulement hors proposition et hors fiche ; la fenêtre se mesure en tics de jeu (le temps arrêté la fige)
      if (undo && (game.gameOver || bar || picking)) undo = null;
      if (undo && frameNo % UNDO_REFRESH_FRAMES === 0) undoNow();
      if (undo && game.tick >= undo.until) undo = null;
      if (undoRet && (game.gameOver || game.tick >= undoRet.until)) undoRet = null;
      if (undoOrg && game.gameOver) undoOrg = null;
      if (undoOrg && frameNo % UNDO_REFRESH_FRAMES === 0) undoOrgNow();
      if (undoOrg && game.tick >= undoOrg.until) undoOrg = null;
      if (undo) hud.setUndo(!hud.ficheShown() ? { text: boutonAnnuler(undo.rendu), secs: compteARebours(Math.max(0, undo.until - game.tick) / TPS) } : null, undoPush);
      else if (undoRet) hud.setUndo(!bar && !picking && !hud.ficheShown() ? { text: boutonAnnulerRetrait(undoRet.nom), secs: compteARebours(Math.max(0, undoRet.until - game.tick) / TPS) } : null, undoRetrait);
      else if (undoOrg) hud.setUndo(!bar && !picking && !hud.ficheShown() ? { text: undoOrg.lot && undoOrg.lot.length > 1 ? boutonAnnulerLot(undoOrg.nom, undoOrg.lot.length) : boutonAnnulerOrgane(undoOrg.nom), secs: compteARebours(Math.max(0, undoOrg.until - game.tick) / TPS) } : null, undoOrgane);
      else hud.setUndo(null, undoPush);
    }
    if (frameNo % 10 === 4) tune.update(game);
    {
      // route de l'assaut : visible si le suivi d'assaut est affiché, ou pendant un assaut tant que le joueur ne l'a pas masqué
      const attack = game.waves.phase === 'assaut';
      overlay.showRoute = !game.gameOver && (hud.waveVisible() || (attack && !hud.waveHidden()));
      overlay.showWave = overlay.showRoute;
      minimap.showRoute = overlay.showRoute;
      minimap.modeCouleurs = normMode(getPref('couleurs'));
      const od = tool.kind === 'organe' ? ORGANS[tool.organ] : null;
      // (les organes greffés sur un tentacule, comme le nodule, ne se posent pas « sur la route »)
      overlay.routeHints = !!od && !!od.range && !!od.damage && od.place !== 'ligne' && !game.gameOver;
      if (frameNo % 20 === 6) {
        let peut = false;
        try { peut = game.tick >= gesteRepos && !!gesteDuGuide(game, hud.adviceId); } catch { peut = false; }
        hud.setDo(peut);
      }
      if (frameNo % 20 === 6) {
        const adv = hud.adviceId;
        if (adv && adv !== dernierConseil && !game.gameOver) sfx.play('conseil');
        dernierConseil = adv;
      }
      if (frameNo % 20 === 6) hud.setRouteHint(overlay.routeHints && renderer.routeSpots.length > 0);
    }
    sfx.setCadre(cam);
    if (frameNo % 30 === 3) { try { sfx.setBiome(biomeOf(game.planet || 1).id); } catch { /* rien */ } }
    if (frameNo % 30 === 9) {
      // météo et nuit pour l'ambiance : quelques valeurs par seconde, aucun travail à chaque image
      try {
        const wt = game.weather;
        const jn = getPref('jourNuit') !== 'non';
        if (wt !== undefined && !game.gameOver) {
          const m = forceMeteo(game.tick, wt, METEO[wt.kind].duree, METEO_WARN);
          sfx.setEtat(wt.kind, m.force, nuitSon(), jn);
          const cle = wt.kind + ':' + wt.next;
          if (m.avant > 0 && cle !== annonceCle) { annonceCle = cle; sfx.annonceMeteo(wt.kind); }
        } else {
          sfx.setEtat(undefined, 0, game.gameOver ? 0 : nuitSon(), jn);
        }
      } catch { /* rien */ }
    }
    if (frameNo % 10 === 7) {
      // voix des bibittes : décompte de ce qui est à l'écran, cris d'éclosion, rugissements (quelques fois par seconde)
      try {
        const cadre = { x0: cam.wx(0) - 1, x1: cam.wx(cam.w) + 1, y0: cam.wy(0) - 1, y1: cam.wy(cam.h) + 1 };
        voixBibittes.mettreAJour(sfx, game.creatures, cadre, performance.now());
        // escadrille : bourdonnement aigu d'une libellule irisée à l'écran (une voix à la fois), conseil au premier scarabée ou à la première libellule
        if (game.creatures.size > 0) {
          let bx = 0, vu = false, nouveau = false;
          for (const c of game.creatures.values()) {
            if (c.type !== 'irisee' && c.type !== 'scarabee') continue;
            nouveau = true;
            if (c.type === 'irisee' && !vu && c.x >= cadre.x0 && c.x <= cadre.x1 && c.y >= cadre.y0 && c.y <= cadre.y1) { vu = true; bx = cam.sx(c.x); }
          }
          if (vu) sfx.play('libelluleBourdon', 0.6, Math.max(-1, Math.min(1, (bx / Math.max(1, cam.w)) * 2 - 1)));
          if (nouveau && !game.gameOver) adviseOnce('conseil-escadrille', conseilEscadrille());
        }
        // un volant humain paraît et rien ne touche l'air : le conseil du lance-ciel (une fois)
        if (game.humans.size > 0 && !game.gameOver) { const cv = conseilVolantHumain(game); if (cv !== null) adviseOnce('conseil-lanceciel', cv); }
        // brouilleur à l'écran : grésillement discret de l'antenne, placé là où elle se trouve (une voix à la fois, voir GAP)
        if (game.humans.size > 0) for (const bz of zonesBrouillage(game.humans.values())) {
          if (bz.x < cadre.x0 - 6 || bz.x > cadre.x1 + 6 || bz.y < cadre.y0 - 6 || bz.y > cadre.y1 + 6) continue;
          sfx.playMonde('brouille', bz.x, bz.y);
          break;
        }
        // Arche volante à l'écran : battement d'ailes grave et lent, plus fort au centre (une fois par battement, voir GAP)
        if (game.arche !== undefined && game.arche.z > 0) {
          const sxv = cam.sx(game.arche.x), syv = cam.sy(game.arche.y);
          if (sxv > -200 && sxv < cam.w + 200 && syv > -240 && syv < cam.h + 120) {
            const mid = 1 - Math.min(1, Math.abs(sxv / Math.max(1, cam.w) - 0.5) * 1.4);
            sfx.play('archeAiles', 0.3 + 0.6 * mid, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          }
        }
        // ruches flottantes à l'écran : bourdonnement doux, plus fort au centre, placé à gauche ou à droite selon sa position
        if (game.organs.size > 0) for (const r of ruchesEnVol(game)) {
          const sxv = cam.sx(r.x), syv = cam.sy(r.y);
          if (sxv < -40 || sxv > cam.w + 40 || syv < -60 || syv > cam.h + 40) continue;
          const mid = 1 - Math.min(1, Math.abs(sxv / Math.max(1, cam.w) - 0.5) * 1.6);
          sfx.play('ruche', 0.35 + 0.5 * mid, Math.max(-1, Math.min(1, (sxv / Math.max(1, cam.w)) * 2 - 1)));
          break;
        }
      } catch { /* rien */ }
    }
    if (frameNo % 30 === 3) sfx.setStade(game.evo.stage);
    if (frameNo % 30 === 5) {
      // couches spéciales de la musique : style visuel (lecture seule), mégas vivantes, Pluie de météores
      sfx.setStyleMusique(normStyle(getPref('style')));
      const types: string[] = [];
      if (!game.gameOver) for (const c of game.creatures.values()) if (c.hp > 0) types.push(c.type);
      sfx.setMegas(types);
      // variation nocturne : lecture seule de l'état (estNuit compte l'éclipse), noctules vivantes de la colonie
      let noctules = 0;
      if (!game.gameOver) for (const c of game.creatures.values()) if (c.hp > 0 && c.type === 'noctule') noctules++;
      sfx.setNocturne(!game.gameOver && estNuit(game), noctules, !game.gameOver && game.eclipse !== undefined && eclipseEnCours(game));
      const pl = game.meteores?.cur;
      sfx.setMeteores(game.gameOver || pl === undefined ? null : pl.phase, pl === undefined ? 0 : Math.max(0, (pl.startAt - game.tick) / TPS));
    }
    // stade 4 : un grand lac touche la colonie, l'Abysse peut couver le Kraken (vérifié de temps en temps, jusqu'au conseil)
    if (frameNo % 300 === 7 && game.evo.stage >= 4 && !game.gameOver && (lacJeu !== game || Math.abs(game.tapis.size - lacTapisVu) >= 25) && !uiState(game).done.includes('conseil-kraken')) {
      // balayage coûteux (jusqu'à 600 recherches de lac) : refait seulement quand le réseau a vraiment grandi, ou changé de partie
      lacTapisVu = game.tapis.size; lacJeu = game;
      if (grandLacRelie(game) !== null) adviseOnce('conseil-kraken', conseilKraken());
    }
    if (frameNo % 30 === 4) {
      // un boss en jeu (aussi après un chargement de sauvegarde) ; la chute passe par l'événement bossTombe
      let boss = false, zep = false;
      if (!game.gameOver) for (const h of game.humans.values()) if (h.hp > 0 && HUMANS[h.type].boss === true) { boss = true; if (h.type === 'zeppelin') zep = true; }
      let scie: number | null = null;
      if (boss) for (const h of game.humans.values()) if (h.hp > 0 && h.type === 'moissonneuse' && h.cd3 !== 2) { const d = Math.hypot(h.x - cam.x, h.y - cam.y); if (scie === null || d < scie) scie = d; }
      // la scie ronfle de loin, plus fort à l'approche
      if (scie !== null && scie < 70) sfx.play('moissonScie', Math.max(0.25, 1 - scie / 70));
      let phare: number | null = null;
      if (boss) for (const h of game.humans.values()) if (h.hp > 0 && h.type === 'phare' && h.cd3 === 0 && (h.nac === undefined || h.nac[0] > 0)) { const d = Math.hypot(h.x - cam.x, h.y - cam.y); if (phare === null || d < phare) phare = d; }
      // le projecteur de la Tour-phare ronronne tant que son faisceau est allumé, plus fort à l'approche
      if (phare !== null && phare < 70) sfx.play('phareBourdon', Math.max(0.25, 1 - phare / 70));
      let gyro: number | null = null;
      if (boss) for (const h of game.humans.values()) if (h.hp > 0 && h.type === 'gyrodyne') { const d = Math.hypot(h.x - cam.x, h.y - cam.y); if (gyro === null || d < gyro) gyro = d; }
      // le battement des rotors s'entend de loin, plus fort à l'approche
      if (gyro !== null && gyro < 80) sfx.play('gyroRotor', Math.max(0.25, 1 - gyro / 80));
      sfx.setBoss(boss, zep || gyro !== null ? 'zeppelin' : 'marche');
      // moteurs du Zeppelin : ils ronflent de plus en plus fort à son approche
      let dz: number | null = null;
      if (zep) for (const h of game.humans.values()) if (h.hp > 0 && h.type === 'zeppelin') { const d = Math.hypot(h.x - cam.x, h.y - cam.y); if (dz === null || d < dz) dz = d; }
      sfx.setZeppelin(dz);
    }
    if (frameNo % 30 === 3) sfx.setAssaut(!game.gameOver && game.waves.phase === 'assaut');
    if (frameNo % 30 === 3) sfx.setTension(game.gameOver ? 0 : game.waves.phase === 'assaut' ? 1 : game.waves.timer < 20 * TPS ? 0.35 : 0);
    if (frameNo % 30 === 2) refreshInsets();

    if (frameNo % 15 === 4 && !cine.busy) { try { pomperBulles(); } catch (e) { console.error(e); } }

    // bestiaire : ce qui apparaît à l'écran entre au registre de la carrière (une écriture seulement si c'est nouveau)
    if (frameNo % 30 === 11 && !game.gameOver && !cine.busy) {
      try {
        const vu = observerRencontres(game, { x0: cam.wx(0), y0: cam.wy(0), x1: cam.wx(cam.w), y1: cam.wy(cam.h) });
        if (vu.length) window.dispatchEvent(new Event('voracine-bestiaire'));
      } catch (e) { console.error(e); }
    }

    // assaut traversé interface repliée : noté dans la mémoire de l'interface de la partie (ignorée par la simulation)
    if (frameNo % 6 === 1 && !cine.busy) {
      // partie perdue, rechargée, importée ou remontée dans le temps : le suivi repart de zéro
      if (game.gameOver || game.bac !== undefined || game.tick < suiviReplieTick || game.tick - suiviReplieTick > 4 * TPS) { suiviReplie.phase = null; suiviReplie.replie = false; }
      suiviReplieTick = game.tick;
    }
    if (frameNo % 6 === 1 && !game.gameOver && !cine.busy && game.bac === undefined) {
      if (suivreAssautReplie(suiviReplie, game.waves.phase, hud.estReplie(), false)) {
        const ui = (game.ui ??= {});
        ui.assautsReplie = (typeof ui.assautsReplie === 'number' ? ui.assautsReplie : 0) + 1;
      }
    }

    // hauts faits : une vérification par seconde de jeu, jamais pendant une cinématique ni après la défaite
    if (!game.gameOver && !cine.busy && Math.abs(game.tick - hautsFaitsTick) >= TPS) {
      hautsFaitsTick = game.tick;
      try {
        const neufs = verifier(game, hautsFaits);
        if (neufs.length && hautsFaitsMuets) ecrireMemoire(hautsFaits);
        else if (neufs.length) {
          ecrireMemoire(hautsFaits);
          suiviRecap.hautsFaits(releveRecap(), neufs.map((hf) => hf.nom));
          // un seul message, toujours visible (niveau critique : différé au téléphone si un bandeau occupe l'écran), même si plusieurs tombent d'un coup
          const titre = neufs.length === 1 ? 'Haut fait : ' + neufs[0].nom + '.' : neufs.length + ' hauts faits : ' + neufs.map((hf) => hf.nom).join(', ') + '.';
          const detail = neufs.map((hf) => hf.nom + ' : ' + hf.description).join(' ');
          hud.toast(titre, 'good', undefined, 'haut-fait', true, 'critique', 'Haut fait. ' + detail);
          sfx.play('gain');
        }
      } catch (e) { console.error(e); }
    }

    const w = game.waves;
    overlay.waveLabel = w.phase === 'assaut' ? 'Assaut ' + w.number + ' en cours' : 'Assaut ' + w.number + ' dans ' + fmtTime(w.timer / TPS);

    try {
      const d0 = performance.now();
      juice.observe(game, cam, now / 1000, speed);
      juice.update(dt / 1000);
      // la secousse décale la caméra le temps du dessin seulement : la vraie position est toujours rétablie
      const cx0 = cam.x, cy0 = cam.y;
      cam.x = cx0 + juice.ox / cam.zoom; cam.y = cy0 + juice.oy / cam.zoom;
      try {
        renderer.enPause = !running;
        renderer.draw(game, cam, session.actif ? overlayPropre() : overlay, now / 1000);
        juice.draw(jg, cam, renderer.canvas.width / cam.w, now / 1000, renderer.lowDetail);
        ciel.eclActif = renderer.eclActif;
        ciel.draw(jg, cam, renderer.canvas.width / cam.w, now / 1000, game);
        ambCiel.dessiner(cam, now / 1000, game, ciel.cycleForce);
      } finally { cam.x = cx0; cam.y = cy0; }
      if (session.actif) chaleurApercu();
      if (frameNo % 12 === 1 && minimap.canvas.offsetParent !== null) { minimap.draw(game, cam); drawMinimapSites(minimap.canvas, game, minimap.radius, minimap.size); } // carte cachée (compacte, Effets) : rien à peindre
      if (frameNo % 6 === 1) { majVoileMeteo(); hud.update(game, speed, tool, eff); if (game.bac === undefined && bacPanel.ouvert) bacPanel.fermer(); bacPanel.maj(game, speed || lastSpeed || 1); }
      const d1 = performance.now();
      perf.draw += d1 - d0; perf.draws++;
      perf.frame += d1 - now; perf.frames++;
    } catch (e) {
      console.error(e);
      hud.setError('Erreur d’affichage : ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  // rechargement à chaud de la page publiée : hors de ce cadre, window.claude n'existe pas
  const hot = window.claude?.hot;
  try {
    hot?.snapshot?.(() => {
      let save: string | undefined;
      try { if (game && !fatal && !game.gameOver) save = serialize(game); } catch { save = undefined; }
      return { save, speed };
    });
  } catch { /* rien */ }
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});

  window.__voracine = {
    get proposal() { return proposal; },
    get overlay() { return overlay; },
    get state() { return game; },
    get cam() { return cam; },
    get tool() { return tool; },
    perf,
    renderer,
    juice,
    cine,
    carte,
    recap: recapUi,
    get speed() { return speed; },
    get quality() { return qualitySettings(getPref('qualite'), qIndex).resolution; },
    setSpeed,
    newGame: (seed?: number) => newGame(seed),
    newBac: (planete: number, stade: number, seed?: number) => newBac(planete, stade, seed),
  };

  requestAnimationFrame(frame);

  // sauvegarde quand la page se cache
  let autoPaused = false;
  // pagehide suit presque toujours visibilitychange : pas de seconde écriture de 150 Ko à quelques ms de la première
  window.addEventListener('pagehide', () => { if (performance.now() - lastWrite > 1500) writeSave(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      dropGestures();
      writeSave();
      // en arrière-plan : pause, et silence
      if (game && speed > 0 && !game.gameOver) { autoPaused = true; setSpeed(0); }
      sfx.setSuspended(true);
    } else {
      sfx.setSuspended(false);
      if (autoPaused) { autoPaused = false; if (speed === 0) setSpeed(lastSpeed || 1); }
    }
  });
}
