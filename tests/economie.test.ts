/**
 * Économie de la biomasse (sim-04) : mycéliums à rendement décroissant, pourrissement des
 * réserves, poche de réserve, surrégime, offrande, filet de secours.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { ANNULATION, BRAIN, ECONOMY, OVERDRIVE, ORGANS, ORGAN_ORDER, POCHE_SPILL } from '../src/content/content';
import { canOverdrive, evolutionCost, evolve, overdrive, overdriveOn, rotThreshold, tickBrain } from '../src/sim/evolution';
import { damageOrgan, myceliumYield, placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, removeAt, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Human, Organ, OrganId } from '../src/sim/types';
import { TPS } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

// les réglages de l'économie sont désactivés dans content.ts (voir ECONOMY) : on teste les valeurs mesurées
const SAVED = { ...ECONOMY, above: BRAIN.rot.above };
beforeEach(() => {
  resetWorld();
  ECONOMY.myceliumHalf = 6; ECONOMY.myceliumGuard = 6; BRAIN.rot.above = 3000;
});
afterEach(() => {
  ECONOMY.myceliumHalf = SAVED.myceliumHalf; ECONOMY.myceliumGuard = SAVED.myceliumGuard; BRAIN.rot.above = SAVED.above;
});

/** Organe actif posé à la main (relié, poussé), sans passer par placeOrgan. */
function put(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: ORGANS[type].hp, maxHp: ORGANS[type].hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o);
  return o;
}
function human(s: GameState, x: number, y: number): Human {
  const h: Human = { id: s.nextId++, type: 'soldat', x, y, hp: 35, maxHp: 35, cooldown: 0, retarget: 0, target: null };
  s.humans.set(h.id, h);
  return h;
}
/** Avance de n tics (organes et cerveau seulement). */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); tickBrain(s); }
}
/** Stade voulu, tentacule de (2,0) à (10,0) poussé. */
function base(stage = 2, bio = 5000): GameState {
  const s = makeState(bio);
  s.stock.fer = 1000; s.stock.or = 1000;
  s.evo.stage = stage;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}

describe('mycélium : rendement décroissant', () => {
  it('myceliumYield : 0.5 pour un, croissante et concave', () => {
    expect(myceliumYield(0)).toBe(0);
    expect(myceliumYield(1)).toBeCloseTo(0.5, 10);
    // le 7e rend 0.25, le 13e 0.17
    expect(myceliumYield(7) - myceliumYield(6)).toBeCloseTo(0.25, 10);
    expect(myceliumYield(13) - myceliumYield(12)).toBeCloseTo(0.5 / 3, 10);
    for (let n = 1; n < 40; n++) {
      const a = myceliumYield(n) - myceliumYield(n - 1), b = myceliumYield(n + 1) - myceliumYield(n);
      expect(b).toBeGreaterThan(0);
      expect(b).toBeLessThan(a);
    }
    // le joueur s'arrête quand le suivant rend moins de 0.15/s : 14 mycéliums, vers 4/s au total
    let n = 0;
    while (myceliumYield(n + 1) - myceliumYield(n) >= 0.15) n++;
    expect(n).toBe(14);
    expect(myceliumYield(n)).toBeLessThan(4.5);
    expect(myceliumYield(n)).toBeGreaterThan(3.5);
    // (la somme est harmonique : 26 mycéliums rendraient 5.2/s, contre 13 sans le rendement décroissant)
    expect(myceliumYield(26)).toBeLessThan(5.5);
  });

  it('12 mycéliums livrent en 60 s ce que dit la formule', () => {
    const s = makeState(1000);
    for (let i = 0; i < 12; i++) put(s, 'mycelium', 5 * i, 20);
    const bio = s.stock.biomasse;
    for (let i = 0; i < 60 * TPS; i++) { s.tick++; tickOrgans(s); }
    expect(Math.abs(s.stock.biomasse - bio - 60 * myceliumYield(12))).toBeLessThan(1);
    expect(s.brain.myc).toBeCloseTo(myceliumYield(12), 10);
  });

  it('un humain à moins de 6 tuiles suspend le rendement du mycélium', () => {
    const s = makeState(1000);
    put(s, 'mycelium', 0, 20);
    const h = human(s, 0.5 + 5, 20.5);
    const bio = s.stock.biomasse;
    for (let i = 0; i < 5 * TPS; i++) { s.tick++; tickOrgans(s); }
    expect(s.stock.biomasse).toBe(bio);
    expect(s.brain.myc).toBe(0);
    h.x = 0.5 + 8;
    expect(8).toBeGreaterThan(ECONOMY.myceliumGuard);
    for (let i = 0; i < 5 * TPS; i++) { s.tick++; tickOrgans(s); }
    expect(s.stock.biomasse).toBeCloseTo(bio + 5 * myceliumYield(1), 6);
  });
});

describe('pourrissement des réserves', () => {
  it('au-delà du seuil, 0.4 % de l\'excédent par seconde ; les poches relèvent le seuil', () => {
    const s = makeState(10000);
    s.tick = TPS; tickBrain(s);
    expect(s.stock.biomasse).toBeCloseTo(10000 - 28, 6);
    expect(s.brain.rot).toBeCloseTo(28, 6);

    const t = makeState(10000);
    put(t, 'poche', 3, 3); put(t, 'poche', 5, 3);
    expect(rotThreshold(t)).toBe(BRAIN.rot.above + 2 * BRAIN.rot.perPoche);
    expect(rotThreshold(t)).toBe(6000);
    t.tick = TPS; tickBrain(t);
    const lost = 10000 - t.stock.biomasse;
    expect(lost - (t.brain.upkeep ?? 0)).toBeCloseTo(16, 2);

    // une poche en pousse ou coupée ne compte pas
    const u = makeState(10000);
    put(u, 'poche', 3, 3).building = 10;
    put(u, 'poche', 5, 3).connected = false;
    expect(rotThreshold(u)).toBe(BRAIN.rot.above);
  });

  it('sous le seuil, rien ; jamais négatif', () => {
    const s = makeState(2500);
    s.tick = TPS; tickBrain(s);
    expect(s.stock.biomasse).toBe(2500);
    expect(s.brain.rot).toBe(0);
    const t = makeState(1e9);
    for (let i = 0; i < 2000 * TPS; i += TPS) { t.tick += TPS; tickBrain(t); }
    expect(t.stock.biomasse).toBeGreaterThan(BRAIN.rot.above);
  });

  it('le filet de secours rend BRAIN.forage.perSec sous BRAIN.forage.below', () => {
    const s = makeState(BRAIN.forage.below - 50);
    s.tick = TPS; tickBrain(s);
    expect(s.stock.biomasse).toBeCloseTo(BRAIN.forage.below - 50 + BRAIN.forage.perSec, 6);
  });
  it('filet de secours renforcé : un stock à sec remonte même sous le feu des épines', () => {
    const s = makeState(0);
    s.tick = TPS; tickBrain(s);
    // sous BRAIN.rescue.below, les deux filets se cumulent (moins l'entretien, ici nul)
    expect(s.stock.biomasse).toBeCloseTo(BRAIN.forage.perSec + BRAIN.rescue.perSec, 6);
    const riche = makeState(BRAIN.rescue.below + 10);
    riche.tick = TPS; tickBrain(riche);
    expect(riche.stock.biomasse).toBeCloseTo(BRAIN.rescue.below + 10 + BRAIN.forage.perSec, 6);
    // au rythme d'une seconde par tic de métabolisme, on repasse la réserve des nodules en moins d'une minute
    const t = makeState(0);
    for (let i = 1; i <= 12; i++) { t.tick = i * TPS; tickBrain(t); }
    expect(t.stock.biomasse).toBeGreaterThan(30);
  });
  it('désactivé par défaut : ni pourrissement ni rendement décroissant ni coupure', () => {
    ECONOMY.myceliumHalf = SAVED.myceliumHalf; ECONOMY.myceliumGuard = SAVED.myceliumGuard; BRAIN.rot.above = SAVED.above;
    const s = makeState(50000);
    s.tick = TPS; tickBrain(s);
    expect(s.stock.biomasse).toBe(50000);
    expect(myceliumYield(20)).toBeCloseTo(10, 10);
  });
});

describe('poche de réserve', () => {
  it('stade 2, figure en fin de ORGAN_ORDER', () => {
    // (la bombarde de sim-07 vient après elle)
    expect(ORGAN_ORDER.indexOf('poche')).toBe(ORGAN_ORDER.indexOf('vortex') + 1);
    expect(placeOrgan(base(1), 'poche', 8, 2).ok).toBe(false);
    const s = base(2);
    const bio = s.stock.biomasse, fer = s.stock.fer;
    expect(placeOrgan(s, 'poche', 8, 2).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio - 150);
    expect(s.stock.fer).toBe(fer - 20);
  });

  it('crevée par les humains : 150 de biomasse perdus ; retirée par le joueur : rien de perdu', () => {
    const s = base(2);
    placeOrgan(s, 'poche', 8, 2);
    const o = [...s.organs.values()].find((g) => g.type === 'poche') as Organ;
    const bio = s.stock.biomasse;
    damageOrgan(s, o.id, 9999);
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.stock.biomasse).toBe(bio - POCHE_SPILL);
    expect(s.events).toContainEqual({ type: 'pocheCrevee', x: 8, y: 2, perte: POCHE_SPILL });

    // stock presque vide : borné à 0
    const p = base(2);
    placeOrgan(p, 'poche', 8, 2);
    p.stock.biomasse = 40;
    damageOrgan(p, [...p.organs.values()][0].id, 9999);
    expect(p.stock.biomasse).toBe(0);

    const t = base(2);
    placeOrgan(t, 'poche', 8, 2);
    t.tick += ANNULATION.windowTicks; // passé le droit à l'erreur
    const before = t.stock.biomasse;
    expect(removeAt(t, 8, 2).ok).toBe(true);
    expect(t.stock.biomasse).toBe(before + 75); // remboursée à moitié, comme tout organe
    expect(t.events.some((e) => e.type === 'pocheCrevee')).toBe(false);
  });
});

describe('surrégime', () => {
  it('refuse sans stade, sans stock ou en récupération, avec une raison lisible', () => {
    expect(canOverdrive(makeState(5000))).toEqual({ ok: false, reason: 'Stade Racine requis.' });
    const s = makeState(OVERDRIVE.cost - 1);
    s.evo.stage = 2;
    expect(canOverdrive(s)).toEqual({ ok: false, reason: `Il faut ${OVERDRIVE.cost} de biomasse.` });
    s.stock.biomasse = 5000;
    expect(applyCommand(s, { type: 'surregime' }).ok).toBe(true);
    expect(s.stock.biomasse).toBe(5000 - OVERDRIVE.cost);
    expect(s.events).toContainEqual({ type: 'surregime', on: true });
    expect(overdriveOn(s)).toBe(true);
    expect(canOverdrive(s)).toEqual({ ok: false, reason: 'Le surrégime est déjà lancé.' });
    s.tick = s.brain.overdrive!.until;
    expect(overdriveOn(s)).toBe(false);
    expect(canOverdrive(s)).toEqual({ ok: false, reason: `Le cerveau récupère encore ${OVERDRIVE.recover / TPS} s.` });
    s.tick = s.brain.overdrive!.ready;
    expect(canOverdrive(s).ok).toBe(true);
  });

  it('double la vitesse de pousse', () => {
    const grown = (on: boolean): number => {
      const s = makeState(5000);
      s.evo.stage = 2;
      rebuildDerived(s);
      if (on) expect(overdrive(s).ok).toBe(true);
      expect(startGrowth(s, { x: 0, y: 0 }, { x: 58, y: 0 }).ok).toBe(true);
      for (let i = 0; i < 150; i++) { s.tick++; tickTentacles(s); }
      return s.segments.size;
    };
    const off = grown(false), on = grown(true);
    expect(off).toBeGreaterThanOrEqual(24);
    expect(on).toBeGreaterThanOrEqual(2 * off - 1);
    expect(on).toBeLessThanOrEqual(2 * off + 1);
  });

  it('régénère le cerveau trois fois plus vite, accélère les couveuses, et s\'arrête au bon tic', () => {
    const s = makeState(5000);
    s.evo.stage = 3;
    s.brain.hp = 1000;
    expect(overdrive(s).ok).toBe(true);
    s.events.length = 0;
    const until = s.brain.overdrive!.until;
    const c = put(s, 'couveuse', 4, 4);
    c.cooldown = 100;
    for (let i = 0; i < TPS; i++) { s.tick++; tickBrain(s); }
    expect(s.brain.hp).toBeCloseTo(1000 + BRAIN.regenPerSec * OVERDRIVE.regen, 5);
    s.tick++; tickOrgans(s);
    expect(c.cooldown).toBe(100 - OVERDRIVE.brood);
    while (s.tick < until - 1) { s.tick++; tickBrain(s); }
    expect(s.events).toEqual([]);
    s.tick++; tickBrain(s);
    expect(s.events).toEqual([{ type: 'surregime', on: false }]);
    s.tick++; tickBrain(s);
    expect(s.events.length).toBe(1);
  });

  it('survit à la sauvegarde en plein surrégime', () => {
    const s = base(2);
    expect(overdrive(s).ok).toBe(true);
    for (let i = 0; i < 10 * TPS; i++) { s.tick++; tickTentacles(s); tickOrgans(s); tickBrain(s); }
    const t = deserialize(serialize(s));
    expect(t.brain.overdrive).toEqual(s.brain.overdrive);
    expect(overdriveOn(t)).toBe(true);
    t.events.length = 0;
    while (t.tick < t.brain.overdrive!.until) { t.tick++; tickTentacles(t); tickOrgans(t); tickBrain(t); }
    expect(t.events).toContainEqual({ type: 'surregime', on: false });
    expect(overdriveOn(t)).toBe(false);
  });
});

describe('offrande', () => {
  it('répétable dès le stade 2, coût croissant, vie du cerveau donnée', () => {
    const s = makeState(100000);
    s.stock.or = 10000;
    expect(evolve(s, 'm_offrande').ok).toBe(false);
    s.evo.stage = 2;
    expect(evolutionCost(s, 'm_offrande')).toEqual({ biomasse: 700, or: 120 });
    const hp = s.brain.hp, max = s.brain.maxHp;
    expect(evolve(s, 'm_offrande').ok).toBe(true);
    expect(s.evo.levels.m_offrande).toBe(1);
    expect(s.evo.mods.brainHp).toBeCloseTo(1.04, 10);
    expect(s.evo.mods.lash).toBeCloseTo(1.04, 10);
    expect(s.brain.maxHp).toBeCloseTo(BRAIN.sizes[2].hp * 1.04, 6);
    expect(s.brain.hp - hp).toBeCloseTo(s.brain.maxHp - max, 6);
    expect(evolutionCost(s, 'm_offrande')).toEqual({ biomasse: 945, or: 162 });
    expect(evolve(s, 'm_offrande').ok).toBe(true);
    expect(s.brain.maxHp).toBeCloseTo(BRAIN.sizes[2].hp * 1.08, 6);
  });
});

describe('anciennes sauvegardes', () => {
  it('sans rot, myc ni overdrive : charge et tourne', () => {
    const s = base(2, 8000);
    put(s, 'mycelium', 6, 2);
    s.tick = TPS * 5;
    run(s, 2 * TPS);
    const raw = JSON.parse(serialize(s));
    delete raw.brain.rot; delete raw.brain.myc; delete raw.brain.overdrive;
    raw.version = 1;
    const t = deserialize(JSON.stringify(raw));
    expect(t.brain.overdrive).toBeUndefined();
    expect(overdriveOn(t)).toBe(false);
    expect(canOverdrive(t).ok).toBe(true);
    run(t, 3 * TPS);
    expect(t.brain.rot).toBeGreaterThan(0);
    expect(Number.isFinite(t.stock.biomasse)).toBe(true);
  });
});
