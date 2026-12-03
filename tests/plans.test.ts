/** Plans à coller, partie sim : fonctions pures de src/sim/plans.ts. */
import { describe, expect, it } from 'vitest';
import { ORGANS } from '../src/content/content';
import { createGame, applyCommand, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { PLANS, capturerPlan, planColler, reglagesDuPlan } from '../src/sim/plans';
import type { PlanItem } from '../src/sim/plans';
import type { GameState, Organ, OrganId } from '../src/sim/types';
import { tkey } from '../src/sim/types';

let nextId = 9000;
function addOrgan(s: GameState, type: OrganId, x: number, y: number, extra: Partial<Organ> = {}): Organ {
  const o = { id: nextId++, type, x, y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0, ...extra } as Organ;
  s.organs.set(o.id, o);
  s.organAt.set(tkey(x, y), o.id);
  return o;
}
/** Partie de graine 7, grand tapis autour du cerveau, stock confortable. */
function partie(): GameState {
  const s = createGame(7);
  for (let y = -40; y <= 40; y++) for (let x = -40; x <= 40; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
  s.evo.stage = 4;
  s.stock.biomasse = 2000;
  s.stock.fer = 500;
  s.stock.chitine = 200;
  s.stock.or = 200;
  return s;
}
/** Un coin de tapis loin du cerveau, sans organe, pour y poser ou y capturer. */
function coin(s: GameState): { x: number; y: number } { return { x: s.brain.x + 15, y: s.brain.y + 15 }; }

describe('capturerPlan', () => {
  it('met l’ancre en premier, exclut les organes à 4 tuiles et les organes en ligne', () => {
    const s = partie();
    const c = coin(s);
    const a = addOrgan(s, 'epine', c.x, c.y);
    addOrgan(s, 'paroi', c.x + 1, c.y);
    addOrgan(s, 'paroi', c.x + 4, c.y);
    addOrgan(s, 'cracheur', c.x, c.y + 3);
    const ligne = (Object.keys(ORGANS) as OrganId[]).find((o) => ORGANS[o].place === 'ligne') as OrganId;
    addOrgan(s, ligne, c.x - 1, c.y);
    const p = capturerPlan(s, a.id);
    expect(p[0]).toEqual({ organ: 'epine', dx: 0, dy: 0 });
    expect(p.length).toBe(3);
    expect(p.some((i) => i.dx === 4)).toBe(false);
    expect(p.some((i) => i.organ === ligne)).toBe(false);
  });

  it('coupe à 12 items, ancre incluse', () => {
    const s = partie();
    const c = coin(s);
    const a = addOrgan(s, 'epine', c.x, c.y);
    let n = 0;
    for (let dy = -2; dy <= 2 && n < 15; dy++) for (let dx = -2; dx <= 2 && n < 15; dx++) if (dx || dy) { addOrgan(s, 'paroi', c.x + dx, c.y + dy); n++; }
    const p = capturerPlan(s, a.id);
    expect(p.length).toBe(PLANS.maxItems);
    expect(p[0]).toEqual({ organ: 'epine', dx: 0, dy: 0 });
  });

  it('copie rate et posture, sans clé undefined', () => {
    const s = partie();
    const c = coin(s);
    const a = addOrgan(s, 'digesteur', c.x, c.y, { rate: 1.5 });
    addOrgan(s, 'couveuse', c.x + 2, c.y, { posture: 'garde', hatch: 'rampant' });
    addOrgan(s, 'paroi', c.x, c.y + 1);
    const p = capturerPlan(s, a.id);
    expect(p[0].rate).toBe(1.5);
    const cv = p.find((i) => i.organ === 'couveuse') as PlanItem;
    expect(cv.posture).toBe('garde');
    expect(cv.hatch).toBe('rampant');
    for (const i of p) for (const k of Object.keys(i)) expect((i as unknown as Record<string, unknown>)[k]).not.toBeUndefined();
    const paroi = p.find((i) => i.organ === 'paroi') as PlanItem;
    expect(Object.keys(paroi).sort()).toEqual(['dx', 'dy', 'organ']);
  });

  it('organe inconnu ou en ligne : tableau vide', () => {
    const s = partie();
    const c = coin(s);
    expect(capturerPlan(s, 123456)).toEqual([]);
    const ligne = (Object.keys(ORGANS) as OrganId[]).find((o) => ORGANS[o].place === 'ligne') as OrganId;
    const l = addOrgan(s, ligne, c.x, c.y);
    expect(capturerPlan(s, l.id)).toEqual([]);
  });
});

describe('planColler', () => {
  const trois: PlanItem[] = [
    { organ: 'epine', dx: 0, dy: 0 }, { organ: 'epine', dx: 2, dy: 0 }, { organ: 'epine', dx: 0, dy: 2 },
  ];

  it('sur du tapis libre : autant de poses que d’items, coût = somme des coûts', () => {
    const s = partie();
    const c = coin(s);
    const p = planColler(s, trois, c.x, c.y);
    expect(p.poses.length).toBe(3);
    expect(p.valides).toBe(3);
    expect(p.total).toBe(3);
    expect(p.refus).toEqual([]);
    expect(p.cout.biomasse).toBe(3 * (ORGANS.epine.cost.biomasse ?? 0));
    expect(p.poses[1]).toEqual({ organ: 'epine', x: c.x + 2, y: c.y });
  });

  it('une tuile hors tapis part dans refus sans bloquer les autres', () => {
    const s = partie();
    const c = coin(s);
    s.tapis.delete(tkey(c.x + 2, c.y));
    const p = planColler(s, trois, c.x, c.y);
    expect(p.poses.length).toBe(2);
    expect(p.refus).toEqual([{ organ: 'epine', x: c.x + 2, y: c.y }]);
    expect(p.valides).toBe(2);
    expect(p.total).toBe(3);
  });

  it('stock pour 2 épines sur 3 : 2 poses, 3 valides', () => {
    const s = partie();
    const c = coin(s);
    s.stock.biomasse = 2 * (ORGANS.epine.cost.biomasse ?? 0) + 1;
    const p = planColler(s, trois, c.x, c.y);
    expect(p.poses.length).toBe(2);
    expect(p.valides).toBe(3);
    expect(p.total).toBe(3);
    expect(p.refus.length).toBe(1);
  });

  it('max limite les poses ; la réserve protège la biomasse', () => {
    const s = partie();
    const c = coin(s);
    expect(planColler(s, trois, c.x, c.y, { max: 1 }).poses.length).toBe(1);
    s.stock.biomasse = 60;
    expect(planColler(s, trois, c.x, c.y, { reserve: 40 }).poses.length).toBe(0);
  });

  it('deux mycéliums trop proches dans le plan : le second est refusé', () => {
    const s = partie();
    const c = coin(s);
    const p = planColler(s, [{ organ: 'mycelium', dx: 0, dy: 0 }, { organ: 'mycelium', dx: 2, dy: 0 }], c.x, c.y);
    expect(p.poses.length).toBe(1);
    expect(p.refus.length).toBe(1);
  });
});

describe('reglagesDuPlan', () => {
  it('regler et consigne avec les bons ids, et ils s’appliquent', () => {
    const s = partie();
    const c = coin(s);
    const items: PlanItem[] = [
      { organ: 'digesteur', dx: 0, dy: 0, rate: 1 },
      { organ: 'couveuse', dx: 3, dy: 0, posture: 'garde' },
      { organ: 'paroi', dx: 0, dy: 2 },
    ];
    const p = planColler(s, items, c.x, c.y);
    expect(p.poses.length).toBe(3);
    for (const q of p.poses) expect(applyCommand(s, { type: 'organe', organ: q.organ, x: q.x, y: q.y }).ok).toBe(true);
    const cmds = reglagesDuPlan(s, p.poses);
    const idDig = s.organAt.get(tkey(c.x, c.y)) as number;
    const idCouv = s.organAt.get(tkey(c.x + 3, c.y)) as number;
    expect(cmds).toEqual([
      { type: 'regler', id: idDig, rate: 1, recipe: undefined },
      { type: 'consigne', id: idCouv, hatch: undefined, posture: 'garde' },
    ]);
    for (const cmd of cmds) expect(applyCommand(s, cmd).ok).toBe(true);
    expect(s.organs.get(idDig)?.rate).toBe(1);
    expect(s.organs.get(idCouv)?.posture).toBe('garde');
  });

  it('ne produit rien pour une pose absente de la partie', () => {
    const s = partie();
    const c = coin(s);
    expect(reglagesDuPlan(s, [{ organ: 'digesteur', x: c.x, y: c.y, rate: 1 }])).toEqual([]);
  });
});

describe('pureté et déterminisme', () => {
  it('serialize(state) est identique avant et après les trois fonctions, deux appels égaux', () => {
    const s = partie();
    const c = coin(s);
    const a = addOrgan(s, 'digesteur', c.x, c.y, { rate: 1 });
    addOrgan(s, 'epine', c.x + 1, c.y);
    const avant = serialize(s);
    const items = capturerPlan(s, a.id);
    const p = planColler(s, items, c.x + 8, c.y);
    reglagesDuPlan(s, p.poses);
    expect(capturerPlan(s, a.id)).toEqual(items);
    expect(planColler(s, items, c.x + 8, c.y)).toEqual(p);
    expect(serialize(s)).toBe(avant);
  });

  it('deux parties de même graine, mêmes commandes du plan : mêmes sauvegardes', () => {
    const jouer = (): string => {
      const s = partie();
      const c = coin(s);
      const items: PlanItem[] = [
        { organ: 'digesteur', dx: 0, dy: 0, rate: 1 }, { organ: 'epine', dx: 2, dy: 0 }, { organ: 'paroi', dx: 0, dy: 2 },
      ];
      for (let t = 0; t < 600; t++) {
        if (t === 30) {
          const p = planColler(s, items, c.x, c.y);
          for (const q of p.poses) applyCommand(s, { type: 'organe', organ: q.organ, x: q.x, y: q.y });
          for (const cmd of reglagesDuPlan(s, p.poses)) applyCommand(s, cmd);
        }
        tick(s);
      }
      return serialize(s);
    };
    const a = jouer();
    expect(jouer()).toBe(a);
    // le tapis n'est pas sauvegardé : la relecture recalcule `connected`, puis se stabilise
    const b = serialize(deserialize(a));
    expect(serialize(deserialize(b))).toBe(b);
  });
});
