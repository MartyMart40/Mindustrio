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
  {
    version: 120,
    titre: 'Un meilleur premier contact',
    date: '2026-12-09',
    points: [
      'L’encart « Pour commencer » s’affiche enfin après l’histoire, avec le jeu en pause et les gestes de base. Le « ? » ouvre le Codex sur les règles utiles au début plutôt que sur des choses pas encore vues.',
      'À la souris, les consignes disent « clique » et non plus « touche ». Les cartes de stade nomment la matière qui manque. Les ombres des nuages se dessinent environ trois fois plus vite.',
    ],
  },
  {
    version: 119,
    titre: 'Des foules plus fluides',
    date: '2026-12-09',
    points: [
      'Les grosses foules d’humains se dessinent environ deux fois plus vite en vue éloignée, et nettement plus vite de près quand plus de 120 humains sont à l’écran. Utile au téléphone quand l’assaut déferle.',
      'Une lueur rouge discrète au bord de l’écran indique d’où arrive la masse des humains hors champ. Elle grandit avec leur nombre.',
    ],
  },
  {
    version: 118,
    titre: 'Plus confortable au téléphone',
    date: '2026-12-09',
    points: [
      'Pendant un boss, le haut de l’écran est presque deux fois moins haut en portrait : la ligne du boss montre sa vie et les humains restants, les pastilles secondaires se rangent et les alertes passent en bas. En paysage aussi, la carte reste dégagée.',
      'Fiche d’outil plus courte (en paysage, juste le titre quand tu tiens un organe), bouton « Annuler la pose » qui ne chevauche plus « Détails », outils jamais cachés par la barre du boss, petits boutons agrandis à 40 px.',
    ],
  },
  {
    version: 117,
    titre: 'Boss mieux dosés',
    date: '2026-12-09',
    points: [
      'L’assaut du Mécha-goliath et celui du Croiseur ne sont plus doublés : leur escorte est plus raisonnable, et le Mécha a 24 000 PV au lieu de 30 000. Ils restent de vraies épreuves.',
      'Planète 1 plus vivante (assauts plus fournis, Moissonneuse à l’assaut 11), planètes 7 et 8 un peu adoucies. Au bot : aucune défaite sur 64 parties de 90 min, contre 8 avant.',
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
