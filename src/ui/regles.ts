/**
 * Textes des règles de la simulation (sim-03, sim-06, sim-08) : biome, caractère de la colonie,
 * météo, héritage. Logique pure, sans DOM : le HUD, le panneau Domination, le bilan et le codex
 * s'en servent. Tout est en français, sans tiret long.
 */
import { CRISTAL, EVOLUTIONS, GLACE, METEO, METEO_WARN, TOXIQUE, VOLCAN, biomeOf } from '../content/content';
import { eclipseCompte } from '../sim/eclipse';
import type { BiomeRules, CaractereDef } from '../content/content';
import { legacyOf } from '../sim/evolution';
import { biomeRules, traitOf } from '../sim/scale';
import { swarmPreview } from '../sim/planet';
import { TPS } from '../sim/types';
import type { GameState, MeteoId } from '../sim/types';

const pct = (m: number): number => Math.round(Math.abs(m - 1) * 100);
const fois = (m: number): string => (Number.isInteger(m) ? String(m) : String(m).replace('.', ','));

/** Les règles d'un biome en phrases courtes, une par effet. */
export function regleLignes(r: BiomeRules | undefined): string[] {
  const out: string[] = [];
  if (!r) return out;
  if (r.humanSpeed !== undefined && r.humanSpeed !== 1) out.push('Humains à pied ' + pct(r.humanSpeed) + ' % ' + (r.humanSpeed < 1 ? 'plus lents.' : 'plus rapides.'));
  if (r.growth !== undefined && r.growth !== 1) out.push('Tes tentacules poussent ' + pct(r.growth) + ' % ' + (r.growth < 1 ? 'moins vite.' : 'plus vite.'));
  if (r.fungus !== undefined && r.fungus !== 1) out.push('Mycéliums : ' + pct(r.fungus) + ' % ' + (r.fungus < 1 ? 'de moins.' : 'de plus.'));
  if (r.fauna !== undefined && r.fauna !== 1) out.push('Faune ' + fois(r.fauna) + ' fois ' + (r.fauna > 1 ? 'plus nombreuse.' : 'moins nombreuse.'));
  if (r.oreYield !== undefined && r.oreYield !== 1) out.push('Gisements : ' + pct(r.oreYield) + ' % de minerai ' + (r.oreYield > 1 ? 'en plus.' : 'en moins.'));
  if (r.bastionHp !== undefined && r.bastionHp !== 1) out.push('Bastions : ' + pct(r.bastionHp) + ' % de vie ' + (r.bastionHp > 1 ? 'en plus.' : 'en moins.'));
  if (r.regrow !== undefined && r.regrow !== 1) out.push('Les arbres repoussent ' + fois(r.regrow) + ' fois plus vite.');
  if (r.devour !== undefined && r.devour > 0) out.push('La forêt ronge les branches de nodule qui ne transportent rien.');
  if (r.ichor !== undefined && r.ichor !== 1) out.push('Veines d’ichor ' + fois(r.ichor) + ' fois plus riches.');
  if (r.froid !== undefined && r.froid !== 1) out.push('Grand froid : tes tentacules poussent ' + pct(r.froid) + ' % ' + (r.froid < 1 ? 'moins vite' : 'plus vite') + ' hors du tapis.');
  if (r.glace === true) out.push('Sur la glace, les humains à pied filent ' + pct(GLACE.vitesse) + ' % plus vite mais ratent ' + Math.round(GLACE.rate * 100) + ' % de leurs tirs.');
  if (r.lave === true) out.push('Les coulées de lave sont infranchissables pour tout le monde et brûlent les humains et les tentacules qui les longent.');
  if (r.chaleur === true) out.push('Chaleur : les organes à moins de ' + VOLCAN.chaleur.rayon + ' tuiles de la lave produisent ' + pct(VOLCAN.chaleur.prod) + ' % de plus, mais perdent lentement des points de vie.');
  if (r.vase === true) out.push('Vase : les humains à pied avancent ' + Math.round((1 - TOXIQUE.vase.humain) * 100) + ' % moins vite sur la vase, tes créatures au sol ' + Math.round((1 - TOXIQUE.vase.creature) * 100) + ' % moins vite. Des bulles de gaz éclatent en nuages toxiques : les humains y perdent des points de vie, ta colonie y résiste.');
  if (r.brouillard === true) out.push('Brouillard bas : la portée de tir des humains à pied baisse jusqu’à ' + Math.round(TOXIQUE.brume.reduc * 100) + ' % dans les nappes les plus épaisses.');
  if (r.resonance === true) out.push('Résonance : toutes les ' + Math.round(CRISTAL.grappe.periode[0] / TPS) + ' à ' + Math.round(CRISTAL.grappe.periode[1] / TPS) + ' s, chaque grappe de cristaux libère un éclat qui blesse d’un coup (' + CRISTAL.grappe.humain + ' PV) les humains à pied à moins de ' + String(CRISTAL.grappe.rayon).replace('.', ',') + ' tuiles. Ta colonie y résiste.');
  if (r.meteo !== undefined) out.push('Météo : ' + METEO[r.meteo].name + '.');
  return out;
}

/** Règle forte du biome de la planète en cours : titre et phrases (titre vide : prairie, aucune règle). */
export function reglesDuBiome(state: GameState): { nom: string; lignes: string[] } {
  const r = biomeRules(state);
  return { nom: r.nom ?? '', lignes: regleLignes(r) };
}

/** Caractère de la colonie de la planète en cours (null planète 1) : nom et description. */
export function caractereActuel(state: GameState): { nom: string; desc: string } | null {
  const t = traitOf(state);
  return t ? { nom: t.name, desc: t.desc } : null;
}

export interface Apercu {
  planete: number;
  biome: { nom: string; desc: string; regle: string; lignes: string[] };
  caractere: { nom: string; desc: string } | null;
  bastions: number;
}

/** Aperçu de la planète suivante pour l'écran d'essaimage (biome, règle, caractère, bastions). */
export function apercuEssaimage(state: GameState): Apercu {
  const p = swarmPreview(state);
  const b = biomeOf(p.planet);
  return {
    planete: p.planet,
    biome: { nom: p.biome.name, desc: premierePhrase(p.biome.desc), regle: b.regles?.nom ?? '', lignes: regleLignes(b.regles) },
    caractere: p.trait ? { nom: p.trait.name, desc: p.trait.desc } : null,
    bastions: p.bastions,
  };
}

/** La première phrase d'un texte (les règles du biome sont détaillées à part, en liste). */
export function premierePhrase(t: string): string {
  const m = /^.*?[.!?](?=\s|$)/.exec(t.trim());
  return m ? m[0] : t;
}

/**
 * Annonce d'arrivée sur une nouvelle planète : règle du biome et caractère de la colonie, avec leur effet en une phrase.
 * `court` pour la notification, `long` pour le journal. Null si la planète n'a ni règle ni caractère.
 */
export function annonceArrivee(state: GameState): { court: string; long: string } | null {
  const rb = reglesDuBiome(state);
  const tr = caractereActuel(state);
  let nomBiome = '';
  try { nomBiome = biomeOf(state.planet || 1).name; } catch { nomBiome = ''; }
  const court: string[] = [];
  const long: string[] = [];
  if (rb.nom) {
    const l0 = rb.lignes.find((l) => !l.startsWith('Météo'));
    const effet = l0 ? ' ' + l0 : '';
    court.push((nomBiome ? nomBiome + ' : ' : '') + rb.nom + '.' + effet);
    long.push('Règle du biome, ' + (nomBiome ? nomBiome + ' : ' : '') + rb.nom + '.' + effet);
  }
  if (tr) {
    const effet = premierePhrase(tr.desc);
    court.push('Colonie : ' + tr.nom + '. Détails au Journal.');
    long.push('Colonie humaine : ' + tr.nom + '. ' + effet);
  }
  if (!court.length) return null;
  return { court: court.join(' '), long: long.join(' ') };
}

/** Une ligne par caractère possible (codex). */
export const caracteresTexte = (cs: CaractereDef[]): [string, string][] => cs.map((c): [string, string] => [c.name, c.desc]);

// ------------------------------------------------------------ météo
const COURT: Record<MeteoId, string> = { poussiere: 'Poussière', cendres: 'Cendres', crue: 'Crue', orage: 'Orage', blizzard: 'Blizzard', eruption: 'Éruption', miasmes: 'Miasmes' };
const EFFET: Record<MeteoId, string> = {
  poussiere: 'portées réduites, rien ne vole.',
  cendres: 'tout pousse au ralenti, les morts rendent double.',
  crue: 'les humains pataugent, l’eau porte plus vite.',
  orage: 'la foudre frappe au hasard, les humains voient moins loin.',
  blizzard: 'plus personne ne voit loin, les humains ralentissent.',
  eruption: 'des bombes de lave tombent, une ombre rouge les annonce.',
  miasmes: 'brouillard épais, les nuages de gaz durent plus longtemps.',
};

export interface MeteoBadge { etat: 'annonce' | 'actif'; kind: MeteoId | 'meteores' | 'eclipse'; text: string; title: string }

/** Le badge du HUD : un épisode en cours (« Poussière 38 s ») ou annoncé (« Poussière dans 12 s »), sinon null. */
export function meteoBadge(state: GameState): MeteoBadge | null {
  return badgeEpisode(state) ?? badgePluie(state) ?? badgeEclipse(state);
}

/** Badge de l'éclipse : « Éclipse dans 24 s » pendant l'annonce, « Éclipse 41 s » pendant qu'elle dure, sinon null. */
export function badgeEclipse(state: GameState): MeteoBadge | null {
  const c = eclipseCompte(state);
  if (c === null) return null;
  const titre = 'Éclipse. La lumière tombe comme la nuit : les noctules se réveillent, les humains allument leurs lumières et les soldats tirent leurs fusées éclairantes. Tout revient au jour ensuite.';
  return c.etat === 'annonce'
    ? { etat: 'annonce', kind: 'eclipse', text: 'Éclipse dans ' + c.s + ' s', title: titre }
    : { etat: 'actif', kind: 'eclipse', text: 'Éclipse ' + c.s + ' s', title: titre };
}

/** Badge de la Pluie de météores : « Météores dans 12 s » pendant l'annonce, « Météores 24 s » pendant la pluie, sinon null. */
export function badgePluie(state: GameState): MeteoBadge | null {
  const cur = state.meteores?.cur;
  if (cur === undefined) return null;
  const titre = 'Pluie de météores. Une ombre grossit 2 s avant chaque impact ; chaque impact laisse un fragment céleste à relier avant les humains.';
  if (cur.phase === 'annonce') {
    const s = Math.max(1, Math.ceil((cur.startAt - state.tick) / TPS));
    return { etat: 'annonce', kind: 'meteores', text: 'Météores dans ' + s + ' s', title: titre };
  }
  const s = Math.max(1, Math.ceil((cur.endAt - state.tick) / TPS));
  return { etat: 'actif', kind: 'meteores', text: 'Météores ' + s + ' s', title: titre };
}

function badgeEpisode(state: GameState): MeteoBadge | null {
  const w = state.weather;
  if (w === undefined) return null;
  const def = METEO[w.kind];
  if (def === undefined) return null;
  if (state.tick < w.until) {
    const s = Math.max(1, Math.ceil((w.until - state.tick) / TPS));
    return { etat: 'actif', kind: w.kind, text: COURT[w.kind] + ' ' + s + ' s', title: def.name + ' en cours. ' + def.desc };
  }
  if (w.next > state.tick && w.next - state.tick <= METEO_WARN) {
    const s = Math.max(1, Math.ceil((w.next - state.tick) / TPS));
    return { etat: 'annonce', kind: w.kind, text: COURT[w.kind] + ' dans ' + s + ' s', title: def.name + ' annoncée. ' + def.desc };
  }
  return null;
}

/** Message de niveau bas pour un événement météo (annonce, début, fin) : court, une phrase. */
export function meteoMessage(kind: MeteoId, phase: 'annonce' | 'debut' | 'fin'): string {
  const def = METEO[kind];
  const nom = def ? def.name : String(kind);
  if (phase === 'annonce') return nom + ' dans ' + Math.round(METEO_WARN / TPS) + ' s.';
  if (phase === 'debut') return nom + ' : ' + (EFFET[kind] ?? '');
  return nom + ' terminée.';
}

/** Couleur du voile de rendu d'un épisode (très léger). */
export const VOILE: Record<MeteoId, string> = {
  poussiere: 'rgba(196, 146, 84, 0.13)',
  cendres: 'rgba(130, 120, 136, 0.15)',
  crue: 'rgba(70, 130, 180, 0.10)',
  orage: 'rgba(28, 38, 64, 0.2)',
  blizzard: 'rgba(226, 238, 250, 0.22)',
  eruption: 'rgba(190, 52, 24, 0.11)',
  miasmes: 'rgba(110, 150, 70, 0.16)',
};

/**
 * Part du voile de météo gardée selon la nuit (0 : plein jour, 1 : nuit noire). De nuit la scène est sombre : le même
 * voile y pèserait bien plus qu'en plein jour, jusqu'à noyer la lave et les bombes d'une éruption.
 */
export function attenuationVoile(nuit: number): number {
  const n = Number.isFinite(nuit) ? Math.max(0, Math.min(1, nuit)) : 0;
  return 1 - 0.65 * n;
}

// ------------------------------------------------------------ héritage
const nomEvo = (id: string): string => EVOLUTIONS.find((e) => e.id === id)?.name ?? id;

/** Message d'un lot d'évolutions héritées réveillées : un seul pour tout le lot. */
export function heritageMessage(ids: string[]): { court: string; long: string } | null {
  const u = [...new Set(ids)];
  if (!u.length) return null;
  const noms = u.map(nomEvo);
  return {
    court: u.length === 1 ? 'Héritage réveillé : ' + noms[0] + '.' : 'Héritage réveillé : ' + u.length + ' évolutions.',
    long: 'Héritage réveillé : ' + noms.join(', ') + '.',
  };
}

export interface HeritageVue {
  /** héritées mais pas encore réveillées (il manque un stade ou un prérequis) */
  attente: string[];
  /** ce que l'essaimage emporterait maintenant : évolutions, puis niveaux répétables */
  emporte: string[];
}

/** L'héritage de la planète en cours, pour Domination et le bilan. */
export function heritageVue(state: GameState): HeritageVue {
  const l = legacyOf(state);
  const emporte = l.legacy.map(nomEvo);
  for (const id of Object.keys(l.legacyLevels)) emporte.push(nomEvo(id) + ' (niveau ' + l.legacyLevels[id] + ')');
  return { attente: (state.legacy ?? []).map(nomEvo), emporte };
}

/** « A, B et 2 autres » : liste courte pour une ligne de bilan. */
export function listeCourte(noms: string[], max = 3): string {
  if (noms.length <= max) return noms.join(', ');
  const n = noms.length - max;
  return noms.slice(0, max).join(', ') + ' et ' + n + (n > 1 ? ' autres' : ' autre');
}
