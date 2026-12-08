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
  {
    version: 112,
    titre: 'L’ADN',
    date: '2026-12-08',
    points: [
      'Nouvelle matière rare, l’ADN (ambre) : bastions, forteresses, antennes, tous les boss, la relique « Gène fossile », les paliers et les convois en donnent, environ 40 par planète.',
      'Dépense-le dans Évolution, catégorie ADN : 5 familles de défenses (Dards, Dards du ciel, Acides, Fouets, Carapaces), 5 rangs chacune, pour que tes défenses du début restent utiles. Les rangs et l’ADN non dépensé te suivent d’une planète à l’autre.',
    ],
  },
  {
    version: 111,
    titre: 'Nouveau boss : la Pompe-vampire',
    date: '2026-12-08',
    points: [
      'Dès la planète 4, assaut 10 : la Pompe-vampire se plante près de ta colonie et aspire ta biomasse, ton fer et ta chitine dans sa cuve de verre. Elle n’attaque rien.',
      'Épreuve : l’économie sous pression. Abats-la avant que la cuve soit pleine : elle éclate et te rend 75 % de ce qu’elle a pris. Son vol est plafonné et ne peut jamais t’affamer. Haut fait « Cuve percée ».',
    ],
  },
  {
    version: 110,
    titre: 'Fiche d’organe toujours visible',
    date: '2026-12-08',
    points: [
      'Choisir un organe (ou le survoler, le viser au clavier, l’appuyer longuement au doigt) affiche sa fiche au-dessus du tiroir : description entière, coût et ce qui manque, dégâts, cadence, portée, vie, lieu de pose, et un bouton Codex.',
      'Chaque bouton du tiroir dit son rôle en quelques mots. Sur téléphone, avec un organe en main, la fiche reste courte et « Détails » montre les chiffres.',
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
