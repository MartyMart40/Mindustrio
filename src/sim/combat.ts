/**
 * COMBAT : tirs des organes de défense, créatures autonomes, humains, avant-postes.
 *
 * Les grilles spatiales ci-dessous sont des variables de module reconstruites à
 * chaque tic : elles ne font pas partie de l'état et n'ont aucune mémoire.
 */
import { outpostFell } from './sites';
import { arbreOrgane as arbreOrganeProche, arbreRef, arbreSiege } from './arbre';
import { ADN, BALISTE, FANAL, FUSEE, LANCEFLAMMES, NOCTULE, CONVOI, ESCADRILLE, SERPENT, TEMPETE, GLACE, TOXIQUE, WAVES, BOSS, BRAIN, estBoss, MEDUSE, CONQUEST, CORPSE_BIOMASS, CORPSE_REACH, CREATURE_RULES, CREATURES, HUMANS, ORGANS, OUTPOST, RIPOSTE, TACTICS, humanHitsAir } from '../content/content';
import type { HumanDef } from '../content/content';
import { damageBrain } from './evolution';
import { adnEffet, adnFouetCerveau, adnRonces } from './adn';
import type { AdnEffet } from './adn';
import { damageOrgan, sectorRadius } from './organs';
import { hash2, rand } from './rng';
import { porteeBrouillard } from './toxique';
import { glaceAt, takeFromNode, vaseAt } from './world';
import { FAR, nearestFooting, nextStep, pathOpen, solid, stepX, stepY, walkDistance } from './path';
import { biomeRules, fortressPhaseOf, garrisonMax, planetScale, reprisalBoost, reprisalDamage, reprisalLevel, traitOf } from './scale';
import { defiMult } from './defi';
import { weatherMult } from './weather';
import { tickMeduses } from './meduse';
import { drapeauPropre, RAYON_RALLIEMENT, RAYON_POURSUITE, RAYON_CONTACT, rayonOutpostRalliement } from './ralliement';
import { drapeauProche } from './ralliement';
import { ruchePatrouille, tickRuches } from './ruche';
import { tickVessies } from './vessie';
import { tickArche } from './arche';
import { explosionReservoir, salve, tickBraises } from './lanceFlammes';
import { doitAttendre, estBrouille, frontHumains, zonesBrouillage } from './brouilleur';
import type { Visiteur } from './lanceFlammes';
import { convoyArrived, convoyDied, nearestTruck } from './convoi';
import { escouadeTick } from './meteores';
import { tickOuvrieres } from './ouvrieres';
import { serpentAnneaux, serpentTic } from './serpent';
import { krakenTic } from './kraken';
import { tempeteTic } from './tempete';
import { nueeMereTic } from './nueemere';
import { meduseCelesteTic } from './meduseCeleste';
import { bonusNoctule, estNuit, lumieres, lumiereSur, noctuleEblouie, noctuleJour, suiviNuit } from './noctule';
import { eclaireParFusee, tickFusees } from './fusee';
import type { Lumiere } from './noctule';
import { fanalProche, tickFanaux } from './fanal';
import { eclipseEnCours } from './eclipse';
import { bonusMarque, lacherBombe, tickEscadrille, tirEsquive } from './escadrille';
import { canAfford, deliver, gain, pay } from './stock';
import { branchesFragiles, damageSegment } from './tentacles';
import { denseOf } from './dense';
import { lancerChute, tickChutesZep } from './zeppelin';
import { phareAllume, phareExposee, phareLanterneVive } from './phare';
import { regieAntenneVive, regieDeployee, regieRepliee } from './regie';
import { portiqueDecharge, portiqueEscouade, portiqueFronts, portiquePoints } from './portique';
import { excavatriceBenne, excavatriceBourree, excavatriceCible, excavatriceMatiere, excavatricePrise, excavatriceTotal } from './excavatrice';
import { pompeAspirer, pompeCuve, pompePleine, pompePlanter } from './pompe';
import { tickLanceCiel, tickLances } from './lanceCiel';
import type { BossId, Cost, Creature, CreatureId, Fx, GameState, Human, HumanId, ItemId, Organ, Outpost, PostureId, Segment, TargetRef } from './types';
import { TPS, tkey, tkeyX, tkeyY } from './types';

/** rayon de vision des humains (tuiles). */
const VISION = 7;
/** tics entre deux recherches de cible d'un humain. */
const RETARGET = 15;
/** Fanaux allumés ce tic (rempli par tickCombat, vidé à sa fin). */
let fanauxTic: Organ[] = [];
/** Tour-phare : taches lumineuses allumées de ce tic (les humains qui s'y tiennent frappent plus fort). */
let pharesLum: Lumiere[] = [];
/** Régie-antenne : zones d'ordres (antenne déployée) de ce tic : les humains de l'escorte qui s'y tiennent frappent plus fort. */
let regiesOrdres: Lumiere[] = [];
/** sim-07 : une bombarde sans cible (ou sans munitions) se rendort ce nombre de tics ; durée de son effet de tir. */
/** durée (tics) du câble du harpon à l'écran. */
const HARPON_FX = 40;
const SIEGE_IDLE = 30, SIEGE_FX = 14;
/** tics entre deux recherches de cible d'une créature. */
const CREATURE_RETARGET = 10;
/** distance maximale à laquelle une créature part attaquer un avant-poste. */
const OUTPOST_SEEK = 90;
/** distance du point de ralliement des créatures, du côté annoncé de l'assaut. */
const RALLY_DIST = 12;
/** au-delà de ce nombre d'humains vivants, les avant-postes n'envoient plus de patrouille. */
const PATROL_HUMAN_CAP = 500;
/** sim-02 : distance (tuiles) à laquelle une créature ramasse le butin d'un convoi abattu. */
const LOOT_CREATURE_REACH = 6;
/** demi-taille d'un avant-poste, ajoutée à la portée de mêlée des créatures. */
const OUTPOST_RADIUS = 0.7;
const PUSH = 0.04;
const GOLDEN = 2.399963229728653;
/** sim-03 : distance (tuiles) en deçà de laquelle un coup porté à un segment déclenche les ronces (thorns) : incinérateurs et éclaireurs, pas les soldats qui tirent de 4 tuiles. */
const THORNS_REACH = 3;
/** sim-06 : tics entre deux sondages « loin du réseau » d'un humain (Human.far). */
const FAR_REFRESH = 15;
/** sim-03 : rayon (tuiles) de l'explosion d'une créature qui meurt (deathBurst). */
const BURST_RADIUS = 1.5;
/** nuée : ralentissement des humains piqués (voir CreatureDef.sting). */
const STING = CREATURES.moucheron.sting as { slow: number; ticks: number };

// ---------------------------------------------------------------- apparition
export function spawnCreature(state: GameState, type: CreatureId, x: number, y: number): Creature {
  const hp = Math.round(CREATURES[type].hp * (state.evo.mods.creatureHp + state.evo.mods.plates));
  const c: Creature = { id: state.nextId++, type, x, y, hp, maxHp: hp, cooldown: 0, target: 0 };
  state.creatures.set(c.id, c);
  return c;
}

export function spawnHuman(state: GameState, type: HumanId, x: number, y: number): Human {
  const hp = Math.round(HUMANS[type].hp * planetScale(state).hp);
  const id = state.nextId++;
  // la première recherche de cible est décalée selon l'id pour étaler le travail
  // le délai de séjour compte à partir de l'arrivée : on y ajoute le temps de marche depuis le point d'apparition
  // un humain à pied apparaît toujours sur une tuile praticable reliée au cerveau
  if (!HUMANS[type].flying && nearestFooting(state, x, y)) { x = stepX; y = stepY; }
  const far = HUMANS[type].flying ? FAR : walkDistance(state, x, y);
  const walk = (far === FAR ? Math.hypot(x - state.brain.x, y - state.brain.y) : far) / HUMANS[type].speed * TPS;
  const boss = HUMANS[type].boss === true;
  const ttl = (boss ? BOSS.stayTicks : type === 'titan' ? WAVES.titanStayTicks : WAVES.stayTicks) + Math.round(walk);
  const h: Human = { id, type, x, y, hp, maxHp: hp, cooldown: 0, retarget: 1 + (id % RETARGET), target: null, ttl };
  state.humans.set(id, h);
  if (boss) {
    if (type === 'zeppelin') {
      const Z = BOSS.zeppelin, w = state.waves.number;
      const n = w >= Z.nacelles4 ? 4 : w >= Z.nacelles3 ? 3 : 2;
      h.nac = [];
      for (let i = 0; i < n; i++) h.nac.push(Math.round(hp * Z.nacelleHp));
      h.hp0 = hp;
      h.cd2 = Z.dropFirst; h.cd3 = Z.bombFirst; h.cdp = 0; h.cdn = Z.gunEvery;
      h.sx = x; h.sy = y;
    } else if (type === 'rouleau') {
      h.cd2 = BOSS.rouleau.chauffe; h.cd3 = 0; h.cdp = BOSS.rouleau.ecrase; h.hp0 = hp;
    } else if (type === 'moissonneuse') {
      h.cd2 = 0; h.cd3 = 0; h.cdp = BOSS.moissonneuse.scie; h.cdn = BOSS.moissonneuse.tenue; h.drops = 0; h.bombs = 0; h.sx = state.tick; h.goal = -1; h.stuck = 0; h.hp0 = hp; h.bq = hp * BOSS.moissonneuse.plafond * BOSS.moissonneuse.banque;
      h.bx = x; h.by = y;
    } else if (type === 'phare') {
      h.cd2 = BOSS.phare.balayage; h.cd3 = 0; h.cdp = BOSS.phare.cadence; h.cdn = BOSS.phare.tenue; h.al = 0; h.st = 0; h.goal = 0; h.hp0 = hp; h.bq = hp * BOSS.phare.plafond * BOSS.phare.banque;
      h.nac = [Math.round(hp * BOSS.phare.lanterne)]; h.sx = x; h.sy = y;
    } else if (type === 'regie') {
      h.cd2 = BOSS.regie.deploie; h.cd3 = 0; h.cdn = BOSS.regie.tenue; h.hp0 = hp; h.bq = hp * BOSS.regie.plafond * BOSS.regie.banque;
      h.nac = [Math.round(hp * BOSS.regie.antenne)];
    } else if (type === 'portique') {
      h.cd2 = BOSS.portique.charge; h.cd3 = 0; h.cdn = BOSS.portique.tenue; h.drops = 0; h.hp0 = hp; h.bq = hp * BOSS.portique.plafond * BOSS.portique.banque; h.sx = x; h.sy = y;
    } else if (type === 'excavatrice') {
      const E = BOSS.excavatrice;
      h.cd2 = 0; h.cd3 = 0; h.cdp = E.godet; h.cdn = E.tenue; h.drops = 0; h.bombs = 0; h.goal = 0; h.ba = E.portee; h.st = 0; h.sy = 1e9; h.stuck = 0; h.hp0 = hp; h.bq = hp * E.plafond * E.banque;
      h.cuve = E.matieres.map(() => 0);
    } else if (type === 'pompe') {
      h.cd2 = 0; h.cd3 = 0; h.cdp = TPS; h.cdn = BOSS.pompe.tenue; h.hp0 = hp; h.bq = hp * BOSS.pompe.blindage * BOSS.pompe.banque; h.sx = x; h.sy = y;
    } else if (type === 'gyrodyne') {
      h.cd2 = 0; h.cd3 = 0; h.cdp = 0; h.cdn = BOSS.gyrodyne.tenue; h.drops = 0; h.hp0 = hp; h.sx = hp * BOSS.gyrodyne.plafond * BOSS.gyrodyne.banque;
      gyroLigne(state, h);
    } else {
      h.cd2 = type === 'mecha' ? BOSS.mecha.cannonFirst : BOSS.croiseur.dropEvery;
      h.cd3 = type === 'mecha' ? BOSS.mecha.stepEvery : BOSS.croiseur.bombFirst;
    }
    state.events.push({ type: 'bossArrive', boss: type, id, x, y });
  }
  if (type === 'lancefilets' || type === 'renifleur' || type === 'chasseur') state.events.push({ type: 'riposte', kind: type, x, y });
  return h;
}

// ---------------------------------------------------------------- grille spatiale
const CELL = 4;
type Mobile = { x: number; y: number; hp: number };
/**
 * Grille de voisinage : la boîte englobante des cellules occupées est gardée ; si elle est petite, les cellules
 * sont rangées dans un tableau dense (sans hachage), sinon dans une Map. Les cellules vides hors de la boîte
 * ne sont jamais visitées : l'ordre de visite des éléments (cy, cx, puis ordre d'insertion) est inchangé.
 */
interface Grid<T> { cells: Map<number, T[]> | null; dense: (T[] | undefined)[] | null; cx0: number; cx1: number; cy0: number; cy1: number; w: number; n: number }
const DENSE_MAX = 4096;
const emptyGrid = <T,>(): Grid<T> => ({ cells: null, dense: null, cx0: 0, cx1: -1, cy0: 0, cy1: -1, w: 0, n: 0 });

function buildGrid<T extends Mobile>(items: readonly T[]): Grid<T> {
  const g: Grid<T> = emptyGrid();
  let cx0 = Infinity, cx1 = -Infinity, cy0 = Infinity, cy1 = -Infinity, n = 0;
  for (const it of items) {
    const cx = Math.floor(it.x / CELL), cy = Math.floor(it.y / CELL);
    if (cx < cx0) cx0 = cx;
    if (cx > cx1) cx1 = cx;
    if (cy < cy0) cy0 = cy;
    if (cy > cy1) cy1 = cy;
    n++;
  }
  if (n === 0) return g;
  g.cx0 = cx0; g.cx1 = cx1; g.cy0 = cy0; g.cy1 = cy1; g.n = n;
  const w = cx1 - cx0 + 1, h = cy1 - cy0 + 1;
  g.w = w;
  if (w * h <= DENSE_MAX) {
    const dense: (T[] | undefined)[] = new Array(w * h);
    for (const it of items) {
      const i = (Math.floor(it.y / CELL) - cy0) * w + (Math.floor(it.x / CELL) - cx0);
      const cell = dense[i];
      if (cell) cell.push(it); else dense[i] = [it];
    }
    g.dense = dense;
    return g;
  }
  const cells = new Map<number, T[]>();
  for (const it of items) {
    const k = tkey(Math.floor(it.x / CELL), Math.floor(it.y / CELL));
    const cell = cells.get(k);
    if (cell) cell.push(it); else cells.set(k, [it]);
  }
  g.cells = cells;
  return g;
}

/** Appelle fn pour chaque élément vivant à moins de r de (x,y), avec la distance au carré. */
function within<T extends Mobile>(grid: Grid<T>, x: number, y: number, r: number, fn: (t: T, d2: number) => void): void {
  if (grid.n === 0) return;
  const r2 = r * r;
  let cx0 = Math.floor((x - r) / CELL), cx1 = Math.floor((x + r) / CELL);
  let cy0 = Math.floor((y - r) / CELL), cy1 = Math.floor((y + r) / CELL);
  if (cx0 < grid.cx0) cx0 = grid.cx0;
  if (cx1 > grid.cx1) cx1 = grid.cx1;
  if (cy0 < grid.cy0) cy0 = grid.cy0;
  if (cy1 > grid.cy1) cy1 = grid.cy1;
  const dense = grid.dense;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const cell = dense !== null ? dense[(cy - grid.cy0) * grid.w + (cx - grid.cx0)] : (grid.cells as Map<number, T[]>).get(tkey(cx, cy));
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const t = cell[i];
        if (t.hp <= 0) continue;
        const dx = t.x - x, dy = t.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) fn(t, d2);
      }
    }
  }
}

function nearest<T extends Mobile>(grid: Grid<T>, x: number, y: number, r: number, ok?: (t: T) => boolean): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  within(grid, x, y, r, (t, d2) => {
    if (d2 < bestD && (!ok || ok(t))) { bestD = d2; best = t; }
  });
  return best;
}

let hGrid: Grid<Human> = emptyGrid();
let cGrid: Grid<Creature> = emptyGrid();
let groundHumans: Human[] = [];
/** sim-06 : tous les humains vivants (pour les créatures qui touchent l'air). */
let allHumans: Human[] = [];

const isGround = (h: Human): boolean => !HUMANS[h.type].flying;
const isAir = (h: Human): boolean => HUMANS[h.type].flying;
/** ailes : vrai si la créature marche (les humains sans arme à distance ne touchent que celles-là). */
const onGround = (c: Creature): boolean => CREATURES[c.type].flying !== true;

/** Créatures hors de terre : une fouisseuse qui creuse n'est ni visible ni touchable (ni des tirs, ni des explosions, ni du souffle), sauf si un chien renifleur la révèle. */
function* surfaced(state: GameState): Generator<Creature> {
  for (const c of state.creatures.values()) if ((c.burrow !== true || c.revealed !== undefined) && c.perche !== true) yield c;
}

/** Vrai si la créature vole (les lance-filets la visent en priorité). */
const isWinged = (c: Creature): boolean => !onGround(c);
const isMega = (c: Creature): boolean => CREATURES[c.type].mega === true && c.hp > 0;
/** Scarabée-bombardier : cible prioritaire des tireurs antiaériens (voir ESCADRILLE). */
const isBomber = (c: Creature): boolean => CREATURES[c.type].bombardier === true && c.hp > 0;
/** vrai si un scarabée-bombardier vit ce tic (évite toute recherche inutile quand il n'y en a pas) */
let bomberAlive = false;
/**
 * Libellule irisée : facteur de priorité (plus petit = préférée) d'un humain au sol selon qu'il tire à distance et qu'il est
 * isolé (aucun autre humain au sol à moins de ESCADRILLE.harcele.groupe tuiles) ou entouré.
 */
function harcelement(g: Human): number {
  const H = ESCADRILLE.harcele;
  let autres = 0;
  within(hGrid, g.x, g.y, H.groupe, (o) => { if (o !== g && isGround(o)) autres++; });
  const tireur = HUMANS[g.type].range >= H.tireurPortee;
  if (autres === 0) return tireur ? H.isoleTireur : H.isole;
  return tireur ? H.entoureTireur : H.entoure;
}
/** Noctule : bonus de dégâts sur un humain isolé (aucun autre humain à pied à moins de NOCTULE.rayonIsole) et hors de toute lumière. */
function bonusIsoleOmbre(g: Human, lum: Lumiere[] | null): number {
  let autres = 0;
  within(hGrid, g.x, g.y, NOCTULE.rayonIsole, (o) => { if (o !== g && isGround(o)) autres++; });
  return bonusNoctule(autres === 0, lum !== null && lum.length > 0 && lumiereSur(lum, g.x, g.y) !== null);
}
/** Noctule : bonus de dégâts sur un humain dans le rayon d'un fanal allumé (attiré hors de sa lumière, il est une proie facile). */
function bonusFanal(g: Human): number {
  return fanauxTic.length > 0 && fanalProche(fanauxTic, g.x, g.y) !== null ? FANAL.noctule : 1;
}
/** Libellule irisée : marque les humains proches pour quelques secondes (toute la meute leur fait plus de dégâts). */
function marquer(c: Creature): void {
  const M = ESCADRILLE.marque;
  within(hGrid, c.x, c.y, M.rayon, (h) => { h.mark = M.ticks; });
}

/**
 * Chiens renifleurs : toutes les RIPOSTE.revealEvery tics, une fouisseuse sous terre à moins de `reveal` tuiles
 * d'un chien est révélée pour RIPOSTE.revealTicks tics (elle redevient visible et touchable). Le compte à rebours
 * de chaque révélation descend à chaque tic.
 */
function revealBurrowers(state: GameState): void {
  for (const c of state.creatures.values()) if (c.revealed !== undefined && --c.revealed <= 0) delete c.revealed;
  if (state.tick % RIPOSTE.revealEvery !== 0) return;
  let dogs: Human[] | null = null;
  for (const h of state.humans.values()) {
    if (h.hp <= 0 || HUMANS[h.type].role !== 'renifleur') continue;
    (dogs ??= []).push(h);
  }
  if (dogs === null) return;
  for (const c of state.creatures.values()) {
    if (c.burrow !== true || c.hp <= 0 || CREATURES[c.type].kraken === true) continue; // le Kraken, sous l'eau, n'est pas flairé
    for (const h of dogs) {
      const r = HUMANS[h.type].reveal ?? 0;
      const dx = h.x - c.x, dy = h.y - c.y;
      if (dx * dx + dy * dy <= r * r) { c.revealed = RIPOSTE.revealTicks; break; }
    }
  }
}

function fx(state: GameState, kind: Fx['kind'], x1: number, y1: number, x2: number, y2: number, ttl: number, humain: boolean, id?: string): void {
  // id : type de l'émetteur ou du mort, pour le seul affichage (traces de bataille) ; jamais lu par la simulation
  if (id === undefined) state.fx.push({ kind, x1, y1, x2, y2, ttl, humain });
  else state.fx.push({ kind, x1, y1, x2, y2, ttl, humain, id });
}

/** Parcours des grilles du tic, fournis au lance-flammes (voir lanceFlammes.ts). */
const voisinsCreatures: Visiteur<Creature> = (x, y, r, fn) => within(cGrid, x, y, r, fn);
const voisinsHumains: Visiteur<Human> = (x, y, r, fn) => within(hGrid, x, y, r, fn);

/** Écarte légèrement une unité de celle qui occupe déjà sa demi-tuile. */
function separate(occ: Map<number, Mobile>, u: Mobile, id: number, state: GameState, ground: boolean): void {
  const k = tkey(Math.floor(u.x * 2), Math.floor(u.y * 2));
  const o = occ.get(k);
  if (!o) { occ.set(k, u); return; }
  let dx = u.x - o.x, dy = u.y - o.y;
  let d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-4) { const a = id * GOLDEN; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
  const nx = u.x + (dx / d) * PUSH, ny = u.y + (dy / d) * PUSH;
  if (ground && (blockerAt(state, nx, ny, u.x, u.y) !== 0 || !solid(state, nx, ny))) return;
  u.x = nx; u.y = ny;
}

/** Id de la paroi qui empêche d'entrer sur la tuile de (nx,ny) depuis (x,y), ou 0. */
function blockerAt(state: GameState, nx: number, ny: number, x: number, y: number): number {
  const tx = Math.floor(nx), ty = Math.floor(ny);
  if (tx === Math.floor(x) && ty === Math.floor(y)) return 0;
  const id = state.organAt.get(tkey(tx, ty));
  if (!id) return 0;
  const o = state.organs.get(id);
  return o && ORGANS[o.type].blocks ? id : 0;
}

// ---------------------------------------------------------------- ADN : tir perforant et éclats (rangs 3 et 5)
/** Candidats d'un tir perforant ou d'un arc : humain et clé de tri (distance le long du tir, ou au carré de la victime), tri stable par id. */
const candidats: { h: Human; k: number }[] = [];
let nCandidats = 0;
function candidat(h: Human, k: number): void {
  if (nCandidats < candidats.length) { candidats[nCandidats].h = h; candidats[nCandidats].k = k; } else candidats.push({ h, k });
  nCandidats++;
}
/** Tri par insertion (listes de quelques unités), clé puis id : ordre indépendant de l'ordre des cases de la grille. */
function trierCandidats(): void {
  for (let i = 1; i < nCandidats; i++) {
    const c = candidats[i];
    let j = i - 1;
    while (j >= 0 && (candidats[j].k > c.k || (candidats[j].k === c.k && candidats[j].h.id > c.h.id))) { candidats[j + 1] = candidats[j]; j--; }
    candidats[j + 1] = c;
  }
}
/**
 * Tir perforant : depuis (ox, oy), le dard traverse la cible `t` puis les humains alignés derrière (couloir de ADN.perceLargeur,
 * ADN.perceAuDela tuiles au-delà de la cible), jusqu'à `adn.perce` humains au total, les suivants à `adn.percePart` des dégâts.
 * Le trait affiché (fx tir « perce ») va jusqu'au dernier touché.
 */
function perforer(state: GameState, ox: number, oy: number, t: Human, dmg: number, adn: AdnEffet, ok: (h: Human) => boolean): void {
  const dx = t.x - ox, dy = t.y - oy, dT = Math.sqrt(dx * dx + dy * dy);
  if (dT < 1e-6) return;
  const ux = dx / dT, uy = dy / dT, lim = dT + ADN.perceAuDela, demi2 = ADN.perceLargeur * ADN.perceLargeur;
  nCandidats = 0;
  within(hGrid, t.x, t.y, ADN.perceAuDela + ADN.perceLargeur, (h) => {
    if (h === t || !ok(h)) return;
    const hx = h.x - ox, hy = h.y - oy, along = hx * ux + hy * uy;
    if (along <= 0 || along > lim) return;
    const perp = hx * uy - hy * ux;
    if (perp * perp > demi2) return;
    candidat(h, along);
  });
  if (nCandidats === 0) return;
  trierCandidats();
  const m = Math.min(nCandidats, adn.perce - 1);
  for (let i = 0; i < m; i++) candidats[i].h.hp -= dmg * adn.percePart;
  const last = candidats[m - 1].h;
  fx(state, 'tir', ox, oy, last.x + ux * 0.6, last.y + uy * 0.6, 8, false, 'perce');
}
/**
 * Éclats autour de la victime `t` (fouet en arc, grappe du ciel) : les `adn.arc - 1` humains les plus proches (à moins de ADN.arcRayon)
 * prennent `adn.arcPart` des dégâts. `morsure` : arc de fouet sur chaque éclat, sinon un trait de tir de la victime à l'éclat.
 */
function eclater(state: GameState, t: Human, dmg: number, adn: AdnEffet, ok: (h: Human) => boolean, morsure: boolean): void {
  nCandidats = 0;
  within(hGrid, t.x, t.y, ADN.arcRayon, (h, d2) => { if (h !== t && ok(h)) candidat(h, d2); });
  if (nCandidats === 0) return;
  trierCandidats();
  const m = Math.min(nCandidats, adn.arc - 1);
  for (let i = 0; i < m; i++) {
    const v = candidats[i].h;
    v.hp -= dmg * adn.arcPart;
    if (morsure) fx(state, 'morsure', t.x, t.y, v.x, v.y, 6, false);
    else fx(state, 'tir', t.x, t.y, v.x, v.y, 5, false, 'grappe');
  }
}

// ---------------------------------------------------------------- organes de défense
function tickDefense(state: GameState): void {
  const mult = state.evo.mods.organDamage;
  const reach = state.evo.mods.organRange * weatherMult(state, 'range'); // sim-08 : tempête de poussière
  const fireRate = state.evo.mods.fireRate ?? 1; // sim-03 : Citadelle
  // le cerveau-mère fouette lui-même ce qui s'approche (hors état de vol)
  const b = state.brain;
  if ((b.lash ?? 0) > 0) b.lash = (b.lash ?? 0) - 1;
  else {
    const size = BRAIN.sizes[state.evo.stage] ?? BRAIN.sizes[1];
    const t = nearest(hGrid, b.x + 0.5, b.y + 0.5, size.lash, isGround);
    if (t) {
      const adn = adnFouetCerveau(state.evo.mods); // ADN : famille des Fouets
      const dl = BRAIN.lash.damage * mult * state.evo.mods.lash * (1 + adn.degats);
      t.hp -= dl;
      fx(state, 'morsure', b.x + 0.5, b.y + 0.5, t.x, t.y, 6, false);
      if (adn.arc > 1) eclater(state, t, dl, adn, isGround, true); // ADN : fouet en arc
      b.lash = reload(0, BRAIN.lash.cooldown, 1 + adn.cadence);
    } else b.lash = 4;
  }
  for (const o of state.organs.values()) {
    const def = ORGANS[o.type];
    if (def.siege) {
      // sim-07 : bombarde, seulement contre les structures humaines
      if (!o.connected || o.building !== 0) continue;
      if (o.cooldown > 0) { o.cooldown--; continue; }
      if (def.ammo && !canAfford(state, def.ammo)) { o.cooldown = SIEGE_IDLE; continue; }
      const ox = o.x + 0.5, oy = o.y + 0.5;
      const adn = adnEffet(state.evo.mods, o.type); // ADN : famille des Acides
      const post = postInRange(state, ox, oy, ((def.range ?? 0) + adn.portee) * reach);
      if (post === null) { o.cooldown = SIEGE_IDLE; continue; } // rien à portée : elle se rendort
      if (def.ammo) pay(state, def.ammo);
      post.hp -= (def.damage ?? 0) * mult * (1 + adn.degats) * arbreSiege(state); // Arbre-monde : conquête accélérée
      fx(state, 'acide', ox, oy, post.x + 0.5, post.y + 0.5, SIEGE_FX, false);
      o.cooldown = reload(0, def.cooldown ?? 30, 1 + adn.cadence);
      continue;
    }
    if (def.lanceciel) {
      // lance-ciel : grappes d'épines contre les seuls volants (voir lanceCiel.ts)
      const adn = adnEffet(state.evo.mods, o.type); // ADN : Dards du ciel (la portée en tuiles se ramène à un facteur)
      tickLanceCiel(state, o, allHumans, mult * (1 + adn.degats), reach * (1 + adn.portee / (def.range || 1)), fireRate * (1 + adn.cadence), reload);
      continue;
    }
    if (def.lash) {
      // fouet automatique, sans munition : un nodule défend son propre secteur
      if (!o.connected || o.building !== 0) continue;
      if (o.cooldown > 0) { o.cooldown--; continue; }
      const t = nearest(hGrid, o.x + 0.5, o.y + 0.5, sectorRadius(state, o.type), isGround);
      if (!t) { o.cooldown = 4; continue; }
      const adn = adnEffet(state.evo.mods, o.type); // ADN : famille des Fouets
      const dl = def.lash.damage * mult * state.evo.mods.lash * (1 + adn.degats);
      t.hp -= dl;
      fx(state, 'morsure', o.x + 0.5, o.y + 0.5, t.x, t.y, 6, false);
      if (adn.arc > 1) eclater(state, t, dl, adn, isGround, true); // ADN : fouet en arc
      o.cooldown = reload(0, def.lash.cooldown, 1 + adn.cadence);
      continue;
    }
    if (!def.range || !def.damage) continue;
    if (!o.connected || o.building !== 0) continue;
    if (o.cooldown > 0) { o.cooldown--; continue; }
    if (def.ammo && !canAfford(state, def.ammo)) continue;
    const ox = o.x + 0.5, oy = o.y + 0.5;
    const hitG = !!def.hitsGround, hitA = !!def.hitsAir;
    const adn = adnEffet(state.evo.mods, o.type); // ADN : seulement les organes de la famille (Dards, Dards du ciel, Acides)
    const portee = (def.range + adn.portee) * reach, rate = adn.cadence > 0 ? fireRate * (1 + adn.cadence) : fireRate;
    const t = nearest(hGrid, ox, oy, portee, hitG && hitA ? undefined : hitG ? isGround : isAir);
    if (!t) {
      // rien de vivant en vue : une structure ennemie à portée, peut-être
      const post = hitG ? postInRange(state, ox, oy, portee) : null;
      if (post === null) { o.cooldown = 3; continue; } // on ne cherche pas à chaque tic
      if (def.ammo) pay(state, def.ammo);
      post.hp -= def.damage * mult * (1 + adn.degats);
      fx(state, def.splash ? 'acide' : 'tir', ox, oy, post.x + 0.5, post.y + 0.5, 6, false);
      o.cooldown = reload(o.cooldown, def.cooldown ?? 30, rate);
      continue;
    }
    if (def.ammo) pay(state, def.ammo);
    const dmg = def.damage * mult * (1 + adn.degats);
    if (def.splash) {
      // ADN : la zone d'acide s'élargit (rayon x (1 + zone)) ; le rendu lit le facteur dans l'id du fx
      within(hGrid, t.x, t.y, def.splash * (1 + adn.zone), (h) => { if (isGround(h)) h.hp -= dmg; });
      if (isAir(t)) t.hp -= dmg;
      if (adn.zone > 0) fx(state, 'acide', ox, oy, t.x, t.y, 10, false, 'zone' + (1 + adn.zone).toFixed(1));
      else fx(state, 'acide', ox, oy, t.x, t.y, 10, false);
    } else {
      t.hp -= dmg;
      fx(state, 'tir', ox, oy, t.x, t.y, 6, false);
      // ADN : tir perforant des Dards, grappe des Dards du ciel (les lance-ciel ont leur propre impact en grappe)
      if (adn.perce > 1) perforer(state, ox, oy, t, dmg, adn, hitG ? isGround : isAir);
      else if (adn.arc > 1) eclater(state, t, dmg, adn, hitG ? isGround : isAir, false);
    }
    o.cooldown = reload(o.cooldown, def.cooldown ?? 30, rate);
  }
}

/**
 * sim-03 : rechargement après un tir. Cadence normale (rate 1) : `cd` tics comme avant.
 * Plus rapide : la période (cd + 1 tics) est divisée par rate, en gardant la fraction de tic
 * en retard (left, négatif ou nul) pour que la cadence moyenne soit exacte.
 */
function reload(left: number, cd: number, rate: number): number {
  if (rate === 1) return cd;
  return (cd + 1) / rate - 1 + Math.min(0, left);
}

/** Structure ennemie attaquable (pas sous bouclier) la plus proche dans le rayon, ou null. */
function postInRange(state: GameState, x: number, y: number, r: number): Outpost | null {
  let best = r * r, found: Outpost | null = null;
  for (const p of state.outposts.values()) {
    if (p.hp <= 0 || p.shielded) continue;
    const dx = p.x + 0.5 - x, dy = p.y + 0.5 - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) { best = d2; found = p; }
  }
  return found;
}

/**
 * Mémoire de siège : ne vit que le temps d'un appel à tickCombat (remise à zéro au début et à la fin),
 * donc jamais entre deux tics : une commande du joueur, un rechargement ou un essaimage ne la voient pas.
 * Elle ne peut ainsi pas différencier une partie continue d'une partie rechargée.
 */
let siegeMemo: number[] | null = null;
let inCombatTick = false;

/** Oublie les caches de combat (essaimage : l'état est réinitialisé en place). */
export function forgetCombat(_state: GameState): void {
  siegeMemo = null; inCombatTick = false;
}

/**
 * Bastions (et forteresse ouverte) à portée raisonnable du réseau : à moins de
 * CONQUEST.siegeRange d'un segment relié ou d'une couveuse. Les créatures n'iront pas plus loin.
 */
export function siegeTargets(state: GameState): number[] {
  if (siegeMemo !== null) return siegeMemo;
  const ids: number[] = [];
  const r2 = CONQUEST.siegeRange * CONQUEST.siegeRange;
  for (const p of state.outposts.values()) {
    if (p.hp <= 0 || p.shielded || p.kind === undefined || p.kind === 'avant-poste') continue;
    let near = false;
    for (const s of state.segments.values()) {
      if (!s.connected) continue;
      const dx = s.x - p.x, dy = s.y - p.y;
      if (dx * dx + dy * dy < r2) { near = true; break; }
    }
    if (!near) {
      for (const o of state.organs.values()) {
        if (ORGANS[o.type].spawn === undefined) continue;
        const dx = o.x - p.x, dy = o.y - p.y;
        if (dx * dx + dy * dy < r2) { near = true; break; }
      }
    }
    if (near) ids.push(p.id);
  }
  if (inCombatTick) siegeMemo = ids;
  return ids;
}

// ---------------------------------------------------------------- créatures
let musterX = 0, musterY = 0;
/**
 * Point de rassemblement d'une créature désœuvrée près d'une cible de siège (à moins de
 * CONQUEST.assaultRange) : juste hors du rayon de sortie de sa garnison, de son côté. Les créatures
 * écloses au camp de siège y restent et forment la meute, au lieu de repartir au cerveau.
 * Renvoie null s'il n'y a pas de siège à portée (musterX, musterY sinon).
 */
function musterPoint(state: GameState, c: Creature): Outpost | null {
  const siege = siegeTargets(state);
  let best: Outpost | null = null, bd = CONQUEST.assaultRange * CONQUEST.assaultRange;
  for (let i = 0; i < siege.length; i++) {
    const p = state.outposts.get(siege[i]);
    if (p === undefined || p.hp <= 0 || p.shielded) continue;
    const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = p; }
  }
  if (best === null) return null;
  // le côté du réseau : la direction du cerveau depuis la cible
  const px = best.x + 0.5, py = best.y + 0.5;
  let ux = state.brain.x + 0.5 - px, uy = state.brain.y + 0.5 - py;
  const dc = Math.hypot(c.x - px, c.y - py);
  // ...ou celle de la créature, si elle est déjà de l'autre côté
  if (dc > 1e-3) { ux = c.x - px; uy = c.y - py; }
  const n = Math.hypot(ux, uy) || 1;
  const d = (best.kind === 'forteresse' ? CONQUEST.fortress.garrisonRange : CONQUEST.bastion.garrisonRange) + CONQUEST.musterMargin;
  musterX = px + (ux / n) * d; musterY = py + (uy / n) * d;
  return best;
}

// ---------------------------------------------------------------- rôles et postures (sim-06)
/** Facteur de priorité du veilleur pour un humain (plus petit = préféré), voir CREATURE_RULES.priority. */
function hunterFactor(h: Human): number {
  if (h.loot !== undefined || h.type === 'camion') return CREATURE_RULES.convoy;
  return HUNT_PRIORITY[h.type] ?? 1;
}
/** Priorités du veilleur, filtrées par les types d'humains connus. */
const HUNT_PRIORITY: Partial<Record<HumanId, number>> = {};
for (const k in CREATURE_RULES.priority) if (HUMANS[k as HumanId] !== undefined) HUNT_PRIORITY[k as HumanId] = CREATURE_RULES.priority[k as HumanId];

/** Vrai si (x,y) est à plus de CREATURE_RULES.leash tuiles du tapis vivant (sondage en 8 directions, à bas coût). */
function farFromNet(state: GameState, x: number, y: number): boolean {
  const tapis = state.tapis;
  const fx0 = Math.floor(x), fy0 = Math.floor(y);
  if (tapis.has(tkey(fx0, fy0))) return false;
  const L = CREATURE_RULES.leash, S = CREATURE_RULES.leashStep;
  for (let r = S; r <= L; r += S) {
    const d = Math.round(r * 0.7);
    if (tapis.has(tkey(fx0 + r, fy0)) || tapis.has(tkey(fx0 - r, fy0)) || tapis.has(tkey(fx0, fy0 + r)) || tapis.has(tkey(fx0, fy0 - r))
      || tapis.has(tkey(fx0 + d, fy0 + d)) || tapis.has(tkey(fx0 - d, fy0 + d)) || tapis.has(tkey(fx0 + d, fy0 - d)) || tapis.has(tkey(fx0 - d, fy0 - d))) return false;
  }
  return true;
}

/** Cible de conquête assiégeable la plus proche de la créature (à moins de CONQUEST.assaultRange), ou undefined ; sdist2 : sa distance au carré. */
let sdist2 = 0;
function nearestSiege(state: GameState, c: Creature): Outpost | undefined {
  const siege = siegeTargets(state);
  let sp: Outpost | undefined;
  let sd = CONQUEST.assaultRange * CONQUEST.assaultRange;
  for (let i = 0; i < siege.length; i++) {
    const p = state.outposts.get(siege[i]);
    if (p === undefined || p.hp <= 0 || p.shielded) continue;
    const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < sd) { sd = d2; sp = p; }
  }
  sdist2 = sd;
  return sp;
}

/** Vrai si la créature charge une cible de conquête (bastion, forteresse) : elle ne se replie plus. */
function charging(state: GameState, c: Creature): boolean {
  if (!c.target) return false;
  const p = state.outposts.get(c.target);
  return p !== undefined && p.kind !== undefined && p.kind !== 'avant-poste';
}

/** Bombe vivante : explosion de zone (pleins dégâts au centre, la moitié au bord) sur les humains au sol et les avant-postes ; la bombe disparaît. */
function detonate(state: GameState, c: Creature, mult: number): void {
  const def = CREATURES[c.type];
  const K = def.kamikaze as NonNullable<typeof def.kamikaze>;
  const dmg = K.damage * mult;
  within(hGrid, c.x, c.y, K.radius, (h, d2) => { if (isGround(h)) h.hp -= dmg * (1 - 0.5 * Math.sqrt(d2) / K.radius); });
  const reach = K.radius + OUTPOST_RADIUS;
  for (const p of state.outposts.values()) {
    if (p.hp <= 0 || p.shielded) continue;
    const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
    if (dx * dx + dy * dy <= reach * reach) p.hp -= dmg * (def.vsPost ?? 1);
  }
  c.hp = 0;
  state.creatures.delete(c.id);
  fx(state, 'mort', c.x, c.y, c.x, c.y, 12, false, c.type);
  state.events.push({ type: 'bombe', x: c.x, y: c.y, r: K.radius });
}

/** Instinct de meute : au plus ce nombre d'autres créatures comptent, dans ce rayon (tuiles) autour de l'attaquante. */
const PACK_MAX = 6, PACK_RADIUS = 3;
/** Reine-mère : tics pendant lesquels un oeuf pondu reste visible. */
const EGG_TTL = 2 * TPS;
/** Multiplicateur de dégâts de l'Instinct de meute : `bonus` par autre créature qui vise la même cible, tout près. */
function packMult(c: Creature, bonus: number): number {
  if (!(bonus > 0) || c.target === 0) return 1;
  let n = 0;
  within(cGrid, c.x, c.y, PACK_RADIUS, (o) => { if (o !== c && o.target === c.target && n < PACK_MAX) n++; });
  return 1 + bonus * n;
}

/** Reine-mère : pond un rampant à ses pieds à intervalle régulier, tant que sa couvée vivante n'atteint pas le plafond. */
function layEgg(state: GameState, c: Creature, lays: { type: CreatureId; every: number; cap: number }): void {
  if (c.lay === undefined) c.lay = lays.every;
  if (c.lay > 0) c.lay--;
  if (c.lay > 0) return;
  let n = 0;
  for (const o of state.creatures.values()) if (o.mother === c.id) n++;
  if (n >= lays.cap) return; // plafond atteint : elle reste prête et pond dès qu'une place se libère
  const a = rand(state) * Math.PI * 2, r = 0.8 + rand(state) * 0.8;
  const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
  const egg = spawnCreature(state, lays.type, x, y);
  egg.mother = c.id;
  c.lay = lays.every;
  // l'oeuf reste visible un instant, le rampant en sort aussitôt ; un volant largué n'a pas d'oeuf : un petit éclat de nuée
  if (CREATURES[lays.type].flying) state.events.push({ type: 'nuee', x, y, n: 1 });
  else fx(state, 'oeuf', x, y, x, y, EGG_TTL, false);
}

/** Serpent céleste : dégâts d'un tic, par anneau et par seconde, aux humains sous le corps (les volants aussi) et aux avant-postes. */
let serpDps = 0;
const serpHumain = (o: Human): void => { o.hp -= serpDps; };
function serpentFrappe(state: GameState, c: Creature, sp: NonNullable<Creature['sp']>, mult: number, siegeMult: number): void {
  const n = serpentAnneaux(c.hp / c.maxHp);
  const R = SERPENT.rayon;
  const par = (CREATURES.serpent.damage * mult) / TPS;
  const vp = par * (CREATURES.serpent.vsPost ?? 1) * siegeMult;
  const near = 30;
  for (let k = 0; k <= n; k++) {
    const x = k === 0 ? c.x : sp.ring[2 * (k - 1)], y = k === 0 ? c.y : sp.ring[2 * (k - 1) + 1];
    serpDps = par;
    within(hGrid, x, y, R, serpHumain);
    for (const p of state.outposts.values()) {
      if (p.hp <= 0 || p.shielded) continue;
      const dx = p.x + 0.5 - x, dy = p.y + 0.5 - y;
      if (dx > near || dx < -near || dy > near || dy < -near) continue;
      const r = R + (p.kind === 'forteresse' ? 2.2 : p.kind === 'bastion' ? 1.4 : OUTPOST_RADIUS);
      if (dx * dx + dy * dy <= r * r) p.hp -= vp;
    }
  }
}

function tickCreatures(state: GameState): void {
  const mult = state.evo.mods.creatureDamage + state.evo.mods.venom;
  const wings = state.evo.mods.wingSpeed, pack = state.evo.mods.packBonus;
  const siegeMult = arbreSiege(state); // Arbre-monde : conquête accélérée
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const rx = bx + Math.cos(state.waves.dir) * RALLY_DIST, ry = by + Math.sin(state.waves.dir) * RALLY_DIST;
  const occ = new Map<number, Mobile>();
  const R = CREATURE_RULES;
  // drapeau de ralliement (centre de sa tuile) : suivi par les créatures en Chasse et en Assaut
  const general = state.ralliement;
  const poursuite2 = RAYON_POURSUITE * RAYON_POURSUITE, contact2 = RAYON_CONTACT * RAYON_CONTACT;
  const vaseCreatures = biomeRules(state).vase === true; // marais toxique
  // noctules : lumières humaines de la nuit, rassemblées au premier besoin (rien tant qu'aucune noctule ne chasse)
  let lum: Lumiere[] | null = null;
  // brouilleurs vivants : leur zone coupe drapeaux et postures (liste vide hors des planètes où ils viennent)
  const brouilleurs = zonesBrouillage(allHumans);
  // sim-06 : alarme encore fraîche (escorte)
  const al = state.alarm;
  const alarm = al !== undefined && state.tick >= al.tick && state.tick - al.tick < R.alarmTicks ? al : undefined;
  for (const c of state.creatures.values()) {
    if (c.hp <= 0) continue;
    const def = CREATURES[c.type];
    if (c.cooldown > 0) c.cooldown--;
    // spore de l'Arbre-monde : elle s'éteint d'elle-même au bout de sa durée de vie
    if (c.ttl !== undefined && --c.ttl <= 0) { c.hp = 0; continue; }
    // Ailes puissantes : les volants vont plus vite
    let spd = def.flying ? def.speed * (1 + wings) : def.speed;
    // harpon : la méga touchée avance moitié moins vite tant que le câble tient
    if (c.harpon !== undefined) {
      if (--c.harpon <= 0) delete c.harpon;
      else spd *= 1 - (HUMANS.chasseur.harpon?.slow ?? 0.5);
    }
    // marais toxique : la vase freine un peu les créatures au sol
    if (vaseCreatures && !def.flying && vaseAt(state.seed, state.planet, Math.floor(c.x), Math.floor(c.y))) spd *= TOXIQUE.vase.creature;
    // Kraken des lacs : il nage et saisit sans passer par la chasse, le repli ni les postures de marche (voir kraken.ts)
    if (def.kraken === true) {
      krakenTic(state, c, allHumans, state.organs.get(c.home ?? 0)?.posture ?? 'chasse', mult, siegeMult, spd);
      continue;
    }
    // Reine des tempêtes : sa tempête la suit partout, même en repli (éclairs, vent, Cyclone en cours ; voir tempete.ts)
    if (def.tempete === true) tempeteTic(state, c, allHumans, mult, siegeMult);
    // Nuée-mère : cycle croisière / largage, dégâts modulés selon la phase (voir nueemere.ts)
    if (def.nueemere === true) nueeMereTic(state, c, allHumans);
    if (def.lays !== undefined) layEgg(state, c, def.lays);
    if (def.scout === true && (state.tick + c.id) % ESCADRILLE.marque.tous === 0) marquer(c);
    // filet : clouée au sol, la créature ne bouge ni ne tire
    if (c.net !== undefined) {
      if (--c.net <= 0) delete c.net;
      else { separate(occ, c, c.id, state, false); continue; }
    }
    // Méduse céleste : elle dérive, soigne et paralyse sans passer par la chasse, le repli ni les postures (voir meduseCeleste.ts)
    if (def.celeste === true) { meduseCelesteTic(state, c, allHumans, spd, TPS); continue; }
    // Noctule : le jour elle rentre dormir au perchoir (à l'abri, inactive) ; la nuit, un projecteur ou un phare l'éblouit et la fait fuir
    if (def.noctule === true) {
      if (noctuleJour(state, c, spd)) { if (c.perche !== true) separate(occ, c, c.id, state, false); continue; }
      lum ??= lumieres(state, allHumans);
      if (noctuleEblouie(state, c, lum, spd)) { separate(occ, c, c.id, state, false); continue; }
    }
    // sim-06 : la posture se lit sur le foyer (absent ou disparu : 'chasse')
    const home = c.home !== undefined ? state.organs.get(c.home) : undefined;
    // brouillage de phéromones : dans la zone d'un brouilleur, ni posture ni drapeau, la Chasse simple
    const brouillee = brouilleurs.length > 0 && estBrouille(brouilleurs, c.x, c.y);
    const posture: PostureId = brouillee ? 'chasse' : home?.posture ?? 'chasse';
    const a = c.id * GOLDEN;

    // sim-06 : repli vers le foyer sous 30 % de vie (sauf en pleine charge de siège), retour au combat à 80 %
    if (c.retreat && home === undefined) c.retreat = undefined;
    // (en assaut, ou près d'une cible de conquête assiégée, elle ne recule pas : la meute frappe ensemble)
    if (home !== undefined && c.type !== 'colosse' && def.serpent !== true && def.swarm === undefined && def.kamikaze === undefined && (c.retreat === true || (c.hp < c.maxHp * R.retreat.below && posture !== 'siege'
      && !charging(state, c) && nearestSiege(state, c) === undefined))) {
      c.retreat = true;
      c.target = 0;
      if (def.burrower) { if (c.burrow !== true) c.ambush = true; c.burrow = true; } // elle rentre sous terre
      const hx = home.x + 0.5 + Math.cos(a) * 1.2, hy = home.y + 0.5 + Math.sin(a) * 1.2;
      const dx = hx - c.x, dy = hy - c.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.3) {
        const step = Math.min(spd / TPS, d);
        c.x += (dx / d) * step; c.y += (dy / d) * step;
      }
      if (Math.hypot(home.x + 0.5 - c.x, home.y + 0.5 - c.y) <= R.retreat.homeDist) {
        c.hp = Math.min(c.maxHp, c.hp + (c.maxHp * R.retreat.healPerSec) / TPS);
        if (c.hp >= c.maxHp * R.retreat.above) c.retreat = undefined;
      }
      separate(occ, c, c.id, state, false);
      continue;
    }

    // suit le drapeau : Chasse ou Assaut (le repli est déjà passé), hors spores de l'Arbre-monde
    // un drapeau propre à la couveuse mère passe avant le drapeau général
    const flag = brouillee ? undefined : drapeauPropre(home) ?? general;
    const rlx = flag !== undefined ? flag.x + 0.5 : 0, rly = flag !== undefined ? flag.y + 0.5 : 0;
    const ralliee = flag !== undefined && (posture === 'chasse' || posture === 'siege') && c.ttl === undefined && def.hunter !== true;
    let h: Human | undefined = c.target ? state.humans.get(c.target) : undefined;
    if (h && (h.hp <= 0 || (!def.hitsAir && !isGround(h)))) h = undefined;
    let op: Outpost | undefined = !h && c.target ? state.outposts.get(c.target) : undefined;
    if (op && (op.hp <= 0 || op.shielded)) op = undefined;

    // (une créature sans cible attend son tour de recherche : pas de revue de tous les humains à chaque tic)
    if ((c.target !== 0 && !h && !op) || (state.tick + c.id) % CREATURE_RETARGET === 0) {
      const was = c.target;
      h = undefined; op = undefined;
      // assaut : une cible de siège à portée, on ignore les humains au loin ; sinon comme la chasse
      const siegeFirst = posture === 'siege' && !def.hunter ? nearestSiege(state, c) : undefined;
      const mode: PostureId = posture === 'siege' && siegeFirst === undefined ? 'chasse' : posture;
      const guard = mode === 'garde' && home !== undefined;
      const hx = guard ? home.x + 0.5 : c.x, hy = guard ? home.y + 0.5 : c.y;
      const radius = (guard ? R.guardRadius : mode === 'siege' ? Math.min(def.aggro, R.siegeIgnore) : def.aggro) * weatherMult(state, 'aggro'); // sim-08 : blizzard
      const r2 = radius * radius;
      const leash = mode === 'chasse' || mode === 'escorte';
      const list = def.hitsAir ? allHumans : groundHumans;
      let best = Infinity;
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (g.hp <= 0) continue;
        let dx = g.x - hx, dy = g.y - hy;
        let d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        if (guard) { dx = g.x - c.x; dy = g.y - c.y; d2 = dx * dx + dy * dy; }
        if (def.noctule === true && lum !== null && lum.length > 0 && lumiereSur(lum, g.x, g.y) !== null) continue; // elle évite les humains sous un projecteur ou des phares
        // drapeau : une proie loin du drapeau et pas au contact ne détourne pas la créature (pas de poursuite à travers la carte)
        if (ralliee && d2 > contact2 && (g.x - rlx) * (g.x - rlx) + (g.y - rly) * (g.y - rly) > poursuite2) continue;
        let score = def.hunter ? d2 * hunterFactor(g) : d2;
        const grp = def.kamikaze !== undefined ? def.kamikaze.radius : def.bombardier === true ? ESCADRILLE.bombe.rayon : undefined;
        if (grp !== undefined) {
          // bombe vivante, scarabée-bombardier : le groupe le plus dense, même un peu plus loin (distance divisée par le carré du nombre de fantassins du groupe)
          let n = 0;
          within(hGrid, g.x, g.y, grp, (o) => { if (isGround(o)) n++; });
          score = d2 / (n * n);
        } else if (def.scout === true) {
          // libellule irisée : les tireurs isolés d'abord (le filtre évite le décompte des voisins pour les humains trop loin)
          if (d2 * ESCADRILLE.harcele.isoleTireur >= best) continue;
          score = d2 * harcelement(g);
        }
        if (score >= best) continue;
        // chasse : on ne poursuit pas un humain loin du réseau (sous les canons d'un bastion) ;
        // le sondage est gardé sur l'humain (Human.far) et rafraîchi par tickHumans, étalé selon l'id
        // (un convoi de ravitaillement est poursuivi où qu'il roule : c'est une occasion de butin)
        if (leash && g.conv === undefined && (g.far ?? (g.far = farFromNet(state, g.x, g.y)))) continue;
        best = score; h = g;
      }
      // drapeau de ralliement : sans ennemi à portée, on frappe ce qui est dans son rayon (humains, puis avant-postes, bastions, forteresses)
      if (!h && flag !== undefined && ralliee) {
        const rr2 = RAYON_RALLIEMENT * RAYON_RALLIEMENT;
        let bd = Infinity;
        for (let i = 0; i < list.length; i++) {
          const g = list[i];
          if (g.hp <= 0) continue;
          const ex = g.x - rlx, ey = g.y - rly;
          if (ex * ex + ey * ey > rr2) continue;
          if (def.noctule === true && lum !== null && lum.length > 0 && lumiereSur(lum, g.x, g.y) !== null) continue;
          const d2 = (g.x - c.x) * (g.x - c.x) + (g.y - c.y) * (g.y - c.y);
          if (d2 < bd) { bd = d2; h = g; }
        }
        if (!h) {
          for (const p of state.outposts.values()) {
            if (p.hp <= 0 || p.shielded) continue;
            const ex = p.x + 0.5 - rlx, ey = p.y + 0.5 - rly;
            const pr = RAYON_RALLIEMENT + rayonOutpostRalliement(p);
            if (ex * ex + ey * ey > pr * pr) continue;
            const d2 = (p.x + 0.5 - c.x) * (p.x + 0.5 - c.x) + (p.y + 0.5 - c.y) * (p.y + 0.5 - c.y);
            if (d2 < bd) { bd = d2; op = p; }
          }
        }
      }
      if (!h && !op && (mode === 'chasse' || mode === 'siege')) {
        // un petit avant-poste pas trop loin, ou une cible de conquête que le réseau assiège
        let bo = OUTPOST_SEEK * OUTPOST_SEEK;
        if (mode === 'chasse') {
          for (const p of state.outposts.values()) {
            if (p.hp <= 0 || (p.kind !== undefined && p.kind !== 'avant-poste')) continue;
            const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
            const d2 = dx * dx + dy * dy;
            if (ralliee && d2 > contact2 && (p.x + 0.5 - rlx) * (p.x + 0.5 - rlx) + (p.y + 0.5 - rly) * (p.y + 0.5 - rly) > poursuite2) continue;
            if (d2 < bo) { bo = d2; op = p; }
          }
        }
        // assaut d'une cible de conquête : seulement de près, et en meute (une créature seule attend les autres)
        // (le veilleur ne va pas aux sièges)
        const sp = def.hunter ? undefined : siegeFirst ?? nearestSiege(state, c);
        const sd = sdist2;
        const spLoin = sp !== undefined && ralliee && sd > contact2 && (sp.x + 0.5 - rlx) * (sp.x + 0.5 - rlx) + (sp.y + 0.5 - rly) * (sp.y + 0.5 - rly) > poursuite2;
        if (sp !== undefined && !spLoin && (!op || sd < bo)) {
          let ready = was === sp.id || def.mega === true || def.bombardier === true; // déjà lancée : elle va au bout ; une méga ou un bombardier n'attend pas la meute
          if (!ready) {
            let pack = 0;
            within(cGrid, c.x, c.y, CONQUEST.packRadius, () => { pack++; });
            ready = pack >= (sp.kind === 'forteresse' ? CONQUEST.fortressPack : CONQUEST.pack);
          }
          if (ready) op = sp;
        }
      }
      if (def.noctule === true) op = undefined; // elle ne s'en prend jamais aux structures
      c.target = h ? h.id : op ? op.id : 0;
    }

    let gx: number, gy: number, reach: number;
    if (h) { gx = h.x; gy = h.y; reach = def.ranged ? def.keep ?? def.range : def.range; }
    else if (op) { gx = op.x + 0.5; gy = op.y + 0.5; reach = (def.ranged ? def.keep ?? def.range : def.range) + OUTPOST_RADIUS; }
    else {
      const r = 1 + (c.id % 5);
      // convoi de ravitaillement en route : une créature en Chasse sans cible le rejoint si elle est assez près
      const truck = posture === 'chasse' && def.noctule !== true && state.convoi?.cur !== undefined ? nearestTruck(state, c.x, c.y, CONVOI.rally) : null;
      const muster = truck !== null || ralliee || posture === 'garde' || def.hunter || (posture === 'escorte' && alarm !== undefined) ? null : musterPoint(state, c);
      const tree = truck === null && c.ttl !== undefined ? arbreOrganeProche(state) : undefined;
      // ruche flottante : un frelon sans cible patrouille autour de la ruche en l'air la plus proche
      const ruche = truck === null && tree === undefined && !ralliee && c.type === 'frelon' && posture !== 'garde' ? ruchePatrouille(state, c.x, c.y) : null;
      if (ralliee && truck === null) {
        // drapeau de ralliement : elle converge vers lui, dispersée autour
        gx = rlx + Math.cos(a) * r * 0.5; gy = rly + Math.sin(a) * r * 0.5; reach = 0.3;
      } else if (ruche !== null) {
        const an = a + state.tick * 0.012;
        gx = ruche.x + Math.cos(an) * (2.2 + r * 0.45); gy = ruche.y - 0.8 + Math.sin(an) * (1.6 + r * 0.3); reach = 0.3;
      } else if (truck !== null) {
        gx = truck.x + Math.cos(a) * r * 0.4; gy = truck.y + Math.sin(a) * r * 0.4; reach = 0.3;
      } else if (tree !== undefined) {
        // spore sans cible : elle tournoie autour de l'arbre
        gx = tree.x + 0.5 + Math.cos(a + state.tick * 0.02) * (2 + r); gy = tree.y - 1.5 + Math.sin(a + state.tick * 0.02) * (1.5 + r * 0.6); reach = 0.3;
      } else if (posture === 'garde' && home !== undefined) {
        // garde : elle revient près de sa couveuse
        gx = home.x + 0.5 + Math.cos(a) * r; gy = home.y + 0.5 + Math.sin(a) * r; reach = 0.3;
      } else if (posture === 'escorte' && alarm !== undefined) {
        // escorte : elle court au dernier tentacule attaqué
        gx = alarm.x + 0.5 + Math.cos(a) * r * 0.6; gy = alarm.y + 0.5 + Math.sin(a) * r * 0.6; reach = 0.3;
      } else if (def.noctule === true) {
        // noctule sans proie : elle tournoie en essaim autour de son perchoir (ou du cerveau)
        const veille = fanauxTic.length > 0 ? fanalProche(fanauxTic, c.x, c.y, FANAL.veille) : null; // un fanal allumé : elles veillent autour de lui
        const ox = veille !== null ? veille.x + 0.5 : home !== undefined ? home.x + 0.5 : bx, oy = veille !== null ? veille.y + 0.5 : home !== undefined ? home.y + 0.5 : by;
        const an = a + state.tick * 0.045, rad = NOCTULE.orbiteMin + ((c.id % 5) / 4) * (NOCTULE.orbite - NOCTULE.orbiteMin);
        gx = ox + Math.cos(an) * rad; gy = oy + Math.sin(an) * rad * 0.7; reach = 0.3;
      } else if (muster !== null) {
        // une cible de siège à portée : elle attend la meute au point de rassemblement, sans rentrer au cerveau
        gx = musterX + Math.cos(a) * r; gy = musterY + Math.sin(a) * r; reach = 0.3;
      } else {
        // se poste du côté annoncé du prochain assaut, avec une dispersion propre à chacune
        gx = rx + Math.cos(a) * r; gy = ry + Math.sin(a) * r; reach = 0.3;
      }
    }
    const dx = gx - c.x, dy = gy - c.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (def.serpent === true) {
      // Serpent céleste : vol en anneaux, plongeon en ligne sur sa cible ; chaque anneau frappe ce qui est dessous
      const evt = serpentTic(state, c, gx, gy, h !== undefined || op !== undefined, d, spd);
      const sp = c.sp as NonNullable<Creature['sp']>;
      if (evt === 1) state.events.push({ type: 'serpentPlonge', x: c.x, y: c.y });
      if (sp.dive > 0 || evt === 3) serpentFrappe(state, c, sp, mult, siegeMult);
      if (evt === 2) state.events.push({ type: 'serpentImpact', x: c.x, y: c.y });
      if (evt === 3) c.cooldown = SERPENT.recharge;
      continue;
    }
    if (def.tempete === true) {
      // Reine des tempêtes : elle plane jusqu'à tenir sa cible sous la tempête ; ses coups sont les éclairs (Creature.cooldown : recharge du Cyclone)
      if (d > reach) {
        const step = Math.min(spd / TPS, d - reach * 0.9);
        c.x += (dx / d) * step; c.y += (dy / d) * step;
      }
      separate(occ, c, c.id, state, false);
      continue;
    }
    if (def.nueemere === true) {
      // Nuée-mère : elle plane jusqu'à tenir ses humains sous son ventre ; ses « coups » sont les essaims qu'elle largue
      if (d > reach) {
        const step = Math.min(spd / TPS, d - reach * 0.9);
        c.x += (dx / d) * step; c.y += (dy / d) * step;
      }
      separate(occ, c, c.id, state, false);
      continue;
    }
    if (def.bombardier === true) {
      // scarabée-bombardier : vole jusqu'à sa cible, lâche une bombe d'acide, puis rentre se recharger à son foyer
      if (c.rec !== undefined) {
        const hx = home !== undefined ? home.x + 0.5 : bx, hy = home !== undefined ? home.y + 0.5 : by;
        const ex = hx - c.x, ey = hy - c.y, e = Math.sqrt(ex * ex + ey * ey);
        if (e > 1.2) {
          const step = Math.min(spd / TPS, e);
          c.x += (ex / e) * step; c.y += (ey / e) * step;
        } else if (--c.rec <= 0) delete c.rec; // rechargé
      } else {
        if (d > reach) {
          const step = Math.min(spd / TPS, d - reach * 0.9);
          c.x += (dx / d) * step; c.y += (dy / d) * step;
        } else if ((h || op) && c.cooldown <= 0) {
          lacherBombe(state, c, gx, gy);
          c.rec = ESCADRILLE.bombe.recharge;
          c.cooldown = def.cooldown;
          c.target = 0;
        }
      }
      separate(occ, c, c.id, state, false);
      continue;
    }
    if (def.kamikaze !== undefined) {
      // bombe vivante : elle court vers sa cible ; près d'un humain (ou d'un avant-poste) la mèche s'allume, puis elle explose
      const K = def.kamikaze;
      if (c.fuse === undefined && (h || op)) {
        if (h ? nearest(hGrid, c.x, c.y, K.trigger, isGround) !== null : d <= K.trigger + OUTPOST_RADIUS) c.fuse = K.fuse;
      }
      if (c.fuse !== undefined && --c.fuse <= 0) { detonate(state, c, mult); continue; }
      if (d > reach) {
        const step = Math.min(spd / TPS, d - reach * 0.9);
        c.x += (dx / d) * step; c.y += (dy / d) * step;
      }
      separate(occ, c, c.id, state, false);
      continue;
    }
    if (def.burrower === true) {
      if (h || op) {
        if (c.burrow === true && d <= reach) {
          // au contact : elle surgit et frappe d'un grand coup
          c.burrow = false;
          const dmg = def.damage * mult * (c.ambush === true ? def.ambush ?? 1 : 1);
          c.ambush = false;
          if (h) h.hp -= dmg * bonusMarque(h); else if (op) op.hp -= dmg * (def.vsPost ?? 1) * siegeMult;
          c.cooldown = def.cooldown;
          fx(state, 'morsure', c.x, c.y, gx, gy, 10, false);
          state.events.push({ type: 'surgit', x: c.x, y: c.y });
        } else if (c.burrow === true || d > reach + R.digFrom) {
          // elle creuse : invisible et intouchable, un peu plus vite, tout droit sous les obstacles (elle ne creuse qu'une cible un peu loin : pas d'aller-retour sous terre au corps à corps)
          if (c.burrow !== true) { c.burrow = true; c.ambush = true; }
          const step = Math.min((spd * R.burrowSpeed) / TPS, d - reach * 0.9);
          c.x += (dx / d) * step; c.y += (dy / d) * step;
        } else if (d > reach) {
          const step = Math.min(spd / TPS, d - reach * 0.9);
          c.x += (dx / d) * step; c.y += (dy / d) * step;
        } else if (c.cooldown <= 0) {
          const dmg = def.damage * mult;
          if (h) h.hp -= dmg; else if (op) op.hp -= dmg * (def.vsPost ?? 1) * siegeMult;
          c.cooldown = def.cooldown;
          fx(state, 'morsure', c.x, c.y, gx, gy, 6, false);
        }
        separate(occ, c, c.id, state, false);
        continue;
      }
      c.burrow = false; // sans cible, elle attend à l'air libre
    }
    if (def.ranged) {
      // sim-06 : tir à distance ; elle recule devant un humain à pied trop proche
      const close = def.flee ? nearest(hGrid, c.x, c.y, def.flee, isGround) : null;
      if (close !== null) {
        const ex = c.x - close.x, ey = c.y - close.y;
        const e = Math.sqrt(ex * ex + ey * ey) || 1;
        c.x += (ex / e) * (spd / TPS); c.y += (ey / e) * (spd / TPS);
      } else if (d > reach) {
        const step = Math.min(spd / TPS, d - reach * 0.9);
        c.x += (dx / d) * step; c.y += (dy / d) * step;
      }
      const shoot = (h || op) && d <= def.range + (op ? OUTPOST_RADIUS : 0);
      if (shoot && c.cooldown <= 0) {
        const dmg = def.damage * mult * packMult(c, pack) * (h ? bonusMarque(h) : 1);
        if (h) {
          h.hp -= dmg;
          // souffle de zone (léviathan) : tout ce qui est debout autour de la cible, au sol comme en l'air
          if (def.splash) within(hGrid, h.x, h.y, def.splash, (o) => { if (o !== h) o.hp -= dmg; });
        } else if (op) op.hp -= dmg * (def.vsPost ?? 1) * siegeMult;
        c.cooldown = def.cooldown;
        fx(state, 'acide', c.x, c.y, gx, gy, def.splash ? 14 : 8, false);
      }
    } else if (d > reach) {
      const step = Math.min(spd / TPS, d - reach * 0.9);
      c.x += (dx / d) * step; c.y += (dy / d) * step;
    } else if (c.cooldown <= 0 && (h || op)) {
      const dmg = def.damage * mult * packMult(c, pack) * (h ? (def.vsHuman ?? 1) * bonusMarque(h) * (def.noctule === true ? bonusIsoleOmbre(h, lum) * bonusFanal(h) : 1) : 1);
      if (h) {
        const avant = h.hp;
        h.hp -= dmg;
        if (def.noctule === true && avant > 0 && h.hp <= 0) { // hauts faits des noctules (compteurs seuls)
          state.noctuleTues = (state.noctuleTues ?? 0) + 1;
          if (bonusIsoleOmbre(h, lum) >= NOCTULE.isole * NOCTULE.ombre) state.noctuleOmbre = (state.noctuleOmbre ?? 0) + 1;
        }
        if (def.sting !== undefined && h.hp > 0) h.slow = Math.max(h.slow ?? 0, def.sting.ticks); // nuée : la piqûre ralentit
        // coup de zone (béhémoth) : les humains collés à la cible, au sol
        if (def.splash) within(hGrid, h.x, h.y, def.splash, (o) => { if (o !== h && isGround(o)) o.hp -= dmg; });
      } else if (op) op.hp -= dmg * (def.vsPost ?? 1) * siegeMult;
      c.cooldown = def.cooldown;
      fx(state, 'morsure', c.x, c.y, gx, gy, def.mega ? 10 : 6, false);
    }
    separate(occ, c, c.id, state, false);
  }
}

// ---------------------------------------------------------------- humains
/** Position et distance de la cible, écrites ici pour éviter des allocations. */
let tgX = 0, tgY = 0, tgD = 0;

/** Renseigne tgX/tgY/tgD pour la cible. Renvoie faux si elle n'existe plus. */
function locate(state: GameState, t: TargetRef, x: number, y: number): boolean {
  switch (t.kind) {
    case 'cerveau': {
      const b = state.brain, br = b.r ?? 1;
      tgX = Math.max(b.x - br, Math.min(x, b.x + br + 1));
      tgY = Math.max(b.y - br, Math.min(y, b.y + br + 1));
      break;
    }
    case 'segment': {
      const s = state.segments.get(t.key);
      if (!s) return false;
      tgX = s.x + 0.5; tgY = s.y + 0.5;
      break;
    }
    case 'organe': {
      const o = state.organs.get(t.id);
      if (!o) return false;
      tgX = o.x + 0.5; tgY = o.y + 0.5;
      break;
    }
    case 'creature': {
      const c = state.creatures.get(t.id);
      if (!c || c.hp <= 0 || c.perche === true || (c.burrow === true && c.revealed === undefined)) return false;
      tgX = c.x; tgY = c.y;
      break;
    }
  }
  const dx = tgX - x, dy = tgY - y;
  tgD = Math.sqrt(dx * dx + dy * dy);
  return true;
}

function isWall(state: GameState, id: number): boolean {
  const o = state.organs.get(id);
  return o !== undefined && ORGANS[o.type].blocks === true;
}

// sim-01 : filtres de cible par tactique (paramètre `mode` de findTarget)
/** tout : créatures, organes (hors parois), segments, cerveau. */
const T_ALL = 0;
/** éclaireur : segments reliés seulement. */
const T_SEGMENTS = 1;
/** artilleur : organes seulement, défenses d'abord ; le cerveau s'il n'y a plus aucun organe. */
const T_ORGANS = 2;
/** sapeur : organes seulement, parois d'abord, puis défenses. */
const T_WALLS = 3;

/** Classe de priorité d'un organe pour l'artilleur (T_ORGANS) ou le sapeur (T_WALLS) : plus petit = préféré. */
function organClass(state: GameState, id: number, mode: number): number {
  const o = state.organs.get(id);
  if (o === undefined) return 9;
  const def = ORGANS[o.type];
  const defense = def.range !== undefined || def.lash !== undefined;
  if (mode === T_WALLS) return def.blocks ? 0 : defense ? 1 : 2;
  return defense ? 0 : 1;
}

/** Organe préféré (classe puis distance) dans le rayon r, pour T_ORGANS / T_WALLS ; 0 si aucun. */
function findOrgan(state: GameState, x: number, y: number, r: number, mode: number): number {
  let bc = 9, bd = r * r, id = 0;
  const n = Math.ceil(r);
  if (state.organs.size < (2 * n + 1) * (2 * n + 1)) {
    // peu d'organes : on les passe en revue plutôt que de sonder chaque tuile
    for (const o of state.organs.values()) {
      const dx = o.x + 0.5 - x, dy = o.y + 0.5 - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const c = organClass(state, o.id, mode);
      if (c < bc || (c === bc && d2 < bd)) { bc = c; bd = d2; id = o.id; }
    }
    return id;
  }
  const fx0 = Math.floor(x), fy0 = Math.floor(y);
  const orgIx = denseOf(state.organAt);
  for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
    for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
      const oid = orgIx.get(tx, ty);
      if (!oid) continue;
      const dx = tx + 0.5 - x, dy = ty + 0.5 - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const c = organClass(state, oid, mode);
      if (c < bc || (c === bc && d2 < bd)) { bc = c; bd = d2; id = oid; }
    }
  }
  return id;
}

/** Chose attaquable la plus proche de (x,y) dans le rayon r, ou null ; `mode` filtre selon la tactique (T_*). */
/**
 * `air` : il touche ce qui vole ; `lianes` : il voit les lianes aériennes des Ponts aériens (volants et tireurs antiaériens
 * seulement : un fantassin au corps à corps ou un sapeur ne les atteint pas).
 */
function findTarget(state: GameState, x: number, y: number, r: number, mode = T_ALL, air = true, lianes = true): TargetRef | null {
  if (mode === T_ORGANS || mode === T_WALLS) {
    const id = findOrgan(state, x, y, r, mode);
    if (id) return { kind: 'organe', id };
    if (mode === T_WALLS || state.organs.size > 0) return null;
    // plus aucun organe sur la carte : l'artilleur pilonne le cerveau
    const b = state.brain, br = b.r ?? 1;
    const px = Math.max(b.x - br, Math.min(x, b.x + br + 1)) - x;
    const py = Math.max(b.y - br, Math.min(y, b.y + br + 1)) - y;
    return px * px + py * py < r * r ? { kind: 'cerveau' } : null;
  }
  if (mode === T_SEGMENTS) {
    if (state.segments.size === 0) return null;
    let bd = r * r, key = -1;
    const fx0 = Math.floor(x), fy0 = Math.floor(y), n = Math.ceil(r);
    const segIx = denseOf(state.segments);
    for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
      for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
        const dx = tx + 0.5 - x, dy = ty + 0.5 - y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= bd) continue;
        const seg = segIx.get(tx, ty);
        if (seg !== undefined && seg.connected && (lianes || seg.aerien !== true)) { bd = d2; key = tkey(tx, ty); }
      }
    }
    return key >= 0 ? { kind: 'segment', key } : null;
  }
  let best = r * r;
  let ref: TargetRef | null = null;

  // ailes : sans arme à distance, on ne voit pas ce qui vole
  const c = nearest(cGrid, x, y, r, air ? undefined : onGround);
  if (c) {
    const dx = c.x - x, dy = c.y - y;
    best = dx * dx + dy * dy;
    ref = { kind: 'creature', id: c.id };
  }

  if (state.segments.size > 0 || state.organAt.size > 0) {
    const fx0 = Math.floor(x), fy0 = Math.floor(y);
    const n = Math.ceil(r);
    let organId = 0, segKey = -1;
    const segIx = denseOf(state.segments), orgIx = denseOf(state.organAt);
    for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
      const dy = ty + 0.5 - y;
      const dy2 = dy * dy;
      if (dy2 >= best) continue;
      for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
        const dx = tx + 0.5 - x;
        const d2 = dx * dx + dy2;
        if (d2 >= best) continue;
        const oid = orgIx.get(tx, ty);
        // (une paroi n'est pas une cible : on la contourne, ou on l'abat si elle barre vraiment la route)
        if (oid) { if (!isWall(state, oid)) { best = d2; organId = oid; segKey = -1; } continue; }
        const sg = segIx.get(tx, ty);
        if (sg !== undefined && (lianes || sg.aerien !== true)) { best = d2; segKey = tkey(tx, ty); organId = 0; }
      }
    }
    if (organId) ref = { kind: 'organe', id: organId };
    else if (segKey >= 0) ref = { kind: 'segment', key: segKey };
  }

  const b = state.brain, br = b.r ?? 1;
  const px = Math.max(b.x - br, Math.min(x, b.x + br + 1)) - x;
  const py = Math.max(b.y - br, Math.min(y, b.y + br + 1)) - y;
  if (px * px + py * py < best) ref = { kind: 'cerveau' };
  return ref;
}

function strike(state: GameState, t: TargetRef, dmg: number, vs: number): void {
  switch (t.kind) {
    case 'cerveau': damageBrain(state, dmg); break;
    case 'segment': damageSegment(state, t.key, dmg * vs); break;
    case 'organe': damageOrgan(state, t.id, dmg * vs); break;
    case 'creature': {
      const c = state.creatures.get(t.id);
      if (c) c.hp -= dmg;
      break;
    }
  }
}

// ---------------------------------------------------------------- tactiques (sim-01)
/** Mode de recherche de cible d'un humain selon sa tactique. */
function targetMode(h: Human, def: HumanDef): number {
  switch (def.role) {
    case 'eclaireur': return h.goal === -1 ? T_ALL : T_SEGMENTS;
    case 'artilleur': return T_ORGANS;
    case 'sapeur': return T_WALLS;
    default: return T_ALL;
  }
}

/**
 * Éclaireur : choisit pour destination le segment relié le plus éloigné du cerveau parmi un
 * échantillon (un segment sur TACTICS.eclaireur.sample, décalé selon l'id). -1 s'il n'y en a aucun.
 */
function chooseGoal(state: GameState, h: Human): void {
  const S = TACTICS.eclaireur.sample;
  const step = state.segments.size >= 4 * S ? S : 1;
  const bx = state.brain.x, by = state.brain.y;
  let best = -1, goal = -1, i = h.id;
  for (const [k, seg] of state.segments) {
    if (i++ % step !== 0 || !seg.connected) continue;
    const dx = seg.x - bx, dy = seg.y - by;
    const d2 = dx * dx + dy * dy;
    if (d2 > best) { best = d2; goal = k; }
  }
  h.goal = goal;
  h.stuck = 0;
}

/** Vrai si le pas de (x,y) vers (nx,ny) est possible à pied (terrain solide, aucune paroi). */
function canStep(state: GameState, nx: number, ny: number, x: number, y: number): boolean {
  return solid(state, nx, ny) && blockerAt(state, nx, ny, x, y) === 0;
}

/** Éclaireur : marche tout droit vers sa ligne ; bloqué trop longtemps, il y renonce (goal = -1). */
function scoutStep(state: GameState, h: Human, speed: number): void {
  const goal = h.goal as number;
  const dx = tkeyX(goal) + 0.5 - h.x, dy = tkeyY(goal) + 0.5 - h.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return;
  const step = Math.min(speed, d);
  const sx = (dx / d) * step, sy = (dy / d) * step;
  if (canStep(state, h.x + sx, h.y + sy, h.x, h.y)) { h.x += sx; h.y += sy; h.stuck = 0; return; }
  // on longe l'obstacle quand c'est possible, mais le temps passé bloqué compte
  if (canStep(state, h.x + sx, h.y, h.x, h.y)) h.x += sx;
  else if (canStep(state, h.x, h.y + sy, h.x, h.y)) h.y += sy;
  h.stuck = (h.stuck ?? 0) + 1;
  if (h.stuck > TACTICS.eclaireur.stuckTicks) { h.goal = -1; h.stuck = 0; h.target = null; }
}

/** Convoi (sim-02) : marche tout droit vers h.dest en longeant les obstacles. */
export function convoyStep(state: GameState, h: Human, speed: number): void {
  const dest = h.dest as { x: number; y: number };
  const dx = dest.x - h.x, dy = dest.y - h.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return;
  const step = Math.min(speed, d);
  const sx = (dx / d) * step, sy = (dy / d) * step;
  if (canStep(state, h.x + sx, h.y + sy, h.x, h.y)) { h.x += sx; h.y += sy; }
  else if (canStep(state, h.x + sx, h.y, h.x, h.y)) h.x += sx;
  else if (canStep(state, h.x, h.y + sy, h.x, h.y)) h.y += sy;
}

/**
 * Dégâts d'une explosion ou d'un obus aux organes (sauf `skip`) et segments à moins de r de (x,y) :
 * distance au centre de la tuile, ou au plus proche point de la tuile si `edge`.
 */
function blastStructures(state: GameState, x: number, y: number, r: number, dmg: number, skip: number, edge: boolean): void {
  const r2 = r * r;
  const n = Math.ceil(r);
  const fx0 = Math.floor(x), fy0 = Math.floor(y);
  for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
    for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
      const dx = edge ? Math.max(tx, Math.min(x, tx + 1)) - x : tx + 0.5 - x;
      const dy = edge ? Math.max(ty, Math.min(y, ty + 1)) - y : ty + 0.5 - y;
      if (dx * dx + dy * dy > r2) continue;
      const k = tkey(tx, ty);
      const oid = state.organAt.get(k);
      if (oid && oid !== skip) damageOrgan(state, oid, dmg);
      if (state.segments.has(k)) damageSegment(state, k, dmg);
    }
  }
}

/** Sapeur : vrai s'il a explosé (un organe à moins de def.range tuile). Il est alors retiré, sans dépouille. */
function sapperBlast(state: GameState, h: Human, def: HumanDef, enemy: number): boolean {
  if (state.organAt.size === 0) return false;
  const r = def.range;
  let near = false;
  for (let ty = Math.floor(h.y - r); ty <= Math.floor(h.y + r) && !near; ty++) {
    for (let tx = Math.floor(h.x - r); tx <= Math.floor(h.x + r); tx++) {
      if (!state.organAt.has(tkey(tx, ty))) continue;
      // distance au carré de la tuile
      const px = Math.max(tx, Math.min(h.x, tx + 1)) - h.x, py = Math.max(ty, Math.min(h.y, ty + 1)) - h.y;
      if (px * px + py * py <= r * r) { near = true; break; }
    }
  }
  if (!near) return false;
  const splash = def.splash ?? 1.6;
  blastStructures(state, h.x, h.y, splash, def.damage * enemy, 0, true);
  const cd = TACTICS.sapeur.creatureDamage * enemy;
  within(cGrid, h.x, h.y, splash, (c) => { if (onGround(c)) c.hp -= cd; });
  fx(state, 'flamme', h.x, h.y, h.x, h.y, TACTICS.sapeur.fxTtl, true);
  state.events.push({ type: 'explosion', x: h.x, y: h.y });
  state.humans.delete(h.id);
  return true;
}

/** Barge : vole vers le cerveau et débarque ses humains (ou moins, abîmée). Vrai si elle est repartie. */
function bargeStep(state: GameState, h: Human, def: HumanDef): boolean {
  const T = TACTICS.barge;
  const b = state.brain, br = b.r ?? 1;
  const ex = Math.max(b.x - br, Math.min(h.x, b.x + br + 1)) - h.x;
  const ey = Math.max(b.y - br, Math.min(h.y, b.y + br + 1)) - h.y;
  const forced = h.hp < h.maxHp * T.forcedFrac;
  if (forced || ex * ex + ey * ey <= T.dropDist * T.dropDist) {
    const carry = def.carry ?? { type: 'soldat' as HumanId, n: 6 };
    const n = forced ? T.forcedN : carry.n;
    const burners = !forced && state.waves.number >= T.mixFromWave ? Math.min(n, T.mix) : 0;
    for (let i = 0; i < n; i++) {
      const a = rand(state) * Math.PI * 2, r = 0.5 + rand(state) * 1.5;
      spawnHuman(state, forced ? 'soldat' : i >= n - burners ? 'incinerateur' : carry.type, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r);
    }
    state.events.push({ type: 'debarquement', x: h.x, y: h.y, n });
    state.humans.delete(h.id);
    return true;
  }
  const dx = b.x + 0.5 - h.x, dy = b.y + 0.5 - h.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 1e-6) {
    const step = Math.min(def.speed / TPS * (h.slow !== undefined ? 1 - STING.slow : 1), d);
    h.x += (dx / d) * step; h.y += (dy / d) * step;
  }
  return false;
}

/** Artilleur : vrai si une créature est trop près ; il ne tire pas et recule lentement. */
function artilleryPinned(state: GameState, h: Human, def: HumanDef): boolean {
  const c = nearest(cGrid, h.x, h.y, def.minRange ?? 3, onGround);
  if (!c) return false;
  const dx = h.x - c.x, dy = h.y - c.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 1e-6) {
    const step = TACTICS.artilleur.retreat / TPS;
    const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
    if (canStep(state, nx, ny, h.x, h.y)) { h.x = nx; h.y = ny; }
  }
  return true;
}

/** Mécha-goliath : canon lourd. Tous les cannonEvery tics, détruit d'un tir l'organe le plus proche à portée (les défenses d'abord). */
function mechaCannon(state: GameState, h: Human): void {
  const M = BOSS.mecha;
  if (state.organs.size === 0) return;
  if ((h.cd2 ?? 0) > 0) { h.cd2 = (h.cd2 as number) - 1; return; }
  const r2 = M.cannonRange * M.cannonRange;
  let best = 0, bs = Infinity;
  for (const o of state.organs.values()) {
    const dx = o.x + 0.5 - h.x, dy = o.y + 0.5 - h.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    const def = ORGANS[o.type];
    const score = (def.range !== undefined || def.lash !== undefined) ? d2 * M.cannonPrefer : d2;
    if (score < bs) { bs = score; best = o.id; }
  }
  if (best === 0) { h.cd2 = 15; return; } // rien à portée : il garde son obus et regarde de nouveau dans une demi-seconde
  const o = state.organs.get(best) as { x: number; y: number };
  h.cd2 = M.cannonEvery;
  fx(state, 'tir', h.x, h.y, o.x + 0.5, o.y + 0.5, 16, true, h.type);
  state.events.push({ type: 'bossCanon', x: h.x, y: h.y, tx: o.x + 0.5, ty: o.y + 0.5 });
  damageOrgan(state, best, 1e9);
}

/** Croiseur aérien : vole vers le cerveau et s'y fige, largue des soldats, bombarde une ligne. Toujours en l'air. */
function croiseurStep(state: GameState, h: Human, def: HumanDef, enemy: number): void {
  const C = BOSS.croiseur;
  const b = state.brain, br = b.r ?? 1;
  const ex = Math.max(b.x - br, Math.min(h.x, b.x + br + 1)) - h.x;
  const ey = Math.max(b.y - br, Math.min(h.y, b.y + br + 1)) - h.y;
  const dEdge = Math.sqrt(ex * ex + ey * ey);
  const dx = b.x + 0.5 - h.x, dy = b.y + 0.5 - h.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (dEdge > C.holdDist && d > 1e-6) {
    const step = Math.min(def.speed / TPS * (h.slow !== undefined ? 1 - STING.slow : 1), d);
    h.x += (dx / d) * step; h.y += (dy / d) * step;
  }
  // largage de soldats en route
  if ((h.cd2 ?? 0) > 0) h.cd2 = (h.cd2 as number) - 1;
  else if ((h.drops ?? 0) < C.dropMax && state.humans.size < PATROL_HUMAN_CAP) {
    h.cd2 = C.dropEvery;
    h.drops = (h.drops ?? 0) + 1;
    const burners = state.waves.number >= C.mixFromWave ? C.mix : 0;
    for (let i = 0; i < C.dropN; i++) {
      const a = rand(state) * Math.PI * 2, r = 0.5 + rand(state) * 1.5;
      spawnHuman(state, i >= C.dropN - burners ? 'incinerateur' : 'soldat', h.x + Math.cos(a) * r, h.y + Math.sin(a) * r);
    }
    state.events.push({ type: 'debarquement', x: h.x, y: h.y, n: C.dropN });
  }
  // bombardement d'une ligne : la passe part du croiseur vers le cerveau
  if ((h.bombs ?? 0) > 0) {
    if (h.cooldown > 0) return;
    h.cooldown = C.bombTics;
    const i = C.bombs - (h.bombs as number);
    h.bombs = (h.bombs as number) - 1;
    const px = (h.bx as number) + Math.cos(h.ba as number) * C.bombGap * (i + 1), py = (h.by as number) + Math.sin(h.ba as number) * C.bombGap * (i + 1);
    blastStructures(state, px, py, C.bombRadius, C.bombDamage * enemy, 0, false);
    const cd = C.bombCreature * enemy;
    within(cGrid, px, py, C.bombRadius, (c) => { c.hp -= cd; });
    if (Math.max(Math.abs(px - (b.x + 0.5)), Math.abs(py - (b.y + 0.5))) <= br + 0.5 + C.bombRadius * 0.5) damageBrain(state, C.bombDamage * 0.35 * enemy);
    fx(state, 'flamme', px, py, px, py, 14, true);
    state.events.push({ type: 'bossBombe', x: px, y: py, r: C.bombRadius });
  } else if ((h.cd3 ?? 0) > 0) h.cd3 = (h.cd3 as number) - 1;
  else if (d < 24) {
    h.cd3 = C.bombEvery;
    h.bombs = C.bombs; h.bx = h.x; h.by = h.y; h.ba = Math.atan2(dy, dx);
  }
}

/**
 * Gyrodyne-faucheur : ligne de la prochaine passe de mitraillage, centrée près du cerveau (à moins de 3 tuiles de côté), sans aucun hasard :
 * le cap tourne de 137 degrés à chaque passe, le décalage dépend du numéro de passe et de l'identifiant. Écrit dans (bx, by, ba) : départ et cap.
 */
export function gyroLigne(state: GameState, h: Human): void {
  const G = BOSS.gyrodyne;
  const k = h.drops ?? 0;
  const a = (((k * 137 + h.id * 53) % 360) * Math.PI) / 180;
  const off = (((k * 3 + h.id) % 5) - 2) * 1.5;
  const cx = state.brain.x + 0.5 - Math.sin(a) * off, cy = state.brain.y + 0.5 + Math.cos(a) * off;
  h.ba = a; h.bx = cx - Math.cos(a) * G.longueur / 2; h.by = cy - Math.sin(a) * G.longueur / 2;
}

/**
 * Gyrodyne-faucheur, blindage composite : la perte de vie depuis le dernier passage est plafonnée par une réserve qui se remplit de
 * maxHp * BOSS.gyrodyne.plafond par seconde (au plus `banque` secondes de ce flux) ; le surplus est dissipé. Même méthode que le Zeppelin et le Rouleau :
 * les dégâts viennent d'un peu partout (aiguillons, lance-ciel, méduses, créatures), la différence de vie sert de mesure.
 */
function gyroAbsorbe(h: Human): void {
  const G = BOSS.gyrodyne;
  const prev = h.hp0 ?? h.hp;
  const flux = h.maxHp * G.plafond / TPS;
  const banque = Math.min(h.maxHp * G.plafond * G.banque, (h.sx ?? 0) + flux);
  const perte = prev - h.hp;
  if (perte > 0) {
    const pris = Math.min(perte, banque);
    h.hp = prev - pris;
    h.sx = banque - pris;
  } else h.sx = banque;
  h.hp0 = h.hp;
}

/**
 * Gyrodyne-faucheur : hélicoptère d'attaque, toujours en l'air (seules les défenses antiaériennes l'atteignent). Cycle : approche du départ de sa ligne (0),
 * alerte de 2 s (1, ligne rouge au sol), passe de mitraillage qui fauche structures et créatures au sol sous sa trajectoire (2), stationnaire au-dessus du
 * cerveau (3, à portée des aiguillons), retrait hors de portée (4), et on recommence sur une autre ligne. Sous BOSS.gyrodyne.rage de sa vie : fumigènes et
 * cycle plus court. Après BOSS.gyrodyne.tenue tics passés près du cerveau, il repart de lui-même (5), sans butin : un joueur sans défense aérienne ne perd pas
 * pour autant, il subit seulement des dégâts.
 */
function gyrodyneStep(state: GameState, h: Human, def: HumanDef, enemy: number): void {
  const G = BOSS.gyrodyne;
  gyroAbsorbe(h);
  const b = state.brain, br = b.r ?? 1;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  const rage = h.hp < G.rage * h.maxHp;
  if (rage && h.al === undefined) { h.al = 1; state.events.push({ type: 'gyroRage', x: h.x, y: h.y }); }
  const k = rage ? G.vite : 1;
  let speed = def.speed / TPS * (rage ? 1.25 : 1);
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  /** vole vers (tx, ty) ; rend la distance restante. */
  const vers = (tx: number, ty: number, sp: number): number => {
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) { const st = Math.min(sp, d); h.x += (dx / d) * st; h.y += (dy / d) * st; }
    return Math.max(0, d - sp);
  };
  const phase = h.cd3 ?? 0;
  // temps de combat : il ne compte qu'à moins de BOSS.gyrodyne.engage tuiles du cerveau ; écoulé, il repart
  if (phase !== 5 && dB < G.engage && (h.cdn = (h.cdn ?? G.tenue) - 1) <= 0) {
    h.cd3 = 5;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  const hx = h.bx as number, hy = h.by as number, ha = h.ba as number;
  if (phase === 0) {
    if (vers(hx, hy, speed) < 0.3) {
      h.cd3 = 1; h.cd2 = Math.round(G.alerte * k);
      state.events.push({ type: 'gyroAlerte', x: hx, y: hy, tx: hx + Math.cos(ha) * G.longueur, ty: hy + Math.sin(ha) * G.longueur });
    }
  } else if (phase === 1) {
    vers(hx, hy, speed);
    if (--(h.cd2 as number) <= 0) {
      h.cd3 = 2; h.cdp = 0;
      h.cd2 = Math.ceil(G.longueur / (G.passeV / TPS));
      state.events.push({ type: 'gyroPasse', x: h.x, y: h.y });
    }
  } else if (phase === 2) {
    h.x += Math.cos(ha) * G.passeV / TPS; h.y += Math.sin(ha) * G.passeV / TPS;
    if (--(h.cdp as number) <= 0) {
      h.cdp = G.tic;
      blastStructures(state, h.x, h.y, G.rayon, G.degats, 0, false);
      const cd = G.creatures * enemy;
      within(cGrid, h.x, h.y, G.rayon, (c) => { if (onGround(c)) c.hp -= cd; });
      if (Math.hypot(bx - h.x, by - h.y) <= br + 0.8) damageBrain(state, G.cerveau * enemy);
      fx(state, 'tir', h.x, h.y, h.x + Math.cos(ha) * 2.2, h.y + Math.sin(ha) * 2.2, 5, true, h.type);
    }
    if (--(h.cd2 as number) <= 0) {
      h.cd3 = 3; h.cd2 = Math.round(G.stationne * k);
      h.drops = (h.drops ?? 0) + 1;
      gyroLigne(state, h);
    }
  } else if (phase === 3) {
    vers(bx, by, speed);
    if (--(h.cd2 as number) <= 0) { h.cd3 = 4; h.cd2 = Math.round(G.retrait * k); }
  } else if (phase === 4) {
    // retrait : il s'éloigne du côté d'où il reviendra, hors de portée des aiguillons
    const ex = (h.bx as number) - bx, ey = (h.by as number) - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    vers(bx + (ex / el) * G.horsPortee, by + (ey / el) * G.horsPortee, speed);
    if (--(h.cd2 as number) <= 0) h.cd3 = 0;
  } else {
    // départ : cap droit loin du cerveau, puis il disparaît (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > G.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
  }
}

/** Capacité c (0 bombes, 1 parachutistes, 2 projecteur, 3 canons) du Zeppelin : tenue par la nacelle c modulo leur nombre ; vivante tant que celle-ci l'est. */
export function zeppelinCapacite(h: { nac?: number[] }, c: number): boolean {
  const nac = h.nac;
  return nac === undefined || nac.length === 0 || nac[c % nac.length] > 0;
}

/** Nombre de nacelles encore vivantes du Zeppelin. */
export function zeppelinNacelles(h: { nac?: number[] }): number {
  let n = 0;
  if (h.nac !== undefined) for (const v of h.nac) if (v > 0) n++;
  return n;
}

/**
 * Détourne les dégâts reçus depuis le dernier passage : tant qu'une nacelle vit, l'enveloppe n'en garde que BOSS.zeppelin.fuite,
 * le reste achève les nacelles une à une (dans l'ordre) ; ce qui déborde, une fois toutes tombées, perce l'enveloppe.
 * Appelée au début de son tour et avant le constat des morts : les dégâts viennent d'un peu partout (organes, créatures, méduse).
 */
function zeppelinAbsorbe(state: GameState, h: Human): void {
  const nac = h.nac;
  const prev = h.hp0 ?? h.hp;
  const d = prev - h.hp;
  if (nac !== undefined && d > 0 && zeppelinNacelles(h) > 0) {
    const fuite = d * BOSS.zeppelin.fuite;
    let reste = d - fuite;
    h.hp = prev - fuite;
    for (let i = 0; i < nac.length && reste > 0; i++) {
      if (nac[i] <= 0) continue;
      const t = Math.min(nac[i], reste);
      nac[i] -= t; reste -= t;
      if (nac[i] <= 0) {
        nac[i] = 0;
        state.events.push({ type: 'zepNacelle', x: h.x, y: h.y, i });
        fx(state, 'mort', h.x, h.y, h.x, h.y, 14, true, 'zeppelin');
      }
    }
    if (reste > 0) h.hp -= reste;
  }
  h.hp0 = h.hp;
}

/** Rouleau-forge : vrai pendant la soupape ouverte (il est arrêté et vulnérable). */
export function rouleauOuvert(h: Human): boolean { return h.cd3 === 1; }

/**
 * Module les dégâts reçus depuis le dernier passage : blindé (chauffe), il n'en garde que BOSS.rouleau.blinde ; soupape ouverte, il en subit
 * BOSS.rouleau.ouvert fois. Même méthode que le Zeppelin : la différence de vie sert de mesure, car les dégâts viennent d'un peu partout.
 */
function rouleauAbsorbe(h: Human): void {
  const R = BOSS.rouleau;
  const prev = h.hp0 ?? h.hp;
  const perte = prev - h.hp;
  if (perte > 0) h.hp = Math.min(h.maxHp, prev - perte * (rouleauOuvert(h) ? R.ouvert : R.blinde));
  h.hp0 = h.hp;
}

/**
 * Rouleau-forge : engin de chantier qui avance vers le cerveau et écrase tout sous ses rouleaux (organes, parois, tentacules, créatures
 * au sol), sans jamais tirer. Cycle chauffe (blindé, il avance) puis soupape (il s'arrête, ne subit plus l'écrasement mais encaisse davantage).
 * Le cycle ne tourne qu'à moins de BOSS.rouleau.cycleDist tuiles du cerveau.
 */
function rouleauStep(state: GameState, h: Human, def: HumanDef, enemy: number, occ: Map<number, Mobile>, footSpeed: number): void {
  const R = BOSS.rouleau;
  rouleauAbsorbe(h);
  const b = state.brain, br = b.r ?? 1;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  if (dB < R.cycleDist && --(h.cd2 as number) <= 0) {
    h.cd3 = rouleauOuvert(h) ? 0 : 1;
    h.cd2 = rouleauOuvert(h) ? R.soupape : R.chauffe;
    if (rouleauOuvert(h)) { state.events.push({ type: 'rouleauSoupape', x: h.x, y: h.y }); fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'rouleau'); }
  }
  if (rouleauOuvert(h)) { separate(occ, h, h.id, state, true); return; } // arrêté : la soupape siffle, rien n'est écrasé
  // en marche : le champ de distance le mène au cerveau ; une paroi qui barre le passage est écrasée sur place
  const touche = dB <= br + 0.6 + R.rayon;
  if (!touche) {
    let speed = def.speed / TPS * footSpeed;
    if (h.slow !== undefined) speed *= 1 - STING.slow;
    if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
    let tx = bx, ty = by;
    if (nextStep(state, h.x, h.y)) { tx = stepX; ty = stepY; }
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) {
      const step = Math.min(speed, d);
      const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
      if (blockerAt(state, nx, ny, h.x, h.y) === 0 && (solid(state, nx, ny) || !solid(state, h.x, h.y))) { h.x = nx; h.y = ny; }
    }
  }
  separate(occ, h, h.id, state, true);
  // écrasement périodique de tout ce qui est sous les rouleaux
  if (--(h.cdp as number) <= 0) {
    h.cdp = R.ecrase;
    blastStructures(state, h.x, h.y, R.rayon, R.degats, 0, false); // (pas de facteur de planète : la planète renforce déjà sa vie)
    const fd = R.creatures * enemy;
    within(cGrid, h.x, h.y, R.rayon, (c) => { if (onGround(c)) c.hp -= fd; });
    if (touche) damageBrain(state, R.cerveau * enemy);
    state.events.push({ type: 'bossPas', x: h.x, y: h.y });
  }
}

/** Moissonneuse-trancheuse : vrai pendant la surchauffe de la scie (elle est immobile et vulnérable). */
export function moissonneuseSurchauffe(h: Human): boolean { return h.cd3 === 2; }

/** Moissonneuse-trancheuse : scie surchauffée, elle subit BOSS.moissonneuse.ouvert fois les dégâts reçus depuis le dernier passage (même méthode que le Rouleau). */
function moissonAbsorbe(h: Human): void {
  const M = BOSS.moissonneuse;
  const prev = h.hp0 ?? h.hp;
  // blindage : la perte de vie depuis le dernier passage est plafonnée par une réserve qui se remplit de maxHp * plafond par seconde (au plus `banque` secondes
  // de ce flux) ; le surplus est dissipé. Un combat dure ainsi toujours quelque temps, quelle que soit la défense du joueur.
  const flux = h.maxHp * M.plafond / TPS;
  const banque = Math.min(h.maxHp * M.plafond * M.banque, (h.bq ?? 0) + flux);
  let perte = prev - h.hp;
  if (perte > 0) {
    perte = Math.min(perte, banque);
    h.bq = banque - perte;
    h.hp = Math.min(h.maxHp, prev - perte * (moissonneuseSurchauffe(h) ? M.ouvert : 1));
  } else h.bq = banque;
  h.hp0 = h.hp;
}

/** Pas possible pour la Moissonneuse : terrain solide (ou elle y est déjà) et aucune paroi. */
function canStepBoss(state: GameState, nx: number, ny: number, x: number, y: number): boolean {
  return (solid(state, nx, ny) || !solid(state, x, y)) && blockerAt(state, nx, ny, x, y) === 0;
}

/**
 * Moissonneuse-trancheuse : moissonneuse géante qui tranche les tentacules. Elle vise la branche la plus fragile du réseau (voir branchesFragiles : organes
 * nourris sans second chemin), marche droit dessus (en longeant les obstacles, en tranchant un mur au besoin), la coupe puis recommence. Au plus
 * BOSS.moissonneuse.coupesMinute coupes par minute ; après une série de coupes la scie surchauffe (immobile, vulnérable). Elle ne touche pas au cerveau.
 * Phases (cd3) : 0 en chasse, 2 scie surchauffée, 3 départ (le temps de combat est écoulé : sans butin).
 */
function moissonneuseStep(state: GameState, h: Human, def: HumanDef, enemy: number, occ: Map<number, Mobile>, footSpeed: number): void {
  const M = BOSS.moissonneuse;
  moissonAbsorbe(h);
  const b = state.brain;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  let speed = def.speed / TPS * footSpeed;
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  const phase = h.cd3 ?? 0;
  if (phase !== 3 && dB < M.engage && (h.cdn = (h.cdn ?? M.tenue) - 1) <= 0) {
    h.cd3 = 3;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  if (phase === 3) {
    // départ : cap droit loin du cerveau, puis elle disparaît (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > M.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
    return;
  }
  if (state.tick - (h.sx ?? 0) >= M.fenetre) { h.sx = state.tick; h.drops = 0; }
  if (phase === 2) {
    // scie surchauffée : immobile, fumante, plus fragile
    separate(occ, h, h.id, state, true);
    if (--(h.cd2 as number) <= 0) { h.cd3 = 0; h.bombs = 0; h.cdp = M.scie; }
    return;
  }
  const peutCouper = (h.drops ?? 0) < M.coupesMinute;
  // cible : la branche la plus fragile, gardée jusqu'à sa coupe
  let g = h.goal !== undefined && h.goal >= 0 ? state.segments.get(h.goal) : undefined;
  if (g !== undefined && !g.connected) g = undefined;
  if (g === undefined && peutCouper && (state.tick + h.id) % 15 === 0) {
    const c = branchesFragiles(state, { x: h.x, y: h.y }, 1, M.distMin);
    if (c.length > 0) {
      h.goal = c[0].key; h.stuck = 0; h.st = 0; h.sy = 1e9;
      g = state.segments.get(h.goal);
      state.events.push({ type: 'moissonVise', x: h.x, y: h.y, tx: c[0].x + 0.5, ty: c[0].y + 0.5 });
    } else h.goal = -1;
  }
  if (g === undefined) h.goal = -1;
  // marche : droit sur la cible ; sans cible, ou en détour, le long du champ de distance vers le cerveau (où elle s'arrête à 9 tuiles)
  let tx = bx, ty = by, stop = 9;
  if (g !== undefined) { tx = g.x + 0.5; ty = g.y + 0.5; stop = M.portee * 0.8; }
  const d = Math.hypot(tx - h.x, ty - h.y);
  const detour = (h.st ?? 0) > 0;
  if (g !== undefined) {
    if (detour) {
      // détour : elle suit le champ (le contournement d'un lac) jusqu'à être plus près de sa branche qu'au départ, ou jusqu'à ce que le droit chemin s'ouvre ;
      // trop long, elle y renonce et prend la branche la plus proche
      h.st = (h.st as number) + 1;
      if (d < (h.sy ?? 1e9) - 1.5 && canStepBoss(state, h.x + ((tx - h.x) / d) * 2, h.y + ((ty - h.y) / d) * 2, h.x, h.y)) { h.st = 0; h.stuck = 0; }
      else if ((h.st as number) > M.detour) {
        let best = Infinity, bk = -1;
        for (const [k, sg] of state.segments) {
          if (!sg.connected || sg.aerien === true) continue;
          const dd = Math.hypot(sg.x + 0.5 - h.x, sg.y + 0.5 - h.y);
          if (dd < best) { best = dd; bk = k; }
        }
        h.goal = bk; h.st = 0; h.stuck = 0; h.sy = 1e9;
      }
    } else if (d < (h.sy ?? 1e9) - 0.02) { h.sy = d; h.stuck = 0; }
    else if ((h.stuck = (h.stuck ?? 0) + 1) > M.stuckTicks) { h.st = 1; h.stuck = 0; } // elle n'avance plus vers sa branche (l'eau, un mur) : détour
  }
  if (d > stop) {
    let mx = tx, my = ty;
    if (((h.st ?? 0) > 0 || g === undefined) && nextStep(state, h.x, h.y)) { mx = stepX; my = stepY; }
    const ex = mx - h.x, ey = my - h.y, el = Math.sqrt(ex * ex + ey * ey);
    if (el > 1e-6) {
      const st = Math.min(speed, el);
      const sx = (ex / el) * st, sy = (ey / el) * st;
      if (canStepBoss(state, h.x + sx, h.y + sy, h.x, h.y)) { h.x += sx; h.y += sy; }
      else if (canStepBoss(state, h.x + sx, h.y, h.x, h.y)) h.x += sx;
      else if (canStepBoss(state, h.x, h.y + sy, h.x, h.y)) h.y += sy;
      else if ((state.tick + h.id) % M.scie === 0) {
        // une paroi lui barre la route : la scie la tranche (la paroi seulement, jamais un organe ni un tentacule)
        const bid = blockerAt(state, h.x + sx * 20, h.y + sy * 20, h.x, h.y) || blockerAt(state, h.x + sx * 20, h.y, h.x, h.y) || blockerAt(state, h.x, h.y + sy * 20, h.x, h.y);
        if (bid !== 0) damageOrgan(state, bid, M.murs);
      }
    }
  }
  separate(occ, h, h.id, state, true);
  // la scie tourne : elle blesse les créatures au sol qui l'approchent
  if (--(h.cdp as number) <= 0) {
    h.cdp = M.scie;
    const fd = M.creatures * enemy;
    within(cGrid, h.x, h.y, M.rayon, (c) => { if (onGround(c)) c.hp -= fd; });
    state.events.push({ type: 'bossPas', x: h.x, y: h.y });
    if (g !== undefined && peutCouper && Math.hypot(g.x + 0.5 - h.x, g.y + 0.5 - h.y) <= M.portee) {
      const gx = g.x + 0.5, gy = g.y + 0.5;
      damageSegment(state, h.goal as number, 1e9);
      state.events.push({ type: 'moissonCoupe', x: gx, y: gy });
      h.goal = -1; h.drops = (h.drops ?? 0) + 1;
      if ((h.bombs = (h.bombs ?? 0) + 1) >= M.serie) {
        h.cd3 = 2; h.cd2 = M.surchauffe;
        state.events.push({ type: 'moissonSurchauffe', x: h.x, y: h.y });
        fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'moissonneuse');
      }
    }
  }
}

/**
 * Tour-phare : absorption des dégâts reçus depuis le dernier passage. Blindage : la perte de vie est plafonnée par une réserve qui se remplit de
 * maxHp * plafond par seconde (le surplus est dissipé). Tant que la lanterne tient, elle reçoit la part `1 - fuite` des coups (multipliée par `ferme`
 * sous sa lentille, par `ouvert` quand elle surchauffe) et la tour ne garde que `fuite` ; sans lanterne, la tour encaisse tout.
 */
function phareAbsorbe(state: GameState, h: Human): void {
  const P = BOSS.phare;
  const prev = h.hp0 ?? h.hp;
  const flux = h.maxHp * P.plafond / TPS;
  const banque = Math.min(h.maxHp * P.plafond * P.banque, (h.bq ?? 0) + flux);
  let perte = prev - h.hp;
  if (perte > 0) {
    perte = Math.min(perte, banque);
    h.bq = banque - perte;
    const nac = h.nac;
    if (nac !== undefined && nac.length > 0 && nac[0] > 0) {
      nac[0] -= perte * (1 - P.fuite) * (phareExposee(h) ? P.ouvert : P.ferme);
      h.hp = prev - perte * P.fuite;
      if (nac[0] <= 0) {
        nac[0] = 0; h.cd3 = 1; h.cd2 = 1e9; // lanterne brisée : plus de lumière, plus de canon
        state.events.push({ type: 'phareLanterne', x: h.x, y: h.y });
        fx(state, 'mort', h.x, h.y, h.x, h.y, 16, true, 'phare');
      }
    } else h.hp = prev - perte;
  } else h.bq = banque;
  h.hp0 = h.hp;
}

/**
 * Tour-phare : tour roulante à grande lanterne. Elle marche vers le cerveau (s'arrête à 9 tuiles), son faisceau glisse d'organe en organe (les organes éclairés
 * sont fragilisés, son canon-lampe y tire) ; à moins de BOSS.phare.cycleDist tuiles du cerveau, toutes les `balayage` tics elle s'arrête et surchauffe `extinction`
 * tics : faisceau éteint, lanterne exposée. La nuit, un fanal allumé capte son faisceau et l'arrête. Elle ne touche jamais au cerveau.
 */
function phareStep(state: GameState, h: Human, def: HumanDef, enemy: number, occ: Map<number, Mobile>, footSpeed: number): void {
  const P = BOSS.phare;
  phareAbsorbe(state, h);
  const b = state.brain;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  let speed = def.speed / TPS * footSpeed * (dB > P.transitDist ? P.transit : 1); // en route, elle roule vite ; au combat, elle avance lentement
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  if (h.cd3 !== 3 && dB < P.engage && (h.cdn = (h.cdn ?? P.tenue) - 1) <= 0) {
    h.cd3 = 3;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  if (h.cd3 === 3) {
    // départ : cap droit loin du cerveau, puis elle disparaît (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > P.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
    return;
  }
  const vive = phareLanterneVive(h);
  // cycle : faisceau allumé, puis lanterne surchauffée (seulement près du cerveau, là où le joueur défend)
  if (vive && dB < P.cycleDist && --(h.cd2 as number) <= 0) {
    if (h.cd3 === 0) {
      h.cd3 = 1; h.cd2 = P.extinction;
      state.events.push({ type: 'phareExtinction', x: h.x, y: h.y });
      fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'phare');
    } else {
      h.cd3 = 0; h.cd2 = P.balayage;
      state.events.push({ type: 'phareRallume', x: h.x, y: h.y });
    }
  }
  const allume = phareAllume(h);
  let arretee = !allume && vive; // surchauffe : arrêtée, vulnérable
  if (allume) {
    // fanal allumé (la nuit seulement) : il capte le faisceau, et la tour s'arrête près de lui
    const fa = fanauxTic.length > 0 ? fanalProche(fanauxTic, h.x, h.y, P.leurre) : null;
    if (fa !== null) {
      if (h.goal !== fa.id) { h.goal = fa.id; state.events.push({ type: 'phareLeurre', x: h.x, y: h.y, tx: fa.x + 0.5, ty: fa.y + 0.5 }); }
      h.st = fa.id; h.al = 0;
      if (Math.hypot(fa.x + 0.5 - h.x, fa.y + 0.5 - h.y) <= P.arret) arretee = true;
    } else {
      h.goal = 0;
      if ((h.st ?? 0) > 0 && !state.organs.has(h.st as number)) h.al = 0;
      if (--(h.al as number) <= 0) {
        h.al = P.change;
        const ids: number[] = [];
        const r2 = P.portee * P.portee;
        for (const o of state.organs.values()) {
          if (o.building > 0 || o.hp <= 0) continue;
          const dx = o.x + 0.5 - h.x, dy = o.y + 0.5 - h.y;
          if (dx * dx + dy * dy <= r2) ids.push(o.id);
        }
        h.st = ids.length === 0 ? 0 : ids[Math.floor(hash2(h.id, Math.floor(state.tick / P.change), 17) * ids.length) % ids.length];
      }
    }
    // la tache lumineuse glisse vers l'organe visé (ou, sans cible, vers le cerveau)
    const o = h.st ? state.organs.get(h.st as number) : undefined;
    const gx0 = o === undefined ? h.x + ((bx - h.x) / Math.max(1, dB)) * 8 : o.x + 0.5, gy0 = o === undefined ? h.y + ((by - h.y) / Math.max(1, dB)) * 8 : o.y + 0.5;
    const sx = h.sx ?? h.x, sy = h.sy ?? h.y;
    const ddx = gx0 - sx, ddy = gy0 - sy, dd = Math.hypot(ddx, ddy);
    if (dd > 1e-6) { const st = Math.min(P.vitesse, dd); h.sx = sx + (ddx / dd) * st; h.sy = sy + (ddy / dd) * st; } else { h.sx = sx; h.sy = sy; }
    const gx = h.sx as number, gy = h.sy as number;
    // ce que la tache éclaire est révélé et fragilisé quelques secondes ; le canon-lampe tire sur l'organe le plus proche du centre
    if ((state.tick + h.id) % 10 === 0) {
      for (const og of state.organs.values()) {
        const ex = og.x + 0.5 - gx, ey = og.y + 0.5 - gy;
        if (ex * ex + ey * ey <= P.rayon * P.rayon) og.lit = state.tick + P.lit;
      }
    }
    if ((h.cdp = (h.cdp ?? P.cadence) - 1) <= 0) {
      let cible = 0, facteur = enemy, bd = P.rayon * P.rayon;
      const f = h.goal !== undefined && h.goal > 0 ? state.organs.get(h.goal) : undefined;
      if (f !== undefined) {
        if (Math.hypot(f.x + 0.5 - h.x, f.y + 0.5 - h.y) <= P.portee) { cible = f.id; facteur = enemy * P.fanal; }
      } else {
        for (const og of state.organs.values()) {
          if (og.building > 0 || og.hp <= 0) continue;
          const ex = og.x + 0.5 - gx, ey = og.y + 0.5 - gy, d2 = ex * ex + ey * ey;
          if (d2 <= bd && Math.hypot(og.x + 0.5 - h.x, og.y + 0.5 - h.y) <= P.portee + P.rayon) { bd = d2; cible = og.id; }
        }
      }
      h.cdp = P.cadence;
      const og = cible !== 0 ? state.organs.get(cible) : undefined;
      if (og !== undefined) {
        fx(state, 'tir', h.x, h.y, og.x + 0.5, og.y + 0.5, 12, true, 'phare');
        state.events.push({ type: 'phareTir', x: h.x, y: h.y, tx: og.x + 0.5, ty: og.y + 0.5 });
        damageOrgan(state, cible, P.canon * facteur);
      }
    }
  }
  // marche : le champ de distance mène au cerveau ; arrêtée pendant la surchauffe et près d'un fanal capté
  if (!arretee && dB > 9) {
    let tx = bx, ty = by;
    if (nextStep(state, h.x, h.y)) { tx = stepX; ty = stepY; }
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) {
      const step = Math.min(speed, d);
      const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
      const bl = blockerAt(state, nx, ny, h.x, h.y);
      if (bl === 0 && (solid(state, nx, ny) || !solid(state, h.x, h.y))) { h.x = nx; h.y = ny; }
      else if (bl !== 0 && (state.tick + h.id) % 30 === 0) damageOrgan(state, bl, P.murs); // une paroi lui barre la route : le faisceau la brûle
    }
  }
  separate(occ, h, h.id, state, true);
}

/**
 * Pompe-vampire : blindage. La perte de vie depuis le dernier passage est plafonnée par une réserve qui se remplit de maxHp * blindage par seconde (au plus
 * `banque` secondes de ce flux) ; le surplus est dissipé. Un combat dure ainsi toujours quelque temps, quelle que soit la défense du joueur.
 */
function pompeAbsorbe(h: Human): void {
  const P = BOSS.pompe;
  const prev = h.hp0 ?? h.hp;
  const flux = h.maxHp * P.blindage / TPS;
  const banque = Math.min(h.maxHp * P.blindage * P.banque, (h.bq ?? 0) + flux);
  let perte = prev - h.hp;
  if (perte > 0) {
    perte = Math.min(perte, banque);
    h.bq = banque - perte;
    h.hp = prev - perte;
  } else h.bq = banque;
  h.hp0 = h.hp;
}

/**
 * Pompe-vampire : camion-citerne qui roule jusqu'à BOSS.pompe.plante tuiles du cerveau, s'y plante, puis aspire une fois par seconde une part du stock (biomasse,
 * fer, chitine) vers sa cuve (plafond par matière, jamais de famine : voir pompe.ts). Cuve pleine (ou après `aspire` tics), elle ferme ses vannes puis repart
 * avec ; détruite avant, elle rend `rendu` de sa cuve. Elle ne tire jamais et ne touche ni au cerveau ni aux organes.
 */
function pompeStep(state: GameState, h: Human, def: HumanDef, occ: Map<number, Mobile>, footSpeed: number): void {
  const P = BOSS.pompe;
  pompeAbsorbe(h);
  const b = state.brain;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  let speed = def.speed / TPS * footSpeed * (dB > P.transitDist ? P.transit : 1);
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  if (h.cd3 !== 3 && dB < P.engage && (h.cdn = (h.cdn ?? P.tenue) - 1) <= 0) {
    h.cd3 = 3;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  if (h.cd3 === 3) {
    // départ : cap droit loin du cerveau, puis elle disparaît avec sa cuve (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > P.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
    return;
  }
  if (h.cd3 === 0 && dB <= P.plante) {
    // plantation : elle mesure le stock du joueur et ouvre les vannes
    h.cd3 = 1; h.cd2 = P.aspire; h.cdp = TPS;
    pompePlanter(h, state.stock);
    state.events.push({ type: 'pompePlante', x: h.x, y: h.y });
    fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'pompe');
  }
  if (h.cd3 === 1) {
    // aspiration : une fois par seconde, jusqu'au plafond de chaque matière ou à la fin du temps imparti
    if (--(h.cdp as number) <= 0) {
      h.cdp = TPS;
      const pris = pompeAspirer(h, state.stock);
      if (Object.keys(pris).length > 0) state.events.push({ type: 'pompeAspire', x: h.x, y: h.y, tx: bx, ty: by, pris });
    }
    if (--(h.cd2 as number) <= 0 || pompePleine(h)) {
      h.cd3 = 2; h.cd2 = P.fermeture;
      state.events.push({ type: 'pompePleine', x: h.x, y: h.y });
    }
  } else if (h.cd3 === 2) {
    // vannes qui se ferment : la cuve est pleine, elle va repartir avec
    if (--(h.cd2 as number) <= 0) {
      h.cd3 = 3;
      state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    }
  }
  // marche : le champ de distance mène au cerveau ; plantée, elle ne bouge plus
  if (h.cd3 === 0) {
    let tx = bx, ty = by;
    if (nextStep(state, h.x, h.y)) { tx = stepX; ty = stepY; }
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) {
      const step = Math.min(speed, d);
      const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
      const bl = blockerAt(state, nx, ny, h.x, h.y);
      if (bl === 0 && (solid(state, nx, ny) || !solid(state, h.x, h.y))) { h.x = nx; h.y = ny; }
      else if (bl !== 0 && (state.tick + h.id) % 30 === 0) damageOrgan(state, bl, P.murs); // une paroi lui barre la route : ses tuyaux la rongent
    }
  }
  separate(occ, h, h.id, state, true);
}

/**
 * Régie-antenne : absorption des dégâts reçus depuis le dernier passage. Blindage : la perte de vie est plafonnée par une réserve qui se remplit de
 * maxHp * plafond par seconde (le surplus est dissipé). Tant que l'antenne tient, elle reçoit la part `1 - fuite` des coups (fois `ferme` déployée ; repliée, la coque
 * en garde `fuiteRepli` et l'antenne reçoit le reste fois `ouvert`) ; sans antenne, la coque encaisse tout.
 */
function regieAbsorbe(state: GameState, h: Human): void {
  const R = BOSS.regie;
  const prev = h.hp0 ?? h.hp;
  const flux = h.maxHp * R.plafond / TPS;
  const banque = Math.min(h.maxHp * R.plafond * R.banque, (h.bq ?? 0) + flux);
  let perte = prev - h.hp;
  if (perte > 0) {
    perte = Math.min(perte, banque);
    h.bq = banque - perte;
    const nac = h.nac;
    if (nac !== undefined && nac.length > 0 && nac[0] > 0) {
      const repli = regieRepliee(h);
      const fuite = repli ? R.fuiteRepli : R.fuite;
      nac[0] -= perte * (1 - fuite) * (repli ? R.ouvert : R.ferme);
      h.hp = prev - perte * fuite;
      if (nac[0] <= 0) {
        nac[0] = 0; h.cd3 = 1; h.cd2 = 1e9; // antenne détruite : plus de brouillage, plus d'ordres
        state.events.push({ type: 'regieAntenne', x: h.x, y: h.y });
        fx(state, 'mort', h.x, h.y, h.x, h.y, 16, true, 'regie');
      }
    } else h.hp = prev - perte;
  } else h.bq = banque;
  h.hp0 = h.hp;
}

/**
 * Régie-antenne : semi-remorque de commandement à grande antenne. Elle marche vers le cerveau (s'arrête à BOSS.regie.arret tuiles). Antenne déployée, elle brouille les
 * phéromones autour d'elle (voir brouilleur.ts : les créatures y perdent drapeau et postures) et coordonne l'escorte (voir regiesOrdres) ; à moins de `cycleDist` tuiles
 * du cerveau, toutes les `deploie` tics elle replie l'antenne `recharge` tics : plus de brouillage, elle s'arrête, exposée. Elle ne touche jamais au cerveau.
 */
function regieStep(state: GameState, h: Human, def: HumanDef, occ: Map<number, Mobile>, footSpeed: number): void {
  const R = BOSS.regie;
  regieAbsorbe(state, h);
  const b = state.brain;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  let speed = def.speed / TPS * footSpeed * (dB > R.transitDist ? R.transit : 1); // en route, elle roule vite ; au combat, elle avance lentement
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  if (h.cd3 !== 3 && dB < R.engage && (h.cdn = (h.cdn ?? R.tenue) - 1) <= 0) {
    h.cd3 = 3;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  if (h.cd3 === 3) {
    // départ : cap droit loin du cerveau, puis elle disparaît (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > R.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
    return;
  }
  // cycle : antenne déployée, puis repliée pour recharger (seulement près du cerveau, là où le joueur défend)
  if (regieAntenneVive(h) && dB < R.cycleDist && --(h.cd2 as number) <= 0) {
    if (h.cd3 === 0) {
      h.cd3 = 1; h.cd2 = R.recharge;
      state.events.push({ type: 'regieRepli', x: h.x, y: h.y });
      fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'regie');
    } else {
      h.cd3 = 0; h.cd2 = R.deploie;
      state.events.push({ type: 'regieDeploie', x: h.x, y: h.y });
    }
  }
  // marche : le champ de distance mène au cerveau ; arrêtée pendant la recharge, et une fois arrivée à `arret` tuiles
  if (!regieRepliee(h) && dB > R.arret) {
    let tx = bx, ty = by;
    if (nextStep(state, h.x, h.y)) { tx = stepX; ty = stepY; }
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) {
      const step = Math.min(speed, d);
      const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
      const bl = blockerAt(state, nx, ny, h.x, h.y);
      if (bl === 0 && (solid(state, nx, ny) || !solid(state, h.x, h.y))) { h.x = nx; h.y = ny; }
      else if (bl !== 0 && (state.tick + h.id) % 30 === 0) damageOrgan(state, bl, R.murs); // une paroi lui barre la route : l'onde de l'antenne la ronge
    }
  }
  separate(occ, h, h.id, state, true);
}

/**
 * Portique-largueur : absorption des dégâts reçus depuis le dernier passage. Blindage : la perte de vie est plafonnée par une réserve qui se remplit de maxHp * plafond par
 * seconde (le surplus est dissipé). Chargé, il ne garde que `blinde` de la perte ; déchargé (arrêté, vide), il en subit `ouvert` fois.
 */
function portiqueAbsorbe(h: Human): void {
  const P = BOSS.portique;
  const prev = h.hp0 ?? h.hp;
  const flux = h.maxHp * P.plafond / TPS;
  const banque = Math.min(h.maxHp * P.plafond * P.banque, (h.bq ?? 0) + flux);
  let perte = prev - h.hp;
  if (perte > 0) {
    perte = Math.min(perte, banque);
    h.bq = banque - perte;
    h.hp = Math.min(h.maxHp, prev - perte * (portiqueDecharge(h) ? P.ouvert : P.blinde));
  } else h.bq = banque;
  h.hp0 = h.hp;
}

/**
 * Portique-largueur : grue à portique qui porte des conteneurs d'escouades. Il roule vers le cerveau (s'arrête à BOSS.portique.arret tuiles). À moins de `cycleDist` tuiles du
 * cerveau, il alterne la phase chargée (`charge` tics : il avance, blindé ; `marque` tics avant la fin, les points de largage sont annoncés au sol, sur un cercle autour du
 * cerveau) et la phase déchargée (`decharge` tics : à la fin de la charge les escouades débarquent à chaque point, puis il s'arrête, vide et exposé). Il ne touche jamais au cerveau.
 */
function portiqueStep(state: GameState, h: Human, def: HumanDef, occ: Map<number, Mobile>, footSpeed: number): void {
  const P = BOSS.portique;
  portiqueAbsorbe(h);
  const b = state.brain;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  let speed = def.speed / TPS * footSpeed * (dB > P.transitDist ? P.transit : 1); // en route, il roule vite ; au combat, lentement
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  if (h.cd3 !== 3 && dB < P.engage && (h.cdn = (h.cdn ?? P.tenue) - 1) <= 0) {
    h.cd3 = 3; delete h.pts;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  if (h.cd3 === 3) {
    // départ : cap droit loin du cerveau, puis il disparaît (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > P.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
    return;
  }
  // cycle : chargé, puis déchargé (seulement près du cerveau, là où le joueur défend)
  if (dB < P.cycleDist) {
    const k = h.drops ?? 0;
    const reste = (h.cd2 as number) - 1;
    h.cd2 = reste;
    if (!portiqueDecharge(h)) {
      if (reste <= P.marque && h.pts === undefined) {
        // annonce : les points de largage sont posés au sol, sur des tuiles où l'escouade peut marcher
        const brut = portiquePoints(bx, by, h.sx ?? h.x, h.sy ?? h.y, k);
        h.pts = [];
        for (let i = 0; i + 1 < brut.length; i += 2) {
          let px = brut[i], py = brut[i + 1];
          if (nearestFooting(state, px, py)) { px = stepX; py = stepY; }
          h.pts.push(px, py);
        }
        state.events.push({ type: 'portiqueMarque', x: h.x, y: h.y, n: portiqueFronts(k) });
      }
      if (reste <= 0) {
        // largage : une escouade à chaque point (rien si le monde est déjà trop peuplé), puis le portique est vide
        const pts = h.pts ?? [];
        const place = state.humans.size < P.foule;
        for (let i = 0; i + 1 < pts.length; i += 2) {
          if (place) for (const t of portiqueEscouade(k)) {
            const a = rand(state) * Math.PI * 2, r = 0.4 + rand(state) * 1.2;
            spawnHuman(state, t, pts[i] + Math.cos(a) * r, pts[i + 1] + Math.sin(a) * r);
          }
          if (place) state.events.push({ type: 'portiqueLargue', x: pts[i], y: pts[i + 1] }); // rien n'est largué au-delà de la foule : ni son ni impact
        }
        if (place && pts.length > 0) state.events.push({ type: 'debarquement', x: pts[0], y: pts[1], n: (pts.length / 2) * portiqueEscouade(k).length });
        delete h.pts;
        h.drops = k + 1;
        h.cd3 = 1; h.cd2 = P.decharge;
        fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'portique');
      }
    } else if (reste <= 0) {
      h.cd3 = 0; h.cd2 = P.charge;
    }
  }
  // marche : le champ de distance mène au cerveau ; arrêté une fois déchargé, et une fois arrivé à `arret` tuiles
  if (!portiqueDecharge(h) && dB > P.arret) {
    let tx = bx, ty = by;
    if (nextStep(state, h.x, h.y)) { tx = stepX; ty = stepY; }
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) {
      const step = Math.min(speed, d);
      const nx = h.x + (dx / d) * step, ny = h.y + (dy / d) * step;
      const bl = blockerAt(state, nx, ny, h.x, h.y);
      if (bl === 0 && (solid(state, nx, ny) || !solid(state, h.x, h.y))) { h.x = nx; h.y = ny; }
      else if (bl !== 0 && (state.tick + h.id) % 30 === 0) damageOrgan(state, bl, P.murs); // une paroi lui barre la route : il la ronge
    }
  }
  separate(occ, h, h.id, state, true);
}

/**
 * Excavatrice-pilleuse : absorption des dégâts reçus depuis le dernier passage. Blindage : la perte de vie est plafonnée par une réserve qui se remplit de maxHp * plafond
 * par seconde (le surplus est dissipé). En route ou roue baissée, elle ne garde que `blinde` de la perte ; roue bourrée (arrêtée), elle en subit `ouvert` fois.
 */
function excavatriceAbsorbe(h: Human): void {
  const E = BOSS.excavatrice;
  const prev = h.hp0 ?? h.hp;
  const flux = h.maxHp * E.plafond / TPS;
  const banque = Math.min(h.maxHp * E.plafond * E.banque, (h.bq ?? 0) + flux);
  let perte = prev - h.hp;
  if (perte > 0) {
    perte = Math.min(perte, banque);
    h.bq = banque - perte;
    h.hp = Math.min(h.maxHp, prev - perte * (excavatriceBourree(h) ? E.ouvert : E.blinde));
  } else h.bq = banque;
  h.hp0 = h.hp;
}

/** Excavatrice-pilleuse : les racines qui récoltent à moins de `rayon` tuiles de (x, y), les plus proches d'abord, au plus `racines`. Ordre déterministe. */
function excavatriceRacines(state: GameState, x: number, y: number): Segment[] {
  const E = BOSS.excavatrice;
  const out: { s: Segment; d: number; k: number }[] = [];
  const r = Math.ceil(E.rayon), cx = Math.floor(x), cy = Math.floor(y);
  for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
    const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
    if (d > E.rayon) continue;
    const k = tkey(tx, ty);
    const s = state.segments.get(k);
    if (s !== undefined && s.rooted && s.connected) out.push({ s, d, k });
  }
  out.sort((a, b) => a.d - b.d || a.k - b.k);
  return out.slice(0, E.racines).map((o) => o.s);
}

/**
 * Excavatrice-pilleuse : excavatrice à roue-pelle qui pille la récolte. Elle ne vient pas au cerveau : elle roule vers une racine qui récolte (la plus proche d'elle, puis
 * toujours plus près du cerveau : voir excavatriceCible), s'y plante et CREUSE (`creuse` tics, blindée) : les racines autour d'elle ne livrent plus rien, leur récolte part
 * dans sa benne un godet à la fois. Puis sa roue se BOURRE (`bourrage` tics : arrêtée, exposée), et elle repart vers la racine suivante. Elle ne blesse rien ni personne.
 * Phases (cd3) : 0 en route, 1 elle creuse, 2 roue bourrée, 3 départ (le temps de combat est écoulé : elle emporte sa benne).
 */
function excavatriceStep(state: GameState, h: Human, def: HumanDef, occ: Map<number, Mobile>, footSpeed: number): void {
  const E = BOSS.excavatrice;
  excavatriceAbsorbe(h);
  const b = state.brain;
  const bx = b.x + 0.5, by = b.y + 0.5;
  const dB = Math.hypot(bx - h.x, by - h.y);
  let speed = def.speed / TPS * footSpeed * (dB > E.transitDist ? E.transit : 1);
  if (h.slow !== undefined) speed *= 1 - STING.slow;
  if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse;
  const phase = h.cd3 ?? 0;
  if (phase !== 3 && (dB < E.engage || phase !== 0 || (h.bombs ?? 0) > 0) && (h.cdn = (h.cdn ?? E.tenue) - 1) <= 0) {
    h.cd3 = 3; h.goal = 0;
    state.events.push({ type: 'bossRepart', boss: h.type, x: h.x, y: h.y });
    return;
  }
  if (phase === 3) {
    // départ : cap droit loin du cerveau, puis elle disparaît avec sa benne (ni mort ni butin)
    const ex = h.x - bx, ey = h.y - by, el = Math.max(1e-6, Math.hypot(ex, ey));
    h.x += (ex / el) * speed * 1.5; h.y += (ey / el) * speed * 1.5;
    if (el > E.engage + 25) { state.humans.delete(h.id); fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true); }
    return;
  }
  if (phase === 1) {
    // elle creuse : les racines autour d'elle sont ensevelies (elles n'absorbent plus), et chaque godet leur prend ce qu'elles auraient récolté
    const racines = excavatriceRacines(state, h.x, h.y);
    for (const s of racines) if (s.absorbTimer < 2) s.absorbTimer = 2;
    if (--(h.cdp as number) <= 0) {
      h.cdp = E.godet;
      const k = h.drops ?? 0;
      h.drops = k + 1;
      const cuve = h.cuve ?? (h.cuve = E.matieres.map(() => 0));
      let place = E.benneMax - excavatriceTotal(h), pris = 0;
      for (const s of racines) {
        if (place <= 0) break;
        const m = excavatriceMatiere(state, s.x, s.y);
        if (m === null) continue;
        const got = takeFromNode(state, s.x, s.y, Math.min(place, excavatricePrise(k, m.absorbTicks)));
        if (got <= 0) continue;
        cuve[m.i] += got; place -= got; pris += got;
      }
      state.events.push({ type: 'excavGodet', x: h.x, y: h.y, n: pris });
    }
    if (--(h.cd2 as number) <= 0) {
      h.cd3 = 2; h.cd2 = E.bourrage;
      for (const s of racines) if (s.absorbTimer < E.bourrage) s.absorbTimer = E.bourrage; // ensevelies jusqu'à ce qu'elle reparte
      state.events.push({ type: 'excavBourrage', x: h.x, y: h.y });
      fx(state, 'mort', h.x, h.y, h.x, h.y, 10, true, 'excavatrice');
    }
    separate(occ, h, h.id, state, true);
    return;
  }
  if (phase === 2) {
    // roue bourrée : arrêtée, flèche relevée, exposée ; puis elle repart vers une racine plus proche du cerveau
    if (--(h.cd2 as number) <= 0) { h.cd3 = 0; h.goal = 0; h.st = 0; h.stuck = 0; h.sy = 1e9; }
    separate(occ, h, h.id, state, true);
    return;
  }
  // en route : la racine visée doit encore récolter ; sinon elle en choisit une autre (au plus près d'elle, jamais plus loin du cerveau que la précédente)
  if (h.goal === 1 && (state.tick + h.id) % 15 === 0) {
    const s = state.segments.get(tkey(Math.floor(h.bx as number), Math.floor(h.by as number)));
    if (s === undefined || !s.rooted || !s.connected) h.goal = 0;
  }
  // (encore loin, elle suit la route des humains vers le cerveau : elle ne choisit sa racine qu'en entrant dans la zone, à `portee + approche` tuiles de lui)
  if (h.goal !== 1 && dB <= E.portee + E.approche && (h.goal === 0 || (state.tick + h.id) % 60 === 0)) {
    const c = excavatriceCible(state, { x: h.x, y: h.y }, h.ba ?? E.portee);
    if (c !== null) {
      h.goal = 1; h.bx = c.x; h.by = c.y; h.st = 0; h.stuck = 0; h.sy = 1e9;
      state.events.push({ type: 'excavVise', x: h.x, y: h.y, tx: c.x, ty: c.y });
    } else h.goal = 2;
  }
  let tx = bx, ty = by, stop = E.arret;
  if (h.goal === 1) { tx = h.bx as number; ty = h.by as number; stop = E.atteinte; }
  const d = Math.hypot(tx - h.x, ty - h.y);
  if (h.goal !== 1 && dB < E.arret - 1) {
    // sans racine à prendre et trop près du cerveau (sa cible vient de disparaître en chemin) : elle recule jusqu'à `arret` tuiles avant de creuser à vide
    const ex = (h.x - bx) / Math.max(1e-6, dB), ey = (h.y - by) / Math.max(1e-6, dB);
    if (canStepBoss(state, h.x + ex * speed, h.y + ey * speed, h.x, h.y)) { h.x += ex * speed; h.y += ey * speed; separate(occ, h, h.id, state, true); return; }
  }
  if (d <= stop) {
    // plantée : la roue descend
    h.cd3 = 1; h.cd2 = E.creuse; h.cdp = E.godet; h.bombs = (h.bombs ?? 0) + 1;
    if (h.goal === 1) h.ba = Math.max(E.proche, Math.hypot(tx - bx, ty - by) - E.pas);
    state.events.push({ type: 'excavPlante', x: h.x, y: h.y });
    separate(occ, h, h.id, state, true);
    return;
  }
  if (h.goal === 1) {
    if ((h.st ?? 0) > 0) {
      // contournement : elle suit le champ de distance jusqu'à ce que le droit chemin se rouvre ; trop long, elle renonce à cette racine
      h.st = (h.st as number) + 1;
      if (d < (h.sy ?? 1e9) - 1.5 && canStepBoss(state, h.x + ((tx - h.x) / d) * 2, h.y + ((ty - h.y) / d) * 2, h.x, h.y)) { h.st = 0; h.stuck = 0; }
      else if ((h.st as number) > E.detour) { h.ba = Math.max(E.proche, Math.min(h.ba ?? E.portee, Math.hypot(tx - bx, ty - by) - 0.5)); h.goal = 0; h.st = 0; h.stuck = 0; h.sy = 1e9; }
    } else if (d < (h.sy ?? 1e9) - speed * 0.3) { h.sy = d; h.stuck = 0; }
    else if ((h.stuck = (h.stuck ?? 0) + 1) > E.stuckTicks) { h.st = 1; h.stuck = 0; }
  }
  let mx = tx, my = ty;
  if (((h.st ?? 0) > 0 || h.goal !== 1) && nextStep(state, h.x, h.y)) { mx = stepX; my = stepY; }
  const ex = mx - h.x, ey = my - h.y, el = Math.sqrt(ex * ex + ey * ey);
  if (el > 1e-6) {
    const st = Math.min(speed, el);
    const sx = (ex / el) * st, sy = (ey / el) * st;
    if (canStepBoss(state, h.x + sx, h.y + sy, h.x, h.y)) { h.x += sx; h.y += sy; }
    else if (canStepBoss(state, h.x + sx, h.y, h.x, h.y)) h.x += sx;
    else if (canStepBoss(state, h.x, h.y + sy, h.x, h.y)) h.y += sy;
    else if ((state.tick + h.id) % 30 === 0) {
      // une paroi lui barre la route : la roue la ronge (la paroi seulement)
      const bid = blockerAt(state, h.x + sx * 20, h.y + sy * 20, h.x, h.y) || blockerAt(state, h.x + sx * 20, h.y, h.x, h.y) || blockerAt(state, h.x, h.y + sy * 20, h.x, h.y);
      if (bid !== 0) damageOrgan(state, bid, E.murs);
    }
  }
  separate(occ, h, h.id, state, true);
}

/** Un organe du joueur tiré au hasard (rng.ts) parmi ceux qui sont finis, ou null. */
function organeAuHasard(state: GameState): { x: number; y: number; id: number } | null {
  let n = 0;
  for (const o of state.organs.values()) if (o.building === 0) n++;
  if (n === 0) return null;
  let k = Math.floor(rand(state) * n);
  for (const o of state.organs.values()) {
    if (o.building !== 0) continue;
    if (k-- === 0) return { x: o.x + 0.5, y: o.y + 0.5, id: o.id };
  }
  return null;
}

/**
 * Zeppelin-forteresse : vole très lentement jusqu'au-dessus du cerveau et dérive en cercle autour de lui. Quatre capacités, portées
 * par ses nacelles : tapis de bombes (alerte au sol 1,5 s), parachutistes, projecteur (organes éclairés plus fragiles), canons.
 */
function zeppelinStep(state: GameState, h: Human, def: HumanDef, enemy: number): void {
  const Z = BOSS.zeppelin;
  zeppelinAbsorbe(state, h);
  const b = state.brain, br = b.r ?? 1;
  const bxc = b.x + 0.5, byc = b.y + 0.5;
  // trajectoire : tout droit vers le cerveau, puis une orbite lente autour de lui
  const dxb = bxc - h.x, dyb = byc - h.y;
  const db = Math.sqrt(dxb * dxb + dyb * dyb);
  const spd = def.speed / TPS * (h.slow !== undefined ? 1 - STING.slow : 1);
  if (db > Z.orbite + 3) {
    h.x += (dxb / db) * Math.min(spd, db); h.y += (dyb / db) * Math.min(spd, db);
  } else {
    const a = (state.tick / Z.tour) * Math.PI * 2 + (h.id % 7);
    const tx = bxc + Math.cos(a) * Z.orbite, ty = byc + Math.sin(a) * Z.orbite;
    const dx = tx - h.x, dy = ty - h.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) { const st = Math.min(spd, d); h.x += (dx / d) * st; h.y += (dy / d) * st; }
  }
  const near = db < 26;

  // parachutistes : de petites escouades qui atterrissent près du cerveau, derrière les défenses
  if (zeppelinCapacite(h, 1)) {
    if ((h.cd2 ?? 0) > 0) h.cd2 = (h.cd2 as number) - 1;
    else if (near && (h.drops ?? 0) < Z.dropMax && state.humans.size < PATROL_HUMAN_CAP) {
      h.cd2 = Z.dropEvery;
      h.drops = (h.drops ?? 0) + 1;
      const a0 = rand(state) * Math.PI * 2;
      for (let i = 0; i < Z.dropN; i++) {
        const a = a0 + (i - Z.dropN / 2) * 0.5, r = br + Z.dropMin + rand(state) * (Z.dropMax2 - Z.dropMin);
        const p = spawnHuman(state, i >= Z.dropN - Z.dropBurners ? 'incinerateur' : 'soldat', bxc + Math.cos(a) * r, byc + Math.sin(a) * r);
        p.par = Z.descent;
      }
      state.events.push({ type: 'zepParachutes', x: h.x, y: h.y, n: Z.dropN });
    }
  }

  // tapis de bombes : alerte (ombres au sol), puis une ligne de bombes
  if ((h.bombs ?? 0) > 0) {
    if ((h.al ?? 0) > 0) h.al = (h.al as number) - 1;
    else if (h.cooldown <= 0) {
      h.cooldown = Z.bombTics;
      const i = Z.bombs - (h.bombs as number);
      h.bombs = (h.bombs as number) - 1;
      const px = (h.bx as number) + Math.cos(h.ba as number) * Z.bombGap * i, py = (h.by as number) + Math.sin(h.ba as number) * Z.bombGap * i;
      blastStructures(state, px, py, Z.bombRadius, Z.bombDamage * enemy, 0, false);
      const cd = Z.bombCreature * enemy;
      within(cGrid, px, py, Z.bombRadius, (c) => { c.hp -= cd; });
      if (Math.max(Math.abs(px - bxc), Math.abs(py - byc)) <= br + 0.5 + Z.bombRadius * 0.5) damageBrain(state, Z.bombDamage * 0.3 * enemy);
      fx(state, 'flamme', px, py, px, py, 14, true);
      state.events.push({ type: 'bossBombe', x: px, y: py, r: Z.bombRadius });
    }
  } else if (zeppelinCapacite(h, 0)) {
    if ((h.cd3 ?? 0) > 0) h.cd3 = (h.cd3 as number) - 1;
    else if (near) {
      h.cd3 = Z.bombEvery;
      const t = organeAuHasard(state);
      const cx = (t === null ? bxc : t.x) + (rand(state) - 0.5) * 3, cy = (t === null ? byc : t.y) + (rand(state) - 0.5) * 3;
      const a = rand(state) * Math.PI;
      const half = (Z.bombs - 1) * Z.bombGap / 2;
      h.bx = cx - Math.cos(a) * half; h.by = cy - Math.sin(a) * half; h.ba = a;
      h.bombs = Z.bombs; h.al = Z.alert;
      state.events.push({ type: 'zepAlerte', x: h.bx, y: h.by, a, n: Z.bombs });
    }
  }

  // projecteur : le cône suit un organe, puis un autre ; ce qu'il éclaire encaisse davantage pendant quelques secondes
  if (zeppelinCapacite(h, 2)) {
    if ((h.cdp ?? 0) > 0) h.cdp = (h.cdp as number) - 1;
    else {
      h.cdp = Z.spotEvery;
      const t = near ? organeAuHasard(state) : null;
      h.st = t === null ? 0 : t.id;
    }
    const o = h.st ? state.organs.get(h.st) : undefined;
    const gx = o === undefined ? bxc : o.x + 0.5, gy = o === undefined ? byc : o.y + 0.5;
    const sx = h.sx ?? h.x, sy = h.sy ?? h.y;
    const dx = gx - sx, dy = gy - sy, d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) { const st = Math.min(Z.spotSpeed, d); h.sx = sx + (dx / d) * st; h.sy = sy + (dy / d) * st; } else { h.sx = sx; h.sy = sy; }
    if (near && (state.tick + h.id) % 10 === 0) {
      const r2 = Z.spot * Z.spot, ux = h.sx as number, uy = h.sy as number;
      for (const og of state.organs.values()) {
        const ex = og.x + 0.5 - ux, ey = og.y + 0.5 - uy;
        if (ex * ex + ey * ey <= r2) og.lit = state.tick + Z.litTicks;
      }
    }
  } else { delete h.sx; delete h.sy; }

  // canons des nacelles : un obus sur l'organe le plus proche à portée
  if (zeppelinCapacite(h, 3)) {
    if ((h.cdn ?? 0) > 0) h.cdn = (h.cdn as number) - 1;
    else if (near) {
      let best = 0, bs = Z.gunRange * Z.gunRange;
      for (const o of state.organs.values()) {
        const dx = o.x + 0.5 - h.x, dy = o.y + 0.5 - h.y, d2 = dx * dx + dy * dy;
        if (d2 < bs) { bs = d2; best = o.id; }
      }
      if (best === 0) h.cdn = 15;
      else {
        h.cdn = Z.gunEvery;
        const o = state.organs.get(best) as { x: number; y: number };
        fx(state, 'tir', h.x, h.y, o.x + 0.5, o.y + 0.5, 12, true, 'zeppelin');
        state.events.push({ type: 'bossCanon', x: h.x, y: h.y, tx: o.x + 0.5, ty: o.y + 0.5 });
        damageOrgan(state, best, Z.gunDamage * enemy);
      }
    }
  }
}

/**
 * Convoi de ravitaillement : un membre roule le long de la route du convoi, de point de passage en point de passage,
 * sans chercher le combat. Les camions ne tirent pas ; l'escorte riposte aux créatures à sa portée sans s'arrêter.
 * Arrivé près du bout de la route, le membre disparaît (voir convoyArrived).
 */
function convoyTick(state: GameState, h: Human, def: HumanDef, enemy: number, occ: Map<number, Mobile>): void {
  const cur = state.convoi?.cur;
  if (cur === undefined || cur.id !== h.conv) { state.humans.delete(h.id); return; } // un convoi oublié (ancienne sauvegarde)
  if (def.damage > 0 && h.cooldown <= 0) {
    const c = nearest(cGrid, h.x, h.y, def.range, humanHitsAir(def) ? undefined : onGround);
    if (c !== null) {
      h.cooldown = def.cooldown;
      fx(state, 'tir', h.x, h.y, c.x, c.y, 6, true);
      c.hp -= def.damage * enemy;
    }
  }
  const route = cur.route;
  const last = route.length - 1;
  let wp = Math.min(h.wp ?? 1, last);
  while (wp < last && Math.hypot(route[wp].x - h.x, route[wp].y - h.y) < CONVOI.reach) wp++;
  h.wp = wp;
  const end = route[last];
  if (Math.hypot(end.x - h.x, end.y - h.y) < CONVOI.arrive) { convoyArrived(state, h); return; }
  const speed = CONVOI.speed / TPS;
  const dx = route[wp].x - h.x, dy = route[wp].y - h.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 1e-6) {
    const step = Math.min(speed, d);
    const sx = (dx / d) * step, sy = (dy / d) * step;
    if (canStep(state, h.x + sx, h.y + sy, h.x, h.y)) { h.x += sx; h.y += sy; h.jam = 0; }
    else {
      if (canStep(state, h.x + sx, h.y, h.x, h.y)) h.x += sx;
      else if (canStep(state, h.x, h.y + sy, h.x, h.y)) h.y += sy;
      // bloqué (paroi du joueur, coin de roche) : au bout d'un moment, on vise le point suivant
      h.jam = (h.jam ?? 0) + 1;
      if (h.jam > CONVOI.jamTicks && wp < last) { h.wp = wp + 1; h.jam = 0; }
    }
  }
  separate(occ, h, h.id, state, true);
}

function tickHumans(state: GameState): void {
  const enemy = planetScale(state).enemy;
  // sim-03 : Ronces (thorns) et Tapis gluant (slow)
  const thorns = state.evo.mods.thorns ?? 0;
  const ronces = adnRonces(state.evo.mods);
  const slow = state.evo.mods.slow ?? 0;
  // sim-08 : sol spongieux (marais), crue, tempête de poussière (vision réduite, rien ne vole)
  const footSpeed = (biomeRules(state).humanSpeed ?? 1) * weatherMult(state, 'humanSpeed');
  const sight = weatherMult(state, 'vision') * defiMult(state, 'vision');
  const grounded = weatherMult(state, 'fly') === 0;
  const verglas = biomeRules(state).glace === true; // banquise : plaques de glace
  const marais = biomeRules(state).vase === true; // marais toxique : vase qui ralentit, brouillard qui raccourcit les tirs
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const occ = new Map<number, Mobile>();
  let front = -1; // brouilleur : distance au cerveau de l'humain le plus avancé, calculée au premier besoin du tic
  for (const h of state.humans.values()) {
    if (h.hp <= 0) continue;
    if (grounded && HUMANS[h.type].flying) { separate(occ, h, h.id, state, false); continue; } // il attend la fin de la tempête
    // repli : le temps de l'assaut écoulé, il s'en va (ni tué, ni dépouille)
    if (h.ttl === undefined) h.ttl = WAVES.stayTicks;
    if (--h.ttl <= 0) {
      state.humans.delete(h.id);
      fx(state, 'mort', h.x, h.y, h.x, h.y, 8, true);
      continue;
    }
    // Kraken des lacs : un tentacule le tient, il ne bouge ni ne tire jusqu'à la fin de la prise
    if (h.pris !== undefined) { if (state.tick < h.pris) continue; delete h.pris; }
    const def = HUMANS[h.type];
    const x0 = h.x, y0 = h.y;
    if (h.cooldown > 0) h.cooldown--;
    if (h.slow !== undefined && --h.slow <= 0) delete h.slow; // nuée : fin du ralentissement
    if (h.gel !== undefined && --h.gel <= 0) delete h.gel; // Reine des tempêtes : fin du gel
    if (h.mark !== undefined && --h.mark <= 0) delete h.mark; // libellule irisée : fin de la marque
    if (h.brule !== undefined) { h.hp -= MEDUSE.burn.dps / TPS; if (--h.brule <= 0) delete h.brule; } // méduse : brûlure des filaments
    // sim-06 : le sondage « loin du réseau » est oublié de temps en temps (recalculé à la demande)
    if (h.far !== undefined && (state.tick + h.id) % FAR_REFRESH === 0) h.far = undefined;
    const role = def.role;
    if (h.conv !== undefined) { convoyTick(state, h, def, enemy, occ); continue; } // convoi de ravitaillement
    if (h.frag !== undefined) { escouadeTick(state, h); continue; } // pluie de météores : escouade vers un fragment céleste
    if (h.par !== undefined) { if (--h.par <= 0) delete h.par; continue; } // parachutiste du Zeppelin : il descend, puis se bat
    // sim-02 : un convoi disparaît (sans mort ni butin) en arrivant à destination
    if (h.dest !== undefined && Math.hypot(h.dest.x - h.x, h.dest.y - h.y) < WAVES.incidents.convoi.arrive) {
      state.humans.delete(h.id);
      continue;
    }
    if (role !== undefined) {
      if (role === 'barge') { bargeStep(state, h, def); continue; }
      if (role === 'croiseur') { croiseurStep(state, h, def, enemy); continue; }
      if (role === 'zeppelin') { zeppelinStep(state, h, def, enemy); continue; }
      if (role === 'gyrodyne') { gyrodyneStep(state, h, def, enemy); continue; }
      if (role === 'phare') { phareStep(state, h, def, enemy, occ, footSpeed); continue; }
      if (role === 'pompe') { pompeStep(state, h, def, occ, footSpeed); continue; }
      if (role === 'regie') { regieStep(state, h, def, occ, footSpeed); continue; }
      if (role === 'portique') { portiqueStep(state, h, def, occ, footSpeed); continue; }
      if (role === 'excavatrice') { excavatriceStep(state, h, def, occ, footSpeed); continue; }
      if (role === 'moissonneuse') { moissonneuseStep(state, h, def, enemy, occ, footSpeed); continue; }
      if (role === 'rouleau') { rouleauStep(state, h, def, enemy, occ, footSpeed); continue; }
      if (role === 'mecha') mechaCannon(state, h);
      if (role === 'sapeur' && sapperBlast(state, h, def, enemy)) continue;
      if (role === 'artilleur' && artilleryPinned(state, h, def)) { separate(occ, h, h.id, state, true); continue; }
      // brouilleur : sans arme, il reste en retrait derrière l'humain à pied le plus avancé, sinon il marche vers le cerveau
      if (role === 'brouilleur') {
        if (front < 0) front = frontHumains(state, bx, by);
        if (doitAttendre(h, front, bx, by)) { separate(occ, h, h.id, state, true); continue; }
      }
    }

    if (h.target && !locate(state, h.target, h.x, h.y)) { h.target = null; h.retarget = 0; }
    if (--h.retarget <= 0) {
      h.retarget = RETARGET;
      let vision = (def.vision ?? VISION) * sight;
      if (role === 'eclaireur' && h.goal !== -1) {
        let g = h.goal === undefined ? undefined : state.segments.get(h.goal);
        if (g === undefined || !g.connected) {
          chooseGoal(state, h);
          g = (h.goal ?? -1) >= 0 ? state.segments.get(h.goal as number) : undefined;
        }
        // en route, il ne tranche que ce qu'il frôle ; arrivé près de sa ligne, il cherche
        if (g !== undefined && Math.hypot(g.x + 0.5 - h.x, g.y + 0.5 - h.y) > vision) vision = def.range;
      }
      h.target = role === 'brouilleur' ? null : findTarget(state, h.x, h.y, vision, role === undefined ? T_ALL : targetMode(h, def), humanHitsAir(def), humanHitsAir(def) || def.flying);
      // Fanal allumé : il détourne les humains à portée de leur cible (le fanal devient leur cible)
      if (fanauxTic.length > 0 && role !== 'brouilleur') { const fa = fanalProche(fanauxTic, h.x, h.y); if (fa !== null) h.target = { kind: 'organe', id: fa.id }; }
      // Arbre-monde : cible prioritaire des humains qui s'en approchent, et de ceux de l'assaut spécial
      if (state.arbre !== undefined) { const ref = arbreRef(state, h); if (ref !== null) h.target = ref; }
      // chasseur de colosses : une méga-bibitte à portée de vue passe avant tout le reste
      if (role === 'harponneur') {
        const m = nearest(cGrid, h.x, h.y, vision, isMega);
        if (m) h.target = { kind: 'creature', id: m.id };
      }
      // lance-filets : une créature volante à portée de vue passe avant tout le reste
      if (role === 'dca') {
        const f = nearest(cGrid, h.x, h.y, vision, isWinged);
        if (f) h.target = { kind: 'creature', id: f.id };
      }
      // escadrille : le scarabée-bombardier est la cible prioritaire de tout ce qui tire en l'air
      if (bomberAlive && (role === 'dca' || humanHitsAir(def))) {
        const b = nearest(cGrid, h.x, h.y, vision, isBomber);
        if (b) h.target = { kind: 'creature', id: b.id };
      }
      // sim-07 : la contre-attaque de la forteresse marche sur le camp (l'organe visé, puis le plus proche)
      if (h.target === null && h.hunt !== undefined) {
        if (!state.organs.has(h.hunt)) h.hunt = nearestOrgan(state, h.x, h.y, CONQUEST.fortressPhases.counterReach) || undefined;
        if (h.hunt !== undefined) h.target = { kind: 'organe', id: h.hunt };
      }
    }

    let gx = bx, gy = by, inRange = false;
    if (h.target && locate(state, h.target, h.x, h.y)) {
      gx = tgX; gy = tgY;
      inRange = tgD <= (marais && !def.flying ? def.range * porteeBrouillard(state, h.x, h.y) : def.range);
    }

    if (inRange && h.target) {
      if (h.cooldown <= 0) {
        h.cooldown = def.cooldown;
        // banquise : sur la glace, il glisse et tire à côté (le tir part, mais ne touche rien)
        if (verglas && !def.flying && glaceAt(state.seed, state.planet, Math.floor(h.x), Math.floor(h.y))
          && hash2(h.id * 7 + 3, state.tick, 91) < GLACE.rate) {
          fx(state, h.type === 'incinerateur' || role === 'mecha' || role === 'lanceflammes' ? 'flamme' : 'tir', h.x, h.y, gx + (hash2(h.id, state.tick, 92) - 0.5) * 3, gy + (hash2(h.id, state.tick, 93) - 0.5) * 3, 6, true);
        } else if (role === 'lanceflammes') {
          // cône de flammes : toutes les créatures au sol devant lui brûlent, le terrain s'enflamme ; une structure visée souffre peu
          const bout = salve(state, h, enemy, gx, gy, voisinsCreatures);
          fx(state, 'flamme', h.x, h.y, bout.x, bout.y, def.cooldown, true, 'lanceflammes');
          if (h.target.kind === 'segment' || h.target.kind === 'organe') strike(state, h.target, def.damage * enemy, def.vsStructure);
        } else if (role === 'artilleur') {
          // obus lent : pleins dégâts à l'organe visé, un éclat aux organes et segments voisins
          fx(state, 'tir', h.x, h.y, gx, gy, TACTICS.artilleur.fxTtl, true, 'artilleur');
          const dmg = def.damage * enemy;
          const skip = h.target.kind === 'organe' ? h.target.id : 0;
          strike(state, h.target, dmg, def.vsStructure);
          blastStructures(state, gx, gy, def.splash ?? 1.2, dmg * TACTICS.artilleur.splashFrac, skip, false);
        } else {
          fx(state, h.type === 'incinerateur' || role === 'mecha' ? 'flamme' : 'tir', h.x, h.y, gx, gy, 6, true);
          if (role === 'mecha') {
            // lance-flammes géant : tout ce qui est près du boss brûle (créatures au sol, tentacules et organes voisins)
            const fd = def.damage * enemy;
            within(cGrid, h.x, h.y, def.range, (c) => { if (onGround(c)) c.hp -= fd * BOSS.mecha.flameCreature; });
            blastStructures(state, gx, gy, def.splash ?? 2, fd * 0.5, h.target.kind === 'organe' ? h.target.id : 0, false);
          }
          // sim-03 : Ronces, Écorce urticante : frapper un tentacule de près fait mal
          if (thorns > 0 && h.target.kind === 'segment' && tgD <= THORNS_REACH && !def.flying) h.hp -= thorns;
          // ADN : ronces des Carapaces, frapper une paroi de près fait mal aussi
          if (ronces > 0 && h.target.kind === 'organe' && tgD <= THORNS_REACH && !def.flying && state.organs.get(h.target.id)?.type === 'paroi') h.hp -= ronces;
          // libellule irisée : le tir peut la rater (tirage déterministe), ni dégâts ni filet
          const visee = h.target.kind === 'creature' ? state.creatures.get(h.target.id) : undefined;
          if (visee === undefined || !tirEsquive(state, h, visee)) {
            let dmg = def.damage * enemy;
            if (pharesLum.length > 0 && lumiereSur(pharesLum, h.x, h.y) !== null) dmg *= BOSS.phare.bonus; // dans le faisceau de la Tour-phare, l'escorte frappe plus fort
            if (regiesOrdres.length > 0 && !estBoss(h.type) && lumiereSur(regiesOrdres, h.x, h.y) !== null) dmg *= BOSS.regie.bonus; // dans la zone d'une Régie-antenne déployée, l'escorte coordonnée frappe plus fort
            if (def.vsAir !== undefined && h.target.kind === 'creature') {
              // lance-filets : très fort contre ce qui vole, et le filet cloue la créature au sol (sauf les méga-bibittes)
              const c = state.creatures.get(h.target.id);
              if (c !== undefined && CREATURES[c.type].flying === true) {
                dmg *= def.vsAir;
                if (def.net !== undefined && CREATURES[c.type].mega !== true) {
                  if (c.net === undefined) { fx(state, 'filet', h.x, h.y, c.x, c.y, 14, true); state.events.push({ type: 'filet', x: c.x, y: c.y }); }
                  c.net = Math.max(1, Math.round(def.net * Math.max(0.2, 1 - state.evo.mods.netShort))); // Ailes puissantes : filets plus courts
                }
              }
            }
            if (def.vsMega !== undefined && h.target.kind === 'creature') {
              // chasseur de colosses : très fort contre une méga-bibitte, dont le câble du harpon ralentit la marche ; faible sinon
              const c = state.creatures.get(h.target.id);
              if (c !== undefined && CREATURES[c.type].mega === true) {
                dmg *= def.vsMega;
                if (def.harpon !== undefined) {
                  c.harpon = def.harpon.ticks;
                  fx(state, 'harpon', h.x, h.y, c.x, c.y, HARPON_FX, true);
                }
              } else dmg *= def.vsLight ?? 1;
            }
            strike(state, h.target, dmg, def.vsStructure);
          }
        }
      }
    } else {
      let speed = def.speed / TPS;
      if (h.slow !== undefined) speed *= 1 - STING.slow; // nuée : humain piqué
      if (h.gel !== undefined) speed *= TEMPETE.gel.vitesse; // éclair givré de la Reine des tempêtes
      if (footSpeed !== 1 && !def.flying) speed *= footSpeed;
      if (verglas && !def.flying && glaceAt(state.seed, state.planet, Math.floor(h.x), Math.floor(h.y))) speed *= GLACE.vitesse;
      if (marais && !def.flying && vaseAt(state.seed, state.planet, Math.floor(h.x), Math.floor(h.y))) speed *= TOXIQUE.vase.humain; // marais toxique : la vase
      if (slow > 0 && !def.flying && state.tapis.has(tkey(Math.floor(h.x), Math.floor(h.y)))) speed *= Math.max(0, 1 - slow);
      if (h.dest !== undefined && !h.target) {
        // convoi : tout droit vers sa destination, sans s'occuper du joueur tant qu'on ne le gêne pas
        convoyStep(state, h, speed);
        separate(occ, h, h.id, state, true);
        continue;
      }
      if (role === 'eclaireur' && !h.target && h.goal !== undefined && h.goal >= 0) {
        // l'éclaireur file tout droit vers la ligne lointaine qu'il veut couper
        scoutStep(state, h, speed);
        separate(occ, h, h.id, state, true);
        continue;
      }
      // à pied, on suit le champ de distance vers le cerveau (il contourne l'eau, la roche et les parois) ;
      // une cible en vue se rejoint tout droit, tant que le terrain et les parois le permettent
      const ground = !def.flying;
      let field = ground && (!h.target || h.target.kind === 'cerveau');
      let nx = h.x, ny = h.y;
      if (!field) {
        const dx = gx - h.x, dy = gy - h.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1e-6) {
          const step = Math.min(speed, d);
          nx = h.x + (dx / d) * step; ny = h.y + (dy / d) * step;
        }
        // la cible est derrière de l'eau, de la roche, ou une paroi qu'on peut contourner : on reprend le chemin
        if (ground && (!solid(state, nx, ny) || (blockerAt(state, nx, ny, h.x, h.y) !== 0 && pathOpen(state, h.x, h.y)))) {
          h.target = null; h.retarget = RETARGET;
          field = true;
        }
      }
      if (field) {
        nx = h.x; ny = h.y;
        let tx = bx, ty = by;
        if (nextStep(state, h.x, h.y)) { tx = stepX; ty = stepY; }
        const dx = tx - h.x, dy = ty - h.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1e-6) {
          const step = Math.min(speed, d);
          nx = h.x + (dx / d) * step; ny = h.y + (dy / d) * step;
          // hors du champ (très loin, monde sans grille) : tout droit, mais jamais dans l'eau
          if (!solid(state, nx, ny) && solid(state, h.x, h.y)) { nx = h.x; ny = h.y; }
        }
      }
      if (nx !== h.x || ny !== h.y) {
        const wall = def.flying ? 0 : blockerAt(state, nx, ny, h.x, h.y);
        if (wall) {
          // une paroi barre le passage : on s'en prend à elle (l'éclaireur, lui, ne s'attaque qu'aux lignes)
          if (role === 'eclaireur' && h.goal !== -1) { /* il attend, le champ le fera contourner */ }
          else if (role === 'brouilleur') { /* sans arme : il attend qu'on lui ouvre le passage */ }
          else if (!h.target || h.target.kind !== 'organe' || h.target.id !== wall) h.target = { kind: 'organe', id: wall };
        } else { h.x = nx; h.y = ny; }
      }
    }
    separate(occ, h, h.id, state, !def.flying);
    // mécha : un pas qui fait trembler le sol, tous les stepEvery tics de marche
    if (role === 'mecha' && (h.x !== x0 || h.y !== y0) && --(h.cd3 as number) <= 0) {
      h.cd3 = BOSS.mecha.stepEvery;
      state.events.push({ type: 'bossPas', x: h.x, y: h.y });
    }
  }
}

// ---------------------------------------------------------------- avant-postes
/** Vrai si le cerveau ou un segment relié est à moins de `range` de (x,y). */
function infestationNear(state: GameState, x: number, y: number, range: number): boolean {
  const r2 = range * range;
  let dx = state.brain.x + 0.5 - x, dy = state.brain.y + 0.5 - y;
  const reach = range + (state.brain.r ?? 1);
  if (dx * dx + dy * dy < reach * reach) return true;
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    dx = s.x + 0.5 - x; dy = s.y + 0.5 - y;
    if (dx * dx + dy * dy < r2) return true;
  }
  return false;
}

/** Fait sortir `n` humains autour d'une structure ; `elite` : des marcheurs au lieu des soldats. */
function sortie(state: GameState, p: Outpost, n: number, burners: number, walkers: number, titan: boolean): void {
  const px = p.x + 0.5, py = p.y + 0.5;
  for (let i = 0; i < n; i++) {
    const a = rand(state) * Math.PI * 2, r = 1.5 + rand(state) * 2.5;
    const type: HumanId = titan && i === 0 ? 'titan' : i < walkers ? 'marcheur' : i < walkers + burners ? 'incinerateur' : 'soldat';
    spawnHuman(state, type, px + Math.cos(a) * r, py + Math.sin(a) * r);
  }
}

// ---------------------------------------------------------------- garnison finie et phases (sim-07)
/** Points de réserve que coûte un homme de ce type sorti en garnison. */
const garrisonWeight = (type: HumanId): number => CONQUEST.garrisonPool.weight[type] ?? 1;

/**
 * Sortie de garnison puisée dans la réserve : la composition voulue (titan, marcheurs,
 * incinérateurs, soldats) est payée dans cet ordre ; ce que la réserve ne peut plus payer sort
 * en soldats (1 point), jusqu'à épuisement exact. Événement 'garnisonVide' quand elle tombe à 0.
 */
function garrisonSortie(state: GameState, p: Outpost, n: number, burners: number, walkers: number, titan: boolean): void {
  const kind = p.kind === 'forteresse' ? 'forteresse' : 'bastion';
  let reserve = p.reserve ?? garrisonMax(state, kind);
  if (reserve <= 0) return;
  const px = p.x + 0.5, py = p.y + 0.5;
  for (let i = 0; i < n && reserve > 0; i++) {
    let type: HumanId = titan && i === 0 ? 'titan' : i < walkers ? 'marcheur' : i < walkers + burners ? 'incinerateur' : 'soldat';
    if (garrisonWeight(type) > reserve) type = 'soldat';
    reserve -= Math.min(reserve, garrisonWeight(type));
    const a = rand(state) * Math.PI * 2, r = 1.5 + rand(state) * 2.5;
    spawnHuman(state, type, px + Math.cos(a) * r, py + Math.sin(a) * r);
  }
  p.reserve = reserve;
  if (reserve <= 0) state.events.push({ type: 'garnisonVide', x: p.x, y: p.y });
}

/**
 * Organe du joueur le plus proche de (x,y) à moins de r (revue des organes : peu nombreux, et
 * appelé rarement), ou 0.
 */
function nearestOrgan(state: GameState, x: number, y: number, r: number): number {
  let bd = r * r, id = 0;
  for (const o of state.organs.values()) {
    const dx = o.x + 0.5 - x, dy = o.y + 0.5 - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; id = o.id; }
  }
  return id;
}

/** La forteresse entre dans la phase `ph` (2 : contre-attaque vers le camp ; 3 : appel à l'aide). */
function enterPhase(state: GameState, p: Outpost, ph: 2 | 3): void {
  const F = CONQUEST.fortressPhases;
  state.events.push({ type: 'forteressePhase', phase: ph, x: p.x, y: p.y });
  const px = p.x + 0.5, py = p.y + 0.5;
  if (ph === 2) {
    // contre-attaque : un titan et des soldats qui marchent sur les organes les plus proches (le camp de siège)
    const goal = nearestOrgan(state, px, py, F.counterReach);
    const n = F.counter.titans + F.counter.soldiers;
    for (let i = 0; i < n; i++) {
      const a = rand(state) * Math.PI * 2, r = 1.5 + rand(state) * 2.5;
      const h = spawnHuman(state, i < F.counter.titans ? 'titan' : 'soldat', px + Math.cos(a) * r, py + Math.sin(a) * r);
      if (goal) { h.hunt = goal; h.target = { kind: 'organe', id: goal }; h.retarget = RETARGET; }
    }
    return;
  }
  // phase 3 : l'état-major appelle à l'aide, le prochain assaut est avancé (une seule fois)
  const w = state.waves;
  if (w.phase === 'calme') w.timer = Math.max(1, Math.floor(w.timer * F.calmCut));
  else w.hurry = true;
}

/** Vrai si au moins une méga-bibitte est en vie (déclencheur de la baliste lourde). */
function megaEnVie(state: GameState): boolean {
  for (const c of state.creatures.values()) if (c.hp > 0 && CREATURES[c.type].mega === true) return true;
  return false;
}

/**
 * Baliste lourde d'un bastion ou de la forteresse : forgée une fois pour toutes dès qu'une méga-bibitte vit (voir BALISTE),
 * elle tire rarement, très fort et de loin, sur la méga la plus proche. Ne touche rien d'autre.
 */
function tickBaliste(state: GameState, p: Outpost, px: number, py: number, mult: number, forge: boolean): void {
  if (p.baliste !== true) {
    if (!forge) return;
    p.baliste = true; p.baliCd = BALISTE.first;
    state.events.push({ type: 'baliste', x: p.x, y: p.y });
    return;
  }
  const cd = (p.baliCd ?? 0) - 1;
  if (cd > 0) { p.baliCd = cd; return; }
  const m = nearest(cGrid, px, py, BALISTE.range, isMega);
  if (!m) { p.baliCd = 15; return; } // rien en vue : on regarde de nouveau bientôt
  m.hp -= BALISTE.damage * mult;
  fx(state, 'harpon', px, py, m.x, m.y, HARPON_FX, true);
  p.baliCd = BALISTE.cooldown;
}

function tickOutposts(state: GameState): void {
  const boost = reprisalDamage(state);
  const enemy = planetScale(state).enemy;
  const forge = state.tick % BALISTE.check === 0 && megaEnVie(state);
  for (const p of state.outposts.values()) {
    if (p.hp <= 0) continue;
    const px = p.x + 0.5, py = p.y + 0.5;
    if (p.kind === 'bastion' || p.kind === 'forteresse') tickBaliste(state, p, px, py, boost * enemy, forge);
    const big = p.kind === 'bastion' ? CONQUEST.bastion : p.kind === 'forteresse' ? CONQUEST.fortress : null;
    const range = (big ? big.range : OUTPOST.range) * weatherMult(state, 'range');
    const damage = big ? big.damage * boost * enemy : OUTPOST.damage;
    const fortress = p.kind === 'forteresse';

    // sim-07 : la forteresse ouverte change de phase selon sa vie (jamais en arrière)
    if (fortress && !p.shielded) {
      const want = fortressPhaseOf(p.hp, p.maxHp);
      const cur = p.phase ?? 1;
      if (want > cur) {
        for (let ph = cur + 1; ph <= want; ph++) enterPhase(state, p, ph as 2 | 3);
        p.phase = want;
      }
    }
    const phase = fortress ? p.phase ?? 1 : 1;

    if (p.cooldown > 0) p.cooldown--;
    else {
      p.cooldown = big ? big.cooldown : OUTPOST.cooldown;
      const c = nearest(cGrid, px, py, range);
      if (c) {
        // phase 3 : les canons sont débordés, plus de tir de zone ; dès la phase 2, deux tirs par salve
        const splash = big && phase < 3 ? big.splash : 0;
        const shots = big ? (phase >= 2 ? Math.max(big.shots, CONQUEST.fortressPhases.shots) : big.shots) : 1;
        if (splash > 0) within(cGrid, c.x, c.y, splash, (o) => { o.hp -= damage; });
        else c.hp -= damage;
        // plusieurs canons : les suivants visent une autre créature encore debout
        for (let k = 1; k < shots; k++) {
          const d = nearest(cGrid, px, py, range, (o) => o !== c && o.hp > 0);
          if (!d) break;
          if (splash > 0) within(cGrid, d.x, d.y, splash, (o) => { o.hp -= damage; });
          else d.hp -= damage;
          fx(state, 'tir', px, py, d.x, d.y, 6, true);
        }
        fx(state, 'tir', px, py, c.x, c.y, 6, true);
      } else {
        const t = findStructure(state, px, py, range);
        if (t && locate(state, t, px, py)) {
          fx(state, 'tir', px, py, tgX, tgY, 6, true);
          strike(state, t, damage, 1);
        } else if (big) p.cooldown = 10; // rien en vue : on ne fouille pas la carte à chaque salve
      }
    }

    if (big) {
      const kind = fortress ? 'forteresse' : 'bastion';
      // garnison : elle sort quand l'infestation approche, tant qu'il lui reste des hommes
      if (--p.spawnTimer <= 0) {
        p.spawnTimer = big.garrisonTicks;
        if ((p.reserve ?? 1) > 0 && state.humans.size < PATROL_HUMAN_CAP
          && (nearest(cGrid, px, py, big.garrisonRange) !== null || infestationNear(state, px, py, big.garrisonRange))) {
          p.sorties = (p.sorties ?? 0) + 1;
          const n = big.garrison + reprisalLevel(state);
          garrisonSortie(state, p, n, Math.floor(n / 4), fortress ? Math.floor(n / 2) : Math.floor(n / 5),
            fortress && p.sorties % CONQUEST.fortress.titanEvery === 0);
        } else p.spawnTimer = 5 * TPS; // personne : on regarde de nouveau bientôt
      }
      // la réserve remonte lentement quand personne n'assiège
      p.regen = (p.regen ?? CONQUEST.garrisonPool.regenTicks) - 1;
      if (p.regen <= 0) {
        p.regen = CONQUEST.garrisonPool.regenTicks;
        const max = garrisonMax(state, kind);
        if ((p.reserve ?? max) < max && nearest(cGrid, px, py, big.garrisonRange) === null && !infestationNear(state, px, py, big.garrisonRange)) {
          p.reserve = (p.reserve ?? max) + 1;
        }
      }
      // patrouille régulière vers le cerveau
      p.patrolTimer = (p.patrolTimer ?? big.patrolTicks) - 1;
      if (p.patrolTimer <= 0) {
        p.patrolTimer = big.patrolTicks;
        // les patrouilles ne commencent qu'après le premier bastion détruit : c'est une représaille
        if (!p.shielded && (state.reprisal ?? 0) >= 1 && state.waves.number >= big.patrolFromWave && state.humans.size < PATROL_HUMAN_CAP) {
          sortie(state, p, big.patrol + reprisalLevel(state), 1, fortress ? 2 : 0, false);
        }
      }
      continue;
    }

    if (p.special !== undefined) continue; // l'antenne ne patrouille pas
    if (--p.spawnTimer <= 0) {
      p.spawnTimer = Math.round(OUTPOST.patrolTicks * (traitOf(state)?.patrol ?? 1)); // sim-08 : francs-tireurs
      if (state.waves.number >= OUTPOST.patrolFromWave && state.humans.size < PATROL_HUMAN_CAP && infestationNear(state, px, py, OUTPOST.patrolRange)) {
        const n = 2 + 2 * p.level;
        const burners = p.level >= 2 ? Math.min(n - 1, p.level - 1) : 0;
        for (let i = 0; i < n; i++) {
          const a = rand(state) * Math.PI * 2, r = 1.5 + rand(state) * 2;
          spawnHuman(state, i < burners ? 'incinerateur' : 'soldat', px + Math.cos(a) * r, py + Math.sin(a) * r);
        }
      }
    }
  }
}

/** Organe ou segment le plus proche dans le rayon (pour les avant-postes). */
function findStructure(state: GameState, x: number, y: number, r: number): TargetRef | null {
  if (state.segments.size === 0 && state.organAt.size === 0) return null;
  let best = r * r;
  let ref: TargetRef | null = null;
  const fx0 = Math.floor(x), fy0 = Math.floor(y), n = Math.ceil(r);
  const segIx = denseOf(state.segments), orgIx = denseOf(state.organAt);
  for (let ty = fy0 - n; ty <= fy0 + n; ty++) {
    for (let tx = fx0 - n; tx <= fx0 + n; tx++) {
      const dx = tx + 0.5 - x, dy = ty + 0.5 - y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= best) continue;
      const oid = orgIx.get(tx, ty);
      if (oid) { best = d2; ref = { kind: 'organe', id: oid }; }
      else if (segIx.get(tx, ty) !== undefined) { best = d2; ref = { kind: 'segment', key: tkey(tx, ty) }; }
    }
  }
  return ref;
}

// ---------------------------------------------------------------- représailles
/**
 * Un bastion tombe : les bastions restants et la forteresse se renforcent (vie courante
 * comprise), la forteresse s'ouvre si c'était le dernier, et une colonne de représailles
 * part aussitôt de la structure la plus proche encore debout.
 */
function bastionFell(state: GameState, fallen: Outpost): void {
  gain(state, CONQUEST.bastion.loot);
  const before = reprisalBoost(state);
  state.reprisal = (state.reprisal ?? 0) + 1;
  const grow = reprisalBoost(state) / before;
  let left = 0;
  let fortress: Outpost | null = null, nearestPost: Outpost | null = null, bd = Infinity;
  for (const p of state.outposts.values()) {
    if (p.hp <= 0 || (p.kind !== 'bastion' && p.kind !== 'forteresse')) continue;
    p.maxHp = Math.round(p.maxHp * grow);
    p.hp = Math.round(p.hp * grow);
    if (p.kind === 'bastion') left++; else fortress = p;
    const d = (p.x - fallen.x) * (p.x - fallen.x) + (p.y - fallen.y) * (p.y - fallen.y);
    // la colonne part d'un bastion s'il en reste, sinon de la forteresse
    if (p.kind === 'bastion' ? d < bd : nearestPost === null) { nearestPost = p; if (p.kind === 'bastion') bd = d; }
  }
  state.events.push({ type: 'bastionDetruit', x: fallen.x, y: fallen.y, restants: left });
  if (left === 0 && fortress !== null && fortress.shielded) {
    fortress.shielded = false;
    fortress.phase = 1; // même état qu'après un rechargement (save.ts), sans dépendre de `?? 1`
    state.events.push({ type: 'forteresseOuverte', x: fortress.x, y: fortress.y });
  }
  if (nearestPost !== null && state.humans.size < PATROL_HUMAN_CAP) {
    const n = CONQUEST.column.base + CONQUEST.column.perStep * (reprisalLevel(state) - 1);
    sortie(state, nearestPost, n, Math.floor(n / 4), state.reprisal >= 2 ? Math.floor(n / 5) : 0, false);
  }
}

// ---------------------------------------------------------------- morts
/** Vrai si la tuile est sur le tapis vivant ou à moins de CORPSE_REACH tuiles de lui (8 directions sondées). */
function nearTapis(state: GameState, x: number, y: number): boolean {
  const tapis = state.tapis;
  if (tapis.has(tkey(x, y))) return true;
  const reach = CORPSE_REACH * (state.evo.mods.corpseReach ?? 1); // sim-03 : Charognard
  for (let r = 2; r <= reach; r += 2) {
    const d = Math.round(r * 0.7);
    if (tapis.has(tkey(x + r, y)) || tapis.has(tkey(x - r, y)) || tapis.has(tkey(x, y + r)) || tapis.has(tkey(x, y - r))
      || tapis.has(tkey(x + d, y + d)) || tapis.has(tkey(x - d, y + d)) || tapis.has(tkey(x + d, y - d)) || tapis.has(tkey(x - d, y - d))) return true;
  }
  return false;
}

function cleanup(state: GameState): void {
  for (const h of state.humans.values()) {
    if (h.type === 'gyrodyne' && h.hp <= 0) gyroAbsorbe(h); // le blindage dissipe d'abord le surplus de ce tic
    if (h.type === 'moissonneuse' && h.hp <= 0) moissonAbsorbe(h);
    if (h.type === 'phare' && h.hp <= 0) phareAbsorbe(state, h);
    if (h.type === 'pompe' && h.hp <= 0) pompeAbsorbe(h);
    if (h.type === 'regie' && h.hp <= 0) regieAbsorbe(state, h);
    if (h.type === 'portique' && h.hp <= 0) portiqueAbsorbe(h);
    if (h.type === 'excavatrice' && h.hp <= 0) excavatriceAbsorbe(h);
    if (h.type === 'rouleau' && h.hp <= 0) rouleauAbsorbe(h); // les dégâts de ce tic passent d'abord par le blindage (ou la soupape)
    if (h.type === 'zeppelin' && h.hp <= 0) zeppelinAbsorbe(state, h); // les dégâts de ce tic vont d'abord aux nacelles
    if (h.hp > 0) continue;
    state.humans.delete(h.id);
    state.stats.humansKilled++;
    if (fanauxTic.length > 0 && fanalProche(fanauxTic, h.x, h.y) !== null) state.fanalTues = (state.fanalTues ?? 0) + 1; // haut fait : tué près d’un fanal allumé (compteur seul)
    if (eclipseEnCours(state)) state.eclipseTues = (state.eclipseTues ?? 0) + 1; // haut fait : tombé pendant une éclipse (compteur seul)
    if (h.type === 'brouilleur') state.brouilleursAbattus = (state.brouilleursAbattus ?? 0) + 1; // haut fait : brouilleur abattu (compteur seul)
    if (h.type === 'lancefilets' && eclaireParFusee(state, h.x, h.y)) state.tireursEteints = (state.tireursEteints ?? 0) + 1; // haut fait : abattu sous une fusée
    fx(state, 'mort', h.x, h.y, h.x, h.y, 12, true, h.type);
    if (h.type === 'lanceflammes') {
      // le réservoir dorsal explose : petite zone, créatures au sol, humains proches et un peu de structures
      const r = explosionReservoir(h, voisinsCreatures, voisinsHumains);
      blastStructures(state, h.x, h.y, r, LANCEFLAMMES.reservoir.structures, 0, false);
      fx(state, 'flamme', h.x, h.y, h.x, h.y, 16, true);
      state.events.push({ type: 'explosion', x: h.x, y: h.y });
    }
    if (HUMANS[h.type].boss === true) {
      // un boss tombé : grosse récompense en matières rares, versée tout de suite
      const reward = BOSS.reward[h.type as BossId];
      gain(state, reward);
      if (h.type === 'pompe') {
        // la cuve éclate : une bonne part du liquide volé retourne au stock
        const rendu: Cost = {};
        const cuve = pompeCuve(h);
        for (const k of Object.keys(cuve) as ItemId[]) rendu[k] = (cuve[k] as number) * BOSS.pompe.rendu;
        gain(state, rendu);
        state.events.push({ type: 'pompeRend', x: h.x, y: h.y, rendu });
      }
      if (h.type === 'excavatrice') {
        // la benne se renverse : toute la récolte détournée revient au stock
        const rendu: Cost = {};
        const benne = excavatriceBenne(h);
        for (const k of Object.keys(benne) as ItemId[]) rendu[k] = Math.round((benne[k] as number) * BOSS.excavatrice.rendu);
        gain(state, rendu);
        state.events.push({ type: 'excavRend', x: h.x, y: h.y, rendu });
      }
      if (h.type === 'zeppelin') lancerChute(state, h); // il s'embrase et s'écrase lentement
      (state.bossSlain ??= []).push(h.type);
      state.events.push({ type: 'bossTombe', boss: h.type, x: h.x, y: h.y, reward });
    }
    // tombé sur le tapis vivant : la dépouille est digérée sur place
    const onTapis = nearTapis(state, Math.floor(h.x), Math.floor(h.y));
    if (onTapis) {
      // sim-03 : Prédateur, Charognard (corpse plus grand), Symbiose (corpse à 0) ; Prédateur : le cerveau se nourrit (leech)
      const corpse = Math.max(0, state.evo.mods.corpse ?? 1) * weatherMult(state, 'corpse'); // sim-08 : pluie de cendres
      if (corpse > 0) deliver(state, 'biomasse', HUMANS[h.type].cost * CORPSE_BIOMASS * corpse);
      const leech = state.evo.mods.leech ?? 0;
      if (leech > 0 && state.brain.hp > 0) state.brain.hp = Math.min(state.brain.maxHp, state.brain.hp + leech);
    }
    if (h.conv !== undefined) convoyDied(state, h); // convoi de ravitaillement : le camion détruit verse son butin
    // sim-02 : le butin d'un convoi est récupéré sur le tapis, ou si une créature est là pour le ramasser
    if (h.loot !== undefined && (onTapis || nearest(cGrid, h.x, h.y, LOOT_CREATURE_REACH) !== null)) {
      gain(state, h.loot);
      const inc = state.waves.incident;
      if (!inc || inc.kind !== 'convoi' || !inc.looted) {
        if (inc && inc.kind === 'convoi') inc.looted = true;
        state.events.push({ type: 'convoiPille', x: h.x, y: h.y });
      }
    }
  }
  const burst = state.evo.mods.deathBurst ?? 0;
  for (const c of state.creatures.values()) {
    if (c.hp > 0) continue;
    state.creatures.delete(c.id);
    if (c.type === 'noctule' && state.nuitNoctules !== undefined) state.nuitNoctules.perdue = true; // haut fait : la nuit n'est plus sans perte
    fx(state, 'mort', c.x, c.y, c.x, c.y, 12, false, c.type);
    // sim-03 : Spores de mort, la créature éclate (les humains tués le seront au tic suivant)
    if (burst > 0) within(hGrid, c.x, c.y, BURST_RADIUS, (h) => { if (isGround(h)) h.hp -= burst; });
  }
  for (const p of state.outposts.values()) {
    if (p.shielded) { p.hp = p.maxHp; continue; } // sous bouclier : rien ne l'entame
    if (p.hp > 0) continue;
    state.outposts.delete(p.id);
    state.stats.outpostsDestroyed++;
    if ((p.kind === 'bastion' || p.kind === 'forteresse') && drapeauProche(state, p.x + 0.5, p.y + 0.5)) state.ralliementChutes = (state.ralliementChutes ?? 0) + 1; // haut fait : tombé sous un drapeau
    fx(state, 'mort', p.x + 0.5, p.y + 0.5, p.x + 0.5, p.y + 0.5, 20, true, p.kind ?? 'avant-poste');
    if (p.special !== undefined) outpostFell(state, p);
    else if (p.kind === 'bastion') bastionFell(state, p);
    else if (p.kind === 'forteresse') {
      gain(state, CONQUEST.fortress.loot);
      state.conquered = true;
      state.events.push({ type: 'planeteConquise', planet: state.planet });
    } else {
      gain(state, OUTPOST.loot, p.level * (traitOf(state)?.loot ?? 1)); // sim-08 : colonie minière
      state.events.push({ type: 'avantPosteDetruit', x: p.x, y: p.y });
    }
  }
}

// ---------------------------------------------------------------- tic
export function tickCombat(state: GameState): void {
  siegeMemo = null; inCombatTick = true;
  revealBurrowers(state);
  groundHumans = [];
  allHumans = [];
  for (const h of state.humans.values()) { allHumans.push(h); if (isGround(h)) groundHumans.push(h); }
  hGrid = buildGrid(allHumans);
  const surf: Creature[] = [];
  bomberAlive = false;
  for (const c of surfaced(state)) { surf.push(c); if (CREATURES[c.type].bombardier === true) bomberAlive = true; }
  cGrid = buildGrid(surf);

  fanauxTic = tickFanaux(state);
  for (const h of allHumans) if (h.type === 'phare' && h.hp > 0 && phareAllume(h) && h.sx !== undefined && h.sy !== undefined) pharesLum.push({ x: h.sx, y: h.sy, r: BOSS.phare.rayon });
  for (const h of allHumans) if (h.type === 'regie' && h.hp > 0 && regieDeployee(h)) regiesOrdres.push({ x: h.x, y: h.y, r: BOSS.regie.rayon });
  tickDefense(state);
  tickMeduses(state, allHumans);
  tickRuches(state, allHumans);
  tickVessies(state, allHumans);
  tickArche(state, allHumans);
  tickOuvrieres(state, allHumans);
  tickCreatures(state);
  if (state.bombes !== undefined || state.flaques !== undefined) tickEscadrille(state, allHumans, state.evo.mods.creatureDamage + state.evo.mods.venom);
  if (state.lances !== undefined) tickLances(state, allHumans);
  if (state.braises !== undefined) tickBraises(state, voisinsCreatures, planetScale(state).enemy);
  tickHumans(state);
  if (state.planet >= FUSEE.planete) tickFusees(state, allHumans, () => estNuit(state));
  tickOutposts(state);
  cleanup(state);
  suiviNuit(state);
  tickChutesZep(state);

  // rien ne doit survivre au tic hors de l'état
  hGrid = emptyGrid(); cGrid = emptyGrid(); groundHumans = []; allHumans = [];
  fanauxTic = []; pharesLum = []; regiesOrdres = [];
  siegeMemo = null; inCombatTick = false;
}
