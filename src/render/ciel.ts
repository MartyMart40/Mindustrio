/**
 * Ciel : météo visible (poussière, cendres, crue) et cycle jour et nuit, en repère écran.
 * Tout est préalloué : aucune allocation par image. Hors épisode et en plein jour, il ne dessine rien.
 */
import { METEO, METEO_WARN } from '../content/content';
import { getPref } from '../ui/confort';
import { normMode } from './couleurs';
import type { GameState, MeteoId } from '../sim/types';
import type { Camera } from './camera';
import { BRULURE_S, ECLAIR_S, ETINCELLES, TRACE_CAP, alphaOrage, brulure, eclatEclair, etincelle, flashEcran, traceEclair } from './orageMath';
import { CIEL_CAP, alphaNuit, avecEclipse, forceMeteo, nombreFlocons, nombreParticules, teinteCycle } from './cielMath';
import { dessinerEclipse } from './eclipseDessin';
import { styleCourant } from './style';
import { forceEclipse } from '../sim/eclipse';
import type { TeinteCycle } from './cielMath';
import { biomeOf } from '../content/content';
import { rafaleVent } from './ambianceBiomeMath';

const VOILE: Record<MeteoId, string> = { poussiere: '#c8903c', cendres: '#3a3438', crue: '#4a78a8', orage: '#1c2640', blizzard: '#e6f0fa', eruption: '#b0300e', miasmes: '#7c9a3a' };
const VOILE_ALPHA: Record<MeteoId, number> = { poussiere: 0.26, cendres: 0.3, crue: 0.14, orage: 0, blizzard: 0.4, eruption: 0.2, miasmes: 0.24 };
/** couleurs des voiles de nuit et de l'aube (aussi utilisées par les calques HTML) */
export const VOILE_NUIT = '#0b1233';
export const VOILE_CHAUD = '#ff9a50';
const TRAIT: Record<MeteoId, string> = { poussiere: '#e6c078', cendres: '#b8b0b0', crue: '#bfdcf5', orage: '#cfe0f8', blizzard: '#ffffff', eruption: '#ffb060', miasmes: '#c4e27c' };
/** teintes des voiles HTML de l'orage : ciel d'orage sombre, flash bleu pâle */
export const VOILE_ORAGE = '#141c33';
export const VOILE_FLASH = '#dbe8ff';

export class Ciel {
  /** préférence « Jour et nuit » */
  jourNuit = true;
  /** heure imposée à l'affichage (mode photo), null = cycle de la partie */
  cycleForce: TeinteCycle | null = null;
  /** la couche d'éclairage de nuit (eclairage.ts) remplace le voile de nuit simple et la lueur du cerveau */
  eclActif = false;
  /** facteur d'opacité du voile de nuit simple (style Encre : voile sépia plus marqué, sans éclairage coloré) */
  echelleNuit = 1;
  /** Effets réduits : voile fixe, jour et nuit plus doux, aucune particule */
  calm = false;
  /** prefers-reduced-motion : rien qui défile */
  reduced = false;
  /** niveau de particules (0 normal, 1 réduit, 2 minimal) */
  level: 0 | 1 | 2 = 0;
  /** qualité Basse : l'éclipse du coin du ciel se dessine en aplats */
  lowDetail = false;
  /** dernier éclair vu (clé) et instant où il a été vu pour la première fois (horloge de dessin, secondes) */
  private eclairCle = -1;
  private eclairVu = 0;
  private trace = new Float32Array(TRACE_CAP * 5);
  private etin = new Float32Array(4);
  private brule: HTMLCanvasElement | null = null;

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
  voileDom: { nuit: HTMLElement; chaud: HTMLElement; orage?: HTMLElement; flash?: HTMLElement } | null = null;
  private domNuit = -1;
  private domChaud = -1;
  private domOrage = -1;
  private domFlash = -1;
  private majDom(nuit: number, chaud: number, orage = 0, flash = 0): void {
    const v = this.voileDom;
    if (v === null) return;
    if (v.orage !== undefined) {
      const o = Math.round(orage * 200) / 200;
      if (o !== this.domOrage) { this.domOrage = o; v.orage.style.opacity = String(o); }
    }
    if (v.flash !== undefined) {
      const f = Math.round(flash * 100) / 100;
      if (f !== this.domFlash) { this.domFlash = f; v.flash.style.opacity = String(f); }
    }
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

  private spriteBrulure(): HTMLCanvasElement | null {
    if (this.brule) return this.brule;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(8,6,6,0.9)');
    gr.addColorStop(0.45, 'rgba(18,12,10,0.5)');
    gr.addColorStop(1, 'rgba(20,14,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.brule = c;
    return c;
  }

  /**
   * Dernier éclair de l'orage : âge en secondes d'horloge de dessin, ou -1 s'il n'est plus à montrer.
   * Un éclair déjà ancien dans la simulation (sauvegarde rechargée) n'est pas rejoué.
   */
  private ageEclair(state: GameState, time: number): number {
    const e = state.weather?.eclair;
    if (e === undefined) return -1;
    const cle = e.t * 65536 + e.n;
    if (cle !== this.eclairCle) {
      this.eclairCle = cle;
      this.eclairVu = state.tick - e.t > 20 ? -1e9 : time;
    }
    const a = time - this.eclairVu;
    return a >= 0 && a < BRULURE_S ? a : -1;
  }

  /** Éclair, étincelles et brûlure d'un impact : quelques traits, seulement pendant moins d'une seconde (brûlure : quelques secondes). */
  private foudre(g: CanvasRenderingContext2D, cam: Camera, state: GameState, age: number, doux: boolean): void {
    const e = state.weather?.eclair;
    if (e === undefined) return;
    const sx = cam.sx(e.x), sy = cam.sy(e.y);
    const R = 1.1 * cam.zoom;
    const marge = 2 * cam.zoom + 40;
    const dehors = sx < -marge || sx > cam.w + marge || sy < -marge || sy > cam.h + marge;
    // brûlure au sol, qui s'estompe
    const bru = brulure(age);
    if (bru > 0.01 && !dehors) {
      const sp = this.spriteBrulure();
      if (sp !== null) { g.globalAlpha = bru; g.drawImage(sp, sx - R, sy - R * 0.8, R * 2, R * 1.6); }
    }
    const k = eclatEclair(age, doux);
    if (k <= 0) { g.globalAlpha = 1; return; }
    const x0 = sx + (((e.n % 97) / 97) - 0.5) * 140, y0 = Math.min(-30, sy - cam.h * 0.9);
    const nSeg = traceEclair(e.n, x0, y0, sx, sy, this.trace);
    const t = this.trace;
    const contraste = normMode(getPref('couleurs')) === 'contraste';
    const ep = contraste ? 1.5 : 1;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // halo large et bleuté, puis cœur blanc
    for (let passe = 0; passe < 2; passe++) {
      g.strokeStyle = passe === 0 ? '#7da6ff' : '#ffffff';
      g.globalAlpha = (passe === 0 ? 0.35 : 0.95) * k;
      g.beginPath();
      for (let i = 0; i < nSeg; i++) {
        const w = t[i * 5 + 4];
        if (passe === 0 ? w > 0.9 : true) { g.moveTo(t[i * 5], t[i * 5 + 1]); g.lineTo(t[i * 5 + 2], t[i * 5 + 3]); }
      }
      g.lineWidth = (passe === 0 ? 13 : 3) * ep;
      g.stroke();
    }
    // branches plus fines
    g.globalAlpha = 0.6 * k; g.strokeStyle = '#d6e4ff'; g.lineWidth = 1.2 * ep;
    g.beginPath();
    for (let i = 0; i < nSeg; i++) if (t[i * 5 + 4] <= 0.9) { g.moveTo(t[i * 5], t[i * 5 + 1]); g.lineTo(t[i * 5 + 2], t[i * 5 + 3]); }
    g.stroke();
    // impact : éclat bref et étincelles (pas d'étincelles en effets réduits)
    if (!dehors && age < ECLAIR_S) {
      g.fillStyle = '#ffffff';
      g.globalAlpha = 0.55 * k;
      g.beginPath(); g.arc(sx, sy, R * 0.5 * (0.6 + age), 0, Math.PI * 2); g.fill();
      if (!doux && !this.calm) {
        g.strokeStyle = contraste ? '#ffffff' : '#ffe9a0';
        g.lineWidth = 1.6;
        for (let i = 0; i < ETINCELLES; i++) {
          etincelle(e.n, i, age, cam.zoom * 0.5, this.etin);
          g.globalAlpha = this.etin[3];
          const ex = sx + this.etin[0], ey = sy + this.etin[1];
          g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - this.etin[2] * 0.5, ey - this.etin[2] * 0.8); g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
  }

  /** Dessine le ciel par-dessus la scène. `dpr` : pixels du canvas par pixel CSS, `time` en secondes. */
  draw(g: CanvasRenderingContext2D, cam: Camera, dpr: number, time: number, state: GameState): void {
    const w = cam.w, h = cam.h;
    const wt = state.weather;
    const kind = wt !== undefined ? wt.kind : undefined;
    const m = kind !== undefined ? forceMeteo(state.tick, wt, METEO[kind].duree, METEO_WARN) : null;
    const fe = forceEclipse(state);
    const cyc = avecEclipse(this.cycleForce ?? (this.jourNuit ? teinteCycle(state.tick) : null), fe.ombre);
    const doux = this.calm || this.reduced;
    const aNuit = cyc !== null ? Math.min(0.85, alphaNuit(cyc.nuit, doux) * this.echelleNuit) : 0;
    const meteoOn = m !== null && kind !== undefined && (m.force > 0 || m.avant > 0);
    const chaud = cyc !== null && aNuit >= 0.004 ? 0.07 * cyc.chaud * (doux ? 0.5 : 1) : 0;
    const dom = this.voileDom !== null;
    const orage = kind === 'orage' && m !== null;
    const aOrage = orage && m !== null ? alphaOrage(m.force, m.avant, doux) : 0;
    const age = orage && m !== null && m.force > 0 ? this.ageEclair(state, time) : -1;
    const flash = age >= 0 ? flashEcran(age, doux) : 0;
    this.majDom(dom && !this.eclActif && aNuit >= 0.004 ? aNuit : 0, dom && chaud > 0.004 ? chaud : 0, dom ? aOrage : 0, dom ? flash : 0);
    const lueurOn = cyc !== null && cyc.nuit > 0.3 && !this.calm && !this.eclActif;
    // banquise : une neige fine tombe en permanence (pas en Effets réduits, ni avec le mouvement réduit)
    const biomeId = biomeOf(state.planet || 1).id;
    const nFlocons = !this.reduced && biomeId === 'banquise' ? nombreFlocons(this.level, this.calm) : 0;
    // volcan : une cendre fine tombe et des braises montent en permanence (même réglage que la neige)
    const nCendres = !this.reduced && biomeId === 'volcan' ? nombreFlocons(this.level, this.calm) : 0;
    const eclOn = fe.couv > 0.004;
    if (!meteoOn && nFlocons === 0 && nCendres === 0 && !eclOn && (dom ? !lueurOn : aNuit < 0.004)) { this.lastT = -1; return; }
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
      if (kind === 'orage') {
        // le ciel d'orage et le flash sont des voiles HTML ; à défaut, ils sont peints ici
        if (!dom) {
          if (aOrage > 0.004) { g.globalAlpha = aOrage; g.fillStyle = VOILE_ORAGE; g.fillRect(0, 0, w, h); }
          if (flash > 0.004) { g.globalAlpha = flash; g.fillStyle = VOILE_FLASH; g.fillRect(0, 0, w, h); }
        }
      } else {
        g.globalAlpha = VOILE_ALPHA[kind] * f * (doux ? 0.8 : 1);
        g.fillStyle = VOILE[kind];
        g.fillRect(0, 0, w, h);
      }
      if (kind === 'blizzard' && m.force > 0 && !doux) {
        // rafales : de larges bandes blanches qui traversent l'écran
        const r = (time * 0.37) % 1;
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 2; i++) {
          const u = (r + i * 0.5) % 1;
          g.globalAlpha = 0.16 * m.force * Math.sin(u * Math.PI);
          g.fillRect(-w * 0.2 + u * w * 1.4 - w * 0.35, h * (0.15 + 0.5 * ((i * 0.618 + Math.floor(time * 0.37 + i * 0.5) * 0.37) % 1)), w * 0.7, h * 0.22);
        }
      }
      if (kind === 'eruption' && m.force > 0 && !doux) {
        // le ciel bat comme un brasier : un voile orangé qui respire
        g.globalAlpha = 0.04 * m.force * (0.5 + 0.5 * Math.sin(time * 2.3 + Math.sin(time * 0.7) * 2));
        g.fillStyle = '#ff7a30';
        g.fillRect(0, 0, w, h);
      }
      if (kind === 'crue' && m.force > 0 && !doux) {
        // reflets : une bande claire qui respire lentement
        g.globalAlpha = 0.05 * m.force * (0.6 + 0.4 * Math.sin(time * 1.3));
        g.fillStyle = '#e6f4ff';
        g.fillRect(0, h * 0.55, w, h * 0.45);
      }
      const fp = m.force > 0 ? m.force : m.avant * 2;
      const n = this.reduced ? 0 : nombreParticules(kind, this.level, this.calm, fp);
      if (n > 0) this.particules(g, kind, n, w, h, dt, time, fp);
      if (age >= 0) this.foudre(g, cam, state, age, doux);
    }
    if (nFlocons > 0 && !(meteoOn && kind === 'blizzard' && m !== null && m.force > 0.5)) this.neige(g, nFlocons, w, h, dt, time);
    if (nCendres > 0 && !(meteoOn && kind === 'eruption' && m !== null && m.force > 0.5)) this.cendreVolcan(g, nCendres, w, h, dt, time, 0.5);

    if (cyc !== null && cyc.nuit > 0.3 && !this.calm && !this.eclActif) {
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
    if (eclOn) dessinerEclipse(g, w, h, fe.couv, time, { style: styleCourant(), contraste: normMode(getPref('couleurs')) === 'contraste', lowDetail: this.lowDetail, calm: doux });
    g.restore();
    g.globalAlpha = 1;
  }

  /** Cendre et braises du volcan : des flocons gris qui tombent en dérivant, des braises orange qui montent (deux tracés). */
  private cendreVolcan(g: CanvasRenderingContext2D, n: number, w: number, h: number, dt: number, time: number, force: number): void {
    if (!this.init) this.graines(w, h);
    const px = this.px, py = this.py, v = this.v, ph = this.ph;
    const contraste = normMode(getPref('couleurs')) === 'contraste';
    const braise = (i: number): boolean => i % 4 === 0;
    for (let i = 0; i < n; i++) {
      if (braise(i)) {
        py[i] -= (26 + 40 * v[i]) * dt;
        px[i] += (Math.sin(time * 1.3 + ph[i] * 9) * 16 + 6) * dt;
        if (py[i] < -6) py[i] += h + 12;
      } else {
        py[i] += (18 + 22 * v[i]) * dt;
        px[i] += (Math.sin(time * 0.7 + ph[i]) * 10 + 7) * dt;
        if (py[i] > h) py[i] -= h + 6;
      }
      if (px[i] < 0) px[i] += w; else if (px[i] > w) px[i] -= w;
    }
    g.globalAlpha = (contraste ? 0.85 : 0.55) * force * 1.8;
    g.fillStyle = contraste ? '#e8e0e0' : '#b6aaae';
    g.beginPath();
    for (let i = 0; i < n; i++) if (!braise(i)) { const s = 1.4 + 1.6 * v[i]; g.rect(px[i], py[i], s, s); }
    g.fill();
    g.globalAlpha = 0.95;
    g.fillStyle = contraste ? '#ffe040' : '#ff8a3a';
    g.beginPath();
    for (let i = 0; i < n; i++) if (braise(i)) { const s = 1.5 + 1.2 * v[i] * (0.6 + 0.4 * Math.sin(time * 9 + ph[i] * 50)); g.rect(px[i], py[i], s, s); }
    g.fill();
    g.globalAlpha = 1;
  }

  /** Neige ambiante : flocons lents qui dérivent et que les rafales poussent, un seul tracé. */
  private neige(g: CanvasRenderingContext2D, n: number, w: number, h: number, dt: number, time: number): void {
    if (!this.init) this.graines(w, h);
    const px = this.px, py = this.py, v = this.v, ph = this.ph;
    const contraste = normMode(getPref('couleurs')) === 'contraste';
    // les rafales de la banquise poussent les flocons vers la gauche (les plus légers partent le plus loin)
    const rafale = rafaleVent(time);
    for (let i = 0; i < n; i++) {
      py[i] += (22 + 22 * v[i]) * dt;
      px[i] += (Math.sin(time * 0.6 + ph[i]) * 10 - 6 - 150 * rafale * (0.35 + 0.65 * v[i])) * dt;
      if (py[i] > h) py[i] -= h + 6;
      if (px[i] < 0) px[i] += w; else if (px[i] > w) px[i] -= w;
    }
    // un halo bleuté (la neige blanche ne se verrait pas sur la neige), puis le flocon blanc
    g.globalAlpha = contraste ? 0.8 : 0.4;
    g.fillStyle = contraste ? '#1c3c78' : '#7fa4cc';
    g.beginPath();
    for (let i = 0; i < n; i++) { const s = 2.6 + 1.6 * v[i]; g.rect(px[i] - 0.6, py[i] - 0.6, s, s); }
    g.fill();
    g.globalAlpha = 0.95;
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < n; i++) { const s = 1.4 + 1.2 * v[i]; g.rect(px[i], py[i], s, s); }
    g.fill();
    g.globalAlpha = 1;
  }

  private particules(g: CanvasRenderingContext2D, kind: MeteoId, n: number, w: number, h: number, dt: number, time: number, f: number): void {
    if (!this.init) this.graines(w, h);
    const px = this.px, py = this.py, v = this.v, ph = this.ph;
    g.globalAlpha = Math.min(1, f) * (kind === 'cendres' || kind === 'blizzard' ? 0.75 : kind === 'orage' ? 0.55 : 0.5);
    if (kind === 'eruption') { this.cendreVolcan(g, n, w, h, dt, time, 1); return; }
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
    if (kind === 'orage') {
      // pluie battante : traits longs, en diagonale (le vent pousse vers la gauche)
      g.lineWidth = 1.4;
      for (let i = 0; i < n; i++) {
        px[i] -= 430 * v[i] * dt;
        py[i] += 980 * v[i] * dt;
        if (py[i] > h + 30) py[i] -= h + 60;
        if (px[i] < -30) px[i] += w + 60;
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] + 8.5 * v[i], py[i] - 19 * v[i]);
      }
    } else if (kind === 'blizzard') {
      // tourbillon : flocons et traînées poussés vers la gauche, par rafales
      g.lineWidth = 1.8;
      const raf = 0.75 + 0.25 * Math.sin(time * 1.3);
      for (let i = 0; i < n; i++) {
        px[i] -= (520 + 380 * v[i]) * raf * dt;
        py[i] += (90 + 60 * v[i]) * dt + Math.sin(time * 2 + ph[i]) * 20 * dt;
        if (px[i] < -40) { px[i] += w + 80; }
        if (py[i] > h + 10) py[i] -= h + 20;
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] + (18 + 22 * v[i]) * raf, py[i] - 2);
      }
    } else if (kind === 'poussiere') {
      g.lineWidth = 1.3;
      for (let i = 0; i < n; i++) {
        px[i] += (320 + 260 * v[i]) * dt;
        if (px[i] > w + 60) px[i] -= w + 120;
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] - 26 * v[i] - 14, py[i] + 1.5);
      }
    } else if (kind === 'miasmes') {
      // spores et gouttelettes de brume qui montent lentement en dérivant (petits points pâles, pas de traits)
      g.fillStyle = TRAIT.miasmes;
      for (let i = 0; i < n; i++) {
        py[i] -= (10 + 14 * v[i]) * dt;
        px[i] += Math.sin(time * 0.6 + ph[i]) * 12 * dt;
        if (py[i] < -6) py[i] += h + 12;
        if (px[i] > w) px[i] -= w; else if (px[i] < 0) px[i] += w;
        const s = 1.6 + 2 * v[i];
        g.fillRect(px[i], py[i], s, s);
      }
      return;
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
