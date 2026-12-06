/**
 * Hauts faits : petits défis débloqués en jouant, gardés d'une partie à l'autre.
 * Les tests sont purs et ne font que lire l'état. La mémoire vit dans localStorage,
 * à part de la sauvegarde de la partie : un haut fait débloqué le reste.
 */
import { ARCHE, ESCADRILLE, KRAKEN, METEORES, NUEEMERE, RUCHE, TEMPETE } from '../content/content';
import { escadrilleComplete } from '../sim/escadrille';
import { conquestStatus } from '../sim/planet';
import { TPS } from '../sim/types';
import type { GameState } from '../sim/types';

export interface HautFait {
  id: string;
  nom: string;
  description: string;
  test: (s: GameState) => boolean;
}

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
  { id: 'biomasse-10000', nom: 'Gros appétit', description: 'Absorbe 10 000 de biomasse en tout.', test: (s) => s.stats.absorbed.biomasse >= 10000 },
  { id: 'glandes-20', nom: 'Usine vivante', description: 'Fais pousser 20 glandes en même temps.', test: (s) => countOrgan(s, 'glande') >= 20 },
  { id: 'animaux-50', nom: 'Fin gourmet', description: 'Dévore 50 animaux.', test: (s) => s.stats.animalsEaten >= 50 },
  { id: 'assaut-5', nom: 'Tenir bon', description: 'Survis à l’assaut 5.', test: (s) => survecu(s, 5) },
  { id: 'assaut-10', nom: 'Titan terrassé', description: 'Survis à l’assaut 10.', test: (s) => survecu(s, 10) },
  { id: 'boss-mecha', nom: 'Goliath à terre', description: 'Terrasse un Mécha-goliath.', test: (s) => (s.bossSlain ?? []).includes('mecha') },
  { id: 'boss-croiseur', nom: 'Ciel dégagé', description: 'Abats un Croiseur aérien.', test: (s) => (s.bossSlain ?? []).includes('croiseur') },
  { id: 'boss-zeppelin', nom: 'Ciel dégagé, pour de bon', description: 'Abats un Zeppelin-forteresse.', test: (s) => (s.bossSlain ?? []).includes('zeppelin') },
  { id: 'humains-500', nom: 'Moissonneur', description: 'Tue 500 humains.', test: (s) => s.stats.humansKilled >= 500 },
  { id: 'avant-poste', nom: 'Premier sang', description: 'Détruis un avant-poste humain.', test: (s) => s.stats.outpostsDestroyed > 0 },
  { id: 'ganglion-vite', nom: 'Éclair', description: 'Atteins le stade Ganglion avant 15 minutes de jeu.', test: (s) => s.evo.stage >= 3 && s.tick / TPS < 15 * 60 },
  { id: 'stade-cortex', nom: 'Esprit supérieur', description: 'Atteins le stade Cortex.', test: (s) => s.evo.stage >= 4 },
  { id: 'premier-bastion', nom: 'Brèche', description: 'Détruis ton premier bastion.', test: (s) => conquete(s).bastions >= 1 || (s.planet || 1) > 1 },
  { id: 'planete-conquise', nom: 'Un monde à toi', description: 'Conquiers une planète.', test: (s) => conquete(s).conquered || (s.planet || 1) > 1 },
  { id: 'segments-1000', nom: 'Toile immense', description: 'Étends ton réseau à 1000 segments.', test: (s) => s.segments.size >= 1000 },
  { id: 'organes-50', nom: 'Corps complet', description: 'Fais vivre 50 organes en même temps.', test: (s) => s.organs.size >= 50 },
  { id: 'arbre-monde', nom: 'Arbre-monde dressé', description: 'Achève l’Arbre-monde, la merveille du stade 4.', test: (s) => (s.arbre?.acheves ?? 0) > 0 },
  { id: 'pillard', nom: 'Pillard', description: 'Détruis tous les camions d’un convoi de ravitaillement.', test: (s) => (s.convoi?.pillages ?? 0) > 0 },
  { id: 'chasseur-etoiles', nom: 'Chasseur d’étoiles', description: 'Relie 5 fragments célestes tombés d’une pluie de météores.', test: (s) => (s.meteores?.relies ?? 0) >= METEORES.hautFait },
  { id: 'ciel-peuple', nom: 'Ciel peuplé', description: 'Déplace une ruche flottante à plus de ' + RUCHE.hautFait + ' tuiles de sa souche.', test: (s) => (s.rucheLoin ?? 0) > RUCHE.hautFait },
  { id: 'arche-des-cieux', nom: 'Arche des cieux', description: 'Pose un organe à plus de ' + ARCHE.hautFait + ' tuiles du cerveau grâce à l’Arche volante.', test: (s) => (s.archeLoin ?? 0) > ARCHE.hautFait },
  { id: 'dragon-des-cieux', nom: 'Dragon des cieux', description: 'Fais éclore le Serpent céleste, la méga-bibitte ultime.', test: (s) => (s.megasEclos ?? []).includes('serpent') },
  { id: 'seigneur-des-orages', nom: 'Seigneur des orages', description: 'Tue ' + TEMPETE.hautFait + ' humains par la foudre de la Reine des tempêtes.', test: (s) => (s.foudroyes ?? 0) >= TEMPETE.hautFait },
  { id: 'maitresse-des-essaims', nom: 'Maîtresse des essaims', description: 'Largue ' + NUEEMERE.hautFait + ' bibittes avec la Nuée-mère.', test: (s) => (s.nueeLarguees ?? 0) >= NUEEMERE.hautFait },
  { id: 'seigneur-des-abysses', nom: 'Seigneur des abysses', description: 'Entraîne ' + KRAKEN.hautFait + ' humains sous l’eau avec le Kraken des lacs.', test: (s) => (s.krakenNoyes ?? 0) >= KRAKEN.hautFait },
  { id: 'escadrille', nom: 'Escadrille', description: 'Aie en même temps ' + ESCADRILLE.hautFait.frelon + ' frelons, ' + ESCADRILLE.hautFait.irisee + ' libellules irisées et ' + ESCADRILLE.hautFait.scarabee + ' scarabées-bombardiers.', test: escadrilleComplete },
  { id: 'creatures-30', nom: 'Grouillement', description: 'Réunis 30 créatures en vie.', test: (s) => s.creatures.size >= 30 },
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
