/** Interface du lance-ciel : conseil donné quand un volant humain paraît et que la colonie ne peut rien contre l'air. Logique pure, sans DOM. */
import { HUMANS, LANCECIEL, ORGANS } from '../content/content';
import type { GameState } from '../sim/types';
import { aDefenseAerienne } from './boss';
import { num } from './dom';

/** Vrai s'il y a au moins un volant humain vivant (les boss ont leur propre conseil). */
export function volantHumainEnVue(state: GameState): boolean {
  for (const h of state.humans.values()) if (h.hp > 0 && HUMANS[h.type].flying === true && HUMANS[h.type].boss !== true) return true;
  return false;
}

/**
 * Conseil de l'organe antiaérien adapté : null s'il n'y a ni volant humain ni besoin (défense aérienne déjà là).
 * Le lance-ciel n'est proposé qu'à partir de son stade (le cerveau le fait pousser) ; avant, l'aiguillon.
 */
export function conseilVolantHumain(state: GameState): string | null {
  if (!volantHumainEnVue(state) || aDefenseAerienne(state)) return null;
  const L = ORGANS.lanceciel;
  if (state.evo.stage >= L.stage) {
    return 'Des volants humains survolent tes défenses et tu n’as rien qui touche l’air. Pose un Lance-ciel (Défense) près du cerveau : il tire des grappes d’épines en cloche jusqu’à '
      + L.range + ' tuiles et ne vise que ce qui vole (dégâts x' + num(LANCECIEL.vsZepNacelle) + ' sur le Zeppelin). Les épines et les cracheurs ne les touchent pas.';
  }
  return 'Des volants humains survolent tes défenses et tu n’as rien qui touche l’air. Pose un aiguillon (Défense) près du cerveau : les épines et les cracheurs ne les touchent pas.';
}
