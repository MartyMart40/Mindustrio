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
  {
    version: 56,
    titre: 'Mode photo',
    date: '2026-12-05',
    points: [
      'Menu, Mode photo : le jeu se met en pause, l’interface disparaît, la caméra va plus loin et plus près. Six filtres : Naturel, Bioluminescent, Sépia, Noir et blanc, Rêve, Infrarouge.',
      'Réglages du mode photo : cacher les humains ou les bibittes, vignette, cadre avec planète, stade et date, heure forcée (jour, crépuscule, nuit). Le bouton Photo enregistre l’image.',
      'Les conseils et hauts faits n’écrasent plus le message que tu es en train de lire : ils attendent leur tour, et ceux qui arrivent pendant une bannière ne se perdent plus.',
    ],
  },
  {
    version: 55,
    titre: 'Voix des bibittes, harpons humains',
    date: '2026-12-05',
    points: [
      'Tes bibittes ont une voix : bourdonnement des volants et grouillement des rampants selon ce qui est à l’écran, ronronnement et rugissement des méga-bibittes, cris d’éclosion et stridulations. Ça suit le curseur Ambiance.',
      'Si tu alignes des méga-bibittes, les humains envoient des Chasseurs de colosses : leur harpon fait cinq fois plus mal aux mégas et les ralentit de moitié pendant 4 secondes.',
      'Leurs bastions et la forteresse se dotent aussi d’une Baliste lourde, lente mais longue portée, qui ne vise que tes mégas. Sans méga, rien ne change.',
    ],
  },
  {
    version: 54,
    titre: 'Arbre-monde et convois',
    date: '2026-12-05',
    points: [
      'Arbre-monde (stade 4, une seule par planète) : la merveille la plus chère du jeu, 45000 biomasse et beaucoup de toutes les matières, 2 minutes et demie de chantier. Les humains lancent aussitôt un assaut pour l’abattre.',
      'Debout, il soigne organes et tentacules sur 20 cases, réduit l’entretien, lâche des volées de spores ailées et accélère les sièges. Abattu, il laisse une ruine et un choc de deux minutes.',
      'Convois de ravitaillement : entre deux assauts, des camions blindés escortés traversent la carte sur un trajet annoncé. Pille-les pour leur or, chitine et méthane ; s’ils arrivent, le bastion visé est renforcé. Haut fait « Pillard ».',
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
