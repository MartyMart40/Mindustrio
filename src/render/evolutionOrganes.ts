/**
 * Détails d'évolution des organes : maturité (jeune, mûr, ancien), accents des gènes et blessures
 * (fissures, suintement). Appelé seulement à la fabrication d'une planche de lutins (voir sprites.ts),
 * jamais à chaque image : aucun coût à l'écran. Tout est déterministe (aucun hasard), le centre de
 * l'organe est en (0, 0), une unité = une tuile.
 *
 * Maturité : jeune = dessin de base ; mûr = accents des gènes et reflets ; ancien = en plus des
 * excroissances, des taches et de la mousse bioluminescente.
 * Blessures : palier 1 fissures fines, 2 fissures étendues et suie, 3 suintement (gouttes qui tombent).
 * Le style Encre garde ses règles : tout se dessine alors à la plume, sans transparence ni lueur.
 */
import { shade } from './shapes';
import type { ModeCouleurs } from './couleurs';
import { styleCourant } from './style';
import { teinterEtre as te } from './teintes';
import type { Accent, VarianteOrgane } from './evolutionVisuelle';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUT = '#170a18';
const ENCRE = '#2a2018';
const PAPIER = '#f1e5c4';

/** Rayon approximatif du corps de chaque type (tuiles) : les détails se posent dessus. */
const RAYON: Record<string, number> = {
  nodule: 0.4, mycelium: 0.38, epine: 0.34, digesteur: 0.4, couveuse: 0.42, glande: 0.38,
  matrice: 0.34, poche: 0.34, spawner: 0.28, bombarde: 0.36, paroi: 0.4, aiguillon: 0.3, lanceciel: 0.34,
};

/** Décalage d'angle propre à chaque type, pour que deux types n'aient pas les mêmes taches. */
function graine(type: string): number {
  let h = 0;
  for (let i = 0; i < type.length; i++) h = (h * 31 + type.charCodeAt(i)) % 997;
  return h * 0.137;
}

function pos(type: string, i: number, rMin: number, rMax: number, R: number): [number, number] {
  const a = graine(type) + i * 2.399;
  const r = (rMin + ((i * 0.381966) % 1) * (rMax - rMin)) * R;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

function disque(g: Ctx, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, TAU); }

// ------------------------------------------------------------------ accents des gènes

function couleurAcide(mode: ModeCouleurs): string { return mode === 'daltonisme' ? '#f0e442' : mode === 'contraste' ? '#ffffff' : '#8cff4a'; }

function accent(g: Ctx, kind: Accent, x: number, y: number, s: number, a: number, mode: ModeCouleurs, encre: boolean): void {
  g.save();
  g.translate(x, y); g.rotate(a);
  g.lineJoin = 'round'; g.lineCap = 'round';
  switch (kind) {
    case 'acide': {
      // goutte d'acide posée sur l'organe, avec son reflet
      g.fillStyle = encre ? PAPIER : couleurAcide(mode);
      g.strokeStyle = encre ? ENCRE : 'rgba(10,40,8,0.8)'; g.lineWidth = 0.014;
      g.beginPath(); g.moveTo(0, -0.07 * s); g.quadraticCurveTo(0.055 * s, 0.0, 0.04 * s, 0.035 * s);
      g.arc(0, 0.035 * s, 0.04 * s, 0, Math.PI); g.quadraticCurveTo(-0.055 * s, 0.0, 0, -0.07 * s); g.fill(); g.stroke();
      if (!encre) { g.fillStyle = 'rgba(255,255,255,0.85)'; disque(g, -0.015 * s, 0.025 * s, 0.011 * s); g.fill(); }
      break;
    }
    case 'chitine': {
      // plaque de chitine : segment bombé, nervure au milieu
      g.fillStyle = encre ? PAPIER : '#d8c08a';
      g.strokeStyle = encre ? ENCRE : '#4a3418'; g.lineWidth = 0.016;
      g.beginPath(); g.ellipse(0, 0, 0.09 * s, 0.05 * s, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-0.07 * s, 0); g.lineTo(0.07 * s, 0); g.stroke();
      if (!encre) { g.strokeStyle = 'rgba(255,248,220,0.7)'; g.lineWidth = 0.01; g.beginPath(); g.moveTo(-0.05 * s, -0.022 * s); g.lineTo(0.03 * s, -0.026 * s); g.stroke(); }
      break;
    }
    case 'epines': {
      // petite épine sombre à pointe claire
      g.fillStyle = encre ? ENCRE : '#3a1830';
      g.beginPath(); g.moveTo(-0.035 * s, 0.02 * s); g.lineTo(0, -0.1 * s); g.lineTo(0.035 * s, 0.02 * s); g.closePath(); g.fill();
      if (!encre) { g.fillStyle = '#f4d8e8'; g.beginPath(); g.moveTo(-0.012 * s, -0.05 * s); g.lineTo(0, -0.1 * s); g.lineTo(0.012 * s, -0.05 * s); g.closePath(); g.fill(); }
      break;
    }
    case 'spores': {
      // bouffée de spores pâles
      g.fillStyle = encre ? PAPIER : 'rgba(255,244,190,0.85)';
      g.strokeStyle = encre ? ENCRE : 'rgba(120,100,40,0.6)'; g.lineWidth = 0.008;
      for (const [dx, dy, r] of [[0, 0, 0.035], [0.05, -0.025, 0.025], [-0.04, -0.04, 0.02]] as const) { disque(g, dx * s, dy * s, r * s); g.fill(); g.stroke(); }
      break;
    }
    case 'glu': {
      // goutte de glu ambrée, brillante
      g.fillStyle = encre ? PAPIER : '#ffb347';
      g.strokeStyle = encre ? ENCRE : 'rgba(90,40,0,0.7)'; g.lineWidth = 0.013;
      g.beginPath(); g.ellipse(0, 0, 0.045 * s, 0.06 * s, 0, 0, TAU); g.fill(); g.stroke();
      if (!encre) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(-0.015 * s, -0.02 * s, 0.012 * s, 0.02 * s, 0, 0, TAU); g.fill(); }
      break;
    }
    case 'oeufs': {
      // minuscule œuf translucide avec un point sombre
      g.fillStyle = encre ? PAPIER : 'rgba(240,235,255,0.8)';
      g.strokeStyle = encre ? ENCRE : 'rgba(60,30,80,0.7)'; g.lineWidth = 0.012;
      g.beginPath(); g.ellipse(0, 0, 0.04 * s, 0.055 * s, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = encre ? ENCRE : 'rgba(70,20,90,0.8)'; disque(g, 0.005 * s, 0.01 * s, 0.014 * s); g.fill();
      break;
    }
    default: break;
  }
  g.restore();
}

// ------------------------------------------------------------------ maturité

function couleurMousse(mode: ModeCouleurs): string { return mode === 'daltonisme' ? '127,208,255' : mode === 'contraste' ? '255,255,255' : '109,255,208'; }

function maturite(g: Ctx, type: string, ph: number, v: VarianteOrgane, col: string, mode: ModeCouleurs, R: number): void {
  const st = styleCourant();
  const encre = st === 'encre', neon = st === 'neon';
  const ancien = v.maturite >= 2;
  if (v.accent !== 'aucun') {
    const n = ancien ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const [x, y] = pos(type, i + 3, 0.35, 0.85, R);
      accent(g, v.accent, x, y, 1, graine(type) + i * 1.3, mode, encre);
    }
  }
  if (!ancien) {
    // mûr : quelques nodosités claires, le premier signe de l'âge
    g.fillStyle = encre ? PAPIER : shade(col, 0.35);
    g.strokeStyle = encre ? ENCRE : 'rgba(23,10,24,0.5)'; g.lineWidth = 0.012;
    for (let i = 0; i < 3; i++) {
      const [x, y] = pos(type, i + 11, 0.3, 0.8, R);
      disque(g, x, y, 0.028 + (i % 2) * 0.01); g.fill(); g.stroke();
    }
    return;
  }
  // ancien : taches sombres sur la peau
  for (let i = 0; i < 4; i++) {
    const [x, y] = pos(type, i + 20, 0.2, 0.8, R);
    if (encre) {
      g.strokeStyle = ENCRE; g.lineWidth = 0.012;
      g.beginPath();
      for (let k = -2; k <= 2; k++) { g.moveTo(x + k * 0.025 - 0.04, y + 0.04); g.lineTo(x + k * 0.025 + 0.03, y - 0.04); }
      g.stroke();
    } else {
      g.fillStyle = 'rgba(30,8,30,0.34)';
      g.beginPath(); g.ellipse(x, y, 0.07 + (i % 2) * 0.025, 0.045 + (i % 3) * 0.01, i * 0.9, 0, TAU); g.fill();
    }
  }
  // excroissances : bulbes qui dépassent du contour
  g.fillStyle = encre ? PAPIER : shade(col, -0.08);
  g.strokeStyle = encre ? ENCRE : OUT; g.lineWidth = 0.022;
  for (let i = 0; i < 3; i++) {
    const a = graine(type) + i * (TAU / 3) + 0.5;
    const r = 0.06 + (i % 2) * 0.025;
    const bx = Math.cos(a) * (R + 0.01), by = Math.sin(a) * (R + 0.01);
    disque(g, bx, by, r); g.fill(); g.stroke();
    if (!encre) { g.fillStyle = 'rgba(255,230,245,0.5)'; disque(g, bx - r * 0.3, by - r * 0.35, r * 0.28); g.fill(); g.fillStyle = shade(col, -0.08); }
  }
  // mousse bioluminescente : amas de points qui luisent doucement
  const lum = 0.75 + 0.25 * Math.sin(ph * TAU);
  const c = couleurMousse(mode);
  for (let i = 0; i < 5; i++) {
    const [x, y] = pos(type, i + 30, 0.5, 1.05, R);
    if (encre) {
      g.fillStyle = ENCRE;
      for (let k = 0; k < 4; k++) { disque(g, x + Math.cos(k * 1.9) * 0.03, y + Math.sin(k * 1.9) * 0.025, 0.007 + (k % 2) * 0.004); g.fill(); }
      continue;
    }
    const gr = g.createRadialGradient(x, y, 0.004, x, y, neon ? 0.11 : 0.085);
    gr.addColorStop(0, `rgba(${c},${(neon ? 0.85 : 0.6) * lum})`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; disque(g, x, y, neon ? 0.11 : 0.085); g.fill();
    g.fillStyle = `rgba(${mode === 'contraste' ? '255,255,255' : '235,255,248'},${0.9 * lum})`;
    for (let k = 0; k < 4; k++) { disque(g, x + Math.cos(k * 1.9 + i) * 0.03, y + Math.sin(k * 1.9 + i) * 0.024, 0.009 + (k % 2) * 0.004); g.fill(); }
  }
}

// ------------------------------------------------------------------ blessures

/** Nombre de fissures et part de leur longueur selon le palier. */
const FISSURES: ReadonlyArray<readonly [number, number]> = [[0, 0], [2, 0.6], [4, 1], [5, 1]];

/** Départ (x, y) des fissures, partagé avec le suintement. */
function departFissure(type: string, i: number, R: number): [number, number, number] {
  const a = graine(type) * 0.7 + i * 2.1 + 0.4;
  return [Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, a];
}

function blessures(g: Ctx, type: string, ph: number, v: VarianteOrgane, mode: ModeCouleurs, R: number): void {
  const st = styleCourant();
  const encre = st === 'encre';
  const [n, part] = FISSURES[v.blessure];
  if (n === 0) return;
  // suie autour des fissures profondes
  if (v.blessure >= 2 && !encre) {
    g.fillStyle = 'rgba(40,6,14,0.22)';
    g.beginPath(); g.ellipse(0.02, 0.1 * R, R * 0.8, R * 0.55, 0.2, 0, TAU); g.fill();
  }
  const noir = new Path2D(), lueur = new Path2D();
  for (let i = 0; i < n; i++) {
    const [sx, sy, a] = departFissure(type, i, R);
    const len = (0.55 + (i % 3) * 0.2) * R * part * 1.5;
    for (const p of [noir, lueur]) {
      let x = sx, y = sy;
      p.moveTo(x, y);
      for (let j = 1; j <= 4; j++) {
        const rr = 1 - (j / 4) * (len / (R * 0.95)) ;
        const off = ((i + j) % 2 ? 1 : -1) * 0.03;
        x = Math.cos(a) * R * 0.95 * rr - Math.sin(a) * off;
        y = Math.sin(a) * R * 0.95 * rr + Math.cos(a) * off;
        p.lineTo(x, y);
      }
    }
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = encre ? ENCRE : '#1c0410'; g.lineWidth = encre ? 0.03 : 0.04; g.stroke(noir);
  if (!encre) {
    g.strokeStyle = mode === 'contraste' ? '#ffffff' : mode === 'daltonisme' ? '#ffd060' : '#ff6a5a';
    g.lineWidth = 0.016; g.stroke(lueur);
  }
  // suintement : trois gouttes qui se forment au bord d'une fissure, tombent et s'effacent
  if (v.suinte) {
    for (let i = 0; i < 3; i++) {
      const [sx, sy] = departFissure(type, i, R);
      const f = (ph * 2 + i / 3) % 1;
      const y = sy + 0.04 + f * 0.3;
      const al = f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85;
      const r = 0.022 + (f < 0.15 ? f * 0.1 : 0.012);
      if (encre) g.fillStyle = ENCRE;
      else g.fillStyle = mode === 'daltonisme' ? `rgba(255,190,40,${0.9 * al})` : mode === 'contraste' ? `rgba(255,255,255,${0.95 * al})` : `rgba(200,30,50,${0.9 * al})`;
      g.beginPath(); g.ellipse(sx, y, r * 0.8, r * (1 + f * 0.9), 0, 0, TAU); g.fill();
      if (!encre) { g.fillStyle = `rgba(255,255,255,${0.6 * al})`; disque(g, sx - r * 0.25, y - r * 0.3, r * 0.22); g.fill(); }
    }
  }
}

/**
 * Dessine l'évolution de l'organe `type` (centre en 0, 0, une unité = une tuile) par-dessus sa forme.
 * `ph` est la phase de l'animation (0 à 1, périodique) : les gouttes et la mousse bouclent avec elle.
 */
export function drawEvolutionOrgane(g: Ctx, type: string, ph: number, v: VarianteOrgane, col: string, mode: ModeCouleurs): void {
  if (v.maturite === 0 && v.blessure === 0 && v.accent === 'aucun') return;
  col = te(col);
  const R = RAYON[type] ?? 0.36;
  g.save();
  if (v.maturite > 0 || v.accent !== 'aucun') maturite(g, type, ph, v, col, mode, R);
  if (v.blessure > 0) blessures(g, type, ph, v, mode, R);
  g.restore();
}
