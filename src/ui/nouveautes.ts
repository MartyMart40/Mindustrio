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
  {
    version: 122,
    titre: 'Fiche d’outil discrète',
    date: '2026-12-09',
    points: [
      'À la souris, la fiche d’outil se replie en barre de titre dès ta première pose et rappelle « Clic droit ou Échap pour lâcher l’outil ». La carte autour du cerveau reste dégagée. Si tu l’as dépliée toi-même, elle reste dépliée.',
      'En vue éloignée, six boss (Portique, Régie, Pompe, Phare, Moissonneuse, Gyrodyne) avaient une silhouette 2 à 4 fois trop grande : ils ont repris leur vraie taille.',
    ],
  },
  {
    version: 121,
    titre: 'Nouveau boss : le Portique-largueur',
    date: '2026-12-09',
    points: [
      'Dès la planète 4, à l’assaut 22 : une grue à portique géante qui largue des escouades autour de ton cerveau. Des anneaux rouges au sol montrent où les conteneurs tomberont, 5 s avant : 2 fronts, puis 3, puis 4. Une fois vide, elle s’arrête et encaisse 150 % des dégâts. Elle ne touche jamais au cerveau.',
      'Rouleau-forge mieux préparé : dès l’assaut 2, un préavis chiffré (4 épines et 2 parois du côté de l’attaque), une consigne avec le côté et le geste dans Objectifs, puis pendant le combat « attends la soupape » et « frappe maintenant ». À la souris, tous les textes disent « clique ».',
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
