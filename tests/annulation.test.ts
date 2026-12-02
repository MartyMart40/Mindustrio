/**
 * Droit à l'erreur (voir ANNULATION) : annuler une pousse en cours ou récente, retrait
 * remboursé en entier d'un organe frais ou de segments jeunes. Jamais de biomasse créée.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));
vi.mock('../src/sim/combat', async () => await import('./_fauxMonde'));

import { ANNULATION, HEALING, ORGANS, TENTACLE } from '../src/content/content';
import { damageOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import {
  annulable, apercuAnnulation, cancelGrowth, damageSegment, rebuildDerived, removeAt, startGrowth, tickTentacles,
} from '../src/sim/tentacles';
import type { GameState } from '../src/sim/types';
import { NodeKind, TPS, tkey } from '../src/sim/types';
import { makeState, resetWorld, setNode } from './_fauxMonde';

const HEAL_PER_SEC = HEALING.perSec;
beforeEach(() => { HEALING.perSec = 0; resetWorld(); });
afterEach(() => { HEALING.perSec = HEAL_PER_SEC; });

const W = ANNULATION.windowTicks;
const TILE = TENTACLE.cost.biomasse as number;

function run(state: GameState, n: number): void {
  for (let i = 0; i < n; i++) { state.tick++; tickTentacles(state); }
}
function fresh(bio = 1000): GameState {
  const s = makeState(bio);
  rebuildDerived(s);
  return s;
}
/** Lance une pousse et renvoie son id. */
function launch(s: GameState, from: { x: number; y: number }, to: { x: number; y: number }): number {
  expect(startGrowth(s, from, to).ok).toBe(true);
  return s.growth[s.growth.length - 1].id;
}
function finish(s: GameState): void {
  let guard = 0;
  while (s.growth.length > 0 && guard++ < 5000) run(s, 1);
}
/** Le réseau reste un arbre : chaque segment remonte au cerveau, sans cycle, et rien n'est orphelin. */
function expectTree(s: GameState): void {
  for (const g of s.segments.values()) {
    let k = tkey(g.x, g.y), n = 0;
    while (k !== -1) {
      const c = s.segments.get(k);
      expect(c).toBeDefined();
      k = (c as { parent: number }).parent;
      expect(++n).toBeLessThanOrEqual(s.segments.size);
    }
    expect(g.connected).toBe(true);
  }
}

describe('annulerPousse', () => {
  it('une pousse en cours est annulée : tout est rendu, rien ne reste', () => {
    const s = fresh();
    const id = launch(s, { x: 0, y: 0 }, { x: 12, y: 0 });
    expect(s.stock.biomasse).toBe(1000 - 11 * TILE);
    run(s, TENTACLE.growTicks * 4 + 2);
    expect(s.segments.size).toBe(4);
    expect(annulable(s, { pousse: id })).toBe(W / TPS);
    expect(cancelGrowth(s, id).ok).toBe(true);
    expect(s.stock.biomasse).toBe(1000);
    expect(s.segments.size).toBe(0);
    expect(s.growth.length).toBe(0);
    expect(s.tapis.has(tkey(5, 0))).toBe(false);
    expect(s.events).toContainEqual({ type: 'annule', kind: 'pousse', x: 5, y: 0, rendu: { biomasse: 11 * TILE }, segments: 4 });
    expect(cancelGrowth(s, id)).toEqual({ ok: false, reason: 'Aucune pousse récente ici.' });
  });

  it("par la commande, désignée par une tuile encore à pousser ou par le bout, puis refusée passé le délai", () => {
    const s = fresh();
    launch(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    run(s, 2);
    expect(applyCommand(s, { type: 'annulerPousse', x: 7, y: 0 }).ok).toBe(true); // tuile pas encore poussée
    expect(s.stock.biomasse).toBe(1000);

    launch(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    finish(s);
    run(s, W - 10);
    const left = annulable(s, { x: 8, y: 0 });
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(1);
    run(s, 10);
    expect(annulable(s, { x: 8, y: 0 })).toBe(0);
    const r = applyCommand(s, { type: 'annulerPousse', x: 8, y: 0 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Trop tard/);
    expect(s.segments.size).toBe(7);
    expect(applyCommand(s, { type: 'annulerPousse', x: 30, y: 30 })).toEqual({ ok: false, reason: 'Aucune pousse récente ici.' });
  });

  it('une jeune branche qui part de la pousse s’en va avec elle ; une branche ancienne bloque', () => {
    const s = fresh();
    const a = launch(s, { x: 0, y: 0 }, { x: 10, y: 0 });
    finish(s);
    launch(s, { x: 5, y: 0 }, { x: 5, y: 6 });
    run(s, TENTACLE.growTicks * 3 + 1); // b pousse encore
    const before = s.stock.biomasse;
    expect(apercuAnnulation(s, { pousse: a })).toMatchObject({ ok: true, rendu: { biomasse: (9 + 3) * TILE } });
    expect(cancelGrowth(s, a).ok).toBe(true);
    expect(s.segments.size).toBe(0);
    run(s, 2); // la pousse b s'arrête faute de support : son reste est rendu
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBe(1000);
    expect(before).toBe(1000 - 9 * TILE - 6 * TILE);

    // une branche plus ancienne tient à la pousse : refus, rien ne bouge
    const t = fresh();
    launch(t, { x: 0, y: 0 }, { x: 10, y: 0 });
    finish(t);
    run(t, W);
    const c = launch(t, { x: 10, y: 0 }, { x: 10, y: 5 });
    finish(t);
    expect(cancelGrowth(t, c).ok).toBe(true); // la jeune, oui
    expectTree(t);
    expect(t.segments.size).toBe(9);
  });

  it('un pont qui a rebranché une branche ancienne ne s’annule pas (pas d’orphelin)', () => {
    const s = fresh(5000);
    launch(s, { x: 0, y: 0 }, { x: 14, y: 0 });
    finish(s);
    run(s, W);
    damageSegment(s, tkey(8, 0), 1e9); // coupure : 9..14 dépérissent
    run(s, 1);
    expect(s.segments.get(tkey(9, 0))!.connected).toBe(false);
    const bridge = launch(s, { x: 7, y: 0 }, { x: 9, y: 0 }); // repousse en (8,0), rebranche 9..14
    finish(s);
    expect(s.segments.get(tkey(14, 0))!.connected).toBe(true);
    const r = cancelGrowth(s, bridge);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/branche plus ancienne/);
    expectTree(s);
    expect(s.segments.size).toBe(13);
  });

  it('une pousse coupée par les humains s’annule : seuls les segments encore là sont rendus', () => {
    const s = fresh();
    const id = launch(s, { x: 0, y: 0 }, { x: 10, y: 0 });
    finish(s);
    damageSegment(s, tkey(6, 0), 1e9);
    run(s, 1);
    expect(cancelGrowth(s, id).ok).toBe(true);
    expect(s.segments.size).toBe(0);
    expect(s.stock.biomasse).toBe(1000 - TILE); // le segment détruit n'est pas rendu
  });

  it('un organe greffé bloque ; une fois détruit, sa cicatrice part avec la pousse', () => {
    const s = fresh();
    const id = launch(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    finish(s);
    expect(placeOrgan(s, 'nodule', 5, 0).ok).toBe(true);
    const r = cancelGrowth(s, id);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/organe est greffé/);
    const o = [...s.organs.values()][0];
    damageOrgan(s, o.id, 1e9);
    s.scars.push({ type: 'epine', x: 3, y: 3 }); // une cicatrice ailleurs reste
    expect(s.scars.some((c) => c.x === 5 && c.y === 0)).toBe(true);
    const bio = s.stock.biomasse;
    expect(cancelGrowth(s, id).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio + 7 * TILE);
    expect(s.scars).toEqual([{ type: 'epine', x: 3, y: 3 }]);
  });

  it('les pousses des nodules ne s’annulent pas, mais un segment automatique jeune retiré rend ce qu’il a coûté', () => {
    const s = fresh();
    launch(s, { x: 0, y: 0 }, { x: 4, y: 0 });
    finish(s);
    expect(startGrowth(s, { x: 4, y: 0 }, { x: 4, y: 5 }, 999).ok).toBe(true); // pousse d'un nodule
    const nod = s.growth[0].id;
    run(s, 2);
    expect(cancelGrowth(s, nod).reason).toMatch(/nodule ou nid/);
    finish(s);
    expect(s.segments.get(tkey(4, 5))!.auto).toBe(true);
    expect(cancelGrowth(s, undefined, 4, 5).reason).toMatch(/nodule/);
    expect(annulable(s, { x: 4, y: 5 })).toBe(0);
    const bio = s.stock.biomasse;
    expect(removeAt(s, 4, 3).ok).toBe(true); // 4,3 4,4 4,5
    expect(s.stock.biomasse).toBe(bio + 3 * TILE);
    expect(s.events).toContainEqual({ type: 'annule', kind: 'segments', x: 4, y: 3, rendu: { biomasse: 3 * TILE }, segments: 3 });
    expectTree(s);
  });
});

describe('avec un vrai nodule', () => {
  it('le nodule greffé protège la pousse ; retiré frais, la pousse et ses branches automatiques jeunes partent sans gain', () => {
    const s = fresh(2000);
    const trunk = launch(s, { x: 0, y: 0 }, { x: 10, y: 0 });
    finish(s);
    expect(placeOrgan(s, 'nodule', 8, 0).ok).toBe(true);
    for (const [x, y] of [[8, 4], [12, 3]]) setNode(x, y, NodeKind.Arbre, 50);
    const step = (n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickTentacles(s); tickOrgans(s); } };
    let guard = 0;
    while (![...s.segments.values()].some((g) => g.auto) && guard++ < 20 * TPS) step(1);
    expect([...s.segments.values()].some((g) => g.auto)).toBe(true);
    expect(cancelGrowth(s, trunk).reason).toMatch(/organe est greffé/);
    const nod = [...s.organs.values()][0];
    expect(removeAt(s, nod.x, nod.y).ok).toBe(true); // frais : 100 %
    const r = cancelGrowth(s, trunk);
    expect(r.ok).toBe(true);
    expect(s.segments.size).toBe(0);
    step(TPS);
    expectTree(s);
    expect(s.growth.length).toBe(0);
    expect(s.stock.biomasse).toBeLessThanOrEqual(2000 + s.stats.absorbed.biomasse + 1e-9);
  });
});

describe('retrait remboursé', () => {
  it('un organe frais rend 100 %, puis la part habituelle', () => {
    const s = fresh();
    launch(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    finish(s);
    expect(placeOrgan(s, 'epine', 4, 2).ok).toBe(true);
    const o = [...s.organs.values()][0];
    const cost = ORGANS.epine.cost.biomasse as number;
    expect(annulable(s, { organe: o.id })).toBe(W / TPS);
    expect(apercuAnnulation(s, { x: 4, y: 2 })).toMatchObject({ ok: true, kind: 'organe', rendu: { biomasse: cost } });
    let bio = s.stock.biomasse;
    expect(removeAt(s, 4, 2).ok).toBe(true);
    expect(s.stock.biomasse).toBe(bio + cost);
    expect(s.events).toContainEqual({ type: 'annule', kind: 'organe', x: 4, y: 2, rendu: { biomasse: cost }, segments: 0 });

    placeOrgan(s, 'epine', 4, 2);
    run(s, W);
    expect(annulable(s, { x: 4, y: 2 })).toBe(0);
    bio = s.stock.biomasse;
    removeAt(s, 4, 2);
    expect(s.stock.biomasse).toBe(bio + cost * ANNULATION.removeShare);
  });

  it('un tentacule retiré rend la pousse de ses segments jeunes seulement', () => {
    const s = fresh();
    launch(s, { x: 0, y: 0 }, { x: 6, y: 0 });
    finish(s);
    run(s, W);
    launch(s, { x: 6, y: 0 }, { x: 10, y: 0 });
    finish(s);
    const bio = s.stock.biomasse;
    expect(removeAt(s, 4, 0).ok).toBe(true); // 4..6 vieux, 7..10 jeunes
    expect(s.stock.biomasse).toBe(bio + 4 * TILE);
    expect(s.young?.size ?? 0).toBe(0);
  });
});

describe('aucun gain exploitable', () => {
  it('poser, annuler, reposer, retirer : la biomasse ne dépasse jamais le départ', () => {
    const s = fresh(2000);
    let r = 7;
    const rnd = (n: number): number => { r = (r * 1103515245 + 12345) % 2147483648; return r % n; };
    for (let i = 0; i < 300; i++) {
      const roll = rnd(10);
      if (roll < 4) {
        const segs = [...s.segments.values()];
        const from = segs.length > 0 && rnd(2) === 0 ? segs[rnd(segs.length)] : { x: 0, y: 0 };
        startGrowth(s, from, { x: rnd(30) - 15, y: rnd(30) - 15 });
        // une évolution qui change le prix entre la pose et l'annulation ne rend pas plus que payé
        if (rnd(5) === 0) s.evo.mods.growthCost = [0.5, 1, 2][rnd(3)];
      } else if (roll < 6) {
        const j = s.growth.length > 0 ? s.growth[rnd(s.growth.length)].id : rnd(s.nextId + 1);
        cancelGrowth(s, j);
      } else if (roll < 7) {
        const segs = [...s.segments.values()];
        if (segs.length > 0) { const g = segs[rnd(segs.length)]; cancelGrowth(s, undefined, g.x, g.y); }
      } else if (roll < 8) {
        const segs = [...s.segments.values()];
        if (segs.length > 0) { const g = segs[rnd(segs.length)]; placeOrgan(s, 'epine', g.x + 1, g.y + 2); }
      } else if (roll < 9) {
        const segs = [...s.segments.values()];
        if (segs.length > 0) { const g = segs[rnd(segs.length)]; removeAt(s, g.x, g.y); }
        const os = [...s.organs.values()];
        if (os.length > 0) { const o = os[rnd(os.length)]; removeAt(s, o.x, o.y); }
      }
      run(s, rnd(3) === 0 ? rnd(W + 60) : rnd(20));
      expect(s.stock.biomasse).toBeLessThanOrEqual(2000 + 1e-9);
      for (const g of s.segments.values()) if (g.connected) expect(s.segments.has(g.parent) || g.parent === -1).toBe(true);
    }
    // tout retirer : jamais plus que le départ
    finish(s);
    for (const o of [...s.organs.values()]) removeAt(s, o.x, o.y);
    for (const g of [...s.segments.values()]) if (s.segments.has(tkey(g.x, g.y))) removeAt(s, g.x, g.y);
    expect(s.stock.biomasse).toBeLessThanOrEqual(2000 + 1e-9);
  });

  it('cycle poser / annuler / poser : exactement le départ, jamais plus', () => {
    const s = fresh(600);
    launch(s, { x: 0, y: 0 }, { x: 0, y: -6 }); // un tapis permanent pour l'organe
    finish(s);
    run(s, W + 30); // plus annulable
    s.stock.biomasse = 500;
    for (let i = 0; i < 40; i++) {
      const id = launch(s, { x: 0, y: 0 }, { x: 6 + (i % 7), y: (i % 3) - 1 });
      run(s, (i * 13) % 90);
      expect(cancelGrowth(s, id).ok).toBe(true);
      expect(s.stock.biomasse).toBe(500);
      expect(placeOrgan(s, 'epine', 2, -4).ok).toBe(true);
      expect(removeAt(s, 2, -4).ok).toBe(true);
      expect(s.stock.biomasse).toBe(500);
    }
  });
});

describe('sauvegarde', () => {
  it('aller-retour : la jeunesse des segments et des organes est gardée', () => {
    const s = fresh();
    const id = launch(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    run(s, TENTACLE.growTicks * 3 + 1);
    const t = deserialize(serialize(s));
    expect(t.young).toBeInstanceOf(Map);
    expect(t.young!.size).toBe(3);
    expect(t.growth[0].mult).toBe(1);
    expect(cancelGrowth(t, id).ok).toBe(true);
    expect(t.stock.biomasse).toBe(1000);
  });

  it('une ancienne sauvegarde (sans young, born ni mult) se charge : rien n’y est annulable', () => {
    const s = fresh();
    launch(s, { x: 0, y: 0 }, { x: 8, y: 0 });
    finish(s);
    placeOrgan(s, 'epine', 4, 2);
    const raw = JSON.parse(serialize(s));
    delete raw.young;
    for (const [, o] of raw.organs.v) delete o.born;
    const t = deserialize(JSON.stringify(raw));
    expect(t.young).toBeUndefined();
    expect(annulable(t, { x: 8, y: 0 })).toBe(0);
    expect(annulable(t, { x: 4, y: 2 })).toBe(0);
    const bio = t.stock.biomasse;
    removeAt(t, 4, 2);
    expect(t.stock.biomasse).toBe(bio + (ORGANS.epine.cost.biomasse as number) * ANNULATION.removeShare);
    removeAt(t, 3, 0);
    expect(t.stock.biomasse).toBe(bio + (ORGANS.epine.cost.biomasse as number) * ANNULATION.removeShare);
    // et une pousse lancée depuis une sauvegarde sans mult rend au prix courant
    const raw2 = JSON.parse(serialize(s));
    s.growth.length = 0;
    const u = deserialize(JSON.stringify(raw2));
    const jid = launch(u, { x: 0, y: 0 }, { x: 0, y: 6 });
    delete u.growth[0].mult;
    expect(cancelGrowth(u, jid).ok).toBe(true);
    expect(u.stock.biomasse).toBe(raw2.stock.biomasse);
  });
});
