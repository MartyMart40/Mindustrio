/**
 * Source unique des raccourcis clavier du jeu : le gestionnaire (app.ts), l’aide du Menu, le codex et les infobulles
 * des boutons lisent cette table. Un test (raccourcis.test.ts) vérifie qu’aucune touche gérée n’échappe à l’aide.
 *
 * Les touches sont écrites comme le gestionnaire les lit : lettre en minuscule, ou nom de touche (`Home`, `ArrowUp`).
 * Les chiffres se lisent par `e.code` (Digit1, Numpad1…) pour fonctionner sur tous les claviers.
 */
import type { PanelId } from './hud';

/** Touches des outils, dans l'ordre de la barre : tentacule, organes. */
export const TOOL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

/** Touche de bascule de chaque panneau (la lettre telle que lue par le gestionnaire). */
export const TOUCHES_PANNEAUX: Readonly<Record<string, PanelId>> = {
  e: 'evolution', m: 'menu', j: 'journal', o: 'organes', p: 'production', g: 'domination', h: 'codex', '?': 'codex',
};

/** Touches de déplacement de la vue, les seules retenues dans l’ensemble des touches tenues. */
export const TOUCHES_VUE: readonly string[] = ['z', 'w', 'q', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** Actions au clavier qui ne sont ni un panneau ni un outil numéroté. */
export type ActionTouche = 'pause' | 'quitter' | 'confirmer' | 'annuler' | 'ralliement' | 'retirer' | 'recentrer' | 'replier' | 'pleinEcran' | 'curseur';

/** Touche (telle que lue par le gestionnaire) vers action simple. */
export const TOUCHES_ACTIONS: Readonly<Record<string, ActionTouche>> = {
  ' ': 'pause', Escape: 'quitter', Enter: 'confirmer', v: 'ralliement', r: 'retirer', c: 'recentrer', Home: 'recentrer', i: 'replier', f: 'pleinEcran', k: 'curseur',
};

export interface Raccourci {
  id: string;
  /** touches lues par le gestionnaire (vide : geste de souris ou de doigt) */
  touches: readonly string[];
  /** libellé affiché dans l’aide */
  affiche: string;
  /** ce que fait le raccourci */
  aide: string;
}

export const RACCOURCIS: readonly Raccourci[] = [
  { id: 'vue', touches: TOUCHES_VUE, affiche: 'ZQSD, WASD, flèches', aide: 'déplacer la vue (Maj : deux fois plus vite)' },
  { id: 'glisser', touches: [], affiche: 'Clic droit ou molette enfoncée', aide: 'glisser la vue' },
  { id: 'zoom', touches: [], affiche: 'Molette', aide: 'zoom sur le curseur' },
  { id: 'outils', touches: TOOL_KEYS, affiche: '1 à 9, 0', aide: 'choisir un outil' },
  { id: 'retirer', touches: ['r'], affiche: 'R', aide: 'outil Retirer' },
  { id: 'ralliement', touches: ['v'], affiche: 'V', aide: 'outil Ralliement (drapeau pour tes attaquants)' },
  { id: 'serie', touches: [], affiche: 'Maj + glisser', aide: 'poser un organe en série (parois, épines)' },
  { id: 'rangerOutil', touches: [], affiche: 'Clic droit', aide: 'ranger l’outil (sans glisser), ou glisser la vue' },
  { id: 'domination', touches: ['g'], affiche: 'G', aide: 'panneau Domination (D déplace déjà la vue)' },
  { id: 'quitter', touches: ['Escape'], affiche: 'Échap', aide: 'ferme la fenêtre du dessus, puis la sélection, puis l’outil en main' },
  { id: 'pause', touches: [' '], affiche: 'Espace', aide: 'pause (dans une fenêtre, active le bouton choisi)' },
  { id: 'evolution', touches: ['e'], affiche: 'E', aide: 'panneau Évolution' },
  { id: 'production', touches: ['p'], affiche: 'P', aide: 'panneau Production' },
  { id: 'codex', touches: ['h', '?'], affiche: 'H ou ?', aide: 'codex (aide)' },
  { id: 'recentrer', touches: ['c', 'Home'], affiche: 'C ou Origine', aide: 'recentrer sur le cerveau' },
  { id: 'menu', touches: ['m'], affiche: 'M', aide: 'menu' },
  { id: 'journal', touches: ['j'], affiche: 'J', aide: 'journal des messages' },
  { id: 'replier', touches: ['i'], affiche: 'I', aide: 'replier ou déplier l’interface (flèche à gauche), seule la barre de construction reste' },
  { id: 'organes', touches: ['o'], affiche: 'O', aide: 'liste de tes organes (Voir, Montrer)' },
  { id: 'curseur', touches: ['k'], affiche: 'K', aide: 'curseur au clavier : flèches ou ZQSD visent une tuile (Maj : 5 tuiles), Entrée agit, K ou Échap le range' },
  { id: 'pleinEcran', touches: ['f'], affiche: 'F', aide: 'plein écran' },
  { id: 'annuler', touches: ['ctrl+z'], affiche: 'Ctrl + Z', aide: 'annuler la dernière pose ou le dernier retrait (comme le bouton Annuler)' },
  { id: 'confirmer', touches: ['Enter'], affiche: 'Entrée', aide: 'confirmer la proposition en cours (Poser, Pousser, Retirer)' },
  { id: 'doigt', touches: [], affiche: 'Au doigt', aide: 'glisser pour déplacer, pincer pour zoomer, toucher pour agir, appui prolongé pour l’infobulle' },
];

/** Les lignes de l’aide, au format des fiches (libellé, texte). */
export function lignesAide(): [string, string][] {
  return RACCOURCIS.map((r): [string, string] => [r.affiche, r.aide]);
}

/** Libellé de la touche d’un raccourci, pour une infobulle : « Menu (M) ». */
export function avecTouche(texte: string, lettre: string): string {
  return texte + ' (' + lettre.toUpperCase() + ')';
}

/** Déplacement d’une touche de vue, en tuiles (haut = y négatif), pour le curseur au clavier ; null pour toute autre touche. */
export function directionCurseur(touche: string, maj = false): { dx: number; dy: number } | null {
  const pas = maj ? 5 : 1;
  switch (touche) {
    case 'z': case 'w': case 'ArrowUp': return { dx: 0, dy: -pas };
    case 's': case 'ArrowDown': return { dx: 0, dy: pas };
    case 'q': case 'a': case 'ArrowLeft': return { dx: -pas, dy: 0 };
    case 'd': case 'ArrowRight': return { dx: pas, dy: 0 };
    default: return null;
  }
}
