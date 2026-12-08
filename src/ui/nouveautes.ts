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
    version: 80,
    titre: 'Lance-flammes et hauts faits',
    date: '2026-12-08',
    points: [
      'Nouvel ennemi dès la planète 3 (assaut 14) : le Lance-flammes. Lent et fragile, il crache un cône de feu qui brûle tes créatures au sol et laisse des braises. Son réservoir explose à sa mort et blesse aussi les humains proches. Il vient plus souvent quand ta colonie est très groupée. Il ne touche pas les volants.',
      'Huit nouveaux hauts faits : Sous la bannière, Un drapeau par nid, Seigneur de la vase, Respire un bon coup, Infirmière des nuées, Colère du ciel, Tir au pigeon et Zen sous les balles. L’écran des hauts faits montre maintenant une icône et la progression des hauts faits chiffrés.',
    ],
  },
  {
    version: 79,
    titre: 'Marais toxique',
    date: '2026-12-08',
    points: [
      'Nouveau biome, le Marais toxique (planètes 13 et 26, puis toutes les 13) : la vase ralentit les humains à pied (et un peu tes créatures), des bulles de gaz gonflent puis crèvent en nuages qui rongent les humains sans toucher la colonie, et un brouillard bas raccourcit la portée de leurs tirs. Nouvelle météo, les Miasmes.',
      'Humains plus vivants : tailles et uniformes variés, casques, douilles éjectées, flash et recul quand ils sont touchés (qualité Haute), suspension des camions et poussière derrière les machines lourdes.',
    ],
  },
  {
    version: 78,
    titre: 'Un drapeau par couveuse',
    date: '2026-12-08',
    points: [
      'Sur la fiche d’une couveuse ou d’une matrice, Consigne, « Envoyer au drapeau » : garde le drapeau général ou pose un drapeau propre à cette couveuse. Envoie tes frelons d’un côté et tes rampants de l’autre.',
      'Le drapeau propre est plus petit, à la couleur de la créature qui éclot, et relié à sa couveuse quand tu la sélectionnes. Il disparaît avec elle ; ses créatures reviennent alors au drapeau général.',
      'Correctif : la vie maximale des organes s’affiche arrondie.',
    ],
  },
  {
    version: 77,
    titre: 'Interface repliable',
    date: '2026-12-07',
    points: [
      'Nouvelle flèche au bord gauche de l’écran (ou touche I) : elle replie la barre du haut, les pastilles, les boutons de zoom et la mini-carte pour voir la carte presque en plein écran. La barre de construction et ses tiroirs restent là. Recliquer la flèche remet tout.',
      'Les alertes importantes (assaut, boss, famine, défaite) s’affichent quand même. Le choix est retenu, et se règle aussi dans le Menu.',
    ],
  },
  {
    version: 76,
    titre: 'Ralliement affiné',
    date: '2026-12-07',
    points: [
      'Drapeau de ralliement testé en vraies parties : une forteresse tombe en moins d’une minute et demie quand tu y rallies ta colonie. Les créatures ralliées ne poursuivent plus leurs proies à l’autre bout de la carte : elles restent à moins de 20 tuiles du drapeau.',
      'Les veilleurs et fouisseuses, qui ne vont jamais aux sièges, ignorent désormais le drapeau. Les bastions et forteresses dont le bord touche le cercle sont bien attaqués.',
      'Attention : un drapeau loin du cerveau dégarnit sa défense. Lève-le pour rappeler tes créatures.',
    ],
  },
  {
    version: 75,
    titre: 'Drapeau de ralliement',
    date: '2026-12-06',
    points: [
      'Nouvel outil Ralliement (touche V) : plante un drapeau sur la carte, tes créatures en posture Chasse et Assaut s’y rassemblent et attaquent tout ce qui est à moins de 8 tuiles, volantes et mégas compris. Garde et Patrouille des lignes gardent leur rôle, et les blessées se replient toujours. Retouche le drapeau ou « Lever » pour le retirer.',
      'Bruitages rééquilibrés : volumes harmonisés par famille, graves inutiles coupés, plus de saturation quand beaucoup de sons jouent ensemble, et un même son ne se superpose plus à l’infini.',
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
