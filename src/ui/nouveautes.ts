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
    version: 83,
    titre: 'Noctules et Perchoir',
    date: '2026-12-08',
    points: [
      'Nouvel organe au stade 2, le Perchoir : une branche creuse qui fait éclore jusqu’à six noctules, des chauves-souris organiques fragiles et rapides. Le jour elles dorment suspendues dessous, à l’abri des tirs ; la nuit elles s’envolent en essaim et chassent les humains isolés ou hors de la lumière, puis rentrent à l’aube.',
      'Les projecteurs des bastions, les phares des camions et celui du Zeppelin les éblouissent. Nouvelles ambiances pour le Massif (brume de crête, rapaces, cailloux qui roulent, rafales froides) et la Jungle (rayons de soleil, vapeur, gouttes, nuées d’insectes, oiseaux, champignons luisants la nuit). Portraits du codex mieux cadrés.',
    ],
  },
  {
    version: 82,
    titre: 'Ambiances des biomes',
    date: '2026-12-08',
    points: [
      'Terres de cendres : ciel orangé, pluie de cendres grises et braises qui montent en zigzag. Banquise : givre sur les bords de l’écran, rafales qui poussent la neige, poudrerie. Marais : brume au ras de l’eau et libellules. Steppe rouge : nappes de poussière dorée et boules d’herbe sèche qui roulent (qualité Moyenne et Haute).',
      'Hauts faits plus lisibles : icône en pastille à côté du titre, les débloqués en doré. Sur téléphone, la Consigne d’une couveuse tient sur un écran, drapeau compris.',
    ],
  },
  {
    version: 81,
    titre: 'Vessie-sentinelle',
    date: '2026-12-08',
    points: [
      'Nouvelle construction volante au stade 3, la Vessie-sentinelle (catégorie Défense, trois au plus) : greffée sur un tentacule, elle se gonfle, s’élève et se déplace comme la ruche flottante. Ses filaments collants blessent et ralentissent drones, Croiseur et Zeppelin, et elle repère tous les humains dans un grand rayon.',
      'Elle complète le Lance-ciel : moins de dégâts, mais mobile, et elle ralentit les volants. Fragile, les tireurs antiaériens peuvent la crever.',
    ],
  },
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
