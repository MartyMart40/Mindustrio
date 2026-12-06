/**
 * NUÉE-MÈRE : la méga-bibitte la plus chère. Une immense raie organique qui plane lentement au-dessus de la carte et largue
 * sans cesse, de son ventre, des essaims de petites bibittes volantes (libellules irisées de l'escadrille, et de temps en
 * temps un frelon de siège) sur les humains. Elle ne frappe jamais elle-même.
 *
 * Cycle (tant qu'un humain est à moins de NUEEMERE.vision tuiles ; sinon elle plane et attend, dos fermé) :
 *  - croisière (`calme` tics) : le ventre est fermé, la carapace du dos ne laisse passer que `carapace` des dégâts ;
 *  - largage (`largage` tics) : le ventre est ouvert, elle subit `fragile` fois les dégâts, et lâche une salve de `essaim`
 *    libellules toutes les `ecart` tics. C'est son point faible, lisible à l'écran : fente lumineuse orangée sous le corps.
 *
 * Déterministe sans toucher au tirage de la partie : l'emplacement des bibittes lâchées vient d'un hachage du tic et des numéros.
 * Le combat (combat.ts) appelle `nueeMereTic` à chaque tic ; rien d'ici ne s'exécute sans Nuée-mère en vie.
 */
import { CREATURES, NUEEMERE } from '../content/content';
import { spawnCreature } from './combat';
import { hash2 } from './rng';
import type { Creature, GameState, Human, NueeEtat } from './types';

/** La Nuée-mère vivante, ou undefined. */
export function nueeMere(state: GameState): Creature | undefined {
  for (const c of state.creatures.values()) if (c.hp > 0 && CREATURES[c.type].nueemere === true) return c;
  return undefined;
}

/** Vrai pendant le largage : le ventre est ouvert, elle est vulnérable. */
export function nueeOuverte(c: Creature): boolean { return c.nm?.ouv === true; }

/** Multiplicateur des dégâts qu'elle reçoit dans l'état où elle est (carapace du dos fermée, ou ventre ouvert). */
export function nueeFacteur(c: Creature): number { return nueeOuverte(c) ? NUEEMERE.fragile : NUEEMERE.carapace; }

function etat(c: Creature): NueeEtat {
  let nm = c.nm;
  if (nm === undefined) nm = c.nm = { ph: NUEEMERE.calme, ouv: false, ec: 0, salve: 0, pv: c.hp };
  return nm;
}

/** Nombre de bibittes encore en vie larguées par elle. */
function larguees(state: GameState, c: Creature): number {
  let n = 0;
  for (const o of state.creatures.values()) if (o.mother === c.id && o.hp > 0) n++;
  return n;
}

/** Lâche une salve : `essaim` libellules irisées (et un frelon toutes les `frelonTous` salves), en couronne sous son ventre. Renvoie le nombre lâché. */
function salve(state: GameState, c: Creature, nm: NueeEtat): number {
  const N = NUEEMERE;
  const place = N.cap - larguees(state, c);
  if (place <= 0) return 0;
  const frelon = N.frelonTous > 0 && nm.salve % N.frelonTous === N.frelonTous - 1;
  const total = Math.min(place, N.essaim + (frelon ? 1 : 0));
  for (let i = 0; i < total; i++) {
    const type = frelon && i === total - 1 ? 'frelon' : 'irisee';
    const a = hash2(c.id + 3, state.tick, i + 11) * Math.PI * 2;
    const r = 0.4 + hash2(c.id + 5, state.tick, i + 29) * N.chute;
    const b = spawnCreature(state, type, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r);
    b.mother = c.id;
  }
  nm.salve++;
  state.nueeLarguees = (state.nueeLarguees ?? 0) + total;
  state.events.push({ type: 'nueeSalve', x: c.x, y: c.y, n: total });
  return total;
}

/**
 * Un tic de la Nuée-mère (appelé par le combat, avant son déplacement). `humans` : tous les humains du tic.
 * Module les dégâts reçus depuis le tic précédent selon la phase, puis fait avancer le cycle.
 */
export function nueeMereTic(state: GameState, c: Creature, humans: readonly Human[]): void {
  const N = NUEEMERE;
  const nm = etat(c);
  // carapace du dos fermée : une part des dégâts est absorbée ; ventre ouvert : ils sont aggravés
  const perte = nm.pv - c.hp;
  if (perte > 0) c.hp = Math.min(c.maxHp, nm.pv - perte * (nm.ouv ? N.fragile : N.carapace));
  nm.pv = c.hp;
  if (c.hp <= 0) return;
  // le cycle n'avance que devant des humains (sinon elle plane, dos fermé)
  let proche = false;
  const v2 = N.vision * N.vision;
  for (let i = 0; i < humans.length && !proche; i++) {
    const h = humans[i];
    if (h.hp <= 0) continue;
    const dx = h.x - c.x, dy = h.y - c.y;
    if (dx * dx + dy * dy <= v2) proche = true;
  }
  if (!proche) return;
  if (nm.ouv) {
    if (nm.ec > 0) nm.ec--;
    if (nm.ec <= 0) { salve(state, c, nm); nm.ec = N.ecart; }
  }
  if (--nm.ph <= 0) {
    nm.ouv = !nm.ouv;
    nm.ph = nm.ouv ? N.largage : N.calme;
    if (nm.ouv) { nm.ec = 0; state.events.push({ type: 'nueeOuvre', x: c.x, y: c.y }); }
  }
}

/** Sauvegarde : vrai si l'état de la Nuée-mère est sain (sinon il est oublié et se reforme au tic suivant). */
export function nueeSaine(nm: NueeEtat): boolean {
  return nm !== null && typeof nm === 'object' && Number.isFinite(nm.ph) && Number.isFinite(nm.ec) && Number.isFinite(nm.salve) && Number.isFinite(nm.pv) && typeof nm.ouv === 'boolean';
}

/** Rampe d'ouverture du ventre en tics, pour le dessin : le ventre s'ouvre et se referme en un instant plutôt que d'un coup. */
const RAMPE = 18;

/**
 * Ouverture du ventre pour le dessin, de 0 (fermé) à 1 (grand ouvert) : il s'ouvre au début du largage, se referme à la fin.
 * `salve` : avancement du largage, de 0 à 1 (0 hors largage). Ne sert qu'au rendu, jamais à la simulation.
 */
export function nueeAspect(c: Creature): { ouvert: number; salve: number } {
  const nm = c.nm;
  if (nm === undefined) return { ouvert: 0, salve: 0 };
  if (nm.ouv) {
    const dep = NUEEMERE.largage - nm.ph;
    return { ouvert: Math.max(0, Math.min(1, dep / RAMPE, nm.ph / RAMPE)), salve: Math.max(0, Math.min(1, dep / NUEEMERE.largage)) };
  }
  if (nm.salve === 0) return { ouvert: 0, salve: 0 }; // jamais ouverte : pas de refermeture à montrer
  const dep = NUEEMERE.calme - nm.ph;
  return { ouvert: Math.max(0, 1 - dep / RAMPE), salve: 0 };
}
