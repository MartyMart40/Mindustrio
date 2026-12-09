/**
 * Marques au sol des boss (cercle de brouillage de la Régie, ligne de passe du Gyrodyne, faisceau du Phare, équerres et cercle de creusage de l'Excavatrice) : elles s'étendent loin du boss lui-même.
 * `marquesBossDansVue` dit si l'une d'elles touche la vue, pour les dessiner même quand le boss est hors champ (le joueur regarde alors son cerveau) et
 * aussi en vue éloignée, comme `marquesPortiqueDansVue` pour le Portique. Pur.
 */
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { phareAllume, phareExposee } from '../sim/phare';
import { regieDeployee, regieRepliee } from '../sim/regie';
import { excavatriceBourree, excavatriceCreuse, excavatriceVisee } from '../sim/excavatrice';

/** Marge (tuiles) autour d'une marque : traits, anneaux, voile. */
export const MARQUE_BOSS_MARGE = 3;

/** Vrai si le segment (ax, ay) à (bx, by), épaissi de `m` tuiles, touche le rectangle [x0, x1] x [y0, y1]. */
function segmentDansVue(ax: number, ay: number, bx: number, by: number, m: number, x0: number, y0: number, x1: number, y1: number): boolean {
  if (Math.max(ax, bx) < x0 - m || Math.min(ax, bx) > x1 + m || Math.max(ay, by) < y0 - m || Math.min(ay, by) > y1 + m) return false;
  // distance du centre de la vue au segment : sous la demi-diagonale plus la marge, ça touche
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / l2)) : 0;
  return Math.hypot(ax + dx * t - cx, ay + dy * t - cy) <= Math.hypot(x1 - x0, y1 - y0) / 2 + m;
}

/** Vrai si le disque (cx, cy, r) touche le rectangle [x0, x1] x [y0, y1]. */
function disqueDansVue(cx: number, cy: number, r: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = Math.max(x0 - cx, 0, cx - x1), dy = Math.max(y0 - cy, 0, cy - y1);
  return dx * dx + dy * dy <= r * r;
}

/**
 * Vrai si une marque au sol de ce boss (Régie, Gyrodyne, Phare, Pompe plantée, Excavatrice) touche la vue [x0, x1] x [y0, y1]. Faux pour tout autre humain.
 * (bx, by) : le cerveau, où aboutit le tuyau de la Pompe (sans lui, la Pompe n'a pas de marque).
 */
export function marquesBossDansVue(h: Human, x0: number, y0: number, x1: number, y1: number, bx?: number, by?: number): boolean {
  const m = MARQUE_BOSS_MARGE;
  if (h.cd3 === 3) return false;
  // Pompe plantée (elle aspire ou ferme ses vannes) : son tuyau court jusqu'au cerveau, et la bague de succion l'entoure
  if (h.type === 'pompe') return (h.cd3 === 1 || h.cd3 === 2) && bx !== undefined && by !== undefined && segmentDansVue(h.x, h.y, bx, by, m, x0, y0, x1, y1);
  if (h.type === 'regie') return (regieDeployee(h) || regieRepliee(h)) && disqueDansVue(h.x, h.y, BOSS.regie.rayon + m, x0, y0, x1, y1);
  if (h.type === 'gyrodyne') {
    const ph = h.cd3 ?? 0;
    if ((ph !== 1 && ph !== 2) || h.bx === undefined || h.by === undefined || h.ba === undefined) return false;
    const G = BOSS.gyrodyne;
    const a0x = ph === 2 ? h.x : h.bx, a0y = ph === 2 ? h.y : h.by;
    return segmentDansVue(a0x, a0y, h.bx + Math.cos(h.ba) * G.longueur, h.by + Math.sin(h.ba) * G.longueur, G.rayon * 1.1 + m, x0, y0, x1, y1);
  }
  if (h.type === 'phare') {
    if (phareAllume(h) && h.sx !== undefined && h.sy !== undefined) return segmentDansVue(h.x, h.y, h.sx, h.sy, BOSS.phare.rayon * 1.05 + m, x0, y0, x1, y1);
    if (phareExposee(h)) return disqueDansVue(h.x, h.y, 2.6 + m, x0, y0, x1, y1);
  }
  if (h.type === 'excavatrice') {
    if (excavatriceCreuse(h)) return disqueDansVue(h.x, h.y, BOSS.excavatrice.rayon + m, x0, y0, x1, y1);
    if (excavatriceBourree(h)) return disqueDansVue(h.x, h.y, 5.6 + m, x0, y0, x1, y1);
    const c = excavatriceVisee(h);
    // racine visée : le pointillé depuis l'excavatrice, les équerres (1,45 + 0,7 tuile) et le chevron qui descend au-dessus (2,5 tuiles)
    return c !== null && segmentDansVue(h.x, h.y, c.x, c.y, 2.6 + m, x0, y0, x1, y1);
  }
  return false;
}
