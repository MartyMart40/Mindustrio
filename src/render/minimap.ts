/** Mini-carte : tapis, cerveau, nœuds connus, humains, avant-postes. */
import { NODES, biomeOf } from '../content/content';
import { CHUNK, NodeKind, Terrain, tkeyX, tkeyY } from '../sim/types';
import type { Chunk, GameState } from '../sim/types';
import { brainR } from './brain';
import { assaultRoute } from '../sim/path';
import { Camera } from './camera';

interface Summary { cells: Uint8Array; nodes: number[] }
const CELL = 4, N = CHUNK / CELL;

export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private sum = new WeakMap<Chunk, Summary>();
  /** demi-largeur couverte, en tuiles */
  radius = 70;
  readonly size: number;
  /** dessine la route de l'assaut annoncé */
  showRoute = false;

  constructor(size: number) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = size * 2; this.canvas.height = size * 2;
    this.g = this.canvas.getContext('2d')!;
  }

  /** Convertit un point de la mini-carte (pixels CSS) en tuile. */
  toWorld(state: GameState, mx: number, my: number): { x: number; y: number } {
    const s = this.size / (this.radius * 2);
    return { x: state.brain.x + 0.5 + (mx - this.size / 2) / s, y: state.brain.y + 0.5 + (my - this.size / 2) / s };
  }

  private summary(c: Chunk): Summary {
    let s = this.sum.get(c);
    if (!s) {
      const cells = new Uint8Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cells[j * N + i] = c.terrain[(j * CELL + 1) * CHUNK + i * CELL + 1];
      const nodes: number[] = [];
      for (let i = 0; i < c.nodeKind.length; i++) if (c.nodeKind[i]) nodes.push(i);
      s = { cells, nodes };
      this.sum.set(c, s);
    }
    return s;
  }

  draw(state: GameState, cam: Camera): void {
    const g = this.g, S = this.size;
    // la carte s'élargit avec l'infestation
    let far = 40;
    const bx = state.brain.x, by = state.brain.y;
    let n = 0;
    for (const s of state.segments.values()) {
      if ((n++ & 7) !== 0) continue;
      const d = Math.max(Math.abs(s.x - bx), Math.abs(s.y - by));
      if (d > far) far = d;
    }
    const want = Math.max(70, Math.min(420, far * 1.35 + 24));
    this.radius += (want - this.radius) * 0.25;
    const R = this.radius, sc = S / (R * 2);
    const X = (wx: number): number => (wx - bx - 0.5) * sc + S / 2;
    const Y = (wy: number): number => (wy - by - 0.5) * sc + S / 2;

    g.setTransform(2, 0, 0, 2, 0, 0);
    let pal = { sol: '#2b2a1e', roche: '#555048', eau: '#1c3a44', arbre: '#35702f' };
    try { const p = biomeOf(state.planet || 1).palette; pal = { sol: p.sol, roche: p.roche, eau: p.eau, arbre: p.arbre }; } catch { /* couleurs par défaut */ }
    g.fillStyle = pal.sol;
    g.fillRect(0, 0, S, S);

    const cw = CELL * sc + 0.5;
    for (const c of state.chunks.values()) {
      const ox = c.cx * CHUNK, oy = c.cy * CHUNK;
      if (X(ox + CHUNK) < 0 || X(ox) > S || Y(oy + CHUNK) < 0 || Y(oy) > S) continue;
      const sm = this.summary(c);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const t = sm.cells[j * N + i];
        if (t === Terrain.Sol) continue;
        g.fillStyle = t === Terrain.Eau ? pal.eau : pal.roche;
        g.fillRect(X(ox + i * CELL), Y(oy + j * CELL), cw, cw);
      }
    }
    // tapis vivant
    g.fillStyle = '#7a2f72';
    const ts = Math.max(1, sc + 0.3);
    for (const k of state.tapis) g.fillRect(X(tkeyX(k)), Y(tkeyY(k)), ts, ts);
    // nœuds connus
    const showTrees = sc >= 0.75;
    for (const c of state.chunks.values()) {
      const ox = c.cx * CHUNK, oy = c.cy * CHUNK;
      if (X(ox + CHUNK) < 0 || X(ox) > S || Y(oy + CHUNK) < 0 || Y(oy) > S) continue;
      const sm = this.summary(c);
      for (const i of sm.nodes) {
        const kind = c.nodeKind[i];
        if (!kind || c.nodeAmount[i] <= 0) continue;
        const lx = i % CHUNK, ly = (i - lx) / CHUNK;
        if (kind === NodeKind.Arbre) {
          if (!showTrees) continue;
          g.fillStyle = pal.arbre;
          g.fillRect(X(ox + lx), Y(oy + ly), 1, 1);
        } else {
          g.fillStyle = NODES[kind].color;
          g.fillRect(X(ox + lx) - 0.5, Y(oy + ly) - 0.5, 2.2, 2.2);
        }
      }
    }
    // tentacules
    g.fillStyle = '#e86aa6';
    const ss = Math.max(1, sc);
    for (const s of state.segments.values()) g.fillRect(X(s.x), Y(s.y), ss, ss);
    // créatures, avant-postes, humains
    g.fillStyle = '#d9a0ff';
    for (const c of state.creatures.values()) g.fillRect(X(c.x) - 0.5, Y(c.y) - 0.5, 1.6, 1.6);
    for (const o of state.outposts.values()) {
      const x = X(o.x), y = Y(o.y);
      if (o.kind === 'bastion' || o.kind === 'forteresse') continue;
      g.fillStyle = '#0a1420'; g.fillRect(x - 3.5, y - 3.5, 7, 7);
      g.fillStyle = '#5fb0ff'; g.fillRect(x - 2.5, y - 2.5, 5, 5);
    }
    // bastions et forteresse : toujours repérables, ramenés au bord quand ils sont hors de la carte
    for (const o of state.outposts.values()) {
      if ((o.kind !== 'bastion' && o.kind !== 'forteresse') || o.hp <= 0) continue;
      const fort = o.kind === 'forteresse';
      const r = fort ? 6 : 4.5;
      const x = Math.max(r + 1, Math.min(S - r - 1, X(o.x))), y = Math.max(r + 1, Math.min(S - r - 1, Y(o.y)));
      g.fillStyle = '#0a1420';
      g.beginPath(); g.moveTo(x, y - r - 1.5); g.lineTo(x + r + 1.5, y); g.lineTo(x, y + r + 1.5); g.lineTo(x - r - 1.5, y); g.closePath(); g.fill();
      g.fillStyle = fort ? (o.shielded ? '#7fdcff' : '#ff9a3c') : '#5fb0ff';
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill();
      if (fort) { g.fillStyle = '#0a1420'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    }
    g.fillStyle = '#bfe4ff';
    for (const h of state.humans.values()) {
      const x = Math.max(1, Math.min(S - 3, X(h.x))), y = Math.max(1, Math.min(S - 3, Y(h.y)));
      if (h.type === 'titan') {
        // le colosse se repère de loin
        g.fillStyle = '#0a1420'; g.fillRect(x - 4.5, y - 4.5, 9, 9);
        g.fillStyle = '#ff7a3c'; g.fillRect(x - 3.5, y - 3.5, 7, 7);
        g.fillStyle = '#bfe4ff';
      } else g.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    // cerveau
    g.fillStyle = '#170a18';
    const br = Math.max(3, (brainR(state) + 0.5) * sc * 1.1, 2 + brainR(state));
    g.beginPath(); g.arc(S / 2, S / 2, br + 1.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff7fb5';
    g.beginPath(); g.arc(S / 2, S / 2, br, 0, Math.PI * 2); g.fill();
    // route de l'assaut annoncé
    if (this.showRoute) {
      let pts: { x: number; y: number }[] = [];
      try { pts = assaultRoute(state); } catch { pts = []; }
      if (pts.length > 1) {
        g.strokeStyle = 'rgba(150,205,255,0.9)'; g.lineWidth = 1;
        g.setLineDash([2.5, 2]);
        g.beginPath();
        for (let i = 0; i < pts.length; i++) { const x = X(pts[i].x - 0.5), y = Y(pts[i].y - 0.5); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
        g.setLineDash([]);
      }
    }
    // direction de l'assaut
    const d = state.waves.dir;
    const ax = S / 2 + Math.cos(d) * (S / 2 - 7), ay = S / 2 + Math.sin(d) * (S / 2 - 7);
    const k = Math.max(Math.abs(Math.cos(d)), Math.abs(Math.sin(d)));
    const ex = S / 2 + (Math.cos(d) / k) * (S / 2 - 7), ey = S / 2 + (Math.sin(d) / k) * (S / 2 - 7);
    void ax; void ay;
    g.save();
    g.translate(ex, ey); g.rotate(d + Math.PI);
    g.fillStyle = state.waves.phase === 'assaut' ? '#ff6b4a' : '#ffb45c';
    g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, 5); g.lineTo(-4, -5); g.closePath(); g.fill();
    g.restore();
    // cadre de la vue
    const vx0 = X(cam.wx(0)), vy0 = Y(cam.wy(0)), vx1 = X(cam.wx(cam.w)), vy1 = Y(cam.wy(cam.h));
    g.strokeStyle = 'rgba(255,240,248,0.85)'; g.lineWidth = 1;
    const rx = Math.max(0.5, Math.min(S - 0.5, vx0)), ry = Math.max(0.5, Math.min(S - 0.5, vy0));
    const rx1 = Math.max(0.5, Math.min(S - 0.5, vx1)), ry1 = Math.max(0.5, Math.min(S - 0.5, vy1));
    g.strokeRect(rx, ry, Math.max(2, rx1 - rx), Math.max(2, ry1 - ry));
  }
}
