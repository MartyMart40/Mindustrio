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
    version: 106,
    titre: 'Nouveau boss : le Gyrodyne-faucheur',
    date: '2026-12-08',
    points: [
      'Dès la planète 2, assaut 8 : le Gyrodyne-faucheur, un appareil à deux rotors qui annonce chaque passe par une ligne rouge au sol, puis mitraille tout ce qui s’y trouve et plane au-dessus du cerveau.',
      'Épreuve : ta première défense antiaérienne. Le préavis, 3 assauts avant, conseille 2 ou 3 aiguillons. Sans défense qui touche l’air, il repart au bout de 150 s, sans défaite. Haut fait « Hélice brisée ».',
    ],
  },
  {
    version: 105,
    titre: 'Nouveau boss : le Rouleau-forge',
    date: '2026-12-08',
    points: [
      'Planètes 1 et 2, assaut 5 : le Rouleau-forge, un engin blindé qui écrase parois et organes. Toutes les 17 s, sa soupape s’ouvre dans un sifflet de vapeur et il devient fragile pendant 5 s.',
      'Épreuve : tiens un second anneau de défense et concentre ton tir à l’ouverture de la soupape. Préavis 3 assauts avant, fiche au Codex et haut fait « Soupape grillée ».',
    ],
  },
  {
    version: 104,
    titre: 'Le Mécha-goliath vient plus tard',
    date: '2026-12-08',
    points: [
      'L’assaut 10 est maintenant un assaut ordinaire. Le premier Mécha-goliath vient à l’assaut qui suit ton arrivée au stade 4 (au plus tard à l’assaut 30), avec une escorte plus nombreuse.',
      'Le boss d’un assaut est décidé à l’annonce : le préavis, l’annonce et l’assaut disent toujours la même chose, même si tu changes de stade pendant le compte à rebours.',
    ],
  },
  {
    version: 103,
    titre: 'Évolutions en catégories',
    date: '2026-12-08',
    points: [
      'Le panneau Évolution range les évolutions en 7 catégories repliables (Stades, Voies, Cerveau et économie, Croissance et réseau, Défense, Créatures, Mutations sans fin), avec « acquises / total » et le nombre d’achats possibles.',
      'Chaque carte de stade liste tous les organes qu’il débloque, calculés depuis le jeu.',
    ],
  },
  {
    version: 102,
    titre: 'Jouer au clavier et Codex juste',
    date: '2026-12-08',
    points: [
      'Clavier : la touche K fait apparaître un curseur de tuile (flèches ou ZQSD, Maj pour 5 tuiles, Entrée pour agir), la carte galactique se parcourt aux flèches, et Échap ramène au Menu.',
      'Codex : chiffres tirés des vraies valeurs du jeu (couvaison des méga-bibittes, qui touche les volants, prix du broyeur, organes greffables), avec un test qui le garantit.',
      'Téléphone : les tiroirs d’organes ne masquent plus les boutons de vue en portrait, et les petits écrans en paysage ont enfin leur mise en page.',
    ],
  },
  {
    version: 101,
    titre: 'Conseil neurogel et fluidité',
    date: '2026-12-08',
    points: [
      'Au stade 3, un conseil estime quand le neurogel suffira pour le stade 4, prévient si le Mécha-goliath arrive avant, et dit combien de glandes passer sur le neurogel.',
      'Fluidité : quand l’affichage peine (en x8 surtout), la qualité baisse d’un coup plus franc, ce qui supprime l’essentiel des saccades.',
      'Partager une graine ou une progression marche aussi sans presse-papiers, et le bouton Retour du Codex garde le clavier au bon endroit.',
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
