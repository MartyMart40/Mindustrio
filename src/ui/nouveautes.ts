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
  {
    version: 116,
    titre: 'Fossiles génétiques',
    date: '2026-12-09',
    points: [
      'Des Fossiles génétiques (os ambrés qui luisent) sont cachés loin du cerveau : 3 par planète au début, plus ensuite. Relie-y un tentacule 20 s pour gagner 4 ADN. Triangle ambre sur la minimap et flèche au bord de l’écran.',
      'L’ADN des boss, bastions, forteresses et antennes est un peu réduit en échange : l’exploration rapporte autant que la conquête.',
    ],
  },
  {
    version: 115,
    titre: 'Des assauts qui brassent',
    date: '2026-12-08',
    points: [
      'Les assauts grossissent par le nombre plutôt que par le blindage : environ deux à trois fois plus d’humains vers les assauts 10 à 15, mais des humains moins coriaces (au plus 40 % de vie en plus d’une planète à l’autre). Les premiers assauts restent doux.',
      'Plus ton ADN monte, plus les humains envoient de monde (2 % par rang). Au plus 240 humains à la fois, et chaque assaut sort en environ 70 s.',
    ],
  },
  {
    version: 114,
    titre: 'ADN : effets de foule',
    date: '2026-12-08',
    points: [
      'Rangs 3 et 5 de l’ADN : l’épine tire à travers 2 puis 4 humains alignés, l’aiguillon touche 3 puis 5 volants, la flaque du cracheur s’élargit, le fouet frappe en arc 4 puis 6 humains, et la paroi pique ceux qui la frappent.',
      'Chaque effet se voit : trait doré qui traverse la file, éclats cyan vers les volants, flaque cernée d’un anneau.',
    ],
  },
  {
    version: 113,
    titre: 'Nouveau boss : la Régie-antenne',
    date: '2026-12-08',
    points: [
      'Dès la planète 5, assaut 4 : la Régie-antenne déploie une grande antenne qui brouille tes créatures dans un cercle bleu de 10 tuiles (plus de drapeau ni de posture) et coordonne son escorte.',
      'Épreuve : le drapeau de ralliement. Regroupe ta meute hors du cercle, puis lance-la quand l’antenne se replie pour recharger (7 s toutes les 21 s). Tes défenses fixes ne sont jamais brouillées. Elle ne touche pas le cerveau.',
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
