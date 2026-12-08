// Fusée éclairante : contre-mesure humaine aux noctules (tir du lance-filets la nuit dès la planète 2 quand un volant approche, montée puis
// éclat de 8 s qui éblouit les noctules et éclaire les humains, recharge, plafond de fusées en l'air, sauvegarde, planète 1 intacte).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { FUSEE as F, HUMANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { eclaireParFusee, hauteurFusee, positionFusee, tickFusees, VIE_FUSEE } from '../src/sim/fusee';
import { lumieres, lumiereSur } from '../src/sim/noctule';
import { deserialize, serialize } from '../src/sim/save';
import type { Creature, GameState, Human } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { SONS_FREQUENTS, ECHELLE_SFX } from '../src/ui/mixage';
import { makeState } from './_fauxMonde';

const NUIT = 7200;
const JOUR = 0;

function etat(tick: number, planete = 2): GameState {
  const s = makeState(100000);
  s.tick = tick;
  s.planet = planete;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function tireur(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'lancefilets', x, y);
  h.hp = h.maxHp = 1e6; h.ttl = 1e9;
  return h;
}
function noctule(s: GameState, x: number, y: number): Creature {
  const c = spawnCreature(s, 'noctule', x, y);
  c.hp = c.maxHp = 1e6;
  return c;
}

describe('contenu', () => {
  it('le soldat et le lance-filets portent les fusées, planète 2 au plus tôt, recharge longue et plafond bas', () => {
    expect(HUMANS.lancefilets.fusee).toBe(true);
    expect(HUMANS.soldat.fusee).toBe(true);
    expect(Object.values(HUMANS).filter((d) => d.fusee === true).length).toBe(2);
    expect(F.planete).toBe(2);
    expect(F.eclat).toBe(8 * TPS);
    expect(F.rayon).toBeGreaterThanOrEqual(5);
    expect(F.recharge).toBeGreaterThan(F.montee + F.eclat);
    expect(F.max).toBeGreaterThan(0);
    expect(F.max).toBeLessThanOrEqual(4);
  });
  it('sons rangés parmi les bruitages fréquents, jamais amplifiés', () => {
    for (const n of ['fuseeSiffle', 'fuseePop']) {
      expect(SONS_FREQUENTS).toContain(n);
      expect(ECHELLE_SFX[n]).toBeGreaterThan(0);
      expect(ECHELLE_SFX[n]).toBeLessThanOrEqual(1);
    }
  });
});

describe('tir', () => {
  it('la nuit, dès la planète 2, un volant qui approche déclenche une fusée vers lui', () => {
    const s = etat(NUIT);
    const h = tireur(s, 10, 0);
    noctule(s, 17, 0);
    run(s, 1);
    expect(s.fusees).toHaveLength(1);
    const f = s.fusees![0];
    expect(f.x0).toBeCloseTo(10, 0);
    expect(f.x).toBeGreaterThan(10);
    expect(f.x).toBeLessThan(17);
    expect(h.fus).toBeGreaterThan(s.tick);
    expect(s.events.some((e) => e.type === 'fuseeTir')).toBe(true);
  });
  it('pas de tir de jour, ni sur la planète 1 (nuit comme jour), ni sans volant à portée', () => {
    const jour = etat(JOUR); tireur(jour, 10, 0); noctule(jour, 15, 0); run(jour, 60);
    expect(jour.fusees).toBeUndefined();
    for (const t of [JOUR, NUIT]) {
      const p1 = etat(t, 1); tireur(p1, 10, 0); noctule(p1, 15, 0); run(p1, 60);
      expect(p1.fusees).toBeUndefined();
      expect([...p1.humans.values()].every((h) => h.fus === undefined)).toBe(true);
    }
    const loin = etat(NUIT); tireur(loin, 10, 0); noctule(loin, 10 + F.detect + 3, 0); tickFusees(loin, [...loin.humans.values()], () => true);
    expect(loin.fusees).toBeUndefined();
    const sol = etat(NUIT); tireur(sol, 10, 0); spawnCreature(sol, 'cracheuse', 14, 0); run(sol, 60);
    expect(sol.fusees).toBeUndefined();
  });
  it('un soldat tire aussi sa fusée, la nuit, quand une noctule approche', () => {
    const s = etat(NUIT);
    const h = spawnHuman(s, 'soldat', 10, 0); h.hp = h.maxHp = 1e6; h.ttl = 1e9;
    noctule(s, 15, 0);
    tickFusees(s, [h], () => true);
    expect(s.fusees).toHaveLength(1);
    const jour = etat(NUIT);
    const hj = spawnHuman(jour, 'soldat', 10, 0); hj.hp = hj.maxHp = 1e6; hj.ttl = 1e9;
    noctule(jour, 15, 0);
    tickFusees(jour, [hj], () => false);
    expect(jour.fusees).toBeUndefined();
  });
  it('une noctule endormie ne déclenche rien', () => {
    const s = etat(NUIT);
    tireur(s, 10, 0);
    const c = noctule(s, 14, 0); c.perche = true;
    tickFusees(s, [...s.humans.values()], () => true);
    expect(s.fusees).toBeUndefined();
  });
  it('un humain d\'un autre type ne tire pas', () => {
    const s = etat(NUIT);
    const h = spawnHuman(s, 'incinerateur', 10, 0); h.hp = h.maxHp = 1e6; h.ttl = 1e9;
    noctule(s, 14, 0);
    tickFusees(s, [h], () => true);
    expect(s.fusees).toBeUndefined();
  });
});

describe('durée et lumière', () => {
  it('monte puis éclate (pop), éclaire ~8 s, redescend lentement, puis s\'éteint', () => {
    const s = etat(NUIT);
    tireur(s, 10, 0);
    const c = noctule(s, 16, 0);
    run(s, 1);
    const f = s.fusees![0];
    expect(lumieres(s, [...s.humans.values()]).length).toBe(0); // en montée : pas encore de lumière
    const h0 = hauteurFusee(f);
    run(s, F.montee - 2);
    expect(hauteurFusee(f)).toBeGreaterThan(h0);
    expect(lumieres(s, []).length).toBe(0);
    run(s, 2);
    expect(s.events.some((e) => e.type === 'fuseePop')).toBe(true);
    const haut = hauteurFusee(f);
    const lum = lumieres(s, []);
    expect(lum).toHaveLength(1);
    expect(lum[0].r).toBe(F.rayon);
    expect(lum[0].x).toBeCloseTo(f.x, 6);
    run(s, F.eclat / 2);
    expect(hauteurFusee(f)).toBeLessThan(haut);
    expect(hauteurFusee(f)).toBeGreaterThan(haut * 0.5); // descente lente
    expect(lumieres(s, [])).toHaveLength(1);
    // l'éclat dure bien 8 s, pas une de plus
    run(s, F.eclat / 2 - 1);
    expect(lumieres(s, [])).toHaveLength(1);
    run(s, 1);
    expect(s.fusees).toBeUndefined();
    expect(lumieres(s, [])).toHaveLength(0);
    expect(c.hp).toBeGreaterThan(0);
    expect(VIE_FUSEE).toBe(F.montee + F.eclat);
  });
  it('la position suit la montée du tireur vers le point d\'éclat', () => {
    const f = { x0: 0, y0: 0, x: 4, y: 2, t: 0 };
    expect(positionFusee(f)).toEqual({ x: 0, y: 0 });
    f.t = F.montee / 2;
    expect(positionFusee(f).x).toBeCloseTo(2, 6);
    f.t = F.montee + 5;
    expect(positionFusee(f)).toEqual({ x: 4, y: 2 });
  });
  it('une noctule dans la lumière est éblouie et fuit ; les humains éclairés ne sont plus hors lumière', () => {
    const s = etat(NUIT);
    s.fusees = [{ x0: 10, y0: 0, x: 20, y: 0, t: F.montee + 10 }];
    const c = noctule(s, 21, 0);
    const h = spawnHuman(s, 'soldat', 19, 1); h.hp = h.maxHp = 1e6; h.ttl = 1e9;
    expect(eclaireParFusee(s, h.x, h.y)).toBe(true);
    expect(lumiereSur(lumieres(s, [h]), h.x, h.y)).not.toBeNull();
    const d0 = Math.hypot(c.x - 20, c.y);
    run(s, 10);
    expect(c.ebl).toBeGreaterThan(s.tick);
    expect(Math.hypot(c.x - 20, c.y)).toBeGreaterThan(d0);
    expect(c.target).toBe(0);
    // hors de la zone, personne n'est éclairé
    expect(eclaireParFusee(s, 20 + F.rayon + 1, 0)).toBe(false);
    expect(lumiereSur(lumieres(s, [h]), 20 + F.rayon + 1, 0)).toBeNull();
  });
  it('de jour, une fusée restante n\'éclaire plus rien', () => {
    const s = etat(JOUR);
    s.fusees = [{ x0: 10, y0: 0, x: 20, y: 0, t: F.montee + 10 }];
    expect(lumieres(s, [])).toHaveLength(0);
  });
});

describe('recharge et plafond', () => {
  it('un tireur ne retire qu\'après sa recharge, et pas sous une fusée qui l\'éclaire déjà', () => {
    const s = etat(NUIT);
    const h = tireur(s, 10, 0);
    noctule(s, 16, 0);
    run(s, 1);
    expect(s.fusees).toHaveLength(1);
    run(s, VIE_FUSEE + 5); // la fusée est éteinte, le tireur recharge encore
    expect(s.fusees).toBeUndefined();
    expect(s.tick).toBeLessThan(h.fus!);
    run(s, h.fus! - s.tick - 1);
    expect(s.fusees).toBeUndefined();
    run(s, 2);
    expect(s.fusees).toHaveLength(1);
  });
  it('au plus FUSEE.max fusées en l\'air, tous tireurs confondus', () => {
    const s = etat(NUIT);
    for (let i = 0; i < 8; i++) tireur(s, 5 + i * 14, i % 2 === 0 ? -10 : 10);
    for (let i = 0; i < 8; i++) noctule(s, 5 + i * 14 + 6, i % 2 === 0 ? -10 : 10);
    for (let i = 0; i < 40; i++) { s.tick++; tickFusees(s, [...s.humans.values()], () => true); expect(s.fusees?.length ?? 0).toBeLessThanOrEqual(F.max); }
    expect(s.fusees).toHaveLength(F.max);
  });
});

describe('déterminisme et sauvegarde', () => {
  const partie = (): GameState => {
    const s = etat(NUIT);
    tireur(s, 10, 0); tireur(s, 14, 3);
    noctule(s, 17, 1); noctule(s, 18, -2);
    run(s, 70);
    return s;
  };
  it('deux parties identiques donnent les mêmes fusées', () => {
    const a = partie(), b = partie();
    expect(a.fusees).toBeDefined();
    expect(JSON.stringify(a.fusees)).toBe(JSON.stringify(b.fusees));
  });
  it('survit à une sauvegarde et la partie continue de la même façon', () => {
    const a = partie();
    const b = deserialize(serialize(a));
    expect(b.fusees).toEqual(a.fusees);
    expect([...b.humans.values()].map((h) => h.fus)).toEqual([...a.humans.values()].map((h) => h.fus));
  });
  it('une sauvegarde abîmée est nettoyée : fusées non finies ou périmées écartées, plafond rétabli, recharge abîmée oubliée', () => {
    const a = partie();
    const h = [...a.humans.values()][0];
    a.fusees = [
      { x0: 0, y0: 0, x: 3, y: 0, t: 5 }, { x0: 0, y0: 0, x: NaN, y: 0, t: 5 }, { x0: 0, y0: 0, x: 3, y: 0, t: VIE_FUSEE + 9 },
      { x0: 0, y0: 0, x: 3, y: 0, t: -4 }, { x0: 1, y0: 1, x: 4, y: 1, t: 9 }, { x0: 1, y0: 1, x: 5, y: 1, t: 9 }, { x0: 1, y0: 1, x: 6, y: 1, t: 9 }, { x0: 1, y0: 1, x: 7, y: 1, t: 9 },
    ];
    h.fus = Infinity;
    const b = deserialize(serialize(a));
    expect(b.fusees!.length).toBeLessThanOrEqual(F.max);
    expect(b.fusees!.every((f) => Number.isFinite(f.x) && f.t >= 0 && f.t < VIE_FUSEE)).toBe(true);
    expect(b.humans.get(h.id)!.fus).toBeUndefined();
    a.fusees = [{ x0: 0, y0: 0, x: NaN, y: 0, t: 1 }];
    expect(deserialize(serialize(a)).fusees).toBeUndefined();
    // une ancienne sauvegarde (sans fusées) se charge sans en inventer
    const c = partie(); delete c.fusees;
    expect(deserialize(serialize(c)).fusees).toBeUndefined();
  });
  it('sur la planète 1, une fusée égarée dans une sauvegarde est écartée', () => {
    const s = etat(NUIT, 1);
    s.fusees = [{ x0: 0, y0: 0, x: 3, y: 0, t: 5 }];
    expect(deserialize(serialize(s)).fusees).toBeUndefined();
  });
});
