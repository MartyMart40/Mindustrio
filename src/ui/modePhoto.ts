/**
 * Mode photo : logique pure (filtres, limites du zoom, état d'entrée et de sortie, résolution de la prise)
 * et petits dessins (filtre, vignette, chaleur). L'interface est dans modePhotoUi.ts, le câblage dans app.ts.
 * Rien ici ne touche la simulation : tout est de l'affichage.
 */
import { teinter } from '../render/teintes';
import { composer } from './photo';
import type { HeureForcee } from '../render/cielMath';

export type FiltreId = 'naturel' | 'bio' | 'sepia' | 'nb' | 'reve' | 'infra';
export type HeurePhoto = 'auto' | HeureForcee;

export interface Filtre {
  id: FiltreId;
  nom: string;
  /** filtre CSS, valable tel quel pour l'aperçu (backdrop-filter) et pour ctx.filter ; « none » pour Naturel */
  css: string;
  /** flou en pixels CSS d'écran (mis à l'échelle pour l'image enregistrée) */
  flou: number;
  /** vignette proposée par défaut avec ce filtre */
  vignette: boolean;
  /** heure imposée par défaut avec ce filtre */
  heure: HeurePhoto;
  /** humains et bibittes en couleurs chaudes, peints après le filtre */
  chaleur: boolean;
  /** couleur de la vignette */
  ombre: string;
}

export const FILTRES: readonly Filtre[] = [
  { id: 'naturel', nom: 'Naturel', css: 'none', flou: 0, vignette: false, heure: 'auto', chaleur: false, ombre: 'rgba(0,0,0,0.55)' },
  { id: 'bio', nom: 'Bioluminescent', css: 'brightness(1.05) contrast(1.35) saturate(1.45) hue-rotate(-10deg)', flou: 0, vignette: true, heure: 'nuit', chaleur: false, ombre: 'rgba(0,4,14,0.7)' },
  { id: 'sepia', nom: 'Sépia', css: 'sepia(0.9) contrast(1.1) brightness(0.97)', flou: 0, vignette: true, heure: 'auto', chaleur: false, ombre: 'rgba(40,20,0,0.6)' },
  { id: 'nb', nom: 'Noir et blanc', css: 'grayscale(1) contrast(1.5) brightness(1.03)', flou: 0, vignette: false, heure: 'auto', chaleur: false, ombre: 'rgba(0,0,0,0.6)' },
  { id: 'reve', nom: 'Rêve', css: 'saturate(1.3) brightness(1.1) contrast(0.92)', flou: 1.3, vignette: true, heure: 'auto', chaleur: false, ombre: 'rgba(60,20,70,0.55)' },
  { id: 'infra', nom: 'Infrarouge', css: 'grayscale(1) sepia(1) hue-rotate(185deg) saturate(2.2) brightness(0.8) contrast(1.35)', flou: 0, vignette: false, heure: 'auto', chaleur: true, ombre: 'rgba(0,0,20,0.6)' },
];

/** Le filtre de ce nom ; Naturel si le nom est inconnu. */
export function filtreParId(id: string): Filtre {
  return FILTRES.find((f) => f.id === id) ?? FILTRES[0];
}

/** Filtre CSS complet, flou compris, pour une image dont les pixels valent `echelle` fois ceux de l'écran. */
export function cssFiltre(f: Filtre, echelle = 1): string {
  const flou = f.flou > 0 ? 'blur(' + Math.round(f.flou * echelle * 100) / 100 + 'px)' : '';
  if (f.css === 'none') return flou || 'none';
  return flou ? flou + ' ' + f.css : f.css;
}

export const HEURES: readonly { id: HeurePhoto; nom: string }[] = [
  { id: 'auto', nom: 'Auto' }, { id: 'jour', nom: 'Jour' }, { id: 'crepuscule', nom: 'Crépuscule' }, { id: 'nuit', nom: 'Nuit' },
];

/** Zoom du mode photo (pixels par tuile) : plus loin et plus près que le jeu (6 à 44), sans dépasser ce que le rendu supporte. */
export const ZOOM_PHOTO_MIN = 3;
export const ZOOM_PHOTO_MAX = 80;
export function bornerZoomPhoto(z: number): number {
  if (!Number.isFinite(z)) return 22;
  return Math.max(ZOOM_PHOTO_MIN, Math.min(ZOOM_PHOTO_MAX, z));
}

export interface EtatPhoto {
  filtre: FiltreId;
  humains: boolean;
  bibittes: boolean;
  vignette: boolean;
  cadre: boolean;
  heure: HeurePhoto;
}

export function etatInitial(): EtatPhoto {
  return { filtre: 'naturel', humains: true, bibittes: true, vignette: false, cadre: true, heure: 'auto' };
}

/** Choisit un filtre : la vignette et l'heure prennent les valeurs proposées par ce filtre. */
export function choisirFiltre(e: EtatPhoto, id: string): EtatPhoto {
  const f = filtreParId(id);
  return { ...e, filtre: f.id, vignette: f.vignette, heure: f.heure };
}

const HEURES_OK: readonly string[] = ['auto', 'jour', 'crepuscule', 'nuit'];
/** Modifie une option ; une heure inconnue est ignorée. */
export function modifier(e: EtatPhoto, patch: Partial<Omit<EtatPhoto, 'filtre'>>): EtatPhoto {
  const n = { ...e, ...patch };
  if (!HEURES_OK.includes(n.heure)) n.heure = e.heure;
  return n;
}

/** Heure imposée au rendu (null : le cycle de la partie). */
export function heureForcee(e: EtatPhoto): HeureForcee | null {
  return e.heure === 'auto' ? null : e.heure;
}

/** Résolution de la prise : taille de l'écran fois la densité de pixels, sans dépasser 4096 pixels de côté. */
export const PHOTO_MAX_COTE = 4096;
export function echelleSortie(w: number, h: number, dpr: number): number {
  const d = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const cote = Math.max(1, w, h);
  return Math.max(0.01, Math.min(d, PHOTO_MAX_COTE / cote));
}

/** Taille en pixels de l'image enregistrée. */
export function tailleSortie(w: number, h: number, dpr: number): { w: number; h: number } {
  const s = echelleSortie(w, h, dpr);
  return { w: Math.max(1, Math.min(PHOTO_MAX_COTE, Math.round(w * s))), h: Math.max(1, Math.min(PHOTO_MAX_COTE, Math.round(h * s))) };
}

/** Hauteur du bandeau pour une image de la taille donnée (la même formule que le dessin du bandeau). */
export function hauteurBandeau(w: number, h: number): number {
  const u = Math.max(10, Math.round(Math.min(w, h) / 34));
  return Math.round(u * 3.4);
}

/** Date du jour, en français, pour le bandeau. */
export function dateDuJour(d: Date = new Date()): string {
  try { return d.toLocaleDateString('fr-CA', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return d.toISOString().slice(0, 10); }
}

// ---------------------------------------------------------------- entrée et sortie

export interface CameraPhoto { x: number; y: number; zoom: number; zoomMin: number; zoomMax: number }
export interface HotesPhoto {
  cam: CameraPhoto;
  vitesse(): number;
  fixerVitesse(n: number): void;
}
interface Instantane { x: number; y: number; zoom: number; zoomMin: number; zoomMax: number; vitesse: number }

/**
 * Entrée et sortie du mode : à l'entrée, la partie est mise en pause et les bornes du zoom s'élargissent ;
 * à la sortie, la caméra, ses bornes et la vitesse reviennent exactement comme avant. Les préférences ne sont jamais touchées.
 */
export class SessionPhoto {
  actif = false;
  etat: EtatPhoto = etatInitial();
  private snap: Instantane | null = null;
  constructor(private readonly h: HotesPhoto) {}

  entrer(): boolean {
    if (this.actif) return false;
    const c = this.h.cam;
    this.snap = { x: c.x, y: c.y, zoom: c.zoom, zoomMin: c.zoomMin, zoomMax: c.zoomMax, vitesse: this.h.vitesse() };
    this.actif = true;
    c.zoomMin = ZOOM_PHOTO_MIN; c.zoomMax = ZOOM_PHOTO_MAX;
    this.h.fixerVitesse(0);
    return true;
  }

  sortir(): boolean {
    if (!this.actif || !this.snap) return false;
    const s = this.snap, c = this.h.cam;
    c.x = s.x; c.y = s.y; c.zoom = s.zoom; c.zoomMin = s.zoomMin; c.zoomMax = s.zoomMax;
    if (s.vitesse > 0) this.h.fixerVitesse(s.vitesse);
    this.actif = false;
    this.snap = null;
    return true;
  }
}

// ---------------------------------------------------------------- filtres sur les pixels (repli sans ctx.filter)

/** Vrai si ce contexte sait appliquer un filtre CSS au dessin (absent de certains Safari). */
export function filtreCanvasPris(g: CanvasRenderingContext2D): boolean {
  try {
    if (!('filter' in g)) return false;
    g.filter = 'blur(1px)';
    const ok = g.filter === 'blur(1px)';
    g.filter = 'none';
    return ok;
  } catch { return false; }
}

const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Applique brightness, contrast, saturate, sepia, grayscale et hue-rotate d'un filtre CSS à des pixels RGBA (le flou est ignoré). */
export function filtrerPixels(data: Uint8ClampedArray | number[], css: string): void {
  const re = /([a-z-]+)\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null) {
    const nom = m[1];
    const v = parseFloat(m[2]);
    if (!Number.isFinite(v) || nom === 'blur') continue;
    for (let i = 0; i + 3 < data.length; i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];
      if (nom === 'brightness') { r *= v; g *= v; b *= v; }
      else if (nom === 'contrast') { r = (r - 127.5) * v + 127.5; g = (g - 127.5) * v + 127.5; b = (b - 127.5) * v + 127.5; }
      else if (nom === 'saturate') {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = l + (r - l) * v; g = l + (g - l) * v; b = l + (b - l) * v;
      } else if (nom === 'grayscale' || nom === 'sepia') {
        const a = Math.max(0, Math.min(1, v));
        let nr: number, ng: number, nb: number;
        if (nom === 'grayscale') { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; nr = ng = nb = l; }
        else { nr = 0.393 * r + 0.769 * g + 0.189 * b; ng = 0.349 * r + 0.686 * g + 0.168 * b; nb = 0.272 * r + 0.534 * g + 0.131 * b; }
        r += (nr - r) * a; g += (ng - g) * a; b += (nb - b) * a;
      } else if (nom === 'hue-rotate') {
        const t = (v * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
        const nr = r * (0.213 + c * 0.787 - s * 0.213) + g * (0.715 - c * 0.715 - s * 0.715) + b * (0.072 - c * 0.072 + s * 0.928);
        const ng = r * (0.213 - c * 0.213 + s * 0.143) + g * (0.715 + c * 0.285 + s * 0.14) + b * (0.072 - c * 0.072 - s * 0.283);
        const nb = r * (0.213 - c * 0.213 - s * 0.787) + g * (0.715 - c * 0.715 + s * 0.715) + b * (0.072 + c * 0.928 + s * 0.072);
        r = nr; g = ng; b = nb;
      } else continue;
      data[i] = clamp255(r); data[i + 1] = clamp255(g); data[i + 2] = clamp255(b);
    }
  }
}

// ---------------------------------------------------------------- dessins

/** Copie du canvas passée au filtre (ctx.filter, ou repli sur les pixels et un flou par réduction). */
export function appliquerFiltre(src: HTMLCanvasElement, f: Filtre, echelle: number): HTMLCanvasElement {
  const css = cssFiltre(f, echelle);
  if (css === 'none') return src;
  const out = document.createElement('canvas');
  out.width = src.width; out.height = src.height;
  const g = out.getContext('2d')!;
  if (filtreCanvasPris(g)) {
    g.filter = css;
    g.drawImage(src, 0, 0);
    g.filter = 'none';
    return out;
  }
  // repli : flou par réduction puis agrandissement, puis les couleurs pixel par pixel
  if (f.flou > 0) {
    const k = Math.max(0.05, 1 / (1 + f.flou * echelle));
    const pt = document.createElement('canvas');
    pt.width = Math.max(1, Math.round(src.width * k)); pt.height = Math.max(1, Math.round(src.height * k));
    pt.getContext('2d')!.drawImage(src, 0, 0, pt.width, pt.height);
    g.imageSmoothingEnabled = true;
    g.drawImage(pt, 0, 0, src.width, src.height);
  } else g.drawImage(src, 0, 0);
  const id = g.getImageData(0, 0, out.width, out.height);
  filtrerPixels(id.data, f.css);
  g.putImageData(id, 0, 0);
  return out;
}

/** Vignette : assombrit les bords (même dégradé que l'aperçu CSS). */
export function dessinerVignette(g: CanvasRenderingContext2D, w: number, h: number, ombre: string): void {
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(w / h, 1);
  const R = h * Math.SQRT1_2 * 1.0;
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(0.5, 'rgba(0,0,0,0)');
  gr.addColorStop(1, ombre);
  g.fillStyle = gr;
  g.fillRect(-R, -R, 2 * R, 2 * R);
  g.restore();
}

/** Dégradé CSS de la vignette de l'aperçu. */
export function vignetteCss(ombre: string): string {
  return 'radial-gradient(ellipse farthest-corner at 50% 50%, rgba(0,0,0,0) 50%, ' + ombre + ' 100%)';
}

const sprites = new Map<string, HTMLCanvasElement>();
function spriteChaleur(chaud: boolean): HTMLCanvasElement {
  const cle = chaud ? 'h' : 'b';
  let c = sprites.get(cle);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (chaud) { gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.25, 'rgba(255,214,70,0.95)'); gr.addColorStop(0.6, 'rgba(255,110,20,0.5)'); gr.addColorStop(1, 'rgba(220,30,10,0)'); }
  else { gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.3, 'rgba(255,150,30,0.9)'); gr.addColorStop(0.65, 'rgba(230,50,20,0.45)'); gr.addColorStop(1, 'rgba(160,10,30,0)'); }
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  sprites.set(cle, c);
  return c;
}

export interface UniteChaude { x: number; y: number; humain: boolean }

/** Infrarouge : une tache chaude sur chaque humain et chaque bibitte (écran en pixels CSS, `echelle` = pixels du canvas par pixel CSS). */
export function dessinerChaleur(g: CanvasRenderingContext2D, unites: Iterable<UniteChaude>, sx: (x: number) => number, sy: (y: number) => number, zoom: number, w: number, h: number, echelle: number): void {
  g.save();
  g.setTransform(echelle, 0, 0, echelle, 0, 0);
  g.globalCompositeOperation = 'lighter';
  let n = 0;
  for (const u of unites) {
    const x = sx(u.x), y = sy(u.y);
    const r = Math.max(u.humain ? 0.95 * zoom : 0.7 * zoom, 6);
    if (x < -r || y < -r || x > w + r || y > h + r) continue;
    g.drawImage(spriteChaleur(u.humain), x - r, y - r, 2 * r, 2 * r);
    if (++n >= 700) break;
  }
  g.restore();
}

/** Humains et bibittes vivants à l'air libre, pour la chaleur. */
export function unitesChaudes(state: { humans: Map<number, { x: number; y: number; hp: number }>; creatures: Map<number, { x: number; y: number; hp: number; burrow?: boolean }> }, humains: boolean, bibittes: boolean): UniteChaude[] {
  const out: UniteChaude[] = [];
  if (humains) for (const h of state.humans.values()) if (h.hp > 0) out.push({ x: h.x, y: h.y, humain: true });
  if (bibittes) for (const c of state.creatures.values()) if (c.hp > 0 && !c.burrow) out.push({ x: c.x, y: c.y, humain: false });
  return out;
}

export interface EntreesPrise {
  /** rendu du jeu à la résolution de la prise */
  source: HTMLCanvasElement;
  /** calques posés sur la carte, dans l'ordre (voiles de nuit, éclairage, ambiance du ciel, voile de météo) */
  couches: Element[];
  etat: EtatPhoto;
  echelle: number;
  lignes: { titre: string; detail: string };
  /** dessine la chaleur (Infrarouge) sur l'image filtrée : (contexte, échelle) */
  chaleur?: (g: CanvasRenderingContext2D, echelle: number) => void;
}

/**
 * Opacité d'un calque HTML dans la prise : son opacité en ligne quand il en a une (voiles de nuit), sinon tout ou rien
 * selon sa classe d'état (le voile de météo de l'interface, allumé par `vx-on`), fois son atténuation de nuit (`--vx-veil-a`).
 */
export function opaciteCalque(opaciteEnLigne: string, allume: boolean, attenuation = ''): number {
  if (opaciteEnLigne !== '') { const a = parseFloat(opaciteEnLigne); return a > 0 ? Math.min(1, a) : 0; }
  if (!allume) return 0;
  const k = parseFloat(attenuation);
  return Number.isFinite(k) ? Math.max(0, Math.min(1, k)) : 1;
}

/** Image finale : carte, calques de nuit et de météo, filtre, vignette, chaleur, puis bandeau. */
export function composerPrise(e: EntreesPrise): HTMLCanvasElement {
  const W = e.source.width, H = e.source.height;
  const base = document.createElement('canvas');
  base.width = W; base.height = H;
  const g = base.getContext('2d')!;
  g.drawImage(e.source, 0, 0);
  for (const el of e.couches) {
    const s = (el as HTMLElement).style;
    if (el instanceof HTMLCanvasElement) {
      if (s.display === 'none') continue;
      g.drawImage(el, 0, 0, W, H);
    } else {
      const a = opaciteCalque(s.opacity, el.classList.contains('vx-on'), s.getPropertyValue ? s.getPropertyValue('--vx-veil-a') : '');
      if (!(a > 0) || !s.background) continue;
      g.globalAlpha = a; g.fillStyle = s.background; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    }
  }
  const f = filtreParId(e.etat.filtre);
  const fin = appliquerFiltre(base, f, e.echelle);
  const g2 = fin.getContext('2d')!;
  if (e.etat.vignette) dessinerVignette(g2, W, H, f.ombre);
  if (f.chaleur && e.chaleur) e.chaleur(g2, e.echelle);
  return e.etat.cadre ? composer(fin, e.lignes) : fin;
}

/** Couleurs de l'interface du mode photo, dans la teinte de la colonie. */
export function couleursInterface(): { fond: string; accent: string; clair: string } {
  return { fond: teinter('#7a2a5a'), accent: teinter('#ff58c8'), clair: teinter('#ffe2f2') };
}
