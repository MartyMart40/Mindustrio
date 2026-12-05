/**
 * Placement des étiquettes dessinées au canvas : une image collecte ses étiquettes (centre souhaité, taille,
 * priorité), puis `placerEtiquettes` les pose par priorité décroissante. Une étiquette qui en chevauche une déjà
 * posée (ou un obstacle) essaie quelques décalages ; à défaut, elle est omise si elle est facultative, sinon
 * elle prend le décalage qui gêne le moins. Toutes restent entièrement dans la zone donnée.
 * Fonction pure, sans allocation : les tableaux sont ceux de l'appelant.
 */

export interface Zone { l: number; t: number; r: number; b: number }

export interface Etiquette {
  /** centre souhaité */
  x: number; y: number;
  w: number; h: number;
  /** plus grand = placé en premier */
  prio: number;
  /** vrai : peut être omise si aucune place libre n'est trouvée */
  facultative: boolean;
  /** résultat : centre retenu et visibilité */
  px: number; py: number; vue: boolean;
}

const ECART = 2;

/** Aire de recouvrement du rectangle (centre, taille) et du rectangle (gauche, haut, droite, bas). */
function recouvre(cx: number, cy: number, w: number, h: number, l: number, t: number, r: number, b: number): number {
  const ox = Math.min(cx + w / 2, r) - Math.max(cx - w / 2, l);
  const oy = Math.min(cy + h / 2, b) - Math.max(cy - h / 2, t);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

function borne(v: number, lo: number, hi: number): number {
  return hi < lo ? (lo + hi) / 2 : v < lo ? lo : v > hi ? hi : v;
}

/** Gêne d'une position candidate : recouvrement avec les obstacles (quadruplets l, t, r, b) et les étiquettes déjà posées. */
function gene(items: Etiquette[], rang: number, cx: number, cy: number, w: number, h: number, obst: number[], nObst: number): number {
  let s = 0;
  for (let i = 0; i < nObst; i += 4) s += recouvre(cx, cy, w, h, obst[i], obst[i + 1], obst[i + 2], obst[i + 3]);
  for (let j = 0; j < rang; j++) {
    const o = items[j];
    if (!o.vue) continue;
    s += recouvre(cx, cy, w, h, o.px - o.w / 2, o.py - o.h / 2, o.px + o.w / 2, o.py + o.h / 2);
  }
  return s;
}

/** Décalages essayés, en multiples de (largeur, hauteur) : au-dessus, en dessous, à côté, puis plus loin. */
const DX = [0, 0, 0, 1, -1, 1, -1, 0, 0];
const DY = [0, -1, 1, 0, 0, -1, 1, -2, 2];

/**
 * Trie `items[0..n)` par priorité décroissante (en place, stable) puis pose chacune. `obst` : rectangles fixes
 * (quadruplets gauche, haut, droite, bas) à éviter, `nObst` valeurs utilisées. Renseigne px, py, vue de chaque élément.
 */
export function placerEtiquettes(items: Etiquette[], n: number, zone: Zone, obst: number[], nObst: number): void {
  for (let i = 1; i < n; i++) {
    const it = items[i];
    let j = i - 1;
    while (j >= 0 && items[j].prio < it.prio) { items[j + 1] = items[j]; j--; }
    items[j + 1] = it;
  }
  for (let k = 0; k < n; k++) {
    const it = items[k];
    const w = it.w, h = it.h;
    let meilleur = Infinity, bx = it.x, by = it.y;
    for (let c = 0; c < DX.length; c++) {
      const cx = borne(it.x + DX[c] * (w + ECART), zone.l + w / 2, zone.r - w / 2);
      const cy = borne(it.y + DY[c] * (h + ECART), zone.t + h / 2, zone.b - h / 2);
      const s = gene(items, k, cx, cy, w, h, obst, nObst);
      if (s < meilleur) { meilleur = s; bx = cx; by = cy; }
      if (s === 0) break;
    }
    it.px = bx; it.py = by;
    it.vue = !(meilleur > 0 && it.facultative);
  }
}
