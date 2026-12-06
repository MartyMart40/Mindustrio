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
    version: 75,
    titre: 'Drapeau de ralliement',
    date: '2026-12-06',
    points: [
      'Nouvel outil Ralliement (touche V) : plante un drapeau sur la carte, tes créatures en posture Chasse et Assaut s’y rassemblent et attaquent tout ce qui est à moins de 8 tuiles, volantes et mégas compris. Garde et Patrouille des lignes gardent leur rôle, et les blessées se replient toujours. Retouche le drapeau ou « Lever » pour le retirer.',
      'Bruitages rééquilibrés : volumes harmonisés par famille, graves inutiles coupés, plus de saturation quand beaucoup de sons jouent ensemble, et un même son ne se superpose plus à l’infini.',
    ],
  },
  {
    version: 74,
    titre: 'Retouches téléphone',
    date: '2026-12-06',
    points: [
      'Carte galactique sur téléphone : les boutons de zoom passent en rangée sous le titre et ne cachent plus les planètes.',
      'Les annonces de boss ne recouvrent plus la barre d’outils rapide, et l’encart « Pour commencer » ne touche plus l’objectif en paysage.',
      'Textes du jeu harmonisés avec de vraies apostrophes typographiques.',
    ],
  },
  {
    version: 73,
    titre: 'Bibittes plus vivantes',
    date: '2026-12-06',
    points: [
      'Les bibittes rapides s’étirent dans le sens de leur course et s’écrasent un instant quand elles mordent (qualité Moyenne et Haute).',
      'L’herbe se couche au passage des créatures et des humains, puis se redresse doucement.',
      'Codex sur téléphone : le bouton Sommaire est de nouveau centré.',
    ],
  },
  {
    version: 72,
    titre: 'Nuée-mère',
    date: '2026-12-06',
    points: [
      'Nouveau méga, le plus cher de tous : la Nuée-mère, une immense raie organique qui éclot au Cocon royal. Elle plane vers les humains et largue des salves de libellules et de frelons. Son dos cuirassé encaisse, mais quand elle ouvre le ventre pour larguer, elle devient très vulnérable.',
      'Les nuages projettent leurs ombres qui glissent sur la carte avec le vent (qualité Moyenne et Haute).',
      'Les organes poussent comme un cœur qui bat, avec un petit rebond à l’achèvement, et éclatent en morceaux quand ils sont détruits. Les tirs en vol luisent la nuit.',
    ],
  },
  {
    version: 71,
    titre: 'Méduse céleste',
    date: '2026-12-06',
    points: [
      'Nouvelle créature volante à l’Aérodrome (stade 4), la Méduse céleste : elle dérive vers tes organes blessés et soigne tout ce qui l’entoure, et ses filaments paralysent un instant les humains à pied qu’elle frôle. Trois au plus, fragiles : garde-les loin des tireurs.',
      'Reine des tempêtes rééquilibrée : les chasseurs de colosses portent un harnais isolant et ne craignent plus sa foudre. Une colonie humaine bien armée finit par l’user.',
    ],
  },
  {
    version: 70,
    titre: 'Carte galactique et Reine des tempêtes',
    date: '2026-12-06',
    points: [
      'Carte galactique : toutes les planètes reliées en spirale, la colonie au centre, les planètes conquises veinées de ta couleur. Sur téléphone en portrait, elle s’ouvre zoomée sur ta colonie ; le bouton Tout redonne la vue d’ensemble.',
      'Nouveau méga, la Reine des tempêtes : une créature volante qui foudroie les humains en chaînes d’éclairs. Et à chaque conquête, un bilan de la planète (durée, assauts, record, hauts faits, courbes) avant le départ de l’essaim, à partager.',
      'Fin de partie : l’épargne mobilise toute la colonie vers la merveille visée (mycéliums et digesteurs accélérés, cerveau qui jeûne). Nouveaux bruitages d’interface, fragments de ressources aux formes distinctes, voile d’éruption allégé de jour, cerveau figé en pause et en Effets réduits.',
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
