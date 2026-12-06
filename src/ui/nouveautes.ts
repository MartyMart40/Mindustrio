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
    version: 65,
    titre: 'Musique des colosses',
    date: '2026-12-06',
    points: [
      'Chaque méga-bibitte vivante ajoute son thème à la musique (cuivres graves, nappe aérienne pour le Serpent, grondement sous-marin pour le Kraken), avec une fanfare à l’éclosion.',
      'Pluie de météores en musique : la tension monte pendant l’annonce, chaque impact frappe en rythme, puis des étincelles retombent. Nappe cristalline sous les aurores, couleur synthétique en style Néon, acoustique en Encre.',
      'Finitions : la pastille d’épargne ne bouscule plus les pastilles d’urgence, le compteur du Défi ne cache plus les repères, le Kraken reste dans l’eau, textes du Codex corrigés, Effets réduits plus calmes (battement du cerveau, clignotements).',
    ],
  },
  {
    version: 64,
    titre: 'Épargne et colonie qui mûrit',
    date: '2026-12-06',
    points: [
      'Épargner pour : choisis une cible chère (Serpent céleste, Kraken, Arbre-monde, Porte-nuée, gros organe) depuis sa fiche, le Codex ou le bandeau d’outil. La colonie cesse ses dépenses automatiques facultatives sur cette part du stock, une pastille montre chaque matière et le temps restant, puis « Lancer » quand tout est réuni.',
      'Le cerveau change avec le stade : veines, couronne d’épines ou de cristaux selon tes gènes, puis halo de filaments et yeux qui clignent au stade 4.',
      'Les organes vieillissent (taches, excroissances, mousse lumineuse), portent la marque de tes gènes et montrent leurs blessures : fissures, puis suintement, refermées par la réparation.',
    ],
  },
  {
    version: 63,
    titre: 'Kraken des lacs et ciel vivant',
    date: '2026-12-06',
    points: [
      'Kraken des lacs : méga-bibitte aquatique hors de prix, couvée dans un Abysse (stade 4) bâti au bord d’un grand lac. Il nage de lac en lac et ses huit tentacules entraînent sous l’eau humains, véhicules et barges près des rives, plus loin et plus nombreux la nuit. Bouton « Envoyer le Kraken » sur la fiche. Haut fait « Seigneur des abysses ».',
      'Ciel vivant : aurores boréales la nuit sur la banquise (et parfois ailleurs), brouillard à l’aube, étoiles et étoiles filantes, arc-en-ciel après l’orage, pollen doré, lucioles près des lacs et rayons de soleil en fin de journée. Selon la qualité graphique, adapté aux styles Néon et Encre.',
    ],
  },
  {
    version: 62,
    titre: 'Styles visuels et escadrille',
    date: '2026-12-06',
    points: [
      'Confort, Style : Classique, Néon (monde bioluminescent, contours lumineux, tentacules qui brillent au rythme du flux) ou Encre (dessin à la plume sur papier crème, hachures, la nuit vire au sépia).',
      'Aérodrome : deux nouveaux volants. La Libellule irisée, la plus rapide du jeu, esquive près d’un tir sur deux et marque les humains (plus de dégâts pour la meute). Le Scarabée-bombardier lâche une bombe d’acide qui laisse une flaque rongeante, puis revient se recharger.',
      'L’Aérodrome garde jusqu’à 8 volants. Haut fait « Escadrille » : 3 frelons, 3 libellules et 2 scarabées en même temps.',
    ],
  },
  {
    version: 61,
    titre: 'Serpent céleste et Ruche flottante',
    date: '2026-12-06',
    points: [
      'Serpent céleste : la méga-bibitte ultime et la plus chère du jeu (85 000 biomasse, or, neurogel, ichor). Elle se couve au Cocon royal une fois que deux autres mégas différentes ont éclos. Immense serpent volant qui plonge à travers les bastions, chaque anneau frappe. Haut fait « Dragon des cieux ».',
      'Ruche flottante (stade 3) : une construction vivante qui s’élève sous un ballon de chair et que tu déplaces avec « Déplacer » sur sa fiche, jusqu’à 25 tuiles de la colonie. Elle lâche des dards sur les humains, repère ceux qui approchent et rallie les frelons. Attention à la DCA. Haut fait « Ciel peuplé ».',
    ],
  },
  {
    version: 60,
    titre: 'Pluie de météores',
    date: '2026-12-06',
    points: [
      'Événement rare dès le stade 2 : une pluie de météores est annoncée 20 s avant. L’ombre de chaque impact grossit au sol, puis le météore frappe en zone (organes, tentacules, humains, bastions) et laisse un cratère.',
      'Chaque impact laisse un fragment céleste pendant 3 minutes : relie-le d’un tentacule pour de l’ichor, du neurogel ou de l’or, avant que les escouades humaines ne le récupèrent. Haut fait « Chasseur d’étoiles ».',
      'Les personnages s’animent : les humains marchent, reculent au tir et tombent, roues et rotors tournent, les bibittes pédalent, battent des ailes et mordent, les mégas tanguent (selon la qualité graphique).',
      'Correction : les repères au bord de l’écran ne s’affichent plus pour une cible déjà visible sur grand écran.',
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
