// Déterminisme de bout en bout (revue) : l'interface qui consulte la simulation ne la change
// pas, et une partie sauvegardée puis rechargée se déroule comme la partie continue.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { planGrowth } from '../src/sim/tentacles';
import { swarmOptions } from '../src/sim/planet';
import { canPlaceOrgan } from '../src/sim/organs';
import { assaultRoute, marchSeconds, walkDistance } from '../src/sim/path';
import { previewWave } from '../src/sim/waves';
import { nodeAt, terrainAt } from '../src/sim/world';
import type { GameState, OrganId } from '../src/sim/types';

/** générateur local (mulberry32) pour des commandes reproductibles. */
function mk(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ORG: OrganId[] = ['epine', 'nodule', 'paroi', 'digesteur', 'mycelium', 'nid', 'aiguillon'];
/** un joueur au hasard : ses décisions ne dépendent que de l'état et de son propre tirage. */
function player(s: GameState, r: () => number): void {
  for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) if (s.stock[k] < 2000) s.stock[k] += 4;
  const segs = [...s.segments.values()].filter((g) => g.connected);
  const roll = r();
  if (roll < 0.3) {
    const a = r() * Math.PI * 2, d = 6 + r() * 30;
    const from = segs.length > 0 && r() < 0.8 ? segs[Math.floor(r() * segs.length)] : { x: 0, y: 0 };
    applyCommand(s, { type: 'pousser', from: { x: from.x, y: from.y }, to: { x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d) } });
  } else if (roll < 0.5 && segs.length > 0) {
    const g = segs[Math.floor(r() * segs.length)];
    applyCommand(s, { type: 'organe', organ: ORG[Math.floor(r() * ORG.length)], x: g.x + Math.floor(r() * 5) - 2, y: g.y + Math.floor(r() * 5) - 2 });
  } else if (roll < 0.53 && segs.length > 0) {
    const g = segs[Math.floor(r() * segs.length)];
    applyCommand(s, { type: 'retirer', x: g.x, y: g.y });
  } else if (roll < 0.545 && s.growth.length > 0) {
    applyCommand(s, { type: 'annulerPousse', id: s.growth[Math.floor(r() * s.growth.length)].id });
  } else if (roll < 0.58) {
    const ids = ['stade2', 'stade3', 'sucs_gastriques', 'pousse_rapide', 'carapace'];
    applyCommand(s, { type: 'evoluer', id: ids[Math.floor(r() * ids.length)] });
  }
}
/** ce que fait l'interface à chaque image : survols, aperçus, tracé annoncé. */
function hover(s: GameState, r: () => number): void {
  const x = Math.round((r() - 0.5) * 600), y = Math.round((r() - 0.5) * 600);
  planGrowth(s, { x: 0, y: 0 }, { x, y });
  terrainAt(s, x, y); nodeAt(s, -x, y);
  canPlaceOrgan(s, 'epine', x, -y);
  walkDistance(s, x, y);
  assaultRoute(s); marchSeconds(s, 1.5, false); previewWave(s);
}

function play(seed: number, n: number, opts: { hover?: boolean; reloadEvery?: number }): string {
  let s = createGame(seed);
  s.waves.timer = 1500;
  const r = mk(seed * 7 + 1), h = mk(seed * 31 + 3);
  for (let i = 0; i < n; i++) {
    if (opts.reloadEvery && i > 0 && i % opts.reloadEvery === 0) s = deserialize(serialize(s));
    if (i % 10 === 0) { s.brain.hp = s.brain.maxHp; player(s, r); }
    if (opts.hover && i % 7 === 0) hover(s, h);
    tick(s);
    s.events.length = 0;
  }
  return serialize(s);
}

describe('déterminisme de bout en bout', () => {
  it("(A2) les survols de l'interface vers des zones inexplorées ne changent rien à la partie", () => {
    expect(play(42, 20000, { hover: true })).toBe(play(42, 20000, {}));
  }, 120000);

  it('(A1, A3, A4) partie continue et partie sauvegardée puis rechargée sans cesse : même état', () => {
    for (const seed of [2, 5]) expect(play(seed, 8000, { reloadEvery: 101 })).toBe(play(seed, 8000, {}));
  }, 120000);
});

describe('essaimage (revue B1)', () => {
  it("après l'essaimage, la partie continue comme une partie rechargée : aucun cache de l'ancienne planète", () => {
    const s = createGame(8);
    const r = mk(3);
    for (let i = 0; i < 3000; i++) { if (i % 10 === 0) player(s, r); tick(s); s.events.length = 0; }
    expect(s.segments.size).toBeGreaterThan(10);
    s.conquered = true; s.stock.ichor = 100;
    expect(applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] }).ok).toBe(true);
    expect(s.planet).toBe(2);
    expect(s.segments.size).toBe(0);
    // tapis : celui du cerveau neuf seulement, identique à un rechargement
    const t = deserialize(serialize(s));
    expect([...s.tapis].sort()).toEqual([...t.tapis].sort());
    const r1 = mk(9), r2 = mk(9);
    for (let i = 0; i < 3000; i++) {
      if (i % 10 === 0) { player(s, r1); player(t, r2); }
      tick(s); tick(t); s.events.length = 0; t.events.length = 0;
    }
    expect(serialize(t)).toBe(serialize(s));
  }, 60000);
});
