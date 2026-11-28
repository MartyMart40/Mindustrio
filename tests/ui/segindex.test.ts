/** Index des segments du rendu : la mise à jour partielle donne exactement la reconstruction complète. */
import { describe, expect, it } from 'vitest';
import { SegIndex } from '../../src/render/segindex';
import { decorStep } from '../../src/render/decor';
import { tkey } from '../../src/sim/types';
import type { GameState, Segment } from '../../src/sim/types';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

/** générateur pseudo-aléatoire reproductible */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function seg(x: number, y: number, parent: number, auto: boolean): Segment {
  const s: Segment = { x, y, parent, hp: 10, maxHp: 10, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  if (auto) s.auto = true;
  return s;
}

/** photographie comparable d'un index */
function snap(ix: SegIndex): unknown {
  const buckets: Record<string, number[]> = {};
  for (const [k, b] of ix.buckets) buckets[k] = [...b.keys].sort((a, c) => a - c);
  return {
    buckets,
    primary: [...ix.primary].sort((a, b) => a[0] - b[0]),
    sigs: [...ix.sigs].filter((e) => e[1] !== 0).sort((a, b) => a[0] - b[0]),
    cut: [...ix.cutKeys].sort((a, b) => a - b),
    auto: [...ix.auto].sort((a, b) => a - b),
  };
}

describe('index des segments par morceau', () => {
  it('pousses et rétractations au fil des images : identique à une reconstruction complète', () => {
    const r = rng(7);
    const segments = new Map<number, Segment>();
    const state = { segments, stats: { segmentsGrown: 0 }, growth: [] } as unknown as GameState;
    // un tronc qui traverse plusieurs morceaux
    let prev = -1;
    for (let x = 20; x < 90; x++) { const k = tkey(x, 30); segments.set(k, seg(x, 30, prev, false)); prev = k; state.stats.segmentsGrown++; }
    const ix = new SegIndex();
    ix.sync(state, 1, 0);
    let partial = 0;
    for (let frame = 1; frame < 400; frame++) {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const keys = [...segments.keys()];
        if (r() < 0.6) {
          // pousse : une feuille de plus, sur une case libre voisine d'un segment
          const pk = keys[Math.floor(r() * keys.length)];
          const p = segments.get(pk)!;
          const d = Math.floor(r() * 4), dx = [1, -1, 0, 0][d], dy = [0, 0, 1, -1][d];
          const k = tkey(p.x + dx, p.y + dy);
          if (!segments.has(k)) { segments.set(k, seg(p.x + dx, p.y + dy, pk, r() < 0.5)); state.stats.segmentsGrown++; }
        } else {
          // rétractation d'une feuille (aucun enfant)
          const k = keys[Math.floor(r() * keys.length)];
          const s = segments.get(k)!;
          let kids = false;
          for (const [, c] of segments) if (c.parent === k) { kids = true; break; }
          if (!kids && s.x !== 20) segments.delete(k);
        }
      }
      const before = ix.fullBuilds;
      ix.sync(state, 1, frame);
      if (ix.fullBuilds === before) partial++;
      const fresh = new SegIndex();
      fresh.sync(state, 1, 0);
      expect(snap(ix), 'image ' + frame).toEqual(snap(fresh));
    }
    // l'essentiel des images passe par la mise à jour partielle
    expect(partial).toBeGreaterThan(300);
  });

  it('une coupure (segment retiré qui avait des enfants) force une reconstruction complète', () => {
    const segments = new Map<number, Segment>();
    const state = { segments, stats: { segmentsGrown: 0 }, growth: [] } as unknown as GameState;
    let prev = -1;
    for (let x = 0; x < 10; x++) { const k = tkey(x, 0); segments.set(k, seg(x, 0, prev, false)); prev = k; }
    const ix = new SegIndex();
    ix.sync(state, 1, 0);
    const n = ix.fullBuilds;
    segments.delete(tkey(4, 0));
    for (let x = 5; x < 10; x++) segments.get(tkey(x, 0))!.connected = false;
    ix.sync(state, 1, 1);
    expect(ix.fullBuilds).toBe(n + 1);
    expect(ix.cutKeys.length).toBe(5);
  });

  it('une grosseur qui change sans toucher à la taille est signalée, puis prise en compte', () => {
    const segments = new Map<number, Segment>();
    const state = { segments, stats: { segmentsGrown: 0 }, growth: [] } as unknown as GameState;
    let prev = -1;
    for (let x = 0; x < 6; x++) { const k = tkey(x, 3); segments.set(k, seg(x, 3, prev, false)); prev = k; }
    const ix = new SegIndex();
    ix.sync(state, 1, 0);
    expect(ix.sync(state, 1, 1)).toBe(false);
    segments.get(tkey(2, 3))!.level = 2;
    const b = [...ix.buckets.values()][0];
    let seen = false;
    for (let i = 0; i < b.segs.length; i++) if (ix.changed(b, i)) seen = true;
    expect(seen).toBe(true);
    expect(ix.sync(state, 1, 2)).toBe(true);
    const fresh = new SegIndex();
    fresh.sync(state, 1, 0);
    expect(snap(ix)).toEqual(snap(fresh));
  });

  it('paliers du décor composé : la résolution de l’écran, rien au-delà de 32 pixels par tuile', () => {
    expect('paliers du décor composé').not.toMatch(NO_DASH);
    expect(decorStep(12)).toBe(12);
    expect(decorStep(28)).toBe(28);
    expect(decorStep(13)).toBe(16);
    expect(decorStep(60)).toBe(0);
  });

});
