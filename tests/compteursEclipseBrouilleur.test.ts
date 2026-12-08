// Compteurs des hauts faits « Soleil noir » (humains tombés pendant une éclipse) et « Fin du brouillage » (brouilleurs abattus) :
// simples compteurs d'état, sans effet sur la partie ; ils survivent à la sauvegarde, une ancienne sauvegarde n'en a pas.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { ECLIPSE as E } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import type { GameState, Human } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { makeState } from './_fauxMonde';

function etat(): GameState {
  const s = makeState(100000);
  s.evo.stage = 3;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
function humain(s: GameState, type: 'soldat' | 'brouilleur'): Human {
  const h = spawnHuman(s, type, 12, 2);
  h.hp = h.maxHp = 1e6; h.ttl = 1e9;
  return h;
}
function tue(s: GameState, h: Human): void { h.hp = 0; s.tick++; tickCombat(s); }

describe('compteur des humains tombés pendant une éclipse', () => {
  it('compte pendant l\'éclipse, pas avant ni après', () => {
    const s = etat();
    s.eclipse = { debut: 1000, fin: 1000 + E.duree, phase: 2 };
    s.tick = 500;
    tue(s, humain(s, 'soldat'));
    expect(s.eclipseTues).toBeUndefined();
    s.tick = 1000;
    tue(s, humain(s, 'soldat'));
    expect(s.eclipseTues).toBe(1);
    s.tick = 1000 + E.duree;
    tue(s, humain(s, 'soldat'));
    expect(s.eclipseTues).toBe(1);
  });
  it('survit à la sauvegarde ; un compteur abîmé est oublié', () => {
    const s = makeState(1000);
    s.eclipseTues = 7;
    expect(deserialize(serialize(s)).eclipseTues).toBe(7);
    expect(deserialize(serialize(makeState(1000))).eclipseTues).toBeUndefined();
    expect(deserialize(serialize(s).replace('"eclipseTues":7', '"eclipseTues":-1')).eclipseTues).toBeUndefined();
  });
});

describe('compteur des brouilleurs abattus', () => {
  it('ne compte que les brouilleurs', () => {
    const s = etat();
    tue(s, humain(s, 'soldat'));
    expect(s.brouilleursAbattus).toBeUndefined();
    tue(s, humain(s, 'brouilleur'));
    expect(s.brouilleursAbattus).toBe(1);
    expect(s.stats.humansKilled).toBe(2);
  });
  it('survit à la sauvegarde ; un compteur abîmé est oublié', () => {
    const s = makeState(1000);
    s.brouilleursAbattus = 4;
    expect(deserialize(serialize(s)).brouilleursAbattus).toBe(4);
    expect(deserialize(serialize(makeState(1000))).brouilleursAbattus).toBeUndefined();
    expect(deserialize(serialize(s).replace('"brouilleursAbattus":4', '"brouilleursAbattus":null')).brouilleursAbattus).toBeUndefined();
  });
});
