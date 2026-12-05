/**
 * Traces de pas des humains dans la neige (banquise). Rendu seulement : rien dans la simulation, aucune
 * allocation par image (tampon circulaire de taille fixe). Un pas est posé tous les `ECART` tuiles parcourues,
 * en alternant pied gauche et pied droit, puis s'estompe en `VIE` secondes (horloge de dessin).
 * Qualité Basse : moins de traces ; Effets réduits : traces fixes (elles s'estompent seulement).
 */
export const PAS_CAP = 90;
export const PAS_CAP_BASSE = 30;
/** distance entre deux pas (tuiles) et durée de vie d'un pas (secondes) */
export const ECART = 0.62;
export const VIE = 9;

export class Pas {
  private x = new Float32Array(PAS_CAP);
  private y = new Float32Array(PAS_CAP);
  private a = new Float32Array(PAS_CAP);
  private t = new Float32Array(PAS_CAP).fill(-1e9);
  private tete = 0;
  /** capacité utilisée (plafond selon la qualité) */
  cap = PAS_CAP;
  /** dernière position de pas par unité */
  private last = new Map<number, { x: number; y: number; pied: number }>();

  reset(): void { this.t.fill(-1e9); this.tete = 0; this.last.clear(); }

  /** Note la position d'une unité à pied en marche : pose un pas si elle a assez avancé. */
  note(id: number, x: number, y: number, ang: number, t: number): void {
    const l = this.last.get(id);
    if (l === undefined) {
      if (this.last.size > 400) this.last.clear();
      this.last.set(id, { x, y, pied: 0 });
      return;
    }
    const dx = x - l.x, dy = y - l.y;
    if (dx * dx + dy * dy < ECART * ECART) return;
    l.x = x; l.y = y; l.pied ^= 1;
    const cap = Math.min(this.cap, PAS_CAP);
    const i = this.tete % cap;
    this.tete = (i + 1) % cap;
    // le pied est décalé de côté par rapport à la direction de marche
    const c = Math.cos(ang), s = Math.sin(ang), d = l.pied === 0 ? 0.11 : -0.11;
    this.x[i] = x - s * d - c * 0.1; this.y[i] = y + c * d - s * 0.1; this.a[i] = ang; this.t[i] = t;
  }

  /** Dessine les pas visibles (repère monde : unités en tuiles). Renvoie le nombre de pas dessinés. */
  draw(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, t: number, contraste: boolean): number {
    let n = 0;
    g.fillStyle = contraste ? 'rgb(20,40,90)' : 'rgb(70,100,140)';
    const cap = Math.min(this.cap, PAS_CAP);
    for (let i = 0; i < cap; i++) {
      const age = t - this.t[i];
      if (age < 0 || age > VIE) continue;
      const x = this.x[i], y = this.y[i];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const u = age / VIE;
      g.globalAlpha = (contraste ? 0.7 : 0.45) * (1 - u) * (1 - u);
      g.beginPath();
      g.ellipse(x, y, 0.085, 0.05, this.a[i], 0, Math.PI * 2);
      g.fill();
      n++;
    }
    g.globalAlpha = 1;
    return n;
  }
}
