/**
 * Boss humains côté interface : barre de vie du haut de l'écran, annonces, alertes (logique pure, sans DOM).
 * Le Mécha-goliath et le Croiseur aérien viennent de BOSS (content.ts) ; la simulation décide de leur calendrier.
 */
import { BOSS, estBoss, CREATURES, HUMANS, ITEMS, MEDUSE, ORGANS } from '../content/content';
import { bossDe, bossOf, MECHA_ASSAUT_MIN, MECHA_STADE } from '../sim/waves';
import { branchesFragiles } from '../sim/tentacles';
import { phareExposee, phareLanterneVive } from '../sim/phare';
import { pompePlafondMatiere, pompeRemplissage } from '../sim/pompe';
import { regieAntenneVive, regieRepliee } from '../sim/regie';
import { portiqueDecharge, portiqueFronts } from '../sim/portique';
import { excavatriceBourree, excavatriceCible, excavatriceCreuse, excavatriceRemplissage } from '../sim/excavatrice';
import { estNuit } from '../sim/noctule';
import { TPS } from '../sim/types';
import type { Cost, GameState, HumanId, Pt } from '../sim/types';
import { ROULEAU_GUIDE } from './rouleauGuide';

/** Humains de l'assaut encore à abattre, boss exclus (la barre du boss les compte à part) : file d'attente et vivants, 0 hors assaut. Pur. */
export function humainsRestantsHorsBoss(state: GameState): number {
  if (state.waves.phase !== 'assaut') return 0;
  let n = 0;
  for (const t of state.waves.queue) if (!estBoss(t)) n++;
  for (const h of state.humans.values()) if (!estBoss(h.type)) n++;
  return n;
}

/** Vrai pour un type de boss. */
export function estBossType(id: HumanId): boolean { return estBoss(id); }

export interface BossBarre {
  type: HumanId;
  nom: string;
  /** vie restante, de 0 à 1 */
  frac: number;
  /** vie restante en pourcentage entier (1 tant qu'il vit) */
  pct: number;
  /** autres boss présents en même temps */
  autres: number;
  /** vrai sous 25 % de vie */
  critique: boolean;
  /** Zeppelin : vie de chaque nacelle, de 0 (détruite) à 1 ; vide pour les autres boss. */
  nacelles: number[];
  /** Rouleau-forge : phase du cycle (« blindé » ou « soupape ouverte ») ; Gyrodyne-faucheur : sa phase ; Tour-phare : « faisceau allumé », « lanterne exposée » ou « lanterne brisée » ; vide pour les autres boss. */
  etat: string;
  /** Pompe-vampire : remplissage de la cuve, de 0 (vide) à 1 (pleine) ; null pour les autres boss. */
  cuve: number | null;
}

/** Gyrodyne-faucheur : mot affiché dans la barre selon sa phase (0 approche, 1 alerte, 2 passe, 3 stationnaire, 4 retrait, 5 départ). */
const ETAT_GYRODYNE = ['approche', 'passe annoncée', 'mitraille', 'plane sur le cerveau', 'hors de portée', 'repart'];

/** Moissonneuse-trancheuse : mot affiché dans la barre selon son état (cd3 : 0 en chasse, 2 scie surchauffée, 3 départ ; goal : branche visée). */
function etatMoissonneuse(h: { cd3?: number; goal?: number; drops?: number }): string {
  if (h.cd3 === 2) return 'scie surchauffée';
  if (h.cd3 === 3) return 'repart';
  if ((h.drops ?? 0) >= BOSS.moissonneuse.coupesMinute) return 'scie bloquée';
  return h.goal !== undefined && h.goal >= 0 ? 'vise une branche' : 'cherche une branche';
}

/** Tour-phare : mot affiché dans la barre selon son état (cd3 : 0 faisceau allumé, 1 lanterne surchauffée, 3 départ ; nac[0] : vie de la lanterne ; goal : fanal capté). */
function etatPhare(h: { cd3?: number; nac?: number[]; goal?: number }): string {
  if (h.cd3 === 3) return 'repart';
  if (!phareLanterneVive(h)) return 'lanterne brisée';
  if (phareExposee(h)) return 'lanterne exposée';
  return h.goal !== undefined && h.goal > 0 ? 'faisceau capté par un fanal' : 'faisceau allumé';
}

/** Régie-antenne : mot affiché dans la barre selon son état (cd3 : 0 antenne déployée, 1 antenne repliée pour recharger, 3 départ ; nac[0] : vie de l'antenne). */
function etatRegie(h: { cd3?: number; nac?: number[] }): string {
  if (h.cd3 === 3) return 'repart';
  if (!regieAntenneVive(h)) return 'antenne brisée';
  if (regieRepliee(h)) return 'antenne repliée';
  return 'antenne déployée';
}

/** Portique-largueur : mot affiché dans la barre selon son état (cd3 : 0 chargé, 1 déchargé et exposé, 3 départ ; pts : points de largage annoncés au sol). */
function etatPortique(h: { cd3?: number; pts?: number[]; drops?: number }): string {
  if (h.cd3 === 3) return 'repart';
  if (portiqueDecharge(h)) return 'déchargé, exposé';
  return h.pts !== undefined ? 'largage dans quelques secondes : ' + portiqueFronts(h.drops ?? 0) + ' fronts' : 'chargé, blindé';
}

/** Excavatrice-pilleuse : mot affiché dans la barre selon son état (cd3 : 0 en route, 1 elle creuse, 2 roue bourrée, 3 départ ; goal : 1 une racine visée). */
function etatExcavatrice(h: { cd3?: number; goal?: number }): string {
  if (h.cd3 === 3) return 'repart';
  if (excavatriceBourree(h)) return 'roue bourrée, exposée';
  if (excavatriceCreuse(h)) return 'creuse, blindée';
  return h.goal === 1 ? 'vise une racine' : 'cherche une racine';
}

/** Pompe-vampire : mot affiché dans la barre selon son état (cd3 : 0 en route, 1 plantée : elle aspire, 2 cuve pleine, 3 départ). */
function etatPompe(h: { cd3?: number }): string {
  return h.cd3 === 1 ? 'aspire ton stock' : h.cd3 === 2 ? 'cuve pleine' : h.cd3 === 3 ? 'repart' : 'en route';
}

/** Boss à afficher dans la barre d'en haut : le plus costaud des boss vivants, ou null. Pur. */
export function bossBarre(state: GameState): BossBarre | null {
  let best: { type: HumanId; hp: number; maxHp: number; nac?: number[]; etat: string; cuve: number | null } | null = null;
  let n = 0;
  for (const h of state.humans.values()) {
    if (h.hp <= 0 || !estBossType(h.type)) continue;
    n++;
    if (best === null || h.maxHp > best.maxHp || (h.maxHp === best.maxHp && h.hp > best.hp)) best = { type: h.type, hp: h.hp, maxHp: h.maxHp, nac: h.nac, etat: h.type === 'rouleau' ? (h.cd3 === 1 ? 'soupape ouverte' : 'blindé') : h.type === 'gyrodyne' ? ETAT_GYRODYNE[h.cd3 ?? 0] ?? '' : h.type === 'moissonneuse' ? etatMoissonneuse(h) : h.type === 'phare' ? etatPhare(h) : h.type === 'pompe' ? etatPompe(h) : h.type === 'regie' ? etatRegie(h) : h.type === 'portique' ? etatPortique(h) : h.type === 'excavatrice' ? etatExcavatrice(h) : '', cuve: h.type === 'pompe' ? (h.cuve === undefined ? 0 : pompeRemplissage(h)) : h.type === 'excavatrice' ? excavatriceRemplissage(h) : null };
  }
  if (best === null) return null;
  const frac = Math.max(0, Math.min(1, best.maxHp > 0 ? best.hp / best.maxHp : 0));
  const nacelles = best.nac === undefined ? [] : best.nac.map((v) => Math.max(0, Math.min(1, v / Math.max(1, best.maxHp * (best.type === 'phare' ? BOSS.phare.lanterne : best.type === 'regie' ? BOSS.regie.antenne : BOSS.zeppelin.nacelleHp)))));
  return { type: best.type, nom: HUMANS[best.type].name, frac, pct: Math.max(1, Math.ceil(frac * 100)), autres: n - 1, critique: frac < 0.25, nacelles, etat: best.etat, cuve: best.cuve };
}

/**
 * Prochain assaut de boss à partir de l'assaut courant (inclus s'il est en calme), ou null s'il n'y en a pas dans les 40 prochains.
 * Le boss de l'assaut annoncé est celui décidé par la simulation ; les suivants sont prévus d'après le stade actuel. `sansMecha` :
 * saute le Mécha-goliath ; `sansRouleau` : saute les boss d'épreuve (Rouleau-forge, Gyrodyne-faucheur, Moissonneuse-trancheuse, Tour-phare, Pompe-vampire, Régie-antenne, Portique-largueur). Pur.
 */
export function bossProchain(state: GameState, sansMecha = false, sansRouleau = false): { boss: HumanId; assaut: number } | null {
  const w = state.waves;
  const from = w.phase === 'assaut' ? w.number + 1 : w.number;
  for (let n = from; n < from + 40; n++) {
    const b = bossDe(state, n);
    if (b !== null && !(sansMecha && b === 'mecha') && !(sansRouleau && (b === 'rouleau' || b === 'gyrodyne' || b === 'moissonneuse' || b === 'phare' || b === 'pompe' || b === 'regie' || b === 'portique' || b === 'excavatrice'))) return { boss: b, assaut: n };
  }
  return null;
}

/** Nombre d'assauts avant le premier boss à partir duquel le préavis est donné. */
export const PREAVIS_BOSS_ASSAUTS = 3;

/**
 * Premier assaut où un boss peut venir sur une planète : le Mécha-goliath, dès l'assaut qui suit le dixième, une fois la
 * colonie au stade MECHA_STADE (l'assaut 10 est ordinaire). Pur.
 */
export function premierBoss(planet: number): { boss: HumanId; assaut: number } {
  // il ne vient jamais juste à côté d'un autre boss du calendrier (la Pompe-vampire de l'assaut 10 le repousse à l'assaut 12 dès la planète 4)
  // (dès la planète 3, l'Excavatrice-pilleuse tient l'assaut 12 et le Croiseur le 15 : le premier assaut libre est le 17)
  for (let n = MECHA_ASSAUT_MIN; n < MECHA_ASSAUT_MIN + 8; n++) if (bossOf(planet, n, MECHA_STADE) === 'mecha') return { boss: 'mecha', assaut: n };
  return { boss: 'mecha', assaut: MECHA_ASSAUT_MIN };
}

/**
 * Préavis du premier Mécha-goliath : texte à montrer une seule fois (identifiant `id`), ou null.
 * Donné quand l'assaut annoncé `numero` est l'un des PREAVIS_BOSS_ASSAUTS derniers avant le premier assaut où il peut venir,
 * tant qu'il n'est pas venu (`mechaDone`). Au stade 4 ou plus il vient à l'assaut suivant ; avant, dès l'assaut qui suit
 * l'arrivée au stade 4. Pur.
 */
export function preavisBoss(planet: number, stade: number, numero: number, mechaDone = false, vu: (id: string) => boolean = () => false): { id: string; texte: string } | null {
  // Excavatrice-pilleuse : l'épreuve de la récolte sous pression, trois assauts avant, avec la parade à poser
  const Ex = BOSS.excavatrice;
  if (Ex.force === 0 && bossOf(planet, Ex.assaut) === 'excavatrice' && numero < Ex.assaut && numero >= Ex.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:excavatrice:' + planet)) {
    return { id: 'boss-preavis:excavatrice:' + planet, texte: 'Une ' + HUMANS.excavatrice.name + ' viendra à l’assaut ' + Ex.assaut + ' : elle ne vise pas ton cerveau mais ta récolte. Elle se plante sur tes racines, entre ' + Ex.proche + ' et ' + Ex.portee + ' tuiles du cerveau, et tout ce qu’elles récoltent part dans sa benne. Pose dès maintenant quelques épines près des racines de cette zone, ou garde une meute prête à sortir (drapeau de ralliement) : sa roue se bourre toutes les ' + Math.round((Ex.creuse + Ex.bourrage) / TPS) + ' s, et elle encaisse alors bien plus.' };
  }
  // Portique-largueur : l'épreuve des plusieurs fronts, trois assauts avant, avec la parade à poser
  const Pq = BOSS.portique;
  if (Pq.force === 0 && bossOf(planet, Pq.assaut) === 'portique' && numero < Pq.assaut && numero >= Pq.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:portique:' + planet)) {
    return { id: 'boss-preavis:portique:' + planet, texte: 'Un ' + HUMANS.portique.name + ' viendra à l’assaut ' + Pq.assaut + ' : il largue des escouades sur plusieurs côtés de ton cerveau à la fois (' + Pq.fronts + ' fronts, puis jusqu’à ' + Pq.frontsMax + '), à ' + Pq.anneau + ' tuiles environ. Des anneaux rouges au sol annoncent chaque point ' + Math.round(Pq.marque / TPS) + ' s avant. Garde des défenses sur tous les côtés, plutôt qu’un seul gros bloc, et une meute prête à courir où il faut : vide, le portique s’arrête et s’expose.' };
  }
  // Régie-antenne : l'épreuve du drapeau de ralliement et des postures, trois assauts avant, avec la parade à poser
  const Rg = BOSS.regie;
  if (Rg.force === 0 && bossOf(planet, Rg.assaut) === 'regie' && numero < Rg.assaut && numero >= Rg.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:regie:' + planet)) {
    return { id: 'boss-preavis:regie:' + planet, texte: 'Une ' + HUMANS.regie.name + ' brouillera l’assaut ' + Rg.assaut + ' : antenne déployée, elle coupe le drapeau de ralliement et les postures de tes créatures dans un cercle de ' + Rg.rayon + ' tuiles autour d’elle (le cercle bleu au sol). Pose ton drapeau de ralliement (outil Ralliement) HORS de ce cercle pour regrouper la meute, puis lance-la sur la Régie quand son antenne se replie pour recharger : elle s’arrête et s’expose. Tes défenses fixes ne sont pas brouillées.' };
  }
  // Rouleau-forge : le tout premier boss, annoncé trois assauts avant (son id est propre à la planète)
  const R = BOSS.rouleau;
  if (R.force === 0 && bossOf(planet, R.assaut) === 'rouleau' && numero < R.assaut && numero >= R.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:rouleau:' + planet)) {
    return { id: 'boss-preavis:rouleau:' + planet, texte: 'Un ' + HUMANS.rouleau.name + ' accompagnera l’assaut ' + R.assaut + ' : pose ' + ROULEAU_GUIDE.epines + ' épines' + (stade >= (ORGANS.paroi.stage || 1) ? ' et ' + ROULEAU_GUIDE.parois + ' parois' : '') + ' du côté de l’attaque, et frappe quand sa soupape s’ouvre.' };
  }
  // Moissonneuse-trancheuse : l'épreuve du réseau, trois assauts avant ; pendant ces assauts les branches fragiles sont marquées en orange sur la carte
  const M = BOSS.moissonneuse;
  if (M.force === 0 && M.assauts[planet] !== undefined && bossOf(planet, M.assauts[planet]) === 'moissonneuse' && numero < M.assauts[planet] && numero >= M.assauts[planet] - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:moissonneuse:' + planet)) {
    return { id: 'boss-preavis:moissonneuse:' + planet, texte: 'Une ' + HUMANS.moissonneuse.name + ' tranchera ton réseau à l’assaut ' + M.assauts[planet] + ' : boucle ton réseau. Une branche unique qui nourrit beaucoup d’organes est sa cible : double-la par un second tentacule qui la touche d’un autre côté, et pose des défenses le long des branches. Les branches fragiles sont marquées en orange.' };
  }
  // Tour-phare : l'épreuve de la nuit et du Fanal, trois assauts avant, avec la parade à poser
  const T = BOSS.phare;
  if (T.force === 0 && bossOf(planet, T.assaut) === 'phare' && numero < T.assaut && numero >= T.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:phare:' + planet)) {
    const fanal = stade >= ORGANS.fanal.stage ? 'Pose un Fanal (Défense) sur sa route' : 'Vise le stade ' + ORGANS.fanal.stage + ' pour le Fanal (Défense), ta meilleure parade';
    return { id: 'boss-preavis:phare:' + planet, texte: 'Une ' + HUMANS.phare.name + ' éclairera l’assaut ' + T.assaut + ' : son faisceau révèle et fragilise les organes qu’il touche, et ses soldats frappent plus fort dans la lumière. ' + fanal + ' : de nuit, un Fanal allumé capte son faisceau et l’arrête (de jour il reste inerte). Sinon, abats sa lanterne quand elle surchauffe (faisceau éteint).' };
  }
  // Gyrodyne-faucheur : première épreuve antiaérienne, trois assauts avant, avec la parade à poser
  const G = BOSS.gyrodyne;
  if (G.force === 0 && bossOf(planet, G.assaut) === 'gyrodyne' && numero < G.assaut && numero >= G.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:gyrodyne:' + planet)) {
    const ciel = stade >= ORGANS.lanceciel.stage ? ', et un lance-ciel (Défense) dès que tu peux' : '';
    return { id: 'boss-preavis:gyrodyne:' + planet, texte: 'Un ' + HUMANS.gyrodyne.name + ' survolera l’assaut ' + G.assaut + ' : un hélicoptère que seule ta défense antiaérienne peut toucher. Pose dès maintenant 2 ou 3 aiguillons près du cerveau' + ciel + '. Sans cela il fauchera tes tentacules et repartira sans mal.' };
  }
  // Pompe-vampire : l'épreuve de l'économie, trois assauts avant : défendre pour l'abattre vite, garder un revenu solide, savoir ce qu'on risque
  const Pv = BOSS.pompe;
  if (Pv.force === 0 && bossOf(planet, Pv.assaut) === 'pompe' && numero < Pv.assaut && numero >= Pv.assaut - PREAVIS_BOSS_ASSAUTS && !vu('boss-preavis:pompe:' + planet)) {
    return { id: 'boss-preavis:pompe:' + planet, texte: 'Une ' + HUMANS.pompe.name + ' viendra à l’assaut ' + Pv.assaut + ' : plantée à ' + Pv.plante + ' tuiles du cerveau, elle aspire ton stock (au plus ' + Math.round(Pv.plafond * 100) + ' % de ta biomasse, de ton fer et de ta chitine, jamais jusqu’à la famine). Renforce ta défense autour du cerveau pour l’abattre vite : sa cuve te rend alors ' + Math.round(Pv.rendu * 100) + ' % de ce qu’elle a pris. Garde un revenu solide : une réserve bien fournie encaisse la perte, et le surplus inutile vaut mieux dépensé en organes avant son arrivée.' };
  }
  const p = premierBoss(planet);
  if (mechaDone || numero >= p.assaut || numero < p.assaut - PREAVIS_BOSS_ASSAUTS || vu('boss-preavis:' + planet)) return null;
  const nom = HUMANS[p.boss].name;
  const texte = stade < MECHA_STADE
    ? 'Un ' + nom + ' viendra à l’assaut qui suivra ton arrivée au stade ' + MECHA_STADE + ' : vise le stade ' + MECHA_STADE + ' et garde des créatures en réserve.'
    : 'Un ' + nom + ' accompagnera l’assaut ' + p.assaut + ' : garde des créatures en réserve.';
  return { id: 'boss-preavis:' + planet, texte };
}

/** Phrase d'annonce d'un boss, pour le panneau Assaut et la notification. */
export function bossAnnonce(boss: HumanId, assaut: number): string {
  if (boss === 'excavatrice') return 'Assaut ' + assaut + ' : l’Excavatrice-pilleuse approche. Épreuve : ta récolte sous pression. Elle se plante sur tes racines (la racine visée est encadrée de jaune) et détourne leur récolte vers sa benne : sors la défendre, et frappe quand sa roue se bourre.';
  if (boss === 'portique') return 'Assaut ' + assaut + ' : le Portique-largueur approche. Épreuve : plusieurs fronts à la fois. Des anneaux rouges annoncent où ses conteneurs tombent autour de ton cerveau : tiens tous les côtés, et frappe-le quand il est vide.';
  if (boss === 'regie') return 'Assaut ' + assaut + ' : la Régie-antenne approche. Épreuve : le drapeau de ralliement et les postures. Elle brouille tes créatures dans un grand cercle bleu et coordonne son escorte : regroupe ta meute avec un drapeau hors du cercle, et frappe quand l’antenne se replie.';
  if (boss === 'pompe') return 'Assaut ' + assaut + ' : la Pompe-vampire approche. Épreuve : ton économie. Elle se plante près du cerveau et aspire ton stock vers sa cuve (jauge verte) : abats-la avant que la cuve soit pleine pour en récupérer l’essentiel.';
  if (boss === 'phare') return 'Assaut ' + assaut + ' : la Tour-phare approche. Épreuve : la nuit et le Fanal. Son faisceau révèle et fragilise ce qu’il éclaire ; un Fanal allumé le détourne, et sa lanterne s’expose quand elle surchauffe : tire dessus.';
  if (boss === 'moissonneuse') return 'Assaut ' + assaut + ' : la Moissonneuse-trancheuse approche. Épreuve : ton réseau de tentacules. Elle tranche les branches sans second chemin (trait rouge sur sa cible) : boucle ton réseau et défends tes branches.';
  if (boss === 'gyrodyne') return 'Assaut ' + assaut + ' : le Gyrodyne-faucheur approche. Épreuve : ta première défense antiaérienne. Il fauche en passes (ligne rouge au sol), seuls aiguillons et lance-ciel l’atteignent.';
  if (boss === 'rouleau') return 'Assaut ' + assaut + ' : le Rouleau-forge approche. Épreuve : tiens un second anneau de défense, et concentre tout ton tir quand sa soupape s’ouvre.';
  if (boss === 'zeppelin') return 'Assaut ' + assaut + ' : le Zeppelin-forteresse approche. Tapis de bombes, parachutistes et projecteur : seul le ciel peut l’atteindre. Détruis d’abord ses nacelles.';
  if (boss === 'mecha') return 'Assaut ' + assaut + ' : le Mécha-goliath approche. Son canon abat un organe par tir, de très loin. Abats-le de près.';
  return 'Assaut ' + assaut + ' : le Croiseur aérien approche. Il largue des soldats et bombarde une ligne. Seules tes défenses antiaériennes l’atteignent.';
}

/** Résumé d'un boss pour la ligne d'état du panneau Assaut. */
export function bossResume(boss: HumanId): string {
  if (boss === 'excavatrice') return 'l’Excavatrice-pilleuse pille ta récolte : elle va de racine en racine (cadre jaune au sol), de plus en plus près du cerveau. Meute sur elle quand sa roue se bourre ; abattue, sa benne te rend tout.';
  if (boss === 'portique') return 'le Portique-largueur mène la charge : il lâche des escouades sur plusieurs côtés à la fois (anneaux rouges au sol). Défends tous les côtés, puis meute sur lui quand il est vide.';
  if (boss === 'regie') return 'la Régie-antenne mène la charge : son antenne brouille drapeau et postures dans le cercle bleu. Ralliement hors du cercle, puis meute sur elle quand l’antenne se replie.';
  if (boss === 'pompe') return 'la Pompe-vampire mène la charge : elle se plante et aspire ton stock par un tuyau vert jusqu’au cerveau. Abats-la avant que sa cuve soit pleine.';
  if (boss === 'phare') return 'la Tour-phare mène la charge : son faisceau balaie tes organes et renforce l’escorte. Un Fanal allumé le détourne ; abats la lanterne quand elle surchauffe.';
  if (boss === 'moissonneuse') return 'la Moissonneuse-trancheuse mène la charge : elle vise et tranche tes branches les plus fragiles (trait rouge au sol). Un second chemin les sauve.';
  if (boss === 'gyrodyne') return 'le Gyrodyne-faucheur mène la charge : passes de mitraillage sur une ligne rouge, puis il plane sur le cerveau. Seule ta défense antiaérienne le touche.';
  if (boss === 'rouleau') return 'le Rouleau-forge mène la charge : il écrase tout sur sa route, blindé, sauf quand sa soupape siffle.';
  if (boss === 'zeppelin') return 'le Zeppelin-forteresse mène la charge : bombes en tapis, parachutistes, projecteur. Seuls les tirs aériens le touchent.';
  return boss === 'mecha'
    ? 'le Mécha-goliath mène la charge : son canon abat un organe par tir, de très loin.'
    : 'le Croiseur aérien mène la charge : il largue des soldats et bombarde une ligne.';
}

/** Conseil court d'affrontement, affiché une fois. */
export function bossConseil(boss: HumanId): string {
  if (boss === 'excavatrice') return 'L’Excavatrice-pilleuse ne tire pas, ne détruit rien et ne s’approche jamais du cerveau : elle vise ta récolte. Elle roule vers la racine la plus proche d’elle (entre ' + BOSS.excavatrice.proche + ' et ' + BOSS.excavatrice.portee + ' tuiles du cerveau), encadrée de quatre équerres jaunes au sol, puis vers d’autres racines, toujours plus près du cerveau. Roue baissée (' + Math.round(BOSS.excavatrice.creuse / TPS) + ' s), elle creuse, blindée (' + Math.round(BOSS.excavatrice.blinde * 100) + ' % des dégâts) : les racines dans le cercle hachuré (' + BOSS.excavatrice.rayon + ' tuiles) ne te livrent plus rien, leur récolte part dans sa benne (jauge sous sa barre). Puis sa roue se bourre ' + Math.round(BOSS.excavatrice.bourrage / TPS) + ' s : flèche relevée, trappe ouverte, triangles rouges pointés vers elle, elle subit ' + Math.round(BOSS.excavatrice.ouvert * 100) + ' % des dégâts. Envoie ta meute à ce moment (drapeau de ralliement sur elle), et pose des épines près de tes racines. Abattue, sa benne te rend tout ; sinon elle repart avec, après ' + Math.round(BOSS.excavatrice.tenue / TPS) + ' s.';
  if (boss === 'portique') return 'Le Portique-largueur roule vers ton cerveau jusqu’à ' + BOSS.portique.arret + ' tuiles, sans jamais le toucher ni tirer. Chargé (' + Math.round(BOSS.portique.charge / TPS) + ' s), il est blindé : il ne subit que ' + Math.round(BOSS.portique.blinde * 100) + ' % des dégâts. ' + Math.round(BOSS.portique.marque / TPS) + ' s avant d’ouvrir ses conteneurs, des anneaux rouges marquent au sol, sur un cercle de ' + BOSS.portique.anneau + ' tuiles autour de ton cerveau, les points de largage : ' + BOSS.portique.fronts + ' fronts d’abord, jusqu’à ' + BOSS.portique.frontsMax + ' ensuite. Une escouade de ' + BOSS.portique.soldats + ' soldats et ' + BOSS.portique.incinerateurs + ' incinérateur débarque à chaque point (un marcheur de plus dès le ' + (BOSS.portique.marcheurDes + 1) + 'e largage). Puis le portique, vide, s’arrête ' + Math.round(BOSS.portique.decharge / TPS) + ' s et subit ' + Math.round(BOSS.portique.ouvert * 100) + ' % des dégâts (anneau rouge autour de lui) : c’est la fenêtre. Contre-jeu : des défenses sur tous les côtés du cerveau plutôt qu’un seul bloc, ton drapeau de ralliement déplacé vers le front le plus chargé, et ta meute lancée sur lui quand il est vide.';
  if (boss === 'regie') return 'La Régie-antenne roule vers ton cerveau jusqu’à ' + BOSS.regie.arret + ' tuiles, sans jamais le toucher. Antenne déployée (' + Math.round(BOSS.regie.deploie / 30) + ' s), elle brouille les phéromones dans un cercle de ' + BOSS.regie.rayon + ' tuiles : tes créatures qui y entrent oublient le drapeau de ralliement et les postures de leur couveuse (retour à la Chasse simple) et ses humains y frappent ' + Math.round((BOSS.regie.bonus - 1) * 100) + ' % plus fort, ordres coordonnés (traits bleus). Tes défenses fixes ne sont pas brouillées. Puis l’antenne se replie ' + Math.round(BOSS.regie.recharge / 30) + ' s pour recharger : plus de brouillage, la Régie s’arrête et s’expose (anneau rouge). Tant que l’antenne tient, la coque ne subit que ' + Math.round(BOSS.regie.fuite * 100) + ' % des dégâts, et ' + Math.round(BOSS.regie.fuiteRepli * 100) + ' % pendant la recharge. Contre-jeu : plante le drapeau de ralliement hors du cercle (les créatures s’y regroupent), puis lance la meute dessus quand l’antenne se replie ; abats l’antenne pour couper le brouillage pour de bon.';
  if (boss === 'pompe') return 'La Pompe-vampire ne tire pas : elle roule jusqu’à ' + BOSS.pompe.plante + ' tuiles du cerveau, se plante et aspire une fois par seconde une part de ton stock (biomasse, fer, chitine) vers sa cuve de verre, un long tuyau vert la reliant au cerveau. Elle ne prend jamais plus de ' + Math.round(BOSS.pompe.plafond * 100) + ' % de ce que tu avais à son arrivée (' + BOSS.pompe.plafondAbs + ' par matière au plus), et jamais sous ' + BOSS.pompe.plancherBio + ' de biomasse : pas de famine à cause d’elle. La jauge verte sous sa barre montre sa cuve. Abats-la avant qu’elle soit pleine : à sa chute, ' + Math.round(BOSS.pompe.rendu * 100) + ' % de la cuve te revient, plus un butin. Cuve pleine, elle ferme ses vannes et repart avec tout. Pour t’en protéger : une défense forte autour du cerveau, et un revenu qui remplace vite ce qu’elle prend.';
  if (boss === 'phare') return 'La Tour-phare roule lentement vers ton cerveau, sans jamais le toucher. Son grand faisceau (tache de ' + BOSS.phare.rayon + ' tuiles) glisse d’organe en organe : ce qu’il éclaire rougit, encaisse ' + Math.round(BOSS.zeppelin.litMult * 100) + ' % des dégâts pendant ' + Math.round(BOSS.phare.lit / 30) + ' s et reçoit les tirs de son canon-lampe ; les soldats dans la lumière frappent ' + Math.round((BOSS.phare.bonus - 1) * 100) + ' % plus fort et les noctules éblouies fuient. Tant que sa lanterne tient, la tour ne subit que ' + Math.round(BOSS.phare.fuite * 100) + ' % des dégâts (le reste va à la lanterne, sous sa lentille). Toutes les ' + Math.round((BOSS.phare.balayage + BOSS.phare.extinction) / 30) + ' s, elle s’arrête et surchauffe ' + Math.round(BOSS.phare.extinction / 30) + ' s : faisceau éteint, lanterne rouge et exposée, qui encaisse bien plus. Contre-jeu : la nuit, un Fanal allumé à moins de ' + BOSS.phare.leurre + ' tuiles capte son faisceau et l’arrête à ' + BOSS.phare.arret + ' tuiles de lui (de jour il reste inerte) ; ailleurs, concentre le tir sur la lanterne quand elle surchauffe. Une fois la lanterne brisée, plus de lumière du tout : la tour n’est plus qu’une cible, et tes noctules reprennent la nuit.';
  if (boss === 'moissonneuse') return 'La Moissonneuse-trancheuse ne tire pas et ne touche ni au cerveau ni aux organes : elle choisit la branche qui nourrit le plus d’organes sans second chemin, marche droit dessus (trait rouge pulsé au sol, anneau rouge sur la branche) et la tranche. Au plus ' + BOSS.moissonneuse.coupesMinute + ' coupes par minute ; toutes les ' + BOSS.moissonneuse.serie + ' coupes sa scie surchauffe ' + Math.round(BOSS.moissonneuse.surchauffe / 30) + ' s (vapeur blanche) : elle s’arrête et subit ' + Math.round(BOSS.moissonneuse.ouvert * 100) + ' % des dégâts, frappe alors. Contre-jeu : boucle ton réseau (un second tentacule qui touche la branche la sauve), place des défenses le long des branches, et laisse la cicatrisation recoller les coupes : elle rebranche les plaies calmes quand la Moissonneuse est partie.';
  if (boss === 'gyrodyne') return 'Le Gyrodyne-faucheur vole : les parois ne l’arrêtent pas, seuls l’aiguillon, le lance-ciel, la méduse-sentinelle et tes créatures volantes le touchent. Une ligne rouge au sol annonce chaque passe de mitraillage, ' + Math.round(BOSS.gyrodyne.alerte / 30) + ' s avant : il fauche tout ce qui s’y trouve. Entre deux passes il plane ' + Math.round(BOSS.gyrodyne.stationne / 30) + ' s au-dessus du cerveau, à portée de tes aiguillons : c’est là qu’il encaisse. Sans défense aérienne, il repart de lui-même au bout de ' + Math.round(BOSS.gyrodyne.tenue / 30) + ' s.';
  if (boss === 'rouleau') return 'Le Rouleau-forge ne tire pas : il écrase parois, organes et tentacules sous ses rouleaux. Blindé et fumant, il ne subit que ' + Math.round(BOSS.rouleau.blinde * 100) + ' % des dégâts ; toutes les ' + Math.round((BOSS.rouleau.chauffe + BOSS.rouleau.soupape) / 30) + ' s, sa soupape s’ouvre pendant ' + Math.round(BOSS.rouleau.soupape / 30) + ' s (vapeur blanche et sifflet) : il s’arrête et subit ' + Math.round(BOSS.rouleau.ouvert * 100) + ' %. Tiens deux anneaux de défense, et lance tes créatures et ton tir à ce moment.';
  if (boss === 'zeppelin') return 'Le Zeppelin-forteresse vole au-dessus de tout et ne subit presque rien tant qu’une de ses nacelles-canons tient : détruis d’abord les nacelles (chacune lui retire une capacité), puis perce l’enveloppe. Des ombres rouges au sol annoncent les bombes, 1,5 s avant : écarte tes créatures. Ce qu’éclaire son projecteur encaisse plus : abats les parachutistes.';
  return boss === 'mecha'
    ? 'Le Mécha-goliath est lent mais son canon porte à ' + BOSS.mecha.cannonRange + ' tuiles : un organe détruit par tir. Lance tes créatures sur lui, en nombre : de près, son lance-flammes brûle tentacules et créatures.'
    : 'Le Croiseur aérien plane au-dessus des parois. Seuls le lance-ciel, l’aiguillon, la méduse-sentinelle, la cracheuse et tes créatures volantes le touchent : pose des défenses antiaériennes autour du cerveau.';
}

/** Vrai si le joueur a au moins un organe antiaérien relié et fini : lance-ciel, aiguillon (tout organe qui touche l'air), méduse-sentinelle ou ruche ailée. */
export function aDefenseAerienne(state: GameState): boolean {
  for (const c of state.creatures.values()) if (c.hp > 0 && CREATURES[c.type].hitsAir === true) return true;
  for (const o of state.organs.values()) {
    if (!o.connected || o.building > 0) continue;
    const d = ORGANS[o.type];
    if (d.hitsAir || d.sentinelle || d.vessie === true || o.type === 'ruche') return true;
  }
  return false;
}

/**
 * Conseil de plus quand le Croiseur est annoncé et que le joueur n'a aucune défense antiaérienne : texte, ou null.
 * La méduse-sentinelle n'est proposée qu'à partir du stade où elle pousse.
 */
export function bossConseilAerien(state: GameState, boss: HumanId): string | null {
  if (boss === 'zeppelin') {
    if (aDefenseAerienne(state)) return null;
    return 'Tu n’as aucun moyen de toucher l’air : le Zeppelin-forteresse ne peut être touché que par le ciel. Construis un Aérodrome (libellules irisées) ou des organes antiaériens : des Lance-ciel (Défense, stade 3), les plus efficaces contre lui, des aiguillons près du cerveau, des méduses-sentinelles, une ruche ailée.';
  }
  if (boss === 'gyrodyne') {
    if (aDefenseAerienne(state)) return null;
    return 'Tu n’as aucune défense antiaérienne : le Gyrodyne-faucheur fauchera tes tentacules sans que rien ne l’arrête. Pose 2 ou 3 aiguillons près du cerveau (Défense, stade 2)'
      + (state.evo.stage >= ORGANS.lanceciel.stage ? ', et un lance-ciel (Défense) : il porte bien plus loin.' : '.');
  }
  if (boss !== 'croiseur' || aDefenseAerienne(state)) return null;
  const stade = state.evo.stage >= ORGANS.meduse.stage;
  return 'Tu n\u2019as aucune défense antiaérienne : le Croiseur passera sans mal. Pose des aiguillons près du cerveau'
    + (stade ? ', et une méduse-sentinelle (Défense) : elle dérive vers lui dans ' + MEDUSE.guard + ' tuiles, le ralentit et le brûle.' : '.');
}

/**
 * Message quand un boss repart de lui-même, sans avoir été abattu. Le conseil suit le boss : la défense antiaérienne ne vaut que pour ceux qui volent
 * (un boss au sol, comme le Portique-largueur, se frappe quand il s'expose).
 */
export function bossRepartTexte(boss: HumanId): string {
  if (boss === 'excavatrice') return HUMANS[boss].name + ' s’éloigne avec sa benne, sans avoir été abattue : pas de butin, et la récolte détournée est perdue. Envoie ta meute et concentre tes tirs sur elle quand sa roue se bourre : arrêtée, elle encaisse bien plus.';
  const debut = HUMANS[boss].name + ' s’éloigne, sans avoir été abattu : pas de butin. ';
  if (boss === 'portique') return debut + 'Lance ta meute et concentre tes tirs sur lui quand il est déchargé : vide, il s’arrête et encaisse bien plus.';
  return debut + (HUMANS[boss].flying ? 'Une défense antiaérienne plus solide aurait pu le terrasser.' : 'Plus de dégâts concentrés sur lui, quand il s’expose, auraient pu le terrasser.');
}

/** Alerte à l'arrivée du boss. */
export function bossArrivee(boss: HumanId): string {
  if (boss === 'excavatrice') return 'L’Excavatrice-pilleuse vient piller ta récolte !';
  if (boss === 'portique') return 'Le Portique-largueur arrive, ses conteneurs pleins !';
  if (boss === 'regie') return 'La Régie-antenne brouille tes phéromones !';
  if (boss === 'pompe') return 'La Pompe-vampire est sur nous : elle va aspirer ton stock !';
  if (boss === 'phare') return 'La Tour-phare balaie la nuit de son faisceau !';
  if (boss === 'moissonneuse') return 'La Moissonneuse-trancheuse avance !';
  if (boss === 'rouleau') return 'Le Rouleau-forge avance !';
  if (boss === 'gyrodyne') return 'Le Gyrodyne-faucheur est sur nous !';
  return boss === 'mecha' ? 'Le Mécha-goliath entre en jeu !' : boss === 'zeppelin' ? 'Le Zeppelin-forteresse est au-dessus de nous !' : 'Le Croiseur aérien est sur nous !';
}

/** Récompense en mots : « 400 or, 300 chitine... ». */
export function recompenseTexte(cost: Cost): string {
  const out: string[] = [];
  for (const k of Object.keys(cost) as (keyof Cost)[]) {
    const v = cost[k];
    if (v) out.push(Math.round(v) + ' ' + ITEMS[k as keyof typeof ITEMS].name.toLowerCase());
  }
  return out.join(', ');
}

/** Message de victoire à la chute d'un boss. */
export function bossChute(boss: HumanId, reward: Cost): string {
  return HUMANS[boss].name + ' terrassé ! Butin : ' + recompenseTexte(reward) + '.';
}

/**
 * Conseil conditionnel du boss Moissonneuse-trancheuse : le réseau n'a aucun second chemin sur sa branche la plus chargée (la plus grave n'est pas redondante
 * et nourrit au moins 3 organes). Null sinon, ou pour un autre boss. Pur.
 */
export function bossConseilReseau(state: GameState, boss: HumanId): string | null {
  if (boss !== 'moissonneuse') return null;
  const f = branchesFragiles(state, null, 1, BOSS.moissonneuse.distMin);
  if (f.length === 0 || f[0].redondante || f[0].organes < 3) return null;
  return 'Ton réseau n’a aucun second chemin : la branche en (' + f[0].x + ', ' + f[0].y + ') nourrit ' + f[0].organes + ' organes et la Moissonneuse-trancheuse la visera. Fais toucher un second tentacule à cette branche, pour que la coupe ne laisse rien orphelin.';
}

/** Direction en mots de (dx, dy) : « au nord-est », « à l’ouest »... (y croît vers le sud). */
function directionMots(dx: number, dy: number): string {
  const a = Math.atan2(dy, dx);
  const i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return ['à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest', 'au nord', 'au nord-est'][i];
}

/**
 * Conseil conditionnel de l'Excavatrice-pilleuse : combien de racines elle peut viser (celles qui récoltent entre `proche` et `portee` tuiles du cerveau), où est la
 * plus éloignée, et si une défense la couvre déjà. Sans racine à sa portée : elle creusera à vide. Null pour un autre boss. Pur.
 */
export function bossConseilRecolte(state: GameState, boss: HumanId): string | null {
  if (boss !== 'excavatrice') return null;
  const E = BOSS.excavatrice;
  const bx = state.brain.x + 0.5, by = state.brain.y + 0.5;
  let n = 0, loin: { x: number; y: number; d: number } | null = null;
  for (const s of state.segments.values()) {
    if (!s.rooted || !s.connected || s.aerien === true) continue;
    const d = Math.hypot(s.x + 0.5 - bx, s.y + 0.5 - by);
    if (d < E.proche || d > E.portee) continue;
    n++;
    if (loin === null || d > loin.d) loin = { x: s.x + 0.5, y: s.y + 0.5, d };
  }
  if (loin === null || excavatriceCible(state, { x: bx, y: by }) === null) return 'Aucune de tes racines ne récolte entre ' + E.proche + ' et ' + E.portee + ' tuiles du cerveau : l’Excavatrice-pilleuse creusera à vide, à ' + E.arret + ' tuiles de lui. Frappe-la quand sa roue se bourre.';
  let garde = false;
  for (const o of state.organs.values()) {
    const d = ORGANS[o.type];
    if (!o.connected || o.building > 0 || !d.range || !d.hitsGround) continue;
    if (Math.hypot(o.x + 0.5 - loin.x, o.y + 0.5 - loin.y) <= d.range + E.atteinte) { garde = true; break; }
  }
  return n + (n > 1 ? ' de tes racines récoltent' : ' de tes racines récolte') + ' à portée de l’Excavatrice-pilleuse. La plus éloignée est à ' + Math.round(loin.d) + ' tuiles du cerveau, ' + directionMots(loin.x - bx, loin.y - by) + (garde ? ' : une défense la couvre déjà, renforce-la.' : ' : rien ne la défend. Pose 2 ou 3 épines à côté, ou tiens ta meute prête à y courir.');
}

/**
 * Conseil conditionnel de la Pompe-vampire : ce qu'elle peut prendre au plus au stock actuel (au plus `plafond` de chaque matière, jamais plus de `plafondAbs`, jamais
 * la dernière réserve de biomasse), pour que le joueur sache ce qu'il risque et ce qu'il pourrait dépenser avant. Null pour un autre boss. Pur.
 */
export function bossConseilStock(state: GameState, boss: HumanId): string | null {
  if (boss !== 'pompe') return null;
  const P = BOSS.pompe;
  const parts: string[] = [];
  let total = 0;
  for (const m of P.matieres) {
    const dispo = Math.max(0, state.stock[m] - (m === 'biomasse' ? P.plancherBio : 0));
    const v = Math.min(pompePlafondMatiere(state.stock[m]), dispo);
    if (v >= 1) { parts.push(Math.round(v) + ' ' + ITEMS[m].name.toLowerCase()); total += v; }
  }
  if (total < 50) return 'Ton stock est presque vide : la Pompe-vampire n’aura presque rien à aspirer. Profite de ton revenu pour construire pendant qu’elle s’éloigne.';
  return 'La Pompe-vampire pourrait te prendre jusqu’à ' + parts.join(', ') + ' (le quart de ton stock actuel, plafonné). Pour en perdre moins : dépense l’excédent en organes ou en évolutions avant qu’elle se plante, et abats-la vite, sa cuve te rendra ' + Math.round(P.rendu * 100) + ' % de ce qu’elle aura pris.';
}

/**
 * Conseil conditionnel de la Régie-antenne : le joueur n'a posé aucun drapeau de ralliement (ni général ni de couveuse) : la leçon de l'épreuve. Null pour un autre boss
 * ou si un drapeau est déjà posé. Pur.
 */
export function bossConseilRalliement(state: GameState, boss: HumanId): string | null {
  if (boss !== 'regie') return null;
  if (state.ralliement !== undefined) return null;
  for (const o of state.organs.values()) if (o.drapeau !== undefined) return null;
  return 'Tu n’as posé aucun drapeau de ralliement : c’est l’épreuve de la Régie-antenne. Choisis l’outil Ralliement (Défense) et plante le drapeau près de ton cerveau, HORS du cercle bleu de la Régie : tes créatures en Chasse ou en Assaut s’y regroupent et attaquent tout ce qui s’approche. Lance-les ensuite sur la Régie quand son antenne se replie.';
}

/**
 * Conseil conditionnel de la Tour-phare : le joueur est au stade du Fanal mais n'en a aucun d'achevé et relié (la parade de la nuit), ou, sans Fanal possible,
 * rien de plus que le conseil général. Null pour un autre boss ou si un Fanal est prêt. Pur.
 */
export function bossConseilNuit(state: GameState, boss: HumanId): string | null {
  if (boss !== 'phare') return null;
  if (state.evo.stage < ORGANS.fanal.stage) return 'Tu n’as pas encore le Fanal (Défense, stade ' + ORGANS.fanal.stage + ') : contre la Tour-phare, concentre ton tir sur sa lanterne quand elle surchauffe (faisceau éteint, lanterne rouge), et garde tes créatures en réserve pour ce moment.';
  for (const o of state.organs.values()) if (o.type === 'fanal' && o.building <= 0 && o.connected) return null;
  return 'Tu n’as aucun Fanal achevé : pose-en un (Défense) près de la route de la Tour-phare, sur le tapis, entouré d’épines. ' + (estNuit(state) ? 'Il fait nuit : il s’allumera et captera son faisceau.' : 'Le jour il reste inerte : il ne s’allume que la nuit, vise la tombée de la nuit.') + ' Sans Fanal, abats sa lanterne quand elle surchauffe.';
}

/**
 * Indice du préavis de la Moissonneuse-trancheuse : les branches fragiles du réseau (un sous-arbre sans second chemin qui nourrit au moins un organe), les plus
 * graves d'abord, au plus `max`. Vide hors préavis (aucune Moissonneuse dans les PREAVIS_BOSS_ASSAUTS prochains assauts). Pur.
 */
export function branchesFragilesIndice(state: GameState, max = 8): Pt[] {
  const p = bossProchain(state);
  if (p === null || p.boss !== 'moissonneuse' || p.assaut - state.waves.number > PREAVIS_BOSS_ASSAUTS) return [];
  return branchesFragiles(state, null, max * 3, BOSS.moissonneuse.distMin, max * 3).filter((f) => !f.redondante && f.organes >= 1).slice(0, max).map((f) => ({ x: f.x, y: f.y }));
}
