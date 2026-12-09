/**
 * Mixage des bruitages : logique pure (aucun DOM, aucun WebAudio).
 * Mesuré en vrai (sortie maîtresse, fenêtres de 400 ms) : les sons d'alerte doivent dominer
 * la musique, l'ambiance et les bruitages fréquents. Ces facteurs corrigent les écarts constatés,
 * sans toucher au caractère des sons (même hauteur, même enveloppe, seul le niveau change).
 */

/** Facteur de gain par bruitage (1 si absent). */
export const ECHELLE_SFX: Readonly<Record<string, number>> = {
  // alertes : ils étaient plus discrets que la mort ou la pose, ils passent devant
  alerte: 2.5,
  repousse: 1.8,
  // éclosion d'une méga-bibitte : rare et grave, elle doit se faire entendre sous la musique
  mega: 1.7,
  // cri du Serpent céleste (éclosion, plongeon) : rare, très grave, au niveau de l'éclosion d'une méga
  serpent: 1.7,
  // Kraken des lacs : le grondement est rare et grave (au niveau de l'éclosion d'une méga), le claquement bref et fréquent
  krakenGronde: 1.9,
  krakenClaque: 0.55,
  // Reine des tempêtes : éclairs fréquents (sous les alertes), vent du Cyclone rare et ample
  tempeteEclair: 0.55,
  tempeteVent: 1.6,
  // bruitages très fréquents : ils ne doivent pas couvrir les alertes
  organe: 0.7,
  pose: 0.5,
  explosion: 0.7,
  // terriers et nuée : brefs et nombreux, ils restent sous les alertes
  surgit: 1,
  bombe: 0.6,
  nuee: 0.95,
  mort: 0.85,
  // tonnerre de l'orage (voir ambiance, curseur Ambiance) : rare, long, jamais au niveau de l'alerte d'assaut
  tonnerre: 0.8,
  // boss : arrivée et chute dominent tout, les pas et le canon restent sous les alertes
  boss: 2,
  bossChute: 1.8,
  bossPas: 0.9,
  bossCanon: 0.85,
  // voix des bibittes : brèves, fréquentes ou rares, jamais au niveau d'une alerte
  criRampant: 0.9,
  criVolant: 0.85,
  rugissement: 0.9,
  stridule: 0.8,
  // noctule : cris aigus brefs (réveil de l’essaim, éclosion, éblouissement) et froissement d’ailes très discret, sous les alertes
  noctuleReveil: 0.8,
  // éclipse : grondement grave et solennel, sous les alertes d'assaut
  eclipse: 0.9,
  noctuleAiles: 0.6,
  noctuleEbloui: 0.75,
  noctuleEclot: 0.85,
  // Arche volante : battement grave en fond, envol solennel (un peu plus fort, rare)
  archeAiles: 0.9,
  archeEnvol: 1.4,
  // ruche flottante : bourdonnement discret et dard bref, sous les alertes
  ruche: 1,
  dard: 1,
  // escadrille : bourdon aigu, chute et ploc acide de la bombe, brefs, sous les alertes
  libelluleBourdon: 1,
  bombeChute: 0.65,
  bombePloc: 1,
  // Zeppelin : sifflement discret, bombes sourdes et fréquentes (sous les alertes)
  zepSiffle: 0.85,
  rouleauSifflet: 0.9,
  gyroAlerte: 0.85, gyroRafale: 0.8, gyroRotor: 0.7,
  moissonScie: 0.65, moissonCoupe: 0.85, moissonSurchauffe: 0.8,
  phareBourdon: 0.6, phareExtinction: 0.85, phareLanterne: 0.9,
  pompePlante: 0.9, pompeAspire: 0.7, pompeRend: 0.9, regieRepli: 0.8, regieAntenne: 0.9,
  // signatures d'arrivée des boss d'épreuve : discrètes, elles accompagnent le grondement générique du boss
  arriveRouleau: 0.6, arriveGyro: 0.6, arriveMoisson: 0.6, arrivePhare: 0.55, arrivePompe: 0.6, arriveRegie: 0.55, arrivePortique: 0.65,
  portiqueBip: 0.7, portiqueImpact: 0.85, phareFaisceau: 0.6, arriveExcav: 0.6, excavCreuse: 0.75, excavBourrage: 0.85,
  zepBombe: 0.75,
  // lance-ciel : fwoump grave et sec, fréquent (plusieurs organes), sous les alertes
  fwoump: 0.7,
  // lance-flammes humain : souffle continu, fréquent, discret sous les alertes
  flamme: 0.6,
  // brouilleur : grésillement ténu, loin sous les alertes
  brouille: 0.45,
  // fusée éclairante : sifflement fin et pop sec, rares (plafond de fusées en l'air), discrets sous les alertes
  fuseeSiffle: 0.6,
  fuseePop: 0.7,
  // fanal : note claire et douce à l'allumage, souffle discret à l'extinction, rares et sous les alertes
  fanalAllume: 0.7,
  fanalEteint: 0.6,
  // l'Arbre-monde dressé : rare et solennel, il domine les bruitages
  arbre: 1.8,
  // chute du cerveau-mère au lancement : sifflement et choc grave, sous le niveau de l'alerte d'assaut
  chute: 0.8,
  impact: 0.8,
};

/** Sons d'alerte, qui doivent rester plus forts que tout bruitage fréquent. */
export const SONS_ALERTE: readonly string[] = ['assaut', 'alerte', 'repousse', 'stade', 'conquete', 'mega', 'serpent', 'krakenGronde', 'boss', 'bossChute', 'arbre'];

/** Bruitages fréquents (tir, absorption, mort, pose...), jamais plus forts que les alertes. */
export const SONS_FREQUENTS: readonly string[] = ['pousse', 'organe', 'retire', 'absorbe', 'tir', 'tirHumain', 'acide', 'mort', 'pose', 'explosion', 'surgit', 'bombe', 'nuee', 'bossPas', 'bossCanon', 'ui', 'tonnerre', 'tempeteEclair', 'criRampant', 'criVolant', 'rugissement', 'stridule', 'archeAiles', 'ruche', 'dard', 'libelluleBourdon', 'noctuleReveil', 'noctuleAiles', 'noctuleEbloui', 'noctuleEclot', 'bombeChute', 'bombePloc', 'zepSiffle', 'zepBombe', 'fwoump', 'flamme', 'brouille', 'fuseeSiffle', 'fuseePop', 'krakenClaque'];

/** Facteur de gain d'un bruitage, borné entre 0 et 4 (un nom inconnu vaut 1). */
export function echelleSfx(nom: string): number {
  const v = ECHELLE_SFX[nom];
  if (v === undefined || !Number.isFinite(v)) return 1;
  return Math.max(0, Math.min(4, v));
}

/** Niveau d'un tonnerre tout proche, toutes couches ensemble (avant le facteur de mixage et le curseur Ambiance). */
export const PIC_TONNERRE = 0.2;
/** Part de ce niveau pour chaque couche du tonnerre : grave, roulement, craquement (la somme ne dépasse pas 1). */
export const PARTS_TONNERRE: readonly number[] = [0.45, 0.35, 0.2];
/** Niveau de crête de l'alerte d'assaut (sirène et grave, avant le facteur de mixage) : le tonnerre doit rester dessous. */
export const PIC_ASSAUT = 0.22;

/**
 * Couche d'ambiance « essaim » (bourdonnement, pattes, ronron des méga-bibittes) : niveau de crête du bus
 * (avant le curseur Ambiance), plafond atteint quand tout est à l'écran. Reste sous l'alerte d'assaut et sous la musique.
 */
export const PIC_ESSAIM = 0.1;
/** Part du bus pour chaque voix : bourdon des volants, grouillement des rampants, ronron des méga (somme <= 1). */
export const PARTS_ESSAIM: readonly number[] = [0.45, 0.3, 0.25];

/**
 * Impact de la chute du cerveau-mère (cinématique d'arrivée) : niveau de crête, toutes couches ensemble (avant le facteur de mixage),
 * et part de chaque couche : grave, éboulis, craquement. Sous le niveau de l'alerte d'assaut (PIC_ASSAUT).
 */
export const PIC_IMPACT = 0.2;
export const PARTS_IMPACT: readonly number[] = [0.6, 0.3, 0.1];

/**
 * Carte galactique. Nappe spatiale : niveau de crête du bus (avant le curseur Ambiance), bien sous la musique et sous
 * la couche essaim, et part de l'accord et du souffle. Souffle de la comète de spores (voyage entre deux planètes) :
 * niveau de crête, toutes couches ensemble, sous l'impact de la chute qui le suit.
 */
export const PIC_NAPPE = 0.06;
export const PARTS_NAPPE: readonly number[] = [0.7, 0.3];
export const PIC_COMETE = 0.14;
export const PARTS_COMETE: readonly number[] = [0.5, 0.3, 0.2];
