/**
 * LANCE-FLAMMES (humain) : fantassin lourd, lent, à courte portée, conçu contre les grosses masses de créatures.
 *
 * - Salve : toutes les HumanDef.cooldown tics, un cône (LANCEFLAMMES.cone) brûle chaque créature AU SOL devant lui (les
 *   volants ne sont jamais touchés : ni par le cône, ni par les braises, ni par l'explosion) ;
 * - Braises : la salve enflamme brièvement le terrain au centre du cône (GameState.braises) ; elles brûlent les créatures
 *   au sol qui y restent quelques secondes ;
 * - Réservoir : à sa mort (tué, pas replié), le réservoir dorsal explose : petite zone, créatures au sol, humains proches
 *   (d'autres lance-flammes compris) et un peu de dégâts aux structures.
 * Tout vient de l'état et du hachage : aucune variable de module ne survit au tic, la sauvegarde est un simple JSON.
 */
import { CREATURES, HUMANS, LANCEFLAMMES } from '../content/content';
import type { Creature, Flaque, GameState, Human } from './types';
import { TPS } from './types';

/** Parcours de voisinage fourni par le combat (grilles du tic) : appelle fn pour chaque élément vivant à moins de r de (x, y). */
export type Visiteur<T> = (x: number, y: number, r: number, fn: (t: T, d2: number) => void) => void;

/** Vrai si la créature marche (les flammes ne montent pas jusqu'aux volants). */
const auSol = (c: Creature): boolean => CREATURES[c.type].flying !== true;

/**
 * Une salve du lance-flammes `h` vers (gx, gy) : dégâts du cône aux créatures au sol, braise au centre du cône. Renvoie le
 * bout du cône (tuile) pour l'effet visuel. `mult` : dégâts de la planète (enemy).
 */
export function salve(state: GameState, h: Human, mult: number, gx: number, gy: number, creatures: Visiteur<Creature>): { x: number; y: number } {
  const C = LANCEFLAMMES.cone, def = HUMANS.lanceflammes;
  let dx = gx - h.x, dy = gy - h.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
  const cos = Math.cos(C.demi);
  const dmg = def.damage * mult * LANCEFLAMMES.creature;
  creatures(h.x, h.y, C.portee, (c, d2) => {
    if (!auSol(c)) return;
    const dist = Math.sqrt(d2);
    // au contact, tout le monde est dans le cône ; au-delà, l'angle compte
    if (dist > 0.5 && ((c.x - h.x) * dx + (c.y - h.y) * dy) / dist < cos) return;
    c.hp -= dmg * (1 - LANCEFLAMMES.bord * (dist / C.portee));
  });
  const bx = h.x + dx * C.portee, by = h.y + dy * C.portee;
  allumer(state, h.x + dx * C.portee * 0.6, h.y + dy * C.portee * 0.6);
  return { x: bx, y: by };
}

/** Enflamme le terrain en (x, y) : une braise voisine est ravivée, sinon une nouvelle naît (la plus ancienne s'éteint au-delà du plafond). */
function allumer(state: GameState, x: number, y: number): void {
  const B = LANCEFLAMMES.braise;
  const l = (state.braises ??= []);
  const f2 = B.fusion * B.fusion;
  for (const b of l) {
    const dx = b.x - x, dy = b.y - y;
    if (dx * dx + dy * dy <= f2) { b.ttl = B.ticks; b.max = B.ticks; return; }
  }
  if (l.length >= B.max) l.shift();
  l.push({ x, y, r: B.rayon, ttl: B.ticks, max: B.ticks });
}

/** Un tic des braises : elles brûlent les créatures au sol qui y sont, puis s'éteignent. */
export function tickBraises(state: GameState, creatures: Visiteur<Creature>, mult: number): void {
  const l = state.braises;
  if (l === undefined) return;
  const dps = (LANCEFLAMMES.braise.dps * mult) / TPS;
  let w = 0;
  for (let i = 0; i < l.length; i++) {
    const b = l[i];
    if (--b.ttl <= 0) continue;
    l[w++] = b;
    creatures(b.x, b.y, b.r, (c) => { if (auSol(c)) c.hp -= dps; });
  }
  l.length = w;
  if (w === 0) delete state.braises;
}

/**
 * Le réservoir explose (appelé quand le lance-flammes `h` vient de mourir) : renvoie le rayon de l'explosion ; l'appelant
 * applique les dégâts aux structures. Créatures au sol et humains proches (hors volants) sont touchés ici.
 */
export function explosionReservoir(h: Human, creatures: Visiteur<Creature>, humains: Visiteur<Human>): number {
  const R = LANCEFLAMMES.reservoir;
  creatures(h.x, h.y, R.rayon, (c, d2) => { if (auSol(c)) c.hp -= R.creatures * (1 - 0.5 * Math.sqrt(d2) / R.rayon); });
  humains(h.x, h.y, R.rayon, (o, d2) => {
    if (o === h || HUMANS[o.type].flying) return;
    o.hp -= R.humains * (1 - 0.5 * Math.sqrt(d2) / R.rayon);
  });
  return R.rayon;
}

/**
 * Poids de tirage supplémentaire selon la concentration de créatures au sol : la cellule de LANCEFLAMMES.groupe.cellule tuiles
 * la plus peuplée compte ; au-delà du seuil chaque créature ajoute `poids` (plafonné). Déterministe (parcours de la Map dans
 * l'ordre d'insertion, un compteur par cellule : le maximum ne dépend pas de l'ordre).
 */
export function concentration(state: GameState): number {
  const G = LANCEFLAMMES.groupe;
  if (state.creatures.size < G.seuil) return 0;
  const n = new Map<number, number>();
  let best = 0;
  for (const c of state.creatures.values()) {
    if (c.hp <= 0 || !auSol(c)) continue;
    const k = Math.floor(c.x / G.cellule) * 100003 + Math.floor(c.y / G.cellule);
    const v = (n.get(k) ?? 0) + 1;
    n.set(k, v);
    if (v > best) best = v;
  }
  return Math.min(G.plafond, Math.max(0, best - G.seuil) * G.poids);
}

/** Sauvegarde : écarte les braises abîmées, supprime la liste vide ou absente. */
export function assainirBraises(state: GameState): void {
  const ok = (...v: number[]): boolean => v.every((n) => Number.isFinite(n));
  if (Array.isArray(state.braises)) {
    state.braises = state.braises.filter((f: Flaque) => f && ok(f.x, f.y, f.r, f.ttl, f.max) && f.max > 0 && f.r > 0);
    if (state.braises.length === 0) delete state.braises;
  } else delete state.braises;
}
