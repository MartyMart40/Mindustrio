// Escadrille de l'Aérodrome : libellule irisée (éclaireuse rapide, esquive, marque) et scarabée-bombardier (bombe d'acide, flaque, recharge).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, ESCADRILLE, ORGANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { bonusMarque, compteEscadrille, escadrilleComplete, etatBombe, tirEsquive } from '../src/sim/escadrille';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Human, Organ, Outpost } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import { consigneModel } from '../src/ui/consignes';
import { conseilEscadrille } from '../src/ui/escadrilleUi';
import { ECHELLE_SFX, SONS_FREQUENTS } from '../src/ui/mixage';
import { drawCreature, rayonCreature } from '../src/render/shapes';
import { FERME, LutinsEscadrille, VOL_ARME, drawBombe, drawFlaque, drawMarque, estEscadrille, imageBattement } from '../src/render/escadrille';
import { paletteCouleurs } from '../src/render/couleurs';
import { makeState, resetWorld } from './_fauxMonde';

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 20000; s.stock.chitine = 20000; s.stock.or = 20000; s.stock.neurogel = 1000; s.stock.ichor = 50;
  s.stock.biomasse = 400000;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function aerodrome(s: GameState, x = 5, y = 2): Organ {
  expect(placeOrgan(s, 'aerodrome', x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const ticOrgans = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };
function combatEtat(): GameState {
  const s = makeState(1000);
  for (let x = -2; x <= 60; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
const runCombat = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
/** un foyer posé à la main (sans réseau), pour les tests de combat */
function foyer(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'aerodrome', x, y, hp: 800, maxHp: 800, connected: false, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o);
  return o;
}
function costaud(c: Creature): Creature { c.hp = c.maxHp = 1e7; return c; }
function humainFixe(s: GameState, x: number, y: number, hp = 1e7): Human {
  const h = spawnHuman(s, 'soldat', x, y);
  h.hp = h.maxHp = hp; h.ttl = 1e9;
  return h;
}
function bastion(s: GameState, x: number, y: number): Outpost {
  const o: Outpost = { id: s.nextId++, x, y, hp: 6000, maxHp: 6000, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 10 };
  s.outposts.set(o.id, o);
  return o;
}

beforeEach(() => resetWorld());

describe('fiches', () => {
  const ir = CREATURES.irisee, sc = CREATURES.scarabee;
  it('la libellule irisée est la plus rapide du jeu, fragile, peu chère et esquive', () => {
    for (const id of Object.keys(CREATURES) as (keyof typeof CREATURES)[]) if (id !== 'irisee') expect(ir.speed).toBeGreaterThan(CREATURES[id].speed);
    expect(ir.hp).toBeLessThan(CREATURES.libellule.hp);
    expect(ir.damage).toBeLessThan(CREATURES.libellule.damage);
    expect(ir.cost?.biomasse as number).toBeLessThan((CREATURES.frelon.cost?.biomasse as number) / 2);
    expect(ir.dodge).toBeGreaterThan(0.3);
    expect(ir.dodge).toBeLessThan(0.6);
    expect(ir.flying).toBe(true);
    expect(ir.scout).toBe(true);
    expect(ir.weight).toBeLessThan(1);
    expect(ir.cap).toBeGreaterThanOrEqual(ESCADRILLE.hautFait.irisee);
  });
  it('le scarabée est lourd, lent, cher en chitine et en méthane, et bombarde', () => {
    expect(sc.bombardier).toBe(true);
    expect(sc.flying).toBe(true);
    expect(sc.hp).toBeGreaterThan(CREATURES.frelon.hp);
    expect(sc.speed).toBeLessThan(CREATURES.frelon.speed);
    expect(sc.cost?.biomasse as number).toBeGreaterThan(CREATURES.frelon.cost?.biomasse as number);
    expect(sc.cost?.chitine as number).toBeGreaterThan(CREATURES.frelon.cost?.chitine as number);
    expect(sc.cost?.methane as number).toBeGreaterThan(CREATURES.frelon.cost?.methane as number);
    expect(sc.weight).toBeGreaterThan(CREATURES.frelon.weight as number);
    expect(sc.cap).toBeGreaterThanOrEqual(ESCADRILLE.hautFait.scarabee);
    expect(sc.cap).toBeLessThanOrEqual(6);
  });
  it("l'Aérodrome les propose et la fiche affiche choix et prix", () => {
    expect(ORGANS.aerodrome.spawns).toEqual(['frelon', 'irisee', 'scarabee', 'portenuee', 'meduseceleste']);
    const s = monde();
    const o = aerodrome(s);
    const m = consigneModel(o, 0, s)!;
    expect(m.eclosion.map((e) => e.id)).toEqual(['frelon', 'irisee', 'scarabee', 'portenuee', 'meduseceleste']);
    expect(m.eclosion.find((e) => e.id === 'scarabee')!.cout).toContain('hitine');
  });
  it('la nichée de l\'Aérodrome peut porter toute l\'escadrille du haut fait', () => {
    const H = ESCADRILLE.hautFait;
    expect(ORGANS.aerodrome.brood).toBeGreaterThanOrEqual(H.frelon + H.irisee + H.scarabee);
  });
  it('sons rangés parmi les bruitages fréquents, jamais amplifiés', () => {
    for (const n of ['libelluleBourdon', 'bombeChute', 'bombePloc']) {
      expect(SONS_FREQUENTS).toContain(n);
      expect(ECHELLE_SFX[n]).toBeGreaterThan(0);
      expect(ECHELLE_SFX[n]).toBeLessThanOrEqual(1);
    }
  });
});

describe('éclosion par consigne', () => {
  it('fait éclore une libellule irisée puis un scarabée à leur prix, plafonnés', () => {
    const s = monde();
    const o = aerodrome(s);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'irisee' });
    o.cooldown = 0;
    const bio = s.stock.biomasse, chi = s.stock.chitine;
    ticOrgans(s);
    const c = [...s.creatures.values()][0];
    expect(c.type).toBe('irisee');
    expect(c.home).toBe(o.id);
    expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.irisee.cost!.biomasse as number, 6);
    expect(chi - s.stock.chitine).toBeCloseTo(CREATURES.irisee.cost!.chitine as number, 6);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'scarabee' });
    o.cooldown = 0;
    const m0 = s.stock.methane;
    ticOrgans(s);
    expect([...s.creatures.values()].map((x) => x.type)).toEqual(['irisee', 'scarabee']);
    expect(m0 - s.stock.methane).toBeCloseTo(CREATURES.scarabee.cost!.methane as number, 6);
  });
  it('le plafond de chaque type tient, toutes couveuses confondues', () => {
    const s = monde();
    for (let i = 0; i < CREATURES.scarabee.cap!; i++) spawnCreature(s, 'scarabee', 3 + i, 5);
    const o = aerodrome(s);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'scarabee' });
    o.cooldown = 0;
    ticOrgans(s);
    expect([...s.creatures.values()].filter((c) => c.type === 'scarabee')).toHaveLength(CREATURES.scarabee.cap!);
  });
});

describe('libellule irisée : esquive', () => {
  it('le tirage est déterministe et proche de la chance annoncée', () => {
    const s = combatEtat();
    const c = spawnCreature(s, 'irisee', 5, 0), t = spawnHuman(s, 'soldat', 3, 0);
    let rates = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) { s.tick = i; if (tirEsquive(s, t, c)) rates++; }
    expect(rates / N).toBeGreaterThan(CREATURES.irisee.dodge! - 0.05);
    expect(rates / N).toBeLessThan(CREATURES.irisee.dodge! + 0.05);
    s.tick = 77;
    expect(tirEsquive(s, t, c)).toBe(tirEsquive(s, t, c));
    // une bibitte sans esquive n'esquive jamais
    const l = spawnCreature(s, 'libellule', 5, 1);
    for (let i = 0; i < 200; i++) { s.tick = i; expect(tirEsquive(s, t, l)).toBe(false); }
  });
  it('un soldat qui tire sur elle lui retire nettement moins de vie que sur une libellule ordinaire', () => {
    const perte = (type: 'irisee' | 'libellule'): number => {
      const s = combatEtat();
      const c = costaud(spawnCreature(s, type, 33, 0));
      c.net = 1e9; // clouée : ni elle ne bouge, ni elle ne tire
      const h = humainFixe(s, 30, 0);
      h.cooldown = 0;
      const hp0 = c.hp;
      runCombat(s, 300);
      return hp0 - (s.creatures.get(c.id) as Creature).hp;
    };
    const a = perte('irisee'), b = perte('libellule');
    expect(b).toBeGreaterThan(0);
    expect(a).toBeGreaterThan(0);
    expect(a / b).toBeGreaterThan(0.4);
    expect(a / b).toBeLessThan(0.75);
  });
});

describe('libellule irisée : repérage et harcèlement', () => {
  it('marque les humains proches, pas les lointains ; la marque s\'éteint', () => {
    const s = combatEtat();
    const c = costaud(spawnCreature(s, 'irisee', 20, 0));
    c.net = 1e9;
    const proche = humainFixe(s, 24, 0), loin = humainFixe(s, 20 + ESCADRILLE.marque.rayon + 6, 5);
    runCombat(s, ESCADRILLE.marque.tous + 2);
    expect(proche.mark).toBeGreaterThan(0);
    expect(loin.mark).toBeUndefined();
    expect(bonusMarque(proche)).toBeCloseTo(1 + ESCADRILLE.marque.bonus, 9);
    expect(bonusMarque(loin)).toBe(1);
    // la libellule disparue, la marque finit par tomber
    s.creatures.delete(c.id);
    runCombat(s, ESCADRILLE.marque.ticks + 2);
    expect(proche.mark).toBeUndefined();
  });
  it('un humain marqué subit plus de dégâts de la meute', () => {
    const perte = (marque: boolean): number => {
      const s = combatEtat();
      const h = humainFixe(s, 30, 0);
      h.cooldown = 1e9; // il ne tire pas : seule la morsure compte
      if (marque) h.mark = 1e6;
      const r = costaud(spawnCreature(s, 'rampant', 30.6, 0));
      r.cooldown = 0;
      runCombat(s, 120);
      return h.maxHp - h.hp;
    };
    const a = perte(true), b = perte(false);
    expect(b).toBeGreaterThan(0);
    expect(a / b).toBeCloseTo(1 + ESCADRILLE.marque.bonus, 1);
  });
  it('préfère un tireur isolé, même plus loin, à un tireur entouré', () => {
    const s = combatEtat();
    const c = costaud(spawnCreature(s, 'irisee', 30, 0));
    const foule: Human[] = [];
    for (let i = 0; i < 5; i++) foule.push(humainFixe(s, 22 + (i % 3) * 0.8, -1 + Math.floor(i / 3) * 0.8));
    const seul = humainFixe(s, 30, 9);
    for (let i = 0; i < 12; i++) { s.tick++; tickCombat(s); if (c.target !== 0) break; }
    expect(c.target).toBe(seul.id);
  });
});

describe('scarabée-bombardier', () => {
  it('vole jusqu\'au groupe, lâche une bombe, laisse une flaque qui ronge, puis rentre se recharger et repart armé', () => {
    const s = combatEtat();
    const o = foyer(s, 4, 2);
    const sc = costaud(spawnCreature(s, 'scarabee', 8, 0));
    sc.home = o.id;
    const humains = [humainFixe(s, 22, 0), humainFixe(s, 23, 0.5), humainFixe(s, 22.5, -0.6)];
    for (const h of humains) h.cooldown = 1e9; // ils ne tirent ni ne bougent : on mesure l'acide
    const hp0 = humains.map((h) => h.hp);
    let lache = false, impact = false;
    let flaquePic = 0;
    for (let i = 0; i < 40 * TPS && !impact; i++) {
      s.tick++; tickCombat(s);
      for (const e of s.events) { if (e.type === 'bombeAcide') lache = true; if (e.type === 'bombeImpact') impact = true; }
      s.events.length = 0;
    }
    expect(lache).toBe(true);
    expect(impact).toBe(true);
    expect(sc.rec).toBeGreaterThan(0);
    const dmg = humains.map((h, i) => hp0[i] - h.hp);
    expect(Math.max(...dmg)).toBeGreaterThan(ESCADRILLE.bombe.degats * 0.4);
    expect(s.flaques).toHaveLength(1);
    flaquePic = s.flaques![0].ttl;
    // la flaque ronge encore après l'impact
    const apres = humains.map((h) => h.hp);
    runCombat(s, TPS);
    expect(humains.some((h, i) => h.hp < apres[i])).toBe(true);
    expect(s.flaques![0].ttl).toBeLessThan(flaquePic);
    // elle s'éteint, la bombe suivante n'est lâchée qu'après recharge : il revient au foyer
    let revenu = false, repart = false;
    for (let i = 0; i < 60 * TPS; i++) {
      s.tick++; tickCombat(s);
      if (Math.hypot(sc.x - 4.5, sc.y - 2.5) <= 1.3) revenu = true;
      if (revenu && sc.rec === undefined) { repart = true; break; }
    }
    expect(revenu).toBe(true);
    expect(repart).toBe(true);
  });
  it('sans bombe il ne lâche rien : une seule bombe par recharge', () => {
    const s = combatEtat();
    const o = foyer(s, 4, 2);
    const sc = costaud(spawnCreature(s, 'scarabee', 15, 0));
    sc.home = o.id;
    for (const [x, y] of [[20, 0], [20.5, 0.4], [19.6, -0.3]]) humainFixe(s, x, y).cooldown = 1e9;
    let bombes = 0;
    // (la recharge dure 12 s, plus l'aller-retour au foyer : en 15 s il n'y a qu'une bombe)
    for (let i = 0; i < 15 * TPS; i++) {
      s.tick++; tickCombat(s);
      for (const e of s.events) if (e.type === 'bombeAcide') bombes++;
      s.events.length = 0;
    }
    expect(bombes).toBe(1);
    expect(sc.rec).toBeGreaterThan(0);
  });
  it('bombarde un bastion : la bombe et la flaque l\'entament', () => {
    const s = combatEtat();
    const o = foyer(s, 4, 2);
    o.posture = 'siege';
    const b = bastion(s, 22, 0);
    const sc = costaud(spawnCreature(s, 'scarabee', 8, 0));
    sc.home = o.id;
    // un camp de siège en posture Assaut : sans lui aucune cible de conquête n'est assiégeable
    const camp: Organ = { id: s.nextId++, type: 'couveuse', x: 6, y: 1, hp: 100, maxHp: 100, connected: true, cooldown: 1e9, building: 0, posture: 'siege' };
    s.organs.set(camp.id, camp);
    sc.home = camp.id;
    const v0 = b.hp;
    let impact = false;
    for (let i = 0; i < 40 * TPS && !impact; i++) {
      s.tick++; tickCombat(s);
      for (const e of s.events) if (e.type === 'bombeImpact') impact = true;
      s.events.length = 0;
    }
    expect(impact).toBe(true);
    expect(v0 - b.hp).toBeGreaterThanOrEqual(ESCADRILLE.bombe.degats * ESCADRILLE.bombe.vsPost * 0.99);
    const v1 = b.hp;
    runCombat(s, 2 * TPS);
    expect(b.hp).toBeLessThan(v1);
  });
  it('la flaque ne touche pas les volants', () => {
    const s = combatEtat();
    const drone = spawnHuman(s, 'drone', 10, 0);
    drone.hp = drone.maxHp = 1000; drone.ttl = 1e9; drone.cooldown = 1e9;
    s.flaques = [{ x: 10, y: 0, r: 2.3, ttl: 100, max: 100 }];
    s.bombes = [{ x0: 8, y0: 0, x1: 10, y1: 0, t: 0, dur: 5 }];
    runCombat(s, 10);
    expect(drone.hp).toBe(1000);
  });
  it('est la cible prioritaire des tireurs antiaériens', () => {
    const s = combatEtat();
    const proche = costaud(spawnCreature(s, 'libellule', 31.5, 0));
    proche.net = 1e9;
    const scarabee = costaud(spawnCreature(s, 'scarabee', 33.5, 1));
    scarabee.net = 1e9;
    const h = humainFixe(s, 30, 0);
    h.cooldown = 1e9;
    for (let i = 0; i < 20; i++) { s.tick++; tickCombat(s); }
    expect(h.target).toEqual({ kind: 'creature', id: scarabee.id });
    // sans scarabée, la libellule redevient la cible
    s.creatures.delete(scarabee.id);
    h.retarget = 0;
    runCombat(s, 20);
    expect(h.target).toEqual({ kind: 'creature', id: proche.id });
  });
  it('la bombe suit une cloche : haute à mi-vol, au sol à l\'arrivée', () => {
    const b = { x0: 0, y0: 0, x1: 10, y1: 0, t: 0, dur: 40 };
    const haut = etatBombe({ ...b, t: 20 }), depart = etatBombe(b), fin = etatBombe({ ...b, t: 40 });
    expect(haut.z).toBeGreaterThan(depart.z);
    expect(haut.z).toBeGreaterThan(ESCADRILLE.bombe.hauteur * 0.9);
    expect(fin.z).toBeCloseTo(0, 9);
    expect(fin.x).toBeCloseTo(10, 9);
  });
});

describe('sauvegarde et déterminisme', () => {
  function enJeu(): { s: GameState; sc: Creature; ir: Creature } {
    const s = combatEtat();
    s.dirty = false;
    const o = foyer(s, 4, 2);
    const sc = costaud(spawnCreature(s, 'scarabee', 8, 0));
    sc.home = o.id;
    const ir = costaud(spawnCreature(s, 'irisee', 18, 3));
    ir.home = o.id;
    for (const [x, y] of [[22, 0], [23, 0.5], [22.5, -0.6]]) { const h = humainFixe(s, x, y); h.cooldown = 1e9; }
    return { s, sc, ir };
  }
  it('aller-retour avec une bombe en vol, une flaque, une recharge et des marques', () => {
    const { s, sc } = enJeu();
    s.bombes = [{ x0: 8, y0: 0, x1: 22, y1: 0, t: 12, dur: 48 }];
    s.flaques = [{ x: 30, y: 4, r: 2.3, ttl: 130, max: 240 }];
    sc.rec = 123;
    const h = [...s.humans.values()][0]; h.mark = 77;
    const txt = serialize(s);
    const r = deserialize(txt);
    expect(r.bombes).toEqual(s.bombes);
    expect(r.flaques).toEqual(s.flaques);
    expect(r.creatures.get(sc.id)!.rec).toBe(123);
    expect(r.humans.get(h.id)!.mark).toBe(77);
    expect(serialize(r)).toBe(txt);
    // la partie rechargée continue comme l'originale : la bombe tombe, la flaque naît
    for (let i = 0; i < 80; i++) { s.tick++; tickCombat(s); r.tick++; tickCombat(r); }
    expect(r.flaques?.length).toBe(s.flaques?.length);
    expect(serialize(r)).toBe(serialize(s));
    expect(s.flaques!.some((f) => f.x === 22)).toBe(true);
  });
  it('une ancienne sauvegarde (sans bombes ni flaques) se recharge ; les entrées abîmées sont écartées', () => {
    const { s } = enJeu();
    const o = JSON.parse(serialize(s));
    expect(o.bombes).toBeUndefined();
    expect(deserialize(JSON.stringify(o)).flaques).toBeUndefined();
    o.bombes = [{ x0: 1, y0: 1, x1: null, y1: 2, t: 0, dur: 10 }, { x0: 1, y0: 1, x1: 3, y1: 2, t: 0, dur: 10 }];
    o.flaques = [{ x: 'a', y: 1, r: 2, ttl: 3, max: 4 }];
    const r = deserialize(JSON.stringify(o));
    expect(r.bombes).toHaveLength(1);
    expect(r.flaques).toBeUndefined();
  });
  it('déterminisme : même partie, même état, mêmes bombes et mêmes flaques', () => {
    const jouer = (): string => {
      const { s } = enJeu();
      let flaques = 0;
      for (let i = 0; i < 20 * TPS; i++) { s.tick++; tickCombat(s); flaques = Math.max(flaques, s.flaques?.length ?? 0); s.events.length = 0; }
      expect(flaques).toBeGreaterThan(0);
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });
});

describe('haut fait Escadrille', () => {
  it('demande 3 frelons, 3 libellules irisées et 2 scarabées en vie en même temps', () => {
    const s = combatEtat();
    const hf = HAUTS_FAITS.find((x) => x.id === 'escadrille');
    expect(hf).toBeDefined();
    for (let i = 0; i < 3; i++) spawnCreature(s, 'frelon', i, 0);
    for (let i = 0; i < 3; i++) spawnCreature(s, 'irisee', i, 1);
    spawnCreature(s, 'scarabee', 0, 2);
    expect(escadrilleComplete(s)).toBe(false);
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'escadrille')).toBe(false);
    const d = spawnCreature(s, 'scarabee', 1, 2);
    expect(compteEscadrille(s)).toEqual({ frelon: 3, irisee: 3, scarabee: 2 });
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'escadrille')).toBe(true);
    // un mort ne compte plus
    d.hp = 0;
    expect(escadrilleComplete(s)).toBe(false);
  });
  it('le conseil parle de l\'esquive, de la marque, de la bombe et de la DCA', () => {
    const t = conseilEscadrille();
    for (const mot of ['esquivent', 'marquent', 'bombe', 'antiaériens']) expect(t).toContain(mot);
  });
});

describe('rendu', () => {
  function recorder(): { g: never; log: string[] } {
    const log: string[] = [];
    const g = new Proxy({}, {
      get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
      set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
    });
    return { g: g as never, log };
  }
  const dessin = (type: 'irisee' | 'scarabee', t: number, etat?: Parameters<typeof drawCreature>[8]): string => {
    const r = recorder(); drawCreature(r.g, type, 10, 10, 1, 0.3, t, CREATURES[type].color, etat); return r.log.join('|');
  };
  it('chacun a sa silhouette et ses ailes battent (figées en Effets réduits)', () => {
    expect(estEscadrille('irisee')).toBe(true);
    expect(estEscadrille('frelon')).toBe(false);
    expect(dessin('irisee', 0.01)).not.toBe(dessin('irisee', 0.05));
    expect(dessin('irisee', 0)).toBe(dessin('irisee', 0));
    expect(dessin('scarabee', 0.01)).not.toBe(dessin('scarabee', 0.05));
    expect(dessin('scarabee', 0)).toBe(dessin('scarabee', 0));
    expect(dessin('irisee', 0.2).length).toBeGreaterThan(300);
    expect(rayonCreature('scarabee')).toBeGreaterThan(rayonCreature('irisee'));
  });
  it('le scarabée a trois poses : en vol armé, en vol vide, carapace fermée', () => {
    const arme = dessin('scarabee', 0.1, { arme: true }), vide = dessin('scarabee', 0.1, { arme: false }), ferme = dessin('scarabee', 0.1, { ferme: true });
    expect(new Set([arme, vide, ferme]).size).toBe(3);
    expect(arme).toContain('fillStyle=#7ee02e'); // la bombe verte
    expect(vide).not.toContain('fillStyle=#7ee02e');
  });
  it('les lutins sont faits une fois, par couleur, mode et taille ; rien n\'est refait au passage suivant', () => {
    const creees: unknown[] = [];
    const ancien = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      createElement: () => { const r = recorder(); const cv = { width: 0, height: 0, getContext: () => r.g }; creees.push(cv); return cv; },
    };
    try {
      const L = new LutinsEscadrille();
      L.beginFrame();
      const col = CREATURES.irisee.color;
      expect(L.get('irisee', 0, col, 0.01, 32, 'normales')).toBe(true);
      expect(creees).toHaveLength(1);
      expect(L.size).toBeGreaterThan(30);
      const sx0 = L.sx;
      expect(L.get('irisee', 0, col, 0.02, 32, 'normales')).toBe(true);
      expect(creees).toHaveLength(1);
      expect(L.sx).toBeGreaterThanOrEqual(0);
      expect(sx0).toBeGreaterThanOrEqual(0);
      // un autre mode de couleurs, une autre taille : une autre planche
      expect(L.get('irisee', 0, col, 0.01, 32, 'daltonisme')).toBe(true);
      L.beginFrame();
      expect(L.get('irisee', 0, col, 0.01, 20, 'normales')).toBe(true);
      expect(creees).toHaveLength(3);
      // pas plus de deux planches par image
      L.beginFrame();
      expect(L.get('scarabee', VOL_ARME, CREATURES.scarabee.color, 0.01, 32, 'normales')).toBe(true);
      expect(L.get('scarabee', FERME, CREATURES.scarabee.color, 0.01, 32, 'normales')).toBe(true);
      expect(L.get('scarabee', 1, CREATURES.scarabee.color, 0.01, 32, 'normales')).toBe(false);
      // hors plage de taille : dessin direct
      expect(L.get('irisee', 0, col, 0.01, 2, 'normales')).toBe(false);
      expect(L.flaque(0.3, 32, 'normales')).toBe(false); // plafond de l'image déjà atteint
      L.beginFrame();
      expect(L.flaque(0.3, 32, 'normales')).toBe(true);
      expect(imageBattement('irisee', 0)).toBe(0);
    } finally {
      (globalThis as { document?: unknown }).document = ancien;
    }
  });
  it('la flaque bouillonne, la bombe, sa cible et la marque se dessinent', () => {
    const f = (t: number): string => { const r = recorder(); drawFlaque(r.g, 5, 5, 2.3, t); return r.log.join('|'); };
    expect(f(0.1)).not.toBe(f(0.6));
    expect(f(0)).toBe(f(0));
    expect(f(0.25)).not.toBe(f(0.5));
    const b = recorder();
    drawBombe(b.g, { x0: 0, y0: 0, x1: 8, y1: 0, t: 20, dur: 48 }, 1);
    expect(b.log.join('|')).toContain('fillStyle=#7ee02e');
    const m = recorder();
    drawMarque(m.g, 3, 3, 0.9, 100, 0);
    expect(m.log.length).toBeGreaterThan(5);
  });
  it('les modes de couleurs ont une teinte pour les deux types', () => {
    const p = paletteCouleurs('daltonisme');
    expect(p.amis.irisee).toBeDefined();
    expect(p.amis.scarabee).toBeDefined();
  });
});

afterEach(() => { vi.restoreAllMocks(); });
