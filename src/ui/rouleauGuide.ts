/**
 * Guide du Rouleau-forge, le tout premier boss : une consigne dans la pastille Objectifs, avant et pendant le combat.
 * Avant : les 1 à 2 assauts qui précèdent le boss, combien d'épines et de parois poser du côté de l'attaque
 * (une seconde ligne de parois), avec le bouton Voir sur la route. Pendant : « blindé, attends la soupape »
 * puis « soupape ouverte, frappe maintenant ». Logique pure, sans DOM : le HUD l'affiche comme un conseil de défense
 * (famille « boss- »), il passe devant « il manque des épines » et devant un revenu bas dont le stock paie les épines, jamais devant une coupure ni un revenu à sec.
 */
import { BOSS, ORGANS } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState, OrganId } from '../sim/types';
import { compass } from './dom';
import { bossProchain } from './boss';
import { onSide, type DefenseAdvice } from './defense';

export const ROULEAU_GUIDE = {
  /** épines à tenir du côté de l'attaque avant le boss */
  epines: 4,
  /** parois à tenir du côté de l'attaque (la seconde ligne), dès que la paroi est débloquée */
  parois: 2,
  /** nombre d'assauts avant le boss (lui compris) pendant lesquels la consigne est donnée */
  assauts: 2,
};

const pl = (n: number, one: string, many: string): string => n + ' ' + (n > 1 ? many : one);

/** Le Rouleau-forge vivant, ou null. */
function rouleauVivant(state: GameState): { cd3?: number } | null {
  for (const h of state.humans.values()) if (h.type === 'rouleau' && h.hp > 0) return h;
  return null;
}

/** Épines et parois reliées et finies du côté annoncé (tout près du cerveau compte pour tous les côtés). */
export function defenseDuCote(state: GameState): { epines: number; parois: number } {
  const dirs = [state.waves.dir];
  let epines = 0, parois = 0;
  for (const o of state.organs.values()) {
    if (o.building > 0 || !o.connected || (o.type !== 'epine' && o.type !== 'paroi')) continue;
    if (!onSide(state, o.x, o.y, dirs)) continue;
    if (o.type === 'epine') epines++; else parois++;
  }
  return { epines, parois };
}

/** Épines et parois qu'il manque du côté annoncé pour tenir le Rouleau-forge (les parois seulement une fois débloquées). */
export function rouleauManque(state: GameState): { epines: number; parois: number } {
  const a = defenseDuCote(state);
  const mur = state.evo.stage >= (ORGANS.paroi.stage || 1);
  return { epines: Math.max(0, ROULEAU_GUIDE.epines - a.epines), parois: mur ? Math.max(0, ROULEAU_GUIDE.parois - a.parois) : 0 };
}

/** La consigne du Rouleau-forge, ou null. */
export function conseilRouleau(state: GameState): DefenseAdvice | null {
  if (state.gameOver) return null;
  const w = state.waves;
  const R = BOSS.rouleau;
  const tap = (touch: boolean): string => (touch ? 'Touche' : 'Clique');

  // pendant le combat : blindé, puis soupape ouverte
  const h = rouleauVivant(state);
  if (h !== null) {
    if (h.cd3 === 1) {
      return {
        id: 'boss-rouleau-soupape', test: () => false,
        text: 'Soupape ouverte : frappe maintenant (' + Math.round(R.ouvert * 100) + ' % des dégâts)',
        step: () => 'Le Rouleau-forge s’arrête et encaisse bien plus. Lance toutes tes créatures sur lui et concentre tes tirs pendant ' + Math.round(R.soupape / TPS) + ' s, avant qu’il se referme.',
      };
    }
    return {
      id: 'boss-rouleau-blinde', test: () => false,
      text: 'Blindé (' + Math.round(R.blinde * 100) + ' % des dégâts) : attends la soupape',
      step: () => 'Le Rouleau-forge écrase tes parois, tiens-les. Toutes les ' + Math.round((R.chauffe + R.soupape) / TPS) + ' s sa soupape s’ouvre : vapeur blanche et sifflet. Garde tes créatures en réserve, et frappe à ce moment-là.',
    };
  }

  // avant le combat : les assauts qui précèdent le boss, en calme seulement
  if (w.phase === 'assaut') return null;
  const p = bossProchain(state);
  if (p === null || p.boss !== 'rouleau' || p.assaut - w.number >= ROULEAU_GUIDE.assauts) return null;
  const { epines: manqueE, parois: manqueP } = rouleauManque(state);
  // la direction du boss n'est connue qu'à l'annonce de son assaut : avant, on donne celle de l'assaut qui vient
  const entete = 'Rouleau-forge à l’assaut ' + p.assaut;
  const cote = 'Par ' + compass(w.dir) + (p.assaut === w.number ? ', côté de l’attaque. ' : ', comme l’assaut ' + w.number + '. ');
  if (manqueE === 0 && manqueP === 0) {
    // tout est posé : seulement le dernier calme avant lui, pour dire quoi faire du combat (et ne pas masquer « il manque des épines »)
    if (p.assaut !== w.number) return null;
    return {
      id: 'boss-rouleau-pret', cible: 'route', test: () => false,
      text: entete + ' : ta défense est prête',
      step: () => 'Garde de la biomasse et des créatures en réserve. Il est blindé presque tout le temps : frappe quand sa soupape s’ouvre (vapeur blanche, sifflet).',
    };
  }
  const outil: OrganId = manqueE > 0 ? 'epine' : 'paroi';
  const parts: string[] = [];
  if (manqueE > 0) parts.push(pl(manqueE, 'épine', 'épines'));
  if (manqueP > 0) parts.push(pl(manqueP, 'paroi', 'parois'));
  const cout = ORGANS[outil].cost as Record<string, number>;
  const lacks = Object.keys(cout).filter((id) => cout[id] > (state.stock[id as 'fer'] || 0)).map((id) => id === 'biomasse' ? 'de la biomasse' : 'du fer');
  return {
    id: 'boss-rouleau-prepare', cible: 'route', outil, test: () => false,
    text: entete + ' : pose ' + parts.join(' et '),
    step: (tool, touch) => cote + (lacks.length > 0
      ? 'Pas assez de stock : il te faut ' + lacks.join(' et ') + '. Relie un gisement ou attends que le stock monte.'
      : tool.kind === 'organe' && tool.organ === outil
        ? 'Bouton Voir, puis ' + tap(touch).toLowerCase() + ' le tapis vivant près du chemin' + (outil === 'paroi' ? ', derrière les épines : c’est ta seconde ligne' : '') + ', et Poser.'
        : 'Ouvre Défense, choisis ' + ORGANS[outil].name + ', puis le bouton Voir pour trouver le chemin.'),
  };
}
