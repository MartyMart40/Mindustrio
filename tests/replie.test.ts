/** Interface repliée : bascule et mémorisation (logique pure, stockage factice). */
import { describe, expect, it } from 'vitest';
import { CLE_REPLIE, basculerReplie, ecrireReplie, lireReplie } from '../src/ui/replie';
import { PREFS } from '../src/ui/confort';

function faux(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => { m.set(k, v); } } as unknown as Storage;
}

describe('interface repliée', () => {
  it('est dépliée par défaut, aussi sans stockage', () => {
    expect(lireReplie(faux())).toBe(false);
    expect(lireReplie(null)).toBe(false);
  });
  it('bascule et se mémorise sous voracine.confort.interface', () => {
    const st = faux();
    expect(basculerReplie(st)).toBe(true);
    expect(st.getItem(CLE_REPLIE)).toBe('repliee');
    expect(lireReplie(st)).toBe(true);
    expect(basculerReplie(st)).toBe(false);
    expect(lireReplie(st)).toBe(false);
  });
  it('ne plante pas si le stockage lève une erreur', () => {
    const casse = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } } as unknown as Storage;
    expect(lireReplie(casse)).toBe(false);
    expect(() => ecrireReplie(casse, true)).not.toThrow();
  });
  it('une valeur inconnue compte comme dépliée', () => {
    expect(lireReplie(faux({ [CLE_REPLIE]: 'autre' }))).toBe(false);
  });
  it('le réglage du Menu utilise la même clé et les mêmes valeurs', () => {
    const p = PREFS.find((x) => x.key === 'interface');
    expect(p).toBeTruthy();
    expect('voracine.confort.' + p!.key).toBe(CLE_REPLIE);
    expect(p!.choices.map((c) => c.value)).toEqual(['complete', 'repliee']);
    expect(p!.defMouse).toBe('complete');
    expect(p!.defTouch).toBe('complete');
  });
});
