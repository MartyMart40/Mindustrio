/**
 * Barre rapide, glisser depuis un bouton, peinture en série, défilement en bordure : logique pure, sans DOM.
 * L'état (appui, lot posé, aperçu) vit dans app.ts et hud.ts.
 */
import { ORGANS } from '../content/content';
import type { Cost, OrganId, Pt } from '../sim/types';
import { costText } from './pose';
import type { ModeDoigt } from './tactile';

/** Clé localStorage des derniers outils utilisés. */
export const RAPIDE_KEY = 'voracine.rapide';
/** Nombre de boutons de la barre rapide. */
export const RAPIDE_N = 4;
/** Côté d'un bouton de la barre rapide, en pixels. */
export const RAPIDE_PX = 44;
/** Distance (pixels) dont le doigt doit bouger depuis un bouton pour que cela devienne un glisser. */
export const GLISSE_BOUTON_PX = 12;
/** Décalage (pixels) de la visée au-dessus du doigt pendant un glisser depuis un bouton : le doigt ne cache pas la tuile. */
export const DECALE_VISEE_PX = 40;
/** Appui maintenu (ms) qui arme la peinture en série. */
export const PEINTURE_ARME_MS = 250;
/** Organes posés au plus par geste de peinture. */
export const PEINTURE_MAX = 8;
/** Marge (pixels) de la bordure qui fait défiler la vue, et vitesse maximale (pixels par seconde). */
export const BORDURE_PX = 56;
export const BORDURE_VITESSE = 520;

/** Un outil de la barre rapide : 'tentacule' ou un identifiant d'organe. */
export type CleRapide = string;
const ORGANES_PAR_DEFAUT: CleRapide[] = ['tentacule', 'epine', 'nodule', 'paroi'];

/** Vrai si la barre rapide doit s'afficher : préférence active et pose directe (un toucher agit). */
export function rapideVisible(pref: string, mode: ModeDoigt): boolean {
  return pref !== 'non' && mode === 'direct';
}

/**
 * La colonne de vue (Recentrer, Mes organes, carte) se replie sous « ... » quand un outil est en main ou que la barre rapide
 * occupe le même bord ; dépliée à la main, elle reste ouverte et la barre rapide s'efface pour ne pas la recouvrir.
 */
export function colonneRepliee(outilEnMain: boolean, rapideAffichee: boolean, ouverte: boolean): boolean {
  return (outilEnMain || rapideAffichee) && !ouverte;
}

/**
 * Au téléphone en portrait, le tiroir d'organes (Récolte, Défense, Favoris) s'ouvre au-dessus de la barre d'outils, là où se tient la
 * colonne de vue : sans précaution il recouvre « ... » et la carte, qui restent visibles à moitié mais ne répondent plus. La colonne
 * monte alors juste au-dessus du tiroir ; renvoie ce décalage en pixels, ou null quand elle ne tiendrait plus sous le haut libre de l'écran
 * (elle se cache alors le temps que le tiroir est ouvert).
 */
export function decalageColonneTiroir(hauteurTiroir: number, hauteurColonne: number, hauteurEcran: number, basColonne: number, hautLibre: number): number | null {
  if (hauteurTiroir <= 0) return 0;
  const decalage = Math.ceil(hauteurTiroir) + 6;
  return hauteurEcran - basColonne - decalage - hauteurColonne >= hautLibre ? decalage : null;
}

/** Ajoute une clé en tête (sans doublon), garde au plus `max` entrées. */
export function noterRecent(liste: CleRapide[], cle: CleRapide, max = RAPIDE_N): CleRapide[] {
  return [cle, ...liste.filter((c) => c !== cle)].slice(0, max);
}

/** Les boutons à montrer : les derniers outils, complétés par les valeurs par défaut, sans doublon, `n` au plus. */
export function boutonsRapides(recents: CleRapide[], valides: (c: CleRapide) => boolean, n = RAPIDE_N): CleRapide[] {
  const out: CleRapide[] = [];
  for (const c of [...recents, ...ORGANES_PAR_DEFAUT]) {
    if (out.length >= n) break;
    if (!out.includes(c) && valides(c)) out.push(c);
  }
  return out;
}

/** Relit la liste enregistrée, en ignorant tout ce qui n'est pas un texte. */
export function lireRecents(brut: string | null): CleRapide[] {
  if (!brut) return [];
  try {
    const v = JSON.parse(brut) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RAPIDE_N) : [];
  } catch { return []; }
}

/** Organes qu'on peint en glissant : les organes en ligne, les parois et les épines. */
export function peignable(organ: OrganId): boolean {
  return ORGANS[organ].place === 'ligne' || organ === 'paroi' || organ === 'epine';
}

/** Vrai si un appui maintenu peut armer la peinture (doigt, pose directe, organe peignable). */
export function peintureArmable(touch: boolean, mode: ModeDoigt, organ: OrganId | null): boolean {
  return touch && mode === 'direct' && organ !== null && peignable(organ);
}

/** Les tuiles traversées de a à b (Bresenham), a exclu, b inclus. */
export function tuilesEntre(a: Pt, b: Pt): Pt[] {
  const out: Pt[] = [];
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  let garde = dx + dy + 2;
  while ((x !== b.x || y !== b.y) && garde-- > 0) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    out.push({ x, y });
  }
  return out;
}

/** Le lot à poser sur un trajet : les tuiles valides dans l'ordre, au plus `place` (le reste du maximum du geste). */
export function lotPeinture(chemin: Pt[], valide: (p: Pt) => boolean, place: number, max = PEINTURE_MAX): Pt[] {
  const out: Pt[] = [];
  for (const p of chemin) {
    if (place + out.length >= max) break;
    if (valide(p)) out.push(p);
  }
  return out;
}

/** Coût du lot : le coût d'un organe multiplié par le nombre posé. */
export function coutLot(cout: Cost, n: number): Cost {
  const out: Cost = {};
  for (const k of Object.keys(cout) as (keyof Cost)[]) out[k] = (cout[k] || 0) * n;
  return out;
}

/** Le message unique d'un lot : « Épine x 3 : 75 de biomasse. » ou, si le plafond est atteint, la mention du maximum. */
export function messageLot(nom: string, n: number, cout: Cost): string {
  if (n <= 0) return 'Rien de valide le long du trajet.';
  const tete = nom + (n > 1 ? ' x ' + n : '');
  const fin = n >= PEINTURE_MAX ? ' (maximum par geste)' : '';
  return tete + ' : ' + costText(coutLot(cout, n)) + '.' + fin;
}

/** Libellé du bouton Annuler d'un lot. */
export function boutonAnnulerLot(nom: string, n: number): string {
  return 'Annuler : ' + nom + (n > 1 ? ' x ' + n : '') + ' (rend tout)';
}

/** Étiquette de coût près du doigt : « Épine : 25 de biomasse » ou la raison. */
export function etiquetteGlisse(nom: string, cout: Cost, ok: boolean, raison?: string): string {
  return ok ? nom + ' : ' + costText(cout) : (raison || 'impossible');
}

/**
 * Défilement de la vue quand le doigt s'approche d'un bord : vitesse en pixels par seconde sur chaque axe,
 * proportionnelle à l'enfoncement dans la marge (0 hors marge). `zone` est la surface libre de l'écran.
 */
export function defilementBord(x: number, y: number, zone: { l: number; t: number; r: number; b: number }, marge = BORDURE_PX, vmax = BORDURE_VITESSE): { dx: number; dy: number } {
  const axe = (v: number, lo: number, hi: number): number => {
    if (hi - lo < marge * 2) return 0;
    if (v < lo + marge) return -Math.min(1, (lo + marge - v) / marge) * vmax;
    if (v > hi - marge) return Math.min(1, (v - (hi - marge)) / marge) * vmax;
    return 0;
  };
  return { dx: axe(x, zone.l, zone.r), dy: axe(y, zone.t, zone.b) };
}
