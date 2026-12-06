/**
 * Traces de bataille au sol : cadavres, flaques d'acide, cratères, brûlures, taches de sève, débris.
 * Purement visuel : rien ici ne lit ni n'écrit l'état sauvegardé de la simulation. Les traces naissent
 * des effets (`Fx`) et des événements que la simulation émet déjà.
 *
 * Coût : au plus `cap` traces (160 en Haute), les plus vieilles disparaissent quand le plafond est
 * atteint. Chaque trace est un lutin pré-rendu une fois (voir tracesDessin.ts) posé avec une seule
 * copie d'image ; seules celles qui sont dans la vue sont dessinées. Le temps est celui de la
 * simulation (tics), donc tout s'arrête avec la pause et file avec la vitesse du jeu.
 *
 * Qualité graphique : Basse presque rien (cratères et débris, 24 au plus), Moyenne la moitié, Haute tout.
 * Effets réduits : traces statiques (ni apparition animée ni rétrécissement), elles s'estompent seulement.
 */
import type { CreatureId, Fx, HumanId, SimEvent } from '../sim/types';
import { TPS } from '../sim/types';
import { CREATURES, HUMANS } from '../content/content';
import { rayonCreature } from './shapes';
import { LutinsTraces } from './tracesDessin';
import { DUREE_CHUTE } from './animations';
import type { ResolveurCouleurs } from './tracesDessin';

export type KindTrace = 'cadavreH' | 'cadavreB' | 'aile' | 'flaque' | 'crater' | 'brulure' | 'seve' | 'debris';

export const KINDS_TRACE: KindTrace[] = ['cadavreH', 'cadavreB', 'aile', 'flaque', 'crater', 'brulure', 'seve', 'debris'];

export interface Trace {
  kind: KindTrace;
  /** type de bibitte, d'humain ou d'avant-poste dont la trace garde la couleur */
  id: string;
  x: number; y: number;
  rot: number;
  /** demi-côté du lutin en tuiles */
  size: number;
  variant: number;
  /** naissance et durée de vie, en secondes de jeu */
  t0: number; dur: number;
  alpha: number;
}

export interface ReglagesTraces {
  cap: number;
  /** types autorisés */
  kinds: ReadonlySet<KindTrace>;
  /** multiplicateur des durées de vie */
  duree: number;
  /** apparition animée et flaques qui rétrécissent (coupé en Effets réduits) */
  anime: boolean;
}

export const CAP_HAUTE = 160;
const TOUS: ReadonlySet<KindTrace> = new Set(KINDS_TRACE);
const PEU: ReadonlySet<KindTrace> = new Set<KindTrace>(['crater', 'debris']);
const MOYEN: ReadonlySet<KindTrace> = new Set<KindTrace>(['cadavreH', 'cadavreB', 'flaque', 'crater', 'brulure', 'seve', 'debris']);

/**
 * Réglages selon la préférence de qualité. En Auto, `lowDetail` (la résolution adaptative a baissé)
 * donne le niveau Moyenne ; sinon Haute.
 */
export function reglagesTraces(qualite: string, lowDetail: boolean, calm: boolean): ReglagesTraces {
  const anime = !calm;
  if (qualite === 'basse') return { cap: 24, kinds: PEU, duree: 0.6, anime };
  if (qualite === 'moyenne' || (qualite !== 'haute' && lowDetail)) return { cap: 80, kinds: MOYEN, duree: 0.75, anime };
  return { cap: CAP_HAUTE, kinds: TOUS, duree: 1, anime };
}

/** Hachage entier stable (0 à 1), pour varier les traces sans Math.random. */
export function hacher(a: number, b: number, c = 0): number {
  let h = (Math.imul(Math.round(a * 16) | 0, 374761393) + Math.imul(Math.round(b * 16) | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Opacité (0 à 1) d'une trace d'âge `age` et de durée `dur` : pleine pendant 40 % de sa vie, puis fondu doux. */
export function opaciteTrace(age: number, dur: number): number {
  if (!(dur > 0) || age >= dur) return 0;
  const f = dur * 0.4;
  if (age <= f) return 1;
  const u = (age - f) / (dur - f);
  return 1 - u * u * (3 - 2 * u);
}

/** Durées de vie de base en secondes de jeu (les cadavres : 20 à 40 s selon un hachage). */
const DUREE: Record<KindTrace, number> = { cadavreH: 30, cadavreB: 30, aile: 22, flaque: 16, crater: 45, brulure: 32, seve: 26, debris: 60 };
/** nombre maximal de traces d'un type, pour qu'un combat de crachats ne chasse pas les cadavres */
const PLAFOND_TYPE: Partial<Record<KindTrace, number>> = { flaque: 50, brulure: 36, seve: 30, aile: 40 };

export class Traces {
  reg: ReglagesTraces = reglagesTraces('haute', false, false);
  readonly liste: Trace[] = [];
  /** temps de jeu courant (secondes), tiré de state.tick */
  now = 0;
  private dernierTic = -1;
  private vus = new WeakSet<Fx>();
  private lutins: LutinsTraces | null = null;

  /** Applique les réglages ; si le plafond baisse, les plus vieilles sont retirées tout de suite. */
  regler(r: ReglagesTraces): void {
    const meme = r.cap === this.reg.cap && r.kinds === this.reg.kinds && r.duree === this.reg.duree && r.anime === this.reg.anime;
    this.reg = r;
    if (meme) return;
    for (let i = this.liste.length - 1; i >= 0; i--) if (!r.kinds.has(this.liste[i].kind)) this.liste.splice(i, 1);
    if (this.liste.length > r.cap) this.liste.splice(0, this.liste.length - r.cap);
  }

  clear(): void { this.liste.length = 0; this.dernierTic = -1; this.vus = new WeakSet<Fx>(); }

  /** Vrai si une trace de ce type serait acceptée (réglages). */
  accepte(kind: KindTrace): boolean { return this.reg.cap > 0 && this.reg.kinds.has(kind); }

  /** Ajoute une trace ; fusionne avec une trace jeune toute proche du même type (crachats répétés). */
  ajouter(kind: KindTrace, id: string, x: number, y: number, size: number, extra?: { rot?: number; dur?: number; alpha?: number }): void {
    if (!this.accepte(kind) || !isFinite(x) || !isFinite(y)) return;
    const L = this.liste;
    if (kind === 'flaque' || kind === 'brulure' || kind === 'crater' || kind === 'seve') {
      const r2 = (kind === 'seve' ? 1.4 : Math.max(0.5, size * 0.7)) ** 2;
      let n = 0;
      for (let i = L.length - 1; i >= 0; i--) {
        const t = L[i];
        if (t.kind !== kind) continue;
        n++;
        const dx = t.x - x, dy = t.y - y;
        if (dx * dx + dy * dy <= r2 && this.now - t.t0 < t.dur * 0.5) {
          // même endroit : la trace existante se rafraîchit et grossit un peu
          t.t0 = Math.max(t.t0, this.now - t.dur * 0.1);
          if (size > t.size) t.size = Math.min(size, t.size + 0.08);
          return;
        }
      }
      const max = PLAFOND_TYPE[kind];
      if (max !== undefined && n >= max) {
        for (let i = 0; i < L.length; i++) if (L[i].kind === kind) { L.splice(i, 1); break; }
      }
    }
    const h = hacher(x, y, kind.length * 31 + L.length);
    const dur = (extra?.dur ?? (DUREE[kind] * (kind === 'cadavreH' || kind === 'cadavreB' ? 2 / 3 + (2 / 3) * Math.min(h, 0.9999) : 1))) * this.reg.duree;
    if (L.length >= this.reg.cap) L.splice(0, L.length - this.reg.cap + 1);
    L.push({ kind, id, x, y, rot: extra?.rot ?? h * Math.PI * 2, size, variant: Math.floor(hacher(y, x, 7) * 3), t0: this.now, dur, alpha: extra?.alpha ?? 1 });
  }

  /** Lit les nouveaux effets de la simulation et fait avancer le temps. À appeler à chaque image avant le dessin. */
  observer(fxs: readonly Fx[], tic: number): void {
    if (tic < this.dernierTic || this.dernierTic < 0 || tic - this.dernierTic > TPS * 2) {
      // chargement, retour en arrière ou longue absence : ardoise propre, sans rejouer les anciens effets
      if (tic < this.dernierTic || this.dernierTic < 0) this.liste.length = 0;
      for (const f of fxs) this.vus.add(f);
      this.dernierTic = tic; this.now = tic / TPS;
      return;
    }
    this.dernierTic = tic; this.now = tic / TPS;
    for (let i = 0; i < fxs.length; i++) {
      const f = fxs[i];
      if (this.vus.has(f)) continue;
      this.vus.add(f);
      this.depuisFx(f);
    }
    if (tic % 30 === 0) this.purger();
  }

  private purger(): void {
    const L = this.liste, now = this.now;
    for (let i = L.length - 1; i >= 0; i--) if (now - L[i].t0 >= L[i].dur) L.splice(i, 1);
  }

  /** Effet de la simulation vers trace(s). */
  depuisFx(f: Fx): void {
    if (this.reg.cap <= 0) return;
    switch (f.kind) {
      case 'mort': {
        const id = f.id;
        if (id === undefined) break;
        if (f.humain) {
          if (id === 'bastion' || id === 'forteresse' || id === 'avant-poste') {
            this.ajouter('debris', id, f.x2, f.y2, id === 'forteresse' ? 2.4 : id === 'bastion' ? 1.7 : 1.1);
            break;
          }
          const h = HUMANS[id as HumanId];
          if (!h || h.boss === true) break;
          if (h.flying === true) this.ajouter('debris', id, f.x2, f.y2, 0.55, { dur: 40 });
          else this.ajouter('cadavreH', id, f.x2 + (hacher(f.x2, f.y2, 1) - 0.5) * 0.3, f.y2 + (hacher(f.x2, f.y2, 2) - 0.5) * 0.3, 0.6);
        } else {
          const c = CREATURES[id as CreatureId];
          // une bombe vivante a explosé : pas de carapace (le cratère suffit) ; la nuée de moucherons laisse peu
          if (!c || c.kamikaze !== undefined) break;
          if (c.swarm !== undefined && hacher(f.x2, f.y2, 3) > 0.34) break;
          const r = Math.max(0.35, Math.min(2.4, rayonCreature(id as CreatureId) * 1.15));
          this.ajouter('cadavreB', id, f.x2, f.y2, r);
          if (c.flying === true) {
            for (let k = 0; k < 2; k++) {
              const a = hacher(f.x2, f.y2, 10 + k) * Math.PI * 2, d = r * (0.8 + 0.5 * hacher(f.y2, f.x2, 20 + k));
              this.ajouter('aile', id, f.x2 + Math.cos(a) * d, f.y2 + Math.sin(a) * d, r * 0.8);
            }
          }
        }
        break;
      }
      case 'acide':
        if (!f.humain) this.ajouter('flaque', 'acide', f.x2, f.y2, 0.45 + 0.25 * hacher(f.x2, f.y2, 4));
        break;
      case 'flamme':
        // lance-flammes (cible distincte) ou souffle d'un sapeur ou du bombardement (même point)
        this.ajouter('brulure', 'feu', f.x2, f.y2, f.x1 === f.x2 && f.y1 === f.y2 ? 1.0 : 0.6);
        break;
      case 'tir':
        // obus d'artilleur ou canon du Mécha : petit cratère sur la cible
        if (f.humain && f.id === 'artilleur') this.ajouter('crater', 'obus', f.x2, f.y2, 0.8);
        else if (f.humain && f.id === 'mecha') this.ajouter('crater', 'obus', f.x2, f.y2, 1.1);
        else if (f.humain && f.id === 'zeppelin') this.ajouter('crater', 'obus', f.x2, f.y2, 0.9);
        break;
      default: break;
    }
  }

  /** Événements de la simulation vers trace(s). */
  depuisEvenement(ev: SimEvent): void {
    if (this.reg.cap <= 0) return;
    switch (ev.type) {
      case 'explosion': this.ajouter('crater', 'sapeur', ev.x, ev.y, 1.3); break;
      case 'bombe': this.ajouter('crater', 'bombe', ev.x, ev.y, Math.max(1.2, Math.min(3, ev.r * 0.8))); break;
      case 'bossBombe': this.ajouter('crater', 'bombardement', ev.x, ev.y, Math.max(1.4, Math.min(3.2, ev.r * 0.85))); break;
      case 'zepImpact':
        // l'épave s'écrase : grand cratère noirci et sol brûlé tout autour
        this.ajouter('crater', 'meteore', ev.x, ev.y, 4.2, { dur: 400 });
        this.ajouter('brulure', 'meteore', ev.x, ev.y, 6.5, { dur: 300, alpha: 0.8 });
        break;
      case 'meteoreImpact':
        // cratère qui reste (à peu près la durée de vie du fragment) et sol brûlé tout autour
        this.ajouter('crater', 'meteore', ev.x, ev.y, 2.3, { dur: 150 });
        this.ajouter('brulure', 'meteore', ev.x, ev.y, 3, { dur: 70, alpha: 0.7 });
        break;
      case 'coupe': this.ajouter('seve', 'seve', ev.x + 0.5, ev.y + 0.5, 0.5, { alpha: 0.8 }); break;
      default: break;
    }
  }

  /** Dessine les traces de la vue (repère monde : une unité = une tuile). */
  dessiner(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, zoom: number, dpr: number, coul: ResolveurCouleurs, stamp: string, contraste: boolean): void {
    const L = this.liste;
    if (!L.length) return;
    const lut = this.lutins ?? (this.lutins = new LutinsTraces());
    const kmode = contraste ? 0.55 : 1;
    const anime = this.reg.anime;
    const haute = this.reg.cap >= CAP_HAUTE;
    g.save();
    for (let i = 0; i < L.length; i++) {
      const t = L[i];
      const s = t.size;
      if (t.x + s < x0 || t.x - s > x1 || t.y + s < y0 || t.y - s > y1) continue;
      if (s * zoom * dpr < 3) continue;
      const age = this.now - t.t0;
      let a = opaciteTrace(age, t.dur) * t.alpha * kmode;
      // Haute : le cadavre apparaît en fondu pendant que l'unité finit de tomber (voir animations.ts), sans à-coup
      if (anime && haute && age < DUREE_CHUTE && (t.kind === 'cadavreH' || t.kind === 'cadavreB')) a *= age / DUREE_CHUTE;
      if (a <= 0.01) continue;
      const spr = lut.obtenir(t.kind, t.variant, t.id, stamp, coul);
      if (!spr) continue;
      let k = s;
      if (anime) {
        if (age < 0.3) { const u = age / 0.3; k *= 0.7 + 0.3 * (1 - (1 - u) * (1 - u)); }
        if (t.kind === 'flaque') k *= 1 - 0.18 * Math.min(1, age / t.dur);
      }
      g.globalAlpha = a;
      g.translate(t.x, t.y);
      g.rotate(t.rot);
      g.drawImage(spr, -k, -k, 2 * k, 2 * k);
      g.rotate(-t.rot);
      g.translate(-t.x, -t.y);
    }
    g.globalAlpha = 1;
    g.restore();
  }
}
