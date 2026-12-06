/**
 * Dessin de la chute du cerveau-mère (voir chute.ts pour le minutage). Une scène canvas 2D posée devant le
 * jeu : le ciel, la météorite de chair et sa traînée, le sol du biome, l'impact, le cerveau qui se déploie.
 * Tout est cosmétique : rien ici ne lit ni n'écrit la simulation, le jeu dessous est intact.
 * Le cerveau final reprend la teinte de la colonie (teinter) et la forme cosmétique choisie (cosmetiques.ts).
 */
import { teinter as tc, teinterRgba as ra } from '../render/teintes';
import { dessinerParureArriere, dessinerParureAvant } from '../render/cerveauDessin';
import type { FormeCerveau } from '../render/cerveau';
import type { ModeCouleurs } from '../render/couleurs';
import { formeCourante } from '../render/cosmetiques';
import {
  depuisImpact, eclair, echelleCerveau, longueurTentacules, opaciteCerveauReduit, opaciteVoile, partCiel,
  progresChute, progresVue, secousse,
} from './chute';
import type { ChronoChute } from './chute';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUT = '#170a18';
const borne = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const sortie = (p: number): number => 1 - Math.pow(1 - borne(p), 3);
const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;

export interface ParamsChute {
  chrono: ChronoChute;
  reduit: boolean;
  /** appareil modeste : moins de particules */
  leger: boolean;
  /** position du cerveau à l'écran (pixels CSS), cadrage habituel du jeu */
  centre: { x: number; y: number };
  /** pixels par tuile du jeu au cadrage habituel */
  zoom: number;
  /** échelle du cerveau (1 pour 3x3) */
  k: number;
  biome: string;
  palette: { sol: string; sol2: string; roche: string; eau: string; arbre: string };
  /** de l'eau à quelques tuiles du point de chute : elle gicle */
  eauProche: boolean;
  /** humains à moins de quelques tuiles du cerveau, en décalage de tuiles (visuel seulement) */
  humains: { dx: number; dy: number }[];
  forme: FormeCerveau;
  mode: ModeCouleurs;
  graine: number;
}

export interface SceneChute { dessiner(g: Ctx, w: number, h: number, t: number): void }

function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function hex(c: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [90, 90, 90];
}
const rgb = (c: [number, number, number], f = 1, a = 1): string => 'rgba(' + Math.round(Math.min(255, c[0] * f)) + ',' + Math.round(Math.min(255, c[1] * f)) + ',' + Math.round(Math.min(255, c[2] * f)) + ',' + a.toFixed(3) + ')';

interface Tache { x: number; y: number; r: number; kind: number; a: number }
interface Debris { a: number; v: number; vz: number; r: number; ember: boolean }
interface Fumee { a: number; v: number; r: number; d: number }
interface Gicle { a: number; v: number; vz: number; r: number }
interface Flocon { a: number; v: number; r: number; ph: number }
interface Colon { x: number; y: number; a: number; v: number; vz: number; spin: number; teint: number }
interface Hutte { x: number; y: number; w: number }

export function creerScene(p: ParamsChute): SceneChute {
  const c = p.chrono;
  const r = rng(p.graine * 31 + 7);
  const leger = p.leger;
  const pal = { sol: hex(p.palette.sol), sol2: hex(p.palette.sol2), roche: hex(p.palette.roche), eau: hex(p.palette.eau), arbre: hex(p.palette.arbre) };
  const neige = p.biome === 'banquise';
  const braises = p.biome === 'cendres';

  // ciel : étoiles et nuages (positions relatives à l'écran)
  const etoiles = Array.from({ length: leger ? 40 : 90 }, () => ({ x: r(), y: r(), s: 0.6 + r() * 1.4, ph: r() * 6.28 }));
  const nuages = Array.from({ length: leger ? 5 : 9 }, () => ({ x: r(), y: r(), w: 0.35 + r() * 0.5, v: 0.25 + r() * 0.5, a: 0.07 + r() * 0.09 }));
  // sol : grandes taches lointaines et petites taches proches (en tuiles autour du point de chute)
  const loin: Tache[] = Array.from({ length: leger ? 28 : 46 }, () => {
    const a = r() * TAU, d = 14 + r() * 100;
    const kind = r() < 0.5 ? 0 : r() < 0.55 ? 1 : r() < 0.7 ? 2 : r() < 0.85 ? 3 : 0;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, r: 4 + r() * 12, kind, a: r() * 3 };
  }).filter((q) => q.kind !== 3 || neige || p.eauProche || Math.hypot(q.x, q.y) > 30);
  const proche: Tache[] = Array.from({ length: leger ? 40 : 80 }, () => {
    const a = r() * TAU, d = 3 + r() * 24;
    const u = r();
    const kind = u < 0.6 ? 1 : u < 0.85 ? 0 : 2;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 1.3, r: kind === 1 ? 0.3 + r() * 0.35 : 0.8 + r() * 1.8, kind, a: r() * 3 };
  });
  const huttes: Hutte[] = Array.from({ length: 3 }, (_, i) => { const a = (i / 3) * TAU + r() * 1.6 + 0.4, d = 5.5 + r() * 4; return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.9, w: 1.6 + r() * 0.8 }; });
  // colons : les vrais humains proches, sinon quelques silhouettes autour du point de chute
  const base = p.humains.length > 0 ? p.humains.slice(0, 8) : Array.from({ length: 6 }, () => { const a = r() * TAU, d = 2.6 + r() * 5; return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.9 }; });
  const colons: Colon[] = base.map((b) => {
    const a = Math.atan2(b.dy, b.dx);
    return { x: b.dx, y: b.dy, a, v: 5 + r() * 4, vz: 5 + r() * 4, spin: (r() - 0.5) * 16, teint: r() };
  });
  const debris: Debris[] = Array.from({ length: leger ? 14 : 26 }, () => ({ a: r() * TAU, v: 3.5 + r() * 8, vz: 4 + r() * 7, r: 0.1 + r() * 0.22, ember: r() < 0.45 }));
  const fumees: Fumee[] = Array.from({ length: leger ? 12 : 22 }, () => ({ a: r() * TAU, v: 2.5 + r() * 5.5, r: 1 + r() * 1.8, d: r() * 0.25 }));
  const gicles: Gicle[] = p.eauProche ? Array.from({ length: leger ? 14 : 26 }, () => ({ a: r() * TAU, v: 1.5 + r() * 4.5, vz: 6 + r() * 7, r: 0.07 + r() * 0.1 })) : [];
  const flocons: Flocon[] = neige ? Array.from({ length: leger ? 22 : 44 }, () => ({ a: r() * TAU, v: 4 + r() * 9, r: 0.06 + r() * 0.1, ph: r() * 6.28 })) : [];
  const neigeCiel = neige ? Array.from({ length: leger ? 24 : 50 }, () => ({ x: r(), y: r(), v: 0.08 + r() * 0.14, s: 0.8 + r() * 1.4, ph: r() * 6.28 })) : [];
  const traine = Array.from({ length: leger ? 16 : 30 }, () => ({ d: r(), j: (r() - 0.5) * 2, ph: r() * 6.28, spore: r() < 0.4, vert: r() < 0.35 }));
  const tentacules = Array.from({ length: 9 }, (_, i) => ({ a: (i * TAU) / 9 + 0.3, L: 3.4 + (i % 3) * 0.9, ph: r() * 6.28 }));
  const veines = Array.from({ length: 5 }, () => ({ a: r() * TAU, w: 0.5 + r() * 0.6 }));

  const fumeeCol = neige ? [236, 244, 250] : braises ? [92, 78, 72] : [128, 100, 78];

  /** couleur d'une tache de sol */
  const couleurTache = (q: Tache, proche: boolean): string => {
    switch (q.kind) {
      case 1: return rgb(pal.arbre, proche ? 0.8 : 0.62, proche ? 0.95 : 0.8);
      case 2: return rgb(pal.roche, 0.9, 0.9);
      case 3: return rgb(pal.eau, 1, 0.95);
      default: return rgb(pal.sol2, 1.12, 0.9);
    }
  };

  function ciel(g: Ctx, w: number, hh: number, hor: number, t: number): void {
    const cs = partCiel(t, c);
    const gr = g.createLinearGradient(0, 0, 0, Math.max(1, hor));
    gr.addColorStop(0, '#07041a'); gr.addColorStop(0.55, '#1c0f36'); gr.addColorStop(1, '#6b2a4a');
    g.fillStyle = gr; g.fillRect(0, 0, w, Math.max(0, hor));
    g.fillStyle = 'rgba(240,230,255,1)';
    for (const e of etoiles) {
      const y = e.y * hor;
      g.globalAlpha = (0.35 + 0.5 * Math.abs(Math.sin(t * 2 + e.ph))) * Math.min(1, cs + 0.15) * (1 - 0.6 * (y / Math.max(1, hor)));
      g.beginPath(); g.arc(e.x * w, y, e.s, 0, TAU); g.fill();
    }
    // nuages qui défilent vers le haut : la vue descend
    g.fillStyle = 'rgba(150,100,150,1)';
    for (const n of nuages) {
      const y = ((n.y - t * n.v * 0.25) % 1 + 1) % 1 * hor;
      g.globalAlpha = n.a * (0.4 + 0.6 * cs);
      g.beginPath(); g.ellipse(n.x * w, y, n.w * w * 0.5, hh * 0.018 + 3, 0, 0, TAU); g.fill();
    }
    if (neige) {
      g.fillStyle = 'rgba(240,248,255,1)'; g.globalAlpha = 0.7;
      for (const f of neigeCiel) {
        const y = (((f.y + t * f.v) % 1) + 1) % 1 * hor;
        g.beginPath(); g.arc(f.x * w + Math.sin(t * 1.5 + f.ph) * 6, y, f.s, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  function sol(g: Ctx, w: number, hh: number, hor: number, P: { x: number; y: number }, s: number, pv: number): void {
    const z = p.zoom * s;
    g.save();
    g.beginPath(); g.rect(0, Math.max(0, hor), w, hh - Math.max(0, hor)); g.clip();
    g.fillStyle = rgb(pal.sol, 1.0);
    g.fillRect(0, hor, w, hh - hor);
    for (const q of loin) {
      g.globalAlpha = 1 - 0.65 * pv;
      g.fillStyle = couleurTache(q, false);
      g.beginPath(); g.ellipse(P.x + q.x * z, P.y + q.y * z, q.r * z, q.r * z * 0.7, q.a, 0, TAU); g.fill();
    }
    g.globalAlpha = borne((pv - 0.25) / 0.5);
    if (g.globalAlpha > 0) {
      for (const q of proche) {
        g.fillStyle = couleurTache(q, true);
        g.beginPath(); g.ellipse(P.x + q.x * z, P.y + q.y * z, q.r * z, q.r * z * 0.8, q.a, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
    g.restore();
  }

  function huttesEtColons(g: Ctx, P: { x: number; y: number }, s: number, d: number): void {
    const z = p.zoom * s;
    for (const hu of huttes) {
      if (d > 0 && Math.hypot(hu.x, hu.y) < 3.2) continue;
      const x = P.x + hu.x * z, y = P.y + hu.y * z, ww = hu.w * z, hh2 = ww * 0.7;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - ww * 0.5 + z * 0.12, y - hh2 * 0.5 + z * 0.14, ww, hh2);
      g.fillStyle = '#9a8f82'; g.fillRect(x - ww * 0.5, y - hh2 * 0.5, ww, hh2);
      g.fillStyle = '#5b3a34'; g.fillRect(x - ww * 0.5, y - hh2 * 0.5, ww, hh2 * 0.45);
    }
    for (const co of colons) {
      let x = co.x, y = co.y, rot = 0, lev = 0;
      if (d > 0) {
        const tt = Math.min(d, 1.1);
        x = co.x + Math.cos(co.a) * co.v * tt * (1 - tt * 0.25);
        y = co.y + Math.sin(co.a) * co.v * tt * (1 - tt * 0.25) * 0.9;
        lev = Math.max(0, co.vz * tt - 9 * tt * tt);
        rot = co.spin * tt;
      }
      const px = P.x + x * z, py = P.y + y * z - lev * z;
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.beginPath(); g.ellipse(P.x + x * z, P.y + y * z + z * 0.25, z * 0.28, z * 0.1, 0, 0, TAU); g.fill();
      g.save(); g.translate(px, py); g.rotate(rot);
      g.fillStyle = co.teint < 0.5 ? '#4a6a9a' : '#7a5a3a';
      g.beginPath(); g.ellipse(0, 0, z * 0.2, z * 0.34, 0, 0, TAU); g.fill();
      g.fillStyle = '#e8c9a0';
      g.beginPath(); g.arc(0, -z * 0.42, z * 0.15, 0, TAU); g.fill();
      g.restore();
    }
  }

  function meteorite(g: Ctx, w: number, hh: number, P: { x: number; y: number }, t: number): void {
    const pe = progresChute(t, c);
    const S0 = { x: w * 0.1, y: hh * 0.03 };
    const m = { x: lerp(S0.x, P.x, pe), y: lerp(S0.y, P.y, pe) };
    const dx = P.x - S0.x, dy = P.y - S0.y, dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl, nx = -uy, ny = ux;
    const rm = 4.5 + (p.zoom * 1.55 - 4.5) * Math.pow(pe, 0.8);
    const L = lerp(60, hh * 0.78, Math.pow(pe, 0.7));
    const tail = { x: m.x - ux * L, y: m.y - uy * L };
    g.save();
    g.lineCap = 'round';
    // halo de chaleur
    const halo = g.createRadialGradient(m.x, m.y, rm * 0.4, m.x, m.y, rm * 4.2);
    halo.addColorStop(0, 'rgba(255,170,70,0.6)'); halo.addColorStop(1, 'rgba(255,60,30,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(m.x, m.y, rm * 4.2, 0, TAU); g.fill();
    // traînée de feu
    const tr = g.createLinearGradient(m.x, m.y, tail.x, tail.y);
    tr.addColorStop(0, 'rgba(255,200,90,0.9)'); tr.addColorStop(0.35, 'rgba(255,100,40,0.65)'); tr.addColorStop(1, 'rgba(210,40,120,0)');
    g.strokeStyle = tr; g.lineWidth = rm * 2.1;
    g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(tail.x, tail.y); g.stroke();
    g.lineWidth = rm * 0.9; g.strokeStyle = 'rgba(255,240,200,0.55)';
    g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(m.x - ux * L * 0.55, m.y - uy * L * 0.55); g.stroke();
    // flammèches et spores qui se détachent
    for (const f of traine) {
      const dd = f.d * L;
      const fl = Math.sin(t * 9 + f.ph);
      const off = f.j * rm * (0.8 + 1.4 * f.d) + fl * rm * 0.25;
      const x = m.x - ux * dd + nx * off, y = m.y - uy * dd + ny * off;
      const a = (1 - f.d) * 0.85;
      if (f.spore) {
        g.fillStyle = f.vert ? 'rgba(170,255,200,' + a.toFixed(3) + ')' : ra(255, 150, 230, a);
        g.beginPath(); g.arc(x, y, 1.2 + rm * 0.08 * (1 - f.d), 0, TAU); g.fill();
      } else {
        g.fillStyle = 'rgba(255,' + Math.round(90 + 120 * (1 - f.d)) + ',40,' + (a * 0.8).toFixed(3) + ')';
        g.beginPath(); g.arc(x, y, rm * (0.55 - 0.4 * f.d) * (0.8 + 0.2 * fl), 0, TAU); g.fill();
      }
    }
    // corps de chair enflammé
    g.translate(m.x, m.y);
    const corps = g.createRadialGradient(-rm * 0.3, -rm * 0.3, rm * 0.1, 0, 0, rm);
    corps.addColorStop(0, tc('#ff9fcf')); corps.addColorStop(0.55, tc('#a8407f')); corps.addColorStop(1, '#4a1022');
    g.fillStyle = corps; g.beginPath(); g.arc(0, 0, rm, 0, TAU); g.fill();
    g.strokeStyle = tc('#ffd0ee'); g.lineWidth = Math.max(1, rm * 0.07);
    for (const v of veines) {
      const a = v.a + t * 1.2;
      g.beginPath(); g.moveTo(Math.cos(a) * rm * 0.1, Math.sin(a) * rm * 0.1);
      g.quadraticCurveTo(Math.cos(a + v.w) * rm * 0.6, Math.sin(a + v.w) * rm * 0.6, Math.cos(a + v.w * 0.4) * rm * 0.95, Math.sin(a + v.w * 0.4) * rm * 0.95);
      g.stroke();
    }
    // face avant chauffée au rouge
    const feu = g.createRadialGradient(ux * rm * 0.9, uy * rm * 0.9, 0, ux * rm * 0.9, uy * rm * 0.9, rm * 1.1);
    feu.addColorStop(0, 'rgba(255,210,120,0.95)'); feu.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = feu; g.beginPath(); g.arc(0, 0, rm * 1.05, 0, TAU); g.fill();
    g.restore();
  }

  function impact(g: Ctx, w: number, hh: number, P: { x: number; y: number }, d: number, t: number): void {
    const z = p.zoom;
    const maxD = Math.max(w, hh);
    // cratère : creuse vite, rebord relevé, lueur qui meurt
    const rc = 3.1 * z * sortie(d / 0.25);
    const bru = g.createRadialGradient(P.x, P.y, rc * 0.2, P.x, P.y, rc * 1.9);
    bru.addColorStop(0, 'rgba(24,10,14,0.85)'); bru.addColorStop(0.5, 'rgba(34,18,16,0.6)'); bru.addColorStop(1, 'rgba(34,18,16,0)');
    g.fillStyle = bru; g.beginPath(); g.arc(P.x, P.y, rc * 1.9, 0, TAU); g.fill();
    const cr = g.createRadialGradient(P.x, P.y, rc * 0.1, P.x, P.y, rc);
    cr.addColorStop(0, '#120609'); cr.addColorStop(0.8, '#2a140f'); cr.addColorStop(1, rgb(pal.sol, 0.6, 1));
    g.fillStyle = cr; g.beginPath(); g.ellipse(P.x, P.y + rc * 0.05, rc, rc * 0.88, 0, 0, TAU); g.fill();
    g.strokeStyle = rgb(pal.sol2, 1.25, 0.9); g.lineWidth = Math.max(2, z * 0.22);
    g.beginPath(); g.ellipse(P.x, P.y + rc * 0.05, rc * 1.02, rc * 0.9, 0, 0.2, Math.PI - 0.2); g.stroke();
    const lueur = Math.max(0, 1 - d / 1.1);
    if (lueur > 0) {
      const lg = g.createRadialGradient(P.x, P.y, 0, P.x, P.y, rc * 1.1);
      lg.addColorStop(0, 'rgba(255,140,50,' + (0.75 * lueur).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,60,20,0)');
      g.fillStyle = lg; g.beginPath(); g.arc(P.x, P.y, rc * 1.1, 0, TAU); g.fill();
    }
    // ondes de choc
    for (let i = 0; i < 2; i++) {
      const pr = (d - i * 0.12) / 0.9;
      if (pr <= 0 || pr >= 1) continue;
      g.strokeStyle = 'rgba(255,225,190,' + (0.6 * (1 - pr)).toFixed(3) + ')';
      g.lineWidth = 1 + 6 * (1 - pr);
      g.beginPath(); g.ellipse(P.x, P.y, sortie(pr) * maxD * 0.8, sortie(pr) * maxD * 0.7, 0, 0, TAU); g.stroke();
    }
    // poussière (ou neige soulevée)
    for (const f of fumees) {
      const dd = d - f.d;
      if (dd <= 0 || dd > 1.5) continue;
      const pp = dd / 1.5;
      const dist = f.v * sortie(dd / 1.3) * z;
      g.fillStyle = 'rgba(' + fumeeCol[0] + ',' + fumeeCol[1] + ',' + fumeeCol[2] + ',' + (0.5 * (1 - pp) * (1 - pp)).toFixed(3) + ')';
      g.beginPath(); g.arc(P.x + Math.cos(f.a) * dist, P.y + Math.sin(f.a) * dist * 0.85 - dd * z * 0.8, f.r * z * (0.4 + 0.9 * sortie(pp)), 0, TAU); g.fill();
    }
    // éclats de roche et braises
    for (const e of debris) {
      if (d > 1.2) break;
      const lev = e.vz * d - 9 * d * d;
      const x = P.x + Math.cos(e.a) * e.v * d * z, y = P.y + Math.sin(e.a) * e.v * d * z * 0.8 - lev * z;
      g.fillStyle = e.ember ? 'rgba(255,' + Math.round(120 + 90 * (1 - d / 1.2)) + ',50,' + (1 - d / 1.2).toFixed(3) + ')' : rgb(pal.roche, 0.7, 1 - d / 1.2);
      g.beginPath(); g.arc(x, y, e.r * z, 0, TAU); g.fill();
    }
    // eau qui gicle, neige qui vole
    for (const gi of gicles) {
      if (d > 1.4) break;
      const lev = gi.vz * d - 9 * d * d;
      if (lev < -0.2) continue;
      g.fillStyle = 'rgba(170,215,245,' + (0.85 * (1 - d / 1.4)).toFixed(3) + ')';
      g.beginPath(); g.arc(P.x + Math.cos(gi.a) * gi.v * d * z, P.y + Math.sin(gi.a) * gi.v * d * z * 0.8 - lev * z, gi.r * z, 0, TAU); g.fill();
    }
    for (const f of flocons) {
      if (d > 2.2) break;
      const x = P.x + Math.cos(f.a) * f.v * sortie(d / 1.6) * z + Math.sin(t * 3 + f.ph) * z * 0.3;
      const y = P.y + Math.sin(f.a) * f.v * sortie(d / 1.6) * z * 0.8 - d * z * (1.2 - d * 0.3);
      g.fillStyle = 'rgba(245,250,255,' + (0.9 * Math.max(0, 1 - d / 2.2)).toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, f.r * z, 0, TAU); g.fill();
    }
  }

  /** Le cerveau (stade 1) dans le repère des tuiles : mêmes couleurs teintées et même parure que le jeu. */
  function cerveau(g: Ctx, P: { x: number; y: number }, k: number, t: number, alpha: number, lt: number): void {
    if (k <= 0.01 || alpha <= 0) return;
    const pulse = 1 + Math.sin(t * 5.2) * 0.035;
    const bp = t * 5.2;
    const live = !leger;
    g.save();
    g.globalAlpha = alpha;
    g.translate(P.x, P.y); g.scale(p.zoom, p.zoom);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // tentacules qui jaillissent (derrière le corps)
    if (lt > 0) {
      const tp = new Path2D(), tips = new Path2D();
      for (const te of tentacules) {
        const ca = Math.cos(te.a), sa = Math.sin(te.a);
        const r0 = 1.4 * k, len = te.L * k * lt;
        const wig = Math.sin(t * 9 + te.ph) * 0.9 * k * Math.min(1, lt * 1.5) + Math.sin(te.ph) * 0.7 * k * lt;
        const ex = ca * (r0 + len) - sa * wig * 1.5, ey = sa * (r0 + len) + ca * wig * 1.5;
        tp.moveTo(ca * r0, sa * r0);
        tp.quadraticCurveTo(ca * (r0 + len * 0.55) - sa * wig, sa * (r0 + len * 0.55) + ca * wig, ex, ey);
        tips.moveTo(ex + 0.2 * k, ey); tips.arc(ex, ey, 0.2 * k, 0, TAU);
      }
      g.strokeStyle = OUT; g.lineWidth = 0.5 * k; g.stroke(tp);
      g.strokeStyle = tc('#b84ca0'); g.lineWidth = 0.34 * k; g.stroke(tp);
      g.strokeStyle = tc('#d878b8'); g.lineWidth = 0.1 * k; g.stroke(tp);
      g.fillStyle = tc('#e07cbc'); g.strokeStyle = OUT; g.lineWidth = 0.08 * k; g.fill(tips); g.stroke(tips);
    }
    const parure = { forme: p.forme, x: 0, y: 0, k, pulse, time: t, bp, live, mode: p.mode, cr: 1.02 * k * pulse, cosm: formeCourante(), anime: !p.reduit && !leger };
    dessinerParureArriere(g, parure);
    g.fillStyle = OUT; g.beginPath(); g.arc(0, 0, 1.66 * k * pulse, 0, TAU); g.fill();
    const lobes = 8, lr = 0.6 * k * 1.12;
    for (let i = 0; i < lobes; i++) {
      const a = (i * TAU) / lobes + 0.2, pp = 1 + Math.sin(bp - i * 0.7) * 0.05, dd = (1.6 * k - lr) * pulse;
      g.fillStyle = i % 2 ? tc('#8a2f78') : tc('#a03a80');
      g.beginPath(); g.arc(Math.cos(a) * dd, Math.sin(a) * dd, lr * pp, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(23,10,24,0.55)'; g.lineWidth = 0.05; g.stroke();
    }
    g.save();
    g.scale(k * pulse, k * pulse);
    const core = g.createRadialGradient(-0.25, -0.3, 0.1, 0, 0, 1.02 * 1.12);
    core.addColorStop(0, tc('#ff9fcf')); core.addColorStop(0.55, tc('#d0508f')); core.addColorStop(1, tc('#8a2f78'));
    g.fillStyle = core; g.beginPath(); g.arc(0, 0, 1.02, 0, TAU); g.fill();
    g.restore();
    const cr = 1.02 * k * pulse;
    g.strokeStyle = tc('rgba(70,16,60,0.7)'); g.lineWidth = 0.07 * Math.sqrt(k);
    g.beginPath();
    g.moveTo(0, -cr * 0.93);
    g.bezierCurveTo(cr * 0.22, -cr * 0.4, -cr * 0.22, cr * 0.3, 0, cr * 0.93);
    for (let i = 0; i < 2; i++) {
      const fy = ((i + 0.5) / 2 - 0.5) * 1.3 * cr, ww = Math.sqrt(Math.max(0.05, 1 - (fy / cr) * (fy / cr))) * cr * 0.78;
      for (const sd of [-1, 1]) { g.moveTo(sd * ww, fy - cr * 0.12); g.quadraticCurveTo(sd * ww * 0.45, fy + cr * 0.1, sd * ww * 0.92, fy + cr * 0.22); }
    }
    g.stroke();
    dessinerParureAvant(g, parure);
    g.restore();
  }

  /** onde de croissance du cerveau qui sort (même geste que dans le jeu) */
  function ondeCerveau(g: Ctx, P: { x: number; y: number }, t: number): void {
    const pr = (t - c.deploie) / 0.8;
    if (pr <= 0 || pr >= 1) return;
    g.save();
    g.globalAlpha = 1 - pr;
    g.strokeStyle = tc('#ffd0ee'); g.lineWidth = (0.22 * (1 - pr) + 0.05) * p.zoom;
    g.beginPath(); g.arc(P.x, P.y, (1.7 * p.k + pr * 5 * p.k) * p.zoom, 0, TAU); g.stroke();
    g.restore();
  }

  function vignette(g: Ctx, w: number, hh: number, a: number): void {
    const gr = g.createRadialGradient(w / 2, hh / 2, Math.min(w, hh) * 0.3, w / 2, hh / 2, Math.hypot(w, hh) * 0.6);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(5,2,10,' + a.toFixed(3) + ')');
    g.fillStyle = gr; g.fillRect(0, 0, w, hh);
  }

  return {
    dessiner(g, w, hh, t) {
      const P1 = { x: p.centre.x, y: p.centre.y };
      g.save();
      g.globalAlpha = 1;
      g.clearRect(0, 0, w, hh);
      const voile = opaciteVoile(t, c);
      if (p.reduit) {
        // version calme : le sol et le cratère déjà là, le cerveau apparaît en fondu, pas un mouvement
        g.globalAlpha = voile;
        g.fillStyle = '#0a0510'; g.fillRect(0, 0, w, hh);
        sol(g, w, hh, 0, P1, 1, 1);
        g.fillStyle = 'rgba(8,3,10,0.45)'; g.fillRect(0, 0, w, hh);
        const rc = 3.1 * p.zoom;
        const cr = g.createRadialGradient(P1.x, P1.y, rc * 0.1, P1.x, P1.y, rc);
        cr.addColorStop(0, '#120609'); cr.addColorStop(0.8, '#2a140f'); cr.addColorStop(1, rgb(pal.sol, 0.6, 1));
        g.fillStyle = cr; g.beginPath(); g.ellipse(P1.x, P1.y, rc, rc * 0.88, 0, 0, TAU); g.fill();
        huttesEtColons(g, P1, 1, 0);
        const op = opaciteCerveauReduit(t, c);
        cerveau(g, P1, p.k, 0, op, 0.3);
        vignette(g, w, hh, 0.55);
        g.restore();
        return;
      }
      const pv = progresVue(t, c);
      const s = 0.16 * Math.pow(1 / 0.16, pv);
      const P = { x: lerp(w * 0.62, P1.x, pv), y: lerp(hh * 0.9, P1.y, pv) };
      const sh = secousse(t, c, false);
      if (sh > 0) g.translate(Math.sin(t * 90) * sh, Math.cos(t * 77) * sh);
      g.globalAlpha = voile;
      const hp = borne(Math.pow(pv, 1.6) / 0.85);
      const hor = hh * 0.82 - hh * 1.05 * (hp * hp * (3 - 2 * hp));
      if (hor > 0) ciel(g, w, hh, hor, t);
      sol(g, w, hh, hor, P, s, pv);
      if (hor > -1 && hor < hh) {
        // brume d'horizon
        const hz = g.createLinearGradient(0, hor - hh * 0.05, 0, hor + hh * 0.12);
        hz.addColorStop(0, 'rgba(210,110,120,0)'); hz.addColorStop(0.4, 'rgba(210,110,120,0.35)'); hz.addColorStop(1, 'rgba(210,110,120,0)');
        g.fillStyle = hz; g.fillRect(0, hor - hh * 0.05, w, hh * 0.17);
      }
      const d = depuisImpact(t, c);
      huttesEtColons(g, P, s, d);
      if (neige && t < c.impact) {
        g.fillStyle = 'rgba(245,250,255,0.75)';
        for (const f of neigeCiel) {
          const y = (((f.y + t * f.v * 1.4) % 1) + 1) % 1 * hh;
          g.beginPath(); g.arc(f.x * w + Math.sin(t * 1.5 + f.ph) * 6, y, f.s * pv + 0.3, 0, TAU); g.fill();
        }
      }
      if (t < c.impact + 0.04) meteorite(g, w, hh, P, Math.min(t, c.impact));
      if (t >= c.impact) {
        impact(g, w, hh, P, d, t);
        // le cerveau sort du cratère, ses tentacules jaillissent
        const k = p.k * echelleCerveau(t, c);
        ondeCerveau(g, P, t);
        cerveau(g, P, k, t, 1, longueurTentacules(t, c));
      }
      // chaleur et ombre de bord pendant la chute
      vignette(g, w, hh, 0.5 * (1 - borne((t - c.impact) / 1.0)));
      const ec = eclair(t, c, false);
      if (ec > 0) { g.fillStyle = 'rgba(255,238,215,' + (0.6 * ec).toFixed(3) + ')'; g.fillRect(-20, -20, w + 40, hh + 40); }
      g.restore();
    },
  };
}
