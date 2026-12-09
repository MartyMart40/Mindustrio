/**
 * Hauts faits : petits défis débloqués en jouant, gardés d'une partie à l'autre.
 * Les tests sont purs et ne font que lire l'état. La mémoire vit dans localStorage,
 * à part de la sauvegarde de la partie : un haut fait débloqué le reste.
 */
import { ARCHE, ESCADRILLE, HAUTS_FAITS_BASE as BASE, HAUTS_FAITS_NEUFS as NEUFS, KRAKEN, METEORES, NUEEMERE, RUCHE, TEMPETE, biomeOf } from '../content/content';
import { escadrilleComplete } from '../sim/escadrille';
import { conquestStatus } from '../sim/planet';
import { TPS } from '../sim/types';
import type { GameState } from '../sim/types';

export interface HautFait {
  id: string;
  nom: string;
  description: string;
  test: (s: GameState) => boolean;
  /** Progression chiffrée (valeur actuelle sur objectif), montrée sur les hauts faits pas encore débloqués ; absente : haut fait tout ou rien. */
  progres?: (s: GameState) => { val: number; max: number };
}

/** Icône de chaque haut fait (un signe typographique, jamais un émoji) ; les familles partagent un motif. */
const ICONES: Record<string, string> = {
  'premier-arbre': '❦', 'premier-fer': '◆', 'premier-animal': '☼', 'premiere-epine': '✶', 'stade-racine': '❦', 'mutation': '✺',
  'biomasse-10000': '❀', 'glandes-20': '⚙', 'animaux-50': '☼', 'assaut-5': '⛨', 'assaut-10': '⛨', 'boss-mecha': '♜', 'boss-croiseur': '✈',
  'boss-zeppelin': '✈', 'humains-500': '✖', 'avant-poste': '⚔', 'ganglion-vite': '↯', 'stade-cortex': '✦', 'premier-bastion': '⚔',
  'planete-conquise': '◉', 'segments-1000': '❈', 'organes-50': '✚', 'arbre-monde': '❦', 'pillard': '⛟', 'chasseur-etoiles': '★',
  'ciel-peuple': '☁', 'arche-des-cieux': '⌂', 'dragon-des-cieux': '∞', 'seigneur-des-orages': 'ϟ', 'maitresse-des-essaims': '❋',
  'seigneur-des-abysses': '≋', 'escadrille': '➤', 'creatures-30': '❃',
  'sous-la-banniere': '⚑', 'un-drapeau-par-nid': '⚑', 'seigneur-de-la-vase': '≈', 'respire-un-bon-coup': '☁', 'infirmiere-des-nuees': '✚',
  'colere-du-ciel': 'ϟ', 'tir-au-pigeon': '↟', 'zen-sous-les-balles': '◧',
  'chasse-de-nuit': '☾', 'ombre-mortelle': '◗', 'aube-au-complet': '☀', 'grande-nichee': '❂', 'derniere-lueur': '✧', 'pluie-de-filaments': '⌇', 'piege-a-lumiere': '❉', 'soleil-noir': '●', 'eclat-fatal': '◈', 'fin-du-brouillage': '⌁',
};
/** Icône d'un haut fait (par défaut une étoile). */
export const iconeHautFait = (id: string): string => ICONES[id] ?? '✦';

const fmt = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
const compteur = (val: number | undefined, max: number): { val: number; max: number } => ({ val: Math.min(max, Math.floor(val ?? 0)), max });
const couveusesDrapeau = (s: GameState): number => { let n = 0; for (const o of s.organs.values()) if (o.drapeau !== undefined) n++; return n; };
const maraisConquis = (s: GameState): boolean => biomeOf(s.planet || 1).id === 'toxique' && conquete(s).conquered;
const assautsReplies = (s: GameState): number => { const v = s.ui?.assautsReplie; return typeof v === 'number' && Number.isFinite(v) ? v : 0; };

export const HAUTS_FAITS_KEY = 'voracine.hautsFaits';

const countOrgan = (s: GameState, type: string): number => {
  let n = 0;
  for (const o of s.organs.values()) if ((o.type as string) === type) n++;
  return n;
};
const conquete = (s: GameState): { bastions: number; conquered: boolean } => {
  try { const c = conquestStatus(s); return { bastions: c.bastions, conquered: c.conquered }; } catch { return { bastions: 0, conquered: false }; }
};
const survecu = (s: GameState, n: number): boolean => s.waves.number > n + 1 || (s.waves.number === n + 1 && s.waves.phase === 'calme');

export const HAUTS_FAITS: HautFait[] = [
  { id: 'premier-arbre', nom: 'Première racine', description: 'Relie un tentacule à un bosquet d’arbres.', test: (s) => { for (const g of s.segments.values()) if (g.rooted) return true; return s.stats.absorbed.biomasse > 0; } },
  { id: 'premier-fer', nom: 'Goût du métal', description: 'Absorbe ton premier fer.', test: (s) => s.stats.absorbed.minerai_fer > 0 || s.stats.absorbed.fer > 0 },
  { id: 'premier-animal', nom: 'Chasseur', description: 'Dévore un animal.', test: (s) => s.stats.animalsEaten > 0 },
  { id: 'premiere-epine', nom: 'Hérissé', description: 'Pose ta première épine.', test: (s) => countOrgan(s, 'epine') > 0 },
  { id: 'stade-racine', nom: 'Les pieds dans la terre', description: 'Atteins le stade Racine.', test: (s) => s.evo.stage >= 2 },
  { id: 'mutation', nom: 'Ça mute', description: 'Acquiers une mutation sans fin.', test: (s) => Object.keys(s.evo.levels).some((k) => (s.evo.levels[k] || 0) > 0) },
  { id: 'biomasse-10000', nom: 'Gros appétit', description: 'Absorbe ' + fmt(BASE.biomasse) + ' de biomasse en tout.', test: (s) => s.stats.absorbed.biomasse >= BASE.biomasse, progres: (s) => compteur(s.stats.absorbed.biomasse, BASE.biomasse) },
  { id: 'glandes-20', nom: 'Usine vivante', description: 'Fais pousser ' + BASE.glandes + ' glandes en même temps.', test: (s) => countOrgan(s, 'glande') >= BASE.glandes, progres: (s) => compteur(countOrgan(s, 'glande'), BASE.glandes) },
  { id: 'animaux-50', nom: 'Fin gourmet', description: 'Dévore ' + BASE.animaux + ' animaux.', test: (s) => s.stats.animalsEaten >= BASE.animaux, progres: (s) => compteur(s.stats.animalsEaten, BASE.animaux) },
  { id: 'assaut-5', nom: 'Tenir bon', description: 'Survis à l’assaut ' + BASE.assautMoyen + '.', test: (s) => survecu(s, BASE.assautMoyen) },
  { id: 'assaut-10', nom: 'Titan terrassé', description: 'Survis à l’assaut ' + BASE.assautGrand + '.', test: (s) => survecu(s, BASE.assautGrand) },
  { id: 'boss-mecha', nom: 'Goliath à terre', description: 'Terrasse un Mécha-goliath.', test: (s) => (s.bossSlain ?? []).includes('mecha') },
  { id: 'boss-rouleau', nom: 'Soupape grillée', description: 'Abats un Rouleau-forge.', test: (s) => (s.bossSlain ?? []).includes('rouleau') },
  { id: 'boss-phare', nom: 'Lumière éteinte', description: 'Abats une Tour-phare.', test: (s) => (s.bossSlain ?? []).includes('phare') },
  { id: 'boss-portique', nom: 'Grue à terre', description: 'Abats un Portique-largueur.', test: (s) => (s.bossSlain ?? []).includes('portique') },
  { id: 'boss-excavatrice', nom: 'Benne renversée', description: 'Abats une Excavatrice-pilleuse.', test: (s) => (s.bossSlain ?? []).includes('excavatrice') },
  { id: 'boss-regie', nom: 'Onde coupée', description: 'Abats une Régie-antenne.', test: (s) => (s.bossSlain ?? []).includes('regie') },
  { id: 'boss-pompe', nom: 'Cuve percée', description: 'Abats une Pompe-vampire.', test: (s) => (s.bossSlain ?? []).includes('pompe') },
  { id: 'boss-moissonneuse', nom: 'Réseau bouclé', description: 'Abats une Moissonneuse-trancheuse.', test: (s) => (s.bossSlain ?? []).includes('moissonneuse') },
  { id: 'boss-gyrodyne', nom: 'Hélice brisée', description: 'Abats un Gyrodyne-faucheur.', test: (s) => (s.bossSlain ?? []).includes('gyrodyne') },
  { id: 'boss-croiseur', nom: 'Ciel dégagé', description: 'Abats un Croiseur aérien.', test: (s) => (s.bossSlain ?? []).includes('croiseur') },
  { id: 'boss-zeppelin', nom: 'Ciel dégagé, pour de bon', description: 'Abats un Zeppelin-forteresse.', test: (s) => (s.bossSlain ?? []).includes('zeppelin') },
  { id: 'humains-500', nom: 'Moissonneur', description: 'Tue ' + BASE.humains + ' humains.', test: (s) => s.stats.humansKilled >= BASE.humains, progres: (s) => compteur(s.stats.humansKilled, BASE.humains) },
  { id: 'avant-poste', nom: 'Premier sang', description: 'Détruis un avant-poste humain.', test: (s) => s.stats.outpostsDestroyed > 0 },
  { id: 'ganglion-vite', nom: 'Éclair', description: 'Atteins le stade Ganglion avant ' + BASE.ganglionMinutes + ' minutes de jeu.', test: (s) => s.evo.stage >= 3 && s.tick / TPS < BASE.ganglionMinutes * 60 },
  { id: 'stade-cortex', nom: 'Esprit supérieur', description: 'Atteins le stade Cortex.', test: (s) => s.evo.stage >= 4 },
  { id: 'premier-bastion', nom: 'Brèche', description: 'Détruis ton premier bastion.', test: (s) => conquete(s).bastions >= 1 || (s.planet || 1) > 1 },
  { id: 'planete-conquise', nom: 'Un monde à toi', description: 'Conquiers une planète.', test: (s) => conquete(s).conquered || (s.planet || 1) > 1 },
  { id: 'segments-1000', nom: 'Toile immense', description: 'Étends ton réseau à ' + BASE.segments + ' segments.', test: (s) => s.segments.size >= BASE.segments, progres: (s) => compteur(s.segments.size, BASE.segments) },
  { id: 'organes-50', nom: 'Corps complet', description: 'Fais vivre ' + BASE.organes + ' organes en même temps.', test: (s) => s.organs.size >= BASE.organes, progres: (s) => compteur(s.organs.size, BASE.organes) },
  { id: 'arbre-monde', nom: 'Arbre-monde dressé', description: 'Achève l’Arbre-monde, la merveille du stade 4.', test: (s) => (s.arbre?.acheves ?? 0) > 0 },
  { id: 'pillard', nom: 'Pillard', description: 'Détruis tous les camions d’un convoi de ravitaillement.', test: (s) => (s.convoi?.pillages ?? 0) > 0 },
  { id: 'chasseur-etoiles', nom: 'Chasseur d’étoiles', description: 'Relie ' + METEORES.hautFait + ' fragments célestes tombés d’une pluie de météores.', test: (s) => (s.meteores?.relies ?? 0) >= METEORES.hautFait },
  { id: 'ciel-peuple', nom: 'Ciel peuplé', description: 'Déplace une ruche flottante à plus de ' + RUCHE.hautFait + ' tuiles de sa souche.', test: (s) => (s.rucheLoin ?? 0) > RUCHE.hautFait },
  { id: 'arche-des-cieux', nom: 'Arche des cieux', description: 'Pose un organe à plus de ' + ARCHE.hautFait + ' tuiles du cerveau grâce à l’Arche volante.', test: (s) => (s.archeLoin ?? 0) > ARCHE.hautFait },
  { id: 'dragon-des-cieux', nom: 'Dragon des cieux', description: 'Fais éclore le Serpent céleste, la méga-bibitte ultime.', test: (s) => (s.megasEclos ?? []).includes('serpent') },
  { id: 'seigneur-des-orages', nom: 'Seigneur des orages', description: 'Tue ' + TEMPETE.hautFait + ' humains par la foudre de la Reine des tempêtes.', test: (s) => (s.foudroyes ?? 0) >= TEMPETE.hautFait, progres: (s) => compteur(s.foudroyes, TEMPETE.hautFait) },
  { id: 'maitresse-des-essaims', nom: 'Maîtresse des essaims', description: 'Largue ' + NUEEMERE.hautFait + ' bibittes avec la Nuée-mère.', test: (s) => (s.nueeLarguees ?? 0) >= NUEEMERE.hautFait, progres: (s) => compteur(s.nueeLarguees, NUEEMERE.hautFait) },
  { id: 'seigneur-des-abysses', nom: 'Seigneur des abysses', description: 'Entraîne ' + KRAKEN.hautFait + ' humains sous l’eau avec le Kraken des lacs.', test: (s) => (s.krakenNoyes ?? 0) >= KRAKEN.hautFait, progres: (s) => compteur(s.krakenNoyes, KRAKEN.hautFait) },
  { id: 'escadrille', nom: 'Escadrille', description: 'Aie en même temps ' + ESCADRILLE.hautFait.frelon + ' frelons, ' + ESCADRILLE.hautFait.irisee + ' libellules irisées et ' + ESCADRILLE.hautFait.scarabee + ' scarabées-bombardiers.', test: escadrilleComplete },
  { id: 'sous-la-banniere', nom: 'Sous la bannière', description: 'Fais tomber un bastion ou une forteresse avec un drapeau de ralliement posé à moins de ' + NEUFS.ralliementDistance + ' tuiles.', test: (s) => (s.ralliementChutes ?? 0) >= 1 },
  { id: 'un-drapeau-par-nid', nom: 'Un drapeau par nid', description: 'Aie en même temps ' + NEUFS.couveuses + ' drapeaux de couveuse posés.', test: (s) => couveusesDrapeau(s) >= NEUFS.couveuses, progres: (s) => compteur(couveusesDrapeau(s), NEUFS.couveuses) },
  { id: 'seigneur-de-la-vase', nom: 'Seigneur de la vase', description: 'Conquiers une planète Marais toxique.', test: maraisConquis },
  { id: 'respire-un-bon-coup', nom: 'Respire un bon coup', description: 'Tue ' + NEUFS.gaz + ' humains avec les nuages de gaz du Marais toxique.', test: (s) => (s.gazTues ?? 0) >= NEUFS.gaz, progres: (s) => compteur(s.gazTues, NEUFS.gaz) },
  { id: 'infirmiere-des-nuees', nom: 'Infirmière des nuées', description: 'Rends ' + NEUFS.soins + ' points de vie à ta colonie avec les Méduses célestes.', test: (s) => (s.soinsCeleste ?? 0) >= NEUFS.soins, progres: (s) => compteur(s.soinsCeleste, NEUFS.soins) },
  { id: 'colere-du-ciel', nom: 'Colère du ciel', description: 'Foudroie ' + NEUFS.foudre + ' humains avec la Reine des tempêtes.', test: (s) => (s.foudroyes ?? 0) >= NEUFS.foudre, progres: (s) => compteur(s.foudroyes, NEUFS.foudre) },
  { id: 'tir-au-pigeon', nom: 'Tir au pigeon', description: 'Abats ' + NEUFS.lance + ' volants humains avec des Lance-ciel.', test: (s) => (s.lancesAbattus ?? 0) >= NEUFS.lance, progres: (s) => compteur(s.lancesAbattus, NEUFS.lance) },
  { id: 'zen-sous-les-balles', nom: 'Zen sous les balles', description: 'Survis à un assaut entier sans jamais déplier l’interface repliée.', test: (s) => assautsReplies(s) >= 1 },
  { id: 'chasse-de-nuit', nom: 'Chasse de nuit', description: 'Tue ' + NEUFS.noctuleTues + ' humains avec tes noctules.', test: (s) => (s.noctuleTues ?? 0) >= NEUFS.noctuleTues, progres: (s) => compteur(s.noctuleTues, NEUFS.noctuleTues) },
  { id: 'ombre-mortelle', nom: 'Ombre mortelle', description: 'Tue ' + NEUFS.noctuleOmbre + ' humains avec tes noctules alors qu’ils étaient seuls et loin de toute lumière.', test: (s) => (s.noctuleOmbre ?? 0) >= NEUFS.noctuleOmbre, progres: (s) => compteur(s.noctuleOmbre, NEUFS.noctuleOmbre) },
  { id: 'aube-au-complet', nom: 'Aube au complet', description: 'Traverse une nuit entière sans perdre une seule noctule, avec au moins ' + NEUFS.nuitNoctules + ' noctules au lever du jour.', test: (s) => (s.nuitsIntactes ?? 0) >= 1 },
  { id: 'grande-nichee', nom: 'Grande nichée', description: 'Fais éclore ' + NEUFS.noctuleEclos + ' noctules dans tes Perchoirs.', test: (s) => (s.noctuleEclos ?? 0) >= NEUFS.noctuleEclos, progres: (s) => compteur(s.noctuleEclos, NEUFS.noctuleEclos) },
  { id: 'derniere-lueur', nom: 'Dernière lueur', description: 'Abats ' + NEUFS.tireursEteints + ' lance-filets pendant qu’une fusée éclairante brûle au-dessus d’eux.', test: (s) => (s.tireursEteints ?? 0) >= NEUFS.tireursEteints, progres: (s) => compteur(s.tireursEteints, NEUFS.tireursEteints) },
  { id: 'pluie-de-filaments', nom: 'Pluie de filaments', description: 'Abats ' + NEUFS.vessieAbattus + ' volants humains avec les filaments de tes Vessies-sentinelles.', test: (s) => (s.vessieAbattus ?? 0) >= NEUFS.vessieAbattus, progres: (s) => compteur(s.vessieAbattus, NEUFS.vessieAbattus) },
  { id: 'piege-a-lumiere', nom: 'Piège à lumière', description: 'Tue ' + NEUFS.fanalTues + ' humains attirés par la lueur d’un Fanal allumé.', test: (s) => (s.fanalTues ?? 0) >= NEUFS.fanalTues, progres: (s) => compteur(s.fanalTues, NEUFS.fanalTues) },
  { id: 'soleil-noir', nom: 'Soleil noir', description: 'Tue ' + NEUFS.eclipseTues + ' humains pendant les éclipses.', test: (s) => (s.eclipseTues ?? 0) >= NEUFS.eclipseTues, progres: (s) => compteur(s.eclipseTues, NEUFS.eclipseTues) },
  { id: 'eclat-fatal', nom: 'Éclat fatal', description: 'Tue ' + NEUFS.cristalTues + ' humains avec l’éclat des grappes de la Caverne de cristal.', test: (s) => (s.cristalTues ?? 0) >= NEUFS.cristalTues, progres: (s) => compteur(s.cristalTues, NEUFS.cristalTues) },
  { id: 'fin-du-brouillage', nom: 'Fin du brouillage', description: 'Abats ' + NEUFS.brouilleursAbattus + ' Brouilleurs.', test: (s) => (s.brouilleursAbattus ?? 0) >= NEUFS.brouilleursAbattus, progres: (s) => compteur(s.brouilleursAbattus, NEUFS.brouilleursAbattus) },
  { id: 'creatures-30', nom: 'Grouillement', description: 'Réunis ' + BASE.creatures + ' créatures en vie.', test: (s) => s.creatures.size >= BASE.creatures, progres: (s) => compteur(s.creatures.size, BASE.creatures) },
];

// ---------------------------------------------------------------- mémoire

/** Les hauts faits débloqués : id vers date (AAAA-MM-JJ). */
export type Memoire = Record<string, string>;

/** Ce dont la mémoire a besoin du stockage (localStorage, ou un faux dans les tests). */
export interface Stockage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function stockageDefaut(): Stockage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function lireMemoire(st: Stockage | null = stockageDefaut()): Memoire {
  const out: Memoire = {};
  if (!st) return out;
  try {
    const raw = st.getItem(HAUTS_FAITS_KEY);
    if (!raw) return out;
    const o = JSON.parse(raw) as unknown;
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o as Record<string, unknown>)) if (typeof v === 'string') out[k] = v;
  } catch { /* mémoire illisible : on repart vide */ }
  return out;
}

export function ecrireMemoire(m: Memoire, st: Stockage | null = stockageDefaut()): void {
  if (!st) return;
  try { st.setItem(HAUTS_FAITS_KEY, JSON.stringify(m)); } catch { /* stockage plein ou bloqué */ }
}

/** Date du jour, AAAA-MM-JJ (heure locale). */
export function dateDuJour(d: Date = new Date()): string {
  const p = (n: number): string => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/**
 * Passe les hauts faits en revue : ajoute à `memoire` ceux que l'état vient d'atteindre
 * (avec la date) et rend la liste des nouveaux. Ne touche pas à l'état.
 */
export function verifier(s: GameState, memoire: Memoire, date: string = dateDuJour()): HautFait[] {
  const neufs: HautFait[] = [];
  if (s.bac !== undefined) return neufs; // bac à sable : les hauts faits ne comptent pas (et ne s'écrivent pas)
  for (const hf of HAUTS_FAITS) {
    if (memoire[hf.id]) continue;
    let ok = false;
    try { ok = hf.test(s); } catch { ok = false; }
    if (ok) { memoire[hf.id] = date; neufs.push(hf); }
  }
  return neufs;
}
