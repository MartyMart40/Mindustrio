/**
 * Guide de défense : compare ce que l'aperçu d'assaut annonce (previewWave) à ce que le tapis du joueur
 * peut abattre du côté annoncé, et en tire UN conseil à la fois (réparer, renforcer, relever le revenu).
 * Logique pure, sans DOM : le HUD l'affiche dans la pastille Objectifs, l'application le rappelle au préavis.
 * Les chiffres sont des estimations : elles servent à dire « il manque environ N épines », pas à prédire un résultat.
 */
import { gesteVerbe } from './geste';
import { HUMANS, ITEMS, ORGANS } from '../content/content';
import { planRebrancher, vautLaPeine, coupures } from '../sim/auto';
import { canPlaceOrgan } from '../sim/organs';
import { previewWave } from '../sim/waves';
import { TPS } from '../sim/types';
import type { GameState, HumanId, OrganId } from '../sim/types';
import { compass, num } from './dom';
import { fragmentAConseiller } from './meteores';
import type { Objective } from './objectives';

/** Réglages de l'estimation de défense. */
export const DEFENSE = {
  /** vitesse (tuiles par seconde) d'un humain au sol pour estimer le temps passé sous le feu d'un organe */
  refSpeed: 1.5,
  /** part de la portée réellement utile : les humains ne passent pas tous au centre du cercle */
  coverage: 0.6,
  /** un organe compte pour un côté s'il est dans ce cône autour de la direction annoncée (cosinus de l'angle, 0,3 = 72 degrés) */
  sideCos: 0.3,
  /** les organes à moins de ce nombre de tuiles du centre du cerveau comptent pour tous les côtés */
  nearBrain: 7,
  /** points de vie d'humains qu'une couveuse (et ses rampants) et une matrice (et ses broyeurs) éliminent par assaut */
  couveuseKill: 160,
  matriceKill: 420,
  /** points de vie de volants qu'une méduse-sentinelle abat (et ralentit) par assaut */
  meduseKill: 140,
  /** part de la vie d'un Titan comptée dans la menace (le cerveau et les créatures aident, il avance lentement) */
  titanShare: 0.2,
  /** part de la vie d'un boss comptée dans la menace (le conseil de défense ne doit pas s'affoler : un boss se combat à part) */
  bossShare: 0.05,
  /** marge : la défense doit valoir cette fois la menace annoncée */
  margin: 1.15,
  /** revenu net de biomasse (par seconde) sous lequel le guide demande de le relever */
  incomeMin: 0.4,
  /** réserve de biomasse sous laquelle le guide passe le revenu avant les épines (un tentacule et un nodule restent payables) */
  reserve: 100,
  /** nombre de segments d'une même branche coupée qui déclenche « Rebranche » (une branche avec un organe inactif suffit toujours) */
  cutMin: 3,
};

export interface DefenseReport {
  /** direction annoncée du prochain assaut (radians) */
  dir: number;
  /** vie d'humains au sol et en l'air annoncée par l'aperçu, avec la marge */
  groundNeed: number;
  airNeed: number;
  /** ce que les organes du côté annoncé abattent, au sol et en l'air */
  groundHave: number;
  airHave: number;
  /** vie d'humains qu'une épine et qu'un aiguillon abattent par assaut */
  epineKill: number;
  aiguillonKill: number;
  /** épines et aiguillons qu'il manque (0 si la défense suffit) */
  epinesShort: number;
  aiguillonsShort: number;
  /** nombre d'humains annoncés */
  units: number;
}

/** Vie d'humains qu'un organe de tir abat pendant le passage d'un humain, selon son rythme et sa portée. */
export function organKill(organ: OrganId, state: GameState): number {
  const d = ORGANS[organ];
  if (!d.range || !d.damage || !d.cooldown || d.siege) return 0;
  const mods = state.evo.mods as { organDamage?: number; organRange?: number };
  const dps = (d.damage * (mods.organDamage || 1) * TPS) / d.cooldown;
  const reach = d.range * (mods.organRange || 1) * DEFENSE.coverage;
  return dps * (2 * reach / DEFENSE.refSpeed);
}

/** Vrai si (x, y) est du côté annoncé (ou tout près du cerveau). */
export function onSide(state: GameState, x: number, y: number, dirs: number[]): boolean {
  const dx = x - state.brain.x, dy = y - state.brain.y;
  const d = Math.hypot(dx, dy);
  if (d <= DEFENSE.nearBrain) return true;
  for (const a of dirs) if ((dx * Math.cos(a) + dy * Math.sin(a)) / d >= DEFENSE.sideCos) return true;
  return false;
}

/** Aperçu de la défense face au prochain assaut. null si l'aperçu est indisponible. */
export function defenseReport(state: GameState): DefenseReport | null {
  let prev: ReturnType<typeof previewWave>;
  try { prev = previewWave(state); } catch { return null; }
  let ground = 0, air = 0, units = 0;
  for (const id of Object.keys(HUMANS) as HumanId[]) {
    const n = prev[id] || 0;
    if (!n) continue;
    units += n;
    let hp = HUMANS[id].hp * n;
    if (id === 'titan') hp *= DEFENSE.titanShare;
    else if (HUMANS[id].boss) hp *= DEFENSE.bossShare;
    if (HUMANS[id].flying) air += hp; else ground += hp;
  }
  const w = state.waves;
  const dirs = [w.dir];
  if (typeof w.dir2 === 'number' && prev.doctrine === 'tenaille') dirs.push(w.dir2);
  let gHave = 0, aHave = 0;
  for (const o of state.organs.values()) {
    if (!o.connected || o.building > 0) continue;
    if (!onSide(state, o.x, o.y, dirs)) continue;
    const def = ORGANS[o.type];
    if (def.range && def.damage) {
      const k = organKill(o.type, state);
      if (def.hitsGround) gHave += k;
      if (def.hitsAir) aHave += k;
    } else if (def.spawn) {
      // ailes : une ruche défend au sol et en l'air ; le cocon royal ne compte pas (une méga arrive trop rarement pour un assaut précis)
      if (o.type === 'cocon_royal' || o.type === 'aerodrome' || o.type === 'abysse') continue;
      gHave += o.type === 'matrice' ? DEFENSE.matriceKill : DEFENSE.couveuseKill;
      if (o.type === 'ruche') aHave += DEFENSE.couveuseKill;
    } else if (def.sentinelle) {
      // méduse-sentinelle : ne touche que l'air, mais elle ralentit autant qu'elle abat
      aHave += DEFENSE.meduseKill;
    }
  }
  const m = DEFENSE.margin;
  // un tenaille partage la menace entre deux fronts : chaque côté en voit la moitié
  const split = dirs.length;
  const gNeed = (ground * m) / split, aNeed = (air * m) / split;
  const ek = organKill('epine', state), ak = organKill('aiguillon', state);
  const epinesShort = ek > 0 && gNeed > gHave ? Math.ceil((gNeed - gHave) / ek) : 0;
  const aiguillonsShort = ak > 0 && aNeed > aHave && state.evo.stage >= (ORGANS.aiguillon.stage || 1) ? Math.ceil((aNeed - aHave) / ak) : 0;
  return { dir: w.dir, groundNeed: gNeed, airNeed: aNeed, groundHave: gHave, airHave: aHave, epineKill: ek, aiguillonKill: ak, epinesShort, aiguillonsShort, units };
}

/** Un conseil de défense : un objectif dynamique, jamais coché (il disparaît quand le besoin passe). */
export interface DefenseAdvice extends Objective {
  /** le geste suivant, selon l'outil en main */
  step: (tool: { kind: string; organ?: string }, touch: boolean) => string;
  /** organes que le geste « Fais-le » posera (conseils d'économie) */
  poses?: number;
  /** fiche d'organe où mène le bouton Voir (au lieu de la vue sur le but) */
  voir?: { type: OrganId; id?: number };
}

export interface AdviceCtx {
  /** revenu net de biomasse par seconde (revenu récent moins métabolisme) */
  net: number;
  /** nombre de nodules reliés dont le secteur n'a plus aucune ressource (compté par l'application) */
  empty?: number;
  /** le conseil de revenu était déjà affiché : il ne s'efface qu'une fois le revenu remonté nettement (évite le clignotement) */
  wasLow?: boolean;
}

const pl = (n: number, one: string, many: string): string => n + ' ' + (n > 1 ? many : one);

/**
 * Le conseil le plus pressant, ou null. Jamais pendant un assaut ni avant le premier assaut (le tutoriel s'en charge).
 * Ordre : réparer ce qui est coupé ou détruit, renforcer le côté annoncé, relever le revenu.
 * Un joueur à sec voit d'abord le revenu : sans biomasse, aucune épine ne se pose.
 */
export function defenseAdvice(state: GameState, ctx: AdviceCtx): DefenseAdvice | null {
  const w = state.waves;
  if (w.phase === 'assaut' || state.gameOver) return null;
  const never = (): boolean => false;
  // 0. pluie de météores : un fragment céleste libre est une course contre les humains (avant même le premier assaut)
  const frag = fragmentAConseiller(state);
  if (frag) {
    return {
      id: 'def-fragment', cible: 'fragment', outil: 'tentacule', test: never,
      text: 'Relie un fragment céleste avant les humains',
      step: (tool, touch) => tool.kind === 'tentacule'
        ? (touch ? 'Touche' : 'Clique') + ' un tentacule relié (départ), puis le fragment qui scintille : ichor, neurogel ou or.'
        : 'Outil Tentacule, choisis un départ relié, puis ' + gesteVerbe(false, touch) + ' le fragment céleste. Bouton Voir.',
    };
  }
  if (w.number < 2) return null;
  const holds = (tool: { kind: string; organ?: string }, organ: string): boolean => tool.kind === 'organe' && tool.organ === organ;
  const tap = (touch: boolean): string => (touch ? 'Touche' : 'Clique');

  let cut = 0, cutOrgans = 0;
  for (const g of state.segments.values()) if (!g.connected) cut++;
  // seuls comptent les organes que rebrancher réveillerait : ni ceux en construction, ni ceux hors tapis (leur segment a disparu)
  const branches = cut > 0 ? coupures(state) : [];
  for (const c of branches) cutOrgans += c.organes;
  const epineCost = ORGANS.epine.cost.biomasse || 25;
  const broke = state.stock.biomasse < Math.max(DEFENSE.reserve, epineCost * 2);
  const rep = defenseReport(state);

  // 1. rebrancher ce qui est coupé : un organe coupé du réseau ne sert plus à rien.
  // Quelques segments isolés sans organe ne valent pas un conseil.
  if (cut > 0 && (cut >= DEFENSE.cutMin || cutOrgans > 0) && branches.some(c => vautLaPeine(c, DEFENSE.cutMin))) {
    const pr = planRebrancher(state, { segMin: DEFENSE.cutMin });
    const rien = pr.pousses.length === 0 ? (pr.raison === 'biomasse'
      ? 'Pas assez de biomasse pour rebrancher : il en faut au moins ' + pr.besoin + '. Attends que le revenu remonte.'
      : 'Trop loin du réseau pour rebrancher d’ici. Pousse d’abord un tentacule vers la branche grise.') : '';
    return {
      id: 'def-rebrancher', cible: 'coupure', outil: 'tentacule', test: never,
      text: 'Rebranche ce qui a été coupé' + (cutOrgans ? ' (' + pl(cutOrgans, 'organe inactif', 'organes inactifs') + ')' : ''),
      step: (tool, touch) => rien || (tool.kind === 'tentacule'
        ? tap(touch) + ' un tentacule relié (départ), puis la branche grise coupée.'
        : 'Outil Tentacule, choisis un départ relié, puis ' + gesteVerbe(false, touch) + ' la branche grise coupée. Bouton Voir.'),
    };
  }
  // 2. refaire les organes détruits : seulement ceux qu'on peut vraiment reposer (sinon une tache perdue bloquerait tout le guide)
  const scars = state.scars || [];
  let again: { type: OrganId; x: number; y: number } | null = null, again_n = 0;
  if (!broke) {
    for (let i = scars.length - 1; i >= 0; i--) {
      const c = scars[i];
      let ok = false;
      try { ok = canPlaceOrgan(state, c.type as OrganId, c.x, c.y).ok; } catch { ok = false; }
      if (!ok) continue;
      again_n++;
      if (!again) again = { type: c.type as OrganId, x: c.x, y: c.y };
    }
  }
  if (again) {
    const type = again.type;
    return {
      id: 'def-remplacer', cible: 'perdu', outil: type in ORGANS ? type : undefined, test: never,
      text: 'Remplace ' + pl(again_n, 'organe détruit', 'organes détruits') + ' pendant le répit',
      step: (tool, touch) => (holds(tool, type) ? tap(touch) + ' la tache là où il était, puis Poser.' : 'Choisis ' + (ORGANS[type]?.name || 'l’organe') + ' dans son tiroir, puis pose-le sur la tache. Bouton Voir.'),
    };
  }
  // 3. revenu trop bas : sans biomasse, la défense ne se paie pas
  const lowIncome = ctx.net < DEFENSE.incomeMin * (ctx.wasLow ? 3 : 1);
  let nodules = 0, digesteurs = 0;
  for (const o of state.organs.values()) { if ((o.type as string) === 'nodule') nodules++; if (o.type === 'digesteur') digesteurs++; }
  const income = (): DefenseAdvice => {
    const fer = (state.stock.minerai_fer || 0) >= 20 && digesteurs === 0 && state.evo.stage >= (ORGANS.digesteur.stage || 1);
    const empty = ctx.empty || 0;
    const rate = num(ctx.net, 1);
    // des nodules sans arbre : la cause est connue, le remède est un nouveau bosquet
    if (empty > 0 && !fer) {
      return {
        id: 'def-revenu', cible: 'bosquet', outil: 'tentacule', test: never,
        text: (empty > 1 ? 'Tes nodules n’ont' : 'Ton nodule n’a') + ' plus d’arbres : ' + (ctx.net < 0 ? 'revenu de ' + rate + ' par seconde' : 'le revenu va retomber'),
        step: (tool, touch) => (tool.kind === 'tentacule'
          ? tap(touch) + ' un bosquet plein, puis Pousser. Pose ensuite un nodule dessus.'
          : 'Outil Tentacule, bouton Voir : un bosquet encore plein. Puis un nodule dessus.'),
      };
    }
    return {
      id: 'def-revenu', cible: fer ? undefined : 'bosquet', outil: (fer ? 'digesteur' : 'nodule') as OrganId, test: never,
      text: 'Ton revenu est de ' + rate + ' par seconde : relève-le',
      step: (tool, touch) => {
        const want = fer ? 'digesteur' : 'nodule';
        if (!holds(tool, want)) return fer ? 'Pose un digesteur : il digère le minerai du stock. Ouvre ' + (touch ? 'Digest.' : 'Digestion') + '.' : 'Pose un nodule sur un bosquet encore plein. Ouvre Récolte, puis Nodule. Bouton Voir.';
        return fer ? tap(touch) + ' le tapis vivant, puis Poser.' : tap(touch) + ' un tentacule au milieu d’arbres encore pleins, puis Poser.';
      },
    };
  };
  if (broke && lowIncome) return income();
  // 4. renforcer le côté annoncé
  if (rep && (rep.epinesShort > 0 || rep.aiguillonsShort > 0)) {
    const air = rep.epinesShort === 0 && rep.aiguillonsShort > 0;
    const organ: OrganId = air ? 'aiguillon' : 'epine';
    const k = air ? rep.aiguillonsShort : rep.epinesShort;
    const cout = ORGANS[organ].cost as Record<string, number>;
    const lackParts = Object.keys(cout).filter((id) => cout[id] > (state.stock[id as 'fer'] || 0)).map((id) => { const nom = ITEMS[id as 'fer'].name.toLowerCase(); return Math.ceil(cout[id] - (state.stock[id as 'fer'] || 0)) + (/^[aeiouyéèh]/.test(nom) ? ' d’' : ' de ') + nom; });
    const lack = lackParts.join(' et ');
    return {
      id: 'def-renforcer', cible: 'route', outil: organ, test: never,
      text: 'Assaut ' + w.number + ' par ' + compass(rep.dir) + ' : il manque ' + pl(k, air ? 'aiguillon' : 'épine', air ? 'aiguillons' : 'épines') + (lack ? ', et il te manque ' + lack + ' pour le poser' : ''),
      step: (tool, touch) => (lack ? 'Pas assez de stock : il manque ' + lack + '. Relie un gisement ou attends que le stock monte.' : holds(tool, organ)
        ? 'Bouton Sur la route, puis ' + tap(touch).toLowerCase() + ' le tapis vivant près du chemin, et Poser. Conseil pour ce côté : encore ' + k + ' ' + (air ? (k > 1 ? 'aiguillons' : 'aiguillon') : (k > 1 ? 'épines' : 'épine')) + '.'
        : 'Ouvre Défense, choisis ' + ORGANS[organ].name + ', puis le bouton Sur la route.'),
    };
  }
  // 5. un seul nodule ou un revenu qui stagne : de quoi payer les assauts suivants
  if (lowIncome && (nodules < 2 || ctx.net < 0 || (ctx.empty || 0) > 0)) return income();
  return null;
}

/** Texte du préavis d'une minute avant l'assaut : dit s'il manque des défenses, sinon rassure. */
export function warning(state: GameState): { text: string; short: boolean } {
  const w = state.waves;
  const rep = defenseReport(state);
  const head = 'Assaut ' + w.number + ' par ' + compass(w.dir);
  if (!rep) return { text: head + '. Renforce ce côté.', short: true };
  if (rep.epinesShort > 0) return { text: head + ' : il manque ' + pl(rep.epinesShort, 'épine', 'épines') + '.', short: true };
  if (rep.aiguillonsShort > 0) return { text: head + ' : il manque ' + pl(rep.aiguillonsShort, 'aiguillon', 'aiguillons') + '.', short: true };
  return { text: head + '. La défense de ce côté tient.', short: false };
}
