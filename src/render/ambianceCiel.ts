/**
 * Ambiance du ciel et de l'air : aurores boréales, étoiles et étoiles filantes, brouillard d'aube,
 * arc-en-ciel, rayons de soleil, pollen et lucioles. Un calque HTML (canvas à demi résolution) posé
 * au-dessus des voiles de nuit et de l'éclairage, pour que ces lumières ne soient pas assombries.
 *
 * Coût : tout est dessiné avec des lutins pré-rendus (dégradés), aucune allocation par image, calque
 * éteint (display none) quand aucun effet n'est visible. La logique (fenêtres, niveaux, styles) est
 * dans ambianceCielMath.ts. Rien n'est écrit dans la simulation ; le hasard vient d'un hachage.
 */
import { METEO, METEO_WARN, biomeOf } from '../content/content';
import { getPref } from '../ui/confort';
import { nodeAt, terrainAt } from '../sim/world';
import { NodeKind } from '../sim/types';
import type { GameState } from '../sim/types';
import type { Camera } from './camera';
import { avecEclipse, forceMeteo, teinteCycle } from './cielMath';
import { forceEclipse } from '../sim/eclipse';
import type { TeinteCycle } from './cielMath';
import { normMode } from './couleurs';
import { styleCourant } from './style';
import type { Style } from './style';
import {
  ETOILES_MAX, LUCIOLES_MAX, POLLEN_MAX, etatAmbianceCiel, etoileFilante, formeStyle, hash01, nouvelEtatCiel,
  phaseJour, reglagesAmbianceCiel,
} from './ambianceCielMath';
import type { EtatCiel, EntreeCiel, Filante, ReglagesCiel } from './ambianceCielMath';
import { couvertMeteo } from './ambianceCielMath';
import { etatBiome, nouvelEtatBiome } from './ambianceBiomeMath';
import type { EntreeBiome } from './ambianceBiomeMath';
import { AmbianceBiome } from './ambianceBiomeDessin';
import type { PointsBiome } from './ambianceBiomeDessin';

/** Échelle du calque (part des pixels CSS) : tout est doux, la demi-résolution suffit. */
const ECHELLE = 0.5;
const TAU = Math.PI * 2;
/** Capacités des points d'ancrage (eau, forêt) repérés autour de la vue. */
const SPOTS_MAX = 20;
const EAU_MAX = 12;
/** Points de roche (crêtes du massif) */
const ROCHE_MAX = 10;
const ROCHE = 1;
/** Pas de la grille d'échantillonnage des tuiles et période de relevé, secondes. */
const RELEVE_S = 1.5;

type Lutins = {
  bande: HTMLCanvasElement[]; brume: HTMLCanvasElement; rayon: HTMLCanvasElement; arc: HTMLCanvasElement;
  halo: HTMLCanvasElement; haloP: HTMLCanvasElement; haloE: HTMLCanvasElement; filante: HTMLCanvasElement;
};

function creer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? [c, g] : null;
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

/** Couleurs par style : bandes d'aurore (deux rideaux), brume, rayons, lucioles, pollen, étoiles. */
const COUL: Record<Style, { a1: string; a2: string; brume: string; rayon: string; luciole: string; pollen: string; etoile: string }> = {
  classique: { a1: '#5dffa8', a2: '#a56cff', brume: '#e4edf2', rayon: '#ffe2a8', luciole: '#d6ff7a', pollen: '#ffd96a', etoile: '#f4f7ff' },
  neon: { a1: '#18ffd6', a2: '#ff3ad2', brume: '#8a9cff', rayon: '#ff9be0', luciole: '#42ffd8', pollen: '#ffe14a', etoile: '#bff6ff' },
  encre: { a1: '#f1e5c4', a2: '#d8c89c', brume: '#a8986c', rayon: '#4a3b2c', luciole: '#3a2c1e', pollen: '#4a3b2c', etoile: '#f1e5c4' },
};

function fabriquer(style: Style): Lutins | null {
  const c = COUL[style];
  const bande: HTMLCanvasElement[] = [];
  // rideau d'aurore : une colonne de dégradé vertical (clair au bord bas, qui s'éteint vers le haut)
  for (const col of [c.a1, c.a2]) {
    const r = creer(8, 128);
    if (!r) return null;
    const [cv, g] = r;
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, rgba(col, 0));
    gr.addColorStop(0.55, rgba(col, 0.28));
    gr.addColorStop(0.9, rgba(col, 0.85));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
    // bords horizontaux doux : le rideau se fond avec ses voisins
    g.globalCompositeOperation = 'destination-in';
    const gh = g.createLinearGradient(0, 0, 8, 0);
    gh.addColorStop(0, 'rgba(0,0,0,0.35)'); gh.addColorStop(0.5, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gh; g.fillRect(0, 0, 8, 128);
    bande.push(cv);
  }
  // nappe de brouillard : ellipse molle
  let r = creer(256, 96);
  if (!r) return null;
  const brume = r[0];
  {
    const g = r[1];
    g.translate(128, 48); g.scale(1, 0.375);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 128);
    gr.addColorStop(0, rgba(c.brume, 0.95)); gr.addColorStop(0.5, rgba(c.brume, 0.5)); gr.addColorStop(1, rgba(c.brume, 0));
    g.fillStyle = gr; g.fillRect(-128, -128, 256, 256);
  }
  // rayon : faisceau étroit, doux sur les côtés et au bout
  r = creer(48, 256);
  if (!r) return null;
  const rayon = r[0];
  {
    const g = r[1];
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, rgba(c.rayon, 0.9)); gr.addColorStop(0.6, rgba(c.rayon, 0.35)); gr.addColorStop(1, rgba(c.rayon, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 48, 256);
    g.globalCompositeOperation = 'destination-in';
    const gh = g.createLinearGradient(0, 0, 48, 0);
    gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.5, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gh; g.fillRect(0, 0, 48, 256);
  }
  // arc-en-ciel : demi-cercle de sept bandes (Encre : trois traits d'encre)
  r = creer(400, 210);
  if (!r) return null;
  const arc = r[0];
  {
    const g = r[1];
    if (style === 'encre') {
      g.strokeStyle = '#4a3b2c'; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        g.lineWidth = i === 1 ? 2.4 : 1.4; g.globalAlpha = 0.9;
        g.beginPath(); g.arc(200, 206, 190 - i * 16, Math.PI, TAU); g.stroke();
      }
    } else {
      const bandes = ['#ff4a4a', '#ff9a3c', '#ffe35a', '#5cdc6a', '#4ab8ff', '#4a5cff', '#a05cff'];
      const rayonMax = 196, ep = 9;
      for (let i = 0; i < bandes.length; i++) {
        g.strokeStyle = bandes[i];
        g.lineWidth = ep + 1;
        g.beginPath(); g.arc(200, 206, rayonMax - i * ep, Math.PI, TAU); g.stroke();
      }
      // bords flous : fondu vers l'intérieur et l'extérieur
      g.globalCompositeOperation = 'destination-in';
      const gr = g.createRadialGradient(200, 206, 120, 200, 206, 200);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.7, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 400, 210);
    }
  }
  // halos ronds : étoiles (blanc), lucioles, pollen
  const halos: HTMLCanvasElement[] = [];
  for (const col of [style === 'encre' ? '#3a2c1e' : c.luciole, style === 'encre' ? '#4a3b2c' : c.pollen, '#ffffff']) {
    const rh = creer(32, 32);
    if (!rh) return null;
    const gr = rh[1].createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.25, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0));
    rh[1].fillStyle = gr; rh[1].fillRect(0, 0, 32, 32);
    halos.push(rh[0]);
  }
  const halo = halos[0], haloP = halos[1], haloE = halos[2];
  let r2: [HTMLCanvasElement, CanvasRenderingContext2D] | null;
  // traînée d'étoile filante : tête à droite
  r2 = creer(128, 8);
  if (!r2) return null;
  const filante = r2[0];
  {
    const g = r2[1];
    const gr = g.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr; g.fillRect(0, 3, 128, 2);
  }
  return { bande, brume, rayon, arc, halo, haloP, haloE, filante };
}

export class AmbianceCiel {
  /** calque affiché (inséré dans la page par app.ts) */
  readonly canvas: HTMLCanvasElement | null;
  private g: CanvasRenderingContext2D | null;
  private affiche = false;
  private cw = 0;
  private ch = 0;
  reglages: ReglagesCiel = reglagesAmbianceCiel(0, false, false);
  /** préférence « Jour et nuit » */
  jourNuit = true;
  private reduced = false;
  private lutins = new Map<Style, Lutins>();
  private etat: EtatCiel = nouvelEtatCiel();
  private entree: EntreeCiel = { biome: '', planet: 1, tick: 0, nuit: 0, phase: null, meteo: undefined, meteoForce: 0, fin: 0, contraste: false };
  /** ambiances propres à un biome (cendres, banquise, marais, steppe, massif, jungle) : voir ambianceBiomeDessin.ts */
  private biome = new AmbianceBiome();
  private etatB = nouvelEtatBiome();
  private entreeB: EntreeBiome = { biome: '', nuit: 0, couvert: 0, meteo: undefined, meteoForce: 0, contraste: false };
  private fil: Filante = { actif: false, age: 0, x: 0, y: 0, angle: 0 };
  // étoiles, pollen, lucioles : graines tirées une fois
  private ex = new Float32Array(ETOILES_MAX);
  private ey = new Float32Array(ETOILES_MAX);
  private ep = new Float32Array(ETOILES_MAX);
  private et = new Float32Array(ETOILES_MAX);
  private px = new Float32Array(POLLEN_MAX);
  private py = new Float32Array(POLLEN_MAX);
  private pp = new Float32Array(POLLEN_MAX);
  private pv = new Float32Array(POLLEN_MAX);
  private lp = new Float32Array(LUCIOLES_MAX);
  private lv = new Float32Array(LUCIOLES_MAX);
  private lo = new Float32Array(LUCIOLES_MAX * 2);
  // points d'ancrage relevés autour de la vue (coordonnées monde)
  private sx = new Float32Array(SPOTS_MAX);
  private sy = new Float32Array(SPOTS_MAX);
  private nSpots = 0;
  private ax = new Float32Array(EAU_MAX);
  private ay = new Float32Array(EAU_MAX);
  private nEau = 0;
  private eauPart = 0;
  private rx = new Float32Array(ROCHE_MAX);
  private ry = new Float32Array(ROCHE_MAX);
  private nRoche = 0;
  private pointsEau: PointsBiome = { x: this.ax, y: this.ay, n: 0, fx: this.sx, fy: this.sy, fn: 0, rx: this.rx, ry: this.ry, rn: 0 };
  private releveT = -99;
  private releveX = 0;
  private releveY = 0;
  private releveZ = 0;

  constructor() {
    const r = creer(2, 2);
    this.canvas = r ? r[0] : null;
    this.g = r ? r[1] : null;
    try { this.reduced = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { this.reduced = false; }
    for (let i = 0; i < ETOILES_MAX; i++) {
      this.ex[i] = hash01(i * 4 + 1); this.ey[i] = hash01(i * 4 + 2); this.ep[i] = hash01(i * 4 + 3) * TAU; this.et[i] = 0.3 + 0.7 * hash01(i * 4 + 4);
    }
    for (let i = 0; i < POLLEN_MAX; i++) {
      this.px[i] = hash01(i * 4 + 501); this.py[i] = hash01(i * 4 + 502); this.pp[i] = hash01(i * 4 + 503) * TAU; this.pv[i] = 0.5 + hash01(i * 4 + 504);
    }
    for (let i = 0; i < LUCIOLES_MAX; i++) {
      this.lp[i] = hash01(i * 6 + 901) * TAU; this.lv[i] = 0.6 + 0.8 * hash01(i * 6 + 902);
      this.lo[i * 2] = hash01(i * 6 + 903) - 0.5; this.lo[i * 2 + 1] = hash01(i * 6 + 904) - 0.5;
    }
  }

  /** Règle le niveau (qualité) et les effets réduits ; appelé au redimensionnement. */
  regler(niveau: 0 | 1 | 2, calm: boolean): void {
    this.reglages = reglagesAmbianceCiel(niveau, calm, this.reduced);
  }

  /** Éteint le calque ; sans effet s'il l'est déjà. */
  eteindre(): void {
    if (!this.affiche || !this.canvas) return;
    this.affiche = false;
    this.canvas.style.display = 'none';
  }

  private lutinsDe(s: Style): Lutins | null {
    let l = this.lutins.get(s);
    if (l) return l;
    l = fabriquer(s) ?? undefined;
    if (l) this.lutins.set(s, l);
    return l ?? null;
  }

  /**
   * Relève, autour de la vue, les tuiles d'eau et de forêt (quelques dizaines de points au plus) : lucioles et
   * nappes de brouillard s'y accrochent. Tous les 1,5 s ou quand la vue a bougé ; une grille de 20 colonnes au plus.
   */
  private releve(state: GameState, cam: Camera, time: number, veutForet: boolean, veutRoche: boolean): void {
    const bouge = Math.abs(cam.x - this.releveX) + Math.abs(cam.y - this.releveY) > 3 || cam.zoom !== this.releveZ;
    if (!bouge && time - this.releveT < RELEVE_S && time >= this.releveT) return;
    this.releveT = time; this.releveX = cam.x; this.releveY = cam.y; this.releveZ = cam.zoom;
    const x0 = cam.wx(0) - 2, x1 = cam.wx(cam.w) + 2, y0 = cam.wy(0) - 2, y1 = cam.wy(cam.h) + 2;
    const pas = Math.max(3, Math.ceil((x1 - x0) / 20));
    let nS = 0, nE = 0, nR = 0, vus = 0, eaux = 0, total = 0, roches = 0;
    for (let y = Math.floor(y0); y < y1; y += pas) {
      for (let x = Math.floor(x0); x < x1; x += pas) {
        total++;
        const terr = terrainAt(state, x, y);
        const eau = terr === 2;
        if (veutRoche && terr === ROCHE) {
          roches++;
          if (nR < ROCHE_MAX) { this.rx[nR] = x + 0.5; this.ry[nR] = y + 0.5; nR++; } else {
            const j = Math.floor(hash01(roches * 7 + 31) * roches);
            if (j < ROCHE_MAX) { this.rx[j] = x + 0.5; this.ry[j] = y + 0.5; }
          }
          continue;
        }
        let arbre = false;
        if (!eau && veutForet) { const n = nodeAt(state, x, y); arbre = n !== null && n.kind === NodeKind.Arbre; }
        if (!eau && !arbre) continue;
        vus++;
        if (eau) eaux++;
        // réservoir déterministe : quand c'est plein, une place est remplacée selon le hachage du rang
        if (nS < SPOTS_MAX) { this.sx[nS] = x + 0.5; this.sy[nS] = y + 0.5; nS++; } else {
          const j = Math.floor(hash01(vus * 3 + 11) * vus);
          if (j < SPOTS_MAX) { this.sx[j] = x + 0.5; this.sy[j] = y + 0.5; }
        }
        if (eau) {
          if (nE < EAU_MAX) { this.ax[nE] = x + 0.5; this.ay[nE] = y + 0.5; nE++; } else {
            const j = Math.floor(hash01(eaux * 5 + 23) * eaux);
            if (j < EAU_MAX) { this.ax[j] = x + 0.5; this.ay[j] = y + 0.5; }
          }
        }
      }
    }
    this.nSpots = nS; this.nEau = nE; this.nRoche = nR;
    this.eauPart = total > 0 ? eaux / total : 0;
  }

  /** Dessine l'ambiance. `time` en secondes, `forceCycle` : heure imposée (mode photo) ou null. */
  dessiner(cam: Camera, time: number, state: GameState, forceCycle: TeinteCycle | null): void {
    const g = this.g, cv = this.canvas;
    const r = this.reglages;
    if (!g || !cv || r.niveau === 0) { this.eteindre(); return; }
    const wt = state.weather;
    const kind = wt !== undefined ? wt.kind : undefined;
    const m = kind !== undefined && wt !== undefined ? forceMeteo(state.tick, wt, METEO[kind].duree, METEO_WARN) : null;
    const ombre = forceEclipse(state).ombre;
    const cyc = avecEclipse(forceCycle ?? (this.jourNuit ? teinteCycle(state.tick) : null), ombre);
    const biome = biomeOf(state.planet || 1).id;
    const e = this.entree;
    e.biome = biome; e.planet = state.planet || 1; e.tick = state.tick;
    e.nuit = cyc !== null ? cyc.nuit : 0;
    e.phase = forceCycle === null && cyc !== null && !(ombre > 0) ? phaseJour(state.tick) : null; // éclipse : plus de rayons de soleil
    // heure forcée au crépuscule (mode photo) : rayons de soleil, pas de brouillard
    e.meteo = kind; e.meteoForce = m !== null ? m.force : 0; e.fin = wt !== undefined ? wt.until : 0;
    e.contraste = normMode(getPref('couleurs')) === 'contraste';
    const style = styleCourant();
    const fs = formeStyle(style);
    const s = etatAmbianceCiel(r, fs, e, this.etat);
    if (forceCycle !== null && forceCycle.chaud > 0.9 && forceCycle.nuit > 0.2 && forceCycle.nuit < 0.8 && r.rayons) s.rayons = 0.9, s.actif = true;
    const eb = this.entreeB;
    eb.biome = biome; eb.nuit = e.nuit; eb.couvert = couvertMeteo(kind, e.meteoForce); eb.meteo = kind; eb.meteoForce = e.meteoForce; eb.contraste = e.contraste;
    const sb = etatBiome(eb, r.niveau === 2 ? 1 : 0.5, this.etatB);
    if (!s.actif && !sb.actif) { this.eteindre(); return; }
    const L = this.lutinsDe(style);
    if (L === null) { this.eteindre(); return; }
    const w = cam.w, h = cam.h;
    const pw = Math.max(2, Math.round(w * ECHELLE)), ph = Math.max(2, Math.round(h * ECHELLE));
    if (!this.affiche) { this.affiche = true; cv.style.display = ''; }
    if (pw !== this.cw || ph !== this.ch) { this.cw = pw; this.ch = ph; cv.width = pw; cv.height = ph; }
    const k = pw / w;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    // temps d'animation : figé en Effets réduits (aurores immobiles)
    const t = r.fige ? 3.7 : time;
    const veutForet = s.lucioles > 0.01 || sb.champis > 0.01 || sb.luciolesPlus > 0.01;
    const veutRoche = sb.brumeCrete > 0.01;
    const veutRelever = (s.brume > 0.01 && r.brouillard === 2) || veutForet || sb.brumeMarais > 0.01 || veutRoche;
    if (veutRelever) this.releve(state, cam, time, veutForet, veutRoche);
    if (sb.actif) { this.pointsEau.n = this.nEau; this.pointsEau.fn = this.nSpots; this.pointsEau.rn = this.nRoche; this.biome.dessiner(g, cam, w, h, t, style, sb, r.fige, this.pointsEau); }
    if (s.etoiles > 0.01) this.etoiles(g, L, w, h, cam, t, s.etoiles, style, r.fige, r.etoiles);
    if (s.aurore > 0.01) this.aurore(g, L, w, h, cam, t, s.aurore * fs.vif, fs.trait);
    if (s.filante) { const f = etoileFilante(time, this.fil); if (f.actif) this.filante(g, L, w, h, f, s.etoiles); }
    if (s.arc > 0.01) this.arcEnCiel(g, L, w, h, cam, s.arc, style);
    if (s.rayons > 0.01) this.rayons(g, L, w, h, t, s.rayons, fs.trait);
    if (s.brume > 0.01) this.brume(g, L, w, h, cam, t, s.brume, r.brouillard, r.fige);
    if (s.pollen > 0.01) this.pollen(g, L, w, h, cam, t, s.pollen, style, r.pollen);
    if (s.lucioles > 0.01) this.lucioles(g, L, w, h, cam, t, s.lucioles * fs.vif, fs.trait, r.lucioles);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** Étoiles : en haut de l'écran, en fondu vers le bas ; elles scintillent (sauf Effets réduits). */
  private etoiles(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, cam: Camera, t: number, f: number, style: Style, fige: boolean, n: number): void {
    const dx = -cam.x * 0.5;
    g.fillStyle = COUL[style].etoile;
    for (let i = 0; i < n; i++) {
      const y = this.ey[i] * 0.62;
      const fond = 1 - y / 0.62;
      const sc = fige ? 0.8 : 0.55 + 0.45 * Math.sin(t * (1.1 + this.et[i] * 1.6) + this.ep[i]);
      const a = f * fond * this.et[i] * sc;
      if (a < 0.03) continue;
      let x = (this.ex[i] * w + dx) % w; if (x < 0) x += w;
      const yy = y * h;
      g.globalAlpha = a;
      const gros = this.et[i] > 0.82;
      if (style === 'encre') { g.fillRect(x - 3, yy - 0.5, 6, 1); g.fillRect(x - 0.5, yy - 3, 1, 6); } else {
        g.fillRect(x - 0.6, yy - 0.6, gros ? 2.2 : 1.4, gros ? 2.2 : 1.4);
        if (gros) { g.globalAlpha = a * 0.45; g.drawImage(L.haloE, x - 6, yy - 6, 12, 12); }
      }
    }
  }

  /** Aurore : deux rideaux de colonnes de dégradé qui ondulent lentement, accrochés au monde en parallaxe légère. */
  private aurore(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, cam: Camera, t: number, f: number, trait: boolean): void {
    const off = -cam.x * 2.2;
    const oy = h * 0.04 * Math.tanh(cam.y / 40);
    const pas = trait ? 6 : 10;
    const larg = trait ? 1.4 : pas * 1.6;
    const n = Math.ceil(w / pas) + 2;
    for (let c = 0; c < 2; c++) {
      const sp = L.bande[c];
      const y0 = h * (0.12 + c * 0.06) + oy;
      const ph = c * 2.1;
      for (let i = 0; i < n; i++) {
        const x = i * pas - pas;
        const u = x + off;
        const haut = y0 + 16 * Math.sin(u * 0.016 + t * 0.21 + ph) + 9 * Math.sin(u * 0.041 - t * 0.33 + ph);
        const lon = h * 0.3 * (0.62 + 0.38 * Math.sin(u * 0.011 + t * 0.15 + ph * 1.7)) * (0.75 + 0.25 * Math.sin(u * 0.05 + t * 0.4));
        let a = (0.5 + 0.34 * Math.sin(u * 0.022 - t * 0.27 + ph)) * f * (c === 0 ? 1 : 0.8);
        if (a < 0.02) continue;
        if (trait) a *= 1.1;
        g.globalAlpha = a > 1 ? 1 : a;
        g.drawImage(sp, x - larg / 2, haut, larg, lon);
      }
    }
  }

  /** Étoile filante : une traînée qui file en diagonale (Haute, jamais en Effets réduits). */
  private filante(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, f: Filante, force: number): void {
    const k = ECHELLE;
    const e = f.age;
    const dist = 280 * e;
    const ca = Math.cos(f.angle), sa = Math.sin(f.angle);
    const x = f.x * w + ca * dist, y = f.y * h + sa * dist;
    g.globalAlpha = Math.sin(e * Math.PI) * force;
    g.setTransform(ca * k, sa * k, -sa * k, ca * k, x * k, y * k);
    g.drawImage(L.filante, -110, -4, 110, 8);
    g.setTransform(k, 0, 0, k, 0, 0);
  }

  /** Arc-en-ciel : lutin pré-rendu, accroché au monde en parallaxe légère, qui se fane. */
  private arcEnCiel(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, cam: Camera, f: number, style: Style): void {
    const dw = Math.max(w * 1.15, 300), dh = dw * (210 / 400);
    const x = w * 0.5 - dw / 2 - cam.x * 0.6 + w * 0.06;
    const y = h * 0.52 - dh * 0.95 + h * 0.03 * Math.tanh(cam.y / 40);
    g.globalAlpha = Math.min(1, f) * (style === 'neon' ? 0.62 : style === 'encre' ? 0.55 : 0.42);
    if (style === 'neon') g.globalCompositeOperation = 'lighter';
    g.drawImage(L.arc, x, y, dw, dh);
    g.globalCompositeOperation = 'source-over';
  }

  /** Rayons de soleil : quelques faisceaux diagonaux très doux (Encre : traits parallèles). */
  private rayons(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, t: number, f: number, trait: boolean): void {
    const k = ECHELLE;
    const ang = -0.42;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = w * (0.02 + i * 0.27) + 14 * Math.sin(t * 0.07 + i * 1.3);
      const bw = (60 + 40 * hash01(i + 40)) * (w / 400 + 0.5);
      const a = f * (0.5 + 0.5 * Math.sin(t * 0.22 + i * 2.1)) * (trait ? 0.8 : 0.42);
      if (a < 0.01) continue;
      g.globalAlpha = a;
      g.setTransform(ca * k, sa * k, -sa * k, ca * k, x * k, -20 * k);
      if (trait) {
        // quelques traits d'encre parallèles
        g.fillStyle = '#4a3b2c';
        g.fillRect(-bw * 0.5, 0, 1.8, h * 1.5); g.fillRect(-bw * 0.15, 0, 1.8, h * 1.2); g.fillRect(bw * 0.25, 0, 1.8, h * 1.35);
      } else g.drawImage(L.rayon, -bw / 2, 0, bw, h * 1.55);
    }
    g.setTransform(k, 0, 0, k, 0, 0);
  }

  /** Brouillard : nappes basses qui dérivent ; plus denses sur l'eau (niveau complet). */
  private brume(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, cam: Camera, t: number, f: number, niveau: number, fige: boolean): void {
    const dx = -cam.x * cam.zoom * 0.35;
    const n = niveau === 2 ? 7 : 5;
    const dense = 1 + (niveau === 2 ? Math.min(1, this.eauPart * 5) * 0.5 : 0);
    for (let i = 0; i < n; i++) {
      const lw = w * (0.8 + 0.7 * hash01(i + 70));
      const lh = lw * 0.38;
      const v = 6 + 10 * hash01(i + 80);
      let x = ((hash01(i + 90) * (w + lw) + (fige ? 0 : t * v) + dx) % (w + lw));
      if (x < 0) x += w + lw;
      x -= lw;
      const y = h * (0.5 + 0.42 * hash01(i + 100)) + (fige ? 0 : 6 * Math.sin(t * 0.2 + i));
      g.globalAlpha = Math.min(0.85, f * 0.34 * dense);
      g.drawImage(L.brume, x, y - lh / 2, lw, lh);
    }
    if (niveau === 2) {
      // nappes accrochées à l'eau visible : elles suivent la carte
      for (let i = 0; i < this.nEau; i++) {
        const sx = cam.sx(this.ax[i]) + (fige ? 0 : 8 * Math.sin(t * 0.25 + i * 1.9)), sy = cam.sy(this.ay[i]) + 0.3 * cam.zoom;
        const lw = Math.max(110, cam.zoom * 7), lh = lw * 0.4;
        if (sx < -lw || sx > w + lw || sy < -lh || sy > h + lh) continue;
        g.globalAlpha = Math.min(0.8, f * 0.3);
        g.drawImage(L.brume, sx - lw / 2, sy - lh / 2, lw, lh);
      }
    }
  }

  /** Pollen doré : grains qui flottent, poussés par une brise ; ils suivent la carte. */
  private pollen(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, cam: Camera, t: number, f: number, style: Style, n: number): void {
    const dx = -cam.x * cam.zoom * 1.1, dy = -cam.y * cam.zoom * 1.1;
    const encre = style === 'encre';
    g.fillStyle = COUL[style].pollen;
    for (let i = 0; i < n; i++) {
      const v = this.pv[i];
      let x = (this.px[i] * w + t * 9 * v + 14 * Math.sin(t * 0.5 * v + this.pp[i]) + dx) % w; if (x < 0) x += w;
      let y = (this.py[i] * h - t * 3 * v + 10 * Math.sin(t * 0.37 + this.pp[i] * 2) + dy) % h; if (y < 0) y += h;
      const a = f * (0.35 + 0.35 * Math.sin(t * 0.9 * v + this.pp[i]));
      if (a < 0.03) continue;
      g.globalAlpha = a;
      if (encre) g.fillRect(x - 0.7, y - 0.7, 1.6, 1.6);
      else { g.drawImage(L.haloP, x - 6, y - 6, 12, 12); g.globalAlpha = Math.min(1, a * 1.8); g.fillRect(x - 0.8, y - 0.8, 1.8, 1.8); }
    }
  }

  /** Lucioles : jamais plus de 26, par grappes autour des points d'eau et de forêt ; pulsent et se balancent. */
  private lucioles(g: CanvasRenderingContext2D, L: Lutins, w: number, h: number, cam: Camera, t: number, f: number, trait: boolean, cap: number): void {
    if (this.nSpots === 0) return;
    const n = Math.min(cap, this.nSpots * 2);
    g.globalCompositeOperation = trait ? 'source-over' : 'lighter';
    g.fillStyle = COUL[trait ? 'encre' : styleCourant()].luciole;
    const R = Math.max(16, cam.zoom * 1.4);
    for (let i = 0; i < n; i++) {
      const j = i % this.nSpots;
      const v = this.lv[i], p = this.lp[i];
      const wx = this.sx[j] + this.lo[i * 2] * 2.6 + 0.9 * Math.sin(t * 0.35 * v + p) + 0.4 * Math.sin(t * 0.9 * v + p * 3);
      const wy = this.sy[j] + this.lo[i * 2 + 1] * 2.6 + 0.7 * Math.cos(t * 0.3 * v + p * 2);
      const x = cam.sx(wx), y = cam.sy(wy) - 0.3 * cam.zoom;
      if (x < -R || x > w + R || y < -R || y > h + R) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.25 * v + p * 5);
      const a = f * pulse * pulse * pulse;
      if (a < 0.04 && !trait) continue;
      g.globalAlpha = a > 1 ? 1 : a;
      if (trait) { g.globalAlpha = Math.min(1, f * (0.4 + 0.6 * pulse)); g.fillRect(x - 1.3, y - 1.3, 3, 3); g.fillRect(x - 3.5, y - 0.4, 7, 0.8); continue; }
      const s = 10 + 8 * pulse;
      g.drawImage(L.halo, x - s, y - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }
}
