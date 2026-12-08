/**
 * Éclipse à l'écran : un coin du ciel (en haut à droite, repère écran) où la lune glisse devant le soleil, le mord puis le recouvre,
 * ne laissant que sa couronne lumineuse ; elle repart à la fin. Le reste de l'éclipse (la lumière qui tombe) passe par le cycle de
 * nuit du rendu (voir avecEclipse dans cielMath.ts). Trois styles : Classique (soleil doré, lune sombre, halo doux), Néon (anneaux
 * bioluminescents) et Encre (disque hachuré, lune d'encre pleine, couronne en traits de plume).
 *
 * Qualité Basse (`lowDetail`) : aplats et un seul anneau, ni dégradé ni lueur ni rayons. Effets réduits et mouvement réduit (`calm`) :
 * rien ne tourne, ne pulse ni ne scintille. Aucun hasard, aucune allocation par image hors le dégradé du halo (créé seulement en Classique).
 */
import type { Style } from './style';

export interface OptsEclipse {
  style: Style;
  /** mode de couleurs « contraste élevé » : aplats francs, sans nuance */
  contraste: boolean;
  lowDetail: boolean;
  /** Effets réduits ou mouvement réduit : tout reste immobile */
  calm: boolean;
}

export interface GeometrieEclipse {
  /** centre et rayon du soleil (pixels écran) */
  sx: number; sy: number; r: number;
  /** centre de la lune (même rayon, à peine plus grand) */
  mx: number; my: number; rm: number;
  /** part du soleil cachée, de 0 (rien) à 1 (tout) : sert à l'éclat de la couronne */
  cache: number;
}

/** Rayon du soleil du coin : proportionnel à la vue, borné. */
export function rayonSoleil(w: number, h: number): number {
  return Math.max(20, Math.min(54, Math.min(w, h) * 0.075));
}

/** Position du soleil et de la lune pour une couverture `couv` (0 : la lune est encore loin à gauche, 1 : elle recouvre le soleil). */
export function geometrieEclipse(w: number, h: number, couv: number): GeometrieEclipse {
  const r = rayonSoleil(w, h);
  const c = Math.max(0, Math.min(1, couv));
  const sx = w - r * 2.4, sy = r * 2.6;
  const rm = r * 1.04;
  const mx = sx - (1 - c) * r * 2.9, my = sy + (1 - c) * r * 0.55;
  // part cachée : surface commune de deux disques (formule classique de la lentille), rapportée à celle du soleil
  const d = Math.hypot(mx - sx, my - sy);
  let cache: number;
  if (d >= r + rm) cache = 0;
  else if (d <= rm - r) cache = 1;
  else {
    const borne = (v: number): number => Math.max(-1, Math.min(1, v));
    const a = Math.acos(borne((d * d + r * r - rm * rm) / (2 * d * r))), b = Math.acos(borne((d * d + rm * rm - r * r) / (2 * d * rm)));
    const aire = r * r * a + rm * rm * b - 0.5 * Math.sqrt(Math.max(0, (-d + r + rm) * (d + r - rm) * (d - r + rm) * (d + r + rm)));
    cache = Math.max(0, Math.min(1, aire / (Math.PI * r * r)));
  }
  return { sx, sy, r, mx, my, rm, cache };
}

const TAU = Math.PI * 2;

/** Rayons de la couronne : n traits répartis, longueur variable (fixe, sans hasard). */
function rayons(g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, rot: number, court: number, long: number): void {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    const l = i % 2 === 0 ? long : court;
    g.moveTo(x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08);
    g.lineTo(x + Math.cos(a) * r * l, y + Math.sin(a) * r * l);
  }
  g.stroke();
}

/**
 * Dessine l'éclipse du coin du ciel. `couv` : 0 à 1 (voir forceEclipse), `time` : secondes. Le contexte doit être dans le repère écran
 * (pixels CSS). Ne dessine rien si `couv` est nul.
 */
export function dessinerEclipse(g: CanvasRenderingContext2D, w: number, h: number, couv: number, time: number, o: OptsEclipse): void {
  if (!(couv > 0.004)) return;
  const q = geometrieEclipse(w, h, couv);
  const { sx, sy, r, mx, my, rm, cache } = q;
  const pulse = o.calm ? 1 : 0.92 + 0.08 * Math.sin(time * 1.7);
  const rot = o.calm ? 0.3 : time * 0.05;
  const fort = cache * cache; // la couronne ne monte que quand le soleil est presque couvert
  const fond = Math.min(1, couv * 1.6);
  g.save();
  g.setLineDash([]);
  g.lineCap = 'round';
  g.globalAlpha = fond;

  if (o.style === 'neon') {
    const cy = o.contraste ? '#ffffff' : '#12e6ff', mg = o.contraste ? '#ffe040' : '#ff2e9a';
    // soleil : anneau cyan lumineux ; lune : disque nuit profond cerclé de magenta
    g.fillStyle = 'rgba(18,230,255,0.18)';
    g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
    g.strokeStyle = cy; g.lineWidth = Math.max(2, r * 0.09);
    if (!o.lowDetail) { g.shadowColor = cy; g.shadowBlur = r * 0.6; }
    g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.stroke();
    g.shadowBlur = 0;
    g.globalAlpha = fond * (0.25 + 0.75 * fort);
    g.strokeStyle = mg; g.lineWidth = Math.max(1.5, r * 0.05);
    g.beginPath(); g.arc(sx, sy, r * 1.32 * pulse, 0, TAU); g.stroke();
    if (!o.lowDetail) {
      g.strokeStyle = cy; g.globalAlpha = fond * 0.7 * fort;
      g.beginPath(); g.arc(sx, sy, r * 1.62 * pulse, 0, TAU); g.stroke();
      g.strokeStyle = mg; g.globalAlpha = fond * 0.8 * fort; g.lineWidth = Math.max(1.5, r * 0.04);
      rayons(g, sx, sy, r, 14, rot, 1.5, 2.05);
    }
    g.globalAlpha = fond;
    g.fillStyle = '#050a24';
    g.beginPath(); g.arc(mx, my, rm, 0, TAU); g.fill();
    g.strokeStyle = mg; g.lineWidth = Math.max(1.5, r * 0.06);
    if (!o.lowDetail) { g.shadowColor = mg; g.shadowBlur = r * 0.45; }
    g.beginPath(); g.arc(mx, my, rm, 0, TAU); g.stroke();
  } else if (o.style === 'encre') {
    const encre = o.contraste ? '#000000' : '#2e2217';
    g.strokeStyle = encre; g.fillStyle = encre;
    // soleil : disque hachuré à la plume, cerclé ; couronne : traits de plume
    g.lineWidth = Math.max(1.5, r * 0.07);
    g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.stroke();
    if (!o.lowDetail) {
      g.save();
      g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.clip();
      g.lineWidth = 1;
      g.globalAlpha = fond * 0.7;
      g.beginPath();
      const pas = Math.max(4, r * 0.18);
      for (let k = -r * 2; k < r * 2; k += pas) { g.moveTo(sx + k - r, sy + r); g.lineTo(sx + k + r, sy - r); }
      g.stroke();
      g.restore();
    }
    g.globalAlpha = fond * (0.2 + 0.8 * fort);
    g.lineWidth = Math.max(1.5, r * 0.06);
    rayons(g, sx, sy, r, o.lowDetail ? 10 : 18, rot, 1.35, 1.8);
    g.globalAlpha = fond;
    g.beginPath(); g.arc(mx, my, rm, 0, TAU); g.fill();
  } else {
    // classique
    const clair = o.contraste ? '#ffffff' : '#ffeaa6';
    if (!o.lowDetail) {
      const rh = r * (1.9 + 0.9 * fort) * pulse;
      const gr = g.createRadialGradient(sx, sy, r * 0.9, sx, sy, rh);
      gr.addColorStop(0, 'rgba(255,238,180,' + (0.5 + 0.35 * fort).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,238,180,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(sx, sy, rh, 0, TAU); g.fill();
    }
    g.fillStyle = clair;
    g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
    if (o.lowDetail) {
      g.globalAlpha = fond * (0.25 + 0.75 * fort);
      g.strokeStyle = clair; g.lineWidth = Math.max(2, r * 0.12);
      g.beginPath(); g.arc(sx, sy, r * 1.25, 0, TAU); g.stroke();
      g.globalAlpha = fond;
    } else {
      g.strokeStyle = 'rgba(255,240,200,' + (0.7 * fort).toFixed(3) + ')'; g.lineWidth = Math.max(1.5, r * 0.05);
      rayons(g, sx, sy, r, 16, rot, 1.35, 1.9);
    }
    g.fillStyle = o.contraste ? '#000000' : '#0e1220';
    g.beginPath(); g.arc(mx, my, rm, 0, TAU); g.fill();
    if (!o.lowDetail) {
      g.strokeStyle = 'rgba(120,140,200,0.35)'; g.lineWidth = 1;
      g.beginPath(); g.arc(mx, my, rm, 0, TAU); g.stroke();
    }
  }
  g.restore();
}
