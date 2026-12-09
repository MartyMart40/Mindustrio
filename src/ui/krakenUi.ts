/**
 * Kraken des lacs côté interface : libellé du bouton de la fiche de l'Abysse, lignes de l'infobulle, texte de la barre de confirmation
 * de la visée, conseils. Logique pure et textes, sans DOM ; l'état (visée en cours, tuile choisie) vit dans app.ts.
 */
import { gesteVerbe } from './geste';
import { KRAKEN, ORGANS, STAGE_NAMES } from '../content/content';
import { krakenVivant, lacProche, planKraken, estNuitKraken } from '../sim/kraken';
import type { GameState, Organ, Pt } from '../sim/types';
import { Terrain, tkeyX, tkeyY, TPS } from '../sim/types';
import { terrainAt } from '../sim/world';

/** Libellé du bouton de la fiche (envoyer le Kraken vers un lac). */
export const LIBELLE_ENVOYER_KRAKEN = 'Envoyer le Kraken';

/** Bouton de la fiche de l'Abysse : présent tant qu'un Kraken vit. */
export function libelleKraken(state: GameState, o: Organ): string | undefined {
  if (ORGANS[o.type].abysse !== true || o.building > 0) return undefined;
  return krakenVivant(state) === undefined ? undefined : LIBELLE_ENVOYER_KRAKEN;
}

/** Lignes de l'infobulle de l'Abysse posé. */
export function lignesAbysse(state: GameState, o: Organ): { t: string; cls?: string }[] {
  if (o.building > 0) return [];
  const c = krakenVivant(state);
  const out: { t: string; cls?: string }[] = [];
  if (c === undefined) {
    if (o.couve === true && o.cooldown > 0) out.push({ t: 'Le Kraken couve : encore ' + Math.ceil(o.cooldown / TPS / 10) * 10 + ' s avant l’éclosion', cls: 'vx-tip-ok' });
    else if (lacProche(state, o.x, o.y) === null) out.push({ t: 'Aucun grand lac à portée : le Kraken ne naîtra pas', cls: 'vx-tip-bad' });
    else out.push({ t: 'Le Kraken éclora dans le lac voisin dès que le prix est réuni', cls: 'vx-tip-ok' });
    return out;
  }
  out.push({ t: 'Kraken : ' + Math.max(0, Math.ceil(c.hp)) + ' / ' + Math.ceil(c.maxHp) + (c.burrow === true ? ' (sous l’eau)' : ' (à la surface)'), cls: 'vx-tip-ok' });
  out.push({ t: gesteVerbe(true) + ' « ' + LIBELLE_ENVOYER_KRAKEN + ' » puis un lac relié au sien', cls: 'vx-tip-dim' });
  if (estNuitKraken(state)) out.push({ t: 'Il fait nuit : il frappe jusqu’à ' + KRAKEN.portee.nuit + ' tuiles des rives', cls: 'vx-tip-dim' });
  return out;
}

/** La barre de confirmation de la visée : consigne tant qu'aucune tuile n'est choisie, puis raison d'un refus ou départ. */
export function barreKraken(state: GameState, to: Pt | null): { text: string; ok: boolean; action: string } {
  if (to === null) return { text: gesteVerbe(true) + ' une tuile d’eau : le Kraken y nage.', ok: false, action: LIBELLE_ENVOYER_KRAKEN };
  const p = planKraken(state, to.x, to.y);
  if (!p.ok) return { text: p.reason || 'Il ne peut pas y aller.', ok: false, action: LIBELLE_ENVOYER_KRAKEN };
  const c = krakenVivant(state);
  const d = c === undefined ? 0 : Math.round(Math.hypot(to.x + 0.5 - c.x, to.y + 0.5 - c.y));
  return { text: 'Le Kraken nage sur environ ' + d + ' tuiles. Aucun coût.', ok: true, action: LIBELLE_ENVOYER_KRAKEN };
}

/** Une tuile du réseau (tapis) à moins de la portée de pose d'un grand lac : le conseil du stade 4 ne vaut que pour elle. Null si aucune. */
export function grandLacRelie(state: GameState): Pt | null {
  let n = 0;
  for (const k of state.tapis) {
    // un échantillon : une tuile de tapis sur cinq, six cents au plus, suffit à trouver un lac sans balayer tout le réseau
    if (k % 5 !== 0) continue;
    if (++n > 600) break;
    const x = tkeyX(k), y = tkeyY(k);
    if (terrainAt(state, x, y) !== Terrain.Sol) continue;
    const t = lacProche(state, x, y);
    if (t !== null) return { x, y };
  }
  return null;
}

/** Conseil donné au stade 4 quand un grand lac est relié (touché par le tapis). */
export function conseilKraken(): string {
  return 'Un grand lac touche ta colonie : pose un Abysse sur le tapis, à trois tuiles de l’eau au plus. Il couve le Kraken des lacs, une méga aquatique qui saisit tout humain à six tuiles des rives (plus loin la nuit) et fouette les bastions du bord. Prix colossal et couvaison de plusieurs minutes.';
}

/** Conseil donné quand le Kraken éclôt. */
export function conseilKrakenEclos(): string {
  return 'Le Kraken ne quitte jamais l’eau : il ne sert que près des rives. Sélectionne l’Abysse et ' + gesteVerbe() + ' « ' + LIBELLE_ENVOYER_KRAKEN + ' » pour l’envoyer vers un lac qui touche une route ou un bastion. Les humains finissent par lui envoyer des chasseurs de colosses.';
}

/** Conseil de stade : l'Abysse devient disponible. */
export function conseilStadeKraken(stage: number): string | null {
  const def = ORGANS.abysse;
  if (stage !== def.stage) return null;
  return 'Au stade ' + STAGE_NAMES[def.stage] + ', l’Abysse peut couver le Kraken des lacs, si un grand lac (' + KRAKEN.lacMin + ' tuiles d’eau reliées) touche ta colonie.';
}
