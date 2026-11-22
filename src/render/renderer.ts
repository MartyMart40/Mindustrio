/**
 * Rendu du monde sur le canvas principal. Lecture seule de l'état.
 */
import { ANIMALS, CREATURES, HUMANS, ITEMS, ITEM_ORDER, ORGANS, TENTACLE } from '../content/content';
import { CHUNK, tkey, tkeyX, tkeyY } from '../sim/types';
import type { CmdResult, Fx, GameState, GrowthPlan, ItemId, OrganId, Pt } from '../sim/types';
import { Camera } from './camera';
import { ChunkCache, SOL_CSS, hash2 } from './terrain';
import { OUTLINE, drawAnimal, drawCreature, drawHuman, drawNode, drawOrgan, drawOutpost } from './shapes';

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
}

const SEG_W = [0, 0.22, 0.34, 0.48];
const SEG_COL = ['', '#8d3b7c', '#a8407f', '#c2457f'];

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly chunks = new ChunkCache();
  private g: CanvasRenderingContext2D;
  private dpr = 1;
  private fxMax = new WeakMap<Fx, number>();
  private facing = new Map<number, number>();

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

  reset(seed: number): void { this.chunks.reset(seed); this.facing.clear(); }

  draw(state: GameState, cam: Camera, ov: Overlay, time: number): void {
    const g = this.g, z = cam.zoom, dpr = this.dpr;
    if (this.chunks.seed !== state.seed) this.reset(state.seed);
    this.chunks.beginFrame();
    this.chunks.scanTapis(state);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = SOL_CSS;
    g.fillRect(0, 0, cam.w, cam.h);

    // repère monde : une unité = une tuile
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
    const x0 = cam.wx(0), y0 = cam.wy(0), x1 = cam.wx(cam.w), y1 = cam.wy(cam.h);
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK);
    const cx1 = Math.floor(x1 / CHUNK), cy1 = Math.floor(y1 / CHUNK);
    const lod = z < 11;

    // ---- terrain
    g.imageSmoothingEnabled = true;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const tex = this.chunks.terrainTex(state, cx, cy);
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK + 0.03, CHUNK + 0.03);
    }
    // ---- tapis vivant
    g.globalAlpha = 0.9;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const tex = this.chunks.tapisTex(state, cx, cy);
      if (tex) g.drawImage(tex, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
    }
    g.globalAlpha = 1;

    // ---- nœuds de ressources
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = this.chunks.chunk(state, cx, cy);
      const list = this.chunks.nodeList(cx, cy, c);
      const ox = cx * CHUNK, oy = cy * CHUNK;
      for (let n = 0; n < list.length; n++) {
        const i = list[n];
        const kind = c.nodeKind[i];
        if (!kind || c.nodeAmount[i] <= 0) continue;
        const lx = i % CHUNK, ly = (i - lx) / CHUNK;
        const wx = ox + lx, wy = oy + ly;
        if (wx < x0 - 1 || wx > x1 + 1 || wy < y0 - 1 || wy > y1 + 1) continue;
        drawNode(g, kind, wx + 0.5, wy + 0.5, 1, time, hash2(wx, wy, 77));
      }
    }

    this.drawGrowth(state);
    this.drawSegments(state, x0, y0, x1, y1, time, lod);
    this.drawBrain(state, time);
    this.drawOrgans(state, x0, y0, x1, y1, time, ov);
    this.drawUnits(state, x0, y0, x1, y1, time, ov);
    this.drawFx(state, x0, y0, x1, y1);
    this.drawOverlay(state, ov, time);

    // ---- repère écran
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawWaveArrow(state, cam, ov, time);
  }

  // ------------------------------------------------------------ tentacules
  private drawGrowth(state: GameState): void {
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
  }

  private drawSegments(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, lod: boolean): void {
    const g = this.g;
    const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const packets = new Map<ItemId, Path2D>();
    const rooted: number[] = [];
    const hurt: number[] = [];
    for (const s of state.segments.values()) {
      const sx = s.x + 0.5, sy = s.y + 0.5;
      let px: number, py: number;
      if (s.parent === -1) {
        px = Math.max(bx - 1, Math.min(bx + 1, sx)); py = Math.max(by - 1, Math.min(by + 1, sy));
      } else { px = tkeyX(s.parent) + 0.5; py = tkeyY(s.parent) + 0.5; }
      if ((sx < x0 - 2 && px < x0 - 2) || (sx > x1 + 2 && px > x1 + 2) || (sy < y0 - 2 && py < y0 - 2) || (sy > y1 + 2 && py > y1 + 2)) continue;
      const lv = s.level < 1 ? 1 : s.level > 3 ? 3 : s.level;
      const p = paths[s.connected ? lv : 0];
      p.moveTo(sx, sy); p.lineTo(px, py);
      if (s.rooted) rooted.push(sx, sy);
      if (s.hp < s.maxHp) hurt.push(sx, sy, s.hp / s.maxHp);
      if (s.item && s.connected) {
        const mt = TENTACLE.moveTicks[lv] || 1;
        const f = Math.max(0, Math.min(1, s.progress / mt));
        let pp = packets.get(s.item);
        if (!pp) { pp = new Path2D(); packets.set(s.item, pp); }
        const X = sx + (px - sx) * f, Y = sy + (py - sy) * f;
        const r = 0.115 + lv * 0.018;
        pp.moveTo(X + r, Y); pp.arc(X, Y, r, 0, TAU);
      }
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    const breath = 1 + Math.sin(time * 2.4) * 0.05;
    // segments coupés du cerveau
    g.strokeStyle = OUTLINE; g.lineWidth = 0.3; g.stroke(paths[0]);
    g.strokeStyle = '#5c4a58'; g.lineWidth = 0.17; g.stroke(paths[0]);
    for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = OUTLINE; g.lineWidth = SEG_W[lv] * breath + 0.13; g.stroke(paths[lv]); }
    for (let lv = 1; lv <= 3; lv++) { g.strokeStyle = SEG_COL[lv]; g.lineWidth = SEG_W[lv] * breath; g.stroke(paths[lv]); }
    if (!lod) {
      for (let lv = 1; lv <= 3; lv++) {
        g.strokeStyle = 'rgba(255,170,210,0.28)'; g.lineWidth = SEG_W[lv] * 0.3; g.stroke(paths[lv]);
      }
    }
    // ventouses des segments enracinés
    if (rooted.length) {
      g.strokeStyle = '#ff9ac6'; g.lineWidth = 0.07;
      g.fillStyle = 'rgba(194,69,127,0.35)';
      g.beginPath();
      const r = 0.36 + Math.sin(time * 5) * 0.035;
      for (let i = 0; i < rooted.length; i += 2) { g.moveTo(rooted[i] + r, rooted[i + 1]); g.arc(rooted[i], rooted[i + 1], r, 0, TAU); }
      g.fill(); g.stroke();
    }
    // paquets
    g.lineWidth = 0.045; g.strokeStyle = 'rgba(10,5,10,0.85)';
    for (const item of ITEM_ORDER) {
      const pp = packets.get(item);
      if (!pp) continue;
      g.fillStyle = ITEMS[item].color;
      g.fill(pp);
      if (!lod) g.stroke(pp);
    }
    for (let i = 0; i < hurt.length; i += 3) this.bar(hurt[i], hurt[i + 1] - 0.42, 0.7, hurt[i + 2], false);
  }

  private drawBrain(state: GameState, time: number): void {
    const g = this.g, b = state.brain;
    const x = b.x + 0.5, y = b.y + 0.5;
    const pulse = 1 + Math.sin(time * 2.4) * 0.035;
    const glow = g.createRadialGradient(x, y, 0.6, x, y, 3.4);
    glow.addColorStop(0, 'rgba(255,79,180,0.30)');
    glow.addColorStop(1, 'rgba(255,79,180,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill();
    g.fillStyle = OUTLINE;
    g.beginPath(); g.arc(x, y, 1.66 * pulse, 0, TAU); g.fill();
    // lobes
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + 0.2;
      const p = 1 + Math.sin(time * 2.4 - i * 0.7) * 0.05;
      const lx = x + Math.cos(a) * 0.92 * pulse, ly = y + Math.sin(a) * 0.92 * pulse;
      g.fillStyle = i % 2 ? '#8a2f78' : '#a03a80';
      g.beginPath(); g.arc(lx, ly, 0.6 * p, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(23,10,24,0.55)'; g.lineWidth = 0.05; g.stroke();
    }
    const core = g.createRadialGradient(x - 0.25, y - 0.3, 0.1, x, y, 1.15);
    core.addColorStop(0, '#ff9fcf');
    core.addColorStop(0.55, '#d0508f');
    core.addColorStop(1, '#8a2f78');
    g.fillStyle = core;
    g.beginPath(); g.arc(x, y, 1.02 * pulse, 0, TAU); g.fill();
    // sillons
    g.strokeStyle = 'rgba(70,16,60,0.7)'; g.lineWidth = 0.07; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y - 0.95 * pulse);
    g.bezierCurveTo(x + 0.22, y - 0.4, x - 0.22, y + 0.3, x, y + 0.95 * pulse);
    g.moveTo(x - 0.75, y - 0.3); g.quadraticCurveTo(x - 0.4, y - 0.05, x - 0.72, y + 0.35);
    g.moveTo(x + 0.75, y - 0.35); g.quadraticCurveTo(x + 0.4, y, x + 0.7, y + 0.4);
    g.stroke();
    if (b.hp < b.maxHp) this.bar(x, y - 2, 2.6, b.hp / b.maxHp, false);
  }

  // ------------------------------------------------------------ organes
  private drawOrgans(state: GameState, x0: number, y0: number, x1: number, y1: number, time: number, ov: Overlay): void {
    const g = this.g;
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
        drawOrgan(g, o.type, x, y, 1, time + o.id, def.color);
      }
      if (o.hp < o.maxHp) this.bar(x, y - 0.62, 0.9, o.hp / o.maxHp, false);
      if (ov.rangeOrgan === o.id && def.range) this.range(x, y, def.range, def.color);
    }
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
      if (o.x < x0 - 3 || o.x > x1 + 3 || o.y < y0 - 3 || o.y > y1 + 3) continue;
      const ox = Number.isInteger(o.x) ? o.x + 0.5 : o.x, oy = Number.isInteger(o.y) ? o.y + 0.5 : o.y;
      drawOutpost(g, ox, oy, 1, o.level, time);
      if (o.hp < o.maxHp) this.bar(ox, oy - 1.75, 2.2, o.hp / o.maxHp, true);
    }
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
      if (c.hp < c.maxHp) this.bar(x, y - 0.6, 0.7, c.hp / c.maxHp, false);
    }
    for (const h of state.humans.values()) {
      if (h.x < x0 - 2 || h.x > x1 + 2 || h.y < y0 - 2 || h.y > y1 + 2) continue;
      const [x, y, ang] = pos(h.id, h.x, h.y);
      drawHuman(g, h.type, x, y, 1, ang, time, HUMANS[h.type].color);
      if (h.hp < h.maxHp) this.bar(x, y - (h.type === 'marcheur' ? 0.95 : 0.55), h.type === 'marcheur' ? 1.2 : 0.6, h.hp / h.maxHp, true);
    }
  }

  // ------------------------------------------------------------ effets
  private drawFx(state: GameState, x0: number, y0: number, x1: number, y1: number): void {
    const g = this.g;
    g.lineCap = 'round';
    for (const f of state.fx) {
      if ((f.x1 < x0 - 4 && f.x2 < x0 - 4) || (f.x1 > x1 + 4 && f.x2 > x1 + 4) || (f.y1 < y0 - 4 && f.y2 < y0 - 4) || (f.y1 > y1 + 4 && f.y2 > y1 + 4)) continue;
      let max = this.fxMax.get(f);
      if (max === undefined) { max = Math.max(1, f.ttl); this.fxMax.set(f, max); }
      const a = Math.max(0, Math.min(1, f.ttl / max));
      switch (f.kind) {
        case 'tir': {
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
          g.globalAlpha = a;
          g.fillStyle = f.humain ? '#ffb45c' : '#ff4fa8';
          const d = (1 - a) * 0.9 + 0.1;
          g.beginPath();
          for (let i = 0; i < 8; i++) {
            const an = (i * TAU) / 8 + f.x1 * 3;
            const X = f.x1 + Math.cos(an) * d * (0.6 + (i % 3) * 0.25), Y = f.y1 + Math.sin(an) * d * (0.6 + (i % 3) * 0.25);
            g.moveTo(X + 0.1, Y); g.arc(X, Y, 0.1 * a + 0.03, 0, TAU);
          }
          g.fill();
          g.strokeStyle = f.humain ? '#9fd0ff' : '#ffd0ee'; g.lineWidth = 0.06;
          g.beginPath(); g.arc(f.x1, f.y1, d * 0.8, 0, TAU); g.stroke();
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
          if (s.parent === -1) g.lineTo(Math.max(bx - 1, Math.min(bx + 1, s.x + 0.5)), Math.max(by - 1, Math.min(by + 1, s.y + 0.5)));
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
    if (ov.plan && ov.planFrom && ov.plan.path.length) {
      const ok = ov.plan.ok;
      const path = ov.plan.path;
      const trace = (): void => {
        g.beginPath();
        g.moveTo(ov.planFrom!.x + 0.5, ov.planFrom!.y + 0.5);
        for (const p of path) g.lineTo(p.x + 0.5, p.y + 0.5);
      };
      g.strokeStyle = 'rgba(10,4,10,0.6)'; g.lineWidth = 0.36; trace(); g.stroke();
      g.strokeStyle = ok ? 'rgba(255,150,200,0.9)' : 'rgba(255,90,60,0.9)';
      g.lineWidth = 0.2;
      g.setLineDash([0.34, 0.3]); g.lineDashOffset = -time * 1.6;
      trace(); g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
      const e = path[path.length - 1];
      g.fillStyle = ok ? '#ffd0ee' : '#ff6b4a';
      g.beginPath(); g.arc(e.x + 0.5, e.y + 0.5, 0.2, 0, TAU); g.fill();
      g.strokeStyle = ok ? '#ffd0ee' : '#ff6b4a'; g.lineWidth = 0.06;
      g.beginPath(); g.arc(ov.planFrom.x + 0.5, ov.planFrom.y + 0.5, 0.42, 0, TAU); g.stroke();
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
      } else {
        g.strokeStyle = 'rgba(255,230,245,0.35)'; g.lineWidth = 0.05;
        g.strokeRect(h.x + 0.04, h.y + 0.04, 0.92, 0.92);
      }
    }
  }

  /** Flèche au bord de l'écran : direction annoncée du prochain assaut. */
  private drawWaveArrow(state: GameState, cam: Camera, ov: Overlay, time: number): void {
    if (state.gameOver) return;
    const g = this.g, w = cam.w, h = cam.h;
    const dir = state.waves.dir;
    const dx = Math.cos(dir), dy = Math.sin(dir);
    const mx = 46, top = 96, bottom = 128;
    // départ : position du cerveau à l'écran, ramenée dans le cadre
    const ox = Math.max(mx + 1, Math.min(w - mx - 1, cam.sx(state.brain.x + 0.5)));
    const oy = Math.max(top + 1, Math.min(h - bottom - 1, cam.sy(state.brain.y + 0.5)));
    let t = Infinity;
    if (dx > 1e-6) t = Math.min(t, (w - mx - ox) / dx); else if (dx < -1e-6) t = Math.min(t, (mx - ox) / dx);
    if (dy > 1e-6) t = Math.min(t, (h - bottom - oy) / dy); else if (dy < -1e-6) t = Math.min(t, (top - oy) / dy);
    if (!isFinite(t)) return;
    const x = ox + dx * t, y = oy + dy * t;
    const attack = state.waves.phase === 'assaut';
    const beat = attack ? 0.5 + Math.abs(Math.sin(time * 5)) * 0.5 : 0.75 + Math.sin(time * 2) * 0.15;
    g.save();
    g.translate(x, y);
    g.rotate(dir + Math.PI); // pointe vers l'intérieur, comme l'ennemi qui arrive
    g.globalAlpha = beat;
    g.fillStyle = attack ? '#ff6b4a' : '#ffb45c';
    g.strokeStyle = '#1a0b10'; g.lineWidth = 2.5; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(22, 0); g.lineTo(-4, 15); g.lineTo(2, 0); g.lineTo(-4, -15); g.closePath();
    g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(2, 0); g.lineTo(-18, 11); g.lineTo(-13, 0); g.lineTo(-18, -11); g.closePath();
    g.globalAlpha = beat * 0.6;
    g.fill(); g.stroke();
    g.restore();
    if (ov.waveLabel) {
      g.font = '600 12px Figtree, system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const lx = Math.max(70, Math.min(w - 70, x - dx * 44)), ly = y - dy * 44;
      const tw = g.measureText(ov.waveLabel).width + 14;
      g.fillStyle = 'rgba(20,10,16,0.85)';
      g.fillRect(lx - tw / 2, ly - 11, tw, 22);
      g.fillStyle = attack ? '#ff9a80' : '#ffcf8a';
      g.fillText(ov.waveLabel, lx, ly);
    }
  }
}

/** clé de tuile, réexportée pour l'interface */
export { tkey };
