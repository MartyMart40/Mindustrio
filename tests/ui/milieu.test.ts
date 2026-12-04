/** Interface du milieu de partie (contenu-01) : pastille Pulsion, offre d'adaptation, paliers proches, titre, bilan. */
import { describe, expect, it } from 'vitest';
import { ADAPT_RULES, PULSIONS } from '../../src/content/content';
import { createGame } from '../../src/sim/sim';
import { TPS } from '../../src/sim/types';
import { adaptOffer } from '../../src/sim/milieu';
import { adaptPrises, adaptVue, paliersProches, pulsionVue, titreDe } from '../../src/ui/milieu';
import { planetReport } from '../../src/ui/bilan';
import { GROUP_LEVEL } from '../../src/ui/messages';

const NO_DASH = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('pulsionVue', () => {
  it('null sans pulsion, format et ratio sains avec une pulsion', () => {
    const s = createGame(1);
    expect(pulsionVue(s)).toBeNull();
    const def = PULSIONS[0];
    s.pulsions = { cur: { id: def.id, base: 0, until: s.tick + 250 * TPS }, next: 0, n: 1, done: 0, failed: 0, serie: 0 };
    s.stats.animalsEaten = 3;
    const v = pulsionVue(s)!;
    expect(v.court.length).toBeLessThanOrEqual(22);
    expect(v.court).toMatch(/^Pulsion \d+\/\d+, \d+:\d{2}$/);
    expect(v.ratio).toBeGreaterThanOrEqual(0);
    expect(v.ratio).toBeLessThanOrEqual(1);
    for (const t of [v.court, v.long]) { expect(t).not.toMatch(/NaN|undefined|Infinity/); expect(t).not.toMatch(NO_DASH); }
    expect(v.long).toContain(def.name);
  });
});

describe('adaptVue', () => {
  it('null sans offre, deux choix distincts avec une offre', () => {
    const s = createGame(1);
    expect(adaptVue(s)).toBeNull();
    s.adapt = { taken: [], offers: 1 };
    const a = adaptVue(s)!;
    expect(a.choix.length).toBe(2);
    expect(a.choix[0].id).not.toBe(a.choix[1].id);
    expect(a.attente).toBe(1);
    const pct = Math.round(ADAPT_RULES.budgetPer * 100);
    if (pct > 0) expect(a.prix).toContain(pct + ' %'); else expect(a.prix).toBe('');
    expect(a.choix.map((c) => c.id)).toEqual([...adaptOffer(s.seed, s.planet, 0)!]);
    s.adapt = { taken: [a.choix[0].id], offers: 1 };
    expect(adaptVue(s)).toBeNull();
    expect(adaptPrises(s).map((p) => p.id)).toEqual([a.choix[0].id]);
  });
});

describe('paliersProches', () => {
  it('3 lignes triées, aucune acquise', () => {
    const s = createGame(1);
    s.stats.humansKilled = 40;
    s.stats.animalsEaten = 7;
    s.paliers = ['p_tues50'];
    const p = paliersProches(s, 3);
    expect(p.length).toBe(3);
    for (let i = 1; i < p.length; i++) expect(p[i - 1].have / p[i - 1].want).toBeGreaterThanOrEqual(p[i].have / p[i].want);
    for (const q of p) expect(s.paliers.includes(q.id)).toBe(false);
  });
});

describe('titre et bilan', () => {
  it('titreDe', () => {
    const s = createGame(1);
    expect(titreDe(s)).toBe('La Larve');
    s.stats.humansKilled = 900;
    expect(titreDe(s)).toBe('Le Fléau');
    const m = createGame(1);
    m.adapt = { taken: ['a_griffes', 'a_cuir', 'a_dards', 'a_oeil', 'a_ecorce'], offers: 5 };
    expect(titreDe(m)).toBe('Le Métamorphe');
  });
  it('bilan : Titre en premier, Ascète, Sans relâche, 3 médailles au plus', () => {
    const s = createGame(1);
    expect(planetReport(s).lignes[0].k).toBe('Titre');
    s.adapt = { taken: [], offers: 3 };
    expect(planetReport(s).medailles).toContain('Ascète');
    const t = createGame(1);
    t.pulsions = { next: 0, n: 7, done: 6, failed: 1, serie: 0 };
    expect(planetReport(t).medailles).toContain('Sans relâche');
    const u = createGame(1);
    u.tick = 10 * TPS; u.stats.humansKilled = 900; u.stats.animalsEaten = 400;
    u.adapt = { taken: [], offers: 3 };
    u.pulsions = { next: 0, n: 7, done: 6, failed: 1, serie: 0 };
    const b = planetReport(u);
    expect(b.medailles.length).toBeLessThanOrEqual(3);
    for (const x of [b.titre, ...b.lignes.flatMap((l) => [l.k, l.v]), ...b.medailles]) { expect(x).not.toMatch(NO_DASH); expect(x).not.toMatch(/NaN|undefined/); }
  });
  it('messages groupés et budgétés', () => {
    expect(GROUP_LEVEL.adapt).toBe('info');
    expect(GROUP_LEVEL.pulsion).toBe('info');
  });
});
