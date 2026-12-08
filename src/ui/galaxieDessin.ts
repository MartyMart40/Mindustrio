/**
 * Carte galactique : le dessin. Tout ce qui coûte est pré-rendu en lutins (planètes en sphère avec relief
 * selon le biome, terminateur jour et nuit, atmosphère ; étoiles en tuiles, nébuleuses, lueurs, marque de
 * la colonie, voile). Une image ne fait ensuite que des drawImage et quelques tracés : aucune allocation.
 * Trois styles : Classique, Néon (planètes luminescentes) et Encre (gravure à la plume sur papier). Les
 * modes de couleurs (Daltonisme, Contraste élevé) passent par `teinter` pour la colonie, et le mode
 * Contraste cerne chaque planète. La logique (positions, états) est dans galaxie.ts.
 */
import { teinter } from '../render/teintes';
import type { ModeCouleurs } from '../render/couleurs';
import type { Style } from '../render/style';
import { biomePlanete, parurePlanete, pointRoute, positionPlanete, rayonPlanete } from './galaxie';
import type { Point, Vue } from './galaxie';

const TAU = Math.PI * 2;
const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lisse = (p: number): number => { const q = c01(p); return q * q * (3 - 2 * q); };

/**
 * Couleur de la colonie sur la carte. Classique et Néon : le rose de la colonie tel que `teinter` le donne (teinte
 * choisie, mode de couleurs). Encre : `teinter` rend un aplat pâle fait pour le sol de papier ; sur la carte il faut
 * un trait d'encre de couleur, donc la même teinte, assombrie et saturée.
 */
export function couleurColonie(style: Style, vive = true): string {
  const c = teinter(vive ? '#ff6ad0' : '#d640a4');
  if (style !== 'encre') return c;
  let r = 181, g = 141, b = 167;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  const n = m ? null : /(\d+)[^\d]+(\d+)[^\d]+(\d+)/.exec(c);
  if (m) { r = parseInt(m[1], 16); g = parseInt(m[2], 16); b = parseInt(m[3], 16); } else if (n) { r = Number(n[1]); g = Number(n[2]); b = Number(n[3]); }
  const moy = (r + g + b) / 3, k = vive ? 0.6 : 0.74;
  const f = (v: number): number => Math.round(Math.max(0, Math.min(255, (v - moy) * 2.6 + moy * k)));
  return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
}

function suite(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function hs(a: number, b: number, c: number, seed: number): number {
  let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647) ^ Math.imul(seed, 40503);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** bruit de valeur 3D lissé, continu sur la sphère */
function vn(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const a = hs(ix, iy, iz, seed), b = hs(ix + 1, iy, iz, seed), c = hs(ix, iy + 1, iz, seed), d = hs(ix + 1, iy + 1, iz, seed);
  const e = hs(ix, iy, iz + 1, seed), f = hs(ix + 1, iy, iz + 1, seed), g = hs(ix, iy + 1, iz + 1, seed), h = hs(ix + 1, iy + 1, iz + 1, seed);
  const ab = a + (b - a) * sx, cd = c + (d - c) * sx, ef = e + (f - e) * sx, gh = g + (h - g) * sx;
  const abcd = ab + (cd - ab) * sy, efgh = ef + (gh - ef) * sy;
  return abcd + (efgh - abcd) * sz;
}

function fbm(x: number, y: number, z: number, seed: number): number {
  return 0.55 * vn(x, y, z, seed) + 0.3 * vn(x * 2.1 + 5, y * 2.1, z * 2.1, seed + 9) + 0.15 * vn(x * 4.3, y * 4.3 + 3, z * 4.3, seed + 17);
}

/** crêtes : proche de 1 le long de lignes fines (crevasses, coulées, arêtes) */
function crete(x: number, y: number, z: number, seed: number): number {
  const a = 1 - Math.abs(2 * vn(x, y, z, seed) - 1);
  const b = 1 - Math.abs(2 * vn(x * 2.3 + 11, y * 2.3, z * 2.3, seed + 5) - 1);
  return a * 0.7 + b * 0.3;
}

// ------------------------------------------------------------------ couleur du sol par biome

/** atmosphère de chaque biome (r, g, b) */
const ATMO: Record<string, [number, number, number]> = {
  prairie: [120, 180, 255], marais: [120, 210, 160], steppe: [255, 170, 120], massif: [160, 180, 255],
  jungle: [120, 255, 170], cendres: [190, 150, 170], banquise: [200, 240, 255], volcan: [255, 100, 40], toxique: [170, 205, 90], cristal: [140, 120, 255],
};
/** couleur de lueur en Néon */
const NEON: Record<string, [number, number, number]> = {
  prairie: [80, 255, 140], marais: [40, 230, 190], steppe: [255, 150, 60], massif: [130, 150, 255],
  jungle: [60, 255, 90], cendres: [220, 120, 255], banquise: [120, 240, 255], volcan: [255, 80, 30], toxique: [150, 255, 60], cristal: [170, 100, 255],
};

/** sortie du calcul de sol : couleur éclairée, lumière propre (lave, braises), trait d'encre, eau */
const S = { r: 0, g: 0, b: 0, er: 0, eg: 0, eb: 0, trait: 0, eau: 0, cote: 0 };

function mel(r: number, g: number, b: number, k: number): void { S.r += (r - S.r) * k; S.g += (g - S.g) * k; S.b += (b - S.b) * k; }

/** niveau de la mer (ou de la lave) de chaque biome, sur le bruit de relief */
const MER: Record<string, number> = { prairie: 0.47, marais: 0.54, steppe: 0.3, massif: 0.36, jungle: 0.4, cendres: 0.34, banquise: 0.33, volcan: 0.37, toxique: 0.52, cristal: 0.4 };

/** Sol de la planète au point (x, y, z) de la sphère unité (déjà tournée), pour le biome donné. */
function sol(biome: string, x: number, y: number, z: number, seed: number): void {
  const k = 2.1, ox = seed * 3.7;
  const n1 = fbm(x * k + ox, y * k, z * k, seed);
  const n2 = fbm(x * 4.6 + ox, y * 4.6 + 9, z * 4.6, seed + 31);
  S.er = S.eg = S.eb = 0; S.trait = 0; S.eau = 0;
  const t = MER[biome] ?? 0.47;
  S.cote = Math.abs(n1 - t);
  const lat = Math.abs(y);
  // terres
  switch (biome) {
    case 'marais': {
      const d = c01((n1 - t) * 5);
      S.r = 50 + 20 * n2; S.g = 122 + 40 * n2 - 30 * d; S.b = 96 - 20 * d;
      break;
    }
    case 'toxique': {
      // terres olive et vaseuses, plaques de vase brune et mousse jaunâtre
      const d = c01((n1 - t) * 4);
      S.r = 70 + 34 * n2 - 10 * d; S.g = 96 + 40 * n2 - 18 * d; S.b = 44 + 16 * n2;
      if (n2 > 0.55) mel(112, 92, 52, lisse((n2 - 0.55) * 5) * 0.7);
      break;
    }
    case 'cristal': {
      // roche sombre violacée, veines de cristal clair le long des crêtes (elles luisent un peu)
      const cr = crete(x * 3.4 + ox, y * 3.4, z * 3.4, seed + 7);
      S.r = 40 + 32 * n2; S.g = 34 + 28 * n2; S.b = 84 + 54 * n2;
      if (cr > 0.72) { const d = lisse((cr - 0.72) * 5); mel(176, 156, 255, d); S.er = 46 * d; S.eg = 30 * d; S.eb = 130 * d; S.trait = d * 0.7; }
      break;
    }
    case 'steppe': {
      const dune = 0.5 + 0.5 * Math.sin(y * 34 + n2 * 9 + x * 6);
      S.r = 168 + 52 * n2; S.g = 86 + 46 * n2; S.b = 50 + 20 * n2;
      const o = 0.84 + 0.22 * dune; S.r *= o; S.g *= o; S.b *= o;
      if (dune > 0.92) S.trait = 0.6;
      if (n1 > 0.62) mel(112, 60, 44, lisse((n1 - 0.62) * 8));
      break;
    }
    case 'massif': {
      const cr = crete(x * 3.1 + ox, y * 3.1, z * 3.1, seed + 4);
      S.r = 70 + 40 * n2; S.g = 80 + 44 * n2; S.b = 108 + 50 * n2;
      if (cr > 0.68) { const d = lisse((cr - 0.68) * 5); mel(228, 236, 250, d); S.trait = d; }
      else if (cr < 0.4) mel(46, 54, 78, c01((0.4 - cr) * 3) * 0.6);
      break;
    }
    case 'jungle': {
      const cr = crete(x * 3.6 + ox, y * 3.6, z * 3.6, seed + 6);
      S.r = 18 + 30 * n2; S.g = 120 + 80 * n2; S.b = 44 + 30 * n2;
      if (cr > 0.86) { const d = lisse((cr - 0.86) * 12); mel(30, 150, 150, d * 0.8); S.trait = d * 0.5; }
      break;
    }
    case 'cendres': {
      const cr = crete(x * 3.4 + ox, y * 3.4, z * 3.4, seed + 2);
      S.r = 62 + 46 * n2; S.g = 48 + 34 * n2; S.b = 56 + 38 * n2;
      const bande = fbm(x * 1.5, y * 7 + 13, z * 1.5, seed + 12);
      if (bande > 0.52) mel(150, 134, 138, c01((bande - 0.52) * 4) * 0.6);
      if (cr > 0.9) { const d = lisse((cr - 0.9) * 12); S.er = 210 * d; S.eg = 84 * d; S.eb = 30 * d; S.trait = d; }
      break;
    }
    case 'banquise': {
      const cr = crete(x * 3.2 + ox, y * 3.2, z * 3.2, seed + 7);
      // neige et glace : jamais tout à fait blanches, pour garder le relief
      S.r = 138 + 66 * n2; S.g = 170 + 52 * n2; S.b = 198 + 36 * n2;
      if (n2 > 0.56) mel(226, 238, 246, lisse((n2 - 0.56) * 5));
      if (cr > 0.82) { const d = lisse((cr - 0.82) * 8); mel(22, 62, 104, d * 0.92); S.trait = d; }
      break;
    }
    case 'volcan': {
      const cr = crete(x * 2.9 + ox, y * 2.9, z * 2.9, seed + 1);
      S.r = 40 + 30 * n2; S.g = 32 + 22 * n2; S.b = 36 + 22 * n2;
      if (cr > 0.8) {
        const d = lisse((cr - 0.8) * 6.5);
        S.er = 255 * d; S.eg = (60 + 160 * d) * d; S.eb = 40 * d * d; S.trait = d;
      } else if (n1 > 0.64) mel(84, 64, 70, lisse((n1 - 0.64) * 6));
      break;
    }
    default: { // prairie
      const hgt = c01((n1 - t) * 4.5);
      S.r = 74 + 70 * n2; S.g = 150 + 40 * n2; S.b = 60 + 10 * n2;
      if (hgt > 0.55) mel(124, 120, 110, lisse((hgt - 0.55) * 3.5));
    }
  }
  // mers (ou lave), fondues sur la côte pour un bord net sans escalier
  const bord = 0.012;
  if (n1 < t + bord) {
    const w = lisse((t + bord - n1) / (2 * bord));
    const d = c01((t - n1) * 6);
    let r = 46 - 22 * d, g = 112 - 44 * d, b = 170 - 40 * d, er = 0, eg = 0, eb = 0;
    if (biome === 'marais') { r = 52 - 22 * d; g = 96 - 34 * d; b = 66 - 22 * d; }
    else if (biome === 'toxique') {
      // eau verte stagnante, luisante par endroits
      const lu = 0.5 + 0.5 * vn(x * 8 + ox, y * 8, z * 8, seed + 23);
      r = 74 - 26 * d; g = 126 - 34 * d; b = 38 - 14 * d; er = 30 * lu * lu; eg = 70 * lu * lu; eb = 6 * lu;
    }
    else if (biome === 'cristal') { r = 18 - 8 * d; g = 36 - 14 * d; b = 92 - 30 * d; }
    else if (biome === 'steppe') { r = 50; g = 110; b = 128; }
    else if (biome === 'massif') { r = 40; g = 84; b = 150; }
    else if (biome === 'jungle') { r = 24; g = 110 - 30 * d; b = 118 - 26 * d; }
    else if (biome === 'cendres') { r = 54; g = 58; b = 104; }
    else if (biome === 'banquise') { r = 30 - 14 * d; g = 70 - 34 * d; b = 110 - 50 * d; }
    else if (biome === 'volcan') {
      // mer de lave : croûte sombre qui se fend
      const cu = 0.5 + 0.5 * vn(x * 9 + ox, y * 9, z * 9, seed + 21);
      r = 90; g = 30; b = 14; er = 255 * cu; eg = 130 * cu * cu; eb = 24 * cu * cu * cu;
    }
    S.r += (r - S.r) * w; S.g += (g - S.g) * w; S.b += (b - S.b) * w;
    S.er += (er - S.er) * w; S.eg += (eg - S.eg) * w; S.eb += (eb - S.eb) * w;
    if (w > 0.5) { S.eau = 1; S.trait = 0; }
  }
  // nuages, brumes et calottes
  if (biome === 'prairie') {
    if (lat > 0.8 + 0.12 * n2) mel(240, 246, 252, lisse((lat - 0.8 - 0.12 * n2) * 14) * 0.9);
    const nu = fbm(x * 2.6 + 50, y * 4.2, z * 2.6 + n2, seed + 14);
    if (nu > 0.6) mel(250, 252, 255, c01((nu - 0.6) * 5) * 0.55);
  } else if (biome === 'marais') {
    const br = fbm(x * 2.4, y * 6 + 40, z * 2.4, seed + 3);
    if (br > 0.55) mel(190, 220, 200, c01((br - 0.55) * 3) * 0.45);
  } else if (biome === 'toxique') {
    // brumes basses jaune-vert
    const br = fbm(x * 2.2, y * 5 + 60, z * 2.2, seed + 5);
    if (br > 0.5) mel(196, 214, 120, c01((br - 0.5) * 3) * 0.5);
  } else if (biome === 'jungle') {
    const nu = fbm(x * 2.2 + 30, y * 3.4, z * 2.2 + n2 * 1.5, seed + 8);
    if (nu > 0.56) mel(236, 250, 240, c01((nu - 0.56) * 4) * 0.6);
  }
  // modelé : le relief fin accroche un peu la lumière
  const m = 0.86 + 0.28 * n2;
  S.r *= m; S.g *= m; S.b *= m;
}

/** part du lutin occupée par le disque de la planète (le reste est la marge de l'atmosphère) */
export const PART_DISQUE = 0.4;

const PAPIER: [number, number, number] = [236, 224, 190];
const ENCRE: [number, number, number] = [42, 30, 22];

function toile(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/**
 * Lutin d'une planète : sphère éclairée de côté (terminateur), relief du biome, atmosphère en halo.
 * Néon : corps sombre, lignes de niveau et liseré luminescents. Encre : gravure (hachures selon l'ombre).
 */
export function rendrePlanete(size: number, n: number, style: Style, mode: ModeCouleurs): HTMLCanvasElement {
  const c = toile(size, size);
  const g = c.getContext('2d');
  if (!g) return c;
  const biome = biomePlanete(n);
  const img = g.createImageData(size, size);
  const d = img.data;
  const half = size / 2, R = size * PART_DISQUE;
  const at = ATMO[biome] ?? ATMO.prairie, ne = NEON[biome] ?? NEON.prairie;
  const hh = (Math.imul(n, 2654435761) >>> 0) / 4294967296;
  const ay = n * 1.7, ax = (hh - 0.5) * 0.9;
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
  let lx = -0.5, ly = -0.42, lz = 0.76;
  const ll = Math.hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;
  const pas = Math.max(3, Math.round(size / 30));
  const contraste = mode === 'contraste' ? 1.18 : 1;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / R, ny = (py + 0.5 - half) / R;
      const r2 = nx * nx + ny * ny;
      const o = (py * size + px) * 4;
      if (r2 >= 1.6) continue;
      const r = Math.sqrt(r2);
      // halo d'atmosphère autour du disque, plus fort du côté éclairé
      let hr = 0, hg = 0, hb = 0, ha = 0;
      if (style !== 'encre' && r > 0.94) {
        const dd = c01(1 - (r - 1) / 0.24);
        const cote = c01((nx / r) * lx + (ny / r) * ly + 0.62);
        const f = style === 'neon' ? 0.85 : 0.55;
        ha = dd * dd * f * (style === 'neon' ? 0.45 + 0.55 * cote : cote);
        const col = style === 'neon' ? ne : at;
        hr = col[0]; hg = col[1]; hb = col[2];
      }
      if (r2 >= 1) { d[o] = hr; d[o + 1] = hg; d[o + 2] = hb; d[o + 3] = 255 * ha; continue; }
      const nz = Math.sqrt(1 - r2);
      // rotation propre à la planète : chacune montre une autre face
      const x1 = nx * cy + nz * sy, z1 = -nx * sy + nz * cy;
      const y2 = ny * cx - z1 * sx, z2 = ny * sx + z1 * cx;
      sol(biome, x1, y2, z2, n);
      const dot = nx * lx + ny * ly + nz * lz;
      const lit = 0.05 + 0.95 * Math.pow(lisse((dot + 0.14) / 0.95), 0.8);
      let cr = 0, cg = 0, cb = 0;
      if (style === 'encre') {
        // gravure : lavis léger de la couleur du biome sur papier, hachures de plus en plus serrées vers l'ombre
        const gris = (S.r + S.g + S.b) / 3;
        const lav = S.er > 0 ? 0.55 : 0.3;
        const wr = S.er > 0 ? 200 : gris * 0.55 + S.r * 0.45, wg = S.er > 0 ? 90 : gris * 0.55 + S.g * 0.45, wb = S.er > 0 ? 50 : gris * 0.55 + S.b * 0.45;
        cr = PAPIER[0] + (wr - PAPIER[0]) * lav; cg = PAPIER[1] + (wg - PAPIER[1]) * lav; cb = PAPIER[2] + (wb - PAPIER[2]) * lav;
        const ombre = 1 - lit;
        let ink = 0;
        const d1 = (px + py) % pas, d2 = (px - py + size * 2) % pas;
        if (d1 < ombre * pas * 0.62) ink = 0.82;
        if (ombre > 0.62 && d2 < (ombre - 0.55) * pas * 0.9) ink = 0.88;
        if (S.eau > 0 && py % pas === 0 && ombre < 0.7) ink = Math.max(ink, 0.5);
        if (S.cote < 0.012) ink = Math.max(ink, 0.85);
        if (S.trait > 0.4) ink = Math.max(ink, 0.7);
        if (r > 0.955) ink = 0.95;
        cr += (ENCRE[0] - cr) * ink; cg += (ENCRE[1] - cg) * ink; cb += (ENCRE[2] - cb) * ink;
      } else if (style === 'neon') {
        // luminescent : corps très sombre, lignes de niveau et côtes qui brillent même de nuit
        const lu = 0.45 + 0.55 * lit;
        cr = S.r * 0.16 * lu + 4; cg = S.g * 0.16 * lu + 5; cb = S.b * 0.2 * lu + 16;
        const niv = (S.r + S.g + S.b) / 765;
        const iso = Math.abs(((niv * 9 + S.cote * 3) % 1) - 0.5);
        let lueur = iso < 0.07 ? (1 - iso / 0.07) * 0.55 : 0;
        if (S.cote < 0.02) lueur = Math.max(lueur, 1 - S.cote / 0.02);
        if (S.trait > 0.3) lueur = Math.max(lueur, S.trait);
        lueur *= 0.5 + 0.5 * lu;
        cr += ne[0] * lueur; cg += ne[1] * lueur; cb += ne[2] * lueur;
        cr += S.er * 1.1; cg += S.eg * 1.1; cb += S.eb * 1.1;
        const rim = Math.pow(1 - nz, 2.2);
        cr += ne[0] * rim * 0.9; cg += ne[1] * rim * 0.9; cb += ne[2] * rim * 0.9;
      } else {
        const k = lit * 1.22 * contraste;
        cr = S.r * k; cg = S.g * k; cb = S.b * k;
        // les clairs se tassent au lieu de brûler (neige, nuages)
        if (cr > 190) cr = 190 + (cr - 190) * 0.45;
        if (cg > 190) cg = 190 + (cg - 190) * 0.45;
        if (cb > 190) cb = 190 + (cb - 190) * 0.45;
        const em = 0.6 + 0.4 * (1 - lit);
        cr += S.er * em; cg += S.eg * em; cb += S.eb * em;
        // reflet du soleil sur l'eau et la glace
        if (S.eau > 0 && S.er === 0) { const sp = Math.pow(c01(dot), 26) * 110; cr += sp; cg += sp; cb += sp; }
        const rim = Math.pow(1 - nz, 2.6) * c01(dot + 0.55);
        cr += at[0] * rim * 0.75; cg += at[1] * rim * 0.75; cb += at[2] * rim * 0.75;
      }
      // bord adouci, posé sur le halo
      const a = c01((1 - r) * R);
      const oa = a + ha * (1 - a);
      d[o] = Math.min(255, (cr * a + hr * ha * (1 - a)) / Math.max(0.001, oa));
      d[o + 1] = Math.min(255, (cg * a + hg * ha * (1 - a)) / Math.max(0.001, oa));
      d[o + 2] = Math.min(255, (cb * a + hb * ha * (1 - a)) / Math.max(0.001, oa));
      d[o + 3] = 255 * oa;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// ------------------------------------------------------------------ lutins communs

function lueur(size: number, coul: string, coeur = 0.0): HTMLCanvasElement {
  const c = toile(size, size);
  const g = c.getContext('2d');
  if (!g) return c;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, coul); gr.addColorStop(Math.max(0.01, coeur), coul); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  // deuxième passe : cœur plus dense, bords qui s'éteignent en douceur
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.35, 'rgba(0,0,0,0.5)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, size, size);
  return c;
}

/** Marque de la colonie : veines qui courent sur le disque, depuis un foyer. */
function rendreVeines(size: number, style: Style): HTMLCanvasElement {
  const c = toile(size, size);
  const g = c.getContext('2d');
  if (!g) return c;
  const R = size * PART_DISQUE, h = size / 2;
  const vif = style === 'encre' ? couleurColonie(style) : teinter('#ff7ad6'), fond = couleurColonie(style, false);
  g.save();
  g.beginPath(); g.arc(h, h, R * 0.985, 0, TAU); g.clip();
  // voile rose autour du foyer
  const fx = h - R * 0.22, fy = h + R * 0.2;
  if (style !== 'encre') {
    const gr = g.createRadialGradient(fx, fy, 0, fx, fy, R * 1.5);
    gr.addColorStop(0, fond); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.5; g.fillStyle = gr; g.fillRect(0, 0, size, size); g.globalAlpha = 1;
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let passe = 0; passe < 2; passe++) {
    g.strokeStyle = passe === 0 ? fond : vif;
    g.globalAlpha = passe === 0 ? (style === 'encre' ? 0.9 : 0.55) : 0.95;
    if (style === 'neon' && passe === 1) { g.shadowColor = vif; g.shadowBlur = size / 28; }
    const r2 = suite(11);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + r2() * 0.6;
      const sx = fx, sy = fy;
      // même tirage aux deux passes : la deuxième repasse exactement sur la première
      const rs = suite(100 + i);
      const tracer = (x: number, y: number, ang: number, len: number, w: number, prof: number): void => {
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { ang += (rs() - 0.5) * 0.8; x += Math.cos(ang) * len / 6; y += Math.sin(ang) * len / 6; g.lineTo(x, y); }
        g.lineWidth = w * (passe === 0 ? 2.4 : 1); g.stroke();
        if (prof > 0) { tracer(x, y, ang + 0.5 + rs() * 0.5, len * 0.62, w * 0.62, prof - 1); tracer(x, y, ang - 0.5 - rs() * 0.5, len * 0.62, w * 0.62, prof - 1); }
      };
      tracer(sx, sy, a, R * 0.78, size / 46, 2);
    }
    g.shadowBlur = 0;
  }
  g.globalAlpha = 1;
  // le foyer : un petit cerveau qui luit
  g.fillStyle = vif;
  g.beginPath(); g.arc(fx, fy, size / 26, 0, TAU); g.fill();
  g.restore();
  return c;
}

/** Voile des planètes pas encore atteintes : brume qui cache le relief. */
function rendreVoile(size: number, style: Style): HTMLCanvasElement {
  const c = toile(size, size);
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(size, size);
  const d = img.data, half = size / 2, R = size * PART_DISQUE;
  const base = style === 'encre' ? [226, 214, 180] : style === 'neon' ? [10, 14, 44] : [40, 36, 66];
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const nx = (px + 0.5 - half) / R, ny = (py + 0.5 - half) / R;
    const r = Math.hypot(nx, ny);
    if (r >= 1.02) continue;
    const n = fbm(nx * 2.4, ny * 2.4, 3.3, 77);
    const o = (py * size + px) * 4;
    let k = 0.72 + 0.5 * (n - 0.5);
    let cr = base[0] * (0.8 + 0.5 * n), cg = base[1] * (0.8 + 0.5 * n), cb = base[2] * (0.8 + 0.5 * n);
    if (style === 'encre') {
      // la planète n'est qu'esquissée : papier presque nu, le contour en tirets est tracé au dessin
      k = 0.8;
    } else if (r > 0.88) { const e = style === 'neon' ? [80, 110, 220] : [128, 120, 180]; const f = lisse((r - 0.88) / 0.07); cr += (e[0] - cr) * f; cg += (e[1] - cg) * f; cb += (e[2] - cb) * f; k += (0.7 - k) * f; }
    d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = 255 * k * c01((1.02 - r) * R);
  }
  g.putImageData(img, 0, 0);
  return c;
}

function rendreLune(size: number, style: Style): HTMLCanvasElement {
  const c = toile(size, size);
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(size, size);
  const d = img.data, half = size / 2, R = size * 0.46;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const nx = (px + 0.5 - half) / R, ny = (py + 0.5 - half) / R;
    const r2 = nx * nx + ny * ny;
    if (r2 >= 1) continue;
    const nz = Math.sqrt(1 - r2);
    const lit = 0.08 + 0.92 * lisse((nx * -0.5 + ny * -0.42 + nz * 0.76 + 0.14) / 0.95);
    const n = fbm(nx * 3, ny * 3, nz * 3, 5);
    const o = (py * size + px) * 4;
    let v = (120 + 90 * n) * lit;
    let cr = v, cg = v, cb = v * 1.06;
    if (style === 'encre') { const ink = ((px + py) % 3) < (1 - lit) * 2.2 || r2 > 0.82 ? 0.85 : 0; cr = PAPIER[0] + (ENCRE[0] - PAPIER[0]) * ink; cg = PAPIER[1] + (ENCRE[1] - PAPIER[1]) * ink; cb = PAPIER[2] + (ENCRE[2] - PAPIER[2]) * ink; }
    else if (style === 'neon') { v = 18 + 20 * n; const rim = Math.pow(1 - nz, 1.6); cr = v + 150 * rim; cg = v + 220 * rim; cb = v + 20 + 255 * rim; }
    d[o] = Math.min(255, cr); d[o + 1] = Math.min(255, cg); d[o + 2] = Math.min(255, cb); d[o + 3] = 255 * c01((1 - Math.sqrt(r2)) * R);
  }
  g.putImageData(img, 0, 0);
  return c;
}

const TUILE = 512;

/** Tuile d'étoiles qui se répète (les étoiles près des bords sont redessinées de l'autre côté). */
function rendreEtoiles(seed: number, nb: number, taille: number, style: Style): HTMLCanvasElement {
  const c = toile(TUILE, TUILE);
  const g = c.getContext('2d');
  if (!g) return c;
  const r = suite(seed);
  for (let i = 0; i < nb; i++) {
    const x = r() * TUILE, y = r() * TUILE, s = taille * (0.5 + r() * r() * 1.4), a = 0.35 + r() * 0.65, t = r();
    if (style === 'encre') g.fillStyle = 'rgba(52,38,26,' + (a * 0.7).toFixed(2) + ')';
    else if (style === 'neon') g.fillStyle = (t < 0.4 ? 'rgba(120,235,255,' : t < 0.7 ? 'rgba(255,130,220,' : 'rgba(230,235,255,') + a.toFixed(2) + ')';
    else g.fillStyle = (t < 0.18 ? 'rgba(255,214,190,' : t < 0.4 ? 'rgba(190,210,255,' : 'rgba(240,238,255,') + a.toFixed(2) + ')';
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const X = x + ox * TUILE, Y = y + oy * TUILE;
      if (X < -4 || X > TUILE + 4 || Y < -4 || Y > TUILE + 4) continue;
      g.beginPath(); g.arc(X, Y, s, 0, TAU); g.fill();
      if (s > taille * 1.25 && style !== 'encre') { g.globalAlpha = 0.25; g.beginPath(); g.arc(X, Y, s * 2.6, 0, TAU); g.fill(); g.globalAlpha = 1; }
      if (style === 'encre' && s > taille * 1.2) { g.fillRect(X - s * 2.4, Y - 0.4, s * 4.8, 0.8); g.fillRect(X - 0.4, Y - s * 2.4, 0.8, s * 4.8); }
    }
  }
  return c;
}

/** Nébuleuse : nuage de bruit teinté, transparent sur les bords. */
function rendreNebuleuse(size: number, seed: number, col: [number, number, number], col2: [number, number, number], style: Style): HTMLCanvasElement {
  const c = toile(size, size);
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(size, size);
  const d = img.data, half = size / 2;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const nx = (px - half) / half, ny = (py - half) / half;
    const r = Math.hypot(nx, ny);
    if (r >= 1) continue;
    const n = fbm(nx * 1.7 + seed, ny * 1.7, seed * 0.37, seed);
    const m = fbm(nx * 3.9, ny * 3.9 + seed, 1.7, seed + 40);
    const bord = Math.pow(1 - r, 1.4);
    let a = c01((n - 0.36) * 2.6) * bord * (0.55 + 0.6 * m);
    const k = c01(m * 1.3 - 0.2);
    const o = (py * size + px) * 4;
    if (style === 'encre') {
      // lavis sépia
      d[o] = 96; d[o + 1] = 70; d[o + 2] = 46; d[o + 3] = 255 * a * 0.26;
      continue;
    }
    a *= style === 'neon' ? 0.5 : 0.42;
    d[o] = col[0] + (col2[0] - col[0]) * k; d[o + 1] = col[1] + (col2[1] - col[1]) * k; d[o + 2] = col[2] + (col2[2] - col[2]) * k; d[o + 3] = 255 * a;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// ------------------------------------------------------------------ palette de la carte par style

interface Tons {
  fond: string; route: string; routeFaite: string; texte: string; texteVoile: string; anneau: string; anneau2: string;
  pouls: string; selection: string; cerne: string; additif: boolean;
}

function tons(style: Style, mode: ModeCouleurs): Tons {
  const rose = couleurColonie(style);
  if (style === 'encre') {
    return { fond: '#eadfc0', route: 'rgba(60,45,30,0.5)', routeFaite: rose, texte: '#2a1e14', texteVoile: 'rgba(60,45,30,0.6)',
      anneau: 'rgba(60,45,30,0.85)', anneau2: 'rgba(60,45,30,0.4)', pouls: rose, selection: '#15100c', cerne: '#15100c', additif: false };
  }
  if (style === 'neon') {
    return { fond: '#02030f', route: 'rgba(90,200,255,0.3)', routeFaite: rose, texte: '#d8f6ff', texteVoile: 'rgba(130,180,230,0.6)',
      anneau: 'rgba(120,240,255,0.9)', anneau2: 'rgba(255,120,220,0.5)', pouls: rose, selection: '#ffffff', cerne: '#ffffff', additif: true };
  }
  return { fond: '#05030d', route: mode === 'contraste' ? 'rgba(230,225,255,0.6)' : 'rgba(190,175,235,0.3)', routeFaite: rose, texte: '#efe6ff', texteVoile: mode === 'contraste' ? 'rgba(235,230,255,0.85)' : 'rgba(190,180,225,0.6)',
    anneau: 'rgba(232,214,180,0.85)', anneau2: 'rgba(200,170,140,0.4)', pouls: rose, selection: '#ffffff', cerne: '#ffffff', additif: true };
}

// ------------------------------------------------------------------ scène et dessin

/** Ce que l'écran demande au dessin pour une image (objet réutilisé d'une image à l'autre). */
export interface Scene {
  nb: number;
  actuelle: number;
  /** planète choisie (fiche ouverte), ou 0 */
  selection: number;
  /** marque de la colonie sur la planète actuelle (0 à 1) : pleine quand sa forteresse est tombée */
  marqueActuelle: number;
  /** planète dont le voile se lève (voyage), et de combien (0 à 1) ; 0 = aucune */
  devoile: number;
  devoileK: number;
  /** comète de spores : rang le long de la route (planète de départ + avancement), ou 0 si absente */
  comete: number;
  cometeDepuis: number;
  /** vrai : rien ne bouge (Effets réduits) */
  fixe: boolean;
  /** voyage : hauteur (pixels) sous laquelle un texte couvre la carte ; aucun numéro n'y est écrit. 0 ou absent : pas de limite */
  basLibre?: number;
}

export function sceneVide(): Scene {
  return { nb: 33, actuelle: 1, selection: 0, marqueActuelle: 0, devoile: 0, devoileK: 0, comete: 0, cometeDepuis: 0, fixe: false };
}

const LABELS: string[] = [];
for (let i = 0; i <= 400; i++) LABELS.push(String(i));
const POLICE = ['600 10px system-ui, sans-serif', '600 12px system-ui, sans-serif', '700 15px system-ui, sans-serif', '700 20px system-ui, sans-serif'];
const TIRETS: number[] = [3, 5];
const PLEIN: number[] = [];

export class DessinGalaxie {
  readonly cle: string;
  private style: Style;
  private mode: ModeCouleurs;
  private leger: boolean;
  private t: Tons;
  private base: (HTMLCanvasElement | null)[] = [];
  private hd = new Map<number, HTMLCanvasElement>();
  private tailleBase: number;
  private tailleHd: number;
  private veines: HTMLCanvasElement;
  private voile: HTMLCanvasElement;
  private lune: HTMLCanvasElement;
  private lueurRose: HTMLCanvasElement;
  private lueurBlanche: HTMLCanvasElement;
  private coeur: HTMLCanvasElement;
  private etoiles: HTMLCanvasElement[];
  private nebuleuses: HTMLCanvasElement[];
  private poussiere: HTMLCanvasElement;
  /** nébuleuses : position (unités de carte), taille, lutin */
  private nebPos = new Float32Array([-3.4, -2.2, 6.5, 0, 3.6, 2.6, 7.5, 1, 1.4, -4.2, 5.5, 2, -2.6, 3.8, 6, 1, 4.8, -1.6, 5, 0]);
  /** étoiles qui scintillent : x, y (0 à 1 de l'écran), phase, taille */
  private scint: Float32Array;
  /** spores de la comète : écart latéral, retard, phase, taille */
  private spores: Float32Array;
  private route = new Float32Array(0);
  private routeNb = 0;
  private p: Point = { x: 0, y: 0 };
  private hdFaitCetteImage = false;
  private attente = false;
  /** nombre de planètes dont le lutin reste à faire */
  reste = 0;

  constructor(style: Style, mode: ModeCouleurs, leger: boolean, cle: string) {
    this.cle = cle; this.style = style; this.mode = mode; this.leger = leger;
    this.t = tons(style, mode);
    this.tailleBase = leger ? 96 : 160;
    this.tailleHd = leger ? 256 : 448;
    this.veines = rendreVeines(leger ? 160 : 256, style);
    this.voile = rendreVoile(leger ? 96 : 256, style);
    this.lune = rendreLune(48, style);
    this.lueurRose = lueur(128, style === 'encre' ? couleurColonie(style) : teinter('#ff5ac8'));
    this.lueurBlanche = lueur(96, style === 'encre' ? '#4a3b2c' : '#fff4fb');
    this.coeur = lueur(256, style === 'encre' ? 'rgba(120,90,60,0.5)' : style === 'neon' ? '#3ad0ff' : '#ffd9a8');
    const n = leger ? 0.55 : 1;
    this.etoiles = [rendreEtoiles(3, Math.round(150 * n), 0.55, style), rendreEtoiles(7, Math.round(70 * n), 0.9, style), rendreEtoiles(13, Math.round(26 * n), 1.35, style)];
    const ns = leger ? 128 : 224;
    this.nebuleuses = style === 'neon'
      ? [rendreNebuleuse(ns, 3, [20, 200, 255], [120, 60, 255], style), rendreNebuleuse(ns, 8, [255, 40, 170], [90, 40, 220], style), rendreNebuleuse(ns, 15, [40, 255, 190], [20, 120, 255], style)]
      : [rendreNebuleuse(ns, 3, [110, 60, 190], [220, 90, 170], style), rendreNebuleuse(ns, 8, [40, 90, 190], [120, 70, 200], style), rendreNebuleuse(ns, 15, [30, 130, 140], [70, 60, 170], style)];
    this.poussiere = rendreEtoiles(29, Math.round(40 * n), 0.7, style);
    const r = suite(91);
    this.scint = new Float32Array((leger ? 10 : 22) * 4);
    for (let i = 0; i < this.scint.length; i += 4) { this.scint[i] = r(); this.scint[i + 1] = r(); this.scint[i + 2] = r() * TAU; this.scint[i + 3] = 5 + r() * 9; }
    this.spores = new Float32Array((leger ? 18 : 36) * 4);
    for (let i = 0; i < this.spores.length; i += 4) { this.spores[i] = (r() - 0.5) * 2; this.spores[i + 1] = r(); this.spores[i + 2] = r() * TAU; this.spores[i + 3] = 0.5 + r(); }
  }

  /** Prépare les lutins des planètes, quelques-uns par appel pour ne pas figer l'écran. Vrai quand tout est prêt. */
  preparer(nb: number, budget: number): boolean {
    if (this.routeNb !== nb) {
      const par = 10, len = (nb - 1) * par + 1;
      this.route = new Float32Array(len * 2);
      for (let i = 0; i < len; i++) { pointRoute(1 + i / par, this.p); this.route[i * 2] = this.p.x; this.route[i * 2 + 1] = this.p.y; }
      this.routeNb = nb;
    }
    let reste = 0;
    for (let n = 1; n <= nb; n++) {
      if (this.base[n]) continue;
      if (budget > 0) { this.base[n] = rendrePlanete(this.tailleBase, n, this.style, this.mode); budget--; } else reste++;
    }
    this.reste = reste;
    return reste === 0;
  }

  /** Lutin d'une planète pour un rayon à l'écran (pixels réels) : le grand format est fait à la demande, un par image. */
  private lutin(n: number, rayonPx: number): HTMLCanvasElement | null {
    if (rayonPx > this.tailleBase * PART_DISQUE * 1.35) {
      let h = this.hd.get(n);
      if (!h && !this.hdFaitCetteImage) {
        this.hdFaitCetteImage = true;
        if (this.hd.size >= 6) { const k = this.hd.keys().next().value; if (k !== undefined) this.hd.delete(k); }
        h = rendrePlanete(this.tailleHd, n, this.style, this.mode);
        this.hd.set(n, h);
      }
      if (h) return h;
      this.attente = true;
    }
    return this.base[n] ?? null;
  }

  /** Fait tout de suite le lutin de la planète n s'il manque (voyage : les deux planètes doivent être là). */
  assurer(n: number): void { if (n >= 1 && !this.base[n]) this.base[n] = rendrePlanete(this.tailleBase, n, this.style, this.mode); }

  /** Grand lutin d'une planète (fiche), fait tout de suite. */
  portrait(n: number): HTMLCanvasElement {
    let h = this.hd.get(n);
    if (!h) { if (this.hd.size >= 6) { const k = this.hd.keys().next().value; if (k !== undefined) this.hd.delete(k); } h = rendrePlanete(this.tailleHd, n, this.style, this.mode); this.hd.set(n, h); }
    return h;
  }

  private tuiles(g: CanvasRenderingContext2D, img: HTMLCanvasElement, w: number, h: number, ox: number, oy: number): void {
    let x0 = ox % TUILE, y0 = oy % TUILE;
    if (x0 > 0) x0 -= TUILE;
    if (y0 > 0) y0 -= TUILE;
    for (let y = y0; y < h; y += TUILE) for (let x = x0; x < w; x += TUILE) g.drawImage(img, x, y);
  }

  /** Moitié d'anneau (arrière ou avant) : trois bandes fines, comme des anneaux de glace vus de biais. */
  private anneau(g: CanvasRenderingContext2D, x: number, y: number, r: number, incl: number, a0: number, a1: number): void {
    const T = this.t;
    g.lineCap = 'butt';
    g.strokeStyle = T.anneau2; g.lineWidth = Math.max(1.2, r * 0.13);
    g.beginPath(); g.ellipse(x, y, r * 1.42, r * 0.4, incl, a0, a1); g.stroke();
    g.strokeStyle = T.anneau; g.lineWidth = Math.max(0.7, r * 0.035);
    g.beginPath(); g.ellipse(x, y, r * 1.56, r * 0.44, incl, a0, a1); g.stroke();
    g.lineWidth = Math.max(0.5, r * 0.02);
    g.beginPath(); g.ellipse(x, y, r * 1.3, r * 0.365, incl, a0, a1); g.stroke();
    g.lineCap = 'round';
  }

  /**
   * Dessine la carte. `t` : secondes ; `dpr` : pixels réels par pixel CSS (choix du lutin).
   * Renvoie vrai s'il faudra redessiner (un lutin n'était pas encore prêt).
   */
  dessiner(g: CanvasRenderingContext2D, w: number, h: number, v: Vue, sc: Scene, t: number, dpr: number): boolean {
    const T = this.t, p = this.p, style = this.style;
    this.hdFaitCetteImage = false;
    this.attente = false;
    const tt = sc.fixe ? 2.4 : t;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = T.fond;
    g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const add = T.additif ? 'lighter' : 'source-over';

    // nébuleuses, loin derrière (parallaxe faible)
    const zn = Math.pow(v.z, 0.55) * 5.2;
    for (let i = 0; i < this.nebPos.length; i += 4) {
      const s = this.nebPos[i + 2] * zn, x = cx + this.nebPos[i] * zn - v.x * v.z * 0.22, y = cy + this.nebPos[i + 1] * zn - v.y * v.z * 0.22;
      if (x + s < 0 || y + s < 0 || x - s > w || y - s > h) continue;
      g.drawImage(this.nebuleuses[this.nebPos[i + 3]], x - s, y - s, s * 2, s * 2);
    }
    // trois plans d'étoiles en parallaxe
    g.globalAlpha = 0.75; this.tuiles(g, this.etoiles[0], w, h, -v.x * v.z * 0.06, -v.y * v.z * 0.06);
    g.globalAlpha = 0.9; this.tuiles(g, this.etoiles[1], w, h, -v.x * v.z * 0.14 + 90, -v.y * v.z * 0.14 + 40);
    g.globalAlpha = 1; this.tuiles(g, this.etoiles[2], w, h, -v.x * v.z * 0.26 + 200, -v.y * v.z * 0.26 + 310);
    // quelques étoiles qui scintillent
    if (!sc.fixe && style !== 'encre') {
      g.globalCompositeOperation = add;
      for (let i = 0; i < this.scint.length; i += 4) {
        const a = 0.5 + 0.5 * Math.sin(tt * 1.7 + this.scint[i + 2]);
        if (a < 0.25) continue;
        const s = this.scint[i + 3] * (0.6 + 0.6 * a);
        let x = (this.scint[i] * w - v.x * v.z * 0.1) % w, y = (this.scint[i + 1] * h - v.y * v.z * 0.1) % h;
        if (x < 0) x += w;
        if (y < 0) y += h;
        g.globalAlpha = a * 0.7;
        g.drawImage(this.lueurBlanche, x - s, y - s, s * 2, s * 2);
      }
      g.globalCompositeOperation = 'source-over';
    }
    // cœur de la galaxie
    {
      const s = v.z * 2.6, x = cx - v.x * v.z, y = cy - v.y * v.z;
      if (x + s > 0 && y + s > 0 && x - s < w && y - s < h) {
        g.globalAlpha = style === 'encre' ? 0.5 : 0.34 + (sc.fixe ? 0 : 0.04 * Math.sin(tt * 0.6));
        g.globalCompositeOperation = add;
        g.drawImage(this.coeur, x - s, y - s, s * 2, s * 2);
        g.globalCompositeOperation = 'source-over';
      }
    }
    g.globalAlpha = 1;

    // route en spirale : la partie parcourue porte la couleur de la colonie
    const R = this.route, par = 10;
    const fait = Math.min(R.length / 2 - 1, Math.max(0, Math.round(((sc.comete > 0 ? sc.comete : sc.actuelle) - 1) * par)));
    const contraste = this.mode === 'contraste';
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (R.length >= 4) {
      g.strokeStyle = T.route; g.lineWidth = contraste ? 2 : 1.3;
      g.setLineDash(TIRETS);
      g.beginPath();
      g.moveTo(cx + (R[fait * 2] - v.x) * v.z, cy + (R[fait * 2 + 1] - v.y) * v.z);
      for (let i = fait + 1; i < R.length / 2; i++) g.lineTo(cx + (R[i * 2] - v.x) * v.z, cy + (R[i * 2 + 1] - v.y) * v.z);
      g.stroke();
      g.setLineDash(PLEIN);
      if (fait > 0) {
        g.strokeStyle = T.routeFaite;
        for (let passe = 0; passe < 2; passe++) {
          g.globalAlpha = passe === 0 ? 0.22 : 0.9;
          g.lineWidth = passe === 0 ? Math.max(5, v.z * 0.09) : contraste ? 2.6 : Math.max(1.6, v.z * 0.022);
          g.beginPath();
          g.moveTo(cx + (R[0] - v.x) * v.z, cy + (R[1] - v.y) * v.z);
          for (let i = 1; i <= fait; i++) g.lineTo(cx + (R[i * 2] - v.x) * v.z, cy + (R[i * 2 + 1] - v.y) * v.z);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }

    // planètes
    const marge = v.z * 0.9;
    for (let n = 1; n <= sc.nb; n++) {
      positionPlanete(n, p);
      const x = cx + (p.x - v.x) * v.z, y = cy + (p.y - v.y) * v.z;
      if (x < -marge || y < -marge || x > w + marge || y > h + marge) continue;
      const r = rayonPlanete(n) * v.z;
      const conquise = n < sc.actuelle, actuelle = n === sc.actuelle;
      let voile = n > sc.actuelle ? 1 : 0;
      if (n === sc.devoile) voile = 1 - sc.devoileK;
      const par2 = parurePlanete(n);
      const hh = (Math.imul(n, 2654435761) >>> 0) / 4294967296;
      const incl = (hh - 0.5) * 0.9;
      const clair = 1 - voile * 0.68;
      // lueur de la colonie derrière les planètes conquises, pouls de la planète actuelle
      if (conquise || actuelle) {
        const pu = actuelle && !sc.fixe ? 0.5 + 0.5 * Math.sin(tt * 2.6) : 0.6;
        const s = r * (actuelle ? 2.5 + 0.5 * pu : 1.9);
        g.globalCompositeOperation = add;
        g.globalAlpha = actuelle ? 0.55 + 0.3 * pu : 0.4;
        g.drawImage(this.lueurRose, x - s, y - s, s * 2, s * 2);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
      }
      // anneau, moitié arrière
      if (par2.anneau) {
        g.globalAlpha = clair;
        this.anneau(g, x, y, r, incl, Math.PI, TAU);
        g.globalAlpha = 1;
      }
      // lune, quand elle passe derrière
      const al = tt * (0.22 + 0.1 * hh) + n * 1.9;
      const lx = x + Math.cos(al) * r * 1.9, ly = y + Math.sin(al) * r * 0.62 + Math.cos(al) * r * 0.5 * incl, devant = Math.sin(al) > 0;
      const lr = Math.max(1.6, r * 0.2);
      if (par2.lune && !devant) { g.globalAlpha = clair; g.drawImage(this.lune, lx - lr, ly - lr, lr * 2, lr * 2); g.globalAlpha = 1; }

      const img = this.lutin(n, r * dpr);
      const dr = r / (2 * PART_DISQUE);
      if (img) {
        g.globalAlpha = 1 - voile * 0.72;
        g.drawImage(img, x - dr, y - dr, dr * 2, dr * 2);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = T.route;
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      if (voile > 0.01) {
        g.globalAlpha = voile; g.drawImage(this.voile, x - dr, y - dr, dr * 2, dr * 2);
        if (style === 'encre') {
          g.strokeStyle = T.route; g.lineWidth = Math.max(1, Math.min(3, r * 0.06));
          g.setLineDash(TIRETS); g.beginPath(); g.arc(x, y, r * 0.98, 0, TAU); g.stroke(); g.setLineDash(PLEIN);
        }
        g.globalAlpha = 1;
      }
      // marque de la colonie : veines roses
      const marque = conquise ? 1 : actuelle ? sc.marqueActuelle : 0;
      if (marque > 0.01) {
        g.save();
        g.translate(x, y); g.rotate(n * 2.4);
        g.globalAlpha = marque;
        g.drawImage(this.veines, -dr, -dr, dr * 2, dr * 2);
        g.restore();
      }
      if (contraste) {
        g.strokeStyle = T.cerne; g.lineWidth = 1.5; g.globalAlpha = voile > 0.5 ? 0.6 : 1;
        g.beginPath(); g.arc(x, y, r + 1, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
      // anneau, moitié avant
      if (par2.anneau) {
        g.globalAlpha = clair;
        this.anneau(g, x, y, r, incl, 0, Math.PI);
        g.globalAlpha = 1;
      }
      if (par2.lune && devant) { g.globalAlpha = clair; g.drawImage(this.lune, lx - lr, ly - lr, lr * 2, lr * 2); g.globalAlpha = 1; }
      // la planète actuelle pulse : deux ondes qui s'écartent
      if (actuelle) {
        g.strokeStyle = T.pouls;
        for (let k = 0; k < 2; k++) {
          const ph = sc.fixe ? 0.35 + k * 0.4 : (tt * 0.55 + k * 0.5) % 1;
          g.globalAlpha = (1 - ph) * 0.85;
          g.lineWidth = Math.min(5, Math.max(1.5, r * 0.09)) * (1 - ph * 0.5);
          g.beginPath(); g.arc(x, y, r * (1.15 + ph * 0.95), 0, TAU); g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (n === sc.selection) {
        g.strokeStyle = T.selection; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, r * 1.32 + 3, 0, TAU); g.stroke();
      }
      // numéro sous la planète
      if (r > 5.5 && r < Math.min(w, h) * 0.3 && !(sc.basLibre && y + r * 1.14 + 18 > sc.basLibre)) {
        g.font = POLICE[v.z < 34 ? 0 : v.z < 80 ? 1 : v.z < 200 ? 2 : 3];
        g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillStyle = voile > 0.5 ? T.texteVoile : T.texte;
        g.fillText(LABELS[n] ?? '', x, y + r * 1.14 + 3);
      }
    }

    // comète de spores
    if (sc.comete > 0) {
      const u = sc.comete, long = Math.min(0.55, u - sc.cometeDepuis);
      g.globalCompositeOperation = add;
      const N = 26;
      for (let i = N; i >= 0; i--) {
        const f = i / N;
        pointRoute(u - f * long, p);
        const x = cx + (p.x - v.x) * v.z, y = cy + (p.y - v.y) * v.z;
        const s = v.z * (0.2 - 0.15 * f) + 3;
        g.globalAlpha = (1 - f) * (1 - f) * 0.85;
        g.drawImage(this.lueurRose, x - s, y - s, s * 2, s * 2);
      }
      // spores qui s'égrènent derrière la tête
      for (let i = 0; i < this.spores.length; i += 4) {
        const f = (this.spores[i + 1] + tt * 0.9 * this.spores[i + 3]) % 1;
        pointRoute(u - f * long * 1.5, p);
        const dx = Math.sin(tt * 3 + this.spores[i + 2]) * 0.05 + this.spores[i] * 0.09 * f;
        const x = cx + (p.x + dx - v.x) * v.z, y = cy + (p.y + this.spores[i] * 0.07 * f - v.y) * v.z;
        const s = 1.5 + v.z * 0.022 * this.spores[i + 3];
        g.globalAlpha = (1 - f) * 0.8;
        g.drawImage(this.lueurBlanche, x - s, y - s, s * 2, s * 2);
      }
      pointRoute(u, p);
      const x = cx + (p.x - v.x) * v.z, y = cy + (p.y - v.y) * v.z;
      const s = v.z * 0.2 + 6;
      g.globalAlpha = 1;
      g.drawImage(this.lueurBlanche, x - s, y - s, s * 2, s * 2);
      g.drawImage(this.lueurRose, x - s * 2.2, y - s * 2.2, s * 4.4, s * 4.4);
      g.globalCompositeOperation = 'source-over';
    }

    // poussière au premier plan, qui dérive
    g.globalAlpha = style === 'encre' ? 0.3 : 0.4;
    this.tuiles(g, this.poussiere, w, h, -v.x * v.z * 0.6 + (sc.fixe ? 0 : tt * 5), -v.y * v.z * 0.6 + (sc.fixe ? 0 : tt * 2.2));
    g.globalAlpha = 1;
    return this.attente || this.reste > 0;
  }
}
