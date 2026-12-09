/**
 * Portraits du Codex : un petit canvas par fiche, dessiné avec le vrai code de rendu du jeu (shapes.ts)
 * sur un décor adapté au milieu de l'unité. Suit le style (Classique, Néon, Encre), la teinte de la colonie
 * et le mode de couleurs, comme l'écran de jeu.
 *
 * Coût : un seul requestAnimationFrame pour tous les portraits visibles (IntersectionObserver). Hors de l'écran,
 * un portrait ne dessine rien et son canvas est rendu au navigateur (taille 0) ; Codex fermé, tout est donc libéré
 * et la boucle s'arrête. Effets réduits, qualité Basse et prefers-reduced-motion : image fixe.
 */
import { CREATURES, HUMANS, ORGANS } from '../content/content';
import type { CreatureId, HumanId, OrganId } from '../sim/types';
import { drawCreature, drawHuman, drawOrgan } from '../render/shapes';
import { cadenceVol, imageDePhase, marcheAnimee, niveauAnimation, tempsImage } from '../render/animations';
import { demiLutin } from '../render/humains';
import { surcoucheZeppelin } from '../render/zeppelinDessin';
import { portraitArche } from '../render/arche';
import { portraitVessie } from '../render/vessie';
import { dessinerFanal } from '../render/fanalDessin';
import { BOSS } from '../content/content';
import type { Human } from '../sim/types';
import { habillerLutin } from '../render/styleLutin';
import { couleurAmi, couleurEnnemi, normMode, paletteCouleurs } from '../render/couleurs';
import type { ModeCouleurs, PaletteCouleurs } from '../render/couleurs';
import { normStyle } from '../render/style';
import type { Style } from '../render/style';
import { getPref } from './confort';
import type { FicheBestiaire, Milieu } from './bestiaire';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Taille CSS d'un portrait de fiche et d'une vignette de grille. */
export const TAILLE_FICHE = { w: 120, h: 90 };
export const TAILLE_VIGNETTE = { w: 92, h: 70 };

/** Ce que le dessin lit : taille CSS, horloge, réglages d'apparence. */
export interface CtxPortrait {
  w: number; h: number;
  /** secondes (0 : image fixe) */
  t: number;
  /** vrai : tout est figé (Effets réduits, qualité Basse, prefers-reduced-motion) */
  fige: boolean;
  style: Style;
  mode: ModeCouleurs;
  pal: PaletteCouleurs;
  /** pixels réels par pixel CSS (dimensionne les planches d'humains habillés) */
  dpr: number;
}

// ------------------------------------------------------------------ cadrage

/** Pixels par tuile (pour 90 px de haut) des créatures dans leur portrait : les silhouettes très grandes sont réduites. */
const ECHELLE_CREATURE: Partial<Record<CreatureId, number>> = {
  kraken: 0.48, serpent: 0.115, tempete: 0.18, nueemere: 0.09, portenuee: 0.22, frelon: 1.0, irisee: 1.0, scarabee: 0.74, meduseceleste: 0.5, noctule: 1.12, libellule: 0.95, leviathan: 0.27, reine: 0.24,
  behemoth: 0.36, colosse: 0.45, broyeur: 0.6, bombe: 1.15, rampant: 0.95, veilleur: 0.9, moucheron: 0.7,
};
const ECHELLE_HUMAIN: Partial<Record<HumanId, number>> = {
  mecha: 0.12, rouleau: 0.24, moissonneuse: 0.22, phare: 0.2, pompe: 0.2, regie: 0.2, portique: 0.18, excavatrice: 0.19, gyrodyne: 0.14, croiseur: 0.11, zeppelin: 0.085, titan: 0.26, marcheur: 0.5, barge: 0.5,
  lancefilets: 0.64, artilleur: 0.66, chasseur: 0.66, lanceflammes: 0.8, brouilleur: 0.85, camion: 0.72, drone: 0.8, incinerateur: 0.85,
};
/** Envergure de l'Arche en vol, marges comprises (tuiles) : son portrait tient dans la largeur du cadre. */
const ENVERGURE_ARCHE = 17.5;

/** Pixels par tuile d'une fiche, avant l'ajustement à la hauteur du cadre. */
export function echelleFiche(f: FicheBestiaire): number {
  const BASE = 80;
  if (f.type === 'creature') return BASE * (ECHELLE_CREATURE[f.id as CreatureId] ?? 1.1);
  if (f.type === 'humain') return BASE * (ECHELLE_HUMAIN[f.id as HumanId] ?? 0.95);
  return BASE * 0.78;
}

// ------------------------------------------------------------------ décors

/** Hasard déterministe : même décor à chaque image. */
const alea = (i: number): number => { const v = Math.sin(i * 12.9898 + 4.1414) * 43758.5453; return v - Math.floor(v); };

const ENCRE_PAPIER = '#efe3c2';
const ENCRE_TRAIT = '#4a3b2c';

function degrade(g: Ctx, w: number, h: number, a: string, b: string): void {
  const d = g.createLinearGradient(0, 0, 0, h);
  d.addColorStop(0, a); d.addColorStop(1, b);
  g.fillStyle = d; g.fillRect(0, 0, w, h);
}

function hachures(g: Ctx, w: number, h: number, y0: number, pas: number): void {
  g.strokeStyle = ENCRE_TRAIT; g.globalAlpha = 0.28; g.lineWidth = 1;
  g.beginPath();
  for (let x = -h; x < w; x += pas) { g.moveTo(x, h); g.lineTo(x + (h - y0), y0); }
  g.stroke(); g.globalAlpha = 1;
}

/** Décor du milieu, dans le style courant. */
export function dessinerFond(g: Ctx, milieu: Milieu, c: Pick<CtxPortrait, 'w' | 'h' | 'style' | 't' | 'fige'>): void {
  const { w, h, style } = c;
  const mouv = c.fige ? 0 : c.t;
  if (milieu === 'herbe') {
    if (style === 'neon') {
      degrade(g, w, h, '#070b24', '#0c1440');
      g.strokeStyle = '#12e6ff'; g.globalAlpha = 0.16; g.lineWidth = 1;
      g.beginPath();
      for (let y = h * 0.35; y < h; y += 9 + (y - h * 0.35) * 0.12) { g.moveTo(0, y); g.lineTo(w, y); }
      for (let x = -w; x < w * 2; x += 14) { g.moveTo(w / 2 + (x - w / 2) * 0.25, h * 0.35); g.lineTo(x, h); }
      g.stroke(); g.globalAlpha = 1;
    } else if (style === 'encre') {
      g.fillStyle = ENCRE_PAPIER; g.fillRect(0, 0, w, h);
      hachures(g, w, h, h * 0.45, 6);
      g.strokeStyle = ENCRE_TRAIT; g.lineWidth = 1.3;
      g.beginPath();
      for (let i = 0; i < 18; i++) { const x = alea(i) * w, y = h * 0.4 + alea(i + 40) * h * 0.58; g.moveTo(x, y); g.lineTo(x - 2, y - 5); g.moveTo(x, y); g.lineTo(x + 2, y - 4); }
      g.stroke();
    } else {
      degrade(g, w, h, '#587f38', '#385c26');
      for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? 'rgba(30,60,20,0.35)' : 'rgba(140,180,80,0.22)'; g.beginPath(); g.ellipse(alea(i + 9) * w, alea(i + 19) * h, 12 + alea(i + 3) * 16, 6 + alea(i + 5) * 8, 0, 0, TAU); g.fill(); }
      g.lineWidth = 1.4; g.lineCap = 'round';
      for (let i = 0; i < 30; i++) {
        const x = alea(i + 100) * w, y = 6 + alea(i + 200) * (h - 6);
        g.strokeStyle = i % 3 ? '#7fae52' : '#2c4c1c';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 5); g.moveTo(x, y); g.lineTo(x + 2, y - 6); g.stroke();
      }
      g.lineCap = 'butt';
    }
    return;
  }
  if (milieu === 'ciel') {
    if (style === 'neon') {
      degrade(g, w, h, '#0a0522', '#2b0c4a');
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 22; i++) { g.globalAlpha = 0.25 + 0.5 * alea(i + 7) * (0.6 + 0.4 * Math.sin(mouv * 2 + i)); g.fillRect(alea(i) * w, alea(i + 50) * h * 0.85, 1.4, 1.4); }
      g.globalAlpha = 1;
      const l = g.createLinearGradient(0, h * 0.78, 0, h); l.addColorStop(0, 'rgba(255,46,154,0)'); l.addColorStop(1, 'rgba(255,46,154,0.35)');
      g.fillStyle = l; g.fillRect(0, h * 0.78, w, h * 0.22);
    } else if (style === 'encre') {
      g.fillStyle = ENCRE_PAPIER; g.fillRect(0, 0, w, h);
      g.strokeStyle = ENCRE_TRAIT; g.lineWidth = 1.3; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const cx = ((alea(i + 11) * w + mouv * 3 * (1 + i * 0.3)) % (w + 60)) - 30, cy = 14 + alea(i + 31) * (h - 28);
        g.beginPath(); g.arc(cx, cy, 8, Math.PI, TAU); g.arc(cx + 11, cy, 10, Math.PI, TAU); g.arc(cx + 23, cy, 7, Math.PI, TAU); g.stroke();
      }
      g.globalAlpha = 0.25; g.beginPath();
      for (let y = 6; y < h; y += 6) { g.moveTo(0, y); g.lineTo(w, y); }
      g.stroke(); g.globalAlpha = 1; g.lineCap = 'butt';
    } else {
      degrade(g, w, h, '#7fbdee', '#d4ecfa');
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 4; i++) {
        const cx = ((alea(i + 11) * w + mouv * 4 * (1 + i * 0.3)) % (w + 70)) - 35, cy = 12 + alea(i + 31) * (h - 24);
        g.beginPath(); g.ellipse(cx, cy, 16, 6, 0, 0, TAU); g.ellipse(cx + 12, cy - 3, 11, 6, 0, 0, TAU); g.ellipse(cx - 11, cy + 1, 9, 4, 0, 0, TAU); g.fill();
      }
    }
    return;
  }
  if (milieu === 'eau') {
    if (style === 'neon') {
      degrade(g, w, h, '#020a24', '#041a3a');
      g.strokeStyle = '#12e6ff'; g.lineWidth = 1.2; g.shadowColor = '#12e6ff'; g.shadowBlur = 4;
    } else if (style === 'encre') {
      g.fillStyle = ENCRE_PAPIER; g.fillRect(0, 0, w, h);
      hachures(g, w, h, 0, 5);
      g.strokeStyle = ENCRE_TRAIT; g.lineWidth = 1.3;
    } else {
      degrade(g, w, h, '#2a7f98', '#0f3f58');
      g.strokeStyle = 'rgba(190,235,245,0.4)'; g.lineWidth = 1.4;
    }
    g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const x = alea(i + 3) * w, y = 8 + alea(i + 60) * (h - 14), dx = Math.sin(mouv * 0.8 + i) * 2;
      g.beginPath(); g.moveTo(x - 9 + dx, y); g.quadraticCurveTo(x + dx, y - 4, x + 9 + dx, y); g.stroke();
    }
    g.shadowBlur = 0; g.lineCap = 'butt';
    return;
  }
  // tapis vivant (organes)
  if (style === 'neon') {
    degrade(g, w, h, '#12051f', '#240838');
    g.strokeStyle = '#ff4fd0'; g.globalAlpha = 0.35;
  } else if (style === 'encre') {
    g.fillStyle = ENCRE_PAPIER; g.fillRect(0, 0, w, h);
    hachures(g, w, h, 0, 7);
    g.strokeStyle = ENCRE_TRAIT; g.globalAlpha = 0.6;
  } else {
    degrade(g, w, h, '#4d1a3c', '#2e0f27');
    g.strokeStyle = '#c2457f'; g.globalAlpha = 0.28;
  }
  g.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const x = alea(i + 5) * w, y = alea(i + 25) * h;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 14, y - 10, x + 24, y + 12, x + 40, y + 2); g.stroke();
  }
  g.globalAlpha = 1;
}

// ------------------------------------------------------------------ sujets

/** Planches d'humains habillés (halo Néon, liseré Encre) : fabriquées une fois par apparence et gabarit. */
const planches = new Map<string, { canvas: HTMLCanvasElement; size: number }>();
const NB_IMAGES = 4;

function planche(type: HumanId, col: string, style: Style, dq: number): { canvas: HTMLCanvasElement; size: number } | null {
  if (typeof document === 'undefined' || style === 'classique') return null;
  const key = type + '|' + col + '|' + style + '|' + dq;
  let p = planches.get(key);
  if (!p) {
    if (planches.size > 40) planches.clear();
    const size = Math.ceil(2 * demiLutin(type) * dq) + 2;
    const canvas = document.createElement('canvas');
    canvas.width = size * NB_IMAGES; canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) return null;
    for (let k = 0; k < NB_IMAGES; k++) {
      g.setTransform(dq, 0, 0, dq, k * size + size / 2, size / 2);
      drawHuman(g, type, 0, 0, 1, 0, tempsImage(type, k), col, true, false, k);
    }
    p = { canvas: habillerLutin(canvas, dq, style, col), size };
    planches.set(key, p);
  }
  return p;
}

/** Vide les planches (changement d'apparence, fermeture). */
export function viderPlanches(): void { planches.clear(); }

const ANG = -0.45;

/** Zeppelin du Codex : ses quatre nacelles-canons en parfait état, posées sur le lutin du corps. */
const ZEP_FICHE = { nac: [1, 1, 1, 1].map((v) => v * BOSS.zeppelin.nacelleHp), hp: 1, maxHp: 1 } as unknown as Human;
function nacellesPortrait(g: Ctx, cx: number, cy: number, u: number, t: number, fige: boolean, col: string): void {
  g.save();
  g.translate(cx, cy); g.scale(u, u);
  surcoucheZeppelin(g, ZEP_FICHE, 0, 0, ANG, t, fige, true, col);
  g.restore();
}

/** Dessine l'unité de la fiche au centre du cadre. */
export function dessinerSujet(g: Ctx, f: FicheBestiaire, c: CtxPortrait): void {
  const cx = c.w / 2, cy = c.h / 2 + 2;
  // le cadre est prévu pour 90 px de haut : on adapte l'échelle aux vignettes plus petites
  const k = c.h / TAILLE_FICHE.h;
  const u = echelleFiche(f) * k;
  const t = c.fige ? 0 : c.t;
  if (f.type === 'creature') {
    const id = f.id as CreatureId;
    const d = CREATURES[id];
    const col = couleurAmi(c.pal, id, d.color);
    if (id === 'moucheron') {
      // un petit nuage : cinq moucherons agrandis
      for (let i = 0; i < 5; i++) drawCreature(g, id, cx + Math.cos(i * 1.9) * u * 0.28, cy + Math.sin(i * 1.9) * u * 0.24, u * 2.6, -0.5 + i * 0.7, t * 0.7, col, { seed: i, calm: c.fige });
      return;
    }
    if (id === 'noctule') {
      // la noctule éveillée, les yeux allumés, et sa sœur endormie la tête en bas, accrochée à un bout de branche
      drawCreature(g, id, cx - u * 0.2, cy - u * 0.02, u, 0, t * 0.7, col, { calm: c.fige, noctule: { nuit: 1, seed: 1 } });
      g.save();
      g.strokeStyle = '#2a1a22'; g.lineCap = 'round'; g.lineWidth = u * 0.07;
      g.beginPath(); g.moveTo(cx + u * 0.2, cy - u * 0.2); g.lineTo(cx + u * 0.52, cy - u * 0.18); g.stroke();
      g.restore();
      drawCreature(g, id, cx + u * 0.36, cy - u * 0.02, u, 0, t * 0.7, col, { calm: c.fige, noctule: { dort: true, seed: 2 } });
      return;
    }
    drawCreature(g, id, cx, cy, u, ANG, t * 0.7, col, { calm: c.fige, sansOmbre: true, arme: true });
    return;
  }
  if (f.type === 'humain') {
    const id = f.id as HumanId;
    const col = couleurEnnemi(c.pal, id, HUMANS[id].color);
    // un cycle de marche d'environ une seconde ; les rotors tournent à demi-cadence ; figé : pose de repos
    const cad = cadenceVol(id);
    const img = c.fige ? 0 : imageDePhase(c.t * (cad > 0 ? cad * 0.5 : 1.1));
    const dq = Math.max(1, Math.round(u * c.dpr));
    const pl = planche(id, col, c.style, dq);
    if (pl) {
      // planche habillée (halo Néon, liseré Encre) : côté en pixels CSS = tuiles du lutin x pixels par tuile
      const cote = (pl.size / dq) * u;
      g.save();
      g.translate(cx, cy); g.rotate(ANG);
      g.drawImage(pl.canvas, img * pl.size, 0, pl.size, pl.size, -cote / 2, -cote / 2, cote, cote);
      g.restore();
      if (id === 'zeppelin') nacellesPortrait(g, cx, cy, u, t, c.fige, col);
      return;
    }
    const m = c.fige ? -1 : img, tt = c.fige ? 0 : tempsImage(id, img);
    drawHuman(g, id, cx, cy, u, ANG, tt, col, true, false, m);
    if (id === 'zeppelin') nacellesPortrait(g, cx, cy, u, t, c.fige, col);
    return;
  }
  const id = f.id as OrganId;
  const col = couleurAmi(c.pal, id, ORGANS[id].color);
  // l'Arche volante : la vraie île ailée en vol, pas l'icône de son chantier (ses lutins demandent un vrai canevas)
  if (id === 'arche' && typeof document !== 'undefined') { portraitArche(g, cx, cy, c.w / ENVERGURE_ARCHE, t, c.fige, col, c.mode, c.dpr); return; }
  // la Vessie-sentinelle : le ballon en vol, filaments pendus, pas la souche de son chantier
  if (id === 'vessie' && typeof document !== 'undefined') { portraitVessie(g, cx, cy, Math.min(c.h / 4.7, c.w / 2.3), t, c.fige, col, c.mode, c.dpr); return; }
  // le Fanal : à gauche allumé (vert et doré, la nuit), à droite le même bulbe pâle et éteint (le jour), un peu agrandis pour que la lueur tienne dans le cadre
  if (id === 'fanal') {
    const uf = u * 0.98, tf = c.fige ? 0 : t * 0.7;
    dessinerFanal(g, cx - uf * 0.6, cy, uf, tf, col, { allume: 1, detail: !c.fige, seed: 1 });
    dessinerFanal(g, cx + uf * 0.6, cy, uf, 0, col, { allume: 0, detail: !c.fige });
    return;
  }
  drawOrgan(g, id, cx, cy, u, t * 0.7, col);
}

// ------------------------------------------------------------------ apparence courante

const palettes = new Map<string, PaletteCouleurs>();
function paletteDe(mode: ModeCouleurs, style: Style): PaletteCouleurs {
  const key = mode + '|' + style;
  let p = palettes.get(key);
  if (!p) {
    const col = (src: Record<string, { color: string }>): Record<string, string> => { const o: Record<string, string> = {}; for (const k of Object.keys(src)) o[k] = src[k].color; return o; };
    p = paletteCouleurs(mode, { amis: col(CREATURES), ennemis: col(HUMANS) }, style);
    palettes.set(key, p);
  }
  return p;
}

function prefersReduit(): boolean {
  try { return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/** Contexte de dessin selon les préférences du joueur. */
export function contextePrefs(w: number, h: number, t: number): CtxPortrait {
  const mode = normMode(getPref('couleurs'));
  const style = normStyle(getPref('style'));
  const calm = getPref('effets') === 'reduits' || prefersReduit();
  const fige = !marcheAnimee(niveauAnimation(getPref('qualite'), false, calm));
  let dpr = 1;
  try { dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1)); } catch { /* sans fenêtre */ }
  return { w, h, t, fige, style, mode, pal: paletteDe(mode, style), dpr };
}

// ------------------------------------------------------------------ gestionnaire des portraits visibles

export interface OptsPortrait {
  w: number; h: number;
  /** animé tant qu'il est visible (fiche) ; sinon une image fixe, animée seulement au survol (vignette) */
  anime: boolean;
  /** faux : silhouette noire et « ? » (jamais rencontré) */
  rencontre?: () => boolean;
}

interface Entree {
  canvas: HTMLCanvasElement;
  fiche: FicheBestiaire;
  opts: OptsPortrait;
  vu: boolean;
  alloue: boolean;
  survol: boolean;
  sale: boolean;
}

class Portraits {
  private entrees = new Map<HTMLCanvasElement, Entree>();
  private io: IntersectionObserver | null = null;
  private raf = 0;
  private dernier = 0;
  private debut = 0;
  private brancheEvt = false;
  private scratch: HTMLCanvasElement | null = null;

  /** Nombre de portraits à l'écran (tests, diagnostics). */
  get visibles(): number { let n = 0; for (const e of this.entrees.values()) if (e.vu) n++; return n; }
  get total(): number { return this.entrees.size; }
  get tourne(): boolean { return this.raf !== 0; }

  creer(fiche: FicheBestiaire, opts: OptsPortrait): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.className = 'vx-portrait';
    canvas.width = 0; canvas.height = 0; // pas de mémoire tant que le portrait n'est pas à l'écran
    canvas.style.width = opts.w + 'px'; canvas.style.height = opts.h + 'px';
    canvas.setAttribute('role', 'img');
    const e: Entree = { canvas, fiche, opts, vu: false, alloue: false, survol: false, sale: true };
    canvas.setAttribute('aria-label', this.libelle(e));
    this.entrees.set(canvas, e);
    this.brancher();
    if (this.io) this.io.observe(canvas);
    else { e.vu = true; this.planifier(); }
    if (opts.anime === false) {
      canvas.addEventListener('pointerenter', () => { e.survol = true; this.planifier(); });
      canvas.addEventListener('pointerleave', () => { e.survol = false; e.sale = true; this.planifier(); });
    }
    return canvas;
  }

  /** Texte alternatif : le nom, ou « pas encore rencontré ». */
  private libelle(e: Entree): string {
    const connu = !e.opts.rencontre || e.opts.rencontre();
    return connu ? 'Portrait : ' + e.fiche.nom : 'Portrait masqué : unité pas encore rencontrée';
  }

  private brancher(): void {
    if (this.brancheEvt) return;
    this.brancheEvt = true;
    try {
      if (typeof IntersectionObserver !== 'undefined') {
        this.io = new IntersectionObserver((es) => {
          for (const x of es) {
            const e = this.entrees.get(x.target as HTMLCanvasElement);
            if (!e) continue;
            if (!x.target.isConnected) { this.retirer(e.canvas); continue; }
            e.vu = x.isIntersecting;
            if (e.vu) e.sale = true; else this.liberer(e);
          }
          this.planifier();
        }, { rootMargin: '60px' });
      }
      const rafraichir = (): void => { for (const e of this.entrees.values()) { e.sale = true; if (e.vu) e.canvas.setAttribute('aria-label', this.libelle(e)); } viderPlanches(); this.planifier(); };
      window.addEventListener('voracine-confort', rafraichir);
      window.addEventListener('voracine-bestiaire', rafraichir);
    } catch { /* sans fenêtre */ }
  }

  /** Retire un portrait (canvas détaché) : plus d'observation, plus de mémoire. */
  retirer(canvas: HTMLCanvasElement): void {
    const e = this.entrees.get(canvas);
    if (!e) return;
    if (this.io) this.io.unobserve(canvas);
    this.liberer(e);
    this.entrees.delete(canvas);
  }

  /** Rend la mémoire du canvas au navigateur ; la taille CSS est fixée, la mise en page ne bouge pas. */
  private liberer(e: Entree): void {
    if (!e.alloue) return;
    e.canvas.width = 0; e.canvas.height = 0;
    e.alloue = false;
  }

  /** Tout libérer et arrêter (fermeture du Codex, tests). */
  tout(): void {
    for (const e of this.entrees.values()) { e.vu = false; this.liberer(e); }
    this.arreter();
    if (this.scratch) { this.scratch.width = 0; this.scratch.height = 0; this.scratch = null; }
    viderPlanches();
  }

  private arreter(): void {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }

  private anime(e: Entree): boolean { return e.vu && (e.opts.anime || e.survol); }

  private planifier(): void {
    if (this.raf !== 0 || typeof requestAnimationFrame === 'undefined') return;
    let besoin = false;
    for (const e of this.entrees.values()) if (e.vu && (e.sale || this.anime(e))) { besoin = true; break; }
    if (!besoin) return;
    this.raf = requestAnimationFrame((ms) => this.boucle(ms));
  }

  private boucle(ms: number): void {
    this.raf = 0;
    if (this.debut === 0) this.debut = ms;
    const t = (ms - this.debut) / 1000;
    const cadence = ms - this.dernier >= 30;
    if (cadence) this.dernier = ms;
    let encore = false;
    for (const e of this.entrees.values()) {
      if (!e.vu) continue;
      if (!e.canvas.isConnected) { continue; }
      const anim = this.anime(e);
      if (e.sale || (anim && cadence)) {
        const fige = this.dessiner(e, t);
        e.sale = false;
        if (anim && !fige) encore = true;
      }
    }
    if (encore) this.raf = requestAnimationFrame((m) => this.boucle(m));
  }

  /** Dessine un portrait ; rend vrai si l'image est figée (inutile de rappeler tant que rien ne change). */
  private dessiner(e: Entree, t: number): boolean {
    const { canvas, opts } = e;
    const c = contextePrefs(opts.w, opts.h, t);
    const W = Math.round(opts.w * c.dpr), H = Math.round(opts.h * c.dpr);
    if (!e.alloue || canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; e.alloue = true; }
    const g = canvas.getContext('2d');
    if (!g) return true;
    g.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
    g.clearRect(0, 0, opts.w, opts.h);
    dessinerFond(g, e.fiche.milieu, c);
    const connu = !opts.rencontre || opts.rencontre();
    if (connu) dessinerSujet(g, e.fiche, c);
    else this.silhouette(g, e.fiche, c);
    return c.fige;
  }

  /** Silhouette noire de l'unité (le dessin réel, passé au noir) et un point d'interrogation. */
  private silhouette(g: Ctx, f: FicheBestiaire, c: CtxPortrait): void {
    let s = this.scratch;
    if (!s) { s = document.createElement('canvas'); this.scratch = s; }
    const W = Math.round(c.w * c.dpr), H = Math.round(c.h * c.dpr);
    if (s.width !== W || s.height !== H) { s.width = W; s.height = H; }
    const sg = s.getContext('2d');
    if (!sg) return;
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, W, H);
    sg.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
    dessinerSujet(sg, f, { ...c, t: 0, fige: true });
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = c.style === 'neon' ? '#02030c' : c.style === 'encre' ? '#15100c' : '#0c0a12';
    sg.fillRect(0, 0, W, H);
    sg.globalCompositeOperation = 'source-over';
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.94;
    if (c.style === 'neon') { g.shadowColor = '#12e6ff'; g.shadowBlur = 5 * c.dpr; }
    g.drawImage(s, 0, 0);
    g.restore();
    g.save();
    g.font = '700 ' + Math.round(c.h * 0.34) + 'px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = c.style === 'encre' ? 'rgba(239,227,194,0.92)' : 'rgba(255,255,255,0.78)';
    g.fillText('?', c.w / 2, c.h / 2 + 1);
    g.restore();
  }
}

/** Le gestionnaire commun à tous les portraits de la page. */
export const portraits = new Portraits();
