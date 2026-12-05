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
  {
    version: 44,
    titre: 'Les humains ripostent',
    date: '2026-12-05',
    points: [
      'Si tes bibittes volent, les humains amènent des Lance-filets : six fois plus forts contre ce qui vole, ils clouent une libellule au sol deux secondes. Les méga-bibittes échappent au filet.',
      'Si tu envoies des fouisseuses, des Renifleurs les flairent sous terre et les rendent visibles. Sans volants ni fouisseuses, rien ne change.',
      'Tes tentacules grandissent avec la colonie : anneaux au stade 2, épines au stade 3, bulbes et veines lumineuses au stade 4. Ceux qui poussent sont vert tendre, ceux qui souffrent s’assombrissent.',
    ],
  },
  {
    version: 43,
    titre: 'Terrier et nuées',
    date: '2026-12-05',
    points: [
      'Terrier (stade 3, tiroir Attaque) : la Fouisseuse creuse sous les lignes, invisible, et surgit sur les artilleurs et les sapeurs avec un premier coup quatre fois plus fort. Ou la Bombe vivante, qui court au plus gros groupe de soldats et explose.',
      'Ruche ailée, recette Nuée : 8 à 12 moucherons d’un coup, presque gratuits, qui ralentissent de 40 % les humains qu’ils piquent.',
      'Le cerveau grandit à chaque stade (circonvolutions, veines lumineuses, tentacules au stade 4), se fissure et rougit quand il est blessé, et bat plus vite pendant l’assaut. En qualité Haute, les organes ont plus de détails.',
    ],
  },
  {
    version: 42,
    titre: 'Bibittes ailées et géantes',
    date: '2026-12-05',
    points: [
      'Ruche ailée (stade 3, tiroir Attaque) : elle fait éclore des libellules rapides qui mordent au sol comme en l’air, ou des guêpes cracheuses. Elles survolent parois, eau et rochers. Seuls les humains armés de loin peuvent les toucher.',
      'Cocon royal (stade 4) : une méga-bibitte hors de prix, une seule de chaque à la fois. Le Léviathan ailé noie les humains sous l’acide, le Béhémoth brise bastions et forteresse. Leur éclosion s’annonce.',
      'Le monde bouge : eau qui scintille, herbes au vent, lucioles la nuit, bulles du marais, braises des cendres, papillons qui fuient tes tentacules. Coupé en Effets réduits.',
      'Menu, Confort, Taille du texte : Normale, Grande ou Très grande.',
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
