// riposte humaine : le filet, la révélation et les nouveaux types traversent une sauvegarde (monde réel, sans simulacre).
import { describe, expect, it } from 'vitest';

import { BASE_MODS, WAVES } from '../src/content/content';
import { spawnCreature, spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { emptyStock } from '../src/sim/stock';
import type { GameState } from '../src/sim/types';
import { previewWave } from '../src/sim/waves';

function makeState(seed = 1): GameState {
  return {
    version: 1, seed, tick: 0, rng: seed | 0, nextId: 1,
    planet: 1, difficulty: 'normal', genes: [], scars: [], reprisal: 0, conquered: false,
    career: { planets: 0, waves: 0, humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0, ticks: 0 },
    chunks: new Map(),
    brain: { x: 0, y: 0, hp: 1500, maxHp: 1500, digest: 0 },
    stock: emptyStock(),
    segments: new Map(), growth: [], tapis: new Set(), dirty: false,
    organs: new Map(), organAt: new Map(),
    animals: new Map(), creatures: new Map(), humans: new Map(), outposts: new Map(),
    waves: { number: 12, phase: 'calme', timer: WAVES.firstDelay, dir: 0, alerte: 0, queue: [], spawnTimer: 0, mechaDone: false },
    evo: { stage: 4, done: [], levels: {}, mods: { ...BASE_MODS }, crossWater: false, crossRock: false },
    stats: { absorbed: emptyStock(), produced: emptyStock(), humansKilled: 0, outpostsDestroyed: 0, animalsEaten: 0, segmentsGrown: 0 },
    events: [], fx: [], gameOver: false,
  };
}

describe('sauvegarde de la riposte', () => {
  it('le filet, la révélation et les nouveaux types survivent à une sauvegarde', () => {
    const s = makeState();
    const l = spawnCreature(s, 'libellule', 10, 0);
    l.net = 25;
    const f = spawnCreature(s, 'fouisseuse', 12, 0);
    f.burrow = true; f.revealed = 5;
    spawnHuman(s, 'lancefilets', 6, 0);
    spawnHuman(s, 'renifleur', 7, 1);
    const t = deserialize(serialize(s));
    expect(t.creatures.get(l.id)?.net).toBe(25);
    expect(t.creatures.get(f.id)?.revealed).toBe(5);
    expect([...t.humans.values()].map((h) => h.type).sort()).toEqual(['lancefilets', 'renifleur']);
    // l'aperçu de l'assaut (qui lit les volants et les fouisseuses) est le même avant et après
    s.waves.drawnFor = 12; s.waves.mixSeed = 7; s.waves.doctrine = 'standard';
    t.waves.drawnFor = 12; t.waves.mixSeed = 7; t.waves.doctrine = 'standard';
    const { etaSeconds: _a, ...pt } = previewWave(t), { etaSeconds: _b, ...ps } = previewWave(s);
    expect(pt).toEqual(ps);
    expect(pt.renifleur).toBeGreaterThan(0);
  });
});
