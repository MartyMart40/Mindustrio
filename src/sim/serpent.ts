/**
 * SERPENT CÉLESTE : la méga-bibitte ultime. Un immense serpent volant, fait d'une tête et de SERPENT.anneaux anneaux
 * qui la suivent à distance fixe (chaîne déterministe : les positions sont gardées dans Creature.sp.ring, rien n'est
 * recalculé au hasard). Il ondule dans le ciel, puis plonge en ligne droite sur sa cible (un bastion, la forteresse,
 * un humain), la traverse, remonte et se recharge longuement.
 *
 * Ce module ne touche ni aux humains ni aux avant-postes : le combat (combat.ts) lui donne le but et applique les
 * dégâts des anneaux. Déblocage : deux méga-bibittes différentes déjà écloses sur la planète (GameState.megasEclos).
 */
import { SERPENT } from '../content/content';
import type { Creature, CreatureId, GameState, SerpentEtat } from './types';
import { TPS } from './types';

/** Vrai si le Cocon royal peut couver le Serpent céleste : au moins SERPENT.debloque autres méga-bibittes différentes déjà écloses. */
export function serpentDebloque(state: GameState): boolean {
  let n = 0;
  for (const t of state.megasEclos ?? []) if (t !== 'serpent') n++;
  return n >= SERPENT.debloque;
}

/** Note une méga-bibitte éclose. Vrai si c'est elle qui vient de débloquer le Serpent céleste. */
export function noterMega(state: GameState, type: CreatureId): boolean {
  const l = state.megasEclos ?? (state.megasEclos = []);
  if (l.includes(type)) return false;
  const avant = serpentDebloque(state);
  l.push(type);
  return !avant && serpentDebloque(state);
}

/** Nombre d'anneaux encore visibles (et qui frappent) selon la vie : le corps raccourcit, sans jamais passer sous SERPENT.minAnneaux. */
export function serpentAnneaux(part: number): number {
  const k = part < 0 ? 0 : part > 1 ? 1 : part;
  return Math.round(SERPENT.minAnneaux + (SERPENT.anneaux - SERPENT.minAnneaux) * k);
}

/** Altitude entre 0 (au ras du sol, en plein plongeon) et 1 (en croisière) : il descend, file, remonte. */
export function serpentAlt(sp: SerpentEtat): number {
  if (sp.dive <= 0 || sp.len <= 0) return 1;
  const p = 1 - sp.dive / sp.len;
  const k = Math.min(1, p / 0.2, (1 - p) / 0.25);
  const e = k * k * (3 - 2 * k);
  return 1 - 0.7 * e;
}

/** État neuf, le corps étendu derrière la tête selon le cap. */
export function initSerpent(c: Creature, cap: number): SerpentEtat {
  const ring: number[] = [];
  const cx = Math.cos(cap), cy = Math.sin(cap);
  for (let i = 1; i <= SERPENT.anneaux; i++) ring.push(c.x - cx * SERPENT.ecart * i, c.y - cy * SERPENT.ecart * i);
  return { ha: cap, dive: 0, len: 0, ring };
}

/** Chaque anneau suit celui qui le précède à distance fixe (la tête est c.x, c.y). */
function suivre(c: Creature, sp: SerpentEtat): void {
  const r = sp.ring;
  let px = c.x, py = c.y;
  for (let i = 0; i < r.length; i += 2) {
    let x = r[i], y = r[i + 1];
    const dx = px - x, dy = py - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > SERPENT.ecart) {
      const k = (d - SERPENT.ecart) / d;
      x += dx * k; y += dy * k;
      r[i] = x; r[i + 1] = y;
    }
    px = x; py = y;
  }
}

const TAU = Math.PI * 2;
/** Différence d'angle ramenée entre -PI et PI. */
function ecart(a: number): number {
  a %= TAU;
  return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a;
}

/**
 * Un tic du serpent. (gx, gy) : son but ; `cible` : vrai si c'est une vraie cible (humain ou avant-poste), à `d` tuiles ;
 * `vitesse` : sa vitesse de croisière en tuiles par seconde. Renvoie 1 s'il commence un plongeon, 2 à l'instant de l'impact,
 * 3 quand le plongeon s'achève, 0 sinon. La recharge est posée par l'appelant au retour 3 (Creature.cooldown).
 */
export function serpentTic(state: GameState, c: Creature, gx: number, gy: number, cible: boolean, d: number, vitesse: number): 0 | 1 | 2 | 3 {
  const sp = c.sp ?? (c.sp = initSerpent(c, (c.id * 2.399963229728653) % TAU));
  let evt: 0 | 1 | 2 | 3 = 0;
  if (sp.dive > 0) {
    // plongeon : tout droit, à pleine vitesse, le cap ne bouge plus
    const step = SERPENT.vitesse / TPS;
    c.x += Math.cos(sp.ha) * step; c.y += Math.sin(sp.ha) * step;
    sp.dive--;
    if (sp.imp !== undefined && --sp.imp <= 0) { delete sp.imp; evt = 2; }
    if (sp.dive === 0) { sp.len = 0; evt = 3; }
  } else {
    const want = Math.atan2(gy - c.y, gx - c.x);
    const diff = ecart(want - sp.ha);
    if (cible && c.cooldown <= 0 && d <= SERPENT.portee && d >= SERPENT.mini && Math.abs(diff) <= SERPENT.aligne) {
      // il plonge : cap verrouillé sur la cible, puis encore SERPENT.depassement tuiles au-delà
      const step = SERPENT.vitesse / TPS;
      sp.ha = want;
      sp.len = sp.dive = Math.ceil((d + SERPENT.depassement) / step);
      sp.imp = Math.max(1, Math.floor(d / step));
      c.x += Math.cos(sp.ha) * step; c.y += Math.sin(sp.ha) * step;
      evt = 1;
    } else {
      // croisière : il vire vers son but (sauf en rechargeant tout près de sa cible : il file droit, puis revient en grand cercle), et ondule
      const vire = !(cible && d < SERPENT.passe && c.cooldown > 0);
      let t = vire ? Math.max(-SERPENT.virage, Math.min(SERPENT.virage, diff)) : 0;
      t += Math.sin(state.tick * SERPENT.onde + c.id) * SERPENT.ondeAmp;
      sp.ha += t;
      const step = vitesse / TPS;
      c.x += Math.cos(sp.ha) * step; c.y += Math.sin(sp.ha) * step;
    }
  }
  suivre(c, sp);
  return evt;
}
