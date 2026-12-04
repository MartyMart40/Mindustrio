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
    version: 17,
    titre: 'Adaptations et pulsions',
    date: '2026-12-04',
    points: [
      'Tous les 4 assauts repoussés, ton essaim s’adapte : choisis une adaptation parmi deux, valable toute la planète. L’autre est perdue, et les humains grossissent un peu leurs assauts.',
      'Le cerveau a des pulsions : un objectif chronométré de temps en temps (tuer, absorber, capturer). Réussi, il paie en matières rares, et une série de réussites paie plus. Raté, rien ne se passe.',
      'Douze nouveaux paliers pour le milieu et la fin de partie. Le panneau Domination montre les trois paliers les plus proches.',
      'Le bilan de planète te donne un titre selon ta façon de jouer, et trois nouvelles médailles : Ascète, Sans relâche, Collectionneur.',
    ],
  },
  {
    version: 16,
    titre: 'Le réseau au doigt',
    date: '2026-12-03',
    points: [
      'Outil Tentacule : le bouton Gisement propose un tracé vers le gisement libre le plus proche de ce que tu regardes. Autre passe au suivant, Pousser confirme, au prix normal.',
      'Sans outil, touche un gisement ou un coin de sol : la fiche gagne Pousser ici, qui prépare le tracé depuis ton réseau.',
      'Une pastille Soucis compte tes organes coupés, à sec ou blessés. Un toucher mène au suivant.',
    ],
  },
  {
    version: 15,
    titre: 'Ralenti de pose au doigt',
    date: '2026-12-03',
    points: [
      'Un bouton Lent apparaît dans le bandeau de l’outil : un toucher coupe ou remet le ralenti de pose, sans passer par le Menu.',
      'Menu, Confort, Pendant la pose : nouveau choix Doux. Il divise ta vitesse par quatre au lieu de la plafonner : x4 devient x1, x1 devient x0,25.',
      'Le bandeau affiche la vitesse réelle, par exemple temps x0,25, pour comprendre pourquoi x4 n’accélère pas pendant la pose.',
    ],
  },
  {
    version: 14,
    titre: 'Plans à coller',
    date: '2026-12-03',
    points: [
      'Touche un organe, puis Copier le groupe : tous les organes voisins sont gardés en plan, avec leurs réglages et leurs consignes.',
      'Touche ensuite un endroit du tapis : le plan s’affiche avec son coût, Poser colle tout d’un coup, au prix normal. Le plan reste en main pour le coller encore.',
      'Trois plans sont gardés d’une partie à l’autre : touche une tuile libre, puis Coller ou Autre plan.',
      'Sur la fiche d’un organe, Le même reprend son outil en un toucher.',
    ],
  },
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
