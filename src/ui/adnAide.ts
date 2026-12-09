/**
 * Découverte guidée de l’ADN : quatre aides, chacune montrée une seule fois par joueur (localStorage, pas par partie,
 * car l’ADN et ses rangs voyagent d’une planète à l’autre). Logique pure, sans DOM : l’interface passe le stockage.
 *  - premier ADN gagné : un toast qui dit où le dépenser ;
 *  - fossile génétique en vue ou proche : un conseil, avec la tuile à rejoindre ;
 *  - premier rang acheté : ce que ça change et ce que ça coûte (la foule grossit) ;
 *  - tant qu’un rang est achetable et qu’aucun n’a jamais été acheté : un repère sur la catégorie ADN (voir Hud).
 * « Revoir les conseils » (conseils.ts) oublie ces mémoires.
 */
import { ADN, SITES, SITE_RULES } from '../content/content';
import { TPS } from '../sim/types';
import type { GameState, Site } from '../sim/types';

/** Clés localStorage : « vu une fois » pour chaque aide. */
export const ADN_PREMIER_KEY = 'voracine.adn.premier';
export const ADN_FOSSILE_KEY = 'voracine.adn.fossile';
export const ADN_RANG_KEY = 'voracine.adn.rang';
export const ADN_KEYS: readonly string[] = [ADN_PREMIER_KEY, ADN_FOSSILE_KEY, ADN_RANG_KEY];

/** Distance (tuiles) à partir de laquelle un fossile est dit proche d’un tentacule relié ou du cerveau. */
export const FOSSILE_PROCHE = 30;

type Lecture = Pick<Storage, 'getItem'> | null | undefined;
type Ecriture = Pick<Storage, 'setItem'> | null | undefined;

/** Vrai si l’aide a déjà été montrée. Sans stockage, on ne répète rien : mieux vaut se taire que rabâcher. */
export function aideVue(st: Lecture, cle: string): boolean {
  try { return !st || st.getItem(cle) !== null; } catch { return true; }
}

export function noterAide(st: Ecriture, cle: string): void {
  try { if (st) st.setItem(cle, '1'); } catch { /* stockage indisponible */ }
}

/** Coût (en ADN) du premier rang d’une famille. */
export const COUT_PREMIER_RANG: number = ADN.cout;

/** Texte du premier ADN. Avec de quoi acheter un rang : l’ordre direct ; sinon, combien il en faut. */
export function textePremierAdn(adn: number): string {
  if (adn >= COUT_PREMIER_RANG) return 'Premier ADN ! Ouvre Évolution, catégorie ADN, pour renforcer tes Épines.';
  return 'Premier ADN ! Il t’en faut ' + COUT_PREMIER_RANG + ' pour un premier rang : Évolution, catégorie ADN, pour renforcer tes Épines.';
}

/** Conseil du premier fossile en vue ou proche. */
export function texteFossileProche(): string {
  return 'Un fossile génétique luit sur la carte : relie-le avec un tentacule pendant ' + Math.round(SITES.fossile.captureTicks / TPS) + ' secondes pour gagner ' + SITE_RULES.fossile.adn + ' ADN fossile.';
}

/** Après le premier fossile capté (le premier ADN a déjà été expliqué) : il en reste. */
export function texteFossileCapte(): string {
  return 'Il reste des fossiles génétiques à trouver, loin du cerveau (' + SITE_RULES.fossile.distMin + ' tuiles ou plus). Chacun donne ' + SITE_RULES.fossile.adn + ' ADN, une seule fois.';
}

/** Premier rang acheté : l’effet est permanent, le prix est une foule un peu plus nombreuse. */
export function textePremierRang(): string {
  return 'Premier rang d’ADN : il reste d’une planète à l’autre. En échange, les humains s’adaptent : ' + Math.round(ADN.parRang * 100) + ' % de foule en plus par rang.';
}

/** Ligne du bandeau « Maintenant » du panneau Évolution, tant que le premier rang n’a jamais été acheté. */
export const LIGNE_MAINTENANT_ADN = 'ADN à dépenser : un rang renforce toute une famille d’organes, pour de bon. Les Dards et les Fouets sont ouverts.';
export const PASTILLE_ADN = 'Premier rang';

/** Le premier fossile non capté qui est à l’écran ou à moins de FOSSILE_PROCHE tuiles du cerveau ou d’un segment relié. */
export function fossileProche(state: GameState, enVue: (x: number, y: number) => boolean): Site | null {
  const fossiles = (state.sites ?? []).filter((q) => q.kind === 'fossile' && !q.done);
  if (fossiles.length === 0) return null;
  for (const q of fossiles) if (enVue(q.x + 0.5, q.y + 0.5)) return q;
  const r2 = FOSSILE_PROCHE * FOSSILE_PROCHE;
  const b = state.brain;
  for (const q of fossiles) {
    if (b && (q.x - b.x) * (q.x - b.x) + (q.y - b.y) * (q.y - b.y) <= r2) return q;
  }
  for (const g of state.segments.values()) {
    if (!g.connected) continue;
    for (const q of fossiles) if ((q.x - g.x) * (q.x - g.x) + (q.y - g.y) * (q.y - g.y) <= r2) return q;
  }
  return null;
}
