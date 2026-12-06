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
    version: 62,
    titre: 'Styles visuels et escadrille',
    date: '2026-12-06',
    points: [
      'Confort, Style : Classique, Néon (monde bioluminescent, contours lumineux, tentacules qui brillent au rythme du flux) ou Encre (dessin à la plume sur papier crème, hachures, la nuit vire au sépia).',
      'Aérodrome : deux nouveaux volants. La Libellule irisée, la plus rapide du jeu, esquive près d’un tir sur deux et marque les humains (plus de dégâts pour la meute). Le Scarabée-bombardier lâche une bombe d’acide qui laisse une flaque rongeante, puis revient se recharger.',
      'L’Aérodrome garde jusqu’à 8 volants. Haut fait « Escadrille » : 3 frelons, 3 libellules et 2 scarabées en même temps.',
    ],
  },
  {
    version: 61,
    titre: 'Serpent céleste et Ruche flottante',
    date: '2026-12-06',
    points: [
      'Serpent céleste : la méga-bibitte ultime et la plus chère du jeu (85 000 biomasse, or, neurogel, ichor). Elle se couve au Cocon royal une fois que deux autres mégas différentes ont éclos. Immense serpent volant qui plonge à travers les bastions, chaque anneau frappe. Haut fait « Dragon des cieux ».',
      'Ruche flottante (stade 3) : une construction vivante qui s’élève sous un ballon de chair et que tu déplaces avec « Déplacer » sur sa fiche, jusqu’à 25 tuiles de la colonie. Elle lâche des dards sur les humains, repère ceux qui approchent et rallie les frelons. Attention à la DCA. Haut fait « Ciel peuplé ».',
    ],
  },
  {
    version: 60,
    titre: 'Pluie de météores',
    date: '2026-12-06',
    points: [
      'Événement rare dès le stade 2 : une pluie de météores est annoncée 20 s avant. L’ombre de chaque impact grossit au sol, puis le météore frappe en zone (organes, tentacules, humains, bastions) et laisse un cratère.',
      'Chaque impact laisse un fragment céleste pendant 3 minutes : relie-le d’un tentacule pour de l’ichor, du neurogel ou de l’or, avant que les escouades humaines ne le récupèrent. Haut fait « Chasseur d’étoiles ».',
      'Les personnages s’animent : les humains marchent, reculent au tir et tombent, roues et rotors tournent, les bibittes pédalent, battent des ailes et mordent, les mégas tanguent (selon la qualité graphique).',
      'Correction : les repères au bord de l’écran ne s’affichent plus pour une cible déjà visible sur grand écran.',
    ],
  },
  {
    version: 59,
    titre: 'Le cerveau tombe du ciel',
    date: '2026-12-06',
    points: [
      'Au début d’une nouvelle partie et à chaque nouvelle planète, le cerveau-mère tombe du ciel en météorite de chair enflammée : traînée de feu, impact, onde de choc, cratère, humains projetés, puis il se déploie. Un tap pour passer.',
      'Neige qui vole sur la banquise, braises dans les cendres, eau qui gicle près d’un lac. Version courte et calme en Effets réduits, et option « Cinématique d’arrivée » dans Confort.',
      'Correction : une partie rechargée et la même partie jouée d’une traite restent désormais parfaitement identiques, même juste après une coupe de tentacule.',
    ],
  },
  {
    version: 58,
    titre: 'Défi du jour',
    date: '2026-12-06',
    points: [
      'Accueil, Défi du jour : même graine pour tout le monde ce jour-là, difficulté Normal, et une règle du jour (Humains pressés, Terre riche, Nuit éternelle, Colonie fragile, Essaims, Sève vive ou Garde-manger).',
      'Fais le plus de points en 20 minutes : biomasse absorbée, humains tués, sites conquis et stade. Ton meilleur score du jour et les 7 derniers jours sont gardés, et un bouton copie ton résultat pour le partager.',
      'Le défi a sa propre sauvegarde : ta partie principale n’est jamais écrasée. La simulation tourne aussi environ un tiers plus vite en fin de partie, sans rien changer à son déroulement.',
    ],
  },
  {
    version: 57,
    titre: 'Pont aérien et cosmétiques',
    date: '2026-12-05',
    points: [
      'Pont aérien (stade 2) : greffé au bord de l’eau ou d’une crevasse, il gonfle un ballon de chair qui tend une liane jusqu’à l’autre rive, 12 cases au plus. La liane transporte comme un tentacule mais reste fragile : soldats et drones peuvent la couper.',
      'Menu, Forme du cerveau : Corail, Oursin, Méduse ou Nébuleuse. Motif des tentacules : Annelé, Épineux, Veines dorées ou Bioluminescent. Chacun se débloque par un haut fait, le Classique reste toujours là.',
      'Les motifs de tentacules se voient de près en qualité Haute.',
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
