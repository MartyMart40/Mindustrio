/**
 * Codex : la page d'aide du jeu, entièrement générée à partir de content.ts.
 * Si un chiffre change dans les données, l'aide suit toute seule.
 */
import { gesteVerbe, regesteVerbe } from './geste';
import { lignesAide } from './raccourcis';
import {
  AIR_MIN_RANGE, BROUILLEUR, LANCEFLAMMES, BALISTE, MOBILISATION, RIPOSTE, ANIMALS, ANIMAL_GRAB_RANGE, BIOMES, BOSS, BRAIN, CONQUEST, CONVOI, SWARM, CREATURES, DIGEST, PLANET_STEP, EVOLUTIONS, GLAND_RESERVE, HUMANS, ITEMS, ITEM_ORDER,
  ADN, FAMILLES_ADN, PALIERS, PULSIONS, ciblesFamilleAdn, texteRangAdn,
  ANNULATION, ARBRE, ARCHE, ECLIPSE, BOONS, FANAL, FUSEE, VESSIE, ERUPTION, VOLCAN, TOXIQUE, CRISTAL, ESCADRILLE, MEDUSE_CEL, NOCTULE, NUEEMERE, LANCECIEL, CARACTERES, KRAKEN, SERPENT, TEMPETE, MEDUSE, OUVRIERES, PONT, RUCHE, CREATURE_RULES, GENES, METEO, METEO_WARN, METEORES, POSTURES, POSTURE_ORDER, RALLIEMENT, NODES, NODE_MIN_DIST, ORGANS, ORGAN_ORDER, OUTPOST, POCHE_SPILL, RECIPES, SITES, SITE_RULES, STAGE_NAMES, TENTACLE, WAVES, humanHitsAir,
} from '../content/content';
import { TPS } from '../sim/types';
import { estFragment } from '../sim/meteores';
import { bossOf, MECHA_STADE } from '../sim/waves';
import { planetTrait } from '../sim/scale';
import type { AnimalId, BossId, CibleEpargne, Cost, CreatureId, HumanId, ItemId, OrganId } from '../sim/types';
import { brainSize } from '../render/brain';
import { drawSiteIcon } from '../render/sites';
import { h } from './dom';
import { fichePour, groupesBestiaire, nomVignette, registreBestiaire } from './bestiaire';
import type { FicheBestiaire } from './bestiaire';
import { portraits, TAILLE_FICHE, TAILLE_VIGNETTE } from './portraits';
import { cibleCreature, cibleOrgane } from './epargneUi';
import { costChips, costWords, icon, num } from './widgets';
import { regleLignes } from './regles';
import { voiesStatiques } from './voies';
import { correspond } from './codexRecherche';
import { PEINTURE_ARME_MS, PEINTURE_MAX } from './rapide';
import { isCoarse } from './confort';

/** « 8e, la 16e ou la 24e » : les fins de cycle où une éclipse peut tomber. */
export function minutesEclipse(): string {
  const m: number[] = [];
  for (let k = ECLIPSE.cycleMin; k <= ECLIPSE.cycleMax; k++) m.push(k * 8);
  return m.length < 2 ? String(m[0]) : m.slice(0, -1).join('e, la ') + 'e ou la ' + m[m.length - 1];
}
const sec = (ticks: number): string => num(ticks / TPS, 1) + ' s';
/** « 0,7 tuile par seconde », « 6,4 tuiles par seconde » : pluriel dès 2. */
export function vitesseTexte(v: number): string { return num(v) + (v >= 2 ? ' tuiles' : ' tuile') + ' par seconde'; }
const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** créatures féminines : « une libellule », « une fouisseuse » (sinon « un ») */
const FEMININES = new Set<string>(['cracheuse', 'libellule', 'guepe', 'fouisseuse', 'bombe', 'reine', 'portenuee', 'irisee', 'meduseceleste', 'noctule', 'tempete', 'nueemere']);
const unCrea = (id: CreatureId): string => (FEMININES.has(id) ? 'une ' : 'un ') + low(CREATURES[id].name);

/** Assauts où le boss `id` vient sur la planète `planete` (les `n` premiers), lus dans la règle réelle des assauts (waves.ts). */
export function assautsBoss(id: HumanId, planete: number, n: number): number[] {
  const out: number[] = [];
  for (let a = 1; a <= 200 && out.length < n; a++) if (bossOf(planete, a) === id) out.push(a);
  return out;
}
/** Codex, ligne « Attaque » du Portique-largueur : pas d'arme, mais il ronge une paroi qui lui barre la route (BOSS.portique.murs, une fois par seconde). */
export function portiqueAttaqueTexte(): string {
  return 'aucune arme : il ne blesse ni le cerveau, ni les organes, seulement une paroi qui lui barre la route (' + BOSS.portique.murs + ' dégâts par seconde) ; ses escouades de soldats, larguées dans ses conteneurs, se battent à sa place (voir plus bas)';
}

/** Codex, règle des assauts : le répit raccourci de la planète 1 en fin de partie (WAVES.foule.fin1), à la suite des « X s de répit entre deux assauts ». */
export function repitFinTexte(): string {
  const F = WAVES.foule.fin1;
  return ' (sur la planète 1, à partir de l’assaut ' + F.depuis + ', il tombe à ' + Math.round(WAVES.calm * F.calm / TPS) + ' s)';
}

/**
 * Blindage du Portique-largueur, tel que la simulation l'applique (portiqueAbsorbe) : les dégâts reçus sont plafonnés à `plafond` de sa vie par seconde, puis il n'en garde
 * que `blinde` chargé et en subit `ouvert` fois déchargé. La perte réelle par seconde est donc plafond x blinde, puis plafond x ouvert.
 */
export function portiqueBlindageTexte(): string {
  const P = BOSS.portique;
  return 'il ne perd jamais plus de ' + num(P.plafond * P.blinde * 100, 2) + ' % de sa vie par seconde quand il est chargé, ni plus de ' + num(P.plafond * P.ouvert * 100, 2) + ' % quand il est déchargé.';
}
/** « 10, 30, 50… » : les `n` premiers assauts d'un boss. */
const assautsTexte = (id: HumanId, planete: number, n: number): string => assautsBoss(id, planete, n).join(', ');
/** Première planète qui a une colonie humaine de caractère (la 2). */
function premierePlaneteCaractere(): number { let p = 1; while (p < 50 && planetTrait(1, p) === null) p++; return p; }

/** Humains à pied ou volants (hors boss et convoi) qui touchent ce qui vole, ou non : la règle réelle (humanHitsAir). */
function humainsAntiAir(vise: boolean): string[] {
  return (Object.keys(HUMANS) as HumanId[]).filter((k) => HUMANS[k].boss !== true && k !== 'camion' && HUMANS[k].damage > 0 && humanHitsAir(HUMANS[k]) === vise).map((k) => low(HUMANS[k].name));
}
/** Organes qui touchent l'air (aiguillon, lance-ciel, vessie, méduse-sentinelle...). */
function organesAntiAir(): string[] {
  return ORGAN_ORDER.filter((o) => ORGANS[o].hitsAir === true || ORGANS[o].sentinelle === true || ORGANS[o].vessie === true).map((o) => low(ORGANS[o].name));
}
/** Attente en minutes d'une méga couvée au Cocon royal ou à l'Abysse : l'attente de l'organe (éclosion initiale) plus la couvaison propre. */
function attenteMega(couvaison: number, organe: OrganId): string { return num((couvaison + (ORGANS[organe].spawnTicks ?? 0)) / TPS / 60, 1); }
/** Prix d'une éclosion, comme le paie la simulation : celui de l'organe pour sa créature par défaut, sinon celui de la créature. */
export function prixEclosion(id: CreatureId): Cost | undefined {
  const o = ORGAN_ORDER.find((k) => ORGANS[k].spawn === id) ?? ORGAN_ORDER.find((k) => (ORGANS[k].spawns ?? []).includes(id));
  if (o && ORGANS[o].spawn === id) return ORGANS[o].spawnCost ?? CREATURES[id].cost;
  return CREATURES[id].cost ?? (o ? ORGANS[o].spawnCost : undefined);
}

function listNames(names: string[], max = 7): string {
  if (names.length <= max) return names.join(', ');
  return names.slice(0, max).join(', ') + ' et ' + (names.length - max) + (names.length - max > 1 ? ' autres' : ' autre');
}

/** D'où vient une matière. */
function sources(id: ItemId): string[] {
  const out: string[] = [];
  for (const k of Object.keys(NODES)) {
    const n = NODES[Number(k)];
    if (n.item !== id) continue;
    const d = NODE_MIN_DIST[Number(k)] || 0;
    if (estFragment(Number(k))) { out.push(n.name + ' : tombe d’une pluie de météores, ' + Math.round(METEORES.vie / TPS / 60) + ' minutes au sol (un tentacule posé dessus l’absorbe)'); continue; }
    out.push(n.name + (d > 0 ? ', à partir de ' + d + ' tuiles du cerveau' : ', dès le point de chute') + ' (un tentacule posé dessus l’absorbe)');
  }
  if (id === 'biomasse') {
    const a = (Object.keys(ANIMALS) as AnimalId[]).map((k) => low(ANIMALS[k].name) + ' ' + ANIMALS[k].biomasse);
    out.push('Animaux happés quand ils passent à moins de ' + num(ANIMAL_GRAB_RANGE) + ' tuile d’un tentacule relié (' + a.join(', ') + ')');
  }
  for (const raw of Object.keys(DIGEST) as ItemId[]) {
    if (DIGEST[raw] === id) out.push(ITEMS[raw].name + ' digéré : lentement par le cerveau (1 toutes les ' + sec(BRAIN.digestTicks) + '), vite par un digesteur posé sur le tapis');
  }
  for (const r of RECIPES) if (r.out === id) out.push('Glande de synthèse : ' + costWords(r.in));
  for (const o of ORGAN_ORDER) { const yl = (ORGANS[o] as { yield?: number }).yield; if (id === 'biomasse' && yl) out.push(ORGANS[o].name + ' : +' + num(yl) + ' par seconde, tant qu’il est relié'); }
  if (OUTPOST.loot[id]) out.push('Butin d’un avant-poste humain détruit (' + OUTPOST.loot[id] + ')');
  if (SITE_RULES.antenne.loot[id]) out.push('Butin d’une antenne humaine détruite (' + SITE_RULES.antenne.loot[id] + ')');
  if (id === 'adn') {
    out.push('Fossile génétique sur la carte (' + SITE_RULES.fossile.adn + ' chacun, ' + SITE_RULES.fossile.base + ' à ' + SITE_RULES.fossile.max + ' par planète)');
    out.push('Bastion détruit (' + CONQUEST.bastion.loot.adn + ' chacun), forteresse détruite (' + CONQUEST.fortress.loot.adn + ')');
    out.push('Paliers : ' + PALIERS.filter((q) => q.reward.adn).map((q) => q.name + ' (' + q.reward.adn + ')').join(', '));
    out.push('Pulsions : ' + PULSIONS.filter((q) => q.reward.adn).map((q) => q.name + ' (' + q.reward.adn + ')').join(', '));
  }
  if (CONVOI.loot[id]) out.push('Butin d’un camion de convoi détruit (' + CONVOI.loot[id] + ')');
  if (id === 'neurogel') out.push('Parfois ' + CONVOI.neurogel.n + ' sur un camion de convoi détruit');
  if (CONVOI.bonus[id]) out.push('Convoi entièrement détruit (' + CONVOI.bonus[id] + ')');
  for (const b of Object.keys(BOSS.reward) as (keyof typeof BOSS.reward)[]) if (BOSS.reward[b][id]) out.push('Récompense du ' + HUMANS[b].name + ' (' + BOSS.reward[b][id] + ')');
  for (const k of Object.keys(BOONS)) if (BOONS[k].gain?.[id]) out.push('Relique, ' + BOONS[k].name + ' (' + BOONS[k].gain?.[id] + ')');
  return out;
}

/** À quoi sert une matière. */
function uses(id: ItemId): string[] {
  const out: string[] = [];
  if (TENTACLE.cost[id]) out.push('Pousse des tentacules : ' + TENTACLE.cost[id] + ' par tuile');
  if (id === 'biomasse') out.push('Métabolisme : le cerveau en brûle en continu pour rester en vie');
  const dg = DIGEST[id];
  if (dg) out.push('Se digère en ' + low(ITEMS[dg].name));
  const organs = ORGAN_ORDER.filter((o) => ORGANS[o].cost[id]).map((o) => low(ORGANS[o].name));
  if (organs.length) out.push('Coût des organes : ' + listNames(organs, 9));
  const ammo = ORGAN_ORDER.filter((o) => ORGANS[o].ammo?.[id]).map((o) => low(ORGANS[o].name));
  if (ammo.length) out.push('Consommée à l’usage par : ' + ammo.join(', '));
  const spawn = ORGAN_ORDER.filter((o) => ORGANS[o].spawnCost?.[id]).map((o) => low(ORGANS[o].name));
  if (spawn.length) out.push('Éclosions : ' + spawn.join(', '));
  const rec = RECIPES.filter((r) => r.in[id]).map((r) => low(ITEMS[r.out].name));
  if (rec.length) out.push('Ingrédient des glandes pour : ' + rec.join(', '));
  const evo = EVOLUTIONS.filter((e) => e.cost[id]).map((e) => e.name);
  if (evo.length) out.push('Évolutions : ' + listNames(evo, 5));
  if (SWARM.cost[id]) out.push('Essaimage : ' + SWARM.cost[id]);
  for (const k of Object.keys(SITES) as (keyof typeof SITES)[]) { const c = SITES[k].cost; if (c?.[id]) out.push(SITES[k].name + ' : ' + c[id] + ' pour le nourrir'); }
  return out;
}

function section(parent: HTMLElement, nav: HTMLElement, scroller: HTMLElement, title: string): HTMLElement {
  const s = h('section', 'vx-cx-sec', undefined, parent);
  h('h3', undefined, title, s);
  const b = h('button', 'vx-btn vx-cx-nav', title, nav);
  b.addEventListener('click', () => { scroller.scrollTop = s.offsetTop - scroller.offsetTop - 4; });
  return s;
}

function entry(parent: HTMLElement, ic: HTMLElement | null, name: string, tag?: string): HTMLElement {
  const e = h('div', 'vx-cx-entry', undefined, parent);
  if (ic) { const box = h('div', 'vx-cx-icon', undefined, e); box.appendChild(ic); }
  const body = h('div', 'vx-cx-body', undefined, e);
  const head = h('div', 'vx-cx-name', undefined, body);
  h('b', undefined, name, head);
  if (tag) h('span', 'vx-cx-tag', tag, head);
  return body;
}

/** Entrée du Codex avec le portrait animé de l'unité à la place de l'icône. */
function entryPortrait(parent: HTMLElement, fiche: FicheBestiaire, name: string, tag?: string): HTMLElement {
  const body = entry(parent, null, name, tag);
  const e = body.parentElement as HTMLElement;
  e.dataset.bestiaire = fiche.cle;
  e.classList.add('vx-cx-has-portrait');
  const box = h('div', 'vx-cx-icon vx-cx-portrait');
  box.appendChild(portraits.creer(fiche, { w: TAILLE_FICHE.w, h: TAILLE_FICHE.h, anime: true }));
  e.insertBefore(box, body);
  return body;
}

function facts(parent: HTMLElement, rows: [string, string][]): void {
  const dl = h('dl', 'vx-cx-facts', undefined, parent);
  for (const [k, v] of rows) { h('dt', undefined, k, dl); h('dd', undefined, v.replace(/ %/g, '\u00a0%'), dl); }
}

function dotIcon(color: string): HTMLElement {
  const d = h('i', 'vx-cx-dot');
  d.style.background = color;
  return d;
}

/** Fiche chiffrée d'un organe, tirée du contenu : sert au codex et à l'aide courte du bandeau d'outil. */
export function organFacts(id: OrganId, reach = 1): [string, string][] {
  const d = ORGANS[id];
  const rows: [string, string][] = [];
  rows.push(['Pose', d.place === 'ligne' ? 'greffé sur un tentacule relié' : 'sur une tuile libre du tapis vivant']);
  rows.push(['Solidité', num(d.hp) + ' points de vie, pousse en ' + sec(d.buildTicks)]);
  if (d.range && d.damage && d.cooldown) {
    const cible = (d as { siege?: boolean }).siege ? 'uniquement les bastions et la forteresse ouverte, jamais les humains' : d.hitsGround && d.hitsAir ? 'sol et air' : d.hitsAir ? 'ce qui vole uniquement' : 'ce qui marche uniquement';
    const portee = Math.round(d.range * reach * 10) / 10;
    rows.push(['Attaque', d.damage + ' dégâts toutes les ' + sec(d.cooldown) + ', portée ' + num(portee) + ' tuiles' + (reach !== 1 ? ' (évolutions comprises)' : '') + (d.splash ? ', zone de ' + d.splash + ' tuiles' : '') + ', touche ' + cible]);
  }
  if (d.ammo) rows.push([d.range ? 'Par tir' : 'Par paquet', costWords(d.ammo)]);
  if (d.blocks) rows.push(['Effet', 'bloque le passage des humains au sol']);
  if (id === 'poche') rows.push(['Réserve', 'chaque poche reliée relève le seuil de pourrissement de ta biomasse. Les humains la visent : crevée, elle répand ' + POCHE_SPILL + ' de biomasse de ton stock']);
  if (d.tapisRadius) rows.push(['Tapis', 'étale le tapis vivant sur ' + d.tapisRadius + ' tuiles autour de lui, une fois poussé et relié : la zone constructible s’étend sans tentacule. Coupé du tapis, il s’éteint']);
  if ((d as { siege?: boolean }).siege) rows.push(['Siège', 'sa portée dépasse celle des canons des bastions et de la forteresse. Les sorties de la garnison la menacent : garde-la derrière des défenses']);
  { const sc = (d as { sector?: number }).sector; if (sc) rows.push(['Secteur', id === 'nodule' ? sc + ' tuiles autour de lui : il y pousse seul vers les ressources et rétracte les branches vides' : sc + ' tuiles autour de lui : ses larves y rebranchent les branches coupées, soignent et refont pousser les organes']); }
  if (d.sentinelle) {
    rows.push(['Méduse', 'flotte au-dessus du nid et dérive vers le volant humain le plus proche dans ' + MEDUSE.guard + ' tuiles (drone, barge, Croiseur), puis revient. Elle ne touche jamais le sol']);
    rows.push(['Filaments', MEDUSE.damage + ' dégâts toutes les ' + sec(MEDUSE.strike) + ' à ' + num(MEDUSE.reach) + ' tuiles, ralentissent de ' + Math.round((CREATURES.moucheron.sting?.slow ?? 0) * 100) + ' % pendant ' + sec(MEDUSE.slow) + ' et brûlent (' + MEDUSE.burn.dps + ' par seconde, ' + sec(MEDUSE.burn.ticks) + ')']);
    rows.push(['Fragile', MEDUSE.hp + ' points de vie ; les tireurs qui visent l’air l’abattent. Morte, son nid en refait une après ' + sec(MEDUSE.respawn) + ' contre ' + costWords(MEDUSE.rebirth) + '. Si le nid tombe, elle disparaît avec lui']);
    rows.push(['Entretien', 'une méduse vivante brûle comme une créature, ' + num(BRAIN.upkeep.perCreature) + ' de biomasse par seconde, en plus de l’organe']);
  }
  if (d.lanceciel) {
    rows.push(['Tir en cloche', 'la tige se tourne vers le volant le plus proche, son bulbe se contracte ' + sec(LANCECIEL.charge) + ', puis une grappe de ' + LANCECIEL.epines + ' épines monte en cloche et suit sa cible : ' + d.damage + ' dégâts à l’arrivée, à tous les volants dans ' + num(LANCECIEL.rayon) + (LANCECIEL.rayon < 2 ? ' tuile' : ' tuiles') + ' du point d’impact']);
    rows.push(['Longue portée', 'elle porte à ' + d.range + ' tuiles, bien plus loin que l’aiguillon (' + ORGANS.aiguillon.range + '), et ne touche jamais ce qui marche : garde des épines et des cracheurs pour le sol']);
    rows.push(['Contre le Zeppelin', 'dégâts x' + num(LANCECIEL.vsZepNacelle) + ' sur ses nacelles-canons, x' + num(LANCECIEL.vsZepEnveloppe) + ' sur l’enveloppe une fois les nacelles tombées : quelques lance-ciel suffisent à l’abattre. Il pousse dès le stade ' + d.stage + ', celui à partir duquel le Zeppelin peut venir : tu as de quoi le toucher à temps']);
  }
  if (d.ouvrieres) {
    rows.push(['Ouvrières', OUVRIERES.count + ' abeilles-fourmis ailées, non combattantes, qui travaillent dans un rayon de ' + OUVRIERES.radius + ' tuiles autour du nid']);
    rows.push(['Soin', num(OUVRIERES.heal, 1) + ' points de vie par seconde et par ouvrière sur un organe blessé, contre ' + num(OUVRIERES.healCost) + ' de biomasse par point de vie, tant que le stock reste au-dessus de ' + OUVRIERES.reserve]);
    rows.push(['Chantier', 'chaque ouvrière pose sa part sur un organe en construction : +' + Math.round(OUVRIERES.build * 100) + ' % de vitesse par ouvrière, sans frais']);
    rows.push(['Coupures', 'après ' + sec(OUVRIERES.seal) + ' de travail sur un tentacule coupé, elles lancent une pousse de ' + OUVRIERES.bridge + ' tuiles au plus qui le reconnecte, au prix normal d’un tentacule, si le segment existe encore']);
    rows.push(['Prudence', 'elles rentrent au nid dès qu’un humain approche à moins de ' + OUVRIERES.danger + ' tuiles d’elles ou de leur tâche, et ne vont jamais réparer en plein combat']);
    rows.push(['Fragiles', OUVRIERES.hp + ' points de vie ; les volants humains et les tireurs qui visent l’air les abattent. Morte, une ouvrière est refaite après ' + sec(OUVRIERES.respawn) + ' contre ' + costWords(OUVRIERES.rebirth) + '. Si le nid tombe, elles disparaissent avec lui']);
    rows.push(['Entretien', 'chaque ouvrière vivante pèse ' + num(OUVRIERES.upkeep) + ' créature dans l’entretien du cerveau, en plus de l’organe']);
  }
  if (d.pont) {
    rows.push(['Pont', 'greffe-le sur le dernier tentacule, au bord de l’eau, d’une crevasse ou d’une roche qui bloque. ' + gesteVerbe(true) + ' « Lancer le pont » sur sa fiche, puis une tuile de sol libre sur l’autre rive, à ' + PONT.range + ' tuiles au plus (en ligne, tuile par tuile)']);
    rows.push(['Vol', 'le ballon met ' + sec(PONT.fly) + ' à traverser, puis une liane aérienne relie les deux rives : c’est un tentacule ordinaire (transport, tapis à l’arrivée), qui reste mince et ne grossit jamais. Tu peux ensuite pousser des tentacules depuis l’autre rive']);
    rows.push(['Prix de la liane', costWords(PONT.perTile) + ' par tuile, payé au lancement et rendu si le vol échoue. L’organe seul n’en dépend pas']);
    rows.push(['Fragile', PONT.hp + ' points de vie par segment : les volants humains et les tireurs qui visent l’air la coupent, les fantassins au corps à corps ne la voient pas. Coupée, la partie au-delà dépérit : relance le ballon, il ne repaie que les tuiles manquantes']);
    rows.push(['Un obstacle à la fois', 'pas de franchissement de la carte entière. Les Racines noyées (eau) et l’Acide lithophage (roche) laissent au contraire passer tous tes tentacules, mais coûtent bien plus cher']);
    rows.push(['Entretien', 'un ballon en vol pèse ' + num(PONT.upkeep) + ' créature dans l’entretien du cerveau ; la liane compte comme des segments']);
  }
  if (d.vessie) {
    rows.push(['Gonflage', 'greffée sur un tentacule, elle pousse au sol puis, une fois mûre, se gonfle et s’élève en ' + sec(VESSIE.lift) + '. Sélectionne-la, ' + gesteVerbe() + ' « Déplacer » puis un point de la carte : elle y flotte tout droit, à ' + num(VESSIE.speed) + ' tuile par seconde']);
    rows.push(['Cordon', 'un cordon vivant la relie à la colonie : le point visé doit se trouver à ' + VESSIE.range + ' tuiles au plus d’un tentacule relié, d’une liane ou d’un organe. Au-delà, elle refuse']);
    rows.push(['Filaments', 'toutes les ' + sec(VESSIE.strike) + ', elle crache des filaments collants sur les ' + VESSIE.targets + ' volants humains les plus proches dans ' + VESSIE.reach + ' tuiles (drones, barges, Croiseur, Zeppelin) : ' + VESSIE.damage + ' dégâts chacun, et ils marchent ' + Math.round((CREATURES.moucheron.sting?.slow ?? 0.4) * 100) + ' % moins vite pendant ' + sec(VESSIE.slow) + '. Elle ne touche jamais ce qui marche']);
    rows.push(['Repérage', 'elle repère tous les humains à moins de ' + VESSIE.sight + ' tuiles (pas de brouillard de guerre : un chevron vert d’eau les marque à l’écran, un anneau de plus sur les volants)']);
    rows.push(['Avec le Lance-ciel', 'elle fait bien moins de dégâts (' + ORGANS.lanceciel.damage + ' par grappe, de ' + ORGANS.lanceciel.range + ' tuiles) mais elle est mobile et elle ralentit : les volants restent plus longtemps sous le tir de tes lance-ciel']);
    rows.push(['Fragile', VESSIE.hp + ' points de vie en l’air ; les tireurs qui visent l’air (et les drones) l’abattent. Elle éclate alors : ' + VESSIE.crash + ' dégâts en zone aux humains dessous, et la souche au sol est perdue']);
    rows.push(['Limite', VESSIE.cap + ' vessies-sentinelles au plus. Chacune pèse ' + num(VESSIE.upkeep) + ' créature dans l’entretien du cerveau une fois envolée']);
  }
  if (d.fanal) {
    rows.push(['Lueur', 'le jour c’est un bulbe pâle et inerte. La nuit (et pendant une éclipse) il s’allume, vert et doré, et attire tous les humains à moins de ' + FANAL.rayon + ' tuiles : ils lâchent leur cible pour venir le frapper, loin de tes organes fragiles']);
    rows.push(['Piège', 'pose-le au milieu d’épines, de cracheurs ou près d’un perchoir : les humains attirés y arrivent en ordre dispersé. Les noctules chassent mieux autour d’un fanal allumé (dégâts x' + num(FANAL.noctule) + ') et y veillent quand elles n’ont pas de proie']);
    rows.push(['Recharge', 'touché fort (' + Math.round(FANAL.seuil * 100) + ' % de sa vie perdue en ' + sec(FANAL.fenetre) + '), il s’éteint ' + sec(FANAL.calme) + ' et n’attire plus personne. Il reste solide, mais finit par crever : à toi de le soutenir (ouvrières, nid)']);
    rows.push(['Limite', FANAL.cap + ' fanaux au plus, reliés au réseau (coupé du réseau, il s’éteint)']);
  }
  if (d.ruchevol) {
    rows.push(['Envol', 'une fois mûre, elle s’élève en ' + sec(RUCHE.lift) + ' sous son ballon de chair et devient mobile. Sélectionne-la, ' + gesteVerbe() + ' « Déplacer » puis un point de la carte : elle y dérive tout droit, par-dessus tout, à ' + num(RUCHE.speed) + ' tuile par seconde']);
    rows.push(['Fil de soie', 'elle reste reliée à la colonie : le point visé doit se trouver à ' + RUCHE.range + ' tuiles au plus d’un tentacule relié, d’une liane ou d’un organe. Au-delà, elle refuse']);
    rows.push(['Dards', 'toutes les ' + sec(RUCHE.strike) + ', elle lâche un dard sur l’humain au sol le plus proche dans ' + RUCHE.reach + ' tuiles : ' + RUCHE.damage + ' dégâts en zone de ' + num(RUCHE.splash) + ' tuile. Elle ne touche pas les volants']);
    rows.push(['Vue', 'elle repère les humains à moins de ' + RUCHE.sight + ' tuiles (pas de brouillard de guerre : un repère doré les marque à l’écran)']);
    rows.push(['Ralliement', 'les frelons de l’Aérodrome qui n’ont pas de cible patrouillent autour de la ruche en l’air la plus proche']);
    rows.push(['Fragile', RUCHE.hp + ' points de vie en l’air ; les tireurs qui visent l’air (et les drones) l’abattent. Elle s’écrase alors : ' + RUCHE.crash + ' dégâts en zone aux humains dessous, et la souche au sol est perdue']);
    rows.push(['Limite', RUCHE.cap + ' ruches flottantes au plus. Chacune pèse ' + num(RUCHE.upkeep) + ' créatures dans l’entretien du cerveau une fois envolée']);
  }
  if (d.abysse) {
    const min = (t: number): string => num(t / TPS / 60, 1);
    rows.push(['Au bord du lac', 'sur le tapis, à ' + KRAKEN.rayonPose + ' tuiles au plus d’un grand lac : au moins ' + KRAKEN.lacMin + ' tuiles d’eau reliées. Un seul par planète, réservé au stade ' + d.stage + '. Chantier de ' + min(d.buildTicks) + ' min']);
    rows.push(['Le Kraken', 'couvé par l’Abysse après ' + attenteMega(KRAKEN.couvaison, 'abysse') + ' minutes d’attente, puis le prix de l’éclosion est payé : ' + costWords(d.spawnCost ?? {}) + '. Il naît dans l’eau du lac voisin ; un seul en vie à la fois']);
    rows.push(['Ordre', 'sélectionne l’Abysse et ' + gesteVerbe() + ' « Envoyer le Kraken » puis une tuile d’eau : il nage jusqu’à ce lac s’il est relié à l’eau où il se trouve, et le garde. Les consignes de l’organe valent aussi (Assaut : il va vers la rive la plus proche d’un bastion)']);
  }
  if (d.arche) {
    const min = (t: number): string => num(t / TPS / 60, 1);
    rows.push(['Merveille', 'une seule par planète, réservée au stade ' + d.stage + '. Chantier de ' + min(d.buildTicks) + ' min au sol, sur le tapis : fragile, il peut être abattu. Achevé, l’organe disparaît et l’Arche s’élève en ' + sec(ARCHE.lift)]);
    rows.push(['Déplacement', 'sélectionne-la, ' + gesteVerbe() + ' « Déplacer » puis un point de la carte : elle y dérive tout droit à ' + num(ARCHE.speed) + ' tuile par seconde, très lentement, sans limite de portée']);
    rows.push(['Ancre mobile', 'là où elle plane, elle compte comme un second cerveau : fais pousser jusqu’à ' + ARCHE.racines + ' tentacules depuis la tuile qu’elle survole, et pose des organes sur son tapis (' + ARCHE.rayon + ' tuiles autour), même à des centaines de tuiles de la colonie']);
    rows.push(['Cordon aérien', 'ces pousses sont reliées au cerveau tant que l’Arche reste au-dessus : leurs ressources voyagent par un cordon à ' + Math.round(ARCHE.cordon * 100) + ' % de la vitesse normale. Si elle s’éloigne, elles restent mais sont coupées du réseau : elles dépérissent comme toute branche coupée']);
    rows.push(['Défense', 'toutes les ' + sec(ARCHE.strike) + ', ' + ARCHE.darts + ' dards sur les humains au sol dans ' + ARCHE.reach + ' tuiles (' + ARCHE.damage + ' dégâts en zone de ' + num(ARCHE.splash) + ' tuile). Son aura soigne de ' + num(ARCHE.soin.pct * 100, 1) + ' % de leur vie par seconde les organes à moins de ' + ARCHE.soin.rayon + ' tuiles']);
    rows.push(['Fragile', num(ARCHE.hp) + ' points de vie ; les tireurs antiaériens, les balistes et les drones la visent. À zéro elle s’écrase (' + ARCHE.crash + ' dégâts en zone de ' + num(ARCHE.crashR) + ' tuiles aux humains dessous), la merveille est perdue et ses pousses sont coupées']);
  }
  if (id === 'arbremonde') {
    const min = (t: number): string => num(t / TPS / 60, 1);
    rows.push(['Merveille', 'un seul par planète, réservé au stade ' + d.stage + '. Le chantier dure ' + min(d.buildTicks) + ' min : fragile et visible de très loin, il attire les humains à ' + ARBRE.attire + ' tuiles et provoque un assaut spécial qui marche droit sur lui']);
    rows.push(['Aura', 'achevé et relié, dans un rayon de ' + ARBRE.radius + ' tuiles : les organes regagnent ' + num(ARBRE.regen.organe * 100, 1) + ' % de leur vie par seconde, les tentacules ' + num(ARBRE.regen.segment * 100, 1) + ' %, et l’entretien de ce qu’il couvre baisse de ' + Math.round(ARBRE.upkeepCut * 100) + ' %']);
    rows.push(['Spores', 'toutes les ' + sec(ARBRE.volee.every) + ', une volée de ' + ARBRE.volee.n + ' spores ailées gratuites contre les humains à moins de ' + ARBRE.volee.reach + ' tuiles']);
    rows.push(['Conquête', 'tes créatures et tes bombardes font +' + Math.round((ARBRE.siege - 1) * 100) + ' % de dégâts aux bastions et avant-postes, et la capture des sites va ' + Math.round((ARBRE.capture - 1) * 100) + ' % plus vite']);
    rows.push(['Chute', 'abattu, il laisse une ruine et un choc de ' + sec(ARBRE.choc.ticks) + ' : entretien x' + num(ARBRE.choc.upkeep) + ', pousse et éclosions ralenties, ' + Math.round(ARBRE.choc.wound * 100) + ' % de vie perdue dans l’aura et ' + Math.round(ARBRE.choc.stock * 100) + ' % de ta biomasse. Un chantier abattu ne coûte que la moitié du choc']);
  }
  if (d.maxRate) rows.push(['Débit', 'réglable de 0 à ' + num(d.maxRate, 1) + ' par seconde, sur sa fiche (' + gesteVerbe() + ' l’organe en vue libre)']);

  { const yl = (d as { yield?: number }).yield; if (yl) rows.push(['Production', '+' + num(yl) + ' de biomasse par seconde, en continu, tant qu’il est relié']); }
  if (d.spawn) {
    const mc = CREATURES[d.spawn];
    if (mc.mega) rows.push(['Méga-bibittes', 'éclosion très lente et très chère, une seule de chaque en vie à la fois ; elle est annoncée à l’écran. Les prix détaillés sont dans la fiche de chaque créature']);
    rows.push(['Éclosion', unCrea(d.spawn) + ' toutes les ' + sec(d.spawnTicks || 0) + (d.spawnCost ? ' pour ' + costWords(d.spawnCost) : '') + ', ' + (d.brood || 0) + ' créatures entretenues par organe']);
  }
  if (d.spawns && d.spawns.length > 1) {
    rows.push(['Consigne', 'sur sa fiche, tu choisis ce qui éclot (' + d.spawns.map((c) => low(CREATURES[c].name)).join(', ') + ') et la posture des créatures']);
  }
  return rows;
}

/** Construit le contenu du codex dans `body` (zone défilante) et sa navigation dans `nav`. */
export function buildCodex(nav: HTMLElement, body: HTMLElement, onEpargne?: (c: CibleEpargne) => void): { effacerRecherche(): void } {
  // sur téléphone, le sommaire est une liste repliable plutôt que des onglets coupés
  const sum = h('button', 'vx-btn vx-cx-sum', 'Sommaire', nav);
  sum.addEventListener('click', () => nav.classList.toggle('vx-open'));
  nav.addEventListener('click', (e) => { if (e.target !== sum && !(e.target as HTMLElement).closest('.vx-cx-search')) nav.classList.remove('vx-open'); });

  // recherche par nom : filtre les fiches (organes, créatures, humains, météo, boss…) sans toucher au jeu
  const zone = h('div', 'vx-cx-search', undefined, nav);
  const champ = h('input', 'vx-cx-champ', undefined, zone) as HTMLInputElement;
  champ.type = 'search';
  champ.placeholder = 'Chercher une fiche';
  champ.setAttribute('aria-label', 'Chercher une fiche du Codex par nom');
  champ.autocomplete = 'off';
  champ.spellcheck = false;
  const etat = h('span', 'vx-cx-resultat', undefined, zone);
  etat.setAttribute('role', 'status');
  const filtre = (): void => {
    const q = champ.value;
    const actif = q.trim() !== '';
    body.classList.toggle('vx-cx-filtre', actif);
    let total = 0;
    const secs = Array.from(body.querySelectorAll<HTMLElement>('.vx-cx-sec'));
    const boutons = Array.from(nav.querySelectorAll<HTMLElement>('.vx-cx-nav'));
    secs.forEach((s, i) => {
      let n = 0;
      const cibles = Array.from(s.querySelectorAll<HTMLElement>('.vx-cx-entry, .vx-cx-rules > li'));
      for (const c of cibles) {
        const nom = (c.querySelector('.vx-cx-name b, :scope > b') as HTMLElement | null)?.textContent ?? '';
        const ok = !actif || correspond(nom, q);
        c.classList.toggle('vx-cx-off', !ok);
        if (ok) n++;
      }
      total += n;
      s.classList.toggle('vx-cx-off', actif && n === 0);
      if (boutons[i]) boutons[i].classList.toggle('vx-cx-off', actif && n === 0);
    });
    etat.textContent = actif ? (total === 0 ? 'Aucune fiche' : total + (total > 1 ? ' fiches' : ' fiche')) : '';
    body.scrollTop = 0;
  };
  champ.addEventListener('input', filtre);
  champ.addEventListener('keydown', (e) => {
    // Échap vide d'abord la recherche ; champ vide, il remonte et ferme le Codex. Les autres touches ne vont pas au jeu.
    if (e.key === 'Escape') { if (champ.value !== '') { e.stopPropagation(); e.preventDefault(); champ.value = ''; filtre(); } return; }
    e.stopPropagation();
  });
  const up = BRAIN.upkeep;
  /** bouton « Épargner » d'une entrée très chère (organe ou méga-bibitte) : le Hud en tient le libellé à jour */
  const epargnerBtn = (parent: HTMLElement, c: CibleEpargne | null): void => {
    if (!onEpargne || c === null) return;
    const b = h('button', 'vx-btn vx-cx-epargne', 'Épargner', parent);
    b.dataset.epargne = c.kind + ':' + c.id;
    b.title = 'Garde de côté le prix : nodules, glandes et méga-bibittes concurrentes n’y touchent plus (défense et réparations continuent).';
    b.addEventListener('click', () => onEpargne(c));
  };

  // ------------------------------------------------------------ règles clés
  const rules = section(body, nav, body, 'Règles clés');
  const ul = h('ul', 'vx-cx-rules', undefined, rules);
  const geste = isCoarse() ? 'touche' : 'clique'; // à la souris on clique, au doigt on touche
  const rule = (title: string, text: string): void => {
    const li = h('li', undefined, undefined, ul);
    h('b', undefined, title, li);
    h('span', undefined, text, li);
  };
  rule('Rien ne pousse sans biomasse.',
    'Chaque tuile de tentacule coûte ' + costWords(TENTACLE.cost) + ', chaque organe a son prix. Commence par les arbres et la faune, étends-toi ensuite.');
  if ('nodule' in (ORGANS as Record<string, unknown>)) {
    const nd = (ORGANS as unknown as Record<string, { sector?: number }>).nodule;
    rule('Le nodule travaille à ta place.',
      'Amène un tentacule dans une zone riche, pose un nodule, il s’occupe du reste : ce mini-cerveau greffé sur un tentacule envoie seul des branches vers les ressources de son secteur'
      + (nd.sector ? ' (' + nd.sector + ' tuiles autour de lui)' : '') + ' et rétracte celles qui ne rapportent plus. Ses branches portent une fine nervure claire.');
  }
  rule('Le cerveau a un métabolisme.',
    'Chaque seconde il brûle de la biomasse : ' + num(up.perSegment * 100) + ' pour 100 segments, ' + num(up.perOrgan) + ' par organe, ' + num(up.perCreature) + ' par créature. '
    + 'À zéro c’est la famine : le cerveau perd ' + up.famineDamagePerSec + ' points de vie par seconde. Absorbe davantage, ou taille les branches mortes avec l’outil Retirer.');
  {
    const all = [1, 2, 3, 4].map((n) => brainSize(n)).filter((s): s is NonNullable<typeof s> => !!s);
    rule('Le cerveau grandit à chaque stade.',
      all.length
        ? 'Il passe de ' + all.map((s) => (2 * s.r + 1) + ' x ' + (2 * s.r + 1)).join(', puis ') + ' tuiles. Plus gros, il porte plus de racines (' + all.map((s) => s.roots).join(', ')
          + ' tentacules partant du cerveau), encaisse mieux et débloque organes, évolutions et matières. Avec l’outil Tentacule, ' + geste + ' le cerveau pour faire partir une nouvelle branche de lui.'
        : 'Chaque stade le fait grossir : plus de racines, plus de vie, de nouveaux organes et de nouvelles évolutions. Avec l’outil Tentacule, ' + geste + ' le cerveau pour faire partir une nouvelle branche de lui.');
  }
  rule('Les paquets remontent vers le cerveau.',
    'Un segment enraciné sur une ressource l’absorbe et envoie des paquets, un par segment à la fois. Aux embranchements, les branches passent à tour de rôle : une ligne saturée ralentit tout ce qui est derrière.');
  rule('Les tentacules grossissent avec le débit.',
    'Après ' + TENTACLE.thicken[2] + ' paquets un segment passe en grosseur 2, après ' + TENTACLE.thicken[3] + ' en grosseur 3. '
    + 'Plus gros, il transporte plus vite (' + [1, 2, 3].map((l) => num(TPS / TENTACLE.moveTicks[l], 1)).join(', puis ') + ' tuiles par seconde) et encaisse mieux ('
    + [1, 2, 3].map((l) => TENTACLE.hp[l]).join(', ') + ' points de vie).');
  rule('Joindre deux tentacules.',
    'Avec l’outil Tentacule, choisis un départ (' + geste + ' un tentacule ou le cerveau), puis ' + geste + ' un autre tentacule : le tracé s’y soude. '
    + 'Sur une branche grise, coupée du cerveau, la jonction la rebranche et elle revit. Entre deux branches vivantes, elle crée un raccourci : les paquets prennent le chemin le plus court. '
    + 'Si la jonction ne raccourcit rien, elle est refusée et la raison s’affiche.');
  rule('Un tentacule coupé isole ce qui est derrière.',
    'Les segments coupés du cerveau dépérissent (' + num(TENTACLE.witherPerSec, 1) + ' points de vie par seconde) et les organes posés là s’éteignent. Repousse un tentacule pour les relier avant qu’ils meurent.');
  rule('Le minerai brut doit être digéré.',
    'Le cerveau le fait seul mais lentement. Un digesteur posé sur le tapis vivant puise le minerai dans le stock et le digère bien plus vite, sans jamais bloquer un tentacule. ' + (isCoarse() ? 'Touche' : 'Clique') + '-le en vue libre pour régler son débit ou choisir ce qu’il digère.');
  rule('Les glandes fusionnent deux matières.',
    'Une glande posée sur le tapis vivant puise ses ingrédients dans le stock et y dépose le produit, selon la recette choisie sur sa fiche (' + RECIPES.map((r) => costWords(r.in) + ' = ' + low(ITEMS[r.out].name)).join(' ; ') + '). Son débit se règle, et elle laisse toujours ' + GLAND_RESERVE + ' de biomasse au stock.');
  rule('Le tapis vivant porte les organes.',
    'Il s’étend à ' + TENTACLE.tapisRadius + ' tuiles autour de chaque tentacule relié et à ' + TENTACLE.brainTapisRadius + ' tuiles autour du cerveau au départ (de plus en plus aux stades suivants). Presque tous les organes se posent dessus. Seuls ' + listNames(ORGAN_ORDER.filter((o) => ORGANS[o].place === 'ligne').map((o) => low(ORGANS[o].name)), 9) + ' se greffent sur un tentacule. Il ne couvre pas la roche ; sur l’eau il vire au bleu-gris rayé : on n’y construit pas.');
  rule('Les défenses puisent dans ton stock.',
    'Chaque tir consomme un peu de matière. Pas de stock, pas de tir. Le cerveau fouette aussi seul ce qui approche à moins de ' + BRAIN.lash.range + ' tuiles.');
  rule('L’alerte monte quand tu absorbes des gisements.',
    'Chaque segment enraciné compte (les arbres très peu), ainsi que les organes, les créatures, les évolutions, les avant-postes détruits et le temps qui passe. Plus l’alerte est haute, plus l’assaut suivant est lourd.');
  rule('La direction de l’assaut est annoncée.',
    'Une flèche au bord de l’écran et sur la mini-carte montre d’où viendront les humains, et le panneau Assaut détaille ce qui arrive. Premier assaut après ' + num(WAVES.firstDelay / TPS / 60, 1) + ' min, puis ' + Math.round(WAVES.calm / TPS) + ' s de répit entre deux assauts' + repitFinTexte() + '. Tous les ' + BOSS.every + ' assauts, un boss mène la charge : un Croiseur aérien aux assauts ' + assautsTexte('croiseur', 1, 2) + ', un Mécha-goliath aux assauts ' + assautsTexte('mecha', 1, 2) + '. Le premier Mécha-goliath vient plus tôt, à l’assaut qui suit ton arrivée au stade ' + MECHA_STADE + ' (l’assaut ' + BOSS.every + ' est un assaut ordinaire). Un boss est annoncé à l’avance dans le panneau Assaut et sa vie s’affiche en haut de l’écran.');
  try {
    const cq = CONQUEST, rp = CONQUEST.reprisal;
    rule('Conquérir la planète : bastions, puis forteresse.',
      'Chaque planète compte un nombre connu de bastions (' + cq.bastionsBase + ' sur la première, ' + cq.bastionsPerPlanet + ' de plus à chaque planète) et une forteresse, protégée par un bouclier tant qu’un bastion tient. '
      + 'Des flèches bleues au bord de l’écran et des losanges sur la mini-carte les indiquent ; le panneau Domination (touche G) donne leur distance. Détruis tous les bastions, puis la forteresse : la planète est conquise.');
    rule('Les humains ripostent.',
      'Chaque bastion détruit monte les représailles d’un cran : bastions et forteresse restants gagnent ' + Math.round(rp.hp * 100) + ' % de vie et ' + Math.round(rp.damage * 100) + ' % de dégâts, les assauts grossissent de ' + Math.round(rp.budget * 100) + ' %. '
      + 'Un bastion tire à ' + cq.bastion.range + ' tuiles et sort sa garnison quand tu approches à ' + cq.bastion.garrisonRange + ' tuiles : installe couveuses et défenses avant de frapper.');
    rule('Essaimer vers la planète suivante.',
      'Une planète conquise permet d’essaimer (' + costWords(SWARM.cost) + ') : tu repars de zéro sur un monde nouveau (' + BIOMES.map((b) => low(b.name)).join(', ') + '), plus riche, mais aux assauts plus nombreux (' + Math.round(WAVES.foule.parPlanete * 100) + ' % de foule en plus par planète) : les humains ne durcissent que peu (' + Math.round(PLANET_STEP.hp * 100) + ' % de vie en plus par planète, au plus ' + Math.round((PLANET_STEP.hpCap - 1) * 100) + ' %), avec un gène de plus choisi parmi trois et gardé pour toujours.');
    rule('Cicatrices et nids de larves.',
      'Un organe détruit par les humains laisse une cicatrice, une silhouette fantôme. Un nid de larves rebranche les branches coupées, soigne et refait pousser les organes de son secteur. L’outil Retirer efface une cicatrice dont tu ne veux plus.');
  } catch { /* contenu plus ancien : pas de conquête */ }
  rule('Les avant-postes humains tiennent le terrain.',
    'On les trouve à plus de ' + OUTPOST.minDist + ' tuiles du cerveau. Ils tirent à ' + OUTPOST.range + ' tuiles et envoient des patrouilles à partir de l’assaut ' + OUTPOST.patrolFromWave + '. En détruire un rapporte ' + costWords(OUTPOST.loot) + '.');
  // le contenu de fin de partie vient après les bases : un nouveau venu lit d’abord ce qu’il vit dans ses premières minutes
  rule('Épargner pour une merveille.',
    'Serpent céleste, Kraken, Arbre-monde, Porte-nuée coûtent des dizaines de milliers de biomasse, et la colonie dépense sans cesse. ' + gesteVerbe(true) + ' « Épargner » sur leur fiche ou leur entrée du Codex : le prix est mis de côté, nodules, glandes et méga-bibittes concurrentes n’y touchent plus (réparations, défense et entretien continuent), une pastille suit l’avancement, puis « Lancer ».');
  rule('Épargne : la colonie se mobilise.',
    'Tant qu’une épargne est active au stade Cortex, toute la colonie travaille pour la cible : les mycéliums rendent ' + Math.round((MOBILISATION.fungus - 1) * 100) + ' % de plus, digesteurs et glandes travaillent ' + num(MOBILISATION.plantRate) + ' fois plus vite, le cerveau jeûne (entretien réduit de ' + Math.round((1 - MOBILISATION.jeune) * 100) + ' %) et les nodules continuent de viser l’or, le méthane et le fer que la cible attend, au-delà de leur plafond habituel. Le reste dépend de toi : un grand champ de mycéliums près du cerveau, des glandes à neurogel en plus, des défenses qui tiennent. Un joueur appliqué compte 10 à 25 minutes de Cortex pour un Arbre-monde, 20 à 35 pour le Serpent céleste (épargne d’abord, l’une après l’autre, les deux méga-bibittes qui le débloquent).');
  rule('Bac à sable.', 'Pour essayer les contenus très chers sans les mériter : bouton « Bac à sable » de l’accueil (menu, Nouvelle partie). Planète, stade et graine au choix, ressources illimitées, mégas, boss, météos et merveilles posées achevées. C’est une partie à part : rien n’y compte pour les hauts faits ni les records.');

  // ------------------------------------------------------------ bestiaire illustré
  {
    const bs = section(body, nav, body, 'Bestiaire');
    const reg = registreBestiaire();
    const groupes = groupesBestiaire();
    const total = groupes.reduce((n, g) => n + g.fiches.length, 0);
    const compteur = h('p', 'vx-cx-desc vx-bs-compte', undefined, bs);
    const majCompteur = (): void => { compteur.textContent = reg.liste().length + ' sur ' + total + ' rencontrés dans ta carrière. Les silhouettes noires attendent encore leur première apparition à l’écran. ' + gesteVerbe(true) + ' une vignette pour ouvrir sa fiche.'; };
    majCompteur();
    try { window.addEventListener('voracine-bestiaire', majCompteur); } catch { /* sans fenêtre */ }
    for (const g of groupes) {
      const bloc = h('div', 'vx-bs-groupe', undefined, bs);
      h('h4', undefined, g.groupe.titre, bloc);
      const grille = h('div', 'vx-bs-grille', undefined, bloc);
      for (const f of g.fiches) {
        const b = h('button', 'vx-bs-tuile', undefined, grille);
        b.type = 'button';
        b.appendChild(portraits.creer(f, { w: TAILLE_VIGNETTE.w, h: TAILLE_VIGNETTE.h, anime: false, rencontre: () => reg.a(f.cle) }));
        const nom = h('span', 'vx-bs-nom', undefined, b);
        const maj = (): void => { const v = reg.a(f.cle); nom.textContent = nomVignette(f, v); b.title = v ? f.nom : 'Pas encore rencontré : ouvre la fiche'; b.setAttribute('aria-label', v ? f.nom : 'Unité pas encore rencontrée, ouvrir sa fiche (' + f.nom + ')'); b.classList.toggle('vx-bs-inconnu', !v); };
        maj();
        try { window.addEventListener('voracine-bestiaire', maj); } catch { /* sans fenêtre */ }
        b.addEventListener('click', () => {
          const cible = body.querySelector('[data-bestiaire="' + f.cle + '"]') as HTMLElement | null;
          if (!cible) return;
          const go = (): void => { body.scrollTop = Math.max(0, body.scrollTop + cible.getBoundingClientRect().top - body.getBoundingClientRect().top - 8); };
          go(); window.setTimeout(go, 60);
          cible.classList.add('vx-cx-flash');
          window.setTimeout(() => cible.classList.remove('vx-cx-flash'), 2000);
        });
      }
    }
  }

  // ------------------------------------------------------------ matières
  const mat = section(body, nav, body, 'Matières');
  for (const id of ITEM_ORDER) {
    const e = entry(mat, dotIcon(ITEMS[id].color), ITEMS[id].name);
    h('p', 'vx-cx-desc', ITEMS[id].desc, e);
    const rows: [string, string][] = [];
    const so = sources(id), us = uses(id);
    if (so.length) rows.push(['Vient de', so.join('. ') + '.']);
    if (us.length) rows.push(['Sert à', us.join('. ') + '.']);
    facts(e, rows);
  }

  // ------------------------------------------------------------ ADN : familles d'organes (rangs calculés depuis ADN et EVOLUTIONS)
  const adn = section(body, nav, body, 'ADN : familles d’organes');
  h('p', 'vx-cx-desc', 'L’ADN fossile s’achète en rangs, de 1 à 5, pour cinq familles d’organes (panneau Évolution, catégorie ADN). Un premier rang coûte ' + ADN.cout + ' ADN (un fossile génétique suffit) et les Dards comme les Fouets sont ouverts dès le premier stade. Chaque rang est permanent : il reste d’une planète à l’autre, comme l’ADN non dépensé. En échange, les humains s’adaptent : ' + Math.round(ADN.parRang * 100) + ' % de foule en plus par rang acquis.', adn);
  for (const fid of FAMILLES_ADN) {
    const f = ADN.familles[fid];
    const e = entry(adn, dotIcon(ITEMS.adn.color), f.nom, 'Dès le stade ' + STAGE_NAMES[f.stade]);
    h('p', 'vx-cx-desc', 'Organes visés : ' + ciblesFamilleAdn(fid) + '.', e);
    const rows: [string, string][] = f.rangs.map((r, i): [string, string] => ['Rang ' + (i + 1), texteRangAdn(r, fid) + ' (' + Math.ceil(ADN.cout * Math.pow(ADN.croissance, i) - 1e-9) + ' ADN)']);
    facts(e, rows);
  }

  // ------------------------------------------------------------ organes
  const org = section(body, nav, body, 'Organes');
  for (const id of ORGAN_ORDER) {
    const d = ORGANS[id];
    const e = entryPortrait(org, fichePour('organe', id), d.name, 'Stade ' + d.stage + ', ' + STAGE_NAMES[d.stage]);
    (e.parentElement as HTMLElement).dataset.organ = id;
    h('p', 'vx-cx-desc', d.desc, e);
    const cost = h('div', 'vx-cx-cost', undefined, e);
    h('span', 'vx-label', 'Coût', cost);
    costChips(cost, d.cost);
    const rows = organFacts(id);
    facts(e, rows);
    epargnerBtn(e, cibleOrgane(id));
  }

  // ------------------------------------------------------------ recettes
  const rec = section(body, nav, body, 'Recettes des glandes');
  h('p', 'vx-cx-desc', 'Une glande de synthèse posée sur le tapis vivant fabrique la recette choisie sur sa fiche, en puisant ses ingrédients dans le stock du cerveau.', rec);
  for (const r of RECIPES) {
    const row = h('div', 'vx-cx-recipe', undefined, rec);
    const ins = h('span', 'vx-cx-rin', undefined, row);
    let first = true;
    for (const id of ITEM_ORDER) {
      const n = r.in[id];
      if (!n) continue;
      if (!first) h('span', 'vx-cx-op', '+', ins);
      first = false;
      const c = h('span', 'vx-cx-ing', undefined, ins);
      c.appendChild(dotIcon(ITEMS[id].color));
      h('span', undefined, n + ' ' + low(ITEMS[id].name), c);
    }
    h('span', 'vx-cx-op', '=', row);
    const o = h('span', 'vx-cx-ing vx-cx-out', undefined, row);
    o.appendChild(dotIcon(ITEMS[r.out].color));
    h('span', undefined, '1 ' + low(ITEMS[r.out].name), o);
    h('span', 'vx-cx-time', 'débit réglable sur la fiche de la glande', row);
  }

  // ------------------------------------------------------------ stades
  const st = section(body, nav, body, 'Stades du cerveau');
  for (let n = 1; n < STAGE_NAMES.length; n++) {
    const up2 = EVOLUTIONS.find((e) => e.toStage === n);
    const e = entry(st, null, 'Stade ' + n + ', ' + STAGE_NAMES[n]);
    if (up2) {
      h('p', 'vx-cx-desc', up2.desc, e);
      const cost = h('div', 'vx-cx-cost', undefined, e);
      h('span', 'vx-label', 'Coût du passage', cost);
      costChips(cost, up2.cost);
    } else h('p', 'vx-cx-desc', 'Le stade de départ : le cerveau vient de tomber du ciel.', e);
    const rows: [string, string][] = [];
    const sz = brainSize(n);
    if (sz) {
      rows.push(['Cerveau', (2 * sz.r + 1) + ' x ' + (2 * sz.r + 1) + ' tuiles, ' + num(sz.hp) + ' points de vie, fouet à ' + num(sz.lash) + ' tuiles' + (sz.tapis ? ', tapis vivant à ' + sz.tapis + ' tuiles' : '')]);
      if (sz.roots) rows.push(['Racines', sz.roots + ' tentacules peuvent partir du cerveau']);
    }
    const organs = ORGAN_ORDER.filter((o) => ORGANS[o].stage === n).map((o) => low(ORGANS[o].name));
    if (n === 1) organs.unshift('tentacule');
    if (organs.length) rows.push(['Organes', organs.join(', ')]);
    const evos = EVOLUTIONS.filter((x) => x.stage === n && !x.toStage).map((x) => x.name + ' (' + (x.famille !== undefined ? 'famille d’organes, rangs d’ADN : voir la section ADN' : low(x.desc.replace(/\.$/, ''))) + ')');
    if (evos.length) rows.push(['Évolutions', evos.join(' ; ')]);
    facts(e, rows);
  }

  // ------------------------------------------------------------ humains
  const hu = section(body, nav, body, 'Humains');
  const hs = (Object.keys(HUMANS) as HumanId[]).sort((a, b) => HUMANS[a].fromWave - HUMANS[b].fromWave);
  for (const id of hs) {
    const d = HUMANS[id];
    const e = entryPortrait(hu, fichePour('humain', id), d.name,
      id === 'excavatrice' ? 'BOSS d’épreuve de la récolte, dès la planète ' + BOSS.excavatrice.planeteMin + ', assaut ' + BOSS.excavatrice.assaut : id === 'portique' ? 'BOSS d’épreuve des plusieurs fronts, dès la planète ' + BOSS.portique.planeteMin + ', assaut ' + BOSS.portique.assaut : id === 'regie' ? 'BOSS d’épreuve du drapeau et des postures, dès la planète ' + BOSS.regie.planeteMin + ', assaut ' + BOSS.regie.assaut : id === 'pompe' ? 'BOSS d’épreuve de l’économie, dès la planète ' + BOSS.pompe.planeteMin + ', assaut ' + BOSS.pompe.assaut : id === 'phare' ? 'BOSS d’épreuve, dès la planète ' + BOSS.phare.planeteMin + ', assaut ' + BOSS.phare.assaut : id === 'moissonneuse' ? 'BOSS d’épreuve, planète 1 à l’assaut ' + BOSS.moissonneuse.assauts[1] + ', planète 2 à l’assaut ' + BOSS.moissonneuse.assauts[2] : id === 'gyrodyne' ? 'BOSS d’épreuve volant, dès la planète ' + BOSS.gyrodyne.planeteMin + ', assaut ' + BOSS.gyrodyne.assaut : id === 'rouleau' ? 'BOSS d’épreuve, planètes 1 à ' + BOSS.rouleau.planeteMax + ', assaut ' + BOSS.rouleau.assaut : id === 'mecha' ? 'BOSS, le premier à l’assaut qui suit l’arrivée au stade ' + MECHA_STADE + ', puis aux assauts ' + assautsTexte('mecha', 1, 2) + '…' : id === 'croiseur' ? 'BOSS, assauts ' + assautsTexte('croiseur', 1, 2) + '… (et ' + assautsBoss('croiseur', BOSS.croiseurPlanet, 8).filter((a) => !assautsBoss('croiseur', 1, 8).includes(a)).slice(0, 2).join(', ') + '… dès la planète ' + BOSS.croiseurPlanet + ')' : id === 'zeppelin' ? 'BOSS, dès la planète ' + BOSS.zeppelinPlanet + ', assauts ' + assautsTexte('zeppelin', BOSS.zeppelinPlanet, 3) + '… (entre deux Croiseurs)' : id === 'titan' ? 'Colosse, dès l’assaut ' + 2 * BOSS.every + ' et aux sorties de la forteresse' : id === 'camion' ? 'Convoi de ravitaillement, dès le stade ' + CONVOI.fromStage : d.vsAir !== undefined ? 'Riposte aux volants, dès l’assaut ' + d.fromWave : d.reveal !== undefined ? 'Riposte aux fouisseuses, dès l’assaut ' + d.fromWave : d.vsMega !== undefined ? 'Riposte aux méga-bibittes, dès l’assaut ' + d.fromWave : d.role === 'lanceflammes' ? 'Riposte aux masses, dès la planète ' + LANCEFLAMMES.planete + ' et l’assaut ' + d.fromWave : d.role === 'brouilleur' ? 'Brouillage, dès la planète ' + BROUILLEUR.planete + ' et l’assaut ' + d.fromWave : 'Dès l’assaut ' + d.fromWave);
    const rows: [string, string][] = [];
    if (id === 'camion') {
      // convoi de ravitaillement : pas d'arme, des règles propres
      rows.push(['Vie', num(d.hp)]);
      rows.push(['Déplacement', 'au sol, ' + num(CONVOI.speed) + ' tuiles par seconde, tout le convoi à la même allure']);
      rows.push(['Convoi', CONVOI.trucks.min + ' à ' + CONVOI.trucks.max + ' camions et ' + CONVOI.escort.min + ' à ' + CONVOI.escort.max + ' soldats d’escorte, un convoi toutes les ' + Math.round(CONVOI.gapMin / TPS / 60) + ' à ' + Math.round(CONVOI.gapMax / TPS / 60) + ' minutes dès le stade ' + CONVOI.fromStage + ', jamais pendant un assaut. Trajet annoncé ' + Math.round(CONVOI.announce / TPS) + ' s à l’avance, en pointillé jaune sur la carte et la minicarte.']);
      rows.push(['Il ne cherche pas le combat', 'il roule d’un bout à l’autre ; l’escorte riposte seulement si on l’attaque. Tes créatures en posture Chasse le rejoignent.']);
      rows.push(['Butin', costWords(CONVOI.loot) + ' par camion détruit, et parfois ' + CONVOI.neurogel.n + ' de neurogel']);
      rows.push(['Pillard', 'un convoi entièrement détruit rapporte en plus ' + costWords(CONVOI.bonus) + ' et le haut fait Pillard']);
      rows.push(['S’il arrive', 'le bastion visé gagne un peu de vie et de garnison par camion arrivé (modéré, limité par bastion)']);
      if (d.desc) rows.push(['Tactique', d.desc]);
      facts(e, rows);
      continue;
    }
    rows.push(['Vie', num(d.hp)]);
    // Croiseur et Zeppelin n'ont pas d'arme de corps (dégâts et portée à 0) : leurs bombes et largages sont détaillés plus bas
    if (d.damage > 0) rows.push(['Attaque', d.damage + ' dégâts toutes les ' + sec(d.cooldown) + ', portée ' + num(d.range) + ' tuiles'
      + (d.vsStructure !== 1 ? ', dégâts x' + num(d.vsStructure) + ' contre tentacules et organes' : '')]);
    else rows.push(['Attaque', d.role === 'brouilleur' ? 'aucune arme : il ne blesse personne, son antenne brouille seulement les phéromones (voir plus bas)' : d.role === 'excavatrice' ? 'aucune arme : elle ne blesse ni le cerveau, ni les organes, ni les créatures ; elle détourne la récolte des racines (voir plus bas)' : d.role === 'portique' ? portiqueAttaqueTexte() : d.role === 'regie' ? 'aucune arme : elle ne blesse ni le cerveau, ni les organes ; son antenne brouille les phéromones de tes créatures et coordonne son escorte (voir plus bas)' : d.role === 'pompe' ? 'aucune arme : elle ne blesse ni le cerveau, ni les organes, ni les créatures ; seulement ton stock, aspiré par un tuyau jusqu’à sa cuve (voir plus bas)' : d.role === 'phare' ? 'aucune arme contre le cerveau : son canon-lampe tire ' + BOSS.phare.canon + ' dégâts toutes les ' + sec(BOSS.phare.cadence) + ' sur l’organe sous son faisceau (bien plus s’il est éclairé), et ses soldats frappent ' + Math.round((BOSS.phare.bonus - 1) * 100) + ' % plus fort dans la lumière' : d.role === 'moissonneuse' ? 'aucune arme contre le cerveau ni les organes : sa scie tranche un segment de tentacule toutes les ' + sec(BOSS.moissonneuse.scie) + ' à moins de ' + num(BOSS.moissonneuse.portee) + ' tuiles (la branche visée, et tout ce qu’elle nourrissait est coupé du réseau), et blesse les créatures au sol qui l’approchent (' + BOSS.moissonneuse.creatures + ' par passage)' : d.role === 'gyrodyne' ? 'aucun tir direct : en passe de mitraillage, ' + BOSS.gyrodyne.degats + ' dégâts toutes les ' + sec(BOSS.gyrodyne.tic) + ' aux organes, parois et tentacules à ' + num(BOSS.gyrodyne.rayon) + ' tuile de sa trajectoire, ' + BOSS.gyrodyne.creatures + ' aux créatures au sol, ' + BOSS.gyrodyne.cerveau + ' au cerveau qu’il survole' : d.role === 'rouleau' ? 'aucun tir : il écrase, ' + BOSS.rouleau.degats + ' dégâts toutes les ' + sec(BOSS.rouleau.ecrase) + ' aux organes, parois et tentacules sous ses rouleaux (rayon ' + num(BOSS.rouleau.rayon) + ' tuiles), ' + BOSS.rouleau.creatures + ' aux créatures au sol, ' + BOSS.rouleau.cerveau + ' au cerveau au contact' : d.role === 'zeppelin' ? 'aucun tir direct : tapis de bombes, parachutistes, projecteur et canons des nacelles (voir plus bas)' : 'aucun tir direct : il largue ' + BOSS.croiseur.dropN + ' soldats toutes les ' + sec(BOSS.croiseur.dropEvery) + ' (' + BOSS.croiseur.dropMax + ' largages au plus) et bombarde une ligne de ' + BOSS.croiseur.bombs + ' bombes toutes les ' + sec(BOSS.croiseur.bombEvery) + ' (' + BOSS.croiseur.bombDamage + ' dégâts de zone chacune)']);
    rows.push(['Déplacement', (d.flying ? 'vole (les parois ne l’arrêtent pas ; ' + listNames(organesAntiAir(), 9) + ' et les créatures qui touchent l’air l’atteignent), ' : 'au sol, ') + vitesseTexte(d.speed)]);
    rows.push(['Tire sur les volants', humanHitsAir(d) ? 'oui : arme à distance (portée d’au moins ' + AIR_MIN_RANGE + ' tuiles)' : 'non : il ne voit que ce qui marche']);
    if (d.vsAir !== undefined) rows.push(['Contre les volants', 'dégâts x' + num(d.vsAir) + ' sur les créatures volantes ; son filet les cloue au sol ' + num((d.net ?? 0) / TPS) + ' s (ni mouvement ni tir ; les méga-bibittes y échappent). Il ne vient que si tu as des volants : plus tu en as, plus il est nombreux.']);
    if (d.fusee === true) rows.push(['Fusée éclairante', 'dès la planète ' + FUSEE.planete + ', la nuit, quand une créature volante passe à moins de ' + FUSEE.detect + ' tuiles, il tire une fusée : elle éclaire ' + FUSEE.rayon + ' tuiles pendant ' + num(FUSEE.eclat / TPS) + ' s en descendant lentement. Les noctules qui y entrent lâchent leur proie, fuient la lumière et ne mordent plus ; les humains éclairés ne sont plus dans l’ombre. Recharge ' + num(FUSEE.recharge / TPS) + ' s, ' + FUSEE.max + ' fusées en l’air au plus.']);
    if (d.reveal !== undefined) rows.push(['Flair', 'toute fouisseuse sous terre à moins de ' + num(d.reveal) + ' tuiles est révélée : visible, et touchée par les tirs et les épines. Il ne vient que si tu as des fouisseuses.']);
    if (d.vsMega !== undefined && d.harpon !== undefined) {
      rows.push(['Contre les colosses', 'dégâts x' + num(d.vsMega) + ' sur les méga-bibittes, et son câble de harpon les ralentit de ' + Math.round(d.harpon.slow * 100) + ' % pendant ' + num(d.harpon.ticks / TPS) + ' s. Contre toute autre créature, ses dégâts sont divisés par ' + num(1 / (d.vsLight ?? 1)) + '.']);
      rows.push(['Il vient si tu as des méga-bibittes', 'plus tu en as en vie, plus il est nombreux (jusqu’à ' + RIPOSTE.chasseur.cap + ' par assaut), et un Arbre-monde achevé en attire davantage. Sans méga-bibitte, il ne vient jamais.']);
      rows.push(['Baliste lourde', 'dès qu’une méga-bibitte vit, chaque bastion et la forteresse arment une baliste (une fois pour toutes) : un trait de ' + BALISTE.damage + ' dégâts toutes les ' + Math.round(BALISTE.cooldown / TPS) + ' s sur la méga la plus proche, portée ' + BALISTE.range + ' tuiles.']);
    }
    if (d.role === 'brouilleur') {
      const B = BROUILLEUR;
      rows.push(['Brouillage de phéromones', 'toute créature à moins de ' + B.rayon + ' tuiles de lui ignore le drapeau de ralliement et sa posture (Garde, Patrouille, Assaut) : elle attaque simplement l’humain le plus proche. Un signe en spirale la marque.']);
      rows.push(['Drapeaux de couveuse coupés', 'dans la zone, les couveuses ne guident plus leurs créatures vers leur drapeau, ni le général ni le leur. Hors de la zone, tout fonctionne comme d’habitude.']);
      rows.push(['Fragile et en retrait', num(d.hp) + ' points de vie, aucune arme. Il se tient à ' + B.retrait + ' tuiles derrière l’humain à pied le plus avancé : il faut percer la ligne ou le prendre de loin. Une fois tombé, tout redevient normal sur-le-champ.']);
      rows.push(['Il vient si tu poses des drapeaux', 'à partir de la planète ' + B.planete + ' et de l’assaut ' + d.fromWave + ' ; plus tu as de drapeaux posés (le général et ceux des couveuses), plus il est probable dans un assaut.']);
    }
    if (d.role === 'lanceflammes') {
      const L = LANCEFLAMMES;
      rows.push(['Cône de flammes', 'toute créature au sol dans un cône de ' + num(L.cone.portee) + ' tuiles devant lui subit ' + num(d.damage * L.creature) + ' dégâts par salve (un peu moins au bout), toutes les ' + sec(d.cooldown) + '. Les volants ne sont jamais touchés.']);
      rows.push(['Terrain en feu', 'chaque salve enflamme le sol un instant : ' + num(L.braise.dps) + ' dégâts par seconde aux créatures au sol qui y restent, ' + num(L.braise.ticks / TPS) + ' s.']);
      rows.push(['Réservoir', 'à sa mort, le réservoir dorsal explose sur ' + num(L.reservoir.rayon) + ' tuiles : ' + L.reservoir.creatures + ' dégâts aux créatures au sol, ' + L.reservoir.humains + ' aux humains proches (d’autres lance-flammes compris), un peu aux structures. Abats-le de loin, ou loin de ses camarades.']);
      rows.push(['Il vient quand tu masses tes créatures', 'à partir de la planète ' + L.planete + ' et de l’assaut ' + d.fromWave + ' ; plus tes créatures au sol sont serrées les unes contre les autres, plus il est probable dans un assaut. Éparpille-les ou frappe-le de loin.']);
    }
    if (id === 'gyrodyne') {
      const G = BOSS.gyrodyne;
      rows.push(['Cycle', 'approche, alerte de ' + Math.round(G.alerte / TPS) + ' s (ligne rouge au sol, projecteurs rouges), passe de mitraillage sur ' + G.longueur + ' tuiles, puis il plane ' + Math.round(G.stationne / TPS) + ' s au-dessus du cerveau (à portée de tes aiguillons) et s’éloigne ' + Math.round(G.retrait / TPS) + ' s hors de portée avant de revenir sur une autre ligne. Sous ' + Math.round(G.rage * 100) + ' % de vie il fume et enchaîne plus vite.']);
      rows.push(['Seuls les dégâts aériens le touchent', 'aiguillon, lance-ciel (portée ' + ORGANS.lanceciel.range + ' tuiles, il l’atteint même quand il s’éloigne), méduse-sentinelle, ruche ailée et tes créatures qui touchent l’air. Pose 2 ou 3 aiguillons près du cerveau avant l’assaut ' + G.assaut + '.']);
      rows.push(['S’il n’est pas abattu', 'au bout de ' + Math.round(G.tenue / TPS) + ' s passées près du cerveau, il repart de lui-même, sans butin : pas de défaite automatique, mais ses passes auront fauché tentacules et organes.']);
    }
    if (id === 'excavatrice') {
      const E = BOSS.excavatrice;
      rows.push(['Cible', 'une racine qui récolte, entre ' + E.proche + ' et ' + E.portee + ' tuiles du cerveau : la plus proche d’elle d’abord, puis chaque fois une racine au moins ' + E.pas + ' tuiles plus près du cerveau. La racine visée est encadrée de quatre équerres jaunes au sol, un pointillé la relie à l’excavatrice. Sans racine à prendre, elle creuse à vide à ' + E.arret + ' tuiles du cerveau.']);
      rows.push(['Cycle', 'roue baissée ' + Math.round(E.creuse / TPS) + ' s (elle creuse, blindée : ' + Math.round(E.blinde * 100) + ' % des dégâts), puis roue bourrée ' + Math.round(E.bourrage / TPS) + ' s (arrêtée, flèche relevée, trappe ouverte, quatre triangles rouges pointés vers elle : elle subit ' + Math.round(E.ouvert * 100) + ' % des dégâts), puis elle roule vers la racine suivante.']);
      rows.push(['Récolte détournée', 'tant qu’elle creuse, les racines à moins de ' + num(E.rayon) + ' tuiles (le cercle hachuré, ' + E.racines + ' racines au plus) ne livrent plus rien : ce qu’elles auraient récolté part dans sa benne, au même rythme, jusqu’à ' + E.benneMax + ' unités (la jauge sous sa barre de vie).']);
      rows.push(['Benne', 'abattue, elle rend ' + Math.round(E.rendu * 100) + ' % de sa benne, en plus du butin. Si elle repart, la benne est perdue.']);
      rows.push(['Blindage', 'elle ne perd jamais plus de ' + num(E.plafond * 100) + ' % de sa vie par seconde. Elle repart d’elle-même, sans butin, après ' + Math.round(E.tenue / TPS) + ' s de pillage.']);
      rows.push(['Contre-jeu', 'quelques épines près des racines éloignées ; une couveuse en posture Garde près d’un gisement riche ; le drapeau de ralliement posé sur elle pour y envoyer la meute quand la roue se bourre.']);
    }
    if (id === 'portique') {
      const P = BOSS.portique;
      rows.push(['Cycle', 'chargé ' + Math.round(P.charge / TPS) + ' s (il avance, blindé : ' + Math.round(P.blinde * 100) + ' % des dégâts), puis déchargé ' + Math.round(P.decharge / TPS) + ' s (il s’arrête, vide, et subit ' + Math.round(P.ouvert * 100) + ' % des dégâts). Le cycle ne tourne que près du cerveau (à moins de ' + P.cycleDist + ' tuiles).']);
      rows.push(['Largage', Math.round(P.marque / TPS) + ' s avant l’ouverture des conteneurs, des anneaux rouges marquent au sol les points de largage, sur un cercle de ' + P.anneau + ' tuiles autour du cerveau (chaque point montre l’ombre du conteneur qui descend et un arc jaune qui se remplit).']);
      rows.push(['Fronts', P.fronts + ' fronts au premier largage, un de plus tous les ' + P.frontsPas + ' largages, jusqu’à ' + P.frontsMax + '. Les points changent de place à chaque largage.']);
      rows.push(['Escouade', 'à chaque point : ' + P.soldats + ' soldats et ' + P.incinerateurs + ' incinérateur, et un marcheur de plus dès le ' + (P.marcheurDes + 1) + 'e largage. Rien n’est largué si ' + P.foule + ' humains vivent déjà.']);
      rows.push(['Blindage', portiqueBlindageTexte() + ' Il s’arrête à ' + P.arret + ' tuiles du cerveau et repart de lui-même, sans butin, après ' + Math.round(P.tenue / TPS) + ' s près de lui.']);
      rows.push(['Contre-jeu', 'des défenses sur tous les côtés du cerveau plutôt qu’un seul bloc ; ton drapeau de ralliement déplacé vers le front le plus chargé dès que les anneaux apparaissent ; la meute lancée sur le portique quand il est vide.']);
    }
    if (id === 'regie') {
      const G = BOSS.regie;
      rows.push(['Brouillage', 'antenne déployée, elle brouille les phéromones dans un cercle de ' + G.rayon + ' tuiles autour d’elle (le cercle bleu au sol, ' + Math.round(G.rayon / BROUILLEUR.rayon * 10) / 10 + ' fois celui d’un Brouilleur) : les créatures qui y entrent oublient le drapeau de ralliement et la posture de leur couveuse. Les défenses fixes ne sont pas brouillées.']);
      rows.push(['Ordres coordonnés', 'les humains de l’escorte dans le cercle infligent ' + Math.round((G.bonus - 1) * 100) + ' % de dégâts de plus (traits bleus de l’antenne à chacun).']);
      rows.push(['Recharge', 'toutes les ' + Math.round(G.deploie / TPS) + ' s (à moins de ' + G.cycleDist + ' tuiles du cerveau), l’antenne se replie ' + Math.round(G.recharge / TPS) + ' s : plus de brouillage, la Régie s’arrête (anneau rouge) et sa coque encaisse ' + Math.round(G.fuiteRepli * 100) + ' % des dégâts au lieu de ' + Math.round(G.fuite * 100) + ' %. C’est la fenêtre pour lancer la meute.']);
      rows.push(['Antenne', 'une grande antenne de ' + Math.round(G.antenne * 100) + ' % de la vie du boss, qui prend le reste des coups. Brisée, elle coupe le brouillage et les ordres pour de bon, et la coque encaisse tout.']);
      rows.push(['Blindage', 'elle ne perd jamais plus de ' + num(G.plafond * 100) + ' % de sa vie par seconde. Elle s’arrête à ' + G.arret + ' tuiles du cerveau et repart d’elle-même, sans butin, après ' + Math.round(G.tenue / TPS) + ' s près de lui.']);
      rows.push(['Contre-jeu', 'plante le drapeau de ralliement (outil Ralliement) hors du cercle, près de ton cerveau : tes créatures s’y regroupent. Lance-les ensuite sur la Régie quand l’antenne se replie.']);
    }
    if (id === 'pompe') {
      const P = BOSS.pompe;
      rows.push(['Plantation', 'elle roule jusqu’à ' + P.plante + ' tuiles du cerveau, se plante (immobile) et mesure ton stock. Un long tuyau vert la relie alors au cerveau, quatre tuyaux plongent dans le sol.']);
      rows.push(['Aspiration', 'une fois par seconde, elle prend ' + num(P.taux * 100) + ' % de ta réserve de départ de chaque matière (' + P.matieres.map((m) => ITEMS[m].name.toLowerCase()).join(', ') + ') et la verse dans sa cuve : la jauge verte sous sa barre de vie. Elle s’arrête après ' + Math.round(P.aspire / TPS) + ' s au plus.']);
      rows.push(['Plafond du vol', 'jamais plus de ' + Math.round(P.plafond * 100) + ' % de la réserve de départ de chaque matière, ni plus de ' + P.plafondAbs + ' unités par matière, et jamais sous ' + P.plancherBio + ' de biomasse : elle ne peut pas te laisser mourir de faim.']);
      rows.push(['Cuve', 'pleine, elle ferme ses vannes (' + Math.round(P.fermeture / TPS) + ' s) puis repart avec tout. Abattue avant, sa cuve éclate et te rend ' + Math.round(P.rendu * 100) + ' % de son contenu, en plus du butin.']);
      rows.push(['Blindage', 'elle ne perd jamais plus de ' + num(P.blindage * 100) + ' % de sa vie par seconde : même une défense énorme met au moins ' + Math.round(1 / P.blindage) + ' s à l’abattre. Elle repart d’elle-même, sans butin, après ' + Math.round(P.tenue / TPS) + ' s près du cerveau.']);
      rows.push(['Contre-jeu', 'une défense solide autour du cerveau, qui l’atteint dès qu’elle se plante ; un revenu qui remplace vite ce qu’elle prend ; dépenser l’excédent en organes ou en évolutions avant son arrivée (elle ne prend que sur ce que tu as à ce moment-là).']);
    }
    if (id === 'phare') {
      const T = BOSS.phare;
      rows.push(['Faisceau', 'une tache de ' + num(T.rayon) + ' tuiles qui glisse d’organe en organe (à moins de ' + T.portee + ' tuiles de la tour). Ce qu’elle éclaire rougit, encaisse ' + Math.round(BOSS.zeppelin.litMult * 100) + ' % des dégâts pendant ' + Math.round(T.lit / TPS) + ' s et reçoit son canon-lampe. Les noctules éblouies fuient la lumière.']);
      rows.push(['Lanterne', 'point faible : ' + Math.round(T.lanterne * 100) + ' % de la vie de la tour. Tant qu’elle tient, la tour ne subit que ' + Math.round(T.fuite * 100) + ' % des dégâts ; la lanterne encaisse le reste (' + Math.round(T.ferme * 100) + ' % sous sa lentille, ' + Math.round(T.ouvert * 100) + ' % quand elle surchauffe). Brisée : plus de faisceau ni de canon, la tour encaisse tout.']);
      rows.push(['Cycle', Math.round(T.balayage / TPS) + ' s de balayage (faisceau allumé), puis ' + Math.round(T.extinction / TPS) + ' s de surchauffe : la tour s’arrête, le faisceau s’éteint et la lanterne rouge est exposée. Le cycle ne tourne que près du cerveau (à moins de ' + T.cycleDist + ' tuiles).']);
      rows.push(['Contre-jeu', 'la nuit, un Fanal allumé à moins de ' + T.leurre + ' tuiles capte le faisceau et arrête la tour à ' + T.arret + ' tuiles de lui (de jour, il reste inerte). Sinon, concentre ton tir sur la lanterne pendant la surchauffe. Elle ne touche jamais au cerveau et repart d’elle-même, sans butin, après ' + Math.round(T.tenue / TPS) + ' s passées près de lui.']);
    }
    if (id === 'moissonneuse') {
      const M = BOSS.moissonneuse;
      rows.push(['Cible', 'la branche du réseau qui nourrit le plus d’organes sans second chemin (à plus de ' + M.distMin + ' tuiles du cerveau). Un trait rouge pulsé la relie à elle et un anneau rouge marque la branche ; pendant le préavis, les branches fragiles sont marquées d’un losange orange.']);
      rows.push(['Cadence', 'au plus ' + M.coupesMinute + ' coupes par minute ; toutes les ' + M.serie + ' coupes la scie surchauffe ' + Math.round(M.surchauffe / TPS) + ' s (vapeur blanche) : elle s’arrête et subit ' + Math.round(M.ouvert * 100) + ' % des dégâts. Elle repart d’elle-même, sans butin, après ' + Math.round(M.tenue / TPS) + ' s passées près du cerveau.']);
      rows.push(['Contre-jeu', 'boucle ton réseau : un second tentacule qui touche une branche la garde reliée quand elle est coupée. Pose des défenses le long des branches ; les coupes se réparent (cicatrisation automatique ou nouvelle pousse).']);
    }
    if (id === 'rouleau') {
      const R = BOSS.rouleau;
      rows.push(['Cycle', 'tous les ' + Math.round((R.chauffe + R.soupape) / TPS) + ' s : ' + Math.round(R.chauffe / TPS) + ' s de chauffe (blindé : il ne subit que ' + Math.round(R.blinde * 100) + ' % des dégâts, fumée noire, il avance et écrase), puis ' + Math.round(R.soupape / TPS) + ' s de soupape ouverte (il s’arrête, siffle, vapeur blanche, il subit ' + Math.round(R.ouvert * 100) + ' % des dégâts et n’écrase plus). Le cycle ne tourne qu’à moins de ' + R.cycleDist + ' tuiles du cerveau.']);
      rows.push(['Contre-jeu', 'garde une seconde ligne de parois et d’organes derrière la première, qu’il écrase en premier, et concentre tes créatures et tes tirs pendant la soupape.']);
    }
    if (id === 'zeppelin') {
      const Z = BOSS.zeppelin;
      rows.push(['Seuls les dégâts aériens le touchent', 'lance-ciel (les plus efficaces), aiguillons, méduses-sentinelles, ruche ailée et toutes tes créatures qui touchent l’air (libellule irisée, Porte-nuée, Serpent céleste…). Sans cela, il passe sans mal : construis un Aérodrome ou des organes antiaériens.']);
      rows.push(['Nacelles-canons', '2 (avant l’assaut ' + Z.nacelles3 + '), 3 (avant le ' + Z.nacelles4 + 'e) puis 4. Chacune porte une capacité (tapis de bombes, parachutistes, projecteur, canons) et la perd en tombant. Tant qu’il en reste une, l’enveloppe ne subit que ' + Math.round(Z.fuite * 100) + ' % des dégâts : abats-les d’abord.']);
      rows.push(['Tapis de bombes', Z.bombs + ' bombes en ligne toutes les ' + Math.round(Z.bombEvery / TPS) + ' s ; des ombres rouges au sol l’annoncent ' + num(Z.alert / TPS) + ' s avant. ' + Z.bombDamage + ' dégâts de zone aux organes et tentacules, ' + Z.bombCreature + ' aux créatures.']);
      rows.push(['Parachutistes', 'jusqu’à ' + Z.dropN + ' soldats toutes les ' + Math.round(Z.dropEvery / TPS) + ' s, qui atterrissent à ' + Z.dropMin + ' à ' + Z.dropMax2 + ' tuiles du cerveau, derrière tes défenses.']);
      rows.push(['Projecteur', 'un cône de lumière (visible la nuit) suit tes organes : ceux qu’il éclaire encaissent ' + Math.round((Z.litMult - 1) * 100) + ' % de dégâts en plus pendant ' + num(Z.litTicks / TPS) + ' s.']);
      rows.push(['Chute', 'à sa mort il s’embrase et s’écrase lentement en diagonale, puis laisse ' + Z.debris + ' tas de ferraille (gisements de fer) autour du point d’impact.']);
    }
    if (d.desc) rows.push(['Tactique', d.desc]);
    if (d.boss) rows.push(['Récompense', costWords(BOSS.reward[id as BossId]) + ', versés à sa chute, et un haut fait']);
    facts(e, rows);
  }
  const eo = entry(hu, null, 'Avant-poste', 'Structure fixe');
  facts(eo, [
    ['Vie', num(OUTPOST.hp) + ', plus ' + num(OUTPOST.hpPerLevel) + ' par niveau'],
    ['Attaque', OUTPOST.damage + ' dégâts toutes les ' + sec(OUTPOST.cooldown) + ', portée ' + OUTPOST.range + ' tuiles'],
    ['Butin', costWords(OUTPOST.loot)],
  ]);

  // ------------------------------------------------------------ créatures
  const cr = section(body, nav, body, 'Tes créatures');
  for (const id of Object.keys(CREATURES) as CreatureId[]) {
    const d = CREATURES[id];
    const from = ORGAN_ORDER.find((o) => ORGANS[o].spawn === id || (ORGANS[o].spawns ?? []).includes(id));
    const e = entryPortrait(cr, fichePour('creature', id), d.name,
      from ? 'Éclot dans : ' + low(ORGANS[from].name) : id === 'colosse' ? 'Naît d’un cocon capturé' : undefined);
    if (d.desc) h('p', 'vx-cx-desc', d.desc, e);
    const rows: [string, string][] = [
      ['Vie', num(d.hp)],
      d.bombardier
        ? ['Attaque', 'une bombe d’acide en cloche, lâchée à ' + num(d.range) + ' tuiles de sa cible : ' + ESCADRILLE.bombe.degats + ' dégâts de zone (la moitié au bord) sur ' + num(ESCADRILLE.bombe.rayon) + ' tuiles, puis une flaque']
        : d.celeste
        ? ['Attaque', 'aucune : c’est une bibitte de soutien (voir plus bas)']
        : d.kraken
        ? ['Attaque', 'huit tentacules qui saisissent et fouettent depuis les rives (voir plus bas)']
        : d.nueemere
        ? ['Attaque', 'aucune par elle-même : elle largue des essaims de libellules irisées et de frelons (voir plus bas)']
        : d.tempete
        ? ['Attaque', 'par la foudre : un éclair toutes les ' + sec(TEMPETE.eclair.ecart) + ' dans sa tempête (voir plus bas)']
        : d.serpent
        ? ['Attaque', 'par plongeons : tout ce qui est sous son corps est écrasé (voir plus bas)']
        : d.kamikaze
        ? ['Attaque', 'une seule fois : elle explose près des humains, ' + d.kamikaze.damage + ' dégâts au centre et la moitié au bord, sur ' + num(d.kamikaze.radius) + ' tuiles']
        : ['Attaque', d.damage + (d.damage > 1 ? ' dégâts' : ' dégât') + ' toutes les ' + sec(d.cooldown) + (d.ranged ? ', à ' + num(d.range) + ' tuiles' + (d.hitsAir ? ', touche aussi ce qui vole' : '') : ', au contact')],
      ['Déplacement', d.kraken ? 'nage sous la surface, sans jamais quitter l’eau (voir plus bas)' : (d.flying ? 'vole au-dessus des parois, de l’eau et des rochers, ' : '') + vitesseTexte(d.speed) + ', part seule vers les humains à moins de ' + d.aggro + ' tuiles'],
      ['Entretien', num(up.perCreature * (d.weight ?? 1)) + ' de biomasse par seconde' + (d.swarm ? ' chacun' : '')],
    ];
    if (d.flying) rows.push(['Face aux humains', 'seuls ceux qui tirent à distance la touchent (' + listNames(humainsAntiAir(true), 12) + '), ni ' + humainsAntiAir(false).join(', ni ')]);
    if (d.splash) rows.push(['Zone', 'ses coups touchent tout ce qui est à ' + num(d.splash) + ' tuiles de la cible']);
    if (d.vsPost && d.vsPost !== 1) rows.push(['Contre les bastions', 'dégâts x' + num(d.vsPost) + ' sur les avant-postes, les bastions et la forteresse']);
    if (d.vsHuman && d.vsHuman !== 1) rows.push(['Contre les humains', 'ses coups ne font que ' + Math.round(d.vsHuman * 100) + ' % de leurs dégâts sur les soldats : envoie-le sur les structures']);
    { const prix = prixEclosion(id); if (prix) rows.push(['Prix d’une éclosion', costWords(prix)]); }
    if (d.mega === true) rows.push(['Épargne', 'le bouton « Épargner » de cette entrée ou de la fiche de son couveur garde de côté le prix ; la méga-bibitte naît quand la couvaison est finie et que tout est réuni']);
    if (d.burrower) rows.push(['Sous terre', 'elle creuse sous les obstacles et les parois : invisible et intouchable tant qu’elle creuse, elle ressort au contact de sa cible. Son premier coup, en surgissant, fait ' + (d.damage * (d.ambush ?? 1)) + ' dégâts']);
    if (d.kamikaze) rows.push(['Mèche', 'elle gonfle et clignote ' + num(d.kamikaze.fuse / TPS) + ' s avant d’exploser ; abattue avant, elle n’explose pas. Elle vise le plus gros groupe d’humains']);
    if (d.swarm) rows.push(['Nuée', 'chaque éclosion en lâche de ' + d.swarm.min + ' à ' + d.swarm.max + ' d’un coup, et la ruche n’en refait pas tant que la nuée est là']);
    if (d.sting) rows.push(['Piqûre', 'l’humain piqué marche ' + Math.round(d.sting.slow * 100) + ' % moins vite pendant ' + num(d.sting.ticks / TPS) + ' s (les piqûres ne s’additionnent pas)']);
    if (d.lays) rows.push(['Ponte', 'elle ' + (d.lays.verb ?? 'pond') + ' ' + (d.lays.article ?? 'un') + ' ' + low(CREATURES[d.lays.type].name) + ' toutes les ' + sec(d.lays.every) + ' en marchant, sans rien payer, jusqu’à ' + d.lays.cap + ' pondus en vie à la fois ; la ponte reprend dès qu’une place se libère']);
    if (d.dodge !== undefined) rows.push(['Esquive', 'chaque tir humain qui la vise a ' + Math.round(d.dodge * 100) + ' % de chances de la rater (tirage déterministe : même partie, même résultat)']);
    if (d.scout) {
      rows.push(['Repérage', 'les humains à moins de ' + ESCADRILLE.marque.rayon + ' tuiles sont marqués ' + sec(ESCADRILLE.marque.ticks) + ' (un losange irisé les désigne) : toute ta meute leur fait +' + Math.round(ESCADRILLE.marque.bonus * 100) + ' % de dégâts, bombes comprises']);
      rows.push(['Harcèlement', 'elle vise d’abord les tireurs isolés, et délaisse ceux qui sont entourés']);
    }
    if (d.bombardier) {
      const B = ESCADRILLE.bombe;
      rows.push(['Cible', 'il vole jusqu’à un bastion ou un groupe d’humains (le plus dense), sans attendre la meute']);
      rows.push(['Flaque', 'l’acide reste ' + sec(B.flaque.ticks) + ' au sol : ' + B.flaque.dps + ' dégâts par seconde aux humains à pied dans ' + num(B.rayon) + ' tuiles, et x' + num(B.vsPost) + ' sur les bastions et avant-postes (la bombe aussi). Les volants n’y sont pas touchés']);
      rows.push(['Recharge', 'sa bombe lâchée, il revient à son Aérodrome (aller-retour visible), s’y pose élytres fermés ' + sec(B.recharge) + ', puis repart. Désarmé, il ne fait aucun dégât']);
      rows.push(['Cible prioritaire', 'les tireurs antiaériens et les lance-filets le visent avant tout autre : escorte-le de libellules et de frelons']);
    }
    if (d.celeste) {
      const M = MEDUSE_CEL;
      rows.push(['Dérive', 'elle flotte à ' + num(d.speed) + ' tuile par seconde vers l’organe le plus abîmé à moins de ' + M.cherche + ' tuiles ; sans blessé, elle flâne autour de son Aérodrome']);
      rows.push(['Soin', 'toutes les ' + sec(M.soinTous) + ', +' + M.soinOrgane + ' de vie aux organes et +' + M.soinCreature + ' aux autres créatures à moins de ' + num(M.soinRayon) + ' tuiles (un anneau clair s’élargit autour d’elle). Elle ne se soigne pas elle-même']);
      rows.push(['Filaments', 'toutes les ' + sec(M.paraTous) + ', les humains à pied à moins de ' + num(M.paraRayon) + ' tuiles sont paralysés ' + sec(M.paraTics) + ' : ils ne bougent ni ne tirent. Les boss et les volants y échappent']);
      rows.push(['Fragile', 'elle ne se défend pas : les tireurs qui touchent l’air la visent comme le reste. Garde-la près de ta meute et de tes organes de défense']);
    }
    if (d.noctule) {
      const N = NOCTULE;
      rows.push(['Le jour', 'elle rentre à son Perchoir et s’y endort, suspendue la tête en bas : inactive et à l’abri, ni visée ni touchée par les humains, elle y soigne ses blessures']);
      rows.push(['La nuit', 'elle se réveille et chasse en essaim, selon la posture de son Perchoir et le drapeau de ralliement (seulement la nuit) ; sans proie, elle tournoie autour du Perchoir. Elle rentre à l’aube']);
      rows.push(['Proies', 'dégâts x' + num(N.isole) + ' sur un humain à pied isolé (aucun autre à moins de ' + num(N.rayonIsole) + ' tuiles), x' + num(N.ombre) + ' sur celui qui est hors de toute lumière. Elle ne s’en prend jamais aux structures']);
      rows.push(['Contre-jeu', 'les projecteurs des bastions (' + num(N.lumiere.bastion) + ' tuiles de rayon) et de la forteresse (' + num(N.lumiere.forteresse) + '), les phares des camions (' + num(N.lumiere.camion) + '), le projecteur du Zeppelin (' + num(N.lumiere.zeppelin) + ') et les fusées éclairantes des soldats et des lance-filets (' + num(FUSEE.rayon) + ') l’éblouissent ' + sec(N.ebloui) + ' : elle lâche sa proie, fuit la lumière et évite les humains éclairés']);
    }
    if (d.serpent) {
      const mn = (t: number): string => num(t / TPS / 60, 1);
      rows.push(['Déblocage', 'au Cocon royal, seulement après avoir fait éclore ' + SERPENT.debloque + ' méga-bibittes différentes dans la partie (le choix reste grisé avant). Couvaison de ' + attenteMega(SERPENT.couvaison, 'cocon_royal') + ' minutes, puis le prix est payé']);
      rows.push(['Corps', 'une tête et ' + SERPENT.anneaux + ' anneaux qui la suivent et ondulent. Une seule barre de vie : plus elle baisse, plus le corps raccourcit (jusqu’à ' + SERPENT.minAnneaux + ' anneaux), et moins il y a d’anneaux qui frappent']);
      rows.push(['Plongeon', 'à moins de ' + SERPENT.portee + ' tuiles de sa cible (bastion, forteresse, humain), il fonce tout droit à ' + SERPENT.vitesse + ' tuiles par seconde et la dépasse de ' + SERPENT.depassement + ' tuiles. Chaque anneau frappe tout ce qui est dessous : ' + SERPENT.degats + ' dégâts par seconde et par anneau (x' + num(d.vsPost ?? 1, 1) + ' sur les structures), au sol comme en l’air']);
      rows.push(['Recharge', 'après chaque plongeon il remonte, vole et se recharge ' + sec(SERPENT.recharge) + ' avant le suivant. Il obéit aux postures de son Cocon royal, comme les autres méga-bibittes']);
      rows.push(['Ses ennemis', 'il vole au-dessus de tout, mais la défense antiaérienne, les balistes lourdes des bastions et les chasseurs de colosses le visent comme n’importe quelle méga-bibitte']);
    }
    if (d.tempete) {
      const T = TEMPETE, C = TEMPETE.cyclone;
      const mn = (t: number): string => num(t / TPS / 60, 1);
      const pc = (v: number): string => String(Math.round(v * 100));
      rows.push(['Couvaison', 'au Cocon royal, au stade ' + ORGANS.cocon_royal.stage + ' : ' + attenteMega(T.couvaison, 'cocon_royal') + ' minutes de couvaison, puis le prix est payé. Entre le Kraken et le Serpent céleste pour le prix']);
      rows.push(['Tempête', 'elle la suit partout, sur ' + T.rayon + ' tuiles autour d’elle : pluie battante et vent, les humains y marchent ' + pc(CREATURES.moucheron.sting?.slow ?? 0.4) + ' % moins vite']);
      rows.push(['Éclairs', T.eclair.degats + ' dégâts sur un humain ou un véhicule de la tempête, puis l’arc saute jusqu’à ' + T.eclair.chaine + ' fois vers l’unité la plus proche (à ' + num(T.eclair.saut, 1) + ' tuiles au plus), en gardant ' + pc(T.eclair.perte) + ' % des dégâts à chaque saut. Sans humain, la foudre tombe sur un avant-poste, un bastion ou la forteresse']);
      rows.push(['Vent', 'drones et barges sont déstabilisés : ils perdent ' + pc(T.chute) + ' % de leur vie par seconde et tombent. Les boss volants résistent']);
      rows.push(['Tes défenses', 'les organes de défense pris dans la tempête sont rechargés par la foudre : ' + pc(T.cadence - 1) + ' % de tirs en plus']);
      rows.push(['Cyclone', 'sur ton ordre (pastille « Cyclone » ou fiche du Cocon royal, puis une direction) : un tourbillon part d’elle et balaie ' + C.longueur + ' tuiles. ' + C.dps + ' dégâts par seconde sur ' + C.rayon + ' tuiles ; les humains légers sont soulevés, entraînés, puis projetés (' + C.choc + ' dégâts à la retombée, assommés ' + sec(C.sonne) + '). Les blindés lourds et les boss restent à terre']);
      rows.push(['Recharge', sec(C.recharge) + ' entre deux Cyclones. Pendant la recharge elle est plus vulnérable : elle subit ' + pc(C.fragile - 1) + ' % de dégâts en plus']);
      rows.push(['Météo', 'pendant un orage, ses éclairs frappent ' + T.orage + ' fois plus fort ; en blizzard ils gèlent leurs cibles (' + sec(T.gel.tics) + ' à ' + pc(T.gel.vitesse) + ' % de leur vitesse) ; sur le volcan ils sont rouges, éclaboussent autour de l’impact et enflamment']);
      rows.push(['Ses ennemis', 'la défense antiaérienne, les balistes lourdes des bastions et les chasseurs de colosses la visent comme n’importe quelle méga-bibitte. Ces derniers portent un harnais isolant : la foudre glisse sur eux et ils peuvent l’user sur la durée']);
      rows.push(['Haut fait', 'Seigneur des orages : ' + T.hautFait + ' humains tués par la foudre']);
    }
    if (d.nueemere) {
      const N = NUEEMERE;
      const mn = (t: number): string => num(t / TPS / 60, 1);
      const pc = (v: number): string => String(Math.round(v * 100));
      rows.push(['Couvaison', 'au Cocon royal, au stade ' + ORGANS.cocon_royal.stage + ' : ' + attenteMega(N.couvaison, 'cocon_royal') + ' minutes de couvaison, puis le prix est payé. C’est la plus chère de toutes les bibittes, au-dessus du Serpent céleste']);
      rows.push(['Largages', 'dès qu’un humain est à moins de ' + N.vision + ' tuiles, elle ouvre son ventre ' + sec(N.largage) + ' et lâche toutes les ' + sec(N.ecart) + ' une salve de ' + N.essaim + ' libellules irisées, et un frelon de siège toutes les ' + N.frelonTous + ' salves. Jusqu’à ' + N.cap + ' bibittes larguées en vie à la fois, sans rien payer']);
      rows.push(['Dos cuirassé', 'ventre fermé (' + sec(N.calme) + ' entre deux largages), sa carapace ne laisse passer que ' + pc(N.carapace) + ' % des dégâts']);
      rows.push(['Point faible', 'pendant les largages son ventre est ouvert : une fente orangée luit sous elle, et elle subit ' + pc(N.fragile - 1) + ' % de dégâts en plus. Les tirs antiaériens humains doivent viser ce moment']);
      rows.push(['Ses ennemis', 'la défense antiaérienne, les balistes lourdes des bastions et les chasseurs de colosses la visent comme n’importe quelle méga-bibitte. Les lance-filets clouent ses petites bibittes au sol et les fusils des soldats les abattent, elles sont fragiles']);
      rows.push(['Haut fait', 'Maîtresse des essaims : ' + N.hautFait + ' bibittes larguées']);
    }
    if (d.kraken) {
      const mn = (t: number): string => num(t / TPS / 60, 1);
      rows.push(['Déblocage', 'à l’Abysse (organe de stade ' + ORGANS.abysse.stage + ' posé au bord d’un grand lac de ' + KRAKEN.lacMin + ' tuiles d’eau reliées au moins). Couvaison de ' + attenteMega(KRAKEN.couvaison, 'abysse') + ' minutes, puis le prix est payé']);
      rows.push(['Nage', 'il ne quitte jamais l’eau : il nage à ' + num(d.speed) + ' tuiles par seconde d’un lac relié à l’autre, vers les humains à moins de ' + KRAKEN.vision + ' tuiles, ou là où tu l’envoies (« Envoyer le Kraken » sur la fiche de l’Abysse)']);
      rows.push(['Tentacules', KRAKEN.tentacules + ' tentacules géants jaillissent des rives : tout humain, véhicule ou barge à ' + num(KRAKEN.portee.jour) + ' tuiles de son corps est saisi et entraîné sous l’eau (' + num(KRAKEN.noie) + ' dégâts), ' + KRAKEN.simultanes.jour + ' à la fois. Les boss ne sont pas saisis, ils sont fouettés']);
      rows.push(['Bastions', 'les avant-postes, bastions et la forteresse à portée des rives sont fouettés : ' + KRAKEN.fouet + ' dégâts par coup. Un lac qui touche une route ou un bastion rend le Kraken terrifiant']);
      rows.push(['La nuit', 'il remonte : portée de ' + num(KRAKEN.portee.nuit) + ' tuiles, ' + KRAKEN.simultanes.nuit + ' prises à la fois, et il fouette aussi les humains ordinaires']);
      rows.push(['Faiblesse', 'hors de portée des rives, il est inutile. Sous l’eau il est intouchable (il regagne ' + num(KRAKEN.soin * 100, 1) + ' % de sa vie par seconde) ; il émerge ' + sec(KRAKEN.emerge) + ' pour frapper, et les chasseurs de colosses et les balistes le visent alors comme n’importe quelle méga-bibitte']);
      rows.push(['Haut fait', 'Seigneur des abysses : ' + KRAKEN.hautFait + ' humains entraînés sous l’eau']);
    }
    if (d.hatchTicks) rows.push(['Éclosion lente', 'l’organe attend ' + num(d.hatchTicks / TPS) + ' s avant la suivante']);
    if (d.cap) rows.push(['Plafond', d.cap === 1 ? 'une seule en vie à la fois, ' + (d.mega ? 'et elle part seule au siège' : 'toutes ruches confondues') : 'au plus ' + d.cap + ' en vie à la fois, toutes ruches confondues']);
    facts(e, rows);
    epargnerBtn(e, cibleCreature(id));
  }

  // ------------------------------------------------------------ évolutions des bibittes
  const ebb = section(body, nav, body, 'Évolutions des bibittes');
  h('p', 'vx-cx-desc', 'Dans le panneau Évolution, colonne Créatures : des niveaux à acheter avec tes ressources, plus chers à chaque niveau, qui rendent toute ta meute plus forte. Ils se voient sur les bêtes : plaques sombres pour la vie, goutte verte aux crocs pour les dégâts.', ebb);
  facts(ebb, EVOLUTIONS.filter((x) => x.id.startsWith('cb_')).map((x): [string, string] => [x.name + ' (' + (x.maxLevel ?? 0) + ' niveaux, dès le stade ' + STAGE_NAMES[x.stage] + ')', x.desc + ' Premier niveau : ' + costWords(x.cost) + '.']));

  // ------------------------------------------------------------ voies d'évolution
  const vo = section(body, nav, body, 'Voies d’évolution');
  h('p', 'vx-cx-desc', 'À chaque stade à partir de Racine, deux voies s’excluent : on en prend une, l’autre se ferme sur cette planète. Les voies ne se transmettent pas à l’essaimage, les autres évolutions oui (la moitié des niveaux des mutations répétables).', vo);
  for (const g of voiesStatiques()) {
    const e = entry(vo, null, g.titre);
    facts(e, g.ids.map((id): [string, string] => { const ev = EVOLUTIONS.find((x) => x.id === id); return [ev ? ev.name : id, ev ? ev.desc : '']; }));
  }

  // ------------------------------------------------------------ postures des créatures
  const po = section(body, nav, body, 'Postures et éclosions');
  h('p', 'vx-cx-desc', gesteVerbe(true) + ' une couveuse, une ruche ailée, un terrier, une matrice ou un cocon royal, puis Consigne : tu choisis ce qui éclot et la posture de ses créatures. Le changement agit tout de suite sur la meute vivante. Une créature blessée sous ' + Math.round(CREATURE_RULES.retreat.below * 100) + ' % de sa vie rentre à son foyer, soigne, et repart au-dessus de ' + Math.round(CREATURE_RULES.retreat.above * 100) + ' % (un anneau pointillé clair l’entoure).', po);
  facts(po, POSTURE_ORDER.map((id): [string, string] => [POSTURES[id].name, POSTURES[id].desc]));
  h('h4', undefined, 'Drapeau de ralliement', po);
  facts(po, [
    ['Poser', 'barre d’outils, « Ralliement » (touche V), puis un point de la carte, à la souris ou au doigt. Un seul drapeau à la fois : en poser un autre le déplace'],
    ['Lever', regesteVerbe() + ' le drapeau, ou « Lever le drapeau » dans le bandeau de l’outil'],
    ['Effet', 'les créatures en Chasse et en Assaut, sans ennemi à portée immédiate, convergent vers le drapeau et attaquent tout humain, avant-poste, bastion ou forteresse à moins de ' + RALLIEMENT.radius + ' tuiles (le cercle pointillé). Les méga-bibittes et les volantes obéissent aussi'],
    ['Ce qui l’ignore', 'Garde et Patrouille des lignes gardent leur rôle. Une créature blessée qui se replie rentre d’abord à son foyer'],
    ['Un drapeau par couveuse', 'fiche d’une couveuse ou d’une matrice, Consigne, « Envoyer au drapeau » : « Drapeau général » (par défaut) ou « Poser son drapeau », puis un point de la carte. Seules les créatures écloses de cette couveuse le suivent, à la place du drapeau général, avec le même rayon d’effet'],
    ['Son drapeau', 'plus petit que le général, à la teinte et à l’icône de la créature qui éclot ; un trait discret le relie à sa couveuse quand elle est sélectionnée. Reviens à « Drapeau général » pour le retirer ; si la couveuse est détruite, son drapeau disparaît avec elle'],
  ]);

  // ------------------------------------------------------------ météo, biomes et colonies
  const me = section(body, nav, body, 'Météo, biomes et colonies');
  h('p', 'vx-cx-desc', 'Certains biomes connaissent des épisodes de météo, annoncés ' + Math.round(METEO_WARN / TPS) + ' s avant. Un badge dans le bandeau du haut donne le temps restant, les messages vont au journal.', me);
  for (const id of Object.keys(METEO) as (keyof typeof METEO)[]) {
    const d = METEO[id];
    const e = entry(me, null, d.name, 'Dure ' + Math.round(d.duree / TPS) + ' s');
    h('p', 'vx-cx-desc', d.desc, e);
  }
  const pm = entry(me, null, 'Pluie de météores', 'Rare, dès le stade ' + STAGE_NAMES[METEORES.fromStage]);
  h('p', 'vx-cx-desc', 'Une fois toutes les ' + Math.round(METEORES.gapMin / TPS / 60) + ' à ' + Math.round(METEORES.gapMax / TPS / 60) + ' minutes de jeu, jamais pendant un assaut ni un convoi, une pluie de météores est annoncée ' + Math.round(METEORES.announce / TPS) + ' s avant (badge, journal et bouton Voir). Elle dure ' + Math.round(METEORES.duree / TPS) + ' s : ' + METEORES.n.min + ' à ' + METEORES.n.max + ' météores tombent sur la carte, au moins un près de ta colonie.', pm);
  facts(pm, [
    ['Danger', 'Une ombre grossit pendant ' + Math.round(METEORES.ombre / TPS) + ' s au point d’impact. Le souffle (' + num(METEORES.rayon) + ' tuiles) blesse organes, tentacules, humains et bastions.'],
    ['Fragment céleste', 'Chaque impact laisse un gisement temporaire d’ichor (' + METEORES.quantite.ichor + '), de neurogel (' + METEORES.quantite.neurogel + ') ou d’or (' + METEORES.quantite.or + '), pendant ' + Math.round(METEORES.vie / TPS / 60) + ' minutes. Un tentacule posé dessus l’absorbe, comme un gisement ordinaire.'],
    ['Course', 'Les humains envoient une petite escouade vers les fragments les plus proches de leurs sites : s’ils l’atteignent, le fragment disparaît.'],
    ['Chasseur d’étoiles', 'Haut fait : relie ' + METEORES.hautFait + ' fragments célestes.'],
  ]);
  const ecl = entry(me, null, 'Éclipse', 'Très rare, dès la planète ' + ECLIPSE.planete);
  (ecl.parentElement as HTMLElement).dataset.cx = 'eclipse';
  h('p', 'vx-cx-desc', 'Au plus une par planète, à partir de la planète ' + ECLIPSE.planete + ' : le moment est tiré avec la planète, en fin de journée, juste avant la ' + minutesEclipse() + 'e minute de jeu. Elle est annoncée ' + Math.round(ECLIPSE.annonce / TPS) + ' s avant (badge, journal), puis dure ' + Math.round(ECLIPSE.duree / TPS) + ' s : la lune mord le soleil et la lumière tombe comme la nuit.', ecl);
  facts(ecl, [
    ['Noctules', 'Elles se réveillent et chassent comme la nuit, puis rentrent au perchoir quand le jour revient.'],
    ['Humains', 'Ils allument leurs lumières (bastions, forteresse, phares) et les soldats et lance-filets tirent leurs fusées éclairantes.'],
    ['Fanaux', 'Tes fanaux s’allument aussi : les humains qui passent à moins de ' + FANAL.rayon + ' tuiles viennent les frapper.'],
  ]);
  for (const b of BIOMES) {
    if (!b.regles || !b.regles.nom) continue;
    const e = entry(me, dotIcon(b.palette.sol2), b.name, b.regles.nom);
    facts(e, [['Règles', regleLignes(b.regles).join(' ')]]);
  }
  // volcan : la lave, les fumerolles, l'obsidienne et les bombes de l'éruption
  const vl = entry(me, dotIcon('#e8531c'), 'Lave', 'Volcan : infranchissable et brûlante');
  h('p', 'vx-cx-desc', 'Des coulées de lave barrent le volcan. Personne ne les traverse : humains, créatures et tentacules les contournent (seul un Pont aérien passe au-dessus). Elles brûlent ce qui les longe, et la nuit elles éclairent toute la région.', vl);
  facts(vl, [
    ['Brûlure', 'Un humain à pied ou un tentacule sur une tuile voisine de la lave perd ' + num(VOLCAN.brulure.humain) + ' PV (humain) ou ' + num(VOLCAN.brulure.segment) + ' PV (tentacule) toutes les ' + num(VOLCAN.brulure.ecart / TPS) + ' s. Un nid de larves soigne les tentacules.'],
    ['Chaleur', 'Règle du biome : un organe à moins de ' + VOLCAN.chaleur.rayon + ' tuiles de la lave produit ' + Math.round((VOLCAN.chaleur.prod - 1) * 100) + ' % de plus (mycélium, digesteurs, glandes) mais perd ' + num(VOLCAN.chaleur.pv) + ' PV par seconde.'],
  ]);
  const vf = entry(me, dotIcon('#d8d4d8'), 'Fumerolles', 'Volcan : geysers de vapeur');
  h('p', 'vx-cx-desc', 'Un geyser de vapeur crache à intervalles réguliers, ' + Math.round(VOLCAN.fumerolle.periode[0] / TPS) + ' à ' + Math.round(VOLCAN.fumerolle.periode[1] / TPS) + ' s selon le geyser. Le sol rougeoie et un anneau de danger pulse ' + Math.round(VOLCAN.fumerolle.alerte / TPS) + ' s avant le jet : le temps de s’écarter.', vf);
  facts(vf, [['Dégâts', 'Le jet blesse légèrement, dans un rayon de ' + num(VOLCAN.fumerolle.rayon) + ' tuiles, les humains (' + VOLCAN.fumerolle.humain + ' PV), les créatures, les tentacules (' + VOLCAN.fumerolle.segment + ' PV) et les organes (' + Math.round(VOLCAN.fumerolle.organe * 100) + ' % de leur vie).']]);
  const vObs = entry(me, dotIcon('#3a2858'), 'Champs d’obsidienne', 'Volcan : verre noir');
  h('p', 'vx-cx-desc', 'Des plaques de verre volcanique noir, aux reflets violets, où poussent des gisements de fer et d’or : le volcan est riche en minerai, mais pauvre en arbres (calcinés).', vObs);
  const vb = entry(me, dotIcon('#ff7a2a'), 'Bombes de lave', 'Pendant l’Éruption');
  h('p', 'vx-cx-desc', 'L’Éruption est rare. Pendant ' + Math.round(METEO.eruption.duree / TPS) + ' s, ' + ERUPTION.n.min + ' à ' + ERUPTION.n.max + ' bombes tombent à moins de ' + ERUPTION.zone + ' tuiles du cerveau, chacune annoncée par une ombre rouge ' + num(ERUPTION.ombre / TPS) + ' s avant l’impact.', vb);
  facts(vb, [['Souffle', 'Rayon de ' + num(ERUPTION.rayon) + ' tuiles : ' + Math.round(ERUPTION.organe * 100) + ' % de la vie des organes, ' + ERUPTION.segment + ' PV aux tentacules, ' + ERUPTION.humain + ' PV aux humains, ' + Math.round(ERUPTION.poste * 100) + ' % de la vie des bastions.']]);
  // marais toxique : la vase, les bulles de gaz et le brouillard bas
  const tv = entry(me, dotIcon('#5a4e26'), 'Vase', 'Marais toxique : boue qui ralentit');
  h('p', 'vx-cx-desc', 'Des nappes de boue brun-vert couvrent environ ' + Math.round(TOXIQUE.vase.part * 100) + ' % du sol du marais toxique. On s’y enlise : les humains à pied y avancent ' + Math.round((1 - TOXIQUE.vase.humain) * 100) + ' % moins vite, et tes créatures au sol ' + Math.round((1 - TOXIQUE.vase.creature) * 100) + ' % moins vite. Les tentacules et les créatures volantes n’y changent rien.', tv);
  const tg = entry(me, dotIcon('#96be3c'), 'Bulles de gaz', 'Marais toxique : nuages toxiques');
  (tg.parentElement as HTMLElement).dataset.cx = 'gaz';
  h('p', 'vx-cx-desc', 'Une bulle posée sur la vase gonfle pendant ' + sec(TOXIQUE.gaz.gonfle) + ' (un anneau pulse à l’endroit du futur nuage), puis éclate, toutes les ' + Math.round(TOXIQUE.gaz.periode[0] / TPS) + ' à ' + Math.round(TOXIQUE.gaz.periode[1] / TPS) + ' s selon la bulle. Le nuage dure ' + sec(TOXIQUE.gaz.nuage) + ' (' + sec(TOXIQUE.gaz.nuageMiasmes) + ' pendant les Miasmes).', tg);
  facts(tg, [
    ['Dégâts', 'Les humains à pied dans un rayon de ' + num(TOXIQUE.gaz.rayon) + ' tuiles perdent ' + num(TOXIQUE.gaz.humain) + ' PV toutes les ' + sec(TOXIQUE.gaz.ecart) + '. Les volants n’en souffrent pas.'],
    ['Ta colonie', 'Les organes, les tentacules et les créatures résistent au gaz : attirer les humains vers un nuage est une bonne idée.'],
  ]);
  const tb = entry(me, dotIcon('#c8d896'), 'Brouillard bas', 'Marais toxique : portée de tir réduite');
  h('p', 'vx-cx-desc', 'Des nappes de brouillard flottent sur le marais. Un humain à pied qui s’y tient voit sa portée de tir baisser jusqu’à ' + Math.round(TOXIQUE.brume.reduc * 100) + ' % au plus épais : il doit s’approcher davantage, et tes défenses le touchent avant qu’il ne tire. Les nappes ne bougent pas : on peut les repérer et y attirer l’assaut.', tb);
  // caverne de cristal : les grappes qui résonnent
  const cg = entry(me, dotIcon('#8a76f0'), 'Grappes de cristaux', 'Caverne de cristal : résonance');
  (cg.parentElement as HTMLElement).dataset.cx = 'cristal';
  h('p', 'vx-cx-desc', 'De grandes grappes de cristaux poussent sur le sol sombre de la caverne de cristal. Chacune résonne à son rythme, toutes les ' + Math.round(CRISTAL.grappe.periode[0] / TPS) + ' à ' + Math.round(CRISTAL.grappe.periode[1] / TPS) + ' s : pendant ' + sec(CRISTAL.grappe.charge) + ' elle luit de plus en plus fort et un anneau pointillé marque la zone, puis elle libère un éclat sonore.', cg);
  facts(cg, [
    ['Dégâts', 'Au moment de l’éclat, chaque humain à pied dans un rayon de ' + num(CRISTAL.grappe.rayon) + ' tuiles perd ' + CRISTAL.grappe.humain + ' PV d’un coup. Les volants n’en souffrent pas.'],
    ['Ta colonie', 'Les organes, les tentacules et les créatures ne sentent rien : défends-toi près des grappes, ou attire-y l’assaut.'],
  ]);
  const ec = entry(me, null, 'Colonies humaines', 'À partir de la planète ' + premierePlaneteCaractere());
  facts(ec, CARACTERES.map((c): [string, string] => [c.name, c.desc]));
  const eg = entry(me, null, 'Gènes qui changent une règle', 'Un par essaimage, gardés pour toujours');
  facts(eg, GENES.filter((g) => g.regle).map((g): [string, string] => [g.name, (g.regle || '') + ' ' + g.desc]));

  // ------------------------------------------------------------ sites de la carte
  const si = section(body, nav, body, 'Sites de la carte');
  const sk: ('relique' | 'couvain' | 'cocon' | 'antenne' | 'fossile')[] = ['relique', 'couvain', 'cocon', 'antenne', 'fossile'];
  for (const kind of sk) {
    const d = SITES[kind];
    const e = entry(si, icon((g, x, y, u) => drawSiteIcon(g, kind, x, y, u * 0.6), 96), d.name,
      kind === 'antenne' ? 'À détruire' : 'À capturer : ' + Math.round(d.captureTicks / TPS) + ' s de lien');
    h('p', 'vx-hint', d.desc, e);
    if (kind === 'fossile') facts(e, [
      ['ADN gagné', SITE_RULES.fossile.adn + ' chacun, une seule fois'],
      ['Combien', SITE_RULES.fossile.base + ' sur la planète 1, un de plus toutes les ' + SITE_RULES.fossile.parPlanetes + ' planètes, jusqu’à ' + SITE_RULES.fossile.max],
      ['Où', 'de ' + SITE_RULES.fossile.distMin + ' à ' + SITE_RULES.fossile.distMax + ' tuiles du cerveau, loin des bastions : il faut explorer'],
    ]);
  }
  const eb = entry(si, null, 'Bienfaits des reliques', 'Un par relique, valable toute la planète');
  facts(eb, Object.keys(BOONS).map((id): [string, string] => [BOONS[id].name, BOONS[id].desc]));
  h('p', 'vx-hint', 'Les sites sont à ' + SITE_RULES.distMin + ' à ' + SITE_RULES.distMax + ' tuiles du cerveau. Un repère au bord de l’écran montre le plus proche non capturé, un autre (ambre) le fossile génétique le plus proche.', si);

  // ------------------------------------------------------------ commandes
  const cm = section(body, nav, body, 'Commandes');
  const two = h('div', 'vx-cx-two', undefined, cm);
  const kb = h('div', undefined, undefined, two);
  h('h4', undefined, 'Souris et clavier', kb);
  facts(kb, [
    ['Clic', 'agir avec l’outil choisi. Tentacule : clic sur une cible, ou glisser depuis un segment précis'],
    ...lignesAide(),
  ]);
  const ap = h('div', undefined, undefined, two);
  h('h4', undefined, 'Apparence et photo', ap);
  facts(ap, [
    ['Style', 'Menu, Confort : Classique, Néon (traits lumineux sur fond sombre) ou Encre (contours épais, tons de papier). Créatures, organes, Kraken et Serpent suivent le style choisi.'],
    ['Couleurs', 'Normales, Daltonisme (rouge-vert) ou Contraste élevé : les repères des nouveautés restent lisibles dans chaque mode.'],
    ['Effets réduits', 'fige le ciel, les marches, les battements d’ailes et les remous : plus aucun mouvement rapide.'],
    ['Ciel', 'aurores, étoiles filantes, brouillard d’aube, arc-en-ciel, pollen et lucioles selon l’heure et la météo.'],
    ['Qualité graphique', 'les animations des unités et l’usure visible des organes (jeunes, mûrs, anciens, fissurés) demandent Moyenne ou Haute.'],
    ['Mode photo', 'Menu, Mode photo : le jeu s’arrête, l’interface disparaît, on choisit filtre, heure et cadrage avant d’enregistrer.'],
  ]);
  // ------------------------------------------------------------ gestes au téléphone
  const ge = section(body, nav, body, 'Gestes au téléphone');
  h('p', 'vx-hint', 'Au doigt, le jeu agit tout de suite : un toucher pose ou pousse, sans confirmer. Tout se rattrape avec Annuler.', ge);
  facts(ge, [
    ['Glisser, pincer', 'déplacer la vue, zoomer.'],
    ['Double toucher et glisser', 'en vue libre, zoomer d’un seul doigt (vers le bas pour rapprocher).'],
    ['Pose directe', 'avec un outil en main, un toucher pose ou pousse tout de suite. Le bouton Annuler rend tout pendant ' + num(ANNULATION.windowTicks / TPS) + ' s.'],
    ['Glisser depuis le réseau', 'outil Tentacule : pose le doigt sur ton réseau et glisse, le tracé et son prix te suivent. Lâche pour pousser. Glisser depuis le vide déplace la vue.'],
    ['Barre rapide', 'quatre boutons au bord de l’écran gardent tes derniers outils. Un toucher prend l’outil. Glisse depuis un bouton jusqu’à la carte, lâche pour poser à cet endroit.'],
    ['Peinture en série', 'épine ou paroi : appuie ' + PEINTURE_ARME_MS + ' ms puis glisse, jusqu’à ' + PEINTURE_MAX + ' organes sont posés le long du trajet. Un seul Annuler les rend tous.'],
    ['Fiche', 'sans outil, toucher un organe (même un peu à côté) ouvre sa fiche. Retoucher au même endroit passe à l’organe voisin. Suivant fait le tour des organes du même type.'],
    ['Copier le groupe, Le même', 'sur la fiche d’un organe : Le même reprend son outil. Copier le groupe garde le plan du groupe, puis touche où le coller (Autre plan en garde plusieurs).'],
    ['Fais-le', 'quand le guide d’un conseil de défense a un geste à proposer, ce bouton le prépare : confirme dans la barre et les organes sont posés.'],
    ['Soucis', 'la pastille compte tes organes coupés, à sec ou blessés. Un toucher mène au suivant.'],
    ['Gisement', 'outil Tentacule : le bouton propose un tracé vers le gisement libre le plus proche, Autre passe au suivant, Pousser confirme.'],
    ['Mes organes', 'la liste du bouton de la colonne de droite : trouver un organe, le montrer, voir ceux qui ont un problème.'],
    ['Journal', 'les messages gardés, sous le bouton Journal. Les notifications ne parlent que du monde, les gestes répondent sur la ligne du bas.'],
    ['Confirmer', 'tu préfères proposer puis confirmer ? Menu, Confort, Au doigt : Confirmer. La barre du bas propose alors le coût et le tracé : Pousser ou Poser confirme, Annuler renonce. « Changer » choisit le départ, « Série » pose à chaque toucher.'],
    ['Temps', 'le ralenti de pose est coupé par défaut : le bouton Lent du bandeau ou Menu, Confort le remet. Espace ou Pause arrête toujours le jeu.'],
    ['Confort', 'dans le Menu : messages, ralenti de pose, secousses, rapprochement de la vue, barre rapide, guide des objectifs. Les vibrations se coupent dans le Menu.'],
  ]);
  return { effacerRecherche: (): void => { if (champ.value !== '') { champ.value = ''; filtre(); } } };
}
