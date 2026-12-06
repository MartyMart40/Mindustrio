/** Mini-carte : tapis, cerveau, nœuds connus, humains, avant-postes. */
import { CREATURE_RULES, NODES, biomeOf } from '../content/content';
import { CHUNK, NodeKind, Terrain, tkeyX, tkeyY } from '../sim/types';
import type { Chunk, GameState } from '../sim/types';
import { brainR } from './brain';
import { assaultRoute } from '../sim/path';
import { RAYON_RALLIEMENT } from '../sim/ralliement';
import { terrainAt } from '../sim/world';
import { Camera } from './camera';
import { couleurTrajet } from './convoi';
import { couleurDanger, couleurFragment, formeFragment, traceFragment } from './meteores';
import { teinter as tc } from './teintes';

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
  /** mode de couleurs : le trajet du convoi change de teinte (daltonisme, contraste élevé) */
  modeCouleurs = 'normales';
  /** « Montrer » : les organes de ces types ressortent en points clairs de 3 px, les autres sont atténués */
  focus: { types: ReadonlySet<string>; until: number } | null = null;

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

  private statCanvas: HTMLCanvasElement | null = null;
  private statG: CanvasRenderingContext2D | null = null;
  private statOk = false;
  private statSig = 0;
  private statT = 0;

  /** Le décor de la carte, dessiné dans `g` (repère de la mini-carte, ×2). */
  private decor(state: GameState, g: CanvasRenderingContext2D, X: (wx: number) => number, Y: (wy: number) => number, sc: number): void {
    const S = this.size;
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
        g.fillStyle = t === Terrain.Eau || t === Terrain.Lave ? pal.eau : pal.roche; // volcan : la couleur « eau » de la palette est celle de la lave
        g.fillRect(X(ox + i * CELL), Y(oy + j * CELL), cw, cw);
      }
    }
    // tapis vivant
    g.fillStyle = tc('#7a2f72');
    const ts = Math.max(1, sc + 0.3);
    for (const k of state.tapis) {
      const tx = tkeyX(k), ty = tkeyY(k), t = terrainAt(state, tx, ty);
      if (t === Terrain.Roche) continue;
      g.fillStyle = t === Terrain.Eau ? '#4d7391' : tc('#7a2f72');
      g.fillRect(X(tx), Y(ty), ts, ts);
    }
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
    // tentacules ; les branches coupées en rouge, par-dessus (un pixel de plus pour qu'elles ressortent)
    g.fillStyle = tc('#e86aa6');
    const ss = Math.max(1, sc);
    let cut = 0;
    for (const s of state.segments.values()) { if (s.connected) g.fillRect(X(s.x), Y(s.y), ss, ss); else cut++; }
    if (cut) {
      g.fillStyle = '#ff3b2f';
      const cs = ss + 1;
      for (const s of state.segments.values()) if (!s.connected) g.fillRect(X(s.x) - 0.5, Y(s.y) - 0.5, cs, cs);
    }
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

    // décor (sol, relief, tapis, nœuds, tentacules) : mis en cache, refait quand le monde change ou une fois par seconde
    // (plus de dix mille petits rectangles à chaque passage sinon). Le reste (unités, alarmes, cadre) est redessiné à chaque fois.
    const sig = state.chunks.size * 1000003 + state.tapis.size * 31 + state.segments.size * 7 + Math.round(R * 100) * 13 + Math.round(bx * 2) * 3 + Math.round(by * 2) * 5 + (state.planet || 1) * 11;
    const now = performance.now();
    if (!this.statOk || sig !== this.statSig || now - this.statT > 1000 || now < this.statT) {
      if (!this.statG) {
        this.statCanvas = document.createElement('canvas');
        this.statCanvas.width = S * 2; this.statCanvas.height = S * 2;
        this.statG = this.statCanvas.getContext('2d')!;
      }
      this.decor(state, this.statG, X, Y, sc);
      this.statOk = true; this.statSig = sig; this.statT = now;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.statCanvas!, 0, 0);
    g.setTransform(2, 0, 0, 2, 0, 0);
    // « Montrer » : les organes cherchés en points clairs, les autres atténués
    if (this.focus) {
      const f = this.focus;
      g.fillStyle = tc('rgba(255,208,238,0.3)');
      for (const o of state.organs.values()) if (!f.types.has(o.type)) g.fillRect(X(o.x), Y(o.y), 1, 1);
      for (const o of state.organs.values()) {
        if (!f.types.has(o.type)) continue;
        g.fillStyle = '#140a14'; g.fillRect(X(o.x) - 2, Y(o.y) - 2, 5, 5);
        g.fillStyle = '#ffffff'; g.fillRect(X(o.x) - 1, Y(o.y) - 1, 3, 3);
      }
    }
    // créatures, avant-postes, humains
    g.fillStyle = tc('#d9a0ff');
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
      // losanges bleus ; la forteresse est plus grande, avec un coeur sombre
      g.fillStyle = fort ? (o.shielded ? '#7fdcff' : '#3d8fe0') : '#5fb0ff';
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill();
      if (fort) { g.fillStyle = '#0a1420'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    }
    // humains : points orange vif, plus gros pendant un assaut, sur un contour sombre
    const atk = state.waves.phase === 'assaut';
    const hs = atk ? 4 : 3;
    for (const pass of [0, 1]) {
      g.fillStyle = pass ? (atk ? '#ff8a1e' : '#ffb45c') : '#140a04';
      for (const h of state.humans.values()) {
        if (h.type === 'titan' || h.type === 'mecha' || h.type === 'croiseur' || h.type === 'zeppelin') continue;
        const x = Math.max(2, Math.min(S - 2, X(h.x))), y = Math.max(2, Math.min(S - 2, Y(h.y)));
        const r = pass ? hs / 2 : hs / 2 + 1;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    for (const h of state.humans.values()) {
      if (h.type !== 'titan' && h.type !== 'mecha' && h.type !== 'croiseur' && h.type !== 'zeppelin') continue;
      // le titan se repère de loin, un boss plus encore (carré énorme, cœur blanc qui clignote)
      const boss = h.type !== 'titan';
      const m = boss ? 8 : 5, hh = boss ? 7 : 4.5, ii = boss ? 5.5 : 3.5;
      const x = Math.max(m, Math.min(S - m, X(h.x))), y = Math.max(m, Math.min(S - m, Y(h.y)));
      g.fillStyle = '#0a1420'; g.fillRect(x - hh, y - hh, hh * 2, hh * 2);
      g.fillStyle = '#ff5a1e'; g.fillRect(x - ii, y - ii, ii * 2, ii * 2);
      if (boss) { g.fillStyle = Math.floor(state.tick / 8) % 2 === 0 ? '#ffffff' : '#ffd23c'; g.fillRect(x - 2, y - 2, 4, 4); }
    }
    // cerveau : disque rose cerné de sombre
    g.fillStyle = '#170a18';
    const br = Math.max(3.5, (brainR(state) + 0.5) * sc * 1.1, 2.5 + brainR(state));
    g.beginPath(); g.arc(S / 2, S / 2, br + 1.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = tc('#ff7fb5');
    g.beginPath(); g.arc(S / 2, S / 2, br, 0, Math.PI * 2); g.fill();
    g.fillStyle = tc('#ffd0e6');
    g.beginPath(); g.arc(S / 2 - br * 0.3, S / 2 - br * 0.3, br * 0.35, 0, Math.PI * 2); g.fill();
    // alarme de la patrouille des lignes : anneau orange qui pulse et s'estompe, ramené au bord si hors carte
    const al = state.alarm;
    if (al) {
      const age = state.tick - al.tick;
      if (age >= 0 && age < CREATURE_RULES.alarmTicks) {
        const fade = 1 - age / CREATURE_RULES.alarmTicks;
        const ph = (performance.now() / 1000 * 0.8) % 1;
        const ax = Math.max(7, Math.min(S - 7, X(al.x))), ay = Math.max(7, Math.min(S - 7, Y(al.y)));
        g.save();
        g.globalAlpha = 0.45 + 0.55 * fade;
        g.strokeStyle = '#140a04'; g.lineWidth = 3.4;
        g.beginPath(); g.arc(ax, ay, 4, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#ffb45c'; g.lineWidth = 1.8;
        g.beginPath(); g.arc(ax, ay, 4, 0, Math.PI * 2); g.stroke();
        g.globalAlpha = (0.45 + 0.55 * fade) * (1 - ph);
        g.beginPath(); g.arc(ax, ay, 4 + ph * 6, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }
    // drapeau de ralliement : cercle du rayon et petit fanion de la couleur de la colonie (ramené au bord si hors carte)
    const rl = state.ralliement;
    if (rl) {
      const rx = X(rl.x), ry = Y(rl.y), rr = RAYON_RALLIEMENT * sc;
      g.save();
      if (rx + rr > 0 && rx - rr < S && ry + rr > 0 && ry - rr < S) {
        g.strokeStyle = '#140a04'; g.lineWidth = 2.6; g.beginPath(); g.arc(rx, ry, Math.max(3, rr), 0, Math.PI * 2); g.stroke();
        g.strokeStyle = tc('#ff9ccb'); g.lineWidth = 1.2; g.beginPath(); g.arc(rx, ry, Math.max(3, rr), 0, Math.PI * 2); g.stroke();
      }
      const fx = Math.max(5, Math.min(S - 8, rx)), fy = Math.max(9, Math.min(S - 3, ry));
      g.fillStyle = '#140a04'; g.fillRect(fx - 1.5, fy - 9, 3, 11);
      g.fillStyle = '#efe4c8'; g.fillRect(fx - 0.5, fy - 8, 1.2, 9);
      g.fillStyle = '#140a04'; g.beginPath(); g.moveTo(fx + 0.5, fy - 9.5); g.lineTo(fx + 8, fy - 6.5); g.lineTo(fx + 0.5, fy - 3.5); g.closePath(); g.fill();
      g.fillStyle = tc('#d4488c'); g.beginPath(); g.moveTo(fx + 0.7, fy - 8.3); g.lineTo(fx + 6, fy - 6.5); g.lineTo(fx + 0.7, fy - 4.7); g.closePath(); g.fill();
      g.restore();
    }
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
    // convoi de ravitaillement : trajet annoncé (pointillé ambre), puis camions en points ambre cernés de sombre
    const cv = state.convoi?.cur;
    if (cv !== undefined && cv.route.length > 1) {
      const col = couleurTrajet(this.modeCouleurs);
      g.strokeStyle = col; g.lineWidth = 1.4;
      g.setLineDash([3, 2]);
      g.beginPath();
      for (let i = 0; i < cv.route.length; i++) { const x = X(cv.route[i].x - 0.5), y = Y(cv.route[i].y - 0.5); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      g.setLineDash([]);
      const a = cv.route[0];
      g.fillStyle = '#140a04'; g.fillRect(X(a.x - 0.5) - 3.5, Y(a.y - 0.5) - 3.5, 7, 7);
      g.fillStyle = col; g.fillRect(X(a.x - 0.5) - 2.5, Y(a.y - 0.5) - 2.5, 5, 5);
      for (const pass of [0, 1]) {
        g.fillStyle = pass ? col : '#140a04';
        for (const h of state.humans.values()) {
          if (h.conv !== cv.id || h.type !== 'camion') continue;
          const x = Math.max(2, Math.min(S - 2, X(h.x))), y = Math.max(2, Math.min(S - 2, Y(h.y)));
          const r = pass ? 2.5 : 3.5;
          g.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }
    }
    // pluie de météores : anneaux de danger aux impacts à venir, étoiles sur les fragments célestes
    const pl = state.meteores;
    if (pl !== undefined) {
      if (pl.cur !== undefined) {
        const dg = couleurDanger(this.modeCouleurs);
        g.lineWidth = 1.3;
        for (const im of pl.cur.impacts) {
          if (im.done) continue;
          const x = X(im.x - 0.5), y = Y(im.y - 0.5);
          if (x < -4 || y < -4 || x > S + 4 || y > S + 4) continue;
          g.strokeStyle = '#140a04'; g.lineWidth = 3.2; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = dg; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke();
        }
      }
      for (const f of pl.frags) {
        const x = Math.max(3, Math.min(S - 3, X(f.x))), y = Math.max(3, Math.min(S - 3, Y(f.y)));
        // la forme dit la matière (goutte, étoile, losange) : lisible sans la couleur
        const forme = formeFragment(f.kind);
        g.fillStyle = '#140a04'; traceFragment(g, forme, x, y, 6.2); g.fill();
        g.fillStyle = couleurFragment(f.kind, this.modeCouleurs); traceFragment(g, forme, x, y, 4.8); g.fill();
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
    // cadre de la vue : trait blanc franc sur un contour sombre, lisible sur le tapis comme sur le sol
    const rx = Math.max(1.5, Math.min(S - 1.5, vx0)), ry = Math.max(1.5, Math.min(S - 1.5, vy0));
    const rx1 = Math.max(1.5, Math.min(S - 1.5, vx1)), ry1 = Math.max(1.5, Math.min(S - 1.5, vy1));
    const rw = Math.max(3, rx1 - rx), rh = Math.max(3, ry1 - ry);
    g.strokeStyle = 'rgba(10,6,12,0.85)'; g.lineWidth = 2.6;
    g.strokeRect(rx, ry, rw, rh);
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.2;
    g.strokeRect(rx, ry, rw, rh);
  }
}
