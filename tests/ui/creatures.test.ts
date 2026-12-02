/** Dessin des créatures : cracheuse et veilleur ont leur propre silhouette et leur propre couleur. */
import { describe, expect, it } from 'vitest';
import { CREATURES } from '../../src/content/content';
import { drawCreature } from '../../src/render/shapes';
import type { CreatureId } from '../../src/sim/types';

/** Contexte 2D enregistreur : garde la suite des appels et des couleurs de remplissage. */
function recorder(): { g: never; log: string[] } {
  const log: string[] = [];
  const g = new Proxy({}, {
    get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
    set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
  });
  return { g: g as never, log };
}
const trace = (id: CreatureId): string[] => {
  const r = recorder();
  drawCreature(r.g, id, 10, 10, 1, 0.3, 1.5, CREATURES[id].color);
  return r.log;
};

describe('silhouettes des créatures', () => {
  it('chaque type se dessine sans erreur', () => {
    for (const id of Object.keys(CREATURES) as CreatureId[]) expect(trace(id).length).toBeGreaterThan(10);
  });
  it('cracheuse et veilleur ne se dessinent pas comme un rampant', () => {
    const r = trace('rampant').join('|');
    expect(trace('cracheuse').join('|')).not.toBe(r);
    expect(trace('veilleur').join('|')).not.toBe(r);
    expect(trace('cracheuse').join('|')).not.toBe(trace('veilleur').join('|'));
    // le rampant garde son corps en ellipse, les deux nouveaux n'en ont pas
    expect(trace('rampant').some((l) => l.startsWith('ellipse'))).toBe(true);
    expect(trace('cracheuse').some((l) => l.startsWith('ellipse'))).toBe(false);
    expect(trace('veilleur').some((l) => l.startsWith('ellipse'))).toBe(false);
  });
  it('les couleurs des trois petites créatures sont distinctes', () => {
    const cols = (['rampant', 'cracheuse', 'veilleur'] as CreatureId[]).map((id) => CREATURES[id].color);
    expect(new Set(cols).size).toBe(3);
  });
});
