/**
 * Style visuel propre à chaque biome : grandes taches de couleur du sol et petits détails clairsemés.
 * Les couleurs de base (sol, roche, eau, arbre) restent celles de BIOMES.palette ; ici on ajoute ce
 * qui distingue un monde d'un autre (neige, cendre, sable, mousse...) et la liste des détails.
 */

export type RGB = [number, number, number];

/** Détails dessinables sur une tuile de sol (voir drawDetail dans terrain.ts). */
export type DetailKind =
  | 'tuft' | 'flower' | 'pebble' | 'crack' | 'glowcrack' | 'puddle' | 'reed' | 'moss' | 'scree'
  | 'snow' | 'leaf' | 'fern' | 'mushroom' | 'ash' | 'ember' | 'dust' | 'scar' | 'drytuft'
  | 'ripple' | 'mud' | 'strata' | 'litter' | 'scum' | 'shard';

/** Silhouette des arbres d'un biome. */
export type TreeShape = 'round' | 'conifer' | 'acacia' | 'canopy' | 'mangrove' | 'dead' | 'charred' | 'swamp' | 'fungus';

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
  /** brume d'ambiance cuite dans le sol : teinte et opacité (faible : le sol reste lisible) */
  haze: [number, number, number, number];
  /** forme des arbres */
  tree: TreeShape;
  details: DetailRule[];
}

const STYLES: Record<string, BiomeStyle> = {
  prairie: {
    accent: [96, 124, 52], accentAmt: 0.4, tone: [118, 98, 50], foam: [170, 215, 225], haze: [150, 190, 80, 0.07], tree: 'round',
    details: [
      { kind: 'tuft', p: 0.2, clump: true },
      { kind: 'flower', p: 0.05, clump: true },
      { kind: 'pebble', p: 0.04, clump: false },
    ],
  },
  marais: {
    accent: [60, 100, 70], accentAmt: 0.55, tone: [60, 86, 54], foam: [150, 205, 175], haze: [90, 150, 90, 0.12], tree: 'mangrove',
    details: [
      { kind: 'puddle', p: 0.05, clump: true },
      { kind: 'reed', p: 0.12, clump: true },
      { kind: 'moss', p: 0.1, clump: true },
      { kind: 'mud', p: 0.08, clump: true },
    ],
  },
  steppe: {
    accent: [176, 120, 76], accentAmt: 0.5, tone: [170, 100, 56], foam: [226, 205, 160], haze: [226, 140, 60, 0.11], tree: 'acacia',
    details: [
      { kind: 'ripple', p: 0.14, clump: true },
      { kind: 'crack', p: 0.09, clump: true },
      { kind: 'drytuft', p: 0.12, clump: true },
      { kind: 'dust', p: 0.07, clump: true },
      { kind: 'pebble', p: 0.05, clump: false },
    ],
  },
  massif: {
    accent: [196, 210, 232], accentAmt: 0.5, tone: [60, 74, 110], foam: [210, 228, 245], haze: [130, 170, 240, 0.1], tree: 'conifer',
    details: [
      { kind: 'strata', p: 0.1, clump: true },
      { kind: 'scree', p: 0.1, clump: true },
      { kind: 'snow', p: 0.1, clump: true },
      { kind: 'pebble', p: 0.04, clump: false },
    ],
  },
  jungle: {
    accent: [60, 160, 70], accentAmt: 0.55, tone: [24, 66, 44], foam: [140, 230, 200], haze: [40, 210, 130, 0.1], tree: 'canopy',
    details: [
      { kind: 'litter', p: 0.16, clump: true },
      { kind: 'leaf', p: 0.12, clump: true },
      { kind: 'fern', p: 0.1, clump: true },
      { kind: 'mushroom', p: 0.035, clump: true },
    ],
  },
  cendres: {
    accent: [124, 104, 104], accentAmt: 0.55, tone: [96, 46, 40], foam: [150, 160, 200], haze: [200, 50, 30, 0.1], tree: 'dead',
    details: [
      { kind: 'ash', p: 0.1, clump: true },
      { kind: 'glowcrack', p: 0.06, clump: true },
      { kind: 'ember', p: 0.03, clump: true },
      { kind: 'scar', p: 0.05, clump: true },
    ],
  },
  // volcan : basalte noir, cendres grises, fissures qui rougeoient, arbres calcinés
  volcan: {
    accent: [86, 78, 84], accentAmt: 0.55, tone: [120, 52, 32], foam: [255, 150, 60], haze: [220, 60, 20, 0.09], tree: 'charred',
    details: [
      { kind: 'ash', p: 0.12, clump: true },
      { kind: 'scar', p: 0.05, clump: true },
      { kind: 'glowcrack', p: 0.05, clump: true },
      { kind: 'ember', p: 0.02, clump: true },
      { kind: 'pebble', p: 0.03, clump: false },
    ],
  },
  // marais toxique : vase brun-vert, algues vives, roseaux, arbres morts et quelques palétuviers, brume jaunâtre
  toxique: {
    accent: [96, 104, 48], accentAmt: 0.55, tone: [84, 82, 40], foam: [176, 208, 110], haze: [128, 164, 58, 0.14], tree: 'swamp',
    details: [
      { kind: 'scum', p: 0.07, clump: true },
      { kind: 'reed', p: 0.13, clump: true },
      { kind: 'puddle', p: 0.04, clump: true },
      { kind: 'moss', p: 0.08, clump: true },
      { kind: 'mud', p: 0.07, clump: true },
    ],
  },
  // caverne de cristal : sol sombre violacé, éclats de cristal, cailloux noirs, quelques flaques, champignons géants
  cristal: {
    accent: [58, 54, 110], accentAmt: 0.5, tone: [44, 40, 78], foam: [150, 170, 255], haze: [70, 50, 140, 0.16], tree: 'fungus',
    details: [
      { kind: 'shard', p: 0.07, clump: true },
      { kind: 'pebble', p: 0.07, clump: true },
      { kind: 'crack', p: 0.05, clump: true },
      { kind: 'puddle', p: 0.03, clump: true },
    ],
  },
  // banquise : neige blanche, ombres bleutées, éclats de glace
  banquise: {
    accent: [247, 250, 253], accentAmt: 0.7, tone: [150, 178, 210], foam: [228, 242, 252], haze: [190, 220, 250, 0.07], tree: 'conifer',
    details: [
      { kind: 'snow', p: 0.14, clump: true },
      { kind: 'scree', p: 0.045, clump: true },
      { kind: 'pebble', p: 0.025, clump: false },
    ],
  },
};

const DEFAULT: BiomeStyle = STYLES.prairie;

export function biomeStyle(id: string): BiomeStyle { return STYLES[id] ?? DEFAULT; }
