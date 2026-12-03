import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { POINTER_STALE_MS, stalePointerIds } from '../../src/ui/pointeurs';

const app = readFileSync(new URL('../../src/ui/app.ts', import.meta.url), 'utf8');

describe('pointeurs fantômes (toucher sans pointerup)', () => {
  it('un pointeur sans mouvement depuis plus de quelques secondes est purgé, pas les récents', () => {
    const m = new Map<number, { t: number }>([[1, { t: 0 }], [2, { t: 9000 }]]);
    expect(stalePointerIds(m, 10000)).toEqual([1]);
    expect(stalePointerIds(m, 9000 + POINTER_STALE_MS)).toEqual([1]);
    expect(stalePointerIds(new Map(), 1e6)).toEqual([]);
  });
  it('simulation : un fantôme puis un toucher normal, une fois le fantôme purgé il n\'y a plus de pincement', () => {
    const pointers = new Map<number, { t: number }>([[7, { t: 1000 }]]); // pointerdown sans pointerup
    const now = 1000 + POINTER_STALE_MS + 1;
    for (const id of stalePointerIds(pointers, now)) pointers.delete(id);
    pointers.set(8, { t: now });
    expect(pointers.size).toBe(1); // un seul doigt : un toucher normal, pas un pincement
  });
  it('app.ts nettoie sur pointercancel, lostpointercapture, blur, visibilitychange, touchcancel et purge au pointerdown', () => {
    expect(app).toMatch(/addEventListener\('pointercancel'/);
    expect(app).toMatch(/addEventListener\('lostpointercapture'/);
    expect(app).toMatch(/addEventListener\('touchcancel', \(\) => dropGestures\(\)\)/);
    expect(app).toMatch(/window\.addEventListener\('blur', \(\) => dropGestures\(\)\)/);
    expect(app).toMatch(/if \(document\.hidden\) \{\s*dropGestures\(\);/);
    expect(app).toMatch(/stalePointerIds\(pointers, nowPd\)/);
  });
  it('Entrée ne confirme pas une proposition cachée sous un panneau ouvert', () => {
    expect(app).toMatch(/k === 'Enter' && hud\.open === 'aucun' && \(proposal \|\| ghost \|\| removal \|\| geste(?: \|\| colle)?\)/);
  });
  it('setGame remet la caméra douce à zéro', () => {
    const i = app.indexOf('function setGame(');
    expect(app.slice(i, i + 1500)).toMatch(/glideSt = null;/);
  });
});
