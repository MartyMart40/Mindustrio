// boss humains : calendrier, aperçu, annonce, sauvegarde aller-retour et déterminisme, sur le vrai monde (sans simulacre).
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState } from '../src/sim/types';
import { bossOf, previewWave } from '../src/sim/waves';

/** Une partie réelle amenée au calme juste avant l'assaut n, avec un peu de défense. */
function avantAssaut(n: number, planet = 1, seed = 4): GameState {
  const s = createGame(seed, { planet });
  s.waves.number = n;
  s.waves.phase = 'calme';
  s.waves.timer = 2;
  s.evo.stage = 3;
  return s;
}

describe('calendrier des boss', () => {
  it('Mécha aux assauts 10, 30, 50 ; Croiseur aux assauts 20, 40 ; rien entre', () => {
    for (const n of [10, 30, 50, 70]) expect(bossOf(1, n), 'assaut ' + n).toBe('mecha');
    for (const n of [20, 40, 60]) expect(bossOf(1, n), 'assaut ' + n).toBe('croiseur');
    for (let n = 1; n < 10; n++) expect(bossOf(1, n), 'assaut ' + n).toBeNull();
    for (const n of [11, 12, 15, 19, 21, 25, 35, 39]) expect(bossOf(1, n), 'assaut ' + n).toBeNull();
  });
  it('sur les planètes difficiles, un Croiseur de plus aux assauts 15, 35, 55', () => {
    expect(bossOf(BOSS.croiseurPlanet - 1, 15)).toBeNull();
    for (const n of [15, 35, 55]) expect(bossOf(BOSS.croiseurPlanet, n), 'assaut ' + n).toBe('croiseur');
    expect(bossOf(BOSS.croiseurPlanet, 25)).toBeNull();
    expect(bossOf(5, 10)).toBe('mecha');
  });
});

describe('apparition, aperçu et annonce', () => {
  it('l\'aperçu montre le boss, l\'annonce le nomme, et le boss sort bien en fin d\'assaut 10', () => {
    const s = avantAssaut(9);
    // l'assaut 9 est ordinaire : pas de boss dans l'aperçu ; pendant lui, l'aperçu est celui du 10
    expect(previewWave(s).mecha).toBe(0);
    s.waves.phase = 'assaut';
    expect(previewWave(s).mecha).toBe(1);
    // le calme avant l'assaut 10 annonce le boss (événement assautAnnonce avec boss)
    const t = avantAssaut(10);
    t.waves.timer = 3 * TPS;
    const annonces: string[] = [];
    for (let i = 0; i < 2 * TPS && annonces.length === 0; i++) {
      tick(t);
      for (const e of t.events) if (e.type === 'assautAnnonce' && e.boss !== undefined) annonces.push(e.boss);
    }
    expect(annonces).toEqual(['mecha']);
    expect(previewWave(t).mecha).toBe(1);
    // l'assaut se déroule : le boss sort à la fin de la file
    t.waves.timer = 1;
    let arrive = -1;
    for (let i = 0; i < 400 * TPS && arrive < 0; i++) {
      tick(t);
      for (const e of t.events) if (e.type === 'bossArrive') arrive = i;
      t.events.length = 0;
    }
    expect(arrive).toBeGreaterThanOrEqual(0);
    const boss = [...t.humans.values()].find((h) => h.type === 'mecha');
    expect(boss).toBeDefined();
    expect(boss!.maxHp).toBeGreaterThanOrEqual(HUMANS.mecha.hp);
  });
  it('l\'assaut 20 sort un Croiseur aérien, l\'assaut 15 n\'en sort un que sur planète difficile', () => {
    const vu = (n: number, planet: number): number => {
      const s = avantAssaut(n, planet);
      s.waves.timer = 1;
      tick(s);
      return s.waves.queue.filter((t) => t === 'croiseur').length;
    };
    expect(vu(20, 1)).toBe(1);
    expect(vu(15, 1)).toBe(0);
    expect(vu(15, BOSS.croiseurPlanet)).toBe(1);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('un boss en vie, ses minuteries et les boss terrassés traversent une sauvegarde', () => {
    const s = avantAssaut(10);
    const m = spawnHuman(s, 'mecha', 40.5, 0.5);
    const c = spawnHuman(s, 'croiseur', 30.5, 8.5);
    c.drops = 2; c.bombs = 3; c.bx = 30; c.by = 8; c.ba = 1.5;
    s.bossSlain = ['mecha'];
    for (let i = 0; i < 300; i++) tick(s);
    const t = deserialize(serialize(s));
    expect(t.bossSlain).toEqual(['mecha']);
    const m2 = t.humans.get(m.id), c2 = t.humans.get(c.id);
    expect(m2 && { hp: m2.hp, cd2: m2.cd2, cd3: m2.cd3, x: m2.x, y: m2.y }).toEqual({ hp: m.hp, cd2: m.cd2, cd3: m.cd3, x: m.x, y: m.y });
    expect(c2 && { drops: c2.drops, bombs: c2.bombs, ba: c2.ba, cd2: c2.cd2 }).toEqual({ drops: c.drops, bombs: c.bombs, ba: c.ba, cd2: c.cd2 });
    // aller-retour : le texte relu se sérialise à l'identique, et la partie relue continue avec ses boss
    expect(serialize(t)).toBe(serialize(s));
    for (let i = 0; i < 300; i++) tick(t);
    expect(t.humans.get(m.id)?.type).toBe('mecha');
    expect(t.humans.get(c.id)?.type).toBe('croiseur');
  });
  it('déterminisme : deux parties de même graine avec un boss donnent le même état', () => {
    const play = (): string => {
      const s = avantAssaut(10, 1, 9);
      applyCommand(s, { type: 'organe', organ: 'epine', x: s.brain.x + 3, y: s.brain.y });
      s.waves.timer = 1;
      for (let i = 0; i < 90 * TPS; i++) tick(s);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});
