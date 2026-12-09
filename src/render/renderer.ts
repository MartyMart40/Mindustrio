/**
 * Rendu du monde sur le canvas principal. Lecture seule de l'état.
 */
import { ANIMALS, ARBRE, BOSS, BRAIN, CREATURES, CREATURE_RULES, FUSEE, HUMANS, ITEMS, ITEM_ORDER, METEO, METEO_WARN, ORGANS, TENTACLE, biomeOf } from '../content/content';
import { avecEclipse, forceMeteo, teinteCycle } from './cielMath';
import { forceEclipse } from '../sim/eclipse';
import type { TeinteCycle } from './cielMath';
import { CHUNK, NodeKind, Terrain, tkey, tkeyX, tkeyY } from '../sim/types';
import type { CmdResult, Creature, CreatureId, Fx, GameState, HumanId, GrowthPlan, Human, ItemId, Organ, OrganId, Pt, Segment } from '../sim/types';
import { brainR, lashRange, organSector } from './brain';
import { assaultRoute, routeVersion } from '../sim/path';
import { Camera } from './camera';
import { ChunkCache, hash2 } from './terrain';
import { SegIndex, segChunkKey } from './segindex';
import { dessinerPontAerien, dessinerVisee } from './pontAerien';
import type { VisePont } from './pontAerien';
import { DecorCache, addTrees, decorStep, fillTrees } from './decor';
import { Ambiance, ZOOM_AMBIANCE, forceVent } from './ambiance';
import { dessinerOmbresNuages } from './ombresNuages';
import type { OptsOmbres } from './ombresNuages';
import { NB_VEINES, echelleBourgeon, niveauBourgeon, opaciteBourgeon, rebondEnCours, rebondFin, sortieVeine, veine } from './bourgeon';
import type { Veine } from './bourgeon';
import type { ReglagesAmbiance } from './ambiance';
import { Eau, ZOOM_EAU } from './eau';
import type { ReglagesEau } from './eau';
import { OrganSprites, SHADOW } from './sprites';
import { PetitsLutins } from './petitsLutins';
import { dessinerYeux } from './evolutionCerveau';
import { CacheCerveau, stadeStable } from './cerveauCache';
import type { EvolutionCerveau } from './evolutionVisuelle';
import { STADE_YEUX, accentGenes, cerveauFige, evolutionCerveau, palierBlessureOrgane, palierMaturite, qualiteEvo, varianteOrgane, varianteVide } from './evolutionVisuelle';
import { cadenceCerveau, formeCerveau, fractionVie, stadeAffiche, stadeValide } from './cerveau';
import { dessinerParureArriere, dessinerParureAvant } from './cerveauDessin';
import { formeCourante, motifCourant, normForme, normMotif, setCosmetiques } from './cosmetiques';
import { dessinerMotifTentacule, dessinerPointsBio, tracerPointsBio } from './motifsTentacules';
import { viderFormesCerveau } from './cerveauFormes';
import { lireMemoire } from '../ui/hautsFaits';
import { PAS_CAP, PAS_CAP_BASSE, Pas } from './pas';
import {
  Animations, actionsAnimees, avancementChute, avancerHorloge, avancerPhase, boucheHumain, cadenceVol, courbeEclair, courbeMorsure, courbeRecul,
  echelleChute, fouleeHumain, imageHumain, marcheAnimee, niveauAnimation, opaciteChute, recroquevillement, reculHumain, rotationChute,
  tempsImage, vitesseLissee,
} from './animations';
import type { NiveauAnim } from './animations';
import { etirable, facteursEtirement, negligeable } from './etirement';
import type { Etirement } from './etirement';
import { ChampFoulee } from './herbeFoulee';
import { alerteBombes, embrasementChute, faisceauZeppelin, ombreChute, parachute, surcoucheZeppelin, ZEP_L, ZEP_W, capChute } from './zeppelinDessin';
import { surcoucheRouleau } from './rouleauDessin';
import { sousMoissonneuse, surcoucheMoissonneuse } from './moissonneuseDessin';
import { ombrePhare, organesEclaires, souPhare, surcouchePhare } from './phareDessin';
import { souPompe, surcouchePompe } from './pompeDessin';
import { souRegie, surcoucheRegie } from './regieDessin';
import { marquesBossDansVue } from './marquesBoss';
import { marquesPortiqueDansVue, souPortique, surcouchePortique } from './portiqueDessin';
import { souExcavatrice, surcoucheExcavatrice } from './excavatriceDessin';
import { sousGyrodyne, surcoucheGyrodyne, GYRO_ROTOR } from './gyrodyneDessin';
import { posChute } from '../sim/zeppelin';
import { phareAllume, phareExposee, phareLanterneVive } from '../sim/phare';
import { VARIANTE_NEUTRE, couleurDouille, couleurVariante, courbeTouche, avanceDouille, opaciteDouille, echellePoussiere, reagitAuxCoups, reculTouche, suspensionCamion, varianteHumain } from './humainsVie';
import type { Suspension } from './humainsVie';
import { HumanSprites, estBoss, balancementMarche, contourLointain, poseMarche, phaseHumain, rayonHalo, rayonHumain, rayonLointain, reperDanger, reperDangerMemo } from './humains';
import { LutinsTournes } from './lutinsTournes';
import type { ReperDanger } from './humains';
import { HaloAssaut } from './haloAssaut';
import { SilhouettesLoin } from './silhouettesLoin';
import { couleurAmi, couleurEnnemi, couleurMatiere, couleurVenin, eclaircir, normMode, paletteCouleurs } from './couleurs';
import type { PaletteCouleurs } from './couleurs';
import { getPref } from '../ui/confort';
import { echelleCanvasCourante } from '../ui/texte';
import { canAfford } from '../sim/stock';
import { FOCUS_RING_MIN_PX, FOCUS_VEIL, problemOf } from '../ui/trouver';
import { placerEtiquettes, type Etiquette } from './etiquettes';
import { LABEL_PX, PLAN_MIN_PX, PLAN_W } from '../ui/pousse';
import { drawSiteArrow, drawSites } from './sites';
import { Forts, PROJECTEURS } from './forts';
import { capProjecteur, genreFort } from './fortsMath';
import { Eclairage } from './eclairage';
import { normStyle, paramsStyle, styleCourant } from './style';
import { dessinerBalise, dessinerOndes, dessinerSigne } from './brouillage';
import type { OptionsBrouillage } from './brouillage';
import { estBrouille, rayonBrouillage, zonesBrouillage } from '../sim/brouilleur';
import type { Style } from './style';
import { eclairageActif, forceEclair, niveauEclairage, reglagesEclairage } from './eclairageMath';
import type { ReglagesEclairage } from './eclairageMath';
import { dessinerMeduses } from './meduse';
import { dessinerArche, dessinerViseeArche, hauteurArche } from './arche';
import type { ViseArche } from './arche';
import { filamentsActifs, phaseSoin } from '../sim/meduseCeleste';
import { estEblouie } from '../sim/noctule';
import { dessinerFanal } from './fanalDessin';
import { FANAL } from '../content/content';
import { drawFusee, intensiteFusee, posEclat } from './fuseeDessin';
import { fuseeAllumee, hauteurFusee, positionFusee } from '../sim/fusee';
import { dessinerRuches, dessinerViseeRuche, hauteurEnvol } from './ruche';
import type { ViseRuche } from './ruche';
import { dessinerVessies, hauteurVessie } from './vessie';
import { hatchOf } from '../sim/orders';
import { dessinerRalliement, dessinerDrapeauPropre } from './drapeau';
import type { OptionsDrapeau } from './drapeau';
import { ARBRE_DIM, drawArbreLoin, drawArbreMonde, drawArbreRuine } from './arbre';
import { dessinerOuvrieres } from './ouvrieres';
import { RenduConvoi, cibleRepere, convoiVisible, couleurTrajet } from './convoi';
import { Lave, varianteLave, ZOOM_LAVE } from './lave';
import { ageEclat, dessinerVolcan, positionBombe, progresChuteBombe, progresOmbreBombe } from './volcan';
import { fumerollesDuMorceau } from '../sim/world';
import { etatFumerolle } from '../sim/volcan';
import { dessinerToxique, viderBrume } from './toxique';
import { dessinerCristal } from './cristal';
import { Lichens } from './lichens';
import { ageFlash, couleurFragment, dessinerMeteores, fragmentLePlusProche, opaciteFragment, pluieVisible, positionMeteore, progresChute } from './meteores';
import type { CfgForts } from './forts';
import { DUREE_DURCISSEMENT, alphaAssombri, alphaVert, entaillesVisibles, largeurTentacule, styleTentacule, type StyleTentacule } from './tentacules';
import { amplitudeOrgane, echelleRespiration, frontRetour, phaseOrgane, pulsRetourAlpha, respire, vitesseRespiration } from './vie';
import { OUTLINE, drawAnimal, drawCreature, drawMarquesBibitte, ombreEscadrille, rayonCreature, drawHuman, drawNode, drawOrgan, aCorpsFige, drawOrganFixe, drawOrganAnime } from './shapes';
import { AnglesLanceCiel, dessinerLance, kickLanceCiel } from './lanceCielDessin';
import { FERME, LutinsEscadrille, VOL_ARME, VOL_VIDE, drawBombe, drawFlaque, drawMarque, estEscadrille } from './escadrille';
import { purgerLutinsSerpent, rayonAnneauLointain } from './serpentDessin';
import { dessinerTempetes, dessinerViseeCyclone, flashTempete, purgerLutinsTempete } from './tempeteDessin';
import type { OptsTempete, ViseCyclone } from './tempeteDessin';
import { genreEclair, tempeteFragile } from '../sim/tempete';
import { nueeAspect } from '../sim/nueemere';
import { KRAKEN_R, dessinerKrakenCorps, dessinerKrakenTentacules, dessinerViseeKraken } from './krakenDessin';
import type { CtxKraken, ViseKraken } from './krakenDessin';
import type { EtatCreature } from './shapes';
import { serpentAlt, serpentAnneaux } from '../sim/serpent';
import { normTeinte, setTeinte, apparenceCourante, teinter as tc, teinterRgba as ra, teinterEtre as te } from './teintes';
import { Traces, reglagesTraces } from './traces';
import type { ResolveurCouleurs } from './tracesDessin';

const TAU = Math.PI * 2;
/** Humains visibles à partir desquels l'écran est une foule : on y saute les détails qu'on ne distingue plus (poussière des petites machines). */
const FOULE_HUMAINS = 60;
/** à partir de ce nombre d'humains visibles, les lutins sont posés pré-tournés par paliers de 22,5 degrés (voir lutinsTournes.ts) */
const FOULE_LUTINS_TOURNES = 120;

export interface Overlay {
  /** tuile survolée, ou null */
  hover: Pt | null;
  /** aperçu d'un tracé de tentacule */
  plan: GrowthPlan | null;
  planFrom: Pt | null;
  /** cible visée par l'aperçu (sert quand le tracé est vide), ou null */
  planTo: Pt | null;
  /** texte court posé près du bout du tracé (« 12 tuiles, 24 »), vide si aucun */
  planLabel: string;
  /** vrai pour une proposition posée, faux pour un survol à la souris ou un glissé en cours */
  planFixed: boolean;
  /** position écran du doigt pendant un tracé maintenu : l'étiquette se place au-dessus, ou null */
  planFinger: { x: number; y: number } | null;
  /** étiquette posée près du doigt pendant un glisser depuis un bouton ou une peinture en série (position écran), ou null */
  dragLabel: { text: string; x: number; y: number; bad: boolean } | null;
  /** aperçu de pose d'un organe */
  organ: OrganId | null;
  /** fantôme posé de l'organe en main (au doigt) : dessiné comme le survol, avec un anneau qui respire */
  ghost: Pt | null;
  /** plan en train d'être collé : un fantôme par organe, vert si l'emplacement est valide, rouge sinon */
  colle: { organ: OrganId; x: number; y: number; ok: boolean }[] | null;
  /** emplacements que le guide propose pour l'organe en main : anneaux qui pulsent (fixes en effets réduits), ou null */
  marques?: Pt[] | null;
  /** préavis de la Moissonneuse-trancheuse : branches fragiles du réseau (sans second chemin), marquées d'un losange orange qui pulse, ou null */
  fragiles?: Pt[] | null;
  /** tentacules d'un geste « Fais-le » en attente de confirmation : tracés dessinés comme une proposition de pousse, ou null */
  gestePlans: { plan: GrowthPlan; from: Pt; to: Pt }[] | null;
  /** tuile à surligner en rouge pour un retrait proposé qui n'est ni un organe ni un tentacule (cicatrice) */
  removeAt: Pt | null;
  organCheck: CmdResult | null;
  /** surbrillance de retrait */
  removeKeys: number[] | null;
  removeOrgan: number;
  /** portée à montrer pour un organe survolé (id) */
  rangeOrgan: number;
  /** « Montrer » : types d'organes à faire ressortir sous un voile sombre, jusqu'à `until` (ms), ou null */
  focus: { types: ReadonlySet<string>; until: number } | null;
  /** ce que la fiche d'inspection montre : anneau clair fixe à quatre coins (centre en tuiles, rayon), ou null */
  selected: { x: number; y: number; r: number } | null;
  /** interpolation des unités : positions avant le dernier tic et fraction 0..1 */
  prevX: { get(id: number): number | undefined };
  prevY: { get(id: number): number | undefined };
  alpha: number;
  /** affiche la flèche de direction de l'assaut */
  waveLabel: string;
  /** origine choisie au doigt pour le prochain tracé, ou null */
  origin: Pt | null;
  /** vrai si le départ choisi est le cerveau lui-même */
  originBrain: boolean;
  /** montre la portée du fouet du cerveau */
  brainRange: boolean;
  /** cible de l'objectif courant : halo sur la carte, flèche au bord quand elle est hors de la vue */
  goal: Pt | null;
  /** dernière attaque hors écran (tentacule coupé) : flèche rouge au bord */
  alertAt: { x: number; y: number; until: number } | null;
  /** point de départ armé par un appui maintenu au doigt */
  armed: Pt | null;
  /** cercle de portée libre (bastion, forteresse, avant-poste inspecté), ou null */
  rangeAt: { x: number; y: number; r: number } | null;
  /** hauteur prise par l'interface en haut et en bas (pixels) */
  safeTop: number;
  safeBottom: number;
  /** affiche la route de l'assaut annoncé, et les zones conseillées pour poser une défense */
  showRoute: boolean;
  routeHints: boolean;
  /** montre le repère de l'assaut annoncé au bord de l'écran */
  showWave: boolean;
  /** zone libre de l'écran (pixels) : ni bandeau, ni pastilles, ni colonne de boutons, ni barre du bas */
  free: { l: number; t: number; r: number; b: number } | null;
  /** bloc des pastilles en haut à gauche (largeur, bas) et hauteur de la colonne de boutons en bas à droite */
  sideW: number;
  sideBottom: number;
  cornerH: number;
  /** masque les repères des bastions et de la forteresse au bord de l'écran (premières minutes : ils distraient) */
  hideTargets?: boolean;
  /** Pont aérien : visée en cours (portée, tracé proposé), ou null */
  visePont?: VisePont | null;
  /** Ruche flottante : visée en cours (trajectoire vers la tuile survolée), ou null */
  viseRuche?: ViseRuche | null;
  /** outil Ralliement en main : la tuile survolée, où le drapeau serait posé */
  viseRalliement?: Pt | null;
  /** couveuse sélectionnée (id) : son drapeau propre lui est relié par un trait */
  organeSel?: number;
  /** pose du drapeau propre d'une couveuse : l'organe et la tuile survolée */
  viseDrapeau?: { id: number; to: Pt | null } | null;
  /** Arche volante : visée en cours (trajectoire vers la tuile survolée), ou null */
  viseArche?: ViseArche | null;
  /** Kraken des lacs : visée en cours (trajectoire vers la tuile d'eau survolée), ou null */
  viseKraken?: ViseKraken | null;
  /** visée du Cyclone de la Reine des tempêtes (couloir balayé depuis elle) */
  viseCyclone?: ViseCyclone | null;
}

interface Lab extends Etiquette { kind: number; text: string; col: string; bad: boolean }
interface Stain { x: number; y: number; t: number; humain: boolean; big: boolean }
const STAIN_LIFE = 9;

/** épaisseur minimale, en pixels, de l'anneau de la chose choisie dans la fiche */
const SELECT_RING_PX = 2;

const SEG_W = [0, 0.27, 0.39, 0.52];
const SEG_COL = ['', '#8d3b7c', '#a8407f', '#c2457f'];
/** pixels par tuile du cache des tentacules */
const SEG_TP = 24;

/**
 * Couleur de catégorie des organes en vue lointaine (mêmes familles que la barre d'outils :
 * récolte, digestion, défense, attaque ; un organe absent de la table compte comme récolte).
 */
/** rayon du socle de catégorie sous un organe (tuiles), son opacité, et l'épaisseur minimale de son bord (pixels) */
const BASE_R = 0.47;
const BASE_ALPHA = 0.3;
const BASE_EDGE_PX = 1.5;
/** sous ce zoom, les organes deviennent des pastilles ; un peu plus tôt au doigt, où le dessin de 12 px se lit mal */
const FAR_ZOOM = 11;
const FAR_ZOOM_TOUCH = 13;
/** marqueur de problème : côté minimal en pixels, et nombre maximal dessiné par image */
const PROBLEM_MIN_PX = 14;
const PROBLEM_MAX = 60;
/** la liste des organes à problème se refait toutes les N images, sur une vue élargie de N tuiles */
const PROBLEM_REFRESH = 8;
const PROBLEM_MARGIN = 6;
const CAT_COL = { recolte: '#9be564', digestion: '#ffb347', defense: '#45dcd0', attaque: '#c77dff' };
const ORGAN_CAT: Record<string, string> = {
  nodule: CAT_COL.recolte, mycelium: CAT_COL.recolte, spawner: CAT_COL.recolte, vortex: CAT_COL.recolte, pont: CAT_COL.recolte, poche: CAT_COL.digestion,
  digesteur: CAT_COL.digestion, glande: CAT_COL.digestion,
  epine: CAT_COL.defense, paroi: CAT_COL.defense, cracheur: CAT_COL.defense, aiguillon: CAT_COL.defense, lanceciel: CAT_COL.defense, meduse: CAT_COL.defense, ouvrieres: CAT_COL.defense, nid: CAT_COL.defense,
  couveuse: CAT_COL.attaque, matrice: CAT_COL.attaque, bombarde: CAT_COL.attaque, ruche: CAT_COL.attaque, perchoir: CAT_COL.attaque, fanal: CAT_COL.defense, terrier: CAT_COL.attaque, cocon_royal: CAT_COL.attaque, aerodrome: CAT_COL.attaque, ruchevol: CAT_COL.attaque, vessie: CAT_COL.defense,
};
/** onde du réseau : vitesse (tuiles par seconde) et épaisseur de la fenêtre (tuiles de réseau) */
const PULSE_SPEED = 9;
const PULSE_W = 2.6;
/** durée de l'éclat du noyau du cerveau à l'arrivée de matière, et du gonflement d'un segment neuf */
const FLASH_T = 0.15;
const SWELL_T = 0.3;

const satCache = new Map<string, string>();
/** Variante plus saturée d'une couleur #rrggbb (paquets en gros plan), gardée en mémoire. */
function satColor(hex: string): string {
  let out = satCache.get(hex);
  if (out) return out;
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  const m = (r + gg + b) / 3;
  // on écarte chaque composante de la moyenne : même clarté, teinte plus franche
  const k = 1.45;
  const c = (v: number): string => Math.max(0, Math.min(255, Math.round(m + (v - m) * k))).toString(16).padStart(2, '0');
  out = '#' + c(r) + c(gg) + c(b);
  satCache.set(hex, out);
  return out;
}

/** Durée en tics du crachat d'une cracheuse (combat.ts) : sert à le distinguer de l'éclaboussure d'un organe. */
const CRACHAT_TTL = 8;

/** marge (pixels réels) de la couche des tentacules en Haute qualité */
const SEGS_MARGE = 128;
const segCle = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);

/** Vue éloignée : taille minimale à l'écran (pixels de rayon) des bibittes, des noctules (demi-envergure) et des humains, pour rester visibles au plus petit zoom. */
const PX_MIN_LOIN_BIBITTE = 3.4;
const PX_MIN_LOIN_NOCTULE = 5.2;
const PX_MIN_LOIN_HUMAIN = 4;
/** Silhouette éloignée d'une noctule éveillée : ailes déployées, deux oreilles (x vers l'est, y vers le sud, demi-envergure 1). */
const CONTOUR_NOCTULE: readonly number[] = [0, -0.5, 0.2, -0.9, 0.38, -0.45, 1, -0.7, 0.8, 0, 1, 0.4, 0.45, 0.2, 0.2, 0.65, 0, 0.4, -0.2, 0.65, -0.45, 0.2, -1, 0.4, -0.8, 0, -1, -0.7, -0.38, -0.45, -0.2, -0.9];

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly chunks = new ChunkCache();
  /** couches à sauter, pour les mesures de performance (vide en jeu) */
  readonly skip = new Set<string>();
  private g: CanvasRenderingContext2D;
  private dpr = 1;
  private fxMax = new WeakMap<Fx, number>();
  private facing = new Map<number, number>();
  private zoomNow = 22;
  /** index des segments par morceau, enfant principal, signatures (voir SegIndex) */
  private segIdx = new SegIndex();
  /** décor composé par morceau : terrain, tapis, arbres (voir DecorCache) */
  private decor = new DecorCache();
  /** détails animés du sol par biome (lucioles, herbes, bulles...) : rendu seulement */
  private ambiance = new Ambiance();
  /** lichens du Massif qui ondulent au vent (voir lichens.ts) ; cuits dans le sol, immobiles, en Basse et Effets réduits */
  private lichens = new Lichens();
  private teinteLichen = [0, 0, 0];
  /** herbe couchée au passage des unités (voir herbeFoulee.ts) */
  private foulee = new ChampFoulee();
  /** étirement et tassement des bibittes de l'image en cours (objet réutilisé, voir etirement.ts) */
  private etir: Etirement = { along: 1, across: 1 };
  /**
   * Marque dans le champ de foulées les unités au sol visibles (créatures et humains, plafonné) : l'herbe se couche
   * sur leur passage, puis se redresse. Rien en qualité Basse, en Effets réduits ou sans animation d'ambiance.
   */
  private marquerHerbe(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const F = this.foulee;
    F.debut(time);
    if (this.qualPref === 'basse' || this.calm || this.reduced || !this.ambiance.reglages.anim) return;
    for (const c of state.creatures.values()) {
      if (c.x < x0 - 1 || c.x > x1 + 1 || c.y < y0 - 1 || c.y > y1 + 1) continue;
      const cd = CREATURES[c.type];
      if (cd.flying === true || c.burrow === true || c.sp !== undefined || c.kr !== undefined) continue;
      if (!F.marquer(c.x, c.y, rayonCreature(c.type), time)) return;
    }
    for (const h of state.humans.values()) {
      if (h.x < x0 - 1 || h.x > x1 + 1 || h.y < y0 - 1 || h.y > y1 + 1) continue;
      if (HUMANS[h.type].flying === true) continue;
      if (!F.marquer(h.x, h.y, rayonHumain(h.type), time)) return;
    }
  }
  setAmbiance(r: ReglagesAmbiance): void { this.ambiance.reglages = r; }
  /** eau et herbe vivantes (voir eau.ts) : un changement de qualité refait aussi les textures du sol */
  private eau = new Eau();
  /** volcan : calque animé de la lave (voir lave.ts) et lumières de nuit des coulées */
  private lave = new Lave();
  private volcan = false;
  /** marais toxique : brouillard bas et bulles de gaz (voir toxique.ts) */
  private toxique = false;
  /** caverne de cristal : lueur et résonance des grappes (voir cristal.ts) */
  private cristal = false;
  private lumLave: number[] = [];
  setEau(r: ReglagesEau): void {
    this.eau.reglages = r;
    this.lave.reglages = r;
    this.ambiance.sansHerbe = r.herbe;
    if (this.chunks.setJolie(r.jolie)) { this.decor.reset(); this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false; }
  }
  private drawEau(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, z: number): void {
    const wt = state.weather;
    const storm = wt !== undefined && wt.kind === 'poussiere';
    const crue = wt !== undefined && wt.kind === 'crue' ? forceMeteo(state.tick, wt, METEO.crue.duree, METEO_WARN).force : 0;
    const f = storm ? forceMeteo(state.tick, wt, METEO.poussiere.duree, METEO_WARN).force : 0;
    this.eau.draw(this.g, this.chunks, state, x0, y0, x1, y1, time, {
      biome: biomeOf(state.planet || 1).id, nuit: this.nuitDe(state), vent: forceVent(storm, f), crue, zoom: z,
      neon: styleCourant() === 'neon', segs: this.segIdx.buckets, bx: state.brain.x + 0.5, by: state.brain.y + 0.5, br: this.br, herbe: [this.chunks.treeLight, this.chunks.treeMid], foulee: this.foulee,
    });
  }
  /** lutins des organes animés (voir OrganSprites) */
  private sprites = new OrganSprites();
  /** paquets de matière et voyants d'état en petits lutins au pixel près (voir petitsLutins.ts) */
  private petits = new PetitsLutins();
  private pkZ = 0;
  private pkStable = 0;
  /** évolution visuelle des organes : variante réutilisée d'un organe à l'autre (aucune allocation par image) */
  private evoV = varianteVide();
  /** évolution du cerveau : objet réutilisé d'une image à l'autre */
  private evoCerv: EvolutionCerveau = { relief: 0, couronne: 0, forme: 'epines', filaments: 0, yeux: 0 };
  private cacheCerveau = new CacheCerveau();
  /** lutins des humains par type et par couleur (voir humains.ts) */
  private humSprites = new HumanSprites();
  private humTournes = new LutinsTournes();
  /** repères de danger de la foule, regroupés par style (un tracé chacun) : vidé à chaque image */
  private readonly reperes = new Map<ReperDanger, Path2D>();
  /** silhouettes de la vue éloignée en lutins, et leurs poses de l'image (canvas, x, y, w, h, échelle : six cases par unité) */
  private readonly silLoin = new SilhouettesLoin();
  private readonly posesLoin: (HTMLCanvasElement | number)[] = [];
  /** halo rouge au bord de l'écran, du côté d'où arrive la masse (voir haloAssaut.ts) */
  private readonly haloAssaut = new HaloAssaut();
  /** lutins de l'escadrille de l'Aérodrome : libellule irisée, scarabée, flaque d'acide (voir escadrille.ts) */
  private escSprites = new LutinsEscadrille();
  /** angles de visée lissés des lance-ciel (voir lanceCielDessin.ts) */
  private anglesLC = new AnglesLanceCiel();
  /** animations des personnages : fiches par unité, chutes en cours, niveau selon la qualité */
  private anim = new Animations();
  private niveauAnim: NiveauAnim = 'complet';
  /** convoi de ravitaillement : trajet annoncé, traces de roues, poussière */
  private convoi = new RenduConvoi();
  /** banquise : traces de pas dans la neige, et habillage d'hiver des humains */
  private pas = new Pas();
  private neige = false;
  /** constructions humaines : lutins fixes, tourelles, ruines mémorisées (voir forts.ts) */
  private forts = new Forts();
  private cfgForts: CfgForts = { calm: false, reduced: false, lowDetail: false, nuit: 0, mode: 'normales', accent: '#5fb0ff', contour: null, d: 22 };
  /** éclairage de nuit : couche d'obscurité percée de lumières (voir eclairage.ts) */
  readonly ecl = new Eclairage();
  private reglEcl: ReglagesEclairage = reglagesEclairage(0, false, false);
  /** vrai quand la couche d'éclairage remplace le voile de nuit simple (lu par le ciel) */
  eclActif = false;
  /** Mode photo : heure imposée à l'affichage (la simulation n'est pas touchée), null = cycle de la partie */
  forceCycle: TeinteCycle | null = null;
  /** Mode photo : humains et bibittes absents du dessin seulement */
  cacherHumains = false;
  cacherBibittes = false;
  private vueCachee: { src: GameState; h: boolean; b: boolean; p: GameState } | null = null;
  private nuitDe(state: GameState): number {
    const c = avecEclipse(this.forceCycle ?? (this.jourNuit ? teinteCycle(state.tick) : null), forceEclipse(state).ombre);
    return c !== null ? c.nuit : 0;
  }
  /** Vue de l'état sans les humains ou sans les bibittes (le même objet tant que rien ne change, pour les caches). */
  private sansUnites(state: GameState): GameState {
    const v = this.vueCachee;
    if (v && v.src === state && v.h === this.cacherHumains && v.b === this.cacherBibittes) return v.p;
    const h = this.cacherHumains, b = this.cacherBibittes;
    const vh: GameState['humans'] = new Map(), vb: GameState['creatures'] = new Map();
    const p = new Proxy(state, { get: (t, k, r) => (k === 'humans' && h ? vh : k === 'creatures' && b ? vb : Reflect.get(t, k, r)) });
    this.vueCachee = { src: state, h, b, p };
    return p;
  }
  /** préférence « Jour et nuit » : sans elle, les projecteurs des constructions restent éteints */
  jourNuit = true;
  private glows: (CanvasGradient | null)[] = [null, null];
  /** largeur des étiquettes des repères de bord (measureText coûte) */
  private labelW = new Map<string, number>();
  /** étiquettes de l'image, réutilisées (voir etiquettes.ts), et rectangles fixes à éviter */
  private labs: Lab[] = [];
  private nLabs = 0;
  private labObst: number[] = [];
  private nObst = 0;
  /** numéro de l'image en cours (cadence des balayages de l'index) */
  private frameNo = 0;
  private stains: Stain[] = [];
  private qx = 0;
  private qy = 0;
  /** demi-côté où s'attachent les racines, et suivi de la croissance du cerveau */
  /** segments poussés par un nodule vus à l'image précédente, et bouffées de rétractation */
  private autoPrev = new Set<number>();
  private puffs: { x: number; y: number; t: number }[] = [];
  private autoTick = -1;
  private joins: { x: number; y: number; t: number }[] = [];
  private hits: { x: number; y: number; t: number; lost: boolean }[] = [];
  /** tentacules reliés par morceau : canvas, signature (SegIndex.sigs), dernière image vue, pixels par tuile */
  /** détails animés du biome, sous les unités : jamais sur un tentacule, un organe ou le tapis */
  /** Ombres des nuages qui glissent sur le sol (voir ombresNuages.ts) : sous les unités, jamais en Basse. */
  private optsOmbres: OptsOmbres = { qualite: 'haute', style: 'classique', contraste: false, calme: false, nuit: 0 };
  private drawOmbresNuages(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const o = this.optsOmbres;
    o.qualite = qualiteEvo(this.qualPref, this.lowDetail); o.style = styleCourant(); o.contraste = this.pal.mode === 'contraste';
    o.calme = this.calm; o.nuit = this.nuitDe(state);
    dessinerOmbresNuages(this.g, x0, y0, x1, y1, time, o);
  }
  /** fin de pousse des organes : instant où chacun a été vu achevé (pour le rebond), et organes vus en pousse */
  private pousseVue = new Map<number, number>();
  private veineTmp: Veine = { ang: 0, courbe: 0, long: 0 };
  /** Les lichens ondulent seulement si les animations sont permises (ni Effets réduits, ni calme, ni qualité Basse) ; sinon ils restent cuits dans le sol. */
  private lichensActifs(): boolean {
    const on = !this.reduced && !this.calm && this.qualPref !== 'basse' && this.ambiance.reglages.anim;
    if (this.chunks.setLichensVivants(on)) { this.decor.reset(); this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false; }
    return on;
  }
  private drawAmbiance(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, z: number): void {
    const wt = state.weather;
    const storm = wt !== undefined && wt.kind === 'poussiere';
    const f = storm ? forceMeteo(state.tick, wt, METEO.poussiere.duree, METEO_WARN).force : 0;
    this.ambiance.draw(this.g, this.chunks, state, x0, y0, x1, y1, time, {
      biome: biomeOf(state.planet || 1).id, nuit: this.nuitDe(state), vent: forceVent(storm, f),
      bx: state.brain.x + 0.5, by: state.brain.y + 0.5, br: this.br, zoom: z, foulee: this.foulee,
    });
  }
  private segTex = new Map<number, { canvas: HTMLCanvasElement; sig: number; used: number; tp: number; st: number; bio?: Path2D | null }>();
  /** tracé des tentacules du dernier morceau construit, pour les points du motif Bioluminescent */
  private bioDernier: Path2D | null = null;
  /** style des tentacules de l'image en cours (stade, zoom, qualité : voir tentacules.ts) */
  private tstyle: StyleTentacule = styleTentacule({ stade: 1, zoom: 22, lowDetail: false });
  /** image où la qualité réduite a commencé (-1 : qualité Haute) : les textures détaillées déjà faites sont gardées un temps */
  private lowSince = -1;
  private segFrame = 0;
  /** forteresses vues sous bouclier (id -> instant où il s'est brisé, ou -1 tant qu'il tient) */
  private shieldSeen = new Map<number, number>();
  /** flèches de bord d'écran vers les bastions et la forteresse : position à l'écran et cible dans le monde */
  arrowHits: { sx: number; sy: number; wx: number; wy: number }[] = [];
  private tNow = 0;
  /** route de l'assaut : tracé gardé tant que sa version ne change pas */
  private routePath: Path2D | null = null;
  private routeVer = -1;
  private routeLen = 0;
  /** points de la route posés sur le tapis vivant, du plus avancé vers le cerveau : zones conseillées */
  routeSpots: Pt[] = [];
  private spotsKey = '';
  private hurt: number[] = [];
  private staticCanvas: HTMLCanvasElement | null = null;
  private staticAt = { ok: false, x: 0, y: 0, z: 0, w: 0, h: 0, t: -10, sig: -1 };
  /** Haute qualité : le sol (terrain, tapis, arbres) est posé sur un canvas hors écran, recopié d'une pièce tant que rien ne change */
  private solCanvas: HTMLCanvasElement | null = null;
  private solAt = { ok: false, x: 0, y: 0, z: 0, w: 0, h: 0, cs: new Map<number, number>() };
  /** signature de chaque morceau de la zone du sol à cette image */
  private solCur = { n: 0, cx: [] as number[], cy: [] as number[], v: [] as number[] };
  private camPrec = { x: NaN, y: NaN, z: NaN };
  /** Haute qualité : couche transparente des tentacules reliés (textures de morceaux réunies), recopiée d'une pièce */
  private segsCanvas: HTMLCanvasElement | null = null;
  private segsAt = { ok: false, x: 0, y: 0, z: 0, w: 0, h: 0, fx: -1, cs: new Map<number, number>() };
  private coucheSegsOn = false;
  /**
   * Fond gelé (Haute) : tant que le sol et la couche des tentacules ne changent pas et que la caméra est immobile, les
   * deux recopies plein écran (sol opaque, puis couche transparente, bien plus chère) sont remplacées par une seule,
   * celle d'un canvas opaque qui les réunit. Le sol est alors recopié en différé (solPend) pour que la couche passe
   * dessus sans rien dessiner entre les deux ; tout autre cas (gisements, traces, caméra en mouvement) recopie le sol
   * tout de suite, comme avant. Rien ne change à l'écran : la recopie réunie donne les mêmes pixels.
   */
  private solRev = 0;
  private segsRev = 0;
  private solPend = false;
  private solOff = { x: 0, y: 0 };
  private fond: HTMLCanvasElement | null = null;
  private fondKey = { ok: false, sr: -1, gr: -1, sx: 0, sy: 0, gx: 0, gy: 0, w: 0, h: 0 };
  private fondVu = { sr: -1, gr: -1, sx: 0, sy: 0, gx: 0, gy: 0, n: 0 };
  /** morceaux de la zone de la couche : position, texture (null s'il n'y a pas de tentacule) et signature */
  private segLst = { n: 0, cx: [] as number[], cy: [] as number[], cv: [] as (HTMLCanvasElement | null)[], v: [] as number[] };
  private vue = { x: 0, y: 0, w: 0, h: 0, bouge: true };
  /** éléments fixes posés sur la couche des tentacules : halo du cerveau, socles et contours de secteur des organes */
  private fixesVoulus = { halo: false, bases: false, sect: false, k: 1 };
  /** ce que la couche a posé à cette image (le dessin direct saute alors ces éléments) */
  private cuit = { halo: false, bases: false, sect: false };
  private ovNow: Overlay | null = null;
  private prevParent = new Map<number, number>();
  private prevParentTick = -1000;
  private links = new Map<number, number>();
  /** qualité réduite : formes simples pour les foules et les paquets */
  lowDetail = false;
  /** effets réduits : pas de pulsations ni de pointillés qui défilent */
  calm = false;
  /** jeu en pause (vitesse effective nulle) : le cerveau du stade 4 se fige, comme en Effets réduits */
  enPause = false;
  /** mouvement réduit demandé par le système (prefers-reduced-motion) : coupe aussi la vie des organes */
  reduced = false;
  /** réglages de la vie des organes, réutilisés à chaque image (aucune allocation) */
  private vie = { calm: false, reduced: false, lowDetail: false };
  /** le dernier pointeur vu est un doigt (règle le seuil des pastilles) */
  touchView = false;
  private br = 1;
  private lastR = 0;
  private growFrom = 1;
  private growAt = -100;
  /** canvas du bord de la couverture des défenses (pendant la pose d'une défense) */
  private covCanvas: HTMLCanvasElement | null = null;
  /** zone du monde visible à l'image en cours (x0, y0, x1, y1) */
  private view = [0, 0, 0, 0];
  /** fraction du tic en cours (interpolation des paquets) */
  private alphaNow = 1;
  /**
   * Distance de chaque segment relié au cerveau, en segments, le long du réseau (onde lumineuse).
   * Refaite quand l'index des segments change (SegIndex.version), au plus toutes les deux secondes.
   */
  private depth = new Map<number, number>();
  private depthVer = -1;
  /** segments reliés rangés par distance au cerveau : [x, y, x du parent, y du parent] à la suite */
  private rows: number[][] = [];
  private depthAt = -10;
  /** phase du battement du cerveau (radians), cumulée : sa cadence peut changer sans saut */
  private beatPh = 0;
  /** stade du cerveau affiché (flottant : rejoint le stade réel en douceur), -1 avant la première image */
  private stadeF = -1;
  private beatT = -1;
  private beatRate = 1;
  /** somme de stats.absorbed à l'image précédente, et instant de la dernière arrivée de matière */
  private absorbedPrev = -1;
  private flashAt = -10;
  /** dégradés du noyau du cerveau, en coordonnées réduites (normal, éclat, blessé ; petit et gros cerveau) */
  private cores = new Map<number, CanvasGradient>();
  /** pousse : indice vu par tâche, et segments neufs qui gonflent */
  private jobSeen = new WeakMap<object, number>();
  private swells: { x: number; y: number; px: number; py: number; t: number }[] = [];

  constructor(canvas: HTMLCanvasElement) {
    try { this.reduced = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { this.reduced = false; }
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.majCouleurs();
    // la préférence Couleurs s'applique sans recharger
    try { window.addEventListener('voracine-confort', () => this.majCouleurs()); } catch { /* sans fenêtre */ }
  }

  /** Palette des couleurs clés (préférence Confort « Couleurs ») ; vide les lutins s'ils dépendent d'elle. */
  private pal: PaletteCouleurs = paletteCouleurs('normales');
  /** style visuel (Confort), post-traitement et ses réglages (voir style.ts, postStyle.ts) */
  private styleVu: Style = 'classique';
  /** traces de bataille au sol (cadavres, flaques, cratères...) : purement visuelles */
  readonly traces = new Traces();
  private qualPref = 'auto';
  private sigTraces = '';
  private coulTraces: ResolveurCouleurs = {
    ami: (id) => te(couleurAmi(this.pal, id, CREATURES[id as CreatureId]?.color ?? '#c77dff')),
    ennemi: (id) => couleurEnnemi(this.pal, id, HUMANS[id as HumanId]?.color ?? '#9fd0ff'),
    venin: () => couleurVenin(this.pal),
    seve: () => tc('#d94a9c'),
  };
  majCouleurs(): void {
    this.qualPref = String(getPref('qualite') ?? 'auto');
    const mode = normMode(getPref('couleurs'));
    const style = normStyle(getPref('style'));
    // apparence de la colonie : la teinte dépend aussi du mode et du style, et tout ce qui est mis en cache avec elle est vidé
    const teinteChangee = setTeinte(normTeinte(getPref('teinte')), mode, style);
    const styleChange = style !== this.styleVu;
    this.styleVu = style;
    if (teinteChangee) { this.cores.clear(); this.segTex.clear(); this.chunks.viderTapis(); this.decor.reset(); purgerLutinsSerpent(); purgerLutinsTempete(); }
    if (styleChange) {
      // style visuel : sol (fond, arbres, textures), lutins et post-traitement refaits
      this.chunks.setStyle(style); this.decor.reset(); this.sprites.reset(); this.humSprites.reset(); this.forts.viderLutins();
      this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false; this.segTex.clear();
    }
    // cosmétiques (forme du cerveau, motif des tentacules) : un cosmétique verrouillé retombe sur le Classique
    const mem = lireMemoire();
    const cosmChange = setCosmetiques(normForme(String(getPref('cerveauForme')), mem), normMotif(String(getPref('tentaculeMotif')), mem));
    if (cosmChange) { viderFormesCerveau(); this.segTex.clear(); this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false; }
    if (mode === this.pal.mode && !styleChange) {
      if (teinteChangee) { this.sprites.reset(); this.humSprites.reset(); this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false; }
      return;
    }
    const col = (src: Record<string, { color: string }>): Record<string, string> => {
      const o: Record<string, string> = {};
      for (const k of Object.keys(src)) o[k] = src[k].color;
      return o;
    };
    this.pal = paletteCouleurs(mode, { matieres: col(ITEMS), amis: col(CREATURES), ennemis: col(HUMANS) }, style);
    this.sprites.reset(); this.humSprites.reset(); this.forts.viderLutins();
    this.segTex.clear(); // les motifs de tentacules dépendent aussi du mode de couleurs
    this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false;
  }

  resize(w: number, h: number, dpr: number): void {
    this.dpr = dpr;
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
  }

  /** Coup reçu par un organe (éclat rouge bref), ou organe perdu (croix qui s'attarde quelques secondes). */
  hitFx(x: number, y: number, time: number, lost = false): void {
    if (this.hits.length > 80) this.hits.shift();
    this.hits.push({ x: x + 0.5, y: y + 0.5, t: time, lost });
  }

  /** Effet de soudure à l'endroit où deux tentacules viennent de se joindre. */
  joinFx(x: number, y: number, time: number): void {
    if (this.joins.length > 20) this.joins.shift();
    this.joins.push({ x: x + 0.5, y: y + 0.5, t: time });
  }

  reset(seed: number, planet = 1): void { this.volcan = biomeOf(planet || 1).id === 'volcan'; this.toxique = biomeOf(planet || 1).id === 'toxique'; this.cristal = biomeOf(planet || 1).id === 'cristal'; this.lave.reset(); this.neige = biomeOf(planet || 1).id === 'banquise'; this.humSprites.hiver = this.neige; this.pas.reset(); this.chunks.reset(seed, planet); this.shieldSeen.clear(); this.arrowHits.length = 0; this.routeVer = -1; this.routePath = null; this.routeSpots = []; this.spotsKey = ''; this.facing.clear(); this.stains.length = 0; this.traces.clear(); this.lastR = 0; this.stadeF = -1; this.growAt = -100; this.autoPrev = new Set(); this.segIdx.reset(); this.decor.reset(); this.ambiance.reset(); this.lichens.reset(); viderBrume(); this.foulee.reset(); this.eau.reset(); this.sprites.reset(); this.humSprites.reset(); this.escSprites.reset(); this.anim.reset(); this.forts.reset(); this.puffs.length = 0; this.autoTick = -1; this.segTex.clear(); this.staticAt.ok = false; this.solAt.ok = false; this.segsAt.ok = false; this.hurt = []; this.prevParent.clear(); this.links.clear(); this.joins.length = 0; this.hits.length = 0; this.depth.clear(); this.rows = []; this.depthVer = -1; this.absorbedPrev = -1; this.swells.length = 0; }

  draw(state: GameState, cam: Camera, ov: Overlay, time: number): void {
    if (this.cacherHumains || this.cacherBibittes) state = this.sansUnites(state);
    const g = this.g, z = cam.zoom, dpr = this.dpr;
    this.frameNo++;
    this.cuit.halo = false; this.cuit.bases = false; this.cuit.sect = false;
    this.ovNow = ov;
    if (this.chunks.seed !== state.seed || this.chunks.planet !== (state.planet || 1)) this.reset(state.seed, state.planet || 1);
    this.chunks.beginFrame();
    const lichensOn = this.lichensActifs();
    this.decor.beginFrame();
    this.petits.beginFrame(); this.sprites.beginFrame(); this.humSprites.beginFrame(); this.humTournes.beginFrame(); this.silLoin.beginFrame(); this.escSprites.beginFrame();
    this.chunks.scanTapis(state);

    const x0 = cam.wx(0), y0 = cam.wy(0), x1 = cam.wx(cam.w), y1 = cam.wy(cam.h);
    const lod = z < 11, far = z < 8.5;
    this.zoomNow = z;
    if (z !== this.pkZ) { this.pkZ = z; this.pkStable = 0; } else this.pkStable++;
    this.alphaNow = ov.alpha;
    this.view[0] = x0; this.view[1] = y0; this.view[2] = x1; this.view[3] = y1;
    this.pace(state, time);
    const R = brainR(state);
    this.br = R <= 1 ? 1 : R - 0.35;
    if (this.lastR !== R) {
      // le cerveau vient de grandir : animation d'une seconde (pas au chargement)
      if (this.lastR > 0 && R > this.lastR) { this.growFrom = this.lastR; this.growAt = time; }
      this.lastR = R;
    }
    const sk = this.skip;
    const growing = time - this.growAt < 1.2;
    if (this.lowDetail && sk.size === 0 && !growing) {
      // Qualité réduite : le décor (terrain, tapis, arbres, tentacules, cerveau, organes) est
      // rendu sur un canvas hors écran, plus large que la vue, et seulement recopié à chaque image.
      // Il n'est refait que si le monde change, si la vue s'éloigne trop, ou deux fois par seconde.
      this.coucheSegsOn = false;
      const M = 96;
      const W = this.canvas.width + 2 * M, H = this.canvas.height + 2 * M;
      let off = this.staticCanvas;
      if (!off) { off = document.createElement('canvas'); this.staticCanvas = off; }
      const st = this.staticAt;
      const sig = state.segments.size * 31 + state.organs.size * 977 + state.tapis.size * 7 + R * 100003 + (ov.rangeOrgan | 0) * 13 + (ov.brainRange ? 1 : 0) + (state.arbre?.ruine ? 40009 : 0) + (state.arbre?.fini ? 50021 : 0);
      let dx = (st.x - cam.x) * z * dpr, dy = (st.y - cam.y) * z * dpr;
      if (!st.ok || st.z !== z || st.w !== W || st.h !== H || Math.abs(dx) > M * 0.7 || Math.abs(dy) > M * 0.7
        || time - st.t > 0.7 || (st.sig !== sig && time - st.t > 0.4)) {
        if (off.width !== W) off.width = W;
        if (off.height !== H) off.height = H;
        const og = off.getContext('2d', { alpha: false })!;
        this.g = og;
        og.setTransform(1, 0, 0, 1, 0, 0);
        og.globalAlpha = 1;
        og.fillStyle = this.chunks.solCss;
        og.fillRect(0, 0, W, H);
        og.setTransform(dpr * z, 0, 0, dpr * z, M + dpr * (cam.w / 2 - cam.x * z), M + dpr * (cam.h / 2 - cam.y * z));
        const mg = M / (z * dpr);
        try { this.drawStatic(state, x0 - mg, y0 - mg, x1 + mg, y1 + mg, time, ov, lod, far); } finally { this.g = g; }
        st.ok = true; st.x = cam.x; st.y = cam.y; st.z = z; st.w = W; st.h = H; st.t = time; st.sig = sig;
        dx = 0; dy = 0;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      // seulement la partie visible du cache (sans ses marges), calée sur le pixel
      const rx = M - Math.round(dx), ry = M - Math.round(dy), cw = this.canvas.width, chh = this.canvas.height;
      g.drawImage(off, rx, ry, cw, chh, 0, 0, cw, chh);
      g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
    } else {
      this.staticAt.ok = false;
      const bouge = cam.x !== this.camPrec.x || cam.y !== this.camPrec.y || z !== this.camPrec.z;
      this.camPrec.x = cam.x; this.camPrec.y = cam.y; this.camPrec.z = z;
      const v = this.vue; v.x = cam.x; v.y = cam.y; v.w = cam.w; v.h = cam.h; v.bouge = bouge;
      this.coucheSegsOn = true;
      // le sol en cache n'est utilisé que sans couche sautée ; ailleurs, dessin direct comme avant
      this.solPend = false;
      const sol = !this.lowDetail && !sk.has('terrain') && !sk.has('tapis') && !sk.has('trees') && this.solEnCache(state, cam, x0, y0, x1, y1, lod, far, bouge);
      if (!sol) {
        this.solAt.ok = false;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.globalAlpha = 1;
        g.fillStyle = this.chunks.solCss;
        g.fillRect(0, 0, cam.w, cam.h);
      }
      // repère monde : une unité = une tuile
      g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
      this.drawStatic(state, x0, y0, x1, y1, time, ov, lod, far, sol);
    }
    // ---- ce qui bouge à chaque image
    if (!this.reduced && z >= ZOOM_AMBIANCE) this.marquerHerbe(state, x0, y0, x1, y1, time);
    if (!this.reduced && z >= ZOOM_EAU) this.drawEau(state, x0, y0, x1, y1, time, z);
    if (this.volcan && !this.reduced && z >= ZOOM_LAVE) this.lave.draw(g, this.chunks, state, x0, y0, x1, y1, time, z, varianteLave(styleCourant(), this.pal.mode), this.nuitDe(state));
    if (lichensOn) this.lichens.draw(g, this.chunks, state, x0, y0, x1, y1, time, { biome: biomeOf(state.planet || 1).id, zoom: z, bx: state.brain.x + 0.5, by: state.brain.y + 0.5, br: this.br, teinte: this.teinteLichen });
    if (!this.reduced && z >= ZOOM_AMBIANCE) this.drawAmbiance(state, x0, y0, x1, y1, time, z);
    if (!this.reduced && z >= 5) this.drawOmbresNuages(state, x0, y0, x1, y1, time);
    if (ov.showRoute || ov.routeHints) this.drawRoute(state, ov, time);
    if (state.convoi?.cur !== undefined) this.convoi.trajet(g, state, time, this.zoomNow, this.calm || this.reduced, this.lowDetail, this.pal.mode);
    this.drawGrowth(state, time);
    if (!sk.has('seg')) { dessinerPontAerien(g, state, x0, y0, x1, y1, time, z, { calm: this.calm || this.reduced, pal: this.pal }); this.drawFlow(state, x0, y0, x1, y1, time, lod); }
    if (ov.visePont) dessinerVisee(g, state, ov.visePont, time, this.calm || this.reduced);
    this.drawTraces(state);
    if (!sk.has('unit')) { drawSites(this.g, state, x0, y0, x1, y1, time, z, this.lowDetail); this.drawUnits(state, x0, y0, x1, y1, time, ov); dessinerMeduses(this.g, state, x0, y0, x1, y1, time, z, { calm: this.calm || this.reduced, pal: this.pal }); dessinerOuvrieres(this.g, state, x0, y0, x1, y1, time, z, { calm: this.calm || this.reduced, pal: this.pal }); dessinerRuches(this.g, state, x0, y0, x1, y1, time, z, { calm: this.calm || this.reduced, pal: this.pal, dpr }); dessinerVessies(this.g, state, x0, y0, x1, y1, time, z, { calm: this.calm || this.reduced, bas: this.lowDetail, pal: this.pal, dpr }); dessinerArche(this.g, state, x0, y0, x1, y1, time, z, { calm: this.calm || this.reduced, pal: this.pal, dpr }); }
    // drapeau de ralliement : posé, puis aperçu translucide sous le doigt quand l'outil est en main
    if (state.ralliement !== undefined || ov.viseRalliement) {
      const od: OptionsDrapeau = { calm: this.calm || this.reduced, lowDetail: this.lowDetail, zoom: z, time, alpha: 1 };
      const rl = state.ralliement;
      if (rl !== undefined && rl.x > x0 - 10 && rl.x < x1 + 10 && rl.y > y0 - 10 && rl.y < y1 + 10) dessinerRalliement(g, rl, od);
      const vr = ov.viseRalliement;
      if (vr && (rl === undefined || rl.x !== vr.x || rl.y !== vr.y)) { od.alpha = 0.45; od.calm = true; dessinerRalliement(g, vr, od); }
    }
    // drapeaux propres des couveuses (voir sim/ralliement.ts), et aperçu pendant la pose
    {
      const od: OptionsDrapeau = { calm: this.calm || this.reduced, lowDetail: this.lowDetail, zoom: z, time, alpha: 1 };
      const pose = (o: Organ, p: Pt, alpha: number, relie: boolean): void => {
        const cr = hatchOf(o);
        if (cr === undefined) return;
        const cd = CREATURES[cr];
        dessinerDrapeauPropre(g, p, { ...od, alpha, relie: relie ? { x: o.x + 0.5, y: o.y + 0.5 } : null, creature: cr, couleur: couleurAmi(this.pal, cr, cd.color) });
      };
      for (const o of state.organs.values()) {
        const d = o.drapeau;
        if (d === undefined || !(d.x > x0 - 10 && d.x < x1 + 10 && d.y > y0 - 10 && d.y < y1 + 10)) continue;
        pose(o, d, 1, ov.organeSel === o.id || ov.viseDrapeau?.id === o.id);
      }
      const vd = ov.viseDrapeau;
      if (vd && vd.to) { const vo = state.organs.get(vd.id); if (vo) pose(vo, vd.to, 0.45, true); }
    }
    if (ov.viseRuche) dessinerViseeRuche(g, state, ov.viseRuche, time, this.calm || this.reduced);
    if (ov.viseArche) dessinerViseeArche(g, state, ov.viseArche, time, this.calm || this.reduced);
    if (ov.viseKraken) dessinerViseeKraken(g, state, ov.viseKraken, time, this.calm || this.reduced);
    // Reine des tempêtes : nuages, pluie, éclairs et Cyclone par-dessus les unités (rien sans Reine)
    this.ageTempete = -1;
    if (!sk.has('unit')) {
      this.optsTempete.calme = this.calm || this.reduced; this.optsTempete.lowDetail = this.lowDetail; this.optsTempete.mode = this.pal.mode; this.optsTempete.style = styleCourant();
      this.ageTempete = dessinerTempetes(g, state, x0, y0, x1, y1, time, z, this.optsTempete);
    }
    if (ov.viseCyclone) dessinerViseeCyclone(g, state, ov.viseCyclone, time, this.calm || this.reduced);
    this.drawFx(state, x0, y0, x1, y1, time);
    if (this.volcan) dessinerVolcan(g, state, x0, y0, x1, y1, time, z, { calme: this.calm || this.reduced, lowDetail: this.lowDetail, mode: this.pal.mode, neon: styleCourant() === 'neon' });
    if (this.toxique) dessinerToxique(g, state, x0, y0, x1, y1, time, z, { calme: this.calm || this.reduced, lowDetail: this.lowDetail, mode: this.pal.mode, style: styleCourant() });
    if (this.cristal) dessinerCristal(g, state, x0, y0, x1, y1, time, z, { calme: this.calm || this.reduced, lowDetail: this.lowDetail, mode: this.pal.mode, style: styleCourant() });
    if (pluieVisible(state)) dessinerMeteores(g, state, x0, y0, x1, y1, time, z, { calme: this.calm || this.reduced, lowDetail: this.lowDetail, mode: this.pal.mode });
    this.drawAlarm(state, x0, y0, x1, y1, time);
    if (ov.focus) this.drawFocus(state, x0, y0, x1, y1, time, ov);
    if (!this.skip.has('problemes')) this.drawProblems(state, x0, y0, x1, y1, cam);
    this.drawOverlay(state, ov, time);

    // ---- repère écran
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.tNow = time;
    this.nLabs = 0; this.nObst = 0;
    this.drawPlanLabels(cam, ov);
    this.drawDragLabel(cam, ov);
    this.drawTargetArrows(state, cam, ov);
    if (!ov.hideTargets && !this.skip.has('unit')) this.haloAssaut.dessiner(g, state.humans, cam, this.pal.barre.bas, time, this.calm || this.reduced);
    const sa = drawSiteArrow(g, state, cam, this.freeRect(cam, ov), this.arrowHits, !!ov.hideTargets);
    if (sa) { this.arrowHits.push(sa); this.addObst(sa.sx - 9, sa.sy - 9, sa.sx + 9, sa.sy + 9); }
    const sf = drawSiteArrow(g, state, cam, this.freeRect(cam, ov), this.arrowHits, !!ov.hideTargets, true);
    if (sf) { this.arrowHits.push(sf); this.addObst(sf.sx - 9, sf.sy - 9, sf.sx + 9, sf.sy + 9); }
    this.flushLabels(cam, ov);
    this.eclairer(state, cam, ov, time);
    // flash doux de la tempête de la Reine (jamais en Effets réduits)
    const ft = flashTempete(this.ageTempete, this.calm || this.reduced, true);
    if (ft > 0.004) { g.globalAlpha = ft; g.fillStyle = '#dbe8ff'; g.fillRect(0, 0, cam.w, cam.h); g.globalAlpha = 1; }
  }

  /** Règle l'éclairage de nuit selon la qualité (Basse : aucun calcul), les effets réduits et le contraste élevé. */
  reglerEclairage(qualite: string, lowDetail: boolean, resolution: number, calm: boolean, contraste: boolean): void {
    // Encre : pas de lumière de nuit colorée (le ciel pose un voile sépia à la place)
    const ps = paramsStyle(normStyle(getPref('style')));
    this.reglEcl = reglagesEclairage(ps.nuit.eclairage ? niveauEclairage(qualite, lowDetail, resolution) : 0, calm, contraste);
  }

  /**
   * Éclairage de nuit : ramasse les lumières visibles (colonie en bioluminescence, projecteurs, lampes,
   * feux, explosions, éclairs) puis compose la couche. De jour ou en qualité Basse : rien du tout.
   */
  private eclairer(state: GameState, cam: Camera, ov: Overlay, time: number): void {
    const r = this.reglEcl;
    const nuit = r.niveau > 0 ? this.nuitDe(state) : 0;
    if (!eclairageActif(nuit, r)) { this.eclActif = false; this.ecl.eteindre(); return; }
    this.eclActif = true;
    const t = this.ecl.tampon, z = cam.zoom, v = this.view;
    const x0 = v[0], y0 = v[1], x1 = v[2], y1 = v[3];
    const calm = this.calm || this.reduced;
    const ctt = calm ? 0 : time;
    this.ecl.couleurColonie = tc('#ff58c8');
    t.vider();
    const sx = (x: number): number => cam.sx(x), sy = (y: number): number => cam.sy(y);
    // la colonie
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    t.ajouter('cerveau', sx(bx), sy(by), (this.br + 4.2) * z, 0.95, 0, 0, 0.3);
    for (const o of state.organs.values()) {
      if (o.x < x0 - 3 || o.x > x1 + 3 || o.y < y0 - 3 || o.y > y1 + 3) continue;
      const ok = o.connected && o.building <= 0;
      t.ajouter('organe', sx(o.x + 0.5), sy(o.y + 0.5), (ok ? 2.2 : 1.3) * z, ok ? 0.7 : 0.3, 0, 0, o.id);
    }
    // ruches flottantes : lueur douce du ballon et de la ruche, qui suit sa position en l'air
    for (const o of state.organs.values()) {
      const r = o.ruche;
      if (r === undefined || r.x < x0 - 4 || r.x > x1 + 4 || r.y < y0 - 6 || r.y > y1 + 4) continue;
      const hy = r.y - hauteurEnvol(r.z);
      t.ajouter('organe', sx(r.x), sy(hy - 0.4), 4.2 * z, 0.85, 0, 0, o.id + 0.5);
      t.ajouter('bibitte', sx(r.x), sy(hy + 0.3), 2.4 * z, 0.7, 0, 0, o.id + 0.9);
    }
    // fanaux allumés : lueur verte et dorée qui pulse, au ras du sol (ils attirent les humains : on les voit de loin)
    for (const o of state.organs.values()) {
      if (o.type !== 'fanal' || o.fanal?.on !== true || o.x < x0 - 8 || o.x > x1 + 8 || o.y < y0 - 8 || o.y > y1 + 8) continue;
      const pul = ctt === 0 ? 0.9 : 0.9 + 0.1 * Math.sin(ctt * 2.4 + o.id * 1.9);
      t.ajouter('fanal', sx(o.x + 0.5), sy(o.y + 0.5), FANAL.lueur * z, pul, 0, 0, o.id + 0.35);
    }
    // vessies-sentinelles : lueur douce du gaz, qui suit sa position en l'air
    for (const o of state.organs.values()) {
      const v = o.vessie;
      if (v === undefined || v.x < x0 - 4 || v.x > x1 + 4 || v.y < y0 - 6 || v.y > y1 + 4) continue;
      const hy = v.y - hauteurVessie(v.z) - 0.8;
      t.ajouter('bibitte', sx(v.x), sy(hy), 3.2 * z, 0.75, 0, 0, o.id + 0.6);
    }
    // l'Arche volante : lueur de la corolle et du ventre de l'île, qui suit sa position en l'air (chantier : plus faible, au sol)
    const arc = state.arche;
    if (arc !== undefined && arc.x > x0 - 12 && arc.x < x1 + 12 && arc.y > y0 - 12 && arc.y < y1 + 12) {
      const hy = arc.y - hauteurArche(arc.z) - 1.3;
      t.ajouter('cerveau', sx(arc.x), sy(hy - 0.1), 7 * z, 0.95, 0, 0, 8.1);
      t.ajouter('organe', sx(arc.x), sy(hy + 1.4), 5 * z, 0.7, 0, 0, 8.3);
      t.ajouter('bibitte', sx(arc.x - 2), sy(hy + 0.9), 2.6 * z, 0.55, 0, 0, 8.5);
      t.ajouter('bibitte', sx(arc.x + 2), sy(hy + 0.9), 2.6 * z, 0.55, 0, 0, 8.7);
    }
    // l'Arbre-monde : une lumière forte sur la couronne (plus faible et plus basse pendant le chantier), visible de très loin
    const ar = state.arbre !== undefined && state.arbre.id !== 0 ? state.organs.get(state.arbre.id) : undefined;
    if (ar !== undefined && ar.x > x0 - 14 && ar.x < x1 + 14 && ar.y > y0 - 8 && ar.y < y1 + 20) {
      const fin = ar.building <= 0;
      const prog = fin ? 1 : 1 - Math.min(1, ar.building / (ORGANS.arbremonde.buildTicks || 1));
      t.ajouter('cerveau', sx(ar.x + 0.5), sy(ar.y + 0.5 - ARBRE_DIM.tronc * (0.4 + 0.6 * prog)), (fin ? 11 : 5 + 4 * prog) * z, fin ? 1 : 0.7, 0, 0, 7.7);
      if (fin) t.ajouter('organe', sx(ar.x + 0.5), sy(ar.y + 0.5), 5 * z, 0.8, 0, 0, 7.9);
    }
    // le Serpent céleste : sa tête luit fort, son corps de loin en loin (de nuit, on le voit venir)
    for (const c of state.creatures.values()) {
      // la Reine des tempêtes : son cœur d'orage luit, et chaque éclair éclaire un instant ce qu'il frappe
      if (c.tp !== undefined && c.x > x0 - 12 && c.x < x1 + 12 && c.y > y0 - 12 && c.y < y1 + 12) {
        t.ajouter('cerveau', sx(c.x), sy(c.y), 6 * z, 0.85, 0, 0, c.id + 0.25);
        const arc = c.tp.arc;
        if (arc !== undefined && arc.p.length >= 2 && state.tick - arc.t < 8) t.ajouter('cerveau', sx(arc.p[0]), sy(arc.p[1]), 5 * z, 1, 0, 0, c.id + 0.75);
      }
      // la Nuée-mère : ses motifs luisent doucement, et son ventre ouvert flambe d'orangé (le point faible se voit de nuit)
      if (c.nm !== undefined && c.x > x0 - 10 && c.x < x1 + 10 && c.y > y0 - 10 && c.y < y1 + 10) {
        const ouv = nueeAspect(c).ouvert;
        t.ajouter('organe', sx(c.x), sy(c.y), 7 * z, 0.45, 0, 0, c.id + 0.3);
        if (ouv > 0.05) t.ajouter('cerveau', sx(c.x), sy(c.y), 5 * z, 0.4 + 0.5 * ouv, 0, 0, c.id + 0.6);
      }
      if (c.sp === undefined || c.x < x0 - 16 || c.x > x1 + 16 || c.y < y0 - 16 || c.y > y1 + 16) continue;
      t.ajouter('cerveau', sx(c.x), sy(c.y), 7 * z, 0.9, 0, 0, c.id + 0.5);
      const rg = c.sp.ring;
      for (let i = 4; i < rg.length; i += 6) t.ajouter('organe', sx(rg[i]), sy(rg[i + 1]), 2.4 * z, 0.5, 0, 0, c.id + i);
    }
    // le Kraken des lacs : deux yeux qui luisent sous la surface (forts une fois sorti de l'eau), et une pâle lueur de sa masse
    for (const c of state.creatures.values()) {
      if (c.kr === undefined || c.x < x0 - 12 || c.x > x1 + 12 || c.y < y0 - 12 || c.y > y1 + 12) continue;
      const f = c.burrow === true ? 0.45 : 1, ca = Math.cos(c.kr.ha), sa = Math.sin(c.kr.ha);
      for (const s of [-1, 1]) t.ajouter('bibitte', sx(c.x + ca * KRAKEN_R * 0.98 - sa * 0.36 * s), sy(c.y + sa * KRAKEN_R * 0.98 + ca * 0.36 * s), 2.4 * z * f + 6, 0.9 * f, 0, 0, c.id + s * 0.3);
      t.ajouter('bibitte', sx(c.x), sy(c.y), 4.2 * z, 0.35 * f, 0, 0, c.id + 0.7);
    }
    // les noctules éveillées : deux yeux qui luisent au bout du museau (clos, les endormies ne luisent pas), blancs quand un projecteur les frappe
    let nNoc = 0;
    for (const c of state.creatures.values()) {
      if (c.type !== 'noctule' || c.perche === true || c.x < x0 - 2 || c.x > x1 + 2 || c.y < y0 - 2 || c.y > y1 + 2) continue;
      const px = ov.prevX.get(c.id), py = ov.prevY.get(c.id);
      let nx = c.x, ny = c.y;
      if (px !== undefined && py !== undefined && Math.abs(c.x - px) < 2 && Math.abs(c.y - py) < 2) { nx = px + (c.x - px) * ov.alpha; ny = py + (c.y - py) * ov.alpha; }
      const ang = this.dir(c.id, nx, ny, px, py), ca = Math.cos(ang), sa = Math.sin(ang), f = estEblouie(state, c) ? 1 : 0.8;
      for (const lat of [-1, 1]) t.ajouter('bibitte', sx(nx + ca * 0.17 - sa * 0.03 * lat), sy(ny + sa * 0.17 + ca * 0.03 * lat), Math.max(0.9 * z, 8), f, 0, 0, c.id + lat * 0.3);
      if (++nNoc >= 40) break;
    }
    if (r.fines) {
      if (z >= 9) {
        const idx = this.segIdx;
        const cx0 = Math.floor((x0 - 2) / CHUNK), cy0 = Math.floor((y0 - 2) / CHUNK), cx1 = Math.floor((x1 + 2) / CHUNK), cy1 = Math.floor((y1 + 2) / CHUNK);
        let n = 0;
        for (let cy = cy0; cy <= cy1 && n < 90; cy++) for (let cx = cx0; cx <= cx1 && n < 90; cx++) {
          const b = idx.buckets.get(segChunkKey(cx, cy));
          if (!b) continue;
          const bs = b.segs;
          for (let i = 0; i < bs.length && n < 90; i++) {
            const s0 = bs[i];
            if (!s0.connected || ((s0.x * 3 + s0.y * 5) & 3) !== 0) continue;
            t.ajouter('veine', sx(s0.x + 0.5), sy(s0.y + 0.5), 1.7 * z, 0.5, 0, 0, s0.x + s0.y * 7);
            n++;
          }
        }
      }
      let nb = 0;
      for (const c of state.creatures.values()) {
        if (c.burrow || c.perche === true || c.type === 'noctule' || c.x < x0 - 1 || c.x > x1 + 1 || c.y < y0 - 1 || c.y > y1 + 1) continue;
        t.ajouter('bibitte', sx(c.x), sy(c.y), Math.max(0.9 * z, 9), 0.8, 0, 0, c.id);
        if (++nb >= 60) break;
      }
    }
    // les humains : lueur légère (ils restent lisibles) et lampe frontale
    let nh = 0;
    for (const h of state.humans.values()) {
      if (h.x < x0 - 5 || h.x > x1 + 5 || h.y < y0 - 5 || h.y > y1 + 5) continue;
      const px = ov.prevX.get(h.id), py = ov.prevY.get(h.id);
      let hx = h.x, hy = h.y;
      if (px !== undefined && py !== undefined && Math.abs(h.x - px) < 2 && Math.abs(h.y - py) < 2) { hx = px + (h.x - px) * ov.alpha; hy = py + (h.y - py) * ov.alpha; }
      const ang = this.dir(h.id, hx, hy, px, py);
      t.ajouter('humain', sx(hx), sy(hy), Math.max(1.6 * z, 16), 0.8, 0, 0, h.id);
      if (h.type === 'camion') {
        // convoi : deux phares, deux longs cônes qui éclairent la route devant le camion
        const c = Math.cos(ang), si = Math.sin(ang);
        for (const lat of [-0.17, 0.17]) t.ajouter('lampe', sx(hx + c * 0.6 - si * lat), sy(hy + si * 0.6 + c * lat), 9 * z, 0.95, ang, 0.24, h.id + (lat > 0 ? 1 : 0));
        continue;
      }
      if (!HUMANS[h.type].flying && ++nh <= 40) t.ajouter('lampe', sx(hx), sy(hy), 5 * z, 0.85, ang, 0.38, h.id);
    }
    // Zeppelin : tache de lumière de son projecteur (elle éclaire vraiment le sol), lueur de l'épave en flammes
    for (const h of state.humans.values()) {
      if (h.type !== 'zeppelin' || h.sx === undefined || h.sy === undefined) continue;
      if (h.sx < x0 - 8 || h.sx > x1 + 8 || h.sy < y0 - 8 || h.sy > y1 + 8) continue;
      t.ajouter('projecteur', sx(h.sx), sy(h.sy), (BOSS.zeppelin.spot + 1.2) * z, 1, 0, 0, h.id);
      const ca = Math.atan2(h.sy - h.y, h.sx - h.x), dd = Math.hypot(h.sx - h.x, h.sy - h.y);
      t.ajouter('projecteur', sx(h.x + Math.cos(ca) * 2.5), sy(h.y + Math.sin(ca) * 2.5), dd * 1.05 * z, 0.9, ca, 0.2, h.id + 0.5);
    }
    // Tour-phare : cône et tache de lumière de son faisceau (elle éclaire vraiment le sol), lanterne rougeoyante quand elle surchauffe
    for (const h of state.humans.values()) {
      if (h.type !== 'phare' || h.sx === undefined || h.sy === undefined || h.x < x0 - 30 || h.x > x1 + 30 || h.y < y0 - 30 || h.y > y1 + 30) continue;
      if (phareAllume(h)) {
        t.ajouter('projecteur', sx(h.sx), sy(h.sy), (BOSS.phare.rayon + 1.4) * z, 1, 0, 0, h.id);
        const ca = Math.atan2(h.sy - h.y, h.sx - h.x), dd = Math.hypot(h.sx - h.x, h.sy - h.y);
        t.ajouter('projecteur', sx(h.x + Math.cos(ca) * 1.2), sy(h.y + Math.sin(ca) * 1.2), dd * 1.05 * z, 0.95, ca, 0.2, h.id + 0.5);
      } else if (!phareLanterneVive(h) || phareExposee(h)) t.ajouter('feu', sx(h.x), sy(h.y), 2.6 * z, 0.6, 0, 0, h.id + 0.7);
    }
    if (state.chutesZep !== undefined) {
      for (const c of state.chutesZep) {
        const [cx, cy, cu] = posChute(c, state.tick);
        t.ajouter('feu', sx(cx), sy(cy), (8 + 4 * cu) * z, 0.95, 0, 0, c.t0 % 97);
      }
    }
    // projecteurs des bastions : cônes qui éclairent vraiment le sol
    for (const o of state.outposts.values()) {
      if (o.x < x0 - 9 || o.x > x1 + 9 || o.y < y0 - 9 || o.y > y1 + 9) continue;
      const genre = genreFort(o), list = PROJECTEURS[genre];
      if (list.length === 0) continue;
      const ox = Number.isInteger(o.x) ? o.x + 0.5 : o.x, oy = Number.isInteger(o.y) ? o.y + 0.5 : o.y;
      for (let i = 0; i < list.length; i++) {
        const [px, py, len] = list[i];
        t.ajouter('projecteur', sx(ox + px), sy(oy + py), len * 1.05 * z, 0.95, capProjecteur(ctt, o.id * 7 + i), 0.27, o.id + i);
        t.ajouter('projecteur', sx(ox + px), sy(oy + py), 1.8 * z, 0.8, 0, 0, o.id + i);
      }
    }
    // fusées éclairantes : la flaque de lumière sur le sol, et une lueur à l'éclat (ou à la tête de la fusée qui monte)
    if (state.fusees !== undefined) {
      const calmeF = this.calm || this.reduced;
      for (const f of state.fusees) {
        if (f.x < x0 - 8 || f.x > x1 + 8 || f.y < y0 - 8 || f.y > y1 + 8) continue;
        if (fuseeAllumee(f)) {
          const k = intensiteFusee(f), e = posEclat(f, time, calmeF);
          t.ajouter('projecteur', sx(f.x), sy(f.y), FUSEE.rayon * 1.05 * z, 0.9 * k, 0, 0, f.x * 3 + f.y);
          t.ajouter('feu', sx(e.x), sy(e.y - e.haut), 2.6 * z, 0.8 * k, 0, 0, f.y * 3 + f.x);
        } else {
          const p = positionFusee(f);
          t.ajouter('feu', sx(p.x), sy(p.y - hauteurFusee(f)), 2 * z, 0.7, 0, 0, f.x + f.y);
        }
      }
    }
    // feux et explosions
    let nTir = 0;
    for (const f of state.fx) {
      const max = this.fxMax.get(f) ?? Math.max(1, f.ttl), a = Math.max(0, Math.min(1, f.ttl / max));
      if (f.kind === 'flamme' && f.humain && f.id === 'lanceflammes' && f.x1 !== f.x2) {
        // cône du lance-flammes : un grand halo au milieu, un autre au bout, un foyer à la buse (sa lueur vacille avec le feu)
        const vac = this.calm || this.reduced ? 1 : 0.88 + 0.12 * Math.sin(time * 27 + f.x1 * 3);
        const L = Math.hypot(f.x2 - f.x1, f.y2 - f.y1);
        t.ajouter('feu', sx(f.x1 + (f.x2 - f.x1) * 0.35), sy(f.y1 + (f.y2 - f.y1) * 0.35), (2.2 + L * 0.5) * z, 0.95 * vac, 0, 0, f.x1 + f.y1);
        t.ajouter('feu', sx(f.x1 + (f.x2 - f.x1) * 0.75), sy(f.y1 + (f.y2 - f.y1) * 0.75), (2.6 + L * 0.55) * z, 0.9 * vac, 0, 0, f.x2 + f.y2);
      } else if (f.kind === 'flamme' && f.humain) {
        t.ajouter('feu', sx((f.x1 + f.x2) / 2), sy((f.y1 + f.y2) / 2), 3.4 * z, 0.9, 0, 0, f.x1 + f.y1);
        t.ajouter('feu', sx(f.x2), sy(f.y2), 2.2 * z, 0.8, 0, 0, f.x2 + f.y2);
      } else if (f.kind === 'tir') {
        const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
        if (dx * dx + dy * dy < 0.01) t.ajouter('explosion', sx(f.x1), sy(f.y1), 4.5 * z, Math.min(1, a * 1.5), 0, 0, 1);
        else if (f.humain && max >= 20 && a < 0.12) t.ajouter('explosion', sx(f.x2), sy(f.y2), 4 * z, a / 0.12, 0, 0, 2);
        else if (nTir < 24 && f.x2 > x0 - 2 && f.x2 < x1 + 2 && f.y2 > y0 - 2 && f.y2 < y1 + 2) {
          // projectile en vol : petite lueur à la pointe du trait (colonie : teinte du joueur ; humains : orange)
          nTir++;
          t.ajouter(f.humain ? 'feu' : 'bibitte', sx(f.x2), sy(f.y2), Math.max(1.5 * z, 12), 0.7 * a, 0, 0, f.x2 * 3.1 + f.y2);
        }
      }
    }
    // lance-flammes : le terrain qui brûle éclaire encore un peu
    if (state.braises !== undefined) {
      for (const b of state.braises) {
        if (b.x < x0 - 4 || b.x > x1 + 4 || b.y < y0 - 4 || b.y > y1 + 4) continue;
        t.ajouter('feu', sx(b.x), sy(b.y), (b.r + 1.6) * z, 0.75 * Math.min(1, b.ttl / 30), 0, 0, b.x * 3.1 + b.y);
      }
    }
    // pluie de météores : lueur froide des fragments (qui scintille), feu du météore en chute, éclat de l'impact
    const pl = state.meteores;
    if (pl !== undefined) {
      for (const f of pl.frags) {
        if (f.x < x0 - 6 || f.x > x1 + 6 || f.y < y0 - 6 || f.y > y1 + 6) continue;
        const sc = this.calm || this.reduced ? 0.7 : 0.62 + 0.28 * Math.sin(time * 2.4 + f.x * 1.7 + f.y * 0.9);
        t.ajouter('eclair', sx(f.x + 0.5), sy(f.y + 0.5), 3.6 * z, sc * opaciteFragment(f, state.tick, this.calm || this.reduced), 0, 0, f.id);
      }
      if (pl.cur !== undefined) {
        for (const im of pl.cur.impacts) {
          const a = ageFlash(im, state.tick);
          if (a !== null) t.ajouter('explosion', sx(im.x), sy(im.y), 9 * z, 1 - a, 0, 0, 3);
          const p = progresChute(im, state.tick);
          if (p !== null) { const q = positionMeteore(im, p); t.ajouter('feu', sx(q.x), sy(q.y), 7 * z, 0.5 + 0.5 * p, 0, 0, 4); }
        }
      }
    }
    if (this.volcan) {
      // volcan : lueur des coulées, des fumerolles qui s'annoncent et des bombes de lave
      const nl = this.lave.lumieres(this.chunks, state, x0, y0, x1, y1, this.lumLave, 40);
      const pl2 = this.calm || this.reduced ? 1 : 0.9 + 0.1 * Math.sin(time * 2.2);
      for (let i = 0; i < nl; i++) t.ajouter('lave', sx(this.lumLave[i * 2]), sy(this.lumLave[i * 2 + 1]), 4.2 * z, 0.9 * pl2, 0, 0, i * 1.37 + this.lumLave[i * 2]);
      const cx0 = Math.floor((x0 - 3) / 32), cy0 = Math.floor((y0 - 3) / 32), cx1 = Math.floor((x1 + 3) / 32), cy1 = Math.floor((y1 + 3) / 32);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        for (const f of fumerollesDuMorceau(state.seed, state.planet, cx, cy)) {
          if (f.x < x0 - 3 || f.x > x1 + 3 || f.y < y0 - 3 || f.y > y1 + 3) continue;
          const et = etatFumerolle(f, state.tick);
          if (et.phase === 'alerte') t.ajouter('feu', sx(f.x + 0.5), sy(f.y + 0.5), 3.2 * z, 0.5 + 0.5 * et.p, 0, 0, f.x + f.y);
          else if (et.phase === 'jet') t.ajouter('lave', sx(f.x + 0.5), sy(f.y + 0.5), 2.4 * z, 1 - et.p, 0, 0, f.x * 0.7 + f.y);
        }
      }
      const bombes = state.weather?.kind === 'eruption' ? state.weather.bombes : undefined;
      if (bombes !== undefined) {
        for (const im of bombes) {
          const ec = ageEclat(im, state.tick);
          if (ec !== null) t.ajouter('explosion', sx(im.x), sy(im.y), 6 * z, 1 - ec, 0, 0, 5);
          const pc = progresChuteBombe(im, state.tick);
          if (pc !== null) { const q = positionBombe(im, pc); t.ajouter('feu', sx(q.x), sy(q.y), 4.5 * z, 0.5 + 0.5 * pc, 0, 0, 6); }
          const po = progresOmbreBombe(im, state.tick);
          if (po !== null) t.ajouter('feu', sx(im.x), sy(im.y), 3 * z, 0.3 + 0.4 * po, 0, 0, 8);
        }
      }
    }
    const e = state.weather?.eclair;
    if (e !== undefined) {
      const fe = forceEclair(state.tick - e.t);
      if (fe > 0) t.ajouter('eclair', sx(e.x), sy(e.y), 11 * z, fe, 0, 0, 0);
    }
    this.ecl.dessiner(cam.w, cam.h, nuit, r, time);
  }

  /** Traces de bataille : lues dans les effets de la simulation, posées sous les unités. */
  private drawTraces(state: GameState): void {
    const T = this.traces;
    const sig = this.qualPref + '|' + this.lowDetail + '|' + (this.calm || this.reduced);
    if (sig !== this.sigTraces) { this.sigTraces = sig; T.regler(reglagesTraces(this.qualPref, this.lowDetail, this.calm || this.reduced)); }
    T.observer(state.fx, state.tick);
    if (!T.liste.length || this.skip.has('unit')) return;
    const v = this.view, p = this.pal;
    T.dessiner(this.g, v[0], v[1], v[2], v[3], this.zoomNow, this.dpr, this.coulTraces, p.mode + '|' + apparenceCourante(), p.mode === 'contraste');
  }

  /** Enregistre une étiquette de l'image (pose et dessin dans flushLabels). Les objets sont réutilisés d'une image à l'autre. */
  private addLab(kind: number, text: string, x: number, y: number, w: number, h: number, prio: number, facultative: boolean, col: string, bad: boolean): void {
    let l = this.labs[this.nLabs];
    if (!l) { l = { x: 0, y: 0, w: 0, h: 0, prio: 0, facultative: false, px: 0, py: 0, vue: false, kind: 0, text: '', col: '', bad: false }; this.labs[this.nLabs] = l; }
    this.nLabs++;
    l.kind = kind; l.text = text; l.x = x; l.y = y; l.w = w; l.h = h; l.prio = prio; l.facultative = facultative; l.col = col; l.bad = bad;
  }

  /** Rectangle fixe que les étiquettes évitent (repère déjà posé). */
  private addObst(l: number, t: number, r: number, b: number): void {
    const o = this.labObst, i = this.nObst;
    o[i] = l; o[i + 1] = t; o[i + 2] = r; o[i + 3] = b;
    this.nObst += 4;
  }

  /** Pose toutes les étiquettes collectées sans chevauchement, puis les dessine. */
  private flushLabels(cam: Camera, ov: Overlay): void {
    const n = this.nLabs;
    if (!n) return;
    const g = this.g;
    placerEtiquettes(this.labs, n, this.freeRect(cam, ov), this.labObst, this.nObst);
    g.save();
    g.lineJoin = 'round';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const l = this.labs[i];
      if (!l.vue) continue;
      const x = l.px, y = l.py;
      const ts = echelleCanvasCourante();
      if (l.kind === 0) {
        g.font = '600 ' + 12 * ts + 'px system-ui, -apple-system, sans-serif';
        g.fillStyle = 'rgba(30,10,28,0.88)'; this.rrect(x - l.w / 2, y - l.h / 2, l.w, l.h, 8); g.fill();
        g.fillStyle = tc('#ffd0ee'); g.fillText(l.text, x, y + 0.5);
      } else if (l.kind === 1 || l.kind === 2) {
        g.font = '700 ' + LABEL_PX * ts + 'px system-ui, -apple-system, sans-serif';
        g.fillStyle = l.bad ? 'rgba(70,14,10,0.92)' : 'rgba(30,10,28,0.92)';
        this.rrect(x - l.w / 2, y - l.h / 2, l.w, l.h, 8); g.fill();
        g.strokeStyle = l.bad ? '#ff6b4a' : tc('#ffb0dc'); g.lineWidth = 1.2; g.stroke();
        g.fillStyle = l.bad ? '#ffd9cf' : tc('#fff0f8');
        g.fillText(l.text, x, y + 0.5);
      } else {
        g.font = '700 ' + 10 * ts + 'px Figtree, system-ui, sans-serif';
        // fond presque opaque, liseré et texte à la teinte éclaircie : lisible sur sol sombre ou nuit (Contraste élevé : blanc)
        const clair = this.pal.mode === 'contraste' ? '#ffffff' : eclaircir(l.col, 0.5);
        g.fillStyle = 'rgba(10,20,32,0.94)';
        this.rrect(x - l.w / 2, y - 8 * ts, l.w, 16 * ts, 4 * ts); g.fill();
        g.strokeStyle = this.pal.mode === 'contraste' ? '#ffffff' : l.col; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = clair;
        g.fillText(l.text, x, y + 0.5);
      }
    }
    g.restore();
  }

  private rrect(x: number, y: number, w: number, h: number, r: number): void {
    const g = this.g;
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.closePath();
  }

  /**
   * Repère écran de l'aperçu d'un tracé : étiquette (nombre de tuiles et coût) au-dessus du bout, ou au-dessus du doigt
   * pendant un glissé, et pastille « départ » sous l'anneau de départ d'une proposition posée.
   */
  /** Pastille de coût ou de compte près du doigt (glisser depuis la barre rapide, peinture en série). */
  private drawDragLabel(cam: Camera, ov: Overlay): void {
    const d = ov.dragLabel;
    if (!d) return;
    const g = this.g;
    g.save();
    const ts = echelleCanvasCourante();
    g.font = '700 ' + LABEL_PX * ts + 'px system-ui, -apple-system, sans-serif';
    const w = g.measureText(d.text).width + 16, h = (LABEL_PX + 10) * ts;
    g.restore();
    void cam;
    this.addLab(2, d.text, d.x, d.y, w, h, 9, false, '', !!d.bad);
  }

  private drawPlanLabels(cam: Camera, ov: Overlay): void {
    if (!ov.plan || !ov.planFrom) return;
    const g = this.g;
    const z = cam.zoom;
    const jk = (ov.plan as { join?: number }).join;
    const endT = jk !== undefined ? { x: tkeyX(jk), y: tkeyY(jk) }
      : ov.plan.path.length ? ov.plan.path[ov.plan.path.length - 1] : ov.planTo;
    const free = this.freeRect(cam, ov);
    g.save();
    if (ov.planFixed) {
      // pastille « départ » : sous l'anneau de départ, facultative si la place manque
      const px = cam.sx(ov.planFrom.x + 0.5), py = cam.sy(ov.planFrom.y + 0.5) + z * 0.42 + 4;
      const ts = echelleCanvasCourante();
      g.font = '600 ' + 12 * ts + 'px system-ui, -apple-system, sans-serif';
      const w = g.measureText('départ').width + 12;
      this.addLab(0, 'départ', px, py + 8.5 * ts, w, 17 * ts, 2, true, '', false);
    }
    if (ov.planLabel && endT) {
      const ts = echelleCanvasCourante();
      g.font = '700 ' + LABEL_PX * ts + 'px system-ui, -apple-system, sans-serif';
      const tw = g.measureText(ov.planLabel).width;
      const w = tw + 16, h = (LABEL_PX + 10) * ts;
      let cx: number, top: number;
      if (ov.planFinger) {
        cx = ov.planFinger.x; top = ov.planFinger.y - 56 - h / 2;
      } else {
        cx = cam.sx(endT.x + 0.5);
        const sy = cam.sy(endT.y + 0.5);
        top = sy - z * 0.7 - h - 4;
        if (top < free.t) top = sy + z * 0.7 + 4;
      }
      this.addLab(1, ov.planLabel, cx, top + h / 2, w, h, 10, false, '', !ov.plan.ok);
    }
    g.restore();
  }

  /** Le sol : terrain, tapis vivant et arbres, composés par morceau quand le décor est prêt (voir DecorCache), sinon couche par couche. */
  private drawSol(state: GameState, x0: number, y0: number, x1: number, y1: number, lod: boolean, far: boolean, voisins = false): void {
    const g = this.g, sk = this.skip;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK);
    const cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    // ---- terrain, tapis vivant et arbres : décor composé par morceau quand il est prêt (voir DecorCache),
    // sinon couche par couche
    const useDecor = !sk.has('terrain') && !sk.has('tapis') && !sk.has('trees');
    const P = useDecor ? decorStep(this.zoomNow * this.dpr) : 0;
    const plain: number[] = [];
    g.imageSmoothingEnabled = true;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const tex = P ? this.decor.get(this.chunks, state, cx, cy, P, far, lod) : null;
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK + 0.03, CHUNK + 0.03);
      else plain.push(cx, cy);
    }
    if (!sk.has('terrain')) for (let i = 0; i < plain.length; i += 2) {
      const cx = plain[i], cy = plain[i + 1];
      const tex = this.chunks.terrainTex(state, cx, cy, far);
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK + 0.03, CHUNK + 0.03);
    }
    g.globalAlpha = 0.9;
    if (!sk.has('tapis')) for (let i = 0; i < plain.length; i += 2) {
      const cx = plain[i], cy = plain[i + 1];
      const tex = this.chunks.tapisTex(state, cx, cy);
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
    }
    g.globalAlpha = 1;
    if (plain.length && !sk.has('trees')) {
      // les arbres sont nombreux : regroupés en quelques tracés
      const tShadow = new Path2D(), tDark = new Path2D(), tMid = new Path2D(), tLight = new Path2D();
      let trees = false;
      for (let i = 0; i < plain.length; i += 2) {
        if (!voisins) { if (addTrees(this.chunks, state, plain[i], plain[i + 1], x0 - 1, y0 - 1, x1 + 1, y1 + 1, far, lod, tShadow, tDark, tMid, tLight)) trees = true; continue; }
        // redessin d'un seul morceau : les arbres de ses huit voisins qui débordent dessus comptent aussi
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (addTrees(this.chunks, state, plain[i] + dx, plain[i + 1] + dy, x0 - 1, y0 - 1, x1 + 1, y1 + 1, far, lod, tShadow, tDark, tMid, tLight)) trees = true;
        }
      }
      if (trees) fillTrees(g, this.chunks, lod, tShadow, tDark, tMid, tLight);
    }

  }

  /**
   * Haute qualité : le sol est dessiné sur un canvas hors écran (plus large que la vue) et recopié d'une
   * pièce, au lieu de repasser à chaque image morceau par morceau (le plus gros poste du rendu à pleine
   * densité de pixels). Refait seulement quand le décor change (arbres, tapis), quand la vue sort de la marge
   * ou change de zoom, et jamais pendant que la caméra bouge (dessin direct, comme avant, puis le cache
   * est refait dès qu'elle s'arrête). Rend vrai si le sol est déjà posé sur l'écran.
   */
  private solEnCache(state: GameState, cam: Camera, x0: number, y0: number, x1: number, y1: number, lod: boolean, far: boolean, bouge: boolean): boolean {
    const g = this.g, z = this.zoomNow, dpr = this.dpr;
    const P = decorStep(z * dpr);
    const M = 128;
    const mg = M / (z * dpr);
    const W = this.canvas.width + 2 * M, H = this.canvas.height + 2 * M;
    const st = this.solAt;
    const dx = (st.x - cam.x) * z * dpr, dy = (st.y - cam.y) * z * dpr;
    // le cache sert encore (même zoom, même taille, vue dans la marge) : on suit alors SA zone, pas celle de la vue
    const base = st.ok && st.z === z && st.w === W && st.h === H && Math.abs(dx) <= M * 0.7 && Math.abs(dy) <= M * 0.7;
    const ox = base ? st.x - cam.x : 0, oy = base ? st.y - cam.y : 0;
    const zx0 = x0 + ox - mg, zy0 = y0 + oy - mg, zx1 = x1 + ox + mg, zy1 = y1 + oy + mg;
    // tous les morceaux de la zone mis en cache doivent être prêts (sinon dessin direct, couche par couche)
    const cx0 = Math.floor(zx0 / CHUNK), cy0 = Math.floor(zy0 / CHUNK);
    const cx1 = Math.floor(zx1 / CHUNK), cy1 = Math.floor(zy1 / CHUNK);
    let pret = true;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      if (P) { if (!this.decor.get(this.chunks, state, cx, cy, P, far, lod)) pret = false; }
      else if (!this.chunks.terrainTex(state, cx, cy, far) || (this.chunks.tapisTex(state, cx, cy), !this.chunks.tapisAJour(cx, cy))) pret = false;
    }
    if (!pret) return false;
    // signature de chaque morceau, et ceux qui ont changé depuis le dernier dessin du cache
    const cur = this.solCur;
    cur.n = 0;
    let nch = 0;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const v = this.decor.chunkRev(this.chunks, state, cx, cy);
      cur.cx[cur.n] = cx; cur.cy[cur.n] = cy; cur.v[cur.n++] = v;
      if (base && st.cs.get(segCle(cx, cy)) !== v) nch++;
    }
    // trop de changements pour un redessin partiel : tout est refait, sur la zone de la vue (à revérifier)
    if (base && nch > 4) {
      if (bouge) return false;
      st.ok = false;
      return this.solEnCache(state, cam, x0, y0, x1, y1, lod, far, bouge);
    }
    let ex = dx, ey = dy;
    if (!base) {
      if (bouge) return false;
      let off = this.solCanvas;
      if (!off) { off = document.createElement('canvas'); this.solCanvas = off; }
      if (off.width !== W) off.width = W;
      if (off.height !== H) off.height = H;
      const og = off.getContext('2d', { alpha: false })!;
      this.g = og;
      try {
        og.setTransform(1, 0, 0, 1, 0, 0);
        og.globalAlpha = 1;
        og.fillStyle = this.chunks.solCss;
        og.fillRect(0, 0, W, H);
        og.setTransform(dpr * z, 0, 0, dpr * z, M + dpr * (cam.w / 2 - cam.x * z), M + dpr * (cam.h / 2 - cam.y * z));
        // zone de la vue (pas celle du cache précédent)
        this.drawSol(state, x0 - mg, y0 - mg, x1 + mg, y1 + mg, lod, far);
      } finally { this.g = g; }
      st.ok = true; st.x = cam.x; st.y = cam.y; st.z = z; st.w = W; st.h = H;
      this.solRev++;
      st.cs.clear();
      // la zone de la vue est celle qui vient d'être dessinée (peut différer de la zone suivie ci-dessus)
      const ax0 = Math.floor((x0 - mg) / CHUNK), ay0 = Math.floor((y0 - mg) / CHUNK), ax1 = Math.floor((x1 + mg) / CHUNK), ay1 = Math.floor((y1 + mg) / CHUNK);
      for (let cy = ay0; cy <= ay1; cy++) for (let cx = ax0; cx <= ax1; cx++) st.cs.set(segCle(cx, cy), this.decor.chunkRev(this.chunks, state, cx, cy));
      ex = 0; ey = 0;
    } else if (nch > 0) {
      // peu de morceaux ont changé (tapis qui s'étend, arbre coupé) : seulement leur rectangle est refait
      this.solRev++;
      const og = this.solCanvas!.getContext('2d', { alpha: false })!;
      this.g = og;
      try {
        for (let i = 0; i < cur.n; i++) {
          const k = segCle(cur.cx[i], cur.cy[i]);
          if (st.cs.get(k) === cur.v[i]) continue;
          const rx = cur.cx[i] * CHUNK, ry = cur.cy[i] * CHUNK;
          og.save();
          og.setTransform(dpr * z, 0, 0, dpr * z, M + dpr * (cam.w / 2 - st.x * z), M + dpr * (cam.h / 2 - st.y * z));
          og.beginPath(); og.rect(rx, ry, CHUNK, CHUNK); og.clip();
          og.globalAlpha = 1;
          og.fillStyle = this.chunks.solCss;
          og.fillRect(rx, ry, CHUNK, CHUNK);
          this.drawSol(state, rx, ry, rx + CHUNK - 0.001, ry + CHUNK - 0.001, lod, far, true);
          og.restore();
          st.cs.set(k, cur.v[i]);
        }
      } finally { this.g = g; }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    this.solOff.x = M - Math.round(ex); this.solOff.y = M - Math.round(ey);
    // recopie différée au profit du fond gelé (voir fond) : seulement quand la couche des tentacules suit
    if (this.coucheSegsOn && !bouge && this.skip.size === 0) { this.solPend = true; return true; }
    this.poserSol();
    return true;
  }

  /** Recopie 1 pour 1 du sol en cache sur l'écran, sans lissage (voir coucheSegs). */
  private poserSol(): void {
    const g = this.g, cw = this.canvas.width, chh = this.canvas.height;
    this.solPend = false;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.solCanvas!, this.solOff.x, this.solOff.y, cw, chh, 0, 0, cw, chh);
    g.imageSmoothingEnabled = true;
  }

  /** Recopie du sol restée en attente, avant de dessiner autre chose (le repère courant est gardé). */
  private rendreSol(): void {
    if (!this.solPend) return;
    const g = this.g, tm = g.getTransform(), ga = g.globalAlpha;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    this.poserSol();
    g.setTransform(tm); g.globalAlpha = ga;
  }

  /** Le décor : tout ce qui ne change pas d'une image à l'autre, ou lentement. */
  private drawStatic(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay, lod: boolean, far: boolean, solFait = false): void {
    const g = this.g, sk = this.skip;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK);
    const cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    if (!solFait) this.drawSol(state, x0, y0, x1, y1, lod, far);
    else g.imageSmoothingEnabled = true;
    // ---- autres nœuds de ressources (gisements, veines, évents : animés, dessinés à chaque image)
    const others: number[] = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = this.chunks.chunk(state, cx, cy);
      const list = this.chunks.nodeOthers(cx, cy, c);
      if (!list.length) continue;
      const ox = cx * CHUNK, oy = cy * CHUNK;
      for (let n = 0; n < list.length; n++) {
        const i = list[n];
        const kind = c.nodeKind[i];
        if (!kind || kind === NodeKind.Arbre || c.nodeAmount[i] <= 0) continue;
        const lx = i % CHUNK, ly = (i - lx) / CHUNK;
        const wx = ox + lx, wy = oy + ly;
        if (wx < x0 - 1 || wx > x1 + 1 || wy < y0 - 1 || wy > y1 + 1) continue;
        others.push(kind, wx, wy, hash2(wx, wy, 77));
      }
    }
    // gisements animés et traces : dessinés entre le sol et les tentacules, donc pas de fond gelé
    if (this.solPend && (others.length > 0 || this.stains.length > 0 || sk.has('seg'))) this.rendreSol();
    for (let i = 0; i < others.length; i += 4) drawNode(g, others[i], others[i + 1] + 0.5, others[i + 2] + 0.5, 1, time, others[i + 3]);

    this.drawStains(time, x0, y0, x1, y1);
    if (!sk.has('seg')) this.drawSegments(state, x0, y0, x1, y1, time, lod);
    if (!sk.has('brain')) this.drawBrain(state, time);
    this.rendreSol();
    if (!sk.has('org')) this.drawOrgans(state, x0, y0, x1, y1, time, ov);
  }

  // ------------------------------------------------------------ tentacules
  /** Traces laissées par les morts : s'effacent en quelques secondes. */
  private drawStains(time: number, x0: number, y0: number, x1: number, y1: number): void {
    const st = this.stains;
    if (!st.length) return;
    while (st.length && time - st[0].t > STAIN_LIFE) st.shift();
    if (this.zoomNow < 11) return;
    const g = this.g;
    for (const d of st) {
      if (d.x < x0 - 2 || d.x > x1 + 2 || d.y < y0 - 2 || d.y > y1 + 2) continue;
      const a = Math.max(0, 1 - (time - d.t) / STAIN_LIFE);
      const k = d.big ? 2.4 : 1;
      g.globalAlpha = a * 0.55;
      g.fillStyle = d.humain ? '#0c1016' : tc('#5a1848');
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const hh = hash2(Math.floor(d.x * 7) + i, Math.floor(d.y * 7), 5);
        const an = i * 1.26 + hh * 2, r = (0.12 + hh * 0.2) * k;
        const X = d.x + Math.cos(an) * 0.22 * k, Y = d.y + Math.sin(an) * 0.22 * k;
        g.moveTo(X + r, Y); g.arc(X, Y, r, 0, TAU);
      }
      g.fill();
      if (d.humain) {
        g.fillStyle = '#6f87a8';
        g.fillRect(d.x - 0.16 * k, d.y - 0.05 * k, 0.14 * k, 0.07 * k);
        g.fillRect(d.x + 0.06 * k, d.y + 0.08 * k, 0.1 * k, 0.06 * k);
      }
    }
    g.globalAlpha = 1;
  }

  /**
   * Cadence du cerveau, à chaque image : la phase du battement est cumulée (sa vitesse change
   * pendant un assaut ou sous 35 % de vie sans saut), et l'arrivée de matière est repérée en
   * comparant la somme de stats.absorbed d'une image à l'autre.
   */
  private pace(state: GameState, time: number): void {
    const k = (brainR(state) + 0.5) / 1.5;
    const b = state.brain;
    const frac = fractionVie(b.hp, b.maxHp);
    // Effets réduits : le battement reste lent et régulier (ni accélération d'assaut, ni arythmie de blessure)
    const doux = this.calm || this.reduced;
    const rate = doux ? cadenceCerveau(k, false, 1, 0) : cadenceCerveau(k, !!state.waves && state.waves.phase === 'assaut', frac, Math.sin(time * 2.3) * Math.sin(time * 0.83));
    const cible = stadeValide(state.evo.stage);
    const dt = this.beatT < 0 ? 0 : Math.max(0, Math.min(0.25, time - this.beatT));
    this.stadeF = this.stadeF < 0 ? cible : stadeAffiche(this.stadeF, cible, dt);
    this.beatRate = rate;
    this.beatT = time;
    // stade 4 : battement, filaments et yeux figés en pause et en Effets réduits
    if (!cerveauFige(this.stadeF, this.calm, this.reduced, this.enPause)) this.beatPh += dt * rate;
    const ab = state.stats ? state.stats.absorbed : null;
    if (ab) {
      let n = 0;
      for (let i = 0; i < ITEM_ORDER.length; i++) n += ab[ITEM_ORDER[i]] || 0;
      // au plus un éclat par demi-seconde : une grosse base livre à chaque tic
      if (this.absorbedPrev >= 0 && n > this.absorbedPrev && time - this.flashAt > 0.55) this.flashAt = time;
      this.absorbedPrev = n;
    }
  }

  private drawGrowth(state: GameState, time: number): void {
    const g = this.g;
    this.drawSwells(state, time);
    if (!state.growth.length) return;
    g.strokeStyle = tc('rgba(232,106,160,0.55)');
    g.lineWidth = 0.1; g.lineCap = 'round'; g.lineJoin = 'round';
    g.setLineDash([0.02, 0.3]);
    g.beginPath();
    for (const job of state.growth) {
      for (let i = Math.max(0, job.index - 1); i < job.path.length; i++) {
        const p = job.path[i];
        if (i === Math.max(0, job.index - 1)) g.moveTo(p.x + 0.5, p.y + 0.5); else g.lineTo(p.x + 0.5, p.y + 0.5);
      }
    }
    g.stroke();
    g.setLineDash([]);
    // bout qui pousse : un bourgeon avance vers la prochaine tuile
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    // segments qui viennent de pousser : ils gonflent pendant SWELL_T (voir drawSwells)
    if (!this.lowDetail) for (const job of state.growth) {
      const seen = this.jobSeen.get(job);
      this.jobSeen.set(job, job.index);
      if (seen === undefined || job.index <= seen || job.index - seen > 4) continue;
      for (let i = seen; i < job.index && i < job.path.length; i++) {
        const p = job.path[i];
        let px: number, py: number;
        if (i > 0) { px = job.path[i - 1].x + 0.5; py = job.path[i - 1].y + 0.5; }
        else if (job.fromKey === -1) { px = Math.max(bx - this.br, Math.min(bx + this.br, p.x + 0.5)); py = Math.max(by - this.br, Math.min(by + this.br, p.y + 0.5)); }
        else { px = tkeyX(job.fromKey) + 0.5; py = tkeyY(job.fromKey) + 0.5; }
        if (this.swells.length > 40) this.swells.shift();
        this.swells.push({ x: p.x + 0.5, y: p.y + 0.5, px, py, t: time });
      }
    }
    const stem = new Path2D(), bud = new Path2D(), halo = new Path2D();
    const br = 0.2 + Math.sin(time * 9) * 0.035;
    for (const job of state.growth) {
      if (job.index >= job.path.length) continue;
      const to = job.path[job.index];
      const tx = to.x + 0.5, ty = to.y + 0.5;
      let fx: number, fy: number;
      if (job.index > 0) { fx = job.path[job.index - 1].x + 0.5; fy = job.path[job.index - 1].y + 0.5; }
      else if (job.fromKey === -1) { fx = Math.max(bx - this.br, Math.min(bx + this.br, tx)); fy = Math.max(by - this.br, Math.min(by + this.br, ty)); }
      else { fx = tkeyX(job.fromKey) + 0.5; fy = tkeyY(job.fromKey) + 0.5; }
      const f = Math.max(0, Math.min(1, job.progress / TENTACLE.growTicks));
      const X = fx + (tx - fx) * f, Y = fy + (ty - fy) * f;
      stem.moveTo(fx, fy); stem.lineTo(X, Y);
      bud.moveTo(X + br, Y); bud.arc(X, Y, br, 0, TAU);
      halo.moveTo(X + 0.46, Y); halo.arc(X, Y, 0.46, 0, TAU);
    }
    g.fillStyle = tc('rgba(255,143,192,0.16)'); g.fill(halo);
    g.strokeStyle = OUTLINE; g.lineWidth = SEG_W[1] * 0.6 + 0.13; g.stroke(stem);
    g.strokeStyle = '#8fd47a'; g.lineWidth = SEG_W[1] * 0.6; g.stroke(stem);
    g.fillStyle = '#c4f0a0'; g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
    g.fill(bud); g.stroke(bud);
  }

  /**
   * Segment neuf qui gonfle : un trait clair, d'abord fin, s'élargit jusqu'à la largeur du
   * tentacule en SWELL_T en s'effaçant (passe animée, par-dessus la texture du morceau). Le bout
   * qui pousse est tracé plus fin que le tentacule : le segment neuf prend sa largeur en arrivant.
   */
  private drawSwells(state: GameState, time: number): void {
    const sw = this.swells;
    if (!sw.length) return;
    while (sw.length && time - sw[0].t > DUREE_DURCISSEMENT) sw.shift();
    if (!sw.length || this.zoomNow < 9) return;
    const g = this.g;
    g.lineCap = 'round';
    const lw = largeurTentacule(1, this.tstyle.stade);
    for (const q of sw) {
      const e = Math.max(0, (time - q.t) / SWELL_T);
      if (e >= 1) continue;
      // un coeur clair qui s'élargit du fil à toute la largeur, en s'effaçant (le tentacule « se remplit »)
      g.globalAlpha = 0.9 * (1 - e * e);
      g.strokeStyle = tc('#ffc4e2'); g.lineWidth = lw * (0.25 + 0.85 * e);
      g.beginPath(); g.moveTo(q.px, q.py); g.lineTo(q.x, q.y); g.stroke();
    }
    // bout vert tendre qui durcit : du milieu du segment neuf vers son bout, de plus en plus pâle
    g.strokeStyle = '#9be07a'; g.lineWidth = lw * 0.9;
    for (const q of sw) {
      const a = alphaVert(time - q.t);
      if (a <= 0.02) continue;
      g.globalAlpha = a;
      g.beginPath(); g.moveTo((q.px + q.x) / 2, (q.py + q.y) / 2); g.lineTo(q.x, q.y); g.stroke();
    }
    g.globalAlpha = 1;
    void state;
  }

  /**
   * Tracés des chaînes de segments dans la zone donnée : [coupés, grosseur 1, 2, 3].
   * `live` : seulement les segments coupés (dessinés à chaque image) ; sinon seulement les reliés (mis en cache).
   * Seuls les segments de la zone sont visités (index par morceau) : une chaîne part de son bout,
   * ou du premier segment de la zone quand son enfant principal est hors de la zone. Ce qui change
   * par rapport à un parcours de toutes les chaînes est à plus de deux tuiles du bord de la zone,
   * donc jamais visible (la zone déborde de deux tuiles de ce qui est montré).
   */
  private chainPaths(state: GameState, x0: number, y0: number, x1: number, y1: number, live: boolean): Path2D[] {
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const segs = state.segments, idx = this.segIdx, primary = idx.primary;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5, br = this.br;
    const vis = (x: number, y: number): boolean => x > x0 && x < x1 && y > y0 && y < y1;
    const walk = (k: number, s0: Segment): void => {
      if (s0.connected === live || s0.aerien === true) return; // pas le bon lot (une liane aérienne se dessine à part, jamais dans la texture)
      if (!vis(s0.x + 0.5, s0.y + 0.5)) return;
      const pk = primary.get(k);
      if (pk !== undefined) {
        // pas un bout de chaîne : on n'en part que si l'enfant principal est hors de la zone
        const kid = segs.get(pk);
        if (kid && vis(kid.x + 0.5, kid.y + 0.5)) return;
      }
      const lv = s0.level < 1 ? 1 : s0.level > 3 ? 3 : s0.level;
      const p = paths[s0.connected ? lv : 0];
      let cur = s0, ck = k, pen = false;
      for (;;) {
        const cx = cur.x + 0.5, cy = cur.y + 0.5;
        let px: number, py: number;
        const par = cur.parent === -1 ? undefined : segs.get(cur.parent);
        if (cur.parent === -1) { px = (cur.ancre === true ? cx : Math.max(bx - br, Math.min(bx + br, cx))); py = (cur.ancre === true ? cy : Math.max(by - br, Math.min(by + br, cy))); }
        else if (par) { px = par.x + 0.5; py = par.y + 0.5; }
        else { px = tkeyX(cur.parent) + 0.5; py = tkeyY(cur.parent) + 0.5; }
        if (vis(cx, cy) || vis(px, py)) {
          if (!pen) { p.moveTo(cx, cy); pen = true; }
          // coins arrondis : on vise le milieu de chaque arête, le centre de la tuile sert de point de contrôle
          p.quadraticCurveTo(cx, cy, (cx + px) / 2, (cy + py) / 2);
        } else break; // sortie de la zone : si la chaîne y revient, elle repart de là
        if (!par || primary.get(cur.parent) !== ck) { p.lineTo(px, py); break; }
        ck = cur.parent; cur = par;
      }
    };
    if (live) {
      const ks = idx.cutKeys, ss = idx.cutSegs;
      for (let i = 0; i < ks.length; i++) walk(ks[i], ss[i]);
    } else {
      const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const b = idx.buckets.get(segChunkKey(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.keys.length; i++) walk(b.keys[i], b.segs[i]);
      }
    }
    return paths;
  }

  /** Les tentacules reliés d'un morceau, dessinés une fois sur un canvas hors écran. */
  private buildSegTex(state: GameState, cx: number, cy: number, reuse: HTMLCanvasElement | null, tp: number): HTMLCanvasElement {
    const canvas = reuse ?? document.createElement('canvas');
    const size = CHUNK * tp;
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const g = canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const paths = this.chainPaths(state, ox - 2, oy - 2, ox + CHUNK + 2, oy + CHUNK + 2, false);
    g.setTransform(tp, 0, 0, tp, -ox * tp, -oy * tp);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const st = this.tstyle;
    const W = [0, largeurTentacule(1, st.stade), largeurTentacule(2, st.stade), largeurTentacule(3, st.stade)];
    const sty = paramsStyle(styleCourant());
    if (sty.id === 'neon' && st.motif === 'classique') {
      // Néon : tube sombre au bord lumineux et au coeur vif (la lueur vient du post-traitement)
      const T = sty.tentacule;
      this.bioDernier = null;
      // halo cuit dans la texture (gratuit à l'écran) : deux traits larges et pâles sous le tube
      g.strokeStyle = tc(T.bord!);
      g.globalAlpha = 0.09; for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] + 0.8; g.stroke(paths[lv]); }
      g.globalAlpha = 0.2; for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] + 0.42; g.stroke(paths[lv]); }
      g.globalAlpha = 1;
      for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] + 0.1; g.stroke(paths[lv]); }
      for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = tc(T.corps!); g.lineWidth = W[lv] * 0.72; g.stroke(paths[lv]); }
      for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = tc(T.coeur!); g.globalAlpha = 0.55 + 0.15 * lv; g.lineWidth = Math.max(0.05, W[lv] * 0.2); g.stroke(paths[lv]); }
      g.globalAlpha = 1;
      return canvas;
    }
    for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = sty.contour; g.lineWidth = W[lv] + sty.contourPlus; g.stroke(paths[lv]); }
    this.bioDernier = null;
    if (st.motif !== 'classique') {
      // motif cosmétique (tentacules.ts / motifsTentacules.ts) : remplace les détails du stade
      dessinerMotifTentacule(g, st.motif, paths, W, ['', tc(SEG_COL[1]), tc(SEG_COL[2]), tc(SEG_COL[3])], this.pal.mode);
      if (st.motif === 'bio') this.bioDernier = tracerPointsBio(paths);
      return canvas;
    }
    // détails du bord, en lots (un tracé par grosseur) : épines au stade 3, bulbes au stade 4
    if (st.epines) {
      g.lineCap = 'butt';
      g.setLineDash([0.07, 0.25]);
      for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = OUTLINE; g.lineWidth = W[lv] + 0.22; g.stroke(paths[lv]); }
      g.setLineDash([0.05, 0.27]); g.lineDashOffset = -0.01;
      for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = tc('#d8679f'); g.lineWidth = W[lv] + 0.17; g.stroke(paths[lv]); }
      g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'round';
    }
    if (st.veines) {
      g.setLineDash([0.01, 0.43]);
      for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = OUTLINE; g.lineWidth = W[lv] + 0.3; g.stroke(paths[lv]); }
      for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = tc('#e8709f'); g.lineWidth = W[lv] + 0.2; g.stroke(paths[lv]); }
      g.setLineDash([]);
    }
    for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = tc(SEG_COL[lv]); g.lineWidth = W[lv]; g.stroke(paths[lv]); }
    if (sty.tentacule.hachure) {
      // Encre : hachures à la plume en travers du tentacule, et un trait d'ombre sur le dessous
      g.lineCap = 'butt'; g.setLineDash([0.035, 0.1]);
      g.strokeStyle = 'rgba(30,20,12,0.5)';
      for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] * 0.8; g.stroke(paths[lv]); }
      g.setLineDash([]); g.lineCap = 'round';
    }
    g.strokeStyle = tc('rgba(255,170,210,0.28)');
    for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] * 0.3; g.stroke(paths[lv]); }
    if (st.anneaux) {
      // anneaux : des barres sombres en travers du tentacule
      g.lineCap = 'butt'; g.setLineDash([0.06, 0.22]);
      g.strokeStyle = tc('rgba(40,6,28,0.4)');
      for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] * 0.9; g.stroke(paths[lv]); }
      g.setLineDash([]); g.lineCap = 'round';
    }
    if (st.epines) {
      // écailles : de fines stries sombres en travers
      g.lineCap = 'butt'; g.setLineDash([0.04, 0.17]);
      g.strokeStyle = 'rgba(30,5,25,0.26)';
      for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] * 0.72; g.stroke(paths[lv]); }
      g.setLineDash([]); g.lineCap = 'round';
    }
    if (st.veines) {
      // veines lumineuses : un halo et un fil chaud au milieu
      g.strokeStyle = 'rgba(255,170,110,0.2)';
      for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] * 0.5; g.stroke(paths[lv]); }
      g.strokeStyle = 'rgba(255,226,150,0.75)';
      for (let lv = 1; lv <= 3; lv++) { g.lineWidth = W[lv] * 0.16; g.stroke(paths[lv]); }
    }
    return canvas;
  }

  /**
   * Une jonction vient d'aboutir : là où deux voisins étaient parent et enfant et ne le sont
   * plus (le courant s'est inversé), on garde un lien purement visuel pour que le trait reste continu.
   */
  noteJoin(state: GameState): void {
    const prev = this.prevParent;
    if (!prev.size) return;
    const segs = state.segments;
    for (const [k, was] of prev) {
      if (was === -1) continue;
      const a = segs.get(k), b = segs.get(was);
      if (!a || !b || a.parent === was || b.parent === k) continue;
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) continue;
      this.links.set(k, was);
    }
  }

  private drawSegments(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, lod: boolean): void {
    const g = this.g;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const far = this.zoomNow < 8.5;
    if (!this.lowDetail) this.lowSince = -1; else if (this.lowSince < 0) this.lowSince = this.segFrame;
    this.tstyle = styleTentacule({ stade: state.evo ? state.evo.stage : 1, zoom: this.zoomNow, lowDetail: this.lowDetail, ronces: state.evo && state.evo.mods ? (state.evo.mods as { thorns?: number }).thorns : 0, motif: motifCourant() });
    const rooted: number[] = [];
    const hurt: number[] = [];
    let autoPath: Path2D | null = null;
    const segs = state.segments;
    // index par morceau et enfant principal : refaits seulement quand le réseau change (voir SegIndex)
    const idx = this.segIdx;
    idx.sync(state, this.br, this.frameNo);
    // tant qu'une jonction est en route, on retient qui est le parent de qui (voir noteJoin)
    let joining = false;
    for (const j of state.growth) if ((j as { join?: number }).join !== undefined) { joining = true; break; }
    const prevParent = this.prevParent;
    if (joining) { prevParent.clear(); for (const [k, s0] of segs) prevParent.set(k, s0.parent); }
    else if (prevParent.size && state.tick - this.prevParentTick > 60) prevParent.clear();
    if (joining) this.prevParentTick = state.tick;
    const sigs = idx.sigs;
    const vis = (x: number, y: number): boolean => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < y1 + 2;
    const anyCut = idx.cutKeys.length > 0;
    // ventouses, barres de vie et nervures : seulement les morceaux visibles, lus en direct
    {
      const cx0 = Math.floor((x0 - 2) / CHUNK), cy0 = Math.floor((y0 - 2) / CHUNK), cx1 = Math.floor((x1 + 2) / CHUNK), cy1 = Math.floor((y1 + 2) / CHUNK);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const b = idx.buckets.get(segChunkKey(cx, cy));
        if (!b) continue;
        const bs = b.segs;
        for (let i = 0; i < bs.length; i++) {
          const s0 = bs[i];
          const sx = s0.x + 0.5, sy = s0.y + 0.5;
          if (!vis(sx, sy)) continue;
          idx.changed(b, i);
          if (s0.rooted) rooted.push(sx, sy);
          if (s0.hp < s0.maxHp) hurt.push(sx, sy, s0.hp / s0.maxHp);
          if (!lod && (s0 as { auto?: boolean }).auto) {
            // nervure claire : ce segment a été poussé par un nodule
            let ax: number, ay: number;
            if (s0.parent === -1) { ax = (s0.ancre === true ? sx : Math.max(bx - this.br, Math.min(bx + this.br, sx))); ay = (s0.ancre === true ? sy : Math.max(by - this.br, Math.min(by + this.br, sy))); }
            else { ax = tkeyX(s0.parent) + 0.5; ay = tkeyY(s0.parent) + 0.5; }
            if (!autoPath) autoPath = new Path2D();
            autoPath.moveTo(sx, sy); autoPath.lineTo((sx + ax) / 2, (sy + ay) / 2);
          }
        }
      }
    }
    // tentacules reliés : un canvas par morceau, redessiné seulement quand son réseau change
    // (ou quand sa résolution change : en vue éloignée, pas plus de pixels que l'écran n'en montre,
    // une grande texture réduite à chaque image coûte cher)
    const step = decorStep(this.zoomNow * this.dpr);
    const tp = step && step < SEG_TP ? step : SEG_TP;
    this.segFrame++;
    let built = 0;
    const tex = this.segTex;
    // Haute qualité : les textures de tentacules sont réunies sur une couche hors écran (voir coucheSegs)
    const couche = !this.lowDetail && this.coucheSegsOn;
    if (!couche) this.rendreSol();
    const mgc = couche ? SEGS_MARGE / (this.zoomNow * this.dpr) : 0;
    const ccx0 = Math.floor((x0 - 1 - mgc) / CHUNK), ccy0 = Math.floor((y0 - 1 - mgc) / CHUNK), ccx1 = Math.floor((x1 + 1 + mgc) / CHUNK), ccy1 = Math.floor((y1 + 1 + mgc) / CHUNK);
    const lc = this.segLst;
    lc.n = 0;
    for (let cy = ccy0; cy <= ccy1; cy++) for (let cx = ccx0; cx <= ccx1; cx++) {
      const ck = (cx + 4096) * 8192 + (cy + 4096);
      const sig = sigs.get(ck);
      let t = tex.get(ck);
      if (sig === undefined) {
        if (t) tex.delete(ck);
        if (couche) { lc.cx[lc.n] = cx; lc.cy[lc.n] = cy; lc.cv[lc.n] = null; lc.v[lc.n++] = 0; }
        continue;
      }
      // une texture détaillée n'est pas refaite pour perdre ses détails (zoom éloigné, qualité qui baisse) :
      // refaire tout le décor au moment où la machine peine coûterait plus que ça ne rend ; en qualité
      // réduite durable, elle est refaite sans détails au fil des images
      const cle = this.tstyle.cle;
      const garde = t !== undefined && t.st !== cle && (t.st >> 4) === (cle >> 4) && (t.st & 8) !== 0 && (cle & 8) === 0
        && !(this.lowSince >= 0 && this.segFrame - this.lowSince > 600);
      if (!t || ((t.sig !== sig || t.tp !== tp || (t.st !== cle && !garde)) && built < (this.lowDetail ? 1 : 2))) {
        built++;
        const canvas = this.buildSegTex(state, cx, cy, t ? t.canvas : null, tp);
        if (t) { t.sig = sig; t.tp = tp; t.st = this.tstyle.cle; t.bio = this.bioDernier; } else { t = { canvas, sig, used: 0, tp, st: this.tstyle.cle, bio: this.bioDernier }; tex.set(ck, t); }
      }
      t.used = this.segFrame;
      if (couche) {
        lc.cx[lc.n] = cx; lc.cy[lc.n] = cy; lc.cv[lc.n] = t.canvas; lc.v[lc.n++] = ((Math.imul(t.sig, 3266489917) + t.tp * 31 + t.st) >>> 0) || 1;
      } else g.drawImage(t.canvas, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
    }
    if (couche) {
      const fx = this.signatureFixes(state, x0 - mgc, y0 - mgc, x1 + mgc, y1 + mgc, time, 0);
      this.coucheSegs(state, x0 - mgc, y0 - mgc, x1 + mgc, y1 + mgc, fx, ccx0 + 1, ccy0 + 1, ccx1 - 1, ccy1 - 1);
    }
    // motif Bioluminescent : points lumineux qui défilent (fixes en Effets réduits), par-dessus les textures
    if (this.tstyle.motif === 'bio') {
      const ph = this.calm || this.reduced ? 0 : time * 0.9;
      for (let cy = ccy0; cy <= ccy1; cy++) for (let cx = ccx0; cx <= ccx1; cx++) {
        const tb = tex.get((cx + 4096) * 8192 + (cy + 4096));
        if (tb && tb.bio) dessinerPointsBio(g, tb.bio, ph, this.pal.mode);
      }
    }
    if (tex.size > 20) for (const [ck, t] of tex) if (this.segFrame - t.used > 90) tex.delete(ck);
    while (tex.size > 40) {
      let oldK = 0, old = Infinity;
      for (const [ck, t] of tex) if (t.used < old) { old = t.used; oldK = ck; }
      tex.delete(oldK);
    }
    const paths = anyCut ? this.chainPaths(state, x0 - 2, y0 - 2, x1 + 2, y1 + 2, true) : null;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // liens visuels des raccourcis : deux voisins soudés qui ne sont pas parent et enfant
    if (this.links.size) {
      const lp = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      let any = false;
      for (const [ka, kb] of this.links) {
        const a = segs.get(ka), b = segs.get(kb);
        if (!a || !b || !a.connected || !b.connected || a.parent === kb || b.parent === ka) { this.links.delete(ka); continue; }
        if (!vis(a.x + 0.5, a.y + 0.5)) continue;
        const lv = Math.max(1, Math.min(3, Math.min(a.level, b.level)));
        lp[lv].moveTo(a.x + 0.5, a.y + 0.5); lp[lv].lineTo(b.x + 0.5, b.y + 0.5);
        any = true;
      }
      if (any) {
        const stl = this.tstyle.stade;
        for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = OUTLINE; g.lineWidth = largeurTentacule(lv, stl) + 0.13; g.stroke(lp[lv]); }
        for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = tc(SEG_COL[lv]); g.lineWidth = largeurTentacule(lv, stl); g.stroke(lp[lv]); }
      }
    }
    // segments coupés du cerveau : gris, hachés, et ils clignotent car ils vont mourir
    if (paths) {
      if (!far) { g.strokeStyle = OUTLINE; g.lineWidth = 0.34; g.stroke(paths[0]); }
      g.strokeStyle = '#4a3c47'; g.lineWidth = 0.21; g.stroke(paths[0]);
      const bl = 0.5 + Math.sin(time * 5) * 0.5;
      g.strokeStyle = `rgba(${170 + Math.round(bl * 70)},${150 - Math.round(bl * 40)},${160 - Math.round(bl * 60)},${0.75 + bl * 0.25})`;
      g.lineWidth = 0.13;
      if (!far) g.setLineDash([0.3, 0.22]);
      g.stroke(paths[0]);
      g.setLineDash([]);
    }
    if (autoPath) {
      g.strokeStyle = tc('rgba(255,214,238,0.5)'); g.lineWidth = 0.07;
      g.setLineDash([0.16, 0.34]);
      g.stroke(autoPath);
      g.setLineDash([]);
    }
    // rétractation : un segment de nodule qui disparaît laisse une bouffée qui se referme
    // (comparé d'un balayage de l'index au suivant : un segment retiré force un balayage)
    if (idx.auto !== this.autoPrev) {
      if (this.autoTick >= 0 && state.tick >= this.autoTick && state.tick - this.autoTick < 90) {
        let n = 0;
        for (const k of this.autoPrev) {
          if (idx.auto.has(k) || n >= 60) continue;
          n++;
          this.puffs.push({ x: tkeyX(k) + 0.5, y: tkeyY(k) + 0.5, t: time });
        }
      }
      this.autoPrev = idx.auto;
    }
    this.autoTick = state.tick;
    // qualité réduite, vue lointaine : le trait de débit est posé dans le décor (rafraîchi deux fois
    // par seconde) au lieu d'être refait à chaque image
    if (this.lowDetail && lod && !this.skip.has('debit')) {
      let act: Path2D | null = null;
      const cx0 = Math.floor((x0 - 2) / CHUNK), cy0 = Math.floor((y0 - 2) / CHUNK), cx1 = Math.floor((x1 + 2) / CHUNK), cy1 = Math.floor((y1 + 2) / CHUNK);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const b = idx.buckets.get(segChunkKey(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.segs.length; i++) {
          const s0 = b.segs[i];
          if (!s0.item || !s0.connected) continue;
          const sx = s0.x + 0.5, sy = s0.y + 0.5;
          if (!vis(sx, sy)) continue;
          if (!act) act = new Path2D();
          act.moveTo(sx, sy);
          if (s0.parent === -1) act.lineTo((s0.ancre === true ? sx : Math.max(bx - this.br, Math.min(bx + this.br, sx))), (s0.ancre === true ? sy : Math.max(by - this.br, Math.min(by + this.br, sy))));
          else act.lineTo(tkeyX(s0.parent) + 0.5, tkeyY(s0.parent) + 0.5);
        }
      }
      if (act) { g.strokeStyle = tc('rgba(255,226,242,0.75)'); g.lineWidth = Math.max(0.16, 1.7 / this.zoomNow); g.stroke(act); }
    }
    // ventouses des segments enracinés
    if (rooted.length) {
      g.strokeStyle = tc('#ff9ac6'); g.lineWidth = 0.07;
      g.fillStyle = tc('rgba(194,69,127,0.35)');
      g.beginPath();
      const r = 0.36 + Math.sin(time * 5) * 0.035;
      for (let i = 0; i < rooted.length; i += 2) { g.moveTo(rooted[i] + r, rooted[i + 1]); g.arc(rooted[i], rooted[i + 1], r, 0, TAU); }
      g.fill(); g.stroke();
    }
    this.hurt = hurt;
  }

  /**
   * Ce qui peut rejoindre la couche des tentacules (Haute) : halo du cerveau, socles des organes, contours de secteur.
   * Rend la signature de la couche (textures + ces éléments) ; fixesVoulus dit lesquels sont posés. Le halo reste en
   * direct pendant la croissance du cerveau (il change à chaque image).
   */
  private signatureFixes(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, h: number): number {
    const fv = this.fixesVoulus, sk = this.skip, ov = this.ovNow;
    const R = brainR(state);
    const ga = time - this.growAt;
    fv.k = (R + 0.5) / 1.5;
    fv.halo = !(ga >= 0 && ga < 1.1) && !sk.has('brain');
    const far = this.zoomNow < (this.touchView ? FAR_ZOOM_TOUCH : FAR_ZOOM);
    fv.bases = !far && !sk.has('socle') && !sk.has('org');
    fv.sect = !sk.has('org');
    h = (Math.imul(h ^ (fv.halo ? Math.round(fv.k * 1000) : 7), 2246822519) + (fv.bases ? 3 : 5) + (fv.sect ? 11 : 13)) >>> 0;
    if (fv.bases || fv.sect) {
      const rg = ov ? ov.rangeOrgan : undefined;
      h = (Math.imul(h ^ ((rg as number) | 0), 3266489917) + 1) >>> 0;
      for (const o of state.organs.values()) {
        if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
        const def = ORGANS[o.type];
        const sec = def.sector && o.connected ? organSector(state, o.type) : 0;
        h = (Math.imul(h ^ (o.x * 7919 + o.y * 104729 + (o.building > 0 ? 1 : 0) + (o.connected ? 2 : 0)), 2654435761) + sec * 977 + o.type.length) >>> 0;
      }
    }
    return h;
  }

  /** Pose sur la couche (déjà en repère monde) les éléments fixes voulus : halo, socles, secteurs. */
  private poserFixes(og: CanvasRenderingContext2D, state: GameState, x0: number, y0: number, x1: number, y1: number): void {
    const fv = this.fixesVoulus, g = this.g;
    if (fv.halo) {
      og.save();
      og.translate(state.brain.x + 0.5, state.brain.y + 0.5); og.scale(fv.k, fv.k);
      og.fillStyle = this.glow(false);
      og.beginPath(); og.arc(0, 0, 3.4, 0, TAU); og.fill();
      og.restore();
    }
    this.g = og;
    try {
      if (fv.bases) this.drawBases(state, x0, y0, x1, y1);
      if (fv.sect) {
        const ov = this.ovNow;
        let sectors: Path2D | null = null;
        for (const o of state.organs.values()) {
          if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
          const def = ORGANS[o.type];
          if (!def.sector || !o.connected || (ov && ov.rangeOrgan === o.id)) continue;
          const sector = organSector(state, o.type);
          if (sector <= 0) continue;
          if (!sectors) sectors = new Path2D();
          sectors.moveTo(o.x + 0.5 + sector, o.y + 0.5); sectors.arc(o.x + 0.5, o.y + 0.5, sector, 0, TAU);
        }
        if (sectors) {
          og.strokeStyle = tc('rgba(255,170,215,0.2)'); og.lineWidth = 0.06;
          og.setLineDash([0.5, 0.5]);
          og.stroke(sectors);
          og.setLineDash([]);
        }
      }
    } finally { this.g = g; }
  }

  /**
   * Haute qualité : les textures de tentacules des morceaux visibles (et d'une marge) sont posées sur une couche
   * transparente hors écran, recopiée d'une pièce tant que rien ne change. Refaite seulement quand une texture
   * change, quand le zoom change ou que la vue sort de la marge ; pendant que la caméra bouge, les textures
   * sont posées directement, comme avant.
   */
  private coucheSegs(state: GameState, x0: number, y0: number, x1: number, y1: number, fx: number, vcx0: number, vcy0: number, vcx1: number, vcy1: number): void {
    const g = this.g, z = this.zoomNow, dpr = this.dpr, lc = this.segLst, v = this.vue;
    const M = SEGS_MARGE;
    const W = this.canvas.width + 2 * M, H = this.canvas.height + 2 * M;
    const st = this.segsAt;
    const dx = (st.x - v.x) * z * dpr, dy = (st.y - v.y) * z * dpr;
    const base = st.ok && st.z === z && st.w === W && st.h === H && st.fx === fx && Math.abs(dx) <= M * 0.7 && Math.abs(dy) <= M * 0.7;
    // morceaux dont la texture a changé depuis la dernière fois (ou qui ont perdu leurs tentacules)
    let nch = 0;
    if (base) for (let i = 0; i < lc.n; i++) if ((st.cs.get(segCle(lc.cx[i], lc.cy[i])) || 0) !== lc.v[i]) nch++;
    if (!base || nch > 4) {
      if (v.bouge) {
        // caméra en mouvement : dessin direct des textures de la vue
        st.ok = false;
        this.rendreSol();
        for (let i = 0; i < lc.n; i++) if (lc.cv[i] && lc.cx[i] >= vcx0 && lc.cx[i] <= vcx1 && lc.cy[i] >= vcy0 && lc.cy[i] <= vcy1) g.drawImage(lc.cv[i]!, lc.cx[i] * CHUNK, lc.cy[i] * CHUNK, CHUNK, CHUNK);
        return;
      }
      let off = this.segsCanvas;
      if (!off) { off = document.createElement('canvas'); this.segsCanvas = off; }
      if (off.width !== W) off.width = W;
      if (off.height !== H) off.height = H;
      const og = off.getContext('2d')!;
      og.setTransform(1, 0, 0, 1, 0, 0);
      og.clearRect(0, 0, W, H);
      og.setTransform(dpr * z, 0, 0, dpr * z, M + dpr * (v.w / 2 - v.x * z), M + dpr * (v.h / 2 - v.y * z));
      for (let i = 0; i < lc.n; i++) if (lc.cv[i]) og.drawImage(lc.cv[i]!, lc.cx[i] * CHUNK, lc.cy[i] * CHUNK, CHUNK, CHUNK);
      this.poserFixes(og, state, x0, y0, x1, y1);
      st.ok = true; st.x = v.x; st.y = v.y; st.z = z; st.w = W; st.h = H; st.fx = fx;
      this.segsRev++;
      st.cs.clear();
      for (let i = 0; i < lc.n; i++) if (lc.v[i]) st.cs.set(segCle(lc.cx[i], lc.cy[i]), lc.v[i]);
    } else if (nch > 0) {
      // peu de morceaux ont changé : seulement leur rectangle est refait (texture, halo, socles, secteurs)
      const og = this.segsCanvas!.getContext('2d')!;
      this.segsRev++;
      for (let i = 0; i < lc.n; i++) {
        const k = segCle(lc.cx[i], lc.cy[i]);
        if ((st.cs.get(k) || 0) === lc.v[i]) continue;
        og.save();
        og.setTransform(dpr * z, 0, 0, dpr * z, M + dpr * (v.w / 2 - st.x * z), M + dpr * (v.h / 2 - st.y * z));
        og.beginPath(); og.rect(lc.cx[i] * CHUNK, lc.cy[i] * CHUNK, CHUNK, CHUNK); og.clip();
        og.clearRect(lc.cx[i] * CHUNK, lc.cy[i] * CHUNK, CHUNK, CHUNK);
        if (lc.cv[i]) og.drawImage(lc.cv[i]!, lc.cx[i] * CHUNK, lc.cy[i] * CHUNK, CHUNK, CHUNK);
        this.poserFixes(og, state, x0, y0, x1, y1);
        og.restore();
        if (lc.v[i]) st.cs.set(k, lc.v[i]); else st.cs.delete(k);
      }
    }
    const ex = (st.x - v.x) * z * dpr, ey = (st.y - v.y) * z * dpr;
    const fv = this.fixesVoulus;
    this.cuit.halo = fv.halo; this.cuit.bases = fv.bases; this.cuit.sect = fv.sect;
    const tm = g.getTransform();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const cw = this.canvas.width, chh = this.canvas.height;
    const gx = M - Math.round(ex), gy = M - Math.round(ey);
    if (this.solPend) this.poserFond(gx, gy, cw, chh);
    else {
      g.imageSmoothingEnabled = false;
      g.drawImage(this.segsCanvas!, gx, gy, cw, chh, 0, 0, cw, chh);
      g.imageSmoothingEnabled = true;
    }
    g.setTransform(tm);
  }

  /**
   * Pose le sol (en attente) puis la couche des tentacules. Quand rien n'a changé depuis l'image d'avant (mêmes
   * versions du sol et de la couche, mêmes décalages), les deux sont réunies une fois dans le fond, puis une seule
   * recopie opaque suffit à chaque image.
   */
  private poserFond(gx: number, gy: number, cw: number, chh: number): void {
    const g = this.g, so = this.solOff, k = this.fondKey, vu = this.fondVu;
    const meme = vu.sr === this.solRev && vu.gr === this.segsRev && vu.sx === so.x && vu.sy === so.y && vu.gx === gx && vu.gy === gy;
    vu.n = meme ? vu.n + 1 : 0;
    vu.sr = this.solRev; vu.gr = this.segsRev; vu.sx = so.x; vu.sy = so.y; vu.gx = gx; vu.gy = gy;
    const fait = k.ok && k.sr === vu.sr && k.gr === vu.gr && k.sx === so.x && k.sy === so.y && k.gx === gx && k.gy === gy && k.w === cw && k.h === chh;
    if (!fait && vu.n < 1) {
      // première image avec cet état : recopies séparées, comme avant (la caméra bouge peut-être encore)
      this.poserSol();
      g.imageSmoothingEnabled = false;
      g.drawImage(this.segsCanvas!, gx, gy, cw, chh, 0, 0, cw, chh);
      g.imageSmoothingEnabled = true;
      return;
    }
    let f = this.fond;
    if (!f) { f = document.createElement('canvas'); this.fond = f; }
    if (!fait) {
      if (f.width !== cw) f.width = cw;
      if (f.height !== chh) f.height = chh;
      const fg = f.getContext('2d', { alpha: false })!;
      fg.setTransform(1, 0, 0, 1, 0, 0);
      fg.globalAlpha = 1;
      fg.imageSmoothingEnabled = false;
      fg.drawImage(this.solCanvas!, so.x, so.y, cw, chh, 0, 0, cw, chh);
      fg.drawImage(this.segsCanvas!, gx, gy, cw, chh, 0, 0, cw, chh);
      k.ok = true; k.sr = vu.sr; k.gr = vu.gr; k.sx = so.x; k.sy = so.y; k.gx = gx; k.gy = gy; k.w = cw; k.h = chh;
    }
    this.solPend = false;
    g.imageSmoothingEnabled = false;
    g.drawImage(f, 0, 0);
    g.imageSmoothingEnabled = true;
  }

  /**
   * Distance au cerveau (en segments, le long du réseau) de chaque segment relié : refaite quand
   * l'index change, au plus toutes les deux secondes (un segment neuf attend au pire deux secondes
   * avant que l'onde le parcoure ; une reconstruction coûte quelques millisecondes sur une grosse base). Parcours de chaque chaîne vers sa racine (parent === -1), une
   * seule fois par segment grâce aux distances déjà connues.
   */
  private syncDepth(state: GameState, time: number): void {
    const idx = this.segIdx;
    if (idx.version === this.depthVer || time - this.depthAt < 2) return;
    this.depthVer = idx.version; this.depthAt = time;
    const segs = state.segments, depth = this.depth;
    depth.clear();
    const stack: number[] = [];
    for (const [k0, s0] of segs) {
      if (!s0.connected || depth.has(k0)) continue;
      let k = k0, s: Segment | undefined = s0, d = 0;
      for (;;) {
        stack.push(k);
        if (s.parent === -1) { d = 0; break; }
        const known = depth.get(s.parent);
        if (known !== undefined) { d = known + 1; break; }
        const par = segs.get(s.parent);
        if (!par || !par.connected || stack.length > 4000) { d = 0; break; }
        k = s.parent; s = par;
      }
      for (let i = stack.length - 1; i >= 0; i--) depth.set(stack[i], d++);
      stack.length = 0;
    }
    // tracés rangés par distance : à chaque image, seules les distances dans la fenêtre de l'onde sont lues
    const rows: number[][] = [];
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5, br = this.br;
    for (const [k, d] of depth) {
      const s = segs.get(k)!;
      const sx = s.x + 0.5, sy = s.y + 0.5;
      let px: number, py: number;
      if (s.parent === -1) { px = (s.ancre === true ? sx : Math.max(bx - br, Math.min(bx + br, sx))); py = (s.ancre === true ? sy : Math.max(by - br, Math.min(by + br, sy))); }
      else { px = tkeyX(s.parent) + 0.5; py = tkeyY(s.parent) + 0.5; }
      (rows[d] || (rows[d] = [])).push(sx, sy, px, py);
    }
    this.rows = rows;
  }

  /** Onde du réseau : segments dont la distance au cerveau tombe dans la fenêtre (une onde tous les waveL). */
  private pulsePath(wave: number, waveL: number, x0: number, y0: number, x1: number, y1: number): Path2D | null {
    const rows = this.rows;
    let p: Path2D | null = null;
    for (let front = wave; front - PULSE_W < rows.length; front += waveL) {
      const d0 = Math.max(0, Math.ceil(front - PULSE_W)), d1 = Math.min(rows.length - 1, Math.floor(front));
      for (let d = d0; d <= d1; d++) {
        const r = rows[d];
        if (!r) continue;
        for (let i = 0; i < r.length; i += 4) {
          const x = r[i], y = r[i + 1];
          if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
          if (!p) p = new Path2D();
          p.moveTo(x, y); p.lineTo(r[i + 2], r[i + 3]);
        }
      }
    }
    return p;
  }

  /** Partie animée des tentacules, redessinée à chaque image : débit, onde, paquets, bouffées, barres de vie. */
  private drawFlow(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, lod: boolean): void {
    const g = this.g;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const z = this.zoomNow;
    const far = z < 8.5;
    // paquets de la vue : (x, y, niveau) par matière, posés à la fin (lutins au pixel près, ou tracés groupés)
    const packets = new Map<ItemId, number[]>();
    const hurt = this.hurt;
    const vis = (x: number, y: number): boolean => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < y1 + 2;
    // vue lointaine (zoom < 11) : le trait de débit remplace les paquets, devenus illisibles
    const noPackets = lod;
    // gros plan : paquets ronds avec un reflet ; entre deux : carrés simples
    const fine = z >= 14 && !this.lowDetail && !this.skip.has('reflet');
    // trait de débit ; en qualité réduite, il est dessiné dans le décor en vue lointaine (voir
    // drawSegments) et coupé de près (les paquets y suffisent)
    const actOn = !this.skip.has('debit') && !this.lowDetail;
    const idx = this.segIdx;
    idx.sync(state, this.br, this.frameNo);
    // onde lumineuse partie du cerveau : une par battement (ou tous les deux battements s'il bat vite),
    // un segment est éclairé quand sa distance au cerveau tombe dans la fenêtre de l'onde
    const pulseOn = !this.lowDetail && !this.calm && z >= 9 && !far && !this.skip.has('onde');
    let wave = 0, waveL = 1, pulse: Path2D | null = null, back: Path2D | null = null, backA = 0;
    if (pulseOn) {
      this.syncDepth(state, time);
      const per = TAU / Math.max(0.3, this.beatRate);
      const nb = Math.max(1, Math.round(4 / per));
      waveL = PULSE_SPEED * per * nb;
      const ph = (this.beatPh - Math.PI / 2) / (TAU * nb);
      wave = (ph - Math.floor(ph)) * waveL;
      pulse = this.pulsePath(wave, waveL, x0, y0, x1, y1);
      // pouls de retour, très discret : du bout des tentacules vers le cerveau
      const vie = this.vie;
      vie.calm = this.calm; vie.reduced = this.reduced; vie.lowDetail = this.lowDetail;
      backA = pulsRetourAlpha(vie);
      if (backA > 0) back = this.pulsePath(frontRetour(wave, waveL), waveL, x0, y0, x1, y1);
    }
    const flowAlpha = this.alphaNow;
    const flowSpeed = (state.evo && state.evo.mods && state.evo.mods.flowSpeed) || 1;
    let act: Path2D | null = null;
    const pcx0 = Math.floor((x0 - 2) / CHUNK), pcy0 = Math.floor((y0 - 2) / CHUNK), pcx1 = Math.floor((x1 + 2) / CHUNK), pcy1 = Math.floor((y1 + 2) / CHUNK);
    if (actOn || !noPackets) for (let cy = pcy0; cy <= pcy1; cy++) for (let cx = pcx0; cx <= pcx1; cx++) {
      const b = idx.buckets.get(segChunkKey(cx, cy));
      if (!b) continue;
      for (let i = 0; i < b.segs.length; i++) {
        const s = b.segs[i];
        if (!s.item || !s.connected) continue;
        const k = b.keys[i];
        const sx = s.x + 0.5, sy = s.y + 0.5;
        if (!vis(sx, sy)) continue;
        if (actOn) {
          // trait de débit, du centre du segment vers son parent
          let px: number, py: number;
          if (s.parent === -1) { px = (s.ancre === true ? sx : Math.max(bx - this.br, Math.min(bx + this.br, sx))); py = (s.ancre === true ? sy : Math.max(by - this.br, Math.min(by + this.br, sy))); }
          else { px = tkeyX(s.parent) + 0.5; py = tkeyY(s.parent) + 0.5; }
          // trait droit d'un centre à l'autre : aux coins il ne s'écarte de la courbe que d'un fil
          if (!act) act = new Path2D();
          act.moveTo(sx, sy); act.lineTo(px, py);
        }
        if (noPackets) continue;
        // paquets : ils suivent le même tracé arrondi que le trait, interpolés entre deux tics
        const lv = s.level < 1 ? 1 : s.level > 3 ? 3 : s.level;
        const mt = TENTACLE.moveTicks[lv] || 1;
        const pr = s.progress < mt ? Math.min(mt, s.progress + flowSpeed * flowAlpha) : s.progress;
        const f = Math.max(0, Math.min(1, pr / mt));
        this.packetPos(state, k, s, f, bx, by);
        let pp = packets.get(s.item);
        if (!pp) { pp = []; packets.set(s.item, pp); }
        pp.push(this.qx, this.qy, lv);
      }
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    const neon = styleCourant() === 'neon';
    if (neon) g.globalCompositeOperation = 'lighter';
    if (pulse) {
      // un voile clair à 25 % sur toute la largeur du tentacule, et un fil plus vif au milieu
      // (Néon : additif et plus fort, l'onde du battement fait briller les tentacules)
      if (neon) { g.strokeStyle = tc('rgba(255,110,225,0.45)'); g.lineWidth = 0.7; g.stroke(pulse); }
      g.strokeStyle = tc('rgba(255,226,244,0.25)'); g.lineWidth = 0.55;
      g.stroke(pulse);
      g.strokeStyle = tc('rgba(255,236,248,0.5)'); g.lineWidth = 0.12;
      g.stroke(pulse);
    }
    if (back) {
      g.strokeStyle = 'rgba(255,236,248,' + backA + ')'; g.lineWidth = 0.1;
      g.stroke(back);
    }
    if (act) {
      if (lod) {
        // vue lointaine : trait clair qui coule vers le cerveau (tirets qui avancent)
        g.strokeStyle = tc('rgba(255,226,242,0.75)'); g.lineWidth = Math.max(0.16, 1.7 / z);
        if (!this.lowDetail && !this.calm) { g.setLineDash([0.55, 0.45]); g.lineDashOffset = -time * 2.2; }
        g.stroke(act);
        g.setLineDash([]); g.lineDashOffset = 0;
      } else {
        g.strokeStyle = tc('rgba(255,214,238,0.38)'); g.lineWidth = 0.09;
        g.stroke(act);
      }
    }
    if (neon) g.globalCompositeOperation = 'source-over';
    if (lod && idx.cutKeys.length) this.drawCutHeads(state, x0, y0, x1, y1, time);
    if (this.puffs.length) {
      while (this.puffs.length && time - this.puffs[0].t > 0.45) this.puffs.shift();
      if (this.puffs.length > 300) this.puffs.splice(0, this.puffs.length - 300);
      g.fillStyle = tc('#a8407f'); g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
      for (const p of this.puffs) {
        const a = 1 - (time - p.t) / 0.45;
        if (a <= 0 || !vis(p.x, p.y)) continue;
        g.globalAlpha = a;
        g.beginPath(); g.arc(p.x, p.y, 0.05 + a * 0.2, 0, TAU); g.fill(); g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (packets.size) this.drawPaquets(g, packets, fine);
    if (hurt.length) {
      // segments abîmés : plus sombres, avec des entailles de près (deux tracés d'ombre et un d'entailles)
      const d1 = new Path2D(), d2 = new Path2D(), cuts = new Path2D();
      const rd = 0.2 * (this.tstyle.stade > 2 ? 1.2 : 1);
      const lim = Math.min(hurt.length, 3 * 600);
      let hasCuts = false;
      for (let i = 0; i < lim; i += 3) {
        const f = hurt[i + 2], X = hurt[i], Y = hurt[i + 1];
        const a = alphaAssombri(f * 100, 100);
        if (a <= 0) continue;
        const dab = a > 0.3 ? d2 : d1;
        dab.moveTo(X + rd, Y); dab.arc(X, Y, rd, 0, TAU);
        if (entaillesVisibles(f * 100, 100, z, this.lowDetail)) {
          hasCuts = true;
          const o = ((X * 7 + Y * 13) % 5) * 0.02;
          cuts.moveTo(X - 0.13 + o, Y - 0.1); cuts.lineTo(X + 0.04 + o, Y + 0.12);
          cuts.moveTo(X + 0.02 - o, Y - 0.13); cuts.lineTo(X + 0.14 - o, Y + 0.07);
        }
      }
      g.fillStyle = 'rgba(14,4,16,0.3)'; g.fill(d1);
      g.fillStyle = 'rgba(14,4,16,0.5)'; g.fill(d2);
      if (hasCuts) { g.strokeStyle = 'rgba(12,3,10,0.9)'; g.lineWidth = 0.045; g.stroke(cuts); }
    }
    if (hurt.length) {
      // barres de vie des segments abîmés : quatre tracés en tout, quel que soit leur nombre
      const bg = new Path2D(), hi = new Path2D(), mid = new Path2D(), low = new Path2D(), tk = new Path2D(), tl = new Path2D();
      const tw = Math.max(0.024, 1 / (this.zoomNow * this.dpr));
      const few = hurt.length < 3 * 400 && !this.lowDetail;
      for (let i = 0; i < hurt.length; i += 3) {
        const f = hurt[i + 2];
        if (!few && f > 0.8) continue;
        const X = hurt[i] - 0.35, Y = hurt[i + 1] - 0.42;
        bg.rect(X - 0.03, Y - 0.03, 0.76, 0.16);
        (f > 0.5 ? hi : f > 0.25 ? mid : low).rect(X, Y, 0.7 * Math.max(0, f), 0.1);
        for (const m of [0.25, 0.5]) (f > m ? tk : tl).rect(X + 0.7 * m - tw / 2, Y - 0.03, tw, 0.16);
      }
      g.fillStyle = 'rgba(8,4,8,0.85)'; g.fill(bg);
      g.fillStyle = this.pal.barre.bon; g.fill(hi);
      g.fillStyle = this.pal.barre.moyen; g.fill(mid);
      g.fillStyle = this.pal.barre.bas; g.fill(low);
      g.fillStyle = 'rgba(8,4,8,0.95)'; g.fill(tk);
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill(tl);
    }
  }

  /**
   * Paquets de matière : un petit lutin par matière et par niveau, calé sur le pixel (le contour d'un cercle tracé
   * en vectoriel coûte bien plus cher que sa recopie). Les tracés groupés d'avant servent tant que le zoom bouge
   * (les lutins seraient refaits à chaque image) et pour les lutins que le budget de l'image n'a pas permis de faire.
   * Rond avec reflet de près, carré simple entre deux, contour sauf en qualité réduite.
   */
  private drawPaquets(g: CanvasRenderingContext2D, packets: Map<ItemId, number[]>, fine: boolean): void {
    const z = this.zoomNow;
    const tm = g.getTransform();
    const ta = tm.a;
    const lutins = this.pkStable >= 4 && tm.b === 0 && tm.c === 0 && ta === tm.d && ta >= 4 && ta <= 400;
    const lw = this.pal.largeurPaquet, contour = this.pal.contourPaquet, trait = !this.lowDetail;
    g.lineWidth = lw; g.strokeStyle = contour;
    const cv: (HTMLCanvasElement | null)[] = [null, null, null, null];
    const sz = [0, 0, 0, 0];
    // lutins à poser : (matière, indice) rangés par image, posés après les tracés groupés
    const pose: { c: HTMLCanvasElement; s: number; xs: number[] }[] = [];
    let shine: Path2D | null = null;
    for (const item of ITEM_ORDER) {
      const pp = packets.get(item);
      if (!pp) continue;
      const ic = couleurMatiere(this.pal, item, ITEMS[item].color);
      const fc = fine ? satColor(ic) : ic;
      let rest: Path2D | null = null;
      let xs: number[][] | null = null;
      if (lutins) {
        for (let lv = 1; lv <= 3; lv++) {
          const r = 0.115 + lv * 0.018;
          const cle = 'pq|' + (fine ? 'r' : 'c') + '|' + lv + '|' + fc + '|' + contour + '|' + lw + '|' + (trait ? 1 : 0);
          if (this.petits.get(cle, ta, r + lw / 2 + 0.03, (c) => {
            c.fillStyle = fc; c.strokeStyle = contour; c.lineWidth = lw;
            c.beginPath();
            if (fine) c.arc(0, 0, r, 0, TAU); else c.rect(-r, -r, r * 2, r * 2);
            c.fill();
            if (trait) c.stroke();
            if (fine) {
              c.fillStyle = 'rgba(255,255,255,0.75)';
              c.beginPath(); c.arc(-r * 0.35, -r * 0.38, r * 0.34, 0, TAU); c.fill();
            }
          })) { cv[lv] = this.petits.canvas; sz[lv] = this.petits.size; } else cv[lv] = null;
        }
        xs = [[], [], [], []];
      }
      for (let i = 0; i < pp.length; i += 3) {
        const X = pp[i], Y = pp[i + 1], lv = pp[i + 2];
        if (xs && cv[lv]) { xs[lv].push(Math.round(ta * X + tm.e) - sz[lv] / 2, Math.round(ta * Y + tm.f) - sz[lv] / 2); continue; }
        const r = 0.115 + lv * 0.018;
        if (!rest) rest = new Path2D();
        if (!fine) rest.rect(X - r, Y - r, r * 2, r * 2);
        else {
          rest.moveTo(X + r, Y); rest.arc(X, Y, r, 0, TAU);
          if (!shine) shine = new Path2D();
          const hr = r * 0.34, hx = X - r * 0.35, hy = Y - r * 0.38;
          shine.moveTo(hx + hr, hy); shine.arc(hx, hy, hr, 0, TAU);
        }
      }
      if (rest) {
        g.fillStyle = fc;
        g.fill(rest);
        if (trait) g.stroke(rest);
      }
      if (xs) for (let lv = 1; lv <= 3; lv++) if (xs[lv].length) pose.push({ c: cv[lv]!, s: sz[lv], xs: xs[lv] });
    }
    if (shine) { g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill(shine); }
    if (pose.length) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      for (const p of pose) for (let i = 0; i < p.xs.length; i += 2) g.drawImage(p.c, p.xs[i], p.xs[i + 1]);
      g.setTransform(tm);
    }
  }

  /**
   * Vue lointaine : un losange rouge pulsant sur le premier segment coupé de chaque branche
   * (celui dont le parent n'existe plus) ; le gris des branches coupées se perd sur le terrain.
   */
  private drawCutHeads(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const idx = this.segIdx, segs = state.segments;
    const ks = idx.cutKeys, ss = idx.cutSegs;
    const r = Math.max(0.45, 7 / this.zoomNow) * (1 + Math.sin(time * 6) * 0.15);
    let p: Path2D | null = null;
    for (let i = 0; i < ks.length; i++) {
      const s = ss[i];
      if (segs.get(ks[i]) !== s || s.connected) continue;
      if (s.parent !== -1) { const par = segs.get(s.parent); if (par && !par.connected) continue; }
      const x = s.x + 0.5, y = s.y + 0.5;
      if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
      if (!p) p = new Path2D();
      p.moveTo(x, y - r); p.lineTo(x + r, y); p.lineTo(x, y + r); p.lineTo(x - r, y); p.closePath();
    }
    if (!p) return;
    const g = this.g;
    g.lineJoin = 'round';
    g.strokeStyle = '#1a0606'; g.lineWidth = Math.max(0.12, 2.4 / this.zoomNow); g.stroke(p);
    g.fillStyle = '#ff4a3a'; g.globalAlpha = 0.75 + Math.sin(time * 6) * 0.25; g.fill(p);
    g.globalAlpha = 1;
  }

  /**
   * Position d'un paquet à la fraction f (0..1) du trajet du segment vers son parent,
   * le long de la courbe dessinée par drawSegments. Résultat dans qx, qy.
   */
  private packetPos(state: GameState, k: number, s: Segment, f: number, bx: number, by: number): void {
    const segs = state.segments, primary = this.segIdx.primary;
    const cx = s.x + 0.5, cy = s.y + 0.5;
    const par = s.parent === -1 ? undefined : segs.get(s.parent);
    let px: number, py: number;
    if (s.parent === -1) { px = (s.ancre === true ? cx : Math.max(bx - this.br, Math.min(bx + this.br, cx))); py = (s.ancre === true ? cy : Math.max(by - this.br, Math.min(by + this.br, cy))); }
    else if (par) { px = par.x + 0.5; py = par.y + 0.5; }
    else { px = tkeyX(s.parent) + 0.5; py = tkeyY(s.parent) + 0.5; }
    const mx = (cx + px) / 2, my = (cy + py) / 2;
    if (f < 0.5) {
      // dans sa propre tuile : seconde moitié de la courbe (enfant principal -> parent)
      const pk = primary.get(k);
      const kid = pk === undefined ? undefined : segs.get(pk);
      if (kid) {
        const ax = (kid.x + 0.5 + cx) / 2, ay = (kid.y + 0.5 + cy) / 2;
        const t = 0.5 + f, u = 1 - t;
        this.qx = u * u * ax + 2 * u * t * cx + t * t * mx;
        this.qy = u * u * ay + 2 * u * t * cy + t * t * my;
      } else { this.qx = cx + (mx - cx) * f * 2; this.qy = cy + (my - cy) * f * 2; }
      return;
    }
    const h = (f - 0.5) * 2;
    if (!par) { this.qx = mx + (px - mx) * h; this.qy = my + (py - my) * h; return; }
    // dans la tuile du parent : première moitié de sa courbe
    let gx: number, gy: number;
    if (par.parent === -1) { gx = (par.ancre === true ? px : Math.max(bx - this.br, Math.min(bx + this.br, px))); gy = (par.ancre === true ? py : Math.max(by - this.br, Math.min(by + this.br, py))); }
    else { gx = tkeyX(par.parent) + 0.5; gy = tkeyY(par.parent) + 0.5; }
    const m2x = (px + gx) / 2, m2y = (py + gy) / 2;
    const pk = primary.get(s.parent);
    if (pk === k) {
      const t = h * 0.5, u = 1 - t;
      this.qx = u * u * mx + 2 * u * t * px + t * t * m2x;
      this.qy = u * u * my + 2 * u * t * py + t * t * m2y;
      return;
    }
    // branche secondaire : trait droit, qui rejoint le point où passera le paquet chez le parent
    let hx = px, hy = py;
    const other = pk === undefined ? undefined : segs.get(pk);
    if (other) {
      hx = 0.25 * ((other.x + 0.5 + px) / 2) + 0.5 * px + 0.25 * m2x;
      hy = 0.25 * ((other.y + 0.5 + py) / 2) + 0.5 * py + 0.25 * m2y;
    }
    this.qx = mx + (hx - mx) * h; this.qy = my + (hy - my) * h;
  }

  /**
   * Halo du cerveau : le dégradé radial (de 0,6 à 3,4 fois l'échelle du cerveau) créé une fois, en
   * coordonnées réduites, au lieu d'un dégradé neuf à chaque image. Deux versions : normale et pendant
   * l'animation de croissance. Jamais invalidé (ne dépend de rien d'autre). Un halo pré-rendu dans
   * un petit canvas puis agrandi a été mesuré plus lent (agrandir une image coûte plus que le dégradé).
   */
  private glow(growing: boolean): CanvasGradient {
    const i = growing ? 1 : 0;
    let grad = this.glows[i];
    if (!grad) {
      grad = this.g.createRadialGradient(0, 0, 0.6, 0, 0, 3.4);
      grad.addColorStop(0, growing ? tc('rgba(255,140,210,0.5)') : tc('rgba(255,79,180,0.30)'));
      grad.addColorStop(1, tc('rgba(255,79,180,0)'));
      this.glows[i] = grad;
    }
    return grad;
  }

  /**
   * Dégradé du noyau du cerveau en coordonnées réduites (rayon c0, centre 0,0), créé une fois par
   * taille et variante (0 normal, 1 croissance, 2 blessé sous 35 % de vie) au lieu d'un neuf à chaque image.
   */
  private coreGrad(c0: number, variant: number): CanvasGradient {
    const key = variant * 10 + (c0 < 1 ? 0 : 1);
    let grad = this.cores.get(key);
    if (!grad) {
      grad = this.g.createRadialGradient(-0.25, -0.3, 0.1, 0, 0, c0 * 1.12);
      grad.addColorStop(0, variant === 1 ? tc('#ffe3f3') : variant === 2 ? '#ff9a9a' : tc('#ff9fcf'));
      grad.addColorStop(0.55, variant === 2 ? '#a83a4e' : tc('#d0508f'));
      grad.addColorStop(1, variant === 2 ? '#5e1a2c' : tc('#8a2f78'));
      this.cores.set(key, grad);
    }
    return grad;
  }

  private drawBrain(state: GameState, time: number): void {
    const g = this.g, b = state.brain;
    const x = b.x + 0.5, y = b.y + 0.5;
    const R = brainR(state);
    // échelle : 1 pour un cerveau 3x3, puis proportionnelle à sa demi-largeur
    const scaleOf = (r: number): number => (r + 0.5) / 1.5;
    let k = scaleOf(R);
    const ga = time - this.growAt;
    const growing = ga >= 0 && ga < 1.1;
    if (growing) {
      const t = Math.min(1, ga / 1.1);
      const ease = 1 - Math.pow(1 - t, 3);
      const bump = Math.sin(t * Math.PI) * 0.14; // gonfle au-delà puis retombe
      k = scaleOf(this.growFrom) + (scaleOf(R) - scaleOf(this.growFrom)) * ease + bump;
    }
    // plus il est gros, plus il bat lentement ; plus vite pendant un assaut, de façon irrégulière
    // quand il est blessé (phase cumulée, voir pace())
    const bp = this.beatPh;
    const hurtB = b.maxHp > 0 && b.hp < b.maxHp * 0.35;
    const pulse = 1 + Math.sin(bp) * (hurtB ? 0.05 : 0.035);
    const live = !this.lowDetail;
    // halo : dégradé gardé en cache (voir glow()), posé par un changement de repère
    if (!this.cuit.halo) {
      g.save();
      g.translate(x, y); g.scale(k, k);
      g.fillStyle = this.glow(growing);
      g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.fill();
      g.restore();
    }
    // ombre portée douce
    if (this.zoomNow >= 11 && !this.skip.has('ombre') && !this.lowDetail) {
      // seul le croissant qui dépasse du corps se voit : un trait épais sur le bas, pas un disque plein
      g.strokeStyle = 'rgba(8,3,8,0.34)'; g.lineWidth = 0.22 * Math.sqrt(k);
      g.beginPath(); g.arc(x + 0.06, y + 0.1, 1.62 * k * pulse, -0.15, Math.PI + 0.15); g.stroke();
    }
    // stade 1 : de petites racines qui fouillent le sol autour du cerveau
    if (R === 1 && live && this.zoomNow >= 9) {
      const rp = new Path2D();
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + 0.35 + (i % 2) * 0.2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const len = 0.85 + (i % 3) * 0.12 + Math.sin(time * 1.3 + i * 1.9) * 0.14;
        const wig = Math.sin(time * 2.1 + i * 2.7) * 0.28;
        const r0 = 1.45, r1 = r0 + len;
        rp.moveTo(x + ca * r0, y + sa * r0);
        rp.quadraticCurveTo(x + ca * (r0 + len * 0.5) - sa * wig, y + sa * (r0 + len * 0.5) + ca * wig, x + ca * r1 - sa * wig * 0.4, y + sa * r1 + ca * wig * 0.4);
      }
      g.lineCap = 'round';
      g.strokeStyle = OUTLINE; g.lineWidth = 0.18; g.stroke(rp);
      g.strokeStyle = tc('#a8407f'); g.lineWidth = 0.09; g.stroke(rp);
    }
    if (growing) {
      // onde de choc de la croissance
      const t = ga / 1.1;
      g.globalAlpha = 1 - t;
      g.strokeStyle = tc('#ffd0ee'); g.lineWidth = 0.22 * (1 - t) + 0.05;
      g.beginPath(); g.arc(x, y, 1.7 * k + t * 5 * k, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    // excroissances et tentacules courts : plus nombreux à chaque stade, en fondu pendant la transition
    const forme = formeCerveau(this.stadeF < 0 ? state.evo.stage : this.stadeF, fractionVie(b.hp, b.maxHp));
    const c0 = R >= 2 ? 0.86 : 1.02;
    const cr = c0 * k * pulse;
    const stadeAff = this.stadeF < 0 ? state.evo.stage : this.stadeF;
    const parure = { forme, x, y, k, pulse, time, bp, live, mode: this.pal.mode, cr, cosm: formeCourante(), anime: live && !this.calm && !this.reduced && !(this.enPause && stadeAff >= STADE_YEUX),
      evo: evolutionCerveau(stadeAff, qualiteEvo(this.qualPref, this.lowDetail), state.genes, this.evoCerv),
      cache: this.cacheCerveau, stable: stadeStable(stadeAff, growing) };
    dessinerParureArriere(g, parure);
    g.fillStyle = OUTLINE;
    g.beginPath(); g.arc(x, y, 1.66 * k * pulse, 0, TAU); g.fill();
    if (this.pal.contourCerveau) {
      g.strokeStyle = this.pal.contourCerveau; g.lineWidth = 0.1 * Math.sqrt(k);
      g.beginPath(); g.arc(x, y, 1.72 * k * pulse, 0, TAU); g.stroke();
    }
    // lobes : de plus en plus nombreux
    const lobes = 8 + (R - 1) * 3;
    const lr = 0.6 * k * (8 / lobes) * 1.12;
    for (let i = 0; i < lobes; i++) {
      const a = (i * TAU) / lobes + 0.2;
      const p = 1 + Math.sin(bp - i * 0.7) * 0.05;
      const d = (1.6 * k - lr) * pulse;
      const lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d;
      g.fillStyle = hurtB ? (i % 2 ? '#6a2234' : '#7e2a3c') : i % 2 ? tc('#8a2f78') : tc('#a03a80');
      g.beginPath(); g.arc(lx, ly, lr * p, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(23,10,24,0.55)'; g.lineWidth = 0.05; g.stroke();
    }
    // seconde rangée de lobes à partir du stade Racine
    if (R >= 2) {
      const n2 = 5 + R;
      for (let i = 0; i < n2; i++) {
        const a = (i * TAU) / n2 + 0.6;
        const p = 1 + Math.sin(bp * 1.3 + i * 1.1) * 0.05;
        g.fillStyle = hurtB ? (i % 2 ? '#8e3040' : '#7a2a3a') : i % 2 ? tc('#b0448a') : tc('#9a3a82');
        g.beginPath(); g.arc(x + Math.cos(a) * 0.98 * k * pulse, y + Math.sin(a) * 0.98 * k * pulse, 0.36 * k * p, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(23,10,24,0.5)'; g.lineWidth = 0.05; g.stroke();
      }
    }
    // noyau : dégradé gardé en cache en coordonnées réduites (voir coreGrad), posé par changement de repère
    g.save();
    g.translate(x, y); g.scale(k * pulse, k * pulse);
    g.fillStyle = this.coreGrad(c0, growing ? 1 : hurtB ? 2 : 0);
    g.beginPath(); g.arc(0, 0, c0, 0, TAU); g.fill();
    g.restore();
    // éclat bref du noyau quand de la matière arrive (voir pace())
    const fl = live ? 1 - (time - this.flashAt) / FLASH_T : 0;
    if (fl > 0 && fl <= 1) {
      g.globalAlpha = 0.7 * fl;
      g.fillStyle = tc('#fff0f8');
      g.beginPath(); g.arc(x - 0.05 * k, y - 0.06 * k, cr * 0.95, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }
    // sillons
    g.strokeStyle = tc('rgba(70,16,60,0.7)'); g.lineWidth = 0.07 * Math.sqrt(k); g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y - cr * 0.93);
    g.bezierCurveTo(x + cr * 0.22, y - cr * 0.4, x - cr * 0.22, y + cr * 0.3, x, y + cr * 0.93);
    const folds = 1 + R;
    for (let i = 0; i < folds; i++) {
      const fy = ((i + 0.5) / folds - 0.5) * 1.3 * cr;
      const w = Math.sqrt(Math.max(0.05, 1 - (fy / cr) * (fy / cr))) * cr * 0.78;
      for (const sd of [-1, 1]) {
        g.moveTo(x + sd * w, y + fy - cr * 0.12);
        g.quadraticCurveTo(x + sd * w * 0.45, y + fy + cr * 0.1, x + sd * w * 0.92, y + fy + cr * 0.22);
      }
    }
    g.stroke();
    dessinerParureAvant(g, parure);
    // ganglions lumineux des stades avancés
    if (R >= 3) {
      const n = R >= 4 ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + time * 0.25;
        const gl = 0.55 + Math.sin(time * 3 + i * 2) * 0.35;
        g.fillStyle = R >= 4 ? ra(255,120,235,gl) : `rgba(255,220,140,${gl})`;
        g.beginPath(); g.arc(x + Math.cos(a) * cr * 0.55, y + Math.sin(a) * cr * 0.55, 0.11 * k, 0, TAU); g.fill();
      }
    }
    if (R >= 4) {
      const gl = 0.5 + Math.sin(time * 1.7) * 0.3;
      g.fillStyle = ra(255,235,250,gl);
      g.beginPath(); g.arc(x, y, 0.2 * k, 0, TAU); g.fill();
    }
    dessinerYeux(g, parure);
    if (b.hp < b.maxHp) this.bar(x, y - 1.66 * k - 0.4, 2.6 * k, b.hp / b.maxHp, false);
  }

  // ------------------------------------------------------------ organes
  private drawOrgans(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay): void {
    const g = this.g;
    // repère courant (pixels réels par tuile, décalage) : les lutins sont posés sur le pixel
    const tm = g.getTransform();
    const ta = tm.a, te = tm.e, tf = tm.f;
    const sp = tm.b === 0 && tm.c === 0 && ta === tm.d ? this.sprites : null;
    let sectors: Path2D | null = null;
    // cicatrices : silhouettes fantômes des organes détruits, qu'un nid peut refaire pousser
    const scars = state.scars;
    if (scars && scars.length && this.zoomNow >= 9) {
      for (const sc of scars) {
        if (sc.x < x0 - 1 || sc.x > x1 + 1 || sc.y < y0 - 1 || sc.y > y1 + 1) continue;
        g.globalAlpha = 0.3;
        drawOrgan(g, sc.type, sc.x + 0.5, sc.y + 0.5, 0.92, 0, '#9a8a96');
        g.globalAlpha = 0.7;
        g.strokeStyle = '#d8c8d2'; g.lineWidth = 0.045;
        g.setLineDash([0.14, 0.14]);
        g.beginPath(); g.arc(sc.x + 0.5, sc.y + 0.5, 0.47, 0, TAU); g.stroke();
        g.setLineDash([]);
      }
      g.globalAlpha = 1;
    }
    const vie = this.vie;
    vie.calm = this.calm; vie.reduced = this.reduced; vie.lowDetail = this.lowDetail;
    // évolution visuelle : qualité, accent des gènes et date du jour, lus une fois par image
    const evoQ = qualiteEvo(this.qualPref, this.lowDetail), nivB = niveauBourgeon(evoQ, this.calm || this.reduced), evoAccent = accentGenes(state.genes), evoTick = state.tick, evoV = this.evoV;
    const far = this.zoomNow < (this.touchView ? FAR_ZOOM_TOUCH : FAR_ZOOM);
    if (far) {
      // vue lointaine : une pastille pleine par organe, couleur de sa catégorie, contour sombre ;
      // grise et barrée s'il n'est pas relié, liseré rouge sous 50 % de vie (tracés groupés)
      const cats = new Map<string, Path2D>();
      let grey: Path2D | null = null, bars: Path2D | null = null;
      const all = new Path2D();
      const r = 0.4;
      for (const o of state.organs.values()) {
        if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
        if (ORGANS[o.type].merveille === true) continue; // l'Arbre-monde a son propre repère lointain (voir drawArbre)
        const x = o.x + 0.5, y = o.y + 0.5;
        all.moveTo(x + r, y); all.arc(x, y, r, 0, TAU);
        let p: Path2D;
        if (!o.connected) {
          if (!grey) { grey = new Path2D(); bars = new Path2D(); }
          p = grey;
          bars!.moveTo(x - r * 0.75, y + r * 0.75); bars!.lineTo(x + r * 0.75, y - r * 0.75);
        } else {
          const col = ORGAN_CAT[o.type] || CAT_COL.recolte;
          let q = cats.get(col);
          if (!q) { q = new Path2D(); cats.set(col, q); }
          p = q;
        }
        p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
        const def = ORGANS[o.type];
        const sector = def.sector && o.connected ? organSector(state, o.type) : 0;
        if (sector > 0) {
          if (ov.rangeOrgan === o.id) this.zone(x, y, sector, true);
          else if (!this.cuit.sect) { if (!sectors) sectors = new Path2D(); sectors.moveTo(x + sector, y); sectors.arc(x, y, sector, 0, TAU); }
        }
        if (ov.rangeOrgan === o.id && def.range) this.range(x, y, def.range * this.reachMod(state), def.color);
      }
      const lw = Math.max(0.12, 1.6 / this.zoomNow);
      g.strokeStyle = OUTLINE; g.lineWidth = lw * 1.6; g.stroke(all);
      for (const [col, p] of cats) { g.fillStyle = col; g.fill(p); }
      if (grey) {
        g.fillStyle = '#857a82'; g.fill(grey);
        g.strokeStyle = '#241a22'; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(bars!);
      }
    } else if (!this.skip.has('socle') && !this.cuit.bases) {
      this.drawBases(state, x0, y0, x1, y1);
    }
    if (!far && !this.skip.has('ombre') && !this.lowDetail) {
      // ombres portées : un seul tracé pour tous les organes visibles
      const shadow = new Path2D();
      let any = false;
      // (les organes servis par un lutin ont l'ombre cuite dedans, voir OrganSprites)
      for (const o of state.organs.values()) {
        if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
        if (sp && o.connected && o.building <= 0 && OrganSprites.serves(o.type, ta)) continue;
        shadow.moveTo(o.x + 0.98, o.y + 0.58); shadow.ellipse(o.x + 0.56, o.y + 0.58, 0.42, 0.36, 0, 0, TAU);
        any = true;
      }
      if (any) { g.fillStyle = SHADOW; g.fill(shadow); }
    }
    if (!far) for (const o of state.organs.values()) {
      if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
      const def = ORGANS[o.type];
      if (def.merveille === true) continue; // dessinée à part, plus grande que sa tuile (voir drawArbre)
      const x = o.x + 0.5, y = o.y + 0.5;
      const maxB = def.buildTicks || 1;
      if (o.building > 0) {
        const f = 1 - Math.min(1, o.building / maxB);
        if (this.pousseVue.size > 400) this.pousseVue.clear();
        this.pousseVue.set(o.id, -1);
        if (nivB === 'complet' && f < 0.98) this.veinesPousse(x, y, o.id, f, def.color, time);
        g.globalAlpha = opaciteBourgeon(f);
        drawOrgan(g, o.type, x, y, echelleBourgeon(f, time, o.id, nivB), time, def.color);
        g.globalAlpha = 1;
        g.strokeStyle = tc('#ffd0ee'); g.lineWidth = 0.07;
        g.beginPath(); g.arc(x, y, 0.47, -Math.PI / 2, -Math.PI / 2 + f * TAU); g.stroke();
      } else if (!o.connected) {
        g.globalAlpha = 0.55;
        drawOrgan(g, o.type, x, y, 1, 0, '#7d6c78');
        g.globalAlpha = 1;
      } else {
        // les organes de traitement s'animent au rythme de leur débit réel
        const tk = def.maxRate ? time * (0.15 + ((o.actual || 0) / def.maxRate) * 1.6) : time;
        // recul au tir (épine, cracheur, aiguillon, fouet du nodule) : le temps de recharge vient
        // d'être remis au plein ; coupé en qualité réduite (le décor y est rafraîchi par à-coups)
        const cd = def.lash ? def.lash.cooldown : def.range ? def.cooldown || 0 : 0;
        const kick = cd > 4 && !this.lowDetail && o.cooldown > cd - 4 ? (o.cooldown - (cd - 4)) / 4 : 0;
        // respiration : échelle au dessin, déphasée par la position, jamais un nouveau lutin
        let sc = 1 - kick * 0.14;
        // rebond élastique juste après la pousse (étirement puis tassement)
        if (nivB === 'bourgeon' || nivB === 'complet') {
          const t0 = this.pousseVue.get(o.id);
          if (t0 !== undefined) {
            if (t0 < 0) this.pousseVue.set(o.id, time);
            else if (!rebondEnCours(time - t0)) this.pousseVue.delete(o.id);
            else sc *= rebondFin(time - t0);
          }
        }
        if (respire(o.type)) {
          const a = amplitudeOrgane(o.type, def.maxRate, o, vie);
          if (a > 0) sc *= echelleRespiration(a, vitesseRespiration(o.type, def.maxRate, o), phaseOrgane(o.x, o.y), time);
        }
        // lance-ciel : t est l'angle de visée lissé (la planche en a 48) ; bulbe qui se contracte ou recule : dessin direct
        const lc = o.type === 'lanceciel';
        const tAng = lc ? this.anglesLC.de(o, this.calm || this.reduced) : tk + o.id;
        const lk = lc && !this.lowDetail ? kickLanceCiel(o.charge) : 0;
        if (lk !== 0) {
          g.fillStyle = SHADOW; g.beginPath(); g.ellipse(x + 0.06, y + 0.08, 0.42, 0.36, 0, 0, TAU); g.fill();
          drawOrgan(g, o.type, x, y, 1, tAng, def.color, lk);
        } else if (o.type === 'fanal') {
          // fanal : bulbe pâle le jour, lueur verte et dorée qui pulse la nuit, bulbe terne pendant la recharge ; dessiné en direct (deux au plus)
          const allume = o.fanal?.on === true, recharge = o.fanal !== undefined && evoTick < o.fanal.calme;
          dessinerFanal(g, x, y, sc, this.calm || this.reduced ? 0 : time, def.color, { allume: allume ? 1 : 0, recharge, detail: !this.lowDetail && this.qualPref !== 'basse', seed: o.id });
        } else if (o.type === 'bombarde' && kick > 0) {
          // recul du canon : dessiné en direct pendant les quatre tics qui suivent le tir
          drawOrgan(g, o.type, x, y, 1, tk + o.id, def.color, kick);
        } else if (sp && OrganSprites.serves(o.type, ta) && sp.get(o.type, def.color, tAng, ta, !this.lowDetail, this.pal.mode,
          varianteOrgane(evoQ, palierMaturite(o.born === undefined ? undefined : evoTick - o.born), palierBlessureOrgane(o.hp, o.maxHp), evoAccent, ta, evoV))) {
          // lutin pré-rendu, posé sur le pixel (voir OrganSprites)
          const S = sp.size;
          if (sc !== 1) g.drawImage(sp.canvas!, sp.sx, sp.sy, S, S, x - (S / ta) * sc / 2, y - (S / ta) * sc / 2, (S / ta) * sc, (S / ta) * sc);
          else {
            const px = Math.round(ta * x + te - S / 2), py = Math.round(ta * y + tf - S / 2);
            g.drawImage(sp.canvas!, sp.sx, sp.sy, S, S, (px - te) / ta, (py - tf) / ta, S / ta, S / ta);
          }
        } else if (sp && sc === 1 && aCorpsFige(o.type) && this.pkStable >= 4 && ta >= 4 && ta <= 400
          && this.petits.get('co|' + o.type + '|' + def.color + '|' + apparenceCourante() + '|' + this.pal.mode, ta, 0.55, (c) => drawOrganFixe(c, o.type, 0, 0, 1, def.color))) {
          // nid, cracheur : corps figé en lutin calé sur le pixel, seul ce qui bouge reste tracé en direct
          const S = this.petits.size;
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.drawImage(this.petits.canvas!, Math.round(ta * x + te) - S / 2, Math.round(ta * y + tf) - S / 2);
          g.setTransform(tm);
          drawOrganAnime(g, o.type, x, y, 1, tAng, def.color);
        } else drawOrgan(g, o.type, x, y, sc, tAng, def.color, (o.type === 'pont' && o.pont !== undefined) || (o.type === 'ruchevol' && o.ruche !== undefined) || (o.type === 'vessie' && o.vessie !== undefined) ? 1 : 0); // pont, ruche : kick = ballon parti
      }
      if (def.maxRate && o.building <= 0) {
        // voyant d'état des organes de traitement : vert actif, orange ralenti, gris à l'arrêt, rouge coupé
        const rate = o.rate === undefined ? def.maxRate : o.rate, actual = o.actual || 0;
        g.fillStyle = !o.connected || o.idle === 'coupe' ? '#ff6b4a' : rate <= 0 ? '#8a7a86' : actual < rate - 0.05 ? '#ffb45c' : '#8fd14f';
        g.strokeStyle = OUTLINE; g.lineWidth = 0.045;
        g.beginPath(); g.arc(x + 0.36, y - 0.36, 0.13, 0, TAU); g.fill(); g.stroke();
      }
      if (o.hp < o.maxHp) this.bar(x, y - 0.62, 0.9, o.hp / o.maxHp, false);
      if (ov.rangeOrgan === o.id && def.range) this.range(x, y, def.range * this.reachMod(state), def.color);
      const sector = def.sector ? organSector(state, o.type) : 0;
      if (sector > 0) {
        if (ov.rangeOrgan === o.id) this.zone(x, y, sector, true);
        else if (o.connected && !this.cuit.sect) { if (!sectors) sectors = new Path2D(); sectors.moveTo(x + sector, y); sectors.arc(x, y, sector, 0, TAU); }
      }
    }
    if (sectors) {
      // contour très discret du secteur de chaque nodule
      g.strokeStyle = tc('rgba(255,170,215,0.2)'); g.lineWidth = 0.06;
      g.setLineDash([0.5, 0.5]);
      g.stroke(sectors);
      g.setLineDash([]);
    }
    this.drawArbre(state, x0, y0, x1, y1, time, far, ov);
  }

  /** Veines fines qui s'étirent autour d'un organe qui bourgeonne (Haute) : un seul tracé, longueur selon l'avancement. */
  private veinesPousse(x: number, y: number, id: number, f: number, couleur: string, time: number): void {
    const g = this.g, k = sortieVeine(f), v = this.veineTmp;
    if (k <= 0.02) return;
    g.beginPath();
    for (let i = 0; i < NB_VEINES; i++) {
      veine(id, i, v);
      const a = v.ang + Math.sin(time * 1.3 + i) * 0.05, r0 = 0.3, r1 = r0 + v.long * k;
      g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      g.quadraticCurveTo(x + Math.cos(a + v.courbe * 0.5) * (r0 + r1) * 0.5, y + Math.sin(a + v.courbe * 0.5) * (r0 + r1) * 0.5,
        x + Math.cos(a + v.courbe * 0.3) * r1, y + Math.sin(a + v.courbe * 0.3) * r1);
    }
    g.globalAlpha = 0.7 * k; g.strokeStyle = tc(couleur); g.lineWidth = 0.05; g.lineCap = 'round'; g.stroke();
    g.globalAlpha = 1;
  }

  /**
   * Arbre-monde : la ruine d'un arbre abattu, puis l'arbre lui-même (chantier ou achevé), plus grands que leur tuile.
   * Tout est redessiné à chaque image dans la couche dynamique : rien ne reste dans une couche en cache quand l'arbre tombe.
   * En Effets réduits (ou mouvement réduit du système), t = 0 : ni pulsation, ni sway, ni spores qui montent.
   */
  private drawArbre(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, far: boolean, ov: Overlay): void {
    const a = state.arbre;
    if (a === undefined) return;
    const g = this.g;
    const tt = this.calm || this.reduced ? 0 : time;
    const vu = (x: number, y: number): boolean => x + ARBRE_DIM.large >= x0 && x - ARBRE_DIM.large <= x1 && y + ARBRE_DIM.racines >= y0 && y - ARBRE_DIM.haut <= y1;
    const rn = a.ruine;
    if (rn !== undefined && vu(rn.x + 0.5, rn.y + 0.5)) {
      if (far) drawArbreLoin(g, rn.x + 0.5, rn.y + 0.5, 1, ORGANS.arbremonde.color, true);
      else drawArbreRuine(g, rn.x + 0.5, rn.y + 0.7, 1, tt);
    }
    const o = a.id !== 0 ? state.organs.get(a.id) : undefined;
    if (o === undefined || !vu(o.x + 0.5, o.y + 0.5)) return;
    const def = ORGANS.arbremonde;
    const prog = o.building > 0 ? 1 - Math.min(1, o.building / (def.buildTicks || 1)) : 1;
    const x = o.x + 0.5, y = o.y + 0.7;
    if (far) {
      drawArbreLoin(g, x, y, prog, def.color);
    } else {
      if (!o.connected) g.globalAlpha = 0.6;
      drawArbreMonde(g, x, y, 1, tt, prog, o.hp / o.maxHp, def.color);
      g.globalAlpha = 1;
      if (o.hp < o.maxHp) this.bar(x, y - ARBRE_DIM.haut - 0.4, 5, o.hp / o.maxHp, false);
    }
    if (ov.rangeOrgan === o.id && o.building <= 0) this.zone(x, y - 0.2, ARBRE.radius, true);
  }

  /** Socles de catégorie sous les organes (vue proche) : un seul tracé par catégorie, dessiné avant les organes. */
  private drawBases(state: GameState, x0: number, y0: number, x1: number, y1: number): void {
    const g = this.g;
    const cats = new Map<string, Path2D>();
    let grey: Path2D | null = null, grow: Path2D | null = null;
    for (const o of state.organs.values()) {
      if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
      const x = o.x + 0.5, y = o.y + 0.5;
      let p: Path2D;
      if (o.building > 0) { if (!grow) grow = new Path2D(); p = grow; }
      else if (!o.connected) { if (!grey) grey = new Path2D(); p = grey; }
      else {
        const col = ORGAN_CAT[o.type] || CAT_COL.recolte;
        let q = cats.get(col);
        if (!q) { q = new Path2D(); cats.set(col, q); }
        p = q;
      }
      p.moveTo(x + BASE_R, y); p.arc(x, y, BASE_R, 0, TAU);
    }
    const lw = Math.max(BASE_EDGE_PX / this.zoomNow, 0.04);
    g.lineWidth = lw;
    const neon = styleCourant() === 'neon';
    const paint = (p: Path2D, col: string): void => {
      g.globalAlpha = neon ? 0.42 : BASE_ALPHA; g.fillStyle = col; g.fill(p);
      g.strokeStyle = col;
      if (neon) {
        // Néon : le socle de chaque organe brille (deux traits larges et pâles autour de l'anneau)
        g.globalAlpha = 0.14; g.lineWidth = lw * 6; g.stroke(p);
        g.globalAlpha = 0.28; g.lineWidth = lw * 3; g.stroke(p);
        g.lineWidth = lw;
      }
      g.globalAlpha = 1; g.stroke(p);
    };
    for (const [col, p] of cats) paint(p, col);
    if (grey) paint(grey, '#857a82');
    if (grow) {
      g.strokeStyle = tc('#ffd0ee'); g.setLineDash([lw * 2.5, lw * 2]); g.stroke(grow); g.setLineDash([]);
    }
  }

  /** Voile sombre et anneaux de « Montrer » : redessinés à chaque image, hors du cache du décor. */
  private drawFocus(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay): void {
    const g = this.g, f = ov.focus;
    if (!f) return;
    g.fillStyle = 'rgba(8,4,8,' + FOCUS_VEIL + ')';
    g.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    const z = this.zoomNow;
    const rr = Math.max(FOCUS_RING_MIN_PX / z, 0.7);
    g.lineWidth = Math.max(2 / z, 0.08);
    for (const o of state.organs.values()) {
      if (!f.types.has(o.type)) continue;
      if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
      const x = o.x + 0.5, y = o.y + 0.5;
      drawOrgan(g, o.type, x, y, 1, time, ORGANS[o.type].color);
      g.strokeStyle = ORGAN_CAT[o.type] || CAT_COL.recolte;
      g.beginPath(); g.arc(x, y, rr, 0, TAU); g.stroke();
    }
  }

  /**
   * Marqueurs de problème, visibles à tous les zooms : triangle plein au-dessus d'un organe coupé, à sec ou blessé.
   * Rouge pour coupé ou blessé, orange pour à sec ; jamais animé. Au plus PROBLEM_MAX, les plus proches du centre.
   */
  private probRed: Path2D | null = null; private probOrange: Path2D | null = null; private probCount = 0; private probZoom = 0;
  private probAge = 1e9;
  private drawProblems(state: GameState, x0: number, y0: number, x1: number, y1: number, cam: Camera): void {
    const g = this.g, z = this.zoomNow;
    // la liste ne se refait que toutes les PROBLEM_REFRESH images, sur une vue élargie de PROBLEM_MARGIN tuiles
    if (++this.probAge >= PROBLEM_REFRESH || z !== this.probZoom) {
      this.probAge = 0;
      const cands: { x: number; y: number; red: boolean; d: number }[] = [];
      const dryCache = new Map<string, boolean>();
      const cx = cam.x, cy = cam.y, m = PROBLEM_MARGIN;
      for (const o of state.organs.values()) {
        if (o.x < x0 - m || o.x > x1 + m || o.y < y0 - m || o.y > y1 + m) continue;
        const p = problemOf(state, o, dryCache);
        if (!p.cut && !p.dry && !p.hurt) continue;
        cands.push({ x: o.x + 0.5, y: o.y + 0.5, red: p.cut || p.hurt, d: (o.x - cx) * (o.x - cx) + (o.y - cy) * (o.y - cy) });
      }
      if (cands.length > PROBLEM_MAX) { cands.sort((a, b) => a.d - b.d); cands.length = PROBLEM_MAX; }
      const side = Math.max(PROBLEM_MIN_PX / z, 0.5);
      const red = new Path2D(), orange = new Path2D();
      for (const q of cands) {
        const ty = q.y - 0.48, hh = side * 0.9, pa = q.red ? red : orange;
        pa.moveTo(q.x, ty); pa.lineTo(q.x - side / 2, ty - hh); pa.lineTo(q.x + side / 2, ty - hh); pa.closePath();
      }
      this.probRed = red; this.probOrange = orange; this.probCount = cands.length; this.probZoom = z;
    }
    if (!this.probCount) return;
    g.lineJoin = 'round'; g.lineWidth = 3 / z;
    g.strokeStyle = 'rgba(20,8,16,0.95)';
    g.stroke(this.probRed!); g.stroke(this.probOrange!);
    g.fillStyle = '#ff4a3a'; g.fill(this.probRed!);
    g.fillStyle = '#ff9a2a'; g.fill(this.probOrange!);
  }

  /** Zone d'influence d'un nodule : un voile plein et léger, pas un cercle de tir. */
  private zone(x: number, y: number, r: number, ok: boolean): void {
    const g = this.g;
    const grad = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    grad.addColorStop(0, ok ? tc('rgba(255,143,192,0.05)') : 'rgba(255,90,60,0.05)');
    grad.addColorStop(1, ok ? tc('rgba(255,143,192,0.2)') : 'rgba(255,90,60,0.2)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = ok ? tc('rgba(255,190,225,0.75)') : 'rgba(255,120,90,0.75)'; g.lineWidth = 0.07;
    g.stroke();
  }

  /** multiplicateur de portée des organes (évolutions) */
  private reachMod(state: GameState): number {
    const m = state.evo && state.evo.mods ? (state.evo.mods as { organRange?: number }).organRange : 1;
    return typeof m === 'number' && m > 0 ? m : 1;
  }

  private range(x: number, y: number, r: number, col: string): void {
    const g = this.g;
    g.fillStyle = 'rgba(255,255,255,0.045)';
    g.strokeStyle = col; g.lineWidth = 0.06;
    g.setLineDash([0.3, 0.22]);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
    g.setLineDash([]);
  }

  /** Méga harponnée (ralentie) : trois barbes plantées autour du corps et un cercle de câble tendu. Fixe, donc identique en Effets réduits. */
  private drawHarponnee(x: number, y: number, r: number): void {
    const g = this.g;
    const clair = this.pal.mode === 'daltonisme' ? '#ffffff' : this.pal.mode === 'contraste' ? '#ffe066' : '#f0c878';
    g.save();
    g.strokeStyle = clair; g.lineWidth = 0.06; g.globalAlpha = 0.85;
    g.setLineDash([0.18, 0.12]);
    g.beginPath(); g.arc(x, y, r * 0.95, 0, TAU); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#eaf6ff'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.04; g.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const a = 0.6 + i * 2.0944, px = x + Math.cos(a) * r * 0.95, py = y + Math.sin(a) * r * 0.95;
      g.beginPath(); g.moveTo(px + Math.cos(a) * 0.3, py + Math.sin(a) * 0.3); g.lineTo(px + Math.cos(a + 2.4) * 0.14, py + Math.sin(a + 2.4) * 0.14); g.lineTo(px + Math.cos(a - 2.4) * 0.14, py + Math.sin(a - 2.4) * 0.14); g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
  }

  /** Filet de lance-filets : maillage clair (anneau, rayons, mailles) sur la créature clouée. Fixe, donc identique en Effets réduits. */
  private drawFilet(x: number, y: number, r: number, a: number): void {
    const g = this.g;
    g.save();
    g.globalAlpha = 0.9 * a;
    g.lineWidth = Math.max(0.04, 1.3 / this.zoomNow);
    g.strokeStyle = '#0a1420';
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1) { g.strokeStyle = '#eafff0'; g.lineWidth = Math.max(0.025, 0.8 / this.zoomNow); }
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.arc(x, y, r * 0.55, 0, TAU);
      for (let k = 0; k < 8; k++) {
        const an = k * TAU / 8;
        g.moveTo(x + Math.cos(an) * r * 0.1, y + Math.sin(an) * r * 0.1);
        g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r);
      }
      g.stroke();
    }
    g.restore();
  }

  /** Fouisseuse révélée par un chien renifleur : anneau pointillé jaune pâle et trois repères, lisible sous la motte. */
  private drawRevelee(x: number, y: number): void {
    const g = this.g;
    g.save();
    g.strokeStyle = '#0a1420'; g.lineWidth = Math.max(0.07, 2.4 / this.zoomNow);
    g.setLineDash([0.16, 0.12]);
    g.beginPath(); g.arc(x, y, 0.62, 0, TAU); g.stroke();
    g.strokeStyle = '#ffe8a0'; g.lineWidth = Math.max(0.04, 1.4 / this.zoomNow);
    g.beginPath(); g.arc(x, y, 0.62, 0, TAU); g.stroke();
    g.setLineDash([]);
    g.beginPath();
    for (let k = 0; k < 3; k++) { const an = -Math.PI / 2 + (k - 1) * 0.5; g.moveTo(x + Math.cos(an) * 0.7, y + Math.sin(an) * 0.7); g.lineTo(x + Math.cos(an) * 0.95, y + Math.sin(an) * 0.95); }
    g.stroke();
    g.restore();
  }

  /** Contraste élevé : anneau clair sous un ennemi pour le détacher du terrain. */
  private anneauEnnemi(x: number, y: number, type: string): void {
    const g = this.g;
    const r = estBoss(type as HumanId) ? rayonHumain(type as HumanId) : type === 'titan' ? 1.6 : type === 'marcheur' || type === 'barge' ? 0.85 : 0.5;
    g.strokeStyle = this.pal.contourEnnemi!; g.lineWidth = this.pal.largeurEnnemi;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  }

  private bar(x: number, y: number, w: number, f: number, human: boolean): void {
    const g = this.g;
    f = Math.max(0, Math.min(1, f));
    g.fillStyle = 'rgba(8,4,8,0.85)';
    g.fillRect(x - w / 2 - 0.03, y - 0.03, w + 0.06, 0.16);
    const pb = this.pal.barre;
    g.fillStyle = human ? pb.ennemi : f > 0.5 ? pb.bon : f > 0.25 ? pb.moyen : pb.bas;
    g.fillRect(x - w / 2, y, w * f, 0.1);
    if (!human) {
      // repères aux seuils de couleur (moitié, quart) : l'état se lit sans distinguer les teintes.
      // Un pixel réel de large, sombre sur la part pleine, clair sur la part vide (le fond de la barre est sombre).
      const tw = Math.max(0.024, 1 / (this.zoomNow * this.dpr));
      for (const m of [0.25, 0.5]) {
        g.fillStyle = f > m ? 'rgba(8,4,8,0.95)' : 'rgba(255,255,255,0.8)';
        g.fillRect(x - w / 2 + w * m - tw / 2, y - 0.03, tw, 0.16);
      }
    }
  }

  // ------------------------------------------------------------ unités
  private dir(id: number, x: number, y: number, px: number | undefined, py: number | undefined): number {
    if (px !== undefined && py !== undefined) {
      const dx = x - px, dy = y - py;
      if (dx * dx + dy * dy > 1e-6) { const a = Math.atan2(dy, dx); this.facing.set(id, a); return a; }
    }
    return this.facing.get(id) ?? 0;
  }

  /** Kraken des lacs : ce que la seconde passe (tentacules, par-dessus les humains) retient de la première (objet réutilisé, rien n'est alloué par image). */
  private krakenVu: Creature | null = null;
  private krakenX = 0; private krakenY = 0; private krakenCap = 0;
  private krakenCtx: CtxKraken = { calm: false, pal: undefined as unknown as CtxKraken['pal'], nuit: 0, z: 30, eau: null };
  private krakenEtat: GameState | null = null;
  private readonly krakenEau = (tx: number, ty: number): boolean => this.krakenEtat !== null && this.chunks.terrainAt(this.krakenEtat, tx, ty) === Terrain.Eau;
  /** Première passe du Kraken : le corps sous la surface (position interpolée), barre de vie une fois émergé. */
  private krakenCorps(state: GameState, c: Creature, x: number, y: number, time: number): void {
    const k = this.krakenCtx;
    k.calm = this.calm || this.reduced; k.pal = this.pal; k.nuit = this.nuitDe(state); k.z = this.zoomNow;
    this.krakenEtat = state; k.eau = this.krakenEau;
    const cap = c.kr !== undefined ? c.kr.ha : this.facing.get(c.id) ?? 0;
    this.krakenVu = c; this.krakenX = x; this.krakenY = y; this.krakenCap = cap;
    dessinerKrakenCorps(this.g, c, x, y, cap, time, k);
    if (c.burrow !== true) this.bar(x, y - KRAKEN_R - 0.9, 5.2, c.hp / c.maxHp, false);
  }
  /** Seconde passe du Kraken : les huit tentacules, au-dessus des humains. */
  private krakenTentacules(state: GameState, time: number): void {
    const c = this.krakenVu;
    if (c === null) return;
    this.krakenVu = null;
    dessinerKrakenTentacules(this.g, state, c, this.krakenX, this.krakenY, this.krakenCap, time, this.krakenCtx);
  }
  /** Reine des tempêtes : réglages du dessin de la tempête et état lu par sa silhouette (objets réutilisés), âge du dernier éclair visible. */
  private optsTempete = { calme: false, lowDetail: false, mode: 'normales' as OptsTempete['mode'], style: 'classique' as Style };
  private tempeteLu: EtatCreature = { tempete: { px: 0, calm: false, fragile: false, genre: 0 } };
  private ageTempete = -1;
  private nueeLu: EtatCreature = { nuee: { ouvert: 0, salve: 0, calm: false, style: 'classique', alt: 1 } };
  private etatNuee(c: Creature): EtatCreature {
    const e = this.nueeLu.nuee as NonNullable<EtatCreature['nuee']>, a = nueeAspect(c);
    e.ouvert = a.ouvert; e.salve = a.salve; e.calm = this.calm || this.reduced; e.style = styleCourant();
    return this.nueeLu;
  }
  private etatTempete(state: GameState, c: Creature): EtatCreature {
    const e = this.tempeteLu.tempete as NonNullable<EtatCreature['tempete']>;
    e.px = this.zoomNow * this.dpr; e.calm = this.calm || this.reduced; e.fragile = tempeteFragile(c); e.genre = genreEclair(state);
    return this.tempeteLu;
  }

  /** Ce que le dessin du serpent lit de lui (objet réutilisé : rien n'est alloué par image). */
  private serpentLu: EtatCreature = { serpent: { ring: [], n: 0, alt: 1, dive: false, px: 0, dx: 0, dy: 0, calm: false } };
  private etatSerpent(c: Creature, sp: NonNullable<Creature['sp']>, x: number, y: number): EtatCreature {
    const e = this.serpentLu.serpent as NonNullable<EtatCreature['serpent']>;
    e.ring = sp.ring; e.n = serpentAnneaux(c.hp / c.maxHp); e.alt = serpentAlt(sp); e.dive = sp.dive > 0;
    e.px = this.zoomNow * this.dpr; e.dx = x - c.x; e.dy = y - c.y; e.calm = this.calm || this.reduced;
    return this.serpentLu;
  }

  private drawUnits(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay): void {
    const g = this.g, a = ov.alpha;
    if (this.facing.size > 4000) this.facing.clear();
    const pos = (id: number, x: number, y: number): [number, number, number] => {
      const px = ov.prevX.get(id), py = ov.prevY.get(id);
      const ang = this.dir(id, x, y, px, py);
      if (px === undefined || py === undefined || Math.abs(x - px) > 2 || Math.abs(y - py) > 2) return [x, y, ang];
      return [px + (x - px) * a, py + (y - py) * a, ang];
    };
    const cf = this.cfgForts;
    cf.calm = this.calm; cf.reduced = this.reduced; cf.lowDetail = this.lowDetail;
    cf.nuit = this.nuitDe(state);
    cf.mode = this.pal.mode; cf.accent = this.pal.ennemi; cf.contour = this.pal.contourEnnemi; cf.d = this.zoomNow * this.dpr;
    this.forts.suivre(state, time);
    this.forts.dessinerRuines(g, x0, y0, x1, y1, time, cf);
    for (const o of state.outposts.values()) {
      if (o.x < x0 - 6 || o.x > x1 + 6 || o.y < y0 - 6 || o.y > y1 + 6) continue;
      const ox = Number.isInteger(o.x) ? o.x + 0.5 : o.x, oy = Number.isInteger(o.y) ? o.y + 0.5 : o.y;
      if (o.kind === 'forteresse') {
        let broke = this.shieldSeen.get(o.id);
        if (o.shielded) { if (broke !== -1) this.shieldSeen.set(o.id, -1); broke = -1; }
        else if (broke === -1) { broke = time; this.shieldSeen.set(o.id, time); }
        const sh = broke !== undefined && broke >= 0 ? (time - broke) / 1.4 : -1;
        this.forts.dessiner(g, state, o, ox, oy, time, cf, sh);
        this.bar(ox, oy - 4, 5, o.hp / o.maxHp, true);
      } else if (o.kind === 'bastion') {
        this.forts.dessiner(g, state, o, ox, oy, time, cf, -1);
        this.bar(ox, oy - 2.5, 3.4, o.hp / o.maxHp, true);
      } else if (o.special === 'antenne') {
        this.forts.dessiner(g, state, o, ox, oy, time, cf, -1);
        if (o.hp < o.maxHp) this.bar(ox, oy - 2.3, 2.2, o.hp / o.maxHp, true);
      } else {
        this.forts.dessiner(g, state, o, ox, oy, time, cf, -1);
        if (o.hp < o.maxHp) this.bar(ox, oy - 1.75, 2.2, o.hp / o.maxHp, true);
      }
    }
    this.drawHunts(state, x0, y0, x1, y1);
    if (state.flaques !== undefined) this.dessinerFlaques(state, x0, y0, x1, y1, time);
    if (state.braises !== undefined) this.dessinerBraises(state, x0, y0, x1, y1, time);
    if (this.zoomNow < 15 || (this.lowDetail && state.humans.size + state.creatures.size > 120 && this.zoomNow < 26)) { this.drawUnitsFar(state, x0, y0, x1, y1, ov, time); return; }
    const niv = this.niveauAnim = niveauAnimation(this.qualPref, this.lowDetail, this.calm || this.reduced);
    const animVar = niv !== 'ancien', animMarche = marcheAnimee(niv), animActions = actionsAnimees(niv), A = this.anim;
    if (animActions) A.observer(state.fx, state.tick, time, this.frameNo, state.humans, state.creatures);
    if (this.frameNo % 300 === 0) A.purger(this.frameNo);
    if (animActions) { this.dessinerChutes(time); this.dessinerDouilles(time); }
    for (const an of state.animals.values()) {
      if (an.x < x0 - 1 || an.x > x1 + 1 || an.y < y0 - 1 || an.y > y1 + 1) continue;
      const [x, y, ang] = pos(an.id, an.x, an.y);
      const moving = ov.prevX.get(an.id) !== an.x || ov.prevY.get(an.id) !== an.y;
      drawAnimal(g, an.type, x, y, 1, ang, moving ? time : 0, ANIMALS[an.type].color);
    }
    const evoPlaques = state.evo.levels.cb_plaques ?? 0, evoVenin = state.evo.levels.cb_venin ?? 0;
    const nuitCreatures = this.nuitDe(state); // les yeux des noctules luisent la nuit
    // brouilleurs : ondes autour d'eux (sous les créatures), petit signe sur les créatures prises dans la zone
    const zonesB = zonesBrouillage(state.humans.values());
    let optB: OptionsBrouillage | null = null;
    if (zonesB.length > 0) {
      optB = { style: styleCourant(), calme: this.calm || this.reduced, simple: this.lowDetail, zoom: this.zoomNow, nuit: nuitCreatures };
      for (const z of zonesB) {
        const rz = rayonBrouillage(z) + 2;
        if (z.x < x0 - rz || z.x > x1 + rz || z.y < y0 - rz || z.y > y1 + rz) continue;
        const [zx, zy] = pos(z.id, z.x, z.y);
        dessinerOndes(g, zx, zy, time, optB, rayonBrouillage(z));
      }
    }
    for (const c of state.creatures.values()) {
      // le serpent est long : sa tête peut être hors de la vue alors que sa queue y est encore
      const mg = c.sp !== undefined ? 16 : c.kr !== undefined ? 12 : c.tp !== undefined ? 4 : c.nm !== undefined ? 8 : 1;
      if (c.x < x0 - mg || c.x > x1 + mg || c.y < y0 - mg || c.y > y1 + mg) continue;
      const [x, y, ang] = pos(c.id, c.x, c.y);
      // ailes et méga : en Effets réduits, battements et halo restent figés (t = 0)
      const cd = CREATURES[c.type];
      if (cd.kraken === true) { this.krakenCorps(state, c, x, y, time); continue; } // le Kraken a son propre dessin (krakenDessin.ts), tentacules en seconde passe
      const ccol = couleurAmi(this.pal, c.type, cd.color);
      const etat = cd.burrower || cd.kamikaze || cd.swarm ? { burrow: c.burrow, fuse: c.fuse, seed: c.id, calm: this.calm || this.reduced }
        : c.sp !== undefined ? this.etatSerpent(c, c.sp, x, y) : cd.tempete === true ? this.etatTempete(state, c) : cd.nueemere === true ? this.etatNuee(c) : cd.celeste === true ? { celeste: { soin: phaseSoin(c), fil: filamentsActifs(c) } }
        : cd.noctule === true ? { noctule: { dort: c.perche === true, nuit: nuitCreatures, ebloui: estEblouie(state, c), detail: !this.lowDetail, seed: c.id } } : undefined;
      if (estEscadrille(c.type)) this.dessinerEscadrille(c, x, y, ang, ccol, niv, time);
      else if (niv === 'ancien') {
        const vivant = (cd.flying || cd.mega || cd.burrower || cd.kamikaze) && (this.calm || this.reduced) ? 0 : time;
        drawCreature(g, c.type, x, y, 1, ang, vivant, ccol, etat);
      } else if (niv === 'fixe') drawCreature(g, c.type, x, y, 1, ang, 0, ccol, etat);
      else {
        // horloge de pas propre à l'unité : pattes proportionnelles à la vitesse réelle, ailes toujours battantes
        const f = A.fiche(c.id, c.type, false, x, y, ang, time);
        const dt = time - f.t;
        f.v = vitesseLissee(f.v, Math.hypot(x - f.x, y - f.y), dt);
        f.ta = avancerHorloge(f.ta, dt, f.v, cd.speed, cd.flying === true);
        f.x = x; f.y = y; f.ang = ang; f.t = time; f.vu = this.frameNo; f.col = ccol;
        // étirement le long de la vitesse, tassement à l'impact d'une morsure et à l'atterrissage (voir etirement.ts)
        const sol = (c.burrow === true ? 1 : 0) | (c.net !== undefined ? 2 : 0);
        if (animActions && (((f.sol & 1) !== 0 && (sol & 1) === 0) || ((f.sol & 2) === 0 && (sol & 2) !== 0))) f.pose = time;
        f.sol = sol;
        let et: Etirement | null = null;
        if (c.burrow !== true && etirable(cd, c.sp !== undefined)) {
          et = facteursEtirement(f.v, animActions ? time - f.mord : 1e9, animActions ? time - f.pose : 1e9, this.etir);
          if (negligeable(et)) et = null;
        }
        if (et !== null) { g.save(); g.translate(x, y); g.rotate(ang); g.scale(et.along, et.across); g.rotate(-ang); g.translate(-x, -y); }
        const lourd = cd.mega === true && cd.flying !== true;
        const mord = animActions ? courbeMorsure(time - f.mord) : 0;
        if (lourd || mord > 0) {
          // démarche pesante des mégas (roulis et rebond lents) et avancée de la tête à la morsure
          const sh = mord > 0 ? Math.min(0.35, 0.7 * rayonCreature(c.type)) * mord : 0;
          const roll = lourd ? Math.sin(f.ta * 2) * 0.03 * Math.min(1, f.v / Math.max(0.1, cd.speed)) : 0;
          const bob = lourd ? -Math.abs(Math.sin(f.ta * 2)) * 0.03 * Math.min(1, f.v / Math.max(0.1, cd.speed)) : 0;
          const px = x + Math.cos(ang) * sh, py = y + Math.sin(ang) * sh + bob;
          if (roll !== 0) {
            g.save(); g.translate(px, py); g.rotate(roll); g.translate(-px, -py);
            drawCreature(g, c.type, px, py, 1, ang, f.ta, ccol, etat);
            g.restore();
          } else drawCreature(g, c.type, px, py, 1, ang, f.ta, ccol, etat);
        } else drawCreature(g, c.type, x, y, 1, ang, f.ta, ccol, etat);
        if (et !== null) g.restore();
      }
      // sim-06 : repli vers le foyer, un anneau clair pointillé
      if (c.retreat) {
        g.save();
        g.strokeStyle = '#8fe0ff'; g.globalAlpha = 0.85; g.lineWidth = Math.max(0.04, 1.2 / this.zoomNow);
        g.setLineDash([0.12, 0.1]);
        g.beginPath(); g.arc(x, y, c.type === 'colosse' ? 1.15 : Math.max(0.46, rayonCreature(c.type) + 0.15), 0, TAU); g.stroke();
        g.restore();
      }
      // lance-filets : la créature clouée au sol est prise dans un filet ; chien renifleur : la fouisseuse révélée est cernée d'un anneau
      // évolutions de bibittes : plaques sombres (Plaques chitineuses) et gouttes de venin (Crocs venimeux)
      if ((evoPlaques > 0 || evoVenin > 0) && !cd.swarm && c.burrow !== true) {
        drawMarquesBibitte(g, x, y, Math.max(0.3, rayonCreature(c.type)), ang, this.calm || this.reduced ? 0 : time, evoPlaques, evoVenin, couleurVenin(this.pal));
      }
      if (optB !== null && !cd.swarm && c.burrow !== true && estBrouille(zonesB, c.x, c.y)) dessinerSigne(g, x, y, Math.max(0.5, rayonCreature(c.type)) + 0.35, time, c.id, optB);
      if (c.net !== undefined) this.drawFilet(x, y, cd.flying && !cd.swarm ? 0.62 : 0.4, 1);
      if (c.harpon !== undefined) this.drawHarponnee(x, y, Math.max(0.5, rayonCreature(c.type)));
      if (c.burrow === true && c.revealed !== undefined) this.drawRevelee(x, y);
      if ((c.hp < c.maxHp || cd.mega) && (c.burrow !== true || c.revealed !== undefined) && !cd.swarm) { const rc = rayonCreature(c.type); this.bar(x, y - (rc >= 1 ? rc + 0.25 : 0.6), rc >= 1 ? rc * 1.8 : 0.7, c.hp / c.maxHp, false); }
    }
    // escadrille : bombes d'acide en vol, au-dessus des unités
    if (state.bombes !== undefined) {
      const tb = this.calm || this.reduced ? 0 : time;
      for (const b of state.bombes) if (b.x1 > x0 - 4 && b.x1 < x1 + 4 && b.y1 > y0 - 6 && b.y1 < y1 + 4) drawBombe(g, b, tb);
    }
    // fusées éclairantes : au-dessus des unités (le haut de l'écran est « en l'air »)
    if (state.fusees !== undefined) {
      const tf = this.calm || this.reduced ? 0 : time;
      const of = { style: styleCourant(), calme: this.calm || this.reduced, simple: this.lowDetail };
      for (const f of state.fusees) if (f.x > x0 - 8 && f.x < x1 + 8 && f.y > y0 - 12 && f.y < y1 + 8) drawFusee(g, f, tf, of);
    }
    // humains : ombre portée et socle clair sous chaque unité au sol, repère discret des plus dangereux
    const list: Human[] = [], hx: number[] = [], hy: number[] = [], ha: number[] = [];
    const socle = new Path2D(), ombre = new Path2D(), ombreBoss = new Path2D();
    let bossVu = false, phare = false;
    for (const h of state.humans.values()) {
      if (estBoss(h.type)) bossVu = true;
      if (h.x < x0 - 3 || h.x > x1 + 3 || h.y < y0 - 3 || h.y > y1 + 3) continue;
      const [x, y, ang] = pos(h.id, h.x, h.y);
      list.push(h); hx.push(x); hy.push(y); ha.push(ang);
      const r = rayonHumain(h.type);
      if (h.type === 'zeppelin') {
        // l'ombre du Zeppelin : énorme et très décalée (il vole haut), étirée dans le sens du vol, elle glisse sur la colonie
        ombreBoss.moveTo(x + 2.4 + ZEP_L * 0.95, y + 3.8); ombreBoss.ellipse(x + 2.4, y + 3.8, ZEP_L * 0.95, ZEP_W * 0.92, ang, 0, TAU);
        continue;
      }
      if (h.type === 'phare') {
        // l'ombre de la tour : longue, étirée à l'opposé de son faisceau, qui glisse sur le sol
        ombrePhare(ombreBoss, h, x, y, ang);
      }
      if (h.type === 'gyrodyne') {
        // l'ombre du gyrodyne : disque du rotor et fuselage, nettement décalés (il vole haut), qui glissent sur la colonie
        ombreBoss.moveTo(x + 1.1 + GYRO_ROTOR * 0.9, y + 1.9); ombreBoss.ellipse(x + 1.1, y + 1.9, GYRO_ROTOR * 0.9, GYRO_ROTOR * 0.8, 0, 0, TAU);
        ombreBoss.moveTo(x + 1.1 + 2.4, y + 1.9); ombreBoss.ellipse(x + 1.1, y + 1.9, 2.4, 0.55, ang, 0, TAU);
        continue;
      }
      if (h.type === 'croiseur') {
        // l'ombre du croiseur : immense, étirée dans le sens du vol, qui glisse sur le sol sous lui
        ombreBoss.moveTo(x + 1.4 + r * 0.95, y + 2.4); ombreBoss.ellipse(x + 1.4, y + 2.4, r * 0.95, r * 0.42, ang, 0, TAU);
        continue;
      }
      if (HUMANS[h.type].flying) {
        // volant : ombre décalée, plus petite, loin sous l'appareil
        ombre.moveTo(x + 0.3 + r * 0.55, y + 0.5); ombre.ellipse(x + 0.3, y + 0.5, r * 0.55, r * 0.28, 0, 0, TAU);
        continue;
      }
      ombre.moveTo(x + 0.07 + r * 0.8, y + 0.1); ombre.ellipse(x + 0.07, y + 0.1, r * 0.8, r * 0.62, 0, 0, TAU);
      if (h.type === 'titan' || estBoss(h.type)) continue;
      const rs = h.type === 'marcheur' ? 0.82 : 0.44;
      socle.moveTo(x + rs, y + 0.04); socle.ellipse(x, y + 0.04, rs, rs * 0.86, 0, 0, TAU);
    }
    if (bossVu) { g.fillStyle = this.calm ? 'rgba(6,3,10,0.28)' : 'rgba(6,3,10,0.42)'; g.fill(ombreBoss); }
    // Zeppelin : ombres d'alerte des bombes, au sol sous les unités ; ombre de l'épave en chute
    const tZ = this.calm || this.reduced ? 0 : time;
    for (let i = 0; i < list.length; i++) if (list[i].type === 'zeppelin') alerteBombes(g, list[i], tZ, this.calm || this.reduced);
    for (let i = 0; i < list.length; i++) if (list[i].type === 'moissonneuse') sousMoissonneuse(g, list[i], hx[i], hy[i], tZ, this.calm || this.reduced);
    for (let i = 0; i < list.length; i++) if (list[i].type === 'phare') {
      if (!phare) { phare = true; organesEclaires(g, state, tZ, this.calm || this.reduced); }
      const gens: { x: number; y: number }[] = [];
      for (let j = 0; j < list.length; j++) if (!estBoss(list[j].type)) gens.push({ x: hx[j], y: hy[j] });
      souPhare(g, list[i], hx[i], hy[i], tZ, this.calm || this.reduced, this.nuitDe(state), gens);
    }
    for (let i = 0; i < list.length; i++) if (list[i].type === 'regie') {
      const gens: { x: number; y: number }[] = [];
      for (let j = 0; j < list.length; j++) if (!estBoss(list[j].type)) gens.push({ x: hx[j], y: hy[j] });
      souRegie(g, list[i], hx[i], hy[i], tZ, this.calm || this.reduced, gens);
    }
    for (let i = 0; i < list.length; i++) if (list[i].type === 'portique') souPortique(g, list[i], hx[i], hy[i], tZ, this.calm || this.reduced);
    // (un portique hors champ : ses anneaux de largage, posés autour du cerveau, se dessinent quand même)
    if (bossVu) for (const h of state.humans.values()) if (h.type === 'portique' && !list.includes(h) && marquesPortiqueDansVue(h, x0, y0, x1, y1)) souPortique(g, h, h.x, h.y, tZ, this.calm || this.reduced);
    // (Régie, Gyrodyne, Phare, Pompe, Excavatrice hors champ : leur cercle, leur ligne de passe, leur faisceau, leur tuyau ou leurs équerres touchent pourtant la vue)
    if (bossVu) for (const h of state.humans.values()) if (!list.includes(h) && marquesBossDansVue(h, x0, y0, x1, y1, state.brain.x + 0.5, state.brain.y + 0.5)) this.marquesBossHors(g, state, h, tZ, h.x, h.y, list, hx, hy);
    for (let i = 0; i < list.length; i++) if (list[i].type === 'excavatrice') souExcavatrice(g, list[i], hx[i], hy[i], tZ, this.calm || this.reduced);
    for (let i = 0; i < list.length; i++) if (list[i].type === 'pompe') souPompe(g, list[i], hx[i], hy[i], state.brain.x + 0.5, state.brain.y + 0.5, tZ, this.calm || this.reduced);
    for (let i = 0; i < list.length; i++) if (list[i].type === 'gyrodyne') sousGyrodyne(g, list[i], hx[i], hy[i], tZ, this.calm || this.reduced);
    const chZ = state.chutesZep;
    if (chZ !== undefined) for (let i = 0; i < chZ.length; i++) ombreChute(g, chZ[i], state.tick - 1 + a, this.calm || this.reduced);
    if (list.length) {
      g.fillStyle = 'rgba(8,3,12,0.3)'; g.fill(ombre);
      g.fillStyle = 'rgba(120,190,255,0.16)'; g.fill(socle);
      g.strokeStyle = 'rgba(170,220,255,0.6)'; g.lineWidth = 0.035; g.stroke(socle);
    }
    const hs = this.humSprites, tm = g.getTransform();
    if (this.neige) {
      // traces de pas dans la neige, sous les humains
      this.pas.cap = this.lowDetail ? PAS_CAP_BASSE : PAS_CAP;
      this.pas.draw(g, x0 - 1, y0 - 1, x1 + 1, y1 + 1, time, this.pal.mode === 'contraste');
    }
    const droit = tm.b === 0 && tm.c === 0 && tm.a === tm.d;
    const reg = { calm: this.calm, reduced: this.reduced, lowDetail: this.lowDetail };
    const mode = this.pal.mode;
    // foule : les repères de danger ordinaires (anneau orangé ou menthe) sont regroupés en un tracé par style, sous les lutins
    const foule = list.length >= FOULE_HUMAINS;
    const fouleTournee = droit && list.length >= FOULE_LUTINS_TOURNES;
    let reperes: Map<ReperDanger, Path2D> | null = null;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (h.type === 'zeppelin' || estBoss(h.type)) continue;
      const rep = reperDangerMemo(h.type, mode);
      if (rep === null) continue;
      reperes ??= this.reperes;
      let pa = reperes.get(rep);
      if (pa === undefined) { pa = new Path2D(); reperes.set(rep, pa); }
      const r = rayonHalo(h.type);
      pa.moveTo(hx[i] + r, hy[i]); pa.arc(hx[i], hy[i], r, 0, TAU);
    }
    if (reperes !== null) {
      for (const [rep, pa] of reperes) { g.globalAlpha = rep.alpha; g.strokeStyle = rep.couleur; g.lineWidth = rep.largeur; g.stroke(pa); }
      g.globalAlpha = 1; reperes.clear();
    }
    for (let i = 0; i < list.length; i++) {
      const h = list[i], x = hx[i], y = hy[i];
      if (this.pal.contourEnnemi) this.anneauEnnemi(x, y, h.type);
      if (h.type === 'renifleur') {
        // portée du flair : un grand cercle pointillé très discret
        g.save(); g.globalAlpha = 0.22; g.strokeStyle = '#ffe8a0'; g.lineWidth = Math.max(0.03, 1 / this.zoomNow); g.setLineDash([0.25, 0.3]);
        g.beginPath(); g.arc(x, y, HUMANS.renifleur.reveal ?? 7, 0, TAU); g.stroke(); g.restore();
      }
      const rep = h.type === 'zeppelin' || estBoss(h.type) ? reperDangerMemo(h.type, mode) : null; // les autres : déjà tracés en groupe plus haut
      if (rep) {
        g.globalAlpha = rep.alpha; g.strokeStyle = rep.couleur; g.lineWidth = rep.largeur;
        g.beginPath();
        if (h.type === 'zeppelin') g.ellipse(x, y, ZEP_L + 0.4, ZEP_W + 0.35, ha[i], 0, TAU); else g.arc(x, y, rayonHalo(h.type), 0, TAU);
        g.stroke();
        g.globalAlpha = 1;
        if (h.type === 'zeppelin') faisceauZeppelin(g, h, x, y, ha[i], this.nuitDe(state));
      }
      // variation individuelle (hachage de l'identifiant) : taille, teinte de l'uniforme (couleurs Normales), casque ; aucune en Basse
      const vr = animVar ? varianteHumain(h.id, h.type) : VARIANTE_NEUTRE;
      const col0 = couleurEnnemi(this.pal, h.type, HUMANS[h.type].color);
      const col = vr.teinte !== 0 && mode === 'normales' ? couleurVariante(col0, vr.teinte) : col0;
      if (h.mark !== undefined) drawMarque(g, x, y, rayonHumain(h.type) + 0.45, h.mark, this.calm || this.reduced ? 0 : time);
      // animation : image clé de marche (jambes, rotors, roues) selon la vitesse réelle, recul au tir
      let img = -1, rx = 0, ry = 0, tirAge = 1e9, tk = 0;
      let susp: Suspension | null = null;
      if (animMarche) {
        const f = A.fiche(h.id, h.type, true, x, y, ha[i], time);
        const dt = time - f.t, dist = Math.hypot(x - f.x, y - f.y);
        f.v = vitesseLissee(f.v, dist, dt);
        const cad = cadenceVol(h.type);
        if (cad > 0) { if (dt > 0 && dt < 0.25) f.phase += dt * cad; } else f.phase = avancerPhase(f.phase, dist, fouleeHumain(h.type));
        f.x = x; f.y = y; f.ang = ha[i]; f.t = time; f.vu = this.frameNo; f.col = col;
        img = imageHumain(h.type, f.phase, f.v);
        if (h.type === 'camion') susp = suspensionCamion(f.phase, f.v);
        if (animActions) {
          if (reagitAuxCoups(h.type)) {
            // coup reçu : les points de vie baissent, flash clair et petit recul
            if (f.hp >= 0 && h.hp < f.hp) f.touche = time;
            f.hp = h.hp;
            tk = courbeTouche(time - f.touche);
            if (tk > 0) { const k = reculTouche(h.type, tk); rx -= Math.cos(ha[i]) * k; ry -= Math.sin(ha[i]) * k; }
          }
          tirAge = time - f.tir;
          const rc = courbeRecul(tirAge);
          if (rc > 0) { const k = reculHumain(h.type) * rc; rx = -Math.cos(ha[i]) * k; ry = -Math.sin(ha[i]) * k; }
        }
      }
      let haut = 0;
      if (h.par !== undefined) { haut = Math.min(1, h.par / BOSS.zeppelin.descent) * 5.5; ry -= haut; }
      const bal = balancementMarche(h.type, reg);
      const moving = ov.prevX.get(h.id) !== h.x || ov.prevY.get(h.id) !== h.y;
      const pose = susp !== null ? susp : poseMarche(bal, time, phaseHumain(h.id), moving || !!HUMANS[h.type].flying);
      if (moving && (h.type === 'camion' || animMarche)) {
        // poussière derrière les machines qui roulent ou marchent (blanche sur la neige) ; le camion en laisse aussi en Basse
        const ep = echellePoussiere(h.type);
        // foule : la poussière des petites machines ne se voit plus, on n'en garde qu'une sur trois (les grosses et les boss gardent la leur)
        if (ep > 0 && (!foule || ep >= 2 || h.id % 3 === 0)) this.convoi.poussiere(g, x, y, ha[i], h.id, time, this.zoomNow, this.calm || this.reduced, this.lowDetail, ep, this.neige ? '#dfe8f0' : '#b9a98a');
      }
      if (this.neige && moving && !HUMANS[h.type].flying && !estBoss(h.type)) this.pas.note(h.id, x, y, ha[i], time);
      if (droit && hs.get(h.type, col, tm.a, !this.lowDetail, img, vr.casque)) {
        // lutin pré-rendu tourné vers l'est : posé avec cap et balancement (une image clé de la planche si animé)
        const S = hs.size / (Math.round(tm.a * 2) / 2) * vr.echelle;
        const pre = fouleTournee && !estBoss(h.type) ? this.humTournes.get(hs.canvas!, hs.sx, hs.size, img, LutinsTournes.palier(ha[i] + pose.rot)) : null;
        if (pre !== null) {
          // foule : copie déjà tournée au palier voisin, posée sans rotation à pixel entier
          const Wd = pre.w * (S / hs.size) * tm.a;
          g.setTransform(1, 0, 0, 1, Math.round(tm.e + (x + rx) * tm.a - Wd / 2), Math.round(tm.f + (y + pose.dy + ry) * tm.a - Wd / 2));
          g.drawImage(pre.canvas, 0, 0, pre.w, pre.w, 0, 0, Wd, Wd);
          if (tk > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7 * tk; g.drawImage(pre.canvas, 0, 0, pre.w, pre.w, 0, 0, Wd, Wd); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
          g.setTransform(tm);
        } else {
        // un seul setTransform (translation, rotation, échelle de base) au lieu de save, translate, rotate, restore par unité
        const th = ha[i] + pose.rot, ca = Math.cos(th) * tm.a, sa = Math.sin(th) * tm.a;
        g.setTransform(ca, sa, -sa, ca, tm.e + (x + rx) * tm.a, tm.f + (y + pose.dy + ry) * tm.a);
        g.drawImage(hs.canvas!, hs.sx, 0, hs.size, hs.size, -S / 2, -S / 2, S, S);
        if (tk > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7 * tk; g.drawImage(hs.canvas!, hs.sx, 0, hs.size, hs.size, -S / 2, -S / 2, S, S); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
        g.setTransform(tm);
        }
      } else if (img >= 0) drawHuman(g, h.type, x + rx, y + pose.dy + ry, vr.echelle, ha[i] + pose.rot, tempsImage(h.type, img), col, !this.lowDetail, this.neige, img, vr.casque);
      else drawHuman(g, h.type, x, y + pose.dy, vr.echelle, ha[i] + pose.rot, time, col, !this.lowDetail, this.neige, -1, vr.casque);
      if (h.type === 'brouilleur') dessinerBalise(g, x + rx, y + pose.dy + ry, ha[i] + pose.rot, vr.echelle, time, col, this.calm || this.reduced || this.lowDetail, styleCourant());
      if (h.type === 'zeppelin') surcoucheZeppelin(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail, col);
      if (h.type === 'gyrodyne') surcoucheGyrodyne(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'moissonneuse') surcoucheMoissonneuse(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'regie') surcoucheRegie(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'portique') surcouchePortique(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'excavatrice') surcoucheExcavatrice(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'pompe') surcouchePompe(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'phare') surcouchePhare(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.type === 'rouleau') surcoucheRouleau(g, h, x, y + pose.dy, ha[i] + pose.rot, time, this.calm || this.reduced, !this.lowDetail);
      if (h.par !== undefined) parachute(g, x, y + ry, Math.min(1, 1 - h.par / BOSS.zeppelin.descent + 0.3), col);
      if (tirAge < 0.08) this.eclairBouche(h.type, x + rx, y + pose.dy + ry, ha[i] + pose.rot, courbeEclair(tirAge));
      if (estBoss(h.type)) this.bar(x, y - rayonHumain(h.type) - 0.7, 6, h.hp / h.maxHp, true);
      else if (h.type === 'titan') this.bar(x, y - 1.85, 2.8, h.hp / h.maxHp, true);
      else if (h.hp < h.maxHp) { const big = h.type === 'marcheur' || h.type === 'barge'; this.bar(x, y - (big ? 0.95 : 0.55), big ? 1.2 : 0.6, h.hp / h.maxHp, true); }
    }
    // lance-ciel : grappes d'épines en vol, par-dessus les volants qu'elles frappent (après les unités, avant les chutes)
    if (state.lances !== undefined) {
      const tl = this.calm || this.reduced ? 0 : time;
      for (const l of state.lances) if (Math.max(l.x0, l.x1) > x0 - 4 && Math.min(l.x0, l.x1) < x1 + 4 && Math.max(l.y0, l.y1) > y0 - 8 && Math.min(l.y0, l.y1) < y1 + 4) dessinerLance(g, l, a, tl, this.calm || this.reduced);
    }
    if (chZ !== undefined) this.dessinerChutesZep(chZ, state.tick - 1 + a, time, droit);
    if (this.krakenVu !== null) this.krakenTentacules(state, time);
  }

  /** Épaves de Zeppelin en train de tomber : le lutin du corps incliné, fumée et flammes par-dessus (voir zeppelinDessin.ts). */
  private dessinerChutesZep(chutes: NonNullable<GameState['chutesZep']>, tickF: number, time: number, droit: boolean): void {
    const g = this.g, hs = this.humSprites, tm = g.getTransform();
    const col = couleurEnnemi(this.pal, 'zeppelin', HUMANS.zeppelin.color);
    const calm = this.calm || this.reduced;
    for (let i = 0; i < chutes.length; i++) {
      const c = chutes[i];
      const [x, y, u] = posChute(c, tickF);
      const cap = capChute(c, u);
      const sc = 1 - 0.16 * u;
      g.save();
      g.translate(x, y); g.rotate(cap); g.scale(sc, sc);
      if (droit && hs.get('zeppelin', col, tm.a, !this.lowDetail, 0)) {
        const S = hs.size / (Math.round(tm.a * 2) / 2);
        g.drawImage(hs.canvas!, hs.sx, 0, hs.size, hs.size, -S / 2, -S / 2, S, S);
      } else drawHuman(g, 'zeppelin', 0, 0, 1, 0, 0, col, !this.lowDetail, false, 0);
      g.restore();
      embrasementChute(g, c, tickF, calm ? 0 : time, calm);
    }
  }

  /** Éclair de bouche d'un humain qui vient de tirer : petite étoile claire au bout du canon (opacité a). */
  private eclairBouche(type: HumanId, x: number, y: number, ang: number, a: number): void {
    const b = boucheHumain(type);
    if (b === null || a <= 0) return;
    const g = this.g, c = Math.cos(ang), s = Math.sin(ang);
    const cx = x + c * b[0], cy = y + s * b[0], R = b[1];
    g.globalAlpha = a;
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? R : R * 0.35, aa = ang + k * Math.PI / 4;
      const px = cx + Math.cos(aa) * r, py = cy + Math.sin(aa) * r;
      if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx, cy, R * 0.28, 0, TAU); g.fill();
    g.globalAlpha = 1;
  }

  /**
   * Libellule irisée et scarabée-bombardier : ombre au sol, puis lutin pré-rendu tourné au cap (battement d'ailes par l'horloge de pas
   * de la bibitte, ailes figées en Effets réduits), sinon dessin direct. Le scarabée se pose, élytres fermés, tant qu'il se recharge à l'arrêt.
   */
  private dessinerEscadrille(c: Creature, x: number, y: number, ang: number, ccol: string, niv: NiveauAnim, time: number): void {
    const g = this.g, A = this.anim, cd = CREATURES[c.type];
    let ta = niv === 'fixe' || this.calm || this.reduced ? 0 : time, v = 1;
    if (niv === 'marche' || niv === 'complet') {
      const f = A.fiche(c.id, c.type, false, x, y, ang, time);
      const dt = time - f.t;
      f.v = vitesseLissee(f.v, Math.hypot(x - f.x, y - f.y), dt);
      f.ta = avancerHorloge(f.ta, dt, f.v, cd.speed, true);
      f.x = x; f.y = y; f.ang = ang; f.t = time; f.vu = this.frameNo; f.col = ccol;
      ta = f.ta; v = f.v;
    }
    let et: Etirement | null = null;
    if (niv === 'marche' || niv === 'complet') { et = facteursEtirement(v, 1e9, 1e9, this.etir); if (negligeable(et)) et = null; }
    const scar = c.type === 'scarabee';
    const ferme = scar && c.rec !== undefined && v < 0.15;
    const variante = scar ? (ferme ? FERME : c.rec === undefined ? VOL_ARME : VOL_VIDE) : 0;
    ombreEscadrille(g, c.type, x, y);
    const d = this.zoomNow * this.dpr, es = this.escSprites;
    if (es.get(c.type, variante, ccol, ta, d, this.pal.mode)) {
      const S = es.size / (Math.round(d * 4) / 4);
      g.save();
      g.translate(x, y); g.rotate(ang);
      if (et !== null) g.scale(et.along, et.across);
      g.drawImage(es.canvas!, es.sx, es.sy, es.size, es.size, -S / 2, -S / 2, S, S);
      g.restore();
    } else if (et !== null) {
      g.save(); g.translate(x, y); g.rotate(ang); g.scale(et.along, et.across); g.rotate(-ang); g.translate(-x, -y);
      drawCreature(g, c.type, x, y, 1, ang, ta, ccol, { ferme, arme: variante === VOL_ARME, sansOmbre: true });
      g.restore();
    } else drawCreature(g, c.type, x, y, 1, ang, ta, ccol, { ferme, arme: variante === VOL_ARME, sansOmbre: true });
  }

  /** Flaques d'acide : lutin pré-rendu qui bouillonne (période d'une seconde), fondu sur les dernières secondes ; en vue éloignée, un disque. */
  private dessinerFlaques(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const fl = state.flaques;
    if (fl === undefined) return;
    const g = this.g, es = this.escSprites, d = this.zoomNow * this.dpr;
    const t = this.calm || this.reduced ? 0 : time;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (f.x < x0 - f.r - 1 || f.x > x1 + f.r + 1 || f.y < y0 - f.r - 1 || f.y > y1 + f.r + 1) continue;
      g.globalAlpha = Math.min(1, f.ttl / 40, (f.max - f.ttl + 8) / 8);
      if (this.zoomNow >= 15 && es.flaque(t, d, this.pal.mode)) {
        const S = es.size / (Math.round(d * 4) / 4);
        g.drawImage(es.canvas!, es.sx, es.sy, es.size, es.size, f.x - S / 2, f.y - S / 2, S, S);
      } else if (this.zoomNow >= 15) drawFlaque(g, f.x, f.y, f.r, t);
      else { g.fillStyle = 'rgba(100,200,40,0.5)'; g.beginPath(); g.arc(f.x, f.y, f.r * 0.9, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
  }

  /** Chutes en cours (Haute) : l'humain bascule et s'affaisse, la bibitte se recroqueville, puis la trace au sol prend le relais. */
  private dessinerChutes(time: number): void {
    const A = this.anim;
    if (A.tenirChutes(time) === 0) return;
    const g = this.g, hs = this.humSprites, tm = g.getTransform();
    const droit = tm.b === 0 && tm.c === 0 && tm.a === tm.d;
    for (const c of A.chutes) {
      if (!c.actif) continue;
      const u = avancementChute(time - c.t0);
      g.globalAlpha = opaciteChute(u);
      g.save();
      g.translate(c.x, c.y);
      if (c.humain) {
        const sc = echelleChute(u);
        g.rotate(c.ang + rotationChute(u, c.sens)); g.scale(sc, sc);
        const t = c.type as HumanId;
        if (droit && hs.get(t, c.col, tm.a, !this.lowDetail, 0)) {
          const S = hs.size / (Math.round(tm.a * 2) / 2);
          g.drawImage(hs.canvas!, hs.sx, 0, hs.size, hs.size, -S / 2, -S / 2, S, S);
          // le coup fatal : flash clair au début de la chute
          if (u < 0.3) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= 0.8 * (1 - u / 0.3); g.drawImage(hs.canvas!, hs.sx, 0, hs.size, hs.size, -S / 2, -S / 2, S, S); }
        } else drawHuman(g, t, 0, 0, 1, 0, 0, c.col, !this.lowDetail, this.neige, 0);
      } else {
        const q = recroquevillement(u);
        g.rotate(c.ang + c.sens * 0.45 * u); g.scale(q.sx, q.sy);
        drawCreature(g, c.type as CreatureId, 0, 0, 1, 0, c.ta, c.col);
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  /** Douilles éjectées par les fusils : petits traits de laiton qui glissent et tournent, puis s'effacent (au-dessus du sol, sous les unités). */
  private dessinerDouilles(time: number): void {
    const A = this.anim;
    if (A.tenirDouilles(time) === 0) return;
    const g = this.g, w = Math.max(0.025, 1.4 / this.zoomNow);
    g.strokeStyle = couleurDouille(styleCourant()); g.lineWidth = w; g.lineCap = 'butt';
    for (const d of A.douilles) {
      if (!d.actif) continue;
      const age = time - d.t0, k = avanceDouille(age), r = d.rot + d.vrot * Math.min(age, 0.25);
      const px = d.x + d.vx * k, py = d.y + d.vy * k, c = Math.cos(r) * 0.04, s = Math.sin(r) * 0.04;
      g.globalAlpha = opaciteDouille(age);
      g.beginPath(); g.moveTo(px - c, py - s); g.lineTo(px + c, py + s); g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** Contre-attaque de la forteresse : fine flèche pointillée de chaque chasseur vers l'organe visé. */
  private drawHunts(state: GameState, x0: number, y0: number, x1: number, y1: number): void {
    let p: Path2D | null = null, heads: Path2D | null = null;
    for (const h of state.humans.values()) {
      if (h.hunt === undefined) continue;
      const o = state.organs.get(h.hunt);
      if (!o) continue;
      const tx = o.x + 0.5, ty = o.y + 0.5;
      if ((h.x < x0 - 4 && tx < x0 - 4) || (h.x > x1 + 4 && tx > x1 + 4) || (h.y < y0 - 4 && ty < y0 - 4) || (h.y > y1 + 4 && ty > y1 + 4)) continue;
      const dx = tx - h.x, dy = ty - h.y, d = Math.hypot(dx, dy);
      if (d < 1.2) continue;
      if (!p) { p = new Path2D(); heads = new Path2D(); }
      const ux = dx / d, uy = dy / d, ex = tx - ux * 0.55, ey = ty - uy * 0.55;
      p.moveTo(h.x + ux * 0.5, h.y + uy * 0.5); p.lineTo(ex, ey);
      heads!.moveTo(ex + ux * 0.2, ey + uy * 0.2);
      heads!.lineTo(ex - uy * 0.14, ey + ux * 0.14); heads!.lineTo(ex + uy * 0.14, ey - ux * 0.14); heads!.closePath();
    }
    if (!p) return;
    const g = this.g;
    g.globalAlpha = 0.5; g.strokeStyle = '#ffb45c'; g.fillStyle = '#ffb45c';
    g.lineWidth = Math.max(0.035, 1 / this.zoomNow);
    g.setLineDash([0.3, 0.25]);
    g.stroke(p);
    g.setLineDash([]);
    g.fill(heads!);
    g.globalAlpha = 1;
  }

  /** Marques au sol d'un boss (Régie, Gyrodyne, Phare, Excavatrice) posé à (x, y) : sert hors champ en vue rapprochée (`list` : humains dessinés, `hx`, `hy` leurs positions) et en vue éloignée (liste nulle : les humains de la vue, non interpolés). */
  private marquesBossHors(g: CanvasRenderingContext2D, state: GameState, h: Human, t: number, x: number, y: number, list: Human[] | null, hx: number[] | null, hy: number[] | null): void {
    const gens: { x: number; y: number }[] = [];
    if (h.type !== 'gyrodyne' && h.type !== 'excavatrice' && h.type !== 'pompe') {
      if (list !== null && hx !== null && hy !== null) { for (let j = 0; j < list.length; j++) if (!estBoss(list[j].type)) gens.push({ x: hx[j], y: hy[j] }); }
      else for (const o of state.humans.values()) if (!estBoss(o.type)) gens.push({ x: o.x, y: o.y });
    }
    const calm = this.calm || this.reduced;
    if (h.type === 'regie') souRegie(g, h, x, y, t, calm, gens);
    else if (h.type === 'gyrodyne') sousGyrodyne(g, h, x, y, t, calm);
    else if (h.type === 'excavatrice') souExcavatrice(g, h, x, y, t, calm);
    else if (h.type === 'phare') { organesEclaires(g, state, t, calm); souPhare(g, h, x, y, t, calm, this.nuitDe(state), gens); }
    else if (h.type === 'pompe') souPompe(g, h, x, y, state.brain.x + 0.5, state.brain.y + 0.5, t, calm);
  }

  /** Vue éloignée : une forme simple par unité, regroupées par couleur. */
  private drawUnitsFar(state: GameState, x0: number, y0: number, x1: number, y1: number, ov: Overlay, time: number): void {
    const g = this.g, a = ov.alpha;
    const batch = new Map<string, Path2D>();
    const get = (col: string): Path2D => { let p = batch.get(col); if (!p) { p = new Path2D(); batch.set(col, p); } return p; };
    const retreatRings: [number, number, number][] = [];
    const dangers = new Map<string, Path2D>();
    let segments: Path2D | undefined;
    let chauves: Path2D | undefined;
    // position interpolée entre deux tics, rendue dans lx, ly (pas de tableau par unité et par image)
    let lx = 0, ly = 0;
    const lerp = (id: number, x: number, y: number): void => {
      const px = ov.prevX.get(id), py = ov.prevY.get(id);
      if (px === undefined || py === undefined || Math.abs(x - px) > 2 || Math.abs(y - py) > 2) { lx = x; ly = y; return; }
      lx = px + (x - px) * a; ly = py + (y - py) * a;
    };
    // Portique-largueur : ses marques au sol (anneaux de largage autour du cerveau, anneau rouge quand il est vide) se lisent aussi de loin, sous les unités
    for (const h of state.humans.values()) {
      if (h.type !== 'portique') continue;
      if ((h.x >= x0 - 4 && h.x <= x1 + 4 && h.y >= y0 - 4 && h.y <= y1 + 4) || marquesPortiqueDansVue(h, x0, y0, x1, y1)) { lerp(h.id, h.x, h.y); souPortique(g, h, lx, ly, this.calm || this.reduced ? 0 : time, this.calm || this.reduced); }
    }
    // Régie, Gyrodyne, Phare, Pompe, Excavatrice : cercle de brouillage, ligne de passe, faisceau, tuyau, de loin aussi (le boss lui-même peut être hors champ)
    for (const h of state.humans.values()) {
      if (h.type !== 'regie' && h.type !== 'gyrodyne' && h.type !== 'phare' && h.type !== 'pompe' && h.type !== 'excavatrice') continue;
      if (!((h.x >= x0 - 4 && h.x <= x1 + 4 && h.y >= y0 - 4 && h.y <= y1 + 4) || marquesBossDansVue(h, x0, y0, x1, y1, state.brain.x + 0.5, state.brain.y + 0.5))) continue;
      lerp(h.id, h.x, h.y);
      this.marquesBossHors(g, state, h, this.calm || this.reduced ? 0 : time, lx, ly, null, null, null);
    }
    for (const an of state.animals.values()) {
      if (an.x < x0 - 1 || an.x > x1 + 1 || an.y < y0 - 1 || an.y > y1 + 1) continue;
      lerp(an.id, an.x, an.y); const x = lx, y = ly;
      get(ANIMALS[an.type].color).rect(x - 0.24, y - 0.16, 0.48, 0.32);
    }
    for (const c of state.creatures.values()) {
      // le serpent est long : sa tête peut être hors de la vue alors que sa queue y est encore
      const mg = c.sp !== undefined ? 16 : c.kr !== undefined ? 12 : c.nm !== undefined ? 8 : 1;
      if (c.x < x0 - mg || c.x > x1 + mg || c.y < y0 - mg || c.y > y1 + mg) continue;
      lerp(c.id, c.x, c.y); const x = lx, y = ly;
      if (CREATURES[c.type].kraken === true) { this.krakenCorps(state, c, x, y, time); continue; }
      const r = Math.max(c.type === 'libellule' || c.type === 'guepe' ? 0.34 : c.type === 'moucheron' ? 0.2 : rayonCreature(c.type), PX_MIN_LOIN_BIBITTE / this.zoomNow);
      // noctule éveillée : une silhouette de chauve-souris (ailes et oreilles), pour ne pas la confondre avec un disque de bibitte
      if (c.type === 'noctule' && c.perche !== true && c.burrow !== true) {
        const rb = Math.max(0.55, PX_MIN_LOIN_NOCTULE / this.zoomNow);
        chauves ??= new Path2D();
        for (let k = 0; k < CONTOUR_NOCTULE.length; k += 2) { const px = x + CONTOUR_NOCTULE[k] * rb, py = y + CONTOUR_NOCTULE[k + 1] * rb; if (k === 0) chauves.moveTo(px, py); else chauves.lineTo(px, py); }
        chauves.closePath();
        if (c.retreat) { const q = get('#8fe0ff'); const rr = rb + 0.35; q.moveTo(x + rr, y); q.arc(x, y, rr, 0, TAU); retreatRings.push([x, y, rr]); }
        continue;
      }
      // fouisseuse sous terre : une motte brune ; bombe à la mèche allumée : un anneau rouge
      const p = get(c.net !== undefined ? '#e8ffe8' : c.burrow && c.revealed === undefined ? '#6b4626' : c.revealed !== undefined ? '#ffe8a0' : te(couleurAmi(this.pal, c.type, CREATURES[c.type].color)));
      // Serpent céleste : de loin aussi, un corps d'anneaux qui s'amenuise derrière la tête (pas un simple disque)
      if (c.sp !== undefined) {
        const ring = c.sp.ring, n = Math.min(serpentAnneaux(c.hp / c.maxHp), ring.length >> 1);
        for (let i = n - 1; i >= 0; i--) {
          const rx = ring[2 * i], ry = ring[2 * i + 1], rr = r * rayonAnneauLointain(i, n);
          p.moveTo(rx + rr, ry); p.arc(rx, ry, rr, 0, TAU);
          // un anneau sur deux garde son trait : le corps se lit segmenté
          if (i % 2 === 1) { segments ??= new Path2D(); segments.moveTo(rx + rr, ry); segments.arc(rx, ry, rr, 0, TAU); }
        }
      }
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
      if (c.fuse !== undefined) { const q = get('#ff5a3c'); const rr = r + 0.25; q.moveTo(x + rr, y); q.arc(x, y, rr, 0, TAU); }
      // repli vers le foyer : anneau clair, lisible aussi en vue éloignée
      if (c.retreat) { const q = get('#8fe0ff'); const rr = r + 0.35; q.moveTo(x + rr, y); q.arc(x, y, rr, 0, TAU); retreatRings.push([x, y, rr]); }
    }
    // la nuit, le contour sombre se perd dans le sol : un liseré clair dessous détache chaque unité (comme en vue rapprochée)
    const rime = this.nuitDe(state) > 0.35;
    const sil = this.silLoin, pose = this.posesLoin;
    pose.length = 0;
    const tm = g.getTransform(), droit = tm.b === 0 && tm.c === 0 && tm.a === tm.d;
    for (const h of state.humans.values()) {
      if (h.x < x0 - 2 || h.x > x1 + 2 || h.y < y0 - 2 || h.y > y1 + 2) continue;
      lerp(h.id, h.x, h.y); const x = lx, y = ly;
      const titan = h.type === 'titan' || estBoss(h.type);
      const r = Math.max(rayonLointain(h.type), PX_MIN_LOIN_HUMAIN / this.zoomNow);
      const col = couleurEnnemi(this.pal, h.type, HUMANS[h.type].color);
      // les unités ordinaires : silhouette pré-rendue, posée sur le pixel (un drawImage au lieu d'un contour et d'un remplissage à tracer)
      if (!titan && droit && sil.get(h.type, col, this.pal.contourEnnemi, rime, r, tm.a, this.zoomNow)) {
        const k = tm.a / sil.dq;
        pose.push(sil.canvas!, Math.round(tm.a * x + tm.e - sil.cx * k), Math.round(tm.a * y + tm.f - sil.cy * k), sil.w, sil.h, sil.dq);
      } else {
        const p = get(col);
        // une silhouette propre à chaque type, lisible même de loin ; pointe vers l'est
        const pts = contourLointain(h.type);
        for (let k = 0; k < pts.length; k += 2) { if (k === 0) p.moveTo(x + pts[0] * r, y + pts[1] * r); else p.lineTo(x + pts[k] * r, y + pts[k + 1] * r); }
        p.closePath();
      }
      if (titan) { const q = get('#ff7a3c'); const rq = estBoss(h.type) ? 1.1 : 0.5; q.moveTo(x + rq, y); q.arc(x, y, rq, 0, TAU); }
      const rep = reperDangerMemo(h.type, this.pal.mode);
      if (rep) { let a2 = dangers.get(rep.couleur); if (!a2) { a2 = new Path2D(); dangers.set(rep.couleur, a2); } const rh = r + 0.2; a2.moveTo(x + rh, y); a2.arc(x, y, rh, 0, TAU); }
    }
    const ce = this.pal.contourEnnemi;
    // la nuit, le contour sombre se perd dans le sol : un liseré clair dessous détache chaque unité (comme en vue rapprochée)
    if (rime) {
      g.save(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(236,224,255,0.62)'; g.lineWidth = (ce ? 0.16 : 0.09) + 1.5 / this.zoomNow;
      for (const [col, p] of batch) { if (col === '#8fe0ff' || col === '#ff5a3c') continue; g.stroke(p); }
      if (chauves) g.stroke(chauves);
      g.restore();
    }
    g.strokeStyle = ce ?? '#0a0a10'; g.lineWidth = ce ? 0.16 : 0.09;
    for (const [col, p] of batch) { if (col === '#8fe0ff' || col === '#ff5a3c') continue; g.fillStyle = col; g.stroke(p); g.fill(p); }
    if (pose.length > 0) {
      // silhouettes pré-rendues : posées sur le pixel (comme les lutins d'organes), au-dessus des bibittes
      for (let i = 0; i < pose.length; i += 6) {
        const k = tm.a / (pose[i + 5] as number);
        g.drawImage(pose[i] as HTMLCanvasElement, ((pose[i + 1] as number) - tm.e) / tm.a, ((pose[i + 2] as number) - tm.f) / tm.a, (pose[i + 3] as number) * k / tm.a, (pose[i + 4] as number) * k / tm.a);
      }
      pose.length = 0;
    }
    if (chauves) { g.fillStyle = te(couleurAmi(this.pal, 'noctule', CREATURES.noctule.color)); g.lineJoin = 'round'; g.stroke(chauves); g.fill(chauves); }
    if (segments) { g.save(); g.globalAlpha = 0.45; g.lineWidth = Math.max(0.06, 1 / this.zoomNow); g.stroke(segments); g.restore(); }
    const meche = batch.get('#ff5a3c');
    if (meche) { g.strokeStyle = '#ff5a3c'; g.lineWidth = Math.max(0.1, 1.4 / this.zoomNow); g.stroke(meche); }
    if (dangers.size) {
      g.lineWidth = Math.max(0.08, 1.3 / this.zoomNow);
      for (const [col, p] of dangers) { g.strokeStyle = col; g.stroke(p); }
    }
    if (retreatRings.length) {
      g.save();
      g.strokeStyle = '#8fe0ff'; g.globalAlpha = 0.9; g.lineWidth = Math.max(0.12, 1.6 / this.zoomNow);
      g.setLineDash([0.3, 0.2]);
      g.beginPath();
      for (const [x, y, r] of retreatRings) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }
      g.stroke();
      g.restore();
    }
    if (this.krakenVu !== null) this.krakenTentacules(state, time);
  }

  // ------------------------------------------------------------ effets
  private drawFx(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const g = this.g;
    g.lineCap = 'round';
    // beaucoup de tirs à la fois : deux tracés groupés au lieu d'un trait par tir
    const batch = this.lowDetail || state.fx.length > 80;
    // tracés créés seulement s'il y a des tirs (rien d'alloué dans une image calme)
    let tirH: Path2D | null = null, tirO: Path2D | null = null;
    for (const f of state.fx) {
      let max = this.fxMax.get(f);
      if (max === undefined) {
        max = Math.max(1, f.ttl); this.fxMax.set(f, max);
        if (f.kind === 'mort') {
          if (this.stains.length >= 160) this.stains.shift();
          this.stains.push({ x: f.x1, y: f.y1, t: time, humain: f.humain, big: max >= 18 });
        }
      }
      if ((f.x1 < x0 - 4 && f.x2 < x0 - 4) || (f.x1 > x1 + 4 && f.x2 > x1 + 4) || (f.y1 < y0 - 4 && f.y2 < y0 - 4) || (f.y1 > y1 + 4 && f.y2 > y1 + 4)) continue;
      const a = Math.max(0, Math.min(1, f.ttl / max));
      switch (f.kind) {
        case 'tir': {
          if (f.humain && max >= 20) { this.drawShell(f, a); break; }
          // ADN : tir perforant (trait lumineux qui traverse les humains alignés) et grappe du ciel (éclats de la victime aux voisins)
          if (!f.humain && (f.id === 'perce' || f.id === 'grappe')) {
            const per = f.id === 'perce';
            g.globalAlpha = a * (per ? 0.45 : 0.6);
            g.strokeStyle = per ? '#ffd06a' : '#9eefff'; g.lineWidth = per ? 0.28 : 0.1; g.lineCap = 'round';
            g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
            g.globalAlpha = a;
            g.strokeStyle = per ? '#fff6d0' : '#e6fbff'; g.lineWidth = per ? 0.1 : 0.06;
            g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
            g.lineCap = 'butt';
            g.fillStyle = per ? '#fff6d0' : '#e6fbff';
            g.beginPath(); g.arc(f.x2, f.y2, per ? 0.22 : 0.12, 0, TAU); g.fill();
            break;
          }
          if (batch) {
            if (!tirH) { tirH = new Path2D(); tirO = new Path2D(); }
            const bp = f.humain ? tirH : tirO!; bp.moveTo(f.x1, f.y1); bp.lineTo(f.x2, f.y2); break;
          }
          g.globalAlpha = a;
          g.strokeStyle = f.humain ? this.pal.tir.ennemi : this.pal.tir.ami;
          g.lineWidth = f.humain ? 0.07 : 0.09;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
          g.fillStyle = f.humain ? '#ffb45c' : tc('#ffd0ee');
          g.beginPath(); g.arc(f.x2, f.y2, 0.14, 0, TAU); g.fill();
          break;
        }
        case 'acide': {
          if (max >= 12) { this.drawAcidShell(f, a); break; }
          // sim-06 : crachat d'une cracheuse (8 tics, côté créatures) : un filet et une petite tache, pas la grande éclaboussure d'organe
          if (max === CRACHAT_TTL && !f.humain) { this.drawSpit(f, a); break; }
          g.globalAlpha = a * 0.7;
          g.strokeStyle = '#d6ff6a'; g.lineWidth = 0.08;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
          g.globalAlpha = a * 0.5;
          g.fillStyle = '#b4e83a';
          // ADN : flaque élargie (id « zone1.4 » : facteur de rayon), cernée d'un anneau pour qu'on la lise
          const zoom = f.id !== undefined && f.id.startsWith('zone') ? parseFloat(f.id.slice(4)) || 1 : 1;
          const r = (1.2 + (1 - a) * 0.8) * zoom;
          g.beginPath(); g.arc(f.x2, f.y2, r, 0, TAU); g.fill();
          if (zoom > 1) {
            g.globalAlpha = a * 0.9; g.strokeStyle = '#e9ffb0'; g.lineWidth = 0.1;
            g.beginPath(); g.arc(f.x2, f.y2, r, 0, TAU); g.stroke();
            g.globalAlpha = a * 0.5;
          }
          g.fillStyle = '#e9ffb0';
          g.beginPath();
          g.arc(f.x2 + 0.5, f.y2 - 0.3, 0.22, 0, TAU);
          g.arc(f.x2 - 0.6, f.y2 + 0.4, 0.3, 0, TAU);
          g.fill();
          break;
        }
        case 'flamme': {
          const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
          if (dx * dx + dy * dy < 0.01) { this.drawFireball(f.x1, f.y1, a); break; }
          if (f.id === 'lanceflammes') { this.drawCone(f, a, time); break; }
          for (let i = 1; i <= 5; i++) {
            const k = i / 5;
            const wob = Math.sin(f.ttl * 2.1 + i * 1.7) * 0.12;
            g.globalAlpha = a * (0.75 - k * 0.3);
            g.fillStyle = i < 3 ? '#ffe08a' : i < 5 ? '#ff9a3c' : '#e8502a';
            g.beginPath(); g.arc(f.x1 + dx * k - dy * wob * k, f.y1 + dy * k + dx * wob * k, 0.12 + k * 0.3, 0, TAU); g.fill();
          }
          break;
        }
        case 'mort': {
          // éclair bref, anneau de choc, éclats qui s'écartent
          const k = max >= 18 ? 2.2 : 1;
          const d = (1 - a) * 0.95 + 0.1;
          if (a > 0.6) {
            g.globalAlpha = (a - 0.6) * 2.2;
            g.fillStyle = f.humain ? '#fff3d6' : tc('#ffe0f4');
            g.beginPath(); g.arc(f.x1, f.y1, 0.42 * k, 0, TAU); g.fill();
          }
          g.globalAlpha = a;
          g.fillStyle = f.humain ? '#ffb45c' : tc('#ff4fa8');
          g.beginPath();
          for (let i = 0; i < 9; i++) {
            const an = (i * TAU) / 9 + f.x1 * 3;
            const rr = d * k * (0.6 + (i % 3) * 0.3);
            const X = f.x1 + Math.cos(an) * rr, Y = f.y1 + Math.sin(an) * rr;
            const pr = (0.1 * a + 0.03) * (f.humain ? 1 : 1.3);
            g.moveTo(X + pr, Y); g.arc(X, Y, pr, 0, TAU);
          }
          g.fill();
          g.strokeStyle = f.humain ? '#9fd0ff' : tc('#ffd0ee'); g.lineWidth = 0.05 + a * 0.06;
          g.beginPath(); g.arc(f.x1, f.y1, d * 0.85 * k, 0, TAU); g.stroke();
          break;
        }
        case 'filet': {
          // le filet part du lanceur et s'étale sur la créature
          const p = 1 - a;
          const q = Math.min(1, p / 0.4);
          g.globalAlpha = 0.85 * (1 - p * 0.5);
          g.strokeStyle = '#eafff0'; g.lineWidth = 0.06;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x1 + (f.x2 - f.x1) * q, f.y1 + (f.y2 - f.y1) * q); g.stroke();
          this.drawFilet(f.x2, f.y2, 0.25 + 0.4 * q, 1 - p * 0.4);
          break;
        }
        case 'harpon': {
          // câble tendu du harpon : un trait sombre doublé d'un fil clair, et une barbe plantée dans la méga. Fixe, donc identique en Effets réduits
          const q = Math.min(1, (1 - a) / 0.15);
          const ex = f.x1 + (f.x2 - f.x1) * q, ey = f.y1 + (f.y2 - f.y1) * q;
          g.globalAlpha = 0.9 * Math.min(1, a * 3);
          g.strokeStyle = '#0a1420'; g.lineWidth = 0.1;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = this.pal.mode === 'daltonisme' ? '#ffffff' : this.pal.mode === 'contraste' ? '#ffe066' : '#f0c878'; g.lineWidth = 0.045;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(ex, ey); g.stroke();
          if (q >= 1) { g.fillStyle = '#eaf6ff'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.04; g.beginPath(); g.arc(f.x2, f.y2, 0.13, 0, TAU); g.fill(); g.stroke(); }
          break;
        }
        case 'oeuf': {
          // oeuf de la reine-mère : il se pose, luit un instant, puis s'efface
          const p = 1 - a;
          const pop = Math.min(1, p / 0.15);
          g.globalAlpha = Math.min(1, a * 2.2);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.beginPath(); g.ellipse(f.x1 + 0.04, f.y1 + 0.1, 0.17 * pop, 0.08 * pop, 0, 0, TAU); g.fill();
          g.fillStyle = '#f6efd0'; g.strokeStyle = 'rgba(70,50,20,0.8)'; g.lineWidth = 0.035;
          g.beginPath(); g.ellipse(f.x1, f.y1 - 0.02, 0.12 * pop, 0.16 * pop, 0, 0, TAU); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.7)';
          g.beginPath(); g.ellipse(f.x1 - 0.04, f.y1 - 0.07, 0.03, 0.05, 0.4, 0, TAU); g.fill();
          break;
        }
        case 'morsure': {
          g.globalAlpha = a;
          g.strokeStyle = tc('#ffd0ee'); g.lineWidth = 0.09;
          const o = a * 0.5;
          g.beginPath(); g.arc(f.x2, f.y2 - o * 0.3, 0.3, Math.PI * (1.1 - o * 0.2), Math.PI * (1.9 + o * 0.2)); g.stroke();
          g.beginPath(); g.arc(f.x2, f.y2 + o * 0.3, 0.3, Math.PI * (0.1 - o * 0.2), Math.PI * (0.9 + o * 0.2)); g.stroke();
          break;
        }
        case 'absorbe': {
          g.globalAlpha = a * 0.9;
          g.strokeStyle = '#d8ffb0'; g.lineWidth = 0.07;
          g.beginPath(); g.arc(f.x1, f.y1, 0.15 + a * 0.5, 0, TAU); g.stroke();
          if (Math.abs(f.x2 - f.x1) + Math.abs(f.y2 - f.y1) > 0.2) {
            g.strokeStyle = tc('#ff9ac6');
            g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
          }
          break;
        }
      }
    }
    g.globalAlpha = 1;
    if (tirH && tirO) {
      g.lineWidth = 0.07; g.strokeStyle = this.pal.tir.ennemi; g.stroke(tirH);
      g.lineWidth = 0.09; g.strokeStyle = this.pal.tir.ami; g.stroke(tirO);
    }
  }

  /** Obus d'artilleur : trajectoire en cloche du tireur vers l'impact, ombre au sol, éclat à l'arrivée. */
  /** Crachat d'une cracheuse : goutte qui file vers la cible, puis une tache discrète. */
  private drawSpit(f: Fx, a: number): void {
    const g = this.g;
    const p = 1 - a;
    const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
    const q = Math.min(1, p / 0.6);
    g.globalAlpha = 0.9 * (1 - Math.max(0, p - 0.6) / 0.4);
    g.fillStyle = '#c8f56a'; g.strokeStyle = '#3d5a10'; g.lineWidth = 0.04;
    if (p < 0.6) { g.beginPath(); g.arc(f.x1 + dx * q, f.y1 + dy * q, 0.13, 0, TAU); g.fill(); g.stroke(); }
    else { g.globalAlpha = 0.6 * a / 0.4; g.beginPath(); g.arc(f.x2, f.y2, 0.28 + (p - 0.6) * 0.5, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  }

  /** sim-06 : l'alarme de la posture « patrouille des lignes » (dernier tentacule attaqué), un anneau discret qui s'estompe. */
  private drawAlarm(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const al = state.alarm;
    if (!al) return;
    const age = state.tick - al.tick;
    if (age < 0 || age >= CREATURE_RULES.alarmTicks) return;
    if (al.x < x0 - 3 || al.x > x1 + 3 || al.y < y0 - 3 || al.y > y1 + 3) return;
    const g = this.g;
    const fade = 1 - age / CREATURE_RULES.alarmTicks;
    const ph = (time * 0.8) % 1;
    g.save();
    g.strokeStyle = '#ffb45c'; g.lineWidth = Math.max(0.05, 1.5 / this.zoomNow);
    g.globalAlpha = 0.65 * fade * (1 - ph);
    g.beginPath(); g.arc(al.x + 0.5, al.y + 0.5, 0.6 + ph * 1.6, 0, TAU); g.stroke();
    g.globalAlpha = 0.7 * fade;
    g.beginPath(); g.arc(al.x + 0.5, al.y + 0.5, 0.4, 0, TAU); g.stroke();
    g.restore();
  }

  /** boule d'acide de la bombarde : retombe en cloche, puis éclaboussure large et gouttes (allégée en qualité réduite) */
  private drawAcidShell(f: Fx, a: number): void {
    const g = this.g;
    const p = 1 - a;
    const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
    const d = Math.hypot(dx, dy);
    const fly = 0.72;
    if (p < fly) {
      const q = p / fly;
      const lift = Math.sin(q * Math.PI) * Math.min(3.4, 0.3 * d + 0.6);
      const x = f.x1 + dx * q, y = f.y1 + dy * q;
      g.globalAlpha = 0.25; g.fillStyle = '#000';
      g.beginPath(); g.ellipse(x, y, 0.26, 0.15, 0, 0, TAU); g.fill();
      if (!this.lowDetail) {
        for (let i = 3; i >= 1; i--) {
          const qq = Math.max(0, q - i * 0.05);
          const l2 = Math.sin(qq * Math.PI) * Math.min(3.4, 0.3 * d + 0.6);
          g.globalAlpha = 0.16 * (4 - i); g.fillStyle = '#b4e83a';
          g.beginPath(); g.arc(f.x1 + dx * qq, f.y1 + dy * qq - l2, 0.2 - i * 0.025, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
      g.fillStyle = '#d6ff6a'; g.strokeStyle = '#3d5a10'; g.lineWidth = 0.06;
      g.beginPath(); g.arc(x, y - lift, 0.27, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#f4ffd0';
      g.beginPath(); g.arc(x - 0.08, y - lift - 0.08, 0.08, 0, TAU); g.fill();
    } else {
      const k = (p - fly) / (1 - fly);
      g.globalAlpha = (1 - k) * 0.65; g.fillStyle = '#b4e83a';
      g.beginPath(); g.arc(f.x2, f.y2, 0.9 + k * 1.5, 0, TAU); g.fill();
      g.globalAlpha = 1 - k; g.strokeStyle = '#e9ffb0'; g.lineWidth = 0.09;
      g.beginPath(); g.arc(f.x2, f.y2, 0.7 + k * 2.1, 0, TAU); g.stroke();
      if (!this.lowDetail) {
        g.fillStyle = '#d6ff6a';
        for (let i = 0; i < 7; i++) {
          const ang = i * 0.9 + 0.3, rr = 0.5 + k * (1.2 + (i % 3) * 0.35);
          g.beginPath(); g.arc(f.x2 + Math.cos(ang) * rr, f.y2 + Math.sin(ang) * rr - Math.sin(k * Math.PI) * 0.5, 0.12 * (1 - k) + 0.03, 0, TAU); g.fill();
        }
      }
    }
    g.globalAlpha = 1;
  }

  private drawShell(f: Fx, a: number): void {
    const g = this.g;
    const p = 1 - a;
    const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
    const d = Math.hypot(dx, dy);
    if (p < 0.88) {
      const q = p / 0.88;
      const lift = Math.sin(q * Math.PI) * Math.min(3, 0.35 * d + 0.5);
      const x = f.x1 + dx * q, y = f.y1 + dy * q;
      g.globalAlpha = 0.28; g.strokeStyle = '#ffe2a8'; g.lineWidth = 0.04;
      g.setLineDash([0.18, 0.22]);
      g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.3; g.fillStyle = '#000';
      g.beginPath(); g.ellipse(x, y, 0.2, 0.12, 0, 0, TAU); g.fill();
      g.globalAlpha = 1;
      for (let i = 3; i >= 1; i--) {
        const qq = Math.max(0, q - i * 0.04);
        const l2 = Math.sin(qq * Math.PI) * Math.min(3, 0.35 * d + 0.5);
        g.globalAlpha = 0.18 * (4 - i); g.fillStyle = '#ffb45c';
        g.beginPath(); g.arc(f.x1 + dx * qq, f.y1 + dy * qq - l2, 0.13, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#fff1d0'; g.strokeStyle = '#7a3a10'; g.lineWidth = 0.05;
      g.beginPath(); g.arc(x, y - lift, 0.2, 0, TAU); g.fill(); g.stroke();
    } else {
      const k = (p - 0.88) / 0.12;
      g.globalAlpha = 1 - k; g.fillStyle = '#ffb45c';
      g.beginPath(); g.arc(f.x2, f.y2, 0.3 + k * 1.1, 0, TAU); g.fill();
      g.strokeStyle = '#fff1d0'; g.lineWidth = 0.08;
      g.beginPath(); g.arc(f.x2, f.y2, 0.5 + k * 1.4, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
  }

  /**
   * Cône de flammes du lance-flammes : trois nappes qui s'emboîtent (rouge, orange, jaune) et des langues qui filent vers
   * le bout, en s'élargissant. Fixe en Effets réduits (même forme, sans vacillement) ; moins de langues en qualité Basse.
   */
  private drawCone(f: Fx, a: number, time: number): void {
    const g = this.g;
    const dx = f.x2 - f.x1, dy = f.y2 - f.y1, L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const t = this.calm || this.reduced ? 0 : time;
    const cx = Math.cos(ang), cy = Math.sin(ang);
    const fl = 1 + 0.08 * Math.sin(t * 31 + f.x1 * 3);
    g.save();
    g.translate(f.x1, f.y1); g.rotate(ang);
    const nappes: [string, number, number, number][] = [['#e8502a', 0.5, 1.0, 0.5], ['#ff9a3c', 0.36, 0.86, 0.62], ['#ffe08a', 0.2, 0.6, 0.75]];
    for (const [col, demi, long, al] of nappes) {
      const l = L * long * fl, w = l * Math.tan(demi);
      g.globalAlpha = al * Math.min(1, a * 3 + 0.4);
      g.fillStyle = col;
      g.beginPath(); g.moveTo(0.35, 0); g.quadraticCurveTo(l * 0.5, -w * 0.9, l, -w * 0.25); g.quadraticCurveTo(l * 1.06, 0, l, w * 0.25); g.quadraticCurveTo(l * 0.5, w * 0.9, 0.35, 0); g.fill();
    }
    g.restore();
    // langues : petites flammes qui filent le long du cône
    const n = this.lowDetail ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const ph = (t * 5.5 + i / n + f.x1 * 0.37) % 1, k = this.calm || this.reduced ? (i + 0.5) / n : ph;
      const off = Math.sin(t * 17 + i * 2.3) * 0.5 * k * L * 0.5;
      const px = f.x1 + cx * (0.4 + k * L * 0.95) - cy * off, py = f.y1 + cy * (0.4 + k * L * 0.95) + cx * off;
      g.globalAlpha = Math.min(1, a * 3 + 0.3) * (1 - k * 0.6);
      g.fillStyle = k < 0.35 ? '#fff0b8' : k < 0.7 ? '#ffb040' : '#e8502a';
      g.beginPath(); g.arc(px, py, 0.1 + k * 0.28, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  /** Terrain enflammé par les lance-flammes : tache noircie et langues de feu qui vacillent, fondu en fin de vie. Fixe en Effets réduits. */
  private dessinerBraises(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const bs = state.braises;
    if (bs === undefined) return;
    const g = this.g, t = this.calm || this.reduced ? 0 : time;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (b.x < x0 - b.r - 1 || b.x > x1 + b.r + 1 || b.y < y0 - b.r - 1 || b.y > y1 + b.r + 1) continue;
      const k = Math.min(1, b.ttl / 30, (b.max - b.ttl + 4) / 4);
      g.globalAlpha = 0.5 * k; g.fillStyle = '#1a0f08';
      g.beginPath(); g.arc(b.x, b.y, b.r * 0.95, 0, TAU); g.fill();
      if (this.zoomNow < 15) { g.globalAlpha = 0.6 * k; g.fillStyle = '#ff7a2a'; g.beginPath(); g.arc(b.x, b.y, b.r * 0.6, 0, TAU); g.fill(); continue; }
      const n = this.lowDetail ? 3 : 6;
      for (let j = 0; j < n; j++) {
        const a = j * 2.399 + b.x * 1.3, r0 = b.r * (0.25 + 0.55 * ((j * 0.37 + b.y) % 1));
        const px = b.x + Math.cos(a) * r0, py = b.y + Math.sin(a) * r0;
        const h = 0.16 + 0.1 * Math.sin(t * 13 + j * 1.9 + b.x * 2);
        g.globalAlpha = 0.85 * k; g.fillStyle = '#e8502a';
        g.beginPath(); g.ellipse(px, py - h * 0.4, 0.11, h * 1.1, 0, 0, TAU); g.fill();
        g.fillStyle = '#ffb040';
        g.beginPath(); g.ellipse(px, py - h * 0.3, 0.07, h * 0.75, 0, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  /** Boule de feu du sapeur : noyau blanc, couronne orange, anneau de choc qui s'élargit. */
  private drawFireball(x: number, y: number, a: number): void {
    const g = this.g;
    const k = 1 - a;
    const r = 0.5 + k * 1.5;
    g.globalAlpha = Math.min(1, a * 1.6) * 0.85; g.fillStyle = '#e8502a';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.globalAlpha = Math.min(1, a * 1.6); g.fillStyle = '#ff9a3c';
    g.beginPath(); g.arc(x, y, r * 0.72, 0, TAU); g.fill();
    g.fillStyle = '#ffe08a';
    g.beginPath(); g.arc(x, y, r * 0.42, 0, TAU); g.fill();
    if (a > 0.5) { g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(x, y, r * 0.2, 0, TAU); g.fill(); }
    g.globalAlpha = a; g.strokeStyle = '#ffd9a0'; g.lineWidth = 0.08 + a * 0.06;
    g.beginPath(); g.arc(x, y, r * 1.25, 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }

  /** Tracé proposé d'un tentacule : trait pointillé, départ, bout (ou jonction), ou croix quand il est impossible. */
  private drawPlan(g: CanvasRenderingContext2D, plan: GrowthPlan | null, from: Pt | null, to: Pt | null, fixed: boolean, time: number): void {
    const joinKey = plan ? (plan as { join?: number }).join : undefined;
    if (plan && from && (plan.path.length || joinKey !== undefined)) {
      const ok = plan.ok;
      const path = plan.path;
      const jx = joinKey !== undefined ? tkeyX(joinKey) + 0.5 : 0, jy = joinKey !== undefined ? tkeyY(joinKey) + 0.5 : 0;
      const trace = (): void => {
        g.beginPath();
        g.moveTo(from.x + 0.5, from.y + 0.5);
        for (const p of path) g.lineTo(p.x + 0.5, p.y + 0.5);
        if (joinKey !== undefined) g.lineTo(jx, jy);
      };
      // trait épais : PLAN_W tuile, jamais moins de PLAN_MIN_PX pixels à l'écran
      const pw = Math.max(PLAN_W, PLAN_MIN_PX / this.zoomNow);
      g.strokeStyle = 'rgba(10,4,10,0.6)'; g.lineWidth = pw * 1.7; trace(); g.stroke();
      g.strokeStyle = ok ? tc('rgba(255,150,200,0.92)') : 'rgba(255,90,60,0.92)';
      g.lineWidth = pw;
      g.setLineDash([pw * 1.6, pw * 1.3]); g.lineDashOffset = this.lowDetail || this.calm ? 0 : -time * 1.6;
      trace(); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
      const col = ok ? tc('#ffd0ee') : '#ff6b4a';
      if (joinKey !== undefined) {
        // jonction : une agrafe sur le segment visé, deux anneaux qui se resserrent
        const pr = 0.5 + ((time * 1.4) % 1) * 0.35;
        g.strokeStyle = '#1a0b10'; g.lineWidth = 0.2;
        g.beginPath(); g.arc(jx, jy, 0.46, 0, TAU); g.stroke();
        g.strokeStyle = ok ? '#9dff8a' : '#ff6b4a'; g.lineWidth = 0.1;
        g.beginPath(); g.arc(jx, jy, 0.46, 0, TAU); g.stroke();
        g.globalAlpha = 1 - (pr - 0.5) / 0.35;
        g.lineWidth = 0.06;
        g.beginPath(); g.arc(jx, jy, 1.35 - pr, 0, TAU); g.stroke();
        g.globalAlpha = 1;
        g.lineWidth = 0.09; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(jx - 0.2, jy - 0.2); g.lineTo(jx + 0.2, jy + 0.2);
        g.moveTo(jx + 0.2, jy - 0.2); g.lineTo(jx - 0.2, jy + 0.2);
        if (ok) { g.strokeStyle = '#eaffe0'; }
        g.stroke();
      } else {
        // bout du tracé : disque plein, et anneau qui respire quand la proposition est posée
        const e = path[path.length - 1];
        g.fillStyle = '#1a0b10';
        g.beginPath(); g.arc(e.x + 0.5, e.y + 0.5, 0.36, 0, TAU); g.fill();
        g.fillStyle = col;
        g.beginPath(); g.arc(e.x + 0.5, e.y + 0.5, 0.3, 0, TAU); g.fill();
        if (fixed) {
          const rr = 0.6 + (this.lowDetail || this.calm ? 0 : Math.sin(time * 5) * 0.07);
          g.strokeStyle = '#1a0b10'; g.lineWidth = 0.16;
          g.beginPath(); g.arc(e.x + 0.5, e.y + 0.5, rr, 0, TAU); g.stroke();
          g.strokeStyle = col; g.lineWidth = 0.08;
          g.beginPath(); g.arc(e.x + 0.5, e.y + 0.5, rr, 0, TAU); g.stroke();
        }
      }
      g.strokeStyle = col; g.lineWidth = 0.07;
      g.beginPath(); g.arc(from.x + 0.5, from.y + 0.5, 0.42, 0, TAU); g.stroke();
    } else if (plan && from && to && !plan.ok) {
      // tracé impossible et vide : un trait fin vers la cible et une croix rouge, pour que la raison ait un endroit
      const fx = from.x + 0.5, fy = from.y + 0.5, tx = to.x + 0.5, ty = to.y + 0.5;
      g.setLineDash([0.2, 0.25]); g.strokeStyle = 'rgba(255,90,60,0.75)'; g.lineWidth = Math.max(0.1, 2 / this.zoomNow);
      g.beginPath(); g.moveTo(fx, fy); g.lineTo(tx, ty); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = '#1a0b10'; g.lineWidth = 0.22;
      g.beginPath(); g.moveTo(tx - 0.3, ty - 0.3); g.lineTo(tx + 0.3, ty + 0.3); g.moveTo(tx + 0.3, ty - 0.3); g.lineTo(tx - 0.3, ty + 0.3); g.stroke();
      g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.11;
      g.beginPath(); g.moveTo(tx - 0.3, ty - 0.3); g.lineTo(tx + 0.3, ty + 0.3); g.moveTo(tx + 0.3, ty - 0.3); g.lineTo(tx - 0.3, ty + 0.3); g.stroke();
      g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.07;
      g.beginPath(); g.arc(fx, fy, 0.42, 0, TAU); g.stroke();
    }
  }

  // ------------------------------------------------------------ aperçus des outils
  private drawOverlay(state: GameState, ov: Overlay, time: number): void {
    const g = this.g;
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (ov.organ && ORGANS[ov.organ] && ORGANS[ov.organ].range) this.drawCoverage(state);
    if (ov.removeKeys || ov.removeOrgan) {
      if (ov.removeKeys && ov.removeKeys.length) {
        const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
        g.strokeStyle = 'rgba(255,90,60,0.85)'; g.lineWidth = 0.5;
        g.beginPath();
        for (const k of ov.removeKeys) {
          const s = state.segments.get(k);
          if (!s) continue;
          g.moveTo(s.x + 0.5, s.y + 0.5);
          if (s.parent === -1) g.lineTo((s.ancre === true ? s.x + 0.5 : Math.max(bx - this.br, Math.min(bx + this.br, s.x + 0.5))), (s.ancre === true ? s.y + 0.5 : Math.max(by - this.br, Math.min(by + this.br, s.y + 0.5))));
          else g.lineTo(tkeyX(s.parent) + 0.5, tkeyY(s.parent) + 0.5);
        }
        g.stroke();
      }
      const o = ov.removeOrgan ? state.organs.get(ov.removeOrgan) : undefined;
      if (o) {
        g.fillStyle = 'rgba(255,90,60,0.45)'; g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.08;
        g.fillRect(o.x, o.y, 1, 1); g.strokeRect(o.x, o.y, 1, 1);
      }
    }
    if (ov.selected) {
      // anneau clair fixe (pas de clignotement) : un trait d'au moins SELECT_RING_PX pixels, quatre coins sur son carré
      const q = ov.selected, px = 1 / this.zoomNow, lw = Math.max(SELECT_RING_PX * px, 0.06), c = q.r + lw;
      const ring = (): void => { g.beginPath(); g.arc(q.x, q.y, q.r, 0, Math.PI * 2); };
      const corners = (): void => {
        const a = c * 0.55;
        g.beginPath();
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          g.moveTo(q.x + sx * c, q.y + sy * (c - a)); g.lineTo(q.x + sx * c, q.y + sy * c); g.lineTo(q.x + sx * (c - a), q.y + sy * c);
        }
      };
      g.strokeStyle = 'rgba(10,4,10,0.65)'; g.lineWidth = lw * 2.2; ring(); g.stroke(); corners(); g.stroke();
      g.strokeStyle = '#f4f8ff'; g.lineWidth = lw; ring(); g.stroke(); corners(); g.stroke();
    }
    if (ov.removeAt) {
      g.fillStyle = 'rgba(255,90,60,0.45)'; g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.08;
      g.fillRect(ov.removeAt.x, ov.removeAt.y, 1, 1); g.strokeRect(ov.removeAt.x, ov.removeAt.y, 1, 1);
    }
    this.drawPlan(g, ov.plan, ov.planFrom, ov.planTo, ov.planFixed, time);
    if (ov.gestePlans) for (const q of ov.gestePlans) this.drawPlan(g, q.plan, q.from, q.to, true, time);
    if (this.joins.length) {
      // soudure réussie : éclat vert qui s'ouvre
      while (this.joins.length && time - this.joins[0].t > 0.9) this.joins.shift();
      for (const j of this.joins) {
        const a = (time - j.t) / 0.9;
        if (a < 0 || a > 1) continue;
        g.globalAlpha = 1 - a;
        g.strokeStyle = '#c8ffb0'; g.lineWidth = 0.16 * (1 - a) + 0.04;
        g.beginPath(); g.arc(j.x, j.y, 0.3 + a * 1.6, 0, TAU); g.stroke();
        g.fillStyle = '#eaffe0';
        g.beginPath(); g.arc(j.x, j.y, 0.28 * (1 - a), 0, TAU); g.fill();
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const an = (i * TAU) / 6 + 0.4, d = 0.4 + a * 1.2;
          g.moveTo(j.x + Math.cos(an) * d + 0.06, j.y + Math.sin(an) * d); g.arc(j.x + Math.cos(an) * d, j.y + Math.sin(an) * d, 0.06, 0, TAU);
        }
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (this.hits.length) {
      // coups reçus et pertes : rouge, pour qu'on voie d'un coup d'œil où ça fait mal
      const LOST = 6, HIT = 0.45;
      if (time - this.hits[0].t > LOST) this.hits = this.hits.filter((q) => time - q.t <= (q.lost ? LOST : HIT));
      g.lineCap = 'round';
      for (const q of this.hits) {
        const age = time - q.t;
        if (age < 0) continue;
        if (q.lost) {
          if (age > LOST) continue;
          const a = age / LOST;
          g.globalAlpha = a < 0.75 ? 1 : (1 - a) / 0.25;
          if (age < 0.7) {
            const e = age / 0.7;
            g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.14 * (1 - e) + 0.03;
            g.beginPath(); g.arc(q.x, q.y, 0.4 + e * 1.5, 0, TAU); g.stroke();
          }
          const r = 0.3;
          g.strokeStyle = '#1a0606'; g.lineWidth = 0.22;
          g.beginPath(); g.moveTo(q.x - r, q.y - r); g.lineTo(q.x + r, q.y + r); g.moveTo(q.x + r, q.y - r); g.lineTo(q.x - r, q.y + r); g.stroke();
          g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.12;
          g.beginPath(); g.moveTo(q.x - r, q.y - r); g.lineTo(q.x + r, q.y + r); g.moveTo(q.x + r, q.y - r); g.lineTo(q.x - r, q.y + r); g.stroke();
        } else if (age <= HIT) {
          const a = age / HIT;
          g.globalAlpha = 1 - a;
          g.strokeStyle = '#ff5a3c'; g.lineWidth = 0.1;
          g.beginPath(); g.arc(q.x, q.y, 0.42 + a * 0.35, 0, TAU); g.stroke();
          g.fillStyle = 'rgba(255,90,60,0.35)';
          g.beginPath(); g.arc(q.x, q.y, 0.42, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
    }
    if (ov.brainRange) this.range(state.brain.x + 0.5, state.brain.y + 0.5, lashRange(state), tc('#ff8fc0'));
    if (ov.rangeAt) this.range(ov.rangeAt.x, ov.rangeAt.y, ov.rangeAt.r, '#5fb0ff');
    if (ov.originBrain) {
      // départ choisi : le cerveau entier, anneau pulsant
      const r = (brainR(state) + 0.5) * 1.2 + 0.25 + Math.sin(time * 6) * 0.09;
      const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
      g.setLineDash([0.5, 0.3]); g.lineDashOffset = -time * 1.5;
      g.strokeStyle = '#1a0b10'; g.lineWidth = 0.2;
      g.beginPath(); g.arc(bx, by, r, 0, TAU); g.stroke();
      g.strokeStyle = tc('#ffd0ee'); g.lineWidth = 0.1;
      g.beginPath(); g.arc(bx, by, r, 0, TAU); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
    } else if (ov.origin || ov.armed) {
      if (!ov.origin && ov.armed) {
        const r = 0.62 + Math.sin(time * 9) * 0.08;
        g.strokeStyle = '#1a0b10'; g.lineWidth = 0.18;
        g.beginPath(); g.arc(ov.armed.x + 0.5, ov.armed.y + 0.5, r, 0, TAU); g.stroke();
        g.strokeStyle = '#9dff8a'; g.lineWidth = 0.09;
        g.beginPath(); g.arc(ov.armed.x + 0.5, ov.armed.y + 0.5, r, 0, TAU); g.stroke();
      }
    }
    if (ov.goal) {
      // halo de l'objectif : deux anneaux qui respirent
      const gx = ov.goal.x + 0.5, gy = ov.goal.y + 0.5;
      const p = (time * 0.9) % 1;
      g.strokeStyle = 'rgba(20,30,8,0.7)'; g.lineWidth = 0.2;
      g.beginPath(); g.arc(gx, gy, 0.9, 0, TAU); g.stroke();
      g.strokeStyle = '#d6ff6a'; g.lineWidth = 0.1;
      g.setLineDash([0.35, 0.25]); g.lineDashOffset = -time;
      g.beginPath(); g.arc(gx, gy, 0.9, 0, TAU); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
      g.globalAlpha = 1 - p;
      g.lineWidth = 0.07;
      g.beginPath(); g.arc(gx, gy, 0.9 + p * 1.4, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    if (ov.origin && !ov.originBrain) {
      const r = 0.5 + Math.sin(time * 6) * 0.06;
      g.strokeStyle = '#1a0b10'; g.lineWidth = 0.16;
      g.beginPath(); g.arc(ov.origin.x + 0.5, ov.origin.y + 0.5, r, 0, TAU); g.stroke();
      g.strokeStyle = tc('#ffd0ee'); g.lineWidth = 0.08;
      g.beginPath(); g.arc(ov.origin.x + 0.5, ov.origin.y + 0.5, r, 0, TAU); g.stroke();
    }
    if (ov.colle) {
      for (const c of ov.colle) {
        g.fillStyle = c.ok ? 'rgba(143,209,79,0.22)' : 'rgba(255,90,60,0.25)';
        g.strokeStyle = c.ok ? '#8fd14f' : '#ff6b4a'; g.lineWidth = 0.07;
        g.fillRect(c.x, c.y, 1, 1); g.strokeRect(c.x, c.y, 1, 1);
        g.globalAlpha = c.ok ? 0.8 : 0.45;
        drawOrgan(g, c.organ, c.x + 0.5, c.y + 0.5, 1, time, ORGANS[c.organ].color);
        g.globalAlpha = 1;
      }
    }
    if (ov.fragiles) {
      const fixe = this.lowDetail || this.calm;
      ov.fragiles.forEach((m, i) => {
        const p = fixe ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.2 + i * 0.9);
        const rr = 0.62 + p * 0.16, cx = m.x + 0.5, cy = m.y + 0.5;
        g.beginPath(); g.moveTo(cx, cy - rr); g.lineTo(cx + rr, cy); g.lineTo(cx, cy + rr); g.lineTo(cx - rr, cy); g.closePath();
        g.strokeStyle = '#1a0b10'; g.lineWidth = 0.19; g.stroke();
        g.strokeStyle = '#ffa23c'; g.lineWidth = 0.1;
        g.globalAlpha = fixe ? 1 : 0.65 + p * 0.35;
        g.stroke();
        g.globalAlpha = 1;
      });
    }
    if (ov.marques) {
      const fixe = this.lowDetail || this.calm;
      ov.marques.forEach((m, i) => {
        const p = fixe ? 0.5 : 0.5 + 0.5 * Math.sin(time * 4 + i * 1.3);
        const rr = 0.8 + p * 0.18;
        g.strokeStyle = '#1a0b10'; g.lineWidth = 0.17;
        g.beginPath(); g.arc(m.x + 0.5, m.y + 0.5, rr, 0, TAU); g.stroke();
        g.strokeStyle = '#c8ffb0'; g.lineWidth = 0.09;
        g.globalAlpha = fixe ? 1 : 0.65 + p * 0.35;
        g.beginPath(); g.arc(m.x + 0.5, m.y + 0.5, rr, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      });
    }
    const hov = ov.ghost || ov.hover;
    if (hov) {
      const h = hov;
      if (ov.organ) {
        const ok = !!ov.organCheck && ov.organCheck.ok;
        const def = ORGANS[ov.organ];
        g.fillStyle = ok ? 'rgba(143,209,79,0.22)' : 'rgba(255,90,60,0.25)';
        g.strokeStyle = ok ? '#8fd14f' : '#ff6b4a'; g.lineWidth = 0.07;
        g.fillRect(h.x, h.y, 1, 1); g.strokeRect(h.x, h.y, 1, 1);
        g.globalAlpha = ok ? 0.8 : 0.45;
        if (def.merveille === true) drawArbreMonde(g, h.x + 0.5, h.y + 0.7, 1, 0, 1, 1, def.color);
        else drawOrgan(g, ov.organ, h.x + 0.5, h.y + 0.5, 1, time, def.color);
        g.globalAlpha = 1;
        if (def.merveille === true) this.zone(h.x + 0.5, h.y + 0.5, ARBRE.radius, ok);
        if (def.range) this.range(h.x + 0.5, h.y + 0.5, def.range * this.reachMod(state), ok ? def.color : '#ff6b4a');
        if (def.sector && organSector(state, ov.organ) > 0) this.zone(h.x + 0.5, h.y + 0.5, organSector(state, ov.organ), ok);
        if (ov.ghost) {
          // anneau qui respire autour de la tuile du fantôme (fixe en détail réduit)
          const rr = 0.78 + (this.lowDetail || this.calm ? 0 : Math.sin(time * 5) * 0.08);
          g.strokeStyle = '#1a0b10'; g.lineWidth = 0.16;
          g.beginPath(); g.arc(h.x + 0.5, h.y + 0.5, rr, 0, TAU); g.stroke();
          g.strokeStyle = ok ? '#c8ffb0' : '#ff9a85'; g.lineWidth = 0.08;
          g.beginPath(); g.arc(h.x + 0.5, h.y + 0.5, rr, 0, TAU); g.stroke();
        }
      } else if (!ov.ghost) {
        g.strokeStyle = tc('rgba(255,230,245,0.35)'); g.lineWidth = 0.05;
        g.strokeRect(h.x + 0.04, h.y + 0.04, 0.92, 0.92);
      }
    }
  }

  /**
   * Couverture des défenses posées, pendant la pose d'une défense : union des disques de portée
   * de toutes les défenses visibles (un seul tracé, remplissage très léger) ; les trous se voient.
   */
  private drawCoverage(state: GameState): void {
    const [x0, y0, x1, y1] = this.view;
    const mods = state.evo && state.evo.mods ? (state.evo.mods as { organRange?: number }).organRange : 1;
    const reach = typeof mods === 'number' && mods > 0 ? mods : 1;
    const rim = Math.max(0.1, 1.6 / this.zoomNow);
    let p: Path2D | null = null, inner: Path2D | null = null;
    for (const o of state.organs.values()) {
      const def = ORGANS[o.type];
      if (!def.range || o.building > 0) continue;
      const r = def.range * reach, x = o.x + 0.5, y = o.y + 0.5;
      if (x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r) continue;
      if (!p) { p = new Path2D(); inner = new Path2D(); }
      // tous dans le même sens : la règle nonzero remplit l'union une seule fois
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
      inner!.moveTo(x + r - rim, y); inner!.arc(x, y, r - rim, 0, TAU);
    }
    if (!p) return;
    const g = this.g;
    g.fillStyle = 'rgba(150,235,255,0.05)';
    g.fill(p);
    // bord de l'union seulement (là où commencent les trous) : union moins union des disques réduits,
    // calculé sur un petit canvas à demi-résolution, seulement pendant la pose d'une défense
    let off = this.covCanvas;
    if (!off) { off = document.createElement('canvas'); this.covCanvas = off; }
    const W = Math.max(1, this.canvas.width >> 1), H = Math.max(1, this.canvas.height >> 1);
    if (off.width !== W) off.width = W;
    if (off.height !== H) off.height = H;
    const og = off.getContext('2d')!;
    const tm = g.getTransform();
    og.setTransform(1, 0, 0, 1, 0, 0);
    og.clearRect(0, 0, W, H);
    og.setTransform(tm.a / 2, tm.b / 2, tm.c / 2, tm.d / 2, tm.e / 2, tm.f / 2);
    og.fillStyle = '#aef0ff';
    og.fill(p);
    og.globalCompositeOperation = 'destination-out';
    og.fill(inner!);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.55;
    g.drawImage(off, 0, 0, this.canvas.width, this.canvas.height);
    g.restore();
  }

  /**
   * Route de l'assaut annoncé : pointillé bleu froid qui défile dans le sens de la marche,
   * anneau sur le bastion d'où il part, et zones conseillées pour poser une défense.
   * Le tracé n'est reconstruit que si routeVersion change.
   */
  private drawRoute(state: GameState, ov: Overlay, time: number): void {
    const g = this.g;
    let ver = -1;
    try { ver = routeVersion(state); } catch { return; }
    if (ver !== this.routeVer) {
      this.routeVer = ver;
      let pts: Pt[] = [];
      try { pts = assaultRoute(state); } catch { pts = []; }
      this.routeLen = pts.length;
      if (pts.length > 1) {
        const p = new Path2D();
        p.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].y);
        this.routePath = p;
      } else this.routePath = null;
      this.spotsKey = '';
    }
    // zones conseillées : là où la route entre sur le tapis, puis deux points plus près du cerveau
    const sk = ver + ':' + state.tapis.size;
    if (sk !== this.spotsKey) {
      this.spotsKey = sk;
      const spots: Pt[] = [];
      let pts: Pt[] = [];
      try { pts = assaultRoute(state); } catch { pts = []; }
      const R = brainR(state) + 1;
      // la route est échantillonnée toutes les 3 tuiles : on la parcourt tuile par tuile
      const dense: Pt[] = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
        for (let k = 0; k < n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
      }
      for (const p of dense) {
        if (spots.length >= 3) break;
        const tx = Math.floor(p.x), ty = Math.floor(p.y);
        if (!state.tapis.has(tkey(tx, ty))) continue;
        if (state.organAt.has(tkey(tx, ty)) || state.segments.has(tkey(tx, ty))) continue;
        if (Math.abs(tx - state.brain.x) <= R && Math.abs(ty - state.brain.y) <= R) continue;
        const last = spots[spots.length - 1];
        if (last && Math.hypot(last.x - p.x, last.y - p.y) < 4) continue;
        spots.push({ x: tx, y: ty });
      }
      this.routeSpots = spots;
    }
    if (ov.showRoute && this.routePath) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(8,16,30,0.45)'; g.lineWidth = Math.max(0.2, 3.2 / this.zoomNow);
      g.stroke(this.routePath);
      g.strokeStyle = 'rgba(150,205,255,0.85)'; g.lineWidth = Math.max(0.11, 1.7 / this.zoomNow);
      const d = Math.max(0.45, 7 / this.zoomNow);
      g.setLineDash([d, d * 1.25]); g.lineDashOffset = -time * 0.9;
      g.stroke(this.routePath);
      g.setLineDash([]); g.lineDashOffset = 0;
      // le bastion d'où part l'assaut
      const src = state.waves.src ? state.outposts.get(state.waves.src) : undefined;
      if (src) {
        const p = (time * 0.8) % 1;
        const r = src.kind === 'forteresse' ? 3.9 : src.kind === 'bastion' ? 2.6 : 1.9;
        g.strokeStyle = 'rgba(150,205,255,0.95)'; g.lineWidth = 0.12;
        g.beginPath(); g.arc(src.x + 0.5, src.y + 0.5, r, 0, TAU); g.stroke();
        g.globalAlpha = 1 - p; g.lineWidth = 0.08;
        g.beginPath(); g.arc(src.x + 0.5, src.y + 0.5, r + p * 1.6, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
    }
    if (ov.routeHints && this.routeSpots.length) {
      // filigrane : où la défense croisera la colonne
      for (let i = 0; i < this.routeSpots.length; i++) {
        const s = this.routeSpots[i];
        g.fillStyle = 'rgba(150,205,255,0.10)';
        g.strokeStyle = 'rgba(190,225,255,0.7)'; g.lineWidth = 0.06;
        g.setLineDash([0.3, 0.25]);
        g.beginPath(); g.arc(s.x + 0.5, s.y + 0.5, 1.5, 0, TAU); g.fill(); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(210,235,255,0.85)';
        g.beginPath(); g.arc(s.x + 0.5, s.y + 0.5, 0.14, 0, TAU); g.fill();
      }
    }
  }

  /** Zone libre de l'écran (pixels) : ce que l'interface laisse voir. Repli si elle n'est pas encore mesurée. */
  private freeRect(cam: Camera, ov: Overlay): { l: number; t: number; r: number; b: number } {
    const f = ov.free;
    if (f && f.r - f.l > 60 && f.b - f.t > 60) return f;
    return { l: 16, t: ov.safeTop + 16, r: cam.w - 16, b: cam.h - ov.safeBottom - 16 };
  }

  /** Point du pourtour du rectangle d'abscisse curviligne s (0 en haut à gauche, sens horaire). */
  private perimeter(f: { l: number; t: number; r: number; b: number }, s: number): { x: number; y: number; side: boolean } {
    const W = f.r - f.l, H = f.b - f.t, P = 2 * (W + H);
    s = ((s % P) + P) % P;
    if (s < W) return { x: f.l + s, y: f.t, side: false };
    s -= W;
    if (s < H) return { x: f.r, y: f.t + s, side: true };
    s -= H;
    if (s < W) return { x: f.r - s, y: f.b, side: false };
    s -= W;
    return { x: f.l, y: f.b - s, side: true };
  }

  /**
   * Repères au bord de l'écran, au plus trois : l'assaut annoncé (orange), l'attaque en cours,
   * l'objectif courant et les bastions ou la forteresse hors de la vue (bleu), chacun avec sa
   * distance en cases. Ils sont posés sur le rectangle de la zone libre (écran moins le HUD et la
   * barre du bas), à l'endroit où le rayon du centre de la zone libre vers la cible le coupe.
   * L'interface s'en sert pour amener la caméra (arrowHits).
   */
  private drawTargetArrows(state: GameState, cam: Camera, ov: Overlay): void {
    const hits = this.arrowHits;
    hits.length = 0;
    if (state.gameOver) return;
    const g = this.g, w = cam.w;
    const f = this.freeRect(cam, ov);
    // visible : dans la zone libre, ou à droite de la colonne de pastilles sous le bandeau (sur grand écran, la zone libre commence sous la colonne sur toute la largeur)
    const inView = (ox: number, oy: number): boolean => {
      const sx = cam.sx(ox), sy = cam.sy(oy);
      if (sx >= f.l - 8 && sx <= f.r + 8 && sy >= f.t - 8 && sy <= f.b + 8) return true;
      return ov.sideW > 0 && sx >= ov.sideW + 8 && sx <= f.r + 8 && sy >= ov.safeTop + 8 && sy <= f.b + 8;
    };
    interface Mark { d: number; x: number; y: number; col: string; r: number; label: string; wave: boolean; dirx: number; diry: number; hit: boolean }
    const marks: Mark[] = [];
    const cases = (x: number, y: number): number => Math.round(Math.hypot(x - cam.x, y - cam.y));
    // 1. l'assaut annoncé : vers le bastion d'où il part, ou vers la direction annoncée
    let srcId = 0;
    if (ov.showWave) {
      const wv = state.waves;
      const src = wv.src ? state.outposts.get(wv.src) : undefined;
      const col = wv.phase === 'assaut' ? '#ff6b4a' : '#ffb45c';
      if (src) {
        srcId = src.id;
        const ox = src.x + 0.5, oy = src.y + 0.5;
        if (!inView(ox, oy)) marks.push({ d: -1, x: ox, y: oy, col, r: 12, label: 'assaut ' + cases(ox, oy) + ' tuiles', wave: true, dirx: 0, diry: 0, hit: true });
      } else marks.push({ d: -1, x: cam.x, y: cam.y, col, r: 12, label: 'assaut', wave: true, dirx: Math.cos(wv.dir), diry: Math.sin(wv.dir), hit: false });
    }
    // 2. l'attaque en cours hors de la vue, puis l'objectif
    if (ov.alertAt && !inView(ov.alertAt.x, ov.alertAt.y)) marks.push({ d: 0, x: ov.alertAt.x, y: ov.alertAt.y, col: '#ff6b4a', r: 10, label: 'attaque ' + cases(ov.alertAt.x, ov.alertAt.y) + ' tuiles', wave: false, dirx: 0, diry: 0, hit: true });
    if (ov.goal && !inView(ov.goal.x + 0.5, ov.goal.y + 0.5)) marks.push({ d: 0.5, x: ov.goal.x + 0.5, y: ov.goal.y + 0.5, col: '#d6ff6a', r: 9, label: 'objectif ' + cases(ov.goal.x + 0.5, ov.goal.y + 0.5) + ' tuiles', wave: false, dirx: 0, diry: 0, hit: true });
    // 2 bis. le convoi de ravitaillement annoncé ou en route : son départ, puis son camion de tête
    const cv = ov.hideTargets ? null : convoiVisible(state);
    if (cv !== null) {
      const t = cibleRepere(state, cv);
      if (t !== null && !inView(t.x, t.y)) marks.push({ d: 0.6, x: t.x, y: t.y, col: couleurTrajet(this.pal.mode), r: 10, label: 'convoi ' + cases(t.x, t.y) + ' tuiles', wave: false, dirx: 0, diry: 0, hit: true });
    }
    // 2 ter. un fragment céleste hors de la vue : le plus proche de la caméra
    if (!ov.hideTargets && state.meteores !== undefined && state.meteores.frags.length > 0) {
      const f = fragmentLePlusProche(state, cam.x, cam.y);
      if (f !== null && !inView(f.x + 0.5, f.y + 0.5)) marks.push({ d: 0.7, x: f.x + 0.5, y: f.y + 0.5, col: couleurFragment(f.kind, this.pal.mode), r: 9, label: 'fragment ' + cases(f.x + 0.5, f.y + 0.5) + ' tuiles', wave: false, dirx: 0, diry: 0, hit: true });
    }
    // 3. les bastions et la forteresse
    const list: Mark[] = [];
    for (const o of state.outposts.values()) {
      if (ov.hideTargets) break;
      if ((o.kind !== 'bastion' && o.kind !== 'forteresse') || o.hp <= 0 || o.id === srcId) continue;
      const ox = o.x + 0.5, oy = o.y + 0.5;
      if (inView(ox, oy)) continue;
      const d = Math.hypot(ox - cam.x, oy - cam.y);
      const fort = o.kind === 'forteresse';
      list.push({ d, x: ox, y: oy, col: fort ? (o.shielded ? '#7fdcff' : '#ff9a3c') : '#5fb0ff', r: fort ? 11 : 9, label: Math.round(d) + ' tuiles', wave: false, dirx: 0, diry: 0, hit: true });
    }
    list.sort((a, b) => a.d - b.d);
    for (const m of list) {
      // un bastion qui est déjà la cible de l'objectif n'a pas besoin d'un second repère
      if (ov.goal && Math.abs(m.x - ov.goal.x - 0.5) < 2 && Math.abs(m.y - ov.goal.y - 0.5) < 2) continue;
      marks.push(m);
    }
    if (!marks.length) return;
    const tsm = echelleCanvasCourante();
    g.font = '700 ' + 10 * tsm + 'px Figtree, system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const cx = (f.l + f.r) / 2, cy = (f.t + f.b) / 2;
    const perim = 2 * ((f.r - f.l) + (f.b - f.t));
    const taken: number[] = [];
    const time = this.tNow;
    let shown = 0;
    for (const it of marks) {
      if (shown >= 3) break;
      // rayon du centre de la zone libre vers la cible, coupé par le rectangle
      let dx = it.wave && !it.hit ? it.dirx : cam.sx(it.x) - cx, dy = it.wave && !it.hit ? it.diry : cam.sy(it.y) - cy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      let k = Infinity;
      if (dx > 1e-6) k = Math.min(k, (f.r - cx) / dx); else if (dx < -1e-6) k = Math.min(k, (f.l - cx) / dx);
      if (dy > 1e-6) k = Math.min(k, (f.b - cy) / dy); else if (dy < -1e-6) k = Math.min(k, (f.t - cy) / dy);
      if (!isFinite(k)) continue;
      const ex = cx + dx * k, ey = cy + dy * k;
      // abscisse curviligne de ce point, puis glissement le long du bord si la place est prise
      let s = 0;
      { const W = f.r - f.l, H = f.b - f.t;
        if (Math.abs(ey - f.t) < 0.5) s = ex - f.l; else if (Math.abs(ex - f.r) < 0.5) s = W + (ey - f.t); else if (Math.abs(ey - f.b) < 0.5) s = W + H + (f.r - ex); else s = 2 * W + H + (f.b - ey); }
      let p = this.perimeter(f, s);
      for (let tries = 1; tries <= 10; tries++) {
        let clash = false;
        for (let q = 0; q < taken.length; q += 2) if (Math.hypot(p.x - taken[q], p.y - taken[q + 1]) < 52) { clash = true; break; }
        if (!clash) break;
        p = this.perimeter(f, s + (tries % 2 ? 1 : -1) * 56 * Math.ceil(tries / 2));
        if (tries === 10) break;
      }
      void perim;
      shown++;
      taken.push(p.x, p.y);
      const ang = Math.atan2(dy, dx);
      g.save();
      g.translate(p.x, p.y);
      g.globalAlpha = it.wave ? 0.8 + Math.sin(time * 4) * 0.15 : 0.92;
      g.fillStyle = it.col;
      g.strokeStyle = '#0a1420'; g.lineWidth = 2; g.lineJoin = 'round';
      g.beginPath(); g.arc(0, 0, it.r, 0, TAU); g.fill(); g.stroke();
      g.rotate(ang);
      g.fillStyle = '#0a1420';
      g.beginPath(); g.moveTo(it.r - 2, 0); g.lineTo(-3, it.r * 0.62); g.lineTo(-1, 0); g.lineTo(-3, -it.r * 0.62); g.closePath(); g.fill();
      g.restore();
      // étiquette vers l'intérieur de la zone libre, sans sortir de l'écran
      const lkey = it.label + '|' + tsm;
      let lw = this.labelW.get(lkey);
      if (lw === undefined) { if (this.labelW.size > 300) this.labelW.clear(); lw = g.measureText(it.label).width; this.labelW.set(lkey, lw); }
      const tw = lw + 10;
      let lx = p.x, ly = p.y;
      if (p.side) lx = p.x + (p.x > cx ? -1 : 1) * (it.r + 5 + tw / 2);
      else ly = p.y + (p.y > cy ? -1 : 1) * (it.r + 11 * tsm);
      lx = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, lx));
      // le repère lui-même est un obstacle ; l'étiquette cède la place selon sa nature (assaut, attaque, objectif, bastion)
      this.addObst(p.x - it.r - 1, p.y - it.r - 1, p.x + it.r + 1, p.y + it.r + 1);
      this.addLab(3, it.label, lx, ly, tw, 16 * tsm, it.d < 0 ? 8 : it.d === 0 ? 7 : it.d === 0.5 ? 6 : it.d === 0.6 ? 5 : 3, it.d > 0.5, it.col, false);
      if (it.hit) hits.push({ sx: p.x, sy: p.y, wx: it.x, wy: it.y });
    }
  }
}

/** clé de tuile, réexportée pour l'interface */
export { tkey };
