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
    version: 26,
    titre: 'Pouce plus libre',
    date: '2026-12-05',
    points: [
      'La barre rapide ne cache plus rien : elle monte au-dessus du bandeau d’outil (Annuler, Changer, la croix) et s’efface devant le tiroir des organes, la liste d’objectifs dépliée et la carte d’accueil.',
      'Après un assaut, la vitesse que tu avais choisie revient toute seule au lieu de rester à x1. Deux touchers de moins à chaque assaut.',
      'Le bouton Gisement propose d’abord le genre de gisement que l’objectif demande (le fer, puis l’or...). Le rappel d’assaut ne fige plus un compte à rebours périmé, et le message de pose directe tient en deux lignes.',
    ],
  },
  {
    version: 25,
    titre: 'Six mondes, six ambiances',
    date: '2026-12-05',
    points: [
      'Chaque planète a maintenant son propre visage : sol plus teinté, brume d’ambiance, eau et roche de couleurs distinctes, motifs de sol propres (dunes de la steppe, vase du marais, strates du massif, litière de la jungle).',
      'Les arbres changent de silhouette selon le monde : feuillus, palétuviers, acacias, sapins, grands houppiers, arbres morts.',
      'La minicarte et le panneau de la planète prennent les couleurs du biome. Les organes, tentacules, ennemis et minerais restent aussi contrastés.',
    ],
  },
  {
    version: 24,
    titre: 'Moins de gestes',
    date: '2026-12-04',
    points: [
      'Gisement hors du tapis : la barre propose d’abord un spawner de tapis au bord du tapis, un toucher pour le poser. Pousser garde le tentacule classique. Rien n’est posé sans ton accord.',
      'Retirer un organe est direct : le bouton Retirer de sa fiche (appui long sur l’organe) ou l’outil Retirer le retire aussitôt. Annuler le retrait le remet pendant 5 secondes, au coût normal.',
      'Menu, Confort : tu peux couper la proposition de spawner.',
    ],
  },
  {
    version: 23,
    titre: 'Spawner de tapis',
    date: '2026-12-04',
    points: [
      'Nouvel organe, le spawner de tapis (catégorie Récolte, stade 2) : posé sur le tapis vivant, il étale le sien sur 4 tuiles autour de lui. La zone constructible grandit sans pousser de tentacule.',
      'Un spawner peut en nourrir un autre, plus loin. Coupé du tapis, il s’éteint et son tapis recule.',
      'Les tentacules qui se touchent forment un réseau maillé : les paquets prennent toujours la route la plus courte vers le cerveau, et couper un maillon ne coupe plus ce qu’une autre branche relie.',
    ],
  },
  {
    version: 22,
    titre: 'Accueil et fin de partie',
    date: '2026-12-04',
    points: [
      'L’accueil résume ta partie sauvegardée (planète, stade, durée, graine) et son bouton Continuer est large. Nouvelle partie accepte une graine facultative.',
      'Nouveautés, Confort et Aide sont à un toucher depuis l’accueil, et fermer l’un d’eux te ramène à l’accueil.',
      'Après une défaite, l’écran dit ce qui a tué le cerveau et la dernière vague. Réessayer relance la même graine, Nouvelle partie rouvre l’accueil.',
      'Un petit Sauvegardé s’affiche brièvement à chaque sauvegarde, et la partie est aussi gardée quand tu quittes l’onglet. L’appli s’installe mieux sur le téléphone.',
    ],
  },
  {
    version: 21,
    titre: 'Aide au doigt',
    date: '2026-12-04',
    points: [
      'Le codex, section Gestes au téléphone, décrit maintenant tous les gestes : pose directe, glisser, barre rapide, peinture en série, plans, Fais-le, Soucis, Gisement.',
      'L’encart de départ parle de la pose directe et du glisser depuis le réseau.',
      'Deux astuces courtes apparaissent une seule fois : la première pose, puis la première épine ou paroi.',
      'Pose directe, Annuler, peinture en série, Fais-le et collage de plan ont chacun leur son bref et leur vibration.',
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
