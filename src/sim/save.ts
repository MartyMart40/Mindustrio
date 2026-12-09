import { assainirEscadrille } from './escadrille';
import { assainirBraises } from './lanceFlammes';
import { assainirBrouilleurs } from './brouilleur';
import { assainirMeduseCeleste } from './meduseCeleste';
import { assainirNoctules } from './noctule';
import { assainirFusees } from './fusee';
import { assainirEclipse } from './eclipse';
import { assainirLances } from './lanceCiel';
import { krakenSain } from './kraken';
import { tempeteSain } from './tempete';
import { nueeSaine } from './nueemere';
import { epargneSaine } from './epargne';
import { ralliementSain } from './ralliement';
import { assainirChutes } from './zeppelin';
import { BASE_MODS, BOSS, CREATURES, DIFFICULTIES, ORGANS, PALIERS_V, SERPENT, WAVES } from '../content/content';
import { fortressPhaseOf, garrisonMax, seedTargets } from './scale';
import { assainirVessies } from './vessie';
import { assainirFanaux } from './fanal';
import { assainirEntites, assainirNombres, stockSain } from './saveSain';
import { assainirBosses } from './saveBoss';
import { emptyStock } from './stock';
import type { Chunk, CreatureId, GameState, ItemId, Segment } from './types';
import { tkey } from './types';
import { growBrain, rebuildDerived } from './tentacles';
import { generateChunk, planetTargets } from './world';
import { migrateOldSave, migratePaliersV, seedFossils, seedSites } from './sites';

/**
 * Version du format. 2 : segments compactés (voir packSegments). Les sauvegardes de version 1
 * (segments en objets) se lisent toujours.
 */
export const SAVE_VERSION = 2;

// ---------------------------------------------------------------- segments compacts
/** Champs d'un segment, dans l'ordre du format compact (connected et organ sont dérivés). */
const SEG_FIELDS = 13;
const ITEM_CODES: ItemId[] = ['biomasse', 'minerai_fer', 'minerai_or', 'fer', 'or', 'methane', 'ichor', 'chitine', 'neurogel', 'adn'];
/** parent voisin codé par sa direction (-2..-5), -1 = le cerveau, sinon la clé brute. */
const PARENT_DIRS = [1, 0, -1, 0, 0, 1, 0, -1];

/** Tous les segments à plat : x, y, parent, hp, maxHp, flowed, level, paquet, progress, rooted, absorbTimer, rr, drapeau (0 rien, 1 auto, 2 liane aérienne, plus 4 pour une racine d'Arche volante). */
function packSegments(segs: Map<number, Segment>): number[] {
  const out: number[] = [];
  for (const g of segs.values()) {
    let par = g.parent;
    if (par !== -1) {
      for (let d = 0; d < 8; d += 2) if (par === tkey(g.x + PARENT_DIRS[d], g.y + PARENT_DIRS[d + 1])) { par = -2 - d / 2; break; }
    }
    out.push(g.x, g.y, par, g.hp, g.maxHp, g.flowed, g.level, g.item === null ? -1 : ITEM_CODES.indexOf(g.item),
      g.progress, g.rooted ? 1 : 0, g.absorbTimer, g.rr, (g.aerien === true ? 2 : g.auto === true ? 1 : 0) + (g.ancre === true ? 4 : 0));
  }
  return out;
}

function unpackSegments(v: number[]): Map<number, Segment> {
  const segs = new Map<number, Segment>();
  if (!Array.isArray(v)) return segs; // liste abîmée : plus de segments (le cerveau reste)
  for (let i = 0; i + SEG_FIELDS <= v.length; i += SEG_FIELDS) {
    const x = v[i], y = v[i + 1];
    // un segment dont la position ou la vie est abîmée (null, texte, NaN) est écarté ; les autres champs numériques reprennent une valeur sûre
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isFinite(v[i + 3]) || !Number.isFinite(v[i + 4]) || v[i + 4] <= 0) continue;
    const nb = (k: number, d: number): number => (Number.isFinite(v[i + k]) ? v[i + k] : d);
    let parent = v[i + 2];
    if (parent <= -2 && parent >= -5) {
      const d = (-2 - parent) * 2;
      parent = tkey(x + PARENT_DIRS[d], y + PARENT_DIRS[d + 1]);
    }
    const g: Segment = {
      x, y, parent: Number.isFinite(parent) ? parent : -1, hp: Math.min(v[i + 3], v[i + 4]), maxHp: v[i + 4], flowed: nb(5, 0), level: nb(6, 1),
      item: v[i + 7] < 0 ? null : ITEM_CODES[v[i + 7]] ?? null, progress: nb(8, 0), rooted: v[i + 9] === 1,
      absorbTimer: nb(10, 0), connected: false, organ: 0, rr: nb(11, 0),
    };
    const flag = v[i + 12];
    if ((flag & 3) === 1) g.auto = true;
    else if ((flag & 3) === 2) g.aerien = true;
    if ((flag & 4) !== 0) g.ancre = true;
    segs.set(tkey(x, y), g);
  }
  return segs;
}

/**
 * Sérialise l'état complet en texte JSON. Les morceaux ne sont pas stockés en
 * entier : on les régénère depuis la graine et on ne garde que les nœuds entamés.
 */
export function serialize(state: GameState): string {
  const chunks: [number, number, number[]][] = [];
  for (const c of state.chunks.values()) {
    const base = generateChunk(state.seed, c.cx, c.cy, state.planet);
    const diff: number[] = [];
    for (let i = 0; i < c.nodeAmount.length; i++) {
      if (c.nodeAmount[i] === base.nodeAmount[i] && c.nodeKind[i] === base.nodeKind[i]) continue;
      // un nœud dont le type a changé (fragment céleste posé par une pluie de météores) garde son type dans les bits hauts
      diff.push(i, c.nodeKind[i] !== base.nodeKind[i] && c.nodeKind[i] !== 0 ? c.nodeAmount[i] | (c.nodeKind[i] << 16) : c.nodeAmount[i]);
    }
    chunks.push([c.cx, c.cy, diff]);
  }
  const segments = { __t: 'Segs', v: packSegments(state.segments) };
  return JSON.stringify({ ...state, version: SAVE_VERSION, chunks, segments, tapis: 0, organAt: 0, events: [], fx: [] }, (_k, v) => {
    if (v instanceof Map) return { __t: 'Map', v: [...v.entries()] };
    if (v instanceof Set) return { __t: 'Set', v: [...v.values()] };
    return v;
  });
}

/** Reconstruit un état à partir du texte produit par serialize. Lance une erreur si invalide. */
export function deserialize(text: string): GameState {
  const raw = JSON.parse(text, (_k, v) => {
    if (v && typeof v === 'object' && '__t' in v) {
      if (v.__t === 'Map') return new Map(v.v);
      if (v.__t === 'Set') return new Set(v.v);
      if (v.__t === 'Segs') return unpackSegments(v.v);
    }
    return v;
  });
  if (!raw || typeof raw !== 'object' || (raw.version !== 1 && raw.version !== SAVE_VERSION) || !Number.isFinite(raw.seed)) {
    throw new Error('Sauvegarde incompatible');
  }
  raw.version = SAVE_VERSION;
  if (!Number.isFinite(raw.planet) || raw.planet < 1) raw.planet = 1; // planète abîmée : la première
  if (!Array.isArray(raw.chunks)) raw.chunks = [];
  const chunks = new Map<string, Chunk>();
  for (const entree of raw.chunks as unknown[]) {
    if (!Array.isArray(entree)) continue;
    const [cx, cy, diff] = entree as [number, number, number[]];
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Array.isArray(diff)) continue; // morceau abîmé : régénéré depuis la graine au besoin
    const c = generateChunk(raw.seed, cx, cy, raw.planet);
    for (let i = 0; i + 1 < diff.length; i += 2) {
      if (!Number.isInteger(diff[i]) || diff[i] < 0 || diff[i] >= c.nodeAmount.length || !Number.isFinite(diff[i + 1])) continue;
      const v = diff[i + 1], amount = v & 0xffff, kind = v >>> 16;
      c.nodeAmount[diff[i]] = amount;
      if (kind !== 0) c.nodeKind[diff[i]] = kind;
      if (amount === 0) c.nodeKind[diff[i]] = 0;
    }
    chunks.set(cx + ',' + cy, c);
  }
  const state = raw as GameState;
  state.chunks = chunks;
  // champs manquants (sauvegarde abîmée ou ancienne) : valeurs par défaut sûres
  const map = <K, V>(m: unknown): Map<K, V> => (m instanceof Map ? m as Map<K, V> : new Map<K, V>());
  state.segments = map(raw.segments);
  state.organs = map(raw.organs);
  state.animals = map(raw.animals);
  state.creatures = map(raw.creatures);
  state.humans = map(raw.humans);
  state.outposts = map(raw.outposts);
  assainirEntites(state); // entités tronquées, de type inconnu ou sans position : écartées
  // sim-07 : une sauvegarde d'avant la garnison finie reçoit une réserve pleine, et la forteresse ouverte la phase de sa vie
  for (const p of state.outposts.values()) {
    if (p.kind !== 'bastion' && p.kind !== 'forteresse') continue;
    if (!Number.isFinite(p.reserve)) p.reserve = garrisonMax(raw as GameState, p.kind);
    if (p.kind === 'forteresse' && p.phase === undefined && !p.shielded) p.phase = fortressPhaseOf(p.hp, p.maxHp);
  }
  state.growth = Array.isArray(raw.growth) ? raw.growth : [];
  // droit à l'erreur : absent des anciennes sauvegardes (rien n'y est plus annulable)
  if (!Number.isFinite(raw.intake)) delete state.intake;
  if (raw.young instanceof Map) state.young = raw.young; else delete state.young;
  state.tick = Number.isFinite(raw.tick) ? raw.tick : 0;
  state.rng = Number.isFinite(raw.rng) ? raw.rng : raw.seed | 0;
  let maxId = 0;
  for (const m of [state.organs, state.animals, state.creatures, state.humans, state.outposts] as Map<number, unknown>[]) for (const id of m.keys()) if (id > maxId) maxId = id;
  for (const job of state.growth) if (job.id > maxId) maxId = job.id;
  state.nextId = Number.isFinite(raw.nextId) && raw.nextId > maxId ? raw.nextId : maxId + 1;
  state.gameOver = raw.gameOver === true;
  const evo = raw.evo !== null && typeof raw.evo === 'object' ? raw.evo : {};
  state.evo = {
    stage: Number.isFinite(evo.stage) ? evo.stage : 1, done: Array.isArray(evo.done) ? evo.done : [], levels: evo.levels ?? {},
    mods: { ...BASE_MODS, ...evo.mods }, crossWater: evo.crossWater === true, crossRock: evo.crossRock === true,
  };
  const diff = DIFFICULTIES[raw.difficulty as keyof typeof DIFFICULTIES] ?? DIFFICULTIES.normal;
  state.waves = {
    number: 1, phase: 'calme', timer: Math.round(WAVES.firstDelay * diff.calm), dir: 0, alerte: 0, queue: [], spawnTimer: 0,
    ...(raw.waves !== null && typeof raw.waves === 'object' ? raw.waves : {}),
  };
  if (!Array.isArray(state.waves.queue)) state.waves.queue = [];
  // ancienne sauvegarde sans mechaDone : le Mécha est considéré venu une fois l'assaut 10 passé
  if (typeof state.waves.mechaDone !== 'boolean') state.waves.mechaDone = Number.isFinite(state.waves.number) && state.waves.number > 10;
  if (!raw.brain || typeof raw.brain !== 'object' || !Number.isFinite(raw.brain.hp)) throw new Error('Sauvegarde incompatible');
  state.tapis = new Set();
  state.organAt = new Map();
  state.events = [];
  state.fx = [];
  // anciennes sauvegardes : les champs ajoutés depuis prennent leur valeur par défaut
  state.stock = stockSain(raw.stock);
  const stats = raw.stats !== null && typeof raw.stats === 'object' ? raw.stats : {};
  state.stats = {
    absorbed: { ...emptyStock(), ...stats.absorbed },
    produced: { ...emptyStock(), ...stats.produced },
    humansKilled: stats.humansKilled ?? 0,
    outpostsDestroyed: stats.outpostsDestroyed ?? 0,
    animalsEaten: stats.animalsEaten ?? 0,
    segmentsGrown: stats.segmentsGrown ?? 0,
  };
  state.planet = raw.planet ?? 1;
  state.difficulty = raw.difficulty ?? 'normal';
  state.genes = raw.genes ?? [];
  state.scars = raw.scars ?? [];
  state.conquered = raw.conquered ?? false;
  // sauvegarde d'avant la conquête : la planète reçoit ses bastions et sa forteresse
  if (raw.reprisal === undefined) { state.reprisal = 0; seedTargets(state, planetTargets(state.seed, state.planet)); }
  // sauvegarde d'avant les sites : la planète reçoit les siens (ceux de sa graine)
  // (raw et state sont le même objet : relever les champs présents AVANT de les remplir)
  const pv = Number.isFinite(raw.paliersV) ? raw.paliersV : 1;
  const had = { paliers: Array.isArray(raw.paliers), boons: Array.isArray(raw.boons), calmBonus: Number.isFinite(raw.calmBonus) };
  state.boons = Array.isArray(raw.boons) ? raw.boons : [];
  state.paliers = Array.isArray(raw.paliers) ? raw.paliers : [];
  state.calmBonus = Number.isFinite(raw.calmBonus) ? raw.calmBonus : 1;
  if (!Array.isArray(raw.sites)) { state.sites = []; seedSites(state); }
  else if ((state.sites ?? []).length > 0) seedFossils(state); // sauvegarde d’avant les fossiles génétiques : la planète reçoit les siens
  // ADN : la relique « Poche d'ichor » est devenue « Gène fossile » (même place dans l'ordre des bienfaits)
  state.boons = (state.boons ?? []).map((b: string) => (b === 'b_ichor' ? 'b_adn' : b));
  for (const site of state.sites ?? []) if (site.boon === 'b_ichor') site.boon = 'b_adn';
  state.career = {
    planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0,
    ...(raw.career !== null && typeof raw.career === 'object' ? raw.career : {}),
  };
  assainirNombres(state); // nombres abîmés (null, négatifs, textes), listes et états annexes douteux
  // sauvegarde d'avant les organes de traitement sur le tapis : digesteurs et glandes greffés sur un
  // segment restent où ils sont et puisent désormais dans le stock (leur ancien tampon est oublié)
  for (const o of state.organs.values()) {
    const old = o as unknown as { buf?: unknown; pass?: unknown };
    delete old.buf; delete old.pass;
  }
  // Arche volante : un état abîmé est oublié (avant le dérivé : l'Arche en l'air ancre le réseau)
  if (state.arche !== undefined) {
    const a = state.arche;
    if (![a.x, a.y, a.z, a.hp, a.maxHp, a.gx, a.gy, a.cd, a.dx, a.dy, a.dt].every((v) => Number.isFinite(v))) delete state.arche;
    else if ((a.tx !== undefined && !Number.isFinite(a.tx)) || (a.ty !== undefined && !Number.isFinite(a.ty))) { delete a.tx; delete a.ty; }
  }
  if (state.archeLoin !== undefined && !Number.isFinite(state.archeLoin)) delete state.archeLoin;
  rebuildDerived(state);
  // sauvegarde d'avant les paliers et les reliques : acquis marqués sans versement (voir sites.ts)
  migrateOldSave(state, had);
  if (pv < PALIERS_V) migratePaliersV(state, pv);
  else state.paliersV = pv;
  if (state.adapt !== undefined && !(Array.isArray(state.adapt.taken) && Number.isFinite(state.adapt.offers))) delete state.adapt;
  if (state.pulsions !== undefined && !Number.isFinite(state.pulsions.next)) delete state.pulsions;
  // Arbre-monde : un état abîmé est oublié ; l'organe vivant (s'il existe) reprend sa place, sinon le lien est coupé
  if (state.arbre !== undefined) {
    const a = state.arbre;
    if (!Number.isFinite(a.id) || !Number.isFinite(a.volee) || !Array.isArray(a.couv) || a.couv.length !== 2) delete state.arbre;
    else if (a.id !== 0 && state.organs.get(a.id)?.type !== 'arbremonde') { a.id = 0; a.on = false; a.raid = undefined; }
  }
  // Serpent céleste : une chaîne abîmée est oubliée (elle se reforme au tic suivant), la liste des mégas écloses est assainie
  for (const c of state.creatures.values()) {
    const sp = c.sp;
    if (sp !== undefined && !(Number.isFinite(sp.ha) && Number.isFinite(sp.dive) && Array.isArray(sp.ring) && sp.ring.length === 2 * SERPENT.anneaux && sp.ring.every((v) => Number.isFinite(v)))) delete c.sp;
  }
  // Reine des tempêtes : un état abîmé est oublié (il se reforme au tic suivant), le compteur de foudroyés est assaini
  for (const c of state.creatures.values()) if (c.tp !== undefined && !tempeteSain(c.tp)) delete c.tp;
  for (const h of state.humans.values()) if (h.gel !== undefined && !Number.isFinite(h.gel)) delete h.gel;
  if (state.foudroyes !== undefined && !(Number.isFinite(state.foudroyes) && state.foudroyes >= 0)) delete state.foudroyes;
  // Nuée-mère : un état abîmé est oublié (le cycle repart au tic suivant), le compteur de bibittes larguées est assaini
  for (const c of state.creatures.values()) if (c.nm !== undefined && !nueeSaine(c.nm)) delete c.nm;
  if (state.nueeLarguees !== undefined && !(Number.isFinite(state.nueeLarguees) && state.nueeLarguees >= 0)) delete state.nueeLarguees;
  // compteurs des hauts faits récents : un compteur abîmé est oublié, une ancienne sauvegarde n'en a pas
  for (const k of ['ralliementChutes', 'gazTues', 'soinsCeleste', 'lancesAbattus', 'noctuleTues', 'noctuleOmbre', 'noctuleEclos', 'tireursEteints', 'vessieAbattus', 'nuitsIntactes', 'fanalTues', 'eclipseTues', 'cristalTues', 'brouilleursAbattus'] as const) {
    const v = state[k];
    if (v !== undefined && !(Number.isFinite(v) && v >= 0)) delete state[k];
  }
  if (state.nuitNoctules !== undefined && (typeof state.nuitNoctules !== 'object' || state.nuitNoctules === null || typeof state.nuitNoctules.perdue !== 'boolean')) delete state.nuitNoctules; // nuit suivie abîmée : oubliée
  // Kraken des lacs : un état abîmé est oublié (il se reforme au tic suivant, au lieu de naissance), le compteur de noyés est assaini
  for (const c of state.creatures.values()) if (c.kr !== undefined && !krakenSain(c.kr)) delete c.kr;
  if (state.krakenNoyes !== undefined && !(Number.isFinite(state.krakenNoyes) && state.krakenNoyes >= 0)) delete state.krakenNoyes;
  // escadrille : bombes en vol, flaques, recharge et marques abîmées sont écartées ; une ancienne sauvegarde n'en a pas
  assainirEscadrille(state);
  assainirBrouilleurs(state); // brouilleur : un exemplaire abîmé est écarté
  assainirBraises(state); // lance-flammes : braises abîmées écartées ; une ancienne sauvegarde n'en a pas
  assainirMeduseCeleste(state);
  assainirVessies(state); // vessies-sentinelles : un ballon abîmé est oublié (il se reforme)
  assainirFusees(state); // fusées éclairantes : abîmées écartées, plafond rétabli ; absentes avant la planète 2
  assainirEclipse(state); // éclipse : un état abîmé est oublié, absente avant la planète 3 hors bac à sable
  assainirFanaux(state); // fanaux : un état de lumière abîmé est oublié (le fanal se recharge) ; une ancienne sauvegarde n'en a pas
  assainirNoctules(state); // noctules : sommeil et éblouissement abîmés écartés ; une ancienne sauvegarde n'en a pas
  // lance-ciel : grappes en vol et visée abîmées sont écartées ; une ancienne sauvegarde n'en a pas
  assainirLances(state);
  // Zeppelin-forteresse : les épaves abîmées sont oubliées ; la vie des nacelles d'un Zeppelin abîmé est reconstituée
  assainirChutes(state);
  assainirBosses(state); // boss en plein combat : minuteries, phases et points de passage abîmés reprennent leur valeur d'arrivée (avant les reconstitutions propres à chaque boss)
  for (const h of state.humans.values()) if (h.type === 'zeppelin' && !(Array.isArray(h.nac) && h.nac.every((v) => Number.isFinite(v)) && Number.isFinite(h.hp0 ?? 0))) { delete h.nac; delete h.hp0; }
  // Tour-phare : la vie de la lanterne, le blindage et la tache de lumière d'un exemplaire abîmé sont reconstitués
  for (const h of state.humans.values()) if (h.type === 'phare') {
    if (!(Array.isArray(h.nac) && h.nac.length === 1 && Number.isFinite(h.nac[0]))) h.nac = [Math.round(h.maxHp * BOSS.phare.lanterne)];
    if (!Number.isFinite(h.hp0 ?? 0)) h.hp0 = h.hp;
    if (!Number.isFinite(h.bq ?? 0)) h.bq = h.maxHp * BOSS.phare.plafond * BOSS.phare.banque;
    if (typeof h.sx !== 'number' || typeof h.sy !== 'number' || !Number.isFinite(h.sx) || !Number.isFinite(h.sy)) { h.sx = h.x; h.sy = h.y; }
    for (const k of ['cd2', 'cd3', 'cdp', 'cdn', 'al', 'st', 'goal'] as const) if (!Number.isFinite(h[k] ?? 0)) delete h[k];
  }
  // Pompe-vampire : la cuve, le blindage et la phase d'un exemplaire abîmé sont reconstitués (une cuve illisible est vide : elle ne prend plus rien)
  for (const h of state.humans.values()) if (h.type === 'pompe') {
    if (!(Array.isArray(h.cuve) && h.cuve.length === 6 && h.cuve.every((v) => Number.isFinite(v) && v >= 0))) { if ((h.cd3 ?? 0) === 1 || h.cd3 === 2) h.cuve = [0, 0, 0, 0, 0, 0]; else delete h.cuve; }
    if (!Number.isFinite(h.hp0 ?? 0)) h.hp0 = h.hp;
    if (!Number.isFinite(h.bq ?? 0)) h.bq = h.maxHp * BOSS.pompe.blindage * BOSS.pompe.banque;
    for (const k of ['cd2', 'cd3', 'cdp', 'cdn'] as const) if (!Number.isFinite(h[k] ?? 0)) delete h[k];
  }
  // Régie-antenne : la vie de l'antenne, le blindage et la phase d'un exemplaire abîmé sont reconstitués (une antenne illisible est supposée intacte)
  for (const h of state.humans.values()) if (h.type === 'regie') {
    if (!(Array.isArray(h.nac) && h.nac.length === 1 && Number.isFinite(h.nac[0]) && h.nac[0] >= 0)) h.nac = [Math.round(h.maxHp * BOSS.regie.antenne)];
    if (!Number.isFinite(h.hp0 ?? 0)) h.hp0 = h.hp;
    if (!Number.isFinite(h.bq ?? 0)) h.bq = h.maxHp * BOSS.regie.plafond * BOSS.regie.banque;
    for (const k of ['cd2', 'cd3', 'cdn'] as const) if (!Number.isFinite(h[k] ?? 0)) delete h[k];
  }
  // Portique-largueur : le blindage, le point de départ, le compteur de largages et les points annoncés d'un exemplaire abîmé sont reconstitués (des points illisibles sont oubliés : ils seront annoncés de nouveau)
  for (const h of state.humans.values()) if (h.type === 'portique') {
    if (!Number.isFinite(h.hp0 ?? 0)) h.hp0 = h.hp;
    if (!Number.isFinite(h.bq ?? 0)) h.bq = h.maxHp * BOSS.portique.plafond * BOSS.portique.banque;
    if (!Number.isFinite(h.sx ?? 0) || !Number.isFinite(h.sy ?? 0)) { h.sx = h.x; h.sy = h.y; }
    if (!Number.isFinite(h.drops ?? 0) || (h.drops ?? 0) < 0) h.drops = 0;
    if (h.pts !== undefined && !(Array.isArray(h.pts) && h.pts.length % 2 === 0 && h.pts.every((v) => Number.isFinite(v)))) delete h.pts;
    for (const k of ['cd2', 'cd3', 'cdn'] as const) if (!Number.isFinite(h[k] ?? 0)) delete h[k];
    if (h.cd2 === undefined) h.cd2 = BOSS.portique.charge; // sans minuterie de phase, le cycle se figerait (NaN) : il repart d'une charge entière
  }
  // Excavatrice-pilleuse : la benne, le blindage, la racine visée et la phase d'un exemplaire abîmé sont reconstitués (une benne illisible est vide, une cible illisible est oubliée : elle en choisira une autre)
  for (const h of state.humans.values()) if (h.type === 'excavatrice') {
    const nb = BOSS.excavatrice.matieres.length;
    if (!(Array.isArray(h.cuve) && h.cuve.length === nb && h.cuve.every((v) => Number.isFinite(v) && v >= 0))) h.cuve = BOSS.excavatrice.matieres.map(() => 0);
    if (!Number.isFinite(h.hp0 ?? 0)) h.hp0 = h.hp;
    if (!Number.isFinite(h.bq ?? 0)) h.bq = h.maxHp * BOSS.excavatrice.plafond * BOSS.excavatrice.banque;
    if (h.goal === 1 && !(typeof h.bx === 'number' && typeof h.by === 'number' && Number.isFinite(h.bx) && Number.isFinite(h.by))) h.goal = 0;
    if (!Number.isFinite(h.ba ?? 0)) h.ba = BOSS.excavatrice.portee;
    for (const k of ['cd2', 'cd3', 'cdp', 'cdn', 'drops', 'bombs', 'goal', 'st', 'sy', 'stuck'] as const) if (!Number.isFinite(h[k] ?? 0)) delete h[k];
  }
  if (state.megasEclos !== undefined) state.megasEclos = Array.isArray(raw.megasEclos) ? (raw.megasEclos as unknown[]).filter((v): v is CreatureId => typeof v === 'string' && v in CREATURES) : undefined;
  // bac à sable : seuls les réglages connus sont gardés (un état abîmé redevient un bac à sable neutre)
  if (state.bac !== undefined) {
    const b = raw.bac as Record<string, unknown> | null;
    state.bac = b !== null && typeof b === 'object' ? {
      ...(typeof b.depart === 'number' && b.depart >= 1 && b.depart <= 4 ? { depart: Math.floor(b.depart) } : {}), ...(b.illimite === true ? { illimite: true } : {}), ...(b.sansHumains === true ? { sansHumains: true } : {}),
      ...(b.heure === 'jour' || b.heure === 'nuit' ? { heure: b.heure } : {}),
    } : {};
  }
  // objectif d'épargne : absent d'une ancienne sauvegarde ; un état abîmé (ou une cible disparue) est oublié
  if (state.epargne !== undefined && !epargneSaine(state.epargne)) delete state.epargne;
  // drapeau de ralliement : absent d'une ancienne sauvegarde ; un drapeau abîmé est levé
  if (state.ralliement !== undefined && !ralliementSain(state.ralliement)) delete state.ralliement;
  // drapeaux propres des couveuses : absents d'une ancienne sauvegarde ; un drapeau abîmé (ou sur un organe qui n'éclot pas) est retiré
  for (const o of state.organs.values()) if (o.drapeau !== undefined && (!ralliementSain(o.drapeau) || ORGANS[o.type]?.spawn === undefined)) delete o.drapeau;
  // sauvegarde d'avant la croissance du cerveau : il prend la taille de son stade
  if (raw.brain.r === undefined) {
    state.brain.r = 1;
    if (state.evo.stage > 1) growBrain(state);
  }
  return state;
}
