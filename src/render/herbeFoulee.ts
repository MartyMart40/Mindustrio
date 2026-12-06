/**
 * Herbe qui se couche au passage des bibittes et des humains, puis se redresse doucement. Purement visuel :
 * rien ici ne touche la simulation.
 *
 * Principe de coût : une petite mémoire de « foulées » en cases d'une demi-tuile, dans une table à adressage
 * direct (tableaux typés, aucune allocation par image ni par unité). Chaque unité visible et au sol (au plus
 * MAX_UNITES par image) marque les cases autour d'elle ; chaque brin ou touffe d'herbe n'a qu'une lecture à faire.
 * Un marquage s'éteint tout seul avec l'âge (formule), donc aucun balayage de la table n'est nécessaire.
 */

/** cases par tuile (une case = une demi-tuile) et taille de la table (puissance de deux) */
const ECH = 2;
const TAILLE = 8192;
/** rayon de l'effet autour d'une unité (tuiles) : plancher et plafond ; nombre d'unités traitées par image */
export const RAYON_MIN = 0.55;
export const RAYON_MAX = 1.5;
export const MAX_UNITES = 100;
/** l'herbe reste couchée GARDE secondes, puis se relève (constante de temps TAU) */
export const GARDE = 0.35;
export const TAU = 1.3;
/** part de hauteur perdue par un brin entièrement couché */
export const PLAT_MAX = 0.6;

const lisse = (u: number): number => u * u * (3 - 2 * u);

/** Force de piétinement 0 à 1 selon la distance au centre de l'unité : pleine près du centre, nulle au rayon. */
export function forcePietinement(dist: number, rayon: number): number {
  if (!(dist < rayon) || rayon <= 0) return 0;
  return lisse(1 - dist / rayon);
}

/** Part de couchage restante `age` secondes après le passage : 1 pendant GARDE, puis décroissance douce. */
export function redressement(age: number): number {
  if (!(age > GARDE)) return 1;
  return Math.exp(-(age - GARDE) / TAU);
}

/** Rayon d'effet d'une unité de rayon de dessin `r` (tuiles), borné. */
export function rayonPietinement(r: number): number {
  const v = r + 0.35;
  return v < RAYON_MIN ? RAYON_MIN : v > RAYON_MAX ? RAYON_MAX : v;
}

/**
 * Inclinaison d'un brin : `pousse` est l'écart horizontal brin moins unité (tuiles, le signe donne le côté vers
 * lequel l'herbe est poussée), `force` la force de couchage 0 à 1. Renvoie la poussée latérale de -1 à 1 : nulle
 * sous l'unité (l'herbe y est écrasée sur place), forte un peu à côté.
 */
export function inclinaisonHerbe(pousse: number, force: number): number {
  if (!(force > 0)) return 0;
  return (pousse / (Math.abs(pousse) + 0.3)) * Math.min(1, force);
}

/** Part de hauteur perdue par un brin couché : 0 debout, PLAT_MAX au plus. */
export function aplatissementHerbe(force: number): number {
  return force > 0 ? PLAT_MAX * Math.min(1, force) : 0;
}

export interface LectureHerbe { pente: number; plat: number }

/** Mémoire des foulées : tableaux typés, adressage direct par hachage de la case (une collision écrase l'ancien marquage). */
export class ChampFoulee {
  private cle = new Int32Array(TAILLE).fill(-1);
  private t0 = new Float32Array(TAILLE);
  private f0 = new Float32Array(TAILLE);
  private dx = new Float32Array(TAILLE);
  private nUnites = 0;
  /** vrai si un marquage récent existe (sinon les lectures sont ignorées d'emblée) */
  actif = false;
  private derniere = -1e9;
  /** unités traitées à la dernière image (mesures) */
  get traitees(): number { return this.nUnites; }

  reset(): void { this.cle.fill(-1); this.actif = false; this.nUnites = 0; this.derniere = -1e9; }

  /** À appeler une fois par image avant les marquages ; vide la table quand tout s'est redressé. */
  debut(time: number): void {
    this.nUnites = 0;
    if (time < this.derniere) { this.cle.fill(-1); this.actif = false; this.derniere = -1e9; }
    else if (this.actif && time - this.derniere > GARDE + TAU * 5) { this.cle.fill(-1); this.actif = false; }
  }

  private static idx(cx: number, cy: number): number {
    return (((cx * 73856093) ^ (cy * 19349663)) >>> 0) & (TAILLE - 1);
  }
  private static cle(cx: number, cy: number): number { return (((cx + 32768) & 0xffff) * 65536 + ((cy + 32768) & 0xffff)) | 0; }

  /** Marque les cases autour de l'unité en (x, y), de rayon de dessin `r`. Faux si le plafond d'unités est atteint. */
  marquer(x: number, y: number, r: number, time: number): boolean {
    if (this.nUnites >= MAX_UNITES) return false;
    this.nUnites++;
    const R = rayonPietinement(r);
    const c0x = Math.floor((x - R) * ECH), c1x = Math.floor((x + R) * ECH), c0y = Math.floor((y - R) * ECH), c1y = Math.floor((y + R) * ECH);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      const mx = (cx + 0.5) / ECH, my = (cy + 0.5) / ECH;
      const ddx = mx - x, ddy = my - y;
      const f = forcePietinement(Math.sqrt(ddx * ddx + ddy * ddy), R);
      if (f <= 0.02) continue;
      const i = ChampFoulee.idx(cx, cy), k = ChampFoulee.cle(cx, cy);
      // une marque encore plus forte que la nouvelle reste en place
      if (this.cle[i] === k && this.f0[i] * redressement(time - this.t0[i]) > f) continue;
      this.cle[i] = k; this.t0[i] = time; this.f0[i] = f; this.dx[i] = ddx;
    }
    this.actif = true; this.derniere = time;
    return true;
  }

  /** Lit le couchage au point (x, y) à l'instant `time` : pente -1 à 1 (côté), plat 0 à PLAT_MAX. Faux si l'herbe est debout. */
  lire(x: number, y: number, time: number, out: LectureHerbe): boolean {
    if (!this.actif) return false;
    const cx = Math.floor(x * ECH), cy = Math.floor(y * ECH);
    const i = ChampFoulee.idx(cx, cy);
    if (this.cle[i] !== ChampFoulee.cle(cx, cy)) return false;
    const f = this.f0[i] * redressement(time - this.t0[i]);
    if (f < 0.03) return false;
    out.pente = inclinaisonHerbe(this.dx[i], f);
    out.plat = aplatissementHerbe(f);
    return true;
  }
}
