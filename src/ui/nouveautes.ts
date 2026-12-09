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
    version: 128,
    titre: 'Nouveau boss : l’Excavatrice-pilleuse',
    date: '2026-12-09',
    points: [
      'Dès la planète 3, à l’assaut 12 : une excavatrice géante qui ne vise pas ton cerveau mais ta récolte. Elle va creuser là où tes racines récoltent (de 12 à 60 tuiles), encadre sa cible d’équerres jaunes, puis détourne la récolte dans sa benne, blindée. Quand sa roue se bourre, elle s’arrête 6 s et encaisse 150 % des dégâts. Abattue, elle rend toute sa benne.',
      'Le Mécha-goliath anticipé vient désormais à l’assaut 17 dès la planète 3. En paysage au téléphone, les messages se placent hors du cerveau. Rendu de près 11 à 16 % plus rapide.',
    ],
  },
  {
    version: 127,
    titre: 'Signaux clairs, messages calmes',
    date: '2026-12-09',
    points: [
      'Les signaux de danger des boss portent une forme en plus de la couleur : anneaux hachurés avec croix de visée, chevrons dans le sens des passes, flèches autour d’un boss exposé, triangle d’avertissement. Les anneaux du Portique, le cercle de la Régie, la passe du Gyrodyne et le faisceau du Phare se voient même boss hors de l’écran.',
      'Pendant un assaut, les messages qui ne pressent pas attendent le calme (ils restent au Journal) et un message ne cache plus le cerveau en portrait. Une sauvegarde prise en plein combat de boss se recharge à l’identique, même abîmée.',
    ],
  },
  {
    version: 126,
    titre: 'Chaque boss te dit quoi faire',
    date: '2026-12-09',
    points: [
      'Pendant un combat, chaque boss a sa consigne selon sa phase, même pastille Objectifs fermée : « Largage imminent : renforce sous les anneaux », « Lanterne exposée : frappe maintenant », « Pompe plantée : abats-la pour tout récupérer », « Passe annoncée : meute hors de la ligne »…',
      'L’ADN se découvre mieux : message au premier ADN avec un bouton vers la catégorie ADN, mot « ADN » dans la barre de ressources, pastille ambre sur le premier rang achetable, conseil quand un Fossile génétique est proche.',
    ],
  },
  {
    version: 125,
    titre: 'Planète 1 : la fin qui brasse',
    date: '2026-12-09',
    points: [
      'Sur la planète 1, à partir de l’assaut 8 (vers 24 min), les humains viennent plus nombreux à chaque assaut et les répits raccourcissent : environ deux fois plus de monde sur la carte en seconde moitié. Le début de partie ne change pas.',
      'Les textes de la Vessie, de la Ruche, de l’Arche, des Reliques, des Fossiles et du bac à sable ne disent plus « touche » : ils valent à la souris comme au doigt.',
    ],
  },
  {
    version: 124,
    titre: 'Zeppelin plus tôt, boss qui sonnent',
    date: '2026-12-09',
    points: [
      'Le Zeppelin-forteresse arrive désormais à l’assaut 24 (puis 44, 64…) dès la planète 4, vers 95 min de jeu : on le voit enfin dans une vraie partie. Le Croiseur garde ses assauts.',
      'Chaque boss d’épreuve a sa signature sonore à l’arrivée : chenille du Rouleau, rotor du Gyrodyne, scie de la Moissonneuse, lampe du Phare, gorgée de la Pompe, parasites de la Régie, poutre du Portique. Trois bips annoncent le largage du Portique, puis un fracas de tôle.',
    ],
  },
  {
    version: 123,
    titre: 'Une consigne pendant l’assaut',
    date: '2026-12-09',
    points: [
      'Pendant un assaut, le panneau Objectifs se range mais une ligne courte reste affichée : la consigne du boss en plein combat (« Soupape ouverte : frappe maintenant »), une branche coupée à rebrancher, sinon ton objectif en cours.',
      'Sur grand écran, le titre de l’objectif n’est plus coupé : il passe sur deux ou trois lignes.',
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
