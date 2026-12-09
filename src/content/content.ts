/**
 * Contenu du jeu, en données. Équilibrer = modifier ces chiffres.
 * Les durées sont en tics (TPS = 30 par seconde), les distances en tuiles.
 */
import { NodeKind, TPS } from '../sim/types';
import type { AnimalId, Cost, CreatureId, Difficulty, DoctrineId, IncidentId, HumanId, BossId, ItemId, MeteoId, OrganId, Mods, PostureId, SiteKind } from '../sim/types';

export const GAME_NAME = 'Voracine';

// ------------------------------------------------------------ matières
export const ITEMS: Record<ItemId, { name: string; color: string; desc: string }> = {
  biomasse:    { name: 'Biomasse',       color: '#8fd14f', desc: 'Chair et bois digérés. Fait pousser tout le reste.' },
  minerai_fer: { name: 'Minerai de fer', color: '#b0764f', desc: 'Brut. Doit être digéré pour donner du fer.' },
  minerai_or:  { name: "Minerai d’or",   color: '#d9b64a', desc: "Brut. Doit être digéré pour donner de l’or." },
  fer:         { name: 'Fer',            color: '#c9d2dc', desc: 'Durcit les organes : parois, épines.' },
  or:          { name: 'Or',             color: '#ffd84a', desc: "Conducteur nerveux. Paie l’évolution du cerveau." },
  methane:     { name: 'Méthane',        color: '#58d6c4', desc: 'Gaz des marais. Carburant des organes avancés.' },
  ichor:       { name: 'Ichor',          color: '#ff4fd8', desc: "Matière rare que ta race traque d’un monde à l’autre." },
  chitine:     { name: 'Chitine',        color: '#e8c9a0', desc: 'Fer et biomasse fusionnés par une glande. Armure des organes lourds.' },
  neurogel:    { name: 'Neurogel',       color: '#7aa8ff', desc: 'Or et méthane fusionnés par une glande. Nourrit les organes pensants.' },
  adn:         { name: 'ADN fossile',    color: '#ffb454', desc: 'Matière rare, gardée par les humains et enfouie dans leurs sites. Se dépense en rangs pour les familles d’organes (panneau Évolution, catégorie ADN) et voyage d’une planète à l’autre.' },
};
export const ITEM_ORDER: ItemId[] = ['biomasse', 'fer', 'or', 'methane', 'chitine', 'neurogel', 'ichor', 'adn', 'minerai_fer', 'minerai_or'];

/**
 * Recettes des glandes de synthèse. Une glande se pose sur le tapis vivant et puise ses
 * ingrédients dans le stock du cerveau, au débit réglé par le joueur ; `Organ.recipe` est
 * l'index de la recette choisie.
 */
export interface Recipe { out: ItemId; in: Cost }
export const RECIPES: Recipe[] = [
  { out: 'chitine',  in: { fer: 1, biomasse: 2 } },
  { out: 'neurogel', in: { or: 1, methane: 2 } },
];
/** Biomasse que les glandes laissent toujours au stock. */
export const GLAND_RESERVE = 100;
/** Points de vie perdus par seconde par un organe coupé du réseau (une épine tient environ 60 s). */
export const ORGAN_WITHER_PER_SEC = 2;

/** Ce que le cerveau (lentement) ou un digesteur (vite) tire d'un minerai brut. */
export const DIGEST: Partial<Record<ItemId, ItemId>> = { minerai_fer: 'fer', minerai_or: 'or' };
/** La même chose en liste : `Organ.recipe` d'un digesteur est un index ici (-1 ou absent = tout minerai disponible). */
export const DIGESTS: { in: ItemId; out: ItemId }[] = [
  { in: 'minerai_fer', out: 'fer' },
  { in: 'minerai_or', out: 'or' },
];

// ------------------------------------------------------------ nœuds du monde
export const NODES: Record<number, { name: string; item: ItemId; color: string; absorbTicks: number }> = {
  [NodeKind.Arbre]:        { name: 'Arbre',             item: 'biomasse',    color: '#3f8a3a', absorbTicks: 8 },
  [NodeKind.GisementFer]:  { name: 'Gisement de fer',   item: 'minerai_fer', color: '#b0764f', absorbTicks: 20 },
  [NodeKind.GisementOr]:   { name: "Gisement d’or",     item: 'minerai_or',  color: '#d9b64a', absorbTicks: 30 },
  [NodeKind.EventMethane]: { name: 'Évent de méthane',  item: 'methane',     color: '#58d6c4', absorbTicks: 25 },
  [NodeKind.VeineIchor]:   { name: "Veine d’ichor",     item: 'ichor',       color: '#ff4fd8', absorbTicks: 90 },
  // fragments célestes de la Pluie de météores (temporaires, voir METEORES et sim/meteores.ts)
  [NodeKind.FragmentIchor]:    { name: 'Fragment céleste (ichor)',    item: 'ichor',    color: '#ff9ef0', absorbTicks: 60 },
  [NodeKind.FragmentNeurogel]: { name: 'Fragment céleste (neurogel)', item: 'neurogel', color: '#9cc4ff', absorbTicks: 40 },
  [NodeKind.FragmentOr]:       { name: 'Fragment céleste (or)',       item: 'or',       color: '#ffe27a', absorbTicks: 25 },
};

/** Distance (tuiles) au point de chute à partir de laquelle chaque nœud apparaît. */
export const NODE_MIN_DIST: Record<number, number> = {
  [NodeKind.Arbre]: 0, [NodeKind.GisementFer]: 14, [NodeKind.GisementOr]: 45,
  [NodeKind.EventMethane]: 70, [NodeKind.VeineIchor]: 100,
};

// ------------------------------------------------------------ faune
export const ANIMALS: Record<AnimalId, { name: string; biomasse: number; speed: number; color: string }> = {
  chevreuil: { name: 'Chevreuil', biomasse: 30, speed: 1.4, color: '#c8a070' },
  vache:     { name: 'Vache',     biomasse: 70, speed: 0.6, color: '#e8e2d6' },
};
/** Un animal à cette distance (tuiles) d'un segment relié ou du cerveau est happé. */
export const ANIMAL_GRAB_RANGE = 1.6;

// ------------------------------------------------------------ cerveau et tentacules
/**
 * Débit du cerveau (plafond de matériaux avalés par minute, par stade ; multiplié par Mods.intake que les
 * évolutions relèvent). NEUTRE (infini) : non mesuré au bot, voir PLAN.md pour les valeurs proposées.
 */
export const INTAKE_NEUTRAL = Infinity;

export const BRAIN = {
  hp: 2500,
  regenPerSec: 2,
  /** tics pour que le cerveau digère seul 1 minerai brut (lent : d'où les digesteurs). */
  digestTicks: 45,
  startStock: { biomasse: 80 } as Cost,
  /**
   * Métabolisme : biomasse brûlée par seconde pour rester en vie. À zéro c'est la
   * famine : le cerveau s'abîme. Tailler les branches mortes économise.
   */
  /**
   * Le cerveau puise un filet de biomasse dans le sol quand le stock est presque vide :
   * même rasé, on peut toujours relancer un premier tentacule.
   */
  forage: { perSec: 1.5, below: 200 },
  /**
   * Filet de secours (économie faible) : quand les arbres autour des nodules sont épuisés, le
   * revenu tombe près de 0 et le stock reste collé à zéro. Sous `below`, le cerveau puise `perSec`
   * de plus, de quoi relancer des branches vers de nouveaux bosquets.
   */
  rescue: { perSec: 2, below: 60 },
  upkeep: { perSegment: 0.002, perOrgan: 0.02, perCreature: 0.04, famineDamagePerSec: 5 },
  /**
   * Pourrissement des réserves : au-delà de `above` de biomasse en stock, on perd `rate` de
   * l'excédent par seconde. Chaque poche de réserve reliée relève le seuil de `perPoche`.
   * DÉSACTIVÉ (above infini) : mesuré à 3000, le bot ne conquiert plus la planète 1 (voir sim-04).
   */
  rot: { above: Infinity, rate: 0.004, perPoche: 1500 },
  /** le cerveau fouette ce qui approche au sol : laisse une chance au tout début. */
  lash: { range: 7, damage: 12, cooldown: 12 },
  /**
   * Le cerveau grandit avec les stades (index = stade, 0 inutilisé) : r = rayon en tuiles
   * (1 = 3x3), roots = nombre maximal de tentacules qui partent directement du cerveau,
   * hp = points de vie max, tapis = rayon du tapis autour du cerveau, lash = portée du fouet,
   * intake = débit du cerveau : matériaux par minute qu'il peut avaler (voir INTAKE_NEUTRAL).
   */
  sizes: [
    { r: 1, roots: 3,  hp: 2500,  tapis: 4,  lash: 7,    intake: INTAKE_NEUTRAL },
    { r: 1, roots: 3,  hp: 2500,  tapis: 4,  lash: 7,    intake: INTAKE_NEUTRAL },
    { r: 2, roots: 6,  hp: 4000,  tapis: 6,  lash: 8.5,  intake: INTAKE_NEUTRAL },
    { r: 3, roots: 10, hp: 6500,  tapis: 8,  lash: 9.5,  intake: INTAKE_NEUTRAL },
    { r: 4, roots: 16, hp: 10000, tapis: 10, lash: 10.5, intake: INTAKE_NEUTRAL },
  ],
};

export const TENTACLE = {
  cost: { biomasse: 2 } as Cost,      // par tuile
  growTicks: 6,                        // tics par tuile poussée
  hp: [0, 40, 80, 160],                // par grosseur 1..3
  /** tics pour qu'un paquet avance d'un segment, par grosseur 1..3. */
  moveTicks: [0, 8, 5, 3],
  /** nombre de paquets passés pour atteindre la grosseur 2 puis 3. */
  thicken: [0, 0, 60, 400],
  /**
   * Priorité aux matières rares : à une jonction, un paquet de minerai, méthane ou ichor passe avant la biomasse,
   * (la réserve des cases du tronc, gardeRare, est coupée).
   */
  priorite: true,
  /** une case vide de tronc n'absorbe pas quand un paquet rare attend juste derrière ; coupé : il affamait la biomasse au stade 3 (planète 5, stade 4 vers 70 min au lieu de 40) */
  gardeRare: false,
  /** rayon du tapis vivant autour d'un segment relié. */
  tapisRadius: 2,
  /** rayon du tapis autour du cerveau. */
  brainTapisRadius: 4,
  /** points de vie perdus par seconde par un segment coupé du cerveau. */
  witherPerSec: 1.5,
  /** longueur maximale d'un tracé en un seul geste. */
  maxPath: 60,
};

// ------------------------------------------------------------ organes
export interface OrganDef {
  name: string; desc: string; cost: Cost; hp: number; color: string;
  /** stade minimal du cerveau pour le faire pousser. */
  stage: number;
  /** 'ligne' : se pose SUR un segment. 'tapis' : se pose sur une tuile de tapis libre. */
  place: 'ligne' | 'tapis';
  buildTicks: number;
  /** défense */
  range?: number; damage?: number; cooldown?: number; splash?: number;
  /** ce qu'un tir consomme dans le stock du cerveau. Pas de stock = pas de tir. */
  ammo?: Cost;
  hitsGround?: boolean; hitsAir?: boolean;
  /** vrai si l'organe bloque le passage des humains au sol. */
  blocks?: boolean;
  /** couveuse */
  spawn?: CreatureId; spawnTicks?: number; spawnCost?: Cost; brood?: number;
  /** digesteur, glande : unités traitées par seconde au maximum (le joueur règle Organ.rate entre 0 et ce maximum). */
  maxRate?: number;
  /** spawner de tapis : rayon (tuiles) du tapis vivant qu'il étale autour de lui une fois poussé et relié. */
  tapisRadius?: number;
  /** mycélium : biomasse produite par seconde. */
  yield?: number;
  /** fouet automatique (dégâts, intervalle en tics) : frappe au sol dans tout le secteur. */
  lash?: { damage: number; cooldown: number };
  /** nodule : rayon du secteur (tuiles) et intervalle entre deux décisions (tics). */
  sector?: number; sectorTicks?: number;
  /** sim-07 : arme de siège, ne vise que les structures humaines (jamais les humains). */
  siege?: true;
  /** sim-06 : créatures que l'organe peut faire éclore (choix par la commande 'consigne', Organ.hatch). */
  spawns?: CreatureId[];
  /** méduse-sentinelle : le nid fait flotter une méduse (voir MEDUSE) qui ne touche que l'air. */
  sentinelle?: true;
  /** nid d'ouvrières : le nid entretient des ouvrières ailées (voir OUVRIERES) qui réparent, bâtissent et referment les coupures. */
  ouvrieres?: true;
  /** pont aérien : le ballon de l'organe porte une liane par-dessus un obstacle (voir PONT). */
  pont?: true;
  /** merveille : une seule vivante par planète, jamais refaite par un nid (voir ARBRE). */
  merveille?: true;
  /** ruche flottante : une fois mûre, elle s'élève et dérive où le joueur la mène (voir RUCHE). */
  ruchevol?: true;
  /** Vessie-sentinelle : ballon de gaz défensif qui flotte et crache des filaments sur les volants humains (voir VESSIE et vessie.ts). */
  vessie?: true;
  /** Arche volante : merveille unique, chantier au sol puis île de chair qui plane et sert d'ancre mobile (voir ARCHE et arche.ts). */
  arche?: true;
  /** Lance-ciel : organe antiaérien à longue portée, grappes d'épines en cloche (voir LANCECIEL et lanceCiel.ts). */
  lanceciel?: true;
  /** Abysse : se pose au bord d'un grand lac et couve le Kraken des lacs (voir KRAKEN et kraken.ts). Un seul par planète. */
  abysse?: true;
  /** Perchoir : branche creuse sous laquelle les noctules dorment le jour, à l'abri (voir NOCTULE et noctule.ts). */
  perchoir?: true;
  /** Fanal : lumière-leurre bioluminescente qui attire les humains la nuit (voir FANAL et fanal.ts). `cap` au plus par colonie. */
  fanal?: true;
}

/** Réserve de biomasse que le cocon royal laisse toujours au stock (en plus de BROOD_RESERVE) : il ne vide pas le cerveau. */
export const MEGA_RESERVE = 1000;

/** Un nodule ne lance pas de pousse qui ferait passer le stock de biomasse sous cette réserve. */
export const NODULE_RESERVE = 30;
/**
 * Un nodule reste économe : une pousse ne coûte jamais plus que cette part de la biomasse
 * au-dessus de la réserve (les petits sauts de NODULE_MIN_HOP ou moins passent toujours).
 * Le stock peut ainsi monter pour payer un stade au lieu de rester collé à la réserve.
 */
export const NODULE_SPEND_SHARE = 1 / 6;
export const NODULE_MIN_HOP = 16;
/**
 * Un nodule ne vise pas d'arbre de plus tant qu'il en a déjà autant d'enracinés dans son
 * secteur : inutile de payer des branches que la ligne ne peut pas écouler.
 */
export const NODULE_MAX_TREES = 5;
/**
 * Plafonds des nodules par matière : pas plus de NODULE_MAX_ORES gisements d'un même type
 * enracinés à la fois dans un secteur, et plus aucun gisement d'une matière dont le stock
 * (brut compris) dépasse NODULE_STOCK_CAP. Les arbres ne sont pas concernés par le second.
 */
export const NODULE_MAX_ORES = 2;
export const NODULE_STOCK_CAP = 1500;
/** Tics pendant lesquels un nodule ignore une cible qu'il n'a pas su atteindre. */
export const NODULE_RETRY_TICKS = 60 * TPS;
/** Tics entre deux rétractations de segment par nodule. */
export const NODULE_RETRACT_TICKS = TPS;

/**
 * Réglages de l'économie sim-04, DÉSACTIVÉS (valeurs neutres) : avec les valeurs mesurées
 * (myceliumHalf 6, myceliumGuard 6, BRAIN.rot.above 3000), le bot ne conquiert plus la planète 1.
 * myceliumHalf : le N-ième mycélium actif rend yield / (1 + (N - 1) / myceliumHalf) (voir myceliumYield) ;
 * myceliumGuard : un mycélium ne rend rien tant qu'un humain rôde à moins de cette distance (0 = jamais coupé).
 */
export const ECONOMY = { myceliumHalf: Infinity, myceliumGuard: 0 };
/**
 * FIN DE PARTIE : la MOBILISATION. Tant qu'une épargne est active (voir epargne.ts) et que le cerveau est au stade `stage` (Cortex),
 * toute la colonie travaille pour la cible, pour que les merveilles et les méga-bibittes (des dizaines de milliers de biomasse,
 * des milliers de matières rares) soient à la portée d'un joueur qui s'y consacre :
 *  - `fungus` : rendement des mycéliums multiplié (le champ de mycéliums devient le revenu qui paie la merveille) ;
 *  - `plantRate` : digesteurs et glandes travaillent ce nombre de fois plus vite (chitine et neurogel suivent enfin) ;
 *  - `jeune` : l'entretien du cerveau est multiplié par ceci (la colonie se serre la ceinture) ;
 *  - les nodules visent l'or, le méthane et le fer que la cible attend au-delà de NODULE_STOCK_CAP (voir besoinEpargne).
 * Sans épargne, ou avant le stade 4, rien ne change : une partie sans épargne est strictement identique à avant.
 */
export const MOBILISATION = { stage: 4, fungus: 1.5, plantRate: 2, jeune: 0.6 };
/** Biomasse perdue du stock quand les humains crèvent une poche de réserve. */
export const POCHE_SPILL = 150;
/**
 * Surrégime : le cerveau brûle `cost` de biomasse pour `ticks` tics d'activité forcée
 * (pousse, absorption, éclosions, régénération multipliées), puis récupère `recover` tics.
 */
export const OVERDRIVE = {
  cost: 600, stage: 2, ticks: 45 * TPS, recover: 90 * TPS,
  growth: 2, absorb: 1.5, brood: 2, regen: 3,
};

/** Deux mycéliums ne peuvent pas être posés à moins de cette distance (tuiles) l'un de l'autre. */
export const MYCELIUM_SPACING = 4;
/**
 * Couveuses et matrices ne font pas éclore si le stock de biomasse passerait sous cette réserve :
 * les éclosions en plein combat ne vident plus le stock qui paie les tirs des épines.
 */
export const BROOD_RESERVE = 250;
/** Un nid ne dépense pas (jonction, organe à refaire) si le stock de biomasse passerait sous cette réserve. */
export const NID_RESERVE = 120;
/** Points de vie rendus par seconde par un nid aux segments et organes blessés de son secteur. */
export const NID_REPAIR_PER_SEC = 4;
/** Longueur maximale (tuiles) du pont qu'un nid pousse pour rebrancher une branche coupée. */
export const NID_BRIDGE = 4;
/**
 * Cicatrisation : une branche coupée se rebranche toute seule par un court pont (au prix
 * normal d'une pousse) dès qu'aucun humain ne rôde autour de la plaie. Sur téléphone, le
 * joueur ne peut pas recoudre à la main des dizaines de coupes par assaut.
 * bridge : longueur maximale du pont ; guard : rayon (tuiles) sans humain exigé autour ;
 * reserve : biomasse laissée au stock ; perSec : plaies refermées au plus par seconde.
 */
export const HEALING = { bridge: 3, guard: 6, reserve: 40, perSec: 4 };
/** Nombre maximal de cicatrices gardées en mémoire (les plus anciennes sont oubliées). */
export const SCAR_MAX = 200;

// ------------------------------------------------------------ annulation (geste raté)
/**
 * Droit à l'erreur : pendant `windowTicks` après la pose, une pousse de tentacule peut être
 * annulée (commande annulerPousse, tout ce qui a été payé est rendu) et un organe retiré rend
 * 100 % de son coût au lieu de `removeShare`. Un segment encore jeune retiré rend son prix de pousse.
 * Rien n'est jamais rendu au-delà de ce qui a été payé.
 */
export const ANNULATION = { windowTicks: 20 * TPS, removeShare: 0.5 };

/**
 * Méduse-sentinelle : le nid (organe 'meduse') garde une méduse flottante. Elle dérive à `speed` tuiles par seconde vers
 * le volant humain le plus proche à moins de `guard` tuiles du nid (jamais au sol), puis revient s'y poser.
 * Ses filaments touchent tout volant à moins de `reach` tuiles, toutes les `strike` tics : `damage` points, ralentissement
 * (STING.slow) pendant `slow` tics et brûlure de `burn.dps` points par seconde pendant `burn.ticks` tics.
 * Elle encaisse le tir de ceux qui touchent l'air (humanHitsAir) à moins de `hitReach` tuiles, à `hitShare` de leur cadence.
 * Morte, son nid en refait une après `respawn` tics contre `rebirth` (la première est offerte, après `first` tics).
 */
export const MEDUSE = {
  guard: 9, hp: 260, speed: 0.9, reach: 2.2, strike: 15, damage: 7, slow: 60,
  burn: { dps: 4, ticks: 3 * TPS },
  hitReach: 5, hitShare: 0.5, hitEvery: 5,
  respawn: 25 * TPS, first: 4 * TPS, rebirth: { biomasse: 20 } as Cost,
  /** tics pendant lesquels les filaments restent éclairés après une touche (rendu). */
  zapTicks: 10,
};

/**
 * Ruche flottante : l'organe 'ruchevol' (greffé sur un tentacule) devient, une fois mûr, une ruche suspendue sous un ballon de chair.
 * Elle s'élève en `lift` tics, puis le joueur la mène d'un point à un autre (commande 'ruche') : elle dérive tout droit, en l'air, à
 * `speed` tuiles par seconde. Elle ne s'éloigne jamais de plus de `range` tuiles du tentacule ou de l'organe relié le plus proche
 * (un fil de soie l'y rattache). Là où elle flotte : toutes les `strike` tics elle lâche un dard sur l'humain au sol le plus proche
 * dans `reach` tuiles (`damage` points en zone de `splash` tuiles) ; elle repère les humains à moins de `sight` tuiles (pas de
 * brouillard dans le jeu : le rendu les marque) ; les frelons sans cible patrouillent autour d'elle. Les humains qui touchent l'air
 * l'abattent à `hitShare` de leur cadence dans `hitReach` tuiles : elle tombe alors, écrase `crash` points en zone de `crashR`
 * tuiles, et la souche au sol est perdue. `cap` ruches au plus. Elle pèse `upkeep` créatures dans l'entretien du cerveau.
 * `hautFait` : distance (tuiles) à franchir depuis sa souche pour « Ciel peuplé ».
 */
export const RUCHE = {
  cap: 2, range: 25, speed: 0.7, lift: 6 * TPS, hp: 520,
  strike: 36, reach: 5, damage: 9, splash: 1.3, sight: 14,
  hitReach: 6, hitShare: 0.5, hitEvery: 5,
  crash: 60, crashR: 1.8, upkeep: 2, hautFait: 20,
  /** tics pendant lesquels un dard reste visible (rendu) */
  dardTics: 14,
};

/**
 * Vessie-sentinelle : l'organe 'vessie' (greffé sur un tentacule) devient, une fois mûr, un ballon de gaz translucide qui flotte au-dessus
 * de la colonie. Elle s'élève en `lift` tics, puis le joueur la mène (commande 'vessie') comme la ruche flottante, à `speed` tuiles par
 * seconde et à `range` tuiles au plus d'un élément relié (un cordon la rattache à lui). Défense antiaérienne : toutes les `strike` tics,
 * elle crache des filaments collants sur les `targets` volants humains les plus proches à moins de `reach` tuiles : `damage` points chacun et
 * ralentissement (STING.slow) pendant `slow` tics ; elle ne touche jamais ce qui marche. Elle repère tous les humains à moins de `sight`
 * tuiles (le jeu n'a pas de brouillard : le rendu les marque). Ceux qui touchent l'air l'abattent à `hitShare` de leur cadence dans `hitReach`
 * tuiles : elle éclate alors, souffle `crash` points en zone de `crashR` tuiles au sol, et la souche est perdue. `cap` au plus, `upkeep`
 * créatures dans l'entretien du cerveau. `filTics` : durée d'affichage des filaments tendus (rendu).
 */
export const VESSIE = {
  cap: 3, range: 20, speed: 0.9, lift: 5 * TPS, hp: 380,
  strike: 28, reach: 10, damage: 11, targets: 2, slow: 3 * TPS, sight: 22,
  hitReach: 7, hitShare: 0.5, hitEvery: 5,
  crash: 25, crashR: 1.6, upkeep: 1,
  filTics: 16,
};

/**
 * Nid d'ouvrières : le nid (organe 'ouvrieres') entretient `count` petites ouvrières ailées, non combattantes. Dans `radius`
 * tuiles autour du nid, chacune choisit une tâche (selon son rang, pour se répartir) puis vole jusqu'à elle :
 *  - soin : un organe blessé (sous `healBelow` de sa vie) regagne `heal` PV par seconde, contre `healCost` de biomasse par PV ;
 *  - chantier : un organe en construction avance de `build` tics de plus par tic (il ne s'achève jamais d'un coup) ;
 *  - coupure : après `seal` tics de travail, un tentacule coupé est refermé par une pousse de reconnexion de `bridge` tuiles au plus,
 *    payée au prix normal d'un tentacule, si le segment existe encore et qu'aucun humain n'est à moins de `danger` tuiles.
 * Elles ne travaillent que si le stock de biomasse dépasse `reserve`, et rentrent au nid dès qu'un humain approche à moins
 * de `danger` tuiles d'elles ou de leur tâche. Elles encaissent le tir de ceux qui touchent l'air à moins de `hitReach` tuiles
 * (`hitShare` de leur cadence, toutes les `hitEvery` tics). Morte, une ouvrière est refaite après `respawn` tics contre `rebirth`
 * (la première couvée est offerte, après `first` tics). Vivantes, elles pèsent `upkeep` créature chacune dans l'entretien du cerveau.
 */
export const OUVRIERES = {
  count: 3, radius: 12, hp: 45, speed: 3.4, danger: 7,
  heal: 6, healBelow: 0.97, healCost: 0.04, reserve: 60,
  build: 1.5, seal: 4 * TPS, bridge: 6,
  hitReach: 5, hitShare: 0.5, hitEvery: 5,
  respawn: 20 * TPS, first: 3 * TPS, rebirth: { biomasse: 10 } as Cost,
  upkeep: 0.4, retryTicks: 15 * TPS,
};

/**
 * Pont aérien : l'organe (greffé sur un tentacule, au bord d'un obstacle) gonfle un ballon de chair qui porte une liane.
 * Le joueur désigne une tuile de sol libre sur l'autre rive, à `range` tuiles au plus (chemin en escalier, tuile par tuile) ;
 * après `fly` tics de vol, une liane aérienne de segments ordinaires (transport, tapis à l'arrivée) relie les deux rives.
 * Elle est fragile : `hp` points de vie par segment, jamais plus gros, et seuls les humains qui touchent l'air (tireurs, volants)
 * la prennent pour cible. Chaque tuile de liane créée se paie `perTile` au lancement (remboursé si le vol échoue).
 * Seul un obstacle (eau, roche non franchissable) justifie un pont : `range` borne un obstacle à la fois. Un pont en cours de vol
 * pèse `upkeep` créature dans l'entretien du cerveau (la liane, elle, compte comme des segments).
 */
export const PONT = {
  range: 12, fly: 6 * TPS, hp: 14, perTile: { biomasse: 3 } as Cost, upkeep: 0.5,
};

/**
 * Arbre-monde : la merveille de stade 4 (organe 'arbremonde', un seul vivant par planète, voir arbre.ts).
 *  - chantier : la vie de l'organe part de `start` de son maximum et monte jusqu'au plein pendant la pousse ;
 *  - assaut spécial : dès la pose, `delay` tics plus tard puis tous les `gap` tics, `groups` groupes d'humains (part du budget de
 *    `shares`, budget = base + perWave x numéro d'assaut + perAlerte x alerte) marchent droit sur l'arbre ; ils sortent d'un bastion
 *    (le plus proche), un homme tous les `every` tics ; tout humain à moins de `attire` tuiles de l'arbre le prend pour cible ;
 *  - aura (arbre achevé, relié) : à moins de `radius` tuiles, les organes regagnent `regen.organe` de leur vie max par seconde,
 *    les tentacules `regen.segment`, et l'entretien de ce qu'elle couvre baisse de `upkeepCut` ; l'arbre lui-même, `regen.arbre` ;
 *  - volée : toutes les `every` tics, si un humain est à moins de `reach` tuiles, `n` spores (durée `ttl`, au plus `cap` vivantes) ;
 *  - conquête : les dégâts des créatures et des bombardes contre les structures humaines sont multipliés par `siege`, la capture
 *    des sites par `capture` ;
 *  - choc (arbre abattu) : pendant `ticks` tics, entretien x `upkeep`, pousse x `growth`, éclosions x `hatch` ; au moment de la chute,
 *    les organes et tentacules de l'aura perdent `wound` de leur vie (jamais mortel) et le stock `stock` de sa biomasse.
 *    Un chantier abattu ne provoque qu'un demi-choc (durée réduite de moitié, ni blessure ni perte).
 */
export const ARBRE = {
  radius: 20,
  chantier: { start: 0.3 },
  assaut: {
    delay: 20 * TPS, gap: 45 * TPS, groups: 3, shares: [0.25, 0.35, 0.4], every: 14,
    budget: { base: 70, perWave: 3, perAlerte: 0.03 }, maxUnits: 120, dist: 60,
    mix: { soldat: 5, incinerateur: 2, sapeur: 2.5, artilleur: 1.5, marcheur: 2, drone: 1.5 } as Partial<Record<HumanId, number>>,
    titanEvery: 120,
  },
  attire: 24,
  regen: { organe: 0.012, segment: 0.02, arbre: 0.002 },
  upkeepCut: 0.4,
  volee: { every: 30 * TPS, n: 10, ttl: 28 * TPS, cap: 24, reach: 34, retry: 2 * TPS },
  siege: 1.3, capture: 1.6,
  choc: { ticks: 120 * TPS, wound: 0.3, stock: 0.1, upkeep: 1.5, growth: 0.6, hatch: 0.6 },
};

/**
 * Arche volante : la merveille de stade 4 qui plane (organe 'arche', une seule par planète, voir arche.ts).
 *  - chantier : au sol, sur le tapis, `buildTicks` de l'organe (3 minutes) ; achevé, l'organe disparaît et l'Arche s'élève en `lift` tics ;
 *  - déplacement : commande 'arche', en ligne droite à `speed` tuiles par seconde, sans limite de portée (lente) ;
 *  - ancre mobile : en l'air, l'Arche compte comme un second cerveau. Son noyau (`noyau` tuiles autour de sa tuile) est la source de
 *    tentacules (au plus `racines`), et un tapis vivant de `rayon` tuiles l'entoure : on y pose des organes comme ailleurs. Ces pousses
 *    sont reliées au réseau tant que leur racine reste à `rayon` tuiles de l'Arche ; leurs paquets traversent un cordon aérien vers le
 *    cerveau à `cordon` de la vitesse normale. Quand elle s'éloigne, elles restent, coupées (elles dépérissent comme toute branche coupée) ;
 *  - défense : toutes les `strike` tics, `darts` dards (`damage` points, zone `splash`) sur les humains au sol dans `reach` tuiles ;
 *    aura : les organes à moins de `soin.rayon` tuiles regagnent `soin.pct` de leur vie max par seconde ;
 *  - fragile : `hp` points de vie ; les humains qui touchent l'air (humanHitsAir) à moins de `hitReach` tuiles, à `hitShare` de leur cadence,
 *    toutes les `hitEvery` tics, l'abattent : elle s'écrase (`crash` points en zone de `crashR` tuiles) et la merveille est perdue.
 * `hautFait` : distance (tuiles) au cerveau d'un organe posé grâce à l'Arche pour « Arche des cieux ».
 */
export const ARCHE = {
  lift: 10 * TPS, speed: 0.45, hp: 7000,
  noyau: 1, rayon: 4, racines: 3, cordon: 0.3,
  strike: 30, reach: 9, darts: 3, damage: 16, splash: 1.3,
  soin: { rayon: 7, pct: 0.02, every: 15 },
  hitReach: 8, hitShare: 0.4, hitEvery: 5,
  crash: 500, crashR: 5.5, hautFait: 60,
  /** tics pendant lesquels un dard reste visible (rendu) */
  dardTics: 14,
};

export const ORGANS: Record<OrganId, OrganDef> = {
  nodule: {
    name: 'Nodule', desc: 'Mini-cerveau greffé sur un tentacule. Il envoie tout seul des tentacules vers les arbres et gisements de son secteur, rétracte les branches vides, et fouette ce qui entre dans son secteur.',
    cost: { biomasse: 40 }, hp: 150, color: '#ffb86b', stage: 1, place: 'ligne', buildTicks: 2 * TPS,
    sector: 7, sectorTicks: 45,
    lash: { damage: 7, cooldown: 20 },
  },
  mycelium: {
    name: 'Mycélium', desc: 'Champignon qui digère le sol sous le tapis vivant : un filet de biomasse en continu, à l’abri près du cerveau. Il lui faut de la place : pas deux côte à côte.',
    cost: { biomasse: 120 }, hp: 160, color: '#c9b8ff', stage: 2, place: 'tapis', buildTicks: 6 * TPS,
    yield: 0.5,
  },
  nid: {
    name: 'Nid de larves', desc: 'Ses larves entretiennent le secteur : elles rebranchent les branches coupées, soignent tentacules et organes, et refont pousser les organes détruits.',
    cost: { biomasse: 80, fer: 40 }, hp: 220, color: '#ffe08a', stage: 2, place: 'tapis', buildTicks: 4 * TPS,
    sector: 8, sectorTicks: 60,
  },
  epine: {
    name: 'Épine', desc: 'Crache des dards sur ce qui approche au sol. Consomme un peu de biomasse par tir.',
    cost: { biomasse: 25 }, hp: 120, color: '#e86a8f', stage: 1, place: 'tapis', buildTicks: 2 * TPS,
    range: 6, damage: 9, cooldown: 18, ammo: { biomasse: 0.15 }, hitsGround: true, hitsAir: false,
  },
  digesteur: {
    name: 'Digesteur', desc: 'Se pose sur le tapis vivant. Puise le minerai brut dans ton stock et le digère bien plus vite que le cerveau. Débit réglable.',
    cost: { biomasse: 40, fer: 10 }, hp: 150, color: '#d98a3a', stage: 2, place: 'tapis', buildTicks: 3 * TPS,
    maxRate: 2,
  },
  paroi: {
    name: 'Paroi osseuse', desc: 'Mur de fer et de cartilage. Bloque les humains au sol.',
    cost: { biomasse: 10, fer: 6 }, hp: 450, color: '#d8d2c4', stage: 2, place: 'tapis', buildTicks: 1 * TPS,
    blocks: true,
  },
  couveuse: {
    name: 'Couveuse', desc: 'Fait éclore des rampants qui partent seuls au combat. Chaque éclosion coûte de la biomasse.',
    cost: { biomasse: 80, fer: 30 }, hp: 250, color: '#b06ae8', stage: 3, place: 'tapis', buildTicks: 5 * TPS,
    spawn: 'rampant', spawnTicks: 12 * TPS, spawnCost: { biomasse: 18 }, brood: 4, spawns: ['rampant', 'cracheuse', 'veilleur'],
  },
  cracheur: {
    name: "Cracheur d’acide", desc: 'Projette une flaque acide qui ronge tout un groupe. Brûle du méthane.',
    cost: { biomasse: 60, chitine: 30, or: 15 }, hp: 200, color: '#b4e83a', stage: 3, place: 'tapis', buildTicks: 4 * TPS,
    range: 8, damage: 22, cooldown: 60, splash: 2, ammo: { methane: 0.5 }, hitsGround: true, hitsAir: false,
  },
  aiguillon: {
    name: 'Aiguillon', desc: 'Dard à longue portée contre tout ce qui vole.',
    cost: { biomasse: 50, fer: 30 }, hp: 140, color: '#6ad8e8', stage: 2, place: 'tapis', buildTicks: 3 * TPS,
    range: 9, damage: 14, cooldown: 12, ammo: { biomasse: 0.2 }, hitsGround: false, hitsAir: true,
  },
  meduse: {
    name: 'Méduse-sentinelle', desc: 'Un nid qui fait flotter une méduse au-dessus de lui. Elle dérive lentement vers le volant humain le plus proche (drone, barge, Croiseur) dans un rayon de 9 tuiles, puis revient. Ses filaments ralentissent et brûlent, mais elle ne touche jamais le sol. Si elle meurt, son nid en refait une après un délai ; le nid, lui, peut être détruit.',
    cost: { biomasse: 70, chitine: 35, or: 12 }, hp: 170, color: '#b98cff', stage: 3, place: 'tapis', buildTicks: 4 * TPS,
    sentinelle: true,
  },
  ouvrieres: {
    name: "Nid d’ouvrières", desc: "Un nid qui entretient trois ouvrières ailées, des abeilles-fourmis non combattantes. Dans un rayon de 12 tuiles, elles soignent les organes blessés (un peu de biomasse par point de vie), pressent la construction des organes en cours et referment les tentacules coupés, si les humains sont loin. Elles rentrent au nid dès qu’un humain approche, et les volants humains ou les tireurs antiaériens peuvent les abattre : le nid les refait contre un peu de biomasse.",
    cost: { biomasse: 90, chitine: 30 }, hp: 180, color: '#ffd45e', stage: 3, place: 'tapis', buildTicks: 4 * TPS,
    ouvrieres: true,
  },
  pont: {
    name: 'Pont aérien', desc: "Un ballon de chair translucide, greffé sur un tentacule au bord d’un obstacle (eau, crevasse, roche). Désigne une tuile de sol sur l’autre rive, à 12 tuiles au plus : après quelques secondes de vol, une liane aérienne relie les deux rives et transporte comme un tentacule. Elle est fragile : les volants humains et les tireurs antiaériens la coupent, et la partie au-delà de la coupure dépérit tant qu’on ne relance pas le ballon. Chaque tuile de liane coûte un peu de biomasse. Moins cher que les Racines noyées, mais un seul obstacle à la fois.",
    cost: { biomasse: 70, fer: 25 }, hp: 140, color: '#9fd8ff', stage: 2, place: 'ligne', buildTicks: 3 * TPS,
    pont: true,
  },
  glande: {
    name: 'Glande de synthèse', desc: 'Se pose sur le tapis vivant. Puise dans ton stock et fusionne, selon la recette choisie : fer + biomasse = chitine, ou or + méthane = neurogel. Débit réglable.',
    cost: { biomasse: 60, fer: 30 }, hp: 180, color: '#e8a0c8', stage: 2, place: 'tapis', buildTicks: 4 * TPS,
    maxRate: 1,
  },
  matrice: {
    name: 'Matrice', desc: 'Fait éclore des broyeurs, lourds et blindés, qui partent seuls au combat.',
    cost: { biomasse: 200, chitine: 60, or: 30 }, hp: 400, color: '#7b2cbf', stage: 3, place: 'tapis', buildTicks: 8 * TPS,
    spawn: 'broyeur', spawnTicks: 30 * TPS, spawnCost: { biomasse: 60, chitine: 6 }, brood: 2, spawns: ['broyeur'],
  },
  spawner: {
    name: 'Spawner de tapis', desc: "Glande qui étale le tapis vivant autour d’elle : la zone où bâtir s’étend sans pousser de tentacule. Il faut la poser sur un tapis existant ; un spawner peut en nourrir un autre, plus loin. Coupé du tapis, il s’éteint et son tapis recule.",
    cost: { biomasse: 90, fer: 25 }, hp: 140, color: '#7fd16a', stage: 2, place: 'tapis', buildTicks: 4 * TPS,
    tapisRadius: 4,
  },
  poche: {
    name: 'Poche de réserve', desc: 'Sac de chair où le cerveau entrepose sa biomasse : chaque poche reliée retarde le pourrissement des réserves. Crevée par les humains, elle répand une partie de ton stock.',
    cost: { biomasse: 150, fer: 20 }, hp: 300, color: '#9c6b3f', stage: 2, place: 'tapis', buildTicks: 4 * TPS,
  },
  vortex: {
    name: 'Vortex', desc: 'Se greffe sur un tentacule. Tout paquet qui y arrive est transporté instantanément au cerveau, contre un peu de méthane.',
    cost: { chitine: 80, neurogel: 60, ichor: 2 }, hp: 250, color: '#58d6c4', stage: 4, place: 'ligne', buildTicks: 6 * TPS,
    ammo: { methane: 0.05 },
  },
  lanceciel: {
    name: 'Lance-ciel', desc: "Tige osseuse orientable qui ne vise que ce qui vole, de très loin (bien plus loin que l’aiguillon) : son bulbe se contracte, puis une grappe d’épines monte en cloche et retombe sur la cible. Dégâts forts contre les volants, redoutable contre le Zeppelin-forteresse, nacelles d’abord. Ne touche jamais le sol.",
    cost: { biomasse: 60, chitine: 70, methane: 15 }, hp: 170, color: '#c4dd6c', stage: 3, place: 'tapis', buildTicks: 5 * TPS,
    range: 17, damage: 90, cooldown: 2 * TPS, ammo: { biomasse: 0.5 }, hitsGround: false, hitsAir: true, lanceciel: true,
  },
  // sim-07 : arme de siège
  bombarde: {
    name: 'Bombarde', desc: "Arme de siège : lance de lourdes boules d’acide sur les bastions et la forteresse, de plus loin que leurs canons. Elle ne vise jamais les humains : protège-la des sorties de la garnison. Brûle du méthane et un peu de biomasse à chaque tir.",
    cost: { biomasse: 120, chitine: 80, or: 60 }, hp: 220, color: '#c9a227', stage: 3, place: 'tapis', buildTicks: 6 * TPS,
    range: 13, damage: 70, cooldown: 3 * TPS, ammo: { methane: 1, biomasse: 2 }, siege: true,
  },
  // ailes : créatures volantes
  ruche: {
    name: 'Ruche ailée', desc: 'Fait éclore des libellules, des guêpes cracheuses, ou d’un coup une nuée de moucherons qui ralentissent les humains. Ils volent par-dessus parois, eau et rochers, mais les fusils les touchent.',
    cost: { biomasse: 220, chitine: 80, or: 25 }, hp: 280, color: '#e0c23a', stage: 3, place: 'tapis', buildTicks: 7 * TPS,
    spawn: 'libellule', spawnTicks: 10 * TPS, spawnCost: { biomasse: 30, chitine: 2 }, brood: 5, spawns: ['libellule', 'guepe', 'moucheron'],
  },
  // nuit : la Noctule, chauve-souris organique qui dort sous le perchoir le jour et chasse en essaim la nuit
  perchoir: {
    name: 'Perchoir', desc: 'Une branche creuse de chair, qui pend sur le tapis. Elle fait éclore des noctules, des chauves-souris organiques fragiles et rapides : le jour elles dorment suspendues sous la branche, inactives et à l’abri des tirs ; la nuit elles s’envolent en essaim, chassent les humains isolés ou sans lumière, et rentrent au perchoir à l’aube. Elles suivent les postures et les drapeaux de ralliement, mais seulement la nuit. Les projecteurs des bastions, les phares des camions, celui du Zeppelin et les fusées éclairantes des soldats les éblouissent et les font fuir.',
    cost: { biomasse: 140, chitine: 35 }, hp: 240, color: '#8a6fb8', stage: 2, place: 'tapis', buildTicks: 5 * TPS,
    spawn: 'noctule', spawnTicks: 16 * TPS, spawnCost: { biomasse: 40, chitine: 1 }, brood: 5, spawns: ['noctule'],
    perchoir: true,
  },
  // nuit : le Fanal, lumière-leurre qui détourne les humains vers un piège
  fanal: {
    name: 'Fanal', desc: 'Un bulbe bioluminescent, posé sur le tapis. Le jour il est pâle et inerte. La nuit il s’allume et attire les humains à moins de 9 tuiles : ils se détournent de leur cible pour venir le frapper, loin de tes organes fragiles et en plein dans tes épines et tes noctules (les noctules chassent mieux autour de lui). Solide mais pas éternel ; touché fort, il s’éteint 20 secondes pour se recharger, et n’attire plus personne. 2 au plus.',
    cost: { biomasse: 160, chitine: 50, methane: 12 }, hp: 420, color: '#9fe0a8', stage: 3, place: 'tapis', buildTicks: 6 * TPS,
    fanal: true,
  },
  // terriers : créatures qui passent sous terre ou qui explosent
  terrier: {
    name: 'Terrier', desc: 'Fait éclore des fouisseuses, qui creusent sous les obstacles et surgissent sur les artilleurs, ou des bombes vivantes qui explosent sur les groupes. La bombe met longtemps à éclore.',
    cost: { biomasse: 160, chitine: 50 }, hp: 320, color: '#a8702f', stage: 3, place: 'tapis', buildTicks: 6 * TPS,
    spawn: 'fouisseuse', spawnTicks: 14 * TPS, spawnCost: { biomasse: 34, chitine: 2 }, brood: 4, spawns: ['fouisseuse', 'bombe'],
  },
  // méga-bibittes : stade 4, éclosion très longue et très chère, une seule vivante de chaque
  cocon_royal: {
    name: 'Cocon royal', desc: 'Couve une méga-bibitte, une seule de chaque à la fois : Léviathan ailé, Béhémoth, Reine-mère, Reine des tempêtes ou Nuée-mère, et, après deux méga-bibittes différentes écloses, le Serpent céleste. Éclosion très lente et prix énorme (voir sa fiche et le Codex).',
    cost: { biomasse: 900, chitine: 300, or: 100 }, hp: 900, color: '#3fd6b8', stage: 4, place: 'tapis', buildTicks: 14 * TPS,
    spawn: 'leviathan', spawnTicks: 180 * TPS, spawnCost: { biomasse: 18000, chitine: 800, or: 500, methane: 700 }, brood: 3, spawns: ['leviathan', 'behemoth', 'reine', 'tempete', 'serpent', 'nueemere'],
  },
  // volants lourds (stade 4) : frelons de siège, et le Porte-nuée, porte-avions vivant
  aerodrome: {
    name: 'Aérodrome', desc: 'Fait éclore des frelons de siège, très durs contre les bastions et les structures, des libellules irisées (éclaireuses vives qui esquivent les tirs et marquent les humains), des scarabées-bombardiers (lourds, ils lâchent des bombes d’acide puis reviennent se recharger), ou couve le Porte-nuée : un porte-avions vivant énorme et lent, qui largue sans cesse des libellules gratuites. Un seul Porte-nuée à la fois, prix colossal (voir sa fiche et le Codex). Elle couve aussi la Méduse céleste, un soutien qui soigne et paralyse (trois au plus). Les lance-filets humains gênent les frelons, pas le Porte-nuée.',
    cost: { biomasse: 700, chitine: 260, or: 140 }, hp: 800, color: '#e8a23a', stage: 4, place: 'tapis', buildTicks: 12 * TPS,
    spawn: 'frelon', spawnTicks: 18 * TPS, spawnCost: { biomasse: 150, chitine: 10, methane: 6 }, brood: 8, spawns: ['frelon', 'irisee', 'scarabee', 'portenuee', 'meduseceleste'],
  },
  vessie: {
    name: 'Vessie-sentinelle', desc: "Un organe-ballon gonflé de gaz, relié au réseau par un cordon. Greffée sur un tentacule, elle pousse au sol puis, une fois mûre, s’élève et flotte au-dessus de la colonie : sélectionne-la, choisis « Déplacer » puis un point de la carte (20 tuiles au plus d’un tentacule ou d’un organe relié). Défense antiaérienne : elle crache des filaments collants sur les volants humains (drones, barges, Croiseur, Zeppelin) qui les ralentissent et les blessent, mais ne touche jamais ce qui marche. Elle repère aussi les humains dans un grand rayon. Moins de dégâts que le Lance-ciel, mais mobile et elle ralentit. Les tireurs antiaériens l’abattent : elle éclate. Trois au plus.",
    cost: { biomasse: 480, chitine: 180, methane: 60 }, hp: 380, color: '#8fe3d2', stage: 3, place: 'ligne', buildTicks: 9 * TPS,
    vessie: true,
  },
  ruchevol: {
    name: 'Ruche flottante', desc: "Une ruche vivante suspendue sous un ballon de chair translucide. Greffée sur un tentacule, elle pousse au sol puis, une fois mûre, s’élève et devient mobile : sélectionne-la, choisis « Déplacer » puis un point de la carte, et elle y dérive lentement par-dessus tout, reliée à la colonie par un fil de soie (25 tuiles au plus du tentacule ou de l’organe le plus proche). Là où elle flotte, elle lâche des dards sur les humains en dessous, repère ceux qui approchent, et sert de point de ralliement aux frelons de l’Aérodrome. Les tireurs antiaériens et les drones la visent : abattue, elle s’écrase. Deux au plus.",
    cost: { biomasse: 900, chitine: 320, or: 160 }, hp: 500, color: '#f0c85a', stage: 3, place: 'ligne', buildTicks: 14 * TPS,
    ruchevol: true,
  },
  // merveille (stade 4) : un chantier de plus de deux minutes, visible de loin, que les humains veulent abattre
  arbremonde: {
    name: 'Arbre-monde', desc: "La merveille de ta race : un arbre vivant colossal, unique par planète. Son chantier dure deux minutes et demie, pendant lesquelles il est fragile et visible de très loin : les humains viennent l’abattre en priorité. Achevé, il régénère organes et tentacules dans un rayon de 20 tuiles et en réduit l’entretien, lâche toutes les 30 secondes une volée de spores ailées gratuites contre les humains proches, et accélère la conquête des sites et des bastions. Abattu, il laisse une ruine et un choc qui affaiblit toute la colonie. Prix colossal.",
    cost: { biomasse: 45000, chitine: 2200, fer: 1200, or: 1300, methane: 1400, neurogel: 1100, ichor: 16 }, hp: 9000, color: '#c2457f', stage: 4, place: 'tapis', buildTicks: 150 * TPS,
    merveille: true,
  },
  // merveille volante (stade 4) : un chantier de trois minutes au sol, puis une île de chair qui plane et sert d'ancre mobile
  arche: {
    name: 'Arche volante', desc: "La seconde base de ta race : une île de chair suspendue sous des ailes membraneuses géantes, unique par planète. Son chantier dure trois minutes au sol, sur le tapis. Achevée, elle s’élève et dérive où tu la mènes (choisis « Déplacer » puis un point de la carte), lentement mais sans limite de portée. Là où elle plane, elle compte comme un point relié : tu fais pousser des tentacules et poses des organes à partir de la tuile qu’elle survole (4 tuiles autour), même loin de la colonie ; ces pousses sont reliées au cerveau par un cordon aérien (transport plus lent) tant qu’elle reste au-dessus, et se coupent quand elle s’éloigne. Elle lâche des dards sur les humains en dessous et soigne les organes proches. Les tireurs antiaériens, les balistes et les drones la visent : à zéro point de vie elle s’écrase et la merveille est perdue. Prix colossal.",
    cost: { biomasse: 64000, chitine: 3000, fer: 1500, or: 2000, methane: 2000, neurogel: 1800, ichor: 22 }, hp: 4500, color: '#d8a0c8', stage: 4, place: 'tapis', buildTicks: 180 * TPS,
    arche: true,
  },
  // méga aquatique (stade 4) : se pose au bord d'un grand lac, couve le Kraken des lacs
  abysse: {
    name: 'Abysse', desc: "Gouffre vivant qu’on creuse au bord d’un grand lac (au moins 90 tuiles d’eau reliées, à trois tuiles au plus de la rive) : il couve le Kraken des lacs, une méga aquatique qui nage d’un lac relié à l’autre et jaillit des rives pour saisir tout ce qui passe à portée de ses huit tentacules. Un seul par planète, couvaison de plusieurs minutes et prix colossal. Choisis le lac où l’envoyer depuis sa fiche.",
    cost: { biomasse: 32000, chitine: 1700, fer: 700, or: 1000, methane: 900, neurogel: 800, ichor: 12 }, hp: 3200, color: '#1f8fa8', stage: 4, place: 'tapis', buildTicks: 90 * TPS,
    spawn: 'kraken', spawnTicks: 420 * TPS, spawnCost: { biomasse: 62000, chitine: 2700, or: 1800, methane: 1700, neurogel: 1600, ichor: 24 }, brood: 3, spawns: ['kraken'],
    abysse: true,
  },
};
export const ORGAN_ORDER: OrganId[] = ['epine', 'nodule', 'digesteur', 'glande', 'paroi', 'couveuse', 'cracheur', 'aiguillon', 'nid', 'mycelium', 'spawner', 'matrice', 'vortex', 'poche', 'ruche', 'perchoir', 'fanal', 'terrier', 'cocon_royal', 'aerodrome', 'ruchevol', 'vessie', 'meduse', 'ouvrieres', 'pont', 'arbremonde', 'arche', 'abysse', 'lanceciel', 'bombarde'];

// ------------------------------------------------------------ créatures
/**
 * sim-06 : champs optionnels des créatures. ranged : tire à distance (garde `keep` tuiles entre elle et sa cible,
 * recule si un humain au sol est à moins de `flee`) ; hitsAir : touche aussi les volants ; hunter : vise d'abord les
 * humains dangereux (CREATURE_RULES.priority) et ne va pas aux sièges ; cost : prix d'une éclosion quand ce
 * n'est pas la créature par défaut de l'organe (sinon OrganDef.spawnCost) ; desc : une phrase pour le codex.
 */
export interface CreatureDef {
  name: string; hp: number; damage: number; cooldown: number; range: number; speed: number; color: string; aggro: number;
  desc?: string; ranged?: boolean; hitsAir?: boolean; keep?: number; flee?: number; hunter?: boolean; cost?: Cost;
  /** ailes : vole au-dessus de tout (parois, eau, rochers) ; seuls les humains à distance la touchent (voir humanHitsAir). */
  flying?: boolean;
  /** souffle de zone : rayon (tuiles) autour de la cible, touche tout ce qui est debout (sol et air). */
  splash?: number;
  /** multiplicateur de dégâts contre les avant-postes, bastions et la forteresse. */
  vsPost?: number;
  /** méga-bibitte : annoncée à l'éclosion, jamais en retard à une meute (elle part seule au siège), aura à l'écran. */
  mega?: boolean;
  /** nombre maximal de vivants de ce type à la fois (toutes couveuses confondues). */
  cap?: number;
  /** tics avant la prochaine éclosion de l'organe après celle-ci (absent : OrganDef.spawnTicks). */
  hatchTicks?: number;
  /** fouisseuse : creuse sous terre (invisible, intouchable) vers sa cible et surgit à son contact ; ambush : multiplicateur du premier coup. */
  burrower?: boolean; ambush?: number;
  /** bombe vivante : explose près d'un humain, détruite ; dégâts de zone au centre (la moitié au bord), rayon, tics de mèche, distance de déclenchement. */
  kamikaze?: { radius: number; damage: number; fuse: number; trigger: number };
  /** nuée : une éclosion libère de min à max créatures d'un coup (le prix couvre toute la nuée). */
  swarm?: { min: number; max: number };
  /** piqûre : chaque coup ralentit l'humain touché (part de vitesse perdue, durée en tics). */
  sting?: { slow: number; ticks: number };
  /** poids dans l'alerte des humains et l'entretien (absent : 1). Une nuée de moucherons pèse peu. */
  weight?: number;
  /** ponte : toutes les `every` tics, une créature `type` naît à ses pieds ; au plus `cap` pondues vivantes à la fois. */
  lays?: { type: CreatureId; every: number; cap: number; verb?: string; article?: string };
  /** multiplicateur de dégâts de mêlée contre les humains (absent : 1) : un frelon de siège frappe faiblement les soldats. */
  vsHuman?: number;
  /** Serpent céleste : vole en anneaux et plonge sur sa cible (voir SERPENT et serpent.ts). */
  serpent?: boolean;
  /** Kraken des lacs : nage sans quitter l'eau, tentacules qui saisissent depuis les rives (voir KRAKEN et kraken.ts). */
  kraken?: boolean;
  /** Reine des tempêtes : plane lentement, sa tempête la suit et foudroie (voir TEMPETE et tempete.ts). */
  tempete?: boolean;
  /** Nuée-mère : raie volante qui plane et largue des essaims, ventre ouvert (donc vulnérable) pendant ses largages (voir NUEEMERE et nueemere.ts). */
  nueemere?: boolean;
  /** esquive : chance (0 à 1) qu'un tir humain qui la vise la rate (tirage déterministe, voir ESCADRILLE). */
  dodge?: number;
  /** éclaireuse : repère les humains proches (ils sont marqués, voir ESCADRILLE.marque) et harcèle les tireurs isolés. */
  scout?: boolean;
  /** bombardier : vole jusqu'à sa cible, lâche une bombe d'acide en cloche, puis revient se recharger à son foyer (voir ESCADRILLE.bombe). */
  bombardier?: boolean;
  /** méduse céleste : dérive au-dessus de la colonie, soigne organes et créatures proches, paralyse brièvement les humains qu'elle frôle (voir MEDUSE_CEL). */
  celeste?: boolean;
  /** noctule : dort sous son perchoir le jour (à l'abri), chasse en essaim la nuit, éblouie par les projecteurs (voir NOCTULE et noctule.ts). */
  noctule?: boolean;
}
/** Poids d'une créature dans l'alerte et l'entretien (1 sauf mention contraire). */
export function creatureWeight(type: CreatureId): number { return CREATURES[type].weight ?? 1; }
/** Charge totale des créatures vivantes (somme des poids) : base de l'alerte des humains et de l'entretien. */
export function creatureLoad(state: { creatures: Map<number, { type: CreatureId }> }): number {
  let n = 0;
  for (const c of state.creatures.values()) n += creatureWeight(c.type);
  return n;
}
export const CREATURES: Record<CreatureId, CreatureDef> = {
  rampant: { name: 'Rampant', hp: 70,  damage: 9,  cooldown: 15, range: 1.2, speed: 2.4, color: '#c77dff', aggro: 60, cost: { biomasse: 18 },
    desc: 'Petit carnassier rapide qui se jette sur le premier humain venu.' },
  broyeur: { name: 'Broyeur', hp: 420, damage: 40, cooldown: 30, range: 1.5, speed: 1.3, color: '#7b2cbf', aggro: 60,
    desc: 'Bête lourde et blindée, faite pour encaisser et démolir.' },
  colosse: { name: 'Colosse', hp: 3200, damage: 120, cooldown: 36, range: 1.8, speed: 1.0, color: '#4a1a7a', aggro: 70,
    desc: 'Un géant né d’un cocon : il part aux sièges avec la meute.' },
  // sim-06 : rôles
  cracheuse: { name: 'Cracheuse', hp: 55, damage: 11, cooldown: 24, range: 6, speed: 1.9, color: '#9be85a', aggro: 60,
    ranged: true, hitsAir: true, keep: 5, flee: 2.5, cost: { biomasse: 26, methane: 2 },
    desc: 'Crache de l’acide à distance, même sur ce qui vole (drones, barges). Elle garde ses distances et recule devant les fantassins.' },
  veilleur: { name: 'Veilleur', hp: 110, damage: 14, cooldown: 18, range: 1.3, speed: 3.2, color: '#ff8fd0', aggro: 80,
    hunter: true, cost: { biomasse: 30, chitine: 1 },
    desc: 'Chasseur rapide : il traque d’abord les humains les plus dangereux pour ton réseau (artilleurs, sapeurs, éclaireurs, incinérateurs) et les convois. Il ne va pas aux sièges.' },
  // ailes : créatures volantes, elles passent au-dessus de tout et ne suivent aucun chemin
  libellule: { name: 'Libellule', hp: 48, damage: 7, cooldown: 11, range: 1.2, speed: 4.4, color: '#4fe0c8', aggro: 75, hitsAir: true, flying: true,
    cost: { biomasse: 30, chitine: 2 },
    desc: 'Insecte vif aux ailes de verre. Elle vole par-dessus parois, eau et rochers, et mord aussi bien au sol qu’en l’air. Fragile : les fusils des soldats la touchent.' },
  guepe: { name: 'Guêpe cracheuse', hp: 40, damage: 9, cooldown: 22, range: 5.5, speed: 3.4, color: '#f2d23a', aggro: 70, ranged: true, hitsAir: true, flying: true, keep: 4.5, flee: 2,
    cost: { biomasse: 44, chitine: 2, methane: 3 },
    desc: 'Guêpe qui crache de l’acide à distance, au sol comme en l’air. Elle vole par-dessus tout et recule devant les fantassins trop proches.' },
  // terriers : sous terre, ou kamikaze
  fouisseuse: { name: 'Fouisseuse', hp: 95, damage: 11, cooldown: 20, range: 1.2, speed: 2.6, color: '#b5803c', aggro: 60, hunter: true, burrower: true, ambush: 4,
    cost: { biomasse: 34, chitine: 2 },
    desc: 'Elle creuse sous les obstacles et les parois : invisible et intouchable tant qu’elle est sous terre, elle surgit au contact et frappe très fort du premier coup. Elle vise d’abord artilleurs, sapeurs, éclaireurs et incinérateurs, et ne va pas aux sièges.' },
  bombe: { name: 'Bombe vivante', hp: 70, damage: 0, cooldown: 30, range: 1, speed: 1.8, color: '#d8e04a', aggro: 60, hatchTicks: 22 * TPS,
    kamikaze: { radius: 2.8, damage: 120, fuse: 20, trigger: 1.5 },
    cost: { biomasse: 42, chitine: 3 },
    desc: 'Lente à éclore. Elle court vers le plus gros groupe d’humains, gonfle et clignote, puis explose : dégâts de zone, et elle est détruite. Le remède aux nuées de soldats. Les bastions encaissent aussi un peu.' },
  moucheron: { name: 'Moucheron', hp: 6, damage: 1, cooldown: 14, range: 0.9, speed: 3.8, color: '#c8d870', aggro: 55, hitsAir: true, flying: true,
    swarm: { min: 8, max: 12 }, sting: { slow: 0.4, ticks: 3 * TPS }, cap: 36, hatchTicks: 18 * TPS, weight: 0.15,
    cost: { biomasse: 26 },
    desc: 'Minuscule et fragile : une ruche en lâche de 8 à 12 d’un coup. Chaque piqûre est faible, mais l’humain piqué marche beaucoup plus lentement pendant quelques secondes. Ils servent aussi d’appât : les fusils les visent.' },
  // volants lourds : le frelon se paie en nombre, le Porte-nuée est la plus chère des méga-bibittes
  frelon: { name: 'Frelon de siège', hp: 320, damage: 34, cooldown: 30, range: 1.4, speed: 3.0, color: '#e8742a', aggro: 70, flying: true, hitsAir: false,
    vsPost: 3.5, vsHuman: 0.35, weight: 2,
    cost: { biomasse: 150, chitine: 10, methane: 6 },
    desc: 'Gros frelon cuirassé, fait pour percer les bastions et la forteresse : ses coups font trois fois et demie leurs dégâts sur les structures. Contre les soldats il frappe très faiblement et ne touche pas ce qui vole. Il vole par-dessus tout, mais les lance-filets le clouent au sol.' },
  // escadrille de l'Aérodrome : la libellule irisée (éclaireuse) et le scarabée-bombardier
  irisee: { name: 'Libellule irisée', hp: 34, damage: 4, cooldown: 9, range: 1.1, speed: 6.4, color: '#8fd0ff', aggro: 80, flying: true, hitsAir: true,
    dodge: 0.45, scout: true, vsPost: 0.4, weight: 0.5, cap: 10, hatchTicks: 7 * TPS,
    cost: { biomasse: 38, chitine: 2 },
    desc: 'Éclaireuse irisée à quatre ailes, la plus rapide de tes bibittes mais fragile : chaque tir qui la vise a près d’une chance sur deux de la rater. Elle harcèle de préférence les tireurs isolés ; ses morsures sont faibles. Elle repère les humains proches : marqués, ils subissent un peu plus de dégâts de toute ta meute pendant quelques secondes.' },
  scarabee: { name: 'Scarabée-bombardier', hp: 900, damage: 0, cooldown: 30, range: 4.5, speed: 1.5, color: '#4f9a3a', aggro: 60, flying: true, hitsAir: false,
    bombardier: true, weight: 4, cap: 4, hatchTicks: 30 * TPS,
    cost: { biomasse: 320, chitine: 80, methane: 60 },
    desc: 'Gros scarabée cuirassé qui ouvre ses élytres pour voler. Il vole jusqu’à un bastion ou un groupe d’humains et lâche une bombe d’acide en cloche : une flaque qui ronge humains et bâtiments pendant quelques secondes. Puis il rentre se recharger à l’Aérodrome, sans défense. Les tireurs antiaériens et les lance-filets le visent en priorité.' },
  // soutien volant de l'Aérodrome : la Méduse céleste (soigne, paralyse)
  meduseceleste: { name: 'Méduse céleste', hp: 240, damage: 0, cooldown: 30, range: 1.5, speed: 0.7, color: '#7fe6d8', aggro: 30, flying: true, hitsAir: false,
    celeste: true, weight: 2, cap: 3, hatchTicks: 40 * TPS,
    cost: { biomasse: 420, chitine: 90, or: 40, methane: 30 },
    desc: 'Grande ombrelle translucide qui dérive lentement au-dessus de ta colonie, sans jamais attaquer. Toutes les quelques secondes elle soigne un peu les organes et les créatures proches, et ses filaments paralysent un court instant les humains à pied qu’elle frôle. Fragile : les tireurs la visent comme tout ce qui vole. Trois au plus à la fois.' },
  // nuit : la Noctule du Perchoir (dort le jour, chasse la nuit)
  noctule: { name: 'Noctule', hp: 40, damage: 9, cooldown: 18, range: 1.1, speed: 5.8, color: '#8a6fb8', aggro: 80, flying: true, hitsAir: false,
    noctule: true, vsPost: 0.3, weight: 0.6, cap: 10,
    cost: { biomasse: 40, chitine: 1 },
    desc: 'Chauve-souris organique aux ailes de membrane, fragile mais très rapide. Le jour elle dort suspendue sous son Perchoir, inactive et hors d’atteinte des tirs. La nuit elle s’envole en essaim et chasse les humains : elle frappe bien plus fort ceux qui sont isolés ou dans le noir, et ne s’en prend jamais aux structures. Elle suit les postures et le drapeau de ralliement, mais seulement la nuit, et rentre au Perchoir à l’aube. Les projecteurs des bastions et de la forteresse, les phares des camions, le projecteur du Zeppelin et les fusées éclairantes des soldats l’éblouissent : elle lâche sa proie et fuit la lumière. Dix au plus.' },
  // Arbre-monde : volée de spores gratuites, qui s'éteignent d'elles-mêmes (ARBRE.volee)
  spore: { name: 'Spore ailée', hp: 26, damage: 5, cooldown: 10, range: 1.1, speed: 5.4, color: '#ffd0f0', aggro: 30, hitsAir: true, flying: true, weight: 0,
    desc: "Petite graine ailée lâchée par l’Arbre-monde : gratuite, elle fonce sur les humains proches puis s’éteint au bout d’une trentaine de secondes. Fragile, mais la volée est nombreuse.",
  },
  // méga-bibittes : stade 4, très chères, une seule vivante de chaque type
  leviathan: { name: 'Léviathan ailé', hp: 36000, damage: 90, cooldown: 60, range: 8, speed: 0.7, color: '#2fc4a8', aggro: 70, ranged: true, hitsAir: true, flying: true,
    keep: 7, splash: 2.6, mega: true, cap: 1,
    cost: { biomasse: 18000, chitine: 800, or: 500, methane: 700 },
    desc: 'Méga-bibitte volante. Lente et énorme, elle souffle un nuage d’acide qui ronge tout un groupe, au sol comme en l’air. Une seule à la fois, et elle coûte une fortune.' },
  behemoth: { name: 'Béhémoth', hp: 28000, damage: 150, cooldown: 60, range: 2.6, speed: 0.9, color: '#6a1fa0', aggro: 70, mega: true, cap: 1, vsPost: 1.2, splash: 1.6,
    cost: { biomasse: 15000, chitine: 700, or: 400, methane: 400, ichor: 6 },
    desc: 'Méga-bibitte du sol, cuirassée comme une forteresse. Ses coups brisent bastions et forteresse. Une seule à la fois, et elle coûte une fortune.' },
  portenuee: { name: 'Porte-nuée', hp: 60000, damage: 45, cooldown: 60, range: 7, speed: 0.4, color: '#c8742a', aggro: 70, ranged: true, hitsAir: true, flying: true,
    keep: 6, splash: 1.8, mega: true, cap: 1, vsPost: 1.5, weight: 6,
    lays: { type: 'libellule', every: 4 * TPS, cap: 8, verb: 'largue', article: 'une' }, hatchTicks: 260 * TPS,
    cost: { biomasse: 28000, chitine: 1300, or: 800, methane: 900, neurogel: 700, ichor: 10 },
    desc: 'Méga-bibitte volante, porte-avions vivant. Presque immobile, énorme, avec des points de vie colossaux : elle largue une libellule gratuite toutes les 4 secondes, jusqu’à huit en vie, et crache de l’acide en zone. Le filet des lance-filets ne la retient pas. Une seule à la fois, et elle coûte une fortune.' },
  serpent: { name: 'Serpent céleste', hp: 100000, damage: 200, cooldown: 40 * TPS, range: 2, speed: 1.6, color: '#7a3fd0', aggro: 80, hitsAir: true, flying: true,
    mega: true, cap: 1, vsPost: 1.5, weight: 8, serpent: true, hatchTicks: 600 * TPS,
    cost: { biomasse: 85000, chitine: 3600, or: 2400, methane: 2700, neurogel: 2100, ichor: 30 },
    desc: 'La méga-bibitte ultime : un immense serpent volant, fait d’anneaux qui suivent sa tête et ondulent dans le ciel. Il plonge sur un bastion ou la forteresse, le traverse en ligne et écrase tout ce qui est sous son corps, puis remonte et se recharge longuement. Une seule barre de vie, mais son corps raccourcit quand elle baisse. Il se débloque après l’éclosion de deux méga-bibittes différentes. Un seul à la fois, prix colossal.' },
  kraken: { name: 'Kraken des lacs', hp: 70000, damage: 0, cooldown: 30, range: 6.5, speed: 2.2, color: '#14606e', aggro: 34,
    mega: true, cap: 1, vsPost: 1, weight: 7, kraken: true, hatchTicks: 420 * TPS,
    cost: { biomasse: 62000, chitine: 2700, or: 1800, methane: 1700, neurogel: 1600, ichor: 24 },
    desc: 'Méga aquatique : une masse sombre qui nage sous la surface d’un lac et de tous les lacs reliés au sien, sans jamais en sortir. Ses huit tentacules jaillissent des rives : tout humain, véhicule ou barge à six tuiles et demie de l’eau est saisi et entraîné sous la surface, et les bastions du bord sont fouettés. La nuit il remonte et frappe bien plus loin. Hors de portée des rives, il est inutile. Un seul à la fois, très cher.' },
  tempete: { name: 'Reine des tempêtes', hp: 72000, damage: 0, cooldown: 30, range: 6, speed: 0.6, color: '#3d4a9a', aggro: 75, hitsAir: true, flying: true,
    mega: true, cap: 1, vsPost: 1, weight: 7, tempete: true, hatchTicks: 480 * TPS,
    cost: { biomasse: 74000, chitine: 3150, or: 2100, methane: 2200, neurogel: 1850, ichor: 27 },
    desc: 'Méga-bibitte volante qui commande la météo : une immense bibitte sombre aux ailes parcourues d’éclairs, qui plane lentement. Une tempête la suit sur dix tuiles : la pluie et le vent ralentissent les humains, ses éclairs sautent d’une unité à l’autre, drones et barges tombent du ciel, et tes organes de défense pris dans la tempête tirent plus vite. Sur ton ordre, son Cyclone balaie une ligne, soulève les humains et les projette. Pendant la recharge du Cyclone, elle encaisse moins bien. Une seule à la fois, pour un prix colossal.' },
  nueemere: { name: 'Nuée-mère', hp: 120000, damage: 0, cooldown: 30, range: 12, speed: 0.5, color: '#2f8f9a', aggro: 75, hitsAir: true, flying: true,
    mega: true, cap: 1, vsPost: 1, weight: 9, nueemere: true, hatchTicks: 700 * TPS,
    cost: { biomasse: 110000, chitine: 4700, or: 3200, methane: 3500, neurogel: 2900, ichor: 40 },
    desc: 'Méga-bibitte volante, la plus chère du jeu : une immense raie organique, aux ailes ondulantes parcourues de lueurs, qui plane lentement au-dessus de la carte. Elle ne frappe pas elle-même : elle largue sans cesse, de son ventre, des essaims de libellules irisées (et de temps en temps un frelon de siège) sur les humains. Son dos est cuirassé, mais pendant ses largages son ventre est ouvert et elle encaisse bien plus de dégâts : c’est le moment de la frapper. Une seule à la fois.' },
  reine: { name: 'Reine-mère', hp: 24000, damage: 70, cooldown: 60, range: 2.4, speed: 0.5, color: '#d6a640', aggro: 70, mega: true, cap: 1, vsPost: 1,
    lays: { type: 'rampant', every: 5 * TPS, cap: 12 }, hatchTicks: 200 * TPS,
    cost: { biomasse: 17000, chitine: 750, or: 450, methane: 500, neurogel: 400 },
    desc: 'Méga-bibitte pondeuse. Très lente, énorme, elle marche avec la meute et pond un rampant toutes les 5 secondes, jusqu’à douze en vie. Ses propres coups sont faibles : sa force, c’est la couvée. Une seule à la fois, et elle coûte une fortune.' },
};

/**
 * Serpent céleste. `debloque` : nombre de méga-bibittes différentes à avoir fait éclore dans la partie (le compteur suit l'essaimage). `couvaison` : attente en plus
 * de celle du cocon avant son éclosion (tics). Corps : `anneaux` anneaux derrière la tête, espacés de `ecart` tuiles, chacun frappe
 * dans un rayon `rayon` ; il en garde au moins `minAnneaux` à l'écran quand sa vie baisse. Vol : cap qui ondule (`onde`, `ondeAmp`),
 * virage maximal `virage` (rad par tic), il ne vire plus à moins de `passe` tuiles de sa cible tant qu'il se recharge.
 * Plongeon : à `portee` tuiles au plus (et `mini` au moins), cap aligné à `aligne` radians près ; il file à `vitesse` tuiles par seconde
 * sur la cible puis `depassement` tuiles au-delà ; `degats` par anneau et par seconde ; recharge de `recharge` tics.
 */
export const SERPENT = {
  debloque: 2, couvaison: 420 * TPS,
  anneaux: 13, ecart: 1.05, rayon: 1.3, minAnneaux: 5,
  onde: 0.07, ondeAmp: 0.018, virage: 0.022, passe: 14,
  portee: 26, mini: 6, aligne: 0.5, depassement: 14, vitesse: 9, degats: 200, recharge: 40 * TPS,
};

/**
 * Kraken des lacs. Pose de l'Abysse : au moins `lacMin` tuiles d'eau reliées (8 voisins) à moins de `rayonPose` tuiles ; `couvaison` : attente en plus
 * avant le paiement de l'éclosion. Nage : `vision` tuiles pour repérer une proie, `replan` tics entre deux calculs de route, `bfsMax` tuiles d'eau
 * explorées au plus. Tentacules : `tentacules` en tout ; `portee` (jour, nuit) depuis le corps ; `simultanes` (jour, nuit) humains saisis à la fois ;
 * une prise dure `sort` tics (le tentacule jaillit) puis `tire` tics (il entraîne), la victime subit `noie` dégâts ; un tentacule libre attend
 * `repos` tics ; `fouet` : dégâts au bastion (par coup) et `fouetHumain` à un boss (non saisissable), tous les `fouetTous` tics.
 * Il reste hors de l'eau `emerge` tics après un geste (puis replonge, intouchable) ; sous l'eau il regagne `soin` de sa vie par seconde.
 * Nuit : au-dessus de `nuitSeuil` du cycle (voir teinteCycle). `hautFait` : humains entraînés sous l'eau.
 */
export const KRAKEN = {
  lacMin: 90, rayonPose: 3, couvaison: 360 * TPS,
  vision: 34, replan: 2 * TPS, bfsMax: 7000,
  tentacules: 8, portee: { jour: 6.5, nuit: 9.5 }, simultanes: { jour: 2, nuit: 4 },
  sort: 14, tire: 30, noie: 2200, repos: 24,
  fouet: 340, fouetHumain: 320, fouetTous: 32,
  emerge: 5 * TPS, soin: 0.004, nuitSeuil: 0.55,
  hautFait: 20,
};

/**
 * Escadrille de l'Aérodrome. Libellule irisée : `marque` repère les humains à moins de `rayon` tuiles toutes les `tous` tics
 * pour `ticks` tics (+`bonus` de dégâts de toute la meute contre eux) ; `harcele` : facteur de priorité (plus petit = préféré)
 * d'un tireur isolé, d'un tireur entouré, d'un autre humain isolé, entouré (`groupe` : rayon en tuiles qui compte comme « entouré »).
 * Scarabée : `bombe` tombe en `vol` tics sur la cible ; impact `degats` aux humains au sol dans `rayon` tuiles (la moitié au bord),
 * puis une flaque d'acide de `flaque.ticks` tics : `dps` par seconde aux humains au sol, multiplié par `vsPost` sur les bastions ;
 * le scarabée revient à son foyer et y met `recharge` tics à se recharger. `hautFait` : de chaque type à avoir en même temps.
 */
export const ESCADRILLE = {
  marque: { rayon: 9, tous: 15, ticks: 5 * TPS, bonus: 0.2 },
  harcele: { isoleTireur: 0.15, entoureTireur: 1.4, isole: 0.5, entoure: 2.5, groupe: 4, tireurPortee: 3 },
  bombe: { vol: Math.round(1.6 * TPS), hauteur: 3.2, rayon: 2.3, degats: 70, vsPost: 2.2, recharge: 12 * TPS, flaque: { ticks: 8 * TPS, dps: 16 }, max: 24 },
  hautFait: { frelon: 3, irisee: 3, scarabee: 2 },
};

/**
 * MÉDUSE CÉLESTE (soutien volant de l'Aérodrome). Elle dérive à `vitesse` tuiles par seconde : vers l'organe blessé le plus proche
 * (à `cherche` tuiles, revu tous les `revue` tics), sinon en flânant (`orbite` tuiles au plus) autour de son foyer, la cible changeant
 * tous les `flane` tics. Soin : toutes les `soinTous` tics, +`soinOrgane` de vie aux organes reliés et +`soinCreature` aux autres
 * créatures à moins de `soinRayon` tuiles. Filaments : toutes les `paraTous` tics, les humains à pied à moins de `paraRayon` tuiles
 * (ni boss, ni déjà saisis) sont paralysés `paraTics` tics (ils ne bougent ni ne tirent).
 */
export const MEDUSE_CEL = {
  vitesse: 0.7, cherche: 16, revue: 45, flane: 360, orbite: 8, orbiteMin: 3,
  soinTous: 4 * TPS, soinRayon: 5.5, soinOrgane: 24, soinCreature: 18,
  paraTous: 5 * TPS, paraRayon: 1.6, paraTics: Math.round(1.8 * TPS),
};

/**
 * NOCTULE (bibitte du Perchoir). La nuit tombe quand la force de la nuit (même courbe que l'affichage, voir kraken.ts) dépasse `nuitSeuil`
 * (le Bac à sable impose l'heure). Le jour elle rentre au perchoir (à moins de `perche` tuiles) et s'y endort : suspendue, elle n'est plus
 * touchable, ne sert pas de cible, et soigne `soin` de sa vie par seconde. La nuit elle se réveille et chasse comme les autres créatures
 * (postures, drapeaux), avec `aggro` étendu ; sans cible elle tournoie en essaim autour de son perchoir (`orbite` tuiles).
 * Chasse : x`isole` de dégâts sur un humain à pied sans autre humain à pied à moins de `rayonIsole` tuiles ; x`ombre` sur un humain hors de
 * toute lumière. Lumières humaines (la nuit seulement) : rayon éclairé autour d'un bastion (`bastion`), de la forteresse, d'un camion de
 * convoi (`camion`, phares) et du point éclairé par le projecteur du Zeppelin (`zeppelin`). Une noctule qui y entre est éblouie `ebloui`
 * tics : elle lâche sa proie, fuit la lumière à `fuite` fois sa vitesse et ne mord pas ; elle évite aussi les humains qui s'y tiennent.
 */
export const NOCTULE = {
  nuitSeuil: 0.35, perche: 0.9, soin: 0.04, orbite: 5.5, orbiteMin: 2.5,
  rayonIsole: 3.2, isole: 2, ombre: 1.35,
  lumiere: { bastion: 6.5, forteresse: 8.5, camion: 4.5, zeppelin: 5.7, phare: 5.7 },
  ebloui: Math.round(1.6 * TPS), fuite: 1.4,
};

/**
 * FANAL (organe de défense du stade 3, `cap` au plus). La nuit seulement (estNuit, éclipse comprise), un fanal achevé, relié et rechargé
 * s'allume : tout humain à `rayon` tuiles ou moins qui retrouve sa cible (toutes les RETARGET tics) la remplace par le fanal et vient le frapper.
 * Il est solide (voir ORGANS.fanal) mais finit par crever. Touché fort, c'est-à-dire privé de `seuil` de sa vie maximale en `fenetre` tics, il
 * s'éteint `calme` tics (recharge) : plus d'attraction, plus de lueur. Le jour il est inerte. Les noctules chassent mieux autour d'un fanal
 * allumé : x`noctule` de dégâts sur les humains à moins de `rayon` tuiles de lui, et sans proie elles veillent autour de lui
 * (jusqu'à `veille` tuiles de leur perchoir). `lueur` : rayon (tuiles) de la lumière ajoutée à l'éclairage de nuit.
 */
export const FANAL = { cap: 2, rayon: 9, calme: 20 * TPS, fenetre: 4 * TPS, seuil: 0.12, noctule: 1.3, veille: 22, lueur: 5.5 };

/**
 * FUSÉE ÉCLAIRANTE : contre-mesure humaine aux noctules (voir NOCTULE), tirée par les soldats et les lance-filets (HUMANS.fusee : les lance-filets seuls, rares et loin du
 * combat, en tiraient trop peu pour changer une nuit). À partir de la planète `planete`, la nuit
 * seulement, quand une créature volante éveillée passe à moins de `detect` tuiles de lui, il tire une fusée : elle monte `montee` tics
 * (de `haut` tuiles), éclate `decalage` tuiles plus loin vers la créature puis éclaire `rayon` tuiles pendant `eclat` tics en descendant
 * lentement (elle ne tombe que de `chute` de sa hauteur). Dans sa lumière les noctules sont éblouies (comme sous un projecteur) et les
 * humains ne sont plus « hors lumière ». Recharge de `recharge` tics par tireur, `max` fusées en l'air au plus (toute la planète).
 */
export const FUSEE = {
  planete: 2, detect: 12, montee: Math.round(0.9 * TPS), eclat: 8 * TPS, rayon: 6, haut: 5, chute: 0.45, decalage: 3,
  recharge: 28 * TPS, max: 3,
};

/**
 * ÉCLIPSE : événement céleste rare, au plus une par planète, à partir de la planète `planete`. Son moment est tiré du hachage de la
 * graine et du numéro de la planète (jamais du hasard libre) : en fin de journée du cycle de 8 minutes numéro `cycleMin` à `cycleMax`,
 * `avant` secondes avant le début du plein jour suivant, avec `jitter` secondes de dispersion. Annoncée `annonce` tics à l'avance, elle dure
 * `duree` tics pendant lesquels la lumière tombe comme la nuit : les noctules s'éveillent, les humains allument leurs lumières et les
 * lance-filets tirent leurs fusées. `fondu` : durée de la bascule visuelle (tics), `approche` : temps pendant lequel la lune mord déjà le
 * soleil avant le début, `profondeur` : force de nuit affichée au plus fort (0 à 1).
 */
export const ECLIPSE = {
  planete: 3,
  annonce: 30 * TPS, duree: 60 * TPS,
  cycleMin: 1, cycleMax: 3, avant: 33, jitter: 28,
  fondu: 6 * TPS, approche: 10 * TPS, profondeur: 0.85,
};

/**
 * LANCE-CIEL : une grappe de `epines` épines (OrganDef.damage pour la grappe entière) monte en cloche vers un volant et
 * retombe sur lui. Visée en deux temps : `charge` tics de bulbe qui se contracte (l'organe se tourne, la cible est choisie ici,
 * rechoisie au tir), puis le vol (`volBase` + `volParTuile` par tuile, en tics) pendant lequel la grappe suit sa cible.
 * Au toucher, tous les volants à moins de `rayon` tuiles du point d'impact reçoivent les dégâts.
 * Contre le Zeppelin : x`vsZepNacelle` tant qu'une nacelle vit (elles tombent d'abord), x`vsZepEnveloppe` ensuite.
 */
export const LANCECIEL = {
  epines: 5, charge: 9, volBase: 14, volParTuile: 1.6, hauteur: 3.6, rayon: 1.5, max: 96,
  vsZepNacelle: 2.6, vsZepEnveloppe: 2.0,
};

/**
 * Reine des tempêtes. `couvaison` : attente en plus de celle du cocon avant son éclosion (tics). `rayon` : rayon de la tempête qui la
 * suit (tuiles) ; les humains qui s'y trouvent marchent comme piqués par une nuée. Éclairs : un toutes les `ecart` tics sur un humain
 * de la tempête, `degats` au premier, puis `chaine` sauts au plus vers l'unité la plus proche à moins de `saut` tuiles, chaque saut
 * gardant `perte` des dégâts ; sans humain, l'éclair frappe un avant-poste de la tempête (`poste` : part des dégâts). `chute` : part
 * de leur vie maximale que drones et barges perdent par seconde dans la tempête. `cadence` : cadence de tir des organes de défense
 * du joueur dans la tempête (1,4 : 40 % de tirs en plus). Météo : `orage` multiplie les dégâts des éclairs pendant un orage global ;
 * en blizzard un humain foudroyé est gelé `gel.tics` tics (vitesse multipliée par `gel.vitesse`) ; sur le volcan l'éclair éclabousse
 * (`volcan.part` des dégâts dans `volcan.rayon` tuiles) et enflamme `volcan.feu` tics. Cyclone : jusqu'à `portee` tuiles pour la visée,
 * il parcourt `longueur` tuiles à `vitesse` tuiles par seconde ; dans `rayon` tuiles, `dps` dégâts par seconde, et les humains d'au
 * plus `leger` points de vie maximale sont soulevés puis projetés à `projection` tuiles (`choc` dégâts à la retombée, `sonne` tics
 * à terre) ; recharge de `recharge` tics pendant laquelle les dégâts qu'elle reçoit sont multipliés par `fragile`.
 * `resisteChasseur` : part des dégâts de foudre que subit un chasseur de colosses (0 : son harnais isolant la fait glisser, il tient et tire).
 * `hautFait` : humains à tuer par la foudre pour « Seigneur des orages ».
 */
export const TEMPETE = {
  couvaison: 300 * TPS, rayon: 10,
  eclair: { ecart: 48, degats: 260, chaine: 3, saut: 3.5, perte: 0.65, poste: 0.8 },
  chute: 0.14, cadence: 1.4, resisteChasseur: 0,
  orage: 2, gel: { tics: 4 * TPS, vitesse: 0.3 }, volcan: { rayon: 1.8, part: 0.5, feu: 3 * TPS },
  cyclone: { portee: 26, longueur: 20, vitesse: 6, rayon: 3, dps: 160, leger: 600, projection: 5, choc: 220, sonne: 2 * TPS, recharge: 75 * TPS, fragile: 1.5 },
  hautFait: 50,
};

/**
 * Nuée-mère. `couvaison` : attente en plus de celle du cocon avant son éclosion (tics). Elle plane vers les humains ; tant qu'un humain est
 * à moins de `vision` tuiles, son cycle avance : `calme` tics de croisière (dos cuirassé : elle ne subit que `carapace` des dégâts), puis
 * `largage` tics ventre ouvert (elle subit `fragile` fois les dégâts) pendant lesquels elle lâche, toutes les `ecart` tics, un essaim de
 * `essaim` libellules irisées (et un frelon de siège toutes les `frelonTous` salves) à `chute` tuiles autour d'elle. Au plus `cap` bibittes
 * larguées en vie à la fois. `hautFait` : bibittes larguées en tout.
 */
export const NUEEMERE = {
  couvaison: 520 * TPS, vision: 40,
  calme: 12 * TPS, largage: 7 * TPS, ecart: Math.round(1.4 * TPS), essaim: 4, frelonTous: 3, chute: 2.2, cap: 36,
  carapace: 0.75, fragile: 1.8, hautFait: 200,
};

/**
 * Seuils des hauts faits récents (drapeau de ralliement, marais toxique, méduse céleste, tempêtes, lance-ciel).
 * `ralliementDistance` : distance maximale (tuiles) entre le drapeau et la structure qui tombe ; `couveuses` : drapeaux de couveuse en même temps.
 */
export const HAUTS_FAITS_NEUFS = {
  ralliementDistance: 10, couveuses: 3, gaz: 50, soins: 5000, foudre: 300, lance: 25,
  /** noctules : humains tués (cumul), humains tués isolés et hors lumière, noctules écloses, noctules vivantes à l'aube d'une nuit sans perte */
  noctuleTues: 100, noctuleOmbre: 25, noctuleEclos: 20, nuitNoctules: 5,
  /** lance-filets abattus sous la lumière d'une fusée, volants abattus par les vessies-sentinelles */
  tireursEteints: 3, vessieAbattus: 15,
  /** fanal : humains tués à portée d'un fanal allumé */
  fanalTues: 40,
  /** éclipse : humains tombés pendant une éclipse ; caverne de cristal : humains tués par l'éclat d'une grappe ; brouilleurs abattus */
  eclipseTues: 25, cristalTues: 30, brouilleursAbattus: 10,
};

/** Seuils des hauts faits de base (biomasse, glandes, animaux, humains, assauts, rapidité, réseau, corps, créatures). */
export const HAUTS_FAITS_BASE = {
  biomasse: 10000, glandes: 20, animaux: 50, humains: 500, assautMoyen: 5, assautGrand: 10,
  /** stade Ganglion atteint avant ce nombre de minutes de jeu */
  ganglionMinutes: 15,
  segments: 1000, organes: 50, creatures: 30,
};

/** sim-06 : consignes des couveuses et matrices (Organ.posture ; absent = 'chasse'). */
export const POSTURE_ORDER: PostureId[] = ['chasse', 'garde', 'escorte', 'siege'];
export const POSTURES: Record<PostureId, { name: string; desc: string }> = {
  chasse: { name: 'Chasse', desc: 'Les créatures attaquent l’humain le plus proche, les avant-postes, partent aux sièges en meute, sinon attendent du côté de l’assaut.' },
  garde: { name: 'Garde', desc: 'Les créatures restent à moins de 14 tuiles de leur couveuse et attaquent tout ce qui y entre. Pour protéger un point précis.' },
  escorte: { name: 'Patrouille des lignes', desc: 'Sans ennemi en vue, les créatures courent vers le dernier tentacule attaqué et y combattent. La réponse aux coupeurs de lignes.' },
  siege: { name: 'Assaut', desc: 'Les créatures ignorent les humains au loin et marchent en meute sur le bastion ou la forteresse la plus proche.' },
};

/** Drapeau de ralliement : rayon (tuiles) autour du drapeau où les créatures en Chasse et en Assaut attaquent tout ce qui est hostile. */
export const RALLIEMENT = { radius: 8, name: 'Ralliement', /** tuiles au-delà du rayon où une proie peut encore détourner une créature ralliée */ poursuite: 12, /** distance de la créature sous laquelle une proie est attaquée où qu'elle soit */ contact: 14 };

/** sim-06 : règles des rôles, postures et du repli. */
export const CREATURE_RULES = {
  /** garde : rayon autour de la couveuse. */
  guardRadius: 14,
  /** escorte : durée de vie d'une alarme (tics). */
  alarmTicks: 20 * TPS,
  /** assaut : distance au-delà de laquelle un humain est ignoré. */
  siegeIgnore: 8,
  /** chasse : un humain à plus de `leash` tuiles du tapis vivant n'est pas poursuivi (sondé par pas de `leashStep`). */
  leash: 24, leashStep: 6,
  /** repli : sous `below` de sa vie, la créature rentre ; à moins de `homeDist` tuiles du foyer elle regagne `healPerSec` de sa vie max par seconde, et repart au-dessus de `above`. */
  retreat: { below: 0.3, above: 0.8, healPerSec: 0.04, homeDist: 3 },
  /**
   * veilleur : facteur de priorité (plus petit = préféré) appliqué au carré de la distance ; un humain d'un convoi
   * compte comme `convoy`, les types absents comptent 1. Filtré par HUMANS[id] !== undefined.
   */
  priority: { artilleur: 0.02, sapeur: 0.04, eclaireur: 0.08, incinerateur: 0.15 } as Partial<Record<HumanId, number>>,
  convoy: 0.1,
  /** fouisseuse : vitesse sous terre, en multiple de sa vitesse normale. */
  burrowSpeed: 1.15,
  /** fouisseuse : elle ne se met à creuser que si sa cible est à plus de cette distance (tuiles) de sa portée. */
  digFrom: 3,
  /** nuée : une ruche ne lâche une nouvelle nuée que si ses moucherons vivants sont au plus aussi nombreux que ça. */
  swarmRefill: 3,
};

// ------------------------------------------------------------ humains
export interface HumanDef {
  name: string; hp: number; damage: number; cooldown: number; range: number; speed: number;
  color: string; flying: boolean;
  /** coût dans le budget d'un assaut. */
  cost: number;
  /** numéro d'assaut à partir duquel ce type peut apparaître. */
  fromWave: number;
  /** multiplicateur de dégâts contre segments et organes (lance-flammes). */
  vsStructure: number;
  // sim-01 : champs des unités à tactique propre (tous optionnels)
  /** une phrase pour le codex. */
  desc?: string;
  /** tactique : éclaireur (coupe les lignes lointaines), sapeur (explose contre les organes), artilleur (pilonne les organes de loin), barge (débarque des soldats). */
  role?: 'brouilleur' | 'lanceflammes' | 'eclaireur' | 'sapeur' | 'artilleur' | 'barge' | 'dca' | 'renifleur' | 'harponneur' | 'mecha' | 'croiseur' | 'zeppelin' | 'rouleau' | 'gyrodyne' | 'moissonneuse' | 'phare' | 'pompe' | 'regie' | 'portique' | 'excavatrice' | 'camion';
  /** bac à sable : peut être posé à la main (les boss le sont toujours). */
  bac?: boolean;
  /** boss : rare, annoncé à l'avance, barre de vie en haut de l'écran, grosse récompense à sa chute. */
  boss?: boolean;
  /** rayon de recherche de cible (tuiles), 7 par défaut. */
  vision?: number;
  /** une créature plus près que ça l'empêche de tirer (artilleur). */
  minRange?: number;
  /** rayon des dégâts de zone (explosion du sapeur, obus de l'artilleur). */
  splash?: number;
  /** humains débarqués (barge). */
  carry?: { type: HumanId; n: number };
  /** riposte : multiplicateur des dégâts contre une créature volante (lance-filets). */
  vsAir?: number;
  /** riposte : tics pendant lesquels un coup au but cloue au sol une créature volante (hors méga-bibittes). */
  net?: number;
  /** riposte : rayon (tuiles) dans lequel les fouisseuses sous terre sont révélées (chien renifleur). */
  reveal?: number;
  /** riposte : multiplicateur des dégâts contre une méga-bibitte (chasseur de colosses). */
  vsMega?: number;
  /** riposte : multiplicateur des dégâts contre toute créature qui n'est pas une méga (faible, chasseur de colosses). */
  vsLight?: number;
  /** riposte : tics de ralentissement d'une méga touchée par le harpon, et part de vitesse retirée. */
  harpon?: { ticks: number; slow: number };
  /** contre-mesure aux noctules : tire une fusée éclairante la nuit quand un volant approche (voir FUSEE et sim/fusee.ts). */
  fusee?: boolean;
}
/** Vrai pour un boss (HUMANS[t].boss) : barre de vie, annonce, butin et haut fait. */
export function estBoss(t: HumanId): t is BossId { return HUMANS[t].boss === true; }
export const HUMANS: Record<HumanId, HumanDef> = {
  // BOSS : voir BOSS plus bas (calendrier, canon, bombardement, récompenses)
  mecha: {
    name: 'Mécha-goliath', hp: 24000, damage: 38, cooldown: 7, range: 3.4, speed: 0.46, color: '#2c4aa0', flying: false, cost: 0, fromWave: 10, vsStructure: 1.6,
    role: 'mecha', boss: true, vision: 17, splash: 2,
    desc: 'Boss : marcheur géant, lent comme une montagne. Son canon lourd détruit un organe par tir, de très loin. De près, son lance-flammes brûle tentacules et créatures. Le premier vient à l’assaut qui suit ton arrivée au stade 4 (au plus tard à l’assaut 30), puis il revient tous les 20 assauts à partir du 30e, annoncé à l’avance.',
  },
  rouleau: {
    name: 'Rouleau-forge', hp: 8500, damage: 0, cooldown: 30, range: 0, speed: 0.55, color: '#d98a2b', flying: false, cost: 0, fromWave: 5, vsStructure: 1,
    role: 'rouleau', boss: true, vision: 6,
    desc: 'Boss d’épreuve : engin de chantier géant, lent, qui ne tire pas mais écrase parois, tentacules, organes et créatures sous ses rouleaux. Pendant la chauffe il est blindé (cheminée noire) ; toutes les 17 s sa soupape s’ouvre : il s’arrête, siffle et une vapeur blanche s’échappe, alors il encaisse bien plus. Enseigne la défense en deux anneaux et la concentration du tir.',
  },
  gyrodyne: {
    name: 'Gyrodyne-faucheur', hp: 9000, damage: 0, cooldown: 30, range: 0, speed: 1.8, color: '#5b6b46', flying: true, cost: 0, fromWave: 8, vsStructure: 1,
    role: 'gyrodyne', boss: true,
    desc: 'Boss d’épreuve : hélicoptère d’attaque à deux rotors, le premier boss volant. Il vole vite et ne se pose jamais : il fauche en passes de mitraillage (ligne rouge au sol deux secondes avant) les tentacules, organes et créatures sous sa trajectoire, puis plane au-dessus du cerveau, puis s’éloigne hors de portée. Seule ta défense antiaérienne (aiguillons, lance-ciel, méduses, créatures volantes) peut l’atteindre. Sans elle, il finit par repartir de lui-même après avoir fait des dégâts. Répétition avant le Croiseur aérien.',
  },
  moissonneuse: {
    name: 'Moissonneuse-trancheuse', hp: 19000, damage: 0, cooldown: 30, range: 0, speed: 1.4, color: '#d9801c', flying: false, cost: 0, fromWave: 11, vsStructure: 1,
    role: 'moissonneuse', boss: true, vision: 6,
    desc: 'Boss d’épreuve : moissonneuse-batteuse monstrueuse à scie circulaire orange. Elle choisit la branche la plus fragile de ton réseau (celle qui nourrit le plus d’organes sans second chemin), marche droit dessus, la tranche et en cherche une autre ; sa cible est marquée d’un trait rouge au sol. Elle ne s’en prend ni au cerveau ni aux organes : seulement aux tentacules, et sa scie surchauffe après quelques coupes. Enseigne à boucler son réseau et à défendre ses branches.',
  },
  phare: {
    name: 'Tour-phare', hp: 14000, damage: 0, cooldown: 30, range: 0, speed: 0.6, color: '#e6dca8', flying: false, cost: 0, fromWave: 6, vsStructure: 1,
    role: 'phare', boss: true, vision: 6,
    desc: 'Boss d’épreuve : tour roulante à grande lanterne, dont le faisceau balaie ta colonie. Ce qu’il éclaire est révélé et fragilisé (les organes encaissent davantage) et son canon-lampe y tire ; les humains de l’escorte frappent plus fort dans la lumière, et les noctules éblouies fuient. Contre-jeu : la nuit, un Fanal allumé détourne son faisceau et l’arrête ; toutes les 21 s la lanterne surchauffe, la lumière s’éteint et la lanterne s’expose : tire dessus. Tant qu’elle tient, la tour ne subit presque rien ; sans elle, plus de lumière du tout. Elle ne touche jamais au cerveau.',
  },
  pompe: {
    name: 'Pompe-vampire', hp: 16000, damage: 0, cooldown: 30, range: 0, speed: 0.6, color: '#7e8f4a', flying: false, cost: 0, fromWave: 10, vsStructure: 1,
    role: 'pompe', boss: true, vision: 6,
    desc: 'Boss d’épreuve : camion-citerne géant sur chenilles. Il roule jusqu’à 14 tuiles du cerveau, se plante dans le sol et aspire ton stock par des tuyaux : biomasse, fer et chitine coulent vers sa cuve de verre (jauge verte sous sa barre de vie), au plus un quart de ce que tu avais, jamais assez pour te laisser mourir de faim. Il ne tire pas. Abats-le avant que la cuve soit pleine pour récupérer une bonne part du liquide volé ; sinon il repart avec. Enseigne à dépenser ses réserves avant l’assaut et à tenir un revenu solide.',
  },
  regie: {
    name: 'Régie-antenne', hp: 10000, damage: 0, cooldown: 30, range: 0, speed: 0.55, color: '#5f7ea8', flying: false, cost: 0, fromWave: 4, vsStructure: 1,
    role: 'regie', boss: true, vision: 6,
    desc: 'Boss d’épreuve : semi-remorque de commandement hérissé de paraboles, sous une grande antenne. Antenne déployée, elle brouille les phéromones dans un large cercle autour d’elle (bien plus grand que celui d’un Brouilleur) : les créatures qui y entrent oublient le drapeau de ralliement et les postures, et ses humains y frappent plus fort, ordres coordonnés. Les défenses fixes ne sont jamais brouillées. Toutes les 21 s l’antenne se replie pour recharger : le brouillage cesse et la Régie s’expose. Contre-jeu : plante le drapeau de ralliement hors de la zone pour regrouper ta meute, puis lance-la dessus quand l’antenne se replie. Tant que l’antenne tient, la coque ne subit presque rien. Elle ne touche jamais au cerveau.',
  },
  portique: {
    name: 'Portique-largueur', hp: 18000, damage: 0, cooldown: 30, range: 0, speed: 0.5, color: '#3f8f96', flying: false, cost: 0, fromWave: 22, vsStructure: 1,
    role: 'portique', boss: true, vision: 6,
    desc: 'Boss d’épreuve : grue à portique géante sur quatre trains de roues, qui soulève des conteneurs d’escouades. Chargé, il roule blindé (conteneurs rouge, bleu et vert sous son pont) ; cinq secondes avant de les lâcher, des anneaux rouges marquent au sol, autour de ton cerveau, les points de largage : deux fronts d’abord, puis trois, puis quatre. Les conteneurs s’ouvrent d’un coup, chaque escouade part de son côté, puis le portique, vide, s’arrête et s’expose. Il ne tire pas et ne touche jamais au cerveau. Enseigne à tenir plusieurs fronts à la fois et à réagir vite : défenses sur tous les côtés, drapeau de ralliement déplacé sur le bon front, meute lancée sur lui quand il est vide.',
  },
  excavatrice: {
    name: 'Excavatrice-pilleuse', hp: 15000, damage: 0, cooldown: 30, range: 0, speed: 1.0, color: '#c9a227', flying: false, cost: 0, fromWave: 12, vsStructure: 1,
    role: 'excavatrice', boss: true, vision: 6,
    desc: 'Boss d’épreuve : excavatrice géante à roue-pelle, sur chenilles. Elle ne vient pas au cerveau : elle va de racine en racine, là où tes tentacules récoltent, en se rapprochant à chaque fois. Sa cible est encadrée au sol dès son arrivée. Roue baissée, elle creuse : les racines autour d’elle ne te livrent plus rien, leur récolte part dans sa benne (jauge sous sa barre de vie). Puis sa roue se bourre : elle s’arrête, flèche relevée, trappe ouverte, et encaisse bien plus. Elle ne tire pas et ne détruit rien. Abats-la : sa benne te rend tout. Enseigne à défendre sa récolte loin du cerveau.',
  },
  croiseur: {
    name: 'Croiseur aérien', hp: 22000, damage: 0, cooldown: 30, range: 0, speed: 0.55, color: '#4a5878', flying: true, cost: 0, fromWave: 15, vsStructure: 1,
    role: 'croiseur', boss: true,
    desc: 'Boss : énorme vaisseau qui plane au-dessus de tout. Il largue des soldats en route et bombarde une ligne entière. Seuls les aiguillons et les créatures qui touchent les volants l’atteignent. Il arrive à l’assaut 20 et tous les 20 assauts, et dès l’assaut 15 sur les planètes difficiles.',
  },
  zeppelin: {
    name: 'Zeppelin-forteresse', hp: 52000, damage: 0, cooldown: 30, range: 0, speed: 0.3, color: '#b8a77c', flying: true, cost: 0, fromWave: 24, vsStructure: 1,
    role: 'zeppelin', boss: true,
    desc: 'Boss : dirigeable-forteresse, lent comme un nuage et très résistant. Il se place au-dessus de ta colonie, déroule des tapis de bombes (ombres d\u2019alerte au sol), largue des parachutistes derrière tes défenses et balaie la nuit d\u2019un projecteur qui rend les organes éclairés plus fragiles. Ses nacelles-canons (2 à 4) se détruisent une à une et chacune retire une capacité ; tant qu\u2019il en reste, l\u2019enveloppe encaisse à peine. Seuls les tirs antiaériens et les créatures volantes l\u2019atteignent : construis un Aérodrome ou des organes antiaériens. Il vient dès la planète 4, à l\u2019assaut 24 puis tous les 20 assauts, entre deux Croiseurs.',
  },
  /** colosse des assauts de boss (tous les 10 assauts). */
  titan:        { name: 'Titan',        hp: 4500, damage: 50, cooldown: 40, range: 5.5, speed: 0.6, color: '#1f3fa8', flying: false, cost: 80, fromWave: 10, vsStructure: 1.5, desc: 'Colosse blindé qui mène les grands assauts : il abat un organe en quelques coups.' },
  soldat:       { name: 'Soldat',       hp: 35,  damage: 3,  cooldown: 15, range: 4,   speed: 1.5, color: '#5fb0ff', flying: false, cost: 1,  fromWave: 1,  vsStructure: 1, fusee: true, desc: 'Fantassin ordinaire : il marche vers le cerveau et tire sur ce qu’il croise. La nuit, il tire une fusée éclairante quand une créature volante approche.' },
  incinerateur: { name: 'Incinérateur', hp: 70,  damage: 6,  cooldown: 6,  range: 1.8, speed: 1.2, color: '#ff9a3c', flying: false, cost: 3,  fromWave: 3,  vsStructure: 1.5, desc: 'Lance-flammes à courte portée, redoutable contre tes tentacules et tes parois.' },
  drone:        { name: 'Drone',        hp: 40,  damage: 3,  cooldown: 10, range: 5,   speed: 2.6, color: '#9fe8ff', flying: true,  cost: 4,  fromWave: 7,  vsStructure: 1, desc: 'Machine volante : elle passe au-dessus des parois ; seules les défenses antiaériennes (aiguillon, lance-ciel, méduse-sentinelle, vessie-sentinelle) et les créatures qui touchent les volants l’atteignent.' },
  marcheur:     { name: 'Marcheur',     hp: 480, damage: 30, cooldown: 45, range: 5.5, speed: 0.8, color: '#3d6fd9', flying: false, cost: 12, fromWave: 8,  vsStructure: 1.5, desc: 'Machine de guerre lente et lourde, qui encaisse beaucoup et frappe fort.' },
  // sim-01 : unités à tactique propre
  eclaireur: {
    name: 'Éclaireur', hp: 22, damage: 2, cooldown: 12, range: 3, speed: 2.7, color: '#b8f0ff', flying: false, cost: 1, fromWave: 2, vsStructure: 2.5,
    role: 'eclaireur',
    desc: 'Coureur rapide qui file vers le bout de tes lignes les plus lointaines et les tranche une à une. Il ignore le cerveau, les organes et tes créatures.',
  },
  sapeur: {
    name: 'Sapeur', hp: 55, damage: 90, cooldown: 30, range: 1.2, speed: 1.9, color: '#ffd23c', flying: false, cost: 4, fromWave: 6, vsStructure: 1,
    role: 'sapeur', splash: 1.6,
    desc: 'Porte une charge. Au contact d’un organe, paroi d’abord, il explose et ravage tout autour. Abats-le avant qu’il n’arrive.',
  },
  artilleur: {
    name: 'Artilleur', hp: 60, damage: 28, cooldown: 100, range: 11, speed: 0.9, color: '#8a7dff', flying: false, cost: 9, fromWave: 11, vsStructure: 1,
    role: 'artilleur', vision: 13, minRange: 3, splash: 1.2,
    desc: 'Pilonne tes organes de défense de plus loin que leur portée. Une créature à son contact l’empêche de tirer.',
  },
  barge: {
    name: 'Barge de débarquement', hp: 320, damage: 0, cooldown: 30, range: 0, speed: 1.7, color: '#d0d8e8', flying: true, cost: 14, fromWave: 13, vsStructure: 1,
    role: 'barge', carry: { type: 'soldat', n: 6 },
    desc: 'Vole par-dessus tes parois et pose des soldats près du cerveau. Abattue en route, personne ne débarque ; trop abîmée, elle se pose où elle peut avec moins d’hommes.',
  },
  // riposte aux armes du joueur : ils n'apparaissent que si ces armes existent (voir RIPOSTE)
  lancefilets: {
    name: 'Lance-filets', hp: 45, damage: 2, cooldown: 18, range: 6, speed: 1.3, color: '#5fe3a8', flying: false, cost: 3, fromWave: 5, vsStructure: 0.5,
    role: 'dca', vsAir: 6, net: 2 * TPS, vision: 9, fusee: true,
    desc: 'Sert de DCA mobile : ses tirs sont très forts contre ce qui vole et ses filets clouent la créature au sol quelques secondes. Presque inoffensif contre le sol. Il arrive quand tes ailes se multiplient.',
  },
  renifleur: {
    name: 'Renifleur', hp: 30, damage: 4, cooldown: 12, range: 1.3, speed: 2.8, color: '#e8c89a', flying: false, cost: 2, fromWave: 4, vsStructure: 1,
    role: 'renifleur', reveal: 7,
    desc: 'Chien dressé à flairer les fouisseuses : toute créature sous terre à moins de 7 tuiles est révélée, donc visible et touchable. Fragile. Il arrive quand tes terriers se multiplient.',
  },
  chasseur: {
    name: 'Chasseur de colosses', hp: 170, damage: 6, cooldown: 60, range: 8, speed: 0.7, color: '#d98a3a', flying: false, cost: 8, fromWave: 6, vsStructure: 0.3,
    role: 'harponneur', vision: 14, vsMega: 5, vsLight: 0.25, harpon: { ticks: 4 * TPS, slow: 0.5 },
    desc: 'Chasseur à pied, lent, armé d’un lance-harpon : ses tirs font cinq fois plus de dégâts aux méga-bibittes et son câble les ralentit de moitié quatre secondes. Presque inoffensif contre tout le reste. Il arrive quand tu alignes des colosses.',
  },
  // contre les grosses masses de créatures : cône de flammes au sol, voir LANCEFLAMMES et sim/lanceFlammes.ts
  lanceflammes: {
    name: 'Lance-flammes', hp: 85, damage: 5, cooldown: 8, range: 2.8, speed: 0.75, color: '#ff7a2a', flying: false, cost: 7, fromWave: 14, vsStructure: 0.6,
    role: 'lanceflammes', vision: 8, splash: 2.2,
    desc: 'Fantassin lourd en combinaison ignifugée, lent, à courte portée. Son cône de flammes brûle toutes les créatures au sol devant lui et enflamme le terrain un instant. Il ne touche pas les volants. Fragile si on l’atteint, son réservoir dorsal explose à sa mort et blesse tout autour, humains compris. Il vient à partir de la planète 3, plus nombreux quand tes créatures sont groupées.',
  },
  // brouillage de phéromones : plus de drapeau ni de posture autour de lui, voir BROUILLEUR et sim/brouilleur.ts
  brouilleur: {
    name: 'Brouilleur', hp: 38, damage: 0, cooldown: 30, range: 0, speed: 0.9, color: '#e6d36a', flying: false, cost: 6, fromWave: 18, vsStructure: 0,
    role: 'brouilleur', vision: 8, bac: true,
    desc: 'Technicien à antenne, sans arme et très fragile. Il reste en retrait derrière les autres humains et diffuse un brouillage de phéromones sur 7 tuiles : tes créatures prises dedans ignorent le drapeau de ralliement et leurs consignes de posture, et se contentent d’attaquer l’humain le plus proche ; les couveuses ne les guident plus vers leur drapeau. Il vient à partir de la planète 5, plus souvent quand tu poses beaucoup de drapeaux. Abats-le et tout redevient normal.',
  },
  // convoi de ravitaillement : jamais tiré dans un assaut (voir CONVOI et sim/convoi.ts)
  camion: {
    name: 'Camion blindé', hp: 260, damage: 0, cooldown: 30, range: 0, speed: 2.3, color: '#7d93b4', flying: false, cost: 0, fromWave: 99, vsStructure: 0,
    role: 'camion',
    desc: 'Camion de ravitaillement à blindage lourd, qui roule en convoi d’un bastion à l’autre. Il ne tire pas : une escorte de soldats le suit. Détruit, il lâche or, chitine, méthane et parfois du neurogel.',
  },
};

/**
 * Riposte : les humains s'adaptent aux armes du joueur. Le poids de tirage d'un lance-filets croît avec la charge
 * volante vivante (somme des poids des créatures qui volent, un méga compte `mega`), celui d'un chien renifleur avec le
 * nombre de fouisseuses ; nul tant que le joueur n'a ni l'une ni l'autre. perUnit : poids par unité de charge ; max : plafond.
 */
export const RIPOSTE = {
  dca: { perUnit: 0.4, max: 3, mega: 4 },
  renifleur: { perUnit: 0.8, max: 2.5 },
  /** chien renifleur : tics entre deux sondages, et durée de la révélation (plus longue que l'écart). */
  revealEvery: 5, revealTicks: 8,
  /**
   * chasseur de colosses : poids de tirage par méga-bibitte vivante, plus `arbre` si un Arbre-monde achevé est debout, plafonné à
   * `max` ; nombre maximal par assaut : `capBase` par méga (et `capArbre` de plus avec l'arbre), jamais plus de `cap`. Nul sans méga.
   */
  chasseur: { perMega: 1.2, arbre: 1.0, max: 3.5, capPerMega: 2, capArbre: 2, cap: 6 },
};

/**
 * Baliste lourde : dès que le joueur a une méga-bibitte vivante, chaque bastion et la forteresse gagnent (une fois, pour de bon)
 * une baliste. Elle tire rarement mais très fort sur la méga la plus proche, de plus loin que le canon du bastion.
 * check : tics entre deux vérifications ; range : portée (tuiles) ; damage : dégâts par trait (avant représailles) ; cooldown : tics entre deux traits.
 */
export const BALISTE = { check: 3 * TPS, range: 22, damage: 500, cooldown: 12 * TPS, first: 5 * TPS };

/**
 * BOSS humains. Mécha-goliath : le premier à l'assaut qui suit l'arrivée au stade 4 (jamais à l'assaut 10, ordinaire), puis aux assauts 30, 50...
 * (un assaut de boss sur deux ; escorte au budget majoré de BOSS.mecha.budget) ; Croiseur aérien : assauts 20, 40...
 * et, dès la planète croiseurPlanet, aussi aux assauts 15, 35, 55... Un boss s'ajoute à la file hors budget et
 * remplace un titan de l'escorte. Chacun a une récompense versée à sa chute.
 */
export const BOSS = {
  /** période des assauts de boss (la même que celle des titans). */
  every: 10,
  /** multiplicateur du budget des assauts multiples de 10 (Croiseur) : moins que le double d'avant, pour ne pas écraser la colonie. */
  budgetDizaine: 1.25,
  croiseurPlanet: 3,
  /** planète à partir de laquelle le Zeppelin vient (jamais sur les planètes 1 à 3), à l'assaut zeppelinAssaut puis tous les zeppelinPeriode assauts (24, 44, 64...). Le 24 tombe vers 95 à 100 min en partie normale (le Portique 22 arrive vers 90 min) ; il est à deux assauts du Portique et à six du Mécha 30. */
  zeppelinPlanet: 4,
  zeppelinAssaut: 24, zeppelinPeriode: 20,
  /** séjour maximal (tics) avant repli : bien plus long que celui d'un humain ordinaire. */
  stayTicks: 700 * TPS,
  mecha: {
    /** multiplicateur du budget de l'assaut du Mécha-goliath (était 2 : l'assaut 12 écrasait la biomasse avant l'arrivée du boss). */
    budget: 1.2,
    /** canon lourd : portée (tuiles), tics entre deux tirs, premier tir après l'arrivée. */
    cannonRange: 17, cannonEvery: 6 * TPS, cannonFirst: 4 * TPS,
    /** le canon préfère les organes de défense : leur distance compte pour cette part. */
    cannonPrefer: 0.45,
    /** lance-flammes : dégâts de zone aux créatures au sol autour du boss, en part de ses dégâts. */
    flameCreature: 1.0,
    /** un pas retentit tous les stepEvery tics de marche. */
    stepEvery: 26,
  },
  croiseur: {
    /** se fige à cette distance (tuiles) du bord du cerveau pour bombarder. */
    holdDist: 7,
    /** largage : tics entre deux largages, soldats par largage (dont des incinérateurs dès l'assaut mixFromWave), nombre maximal de largages. */
    dropEvery: 14 * TPS, dropN: 5, dropMax: 6, mixFromWave: 25, mix: 2,
    /** bombardement d'une ligne : tics entre deux passes, bombes par passe, écart entre bombes (tuiles), tics entre bombes, rayon et dégâts de chaque bombe. */
    bombEvery: 16 * TPS, bombs: 9, bombGap: 1.5, bombTics: 4, bombRadius: 1.5, bombDamage: 85, bombCreature: 60,
    /** premières bombes après l'arrivée. */
    bombFirst: 8 * TPS,
  },
  /**
   * Zeppelin-forteresse. Il vole très lentement jusqu'au-dessus du cerveau puis dérive en cercle autour de lui.
   * Capacités, une par type de nacelle ou presque : bombes (tapis de bombes en ligne, ombres d'alerte), parachutistes, projecteur, canons.
   * Les nacelles sont 2 (avant l'assaut 30), 3 (avant l'assaut 50), puis 4 ; chaque nacelle porte les capacités d'indice i modulo leur nombre.
   * Tant qu'une nacelle vit, l'enveloppe ne subit que `fuite` des dégâts reçus (le reste va aux nacelles, une par une dans l'ordre).
   */
  zeppelin: {
    /** assauts à partir desquels il a 3 puis 4 nacelles. */
    nacelles3: 30, nacelles4: 50,
    /** vie d'une nacelle, en part de la vie de l'enveloppe. */
    nacelleHp: 0.07,
    /** part des dégâts qui passe quand même à l'enveloppe tant qu'une nacelle vit. */
    fuite: 0.1,
    /** se met en orbite à cette distance (tuiles) du cerveau, tourne d'un tour en `tour` tics. */
    orbite: 5, tour: 240 * TPS,
    /** tapis de bombes : tics entre deux passes, bombes par ligne, écart (tuiles), tics entre bombes, tics d'alerte avant la première, rayon et dégâts. */
    bombEvery: 20 * TPS, bombs: 14, bombGap: 1.5, bombTics: 3, alert: 45, bombRadius: 1.7, bombDamage: 110, bombCreature: 70, bombFirst: 9 * TPS,
    /** parachutistes : tics entre deux largages, soldats par largage (dont des incinérateurs), nombre maximal, descente (tics), rayon d'atterrissage autour du cerveau. */
    dropEvery: 15 * TPS, dropN: 4, dropBurners: 1, dropMax: 8, descent: 3 * TPS, dropMin: 3, dropMax2: 8, dropFirst: 5 * TPS,
    /** projecteur : rayon éclairé (tuiles), vitesse du cône (tuiles par tic), tics entre deux changements de cible, durée de l'éclairage d'un organe, surcroît de dégâts qu'il subit. */
    spot: 4.5, spotSpeed: 0.1, spotEvery: 8 * TPS, litTicks: 5 * TPS, litMult: 1.6,
    /** canons des nacelles : tics entre deux tirs, portée (tuiles), dégâts à l'organe visé. */
    gunEvery: 4 * TPS, gunRange: 16, gunDamage: 70,
    /** chute : durée (tics), distance parcourue en diagonale (tuiles), débris de fer (nombre, rayon, quantité chacun). */
    fall: 8 * TPS, fallDist: 11, debris: 12, debrisR: 6, debrisAmount: 60,
    /** assaut forcé par le bot (--x-zeppelin) : 0 = aucun. */
    force: 0,
  },
  /**
   * Rouleau-forge (boss d'épreuve, au sol, sans arme à distance). Cycle de `chauffe + soupape` tics : pendant la chauffe il avance,
   * écrase et ne subit que `blinde` des dégâts ; pendant la soupape il s'arrête (plus d'écrasement) et subit `ouvert` fois les dégâts.
   * Écrasement : toutes les `ecrase` tics, `degats` aux organes et tentacules dans `rayon` tuiles, `creatures` aux créatures au sol, `cerveau` au cerveau au contact.
   */
  rouleau: {
    chauffe: 12 * TPS, soupape: 5 * TPS, blinde: 0.25, ouvert: 1.5,
    ecrase: 24, rayon: 1.5, degats: 16, creatures: 30, cerveau: 30,
    /** le cycle ne tourne que quand il est à moins de cette distance (tuiles) du cerveau : la soupape ne s'ouvre pas en route. */
    cycleDist: 26,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.7,
    /** planètes (1 et jusqu'à celle-ci) et assaut où il vient. */
    planeteMax: 2, assaut: 5,
    /** assaut forcé par le bot (--x-rouleau) : 0 = aucun. */
    force: 0,
  },
  /**
   * Gyrodyne-faucheur (boss d'épreuve volant, antiaérien doux). Il enchaîne : approche d'une ligne de mitraillage, alerte (ligne rouge, `alerte` tics),
   * passe (`longueur` tuiles à `passeV` tuiles par seconde, `degats` toutes les `tic` tics dans `rayon` tuiles : structures, `creatures` aux créatures
   * au sol, `cerveau` au cerveau), stationnaire au-dessus du cerveau (`stationne` tics, à portée des aiguillons), retrait hors de portée (`retrait` tics).
   * Sous `rage` de sa vie : fumigènes et cycle raccourci (`vite`). Il repart de lui-même après `tenue` tics passés à moins de `engage` tuiles du cerveau.
   */
  gyrodyne: {
    alerte: 2 * TPS, longueur: 14, passeV: 3.4, tic: 4, rayon: 1.0, degats: 12, creatures: 18, cerveau: 10,
    stationne: 6 * TPS, retrait: 5 * TPS, horsPortee: 15,
    rage: 0.3, vite: 0.7,
    /** blindage composite : il ne perd jamais plus de `plafond` de sa vie maximale par seconde (le surplus est dissipé), avec une réserve de `banque` secondes de ce flux pour les coups isolés (grappe de lance-ciel). Un combat dure donc au moins 1 / plafond secondes de tir. */
    plafond: 0.02, banque: 3,
    engage: 30, tenue: 150 * TPS,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.7,
    /** à partir de cette planète, et assaut où il vient. */
    planeteMin: 2, assaut: 8,
    /** assaut forcé par le bot (--x-gyrodyne) : 0 = aucun. */
    force: 0,
  },
  /**
   * Moissonneuse-trancheuse (boss d'épreuve, au sol, sans arme : elle ne coupe que des tentacules). Elle choisit la branche la plus fragile du réseau
   * (organes nourris sans second chemin, voir branchesFragiles, à plus de `distMin` tuiles du cerveau), marche droit dessus, la tranche (un segment par
   * `scie` tics à moins de `portee` tuiles), puis en cherche une autre. Garde-fous : au plus `coupesMinute` coupes par fenêtre de `fenetre` tics, et sa
   * scie surchauffe `surchauffe` tics après chaque série de `serie` coupes (immobile, elle subit alors `ouvert` fois les dégâts). La scie blesse aussi
   * les créatures au sol (`creatures` par passage, rayon `rayon`) et, si un mur lui barre la route, le tranche. Elle ne touche jamais au cerveau.
   * Après `tenue` tics passés à moins de `engage` tuiles du cerveau, elle repart d'elle-même, sans butin.
   */
  moissonneuse: {
    scie: 15, portee: 1.6, coupesMinute: 8, fenetre: 60 * TPS, serie: 3, surchauffe: 6 * TPS, ouvert: 1.5,
    rayon: 1.6, creatures: 14, distMin: 5, stuckTicks: 45, murs: 40, detour: 40 * TPS,
    engage: 30, tenue: 140 * TPS,
    /** blindage : elle ne perd jamais plus de `plafond` de sa vie maximale par seconde (le surplus est dissipé), avec une réserve de `banque` secondes de ce flux pour les coups isolés : un combat dure au moins 1 / plafond secondes. */
    plafond: 0.018, banque: 3,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.3,
    /** planète -> assaut où elle vient (les autres planètes : jamais ; le Croiseur tient l'assaut 15 dès la planète 3). */
    assauts: <Record<number, number>>{ 1: 11, 2: 13 },
    /** assaut forcé par le bot (--x-moissonneuse) : 0 = aucun. */
    force: 0,
  },
  /**
   * Tour-phare (boss d'épreuve, au sol, sans arme contre le cerveau). Son faisceau (tache de `rayon` tuiles, qui glisse de `vitesse` tuiles par tic vers un organe à
   * moins de `portee` tuiles, changé toutes les `change` tics) révèle et fragilise ce qu'il éclaire (les organes `lit` encaissent BOSS.zeppelin.litMult fois les
   * dégâts pendant `lit` tics) ; son canon-lampe tire `canon` dégâts toutes les `cadence` tics sur l'organe sous le faisceau, et les humains dans la lumière
   * infligent `bonus` fois leurs dégâts. Cycle (à moins de `cycleDist` tuiles du cerveau) : `balayage` tics faisceau allumé (la lanterne est sous sa lentille :
   * elle ne reçoit que `ferme` des coups), puis `extinction` tics lanterne surchauffée (faisceau éteint, lentille ouverte : elle reçoit `ouvert` fois les coups).
   * Tant que la lanterne (`lanterne` de la vie maximale) tient, la tour ne garde que `fuite` des dégâts. La nuit, un fanal allumé à moins de `leurre` tuiles
   * capte le faisceau et l'arrête à `arret` tuiles de lui (son canon ne lui fait que `fanal` de ses dégâts). Blindage (`plafond`, `banque`) et départ après
   * `tenue` tics à moins de `engage` tuiles du cerveau, comme les autres boss d'épreuve. Au-delà de `transitDist` tuiles du cerveau elle roule `transit` fois plus vite (route). Si un mur lui barre la route, le faisceau le brûle (`murs`).
   */
  phare: {
    balayage: 12 * TPS, extinction: 6 * TPS, cycleDist: 28, ferme: 0.6, ouvert: 1.6, fuite: 0.3, lanterne: 0.15, transit: 3, transitDist: 45,
    rayon: 4.5, vitesse: 0.1, portee: 14, change: 6 * TPS, lit: 5 * TPS,
    canon: 10, cadence: 40, bonus: 1.2, fanal: 0.3, leurre: 26, arret: 10, murs: 40,
    plafond: 0.013, banque: 3, engage: 30, tenue: 140 * TPS,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.25,
    /** à partir de cette planète, et assaut où elle vient (le Gyrodyne tient l'assaut 8 dès la planète 2 : jamais deux boss de suite). */
    planeteMin: 3, assaut: 6,
    /** assaut forcé par le bot (--x-phare) : 0 = aucun. */
    force: 0,
  },
  /**
   * Pompe-vampire (boss d'épreuve de l'économie, au sol, sans arme). Elle roule (vite en route : `transit` fois au-delà de `transitDist` tuiles du cerveau) jusqu'à
   * `plante` tuiles du cerveau et s'y plante (immobile). Elle aspire alors, une fois par seconde, `taux` de la réserve de départ de chaque matière de `matieres`
   * (la réserve est mesurée à la plantation) vers sa cuve, sans jamais dépasser `plafond` de cette réserve par matière ni `plafondAbs` unités, et sans jamais
   * laisser la biomasse sous `plancherBio` : elle ne cause donc jamais de famine fatale. Cuve pleine (ou après `aspire` tics), elle ferme ses vannes (`fermeture` tics) puis repart avec.
   * Détruite avant, elle rend `rendu` de ce que contient sa cuve. Blindage (`blindage` de sa vie maximale par seconde, réserve de `banque` secondes) : un combat
   * dure au moins 1 / blindage secondes de tir. Elle repart d'elle-même après `tenue` tics passés à moins de `engage` tuiles du cerveau, comme les autres boss d'épreuve.
   */
  pompe: {
    plante: 14, transit: 4, transitDist: 45,
    matieres: <ItemId[]>['biomasse', 'fer', 'chitine'], taux: 0.005, plafond: 0.25, plafondAbs: 2500, plancherBio: 120, rendu: 0.75, aspire: 80 * TPS, fermeture: 6 * TPS,
    murs: 40, blindage: 0.011, banque: 3, engage: 30, tenue: 150 * TPS,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.2,
    /** à partir de cette planète, et assaut où elle vient (l'assaut 10, jusqu'ici ordinaire ; le Mécha anticipé ne vient jamais à côté). */
    planeteMin: 4, assaut: 10,
    /** assaut forcé par le bot (--x-pompe) : 0 = aucun. */
    force: 0,
  },
  /**
   * Régie-antenne (boss d'épreuve du drapeau de ralliement et des postures, au sol, sans arme contre le cerveau). Elle roule (vite en route : `transit` fois au-delà de
   * `transitDist` tuiles du cerveau) jusqu'à `arret` tuiles du cerveau. Antenne déployée (`deploie` tics), elle brouille les phéromones dans `rayon` tuiles autour
   * d'elle (comme un Brouilleur, en bien plus grand : voir sim/brouilleur.ts) et coordonne l'escorte (les humains de la zone infligent `bonus` fois leurs dégâts).
   * À moins de `cycleDist` tuiles du cerveau, elle replie l'antenne `recharge` tics pour recharger : plus de brouillage, plus d'ordres, et elle s'arrête, exposée.
   * L'antenne (`antenne` de la vie maximale) est une nacelle : déployée, elle reçoit `1 - fuite` des coups (fois `ferme`) et la coque ne garde que `fuite` ; repliée, la coque
   * en garde `fuiteRepli` et l'antenne reçoit le reste fois `ouvert`. Antenne détruite : plus de brouillage, la coque encaisse tout. Blindage (`plafond` de sa vie maximale par
   * seconde, réserve de `banque` secondes) et départ après `tenue` tics à moins de `engage` tuiles du cerveau, comme les autres boss d'épreuve. Un mur lui barre la route : elle le ronge (`murs`).
   */
  regie: {
    rayon: 10, deploie: 14 * TPS, recharge: 7 * TPS, cycleDist: 28, bonus: 1.25,
    ferme: 0.8, ouvert: 1.6, fuite: 0.25, fuiteRepli: 0.7, antenne: 0.15,
    transit: 3, transitDist: 45, arret: 9, murs: 40,
    plafond: 0.015, banque: 3, engage: 30, tenue: 150 * TPS,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.25,
    /** à partir de cette planète, et assaut où elle vient (l'assaut 4 : voisin d'aucun autre boss du calendrier, loin du Mécha anticipé qui ne vient qu'après le 10). */
    planeteMin: 5, assaut: 4,
    /** assaut forcé par le bot (--x-regie) : 0 = aucun. */
    force: 0,
  },
  /**
   * Portique-largueur (boss d'épreuve des plusieurs fronts et de la réaction rapide, au sol, sans arme contre le cerveau). Il roule (vite en route : `transit` fois au-delà
   * de `transitDist` tuiles du cerveau) jusqu'à `arret` tuiles du cerveau. À moins de `cycleDist` tuiles, il alterne : CHARGÉ (`charge` tics, blindé : il ne garde que `blinde`
   * des dégâts, il avance) puis DÉCHARGÉ (`decharge` tics : il s'arrête, vide, et subit `ouvert` fois les dégâts). `marque` tics avant la fin de la charge, des anneaux rouges
   * annoncent au sol les points de largage (sur un cercle de `anneau` tuiles autour du cerveau) ; à la fin, une escouade (`soldats` soldats, `incinerateurs` incinérateurs,
   * et un marcheur dès le largage `marcheurDes`) débarque à chaque point. Nombre de fronts : `fronts` au premier largage, un de plus tous les `frontsPas` largages, au plus
   * `frontsMax`. Blindage (`plafond` de sa vie maximale par seconde, réserve de `banque` secondes), départ après `tenue` tics à moins de `engage` tuiles du cerveau. Un mur
   * lui barre la route : il le ronge (`murs`). Les escouades ne se posent jamais quand `foule` humains vivent déjà.
   */
  portique: {
    charge: 16 * TPS, decharge: 8 * TPS, marque: 5 * TPS, cycleDist: 32, anneau: 14,
    fronts: 2, frontsPas: 2, frontsMax: 4, soldats: 4, incinerateurs: 1, marcheurDes: 3,
    blinde: 0.35, ouvert: 1.5, transit: 3, transitDist: 45, arret: 12, murs: 40, foule: 200,
    plafond: 0.015, banque: 3, engage: 34, tenue: 150 * TPS,
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.2,
    /** à partir de cette planète, et assaut où il vient (le 22 : ni 21 ni 23 ne portent de boss, le Mécha anticipé l'évite). */
    planeteMin: 4, assaut: 22,
    /** assaut forcé par le bot (--x-portique) : 0 = aucun. */
    force: 0,
  },
  /**
   * Excavatrice-pilleuse (boss d'épreuve de la récolte sous pression, au sol, sans arme, qui ne vient jamais au cerveau). Elle roule (vite en route : `transit` fois au-delà de
   * `transitDist` tuiles du cerveau, en suivant le champ de distance jusqu'à `portee + approche` tuiles de lui : elle choisit sa première racine là) vers une racine qui
   * récolte (segment enraciné et relié), entre `proche` et `portee` tuiles du cerveau : la plus proche d'elle, jamais de l'autre côté du cerveau, puis à chaque
   * fois une racine au moins `pas` tuiles plus près du cerveau que la précédente (voir excavatrice.ts). À moins de `atteinte` tuiles de sa cible elle CREUSE `creuse` tics
   * (blindée : elle ne garde que `blinde` des dégâts) : les racines à moins de `rayon` tuiles (au plus `racines`) ne livrent plus rien, et tous les `godet` tics leur récolte
   * (au rythme naturel de chaque gisement) part dans sa benne, jusqu'à `benneMax` unités. Puis sa roue se BOURRE `bourrage` tics : arrêtée, elle subit `ouvert` fois les dégâts.
   * Sans racine à prendre, elle s'arrête à `arret` tuiles du cerveau et creuse à vide. Détruite, elle rend `rendu` de sa benne. Blindage (`plafond` de sa vie maximale par
   * seconde, réserve de `banque` secondes), départ après `tenue` tics de combat (à moins de `engage` tuiles du cerveau ou une fois plantée). Bloquée `stuckTicks` tics, elle
   * contourne par le champ de distance pendant `detour` tics au plus, puis change de racine. Un mur lui barre la route : elle le ronge (`murs`).
   */
  excavatrice: {
    creuse: 14 * TPS, bourrage: 6 * TPS, godet: TPS, rayon: 4.5, racines: 8, benneMax: 400, rendu: 1,
    proche: 12, portee: 60, approche: 10, pas: 8, atteinte: 1.6, arret: 16,
    blinde: 0.45, ouvert: 1.5, transit: 3, transitDist: 62, murs: 40, stuckTicks: 45, detour: 8 * TPS,
    plafond: 0.015, banque: 3, engage: 34, tenue: 150 * TPS,
    /** matières que la benne peut contenir, dans l'ordre de Human.cuve. */
    matieres: <ItemId[]>['biomasse', 'minerai_fer', 'minerai_or', 'methane', 'ichor'],
    /** assaut ordinaire d'escorte : part du budget normal. */
    escorte: 0.3,
    /** à partir de cette planète, et assaut où elle vient (le 12 : ni 11 ni 13 ne portent de boss, à deux assauts de la Pompe 10, trois avant le Croiseur 15 ; le Mécha anticipé l'évite). */
    planeteMin: 3, assaut: 12,
    /** assaut forcé par le bot (--x-excavatrice) : 0 = aucun. */
    force: 0,
  },
  /** récompense à la chute (ressources rares). */
  reward: <Record<BossId, Cost>>{
    excavatrice: { or: 300, chitine: 300, methane: 250, neurogel: 200, ichor: 20, adn: 3 } as Cost,
    portique: { or: 500, chitine: 450, methane: 350, neurogel: 350, ichor: 50, adn: 4 } as Cost,
    regie: { or: 400, chitine: 400, methane: 300, neurogel: 300, ichor: 40, adn: 3 } as Cost,
    pompe: { or: 300, chitine: 300, neurogel: 200, adn: 3 } as Cost,
    phare: { or: 250, chitine: 250, methane: 200, neurogel: 200, ichor: 20, adn: 3 } as Cost,
    moissonneuse: { or: 200, chitine: 200, methane: 150, neurogel: 100, adn: 2 } as Cost,
    gyrodyne: { or: 200, chitine: 250, methane: 200, neurogel: 150, adn: 2 } as Cost,
    rouleau: { or: 120, chitine: 120, neurogel: 60, adn: 2 } as Cost,
    mecha: { or: 400, chitine: 300, methane: 300, neurogel: 200, ichor: 40, adn: 3 } as Cost,
    croiseur: { or: 300, chitine: 400, methane: 400, neurogel: 300, ichor: 40, adn: 3 } as Cost,
    zeppelin: { or: 500, chitine: 500, methane: 500, neurogel: 400, ichor: 60, fer: 300, adn: 5 } as Cost,
  },
};

/**
 * Ailes : un humain touche une créature volante s'il tire à distance (portée d'au moins 3 tuiles),
 * sauf l'artilleur (obus lent, il ne vise que les organes). Ni l'incinérateur ni le sapeur ni la barge.
 */
export const AIR_MIN_RANGE = 3;
export function humanHitsAir(d: HumanDef): boolean {
  return d.range >= AIR_MIN_RANGE && d.role !== 'artilleur' && d.role !== 'mecha';
}

/**
 * Lance-flammes (humain) : arme anti-masse. `cone` : portée (tuiles) et demi-angle (radians) du cône, mesurés depuis le tireur
 * vers sa cible ; chaque salve (HumanDef.cooldown) fait `damage` (HumanDef) fois `creature` à toute créature AU SOL du cône (jamais
 * les volants), moins `bord` de ses dégâts au bout de la portée. `braise` : la salve enflamme le terrain au centre du cône
 * (rayon, durée en tics, dégâts par seconde aux créatures au sol, nombre maximal de braises, distance de fusion avec une braise voisine).
 * `reservoir` : à sa mort, explosion de rayon `rayon` ; dégâts aux créatures au sol, aux humains proches (lance-flammes voisins
 * compris : réaction en chaîne), et part de `structures` aux organes et segments. `planete` : planète à partir de laquelle il vient ;
 * `groupe` : cellule (tuiles) et seuil de la concentration de créatures au sol qui accroît son poids de tirage (`poids` par créature
 * au-delà du seuil, plafonné à `plafond`).
 */
export const LANCEFLAMMES = {
  cone: { portee: 3.6, demi: 0.5 },
  creature: 1.1, bord: 0.4,
  braise: { rayon: 1.1, ticks: 3 * TPS, dps: 7, max: 40, fusion: 0.9 },
  reservoir: { rayon: 2.4, creatures: 60, humains: 70, structures: 25 },
  planete: 3,
  groupe: { cellule: 8, seuil: 8, poids: 0.12, plafond: 3 },
  /** poids de tirage de base. */
  poids: 1.4,
};

/**
 * Brouilleur (humain) : antenne qui brouille les phéromones. Les créatures du joueur à moins de `rayon` tuiles de lui ignorent le drapeau
 * de ralliement (général ou de couveuse) et la posture de leur couveuse : elles reviennent à la Chasse simple. Fragile et sans arme, il
 * se tient au moins `retrait` tuiles derrière l'humain à pied le plus avancé (vers le cerveau). `planete` : planète à partir de laquelle
 * il vient ; poids de tirage : `poids` de base plus `parDrapeau` par drapeau posé (général ou de couveuse), plafonné à `plafond`.
 */
export const BROUILLEUR = {
  rayon: 7, retrait: 5, planete: 5,
  poids: 0.5, parDrapeau: 0.9, plafond: 3.2,
};

/** sim-01 : réglages des tactiques humaines. */
export const TACTICS = {
  /** éclaireur : un segment relié sur `sample` est examiné pour choisir la ligne à couper ; renonce après `stuckTicks` bloqué. */
  eclaireur: { sample: 16, stuckTicks: 3 * TPS },
  /** sapeur : dégâts de l'explosion aux créatures du rayon (le cerveau n'est pas touché). */
  sapeur: { creatureDamage: 25, fxTtl: 14 },
  /** artilleur : part des dégâts reçue autour de l'organe visé, vitesse de recul (tuiles/s) quand une créature est trop près. */
  artilleur: { splashFrac: 0.5, retreat: 0.5, fxTtl: 24 },
  /**
   * barge : se pose à `dropDist` tuiles du bord du cerveau ; sous `forcedFrac` de sa vie, atterrissage forcé avec
   * `forcedN` soldats ; à partir de l'assaut `mixFromWave`, `mix` des humains débarqués sont des incinérateurs.
   */
  barge: { dropDist: 9, forcedFrac: 0.35, forcedN: 3, mixFromWave: 20, mix: 2 },
};

/**
 * Biomasse rendue par un humain qui meurt SUR le tapis vivant, par point de coût
 * (soldat 1, incinérateur 3, drone 4, marcheur 12, titan 80) : bien se défendre nourrit.
 */
export const CORPSE_BIOMASS = 8;
/** ...ou à moins de cette distance (tuiles) du tapis : les tentacules vont chercher la dépouille. */
export const CORPSE_REACH = 4;

export const OUTPOST = {
  /** distance minimale au point de chute. */
  minDist: 90,
  hp: 900, hpPerLevel: 500,
  range: 9, damage: 12, cooldown: 20,
  /** un avant-poste envoie une patrouille à cet intervalle si l'infestation est à portée. */
  patrolTicks: 120 * TPS, patrolRange: 55,
  /** pas de patrouille avant cet assaut. */
  patrolFromWave: 3,
  /** butin versé au stock à la destruction. */
  loot: { fer: 60, or: 25 } as Cost,
};

// ------------------------------------------------------------ assauts
export const WAVES = {
  /**
   * Repli : un humain qui n'est pas mort au bout de ce temps quitte le champ de bataille.
   * Un assaut est une vague qui reflue, pas des rôdeurs qui rasent le réseau pendant des heures.
   */
  stayTicks: 150 * TPS, titanStayTicks: 300 * TPS,
  firstDelay: 180 * TPS,   // premier assaut après 3 min
  /** sim-08 : premier assaut à partir de la planète 2 (le joueur sait jouer). */
  firstDelayLater: 120 * TPS,
  calm: 110 * TPS,         // répit entre deux assauts
  spawnEvery: 12,          // tics entre deux apparitions pendant un assaut
  /** distance d'apparition au-delà du segment le plus éloigné dans la direction. */
  spawnMargin: 26,
  /** budget = base + parAssaut * numero + alerte * parAlerte */
  budgetBase: 4, budgetPerWave: 1.6, budgetPerAlerte: 0.05,
  rampStart: 0.6, rampPerWave: 0.10,
  /**
   * Étape 3 (ADN) : le nombre plutôt que la robustesse. Le budget se coupe en deux : `lourdPart` pour les unités lourdes
   * (coût `lourdCout` ou plus), le reste, multiplié par la « foule », pour les légers. foule = (1 + parAssaut n) x (1 + parPlanete (p-1))
   * x (1 + ADN.parRang x rangs). `vivantsMax` : plafond d'humains vivants (l'apparition attend) ; `finSecondes` : durée visée pour sortir toute la file.
   */
  foule: { lourdPart: 0.30, lourdCout: 8, parAssaut: 0.10, parPlanete: 0.20, vivantsMax: 240, finSecondes: 70, minEvery: 5,
    /** Planète 1 seulement, seconde moitié : à partir de l’assaut `depuis`, la foule des légers gagne `parAssaut` par assaut de plus (jusqu’à x`plafond`), et le répit qui suit est multiplié par `calm` (avant, rien ne change). */
    fin1: { depuis: 8, parAssaut: 0.30, plafond: 1.8, calm: 0.6 } },
  /** poids de l'alerte. */
  alerte: { perRooted: 1.2, treeFactor: 0.04, perOrgan: 1, perCreature: 1, perStage: 20, perEvolution: 4, perMinute: 2, perOutpostKilled: 15 },
  /** sim-02 : incidents surprise entre deux assauts. */
  incidents: {
    fromWave: 4, chance: 0.35,
    /** pas d'incident au-delà de ce nombre d'humains vivants. */
    maxHumans: 150,
    kinds: {
      commando: { fromWave: 4, weight: 4 },
      convoi: { fromWave: 6, weight: 6 },
      largage: { fromWave: 8, weight: 3 },
    } as Record<IncidentId, { fromWave: number; weight: number }>,
    /** commando : distance (tuiles) au-delà du bout de ligne, éclaireurs et soldats. */
    commando: { dist: 12, scouts: 3, soldiers: 2 },
    /** convoi : composition, butin total réparti sur les humains, durée de vie, distance d'arrivée. */
    convoi: { walkers: 1, soldiers: 6, loot: { fer: 120, or: 80, ichor: 6 } as Cost, ttl: 400 * TPS, arrive: 6 },
    /** largage : distances au cerveau, délai avant l'apparition, plafond de largués vivants, essais de recherche de tuile. */
    largage: { minDist: 25, maxDist: 45, delay: 20 * TPS, maxAlive: 3, tries: 30, hp: 600 },
  },
};

/**
 * Convoi de ravitaillement : événement humain occasionnel, en répit seulement. Un convoi (camions blindés et escorte)
 * traverse la carte entre deux sites (bastion ou forteresse) ou d'un bord de la carte vers un site, sur un tracé annoncé
 * `announce` tics à l'avance. Il ne cherche pas le combat ; arrivé, il renforce modérément le site visé. Chaque camion
 * détruit verse son butin ; un convoi entièrement détruit verse un bonus et donne le haut fait Pillard.
 */
export const CONVOI = {
  /** premier stade où des convois passent. */
  fromStage: 2,
  /** écart entre deux convois (tics) : tiré entre gapMin et gapMax après chaque annonce. */
  gapMin: 360 * TPS, gapMax: 540 * TPS,
  /** délai entre l'annonce et le départ. */
  announce: 20 * TPS,
  /** camions et soldats d'escorte (bornes incluses). */
  trucks: { min: 2, max: 4 }, escort: { min: 3, max: 5 },
  /** vitesse de tout le convoi (tuiles par seconde) : l'escorte suit les camions. */
  speed: 2.3,
  /** marge (tics) avant le prochain assaut : un convoi n'est annoncé que s'il a fini sa route avec cette avance. */
  margin: 10 * TPS,
  /** pas d'annonce au-delà de ce nombre d'humains vivants. */
  maxHumans: 120,
  /** distance (tuiles) à la destination à laquelle un membre est arrivé. */
  arrive: 4,
  /** tuiles perdues d'un point de passage au suivant avant de l'avoir atteint (le point est alors sauté). */
  reach: 1.6, jamTicks: 3 * TPS,
  /** durée de vie d'un membre : temps de route estimé multiplié par ceci, plus 30 s. */
  lifeMult: 2.5,
  /** renfort d'un site par camion arrivé, `max` camions au plus par site : part de sa vie rendue, part de vie max ajoutée, réserve de garnison. */
  renfort: { heal: 0.04, maxHp: 0.02, reserve: 2, max: 8 },
  /** butin de chaque camion détruit, et chance d'y trouver du neurogel en plus. */
  loot: { or: 30, chitine: 25, methane: 20, adn: 1 } as Cost,
  neurogel: { chance: 0.35, n: 12 },
  /** bonus d'un convoi entièrement détruit (tous les camions). */
  bonus: { or: 120, chitine: 60, neurogel: 25, adn: 3 } as Cost,
  /** les créatures en posture Chasse sans cible, à moins de rally tuiles d'un camion en route, le rejoignent. */
  rally: 70,
};

/**
 * Pluie de météores : événement rare qui crée une course au trésor. Annoncée `announce` tics avant, elle dure `duree` tics :
 * `n` météores tombent sur la carte (au moins un près de la colonie), chaque impact blesse en zone puis laisse un fragment
 * céleste, un gisement temporaire d'une matière rare, que les humains envoient une petite escouade ramasser.
 */
export const METEORES = {
  /** premier stade où la pluie peut tomber. */
  fromStage: 2,
  /** écart entre deux pluies (tics), tiré entre gapMin et gapMax (12 à 20 minutes). */
  gapMin: 720 * TPS, gapMax: 1200 * TPS,
  /** délai entre l'annonce et le premier impact. */
  announce: 20 * TPS,
  /** durée de la pluie (premier au dernier impact) et nombre de météores (bornes incluses). */
  duree: 30 * TPS, n: { min: 6, max: 10 },
  /** ombre qui grossit au sol avant l'impact, et durée de la chute visible (tics). */
  ombre: 2 * TPS, chute: Math.round(1.6 * TPS),
  /** impact proche de la colonie : distance au cerveau (tuiles) ; autres impacts : distance au cerveau. */
  proche: { min: 9, max: 20 }, loin: { min: 26, max: 80 },
  /** marge (tics) avant le prochain assaut : la pluie n'est annoncée que si elle a fini avec cette avance. */
  margin: 15 * TPS,
  /** souffle d'un impact : rayon (tuiles), dégâts au centre (part de la vie des organes et des postes, points de vie des tentacules et des humains), moitié à la lisière. */
  rayon: 3.4, organe: 0.45, poste: 0.12, segment: 90, humain: 140,
  /** durée de vie d'un fragment (tics). */
  vie: 180 * TPS,
  /** quantité de matière d'un fragment, par matière (tuile unique : un tentacule posé dessus l'absorbe). */
  quantite: { ichor: 12, neurogel: 36, or: 70 },
  /** poids du tirage de la matière : ichor, neurogel, or. */
  poids: [2, 3, 5] as readonly number[],
  /** escouade humaine : départ après ce délai (tics) depuis le site le plus proche, soldats par escouade, portée maximale, escouades en même temps, rayon de ramassage. */
  delaiEscouade: 30 * TPS, soldats: { min: 2, max: 3 }, portee: 110, maxEscouades: 2, ramassage: 1.4,
  /** vitesse de l'escouade (tuiles par seconde) et durée de vie : temps de marche estimé multiplié par ceci, plus 20 s. */
  vitesse: 2.2, lifeMult: 2.2,
  /** pas d'annonce au-delà de ce nombre d'humains vivants. */
  maxHumans: 120,
  /** haut fait Chasseur d'étoiles : fragments à relier. */
  hautFait: 5,
};

/**
 * sim-02 : doctrines d'assaut, tirées à l'annonce (voir waves.ts).
 * mix : multiplicateur des poids de tirage par type ; budget : multiplicateur du budget ;
 * spawnEvery : multiplicateur de l'écart entre deux apparitions (0.5 = deux fois plus rapproché).
 * Les types absents de mix gardent leur poids.
 */
export interface DoctrineDef {
  name: string; desc: string; conseil: string;
  fromWave: number; weight: number;
  mix: Partial<Record<HumanId, number>>;
  budget?: number; spawnEvery?: number;
}
export const DOCTRINE_ORDER: DoctrineId[] = ['standard', 'raid', 'incendie', 'aerien', 'blindes', 'siege', 'tenaille'];
export const DOCTRINES: Record<DoctrineId, DoctrineDef> = {
  standard: {
    name: 'Assaut frontal', desc: 'Un mélange ordinaire de toutes les unités, par une seule porte.',
    conseil: 'Tiens ta ligne : rien de spécial à prévoir.', fromWave: 1, weight: 11, mix: {},
  },
  raid: {
    name: 'Raid d’éclaireurs', desc: 'Beaucoup de petites unités rapides qui visent tes lignes plutôt que ton cerveau.',
    conseil: 'Garde des créatures près des lignes lointaines et double tes aiguillons.', fromWave: 3, weight: 3,
    mix: { eclaireur: 8, soldat: 0.5 }, budget: 0.7, spawnEvery: 0.5,
  },
  incendie: {
    name: 'Colonne incendiaire', desc: 'Des lance-flammes et des sapeurs en nombre : tes parois et tes tentacules brûlent.',
    conseil: 'Éloigne tes organes fragiles des parois et prépare des réparations.', fromWave: 5, weight: 3,
    mix: { incinerateur: 5, sapeur: 2 },
  },
  aerien: {
    name: 'Vague aérienne', desc: 'Drones et barges de débarquement : les parois ne servent à rien.',
    conseil: 'Pose des aiguillons qui touchent l’air autour du cerveau.', fromWave: 9, weight: 3,
    mix: { drone: 6, barge: 4, soldat: 0.3, incinerateur: 0.3, marcheur: 0.3, eclaireur: 0.3, sapeur: 0.3, artilleur: 0.3 },
  },
  blindes: {
    name: 'Colonne blindée', desc: 'Des marcheurs lourds, plus lents à venir, qui encaissent énormément.',
    conseil: 'Sors des créatures costaudes et concentre tes organes de dégâts sur leur route.', fromWave: 10, weight: 3,
    mix: { marcheur: 5 }, budget: 1.15, spawnEvery: 2,
  },
  siege: {
    name: 'Batterie de siège', desc: 'Des artilleurs protégés par des sapeurs : ils démolissent tes organes de loin.',
    conseil: 'Envoie des créatures sur les artilleurs avant qu’ils n’installent leurs tirs.', fromWave: 12, weight: 3,
    mix: { artilleur: 6, sapeur: 3, soldat: 0.6 },
  },
  tenaille: {
    name: 'Tenaille', desc: 'Un assaut ordinaire, un peu plus gros, qui sort de deux sites à la fois.',
    conseil: 'Défends deux directions : partage tes créatures et tes aiguillons.', fromWave: 8, weight: 3,
    mix: {}, budget: 1.1,
  },
};

// ------------------------------------------------------------ évolution
export const BASE_MODS: Mods = {
  growthSpeed: 1, flowSpeed: 1, absorbRate: 1, organDamage: 1, organHp: 1,
  creatureHp: 1, creatureDamage: 1, growthCost: 1,
  upkeep: 1, organRange: 1, brood: 1, brainRegen: 1, brainDigest: 1, sector: 1,
  brainHp: 1, lash: 1, roots: 0, plantRate: 1, intake: 1,
  // sim-03 : additifs à 0, multiplicatifs à 1 (voir Mods)
  thorns: 0, tapisRadius: 0, leech: 0, deathBurst: 0, slow: 0,
  fungus: 1, hatch: 1, hatchCost: 1, fireRate: 1, wallHp: 1, corpse: 1, corpseReach: 1, stealth: 1, nidHeal: 1, calm: 1,
  venom: 0, plates: 0, wingSpeed: 0, netShort: 0, packBonus: 0,
  adnEpine: 0, adnAiguillon: 0, adnAcide: 0, adnFouet: 0, adnParoi: 0,
};

export interface EvolutionDef {
  id: string; name: string; desc: string;
  cost: Cost;
  /** stade requis pour l'acheter. */
  stage: number;
  requires?: string[];
  /** si présent : cette évolution fait passer le cerveau à ce stade. */
  toStage?: number;
  /** répétable : le coût est multiplié par costGrowth^niveau. */
  repeatable?: boolean; costGrowth?: number;
  /** répétable : nombre de niveaux au plus (absent : sans fin). */
  maxLevel?: number;
  /** effets : multiplicateurs ajoutés (0.15 = +15 %) aux Mods, ou drapeaux. */
  mods?: Partial<Mods>;
  flag?: 'crossWater' | 'crossRock';
  branch: 'cerveau' | 'tentacules' | 'defense' | 'creatures';
  /** sim-03 : voie exclusive, clé de la paire ('stade2' | 'stade3' | 'stade4'). */
  voie?: string;
  /** sim-03 : ids des évolutions incompatibles (l'une ou l'autre). */
  excludes?: string[];
  /** ADN : famille d'organes dont cette évolution est le rang (voir ADN). Répétable à rangs, rangée dans la catégorie ADN du panneau. */
  famille?: FamilleAdnId;
  /** ADN : les niveaux passent PLEINS à l'essaimage (et se réveillent dès le stade requis), au lieu de la moitié au stade Cortex. */
  plein?: boolean;
}

export const STAGE_NAMES = ['', 'Larve', 'Racine', 'Ganglion', 'Cortex'];

// ------------------------------------------------------------ ADN : rangs par famille d'organes
export type FamilleAdnId = 'epine' | 'aiguillon' | 'acide' | 'fouet' | 'paroi';
/**
 * Un rang de famille. degats, cadence, pv : part ajoutée (0,3 = +30 %), cumulée d'un rang à l'autre ; portee : tuiles ajoutées.
 * Effets de mécanique (le dernier rang qui en définit un le REMPLACE, ils ne s'additionnent pas) :
 *  - perce : tir perforant, `n` humains alignés touchés AU TOTAL (la cible comprise), les suivants à `part` des dégâts ;
 *  - arc : éclats, `n` cibles proches de la victime touchées AU TOTAL (la victime comprise), les autres à `part` (fouets, grappe du ciel) ;
 *  - zone : part de rayon ajoutée à la flaque d'acide (0,4 = +40 %) ;
 *  - ronces : dégâts rendus à l'humain qui frappe la paroi (par coup).
 */
export interface RangAdn {
  degats?: number; cadence?: number; portee?: number; pv?: number;
  perce?: { n: number; part: number }; arc?: { n: number; part: number }; zone?: number; ronces?: number;
}
export interface FamilleAdnDef {
  nom: string;
  /** organes de la famille : seuls eux reçoivent les bonus (voir adnEffet dans sim/adn.ts). */
  organes: OrganId[];
  /** compteur de Mods qui porte le rang courant. */
  mod: 'adnEpine' | 'adnAiguillon' | 'adnAcide' | 'adnFouet' | 'adnParoi';
  /** stade requis. */
  stade: number;
  rangs: RangAdn[];
}
export const ADN = {
  /** coût du premier rang (en ADN) et croissance par rang : 4, 6, 9, 14, 21. */
  cout: 4, croissance: 1.5,
  /** part de foule en plus par rang d'ADN acquis (adaptBudget : les humains s'adaptent aussi à ton ADN). */
  parRang: 0.02,
  /** largeur (tuiles) du couloir d'un tir perforant, longueur (tuiles) de sa traversée au-delà de la cible, rayon (tuiles) des éclats d'un arc. */
  perceLargeur: 0.6, perceAuDela: 4, arcRayon: 1.8,
  familles: <Record<FamilleAdnId, FamilleAdnDef>>{
    epine: { nom: 'Dards', organes: ['epine'], mod: 'adnEpine', stade: 1, rangs: [
      { degats: 0.30 },
      { cadence: 0.20, portee: 1 },
      { perce: { n: 2, part: 0.7 } },
      { degats: 0.35, pv: 0.25 },
      { perce: { n: 4, part: 1 }, cadence: 0.20, portee: 1 },
    ] },
    aiguillon: { nom: 'Dards du ciel', organes: ['aiguillon', 'lanceciel'], mod: 'adnAiguillon', stade: 2, rangs: [
      { degats: 0.30 },
      { cadence: 0.20, portee: 1 },
      { arc: { n: 3, part: 0.7 } },
      { degats: 0.35, pv: 0.25 },
      { arc: { n: 5, part: 1 }, cadence: 0.20 },
    ] },
    acide: { nom: 'Acides', organes: ['cracheur', 'bombarde'], mod: 'adnAcide', stade: 3, rangs: [
      { degats: 0.30 },
      { cadence: 0.20 },
      { zone: 0.4 },
      { degats: 0.35 },
      { zone: 0.8, cadence: 0.20 },
    ] },
    fouet: { nom: 'Fouets', organes: ['nodule'], mod: 'adnFouet', stade: 1, rangs: [
      { degats: 0.30 },
      { cadence: 0.20 },
      { arc: { n: 4, part: 0.7 } },
      { degats: 0.35 },
      { arc: { n: 6, part: 1 } },
    ] },
    paroi: { nom: 'Carapaces', organes: ['paroi'], mod: 'adnParoi', stade: 2, rangs: [
      { pv: 0.25 },
      { pv: 0.25 },
      { ronces: 4 },
      { pv: 0.25 },
      { ronces: 8 },
    ] },
  },
};
export const FAMILLES_ADN = Object.keys(ADN.familles) as FamilleAdnId[];

const pct = (x: number): string => '+' + Math.round(x * 100) + ' %';
/** Texte d'un rang, calculé depuis les données : « +30 % de dégâts, +20 % de cadence, +1 tuile de portée ». `id` précise le vocabulaire des effets de mécanique. */
export function texteRangAdn(r: RangAdn, id?: FamilleAdnId): string {
  const p: string[] = [];
  if (r.degats) p.push(pct(r.degats) + ' de dégâts');
  if (r.cadence) p.push(pct(r.cadence) + ' de cadence');
  if (r.portee) p.push('+' + r.portee + (r.portee > 1 ? ' tuiles' : ' tuile') + ' de portée');
  if (r.pv) p.push(pct(r.pv) + ' de vie');
  if (r.perce) p.push('tir perforant : traverse jusqu’à ' + r.perce.n + ' humains alignés' + (r.perce.part < 1 ? ', les suivants à ' + Math.round(r.perce.part * 100) + ' % des dégâts' : ', chacun à pleins dégâts'));
  if (r.arc) {
    const cible = id === 'aiguillon' ? 'volants' : 'humains';
    p.push((id === 'aiguillon' ? 'grappe' : 'fouet en arc') + ' : touche jusqu’à ' + r.arc.n + ' ' + cible + ' proches de la cible' + (r.arc.part < 1 ? ', les autres à ' + Math.round(r.arc.part * 100) + ' % des dégâts' : ', chacun à pleins dégâts'));
  }
  if (r.zone) p.push(pct(r.zone) + ' de rayon pour la flaque d’acide (environ ' + (Math.round((1 + r.zone) * (1 + r.zone) * 10) / 10).toString().replace('.', ',') + ' fois la surface)');
  if (r.ronces) p.push('ronces : l’humain qui frappe la paroi perd ' + r.ronces + ' points de vie par coup');
  return p.join(', ');
}
/** Cible d'une famille en clair (le fouet du cerveau suit les Fouets). */
export function ciblesFamilleAdn(id: FamilleAdnId): string {
  const f = ADN.familles[id];
  const noms = f.organes.map((o) => ORGANS[o].name.toLowerCase());
  return id === 'fouet' ? 'nodules et fouet du cerveau' : noms.join(' et ');
}
/** Description d'une famille : la liste de ses rangs. */
function descFamilleAdn(id: FamilleAdnId): string {
  return 'Famille : ' + ciblesFamilleAdn(id) + '. ' + ADN.familles[id].rangs.map((r, i) => 'Rang ' + (i + 1) + ' : ' + texteRangAdn(r, id) + '.').join(' ');
}

export const EVOLUTIONS: EvolutionDef[] = [
  // --- stades : il faut avoir TROUVÉ et consommé la bonne matière pour passer au suivant
  { id: 'stade2', branch: 'cerveau', name: 'Stade Racine', stage: 1, toStage: 2, cost: { biomasse: 300, fer: 60 },
    desc: "Le fer durcit tes tissus." },
  { id: 'stade3', branch: 'cerveau', name: 'Stade Ganglion', stage: 2, toStage: 3, cost: { biomasse: 1800, fer: 500, or: 700, chitine: 600 },
    desc: "L’or relie tes nerfs, la chitine les protège." },
  { id: 'stade4', branch: 'cerveau', name: 'Stade Cortex', stage: 3, toStage: 4, cost: { biomasse: 3500, chitine: 600, neurogel: 1500, methane: 700, ichor: 60 },
    desc: "L’ichor éveille le cerveau-mère et ouvre les mutations sans fin." },

  // --- voies exclusives (sim-03) : une paire par stade, on n'en prend qu'une
  { id: 'voie_ronces', branch: 'tentacules', name: 'Ronces', stage: 2, voie: 'stade2', excludes: ['voie_mycose'],
    cost: { biomasse: 250, fer: 80 }, mods: { thorns: 4 },
    desc: "Tes lignes se défendent seules : tout humain à pied qui frappe un tentacule de près reçoit 4 dégâts par coup. En échange, tu renonces à la Mycose." },
  { id: 'voie_mycose', branch: 'cerveau', name: 'Mycose', stage: 2, voie: 'stade2', excludes: ['voie_ronces'],
    cost: { biomasse: 250, fer: 80 }, mods: { tapisRadius: 1, fungus: 0.4 },
    desc: "Le tapis vivant s’étend d’une tuile de plus autour des tentacules et les mycéliums rendent 40 % de plus. En échange, tu renonces aux Ronces." },
  { id: 'voie_essaim', branch: 'creatures', name: 'Essaim', stage: 3, voie: 'stade3', excludes: ['voie_bastion'],
    cost: { biomasse: 500, chitine: 120, or: 120 }, mods: { hatch: 1, hatchCost: -0.3, organDamage: -0.2 },
    desc: 'Couveuses et matrices incubent deux fois plus vite et les éclosions coûtent 30 % de moins. Le prix : tes organes de défense frappent 20 % moins fort.' },
  { id: 'voie_bastion', branch: 'defense', name: 'Citadelle', stage: 3, voie: 'stade3', excludes: ['voie_essaim'],
    cost: { biomasse: 500, chitine: 120, or: 120 }, mods: { fireRate: 0.35, wallHp: 0.6, creatureHp: -0.25 },
    desc: 'Épines, cracheurs et aiguillons tirent 35 % plus vite et tes parois ont 60 % de vie en plus. Le prix : tes créatures ont 25 % de vie en moins.' },
  { id: 'voie_predateur', branch: 'cerveau', name: 'Prédateur', stage: 4, voie: 'stade4', excludes: ['voie_symbiose'],
    cost: { neurogel: 150, ichor: 6, biomasse: 800 }, mods: { corpse: 1.5, leech: 3, upkeep: 0.25 },
    desc: "Chaque dépouille rend 2,5 fois plus de biomasse et le cerveau regagne 3 points de vie par humain tué sur le tapis : tu VEUX les assauts. Le prix : le métabolisme monte de 25 %." },
  { id: 'voie_symbiose', branch: 'cerveau', name: 'Symbiose', stage: 4, voie: 'stade4', excludes: ['voie_predateur'],
    cost: { neurogel: 150, ichor: 6, biomasse: 800 }, mods: { stealth: -0.25, corpse: -1, nidHeal: 1 },
    desc: "La colonie te remarque moins : l’alerte baisse de 25 %, et tes nids soignent deux fois plus vite. Le prix : les dépouilles ne rendent plus rien." },

  // --- cerveau
  { id: 'sucs_gastriques', branch: 'cerveau', name: 'Sucs gastriques', stage: 1, cost: { biomasse: 120 }, mods: { brainDigest: 1 },
    desc: 'Le cerveau digère le minerai brut deux fois plus vite.' },
  { id: 'metabolisme', branch: 'cerveau', name: 'Métabolisme économe', stage: 2, cost: { biomasse: 250, fer: 60 }, mods: { upkeep: -0.3 },
    desc: "L’infestation brûle 30 % de biomasse en moins pour rester en vie." },
  { id: 'm_offrande', branch: 'cerveau', name: 'Offrande', stage: 2, repeatable: true, costGrowth: 1.35,
    cost: { biomasse: 900 }, mods: { brainHp: 0.04, lash: 0.04 },
    desc: 'Tu nourris le cerveau-mère de tes réserves : +4 % de points de vie du cerveau et +4 % de force du fouet par niveau.' },
  { id: 'regeneration', branch: 'cerveau', name: 'Chair régénérante', stage: 3, cost: { biomasse: 300, chitine: 50 }, mods: { brainRegen: 2 },
    desc: 'Le cerveau-mère se régénère trois fois plus vite.' },

  // --- tentacules
  { id: 'pousse_rapide', branch: 'tentacules', name: 'Pousse vive', stage: 1, cost: { biomasse: 100 }, mods: { growthSpeed: 0.5 },
    desc: 'Les tentacules poussent 50 % plus vite.' },
  { id: 'sous_eau', branch: 'tentacules', name: 'Racines noyées', stage: 2, cost: { biomasse: 200, fer: 60 }, flag: 'crossWater',
    desc: "Les tentacules traversent l’eau." },
  { id: 'peristaltisme', branch: 'tentacules', name: 'Péristaltisme', stage: 2, cost: { biomasse: 150, fer: 80 }, mods: { flowSpeed: 0.35 },
    desc: 'Les paquets circulent 35 % plus vite.' },
  { id: 'nodules_etendus', branch: 'tentacules', name: 'Nodules étendus', stage: 2, cost: { biomasse: 200, fer: 50 }, mods: { sector: 0.4 },
    desc: 'Le secteur de chaque nodule est 40 % plus large.' },
  { id: 'sous_roche', branch: 'tentacules', name: 'Acide lithophage', stage: 3, cost: { chitine: 60, or: 60, methane: 40 }, flag: 'crossRock',
    desc: 'Les tentacules percent la roche.' },
  { id: 'succion', branch: 'tentacules', name: 'Succion profonde', stage: 3, cost: { chitine: 50, or: 80 }, mods: { absorbRate: 0.5 },
    desc: 'Absorbe les gisements 50 % plus vite.' },

  // --- défense
  { id: 'dards_longs', branch: 'defense', name: 'Dards effilés', stage: 2, cost: { biomasse: 200, fer: 80 }, mods: { organRange: 0.2 },
    desc: 'Épines, cracheurs et aiguillons portent 20 % plus loin.' },
  { id: 'carapace', branch: 'defense', name: 'Carapace', stage: 2, cost: { biomasse: 150, fer: 100 }, mods: { organHp: 0.4 },
    desc: 'Organes et tentacules 40 % plus solides.' },
  { id: 'venin', branch: 'defense', name: 'Venin', stage: 3, cost: { chitine: 50, or: 60, methane: 30 }, mods: { organDamage: 0.4 },
    desc: 'Les organes de défense frappent 40 % plus fort.' },

  // --- créatures
  { id: 'meute', branch: 'creatures', name: 'Meute', stage: 3, cost: { biomasse: 300, chitine: 40, or: 50 }, mods: { creatureHp: 0.3, creatureDamage: 0.3 },
    desc: 'Créatures 30 % plus résistantes et plus fortes.' },
  { id: 'couvees', branch: 'creatures', name: 'Couvées nombreuses', stage: 3, cost: { biomasse: 300, chitine: 60, neurogel: 20 }, mods: { brood: 0.5 },
    desc: 'Chaque couveuse et chaque matrice entretient 50 % de créatures en plus.' },

  // --- branche des bibittes : niveaux achetés avec les ressources, coût croissant (stade Ganglion, comme les couveuses)
  { id: 'cb_venin', branch: 'creatures', name: 'Crocs venimeux', stage: 3, repeatable: true, maxLevel: 5, costGrowth: 1.5,
    cost: { biomasse: 500, chitine: 80, methane: 30 }, mods: { venom: 0.08 },
    desc: 'Les créatures frappent 8 % plus fort par niveau (jusqu’à 5 niveaux). Elles gardent une goutte verte aux crocs.' },
  { id: 'cb_plaques', branch: 'creatures', name: 'Plaques chitineuses', stage: 3, repeatable: true, maxLevel: 5, costGrowth: 1.5,
    cost: { biomasse: 450, chitine: 100 }, mods: { plates: 0.1 },
    desc: 'Les créatures ont 10 % de vie en plus par niveau (jusqu’à 5 niveaux), même celles déjà écloses. Elles se couvrent de plaques sombres.' },
  { id: 'cb_ailes', branch: 'creatures', name: 'Ailes puissantes', stage: 3, repeatable: true, maxLevel: 5, costGrowth: 1.5,
    cost: { chitine: 80, or: 60, methane: 20 }, mods: { wingSpeed: 0.08, netShort: 0.1 },
    desc: 'Les volants vont 8 % plus vite par niveau et les filets des lance-filets durent 10 % moins longtemps (jusqu’à 5 niveaux).' },
  { id: 'cb_couvee', branch: 'creatures', name: 'Couvée rapide', stage: 3, repeatable: true, maxLevel: 4, costGrowth: 1.5,
    cost: { biomasse: 400, chitine: 60, neurogel: 15 }, mods: { hatch: 0.12 },
    desc: 'Les couveuses, matrices, ruches, terriers et cocons incubent 12 % plus vite par niveau (jusqu’à 4 niveaux).' },
  { id: 'cb_meute', branch: 'creatures', name: 'Instinct de meute', stage: 3, repeatable: true, maxLevel: 5, costGrowth: 1.5,
    cost: { biomasse: 600, chitine: 80, or: 80, neurogel: 20 }, mods: { packBonus: 0.02 },
    desc: 'Chaque créature frappe 2 % plus fort par niveau pour chaque autre créature qui attaque la même cible tout près, jusqu’à six autres (jusqu’à 5 niveaux).' },

  // --- mutations répétables (stade Cortex) : le côté sans fin, payé en neurogel et en ichor
  { id: 'm_degats', branch: 'defense', name: 'Mutation : venin', stage: 4, repeatable: true, costGrowth: 1.6,
    cost: { neurogel: 40, ichor: 2 }, mods: { organDamage: 0.1 }, desc: '+10 % de dégâts des organes par niveau.' },
  { id: 'm_solidite', branch: 'defense', name: 'Mutation : chitine', stage: 4, repeatable: true, costGrowth: 1.6,
    cost: { chitine: 100, neurogel: 20, ichor: 2 }, mods: { organHp: 0.1 }, desc: '+10 % de solidité par niveau.' },
  { id: 'm_flux', branch: 'tentacules', name: 'Mutation : flux', stage: 4, repeatable: true, costGrowth: 1.6,
    cost: { neurogel: 40, methane: 60, ichor: 1 }, mods: { flowSpeed: 0.1, absorbRate: 0.1 }, desc: "+10 % de débit et d’absorption par niveau." },
  { id: 'm_meute', branch: 'creatures', name: 'Mutation : meute', stage: 4, repeatable: true, costGrowth: 1.6,
    cost: { biomasse: 400, neurogel: 30, ichor: 2 }, mods: { creatureHp: 0.1, creatureDamage: 0.1 }, desc: '+10 % aux créatures par niveau.' },

  // --- ADN : un rang par achat, cinq rangs par famille (voir ADN) ; les rangs restent d'une planète à l'autre
  ...FAMILLES_ADN.map((id): EvolutionDef => ({
    id: 'adn_' + id, branch: 'defense', name: ADN.familles[id].nom, stage: ADN.familles[id].stade, repeatable: true, maxLevel: 5,
    costGrowth: ADN.croissance, cost: { adn: ADN.cout }, mods: { [ADN.familles[id].mod]: 1 }, famille: id, plein: true,
    desc: descFamilleAdn(id),
  })),
];

// ------------------------------------------------------------ difficulté
/** enemy : vie et dégâts des humains ; budget : taille des assauts ; calm : durée du répit. */
export const DIFFICULTIES: Record<Difficulty, { name: string; desc: string; enemy: number; budget: number; calm: number }> = {
  paisible: { name: 'Paisible', desc: 'Humains plus fragiles, assauts plus petits et plus espacés. Pour découvrir.', enemy: 0.7, budget: 0.7, calm: 1.3 },
  normal:   { name: 'Normal',   desc: "L’équilibre prévu : la colonie riposte à la mesure de l’infestation.", enemy: 1, budget: 1, calm: 1 },
  brutal:   { name: 'Brutal',   desc: 'Humains plus solides, assauts plus gros et plus rapprochés.', enemy: 1.35, budget: 1.4, calm: 0.8 },
};
/** Chaque planète après la première ajoute cette part à la force des humains, au budget des assauts et à la richesse du sol. */
export const PLANET_STEP = { enemy: 0.10, budget: 0.2, richness: 0.25, hp: 0.05, hpCap: 1.40 };
/**
 * Correction du budget des assauts, planète par planète (multiplicateur sur l'échelle linéaire ci-dessus), posée
 * d'après les mesures du bot (12 graines, 60 min, scripts/bot.ts --planete=N) : sans elle la courbe de défaites
 * était 8 % (planète 2), 33 %, 33 %, 50 %, 92 % : un plateau en 4 et une marche en 6. Réglage d'équilibre (audit 64 parties, 90 min) : la planète 1 est
 * un peu relevée (trop calme après 30 min), la 3 allégée, la 6 presque linéaire, les 7 et 8 allégées pour lisser la marche. La planète 2 et la 5 gardent l'échelle linéaire.
 */
export const PLANET_BUDGET_AJUST: Record<number, number> = { 1: 1.12, 3: 0.95, 4: 1.06, 6: 0.96, 7: 0.93, 8: 0.9 };

// ------------------------------------------------------------ gènes
/**
 * Gènes : acquis un par un à chaque essaimage, gardés pour toujours. `mods` s'ajoute aux
 * Mods de départ de chaque planète ; `startBiomass` s'ajoute au stock de départ.
 */
export interface GeneDef {
  id: string; name: string; desc: string; mods?: Partial<Mods>; startBiomass?: number;
  /** sim-03 : drapeau posé dès le départ de chaque planète (eau ou roche traversable). */
  flag?: 'crossWater' | 'crossRock';
  /** sim-03 : la règle changée, en une phrase courte (pour l'interface). */
  regle?: string;
}
export const GENES: GeneDef[] = [
  { id: 'g_absorption',  name: 'Racines avides',      desc: 'Absorbe arbres et gisements 25 % plus vite.', mods: { absorbRate: 0.25 } },
  { id: 'g_pousse',      name: 'Fibres légères',      desc: 'Les tentacules coûtent 20 % de biomasse en moins.', mods: { growthCost: -0.2 } },
  { id: 'g_cerveau',     name: 'Crâne épais',         desc: 'Le cerveau-mère a 30 % de points de vie en plus.', mods: { brainHp: 0.3 } },
  { id: 'g_venin',       name: 'Venin ancestral',     desc: 'Les organes de défense frappent 20 % plus fort.', mods: { organDamage: 0.2 } },
  { id: 'g_secteur',     name: 'Larves voyageuses',   desc: 'Le secteur des nodules et des nids est 25 % plus large.', mods: { sector: 0.25 } },
  { id: 'g_meute',       name: 'Sang de meute',       desc: 'Créatures 25 % plus résistantes et plus fortes.', mods: { creatureHp: 0.25, creatureDamage: 0.25 } },
  { id: 'g_metabolisme', name: 'Sommeil cellulaire',  desc: "L’infestation brûle 20 % de biomasse en moins.", mods: { upkeep: -0.2 } },
  { id: 'g_reserves',    name: 'Réserves de voyage',  desc: 'Chaque planète commence avec 200 de biomasse en plus.', startBiomass: 200 },
  { id: 'g_racine',      name: 'Cerveau ramifié',     desc: 'Le cerveau porte deux tentacules de plus, à tous les stades.', mods: { roots: 2 } },
  { id: 'g_fouet',       name: 'Fouet barbelé',       desc: 'Le fouet du cerveau frappe 60 % plus fort.', mods: { lash: 0.6 } },
  { id: 'g_flux',        name: 'Veines larges',       desc: 'Les paquets circulent 25 % plus vite.', mods: { flowSpeed: 0.25 } },
  { id: 'g_carapace',    name: 'Écorce de fer',       desc: 'Organes et tentacules 25 % plus solides.', mods: { organHp: 0.25 } },
  { id: 'g_pousse_vive', name: 'Germes pressés',      desc: 'Les tentacules poussent 30 % plus vite.', mods: { growthSpeed: 0.3 } },
  // sim-03 : gènes qui changent une règle
  { id: 'g_amphibie',   name: 'Racines amphibies',   desc: "Tes tentacules traversent l’eau dès l’arrivée sur chaque planète.", flag: 'crossWater',
    regle: "L’eau ne t’arrête plus." },
  { id: 'g_charognard', name: 'Charognard',          desc: 'Chaque dépouille rend deux fois plus de biomasse, et le tapis va la chercher deux fois plus loin.', mods: { corpse: 1, corpseReach: 1 },
    regle: 'Les morts te nourrissent de loin.' },
  { id: 'g_ronces',     name: 'Écorce urticante',    desc: 'Tout humain à pied qui frappe un tentacule de près reçoit 3 dégâts par coup.', mods: { thorns: 3 },
    regle: 'Toucher tes lignes fait mal.' },
  { id: 'g_spores',     name: 'Spores de mort',      desc: 'Une créature qui meurt éclate : 30 dégâts aux humains à pied tout autour.', mods: { deathBurst: 30 },
    regle: 'Tes morts explosent.' },
  { id: 'g_glu',        name: 'Tapis gluant',        desc: 'Les humains à pied marchent 20 % moins vite sur ton tapis vivant.', mods: { slow: 0.2 },
    regle: 'Ton tapis colle aux bottes.' },
  { id: 'g_gestation',  name: 'Gestation rapide',    desc: 'Couveuses et matrices incubent 50 % plus vite.', mods: { hatch: 0.5 },
    regle: 'Tes couvées éclosent plus tôt.' },
  { id: 'g_veilleur',   name: 'Nerf veilleur',       desc: 'Le répit avant chaque assaut dure 15 % de plus.', mods: { calm: 0.15 },
    regle: 'Tu gagnes du temps entre deux assauts.' },
];

// ------------------------------------------------------------ biomes
/**
 * Biome d'une planète : il change la génération du monde. water / rock décalent les seuils
 * (négatif = plus d'eau, plus de roche) ; forest multiplie la densité des arbres ; treeRich et
 * oreRich les quantités ; oreFreq la fréquence des amas ; oreDist la distance où ils apparaissent.
 */
export interface Biome {
  id: string; name: string; desc: string;
  palette: { sol: string; sol2: string; roche: string; eau: string; arbre: string };
  water: number; rock: number; forest: number; treeRich: number; oreRich: number; oreFreq: number; oreDist: number;
  /** sim-08 : règle forte du biome (toutes optionnelles, neutres si absentes). */
  regles?: BiomeRules;
}
/**
 * sim-08 : règles d'un biome. nom : titre de la règle ; humanSpeed : vitesse des humains à pied ; growth : vitesse de pousse ;
 * fungus : rendement des mycéliums ; fauna : faune (plafond du repeuplement) ; oreYield : minerai par paquet (1.3 = 30 %
 * de chances d'un paquet de plus) ; bastionHp : vie des bastions et de la forteresse ; regrow : repousse de la forêt ;
 * devour : la forêt ronge les branches de nodule inutiles (pv perdus toutes les 5 s, contre 5 regagnés : une branche de 40 pv tient environ 3 min) ; ichor : quantité des veines ;
 * froid : vitesse de pousse de tes tentacules HORS du tapis de la colonie (le tapis les protège du gel) ;
 * glace : le biome a des plaques de glace (voir GLACE) ;
 * lave, chaleur : le volcan (voir VOLCAN) ;
 * meteo : épisodes météo du biome.
 */
export interface BiomeRules {
  nom?: string;
  humanSpeed?: number; growth?: number; fungus?: number; fauna?: number; oreYield?: number;
  bastionHp?: number; regrow?: number; devour?: number; ichor?: number; meteo?: MeteoId;
  froid?: number; glace?: boolean;
  /** volcan : coulées de lave (tuiles infranchissables qui brûlent ce qui les longe) et fumerolles (voir VOLCAN) */
  lave?: boolean;
  /** volcan : Chaleur, les organes à moins de VOLCAN.chaleur.rayon tuiles de la lave produisent plus mais perdent des PV */
  chaleur?: boolean;
  /** marais toxique : vase qui ralentit, bulles de gaz et nuages toxiques (voir TOXIQUE) */
  vase?: boolean;
  /** marais toxique : brouillard bas qui réduit la portée de tir des humains (voir TOXIQUE.brume) */
  brouillard?: boolean;
  /** caverne de cristal : grappes de cristaux qui résonnent et libèrent un éclat qui blesse les humains (voir CRISTAL) */
  resonance?: boolean;
}
/**
 * Glace de la banquise : sur une plaque de glace, les humains à pied filent `vitesse` fois plus vite mais ratent
 * `rate` de leurs tirs (glissade). Une plaque couvre à peu près `part` du sol sans arbre ni gisement.
 */
export const GLACE = { vitesse: 1.3, rate: 0.3, part: 0.3 };
/**
 * Volcan (planètes 11, 22...). Coulées de lave : tuiles infranchissables pour tout le monde (comme l'eau profonde), qui brûlent
 * ce qui les longe (humains et tentacules sur une tuile voisine : `humain` pv et `segment` pv toutes les `ecart` tics).
 * Chaleur (la règle du biome) : un organe à moins de `chaleur.rayon` tuiles de la lave produit `chaleur.prod` fois plus (mycélium,
 * digesteurs, glandes) mais perd `chaleur.pv` pv par seconde. Fumerolles : un geyser de vapeur par cellule de `fumerolle.cellule`
 * tuiles avec une chance `fumerolle.proba`, jamais à moins de `fumerolle.distMin` tuiles de l'origine ; tous les `periode` tics
 * (tirage propre à chaque geyser) il jaillit : annoncé `fumerolle.alerte` tics avant, il blesse en zone (`rayon` tuiles) humains,
 * tentacules, organes et créatures, puis jaillit `fumerolle.jet` tics. Obsidienne : des champs de verre noir où poussent des
 * gisements de fer et d'or (`obsidienne.densite` des tuiles de sol du champ).
 */
export const VOLCAN = {
  chaleur: { rayon: 2, prod: 1.3, pv: 0.8 },
  brulure: { ecart: 15, humain: 1.2, segment: 0.35 },
  fumerolle: {
    cellule: 16, proba: 0.2, distMin: 26, periode: [14 * TPS, 24 * TPS] as [number, number], alerte: TPS, jet: 24,
    rayon: 2.2, humain: 12, segment: 8, organe: 0.04, creature: 8,
  },
  obsidienne: { densite: 0.2 },
};
/**
 * Éruption (météo du volcan) : pendant l'épisode, `n` bombes de lave tombent à moins de `zone` tuiles du cerveau (au moins
 * `zoneMin`), chacune annoncée par une ombre rouge `ombre` tics avant l'impact. Le souffle (`rayon` tuiles) blesse : `organe`
 * (part de la vie max), `segment` pv, `humain` pv, `poste` (part de la vie max des bastions), `creature` pv.
 */
export const ERUPTION = {
  n: { min: 6, max: 9 }, zone: 24, zoneMin: 7, ombre: Math.round(1.5 * TPS), chute: Math.round(1.1 * TPS),
  rayon: 2.3, organe: 0.1, segment: 30, humain: 40, poste: 0.04, creature: 25,
};
/**
 * Marais toxique (planètes 13, 26...). Vase : une part `vase.part` du sol, où les humains à pied marchent `vase.humain` fois
 * moins vite (vitesse multipliée) et les créatures au sol `vase.creature`. Bulles de gaz : une cellule de `gaz.cellule` tuiles
 * en porte une avec la probabilité `gaz.proba`, posée sur de la vase, jamais à moins de `gaz.distMin` tuiles de l'origine ;
 * tous les `periode` tics (tirage propre à chaque bulle) elle gonfle `gaz.gonfle` tics puis éclate en un nuage toxique qui
 * dure `gaz.nuage` tics (`gaz.nuageMiasmes` pendant la météo Miasmes) : les humains à pied dans le rayon `gaz.rayon` perdent
 * `gaz.humain` pv toutes les `gaz.ecart` tics. La colonie (organes, tentacules, créatures) y résiste. Brouillard bas : un champ
 * lisse (voir brumeAt) ; au plus épais, la portée de tir des humains à pied est multipliée par `1 - brume.reduc`.
 */
export const TOXIQUE = {
  vase: { part: 0.3, humain: 0.7, creature: 0.88 },
  gaz: {
    cellule: 16, proba: 0.3, distMin: 22, periode: [15 * TPS, 26 * TPS] as [number, number], gonfle: Math.round(1.5 * TPS),
    nuage: 6 * TPS, nuageMiasmes: 9 * TPS, rayon: 2.6, ecart: 15, humain: 1,
  },
  brume: { reduc: 0.3, echelle: 22 },
};
/**
 * Caverne de cristal (planètes 17, 34...). Grappes : une cellule de `grappe.cellule` tuiles en porte une avec la probabilité
 * `grappe.proba`, posée sur du sol naturel, jamais à moins de `grappe.distMin` tuiles de l'origine. Résonance : tous les
 * `periode` tics (tirage propre à chaque grappe) la grappe se charge `charge` tics (elle luit de plus en plus et un anneau
 * annonce la zone), puis libère un éclat : chaque humain à pied dans le rayon `rayon` perd `humain` pv d'un coup, et le rendu
 * garde l'écho `echo` tics. La colonie (organes, tentacules, créatures) n'en souffre pas.
 */
export const CRISTAL = {
  grappe: {
    cellule: 14, proba: 0.34, distMin: 20, periode: [13 * TPS, 21 * TPS] as [number, number],
    charge: Math.round(1.4 * TPS), echo: Math.round(0.9 * TPS), rayon: 2.8, humain: 14,
  },
};
export const BIOMES: Biome[] = [
  { id: 'prairie', name: 'Prairie', desc: 'Plaines tempérées, bosquets et rivières. Le monde où tout commence.',
    palette: { sol: '#3a4b28', sol2: '#44572d', roche: '#6e6c64', eau: '#2a5a82', arbre: '#58b03c' },
    water: 0, rock: 0, forest: 1, treeRich: 1, oreRich: 1, oreFreq: 1, oreDist: 1,
    regles: { nom: 'Ciel d’orage', meteo: 'orage' } },
  { id: 'marais', name: 'Marais', desc: "De l’eau partout, des forêts touffues entre les bras morts. Sol spongieux : les humains à pied marchent 20 % moins vite, tes tentacules poussent 25 % moins vite, mais les mycéliums rendent 50 % de plus. Gare aux crues.",
    palette: { sol: '#27403a', sol2: '#2d4a41', roche: '#4a5b4c', eau: '#2f5c40', arbre: '#3f9a78' },
    water: -0.09, rock: 0.03, forest: 1.4, treeRich: 1.1, oreRich: 1.1, oreFreq: 0.9, oreDist: 1,
    regles: { nom: 'Sol spongieux', humanSpeed: 0.8, growth: 0.75, fungus: 1.5, meteo: 'crue' } },
  { id: 'steppe', name: 'Steppe rouge', desc: 'Terre sèche et nue : peu de bois, mais des filons énormes et une faune deux fois plus nombreuse. Vents de poussière : pendant les tempêtes, plus personne ne voit loin, et rien ne vole.',
    palette: { sol: '#5c3a24', sol2: '#694429', roche: '#92624a', eau: '#3b6f80', arbre: '#c0a040' },
    water: 0.06, rock: 0, forest: 0.4, treeRich: 1.5, oreRich: 1.8, oreFreq: 0.8, oreDist: 1.3,
    regles: { nom: 'Vents de poussière', fauna: 2, meteo: 'poussiere' } },
  { id: 'massif', name: 'Massif', desc: 'Des crêtes de roche barrent le chemin. Roche vive : les gisements rendent 30 % de minerai en plus, mais les bastions ont 20 % de vie en plus.',
    palette: { sol: '#2e3648', sol2: '#374159', roche: '#7e88a4', eau: '#2c5a9a', arbre: '#2f8a72' },
    water: 0.03, rock: -0.08, forest: 0.8, treeRich: 1.2, oreRich: 1.4, oreFreq: 1.3, oreDist: 1,
    regles: { nom: 'Roche vive', oreYield: 1.3, bastionHp: 1.2, meteo: 'orage' } },
  { id: 'jungle', name: 'Jungle', desc: 'Une forêt sans fin, gorgée de biomasse, où le métal est rare. Forêt vorace : les arbres repoussent trois fois plus vite, et la jungle ronge les branches de nodule qui ne transportent rien.',
    palette: { sol: '#143f2c', sol2: '#1a4b33', roche: '#3a5c48', eau: '#18636a', arbre: '#22c050' },
    water: -0.03, rock: 0.02, forest: 2.2, treeRich: 1.2, oreRich: 1, oreFreq: 0.6, oreDist: 1.15,
    regles: { nom: 'Forêt vorace', regrow: 3, devour: 5.5, meteo: 'orage' } },
  { id: 'cendres', name: 'Terres de cendres', desc: "Le monde d’origine des humains approche : sol brûlé, forêts rares, deux fois plus d’ichor dans les veines. Pluie de cendres : les mycéliums rendent 40 % de moins, et pendant la pluie tout pousse au ralenti, mais les morts nourrissent double.",
    palette: { sol: '#2e2226', sol2: '#3a2a30', roche: '#4e4050', eau: '#3c4274', arbre: '#9a7a70' },
    water: 0.05, rock: -0.04, forest: 0.55, treeRich: 1.6, oreRich: 1.6, oreFreq: 1.2, oreDist: 0.9,
    regles: { nom: 'Pluie de cendres', fungus: 0.6, ichor: 2, meteo: 'cendres' } },
  { id: 'banquise', name: 'Banquise', desc: "Un monde glacé : neige, plaques de glace, crevasses sans fond et rochers gelés. Gisements riches sous la glace, mais peu de bois. Grand froid : tes tentacules poussent 30 % moins vite hors du tapis, les humains glissent sur la glace (plus vite, mais ils tirent moins juste), et le blizzard aveugle tout le monde.",
    palette: { sol: '#c3d3df', sol2: '#d3e1ea', roche: '#5a6e84', eau: '#0f2238', arbre: '#3f7f7a' },
    water: -0.02, rock: 0.0, forest: 0.45, treeRich: 1.2, oreRich: 1.5, oreFreq: 1.15, oreDist: 1,
    regles: { nom: 'Grand froid', froid: 0.7, glace: true, meteo: 'blizzard' } },
  { id: 'volcan', name: 'Volcan', desc: "Un monde de basalte noir, de cendres et de lave. Coulées de lave infranchissables pour tout le monde, qui brûlent ce qui les longe, champs d’obsidienne riches en fer et en or, fumerolles qui crachent de la vapeur, presque pas d’arbres. Chaleur : les organes à moins de 2 tuiles de la lave produisent 30 % de plus, mais perdent lentement des points de vie. Parfois, le volcan s’éveille et crache des bombes de lave.",
    palette: { sol: '#2a2528', sol2: '#352e33', roche: '#4a3c42', eau: '#e8531c', arbre: '#3a302c' },
    water: 0.4, rock: -0.015, forest: 0.4, treeRich: 2.2, oreRich: 1.6, oreFreq: 1.25, oreDist: 0.95,
    regles: { nom: 'Chaleur', lave: true, chaleur: true, meteo: 'eruption' } },
  { id: 'toxique', name: 'Marais toxique', desc: "Une eau verte et stagnante, des roseaux, des nénuphars et des arbres morts. La vase ralentit les humains à pied de 30 % (et un peu tes créatures au sol), des bulles de gaz éclatent en nuages toxiques qui blessent les humains mais épargnent ta colonie, et un brouillard bas réduit leur portée de tir jusqu’à 30 %. Les bastions y sont 15 % plus solides. Parfois, les miasmes montent : le brouillard s’épaissit et les nuages durent plus longtemps.",
    palette: { sol: '#25382c', sol2: '#2c4333', roche: '#4b5446', eau: '#305626', arbre: '#4a5a34' },
    water: -0.05, rock: 0.03, forest: 0.9, treeRich: 0.9, oreRich: 0.95, oreFreq: 0.9, oreDist: 1,
    regles: { nom: 'Vase et miasmes', vase: true, brouillard: true, bastionHp: 1.15, meteo: 'miasmes' } },
  { id: 'cristal', name: 'Caverne de cristal', desc: "Un monde souterrain : un sol sombre, des lacs noirs et de grandes grappes de cristaux qui luisent dans le noir. Chaque grappe résonne à intervalles réguliers : elle se charge (elle luit de plus en plus, un anneau marque la zone), puis libère un éclat qui blesse d’un coup tous les humains à pied tout près. Ta colonie n’en souffre pas : il suffit d’attirer l’assaut vers les cristaux. Les bastions y sont 10 % plus solides.",
    palette: { sol: '#1d1a2e', sol2: '#262241', roche: '#3a3558', eau: '#1c3f66', arbre: '#6a5aa8' },
    water: 0.03, rock: -0.03, forest: 0.8, treeRich: 0.95, oreRich: 1, oreFreq: 1, oreDist: 1,
    regles: { nom: 'Résonance', resonance: true, bastionHp: 1.1 } },
];
// ============================================================ météo et caractère des colonies (sim-08)
/**
 * Météo d'un biome : un épisode annoncé 20 s avant (METEO_WARN), qui dure `duree` tics, puis une pause tirée
 * entre pause[0] et pause[1] tics. effets : multiplicateurs lus par weatherMult (absents = 1) :
 * range (portée des organes de défense et des canons humains), vision (vision des humains), aggro (rayon de détection
 * de tes créatures), fly (0 : rien ne vole),
 * absorb (absorption), growth (pousse), corpse (biomasse des dépouilles), humanSpeed (humains à pied), waterFlow
 * (paquets sur les segments posés sur l'eau).
 */
export interface MeteoDef {
  name: string; desc: string; duree: number; pause: [number, number];
  effets: Partial<Record<'range' | 'vision' | 'aggro' | 'fly' | 'absorb' | 'growth' | 'corpse' | 'humanSpeed' | 'waterFlow', number>>;
}
export const METEO_WARN = 20 * TPS;
export const METEO: Record<MeteoId, MeteoDef> = {
  poussiere: { name: 'Tempête de poussière', desc: 'Portée des défenses et des canons humains réduite de 40 %, les humains ne voient plus qu’à 4 tuiles, et rien ne vole : tout se joue au corps à corps.',
    duree: 45 * TPS, pause: [4 * 60 * TPS, 7 * 60 * TPS], effets: { range: 0.6, vision: 4 / 7, fly: 0 } },
  cendres: { name: 'Pluie de cendres', desc: 'Absorption et pousse deux fois plus lentes, mais chaque humain tué rend le double de biomasse.',
    duree: 60 * TPS, pause: [5 * 60 * TPS, 8 * 60 * TPS], effets: { absorb: 0.5, growth: 0.5, corpse: 2 } },
  crue: { name: 'Crue', desc: 'Les humains à pied pataugent (encore plus lents), et tes tentacules posés sur l’eau transportent deux fois plus vite.',
    duree: 50 * TPS, pause: [6 * 60 * TPS, 9 * 60 * TPS], effets: { humanSpeed: 0.75, waterFlow: 2 } },
  eruption: { name: 'Éruption', desc: "Le volcan s’éveille : le ciel vire au rouge, la cendre tombe, et des bombes de lave s’abattent autour de ta colonie. Une ombre rouge grossit à l’endroit de l’impact un peu avant la chute : le souffle blesse organes, tentacules, humains et bastions. Les humains voient un peu moins loin.",
    duree: 40 * TPS, pause: [8 * 60 * TPS, 12 * 60 * TPS], effets: { vision: 0.8 } },
  miasmes: { name: 'Miasmes', desc: "Le marais exhale : un brouillard épais monte, les humains ne voient plus qu’à 60 % et les nuages de gaz durent 50 % plus longtemps. Tes créatures flairent moins loin et tes tentacules poussent un peu moins vite.",
    duree: 45 * TPS, pause: [5 * 60 * TPS, 8 * 60 * TPS], effets: { vision: 0.6, aggro: 0.7, growth: 0.85 } },
  blizzard: { name: 'Blizzard', desc: 'Le vent glacé aveugle tout le monde : les humains ne voient plus qu’à moitié, tes créatures aussi, et les humains à pied avancent 20 % moins vite.',
    duree: 40 * TPS, pause: [4 * 60 * TPS, 6 * 60 * TPS], effets: { vision: 0.5, aggro: 0.5, humanSpeed: 0.8 } },
  orage: { name: 'Orage', desc: 'La pluie battante réduit un peu la vision des humains, et la foudre tombe au hasard autour du cerveau : elle blesse un humain ou un bastion, abîme un organe ou un tentacule (et en coupe parfois un). Il faut parfois choisir où ne pas bâtir.',
    duree: 45 * TPS, pause: [4 * 60 * TPS, 6 * 60 * TPS], effets: { vision: 0.85 } },
};
/**
 * Foudre de l'orage : un éclair tombe toutes les `ecart` tics (tirage entre les deux bornes, soit environ cinq par minute),
 * en un point tiré à moins de `zone` tuiles du cerveau. Il frappe ce qui est le plus exposé à moins de `rayon` tuiles de ce point :
 * un humain d'abord (`humain` pv), sinon un bastion ou un avant-poste (`poste` de sa vie max), sinon un organe (`organe` de sa vie max),
 * sinon un segment de tentacule (`segment` pv, ou `coupe` de chances de le couper net).
 */
export const FOUDRE = {
  ecart: [7 * TPS, 15 * TPS] as [number, number], premier: [3 * TPS, 6 * TPS] as [number, number],
  zone: 16, rayon: 3.5, humain: 30, poste: 0.06, organe: 0.12, segment: 20, coupe: 0.2,
  /** durée de l'éclair visible, et de la brûlure au sol, en tics */
  eclair: 12, brulure: 150,
};

/**
 * Caractère de la colonie humaine d'une planète (à partir de la 2). Tous les champs sont des multiplicateurs ou
 * des ajouts, neutres si absents : bastions (bastions en plus), fortHp (vie des bastions et de la forteresse),
 * budget (taille des assauts), weight (poids de tirage par type), fromWave (premier assaut d'un type), calm (répit),
 * patrol (intervalle des patrouilles d'avant-postes), commando (poids de l'incident commando), outposts (probabilité
 * d'un avant-poste ordinaire), loot (butin des avant-postes).
 */
export interface CaractereDef {
  id: string; name: string; desc: string;
  bastions?: number; fortHp?: number; budget?: number;
  weight?: Partial<Record<HumanId, number>>; fromWave?: Partial<Record<HumanId, number>>;
  calm?: number; patrol?: number; commando?: number; outposts?: number; loot?: number;
}
export const CARACTERES: CaractereDef[] = [
  { id: 'forteresse', name: 'Colonie fortifiée', desc: 'Un bastion de plus, bastions et forteresse 20 % plus solides, mais des assauts 15 % plus petits.',
    bastions: 1, fortHp: 1.2, budget: 0.85 },
  { id: 'aviation', name: 'Base aérienne', desc: 'Drones et barges deux fois et demie plus fréquents, drones dès le troisième assaut.',
    weight: { drone: 2.5, barge: 2.5 }, fromWave: { drone: 3 } },
  { id: 'blindes', name: 'Division blindée', desc: 'Des marcheurs dès le quatrième assaut, deux fois plus nombreux, et moins de fantassins.',
    weight: { marcheur: 2, soldat: 0.7 }, fromWave: { marcheur: 4 } },
  { id: 'guerilla', name: 'Francs-tireurs', desc: 'Des assauts 25 % plus petits, mais des répits 25 % plus courts, des patrouilles deux fois plus fréquentes et des commandos.',
    budget: 0.75, calm: 0.75, patrol: 0.5, commando: 2 },
  { id: 'prospecteurs', name: 'Colonie minière', desc: 'Deux fois plus d’avant-postes ordinaires, qui rendent le double de butin.',
    outposts: 2, loot: 2 },
];
// ============================================================ fin météo et caractère (sim-08)

/**
 * Biome de la planète numéro `planet` (1 = prairie, puis les six premiers en boucle). La banquise prend chaque
 * septième planète (7, 14...) ; le volcan prend chaque onzième (11, 22...), la banquise gardant la priorité quand les deux
 * tombent ensemble (77...) ; le marais toxique prend chaque treizième (13, 26...), après les deux autres (91, 143...) ; la caverne de cristal prend chaque dix-septième (17, 34...), en dernier : toutes les autres gardent le biome qu'elles avaient avant leur arrivée,
 * pour que les sauvegardes existantes se rechargent sur le même monde.
 */
export const BIOMES_BOUCLE = 6;
export function biomeOf(planet: number): Biome {
  const n = Math.max(1, Math.floor(planet));
  if (n % 7 === 0) return BIOMES[BIOMES_BOUCLE];
  if (n % 11 === 0) return BIOMES[BIOMES_BOUCLE + 1]; // le volcan (la banquise garde la priorité : 77, 154...)
  if (n % 13 === 0) return BIOMES[BIOMES_BOUCLE + 2]; // le marais toxique (banquise et volcan gardent la priorité : 91, 143...)
  if (n % 17 === 0) return BIOMES[BIOMES_BOUCLE + 3]; // la caverne de cristal (les quatre autres rares gardent la priorité : 119, 187...)
  return BIOMES[(n - 1) % BIOMES_BOUCLE];
}

// ------------------------------------------------------------ essaimage
/**
 * Essaimer : envoyer une portion du cerveau sur la planète suivante. Conditions (voir
 * dominationProgress) : stade atteint, avant-postes détruits, assauts survécus, et le coût.
 */
export const SWARM = {
  /** anciennes conditions, gardées à 0 (= aucune) : la seule condition est la forteresse détruite. */
  stage: 0,
  outposts: 0,
  waves: 0,
  cost: { ichor: 20 } as Cost,
};

// ------------------------------------------------------------ conquête
/**
 * Conquérir une planète : détruire ses bastions (nombre fini, positions connues dès le
 * début), ce qui ouvre la forteresse ; la forteresse détruite, la planète est conquise.
 * Chaque bastion détruit déclenche des représailles : les autres se renforcent, les
 * assauts grossissent, le répit raccourcit, et une colonne part aussitôt vers le cerveau.
 */
export const CONQUEST = {
  /** nombre de bastions : base sur la planète 1, puis perPlanet de plus par planète, plafonné. */
  bastionsBase: 3, bastionsPerPlanet: 1, bastionsMax: 8,
  /** distance du premier bastion, écart entre deux bastions, distance de la forteresse (plus perPlanet par planète). */
  firstDist: 78, distStep: 26, fortressDist: 155, fortressDistPerPlanet: 8, fortressDistMax: 215,
  /** le dernier bastion n'est jamais à plus de firstDist + lastBastionDist (les chemins couvrent 256 tuiles). */
  lastBastionDist: 115,
  /** rayon de Sol dégagé (sans roche, eau ni nœud) garanti autour de chaque site. */
  clear: 4,
  bastion: {
    hp: 6000, range: 9, damage: 12, cooldown: 20, shots: 2, splash: 0,
    /** garnison : sort quand l'infestation (segment relié ou créature) est à moins de garrisonRange. */
    garrison: 5, garrisonRange: 24, garrisonTicks: 70 * TPS,
    /** patrouille vers le cerveau, à intervalle régulier, une fois le premier bastion détruit (et dès patrolFromWave). */
    patrol: 3, patrolTicks: 240 * TPS, patrolFromWave: 5,
    /** butin : les humains y gardent l'ichor qu'ils ont extrait (trois bastions paient l'essentiel du stade Cortex). */
    loot: { fer: 200, or: 100, chitine: 60, ichor: 20, adn: 2 } as Cost,
  },
  fortress: {
    hp: 16000, range: 11, damage: 22, cooldown: 26, shots: 1, splash: 2,
    garrison: 7, garrisonRange: 28, garrisonTicks: 60 * TPS,
    patrol: 6, patrolTicks: 150 * TPS, patrolFromWave: 6,
    /** une garnison sur titanEvery sort avec un titan. */
    titanEvery: 4,
    loot: { fer: 500, or: 300, chitine: 200, neurogel: 100, ichor: 20, adn: 4 } as Cost,
  },
  /** par bastion détruit : vie et dégâts des bastions restants et de la forteresse, budget des assauts, durée du répit. */
  reprisal: { hp: 0.15, damage: 0.2, budget: 0.12, calm: 0.96 },
  /** plafond du niveau de représailles qui compte pour les effets (le compteur de bastions détruits, lui, continue). */
  reprisalCap: 4,
  /** forteresse : vie réduite (part) à partir de cette planète. */
  fortressHpLate: { from: 4, mult: 0.8 },
  /** colonne de représailles : base + perStep par bastion déjà détruit. */
  column: { base: 8, perStep: 4 },
  /** les créatures n'assiègent une cible que si elle est à moins de cette distance d'un segment relié ou d'une couveuse. */
  siegeRange: 40,
  /**
   * sim-07 : garnison finie. Réserve d'hommes de chaque bastion et de la forteresse (plus perPlanet par
   * planète au-delà de la première) ; chaque homme sorti en garnison en consomme `weight` points. Laissée
   * tranquille (ni segment relié ni créature à moins de garrisonRange), elle regagne 1 point toutes les regenTicks.
   */
  garrisonPool: {
    bastion: 40, bastionPerPlanet: 10, fortress: 110, fortressPerPlanet: 20,
    weight: { soldat: 1, incinerateur: 2, marcheur: 4, titan: 20 } as Partial<Record<HumanId, number>>,
    regenTicks: 20 * TPS,
  },
  /**
   * sim-07 : forteresse en trois temps, selon sa vie une fois ouverte. Phase 2 sous p2 : contre-attaque
   * (counter) vers les organes les plus proches, et `shots` tirs par salve. Phase 3 sous p3 : le répit en
   * cours est multiplié par calmCut (une fois), et les canons perdent leur tir de zone.
   */
  fortressPhases: { p2: 0.66, p3: 0.33, counter: { titans: 1, soldiers: 8 }, counterReach: 60, shots: 2, calmCut: 0.5 },
  /** une créature ne part à l'assaut que si elle est elle-même à moins de assaultRange de la cible... */
  assaultRange: 70,
  /** ...et en meute : au moins pack créatures à moins de packRadius d'elle (sinon elle attend les autres). */
  pack: 5, packRadius: 10,
  /**
   * une créature désœuvrée à moins de assaultRange d'une cible de siège attend la meute juste
   * hors du rayon de sortie de sa garnison (garrisonRange + musterMargin) : elle ne la provoque pas.
   */
  musterMargin: 3,
  /** contre la forteresse, la meute doit être plus grosse avant de partir. */
  fortressPack: 10,
};

// ============================================================ sites et paliers (sim-05)
export interface SiteDef {
  name: string; desc: string;
  /** tics de lien nécessaires à la capture (0 : site humain, détruit au lieu d'être capturé). */
  captureTicks: number;
  /** matière prélevée au fil de la capture (total). */
  cost?: Cost;
}
export const SITES: Record<SiteKind, SiteDef> = {
  relique: { name: 'Relique ancestrale', desc: 'Un vestige enfoui. Relie-le à un tentacule pendant 40 secondes : son bienfait est à toi pour toute la planète.', captureTicks: 40 * TPS },
  couvain: { name: 'Couvain fossile', desc: 'Des œufs dormants. Capturé, il éclôt sur place (6 rampants et 1 broyeur), puis en refait tant que ton réseau le touche.', captureTicks: 30 * TPS },
  cocon: { name: 'Cocon de colosse', desc: 'Un géant en gestation. Il faut le nourrir de 1500 de biomasse pendant 3 minutes : il naît alors, et part aux sièges avec la meute.', captureTicks: 180 * TPS, cost: { biomasse: 1500 } },
  antenne: { name: 'Antenne humaine', desc: 'Un relais de la colonie. Détruite, elle allonge de 20 % le répit entre deux assauts et rend du butin.', captureTicks: 0 },
  fossile: { name: 'Fossile génétique', desc: 'Un ossement ambré qui luit dans la terre, chargé d’ADN fossile. Relie-le à un tentacule pendant 20 secondes : il se vide d’un coup dans ta réserve, une seule fois. Les rangs d’ADN s’achètent dans le panneau Évolution.', captureTicks: 20 * TPS },
};

export const SITE_RULES = {
  /** plage de distance au cerveau (tuiles) et part de cercle minimale entre deux sites (radians). */
  distMin: 32, distMax: 140, firstMax: 45, slice: Math.PI / 6,
  /** distance minimale à un bastion ou à la forteresse (tuiles). */
  targetClear: 18,
  /** nombre de sites : base sur la planète 1, un de plus par planète, jusqu'à max. */
  base: 7, max: 10,
  /** couvain : éclosion initiale, éclosions suivantes, intervalle (tics de lien), plafond de vivantes. */
  couvain: { rampants: 6, broyeurs: 1, refill: 3, every: 4 * 60 * TPS, cap: 9 },
  /** cocon : la capture s'arrête si le stock de biomasse tombe sous ce seuil. */
  coconFloor: 100,
  /** antenne : vie, butin, allongement du répit. */
  antenne: { hp: 1400, level: 2, loot: { fer: 150, or: 80, adn: 2 } as Cost, calm: 1.2 },
  /** progression perdue par seconde quand le lien est coupé (en tics). */
  decay: TPS / 2,
  /**
   * Fossiles génétiques (ADN) : en plus des sites ci-dessus, `base` sur la planète 1 puis un de plus toutes les `parPlanetes`
   * planètes (jamais plus de `max`), chacun donne `adn` ADN fossile à la capture, une seule fois. Posés loin du cerveau
   * (de `distMin` à `distMax` tuiles) pour inviter à explorer, à au moins `entre` tuiles les uns des autres et de tout autre
   * site, et à `targetClear` tuiles d'un bastion (comme les autres sites).
   */
  fossile: { base: 3, parPlanetes: 5, max: 6, adn: 4, distMin: 55, distMax: 140, entre: 14 },
};

export interface BoonDef {
  name: string; desc: string;
  mods?: Partial<Mods>;
  /** matières données tout de suite à la capture. */
  gain?: Cost;
}
export const BOONS: Record<string, BoonDef> = {
  b_seve: { name: 'Sève ancienne', desc: "+30 % d’absorption.", mods: { absorbRate: 0.3 } },
  b_nerf: { name: 'Nerf fossile', desc: '+1 tentacule au cerveau, et les pousses vont 25 % plus vite.', mods: { roots: 1, growthSpeed: 0.25 } },
  b_carapace: { name: 'Carapace fossile', desc: 'Organes et tentacules ont 25 % de vie en plus.', mods: { organHp: 0.25 } },
  b_ponte: { name: 'Ponte ancienne', desc: '+25 % de créatures par organe qui en couve (5 au lieu de 4 par couveuse), et les créatures font 20 % de dégâts en plus.', mods: { brood: 0.25, creatureDamage: 0.2 } },
  b_digestion: { name: 'Estomac fossile', desc: 'Digesteurs et glandes travaillent 50 % plus vite.', mods: { plantRate: 0.5 } },
  b_adn: { name: 'Gène fossile', desc: '+8 ADN fossile tout de suite.', gain: { adn: 8 } },
};
export const BOON_ORDER = Object.keys(BOONS);

/** Statistiques lisibles par les paliers (voir palierValue dans sites.ts). */
export type PalierStat =
  | 'humansKilled' | 'animalsEaten' | 'segmentsGrown' | 'outpostsDestroyed' | 'sitesCaptured'
  | 'wavesSurvived' | 'stage' | 'bastions' | 'absorbed.minerai_fer' | 'produced.chitine'
  | 'produced.neurogel' | 'absorbed.methane' | 'absorbed.ichor' | 'evolutions' | 'adaptations' | 'pulsions';
/** v : génération du palier (absent = 1). */
export interface PalierDef { id: string; name: string; desc: string; stat: PalierStat; want: number; reward: Cost; v?: number }
export const PALIERS_V = 2;
export const PALIERS: PalierDef[] = [
  { id: 'p_mange10', name: 'Premier repas', desc: 'Dévorer 10 animaux.', stat: 'animalsEaten', want: 10, reward: { biomasse: 60 } },
  { id: 'p_site1', name: 'Première conquête', desc: 'Capturer un site de la carte.', stat: 'sitesCaptured', want: 1, reward: { biomasse: 200 } },
  { id: 'p_pousse300', name: 'Réseau naissant', desc: 'Faire pousser 300 tuiles de tentacule.', stat: 'segmentsGrown', want: 300, reward: { biomasse: 150 } },
  { id: 'p_tues50', name: 'Premier sang', desc: 'Tuer 50 humains.', stat: 'humansKilled', want: 50, reward: { fer: 100 } },
  { id: 'p_poste5', name: 'Démolisseur', desc: 'Détruire 5 avant-postes.', stat: 'outpostsDestroyed', want: 5, reward: { fer: 80 } },
  { id: 'p_fer500', name: 'Ferrovore', desc: 'Absorber 500 minerai de fer.', stat: 'absorbed.minerai_fer', want: 500, reward: { fer: 100 } },
  { id: 'p_assaut5', name: 'Tenir bon', desc: 'Survivre à 5 assauts.', stat: 'wavesSurvived', want: 5, reward: { biomasse: 200 } },
  { id: 'p_chit300', name: 'Chitinier', desc: 'Fabriquer 300 chitine.', stat: 'produced.chitine', want: 300, reward: { or: 60 } },
  { id: 'p_tues250', name: 'Fléau', desc: 'Tuer 250 humains.', stat: 'humansKilled', want: 250, reward: { chitine: 60 } },
  { id: 'p_stade3', name: 'Ganglion', desc: 'Atteindre le stade Ganglion.', stat: 'stage', want: 3, reward: { biomasse: 300 } },
  { id: 'p_bastion1', name: 'Brèche', desc: 'Détruire un bastion.', stat: 'bastions', want: 1, reward: { chitine: 100 } },
  { id: 'p_site4', name: 'Maître des lieux', desc: 'Capturer 4 sites de la carte.', stat: 'sitesCaptured', want: 4, reward: { ichor: 8, adn: 2 } },
  { id: 'p_assaut15', name: 'Endurant', desc: 'Survivre à 15 assauts.', stat: 'wavesSurvived', want: 15, reward: { or: 150 } },
  { id: 'p_bastion3', name: 'Siège mené', desc: 'Détruire 3 bastions.', stat: 'bastions', want: 3, reward: { neurogel: 40, adn: 3 } },
  { id: 'p_tues1000', name: 'Extermination', desc: 'Tuer 1000 humains.', stat: 'humansKilled', want: 1000, reward: { ichor: 10, adn: 3 } },
  { id: 'p_assaut30', name: 'Inébranlable', desc: 'Survivre à 30 assauts.', stat: 'wavesSurvived', want: 30, reward: { neurogel: 80, adn: 3 } },
  // contenu-01 : milieu et fin de partie (v: 2). Aucune récompense en biomasse.
  { id: 'p_pousse1500', v: 2, name: 'Toile vivante', desc: 'Faire pousser 1500 tuiles de tentacule.', stat: 'segmentsGrown', want: 1500, reward: { fer: 200 } },
  { id: 'p_evo12', v: 2, name: 'Lignée riche', desc: 'Acquérir 12 évolutions.', stat: 'evolutions', want: 12, reward: { or: 120 } },
  { id: 'p_tues500', v: 2, name: 'Hécatombe', desc: 'Tuer 500 humains.', stat: 'humansKilled', want: 500, reward: { or: 150 } },
  { id: 'p_methane500', v: 2, name: 'Souffle lourd', desc: 'Absorber 500 méthane.', stat: 'absorbed.methane', want: 500, reward: { chitine: 120 } },
  { id: 'p_gel300', v: 2, name: 'Neurochimiste', desc: 'Fabriquer 300 neurogel.', stat: 'produced.neurogel', want: 300, reward: { or: 150 } },
  { id: 'p_adapt3', v: 2, name: 'Chair changeante', desc: 'Prendre 3 adaptations.', stat: 'adaptations', want: 3, reward: { neurogel: 40 } },
  { id: 'p_puls3', v: 2, name: 'Instinct sûr', desc: 'Assouvir 3 pulsions.', stat: 'pulsions', want: 3, reward: { chitine: 100 } },
  { id: 'p_poste12', v: 2, name: 'Terre brûlée', desc: 'Détruire 12 avant-postes.', stat: 'outpostsDestroyed', want: 12, reward: { chitine: 150 } },
  { id: 'p_assaut20', v: 2, name: 'Vétéran', desc: 'Survivre à 20 assauts.', stat: 'wavesSurvived', want: 20, reward: { chitine: 150, adn: 2 } },
  { id: 'p_stade4', v: 2, name: 'Cortex', desc: 'Atteindre le stade Cortex.', stat: 'stage', want: 4, reward: { ichor: 4, adn: 2 } },
  { id: 'p_ichor30', v: 2, name: 'Sang des mondes', desc: "Absorber 30 ichor avec tes tentacules.", stat: 'absorbed.ichor', want: 30, reward: { neurogel: 60 } },
  { id: 'p_puls7', v: 2, name: 'Sans relâche', desc: 'Assouvir 7 pulsions.', stat: 'pulsions', want: 7, reward: { ichor: 4 } },
];

// ============================================================ milieu de partie (contenu-01)
/** Interrupteurs de mesure : le bot les coupe avec --sans-milieu. Toujours vrais en jeu. */
export const MILIEU = { adaptations: true, pulsions: true, paliers2: true };

export interface AdaptDef { name: string; desc: string; mods: Partial<Mods> }
export const ADAPT_RULES = {
  /** première offre quand `fromWave` assauts sont survécus, puis une tous les `every`, au plus `max` par planète. */
  fromWave: 4, every: 4, max: 5,
  /** chaque adaptation prise grossit le budget des assauts de cette part (les humains s'adaptent aussi). */
  budgetPer: 0,
};
export const ADAPTS: Record<string, AdaptDef> = {
  a_griffes: { name: 'Griffes longues', desc: 'Tes créatures frappent 15 % plus fort.', mods: { creatureDamage: 0.15 } },
  a_cuir:    { name: 'Cuir épais', desc: 'Tes créatures ont 15 % de vie en plus.', mods: { creatureHp: 0.15 } },
  a_dards:   { name: 'Dards nerveux', desc: 'Épines, cracheurs et aiguillons tirent 12 % plus vite.', mods: { fireRate: 0.12 } },
  a_oeil:    { name: 'Œil profond', desc: 'Tes organes de défense portent 10 % plus loin.', mods: { organRange: 0.1 } },
  a_ecorce:  { name: 'Écorce dense', desc: 'Organes et tentacules ont 15 % de vie en plus.', mods: { organHp: 0.15 } },
  a_veines:  { name: 'Veines souples', desc: 'Les paquets circulent 15 % plus vite.', mods: { flowSpeed: 0.15 } },
  a_bouches: { name: 'Bouches avides', desc: 'Arbres et gisements sont absorbés 15 % plus vite.', mods: { absorbRate: 0.15 } },
  a_sobre:   { name: 'Chair sobre', desc: "L’infestation brûle 12 % de biomasse en moins.", mods: { upkeep: -0.12 } },
  a_ponte:   { name: 'Ponte hâtive', desc: 'Couveuses et matrices incubent 20 % plus vite.', mods: { hatch: 0.2 } },
  a_glandes: { name: 'Glandes vives', desc: 'Digesteurs et glandes travaillent 20 % plus vite.', mods: { plantRate: 0.2 } },
  a_terne:   { name: 'Peau terne', desc: "La colonie te remarque moins : l’alerte baisse de 8 %.", mods: { stealth: -0.08 } },
  a_fouet:   { name: 'Fouet nerveux', desc: 'Le fouet du cerveau frappe 30 % plus fort et le cerveau se régénère 50 % plus vite.', mods: { lash: 0.3, brainRegen: 0.5 } },
};
export const ADAPT_ORDER = Object.keys(ADAPTS);

export interface PulsionDef {
  id: string; name: string; desc: string;
  stat: PalierStat; want: number; ticks: number;
  minStage: number; maxStage?: number;
  reward: Cost;
}
export const PULSION_RULES = {
  /** pas de pulsion avant ce numéro d'assaut (waves.number). */
  fromWave: 3,
  /** repos entre deux pulsions ; nouvel essai si aucune n'est possible. */
  rest: 150 * TPS, retry: 60 * TPS,
  /** série : chaque réussite d'affilée ajoute serieBonus à la récompense, jusqu'à serieMax réussites comptées. */
  serieBonus: 0.1, serieMax: 5,
};
export const PULSIONS: PulsionDef[] = [
  { id: 'u_chasse',  name: 'Faim de chair',      desc: 'Dévorer 8 animaux.',        stat: 'animalsEaten', want: 8, ticks: 5 * 60 * TPS, minStage: 1, maxStage: 2, reward: { fer: 40 } },
  { id: 'u_pousse',  name: "Envie d’espace",     desc: 'Pousser 150 tuiles de tentacule.', stat: 'segmentsGrown', want: 150, ticks: 5 * 60 * TPS, minStage: 1, maxStage: 3, reward: { fer: 50 } },
  { id: 'u_fer',     name: 'Soif de fer',        desc: 'Absorber 375 minerai de fer.', stat: 'absorbed.minerai_fer', want: 375, ticks: 6 * 60 * TPS, minStage: 2, maxStage: 3, reward: { or: 30 } },
  { id: 'u_sang',    name: 'Soif de sang',       desc: 'Tuer 38 humains.',          stat: 'humansKilled', want: 38, ticks: 6 * 60 * TPS, minStage: 2, maxStage: 3, reward: { chitine: 30 } },
  { id: 'u_chitine', name: 'Envie de carapace',  desc: 'Fabriquer 150 chitine.',    stat: 'produced.chitine', want: 150, ticks: 6 * 60 * TPS, minStage: 2, maxStage: 3, reward: { or: 40 } },
  { id: 'u_site',    name: 'Appel des reliques', desc: 'Capturer un site de la carte.', stat: 'sitesCaptured', want: 1, ticks: 8 * 60 * TPS, minStage: 2, reward: { ichor: 2, adn: 1 } },
  { id: 'u_poste',   name: 'Rage de conquête',   desc: 'Détruire un avant-poste.',  stat: 'outpostsDestroyed', want: 1, ticks: 8 * 60 * TPS, minStage: 3, reward: { neurogel: 15 } },
  { id: 'u_gel',     name: 'Fièvre nerveuse',    desc: 'Fabriquer 120 neurogel.',   stat: 'produced.neurogel', want: 120, ticks: 6 * 60 * TPS, minStage: 3, reward: { ichor: 1 } },
  { id: 'u_methane', name: 'Souffle chaud',      desc: 'Absorber 200 méthane.',     stat: 'absorbed.methane', want: 200, ticks: 6 * 60 * TPS, minStage: 3, reward: { chitine: 40 } },
  { id: 'u_carnage', name: 'Frénésie',           desc: 'Tuer 80 humains.',          stat: 'humansKilled', want: 80, ticks: 6 * 60 * TPS, minStage: 4, reward: { ichor: 2, adn: 1 } },
];
