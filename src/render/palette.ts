/**
 * Style visuel propre à chaque biome : grandes taches de couleur du sol et petits détails clairsemés.
 * Les couleurs de base (sol, roche, eau, arbre) restent celles de BIOMES.palette ; ici on ajoute ce
 * qui distingue un monde d'un autre (neige, cendre, sable, mousse...) et la liste des détails.
 */

export type RGB = [number, number, number];

/** Détails dessinables sur une tuile de sol (voir drawDetail dans terrain.ts). */
export type DetailKind =
  | 'tuft' | 'flower' | 'pebble' | 'crack' | 'glowcrack' | 'puddle' | 'reed' | 'moss' | 'scree'
  | 'snow' | 'leaf' | 'fern' | 'mushroom' | 'ash' | 'ember' | 'dust' | 'scar' | 'drytuft';

export interface DetailRule {
  kind: DetailKind;
  /** probabilité par tuile (avant modulation par les amas) */
  p: number;
  /** vrai : le détail se groupe en amas (bruit de grande échelle) */
  clump: boolean;
}

export interface BiomeStyle {
  /** teinte des grandes taches (neige, cendre, sable, mousse) et leur force maximale 0..1 */
  accent: RGB; accentAmt: number;
  /** décalage chaud ou froid du troisième ton du sol */
  tone: RGB;
  /** teinte claire de l'écume des rives et du reflet de l'eau */
  foam: RGB;
  details: DetailRule[];
}

const STYLES: Record<string, BiomeStyle> = {
  prairie: {
    accent: [78, 100, 56], accentAmt: 0.34, tone: [112, 92, 56], foam: [170, 215, 215],
    details: [
      { kind: 'tuft', p: 0.2, clump: true },
      { kind: 'flower', p: 0.05, clump: true },
      { kind: 'pebble', p: 0.04, clump: false },
    ],
  },
  marais: {
    accent: [70, 96, 52], accentAmt: 0.5, tone: [78, 74, 44], foam: [150, 205, 185],
    details: [
      { kind: 'puddle', p: 0.05, clump: true },
      { kind: 'reed', p: 0.12, clump: true },
      { kind: 'moss', p: 0.1, clump: true },
    ],
  },
  steppe: {
    accent: [150, 106, 74], accentAmt: 0.38, tone: [150, 96, 60], foam: [220, 205, 170],
    details: [
      { kind: 'crack', p: 0.09, clump: true },
      { kind: 'drytuft', p: 0.12, clump: true },
      { kind: 'dust', p: 0.07, clump: true },
      { kind: 'pebble', p: 0.05, clump: false },
    ],
  },
  massif: {
    accent: [186, 200, 220], accentAmt: 0.42, tone: [62, 70, 92], foam: [200, 220, 235],
    details: [
      { kind: 'scree', p: 0.1, clump: true },
      { kind: 'snow', p: 0.1, clump: true },
      { kind: 'pebble', p: 0.04, clump: false },
    ],
  },
  jungle: {
    accent: [84, 140, 46], accentAmt: 0.45, tone: [40, 58, 26], foam: [150, 220, 190],
    details: [
      { kind: 'leaf', p: 0.12, clump: true },
      { kind: 'fern', p: 0.1, clump: true },
      { kind: 'mushroom', p: 0.035, clump: true },
    ],
  },
  cendres: {
    accent: [116, 100, 96], accentAmt: 0.5, tone: [84, 50, 42], foam: [150, 160, 190],
    details: [
      { kind: 'ash', p: 0.1, clump: true },
      { kind: 'glowcrack', p: 0.06, clump: true },
      { kind: 'ember', p: 0.03, clump: true },
      { kind: 'scar', p: 0.05, clump: true },
    ],
  },
};

const DEFAULT: BiomeStyle = STYLES.prairie;

export function biomeStyle(id: string): BiomeStyle { return STYLES[id] ?? DEFAULT; }
