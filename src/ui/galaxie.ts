/**
 * Carte galactique : logique pure (aucun DOM, aucun canvas). Disposition des planètes en spirale, biome et
 * boss de chaque planète, état (conquise, actuelle, voilée), records personnels par planète, caméra de la
 * carte (glisser, pincer, molette) et chronométrage du voyage de la comète de spores entre deux planètes.
 * Le dessin est dans galaxieDessin.ts, l'écran dans carteGalactique.ts. Rien ici ne touche la simulation :
 * on ne fait que lire le contenu (biomes, météo, boss).
 */
import { BOSS, HUMANS, METEO, biomeOf } from '../content/content';
import type { BossId } from '../sim/types';
import { bossOf, MECHA_ASSAUT_MIN, MECHA_STADE } from '../sim/waves';
import { regleLignes } from './regles';
import { TAP_DELAI } from './sequenceMonde';

/** Nombre de planètes montrées (la carte s'allonge si la colonie va plus loin). */
export const NB_PLANETES = 33;

const TAU = Math.PI * 2;
const borne = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const lisse = (p: number): number => { const q = borne(p); return q * q * (3 - 2 * q); };

// ------------------------------------------------------------------ disposition en spirale

/** Écart entre deux bras de la spirale, et pas entre deux planètes le long de la route (unités de carte). */
export const SPIRALE = { bras: 1.7, pas: 1.02, rayon0: 0.95 };
const K = SPIRALE.bras / TAU;

/** Angle (radians) le long de la spirale pour le rang u (1 = planète 1 ; les valeurs non entières sont sur la route). */
export function angleSpirale(u: number): number {
  const t0 = SPIRALE.rayon0 / K;
  // spirale d'Archimède r = K * angle : la longueur d'arc croît comme K * angle² / 2, d'où un pas presque constant
  return Math.sqrt(t0 * t0 + (2 * SPIRALE.pas * (u - 1)) / K);
}

export interface Point { x: number; y: number }

/** Point de la route au rang u (écrit dans `out` s'il est donné : aucune allocation). */
export function pointRoute(u: number, out?: Point): Point {
  const a = angleSpirale(u), r = K * a;
  const o = out ?? { x: 0, y: 0 };
  // la spirale part vers le haut et tourne dans le sens des aiguilles d'une montre à l'écran
  o.x = Math.cos(a - 2.2) * r;
  o.y = Math.sin(a - 2.2) * r * 0.94;
  return o;
}

/** Position de la planète n (1, 2, 3...). */
export function positionPlanete(n: number, out?: Point): Point { return pointRoute(Math.max(1, n), out); }

/** Nombre de planètes à dessiner : 33, ou une de plus que la planète actuelle si la colonie est allée plus loin. */
export function nombrePlanetes(actuelle: number): number { return Math.max(NB_PLANETES, Math.floor(actuelle) + 1); }

/** Rayon de l'amas (distance de la planète la plus lointaine au centre), pour cadrer la carte. */
export function rayonCarte(nb: number): number { return K * angleSpirale(nb) + 0.7; }

/** Rayon d'une planète sur la carte (unités de carte) : un peu de variété, stable d'une fois à l'autre. */
export function rayonPlanete(n: number): number {
  const h = (Math.imul(n, 2654435761) >>> 0) / 4294967296;
  return 0.29 + 0.1 * h;
}

// ------------------------------------------------------------------ biome, boss, état

export type { BossId };

/** Identifiant du biome de la planète n. */
export function biomePlanete(n: number): string { return biomeOf(Math.max(1, n)).id; }

/** `stade` : stade que la colonie doit avoir atteint pour que ce boss vienne (le Mécha-goliath : MECHA_STADE). */
export interface BossAttendu { id: BossId; nom: string; assaut: number; stade?: number }

/** Les boss humains attendus sur la planète n, avec le premier assaut où chacun vient (dans l'ordre d'arrivée). */
export function bossPlanete(n: number): BossAttendu[] {
  // le Mécha-goliath vient dès l'assaut qui suit le dixième, une fois le stade 4 atteint (la simulation en décide en cours de partie)
  // (il ne vient jamais juste à côté d'un autre boss du calendrier : il attend l'assaut libre suivant)
  let premier = MECHA_ASSAUT_MIN;
  while (premier < MECHA_ASSAUT_MIN + 8 && bossOf(Math.max(1, n), premier, MECHA_STADE) !== 'mecha') premier++;
  const vus: BossAttendu[] = [{ id: 'mecha', nom: HUMANS.mecha.name, assaut: premier, stade: MECHA_STADE }];
  for (let a = 1; a <= 80 && vus.length < 11; a++) {
    const b = bossOf(Math.max(1, n), a);
    if (b !== 'croiseur' && b !== 'zeppelin' && b !== 'rouleau' && b !== 'gyrodyne' && b !== 'moissonneuse' && b !== 'phare' && b !== 'pompe' && b !== 'regie' && b !== 'portique' && b !== 'excavatrice') continue;
    if (vus.some((v) => v.id === b)) continue;
    vus.push({ id: b, nom: HUMANS[b].name, assaut: a });
  }
  return vus.sort((a, b) => a.assaut - b.assaut);
}

/**
 * Parure d'une planète sur la carte, selon ses boss : une lune là où le Croiseur vient tôt (dès l'assaut 15),
 * un anneau là où le Zeppelin-forteresse rôde.
 */
export function parurePlanete(n: number): { lune: boolean; anneau: boolean } {
  return { lune: n >= BOSS.croiseurPlanet, anneau: n >= BOSS.zeppelinPlanet };
}

export type EtatPlanete = 'conquise' | 'actuelle' | 'voilee';

/**
 * État d'une planète pour la colonie qui se trouve sur `actuelle` : toutes celles d'avant sont conquises (on
 * n'essaime qu'après avoir détruit la forteresse), celles d'après sont encore voilées.
 */
export function etatPlanete(n: number, actuelle: number): EtatPlanete {
  return n < actuelle ? 'conquise' : n === actuelle ? 'actuelle' : 'voilee';
}

// ------------------------------------------------------------------ records par planète

export const GALAXIE_KEY = 'voracine.galaxie.v1';

/** Meilleure conquête d'une planète : temps (tics de jeu), assauts survécus alors, nombre de conquêtes. */
export interface RecordPlanete { tics: number; assauts: number; fois: number }
export type Records = Record<string, RecordPlanete>;

export interface Stockage { getItem(k: string): string | null; setItem(k: string, v: string): void }

function stockageDefaut(): Stockage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function lireRecords(st: Stockage | null = stockageDefaut()): Records {
  const out: Records = {};
  if (!st) return out;
  try {
    const o = JSON.parse(st.getItem(GALAXIE_KEY) || 'null') as unknown;
    if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
        const r = v as Partial<RecordPlanete> | null;
        if (!r || !(Number(k) >= 1) || typeof r.tics !== 'number' || !(r.tics > 0)) continue;
        out[String(Math.floor(Number(k)))] = { tics: r.tics, assauts: typeof r.assauts === 'number' ? r.assauts : 0, fois: typeof r.fois === 'number' && r.fois >= 1 ? r.fois : 1 };
      }
    }
  } catch { /* mémoire illisible : on repart vide */ }
  return out;
}

export function ecrireRecords(r: Records, st: Stockage | null = stockageDefaut()): void {
  if (!st) return;
  try { st.setItem(GALAXIE_KEY, JSON.stringify(r)); } catch { /* stockage plein ou bloqué */ }
}

/**
 * Note la conquête d'une planète (mutation de `r`). Vrai si c'est un nouveau record (premier temps, ou plus
 * rapide que l'ancien). Le nombre de conquêtes augmente dans tous les cas.
 */
export function noterConquete(r: Records, planete: number, tics: number, assauts: number): boolean {
  if (!(planete >= 1) || !(tics > 0)) return false;
  const k = String(Math.floor(planete));
  const avant = r[k];
  if (!avant) { r[k] = { tics, assauts: Math.max(0, assauts), fois: 1 }; return true; }
  avant.fois += 1;
  if (tics < avant.tics) { avant.tics = tics; avant.assauts = Math.max(0, assauts); return true; }
  return false;
}

/** « 43 min 12 s » (ou « 1 h 05 min »). */
export function dureeTexte(secondes: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(secondes) ? secondes : 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h > 0) return h + ' h ' + String(m).padStart(2, '0') + ' min';
  return m + ' min ' + String(r).padStart(2, '0') + ' s';
}

/** Phrase du record d'une planète, ou null s'il n'y en a pas. `tps` : tics par seconde. */
export function texteRecord(r: RecordPlanete | undefined, tps: number): string | null {
  if (!r) return null;
  return 'Conquise en ' + dureeTexte(r.tics / tps) + (r.assauts > 0 ? ', après ' + r.assauts + (r.assauts > 1 ? ' assauts' : ' assaut') : '')
    + (r.fois > 1 ? ' (' + r.fois + ' conquêtes)' : '') + '.';
}

// ------------------------------------------------------------------ fiche d'une planète

export interface FichePlanete {
  n: number;
  titre: string;
  biome: string;
  etat: EtatPlanete;
  etatTexte: string;
  desc: string;
  /** nom de la règle du biome (vide s'il n'y en a pas) et ses effets en phrases courtes */
  regle: string;
  lignes: string[];
  /** météo propre au biome : nom et effet */
  meteo: string;
  meteoDesc: string;
  boss: string[];
  /** record personnel, ou null si la planète n'a jamais été conquise sur cet appareil */
  record: string | null;
}

export interface ContexteFiche {
  /** planète où se trouve la colonie */
  actuelle: number;
  records: Records;
  tps: number;
  /** temps de jeu sur la planète actuelle (tics), pour la ligne d'état */
  ticsActuels?: number;
  /** la forteresse de la planète actuelle est tombée */
  conquiseActuelle?: boolean;
}

const premiere = (t: string): string => { const i = t.indexOf('. '); return i < 0 ? t : t.slice(0, i + 1); };

/** Tout ce que la fiche affiche pour la planète n. */
export function fichePlanete(n: number, c: ContexteFiche): FichePlanete {
  const b = biomeOf(n);
  const etat = etatPlanete(n, c.actuelle);
  const m = b.regles?.meteo;
  const boss = bossPlanete(n).map((x) => x.id === 'mecha' ? x.nom + ' (dès l’assaut ' + x.assaut + ', une fois le stade ' + x.stade + ' atteint)' : x.nom + ' (assaut ' + x.assaut + (x.id === 'zeppelin' ? ', si ta colonie est au stade 3' : '') + ')');
  const etatTexte = etat === 'conquise' ? 'Conquise : la colonie y a pris racine.'
    : etat === 'actuelle' ? (c.conquiseActuelle ? 'Ta colonie est ici. Forteresse détruite : tu peux essaimer.' : 'Ta colonie est ici' + (c.ticsActuels !== undefined && c.ticsActuels > 0 ? ', depuis ' + dureeTexte(c.ticsActuels / c.tps) + '.' : '.'))
      : n === c.actuelle + 1 ? 'Prochaine étape de l’essaimage.' : 'Encore voilée : à ' + (n - c.actuelle) + ' essaimages d’ici.';
  return {
    n, titre: 'Planète ' + n + ' : ' + b.name, biome: b.name, etat, etatTexte,
    desc: premiere(b.desc),
    regle: b.regles?.nom ?? '',
    lignes: regleLignes(b.regles).filter((l) => !l.startsWith('Météo')),
    meteo: m ? METEO[m].name : 'Aucune',
    meteoDesc: m ? premiere(METEO[m].desc) : '',
    boss,
    record: texteRecord(c.records[String(n)], c.tps),
  };
}

// ------------------------------------------------------------------ caméra de la carte

/** Vue de la carte : centre (unités de carte) et zoom (pixels par unité). */
export interface Vue { x: number; y: number; z: number }

/** Zoom qui montre toute la carte dans un écran w x h (marges comprises). */
export function zoomEntier(w: number, h: number, nb: number): number {
  const r = rayonCarte(nb);
  return Math.max(8, Math.min((w - 16) / (2 * r), (h - 120) / (2 * r * 0.94)));
}

/** L'écran est-il en portrait marqué (téléphone tenu droit) ? La carte, presque ronde, n'y occuperait qu'une bande au centre. */
export function estPortrait(w: number, h: number): boolean { return h > w * 1.25; }

/**
 * Cadrage à l'ouverture de la carte. En paysage : toute la galaxie. En portrait : le zoom remplit la hauteur
 * (les planètes ont une taille lisible, la route se suit du doigt), et la vue se place sur la colonie sans
 * jamais montrer plus de vide que de carte sur les côtés. Le bouton « Tout » rend la vue d'ensemble.
 */
export function cadrageInitial(w: number, h: number, nb: number, actuelle: number, out: Vue = { x: 0, y: 0, z: 1 }): Vue {
  const z0 = zoomEntier(w, h, nb);
  out.x = 0; out.y = 0; out.z = z0;
  if (!estPortrait(w, h)) return out;
  const r = rayonCarte(nb);
  out.z = Math.min(Math.max(z0, (h - 120) / (2 * r * 0.94)), z0 * 2.4, limitesZoom(w, h, nb).max);
  const libre = Math.max(0, r - (w - 16) / 2 / out.z);
  out.x = borne(positionPlanete(Math.max(1, Math.min(nb, actuelle))).x, -libre, libre);
  return out;
}

export function limitesZoom(w: number, h: number, nb: number): { min: number; max: number } {
  const z = zoomEntier(w, h, nb);
  return { min: z * 0.8, max: Math.max(z * 4, Math.min(w, h) * 0.9) };
}

/** Garde la vue dans ses limites : zoom borné, centre jamais hors de la carte. */
export function bornerVue(v: Vue, w: number, h: number, nb: number): Vue {
  const l = limitesZoom(w, h, nb);
  v.z = borne(v.z, l.min, l.max);
  const r = rayonCarte(nb);
  v.x = borne(v.x, -r, r);
  v.y = borne(v.y, -r, r);
  return v;
}

/** Zoom d'un facteur autour d'un point de l'écran (px, py) : ce point de la carte reste sous le doigt. */
export function zoomerAutour(v: Vue, facteur: number, px: number, py: number, w: number, h: number, nb: number): Vue {
  const wx = v.x + (px - w / 2) / v.z, wy = v.y + (py - h / 2) / v.z;
  const l = limitesZoom(w, h, nb);
  v.z = borne(v.z * facteur, l.min, l.max);
  v.x = wx - (px - w / 2) / v.z;
  v.y = wy - (py - h / 2) / v.z;
  return bornerVue(v, w, h, nb);
}

/** Planète sous le point (px, py) de l'écran, ou 0. La cible fait au moins 22 px de rayon (doigt). */
export function planeteSous(v: Vue, px: number, py: number, w: number, h: number, nb: number): number {
  const p = VQ;
  let best = 0, bd = Infinity;
  for (let n = 1; n <= nb; n++) {
    positionPlanete(n, p);
    const dx = w / 2 + (p.x - v.x) * v.z - px, dy = h / 2 + (p.y - v.y) * v.z - py;
    const d = Math.hypot(dx, dy), r = Math.max(22, rayonPlanete(n) * v.z * 1.25);
    if (d <= r && d < bd) { bd = d; best = n; }
  }
  return best;
}

// ------------------------------------------------------------------ voyage de la comète

export interface ChronoVoyage {
  /** la carte couvre entièrement le jeu : le monde peut changer dessous */
  mid: number;
  /** la comète quitte la planète conquise */
  depart: number;
  /** la comète atteint la planète suivante : son nom apparaît, le zoom commence */
  arrivee: number;
  /** le zoom est fini, fondu vers la suite (chute du cerveau ou jeu) */
  zoom: number;
  fin: number;
}

/** 5,2 s : dans la fourchette de 4 à 6 s voulue. */
export const CHRONO_VOYAGE: ChronoVoyage = { mid: 0.7, depart: 1.1, arrivee: 3.3, zoom: 4.6, fin: 5.2 };
/** Effets réduits : la carte fixe en fondu, sans comète animée ni zoom. */
export const CHRONO_VOYAGE_REDUIT: ChronoVoyage = { mid: 0.5, depart: 0.6, arrivee: 0.7, zoom: 2.3, fin: 2.8 };

export const chronoVoyage = (reduit: boolean): ChronoVoyage => (reduit ? CHRONO_VOYAGE_REDUIT : CHRONO_VOYAGE);

/** La cinématique galactique se joue-t-elle ? Elle suit l'option « Cinématique d'arrivée » de Confort. */
export function jouerVoyage(preference: string): boolean { return preference !== 'non'; }

/**
 * Temps de la séquence après un toucher à l'instant t : null s'il est ignoré (trop tôt, ou déjà en train de
 * finir) ; sinon on saute à l'arrivée (jamais avant le changement de monde), puis au fondu final.
 */
export function apresTapVoyage(t: number, c: ChronoVoyage): number | null {
  if (t < TAP_DELAI) return null;
  if (t < c.arrivee) return c.arrivee;
  if (t < c.zoom) return c.zoom;
  return null;
}

/**
 * Temps de la séquence après « Passer » (Échap, Espace, Entrée ou bouton) : null si c'est trop tôt ou si le fondu final
 * est déjà lancé ; sinon le zoom final. Le changement de monde (`mid`) n'est jamais sauté, la boucle le fait toujours.
 */
export function apresPasserVoyage(t: number, c: ChronoVoyage): number | null {
  if (t < TAP_DELAI) return null;
  if (t < c.zoom) return c.zoom;
  return null;
}

/** Avancement de la comète entre les deux planètes (0 à 1), départ et arrivée en douceur. */
export function progresComete(t: number, c: ChronoVoyage): number {
  return lisse((t - c.depart) / Math.max(0.001, c.arrivee - c.depart));
}

/** Opacité de la carte : fondu d'entrée sur le jeu, pleine pendant le voyage. */
export function opaciteCarte(t: number, c: ChronoVoyage): number { return borne(t / Math.max(0.001, c.mid - 0.1)); }

/** Fondu final (0 à 1) vers la suite. */
export function fonduFinal(t: number, c: ChronoVoyage): number { return borne((t - c.zoom) / Math.max(0.001, c.fin - c.zoom)); }

/** Zoom vers la planète d'arrivée (0 à 1). En réduit : aucun zoom. */
export function progresZoom(t: number, c: ChronoVoyage, reduit: boolean): number {
  if (reduit) return 0;
  const p = borne((t - c.arrivee) / Math.max(0.001, c.fin - c.arrivee));
  return p * p * p;
}

/** Marque de la colonie sur la planète quittée (0 à 1) : elle finit de s'étendre avant le départ. */
export function marqueDepart(t: number, c: ChronoVoyage, reduit: boolean): number {
  return reduit ? 1 : lisse(t / Math.max(0.001, c.depart));
}

/**
 * Vue de la carte pendant le voyage de la planète `de` à la suivante (écrit dans `out`). La caméra cadre les
 * deux planètes, suit la comète, puis plonge vers l'arrivée.
 */
const VA: Point = { x: 0, y: 0 }, VB: Point = { x: 0, y: 0 }, VQ: Point = { x: 0, y: 0 };
export function vueVoyage(t: number, c: ChronoVoyage, de: number, w: number, h: number, reduit: boolean, out: Vue): Vue {
  const a = positionPlanete(de, VA), b = positionPlanete(de + 1, VB);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const large = Math.min(w, h) / (d * 3.4);
  const p = reduit ? 0.5 : progresComete(t, c);
  // la caméra reste entre la corde et la route : elle accompagne la comète sans la coller
  const q = pointRoute(de + p, VQ);
  const cx = (a.x + (b.x - a.x) * p) * 0.5 + q.x * 0.5, cy = (a.y + (b.y - a.y) * p) * 0.5 + q.y * 0.5;
  const zz = progresZoom(t, c, reduit);
  const plein = (Math.hypot(w, h) * 0.75) / rayonPlanete(de + 1);
  out.z = large * Math.pow(plein / large, zz);
  const k = lisse(zz * 2.5);
  out.x = cx + (b.x - cx) * k;
  out.y = cy + (b.y - cy) * k;
  return out;
}

/** Planète visée par une touche de la carte au clavier : suivante ou précédente (bornées), première (Début), dernière (Fin) ; null pour une autre touche. */
export function planeteVoisine(touche: string, courante: number, nb: number): number | null {
  const bornee = (n: number): number => Math.max(1, Math.min(nb, n));
  switch (touche) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': return bornee(courante + 1);
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': return bornee(courante - 1);
    case 'Home': return 1;
    case 'End': return nb;
    default: return null;
  }
}
