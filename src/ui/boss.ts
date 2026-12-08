/**
 * Boss humains côté interface : barre de vie du haut de l'écran, annonces, alertes (logique pure, sans DOM).
 * Le Mécha-goliath et le Croiseur aérien viennent de BOSS (content.ts) ; la simulation décide de leur calendrier.
 */
import { BOSS, estBoss, CREATURES, HUMANS, ITEMS, MEDUSE, ORGANS } from '../content/content';
import { bossDe, bossOf, MECHA_ASSAUT_MIN, MECHA_STADE } from '../sim/waves';
import type { Cost, GameState, HumanId } from '../sim/types';

/** Vrai pour un type de boss. */
export function estBossType(id: HumanId): boolean { return estBoss(id); }

export interface BossBarre {
  type: HumanId;
  nom: string;
  /** vie restante, de 0 à 1 */
  frac: number;
  /** vie restante en pourcentage entier (1 tant qu'il vit) */
  pct: number;
  /** autres boss présents en même temps */
  autres: number;
  /** vrai sous 25 % de vie */
  critique: boolean;
  /** Zeppelin : vie de chaque nacelle, de 0 (détruite) à 1 ; vide pour les autres boss. */
  nacelles: number[];
  /** Rouleau-forge : phase du cycle (« blindé » ou « soupape ouverte ») ; vide pour les autres boss. */
  etat: string;
}

/** Boss à afficher dans la barre d'en haut : le plus costaud des boss vivants, ou null. Pur. */
export function bossBarre(state: GameState): BossBarre | null {
  let best: { type: HumanId; hp: number; maxHp: number; nac?: number[]; etat: string } | null = null;
  let n = 0;
  for (const h of state.humans.values()) {
    if (h.hp <= 0 || !estBossType(h.type)) continue;
    n++;
    if (best === null || h.maxHp > best.maxHp || (h.maxHp === best.maxHp && h.hp > best.hp)) best = { type: h.type, hp: h.hp, maxHp: h.maxHp, nac: h.nac, etat: h.type === 'rouleau' ? (h.cd3 === 1 ? 'soupape ouverte' : 'blindé') : '' };
  }
  if (best === null) return null;
  const frac = Math.max(0, Math.min(1, best.maxHp > 0 ? best.hp / best.maxHp : 0));
  const nacelles = best.nac === undefined ? [] : best.nac.map((v) => Math.max(0, Math.min(1, v / Math.max(1, best.maxHp * BOSS.zeppelin.nacelleHp))));
  return { type: best.type, nom: HUMANS[best.type].name, frac, pct: Math.max(1, Math.ceil(frac * 100)), autres: n - 1, critique: frac < 0.25, nacelles, etat: best.etat };
}

/**
 * Prochain assaut de boss à partir de l'assaut courant (inclus s'il est en calme), ou null s'il n'y en a pas dans les 40 prochains.
 * Le boss de l'assaut annoncé est celui décidé par la simulation ; les suivants sont prévus d'après le stade actuel. `sansMecha` :
 * saute le Mécha-goliath ; `sansRouleau` : saute le Rouleau-forge (boss d'épreuve). Pur.
 */
export function bossProchain(state: GameState, sansMecha = false, sansRouleau = false): { boss: HumanId; assaut: number } | null {
  const w = state.waves;
  const from = w.phase === 'assaut' ? w.number + 1 : w.number;
  for (let n = from; n < from + 40; n++) {
    const b = bossDe(state, n);
    if (b !== null && !(sansMecha && b === 'mecha') && !(sansRouleau && b === 'rouleau')) return { boss: b, assaut: n };
  }
  return null;
}

/** Nombre d'assauts avant le premier boss à partir duquel le préavis est donné. */
export const PREAVIS_BOSS_ASSAUTS = 3;

/**
 * Premier assaut où un boss peut venir sur une planète : le Mécha-goliath, dès l'assaut qui suit le dixième, une fois la
 * colonie au stade MECHA_STADE (l'assaut 10 est ordinaire). Pur.
 */
export function premierBoss(_planet: number): { boss: HumanId; assaut: number } {
  return { boss: 'mecha', assaut: MECHA_ASSAUT_MIN };
}

/**
 * Préavis du premier Mécha-goliath : texte à montrer une seule fois (identifiant `id`), ou null.
 * Donné quand l'assaut annoncé `numero` est l'un des PREAVIS_BOSS_ASSAUTS derniers avant le premier assaut où il peut venir,
 * tant qu'il n'est pas venu (`mechaDone`). Au stade 4 ou plus il vient à l'assaut suivant ; avant, dès l'assaut qui suit
 * l'arrivée au stade 4. Pur.
 */
export function preavisBoss(planet: number, stade: number, numero: number, mechaDone = false): { id: string; texte: string } | null {
  // Rouleau-forge : le tout premier boss, annoncé trois assauts avant (son id est propre à la planète)
  const R = BOSS.rouleau;
  if (R.force === 0 && bossOf(planet, R.assaut) === 'rouleau' && numero < R.assaut && numero >= R.assaut - PREAVIS_BOSS_ASSAUTS) {
    return { id: 'boss-preavis:rouleau:' + planet, texte: 'Un ' + HUMANS.rouleau.name + ' accompagnera l’assaut ' + R.assaut + ' : prépare une seconde ligne de parois derrière la première, et garde des créatures en réserve pour sa soupape.' };
  }
  const p = premierBoss(planet);
  if (mechaDone || numero >= p.assaut || numero < p.assaut - PREAVIS_BOSS_ASSAUTS) return null;
  const nom = HUMANS[p.boss].name;
  const texte = stade < MECHA_STADE
    ? 'Un ' + nom + ' viendra à l’assaut qui suivra ton arrivée au stade ' + MECHA_STADE + ' : vise le stade ' + MECHA_STADE + ' et garde des créatures en réserve.'
    : 'Un ' + nom + ' accompagnera l’assaut ' + p.assaut + ' : garde des créatures en réserve.';
  return { id: 'boss-preavis:' + planet, texte };
}

/** Phrase d'annonce d'un boss, pour le panneau Assaut et la notification. */
export function bossAnnonce(boss: HumanId, assaut: number): string {
  if (boss === 'rouleau') return 'Assaut ' + assaut + ' : le Rouleau-forge approche. Épreuve : tiens un second anneau de défense, et concentre tout ton tir quand sa soupape s’ouvre.';
  if (boss === 'zeppelin') return 'Assaut ' + assaut + ' : le Zeppelin-forteresse approche. Tapis de bombes, parachutistes et projecteur : seul le ciel peut l’atteindre. Détruis d’abord ses nacelles.';
  if (boss === 'mecha') return 'Assaut ' + assaut + ' : le Mécha-goliath approche. Son canon abat un organe par tir, de très loin. Abats-le de près.';
  return 'Assaut ' + assaut + ' : le Croiseur aérien approche. Il largue des soldats et bombarde une ligne. Seules tes défenses antiaériennes l’atteignent.';
}

/** Résumé d'un boss pour la ligne d'état du panneau Assaut. */
export function bossResume(boss: HumanId): string {
  if (boss === 'rouleau') return 'le Rouleau-forge mène la charge : il écrase tout sur sa route, blindé, sauf quand sa soupape siffle.';
  if (boss === 'zeppelin') return 'le Zeppelin-forteresse mène la charge : bombes en tapis, parachutistes, projecteur. Seuls les tirs aériens le touchent.';
  return boss === 'mecha'
    ? 'le Mécha-goliath mène la charge : son canon abat un organe par tir, de très loin.'
    : 'le Croiseur aérien mène la charge : il largue des soldats et bombarde une ligne.';
}

/** Conseil court d'affrontement, affiché une fois. */
export function bossConseil(boss: HumanId): string {
  if (boss === 'rouleau') return 'Le Rouleau-forge ne tire pas : il écrase parois, organes et tentacules sous ses rouleaux. Blindé et fumant, il ne subit que ' + Math.round(BOSS.rouleau.blinde * 100) + ' % des dégâts ; toutes les ' + Math.round((BOSS.rouleau.chauffe + BOSS.rouleau.soupape) / 30) + ' s, sa soupape s’ouvre pendant ' + Math.round(BOSS.rouleau.soupape / 30) + ' s (vapeur blanche et sifflet) : il s’arrête et subit ' + Math.round(BOSS.rouleau.ouvert * 100) + ' %. Tiens deux anneaux de défense, et lance tes créatures et ton tir à ce moment.';
  if (boss === 'zeppelin') return 'Le Zeppelin-forteresse vole au-dessus de tout et ne subit presque rien tant qu’une de ses nacelles-canons tient : détruis d’abord les nacelles (chacune lui retire une capacité), puis perce l’enveloppe. Des ombres rouges au sol annoncent les bombes, 1,5 s avant : écarte tes créatures. Ce qu’éclaire son projecteur encaisse plus : abats les parachutistes.';
  return boss === 'mecha'
    ? 'Le Mécha-goliath est lent mais son canon porte à ' + BOSS.mecha.cannonRange + ' tuiles : un organe détruit par tir. Lance tes créatures sur lui, en nombre : de près, son lance-flammes brûle tentacules et créatures.'
    : 'Le Croiseur aérien plane au-dessus des parois. Seuls le lance-ciel, l’aiguillon, la méduse-sentinelle, la cracheuse et tes créatures volantes le touchent : pose des défenses antiaériennes autour du cerveau.';
}

/** Vrai si le joueur a au moins un organe antiaérien relié et fini : lance-ciel, aiguillon (tout organe qui touche l'air), méduse-sentinelle ou ruche ailée. */
export function aDefenseAerienne(state: GameState): boolean {
  for (const c of state.creatures.values()) if (c.hp > 0 && CREATURES[c.type].hitsAir === true) return true;
  for (const o of state.organs.values()) {
    if (!o.connected || o.building > 0) continue;
    const d = ORGANS[o.type];
    if (d.hitsAir || d.sentinelle || d.vessie === true || o.type === 'ruche') return true;
  }
  return false;
}

/**
 * Conseil de plus quand le Croiseur est annoncé et que le joueur n'a aucune défense antiaérienne : texte, ou null.
 * La méduse-sentinelle n'est proposée qu'à partir du stade où elle pousse.
 */
export function bossConseilAerien(state: GameState, boss: HumanId): string | null {
  if (boss === 'zeppelin') {
    if (aDefenseAerienne(state)) return null;
    return 'Tu n’as aucun moyen de toucher l’air : le Zeppelin-forteresse ne peut être touché que par le ciel. Construis un Aérodrome (libellules irisées) ou des organes antiaériens : des Lance-ciel (Défense, stade 3), les plus efficaces contre lui, des aiguillons près du cerveau, des méduses-sentinelles, une ruche ailée.';
  }
  if (boss !== 'croiseur' || aDefenseAerienne(state)) return null;
  const stade = state.evo.stage >= ORGANS.meduse.stage;
  return 'Tu n\u2019as aucune défense antiaérienne : le Croiseur passera sans mal. Pose des aiguillons près du cerveau'
    + (stade ? ', et une méduse-sentinelle (Défense) : elle dérive vers lui dans ' + MEDUSE.guard + ' tuiles, le ralentit et le brûle.' : '.');
}

/** Alerte à l'arrivée du boss. */
export function bossArrivee(boss: HumanId): string {
  if (boss === 'rouleau') return 'Le Rouleau-forge avance !';
  return boss === 'mecha' ? 'Le Mécha-goliath entre en jeu !' : boss === 'zeppelin' ? 'Le Zeppelin-forteresse est au-dessus de nous !' : 'Le Croiseur aérien est sur nous !';
}

/** Récompense en mots : « 400 or, 300 chitine... ». */
export function recompenseTexte(cost: Cost): string {
  const out: string[] = [];
  for (const k of Object.keys(cost) as (keyof Cost)[]) {
    const v = cost[k];
    if (v) out.push(Math.round(v) + ' ' + ITEMS[k as keyof typeof ITEMS].name.toLowerCase());
  }
  return out.join(', ');
}

/** Message de victoire à la chute d'un boss. */
export function bossChute(boss: HumanId, reward: Cost): string {
  return HUMANS[boss].name + ' terrassé ! Butin : ' + recompenseTexte(reward) + '.';
}
