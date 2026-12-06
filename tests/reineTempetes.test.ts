// Reine des tempêtes : fiche et coût, couvaison au Cocon royal, tempête locale (vent, éclairs en chaîne, chute des volants,
// organes rechargés), Cyclone, météo globale, ripostes, sauvegarde, déterminisme, interface, dessin, son et musique.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { BALISTE, CREATURES, HUMANS, ORGANS, TEMPETE, biomeOf } from '../src/content/content';
import { creaturesBac } from '../src/sim/bac';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { coutCible, organeCouveur } from '../src/sim/epargne';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { genreEclair, planCyclone, puissanceEclair, rechargeCyclone, reineTempete, tempeteFragile } from '../src/sim/tempete';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Human, HumanId, Organ, Outpost } from '../src/sim/types';
import { Terrain, TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import { drawCreature, rayonCreature } from '../src/render/shapes';
import type { EtatCreature } from '../src/render/shapes';
import { ageEclairTempete, dessinerTempetes, dessinerViseeCyclone, flashTempete } from '../src/render/tempeteDessin';
import { Juice } from '../src/render/juice';
import { fichePour, groupeCreature } from '../src/ui/bestiaire';
import { consigneModel } from '../src/ui/consignes';
import { ECHELLE_SFX, SONS_FREQUENTS } from '../src/ui/mixage';
import { MEGAS, PROFILS_MEGA, fanfareMega, megasVivantes, motifMega, notesDeLaMesure, tonnerreMega, etatMeteoresInitial } from '../src/ui/musiqueMegas';
import { LIBELLE_CYCLONE, barreCyclone, libelleCyclone, lignesTempete, pastilleCyclone } from '../src/ui/tempeteUi';
import { makeState, resetWorld, setTerrain } from './_fauxMonde';

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 20000; s.stock.chitine = 20000; s.stock.or = 20000; s.stock.neurogel = 20000; s.stock.ichor = 500;
  s.stock.biomasse = 400000;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function cocon(s: GameState, x = 5, y = 2): Organ {
  expect(placeOrgan(s, 'cocon_royal', x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const ticOrgans = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };
function combatEtat(): GameState {
  const s = makeState(1000);
  s.brain.x = -200; // loin : les humains de l'essai ne partent pas sur le cerveau
  for (let x = -2; x <= 80; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
/** Humain posé, figé (il ne tire pas) et qui ne se replie pas. */
function pose(s: GameState, type: HumanId, x: number, y: number, hp?: number): Human {
  const h = spawnHuman(s, type, x, y);
  h.x = x; h.y = y;
  if (hp !== undefined) { h.hp = hp; h.maxHp = hp; }
  h.ttl = 1e9; h.cooldown = 1e9;
  return h;
}
function reine(s: GameState, x = 30, y = 0): Creature {
  const c = spawnCreature(s, 'tempete', x, y);
  return c;
}
function bastion(s: GameState, x: number, y: number): Outpost {
  const o: Outpost = { id: s.nextId++, x, y, hp: 6000, maxHp: 6000, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 10 };
  s.outposts.set(o.id, o);
  return o;
}
const meteo = (s: GameState, kind: 'orage' | 'blizzard'): void => { s.weather = { kind, until: 1e9, next: 2e9 }; };

beforeEach(() => resetWorld());

describe('fiche et coût', () => {
  it('méga volante, une seule en vie, visée par ce qui vise les mégas', () => {
    const d = CREATURES.tempete;
    expect(d.name).toBe('Reine des tempêtes');
    expect(d.mega).toBe(true);
    expect(d.cap).toBe(1);
    expect(d.flying).toBe(true);
    expect(d.tempete).toBe(true);
    expect(d.speed).toBeLessThan(1);
    expect(d.hp).toBeGreaterThan(CREATURES.kraken.hp);
    expect(d.hp).toBeLessThan(CREATURES.serpent.hp);
  });
  it('très chère : chaque matière entre le prix du Kraken et celui du Serpent', () => {
    const c = CREATURES.tempete.cost as Record<string, number>;
    const k = CREATURES.kraken.cost as Record<string, number>, sp = CREATURES.serpent.cost as Record<string, number>;
    for (const m of ['biomasse', 'chitine', 'or', 'methane', 'neurogel', 'ichor']) {
      expect(c[m], m).toBeGreaterThan(k[m]);
      expect(c[m], m).toBeLessThan(sp[m]);
    }
  });
  it('éclot au Cocon royal (stade 4), cible d épargne comme les autres mégas', () => {
    expect(ORGANS.cocon_royal.spawns).toContain('tempete');
    expect(ORGANS.cocon_royal.stage).toBe(4);
    expect(organeCouveur('tempete')?.id).toBe('cocon_royal');
    const s = monde();
    expect(coutCible(s, 'creature', 'tempete')).toEqual(CREATURES.tempete.cost);
    expect(applyCommand(s, { type: 'epargne', cible: { kind: 'creature', id: 'tempete' } }).ok).toBe(true);
    expect(s.epargne?.id).toBe('tempete');
  });
  it('apparaît dans le bac à sable, parmi les mégas', () => {
    const l = creaturesBac();
    expect(l).toContain('tempete');
    expect(l.indexOf('tempete')).toBeGreaterThan(l.indexOf('rampant'));
  });
});

describe('couvaison et éclosion', () => {
  it('longue couvaison, puis éclosion au prix exact, annonce, une seule vivante', () => {
    const s = monde();
    const o = cocon(s);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'tempete', posture: 'siege' }).ok).toBe(true);
    o.cooldown = 0;
    const avant = { ...s.stock };
    ticOrgans(s, 2);
    expect(o.couve).toBe(true);
    expect(o.cooldown).toBeGreaterThan(TEMPETE.couvaison - 5);
    expect(s.creatures.size).toBe(0);
    expect(s.stock.or).toBe(avant.or);
    expect(lignesTempete(s, o)[0].t).toContain('couve');
    ticOrgans(s, TEMPETE.couvaison + 5);
    const q = reineTempete(s);
    expect(q).toBeDefined();
    expect(avant.or - s.stock.or).toBe(CREATURES.tempete.cost?.or);
    expect(avant.neurogel - s.stock.neurogel).toBe(CREATURES.tempete.cost?.neurogel);
    expect(s.events.some((e) => e.type === 'megaEclot' && e.creature === 'tempete')).toBe(true);
    expect(s.megasEclos).toContain('tempete');
    expect(o.couve).toBeUndefined();
    // une seule à la fois : le cocon n'en couve pas une seconde tant qu'elle vit
    ticOrgans(s, (CREATURES.tempete.hatchTicks as number) + TEMPETE.couvaison + 50);
    expect([...s.creatures.values()].filter((c) => c.type === 'tempete')).toHaveLength(1);
  });
  it('couvaison totale plus longue que celle du Kraken', () => {
    expect(TEMPETE.couvaison + (CREATURES.tempete.hatchTicks as number)).toBeGreaterThan((CREATURES.kraken.hatchTicks as number));
    expect(TEMPETE.couvaison).toBeGreaterThanOrEqual(4 * 60 * TPS);
  });
});

describe('tempête locale', () => {
  it('ralentit les humains dans son rayon, pas au-delà', () => {
    const s = combatEtat();
    const q = reine(s);
    const dedans = pose(s, 'titan', 30 + TEMPETE.rayon - 1, 0);
    const dehors = pose(s, 'titan', 30 + TEMPETE.rayon + 8, 0);
    q.target = 0;
    run(s, 3);
    expect(dedans.slow).toBeGreaterThan(0);
    expect(dehors.slow).toBeUndefined();
  });
  it('plane lentement vers sa cible et la tient sous la tempête sans la coller', () => {
    const s = combatEtat();
    const q = reine(s, 10, 0);
    const h = pose(s, 'titan', 40, 0, 1e7);
    run(s, 10 * TPS);
    const d1 = Math.hypot(q.x - h.x, q.y - h.y);
    expect(d1).toBeLessThan(30);
    expect(q.x - 10).toBeLessThan(CREATURES.tempete.speed * 10 + 0.5);
    run(s, 60 * TPS);
    const d = Math.hypot(q.x - h.x, q.y - h.y);
    expect(d).toBeLessThan(TEMPETE.rayon);
    expect(d).toBeGreaterThan(3);
  });
  it('un éclair frappe fort puis saute en chaîne sur les unités proches, en s affaiblissant', () => {
    const s = combatEtat();
    const q = reine(s);
    const hs = [0, 1, 2].map((i) => pose(s, 'titan', 33 + i * 2, 1, 1e6));
    const loin = pose(s, 'titan', 30, -9.5, 1e6); // dans la tempête, mais trop loin pour un saut
    run(s, TEMPETE.eclair.ecart + 1);
    const ev = s.events.filter((e) => e.type === 'tempeteEclair');
    expect(ev).toHaveLength(1);
    const pertes = [...hs, loin].map((h) => 1e6 - h.hp).filter((p) => p > 0).sort((a, b) => b - a);
    // soit le trio (chaîne de trois), soit le titan isolé seul
    if (loin.hp < 1e6) expect(pertes).toHaveLength(1);
    else {
      expect(pertes).toHaveLength(3);
      expect(pertes[1]).toBeCloseTo(pertes[0] * TEMPETE.eclair.perte, 3);
      expect(pertes[2]).toBeCloseTo(pertes[0] * TEMPETE.eclair.perte ** 2, 3);
    }
    expect(pertes[0]).toBeCloseTo(TEMPETE.eclair.degats, 3);
    expect(q.tp?.arc?.p.length).toBe(pertes.length * 2);
    // cadence : un éclair par intervalle
    run(s, TEMPETE.eclair.ecart * 4);
    expect(s.events.filter((e) => e.type === 'tempeteEclair')).toHaveLength(5);
  });
  it('la chaîne ne dépasse jamais le nombre de sauts prévu', () => {
    const s = combatEtat();
    reine(s);
    for (let i = 0; i < 12; i++) pose(s, 'titan', 31 + (i % 4), -1 + Math.floor(i / 4), 1e6);
    run(s, TEMPETE.eclair.ecart + 1);
    const touches = [...s.humans.values()].filter((h) => h.hp < 1e6).length;
    expect(touches).toBe(TEMPETE.eclair.chaine + 1);
    const ev = s.events.find((e) => e.type === 'tempeteEclair');
    expect(ev && ev.type === 'tempeteEclair' && ev.n).toBe(TEMPETE.eclair.chaine + 1);
  });
  it('les morts par la foudre sont comptés (haut fait Seigneur des orages)', () => {
    const s = combatEtat();
    reine(s);
    for (let i = 0; i < 6; i++) pose(s, 'soldat', 32 + i, 0);
    run(s, TEMPETE.eclair.ecart * 3);
    expect(s.foudroyes).toBeGreaterThanOrEqual(5);
    expect(HAUTS_FAITS.some((h) => h.id === 'seigneur-des-orages')).toBe(true);
    s.foudroyes = TEMPETE.hautFait - 1;
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'seigneur-des-orages')).toBe(false);
    s.foudroyes = TEMPETE.hautFait;
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'seigneur-des-orages')).toBe(true);
    expect(TEMPETE.hautFait).toBe(50);
  });
  it('sans humain, la foudre tombe sur le bastion pris dans la tempête', () => {
    const s = combatEtat();
    const q = reine(s);
    const b = bastion(s, 36, 0);
    run(s, TEMPETE.eclair.ecart + 1);
    expect(b.hp).toBeCloseTo(6000 - TEMPETE.eclair.degats * TEMPETE.eclair.poste, 3);
    expect(q.tp?.arc?.p).toEqual([36.5, 0.5]);
  });
  it('drones et barges sont déstabilisés et tombent ; les boss volants résistent', () => {
    const s = combatEtat();
    const q = reine(s);
    const drone = pose(s, 'drone', 28, 3);
    const barge = pose(s, 'barge', 27, -3);
    const croiseur = pose(s, 'croiseur', 33, 3, 1e6);
    const soldat = pose(s, 'titan', 33, -3, 1e6);
    for (let i = 0; i < 20; i++) { (q.tp ?? { ecl: 0 }).ecl = 1e9; run(s, 1); } // sans éclairs : le vent seul
    expect(drone.hp).toBeLessThan(drone.maxHp);
    expect(barge.hp).toBeCloseTo(barge.maxHp * (1 - TEMPETE.chute * 20 / TPS), 3);
    expect(croiseur.hp).toBe(1e6);
    expect(soldat.hp).toBe(1e6);
    for (let i = 0; i < 8 * TPS; i++) { (q.tp ?? { ecl: 0 }).ecl = 1e9; run(s, 1); }
    expect(s.humans.has(drone.id) && drone.hp > 0).toBe(false);
    expect(s.humans.has(barge.id) && barge.hp > 0).toBe(false);
  });
  it('les organes de défense pris dans la tempête rechargent plus vite', () => {
    const s = combatEtat();
    reine(s);
    const organe = (x: number): Organ => {
      const o: Organ = { id: s.nextId++, type: 'epine', x, y: 0, hp: 100, maxHp: 100, connected: true, cooldown: 1000, building: 0 };
      s.organs.set(o.id, o);
      return o;
    };
    const dedans = organe(32), dehors = organe(60);
    const couveuse: Organ = { id: s.nextId++, type: 'couveuse', x: 31, y: 2, hp: 100, maxHp: 100, connected: true, cooldown: 1000, building: 0 };
    s.organs.set(couveuse.id, couveuse);
    run(s, 100);
    expect(1000 - dehors.cooldown).toBe(100);
    expect(1000 - dedans.cooldown).toBe(Math.round(100 * TEMPETE.cadence));
    expect(couveuse.cooldown).toBe(1000); // une couveuse n'est pas une défense : sa ponte n'est pas accélérée
  });
});

describe('Cyclone', () => {
  it('refusé sans Reine, trop près, trop loin ; lancé, il se recharge longuement', () => {
    const s = combatEtat();
    expect(applyCommand(s, { type: 'cyclone', x: 40, y: 0 }).ok).toBe(false);
    const q = reine(s);
    expect(planCyclone(s, 30, 0).ok).toBe(false);
    expect(planCyclone(s, 30 + TEMPETE.cyclone.portee + 3, 0).ok).toBe(false);
    expect(planCyclone(s, 40, 0).ok).toBe(true);
    expect(applyCommand(s, { type: 'cyclone', x: 40, y: 0 }).ok).toBe(true);
    expect(q.cooldown).toBe(TEMPETE.cyclone.recharge);
    expect(q.tp?.cy).toBeDefined();
    expect(s.events.some((e) => e.type === 'tempeteCyclone')).toBe(true);
    expect(tempeteFragile(q)).toBe(true);
    expect(rechargeCyclone(q)).toBe(Math.ceil(TEMPETE.cyclone.recharge / TPS));
    const r = applyCommand(s, { type: 'cyclone', x: 40, y: 0 });
    expect(r.ok).toBe(false);
    run(s, Math.round(TEMPETE.cyclone.longueur / TEMPETE.cyclone.vitesse * TPS) + 2);
    expect(q.tp?.cy).toBeUndefined();
    expect(s.events.some((e) => e.type === 'tempeteCycloneFin')).toBe(true);
    expect(applyCommand(s, { type: 'cyclone', x: 40, y: 0 }).reason).toContain('recharge');
    run(s, TEMPETE.cyclone.recharge);
    expect(q.cooldown).toBe(0);
    expect(planCyclone(s, q.x + 10, q.y).ok).toBe(true);
  });
  it('balaie une ligne : soulève les humains légers, les entraîne, puis les projette et les blesse', () => {
    const s = combatEtat();
    const q = reine(s);
    const leger = pose(s, 'marcheur', 38, 0.5, 5000);
    const lourd = pose(s, 'titan', 38, -1, 1e6);
    const horsLigne = pose(s, 'marcheur', 38, 9, 5000);
    applyCommand(s, { type: 'cyclone', x: 50, y: 0 });
    let souleve = false, xMax = 0;
    const duree = Math.round(TEMPETE.cyclone.longueur / TEMPETE.cyclone.vitesse * TPS);
    for (let i = 0; i < duree + 2; i++) {
      (q.tp ?? { ecl: 0 }).ecl = 1e9; // sans éclairs : le Cyclone seul
      run(s, 1);
      if (leger.pris !== undefined && leger.x > 39) souleve = true;
      xMax = Math.max(xMax, leger.x);
    }
    expect(souleve).toBe(true);
    expect(xMax).toBeGreaterThan(30 + TEMPETE.cyclone.longueur - TEMPETE.cyclone.rayon - 1); // entraîné jusqu'au bout de la ligne
    expect(5000 - leger.hp).toBeGreaterThan(TEMPETE.cyclone.choc); // rongé puis projeté
    expect(leger.pris).toBeGreaterThan(s.tick); // sonné à la retombée
    expect(Math.abs(lourd.x - 38)).toBeLessThan(4); // un titan reste à terre : il n'est ni soulevé ni emporté au bout de la ligne
    expect(lourd.pris).toBeUndefined();
    expect(lourd.hp).toBeLessThan(1e6); // mais il est rongé au passage
    expect(horsLigne.hp).toBe(5000);
    expect(horsLigne.pris).toBeUndefined();
  });
  it('ne dépose jamais un humain à pied dans l eau ou la roche', () => {
    const s = combatEtat();
    const q = reine(s);
    for (let x = 41; x <= 60; x++) for (let y = -12; y <= 12; y++) setTerrain(x, y, Terrain.Eau);
    const hs = [0, 1, 2, 3].map((i) => pose(s, 'marcheur', 36 + i, 0, 5000));
    applyCommand(s, { type: 'cyclone', x: 50, y: 0 });
    for (let i = 0; i < 130; i++) {
      (q.tp ?? { ecl: 0 }).ecl = 1e9;
      run(s, 1);
      for (const h of hs) expect(Math.floor(h.x)).toBeLessThanOrEqual(40);
    }
  });
  it('plus vulnérable pendant la recharge : les dégâts reçus sont aggravés', () => {
    const perte = (recharge: boolean): number => {
      resetWorld();
      const s = combatEtat();
      const q = reine(s, 18, 0);
      const b = bastion(s, 0, 0);
      b.shielded = true; // la foudre ne l'entame pas : on ne mesure que la baliste
      b.baliste = true; b.baliCd = 1;
      if (recharge) q.cooldown = 10 * TPS;
      const pv = q.hp;
      run(s, 4);
      return pv - q.hp;
    };
    const normale = perte(false), fragile = perte(true);
    expect(normale).toBeGreaterThanOrEqual(BALISTE.damage);
    expect(fragile).toBeCloseTo(normale * TEMPETE.cyclone.fragile, 3);
  });
});

describe('météo globale', () => {
  const perteTitan = (prepare: (s: GameState) => void): { perte: number; h: Human; s: GameState } => {
    resetWorld();
    const s = combatEtat();
    prepare(s);
    reine(s);
    const h = pose(s, 'titan', 33, 0, 1e6);
    run(s, TEMPETE.eclair.ecart + 1);
    return { perte: 1e6 - h.hp, h, s };
  };
  it('pendant un orage global, la foudre frappe deux fois plus fort', () => {
    const calme = perteTitan(() => {}), orage = perteTitan((s) => meteo(s, 'orage'));
    expect(TEMPETE.orage).toBe(2);
    expect(orage.perte).toBeCloseTo(calme.perte * 2, 3);
    expect(puissanceEclair(orage.s)).toBe(2);
    expect(puissanceEclair(calme.s)).toBe(1);
  });
  it('en blizzard, les éclairs gèlent : la cible marche bien plus lentement', () => {
    const r = perteTitan((s) => meteo(s, 'blizzard'));
    expect(genreEclair(r.s)).toBe(1);
    expect(r.h.gel).toBeGreaterThan(0);
    expect(r.s.events.some((e) => e.type === 'tempeteEclair' && e.genre === 1)).toBe(true);
    // sans blizzard, pas de gel
    expect(perteTitan(() => {}).h.gel).toBeUndefined();
    // le gel ralentit vraiment, puis finit
    const avance = (gel: boolean): number => {
      resetWorld();
      const s = combatEtat();
      s.brain.x = 0;
      const h = spawnHuman(s, 'soldat', 60, 0);
      h.ttl = 1e9; h.cooldown = 1e9;
      if (gel) h.gel = 1e6;
      const x0 = h.x;
      run(s, 60);
      return Math.abs(h.x - x0);
    };
    const libre = avance(false), gele = avance(true);
    expect(libre).toBeGreaterThan(0.5);
    expect(gele / libre).toBeCloseTo(TEMPETE.gel.vitesse, 1);
    const s2 = combatEtat();
    const h2 = pose(s2, 'soldat', 60, 0);
    h2.gel = 3;
    run(s2, 4);
    expect(h2.gel).toBeUndefined();
  });
  it('sur le volcan, les éclairs sont volcaniques : ils éclaboussent et enflamment', () => {
    let volcan = 0;
    for (let p = 1; p < 60 && volcan === 0; p++) if (biomeOf(p).id === 'volcan') volcan = p;
    expect(volcan).toBeGreaterThan(0);
    const s = combatEtat();
    s.planet = volcan;
    expect(genreEclair(s)).toBe(2);
    reine(s);
    const a = pose(s, 'titan', 33, 0, 1e6), b = pose(s, 'titan', 34, 0.5, 1e6);
    run(s, TEMPETE.eclair.ecart + 1);
    expect(s.events.some((e) => e.type === 'tempeteEclair' && e.genre === 2)).toBe(true);
    expect(a.brule).toBeGreaterThan(0);
    expect(b.brule).toBeGreaterThan(0);
    // la seconde cible reçoit l'éclaboussure en plus de son arc
    const pertes = [1e6 - a.hp, 1e6 - b.hp].sort((x, y) => y - x);
    expect(pertes[1]).toBeGreaterThan(TEMPETE.eclair.degats * TEMPETE.eclair.perte);
    expect(genreEclair(combatEtat())).toBe(0);
  });
});

describe('ripostes des humains', () => {
  it('la baliste lourde se forge dès qu elle vit et la vise', () => {
    const s = combatEtat();
    const b = bastion(s, 0, 0);
    b.shielded = true;
    const q = reine(s, 18, 0);
    run(s, BALISTE.check + BALISTE.first + 5);
    expect(b.baliste).toBe(true);
    expect(q.hp).toBeLessThan(q.maxHp);
  });
  it('le chasseur de colosses la harponne et la ralentit', () => {
    const s = combatEtat();
    const q = reine(s);
    const h = spawnHuman(s, 'chasseur', 36, 0);
    h.x = 36; h.y = 0; h.hp = h.maxHp = 1e6; h.ttl = 1e9; h.retarget = 0;
    const pv = q.hp;
    run(s, 4);
    expect(pv - q.hp).toBeGreaterThanOrEqual(HUMANS.chasseur.damage * (HUMANS.chasseur.vsMega ?? 1));
    expect(q.harpon).toBeGreaterThan(0);
  });
  it('la défense antiaérienne la touche (elle vole)', () => {
    const s = combatEtat();
    const q = reine(s);
    const h = spawnHuman(s, 'drone', 33, 0);
    h.x = 33; h.y = 0; h.hp = h.maxHp = 1e6; h.ttl = 1e9; h.retarget = 0;
    const pv = q.hp;
    run(s, 40);
    expect(q.hp).toBeLessThan(pv);
  });
});

describe('sauvegarde et déterminisme', () => {
  const scene = (): { s: GameState; q: Creature } => {
    resetWorld();
    const s = combatEtat();
    const q = reine(s);
    for (let i = 0; i < 24; i++) { const h = spawnHuman(s, i % 6 === 0 ? 'marcheur' : 'soldat', 34 + (i % 8), -2 + Math.floor(i / 8)); h.ttl = 1e9; }
    spawnHuman(s, 'drone', 28, 3).ttl = 1e9;
    spawnHuman(s, 'titan', 36, 4).ttl = 1e9;
    return { s, q };
  };
  it('aller-retour en pleine tempête et pendant un Cyclone : la suite est identique', () => {
    for (const avecCyclone of [false, true]) {
      const { s, q } = scene();
      run(s, 50);
      if (avecCyclone) { expect(applyCommand(s, { type: 'cyclone', x: 40, y: 0 }).ok).toBe(true); run(s, 20); expect(q.tp?.cy).toBeDefined(); }
      expect(q.tp?.arc).toBeDefined();
      s.events.length = 0; s.fx.length = 0;
      // (cet état est fait à la main : le rechargement recalcule ses champs dérivés ; la suite d'une vraie partie est comparée à l'original dans reineTempetesPartie.test.ts)
      const txt = serialize(deserialize(serialize(s)));
      const r = deserialize(txt), r2 = deserialize(txt);
      expect(serialize(r)).toBe(txt);
      const rq = reineTempete(r) as Creature;
      expect(rq.tp).toEqual(q.tp);
      expect(rq.cooldown).toBe(q.cooldown);
      run(r, 200); run(r2, 200);
      r.events.length = 0; r.fx.length = 0; r2.events.length = 0; r2.fx.length = 0;
      expect(serialize(r2)).toBe(serialize(r));
      expect(r.foudroyes).toBeGreaterThan(0);
    }
  });
  it('une ancienne sauvegarde (sans état de tempête ni compteur) se recharge et repart', () => {
    const { s } = scene();
    const q0 = reineTempete(s) as Creature;
    expect(q0.tp).toBeUndefined();
    const r = deserialize(serialize(s));
    expect(r.foudroyes).toBeUndefined();
    run(r, 80);
    expect((reineTempete(r) as Creature).tp).toBeDefined();
    expect(r.foudroyes).toBeGreaterThan(0);
  });
  it('un état abîmé est oublié et se reforme', () => {
    const { s, q } = scene();
    run(s, 50);
    applyCommand(s, { type: 'cyclone', x: 40, y: 0 });
    s.foudroyes = 3;
    const brut = JSON.parse(serialize(s));
    const txt = JSON.stringify(brut).replace(/"ecl":[0-9]+/, '"ecl":null').replace('"foudroyes":3', '"foudroyes":-4');
    expect(txt).not.toBe(JSON.stringify(brut));
    const r = deserialize(txt);
    expect((reineTempete(r) as Creature).tp).toBeUndefined();
    expect(r.foudroyes).toBeUndefined();
    run(r, 5);
    expect((reineTempete(r) as Creature).tp).toBeDefined();
    expect(q.tp).toBeDefined();
  });
  it('déterministe : deux parties identiques donnent le même état, sans toucher au tirage de la partie', () => {
    const partie = (): string => {
      const { s } = scene();
      const rng = s.rng;
      run(s, 60);
      applyCommand(s, { type: 'cyclone', x: 40, y: 2 });
      run(s, 300);
      expect(s.rng).toBe(rng);
      s.events.length = 0; s.fx.length = 0;
      return serialize(s);
    };
    expect(partie()).toBe(partie());
  });
});

describe('interface', () => {
  it('bouton Cyclone sur la fiche du Cocon royal et pastille, tant qu elle vit', () => {
    const s = monde();
    const o = cocon(s);
    expect(libelleCyclone(s, o)).toBeUndefined();
    expect(pastilleCyclone(s)).toBeNull();
    const q = spawnCreature(s, 'tempete', 10, 0);
    q.hp = q.maxHp = 1000;
    expect(libelleCyclone(s, o)).toBe(LIBELLE_CYCLONE);
    expect(pastilleCyclone(s)?.etat).toBe('pret');
    expect(barreCyclone(s, null).ok).toBe(false);
    expect(barreCyclone(s, { x: 20, y: 0 }).ok).toBe(true);
    expect(barreCyclone(s, { x: 10, y: 0 }).ok).toBe(false);
    expect(applyCommand(s, { type: 'cyclone', x: 20, y: 0 }).ok).toBe(true);
    expect(pastilleCyclone(s)?.etat).toBe('actif');
    delete q.tp?.cy;
    expect(pastilleCyclone(s)?.etat).toBe('recupere');
    expect(libelleCyclone(s, o)).toContain(' s)');
    expect(barreCyclone(s, { x: 20, y: 0 }).text).toContain('recharge');
    expect(lignesTempete(s, o).some((l) => l.t.includes('encaisse moins bien'))).toBe(true);
    q.cooldown = TEMPETE.cyclone.recharge / 2;
    expect(pastilleCyclone(s)?.pct).toBe(50);
  });
  it('choix d éclosion proposé sur le Cocon royal, avec son prix', () => {
    const s = monde();
    const o = cocon(s);
    const m = consigneModel(o, 0, s);
    const ch = m?.eclosion.find((e) => e.id === 'tempete');
    expect(ch).toBeDefined();
    expect(ch?.verrou).toBeUndefined();
    expect(ch?.cout).toContain('74');
  });
  it('bestiaire : une méga du ciel', () => {
    expect(groupeCreature('tempete')).toBe('megas');
    expect(fichePour('creature', 'tempete').milieu).toBe('ciel');
  });
  it('aucun tiret long dans ses textes', () => {
    const textes = [CREATURES.tempete.desc ?? '', ORGANS.cocon_royal.desc, barreCyclone(monde(), null).text, HAUTS_FAITS.find((h) => h.id === 'seigneur-des-orages')?.description ?? ''];
    for (const t of textes) expect(/[\u2013\u2014]/.test(t)).toBe(false);
  });
});

describe('dessin', () => {
  function recorder(): { g: never; log: string[] } {
    const log: string[] = [];
    const g = new Proxy({}, {
      get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
      set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
    });
    return { g: g as never, log };
  }
  const etat = (calm = false, genre = 0): EtatCreature => ({ tempete: { px: 0, calm, fragile: false, genre } });
  const dessin = (e: EtatCreature | undefined, t = 1.5): string[] => { const r = recorder(); drawCreature(r.g, 'tempete', 10, 10, 1, 0, t, CREATURES.tempete.color, e); return r.log; };
  const opts = (calme = false) => ({ calme, lowDetail: false, mode: 'normales' as const, style: 'classique' as const });

  it('la Reine se dessine (corps, deux ailes), avec ou sans état', () => {
    expect(dessin(undefined).length).toBeGreaterThan(80);
    expect(dessin(etat()).length).toBeGreaterThan(80);
    expect(rayonCreature('tempete')).toBeGreaterThan(2);
  });
  it('les ailes battent et leurs éclairs changent avec l horloge ; tout est figé en Effets réduits', () => {
    expect(dessin(etat(), 1).join('|')).not.toBe(dessin(etat(), 1.1).join('|'));
    expect(dessin(etat(true), 1).join('|')).toBe(dessin(etat(true), 1.1).join('|'));
    expect(dessin(etat(), 0).join('|')).toBe(dessin(etat(true), 0).join('|'));
  });
  it('éclairs rouges sur le volcan, glacés en blizzard', () => {
    const rouge = dessin(etat(false, 2)).join('|'), bleu = dessin(etat(false, 0)).join('|');
    expect(rouge).not.toBe(bleu);
    expect(rouge).toContain('#ff');
  });
  it('la tempête : nuage, pluie, éclair et Cyclone ; ni pluie ni étincelles en Effets réduits', () => {
    const s = combatEtat();
    const q = reine(s);
    for (let i = 0; i < 5; i++) pose(s, 'titan', 32 + i, 0, 1e6);
    run(s, TEMPETE.eclair.ecart + 1);
    applyCommand(s, { type: 'cyclone', x: 40, y: 0 });
    run(s, 2);
    const trace = (calme: boolean, time: number): { log: string[]; age: number } => { const r = recorder(); const age = dessinerTempetes(r.g, s, 10, -15, 50, 15, time, 32, opts(calme)); return { log: r.log, age }; };
    // l'éclair vient de tomber : un autre tic pour qu'il soit tout frais à la première image
    (q.tp as NonNullable<Creature['tp']>).ecl = 1; run(s, 1);
    const a = trace(false, 100);
    expect(a.age).toBe(0);
    expect(a.log.filter((l) => l.startsWith('lineTo')).length).toBeGreaterThan(80);
    const b = trace(true, 100.05);
    expect(b.age).toBeCloseTo(0.05, 5);
    expect(b.log.length).toBeLessThan(a.log.length * 0.6);
    // hors de la vue : rien
    const r = recorder();
    expect(dessinerTempetes(r.g, s, 500, 500, 540, 530, 100.1, 32, opts())).toBe(-1);
    expect(r.log.length).toBe(0);
    // l'éclair s'éteint, le flash aussi
    expect(ageEclairTempete(s, q, 100.2)).toBeCloseTo(0.2, 5);
    expect(ageEclairTempete(s, q, 103)).toBe(-1);
  });
  it('un éclair ancien (sauvegarde rechargée) n est pas rejoué', () => {
    const s = combatEtat();
    const q = reine(s);
    pose(s, 'titan', 33, 0, 1e6);
    run(s, TEMPETE.eclair.ecart + 1);
    (q.tp as NonNullable<Creature['tp']>).ecl = 1e9;
    run(s, 30);
    expect(ageEclairTempete(s, q, 50)).toBe(-1);
  });
  it('flash d écran doux, et aucun en Effets réduits', () => {
    expect(flashTempete(0.05, false, true)).toBeGreaterThan(0);
    expect(flashTempete(0.05, false, true)).toBeLessThanOrEqual(0.09);
    expect(flashTempete(0.05, true, true)).toBe(0);
    expect(flashTempete(0.05, false, false)).toBe(0);
    expect(flashTempete(-1, false, true)).toBe(0);
    expect(flashTempete(2, false, true)).toBe(0);
  });
  it('visée du Cyclone : couloir depuis la Reine, rien sans elle', () => {
    const s = combatEtat();
    const vide = recorder();
    dessinerViseeCyclone(vide.g, s, { to: { x: 40, y: 0 }, ok: true }, 1, false);
    expect(vide.log.length).toBe(0);
    reine(s);
    const sans = recorder(), avec = recorder();
    dessinerViseeCyclone(sans.g, s, { to: null, ok: false }, 1, false);
    dessinerViseeCyclone(avec.g, s, { to: { x: 40, y: 0 }, ok: true }, 1, false);
    expect(avec.log.length).toBeGreaterThan(sans.log.length);
  });
  it('les effets de l impact et du Cyclone, allégés en Effets réduits', () => {
    const compte = (reduit: boolean): number => {
      const s = combatEtat();
      const j = new Juice();
      j.reduced = reduit;
      j.onEvent({ type: 'tempeteEclair', x: 5, y: 5, genre: 0, n: 3 }, s);
      j.onEvent({ type: 'tempeteCyclone', x: 5, y: 5, tx: 20, ty: 5 }, s);
      j.onEvent({ type: 'tempeteCycloneFin', x: 20, y: 5 }, s);
      return j.count();
    };
    expect(compte(false)).toBeGreaterThan(compte(true));
    expect(compte(true)).toBeGreaterThan(0);
  });
});

describe('son et musique', () => {
  it('ses sons sont mixés : éclairs fréquents sous les alertes, vent du Cyclone', () => {
    expect(ECHELLE_SFX.tempeteEclair).toBeLessThan(1);
    expect(ECHELLE_SFX.tempeteVent).toBeGreaterThan(1);
    expect(SONS_FREQUENTS).toContain('tempeteEclair');
  });
  it('un thème de méga : cordes graves, et le tonnerre qui leur répond', () => {
    expect(MEGAS).toContain('tempete');
    expect(megasVivantes(['rampant', 'tempete'])).toEqual(['tempete']);
    expect(PROFILS_MEGA.tempete.voix).toBe('cuivre');
    const motif = motifMega('tempete', 48, 0);
    expect(motif.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...motif.map((n) => n.midi))).toBeLessThan(48 - 10); // très grave
    expect(motifMega('tempete', 48, 1)).toEqual([]);
    const t = tonnerreMega('tempete', 48, 1);
    expect(t.length).toBe(2);
    expect(t.every((n) => n.voix === 'grondement')).toBe(true);
    expect(tonnerreMega('tempete', 48, 0)).toEqual([]);
    expect(tonnerreMega('serpent', 48, 1)).toEqual([]);
    expect(fanfareMega('tempete', 48).length).toBeGreaterThanOrEqual(3);
    const e = { megas: ['tempete' as const], meteores: etatMeteoresInitial(), style: 'classique' as const, biome: 'prairie', nuit: 0, couvert: 0 };
    expect(notesDeLaMesure({ ...e, mesure: 0 }, 48).every((n) => n.voix === 'cuivre')).toBe(true);
    expect(notesDeLaMesure({ ...e, mesure: 1 }, 48).some((n) => n.voix === 'grondement')).toBe(true);
  });
});
