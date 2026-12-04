// contenu-01 : adaptations, pulsions, paliers de milieu et de fin (simulation).
import { afterEach, describe, expect, it } from 'vitest';
import { ADAPTS, ADAPT_RULES, BASE_MODS, MILIEU, PALIERS, PALIERS_V, PULSIONS, PULSION_RULES } from '../src/content/content';
import { adaptBudget, adaptOffer, adaptPending, adapter, pulsionStatus, tickMilieu } from '../src/sim/milieu';
import { deserialize, serialize } from '../src/sim/save';
import { palierValue } from '../src/sim/sites';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState } from '../src/sim/types';

afterEach(() => { MILIEU.adaptations = MILIEU.pulsions = MILIEU.paliers2 = true; });

/** Avance au multiple de TPS suivant et appelle tickMilieu. */
function pas(s: GameState, n = 1): void {
  for (let i = 0; i < n; i++) { s.tick = (Math.floor(s.tick / TPS) + 1) * TPS; tickMilieu(s); }
}
function evts(s: GameState, type: string): number { return s.events.filter((e) => e.type === type).length; }

describe('adaptOffer', () => {
  it('est pure, sans doublon, bornée', () => {
    const seen = new Set<string>();
    for (let k = 0; k < ADAPT_RULES.max; k++) {
      const a = adaptOffer(5, 1, k)!, b = adaptOffer(5, 1, k)!;
      expect(a).toEqual(b);
      expect(a[0]).not.toBe(a[1]);
      for (const id of a) { expect(ADAPTS[id]).toBeDefined(); expect(seen.has(id)).toBe(false); seen.add(id); }
    }
    expect(adaptOffer(1, 1, 5)).toBeNull();
    expect(adaptOffer(1, 1, -1)).toBeNull();
    const firsts = new Set<string>();
    for (let g = 1; g <= 8; g++) firsts.add(adaptOffer(g, 1, 0)!.join('+'));
    expect(firsts.size).toBeGreaterThanOrEqual(2);
  });
});

describe('offres et commande', () => {
  it('ouvre une offre à 5 assauts puis une tous les 4', () => {
    const s = createGame(3);
    s.waves.number = 4; pas(s);
    expect(s.adapt).toBeUndefined();
    s.waves.number = 5; pas(s);
    expect(s.adapt?.offers).toBe(1);
    expect(evts(s, 'adaptOffre')).toBe(1);
    s.waves.number = 13; pas(s);
    expect(s.adapt?.offers).toBe(3);
    s.waves.number = 99; pas(s);
    expect(s.adapt?.offers).toBe(ADAPT_RULES.max);
  });

  it('adapter : refus, puis prise exacte des mods', () => {
    const s = createGame(3);
    expect(adapter(s, 'a_cuir').ok).toBe(false);
    s.waves.number = 5; pas(s);
    const o = adaptOffer(s.seed, s.planet, 0)!;
    const hors = Object.keys(ADAPTS).find((id) => !o.includes(id))!;
    expect(adapter(s, hors).ok).toBe(false);
    const avant = { ...s.evo.mods };
    expect(applyCommand(s, { type: 'adapter', id: o[0] }).ok).toBe(true);
    const mods = ADAPTS[o[0]].mods;
    for (const k of Object.keys(BASE_MODS) as (keyof typeof BASE_MODS)[]) {
      expect(s.evo.mods[k]).toBeCloseTo(avant[k] + (mods[k] ?? 0), 9);
    }
    expect(s.adapt?.taken).toEqual([o[0]]);
    expect(adaptPending(s)).toBe(0);
    s.waves.number = 9; pas(s);
    expect(adaptPending(s)).toBe(1);
    const o1 = adaptOffer(s.seed, s.planet, 1)!;
    expect(adapter(s, o[1]).ok).toBe(false);
    expect(adapter(s, o1[1]).ok).toBe(true);
  });

  it('budget des assauts', () => {
    const s = createGame(3);
    expect(adaptBudget(s)).toBe(1);
    s.adapt = { taken: ['a', 'b', 'c'], offers: 3 };
    expect(adaptBudget(s)).toBeCloseTo(1 + 3 * ADAPT_RULES.budgetPer, 9);
  });
});

describe('pulsions', () => {
  it('démarre, paie, enchaîne la série, échoue sans pénalité', () => {
    const s = createGame(3);
    s.waves.number = 2; pas(s);
    expect(s.pulsions).toBeUndefined();
    s.waves.number = 3; s.waves.phase = 'calme'; pas(s);
    expect(s.pulsions?.n).toBe(1);
    expect(s.events.some((e) => e.type === 'pulsion' && e.etat === 'debut')).toBe(true);
    let cur = s.pulsions!.cur!;
    let def = PULSIONS.find((d) => d.id === cur.id)!;
    expect(pulsionStatus(s)?.def.id).toBe(def.id);
    const poke = (d: typeof def, n: number): void => {
      if (d.stat === 'humansKilled') s.stats.humansKilled += n;
      else if (d.stat === 'animalsEaten') s.stats.animalsEaten += n;
      else if (d.stat === 'segmentsGrown') s.stats.segmentsGrown += n;
      else if (d.stat === 'absorbed.minerai_fer') s.stats.absorbed.minerai_fer += n;
      else throw new Error('stat non prévue ' + d.stat);
    };
    // on ne teste le paiement que sur des stats simples : on force la pulsion
    s.pulsions!.cur = { id: 'u_sang', base: s.stats.humansKilled, until: s.tick + 6 * 60 * TPS };
    def = PULSIONS.find((d) => d.id === 'u_sang')!;
    const stock0 = { ...s.stock };
    poke(def, def.want);
    const t0 = s.tick;
    pas(s);
    for (const k in def.reward) expect(s.stock[k as 'chitine']).toBe(stock0[k as 'chitine'] + (def.reward[k as 'chitine'] as number));
    expect(s.pulsions).toMatchObject({ serie: 1, done: 1 });
    expect(s.pulsions!.next).toBe(s.tick + PULSION_RULES.rest);
    expect(s.pulsions!.cur).toBeUndefined();
    expect(s.pulsions!.next).toBeGreaterThan(t0);
    // deuxième réussite : x1,1
    s.pulsions!.cur = { id: 'u_sang', base: s.stats.humansKilled, until: s.tick + 6 * 60 * TPS };
    const st1 = s.stock.chitine;
    poke(def, def.want);
    pas(s);
    expect(s.stock.chitine).toBe(st1 + Math.round((def.reward.chitine as number) * 1.1));
    // échec
    s.pulsions!.cur = { id: 'u_sang', base: s.stats.humansKilled, until: s.tick + 10 * TPS };
    const st2 = { ...s.stock };
    s.tick += 20 * TPS; pas(s);
    expect(s.pulsions).toMatchObject({ serie: 0, failed: 1 });
    expect(s.stock).toEqual(st2);
    expect(s.events.some((e) => e.type === 'pulsion' && e.etat === 'ratee')).toBe(true);
    cur = s.pulsions!.cur!; expect(cur).toBeUndefined();
  });

  it('jamais deux fois la même, jamais une chaîne inexistante', () => {
    const s = createGame(3);
    s.waves.number = 3; s.waves.phase = 'calme';
    let last = '';
    for (let i = 0; i < 40; i++) {
      s.tick = (Math.floor(s.tick / TPS) + 1) * TPS + 200 * TPS;
      tickMilieu(s);
      const cur = s.pulsions?.cur;
      if (cur === undefined) { if (s.pulsions) s.pulsions.next = 0; continue; }
      expect(cur.id).not.toBe(last);
      const def = PULSIONS.find((d) => d.id === cur.id)!;
      if (def.stat.startsWith('absorbed.') || def.stat.startsWith('produced.')) expect(palierValue(s, def.stat)).toBeGreaterThan(0);
      last = cur.id;
      s.stats.absorbed.minerai_fer += 1; // fait varier le contexte
      s.pulsions!.cur = undefined; s.pulsions!.last = last; s.pulsions!.next = 0;
    }
  });

  it('ne touche pas au générateur', () => {
    const s = createGame(3);
    const rng = s.rng;
    s.waves.number = 5; s.waves.phase = 'calme';
    pas(s, 600);
    adapter(s, adaptOffer(s.seed, s.planet, 0)![0]);
    expect(s.pulsions?.n).toBeGreaterThan(0);
    expect(s.rng).toBe(rng);
  });
});

describe('sauvegarde', () => {
  it('aller-retour et sauvegarde sans les champs', () => {
    const s = createGame(3);
    s.waves.number = 6; s.waves.phase = 'calme'; pas(s, 2);
    adapter(s, adaptOffer(s.seed, s.planet, 0)![0]);
    const r = deserialize(serialize(s));
    expect(r.adapt).toEqual(s.adapt); expect(r.pulsions).toEqual(s.pulsions); expect(r.paliersV).toBe(s.paliersV);
    const raw = JSON.parse(serialize(s));
    delete raw.adapt; delete raw.pulsions; delete raw.paliersV;
    const old = deserialize(JSON.stringify(raw));
    expect(old.paliersV).toBe(PALIERS_V);
    for (let i = 0; i < 60 * TPS; i++) tick(old);
  });

  it('migration des paliers v2 sans versement', () => {
    const s = createGame(3);
    s.stats.humansKilled = 600;
    s.paliers = ['p_tues50', 'p_tues250'];
    const raw = JSON.parse(serialize(s));
    delete raw.paliersV;
    const old = deserialize(JSON.stringify(raw));
    expect(old.paliers).toContain('p_tues500');
    expect(old.paliers).not.toContain('p_tues1000');
    expect(old.stock.or).toBe(s.stock.or);
  });

  it('essaimage : rien ne survit', () => {
    const s = createGame(3);
    s.adapt = { taken: ['a_cuir'], offers: 1 };
    s.pulsions = { next: 0, n: 1, done: 0, failed: 0, serie: 0 };
    const n = createGame(3, { planet: 2 });
    expect('adapt' in n && n.adapt !== undefined).toBe(false);
    expect(n.pulsions).toBeUndefined();
  });
});

describe('déterminisme et interrupteur', () => {
  function jouer(coupe: boolean): string {
    const s = createGame(7);
    s.waves.number = 5;
    for (let i = 0; i < 6000; i++) {
      tick(s);
      if (i % 30 === 0 && adaptPending(s) > 0) applyCommand(s, { type: 'adapter', id: adaptOffer(s.seed, s.planet, s.adapt!.taken.length)![0] });
      if (coupe && i === 3000) { const r = deserialize(serialize(s)); Object.assign(s, r); }
    }
    return serialize(s);
  }
  it('deux parties identiques, coupées ou non', () => {
    const a = jouer(false);
    expect(jouer(false)).toBe(a);
    expect(jouer(true)).toBe(a);
  });

  it('MILIEU coupé : rien', () => {
    MILIEU.adaptations = MILIEU.pulsions = MILIEU.paliers2 = false;
    const s = createGame(3);
    s.waves.number = 9;
    for (let i = 0; i < 3000; i++) tick(s);
    expect(s.adapt).toBeUndefined();
    expect(s.pulsions).toBeUndefined();
    const v2 = PALIERS.filter((p) => p.v === 2).map((p) => p.id);
    expect((s.paliers ?? []).filter((id) => v2.includes(id))).toEqual([]);
  });
});

describe('paliers v2', () => {
  it('chacun se déclenche une fois au seuil et paie', () => {
    for (const p of PALIERS.filter((q) => q.v === 2)) {
      const s = createGame(8);
      for (const k of Object.keys(s.stock)) (s.stock as Record<string, number>)[k] = 0;
      const set = (n: number): void => {
        switch (p.stat) {
          case 'humansKilled': case 'animalsEaten': case 'segmentsGrown': case 'outpostsDestroyed': s.stats[p.stat] = n; break;
          case 'wavesSurvived': s.waves.number = n + 1; break;
          case 'stage': s.evo.stage = n; break;
          case 'absorbed.methane': s.stats.absorbed.methane = n; break;
          case 'absorbed.ichor': s.stats.absorbed.ichor = n; break;
          case 'produced.neurogel': s.stats.produced.neurogel = n; break;
          case 'evolutions': s.evo.done = Array.from({ length: n }, (_, i) => 'x' + i); break;
          case 'adaptations': s.adapt = { taken: Array.from({ length: n }, (_, i) => 'x' + i), offers: n }; break;
          case 'pulsions': s.pulsions = { next: 1e9, n, done: n, failed: 0, serie: 0 }; break;
          default: throw new Error('stat ' + p.stat);
        }
      };
      set(p.want - 1); s.tick = TPS * 10; tick(s);
      s.tick = (Math.floor(s.tick / TPS) + 1) * TPS - 1; tick(s);
      expect(s.paliers).not.toContain(p.id);
      for (const k of Object.keys(s.stock)) (s.stock as Record<string, number>)[k] = 0;
      set(p.want);
      s.tick = (Math.floor(s.tick / TPS) + 1) * TPS - 1; tick(s);
      expect(s.paliers).toContain(p.id);
      for (const k in p.reward) expect(s.stock[k as 'or']).toBeGreaterThanOrEqual(p.reward[k as 'or'] as number);
    }
  });
});

describe('contenu', () => {
  it('textes, mods, stats, récompenses', () => {
    const textes = [...Object.values(ADAPTS), ...PULSIONS, ...PALIERS].flatMap((d) => [d.name, d.desc]);
    for (const t of textes) expect(/[–—]/.test(t)).toBe(false);
    for (const a of Object.values(ADAPTS)) {
      expect(a.desc.length).toBeLessThanOrEqual(100);
      for (const k of Object.keys(a.mods)) expect(k in BASE_MODS).toBe(true);
    }
    for (const d of [...PULSIONS, ...PALIERS]) expect(d.desc.length).toBeLessThanOrEqual(100);
    const ids = [...PULSIONS.map((p) => p.id), ...PALIERS.map((p) => p.id), ...Object.keys(ADAPTS)];
    expect(new Set(ids).size).toBe(ids.length);
    const s = createGame(3);
    for (const d of [...PALIERS, ...PULSIONS]) expect(Number.isFinite(palierValue(s, d.stat))).toBe(true);
    for (const p of PULSIONS) expect(p.reward.biomasse).toBeUndefined();
    for (const p of PALIERS.filter((q) => q.v === 2)) expect(p.reward.biomasse).toBeUndefined();
  });
});
