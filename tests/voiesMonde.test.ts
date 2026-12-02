// sim-03 : gènes nouveaux sur le vrai monde, alerte (Symbiose), répit (Nerf veilleur), anciennes sauvegardes.
import { describe, expect, it } from 'vitest';
import { BASE_MODS, GENES } from '../src/content/content';
import { swarmOptions } from '../src/sim/planet';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, startMods, tick } from '../src/sim/sim';
import type { Mods } from '../src/sim/types';
import { computeAlerte } from '../src/sim/waves';

const NEW_GENES = ['g_amphibie', 'g_charognard', 'g_ronces', 'g_spores', 'g_glu', 'g_gestation', 'g_veilleur'];
const NEW_MODS: (keyof Mods)[] = ['thorns', 'tapisRadius', 'leech', 'deathBurst', 'slow', 'fungus', 'hatch', 'hatchCost',
  'fireRate', 'wallHp', 'corpse', 'corpseReach', 'stealth', 'nidHeal', 'calm'];

describe('gènes sim-03 sur le vrai monde', () => {
  it('Racines amphibies : l\'eau est traversable dès createGame', () => {
    expect(createGame(3).evo.crossWater).toBe(false);
    const s = createGame(3, { genes: ['g_amphibie'] });
    expect(s.evo.crossWater).toBe(true);
    expect(s.evo.crossRock).toBe(false);
  });

  it('chaque nouveau gène modifie bien son mod', () => {
    const m = (g: string): Mods => startMods([g]);
    expect(m('g_charognard').corpse).toBe(2);
    expect(m('g_charognard').corpseReach).toBe(2);
    expect(m('g_ronces').thorns).toBe(3);
    expect(m('g_spores').deathBurst).toBe(30);
    expect(m('g_glu').slow).toBeCloseTo(0.2, 9);
    expect(m('g_gestation').hatch).toBe(1.5);
    expect(m('g_veilleur').calm).toBeCloseTo(1.15, 9);
    for (const g of NEW_GENES) expect(GENES.find((x) => x.id === g)?.regle).toBeTruthy();
  });

  it('swarmOptions propose toujours 3 gènes tant qu\'il en reste 3', () => {
    for (let n = 0; n <= GENES.length - 3; n++) {
      const s = createGame(17, { genes: GENES.slice(0, n).map((g) => g.id) });
      expect(swarmOptions(s).length).toBe(3);
    }
  });

  it('Symbiose : stealth 0.75 baisse l\'alerte de 25 %', () => {
    const s = createGame(4);
    for (let i = 0; i < 300; i++) tick(s);
    const a = computeAlerte(s);
    expect(a).toBeGreaterThan(0);
    s.evo.mods.stealth = 0.75;
    expect(computeAlerte(s)).toBeCloseTo(a * 0.75, 9);
  });

  it('Nerf veilleur : le répit après un assaut dure 15 % de plus', () => {
    const calmAfter = (genes: string[]): number => {
      const s = createGame(6, { genes });
      s.waves.timer = 1;
      let n = 0;
      while (s.waves.phase === 'calme' && n++ < 100) tick(s);
      // assaut lancé : on le termine tout de suite
      n = 0;
      while (s.waves.phase === 'assaut' && n++ < 20000) {
        tick(s);
        s.waves.queue.length = 0;
        for (const h of s.humans.values()) h.hp = 0;
      }
      return s.waves.timer;
    };
    const a = calmAfter([]), b = calmAfter(['g_veilleur']);
    expect(b / a).toBeCloseTo(1.15, 2);
  });

  it('une ancienne sauvegarde sans les nouveaux mods se charge avec les valeurs neutres et tourne 600 tics sans NaN', () => {
    const s = createGame(9);
    for (let i = 0; i < 200; i++) tick(s);
    const raw = JSON.parse(serialize(s));
    for (const k of NEW_MODS) delete raw.evo.mods[k];
    const t = deserialize(JSON.stringify(raw));
    for (const k of NEW_MODS) expect(t.evo.mods[k]).toBe(BASE_MODS[k]);
    for (let i = 0; i < 600; i++) tick(t);
    expect(Number.isFinite(t.brain.hp)).toBe(true);
    for (const k in t.stock) expect(Number.isFinite(t.stock[k as keyof typeof t.stock])).toBe(true);
    for (const h of t.humans.values()) expect(Number.isFinite(h.x + h.y + h.hp)).toBe(true);
  });

  it('une partie avec tous les nouveaux gènes tourne 1200 tics, sauvegarde comprise, sans NaN', () => {
    const s = createGame(12, { genes: NEW_GENES, planet: 2 });
    for (let i = 0; i < 600; i++) tick(s);
    const t = deserialize(serialize(s));
    expect(t.evo.crossWater).toBe(true);
    for (let i = 0; i < 600; i++) tick(t);
    expect(Number.isFinite(t.brain.hp)).toBe(true);
    expect(Number.isFinite(t.stock.biomasse)).toBe(true);
  });
});
