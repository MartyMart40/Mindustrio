/**
 * Escadrille de l'Aérodrome : lutins pré-rendus de la libellule irisée et du scarabée-bombardier, flaque d'acide qui bouillonne,
 * bombe en cloche avec son ombre, marque des humains repérés. Purement visuel : rien ici ne touche la simulation.
 *
 * Les silhouettes (tournées vers l'est, sans ombre) sont dessinées une fois par type, variante, couleur et taille écran, en
 * N_PHASES images par période de battement ; à l'écran, une copie tournée remplace des dizaines de tracés. Les couleurs
 * viennent de la palette du mode Couleurs et de la teinte de la colonie : l'une et l'autre font partie de la clé du cache.
 * Aucune allocation par image : les planches, une fois faites, ne sont jamais modifiées ; le reste se trace en direct, sans objet neuf.
 */
import { ESCADRILLE } from '../content/content';
import type { Bombe, CreatureId } from '../sim/types';
import { etatBombe } from '../sim/escadrille';
import { BATTEMENT_IRISEE, BATTEMENT_SCARABEE, drawCreature } from './shapes';
import { teinteCourante } from './teintes';
import type { ModeCouleurs } from './couleurs';

const TAU = Math.PI * 2;
/** images par période de battement */
export const N_PHASES = 8;
/** images de la flaque (période d'une seconde) */
const N_FLAQUE = 12;
/** variantes d'un scarabée : en vol avec sa bombe, en vol sans bombe, posé élytres fermés */
export const VOL_ARME = 0, VOL_VIDE = 1, FERME = 2;
const MAX_SHEETS = 24;
const PURGE_AFTER = 180;
const BUILD_MAX = 2;
/** tailles (pixels par tuile) servies par un lutin ; au-delà, tracé direct */
const MIN_D = 4, MAX_D = 80;

/** Vrai pour les deux types de l'escadrille qui passent par un lutin. */
export function estEscadrille(type: CreatureId): boolean { return type === 'irisee' || type === 'scarabee'; }

/** Période (secondes) du battement d'ailes du type : les lutins en échantillonnent un cycle. */
export function periodeBattement(type: CreatureId): number { return TAU / (type === 'scarabee' ? BATTEMENT_SCARABEE : BATTEMENT_IRISEE); }

/** Demi-côté du lutin d'un type, en tuiles : doit contenir ailes ouvertes et bombe. */
export function demiLutin(type: CreatureId): number { return type === 'scarabee' ? 1.15 : 0.82; }

/** Image (0 à N_PHASES - 1) du lutin pour l'horloge t (secondes). Zéro pour t = 0 (Effets réduits : ailes figées). */
export function imageBattement(type: CreatureId, t: number): number {
  const per = periodeBattement(type);
  const k = Math.round((((t % per) + per) % per) / per * N_PHASES);
  return k % N_PHASES;
}

/**
 * Flaque d'acide au sol : bord irrégulier qui ondule, nappe plus claire au centre, bulles qui gonflent puis éclatent en anneau.
 * `t` en secondes, période d'une seconde (t = 0 : figée). Centre (x, y), rayon r en tuiles.
 */
export function drawFlaque(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: number): void {
  const w = t * TAU;
  g.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i % 14) / 14 * TAU;
    const k = 0.86 + 0.09 * Math.sin(a * 3 + 1.3) + 0.04 * Math.sin(a * 5 + w);
    const px = x + Math.cos(a) * r * k, py = y + Math.sin(a) * r * k * 0.92;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = 'rgba(78,176,30,0.44)'; g.fill();
  g.strokeStyle = 'rgba(38,108,18,0.7)'; g.lineWidth = r * 0.05; g.stroke();
  g.fillStyle = 'rgba(160,238,64,0.3)';
  g.beginPath(); g.ellipse(x - r * 0.04, y - r * 0.03, r * 0.62, r * 0.5, 0, 0, TAU); g.fill();
  // bulles : huit, chacune à son rythme ; en fin de vie elle éclate en anneau qui s'élargit
  for (let i = 0; i < 8; i++) {
    const a = i * 2.399963, d = r * (0.12 + 0.6 * ((i * 0.3819) % 1));
    const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d * 0.92;
    const ph = (t + i * 0.171) % 1;
    if (ph < 0.8) {
      const rb = r * 0.15 * Math.sin((ph / 0.8) * Math.PI * 0.5 + 0.2);
      g.fillStyle = 'rgba(206,255,120,0.55)'; g.beginPath(); g.arc(bx, by, rb, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(236,255,190,0.85)'; g.lineWidth = r * 0.02; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(bx - rb * 0.3, by - rb * 0.3, rb * 0.22, 0, TAU); g.fill();
    } else {
      const q = (ph - 0.8) / 0.2;
      g.strokeStyle = `rgba(226,255,160,${0.7 * (1 - q)})`; g.lineWidth = r * 0.02;
      g.beginPath(); g.arc(bx, by, r * (0.15 + 0.12 * q), 0, TAU); g.stroke();
    }
  }
}

/**
 * Bombe d'acide en vol, en direct : cible au sol qui s'affirme à mesure qu'elle tombe, ombre sur le sol qui rétrécit avec
 * la hauteur, traînée, boule verte luisante à son reflet. Le haut de l'écran est « en l'air » : la bombe est tracée au-dessus de son ombre.
 */
export function drawBombe(g: CanvasRenderingContext2D, b: Bombe, t: number): void {
  const e = etatBombe(b);
  const s = Math.min(1, b.t / b.dur);
  // cible : anneau vert pâle qui se précise
  g.strokeStyle = `rgba(150,255,90,${0.12 + 0.3 * s})`; g.lineWidth = 0.06;
  g.beginPath(); g.arc(b.x1, b.y1, ESCADRILLE.bombe.rayon * (0.86 + 0.14 * s), 0, TAU); g.stroke();
  // ombre : grandit en approchant du sol
  const k = 1 / (1 + e.z * 0.35);
  g.fillStyle = `rgba(8,4,10,${0.18 + 0.2 * (1 - k)})`;
  g.beginPath(); g.ellipse(e.x + 0.12, e.y + 0.1, 0.17 + 0.1 * (1 - k), 0.1 + 0.06 * (1 - k), 0, 0, TAU); g.fill();
  // traînée et bombe
  const by = e.y - e.z;
  g.strokeStyle = 'rgba(170,255,100,0.35)'; g.lineWidth = 0.1; g.lineCap = 'round';
  g.beginPath(); g.moveTo(e.x, by - 0.1); g.lineTo(e.x - (b.x1 - b.x0) * 0.02, by - 0.5 - e.z * 0.05); g.stroke();
  g.lineCap = 'butt';
  const p = t === 0 ? 0.5 : 0.5 + Math.sin(t * 14) * 0.5;
  g.fillStyle = `rgba(150,255,80,${0.22 + p * 0.1})`; g.beginPath(); g.arc(e.x, by, 0.3, 0, TAU); g.fill();
  g.fillStyle = '#7ee02e'; g.strokeStyle = '#170a18'; g.lineWidth = 0.04;
  g.beginPath(); g.arc(e.x, by, 0.17, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = 'rgba(236,255,200,0.9)'; g.beginPath(); g.arc(e.x - 0.05, by - 0.05, 0.05, 0, TAU); g.fill();
}

/**
 * Marque d'un humain repéré par une libellule irisée : petit losange irisé au-dessus de sa tête, qui s'efface à la fin.
 * `reste` : tics restants ; t = 0 : figé (Effets réduits).
 */
export function drawMarque(g: CanvasRenderingContext2D, x: number, y: number, haut: number, reste: number, t: number): void {
  const a = Math.min(1, reste / 20);
  const bob = t === 0 ? 0 : Math.sin(t * 5 + x) * 0.04;
  const cy = y - haut + bob;
  g.globalAlpha = 0.85 * a;
  g.lineWidth = 0.05; g.strokeStyle = 'rgba(190,150,255,0.95)';
  g.fillStyle = 'rgba(120,225,255,0.55)';
  g.beginPath(); g.moveTo(x, cy - 0.17); g.lineTo(x + 0.11, cy); g.lineTo(x, cy + 0.17); g.lineTo(x - 0.11, cy); g.closePath();
  g.fill(); g.stroke();
  g.globalAlpha = 1;
}

interface Sheet { canvas: HTMLCanvasElement; size: number; frames: number; used: number }

export class LutinsEscadrille {
  private sheets = new Map<string, Sheet>();
  private frame = 0;
  private built = 0;
  /** sortie de get() et flaque() : planche, coin source et côté en pixels */
  canvas: HTMLCanvasElement | null = null;
  sx = 0;
  sy = 0;
  size = 0;

  reset(): void { this.sheets.clear(); }

  beginFrame(): void {
    this.frame++;
    this.built = 0;
    if (this.frame % 60 === 0 || this.sheets.size > MAX_SHEETS) {
      for (const [k, s] of this.sheets) if (this.frame - s.used > PURGE_AFTER) this.sheets.delete(k);
      while (this.sheets.size > MAX_SHEETS) {
        let oldK = '', old = Infinity;
        for (const [k, s] of this.sheets) if (s.used < old) { old = s.used; oldK = k; }
        this.sheets.delete(oldK);
      }
    }
  }

  /** Nombre de planches en mémoire (tests). */
  get nombre(): number { return this.sheets.size; }

  /**
   * Prépare le lutin de `type` (variante, couleur, horloge t) pour d pixels réels par tuile. Vrai si canvas, sx, sy et size sont prêts ;
   * faux s'il faut dessiner en direct (taille hors plage, ou trop de planches à faire pendant cette image).
   */
  get(type: CreatureId, variante: number, col: string, t: number, d: number, mode: ModeCouleurs): boolean {
    if (d < MIN_D || d > MAX_D) return false;
    const dq = Math.round(d * 4) / 4;
    const key = type + '|' + variante + '|' + col + '|' + dq + '|' + mode + '|' + teinteCourante();
    let s = this.sheets.get(key);
    if (!s) {
      if (this.built >= BUILD_MAX) return false;
      this.built++;
      const half = demiLutin(type), size = Math.ceil(2 * half * dq) + 2;
      const frames = type === 'scarabee' && variante === FERME ? 1 : N_PHASES;
      const canvas = document.createElement('canvas');
      canvas.width = size * frames; canvas.height = size;
      const g = canvas.getContext('2d')!;
      const per = periodeBattement(type);
      for (let k = 0; k < frames; k++) {
        g.setTransform(dq, 0, 0, dq, k * size + size / 2, size / 2);
        drawCreature(g, type, 0, 0, 1, 0, k === 0 ? 0 : (k / N_PHASES) * per, col, { ferme: variante === FERME, arme: variante === VOL_ARME, sansOmbre: true });
      }
      s = { canvas, size, frames, used: 0 };
      this.sheets.set(key, s);
    }
    s.used = this.frame;
    this.canvas = s.canvas; this.size = s.size;
    this.sx = s.frames > 1 ? imageBattement(type, t) * s.size : 0;
    this.sy = 0;
    return true;
  }

  /** Prépare la flaque à l'instant t (période d'une seconde) pour d pixels par tuile : même contrat que get(). */
  flaque(t: number, d: number, mode: ModeCouleurs): boolean {
    if (d < MIN_D || d > MAX_D) return false;
    const dq = Math.round(d * 4) / 4;
    const key = 'flaque|' + dq + '|' + mode;
    const R = ESCADRILLE.bombe.rayon;
    let s = this.sheets.get(key);
    if (!s) {
      if (this.built >= BUILD_MAX) return false;
      this.built++;
      const size = Math.ceil(2 * R * 1.15 * dq) + 2;
      const cols = 4, rows = Math.ceil(N_FLAQUE / cols);
      const canvas = document.createElement('canvas');
      canvas.width = size * cols; canvas.height = size * rows;
      const g = canvas.getContext('2d')!;
      for (let k = 0; k < N_FLAQUE; k++) {
        g.setTransform(dq, 0, 0, dq, (k % cols) * size + size / 2, Math.floor(k / cols) * size + size / 2);
        drawFlaque(g, 0, 0, R, k === 0 ? 0 : k / N_FLAQUE);
      }
      s = { canvas, size, frames: N_FLAQUE, used: 0 };
      this.sheets.set(key, s);
    }
    s.used = this.frame;
    this.canvas = s.canvas; this.size = s.size;
    const k = t === 0 ? 0 : Math.floor((((t % 1) + 1) % 1) * N_FLAQUE) % N_FLAQUE;
    this.sx = (k % 4) * s.size; this.sy = Math.floor(k / 4) * s.size;
    return true;
  }
}
