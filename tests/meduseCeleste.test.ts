// Méduse céleste : soutien volant de l'Aérodrome (soin des organes et des créatures, paralysie des humains frôlés, plafond, déterminisme, rendu).
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, MEDUSE_CEL as M, ORGANS } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { phaseSoin } from '../src/sim/meduseCeleste';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Human, Organ } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { drawCreature, rayonCreature } from '../src/render/shapes';
import { paletteCouleurs } from '../src/render/couleurs';
import { fixerStyle } from '../src/render/style';
import { makeState } from './_fauxMonde';

function combatEtat(): GameState {
  const s = makeState(1000);
  for (let x = -2; x <= 60; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function organe(s: GameState, x: number, y: number, hp: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'couveuse', x, y, hp, maxHp: 400, connected: true, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o);
  return o;
}
function humainFixe(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'soldat', x, y);
  h.hp = h.maxHp = 1e7; h.ttl = 1e9;
  return h;
}
/** une méduse posée, qui reste sur place (son point de dérive est sa propre position) */
function meduse(s: GameState, x: number, y: number): Creature {
  const c = spawnCreature(s, 'meduseceleste', x, y);
  c.cel = { x, y, soin: 1, para: 1 };
  return c;
}

describe('contenu', () => {
  it('une créature de soutien volante, sans attaque, plafonnée à trois, couvée par l\'Aérodrome', () => {
    const d = CREATURES.meduseceleste;
    expect(d.flying).toBe(true);
    expect(d.damage).toBe(0);
    expect(d.celeste).toBe(true);
    expect(d.cap).toBe(3);
    expect(ORGANS.aerodrome.spawns).toContain('meduseceleste');
    expect(ORGANS.aerodrome.stage).toBeGreaterThanOrEqual(3);
    expect(d.cost!.biomasse).toBeGreaterThanOrEqual(300);
  });
});

describe('soin', () => {
  it('une impulsion soigne les organes et les créatures proches, pas les lointains, pas elle-même', () => {
    const s = combatEtat();
    const c = meduse(s, 10, 0);
    c.hp = 100;
    const proche = organe(s, 12, 0, 100), loin = organe(s, 30, 0, 100);
    const amie = spawnCreature(s, 'rampant', 9, 1); amie.hp = 10;
    const lointaine = spawnCreature(s, 'rampant', 40, 1); lointaine.hp = 10;
    run(s, 1);
    expect(proche.hp).toBe(100 + M.soinOrgane);
    expect(amie.hp).toBe(10 + M.soinCreature);
    expect(loin.hp).toBe(100);
    expect(lointaine.hp).toBe(10);
    expect(c.hp).toBe(100);
  });
  it('le soin ne dépasse jamais la vie maximale et revient à intervalle régulier', () => {
    const s = combatEtat();
    meduse(s, 10, 0);
    const o = organe(s, 11, 0, 395);
    run(s, 1);
    expect(o.hp).toBe(400);
    o.hp = 300;
    run(s, M.soinTous - 1);
    expect(o.hp).toBe(300);
    run(s, 1);
    expect(o.hp).toBe(300 + M.soinOrgane);
  });
  it('elle dérive vers l\'organe le plus abîmé à portée', () => {
    const s = combatEtat();
    const c = spawnCreature(s, 'meduseceleste', 10, 0);
    organe(s, 10, 10, 40);
    s.tick = 1000 - (c.id % M.revue); // un tic de revue
    run(s, 1);
    const x0 = c.x, y0 = c.y;
    run(s, 60);
    expect(Math.hypot(c.x - 10.5, c.y - 10.5)).toBeLessThan(Math.hypot(x0 - 10.5, y0 - 10.5));
    expect(c.y).toBeGreaterThan(y0);
  });
  it('elle ne guérit pas un organe en chantier', () => {
    const s = combatEtat();
    meduse(s, 10, 0);
    const o = organe(s, 11, 0, 100); o.building = 5;
    run(s, 1);
    expect(o.hp).toBe(100);
  });
});

describe('paralysie', () => {
  it('les humains à pied frôlés sont immobilisés, les autres non', () => {
    const s = combatEtat();
    meduse(s, 10, 0);
    const pres = humainFixe(s, 10.8, 0), loin = humainFixe(s, 25, 0);
    const drone = spawnHuman(s, 'drone', 10.5, 0.5); drone.ttl = 1e9;
    run(s, 1);
    expect(pres.pris).toBe(s.tick + M.paraTics);
    expect(loin.pris).toBeUndefined();
    expect(drone.pris).toBeUndefined();
  });
  it('l\'humain paralysé ne tire plus ni ne bouge, puis repart', () => {
    const s = combatEtat();
    meduse(s, 10, 0);
    const h = humainFixe(s, 10.8, 0);
    const t = spawnCreature(s, 'broyeur', 14, 0); t.hp = t.maxHp = 1e7;
    run(s, 1);
    const x = h.x, cd = h.cooldown;
    run(s, M.paraTics - 3);
    expect(h.x).toBe(x);
    expect(h.cooldown).toBe(cd);
    expect(h.pris).toBeDefined();
    run(s, 6);
    expect(h.pris).toBeUndefined();
  });
  it('la paralysie est brève et espacée : jamais permanente', () => {
    expect(M.paraTics).toBeLessThan(M.paraTous);
    expect(M.paraTics / 30).toBeLessThan(3);
  });
  it('les boss ne sont pas paralysés', () => {
    const s = combatEtat();
    meduse(s, 10, 0);
    const b = spawnHuman(s, 'mecha', 10.5, 0); b.ttl = 1e9;
    run(s, 1);
    expect(b.pris).toBeUndefined();
  });
});

describe('limite de nombre', () => {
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
  it('l\'Aérodrome en couve au plus trois, à leur prix', () => {
    const s = monde();
    expect(placeOrgan(s, 'aerodrome', 5, 2).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(5, 2)) as number) as Organ;
    o.building = 0;
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'meduseceleste' }).ok).toBe(true);
    const bio = s.stock.biomasse;
    for (let i = 0; i < 8; i++) { o.cooldown = 0; s.tick++; tickOrgans(s); }
    const n = [...s.creatures.values()].filter((c) => c.type === 'meduseceleste');
    expect(n).toHaveLength(CREATURES.meduseceleste.cap!);
    expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.meduseceleste.cost!.biomasse as number * 3, 6);
    expect(n.every((c) => c.home === o.id)).toBe(true);
  });
});

describe('déterminisme et sauvegarde', () => {
  function partie(): string {
    const s = combatEtat();
    for (let i = 0; i < 3; i++) spawnCreature(s, 'meduseceleste', 8 + i * 3, i);
    organe(s, 15, 4, 50);
    for (let i = 0; i < 4; i++) humainFixe(s, 9 + i * 1.5, 0.5 * i);
    run(s, 900);
    return JSON.stringify([...s.creatures.values()].map((c) => [c.x, c.y, c.cel])) + '|' + JSON.stringify([...s.humans.values()].map((h) => [h.x, h.y, h.pris])) + '|' + [...s.organs.values()].map((o) => o.hp).join(',');
  }
  it('deux parties identiques donnent exactement le même résultat', () => {
    expect(partie()).toBe(partie());
  });
  it('l\'état de la méduse survit à la sauvegarde ; un état abîmé est oublié', () => {
    const s = combatEtat();
    const c = meduse(s, 10, 0);
    run(s, 40);
    const copie = deserialize(serialize(s));
    const d = [...copie.creatures.values()].find((x) => x.type === 'meduseceleste') as Creature;
    expect(d.cel).toEqual(c.cel);
    c.cel = { x: NaN, y: 1, soin: 1, para: 1 };
    const e = deserialize(serialize(s));
    expect([...e.creatures.values()].find((x) => x.type === 'meduseceleste')?.cel).toBeUndefined();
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
  const dessin = (t: number, etat?: Parameters<typeof drawCreature>[8]): string => {
    const r = recorder(); drawCreature(r.g, 'meduseceleste', 10, 10, 32, 0.3, t, CREATURES.meduseceleste.color, etat); return r.log.join('|');
  };
  afterEach(() => { fixerStyle('classique'); vi.restoreAllMocks(); });
  it('l\'ombrelle pulse et les filaments ondulent ; Effets réduits : image fixe', () => {
    expect(dessin(0.3)).not.toBe(dessin(0.9));
    expect(dessin(0)).toBe(dessin(0));
    expect(dessin(0.3).length).toBeGreaterThan(1500);
    expect(rayonCreature('meduseceleste')).toBeGreaterThan(0.4);
  });
  it('aucun anneau de soin en Effets réduits, un anneau qui s\'élargit sinon', () => {
    const fixe = dessin(0, { celeste: { soin: 0.2, fil: false } });
    expect(fixe).toBe(dessin(0));
    expect(dessin(0.3, { celeste: { soin: 0.2, fil: false } })).not.toBe(dessin(0.3, { celeste: { soin: 0.8, fil: false } }));
    expect(dessin(0.3, { celeste: { soin: 1, fil: true } })).not.toBe(dessin(0.3, { celeste: { soin: 1, fil: false } }));
  });
  it('chaque style a son dessin', () => {
    const a = dessin(0.3);
    fixerStyle('neon'); const n = dessin(0.3);
    fixerStyle('encre'); const e = dessin(0.3);
    expect(new Set([a, n, e]).size).toBe(3);
    expect(e).not.toContain('lighter');
    expect(n).toContain('lighter');
  });
  it('les modes de couleurs ont une teinte, la phase de soin se lit sur la créature', () => {
    expect(paletteCouleurs('daltonisme').amis.meduseceleste).toBeDefined();
    const s = combatEtat();
    const c = meduse(s, 10, 0);
    expect(phaseSoin(c)).toBeGreaterThanOrEqual(0);
    expect(phaseSoin(spawnCreature(s, 'meduseceleste', 1, 1))).toBe(1);
  });
});
