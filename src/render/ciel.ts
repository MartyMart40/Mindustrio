/**
 * Ciel : météo visible (poussière, cendres, crue) et cycle jour et nuit, en repère écran.
 * Tout est préalloué : aucune allocation par image. Hors épisode et en plein jour, il ne dessine rien.
 */
import { METEO, METEO_WARN } from '../content/content';
import type { GameState, MeteoId } from '../sim/types';
import type { Camera } from './camera';
import { CIEL_CAP, alphaNuit, forceMeteo, nombreParticules, teinteCycle } from './cielMath';

const VOILE: Record<MeteoId, string> = { poussiere: '#c8903c', cendres: '#3a3438', crue: '#4a78a8' };
const VOILE_ALPHA: Record<MeteoId, number> = { poussiere: 0.26, cendres: 0.3, crue: 0.14 };
/** couleurs des voiles de nuit et de l'aube (aussi utilisées par les calques HTML) */
export const VOILE_NUIT = '#0b1233';
export const VOILE_CHAUD = '#ff9a50';
const TRAIT: Record<MeteoId, string> = { poussiere: '#e6c078', cendres: '#b8b0b0', crue: '#bfdcf5' };

export class Ciel {
  /** préférence « Jour et nuit » */
  jourNuit = true;
  /** Effets réduits : voile fixe, jour et nuit plus doux, aucune particule */
  calm = false;
  /** prefers-reduced-motion : rien qui défile */
  reduced = false;
  /** niveau de particules (0 normal, 1 réduit, 2 minimal) */
  level: 0 | 1 | 2 = 0;

  private px = new Float32Array(CIEL_CAP);
  private py = new Float32Array(CIEL_CAP);
  private v = new Float32Array(CIEL_CAP);
  private ph = new Float32Array(CIEL_CAP);
  private init = false;
  private lastT = -1;
  private lueur: HTMLCanvasElement | null = null;
  /**
   * Voiles de nuit en calques HTML posés sur la carte (le compositeur les mélange, presque sans coût) ;
   * sans eux, ils sont peints dans le canvas, ce qui coûte un remplissage plein écran par image.
   */
  voileDom: { nuit: HTMLElement; chaud: HTMLElement } | null = null;
  private domNuit = -1;
  private domChaud = -1;
  private majDom(nuit: number, chaud: number): void {
    const v = this.voileDom;
    if (v === null) return;
    const n = Math.round(nuit * 200) / 200, c = Math.round(chaud * 200) / 200;
    if (n !== this.domNuit) { this.domNuit = n; v.nuit.style.opacity = String(n); }
    if (c !== this.domChaud) { this.domChaud = c; v.chaud.style.opacity = String(c); }
  }

  constructor() {
    try { this.reduced = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { this.reduced = false; }
  }

  private graines(w: number, h: number): void {
    // positions et vitesses tirées une fois (le rendu n'utilise pas le hasard de la simulation)
    let s = 12345;
    const r = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < CIEL_CAP; i++) { this.px[i] = r() * w; this.py[i] = r() * h; this.v[i] = 0.6 + r() * 0.8; this.ph[i] = r() * 6.283; }
    this.init = true;
  }

  private spriteLueur(): HTMLCanvasElement | null {
    if (this.lueur) return this.lueur;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,170,220,0.9)');
    gr.addColorStop(0.4, 'rgba(210,120,255,0.35)');
    gr.addColorStop(1, 'rgba(180,100,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.lueur = c;
    return c;
  }

  /** Dessine le ciel par-dessus la scène. `dpr` : pixels du canvas par pixel CSS, `time` en secondes. */
  draw(g: CanvasRenderingContext2D, cam: Camera, dpr: number, time: number, state: GameState): void {
    const w = cam.w, h = cam.h;
    const wt = state.weather;
    const kind = wt !== undefined ? wt.kind : undefined;
    const m = kind !== undefined ? forceMeteo(state.tick, wt, METEO[kind].duree, METEO_WARN) : null;
    const cyc = this.jourNuit ? teinteCycle(state.tick) : null;
    const doux = this.calm || this.reduced;
    const aNuit = cyc !== null ? alphaNuit(cyc.nuit, doux) : 0;
    const meteoOn = m !== null && kind !== undefined && (m.force > 0 || m.avant > 0);
    const chaud = cyc !== null && aNuit >= 0.004 ? 0.07 * cyc.chaud * (doux ? 0.5 : 1) : 0;
    const dom = this.voileDom !== null;
    this.majDom(dom && aNuit >= 0.004 ? aNuit : 0, dom && chaud > 0.004 ? chaud : 0);
    const lueurOn = cyc !== null && cyc.nuit > 0.3 && !this.calm;
    if (!meteoOn && (dom ? !lueurOn : aNuit < 0.004)) { this.lastT = -1; return; }
    const dt = this.lastT < 0 ? 0 : Math.min(0.1, Math.max(0, time - this.lastT));
    this.lastT = time;
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.setLineDash([]);

    if (!dom && cyc !== null && aNuit >= 0.004) {
      g.globalAlpha = aNuit;
      g.fillStyle = VOILE_NUIT;
      g.fillRect(0, 0, w, h);
      if (chaud > 0.004) { g.globalAlpha = chaud; g.fillStyle = VOILE_CHAUD; g.fillRect(0, 0, w, h); }
    }

    if (meteoOn && m !== null && kind !== undefined) {
      const f = m.force > 0 ? m.force : m.avant;
      g.globalAlpha = VOILE_ALPHA[kind] * f * (doux ? 0.8 : 1);
      g.fillStyle = VOILE[kind];
      g.fillRect(0, 0, w, h);
      if (kind === 'crue' && m.force > 0 && !doux) {
        // reflets : une bande claire qui respire lentement
        g.globalAlpha = 0.05 * m.force * (0.6 + 0.4 * Math.sin(time * 1.3));
        g.fillStyle = '#e6f4ff';
        g.fillRect(0, h * 0.55, w, h * 0.45);
      }
      const fp = m.force > 0 ? m.force : m.avant * 2;
      const n = this.reduced ? 0 : nombreParticules(kind, this.level, this.calm, fp);
      if (n > 0) this.particules(g, kind, n, w, h, dt, time, fp);
    }

    if (cyc !== null && cyc.nuit > 0.3 && !this.calm) {
      const sp = this.spriteLueur();
      if (sp !== null) {
        const sx = cam.sx(state.brain.x + 0.5), sy = cam.sy(state.brain.y + 0.5);
        const R = Math.max(40, 4.5 * cam.zoom) * (1 + (this.reduced ? 0 : 0.06 * Math.sin(time * 1.6)));
        if (sx > -R && sx < w + R && sy > -R && sy < h + R) {
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = Math.min(0.5, (cyc.nuit - 0.3) * 0.7);
          g.drawImage(sp, sx - R, sy - R, R * 2, R * 2);
          g.globalCompositeOperation = 'source-over';
        }
      }
    }
    g.restore();
    g.globalAlpha = 1;
  }

  private particules(g: CanvasRenderingContext2D, kind: MeteoId, n: number, w: number, h: number, dt: number, time: number, f: number): void {
    if (!this.init) this.graines(w, h);
    const px = this.px, py = this.py, v = this.v, ph = this.ph;
    g.globalAlpha = Math.min(1, f) * (kind === 'cendres' ? 0.75 : 0.5);
    if (kind === 'cendres') {
      g.fillStyle = TRAIT.cendres;
      for (let i = 0; i < n; i++) {
        py[i] += (36 + 34 * v[i]) * dt;
        px[i] += (Math.sin(time * 0.8 + ph[i]) * 14 + 8) * dt;
        if (py[i] > h) py[i] -= h + 6;
        if (px[i] > w) px[i] -= w; else if (px[i] < 0) px[i] += w;
        const s = 1.5 + v[i];
        g.fillRect(px[i], py[i], s, s);
      }
      return;
    }
    g.strokeStyle = TRAIT[kind];
    g.lineCap = 'round';
    g.beginPath();
    if (kind === 'poussiere') {
      g.lineWidth = 1.3;
      for (let i = 0; i < n; i++) {
        px[i] += (320 + 260 * v[i]) * dt;
        if (px[i] > w + 60) px[i] -= w + 120;
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] - 26 * v[i] - 14, py[i] + 1.5);
      }
    } else {
      g.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        px[i] -= 150 * v[i] * dt;
        py[i] += 520 * v[i] * dt;
        if (py[i] > h + 20) py[i] -= h + 40;
        if (px[i] < -20) px[i] += w + 40;
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] + 3.2 * v[i], py[i] - 10 * v[i]);
      }
    }
    g.stroke();
  }
}
