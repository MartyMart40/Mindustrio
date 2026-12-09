// Découverte guidée de l’ADN : textes, mémoire « une seule fois » et fossile proche.
import { describe, expect, it } from 'vitest';
import { ADN_KEYS, ADN_PREMIER_KEY, ADN_RANG_KEY, COUT_PREMIER_RANG, FOSSILE_PROCHE, LIGNE_MAINTENANT_ADN, aideVue, fossileProche, noterAide, texteFossileCapte, texteFossileProche, textePremierAdn, textePremierRang } from '../src/ui/adnAide';
import { CONSEILS_KEYS, reinitialiserConseils } from '../src/ui/conseils';
import { Bulles } from '../src/ui/bulles';
import { createGame } from '../src/sim/sim';

function faux(): Storage & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, clear: () => m.clear(), key: () => null, length: 0 } as unknown as Storage & { m: Map<string, string> };
}

describe('aides ADN', () => {
  it('textes : apostrophes courbes, pas de tiret long, jamais de clique ni touche en dur', () => {
    const tous = [textePremierAdn(1), textePremierAdn(COUT_PREMIER_RANG), texteFossileProche(), texteFossileCapte(), textePremierRang(), LIGNE_MAINTENANT_ADN];
    for (const t of tous) {
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toContain("'");
      expect(t).not.toMatch(/\b(clique|touche|cliquer|toucher)\b/i);
    }
    expect(textePremierAdn(COUT_PREMIER_RANG)).toBe('Premier ADN ! Ouvre Évolution, catégorie ADN, pour renforcer tes Épines.');
    expect(textePremierAdn(2)).toContain('Il t’en faut 4');
    expect(texteFossileCapte()).toContain('tuiles');
  });

  it('chaque aide ne se montre qu’une fois, et sans stockage on se tait', () => {
    const st = faux();
    expect(aideVue(st, ADN_PREMIER_KEY)).toBe(false);
    noterAide(st, ADN_PREMIER_KEY);
    expect(aideVue(st, ADN_PREMIER_KEY)).toBe(true);
    expect(aideVue(st, ADN_RANG_KEY)).toBe(false);
    expect(aideVue(null, ADN_RANG_KEY)).toBe(true);
    expect(ADN_KEYS.every((k) => k.startsWith('voracine.adn.'))).toBe(true);
  });

  it('« Revoir les conseils » les efface', () => {
    const st = faux();
    for (const k of ADN_KEYS) noterAide(st, k);
    reinitialiserConseils(new Bulles(st), st);
    for (const k of ADN_KEYS) { expect(CONSEILS_KEYS).toContain(k); expect(st.m.has(k)).toBe(false); }
  });

  it('un fossile est proche s’il est en vue ou à moins de 30 tuiles d’un segment relié, pas sinon', () => {
    const g = createGame(1);
    const f = (g.sites ?? []).find((q) => q.kind === 'fossile')!;
    expect(f).toBeDefined();
    const seg = (x: number, connected: boolean): never => ({ x, y: f.y, parent: -1, hp: 1, maxHp: 1, flowed: 0, level: 1, item: null, connected }) as never;
    expect(fossileProche(g, () => false)).toBeNull();
    expect(fossileProche(g, (x, y) => Math.abs(x - f.x) < 1 && Math.abs(y - f.y) < 1)).toBe(f);
    g.segments.set(1, seg(f.x + FOSSILE_PROCHE + 5, true));
    expect(fossileProche(g, () => false)).toBeNull();
    g.segments.set(2, seg(f.x + FOSSILE_PROCHE - 2, false));
    expect(fossileProche(g, () => false)).toBeNull();
    g.segments.set(3, seg(f.x + FOSSILE_PROCHE - 2, true));
    expect(fossileProche(g, () => false)).toBe(f);
    f.done = true;
    g.segments.clear();
    expect(fossileProche(g, (x, y) => Math.abs(x - f.x) < 1 && Math.abs(y - f.y) < 1)).toBeNull();
  });
});
