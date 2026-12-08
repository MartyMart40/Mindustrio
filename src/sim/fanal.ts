/**
 * FANAL : l'organe 'fanal' (voir FANAL dans content.ts), lumière-leurre bioluminescente posée sur le réseau. Le jour il est inerte. La nuit
 * (estNuit : heure du cycle, éclipse, ou heure imposée du Bac à sable) un fanal achevé, relié et rechargé est allumé : les humains à moins de
 * FANAL.rayon tuiles lâchent leur cible pour le prendre pour cible (voir fanalAttire, appelée par la recherche de cible de combat.ts), ce
 * qui les éloigne des organes fragiles et les amène où le joueur a posé ses épines et ses noctules.
 * Touché fort (FANAL.seuil de sa vie maximale perdue en FANAL.fenetre tics) il s'éteint FANAL.calme tics, le temps de se recharger.
 * Aucune part de hasard : tout vient de l'état. L'état vit dans Organ.fanal (sauvegardé avec l'organe).
 */
import { FANAL } from '../content/content';
import { estNuit } from './noctule';
import type { FanalEtat, GameState, Organ } from './types';
import { TPS } from './types';

/** Vrai pour un fanal en état de briller (si c'est la nuit) : achevé, relié, vivant et rechargé. */
export function fanalPret(state: GameState, o: Organ): boolean {
  return o.type === 'fanal' && o.building <= 0 && o.connected && o.hp > 0 && (o.fanal === undefined || state.tick >= o.fanal.calme);
}

/** Vrai si ce fanal est allumé à ce tic (sert à l'affichage comme à la fiche). */
export function fanalAllume(state: GameState, o: Organ): boolean {
  return fanalPret(state, o) && estNuit(state);
}

/** Les fanaux allumés de la planète : liste vide de jour. */
export function fanauxAllumes(state: GameState): Organ[] {
  const out: Organ[] = [];
  if (!estNuit(state)) return out;
  for (const o of state.organs.values()) if (fanalPret(state, o)) out.push(o);
  return out;
}

/** Secondes avant que le fanal soit rechargé (0 si prêt). */
export function fanalRecharge(state: GameState, o: Organ): number {
  return o.fanal !== undefined && state.tick < o.fanal.calme ? Math.ceil((o.fanal.calme - state.tick) / TPS) : 0;
}

/**
 * Un tic : suit les dégâts reçus par chaque fanal, l'éteint s'il est touché fort, annonce son allumage. Renvoie les fanaux allumés
 * (la liste sert ensuite aux humains et aux noctules de ce tic). Sans fanal, ne fait que parcourir les organes.
 */
export function tickFanaux(state: GameState): Organ[] {
  const out: Organ[] = [];
  if (state.organs.size === 0) return out;
  const nuit = estNuit(state);
  for (const o of state.organs.values()) {
    if (o.type !== 'fanal' || o.building > 0) continue;
    let f = o.fanal;
    if (f === undefined) f = o.fanal = { pv: o.hp, depuis: state.tick, calme: 0, on: false };
    const ox = o.x + 0.5, oy = o.y + 0.5;
    if (o.hp > f.pv) f.pv = o.hp; // soigné : la fenêtre repart de plus haut
    if (state.tick >= f.calme && f.pv - o.hp >= FANAL.seuil * o.maxHp) {
      f.calme = state.tick + FANAL.calme;
      f.pv = o.hp; f.depuis = state.tick;
      if (f.on) { f.on = false; state.events.push({ type: 'fanalEteint', x: ox, y: oy }); }
      continue;
    }
    if (state.tick - f.depuis >= FANAL.fenetre) { f.depuis = state.tick; f.pv = o.hp; }
    const allume = nuit && fanalPret(state, o);
    if (allume !== f.on) {
      f.on = allume;
      if (allume) state.events.push({ type: 'fanalAllume', x: ox, y: oy });
    }
    if (allume) out.push(o);
  }
  return out;
}

/** Le fanal (parmi `fanaux`, les allumés) le plus proche de (x, y) à moins de `portee` tuiles, ou null. */
export function fanalProche(fanaux: readonly Organ[], x: number, y: number, portee: number = FANAL.rayon): Organ | null {
  let best: Organ | null = null, bd = portee * portee;
  for (let i = 0; i < fanaux.length; i++) {
    const o = fanaux[i], dx = o.x + 0.5 - x, dy = o.y + 0.5 - y, d = dx * dx + dy * dy;
    if (d <= bd) { bd = d; best = o; }
  }
  return best;
}

/** Sauvegarde : un état de fanal abîmé est oublié (il se reforme au tic suivant, fanal rechargé) ; un autre organe n'en porte pas. */
export function assainirFanaux(state: GameState): void {
  const fin = (...v: number[]): boolean => v.every((n) => Number.isFinite(n));
  for (const o of state.organs.values()) {
    const f = o.fanal as FanalEtat | undefined | null;
    if (f === undefined) continue;
    if (o.type !== 'fanal' || f === null || typeof f !== 'object' || !fin(f.pv, f.depuis, f.calme) || typeof f.on !== 'boolean') delete o.fanal;
  }
}
