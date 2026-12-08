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
  {
    version: 109,
    titre: 'Nouveau boss : la Tour-phare',
    date: '2026-12-08',
    points: [
      'Dès la planète 3, assaut 6 : la Tour-phare balaie ta colonie d’un grand projecteur. Les organes pris dans le faisceau deviennent fragiles et l’escorte frappe plus fort dans la lumière.',
      'Épreuve : éteins la lumière. Toutes les 12 s, sa lanterne surchauffe et s’expose : tire dessus. La nuit, un Fanal allumé capte le faisceau. Elle ne touche jamais le cerveau.',
    ],
  },
  {
    version: 108,
    titre: 'Il était une fois',
    date: '2026-12-08',
    points: [
      'Une petite histoire ouvre chaque nouvelle partie, à faire défiler avec « Suivant » (Échap pour la passer). Lis-la jusqu’au bout.',
    ],
  },
  {
    version: 107,
    titre: 'Nouveau boss : la Moissonneuse-trancheuse',
    date: '2026-12-08',
    points: [
      'Planète 1 assaut 13, planète 2 assaut 15 : la Moissonneuse-trancheuse ignore tes organes et tranche tes tentacules, en visant la branche qui nourrit le plus d’organes sans second chemin.',
      'Épreuve : boucle ton réseau. Pendant le préavis, des losanges montrent les branches fragiles. Les coupes se réparent, et elle surchauffe après chaque série (dégâts reçus x1,5). Jamais deux assauts de boss de suite.',
    ],
  },
  {
    version: 106,
    titre: 'Nouveau boss : le Gyrodyne-faucheur',
    date: '2026-12-08',
    points: [
      'Dès la planète 2, assaut 8 : le Gyrodyne-faucheur, un appareil à deux rotors qui annonce chaque passe par une ligne rouge au sol, puis mitraille tout ce qui s’y trouve et plane au-dessus du cerveau.',
      'Épreuve : ta première défense antiaérienne. Le préavis, 3 assauts avant, conseille 2 ou 3 aiguillons. Sans défense qui touche l’air, il repart au bout de 150 s, sans défaite. Haut fait « Hélice brisée ».',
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
