/**
 * Motifs cosmétiques des tentacules (hors Classique) : dessinés une fois dans la texture d'un morceau
 * (cache segTex du renderer), donc le coût n'est payé qu'à la reconstruction d'un morceau. Seul le
 * motif Bioluminescent a une partie animée : ses pointillés lumineux défilent, tracés à chaque image
 * par `dessinerPointsBio` sur le tracé gardé avec la texture.
 *
 * Les couleurs de la chair passent par `teinter` (les teintes restent respectées) ; l'or et le bleu
 * lumineux sont des accents hors famille, éclaircis en Contraste élevé.
 */
import type { ModeCouleurs } from './couleurs';
import type { MotifId } from './cosmetiques';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;

const OUT = '#170a18';
const PERIODE_BIO = 0.42;

/** Couleurs d'accent selon le mode (contraste élevé : plus claires). */
function accents(mode: ModeCouleurs): { or: string; orHalo: string; bio: string; bioHalo: string } {
  if (mode === 'contraste') return { or: '#fff3a0', orHalo: 'rgba(255,240,150,0.3)', bio: '#ffffff', bioHalo: 'rgba(255,255,255,0.3)' };
  return { or: '#f2c14e', orHalo: 'rgba(255,200,80,0.24)', bio: '#8ffcf2', bioHalo: 'rgba(90,240,230,0.22)' };
}

/**
 * Dessine le motif après les contours (déjà posés). `paths` : tracés des grosseurs 1 à 3 (index 0 inutilisé),
 * `W` : largeurs par grosseur, `base` : couleurs de chair par grosseur (déjà teintées).
 */
export function dessinerMotifTentacule(g: Ctx, motif: MotifId, paths: Path2D[], W: number[], base: string[], mode: ModeCouleurs): void {
  const a = accents(mode);
  const each = (fn: (lv: number) => void): void => { for (let lv = 1; lv <= 3; lv++) fn(lv); };
  const corps = (): void => { each((lv) => { g.strokeStyle = base[lv]; g.lineWidth = W[lv]; g.stroke(paths[lv]); }); };
  const reflet = (): void => {
    g.strokeStyle = tc('rgba(255,170,210,0.28)');
    each((lv) => { g.lineWidth = W[lv] * 0.3; g.stroke(paths[lv]); });
  };
  if (motif === 'annele') {
    // anneaux en relief : des bagues qui dépassent du bord, puis des bandes sombres et claires en travers
    g.lineCap = 'butt';
    g.setLineDash([0.1, 0.22]);
    each((lv) => { g.strokeStyle = OUT; g.lineWidth = W[lv] + 0.3; g.stroke(paths[lv]); });
    g.setLineDash([0.07, 0.25]); g.lineDashOffset = -0.015;
    each((lv) => { g.strokeStyle = tc('#c25a98'); g.lineWidth = W[lv] + 0.22; g.stroke(paths[lv]); });
    g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'round';
    corps();
    g.lineCap = 'butt';
    g.setLineDash([0.075, 0.245]);
    g.strokeStyle = 'rgba(40,6,28,0.55)';
    each((lv) => { g.lineWidth = W[lv] * 0.96; g.stroke(paths[lv]); });
    g.setLineDash([0.04, 0.28]); g.lineDashOffset = -0.09;
    g.strokeStyle = tc('rgba(255,190,225,0.45)');
    each((lv) => { g.lineWidth = W[lv] * 0.8; g.stroke(paths[lv]); });
    g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'round';
    reflet();
    return;
  }
  if (motif === 'epineux') {
    // épines nettes de chaque côté : deux rangées décalées de piquants clairs au bout sombre
    g.lineCap = 'butt';
    g.setLineDash([0.075, 0.275]);
    each((lv) => { g.strokeStyle = OUT; g.lineWidth = W[lv] + 0.5; g.stroke(paths[lv]); });
    g.setLineDash([0.05, 0.3]); g.lineDashOffset = -0.0125;
    each((lv) => { g.strokeStyle = tc('#ee9cc8'); g.lineWidth = W[lv] + 0.42; g.stroke(paths[lv]); });
    g.setLineDash([0.075, 0.275]); g.lineDashOffset = -0.175;
    each((lv) => { g.strokeStyle = OUT; g.lineWidth = W[lv] + 0.34; g.stroke(paths[lv]); });
    g.setLineDash([0.05, 0.3]); g.lineDashOffset = -0.1875;
    each((lv) => { g.strokeStyle = tc('#d8679f'); g.lineWidth = W[lv] + 0.27; g.stroke(paths[lv]); });
    g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'round';
    corps();
    reflet();
    return;
  }
  if (motif === 'dore') {
    // veines dorées : fil d'or au centre, petites nervures en travers et perles d'or sur le bord
    g.lineCap = 'round';
    g.setLineDash([0.01, 0.38]);
    each((lv) => { g.strokeStyle = OUT; g.lineWidth = W[lv] + 0.3; g.stroke(paths[lv]); });
    each((lv) => { g.strokeStyle = a.or; g.lineWidth = W[lv] + 0.17; g.stroke(paths[lv]); });
    g.setLineDash([]);
    corps();
    reflet();
    g.strokeStyle = a.orHalo;
    each((lv) => { g.lineWidth = W[lv] * 0.62; g.stroke(paths[lv]); });
    g.lineCap = 'butt';
    g.setLineDash([0.025, 0.375]); g.lineDashOffset = -0.19;
    g.strokeStyle = a.or;
    each((lv) => { g.lineWidth = W[lv] * 0.7; g.stroke(paths[lv]); });
    g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'round';
    g.strokeStyle = a.or;
    each((lv) => { g.lineWidth = Math.max(0.045, W[lv] * 0.14); g.stroke(paths[lv]); });
    return;
  }
  if (motif === 'bio') {
    // bioluminescent : chair sombre, trace lumineuse ténue ; les points qui défilent sont tracés en direct
    each((lv) => { g.strokeStyle = tc('#7a2c6e'); g.lineWidth = W[lv]; g.stroke(paths[lv]); });
    g.strokeStyle = tc('rgba(255,150,205,0.22)');
    each((lv) => { g.lineWidth = W[lv] * 0.3; g.stroke(paths[lv]); });
    g.strokeStyle = 'rgba(14,2,22,0.5)';
    each((lv) => { g.lineWidth = W[lv] * 0.62; g.stroke(paths[lv]); });
    g.strokeStyle = a.bioHalo;
    each((lv) => { g.lineWidth = W[lv] * 0.26; g.stroke(paths[lv]); });
  }
}

/** Réunit les tracés des trois grosseurs en un seul, gardé pour les points qui défilent. */
export function tracerPointsBio(paths: Path2D[]): Path2D {
  const p = new Path2D();
  for (let lv = 1; lv <= 3; lv++) p.addPath(paths[lv]);
  return p;
}

/** Points lumineux qui défilent le long des tentacules (motif Bioluminescent), en repère monde. `phase` en tuiles. */
export function dessinerPointsBio(g: Ctx, p: Path2D, phase: number, mode: ModeCouleurs): void {
  const a = accents(mode);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.setLineDash([0.02, PERIODE_BIO - 0.02]);
  g.lineDashOffset = -phase;
  g.strokeStyle = a.bioHalo; g.lineWidth = 0.27; g.stroke(p);
  g.strokeStyle = a.bio; g.lineWidth = 0.11; g.stroke(p);
  g.setLineDash([]); g.lineDashOffset = 0;
}
