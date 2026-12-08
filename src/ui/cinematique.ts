/**
 * Cinématiques : conquête de la planète, essaimage, défaite. Un calque DOM monté dans la racine du
 * jeu (classes .vc-), un canvas plein écran créé seulement pendant une séquence, une seule boucle
 * d'animation partagée qui s'arrête quand plus rien ne bouge.
 */
import './cinematique.css';
import { fmt, fmtDuration, h } from './dom';
import type { Bilan, BilanLigne } from './bilan';
import { teinterRgba } from '../render/teintes';
import { TAP_DELAI, apresPasser, apresTap, chrono, contamination, opaciteArrivee } from './sequenceMonde';
import { creerBoutonPasser, garderJusquAuRelachement, toucheAcceptee } from './passer';
import { RappelFinChute, apresTapChute, chronoChute } from './chute';
import { creerScene } from './chuteDessin';
import type { ParamsChute } from './chuteDessin';

export interface Palette { sol: string; sol2: string; roche: string; eau: string; arbre: string }
export interface SwarmArrival { title: string; sub: string; gene: string; palette: Palette; water: number; planet: number }
/** La planète quittée, montrée de loin au début de la séquence. */
export interface SwarmDepart { nom: string; palette: Palette; water: number; planet: number }
export interface SwarmOpts {
  /** planète conquise (facultatif : sans elle, pas d'adieu dessiné) */
  depart?: SwarmDepart;
  /** la chute du cerveau-mère suit : la séquence s'arrête sur l'arrivée, encore couverte, sans ouverture en iris */
  enchaine?: boolean;
  /** phrase de départ */
  phrase: string;
  /** position du cerveau à l'écran, en pixels CSS */
  center(): { x: number; y: number };
  /** change de monde, écran couvert. Renvoie null si la commande a échoué (l'erreur est déjà annoncée). */
  mid(): SwarmArrival | null;
  /** fin de séquence (réussie ou non) : rétablit la vitesse */
  end(): void;
}
/**
 * Tant qu'une cinématique est à l'écran (`actif`), le jeu ne reçoit aucune touche (comme pendant le récapitulatif de planète) : l'écouteur,
 * posé en capture, arrête la propagation. La touche garde son effet par défaut (Tab, Entrée sur un bouton). Renvoie la fonction qui le retire.
 */
export function bloquerClavier(cible: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, actif: () => boolean, surTouche?: (e: KeyboardEvent) => void): () => void {
  const onKey = (e: Event): void => {
    if (!actif()) return;
    e.stopPropagation();
    if (surTouche && e.type === 'keydown') surTouche(e as KeyboardEvent);
  };
  cible.addEventListener('keydown', onKey, { capture: true });
  cible.addEventListener('keyup', onKey, { capture: true });
  return () => { cible.removeEventListener('keydown', onKey, { capture: true }); cible.removeEventListener('keyup', onKey, { capture: true }); };
}

/** Chute du cerveau-mère au lancement d'une partie neuve (voir chute.ts et chuteDessin.ts). */
export interface ChuteOpts extends Omit<ParamsChute, 'chrono' | 'leger'> {
  /** la séquence précédente a été passée par le joueur : celle-ci l'est aussi (image d'ouverture directement, sans le son de la chute ni de l'impact) */
  passee?: boolean;
  /** bruitages : 'chute' au départ, 'impact' au choc (pas en Effets réduits) */
  son(nom: 'chute' | 'impact'): void;
  /** fin de séquence (réussie ou sautée) : le jeu reprend son cours */
  end(): void;
}
export interface ConquestActions { essaimer(): void; rester(): void }
export interface CineHooks { lowDetail(): boolean; recenter(): void }

const reduced = (): boolean => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (p: number): number => 1 - Math.pow(1 - clamp01(p), 3);
const easeIn = (p: number): number => { const q = clamp01(p); return q * q; };

/** Veines magenta qui partent d'un point, en pixels relatifs à ce point, pour un sprite de la taille donnée. */
function lignesVeines(size: number): { x: number; y: number }[][] {
  const r = rng(11);
  return Array.from({ length: 9 }, (_, i) => {
    const pts = [{ x: 0, y: 0 }];
    let a = (i / 9) * 6.2832 + r() * 0.6, d = 0;
    for (let k = 0; k < 8; k++) { a += (r() - 0.5) * 0.9; d += size * (0.05 + r() * 0.05); pts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d }); }
    return pts;
  });
}

/** petit générateur déterministe, pour des fissures et des étoiles stables d'une séquence à l'autre */
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function hex(c: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [90, 90, 90];
}

/** bruit de valeur 3D, lissé : taches de continents continues sur la sphère */
function vnoise(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const hs = (a: number, b: number, c: number): number => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647) ^ Math.imul(seed, 40503);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(hs(ix, iy, iz), hs(ix + 1, iy, iz), sx), l(hs(ix, iy + 1, iz), hs(ix + 1, iy + 1, iz), sx), sy),
    l(l(hs(ix, iy, iz + 1), hs(ix + 1, iy, iz + 1), sx), l(hs(ix, iy + 1, iz + 1), hs(ix + 1, iy + 1, iz + 1), sx), sy),
    sz,
  );
}

/** Dessine une planète (disque, continents par bruit, terminateur ombré) dans un petit canvas. */
export function renderPlanet(size: number, pal: Palette, water: number, planet: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(size, size);
  const sol = hex(pal.sol2), roche = hex(pal.roche), eau = hex(pal.eau), arbre = hex(pal.arbre);
  const thr = Math.max(0.36, Math.min(0.7, 0.5 - water * 2));
  const L = [-0.62, -0.32, 0.72];
  const ll = Math.hypot(L[0], L[1], L[2]);
  L[0] /= ll; L[1] /= ll; L[2] /= ll;
  const half = size / 2;
  const mix = (a: number[], b: number[], t: number, i: number): number => a[i] + (b[i] - a[i]) * t;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / half, ny = (py + 0.5 - half) / half;
      const r2 = nx * nx + ny * ny;
      if (r2 >= 1) continue;
      const nz = Math.sqrt(1 - r2);
      const k = 2.1, ox = planet * 3.7;
      const n = 0.6 * vnoise(nx * k + ox, ny * k, nz * k, planet) + 0.28 * vnoise(nx * k * 2.1 + ox, ny * k * 2.1, nz * k * 2.1, planet + 9) + 0.12 * vnoise(nx * k * 4.3 + ox, ny * k * 4.3, nz * k * 4.3, planet + 17);
      let col: number[];
      if (n < thr) {
        const d = clamp01((thr - n) * 5);
        col = [mix(eau, [eau[0] * 0.55, eau[1] * 0.55, eau[2] * 0.6], d, 0), mix(eau, [eau[0] * 0.55, eau[1] * 0.55, eau[2] * 0.6], d, 1), mix(eau, [eau[0] * 0.55, eau[1] * 0.55, eau[2] * 0.6], d, 2)];
      } else {
        const hgt = clamp01((n - thr) * 4);
        const mid = [mix(sol, arbre, 0.55, 0), mix(sol, arbre, 0.55, 1), mix(sol, arbre, 0.55, 2)];
        col = [mix(mid, roche, hgt, 0), mix(mid, roche, hgt, 1), mix(mid, roche, hgt, 2)];
      }
      const dot = nx * L[0] + ny * L[1] + nz * L[2];
      const lit = dot <= -0.05 ? 0.07 : 0.07 + 0.93 * Math.pow(clamp01((dot + 0.05) / 1.05), 0.65);
      const rim = Math.pow(1 - nz, 3) * 0.5 * clamp01(dot + 0.6);
      const o = (py * size + px) * 4;
      img.data[o] = Math.min(255, col[0] * lit * 1.35 + 160 * rim * 0.4);
      img.data[o + 1] = Math.min(255, col[1] * lit * 1.35 + 190 * rim * 0.5);
      img.data[o + 2] = Math.min(255, col[2] * lit * 1.35 + 255 * rim * 0.6);
      img.data[o + 3] = 255 * clamp01((1 - Math.sqrt(r2)) * half * 0.8);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

type Updater = (now: number) => boolean;

export class Cinematique {
  private layer: HTMLElement | null = null;
  private cv: HTMLCanvasElement | null = null;
  private timers = new Set<number>();
  private reportTimers = new Set<number>();
  private upd = new Set<Updater>();
  private rafId = 0;
  private grayed = false;
  private onTap: (() => void) | null = null;
  /** saute la séquence en cours (touches Échap, Espace, Entrée et bouton « Passer ») ; null quand il n’y a rien à passer */
  private onPasser: (() => void) | null = null;
  /** instant de montage du calque, pour la garde contre un geste accidentel */
  private tMonte = 0;
  private chuteFin = new RappelFinChute();
  /** retire le filtre de touches posé par mount() (voir bloquerClavier) */
  private debloquerClavier: () => void = () => {};
  /** nombre de séquences lancées (outil d'essai) */
  started = 0;

  constructor(private root: HTMLElement, private game: HTMLCanvasElement, private hooks: CineHooks) {}

  get busy(): boolean { return !!this.layer; }
  /** animations en cours : 0 quand tout est arrêté (vérifié par les essais) */
  get rafs(): number { return this.upd.size + (this.rafId ? 1 : 0); }
  get gray(): boolean { return this.grayed; }

  // ------------------------------------------------------------ mécanique commune
  private after(ms: number, fn: () => void, bag: Set<number> = this.timers): void {
    const id = window.setTimeout(() => { bag.delete(id); fn(); }, ms);
    bag.add(id);
  }
  private run(fn: Updater): void {
    this.upd.add(fn);
    if (!this.rafId) this.rafId = requestAnimationFrame(this.step);
  }
  private step = (now: number): void => {
    this.rafId = 0;
    for (const fn of [...this.upd]) { let keep = false; try { keep = fn(now); } catch (e) { console.error(e); } if (!keep) this.upd.delete(fn); }
    if (this.upd.size) this.rafId = requestAnimationFrame(this.step);
  };
  private mount(cls: string): HTMLElement {
    this.cancel();
    this.started++;
    this.tMonte = performance.now();
    this.debloquerClavier = bloquerClavier(window, () => this.layer !== null, (e) => this.toucheSaut(e));
    const layer = h('div', 'vc-layer ' + cls, undefined, this.root);
    const stop = (e: Event): void => { e.stopPropagation(); if (e.cancelable && !(e.target as HTMLElement).closest('button')) e.preventDefault(); };
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'contextmenu', 'wheel']) layer.addEventListener(t, stop, { passive: false });
    layer.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('.passer-btn')) return; if (this.onTap) this.onTap(); });
    this.layer = layer;
    return layer;
  }
  /** Échap, Espace ou Entrée : passe la séquence (jamais sur un bouton de choix, qui garde son effet, ni en répétition automatique) */
  private toucheSaut(e: KeyboardEvent): void {
    if (!this.onPasser || !toucheAcceptee(e)) return;
    const t = e.target as HTMLElement | null;
    if (e.key !== 'Escape' && t && t.closest && t.closest('.vc-btn')) return;
    e.preventDefault();
    this.onPasser();
  }
  /** Pose le bouton « Passer » et arme la séquence : `saut` est appelé par le bouton et par les touches. */
  private armerPasser(layer: HTMLElement, saut: () => void): HTMLButtonElement {
    this.onPasser = saut;
    return creerBoutonPasser(layer, saut);
  }
  /** retire le bouton et les touches de saut (la suite n’est plus à passer) */
  private desarmerPasser(b: HTMLButtonElement | null): void {
    this.onPasser = null;
    if (b) b.remove();
  }
  /** un geste trop tôt après le montage (le doigt qui vient de déclencher la séquence) est ignoré */
  private tropTot(): boolean { return performance.now() - this.tMonte < TAP_DELAI * 1000; }
  private canvas(force = false): { g: CanvasRenderingContext2D; w: number; h: number; sync(): void } | null {
    if (!this.layer || (reduced() && !force)) return null;
    const c = h('canvas', 'vc-cv', undefined, this.layer);
    this.layer.insertBefore(c, this.layer.firstChild);
    this.cv = c;
    const g = c.getContext('2d');
    if (!g) return null;
    const o = { g, w: 0, h: 0, sync: () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = this.layer ? this.layer.clientWidth : 0, hh = this.layer ? this.layer.clientHeight : 0;
      if (w !== o.w || hh !== o.h || c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr); o.w = w; o.h = hh; }
      g.setTransform(c.width / Math.max(1, w), 0, 0, c.height / Math.max(1, hh), 0, 0);
    } };
    o.sync();
    return o;
  }
  private dropCanvas(): void { if (this.cv) { this.cv.remove(); this.cv = null; } }
  private end(): void {
    for (const id of this.timers) clearTimeout(id);
    for (const id of this.reportTimers) clearTimeout(id);
    this.timers.clear(); this.reportTimers.clear();
    this.upd.clear();
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; }
    this.onTap = null;
    this.onPasser = null;
    this.debloquerClavier();
    this.debloquerClavier = () => {};
    this.dropCanvas();
    if (this.layer) { this.layer.remove(); this.layer = null; }
    this.chuteFin.declenche(); // une chute coupée (autre partie chargée, autre séquence) rend quand même la main à la simulation
  }
  /** Retire tout : calque, canvas, minuteurs, boucle, filtre de défaite. */
  cancel(): void {
    this.end();
    this.ungray();
  }
  private ungray(): void {
    this.grayed = false;
    this.game.style.filter = '';
    this.game.style.transition = '';
  }
  /** fondu de sortie puis retrait du calque */
  private fadeOut(then?: () => void): void {
    const layer = this.layer;
    if (!layer) { if (then) then(); return; }
    layer.classList.add('vc-out');
    this.onTap = null;
    this.onPasser = null;
    this.after(520, () => { this.end(); if (then) then(); });
  }
  private title(parent: HTMLElement, text: string, quiet: boolean): HTMLElement {
    const t = h('h1', 'vc-title' + (quiet ? ' vc-quiet' : ''), undefined, parent);
    t.setAttribute('aria-label', text);
    let i = 0;
    for (const ch of text) { const s = h('span', undefined, ch, t); s.setAttribute('aria-hidden', 'true'); s.style.animationDelay = i * 38 + 'ms'; i++; }
    return t;
  }

  // ------------------------------------------------------------ conquête
  conquest(bilan: Bilan, planetLabel: string, act: ConquestActions): void {
    const quiet = reduced();
    const layer = this.mount('');
    this.hooks.recenter();
    const panel = h('div', 'vc-panel', undefined, layer);
    const head = h('div', 'vc-head', undefined, panel);
    const sub = h('p', 'vc-sub', planetLabel, head);
    const body = h('div', 'vc-body', undefined, panel);
    const rows = h('div', 'vc-rows', undefined, body);
    const medals = h('div', 'vc-medals', undefined, body);
    const actions = h('div', 'vc-actions', undefined, body);
    const b1 = h('button', 'vc-btn vc-main', 'Essaimer', actions);
    const b2 = h('button', 'vc-btn', 'Rester encore', actions);
    b1.addEventListener('click', () => { this.cancel(); act.essaimer(); });
    b2.addEventListener('click', () => { this.cancel(); act.rester(); });
    // le titre vient avant la tête dans le DOM visuel : on l'insère devant le sous-titre
    const titleEl = this.title(head, 'Planète conquise', quiet);
    head.insertBefore(titleEl, sub);

    const rowEls: { el: HTMLElement; val: HTMLElement; l: BilanLigne }[] = bilan.lignes.map((l) => {
      const el = h('div', 'vc-row', undefined, rows);
      h('span', undefined, l.k, el);
      const val = h('b', undefined, l.n !== undefined ? this.fmtLine(l, 0) : l.v, el);
      return { el, val, l };
    });
    const medalEls = bilan.medailles.map((m) => h('div', 'vc-medal', m, medals));
    medals.hidden = medalEls.length === 0;

    requestAnimationFrame(() => { layer.classList.add('vc-veil'); });
    const cv = this.canvas();
    if (cv) this.runConquestFx(cv);

    let showing = false, tout = false;
    let passerBtn: HTMLButtonElement | null = null;
    const showAll = (): void => {
      tout = true;
      this.onTap = null;
      this.desarmerPasser(passerBtn);
      for (const r of rowEls) { r.el.classList.add('vc-on'); r.val.textContent = r.l.v; }
      for (const m of medalEls) m.classList.add('vc-on');
      actions.classList.add('vc-on');
      layer.classList.add('vc-report');
      sub.classList.add('vc-on');
    };
    const reveal = (): void => {
      if (showing) return;
      showing = true;
      sub.classList.add('vc-on');
      layer.classList.add('vc-report');
      if (quiet) { showAll(); return; }
      rowEls.forEach((r, i) => this.after(i * 120, () => {
        r.el.classList.add('vc-on');
        if (r.l.n === undefined) return;
        const t0 = performance.now();
        this.run((now) => {
          if (tout) return false;
          const p = clamp01((now - t0) / 600);
          r.val.textContent = p >= 1 ? r.l.v : this.fmtLine(r.l, r.l.n! * easeOut(p));
          return p < 1;
        });
      }, this.reportTimers));
      const t = rowEls.length * 120 + 500;
      medalEls.forEach((m, i) => this.after(t + i * 220, () => m.classList.add('vc-on'), this.reportTimers));
      this.after(t + medalEls.length * 220, () => { tout = true; this.onTap = null; this.desarmerPasser(passerBtn); actions.classList.add('vc-on'); }, this.reportTimers);
    };
    // un toucher pendant les 1,6 premières secondes : tout est affiché d'un coup
    const sauter = (): void => { if (this.tropTot()) return; for (const id of this.reportTimers) clearTimeout(id); this.reportTimers.clear(); showing = true; showAll(); };
    this.onTap = sauter;
    passerBtn = this.armerPasser(layer, sauter);
    this.after(quiet ? 700 : 1600, reveal);
  }

  private fmtLine(l: BilanLigne, n: number): string {
    return l.mode === 'duree' ? fmtDuration(n) : fmt(n);
  }

  private runConquestFx(cv: { g: CanvasRenderingContext2D; w: number; h: number; sync(): void }): void {
    const small = Math.min(cv.w, cv.h) < 520 || this.hooks.lowDetail();
    const N = small ? 30 : 60;
    const r = rng(77);
    const sp = Array.from({ length: N }, () => ({ x: r(), y: r(), v: 0.04 + r() * 0.1, s: 1.2 + r() * 2.4, ph: r() * 6.28, hue: r() < 0.5 ? 0 : 1, d: r() * 1.5 }));
    const t0 = performance.now();
    this.run((now) => {
      const t = (now - t0) / 1000;
      cv.sync();
      const { g, w, h: hh } = cv;
      g.clearRect(0, 0, w, hh);
      if (t >= 4) { this.dropCanvas(); return false; }
      const maxR = Math.hypot(w, hh) * 0.55;
      for (let i = 0; i < 4; i++) {
        const p = (t - 0.1 - i * 0.45) / 2.4;
        if (p <= 0 || p >= 1) continue;
        const e = easeOut(p);
        g.strokeStyle = 'rgba(255,110,200,' + (0.75 * (1 - p)).toFixed(3) + ')';
        g.lineWidth = 1 + 3.5 * (1 - p);
        g.beginPath(); g.arc(w / 2, hh / 2, e * maxR, 0, 6.2832); g.stroke();
      }
      const env = Math.min(1, t / 0.5, (4 - t) / 0.8);
      for (const q of sp) {
        const tt = t - q.d * 0.3;
        if (tt < 0) continue;
        const y = ((q.y + tt * q.v) % 1) * hh;
        const x = q.x * w + Math.sin(tt * 1.3 + q.ph) * 14;
        g.fillStyle = q.hue ? 'rgba(170,255,200,' + (0.55 * env).toFixed(3) + ')' : 'rgba(255,170,230,' + (0.6 * env).toFixed(3) + ')';
        g.beginPath(); g.arc(x, y, q.s, 0, 6.2832); g.fill();
      }
      return true;
    });
  }

  // ------------------------------------------------------------ essaimage
  /**
   * Passage à la planète suivante (4,7 s, voir sequenceMonde.ts) : la planète quittée, vue de loin, se couvre
   * de magenta, le monde change sous le noir, puis le voyage mène au nom et au biome de la suivante.
   * Un toucher saute à l'arrivée, un second rouvre le jeu. En Effets réduits : image fixe, courte.
   */
  swarm(o: SwarmOpts): void {
    const quiet = reduced();
    const c = chrono(quiet);
    const layer = this.mount('');
    layer.classList.add('vc-swarm');
    if (quiet) this.after(30, () => layer.classList.add('vc-cover'));
    const panel = h('div', 'vc-panel', undefined, layer);
    const depart = o.depart ? h('p', 'vc-depart', o.depart.nom + ', conquise', panel) : null;
    const phrase = h('p', 'vc-phrase', o.phrase, panel);
    const arrive = h('div', 'vc-arrive', undefined, layer);
    let arrival: SwarmArrival | null = null;
    let sprite: HTMLCanvasElement | null = null;
    let done = false, midDone = false;
    const finish = (): void => { if (done) return; done = true; this.end(); o.end(); };

    const cv = this.canvas();
    const c0 = o.center();
    const t0 = performance.now();
    let skip = 0;
    const clock = (now: number): number => (now - t0) / 1000 + skip;
    this.onTap = () => {
      const now = performance.now();
      const nt = apresTap(clock(now), c);
      if (nt !== null) skip += nt - clock(now);
    };
    const passerBtn = this.armerPasser(layer, () => {
      const now = performance.now();
      const nt = apresPasser(clock(now), c);
      if (nt !== null) { skip += nt - clock(now); this.desarmerPasser(passerBtn); }
    });

    // planète quittée : sprite et calque de contamination, créés une fois
    const small = this.hooks.lowDetail() || (cv ? Math.min(cv.w, cv.h) < 520 : false);
    const sizeP = small ? 128 : 192;
    const quitte = cv && o.depart ? renderPlanet(sizeP, o.depart.palette, o.depart.water, o.depart.planet) : null;
    const mix = quitte ? document.createElement('canvas') : null;
    if (quitte && mix) mix.width = mix.height = sizeP;
    const veines = quitte ? lignesVeines(sizeP) : [];
    const stars = cv ? (() => {
      const r = rng(5);
      return Array.from({ length: small ? 70 : 130 }, () => ({ a: r() * 6.2832, b: r() * 0.12, v: 0.4 + r() * 0.9, c: r() }));
    })() : [];
    const sporesP = cv ? (() => {
      const r = rng(9);
      return Array.from({ length: small ? 14 : 28 }, () => ({ a: r() * 6.2832, d: r() * 0.5, v: 0.1 + r() * 0.2, ph: r() * 6.28 }));
    })() : [];

    const doMid = (): void => {
      midDone = true;
      let r: SwarmArrival | null = null;
      try { r = o.mid(); } catch (e) { console.error(e); }
      if (!r) { phrase.classList.remove('vc-on'); if (depart) depart.classList.remove('vc-on'); this.fadeOut(() => { done = true; o.end(); }); return; }
      arrival = r;
      if (cv) sprite = renderPlanet(small ? 128 : 192, r.palette, r.water, r.planet);
      h('h1', 'vc-title vc-quiet', r.title, arrive);
      h('p', 'vc-sub', r.sub, arrive);
      if (r.gene) h('p', 'vc-gene', r.gene, arrive);
    };

    this.run((now) => {
      if (done) return false;
      const t = clock(now);
      if (!midDone && t >= c.mid) doMid();
      if (done) return false;
      phrase.classList.toggle('vc-on', t >= 0.1 && t < c.mid - 0.25);
      if (depart) depart.classList.toggle('vc-on', t >= 0.5 && t < c.mid - 0.25);
      arrive.classList.toggle('vc-on', midDone && opaciteArrivee(t, c) > 0.05 && t < c.iris - 0.1);
      if (quiet && !o.enchaine && t >= c.iris - 0.1) layer.classList.remove('vc-cover');
      if (t >= c.fin || (o.enchaine && t >= c.iris)) { finish(); return false; }
      if (!cv) return true;

      cv.sync();
      const { g, w, h: hh } = cv;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, hh);
      const land = w > hh * 1.4;
      const pc = land ? { x: w * 0.3, y: hh * 0.5 } : { x: w / 2, y: hh * 0.38 };
      const maxD = Math.hypot(w, hh);
      const R0 = land ? hh * 0.34 : Math.min(w * 0.32, hh * 0.24);
      const closeT = 0.9;
      if (t < closeT) {
        const p = t / closeT;
        const hole = maxD * Math.pow(1 - p, 1.3);
        const gr = g.createRadialGradient(c0.x, c0.y, hole * 0.55, c0.x, c0.y, hole + 1);
        gr.addColorStop(0, 'rgba(5,2,10,0)'); gr.addColorStop(1, 'rgba(5,2,10,0.97)');
        g.fillStyle = gr; g.fillRect(0, 0, w, hh);
      } else {
        g.fillStyle = '#05020a'; g.fillRect(0, 0, w, hh);
        const gl = g.createRadialGradient(w / 2, hh / 2, 0, w / 2, hh / 2, maxD * 0.5);
        gl.addColorStop(0, 'rgba(90,24,80,0.35)'); gl.addColorStop(1, 'rgba(90,24,80,0)');
        g.fillStyle = gl; g.fillRect(0, 0, w, hh);
      }
      // la planète quittée, vue de loin, se couvre de magenta
      if (quitte && mix && t < c.mid + 0.5) {
        const k = contamination(t, false);
        const fuite = clamp01((t - (c.mid - 0.2)) / 0.7);
        const R = R0 * (0.62 + 0.38 * easeOut(t / 0.9)) * (1 - 0.7 * easeIn(fuite));
        const al = clamp01(t / 0.5) * (1 - fuite);
        const mg = al > 0 && R > 1 ? mix.getContext('2d') : null;
        if (mg) {
          mg.globalCompositeOperation = 'source-over';
          mg.clearRect(0, 0, sizeP, sizeP);
          mg.drawImage(quitte, 0, 0);
          mg.globalCompositeOperation = 'source-atop';
          const sx = sizeP * 0.36, sy = sizeP * 0.58, rr = k * sizeP * 1.45 + 0.01;
          const gr = mg.createRadialGradient(sx, sy, rr * 0.55, sx, sy, rr);
          gr.addColorStop(0, teinterRgba(214, 64, 164, 0.68)); gr.addColorStop(1, teinterRgba(214, 64, 164, 0));
          mg.fillStyle = gr; mg.fillRect(0, 0, sizeP, sizeP);
          mg.strokeStyle = teinterRgba(255, 140, 220, 0.85); mg.lineWidth = Math.max(1, sizeP / 70); mg.lineCap = 'round';
          for (const v of veines) {
            const n = Math.min(v.length - 1, k * 1.15 * (v.length - 1));
            if (n <= 0) continue;
            mg.beginPath(); mg.moveTo(sx, sy);
            for (let i = 1; i <= Math.ceil(n); i++) { const f = Math.min(1, n - (i - 1)); const a = v[i - 1], b = v[i]; mg.lineTo(sx + a.x + (b.x - a.x) * f, sy + a.y + (b.y - a.y) * f); }
            mg.stroke();
          }
          mg.globalCompositeOperation = 'source-over';
          const hr = R * (1.25 + 0.3 * k);
          const halo = g.createRadialGradient(pc.x, pc.y, R * 0.9, pc.x, pc.y, hr);
          halo.addColorStop(0, teinterRgba(255, 90, 200, 0.4 * k * al)); halo.addColorStop(1, teinterRgba(255, 90, 200, 0));
          g.fillStyle = halo; g.beginPath(); g.arc(pc.x, pc.y, hr, 0, 6.2832); g.fill();
          g.globalAlpha = al;
          g.drawImage(mix, pc.x - R, pc.y - R, R * 2, R * 2);
          g.globalAlpha = 1;
          // spores qui s'élèvent de la planète contaminée
          for (const q of sporesP) {
            const dd = R * (1 + q.d) + ((t * q.v * R) % (R * 0.5));
            const x = pc.x + Math.cos(q.a) * dd, y = pc.y + Math.sin(q.a) * dd - t * 3 + Math.sin(t * 2 + q.ph) * 3;
            g.fillStyle = teinterRgba(255, 170, 230, 0.5 * k * al);
            g.beginPath(); g.arc(x, y, 1.6, 0, 6.2832); g.fill();
          }
        }
      }
      // étoiles qui filent (voyage)
      const s = t - (c.mid - 0.5);
      if (s > 0) {
        const al = clamp01(s / 0.6) * (1 - clamp01((t - (c.arrivee - 0.1)) / 0.8));
        if (al > 0) {
          g.lineWidth = 1.4; g.lineCap = 'round';
          const cx = w / 2, cy = hh / 2;
          for (const q of stars) {
            const d = (q.b + q.v * s * s * 0.07) * maxD;
            const len = Math.min(d, (0.01 + q.v * s * 0.05) * maxD);
            if (d > maxD) continue;
            const ca = Math.cos(q.a), sa = Math.sin(q.a);
            g.strokeStyle = (q.c < 0.3 ? 'rgba(255,170,230,' : 'rgba(235,225,255,') + (al * Math.min(1, 0.25 + d / maxD * 2)).toFixed(3) + ')';
            g.beginPath(); g.moveTo(cx + ca * (d - len), cy + sa * (d - len)); g.lineTo(cx + ca * d, cy + sa * d); g.stroke();
          }
        }
      }
      // la planète d'arrivée approche
      const tA = c.mid + 0.4;
      if (sprite && t > tA) {
        const R = R0 * (0.05 + 0.95 * easeOut((t - tA) / 1.3)) + (t > tA + 1.3 ? (t - tA - 1.3) * R0 * 0.04 : 0);
        const gl = g.createRadialGradient(pc.x, pc.y, R * 0.9, pc.x, pc.y, R * 1.35);
        const pal = arrival ? hex(arrival.palette.eau) : [90, 140, 200];
        gl.addColorStop(0, 'rgba(' + pal.join(',') + ',0.35)'); gl.addColorStop(1, 'rgba(' + pal.join(',') + ',0)');
        g.fillStyle = gl; g.beginPath(); g.arc(pc.x, pc.y, R * 1.35, 0, 6.2832); g.fill();
        g.drawImage(sprite, pc.x - R, pc.y - R, R * 2, R * 2);
      }
      // ouverture en iris sur le nouveau monde
      if (t > c.iris) {
        const p = clamp01((t - c.iris) / (c.fin - c.iris - 0.1));
        const rad = easeIn(p) * maxD * 0.62 + 1;
        g.globalCompositeOperation = 'destination-out';
        const gr = g.createRadialGradient(w / 2, hh / 2, rad * 0.8, w / 2, hh / 2, rad);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, hh);
        g.globalCompositeOperation = 'source-over';
      }
      return true;
    });
  }

  // ------------------------------------------------------------ chute
  /**
   * Chute du cerveau-mère (3,6 s, voir chute.ts) : image posée devant le jeu, qui n'avance pas pendant ce temps
   * (l'appelant suspend la simulation). Un toucher saute au déploiement, d'où l'image s'efface sur le jeu ;
   * pendant ce fondu le calque laisse passer les touchers. Effets réduits : fondu calme de 1,2 s.
   */
  chute(o: ChuteOpts): void {
    const c = chronoChute(o.reduit);
    const layer = this.mount('vc-chute');
    this.chuteFin.arme(o.end);
    const cv = this.canvas(true);
    let done = false;
    const finish = (): void => { if (done) return; done = true; this.end(); };
    if (!cv) { finish(); return; }
    const scene = creerScene({ ...o, chrono: c, leger: this.hooks.lowDetail() || Math.min(cv.w, cv.h) < 420 });
    const t0 = performance.now();
    let skip = o.passee ? c.ouvre : 0, sautee = !!o.passee, choc = false, passant = false, retenu = false;
    const clock = (now: number): number => (now - t0) / 1000 + skip;
    // un seul saut : l'écran reste capteur tant que le doigt qui l'a donné est posé, pour ne rien poser sur le jeu dessous
    const saute = (auToucher: boolean): void => {
      const now = performance.now();
      const nt = apresTapChute(clock(now), c);
      if (nt === null) return;
      if (clock(now) < c.impact) sautee = true;
      skip += nt - clock(now);
      this.desarmerPasser(passerBtn);
      if (auToucher && !retenu) {
        retenu = true;
        garderJusquAuRelachement(() => { retenu = false; if (passant && this.layer === layer) layer.style.pointerEvents = 'none'; });
      }
    };
    this.onTap = () => saute(true);
    const passerBtn: HTMLButtonElement = this.armerPasser(layer, () => saute(false));
    if (!o.reduit && !o.passee) o.son('chute');
    const frame = (now: number): boolean => {
      if (done) return false;
      const t = clock(now);
      if (t >= c.fin) { finish(); return false; }
      if (!choc && t >= c.impact) { choc = true; if (!o.reduit && !sautee) o.son('impact'); }
      if (!passant && t >= c.ouvre) { passant = true; this.onTap = null; this.desarmerPasser(passerBtn); if (!retenu) layer.style.pointerEvents = 'none'; }
      cv.sync();
      scene.dessiner(cv.g, cv.w, cv.h, t);
      return true;
    };
    frame(t0); // première image tout de suite : pas un éclair du jeu avant la scène
    layer.classList.add('vc-chute-on');
    this.run(frame);
  }

  // ------------------------------------------------------------ défaite
  defeat(done: () => void): void {
    const layer = this.mount('');
    this.hooks.recenter();
    const panel = h('div', 'vc-panel', undefined, layer);
    const phrase = h('p', 'vc-phrase vc-bad', 'Le cerveau-mère s’éteint.', panel);
    this.game.style.transition = 'filter 1.5s ease';
    this.game.style.filter = 'grayscale(1) brightness(0.55)';
    this.grayed = true;
    requestAnimationFrame(() => layer.classList.add('vc-veil'));
    let over = false;
    const finish = (): void => {
      if (over) return;
      over = true;
      this.game.style.transition = '';
      const g = this.grayed;
      this.end();
      this.grayed = g; // le filtre reste derrière le panneau, retiré au prochain chargement
      done();
    };
    const sauter = (): void => { if (this.tropTot()) return; this.desarmerPasser(passerBtn); finish(); };
    this.onTap = sauter;
    const passerBtn: HTMLButtonElement = this.armerPasser(layer, sauter);
    this.after(300, () => phrase.classList.add('vc-on'));
    const cv = this.canvas();
    if (cv) {
      const r = rng(31);
      const cracks = Array.from({ length: 11 }, (_, i) => {
        const pts: { x: number; y: number }[] = [{ x: 0, y: 0 }];
        let a = (i / 11) * 6.2832 + r() * 0.5, d = 0;
        for (let k = 0; k < 12; k++) { a += (r() - 0.5) * 0.9; d += 0.05 + r() * 0.05; pts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d }); }
        return pts;
      });
      const t0 = performance.now();
      this.run((now) => {
        if (over) return false;
        const t = (now - t0) / 1000;
        cv.sync();
        const { g, w, h: hh } = cv;
        g.clearRect(0, 0, w, hh);
        const p = easeOut(t / 1.4);
        const S = Math.hypot(w, hh) * 0.7;
        g.lineCap = 'round'; g.lineJoin = 'round';
        const glow = !this.hooks.lowDetail();
        for (const pass of glow ? [0, 1] : [1]) {
          g.strokeStyle = pass ? 'rgba(255,90,70,0.95)' : 'rgba(200,20,20,0.35)';
          g.lineWidth = pass ? 2 : 7;
          for (const c of cracks) {
            const n = p * (c.length - 1);
            g.beginPath(); g.moveTo(w / 2, hh / 2);
            for (let k = 1; k <= Math.ceil(n); k++) {
              const f = Math.min(1, n - (k - 1));
              const a = c[k - 1], b = c[k];
              g.lineTo(w / 2 + (a.x + (b.x - a.x) * f) * S, hh / 2 + (a.y + (b.y - a.y) * f) * S);
            }
            g.stroke();
          }
        }
        return true;
      });
    }
    this.after(1800, finish);
  }
}
