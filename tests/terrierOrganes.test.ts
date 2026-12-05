// terrier et nuée côté organes : pose, éclosions, prix, délais, plafonds, sauvegarde, déterminisme.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { BROOD_RESERVE, CREATURES, ORGANS } from '../src/content/content';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Human, Organ, OrganId } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld } from './_fauxMonde';

function monde(stade = 3): GameState {
  const s = makeState(100000);
  s.stock.fer = 1000; s.stock.methane = 5000; s.stock.chitine = 5000; s.stock.or = 5000;
  s.evo.stage = stade;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function pose(s: GameState, type: OrganId, x: number, y: number): Organ {
  expect(placeOrgan(s, type, x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const tic = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };
const types = (s: GameState): string[] => [...s.creatures.values()].map((c) => c.type);

beforeEach(() => resetWorld());

describe('terrier', () => {
  it('se pose au stade 3 seulement, au prix annoncé', () => {
    const s2 = monde(2);
    expect(placeOrgan(s2, 'terrier', 5, 2).ok).toBe(false);
    const s = monde();
    const bio = s.stock.biomasse, chit = s.stock.chitine;
    expect(placeOrgan(s, 'terrier', 5, 2).ok).toBe(true);
    expect(bio - s.stock.biomasse).toBe(ORGANS.terrier.cost.biomasse);
    expect(chit - s.stock.chitine).toBe(ORGANS.terrier.cost.chitine);
  });
  it('fait éclore des fouisseuses à leur prix, puis des bombes sur consigne, plus lentement', () => {
    const s = monde();
    const o = pose(s, 'terrier', 5, 2);
    tic(s);
    expect(types(s)).toEqual(['fouisseuse']);
    expect(s.creatures.values().next().value!.home).toBe(o.id);
    expect(o.cooldown).toBe(ORGANS.terrier.spawnTicks); // délai de la fouisseuse
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'bombe', posture: 'chasse' }).ok).toBe(true);
    const bio = s.stock.biomasse, chit = s.stock.chitine;
    o.cooldown = 0; tic(s);
    expect(types(s)).toEqual(['fouisseuse', 'bombe']);
    expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.bombe.cost!.biomasse as number, 6);
    expect(chit - s.stock.chitine).toBeCloseTo(CREATURES.bombe.cost!.chitine as number, 6);
    expect(o.cooldown).toBe(CREATURES.bombe.hatchTicks); // « lente à éclore »
    expect(CREATURES.bombe.hatchTicks!).toBeGreaterThan(ORGANS.terrier.spawnTicks!);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'moucheron' }).ok).toBe(false); // pas de nuée au terrier
  });
  it('garde sa nichée : au plus 4 créatures par terrier', () => {
    const s = monde();
    const o = pose(s, 'terrier', 5, 2);
    for (let i = 0; i < 10; i++) { o.cooldown = 0; tic(s); }
    expect(s.creatures.size).toBe(ORGANS.terrier.brood);
  });
  it('respecte la réserve de biomasse : rien n\'éclôt en dessous', () => {
    const s = monde();
    const o = pose(s, 'terrier', 5, 2);
    s.stock.biomasse = BROOD_RESERVE + (CREATURES.fouisseuse.cost!.biomasse as number) - 1;
    o.cooldown = 0; tic(s);
    expect(s.creatures.size).toBe(0);
  });
});

describe('nuée de la ruche', () => {
  it('lâche de 8 à 12 moucherons d\'un coup, pour un seul prix, avec une annonce', () => {
    const tailles = new Set<number>();
    for (let graine = 1; graine <= 40; graine++) {
      const s = monde();
      s.rng = graine * 7919;
      const o = pose(s, 'ruche', 5, 2);
      expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'moucheron' }).ok).toBe(true);
      const bio = s.stock.biomasse;
      o.cooldown = 0; tic(s);
      const n = s.creatures.size;
      expect(n).toBeGreaterThanOrEqual(8);
      expect(n).toBeLessThanOrEqual(12);
      tailles.add(n);
      expect(types(s).every((t) => t === 'moucheron')).toBe(true);
      expect(bio - s.stock.biomasse).toBeCloseTo(CREATURES.moucheron.cost!.biomasse as number, 6);
      const ev = s.events.filter((e) => e.type === 'nuee');
      expect(ev).toHaveLength(1);
      expect(ev[0]).toMatchObject({ type: 'nuee', n });
      expect(o.cooldown).toBe(CREATURES.moucheron.hatchTicks);
      // en couronne autour de la ruche, tous rattachés à elle
      for (const c of s.creatures.values()) { expect(c.home).toBe(o.id); expect(Math.hypot(c.x - 5.5, c.y - 2.5)).toBeLessThan(1.3); }
    }
    expect(tailles.size).toBeGreaterThan(2); // la taille varie vraiment
  });
  it('une nouvelle nuée attend que la précédente soit éclaircie', () => {
    const s = monde();
    const o = pose(s, 'ruche', 5, 2);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'moucheron' });
    o.cooldown = 0; tic(s);
    const n0 = s.creatures.size;
    o.cooldown = 0; tic(s);
    expect(s.creatures.size).toBe(n0); // encore trop nombreux
    // on en retire jusqu'à ce qu'il en reste peu : la ruche en refait
    const ids = [...s.creatures.keys()];
    for (const id of ids.slice(0, ids.length - 2)) s.creatures.delete(id);
    o.cooldown = 0; tic(s);
    expect(s.creatures.size).toBeGreaterThanOrEqual(2 + 8);
  });
  it('les moucherons ne comptent pas dans la nichée : la ruche peut encore faire éclore ses libellules', () => {
    const s = monde();
    const o = pose(s, 'ruche', 5, 2);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'moucheron' });
    o.cooldown = 0; tic(s);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'libellule' });
    o.cooldown = 0; tic(s);
    expect(types(s).filter((t) => t === 'libellule')).toHaveLength(1);
  });
  it('plafond : pas plus de 36 moucherons en vie, toutes ruches confondues', () => {
    const s = monde();
    const a = pose(s, 'ruche', 5, 2), b = pose(s, 'ruche', 7, 2);
    applyCommand(s, { type: 'consigne', id: a.id, hatch: 'moucheron' });
    applyCommand(s, { type: 'consigne', id: b.id, hatch: 'moucheron' });
    const cap = CREATURES.moucheron.cap as number;
    for (let i = 0; i < 20; i++) {
      a.cooldown = 0; b.cooldown = 0;
      tic(s);
      expect(s.creatures.size).toBeLessThanOrEqual(cap);
    }
    // une ruche dont la nuée est éclaircie ne dépasse toujours pas le plafond
    const mine = [...s.creatures.values()].filter((c) => c.home === a.id);
    for (const c of mine.slice(0, mine.length - 1)) s.creatures.delete(c.id);
    for (let i = 0; i < 5; i++) { a.cooldown = 0; b.cooldown = 0; tic(s); expect(s.creatures.size).toBeLessThanOrEqual(cap); }
  });
  it('rien n\'éclôt sous la réserve de biomasse', () => {
    const s = monde();
    const o = pose(s, 'ruche', 5, 2);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'moucheron' });
    s.stock.biomasse = BROOD_RESERVE + (CREATURES.moucheron.cost!.biomasse as number) - 1;
    o.cooldown = 0; tic(s);
    expect(s.creatures.size).toBe(0);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('aller-retour : terrier, ruche en nuée, fouisseuse sous terre, bombe à la mèche allumée, humain ralenti', () => {
    const s = monde();
    const t = pose(s, 'terrier', 5, 2);
    const r = pose(s, 'ruche', 8, 2);
    applyCommand(s, { type: 'consigne', id: t.id, hatch: 'bombe', posture: 'siege' });
    applyCommand(s, { type: 'consigne', id: r.id, hatch: 'moucheron', posture: 'garde' });
    t.cooldown = 0; r.cooldown = 0; tic(s);
    const f = [...s.creatures.values()].find((c) => c.type === 'moucheron')!;
    f.type = 'fouisseuse'; f.burrow = true; f.ambush = true;
    const b = [...s.creatures.values()].find((c) => c.type === 'bombe')!;
    b.fuse = 7;
    const h: Human = { id: s.nextId++, type: 'soldat', x: 20, y: 1, hp: 30, maxHp: 35, cooldown: 3, retarget: 2, target: null, slow: 55 };
    s.humans.set(h.id, h);
    const txt = serialize(s);
    const rr = deserialize(txt);
    expect(serialize(rr)).toBe(txt);
    expect(rr.organs.get(t.id)).toMatchObject({ type: 'terrier', hatch: 'bombe', posture: 'siege' });
    expect(rr.organs.get(r.id)).toMatchObject({ type: 'ruche', hatch: 'moucheron', posture: 'garde' });
    expect(rr.creatures.get(f.id)).toMatchObject({ type: 'fouisseuse', burrow: true, ambush: true });
    expect(rr.creatures.get(b.id)).toMatchObject({ type: 'bombe', fuse: 7 });
    expect(rr.humans.get(h.id)).toMatchObject({ slow: 55 });
    // les compteurs de la nuée tiennent après rechargement : trop de moucherons vivants, pas de nouvelle nuée
    const n = [...rr.creatures.values()].filter((c) => c.type === 'moucheron').length;
    const r2 = rr.organs.get(r.id) as Organ;
    r2.cooldown = 0; tickOrgans(rr);
    expect([...rr.creatures.values()].filter((c) => c.type === 'moucheron').length).toBe(n);
  });
  it('déterminisme : même partie, même état', () => {
    const jouer = (): string => {
      const s = monde();
      const t = pose(s, 'terrier', 5, 2);
      const r = pose(s, 'ruche', 8, 2);
      applyCommand(s, { type: 'consigne', id: r.id, hatch: 'moucheron' });
      for (let i = 0; i < 40 * TPS; i++) {
        if (i % 90 === 0) { t.cooldown = 0; applyCommand(s, { type: 'consigne', id: t.id, hatch: (i / 90) % 2 ? 'bombe' : 'fouisseuse' }); }
        if (i % 200 === 0) r.cooldown = 0;
        tic(s);
      }
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });
});
