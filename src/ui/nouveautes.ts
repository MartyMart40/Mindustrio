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
  {
    version: 36,
    titre: 'Écran plus clair',
    date: '2026-12-05',
    points: [
      'Les étiquettes de la carte (assaut, attaque, objectif, coût du tracé) ne se chevauchent plus et restent entières à l’écran.',
      'Sans outil en main, Recentrer et Mes organes se rangent sous le bouton « ... » au lieu de disparaître sous la barre rapide.',
      'La bande de matières montre par un fondu qu’elle défile, la pastille Pulsion garde son nom, et importer une partie ne déverse plus une pluie de hauts faits.',
    ],
  },
  {
    version: 35,
    titre: 'Colonie vivante',
    date: '2026-12-05',
    points: [
      'Tes organes respirent : glandes et digesteurs battent au rythme de leur production et lâchent une bulle à chaque produit ; un pouls discret remonte les tentacules vers le cerveau. Coupé en Effets réduits.',
      'Téléphone en paysage : la barre Poser, Annuler ne déborde plus sur Défense et Attaque, et la pastille Objectifs n’est plus écrasée.',
      'En portrait : le tiroir Récolte et la pastille Objectifs ne se recouvrent plus, et le message de vitesse pendant l’assaut ne cache plus le bouton carte.',
    ],
  },
  {
    version: 34,
    titre: 'Musique qui grandit',
    date: '2026-12-05',
    points: [
      'La musique grandit avec ta colonie : un contre-chant au stade 2, un arpège au stade 3, une nappe grave et un léger accent rythmique au stade 4, chacun en fondu.',
      'La priorité de l’or reste aux jonctions, mais les arbres du tronc ne lui gardent plus la place : la biomasse ne manque plus au stade 3.',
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
