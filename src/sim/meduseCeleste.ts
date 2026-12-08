/**
 * MÉDUSE CÉLESTE : soutien volant de l'Aérodrome (voir MEDUSE_CEL).
 * Elle dérive lentement au-dessus de la colonie (vers l'organe blessé le plus proche, sinon en flânant autour de son foyer),
 * soigne un peu les organes et les créatures proches, et paralyse brièvement les humains à pied qu'elle frôle.
 * Aucune part de hasard libre : les points de flânerie viennent du hachage (hash2), le reste de l'état.
 * L'état de la méduse vit dans Creature.cel (sauvegardé avec la créature).
 */
import { HUMANS, MEDUSE_CEL as M } from '../content/content';
import { hash2 } from './rng';
import type { Creature, GameState, Human } from './types';

/** Phase (0 à 1) du soin depuis la dernière impulsion : sert au rendu (anneau qui s'élargit). 1 : pas d'impulsion récente. */
export function phaseSoin(c: Creature): number {
  if (c.cel === undefined) return 1;
  return Math.min(1, Math.max(0, (M.soinTous - c.cel.soin) / M.soinTous));
}

/** Vrai si les filaments viennent de frôler des humains (phase de paralysie récente), pour le rendu. */
export function filamentsActifs(c: Creature): boolean {
  return c.cel !== undefined && M.paraTous - c.cel.para < 12;
}

/** Point de dérive d'une méduse sans organe blessé à visiter : un point de la couronne autour de son foyer, changé tous les M.flane tics. */
export function pointDeFlane(state: GameState, c: Creature): { x: number; y: number } {
  const home = c.home !== undefined ? state.organs.get(c.home) : undefined;
  const ax = home !== undefined ? home.x + 0.5 : state.brain.x + 0.5, ay = home !== undefined ? home.y + 0.5 : state.brain.y + 0.5;
  const k = Math.floor((state.tick + c.id * 53) / M.flane);
  const a = hash2(c.id, k, 7) * Math.PI * 2, r = M.orbiteMin + hash2(c.id, k, 11) * (M.orbite - M.orbiteMin);
  return { x: ax + Math.cos(a) * r, y: ay + Math.sin(a) * r };
}

/** Organe relié le plus abîmé (part de vie la plus basse) à moins de M.cherche tuiles de (x, y), ou null. */
function organeBlesse(state: GameState, x: number, y: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bs = 0.95;
  const R2 = M.cherche * M.cherche;
  for (const o of state.organs.values()) {
    if (o.building > 0 || o.hp <= 0) continue;
    const r = o.hp / o.maxHp;
    if (r >= bs) continue;
    const dx = o.x + 0.5 - x, dy = o.y + 0.5 - y;
    if (dx * dx + dy * dy > R2) continue;
    bs = r; best = { x: o.x + 0.5, y: o.y + 0.5 };
  }
  return best;
}

/** Soin : organes (reliés, achevés) et autres créatures à moins de M.soinRayon tuiles. Renvoie le nombre de soignés. */
function soigner(state: GameState, c: Creature): number {
  const R2 = M.soinRayon * M.soinRayon;
  let n = 0;
  for (const o of state.organs.values()) {
    if (o.building > 0 || o.hp <= 0 || o.hp >= o.maxHp) continue;
    const dx = o.x + 0.5 - c.x, dy = o.y + 0.5 - c.y;
    if (dx * dx + dy * dy > R2) continue;
    const hp = Math.min(o.maxHp, o.hp + M.soinOrgane);
    state.soinsCeleste = (state.soinsCeleste ?? 0) + (hp - o.hp);
    o.hp = hp; n++;
  }
  for (const o of state.creatures.values()) {
    if (o === c || o.hp <= 0 || o.hp >= o.maxHp) continue;
    const dx = o.x - c.x, dy = o.y - c.y;
    if (dx * dx + dy * dy > R2) continue;
    const hp = Math.min(o.maxHp, o.hp + M.soinCreature);
    state.soinsCeleste = (state.soinsCeleste ?? 0) + (hp - o.hp);
    o.hp = hp; n++;
  }
  return n;
}

/** Filaments : paralyse les humains à pied à portée (ni boss, ni déjà saisis). Renvoie le nombre de paralysés. */
function paralyser(state: GameState, c: Creature, humans: readonly Human[]): number {
  const R2 = M.paraRayon * M.paraRayon;
  let n = 0;
  for (const h of humans) {
    if (h.hp <= 0) continue;
    const d = HUMANS[h.type];
    if (d.flying === true || d.boss === true) continue;
    if (h.pris !== undefined && h.pris > state.tick) continue;
    const dx = h.x - c.x, dy = h.y - c.y;
    if (dx * dx + dy * dy > R2) continue;
    h.pris = state.tick + M.paraTics; n++;
  }
  return n;
}

/** Un tic de la méduse `c` : dérive, puis soin et paralysie quand leur minuterie est écoulée. `vitesse` : tuiles par seconde (ailes comprises). */
export function meduseCelesteTic(state: GameState, c: Creature, humans: readonly Human[], vitesse: number, tps: number): void {
  let st = c.cel;
  if (st === undefined) {
    const f = pointDeFlane(state, c);
    st = c.cel = { x: f.x, y: f.y, soin: M.soinTous - ((c.id * 17) % 60), para: M.paraTous - ((c.id * 29) % 45) };
  }
  // cible de dérive : l'organe blessé le plus proche, revu à intervalle régulier ; sinon la flânerie
  if ((state.tick + c.id) % M.revue === 0) {
    const b = organeBlesse(state, c.x, c.y);
    const p = b ?? pointDeFlane(state, c);
    st.x = p.x; st.y = p.y;
  }
  const dx = st.x - c.x, dy = st.y - c.y, d = Math.hypot(dx, dy);
  if (d > 0.05) {
    const step = Math.min(d, vitesse / tps);
    c.x += (dx / d) * step; c.y += (dy / d) * step;
  }
  if (--st.soin <= 0) { st.soin = M.soinTous; soigner(state, c); }
  if (--st.para <= 0) { st.para = M.paraTous; paralyser(state, c, humans); }
}

/** Sauvegarde : un état de méduse abîmé est oublié (il se reforme au tic suivant). */
export function assainirMeduseCeleste(state: GameState): void {
  for (const c of state.creatures.values()) {
    const s = c.cel;
    if (s !== undefined && !(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.soin) && Number.isFinite(s.para))) delete c.cel;
  }
}
