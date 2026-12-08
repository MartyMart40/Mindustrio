// Noctule : bibitte du Perchoir (dort sous la branche le jour, chasse en essaim la nuit, rentre à l'aube ; bonus sur les humains isolés ou
// sans lumière ; éblouie par les projecteurs, les phares et le Zeppelin ; postures, drapeau, plafond, sauvegarde, déterminisme).
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, NOCTULE as N, ORGANS, ORGAN_ORDER } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { estNuit, lumieres, bonusNoctule, placeAuPerchoir } from '../src/sim/noctule';
import { nuitKraken } from '../src/sim/kraken';
import { tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { setRalliement } from '../src/sim/ralliement';
import type { Creature, GameState, Human, Organ, Outpost } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { drawCreature, drawOrgan, ORGAN_SHAPES, rayonCreature } from '../src/render/shapes';
import { paletteCouleurs } from '../src/render/couleurs';
import { fixerStyle } from '../src/render/style';
import { yeuxLuisent } from '../src/render/noctuleDessin';
import { makeState } from './_fauxMonde';

const NUIT = 7200;   // pleine nuit du cycle de 8 minutes
const JOUR = 0;      // plein jour

function etat(tick: number): GameState {
  const s = makeState(100000);
  s.tick = tick;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function perchoir(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'perchoir', x, y, hp: 240, maxHp: 240, connected: true, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function noctule(s: GameState, x: number, y: number, home?: Organ): Creature {
  const c = spawnCreature(s, 'noctule', x, y);
  if (home) c.home = home.id;
  return c;
}
function humain(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'soldat', x, y);
  h.hp = h.maxHp = 1e6; h.ttl = 1e9;
  return h;
}
function poste(s: GameState, x: number, y: number, kind: 'avant-poste' | 'bastion' | 'forteresse'): Outpost {
  const p = { id: s.nextId++, x, y, hp: 1e6, maxHp: 1e6, level: 1, cooldown: 0, kind } as unknown as Outpost;
  s.outposts.set(p.id, p);
  return p;
}

describe('contenu', () => {
  it('une petite volante rapide et fragile, plafonnée, couvée par le Perchoir (stade 2, coût modéré)', () => {
    const d = CREATURES.noctule, o = ORGANS.perchoir;
    expect(d.flying).toBe(true);
    expect(d.noctule).toBe(true);
    expect(d.cap).toBeGreaterThan(0);
    expect(d.hp).toBeLessThan(CREATURES.libellule.hp + 10);
    expect(d.speed).toBeGreaterThan(CREATURES.libellule.speed);
    expect(o.spawn).toBe('noctule');
    expect(o.spawns).toEqual(['noctule']);
    expect(o.stage).toBe(2);
    expect(o.place).toBe('tapis');
    expect(o.cost.biomasse ?? 0).toBeLessThan(ORGANS.ruche.cost.biomasse ?? 0);
    expect(ORGAN_ORDER).toContain('perchoir');
  });
  it('la même horloge que l\'affichage : la nuit vient de state.tick, le Bac à sable impose l\'heure', () => {
    const s = etat(JOUR);
    expect(estNuit(s)).toBe(false);
    s.tick = NUIT; expect(estNuit(s)).toBe(true);
    expect(nuitKraken(NUIT)).toBeGreaterThan(0.9);
    s.bac = { heure: 'jour' }; expect(estNuit(s)).toBe(false);
    s.tick = JOUR; s.bac = { heure: 'nuit' }; expect(estNuit(s)).toBe(true);
  });
});

describe('éclosion', () => {
  it('le Perchoir fait éclore des noctules (consigne comprise), au plus sa nichée, au plus le plafond du type', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 3, 0); o.cooldown = 0;
    s.stock.biomasse = 100000; s.stock.chitine = 1000;
    for (let i = 0; i < 400; i++) { s.tick++; tickOrgans(s); o.cooldown = Math.min(o.cooldown, 0); }
    const n = [...s.creatures.values()].filter((c) => c.type === 'noctule' && c.home === o.id).length;
    expect(n).toBe(ORGANS.perchoir.brood);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'noctule', posture: 'garde' }).ok).toBe(true);
    expect(s.organs.get(o.id)?.posture).toBe('garde');
    for (let i = 0; i < 30; i++) spawnCreature(s, 'noctule', 1, 1);
    const avant = s.creatures.size;
    o.cooldown = 0; tickOrgans(s);
    expect(s.creatures.size).toBe(avant); // plafond atteint : rien de plus
  });
});

describe('le jour : elles dorment', () => {
  it('rentrent au perchoir, s\'y suspendent, ne bougent plus et ne chassent pas', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 20, 5, o);
    humain(s, 12, 1);
    run(s, 8 * TPS);
    expect(c.perche).toBe(true);
    const p = placeAuPerchoir(o, c.id);
    expect(c.x).toBeCloseTo(p.x, 6);
    expect(c.y).toBeCloseTo(p.y, 6);
    expect(Math.hypot(c.x - (o.x + 0.5), c.y - (o.y + 0.5))).toBeLessThan(1);
    const [x, y] = [c.x, c.y];
    run(s, 60);
    expect([c.x, c.y]).toEqual([x, y]);
    expect(c.target).toBe(0);
  });
  it('endormie, elle est à l\'abri : les humains ne la visent pas et ne la touchent pas', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10.4, 0.6, o);
    c.perche = true;
    const t = humain(s, 11.5, 0);
    const hp = c.hp;
    run(s, 4 * TPS);
    expect(c.hp).toBe(hp);
    expect(c.perche).toBe(true);
  });
  it('elle y soigne ses blessures', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10, 0, o); c.perche = true; c.hp = 5;
    run(s, 2 * TPS);
    expect(c.hp).toBeGreaterThan(5);
  });
  it('sans perchoir elle reste inactive près du cerveau, sans être à l\'abri', () => {
    const s = etat(JOUR);
    const c = noctule(s, 25, 0);
    const h = humain(s, 26, 0); const hp = h.hp;
    run(s, 10 * TPS);
    expect(c.perche).toBeUndefined();
    expect(h.hp).toBe(hp);
    expect(Math.hypot(c.x - 0.5, c.y - 0.5)).toBeLessThan(4);
  });
});

describe('la nuit : elles chassent', () => {
  it('à la tombée de la nuit elle se réveille, quitte le perchoir et attaque un humain', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10.4, 0.6, o); c.perche = true;
    const h = humain(s, 16, 0); const hp = h.hp;
    run(s, 8 * TPS);
    expect(c.perche).toBeUndefined();
    expect(h.hp).toBeLessThan(hp);
  });
  it('une endormie réveillée est de nouveau touchable', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10.4, 0.6, o); c.perche = true;
    run(s, 2);
    expect(c.perche).toBeUndefined();
  });
  it('sans proie elle tournoie en essaim autour de son perchoir', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    const cs = [1, 2, 3].map((i) => noctule(s, 10 + i * 0.3, 0.5, o));
    run(s, 4 * TPS);
    for (const c of cs) {
      expect(c.perche).toBeUndefined();
      expect(Math.hypot(c.x - (o.x + 0.5), c.y - (o.y + 0.5))).toBeLessThan(N.orbite + 1.5);
    }
    expect(new Set(cs.map((c) => c.x.toFixed(2))).size).toBe(3);
  });
  it('elle ne s\'en prend jamais aux avant-postes', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    noctule(s, 10, 0, o);
    const p = poste(s, 14, 0, 'avant-poste'); p.hp = p.maxHp = 500;
    run(s, 8 * TPS);
    expect(p.hp).toBe(500);
  });
  it('à l\'aube elle rentre au perchoir et se rendort, puis se réveille au soir', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10, 0, o);
    run(s, 2 * TPS);
    expect(c.perche).toBeUndefined();
    s.bac = { heure: 'jour' }; // l'aube
    c.x = 22; c.y = 7;
    run(s, 10 * TPS);
    expect(c.perche).toBe(true);
    s.bac = { heure: 'nuit' };
    run(s, 2);
    expect(c.perche).toBeUndefined();
  });
  it('le cycle naturel : endormie en plein jour, réveillée en pleine nuit, de nouveau endormie le matin', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10.3, 0.6, o);
    run(s, 2 * TPS);
    expect(c.perche).toBe(true);
    s.tick = NUIT - 5; run(s, 10);
    expect(c.perche).toBeUndefined();
    s.tick = 14400 - 200; c.x = 18; c.y = 6; // fin de nuit : le jour se lève
    run(s, 12 * TPS);
    expect(c.perche).toBe(true);
  });
});

describe('bonus de dégâts', () => {
  it('un humain isolé encaisse plus qu\'un humain entouré', () => {
    const mesure = (entoure: boolean): number => {
      const s = etat(NUIT);
      const c = noctule(s, 20, 0);
      const h = humain(s, 20.8, 0);
      if (entoure) { humain(s, 22, 1); humain(s, 19, 1.5); }
      c.cooldown = 0; c.target = h.id;
      const hp = h.hp;
      run(s, 1);
      return hp - h.hp;
    };
    const seul = mesure(false), groupe = mesure(true);
    expect(groupe).toBeGreaterThan(0);
    expect(seul / groupe).toBeCloseTo(N.isole, 1);
  });
  it('combinaison isolé, sans lumière', () => {
    expect(bonusNoctule(false, false)).toBeCloseTo(N.ombre, 6);
    expect(bonusNoctule(true, true)).toBeCloseTo(N.isole, 6);
    expect(bonusNoctule(true, false)).toBeCloseTo(N.isole * N.ombre, 6);
    expect(bonusNoctule(false, true)).toBe(1);
  });
});

describe('les projecteurs humains', () => {
  it('lumières : bastions, forteresse, camions et Zeppelin, la nuit seulement', () => {
    const s = etat(NUIT);
    poste(s, 30, 0, 'bastion');
    poste(s, 40, 0, 'forteresse');
    const z = humain(s, 50, 0); z.type = 'zeppelin'; z.sx = 52; z.sy = 3;
    const k = humain(s, 20, 5); k.type = 'camion';
    const l = lumieres(s, [...s.humans.values()]);
    expect(l.map((u) => u.r).sort()).toEqual([N.lumiere.camion, N.lumiere.zeppelin, N.lumiere.bastion, N.lumiere.forteresse].sort());
    s.tick = JOUR;
    expect(lumieres(s, [...s.humans.values()])).toEqual([]);
  });
  it('une noctule qui entre dans le faisceau d\'un bastion est éblouie : elle lâche sa proie, fuit et ne mord pas', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    const b = poste(s, 30, 0, 'bastion');
    const c = noctule(s, 28, 0, o);
    const h = humain(s, 29, 0);
    const hp = h.hp;
    run(s, 1);
    expect(c.ebl).toBeGreaterThan(s.tick);
    expect(c.target).toBe(0);
    const d0 = Math.hypot(c.x - (b.x + 0.5), c.y - (b.y + 0.5));
    run(s, N.ebloui - 3);
    expect(Math.hypot(c.x - (b.x + 0.5), c.y - (b.y + 0.5))).toBeGreaterThan(d0);
    expect(h.hp).toBe(hp);
  });
  it('elle évite les humains qui se tiennent sous un projecteur', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 10, 0);
    poste(s, 30, 0, 'bastion');
    const c = noctule(s, 22, 0, o);
    const h = humain(s, 30.5, 2); const hp = h.hp;
    run(s, 6 * TPS);
    expect(h.hp).toBe(hp);
    expect(c.hp).toBeGreaterThan(0);
  });
  it('les phares d\'un camion l\'éblouissent aussi', () => {
    const s = etat(NUIT);
    const k = humain(s, 20, 0); k.type = 'camion';
    const c = noctule(s, 21, 0);
    run(s, 1);
    expect(c.ebl).toBeGreaterThan(s.tick);
  });
  it('le projecteur du Zeppelin l\'éblouit là où il éclaire', () => {
    const s = etat(NUIT);
    const z = humain(s, 20, 0); z.type = 'zeppelin'; z.sx = 25; z.sy = 2;
    const dedans = noctule(s, 25.5, 2.5), dehors = noctule(s, 40, 0);
    run(s, 1);
    expect(dedans.ebl).toBeGreaterThan(s.tick);
    expect(dehors.ebl).toBeUndefined();
  });
  it('le jour les lumières sont éteintes : rien ne l\'éblouit', () => {
    const s = etat(JOUR);
    poste(s, 30, 0, 'bastion');
    const c = noctule(s, 29, 0);
    run(s, 1);
    expect(c.ebl).toBeUndefined();
  });
});

describe('postures et drapeau de ralliement, la nuit seulement', () => {
  it('Chasse avec un drapeau : elle y converge et frappe ce qui s\'y trouve, la nuit', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 4, 0);
    const c = noctule(s, 5, 0, o);
    setRalliement(s, { x: 40, y: 0 });
    const h = humain(s, 41, 1); const hp = h.hp; h.pris = 1e9; // immobile
    run(s, 12 * TPS);
    expect(h.hp).toBeLessThan(hp);
    expect(Math.hypot(c.x - 40, c.y)).toBeLessThan(6);
  });
  it('le jour le drapeau ne la réveille pas : elle dort sous le perchoir', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 4, 0);
    const c = noctule(s, 5, 0, o);
    setRalliement(s, { x: 40, y: 0 });
    const h = humain(s, 41, 1); const hp = h.hp;
    run(s, 12 * TPS);
    expect(c.perche).toBe(true);
    expect(h.hp).toBe(hp);
  });
  it('Garde : elle ne quitte pas les abords du perchoir la nuit', () => {
    const s = etat(NUIT);
    const o = perchoir(s, 4, 0); o.posture = 'garde';
    const c = noctule(s, 5, 0, o);
    humain(s, 40, 0);
    run(s, 10 * TPS);
    expect(Math.hypot(c.x - 4.5, c.y - 0.5)).toBeLessThan(14);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('le sommeil et l\'éblouissement survivent à une sauvegarde ; un état abîmé est oublié', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 10, 0);
    const c = noctule(s, 10.3, 0.6, o); c.perche = true; c.ebl = 5;
    const e = deserialize(serialize(s));
    const k = e.creatures.get(c.id) as Creature;
    expect(k.perche).toBe(true);
    expect(k.ebl).toBe(5);
    expect(e.organs.get(o.id)?.type).toBe('perchoir');
    c.perche = 'oui' as unknown as boolean; c.ebl = Number.NaN;
    const g = deserialize(serialize(s));
    const kk = g.creatures.get(c.id) as Creature;
    expect(kk.perche).toBeUndefined();
    expect(kk.ebl).toBeUndefined();
  });
  it('un cycle de nuit se rejoue à l\'identique, avant et après une sauvegarde', () => {
    const monte = (): GameState => {
      const s = etat(NUIT - 200);
      const o = perchoir(s, 10, 0);
      for (let i = 0; i < 5; i++) noctule(s, 10 + i * 0.2, 0.5, o);
      const k = humain(s, 24, 2); k.type = 'camion'; k.pris = 1e9; // des phares
      humain(s, 20, 1); humain(s, 26, 3);
      return s;
    };
    const vue = (s: GameState): string => JSON.stringify([...s.creatures.values()].map((c) => [c.id, +c.x.toFixed(6), +c.y.toFixed(6), +c.hp.toFixed(3), c.perche ?? false, c.ebl ?? 0]).concat([...s.humans.values()].map((h) => [h.id, +h.hp.toFixed(3)])));
    const a = monte(), b = monte();
    run(a, 600); run(b, 300);
    const r = deserialize(serialize(b));
    run(r, 300); run(b, 300);
    expect(vue(r)).toBe(vue(b));
    expect(vue(a)).toBe(vue(b));
  });
});

describe('rendu', () => {
  function recorder(): { g: never; log: string[] } {
    const log: string[] = [];
    const g = new Proxy({}, {
      get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
      set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
    });
    return { g: g as never, log };
  }
  const dessin = (t: number, etat?: Parameters<typeof drawCreature>[8]): string => {
    const r = recorder(); drawCreature(r.g, 'noctule', 10, 10, 32, 0.3, t, CREATURES.noctule.color, etat); return r.log.join('|');
  };
  afterEach(() => { fixerStyle('classique'); });
  it('les ailes battent vite ; Effets réduits (t = 0) : image fixe, ailes ouvertes', () => {
    expect(dessin(0.01)).not.toBe(dessin(0.05));
    expect(dessin(0)).toBe(dessin(0));
    expect(dessin(0.3).length).toBeGreaterThan(1500);
    expect(rayonCreature('noctule')).toBeGreaterThan(0.2);
  });
  it('endormie : une silhouette repliée, tête en bas, bien différente de l\'éveillée, respiration figée en Effets réduits', () => {
    const dort = (t: number): string => dessin(t, { noctule: { dort: true, seed: 3 } });
    expect(dort(0)).not.toBe(dessin(0));
    expect(dort(0.3)).not.toBe(dort(1.1));
    expect(dort(0)).toBe(dort(0));
  });
  it('les yeux ne luisent que la nuit tombée ; éblouie, ils virent au blanc', () => {
    expect(yeuxLuisent(0)).toBe(false);
    expect(yeuxLuisent(0.2)).toBe(false);
    expect(yeuxLuisent(0.8)).toBe(true);
    const jour = dessin(0.3, { noctule: { nuit: 0 } }), nuit = dessin(0.3, { noctule: { nuit: 1 } }), blanc = dessin(0.3, { noctule: { nuit: 1, ebloui: true } });
    expect(new Set([jour, nuit, blanc]).size).toBe(3);
  });
  it('qualité Basse : moins de traits (plus de festons ni de doigts)', () => {
    expect(dessin(0.3, { noctule: { detail: false } }).length).toBeLessThan(dessin(0.3, { noctule: { detail: true } }).length);
  });
  it('chaque style a son dessin (halo additif en Néon et en Classique la nuit, jamais en Encre)', () => {
    const a = dessin(0.3, { noctule: { nuit: 1 } });
    fixerStyle('neon'); const n = dessin(0.3, { noctule: { nuit: 1 } });
    fixerStyle('encre'); const e = dessin(0.3, { noctule: { nuit: 1 } });
    expect(new Set([a, n, e]).size).toBe(3);
    expect(n).toContain('lighter');
    expect(a).toContain('lighter');
    expect(e).not.toContain('lighter');
  });
  it('le Perchoir a sa forme dédiée, qui respire, et les modes de couleurs une teinte', () => {
    expect(ORGAN_SHAPES.has('perchoir')).toBe(true);
    const org = (t: number): string => { const r = recorder(); drawOrgan(r.g, 'perchoir', 10, 10, 32, t, ORGANS.perchoir.color); return r.log.join('|'); };
    expect(org(0)).not.toBe(org(1.2));
    expect(org(0)).toBe(org(0));
    expect(org(0).length).toBeGreaterThan(1500);
    const dalto = paletteCouleurs('daltonisme');
    expect(dalto.amis.noctule).toBeDefined();
    expect(dalto.amis.perchoir).toBeDefined();
  });
});
