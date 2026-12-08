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
    version: 96,
    titre: 'Production et Évolution plus claires',
    date: '2026-12-08',
    points: [
      'Production : une phrase en tête dit quelle matière baisse, pourquoi et qui la consomme, avec un bouton vers l’organe en cause. Soldes réels par seconde, matières à sec en premier.',
      'Évolution : un bandeau « Maintenant » montre ce qui est achetable et les choix de Voie ouverts, et une Voie se confirme en deux temps, car l’autre se ferme.',
      'Téléphone : l’interface prend moins de place en portrait, les noctules gardent leur silhouette de chauve-souris en vue éloignée, et la zone du Brouilleur se voit la nuit.',
    ],
  },
  {
    version: 95,
    titre: 'Garder ma progression',
    date: '2026-12-08',
    points: [
      'Menu, « Garder ma progression » : copie toute ta progression (partie, carrière, hauts faits, réglages) en un texte, puis colle-le sur un autre appareil ou navigateur. Un texte abîmé est refusé sans rien toucher.',
      'À l’arrivée sur une planète, la règle du biome, la colonie humaine et l’héritage réveillé sont annoncés, et le guide des objectifs s’affiche jusqu’au premier objectif réussi.',
      'Moins de bruit : messages semblables regroupés, au plus 3 à la fois, pastilles de gauche regroupées et badge du Journal limité aux entrées importantes.',
    ],
  },
  {
    version: 94,
    titre: 'Guide du milieu de partie',
    date: '2026-12-08',
    points: [
      'Le guide des objectifs t’accompagne jusqu’au stade Ganglion, les conseils ne clignotent plus de l’un à l’autre, et un conseil qui demande un organe dit s’il te manque du fer pour le poser.',
      'Les cartes de stade signalent que les Voies sont un choix exclusif, avec un bouton qui y mène.',
      'Mise en page stable : les boutons Voir et Fais-le ne bougent plus quand une pastille apparaît, le tiroir d’organes laisse voir le cerveau, et le paysage sur téléphone et tablette est corrigé.',
    ],
  },
  {
    version: 93,
    titre: 'Daltonisme et tutoriel',
    date: '2026-12-08',
    points: [
      'Chaque matière a sa forme (rond, carré, losange…), les barres de vie ont des repères à la moitié et au quart, et le journal un signe par niveau : plus besoin de distinguer les couleurs. Le mode Daltonisme est plus lisible en protanopie.',
      'Tutoriel plus clair : à la souris, un clic pose directement, le « sol rose » devient le tapis vivant, et la Pulsion est expliquée à sa première apparition.',
    ],
  },
  {
    version: 92,
    titre: 'Préavis du Mécha',
    date: '2026-12-08',
    points: [
      'Trois assauts avant le premier Mécha-goliath d’une planète, un avertissement te dit de viser le stade 4 et de garder des créatures en réserve.',
      'Le Perchoir pond enfin une noctule toutes les 16 s, comme annoncé, et le Codex suit les vraies valeurs des nouveautés de nuit.',
      'Les sauvegardes abîmées ou anciennes ne font plus planter la partie, les boutons tactiles sont plus grands et les sons en rafale ne s’empilent plus.',
    ],
  },
  {
    version: 91,
    titre: 'Bulles de découverte',
    date: '2026-12-08',
    points: [
      'La première fois que tu croises une nouveauté (Brouilleur, fusée, éclipse, noctules, lance-flammes, nuage toxique, cristaux, Fanal), une courte bulle l’explique, avec un bouton vers sa fiche du Codex. Une seule fois par nouveauté, jamais pendant le tutoriel.',
      'Menu, section Confort : « Revoir les conseils » les fait réapparaître. Au clavier, un seul Échap ferme le Menu, et Espace active le bouton choisi dans une fenêtre.',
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
