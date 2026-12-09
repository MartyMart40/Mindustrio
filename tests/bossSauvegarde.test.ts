// boss humains : calendrier, aperçu, annonce, sauvegarde aller-retour et déterminisme, sur le vrai monde (sans simulacre).
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState } from '../src/sim/types';
import { bossDe, bossOf, previewWave } from '../src/sim/waves';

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
  it('Mécha aux assauts 30, 50 ; Croiseur aux assauts 20, 40 ; rien entre (stade inconnu)', () => {
    for (const n of [30, 50, 70]) expect(bossOf(1, n), 'assaut ' + n).toBe('mecha');
    for (const n of [20, 40, 60]) expect(bossOf(1, n), 'assaut ' + n).toBe('croiseur');
    for (let n = 1; n <= 10; n++) expect(bossOf(1, n), 'assaut ' + n).toBe(n === 5 ? 'rouleau' : null); // (le Rouleau-forge, boss d'épreuve des planètes 1 et 2)
    for (const n of [12, 13, 15, 19, 21, 25, 35, 39]) expect(bossOf(1, n), 'assaut ' + n).toBeNull();
    expect(bossOf(1, 11), 'assaut 11').toBe('moissonneuse'); // (boss d'épreuve de la planète 1)
  });
  it('l\'assaut 10 est ordinaire, même au stade 4 ou plus', () => {
    for (const stade of [1, 3, 4, 5]) for (const done of [false, true]) expect(bossOf(1, 10, stade, done), 'stade ' + stade).toBeNull();
  });
  it('le premier Mécha vient au premier assaut après le 10 non multiple de 10, au stade 4 ou plus', () => {
    // planète 3 : aucun boss d'épreuve à côté de l'assaut 11
    // (planète 3 : l'Excavatrice-pilleuse tient l'assaut 12, le Croiseur le 15 : le premier assaut libre est le 17)
    expect(bossOf(3, 11, 4)).toBeNull();
    expect(bossOf(3, 17, 4)).toBe('mecha');
    expect(bossOf(3, 17, 5)).toBe('mecha');
    expect(bossOf(3, 18, 4)).toBe('mecha');
    // ni juste avant ni juste après le Croiseur de l'assaut 20 : il attend l'assaut 22
    for (const n of [19, 21]) expect(bossOf(1, n, 4), 'assaut ' + n).toBeNull();
    expect(bossOf(1, 22, 4)).toBe('mecha');
    // planète 1 : jamais juste avant ni juste après la Moissonneuse-trancheuse (assaut 11) : le Mécha attend l'assaut 13
    expect(bossOf(1, 11, 4)).toBe('moissonneuse');
    expect(bossOf(1, 12, 4)).toBeNull();
    expect(bossOf(1, 13, 4)).toBe('mecha');
    expect(bossOf(1, 15, 4)).toBe('mecha');
    expect(bossOf(1, 11, 3)).toBe('moissonneuse');
    expect(bossOf(1, 13, 3)).toBeNull();
    expect(bossOf(1, 12, 1)).toBeNull();
    expect(bossOf(1, 13)).toBeNull();
    // le Mécha anticipé ne revient jamais une fois venu
    for (let n = 11; n <= 29; n++) if (n % 10 !== 0 && n !== 11) expect(bossOf(1, n, 5, true), 'assaut ' + n).toBeNull();
    // les boss suivants sont inchangés
    for (const n of [30, 50]) expect(bossOf(1, n, 5, true), 'assaut ' + n).toBe('mecha');
    expect(bossOf(1, 20, 5, true)).toBe('croiseur');
    // jamais venu : le 30 compte comme le premier
    expect(bossOf(1, 30, 3, false)).toBe('mecha');
  });
  it('sur les planètes difficiles, un Croiseur de plus aux assauts 15, 35, 55', () => {
    expect(bossOf(BOSS.croiseurPlanet - 1, 15)).toBeNull(); // (la planète 2 a la Moissonneuse-trancheuse à l'assaut 13)
    for (const n of [15, 35, 55]) expect(bossOf(BOSS.croiseurPlanet, n), 'assaut ' + n).toBe('croiseur');
    expect(bossOf(BOSS.croiseurPlanet, 25)).toBeNull();
    expect(bossOf(3, 10)).toBeNull(); // (l'assaut 10 est ordinaire avant la planète 4)
    expect(bossOf(5, 10)).toBe('pompe');
  });
});

describe('apparition, aperçu et annonce', () => {
  it('l\'aperçu montre le boss, l\'annonce le nomme, et le boss sort bien en fin d\'assaut 30', () => {
    const s = avantAssaut(29, 2); // (planète 2 : sur la planète 1 la foule de fin de planète allonge la file au-delà du délai du test)
    // l'assaut 29 est ordinaire : pas de boss dans l'aperçu ; pendant lui, l'aperçu est celui du 30
    expect(previewWave(s).mecha).toBe(0);
    s.waves.phase = 'assaut';
    expect(previewWave(s).mecha).toBe(1);
    // le calme avant l'assaut 30 annonce le boss (événement assautAnnonce avec boss)
    const t = avantAssaut(30, 2);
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
  it('assaut 10 normal ; Mécha à 17 au stade 4 (planète 3) avec escorte au budget majoré (BOSS.mecha.budget) ; pas de Mécha avant le stade 4', () => {
    const file = (n: number, stade: number, fait = false): { queue: string[]; s: GameState } => {
      const s = avantAssaut(n, 3, 6);
      s.evo.stage = stade; s.waves.mechaDone = fait; s.waves.alerte = 40;
      s.waves.timer = 1;
      for (let i = 0; i < 2 * TPS && s.waves.phase === 'calme'; i++) tick(s);
      return { queue: [...s.waves.queue], s };
    };
    const dix = file(10, 4);
    expect(dix.queue).not.toContain('mecha');
    expect(dix.s.waves.mechaDone).toBe(false);
    const onze = file(17, 4);
    expect(onze.queue.filter((t) => t === 'mecha')).toHaveLength(1);
    expect(onze.s.waves.mechaDone).toBe(true);
    const sans = file(17, 3);
    expect(sans.queue).not.toContain('mecha');
    expect(sans.s.waves.mechaDone).toBe(false);
    // budget majoré de BOSS.mecha.budget pour l’escorte du Mécha anticipé : plus d’unités que l’assaut ordinaire de même numéro
    expect(onze.queue.length).toBeGreaterThan(sans.queue.length * 1.1);
  });
  it('le Mécha anticipé ne vient qu\'une fois ; à 30 s\'il n\'est jamais venu', () => {
    const a = avantAssaut(17, 3); a.evo.stage = 4;
    a.waves.timer = 1; tick(a);
    expect(a.waves.queue).toContain('mecha');
    expect(a.waves.mechaDone).toBe(true);
    for (const n of [12, 13, 19, 21]) {
      const t = avantAssaut(n); t.evo.stage = 5; t.waves.mechaDone = true;
      t.waves.timer = 1; tick(t);
      expect(t.waves.queue, 'assaut ' + n).not.toContain('mecha');
    }
    const b = avantAssaut(30); b.evo.stage = 3;
    b.waves.timer = 1; tick(b);
    expect(b.waves.queue).toContain('mecha');
    expect(b.waves.mechaDone).toBe(true);
    const c = avantAssaut(30); c.evo.stage = 5; c.waves.mechaDone = true;
    c.waves.timer = 1; tick(c);
    expect(c.waves.queue).toContain('mecha');
  });
  it('le boss est décidé une fois à l\'annonce : le stade qui change ensuite ne le change plus', () => {
    const s = avantAssaut(17, 3); s.evo.stage = 3;
    s.waves.timer = 5 * TPS;
    for (let i = 0; i < 2 * TPS && s.waves.drawnFor !== 17; i++) tick(s);
    expect(s.waves.drawnFor).toBe(17);
    expect(s.waves.boss).toBeNull();
    s.evo.stage = 4; // le stade 4 arrive pendant le compte à rebours
    expect(bossDe(s, 17)).toBeNull();
    expect(previewWave(s).mecha).toBe(0);
    s.waves.timer = 1;
    for (let i = 0; i < 3 && s.waves.phase === 'calme'; i++) tick(s);
    expect(s.waves.queue).not.toContain('mecha');
    expect(s.waves.mechaDone).toBe(false);
    // et à l'inverse : décidé Mécha au stade 4, il reste Mécha si le stade ne bouge pas, et l'annonce le dit
    const t = avantAssaut(17, 3); t.evo.stage = 4;
    t.waves.timer = 5 * TPS;
    const annonces: string[] = [];
    for (let i = 0; i < 2 * TPS && t.waves.drawnFor !== 17; i++) {
      tick(t);
      for (const e of t.events) if (e.type === 'assautAnnonce' && e.boss !== undefined) annonces.push(e.boss);
    }
    expect(annonces).toEqual(['mecha']);
    expect(t.waves.boss).toBe('mecha');
    expect(previewWave(t).mecha).toBe(1);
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
  it('mechaDone et le boss décidé traversent une sauvegarde ; une vieille sauvegarde le déduit du numéro d\'assaut', () => {
    const s = avantAssaut(17, 3); s.evo.stage = 4;
    s.waves.timer = 5 * TPS;
    for (let i = 0; i < 2 * TPS && s.waves.drawnFor !== 17; i++) tick(s);
    expect(s.waves.boss).toBe('mecha');
    expect(s.waves.mechaDone).toBe(true);
    const t = deserialize(serialize(s));
    expect(t.waves.boss).toBe('mecha');
    expect(t.waves.mechaDone).toBe(true);
    expect(serialize(t)).toBe(serialize(s));
    // un assaut ordinaire décidé sans boss : null survit aussi
    const u = avantAssaut(6);
    u.waves.timer = 5 * TPS;
    for (let i = 0; i < 2 * TPS && u.waves.drawnFor !== 6; i++) tick(u);
    expect(deserialize(serialize(u)).waves.boss).toBeNull();
    expect(deserialize(serialize(u)).waves.mechaDone).toBe(false);
    // ancienne sauvegarde : pas de champ mechaDone
    for (const [n, attendu] of [[10, false], [11, true], [25, true], [3, false]] as const) {
      const v = avantAssaut(n);
      const brut = JSON.parse(serialize(v));
      delete brut.waves.mechaDone; delete brut.waves.boss;
      expect(deserialize(JSON.stringify(brut)).waves.mechaDone, 'assaut ' + n).toBe(attendu);
    }
  });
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
      const s = avantAssaut(30, 1, 9);
      applyCommand(s, { type: 'organe', organ: 'epine', x: s.brain.x + 3, y: s.brain.y });
      s.waves.timer = 1;
      for (let i = 0; i < 90 * TPS; i++) tick(s);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});
