/**
 * Ambiance du sol : petits détails vivants propres à chaque biome. Rendu seulement, rien dans la
 * simulation : les positions viennent d'un hachage de la tuile (jamais de Math.random par image).
 *
 * Deux familles :
 *  - détails fixes (lichens, cailloux, nénuphars) : dessinés une fois dans le cache du décor (decor.ts) ;
 *  - détails animés (eau qui scintille, herbes au vent, lucioles, bulles, braises, fumée, poussière,
 *    papillons et bestioles) : dessinés en direct, limités à l'écran et à un maximum par image.
 *
 * Ce fichier contient la logique pure (réglages, choix du détail par biome et par tuile) et le
 * dessin direct (classe Ambiance). Tout reste discret : faible contraste, jamais sur une tuile
 * occupée par un tentacule, un organe, le tapis vivant ou le cerveau.
 */
import { CHUNK, tkey } from '../sim/types';
import type { GameState } from '../sim/types';
import type { ChunkCache } from './terrain';
import { hash2 } from './terrain';
import type { ChampFoulee, LectureHerbe } from './herbeFoulee';

/** types de terrain (mêmes valeurs que Terrain dans sim/types) */
const SOL = 0, ROCHE = 1, EAU = 2, LAVE = 3;

export type Anime = 'scintille' | 'onde' | 'herbe' | 'fougere' | 'luciole' | 'bulle' | 'braise' | 'fumee' | 'poussiere' | 'papillon' | 'bestiole';
export type Fixe = 'lichen' | 'caillou' | 'nenuphar';

const ANIMES: Anime[] = ['scintille', 'onde', 'herbe', 'fougere', 'luciole', 'bulle', 'braise', 'fumee', 'poussiere', 'papillon', 'bestiole'];
const IDX: Record<Anime, number> = { scintille: 0, onde: 1, herbe: 2, fougere: 3, luciole: 4, bulle: 5, braise: 6, fumee: 7, poussiere: 8, papillon: 9, bestiole: 10 };

export interface ReglagesAmbiance {
  /** animations en direct permises (faux en Effets réduits) */
  anim: boolean;
  /** 0 à 1 : part des détails dessinés */
  densite: number;
  /** nombre maximal de détails animés dessinés par image */
  max: number;
  /** le cycle jour et nuit est actif (lucioles seulement la nuit, papillons seulement le jour) */
  jourNuit: boolean;
}

/** Plafond de détails animés par image en pleine densité. */
export const AMBIANCE_MAX = 70;

/**
 * Réglages selon les préférences : Effets réduits ou mouvement réduit coupent les animations,
 * la qualité Basse divise la densité par deux, Moyenne la réduit d'un quart ; en Auto le mode
 * simplifié (résolution adaptative qui a baissé) la réduit aussi.
 */
export function reglagesAmbiance(qualite: string, effets: string, mouvementReduit: boolean, simplifie: boolean, jourNuit: boolean): ReglagesAmbiance {
  const anim = effets !== 'reduits' && !mouvementReduit;
  let densite = 1;
  if (qualite === 'basse') densite = 0.45;
  else if (qualite === 'moyenne') densite = 0.75;
  else if (qualite !== 'haute' && simplifie) densite = 0.6;
  return { anim, densite: anim ? densite : 0, max: anim ? Math.round(AMBIANCE_MAX * densite) : 0, jourNuit };
}

/** Un détail de rang `rang` (0 à 1, fixe par tuile) est dessiné si sa place est sous la densité. */
export function retenu(rang: number, densite: number): boolean { return rang < densite; }

/** Force du vent : 1 par temps calme, jusqu'à 3 en pleine tempête de poussière (force 0 à 1). */
export function forceVent(poussiere: boolean, force: number): number {
  if (!poussiere) return 1;
  return 1 + 2 * Math.max(0, Math.min(1, force));
}

/** Opacité des lucioles selon la nuit (0 en plein jour, 1 en pleine nuit). */
export function eclatLucioles(nuit: number): number {
  const t = Math.max(0, Math.min(1, (nuit - 0.25) / 0.5));
  return t * t * (3 - 2 * t);
}

/** Opacité des papillons : seulement le jour. */
export function eclatPapillons(nuit: number): number {
  return Math.max(0, Math.min(1, (0.6 - nuit) / 0.4));
}

interface Regle { terrain: number; kind: Anime; p: number; rive?: boolean }

/** Détails animés par biome : probabilité par tuile du terrain indiqué (somme des p du terrain < 1). */
const ANIMES_BIOME: Record<string, Regle[]> = {
  prairie: [
    { terrain: EAU, kind: 'scintille', p: 0.1 }, { terrain: EAU, kind: 'onde', p: 0.2, rive: true }, { terrain: EAU, kind: 'onde', p: 0.02 },
    { terrain: SOL, kind: 'herbe', p: 0.07 }, { terrain: SOL, kind: 'luciole', p: 0.025 }, { terrain: SOL, kind: 'papillon', p: 0.006 },
  ],
  marais: [
    { terrain: EAU, kind: 'scintille', p: 0.08 }, { terrain: EAU, kind: 'onde', p: 0.15, rive: true }, { terrain: EAU, kind: 'bulle', p: 0.07 },
    { terrain: SOL, kind: 'herbe', p: 0.06 }, { terrain: SOL, kind: 'bulle', p: 0.012 },
  ],
  steppe: [
    { terrain: EAU, kind: 'scintille', p: 0.1 }, { terrain: EAU, kind: 'onde', p: 0.15, rive: true },
    { terrain: SOL, kind: 'herbe', p: 0.05 }, { terrain: SOL, kind: 'poussiere', p: 0.012 }, { terrain: SOL, kind: 'bestiole', p: 0.004 },
  ],
  massif: [
    { terrain: EAU, kind: 'scintille', p: 0.12 }, { terrain: EAU, kind: 'onde', p: 0.12, rive: true },
    { terrain: SOL, kind: 'bestiole', p: 0.004 },
  ],
  jungle: [
    { terrain: EAU, kind: 'scintille', p: 0.1 }, { terrain: EAU, kind: 'onde', p: 0.2, rive: true },
    { terrain: SOL, kind: 'fougere', p: 0.05 }, { terrain: SOL, kind: 'herbe', p: 0.03 }, { terrain: SOL, kind: 'luciole', p: 0.03 }, { terrain: SOL, kind: 'papillon', p: 0.006 },
  ],
  cendres: [
    { terrain: EAU, kind: 'scintille', p: 0.06 }, { terrain: EAU, kind: 'onde', p: 0.1, rive: true },
    { terrain: SOL, kind: 'braise', p: 0.02 }, { terrain: SOL, kind: 'fumee', p: 0.006 }, { terrain: SOL, kind: 'bestiole', p: 0.004 },
  ],
  // volcan : braises et fumée qui montent de la lave, quelques braises et un peu de fumée sur le basalte
  volcan: [
    { terrain: LAVE, kind: 'braise', p: 0.1 }, { terrain: LAVE, kind: 'fumee', p: 0.06 },
    { terrain: SOL, kind: 'braise', p: 0.012 }, { terrain: SOL, kind: 'fumee', p: 0.004 },
  ],
  // marais toxique : eau croupie qui bulle, lucioles (de nuit) entre les roseaux, bulles qui montent de la vase
  toxique: [
    { terrain: EAU, kind: 'scintille', p: 0.05 }, { terrain: EAU, kind: 'onde', p: 0.12, rive: true }, { terrain: EAU, kind: 'bulle', p: 0.09 },
    { terrain: SOL, kind: 'herbe', p: 0.05 }, { terrain: SOL, kind: 'luciole', p: 0.04 }, { terrain: SOL, kind: 'bulle', p: 0.015 },
  ],
  // caverne de cristal : des éclats de cristal qui scintillent sur le sol, un lac noir qui ondule, quelques bulles
  cristal: [
    { terrain: EAU, kind: 'scintille', p: 0.07 }, { terrain: EAU, kind: 'onde', p: 0.08, rive: true }, { terrain: EAU, kind: 'bulle', p: 0.02 },
    { terrain: SOL, kind: 'scintille', p: 0.06 },
  ],
  // banquise : éclats de givre qui scintillent sur la neige, rien dans les crevasses
  banquise: [
    { terrain: SOL, kind: 'scintille', p: 0.05 },
  ],
};

/** Détail animé d'une tuile de terrain `terrain` dans le biome `biome`, pour le hachage `h` (0 à 1), ou null. */
export function detailAnime(biome: string, terrain: number, h: number, rive: boolean): Anime | null {
  const regles = ANIMES_BIOME[biome] ?? ANIMES_BIOME.prairie;
  let acc = 0;
  for (let i = 0; i < regles.length; i++) {
    const r = regles[i];
    if (r.terrain !== terrain) continue;
    if (r.rive === true && !rive) continue;
    if (r.rive === false && rive) continue;
    acc += r.p;
    if (h < acc) return r.kind;
  }
  return null;
}

/** Détail fixe (dessiné dans le cache du décor) d'une tuile, pour le hachage `h` (0 à 1), ou null. */
export function detailFixe(biome: string, terrain: number, h: number): Fixe | null {
  if (biome === 'massif') {
    if (terrain === ROCHE) return h < 0.14 ? 'lichen' : null;
    if (terrain === SOL) return h < 0.06 ? 'lichen' : h < 0.14 ? 'caillou' : null;
    return null;
  }
  if (biome === 'marais' && terrain === EAU) return h < 0.05 ? 'nenuphar' : null;
  if (biome === 'toxique' && terrain === EAU) return h < 0.075 ? 'nenuphar' : null;
  return null;
}

// ------------------------------------------------------------ détails fixes (cache du décor)

/**
 * Ajoute au Path2D les détails fixes du morceau (cx, cy) : `a` (lichens et cailloux sombres),
 * `b` (reflets clairs des cailloux, fleurs des nénuphars) et `c` (feuilles des nénuphars).
 * Retourne le nombre de détails ajoutés. `sansLichens` : les lichens sont laissés à la passe animée (lichens.ts).
 */
export function ajouterFixes(chunks: ChunkCache, state: GameState, cx: number, cy: number, biome: string, a: Path2D, b: Path2D, c: Path2D, sansLichens = false): number {
  if (biome !== 'massif' && biome !== 'marais' && biome !== 'toxique') return 0;
  const ch = chunks.chunk(state, cx, cy);
  const ox = cx * CHUNK, oy = cy * CHUNK;
  let n = 0;
  for (let i = 0; i < CHUNK * CHUNK; i++) {
    if (ch.nodeKind[i] !== 0) continue;
    const lx = i % CHUNK, ly = (i - lx) / CHUNK;
    const wx = ox + lx, wy = oy + ly;
    const k = detailFixe(biome, ch.terrain[i], hash2(wx, wy, 93));
    if (k === null || (sansLichens && k === 'lichen')) continue;
    const u = hash2(wx, wy, 94), v = hash2(wx, wy, 95);
    const x = wx + 0.2 + u * 0.6, y = wy + 0.2 + v * 0.6;
    n++;
    if (k === 'lichen') {
      // une petite tache de trois disques serrés
      const r = 0.06 + u * 0.04;
      a.moveTo(x + r, y); a.arc(x, y, r, 0, Math.PI * 2);
      a.moveTo(x + 0.07 + r * 0.7, y + 0.03); a.arc(x + 0.07, y + 0.03, r * 0.7, 0, Math.PI * 2);
      a.moveTo(x - 0.05 + r * 0.6, y + 0.06); a.arc(x - 0.05, y + 0.06, r * 0.6, 0, Math.PI * 2);
    } else if (k === 'caillou') {
      a.moveTo(x + 0.09, y); a.ellipse(x, y, 0.09, 0.06, u * 3, 0, Math.PI * 2);
      b.moveTo(x - 0.02 + 0.03, y - 0.02); b.arc(x - 0.02, y - 0.02, 0.03, 0, Math.PI * 2);
    } else {
      // nénuphar : feuille ronde avec une encoche, parfois une fleur
      const r = 0.13 + u * 0.05;
      c.moveTo(x, y); c.arc(x, y, r, 0.5, Math.PI * 2 - 0.3);
      c.closePath();
      if (v < 0.35) { b.moveTo(x + 0.04 + 0.04, y - 0.03); b.arc(x + 0.04, y - 0.03, 0.04, 0, Math.PI * 2); }
    }
  }
  return n;
}

/** Remplit les détails fixes (couleurs douces, par-dessus le terrain). */
export function remplirFixes(g: CanvasRenderingContext2D, biome: string, a: Path2D, b: Path2D, c: Path2D): void {
  if (biome === 'massif') {
    g.globalAlpha = 0.5; g.fillStyle = '#9cae6a'; g.fill(a);
    g.globalAlpha = 0.28; g.fillStyle = '#e4eaf4'; g.fill(b);
  } else if (biome === 'toxique') {
    g.globalAlpha = 0.6; g.fillStyle = '#8aa23a'; g.fill(c);
    g.globalAlpha = 0.65; g.fillStyle = '#e8e08a'; g.fill(b);
  } else {
    g.globalAlpha = 0.55; g.fillStyle = '#4d8a4a'; g.fill(c);
    g.globalAlpha = 0.6; g.fillStyle = '#e8b8cc'; g.fill(b);
  }
  g.globalAlpha = 1;
}

// ------------------------------------------------------------ détails animés (dessin direct)

/** Tuiles d'un morceau portant un détail animé, calculées une fois. */
interface Lot { n: number; x: Float32Array; y: Float32Array; kind: Uint8Array; ph: Float32Array; rang: Float32Array }

const LOT_CAP = 200;
const TAU = Math.PI * 2;

/** Données du moment, fournies par le rendu. */
export interface ContexteAmbiance {
  biome: string;
  /** 0 (jour) à 1 (nuit) */
  nuit: number;
  /** 1 calme, jusqu'à 3 en tempête de poussière */
  vent: number;
  /** cerveau : centre et rayon, en tuiles */
  bx: number; by: number; br: number;
  /** au-dessous de ce zoom (pixels par tuile) rien n'est dessiné */
  zoom: number;
  /** herbe couchée au passage des unités (voir herbeFoulee.ts) ; absent : l'herbe reste debout */
  foulee?: ChampFoulee;
}

/** Zoom minimal pour dessiner les détails animés (plus loin ils ne se voient pas). */
export const ZOOM_AMBIANCE = 12;

export class Ambiance {
  reglages: ReglagesAmbiance = { anim: true, densite: 1, max: AMBIANCE_MAX, jourNuit: true };
  /** vrai : les touffes d'herbe sont dessinées par eau.ts (lutins), les brins d'ici sont omis */
  sansHerbe = false;
  private lots = new Map<number, Lot>();
  private biome = '';
  private seed = -1;
  private built = 0;
  /** détails dessinés à l'image précédente (mesures) */
  dessines = 0;

  reset(): void { this.lots.clear(); this.biome = ''; }

  private lot(chunks: ChunkCache, state: GameState, cx: number, cy: number, biome: string): Lot | null {
    const k = (cx + 4096) * 8192 + (cy + 4096);
    const l = this.lots.get(k);
    if (l) return l;
    if (this.built >= 2) return null;
    this.built++;
    const ch = chunks.chunk(state, cx, cy);
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const lot: Lot = { n: 0, x: new Float32Array(LOT_CAP), y: new Float32Array(LOT_CAP), kind: new Uint8Array(LOT_CAP), ph: new Float32Array(LOT_CAP), rang: new Float32Array(LOT_CAP) };
    const T = ch.terrain;
    for (let i = 0; i < CHUNK * CHUNK && lot.n < LOT_CAP; i++) {
      const lx = i % CHUNK, ly = (i - lx) / CHUNK;
      const t = T[i];
      if (t === ROCHE || ch.nodeKind[i] !== 0) continue;
      const wx = ox + lx, wy = oy + ly;
      const h = hash2(wx, wy, 91);
      let rive = false;
      if (t === EAU) {
        rive = (lx > 0 && T[i - 1] !== EAU) || (lx < CHUNK - 1 && T[i + 1] !== EAU) || (ly > 0 && T[i - CHUNK] !== EAU) || (ly < CHUNK - 1 && T[i + CHUNK] !== EAU);
      }
      const kind = detailAnime(biome, t, h, rive);
      if (kind === null) continue;
      const j = lot.n++;
      lot.x[j] = wx; lot.y[j] = wy; lot.kind[j] = IDX[kind];
      lot.ph[j] = hash2(wx, wy, 92);
      lot.rang[j] = hash2(wx, wy, 96);
    }
    this.lots.set(k, lot);
    if (this.lots.size > 120) { let n = 0; for (const kk of this.lots.keys()) { this.lots.delete(kk); if (++n > 40) break; } }
    return lot;
  }

  /** Éloignement d'une bestiole : vecteur qui fuit le tentacule le plus proche (rayon 3 tuiles), force 0 à 1. */
  private fuite(state: GameState, tx: number, ty: number, out: number[]): void {
    let best = 99, ax = 0, ay = 0;
    const seg = state.segments;
    if (seg.size > 0) {
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d >= best || d > 4) continue;
        if (seg.has(tkey(tx + dx, ty + dy))) { best = d; ax = -dx; ay = -dy; }
      }
    }
    if (best >= 99) { out[0] = 0; out[1] = 0; out[2] = 0; return; }
    const m = Math.hypot(ax, ay) || 1;
    const f = 1 - best / 5;
    out[0] = ax / m; out[1] = ay / m; out[2] = f;
  }
  private fl = [0, 0, 0];
  private lec: LectureHerbe = { pente: 0, plat: 0 };

  draw(g: CanvasRenderingContext2D, chunks: ChunkCache, state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, c: ContexteAmbiance): void {
    const r = this.reglages;
    this.dessines = 0;
    if (!r.anim || r.max <= 0 || c.zoom < ZOOM_AMBIANCE) return;
    if (this.biome !== c.biome || this.seed !== state.seed) { this.lots.clear(); this.biome = c.biome; this.seed = state.seed; }
    this.built = 0;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    const nuit = r.jourNuit ? c.nuit : 0;
    const luc = eclatLucioles(nuit) * (r.jourNuit ? 1 : 0), pap = eclatPapillons(nuit);
    const treeLight = chunks.treeLight, treeMid = chunks.treeMid;
    const vent = c.vent;
    const tapis = state.tapis, organAt = state.organAt;
    const bx = c.bx, by = c.by, br2 = (c.br + 1.2) * (c.br + 1.2);
    let left = r.max, crit = 12;
    const foulee = c.foulee !== undefined && c.foulee.actif ? c.foulee : null, lec = this.lec;
    g.save();
    g.lineCap = 'round';
    for (let cy = cy0; cy <= cy1 && left > 0; cy++) for (let cx = cx0; cx <= cx1 && left > 0; cx++) {
      const lot = this.lot(chunks, state, cx, cy, c.biome);
      if (!lot) continue;
      for (let j = 0; j < lot.n && left > 0; j++) {
        if (!retenu(lot.rang[j], r.densite)) continue;
        const wx = lot.x[j], wy = lot.y[j];
        if (wx < x0 - 2 || wx > x1 + 2 || wy < y0 - 2 || wy > y1 + 2) continue;
        const kind = lot.kind[j];
        const ph = lot.ph[j];
        const ddx = wx + 0.5 - bx, ddy = wy + 0.5 - by;
        if (ddx * ddx + ddy * ddy < br2) continue;
        const key = tkey(wx, wy);
        if (state.segments.has(key) || tapis.has(key) || organAt.has(key)) continue;
        const k = ANIMES[kind];
        if (k === 'herbe' && this.sansHerbe) continue;
        const px = wx + 0.5, py = wy + 0.5;
        if (k === 'luciole') {
          if (luc <= 0.02) continue;
          left--;
          const t = time * 0.35 + ph * 20;
          const x = px + Math.sin(t * 1.3 + ph * 9) * 0.7, y = py + Math.sin(t * 0.9 + ph * 5) * 0.5;
          const a = luc * (0.35 + 0.65 * Math.max(0, Math.sin(time * (1.1 + ph) + ph * 40)));
          g.globalAlpha = a * 0.16; g.fillStyle = '#d8f060';
          g.beginPath(); g.arc(x, y, 0.2, 0, TAU); g.fill();
          g.globalAlpha = a * 0.8; g.fillStyle = '#f4ffa8';
          g.beginPath(); g.arc(x, y, 0.045, 0, TAU); g.fill();
        } else if (k === 'papillon') {
          if (pap <= 0.02 || crit <= 0) continue;
          crit--; left--;
          this.fuite(state, wx, wy, this.fl);
          const f = this.fl[2];
          const t = time * 0.4 + ph * 30;
          const x = px + Math.sin(t * 1.7 + ph * 7) * 0.8 + this.fl[0] * f * 2.6, y = py + Math.sin(t * 1.1 + ph * 3) * 0.6 + this.fl[1] * f * 2.6;
          const flap = 0.25 + 0.75 * Math.abs(Math.sin(time * (f > 0 ? 22 : 11) + ph * 9));
          g.globalAlpha = pap * (1 - f * 0.7) * 0.7;
          g.fillStyle = ph < 0.33 ? '#f2c14e' : ph < 0.66 ? '#e98bb4' : '#a6d4ff';
          g.beginPath();
          g.ellipse(x - 0.05 * flap, y, 0.06 * flap + 0.01, 0.07, 0.4, 0, TAU);
          g.ellipse(x + 0.05 * flap, y, 0.06 * flap + 0.01, 0.07, -0.4, 0, TAU);
          g.fill();
        } else if (k === 'bestiole') {
          if (crit <= 0) continue;
          crit--; left--;
          this.fuite(state, wx, wy, this.fl);
          const f = this.fl[2];
          // petites courses : immobile, puis file en ligne droite
          const cyc = (time * 0.25 + ph * 10) % 1;
          const run = cyc < 0.18 ? cyc / 0.18 : 0;
          const ang = ph * TAU;
          const x = px + Math.cos(ang) * run * 0.7 + this.fl[0] * f * 3.2, y = py + Math.sin(ang) * run * 0.7 + this.fl[1] * f * 3.2;
          g.globalAlpha = 0.55 * (1 - Math.min(1, f * 1.2));
          if (g.globalAlpha <= 0.02) continue;
          g.fillStyle = '#1c1812';
          g.beginPath(); g.ellipse(x, y, 0.07, 0.045, ang, 0, TAU); g.fill();
        } else if (k === 'herbe') {
          let sway = Math.sin(time * 1.5 + ph * TAU + wx * 0.35) * (0.05 + 0.06 * vent) + (vent > 1 ? Math.sin(time * 5 + ph * 11) * 0.05 * (vent - 1) : 0);
          const bxp = px + (ph - 0.5) * 0.4, byp = py + 0.18;
          // couchée par le passage d'une unité : poussée latérale et brins raccourcis, puis elle se redresse
          let h = 1;
          if (foulee !== null && foulee.lire(bxp, byp, time, lec)) { sway += lec.pente * 0.3; h = 1 - lec.plat * (0.75 + 0.25 * ph); }
          left--;
          g.globalAlpha = 0.42; g.strokeStyle = treeLight; g.lineWidth = 0.045;
          g.beginPath();
          g.moveTo(bxp - 0.06, byp); g.quadraticCurveTo(bxp - 0.07 + sway * 0.4, byp - 0.2 * h, bxp - 0.05 + sway, byp - 0.36 * h);
          g.moveTo(bxp, byp); g.quadraticCurveTo(bxp + sway * 0.5, byp - 0.25 * h, bxp + sway * 1.2, byp - 0.45 * h);
          g.moveTo(bxp + 0.06, byp); g.quadraticCurveTo(bxp + 0.07 + sway * 0.4, byp - 0.18 * h, bxp + 0.05 + sway * 0.9, byp - 0.32 * h);
          g.stroke();
          g.globalAlpha = 0.35; g.strokeStyle = treeMid;
          g.beginPath(); g.moveTo(bxp + 0.02, byp); g.quadraticCurveTo(bxp + 0.02 + sway * 0.4, byp - 0.2 * h, bxp + 0.02 + sway, byp - 0.3 * h); g.stroke();
        } else if (k === 'fougere') {
          const sway = Math.sin(time * 1.1 + ph * TAU + wx * 0.3) * (0.03 + 0.035 * vent);
          left--;
          g.globalAlpha = 0.4; g.strokeStyle = treeLight; g.lineWidth = 0.05;
          g.beginPath();
          for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + (i - 2) * 0.55, len = 0.34 - Math.abs(i - 2) * 0.04;
            const ex = px + Math.cos(a) * len + sway * (1 + Math.abs(i - 2) * 0.3), ey = py + 0.15 + Math.sin(a) * len;
            g.moveTo(px, py + 0.15); g.quadraticCurveTo(px + Math.cos(a) * len * 0.5, py + 0.15 + Math.sin(a) * len * 0.8 - 0.05, ex, ey);
          }
          g.stroke();
        } else if (k === 'scintille') {
          const s = Math.max(0, Math.sin(time * (1.1 + ph) + ph * 50));
          const a = s * s * s * s * s * s;
          if (a < 0.03) continue;
          left--;
          const x = px + (ph - 0.5) * 0.5, y = py + (hash2(wx, wy, 97) - 0.5) * 0.5;
          g.globalAlpha = a * 0.5; g.fillStyle = '#eaf8ff';
          g.fillRect(x - 0.08, y - 0.012, 0.16, 0.024);
          g.fillRect(x - 0.012, y - 0.05, 0.024, 0.1);
        } else if (k === 'onde') {
          const u = (time * 0.35 + ph * 7) % 1;
          left--;
          g.globalAlpha = 0.3 * (1 - u) * (1 - u); g.strokeStyle = '#d8f0f8'; g.lineWidth = 0.028;
          const rx = 0.07 + 0.3 * u;
          g.beginPath(); g.ellipse(px + (ph - 0.5) * 0.4, py + (hash2(wx, wy, 97) - 0.5) * 0.4, rx, rx * 0.45, 0, 0, TAU); g.stroke();
        } else if (k === 'bulle') {
          const u = (time * 0.28 + ph * 5) % 1;
          left--;
          const x = px + (ph - 0.5) * 0.4 + Math.sin(u * 9 + ph * 6) * 0.03, y = py + 0.2 - u * 0.5;
          const rad = 0.035 + 0.035 * u;
          if (u > 0.9) {
            // la bulle éclate : un anneau qui s'ouvre et trois gouttelettes
            const e = (u - 0.9) * 10;
            g.globalAlpha = (1 - e) * 0.45; g.lineWidth = 0.02; g.strokeStyle = '#c8f0d8'; g.beginPath(); g.arc(x, y, rad * (1.4 + e), 0, TAU); g.stroke();
            g.fillStyle = '#e8fff0';
            g.fillRect(x - rad * (1 + e * 1.6), y - 0.03 - e * 0.07, 0.02, 0.02); g.fillRect(x + rad * (1 + e * 1.6), y - 0.03 - e * 0.07, 0.02, 0.02); g.fillRect(x, y - rad * (1.2 + e * 2.2), 0.02, 0.02);
            continue;
          }
          g.globalAlpha = 0.5; g.strokeStyle = '#c8f0d8'; g.lineWidth = 0.025;
          g.beginPath(); g.arc(x, y, rad, 0, TAU); g.stroke();
          g.globalAlpha = 0.5; g.fillStyle = '#f0fff4';
          g.fillRect(x - rad * 0.4, y - rad * 0.5, rad * 0.35, rad * 0.35);
        } else if (k === 'braise') {
          const u = (time * 0.3 + ph * 9) % 1;
          left--;
          const x = px + Math.sin(time * 1.7 + ph * 40) * 0.12 + (ph - 0.5) * 0.4, y = py + 0.2 - u * 1.2;
          const a = (1 - u) * (0.55 + 0.45 * Math.sin(time * 17 + ph * 50));
          g.globalAlpha = a * 0.25; g.fillStyle = '#ff5a20';
          g.beginPath(); g.arc(x, y, 0.1, 0, TAU); g.fill();
          g.globalAlpha = a * 0.85; g.fillStyle = '#ffb060';
          g.beginPath(); g.arc(x, y, 0.03, 0, TAU); g.fill();
        } else if (k === 'fumee') {
          const u = (time * 0.17 + ph * 9) % 1;
          left--;
          const x = px + (ph - 0.5) * 0.3 + Math.sin(u * 4 + ph * 9) * 0.12 + u * 0.3 * (vent - 0.5), y = py + 0.2 - u * 1.7;
          g.globalAlpha = 0.14 * (1 - u) * Math.min(1, u * 6); g.fillStyle = '#76706e';
          g.beginPath(); g.arc(x, y, 0.1 + 0.26 * u, 0, TAU); g.fill();
        } else if (k === 'poussiere') {
          const u = (time * 0.1 * vent + ph * 5) % 1;
          left--;
          const x = px - 1.6 + u * 3.2, y = py + Math.sin(u * 12 + ph * 8) * 0.06;
          g.globalAlpha = Math.min(0.22, 0.12 * vent) * Math.sin(u * Math.PI);
          g.fillStyle = '#e8d2a0';
          g.beginPath();
          g.ellipse(x, y, 0.12 + 0.04 * vent, 0.045, 0, 0, TAU);
          g.ellipse(x - 0.2, y + 0.02, 0.07, 0.03, 0, 0, TAU);
          g.ellipse(x - 0.36, y - 0.01, 0.05, 0.022, 0, 0, TAU);
          g.fill();
        }
      }
    }
    this.dessines = r.max - left;
    g.restore();
  }
}
