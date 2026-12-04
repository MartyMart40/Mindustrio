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
    version: 22,
    titre: 'Accueil et fin de partie',
    date: '2026-12-04',
    points: [
      'L’accueil résume ta partie sauvegardée (planète, stade, durée, graine) et son bouton Continuer est large. Nouvelle partie accepte une graine facultative.',
      'Nouveautés, Confort et Aide sont à un toucher depuis l’accueil, et fermer l’un d’eux te ramène à l’accueil.',
      'Après une défaite, l’écran dit ce qui a tué le cerveau et la dernière vague. Réessayer relance la même graine, Nouvelle partie rouvre l’accueil.',
      'Un petit Sauvegardé s’affiche brièvement à chaque sauvegarde, et la partie est aussi gardée quand tu quittes l’onglet. L’appli s’installe mieux sur le téléphone.',
    ],
  },
  {
    version: 21,
    titre: 'Aide au doigt',
    date: '2026-12-04',
    points: [
      'Le codex, section Gestes au téléphone, décrit maintenant tous les gestes : pose directe, glisser, barre rapide, peinture en série, plans, Fais-le, Soucis, Gisement.',
      'L’encart de départ parle de la pose directe et du glisser depuis le réseau.',
      'Deux astuces courtes apparaissent une seule fois : la première pose, puis la première épine ou paroi.',
      'Pose directe, Annuler, peinture en série, Fais-le et collage de plan ont chacun leur son bref et leur vibration.',
    ],
  },
  {
    version: 20,
    titre: 'Barre rapide',
    date: '2026-12-04',
    points: [
      'Au doigt, une barre de quatre boutons au bord de l’écran garde tes derniers outils : un toucher prend l’outil.',
      'Glisse depuis un de ses boutons jusqu’à la carte : un aperçu avec le coût te suit, lâche pour poser à cet endroit.',
      'Épine et paroi : maintiens le doigt puis glisse, jusqu’à 8 organes sont posés le long du trajet. Un seul bouton Annuler les rend tous.',
      'Pendant un glisser, approcher le bord de l’écran fait défiler la vue. Menu, Confort, Barre rapide pour la cacher.',
    ],
  },
  {
    version: 19,
    titre: 'Coût réel du stade 4',
    date: '2026-12-04',
    points: [
      'Le stade Cortex coûte du méthane en direct, mais aussi celui que les glandes brûlent pour fabriquer son neurogel : environ 3700 en tout.',
      'Le panneau Évolution affiche ce total, ce qu’il t’en manque, et quoi faire : ouvrir plus d’évents de méthane ou couper une glande de neurogel.',
      'Au stade 3, un conseil te prévient une fois si le méthane est ce qui te retient.',
    ],
  },
  {
    version: 18,
    titre: 'Vif au doigt',
    date: '2026-12-04',
    points: [
      'Pose directe : au doigt, un toucher pousse ou pose tout de suite. Un bouton Annuler reste offert 20 secondes et rend tout.',
      'Outil Tentacule : glisse le doigt depuis ton réseau, le tracé et son prix te suivent, lâche pour pousser. Glisser depuis le vide déplace la vue.',
      'Le temps ne ralentit plus quand tu prends un outil. Le bouton Lent du bandeau remet le ralenti.',
      'Tu préfères l’ancien geste ? Menu, Confort, Au doigt : Confirmer.',
    ],
  },
  {
    version: 17,
    titre: 'Adaptations et pulsions',
    date: '2026-12-04',
    points: [
      'Tous les 4 assauts repoussés, ton essaim s’adapte : choisis une adaptation parmi deux, valable toute la planète. L’autre est perdue.',
      'Le cerveau a des pulsions : un objectif chronométré de temps en temps (tuer, absorber, capturer). Réussi, il paie en matières rares, et une série de réussites paie plus. Raté, rien ne se passe.',
      'Douze nouveaux paliers pour le milieu et la fin de partie. Le panneau Domination montre les trois paliers les plus proches.',
      'Le bilan de planète te donne un titre selon ta façon de jouer, et trois nouvelles médailles : Ascète, Sans relâche, Collectionneur.',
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
