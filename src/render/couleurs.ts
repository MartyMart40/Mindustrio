/**
 * Choix des couleurs clés selon la préférence Confort « Couleurs » : fonction pure (préférence vers
 * palette), sans accès au DOM. Le mode Normales ne remplace rien : le rendu garde les couleurs du contenu.
 *
 * Daltonisme (rouge-vert) : les amis (créatures) passent en bleus, les ennemis (humains) en orange et
 * jaune, les matières en teintes de la palette Okabe-Ito, les barres de vie en bleu, jaune, vermillon.
 * Contraste élevé : couleurs éclaircies, contours blancs sur les ennemis, les paquets et le cerveau.
 */

import { ennemiRefStyle, ennemisStyle } from './style';
import type { Style } from './style';

export type ModeCouleurs = 'normales' | 'daltonisme' | 'contraste';

export const MODES_COULEURS: ModeCouleurs[] = ['normales', 'daltonisme', 'contraste'];

export interface PaletteCouleurs {
  mode: ModeCouleurs;
  /** couleurs de matière remplacées (clé : id de matière) ; vide en Normales */
  matieres: Record<string, string>;
  /** couleurs d'ami (créature) remplacées */
  amis: Record<string, string>;
  /** couleurs d'ennemi (humain) remplacées */
  ennemis: Record<string, string>;
  /** barres de vie : bon, moyen, bas, barre d'un ennemi */
  barre: { bon: string; moyen: string; bas: string; ennemi: string };
  /** traits de tir : ennemi, ami */
  tir: { ennemi: string; ami: string };
  /** couleur ami / ennemi de référence */
  ami: string;
  ennemi: string;
  /** contour des paquets de matière sur les tentacules et son épaisseur (tuiles) */
  contourPaquet: string;
  largeurPaquet: number;
  /** anneau clair autour des ennemis (null : aucun) et son épaisseur */
  contourEnnemi: string | null;
  largeurEnnemi: number;
  /** anneau clair autour du cerveau (null : aucun) */
  contourCerveau: string | null;
}

/** Matières en teintes sûres, distinctes aussi par la clarté. */
const MATIERES_DALTONIEN: Record<string, string> = {
  biomasse: '#34d1a0', minerai_fer: '#d55e00', minerai_or: '#e69f00', fer: '#d8dee6', or: '#f0e442',
  methane: '#56b4e9', ichor: '#cc79a7', chitine: '#f2d7b0', neurogel: '#3a8dde', adn: '#fbb040',
};
/** Amis : bleus, du plus sombre (colosse) au plus clair (cracheuse). */
const AMIS_DALTONIEN: Record<string, string> = {
  rampant: '#56b4e9', broyeur: '#2a6fd0', colosse: '#1a4aa0', cracheuse: '#8ad0f5', veilleur: '#7ab8ff',
  libellule: '#9ad4f0', guepe: '#b6dcff', fouisseuse: '#4f8fd8', bombe: '#8fc8ff', moucheron: '#9ad0ff', leviathan: '#12408f', behemoth: '#1d4f9e', reine: '#2c6fd0', frelon: '#4a9ae0', portenuee: '#0f3a80', meduseceleste: '#8fd8f5', noctule: '#7fb0ee', serpent: '#0a2f70', tempete: '#0c3478', nueemere: '#0a5a86', kraken: '#0e4a86', spore: '#b6dcff', irisee: '#a8d8ff', scarabee: '#2a78d8',
  // organes à bibittes ou à ouvrières : sans entrée, la méduse restait violette et les ouvrières jaunes (la couleur des ennemis)
  meduse: '#6fc3ee', perchoir: '#8fbcf0', fanal: '#9fd8ee', ouvrieres: '#a9d8ff', pont: '#8fd0ff', ruchevol: '#9ad0f5', vessie: '#8fd8f0', arche: '#a9d4ff',
};
/** Ennemis : orange et jaune, du plus sombre (titan) au plus clair (éclaireur). */
const ENNEMIS_DALTONIEN: Record<string, string> = {
  titan: '#c46a00', soldat: '#f0a020', incinerateur: '#ffcf40', drone: '#ffd980', marcheur: '#d98200',
  eclaireur: '#ffe9a0', sapeur: '#f5c000', artilleur: '#e08a30', barge: '#f0cf90', lancefilets: '#ffc46b', renifleur: '#fff0c0', chasseur: '#e89a30', lanceflammes: '#ffb020', brouilleur: '#ffd966',
  mecha: '#b85a00', croiseur: '#c47a10', zeppelin: '#d89a28', rouleau: '#c8860a', moissonneuse: '#d06a14', phare: '#d8b030', pompe: '#a8b040', regie: '#d8b868', portique: '#e0a840', excavatrice: '#d8a020', gyrodyne: '#c89a28', camion: '#e0b040',
};

const NORMALES: PaletteCouleurs = {
  mode: 'normales', matieres: {}, amis: {}, ennemis: {},
  barre: { bon: '#8fd14f', moyen: '#f0b64a', bas: '#ff6b4a', ennemi: '#5fb0ff' },
  tir: { ennemi: '#ffe2a8', ami: '#ff8fc0' },
  ami: '#c77dff', ennemi: '#5fb0ff',
  contourPaquet: 'rgba(10,5,10,0.85)', largeurPaquet: 0.045,
  contourEnnemi: null, largeurEnnemi: 0, contourCerveau: null,
};

/** Éclaircit une couleur #rrggbb vers le blanc (k entre 0 et 1). */
export function eclaircir(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number): string => Math.max(0, Math.min(255, Math.round(v + (255 - v) * k))).toString(16).padStart(2, '0');
  return '#' + c((n >> 16) & 255) + c((n >> 8) & 255) + c(n & 255);
}

/** Valeur de préférence valide, sinon Normales. */
export function normMode(v: string | null | undefined): ModeCouleurs {
  return v === 'daltonisme' || v === 'contraste' ? v : 'normales';
}

export interface BaseCouleurs { matieres?: Record<string, string>; amis?: Record<string, string>; ennemis?: Record<string, string> }

/**
 * Palette d'un mode. `base` donne les couleurs du contenu (matières, humains) que le contraste
 * élevé éclaircit ; sans lui, le contraste élevé ne touche que contours et barres.
 */
export function paletteCouleurs(mode: ModeCouleurs, base?: BaseCouleurs, style: Style = 'classique'): PaletteCouleurs {
  if (mode === 'daltonisme') {
    return {
      mode, matieres: { ...MATIERES_DALTONIEN }, amis: { ...AMIS_DALTONIEN }, ennemis: { ...ENNEMIS_DALTONIEN },
      barre: { bon: '#56b4e9', moyen: '#f0e442', bas: '#e8407c', ennemi: '#f0a020' },
      tir: { ennemi: '#ffcf40', ami: '#7fd0ff' },
      ami: '#3a9ae0', ennemi: '#f0a020',
      contourPaquet: 'rgba(10,5,10,0.85)', largeurPaquet: 0.045,
      contourEnnemi: null, largeurEnnemi: 0, contourCerveau: null,
    };
  }
  if (mode === 'contraste') {
    const clair = (src: Record<string, string> | undefined, k: number): Record<string, string> => {
      const out: Record<string, string> = {};
      if (src) for (const id of Object.keys(src)) out[id] = eclaircir(src[id], k);
      return out;
    };
    return {
      mode, matieres: clair(base?.matieres, 0.3), amis: {}, ennemis: clair(base?.ennemis, 0.28),
      barre: { bon: '#b4ff6a', moyen: '#ffe066', bas: '#ff5a3a', ennemi: '#9fd0ff' },
      tir: { ennemi: '#fff2c4', ami: '#ffb0d8' },
      ami: '#e0b0ff', ennemi: '#9fd0ff',
      contourPaquet: 'rgba(255,255,255,0.95)', largeurPaquet: 0.075,
      contourEnnemi: '#ffffff', largeurEnnemi: 0.1, contourCerveau: '#ffffff',
    };
  }
  // Normales : le style peut imposer les couleurs des humains (Néon : cyan et rouge électrique)
  const en = ennemisStyle(style, mode, base?.ennemis);
  if (Object.keys(en).length > 0) {
    const ref = ennemiRefStyle(style, mode) ?? NORMALES.ennemi;
    return { ...NORMALES, ennemis: en, ennemi: ref, barre: { ...NORMALES.barre, ennemi: ref }, tir: { ...NORMALES.tir, ennemi: style === 'neon' ? '#9ff6ff' : NORMALES.tir.ennemi } };
  }
  return NORMALES;
}

/** Goutte de venin des créatures (Crocs venimeux) : verte en Normales, jaune en daltonisme, blanche en contraste élevé. */
export function couleurVenin(p: PaletteCouleurs): string { return p.mode === 'daltonisme' ? '#f0e442' : p.mode === 'contraste' ? '#ffffff' : '#8cff4a'; }

/** Couleur d'un élément : remplacement du mode, sinon couleur du contenu. */
export function couleurMatiere(p: PaletteCouleurs, id: string, base: string): string { return p.matieres[id] ?? base; }
export function couleurAmi(p: PaletteCouleurs, id: string, base: string): string { return p.amis[id] ?? base; }
export function couleurEnnemi(p: PaletteCouleurs, id: string, base: string): string { return p.ennemis[id] ?? base; }

/** Luminance relative (WCAG) d'une couleur #rrggbb. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}

/** Axe bleu-jaune (bleu moins la moyenne de rouge et vert), que le daltonisme rouge-vert ne gêne pas : positif bleuté, négatif jaunâtre. */
export function axeBleuJaune(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (n & 255) - (((n >> 16) & 255) + ((n >> 8) & 255)) / 2;
}
