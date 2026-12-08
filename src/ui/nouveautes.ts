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
    version: 88,
    titre: 'Fanal et Brouilleur',
    date: '2026-12-08',
    points: [
      'Nouvel organe de défense au stade 3, le Fanal (deux au plus) : la nuit, sa lueur attire les humains à 9 tuiles, loin de tes organes fragiles, et tes noctules frappent plus fort autour. Trop malmené, il s’éteint 20 secondes.',
      'Nouvel ennemi dès la planète 5 (assaut 18), le Brouilleur : son antenne brouille tes phéromones, et tes créatures proches oublient drapeaux et postures. Il vient plus souvent si tu poses beaucoup de drapeaux : tue-le pour tout rétablir. Corrigé : le jeu pouvait rester figé si on chargeait une partie pendant la chute du cerveau-mère.',
    ],
  },
  {
    version: 87,
    titre: 'Récap et accessibilité',
    date: '2026-12-08',
    points: [
      'Le récapitulatif de planète montre les éclipses, la première nuit des noctules et les fusées, les victimes des noctules, vessies et gaz, et te décerne une mention selon ta façon de jouer (Seigneur de la nuit, Porte-drapeau, Chimiste du marais…).',
      'Jouable au clavier : le focus reste dans la fenêtre ouverte, Échap la ferme et te ramène où tu étais, et les boutons ont un nom pour les lecteurs d’écran. Textes verrouillés plus lisibles. Corrections : les noctules ne se téléportent plus quand leur perchoir disparaît, le volcan épargne celles qui dorment, et le Kraken sort aussi pendant une éclipse.',
    ],
  },
  {
    version: 86,
    titre: 'Éclipse',
    date: '2026-12-08',
    points: [
      'Dès la planète 3, une éclipse peut survenir une fois par planète : annoncée 30 secondes avant, elle plonge le jour dans la nuit pendant une minute. Tes noctules se réveillent pour chasser, et les humains allument leurs lumières et tirent leurs fusées.',
      'Six nouveaux hauts faits de la nuit : Chasse de nuit, Ombre mortelle, Aube au complet, Grande nichée, Dernière lueur et Pluie de filaments. Au début d’une partie, l’objectif prend l’outil d’un toucher, le bandeau du tentacule est plus simple et le bouton Voir garde le cerveau à l’écran.',
    ],
  },
  {
    version: 85,
    titre: 'Fusées éclairantes',
    date: '2026-12-08',
    points: [
      'Dès la planète 2, la nuit, le Lance-filets tire une fusée éclairante quand tes volants approchent : elle éclaire une zone pendant 8 secondes, éblouit les noctules et protège les humains dans sa lumière.',
      'Début de partie plus clair : un grand bouton « Commencer à jouer », l’épine demandée avant le premier assaut, un accueil plus court et seulement les organes utiles au stade Larve. Les lichens du Massif ondulent au vent, et la brume du marais toxique coûte beaucoup moins à dessiner.',
    ],
  },
  {
    version: 84,
    titre: 'Confort sur téléphone',
    date: '2026-12-08',
    points: [
      'Sur téléphone, les boutons de la barre d’outils sont plus faciles à toucher et la fiche d’un organe n’est plus coupée. En paysage, la flèche de repli, le bandeau d’objectif et les messages ne cachent plus les boutons.',
      'Les noctules se voient mieux la nuit (liseré clair, yeux plus vifs) et ont leurs cris : réveil de l’essaim, battements d’ailes, éblouissement, éclosion. Difficulté des planètes 4 et 6 lissée, textes relus et affichage un peu plus léger.',
    ],
  },
  {
    version: 83,
    titre: 'Noctules et Perchoir',
    date: '2026-12-08',
    points: [
      'Nouvel organe au stade 2, le Perchoir : une branche creuse qui fait éclore jusqu’à six noctules, des chauves-souris organiques fragiles et rapides. Le jour elles dorment suspendues dessous, à l’abri des tirs ; la nuit elles s’envolent en essaim et chassent les humains isolés ou hors de la lumière, puis rentrent à l’aube.',
      'Les projecteurs des bastions, les phares des camions et celui du Zeppelin les éblouissent. Nouvelles ambiances pour le Massif (brume de crête, rapaces, cailloux qui roulent, rafales froides) et la Jungle (rayons de soleil, vapeur, gouttes, nuées d’insectes, oiseaux, champignons luisants la nuit). Portraits du codex mieux cadrés.',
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
