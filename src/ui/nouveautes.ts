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
    version: 50,
    titre: 'Nuits lumineuses et musique de boss',
    date: '2026-12-05',
    points: [
      'La nuit, ta colonie luit dans sa teinte : cerveau, organes, veines des tentacules et bibittes percent l’obscurité. Les projecteurs des bastions balaient le sol, les soldats portent une lampe, le feu, les explosions et les éclairs illuminent autour d’eux. Rien en qualité Basse.',
      'Quand un boss humain arrive, une musique martiale remplace celle de l’assaut, avec un accord de victoire à sa chute.',
      'Chaque biome a son petit rythme, et la musique s’assourdit pendant l’orage pour laisser passer la pluie et le tonnerre.',
    ],
  },
  {
    version: 49,
    titre: 'Méduse-sentinelle',
    date: '2026-12-05',
    points: [
      'Méduse-sentinelle (stade 3, tiroir Défense, pas chère) : son nid fait flotter une méduse qui dérive vers les drones, barges et Croiseurs à moins de 9 cases, les brûle et les ralentit de 40 %, puis rentre. Elle ignore tout ce qui marche au sol.',
      'Si elle meurt, le nid en refait une 25 secondes plus tard pour un peu de biomasse.',
      'Quand un Croiseur aérien est annoncé et que tu n’as aucune défense contre l’air, un conseil te propose l’aiguillon ou la méduse.',
    ],
  },
  {
    version: 48,
    titre: 'Champs de bataille et écran titre',
    date: '2026-12-05',
    points: [
      'Les combats laissent des traces : cadavres d’humains, carapaces et ailes arrachées de tes bibittes, flaques d’acide, cratères, brûlures, sève des tentacules coupés, débris de bastions. Tout s’estompe peu à peu. Moins de traces en qualité Basse.',
      'Écran titre animé : le cerveau pulse, des tentacules rampent depuis les bords, des spores et des bibittes volent au loin. Il suit ta teinte de colonie.',
      'Après une conquête, la planète quittée se couvre de ta couleur, puis le voyage montre la suivante, son nom et son biome. Touche l’écran pour passer.',
    ],
  },
  {
    version: 47,
    titre: 'Porte-nuée et teintes de colonie',
    date: '2026-12-05',
    points: [
      'Aérodrome (stade 4, tiroir Attaque), nouvelle construction de volants : le Frelon de siège, volant qui démolit bastions et avant-postes mais se bat mal contre les soldats.',
      'Sur consigne, l’Aérodrome fait éclore le Porte-nuée, la méga-bibitte la plus chère du jeu (28000 biomasse) : un porte-avions vivant de 60000 PV qui crache de l’acide et largue une libellule toutes les 4 secondes, huit au plus.',
      'Menu, Apparence de la colonie : Magenta, Abysse, Venin, Braise ou Spectre. Tentacules, cerveau, organes, tapis et bibittes changent de teinte, les humains et les dangers restent bien distincts.',
    ],
  },
  {
    version: 46,
    titre: 'Boss humains et orage',
    date: '2026-12-05',
    points: [
      'Boss humains, annoncés à l’avance avec une barre de vie en haut de l’écran : le Mécha-goliath (assauts 10, 30 et 50), canon longue portée et lance-flammes, et le Croiseur aérien, qui largue des soldats et bombarde en ligne. Seuls tes organes et bibittes antiaériens touchent le Croiseur. Gros butin à la chute.',
      'Orage sur la prairie, le massif et la jungle : ciel sombre, pluie battante, éclairs ramifiés et tonnerre qui arrive après le coup selon la distance. La foudre frappe ce qui dépasse, humains compris, et la pluie réduit la vue des humains.',
      'En Effets réduits, l’éclair est adouci et sans clignotement.',
    ],
  },
  {
    version: 45,
    titre: 'Reine-mère et bibittes plus fortes',
    date: '2026-12-05',
    points: [
      'Cocon royal, troisième méga-bibitte : la Reine-mère, lente et énorme, pond un rampant toutes les 5 secondes en marchant, douze au plus.',
      'Évolution, colonne Créatures : Crocs venimeux, Plaques chitineuses, Ailes puissantes, Couvée rapide et Instinct de meute, chacune à plusieurs niveaux. Les plaques et le venin se voient sur tes bibittes.',
      'Bastions, forteresse et avant-postes redessinés : tourelles qui suivent leur cible, drapeaux, projecteurs la nuit, fissures, fumée et flammes quand ils souffrent, effondrement et ruines.',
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
