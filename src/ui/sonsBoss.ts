/**
 * Aiguillage des sons des boss d'épreuve : quel événement de la sim déclenche quel bruitage, à quel volume et jusqu'à
 * quelle distance de la caméra (en tuiles). Pur (aucun accès au son) : app.ts joue ce qu'il renvoie, le muet, les
 * volumes et l'anti-rafale (intervalle minimal et nombre de sons simultanés par nom) restent ceux de Sfx.
 */
import type { SimEvent, BossId } from '../sim/types';
import type { SfxName } from './audio';

export interface SonBoss { nom: SfxName; vol: number }

/** Signature d'arrivée de chaque boss d'épreuve (le grondement générique `boss` joue en plus, ces sons restent en dessous). */
export const SIGNATURE_ARRIVEE: Readonly<Partial<Record<BossId, SfxName>>> = {
  rouleau: 'arriveRouleau', gyrodyne: 'arriveGyro', moissonneuse: 'arriveMoisson', phare: 'arrivePhare',
  pompe: 'arrivePompe', regie: 'arriveRegie', portique: 'arrivePortique', excavatrice: 'arriveExcav',
};

/** Un son par type d'événement : nom, volume, rayon d'écoute autour de la caméra, et point d'écoute (par défaut (x, y), ou la cible (tx, ty)). */
interface Regle { nom: SfxName; vol: number; rayon: number; pos?: 'cible' }

const REGLES: Readonly<Partial<Record<SimEvent['type'], Regle>>> = {
  rouleauSoupape: { nom: 'rouleauSifflet', vol: 1, rayon: 60 },
  pompePleine: { nom: 'rouleauSifflet', vol: 1, rayon: 80 },
  gyroAlerte: { nom: 'gyroAlerte', vol: 1, rayon: 70 },
  gyroPasse: { nom: 'gyroRafale', vol: 1, rayon: 60 },
  portiqueMarque: { nom: 'portiqueBip', vol: 1, rayon: 90 },
  portiqueLargue: { nom: 'portiqueImpact', vol: 1, rayon: 90 },
  excavPlante: { nom: 'excavCreuse', vol: 1, rayon: 90 },
  excavBourrage: { nom: 'excavBourrage', vol: 1, rayon: 90 },
  excavRend: { nom: 'pompeRend', vol: 1, rayon: 90 },
  phareExtinction: { nom: 'phareExtinction', vol: 1, rayon: 70 },
  phareRallume: { nom: 'phareFaisceau', vol: 0.6, rayon: 70 },
  phareTir: { nom: 'phareFaisceau', vol: 0.8, rayon: 70 },
  phareLanterne: { nom: 'phareLanterne', vol: 1, rayon: 80 },
  moissonCoupe: { nom: 'moissonCoupe', vol: 1, rayon: 70 },
  moissonSurchauffe: { nom: 'moissonSurchauffe', vol: 1, rayon: 60 },
  regieRepli: { nom: 'regieRepli', vol: 1, rayon: 80 },
  regieAntenne: { nom: 'regieAntenne', vol: 1, rayon: 90 },
  pompePlante: { nom: 'pompePlante', vol: 1, rayon: 90 },
  pompeAspire: { nom: 'pompeAspire', vol: 1, rayon: 60, pos: 'cible' },
  pompeRend: { nom: 'pompeRend', vol: 1, rayon: 90 },
};

/** Types d'événements de sim qui font sonner un boss d'épreuve (hors arrivée, traitée à part). */
export const EVENEMENTS_SONORES: readonly SimEvent['type'][] = Object.keys(REGLES) as SimEvent['type'][];

/** Sons à jouer pour un événement, vu depuis la caméra (cx, cy en tuiles). Liste vide : rien à jouer. */
export function sonsBoss(ev: SimEvent, cx: number, cy: number): SonBoss[] {
  if (ev.type === 'bossArrive') {
    const nom = SIGNATURE_ARRIVEE[ev.boss as BossId];
    return nom === undefined ? [] : [{ nom, vol: 1 }];
  }
  const r = REGLES[ev.type];
  if (r === undefined) return [];
  const e = ev as unknown as { x: number; y: number; tx?: number; ty?: number };
  const x = r.pos === 'cible' ? (e.tx ?? e.x) : e.x, y = r.pos === 'cible' ? (e.ty ?? e.y) : e.y;
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x - cx, y - cy) >= r.rayon) return [];
  return [{ nom: r.nom, vol: r.vol }];
}
