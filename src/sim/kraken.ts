/**
 * KRAKEN DES LACS : la méga aquatique. Couvé par l'Abysse (organe posé au bord d'un grand lac), il ne quitte jamais l'eau : il nage
 * d'un lac relié à l'autre (une route d'eau calculée par un parcours en largeur, gardée dans Creature.kr), et ses huit tentacules
 * jaillissent des rives. Tout humain, véhicule ou barge à portée est saisi puis entraîné sous l'eau (Human.pris le fige), les
 * bastions du bord sont fouettés. Sous l'eau il est intouchable (Creature.burrow) ; il n'émerge que pour frapper, et la nuit sa
 * portée et le nombre de ses prises grandissent. Hors de portée des rives il ne sert à rien.
 *
 * Ce module ne touche rien tant qu'aucun Kraken n'existe. Tout est déterministe : aucun hasard, seulement l'ordre des
 * parcours et les positions. Le combat (combat.ts) lui passe la liste des humains vivants et ses multiplicateurs de dégâts.
 */
import { HUMANS, KRAKEN } from '../content/content';
import { eclipseEnCours } from './eclipse';
import type { Creature, GameState, Human, KrakenEtat, Organ, Outpost, Pt, PostureId } from './types';
import { Terrain, tkey, TPS } from './types';
import { terrainAt } from './world';

// ---------------------------------------------------------------- jour et nuit
/** Période du cycle jour et nuit (8 minutes), la même que celle de l'affichage (cielMath.ts). */
const PERIODE_JOUR = 8 * 60 * TPS;
/** Force de la nuit, de 0 (jour) à 1 (pleine nuit) : même courbe que teinteCycle de l'affichage, recopiée pour que la simulation n'en dépende pas. */
export function nuitKraken(tick: number): number {
  const p = (((tick % PERIODE_JOUR) + PERIODE_JOUR) % PERIODE_JOUR) / PERIODE_JOUR;
  const c = 0.5 - 0.5 * Math.cos(p * 2 * Math.PI);
  return Math.max(0, Math.min(1, 1.5 * c - 0.25));
}
/** Vrai si la nuit est assez noire pour que le Kraken remonte. */
/** Vrai si le Kraken remonte : éclipse en cours, sinon nuit profonde du cycle (hors heure imposée du Bac à sable). */
export const estNuitKraken = (state: GameState): boolean => eclipseEnCours(state) || nuitProfonde(state.tick);
export const nuitProfonde = (tick: number): boolean => nuitKraken(tick) >= KRAKEN.nuitSeuil;

// ---------------------------------------------------------------- eau
const eau = (state: GameState, x: number, y: number): boolean => terrainAt(state, Math.floor(x), Math.floor(y)) === Terrain.Eau;

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

/** Parcours en largeur dans l'eau : tampons réutilisés, rien n'est alloué d'un appel à l'autre sauf la table des tuiles vues. */
const QX = new Int32Array(KRAKEN.bfsMax + 8);
const QY = new Int32Array(KRAKEN.bfsMax + 8);
const QP = new Int32Array(KRAKEN.bfsMax + 8);

/**
 * Nombre de tuiles d'eau reliées à (x, y) (8 voisins, sans couper les coins), compté jusqu'à `cap` : au-delà on s'arrête.
 * 0 si (x, y) n'est pas de l'eau.
 */
export function tailleLac(state: GameState, x: number, y: number, cap: number): number {
  x = Math.floor(x); y = Math.floor(y);
  if (!eau(state, x, y)) return 0;
  const vu = new Set<number>([tkey(x, y)]);
  let n = 0, w = 1;
  QX[0] = x; QY[0] = y;
  while (n < w && n < cap) {
    const cx = QX[n], cy = QY[n]; n++;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k], ny = cy + DY[k];
      if (w >= QX.length - 1) return cap;
      const kk = tkey(nx, ny);
      if (vu.has(kk) || !eau(state, nx, ny)) continue;
      if (k >= 4 && !(eau(state, cx + DX[k], cy) && eau(state, cx, cy + DY[k]))) continue;
      vu.add(kk); QX[w] = nx; QY[w] = ny; w++;
    }
  }
  return Math.min(cap, w);
}

/** Une tuile d'eau d'un grand lac (au moins KRAKEN.lacMin tuiles reliées) à moins de `rayon` tuiles de (x, y), la plus proche ; null sinon. */
export function lacProche(state: GameState, x: number, y: number, rayon: number = KRAKEN.rayonPose): Pt | null {
  const R = Math.ceil(rayon);
  let best: Pt | null = null, bd = Infinity;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = dx * dx + dy * dy;
      if (d > rayon * rayon || d >= bd || !eau(state, x + dx, y + dy)) continue;
      if (tailleLac(state, x + dx, y + dy, KRAKEN.lacMin) < KRAKEN.lacMin) continue;
      bd = d; best = { x: x + dx, y: y + dy };
    }
  }
  return best;
}

/** Où naît le Kraken : le centre de la tuile d'eau du grand lac la plus proche de l'Abysse (un peu plus loin que la pose, par prudence). */
export function krakenNaissance(state: GameState, o: Organ): Pt | null {
  const t = lacProche(state, o.x, o.y, KRAKEN.rayonPose + 3);
  return t === null ? null : { x: t.x + 0.5, y: t.y + 0.5 };
}

/** Le Kraken vivant, ou undefined. */
export function krakenVivant(state: GameState): Creature | undefined {
  for (const c of state.creatures.values()) if (c.type === 'kraken' && c.hp > 0) return c;
  return undefined;
}

// ---------------------------------------------------------------- route à la nage
interface Plan { route: number[]; bx: number; by: number; d2: number }
const plan: Plan = { route: [], bx: 0, by: 0, d2: 0 };

/**
 * Route d'eau de (sx, sy) vers la tuile d'eau reliée la plus proche de (gx, gy) : points tous les 3 pas, rangés de l'arrivée vers le départ
 * (on dépile par la fin). Renvoie le plan (objet réutilisé) ; sa distance finale au but est plan.d2 (carré, en tuiles).
 */
function chercherRoute(state: GameState, sx: number, sy: number, gx: number, gy: number): Plan {
  sx = Math.floor(sx); sy = Math.floor(sy);
  const idx = new Map<number, number>([[tkey(sx, sy), 0]]);
  QX[0] = sx; QY[0] = sy; QP[0] = -1;
  let n = 0, w = 1, best = 0, bd = (sx + 0.5 - gx) * (sx + 0.5 - gx) + (sy + 0.5 - gy) * (sy + 0.5 - gy);
  while (n < w && bd > 0.3) {
    const cx = QX[n], cy = QY[n], ci = n; n++;
    for (let k = 0; k < 8; k++) {
      if (w >= KRAKEN.bfsMax) break;
      const nx = cx + DX[k], ny = cy + DY[k];
      const kk = tkey(nx, ny);
      if (idx.has(kk) || !eau(state, nx, ny)) continue;
      if (k >= 4 && !(eau(state, cx + DX[k], cy) && eau(state, cx, cy + DY[k]))) continue;
      idx.set(kk, w); QX[w] = nx; QY[w] = ny; QP[w] = ci;
      const d = (nx + 0.5 - gx) * (nx + 0.5 - gx) + (ny + 0.5 - gy) * (ny + 0.5 - gy);
      if (d < bd) { bd = d; best = w; }
      w++;
    }
  }
  const out = plan.route; out.length = 0;
  let i = best, pas = 0;
  while (i > 0) {
    if (pas % 3 === 0 || i === best) out.push(QX[i], QY[i]);
    pas++;
    i = QP[i];
  }
  plan.bx = QX[best]; plan.by = QY[best]; plan.d2 = bd;
  return plan;
}

/** Ordre du joueur : envoyer le Kraken vers le lac de la tuile d'eau (x, y). Il faut que l'eau soit reliée à celle où il nage. */
export function ordonnerKraken(state: GameState, x: number, y: number): { ok: boolean; reason?: string } {
  const c = krakenVivant(state);
  if (c === undefined) return { ok: false, reason: "Aucun Kraken ne nage dans tes lacs." };
  x = Math.floor(x); y = Math.floor(y);
  if (!eau(state, x, y)) return { ok: false, reason: 'Choisis une tuile d’eau.' };
  const p = chercherRoute(state, c.x, c.y, x + 0.5, y + 0.5);
  if (p.d2 > 6.5) return { ok: false, reason: 'Ce lac n’est pas relié à l’eau où nage le Kraken.' };
  const kr = etat(c);
  kr.ord = { x, y };
  kr.route = p.route.slice();
  kr.pl = state.tick + KRAKEN.replan;
  kr.ig = undefined; kr.igt = undefined;
  return { ok: true };
}

/** Peut-on envoyer le Kraken là ? (sans rien changer ; pour la visée de l'interface) */
export function planKraken(state: GameState, x: number, y: number): { ok: boolean; reason?: string } {
  const c = krakenVivant(state);
  if (c === undefined) return { ok: false, reason: "Aucun Kraken ne nage dans tes lacs." };
  if (!eau(state, Math.floor(x), Math.floor(y))) return { ok: false, reason: 'Choisis une tuile d’eau.' };
  const p = chercherRoute(state, c.x, c.y, Math.floor(x) + 0.5, Math.floor(y) + 0.5);
  return p.d2 > 6.5 ? { ok: false, reason: 'Ce lac n’est pas relié à l’eau où nage le Kraken.' } : { ok: true };
}

// ---------------------------------------------------------------- état
function etat(c: Creature): KrakenEtat {
  let kr = c.kr;
  if (kr === undefined) {
    const ta = new Array<number>(KRAKEN.tentacules * 5).fill(0);
    for (let i = 0; i < KRAKEN.tentacules; i++) ta[i * 5 + TA_T0] = -100000; // tous reposés dès la naissance
    kr = { route: [], up: 0, ta, pl: 0, ha: 0, ord: { x: Math.floor(c.x), y: Math.floor(c.y) } };
    c.kr = kr;
  }
  return kr;
}

/** Vrai si l'état lu dans une sauvegarde est sain. */
export function krakenSain(kr: KrakenEtat | undefined): boolean {
  return kr !== undefined && Array.isArray(kr.route) && kr.route.every((v) => Number.isFinite(v)) && Array.isArray(kr.ta)
    && kr.ta.length === KRAKEN.tentacules * 5 && kr.ta.every((v) => Number.isFinite(v)) && Number.isFinite(kr.up) && Number.isFinite(kr.pl) && Number.isFinite(kr.ha);
}

/** Tentacule `i` : [mode, x, y, t0, id]. Mode 0 repos, 1 saisit un humain, 2 fouette un bastion, 3 fouette un humain. */
export const TA_MODE = 0, TA_X = 1, TA_Y = 2, TA_T0 = 3, TA_ID = 4;

/** Progression 0 à 1 du geste d'un tentacule (jaillissement puis retrait) : la saisie dure sort + tire tics, le fouet 22. */
export function dureeGeste(mode: number): number { return mode === 1 ? KRAKEN.sort + KRAKEN.tire : 22; }

const rayonPoste = (p: Outpost): number => (p.kind === 'forteresse' ? 2.2 : p.kind === 'bastion' ? 1.4 : 0.9);

/** Vrai si un tentacule peut saisir cet humain : à pied, en véhicule ou en barge, jamais un boss, jamais un drone. */
function saisissable(h: Human): boolean {
  const d = HUMANS[h.type];
  if (d.boss === true || h.pris !== undefined || h.hp <= 0) return false;
  return d.flying !== true || d.role === 'barge';
}

/**
 * Un tic du Kraken. `humains` : tous les humains vivants ; `posture` : consigne de l'Abysse ; `mult`, `siege` : multiplicateurs de dégâts
 * des créatures contre les humains et les structures ; `vitesse` : sa vitesse de nage (tuiles par seconde).
 */
export function krakenTic(state: GameState, c: Creature, humains: Human[], posture: PostureId, mult: number, siege: number, vitesse: number): void {
  const kr = etat(c);
  const tick = state.tick;
  // une éclipse en cours vaut une nuit (comme pour les noctules, estNuit) ; sinon bac à sable : heure imposée
  const nuit = eclipseEnCours(state) || (state.bac?.heure !== undefined ? state.bac.heure === 'nuit' : nuitProfonde(tick));
  const portee = nuit ? KRAKEN.portee.nuit : KRAKEN.portee.jour;
  const simult = nuit ? KRAKEN.simultanes.nuit : KRAKEN.simultanes.jour;

  // --- les tentacules : gestes en cours
  let prises = 0, actifs = 0;
  const ta = kr.ta;
  for (let i = 0; i < KRAKEN.tentacules; i++) {
    const b = i * 5;
    const mode = ta[b];
    if (mode === 0) continue;
    const ecoule = tick - ta[b + TA_T0];
    if (mode === 1) {
      const h = state.humans.get(ta[b + TA_ID]);
      if (h === undefined || h.hp <= 0) { ta[b] = 0; ta[b + TA_T0] = tick; if (h !== undefined) delete h.pris; continue; }
      if (ecoule >= KRAKEN.sort + KRAKEN.tire) {
        // il passe sous l'eau : les dégâts de l'entraînement, puis le tentacule se retire
        h.hp -= KRAKEN.noie * mult;
        delete h.pris;
        ta[b] = 0; ta[b + TA_T0] = tick;
        state.events.push({ type: 'krakenNoie', x: h.x, y: h.y });
        if (h.hp <= 0) state.krakenNoyes = (state.krakenNoyes ?? 0) + 1;
        continue;
      }
      if (ecoule > KRAKEN.sort) {
        // entraîné vers le corps (courbe douce) ; le tentacule suit sa victime
        const p = (ecoule - KRAKEN.sort) / KRAKEN.tire;
        const e = p * p * (3 - 2 * p) * 0.9;
        h.x = ta[b + TA_X] + (c.x - ta[b + TA_X]) * e;
        h.y = ta[b + TA_Y] + (c.y - ta[b + TA_Y]) * e;
      }
      prises++; actifs++;
    } else {
      if (ecoule >= dureeGeste(mode)) { ta[b] = 0; ta[b + TA_T0] = tick; continue; }
      actifs++;
    }
  }

  // --- repérage (tous les trois tics) : un humain tout près le garde à la surface ; les proies à portée sont saisies,
  // la plus proche d'abord, autant que de tentacules libres et de prises permises
  let sortie = false;
  if ((tick + c.id) % 3 === 0) {
    const r2 = portee * portee;
    for (let i = 0; i < humains.length; i++) {
      const h = humains[i];
      if (h.hp <= 0) continue;
      const dx = h.x - c.x, dy = h.y - c.y;
      if (dx * dx + dy * dy <= 4 * r2) { sortie = true; break; }
    }
    while (prises < simult) {
      const b = libre(ta, tick);
      if (b < 0) break;
      let proie: Human | undefined, pd = r2;
      for (let i = 0; i < humains.length; i++) {
        const h = humains[i];
        if (!saisissable(h)) continue;
        const dx = h.x - c.x, dy = h.y - c.y, d = dx * dx + dy * dy;
        if (d < pd) { pd = d; proie = h; }
      }
      if (proie === undefined) break;
      ta[b] = 1; ta[b + TA_X] = proie.x; ta[b + TA_Y] = proie.y; ta[b + TA_T0] = tick; ta[b + TA_ID] = proie.id;
      proie.pris = tick + KRAKEN.sort + KRAKEN.tire + 2;
      state.events.push({ type: 'krakenSaisit', x: c.x, y: c.y, tx: proie.x, ty: proie.y });
      prises++; actifs++;
    }
    // fouets : les tentacules restés libres frappent bastions et boss à portée (et, la nuit, n'importe quel humain)
    for (let i = 0; i < KRAKEN.tentacules; i++) {
      const b = i * 5;
      if (ta[b] !== 0 || tick - ta[b + TA_T0] < KRAKEN.repos || (tick + i * 4) % KRAKEN.fouetTous > 2) continue;
      const cible = cibleFouet(state, c, humains, portee, nuit);
      if (cible === null) break;
      ta[b] = cible.poste !== undefined ? 2 : 3; ta[b + TA_T0] = tick;
      if (cible.poste !== undefined) {
        const p = cible.poste;
        ta[b + TA_X] = p.x + 0.5; ta[b + TA_Y] = p.y + 0.5; ta[b + TA_ID] = p.id;
        p.hp -= KRAKEN.fouet * mult * siege;
      } else {
        const h = cible.humain as Human;
        ta[b + TA_X] = h.x; ta[b + TA_Y] = h.y; ta[b + TA_ID] = h.id;
        h.hp -= KRAKEN.fouetHumain * mult;
      }
      state.events.push({ type: 'krakenFouet', x: c.x, y: c.y, tx: ta[b + TA_X], ty: ta[b + TA_Y] });
      actifs++;
    }
  }

  // --- surface : il émerge pour frapper (et, la nuit, dès que des humains approchent), puis replonge
  const etaitSous = c.burrow === true;
  if (actifs > 0 || (nuit && sortie)) kr.up = tick + KRAKEN.emerge;
  c.burrow = tick >= kr.up;
  if (etaitSous && !c.burrow) state.events.push({ type: 'krakenSurgit', x: c.x, y: c.y });
  if (c.burrow && tick % TPS === 0) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * KRAKEN.soin);

  // --- route : une proie en vue, sinon le lieu où l'envoie la consigne
  if (!eau(state, c.x, c.y)) rejoindreEau(state, c);
  if (prises === 0 && tick >= kr.pl) {
    kr.pl = tick + KRAKEN.replan;
    choisirBut(state, c, kr, humains, posture, portee);
  }
  if (prises === 0 && kr.route.length >= 2) nager(state, c, kr, vitesse);
}

/** Un tentacule libre (au repos depuis assez longtemps), ou -1. */
function libre(ta: number[], tick: number): number {
  for (let i = 0; i < KRAKEN.tentacules; i++) if (ta[i * 5] === 0 && tick - ta[i * 5 + TA_T0] >= KRAKEN.repos) return i * 5;
  return -1;
}

/** Cible d'un fouet : l'avant-poste le plus proche à portée, sinon un boss, sinon (la nuit) l'humain le plus proche. */
const cf: { poste?: Outpost; humain?: Human } = {};
function cibleFouet(state: GameState, c: Creature, humains: Human[], portee: number, nuit: boolean): { poste?: Outpost; humain?: Human } | null {
  cf.poste = undefined; cf.humain = undefined;
  let bd = Infinity;
  for (const p of state.outposts.values()) {
    if (p.hp <= 0 || p.shielded) continue;
    const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
    const r = portee + rayonPoste(p);
    const d = dx * dx + dy * dy;
    if (d <= r * r && d < bd) { bd = d; cf.poste = p; }
  }
  if (cf.poste !== undefined) return cf;
  const r2 = portee * portee;
  for (let i = 0; i < humains.length; i++) {
    const h = humains[i];
    if (h.hp <= 0 || h.pris !== undefined) continue;
    if (!nuit && HUMANS[h.type].boss !== true) continue;
    const dx = h.x - c.x, dy = h.y - c.y, d = dx * dx + dy * dy;
    if (d < r2 && d < bd) { bd = d; cf.humain = h; }
  }
  return cf.humain !== undefined ? cf : null;
}

/** Remet le Kraken à l'eau si la tuile sous lui n'en est plus (un nœud a pu forcer du sol) : l'eau la plus proche dans trois tuiles. */
function rejoindreEau(state: GameState, c: Creature): void {
  let best = -1, bd = Infinity;
  const x0 = Math.floor(c.x), y0 = Math.floor(c.y);
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if (!eau(state, x0 + dx, y0 + dy)) continue;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = (dx + 3) * 7 + (dy + 3); }
  }
  if (best < 0) return;
  c.x = x0 + Math.floor(best / 7) - 3 + 0.5; c.y = y0 + (best % 7) - 3 + 0.5;
}

/**
 * But du moment, tous les KRAKEN.replan tics : l'humain le plus proche à portée de vue (la rive la plus proche de lui dans cette eau),
 * sinon, selon la consigne, la rive la plus proche d'un bastion (Assaut) ou le lieu d'attente. Une proie que l'eau n'approche
 * pas à portée est ignorée un moment.
 */
function choisirBut(state: GameState, c: Creature, kr: KrakenEtat, humains: Human[], posture: PostureId, portee: number): void {
  const v2 = KRAKEN.vision * KRAKEN.vision;
  let cible: Human | undefined, bd = Infinity;
  if (posture !== 'garde') {
    for (let i = 0; i < humains.length; i++) {
      const h = humains[i];
      if (h.hp <= 0 || !saisissable(h)) continue;
      if (h.id === kr.ig && state.tick < (kr.igt ?? 0)) continue;
      const dx = h.x - c.x, dy = h.y - c.y, d = dx * dx + dy * dy;
      if (d < v2 && d < bd) { bd = d; cible = h; }
    }
  }
  if (cible !== undefined) {
    if (bd <= portee * portee * 0.5) { kr.route.length = 0; return; } // déjà à portée : il attend qu'elle approche
    const p = chercherRoute(state, c.x, c.y, cible.x, cible.y);
    if (p.d2 <= (portee - 0.5) * (portee - 0.5)) { kr.route = p.route.slice(); return; }
    kr.ig = cible.id; kr.igt = state.tick + 8 * TPS; // aucune rive à portée de cette proie
    kr.route.length = 0;
    return;
  }
  if (posture === 'siege') {
    let cp: Outpost | undefined, pd = Infinity;
    for (const p of state.outposts.values()) {
      if (p.hp <= 0 || p.shielded) continue;
      const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y, d = dx * dx + dy * dy;
      if (d < pd) { pd = d; cp = p; }
    }
    if (cp !== undefined && pd > portee * portee * 0.4) {
      const p = chercherRoute(state, c.x, c.y, cp.x + 0.5, cp.y + 0.5);
      kr.route = p.route.slice();
      return;
    }
    if (cp !== undefined) { kr.route.length = 0; return; }
  }
  // lieu d'attente (celui où il est né, ou où le joueur l'a envoyé)
  const o = kr.ord;
  if (o !== undefined && (c.x - o.x - 0.5) * (c.x - o.x - 0.5) + (c.y - o.y - 0.5) * (c.y - o.y - 0.5) > 4) {
    const p = chercherRoute(state, c.x, c.y, o.x + 0.5, o.y + 0.5);
    kr.route = p.route.slice();
  } else kr.route.length = 0;
}

/** Un pas de nage vers le prochain point de la route ; le Kraken ne quitte jamais l'eau (un point bloqué est abandonné). */
function nager(state: GameState, c: Creature, kr: KrakenEtat, vitesse: number): void {
  const r = kr.route;
  const pas = vitesse / TPS;
  while (r.length >= 2) {
    const wx = r[r.length - 2] + 0.5, wy = r[r.length - 1] + 0.5;
    const dx = wx - c.x, dy = wy - c.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.6) { r.length -= 2; continue; }
    const k = Math.min(pas, d) / d;
    let nx = c.x + dx * k, ny = c.y + dy * k;
    if (!eau(state, nx, ny)) {
      // glisse le long de la rive, sinon renonce à ce point
      if (eau(state, nx, c.y)) ny = c.y;
      else if (eau(state, c.x, ny)) nx = c.x;
      else { r.length -= 2; continue; }
    }
    const a = Math.atan2(ny - c.y, nx - c.x);
    let da = a - kr.ha;
    da -= Math.PI * 2 * Math.round(da / (Math.PI * 2));
    kr.ha += Math.max(-0.12, Math.min(0.12, da));
    c.x = nx; c.y = ny;
    return;
  }
}
