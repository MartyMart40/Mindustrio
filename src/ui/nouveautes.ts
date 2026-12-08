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
    version: 99,
    titre: 'Réglages et hauts faits',
    date: '2026-12-08',
    points: [
      'Réglages : chaque bouton annonce son état aux lecteurs d’écran, le contraste élevé suit celui du système au premier lancement, et le bouton plein écran dit quand il le quittera.',
      'Hauts faits : seuils liés aux vraies valeurs du jeu, et barres de progression pour Gros appétit, Usine vivante, Toile immense, Corps complet et Grouillement.',
      'Téléphone : la barre du haut ne saute plus quand une météo s’annonce, l’étiquette d’assaut se lit sur sol sombre, et un appui long nomme les boutons de vue.',
    ],
  },
  {
    version: 98,
    titre: 'Recherche dans le Codex',
    date: '2026-12-08',
    points: [
      'Codex : un champ « Chercher une fiche » trouve une fiche par son nom, sans se soucier des accents, et un bouton Retour ramène où tu étais après un saut vers une fiche.',
      'Après une défaite, un conseil t’oriente (nodules en cas de famine, sinon Défense). Le compteur du défi rappelle la règle du jour, et le bac à sable n’affiche plus les objectifs ni le tutoriel.',
      'Nombres écrits à la française partout (« 1,5 s », « 2 500 »), sans valeur aberrante à l’écran.',
    ],
  },
  {
    version: 97,
    titre: 'Clavier et biomasse exacte',
    date: '2026-12-08',
    points: [
      'La biomasse de la barre du haut compte ce que prennent les glandes : elle passe en rouge quand ta réserve baisse, et son infobulle détaille revenu, métabolisme, glandes et constructions.',
      'Clavier : aucune touche n’agit plus derrière une fenêtre ouverte (Menu, Codex, carte de la galaxie, Nouveautés), Échap ferme toujours la fenêtre du dessus, et l’aide liste tous les raccourcis, dont F, ?, Ctrl+Z et Maj.',
    ],
  },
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
