/** Journal des nouveautés : une entrée par mise à jour publiée, la plus récente d'abord. */

export interface Nouveaute {
  /** Numéro croissant de la mise à jour. */
  version: number;
  titre: string;
  /** Date ISO (AAAA-MM-JJ). */
  date: string;
  points: string[];
}

export const NOUVEAUTES: Nouveaute[] = [
  {
    version: 13,
    titre: 'Moins de touchers',
    date: '2026-12-02',
    points: [
      'Le guide de défense gagne un bouton Fais-le : il pose les épines qui manquent sur la route de l’assaut, ou remplace tes organes détruits, après confirmation et au prix normal.',
      'Menu, Confort : Remplacer seul les organes détruits. Pendant le répit, le jeu les repose pour toi en gardant 120 de biomasse.',
      'Consigne d’une couveuse ou d’une matrice : un bouton l’applique à toutes les autres d’un coup.',
    ],
  },
  {
    version: 12,
    titre: 'Voies d’évolution, postures et météo',
    date: '2026-12-02',
    points: [
      'Six voies d’évolution, deux par stade : on en prend une, l’autre se ferme. Le panneau Évolution les groupe par paire et dit pourquoi une voie est fermée.',
      'Sept nouveaux gènes à l’essaimage, chacun avec sa règle en une phrase. L’écran d’essaimage montre aussi la planète suivante : biome, règle, colonie humaine et bastions.',
      'Deux nouvelles créatures : la cracheuse, qui crache de l’acide à distance, et le veilleur, qui traque les humains dangereux.',
      'Touche une couveuse ou une matrice, puis Consigne : choisis ce qui éclot et la posture (Chasse, Garde, Patrouille des lignes, Assaut). Une créature blessée rentre se soigner (anneau clair, même de loin), et l’alarme de la patrouille s’affiche sur la mini-carte.',
      'Des épisodes de météo frappent certains biomes : un badge en haut donne le temps restant. Ton héritage d’une planète à l’autre apparaît dans Domination et dans le bilan.',
    ],
  },
  {
    version: 11,
    titre: 'Un guide de défense et une interface plus claire',
    date: '2026-12-02',
    points: [
      'Après le tutoriel, le guide t’aide à te défendre : poser des épines du côté annoncé (bouton Sur la route), garder le début de ta ligne, rebrancher et remplacer après un assaut, relever ton revenu.',
      'Une minute avant chaque assaut, le préavis dit combien d’épines il manque, ou que ta défense tient.',
      'Les messages et la bannière ne couvrent plus la carte : un toucher passe à travers, sauf sur Voir.',
      'La barre d’objectifs se lit en entier, le bandeau d’outil dit Coût, Départ et Racines en clair, et l’étiquette En pause quitte le centre.',
      'Un nodule dont le secteur est vide explique pourquoi son revenu tombe à zéro.',
    ],
  },
  {
    version: 10,
    titre: 'Droit à l’erreur',
    date: '2026-12-02',
    points: [
      'Droit à l’erreur : annuler une pousse ou un organe récent, remboursé.',
      'Après Pousser, un bouton « Annuler la pousse » rend tout pendant 20 secondes.',
      'Retirer un organe posé depuis moins de 20 secondes rend 100 % de son coût ; sinon la barre indique la part rendue.',
      'La fiche d’un organe frais dit combien de secondes il reste pour l’annuler.',
    ],
  },
  {
    version: 9,
    titre: 'Un écran plus dégagé au téléphone',
    date: '2026-12-02',
    points: [
      'Le bandeau du haut est plus compact : l’état, le stock sur une ligne qui défile, puis les pastilles.',
      'La barre d’outils montre ses huit boutons d’un coup, sans défiler, avec des cibles de 44 pixels.',
      'Quand tu tiens un outil, seules les pastilles utiles restent, et le bandeau d’outil tient sur une ligne.',
      'La colonne de droite se réduit à Recentrer, Mes organes et Mini-carte ; les points de suspension donnent le zoom.',
      'Quand des organes sont serrés, retoucher au même endroit passe à l’organe voisin.',
    ],
  },
  {
    version: 8,
    titre: 'Une interface plus calme et plus lisible',
    date: '2026-12-02',
    points: [
      'Les messages sont plus calmes et un journal garde ce que tu as manqué.',
      'Le jeu ralentit ou s’arrête quand tu règles, poses ou inspectes quelque chose.',
      'Le tentacule et la pose des organes se font en deux temps, avec Annuler et Pousser.',
      'La fiche d’inspection est fixe : elle reste en place, avec Suivant, Régler, Codex et Retirer.',
      'Les organes sont plus visibles (socles de couleur, marqueurs de problème) et la liste « Mes organes » permet de les trouver et de les montrer.',
    ],
  },
  {
    version: 7,
    titre: 'Siège de la forteresse et bombarde',
    date: '2026-12-02',
    points: [
      'La bombarde, organe de siège du stade 3, lance de lourdes boules d’acide sur les bastions et la forteresse, de plus loin que leurs canons.',
      'La forteresse ouverte se défend en trois temps : le siège, une contre-attaque vers ton camp, puis un appel à l’aide.',
      'Les garnisons sont limitées : leur réserve d’hommes s’affiche sur la fiche des bastions et de la forteresse, et elle finit par s’épuiser.',
      'La conquête de la première planète est plus fiable.',
      'La poche de réserve et le surrégime sont visibles : poche dans le tiroir Digestion, bouton Surrégime avec sa jauge, alerte quand une poche est crevée.',
    ],
  },
];

export const NOUVEAUTES_KEY = 'voracine.nouveautesVue';

/** Numéro de la dernière mise à jour du journal. */
export function derniereVersion(): number { return NOUVEAUTES.length ? NOUVEAUTES[0].version : 0; }

/** Date lisible : 28 novembre 2026. */
export function dateFr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const d = Number(m[3]);
  return (d === 1 ? '1er' : String(d)) + ' ' + (mois[Number(m[2]) - 1] || m[2]) + ' ' + m[1];
}

/** Dernière version vue par le joueur (0 si jamais ou stockage indisponible). */
export function versionVue(): number {
  try { const v = Number(window.localStorage.getItem(NOUVEAUTES_KEY)); return Number.isFinite(v) ? v : 0; } catch { return 0; }
}

export function marquerVue(): void {
  try { window.localStorage.setItem(NOUVEAUTES_KEY, String(derniereVersion())); } catch { /* stockage indisponible */ }
}

export function nouveauAVoir(): boolean { return versionVue() < derniereVersion(); }
