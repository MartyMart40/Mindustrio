/** La ligne d’assaut : la consigne d’une ligne qui remplace la pastille Objectifs rangée pendant un assaut. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../src/sim/sim';
import type { GameState } from '../src/sim/types';
import { ligneAssaut } from '../src/ui/assautLigne';
import type { DefenseAdvice } from '../src/ui/defense';
import type { Objective } from '../src/ui/objectives';

const conseil = (id: string, text = 'x'): DefenseAdvice => ({ id, text, test: () => false, step: () => '' });
const objectif: Objective = { id: 'or', text: 'Trouve un gisement d’or', test: () => false };

function assaut(): GameState {
  const s = createGame(7);
  s.waves.phase = 'assaut';
  return s;
}

describe('ligneAssaut', () => {
  it('se tait hors assaut', () => {
    const s = createGame(7);
    expect(ligneAssaut(s, conseil('boss-rouleau-blinde'), objectif)).toBeNull();
  });
  it('donne en premier la consigne du boss, en forme courte', () => {
    const l = ligneAssaut(assaut(), conseil('boss-rouleau-soupape', 'long texte'), objectif);
    expect(l?.genre).toBe('boss');
    expect(l?.texte).toBe('Soupape ouverte : frappe maintenant');
    expect(ligneAssaut(assaut(), conseil('boss-rouleau-blinde'), objectif)?.texte).toMatch(/soupape/);
  });
  it('dit de rebrancher une branche coupée', () => {
    const s = assaut();
    for (let i = 0; i < 4; i++) {
      s.segments.set(1000 + i, { x: s.brain.x + 5 + i, y: s.brain.y, parent: i === 0 ? -1 : 999 + i, hp: 10, maxHp: 10, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: false } as never);
    }
    const l = ligneAssaut(s, null, objectif);
    expect(l?.genre).toBe('coupure');
    expect(l?.texte).toMatch(/^Branche coupée : rebranche-la/);
  });
  it('retombe sur l’objectif de la liste, et rien sans objectif', () => {
    expect(ligneAssaut(assaut(), null, objectif)).toEqual({ texte: 'Trouve un gisement d’or', genre: 'objectif' });
    expect(ligneAssaut(assaut(), conseil('eco-revenu'), null)).toBeNull();
  });
});
