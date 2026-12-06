/**
 * Lutins des organes : chaque organe animé de façon périodique est pré-rendu, à la taille exacte
 * de l'écran, en N_PHASES images par période d'animation (une planche par type, couleur et taille).
 * À l'écran, une copie calée sur le pixel remplace des dizaines de tracés par organe.
 *
 * Seuls les types dont l'animation est périodique en t passent par ici (table PERIOD) ; les autres
 * (nid, cracheur, vortex), les organes en construction ou coupés sont dessinés en direct.
 * Une planche est faite d'un coup à sa première demande (au plus BUILD_MAX planches par image
 * d'écran : au-delà, l'organe est dessiné en direct, à l'identique), puis jamais modifiée. Une planche non servie depuis
 * PURGE_AFTER images est oubliée ; jamais plus de MAX_SHEETS planches. reset() vide tout.
 */
import type { OrganId } from '../sim/types';
import { drawOrgan } from './shapes';
import { aDetail, drawFinition } from './organesDetail';
import type { ModeCouleurs } from './couleurs';
import { styleCourant } from './style';
import { apparenceCourante } from './teintes';
import { cleEvolution, varianteNue, varianteVide } from './evolutionVisuelle';
import type { VarianteOrgane } from './evolutionVisuelle';
import { drawEvolutionOrgane } from './evolutionOrganes';

const TAU = Math.PI * 2;
/** période de l'animation de chaque type (secondes), 0 pour un organe immobile */
const PERIOD: Record<string, number> = {
  epine: TAU / 1.6, nodule: TAU / 3.4, mycelium: TAU / 2.1, digesteur: TAU / 3, couveuse: TAU / 2,
  glande: TAU / 2.6, matrice: TAU / 1.8, poche: TAU / 1.4, spawner: TAU / 2.4,
  // bombarde : lutin immobile au repos, dessiné en direct pendant le recul du tir (voir renderer)
  bombarde: 0,
  // paroi et aiguillon : lutin immobile (leur respiration animée en lutin a été mesurée trop chère,
  // les défenses sont nombreuses) ; ils ne respirent qu'en gros plan, dessinés en direct
  paroi: 0, aiguillon: 0,
  // lance-ciel : la planche est un tour d'horizon (48 angles de visée) ; t est l'angle, pas l'horloge (voir renderer)
  lanceciel: TAU,
};
const N_PHASES = 48;
/** ombre portée des organes (le renderer dessine la même pour les organes hors lutin) */
export const SHADOW = 'rgba(8,3,8,0.3)';
const COLS = 8;
/** demi-côté du lutin, en tuiles : les filaments du mycélium vont jusqu'à 0,75 tuile du centre */
const HALF = 0.8;
/** au-delà de cette taille (pixels par tuile), dessin direct : peu d'organes à l'écran, lutins trop gros */
const MAX_D = 48;
/** planches faites au plus par image d'écran */
const BUILD_MAX = 2;
const MAX_SHEETS = 120;
/** mémoire maximale des planches (octets de pixels) : les plus anciennement servies sont oubliées au-delà */
const MAX_BYTES = 40 * 1024 * 1024;
/** période d'une planche de gouttes pour un organe immobile (le suintement s'anime) */
const PERIODE_SUINTE = 2.4;
const VIDE: VarianteOrgane = varianteVide();
const PURGE_AFTER = 120;

/**
 * Clé du cache d'une planche : le type, la couleur, la taille (au quart de pixel), la qualité
 * (détaillée ou simple) et le mode de couleurs en font partie, pour qu'un changement de réglage
 * ne ressorte jamais une planche d'un autre rendu.
 */
export function cleLutin(type: string, col: string, dq: number, detail: boolean, mode: ModeCouleurs, teinte: string = apparenceCourante(), evo: VarianteOrgane = VIDE): string {
  return type + '|' + col + '|' + dq + '|' + (detail && aDetail(type) ? 'D' : 'S') + '|' + mode + '|' + teinte + cleEvolution(evo);
}

interface Sheet { canvas: HTMLCanvasElement; size: number; used: number; bytes: number }

export class OrganSprites {
  private sheets = new Map<string, Sheet>();
  private cles = new Map<string, { col: string; dq: number; detail: boolean; mode: ModeCouleurs; tei: string; ce: string; key: string }>();
  private frame = 0;
  private built = 0;
  private octets = 0;
  /** sortie de get() : planche, coin source et côté en pixels */
  canvas: HTMLCanvasElement | null = null;
  sx = 0;
  sy = 0;
  size = 0;

  reset(): void { this.sheets.clear(); this.octets = 0; }

  /** Nombre de planches gardées (tests, mesures). */
  get count(): number { return this.sheets.size; }

  private oublier(k: string): void { const s = this.sheets.get(k); if (s) { this.octets -= s.bytes; this.sheets.delete(k); } }

  beginFrame(): void {
    this.frame++;
    this.built = 0;
    if (this.frame % 30 === 0 || this.sheets.size > MAX_SHEETS || this.octets > MAX_BYTES) {
      for (const [k, s] of this.sheets) if (this.frame - s.used > PURGE_AFTER) this.oublier(k);
      while (this.sheets.size > MAX_SHEETS || (this.octets > MAX_BYTES && this.sheets.size > 1)) {
        let oldK = '', old = Infinity;
        for (const [k, s] of this.sheets) if (s.used < old) { old = s.used; oldK = k; }
        this.oublier(oldK);
      }
    }
  }

  /** Vrai si ce type d'organe peut passer par un lutin. */
  static handles(type: string): boolean { return PERIOD[type] !== undefined; }

  /** Vrai si un organe de ce type, à d pixels réels par tuile, est servi par un lutin (ombre comprise). */
  static serves(type: string, d: number): boolean { return PERIOD[type] !== undefined && d <= MAX_D && d >= 4; }

  /**
   * Prépare le lutin de l'organe `type` (couleur col, temps d'animation t) pour d pixels réels par
   * tuile. Vrai si canvas, sx, sy et size sont prêts ; faux s'il faut dessiner en direct.
   */
  get(type: OrganId, col: string, t: number, d: number, detail = false, mode: ModeCouleurs = 'normales', evo: VarianteOrgane = VIDE): boolean {
    let per = PERIOD[type as string];
    if (per === undefined || d > MAX_D || d < 4) return false;
    const dq = Math.round(d * 4) / 4;
    const fin = detail && aDetail(type);
    // un organe immobile qui suinte a besoin d'une période : les gouttes tombent en boucle
    if (per === 0 && evo.suinte) per = PERIODE_SUINTE;
    const base = per === PERIOD[type as string];
    // clé de cache mémorisée par type tant que rien ne change : plus de concaténation de sept morceaux par organe et par image
    const tei = apparenceCourante(), ce = cleEvolution(evo);
    let mk = this.cles.get(type);
    if (mk === undefined) { mk = { col: '', dq: -1, detail: false, mode, tei: '', ce: '', key: '' }; this.cles.set(type, mk); }
    if (mk.col !== col || mk.dq !== dq || mk.detail !== detail || mk.mode !== mode || mk.tei !== tei || mk.ce !== ce) {
      mk.col = col; mk.dq = dq; mk.detail = detail; mk.mode = mode; mk.tei = tei; mk.ce = ce;
      mk.key = cleLutin(type, col, dq, detail, mode, tei, evo);
    }
    const key = mk.key;
    let s = this.sheets.get(key);
    if (!s && this.built >= BUILD_MAX && !varianteNue(evo)) {
      // pas de budget pour la variante : le dessin de base déjà prêt vaut mieux qu'un dessin en direct
      s = this.sheets.get(cleLutin(type, col, dq, detail, mode));
      if (s && per !== PERIOD[type as string]) s = undefined;
    }
    if (!s) {
      // planche entière d'un coup : modifier une planche après coup obligerait le navigateur à la
      // recopier à la prochaine copie à l'écran
      if (this.built >= BUILD_MAX) return false;
      this.built++;
      const size = Math.ceil(2 * HALF * dq) + 2;
      const canvas = document.createElement('canvas');
      const n = per > 0 ? N_PHASES : 1;
      canvas.width = size * Math.min(COLS, n); canvas.height = size * Math.ceil(n / COLS);
      const g = canvas.getContext('2d')!;
      for (let ph = 0; ph < n; ph++) {
        // centre de l'organe au milieu exact de sa case, une unité = une tuile
        g.setTransform(dq, 0, 0, dq, (ph % COLS) * size + size / 2, Math.floor(ph / COLS) * size + size / 2);
        // ombre portée douce, cuite dans le lutin (gratuite à l'écran)
        const st = styleCourant();
        if (st === 'classique') {
          g.fillStyle = SHADOW;
          g.beginPath(); g.ellipse(0.06, 0.08, 0.42, 0.36, 0, 0, TAU); g.fill();
        } else if (st === 'encre') {
          // Encre : l'ombre est faite de hachures obliques à la plume, sans transparence (le liseré suit la silhouette)
          g.save();
          g.beginPath(); g.ellipse(0.06, 0.1, 0.42, 0.36, 0, 0, TAU); g.clip();
          g.strokeStyle = '#2a2018'; g.lineWidth = 0.028; g.lineCap = 'round';
          g.beginPath();
          for (let k = -4; k <= 4; k++) { g.moveTo(k * 0.11 - 0.2, 0.55); g.lineTo(k * 0.11 + 0.3, -0.35); }
          g.stroke();
          g.restore();
        }
        drawOrgan(g, type, 0, 0, 1, base ? (ph / N_PHASES) * per : 0, col);
        if (fin) drawFinition(g, type, 0, 0, 1, base ? (ph / N_PHASES) * per : 0, col, mode);
        drawEvolutionOrgane(g, type, ph / N_PHASES, evo, col, mode);
      }
      // (style visuel : pas de halo cuit dans ces planches, y toucher les rend plus lentes à poser ; le Néon éclaire
      // les organes par leur socle, voir drawBases du renderer)
      s = { canvas, size, used: 0, bytes: canvas.width * canvas.height * 4 };
      this.octets += s.bytes;
      this.sheets.set(key, s);
    }
    const ph = per > 0 ? Math.round((((t % per) + per) % per) / per * N_PHASES) % N_PHASES : 0;
    s.used = this.frame;
    this.canvas = s.canvas; this.size = s.size;
    this.sx = (ph % COLS) * s.size; this.sy = Math.floor(ph / COLS) * s.size;
    return true;
  }
}
