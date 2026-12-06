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
    version: 70,
    titre: 'Carte galactique et Reine des tempêtes',
    date: '2026-12-06',
    points: [
      'Carte galactique : toutes les planètes reliées en spirale, la colonie au centre, les planètes conquises veinées de ta couleur. Sur téléphone en portrait, elle s’ouvre zoomée sur ta colonie ; le bouton Tout redonne la vue d’ensemble.',
      'Nouveau méga, la Reine des tempêtes : une créature volante qui foudroie les humains en chaînes d’éclairs. Et à chaque conquête, un bilan de la planète (durée, assauts, record, hauts faits, courbes) avant le départ de l’essaim, à partager.',
      'Fin de partie : l’épargne mobilise toute la colonie vers la merveille visée (mycéliums et digesteurs accélérés, cerveau qui jeûne). Nouveaux bruitages d’interface, fragments de ressources aux formes distinctes, voile d’éruption allégé de jour, cerveau figé en pause et en Effets réduits.',
    ],
  },
  {
    version: 69,
    titre: 'Lance-ciel',
    date: '2026-12-06',
    points: [
      'Nouvelle défense au stade 3, le Lance-ciel : une tige osseuse qui ne vise que les volants, deux fois plus loin que l’aiguillon, en grappes d’épines tirées en cloche. Redoutable contre le Zeppelin-forteresse (nacelles d’abord) : cinq Lance-ciel l’abattent en un peu plus d’une minute.',
      'Un conseil apparaît quand des volants humains arrivent et que tu n’as rien pour toucher le ciel.',
      'Qualité Haute plus fluide : les parties fixes du cerveau évolué (couronne, relief, yeux) sont mises en cache, sans changement visible.',
    ],
  },
  {
    version: 68,
    titre: 'Zeppelin-forteresse',
    date: '2026-12-06',
    points: [
      'Nouveau boss à partir de la planète 4 : le Zeppelin-forteresse, un dirigeable géant qui ne craint que les attaques aériennes. Il largue des tapis de bombes (ombres d’alerte au sol), des parachutistes derrière tes défenses, et la nuit son projecteur affaiblit les organes éclairés. Détruis ses nacelles-canons une à une avant de percer l’enveloppe ; il s’écrase en flammes et laisse de la ferraille.',
      'Il ne vient jamais si tu n’as aucun moyen de toucher le ciel : un conseil t’invite alors à bâtir un Aérodrome ou des défenses anti-aériennes. Disponible aussi dans le Bac à sable.',
      'Plus fluide sur téléphone : la mini-carte n’est plus redessinée quand elle est cachée et garde son décor en cache, et plusieurs calculs répétés à chaque image sont mis en mémoire.',
    ],
  },
  {
    version: 67,
    titre: 'Bac à sable et bestiaire',
    date: '2026-12-06',
    points: [
      'Accueil, Bac à sable : une partie à part (ta partie principale et le défi ne sont jamais écrasés). Choisis la planète (jusqu’à 33, Banquise et Volcan compris) et le stade, puis fais apparaître ce que tu veux : Serpent céleste, Kraken, boss, assaut, météores, météo, Arbre-monde ou Arche volante achevés. Ressources illimitées, humains coupés, vitesse x8, jour ou nuit. Les hauts faits n’y comptent pas.',
      'Codex, Bestiaire : chaque fiche a son portrait animé, dessiné avec le vrai rendu du jeu, dans ton style visuel. Une grille réunit toutes les créatures, unités humaines et merveilles ; celles que tu n’as pas encore croisées restent des silhouettes.',
    ],
  },
  {
    version: 66,
    titre: 'Arche volante et Volcan',
    date: '2026-12-06',
    points: [
      'Arche volante : merveille du stade 4 (64 000 biomasse et matières rares, cible d’épargne possible). Achevée, elle s’envole en île de chair ailée que tu déplaces partout : sous elle, tu fais pousser tentacules et organes même très loin du cerveau, reliés par un cordon aérien. Elle soigne et pique ce qui est dessous, mais la DCA la vise. Haut fait « Arche des cieux ».',
      'Nouveau biome, le Volcan (planètes 11, 22, 33...) : coulées de lave infranchissables qui brûlent ce qui les longe, champs d’obsidienne riches en fer et en or, fumerolles qui crachent leur vapeur. Règle Chaleur : près de la lave, les organes produisent 30 % de plus mais s’usent. Météo Éruption : bombes de lave annoncées par une ombre rouge.',
    ],
  },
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
