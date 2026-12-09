// Joueur automatique, pour mesurer l'équilibrage :
//   npx vite-node scripts/bot.ts [graine] [minutes] [--quiet] [--check] [--difficulte=paisible|normal|brutal] [--planete=N] [--sans-siege] [--nouveautes] [--mesures] [--sans-adn] [--x-adn=N] [--sans-fossiles] [--debutant=suit|ignore]
// Il joue « correctement » sans plus : il dévore les arbres proches, relie le fer puis l'or,
// pose digesteurs et glandes sur le tapis, passe les stades, pose ses défenses autour du cerveau et
// taille les branches mortes. La dernière ligne (RESUME ...) sert aux tableaux de mesures.
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { generateChunk, nodeAt, terrainAt } from '../src/sim/world';
import { canPlaceOrgan, myceliumYield, sectorRadius } from '../src/sim/organs';
import { canEvolve, canOverdrive, evolutionCost, rotThreshold } from '../src/sim/evolution';
import { branchesFragiles, maxRoots, planGrowth, rootCount } from '../src/sim/tentacles';
import { CHUNK, NodeKind, TPS, Terrain, tkey } from '../src/sim/types';
import type { Cost, Difficulty, ItemId, Organ, OrganId, Outpost, Pt, Segment, Site } from '../src/sim/types';
import { canSwarm, swarmOptions } from '../src/sim/planet';
import { garrisonMax } from '../src/sim/scale';
import { assaultRoute } from '../src/sim/path';
import { ECONOMY, MILIEU, OVERDRIVE, PULSIONS } from '../src/content/content';
import { adaptOffer, adaptPending } from '../src/sim/milieu';
import { BOSS, estBoss, BRAIN, CONQUEST, CORPSE_BIOMASS, CREATURES, EVOLUTIONS, HUMANS, NODES, ORGANS, SWARM, TENTACLE } from '../src/content/content';
import type { CreatureId, PostureId } from '../src/sim/types';
import { economieAdvice } from '../src/ui/economie';
import { planUsine } from '../src/sim/auto';
import { serialize } from '../src/sim/save';
import { serpentDebloque } from '../src/sim/serpent';
import { planCyclone, reineTempete } from '../src/sim/tempete';
import { TEMPETE } from '../src/content/content';
import { nueeMere } from '../src/sim/nueemere';
import { reserveEpargne, vueEpargne } from '../src/sim/epargne';
import type { CibleEpargne } from '../src/sim/types';
import { meduseCharge } from '../src/sim/meduse';
import { ouvrieresVivantes } from '../src/sim/ouvrieres';
import { ancrePlusProche } from '../src/sim/ruche';
import { racinesArche } from '../src/sim/arche';
import { ARCHE, BROUILLEUR, FUSEE, MOBILISATION, NOCTULE, RUCHE } from '../src/content/content';
import { vessieEnVol } from '../src/sim/vessie';
import { defenseAdvice, defenseReport } from '../src/ui/defense';
import { conseilRouleau } from '../src/ui/rouleauGuide';
/** --sans-brouilleur : le Brouilleur ne vient jamais (comparaison d'équilibrage). */
if (process.argv.includes('--sans-brouilleur')) BROUILLEUR.planete = 1e9;
/** --x-brouilleur-inerte : il vient mais son brouillage est de rayon nul (isole l'effet du brouillage de celui de la composition des assauts). */
if (process.argv.includes('--x-brouilleur-inerte')) BROUILLEUR.rayon = 0;
/** --x-brouilleur : le Brouilleur vient dès l'assaut 4 et bien plus souvent (essai de contrainte : le bot ne pose pas de drapeau, ses postures sont celles du jeu). */
if (process.argv.includes('--x-brouilleur')) { HUMANS.brouilleur.fromWave = 4; BROUILLEUR.poids = 4; }

/**
 * --debutant[=suit|ignore] : un joueur modeste (essai d'équilibrage du premier boss). Il réfléchit toutes les --deb-cadence=N tics (120 : 4 s, au lieu de 1 s),
 * ne taille pas ses branches, n'ouvre que deux expéditions à la fois, ne fait ni siège ni nouveautés, ne règle pas les postures des couveuses (elles chassent seules),
 * ne répond pas aux humains un à un, ne tient que ce que disent les objectifs (une couveuse, un aiguillon, une matrice, un nid), et pose ses épines autour du cerveau sans regarder d'où vient l'assaut (jusqu'à --deb-epines=a,b : a + b x assaut, 2,1 par défaut).
 * « suit » : il lit aussi les consignes de défense du guide (conseil de renfort, remplacement, consigne du Rouleau-forge) et les applique après 20 à 40 s de réaction
 * (selon la graine et la consigne), une pose toutes les 6 s. « ignore » : il ne lit pas ces consignes. Le reste (économie, stades) est celui du bot, au ralenti.
 */
const debutantArg = process.argv.find((a) => a === '--debutant' || a.startsWith('--debutant='));
const debutant: 'suit' | 'ignore' | null = debutantArg === undefined ? null : debutantArg.split('=')[1] === 'ignore' ? 'ignore' : 'suit';
const debCadence = Number(process.argv.find((a) => a.startsWith('--deb-cadence='))?.split('=')[1] ?? 120);
const debEpinesArg = (process.argv.find((a) => a.startsWith('--deb-epines='))?.split('=')[1] ?? '2,1').split(',').map(Number);
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiet = process.argv.includes('--quiet');
const seed = Number(args[0] ?? 1), minutes = Number(args[1] ?? 30);
/** --check : vérifie les invariants de l'état au fil de la partie (essai d'endurance). */
const check = process.argv.includes('--check');
const difficulty = (process.argv.find((a) => a.startsWith('--difficulte='))?.split('=')[1] ?? 'normal') as Difficulty;
const planet0 = Number(process.argv.find((a) => a.startsWith('--planete='))?.split('=')[1] ?? 1);
/** sim-03 : --genes=a,b : gènes de départ forcés (pour essayer un gène sur une planète). */
const genes0 = (process.argv.find((a) => a.startsWith('--genes='))?.split('=')[1] ?? '').split(',').filter((g) => g !== '');
/** contenu-01 : --sans-milieu coupe adaptations, pulsions et paliers v2 ; --sans-adaptations : le bot ne répond jamais aux offres. */
if (process.argv.includes('--sans-milieu')) MILIEU.adaptations = MILIEU.pulsions = MILIEU.paliers2 = false;
if (process.argv.includes('--x-adapt')) MILIEU.adaptations = false;
if (process.argv.includes('--x-puls')) MILIEU.pulsions = false;
if (process.argv.includes('--x-pal')) MILIEU.paliers2 = false;
{ const k = process.argv.find((a) => a.startsWith('--x-pr='))?.split('=')[1]; if (k !== undefined) for (const d of PULSIONS) for (const r in d.reward) d.reward[r as keyof typeof d.reward] = Math.round((d.reward[r as keyof typeof d.reward] as number) * Number(k)); }
const sansAdaptations = process.argv.includes('--sans-adaptations');
/** --x-boss=N : un assaut de boss tous les N assauts au lieu de 10 (essai d'équilibrage des boss) ; --sans-boss : aucun boss. */
{ const k = process.argv.find((a) => a.startsWith('--x-boss='))?.split('=')[1]; if (k !== undefined) BOSS.every = Number(k); if (process.argv.includes('--sans-boss')) BOSS.every = 1e9; }
/** --x-rouleau[=N] : force le Rouleau-forge à l'assaut N (5 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (BOSSJ : vie, organes perdus, durée du combat). */
{ const a = process.argv.find((x) => x === '--x-rouleau' || x.startsWith('--x-rouleau=')); if (a !== undefined) BOSS.rouleau.force = a.includes('=') ? Number(a.split('=')[1]) : 5; }
/** --x-gyrodyne[=N] : force le Gyrodyne-faucheur à l'assaut N (8 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss gyrodyne tombé » ou « reparti » : durée du combat à moins de 30 tuiles, organes perdus). */
{ const a = process.argv.find((x) => x === '--x-gyrodyne' || x.startsWith('--x-gyrodyne=')); if (a !== undefined) BOSS.gyrodyne.force = a.includes('=') ? Number(a.split('=')[1]) : 8; }
/** --x-moissonneuse[=N] : force la Moissonneuse-trancheuse à l'assaut N (12 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss moissonneuse tombé » ou « reparti » : durée du combat à moins de 30 tuiles, organes perdus). */
{ const a = process.argv.find((x) => x === '--x-moissonneuse' || x.startsWith('--x-moissonneuse=')); if (a !== undefined) BOSS.moissonneuse.force = a.includes('=') ? Number(a.split('=')[1]) : 12; }
/** --x-phare[=N] : force la Tour-phare à l'assaut N (6 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss phare tombé » ou « reparti » : durée du combat à moins de 30 tuiles, organes perdus, extinctions de la lanterne, fanaux captés). */
{ const a = process.argv.find((x) => x === '--x-phare' || x.startsWith('--x-phare=')); if (a !== undefined) BOSS.phare.force = a.includes('=') ? Number(a.split('=')[1]) : 6; }
/** --x-regie[=N] : force la Régie-antenne à l'assaut N (4 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss regie tombé » ou « reparti » : durée du combat à moins de 30 tuiles, organes perdus, recharges de l'antenne, créatures brouillées mesurées, antenne brisée). */
{ const a = process.argv.find((x) => x === '--x-regie' || x.startsWith('--x-regie=')); if (a !== undefined) BOSS.regie.force = a.includes('=') ? Number(a.split('=')[1]) : 4; }
/** --x-portique[=N] : force le Portique-largueur à l'assaut N (12 par défaut : le 25 naturel tombe vers 80 min), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss portique tombé » ou « reparti » : durée du combat à moins de 30 tuiles, organes perdus, largages et fronts posés). */
{ const a = process.argv.find((x) => x === '--x-portique' || x.startsWith('--x-portique=')); if (a !== undefined) BOSS.portique.force = a.includes('=') ? Number(a.split('=')[1]) : 12; }
/** --x-excavatrice[=N] : force l'Excavatrice-pilleuse à l'assaut N (12 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss excavatrice tombé » ou « reparti » : durée du pillage de la première roue baissée à la fin, organes perdus, racines creusées, bourrages, benne prise et rendue, distance au cerveau à la fin). */
{ const a = process.argv.find((x) => x === '--x-excavatrice' || x.startsWith('--x-excavatrice=')); if (a !== undefined) BOSS.excavatrice.force = a.includes('=') ? Number(a.split('=')[1]) : 12; }
/** --x-pompe[=N] : force la Pompe-vampire à l'assaut N (10 par défaut), sur n'importe quelle planète ; à lire avec --journal-boss (journal « boss pompe tombé » ou « reparti » : durée du combat à moins de 30 tuiles, organes perdus, vol total mesuré et rendu de la cuve). */
{ const a = process.argv.find((x) => x === '--x-pompe' || x.startsWith('--x-pompe=')); if (a !== undefined) BOSS.pompe.force = a.includes('=') ? Number(a.split('=')[1]) : 10; }
/** --x-sans-dca : supprime à chaque tic toute défense antiaérienne (organes qui touchent l'air, méduses, ruche, créatures volantes) : le Gyrodyne-faucheur doit alors repartir de lui-même (journal « reparti »). */
const sansDca = process.argv.includes('--x-sans-dca');
/** --x-zeppelin[=N] : force le Zeppelin-forteresse à l'assaut N (12 par défaut), sur n'importe quelle planète et à n'importe quel stade ; à lire avec --x-escadrille, --x-portenuee (volants) ou seul (défenses antiaériennes du bot). */
{ const a = process.argv.find((x) => x === '--x-zeppelin' || x.startsWith('--x-zeppelin=')); if (a !== undefined) BOSS.zeppelin.force = a.includes('=') ? Number(a.split('=')[1]) : 12; }
/** --x-sans-priorite : coupe la priorité des matières rares sur les tentacules (comparaison). */
if (process.argv.includes('--x-sans-priorite')) TENTACLE.priorite = false;
/** --x-sans-garde : garde la priorité aux jonctions mais les cases vides du tronc absorbent toujours. */
if (process.argv.includes('--x-sans-garde')) TENTACLE.gardeRare = false;
/** --x-garde : rétablit la réserve des cases du tronc pour les paquets rares (comparaison). */
if (process.argv.includes("--x-garde")) TENTACLE.gardeRare = true;
/** --sauver=MIN:CHEMIN : écrit la sauvegarde de la partie à cette minute (pour la rejouer dans le navigateur). */
const sauver = ((): { min: number; chemin: string } | null => { const v = process.argv.find((a) => a.startsWith('--sauver='))?.slice(9); if (!v) return null; const k = v.indexOf(':'); return { min: Number(v.slice(0, k)), chemin: v.slice(k + 1) }; })();
/** essais d'équilibrage du stade 2 : --x-succion2 (Succion profonde dès le stade 2, en biomasse et fer), --x-or3=N (or du Ganglion) */
if (process.argv.includes('--x-succion2')) { const e = EVOLUTIONS.find((x) => x.id === 'succion'); if (e) { e.stage = 2; e.cost = { biomasse: 600, fer: 150 }; } }
{ const k = process.argv.find((a) => a.startsWith('--x-or3='))?.split('=')[1]; const e = EVOLUTIONS.find((x) => x.id === 'stade3'); if (k !== undefined && e) e.cost.or = Number(k); }
/** --conseils : affiche le conseil d'économie du guide chaque minute ; --suivre-conseils : le bot pose aussi ce qu'il propose. */
/** --x-ailes : construit des ruches ailées près du cerveau, puis un cocon royal au camp de siège au stade 4 (béhémoth d'abord, léviathan ensuite) : mesure de l'effet des méga-bibittes. */
/** --x-serpent : au stade 4, un cocon royal près du cerveau (béhémoth, puis léviathan), puis le Serpent céleste dès que deux méga-bibittes différentes sont écloses : on met de côté de quoi le payer et le cocon le couve, en assaut. */
const serpent = process.argv.includes('--x-serpent');
/** --x-reinetempete : au stade 4, un cocon royal près du cerveau couve la Reine des tempêtes (on met de côté de quoi la payer), en assaut ; le bot lance le Cyclone dès qu'il est prêt et qu'au moins quatre humains sont à portée. Ligne TEMPETE en fin de partie. */
const reineTempeteBot = process.argv.includes('--x-reinetempete');
/** --x-nueemere : au stade 4, un cocon royal près du cerveau couve la Nuée-mère (on met de côté de quoi la payer), en assaut. Ligne NUEEMERE en fin de partie. */
const nueeMereBot = process.argv.includes('--x-nueemere');
/** mesures de la Nuée-mère (avec --x-nueemere) */
const nue = { eclose: -1, vieTics: 0, salves: 0, ouvertures: 0, tuesAvant: 0 };
const tmp = { eclairs: 0, touches: 0, cyclones: 0, eclose: -1, tuesAvant: 0, bastionsAvant: 0, tues: 0, bastions: 0, vieTics: 0, humainsVus: 0 };
/** Le Cyclone du bot : vers le groupe d'humains le plus fourni à portée de visée. */
function piloterTempete(): void {
  const q = reineTempete(s);
  if (q === undefined) return;
  tmp.vieTics += TPS;
  if (q.cooldown > 0 || q.tp?.cy !== undefined) return;
  let best = 0, bx = 0, by = 0;
  const R = TEMPETE.cyclone.portee - 2;
  for (const h of s.humans.values()) {
    if (h.hp <= 0 || Math.hypot(h.x - q.x, h.y - q.y) > R) continue;
    let n = 0;
    for (const o of s.humans.values()) if (o.hp > 0 && Math.hypot(o.x - h.x, o.y - h.y) <= 4) n++;
    if (n > best) { best = n; bx = h.x; by = h.y; }
  }
  if (best >= 4 && planCyclone(s, Math.floor(bx), Math.floor(by)).ok && applyCommand(s, { type: 'cyclone', x: Math.floor(bx), y: Math.floor(by) }).ok) tmp.cyclones++;
}
const ailes = process.argv.includes('--x-ailes');
/** --x-bibittes : le bot achète aussi la branche des évolutions de bibittes (cb_*), sinon il les ignore ; --x-reine : le cocon royal fait aussi éclore la Reine-mère. */
const bibittes = process.argv.includes('--x-bibittes');
const reine = process.argv.includes('--x-reine');
/**
 * --eco (désactivé par défaut : sans l'option, rien de ce qu'il pilote ne change) : économie de joueur attentif.
 *  - au stade 3, plusieurs glandes fabriquent le neurogel du Cortex (une seule, c'est 25 minutes pour 1500) et plus d'évents à méthane s'ouvrent tant qu'il en manque ;
 *  - le passage au stade 4 est permis en plein assaut quand le stock est très large ;
 *  - avant un assaut de boss, une réserve de biomasse est gardée (le confort attend) et les sièges ne se lancent pas.
 */
const eco = process.argv.includes('--eco');
/** --x-portenuee : au stade 4, un aérodrome vivant près du cerveau, qui couve le Porte-nuée (puis des frelons de siège tant qu'il vit) : mesure de l'effet du porte-avions vivant. */
const portenuee = process.argv.includes('--x-portenuee');
/** --x-escadrille : au stade 4, jusqu'à 2 aérodromes près du cerveau qui pondent en assaut un mélange de frelons, de libellules irisées et de scarabées-bombardiers (le type le moins fourni d'abord) : mesure de l'effet de l'escadrille. */
const escadrille = process.argv.includes('--x-escadrille');
/** --x-lanceciel[=N] : dès le stade 3, jusqu'à N lance-ciel (5 par défaut) près du cerveau ; à lire avec --x-zeppelin=12 --planete=4 : le Zeppelin est-il abattu, et en combien de temps (ligne LANCECIEL). */
const lanceCiel = ((): number => { const a = process.argv.find((x) => x === '--x-lanceciel' || x.startsWith('--x-lanceciel=')); return a === undefined ? 0 : a.includes('=') ? Number(a.split('=')[1]) : 5; })();
const lcStats = { tirs: 0, impacts: 0, surZep: 0, premier: -1, tombe: -1, arrive: -1 };
const escStats = { bombes: 0, impacts: 0, bastions: 0 };
const ESC_CIBLES = { frelon: 3, irisee: 4, scarabee: 2 } as const;
/** le type de l'escadrille le moins fourni par rapport à sa cible */
function prochainEscadrille(): CreatureId {
  const n: Record<string, number> = { frelon: 0, irisee: 0, scarabee: 0 };
  for (const c of s.creatures.values()) if (c.type in n) n[c.type]++;
  let best: CreatureId = 'frelon', r = Infinity;
  for (const t of ['scarabee', 'frelon', 'irisee'] as const) { const q = n[t] / ESC_CIBLES[t]; if (q < r) { r = q; best = t; } }
  return best;
}
/** --x-arbre : au stade 4, le bot met de côté de quoi payer l'Arbre-monde (ses dépenses de confort attendent) et le bâtit dès qu'il le peut, près du cerveau ; il le rebâtit s'il tombe en chantier. Une fois l'arbre achevé, l'objectif est atteint pour la partie. */
const arbre = process.argv.includes('--x-arbre');
/** --x-kraken : au stade 4, le bot met de côté de quoi payer l'Abysse puis le Kraken, cherche une tuile de tapis au bord d'un grand lac, y pousse un tentacule et la pose, puis garde le Kraken en chasse. */
const kraken = process.argv.includes('--x-kraken');
const kra = { poses: 0, eclos: 0, saisies: 0, noyes: 0, fouets: 0, tentative: 0 };
/**
 * --x-arche : au stade 4, le bot met de côté de quoi payer l'Arche volante (ses dépenses de confort attendent) et la pose près du cerveau ;
 * une fois en l'air, il la mène au meilleur bosquet entre 50 et 140 tuiles du cerveau, y pousse jusqu'à ARCHE.racines tentacules depuis son
 * noyau vers les arbres voisins (les nodules habituels font le reste). À combiner avec --epargne=arche. Ligne ARCHE en fin de partie.
 */
const archeBot = process.argv.includes('--x-arche');
const archeStats = { poses: 0, envols: 0, chutes: 0, ordres: 0, pousses: 0, tPose: -1, tEnvol: -1, tArrivee: -1, loinMax: 0, segMax: 0, orgMax: 0, cible: null as Pt | null };
/**
 * --epargne=CIBLE (serpent, abysse, arbre, arche, portenuee, kraken) : dès que la cible est débloquée, le bot active l'objectif d'épargne
 * du jeu (la réserve du jeu protège le stock des dépenses facultatives) ; tant qu'il dure, il s'abstient lui-même de la croissance
 * de confort et de l'expansion, garde défense et réparations, puis lance la cible (pose ou consigne de couveuse) dès que tout est réuni.
 * À combiner avec --x-serpent, --x-kraken, --x-arbre, --x-portenuee (qui bâtissent le cocon, l'aérodrome, etc.).
 */
const epargneNom = process.argv.find((a) => a.startsWith('--epargne='))?.split('=')[1] ?? '';
const EPARGNE_CIBLES: Record<string, { cible: CibleEpargne; debloque: () => boolean }> = {
  serpent: { cible: { kind: 'creature', id: 'serpent' }, debloque: () => serpentDebloque(s) },
  portenuee: { cible: { kind: 'creature', id: 'portenuee' }, debloque: () => s.evo.stage >= 4 },
  abysse: { cible: { kind: 'organe', id: 'abysse' }, debloque: () => s.evo.stage >= 4 },
  arbre: { cible: { kind: 'organe', id: 'arbremonde' }, debloque: () => s.evo.stage >= 4 },
  arche: { cible: { kind: 'organe', id: 'arche' }, debloque: () => s.evo.stage >= 4 },
  kraken: { cible: { kind: 'creature', id: 'kraken' }, debloque: () => s.evo.stage >= 4 && krakenPose() },
};
const epargneBot = epargneNom !== '' ? EPARGNE_CIBLES[epargneNom] ?? null : null;
if (epargneNom !== '' && epargneBot === null) throw new Error('--epargne=CIBLE : serpent, abysse, arbre, arche, portenuee ou kraken');
const epStat = { debut: -1, reunie: -1, fini: -1, atteinte: false, lancee: false, annulee: 0, bioMax: 0 };
/** minutes de jeu depuis le début de la partie (affichage de la ligne EPARGNE) */
const epMin = (tick: number): string => (tick < 0 ? '-' : (tick / TPS / 60).toFixed(1));
const arb = { poses: 0, acheves: 0, abattus: 0, achevesFinis: 0, spores: 0, assauts: 0 };
/**
 * FIN DE PARTIE. Avec un drapeau de méga (--x-serpent, --x-kraken, --x-arche, --x-arbre, --x-portenuee) ou --epargne, le bot joue comme
 * un joueur qui VEUT sa merveille : au stade 4, tant que l'objectif n'est pas atteint, il reste sur la planète (pas de siège, pas
 * d'essaimage), garde toutes ses défenses, agrandit son champ de mycéliums, ouvre des glandes et des lignes selon ce qui manque, et met
 * de côté le prix de chaque étape. Sans ces drapeaux, et avant le stade 4, rien ne change.
 */
/** --x-sans-mobilisation : neutralise la mobilisation de l'épargne (mycéliums, glandes, jeûne) pour mesurer ce qu'elle apporte. */
if (process.argv.includes('--x-sans-mobilisation')) { MOBILISATION.fungus = 1; MOBILISATION.plantRate = 1; MOBILISATION.jeune = 1; }
const megaVoulue = serpent || kraken || archeBot || arbre || portenuee || reineTempeteBot || nueeMereBot || epargneBot !== null;
/** objectifs atteints dans la partie (ils le restent d'une planète à l'autre : le bot reprend ensuite son jeu habituel) */
const fin = { serpent: false, tempete: false, nueemere: false, portenuee: false, arbre: false, arche: false, kraken: false, depuis: -1, atteint: -1, myc: 0 };
/** une étape à payer : `fait` = payée (posée, éclose), `fini` = l'objectif est atteint (le bot peut repartir) */
interface Etape { nom: string; cost: Cost; fait: () => boolean; fini: () => boolean }
function etapesFin(): Etape[] {
  const l: Etape[] = [];
  const eclos = (id: CreatureId): boolean => (s.megasEclos ?? []).includes(id);
  if (serpent) {
    const pret = (): boolean => fin.serpent || serpentDebloque(s);
    l.push({ nom: 'cocon royal', cost: ORGANS.cocon_royal.cost, fait: () => fin.serpent || count('cocon_royal') > 0, fini: () => fin.serpent });
    l.push({ nom: 'béhémoth', cost: CREATURES.behemoth.cost as Cost, fait: () => pret() || eclos('behemoth'), fini: () => fin.serpent });
    l.push({ nom: 'léviathan', cost: ORGANS.cocon_royal.spawnCost as Cost, fait: () => pret() || eclos('leviathan'), fini: () => fin.serpent });
    l.push({ nom: 'serpent', cost: CREATURES.serpent.cost as Cost, fait: () => fin.serpent, fini: () => fin.serpent });
  }
  if (reineTempeteBot) {
    l.push({ nom: 'cocon royal (tempête)', cost: ORGANS.cocon_royal.cost, fait: () => fin.tempete || count('cocon_royal') > 0, fini: () => fin.tempete });
    l.push({ nom: 'reine des tempêtes', cost: CREATURES.tempete.cost as Cost, fait: () => fin.tempete, fini: () => fin.tempete });
  }
  if (nueeMereBot) {
    l.push({ nom: 'cocon royal (nuée-mère)', cost: ORGANS.cocon_royal.cost, fait: () => fin.nueemere || count('cocon_royal') > 0, fini: () => fin.nueemere });
    l.push({ nom: 'nuée-mère', cost: CREATURES.nueemere.cost as Cost, fait: () => fin.nueemere, fini: () => fin.nueemere });
  }
  if (portenuee) {
    l.push({ nom: 'aérodrome', cost: ORGANS.aerodrome.cost, fait: () => fin.portenuee || count('aerodrome') > 0, fini: () => fin.portenuee });
    l.push({ nom: 'porte-nuée', cost: CREATURES.portenuee.cost as Cost, fait: () => fin.portenuee, fini: () => fin.portenuee });
  }
  if (arbre) l.push({ nom: 'arbre-monde', cost: ORGANS.arbremonde.cost, fait: () => fin.arbre || (s.arbre !== undefined && s.arbre.id !== 0), fini: () => fin.arbre });
  if (archeBot) l.push({ nom: 'arche', cost: ORGANS.arche.cost, fait: () => fin.arche || s.arche !== undefined || count('arche') > 0, fini: () => fin.arche });
  if (kraken) {
    l.push({ nom: 'abysse', cost: ORGANS.abysse.cost, fait: () => fin.kraken || krakenPose(), fini: () => fin.kraken });
    l.push({ nom: 'kraken', cost: ORGANS.abysse.spawnCost as Cost, fait: () => fin.kraken, fini: () => fin.kraken });
  }
  // --epargne seul (sans le drapeau qui bâtit) : la cible du jeu fait l'étape
  if (epargneBot !== null && l.length === 0) {
    const c = epargneBot.cible;
    const cost = (c.kind === 'organe' ? ORGANS[c.id as OrganId].cost : CREATURES[c.id as CreatureId].cost ?? {}) as Cost;
    l.push({ nom: epargneNom, cost, fait: () => epStat.atteinte, fini: () => epStat.atteinte });
  }
  return l;
}
/** --x-terrier : des terriers près du cerveau (fouisseuses et bombes vivantes tour à tour) et une ruche qui lâche des nuées de moucherons : mesure de leur effet. */
const terrier = process.argv.includes('--x-terrier');
/** --x-meduse : au stade 3, 3 méduses-sentinelles (nids antiaériens) du côté de l'assaut : mesure de leur effet sur les drones et le Croiseur. */
const meduse = process.argv.includes('--x-meduse');
/** --x-ruche : au stade 3, une Ruche flottante près du cerveau ; une fois en l'air, le bot la mène vers le bastion le plus proche (dans la limite de sa portée) : mesure de l'effet des dards et du ralliement. */
const rucheVol = process.argv.includes('--x-ruche');
/** --x-ouvrieres : au stade 3, 2 nids d'ouvrières près du cerveau dès que possible : mesure de leur effet sur les organes perdus et les coupes. */
const ouvrieres = process.argv.includes('--x-ouvrieres');
const ter = { surgit: 0, bombes: 0, nuees: 0, moucherons: 0 };
const suivreConseils = process.argv.includes('--suivre-conseils');
const conseils = suivreConseils || process.argv.includes('--conseils');
function conseilEco(): ReturnType<typeof economieAdvice> {
  const ui = ((s as { ui?: { done?: string[] } }).ui ??= {});
  ui.done = Array.from(new Set([...(ui.done ?? []), 'assaut1', 'racine']));
  try { return economieAdvice(s); } catch { return null; }
}
function suivreConseil(): void {
  const a = conseilEco();
  if (a && a.id === 'eco-surregime') { if (applyCommand(s, { type: 'surregime' }).ok) stats.overdrives++; return; }
  if (!a || !a.poses || (a.id !== 'eco-glande' && a.id !== 'eco-digesteur')) return;
  const plan = planUsine(s, a.id === 'eco-glande' ? 'glande' : 'digesteur', a.poses);
  for (const p of plan.poses) applyCommand(s, { type: 'organe', organ: p.organ, x: p.x, y: p.y });
}
const carriere = { adapt: 0, tirees: 0, reussies: 0 };
const s = createGame(seed, { difficulty, planet: planet0, genes: genes0 });
/** ADN : --sans-adn : le bot n'achète aucun rang ; --x-adn=N : N ADN fossile donnés au départ (à la première planète seulement). */
const sansAdn = process.argv.includes('--sans-adn');
{ const k = process.argv.find((a) => a.startsWith('--x-adn='))?.split('=')[1]; if (k !== undefined) s.stock.adn += Number(k); }
/** sim-03 : dans chaque paire de voies exclusives, le bot prend l'option d'index seed % 2 (les graines couvrent les deux côtés). */
const VOIE_PICK = ((seed % 2) + 2) % 2;
function voieWanted(id: string): boolean {
  const def = EVOLUTIONS.find((e) => e.id === id);
  if (def?.voie === undefined) return true;
  const pair = EVOLUTIONS.filter((e) => e.voie === def.voie);
  return pair[VOIE_PICK % pair.length]?.id === id;
}

// ------------------------------------------------------------ connaissance de la carte
/** `value` : quantité du nœud, ou de tout le bosquet autour pour un arbre. */
interface Spot { x: number; y: number; kind: NodeKind; amount: number; d: number; value: number }
/** nœuds connus par type, triés par distance au cerveau (lecture PURE de la carte : ne charge rien). */
const spots = new Map<NodeKind, Spot[]>();
let scanned = 0;
/** arbres rangés par case de 8 x 8 tuiles, pour chercher ceux qui bordent le réseau. */
const groves = new Map<number, Spot[]>();
function scan(radius: number): void {
  if (radius <= scanned) return;
  scanned = radius;
  spots.clear();
  const c0 = Math.floor(-radius / CHUNK), c1 = Math.floor(radius / CHUNK);
  for (let cy = c0; cy <= c1; cy++) for (let cx = c0; cx <= c1; cx++) {
    const c = generateChunk(s.seed, cx, cy, s.planet);
    for (let i = 0; i < c.nodeKind.length; i++) {
      const kind = c.nodeKind[i] as NodeKind;
      if (kind === NodeKind.Aucun) continue;
      const x = cx * CHUNK + (i % CHUNK), y = cy * CHUNK + Math.floor(i / CHUNK);
      const list = spots.get(kind) ?? [];
      list.push({ x, y, kind, amount: c.nodeAmount[i], d: Math.hypot(x, y), value: c.nodeAmount[i] });
      spots.set(kind, list);
    }
  }
  for (const list of spots.values()) list.sort((a, b) => a.d - b.d);
  // un arbre vaut aussi par ses voisins : on accepte un long trajet vers un bosquet
  const trees = spots.get(NodeKind.Arbre) ?? [];
  const at = new Map<number, number>();
  for (const sp of trees) at.set(tkey(sp.x, sp.y), sp.amount);
  for (const sp of trees) {
    let v = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) v += at.get(tkey(sp.x + dx, sp.y + dy)) ?? 0;
    sp.value = v;
  }
  groves.clear();
  for (const sp of trees) {
    const c = tkey(sp.x >> 3, sp.y >> 3);
    const l = groves.get(c);
    if (l) l.push(sp); else groves.set(c, [sp]);
  }
}

/** cibles déjà visées : clé -> tic limite pour y arriver ; -1 = abandonnée. */
const aimed = new Map<number, number>();
/** tick où un nœud vital (méthane, ichor) a été abandonné, pour le pardonner plus tard. */
const forgive = new Map<number, number>();
const failures = new Map<number, number>();
/** tracé resté en chemin (plus de maxPath tuiles) : cible -> bout d'où repartir. */
const relay = new Map<number, Pt>();
/** biomasse déjà dépensée en pousses vers chaque cible. */
const spentOn = new Map<number, number>();

// ------------------------------------------------------------ lecture du réseau
const BIT: Record<ItemId, number> = {
  biomasse: 1, minerai_fer: 2, minerai_or: 4, fer: 8, or: 16, methane: 32, ichor: 64, chitine: 128, neurogel: 256,
};
const ORE = BIT.minerai_fer | BIT.minerai_or;
const MINERAL = ORE | BIT.fer | BIT.or | BIT.methane | BIT.ichor;
interface Net {
  order: Segment[];
  kids: Map<number, Segment[]>;
  /** matières qui sortent du segment vers le cerveau. */
  mask: Map<number, number>;
  depth: Map<number, number>;
  /** nombre de bouts de ligne enracinés, par type de nœud. */
  rooted: Map<NodeKind, number>;
  /** matières de tout le tentacule qui part du cerveau et porte ce segment (le tronc est partagé). */
  rootMask: Map<number, number>;
}
const keyOf = (g: Segment): number => tkey(g.x, g.y);

function readNet(): Net {
  const kids = new Map<number, Segment[]>();
  const order: Segment[] = [];
  for (const g of s.segments.values()) {
    if (!g.connected) continue;
    if (g.parent === -1) order.push(g);
    else { const l = kids.get(g.parent); if (l) l.push(g); else kids.set(g.parent, [g]); }
  }
  const depth = new Map<number, number>();
  for (let i = 0; i < order.length; i++) {
    const g = order[i], k = keyOf(g);
    const o = g.organ !== 0 ? s.organs.get(g.organ) : undefined;
    depth.set(k, g.parent === -1 ? 0 : (depth.get(g.parent) as number) + 1);
    const ks = kids.get(k);
    if (ks) for (const c of ks) order.push(c);
  }
  const mask = new Map<number, number>();
  const rooted = new Map<NodeKind, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const g = order[i], k = keyOf(g);
    let m = mask.get(k) ?? 0;
    if (g.rooted) {
      const n = nodeAt(s, g.x, g.y);
      if (n && NODES[n.kind]) {
        m |= BIT[NODES[n.kind].item];
        // un nœud traversé par une ligne chargée n'absorbe presque rien : seuls les bouts comptent
        if (!kids.has(k)) rooted.set(n.kind, (rooted.get(n.kind) ?? 0) + 1);
      }
    }
    const o = g.organ !== 0 ? s.organs.get(g.organ) : undefined;
    mask.set(k, m);
    if (g.parent !== -1) mask.set(g.parent, (mask.get(g.parent) ?? 0) | m);
  }
  const rootMask = new Map<number, number>();
  for (const g of order) {
    const k = keyOf(g);
    rootMask.set(k, g.parent === -1 ? (mask.get(k) ?? 0) : (rootMask.get(g.parent) ?? 0));
  }
  return { order, kids, mask, depth, rooted, rootMask };
}

// ------------------------------------------------------------ pousse
/** biomasse dépensée en pousses par le bot, par motif (pour le bilan). */
const botSpend: Record<string, number> = {};
/** dépenses récentes par motif : [tic, biomasse]. */
const spendLog: [number, string, number][] = [];
function recentSpend(tag: string): number {
  while (spendLog.length > 0 && spendLog[0][0] < s.tick - 10 * 60 * TPS) spendLog.shift();
  let n = 0;
  for (const [, t, v] of spendLog) if (t === tag) n += v;
  return n;
}
function push(from: Pt, to: Pt, tag: string): boolean {
  const before = s.growth.length, bio = s.stock.biomasse;
  const ok = applyCommand(s, { type: 'pousser', from, to }).ok;
  if (ok) { botSpend[tag] = (botSpend[tag] ?? 0) + (bio - s.stock.biomasse); spendLog.push([s.tick, tag, bio - s.stock.biomasse]); }
  return ok && s.growth.length >= before;
}
/** Segment relié le plus proche de la cible (parmi ceux qui portent `need`, si donné). */
function nearestFrom(net: Net, to: Pt, need = 0, avoid = 0, maxDepth = Infinity, trunk = false): { from: Pt; d2: number } {
  // le cerveau ne porte qu'un nombre limité de tentacules : ensuite on se branche sur l'existant
  const fromBrain = need === 0 && (net.order.length === 0 || rootCount(s) < maxRoots(s));
  let best: Pt = { x: 0, y: 0 }, bd = fromBrain ? to.x * to.x + to.y * to.y : Infinity;
  for (const g of net.order) {
    const m = net.mask.get(keyOf(g)) ?? 0;
    if ((need !== 0 && (m & need) === 0) || (m & avoid) !== 0 || (net.depth.get(keyOf(g)) as number) > maxDepth) continue;
    // trunk : tout le tentacule jusqu'au cerveau doit être libre de ces matières (un tronc partagé les étouffe)
    if (trunk && ((net.rootMask.get(keyOf(g)) ?? 0) & avoid) !== 0) continue;
    const d = (g.x - to.x) ** 2 + (g.y - to.y) ** 2;
    if (d < bd) { bd = d; best = g; }
  }
  return { from: { x: best.x, y: best.y }, d2: bd };
}

/**
 * Pousse vers le nœud libre de ce type le plus proche du réseau. `worth` : part de la
 * quantité du nœud que le trajet a le droit de coûter (0 = peu importe).
 */
function grow(net: Net, kind: NodeKind, maxR: number, worth = 0, need = 0, keep = 0, avoid = 0): boolean {
  const list = spots.get(kind);
  if (!list) return false;
  let best: Spot | null = null, bestFrom: Pt = { x: 0, y: 0 }, bd = Infinity, tried = 0;
  for (const sp of list) {
    if (sp.d > maxR) break;
    const k = tkey(sp.x, sp.y);
    if (aimed.has(k) || s.segments.has(k)) continue;
    let near = nearestFrom(net, sp, need, avoid, Infinity, avoid !== 0);
    // pas de ligne propre à portée raisonnable : on se branche où on peut
    if (avoid !== 0 && near.d2 > 60 * 60) near = nearestFrom(net, sp, need);
    if (near.d2 < bd) { bd = near.d2; best = sp; bestFrom = near.from; }
    if (++tried >= 40) break;
  }
  if (best === null) return false;
  const k = tkey(best.x, best.y);
  const tip = relay.get(k);
  if (tip !== undefined) {
    const g = s.segments.get(tkey(tip.x, tip.y));
    if (g !== undefined && g.connected) bestFrom = tip; else relay.delete(k);
  }
  const plan = planGrowth(s, bestFrom, best);
  if (plan.path.length === 0) { aimed.set(k, -1); return false; }
  const end = plan.path[plan.path.length - 1];
  const reaches = end.x === best.x && end.y === best.y;
  // détour trop long, ou cul-de-sac : on oublie ce nœud
  const before = Math.abs(bestFrom.x - best.x) + Math.abs(bestFrom.y - best.y);
  const after = Math.abs(end.x - best.x) + Math.abs(end.y - best.y);
  if (!reaches && after > before - 10) { aimed.set(k, -1); return false; }
  if (worth > 0 && plan.cost > best.value * worth) { aimed.set(k, -1); return false; }
  if (!plan.ok || s.stock.biomasse - plan.cost < keep) return false; // pas assez de biomasse : on attend
  const bio0 = s.stock.biomasse;
  if (!push(bestFrom, best, 'k' + kind)) return false;
  // une ligne qu'on doit refaire sans cesse (coupée plus vite qu'elle ne rend) : on l'abandonne un moment
  const spent = (spentOn.get(k) ?? 0) + bio0 - s.stock.biomasse;
  spentOn.set(k, spent);
  if (spent > Math.max(240, 3.5 * best.d)) { aimed.set(k, s.tick + 15 * 60 * TPS); spentOn.delete(k); }
  if (reaches) { aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 10 * TPS); relay.delete(k); }
  else {
    // étape intermédiaire : on repartira du bout
    relay.set(k, end);
    const f = (failures.get(k) ?? 0) + 1;
    failures.set(k, f);
    if (f > 6) aimed.set(k, -1);
  }
  return true;
}

/** Lance une pousse vers ce nœud ; note l'échec si le chemin n'existe pas. */
function growTo(from: Pt, sp: Spot, keep: number, budget = Infinity): boolean {
  const k = tkey(sp.x, sp.y);
  const plan = planGrowth(s, from, sp);
  const end = plan.path[plan.path.length - 1];
  if (plan.path.length === 0 || end.x !== sp.x || end.y !== sp.y) {
    const f = (failures.get(k) ?? 0) + 1;
    failures.set(k, f);
    if (plan.path.length === 0 || f > 2) { aimed.set(k, -1); return false; }
  }
  if (plan.cost > budget) { aimed.set(k, s.tick + 60 * TPS); return false; } // trop cher d'ici : on y repensera
  if (!plan.ok || s.stock.biomasse - plan.cost < keep) return false;
  if (!push(from, sp, 'arbres')) return false;
  if (end.x === sp.x && end.y === sp.y) aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 10 * TPS);
  return true;
}

/** Richesse (quantités restantes) des nœuds sans segment à moins de `radius` tuiles. */
function sectorValue(x0: number, y0: number, radius: number): number {
  const r = Math.floor(radius);
  let v = 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > radius * radius || s.segments.has(tkey(x0 + dx, y0 + dy))) continue;
    const n = nodeAt(s, x0 + dx, y0 + dy);
    if (n) v += n.kind === NodeKind.Arbre ? n.amount : Math.min(n.amount, 150);
  }
  return v;
}

/**
 * Nodules : le bot ne clique plus chaque arbre. Il greffe un nodule là où le secteur est
 * riche et pas déjà tenu par un autre, et retire ceux dont le secteur est vide.
 */
let noduleTurn = 0;
function manageNodules(net: Net): void {
  const radius = sectorRadius(s);
  const nodules: Organ[] = [];
  for (const o of s.organs.values()) if (o.type === 'nodule') nodules.push(o);
  for (const o of nodules) {
    if ((o.id + noduleTurn) % 8 === 0 && o.building === 0 && sectorValue(o.x, o.y, radius) === 0) {
      applyCommand(s, { type: 'retirer', x: o.x, y: o.y });
    }
  }
  noduleTurn++;
  if (s.stock.biomasse < (ORGANS.nodule.cost.biomasse ?? 0) + 40) return;
  const apart = radius * radius;
  let best: Segment | null = null, bs = 80;
  for (let i = noduleTurn % 4; i < net.order.length; i += 4) {
    const g = net.order[i];
    const k = keyOf(g);
    // pas sur une ligne de minerai (les arbres s'y étoufferaient), ni au bout du monde
    if (g.organ !== 0 || ((net.mask.get(k) ?? 0) & MINERAL) !== 0 || (net.depth.get(k) as number) > 110) continue;
    let far = true;
    for (const o of nodules) if ((o.x - g.x) ** 2 + (o.y - g.y) ** 2 < apart) { far = false; break; }
    if (!far) continue;
    const v = sectorValue(g.x, g.y, radius);
    if (v > bs) { bs = v; best = g; }
  }
  if (best !== null) applyCommand(s, { type: 'organe', organ: 'nodule', x: best.x, y: best.y });
}

/** Expédition vers le bosquet le plus rentable hors de portée des nodules. */
function growTrees(net: Net, n: number, maxR: number): number {
  let done = 0;
  // rien à portée de main : expédition vers un bosquet
  let best: Spot | null = null, bestFrom: Pt = { x: 0, y: 0 }, bs = 0, tried = 0;
  for (const sp of spots.get(NodeKind.Arbre) ?? []) {
    if (sp.d > maxR) break;
    if (sp.value < 120) continue;
    const k = tkey(sp.x, sp.y);
    if (aimed.has(k) || s.segments.has(k)) continue;
    const near = nearestFrom(net, sp, 0, MINERAL, 80);
    const score = sp.value * 0.5 - Math.sqrt(near.d2) * 2.6;
    if (score > bs) { bs = score; best = sp; bestFrom = near.from; }
    if (++tried >= 60) break;
  }
  if (best !== null && growTo(bestFrom, best, 0, best.value * 0.5)) done++;
  return done;
}

// ------------------------------------------------------------ organes
const nearBrain = (t: OrganId): number => { let n = 0; for (const o of s.organs.values()) if (o.type === t && o.x * o.x + o.y * o.y < 400) n++; return n; };
const count = (t: OrganId): number => { let n = 0; for (const o of s.organs.values()) if (o.type === t) n++; return n; };

/** Pose un organe de tapis près du cerveau, du côté de l'assaut annoncé. */
/** Direction (radians) d'où l'assaut annoncé arrivera au cerveau : le long du tracé, pas en ligne droite. */
function frontDir(): number {
  const route = assaultRoute(s);
  for (let i = route.length - 1; i >= 0; i--) {
    const p = route[i];
    const dx = p.x - s.brain.x - 0.5, dy = p.y - s.brain.y - 0.5;
    if (dx * dx + dy * dy >= 14 * 14) return Math.atan2(dy, dx);
  }
  return s.waves.dir;
}
/** Un Abysse (en chantier ou debout) existe-t-il sur la planète ? */
function krakenPose(): boolean {
  for (const o of s.organs.values()) if (o.type === 'abysse') return true;
  return false;
}
/** Cherche la tuile de pose de l'Abysse la plus proche du cerveau (grand lac à 3 tuiles) et la pose ; sinon pousse un tentacule vers elle. */
function placerAbysse(): boolean {
  kra.tentative++;
  let bx = 0, by = 0, bd = Infinity;
  for (let y = -60; y <= 60; y++) for (let x = -60; x <= 60; x++) {
    const d = x * x + y * y;
    if (d >= bd || !canPlaceOrgan(s, 'abysse', x, y).ok) continue;
    bd = d; bx = x; by = y;
  }
  if (bd === Infinity) return false;
  if (applyCommand(s, { type: 'organe', organ: 'abysse', x: bx, y: by }).ok) { kra.poses++; return true; }
  return false;
}
function placeNear(type: OrganId, spread = 0.6, rayon = 15, angle?: number): boolean {
  if (s.evo.stage < ORGANS[type].stage) return false;
  const a = angle ?? frontDir();
  let bx = 0, by = 0, bs = -Infinity;
  for (let y = -rayon; y <= rayon; y++) for (let x = -rayon; x <= rayon; x++) {
    const sc = (x * Math.cos(a) + y * Math.sin(a)) - Math.hypot(x, y) * spread;
    if (sc <= bs || !canPlaceOrgan(s, type, x, y).ok) continue;
    bs = sc; bx = x; by = y;
  }
  if (bs === -Infinity) return false;
  return applyCommand(s, { type: 'organe', organ: type, x: bx, y: by }).ok;
}

// ------------------------------------------------------------ joueur débutant (--debutant)
/** Épines voulues autour du cerveau par le débutant, selon l'assaut. */
const debEpines = (): number => Math.min(40, debEpinesArg[0] + debEpinesArg[1] * s.waves.number);
/** Angle de la prochaine épine du débutant : tout autour du cerveau (angle d'or), sans regarder d'où vient l'assaut. */
const debAngle = (): number => nearBrain('epine') * 2.39996;
const debVu = new Map<string, number>();
let debProchain = 0;
/** Réaction du débutant à une consigne : 20 à 40 s, selon la graine et la consigne. */
function debDelai(id: string): number {
  let h = seed * 31;
  for (let k = 0; k < id.length; k++) h = (h * 33 + id.charCodeAt(k)) % 100003;
  return (20 + (h % 21)) * TPS;
}
/** Le profil « suit » : la consigne de défense affichée (celle du Rouleau-forge passe devant, comme dans le HUD), appliquée après le délai de réaction. */
function debGuide(): void {
  if (debutant !== 'suit' || s.gameOver) return;
  let a = null as ReturnType<typeof conseilRouleau>;
  try { a = conseilRouleau(s) ?? defenseAdvice(s, { net: 10 }); } catch { a = null; }
  if (a === null || !['def-renforcer', 'def-remplacer', 'boss-rouleau-prepare'].includes(a.id)) { debVu.clear(); return; }
  for (const k of [...debVu.keys()]) if (k !== a.id) debVu.delete(k);
  if (!debVu.has(a.id)) debVu.set(a.id, s.tick);
  if (s.tick - (debVu.get(a.id) as number) < debDelai(a.id) || s.tick < debProchain) return;
  let type = a.outil as OrganId | undefined;
  if (a.id === 'def-renforcer') { const r = defenseReport(s); if (r !== null) type = r.epinesShort > 0 ? 'epine' : 'aiguillon'; }
  if (type === undefined || !(type in ORGANS)) return;
  if (placeNear(type, 0.6, 15, a.id === 'boss-rouleau-prepare' ? s.waves.dir : frontDir())) debProchain = s.tick + 6 * TPS;
}

/**
 * Défense réactive : une épine (ou un aiguillon contre ce qui vole) près de chaque
 * humain qui ronge l'infestation hors de portée des organes déjà posés.
 */
function defend(reserve: Cost): void {
  if (s.humans.size === 0) return;
  let placed = 0, looked = 0;
  for (const h of s.humans.values()) {
    if (placed >= 1 || looked >= 8) break;
    const def = HUMANS[h.type];
    const type: OrganId = def.flying ? 'aiguillon' : 'epine';
    const odef = ORGANS[type];
    if (s.evo.stage < odef.stage || !canAffordCost(odef.cost, def.flying ? reserve : {})) continue;
    if (s.stock.biomasse < (odef.cost.biomasse ?? 0) + 60) continue;
    const hx = Math.floor(h.x), hy = Math.floor(h.y);
    // défense en profondeur : on ne court pas après ceux qui grignotent les bouts de ligne lointains
    if (hx * hx + hy * hy > 34 * 34) continue;
    // encore loin de l'infestation : on attend qu'il arrive
    let close = false;
    for (let d = 0; d <= 6 && !close; d += 3) {
      close = s.tapis.has(tkey(hx + d, hy)) || s.tapis.has(tkey(hx - d, hy)) || s.tapis.has(tkey(hx, hy + d)) || s.tapis.has(tkey(hx, hy - d));
    }
    if (!close) continue;
    looked++;
    const reach = (odef.range as number) * s.evo.mods.organRange;
    let cover = 0;
    for (const o of s.organs.values()) {
      const od = ORGANS[o.type];
      if (!od.range || (def.flying ? !od.hitsAir : !od.hitsGround)) continue;
      if (Math.hypot(o.x + 0.5 - h.x, o.y + 0.5 - h.y) <= od.range * s.evo.mods.organRange) cover++;
    }
    if (cover >= (def.hp > 1000 ? 14 : def.hp > 200 ? 5 : 2)) continue;
    let bx = 0, by = 0, bs = Infinity;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const x = hx + dx, y = hy + dy;
      const d = Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y);
      if (d < 2 || d > reach - 0.5) continue;
      // plutôt du côté du cerveau : l'humain vient vers nous
      const sc = Math.abs(d - 4.5) + Math.hypot(x, y) * 0.05;
      if (sc >= bs || !canPlaceOrgan(s, type, x, y).ok) continue;
      bs = sc; bx = x; by = y;
    }
    if (bs === Infinity) continue;
    if (applyCommand(s, { type: 'organe', organ: type, x: bx, y: by }).ok) { placed++; stats.organsPlaced++; }
  }
}

/**
 * Digesteurs et glandes : posés sur le tapis près du cerveau, ils puisent dans le stock. Le bot
 * en pose selon le minerai qui attend, puis règle recettes et débits selon ses besoins.
 */
function managePlants(wantChitine: number, wantGel: boolean, finPartie = false, gelManque = 0): void {
  if (s.evo.stage < 2) return;
  const st = s.stock, bio = st.biomasse;
  const raw = st.minerai_fer + st.minerai_or;
  const digesters = count('digesteur');
  if (digesters < Math.min(4, 1 + Math.floor(raw / 150)) && bio > 90 && canAffordCost(ORGANS.digesteur.cost)) placeNear('digesteur', 2.2);
  const glands: Organ[] = [];
  for (const o of s.organs.values()) if (o.type === 'glande') glands.push(o);
  // fin de partie : une glande à neurogel de plus par tranche de 400 qui manque (4 au plus), tant que l'or et le méthane suivent
  const gelN = finPartie && wantGel && st.or > 150 && st.methane > 300 ? Math.min(4, 1 + Math.floor(gelManque / 400)) : 1;
  const GEL_RANG = [1, 3, 5, 4];
  // --eco : au stade 3, une glande à chitine (la première) et autant de glandes à neurogel que le manque le demande (6 au plus)
  const gelEco = eco && s.evo.stage === 3 && wantGel && st.or > 150 && st.methane > 200 ? Math.min(6, 1 + Math.floor(gelManque / 250)) : 0;
  const glandesVoulues = Math.max(s.evo.stage >= 3 ? 3 : 1, gelN > 1 ? GEL_RANG[gelN - 1] + 1 : 0, gelEco > 0 ? 1 + gelEco : 0);
  if (glands.length < glandesVoulues && bio > 160 && canAffordCost(ORGANS.glande.cost)) placeNear('glande', 2.2);
  // la première et la troisième font la chitine (matrices, mutations), la seconde le neurogel ;
  // débit coupé quand le produit suffit ou que la biomasse manque
  const needChit = st.chitine < wantChitine && bio >= 120;
  glands.forEach((o, n) => {
    const recipe = n === 1 || (gelN > 1 && GEL_RANG.indexOf(n) >= 0 && GEL_RANG.indexOf(n) < gelN) || (gelEco > 0 && n >= 1 && n <= gelEco) ? 1 : 0;
    const rate = recipe === 0 ? (needChit ? 1 : 0) : (wantGel ? 1 : 0);
    if ((o.recipe ?? 0) !== recipe || (o.rate ?? 1) !== rate) applyCommand(s, { type: 'regler', id: o.id, rate, recipe });
  });
}

// ------------------------------------------------------------ taille des branches mortes
const deadSince = new Map<number, number>();
function prune(net: Net): void {
  const busy = new Set<number>();
  for (const job of s.growth) {
    busy.add(job.fromKey);
    for (let i = 0; i < job.index; i++) busy.add(tkey(job.path[i].x, job.path[i].y));
  }
  const idle = (g: Segment): boolean =>
    !g.rooted && g.organ === 0 && g.item === null && !busy.has(keyOf(g)) && g.x * g.x + g.y * g.y > 18 * 18;
  let cuts = 0;
  for (const g of net.order) {
    const k = keyOf(g);
    if (net.kids.has(k) || !idle(g)) { deadSince.delete(k); continue; }
    const since = deadSince.get(k);
    if (since === undefined) { deadSince.set(k, s.tick); continue; }
    if (s.tick - since < 10 * TPS || cuts >= 4) continue;
    // remonte la branche tant qu'elle ne sert qu'à ce bout mort
    let cur = g;
    for (;;) {
      const p = cur.parent === -1 ? undefined : s.segments.get(cur.parent);
      if (!p || !idle(p) || (net.kids.get(cur.parent) as Segment[]).length !== 1) break;
      cur = p;
    }
    deadSince.delete(k);
    applyCommand(s, { type: 'retirer', x: cur.x, y: cur.y });
    stats.pruned++;
    cuts++;
  }
  if (deadSince.size > 4 * s.segments.size + 100) {
    for (const k of deadSince.keys()) if (!s.segments.has(k)) deadSince.delete(k);
  }
}

// ------------------------------------------------------------ ruche flottante
const rucheStats = { poses: 0, ordres: 0, dards: 0, chutes: 0, loin: 0 };
/** --x-ruche, une fois par seconde : pose la ruche dès qu'elle est payée (réserve de biomasse comprise), puis la mène vers le bastion le plus proche. */
function piloterRuche(): void {
  if (s.evo.stage < ORGANS.ruchevol.stage) return;
  if (count('ruchevol') < 1 && s.stock.biomasse > 1400 && canAffordCost(ORGANS.ruchevol.cost, { biomasse: 400 }) && placeNear('ruchevol', 1.2)) rucheStats.poses++;
  for (const o of s.organs.values()) {
    if (o.type !== 'ruchevol' || o.ruche === undefined || o.ruche.z < 1 || o.ruche.tx !== undefined) continue;
    // au-dessus du bastion le plus proche : à défaut, la forteresse ouverte
    let cible: Outpost | null = null, bd = Infinity;
    for (const p of s.outposts.values()) {
      if (p.hp <= 0 || (p.kind !== 'bastion' && p.kind !== 'forteresse')) continue;
      const d = (p.x - o.x) * (p.x - o.x) + (p.y - o.y) * (p.y - o.y);
      if (d < bd) { bd = d; cible = p; }
    }
    if (cible === null) continue;
    // point de la droite colonie-bastion le plus loin permis : la ruche s'arrête à la portée de son fil de soie
    const a = ancrePlusProche(s, cible.x + 0.5, cible.y + 0.5);
    const k = a.d <= RUCHE.range - 1 ? 1 : (RUCHE.range - 1) / a.d;
    const tx = Math.floor(a.x + (cible.x + 0.5 - a.x) * k), ty = Math.floor(a.y + (cible.y + 0.5 - a.y) * k);
    if (applyCommand(s, { type: 'ruche', id: o.id, x: tx, y: ty }).ok) rucheStats.ordres++;
  }
}

// ------------------------------------------------------------ arche volante
/** Le meilleur bosquet à 50..140 tuiles du cerveau : beaucoup d'arbres autour, pas trop loin. */
function bosquetArche(): Pt | null {
  let best: Pt | null = null, bs = -Infinity;
  for (const sp of spots.get(NodeKind.Arbre) ?? []) {
    if (sp.d < 50 || sp.d > 140 || sp.value < 800) continue;
    const sc = sp.value - sp.d * 6;
    if (sc > bs && terrainAt(s, sp.x, sp.y) === Terrain.Sol) { bs = sc; best = { x: sp.x, y: sp.y }; }
  }
  return best;
}
/** --x-arche, une fois par seconde : pose l'Arche dès qu'elle est payée, la mène au bosquet, y pousse des tentacules depuis son noyau. */
function piloterArche(i: number): void {
  const a = s.arche;
  if (a === undefined) {
    if (s.evo.stage < ORGANS.arche.stage || count('arche') > 0) return;
    if (s.stock.biomasse >= (ORGANS.arche.cost.biomasse ?? 0) && canAffordCost(ORGANS.arche.cost) && placeNear('arche', 1.8)) { archeStats.poses++; if (archeStats.tPose < 0) archeStats.tPose = i; }
    return;
  }
  const loin = Math.hypot(a.x - s.brain.x, a.y - s.brain.y);
  if (loin > archeStats.loinMax) archeStats.loinMax = loin;
  if (a.z < 1) return;
  if (a.tx !== undefined) return;
  if (archeStats.cible === null) {
    const c = bosquetArche();
    if (c === null) return;
    archeStats.cible = c;
  }
  const c = archeStats.cible;
  if (Math.hypot(a.x - c.x - 0.5, a.y - c.y - 0.5) > 1.5) {
    if (applyCommand(s, { type: 'arche', x: c.x, y: c.y }).ok) archeStats.ordres++;
    return;
  }
  if (archeStats.tArrivee < 0) archeStats.tArrivee = i;
  if (i % (5 * TPS) !== 0 || racinesArche(s) >= ARCHE.racines || s.stock.biomasse < 300) return;
  // l'arbre plein le plus proche du noyau, hors des tuiles occupées
  let best: Pt | null = null, bd = Infinity;
  for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
    const x = a.gx + dx, y = a.gy + dy, d = dx * dx + dy * dy;
    if (d < 9 || d >= bd || d > 196) continue;
    const n = nodeAt(s, x, y);
    if (n === null || n.kind !== NodeKind.Arbre || n.amount <= 0 || s.segments.has(tkey(x, y))) continue;
    bd = d; best = { x, y };
  }
  if (best === null) return;
  const plan = planGrowth(s, { x: a.gx, y: a.gy }, best);
  if (plan.ok && applyCommand(s, { type: 'pousser', from: { x: a.gx, y: a.gy }, to: best }).ok) archeStats.pousses++;
}
/** Ce que l'Arche rapporte, mesuré à la fin : segments (et enracinés) de son réseau, organes sur son tapis, paquets passés par son cordon. */
function mesureArche(): { seg: number; racines: number; paquets: number; organes: number; nodules: number } {
  let seg = 0, racines = 0, paquets = 0, organes = 0, nodules = 0;
  for (const g of s.segments.values()) {
    if (g.ancre === true && g.parent === -1) { racines++; paquets += g.flowed; }
  }
  for (const g of s.segments.values()) {
    if (!g.connected) continue;
    let c: Segment | undefined = g;
    for (let n = 0; c !== undefined && c.parent !== -1 && n < 4000; n++) c = s.segments.get(c.parent);
    if (c !== undefined && c.ancre === true && c.parent === -1) seg++;
  }
  if (s.arche !== undefined) {
    for (const o of s.organs.values()) {
      if (Math.hypot(o.x - s.arche.gx, o.y - s.arche.gy) <= ARCHE.rayon + 0.5 && o.type !== 'arche') organes++;
      if (o.type === 'nodule' && o.connected && Math.hypot(o.x - s.arche.gx, o.y - s.arche.gy) < 40) nodules++;
    }
  }
  return { seg, racines, paquets, organes, nodules };
}

// ------------------------------------------------------------ siège
let siegeJob = -1;
let siegePause = 0;
/** Prochaine cible de conquête attaquable : le bastion debout le plus proche, sinon la forteresse ouverte. */
function siegeTarget(): Outpost | null {
  let best: Outpost | null = null, bd = Infinity;
  for (const p of s.outposts.values()) {
    if (p.hp <= 0 || p.shielded || (p.kind !== 'bastion' && p.kind !== 'forteresse')) continue;
    const d = p.x * p.x + p.y * p.y;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
/**
 * Siège (sim-07) : une ligne jusqu'à un camp à 12 tuiles de la cible. Le camp a deux rangs :
 * devant, des bombardes (hors de portée des canons, la cible à portée des leurs) couvertes par
 * des épines et des nids ; derrière, couveuses et matrices dont la meute part à l'assaut.
 */
let campMemo: { id: number; x: number; y: number } | null = null;
/** camps qu'on n'a pas su atteindre ; progrès de la ligne vers le camp courant. */
const bannedCamps = new Set<number>();
let campBest = Infinity, campSince = 0;
/** distance du camp (bout de ligne) à la cible : les bombardes s'y posent à portée. */
const CAMP_DIST = 12;
/** méthane gardé pour les tirs des bombardes, et seuil avant d'en poser. */
const SIEGE_METHANE = 200, SIEGE_METHANE_START = 150;
/**
 * Camp de siège : à CAMP_DIST de la cible, du côté du cerveau. Pour la forteresse, du côté
 * opposé au tracé des assauts (qui partent d'elle et suivent le chemin) : la ligne de siège ne
 * doit pas longer la route des humains.
 */
function campFor(target: Outpost): Pt {
  if (campMemo !== null && campMemo.id === target.id) return campMemo;
  const d = Math.hypot(target.x, target.y);
  let best: Pt = { x: Math.round(target.x - (target.x / d) * CAMP_DIST), y: Math.round(target.y - (target.y / d) * CAMP_DIST) };
  let bs = -Infinity;
  const route = target.kind === 'forteresse' ? assaultRoute(s) : [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const x = Math.round(target.x + Math.cos(a) * CAMP_DIST), y = Math.round(target.y + Math.sin(a) * CAMP_DIST);
    if (terrainAt(s, x, y) !== Terrain.Sol || bannedCamps.has(tkey(x, y))) continue;
    let away = 40;
    for (const p of route) away = Math.min(away, Math.hypot(p.x - x, p.y - y));
    // loin de la route (forteresse), mais pas au bout du monde
    const sc = away - (target.kind === 'forteresse' ? 0.35 : 1) * Math.hypot(x, y);
    if (sc > bs) { bs = sc; best = { x, y }; }
  }
  campMemo = { id: target.id, x: best.x, y: best.y };
  campBest = Infinity; campSince = s.tick;
  return best;
}
let fortressPush = false;
/** tic d'ouverture de la forteresse ; au stade 3, on l'assiège quand même passé ce délai. */
let fortressOpenAt = Infinity;
const FORTRESS_WAIT = 20 * 60 * TPS;
/** camps des sièges terminés : leurs couveuses, matrices et bombardes sont retirées (elles serviraient pour rien). */
const dismantle: Pt[] = [];
function dismantleCamps(): void {
  const site = dismantle.shift();
  if (site === undefined) return;
  for (const o of [...s.organs.values()]) {
    if ((ORGANS[o.type].spawn === undefined && o.type !== 'bombarde') || (o.x - site.x) ** 2 + (o.y - site.y) ** 2 > 40 * 40) continue;
    applyCommand(s, { type: 'retirer', x: o.x, y: o.y });
  }
}
/** Pose un organe de tapis près de (cx,cy), à une distance de la cible comprise entre rmin et rmax. */
function placeRing(type: OrganId, cx: number, cy: number, target: Outpost, rmin: number, rmax: number): boolean {
  let bx = 0, by = 0, bs = Infinity;
  for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
    const x = cx + dx, y = cy + dy;
    const r = Math.hypot(x - target.x, y - target.y);
    if (r < rmin || r > rmax) continue;
    const sc = dx * dx + dy * dy;
    if (sc >= bs || !canPlaceOrgan(s, type, x, y).ok) continue;
    bs = sc; bx = x; by = y;
  }
  return bs !== Infinity && applyCommand(s, { type: 'organe', organ: type, x: bx, y: by }).ok;
}
function siege(net: Net, reserve: Cost): void {
  dismantleCamps();
  const target = siegeTarget();
  // on n'ouvre un siège qu'en position de force, et jamais deux coup sur coup : chaque bastion abattu durcit tout
  if (target === null || s.evo.stage < 3 || process.argv.includes('--sans-siege')) return;
  // pendant la pause entre deux sièges, la ligne vers le prochain camp avance déjà (sans entrer dans la portée des créatures)
  const paused = s.tick < siegePause;
  const fortress = target.kind === 'forteresse';
  // un joueur correct atteint le stade Cortex avant de s'attaquer à la forteresse
  // (...sauf s'il y reste bloqué : passé FORTRESS_WAIT après l'ouverture, on assiège au stade 3)
  if (fortress && s.evo.stage < 4 && s.tick - fortressOpenAt < FORTRESS_WAIT) return;
  const big = fortress ? CONQUEST.fortress : CONQUEST.bastion;
  // la forteresse se prépare : grosse réserve, pas en plein assaut (une fois lancé, le siège tient jusqu'au bout)
  if (fortress && !fortressPush && !paused) {
    if (s.stock.biomasse < 1200 || s.waves.phase !== 'calme') return;
    fortressPush = true;
  }
  const { x: cx, y: cy } = campFor(target);
  const near = nearestFrom(net, { x: cx, y: cy }, 0, 0);
  // la ligne n'avance plus depuis longtemps : ce camp est hors d'atteinte, on en prend un autre
  if (near.d2 < campBest - 8) { campBest = near.d2; campSince = s.tick; }
  else if (near.d2 > 36 && s.tick - campSince > 8 * 60 * TPS) {
    bannedCamps.add(tkey(cx, cy)); campMemo = null; campBest = Infinity; campSince = s.tick;
    return;
  }
  const bio = s.stock.biomasse;
  const safe = big.range + 1.5;
  // la ligne : nids et nodules tous les quelques pas
  const tip = near.from;
  if (tip.x * tip.x + tip.y * tip.y > 30 * 30) {
    let nid = false, nod = false;
    for (const o of s.organs.values()) {
      const d2 = (o.x - tip.x) ** 2 + (o.y - tip.y) ** 2;
      if (o.type === 'nid' && d2 < 12 * 12) nid = true;
      if (o.type === 'nodule' && d2 < 10 * 10) nod = true;
    }
    if (!nid && bio > 150 && canAffordCost(ORGANS.nid.cost) && placeRing('nid', tip.x, tip.y, target, safe, Infinity)) return;
    // (un nodule sans rien à prendre serait retiré aussitôt par manageNodules : on ne le pose que sur un secteur riche)
    if (!nod && bio > 120 && canPlaceOrgan(s, 'nodule', tip.x, tip.y).ok && sectorValue(tip.x, tip.y, sectorRadius(s)) > 80) { applyCommand(s, { type: 'organe', organ: 'nodule', x: tip.x, y: tip.y }); return; }
  }
  if (paused && near.d2 <= (CONQUEST.siegeRange + 2) ** 2) return;
  if (near.d2 > 4) {
    // contre la forteresse, la ligne est longue et souvent coupée : on ne la refait pas à crédit,
    // sinon le stock reste collé au plancher et plus rien n'éclôt au camp
    if (!s.growth.some((j) => j.id === siegeJob) && bio >= (fortress ? 600 : 220) && !(fortress && recentSpend('siege') > 2500 + bio / 2)) {
      const before = s.growth.length;
      if (push(near.from, { x: cx, y: cy }, 'siege') && s.growth.length > before) siegeJob = s.growth[s.growth.length - 1].id;
    }
    // le réseau touche presque le camp (le point visé peut être inaccessible) : on bâtit déjà
    if (near.d2 > 12 * 12) return;
  }
  if (paused) return;
  let hatch = 0, wombs = 0, nests = 0, guns = 0, air = 0, bombs = 0, cocons = 0;
  for (const o of s.organs.values()) {
    if ((o.x - cx) ** 2 + (o.y - cy) ** 2 > 14 * 14) continue;
    if (o.type === 'couveuse') hatch++; else if (o.type === 'matrice') wombs++; else if (o.type === 'nid') nests++; else if (o.type === 'epine') guns++; else if (o.type === 'aiguillon') air++; else if (o.type === 'bombarde') bombs++; else if (o.type === 'cocon_royal') cocons++;
  }
  const bombRange = (ORGANS.bombarde.range as number) * s.evo.mods.organRange - 0.3;
  // les réserves dorment : on grossit le camp
  const extra = Math.min(2, Math.floor(bio / 4000));
  // un camp qui grossit avec la biomasse dormante : les bastions des planètes lointaines ont une grosse garnison
  const more = Math.min(4, Math.floor(bio / 5000));
  // contre la forteresse (tir de zone), des broyeurs plutôt qu'une nuée de rampants
  const want = fortress ? { bombs: 5, hatch: 1 + (extra >> 1) + more, nests: 2, wombs: 3 + extra + (more >> 1), guns: 6, air: 2 } : { bombs: 3 + more, hatch: 3 + (more >> 1), nests: 2, wombs: 1 + (more >> 1), guns: 6 + more, air: 0 };
  const back = big.range + 4;
  // premier rang : les nids (réparations), puis les bombardes dès qu'il y a du méthane pour tirer, et les épines qui les couvrent
  // chaque essai qui échoue (pas de place, ou rien à payer) laisse la main au suivant : un rang plein ne bloque plus le camp
  const tries: (() => boolean)[] = [
    // --x-ailes : au stade 4, un cocon royal au camp de siège (la méga part de là, elle ne marche pas depuis le cerveau)
    () => ailes && s.evo.stage >= 4 && cocons < 1 && bio > 1500 && canAffordCost(ORGANS.cocon_royal.cost) && placeRing('cocon_royal', cx, cy, target, back, Infinity),
    () => nests < want.nests && bio > 140 && canAffordCost(ORGANS.nid.cost) && placeRing('nid', cx, cy, target, safe, bombRange),
    () => bombs < want.bombs && s.stock.methane > SIEGE_METHANE_START && bio > 200 && canAffordCost(ORGANS.bombarde.cost, reserve) && placeRing('bombarde', cx, cy, target, safe, bombRange),
    () => guns < want.guns && bio > 150 && placeRing('epine', cx, cy, target, safe, safe + 4),
    () => hatch < want.hatch && bio > 110 && canAffordCost(ORGANS.couveuse.cost) && placeRing('couveuse', cx, cy, target, back, Infinity),
    () => wombs < want.wombs && bio > 300 && canAffordCost(ORGANS.matrice.cost, reserve) && placeRing('matrice', cx, cy, target, back, Infinity),
    () => air < want.air && bio > 150 && canAffordCost(ORGANS.aiguillon.cost) && placeRing('aiguillon', cx, cy, target, safe, Infinity),
  ];
  for (const f of tries) if (f()) break;
}

// ------------------------------------------------------------ dépenses
function canAffordCost(cost: Cost, reserve: Cost = {}): boolean {
  for (const k in cost) {
    if (s.stock[k as ItemId] - (cost[k as ItemId] as number) < (reserve[k as ItemId] ?? 0)) return false;
  }
  return true;
}
const NEXT_STAGE = ['', 'stade2', 'stade3', 'stade4'];
/** fin de partie : taille du champ de mycéliums visé (26 sinon, au stade 4) */
const FIN_MYCELIUMS = 70;

function evolveStep(reserve: Cost, saving: boolean): void {
  if (!sansAdaptations && adaptPending(s) > 0) {
    const o = adaptOffer(s.seed, s.planet, s.adapt!.taken.length);
    if (o) applyCommand(s, { type: 'adapter', id: o[VOIE_PICK] });
  }
  // ADN : le rang le moins avancé parmi les familles achetables (ex aequo : l'ordre du contenu), sans toucher aux autres réserves
  if (!sansAdn) {
    let pick: string | null = null, low = 99;
    for (const e of EVOLUTIONS) {
      if (e.famille === undefined || !canEvolve(s, e.id).ok) continue;
      const lv = s.evo.levels[e.id] ?? 0;
      if (lv < low) { low = lv; pick = e.id; }
    }
    if (pick !== null) applyCommand(s, { type: 'evoluer', id: pick });
  }
  const next = NEXT_STAGE[s.evo.stage];
  if (next && canEvolve(s, next).ok) {
    // pas en plein assaut, et sans vider la réserve de biomasse qui paie la défense
    const cost = evolutionCost(s, next);
    // --eco : au stade 3, un stock très large permet de franchir le Cortex en plein assaut (le stade 4 est ce qui arrête le boss)
    if (s.evo.stage === 1 || (s.waves.phase === 'calme' && s.stock.biomasse >= (cost.biomasse ?? 0) + 150) || (eco && s.evo.stage === 3 && s.stock.biomasse >= (cost.biomasse ?? 0) + 1500)) {
      if (eco && s.evo.stage === 3 && s.stock.biomasse < (cost.biomasse ?? 0) + 600) return;
      applyCommand(s, { type: 'evoluer', id: next });
    }
    return;
  }
  if (saving) return;
  reserve = { ...reserve, biomasse: 150 };
  for (const e of EVOLUTIONS) {
    if (e.toStage !== undefined || e.famille !== undefined || e.id === 'm_offrande' || (e.id.startsWith('cb_') && !bibittes) || !voieWanted(e.id) || !canEvolve(s, e.id).ok) continue;
    if (!canAffordCost(evolutionCost(s, e.id), reserve)) continue;
    applyCommand(s, { type: 'evoluer', id: e.id });
    return;
  }
}

// ------------------------------------------------------------ boucle
const stats = { overdrives: 0, placed: 0, cuts: 0, organsLost: 0, organsPlaced: 0, famine: 0, pruned: 0, stageAt: [0, 0, 0, 0, 0], bioSum: 0, bioMax: 0, samples: 0, minBrain: s.brain.hp, upkeepSum: 0 };
const total = minutes * 60 * TPS;
const journal: string[] = [];
const orgHistAt = (tick: number): number => { let n = 0; for (const o of orgHist) if (o.tick <= tick) n = o.n; return n; };
const now = (i: number): string => (i / TPS / 60).toFixed(1);

/** Invariants de l'état : stock fini et positif, réseau en arbre, dérivés cohérents. Lance une erreur sinon. */
function verify(i: number): void {
  const fail = (what: string): never => { throw new Error(`invariant rompu à ${now(i)} min (graine ${seed}, planète ${s.planet}) : ${what}`); };
  for (const k in s.stock) {
    const v = s.stock[k as ItemId];
    if (!Number.isFinite(v) || v < -1e-6) fail(`stock ${k} = ${v}`);
  }
  if (!Number.isFinite(s.brain.hp) || !Number.isFinite(s.brain.maxHp)) fail('vie du cerveau');
  for (const [k, g] of s.segments) {
    if (tkey(g.x, g.y) !== k) fail(`segment mal rangé ${g.x},${g.y}`);
    if (!Number.isFinite(g.hp)) fail(`vie du segment ${g.x},${g.y}`);
    // la chaîne des parents mène au cerveau sans cycle ; un segment relié n'a jamais de parent manquant
    let n = 0, cur: Segment | undefined = g;
    while (cur !== undefined && cur.parent !== -1) {
      if (++n > s.segments.size) fail(`cycle de parents depuis ${g.x},${g.y}`);
      const p: Segment | undefined = s.segments.get(cur.parent);
      if (p === undefined && g.connected && !s.dirty) fail(`segment relié orphelin ${g.x},${g.y}`);
      cur = p;
    }
  }
  for (const o of s.organs.values()) if (!Number.isFinite(o.hp)) fail(`vie de l'organe ${o.type}`);
  for (const h of s.humans.values()) if (!Number.isFinite(h.x + h.y + h.hp)) fail('humain');
  for (const c of s.creatures.values()) if (!Number.isFinite(c.x + c.y + c.hp)) fail('créature');
  for (const job of s.growth) if (job.path.length === 0 || job.index > job.path.length) fail('pousse');
}
let lastAbs = 0, lastTrees = 0, lastGold = '';
let siteCaptures = 0;
const fossilesCaptes = new Map<number, number>();
/** convoi de ravitaillement : annoncés, camions détruits, camions arrivés, convois pillés en entier (le bot ne les attaque jamais lui-même). */
const convoiStats = { annonces: 0, tues: 0, arrives: 0, pilles: 0 };
let megaBorn = 0;
const T = NodeKind;
/** suivi des méga-bibittes (seulement avec --x-ailes, --x-reine ou --x-portenuee) : naissance, mort, durée de vie, par id. */
const megaVie = new Map<number, { type: string; born: number; died?: number; planet: number }>();
function suiviMegas(i: number): void {
  const vivantes = new Set<number>();
  for (const c of s.creatures.values()) if (CREATURES[c.type].mega && c.hp > 0) { vivantes.add(c.id); if (!megaVie.has(c.id)) megaVie.set(c.id, { type: c.type, born: i, planet: s.planet }); }
  for (const [id, m] of megaVie) if (m.died === undefined && !vivantes.has(id)) m.died = i;
}
/** --epargne : active l'épargne dès que la cible est débloquée, puis lance la cible (pose, consigne de couveuse) quand tout est réuni. */
/**
 * La cible à épargner maintenant. Pour le Serpent (avec --x-serpent) et le Kraken (avec --x-kraken), les étapes qui les débloquent
 * s'épargnent d'abord, l'une après l'autre : béhémoth puis léviathan, ou l'Abysse. La colonie est ainsi mobilisée (voir MOBILISATION)
 * dès le début du stade 4, comme le ferait un joueur qui vise la merveille.
 */
function cibleEpargneCourante(): CibleEpargne | null {
  if (epargneBot === null || s.evo.stage < 4) return null;
  if (epargneNom === 'serpent' && serpent && !serpentDebloque(s)) {
    if (count('cocon_royal') === 0) return null;
    return { kind: 'creature', id: (s.megasEclos ?? []).includes('behemoth') ? 'leviathan' : 'behemoth' };
  }
  if (epargneNom === 'kraken' && kraken && !krakenPose()) return { kind: 'organe', id: 'abysse' };
  return epargneBot.debloque() ? epargneBot.cible : null;
}
function pilotEpargne(i: number): void {
  if (epargneBot === null || i % 60 !== 0) return;
  const e = s.epargne;
  if (e === undefined) {
    if (epStat.fini >= 0) return;
    const c = cibleEpargneCourante();
    if (c === null) return;
    if (applyCommand(s, { type: 'epargne', cible: c }).ok) {
      const finale = c.id === epargneBot.cible.id;
      if (finale && epStat.debut < 0) epStat.debut = i;
      journal.push(`P${s.planet} épargne ${finale ? epargneNom : c.id} active ${now(i)}`);
    }
    return;
  }
  const v = vueEpargne(s);
  if (v !== null && s.stock.biomasse > epStat.bioMax) epStat.bioMax = s.stock.biomasse;
  if (v === null || !v.reunie) return;
  if (e.kind === 'organe') {
    if (e.id === 'arbremonde') { if (placeNear('arbremonde', 1.8)) arb.poses++; }
    else if (e.id === 'abysse') placerAbysse();
    else if (e.id === 'arche') { if (placeNear('arche', 1.8)) { archeStats.poses++; if (archeStats.tPose < 0) archeStats.tPose = s.tick; } }
  } else if (!e.lance) {
    if (applyCommand(s, { type: 'epargneLancer' }).ok) epStat.lancee = true;
  }
}
/**
 * --nouveautes (désactivé par défaut : sans l'option, rien ci-dessous ne s'exécute) : le bot se sert des ajouts récents.
 *  - un Perchoir dès le stade 2 s'il en a les moyens (un second au stade 3 quand le stock est riche) : les noctules chassent la nuit ;
 *  - une Vessie-sentinelle au stade 3 (une seconde si riche), menée vers le volant humain le plus proche, sinon au front ;
 *  - pendant les assauts, le drapeau de ralliement sur l'humain à pied le plus menaçant (coût élevé et proche du cerveau), levé quand
 *    plus aucun humain n'approche ; le Perchoir a son drapeau propre sur l'humain le plus isolé (les noctules doublent leurs dégâts sur lui).
 * --mesures : ligne NOUVEAUTES en fin de partie (noctules, fusées tirées, humains tués par les noctules), avec ou sans l'option.
 */
const nouveautes = process.argv.includes('--nouveautes');
/** --nv-sans=perchoir,vessie,drapeau : coupe une partie des nouveautés (isoler l'effet de chacune) ; --sans-fusee : les lance-filets ne tirent jamais de fusée (comparaison d'équilibrage). */
const nvSans = (process.argv.find((x) => x.startsWith('--nv-sans='))?.split('=')[1] ?? '').split(',');
if (process.argv.includes('--sans-fusee')) FUSEE.planete = 1e9;
/** --x-fusee=RECHARGE_S:RAYON:MAX : essai d'équilibrage de la fusée éclairante ; --x-noctule=ISOLE:OMBRE : essai sur les multiplicateurs de dégâts des noctules. */
{
  const f = process.argv.find((x) => x.startsWith('--x-fusee='))?.split('=')[1]?.split(':').map(Number);
  if (f !== undefined) { FUSEE.recharge = Math.round(f[0] * TPS); FUSEE.rayon = f[1]; FUSEE.max = f[2]; }
  const n = process.argv.find((x) => x.startsWith('--x-noctule='))?.split('=')[1]?.split(':').map(Number);
  if (n !== undefined) { NOCTULE.isole = n[0]; NOCTULE.ombre = n[1]; }
}
const mesures = nouveautes || process.argv.includes('--mesures');
const nouv = { perchoirs: 0, vessies: 0, rallies: 0, leves: 0, drapeauxPerchoir: 0, vessieOrdres: 0, noctulesMax: 0, fusees: 0, tuesNoctules: 0, tuesNoctulesVu: 0, vuHumains: -1 };
function nouveautesBot(i: number, reserve: Cost): void {
  const stage = s.evo.stage, bio = s.stock.biomasse, wave = s.waves.number;
  // --- construction
  if (i % 60 === 0) {
    const riche = bio > 1500 && wave >= 8;
    if (!nvSans.includes('perchoir') && stage >= 2 && count('perchoir') < (stage >= 3 && riche ? 2 : 1) && bio > 400 && canAffordCost(ORGANS.perchoir.cost, reserve) && placeNear('perchoir', 1.2)) nouv.perchoirs++;
    if (!nvSans.includes('vessie') && stage >= 3 && count('vessie') < (riche ? 2 : 1) && bio > 700 && canAffordCost(ORGANS.vessie.cost, reserve) && placeNear('vessie', 1.2)) nouv.vessies++;
  }
  // --- vessies : vers le volant humain le plus proche du cerveau, sinon à une dizaine de tuiles du côté du front
  if (i % (2 * TPS) === 0) {
    let fx = 0, fy = 0, fd = Infinity;
    for (const h of s.humans.values()) {
      if (h.hp <= 0 || !HUMANS[h.type].flying) continue;
      const d = Math.hypot(h.x - s.brain.x, h.y - s.brain.y);
      if (d < fd) { fd = d; fx = h.x; fy = h.y; }
    }
    const a = frontDir();
    const tx = fd < 60 ? fx : s.brain.x + Math.cos(a) * 10, ty = fd < 60 ? fy : s.brain.y + Math.sin(a) * 10;
    for (const o of s.organs.values()) {
      if (o.type !== 'vessie' || vessieEnVol(o) === null) continue;
      for (const k of [1, 0.75, 0.5, 0.25]) {
        const px = s.brain.x + (tx - s.brain.x) * k, py = s.brain.y + (ty - s.brain.y) * k;
        if (applyCommand(s, { type: 'vessie', id: o.id, x: Math.floor(px), y: Math.floor(py) }).ok) { nouv.vessieOrdres++; break; }
      }
    }
  }
  // --- drapeaux : toutes les secondes, pendant les assauts (humains à pied à moins de 45 tuiles du cerveau)
  if (i % TPS !== 0 || nvSans.includes('drapeau')) return;
  let best: { x: number; y: number } | null = null, bs = 0, iso: { x: number; y: number } | null = null, isoD = 0, n = 0;
  const pied: { x: number; y: number }[] = [];
  for (const h of s.humans.values()) {
    if (h.hp <= 0 || HUMANS[h.type].flying || HUMANS[h.type].cost <= 0) continue;
    const d = Math.hypot(h.x - s.brain.x, h.y - s.brain.y);
    if (d > 45) continue;
    pied.push(h);
    n++;
    const sc = HUMANS[h.type].cost / Math.max(8, d);
    if (sc > bs) { bs = sc; best = h; }
  }
  if (n > 0) {
    for (const h of pied) {
      let dmin = Infinity;
      for (const o of pied) if (o !== h) dmin = Math.min(dmin, Math.hypot(o.x - h.x, o.y - h.y));
      const d = Math.min(dmin, 30);
      if (d > isoD) { isoD = d; iso = h; }
    }
  }
  if (best !== null) {
    const cur = s.ralliement;
    const bx = Math.floor(best.x), by = Math.floor(best.y);
    if (cur === undefined || Math.hypot(cur.x - bx, cur.y - by) > 3) { if (applyCommand(s, { type: 'ralliement', pt: { x: bx, y: by } }).ok) nouv.rallies++; }
    nouv.vuHumains = i;
  } else if (s.ralliement !== undefined && (nouv.vuHumains < 0 || i - nouv.vuHumains > 5 * TPS)) {
    if (applyCommand(s, { type: 'ralliement', pt: null }).ok) nouv.leves++;
  }
  for (const o of s.organs.values()) {
    if (o.type !== 'perchoir') continue;
    if (iso !== null && isoD >= 4) {
      const ix = Math.floor(iso.x), iy = Math.floor(iso.y);
      if (o.drapeau === undefined || Math.hypot(o.drapeau.x - ix, o.drapeau.y - iy) > 3) { if (applyCommand(s, { type: 'drapeauCouveuse', id: o.id, pt: { x: ix, y: iy } }).ok) nouv.drapeauxPerchoir++; }
    } else if (o.drapeau !== undefined && i - nouv.vuHumains > 5 * TPS) applyCommand(s, { type: 'drapeauCouveuse', id: o.id, pt: null });
  }
}

function think(i: number): void {
  const min = i / TPS / 60;
  const st = s.stock;
  const stage = s.evo.stage;
  scan(64 + Math.floor(min / 4) * 32);
  for (const [k, limit] of aimed) {
    if (limit !== -1 && s.tick > limit && !s.segments.has(k)) {
      const f = (failures.get(k) ?? 0) + 1;
      failures.set(k, f);
      if (f > 3) aimed.set(k, -1); else aimed.delete(k);
    }
  }
  // les lignes de méthane et d'ichor sont vitales au stade 3 : sur une planète où elles sont sans cesse coupées,
  // un nœud abandonné (-1) est pardonné au bout de 6 minutes au lieu de rester proscrit pour toute la partie
  for (const kd of [T.EventMethane, T.VeineIchor]) for (const sp of spots.get(kd) ?? []) {
    const k = tkey(sp.x, sp.y);
    if (aimed.get(k) !== -1) { forgive.delete(k); continue; }
    const since = forgive.get(k);
    if (since === undefined) forgive.set(k, s.tick);
    else if (s.tick - since > 6 * 60 * TPS) { aimed.delete(k); failures.delete(k); relay.delete(k); spentOn.delete(k); forgive.delete(k); }
  }
  const net = readNet();
  const live = (k: NodeKind): number => net.rooted.get(k) ?? 0;
  lastTrees = live(NodeKind.Arbre);
  lastGold = `${live(NodeKind.GisementOr)}/${live(NodeKind.GisementFer)}`;

  // ce qu'il faut garder de côté pour le prochain stade
  const next = NEXT_STAGE[stage];
  const reserve: Cost = next ? { ...evolutionCost(s, next) } : {};
  delete reserve.biomasse;
  // l'ichor de l'essaimage ne part pas en mutations
  reserve.ichor = Math.max(reserve.ichor ?? 0, SWARM.cost.ichor ?? 0);
  // la forteresse ouverte : la chitine va aux matrices et aux broyeurs, pas aux mutations
  if (stage >= 3 && siegeTarget()?.kind === 'forteresse') reserve.chitine = Math.max(reserve.chitine ?? 0, 200);
  // --x-ailes : au stade 4, on met de côté de quoi payer une méga-bibitte (chitine, or, méthane)
  // (un objectif atteint ne se rejoue pas sur les planètes suivantes : le bot y reprend son jeu habituel, sans rien mettre de côté)
  if ((ailes || (serpent && !fin.serpent)) && stage >= 4) {
    const m = CREATURES.behemoth.cost as Cost;
    reserve.chitine = Math.max(reserve.chitine ?? 0, m.chitine ?? 0);
    reserve.or = Math.max(reserve.or ?? 0, m.or ?? 0);
    reserve.methane = Math.max(reserve.methane ?? 0, m.methane ?? 0);
  }
  // --x-portenuee : au stade 4, on met de côté de quoi payer le Porte-nuée (chitine, or, méthane, neurogel, ichor)
  if (portenuee && !fin.portenuee && stage >= 4 && ![...s.creatures.values()].some((c) => c.type === 'portenuee')) {
    const m = CREATURES.portenuee.cost as Cost;
    for (const k of ['chitine', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, m[k] ?? 0);
  }
  // --x-serpent : au stade 4, on met de côté de quoi payer le Serpent céleste (le neurogel et l'or demandent du temps) tant qu'il n'est pas éclos
  if (serpent && !fin.serpent && stage >= 4 && ![...s.creatures.values()].some((c) => c.type === 'serpent')) {
    const m = CREATURES.serpent.cost as Cost;
    for (const k of ['chitine', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, m[k] ?? 0);
  }
  // --x-reinetempete : au stade 4, on met de côté de quoi payer la Reine des tempêtes tant qu'elle n'est pas éclose
  if (reineTempeteBot && !fin.tempete && stage >= 4 && reineTempete(s) === undefined) {
    const m = CREATURES.tempete.cost as Cost;
    for (const k of ['chitine', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, m[k] ?? 0);
  }
  // --x-nueemere : au stade 4, on met de côté de quoi payer la Nuée-mère tant qu'elle n'est pas éclose
  if (nueeMereBot && !fin.nueemere && stage >= 4 && nueeMere(s) === undefined) {
    const m = CREATURES.nueemere.cost as Cost;
    for (const k of ['chitine', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, m[k] ?? 0);
  }
  // --x-arbre : au stade 4, on met de côté de quoi payer l'Arbre-monde tant qu'il n'est ni en chantier ni debout
  const arbreAttendu = arbre && !fin.arbre && stage >= 4 && (s.arbre === undefined || s.arbre.id === 0);
  if (arbreAttendu) {
    const m = ORGANS.arbremonde.cost as Cost;
    for (const k of ['chitine', 'fer', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, m[k] ?? 0);
  }
  // --x-arche : au stade 4, de quoi payer l'Arche volante tant qu'elle n'est ni en chantier ni en l'air
  const archeAttendue = archeBot && !fin.arche && stage >= 4 && s.arche === undefined && count('arche') === 0;
  if (archeAttendue) {
    const m = ORGANS.arche.cost as Cost;
    for (const k of ['chitine', 'fer', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, m[k] ?? 0);
  }
  // --x-kraken : de quoi payer l'Abysse, puis l'éclosion du Kraken (un seul par planète)
  const krakenAttendu = kraken && !fin.kraken && stage >= 4 && !krakenPose();
  if (krakenAttendu) {
    const m = ORGANS.abysse.spawnCost as Cost;
    for (const k of ['chitine', 'fer', 'or', 'methane', 'neurogel', 'ichor'] as const) reserve[k] = Math.max(reserve[k] ?? 0, (ORGANS.abysse.cost as Cost)[k] ?? 0, m[k] ?? 0);
  }
  // fin de partie : le prix de tout ce qui reste à payer est mis de côté (les achats de confort n'y touchent pas)
  const etapes = megaVoulue && stage >= 4 ? etapesFin() : [];
  const finPartie = etapes.some((e) => !e.fini());
  const besoin: Cost = {};
  if (finPartie) {
    if (fin.depuis < 0) { fin.depuis = i; journal.push(`P${s.planet} fin de partie ${now(i)}`); }
    for (const e of etapes) if (!e.fait()) for (const k in e.cost) besoin[k as ItemId] = (besoin[k as ItemId] ?? 0) + (e.cost[k as ItemId] as number);
    for (const k of ['chitine', 'fer', 'or', 'methane', 'neurogel'] as const) reserve[k] = Math.max(reserve[k] ?? 0, besoin[k] ?? 0);
    reserve.ichor = Math.max(reserve.ichor ?? 0, (besoin.ichor ?? 0) + (SWARM.cost.ichor ?? 0));
  } else if (megaVoulue && fin.depuis >= 0 && fin.atteint < 0 && etapes.length > 0) { fin.atteint = i; journal.push(`P${s.planet} objectif atteint ${now(i)}`); }
  // sim-07 : du méthane de côté pour les tirs des bombardes
  if (stage >= 3 && siegeTarget() !== null) reserve.methane = Math.max(reserve.methane ?? 0, SIEGE_METHANE);
  // tout est réuni sauf la biomasse : on met de côté au lieu de la dépenser en confort
  const stageBio = next ? (evolutionCost(s, next).biomasse ?? 0) + 150 : 0;
  // un joueur correct économise pour le stade suivant au lieu de tout convertir en épines
  const epargneEnCours = epargneBot !== null && s.epargne !== undefined;
  // --eco, stade 3 : tant que la ligne de méthane ou d'ichor du Cortex n'est pas ouverte, la biomasse va d'abord aux expéditions (elles demandent 150 à 300 de stock),
  // et le socle de défense attend un stock plus large : un stock collé au plancher n'ouvre jamais ces lignes et le stade 4 n'arrive pas
  const ecoLignes = eco && stage === 3 && ((live(T.EventMethane) < 2 && st.methane < 700) || (st.ichor < (reserve.ichor ?? 0) && live(T.VeineIchor) < 1));
  // --eco : les trois assauts qui précèdent un boss (7, 8, 9 modulo la période), le confort et les mutations attendent que le stock atteigne 5000 ;
  // les sièges ne démarrent pas, pour garder les créatures près du cerveau
  const avantBoss = eco && stage >= 3 && s.waves.number % BOSS.every >= BOSS.every - 3;
  const saving = (ecoLignes && st.biomasse < 900) || (avantBoss && st.biomasse < 5000) || finPartie || epargneEnCours || (next !== undefined && next !== '' && stage >= 2 && s.stock.biomasse < stageBio) || (arbreAttendu && s.stock.biomasse < (ORGANS.arbremonde.cost.biomasse ?? 0) + 400) || (archeAttendue && s.stock.biomasse < (ORGANS.arche.cost.biomasse ?? 0) + 400) || (krakenAttendu && s.stock.biomasse < (ORGANS.abysse.cost.biomasse ?? 0) + 400);
  evolveStep(reserve, saving);
  if (epargneBot !== null) pilotEpargne(i);
  if (krakenAttendu && s.stock.biomasse >= (ORGANS.abysse.cost.biomasse ?? 0) && canAffordCost(ORGANS.abysse.cost)) placerAbysse();
  if (arbreAttendu && canAffordCost(ORGANS.arbremonde.cost) && placeNear('arbremonde', 1.8)) arb.poses++;

  // --- économie (sim-04) : les puits du surplus
  const rotAt = rotThreshold(s);
  // (au stade 2 le surplus va à l'expansion : les puits attendent le stade 3)
  // offrande : le stock pourrit et aucun stade n'attend cette biomasse
  if (stage >= 3 && st.biomasse > rotAt && i % 60 === 0 && canEvolve(s, 'm_offrande').ok) {
    const c = evolutionCost(s, 'm_offrande');
    if (canAffordCost(c, reserve) && (!next || st.biomasse - (c.biomasse ?? 0) >= stageBio)) applyCommand(s, { type: 'evoluer', id: 'm_offrande' });
  }
  // surrégime : du stock à brûler (sans toucher à la biomasse mise de côté pour le stade), et un assaut qui arrive ou un siège en cours
  if (process.argv.includes('--surregime') && stage >= 3 && st.biomasse > 2500 && (!next || st.biomasse - OVERDRIVE.cost >= stageBio) && i % 60 === 0 && canOverdrive(s).ok) {
    const soon = s.waves.phase === 'calme' && s.waves.timer < 30 * TPS;
    let sieging = false;
    if (!soon && stage >= 3 && s.tick >= siegePause && !process.argv.includes('--sans-siege')) {
      const t = siegeTarget();
      if (t !== null) sieging = nearestFrom(net, t, 0, 0).d2 < CONQUEST.siegeRange * CONQUEST.siegeRange;
    }
    if ((soon || sieging) && applyCommand(s, { type: 'surregime' }).ok) stats.overdrives++;
  }

  // --- transformation
  const wave = s.waves.number;
  const bio = st.biomasse;
  const wantChitine = (reserve.chitine ?? 0) + (stage === 2 ? 10 : 300);
  const wantGel = stage >= 3 && st.neurogel < (reserve.neurogel ?? 0) + (st.methane >= (reserve.methane ?? 0) ? 120 : 0);
  const gelManque = Math.max(0, (reserve.neurogel ?? 0) - st.neurogel);
  if (i % 60 === 0) managePlants(wantChitine, wantGel, finPartie, gelManque);
  if (suivreConseils && i % 300 === 0) suivreConseil();

  // --- disette : on abat les épines perdues au loin, leur entretien n'est plus payé
  if (bio < 25 && i % 150 === 0) {
    let far: { x: number; y: number } | null = null, fd = 20 * 20;
    for (const o of s.organs.values()) {
      const d = o.x * o.x + o.y * o.y;
      if (ORGANS[o.type].place === 'tapis' && d > fd) { fd = d; far = o; }
    }
    if (far) applyCommand(s, { type: 'retirer', x: far.x, y: far.y });
  }

  // --- défense : réactive d'abord, puis un socle autour du cerveau qui suit les assauts
  if (!debutant) defend(reserve);
  debGuide();
  const rich = bio > 700;
  // socle minimal, même en période d'économie : quelques épines du côté annoncé, des aiguillons contre les drones
  const epines = nearBrain('epine');
  if (debutant) { if (epines < debEpines() && bio > 110) placeNear('epine', 0.6, 15, debAngle()); }
  else if (epines < Math.min(26, 6 + wave) && bio > (ecoLignes ? 450 : 110)) placeNear('epine');
  if (nearBrain('aiguillon') < Math.min(debutant ? 1 : 8, wave - 4) && bio > (ecoLignes ? 450 : 150) && canAffordCost(ORGANS.aiguillon.cost, reserve)) placeNear('aiguillon', 1.6);
  // mycéliums : un revenu durable, à l'abri près du cerveau, que les assauts ne rasent pas
  // (rendement décroissant : on s'arrête quand le suivant rapporterait moins de 0.15/s)
  // (avec le rendement décroissant de sim-04, activé : on s'arrêterait quand le suivant rapporte moins de 0.15/s)
  const myc = count('mycelium');
  const mycWorth = Number.isFinite(ECONOMY.myceliumHalf) ? myceliumYield(myc + 1) - myceliumYield(myc) >= 0.15 : myc < 6 + 5 * stage;
  if (stage >= 2 && mycWorth && bio > 150 && bio < 4000) placeNear('mycelium', 2.5);
  // fin de partie : le champ de mycéliums s'agrandit (un mycélium se rembourse en quelques minutes : c'est le revenu qui paie la merveille)
  else if (finPartie && myc < FIN_MYCELIUMS && bio > 260 && i % 60 === 0 && placeNear('mycelium', 1.2, 24)) fin.myc++;
  // poche de réserve : le stock approche du seuil de pourrissement
  if (stage >= 3 && bio > 0.8 * rotAt && count('poche') < 4 && canAffordCost(ORGANS.poche.cost, reserve)) placeNear('poche', 1.4);
  // des nids autour du cerveau (ils rebranchent et soignent), et deux couveuses dont les rampants chassent les rôdeurs
  if (stage >= 2 && nearBrain('nid') < (debutant ? 1 : stage >= 3 ? 3 : 2) && bio > 170 && canAffordCost(ORGANS.nid.cost)) placeNear('nid', 0.35 + 0.5 * nearBrain('nid'));
  if (stage >= 3 && nearBrain('couveuse') < (debutant ? 1 : 2) && bio > 200 && canAffordCost(ORGANS.couveuse.cost)) placeNear('couveuse', 1.2);
  if (!saving || finPartie) {
  // (à partir du stade 3, le confort passe après les lignes lointaines : méthane, ichor)
  // (--eco : au stade 3 et plus, 800 de biomasse restent toujours au stock : c'est elle qui refait les défenses pendant un boss)
  const spare = stage >= 3 ? (eco ? 800 : 260) : 90;
  if (!debutant && epines < Math.min(rich ? 60 : 36, 3 + wave * 2 + (rich ? 20 : 0)) && bio > spare) placeNear('epine');
  // les aiguillons collés au cerveau : c'est lui que les drones visent
  if (count('aiguillon') < Math.min(debutant ? 1 : 16, wave - 3) && bio > spare + 40 && canAffordCost(ORGANS.aiguillon.cost, reserve)) placeNear('aiguillon', 1.6);
  if (stage >= 3) {
    if (nearBrain('couveuse') < (debutant ? 1 : 3) && bio > 400 && canAffordCost(ORGANS.couveuse.cost, reserve)) placeNear('couveuse', 1.2);
    if (nearBrain('matrice') < 1 && bio > 600 && canAffordCost(ORGANS.matrice.cost, reserve)) placeNear('matrice', 1.2);
    if (ouvrieres && count('ouvrieres') < 2 && bio > 250 && canAffordCost(ORGANS.ouvrieres.cost, reserve)) placeNear('ouvrieres', 3);
    if (meduse && count('meduse') < 3 && bio > 350 && canAffordCost(ORGANS.meduse.cost, reserve)) placeNear('meduse', 1.2);
    if (terrier && nearBrain('terrier') < 3 && bio > 450 && canAffordCost(ORGANS.terrier.cost, reserve)) placeNear('terrier', 1.3);
    if (terrier && !ailes && nearBrain('ruche') < 1 && bio > 500 && canAffordCost(ORGANS.ruche.cost, reserve)) placeNear('ruche', 1.4);
    if (reineTempeteBot && !fin.tempete && stage >= 4 && count('cocon_royal') < 1 && bio > 1500 && canAffordCost(ORGANS.cocon_royal.cost, finPartie ? {} : reserve)) placeNear('cocon_royal', 1.4);
    if (nueeMereBot && !fin.nueemere && stage >= 4 && count('cocon_royal') < 1 && bio > 1500 && canAffordCost(ORGANS.cocon_royal.cost, finPartie ? {} : reserve)) placeNear('cocon_royal', 1.4);
    if (serpent && !fin.serpent && stage >= 4 && count('cocon_royal') < 1 && bio > 1500 && canAffordCost(ORGANS.cocon_royal.cost, finPartie ? {} : reserve)) placeNear('cocon_royal', 1.4);
    if (portenuee && !fin.portenuee && stage >= 4 && nearBrain('aerodrome') < 1 && bio > 1500 && canAffordCost(ORGANS.aerodrome.cost, finPartie ? {} : reserve)) placeNear('aerodrome', 1.4);
    if (lanceCiel > 0 && count('lanceciel') < lanceCiel && bio > 300 && canAffordCost(ORGANS.lanceciel.cost, reserve)) placeNear('lanceciel', 1.0);
    if (escadrille && stage >= 4 && count('aerodrome') < 2 && bio > 1500 && canAffordCost(ORGANS.aerodrome.cost, reserve)) placeNear('aerodrome', 1.4);
    if (ailes) {
      if (nearBrain('ruche') < 2 && bio > 500 && canAffordCost(ORGANS.ruche.cost, reserve)) placeNear('ruche', 1.4);
    }
    if (!debutant && count('cracheur') < Math.min(10, Math.floor(wave / 3)) && st.methane > 30 + (reserve.methane ?? 0) && bio > spare && canAffordCost(ORGANS.cracheur.cost, reserve)) placeNear('cracheur', 0.8);
  }
  }

  // --- pousse : chaque matière a sa propre pousse, les arbres passent quand la biomasse manque
  const r = 26 + Math.floor(min) * 4;
  const free = (): boolean => s.growth.length < (debutant ? 2 : 5);
  const ferTotal = st.fer + st.minerai_fer;
  const orTotal = st.or + st.minerai_or;
  // les arbres sont l'affaire des nodules ; le bot ne fait que les amener près des bosquets
  manageNodules(net);
  // (expéditions bornées : au-delà, une ligne vers des arbres lointains coûte plus qu'elle ne rend)
  if (free() && bio >= 50 && live(T.Arbre) < 10 + 8 * stage && i % 60 === 0 && recentSpend('arbres') < 1500) growTrees(net, 1, Math.min(r + 30, 80));
  // fer : dès le début, tant que le stock n'est pas confortable
  // (la chitine se fait avec du fer qui PASSE sur une ligne : il faut un gisement en service tant qu'on en veut)
  if (free() && live(T.GisementFer) < (stage >= 2 ? 3 : 2) && ferTotal < Math.max(450, (reserve.fer ?? 0) + wantChitine - st.chitine + 150) && bio > 60) grow(net, T.GisementFer, r + 60, 0, 0, 30);
  // or : tôt, dès que la racine tient debout
  // (sur une ligne sans arbres : un tronc chargé de biomasse n'en laisse presque rien passer ;
  // quand la biomasse dort en attendant l'or, on ouvre plus de gisements)
  // fin de partie : l'or du neurogel qui manque compte aussi (1 or par neurogel), et le méthane (2 par neurogel)
  const orVise = (reserve.or ?? 0) + (finPartie ? gelManque : 0);
  const ch4Vise = finPartie ? (reserve.methane ?? 0) + 2 * gelManque : 0;
  const goldWant = (bio > 3000 && orTotal < (reserve.or ?? 0)) || (finPartie && orTotal < orVise) ? 6 : 3;
  if (free() && (stage >= 2 || ferTotal >= 25) && live(T.GisementOr) < goldWant && bio > 140) {
    if (orTotal < Math.max(400, orVise + 150) || wantGel) grow(net, T.GisementOr, scanned, 0, 0, 50, BIT.biomasse);
  }
  // (méthane à sec au stade 3 : le stade Cortex et les bombardes l'attendent, on ouvre plus d'évents)
  // le neurogel du Cortex se fait à 2 méthane l'unité : le besoin réel est 2 x gel manquant + méthane du stade
  const ch4Need = stage === 3 ? 2 * Math.max(0, (reserve.neurogel ?? 0) - st.neurogel) + (reserve.methane ?? 0) : 0;
  const ch4Short = stage === 3 && st.methane < 100 && bio > 2000;
  // --eco : tant que le méthane du Cortex n'est pas réuni, on ouvre plus d'évents (le stock de biomasse est là pour ça)
  const ch4Eco = eco && stage === 3 && st.methane < ch4Need && bio > 1500;
  const ch4Events = ch4Short ? Math.min(8, 4 + Math.floor(ch4Need / 800)) : ch4Eco ? 3 : 2;
  // ichor : juste ce que demande le stade Cortex (la forteresse en rend assez pour essaimer)
  // (une expédition à la fois, et pas plus de 600 de biomasse par tranche de 10 minutes : les bastions en rendent aussi)
  if (free() && (stage === 3 || finPartie) && live(T.VeineIchor) < 1 && st.ichor < (reserve.ichor ?? 0) && bio > 300 && recentSpend('k5') < (eco ? 1500 : 600)) grow(net, T.VeineIchor, scanned, 0, 0, 30, BIT.biomasse);
  // (les évents passent après l'ichor : un stade 3 qui attend l'ichor ne doit pas céder la pousse aux évents)
  if (free() && stage >= 3 && live(T.EventMethane) < (finPartie && st.methane < ch4Vise ? 6 : ch4Events) && st.methane < Math.max(600, ch4Vise + 200) && bio > 150 && (!eco || recentSpend('k4') < 2000)) grow(net, T.EventMethane, scanned, 0, 0, 30, BIT.biomasse);

  if (i % 60 === 0) reachSites(net);
  if (i % 60 === 0 && !debutant) setPostures();
  if (nouveautes && !debutant) nouveautesBot(i, reserve);
  // (fin de partie : le siège attend, la biomasse va à la merveille)
  if (i % 60 === 0 && !finPartie && !avantBoss && !debutant) siege(net, reserve);
  if (siegeLog && i % (5 * 60 * TPS) === 0) {
    const t = siegeTarget();
    if (t) {
      const near = nearestFrom(net, t, 0, 0);
      let camp = '', cre = 0;
      const cc = campMemo !== null && campMemo.id === t.id ? campMemo : t;
      for (const o of s.organs.values()) if ((o.x - cc.x) ** 2 + (o.y - cc.y) ** 2 < 14 * 14) camp += o.type[0];
      for (const c of s.creatures.values()) if ((c.x - t.x) ** 2 + (c.y - t.y) ** 2 < 30 * 30) cre++;
      let bombs = 0;
      for (const o of s.organs.values()) if (o.type === 'bombarde' && (o.x - t.x) ** 2 + (o.y - t.y) ** 2 < 16 * 16) bombs++;
      const pool = garrisonMax(s, t.kind === 'forteresse' ? 'forteresse' : 'bastion');
      console.log(`SIEGE ${min.toFixed(0)} min ${t.kind} d${Math.hypot(t.x, t.y).toFixed(0)} hp ${t.hp | 0}/${t.maxHp} | réseau à ${Math.sqrt(near.d2).toFixed(0)} | camp ${camp} | créatures proches ${cre}/${s.creatures.size} | garnison ${t.reserve ?? pool}/${pool} phase ${t.phase ?? 1} bombardes ${bombs} | bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} | humains ${s.humans.size}`);
    }
  }
  if (i % 90 === 0 && !debutant) prune(net);

  // planète conquise : on essaime vers la suivante avec le premier gène proposé
  // (avec un drapeau de méga, on ne quitte pas la planète avant d'avoir atteint l'objectif)
  if (canSwarm(s).ok && !(megaVoulue && etapesFin().some((e) => !e.fini()))) {
    applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] ?? '' });
    scanned = 0; spots.clear(); groves.clear(); aimed.clear(); failures.clear(); relay.clear(); deadSince.clear(); siegeJob = -1; siegePause = 0; spentOn.clear(); campMemo = null; fortressPush = false; fortressOpenAt = Infinity; bannedCamps.clear(); campBest = Infinity; spendLog.length = 0; dismantle.length = 0;
  }
}

// ------------------------------------------------------------ consignes des couveuses (sim-06)
let creaturesLost = 0, droneSeen = false;
/**
 * Couveuses du cerveau : la plus ancienne en 'escorte' avec des veilleurs dès l'assaut 6, la suivante en 'garde'
 * avec des cracheuses dès l'assaut 9 (ou dès qu'un drone est vu ; au Cortex, ou avec 900 de méthane en réserve), le reste en 'chasse'. Couveuses et matrices
 * d'un camp de siège (loin du cerveau) : 'siege'.
 */
function setPostures(): void {
  if (!droneSeen) for (const h of s.humans.values()) if (HUMANS[h.type].flying) { droneSeen = true; break; }
  const wave = s.waves.number;
  const order = (o: Organ, posture: PostureId, hatch: CreatureId | undefined): void => {
    const want = hatch ?? ORGANS[o.type].spawn;
    if ((o.posture ?? 'chasse') === posture && (o.hatch ?? ORGANS[o.type].spawn) === want) return;
    applyCommand(s, { type: 'consigne', id: o.id, posture, hatch: want });
  };
  let n = 0, tn = 0;
  for (const o of s.organs.values()) {
    if (o.type === 'terrier') { order(o, 'chasse', (tn++ & 1) === 0 ? 'fouisseuse' : 'bombe'); continue; }
    if (o.type === 'ruche' && terrier && !ailes) { order(o, 'chasse', 'moucheron'); continue; }
    if (o.type === 'ruche') { order(o, 'chasse', (n++ & 1) === 0 ? 'libellule' : 'guepe'); continue; }
    if (o.type === 'aerodrome' && escadrille) { order(o, 'siege', prochainEscadrille()); continue; }
    if (o.type === 'aerodrome') {
      // le Porte-nuée d'abord, en assaut ; des frelons de siège tant qu'il vit
      let porte = false;
      for (const c of s.creatures.values()) if (c.type === 'portenuee') porte = true;
      order(o, 'siege', porte ? 'frelon' : 'portenuee');
      continue;
    }
    if (o.type === 'cocon_royal') {
      // un béhémoth d'abord (il brise bastions et forteresse), un léviathan ensuite ; en assaut sur les camps de siège
      let behemoth = false, leviathan = false, queen = false;
      for (const c of s.creatures.values()) { if (c.type === 'behemoth') behemoth = true; else if (c.type === 'leviathan') leviathan = true; else if (c.type === 'reine') queen = true; }
      if (reineTempeteBot) { order(o, 'siege', 'tempete'); continue; }
      if (nueeMereBot) { order(o, 'siege', 'nueemere'); continue; }
      if (serpent && serpentDebloque(s)) { let vivant = false; for (const c of s.creatures.values()) if (c.type === 'serpent') vivant = true; if (!vivant) { order(o, 'siege', 'serpent'); continue; } }
      if (serpent) { order(o, 'siege', (s.megasEclos ?? []).includes('behemoth') ? 'leviathan' : 'behemoth'); continue; } // deux méga différentes, vite
      order(o, 'siege', behemoth ? (reine && leviathan && !queen ? 'reine' : 'leviathan') : 'behemoth');
      continue;
    }
    if (o.type !== 'couveuse' && o.type !== 'matrice') continue;
    if (Math.hypot(o.x - s.brain.x, o.y - s.brain.y) > 20) { order(o, 'siege', undefined); continue; }
    if (o.type === 'matrice') { order(o, 'chasse', undefined); continue; }
    const k = n++;
    if (k === 0 && wave >= 6) order(o, 'escorte', 'veilleur');
    // (la cracheuse coûte du méthane : pas avant le Cortex, sauf réserve, pour ne pas retarder le stade 4)
    else if (k === 1 && (wave >= 9 || droneSeen)) order(o, 'garde', s.evo.stage >= 4 || s.stock.methane >= 900 ? 'cracheuse' : undefined);
    else order(o, 'chasse', undefined);
  }
}

// ------------------------------------------------------------ sites de la carte (sim-05)
/** Pousse une ligne vers le site non capturé le plus proche du réseau (à moins de 45 tuiles d'un segment relié). */
function reachSites(net: Net): void {
  if (s.growth.length >= 5 || !s.sites || process.argv.includes('--sans-sites')) return;
  const bio = s.stock.biomasse;
  if (bio <= 400) return;
  let best: Site | null = null, bestFrom: Pt = { x: 0, y: 0 }, bd = Infinity;
  for (const site of s.sites) {
    if (site.done || site.kind === 'antenne') continue;
    if (site.kind === 'cocon' && bio <= 2500) continue;
    // fossile génétique (ADN) : loin du cerveau, le bot accepte une pousse plus longue (et seulement avec une réserve confortable)
    if (site.kind === 'fossile' && (bio <= 700 || process.argv.includes('--sans-fossiles'))) continue;
    const lim0 = site.kind === 'fossile' ? 150 * 150 : 45 * 45;
    const k = tkey(site.x, site.y);
    const lim = aimed.get(k);
    if (lim === -1 || (lim !== undefined && s.tick <= lim)) continue;
    // déjà touché par le réseau : la capture est en cours
    let touched = false;
    for (let dy = -1; dy <= 1 && !touched; dy++) for (let dx = -1; dx <= 1; dx++) if (s.segments.has(tkey(site.x + dx, site.y + dy))) { touched = true; break; }
    if (touched) continue;
    const near = nearestFrom(net, site);
    if (near.d2 < lim0 && near.d2 < bd) { bd = near.d2; best = site; bestFrom = near.from; }
  }
  if (best === null) return;
  const k = tkey(best.x, best.y);
  const plan = planGrowth(s, bestFrom, best);
  const end = plan.path[plan.path.length - 1];
  if (best.kind === 'fossile' && plan.ok && plan.path.length > 0 && (end.x !== best.x || end.y !== best.y) && bio - plan.cost >= 300) {
    // fossile au-delà de la portée d'une pousse (maxPath) : on avance par étapes, la suivante part du bout du tentacule
    if (push(bestFrom, end, 'site')) aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 5 * TPS);
    return;
  }
  if (plan.path.length === 0 || end.x !== best.x || end.y !== best.y) {
    const f = (failures.get(k) ?? 0) + 1;
    failures.set(k, f);
    aimed.set(k, f > 2 ? -1 : s.tick + 60 * TPS);
    return;
  }
  if (!plan.ok || bio - plan.cost < 200) return;
  if (push(bestFrom, best, 'site')) aimed.set(k, s.tick + plan.path.length * TENTACLE.growTicks + 10 * TPS);
}

// ------------------------------------------------------------ bilan de biomasse (--bilan)
/**
 * Par tranche de 10 minutes : d'où vient la biomasse et où elle part. Tout est déduit en
 * observant l'état d'un tic à l'autre ; le poste « tirs et divers » est le reste de l'équation.
 */
const bilan = process.argv.includes('--bilan');
const siegeLog = bilan;
/** --journal-boss : toutes les 15 s de jeu tant qu'un boss est en vie, une ligne BOSSJ (vie du boss, distance au cerveau, créatures, organes, humains, stock, vie du cerveau) ; n'agit pas sur la partie. */
const journalBoss = process.argv.includes('--journal-boss');
const traceFrom = Number(process.argv.find((a) => a.startsWith('--trace='))?.split('=')[1] ?? -1);
const zero = () => ({ pourri: 0, surregime: 0, pNodule: 0, pNid: 0, pBot: 0, oNid: 0, mycelium: 0, arbres: 0, faune: 0, depouilles: 0, filet: 0, butin: 0, pousse: 0, entretien: 0, eclosions: 0, organes: 0, evolutions: 0, glandes: 0, tirs: 0, tues: 0, coupes: 0, organesPerdus: 0, creaturesPerdues: 0 });
let led = zero();
let ledStock = s.stock.biomasse;
const botOrgans: Record<string, number> = {};
const seenOrgans = new Set<number>(), seenCreatures = new Set<number>(), seenJobs = new Set<number>();
/** attribue le coût des pousses nouvelles à leur auteur : nodule, nid ou bot. */
function noteJobs(): void {
  for (const j of s.growth) {
    if (seenJobs.has(j.id)) continue;
    seenJobs.add(j.id);
    const c = j.path.length * (TENTACLE.cost.biomasse ?? 0) * s.evo.mods.growthCost;
    const o = j.owner !== undefined ? s.organs.get(j.owner) : undefined;
    if (o?.type === 'nodule') led.pNodule += c; else if (o?.type === 'nid') led.pNid += c; else led.pBot += c;
  }
  if (seenJobs.size > 5000) { const live = new Set(s.growth.map((j) => j.id)); for (const id of seenJobs) if (!live.has(id)) seenJobs.delete(id); }
}
const EVO_BIO = new Map(EVOLUTIONS.map((e) => [e.id, e]));
function nearTapisBot(x: number, y: number): boolean {
  if (s.tapis.has(tkey(x, y))) return true;
  for (let r = 2; r <= 4; r += 2) {
    const d = Math.round(r * 0.7);
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]]) if (s.tapis.has(tkey(x + dx, y + dy))) return true;
  }
  return false;
}
function treesNear(net: Net): number {
  // arbres encore debout à moins de 40 tuiles du réseau (morceaux chargés seulement)
  const cells = new Set<number>();
  for (const g of net.order) cells.add(tkey(g.x >> 4, g.y >> 4));
  cells.add(tkey(0, 0));
  const seen = new Set<number>();
  let n = 0;
  for (const c of cells) {
    const cx = Math.floor(c / 65536) - 32768, cy = (c % 65536) - 32768;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const k = tkey(cx + dx, cy + dy);
      if (seen.has(k)) continue;
      seen.add(k);
      const x0 = (cx + dx) * 16, y0 = (cy + dy) * 16;
      const chunk = s.chunks.get(`${x0 >> 5},${y0 >> 5}`);
      if (!chunk) continue;
      for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) {
        if (chunk.nodeKind[((y & 31) << 5) | (x & 31)] === NodeKind.Arbre) n++;
      }
    }
  }
  return n;
}
function ledgerLine(i: number): void {
  const net = readNet();
  const delta = s.stock.biomasse - ledStock;
  const income = led.mycelium + led.arbres + led.faune + led.depouilles + led.filet + led.butin;
  const known = led.pousse + led.entretien + led.pourri + led.surregime + led.eclosions + led.organes + led.evolutions + led.glandes;
  led.tirs = income - known - delta;
  const r = (n: number): string => String(Math.round(n)).padStart(5);
  console.log(`BILAN ${String(Math.round(i / TPS / 60)).padStart(3)} min P${s.planet} st${s.evo.stage} | + arbres${r(led.arbres)} mycélium${r(led.mycelium)} faune${r(led.faune)} dépouilles${r(led.depouilles)} filet${r(led.filet)} butin${r(led.butin)} | - pousse${r(led.pousse)} (nod${r(led.pNodule)} nid${r(led.pNid)} bot${r(led.pBot)}) entretien${r(led.entretien)} pourri${r(led.pourri)} surrégime${r(led.surregime)} éclosions${r(led.eclosions)} organes${r(led.organes)} (nids${r(led.oNid)}) évol${r(led.evolutions)} glandes${r(led.glandes)} tirs/divers${r(led.tirs)} | stock${r(s.stock.biomasse)} | enracinés ${net.rooted.get(NodeKind.Arbre) ?? 0} arbres<40t ${treesNear(net)} seg ${s.segments.size} org ${s.organs.size} cré ${s.creatures.size} | tués ${led.tues} coupes ${led.coupes} org perdus ${led.organesPerdus} cré perdues ${led.creaturesPerdues} | assaut ${s.waves.number} repr ${s.reprisal} | nodules ${count('nodule')} myc ${count('mycelium')} épines ${count('epine')} couv ${count('couveuse')} cerveau ${Math.round(s.brain.hp)}`);
  console.log('  bot pousse : ' + Object.entries(botSpend).map(([k, v]) => `${k} ${Math.round(v)}`).join(', '));
  console.log('  bot organes : ' + Object.entries(botOrgans).map(([k, v]) => `${k} ${v}`).join(', '));
  for (const k in botSpend) delete botSpend[k];
  for (const k in botOrgans) delete botOrgans[k];
  led = zero();
  ledStock = s.stock.biomasse;
}

/**
 * --courbes : toutes les 5 minutes, le revenu par matière (par minute, moyenne de la tranche) : ce qui est absorbé par les lignes,
 * ce que digesteurs et glandes fabriquent, le stock, l'entretien du cerveau et les racines en service. Sert au diagnostic de la fin de partie.
 */
const courbes = process.argv.includes('--courbes');
let courbeAvant: { abs: Record<string, number>; prod: Record<string, number>; stock: Record<string, number>; planete: number; entretien: number } | null = null;
function courbeLine(i: number): void {
  const abs = { ...s.stats.absorbed } as Record<string, number>, prod = { ...s.stats.produced } as Record<string, number>, stock = { ...s.stock } as Record<string, number>;
  const av = courbeAvant;
  if (av !== null && av.planete === s.planet) {
    const m = (n: number): string => (n / 5).toFixed(n / 5 >= 100 ? 0 : 1);
    const net = readNet();
    const live = (k: NodeKind): number => net.rooted.get(k) ?? 0;
    const entretien = (stats.upkeepSum - av.entretien) / 300;
    console.log(`COURBE ${String(Math.round(i / TPS / 60)).padStart(3)} min P${s.planet} st${s.evo.stage} | absorbé/min bio ${m(abs.biomasse - av.abs.biomasse)} fer brut ${m(abs.minerai_fer - av.abs.minerai_fer)} or brut ${m(abs.minerai_or - av.abs.minerai_or)} méthane ${m(abs.methane - av.abs.methane)} ichor ${m(abs.ichor - av.abs.ichor)} | fabriqué/min fer ${m(prod.fer - av.prod.fer)} or ${m(prod.or - av.prod.or)} chitine ${m(prod.chitine - av.prod.chitine)} neurogel ${m(prod.neurogel - av.prod.neurogel)} | solde/min bio ${m(stock.biomasse - av.stock.biomasse)} or ${m(stock.or - av.stock.or)} méthane ${m(stock.methane - av.stock.methane)} neurogel ${m(stock.neurogel - av.stock.neurogel)} ichor ${m(stock.ichor - av.stock.ichor)} | entretien ${entretien.toFixed(1)}/s (${Math.round(entretien * 60)}/min) | stock bio ${stock.biomasse | 0} fer ${stock.fer | 0}+${stock.minerai_fer | 0} or ${stock.or | 0}+${stock.minerai_or | 0} ch4 ${stock.methane | 0} chit ${stock.chitine | 0} gel ${stock.neurogel | 0} ichor ${stock.ichor | 0} | seg ${s.segments.size} org ${s.organs.size} cre ${s.creatures.size} | racines arbres ${live(NodeKind.Arbre)} fer ${live(NodeKind.GisementFer)} or ${live(NodeKind.GisementOr)} évents ${live(NodeKind.EventMethane)} ichor ${live(NodeKind.VeineIchor)} | glandes ${count('glande')} digesteurs ${count('digesteur')} | assaut ${s.waves.number} cerveau ${s.brain.hp | 0}${s.brain.famine ? ' FAMINE' : ''}`);
  }
  courbeAvant = { abs, prod, stock, planete: s.planet, entretien: stats.upkeepSum };
}
/** sim-01 : compte des unités humaines apparues (voir la ligne UNITES). */
/** sim-02 : doctrines annoncées et incidents survenus (ligne DOCTRINES). */
let moissonCoupes = 0, moissonChauffes = 0, phareExt = 0, phareLeurres = 0, phareTirs = 0, regieRepli = 0, regieAntenneBrisee = 0, portiqueLargues = 0, excavPlantes = 0, excavPris = 0, excavBourrages = 0, excavRendu = 0, excavDebut = -1;
/** Pompe-vampire : matière aspirée et rendue pendant la partie (par matière), pour le journal. */
const pompeVol: Record<string, number> = {}, pompeRendu: Record<string, number> = {};
const somme = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
const texteMatieres = (o: Record<string, number>): string => Object.keys(o).filter((k) => o[k] >= 0.5).map((k) => `${k} ${Math.round(o[k])}`).join(' ') || 'rien';
const bossMemo = new Map<number, { boss: string; tick: number; organs: number; cuts: number; cree: number; canon: number; near?: { tick: number; organs: number; fond: number }; feu?: number }>();
/** journal-boss : organes perdus cumulés, relevés toutes les 15 s, pour estimer le bruit de fond (pertes par seconde sur les 4 minutes qui précèdent l'arrivée du boss, hors boss). */
const orgHist: { tick: number; n: number }[] = [];
let bossShots = 0;
/** Zeppelin : nacelles tombées, tapis de bombes annoncés, parachutages, impacts d'épave (compteurs de la partie, pour le journal). */
let zepNac = 0, zepAlertes = 0, zepParas = 0, zepImpacts = 0;
const raids = { doctrines: {} as Record<string, number>, incidents: {} as Record<string, number>, pille: 0 };
/** Étape 0 (ADN) : humains apparus par assaut (VAGUES), temps par tic (PERF), ADN gagné par planète (ADN). */
const vag = new Map<string, number>();
const perfTicks: number[] = [];
const adnGain = new Map<number, number>();
let adnPrev = s.stock.adn, adnPlanet = s.planet;
let adnPremier = -1;
const units = { planet: 0, maxId: 0, nextId: 0, n: {} as Record<string, number>, explosions: 0, drops: 0, dropped: 0 };
/** --epuise=MIN : à la minute MIN, tous les arbres des morceaux chargés disparaissent (cas d'économie faible). */
const epuise = Number(process.argv.find((a) => a.startsWith('--epuise='))?.split('=')[1] ?? -1);
const epuiseTo = Number(process.argv.find((a) => a.startsWith('--epuise-jusqua='))?.split('=')[1] ?? -1);
/** --debit : matière absorbée par minute (tous genres), rangée par stade, pour régler le plafond de débit du cerveau. */
const debit = process.argv.includes('--debit');
const debitParStade: number[][] = [[], [], [], [], []];
let debitAvant = 0, debitPlanete = s.planet;
const totalAbsorbe = (): number => { let n = 0; for (const k in s.stats.absorbed) n += (s.stats.absorbed as Record<string, number>)[k] || 0; return n; };
for (let i = 0; i < total && !s.gameOver; i++) {
  if (debit && i % (60 * TPS) === 0) {
    const t = totalAbsorbe();
    if (i > 0 && s.planet === debitPlanete && t >= debitAvant) debitParStade[s.evo.stage]?.push(t - debitAvant);
    debitAvant = t; debitPlanete = s.planet;
  }
  if (epuise >= 0 && i % TPS === 0 && i >= epuise * 60 * TPS && (epuiseTo < 0 || i < epuiseTo * 60 * TPS)) {
    for (const c of s.chunks.values()) for (let k = 0; k < c.nodeKind.length; k++) if (c.nodeKind[k] === NodeKind.Arbre) { c.nodeKind[k] = NodeKind.Aucun; c.nodeAmount[k] = 0; }
  }
  const stage = s.evo.stage;
  const organs = s.organs.size;
  // --- avant le tic : de quoi reconnaître ce qui change
  const b0 = bilan ? { abs: s.stats.absorbed.biomasse, eaten: s.stats.animalsEaten, grown: s.stats.segmentsGrown, chit: s.stats.produced.chitine, killed: s.stats.humansKilled, cre: s.creatures.size, org: s.organs.size, planet: s.planet, post: s.stats.outpostsDestroyed } : null;
  let corpses = 0;
  const humansBefore = b0 ? new Map([...s.humans].map(([id, h]) => [id, { type: h.type, x: h.x, y: h.y, ttl: h.ttl }])) : null;
  const t0 = performance.now();
  tick(s);
  perfTicks.push(performance.now() - t0);
  if (s.planet !== adnPlanet) { adnPlanet = s.planet; adnPrev = s.stock.adn; } else if (s.stock.adn > adnPrev) adnGain.set(s.planet, (adnGain.get(s.planet) ?? 0) + s.stock.adn - adnPrev);
  if (sansDca) { for (const o of [...s.organs.values()]) if (ORGANS[o.type].hitsAir || ORGANS[o.type].sentinelle || o.type === 'ruche') { s.organs.delete(o.id); s.organAt.delete(tkey(o.x, o.y)); } for (const c of [...s.creatures.values()]) if (CREATURES[c.type].hitsAir === true) s.creatures.delete(c.id); }
  if (rucheVol && i % TPS === 0) piloterRuche();
  if (archeBot && i % TPS === 0) piloterArche(i);
  if (i % TPS === 0 && (ailes || reine || portenuee || serpent || reineTempeteBot || nueeMereBot)) suiviMegas(i);
  if (nueeMereBot && i % TPS === 0 && nueeMere(s) !== undefined) nue.vieTics += TPS;
  if (reineTempeteBot && i % TPS === 0) piloterTempete();
  if (b0 && humansBefore && s.planet === b0.planet) {
    for (const [id, h] of humansBefore) {
      if (s.humans.has(id) || (h.ttl ?? 99) <= 1) continue; // (un repli n'est pas une dépouille)
      if (nearTapisBot(Math.floor(h.x), Math.floor(h.y))) corpses += HUMANS[h.type].cost * CORPSE_BIOMASS * Math.max(0, s.evo.mods.corpse ?? 1);
    }
    const absorbed = s.stats.absorbed.biomasse - b0.abs;
    const eaten = s.stats.animalsEaten - b0.eaten;
    led.depouilles += corpses;
    // (rendement réel des mycéliums, décroissant et suspendu par les humains proches : voir myceliumYield)
    const fungus = s.tick % TPS === 0 ? s.brain.myc ?? 0 : 0;
    led.mycelium += fungus;
    led.faune += eaten * 44;
    led.arbres += absorbed - corpses - eaten * 44 - fungus;
    led.pousse += (s.stats.segmentsGrown - b0.grown) * (TENTACLE.cost.biomasse ?? 0) * s.evo.mods.growthCost;
    led.glandes += (s.stats.produced.chitine - b0.chit) * 2;
    led.tues += s.stats.humansKilled - b0.killed;
    if (s.tick % TPS === 0) {
      led.entretien += s.brain.upkeep ?? 0;
      led.pourri += s.brain.rot ?? 0;
      // (le filet est versé avant l'entretien, quand le stock est sous le seuil)
      if (s.stock.biomasse + (s.brain.upkeep ?? 0) - BRAIN.forage.perSec < BRAIN.forage.below) led.filet += BRAIN.forage.perSec;
    }
    noteJobs();
    for (const o of s.organs.values()) if (!seenOrgans.has(o.id)) { seenOrgans.add(o.id); led.oNid += ORGANS[o.type].cost.biomasse ?? 0; led.organes += ORGANS[o.type].cost.biomasse ?? 0; }
    for (const c of s.creatures.values()) if (!seenCreatures.has(c.id)) { seenCreatures.add(c.id); if (c.home !== undefined) led.eclosions += (c.type === 'broyeur' ? 60 : CREATURES[c.type].cost?.biomasse ?? 18) * Math.max(0, s.evo.mods.hatchCost ?? 1); }
    for (const id of seenCreatures) if (!s.creatures.has(id)) { seenCreatures.delete(id); led.creaturesPerdues++; creaturesLost++; }
    for (const e of s.events) {
      if (e.type === 'evolution') led.evolutions += e.id === 'm_offrande' ? Math.ceil(900 * Math.pow(1.35, (s.evo.levels.m_offrande ?? 1) - 1) - 1e-9) : EVO_BIO.get(e.id)?.cost.biomasse ?? 0;
      else if (e.type === 'coupe') led.coupes++;
      else if (e.type === 'surregime' && e.on) led.surregime += OVERDRIVE.cost;
    }
    if (s.organs.size < b0.org) led.organesPerdus += b0.org - s.organs.size;
  }
  // sim-01 : unités apparues par type (débarquées comprises), explosions de sapeurs, débarquements
  if (s.planet !== units.planet) { units.planet = s.planet; units.maxId = 0; units.nextId = 0; }
  if (s.nextId !== units.nextId) {
    units.nextId = s.nextId;
    let top = units.maxId;
    for (const h of s.humans.values()) if (h.id > units.maxId) {
      units.n[h.type] = (units.n[h.type] ?? 0) + 1; if (h.id > top) top = h.id;
      const vk = s.waves.phase === 'assaut' ? 'P' + s.planet + 'a' + s.waves.number : 'P' + s.planet + 'hors';
      vag.set(vk, (vag.get(vk) ?? 0) + 1);
    }
    units.maxId = top;
  }
  for (const e of s.events) {
    if (e.type === 'explosion') units.explosions++;
    else if (e.type === 'assautAnnonce') raids.doctrines[e.doctrine] = (raids.doctrines[e.doctrine] ?? 0) + 1;
    else if (e.type === 'incident') raids.incidents[e.kind] = (raids.incidents[e.kind] ?? 0) + 1;
    else if (e.type === 'convoiPille') raids.pille++;
    else if (e.type === 'fuseeTir') nouv.fusees++;
    else if (e.type === 'debarquement') { units.drops++; units.dropped += e.n; }
    else if (e.type === 'surgit') ter.surgit++;
    else if (e.type === 'bombe') ter.bombes++;
    else if (e.type === 'nuee') { ter.nuees++; ter.moucherons += e.n; }
  }
  for (const e of s.events) {
    if (e.type === 'coupe') stats.cuts++;
    else if (e.type === 'rucheDard') rucheStats.dards++;
    else if (e.type === 'bombeAcide') escStats.bombes++;
    else if (e.type === 'bombeImpact') escStats.impacts++;
    else if (e.type === 'lanceCiel') lcStats.tirs++;
    else if (e.type === 'lanceImpact') { lcStats.impacts++; if (e.zep) { lcStats.surZep++; if (lcStats.premier < 0) lcStats.premier = s.tick; } }
    else if (e.type === 'rucheChute') rucheStats.chutes++;
    else if (e.type === 'archeEnvol') { archeStats.envols++; if (archeStats.tEnvol < 0) archeStats.tEnvol = i; fin.arche = true; journal.push(`P${s.planet} arche en vol ${now(i)}`); }
    else if (e.type === 'archeChute') { archeStats.chutes++; archeStats.cible = null; archeStats.tArrivee = -1; journal.push(`P${s.planet} arche écrasée ${now(i)}`); }
    else if (e.type === 'bastionDetruit') { escStats.bastions++; journal.push(`P${s.planet} bastion ${now(i)}`); siegePause = s.tick + (s.stock.biomasse > 8000 ? 1 : 4) * 60 * TPS; dismantle.push({ x: e.x, y: e.y }); }
    else if (e.type === 'forteresseOuverte') { journal.push(`P${s.planet} ouverte ${now(i)}`); fortressOpenAt = s.tick; }
    else if (e.type === 'planeteConquise') journal.push(`P${s.planet} conquise ${now(i)}`);
    else if (e.type === 'tempeteEclair') { tmp.eclairs++; tmp.touches += e.n; }
    else if (e.type === 'nueeSalve') nue.salves += e.n;
    else if (e.type === 'nueeOuvre') nue.ouvertures++;
    else if (e.type === 'megaEclot' && e.creature === 'nueemere') { fin.nueemere = true; journal.push(`P${s.planet} mega nueemere ${now(i)}`); megaBorn++; if (nue.eclose < 0) { nue.eclose = i; nue.tuesAvant = s.career.humansKilled + s.stats.humansKilled; } }
    else if (e.type === 'megaEclot' && e.creature === 'tempete') { fin.tempete = true; journal.push(`P${s.planet} mega tempete ${now(i)}`); megaBorn++; if (tmp.eclose < 0) { tmp.eclose = i; tmp.tuesAvant = s.career.humansKilled + s.stats.humansKilled; tmp.bastionsAvant = s.career.outpostsDestroyed + s.stats.outpostsDestroyed; } }
    else if (e.type === 'megaEclot') { journal.push(`P${s.planet} mega ${e.creature} ${now(i)}`); megaBorn++; if (e.creature === 'kraken') { kra.eclos++; fin.kraken = true; } else if (e.creature === 'serpent') fin.serpent = true; else if (e.creature === 'portenuee') fin.portenuee = true; }
    else if (e.type === 'essaimage') journal.push(`essaimage vers P${e.planet} ${now(i)}`);
    else if (e.type === 'stade') journal.push(`P${s.planet} stade${e.stage} ${now(i)}`);
    else if (e.type === 'evolution' && e.id.startsWith('voie_')) journal.push(`P${s.planet} ${e.id} ${now(i)}`);
    else if (e.type === 'adaptPrise') { journal.push(`P${s.planet} adaptation ${e.id} ${now(i)}`); carriere.adapt++; }
    else if (e.type === 'pulsion' && e.etat !== 'debut') { journal.push(`P${s.planet} pulsion ${e.id} ${e.etat === 'reussie' ? 'ok' : 'ratée'} ${now(i)}`); if (e.etat === 'reussie') carriere.reussies++; }
    else if (e.type === 'pulsion') carriere.tirees++;
    else if (e.type === 'bossArrive') { if (e.boss === 'zeppelin' && lcStats.arrive < 0) lcStats.arrive = s.tick; journal.push(`P${s.planet} boss ${e.boss} arrive ${now(i)} (assaut ${s.waves.number}${e.boss === 'moissonneuse' ? `, branches fragiles ${branchesFragiles(s, null, 99, 5).filter((f) => !f.redondante && f.organes > 0).length}, organes reliés ${[...s.organs.values()].filter((o) => o.connected).length}` : ''}${e.boss === 'gyrodyne' ? `, aiguillons ${count('aiguillon')}, lance-ciel ${count('lanceciel')}, méduses ${count('meduse')}, créatures antiaériennes ${[...s.creatures.values()].filter((c) => CREATURES[c.type].hitsAir === true).map((c) => c.type).sort().join('+') || 'aucune'}` : ''})`); bossMemo.set(e.id, { boss: e.boss, tick: s.tick, organs: stats.organsLost, cuts: stats.cuts, cree: creaturesLost, canon: bossShots }); }
    else if (e.type === 'bossCanon') bossShots++;
    else if (e.type === 'pompeAspire') { for (const k of Object.keys(e.pris)) pompeVol[k] = (pompeVol[k] ?? 0) + (e.pris[k as ItemId] ?? 0); }
    else if (e.type === 'pompeRend') { for (const k of Object.keys(e.rendu)) pompeRendu[k] = (pompeRendu[k] ?? 0) + (e.rendu[k as ItemId] ?? 0); }
    else if (e.type === 'pompePlante') { for (const k of Object.keys(pompeVol)) delete pompeVol[k]; for (const k of Object.keys(pompeRendu)) delete pompeRendu[k]; journal.push(`P${s.planet} pompe plantée ${now(i)} (stock biomasse ${Math.round(s.stock.biomasse)} fer ${Math.round(s.stock.fer)} chitine ${Math.round(s.stock.chitine)})`); }
    else if (e.type === 'pompePleine') journal.push(`P${s.planet} pompe cuve pleine ${now(i)} (vol ${texteMatieres(pompeVol)})`);
    else if (e.type === 'phareExtinction') phareExt++;
    else if (e.type === 'regieRepli') regieRepli++;
    else if (e.type === 'regieAntenne') regieAntenneBrisee++;
    else if (e.type === 'portiqueLargue') portiqueLargues++;
    else if (e.type === 'excavPlante') { excavPlantes++; if (excavDebut < 0) excavDebut = s.tick; }
    else if (e.type === 'excavGodet') excavPris += e.n;
    else if (e.type === 'excavBourrage') excavBourrages++;
    else if (e.type === 'excavRend') excavRendu += Object.values(e.rendu).reduce((a: number, v) => a + (v as number), 0);
    else if (e.type === 'phareLeurre') phareLeurres++;
    else if (e.type === 'phareTir') phareTirs++;
    else if (e.type === 'moissonCoupe') moissonCoupes++;
    else if (e.type === 'moissonSurchauffe') moissonChauffes++;
    else if (e.type === 'zepNacelle') { zepNac++; journal.push(`P${s.planet} zeppelin nacelle ${e.i} tombée ${now(i)}`); }
    else if (e.type === 'zepAlerte') zepAlertes++;
    else if (e.type === 'zepParachutes') zepParas++;
    else if (e.type === 'zepImpact') { zepImpacts++; journal.push(`P${s.planet} zeppelin écrasé ${now(i)}`); }
    else if (e.type === 'bossTombe') { if (e.boss === 'zeppelin' && lcStats.tombe < 0) lcStats.tombe = s.tick; const m = [...bossMemo.values()].filter((x) => x.boss === e.boss).pop(); journal.push(`P${s.planet} boss ${e.boss} tombé ${now(i)}` + (m ? ` après ${Math.round((s.tick - m.tick) / TPS)} s (organes perdus ${stats.organsLost - m.organs}, coupes ${stats.cuts - m.cuts}, créatures perdues ${creaturesLost - m.cree}, tirs de canon ${bossShots - m.canon}${e.boss === 'moissonneuse' ? `, coupes de la scie ${moissonCoupes}, surchauffes ${moissonChauffes}` : ''}${e.boss === 'phare' ? `, tirs du canon-lampe ${phareTirs}, extinctions ${phareExt}, fanaux captés ${phareLeurres}` : ''}${e.boss === 'regie' ? `, recharges de l'antenne ${regieRepli}, antenne brisée ${regieAntenneBrisee}` : ''}${e.boss === 'portique' ? `, conteneurs largués ${portiqueLargues}` : ''}${e.boss === 'excavatrice' ? `, sous le feu ${m.feu === undefined ? 0 : Math.round((s.tick - m.feu) / TPS)} s, pillage ${excavDebut < 0 ? 0 : Math.round((s.tick - excavDebut) / TPS)} s (de la première roue baissée à la fin), racines creusées ${excavPlantes}, bourrages ${excavBourrages}, benne ${excavPris}, rendu ${excavRendu}, à ${Math.round(Math.hypot(e.x - s.brain.x, e.y - s.brain.y))} tuiles du cerveau` : ''}${e.boss === 'pompe' ? `, vol total ${Math.round(somme(pompeVol))} (${texteMatieres(pompeVol)}), rendu ${Math.round(somme(pompeRendu))}, perte nette ${Math.round(somme(pompeVol) - somme(pompeRendu))}` : ''}, cerveau ${Math.round(s.brain.hp)}${m.near !== undefined ? `, combat à moins de 30 tuiles ${Math.round((s.tick - m.near.tick) / TPS)} s (organes perdus ${stats.organsLost - m.near.organs}, bruit de fond estimé ${(m.near.fond * (s.tick - m.near.tick) / TPS).toFixed(1)})` : ''}${e.boss === 'zeppelin' ? `, nacelles tombées ${zepNac}, tapis de bombes ${zepAlertes}, parachutages ${zepParas}` : ''}${meduse ? `, nids de méduse ${[...s.organs.values()].filter((o) => o.type === 'meduse').length}, méduses vivantes ${meduseCharge(s)}` : ''})` : '')); }
    else if (e.type === 'bossRepart') { const m = [...bossMemo.values()].filter((x) => x.boss === e.boss).pop(); journal.push(`P${s.planet} boss ${e.boss} reparti ${now(i)}` + (m ? ` après ${Math.round((s.tick - m.tick) / TPS)} s (organes perdus ${stats.organsLost - m.organs}, coupes ${stats.cuts - m.cuts}, créatures perdues ${creaturesLost - m.cree}${e.boss === 'moissonneuse' ? `, coupes de la scie ${moissonCoupes}, surchauffes ${moissonChauffes}` : ''}${e.boss === 'phare' ? `, tirs du canon-lampe ${phareTirs}, extinctions ${phareExt}, fanaux captés ${phareLeurres}` : ''}${e.boss === 'regie' ? `, recharges de l'antenne ${regieRepli}, antenne brisée ${regieAntenneBrisee}` : ''}${e.boss === 'portique' ? `, conteneurs largués ${portiqueLargues}` : ''}${e.boss === 'excavatrice' ? `, sous le feu ${m.feu === undefined ? 0 : Math.round((s.tick - m.feu) / TPS)} s, pillage ${excavDebut < 0 ? 0 : Math.round((s.tick - excavDebut) / TPS)} s (de la première roue baissée à la fin), racines creusées ${excavPlantes}, bourrages ${excavBourrages}, benne ${excavPris}, rendu ${excavRendu}, à ${Math.round(Math.hypot(e.x - s.brain.x, e.y - s.brain.y))} tuiles du cerveau` : ''}${e.boss === 'pompe' ? `, vol total ${Math.round(somme(pompeVol))} (${texteMatieres(pompeVol)}), rendu 0, perte nette ${Math.round(somme(pompeVol))}` : ''}, cerveau ${Math.round(s.brain.hp)}${m.near !== undefined ? `, combat à moins de 30 tuiles ${Math.round((s.tick - m.near.tick) / TPS)} s (organes perdus ${stats.organsLost - m.near.organs}, bruit de fond estimé ${(m.near.fond * (s.tick - m.near.tick) / TPS).toFixed(1)})` : ''})` : '')); }
    else if (e.type === 'arbreAssaut') { journal.push(`P${s.planet} arbre posé ${now(i)}`); arb.assauts++; }
    else if (e.type === 'arbreAcheve') { journal.push(`P${s.planet} arbre achevé ${now(i)}`); arb.acheves++; fin.arbre = true; }
    else if (e.type === 'arbreAbattu') { journal.push(`P${s.planet} arbre abattu ${now(i)}${e.fini ? '' : ' (chantier)'}`); arb.abattus++; if (e.fini) arb.achevesFinis++; }
    else if (e.type === 'epargneReunie') { if (epargneBot !== null && e.id === epargneBot.cible.id) epStat.reunie = i; journal.push(`P${s.planet} épargne réunie ${now(i)}`); }
    else if (e.type === 'epargneFinie') {
      // (une étape du chemin, béhémoth, léviathan ou Abysse, ne clôt pas l'épargne du bot : seule la cible demandée compte)
      const finale = epargneBot === null || e.id === epargneBot.cible.id;
      if (finale) { epStat.fini = i; epStat.atteinte = e.atteinte; if (!e.atteinte) epStat.annulee++; }
      journal.push(`P${s.planet} épargne ${finale ? '' : e.id + ' '}${e.atteinte ? 'atteinte' : 'abandonnée'} ${now(i)}`);
    }
    else if (e.type === 'krakenSaisit') kra.saisies++;
    else if (e.type === 'krakenNoie') kra.noyes++;
    else if (e.type === 'krakenFouet') kra.fouets++;
    else if (e.type === 'arbreVolee') arb.spores += e.n;
    else if (e.type === 'siteCapture') { journal.push(`P${s.planet} site ${e.kind} ${now(i)}`); siteCaptures++; if (e.kind === 'fossile') fossilesCaptes.set(s.planet, (fossilesCaptes.get(s.planet) ?? 0) + 1); }
  }
  for (const e of s.events) {
    if (e.type === 'convoiAnnonce') convoiStats.annonces++;
    else if (e.type === 'convoiCamion') convoiStats.tues++;
    else if (e.type === 'convoiArrive') convoiStats.arrives++;
    else if (e.type === 'convoiFin' && e.detruit) convoiStats.pilles++;
  }
  // journal-boss : l'instant où le boss passe à moins de 30 tuiles du cerveau (début du vrai combat, la marche d'approche ne compte pas)
  if (journalBoss && bossMemo.size > 0) for (const h of s.humans.values()) { const m = bossMemo.get(h.id); if (m !== undefined && m.near === undefined && h.hp > 0 && Math.hypot(h.x - s.brain.x, h.y - s.brain.y) < 30) { const ref = orgHist.find((o) => o.tick >= m.tick - 240 * TPS) ?? orgHist[0]; const dt = ref === undefined ? 0 : (m.tick - ref.tick) / TPS; const fond = ref !== undefined && dt > 30 && ref.tick <= m.tick ? (orgHistAt(m.tick) - ref.n) / dt : 0; m.near = { tick: s.tick, organs: stats.organsLost, fond }; } }
  // journal-boss : l'instant du premier dégât reçu par l'Excavatrice-pilleuse (elle se bat loin du cerveau : la distance ne dit pas quand le combat commence)
  if (journalBoss && bossMemo.size > 0) for (const h of s.humans.values()) { if (h.type !== 'excavatrice' || h.hp >= h.maxHp) continue; const m = bossMemo.get(h.id); if (m !== undefined && m.feu === undefined) m.feu = s.tick; }
  if (journalBoss && i % (15 * TPS) === 0) {
    orgHist.push({ tick: s.tick, n: stats.organsLost });
    for (const h of s.humans.values()) {
      if (!estBoss(h.type)) continue;
      let cre = 0, hum = 0, def = 0;
      for (const c of s.creatures.values()) if (c.hp > 0) cre++;
      for (const o of s.humans.values()) if (Math.hypot(o.x - h.x, o.y - h.y) < 25) hum++;
      for (const o of s.organs.values()) if (o.type === 'aiguillon' || o.type === 'epine' || o.type === 'bombarde') def++;
      console.log(`BOSSJ ${(i / TPS / 60).toFixed(1)} min | assaut ${s.waves.number} | ${h.type} vie ${Math.round(h.hp)}/${Math.round(h.maxHp)} dist ${Math.round(Math.hypot(h.x - s.brain.x, h.y - s.brain.y))} | créatures ${cre} organes ${s.organs.size} (défense ${def}) | humains<25 ${hum} | pertes ${stats.organsLost} | bio ${s.stock.biomasse | 0} | cerveau ${Math.round(s.brain.hp)}`);
    }
  }
  if (check && i % 300 === 0) verify(i);
  if (mesures) {
    const nt = s.noctuleTues ?? 0;
    nouv.tuesNoctules += nt >= nouv.tuesNoctulesVu ? nt - nouv.tuesNoctulesVu : nt;
    nouv.tuesNoctulesVu = nt;
    if (i % TPS === 0) { let n = 0; for (const c of s.creatures.values()) if (c.type === 'noctule') n++; if (n > nouv.noctulesMax) nouv.noctulesMax = n; }
  }
  if (s.organs.size > organs) stats.placed += s.organs.size - organs;
  s.events.length = 0;
  if (s.organs.size < organs) stats.organsLost += organs - s.organs.size;
  if (s.brain.famine && i % TPS === 0) stats.famine++;
  if (i % (debutant ? debCadence : 30) === 0) think(i);
  adnPrev = s.stock.adn;
  if (adnPremier < 0 && i % TPS === 0 && s.planet === planet0 && Object.keys(s.evo.levels).some((k) => k.startsWith('adn_'))) adnPremier = i / TPS / 60;
  if (traceFrom >= 0 && i >= traceFrom * 60 * TPS && i % (10 * TPS) === 0) {
    const t = siegeTarget();
    if (t) {
      const bands = [0, 0, 0, 0, 0];
      const tg: Record<string, number> = {};
      for (const c of s.creatures.values()) {
        const d = Math.hypot(c.x - t.x, c.y - t.y);
        bands[d < 12 ? 0 : d < 25 ? 1 : d < 40 ? 2 : d < 70 ? 3 : 4]++;
        const k = c.target === 0 ? 'rien' : s.humans.has(c.target) ? 'humain' : c.target === t.id ? 'cible' : s.outposts.has(c.target) ? 'poste' : '?';
        tg[k] = (tg[k] ?? 0) + 1;
      }
      let hn = 0;
      for (const h of s.humans.values()) if (Math.hypot(h.x - t.x, h.y - t.y) < 40) hn++;
      console.log(`TRACE ${(i / TPS / 60).toFixed(1)} ${t.kind} hp ${t.hp | 0} | cré <12:${bands[0]} <25:${bands[1]} <40:${bands[2]} <70:${bands[3]} loin:${bands[4]} | ${JSON.stringify(tg)} | humains<40 ${hn}`);
    }
  }
  if (bilan) {
    noteJobs();
    // organes posés par le bot (pendant think)
    for (const o of s.organs.values()) if (!seenOrgans.has(o.id)) { seenOrgans.add(o.id); led.organes += ORGANS[o.type].cost.biomasse ?? 0; botOrgans[o.type] = (botOrgans[o.type] ?? 0) + 1; }
    if (seenOrgans.size > 4 * s.organs.size + 50) for (const id of seenOrgans) if (!s.organs.has(id)) seenOrgans.delete(id);
    if ((i + 1) % (600 * TPS) === 0) ledgerLine(i + 1);
  }
  if (courbes && (i + 1) % (5 * 60 * TPS) === 0) courbeLine(i + 1);
  if (s.evo.stage !== stage) stats.stageAt[s.evo.stage] = i / TPS / 60;
  if (s.brain.hp < stats.minBrain) stats.minBrain = s.brain.hp;
  if (i % TPS === 0) {
    stats.bioSum += s.stock.biomasse; stats.samples++;
    stats.upkeepSum += s.brain.upkeep ?? 0;
    if (s.stock.biomasse > stats.bioMax) stats.bioMax = s.stock.biomasse;
  }
  if (!quiet && i % (60 * TPS) === 0) {
    const st = s.stock;
    console.log(`${String(i / TPS / 60).padStart(3)} min | stade ${s.evo.stage} | bio ${st.biomasse | 0} fer ${st.fer | 0}+${st.minerai_fer | 0} or ${st.or | 0}+${st.minerai_or | 0} ch4 ${st.methane | 0} chit ${st.chitine | 0} gel ${st.neurogel | 0} ichor ${st.ichor | 0} | seg ${s.segments.size} org ${s.organs.size} cre ${s.creatures.size} | assaut ${s.waves.number} ${s.waves.phase} alerte ${s.waves.alerte | 0} hum ${s.humans.size} | cerveau ${s.brain.hp | 0} | entretien ${(s.brain.upkeep ?? 0).toFixed(1)}/s | tués ${s.stats.humansKilled} mangés ${s.stats.animalsEaten} taillés ${stats.pruned} | jobs ${s.growth.length} arbres vifs ${lastTrees} or/fer vifs ${lastGold} bio absorbée ${(s.stats.absorbed.biomasse - lastAbs) | 0}/min`);
    if (sauver && i / TPS / 60 === sauver.min) { const fs = await import('node:fs'); fs.writeFileSync(sauver.chemin, serialize(s)); }
    if (conseils) { const a = conseilEco(); console.log('      conseil : ' + (a ? a.id + ' | ' + a.text : 'aucun')); }
    lastAbs = s.stats.absorbed.biomasse;
  }
}
const tally = (it: Iterable<{ type: string }>): string => {
  const n: Record<string, number> = {};
  for (const x of it) n[x.type] = (n[x.type] ?? 0) + 1;
  return Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ') || 'aucun';
};
if (!quiet) console.log(`bilan biomasse : absorbée ${s.stats.absorbed.biomasse | 0} | pousse ${s.stats.segmentsGrown * 2} | entretien ${(stats.upkeepSum) | 0}`);
if (!quiet) console.log(`organes : ${tally(s.organs.values())} | créatures : ${tally(s.creatures.values())} | humains : ${tally(s.humans.values())}`);
const f1 = (n: number): string => (n > 0 ? n.toFixed(1) : '-');
if (!quiet) console.log(s.gameOver ? `DÉFAITE à ${(s.tick / TPS / 60).toFixed(1)} min, assaut ${s.waves.number}` : `survécu ${minutes} min, assaut ${s.waves.number}`);
console.log(`JOURNAL graine ${seed} | ${journal.join(' | ')}`);
console.log(`UNITES graine ${seed} | ${Object.keys(HUMANS).map((t) => `${t} ${units.n[t] ?? 0}`).join(' ')} | explosions ${units.explosions} | débarquements ${units.drops} (${units.dropped} humains)`);
console.log(`VAGUES graine ${seed} | humains par assaut : ${[...vag].map(([k, v]) => `${k} ${v}`).join(' ') || 'aucun'}`);
{
  const stat = (a: number[]): { moy: number; p95: number; max: number } => {
    if (a.length === 0) return { moy: 0, p95: 0, max: 0 };
    const t = Float64Array.from(a).sort();
    return { moy: a.reduce((x, y) => x + y, 0) / a.length, p95: t[Math.floor(t.length * 0.95)], max: t[t.length - 1] };
  };
  const tout = stat(perfTicks), fin = stat(perfTicks.slice(Math.floor(perfTicks.length * 2 / 3)));
  const f3 = (n: number): string => n.toFixed(3);
  console.log(`PERF graine ${seed} | par tic (ms) : moy ${f3(tout.moy)} p95 ${f3(tout.p95)} max ${f3(tout.max)} | dernier tiers : moy ${f3(fin.moy)} p95 ${f3(fin.p95)} max ${f3(fin.max)}`);
  const rangs = Object.keys(s.evo.levels).filter((k) => k.startsWith('adn_')).map((k) => `${k.slice(4)} ${s.evo.levels[k]}`).join(' ') || 'aucun';
  console.log(`ADN graine ${seed} | gagné par planète : ${[...adnGain].map(([p, v]) => `P${p} ${v}`).join(' ') || 'aucun'} | premier rang ${adnPremier < 0 ? 'jamais' : adnPremier.toFixed(1) + ' min'} | en stock ${s.stock.adn} | fossiles captés : ${[...fossilesCaptes].map(([p, v]) => `P${p} ${v}`).join(" ") || "aucun"} | rangs (planète ${s.planet}) : ${rangs}`);
}
console.log(`DOCTRINES graine ${seed} | ${Object.entries(raids.doctrines).map(([k, v]) => `${k} ${v}`).join(' ')} | incidents ${Object.entries(raids.incidents).map(([k, v]) => `${k} ${v}`).join(' ') || 'aucun'} | convois pillés ${raids.pille}`);
if (debit) console.log('DEBIT graine ' + seed + ' | ' + debitParStade.map((l, k) => { if (!l.length) return ''; const t = [...l].sort((a, b) => a - b); return 'stade ' + k + ' moy ' + Math.round(l.reduce((a, b) => a + b, 0) / l.length) + ' p90 ' + t[Math.floor(t.length * 0.9)] + ' max ' + t[t.length - 1] + ' (' + l.length + ' min)'; }).filter((x) => x).join(' | '));
console.log(`RESUME graine ${seed} | planète ${s.planet} | survie ${((s.career.ticks + s.tick) / TPS / 60).toFixed(1)} min${s.gameOver ? ' (défaite)' : ''} | stade ${s.evo.stage} | stade2 ${f1(stats.stageAt[2])} stade3 ${f1(stats.stageAt[3])} stade4 ${f1(stats.stageAt[4])} | assaut ${s.waves.number} | bio moy ${(stats.bioSum / stats.samples) | 0} max ${stats.bioMax | 0} | entretien moy ${(stats.upkeepSum / stats.samples).toFixed(1)}/s | cerveau min ${stats.minBrain | 0} | évolutions ${s.evo.done.length} | tués ${s.stats.humansKilled} | coupes ${stats.cuts} organes perdus ${stats.organsLost} | famine ${stats.famine} s | sites ${(s.sites ?? []).filter((x) => x.done).length}/${(s.sites ?? []).length} (captures ${siteCaptures}) | paliers ${(s.paliers ?? []).length} | surrégimes ${stats.overdrives} | voies ${s.evo.done.filter((d) => d.startsWith('voie_')).join(',') || 'aucune'} | créatures perdues ${creaturesLost} | adaptations ${s.adapt?.taken.join(',') || 'aucune'} | pulsions ${s.pulsions?.done ?? 0}/${s.pulsions?.n ?? 0} | convois ${convoiStats.annonces} (camions tués ${convoiStats.tues}, arrivés ${convoiStats.arrives}, pillés ${convoiStats.pilles}) | carrière adaptations ${carriere.adapt} pulsions ${carriere.reussies}/${carriere.tirees} | météores ${s.meteores?.count ?? 0} pluies (fragments reliés ${s.meteores?.relies ?? 0}, pris par les humains ${s.meteores?.voles ?? 0})`);
if (mesures) console.log(`NOUVEAUTES graine ${seed} | option ${nouveautes ? 'oui' : 'non'} | perchoirs posés ${nouv.perchoirs} vessies posées ${nouv.vessies} | noctules max ${nouv.noctulesMax} | tués par noctules ${nouv.tuesNoctules} | brouilleurs apparus ${units.n.brouilleur ?? 0} | fusées tirées ${nouv.fusees} | drapeaux général ${nouv.rallies} (levés ${nouv.leves}) perchoir ${nouv.drapeauxPerchoir} | ordres vessie ${nouv.vessieOrdres}`);
if (ouvrieres) console.log(`OUVRIERES nids ${[...s.organs.values()].filter((o) => o.type === 'ouvrieres').length} | ouvrières vivantes ${[...s.organs.values()].reduce((n, o) => n + ouvrieresVivantes(o).length, 0)}`);
if (terrier) {
  const vivants = (t: string): number => [...s.creatures.values()].filter((c) => c.type === t).length;
  console.log(`TERRIER graine ${seed} | terriers ${[...s.organs.values()].filter((o) => o.type === 'terrier').length} ruches ${[...s.organs.values()].filter((o) => o.type === 'ruche').length} | surgissements ${ter.surgit} explosions de bombe ${ter.bombes} nuées ${ter.nuees} (${ter.moucherons} moucherons) | vivants : fouisseuses ${vivants('fouisseuse')} bombes ${vivants('bombe')} moucherons ${vivants('moucheron')} | tués ${s.stats.humansKilled} | planète ${s.planet} | assaut ${s.waves.number} | conquise ${s.conquered ? 'oui' : 'non'}`);
}
if (reineTempeteBot) {
  const q = reineTempete(s);
  const min = tmp.vieTics / TPS / 60;
  const tues = tmp.eclose < 0 ? 0 : s.career.humansKilled + s.stats.humansKilled - tmp.tuesAvant, bast = tmp.eclose < 0 ? 0 : s.career.outpostsDestroyed + s.stats.outpostsDestroyed - tmp.bastionsAvant;
  console.log(`TEMPETE graine ${seed} | éclose ${tmp.eclose < 0 ? 'non' : 'à ' + (tmp.eclose / TPS / 60).toFixed(1) + ' min'} | vivante ${q ? 'oui' : 'non'} | PV ${q ? Math.round((q.hp / q.maxHp) * 100) + ' %' : '-'} | minutes en vie ${min.toFixed(1)} | éclairs ${tmp.eclairs} (${tmp.touches} cibles touchées) | foudroyés ${s.foudroyes ?? 0} (${min > 0 ? ((s.foudroyes ?? 0) / min).toFixed(1) : '-'} par min) | Cyclones ${tmp.cyclones} | humains tués depuis l'éclosion ${tues} (${min > 0 ? (tues / min).toFixed(1) : '-'} par min) | structures détruites depuis ${bast} | planète ${s.planet} | conquise ${s.conquered ? 'oui' : 'non'} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} gel ${s.stock.neurogel | 0} ichor ${s.stock.ichor | 0}`);
}
if (nueeMereBot) {
  const q = nueeMere(s);
  const min = nue.vieTics / TPS / 60;
  const tues = nue.eclose < 0 ? 0 : s.career.humansKilled + s.stats.humansKilled - nue.tuesAvant;
  console.log(`NUEEMERE graine ${seed} | éclose ${nue.eclose < 0 ? 'non' : 'à ' + (nue.eclose / TPS / 60).toFixed(1) + ' min'} | vivante ${q ? 'oui' : 'non'} | PV ${q ? Math.round((q.hp / q.maxHp) * 100) + ' %' : '-'} | minutes en vie ${min.toFixed(1)} | largages ${nue.ouvertures} (${nue.salves} bibittes, ${s.nueeLarguees ?? 0} au compteur) | humains tués depuis l'éclosion ${tues} (${min > 0 ? (tues / min).toFixed(1) : '-'} par min) | planète ${s.planet} | conquise ${s.conquered ? 'oui' : 'non'} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} gel ${s.stock.neurogel | 0} ichor ${s.stock.ichor | 0}`);
}
if (ailes || reine || portenuee || serpent || reineTempeteBot || nueeMereBot) {
  const l = [...megaVie.values()];
  const mort = l.filter((m) => m.died !== undefined);
  const vie = (m: { born: number; died?: number }): number => ((m.died ?? total) - m.born) / TPS / 60;
  console.log(`MEGAS graine ${seed} | écloses ${l.length} | mortes ${mort.length} | vie moyenne ${l.length ? (l.reduce((a, m) => a + vie(m), 0) / l.length).toFixed(1) : '-'} min | vie moyenne des mortes ${mort.length ? (mort.reduce((a, m) => a + vie(m), 0) / mort.length).toFixed(1) : '-'} min | détail ${l.map((m) => m.type + ' P' + m.planet + ' ' + vie(m).toFixed(1) + (m.died === undefined ? '+' : '')).join(', ') || 'aucune'}`);
}
if (archeBot) {
  const m = mesureArche();
  const mn = (t: number): string => (t < 0 ? '-' : (t / TPS / 60).toFixed(1));
  console.log(`ARCHE graine ${seed} | posées ${archeStats.poses} (pose ${mn(archeStats.tPose)} min) | envols ${archeStats.envols} (${mn(archeStats.tEnvol)} min) | chutes ${archeStats.chutes} | ordres ${archeStats.ordres} | arrivée au bosquet ${mn(archeStats.tArrivee)} min | plus loin du cerveau ${Math.round(archeStats.loinMax)} tuiles | en l'air à la fin ${s.arche !== undefined ? 'oui (' + Math.round(s.arche.hp) + ' PV)' : 'non'} | pousses lancées ${archeStats.pousses} | réseau de l'Arche : ${m.seg} segments reliés, ${m.racines} racines, ${m.nodules} nodules, ${m.organes} organes sur son tapis, ${m.paquets} paquets passés par le cordon | planète ${s.planet} | stade ${s.evo.stage} | assaut ${s.waves.number} | stock bio ${s.stock.biomasse | 0}`);
}
if (rucheVol) console.log(`RUCHE graine ${seed} | posées ${rucheStats.poses} | ordres ${rucheStats.ordres} | dards ${rucheStats.dards} | chutes ${rucheStats.chutes} | plus loin ${(s.rucheLoin ?? 0).toFixed(1)} tuiles | ruches en vie ${count('ruchevol')} | frelons ${[...s.creatures.values()].filter((c) => c.type === 'frelon').length} | planète ${s.planet} | assaut ${s.waves.number} | tués ${s.stats.humansKilled} | stock bio ${s.stock.biomasse | 0}`);
if (portenuee) console.log(`PORTENUEE graine ${seed} | aérodromes ${[...s.organs.values()].filter((o) => o.type === 'aerodrome').length} | Porte-nuée éclos ${journal.filter((l) => l.includes('mega portenuee')).length} vivant ${[...s.creatures.values()].filter((c) => c.type === 'portenuee').length} | libellules ${[...s.creatures.values()].filter((c) => c.type === 'libellule').length} frelons ${[...s.creatures.values()].filter((c) => c.type === 'frelon').length} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} neuro ${s.stock.neurogel | 0} ichor ${s.stock.ichor | 0} | stade ${s.evo.stage} | planète ${s.planet} | bastions détruits ${s.reprisal ?? 0} | conquise ${s.conquered ? 'oui' : 'non'}`);
if (escadrille || process.argv.includes('--x-stats')) {
  const vivants = (t: string): number => [...s.creatures.values()].filter((c) => c.type === t).length;
  console.log(`ESCADRILLE graine ${seed} | aérodromes ${count('aerodrome')} | en vie frelons ${vivants('frelon')} libellules irisées ${vivants('irisee')} scarabées ${vivants('scarabee')} | bombes lâchées ${escStats.bombes} (impacts ${escStats.impacts}) | unités tuées ${s.career.humansKilled + s.stats.humansKilled} | bastions détruits ${escStats.bastions} | planète ${s.planet} | stade ${s.evo.stage} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} ch4 ${s.stock.methane | 0}`);
}
if (lanceCiel > 0) {
  const sec = (t: number): string => (t < 0 ? '-' : String(Math.round(t / TPS)));
  const duree = lcStats.tombe >= 0 && lcStats.premier >= 0 ? lcStats.tombe - lcStats.premier : -1;
  console.log(`LANCECIEL graine ${seed} | lance-ciel posés ${count('lanceciel')} (visés ${lanceCiel}) | grappes tirées ${lcStats.tirs} (impacts ${lcStats.impacts}, sur le Zeppelin ${lcStats.surZep}) | Zeppelin ${lcStats.arrive < 0 ? 'jamais venu' : lcStats.tombe >= 0 ? 'ABATTU' : 'NON abattu'} | arrivée ${sec(lcStats.arrive)} s | premier impact ${sec(lcStats.premier)} s | abattu après ${sec(duree)} s de tirs (${duree < 0 ? '-' : (duree / TPS / 60).toFixed(1)} min) | nacelles tombées ${zepNac} | tapis de bombes ${zepAlertes} | parachutages ${zepParas}`);
}
if (kraken) console.log(`KRAKEN graine ${seed} | tentatives ${kra.tentative} | abysses posés ${kra.poses} | éclos ${kra.eclos} | vivant ${[...s.creatures.values()].filter((c) => c.type === 'kraken').length} | tentacules: prises ${kra.saisies} noyés ${kra.noyes} (compteur ${s.krakenNoyes ?? 0}) fouets ${kra.fouets} | planète ${s.planet} | stade ${s.evo.stage} | assaut ${s.waves.number}`);
if (arbre) console.log(`ARBRE graine ${seed} | posés ${arb.poses} | achevés ${arb.acheves} | abattus ${arb.abattus} (dont achevés ${arb.achevesFinis}) | spores lâchées ${arb.spores} | debout à la fin ${s.arbre?.on ? 'oui' : 'non'} | planète ${s.planet} | assaut ${s.waves.number} | bastions détruits ${s.reprisal ?? 0} | conquise ${s.conquered ? 'oui' : 'non'} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} neuro ${s.stock.neurogel | 0} ichor ${s.stock.ichor | 0}`);
if (serpent) console.log(`SERPENT graine ${seed} | méga écloses ${(s.megasEclos ?? []).join(',') || 'aucune'} | débloqué ${serpentDebloque(s) ? 'oui' : 'non'} | serpent éclos ${journal.filter((l) => l.includes('mega serpent')).length} vivant ${[...s.creatures.values()].filter((c) => c.type === 'serpent').length} | PV ${[...s.creatures.values()].filter((c) => c.type === 'serpent').map((c) => Math.round(c.hp / c.maxHp * 100) + '%').join(',') || '-'} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} neuro ${s.stock.neurogel | 0} ichor ${s.stock.ichor | 0} | stade ${s.evo.stage} | planète ${s.planet} | bastions détruits ${s.reprisal ?? 0} | conquise ${s.conquered ? 'oui' : 'non'}`);
if (megaVoulue) console.log(`FIN graine ${seed} | fin de partie commencée ${epMin(fin.depuis)} min | objectif atteint ${epMin(fin.atteint)} min${fin.depuis >= 0 && fin.atteint >= 0 ? " (" + ((fin.atteint - fin.depuis) / TPS / 60).toFixed(1) + " min de stade 4)" : ""} | mycéliums du champ posés ${fin.myc} | étapes ${megaVoulue ? etapesFin().map((e) => e.nom + (e.fini() ? " ok" : e.fait() ? " payé" : " à payer")).join(", ") : "-"}`);
if (epargneBot !== null) {
  const v = vueEpargne(s);
  console.log(`EPARGNE graine ${seed} | cible ${epargneNom} | activée ${epMin(epStat.debut)} min | réunie ${epMin(epStat.reunie)} min | ${epStat.fini >= 0 ? (epStat.atteinte ? 'ATTEINTE à ' + epMin(epStat.fini) + ' min' : 'abandonnée à ' + epMin(epStat.fini) + ' min') : 'non atteinte' + (v ? ' (' + Math.round(v.part * 100) + ' %, ' + v.lignes.map((l) => l.item + ' ' + Math.round(l.have) + '/' + Math.round(l.need)).join(' ') + ')' : '')} | lancée ${epStat.lancee ? 'oui' : 'non'} | bio max épargnée ${Math.round(epStat.bioMax)} | cerveau min ${Math.round(stats.minBrain)} | organes perdus ${stats.organsLost} | survie ${(s.tick / TPS / 60).toFixed(1)} min | stade ${s.evo.stage} | planète ${s.planet}`);
}
if (ailes) console.log(`AILES graine ${seed} | méga écloses ${megaBorn} | méga vivantes ${[...s.creatures.values()].filter((c) => CREATURES[c.type].mega).map((c) => c.type).join(',') || 'aucune'} | libellules ${[...s.creatures.values()].filter((c) => c.type === 'libellule').length} guêpes ${[...s.creatures.values()].filter((c) => c.type === 'guepe').length} | stock bio ${s.stock.biomasse | 0} chit ${s.stock.chitine | 0} or ${s.stock.or | 0} ch4 ${s.stock.methane | 0} | cocons ${[...s.organs.values()].filter((o) => o.type === 'cocon_royal').length} | planète ${s.planet} | bastions détruits ${s.reprisal ?? 0} | conquise ${s.conquered ? 'oui' : 'non'}`);
