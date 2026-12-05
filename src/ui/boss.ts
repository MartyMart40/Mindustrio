/**
 * Boss humains côté interface : barre de vie du haut de l'écran, annonces, alertes (logique pure, sans DOM).
 * Le Mécha-goliath et le Croiseur aérien viennent de BOSS (content.ts) ; la simulation décide de leur calendrier.
 */
import { BOSS, HUMANS, ITEMS, MEDUSE, ORGANS } from '../content/content';
import { bossOf } from '../sim/waves';
import type { Cost, GameState, HumanId } from '../sim/types';

/** Vrai pour un type de boss. */
export function estBossType(id: HumanId): boolean { return HUMANS[id].boss === true; }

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
}

/** Boss à afficher dans la barre d'en haut : le plus costaud des boss vivants, ou null. Pur. */
export function bossBarre(state: GameState): BossBarre | null {
  let best: { type: HumanId; hp: number; maxHp: number } | null = null;
  let n = 0;
  for (const h of state.humans.values()) {
    if (h.hp <= 0 || !estBossType(h.type)) continue;
    n++;
    if (best === null || h.maxHp > best.maxHp || (h.maxHp === best.maxHp && h.hp > best.hp)) best = { type: h.type, hp: h.hp, maxHp: h.maxHp };
  }
  if (best === null) return null;
  const frac = Math.max(0, Math.min(1, best.maxHp > 0 ? best.hp / best.maxHp : 0));
  return { type: best.type, nom: HUMANS[best.type].name, frac, pct: Math.max(1, Math.ceil(frac * 100)), autres: n - 1, critique: frac < 0.25 };
}

/** Prochain assaut de boss à partir de l'assaut courant (inclus s'il est en calme), ou null s'il n'y en a pas dans les 40 prochains. Pur. */
export function bossProchain(state: GameState): { boss: HumanId; assaut: number } | null {
  const w = state.waves;
  const from = w.phase === 'assaut' ? w.number + 1 : w.number;
  for (let n = from; n < from + 40; n++) {
    const b = bossOf(state.planet, n);
    if (b !== null) return { boss: b, assaut: n };
  }
  return null;
}

/** Phrase d'annonce d'un boss, pour le panneau Assaut et la notification. */
export function bossAnnonce(boss: HumanId, assaut: number): string {
  if (boss === 'mecha') return 'Assaut ' + assaut + ' : le Mécha-goliath approche. Son canon abat un organe par tir, de très loin. Abats-le de près.';
  return 'Assaut ' + assaut + ' : le Croiseur aérien approche. Il largue des soldats et bombarde une ligne. Seules tes défenses antiaériennes l’atteignent.';
}

/** Résumé d'un boss pour la ligne d'état du panneau Assaut. */
export function bossResume(boss: HumanId): string {
  return boss === 'mecha'
    ? 'le Mécha-goliath mène la charge : son canon abat un organe par tir, de très loin.'
    : 'le Croiseur aérien mène la charge : il largue des soldats et bombarde une ligne.';
}

/** Conseil court d'affrontement, affiché une fois. */
export function bossConseil(boss: HumanId): string {
  return boss === 'mecha'
    ? 'Le Mécha-goliath est lent mais son canon porte à ' + BOSS.mecha.cannonRange + ' tuiles : un organe détruit par tir. Lance tes créatures sur lui, en nombre : de près, son lance-flammes brûle tentacules et créatures.'
    : 'Le Croiseur aérien plane au-dessus des parois. Seuls l’aiguillon, la méduse-sentinelle, la cracheuse et tes créatures volantes le touchent : pose des défenses antiaériennes autour du cerveau.';
}

/** Vrai si le joueur a au moins un organe antiaérien relié et fini : aiguillon, méduse-sentinelle ou ruche ailée. */
export function aDefenseAerienne(state: GameState): boolean {
  for (const o of state.organs.values()) {
    if (!o.connected || o.building > 0) continue;
    const d = ORGANS[o.type];
    if (d.hitsAir || d.sentinelle || o.type === 'ruche') return true;
  }
  return false;
}

/**
 * Conseil de plus quand le Croiseur est annoncé et que le joueur n'a aucune défense antiaérienne : texte, ou null.
 * La méduse-sentinelle n'est proposée qu'à partir du stade où elle pousse.
 */
export function bossConseilAerien(state: GameState, boss: HumanId): string | null {
  if (boss !== 'croiseur' || aDefenseAerienne(state)) return null;
  const stade = state.evo.stage >= ORGANS.meduse.stage;
  return 'Tu n\u2019as aucune défense antiaérienne : le Croiseur passera sans mal. Pose des aiguillons près du cerveau'
    + (stade ? ', et une méduse-sentinelle (Défense) : elle dérive vers lui dans ' + MEDUSE.guard + ' tuiles, le ralentit et le brûle.' : '.');
}

/** Alerte à l'arrivée du boss. */
export function bossArrivee(boss: HumanId): string {
  return boss === 'mecha' ? 'Le Mécha-goliath entre en jeu !' : 'Le Croiseur aérien est sur nous !';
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
