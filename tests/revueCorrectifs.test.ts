// Petites corrections de revue : volcan et noctules endormies, Kraken et éclipse, assainissement (vessie, fusées, braises), acos du dessin d’éclipse.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => ({
  ...(await import('./_fauxMonde')),
  fumerollesDuMorceau: () => [{ x: 5, y: 0, periode: 100, decalage: 0 }],
}));

import { ERUPTION } from '../src/content/content';
import { geometrieEclipse } from '../src/render/eclipseDessin';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { assainirBraises } from '../src/sim/lanceFlammes';
import { deserialize, serialize } from '../src/sim/save';
import type { Creature, GameState, Human } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { tickVolcan } from '../src/sim/volcan';
import { makeState } from './_fauxMonde';

function volcan(): GameState {
  const s = makeState(1000);
  s.planet = 11;
  s.chunks.set('0,0', {} as never);
  return s;
}
function noctules(s: GameState, x: number, y: number): { dort: Creature; eveillee: Creature } {
  const dort = spawnCreature(s, 'noctule', x, y);
  const eveillee = spawnCreature(s, 'noctule', x, y);
  for (const c of [dort, eveillee]) { c.hp = c.maxHp = 1000; }
  dort.perche = true;
  return { dort, eveillee };
}

describe('volcan : la noctule endormie est à l’abri', () => {
  it('une fumerolle blesse la noctule éveillée, pas celle qui dort sous son perchoir', () => {
    const s = volcan();
    const { dort, eveillee } = noctules(s, 5.5, 0.5);
    s.tick = 100; // (tick + décalage) % période === 0 : la fumerolle jaillit
    tickVolcan(s);
    expect(eveillee.hp).toBeLessThan(1000);
    expect(dort.hp).toBe(1000);
  });
  it('une bombe de lave blesse la noctule éveillée, pas celle qui dort', () => {
    const s = volcan();
    const { dort, eveillee } = noctules(s, 20.5, 20.5);
    s.tick = 50;
    s.weather = { kind: 'eruption', until: 50 + 20 * TPS, bombes: [{ x: 20.5, y: 20.5, at: 50, near: false, done: false, ang: 0 }], bombesFin: 50 + 20 * TPS } as never;
    tickVolcan(s);
    expect((s.weather as unknown as { bombes: { done: boolean }[] }).bombes[0].done).toBe(true);
    expect(eveillee.hp).toBeLessThan(1000);
    expect(eveillee.hp).toBeGreaterThanOrEqual(1000 - ERUPTION.creature);
    expect(dort.hp).toBe(1000);
  });
});

describe('Kraken : l’éclipse vaut une nuit', () => {
  function scene(eclipse: boolean): Human[] {
    const s = makeState(1000);
    s.brain.x = -300;
    for (let x = -2; x <= 80; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
    if (eclipse) s.eclipse = { debut: 0, fin: 1e6, phase: 2 };
    spawnCreature(s, 'kraken', 12.5, 0.5);
    const hs: Human[] = [];
    for (let i = 0; i < 6; i++) {
      const h = spawnHuman(s, 'soldat', 7 + (i % 2), -3 + i);
      h.x = 7 + (i % 2); h.y = -3 + i; h.ttl = 1e9; h.retarget = 1e9; h.cooldown = 1e9;
      hs.push(h);
    }
    for (let i = 0; i < 8; i++) { s.tick++; tickCombat(s); }
    return hs;
  }
  it('en plein jour il saisit deux humains, pendant une éclipse quatre', () => {
    expect(scene(false).filter((h) => h.pris !== undefined)).toHaveLength(2);
    expect(scene(true).filter((h) => h.pris !== undefined)).toHaveLength(4);
  });
});

describe('sauvegarde : valeurs non finies', () => {
  function partie(): GameState {
    const s = makeState(1000);
    s.planet = 3;
    s.organs.set(900, { id: 900, type: 'vessie', x: 3, y: 3, hp: 10, maxHp: 10, connected: true, cooldown: 0, building: 0,
      vessie: { x: 3.5, y: 3.5, hp: 50, z: 1, cd: 10, tg: [], dt: 0, ax: 3.5, ay: 3.5, max: 0 } } as never);
    s.organs.set(901, { id: 901, type: 'vessie', x: 8, y: 3, hp: 10, maxHp: 10, connected: true, cooldown: 0, building: 0,
      vessie: { x: 8.5, y: 3.5, hp: 50, z: 1, cd: 10, tg: [1, 2], dt: 0, ax: 8.5, ay: 3.5, max: 0 } } as never);
    return s;
  }
  it('une vessie aux valeurs NaN ou infinies est écartée, une vessie saine reste', () => {
    const s = partie();
    expect(deserialize(serialize(s)).organs.get(900)?.vessie).toBeDefined();
    const v = s.organs.get(901)?.vessie;
    if (v === undefined) throw new Error('vessie absente');
    v.hp = NaN; v.tg = [1, Infinity]; // la sérialisation JSON les rend null
    const r = deserialize(serialize(s));
    expect(r.organs.get(900)?.vessie).toBeDefined();
    expect(r.organs.get(901)?.vessie).toBeUndefined();
  });
  it('les fusées et les braises non finies sont écartées', () => {
    const s = partie();
    s.fusees = [{ x0: 0, y0: 0, x: 3, y: 0, t: 5 }, { x0: 0, y0: 0, x: Infinity, y: 0, t: 5 }, { x0: 0, y0: 0, x: 3, y: 0, t: NaN }];
    s.braises = [{ x: 1, y: 1, r: 1, ttl: 5, max: 10 }, { x: NaN, y: 1, r: 1, ttl: 5, max: 10 }, { x: 1, y: 1, r: Infinity, ttl: 5, max: 10 }];
    assainirBraises(s);
    expect(s.braises).toHaveLength(1);
    const r = deserialize(serialize(s));
    expect(r.fusees).toHaveLength(1);
    expect(r.braises).toHaveLength(1);
  });
});

describe('éclipse, dessin : pas de NaN', () => {
  it('la géométrie reste finie sur toute la course de la lune et toutes les tailles', () => {
    for (const [w, h] of [[800, 600], [1920, 1080], [320, 240], [100, 100], [3000, 500]]) {
      for (let c = 0; c <= 1.0000001; c += 0.0005) {
        expect(Number.isFinite(geometrieEclipse(w, h, c).cache)).toBe(true);
      }
    }
  });
});
