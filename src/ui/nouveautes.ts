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
    version: 30,
    titre: 'Ciel changeant',
    date: '2026-12-05',
    points: [
      'La météo se voit sur la carte : voile ocre et traînées de la tempête de poussière, flocons de la pluie de cendres, pluie fine de la crue. Un léger voile l’annonce.',
      'Jour et nuit : une teinte qui change doucement toutes les 8 minutes de jeu, et la nuit le cerveau luit. Menu, Confort : Jour et nuit, Oui ou Non.',
      'Le guide repère l’or ou le fer qui arrive au compte-gouttes et propose un autre gisement ; s’il arrive assez vite, il propose le Surrégime, sans jamais toucher à la biomasse du stade suivant.',
    ],
  },
  {
    version: 29,
    titre: 'Grands moments et hauts faits',
    date: '2026-12-05',
    points: [
      'Vingt hauts faits à débloquer, gardés d’une partie à l’autre : Menu, puis Hauts faits.',
      'Les grands moments se voient : onde de choc au passage de stade, liseré rouge du côté d’où vient l’assaut, éclat quand un gisement est relié, grosse explosion quand un bastion tombe.',
      'L’Offrande ne coûte plus que de la biomasse (900). Le guide la propose quand ta biomasse déborde, en gardant toujours de quoi passer le stade suivant.',
    ],
  },
  {
    version: 28,
    titre: 'Sons et images à ton goût',
    date: '2026-12-05',
    points: [
      'Menu, Confort : choisis la qualité graphique (Auto, Haute, Moyenne, Basse) et les effets (Complets ou Réduits, sans brume ni animations décoratives). Le changement est immédiat.',
      'Chaque monde a sa musique (gamme, tempo, timbres) et son ambiance de fond : vent des herbes, clapotis du marais, sable de la steppe, insectes de la jungle. Un curseur Ambiance rejoint Bruitages et Musique.',
      'Zoom à un doigt : en vue libre, touche deux fois et glisse (vers le bas pour rapprocher). Le stade Ganglion demande 700 d’or au lieu de 900.',
    ],
  },
  {
    version: 27,
    titre: 'Biomasse au travail',
    date: '2026-12-05',
    points: [
      'Quand ta biomasse dort au stock et que le stade suivant attend autre chose, le guide te dit quoi en faire : des glandes de plus pour la chitine, des digesteurs pour le minerai en attente, ou un gisement d’or ou de fer à relier.',
      'Glandes et digesteurs : le bouton Fais-le les pose près du cerveau en un toucher, après confirmation. Pour l’or et le fer, le bouton Gisement trouve le plus proche.',
    ],
  },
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
