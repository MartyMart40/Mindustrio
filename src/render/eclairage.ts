/**
 * Éclairage de nuit : couche d'obscurité à résolution réduite (calque HTML posé sur la carte, à la place
 * du voile de nuit simple), percée par des lutins de dégradé pré-rendus puis teintée par une lueur de
 * couleur. Une seule composition par image ; rien du tout de jour ni en qualité Basse.
 *
 * Les lumières sont ramassées par le renderer (TamponLumieres), triées et plafonnées ici (voir
 * eclairageMath.ts pour la logique pure).
 */
import { VOILE_NUIT } from './ciel';
import { TamponLumieres, forceLumiere, obscurite, scintillement } from './eclairageMath';
import type { GenreLumiere, Lumiere, ReglagesEclairage } from './eclairageMath';

/** couleur de la lueur par genre (la colonie suit la teinte choisie, donnée par l'appelant) */
const LUEUR: Record<Exclude<GenreLumiere, 'cerveau' | 'organe' | 'veine' | 'bibitte'>, string> = {
  projecteur: '#fff0c0', lampe: '#ffe6a8', feu: '#ff9a3c', explosion: '#ffb060', eclair: '#cfe0ff', humain: '#ffd49a', lave: '#ff6a24', fanal: '#b4ff8c',
};
/** part d'opacité de la teinte posée sur la zone percée */
const TEINTE: Record<GenreLumiere, number> = {
  cerveau: 0.22, organe: 0.15, veine: 0.14, bibitte: 0.3, projecteur: 0.16, lampe: 0.14, feu: 0.3, explosion: 0.36, eclair: 0.12, humain: 0.14, lave: 0.34, fanal: 0.3,
};
const CONE_DEMI = 0.35;

function creerCanvas(n: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  return c;
}

export class Eclairage {
  /** calque affiché (inséré dans la page par app.ts) */
  readonly canvas: HTMLCanvasElement | null = creerCanvas(2);
  private g: CanvasRenderingContext2D | null = this.canvas ? this.canvas.getContext('2d') : null;
  readonly tampon = new TamponLumieres();
  private trou: HTMLCanvasElement | null = null;
  private coneTrou: HTMLCanvasElement | null = null;
  private lueurs = new Map<string, HTMLCanvasElement>();
  private cones = new Map<string, HTMLCanvasElement>();
  private affiche = false;
  private cw = 0;
  private ch = 0;
  /** couleur de la colonie (teinte courante), posée par le renderer avant le tracé */
  couleurColonie = '#ff58c8';

  /** Éteint le calque (jour, ou qualité Basse) ; sans effet s'il est déjà éteint. */
  eteindre(): void {
    if (!this.affiche || !this.canvas) return;
    this.affiche = false;
    this.canvas.style.display = 'none';
  }

  private spriteTrou(): HTMLCanvasElement | null {
    if (this.trou) return this.trou;
    const c = creerCanvas(64);
    const g = c ? c.getContext('2d') : null;
    if (!c || !g) return null;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.35, 'rgba(0,0,0,0.78)');
    gr.addColorStop(0.7, 'rgba(0,0,0,0.3)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (this.trou = c);
  }

  /** Cône vers l'est, sommet au centre : intensité maximale près du sommet, qui retombe jusqu'au bord. */
  private spriteCone(): HTMLCanvasElement | null {
    if (this.coneTrou) return this.coneTrou;
    const c = creerCanvas(128);
    const g = c ? c.getContext('2d') : null;
    if (!c || !g) return null;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.8)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 64, -CONE_DEMI, CONE_DEMI); g.closePath(); g.fill();
    return (this.coneTrou = c);
  }

  /** Lutin de lueur de couleur (rond), mis en cache par couleur. */
  private lueur(couleur: string): HTMLCanvasElement | null {
    let c = this.lueurs.get(couleur);
    if (c) return c;
    const t = this.spriteTrou();
    c = creerCanvas(64) ?? undefined;
    const g = c ? c.getContext('2d') : null;
    if (!c || !g || !t) return null;
    g.drawImage(t, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = couleur; g.fillRect(0, 0, 64, 64);
    this.lueurs.set(couleur, c);
    return c;
  }

  private lueurCone(couleur: string): HTMLCanvasElement | null {
    let c = this.cones.get(couleur);
    if (c) return c;
    const t = this.spriteCone();
    c = creerCanvas(128) ?? undefined;
    const g = c ? c.getContext('2d') : null;
    if (!c || !g || !t) return null;
    g.drawImage(t, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = couleur; g.fillRect(0, 0, 128, 128);
    this.cones.set(couleur, c);
    return c;
  }

  private couleur(genre: GenreLumiere): string {
    return genre === 'cerveau' || genre === 'organe' || genre === 'veine' || genre === 'bibitte' ? this.couleurColonie : LUEUR[genre];
  }

  /**
   * Compose la couche : obscurité, lumières percées, lueur de couleur. `w`, `h` : taille de la vue en
   * pixels CSS. Les lumières du tampon sont déjà dans le repère écran (pixels CSS).
   */
  dessiner(w: number, h: number, nuit: number, r: ReglagesEclairage, time: number): void {
    const g = this.g, cv = this.canvas;
    if (!g || !cv) return;
    const a = obscurite(nuit, r);
    const sc = r.echelle;
    const pw = Math.max(2, Math.round(w * sc)), ph = Math.max(2, Math.round(h * sc));
    if (!this.affiche) { this.affiche = true; cv.style.display = ''; }
    if (pw !== this.cw || ph !== this.ch) { this.cw = pw; this.ch = ph; cv.width = pw; cv.height = ph; }
    const kx = pw / w, ky = ph / h;
    const f = forceLumiere(nuit);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, pw, ph);
    g.globalAlpha = a;
    g.fillStyle = VOILE_NUIT;
    g.fillRect(0, 0, pw, ph);
    const n = this.tampon.choisir(w, h, r.cap);
    const t = this.tampon.liste;
    const trou = this.spriteTrou(), cone = this.spriteCone();
    if (n === 0 || !trou || !cone) { g.globalAlpha = 1; return; }
    // 1) percer l'obscurité
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < n; i++) this.poser(g, t[i], trou, cone, kx, ky, f * scintillement(time, t[i].graine, r.scintille));
    // 2) teinter la zone éclairée
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < n; i++) {
      const l = t[i];
      const s = l.demi > 0 ? this.lueurCone(this.couleur(l.genre)) : this.lueur(this.couleur(l.genre));
      if (s === null) continue;
      this.poser(g, l, s, s, kx, ky, f * TEINTE[l.genre] * scintillement(time, l.graine, r.scintille));
    }
    g.globalAlpha = 1;
  }

  private poser(g: CanvasRenderingContext2D, l: Lumiere, rond: HTMLCanvasElement, cone: HTMLCanvasElement, kx: number, ky: number, force: number): void {
    const al = force > 1 ? 1 : force;
    if (al <= 0.004) return;
    g.globalAlpha = al;
    const R = l.rayon;
    if (l.demi > 0) {
      // cône : sommet en (x, y), tourné vers le cap, élargi selon la demi-ouverture
      const e = Math.tan(l.demi) / Math.tan(CONE_DEMI);
      const c = Math.cos(l.cap), si = Math.sin(l.cap);
      g.setTransform(c * kx, si * ky, -si * kx, c * ky * 1, l.x * kx, l.y * ky);
      g.drawImage(cone, -R, -R * e, R * 2, R * 2 * e);
      g.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    g.drawImage(rond, (l.x - R) * kx, (l.y - R) * ky, R * 2 * kx, R * 2 * ky);
  }
}
