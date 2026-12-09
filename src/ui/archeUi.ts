/**
 * Arche volante côté interface : libellé du bouton de la fiche, lignes de l'infobulle, texte de la barre de confirmation de la
 * visée, conseils, et choix de l'île sous le doigt. Logique pure et textes, sans DOM ; l'état (Arche en visée, tuile choisie)
 * vit dans app.ts.
 */
import { gesteVerbe } from './geste';
import { ARCHE, ORGANS, STAGE_NAMES } from '../content/content';
import { hauteurArche } from '../render/arche';
import { planArche, racinesArche } from '../sim/arche';
import type { GameState, Pt } from '../sim/types';

/** Libellé du bouton de la fiche. */
export const LIBELLE_DEPLACER_ARCHE = 'Déplacer';

/** Bouton de la fiche : présent quand l'Arche est en l'air et mobile. */
export function libelleArche(state: GameState): string | undefined {
  const a = state.arche;
  return a !== undefined && a.z >= 1 ? LIBELLE_DEPLACER_ARCHE : undefined;
}

/** Lignes de l'infobulle de l'Arche (la fiche en tire son état). */
export function lignesArche(state: GameState): { t: string; cls?: string }[] {
  const a = state.arche;
  if (a === undefined) return [];
  const out: { t: string; cls?: string }[] = [{ t: ORGANS.arche.name, cls: 'vx-tip-h' }];
  out.push({ t: 'Vie : ' + Math.max(0, Math.ceil(a.hp)) + ' / ' + Math.ceil(a.maxHp) });
  if (a.z < 1) { out.push({ t: 'Elle s’élève…', cls: 'vx-tip-ok' }); return out; }
  if (a.tx !== undefined && a.ty !== undefined) out.push({ t: 'En route, à ' + Math.round(Math.hypot(a.tx + 0.5 - a.x, a.ty + 0.5 - a.y)) + ' tuiles de sa destination', cls: 'vx-tip-ok' });
  else out.push({ t: 'Prête : ' + gesteVerbe() + ' « ' + LIBELLE_DEPLACER_ARCHE + ' » puis un point de la carte (aucune limite de portée)', cls: 'vx-tip-ok' });
  out.push({ t: 'Ancre mobile : ' + racinesArche(state) + ' / ' + ARCHE.racines + ' tentacules partis d’elle, organes posables sur ses ' + ARCHE.rayon + ' tuiles de tapis', cls: 'vx-tip-dim' });
  out.push({ t: 'Quitter une zone coupe les pousses qu’elle y a laissées', cls: 'vx-tip-dim' });
  return out;
}

/** La barre de confirmation de la visée : consigne tant qu'aucune tuile n'est choisie, puis raison d'un refus ou départ. */
export function barreArche(state: GameState, to: Pt | null): { text: string; ok: boolean; action: string } {
  if (to === null) return { text: gesteVerbe(true) + ' un point de la carte : l’Arche y dérive, sans limite de portée.', ok: false, action: LIBELLE_DEPLACER_ARCHE };
  const plan = planArche(state, to.x, to.y);
  if (!plan.ok) return { text: plan.reason || 'Déplacement impossible.', ok: false, action: LIBELLE_DEPLACER_ARCHE };
  const a = state.arche;
  const d = a === undefined ? 0 : Math.round(Math.hypot(to.x + 0.5 - a.x, to.y + 0.5 - a.y));
  const sec = Math.round(d / ARCHE.speed);
  return { text: 'L’Arche dérive sur ' + d + ' tuiles, environ ' + dureeDerive(sec) + '. Les pousses qu’elle laisse derrière seront coupées. Aucun coût.', ok: true, action: LIBELLE_DEPLACER_ARCHE };
}

/** Durée d'une dérive en clair : « 36 s », « 2 min », « 2 min 05 s » (jamais « 0 min »). */
export function dureeDerive(sec: number): string {
  const n = Math.max(0, Math.round(sec));
  if (n < 60) return n + ' s';
  const m = Math.floor(n / 60), r = n % 60;
  return r === 0 ? m + ' min' : m + ' min ' + String(r).padStart(2, '0') + ' s';
}

/** Conseil donné quand l'Arche s'élève pour la première fois. */
export function conseilArche(): string {
  return 'Ton Arche vole : ' + gesteVerbe(false) + '-la puis « ' + LIBELLE_DEPLACER_ARCHE + ' » pour la mener loin. Là où elle plane, fais pousser des tentacules depuis la tuile sous elle et pose des organes sur son tapis : c’est une seconde base. Les tireurs antiaériens l’abattent, garde-la à l’abri.';
}

/** Conseil de stade : quand l'Arche deviendra disponible. */
export function conseilStadeArche(stage: number): string | null {
  const def = ORGANS.arche;
  if (stage !== def.stage) return null;
  return 'Au stade ' + STAGE_NAMES[def.stage] + ', l’Arche volante peut être bâtie : une île de chair qui plane et sert de seconde base, hors de prix. Utilise « Épargner » pour mettre son prix de côté.';
}

/** Vrai si le point du monde (wx, wy) touche l'île de l'Arche en l'air (ellipse autour de l'île dessinée). */
export function toucheArche(state: GameState, wx: number, wy: number): boolean {
  const a = state.arche;
  if (a === undefined) return false;
  const cy = a.y - hauteurArche(a.z) - 0.3;
  const dx = (wx - a.x) / 4.4, dy = (wy - cy) / 2.8;
  return dx * dx + dy * dy <= 1;
}

/** Centre de l'île (point du monde où placer la fiche et l'anneau de sélection). */
export function centreArche(state: GameState): Pt | null {
  const a = state.arche;
  return a === undefined ? null : { x: a.x, y: a.y - hauteurArche(a.z) - 0.3 };
}
