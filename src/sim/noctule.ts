/**
 * NOCTULE : la bibitte du Perchoir (voir NOCTULE dans content.ts). Chauve-souris organique : le jour elle dort suspendue sous son
 * perchoir (inactive, hors d'atteinte), la nuit elle s'envole en essaim et chasse les humains, puis rentre à l'aube.
 *
 * Ce module ne contient que des fonctions pures (ou qui n'écrivent que dans la créature passée) : la chasse elle-même, les
 * postures et le drapeau de ralliement restent dans combat.ts, comme pour les autres créatures. Aucune part de hasard :
 * l'heure vient de state.tick (même courbe que l'affichage et le Kraken) ou du Bac à sable, les positions de repos du hachage.
 */
import { FUSEE, HAUTS_FAITS_NEUFS as HF, NOCTULE as N } from '../content/content';
import { eclipseEnCours } from './eclipse';
import { nuitKraken } from './kraken';
import { phareAllume } from './phare';
import { hash2 } from './rng';
import type { Creature, GameState, Human, Organ } from './types';
import { TPS } from './types';

/** Une zone éclairée par les humains : centre et rayon (tuiles). */
export interface Lumiere { x: number; y: number; r: number }

/** Vrai si c'est la nuit pour les noctules : une éclipse en cours, sinon l'heure imposée du Bac à sable, sinon la force de la nuit (cycle de 8 minutes) au-dessus du seuil. */
export function estNuit(state: GameState): boolean {
  if (state.eclipse !== undefined && eclipseEnCours(state)) return true;
  const h = state.bac?.heure;
  return h !== undefined ? h === 'nuit' : nuitKraken(state.tick) >= N.nuitSeuil;
}

/**
 * Les lumières humaines de la nuit : bastions et forteresse (projecteurs), camions de convoi (phares), tache éclairée du
 * projecteur du Zeppelin et du faisceau de la Tour-phare, fusées éclairantes allumées. De jour, aucune. `humains` : les humains en vie ce tic.
 */
export function lumieres(state: GameState, humains: readonly Human[]): Lumiere[] {
  const out: Lumiere[] = [];
  if (!estNuit(state)) return out;
  for (const p of state.outposts.values()) {
    if (p.hp <= 0) continue;
    const r = p.kind === 'forteresse' ? N.lumiere.forteresse : p.kind === 'bastion' ? N.lumiere.bastion : 0;
    if (r > 0) out.push({ x: Number.isInteger(p.x) ? p.x + 0.5 : p.x, y: Number.isInteger(p.y) ? p.y + 0.5 : p.y, r });
  }
  for (const h of humains) {
    if (h.hp <= 0) continue;
    if (h.type === 'camion') out.push({ x: h.x, y: h.y, r: N.lumiere.camion });
    else if (h.type === 'zeppelin' && h.sx !== undefined && h.sy !== undefined) out.push({ x: h.sx, y: h.sy, r: N.lumiere.zeppelin });
    else if (h.type === 'phare' && h.sx !== undefined && h.sy !== undefined && phareAllume(h)) out.push({ x: h.sx, y: h.sy, r: N.lumiere.phare }); // le grand faisceau de la Tour-phare
  }
  // fusées éclairantes : une fois éclatées, elles éclairent comme un projecteur (voir fusee.ts)
  if (state.fusees !== undefined) {
    for (const f of state.fusees) if (f.t >= FUSEE.montee && f.t < FUSEE.montee + FUSEE.eclat) out.push({ x: f.x, y: f.y, r: FUSEE.rayon });
  }
  return out;
}

/** La lumière qui éclaire (x, y), ou null. */
export function lumiereSur(lum: readonly Lumiere[], x: number, y: number): Lumiere | null {
  for (let i = 0; i < lum.length; i++) {
    const l = lum[i], dx = x - l.x, dy = y - l.y;
    if (dx * dx + dy * dy <= l.r * l.r) return l;
  }
  return null;
}

/** La lumière la plus proche de (x, y) à moins de `marge` tuiles de son bord, ou null (sert à fuir dans le bon sens). */
function lumierePlusProche(lum: readonly Lumiere[], x: number, y: number, marge: number): Lumiere | null {
  let best: Lumiere | null = null, bd = Infinity;
  for (let i = 0; i < lum.length; i++) {
    const l = lum[i], dx = x - l.x, dy = y - l.y, d = Math.sqrt(dx * dx + dy * dy) - l.r;
    if (d < marge && d < bd) { bd = d; best = l; }
  }
  return best;
}

/** Multiplicateur de dégâts d'une noctule sur `h` : isolé (aucun autre humain à pied à portée, `isole`) et hors de toute lumière (`ombre`). */
export function bonusNoctule(isole: boolean, eclaire: boolean): number {
  return (isole ? N.isole : 1) * (eclaire ? 1 : N.ombre);
}

/** Vrai si une noctule est éblouie à ce tic. */
export function estEblouie(state: GameState, c: Creature): boolean {
  return c.ebl !== undefined && c.ebl > state.tick;
}

/** Le perchoir d'une noctule : son foyer s'il existe, est achevé et relié ; sinon le perchoir achevé le plus proche ; sinon null. */
export function perchoirDe(state: GameState, c: Creature): Organ | null {
  const home = c.home !== undefined ? state.organs.get(c.home) : undefined;
  if (home !== undefined && home.type === 'perchoir' && home.building <= 0 && home.hp > 0) return home;
  let best: Organ | null = null, bd = Infinity;
  for (const o of state.organs.values()) {
    if (o.type !== 'perchoir' || o.building > 0 || o.hp <= 0) continue;
    const dx = o.x + 0.5 - c.x, dy = o.y + 0.5 - c.y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

/** Point où la noctule `id` pend sous le perchoir (tuile o) : une place propre à chacune, sous la branche. */
export function placeAuPerchoir(o: { x: number; y: number }, id: number): { x: number; y: number } {
  const a = hash2(id, 3, 11) * Math.PI * 2, r = 0.12 + hash2(id, 5, 13) * 0.5;
  return { x: o.x + 0.5 + Math.cos(a) * r * 1.2, y: o.y + 0.62 + Math.sin(a) * r * 0.5 };
}

/**
 * Le jour : la noctule rentre au perchoir et s'endort. Renvoie vrai si elle est prise en charge ce tic (elle vole vers son perchoir, ou
 * dort), faux la nuit (elle se réveille) : le reste de la boucle des créatures joue alors comme pour les autres.
 * `vitesse` : tuiles par seconde (ailes comprises). Sans perchoir (détruit, Bac à sable), elle flotte près du cerveau, éveillée mais inactive.
 */
export function noctuleJour(state: GameState, c: Creature, vitesse: number): boolean {
  if (estNuit(state)) {
    if (c.perche === true) delete c.perche;
    return false;
  }
  c.target = 0;
  delete c.ebl;
  if (c.retreat === true) c.retreat = undefined;
  const o = perchoirDe(state, c);
  if (o === null) {
    if (c.perche === true) delete c.perche;
    const bx = state.brain.x + 0.5 + Math.cos(c.id * 2.4) * 2, by = state.brain.y + 0.5 + Math.sin(c.id * 2.4) * 2;
    const dx = bx - c.x, dy = by - c.y, d = Math.hypot(dx, dy);
    if (d > 0.3) { const st = Math.min(d, vitesse / TPS); c.x += (dx / d) * st; c.y += (dy / d) * st; }
    return true;
  }
  const p = placeAuPerchoir(o, c.id);
  const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy), step = vitesse / TPS;
  if (c.perche === true) {
    // son perchoir a disparu pendant qu'elle dormait : elle se réveille et vole vers le plus proche, elle ne s'y téléporte pas
    if (d > 1) delete c.perche;
    else {
      // endormie : elle ne bouge plus, soigne ses blessures
      c.x = p.x; c.y = p.y;
      if (c.hp < c.maxHp) c.hp = Math.min(c.maxHp, c.hp + (c.maxHp * N.soin) / TPS);
      return true;
    }
  }
  if (d <= step || d <= 0.05) { c.x = p.x; c.y = p.y; c.perche = true; }
  else { c.x += (dx / d) * step; c.y += (dy / d) * step; }
  return true;
}

/**
 * La nuit : une noctule qui entre dans la lumière d'un projecteur ou d'un phare est éblouie, elle lâche sa proie et fuit la lumière.
 * Renvoie vrai si elle est éblouie ce tic (elle a déjà bougé : le reste de la boucle est sauté).
 */
export function noctuleEblouie(state: GameState, c: Creature, lum: readonly Lumiere[], vitesse: number): boolean {
  if (lum.length > 0 && lumiereSur(lum, c.x, c.y) !== null) c.ebl = state.tick + N.ebloui;
  if (!estEblouie(state, c)) { if (c.ebl !== undefined) delete c.ebl; return false; }
  c.target = 0;
  const l = lumierePlusProche(lum, c.x, c.y, 3);
  if (l === null) return true; // la lumière s'est éteinte : elle se ressaisit au bout de l'éblouissement
  let dx = c.x - l.x, dy = c.y - l.y, d = Math.hypot(dx, dy);
  if (d < 1e-4) { const a = c.id * 2.399963229728653; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
  const st = (vitesse * N.fuite) / TPS;
  c.x += (dx / d) * st; c.y += (dy / d) * st;
  return true;
}

/**
 * Haut fait « Aube au complet » : suit la nuit en cours (state.nuitNoctules, créé au premier tic de nuit, effacé à l'aube). Si aucune noctule
 * n'est morte pendant la nuit et qu'au moins HAUTS_FAITS_NEUFS.nuitNoctules veillent à l'aube, la nuit compte. Ne change rien au jeu.
 */
export function suiviNuit(state: GameState): void {
  if (estNuit(state)) { if (state.nuitNoctules === undefined) state.nuitNoctules = { perdue: false }; return; }
  const r = state.nuitNoctules;
  if (r === undefined) return;
  delete state.nuitNoctules;
  if (r.perdue) return;
  let n = 0;
  for (const c of state.creatures.values()) if (c.type === 'noctule' && c.hp > 0) n++;
  if (n >= HF.nuitNoctules) state.nuitsIntactes = (state.nuitsIntactes ?? 0) + 1;
}

/** Sauvegarde : un drapeau de sommeil ou un éblouissement abîmé est oublié (la noctule se rendort ou se ressaisit d'elle-même). */
export function assainirNoctules(state: GameState): void {
  for (const c of state.creatures.values()) {
    if (c.perche !== undefined && (c.perche !== true || c.type !== 'noctule')) delete c.perche;
    if (c.ebl !== undefined && !Number.isFinite(c.ebl)) delete c.ebl;
  }
}
