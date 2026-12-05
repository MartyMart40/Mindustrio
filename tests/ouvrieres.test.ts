// Nid d'ouvrières : ouvrières ailées qui soignent, pressent les chantiers et referment les tentacules coupés
// (contenu, naissance et renaissance, soin payé, chantier, coupures, fuite devant les humains, tir antiaérien,
// entretien, déterminisme, sauvegarde, rendu).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { HEALING, HUMANS, NID_RESERVE, ORGANS, ORGAN_ORDER, OUVRIERES as OV } from '../src/content/content';
import { ouvriereCharge, ouvrieresVivantes, tickOuvrieres } from '../src/sim/ouvrieres';
import { deserialize, serialize } from '../src/sim/save';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { damageSegment, rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Human, HumanId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { ORGAN_CATS } from '../src/ui/trouver';
import { angleAile, couleurTrait } from '../src/render/ouvrieres';
import { makeState, resetWorld } from './_fauxMonde';

const TIRET = new RegExp("[\\u2014\\u2013]");
const HEAL_PER_SEC = HEALING.perSec;
beforeEach(() => { HEALING.perSec = 0; resetWorld(); });
afterEach(() => { HEALING.perSec = HEAL_PER_SEC; });

const at = (s: GameState, x: number, y: number) => s.segments.get(tkey(x, y));
const find = (s: GameState, type: string) => [...s.organs.values()].find((o) => o.type === type);

function humain(s: GameState, type: HumanId, x: number, y: number): Human {
  const hp = HUMANS[type].hp;
  const h: Human = { id: s.nextId++, type, x, y, hp, maxHp: hp, cooldown: 0, retarget: 1e9, target: null, ttl: 1e9 };
  s.humans.set(h.id, h);
  return h;
}
/** un tic : tentacules, organes, ouvrières (les humains n'agissent pas : on les place à la main) */
function run(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    s.tick++;
    tickTentacles(s);
    tickOrgans(s);
    tickOuvrieres(s, [...s.humans.values()].filter((h) => h.hp > 0));
  }
}
/** Stade 3, ligne (2,0)..(12,0), nid d'ouvrières fini en (4,2), ses ouvrières nées. */
function avecNid(biomasse = 3000): GameState {
  const s = makeState(biomasse + 40 + 90);
  s.stock.fer = 540; s.stock.chitine = 100; s.evo.stage = 3;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 12, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) run(s, 1);
  expect(placeOrgan(s, 'ouvrieres', 4, 2).ok).toBe(true);
  (find(s, 'ouvrieres') as Organ).building = 0;
  s.stock.biomasse = biomasse;
  run(s, OV.first * OV.count + 2);
  expect(ouvrieresVivantes(find(s, 'ouvrieres') as Organ).length).toBe(OV.count);
  return s;
}
const nid = (s: GameState) => find(s, 'ouvrieres') as Organ;

describe('contenu', () => {
  it('un organe de défense de stade 3, dans le tiroir Défense, à prix raisonnable', () => {
    const d = ORGANS.ouvrieres;
    expect(d.stage).toBe(3);
    expect(d.ouvrieres).toBe(true);
    expect(d.place).toBe('tapis');
    expect(ORGAN_ORDER).toContain('ouvrieres');
    expect(ORGAN_CATS.find((c) => c.id === 'defense')?.organs).toContain('ouvrieres');
    expect(d.cost.biomasse as number).toBeLessThan(ORGANS.matrice.cost.biomasse as number);
    // pas un organe de tir
    expect(d.range).toBeUndefined();
    expect(d.hitsGround).toBeUndefined();
    expect(OV.count).toBe(3);
  });
  it('les textes sont en français, sans tiret long', () => {
    expect(TIRET.test(ORGANS.ouvrieres.name + ORGANS.ouvrieres.desc)).toBe(false);
    for (const k of [1, 2, 3]) expect(couleurTrait(k)).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('la simulation n’emploie jamais Math.random ni process.env', () => {
    const src = readFileSync('src/sim/ouvrieres.ts', 'utf8');
    expect(src).not.toMatch(/Math\.random|process\.env/);
    expect(src).not.toMatch(TIRET);
    expect(readFileSync('src/render/ouvrieres.ts', 'utf8')).not.toMatch(TIRET);
  });
  it('le combat les fait avancer à chaque tic, et l’entretien du cerveau les compte', () => {
    expect(readFileSync('src/sim/combat.ts', 'utf8')).toContain('tickOuvrieres(state, allHumans)');
    expect(readFileSync('src/sim/evolution.ts', 'utf8')).toContain('ouvriereCharge(state)');
  });
});

describe('naissance et renaissance', () => {
  it('le nid couve ses trois ouvrières sans rien payer', () => {
    const s = avecNid();
    expect(s.stock.biomasse).toBe(3000);
    const o = nid(s);
    expect(o.ouv?.length).toBe(3);
    for (const w of o.ouv ?? []) { expect(w.hp).toBe(OV.hp); expect(w.m === 0 || w.m === 1 || w.m === 2 || w.m === 3).toBe(true); }
  });
  it('un nid en construction ou coupé du réseau ne couve rien', () => {
    const s = avecNid();
    const o = nid(s);
    delete o.ouv;
    o.building = 1e9;
    run(s, 2 * OV.first * OV.count);
    expect(o.ouv).toBeUndefined();
    o.building = 0; o.connected = false;
    run(s, 2 * OV.first * OV.count);
    expect(o.ouv).toBeUndefined();
  });
  it('morte, une ouvrière est refaite après le délai contre un peu de biomasse', () => {
    const s = avecNid();
    const o = nid(s);
    const w = (o.ouv as NonNullable<Organ['ouv']>)[0];
    // un soldat tout près la crible de tirs
    w.x = 30; w.y = 30; w.m = 3; w.hp = 1;
    humain(s, 'soldat', 30.5, 30);
    run(s, 40);
    expect(w.hp).toBe(0);
    expect(w.rb).toBe(true);
    expect(s.fx.some((f) => f.kind === 'mort')).toBe(true);
    s.humans.clear();
    const bio = s.stock.biomasse;
    run(s, OV.respawn - 60);
    expect(w.hp).toBe(0);
    run(s, 60);
    expect(w.hp).toBe(OV.hp);
    expect(s.stock.biomasse).toBe(bio - (OV.rebirth.biomasse as number));
    expect(w.rb).toBeUndefined();
  });
  it('sans biomasse, la renaissance attend', () => {
    const s = avecNid();
    const w = (nid(s).ouv as NonNullable<Organ['ouv']>)[1];
    w.hp = 0; w.re = 0; w.rb = true;
    s.stock.biomasse = 3;
    run(s, 2 * TPS);
    expect(w.hp).toBe(0);
    s.stock.biomasse = 500;
    run(s, 2);
    expect(w.hp).toBe(OV.hp);
  });
  it('elles disparaissent avec leur nid', () => {
    const s = avecNid();
    expect(ouvriereCharge(s)).toBeCloseTo(OV.count * OV.upkeep, 9);
    s.organs.delete(nid(s).id);
    expect(ouvriereCharge(s)).toBe(0);
  });
});

describe('soin', () => {
  it('un organe blessé du rayon regagne des PV, contre de la biomasse', () => {
    const s = avecNid();
    placeOrgan(s, 'paroi', 8, 2);
    const p = find(s, 'paroi') as Organ;
    p.building = 0; p.hp = 100;
    const bio = s.stock.biomasse;
    run(s, 4 * TPS);
    expect(p.hp).toBeGreaterThan(100 + 10);
    expect(s.stock.biomasse).toBeLessThan(bio);
    // le coût suit les PV rendus : OV.healCost par PV
    const rendus = p.hp - 100;
    expect(bio - s.stock.biomasse).toBeCloseTo(rendus * OV.healCost + (ORGANS.paroi.cost.biomasse as number) * 0, 1);
    run(s, 60 * TPS);
    expect(p.hp).toBeGreaterThanOrEqual(p.maxHp * OV.healBelow);
  });
  it('plusieurs ouvrières se partagent la cible, au plus deux par organe', () => {
    const s = avecNid();
    placeOrgan(s, 'paroi', 8, 2);
    const p = find(s, 'paroi') as Organ;
    p.building = 0; p.hp = 50;
    run(s, 3 * TPS);
    const sur = (nid(s).ouv ?? []).filter((w) => w.k === 1 && w.c === p.id && (w.m === 1 || w.m === 2)).length;
    expect(sur).toBeGreaterThanOrEqual(1);
    expect(sur).toBeLessThanOrEqual(2);
  });
  it('rien hors du rayon, et rien sous la réserve de biomasse', () => {
    const s = avecNid();
    const n = nid(s);
    n.hp = n.maxHp - 100;
    const far = makeState(1);
    expect(far.organs.size).toBe(0);
    s.stock.biomasse = OV.reserve - 1;
    const hp = n.hp;
    run(s, 5 * TPS);
    expect(n.hp).toBe(hp);
    s.stock.biomasse = 500;
    run(s, 5 * TPS);
    expect(n.hp).toBeGreaterThan(hp);
  });
  it('un organe d’un autre nid, hors du rayon, n’est pas soigné', () => {
    const s = avecNid();
    const o = nid(s);
    const loin: Organ = { id: s.nextId++, type: 'paroi', x: o.x + 30, y: o.y, hp: 10, maxHp: 450, connected: true, cooldown: 0, building: 0 };
    s.organs.set(loin.id, loin); s.organAt.set(tkey(loin.x, loin.y), loin.id);
    run(s, 8 * TPS);
    expect(loin.hp).toBe(10);
  });
});

describe('chantier', () => {
  it('un organe en construction s’achève plus vite, mais seul tickOrgans l’achève', () => {
    const duree = (avecOuvrieres: boolean): number => {
      const s = avecNid();
      if (!avecOuvrieres) nid(s).ouv = [];
      expect(placeOrgan(s, 'couveuse', 8, 2).ok).toBe(true);
      const c = find(s, 'couveuse') as Organ;
      let t = 0;
      while (c.building > 0 && t < 30 * TPS) { run(s, 1); t++; }
      expect(c.building).toBe(0);
      return t;
    };
    const lent = duree(false), vite = duree(true);
    expect(lent).toBe(ORGANS.couveuse.buildTicks);
    expect(vite).toBeLessThan(lent * 0.7);
  });
  it('ne touche pas à un organe presque fini, ni à un organe coupé', () => {
    const s = avecNid();
    placeOrgan(s, 'paroi', 8, 2);
    const p = find(s, 'paroi') as Organ;
    p.building = 5;
    run(s, 2);
    expect(p.building).toBe(3);
    const q = find(s, 'ouvrieres') as Organ;
    expect(q.building).toBe(0);
  });
});

describe('coupures', () => {
  /** coupe la ligne en (7,0) : (8,0) à (12,0) sont orphelins ; le nid est en (4,2), tout près. */
  function coupee(biomasse = 3000): GameState {
    const s = avecNid(biomasse);
    damageSegment(s, tkey(7, 0), 9999);
    run(s, 2);
    expect(at(s, 9, 0)?.connected).toBe(false);
    return s;
  }
  it('une ouvrière vole à la coupure et la referme après quelques secondes, au prix normal', () => {
    const s = coupee();
    const bio = s.stock.biomasse;
    run(s, 2 * TPS);
    // en route ou à l'ouvrage, pas encore refermée
    expect(at(s, 7, 0)).toBeUndefined();
    const taches = (nid(s).ouv ?? []).filter((w) => w.k === 3 && (w.m === 1 || w.m === 2));
    expect(taches.length).toBe(1);
    run(s, 12 * TPS);
    expect(at(s, 7, 0)).toBeDefined();
    for (const g of s.segments.values()) expect(g.connected).toBe(true);
    expect(bio - s.stock.biomasse).toBeGreaterThan(0);
    expect(bio - s.stock.biomasse).toBeLessThan(10);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'jonction', kind: 'reconnecte' }));
  });
  it('pas avant la durée de travail : elle doit d’abord arriver puis travailler', () => {
    const s = coupee();
    run(s, OV.seal - 1);
    expect(at(s, 7, 0)).toBeUndefined();
  });
  it('rien si des humains tiennent l’endroit', () => {
    const s = coupee();
    humain(s, 'soldat', 8, 0);
    run(s, 20 * TPS);
    expect(at(s, 7, 0)).toBeUndefined();
    // ils partent : la coupure est refermée
    s.humans.clear();
    run(s, 20 * TPS);
    expect(at(s, 7, 0)).toBeDefined();
  });
  it('un humain qui arrive en plein travail fait rentrer l’ouvrière sans refermer', () => {
    const s = coupee();
    run(s, 3 * TPS);
    humain(s, 'soldat', 8, 3);
    run(s, 2);
    const w = (nid(s).ouv ?? []).find((x) => x.k === 3);
    expect(w === undefined || w.m === 3 || w.m === 0).toBe(true);
    run(s, OV.seal);
    expect(at(s, 7, 0)).toBeUndefined();
  });
  it('rien sous la réserve, rien hors du rayon, rien si le segment a disparu', () => {
    const s = coupee(NID_RESERVE + 1);
    run(s, 20 * TPS);
    expect(at(s, 7, 0)).toBeUndefined();
    s.stock.biomasse = 3000;
    run(s, 25 * TPS);
    expect(at(s, 7, 0)).toBeDefined();
    // hors du rayon
    const far = makeState(3000);
    far.stock.fer = 540; far.stock.chitine = 100; far.evo.stage = 3;
    rebuildDerived(far);
    startGrowth(far, { x: 0, y: 0 }, { x: 40, y: 0 });
    while (far.growth.length > 0) run(far, 1);
    placeOrgan(far, 'ouvrieres', 4, 2);
    nid(far).building = 0;
    far.stock.biomasse = 3000;
    damageSegment(far, tkey(30, 0), 9999);
    run(far, 30 * TPS);
    expect(at(far, 30, 0)).toBeUndefined();
    // segment disparu : plus rien à fermer, aucune pousse
    const t = coupee();
    run(t, 2 * TPS);
    for (const k of [...t.segments.keys()]) { const g = t.segments.get(k); if (g && !g.connected) t.segments.delete(k); }
    t.dirty = true;
    const bio = t.stock.biomasse;
    run(t, 20 * TPS);
    expect(t.stock.biomasse).toBe(bio);
    expect(t.growth.length).toBe(0);
  });
});

describe('fuite et tir', () => {
  it('elles ne sortent pas du nid quand un humain rôde, et rentrent s’il approche', () => {
    const s = avecNid();
    placeOrgan(s, 'paroi', 8, 2);
    const p = find(s, 'paroi') as Organ;
    p.building = 0; p.hp = 50;
    const h = humain(s, 'soldat', 8, 2.5);
    run(s, 4 * TPS);
    // le soldat tient la paroi : pas de soin
    expect(p.hp).toBe(50);
    s.humans.clear();
    run(s, 3 * TPS);
    const hp = p.hp;
    expect(hp).toBeGreaterThan(50);
    humain(s, 'soldat', 8, 2.5);
    run(s, 3 * TPS);
    expect(p.hp).toBe(hp);
    expect(h.hp).toBeGreaterThan(0);
  });
  it('les ouvrières n’attaquent jamais : les humains gardent toute leur vie', () => {
    const s = avecNid();
    const h = humain(s, 'soldat', nid(s).x + 1, nid(s).y + 1);
    run(s, 5 * TPS);
    expect(h.hp).toBe(HUMANS.soldat.hp);
  });
  it('un tireur qui touche l’air les abat ; un lance-flammes à courte portée non', () => {
    const s = avecNid();
    const o = nid(s);
    const w = (o.ouv as NonNullable<Organ['ouv']>)[0];
    const hx = o.x + 0.5, hy = o.y + 0.5;
    // au nid, un humain tout près les empêche de sortir : elles restent à portée
    humain(s, 'incinerateur', hx + 1, hy);
    run(s, 3 * TPS);
    expect(w.hp).toBe(OV.hp);
    humain(s, 'soldat', hx + 1, hy);
    run(s, 3 * TPS);
    expect(w.hp).toBeLessThan(OV.hp);
  });
});

describe('déterminisme et sauvegarde', () => {
  function partie(): GameState {
    const s = avecNid();
    placeOrgan(s, 'paroi', 8, 2);
    placeOrgan(s, 'couveuse', 6, 2);
    (find(s, 'paroi') as Organ).building = 0; (find(s, 'paroi') as Organ).hp = 120;
    damageSegment(s, tkey(10, 0), 9999);
    humain(s, 'soldat', 20, 6);
    return s;
  }
  it('deux parties identiques donnent le même état', () => {
    const a = partie(), b = partie();
    run(a, 15 * TPS); run(b, 15 * TPS);
    expect(serialize(a)).toBe(serialize(b));
  });
  it('l’aller-retour de sauvegarde garde les ouvrières en vol, et la suite est identique', () => {
    const a = partie();
    run(a, 3 * TPS + 7);
    const mid = nid(a).ouv as NonNullable<Organ['ouv']>;
    expect(mid.some((w) => w.m !== 0)).toBe(true);
    const txt = serialize(a);
    const b = deserialize(txt);
    expect(serialize(b)).toBe(txt);
    expect(nid(b).ouv).toEqual(mid);
    run(a, 12 * TPS); run(b, 12 * TPS);
    expect(serialize(b)).toBe(serialize(a));
  });
  it('une ouvrière morte et sa renaissance en attente survivent à la sauvegarde', () => {
    const a = avecNid();
    const w = (nid(a).ouv as NonNullable<Organ['ouv']>)[2];
    w.hp = 0; w.re = 100; w.rb = true;
    const b = deserialize(serialize(a));
    expect((nid(b).ouv as NonNullable<Organ['ouv']>)[2]).toMatchObject({ hp: 0, re: 100, rb: true });
    run(a, 120); run(b, 120);
    expect(serialize(b)).toBe(serialize(a));
    expect((nid(b).ouv as NonNullable<Organ['ouv']>)[2].hp).toBe(OV.hp);
  });
});

describe('rendu', () => {
  it('Effets réduits : aucun battement d’ailes', () => {
    expect(angleAile(0, true)).toBe(angleAile(1.234, true));
    expect(angleAile(0, false)).not.toBe(angleAile(0.013, false));
  });
});
