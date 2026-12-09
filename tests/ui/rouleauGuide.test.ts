/** Guide du Rouleau-forge : consigne avant le boss (épines et parois du côté de l'attaque) et pendant (blindé, soupape). */
import { describe, expect, it } from 'vitest';
import { BOSS } from '../../src/content/content';
import { spawnHuman } from '../../src/sim/combat';
import { placeOrgan } from '../../src/sim/organs';
import { createGame } from '../../src/sim/sim';
import { TPS, tkey } from '../../src/sim/types';
import type { GameState } from '../../src/sim/types';
import { gesteDuGuide } from '../../src/ui/auto';
import { ROULEAU_GUIDE, conseilRouleau, rouleauManque } from '../../src/ui/rouleauGuide';

const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

/** Planète 1, stade 2, calme avant l'assaut `n`, tapis large, stock confortable. */
function partie(n: number): GameState {
  const s = createGame(4, { planet: 1 });
  s.evo.stage = 2;
  s.waves.number = n;
  s.waves.phase = 'calme';
  s.waves.timer = 100 * TPS;
  s.waves.dir = 0; // l'est
  for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
  s.stock.biomasse = 3000; s.stock.fer = 400;
  return s;
}
/** Pose un organe sur la première tuile libre du côté est, à partir de (dx, dy). */
function pose(s: GameState, organ: 'epine' | 'paroi', dx: number, dy: number): void {
  for (let k = 0; k < 40; k++) {
    const x = s.brain.x + dx + (k % 4), y = s.brain.y + dy + Math.floor(k / 4);
    if (!placeOrgan(s, organ, x, y).ok) continue;
    const o = [...s.organs.values()].find((q) => q.type === organ && q.x === x && q.y === y)!;
    o.connected = true; o.building = 0;
    return;
  }
  throw new Error('aucune tuile libre');
}

describe('conseilRouleau', () => {
  it('se tait loin du boss, et sur une autre planète que celles du Rouleau', () => {
    expect(conseilRouleau(partie(1))).toBeNull();
    expect(conseilRouleau(partie(2))).toBeNull();
    const s = createGame(4, { planet: 4 });
    s.waves.number = 5; s.waves.phase = 'calme';
    expect(conseilRouleau(s)).toBeNull();
  });
  it('dit quoi poser dans les deux calmes qui précèdent le boss', () => {
    for (const n of [4, 5]) {
      const a = conseilRouleau(partie(n));
      expect(a?.id, 'assaut ' + n).toBe('boss-rouleau-prepare');
      expect(a?.text).toBe('Rouleau-forge à l’assaut 5 : pose ' + ROULEAU_GUIDE.epines + ' épines et ' + ROULEAU_GUIDE.parois + ' parois');
      expect(a?.cible).toBe('route');
      expect(a?.outil).toBe('epine');
      expect(a?.text).not.toMatch(TIRET);
      expect(a?.step({ kind: 'tentacule' }, false)).not.toMatch(TIRET);
    }
    expect(conseilRouleau(partie(5))?.step({ kind: 'tentacule' }, false)).toContain('Par l’est, côté de l’attaque.');
    expect(conseilRouleau(partie(4))?.step({ kind: 'tentacule' }, false)).toContain('Par l’est, comme l’assaut 4.');
  });
  it('compte ce qui est posé, passe aux parois, puis dit que la défense est prête', () => {
    const s = partie(5);
    for (const dy of [-8, -4, 0, 4]) pose(s, 'epine', 9, dy);
    expect(rouleauManque(s)).toEqual({ epines: 0, parois: 2 });
    const a = conseilRouleau(s);
    expect(a?.text).toContain('pose 2 parois');
    expect(a?.outil).toBe('paroi');
    expect(a?.step({ kind: 'organe', organ: 'paroi' }, true)).toContain('touche');
    expect(a?.step({ kind: 'organe', organ: 'paroi' }, false)).toContain('clique');
    pose(s, 'paroi', 13, -6); pose(s, 'paroi', 13, 2);
    const p = conseilRouleau(s);
    expect(p?.id).toBe('boss-rouleau-pret');
    expect(p?.step({ kind: 'tentacule' }, false)).toContain('soupape');
    // l'assaut d'avant : rien de plus à dire une fois tout posé
    s.waves.number = 4;
    expect(conseilRouleau(s)).toBeNull();
  });
  it('avant le stade des parois, ne demande que des épines', () => {
    const s = partie(4);
    s.evo.stage = 1;
    expect(conseilRouleau(s)?.text).toContain('pose 4 épines');
    expect(conseilRouleau(s)?.text).not.toContain('paroi');
  });
  it('dit ce qui manque au stock', () => {
    const s = partie(4);
    s.stock.biomasse = 3;
    expect(conseilRouleau(s)?.step({ kind: 'tentacule' }, false)).toContain('de la biomasse');
  });
  it('« Fais-le » pose les épines manquantes', () => {
    const s = partie(4);
    const g = gesteDuGuide(s, 'boss-rouleau-prepare');
    expect(g?.organ).toBe('epine');
    expect(g?.plan.poses.length).toBeGreaterThan(0);
    expect(gesteDuGuide(s, 'boss-rouleau-inconnu')).toBeNull();
  });
  it('pendant le combat : blindé, puis soupape ouverte à 150 %', () => {
    const s = partie(5);
    s.waves.phase = 'assaut';
    const h = spawnHuman(s, 'rouleau', s.brain.x + 20, s.brain.y);
    h.cd3 = 0;
    const b = conseilRouleau(s);
    expect(b?.id).toBe('boss-rouleau-blinde');
    expect(b?.text).toContain(Math.round(BOSS.rouleau.blinde * 100) + ' %');
    h.cd3 = 1;
    const o = conseilRouleau(s);
    expect(o?.id).toBe('boss-rouleau-soupape');
    expect(o?.text).toContain('150 %');
    expect(o?.text).toContain('frappe maintenant');
    for (const a of [b, o]) expect(a!.text + a!.step({ kind: 'tentacule' }, false)).not.toMatch(TIRET);
    h.hp = 0;
    expect(conseilRouleau(s)).toBeNull();
  });
});
