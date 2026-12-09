/**
 * Guide de combat des boss autres que le Rouleau-forge (voir rouleauGuide.ts, dont c’est le modèle) : une consigne selon la phase du boss vivant,
 * lue en lecture seule dans l’état de la simulation (portique.ts, regie.ts, phare.ts, excavatrice.ts, cd3 du Gyrodyne et de la Moissonneuse, nacelles du Zeppelin).
 * Logique pure, sans DOM : le HUD l’affiche comme un conseil de défense (famille « boss- »), la ligne d’assaut en prend la forme courte (COURT_BOSS).
 * Les textes longs reprennent les constantes de BOSS (content.ts) : aucun chiffre écrit à la main.
 */
import { BOSS } from '../content/content';
import { branchesFragiles } from '../sim/tentacles';
import { phareExposee, phareLanterneVive } from '../sim/phare';
import { regieAntenneVive, regieRepliee } from '../sim/regie';
import { portiqueDecharge } from '../sim/portique';
import { zeppelinNacelles } from '../sim/combat';
import { TPS } from '../sim/types';
import type { GameState, Human } from '../sim/types';
import { estBossType, aDefenseAerienne } from './boss';
import type { DefenseAdvice } from './defense';
import { num } from './dom';

/** Longueur maximale d’une forme courte (la ligne d’assaut tient sur une ligne de téléphone). */
export const COURT_MAX = 45;

/** Formes courtes de la ligne d’assaut, par id de consigne (45 caractères au plus). */
export const COURT_BOSS: Record<string, string> = {
  'boss-portique-charge': 'Blindé : défends tous les côtés',
  'boss-portique-largage': 'Largage imminent : renforce sous les anneaux',
  'boss-portique-decharge': 'Portique vide : frappe maintenant',
  'boss-phare-faisceau': 'Faisceau : protège les organes éclairés',
  'boss-phare-fanal': 'Faisceau capté : défends le fanal',
  'boss-phare-exposee': 'Lanterne exposée : frappe maintenant',
  'boss-phare-brisee': 'Lanterne brisée : frappe la tour',
  'boss-regie-deployee': 'Antenne déployée : ralliement hors du cercle',
  'boss-regie-repliee': 'Antenne repliée : frappe maintenant',
  'boss-regie-brisee': 'Antenne brisée : frappe la Régie',
  'boss-pompe-route': 'Pompe en route : renforce le cerveau',
  'boss-pompe-plantee': 'Pompe plantée : abats-la pour tout récupérer',
  'boss-pompe-pleine': 'Cuve pleine : elle repart avec ton stock',
  'boss-excavatrice-route': 'Excavatrice en route : défends la racine',
  'boss-excavatrice-creuse': 'Elle creuse, blindée : défends tes racines',
  'boss-excavatrice-bourree': 'Roue bourrée : frappe maintenant',
  'boss-gyrodyne-sansdca': 'Sans antiaérien : pose des aiguillons',
  'boss-gyrodyne-passe': 'Passe annoncée : meute hors de la ligne',
  'boss-gyrodyne-plane': 'Il plane : tire en l’air maintenant',
  'boss-gyrodyne-vol': 'Gyrodyne : seul l’antiaérien l’atteint',
  'boss-moissonneuse-surchauffe': 'Scie surchauffée : frappe maintenant',
  'boss-moissonneuse-seule': 'Branche sans second chemin : double-la',
  'boss-moissonneuse-tranche': 'Réseau bouclé : défends tes branches',
  'boss-mecha-canon': 'Canon lourd : lance ta meute sur lui',
  'boss-croiseur-sansdca': 'Sans antiaérien : pose des aiguillons',
  'boss-croiseur-vol': 'Croiseur : seul l’antiaérien l’atteint',
  'boss-zeppelin-sansdca': 'Sans antiaérien : pose des aiguillons',
  'boss-zeppelin-nacelles': 'Détruis d’abord ses nacelles',
  'boss-zeppelin-enveloppe': 'Nacelles détruites : perce l’enveloppe',
};

/** Ids des consignes de combat : en plein assaut, elles passent devant tout autre conseil. */
export function estConsigneCombat(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(COURT_BOSS, id) || id === 'boss-rouleau-blinde' || id === 'boss-rouleau-soupape';
}

const pc = (x: number): string => Math.round(x * 100) + ' %';
const sec = (t: number): number => Math.round(t / TPS);

/** Une consigne : id, texte long (pastille Objectifs) et explication. */
interface Consigne { id: string; text: string; step: string }
const c = (id: string, text: string, step: string): Consigne => ({ id, text, step });

/** Le boss vivant que la barre d’en haut montre (le plus costaud), ou null. */
function bossVivant(state: GameState): Human | null {
  let best: Human | null = null;
  for (const h of state.humans.values()) {
    if (h.hp <= 0 || !estBossType(h.type)) continue;
    if (best === null || h.maxHp > best.maxHp || (h.maxHp === best.maxHp && h.hp > best.hp)) best = h;
  }
  return best;
}

const CIEL = 'Pose des aiguillons près du cerveau (Défense) : seule la défense antiaérienne l’atteint.';

/** La consigne du boss `h` selon sa phase, ou null (en départ, ou sans rien d’utile à dire). */
function consigneDe(state: GameState, h: Human): Consigne | null {
  const cd3 = h.cd3 ?? 0;
  switch (h.type) {
    case 'portique': {
      const P = BOSS.portique;
      if (cd3 === 3) return null;
      if (portiqueDecharge(h)) return c('boss-portique-decharge', 'Portique vide : frappe maintenant (' + pc(P.ouvert) + ' des dégâts)',
        'Le Portique-largueur s’est arrêté, vide : il encaisse bien plus pendant ' + sec(P.decharge) + ' s. Lance ta meute sur lui avant qu’il se recharge.');
      if (h.pts !== undefined) return c('boss-portique-largage', 'Largage imminent : renforce sous les anneaux',
        'Les anneaux rouges au sol marquent les points de largage, ' + sec(P.marque) + ' s avant. Renforce ces endroits et tiens ta meute prête à courir où il faut.');
      return c('boss-portique-charge', 'Blindé (' + pc(P.blinde) + ' des dégâts) : prépare tes défenses sur tous les côtés',
        'Le Portique-largueur est chargé pendant ' + sec(P.charge) + ' s et ne subit que ' + pc(P.blinde) + ' des dégâts. Il largue des escouades sur plusieurs côtés : garde des défenses tout autour du cerveau.');
    }
    case 'phare': {
      const T = BOSS.phare;
      if (cd3 === 3) return null;
      if (!phareLanterneVive(h)) return c('boss-phare-brisee', 'Lanterne brisée : la tour encaisse tout, frappe-la',
        'Sans sa lanterne, la Tour-phare ne protège plus sa coque. Concentre tes tirs sur elle.');
      if (phareExposee(h)) return c('boss-phare-exposee', 'Lanterne exposée : frappe maintenant (' + pc(T.ouvert) + ' des coups)',
        'La lanterne surchauffe pendant ' + sec(T.extinction) + ' s, faisceau éteint : abats-la, lance ta meute et concentre tes tirs dessus.');
      if (h.goal !== undefined && h.goal > 0) return c('boss-phare-fanal', 'Faisceau capté par un fanal : défends-le',
        'Un Fanal allumé détourne le faisceau et l’arrête. Son canon vise le Fanal : garde-le debout et frappe la lanterne à la surchauffe.');
      return c('boss-phare-faisceau', 'Faisceau : protège les organes éclairés',
        'Ce que le faisceau éclaire rougit et encaisse ' + pc(BOSS.zeppelin.litMult) + ' des dégâts pendant ' + sec(T.lit) + ' s, et ses soldats frappent plus fort dans la lumière. Toutes les ' + sec(T.balayage + T.extinction) + ' s, la lanterne surchauffe : c’est le moment de frapper.');
    }
    case 'regie': {
      const R = BOSS.regie;
      if (cd3 === 3) return null;
      if (!regieAntenneVive(h)) return c('boss-regie-brisee', 'Antenne brisée : plus de brouillage, frappe la Régie',
        'Sans antenne, la Régie ne brouille plus ta meute et sa coque encaisse tout. Lance tout sur elle.');
      if (regieRepliee(h)) return c('boss-regie-repliee', 'Antenne repliée : frappe maintenant (' + pc(R.ouvert) + ' des coups sur l’antenne)',
        'L’antenne se replie ' + sec(R.recharge) + ' s pour recharger : plus de brouillage, la Régie est arrêtée et exposée. Lance ta meute sur elle.');
      return c('boss-regie-deployee', 'Antenne déployée : ralliement hors du cercle bleu',
        'L’antenne brouille le drapeau de ralliement et les postures dans un cercle de ' + R.rayon + ' tuiles. Pose ton drapeau hors du cercle bleu pour regrouper la meute, et attends que l’antenne se replie (' + sec(R.deploie) + ' s de brouillage). Tes défenses fixes ne sont pas brouillées.');
    }
    case 'pompe': {
      const P = BOSS.pompe;
      if (cd3 === 3) return null;
      if (cd3 === 1) return c('boss-pompe-plantee', 'Pompe plantée : abats-la pour tout récupérer',
        'Elle aspire ton stock vers sa cuve (jauge verte). Abats-la avant que la cuve soit pleine : à sa chute, ' + pc(P.rendu) + ' de la cuve te revient.');
      if (cd3 === 2) return c('boss-pompe-pleine', 'Cuve pleine : elle repart avec ce qu’elle a pris',
        'La cuve est pleine : la Pompe ferme ses vannes et repart. L’abattre avant son départ te rend ' + pc(P.rendu) + ' de la cuve.');
      return c('boss-pompe-route', 'Pompe en route : renforce autour du cerveau',
        'Elle se plante à ' + P.plante + ' tuiles du cerveau et aspire ton stock. Une défense forte autour du cerveau l’abattra vite.');
    }
    case 'excavatrice': {
      const E = BOSS.excavatrice;
      if (cd3 === 3) return null;
      if (cd3 === 2) return c('boss-excavatrice-bourree', 'Roue bourrée : frappe maintenant (' + pc(E.ouvert) + ' des dégâts)',
        'La roue de l’Excavatrice-pilleuse est bloquée ' + sec(E.bourrage) + ' s : arrêtée, flèche relevée, elle encaisse bien plus. Lance ta meute sur elle et concentre tes tirs ; abattue, sa benne te rend tout.');
      if (cd3 === 1) return c('boss-excavatrice-creuse', 'Elle creuse, blindée (' + pc(E.blinde) + ' des dégâts) : racines bloquées dans le cercle',
        'Roue baissée pendant ' + sec(E.creuse) + ' s, l’Excavatrice-pilleuse ne subit que ' + pc(E.blinde) + ' des dégâts : les racines dans le cercle hachuré (' + num(E.rayon) + ' tuiles) ne te livrent plus rien, leur récolte part dans sa benne. Garde ta meute prête pour le bourrage de la roue.');
      return c('boss-excavatrice-route', 'Excavatrice en route : défends la racine encadrée de jaune',
        'L’Excavatrice-pilleuse roule vers une racine qui récolte (quatre équerres jaunes au sol), entre ' + E.proche + ' et ' + E.portee + ' tuiles du cerveau. Pose des épines près de cette racine ou tiens ta meute prête, avant qu’elle se plante pour creuser.');
    }
    case 'gyrodyne': {
      const G = BOSS.gyrodyne;
      if (cd3 === 5) return null;
      if (!aDefenseAerienne(state)) return c('boss-gyrodyne-sansdca', 'Aucune défense antiaérienne : pose des aiguillons près du cerveau',
        'Le Gyrodyne-faucheur vole : les parois ne l’arrêtent pas. ' + CIEL);
      if (cd3 === 1) return c('boss-gyrodyne-passe', 'Passe annoncée : écarte ta meute de la ligne rouge',
        'La ligne rouge au sol annonce la passe de mitraillage, ' + sec(G.alerte) + ' s avant : il fauche tout ce qui s’y trouve. Écarte tes créatures.');
      if (cd3 === 3) return c('boss-gyrodyne-plane', 'Il plane sur le cerveau : concentre l’antiaérien maintenant',
        'Entre deux passes il plane ' + sec(G.stationne) + ' s au-dessus du cerveau, à portée de tes aiguillons : concentre tes tirs antiaériens.');
      return c('boss-gyrodyne-vol', 'Gyrodyne en vol : seule ta défense antiaérienne l’atteint',
        'Les parois ne l’arrêtent pas : seuls l’aiguillon, le lance-ciel, la méduse-sentinelle et tes créatures volantes l’atteignent.');
    }
    case 'moissonneuse': {
      const M = BOSS.moissonneuse;
      if (cd3 === 3) return null;
      if (cd3 === 2) return c('boss-moissonneuse-surchauffe', 'Scie surchauffée : frappe maintenant (' + pc(M.ouvert) + ' des dégâts)',
        'La Moissonneuse-trancheuse s’arrête ' + sec(M.surchauffe) + ' s, vapeur blanche : elle encaisse bien plus. Lance ta meute et tes tirs dessus.');
      const f = branchesFragiles(state, null, 1, M.distMin);
      if (f.length > 0 && !f[0].redondante && f[0].organes >= 1) return c('boss-moissonneuse-seule', 'Branche sans second chemin : double-la par un second tentacule',
        'La branche en (' + f[0].x + ', ' + f[0].y + ') nourrit ' + f[0].organes + ' organes sans second chemin : elle sera tranchée. Un second tentacule qui la rejoint d’un autre côté la sauve.');
      return c('boss-moissonneuse-tranche', 'Réseau bouclé : défends tes branches, la scie surchauffe bientôt',
        'Elle tranche tes branches les plus fragiles. Pose des défenses le long des branches : après ' + M.serie + ' coupes sa scie surchauffe ' + sec(M.surchauffe) + ' s, frappe alors.');
    }
    case 'mecha':
      return c('boss-mecha-canon', 'Canon lourd (' + BOSS.mecha.cannonRange + ' tuiles) : lance ta meute sur lui',
        'Son canon abat un organe par tir, de très loin : ne le laisse pas tirer longtemps. Lance tes créatures sur lui, en nombre ; de près, son lance-flammes brûle tentacules et créatures.');
    case 'croiseur':
      if (!aDefenseAerienne(state)) return c('boss-croiseur-sansdca', 'Aucune défense antiaérienne : pose des aiguillons près du cerveau',
        'Le Croiseur aérien plane au-dessus des parois. ' + CIEL);
      return c('boss-croiseur-vol', 'Croiseur au-dessus des parois : seul l’antiaérien l’atteint',
        'Il largue des soldats toutes les ' + sec(BOSS.croiseur.dropEvery) + ' s et bombarde une ligne : tiens tes défenses au sol contre ses soldats, et concentre les tirs antiaériens sur lui.');
    case 'zeppelin': {
      if (!aDefenseAerienne(state)) return c('boss-zeppelin-sansdca', 'Aucune défense antiaérienne : pose des aiguillons près du cerveau',
        'Le Zeppelin-forteresse vole au-dessus de tout. ' + CIEL);
      const n = zeppelinNacelles(h);
      if (n > 0) return c('boss-zeppelin-nacelles', 'Nacelles debout : détruis-les d’abord, seul le ciel les atteint',
        'Tant qu’une nacelle tient, l’enveloppe ne subit que ' + pc(BOSS.zeppelin.fuite) + ' des dégâts. Détruis les ' + n + ' nacelles restantes, chacune lui retire une capacité. Les ombres rouges au sol annoncent les bombes : écarte tes créatures.');
      return c('boss-zeppelin-enveloppe', 'Nacelles détruites : perce l’enveloppe',
        'Il ne lui reste plus de nacelle : tous tes tirs antiaériens vont maintenant à l’enveloppe.');
    }
    default:
      return null;
  }
}

/** La consigne de combat du boss vivant (sauf le Rouleau-forge, voir rouleauGuide.ts), ou null. */
export function conseilBoss(state: GameState): DefenseAdvice | null {
  if (state.gameOver) return null;
  const h = bossVivant(state);
  if (h === null) return null;
  const k = consigneDe(state, h);
  if (k === null) return null;
  return { id: k.id, test: () => false, text: k.text, step: () => k.step };
}
