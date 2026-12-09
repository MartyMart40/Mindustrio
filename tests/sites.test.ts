// Sites de la carte et paliers (sim-05).
import { describe, expect, it } from 'vitest';
import { BOONS, CREATURES, TENTACLE, PALIERS, SITES, SITE_RULES } from '../src/content/content';
import { deserialize, serialize } from '../src/sim/save';
import { fossilCount, palierValue, paliersStatus, planetFossils, planetSites, seedFossils, siteCount, siteSlice, tickSites, outpostFell } from '../src/sim/sites';
import { swarm, swarmOptions } from '../src/sim/planet';
import { createGame, tick } from '../src/sim/sim';
import { tickWaves } from '../src/sim/waves';
import type { GameState, Segment, Site, SiteKind } from '../src/sim/types';
import { CHUNK, TPS, tkey } from '../src/sim/types';
import { generateChunk, planetTargets, terrainGrid } from '../src/sim/world';

const seg = (x: number, y: number): Segment => ({
  x, y, parent: -1, hp: 100, maxHp: 100, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0,
  connected: true, organ: 0, rr: 0,
});
/** Pose un segment relié contre le site. */
const link = (s: GameState, site: Site): number => { const k = tkey(site.x + 1, site.y); s.segments.set(k, seg(site.x + 1, site.y)); return k; };
/** Avance seulement les sites, d'une seconde par pas. */
function seconds(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) { s.tick = (Math.floor(s.tick / TPS) + 1) * TPS; tickSites(s); }
}
const find = (s: GameState, kind: SiteKind): Site => (s.sites as Site[]).find((x) => x.kind === kind) as Site;
const types = (s: GameState, kind: string): number => s.events.filter((e) => e.type === 'siteCapture' && e.kind === kind).length;

describe('placement', () => {
  it('pur, 7 sites sur la planète 1, un de plus par planète jusqu à 10', () => {
    const a = planetSites(5, 1), b = planetSites(5, 1);
    expect(a).toEqual(b);
    expect(a.length).toBe(7);
    expect(siteCount(2)).toBe(8);
    expect(siteCount(9)).toBe(10);
    expect(planetSites(5, 3).length).toBe(9);
    expect(planetSites(5, 5).length).toBe(10);
  });

  it('distances, parts de 30 degrés, sol relié, hors des cibles, sur 30 graines', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const list = planetSites(seed, 1);
      expect(list.length).toBe(7);
      const grid = terrainGrid(seed, 1);
      const targets = planetTargets(seed, 1);
      const slices = new Set<number>();
      expect(list[0].kind).toBe('relique');
      expect(Math.hypot(list[0].x, list[0].y)).toBeGreaterThanOrEqual(32);
      expect(Math.hypot(list[0].x, list[0].y)).toBeLessThanOrEqual(45);
      const kinds: Record<string, number> = {};
      for (const p of list) {
        kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
        const d = Math.hypot(p.x, p.y);
        expect(d).toBeGreaterThanOrEqual(32);
        expect(d).toBeLessThanOrEqual(140);
        slices.add(siteSlice(p.x, p.y));
        expect(grid.reach[(p.y + grid.r) * grid.size + p.x + grid.r]).toBe(1);
        for (const t of targets) expect(Math.hypot(t.x - p.x, t.y - p.y)).toBeGreaterThanOrEqual(SITE_RULES.targetClear);
        // jamais sur un nœud
        const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
        const c = generateChunk(seed, cx, cy, 1);
        expect(c.nodeKind[(p.y - cy * CHUNK) * CHUNK + (p.x - cx * CHUNK)]).toBe(0);
      }
      expect(slices.size).toBe(7);
      expect(kinds).toEqual({ relique: 3, couvain: 2, cocon: 1, antenne: 1 });
      // un bienfait différent par relique
      const boons = list.filter((p) => p.kind === 'relique').map((p) => p.boon);
      expect(new Set(boons).size).toBe(3);
      for (const b of boons) expect(BOONS).toHaveProperty(b as string);
    }
  });

  it('createGame sème les sites et une antenne humaine', () => {
    const s = createGame(3);
    expect(s.sites?.length).toBe(7 + fossilCount(1));
    const ant = [...s.outposts.values()].filter((o) => o.special === 'antenne');
    expect(ant.length).toBe(1);
    expect(ant[0].hp).toBe(SITE_RULES.antenne.hp);
    expect(find(s, 'antenne')).toMatchObject({ x: ant[0].x, y: ant[0].y });
  });
});

describe('capture', () => {
  it('une relique : 40 s de lien, mod exact, événement une seule fois', () => {
    const s = createGame(3);
    const r = find(s, 'relique');
    r.boon = 'b_seve';
    const before = s.evo.mods.absorbRate;
    seconds(s, 60);
    expect(r.done).toBe(false);
    expect(r.progress).toBe(0);
    link(s, r);
    seconds(s, 39);
    expect(r.done).toBe(false);
    seconds(s, 1);
    expect(r.done).toBe(true);
    expect(s.evo.mods.absorbRate).toBeCloseTo(before + 0.3);
    expect(s.boons).toEqual(['b_seve']);
    seconds(s, 50);
    expect(types(s, 'relique')).toBe(1);
    expect(s.events.find((e) => e.type === 'siteCapture')).toMatchObject({ boon: 'b_seve', x: r.x, y: r.y });
    expect(s.evo.mods.absorbRate).toBeCloseTo(before + 0.3);
  });

  it('lien coupé à mi-course : la progression redescend, puis la capture reprend', () => {
    const s = createGame(3);
    const r = find(s, 'relique');
    const k = link(s, r);
    seconds(s, 20);
    expect(r.progress).toBe(20 * TPS);
    s.segments.delete(k);
    seconds(s, 10);
    expect(r.progress).toBeLessThan(20 * TPS);
    expect(r.progress).toBeGreaterThan(0);
    seconds(s, 100);
    expect(r.progress).toBe(0);
  });

  it('chaque bienfait applique ses mods et sa matière', () => {
    for (const id of Object.keys(BOONS)) {
      const s = createGame(4);
      const r = find(s, 'relique');
      r.boon = id;
      const mods = { ...s.evo.mods };
      const ichor = s.stock.ichor;
      link(s, r);
      seconds(s, 40);
      expect(r.done).toBe(true);
      for (const k in BOONS[id].mods ?? {}) {
        expect(s.evo.mods[k as keyof typeof mods]).toBeCloseTo(mods[k as keyof typeof mods] + (BOONS[id].mods as Record<string, number>)[k]);
      }
      expect(s.stock.ichor - ichor).toBe(BOONS[id].gain?.ichor ?? 0);
    }
  });

  it('carapace fossile : la vie des segments suit', () => {
    const s = createGame(4);
    const r = find(s, 'relique');
    r.boon = 'b_carapace';
    const k = link(s, r);
    const g = s.segments.get(k) as Segment;
    seconds(s, 40);
    expect(g.maxHp).toBeCloseTo(TENTACLE.hp[g.level] * 1.25);
  });

  it('couvain : 7 créatures, +3 après 4 minutes (plafond 9), rien sans lien', () => {
    const s = createGame(3);
    const c = find(s, 'couvain');
    const mine = (): number => [...s.creatures.values()].filter((x) => x.home === -c.id).length;
    const k = link(s, c);
    seconds(s, 30);
    expect(c.done).toBe(true);
    expect(mine()).toBe(7);
    const creatures = [...s.creatures.values()].filter((x) => x.home === -c.id);
    expect(creatures.filter((x) => x.type === 'rampant').length).toBe(6);
    expect(creatures.filter((x) => x.type === 'broyeur').length).toBe(1);
    // quelques morts : la relève est de 3
    for (let i = 0; i < 4; i++) s.creatures.delete(creatures[i].id);
    expect(mine()).toBe(3);
    seconds(s, 240);
    expect(mine()).toBe(6);
    seconds(s, 240);
    expect(mine()).toBe(9);
    seconds(s, 240);
    expect(mine()).toBe(9);
    // lien coupé : plus d'éclosion
    for (const x of [...s.creatures.values()]) if (x.home === -c.id) s.creatures.delete(x.id);
    s.segments.delete(k);
    seconds(s, 600);
    expect(mine()).toBe(0);
    expect(types(s, 'couvain')).toBe(1);
  });

  it('cocon : 1500 de biomasse prélevés, arrêt sous 100, un seul colosse', () => {
    const s = createGame(3);
    const c = find(s, 'cocon');
    link(s, c);
    s.stock.biomasse = 50;
    seconds(s, 30);
    expect(c.progress).toBe(0);
    s.stock.biomasse = 5000;
    s.paliers = PALIERS.map((p) => p.id); // les récompenses de paliers ne faussent pas la mesure
    const t0 = s.stock.biomasse;
    seconds(s, 179);
    expect(c.done).toBe(false);
    seconds(s, 1);
    expect(c.done).toBe(true);
    expect(t0 - s.stock.biomasse).toBeCloseTo(SITES.cocon.cost?.biomasse as number, 5);
    const col = [...s.creatures.values()].filter((x) => x.type === 'colosse');
    expect(col.length).toBe(1);
    expect(col[0].maxHp).toBe(CREATURES.colosse.hp * s.evo.mods.creatureHp);
    seconds(s, 300);
    expect([...s.creatures.values()].filter((x) => x.type === 'colosse').length).toBe(1);
  });

  it('cocon : la capture s arrête quand le stock passe sous 100', () => {
    const s = createGame(3);
    const c = find(s, 'cocon');
    link(s, c);
    s.stock.biomasse = 110;
    seconds(s, 10);
    expect(s.stock.biomasse).toBeLessThan(100);
    const p = c.progress;
    seconds(s, 10);
    expect(c.progress).toBe(p);
  });
});

describe('antenne', () => {
  it('détruite : butin, répit plus long de 20 %, événement, site accompli', () => {
    const s = createGame(3);
    const ant = [...s.outposts.values()].find((o) => o.special === 'antenne')!;
    // le répit sans antenne tombée
    const calm = (st: GameState): number => {
      st.waves.phase = 'assaut'; st.waves.queue = []; st.waves.spawnTimer = -1; st.humans.clear();
      tickWaves(st);
      return st.waves.timer;
    };
    const base = calm(createGame(3));
    s.stock.fer = 0; s.stock.or = 0;
    ant.hp = 0;
    tick(s);
    expect(s.outposts.has(ant.id)).toBe(false);
    expect(s.stock.fer).toBeGreaterThanOrEqual(150);
    expect(s.stock.or).toBeGreaterThanOrEqual(80);
    expect(s.calmBonus).toBe(1.2);
    expect(find(s, 'antenne').done).toBe(true);
    expect(types(s, 'antenne')).toBe(1);
    expect(calm(s)).toBeCloseTo(base * 1.2, -1);
    expect(calm(s)).toBeGreaterThan(base * 1.15);
  });

  it('outpostFell seul est idempotent sur le site', () => {
    const s = createGame(3);
    const a = find(s, 'antenne');
    outpostFell(s, a);
    expect(a.done).toBe(true);
  });
});

describe('paliers', () => {
  it('au moins 14, ids uniques, récompenses modestes, textes sans tiret long', () => {
    expect(PALIERS.length).toBeGreaterThanOrEqual(14);
    expect(new Set(PALIERS.map((p) => p.id)).size).toBe(PALIERS.length);
    let bio = 0;
    for (const p of PALIERS) { bio += p.reward.biomasse ?? 0; expect(p.name + p.desc).not.toMatch(/[–—]/); }
    expect(bio).toBeLessThan(1500);
  });

  it('chacun se déclenche une seule fois, au bon seuil, et verse sa récompense', () => {
    for (const p of PALIERS.filter((q) => q.v === undefined)) { // les paliers v2 : tests/milieu.test.ts
      const s = createGame(8);
      for (const k of Object.keys(s.stock)) (s.stock as Record<string, number>)[k] = 0;
      const below = (n: number): void => {
        switch (p.stat) {
          case 'humansKilled': case 'animalsEaten': case 'segmentsGrown': case 'outpostsDestroyed': s.stats[p.stat] = n; break;
          case 'wavesSurvived': s.waves.number = n + 1; break;
          case 'stage': s.evo.stage = n; break;
          case 'bastions': s.reprisal = n; break;
          case 'absorbed.minerai_fer': s.stats.absorbed.minerai_fer = n; break;
          case 'produced.chitine': s.stats.produced.chitine = n; break;
          case 'sitesCaptured': for (let i = 0; i < 7; i++) (s.sites as Site[])[i].done = i < n; break;
        }
      };
      below(p.want - 1);
      // on neutralise les autres paliers déjà remplis par la valeur de base
      const others = new Set(paliersStatus(s).filter((x) => x.done || x.have >= x.want).map((x) => x.id));
      seconds(s, 2);
      const had = new Set(s.paliers);
      expect(had.has(p.id)).toBe(false);
      for (const k of Object.keys(s.stock)) (s.stock as Record<string, number>)[k] = 0;
      s.events.length = 0;
      below(p.want);
      seconds(s, 2);
      expect(s.paliers).toContain(p.id);
      expect(s.events.filter((e) => e.type === 'palier' && e.id === p.id).length).toBe(1);
      for (const k in p.reward) expect(s.stock[k as keyof typeof s.stock]).toBeGreaterThanOrEqual(p.reward[k as keyof typeof p.reward] as number);
      s.events.length = 0;
      seconds(s, 30);
      expect(s.events.filter((e) => e.type === 'palier' && e.id === p.id).length).toBe(0);
      void others;
    }
  });

  it('paliersStatus : have, want, done', () => {
    const s = createGame(8);
    s.stats.humansKilled = 60;
    seconds(s, 2);
    const st = paliersStatus(s);
    expect(st.length).toBe(PALIERS.length);
    const p = st.find((x) => x.id === 'p_tues50')!;
    expect(p).toEqual({ id: 'p_tues50', have: 60, want: 50, done: true });
    expect(st.find((x) => x.id === 'p_tues250')).toEqual({ id: 'p_tues250', have: 60, want: 250, done: false });
    expect(palierValue(s, 'stage')).toBe(1);
  });
});

describe('sauvegarde et essaimage', () => {
  it('aller-retour avec sites en cours, boons et paliers', () => {
    const s = createGame(3);
    const r = find(s, 'relique');
    link(s, r);
    seconds(s, 15);
    s.boons = ['b_seve'];
    s.paliers = ['p_mange10'];
    s.calmBonus = 1.2;
    const back = deserialize(serialize(s));
    expect(back.sites).toEqual(s.sites);
    expect(back.boons).toEqual(['b_seve']);
    expect(back.paliers).toEqual(['p_mange10']);
    expect(back.calmBonus).toBe(1.2);
    expect(find(back, 'relique').progress).toBe(15 * TPS);
    expect([...back.outposts.values()].filter((o) => o.special === 'antenne').length).toBe(1);
  });

  it('une ancienne sauvegarde sans sites en reçoit, sans doubler l antenne', () => {
    const s = createGame(3);
    const raw = JSON.parse(serialize(s));
    delete raw.sites; delete raw.boons; delete raw.paliers; delete raw.calmBonus;
    // l'ancienne partie n'avait pas non plus l'antenne
    raw.outposts.v = raw.outposts.v.filter(([, o]: [number, { special?: string }]) => o.special !== 'antenne');
    const once = deserialize(JSON.stringify(raw));
    expect(once.sites?.length).toBe(7 + fossilCount(1));
    expect(once.sites).toEqual(s.sites);
    expect(once.boons).toEqual([]);
    expect(once.paliers).toEqual([]);
    expect(once.calmBonus).toBe(1);
    expect([...once.outposts.values()].filter((o) => o.special === 'antenne').length).toBe(1);
    const twice = deserialize(serialize(once));
    expect([...twice.outposts.values()].filter((o) => o.special === 'antenne').length).toBe(1);
    // même chargée avec les sites vidés alors que l'antenne existe déjà
    raw.outposts.v = JSON.parse(serialize(s)).outposts.v;
    expect([...deserialize(JSON.stringify(raw)).outposts.values()].filter((o) => o.special === 'antenne').length).toBe(1);
  });

  it('essaimage : nouveaux sites, boons et paliers remis à zéro', () => {
    const s = createGame(3);
    s.boons = ['b_seve']; s.paliers = ['p_mange10']; s.calmBonus = 1.2;
    find(s, 'relique').done = true;
    s.conquered = true;
    for (const k of Object.keys(s.stock)) (s.stock as Record<string, number>)[k] = 9999;
    const r = swarm(s, swarmOptions(s)[0]);
    expect(r.ok).toBe(true);
    expect(s.planet).toBe(2);
    expect(s.sites?.length).toBe(8 + fossilCount(2));
    expect(s.sites?.every((x) => !x.done && x.progress === 0)).toBe(true);
    expect(s.boons).toEqual([]);
    expect(s.paliers).toEqual([]);
    expect(s.calmBonus).toBe(1);
    expect(s.sites?.map((x) => [x.kind, x.x, x.y])).toEqual([...planetSites(s.seed, 2), ...planetFossils(s.seed, 2)].map((x) => [x.kind, x.x, x.y]));
  });
});

describe('déterminisme et coût', () => {
  it('tickSites ne fait rien 29 tics sur 30', () => {
    const s = createGame(3);
    const r = find(s, 'relique');
    link(s, r);
    s.tick = 1;
    for (let i = 0; i < 29; i++) { s.tick = 1 + i; tickSites(s); }
    expect(r.progress).toBe(0);
    s.tick = TPS;
    tickSites(s);
    expect(r.progress).toBe(TPS);
  });
});

describe('fossiles génétiques (ADN)', () => {
  it('nombre : 3 sur la planète 1, un de plus toutes les 5 planètes, au plus 6', () => {
    expect([1, 3, 5, 6, 10, 11, 16, 40].map(fossilCount)).toEqual([3, 3, 3, 4, 4, 5, 6, 6]);
  });

  it('placement pur, loin du cerveau, espacé, hors des cibles, sans toucher aux autres sites (30 graines)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const planet of [1, 4]) {
        const a = planetFossils(seed, planet);
        expect(planetFossils(seed, planet)).toEqual(a);
        expect(a.length).toBeGreaterThanOrEqual(fossilCount(planet) - 1);
        expect(a.length).toBeGreaterThanOrEqual(2);
        const grid = terrainGrid(seed, planet);
        const targets = planetTargets(seed, planet);
        const autres = planetSites(seed, planet);
        expect(autres.length).toBe(siteCount(planet));
        for (const f of a) {
          expect(f.kind).toBe('fossile');
          const d = Math.hypot(f.x, f.y);
          expect(d).toBeGreaterThanOrEqual(SITE_RULES.fossile.distMin);
          expect(d).toBeLessThanOrEqual(SITE_RULES.fossile.distMax);
          expect(grid.reach[(f.y + grid.r) * grid.size + f.x + grid.r]).toBe(1);
          for (const t of targets) expect(Math.hypot(t.x - f.x, t.y - f.y)).toBeGreaterThanOrEqual(SITE_RULES.targetClear);
          for (const o of autres) expect(Math.hypot(o.x - f.x, o.y - f.y)).toBeGreaterThanOrEqual(SITE_RULES.fossile.entre);
          for (const g of a) if (g !== f) expect(Math.hypot(g.x - f.x, g.y - f.y)).toBeGreaterThanOrEqual(SITE_RULES.fossile.entre);
        }
      }
    }
  });

  it('capture : 20 secondes de lien, +4 ADN, une seule fois', () => {
    const s = createGame(3);
    const f = find(s, 'fossile');
    expect(f).toBeDefined();
    const k = link(s, f);
    const a0 = s.stock.adn;
    seconds(s, 19);
    expect(f.done).toBe(false);
    expect(s.stock.adn).toBe(a0);
    seconds(s, 1);
    expect(f.done).toBe(true);
    expect(s.stock.adn).toBe(a0 + SITE_RULES.fossile.adn);
    expect(types(s, 'fossile')).toBe(1);
    seconds(s, 60);
    expect(s.stock.adn).toBe(a0 + SITE_RULES.fossile.adn);
    expect(types(s, 'fossile')).toBe(1);
    // le lien coupé ne reprend rien
    s.segments.delete(k);
    seconds(s, 5);
    expect(s.stock.adn).toBe(a0 + SITE_RULES.fossile.adn);
  });

  it('un fossile ne compte pas comme un site de conquête (palier, score)', () => {
    const s = createGame(3);
    const f = find(s, 'fossile');
    link(s, f);
    s.paliers = PALIERS.map((p) => p.id);
    seconds(s, 20);
    expect(f.done).toBe(true);
    expect(palierValue(s, 'sitesCaptured')).toBe(0);
  });

  it('une ancienne sauvegarde sans fossile en reçoit, une seule fois, sans bouger les autres sites', () => {
    const s = createGame(3);
    const raw = JSON.parse(serialize(s));
    raw.sites = raw.sites.filter((q: Site) => q.kind !== 'fossile');
    const old = raw.sites.slice();
    const once = deserialize(JSON.stringify(raw));
    expect(once.sites?.slice(0, old.length)).toEqual(old);
    expect(once.sites?.filter((q) => q.kind === 'fossile').length).toBe(fossilCount(1));
    expect(new Set(once.sites?.map((q) => q.id)).size).toBe(once.sites?.length);
    expect(once.sites).toEqual(s.sites);
    const n = once.sites?.length;
    seedFossils(once);
    expect(once.sites?.length).toBe(n);
    expect(deserialize(serialize(once)).sites).toEqual(once.sites);
  });
});
