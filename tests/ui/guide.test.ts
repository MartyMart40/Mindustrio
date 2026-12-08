/** Guidage des premières minutes et suivi des pertes : logique d'interface sans DOM. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { evaluate, markDone, nextStep, objectiveList, tutorialActive } from '../../src/ui/objectives';
import { Losses, waveSummary } from '../../src/ui/pertes';

const NO_DASH = new RegExp(String.fromCharCode(8212));

describe('guidage des premières minutes', () => {
  it('le premier objectif demande l’outil Tentacule, puis de toucher un bosquet', () => {
    const s = createGame(7);
    const { list, done } = evaluate(s);
    const first = list[done.indexOf(false)];
    expect(first.id).toBe('arbre');
    expect(first.outil).toBe('tentacule');
    expect(nextStep(first, s, { kind: 'aucun' }, true)).toMatch(/outil Tentacule/);
    expect(nextStep(first, s, { kind: 'tentacule' }, true)).toMatch(/^Touche un bosquet/);
    expect(nextStep(first, s, { kind: 'tentacule' }, false)).toMatch(/^Clique un bosquet/);
    expect(nextStep(first, s, { kind: 'aucun' }, false)).toBe('Clique l’outil Tentacule (touche 1).');
  });

  it('chaque objectif de base jusqu’au premier assaut a un geste suivant, sans tiret long', () => {
    const s = createGame(7);
    const list = objectiveList(s);
    const upTo = list.findIndex((o) => o.id === 'assaut1');
    expect(upTo).toBeGreaterThan(3);
    for (const o of list.slice(0, upTo + 1)) {
      for (const tool of [{ kind: 'aucun' }, { kind: 'tentacule' }, { kind: 'organe', organ: 'nodule' }, { kind: 'organe', organ: 'epine' }]) {
        const t = nextStep(o, s, tool, true);
        expect(t, o.id).toBeTruthy();
        expect(t!.length, o.id).toBeLessThan(100);
        expect(nextStep(o, s, tool, false)!.length, o.id).toBeLessThan(110);
        expect(NO_DASH.test(t!), o.id).toBe(false);
      }
      expect(NO_DASH.test(o.text), o.id).toBe(false);
    }
  });

  it('le geste suit l’outil en main pour les organes', () => {
    const s = createGame(7);
    const ep = objectiveList(s).find((o) => o.id === 'epine')!;
    expect(nextStep(ep, s, { kind: 'aucun' }, true)).toMatch(/Défense/);
    expect(nextStep(ep, s, { kind: 'organe', organ: 'epine' }, true)).toMatch(/tapis vivant.*puis Poser/);
    expect(nextStep(ep, s, { kind: 'organe', organ: 'epine' }, false)).toMatch(/tapis vivant/);
    expect(ep.outil).toBe('epine');
  });

  it('le guidage s’arrête après le premier assaut repoussé et le stade Racine, et ne revient pas sur les planètes suivantes', () => {
    const s = createGame(7);
    expect(tutorialActive(s)).toBe(true);
    markDone(s, 'assaut1');
    expect(tutorialActive(s)).toBe(true);
    markDone(s, 'racine');
    expect(tutorialActive(s)).toBe(false);
    const s2 = createGame(7);
    (s2 as { planet: number }).planet = 2;
    expect(tutorialActive(s2)).toBe(false);
  });
});

describe('suivi des pertes', () => {
  const organ = (id: number, hp: number): never => ({ id, type: 'epine', x: id, y: 0, hp, maxHp: 120 }) as never;

  it('signale un organe touché, puis perdu, et la vie perdue par le cerveau', () => {
    const s = createGame(7);
    s.organs.set(1, organ(1, 120)); s.organs.set(2, organ(2, 120));
    const l = new Losses();
    l.reset(s);
    expect(l.scan(s)).toEqual({ hits: [], lost: [], brain: 0 });
    s.organs.get(1)!.hp = 80;
    s.brain.hp -= 25;
    let r = l.scan(s);
    expect(r.hits).toEqual([{ x: 1, y: 0 }]);
    expect(r.brain).toBeCloseTo(25);
    s.organs.delete(2);
    r = l.scan(s);
    expect(r.lost).toEqual([{ type: 'epine', x: 2, y: 0 }]);
    expect(r.hits).toEqual([]);
    expect(l.scan(s).lost).toEqual([]);
  });

  it('un retrait voulu par le joueur n’est pas une perte', () => {
    const s = createGame(7);
    s.organs.set(1, organ(1, 120));
    const l = new Losses();
    l.reset(s);
    s.organs.delete(1);
    l.sync(s);
    expect(l.scan(s).lost).toEqual([]);
    expect(l.waveTally(s).organs).toBe(0);
  });

  it('un organe guéri ou nouveau ne déclenche rien', () => {
    const s = createGame(7);
    s.organs.set(1, organ(1, 60));
    const l = new Losses();
    l.reset(s);
    s.organs.get(1)!.hp = 90;
    s.organs.set(3, organ(3, 120));
    expect(l.scan(s)).toEqual({ hits: [], lost: [], brain: 0 });
    s.organs.get(3)!.hp = 100;
    expect(l.scan(s).hits).toEqual([{ x: 3, y: 0 }]);
  });

  it('bilan de fin d’assaut', () => {
    const s = createGame(7);
    s.organs.set(1, organ(1, 120));
    const l = new Losses();
    l.reset(s);
    l.startWave(s);
    s.stats.humansKilled += 12;
    expect(waveSummary(3, l.waveTally(s))).toBe('Assaut 3 repoussé : 12 humains tués. Aucune perte.');
    s.organs.delete(1);
    l.scan(s);
    l.noteCut(4, 5); l.noteCut(6, 7);
    const t = l.waveTally(s);
    expect(t.last).toEqual({ x: 6, y: 7 });
    expect(waveSummary(3, t)).toBe('Assaut 3 repoussé : 12 humains tués. Pertes : 1 organe, 2 segments de tentacule détruits.');
    l.startWave(s);
    expect(waveSummary(4, l.waveTally(s))).toBe('Assaut 4 repoussé. Aucune perte.');
  });
});
