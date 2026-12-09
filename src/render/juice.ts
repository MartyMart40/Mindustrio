/**
 * Jus visuel : couche d'effets éphémères (étincelles, ondes, textes flottants, secousse) dessinée
 * par-dessus le monde, sans toucher au moteur de rendu. Réserve fixe de particules en tableaux typés,
 * aucune allocation par image. Seul `draw` touche au canvas ; le reste est de la logique pure.
 */
import { ITEMS, ITEM_ORDER, ORGANS } from '../content/content';
import type { Fx, GameState, SimEvent } from '../sim/types';
import type { OrganId } from '../sim/types';
import { brainR } from './brain';
import { bulleAutorisee, bulleDue } from './vie';
import type { Camera } from './camera';
import { ONDE_PORTEE, couleurStade, flashBossAlpha, lisereAlpha, lueurAlpha, poidsBords, sequenceFinale } from './moments';
import type { ExplosionFinale } from './moments';
import { NODES } from '../content/content';
import { nodeAt } from '../sim/world';
import { teinter as tc } from './teintes';
import { eclat, nbEclats } from './bourgeon';
import type { Eclat, NiveauBourgeon } from './bourgeon';

export const JUICE_CAP = 600;
export const JUICE_CAP_LOW = 250;
export const JUICE_CAP_MIN = 120;
const TEXTS = 16;
const TAU = Math.PI * 2;

const K_DOT = 0, K_RING = 1, K_SHOCK = 2;

/** Palette de base (index fixes) ; les couleurs de matière et d'organe s'ajoutent à la volée. */
const palette: string[] = [];
const palIndex = new Map<string, number>();
export function colorIndex(css: string): number {
  let i = palIndex.get(css);
  if (i === undefined) {
    if (palette.length >= 64) return 0;
    i = palette.length; palette.push(css); palIndex.set(css, i);
  }
  return i;
}
const C_CHAIR = colorIndex('#ff8fc0');
const C_CLAIR = colorIndex('#ffd0ee');
const C_SEVE = colorIndex('#d6ff6a');
const C_ROUGE = colorIndex('#ff5a3c');
const C_BLEU = colorIndex('#9fd0ff');
const C_ORANGE = colorIndex('#ffb45c');
const C_PALE = colorIndex('#c6f5a0');
const C_DEBRIS = colorIndex('#cfd8e8');
const C_SOMBRE = colorIndex('#5a2a45');
const C_TEXTE = colorIndex('#fff0f8');
const C_OR = colorIndex('#ffd96a');
const C_VIOLET = colorIndex('#b98cff');
const C_FEU = colorIndex('#ff7a2a');
const C_POCHE = colorIndex('#c08a52');
const C_BIO = colorIndex('#9be564');
const C_TERRE = colorIndex('#8c6034');
const C_TERRE2 = colorIndex('#5a3a1c');
const C_ACIDE = colorIndex('#d8e04a');
const C_EAU = colorIndex('#c6ecf6');
const C_EAU2 = colorIndex('#6fb4cc');
/** nombre de couleurs de base (les fixes ci-dessus) : seules celles-ci suivent la teinte de la colonie */
const N_BASE = palette.length;
/** couleur d'une particule : la teinte de la colonie s'applique aux couleurs de base (mémo dans teinter) */
function coul(i: number): string { return i < N_BASE ? tc(palette[i]) : palette[i]; }

interface GrowMem { i: number; ex: number; ey: number; stamp: number }

export class Juice {
  /** coupe toute la couche (pour mesurer son coût). */
  enabled = true;
  /** mouvement réduit demandé par le système : pas de secousse. */
  reduced = false;
  /** décalage de caméra dû à la secousse, en pixels écran. */
  ox = 0; oy = 0;
  /** Échelle des secousses (réglée par app.ts à chaque image) : 0 coupe tout, 1 est la force normale, SHAKE_TOUCH au doigt. */
  shakeScale = 1;
  /** Effets réduits (renderer.calm) : les grands moments passent en simple fondu, sans onde ni pulsation. */
  calm = false;
  /** niveau des animations d'organes (éclatement en morceaux à la destruction), réglé par app.ts selon la qualité */
  niveauOrganes: NiveauBourgeon = 'complet';

  private cap = JUICE_CAP;
  private lowDetail = false;
  private density = 1;
  private level: 0 | 1 | 2 = 0;
  private cursor = 0;
  private t = 0;

  readonly px = new Float32Array(JUICE_CAP);
  readonly py = new Float32Array(JUICE_CAP);
  readonly vx = new Float32Array(JUICE_CAP);
  readonly vy = new Float32Array(JUICE_CAP);
  readonly age = new Float32Array(JUICE_CAP);
  readonly dur = new Float32Array(JUICE_CAP);
  readonly r0 = new Float32Array(JUICE_CAP);
  readonly r1 = new Float32Array(JUICE_CAP);
  readonly wd = new Float32Array(JUICE_CAP);
  readonly grav = new Float32Array(JUICE_CAP);
  readonly col = new Uint8Array(JUICE_CAP);
  readonly kind = new Uint8Array(JUICE_CAP);

  // textes flottants (repère écran)
  private tx = new Float32Array(TEXTS);
  private ty = new Float32Array(TEXTS);
  private tdy = new Float32Array(TEXTS);
  private tAge = new Float32Array(TEXTS);
  private tDur = new Float32Array(TEXTS);
  private tCol = new Int16Array(TEXTS);
  private tStr: string[] = new Array(TEXTS).fill('');
  private tCur = 0;

  // secousse
  private shAmp = 0;
  private shStart = 0;

  // mémoires d'une image à l'autre
  private needSync = true;
  private lastNow = -1;
  private frameNo = 0;
  private orgBuild = new Map<number, number>();
  /** dernière position, type et état de santé vus de chaque organe : pour l'éclatement quand il disparaît */
  private orgVu = new Map<number, { x: number; y: number; type: OrganId; abime: boolean }>();
  private eclatTmp: Eclat = { ang: 0, vit: 0, taille: 0, teinte: 0 };
  /** compteur d'unités traitées vu la dernière fois, et heure de la dernière bulle, par organe de traitement */
  private orgDone = new Map<number, number>();
  private orgBulle = new Map<number, number>();
  private bullesImage = 0;
  private grow = new Map<number, GrowMem>();
  private growStamp = 0;
  private rooted = new Set<number>();
  private prevAbs = new Float64Array(ITEM_ORDER.length);
  private textAcc = new Float64Array(ITEM_ORDER.length);
  private lastText = 0;
  private waveTokens = 6;
  private seenFx = new WeakSet<Fx>();
  private lastHit = new Map<number, number>();
  private lastBrainHit = -10;
  private burstUntil = 0;
  // grands moments (horloge t en secondes ; -100 = rien en cours)
  private alertAt = -100; private alertDir = 0; private alertDir2: number | null = null;
  private lueurAt = -100; private lueurCol = 0;
  // chute d'un boss : flash blanc et série d'explosions (retards en secondes depuis `finaleAt`)
  private flashBossAt = -100;
  private finaleAt = -100; private finaleX = 0; private finaleY = 0; private finaleIdx = 0; private finaleSeq: ExplosionFinale[] = [];
  private lit = new Set<number>();
  private bx = 0; private by = 0; private br = 1;
  // vue courante (monde), mise à jour par observe
  private v0x = 0; private v0y = 0; private v1x = 0; private v1y = 0; private zoom = 22;

  constructor() {
    try { this.reduced = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { this.reduced = false; }
  }

  // ------------------------------------------------------------ réglages
  setLowDetail(low: boolean): void {
    this.lowDetail = low;
    this.applyCap();
  }
  /** Niveau de particules : 0 normal, 1 réduit, 2 minimal. */
  setParticleLevel(level: 0 | 1 | 2): void {
    this.level = level;
    this.applyCap();
  }
  private applyCap(): void {
    const base = this.lowDetail || this.level >= 1 ? JUICE_CAP_LOW : JUICE_CAP;
    this.cap = this.level >= 2 ? Math.min(base, JUICE_CAP_MIN) : base;
  }
  get capacity(): number { return this.cap; }

  /** Nombre de particules vivantes. */
  count(): number {
    let n = 0;
    for (let i = 0; i < JUICE_CAP; i++) if (this.age[i] < this.dur[i]) n++;
    return n;
  }

  /** Remise à zéro : plus de particules, et les mémoires se resynchronisent sans émettre. */
  reset(): void {
    this.age.fill(0); this.dur.fill(0);
    this.tAge.fill(0); this.tDur.fill(0);
    this.shAmp = 0; this.ox = 0; this.oy = 0;
    this.needSync = true;
    this.burstUntil = 0;
    this.alertAt = -100; this.lueurAt = -100;
    this.flashBossAt = -100; this.finaleSeq = []; this.finaleIdx = 0;
    this.lit.clear();
    this.lastHit.clear();
  }

  // ------------------------------------------------------------ allocation
  private alloc(): number {
    const cap = this.cap;
    for (let j = 0; j < cap; j++) {
      let i = this.cursor + j;
      if (i >= cap) i -= cap;
      if (this.age[i] >= this.dur[i]) { this.cursor = i + 1 >= cap ? 0 : i + 1; return i; }
    }
    return -1;
  }
  private dot(x: number, y: number, vx: number, vy: number, dur: number, r: number, col: number, grav = 0): void {
    const i = this.alloc();
    if (i < 0) return;
    this.px[i] = x; this.py[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    this.age[i] = 0; this.dur[i] = dur; this.r0[i] = r; this.r1[i] = 0; this.wd[i] = 0;
    this.grav[i] = grav; this.col[i] = col; this.kind[i] = K_DOT;
  }
  private ring(x: number, y: number, a: number, b: number, dur: number, col: number, width: number, shock = false): void {
    const i = this.alloc();
    if (i < 0) return;
    this.px[i] = x; this.py[i] = y; this.vx[i] = 0; this.vy[i] = 0;
    this.age[i] = 0; this.dur[i] = dur; this.r0[i] = a; this.r1[i] = b; this.wd[i] = width;
    this.grav[i] = 0; this.col[i] = col; this.kind[i] = shock ? K_SHOCK : K_RING;
  }
  private text(x: number, y: number, str: string, pastille: number, dy: number, dur = 1.1): void {
    let k = -1;
    for (let j = 0; j < TEXTS; j++) { const i = (this.tCur + j) % TEXTS; if (this.tAge[i] >= this.tDur[i]) { k = i; break; } }
    if (k < 0) k = this.tCur;
    this.tCur = (k + 1) % TEXTS;
    this.tx[k] = x; this.ty[k] = y; this.tdy[k] = dy; this.tAge[k] = 0; this.tDur[k] = dur;
    this.tCol[k] = pastille; this.tStr[k] = str;
  }
  /** Nombre d'éclats ajusté à la vitesse de jeu et à la qualité. */
  private n(c: number): number { return Math.max(1, Math.round(c * this.density)); }
  private burst(x: number, y: number, n: number, smin: number, smax: number, dur: number, r: number, c1: number, c2: number, grav: number): void {
    const m = this.n(n);
    for (let k = 0; k < m; k++) {
      const a = Math.random() * TAU, s = smin + Math.random() * (smax - smin);
      this.dot(x, y, Math.cos(a) * s, Math.sin(a) * s, dur * (0.7 + Math.random() * 0.5), r * (0.8 + Math.random() * 0.5), k & 1 ? c2 : c1, grav);
    }
  }
  private vis(x: number, y: number, m = 2): boolean {
    return x > this.v0x - m && x < this.v1x + m && y > this.v0y - m && y < this.v1y + m;
  }
  /** Secousse d'amplitude donnée (pixels écran). */
  shake(px: number): void {
    if (this.reduced || !this.enabled || this.shakeScale <= 0) return;
    const a = Math.min(5, px) * this.shakeScale;
    if (a > this.shAmp) { this.shAmp = a; this.shStart = a; }
  }

  // ------------------------------------------------------------ émissions directes (appelées par app.ts)
  /** Organe posé (commande réussie). */
  placed(x: number, y: number, type: OrganId): void {
    if (!this.enabled) return;
    const cx = x + 0.5, cy = y + 0.5;
    this.ring(cx, cy, 0.3, 1.1, 0.35, C_CLAIR, 0.09);
    for (let k = 0, m = this.n(8); k < m; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, s = 1.4 + Math.random() * 1.6;
      this.dot(cx, cy, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.3, 0.09 + Math.random() * 0.05, k & 1 ? C_CHAIR : C_CLAIR, 7);
    }
    const def = ORGANS[type];
    if (def) {
      let dy = 0;
      for (const id of ITEM_ORDER) {
        const v = (def.cost as Record<string, number | undefined>)[id];
        if (!v) continue;
        this.text(cx, cy - 0.3, '-' + Math.round(v), colorIndex(ITEMS[id].color), -dy, 1.0);
        dy += 13;
        if (dy > 13) break;
      }
    }
  }

  /** Coup (ou perte) sur un organe ou un segment. Un effet par case et par 0,3 s. */
  hit(x: number, y: number, lost = false): void {
    if (!this.enabled) return;
    const key = x * 4096 + y;
    const last = this.lastHit.get(key);
    if (last !== undefined && this.t - last < 0.3) return;
    if (this.lastHit.size > 200) this.lastHit.clear();
    this.lastHit.set(key, this.t);
    const cx = x + 0.5, cy = y + 0.5;
    this.ring(cx, cy, 0.5, 1.0, 0.4, C_ROUGE, 0.14);
    this.burst(cx, cy, 4, 1.2, 2.6, 0.4, 0.08, C_ROUGE, C_ORANGE, 3);
    if (lost) {
      this.burst(cx, cy, 14, 1.5, 4, 0.6, 0.1, C_ROUGE, C_ORANGE, 5);
      if (this.vis(cx, cy, 0)) this.shake(2);
    }
  }

  /** Événements de simulation qui méritent un retour visuel. */
  onEvent(ev: SimEvent, s: GameState): void {
    if (!this.enabled) return;
    switch (ev.type) {
      case 'cerveauTouche': {
        if (this.t - this.lastBrainHit < 0.45) break;
        this.lastBrainHit = this.t;
        this.shake(4);
        const R = brainR(s) + 0.5, cx = s.brain.x + 0.5, cy = s.brain.y + 0.5;
        for (let k = 0, m = this.n(8); k < m; k++) {
          const a = Math.random() * TAU;
          this.dot(cx + Math.cos(a) * R, cy + Math.sin(a) * R, Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0.5, 0.1, k & 1 ? C_CHAIR : C_CLAIR, 2);
        }
        break;
      }
      case 'avantPosteDetruit':
        this.blast(ev.x + 0.5, ev.y + 0.5);
        break;
      case 'bastionDetruit': case 'forteresseOuverte':
        this.grandeExplosion(ev.x + 0.5, ev.y + 0.5, ev.type === 'forteresseOuverte');
        break;
      case 'stade':
        this.passageStade(s, ev.stage);
        break;
      case 'assautDebut':
        this.alertAt = this.t; this.alertDir = s.waves.dir;
        this.alertDir2 = typeof s.waves.dir2 === 'number' ? s.waves.dir2 : null;
        break;
      case 'bossArrive': {
        // le boss paraît : liseré rouge du côté d'où il vient, onde de choc sur son point d'arrivée
        this.alertAt = this.t; this.alertDir = Math.atan2(ev.y - s.brain.y, ev.x - s.brain.x); this.alertDir2 = null;
        this.ring(ev.x, ev.y, 0.5, 7, 1, C_ROUGE, 0.3, true);
        if (this.vis(ev.x, ev.y, 10)) this.shake(3);
        break;
      }
      case 'bossPas': {
        // pas du mécha : le sol tremble (rien en Effets réduits), un nuage de poussière brune
        if (this.calm || this.reduced) break;
        this.ring(ev.x, ev.y, 0.8, 3.4, 0.5, C_TERRE, 0.2, true);
        this.burst(ev.x, ev.y, 10, 0.8, 2.6, 0.7, 0.14, C_TERRE, C_TERRE2, 2);
        if (this.vis(ev.x, ev.y, 14)) this.shake(2.6);
        break;
      }
      case 'gyroAlerte': {
        // départ de la ligne rouge : un anneau d'alerte rouge à l'entrée de la passe
        this.ring(ev.x, ev.y, 0.5, 4, 0.9, C_ROUGE, 0.3, true);
        break;
      }
      case 'gyroPasse': {
        // la passe de mitraillage commence : un tremblement bref si elle est à l'écran (rien en Effets réduits)
        if (!this.calm && !this.reduced && this.vis(ev.x, ev.y, 14)) this.shake(1.4);
        break;
      }
      case 'moissonVise': {
        // la Moissonneuse a choisi sa branche : un anneau rouge à son pied
        this.ring(ev.tx, ev.ty, 0.4, 2.2, 0.8, C_ROUGE, 0.22, true);
        break;
      }
      case 'moissonCoupe': {
        // la scie tranche un tentacule : gerbe de sève verte et d'étincelles orange, onde, petit tremblement (rien en Effets réduits)
        this.ring(ev.x, ev.y, 0.3, 3, 0.5, C_SEVE, 0.22, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 30, 1.2, 5.5, 0.9, 0.13, C_SEVE, C_PALE, 4);
        this.burst(ev.x, ev.y, 14, 2, 6, 0.4, 0.09, C_ORANGE, C_FEU, 0);
        if (this.vis(ev.x, ev.y, 12)) this.shake(1.2);
        break;
      }
      case 'moissonSurchauffe': {
        // la scie surchauffe : anneaux blancs et vapeur, comme la soupape du Rouleau mais plus brève
        this.ring(ev.x, ev.y, 0.6, 5, 1, C_EAU, 0.25, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 18, 0.6, 2.6, 1.2, 0.18, C_TEXTE, C_EAU, -0.5);
        break;
      }
      case 'phareExtinction': {
        // la lanterne de la Tour-phare surchauffe : le faisceau s'éteint, vapeur blanche et un anneau d'alerte rouge
        this.ring(ev.x, ev.y, 0.6, 6, 1.1, C_EAU, 0.28, true);
        this.ring(ev.x, ev.y, 0.4, 4, 0.9, C_ROUGE, 0.22, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 20, 0.6, 2.8, 1.3, 0.18, C_TEXTE, C_EAU, -0.6);
        break;
      }
      case 'phareRallume': {
        // le faisceau se rallume : un éclat chaud à la lanterne
        this.ring(ev.x, ev.y, 0.4, 3.5, 0.5, C_OR, 0.2, true);
        break;
      }
      case 'phareLeurre': {
        // un fanal capte le faisceau : anneau doré sur le fanal (le piège a mordu)
        this.ring(ev.tx, ev.ty, 0.4, 4.5, 0.9, C_OR, 0.26, true);
        this.ring(ev.tx, ev.ty, 0.3, 3, 0.7, C_BIO, 0.2, true);
        break;
      }
      case 'regieRepli': {
        // l'antenne se replie : l'onde de brouillage s'effondre en un anneau bleu qui se resserre, étincelles et vapeur
        this.ring(ev.x, ev.y, 0.9, 1.5, 0.9, C_EAU, 0.3, true);
        this.ring(ev.x, ev.y, 0.6, 8, 0.8, C_EAU, 0.22, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 18, 0.7, 2.6, 1.2, 0.14, C_TEXTE, C_EAU, -0.5);
        break;
      }
      case 'regieDeploie': {
        // l'antenne se redéploie : une onde bleue part de la Régie vers le bord de la zone
        this.ring(ev.x, ev.y, 0.5, 11, 1.1, C_EAU, 0.3, true);
        break;
      }
      case 'regieAntenne': {
        // l'antenne explose : gerbe d'étincelles, onde, tremblement bref
        this.ring(ev.x, ev.y, 0.7, 7, 1.0, C_ROUGE, 0.34, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 34, 1.0, 5.5, 1.1, 0.16, C_EAU, C_PALE, 3);
        this.burst(ev.x, ev.y, 12, 0.8, 3.5, 1, 0.14, C_DEBRIS, C_SOMBRE, 4);
        if (this.vis(ev.x, ev.y, 14)) this.shake(3);
        break;
      }
      case 'portiqueMarque': {
        // le portique annonce ses points de largage : une onde rouge part de lui
        this.ring(ev.x, ev.y, 0.6, 9, 1.0, C_ROUGE, 0.28, true);
        break;
      }
      case 'portiqueLargue': {
        // un conteneur touche le sol et s'ouvre : onde rouge, poussière, un tremblement bref (rien en Effets réduits)
        this.ring(ev.x, ev.y, 0.6, 4.5, 0.8, C_ROUGE, 0.3, true);
        this.ring(ev.x, ev.y, 0.4, 3, 0.6, C_TERRE, 0.22, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 20, 0.7, 3.2, 0.9, 0.15, C_TERRE, C_TERRE2, 3);
        if (this.vis(ev.x, ev.y, 14)) this.shake(2);
        break;
      }
      case 'excavVise': {
        // l'excavatrice choisit une racine : une onde jaune sur la racine visée
        this.ring(ev.tx, ev.ty, 0.5, 3.2, 0.9, C_TERRE2, 0.3, true);
        break;
      }
      case 'excavPlante': {
        // la roue descend : onde de terre, gerbe, un tremblement bref (rien en Effets réduits)
        this.ring(ev.x, ev.y, 0.6, 5, 0.9, C_TERRE, 0.3, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 22, 0.7, 3.4, 0.9, 0.15, C_TERRE, C_TERRE2, 3);
        if (this.vis(ev.x, ev.y, 14)) this.shake(2);
        break;
      }
      case 'excavBourrage': {
        // la roue se bourre : onde rouge, c'est la fenêtre
        this.ring(ev.x, ev.y, 0.6, 6, 1.0, C_ROUGE, 0.3, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 14, 0.5, 2.4, 0.8, 0.12, C_TERRE, C_TERRE2, 3);
        break;
      }
      case 'pompePlante': {
        // la Pompe-vampire se plante : onde de choc verte, gerbe de terre, un tremblement bref (rien en Effets réduits)
        this.ring(ev.x, ev.y, 0.6, 7, 1.0, C_BIO, 0.3, true);
        this.ring(ev.x, ev.y, 0.4, 4, 0.8, C_TERRE, 0.22, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 24, 0.8, 3.6, 1.0, 0.16, C_TERRE, C_TERRE2, 3);
        if (this.vis(ev.x, ev.y, 14)) this.shake(3);
        break;
      }
      case 'pompeAspire': {
        // une aspiration : un anneau vert se resserre sur le cerveau, la quantité prise s'affiche en rouge-vert au-dessus de lui, quelques gouttes à la cuve
        this.ring(ev.tx, ev.ty, 2.6, 1.2, 0.7, C_BIO, 0.2, false);
        let k = 0;
        for (const id of Object.keys(ev.pris) as (keyof typeof ITEMS)[]) {
          const v = ev.pris[id] ?? 0;
          if (v >= 1 && this.vis(ev.tx, ev.ty, 8) && k < 3) { this.text(ev.tx, ev.ty - 1.6, '-' + Math.round(v) + ' ' + ITEMS[id].name.toLowerCase(), colorIndex(ITEMS[id].color), -k * 13, 1.4); k++; }
        }
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 5, 0.5, 1.8, 0.7, 0.1, C_BIO, C_PALE, -0.4);
        break;
      }
      case 'pompePleine': {
        // cuve pleine : les vannes claquent, vapeur blanche
        this.ring(ev.x, ev.y, 0.6, 5, 0.9, C_EAU, 0.26, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 16, 0.6, 2.4, 1.2, 0.17, C_TEXTE, C_EAU, -0.5);
        break;
      }
      case 'pompeRend': {
        // la cuve éclate : une grande gerbe verte et la matière rendue s'affiche
        this.ring(ev.x, ev.y, 0.8, 9, 1.2, C_BIO, 0.34, true);
        let k = 0;
        for (const id of Object.keys(ev.rendu) as (keyof typeof ITEMS)[]) {
          const v = ev.rendu[id] ?? 0;
          if (v >= 1 && this.vis(ev.x, ev.y, 10) && k < 4) { this.text(ev.x, ev.y - 1.2, '+' + Math.round(v) + ' ' + ITEMS[id].name.toLowerCase(), colorIndex(ITEMS[id].color), -k * 13, 1.8); k++; }
        }
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 44, 1.2, 6.5, 1.2, 0.18, C_BIO, C_PALE, 3);
        this.burst(ev.x, ev.y, 14, 1, 4, 1, 0.14, C_DEBRIS, C_SOMBRE, 4);
        if (this.vis(ev.x, ev.y, 14)) this.shake(3);
        break;
      }
      case 'phareTir': {
        // canon-lampe : petite onde rouge sur l'organe éclairé (pas de tremblement)
        this.ring(ev.tx, ev.ty, 0.3, 1.8, 0.4, C_ROUGE, 0.2, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.tx, ev.ty, 8, 1, 3.5, 0.5, 0.09, C_ROUGE, C_ORANGE, 2);
        break;
      }
      case 'phareLanterne': {
        // la lanterne éclate : gerbe de verre et d'étincelles, onde blanche, tremblement
        this.ring(ev.x, ev.y, 0.5, 8, 1.1, C_TEXTE, 0.3, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 36, 1.5, 6.5, 1, 0.12, C_TEXTE, C_OR, 3);
        this.burst(ev.x, ev.y, 16, 1, 4, 1.2, 0.16, C_DEBRIS, C_SOMBRE, 4);
        if (this.vis(ev.x, ev.y, 14)) this.shake(3);
        break;
      }
      case 'rouleauSoupape': {
        // soupape du Rouleau-forge : anneaux blancs du sifflet, gerbe de vapeur, un tremblement bref (rien en Effets réduits)
        this.ring(ev.x, ev.y, 0.6, 7, 1.2, C_EAU, 0.3, true);
        this.ring(ev.x, ev.y, 0.4, 4.5, 0.8, C_TEXTE, 0.2, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 26, 0.8, 3.4, 1.4, 0.2, C_TEXTE, C_EAU, -0.6);
        if (this.vis(ev.x, ev.y, 10)) this.shake(1.6);
        break;
      }
      case 'bossCanon': {
        // coup de canon : flamme à la bouche, onde et gerbe d'éclats sur l'organe détruit
        this.ring(ev.tx, ev.ty, 0.3, 2.4, 0.5, C_ORANGE, 0.22, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 10, 1, 4, 0.4, 0.14, C_FEU, C_ORANGE, 0);
        this.burst(ev.tx, ev.ty, 24, 1.5, 6, 0.8, 0.11, C_FEU, C_DEBRIS, 6);
        if (this.vis(ev.tx, ev.ty, 6) || this.vis(ev.x, ev.y, 6)) this.shake(3.4);
        break;
      }
      case 'bossBombe': {
        // une bombe du croiseur : onde orange, éclats
        this.ring(ev.x, ev.y, 0.3, ev.r * 1.5, 0.4, C_ORANGE, 0.2, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 10, 1.2, 4, 0.5, 0.1, C_FEU, C_DEBRIS, 5);
        if (this.vis(ev.x, ev.y, 4)) this.shake(1.8);
        break;
      }
      case 'lanceImpact': {
        // épines qui éclatent en l'air : petite onde pâle et gerbe fine ; Effets réduits : l'onde seule
        if (!this.vis(ev.x, ev.y, 2)) break;
        this.ring(ev.x, ev.y, 0.15, ev.zep ? 1.5 : 1.1, 0.25, C_PALE, 0.07);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, ev.zep ? 6 : 8, 1.2, 3.4, 0.35, 0.07, C_CLAIR, C_PALE, 0);
        break;
      }
      case 'zepNacelle': {
        // une nacelle-canon saute : onde, gerbe d'éclats, la coque tressaute
        this.ring(ev.x, ev.y, 0.4, 3.2, 0.5, C_ORANGE, 0.2, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 18, 1.5, 5, 0.7, 0.12, C_FEU, C_DEBRIS, 4);
        if (this.vis(ev.x, ev.y, 10)) this.shake(3);
        break;
      }
      case 'zepChute': {
        // l'enveloppe est percée : elle prend feu, la chute commence (flash et onde, le reste se joue dans le rendu de l'épave)
        this.flashBossAt = this.t;
        this.ring(ev.x, ev.y, 0.6, 8, 1, C_ORANGE, 0.3, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 40, 1.5, 7, 1.4, 0.16, C_FEU, C_ORANGE, 2);
        if (this.vis(ev.x, ev.y, 12)) this.shake(4);
        break;
      }
      case 'zepImpact': {
        // l'épave s'écrase : onde de choc immense, gerbe de débris, le sol tremble
        this.ring(ev.x, ev.y, 0.8, 11, 1.1, C_ORANGE, 0.35, true);
        this.ring(ev.x, ev.y, 0.4, 6, 0.7, C_CLAIR, 0.25, true);
        this.burstUntil = this.t + 1.5;
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 60, 2, 9, 1.4, 0.16, C_DEBRIS, C_FEU, 8);
        this.burst(ev.x, ev.y, 24, 0.8, 3, 1.6, 0.24, C_FEU, C_ORANGE, -1.5);
        if (this.vis(ev.x, ev.y, 14)) this.shake(7);
        break;
      }
      case 'bossTombe': {
        // chute d'un boss : flash blanc, puis explosions en chaîne sur la carcasse, déflagration centrale
        const sobre = this.calm || this.reduced;
        this.flashBossAt = this.t;
        this.finaleAt = this.t; this.finaleX = ev.x; this.finaleY = ev.y; this.finaleIdx = 0;
        this.finaleSeq = sequenceFinale(ev.boss === 'croiseur' ? 3.6 : ev.boss === 'zeppelin' ? 6 : 3.2, sobre);
        break;
      }
      case 'planeteConquise':
        this.blast(s.brain.x + 0.5, s.brain.y + 0.5);
        this.burstUntil = this.t + 3;
        break;
      case 'jonction':
        this.burst(ev.x + 0.5, ev.y + 0.5, 10, 1.2, 3, 0.5, 0.07, C_SEVE, C_PALE, 0);
        break;
      case 'explosion': {
        // sapeur : onde de choc orange, gerbe d'étincelles, secousse si c'est dans la vue
        this.ring(ev.x, ev.y, 0.3, 2.6, 0.45, C_ORANGE, 0.2, true);
        this.burst(ev.x, ev.y, 22, 1.5, 5, 0.6, 0.1, C_FEU, C_ORANGE, 4);
        this.burst(ev.x, ev.y, 8, 0.8, 3, 0.7, 0.08, C_DEBRIS, C_DEBRIS, 6);
        if (this.vis(ev.x, ev.y, 4)) this.shake(6);
        break;
      }
      case 'serpentPlonge': {
        // le serpent s'abat : un anneau de vent pâle et un souffle d'étincelles claires (rien qu'un anneau en Effets réduits)
        this.ring(ev.x, ev.y, 0.5, 3.4, 0.5, C_BLEU, 0.14, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 14, 2, 6, 0.6, 0.08, C_CLAIR, C_BLEU, 2);
        break;
      }
      case 'serpentImpact': {
        // le corps écrase la cible : onde de choc, éclats et poussière, petite secousse (pas en Effets réduits : shake() la coupe)
        this.ring(ev.x, ev.y, 0.4, 4.2, 0.55, C_ORANGE, 0.22, true);
        this.burst(ev.x, ev.y, 22, 1.5, 6, 0.7, 0.1, C_FEU, C_ORANGE, 4);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 12, 0.8, 3.6, 0.8, 0.12, C_DEBRIS, C_TERRE, 6);
        if (this.vis(ev.x, ev.y, 6)) this.shake(3.5);
        break;
      }
      case 'nueeOuvre': {
        // le ventre s'ouvre : un anneau pâle sous la raie (rien d'autre en Effets réduits)
        this.ring(ev.x, ev.y, 0.8, 4.6, 0.7, C_ORANGE, 0.12, true);
        break;
      }
      case 'nueeSalve': {
        // une salve de bibittes s'échappe : anneau fin et petits points clairs
        this.ring(ev.x, ev.y, 0.4, 2.6, 0.45, C_PALE, 0.1);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 10, 1.2, 3.6, 0.7, 0.06, C_PALE, C_CLAIR, -1);
        break;
      }
      case 'tempeteEclair': {
        // impact d'un éclair de la Reine : un anneau bref, quelques étincelles claires (rien qu'un anneau en Effets réduits)
        this.ring(ev.x, ev.y, 0.2, 1.4, 0.3, C_BLEU, 0.1, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 6, 1.5, 4.5, 0.4, 0.06, C_CLAIR, C_BLEU, 2);
        break;
      }
      case 'tempeteCyclone': {
        // le Cyclone se forme : un large anneau de vent
        this.ring(ev.x, ev.y, 0.6, 4, 0.6, C_CLAIR, 0.16, true);
        break;
      }
      case 'tempeteCycloneFin': {
        // il se dissipe : onde, poussière et débris projetés (pas de secousse en Effets réduits : shake() la coupe)
        this.ring(ev.x, ev.y, 0.5, 4.6, 0.6, C_CLAIR, 0.2, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 16, 1.2, 5, 0.8, 0.1, C_DEBRIS, C_TERRE, 5);
        if (this.vis(ev.x, ev.y, 6)) this.shake(2.5);
        break;
      }
      case 'krakenSurgit': {
        // le Kraken remonte : grandes ondes, gerbe d'eau (rien que les ondes en Effets réduits)
        this.ring(ev.x, ev.y, 0.8, 5.2, 0.9, C_EAU, 0.1);
        this.ring(ev.x, ev.y, 0.5, 3.4, 0.7, C_EAU2, 0.12);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 22, 1.2, 4.8, 0.9, 0.09, C_EAU, C_EAU2, 5);
        if (this.vis(ev.x, ev.y, 8)) this.shake(2);
        break;
      }
      case 'krakenSaisit': {
        // un tentacule jaillit sur sa proie : éclaboussure à la proie
        this.ring(ev.tx, ev.ty, 0.2, 1.7, 0.45, C_EAU, 0.1);
        if (this.calm || this.reduced) break;
        this.burst(ev.tx, ev.ty, 10, 1, 3.4, 0.6, 0.07, C_EAU, C_EAU2, 5);
        break;
      }
      case 'krakenNoie': {
        // la proie passe sous l'eau : ondes qui se referment, bulles qui remontent
        this.ring(ev.x, ev.y, 0.2, 2.1, 0.7, C_EAU, 0.1);
        this.ring(ev.x, ev.y, 0.1, 1.2, 0.5, C_EAU2, 0.12);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 12, 0.4, 1.6, 1, 0.05, C_EAU, C_CLAIR, -1);
        break;
      }
      case 'krakenFouet': {
        // fouet sur un bastion ou un boss : éclats et poussière à l'impact
        this.ring(ev.tx, ev.ty, 0.3, 2.2, 0.4, C_DEBRIS, 0.14, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.tx, ev.ty, 14, 1.2, 4.2, 0.6, 0.08, C_DEBRIS, C_EAU, 4);
        if (this.vis(ev.tx, ev.ty, 5)) this.shake(1.6);
        break;
      }
      case 'surgit': {
        // fouisseuse : la terre gicle, une petite onde brune (rien qu'une onde en Effets réduits)
        this.ring(ev.x, ev.y, 0.2, 1.3, 0.35, C_TERRE, 0.12);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 14, 1.2, 3.6, 0.55, 0.09, C_TERRE, C_TERRE2, 9);
        if (this.vis(ev.x, ev.y, 3)) this.shake(1.5);
        break;
      }
      case 'bombe': {
        // bombe vivante : onde de choc sur tout le rayon, seconde onde pâle, éclaboussures d'acide et de chair
        this.ring(ev.x, ev.y, 0.3, ev.r, 0.5, C_ACIDE, 0.22, true);
        if (this.calm || this.reduced) break;
        this.ring(ev.x, ev.y, 0.2, ev.r * 0.7, 0.4, C_CLAIR, 0.12, true);
        this.burst(ev.x, ev.y, 26, 1.5, 5.5, 0.7, 0.1, C_ACIDE, C_SEVE, 4);
        this.burst(ev.x, ev.y, 12, 0.8, 3.2, 0.8, 0.12, C_CHAIR, C_ROUGE, 7);
        if (this.vis(ev.x, ev.y, 4)) this.shake(4);
        break;
      }
      case 'nuee': {
        // la nuée jaillit de la ruche : un anneau fin et une poignée de points clairs
        this.ring(ev.x, ev.y, 0.3, 1.8, 0.4, C_PALE, 0.08);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 14, 1, 3, 0.7, 0.05, C_PALE, C_CLAIR, -1);
        break;
      }
      case 'pocheCrevee': {
        // la poche éclate : onde brune, gerbe de chair, perte de biomasse en texte flottant
        const x = ev.x + 0.5, y = ev.y + 0.5;
        this.ring(x, y, 0.3, 2.8, 0.6, C_POCHE, 0.18, true);
        this.burst(x, y, 26, 1.2, 4.5, 0.8, 0.1, C_POCHE, C_SEVE, 5);
        this.text(x, y - 0.6, '-' + Math.round(ev.perte), C_BIO, -26, 1.6);
        if (this.vis(x, y, 5)) this.shake(3);
        break;
      }
      case 'archeEnvol': {
        // l'île décolle : grand anneau pâle sur le sol, poussière soulevée, secousse légère
        this.ring(ev.x, ev.y, 0.5, 7, 1.4, C_PALE, 0.16, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 30, 1.5, 5, 1.1, 0.1, C_TERRE, C_TERRE2, 8);
        if (this.vis(ev.x, ev.y, 8)) this.shake(3);
        break;
      }
      case 'archeChute': {
        // l'île s'écrase : onde de choc sur tout le rayon, gerbe de chair et de débris, forte secousse
        this.ring(ev.x, ev.y, 0.4, 9, 0.9, C_ROUGE, 0.3, true);
        this.ring(ev.x, ev.y, 0.3, 6, 0.7, C_CLAIR, 0.16, true);
        if (this.calm || this.reduced) break;
        this.burst(ev.x, ev.y, 46, 2, 8, 1.1, 0.12, C_CHAIR, C_ROUGE, 6);
        this.burst(ev.x, ev.y, 30, 1.2, 5, 1.2, 0.1, C_TERRE, C_TERRE2, 9);
        if (this.vis(ev.x, ev.y, 10)) this.shake(9);
        break;
      }
      case 'siteCapture': {
        const x = ev.x + 0.5, y = ev.y + 0.5;
        const c1 = ev.kind === 'relique' ? C_OR : ev.kind === 'antenne' ? C_BLEU : C_VIOLET;
        this.ring(x, y, 0.5, 5, 0.9, c1, 0.2, true);
        this.ring(x, y, 0.3, 3.2, 0.7, C_CLAIR, 0.12, true);
        this.burst(x, y, 36, 1.2, 5, 1, 0.1, c1, C_CLAIR, ev.kind === 'antenne' ? 5 : 0);
        if (this.vis(x, y, 6)) this.shake(ev.kind === 'antenne' ? 5 : 3);
        break;
      }
      default: break;
    }
  }

  /** Bastion ou forteresse détruits : double onde, gerbe de débris lourds, flash, secousse. */
  private grandeExplosion(x: number, y: number, forteresse: boolean): void {
    this.blast(x, y);
    this.ring(x, y, 0.6, forteresse ? 9 : 7, forteresse ? 1.1 : 0.9, C_ORANGE, 0.3, true);
    if (this.calm || this.reduced) return;
    this.burst(x, y, forteresse ? 36 : 24, 2, 8, 1.2, 0.15, C_DEBRIS, C_FEU, 9);
    this.burst(x, y, 10, 0.6, 2.4, 1.1, 0.2, C_FEU, C_ORANGE, -1.5);
    if (this.vis(x, y, 8)) this.shake(forteresse ? 5 : 4.5);
  }

  /** Passage de stade : lueur du cerveau, onde colorée qui traverse le tapis (fondu seul en version sobre). */
  private passageStade(s: GameState, stage: number): void {
    const c = colorIndex(couleurStade(stage));
    this.lueurAt = this.t; this.lueurCol = c;
    if (this.calm || this.reduced) return;
    const x = s.brain.x + 0.5, y = s.brain.y + 0.5;
    this.ring(x, y, 1, ONDE_PORTEE, 1.6, c, 0.5, true);
    this.ring(x, y, 0.5, ONDE_PORTEE * 0.7, 1.2, C_CLAIR, 0.3, true);
    this.burst(x, y, 24, 3, 9, 1, 0.12, c, C_CLAIR, 0);
  }

  /** Grosse onde de choc bleue double, débris, secousse. */
  private blast(x: number, y: number): void {
    this.ring(x, y, 0.4, 4.2, 0.7, C_BLEU, 0.22, true);
    this.ring(x, y, 0.2, 2.8, 0.55, C_CLAIR, 0.14, true);
    this.burst(x, y, 40, 1.5, 6, 0.9, 0.12, C_BLEU, C_DEBRIS, 6);
    this.burst(x, y, 12, 1, 4, 0.8, 0.1, C_ORANGE, C_ORANGE, 6);
    if (this.vis(x, y, 6)) this.shake(5);
  }

  // ------------------------------------------------------------ observation de l'état
  private sync(s: GameState): void {
    this.needSync = false;
    this.orgBuild.clear(); this.orgDone.clear(); this.orgBulle.clear(); this.orgVu.clear();
    for (const o of s.organs.values()) { this.orgBuild.set(o.id, o.building); this.orgVu.set(o.id, { x: o.x, y: o.y, type: o.type, abime: o.hp < o.maxHp }); }
    this.grow.clear();
    for (const j of s.growth) {
      const e = j.path[j.path.length - 1];
      this.grow.set(j.id, { i: j.index, ex: e ? e.x : 0, ey: e ? e.y : 0, stamp: this.growStamp });
    }
    this.rooted.clear(); this.lit.clear();
    for (const [k, seg] of s.segments) if (seg.rooted) { this.rooted.add(k); if (seg.connected) this.lit.add(k); }
    for (let i = 0; i < ITEM_ORDER.length; i++) { this.prevAbs[i] = s.stats.absorbed[ITEM_ORDER[i]] || 0; this.textAcc[i] = 0; }
    for (const f of s.fx) this.seenFx.add(f);
    this.lastText = this.t;
    this.bx = s.brain.x + 0.5; this.by = s.brain.y + 0.5; this.br = brainR(s);
  }

  /**
   * À appeler une fois par image, après les tics de simulation.
   * `now` en secondes (horloge murale), `speed` la vitesse de jeu (0 = pause).
   */
  observe(s: GameState, cam: Camera, now: number, speed: number): void {
    const gap = now - this.lastNow;
    this.lastNow = now;
    this.frameNo++;
    const hw = cam.w / 2 / cam.zoom, hh = cam.h / 2 / cam.zoom;
    this.v0x = cam.x - hw; this.v1x = cam.x + hw; this.v0y = cam.y - hh; this.v1y = cam.y + hh; this.zoom = cam.zoom;
    this.bx = s.brain.x + 0.5; this.by = s.brain.y + 0.5; this.br = brainR(s);
    if (!this.enabled) { this.needSync = true; return; }
    if (this.needSync || !(gap >= 0) || gap > 0.5) { this.sync(s); return; }
    if (speed <= 0) return;
    this.density = (speed >= 4 ? 0.5 : 1) * (this.lowDetail ? 0.6 : 1) * (this.level >= 2 ? 0.5 : this.level === 1 ? 0.7 : 1);

    // chute d'un boss : explosions en chaîne
    while (this.finaleIdx < this.finaleSeq.length && this.t - this.finaleAt >= this.finaleSeq[this.finaleIdx].delai) {
      const e = this.finaleSeq[this.finaleIdx++];
      const x = this.finaleX + e.dx, y = this.finaleY + e.dy, last = this.finaleIdx === this.finaleSeq.length;
      this.ring(x, y, 0.5, 2 + 6 * e.taille, 0.5 + 0.5 * e.taille, C_ORANGE, 0.28, true);
      if (last) this.ring(x, y, 0.5, 14, 1.4, C_CLAIR, 0.4, true);
      if (!(this.calm || this.reduced)) {
        this.burst(x, y, Math.round(10 + 40 * e.taille), 1.5, 4 + 6 * e.taille, 0.7 + 0.6 * e.taille, 0.14, C_FEU, C_ORANGE, 5);
        this.burst(x, y, Math.round(4 + 14 * e.taille), 1, 6 + 4 * e.taille, 1 + 0.6 * e.taille, 0.16, C_DEBRIS, C_DEBRIS, 9);
        if (this.vis(x, y, 14)) this.shake(last ? 5 : 2 + 2.5 * e.taille);
      }
    }
    // organes terminés
    for (const o of s.organs.values()) {
      const p = this.orgBuild.get(o.id);
      if (p !== undefined && p > 0 && o.building === 0 && this.vis(o.x + 0.5, o.y + 0.5)) this.organDone(o.x + 0.5, o.y + 0.5, o.type);
      this.orgBuild.set(o.id, o.building);
      const vu = this.orgVu.get(o.id);
      if (vu) { vu.x = o.x; vu.y = o.y; vu.type = o.type; vu.abime = o.hp < o.maxHp; }
      else this.orgVu.set(o.id, { x: o.x, y: o.y, type: o.type, abime: o.hp < o.maxHp });
    }
    // organes disparus : éclatement en morceaux (violent s'il était abîmé : détruit, sinon simple retrait)
    if (this.orgVu.size > s.organs.size) {
      for (const [id, vu] of this.orgVu) {
        if (s.organs.has(id)) continue;
        this.orgVu.delete(id); this.orgBuild.delete(id);
        if (this.vis(vu.x + 0.5, vu.y + 0.5)) this.organEclate(vu.x + 0.5, vu.y + 0.5, vu.type, id, vu.abime);
      }
    }
    // bulles de production : un compteur d'unités traitées en hausse (lecture seule, la simulation ne change pas)
    this.bullesImage = 0;
    const permis = bulleAutorisee({ calm: this.calm, reduced: this.reduced, lowDetail: this.lowDetail }, this.level);
    for (const o of s.organs.values()) {
      const def = ORGANS[o.type];
      if (!def || !def.maxRate) continue;
      const done = o.done ?? 0;
      const avant = this.orgDone.get(o.id);
      this.orgDone.set(o.id, done);
      if (!permis || !o.connected || o.building > 0 || this.bullesImage >= 3) continue;
      if (!bulleDue(avant, done, this.orgBulle.get(o.id) ?? -10, this.t)) continue;
      if (!this.vis(o.x + 0.5, o.y + 0.5) || this.zoom < 9) continue;
      this.orgBulle.set(o.id, this.t);
      this.bullesImage++;
      this.bulle(o.x + 0.5, o.y + 0.5, def.color);
    }
    if (this.frameNo % 120 === 0 && this.orgBuild.size > s.organs.size) {
      for (const id of this.orgBuild.keys()) if (!s.organs.has(id)) this.orgBuild.delete(id);
    }
    if (this.frameNo % 120 === 0 && this.orgDone.size > s.organs.size) {
      for (const id of this.orgDone.keys()) if (!s.organs.has(id)) { this.orgDone.delete(id); this.orgBulle.delete(id); }
    }

    // pousses
    const stamp = ++this.growStamp;
    for (const j of s.growth) {
      let m = this.grow.get(j.id);
      const e = j.path[j.path.length - 1];
      if (m === undefined) {
        m = { i: j.index, ex: e ? e.x : 0, ey: e ? e.y : 0, stamp };
        this.grow.set(j.id, m);
      } else if (j.index > m.i) {
        const t = j.path[Math.min(j.index, j.path.length) - 1];
        if (t && this.vis(t.x + 0.5, t.y + 0.5)) this.spores(t.x + 0.5, t.y + 0.5);
      }
      m.i = j.index; m.stamp = stamp;
      if (e) { m.ex = e.x; m.ey = e.y; }
    }
    for (const [id, m] of this.grow) {
      if (m.stamp === stamp) continue;
      if (this.vis(m.ex + 0.5, m.ey + 0.5)) {
        this.burst(m.ex + 0.5, m.ey + 0.5, 6, 0.8, 2, 0.45, 0.08, C_CHAIR, C_CLAIR, 1);
        this.ring(m.ex + 0.5, m.ey + 0.5, 0.15, 0.6, 0.3, C_CHAIR, 0.07);
      }
      this.grow.delete(id);
    }

    // enracinement (balayage toutes les 20 images)
    if (this.frameNo % 20 === 0) {
      for (const [k, seg] of s.segments) {
        if (seg.rooted && seg.connected && !this.lit.has(k)) {
          this.lit.add(k);
          this.gisementRelie(s, seg.x, seg.y);
        }
        if (!seg.rooted || this.rooted.has(k)) continue;
        this.rooted.add(k);
        if (this.vis(seg.x + 0.5, seg.y + 0.5)) this.rootedFx(seg.x + 0.5, seg.y + 0.5);
      }
      if (this.rooted.size > 0) {
        for (const k of this.rooted) {
          const seg = s.segments.get(k);
          if (seg === undefined || !seg.rooted) this.rooted.delete(k);
        }
      }
    }

    // arrivées au cerveau
    this.waveTokens = Math.min(6, this.waveTokens);
    for (let i = 0; i < ITEM_ORDER.length; i++) {
      const a = s.stats.absorbed[ITEM_ORDER[i]] || 0;
      const d = a - this.prevAbs[i];
      this.prevAbs[i] = a;
      if (d <= 0) continue;
      this.textAcc[i] += d;
      if (this.waveTokens >= 1 && this.vis(this.bx, this.by, this.br + 2)) { this.waveTokens -= 1; this.brainWave(i); }
    }
    if (this.t - this.lastText >= 2) {
      this.lastText = this.t;
      const show = this.zoom >= 14 && this.vis(this.bx, this.by, this.br + 1);
      let k = 0;
      for (let i = 0; i < ITEM_ORDER.length; i++) {
        const v = Math.floor(this.textAcc[i]);
        if (v >= 1 && show && k < 4) { this.text(this.bx, this.by - this.br - 0.7, '+' + v, colorIndex(ITEMS[ITEM_ORDER[i]].color), -k * 13, 1.5); k++; }
        if (v >= 1 || !show) this.textAcc[i] = 0;
      }
    }

    // effets de la simulation
    const fxs = s.fx;
    for (let i = 0; i < fxs.length; i++) {
      const f = fxs[i];
      if (this.seenFx.has(f)) continue;
      this.seenFx.add(f);
      this.fxEvent(f, fxs.length);
    }

    // gerbe continue de la planète conquise
    if (this.t < this.burstUntil && this.vis(this.bx, this.by, 4)) {
      for (let k = 0, m = this.n(2); k < m; k++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, sp = 3 + Math.random() * 3;
        this.dot(this.bx, this.by, Math.cos(a) * sp, Math.sin(a) * sp, 0.9, 0.11, k & 1 ? C_CHAIR : C_CLAIR, 6);
      }
    }
  }

  /** Gisement de fer, d'or, de méthane ou d'ichor relié : petit éclat de la couleur de la matière. */
  private gisementRelie(s: GameState, x: number, y: number): void {
    if (!this.vis(x + 0.5, y + 0.5)) return;
    const n = nodeAt(s, x, y);
    if (!n || n.kind < 2) return;
    const def = NODES[n.kind];
    if (!def) return;
    const c = colorIndex(def.color);
    this.ring(x + 0.5, y + 0.5, 0.3, 2.2, 0.6, c, 0.16, true);
    if (this.calm || this.reduced) return;
    this.burst(x + 0.5, y + 0.5, 12, 1, 3.4, 0.7, 0.1, c, C_CLAIR, 1);
  }
  private spores(x: number, y: number): void {
    for (let k = 0, m = Math.max(1, Math.round((2 + (Math.random() < 0.5 ? 1 : 0)) * this.density)); k < m; k++) {
      const a = Math.random() * TAU, s = 0.5 + Math.random() * 0.9;
      this.dot(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.3, 0.07 + Math.random() * 0.04, C_CHAIR);
    }
  }
  /** Un organe disparaît : des morceaux de sa couleur et de chair sombre sont projetés et retombent (pseudo-aléa par hash, voir bourgeon.ts). */
  private organEclate(x: number, y: number, type: OrganId, id: number, violent: boolean): void {
    const n = nbEclats(this.niveauOrganes, violent);
    if (n <= 0) return;
    const c = colorIndex(ORGANS[type] ? ORGANS[type].color : '#ffd0ee');
    const e = this.eclatTmp, v = violent ? 1 : 0.55;
    for (let k = 0; k < n; k++) {
      eclat(id, k, n, e);
      this.dot(x, y, Math.cos(e.ang) * e.vit * v, Math.sin(e.ang) * e.vit * v - 0.8, 0.55 + 0.25 * (k & 3) / 3, e.taille, e.teinte ? C_SOMBRE : c, 7);
    }
    if (violent && this.niveauOrganes !== 'fixe') this.ring(x, y, 0.3, 1.2, 0.4, c, 0.1);
  }
  private organDone(x: number, y: number, type: OrganId): void {
    const c = colorIndex(ORGANS[type] ? ORGANS[type].color : '#ffd0ee');
    this.ring(x, y, 0.3, 1.0, 0.4, c, 0.1);
    this.burst(x, y, 8, 1, 3, 0.5, 0.09, c, C_CLAIR, 2);
  }
  /** Petite bulle qui monte d'un organe de traitement quand il sort un produit. */
  private bulle(x: number, y: number, css: string): void {
    const c = colorIndex(css);
    this.dot(x + 0.08, y - 0.3, 0.1, -0.9, 0.55, 0.075, c, -0.4);
    this.ring(x, y - 0.25, 0.1, 0.35, 0.3, C_CLAIR, 0.04);
  }
  private rootedFx(x: number, y: number): void {
    this.ring(x, y, 1.1, 0.25, 0.45, C_PALE, 0.08);
    for (let k = 0, m = this.n(6); k < m; k++) {
      const a = (k / 6) * TAU + Math.random() * 0.5, R = 0.9;
      this.dot(x + Math.cos(a) * R, y + Math.sin(a) * R, -Math.cos(a) * R / 0.4, -Math.sin(a) * R / 0.4, 0.4, 0.07, C_SEVE);
    }
  }
  private brainWave(i: number): void {
    const c = colorIndex(ITEMS[ITEM_ORDER[i]].color), R = this.br + 0.5;
    this.ring(this.bx, this.by, R - 0.1, R + 0.45, 0.4, c, 0.09);
    for (let k = 0, m = this.n(1 + Math.floor(Math.random() * 3)); k < m; k++) {
      const a = Math.random() * TAU, d = 0.35;
      this.dot(this.bx + Math.cos(a) * R, this.by + Math.sin(a) * R, -Math.cos(a) * R / d, -Math.sin(a) * R / d, d, 0.08, c);
    }
  }
  private fxEvent(f: Fx, total: number): void {
    switch (f.kind) {
      case 'absorbe': {
        if (!this.vis(f.x1, f.y1)) break;
        for (let k = 0, m = this.n(5); k < m; k++) {
          const sx = f.x1 + (f.x1 === f.x2 && f.y1 === f.y2 ? (Math.random() - 0.5) * 1.2 : (Math.random() - 0.5) * 0.4);
          const sy = f.y1 + (f.x1 === f.x2 && f.y1 === f.y2 ? (Math.random() - 0.5) * 1.2 : (Math.random() - 0.5) * 0.4);
          this.dot(sx, sy, (f.x2 - sx) / 0.4, (f.y2 - sy) / 0.4, 0.4, 0.08, k & 1 ? C_SEVE : C_PALE);
        }
        break;
      }
      case 'mort': {
        if (!this.vis(f.x2, f.y2)) break;
        const big = f.ttl >= 15;
        const a = f.humain ? C_BLEU : C_CHAIR, b = f.humain ? C_ORANGE : C_CLAIR;
        this.burst(f.x2, f.y2, big ? 24 : 10, 1.2, big ? 5 : 3.4, 0.7, 0.1, a, b, 5);
        this.ring(f.x2, f.y2, 0.2, big ? 2.2 : 1.0, big ? 0.5 : 0.35, a, big ? 0.16 : 0.1, big);
        if (big) this.shake(3);
        break;
      }
      case 'tir': {
        if (f.humain || this.lowDetail || total > 40 || !this.vis(f.x2, f.y2)) break;
        for (let k = 0, m = this.n(2); k < m; k++) {
          const ang = Math.random() * TAU;
          this.dot(f.x2, f.y2, Math.cos(ang) * 1.6, Math.sin(ang) * 1.6, 0.25, 0.06, C_CHAIR);
        }
        break;
      }
      default: break;
    }
  }

  // ------------------------------------------------------------ avance
  /** Avance les particules de `dt` secondes (logique pure). */
  update(dt: number): void {
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) dt = 0.25;
    this.t += dt;
    this.waveTokens = Math.min(6, this.waveTokens + dt * 6);
    for (let i = 0; i < JUICE_CAP; i++) {
      if (this.age[i] >= this.dur[i]) continue;
      this.age[i] += dt;
      if (this.age[i] >= this.dur[i]) continue;
      if (this.kind[i] === K_DOT) {
        this.vy[i] += this.grav[i] * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
      }
    }
    for (let i = 0; i < TEXTS; i++) if (this.tAge[i] < this.tDur[i]) this.tAge[i] += dt;
    if (this.shAmp > 0) {
      this.shAmp -= (this.shStart / 0.25) * dt;
      if (this.shAmp <= 0) { this.shAmp = 0; this.ox = 0; this.oy = 0; }
      else { this.ox = (Math.random() * 2 - 1) * this.shAmp; this.oy = (Math.random() * 2 - 1) * this.shAmp; }
    } else { this.ox = 0; this.oy = 0; }
    if (this.reduced || this.shakeScale <= 0) { this.shAmp = 0; this.ox = 0; this.oy = 0; }
  }

  // ------------------------------------------------------------ dessin
  private used = new Uint8Array(64);
  draw(g: CanvasRenderingContext2D, cam: Camera, dpr: number, _time: number, lowDetail: boolean): void {
    if (!this.enabled) return;
    const z = cam.zoom;
    const hw = cam.w / 2 / z + 1, hh = cam.h / 2 / z + 1;
    const x0 = cam.x - hw, x1 = cam.x + hw, y0 = cam.y - hh, y1 = cam.y + hh;
    g.save();
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.w / 2 - cam.x * z), dpr * (cam.h / 2 - cam.y * z));
    g.setLineDash([]);
    const near = z >= 9;

    if (near) {
      const used = this.used;
      used.fill(0);
      let any = false;
      for (let i = 0; i < JUICE_CAP; i++) {
        if (this.kind[i] !== K_DOT || this.age[i] >= this.dur[i]) continue;
        const x = this.px[i], y = this.py[i];
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        used[this.col[i]] = 1; any = true;
      }
      if (any) {
        g.globalAlpha = 1;
        for (let c = 0; c < palette.length; c++) {
          if (!used[c]) continue;
          g.beginPath();
          for (let i = 0; i < JUICE_CAP; i++) {
            if (this.col[i] !== c || this.kind[i] !== K_DOT || this.age[i] >= this.dur[i]) continue;
            const x = this.px[i], y = this.py[i];
            if (x < x0 || x > x1 || y < y0 || y > y1) continue;
            const t = this.age[i] / this.dur[i];
            const r = this.r0[i] * 1.5 * (1 - 0.65 * t * t);
            g.moveTo(x + r, y);
            g.arc(x, y, r, 0, TAU);
          }
          g.fillStyle = coul(c);
          g.fill();
        }
      }
    }
    for (let i = 0; i < JUICE_CAP; i++) {
      const k = this.kind[i];
      if (k === K_DOT || this.age[i] >= this.dur[i]) continue;
      if (k === K_RING && !near) continue;
      const x = this.px[i], y = this.py[i], t = this.age[i] / this.dur[i];
      const R = this.r0[i] + (this.r1[i] - this.r0[i]) * (1 - (1 - t) * (1 - t));
      if (x + R < x0 || x - R > x1 || y + R < y0 || y - R > y1) continue;
      g.globalAlpha = Math.max(0, 1 - t * t);
      g.lineWidth = Math.max(0.01, this.wd[i] * 1.5 * (1 - 0.5 * t));
      g.strokeStyle = coul(this.col[i]);
      g.beginPath();
      g.arc(x, y, Math.max(0.01, R), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;

    // textes flottants, en repère écran
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    let fontSet = false;
    for (let i = 0; i < TEXTS; i++) {
      if (this.tAge[i] >= this.tDur[i]) continue;
      const t = this.tAge[i] / this.tDur[i];
      const sx = cam.sx(this.tx[i]), sy = cam.sy(this.ty[i]) + this.tdy[i] - 18 * (1 - (1 - t) * (1 - t));
      if (sx < -40 || sx > cam.w + 40 || sy < -20 || sy > cam.h + 20) continue;
      if (!fontSet) {
        g.font = '700 11px Figtree, system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        g.lineWidth = 3; g.strokeStyle = 'rgba(12,6,20,0.9)';
        fontSet = true;
      }
      const s = this.tStr[i];
      g.globalAlpha = t < 0.6 ? 1 : Math.max(0, (1 - t) / 0.4);
      const pc = this.tCol[i];
      const off = pc >= 0 ? 5 : 0;
      g.strokeText(s, sx + off, sy);
      g.fillStyle = coul(C_TEXTE);
      g.fillText(s, sx + off, sy);
      if (pc >= 0) {
        const w = s.length * 3.3 + 6;
        g.fillStyle = coul(pc);
        g.beginPath(); g.arc(sx + off - w, sy, 3.2, 0, TAU); g.fill();
      }
    }
    this.drawMoments(g, cam);
    g.restore();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.setLineDash([]);
    void lowDetail; void _time;
  }

  /** Liseré d'assaut et lueur du cerveau, en repère écran. Rien n'est fait quand rien ne se passe. */
  private drawMoments(g: CanvasRenderingContext2D, cam: Camera): void {
    const sobre = this.calm || this.reduced;
    const la = lueurAlpha(this.t - this.lueurAt);
    if (la > 0) {
      const sx = cam.sx(this.bx), sy = cam.sy(this.by);
      const R = (this.br + 3) * cam.zoom * (1 + (sobre ? 0 : 0.5 * (1 - la)));
      const gr = g.createRadialGradient(sx, sy, 0, sx, sy, R);
      gr.addColorStop(0, coul(this.lueurCol));
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = la * (sobre ? 0.3 : 0.5);
      g.fillStyle = gr;
      g.fillRect(sx - R, sy - R, R * 2, R * 2);
    }
    const fb = flashBossAlpha(this.t - this.flashBossAt, sobre);
    if (fb > 0) {
      g.globalAlpha = fb * 0.7;
      g.fillStyle = '#fff3d6';
      g.fillRect(0, 0, cam.w, cam.h);
    }
    const aa = lisereAlpha(this.t - this.alertAt, sobre);
    if (aa > 0) {
      const w = Math.max(24, Math.min(cam.w, cam.h) * 0.24);
      const p1 = poidsBords(this.alertDir);
      const p2 = this.alertDir2 === null ? null : poidsBords(this.alertDir2);
      const bord = (poids: number, x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
        if (poids <= 0.05) return;
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, 'rgba(255,50,30,1)');
        gr.addColorStop(0.35, 'rgba(255,50,30,0.45)');
        gr.addColorStop(1, 'rgba(255,60,40,0)');
        g.globalAlpha = aa * Math.min(1, poids);
        g.fillStyle = gr;
        g.fillRect(rx, ry, rw, rh);
      };
            const q = (k: 'haut' | 'bas' | 'gauche' | 'droite'): number => (p2 ? Math.max(p1[k], p2[k]) : p1[k]);
      bord(q('haut'), 0, 0, 0, w, 0, 0, cam.w, w);
      bord(q('bas'), 0, cam.h, 0, cam.h - w, 0, cam.h - w, cam.w, w);
      bord(q('gauche'), 0, 0, w, 0, 0, 0, w, cam.h);
      bord(q('droite'), cam.w, 0, cam.w - w, 0, cam.w - w, 0, w, cam.h);
    }
    g.globalAlpha = 1;
  }
}
