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
  {
    version: 41,
    titre: 'Mixage rééquilibré',
    date: '2026-12-05',
    points: [
      'Le son a été mesuré pour de vrai : la musique, trop forte, écrasait les changements de stade et la couche d’assaut. Elle passe sous les alertes ; monte le curseur Musique si tu la veux plus présente.',
      'L’alerte d’assaut s’entend mieux, les poses, explosions et morts répétées fatiguent moins l’oreille, et la pluie de la crue est plus douce.',
    ],
  },
  {
    version: 40,
    titre: 'Où poser, en un coup d’oeil',
    date: '2026-12-05',
    points: [
      'Quand le guide attend une glande, un digesteur, un aiguillon ou une couveuse et que tu tiens cet organe, trois cercles marquent les meilleures places près du cerveau. Touche-en un pour poser.',
      'Le bouton Voir de ces conseils centre la vue sur la première place.',
    ],
  },
  {
    version: 39,
    titre: 'Voir avant de faire',
    date: '2026-12-05',
    points: [
      'Quand tu touches Fais-le, la carte montre le tracé et les organes prévus, cadrés à l’écran. Annuler te rend ta vue d’avant.',
      'Premiers pas plus clairs : plus de « puis Poser » quand le toucher pose directement, le guide dit combien de biomasse manque, et il nomme les boutons comme ta barre (« Digest. »).',
      'Épine : le bouton Voir vise une case de tapis libre sur la route d’assaut. Gisement cherche l’or ou le fer voulu jusqu’à 64 cases, et chaque stade dit ce qui lui manque.',
    ],
  },
  {
    version: 38,
    titre: 'Rebrancher en un geste',
    date: '2026-12-05',
    points: [
      'Après un assaut, « Rebranche ce qui a été coupé » a son bouton Fais-le : les branches grises les plus précieuses se reconnectent d’un coup, dans la limite de ta biomasse. S’il est impossible, le conseil dit pourquoi.',
      'Le conseil ne s’affiche plus pour quelques bouts isolés sans organe.',
      'Prendre un outil après Voir ne rezoome plus au point de sortir la cible de l’écran.',
    ],
  },
  {
    version: 37,
    titre: 'Siège guidé',
    date: '2026-12-05',
    points: [
      'Prendre un bastion est guidé pas à pas : tentacule jusqu’au camp à 12 cases, épines, bombardes hors de portée des canons, méthane, couveuses, puis la vie du bastion qui baisse. Voir montre le camp, Fais-le trace ou pose pour toi.',
      'Chaque type d’humain a sa silhouette, lisible même de loin : hélices du drone, réservoir de l’incinérateur, pattes du marcheur, canons du titan. Les plus dangereux ont un halo, et tous marchent avec un léger balancement.',
      'Toucher loin de ton réseau ne fait plus pousser un tentacule depuis le cerveau dans la mauvaise direction, et le conseil d’économie n’alterne plus avec « Rebranche ».',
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
