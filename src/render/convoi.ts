/**
 * Convoi de ravitaillement à l'écran : trajet annoncé (pointillé ambre qui défile, anneaux de départ et d'arrivée),
 * traces de roues derrière les camions, poussière soulevée, repère de bord d'écran et tracé de la minicarte.
 * Les fonctions pures (côtés, décalages, opacités) sont testées dans tests/render/convoi.test.ts.
 *
 * Effets réduits (et prefers-reduced-motion) : aucune poussière, pointillé fixe. Qualité Basse : poussière réduite,
 * pas de traces de roues.
 */
import type { ConvoiEnCours, GameState, Pt } from '../sim/types';

const TAU = Math.PI * 2;

/** Couleur du trajet et des repères du convoi : ambre vif, distinct du bleu des bastions et de l'orange de l'assaut. */
export const COULEUR_CONVOI = '#ffd23c';
/** Couleur du trajet selon le mode de couleurs (le blanc se détache en daltonisme, le jaune franc en contraste élevé). */
export function couleurTrajet(mode: string): string {
  return mode === 'daltonisme' ? '#ffffff' : mode === 'contraste' ? '#ffe066' : COULEUR_CONVOI;
}

/** Convoi à montrer (annoncé ou en route), ou null. */
export function convoiVisible(state: GameState): ConvoiEnCours | null {
  return state.convoi?.cur ?? null;
}

/** Plus petit indice de point de passage atteint par un membre vivant du convoi (le tracé derrière est « roulé »). */
export function pointAtteint(state: GameState, cur: ConvoiEnCours): number {
  if (cur.phase !== 'route') return 0;
  let m = Infinity;
  for (const h of state.humans.values()) if (h.conv === cur.id && h.hp > 0) m = Math.min(m, h.wp ?? 1);
  return m === Infinity ? 0 : m;
}

/** Cible du repère de bord d'écran : le départ pendant l'annonce, ensuite le camion de tête (le plus avancé), ou null. */
export function cibleRepere(state: GameState, cur: ConvoiEnCours): Pt | null {
  if (cur.phase === 'annonce') return cur.route[0] ?? null;
  let best: Pt | null = null, bw = -1;
  for (const h of state.humans.values()) {
    if (h.conv !== cur.id || h.type !== 'camion' || h.hp <= 0) continue;
    const w = h.wp ?? 1;
    if (w > bw) { bw = w; best = h; }
  }
  return best;
}

/** Deux polylignes parallèles (traces de roues) à ±ecart de l'axe, de route[0] au point `jusqu'a`. Une liste de segments x1,y1,x2,y2. */
export function segmentsTraces(route: readonly Pt[], jusqua: number, ecart: number): number[] {
  const out: number[] = [];
  const n = Math.min(jusqua, route.length - 1);
  for (let i = 0; i < n; i++) {
    const a = route[i], b = route[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    const nx = -dy / d * ecart, ny = dx / d * ecart;
    out.push(a.x + nx, a.y + ny, b.x + nx, b.y + ny, a.x - nx, a.y - ny, b.x - nx, b.y - ny);
  }
  return out;
}

/** Opacité d'une volute de poussière d'indice i (0 près du camion) sur n : s'efface vers l'arrière. */
export function opaciteVolute(i: number, n: number): number {
  return 0.26 * (1 - i / n) * (1 - i / n);
}

/** Nombre de volutes selon la qualité : 0 en Effets réduits. */
export function nombreVolutes(reduit: boolean, lowDetail: boolean): number {
  return reduit ? 0 : lowDetail ? 2 : 5;
}

/** Rendu du convoi : garde le tracé en cache tant que le convoi et sa progression ne changent pas. */
export class RenduConvoi {
  private cle = '';
  private trace: Path2D | null = null;
  private traces: Path2D | null = null;
  private cleTraces = '';

  /** Trajet annoncé, traces derrière les camions, anneaux de départ et d'arrivée. Dans le repère monde (une unité = une tuile). */
  trajet(g: CanvasRenderingContext2D, state: GameState, time: number, zoom: number, reduit: boolean, lowDetail: boolean, mode: string): void {
    const cur = convoiVisible(state);
    if (cur === null || cur.route.length < 2) return;
    const key = cur.id + ':' + cur.route.length;
    if (key !== this.cle) {
      this.cle = key;
      const p = new Path2D();
      p.moveTo(cur.route[0].x, cur.route[0].y);
      for (let i = 1; i < cur.route.length; i++) p.lineTo(cur.route[i].x, cur.route[i].y);
      this.trace = p;
      this.cleTraces = '';
    }
    const col = couleurTrajet(mode);
    // traces de roues : le chemin déjà parcouru, deux fines lignes sombres (pas en qualité Basse)
    if (!lowDetail && cur.phase === 'route') {
      const k = pointAtteint(state, cur);
      const tk = cur.id + ':' + k;
      if (tk !== this.cleTraces) {
        this.cleTraces = tk;
        const seg = segmentsTraces(cur.route, k, 0.16);
        const p = new Path2D();
        for (let i = 0; i < seg.length; i += 4) { p.moveTo(seg[i], seg[i + 1]); p.lineTo(seg[i + 2], seg[i + 3]); }
        this.traces = p;
      }
      if (this.traces !== null) {
        g.lineCap = 'butt';
        g.strokeStyle = 'rgba(46,32,18,0.32)'; g.lineWidth = Math.max(0.05, 1.2 / zoom);
        g.stroke(this.traces);
      }
    }
    // pointillé : il défile dans le sens de la marche (fixe en Effets réduits)
    if (this.trace !== null) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(8,16,30,0.45)'; g.lineWidth = Math.max(0.2, 3.2 / zoom);
      g.stroke(this.trace);
      g.strokeStyle = col; g.globalAlpha = 0.9; g.lineWidth = Math.max(0.11, 1.7 / zoom);
      const d = Math.max(0.45, 7 / zoom);
      g.setLineDash([d, d * 1.25]); g.lineDashOffset = reduit ? 0 : -time * 0.9;
      g.stroke(this.trace);
      g.setLineDash([]); g.lineDashOffset = 0; g.globalAlpha = 1;
    }
    // départ (anneau qui pulse pendant l'annonce) et arrivée (anneau fixe, losange plein)
    const a = cur.route[0], b = cur.route[cur.route.length - 1];
    const p = reduit ? 0.5 : (time * 0.8) % 1;
    g.strokeStyle = col; g.lineWidth = 0.12;
    g.beginPath(); g.arc(a.x, a.y, 1.6, 0, TAU); g.stroke();
    if (cur.phase === 'annonce') {
      g.globalAlpha = 1 - p; g.lineWidth = 0.08;
      g.beginPath(); g.arc(a.x, a.y, 1.6 + p * 1.8, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    g.fillStyle = col; g.strokeStyle = '#0a1420'; g.lineWidth = 0.06;
    g.beginPath(); g.moveTo(b.x, b.y - 0.9); g.lineTo(b.x + 0.9, b.y); g.lineTo(b.x, b.y + 0.9); g.lineTo(b.x - 0.9, b.y); g.closePath(); g.fill(); g.stroke();
  }

  /** Poussière derrière un camion qui roule : quelques volutes beiges de plus en plus larges et pâles, dans le repère monde. */
  poussiere(g: CanvasRenderingContext2D, x: number, y: number, cap: number, id: number, time: number, zoom: number, reduit: boolean, lowDetail: boolean, echelle = 1, couleur = '#b9a98a'): void {
    const n = nombreVolutes(reduit, lowDetail);
    if (n === 0) return;
    const ux = -Math.cos(cap), uy = -Math.sin(cap);
    g.fillStyle = couleur;
    for (let i = 0; i < n; i++) {
      const dist = (0.7 + i * 0.55) * echelle;
      const ondule = Math.sin(time * 5 + id * 1.7 + i * 1.3) * 0.12 * echelle;
      const r = (0.26 + i * 0.16) * echelle;
      g.globalAlpha = opaciteVolute(i, n);
      g.beginPath();
      g.arc(x + ux * dist - uy * ondule, y + uy * dist + ux * ondule, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    void zoom;
  }
}
