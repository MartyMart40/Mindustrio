import { describe, expect, it } from 'vitest';
import { causesDefaite, conseilDefaite, lireGraine } from '../../src/ui/fin';
import { createGame } from '../../src/sim/sim';

describe('fin de partie', () => {
  it('cause : famine, puis dernière vague', () => {
    const st = createGame(7);
    st.brain.famine = true;
    const c = causesDefaite(st);
    expect(c[0]).toMatch(/^Famine/);
    expect(c.length).toBeGreaterThanOrEqual(2);
    expect(c.join(' ')).not.toMatch(/[–—]/);
  });
  it('cause : pas d’« assaut n° 0 » avant le premier assaut', () => {
    const st = createGame(7);
    expect(causesDefaite(st).join(' ')).not.toContain('n° 0');
  });
  it('conseil : la famine d’abord, sinon la défense, sans tiret long', () => {
    const st = createGame(7);
    expect(conseilDefaite(st)).toContain('Défense');
    st.brain.famine = true;
    expect(conseilDefaite(st)).toContain('nodules');
    expect(conseilDefaite(st)).not.toMatch(/[\u2013\u2014]/);
  });
  it('cause : humains près du cerveau', () => {
    const st = createGame(7);
    st.humans.set(1, { id: 1, type: 'soldat', x: st.brain.x + 3, y: st.brain.y, hp: 10, maxHp: 35, cooldown: 0, retarget: 0, target: null });
    st.humans.set(2, { id: 2, type: 'soldat', x: st.brain.x + 4, y: st.brain.y, hp: 10, maxHp: 35, cooldown: 0, retarget: 0, target: null });
    expect(causesDefaite(st).join(' ')).toContain('2 soldats');
  });
  it('graine : vide aléatoire, entier, texte stable, invalide', () => {
    expect(lireGraine('')).toBeNull();
    expect(lireGraine(' 1234 ')).toBe(1234);
    expect(lireGraine('abc')).toBe(lireGraine('abc'));
    expect(lireGraine('0')).toBeUndefined();
    expect(lireGraine('x'.repeat(30))).toBeUndefined();
  });
});
