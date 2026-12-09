/**
 * VORACINE : contrat partagé de la simulation.
 *
 * Règles pour tout le dossier src/sim :
 *  - aucun accès au DOM, à Date, à Math.random (utiliser rng.ts) ;
 *  - tout l'état vit dans GameState et doit rester sérialisable par save.ts
 *    (objets simples, tableaux, Map, Set, Uint8Array, Uint16Array) ;
 *  - coordonnées en tuiles ; les tuiles ont des coordonnées entières, les unités
 *    mobiles des coordonnées flottantes (le centre de la tuile (x,y) est x+0.5,y+0.5) ;
 *  - le temps est compté en tics, TPS tics par seconde.
 */

export const TPS = 30;
export const CHUNK = 32;

/** Clé numérique d'une tuile, valable pour |x|,|y| < 32768. */
export const tkey = (x: number, y: number): number => (x + 32768) * 65536 + (y + 32768);
export const tkeyX = (k: number): number => Math.floor(k / 65536) - 32768;
export const tkeyY = (k: number): number => (k % 65536) - 32768;
export const ckey = (cx: number, cy: number): string => cx + ',' + cy;

export interface Pt { x: number; y: number }

// ---------------------------------------------------------------- matières
export type ItemId =
  | 'biomasse' | 'minerai_fer' | 'minerai_or' | 'fer' | 'or' | 'methane' | 'ichor'
  /** matières composées, fabriquées par une glande de synthèse. */
  | 'chitine' | 'neurogel'
  /** ADN fossile : matière rare gagnée sur les humains et les sites, dépensée en rangs d'organes (voir ADN dans content.ts). */
  | 'adn';
export type Stock = Record<ItemId, number>;
export type Cost = Partial<Record<ItemId, number>>;

// ---------------------------------------------------------------- monde
export const enum Terrain { Sol = 0, Roche = 1, Eau = 2, /** volcan : coulée de lave, infranchissable pour tout le monde */ Lave = 3 }
export const enum NodeKind {
  Aucun = 0, Arbre = 1, GisementFer = 2, GisementOr = 3, EventMethane = 4, VeineIchor = 5,
  /** fragments célestes de la Pluie de météores (temporaires, voir meteores.ts) : ichor, neurogel, or. */
  FragmentIchor = 6, FragmentNeurogel = 7, FragmentOr = 8,
}

/** Données pures d'un morceau : résultat déterministe de (graine, cx, cy). */
export interface Chunk {
  cx: number; cy: number;
  terrain: Uint8Array;     // CHUNK*CHUNK, index = ly*CHUNK+lx, valeurs Terrain
  nodeKind: Uint8Array;    // valeurs NodeKind
  nodeAmount: Uint16Array; // quantité restante (0 si aucun nœud)
}

// ---------------------------------------------------------------- tentacules
export interface Segment {
  x: number; y: number;
  /** clé du segment parent (vers le cerveau), ou -1 si le parent est le cerveau-mère. */
  parent: number;
  hp: number; maxHp: number;
  /** nombre total de paquets passés : fait grossir le segment. */
  flowed: number;
  /** grosseur 1..3, dérivée de flowed ; plus gros = plus rapide et plus solide. */
  level: number;
  /** paquet en transit sur ce segment, ou null. */
  item: ItemId | null;
  /** avancement du paquet (tics) vers le parent. */
  progress: number;
  /** vrai si le segment est posé sur un nœud qu'il absorbe. */
  rooted: boolean;
  /** tics avant la prochaine absorption (si rooted). */
  absorbTimer: number;
  /** faux si le chemin vers le cerveau est coupé : le segment dépérit. */
  connected: boolean;
  /** id de l'organe en ligne posé sur ce segment (digesteur, glande, vortex), ou 0. */
  organ: number;
  /** tourniquet pour alterner entre les enfants qui veulent entrer. */
  rr: number;
  /** vrai si le segment a été poussé par un nodule : il se rétracte seul une fois inutile. */
  auto?: boolean;
  /** vrai pour la racine d'un tentacule parti de l'Arche volante (parent -1 comme au cerveau, mais relié seulement tant que l'Arche plane au-dessus). */
  ancre?: boolean;
  /** vrai si le segment fait partie d'une liane de Pont aérien : fragile, jamais plus gros, visible des seuls tireurs antiaériens (voir pont.ts). */
  aerien?: boolean;
}

/** Une pousse en cours : les tuiles de path sont créées une à une. */
export interface GrowthJob {
  id: number;
  path: Pt[];       // tuiles à créer, dans l'ordre ; path[0] est adjacente à fromKey
  index: number;    // prochaine tuile à créer
  progress: number; // tics accumulés pour la tuile courante
  fromKey: number;  // clé du segment d'origine, ou -1 si on part du cerveau
  /** clé du segment à rejoindre à la fin de la pousse (voir GrowthPlan.join). */
  join?: number;
  /** pousse lancée par un nodule (ses segments porteront auto), et id de ce nodule. */
  auto?: boolean;
  owner?: number;
  /** pousse partie de l'Arche volante (fromKey vaut -1, mais le premier segment est une racine d'Arche). */
  ancre?: boolean;
  /** multiplicateur de TENTACLE.cost payé par tuile au lancement (absent : ancienne sauvegarde, mods.growthCost courant). */
  mult?: number;
  /** banquise : rang de la première tuile du chemin hors du tapis au lancement (le grand froid ralentit la pousse à partir de là). */
  dehors?: number;
}

/**
 * Pousse récente (droit à l'erreur, voir ANNULATION) : tic de naissance du segment,
 * multiplicateur de TENTACLE.cost payé pour lui, id de la pousse (GrowthJob.id) qui l'a créé.
 */
export type YoungSeg = [born: number, mult: number, job: number];

// ---------------------------------------------------------------- organes
export type OrganId =
  | 'digesteur' | 'epine' | 'paroi' | 'couveuse' | 'cracheur' | 'aiguillon'
  | 'glande' | 'vortex' | 'matrice' | 'nodule' | 'nid' | 'mycelium'
  /** économie (sim-04) : poche de réserve, relève le seuil de pourrissement. */
  | 'poche'
  /** tapis : étale le tapis vivant autour de lui sans être un segment. */
  | 'spawner'
  /** siège (sim-07) : bombarde, ne tire que sur les structures humaines. */
  | 'bombarde'
  /** ailes : éclosion de créatures volantes (libellule, guêpe cracheuse). */
  | 'ruche'
  /** terriers : fouisseuse (passe sous terre) et bombe vivante (kamikaze). */
  | 'terrier'
  /** méga-bibittes (stade 4) : léviathan ailé, béhémoth. */
  | 'cocon_royal'
  /** volants lourds (stade 4) : frelons de siège et Porte-nuée. */
  | 'aerodrome'
  /** nuit : branche creuse où dorment les noctules (voir noctule.ts). */
  | 'perchoir'
  /** nuit : excroissance bioluminescente qui attire les humains hors de leur chemin (voir fanal.ts). */
  | 'fanal'
  /** ruche flottante : s'élève une fois mûre et dérive où le joueur la mène (voir ruche.ts). */
  | 'ruchevol'
  /** défense volante : ballon de gaz qui flotte, crache des filaments collants sur les volants humains (voir vessie.ts). */
  | 'vessie'
  /** défense antiaérienne à longue portée : grappes d'épines en cloche (voir lanceCiel.ts). */
  | 'lanceciel'
  /** défense volante : nid qui garde une méduse flottante, ne touche que l'air. */
  | 'meduse'
  /** nid qui entretient des ouvrières ailées : soin, chantier, coupures. */
  | 'ouvrieres'
  /** pont aérien : ballon de chair qui porte une liane par-dessus un obstacle (voir pont.ts). */
  | 'pont'
  /** merveille (stade 4) : l'Arbre-monde, unique par planète (voir ARBRE et arbre.ts). */
  | 'arbremonde'
  /** méga aquatique (stade 4) : se pose au bord d'un grand lac, couve le Kraken des lacs (voir kraken.ts). */
  | 'abysse'
  /** merveille volante (stade 4) : chantier au sol, puis île de chair qui plane et sert d'ancre mobile (voir ARCHE et arche.ts). */
  | 'arche';

/**
 * Arche volante (voir ARCHE et sim/arche.ts) : la merveille une fois achevée. Elle vit dans GameState.arche, sans organe au sol.
 * Position (centre de tuile), hauteur d'envol, destination, vie, dernier volée de dards, tuile d'ancrage appliquée au réseau.
 */
export interface ArcheEtat {
  x: number; y: number;
  /** envol de 0 (au sol) à 1 (en l'air, mobile et ancre du réseau) */
  z: number;
  hp: number; maxHp: number;
  /** destination (tuile), absente si elle stationne */
  tx?: number; ty?: number;
  /** tics avant la prochaine volée de dards, dernier dard (lieu d'impact, tics restants : rendu) */
  cd: number; dx: number; dy: number; dt: number;
  /** tuile d'ancrage prise en compte par le réseau (le tapis est refait quand elle change) */
  gx: number; gy: number;
}

/** Ruche flottante en l'air (voir RUCHE et sim/ruche.ts) : position, hauteur d'envol, destination, vie. */
export interface Ruche {
  x: number; y: number; hp: number;
  /** envol de 0 (au sol) à 1 (en l'air, mobile) */
  z: number;
  /** destination (tuile), absente si elle stationne */
  tx?: number; ty?: number;
  /** tics avant le prochain dard */
  cd: number;
  /** dernier dard : lieu d'impact et tics restants (rendu) */
  dx: number; dy: number; dt: number;
  /** point d'attache du fil de soie : l'élément relié le plus proche (recalculé de temps en temps) */
  ax: number; ay: number;
  /** distance maximale (tuiles) atteinte depuis la souche */
  max: number;
}

/** Vessie-sentinelle en l'air (voir VESSIE et sim/vessie.ts) : position, hauteur d'envol, destination, vie, filaments. */
export interface Vessie {
  x: number; y: number; hp: number;
  /** envol de 0 (au sol) à 1 (en l'air, mobile) */
  z: number;
  /** destination (tuile), absente si elle stationne */
  tx?: number; ty?: number;
  /** tics avant la prochaine salve de filaments */
  cd: number;
  /** dernière salve : ids des volants collés et tics restants (rendu) */
  tg: number[]; dt: number;
  /** point d'attache du cordon : l'élément relié le plus proche (recalculé de temps en temps) */
  ax: number; ay: number;
  /** distance maximale (tuiles) atteinte depuis la souche */
  max: number;
}

/** Méduse d'un nid de méduse-sentinelle (voir MEDUSE) : position au sol, vie, tics avant d'être refaite. */
export interface Meduse {
  x: number; y: number; hp: number;
  /** tics avant la naissance d'une nouvelle méduse (hp <= 0), 0 tant qu'elle vit. */
  re: number;
  /** tics pendant lesquels les filaments restent éclairés après une touche (rendu). */
  zap: number;
  /** tics avant la prochaine touche des filaments. */
  cd: number;
  /** id du volant visé, 0 si elle rentre. */
  tg: number;
  /** vrai tant que la prochaine naissance se paie (après une mort) ; absent pour la première, offerte. */
  rb?: true;
}

/**
 * Ouvrière ailée d'un nid d'ouvrières (voir OUVRIERES). `m` : 0 au nid, 1 en route, 2 au travail, 3 de retour.
 * `k` : tâche (1 soin, 2 chantier, 3 coupure), `c` : clé de la cible (id d'organe, ou clé du segment coupé), `tx` `ty` : où elle va.
 * `t` : tics de travail écoulés (coupure). hp <= 0 : morte, `re` tics avant la prochaine naissance.
 */
export interface Ouvriere {
  x: number; y: number; hp: number;
  m: 0 | 1 | 2 | 3;
  k: 0 | 1 | 2 | 3;
  c: number; tx: number; ty: number; t: number;
  re: number;
  /** vrai tant que la prochaine naissance se paie (après une mort) ; absent pour la première couvée, offerte. */
  rb?: true;
}

/** Vol d'un ballon de Pont aérien : la rive visée, tics restants, durée totale, tuiles de liane payées au lancement. */
export interface PontVol { tx: number; ty: number; t: number; n: number; p: number }

/** Grappe d'épines du lance-ciel en vol : part de (x0, y0), retombe sur (x1, y1) (suit la cible `tid` tant qu'elle vit) ; `t` tics écoulés sur `dur`, `d` dégâts. */
export interface Lance { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; tid: number; d: number }

/** Fusée éclairante en vol (voir sim/fusee.ts) : part de (x0, y0), éclate en (x, y) ; `t` tics écoulés depuis le tir. */
export interface Fusee { x0: number; y0: number; x: number; y: number; t: number }

/** Fanal (voir sim/fanal.ts) : `pv` et `depuis` mesurent les dégâts reçus sur une fenêtre ; `calme` : tic jusqu’auquel il est éteint (touché fort) ; `on` : allumé au dernier tic. */
export interface FanalEtat { pv: number; depuis: number; calme: number; on: boolean }

export interface Organ {
  id: number; type: OrganId;
  x: number; y: number;
  hp: number; maxHp: number;
  /** vrai si relié au réseau vivant (sur le tapis connecté). Sinon inactif. */
  connected: boolean;
  /** minuterie d'usage général (rechargement, incubation, digestion). */
  cooldown: number;
  /** lance-ciel : tics de bulbe qui se contracte avant le tir (absent : au repos), et dernier angle de visée (radians). */
  charge?: number; aim?: number;
  /** tics restants avant la fin de la pousse de l'organe (0 = actif). */
  building: number;
  /** digesteur, glande : débit réglé par le joueur, entre 0 et OrganDef.maxRate unités par seconde (absent = maxRate). */
  rate?: number;
  /** glande : index dans RECIPES (absent = 0). Digesteur : index dans DIGESTS, ou -1 / absent = tout minerai disponible. */
  recipe?: number;
  /** unités réellement traitées pendant la dernière seconde écoulée (pour l'affichage). */
  actual?: number;
  /** pourquoi l'organe ne tourne pas à son débit : matière manquante, réserve de biomasse atteinte, coupé du réseau. */
  idle?: 'stock' | 'reserve' | 'coupe' | null;
  /** (interne) unités traitées depuis le début de la seconde en cours. */
  done?: number;
  /** nodule : cibles à ignorer un moment (clé de tuile -> tic jusqu'auquel l'ignorer). */
  avoid?: Record<string, number>;
  /** sim-06 : couveuse, matrice : consigne des créatures écloses (absent = 'chasse'). */
  posture?: PostureId;
  /** sim-06 : couveuse, matrice : créature à faire éclore (absent = OrganDef.spawn), parmi OrganDef.spawns. */
  hatch?: CreatureId;
  /** couveuse, matrice : drapeau propre (tuile). Ses créatures en Chasse et en Assaut le suivent à la place du drapeau général ; absent : drapeau général. */
  drapeau?: Pt;
  /** cocon royal : vrai quand la longue couvaison du Serpent céleste a eu lieu (l'éclosion suit). */
  couve?: boolean;
  /** nid de méduse-sentinelle : la méduse qu'il garde (absente avant sa première naissance). */
  med?: Meduse;
  /** nid d'ouvrières : ses ouvrières (absentes avant le premier tic de travail du nid). */
  ouv?: Ouvriere[];
  /** pont aérien : le vol en cours (absent : au repos). */
  pont?: PontVol;
  /** ruche flottante : la ruche en l'air (absente avant le premier tic de l'organe mûr). */
  ruche?: Ruche;
  /** Vessie-sentinelle : le ballon en l'air (absent avant le premier tic de l'organe mûr). */
  vessie?: Vessie;
  /** Fanal : état de la lumière-leurre (absent avant le premier tic de l'organe achevé). */
  fanal?: FanalEtat;
  /** Zeppelin-forteresse : tic jusqu'auquel l'organe est éclairé par le projecteur (il encaisse davantage de dégâts) ; absent : dans l'ombre. */
  lit?: number;
  /** tic de la pose (droit à l'erreur, voir ANNULATION) ; absent = ancienne sauvegarde, jamais remboursé en entier. */
  born?: number;
}

// ---------------------------------------------------------------- vivant mobile
export type AnimalId = 'chevreuil' | 'vache';
export interface Animal {
  id: number; type: AnimalId; x: number; y: number;
  tx: number; ty: number; // destination d'errance
  wait: number;
}

export type CreatureId = 'rampant' | 'broyeur' | 'colosse'
  // sim-06 : rôles (tir à distance contre l'air, chasseur des humains dangereux)
  | 'cracheuse' | 'veilleur'
  // ailes : volantes (rapide, à distance) ; méga-bibittes (une seule en vie de chaque)
  | 'libellule' | 'guepe' | 'leviathan' | 'behemoth' | 'reine' | 'frelon' | 'portenuee' | 'serpent' | 'kraken' | 'tempete' | 'nueemere'
  // escadrille de l'Aérodrome : libellule irisée (éclaireuse) et scarabée-bombardier
  | 'irisee' | 'scarabee' | 'meduseceleste'
  // nuit : chauve-souris organique du Perchoir (dort le jour, chasse la nuit)
  | 'noctule'
  // terriers et nuée : fouisseuse (sous terre), bombe vivante (kamikaze), moucheron (nuée qui ralentit)
  | 'fouisseuse' | 'bombe' | 'moucheron'
  // Arbre-monde : spore ailée gratuite et éphémère (voir ARBRE.volee)
  | 'spore';
/** sim-06 : consigne d'une couveuse ou d'une matrice, suivie par les créatures qu'elle a fait éclore. */
export type PostureId = 'chasse' | 'garde' | 'escorte' | 'siege';
export interface Creature {
  id: number; type: CreatureId; x: number; y: number;
  hp: number; maxHp: number; cooldown: number;
  /** cible courante : id d'un humain ou d'un avant-poste, 0 si aucune. */
  target: number;
  /** id de la couveuse ou de la matrice qui l'a fait éclore (chacune entretient les siennes). */
  home?: number;
  /** sim-06 : vrai pendant le repli vers le foyer (vie sous 30 %, jusqu'à 80 %). */
  retreat?: boolean;
  /** fouisseuse : vrai tant qu'elle creuse (invisible et intouchable, voir CREATURE_RULES.burrow). */
  burrow?: boolean;
  /** fouisseuse : vrai tant que son premier coup, en surgissant, n'est pas parti. */
  ambush?: boolean;
  /** bombe vivante : tics avant l'explosion une fois la mèche allumée (absent : pas allumée). */
  fuse?: number;
  /** filet : tics restants pendant lesquels la créature volante, clouée au sol, ne bouge ni ne tire (lance-filets). */
  net?: number;
  /** harpon : tics restants pendant lesquels la méga touchée avance à moitié moins vite (chasseur de colosses). */
  harpon?: number;
  /** renifleur : tics restants pendant lesquels une fouisseuse sous terre est révélée (visible et touchable). */
  revealed?: number;
  /** Reine des tempêtes : minuterie des éclairs, cyclone en cours, dernier éclair (voir tempete.ts). */
  tp?: TempeteEtat;
  /** Nuée-mère : cycle croisière / largage, vie au tic précédent (voir nueemere.ts). */
  nm?: NueeEtat;
  /** reine-mère : tics avant la prochaine ponte d'un rampant. */
  lay?: number;
  /** rampant pondu : id de la reine-mère qui l'a pondu (elle plafonne sa ponte). */
  mother?: number;
  /** spore de l'Arbre-monde : tics de vie restants, elle s'éteint à zéro. */
  ttl?: number;
  /** Serpent céleste : cap, plongeon en cours et anneaux du corps (voir serpent.ts). */
  sp?: SerpentEtat;
  /** Kraken des lacs : route à la nage, tentacules, ordre du joueur (voir kraken.ts). */
  kr?: KrakenEtat;
  /** scarabée-bombardier : tics de recharge restants une fois sa bombe lâchée ; il rentre au foyer, et ne compte qu'une fois près de lui (absent : armé). */
  rec?: number;
  /** méduse céleste : point de dérive visé, tics avant le prochain soin et la prochaine paralysie (voir meduseCeleste.ts). */
  cel?: { x: number; y: number; soin: number; para: number };
  /** noctule : vrai tant qu'elle dort suspendue sous son perchoir (inactive, à l'abri : ni visible des tirs ni touchable). */
  perche?: boolean;
  /** noctule : tic jusqu'auquel elle est éblouie par un projecteur humain (elle fuit la lumière et ne mord pas). */
  ebl?: number;
}

/** Bombe d'acide en vol : part de (x0, y0), tombe sur (x1, y1) ; `t` tics écoulés sur `dur`. */
export interface Bombe { x0: number; y0: number; x1: number; y1: number; t: number; dur: number }
/** Flaque d'acide au sol : centre, rayon (tuiles), tics restants et durée totale. */
export interface Flaque { x: number; y: number; r: number; ttl: number; max: number }

/**
 * Serpent céleste : `ha` cap (radians), `dive` tics de plongeon restants (0 : il vole), `len` durée totale du plongeon,
 * `imp` tics avant l'impact (absent une fois passé), `ring` positions (x, y) à plat des anneaux derrière la tête, de la tête vers la queue.
 */
export interface SerpentEtat { ha: number; dive: number; len: number; imp?: number; ring: number[] }

/**
 * Kraken des lacs. `route` : points d'eau (x, y à plat, de l'arrivée vers le départ : on dépile par la fin) ; `ord` : lac où le joueur l'envoie
 * (tuile d'eau) ; `up` : tic jusqu'auquel il reste hors de l'eau ; `ta` : tentacules, 5 nombres chacun [mode, x, y, t0, id]
 * (mode 0 : au repos, 1 : jaillit sur un humain saisi (id), 2 : fouette (x, y)), x et y du but, t0 tic du geste ; `pl` : tic du prochain calcul de route.
 * `ig` : id d'un humain qu'aucune route n'atteint, ignoré jusqu'à `igt`.
 */
export interface KrakenEtat {
  route: number[]; ord?: { x: number; y: number }; up: number; ta: number[]; pl: number; ig?: number; igt?: number; ha: number;
}

/**
 * Nuée-mère : `ph` tics restants de la phase en cours, `ouv` vrai pendant le largage (ventre ouvert), `ec` tics avant la prochaine salve,
 * `salve` numéro de la salve (donne le frelon), `pv` sa vie au tic précédent (les dégâts reçus sont modulés selon la phase).
 */
export interface NueeEtat { ph: number; ouv: boolean; ec: number; salve: number; pv: number }

/**
 * Reine des tempêtes : `ecl` tics avant le prochain éclair, `pv` sa vie au tic précédent (les dégâts reçus pendant la recharge du
 * Cyclone sont aggravés), `cy` le cyclone en cours (centre, direction unitaire, tics restants), `arc` le dernier éclair pour le rendu
 * (tic, graine du tracé, genre 0 : orage, 1 : givre, 2 : volcanique, points (x, y) à plat de la chaîne, du premier impact au dernier).
 */
export interface TempeteEtat {
  ecl: number; pv: number;
  cy?: { x: number; y: number; dx: number; dy: number; t: number };
  arc?: { t: number; n: number; k: number; p: number[] };
}

export type HumanId = 'soldat' | 'incinerateur' | 'marcheur' | 'drone' | 'titan'
  // sim-01 : unités à tactique propre (voir HumanDef.role)
  | 'eclaireur' | 'sapeur' | 'artilleur' | 'barge'
  // riposte : lance-filets (anti-aérien) et chien renifleur (révèle les fouisseuses)
  | 'lancefilets' | 'renifleur'
  // riposte aux méga-bibittes : chasseur de colosses (lance-harpon)
  | 'chasseur'
  // anti-masse : cône de flammes au sol, réservoir qui explose (voir LANCEFLAMMES)
  | 'lanceflammes'
  // brouillage de phéromones : coupe drapeaux et postures autour de lui (voir BROUILLEUR)
  | 'brouilleur'
  // BOSS : voir BossId
  | BossId
  // convoi de ravitaillement : camion blindé (jamais tiré dans un assaut, voir convoi.ts)
  | 'camion';
/** Identifiants des boss humains (ceux dont HUMANS[id].boss est vrai : voir `estBoss` dans content.ts). Ajouter un boss : l'ajouter ici. */
export type BossId = 'mecha' | 'croiseur' | 'zeppelin' | 'rouleau' | 'gyrodyne' | 'moissonneuse' | 'phare' | 'pompe' | 'regie' | 'portique' | 'excavatrice';
export interface Human {
  id: number; type: HumanId; x: number; y: number;
  hp: number; maxHp: number; cooldown: number;
  /** minuterie de recherche de cible (pour ne pas chercher à chaque tic). */
  retarget: number;
  /** cible courante, voir TargetRef. */
  target: TargetRef | null;
  /** tics avant que l'humain ne se replie (il quitte le champ de bataille sans être tué). Absent : valeur par défaut. */
  ttl?: number;
  // sim-01 : unités à tactique propre
  /** éclaireur : clé de tuile du segment visé au loin ; -1 = il a renoncé (bloqué) et marche vers le cerveau. */
  goal?: number;
  /** éclaireur : tics passés bloqué (eau, roche, paroi) sur la route de goal. */
  stuck?: number;
  // sim-02 : convoi de ravitaillement
  /** butin versé au stock à la mort (convoi) ; absent = aucun. */
  loot?: Cost;
  /** destination d'un humain de convoi : il y marche tout droit et disparaît à moins de 6 tuiles. */
  dest?: Pt;
  /** convoi de ravitaillement : numéro du convoi dont il fait partie (camion ou escorte) ; absent = humain ordinaire. */
  conv?: number;
  /** convoi : indice du prochain point de passage de la route du convoi, et tics passés bloqué. */
  wp?: number; jam?: number;
  /** Pluie de météores : id du fragment céleste que cette escouade va récupérer (elle y marche tout droit). */
  frag?: number;
  /** Kraken des lacs : tic jusqu'auquel un tentacule le tient (il ne bouge ni ne tire, voir kraken.ts). */
  pris?: number;
  /** sim-07 : contre-attaque de la forteresse, id de l'organe du joueur sur lequel il marche. */
  hunt?: number;
  /** sim-06 : vrai s'il est à plus de CREATURE_RULES.leash tuiles du tapis (les créatures en chasse ne le poursuivent pas) ; absent = à recalculer. */
  far?: boolean;
  /** lance-filets : tic avant lequel il ne peut pas tirer de fusée éclairante (recharge). Absent : prête. */
  fus?: number;
  /** Reine des tempêtes : tics restants de gel (éclair givré en blizzard), il marche bien plus lentement ; absent : pas gelé. */
  gel?: number;
  /** nuée : tics restants de ralentissement (piqûre de moucheron) ; absent ou 0 : marche normalement. */
  slow?: number;
  /** boss : minuteries du canon (mécha) ou des largages (croiseur), des pas (mécha) ou des bombes (croiseur). */
  cd2?: number; cd3?: number;
  /** Rouleau-forge : cd2 = tics restants de la phase, cd3 = 0 chauffe (blindé) ou 1 soupape ouverte ; cdp = tics avant le prochain écrasement ; hp0 = vie au tic précédent. */
  /** Moissonneuse-trancheuse : cd3 = phase (0 en chasse, 2 scie surchauffée, 3 départ), cd2 = tics de surchauffe restants, cdp = tics avant la prochaine coupe, cdn = tics de combat restants, goal = clé du segment visé (-1 : aucun), (bx, by) = sa position (affichage du trait rouge), drops = coupes dans la fenêtre en cours, bombs = coupes dans la série, sx = tic du début de la fenêtre, sy = meilleure distance à la branche visée, st = tics de détour par le champ de distance (0 : droit chemin). */
  /** Gyrodyne-faucheur : cd2 = tics restants de la phase, cd3 = phase (0 approche, 1 alerte, 2 passe, 3 stationnaire, 4 retrait, 5 départ), cdn = tics de combat restants avant qu'il reparte, drops = passes faites, (bx, by, ba) = départ et cap de la passe prévue, cdp = tics avant le prochain tir de la passe, hp0 = vie au tic précédent, sx = réserve du blindage composite (PV de dégâts encore encaissables), al = 1 sous le seuil de rage. */
  /** croiseur : largages déjà faits ; bombes restant à lâcher dans la passe en cours. */
  drops?: number; bombs?: number;
  /** croiseur : départ et cap de la passe de bombardement en cours. */
  bx?: number; by?: number; ba?: number;
  /** Zeppelin-forteresse : vie restante de chaque nacelle (index = nacelle ; 0 = détruite) et vie de l'enveloppe au tic précédent (sert à détourner les dégâts reçus vers les nacelles). */
  nac?: number[]; hp0?: number;
  /** Zeppelin : tics restants avant la chute des bombes (ombres d'alerte au sol) ; minuteries du projecteur et des canons des nacelles. */
  al?: number; cdp?: number; cdn?: number;
  /** Zeppelin : centre du cône du projecteur et organe suivi. */
  sx?: number; sy?: number; st?: number;
  /** Tour-phare : voir phare.ts pour les champs utilisés. */
  /** Régie-antenne : voir regie.ts pour les champs utilisés (cd3 phase, cd2 tics de phase, nac = [vie de l'antenne], hp0 et bq = blindage). */
  /** Portique-largueur : voir portique.ts pour les champs utilisés (cd3 phase, cd2 tics de phase, drops = largages faits, (sx, sy) = départ, pts = points de largage annoncés, hp0 et bq = blindage). */
  pts?: number[];
  /** Excavatrice-pilleuse : voir excavatrice.ts pour les champs utilisés (cd3 phase, cd2 tics de phase, cdp godet, bombs = racines creusées, goal, (bx, by) = racine visée, ba = distance au cerveau à ne plus dépasser, cuve = benne, hp0 et bq = blindage). */
  /** Pompe-vampire : contenu de la cuve et réserve de départ par matière (voir pompe.ts). */
  cuve?: number[];
  /** Moissonneuse-trancheuse : réserve de dégâts que son blindage encaisse encore (voir BOSS.moissonneuse.plafond). */
  bq?: number;
  /** parachutiste : tics restants de descente (il ne fait rien tant qu'il n'a pas atterri). */
  par?: number;
  /** méduse : tics restants de brûlure (filaments), le plus long l'emporte ; absent ou 0 : ne brûle pas. */
  brule?: number;
  /** libellule irisée : tics restants pendant lesquels cet humain est marqué (ses ennemis lui font un peu plus de dégâts). */
  mark?: number;
}

/** Désigne une chose attaquable de l'infestation. */
export type TargetRef =
  | { kind: 'cerveau' }
  | { kind: 'segment'; key: number }
  | { kind: 'organe'; id: number }
  | { kind: 'creature'; id: number };

/** Avant-poste humain : structure fixe qui tire et envoie des patrouilles. */
export interface Outpost {
  id: number; x: number; y: number;
  hp: number; maxHp: number; cooldown: number; spawnTimer: number;
  /** niveau 1..n selon la distance au point de chute. */
  level: number;
  /** absent = petit avant-poste ; les bastions et la forteresse sont les cibles de la conquête. */
  kind?: 'avant-poste' | 'bastion' | 'forteresse';
  /** structure humaine spéciale d'un site de la carte (voir sites.ts). */
  special?: 'antenne';
  /** forteresse invulnérable tant qu'il reste un bastion debout. */
  shielded?: boolean;
  /** minuterie des patrouilles (bastions et forteresse). */
  patrolTimer?: number;
  /** nombre de garnisons déjà sorties (la forteresse sort un titan de temps en temps). */
  sorties?: number;
  /** sim-02 : avant-poste largué par un incident (au plus trois vivants à la fois). */
  dropped?: boolean;
  /** sim-07 : hommes restant en garnison (bastion, forteresse) ; absent = réserve pleine (voir garrisonReserve). */
  reserve?: number;
  /** sim-07 : phase de la forteresse ouverte (1 : plus de 66 % de vie, 2 : jusqu'à 33 %, 3 : en dessous). */
  phase?: 1 | 2 | 3;
  /** sim-07 : tics avant le prochain homme regagné par la garnison laissée tranquille. */
  regen?: number;
  /** convoi de ravitaillement : nombre de convois arrivés ici (plafonné, voir CONVOI.renfort). */
  renfort?: number;
  /** baliste lourde forgée contre les méga-bibittes (bastion et forteresse, une fois pour toutes). */
  baliste?: boolean;
  /** baliste : tics avant le prochain trait. */
  baliCd?: number;
}

// ---------------------------------------------------------------- pluie de météores
/** Un impact prévu (tiré à l'annonce) : position (centre de tuile), tic de l'impact, vrai s'il est près de la colonie, vrai une fois produit. */
export interface ImpactMeteore { x: number; y: number; at: number; near: boolean; done: boolean; ang: number }
/** Un fragment céleste au sol : tuile, matière, tic d'apparition et de disparition. `rel` : un tentacule l'a déjà relié ; `squad` : une escouade est partie le chercher. */
export interface FragmentCeleste { id: number; x: number; y: number; kind: NodeKind; born: number; expire: number; rel?: boolean; squad?: boolean }
/** Pluie annoncée (phase 'annonce') ou en cours ('pluie'). */
export interface PluieEnCours { id: number; phase: 'annonce' | 'pluie'; startAt: number; endAt: number; impacts: ImpactMeteore[] }
export interface MeteoresState {
  /** tic à partir duquel une prochaine pluie peut être annoncée ; -1 : minuterie pas encore tirée (stade 2 non atteint). */
  next: number;
  /** pluies annoncées depuis le début (sert de numéro). */
  count: number;
  /** fragments reliés par un tentacule : haut fait Chasseur d'étoiles. */
  relies: number;
  /** fragments récupérés par les humains. */
  voles: number;
  cur?: PluieEnCours;
  frags: FragmentCeleste[];
}

/** Éclipse de la planète (voir eclipse.ts) : début et fin (tics) tirés du hachage, et phase : 0 programmée, 1 annoncée, 2 en cours, 3 terminée. */
export interface EclipseEtat { debut: number; fin: number; phase: 0 | 1 | 2 | 3 }

// ---------------------------------------------------------------- convoi de ravitaillement
/** Un convoi annoncé ou en route (voir convoi.ts). */
export interface ConvoiEnCours {
  id: number;
  /** annonce : tracé visible, rien ne roule encore ; route : les camions roulent. */
  phase: 'annonce' | 'route';
  /** tic du départ. */
  departAt: number;
  /** tracé (centres de tuiles), du point de départ à la destination, un point toutes les 3 tuiles environ. */
  route: Pt[];
  /** id du site (bastion ou forteresse) qui reçoit le renfort ; départ : id du site d'où il part, 0 si un bord de la carte. */
  to: number; from: number;
  /** nombre de camions et de soldats d'escorte au départ. */
  trucks: number; escort: number;
  /** côté annoncé (« nord », « sud-est »...), pour le message. */
  side: string;
  /** camions détruits, camions arrivés, butin déjà versé. */
  killed: number; arrived: number; loot: Cost;
}
export interface ConvoiState {
  /** tic à partir duquel un prochain convoi peut être annoncé ; -1 : minuterie pas encore tirée (stade 2 non atteint). */
  next: number;
  /** convois lancés depuis le début de la partie (sert de numéro). */
  count: number;
  /** convois entièrement détruits : haut fait Pillard. */
  pillages: number;
  cur?: ConvoiEnCours;
}

// ---------------------------------------------------------------- assauts
export interface WaveState {
  /** numéro du prochain assaut (1 = premier). */
  number: number;
  phase: 'calme' | 'assaut';
  /** tics avant le prochain assaut (phase calme). */
  timer: number;
  /** direction annoncée du prochain assaut, en radians. */
  dir: number;
  /** niveau d'alerte courant (recalculé régulièrement). */
  alerte: number;
  /** unités encore à faire apparaître pour l'assaut en cours. */
  queue: HumanId[];
  spawnTimer: number;
  /** tics entre deux apparitions de l'assaut en cours (calculé au début de l'assaut selon la taille de la file ; absent : WAVES.spawnEvery). */
  cadence?: number;
  /** portée de l'infestation dans la direction de l'assaut en cours (calculée au début de l'assaut). */
  reach?: number;
  /** id du bastion (ou de la forteresse) d'où partira l'assaut annoncé, 0 ou absent = aucun. */
  src?: number;
  // sim-02 : doctrines, tenaille, incidents
  /** doctrine de l'assaut annoncé (absent = 'standard'), tirée à l'annonce. */
  doctrine?: DoctrineId;
  /** tenaille : id du second bastion (ou de la forteresse) d'où sortira la moitié de l'assaut. */
  src2?: number;
  /** tenaille : direction du second front, en radians. */
  dir2?: number;
  /** numéro d'assaut pour lequel doctrine et mixSeed ont été tirés. */
  drawnFor?: number;
  /** graine du tirage de la composition de l'assaut annoncé (l'aperçu et l'assaut réel l'utilisent). */
  mixSeed?: number;
  /** boss de l'assaut annoncé (null = aucun), décidé une seule fois à l'annonce ; absent avant le tirage. */
  boss?: HumanId | null;
  /** le premier Mécha-goliath est déjà venu (ou décidé) : plus de Mécha anticipé. */
  mechaDone: boolean;
  /** incident surprise programmé dans le répit. */
  incident?: Incident;
  /** sim-07 : la forteresse a appelé à l'aide pendant un assaut ; le prochain répit sera raccourci. */
  hurry?: boolean;
}

/** sim-08 : épisodes météo des biomes. */
export type MeteoId = 'poussiere' | 'cendres' | 'crue' | 'orage' | 'blizzard' | 'eruption' | 'miasmes';
export type DoctrineId = 'standard' | 'raid' | 'incendie' | 'aerien' | 'blindes' | 'siege' | 'tenaille';
export type IncidentId = 'commando' | 'convoi' | 'largage';
export interface Incident {
  kind: IncidentId;
  /** tic où il se produit. */
  at: number;
  /** lieu : commando et convoi, mis à jour au moment où il se produit ; largage, point de chute. */
  x: number; y: number;
  /** vrai une fois produit. */
  done?: boolean;
  /** largage : tic où l'avant-poste apparaît (20 s après la chute). */
  appear?: number;
  /** convoi : le premier butin a été touché (événement convoiPille déjà émis). */
  looted?: boolean;
}

// ---------------------------------------------------------------- évolution
export interface Mods {
  growthSpeed: number;   // vitesse de pousse des tentacules
  flowSpeed: number;     // vitesse des paquets
  absorbRate: number;    // vitesse d'absorption
  organDamage: number;   // dégâts des organes de défense
  organHp: number;       // points de vie des organes et segments
  creatureHp: number;
  creatureDamage: number;
  growthCost: number;    // multiplicateur du coût de pousse
  upkeep: number;        // multiplicateur du métabolisme (plus petit = plus économe)
  organRange: number;    // portée des organes de défense
  brood: number;         // multiplicateur du plafond de créatures par couveuse / matrice
  brainRegen: number;    // régénération du cerveau
  brainDigest: number;   // vitesse de digestion du minerai brut par le cerveau
  sector: number;        // multiplicateur du rayon de secteur des nodules et des nids
  brainHp: number;       // multiplicateur des points de vie du cerveau
  lash: number;          // multiplicateur des dégâts du fouet du cerveau
  roots: number;         // tentacules en plus que le cerveau peut porter (0 de base)
  plantRate: number;     // vitesse des digesteurs et des glandes (1 de base)
  intake: number;        // multiplicateur du débit du cerveau (BRAIN.sizes intake), 1 de base
  // ---- sim-03 : voies d'évolution et gènes qui changent une règle
  // additifs (base 0) :
  thorns: number;        // dégâts rendus à un humain au sol qui frappe un segment de près (Ronces)
  tapisRadius: number;   // tuiles de tapis en plus autour des segments (Mycose)
  leech: number;         // vie rendue au cerveau par humain tué sur le tapis (Prédateur)
  deathBurst: number;    // dégâts de l'explosion d'une créature qui meurt (Spores de mort)
  slow: number;          // ralentissement des humains à pied sur le tapis (Tapis gluant)
  // multiplicatifs (base 1) :
  fungus: number;        // rendement des mycéliums
  hatch: number;         // vitesse d'incubation des couveuses et matrices
  hatchCost: number;     // coût en matières d'une éclosion
  fireRate: number;      // cadence de tir des épines, cracheurs et aiguillons
  wallHp: number;        // points de vie des parois (organes qui bloquent)
  corpse: number;        // biomasse rendue par une dépouille (borné à 0)
  corpseReach: number;   // portée à laquelle le tapis va chercher une dépouille
  stealth: number;       // multiplicateur de l'alerte calculée
  nidHeal: number;       // vitesse de soin des nids
  calm: number;          // durée du répit avant chaque assaut
  // ---- branche des bibittes (additifs, base 0)
  venom: number;         // dégâts des créatures en plus (0.1 = +10 %), en plus de creatureDamage
  plates: number;        // vie des créatures en plus (0.1 = +10 %), en plus de creatureHp
  wingSpeed: number;     // vitesse de plus des créatures volantes
  netShort: number;      // part de la durée des filets des lance-filets retirée (0.2 = 20 % plus courts)
  packBonus: number;     // dégâts en plus par autre créature qui attaque la même cible (0.02 = +2 %)
  // ---- ADN : rang (0 à 5) de chaque famille d'organes, additif, base 0 (voir ADN et rangAdn dans content.ts)
  adnEpine: number;      // Dards (épine)
  adnAiguillon: number;  // Dards du ciel (aiguillon, lance-ciel)
  adnAcide: number;      // Acides (cracheur, bombarde)
  adnFouet: number;      // Fouets (nodule, fouet du cerveau)
  adnParoi: number;      // Carapaces (paroi)
  // ---- fin sim-03
}

export interface EvolutionState {
  /** stade courant 1..4. */
  stage: number;
  /** ids des évolutions non répétables acquises. */
  done: string[];
  /** niveau de chaque mutation répétable. */
  levels: Record<string, number>;
  mods: Mods;
  /** l'eau / la roche deviennent traversables par les tentacules. */
  crossWater: boolean;
  crossRock: boolean;
}

// ---------------------------------------------------------------- événements / effets
/** Message de la simulation vers l'interface. Vidé par l'interface. */
export type SimEvent =
  | { type: 'adaptOffre'; a: string; b: string }
  | { type: 'adaptPrise'; id: string }
  | { type: 'pulsion'; etat: 'debut' | 'reussie' | 'ratee'; id: string; gain?: Cost }
  | { type: 'assautDebut'; number: number; doctrine?: DoctrineId }
  // sim-02 : doctrine tirée pour l'assaut à venir ; incident surprise ; premier butin d'un convoi
  | { type: 'assautAnnonce'; number: number; doctrine: DoctrineId; src: number; src2?: number; boss?: HumanId }
  | { type: 'incident'; kind: IncidentId; x: number; y: number }
  | { type: 'convoiPille'; x: number; y: number }
  /** convoi de ravitaillement : annoncé (x,y : départ, side : côté), parti, camion détruit (butin versé), arrivé à destination (renfort), terminé (bilan). */
  | { type: 'convoiAnnonce'; x: number; y: number; side: string; trucks: number }
  | { type: 'convoiDepart'; x: number; y: number }
  | { type: 'convoiCamion'; x: number; y: number; loot: Cost }
  | { type: 'convoiArrive'; x: number; y: number; camions: number; renfort: boolean }
  /** Pluie de météores : annoncée (x,y : impact le plus proche de la colonie), impact (cible : ce que le souffle a touché), fragment relié, fragment pris par les humains, fin. */
  | { type: 'meteoresAnnonce'; x: number; y: number; n: number }
  | { type: 'meteoresDebut' }
  | { type: 'meteoreImpact'; x: number; y: number; organes: number; segments: number; humains: number; postes: number }
  | { type: 'fragmentRelie'; x: number; y: number; kind: NodeKind; total: number }
  | { type: 'fragmentPris'; x: number; y: number }
  | { type: 'meteoresFin'; relies: number; pris: number; restants: number }
  /** Éclipse : annoncée (n : secondes avant le début), commence, finie. */
  | { type: 'eclipseAnnonce'; n: number }
  | { type: 'eclipseDebut' }
  | { type: 'eclipseFin' }
  | { type: 'convoiFin'; detruit: boolean; camions: number; tues: number; butin: Cost; bonus: Cost }
  | { type: 'assautFin'; number: number }
  | { type: 'stade'; stage: number }
  | { type: 'evolution'; id: string }
  | { type: 'cerveauTouche' }
  | { type: 'coupe'; x: number; y: number }
  /** une jonction a réussi (x,y : le segment rejoint), ou a été abandonnée en fin de pousse. */
  | { type: 'jonction'; x: number; y: number; kind: 'reconnecte' | 'raccourci' }
  | { type: 'jonctionRatee'; x: number; y: number }
  /** pont aérien : le ballon s'envole vers (x, y) ; la liane relie les deux rives ; le vol échoue (une liane coupée est l'événement 'coupe'). */
  | { type: 'pontVol'; x: number; y: number; tx: number; ty: number }
  | { type: 'pontRelie'; x: number; y: number; tx: number; ty: number; n: number }
  | { type: 'pontRate'; x: number; y: number }
  /** ruche flottante : elle s'élève (x, y), part vers (tx, ty), lâche un dard sur (tx, ty), ou s'écrase en (x, y). */
  | { type: 'rucheEnvol'; x: number; y: number }
  | { type: 'rucheVol'; x: number; y: number; tx: number; ty: number }
  | { type: 'rucheDard'; x: number; y: number; tx: number; ty: number }
  | { type: 'rucheChute'; x: number; y: number }
  /** Vessie-sentinelle : elle s'élève (x, y), part vers (tx, ty), crache des filaments sur n volants depuis (x, y), ou éclate en (x, y). */
  | { type: 'vessieEnvol'; x: number; y: number }
  | { type: 'vessieVol'; x: number; y: number; tx: number; ty: number }
  | { type: 'vessieFil'; x: number; y: number; n: number }
  | { type: 'vessieChute'; x: number; y: number }
  /** Fanal : il s'allume à la tombée de la nuit (x, y), ou s'éteint, touché fort (x, y). */
  | { type: 'fanalAllume'; x: number; y: number }
  | { type: 'fanalEteint'; x: number; y: number }
  /** Arche volante : elle s'élève (x, y), part vers (tx, ty), lâche un dard sur (tx, ty), ou s'écrase en (x, y). */
  | { type: 'archeEnvol'; x: number; y: number }
  | { type: 'archeVol'; x: number; y: number; tx: number; ty: number }
  | { type: 'archeDard'; x: number; y: number; tx: number; ty: number }
  | { type: 'archeChute'; x: number; y: number }
  /** escadrille : un scarabée lâche sa bombe (de (x, y) vers (tx, ty)) ; elle touche le sol en (x, y), rayon r. */
  | { type: 'bombeAcide'; x: number; y: number; tx: number; ty: number }
  | { type: 'bombeImpact'; x: number; y: number; r: number }
  /** lance-ciel : une grappe part de (x, y) vers (tx, ty) ; elle touche en l'air en (x, y) (zep : sur le Zeppelin). */
  | { type: 'lanceCiel'; x: number; y: number; tx: number; ty: number }
  | { type: 'lanceImpact'; x: number; y: number; zep: boolean }
  /** fusée éclairante : un lance-filets la tire de (x, y) vers (tx, ty) ; elle éclate en (x, y). */
  | { type: 'fuseeTir'; x: number; y: number; tx: number; ty: number }
  | { type: 'fuseePop'; x: number; y: number }
  | { type: 'epuise'; x: number; y: number; kind: NodeKind }
  | { type: 'ichor'; x: number; y: number }
  | { type: 'avantPosteDetruit'; x: number; y: number }
  | { type: 'essaimage'; planet: number }
  | { type: 'bastionDetruit'; x: number; y: number; restants: number }
  | { type: 'forteresseOuverte'; x: number; y: number }
  | { type: 'planeteConquise'; planet: number }
  // sim-01 : un sapeur explose (x,y : centre) ; une barge débarque n humains autour de (x,y)
  | { type: 'explosion'; x: number; y: number }
  /** terriers : une fouisseuse surgit de terre au contact de sa cible ; une bombe vivante explose (r : rayon de la zone) ; une nuée est lâchée (n moucherons). */
  | { type: 'surgit'; x: number; y: number }
  | { type: 'bombe'; x: number; y: number; r: number }
  | { type: 'nuee'; x: number; y: number; n: number }
  /** riposte : un lance-filets ou un chien renifleur vient d'entrer en jeu. */
  | { type: 'riposte'; kind: 'lancefilets' | 'renifleur' | 'chasseur'; x: number; y: number }
  /** une méga-bibitte vivante pousse les humains à armer une baliste lourde sur ce bastion. */
  | { type: 'baliste'; x: number; y: number }
  /** un filet cloue une créature volante au sol. */
  | { type: 'filet'; x: number; y: number }
  | { type: 'debarquement'; x: number; y: number; n: number }
  /** boss : arrivée (id de l'humain), pas du mécha (tremblement), tir du canon (de (x,y) vers (tx,ty)), passe de bombes (ligne), chute (récompense versée). */
  | { type: 'bossArrive'; boss: HumanId; id: number; x: number; y: number }
  | { type: 'bossPas'; x: number; y: number }
  /** Rouleau-forge : la soupape s'ouvre (sifflet, vapeur) ; il s'arrête et encaisse davantage. */
  | { type: 'rouleauSoupape'; x: number; y: number }
  /** Gyrodyne-faucheur : alerte d'une passe de mitraillage (ligne de (x,y) à (tx,ty), 2 s avant), passe lancée, boss qui repart de lui-même (temps écoulé), fumigènes (sous 30 % de vie). */
  | { type: 'gyroAlerte'; x: number; y: number; tx: number; ty: number }
  | { type: 'gyroPasse'; x: number; y: number }
  | { type: 'bossRepart'; boss: HumanId; x: number; y: number }
  | { type: 'gyroRage'; x: number; y: number }
  /** Moissonneuse-trancheuse : cible choisie (gerbe au pied de la branche visée), coupe de la scie (gerbe de sève), surchauffe de la scie. */
  | { type: 'moissonVise'; x: number; y: number; tx: number; ty: number }
  | { type: 'moissonCoupe'; x: number; y: number }
  | { type: 'moissonSurchauffe'; x: number; y: number }
  /** Tour-phare : la lanterne surchauffe (faisceau éteint, lentille ouverte), le faisceau se rallume, un fanal capte le faisceau, la lanterne est détruite. */
  | { type: 'phareExtinction'; x: number; y: number }
  | { type: 'phareRallume'; x: number; y: number }
  | { type: 'phareLeurre'; x: number; y: number; tx: number; ty: number }
  | { type: 'phareLanterne'; x: number; y: number }
  /** Tour-phare : coup du canon-lampe sur un organe éclairé. */
  | { type: 'phareTir'; x: number; y: number; tx: number; ty: number }
  /** Pompe-vampire : elle se plante, aspire une matière du stock vers sa cuve (une fois par seconde, `pris` : ce qui vient d'être pris, `tx, ty` : le cerveau), ferme ses vannes cuve pleine, rend sa cuve détruite (`rendu`). */
  | { type: 'pompePlante'; x: number; y: number }
  | { type: 'pompeAspire'; x: number; y: number; tx: number; ty: number; pris: Cost }
  | { type: 'pompePleine'; x: number; y: number }
  | { type: 'pompeRend'; x: number; y: number; rendu: Cost }
  /** Régie-antenne : l'antenne se replie pour recharger (brouillage coupé, fenêtre d'attaque), se redéploie (brouillage rétabli), est détruite pour de bon. */
  | { type: 'regieRepli'; x: number; y: number }
  | { type: 'regieDeploie'; x: number; y: number }
  | { type: 'regieAntenne'; x: number; y: number }
  | { type: 'portiqueMarque'; x: number; y: number; n: number }
  | { type: 'portiqueLargue'; x: number; y: number }
  | { type: 'excavVise'; x: number; y: number; tx: number; ty: number }
  | { type: 'excavPlante'; x: number; y: number }
  | { type: 'excavGodet'; x: number; y: number; n: number }
  | { type: 'excavBourrage'; x: number; y: number }
  | { type: 'excavRend'; x: number; y: number; rendu: Cost }
  | { type: 'bossCanon'; x: number; y: number; tx: number; ty: number }
  | { type: 'bossBombe'; x: number; y: number; r: number }
  | { type: 'bossTombe'; boss: HumanId; x: number; y: number; reward: Cost }
  /** Zeppelin : tapis de bombes annoncé (ombres au sol : départ (x,y), cap, nombre), parachutistes largués (n), chute entamée (embrasé), impact au sol (débris posés). */
  | { type: 'zepAlerte'; x: number; y: number; a: number; n: number }
  | { type: 'zepParachutes'; x: number; y: number; n: number }
  | { type: 'zepNacelle'; x: number; y: number; i: number }
  | { type: 'zepChute'; x: number; y: number }
  | { type: 'zepImpact'; x: number; y: number }
  | { type: 'defaite' }
  /** Arbre-monde : chantier lancé et assaut spécial annoncé ; arbre achevé ; volée de spores (n) ; abattu (fini : il était achevé). */
  | { type: 'arbreAssaut'; x: number; y: number }
  | { type: 'arbreAcheve'; x: number; y: number }
  | { type: 'arbreVolee'; x: number; y: number; n: number }
  | { type: 'arbreAbattu'; x: number; y: number; fini: boolean }
  /** objectif d'épargne : tout est réuni (reunie) ; la cible est atteinte (fini : posée ou éclose) ou abandonnée (sinon) */
  | { type: 'epargneReunie'; kind: 'organe' | 'creature'; id: string }
  | { type: 'epargneFinie'; kind: 'organe' | 'creature'; id: string; atteinte: boolean }
  /** une méga-bibitte vient d'éclore (annonce) : creature = son type, (x,y) : l'endroit. */
  | { type: 'megaEclot'; creature: CreatureId; x: number; y: number }
  /** Serpent céleste : il vient de faire éclore la deuxième méga différente (le Cocon royal peut le couver), il plonge, il frappe. */
  | { type: 'serpentPret' }
  | { type: 'serpentPlonge'; x: number; y: number }
  | { type: 'serpentImpact'; x: number; y: number }
  /** Kraken des lacs : il jaillit (x, y), un tentacule saisit un humain en (tx, ty), l'entraîne sous l'eau (x, y), fouette un bastion en (tx, ty). */
  /** Reine des tempêtes : un éclair frappe en (x, y) (genre 0 : orage, 1 : givre, 2 : volcanique ; n : cibles touchées par la chaîne), le Cyclone part de (x, y) vers (tx, ty), il se dissipe en (x, y). */
  /** Nuée-mère : elle ouvre le ventre en (x, y) ; une salve de n bibittes (nombre) s'en échappe. */
  | { type: 'nueeOuvre'; x: number; y: number }
  | { type: 'nueeSalve'; x: number; y: number; n: number }
  | { type: 'tempeteEclair'; x: number; y: number; genre: number; n: number }
  | { type: 'tempeteCyclone'; x: number; y: number; tx: number; ty: number }
  | { type: 'tempeteCycloneFin'; x: number; y: number }
  | { type: 'krakenSurgit'; x: number; y: number }
  | { type: 'krakenSaisit'; x: number; y: number; tx: number; ty: number }
  | { type: 'krakenNoie'; x: number; y: number }
  | { type: 'krakenFouet'; x: number; y: number; tx: number; ty: number }
  // économie (sim-04) : surrégime lancé (on = true) ou terminé (on = false) ;
  // poche de réserve crevée par les humains (perte = biomasse retirée du stock)
  | { type: 'surregime'; on: boolean }
  | { type: 'pocheCrevee'; x: number; y: number; perte: number }
  /** un site de la carte est capturé (relique : boon renseigné ; antenne : détruite). */
  | { type: 'siteCapture'; kind: SiteKind; x: number; y: number; boon?: string }
  /** un palier est atteint et sa récompense versée. */
  | { type: 'palier'; id: string }
  /** sim-07 : la garnison d'un bastion ou de la forteresse est épuisée (plus aucune sortie). */
  | { type: 'garnisonVide'; x: number; y: number }
  /** sim-07 : la forteresse ouverte passe en phase 2 (contre-attaque vers le camp) ou 3 (appel à l'aide). */
  | { type: 'forteressePhase'; phase: 2 | 3; x: number; y: number }
  /** sim-08 : météo annoncée (20 s avant), commencée, finie. */
  | { type: 'meteo'; kind: MeteoId; phase: 'annonce' | 'debut' | 'fin' }
  /** orage : la foudre tombe en (x, y) sur `cible` ('sol' : rien à portée). */
  | { type: 'foudre'; x: number; y: number; cible: 'humain' | 'bastion' | 'organe' | 'segment' | 'sol' }
  /** volcan : une fumerolle jaillit en (x, y) ; une bombe de lave tombe en (x, y). */
  | { type: 'fumerolle'; x: number; y: number }
  /** marais toxique : une bulle de gaz éclate en (x, y) (naissance du nuage toxique). */
  | { type: 'bulleGaz'; x: number; y: number }
  /** caverne de cristal : une grappe libère son éclat en (x, y). */
  | { type: 'eclatCristal'; x: number; y: number }
  | { type: 'bombeLave'; x: number; y: number }
  /** sim-08 : une évolution héritée se réveille (gratuite ; un événement 'evolution' l'accompagne). */
  | { type: 'heritage'; id: string }
  /**
   * droit à l'erreur : 'pousse' = pousse annulée (annulerPousse), 'organe' = organe frais retiré
   * à 100 %, 'segments' = tentacule retiré dont des segments jeunes ont été remboursés.
   * (x,y) : la tuile visée ; rendu : ce qui revient au stock ; segments : segments retirés.
   */
  | { type: 'annule'; kind: 'pousse' | 'organe' | 'segments'; x: number; y: number; rendu: Cost; segments: number };

/** Effet visuel éphémère. La simulation les crée, sim.ts décompte ttl. */
export interface Fx {
  kind: 'tir' | 'acide' | 'flamme' | 'mort' | 'morsure' | 'absorbe' | 'filet' | 'oeuf' | 'harpon';
  x1: number; y1: number; x2: number; y2: number;
  ttl: number;
  /** vrai si l'effet vient des humains (pour la couleur). */
  humain: boolean;
  /** type de l'émetteur ou du mort (affichage seulement : traces au sol). */
  id?: string;
}

// ---------------------------------------------------------------- planètes
export type Difficulty = 'paisible' | 'normal' | 'brutal';

/** Cicatrice : organe détruit par les humains, qu'un nid de larves peut refaire pousser. */
export interface Scar { type: OrganId; x: number; y: number }

/** Statistiques cumulées d'une planète à l'autre (mises à jour à chaque essaimage). */
export interface Career {
  /** planètes dominées (essaimages réussis). */
  planets: number;
  /** assauts survécus sur les planètes quittées. */
  waves: number;
  humansKilled: number;
  outpostsDestroyed: number;
  animalsEaten: number;
  segmentsGrown: number;
  /** tics joués sur les planètes quittées. */
  ticks: number;
}

// ---------------------------------------------------------------- sites de la carte (sim-05)
export type SiteKind = 'relique' | 'couvain' | 'cocon' | 'antenne' | 'fossile';
export interface Site {
  id: number; kind: SiteKind; x: number; y: number;
  /** relique : id du bienfait (table BOONS). */
  boon?: string;
  /** avancement de la capture en tics (voir SITES[kind].captureTicks). */
  progress: number;
  done: boolean;
  /** couvain : tics de lien avant les prochaines éclosions. */
  timer?: number;
}

// ---------------------------------------------------------------- défi du jour
/** Score d'un défi : le total et ses quatre parts. */
export interface DefiScore { total: number; biomasse: number; humains: number; sites: number; stade: number }
/**
 * Défi du jour : date locale (AAAA-MM-JJ) et identifiant du modificateur ; `fin` est le score figé à 20 minutes
 * de jeu (ou à la défaite) ; `vu` : l'écran de fin a déjà été montré.
 */
/** Réglages du bac à sable : ressources illimitées, plus d'assauts, heure imposée (absent : cycle normal). */
export interface BacEtat { /** stade choisi au départ (pour « Réessayer ») */ depart?: number; illimite?: boolean; sansHumains?: boolean; heure?: 'jour' | 'nuit' }
/** Actions du bac à sable, passées par la commande `bac` (rejouables, sauvegardables). */
export type BacAct =
  | { k: 'illimite'; on: boolean }
  | { k: 'ressources' }
  | { k: 'sansHumains'; on: boolean }
  | { k: 'heure'; heure: 'jour' | 'nuit' | 'auto' }
  | { k: 'creature'; id: CreatureId; x: number; y: number }
  | { k: 'boss'; id: HumanId; x: number; y: number }
  | { k: 'assaut' }
  | { k: 'meteores' }
  | { k: 'eclipse' }
  | { k: 'meteo'; id: MeteoId }
  | { k: 'organe'; id: OrganId; x: number; y: number };

export interface DefiEtat { date: string; mod: string; fin?: DefiScore & { tick: number }; vu?: boolean }

// ---------------------------------------------------------------- état global
/**
 * Arbre-monde (voir ARBRE et arbre.ts) : mémoire de la merveille de la planète. Absent tant qu'aucun chantier n'a été lancé.
 */
export interface ArbreState {
  /** id de l'organe vivant (chantier ou achevé), 0 s'il n'y en a pas. */
  id: number;
  /** vrai une fois l'arbre achevé (jamais remis à faux : sert à distinguer chute d'un arbre fini et d'un chantier). */
  fini: boolean;
  /** vrai tant que l'arbre est achevé, relié et debout : ses bienfaits (aura, siège, spores) sont actifs. */
  on: boolean;
  /** tic de la prochaine volée de spores. */
  volee: number;
  /** assaut spécial : tic de la prochaine sortie, groupe en cours, file des humains à faire sortir. */
  raid?: { next: number; group: number; left: HumanId[] };
  /** tic jusqu'auquel dure le choc de la chute, et part de sa force (1 : plein, 0.5 : chantier détruit). */
  choc?: number;
  /** ruine laissée par un arbre abattu : lieu et tic de la chute. */
  ruine?: { x: number; y: number; t: number };
  /** segments et organes reliés dans l'aura au dernier calcul (sert à l'entretien réduit). */
  couv: [segments: number, organes: number];
  /** compteurs de la planète : arbres achevés, abattus, spores lâchées. */
  acheves: number; abattus: number; spores: number;
}

export interface GameState {
  version: number;
  seed: number;
  /** numéro de la planète (1 = première) ; chaque essaimage l'augmente. */
  planet: number;
  difficulty: Difficulty;
  /** ids des gènes acquis, permanents d'une planète à l'autre. */
  genes: string[];
  career: Career;
  /** organes détruits par les humains, à refaire pousser par un nid. */
  scars: Scar[];
  /** représailles : nombre de bastions détruits sur cette planète. */
  reprisal: number;
  /** vrai une fois la forteresse détruite : la planète est conquise, on peut essaimer. */
  conquered: boolean;
  tick: number;
  rng: number; // état du générateur, voir rng.ts
  nextId: number;

  chunks: Map<string, Chunk>;
  /** cerveau-mère : occupe le carré de rayon r centré sur (x,y) (r = 1 : 3x3 tuiles). */
  brain: { x: number; y: number; hp: number; maxHp: number; digest: number; lash?: number;
    /** rayon en tuiles (1 = 3x3, 2 = 5x5, 3 = 7x7, 4 = 9x9) ; grandit avec le stade. Absent = 1. */
    r?: number;
    /** biomasse brûlée par seconde (métabolisme), et vrai si le stock est à sec. */
    upkeep?: number; famine?: boolean;
    // --- économie (sim-04)
    /** biomasse perdue par pourrissement pendant la dernière seconde (0 sous le seuil). */
    rot?: number;
    /** biomasse rendue par les mycéliums pendant la dernière seconde. */
    myc?: number;
    /** surrégime : actif jusqu'au tic `until`, relançable à partir du tic `ready`. Absent = jamais lancé. */
    overdrive?: { until: number; ready: number } };
  stock: Stock;

  segments: Map<number, Segment>;
  growth: GrowthJob[];
  /** segments poussés récemment (clé de tuile -> YoungSeg), purgés régulièrement. Absent = aucun. */
  young?: Map<number, YoungSeg>;
  /** tuiles couvertes par le tapis vivant (dérivé, reconstruit par rebuildDerived). */
  tapis: Set<number>;
  /** vrai quand la topologie a changé et que tapis/connected doivent être recalculés. */
  dirty: boolean;

  organs: Map<number, Organ>;
  /** index tuile -> id d'organe (dérivé). */
  organAt: Map<number, number>;

  animals: Map<number, Animal>;
  creatures: Map<number, Creature>;
  humans: Map<number, Human>;
  outposts: Map<number, Outpost>;

  waves: WaveState;
  evo: EvolutionState;

  /** sites à conquérir sur la carte (reliques, couvains, cocon, antenne) ; semés par createGame. */
  sites?: Site[];
  /** ids des bienfaits de reliques obtenus sur cette planète. */
  boons?: string[];
  /** ids des paliers atteints sur cette planète. */
  paliers?: string[];
  /** multiplicateur du répit entre deux assauts (1.2 après la chute de l'antenne). */
  calmBonus?: number;
  /** contenu-01 : adaptations. offers = offres ouvertes depuis le début de la planète ; en attente = offers - taken.length. */
  adapt?: { taken: string[]; offers: number };
  /** contenu-01 : pulsions. cur = pulsion en cours (base = valeur de la statistique au départ). */
  pulsions?: { cur?: { id: string; base: number; until: number }; last?: string; next: number; n: number; done: number; failed: number; serie: number };
  /** contenu-01 : génération des paliers connue de cette sauvegarde (absent = 1). */
  paliersV?: number;
  /** Défi du jour : présent seulement dans une partie de défi (voir defi.ts). Absent d'une partie normale. */
  defi?: DefiEtat;
  /** Mode bac à sable : présent seulement dans une partie de bac à sable (voir bac.ts). Absent d'une partie normale. */
  bac?: BacEtat;
  /** sim-08 : météo du biome : épisode en cours jusqu'au tic `until`, prochain épisode au tic `next`. Absent : pas encore tirée, ou biome sans météo. */
  weather?: { kind: MeteoId; until: number; next: number;
    /** orage : tic du prochain éclair, et dernier éclair tombé (pour le rendu : tic, lieu, cible, graine du tracé). Absents hors orage. */
    foudre?: number; eclair?: { t: number; x: number; y: number; cible: 'humain' | 'bastion' | 'organe' | 'segment' | 'sol'; n: number };
    /** éruption : bombes de lave de l'épisode (tirées au début, voir volcan.ts) et tic de fin de l'épisode pour lequel elles ont été tirées. */
    bombes?: ImpactMeteore[]; bombesFin?: number };
  /** sim-08 : évolutions héritées de la planète précédente, pas encore réveillées (elles le font au stade requis). */
  legacy?: string[];
  /** sim-08 : niveaux hérités des mutations répétables (déjà divisés par deux), réveillés au stade Cortex. */
  legacyLevels?: Record<string, number>;
  /** sim-06 : dernier segment relié frappé (au plus une mise à jour par seconde) ; les créatures en 'escorte' y courent. */
  alarm?: { x: number; y: number; tick: number };
  /** drapeau de ralliement posé par le joueur (tuile) ; absent : aucun. Les créatures en Chasse et en Assaut s'y rendent. */
  ralliement?: Pt;
  /** débit du cerveau : crédit de paquets avalables (absent tant que le plafond est neutre). */
  intake?: number;

  /** Arbre-monde : état de la merveille (absent : jamais bâtie). */
  arbre?: ArbreState;
  /** Arche volante : la merveille en l'air (absent : pas d'Arche achevée). */
  arche?: ArcheEtat;

  /** boss humains terrassés sur cette planète (ids des types, un par chute). Absent = aucun. */
  bossSlain?: HumanId[];

  /** convoi de ravitaillement : minuterie (next < 0 : pas encore tirée, stade 2 non atteint), convoi annoncé ou en route, haut fait. Absent d'une ancienne sauvegarde. */
  convoi?: ConvoiState;

  /** Pluie de météores : minuterie, pluie annoncée ou en cours, fragments célestes au sol. Absent d'une ancienne sauvegarde. */
  meteores?: MeteoresState;

  /** Éclipse de la planète : programmée au premier tic de la planète 3 ou plus, une seule par planète. Absent avant la planète 3 et d'une ancienne sauvegarde. */
  eclipse?: EclipseEtat;

  /** méga-bibittes différentes déjà écloses dans la partie, de planète en planète (ids, sans doublon) : deux suffisent à débloquer le Serpent céleste. Absent : aucune. */
  megasEclos?: CreatureId[];

  /** objectif d'épargne en cours (une seule cible) : la part du stock égale à son prix est réservée aux dépenses facultatives. Absent : aucune épargne. */
  epargne?: EpargneEtat;

  stats: {
    absorbed: Stock;          // total absorbé depuis le début
    produced: Stock;          // total fabriqué par les digesteurs et les glandes (depuis le stock)
    humansKilled: number;
    outpostsDestroyed: number;
    animalsEaten: number;
    segmentsGrown: number;
  };

  /**
   * Mémoire de l'interface, sauvegardée avec la partie mais ignorée par la simulation :
   * objectifs accomplis, etc. Remise à zéro à l'essaimage si l'interface le souhaite.
   */
  ui?: { done?: string[]; [k: string]: unknown };
  /** escadrille : bombes d'acide en vol et flaques au sol (absent : aucune ; voir sim/escadrille.ts). */
  bombes?: Bombe[];
  flaques?: Flaque[];
  /** lance-flammes : terrain qui brûle (absent : aucun ; voir sim/lanceFlammes.ts). */
  braises?: Flaque[];
  /** fusées éclairantes humaines en l'air (absent : aucune ; voir sim/fusee.ts). */
  fusees?: Fusee[];
  /** lance-ciel : grappes d'épines en vol (absent : aucune ; voir sim/lanceCiel.ts). */
  lances?: Lance[];
  /** ruche flottante : plus grande distance (tuiles) franchie depuis une souche, pour le haut fait « Ciel peuplé ». */
  rucheLoin?: number;
  /** Arche volante : plus grande distance (tuiles) au cerveau d'un organe posé grâce à elle, pour le haut fait « Arche des cieux ». */
  archeLoin?: number;
  /** Zeppelin-forteresse : épaves en train de tomber (départ, direction, tic de début, durée) ; absent : aucune. */
  chutesZep?: ChuteZep[];
  /** Kraken des lacs : humains entraînés sous l'eau depuis le début de la planète (haut fait « Seigneur des abysses »). Absent : aucun. */
  krakenNoyes?: number;
  /** Reine des tempêtes : humains tués par ses éclairs depuis le début de la partie (haut fait « Seigneur des orages »). Absent : aucun. */
  foudroyes?: number;
  /** Nuée-mère : bibittes larguées depuis le début de la partie (haut fait « Maîtresse des essaims »). Absent : aucune. */
  nueeLarguees?: number;
  /** Drapeau de ralliement : bastions et forteresses tombés avec un drapeau (général ou de couveuse) posé à moins de HAUTS_FAITS_NEUFS.ralliementDistance tuiles. Absent : aucun. */
  ralliementChutes?: number;
  /** Marais toxique : humains tués par les nuages de gaz depuis le début de la planète. Absent : aucun. */
  gazTues?: number;
  /** Méduse céleste : points de vie rendus (organes et créatures) depuis le début de la planète. Absent : aucun. */
  soinsCeleste?: number;
  /** Lance-ciel : volants humains abattus par ses grappes depuis le début de la planète. Absent : aucun. */
  lancesAbattus?: number;
  /** Noctules : humains tués par leurs morsures depuis le début de la planète (haut fait « Chasse de nuit »). Absent : aucun. */
  noctuleTues?: number;
  /** Noctules : humains tués alors qu'ils étaient isolés et hors de toute lumière (haut fait « Ombre mortelle »). Absent : aucun. */
  noctuleOmbre?: number;
  /** Perchoir : noctules écloses depuis le début de la planète (haut fait « Grande nichée »). Absent : aucune. */
  noctuleEclos?: number;
  /** Lance-filets abattus alors qu'une fusée éclairante les éclairait (haut fait « Dernière lueur »). Absent : aucun. */
  tireursEteints?: number;
  /** Vessie-sentinelle : volants humains abattus par ses filaments (haut fait « Pluie de filaments »). Absent : aucun. */
  vessieAbattus?: number;
  /** Fanal : humains tombés (de n'importe quelle cause) à moins de FANAL.rayon tuiles d'un fanal allumé (haut fait « Piège à lumière »). Absent : aucun. */
  fanalTues?: number;
  /** Éclipse : humains tombés (de n'importe quelle cause) pendant qu'une éclipse est en cours (haut fait « Soleil noir »). Absent : aucun. */
  eclipseTues?: number;
  /** Caverne de cristal : humains tués par l'éclat d'une grappe (haut fait « Éclat fatal »). Absent : aucun. */
  cristalTues?: number;
  /** Brouilleurs humains abattus (haut fait « Fin du brouillage »). Absent : aucun. */
  brouilleursAbattus?: number;
  /** Nuits entières traversées avec au moins HAUTS_FAITS_NEUFS.nuitNoctules noctules et sans en perdre une (haut fait « Aube au complet »). Absent : aucune. */
  nuitsIntactes?: number;
  /** Nuit en cours, suivie pour « Aube au complet » : `perdue` passe à vrai dès qu'une noctule meurt. Absent le jour. */
  nuitNoctules?: { perdue: boolean };

  events: SimEvent[];
  fx: Fx[];
  gameOver: boolean;
}

/** Épave de Zeppelin : tombe en diagonale de (x0,y0) vers (x1,y1) entre les tics t0 et t0 + dur, puis s'écrase. */
export interface ChuteZep { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; ang: number; a0: number }

// ---------------------------------------------------------------- commandes du joueur
export type Command =
  | { type: 'pousser'; from: Pt; to: Pt }
  | { type: 'organe'; organ: OrganId; x: number; y: number }
  | { type: 'retirer'; x: number; y: number }
  | { type: 'evoluer'; id: string }
  | { type: 'adapter'; id: string }
  | { type: 'essaimer'; gene: string }
  /** règle le débit (unités par seconde) et / ou la recette d'un digesteur ou d'une glande. */
  | { type: 'regler'; id: number; rate?: number; recipe?: number }
  /** surrégime du cerveau (sim-04) : brûle de la biomasse pour tout accélérer un moment. */
  | { type: 'surregime' }
  /** sim-06 : consigne d'une couveuse ou d'une matrice (créature à faire éclore et / ou posture). */
  | { type: 'consigne'; id: number; hatch?: CreatureId; posture?: PostureId }
  /** drapeau de ralliement : pose (ou déplace) l'unique drapeau sur la tuile `pt`, ou le lève avec `pt: null`. */
  | { type: 'ralliement'; pt: Pt | null }
  /** drapeau propre d'une couveuse ou d'une matrice : pose (ou déplace) sur la tuile `pt`, ou le retire avec `pt: null` (retour au drapeau général). */
  | { type: 'drapeauCouveuse'; id: number; pt: Pt | null }
  /** pont aérien : le ballon de l'organe `id` part vers la tuile (x, y), sur l'autre rive. */
  | { type: 'pont'; id: number; x: number; y: number }
  /** ruche flottante : l'organe `id` dérive vers la tuile (x, y). */
  | { type: 'ruche'; id: number; x: number; y: number }
  /** Vessie-sentinelle : l'organe `id` dérive vers la tuile (x, y). */
  | { type: 'vessie'; id: number; x: number; y: number }
  /** Arche volante : elle dérive vers la tuile (x, y). */
  | { type: 'arche'; x: number; y: number }
  /** Kraken des lacs : l'envoyer vers le lac de la tuile d'eau (x, y). */
  | { type: 'kraken'; x: number; y: number }
  /** Reine des tempêtes : lancer le Cyclone depuis elle vers la tuile (x, y). */
  | { type: 'cyclone'; x: number; y: number }
  /**
   * droit à l'erreur : annule une pousse en cours ou récente (moins de ANNULATION.windowTicks),
   * désignée par son id (GrowthJob.id) ou par une de ses tuiles (segment poussé ou tuile encore à pousser).
   */
  | { type: 'annulerPousse'; id?: number; x?: number; y?: number }
  /** objectif d'épargne : choisit la cible (une seule à la fois) ou, avec `cible: null`, l'annule. */
  | { type: 'epargne'; cible: CibleEpargne | null }
  /** épargne réunie : pour une méga-bibitte, règle la consigne d'une couveuse capable de la faire éclore (l'épargne reste jusqu'à la naissance). */
  | { type: 'epargneLancer' }
  /** bac à sable : action de triche, refusée hors d'une partie de bac à sable. */
  | { type: 'bac'; act: BacAct };

/** Ce qu'on peut épargner : un organe à poser, ou une méga-bibitte à faire éclore. */
export type CibleEpargne = { kind: 'organe'; id: OrganId } | { kind: 'creature'; id: CreatureId };
/** Objectif d'épargne : la cible, le tic du début, « tout est réuni » et « lancé » (consigne donnée à la couveuse). */
export interface EpargneEtat { kind: 'organe' | 'creature'; id: string; depuis: number; reunie: boolean; lance?: boolean }

export interface CmdResult { ok: boolean; reason?: string }

export interface GrowthPlan extends CmdResult {
  path: Pt[]; cost: number;
  /** le tracé vise un segment existant : sa clé, et ce que fera la jonction. */
  join?: number;
  /** 'reconnecte' : répare une branche coupée ; 'raccourci' : raccourcit un chemin vers le cerveau. */
  joinKind?: 'reconnecte' | 'raccourci';
}
