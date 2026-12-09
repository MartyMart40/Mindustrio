/**
 * Sites de la carte (reliques, couvains, cocon de colosse, antenne humaine) : marqueurs dessinés,
 * barre de capture, repère au bord de l'écran, points de mini-carte et fiche d'infobulle.
 * Les données viennent de state.sites (voir src/sim/sites.ts) ; rien ici ne modifie l'état.
 */
import { BOONS, SITES, SITE_RULES } from '../content/content';
import { tkey } from '../sim/types';
import type { GameState, Site, SiteKind } from '../sim/types';
import { OUTLINE, shade } from './shapes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Couleur de chaque type de site (marqueur, repère de bord, mini-carte). */
export const SITE_COLORS: Record<SiteKind, string> = {
  relique: '#ffd96a',
  couvain: '#e59bff',
  cocon: '#8a4fd8',
  antenne: '#5fb0ff',
  fossile: '#ffb454',
};

/** Pourcentage de capture entier (0..100). */
export function siteProgress(site: Site): number {
  const need = SITES[site.kind].captureTicks;
  if (site.done) return 100;
  if (need <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((site.progress / need) * 100)));
}

/** Vrai si un tentacule relié touche le site (même règle que la simulation : 3 x 3 autour). */
export function siteLinked(state: GameState, site: Site): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const g = state.segments.get(tkey(site.x + dx, site.y + dy));
      if (g !== undefined && g.connected) return true;
    }
  }
  return false;
}

/** Site à moins de `r` tuiles du point donné (le plus proche), ou null. */
export function siteNear(state: GameState, x: number, y: number, r: number): Site | null {
  let best: Site | null = null, bd = r * r;
  for (const s of state.sites ?? []) {
    const d = (s.x + 0.5 - x) * (s.x + 0.5 - x) + (s.y + 0.5 - y) * (s.y + 0.5 - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

export interface SiteLine { t: string; cls: 'h' | 'dim' | 'ok' | 'bad' }

/** Fiche d'infobulle d'un site : nom, état, bienfait annoncé. */
export function siteLines(state: GameState, site: Site): SiteLine[] {
  const def = SITES[site.kind];
  const out: SiteLine[] = [{ t: def.name, cls: 'h' }];
  if (site.kind === 'antenne') {
    out.push({ t: site.done ? 'Détruite : le répit entre les assauts est plus long' : def.desc, cls: site.done ? 'ok' : 'dim' });
    return out;
  }
  if (site.kind === 'fossile') {
    out.push({ t: '+' + SITE_RULES.fossile.adn + ' ADN fossile, une seule fois', cls: 'ok' });
    out.push({ t: site.done ? 'Vidé : l’ADN est dans ta réserve' : def.desc, cls: 'dim' });
    if (site.done) return out;
  } else if (site.kind === 'relique' && site.boon !== undefined && BOONS[site.boon] !== undefined) {
    const b = BOONS[site.boon];
    out.push({ t: 'Bienfait : ' + b.name, cls: 'ok' });
    out.push({ t: b.desc, cls: 'dim' });
  } else out.push({ t: def.desc, cls: 'dim' });
  if (site.done) {
    out.push({ t: site.kind === 'couvain' ? 'Capturé : il éclôt tant que ton réseau le touche' : 'Capturé', cls: 'ok' });
  } else {
    const p = siteProgress(site);
    const linked = siteLinked(state, site);
    if (!linked) out.push({ t: 'Pas relié' + (p > 0 ? ' : la capture recule (' + p + ' %)' : ' : amène un tentacule relié au contact'), cls: 'bad' });
    else if (site.kind === 'cocon' && state.stock.biomasse < 100) out.push({ t: 'Capture en attente : il manque de la biomasse (' + p + ' %)', cls: 'bad' });
    else out.push({ t: 'Capture en cours : ' + p + ' %', cls: 'ok' });
  }
  return out;
}

/** Site non capturé le plus proche du cerveau (pour le repère de bord), ou null. `fossile` : parmi les fossiles génétiques seulement ; sinon, tous les autres sites. */
export function nearestOpenSite(state: GameState, x: number, y: number, fossile = false): Site | null {
  let best: Site | null = null, bd = Infinity;
  for (const s of state.sites ?? []) {
    if (s.done || (s.kind === 'fossile') !== fossile) continue;
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// ------------------------------------------------------------------ dessin dans le monde
function disc(g: Ctx, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, TAU); }

function drawRelique(g: Ctx, x: number, y: number, k: number, t: number, done: boolean): void {
  const col = done ? '#8a8f6a' : SITE_COLORS.relique;
  if (!done) {
    g.fillStyle = 'rgba(255,217,106,' + (0.12 + Math.sin(t * 2) * 0.05) + ')';
    disc(g, x, y, 1.5 * k); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath(); g.ellipse(x + 0.12 * k, y + 0.5 * k, 0.6 * k, 0.2 * k, 0, 0, TAU); g.fill();
  g.lineJoin = 'round'; g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * k;
  // socle de pierre à trois marches
  g.fillStyle = '#5a5060';
  g.beginPath(); g.ellipse(x, y + 0.42 * k, 0.62 * k, 0.24 * k, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#6e6475';
  g.beginPath(); g.ellipse(x, y + 0.32 * k, 0.44 * k, 0.17 * k, 0, 0, TAU); g.fill(); g.stroke();
  // obélisque
  g.fillStyle = '#7c7284';
  g.beginPath();
  g.moveTo(x - 0.2 * k, y + 0.3 * k); g.lineTo(x - 0.15 * k, y - 0.22 * k); g.lineTo(x, y - 0.4 * k); g.lineTo(x + 0.15 * k, y - 0.22 * k); g.lineTo(x + 0.2 * k, y + 0.3 * k);
  g.closePath(); g.fill(); g.stroke();
  // cristal flottant
  const bob = Math.sin(t * 2.2) * 0.07 * k;
  const cy = y - 0.72 * k + bob;
  g.fillStyle = col;
  g.beginPath(); g.moveTo(x, cy - 0.3 * k); g.lineTo(x + 0.2 * k, cy); g.lineTo(x, cy + 0.3 * k); g.lineTo(x - 0.2 * k, cy); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = shade(col, 0.5);
  g.beginPath(); g.moveTo(x, cy - 0.3 * k); g.lineTo(x + 0.2 * k, cy); g.lineTo(x, cy); g.closePath(); g.fill();
}

function drawCouvain(g: Ctx, x: number, y: number, k: number, t: number, done: boolean): void {
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.ellipse(x, y + 0.3 * k, 1.05 * k, 0.55 * k, 0, 0, TAU); g.fill();
  g.fillStyle = done ? '#5a3d62' : '#7a4a82';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * k;
  g.beginPath(); g.ellipse(x, y + 0.15 * k, 0.95 * k, 0.5 * k, 0, 0, TAU); g.fill(); g.stroke();
  const eggs: [number, number, number][] = [[-0.5, 0.05, 0.3], [0.45, 0.1, 0.32], [0, -0.1, 0.36], [-0.15, 0.3, 0.26], [0.25, 0.32, 0.24]];
  for (const [ex, ey, er] of eggs) {
    const X = x + ex * k, Y = y + ey * k, R = er * k;
    g.fillStyle = done ? '#b9a0bc' : SITE_COLORS.couvain;
    g.beginPath(); g.ellipse(X, Y - R * 0.2, R * 0.78, R, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = done ? '#8a6f90' : '#ffd0ee';
    g.beginPath(); g.arc(X - R * 0.25, Y - R * 0.5, R * 0.2, 0, TAU); g.fill();
    if (done) { g.fillStyle = '#2a1830'; g.beginPath(); g.moveTo(X - R * 0.4, Y - R * 0.5); g.lineTo(X, Y - R * 0.1); g.lineTo(X + R * 0.4, Y - R * 0.6); g.lineTo(X + R * 0.1, Y + R * 0.1); g.closePath(); g.fill(); }
  }
  if (!done) {
    const p = 0.5 + Math.sin(t * 3) * 0.5;
    g.strokeStyle = 'rgba(255,208,238,' + (0.2 + p * 0.3) + ')'; g.lineWidth = 0.05 * k;
    g.beginPath(); g.ellipse(x, y + 0.1 * k, (1.1 + p * 0.12) * k, (0.6 + p * 0.07) * k, 0, 0, TAU); g.stroke();
  }
}

function drawCocon(g: Ctx, x: number, y: number, k: number, t: number, done: boolean, frac: number): void {
  g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath(); g.ellipse(x + 0.1 * k, y + 0.85 * k, 1.1 * k, 0.4 * k, 0, 0, TAU); g.fill();
  g.strokeStyle = OUTLINE; g.lineWidth = 0.08 * k; g.lineJoin = 'round';
  // fils tendus au sol
  g.strokeStyle = '#3a1a5a'; g.lineWidth = 0.06 * k;
  g.beginPath();
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; g.moveTo(x + Math.cos(a) * 0.5 * k, y + 0.5 * k + Math.sin(a) * 0.2 * k); g.lineTo(x + Math.cos(a) * 1.35 * k, y + 0.6 * k + Math.sin(a) * 0.5 * k); }
  g.stroke();
  const pulse = 1 + Math.sin(t * (1.5 + frac * 3)) * 0.03;
  g.fillStyle = done ? '#4a3a58' : '#5a2a8e';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.08 * k;
  g.beginPath(); g.ellipse(x, y, 0.82 * k * pulse, 1.05 * k * pulse, 0, 0, TAU); g.fill(); g.stroke();
  // bandelettes
  g.strokeStyle = done ? '#7a6a88' : '#a77cf0'; g.lineWidth = 0.05 * k;
  for (let i = -2; i <= 2; i++) {
    g.beginPath(); g.ellipse(x, y, 0.82 * k * pulse, (0.18 + Math.abs(i) * 0.24) * k, 0, i < 0 ? Math.PI : 0, i < 0 ? TAU : Math.PI); g.stroke();
  }
  // lueur interne qui grandit avec la capture
  g.fillStyle = 'rgba(255,120,200,' + (0.1 + frac * 0.45) + ')';
  g.beginPath(); g.ellipse(x, y, (0.2 + frac * 0.35) * k, (0.3 + frac * 0.45) * k, 0, 0, TAU); g.fill();
}

/** Fossile génétique : un ossement ambré à moitié sorti de la terre, avec un halo qui respire (grisé une fois vidé). */
function drawFossile(g: Ctx, x: number, y: number, k0: number, t: number, done: boolean): void {
  const k = k0 * 1.3;
  const amb = done ? '#8a7c66' : SITE_COLORS.fossile;
  if (!done) {
    const p = 0.5 + Math.sin(t * 2.6) * 0.5;
    g.fillStyle = 'rgba(255,180,84,' + (0.16 + p * 0.14) + ')';
    disc(g, x, y, (1.5 + p * 0.2) * k); g.fill();
    g.fillStyle = 'rgba(255,226,160,' + (0.1 + p * 0.1) + ')';
    disc(g, x, y, 0.8 * k); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath(); g.ellipse(x + 0.1 * k, y + 0.45 * k, 0.95 * k, 0.28 * k, 0, 0, TAU); g.fill();
  g.lineJoin = 'round'; g.lineCap = 'round';
  // monticule de terre
  g.fillStyle = done ? '#4a4034' : '#5c4630';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * k;
  g.beginPath(); g.ellipse(x - 0.05 * k, y + 0.36 * k, 1.0 * k, 0.26 * k, 0, 0, TAU); g.fill(); g.stroke();
  // côtes : arches étroites et bien séparées qui sortent du sol
  const arche = (cx: number): void => { g.beginPath(); g.ellipse(cx, y + 0.32 * k, 0.15 * k, 0.55 * k, 0, Math.PI, TAU); g.stroke(); };
  g.strokeStyle = OUTLINE; g.lineWidth = 0.17 * k;
  for (let i = -2; i <= 1; i++) arche(x + (i + 0.5) * 0.3 * k);
  g.strokeStyle = amb; g.lineWidth = 0.08 * k;
  for (let i = -2; i <= 1; i++) arche(x + (i + 0.5) * 0.3 * k);
  // épine dorsale
  g.strokeStyle = OUTLINE; g.lineWidth = 0.16 * k;
  g.beginPath(); g.moveTo(x - 0.8 * k, y + 0.32 * k); g.lineTo(x + 0.5 * k, y + 0.32 * k); g.stroke();
  g.strokeStyle = shade(amb, 1.2); g.lineWidth = 0.07 * k;
  g.beginPath(); g.moveTo(x - 0.8 * k, y + 0.32 * k); g.lineTo(x + 0.5 * k, y + 0.32 * k); g.stroke();
  // crâne : crâne rond, museau, orbite sombre
  g.fillStyle = amb; g.strokeStyle = OUTLINE; g.lineWidth = 0.07 * k;
  g.beginPath(); g.ellipse(x + 0.8 * k, y + 0.12 * k, 0.28 * k, 0.26 * k, 0, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.rect(x + 0.9 * k, y + 0.16 * k, 0.34 * k, 0.15 * k); g.fill(); g.stroke();
  g.fillStyle = '#1a0f08';
  g.beginPath(); g.arc(x + 0.82 * k, y + 0.08 * k, 0.075 * k, 0, TAU); g.fill();
  g.lineCap = 'butt';
  if (!done) {
    // brins d'étincelles qui montent
    g.fillStyle = '#ffe2a0';
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.45 + i * 0.33) % 1;
      g.globalAlpha = (1 - ph) * 0.9;
      g.beginPath(); g.arc(x + (i - 1) * 0.5 * k + Math.sin(t * 2 + i) * 0.08 * k, y - 0.1 * k - ph * 1.1 * k, 0.045 * k, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
}

/** Antenne humaine : bunker bas, mât, parabole, feu rouge qui clignote, ondes. Distincte d'un bastion. */
export function drawAntenne(g: Ctx, x: number, y: number, u: number, level: number, t: number): void {
  const a = 1.1 * u;
  g.lineJoin = 'miter';
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath(); g.ellipse(x + 0.2 * u, y + 0.7 * u, 1.3 * u, 0.5 * u, 0, 0, TAU); g.fill();
  // embase
  g.fillStyle = '#2a3a52'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.08 * u;
  g.fillRect(x - a, y + 0.1 * u, a * 2, 0.7 * u); g.strokeRect(x - a, y + 0.1 * u, a * 2, 0.7 * u);
  g.fillStyle = '#5fb0ff';
  g.fillRect(x - 0.7 * u, y + 0.3 * u, 0.35 * u, 0.2 * u);
  g.fillRect(x + 0.35 * u, y + 0.3 * u, 0.35 * u, 0.2 * u);
  // mât en treillis
  g.strokeStyle = '#0a1420'; g.lineWidth = 0.2 * u;
  g.beginPath(); g.moveTo(x, y + 0.1 * u); g.lineTo(x, y - 1.6 * u); g.stroke();
  g.strokeStyle = '#c9d6ee'; g.lineWidth = 0.09 * u;
  g.beginPath(); g.moveTo(x, y + 0.1 * u); g.lineTo(x, y - 1.6 * u); g.stroke();
  g.strokeStyle = '#8ea3c8'; g.lineWidth = 0.04 * u;
  g.beginPath();
  for (let i = 0; i < 5; i++) { const yy = y - 0.1 * u - i * 0.33 * u; g.moveTo(x - 0.22 * u, yy); g.lineTo(x + 0.22 * u, yy - 0.33 * u); g.moveTo(x + 0.22 * u, yy); g.lineTo(x - 0.22 * u, yy - 0.33 * u); }
  g.stroke();
  // parabole
  g.fillStyle = '#dbe8ff'; g.strokeStyle = '#0a1420'; g.lineWidth = 0.06 * u;
  g.beginPath(); g.ellipse(x + 0.2 * u, y - 1.05 * u, 0.5 * u, 0.28 * u, -0.5, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#3d6fd9';
  g.beginPath(); g.arc(x + 0.35 * u, y - 1.2 * u, 0.07 * u, 0, TAU); g.fill();
  // feu et ondes
  const on = Math.sin(t * 4) > 0;
  g.fillStyle = on ? '#ff4a3c' : '#6a2a2a';
  g.beginPath(); g.arc(x, y - 1.68 * u, 0.12 * u, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(95,176,255,0.55)'; g.lineWidth = 0.05 * u;
  for (let i = 0; i < 2; i++) {
    const p = (t * 0.7 + i * 0.5) % 1;
    g.globalAlpha = (1 - p) * 0.8;
    g.beginPath(); g.arc(x, y - 1.68 * u, (0.3 + p * 1.1) * u, -2.4, -0.7); g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = '#eaf6ff';
  for (let i = 0; i < Math.min(level, 6); i++) g.fillRect(x - a + (0.12 + i * 0.22) * u, y + 0.62 * u, 0.13 * u, 0.1 * u);
}

/** Icône d'un site (codex, panneaux) : même dessin que sur la carte, centré en (x, y), u pixels par tuile. */
export function drawSiteIcon(g: Ctx, kind: SiteKind, x: number, y: number, u: number): void {
  if (kind === 'relique') drawRelique(g, x, y, u, 0.4, false);
  else if (kind === 'couvain') drawCouvain(g, x, y, u, 0.4, false);
  else if (kind === 'cocon') drawCocon(g, x, y, u, 0.4, false, 0.3);
  else if (kind === 'fossile') drawFossile(g, x, y, u, 0.4, false);
  else drawAntenne(g, x, y, u, 2, 0.1);
}

/** Barre de capture au pied du marqueur (largeur en tuiles). */
function captureBar(g: Ctx, x: number, y: number, w: number, f: number, col: string, k: number): void {
  const hgt = 0.2 * k;
  g.fillStyle = 'rgba(8,4,8,0.85)';
  g.fillRect(x - w / 2 - 0.04 * k, y - 0.04 * k, w + 0.08 * k, hgt + 0.08 * k);
  g.fillStyle = col;
  g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), hgt);
}

/**
 * Dessine tous les sites visibles. `zoom` : pixels par tuile ; au loin les marqueurs grossissent
 * pour rester lisibles. L'antenne est dessinée avec les avant-postes (voir drawAntenne).
 */
export function drawSites(g: Ctx, state: GameState, x0: number, y0: number, x1: number, y1: number, t: number, zoom: number, low: boolean): void {
  const list = state.sites;
  if (list === undefined || list.length === 0) return;
  const k = Math.max(1.3, 15 / zoom);
  for (const s of list) {
    if (s.kind === 'antenne') continue;
    if (s.x < x0 - 4 * k || s.x > x1 + 4 * k || s.y < y0 - 4 * k || s.y > y1 + 4 * k) continue;
    const x = s.x + 0.5, y = s.y + 0.5;
    const frac = siteProgress(s) / 100;
    if (!low && !s.done) {
      // anneau de lueur discret pour repérer le site de loin
      g.strokeStyle = SITE_COLORS[s.kind]; g.globalAlpha = 0.35 + Math.sin(t * 2.4 + s.id) * 0.15; g.lineWidth = 0.07 * k;
      g.beginPath(); g.arc(x, y, 1.9 * k, 0, TAU); g.stroke(); g.globalAlpha = 1;
    }
    if (s.kind === 'relique') drawRelique(g, x, y, k, t, s.done);
    else if (s.kind === 'couvain') drawCouvain(g, x, y, k, t, s.done);
    else if (s.kind === 'fossile') drawFossile(g, x, y, k, t, s.done);
    else drawCocon(g, x, y, k, t, s.done, frac);
    if (!s.done && frac > 0) {
      // arc de progression autour du site et barre sous le marqueur
      g.strokeStyle = SITE_COLORS[s.kind]; g.lineWidth = 0.12 * k; g.lineCap = 'round';
      g.beginPath(); g.arc(x, y, 1.9 * k, -Math.PI / 2, -Math.PI / 2 + TAU * frac); g.stroke(); g.lineCap = 'butt';
      captureBar(g, x, y + 1.35 * k + (s.kind === 'cocon' ? 0.3 * k : 0), 2.2 * k, frac, SITE_COLORS[s.kind], k);
    }
  }
}

// ------------------------------------------------------------------ repère de bord d'écran
export interface EdgeRect { l: number; t: number; r: number; b: number }

/**
 * Petite flèche au bord de l'écran vers le site non capturé le plus proche, quand il est hors de vue.
 * `taken` : positions écran déjà occupées par d'autres repères (la flèche glisse pour les éviter).
 * Renvoie la position posée (pour le clic éventuel) ou null.
 */
export function drawSiteArrow(
  g: Ctx, state: GameState, cam: { x: number; y: number; sx(x: number): number; sy(y: number): number }, f: EdgeRect,
  taken: { sx: number; sy: number }[], hidden: boolean, fossile = false,
): { sx: number; sy: number; wx: number; wy: number } | null {
  if (hidden || state.gameOver) return null;
  const s = nearestOpenSite(state, cam.x, cam.y, fossile);
  if (s === null) return null;
  const wx = s.x + 0.5, wy = s.y + 0.5;
  const px = cam.sx(wx), py = cam.sy(wy);
  if (px >= f.l - 6 && px <= f.r + 6 && py >= f.t - 6 && py <= f.b + 6) return null;
  const cx = (f.l + f.r) / 2, cy = (f.t + f.b) / 2;
  let dx = px - cx, dy = py - cy;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  let kk = Infinity;
  if (dx > 1e-6) kk = Math.min(kk, (f.r - 6 - cx) / dx); else if (dx < -1e-6) kk = Math.min(kk, (f.l + 6 - cx) / dx);
  if (dy > 1e-6) kk = Math.min(kk, (f.b - 6 - cy) / dy); else if (dy < -1e-6) kk = Math.min(kk, (f.t + 6 - cy) / dy);
  if (!isFinite(kk)) return null;
  let ex = cx + dx * kk, ey = cy + dy * kk;
  // glisse le long du bord si un autre repère occupe la place
  const vertical = Math.abs(ex - f.l - 6) < 1 || Math.abs(ex - f.r + 6) < 1;
  for (let tries = 1; tries <= 8; tries++) {
    let clash = false;
    for (const q of taken) if (Math.hypot(ex - q.sx, ey - q.sy) < 46) { clash = true; break; }
    if (!clash) break;
    const sh = (tries % 2 ? 1 : -1) * 46 * Math.ceil(tries / 2);
    if (vertical) ey = Math.max(f.t + 6, Math.min(f.b - 6, ey + sh)); else ex = Math.max(f.l + 6, Math.min(f.r - 6, ex + sh));
  }
  const col = SITE_COLORS[s.kind];
  const ang = Math.atan2(dy, dx);
  g.save();
  g.translate(ex, ey);
  g.globalAlpha = 0.85;
  g.fillStyle = 'rgba(10,20,32,0.8)'; g.strokeStyle = col; g.lineWidth = 1.5;
  g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); g.stroke();
  g.rotate(ang);
  g.fillStyle = col;
  g.beginPath(); g.moveTo(5.5, 0); g.lineTo(-2.5, 4); g.lineTo(-0.5, 0); g.lineTo(-2.5, -4); g.closePath(); g.fill();
  g.restore();
  g.globalAlpha = 1;
  return { sx: ex, sy: ey, wx, wy };
}

// ------------------------------------------------------------------ mini-carte
/**
 * Points des sites sur la mini-carte, à dessiner juste après Minimap.draw (même canvas).
 * `radius` : demi-largeur couverte en tuiles ; `size` : taille CSS de la mini-carte ; le canvas fait 2 x size.
 */
export function drawMinimapSites(canvas: HTMLCanvasElement, state: GameState, radius: number, size: number): void {
  const list = state.sites;
  if (list === undefined || list.length === 0) return;
  const g = canvas.getContext('2d');
  if (g === null) return;
  const k = canvas.width / size;
  const sc = (size / (radius * 2)) * k;
  const mid = (size / 2) * k;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineJoin = 'round';
  for (const s of list) {
    const px = mid + (s.x - state.brain.x) * sc, py = mid + (s.y - state.brain.y) * sc;
    if (px < 6 || py < 6 || px > canvas.width - 6 || py > canvas.height - 6) continue;
    const r = 3 * k;
    g.fillStyle = s.done ? 'rgba(160,160,170,0.8)' : SITE_COLORS[s.kind];
    g.strokeStyle = '#0a0a10'; g.lineWidth = 1.6;
    g.beginPath();
    if (s.kind === 'relique') { g.moveTo(px, py - r * 1.3); g.lineTo(px + r, py); g.lineTo(px, py + r * 1.3); g.lineTo(px - r, py); }
    else if (s.kind === 'antenne') { g.rect(px - r, py - r, r * 2, r * 2); }
    else if (s.kind === 'fossile') { g.moveTo(px, py - r * 1.3); g.lineTo(px + r * 1.2, py + r * 0.9); g.lineTo(px - r * 1.2, py + r * 0.9); }
    else g.arc(px, py, r, 0, TAU);
    g.closePath(); g.stroke(); g.fill();
    if (s.kind === 'cocon' && !s.done) { g.fillStyle = '#0a0a10'; g.beginPath(); g.arc(px, py, r * 0.4, 0, TAU); g.fill(); }
  }
  g.restore();
}
