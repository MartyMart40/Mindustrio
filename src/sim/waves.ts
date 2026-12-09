/**
 * ASSAUTS : niveau d'alerte, minuterie, direction annoncée, composition, apparition.
 */
import { ADN, BOSS, BROUILLEUR, CONQUEST, LANCEFLAMMES, CREATURES, DIFFICULTIES, creatureLoad, creatureWeight, DOCTRINES, DOCTRINE_ORDER, HUMANS, ORGANS, RIPOSTE, WAVES } from '../content/content';
import { defiMult } from './defi';
import { adaptBudget } from './milieu';
import { rangsAdn } from './adn';
import { concentration } from './lanceFlammes';
import { poidsBrouilleur } from './brouilleur';
import { planetScale, reprisalLevel, traitOf } from './scale';
import { spawnHuman } from './combat';
import { marchSeconds } from './path';
import { rand } from './rng';
import { scheduleIncident, tickIncident } from './incidents';
import type { DoctrineId, GameState, HumanId, Outpost } from './types';
import { NodeKind, TPS } from './types';
import { nodeAt } from './world';

/** types du tirage ordinaire : le titan n'en fait jamais partie. */
const TYPES: HumanId[] = ['soldat', 'incinerateur', 'drone', 'marcheur', 'eclaireur', 'sapeur', 'artilleur', 'barge', 'lancefilets', 'renifleur', 'chasseur', 'lanceflammes', 'brouilleur'];
/** poids de tirage de base de chaque type. */
const BASE_WEIGHT: Record<HumanId, number> = {
  soldat: 6, incinerateur: 2.5, drone: 2, marcheur: 1, titan: 0, mecha: 0, croiseur: 0, zeppelin: 0, rouleau: 0, gyrodyne: 0, moissonneuse: 0, phare: 0, pompe: 0, regie: 0, portique: 0, excavatrice: 0,
  eclaireur: 2, sapeur: 1.2, artilleur: 0.8, barge: 0.5,
  // riposte : nuls de base, ils ne sont tirés que si le joueur a des volants ou des fouisseuses (voir weights)
  lancefilets: 0, renifleur: 0, chasseur: 0, camion: 0,
  // anti-masse : nul avant la planète LANCEFLAMMES.planete (voir weights)
  lanceflammes: 0,
  // brouillage : nul avant la planète BROUILLEUR.planete (voir weights)
  brouilleur: 0,
};
/** tics entre deux recalculs de l'alerte. */
const ALERTE_EVERY = 30;
/** un assaut dont il reste des humains se termine quand même après ce délai sans apparition. */
const ASSAULT_TIMEOUT = 90 * TPS;
/** écart latéral maximal des apparitions (tuiles). */
const LATERAL = 8;

/**
 * Stade de la colonie à partir duquel le Zeppelin peut venir : celui du lance-ciel et de la méduse-sentinelle, qui s'ajoutent
 * à l'aiguillon (stade 2) pour toucher l'air. Avant, le Croiseur le remplace (aucun moyen sûr de l'abattre).
 */
export const ZEPPELIN_STADE = 3;

/** Stade de la colonie à partir duquel le premier Mécha-goliath peut venir (au premier assaut suivant le dixième). */
export const MECHA_STADE = 4;
/** Premier assaut où le Mécha-goliath peut venir (celui qui suit le dixième). */
export const MECHA_ASSAUT_MIN = BOSS.every + 1;

/**
 * Boss de l'assaut n (ou null) : Mécha-goliath aux assauts 30, 50... ; Croiseur aérien aux assauts 20, 40...
 * L'assaut 10 est un assaut ordinaire. Le premier Mécha-goliath vient au premier assaut n > 10, non multiple de 10,
 * dont la colonie est au stade MECHA_STADE ou plus, tant qu'aucun Mécha n'est venu (`mechaDone`) ; s'il n'est pas venu
 * avant, l'assaut 30 compte comme le premier. Ensuite, plus jamais de Mécha anticipé. Pour les annonces lointaines,
 * l'UI passe un stade inconnu : le Mécha anticipé est alors ignoré.
 * Aussi, sur les planètes difficiles (BOSS.croiseurPlanet et plus), aussi aux assauts 15, 35, 55... ; dès la planète
 * BOSS.zeppelinPlanet, le Zeppelin-forteresse vient aux assauts 24, 44, 64... (BOSS.zeppelinAssaut puis tous les BOSS.zeppelinPeriode), entre deux Croiseurs.
 * `stade` : stade d'évolution de la colonie (absent : on ignore la condition de stade, pour les annonces lointaines). Pur.
 */
export function bossOf(planet: number, n: number, stade?: number, mechaDone = false): HumanId | null {
  // l'assaut 10 reste ordinaire, sauf la Pompe-vampire (dès la planète 4) ou un boss forcé par le bot
  if (n === BOSS.every) return pompeAt(planet, n);
  const fixe = bossFixe(planet, n);
  if (fixe !== null) return fixe;
  // Mécha anticipé : jamais juste avant ni juste après un autre boss du calendrier (pas deux boss de suite : Croiseur 15 ou 20, Moissonneuse, Zeppelin...) ; il attend alors l'assaut suivant.
  // Dès la planète de l'Excavatrice-pilleuse (assaut 12), il ne prend pas non plus la place d'un boss récurrent (Croiseur 15, Zeppelin 24) : il vient à l'assaut libre suivant (17)
  if (!mechaDone && stade !== undefined && stade >= MECHA_STADE && n > BOSS.every && n % BOSS.every !== 0 && !bossVoisin(planet, n)
    && !(planet >= BOSS.excavatrice.planeteMin && BOSS.excavatrice.force === 0 && bossTardif(planet, n, stade) !== null)) return 'mecha';
  return bossTardif(planet, n, stade);
}

/** Vrai si l'assaut juste avant ou juste après n porte un boss du calendrier (hors Mécha anticipé). */
function bossVoisin(planet: number, n: number): boolean {
  for (const m of [n - 1, n + 1]) {
    if (m < 1) continue;
    if (m === BOSS.every) { if (pompeAt(planet, m) !== null) return true; continue; } // l'assaut 10 n'a que la Pompe-vampire
    if (bossFixe(planet, m) !== null || bossTardif(planet, m, undefined) !== null) return true;
  }
  return false;
}

/**
 * Pompe-vampire : l'épreuve de l'économie, dès la planète 4, à l'assaut 10 (le seul boss de l'assaut 10, qui est sinon ordinaire). Les boss du calendrier voisins
 * sont à deux assauts ou plus (Tour-phare 6, Gyrodyne 8, puis Croiseur 15) ; le Mécha anticipé évite les assauts 9 et 11 (voir bossVoisin). Forcée par le bot : à l'assaut demandé. Pur.
 */
function pompeAt(planet: number, n: number): HumanId | null {
  const P = BOSS.pompe;
  if (P.force > 0) return n === P.force ? 'pompe' : null;
  return planet >= P.planeteMin && n === P.assaut ? 'pompe' : null;
}

/** Boss d'épreuve du calendrier (Rouleau-forge, Gyrodyne-faucheur, Tour-phare, Moissonneuse-trancheuse), prioritaires sur le Mécha anticipé ; null sinon. */
function bossFixe(planet: number, n: number): HumanId | null {
  // Pompe-vampire (bot : assaut forcé) : elle prend l'assaut demandé avant tout autre
  if (BOSS.pompe.force > 0 && n === BOSS.pompe.force) return 'pompe';
  // Régie-antenne (bot : assaut forcé) : elle prend l'assaut demandé avant tout autre
  const Rg = BOSS.regie;
  if (Rg.force > 0 && n === Rg.force) return 'regie';
  // Zeppelin-forteresse (bot : assaut forcé) : il prend l'assaut demandé avant tout autre, le Mécha anticipé compris
  if (BOSS.zeppelin.force > 0 && n === BOSS.zeppelin.force) return 'zeppelin';
  // Portique-largueur (bot : assaut forcé) : il prend l'assaut demandé avant tout autre
  const Pq = BOSS.portique;
  if (Pq.force > 0 && n === Pq.force) return 'portique';
  // Excavatrice-pilleuse (bot : assaut forcé) : elle prend l'assaut demandé avant tout autre
  const Ex = BOSS.excavatrice;
  if (Ex.force > 0 && n === Ex.force) return 'excavatrice';
  // Tour-phare forcée par le bot : elle prend l'assaut demandé avant tout autre
  const T = BOSS.phare;
  if (T.force > 0 && n === T.force) return 'phare';
  // Rouleau-forge : le boss d'épreuve des planètes 1 et 2 (jamais le même assaut qu'un autre boss : 5 n'est pas un multiple de 10, ni 15 mod 20)
  const R = BOSS.rouleau;
  if (R.force > 0 ? n === R.force : planet <= R.planeteMax && n === R.assaut) return 'rouleau';
  // Gyrodyne-faucheur : première épreuve antiaérienne, dès la planète 2, à l'assaut 8 (ni un multiple de 10, ni 15 mod 20, ni l'assaut du Rouleau)
  const G = BOSS.gyrodyne;
  if (G.force > 0 ? n === G.force : planet >= G.planeteMin && n === G.assaut) return 'gyrodyne';
  // Régie-antenne : l'épreuve du drapeau de ralliement et des postures, dès la planète 5, à l'assaut 4 (voisine du Brouilleur ordinaire de ces planètes). Assauts occupés
  // sur ces planètes : Tour-phare 6, Gyrodyne 8, Pompe 10, Croiseur 15 et 20, Zeppelin 24 ; le 4 n'est voisin d'aucun (3 et 5 sont ordinaires), et le Mécha anticipé (assaut 11
  // et plus, jamais à côté d'un boss) n'y perd aucune de ses places
  if (Rg.force === 0 && planet >= Rg.planeteMin && n === Rg.assaut) return 'regie';
  // Portique-largueur : l'épreuve des plusieurs fronts, dès la planète 4, à l'assaut 22 (ni 21 ni 23 ne portent de boss : le Mécha anticipé l'évite, voir bossVoisin ;
  // à deux assauts du Zeppelin 24, loin du Croiseur 20 et du Mécha 30, hors des multiples de 10 et de 15 mod 20)
  if (Pq.force === 0 && planet >= Pq.planeteMin && n === Pq.assaut) return 'portique';
  // Excavatrice-pilleuse : l'épreuve de la récolte sous pression, dès la planète 3, à l'assaut 12 (ni 11 ni 13 ne portent de boss : le Mécha anticipé les évite, voir
  // bossVoisin, et attend l'assaut 17 ; à deux assauts de la Pompe 10, trois avant le Croiseur 15, hors des multiples de 10 et de 15 mod 20)
  if (Ex.force === 0 && planet >= Ex.planeteMin && n === Ex.assaut) return 'excavatrice';
  // Tour-phare : l'épreuve de la nuit et du Fanal, dès la planète 3, à l'assaut 6 (ni un multiple de 10, ni 15 mod 20 ; à deux assauts du Gyrodyne 8, loin du Mécha anticipé qui ne vient qu'après le 10)
  if (T.force === 0 && planet >= T.planeteMin && n === T.assaut) return 'phare';
  // Moissonneuse-trancheuse : l'épreuve du réseau, à l'assaut 11 de la planète 1 et 13 de la planète 2 (jamais à côté du Rouleau 5, du Gyrodyne 8, du Croiseur 15 dès la
  // planète 3 ni du Croiseur 20) ; un assaut forcé d'un autre boss (bot) garde la priorité
  const M = BOSS.moissonneuse;
  if (M.force > 0 ? n === M.force : M.assauts[planet] === n && n !== BOSS.zeppelin.force) return 'moissonneuse';
  return null;
}

/** Boss récurrents du calendrier (Zeppelin-forteresse, Mécha-goliath et Croiseur aérien des assauts multiples de 10, Croiseur des assauts 15 mod 20), que le Mécha anticipé précède. */
function bossTardif(planet: number, n: number, stade: number | undefined): HumanId | null {
  const zep = BOSS.zeppelin.force > 0 && n === BOSS.zeppelin.force
    || planet >= BOSS.zeppelinPlanet && n >= BOSS.zeppelinAssaut && (n - BOSS.zeppelinAssaut) % BOSS.zeppelinPeriode === 0;
  if (zep && (stade === undefined || stade >= ZEPPELIN_STADE || BOSS.zeppelin.force > 0)) return 'zeppelin';
  if (n >= BOSS.every && n % BOSS.every === 0) return (n / BOSS.every) % 2 === 1 ? 'mecha' : 'croiseur';
  if (planet >= BOSS.croiseurPlanet && n >= 15 && n % 20 === 15) return 'croiseur';
  return null;
}

/** plafond d'unités par assaut : au-delà, le budget part en unités plus lourdes. */
const MAX_UNITS = 300;

/** Niveau d'alerte courant, selon WAVES.alerte. Pur. */
export function computeAlerte(state: GameState): number {
  const w = WAVES.alerte;
  // un arbre compte très peu : c'est en vidant les gisements qu'on alarme la colonie
  let rooted = 0;
  for (const s of state.segments.values()) if (s.rooted && s.connected) {
    const n = nodeAt(state, s.x, s.y);
    rooted += n && n.kind === NodeKind.Arbre ? w.treeFactor : 1;
  }
  let evolutions = state.evo.done.length;
  for (const k in state.evo.levels) evolutions += state.evo.levels[k];
  return (w.perRooted * rooted
    + w.perOrgan * state.organs.size
    + w.perCreature * creatureLoad(state)
    + w.perStage * (state.evo.stage - 1)
    + w.perEvolution * evolutions
    + w.perMinute * (state.tick / TPS / 60)
    + w.perOutpostKilled * state.stats.outpostsDestroyed)
    * Math.max(0, state.evo.mods.stealth ?? 1); // sim-03 : Symbiose
}

/** Budget de l'assaut numéro n pour ce niveau d'alerte (majoré aux assauts du Mécha et aux multiples de 10). */
function budgetFor(n: number, alerte: number, boss: HumanId | null): number {
  // les premiers assauts sont adoucis : la colonie met du temps à prendre la menace au sérieux
  const ramp = Math.min(1, WAVES.rampStart + WAVES.rampPerWave * n);
  const b = (WAVES.budgetBase + WAVES.budgetPerWave * n + alerte * WAVES.budgetPerAlerte) * ramp;
  if (boss === 'rouleau') return Math.floor(b * BOSS.rouleau.escorte);
  if (boss === 'moissonneuse') return Math.floor(b * BOSS.moissonneuse.escorte);
  if (boss === 'phare') return Math.floor(b * BOSS.phare.escorte);
  if (boss === 'regie') return Math.floor(b * BOSS.regie.escorte); // épreuve : assaut ordinaire, escorte réduite
  if (boss === 'excavatrice') return Math.floor(b * BOSS.excavatrice.escorte); // épreuve : assaut ordinaire, escorte réduite
  if (boss === 'portique') return Math.floor(b * BOSS.portique.escorte); // épreuve : assaut ordinaire, escorte réduite (les escouades du portique s'y ajoutent)
  if (boss === 'pompe') return Math.floor(b * BOSS.pompe.escorte); // l'assaut 10 n'est pas doublé : escorte réduite
  if (boss === 'gyrodyne') return Math.floor(b * BOSS.gyrodyne.escorte); // épreuve : assaut ordinaire, escorte réduite
  return Math.floor(boss === 'mecha' ? b * BOSS.mecha.budget : boss !== null && n % BOSS.every === 0 ? b * BOSS.budgetDizaine : b); // (l'assaut 10 n'a plus de boss : il n'est pas doublé)
}

/** Nombre de méga-bibittes vivantes. */
function megaCount(state: GameState): number {
  let n = 0;
  for (const c of state.creatures.values()) if (c.hp > 0 && CREATURES[c.type].mega) n++;
  return n;
}

/** Vrai si un Arbre-monde achevé est debout. */
function arbreAchevee(state: GameState): boolean {
  const a = state.arbre;
  return a !== undefined && a.fini && a.id !== 0 && state.organs.has(a.id);
}

/** Poids de tirage adaptés à la défense du joueur. */
function weights(state: GameState, doctrine: DoctrineId): Record<HumanId, number> {
  let ground = 0, air = 0, walls = 0, linked = 0;
  for (const s of state.segments.values()) if (s.connected) linked++;
  for (const o of state.organs.values()) {
    const def = ORGANS[o.type];
    if (def.blocks) walls++;
    if (def.range) {
      if (def.hitsGround) ground++;
      if (def.hitsAir) air++;
    }
  }
  const w = { ...BASE_WEIGHT };
  // beaucoup de défenses au sol et peu d'aiguillons : les humains passent par les airs
  w.drone *= 1 + Math.min(2.5, Math.max(0, ground - 2 * air) / 5);
  // beaucoup de parois : lance-flammes
  w.incinerateur *= 1 + Math.min(2.5, walls / 8);
  // (étape 3 : plus de gonflement des lourds par le budget : le budget grossit la foule des légers, voir foule)
  // sim-01 : beaucoup de parois, des sapeurs ; beaucoup de défenses au sol, des artilleurs ;
  // un grand réseau, des éclaireurs ; des aiguillons nombreux découragent barges et drones
  w.sapeur *= 1 + Math.min(2.5, walls / 8);
  if (ground > 12) w.artilleur *= 1 + Math.min(2, (ground - 12) / 10);
  if (linked > 400) w.eclaireur *= 1 + Math.min(2, (linked - 400) / 400);
  if (air >= 6) { w.barge *= 0.5; w.drone *= 0.7; } else w.barge *= 1.5;
  // riposte : plus le joueur a de volants (lance-filets) ou de fouisseuses (chiens renifleurs), plus ils viennent
  let wings = 0, diggers = 0, megas = 0;
  for (const c of state.creatures.values()) {
    const d = CREATURES[c.type];
    if (d.mega && c.hp > 0) megas++;
    if (d.flying) wings += d.mega ? RIPOSTE.dca.mega : creatureWeight(c.type);
    if (d.burrower) diggers++;
  }
  w.lancefilets = Math.min(RIPOSTE.dca.max, RIPOSTE.dca.perUnit * wings);
  w.renifleur = Math.min(RIPOSTE.renifleur.max, RIPOSTE.renifleur.perUnit * diggers);
  // chasseurs de colosses : nuls sans méga ; l'Arbre-monde achevé les attire aussi
  if (megas > 0) w.chasseur = Math.min(RIPOSTE.chasseur.max, RIPOSTE.chasseur.perMega * megas + (arbreAchevee(state) ? RIPOSTE.chasseur.arbre : 0));
  // lance-flammes : dès la planète LANCEFLAMMES.planete seulement, plus probable quand les créatures sont groupées
  if (state.planet >= LANCEFLAMMES.planete) w.lanceflammes = LANCEFLAMMES.poids + concentration(state);
  // brouilleur : dès la planète BROUILLEUR.planete seulement, plus probable quand le joueur pose beaucoup de drapeaux
  if (state.planet >= BROUILLEUR.planete) w.brouilleur = poidsBrouilleur(state);
  // doctrine annoncée : multiplicateurs par type (les types absents de la table sont ignorés)
  const mix = DOCTRINES[doctrine].mix;
  for (const t in mix) if (t in w) w[t as HumanId] *= mix[t as HumanId] ?? 1;
  // sim-08 : caractère de la planète
  const tw = traitOf(state)?.weight ?? {};
  for (const t in tw) if (t in w) w[t as HumanId] *= tw[t as HumanId] ?? 1;
  return w;
}

/**
 * Boss de l'assaut n pour cette partie : celui décidé à l'annonce s'il y en a un (il ne change plus quand le stade
 * évolue pendant le compte à rebours), sinon calculé d'après l'état courant (aperçu d'un assaut pas encore annoncé,
 * ancienne sauvegarde). Pur.
 */
export function bossDe(state: GameState, n: number): HumanId | null {
  const w = state.waves;
  if (n === w.number && w.drawnFor === n && w.boss !== undefined) return w.boss;
  return bossOf(state.planet, n, state.evo.stage, w.mechaDone);
}

/** Facteur « foule » de l'assaut n : (1 + parAssaut n) x (1 + parPlanete (p-1)) x (1 + ADN.parRang x rangs). Ne grossit que la part des légers. Pur. */
export function fouleDe(state: GameState, n: number): number {
  const F = WAVES.foule;
  const fin1 = (state.planet ?? 1) === 1 ? Math.min(F.fin1.plafond, 1 + F.fin1.parAssaut * Math.max(0, n - F.fin1.depuis + 1)) : 1; // P1 : la fin de planète ne reste pas calme
  return fin1 * (1 + F.parAssaut * n) * (1 + F.parPlanete * (Math.max(1, state.planet ?? 1) - 1)) * (1 + ADN.parRang * rangsAdn(state.evo.mods));
}

/** Dépense le budget de l'assaut n en unités (plus les titans d'un assaut de boss). rnd renvoie [0,1). */
function compose(state: GameState, n: number, alerte: number, rnd: () => number, doctrine: DoctrineId = 'standard'): HumanId[] {
  const boss = bossDe(state, n);
  const total0 = Math.floor(budgetFor(n, alerte, boss) * planetScale(state).budget * (1 + CONQUEST.reprisal.budget * reprisalLevel(state)) * (DOCTRINES[doctrine].budget ?? 1) * (traitOf(state)?.budget ?? 1) * adaptBudget(state)); // sim-08 : caractère ; contenu-01 : adaptations
  const F = WAVES.foule;
  const w = weights(state, doctrine);
  const early = traitOf(state)?.fromWave ?? {};
  // (un type de riposte au poids nul est absent du tirage : sans volants ni fouisseuses, rien ne change)
  const avail = TYPES.filter((t) => (t !== 'lanceflammes' || state.planet >= LANCEFLAMMES.planete) && (t !== 'brouilleur' || state.planet >= BROUILLEUR.planete) && Math.min(HUMANS[t].fromWave, early[t] ?? Infinity) <= n && (w[t] > 0 || HUMANS[t].vsAir === undefined && HUMANS[t].reveal === undefined && HUMANS[t].vsMega === undefined));
  const queue: HumanId[] = [];
  // chasseurs de colosses : leur nombre par assaut suit les méga-bibittes vivantes (et l'Arbre-monde achevé)
  let chasseurs = 0;
  const chasseurCap = w.chasseur > 0 ? Math.min(RIPOSTE.chasseur.cap, RIPOSTE.chasseur.capPerMega * megaCount(state) + (arbreAchevee(state) ? RIPOSTE.chasseur.capArbre : 0)) : 0;
  /** Une passe de tirage : dépense `budget` sur les types de `pool` ; renvoie le reste non dépensé. */
  const passe = (pool: HumanId[], budget: number, repli: boolean): number => {
    for (;;) {
      // une fois le plafond d'unités proche, seuls les types assez chers pour écouler le reste sont tirés
      const slots = MAX_UNITS - queue.length;
      if (slots <= 0) break;
      const minCost = budget / slots;
      let from = pool;
      // passe des légers : si même le plus cher d'entre eux est trop bon marché pour écouler le reste, les lourds prennent le surplus
      if (repli) {
        let top = 0;
        for (const t of pool) if (HUMANS[t].cost <= budget && HUMANS[t].cost > top) top = HUMANS[t].cost;
        if (top < minCost) from = avail;
      }
      let total = 0;
      let fallback: HumanId | null = null;
      for (const t of from) {
        const c = HUMANS[t].cost;
        if (c > budget || (t === 'chasseur' && chasseurs >= chasseurCap)) continue;
        if (!fallback || c > HUMANS[fallback].cost) fallback = t;
        if (c >= minCost) total += w[t];
      }
      if (!fallback) break;
      let pick: HumanId = fallback;
      if (total > 0) {
        let r = rnd() * total;
        for (const t of from) {
          const c = HUMANS[t].cost;
          if (c > budget || c < minCost || (t === 'chasseur' && chasseurs >= chasseurCap)) continue;
          pick = t;
          r -= w[t];
          if (r < 0) break;
        }
      }
      queue.push(pick);
      if (pick === 'chasseur') chasseurs++;
      budget -= HUMANS[pick].cost;
    }
    return budget;
  };
  // deux parts : les lourds (coût >= lourdCout) sur lourdPart du budget, les légers sur le reste x foule (+ ce que les lourds n'ont pas pu dépenser)
  const lourds = avail.filter((t) => HUMANS[t].cost >= F.lourdCout);
  const legers = avail.filter((t) => HUMANS[t].cost < F.lourdCout);
  const reste = passe(lourds, total0 * F.lourdPart, false);
  passe(legers, total0 * (1 - F.lourdPart) * fouleDe(state, n) + reste, true);
  // assaut de boss : les titans ferment la marche, hors budget (le boss prend la place de l'un d'eux), puis le boss
  if (n % BOSS.every === 0) for (let i = Math.floor(n / BOSS.every) - 1; i > 0; i--) queue.push('titan');
  if (boss !== null) queue.push(boss);
  return queue;
}

/** Générateur local à graine (même algorithme que rng.ts) : n'touche à aucun état. */
function seeded(seed: number): () => number {
  let s = seed | 0;
  return (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Composition du prochain assaut pour l'alerte courante (aperçu pour l'interface), plus
 * `etaSeconds` : temps de marche estimé (secondes) des premiers arrivés, de la source annoncée
 * jusqu'au cerveau, le long du chemin (0 si inconnu), `doctrine` et `sources`. Pur.
 */
export function previewWave(state: GameState): WavePreview {
  const w = state.waves;
  const during = w.phase === 'assaut';
  // pendant un assaut, le « prochain » est le suivant : sa doctrine n'est pas encore tirée
  const n = during ? w.number + 1 : w.number;
  const drawn = !during && w.drawnFor === w.number && w.mixSeed !== undefined;
  const doctrine: DoctrineId | undefined = drawn ? (w.doctrine ?? 'standard') : undefined;
  // la file réelle est tirée avec mixSeed : même résultat tant que l'alerte ne bouge pas.
  // Sans tirage fait (ancienne partie), copie locale du générateur de l'état.
  const rnd = drawn ? seeded(w.mixSeed as number) : seeded(state.rng);
  const out = {} as Record<HumanId, number>;
  for (const t of Object.keys(HUMANS) as HumanId[]) out[t] = 0;
  for (const t of compose(state, n, w.alerte, rnd, doctrine ?? 'standard')) out[t]++;
  let eta = 0;
  for (const t of Object.keys(out) as HumanId[]) {
    if (out[t] === 0) continue;
    const m = marchSeconds(state, HUMANS[t].speed, HUMANS[t].flying);
    if (m > 0 && (eta === 0 || m < eta)) eta = m;
  }
  const sources: number[] = [];
  if (!during) {
    if (w.src && state.outposts.has(w.src)) sources.push(w.src);
    if (doctrine === 'tenaille' && w.src2 && state.outposts.has(w.src2)) sources.push(w.src2);
  } else {
    const nx = pickSource(state, n);
    if (nx) sources.push(nx.id);
  }
  return { ...out, etaSeconds: Math.round(eta), doctrine, sources };
}

/** Aperçu du prochain assaut : nombre d'unités par type, et temps de marche estimé. */
export type WavePreview = Record<HumanId, number> & { etaSeconds: number; doctrine?: DoctrineId; sources: number[] };

/** Plus grande projection des segments reliés sur la direction, depuis le cerveau. */
function reachAlong(state: GameState, dir: number): number {
  const ux = Math.cos(dir), uy = Math.sin(dir);
  const bx = state.brain.x, by = state.brain.y;
  let reach = (state.brain.r ?? 1) + 1; // le cerveau lui-même
  for (const s of state.segments.values()) {
    if (!s.connected) continue;
    const p = (s.x - bx) * ux + (s.y - by) * uy;
    if (p > reach) reach = p;
  }
  return reach;
}

/**
 * Source de l'assaut : un bastion encore debout, à tour de rôle, sinon la forteresse.
 * Détruire un bastion ferme donc un front pour de bon. Sans aucun site, l'assaut
 * arrive d'une direction tirée au hasard, comme avant.
 */
function pickSource(state: GameState, n: number): Outpost | null {
  const list = [...state.outposts.values()].filter((o) => o.kind === 'bastion').sort((a, b) => a.id - b.id);
  if (list.length > 0) return list[(n - 1) % list.length];
  for (const o of state.outposts.values()) if (o.kind === 'forteresse') return o;
  return null;
}

/** Second front d'une tenaille : le site debout (bastion ou forteresse) le plus éloigné angulairement de src, vu du cerveau. */
function secondFront(state: GameState, src: Outpost): Outpost | null {
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  const a0 = Math.atan2(src.y + 0.5 - by, src.x + 0.5 - bx);
  let best: Outpost | null = null, bd = -1;
  for (const o of state.outposts.values()) {
    if (o.id === src.id || o.hp <= 0 || (o.kind !== 'bastion' && o.kind !== 'forteresse')) continue;
    let d = Math.abs(Math.atan2(o.y + 0.5 - by, o.x + 0.5 - bx) - a0);
    if (d > Math.PI) d = 2 * Math.PI - d;
    if (d > bd + 1e-9 || (Math.abs(d - bd) <= 1e-9 && best !== null && o.id < best.id)) { bd = d; best = o; }
  }
  return best;
}

/** Tire la doctrine et la graine de composition de l'assaut annoncé (une fois par numéro d'assaut). */
function drawDoctrine(state: GameState, src: Outpost | null): void {
  const w = state.waves;
  const n = w.number;
  const prev = w.doctrine ?? 'standard';
  w.mixSeed = (rand(state) * 4294967296) | 0;
  // le boss est décidé ici, une fois pour toutes : annonce, préavis et composition le reprennent tels quels
  const boss = bossOf(state.planet, n, state.evo.stage, w.mechaDone);
  w.boss = boss;
  if (boss === 'mecha') w.mechaDone = true;
  let pick: DoctrineId = 'standard';
  if (n > 2 && boss === null) {
    const pool = DOCTRINE_ORDER.filter((id) => DOCTRINES[id].fromWave <= n
      && !(id === prev && id !== 'standard')
      && (id !== 'tenaille' || (src !== null && secondFront(state, src) !== null)));
    let total = 0;
    for (const id of pool) total += DOCTRINES[id].weight;
    let r = rand(state) * total;
    for (const id of pool) { pick = id; r -= DOCTRINES[id].weight; if (r < 0) break; }
  }
  w.doctrine = pick;
  w.drawnFor = n;
  w.src2 = undefined; w.dir2 = undefined;
}

/** Annonce (ou rétablit) la source, la direction, la doctrine et le second front du prochain assaut. */
function announce(state: GameState): void {
  const w = state.waves;
  const src = pickSource(state, w.number);
  const fresh = w.drawnFor !== w.number;
  if (fresh) drawDoctrine(state, src);
  if (src) {
    w.src = src.id;
    w.dir = Math.atan2(src.y + 0.5 - (state.brain.y + 0.5), src.x + 0.5 - (state.brain.x + 0.5));
  } else {
    w.src = 0;
  }
  // tenaille : le second front est recalculé si l'un des deux sites tombe
  w.src2 = undefined; w.dir2 = undefined;
  if (src && w.doctrine === 'tenaille') {
    const o2 = secondFront(state, src);
    if (o2) {
      w.src2 = o2.id;
      w.dir2 = Math.atan2(o2.y + 0.5 - (state.brain.y + 0.5), o2.x + 0.5 - (state.brain.x + 0.5));
    }
  }
  if (fresh) {
    const boss = bossDe(state, w.number);
    state.events.push({ type: 'assautAnnonce', number: w.number, doctrine: w.doctrine ?? 'standard', src: w.src, ...(w.src2 ? { src2: w.src2 } : {}), ...(boss !== null ? { boss } : {}) });
  }
}

export function tickWaves(state: GameState): void {
  const w = state.waves;
  if (state.bac?.sansHumains === true && w.phase === 'calme') return; // bac à sable : plus d'assaut, ni incident, ni minuterie
  // la source annoncée doit exister ; sinon on en choisit une autre (vérification une fois par seconde)
  if (w.phase === 'calme' && state.tick % TPS === 0
    && (!(w.src && state.outposts.has(w.src)) || w.drawnFor !== w.number
      || (w.doctrine === 'tenaille' && !(w.src2 && state.outposts.has(w.src2))))) announce(state);
  if (w.incident) tickIncident(state);
  if (state.tick % ALERTE_EVERY === 0) w.alerte = computeAlerte(state);

  if (w.phase === 'calme') {
    if (--w.timer > 0) return;
    w.timer = 0;
    w.alerte = computeAlerte(state);
    // doctrine tirée à l'annonce : la file vient de mixSeed (comme l'aperçu) ; sans tirage, comportement d'avant
    const drawn = w.drawnFor === w.number && w.mixSeed !== undefined;
    const doctrine: DoctrineId = drawn ? (w.doctrine ?? 'standard') : 'standard';
    w.queue = compose(state, w.number, w.alerte, drawn ? seeded(w.mixSeed as number) : () => rand(state), doctrine);
    if (w.queue.includes('mecha')) w.mechaDone = true; // (sans tirage à l'annonce, ancienne partie)
    if (w.src2 && !state.outposts.has(w.src2)) { w.src2 = undefined; w.dir2 = undefined; }
    if (!drawn) { w.doctrine = undefined; w.src2 = undefined; w.dir2 = undefined; }
    if (w.incident && !w.incident.done) w.incident = undefined; // jamais d'incident pendant un assaut
    w.reach = reachAlong(state, w.dir);
    w.spawnTimer = 0;
    // une grosse file sort en finSecondes environ (effet de ruée) : plus la file est longue, plus les apparitions se rapprochent
    w.cadence = Math.max(WAVES.foule.minEvery, Math.min(WAVES.spawnEvery, Math.round(WAVES.foule.finSecondes * TPS / Math.max(1, w.queue.length))));
    w.phase = 'assaut';
    state.events.push({ type: 'assautDebut', number: w.number, ...(drawn ? { doctrine } : {}) });
    return;
  }

  // phase 'assaut' ; une fois la file vide, spawnTimer descend sous zéro et sert de délai de fin
  w.spawnTimer--;
  if (w.queue.length > 0) {
    if (w.spawnTimer > 0) return;
    if (state.humans.size >= WAVES.foule.vivantsMax) { w.spawnTimer = 1; return; } // trop d'humains vivants : la file attend (le délai de fin ne compte qu'une fois la file vide)
    const type = w.queue.shift() as HumanId;
    let src = w.src ? state.outposts.get(w.src) : undefined;
    // tenaille : les unités alternent entre les deux fronts (si le second est tombé, tout sort du premier)
    if (src && w.doctrine === 'tenaille' && w.src2 && w.queue.length % 2 === 1) src = state.outposts.get(w.src2) ?? src;
    const every = Math.max(1, Math.round((w.cadence ?? WAVES.spawnEvery) * (DOCTRINES[w.doctrine ?? 'standard'].spawnEvery ?? 1)));
    if (src) {
      // les humains sortent du bastion annoncé
      spawnHuman(state, type, src.x + 0.5 + (rand(state) * 2 - 1) * 3, src.y + 0.5 + (rand(state) * 2 - 1) * 3);
      w.spawnTimer = w.queue.length > 0 ? every : 0;
      return;
    }
    const ux = Math.cos(w.dir), uy = Math.sin(w.dir);
    const dist = (w.reach ?? reachAlong(state, w.dir)) + WAVES.spawnMargin;
    const lat = (rand(state) * 2 - 1) * LATERAL;
    spawnHuman(state, type,
      state.brain.x + 0.5 + ux * dist - uy * lat,
      state.brain.y + 0.5 + uy * dist + ux * lat);
    w.spawnTimer = w.queue.length > 0 ? every : 0;
    return;
  }
  if (state.humans.size > 0 && w.spawnTimer > -ASSAULT_TIMEOUT) return;

  state.events.push({ type: 'assautFin', number: w.number });
  w.phase = 'calme';
  w.timer = Math.round(WAVES.calm * (DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.normal).calm * Math.pow(CONQUEST.reprisal.calm, reprisalLevel(state)) * (state.calmBonus ?? 1) * (state.evo.mods.calm ?? 1) * (traitOf(state)?.calm ?? 1) * defiMult(state, 'calm') * ((state.planet ?? 1) === 1 && w.number >= WAVES.foule.fin1.depuis ? WAVES.foule.fin1.calm : 1)); // défi du jour ; sim-03 : Nerf veilleur (calm) ; sim-08 : caractère
  // sim-07 : la forteresse a appelé à l'aide pendant l'assaut : ce répit-ci est raccourci
  if (w.hurry) { w.timer = Math.max(1, Math.floor(w.timer * CONQUEST.fortressPhases.calmCut)); w.hurry = undefined; }
  w.number++;
  w.dir = rand(state) * Math.PI * 2; // repli si aucun site n'existe
  announce(state);
  scheduleIncident(state, w.number - 1);
  w.spawnTimer = 0;
  w.reach = undefined;
}
