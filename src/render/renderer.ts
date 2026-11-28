/**
 * Rendu du monde sur le canvas principal. Lecture seule de l'état.
 */
import { ANIMALS, BRAIN, CREATURES, HUMANS, ITEMS, ITEM_ORDER, ORGANS, TENTACLE } from '../content/content';
import { CHUNK, NodeKind, tkey, tkeyX, tkeyY } from '../sim/types';
import type { CmdResult, Fx, GameState, GrowthPlan, Human, ItemId, OrganId, Pt, Segment } from '../sim/types';
import { brainR, lashRange, organSector } from './brain';
import { assaultRoute, routeVersion } from '../sim/path';
import { Camera } from './camera';
import { ChunkCache, hash2 } from './terrain';
import { SegIndex, segChunkKey } from './segindex';
import { DecorCache, addTrees, decorStep, fillTrees } from './decor';
import { OrganSprites } from './sprites';
import { drawAntenne, drawSiteArrow, drawSites } from './sites';
import { OUTLINE, drawAnimal, drawCreature, drawHuman, drawNode, drawBastion, drawForteresse, drawOrgan, drawOutpost } from './shapes';

const TAU = Math.PI * 2;

export interface Overlay {
  /** tuile survolée, ou null */
  hover: Pt | null;
  /** aperçu d'un tracé de tentacule */
  plan: GrowthPlan | null;
  planFrom: Pt | null;
  /** aperçu de pose d'un organe */
  organ: OrganId | null;
  organCheck: CmdResult | null;
  /** surbrillance de retrait */
  removeKeys: number[] | null;
  removeOrgan: number;
  /** portée à montrer pour un organe survolé (id) */
  rangeOrgan: number;
  /** interpolation des unités : positions avant le dernier tic et fraction 0..1 */
  prevX: Map<number, number>;
  prevY: Map<number, number>;
  alpha: number;
  /** affiche la flèche de direction de l'assaut */
  waveLabel: string;
  /** origine choisie au doigt pour le prochain tracé, ou null */
  origin: Pt | null;
  /** vrai si le départ choisi est le cerveau lui-même */
  originBrain: boolean;
  /** montre la portée du fouet du cerveau */
  brainRange: boolean;
  /** cible de l'objectif courant : halo sur la carte, flèche au bord quand elle est hors de la vue */
  goal: Pt | null;
  /** dernière attaque hors écran (tentacule coupé) : flèche rouge au bord */
  alertAt: { x: number; y: number; until: number } | null;
  /** point de départ armé par un appui maintenu au doigt */
  armed: Pt | null;
  /** cercle de portée libre (bastion, forteresse, avant-poste inspecté), ou null */
  rangeAt: { x: number; y: number; r: number } | null;
  /** hauteur prise par l'interface en haut et en bas (pixels) */
  safeTop: number;
  safeBottom: number;
  /** affiche la route de l'assaut annoncé, et les zones conseillées pour poser une défense */
  showRoute: boolean;
  routeHints: boolean;
  /** montre le repère de l'assaut annoncé au bord de l'écran */
  showWave: boolean;
  /** zone libre de l'écran (pixels) : ni bandeau, ni pastilles, ni colonne de boutons, ni barre du bas */
  free: { l: number; t: number; r: number; b: number } | null;
  /** bloc des pastilles en haut à gauche (largeur, bas) et hauteur de la colonne de boutons en bas à droite */
  sideW: number;
  sideBottom: number;
  cornerH: number;
  /** masque les repères des bastions et de la forteresse au bord de l'écran (premières minutes : ils distraient) */
  hideTargets?: boolean;
}

interface Stain { x: number; y: number; t: number; humain: boolean; big: boolean }
const STAIN_LIFE = 9;

const SEG_W = [0, 0.27, 0.39, 0.52];
const SEG_COL = ['', '#8d3b7c', '#a8407f', '#c2457f'];
/** pixels par tuile du cache des tentacules */
const SEG_TP = 24;

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly chunks = new ChunkCache();
  /** couches à sauter, pour les mesures de performance (vide en jeu) */
  readonly skip = new Set<string>();
  private g: CanvasRenderingContext2D;
  private dpr = 1;
  private fxMax = new WeakMap<Fx, number>();
  private facing = new Map<number, number>();
  private zoomNow = 22;
  /** index des segments par morceau, enfant principal, signatures (voir SegIndex) */
  private segIdx = new SegIndex();
  /** décor composé par morceau : terrain, tapis, arbres (voir DecorCache) */
  private decor = new DecorCache();
  /** lutins des organes animés (voir OrganSprites) */
  private sprites = new OrganSprites();
  private glows: (CanvasGradient | null)[] = [null, null];
  /** largeur des étiquettes des repères de bord (measureText coûte) */
  private labelW = new Map<string, number>();
  /** numéro de l'image en cours (cadence des balayages de l'index) */
  private frameNo = 0;
  private stains: Stain[] = [];
  private qx = 0;
  private qy = 0;
  /** demi-côté où s'attachent les racines, et suivi de la croissance du cerveau */
  /** segments poussés par un nodule vus à l'image précédente, et bouffées de rétractation */
  private autoPrev = new Set<number>();
  private puffs: { x: number; y: number; t: number }[] = [];
  private autoTick = -1;
  private joins: { x: number; y: number; t: number }[] = [];
  private hits: { x: number; y: number; t: number; lost: boolean }[] = [];
  /** tentacules reliés par morceau : canvas, signature (SegIndex.sigs), dernière image vue, pixels par tuile */
  private segTex = new Map<number, { canvas: HTMLCanvasElement; sig: number; used: number; tp: number }>();
  private segFrame = 0;
  /** forteresses vues sous bouclier (id -> instant où il s'est brisé, ou -1 tant qu'il tient) */
  private shieldSeen = new Map<number, number>();
  /** flèches de bord d'écran vers les bastions et la forteresse : position à l'écran et cible dans le monde */
  arrowHits: { sx: number; sy: number; wx: number; wy: number }[] = [];
  private tNow = 0;
  /** route de l'assaut : tracé gardé tant que sa version ne change pas */
  private routePath: Path2D | null = null;
  private routeVer = -1;
  private routeLen = 0;
  /** points de la route posés sur le tapis vivant, du plus avancé vers le cerveau : zones conseillées */
  routeSpots: Pt[] = [];
  private spotsKey = '';
  private hurt: number[] = [];
  private staticCanvas: HTMLCanvasElement | null = null;
  private staticAt = { ok: false, x: 0, y: 0, z: 0, w: 0, h: 0, t: -10, sig: -1 };
  private prevParent = new Map<number, number>();
  private prevParentTick = -1000;
  private links = new Map<number, number>();
  /** qualité réduite : formes simples pour les foules et les paquets */
  lowDetail = false;
  private br = 1;
  private lastR = 0;
  private growFrom = 1;
  private growAt = -100;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false })!;
  }

  resize(w: number, h: number, dpr: number): void {
    this.dpr = dpr;
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
  }

  /** Coup reçu par un organe (éclat rouge bref), ou organe perdu (croix qui s'attarde quelques secondes). */
  hitFx(x: number, y: number, time: number, lost = false): void {
    if (this.hits.length > 80) this.hits.shift();
    this.hits.push({ x: x + 0.5, y: y + 0.5, t: time, lost });
  }

  /** Effet de soudure à l'endroit où deux tentacules viennent de se joindre. */
  joinFx(x: number, y: number, time: number): void {
    if (this.joins.length > 20) this.joins.shift();
    this.joins.push({ x: x + 0.5, y: y + 0.5, t: time });
  }

  reset(seed: number, planet = 1): void { this.chunks.reset(seed, planet); this.shieldSeen.clear(); this.arrowHits.length = 0; this.routeVer = -1; this.routePath = null; this.routeSpots = []; this.spotsKey = ''; this.facing.clear(); this.stains.length = 0; this.lastR = 0; this.growAt = -100; this.autoPrev = new Set(); this.segIdx.reset(); this.decor.reset(); this.sprites.reset(); this.puffs.length = 0; this.autoTick = -1; this.segTex.clear(); this.staticAt.ok = false; this.hurt = []; this.prevParent.clear(); this.links.clear(); this.joins.length = 0; this.hits.length = 0; }

  draw(state: GameState, cam: Camera, ov: Overlay, time: number): void {
    const g = this.g, z = cam.zoom, dpr = this.dpr;
    this.frameNo++;
    if (this.chunks.seed !== state.seed || this.chunks.planet !== (state.planet || 1)) this.reset(state.seed, state.planet || 1);
    this.chunks.beginFrame();
    this.decor.beginFrame();
    this.sprites.beginFrame();
    this.chunks.scanTapis(state);

    const x0 = cam.wx(0), y0 = cam.wy(0), x1 = cam.wx(cam.w), y1 = cam.wy(cam.h);
    const lod = z < 11, far = z < 8.5;
    this.zoomNow = z;
    const R = brainR(state);
    this.br = R <= 1 ? 1 : R - 0.35;
    if (this.lastR !== R) {
      // le cerveau vient de grandir : animation d'une seconde (pas au chargement)
      if (this.lastR > 0 && R > this.lastR) { this.growFrom = this.lastR; this.growAt = time; }
      this.lastR = R;
    }
    const sk = this.skip;
    const growing = time - this.growAt < 1.2;
    if (this.lowDetail && sk.size === 0 && !growing) {
      // Qualité réduite : le décor (terrain, tapis, arbres, tentacules, cerveau, organes) est
      // rendu sur un canvas hors écran, plus large que la vue, et seulement recopié à chaque image.
      // Il n'est refait que si le monde change, si la vue s'éloigne trop, ou deux fois par seconde.
      const M = 96;
      const W = this.canvas.width + 2 * M, H = this.canvas.height + 2 * M;
      let off = this.staticCanvas;
      if (!off) { off = document.createElement('canvas'); this.staticCanvas = off; }
      const st = this.staticAt;
      const sig = state.segments.size * 31 + state.organs.size * 977 + state.tapis.size * 7 + R * 100003 + (ov.rangeOrgan | 0) * 13 + (ov.brainRange ? 1 : 0);
      let dx = (st.x - cam.x) * z * dpr, dy = (st.y - cam.y) * z * dpr;
      if (!st.ok || st.z !== z || st.w !== W || st.h !== H || Math.abs(dx) > M * 0.7 || Math.abs(dy) > M * 0.7
        || time - st.t > 0.7 || (st.sig !== sig && time - st.t > 0.4)) {
        if (off.width !== W) off.width = W;
        if (off.height !== H) off.height = H;
        const og = off.getContext('2d', { alpha: false })!;
        this.g = og;
        og.setTransform(1, 0, 0, 1, 0, 0);
        og.globalAlpha = 1;
        og.fillStyle = this.chunks.solCss;
        og.fillRect(0, 0, W, H);
        og.setTransform(dpr * z, 0, 0, dpr * z, M + dpr * (cam.w / 2 - cam.x * z), M + dpr * (cam.h / 2 - cam.y * z));
        const mg = M / (z * dpr);
        try { this.drawStatic(state, x0 - mg, y0 - mg, x1 + mg, y1 + mg, time, ov, lod, far); } finally { this.g = g; }
        st.ok = true; st.x = cam.x; st.y = cam.y; st.z = z; st.w = W; st.h = H; st.t = time; st.sig = sig;
        dx = 0; dy = 0;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      // seulement la partie visible du cache (sans ses marges), calée sur le pixel
      const rx = M - Math.round(dx), ry = M - Math.round(dy), cw = this.canvas.width, chh = this.canvas.height;
      g.drawImage(off, rx, ry, cw, chh, 0, 0, cw, chh);
      g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
    } else {
      this.staticAt.ok = false;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1;
      g.fillStyle = this.chunks.solCss;
      g.fillRect(0, 0, cam.w, cam.h);
      // repère monde : une unité = une tuile
      g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
      this.drawStatic(state, x0, y0, x1, y1, time, ov, lod, far);
    }
    // ---- ce qui bouge à chaque image
    if (ov.showRoute || ov.routeHints) this.drawRoute(state, ov, time);
    this.drawGrowth(state, time);
    if (!sk.has('seg')) this.drawFlow(state, x0, y0, x1, y1, time, lod);
    if (!sk.has('unit')) { drawSites(this.g, state, x0, y0, x1, y1, time, z, this.lowDetail); this.drawUnits(state, x0, y0, x1, y1, time, ov); }
    this.drawFx(state, x0, y0, x1, y1, time);
    this.drawOverlay(state, ov, time);

    // ---- repère écran
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.tNow = time;
    this.drawTargetArrows(state, cam, ov);
    const sa = drawSiteArrow(g, state, cam, this.freeRect(cam, ov), this.arrowHits, !!ov.hideTargets);
    if (sa) this.arrowHits.push(sa);
  }

  /** Le décor : tout ce qui ne change pas d'une image à l'autre, ou lentement. */
  private drawStatic(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay, lod: boolean, far: boolean): void {
    const g = this.g, sk = this.skip;
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK);
    const cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    // ---- terrain, tapis vivant et arbres : décor composé par morceau quand il est prêt (voir DecorCache),
    // sinon couche par couche
    const useDecor = !sk.has('terrain') && !sk.has('tapis') && !sk.has('trees');
    const P = useDecor ? decorStep(this.zoomNow * this.dpr) : 0;
    const plain: number[] = [];
    g.imageSmoothingEnabled = true;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const tex = P ? this.decor.get(this.chunks, state, cx, cy, P, far, lod) : null;
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK + 0.03, CHUNK + 0.03);
      else plain.push(cx, cy);
    }
    if (!sk.has('terrain')) for (let i = 0; i < plain.length; i += 2) {
      const cx = plain[i], cy = plain[i + 1];
      const tex = this.chunks.terrainTex(state, cx, cy, far);
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK + 0.03, CHUNK + 0.03);
    }
    g.globalAlpha = 0.9;
    if (!sk.has('tapis')) for (let i = 0; i < plain.length; i += 2) {
      const cx = plain[i], cy = plain[i + 1];
      const tex = this.chunks.tapisTex(state, cx, cy);
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
    }
    g.globalAlpha = 1;
    if (plain.length && !sk.has('trees')) {
      // les arbres sont nombreux : regroupés en quelques tracés
      const tShadow = new Path2D(), tDark = new Path2D(), tMid = new Path2D(), tLight = new Path2D();
      let trees = false;
      for (let i = 0; i < plain.length; i += 2) if (addTrees(this.chunks, state, plain[i], plain[i + 1], x0 - 1, y0 - 1, x1 + 1, y1 + 1, far, lod, tShadow, tDark, tMid, tLight)) trees = true;
      if (trees) fillTrees(g, this.chunks, lod, tShadow, tDark, tMid, tLight);
    }

    // ---- autres nœuds de ressources (gisements, veines, évents : animés, dessinés à chaque image)
    const others: number[] = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = this.chunks.chunk(state, cx, cy);
      const list = this.chunks.nodeOthers(cx, cy, c);
      if (!list.length) continue;
      const ox = cx * CHUNK, oy = cy * CHUNK;
      for (let n = 0; n < list.length; n++) {
        const i = list[n];
        const kind = c.nodeKind[i];
        if (!kind || kind === NodeKind.Arbre || c.nodeAmount[i] <= 0) continue;
        const lx = i % CHUNK, ly = (i - lx) / CHUNK;
        const wx = ox + lx, wy = oy + ly;
        if (wx < x0 - 1 || wx > x1 + 1 || wy < y0 - 1 || wy > y1 + 1) continue;
        others.push(kind, wx, wy, hash2(wx, wy, 77));
      }
    }
    for (let i = 0; i < others.length; i += 4) drawNode(g, others[i], others[i + 1] + 0.5, others[i + 2] + 0.5, 1, time, others[i + 3]);

    this.drawStains(time, x0, y0, x1, y1);
    if (!sk.has('seg')) this.drawSegments(state, x0, y0, x1, y1, time, lod);
    if (!sk.has('brain')) this.drawBrain(state, time);
    if (!sk.has('org')) this.drawOrgans(state, x0, y0, x1, y1, time, ov);
  }

  // ------------------------------------------------------------ tentacules
  /** Traces laissées par les morts : s'effacent en quelques secondes. */
  private drawStains(time: number, x0: number, y0: number, x1: number, y1: number): void {
    const st = this.stains;
    if (!st.length) return;
    while (st.length && time - st[0].t > STAIN_LIFE) st.shift();
    if (this.zoomNow < 11) return;
    const g = this.g;
    for (const d of st) {
      if (d.x < x0 - 2 || d.x > x1 + 2 || d.y < y0 - 2 || d.y > y1 + 2) continue;
      const a = Math.max(0, 1 - (time - d.t) / STAIN_LIFE);
      const k = d.big ? 2.4 : 1;
      g.globalAlpha = a * 0.55;
      g.fillStyle = d.humain ? '#0c1016' : '#5a1848';
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const hh = hash2(Math.floor(d.x * 7) + i, Math.floor(d.y * 7), 5);
        const an = i * 1.26 + hh * 2, r = (0.12 + hh * 0.2) * k;
        const X = d.x + Math.cos(an) * 0.22 * k, Y = d.y + Math.sin(an) * 0.22 * k;
        g.moveTo(X + r, Y); g.arc(X, Y, r, 0, TAU);
      }
      g.fill();
      if (d.humain) {
        g.fillStyle = '#6f87a8';
        g.fillRect(d.x - 0.16 * k, d.y - 0.05 * k, 0.14 * k, 0.07 * k);
        g.fillRect(d.x + 0.06 * k, d.y + 0.08 * k, 0.1 * k, 0.06 * k);
      }
    }
    g.globalAlpha = 1;
  }

  private drawGrowth(state: GameState, time: number): void {
    const g = this.g;
    if (!state.growth.length) return;
    g.strokeStyle = 'rgba(232,106,160,0.55)';
    g.lineWidth = 0.1; g.lineCap = 'round'; g.lineJoin = 'round';
    g.setLineDash([0.02, 0.3]);
    g.beginPath();
    for (const job of state.growth) {
      for (let i = Math.max(0, job.index - 1); i < job.path.length; i++) {
        const p = job.path[i];
        if (i === Math.max(0, job.index - 1)) g.moveTo(p.x + 0.5, p.y + 0.5); else g.lineTo(p.x + 0.5, p.y + 0.5);
      }
    }
    g.stroke();
    g.setLineDash([]);
    // bout qui pousse : un bourgeon avance vers la prochaine tuile
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const stem = new Path2D(), bud = new Path2D(), halo = new Path2D();
    const br = 0.2 + Math.sin(time * 9) * 0.035;
    for (const job of state.growth) {
      if (job.index >= job.path.length) continue;
      const to = job.path[job.index];
      const tx = to.x + 0.5, ty = to.y + 0.5;
      let fx: number, fy: number;
      if (job.index > 0) { fx = job.path[job.index - 1].x + 0.5; fy = job.path[job.index - 1].y + 0.5; }
      else if (job.fromKey === -1) { fx = Math.max(bx - this.br, Math.min(bx + this.br, tx)); fy = Math.max(by - this.br, Math.min(by + this.br, ty)); }
      else { fx = tkeyX(job.fromKey) + 0.5; fy = tkeyY(job.fromKey) + 0.5; }
      const f = Math.max(0, Math.min(1, job.progress / TENTACLE.growTicks));
      const X = fx + (tx - fx) * f, Y = fy + (ty - fy) * f;
      stem.moveTo(fx, fy); stem.lineTo(X, Y);
      bud.moveTo(X + br, Y); bud.arc(X, Y, br, 0, TAU);
      halo.moveTo(X + 0.46, Y); halo.arc(X, Y, 0.46, 0, TAU);
    }
    g.fillStyle = 'rgba(255,143,192,0.16)'; g.fill(halo);
    g.strokeStyle = OUTLINE; g.lineWidth = SEG_W[1] + 0.13; g.stroke(stem);
    g.strokeStyle = SEG_COL[1]; g.lineWidth = SEG_W[1]; g.stroke(stem);
    g.fillStyle = '#ffb0d8'; g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
    g.fill(bud); g.stroke(bud);
  }

  /**
   * Tracés des chaînes de segments dans la zone donnée : [coupés, grosseur 1, 2, 3].
   * `live` : seulement les segments coupés (dessinés à chaque image) ; sinon seulement les reliés (mis en cache).
   * Seuls les segments de la zone sont visités (index par morceau) : une chaîne part de son bout,
   * ou du premier segment de la zone quand son enfant principal est hors de la zone. Ce qui change
   * par rapport à un parcours de toutes les chaînes est à plus de deux tuiles du bord de la zone,
   * donc jamais visible (la zone déborde de deux tuiles de ce qui est montré).
   */
  private chainPaths(state: GameState, x0: number, y0: number, x1: number, y1: number, live: boolean): Path2D[] {
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const segs = state.segments, idx = this.segIdx, primary = idx.primary;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5, br = this.br;
    const vis = (x: number, y: number): boolean => x > x0 && x < x1 && y > y0 && y < y1;
    const walk = (k: number, s0: Segment): void => {
      if (s0.connected === live) return; // pas le bon lot
      if (!vis(s0.x + 0.5, s0.y + 0.5)) return;
      const pk = primary.get(k);
      if (pk !== undefined) {
        // pas un bout de chaîne : on n'en part que si l'enfant principal est hors de la zone
        const kid = segs.get(pk);
        if (kid && vis(kid.x + 0.5, kid.y + 0.5)) return;
      }
      const lv = s0.level < 1 ? 1 : s0.level > 3 ? 3 : s0.level;
      const p = paths[s0.connected ? lv : 0];
      let cur = s0, ck = k, pen = false;
      for (;;) {
        const cx = cur.x + 0.5, cy = cur.y + 0.5;
        let px: number, py: number;
        const par = cur.parent === -1 ? undefined : segs.get(cur.parent);
        if (cur.parent === -1) { px = Math.max(bx - br, Math.min(bx + br, cx)); py = Math.max(by - br, Math.min(by + br, cy)); }
        else if (par) { px = par.x + 0.5; py = par.y + 0.5; }
        else { px = tkeyX(cur.parent) + 0.5; py = tkeyY(cur.parent) + 0.5; }
        if (vis(cx, cy) || vis(px, py)) {
          if (!pen) { p.moveTo(cx, cy); pen = true; }
          // coins arrondis : on vise le milieu de chaque arête, le centre de la tuile sert de point de contrôle
          p.quadraticCurveTo(cx, cy, (cx + px) / 2, (cy + py) / 2);
        } else break; // sortie de la zone : si la chaîne y revient, elle repart de là
        if (!par || primary.get(cur.parent) !== ck) { p.lineTo(px, py); break; }
        ck = cur.parent; cur = par;
      }
    };
    if (live) {
      const ks = idx.cutKeys, ss = idx.cutSegs;
      for (let i = 0; i < ks.length; i++) walk(ks[i], ss[i]);
    } else {
      const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const b = idx.buckets.get(segChunkKey(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.keys.length; i++) walk(b.keys[i], b.segs[i]);
      }
    }
    return paths;
  }

  /** Les tentacules reliés d'un morceau, dessinés une fois sur un canvas hors écran. */
  private buildSegTex(state: GameState, cx: number, cy: number, reuse: HTMLCanvasElement | null, tp: number): HTMLCanvasElement {
    const canvas = reuse ?? document.createElement('canvas');
    const size = CHUNK * tp;
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const g = canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    const ox = cx * CHUNK, oy = cy * CHUNK;
    const paths = this.chainPaths(state, ox - 2, oy - 2, ox + CHUNK + 2, oy + CHUNK + 2, false);
    g.setTransform(tp, 0, 0, tp, -ox * tp, -oy * tp);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = OUTLINE; g.lineWidth = SEG_W[lv] + 0.13; g.stroke(paths[lv]); }
    for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = SEG_COL[lv]; g.lineWidth = SEG_W[lv]; g.stroke(paths[lv]); }
    g.strokeStyle = 'rgba(255,170,210,0.28)';
    for (let lv = 1; lv <= 3; lv++) { g.lineWidth = SEG_W[lv] * 0.3; g.stroke(paths[lv]); }
    return canvas;
  }

  /**
   * Une jonction vient d'aboutir : là où deux voisins étaient parent et enfant et ne le sont
   * plus (le courant s'est inversé), on garde un lien purement visuel pour que le trait reste continu.
   */
  noteJoin(state: GameState): void {
    const prev = this.prevParent;
    if (!prev.size) return;
    const segs = state.segments;
    for (const [k, was] of prev) {
      if (was === -1) continue;
      const a = segs.get(k), b = segs.get(was);
      if (!a || !b || a.parent === was || b.parent === k) continue;
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) continue;
      this.links.set(k, was);
    }
  }

  private drawSegments(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, lod: boolean): void {
    const g = this.g;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const far = this.zoomNow < 8.5;
    const rooted: number[] = [];
    const hurt: number[] = [];
    let autoPath: Path2D | null = null;
    const segs = state.segments;
    // index par morceau et enfant principal : refaits seulement quand le réseau change (voir SegIndex)
    const idx = this.segIdx;
    idx.sync(state, this.br, this.frameNo);
    // tant qu'une jonction est en route, on retient qui est le parent de qui (voir noteJoin)
    let joining = false;
    for (const j of state.growth) if ((j as { join?: number }).join !== undefined) { joining = true; break; }
    const prevParent = this.prevParent;
    if (joining) { prevParent.clear(); for (const [k, s0] of segs) prevParent.set(k, s0.parent); }
    else if (prevParent.size && state.tick - this.prevParentTick > 60) prevParent.clear();
    if (joining) this.prevParentTick = state.tick;
    const sigs = idx.sigs;
    const vis = (x: number, y: number): boolean => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < y1 + 2;
    const anyCut = idx.cutKeys.length > 0;
    // ventouses, barres de vie et nervures : seulement les morceaux visibles, lus en direct
    {
      const cx0 = Math.floor((x0 - 2) / CHUNK), cy0 = Math.floor((y0 - 2) / CHUNK), cx1 = Math.floor((x1 + 2) / CHUNK), cy1 = Math.floor((y1 + 2) / CHUNK);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const b = idx.buckets.get(segChunkKey(cx, cy));
        if (!b) continue;
        const bs = b.segs;
        for (let i = 0; i < bs.length; i++) {
          const s0 = bs[i];
          const sx = s0.x + 0.5, sy = s0.y + 0.5;
          if (!vis(sx, sy)) continue;
          idx.changed(b, i);
          if (s0.rooted) rooted.push(sx, sy);
          if (s0.hp < s0.maxHp) hurt.push(sx, sy, s0.hp / s0.maxHp);
          if (!lod && (s0 as { auto?: boolean }).auto) {
            // nervure claire : ce segment a été poussé par un nodule
            let ax: number, ay: number;
            if (s0.parent === -1) { ax = Math.max(bx - this.br, Math.min(bx + this.br, sx)); ay = Math.max(by - this.br, Math.min(by + this.br, sy)); }
            else { ax = tkeyX(s0.parent) + 0.5; ay = tkeyY(s0.parent) + 0.5; }
            if (!autoPath) autoPath = new Path2D();
            autoPath.moveTo(sx, sy); autoPath.lineTo((sx + ax) / 2, (sy + ay) / 2);
          }
        }
      }
    }
    // tentacules reliés : un canvas par morceau, redessiné seulement quand son réseau change
    // (ou quand sa résolution change : en vue éloignée, pas plus de pixels que l'écran n'en montre,
    // une grande texture réduite à chaque image coûte cher)
    const step = decorStep(this.zoomNow * this.dpr);
    const tp = step && step < SEG_TP ? step : SEG_TP;
    this.segFrame++;
    let built = 0;
    const tex = this.segTex;
    const ccx0 = Math.floor((x0 - 1) / CHUNK), ccy0 = Math.floor((y0 - 1) / CHUNK), ccx1 = Math.floor((x1 + 1) / CHUNK), ccy1 = Math.floor((y1 + 1) / CHUNK);
    for (let cy = ccy0; cy <= ccy1; cy++) for (let cx = ccx0; cx <= ccx1; cx++) {
      const ck = (cx + 4096) * 8192 + (cy + 4096);
      const sig = sigs.get(ck);
      let t = tex.get(ck);
      if (sig === undefined) { if (t) tex.delete(ck); continue; }
      if (!t || ((t.sig !== sig || t.tp !== tp) && built < (this.lowDetail ? 1 : 2))) {
        built++;
        const canvas = this.buildSegTex(state, cx, cy, t ? t.canvas : null, tp);
        if (t) { t.sig = sig; t.tp = tp; } else { t = { canvas, sig, used: 0, tp }; tex.set(ck, t); }
      }
      t.used = this.segFrame;
      g.drawImage(t.canvas, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
    }
    if (tex.size > 20) for (const [ck, t] of tex) if (this.segFrame - t.used > 90) tex.delete(ck);
    while (tex.size > 40) {
      let oldK = 0, old = Infinity;
      for (const [ck, t] of tex) if (t.used < old) { old = t.used; oldK = ck; }
      tex.delete(oldK);
    }
    const paths = anyCut ? this.chainPaths(state, x0 - 2, y0 - 2, x1 + 2, y1 + 2, true) : null;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // liens visuels des raccourcis : deux voisins soudés qui ne sont pas parent et enfant
    if (this.links.size) {
      const lp = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      let any = false;
      for (const [ka, kb] of this.links) {
        const a = segs.get(ka), b = segs.get(kb);
        if (!a || !b || !a.connected || !b.connected || a.parent === kb || b.parent === ka) { this.links.delete(ka); continue; }
        if (!vis(a.x + 0.5, a.y + 0.5)) continue;
        const lv = Math.max(1, Math.min(3, Math.min(a.level, b.level)));
        lp[lv].moveTo(a.x + 0.5, a.y + 0.5); lp[lv].lineTo(b.x + 0.5, b.y + 0.5);
        any = true;
      }
      if (any) {
        for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = OUTLINE; g.lineWidth = SEG_W[lv] + 0.13; g.stroke(lp[lv]); }
        for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = SEG_COL[lv]; g.lineWidth = SEG_W[lv]; g.stroke(lp[lv]); }
      }
    }
    // segments coupés du cerveau : gris, hachés, et ils clignotent car ils vont mourir
    if (paths) {
      if (!far) { g.strokeStyle = OUTLINE; g.lineWidth = 0.34; g.stroke(paths[0]); }
      g.strokeStyle = '#4a3c47'; g.lineWidth = 0.21; g.stroke(paths[0]);
      const bl = 0.5 + Math.sin(time * 5) * 0.5;
      g.strokeStyle = `rgba(${170 + Math.round(bl * 70)},${150 - Math.round(bl * 40)},${160 - Math.round(bl * 60)},${0.75 + bl * 0.25})`;
      g.lineWidth = 0.13;
      if (!far) g.setLineDash([0.3, 0.22]);
      g.stroke(paths[0]);
      g.setLineDash([]);
    }
    if (autoPath) {
      g.strokeStyle = 'rgba(255,214,238,0.5)'; g.lineWidth = 0.07;
      g.setLineDash([0.16, 0.34]);
      g.stroke(autoPath);
      g.setLineDash([]);
    }
    // rétractation : un segment de nodule qui disparaît laisse une bouffée qui se referme
    // (comparé d'un balayage de l'index au suivant : un segment retiré force un balayage)
    if (idx.auto !== this.autoPrev) {
      if (this.autoTick >= 0 && state.tick >= this.autoTick && state.tick - this.autoTick < 90) {
        let n = 0;
        for (const k of this.autoPrev) {
          if (idx.auto.has(k) || n >= 60) continue;
          n++;
          this.puffs.push({ x: tkeyX(k) + 0.5, y: tkeyY(k) + 0.5, t: time });
        }
      }
      this.autoPrev = idx.auto;
    }
    this.autoTick = state.tick;
    // ventouses des segments enracinés
    if (rooted.length) {
      g.strokeStyle = '#ff9ac6'; g.lineWidth = 0.07;
      g.fillStyle = 'rgba(194,69,127,0.35)';
      g.beginPath();
      const r = 0.36 + Math.sin(time * 5) * 0.035;
      for (let i = 0; i < rooted.length; i += 2) { g.moveTo(rooted[i] + r, rooted[i + 1]); g.arc(rooted[i], rooted[i + 1], r, 0, TAU); }
      g.fill(); g.stroke();
    }
    this.hurt = hurt;
  }

  /** Partie animée des tentacules, redessinée à chaque image : paquets, bouffées, barres de vie. */
  private drawFlow(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, lod: boolean): void {
    const g = this.g;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const far = this.zoomNow < 8.5;
    const packets = new Map<ItemId, Path2D>();
    const hurt = this.hurt;
    const vis = (x: number, y: number): boolean => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < y1 + 2;
    const noPackets = this.lowDetail && this.zoomNow < 9;
    // paquets : ils suivent le même tracé arrondi que le trait (seulement les morceaux visibles)
    const idx = this.segIdx;
    idx.sync(state, this.br, this.frameNo);
    const pcx0 = Math.floor((x0 - 2) / CHUNK), pcy0 = Math.floor((y0 - 2) / CHUNK), pcx1 = Math.floor((x1 + 2) / CHUNK), pcy1 = Math.floor((y1 + 2) / CHUNK);
    if (!noPackets) for (let cy = pcy0; cy <= pcy1; cy++) for (let cx = pcx0; cx <= pcx1; cx++) {
      const b = idx.buckets.get(segChunkKey(cx, cy));
      if (!b) continue;
      for (let i = 0; i < b.segs.length; i++) {
        const s = b.segs[i], k = b.keys[i];
        if (!s.item || !s.connected) continue;
        const sx = s.x + 0.5, sy = s.y + 0.5;
        if (!vis(sx, sy)) continue;
        const lv = s.level < 1 ? 1 : s.level > 3 ? 3 : s.level;
        const mt = TENTACLE.moveTicks[lv] || 1;
        const f = Math.max(0, Math.min(1, s.progress / mt));
        this.packetPos(state, k, s, f, bx, by);
        let pp = packets.get(s.item);
        if (!pp) { pp = new Path2D(); packets.set(s.item, pp); }
        const X = this.qx, Y = this.qy;
        const r = 0.115 + lv * 0.018;
        if (far || this.lowDetail) pp.rect(X - r, Y - r, r * 2, r * 2);
        else { pp.moveTo(X + r, Y); pp.arc(X, Y, r, 0, TAU); }
      }
    }
    if (this.puffs.length) {
      while (this.puffs.length && time - this.puffs[0].t > 0.45) this.puffs.shift();
      if (this.puffs.length > 300) this.puffs.splice(0, this.puffs.length - 300);
      g.fillStyle = '#a8407f'; g.strokeStyle = OUTLINE; g.lineWidth = 0.05;
      for (const p of this.puffs) {
        const a = 1 - (time - p.t) / 0.45;
        if (a <= 0 || !vis(p.x, p.y)) continue;
        g.globalAlpha = a;
        g.beginPath(); g.arc(p.x, p.y, 0.05 + a * 0.2, 0, TAU); g.fill(); g.stroke();
      }
      g.globalAlpha = 1;
    }
    // paquets
    g.lineWidth = 0.045; g.strokeStyle = 'rgba(10,5,10,0.85)';
    for (const item of ITEM_ORDER) {
      const pp = packets.get(item);
      if (!pp) continue;
      g.fillStyle = ITEMS[item].color;
      g.fill(pp);
      if (!lod && !this.lowDetail) g.stroke(pp);
    }
    if (hurt.length) {
      // barres de vie des segments abîmés : quatre tracés en tout, quel que soit leur nombre
      const bg = new Path2D(), hi = new Path2D(), mid = new Path2D(), low = new Path2D();
      const few = hurt.length < 3 * 400 && !this.lowDetail;
      for (let i = 0; i < hurt.length; i += 3) {
        const f = hurt[i + 2];
        if (!few && f > 0.8) continue;
        const X = hurt[i] - 0.35, Y = hurt[i + 1] - 0.42;
        bg.rect(X - 0.03, Y - 0.03, 0.76, 0.16);
        (f > 0.5 ? hi : f > 0.25 ? mid : low).rect(X, Y, 0.7 * Math.max(0, f), 0.1);
      }
      g.fillStyle = 'rgba(8,4,8,0.85)'; g.fill(bg);
      g.fillStyle = '#8fd14f'; g.fill(hi);
      g.fillStyle = '#f0b64a'; g.fill(mid);
      g.fillStyle = '#ff6b4a'; g.fill(low);
    }
  }

  /**
   * Position d'un paquet à la fraction f (0..1) du trajet du segment vers son parent,
   * le long de la courbe dessinée par drawSegments. Résultat dans qx, qy.
   */
  private packetPos(state: GameState, k: number, s: Segment, f: number, bx: number, by: number): void {
    const segs = state.segments, primary = this.segIdx.primary;
    const cx = s.x + 0.5, cy = s.y + 0.5;
    const par = s.parent === -1 ? undefined : segs.get(s.parent);
    let px: number, py: number;
    if (s.parent === -1) { px = Math.max(bx - this.br, Math.min(bx + this.br, cx)); py = Math.max(by - this.br, Math.min(by + this.br, cy)); }
    else if (par) { px = par.x + 0.5; py = par.y + 0.5; }
    else { px = tkeyX(s.parent) + 0.5; py = tkeyY(s.parent) + 0.5; }
    const mx = (cx + px) / 2, my = (cy + py) / 2;
    if (f < 0.5) {
      // dans sa propre tuile : seconde moitié de la courbe (enfant principal -> parent)
      const pk = primary.get(k);
      const kid = pk === undefined ? undefined : segs.get(pk);
      if (kid) {
        const ax = (kid.x + 0.5 + cx) / 2, ay = (kid.y + 0.5 + cy) / 2;
        const t = 0.5 + f, u = 1 - t;
        this.qx = u * u * ax + 2 * u * t * cx + t * t * mx;
        this.qy = u * u * ay + 2 * u * t * cy + t * t * my;
      } else { this.qx = cx + (mx - cx) * f * 2; this.qy = cy + (my - cy) * f * 2; }
      return;
    }
    const h = (f - 0.5) * 2;
    if (!par) { this.qx = mx + (px - mx) * h; this.qy = my + (py - my) * h; return; }
    // dans la tuile du parent : première moitié de sa courbe
    let gx: number, gy: number;
    if (par.parent === -1) { gx = Math.max(bx - this.br, Math.min(bx + this.br, px)); gy = Math.max(by - this.br, Math.min(by + this.br, py)); }
    else { gx = tkeyX(par.parent) + 0.5; gy = tkeyY(par.parent) + 0.5; }
    const m2x = (px + gx) / 2, m2y = (py + gy) / 2;
    const pk = primary.get(s.parent);
    if (pk === k) {
      const t = h * 0.5, u = 1 - t;
      this.qx = u * u * mx + 2 * u * t * px + t * t * m2x;
      this.qy = u * u * my + 2 * u * t * py + t * t * m2y;
      return;
    }
    // branche secondaire : trait droit, qui rejoint le point où passera le paquet chez le parent
    let hx = px, hy = py;
    const other = pk === undefined ? undefined : segs.get(pk);
    if (other) {
      hx = 0.25 * ((other.x + 0.5 + px) / 2) + 0.5 * px + 0.25 * m2x;
      hy = 0.25 * ((other.y + 0.5 + py) / 2) + 0.5 * py + 0.25 * m2y;
    }
    this.qx = mx + (hx - mx) * h; this.qy = my + (hy - my) * h;
  }

  /**
   * Halo du cerveau : le dégradé radial (de 0,6 à 3,4 fois l'échelle du cerveau) créé une fois, en
   * coordonnées réduites, au lieu d'un dégradé neuf à chaque image. Deux versions : normale et pendant
   * l'animation de croissance. Jamais invalidé (ne dépend de rien d'autre). Un halo pré-rendu dans
   * un petit canvas puis agrandi a été mesuré plus lent (agrandir une image coûte plus que le dégradé).
   */
  private glow(growing: boolean): CanvasGradient {
    const i = growing ? 1 : 0;
    let grad = this.glows[i];
    if (!grad) {
      grad = this.g.createRadialGradient(0, 0, 0.6, 0, 0, 3.4);
      grad.addColorStop(0, growing ? 'rgba(255,140,210,0.5)' : 'rgba(255,79,180,0.30)');
      grad.addColorStop(1, 'rgba(255,79,180,0)');
      this.glows[i] = grad;
    }
    return grad;
  }

  private drawBrain(state: GameState, time: number): void {
    const g = this.g, b = state.brain;
    const x = b.x + 0.5, y = b.y + 0.5;
    const R = brainR(state);
    // échelle : 1 pour un cerveau 3x3, puis proportionnelle à sa demi-largeur
    const scaleOf = (r: number): number => (r + 0.5) / 1.5;
    let k = scaleOf(R);
    const ga = time - this.growAt;
    const growing = ga >= 0 && ga < 1.1;
    if (growing) {
      const t = Math.min(1, ga / 1.1);
      const ease = 1 - Math.pow(1 - t, 3);
      const bump = Math.sin(t * Math.PI) * 0.14; // gonfle au-delà puis retombe
      k = scaleOf(this.growFrom) + (scaleOf(R) - scaleOf(this.growFrom)) * ease + bump;
    }
    // plus il est gros, plus il bat lentement
    const beat = 2.4 / Math.sqrt(k);
    const pulse = 1 + Math.sin(time * beat) * 0.035;
    // halo : dégradé gardé en cache (voir glow()), posé par un changement de repère
    g.save();
    g.translate(x, y); g.scale(k, k);
    g.fillStyle = this.glow(growing);
    g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.fill();
    g.restore();
    if (growing) {
      // onde de choc de la croissance
      const t = ga / 1.1;
      g.globalAlpha = 1 - t;
      g.strokeStyle = '#ffd0ee'; g.lineWidth = 0.22 * (1 - t) + 0.05;
      g.beginPath(); g.arc(x, y, 1.7 * k + t * 5 * k, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    // couronne d'excroissances des gros cerveaux
    if (R >= 3) {
      const n = R >= 4 ? 16 : 10;
      g.fillStyle = '#5a1f52'; g.strokeStyle = OUTLINE; g.lineWidth = 0.07;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + Math.sin(time * 0.5 + i) * 0.04;
        const len = (1.95 + (i % 2) * 0.22 + Math.sin(time * beat - i) * 0.05) * k;
        const ca = Math.cos(a), sa = Math.sin(a), w = 0.2 * k;
        g.beginPath();
        g.moveTo(x + ca * len, y + sa * len);
        g.lineTo(x + ca * 1.4 * k - sa * w, y + sa * 1.4 * k + ca * w);
        g.lineTo(x + ca * 1.4 * k + sa * w, y + sa * 1.4 * k - ca * w);
        g.closePath(); g.fill(); g.stroke();
      }
    }
    g.fillStyle = OUTLINE;
    g.beginPath(); g.arc(x, y, 1.66 * k * pulse, 0, TAU); g.fill();
    // lobes : de plus en plus nombreux
    const lobes = 8 + (R - 1) * 3;
    const lr = 0.6 * k * (8 / lobes) * 1.12;
    for (let i = 0; i < lobes; i++) {
      const a = (i * TAU) / lobes + 0.2;
      const p = 1 + Math.sin(time * beat - i * 0.7) * 0.05;
      const d = (1.6 * k - lr) * pulse;
      const lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d;
      g.fillStyle = i % 2 ? '#8a2f78' : '#a03a80';
      g.beginPath(); g.arc(lx, ly, lr * p, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(23,10,24,0.55)'; g.lineWidth = 0.05; g.stroke();
    }
    // seconde rangée de lobes à partir du stade Racine
    if (R >= 2) {
      const n2 = 5 + R;
      for (let i = 0; i < n2; i++) {
        const a = (i * TAU) / n2 + 0.6;
        const p = 1 + Math.sin(time * beat * 1.3 + i * 1.1) * 0.05;
        g.fillStyle = i % 2 ? '#b0448a' : '#9a3a82';
        g.beginPath(); g.arc(x + Math.cos(a) * 0.98 * k * pulse, y + Math.sin(a) * 0.98 * k * pulse, 0.36 * k * p, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(23,10,24,0.5)'; g.lineWidth = 0.05; g.stroke();
      }
    }
    const cr = (R >= 2 ? 0.86 : 1.02) * k * pulse;
    const core = g.createRadialGradient(x - 0.25 * k, y - 0.3 * k, 0.1 * k, x, y, cr * 1.12);
    core.addColorStop(0, growing ? '#ffe3f3' : '#ff9fcf');
    core.addColorStop(0.55, '#d0508f');
    core.addColorStop(1, '#8a2f78');
    g.fillStyle = core;
    g.beginPath(); g.arc(x, y, cr, 0, TAU); g.fill();
    // sillons
    g.strokeStyle = 'rgba(70,16,60,0.7)'; g.lineWidth = 0.07 * Math.sqrt(k); g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y - cr * 0.93);
    g.bezierCurveTo(x + cr * 0.22, y - cr * 0.4, x - cr * 0.22, y + cr * 0.3, x, y + cr * 0.93);
    const folds = 1 + R;
    for (let i = 0; i < folds; i++) {
      const fy = ((i + 0.5) / folds - 0.5) * 1.3 * cr;
      const w = Math.sqrt(Math.max(0.05, 1 - (fy / cr) * (fy / cr))) * cr * 0.78;
      for (const sd of [-1, 1]) {
        g.moveTo(x + sd * w, y + fy - cr * 0.12);
        g.quadraticCurveTo(x + sd * w * 0.45, y + fy + cr * 0.1, x + sd * w * 0.92, y + fy + cr * 0.22);
      }
    }
    g.stroke();
    // ganglions lumineux des stades avancés
    if (R >= 3) {
      const n = R >= 4 ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + time * 0.25;
        const gl = 0.55 + Math.sin(time * 3 + i * 2) * 0.35;
        g.fillStyle = R >= 4 ? `rgba(255,120,235,${gl})` : `rgba(255,220,140,${gl})`;
        g.beginPath(); g.arc(x + Math.cos(a) * cr * 0.55, y + Math.sin(a) * cr * 0.55, 0.11 * k, 0, TAU); g.fill();
      }
    }
    if (R >= 4) {
      const gl = 0.5 + Math.sin(time * 1.7) * 0.3;
      g.fillStyle = `rgba(255,235,250,${gl})`;
      g.beginPath(); g.arc(x, y, 0.2 * k, 0, TAU); g.fill();
    }
    if (b.hp < b.maxHp) this.bar(x, y - 1.66 * k - 0.4, 2.6 * k, b.hp / b.maxHp, false);
  }

  // ------------------------------------------------------------ organes
  private drawOrgans(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay): void {
    const g = this.g;
    // repère courant (pixels réels par tuile, décalage) : les lutins sont posés sur le pixel
    const tm = g.getTransform();
    const ta = tm.a, te = tm.e, tf = tm.f;
    const sp = tm.b === 0 && tm.c === 0 && ta === tm.d ? this.sprites : null;
    let sectors: Path2D | null = null;
    // cicatrices : silhouettes fantômes des organes détruits, qu'un nid peut refaire pousser
    const scars = state.scars;
    if (scars && scars.length && this.zoomNow >= 9) {
      for (const sc of scars) {
        if (sc.x < x0 - 1 || sc.x > x1 + 1 || sc.y < y0 - 1 || sc.y > y1 + 1) continue;
        g.globalAlpha = 0.3;
        drawOrgan(g, sc.type, sc.x + 0.5, sc.y + 0.5, 0.92, 0, '#9a8a96');
        g.globalAlpha = 0.7;
        g.strokeStyle = '#d8c8d2'; g.lineWidth = 0.045;
        g.setLineDash([0.14, 0.14]);
        g.beginPath(); g.arc(sc.x + 0.5, sc.y + 0.5, 0.47, 0, TAU); g.stroke();
        g.setLineDash([]);
      }
      g.globalAlpha = 1;
    }
    for (const o of state.organs.values()) {
      if (o.x < x0 - 1 || o.x > x1 + 1 || o.y < y0 - 1 || o.y > y1 + 1) continue;
      const def = ORGANS[o.type];
      const x = o.x + 0.5, y = o.y + 0.5;
      const maxB = def.buildTicks || 1;
      if (o.building > 0) {
        const f = 1 - Math.min(1, o.building / maxB);
        g.globalAlpha = 0.45 + f * 0.4;
        drawOrgan(g, o.type, x, y, 0.55 + f * 0.45, time, def.color);
        g.globalAlpha = 1;
        g.strokeStyle = '#ffd0ee'; g.lineWidth = 0.07;
        g.beginPath(); g.arc(x, y, 0.47, -Math.PI / 2, -Math.PI / 2 + f * TAU); g.stroke();
      } else if (!o.connected) {
        g.globalAlpha = 0.55;
        drawOrgan(g, o.type, x, y, 1, 0, '#7d6c78');
        g.globalAlpha = 1;
      } else {
        // les organes de traitement s'animent au rythme de leur débit réel
        const tk = def.maxRate ? time * (0.15 + ((o.actual || 0) / def.maxRate) * 1.6) : time;
        if (sp && sp.get(o.type, def.color, tk + o.id, ta)) {
          // lutin pré-rendu, posé sur le pixel (voir OrganSprites)
          const S = sp.size;
          const px = Math.round(ta * x + te - S / 2), py = Math.round(ta * y + tf - S / 2);
          g.drawImage(sp.canvas!, sp.sx, sp.sy, S, S, (px - te) / ta, (py - tf) / ta, S / ta, S / ta);
        } else drawOrgan(g, o.type, x, y, 1, tk + o.id, def.color);
      }
      if (def.maxRate && o.building <= 0 && this.zoomNow >= 11) {
        // voyant d'état des organes de traitement : vert actif, orange ralenti, gris à l'arrêt, rouge coupé
        const rate = o.rate === undefined ? def.maxRate : o.rate, actual = o.actual || 0;
        g.fillStyle = !o.connected || o.idle === 'coupe' ? '#ff6b4a' : rate <= 0 ? '#8a7a86' : actual < rate - 0.05 ? '#ffb45c' : '#8fd14f';
        g.strokeStyle = OUTLINE; g.lineWidth = 0.045;
        g.beginPath(); g.arc(x + 0.36, y - 0.36, 0.11, 0, TAU); g.fill(); g.stroke();
      }
      if (o.hp < o.maxHp) this.bar(x, y - 0.62, 0.9, o.hp / o.maxHp, false);
      if (ov.rangeOrgan === o.id && def.range) this.range(x, y, def.range, def.color);
      const sector = def.sector ? organSector(state, o.type) : 0;
      if (sector > 0) {
        if (ov.rangeOrgan === o.id) this.zone(x, y, sector, true);
        else if (o.connected) { if (!sectors) sectors = new Path2D(); sectors.moveTo(x + sector, y); sectors.arc(x, y, sector, 0, TAU); }
      }
    }
    if (sectors) {
      // contour très discret du secteur de chaque nodule
      g.strokeStyle = 'rgba(255,170,215,0.2)'; g.lineWidth = 0.06;
      g.setLineDash([0.5, 0.5]);
      g.stroke(sectors);
      g.setLineDash([]);
    }
  }

  /** Zone d'influence d'un nodule : un voile plein et léger, pas un cercle de tir. */
  private zone(x: number, y: number, r: number, ok: boolean): void {
    const g = this.g;
    const grad = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    grad.addColorStop(0, ok ? 'rgba(255,143,192,0.05)' : 'rgba(255,90,60,0.05)');
    grad.addColorStop(1, ok ? 'rgba(255,143,192,0.2)' : 'rgba(255,90,60,0.2)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = ok ? 'rgba(255,190,225,0.75)' : 'rgba(255,120,90,0.75)'; g.lineWidth = 0.07;
    g.stroke();
  }

  private range(x: number, y: number, r: number, col: string): void {
    const g = this.g;
    g.fillStyle = 'rgba(255,255,255,0.045)';
    g.strokeStyle = col; g.lineWidth = 0.06;
    g.setLineDash([0.3, 0.22]);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
    g.setLineDash([]);
  }

  private bar(x: number, y: number, w: number, f: number, human: boolean): void {
    const g = this.g;
    f = Math.max(0, Math.min(1, f));
    g.fillStyle = 'rgba(8,4,8,0.85)';
    g.fillRect(x - w / 2 - 0.03, y - 0.03, w + 0.06, 0.16);
    g.fillStyle = human ? '#5fb0ff' : f > 0.5 ? '#8fd14f' : f > 0.25 ? '#f0b64a' : '#ff6b4a';
    g.fillRect(x - w / 2, y, w * f, 0.1);
  }

  // ------------------------------------------------------------ unités
  private dir(id: number, x: number, y: number, px: number | undefined, py: number | undefined): number {
    if (px !== undefined && py !== undefined) {
      const dx = x - px, dy = y - py;
      if (dx * dx + dy * dy > 1e-6) { const a = Math.atan2(dy, dx); this.facing.set(id, a); return a; }
    }
    return this.facing.get(id) ?? 0;
  }

  private drawUnits(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay): void {
    const g = this.g, a = ov.alpha;
    if (this.facing.size > 4000) this.facing.clear();
    const pos = (id: number, x: number, y: number): [number, number, number] => {
      const px = ov.prevX.get(id), py = ov.prevY.get(id);
      const ang = this.dir(id, x, y, px, py);
      if (px === undefined || py === undefined || Math.abs(x - px) > 2 || Math.abs(y - py) > 2) return [x, y, ang];
      return [px + (x - px) * a, py + (y - py) * a, ang];
    };
    for (const o of state.outposts.values()) {
      if (o.x < x0 - 5 || o.x > x1 + 5 || o.y < y0 - 5 || o.y > y1 + 5) continue;
      const ox = Number.isInteger(o.x) ? o.x + 0.5 : o.x, oy = Number.isInteger(o.y) ? o.y + 0.5 : o.y;
      if (o.kind === 'forteresse') {
        let broke = this.shieldSeen.get(o.id);
        if (o.shielded) { if (broke !== -1) this.shieldSeen.set(o.id, -1); broke = -1; }
        else if (broke === -1) { broke = time; this.shieldSeen.set(o.id, time); }
        const sh = broke !== undefined && broke >= 0 ? (time - broke) / 1.4 : -1;
        drawForteresse(g, ox, oy, 1, time, !!o.shielded, sh);
        this.bar(ox, oy - 4, 5, o.hp / o.maxHp, true);
      } else if (o.kind === 'bastion') {
        drawBastion(g, ox, oy, 1, time);
        this.bar(ox, oy - 2.5, 3.4, o.hp / o.maxHp, true);
      } else if (o.special === 'antenne') {
        drawAntenne(g, ox, oy, 1, o.level, time);
        if (o.hp < o.maxHp) this.bar(ox, oy - 2.3, 2.2, o.hp / o.maxHp, true);
      } else {
        drawOutpost(g, ox, oy, 1, o.level, time);
        if (o.hp < o.maxHp) this.bar(ox, oy - 1.75, 2.2, o.hp / o.maxHp, true);
      }
    }
    if (this.zoomNow < 15 || (this.lowDetail && state.humans.size + state.creatures.size > 120 && this.zoomNow < 26)) { this.drawUnitsFar(state, x0, y0, x1, y1, ov); return; }
    for (const an of state.animals.values()) {
      if (an.x < x0 - 1 || an.x > x1 + 1 || an.y < y0 - 1 || an.y > y1 + 1) continue;
      const [x, y, ang] = pos(an.id, an.x, an.y);
      const moving = ov.prevX.get(an.id) !== an.x || ov.prevY.get(an.id) !== an.y;
      drawAnimal(g, an.type, x, y, 1, ang, moving ? time : 0, ANIMALS[an.type].color);
    }
    for (const c of state.creatures.values()) {
      if (c.x < x0 - 1 || c.x > x1 + 1 || c.y < y0 - 1 || c.y > y1 + 1) continue;
      const [x, y, ang] = pos(c.id, c.x, c.y);
      drawCreature(g, c.type, x, y, 1, ang, time, CREATURES[c.type].color);
      if (c.hp < c.maxHp) this.bar(x, y - (c.type === 'colosse' ? 1.35 : 0.6), c.type === 'colosse' ? 2 : 0.7, c.hp / c.maxHp, false);
    }
    // humains : un socle clair sous chaque unité au sol les détache du terrain
    const list: Human[] = [], hx: number[] = [], hy: number[] = [], ha: number[] = [];
    const socle = new Path2D();
    for (const h of state.humans.values()) {
      if (h.x < x0 - 3 || h.x > x1 + 3 || h.y < y0 - 3 || h.y > y1 + 3) continue;
      const [x, y, ang] = pos(h.id, h.x, h.y);
      list.push(h); hx.push(x); hy.push(y); ha.push(ang);
      if (h.type === 'titan' || HUMANS[h.type].flying) continue;
      const r = h.type === 'marcheur' ? 0.82 : 0.44;
      socle.moveTo(x + r, y + 0.04); socle.ellipse(x, y + 0.04, r, r * 0.86, 0, 0, TAU);
    }
    if (list.length) {
      g.fillStyle = 'rgba(120,190,255,0.16)'; g.fill(socle);
      g.strokeStyle = 'rgba(170,220,255,0.6)'; g.lineWidth = 0.035; g.stroke(socle);
    }
    for (let i = 0; i < list.length; i++) {
      const h = list[i], x = hx[i], y = hy[i];
      drawHuman(g, h.type, x, y, 1, ha[i], time, HUMANS[h.type].color);
      if (h.type === 'titan') this.bar(x, y - 1.85, 2.8, h.hp / h.maxHp, true);
      else if (h.hp < h.maxHp) { const big = h.type === 'marcheur' || h.type === 'barge'; this.bar(x, y - (big ? 0.95 : 0.55), big ? 1.2 : 0.6, h.hp / h.maxHp, true); }
    }
  }

  /** Vue éloignée : une forme simple par unité, regroupées par couleur. */
  private drawUnitsFar(state: GameState, x0: number, y0: number, x1: number, y1: number, ov: Overlay): void {
    const g = this.g, a = ov.alpha;
    const batch = new Map<string, Path2D>();
    const get = (col: string): Path2D => { let p = batch.get(col); if (!p) { p = new Path2D(); batch.set(col, p); } return p; };
    const lerp = (id: number, x: number, y: number): [number, number] => {
      const px = ov.prevX.get(id), py = ov.prevY.get(id);
      if (px === undefined || py === undefined || Math.abs(x - px) > 2 || Math.abs(y - py) > 2) return [x, y];
      return [px + (x - px) * a, py + (y - py) * a];
    };
    for (const an of state.animals.values()) {
      if (an.x < x0 - 1 || an.x > x1 + 1 || an.y < y0 - 1 || an.y > y1 + 1) continue;
      const [x, y] = lerp(an.id, an.x, an.y);
      get(ANIMALS[an.type].color).rect(x - 0.24, y - 0.16, 0.48, 0.32);
    }
    for (const c of state.creatures.values()) {
      if (c.x < x0 - 1 || c.x > x1 + 1 || c.y < y0 - 1 || c.y > y1 + 1) continue;
      const [x, y] = lerp(c.id, c.x, c.y);
      const r = c.type === 'colosse' ? 1.1 : c.type === 'broyeur' ? 0.5 : 0.3;
      const p = get(CREATURES[c.type].color);
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
    }
    for (const h of state.humans.values()) {
      if (h.x < x0 - 2 || h.x > x1 + 2 || h.y < y0 - 2 || h.y > y1 + 2) continue;
      const [x, y] = lerp(h.id, h.x, h.y);
      const titan = h.type === 'titan';
      const r = titan ? 1.5 : h.type === 'marcheur' || h.type === 'barge' ? 0.6 : 0.34;
      const p = get(HUMANS[h.type].color);
      p.moveTo(x, y - r); p.lineTo(x + r, y); p.lineTo(x, y + r); p.lineTo(x - r, y); p.closePath();
      if (titan) { const q = get('#ff7a3c'); q.moveTo(x + 0.5, y); q.arc(x, y, 0.5, 0, TAU); }
    }
    g.strokeStyle = '#0a0a10'; g.lineWidth = 0.09;
    for (const [col, p] of batch) { g.fillStyle = col; g.stroke(p); g.fill(p); }
  }

  // ------------------------------------------------------------ effets
  private drawFx(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number): void {
    const g = this.g;
    g.lineCap = 'round';
    // beaucoup de tirs à la fois : deux tracés groupés au lieu d'un trait par tir
    const batch = this.lowDetail || state.fx.length > 80;
    // tracés créés seulement s'il y a des tirs (rien d'alloué dans une image calme)
    let tirH: Path2D | null = null, tirO: Path2D | null = null;
    for (const f of state.fx) {
      let max = this.fxMax.get(f);
      if (max === undefined) {
        max = Math.max(1, f.ttl); this.fxMax.set(f, max);
        if (f.kind === 'mort') {
          if (this.stains.length >= 160) this.stains.shift();
          this.stains.push({ x: f.x1, y: f.y1, t: time, humain: f.humain, big: max >= 18 });
        }
      }
      if ((f.x1 < x0 - 4 && f.x2 < x0 - 4) || (f.x1 > x1 + 4 && f.x2 > x1 + 4) || (f.y1 < y0 - 4 && f.y2 < y0 - 4) || (f.y1 > y1 + 4 && f.y2 > y1 + 4)) continue;
      const a = Math.max(0, Math.min(1, f.ttl / max));
      switch (f.kind) {
        case 'tir': {
          if (f.humain && max >= 20) { this.drawShell(f, a); break; }
          if (batch) {
            if (!tirH) { tirH = new Path2D(); tirO = new Path2D(); }
            const bp = f.humain ? tirH : tirO!; bp.moveTo(f.x1, f.y1); bp.lineTo(f.x2, f.y2); break;
          }
          g.globalAlpha = a;
          g.strokeStyle = f.humain ? '#ffe2a8' : '#ff8fc0';
          g.lineWidth = f.humain ? 0.07 : 0.09;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
          g.fillStyle = f.humain ? '#ffb45c' : '#ffd0ee';
          g.beginPath(); g.arc(f.x2, f.y2, 0.14, 0, TAU); g.fill();
          break;
        }
        case 'acide': {
          g.globalAlpha = a * 0.7;
          g.strokeStyle = '#d6ff6a'; g.lineWidth = 0.08;
          g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
          g.globalAlpha = a * 0.5;
          g.fillStyle = '#b4e83a';
          const r = 1.2 + (1 - a) * 0.8;
          g.beginPath(); g.arc(f.x2, f.y2, r, 0, TAU); g.fill();
          g.fillStyle = '#e9ffb0';
          g.beginPath();
          g.arc(f.x2 + 0.5, f.y2 - 0.3, 0.22, 0, TAU);
          g.arc(f.x2 - 0.6, f.y2 + 0.4, 0.3, 0, TAU);
          g.fill();
          break;
        }
        case 'flamme': {
          const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
          if (dx * dx + dy * dy < 0.01) { this.drawFireball(f.x1, f.y1, a); break; }
          for (let i = 1; i <= 5; i++) {
            const k = i / 5;
            const wob = Math.sin(f.ttl * 2.1 + i * 1.7) * 0.12;
            g.globalAlpha = a * (0.75 - k * 0.3);
            g.fillStyle = i < 3 ? '#ffe08a' : i < 5 ? '#ff9a3c' : '#e8502a';
            g.beginPath(); g.arc(f.x1 + dx * k - dy * wob * k, f.y1 + dy * k + dx * wob * k, 0.12 + k * 0.3, 0, TAU); g.fill();
          }
          break;
        }
        case 'mort': {
          // éclair bref, anneau de choc, éclats qui s'écartent
          const k = max >= 18 ? 2.2 : 1;
          const d = (1 - a) * 0.95 + 0.1;
          if (a > 0.6) {
            g.globalAlpha = (a - 0.6) * 2.2;
            g.fillStyle = f.humain ? '#fff3d6' : '#ffe0f4';
            g.beginPath(); g.arc(f.x1, f.y1, 0.42 * k, 0, TAU); g.fill();
          }
          g.globalAlpha = a;
          g.fillStyle = f.humain ? '#ffb45c' : '#ff4fa8';
          g.beginPath();
          for (let i = 0; i < 9; i++) {
            const an = (i * TAU) / 9 + f.x1 * 3;
            const rr = d * k * (0.6 + (i % 3) * 0.3);
            const X = f.x1 + Math.cos(an) * rr, Y = f.y1 + Math.sin(an) * rr;
            const pr = (0.1 * a + 0.03) * (f.humain ? 1 : 1.3);
            g.moveTo(X + pr, Y); g.arc(X, Y, pr, 0, TAU);
          }
          g.fill();
          g.strokeStyle = f.humain ? '#9fd0ff' : '#ffd0ee'; g.lineWidth = 0.05 + a * 0.06;
          g.beginPath(); g.arc(f.x1, f.y1, d * 0.85 * k, 0, TAU); g.stroke();
          break;
        }
        case 'morsure': {
          g.globalAlpha = a;
          g.strokeStyle = '#ffd0ee'; g.lineWidth = 0.09;
          const o = a * 0.5;
          g.beginPath(); g.arc(f.x2, f.y2 - o * 0.3, 0.3, Math.PI * (1.1 - o * 0.2), Math.PI * (1.9 + o * 0.2)); g.stroke();
          g.beginPath(); g.arc(f.x2, f.y2 + o * 0.3, 0.3, Math.PI * (0.1 - o * 0.2), Math.PI * (0.9 + o * 0.2)); g.stroke();
          break;
        }
        case 'absorbe': {
          g.globalAlpha = a * 0.9;
          g.strokeStyle = '#d8ffb0'; g.lineWidth = 0.07;
          g.beginPath(); g.arc(f.x1, f.y1, 0.15 + a * 0.5, 0, TAU); g.stroke();
          if (Math.abs(f.x2 - f.x1) + Math.abs(f.y2 - f.y1) > 0.2) {
            g.strokeStyle = '#ff9ac6';
            g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
          }
          break;
        }
      }
    }
    g.globalAlpha = 1;
    if (tirH && tirO) {
      g.lineWidth = 0.07; g.strokeStyle = '#ffe2a8'; g.stroke(tirH);
      g.lineWidth = 0.09; g.strokeStyle = '#ff8fc0'; g.stroke(tirO);
    }
  }

  /** Obus d'artilleur : trajectoire en cloche du tireur vers l'impact, ombre au sol, éclat à l'arrivée. */
  private drawShell(f: Fx, a: number): void {
    const g = this.g;
    const p = 1 - a;
    const dx = f.x2 - f.x1, dy = f.y2 - f.y1;
    const d = Math.hypot(dx, dy);
    if (p < 0.88) {
      const q = p / 0.88;
      const lift = Math.sin(q * Math.PI) * Math.min(3, 0.35 * d + 0.5);
      const x = f.x1 + dx * q, y = f.y1 + dy * q;
      g.globalAlpha = 0.28; g.strokeStyle = '#ffe2a8'; g.lineWidth = 0.04;
      g.setLineDash([0.18, 0.22]);
      g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.3; g.fillStyle = '#000';
      g.beginPath(); g.ellipse(x, y, 0.2, 0.12, 0, 0, TAU); g.fill();
      g.globalAlpha = 1;
      for (let i = 3; i >= 1; i--) {
        const qq = Math.max(0, q - i * 0.04);
        const l2 = Math.sin(qq * Math.PI) * Math.min(3, 0.35 * d + 0.5);
        g.globalAlpha = 0.18 * (4 - i); g.fillStyle = '#ffb45c';
        g.beginPath(); g.arc(f.x1 + dx * qq, f.y1 + dy * qq - l2, 0.13, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#fff1d0'; g.strokeStyle = '#7a3a10'; g.lineWidth = 0.05;
      g.beginPath(); g.arc(x, y - lift, 0.2, 0, TAU); g.fill(); g.stroke();
    } else {
      const k = (p - 0.88) / 0.12;
      g.globalAlpha = 1 - k; g.fillStyle = '#ffb45c';
      g.beginPath(); g.arc(f.x2, f.y2, 0.3 + k * 1.1, 0, TAU); g.fill();
      g.strokeStyle = '#fff1d0'; g.lineWidth = 0.08;
      g.beginPath(); g.arc(f.x2, f.y2, 0.5 + k * 1.4, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
  }

  /** Boule de feu du sapeur : noyau blanc, couronne orange, anneau de choc qui s'élargit. */
  private drawFireball(x: number, y: number, a: number): void {
    const g = this.g;
    const k = 1 - a;
    const r = 0.5 + k * 1.5;
    g.globalAlpha = Math.min(1, a * 1.6) * 0.85; g.fillStyle = '#e8502a';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.globalAlpha = Math.min(1, a * 1.6); g.fillStyle = '#ff9a3c';
    g.beginPath(); g.arc(x, y, r * 0.72, 0, TAU); g.fill();
    g.fillStyle = '#ffe08a';
    g.beginPath(); g.arc(x, y, r * 0.42, 0, TAU); g.fill();
    if (a > 0.5) { g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(x, y, r * 0.2, 0, TAU); g.fill(); }
    g.globalAlpha = a; g.strokeStyle = '#ffd9a0'; g.lineWidth = 0.08 + a * 0.06;
    g.beginPath(); g.arc(x, y, r * 1.25, 0, TAU); g.stroke();
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------ aperçus des outils
  private drawOverlay(state: GameState, ov: Overlay, time: number): void {
    const g = this.g;
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (ov.removeKeys || ov.removeOrgan) {
      if (ov.removeKeys && ov.removeKeys.length) {
        const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
        g.strokeStyle = 'rgba(255,90,60,0.85)'; g.lineWidth = 0.5;
        g.beginPath();
        for (const k of ov.removeKeys) {
          const s = state.segments.get(k);
          if (!s) continue;
          g.moveTo(s.x + 0.5, s.y + 0.5);
          if (s.parent === -1) g.lineTo(Math.max(bx - this.br, Math.min(bx + this.br, s.x + 0.5)), Math.max(by - this.br, Math.min(by + this.br, s.y + 0.5)));
          else g.lineTo(tkeyX(s.parent) + 0.5, tkeyY(s.parent) + 0.5);
        }
        g.stroke();
      }
      const o = ov.removeOrgan ? state.organs.get(ov.removeOrgan) : undefined;
      if (o) {
        g.fillStyle = 'rgba(255,90,60,0.45)'; g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.08;
        g.fillRect(o.x, o.y, 1, 1); g.strokeRect(o.x, o.y, 1, 1);
      }
    }
    const joinKey = ov.plan ? (ov.plan as { join?: number }).join : undefined;
    if (ov.plan && ov.planFrom && (ov.plan.path.length || joinKey !== undefined)) {
      const ok = ov.plan.ok;
      const path = ov.plan.path;
      const jx = joinKey !== undefined ? tkeyX(joinKey) + 0.5 : 0, jy = joinKey !== undefined ? tkeyY(joinKey) + 0.5 : 0;
      const trace = (): void => {
        g.beginPath();
        g.moveTo(ov.planFrom!.x + 0.5, ov.planFrom!.y + 0.5);
        for (const p of path) g.lineTo(p.x + 0.5, p.y + 0.5);
        if (joinKey !== undefined) g.lineTo(jx, jy);
      };
      g.strokeStyle = 'rgba(10,4,10,0.6)'; g.lineWidth = 0.36; trace(); g.stroke();
      g.strokeStyle = ok ? 'rgba(255,150,200,0.9)' : 'rgba(255,90,60,0.9)';
      g.lineWidth = 0.2;
      g.setLineDash([0.34, 0.3]); g.lineDashOffset = -time * 1.6;
      trace(); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
      const col = ok ? '#ffd0ee' : '#ff6b4a';
      if (joinKey !== undefined) {
        // jonction : une agrafe sur le segment visé, deux anneaux qui se resserrent
        const pr = 0.5 + ((time * 1.4) % 1) * 0.35;
        g.strokeStyle = '#1a0b10'; g.lineWidth = 0.2;
        g.beginPath(); g.arc(jx, jy, 0.46, 0, TAU); g.stroke();
        g.strokeStyle = ok ? '#9dff8a' : '#ff6b4a'; g.lineWidth = 0.1;
        g.beginPath(); g.arc(jx, jy, 0.46, 0, TAU); g.stroke();
        g.globalAlpha = 1 - (pr - 0.5) / 0.35;
        g.lineWidth = 0.06;
        g.beginPath(); g.arc(jx, jy, 1.35 - pr, 0, TAU); g.stroke();
        g.globalAlpha = 1;
        g.lineWidth = 0.09; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(jx - 0.2, jy - 0.2); g.lineTo(jx + 0.2, jy + 0.2);
        g.moveTo(jx + 0.2, jy - 0.2); g.lineTo(jx - 0.2, jy + 0.2);
        if (ok) { g.strokeStyle = '#eaffe0'; }
        g.stroke();
      } else {
        const e = path[path.length - 1];
        g.fillStyle = col;
        g.beginPath(); g.arc(e.x + 0.5, e.y + 0.5, 0.2, 0, TAU); g.fill();
      }
      g.strokeStyle = col; g.lineWidth = 0.06;
      g.beginPath(); g.arc(ov.planFrom.x + 0.5, ov.planFrom.y + 0.5, 0.42, 0, TAU); g.stroke();
    }
    if (this.joins.length) {
      // soudure réussie : éclat vert qui s'ouvre
      while (this.joins.length && time - this.joins[0].t > 0.9) this.joins.shift();
      for (const j of this.joins) {
        const a = (time - j.t) / 0.9;
        if (a < 0 || a > 1) continue;
        g.globalAlpha = 1 - a;
        g.strokeStyle = '#c8ffb0'; g.lineWidth = 0.16 * (1 - a) + 0.04;
        g.beginPath(); g.arc(j.x, j.y, 0.3 + a * 1.6, 0, TAU); g.stroke();
        g.fillStyle = '#eaffe0';
        g.beginPath(); g.arc(j.x, j.y, 0.28 * (1 - a), 0, TAU); g.fill();
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const an = (i * TAU) / 6 + 0.4, d = 0.4 + a * 1.2;
          g.moveTo(j.x + Math.cos(an) * d + 0.06, j.y + Math.sin(an) * d); g.arc(j.x + Math.cos(an) * d, j.y + Math.sin(an) * d, 0.06, 0, TAU);
        }
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (this.hits.length) {
      // coups reçus et pertes : rouge, pour qu'on voie d'un coup d'œil où ça fait mal
      const LOST = 6, HIT = 0.45;
      if (time - this.hits[0].t > LOST) this.hits = this.hits.filter((q) => time - q.t <= (q.lost ? LOST : HIT));
      g.lineCap = 'round';
      for (const q of this.hits) {
        const age = time - q.t;
        if (age < 0) continue;
        if (q.lost) {
          if (age > LOST) continue;
          const a = age / LOST;
          g.globalAlpha = a < 0.75 ? 1 : (1 - a) / 0.25;
          if (age < 0.7) {
            const e = age / 0.7;
            g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.14 * (1 - e) + 0.03;
            g.beginPath(); g.arc(q.x, q.y, 0.4 + e * 1.5, 0, TAU); g.stroke();
          }
          const r = 0.3;
          g.strokeStyle = '#1a0606'; g.lineWidth = 0.22;
          g.beginPath(); g.moveTo(q.x - r, q.y - r); g.lineTo(q.x + r, q.y + r); g.moveTo(q.x + r, q.y - r); g.lineTo(q.x - r, q.y + r); g.stroke();
          g.strokeStyle = '#ff6b4a'; g.lineWidth = 0.12;
          g.beginPath(); g.moveTo(q.x - r, q.y - r); g.lineTo(q.x + r, q.y + r); g.moveTo(q.x + r, q.y - r); g.lineTo(q.x - r, q.y + r); g.stroke();
        } else if (age <= HIT) {
          const a = age / HIT;
          g.globalAlpha = 1 - a;
          g.strokeStyle = '#ff5a3c'; g.lineWidth = 0.1;
          g.beginPath(); g.arc(q.x, q.y, 0.42 + a * 0.35, 0, TAU); g.stroke();
          g.fillStyle = 'rgba(255,90,60,0.35)';
          g.beginPath(); g.arc(q.x, q.y, 0.42, 0, TAU); g.fill();
        }
      }
      g.globalAlpha = 1;
    }
    if (ov.brainRange) this.range(state.brain.x + 0.5, state.brain.y + 0.5, lashRange(state), '#ff8fc0');
    if (ov.rangeAt) this.range(ov.rangeAt.x, ov.rangeAt.y, ov.rangeAt.r, '#5fb0ff');
    if (ov.originBrain) {
      // départ choisi : le cerveau entier, anneau pulsant
      const r = (brainR(state) + 0.5) * 1.2 + 0.25 + Math.sin(time * 6) * 0.09;
      const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
      g.setLineDash([0.5, 0.3]); g.lineDashOffset = -time * 1.5;
      g.strokeStyle = '#1a0b10'; g.lineWidth = 0.2;
      g.beginPath(); g.arc(bx, by, r, 0, TAU); g.stroke();
      g.strokeStyle = '#ffd0ee'; g.lineWidth = 0.1;
      g.beginPath(); g.arc(bx, by, r, 0, TAU); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
    } else if (ov.origin || ov.armed) {
      if (!ov.origin && ov.armed) {
        const r = 0.62 + Math.sin(time * 9) * 0.08;
        g.strokeStyle = '#1a0b10'; g.lineWidth = 0.18;
        g.beginPath(); g.arc(ov.armed.x + 0.5, ov.armed.y + 0.5, r, 0, TAU); g.stroke();
        g.strokeStyle = '#9dff8a'; g.lineWidth = 0.09;
        g.beginPath(); g.arc(ov.armed.x + 0.5, ov.armed.y + 0.5, r, 0, TAU); g.stroke();
      }
    }
    if (ov.goal) {
      // halo de l'objectif : deux anneaux qui respirent
      const gx = ov.goal.x + 0.5, gy = ov.goal.y + 0.5;
      const p = (time * 0.9) % 1;
      g.strokeStyle = 'rgba(20,30,8,0.7)'; g.lineWidth = 0.2;
      g.beginPath(); g.arc(gx, gy, 0.9, 0, TAU); g.stroke();
      g.strokeStyle = '#d6ff6a'; g.lineWidth = 0.1;
      g.setLineDash([0.35, 0.25]); g.lineDashOffset = -time;
      g.beginPath(); g.arc(gx, gy, 0.9, 0, TAU); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
      g.globalAlpha = 1 - p;
      g.lineWidth = 0.07;
      g.beginPath(); g.arc(gx, gy, 0.9 + p * 1.4, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    if (ov.origin && !ov.originBrain) {
      const r = 0.5 + Math.sin(time * 6) * 0.06;
      g.strokeStyle = '#1a0b10'; g.lineWidth = 0.16;
      g.beginPath(); g.arc(ov.origin.x + 0.5, ov.origin.y + 0.5, r, 0, TAU); g.stroke();
      g.strokeStyle = '#ffd0ee'; g.lineWidth = 0.08;
      g.beginPath(); g.arc(ov.origin.x + 0.5, ov.origin.y + 0.5, r, 0, TAU); g.stroke();
    }
    if (ov.hover) {
      const h = ov.hover;
      if (ov.organ) {
        const ok = !!ov.organCheck && ov.organCheck.ok;
        const def = ORGANS[ov.organ];
        g.fillStyle = ok ? 'rgba(143,209,79,0.22)' : 'rgba(255,90,60,0.25)';
        g.strokeStyle = ok ? '#8fd14f' : '#ff6b4a'; g.lineWidth = 0.07;
        g.fillRect(h.x, h.y, 1, 1); g.strokeRect(h.x, h.y, 1, 1);
        g.globalAlpha = ok ? 0.8 : 0.45;
        drawOrgan(g, ov.organ, h.x + 0.5, h.y + 0.5, 1, time, def.color);
        g.globalAlpha = 1;
        if (def.range) this.range(h.x + 0.5, h.y + 0.5, def.range, ok ? def.color : '#ff6b4a');
        if (def.sector && organSector(state, ov.organ) > 0) this.zone(h.x + 0.5, h.y + 0.5, organSector(state, ov.organ), ok);
      } else {
        g.strokeStyle = 'rgba(255,230,245,0.35)'; g.lineWidth = 0.05;
        g.strokeRect(h.x + 0.04, h.y + 0.04, 0.92, 0.92);
      }
    }
  }

  /**
   * Route de l'assaut annoncé : pointillé bleu froid qui défile dans le sens de la marche,
   * anneau sur le bastion d'où il part, et zones conseillées pour poser une défense.
   * Le tracé n'est reconstruit que si routeVersion change.
   */
  private drawRoute(state: GameState, ov: Overlay, time: number): void {
    const g = this.g;
    let ver = -1;
    try { ver = routeVersion(state); } catch { return; }
    if (ver !== this.routeVer) {
      this.routeVer = ver;
      let pts: Pt[] = [];
      try { pts = assaultRoute(state); } catch { pts = []; }
      this.routeLen = pts.length;
      if (pts.length > 1) {
        const p = new Path2D();
        p.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].y);
        this.routePath = p;
      } else this.routePath = null;
      this.spotsKey = '';
    }
    // zones conseillées : là où la route entre sur le tapis, puis deux points plus près du cerveau
    const sk = ver + ':' + state.tapis.size;
    if (sk !== this.spotsKey) {
      this.spotsKey = sk;
      const spots: Pt[] = [];
      let pts: Pt[] = [];
      try { pts = assaultRoute(state); } catch { pts = []; }
      const R = brainR(state) + 1;
      // la route est échantillonnée toutes les 3 tuiles : on la parcourt tuile par tuile
      const dense: Pt[] = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
        for (let k = 0; k < n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
      }
      for (const p of dense) {
        if (spots.length >= 3) break;
        const tx = Math.floor(p.x), ty = Math.floor(p.y);
        if (!state.tapis.has(tkey(tx, ty))) continue;
        if (state.organAt.has(tkey(tx, ty)) || state.segments.has(tkey(tx, ty))) continue;
        if (Math.abs(tx - state.brain.x) <= R && Math.abs(ty - state.brain.y) <= R) continue;
        const last = spots[spots.length - 1];
        if (last && Math.hypot(last.x - p.x, last.y - p.y) < 4) continue;
        spots.push({ x: tx, y: ty });
      }
      this.routeSpots = spots;
    }
    if (ov.showRoute && this.routePath) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(8,16,30,0.45)'; g.lineWidth = Math.max(0.2, 3.2 / this.zoomNow);
      g.stroke(this.routePath);
      g.strokeStyle = 'rgba(150,205,255,0.85)'; g.lineWidth = Math.max(0.11, 1.7 / this.zoomNow);
      const d = Math.max(0.45, 7 / this.zoomNow);
      g.setLineDash([d, d * 1.25]); g.lineDashOffset = -time * 0.9;
      g.stroke(this.routePath);
      g.setLineDash([]); g.lineDashOffset = 0;
      // le bastion d'où part l'assaut
      const src = state.waves.src ? state.outposts.get(state.waves.src) : undefined;
      if (src) {
        const p = (time * 0.8) % 1;
        const r = src.kind === 'forteresse' ? 3.9 : src.kind === 'bastion' ? 2.6 : 1.9;
        g.strokeStyle = 'rgba(150,205,255,0.95)'; g.lineWidth = 0.12;
        g.beginPath(); g.arc(src.x + 0.5, src.y + 0.5, r, 0, TAU); g.stroke();
        g.globalAlpha = 1 - p; g.lineWidth = 0.08;
        g.beginPath(); g.arc(src.x + 0.5, src.y + 0.5, r + p * 1.6, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
    }
    if (ov.routeHints && this.routeSpots.length) {
      // filigrane : où la défense croisera la colonne
      for (let i = 0; i < this.routeSpots.length; i++) {
        const s = this.routeSpots[i];
        g.fillStyle = 'rgba(150,205,255,0.10)';
        g.strokeStyle = 'rgba(190,225,255,0.7)'; g.lineWidth = 0.06;
        g.setLineDash([0.3, 0.25]);
        g.beginPath(); g.arc(s.x + 0.5, s.y + 0.5, 1.5, 0, TAU); g.fill(); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(210,235,255,0.85)';
        g.beginPath(); g.arc(s.x + 0.5, s.y + 0.5, 0.14, 0, TAU); g.fill();
      }
    }
  }

  /** Zone libre de l'écran (pixels) : ce que l'interface laisse voir. Repli si elle n'est pas encore mesurée. */
  private freeRect(cam: Camera, ov: Overlay): { l: number; t: number; r: number; b: number } {
    const f = ov.free;
    if (f && f.r - f.l > 60 && f.b - f.t > 60) return f;
    return { l: 16, t: ov.safeTop + 16, r: cam.w - 16, b: cam.h - ov.safeBottom - 16 };
  }

  /** Point du pourtour du rectangle d'abscisse curviligne s (0 en haut à gauche, sens horaire). */
  private perimeter(f: { l: number; t: number; r: number; b: number }, s: number): { x: number; y: number; side: boolean } {
    const W = f.r - f.l, H = f.b - f.t, P = 2 * (W + H);
    s = ((s % P) + P) % P;
    if (s < W) return { x: f.l + s, y: f.t, side: false };
    s -= W;
    if (s < H) return { x: f.r, y: f.t + s, side: true };
    s -= H;
    if (s < W) return { x: f.r - s, y: f.b, side: false };
    s -= W;
    return { x: f.l, y: f.b - s, side: true };
  }

  /**
   * Repères au bord de l'écran, au plus trois : l'assaut annoncé (orange), l'attaque en cours,
   * l'objectif courant et les bastions ou la forteresse hors de la vue (bleu), chacun avec sa
   * distance en cases. Ils sont posés sur le rectangle de la zone libre (écran moins le HUD et la
   * barre du bas), à l'endroit où le rayon du centre de la zone libre vers la cible le coupe.
   * L'interface s'en sert pour amener la caméra (arrowHits).
   */
  private drawTargetArrows(state: GameState, cam: Camera, ov: Overlay): void {
    const hits = this.arrowHits;
    hits.length = 0;
    if (state.gameOver) return;
    const g = this.g, w = cam.w;
    const f = this.freeRect(cam, ov);
    const inView = (ox: number, oy: number): boolean => { const sx = cam.sx(ox), sy = cam.sy(oy); return sx >= f.l - 8 && sx <= f.r + 8 && sy >= f.t - 8 && sy <= f.b + 8; };
    interface Mark { d: number; x: number; y: number; col: string; r: number; label: string; wave: boolean; dirx: number; diry: number; hit: boolean }
    const marks: Mark[] = [];
    const cases = (x: number, y: number): number => Math.round(Math.hypot(x - cam.x, y - cam.y));
    // 1. l'assaut annoncé : vers le bastion d'où il part, ou vers la direction annoncée
    let srcId = 0;
    if (ov.showWave) {
      const wv = state.waves;
      const src = wv.src ? state.outposts.get(wv.src) : undefined;
      const col = wv.phase === 'assaut' ? '#ff6b4a' : '#ffb45c';
      if (src) {
        srcId = src.id;
        const ox = src.x + 0.5, oy = src.y + 0.5;
        if (!inView(ox, oy)) marks.push({ d: -1, x: ox, y: oy, col, r: 12, label: 'assaut ' + cases(ox, oy) + ' cases', wave: true, dirx: 0, diry: 0, hit: true });
      } else marks.push({ d: -1, x: cam.x, y: cam.y, col, r: 12, label: 'assaut', wave: true, dirx: Math.cos(wv.dir), diry: Math.sin(wv.dir), hit: false });
    }
    // 2. l'attaque en cours hors de la vue, puis l'objectif
    if (ov.alertAt && !inView(ov.alertAt.x, ov.alertAt.y)) marks.push({ d: 0, x: ov.alertAt.x, y: ov.alertAt.y, col: '#ff6b4a', r: 10, label: 'attaque ' + cases(ov.alertAt.x, ov.alertAt.y) + ' cases', wave: false, dirx: 0, diry: 0, hit: true });
    if (ov.goal && !inView(ov.goal.x + 0.5, ov.goal.y + 0.5)) marks.push({ d: 0.5, x: ov.goal.x + 0.5, y: ov.goal.y + 0.5, col: '#d6ff6a', r: 9, label: 'objectif ' + cases(ov.goal.x + 0.5, ov.goal.y + 0.5) + ' cases', wave: false, dirx: 0, diry: 0, hit: true });
    // 3. les bastions et la forteresse
    const list: Mark[] = [];
    for (const o of state.outposts.values()) {
      if (ov.hideTargets) break;
      if ((o.kind !== 'bastion' && o.kind !== 'forteresse') || o.hp <= 0 || o.id === srcId) continue;
      const ox = o.x + 0.5, oy = o.y + 0.5;
      if (inView(ox, oy)) continue;
      const d = Math.hypot(ox - cam.x, oy - cam.y);
      const fort = o.kind === 'forteresse';
      list.push({ d, x: ox, y: oy, col: fort ? (o.shielded ? '#7fdcff' : '#ff9a3c') : '#5fb0ff', r: fort ? 11 : 9, label: Math.round(d) + ' cases', wave: false, dirx: 0, diry: 0, hit: true });
    }
    list.sort((a, b) => a.d - b.d);
    for (const m of list) {
      // un bastion qui est déjà la cible de l'objectif n'a pas besoin d'un second repère
      if (ov.goal && Math.abs(m.x - ov.goal.x - 0.5) < 2 && Math.abs(m.y - ov.goal.y - 0.5) < 2) continue;
      marks.push(m);
    }
    if (!marks.length) return;
    g.font = '700 10px Figtree, system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const cx = (f.l + f.r) / 2, cy = (f.t + f.b) / 2;
    const perim = 2 * ((f.r - f.l) + (f.b - f.t));
    const taken: number[] = [];
    const time = this.tNow;
    let shown = 0;
    for (const it of marks) {
      if (shown >= 3) break;
      // rayon du centre de la zone libre vers la cible, coupé par le rectangle
      let dx = it.wave && !it.hit ? it.dirx : cam.sx(it.x) - cx, dy = it.wave && !it.hit ? it.diry : cam.sy(it.y) - cy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      let k = Infinity;
      if (dx > 1e-6) k = Math.min(k, (f.r - cx) / dx); else if (dx < -1e-6) k = Math.min(k, (f.l - cx) / dx);
      if (dy > 1e-6) k = Math.min(k, (f.b - cy) / dy); else if (dy < -1e-6) k = Math.min(k, (f.t - cy) / dy);
      if (!isFinite(k)) continue;
      const ex = cx + dx * k, ey = cy + dy * k;
      // abscisse curviligne de ce point, puis glissement le long du bord si la place est prise
      let s = 0;
      { const W = f.r - f.l, H = f.b - f.t;
        if (Math.abs(ey - f.t) < 0.5) s = ex - f.l; else if (Math.abs(ex - f.r) < 0.5) s = W + (ey - f.t); else if (Math.abs(ey - f.b) < 0.5) s = W + H + (f.r - ex); else s = 2 * W + H + (f.b - ey); }
      let p = this.perimeter(f, s);
      for (let tries = 1; tries <= 10; tries++) {
        let clash = false;
        for (let q = 0; q < taken.length; q += 2) if (Math.hypot(p.x - taken[q], p.y - taken[q + 1]) < 52) { clash = true; break; }
        if (!clash) break;
        p = this.perimeter(f, s + (tries % 2 ? 1 : -1) * 56 * Math.ceil(tries / 2));
        if (tries === 10) break;
      }
      void perim;
      shown++;
      taken.push(p.x, p.y);
      const ang = Math.atan2(dy, dx);
      g.save();
      g.translate(p.x, p.y);
      g.globalAlpha = it.wave ? 0.8 + Math.sin(time * 4) * 0.15 : 0.92;
      g.fillStyle = it.col;
      g.strokeStyle = '#0a1420'; g.lineWidth = 2; g.lineJoin = 'round';
      g.beginPath(); g.arc(0, 0, it.r, 0, TAU); g.fill(); g.stroke();
      g.rotate(ang);
      g.fillStyle = '#0a1420';
      g.beginPath(); g.moveTo(it.r - 2, 0); g.lineTo(-3, it.r * 0.62); g.lineTo(-1, 0); g.lineTo(-3, -it.r * 0.62); g.closePath(); g.fill();
      g.restore();
      // étiquette vers l'intérieur de la zone libre, sans sortir de l'écran
      let lw = this.labelW.get(it.label);
      if (lw === undefined) { if (this.labelW.size > 300) this.labelW.clear(); lw = g.measureText(it.label).width; this.labelW.set(it.label, lw); }
      const tw = lw + 10;
      let lx = p.x, ly = p.y;
      if (p.side) lx = p.x + (p.x > cx ? -1 : 1) * (it.r + 5 + tw / 2);
      else ly = p.y + (p.y > cy ? -1 : 1) * (it.r + 11);
      lx = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, lx));
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(10,20,32,0.85)';
      g.fillRect(lx - tw / 2, ly - 8, tw, 16);
      g.fillStyle = it.col;
      g.fillText(it.label, lx, ly + 0.5);
      if (it.hit) hits.push({ sx: p.x, sy: p.y, wx: it.x, wy: it.y });
    }
  }
}

/** clé de tuile, réexportée pour l'interface */
export { tkey };
