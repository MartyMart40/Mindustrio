// Serpent céleste : fiche et coût, déblocage, couvaison, vol en anneaux, plongeon, dégâts des anneaux, sauvegarde, déterminisme.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, ORGANS, SERPENT } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { initSerpent, noterMega, serpentAlt, serpentAnneaux, serpentDebloque } from '../src/sim/serpent';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Organ, Outpost } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import { drawCreature, rayonCreature } from '../src/render/shapes';
import type { EtatCreature } from '../src/render/shapes';
import { Juice } from '../src/render/juice';
import { consigneModel } from '../src/ui/consignes';
import { ECHELLE_SFX, SONS_ALERTE } from '../src/ui/mixage';
import { makeState, resetWorld } from './_fauxMonde';

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 20000; s.stock.chitine = 20000; s.stock.or = 20000; s.stock.neurogel = 20000; s.stock.ichor = 500;
  s.stock.biomasse = 400000;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function cocon(s: GameState, x = 5, y = 2): Organ {
  expect(placeOrgan(s, 'cocon_royal', x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
const ticOrgans = (s: GameState, n = 1): void => { for (let i = 0; i < n; i++) { s.tick++; tickOrgans(s); } };
function combatEtat(): GameState {
  const s = makeState(1000);
  for (let x = -2; x <= 80; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
const runCombat = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function bastion(s: GameState, x: number, y: number): Outpost {
  const o: Outpost = { id: s.nextId++, x, y, hp: 6000, maxHp: 6000, cooldown: 1e9, spawnTimer: 1e9, level: 1, kind: 'bastion', reserve: 10 };
  s.outposts.set(o.id, o);
  return o;
}
/** un camp de siège : une couveuse en posture Assaut près du bastion (sans elle, aucune cible de conquête n'est assiégeable) */
function camp(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'couveuse', x, y, hp: 100, maxHp: 100, connected: true, cooldown: 1e9, building: 0, posture: 'siege' };
  s.organs.set(o.id, o);
  return o;
}
const serpentDe = (s: GameState): Creature | undefined => [...s.creatures.values()].find((c) => c.type === 'serpent');

beforeEach(() => resetWorld());

describe('Serpent céleste : fiche et coût', () => {
  const p = CREATURES.serpent, po = CREATURES.portenuee;
  it('est une méga volante plafonnée à une, la plus résistante du jeu', () => {
    expect(p.mega).toBe(true);
    expect(p.flying).toBe(true);
    expect(p.cap).toBe(1);
    for (const id of ['leviathan', 'behemoth', 'reine', 'portenuee'] as const) expect(p.hp).toBeGreaterThan(CREATURES[id].hp);
  });
  it('coûte environ trois fois le Porte-nuée en matières rares, et plus cher que tout le reste', () => {
    const c = p.cost!, r = po.cost!;
    for (const k of ['or', 'neurogel', 'ichor'] as const) {
      const rapport = (c[k] as number) / (r[k] as number);
      expect(rapport).toBeGreaterThan(2.5);
      expect(rapport).toBeLessThan(3.5);
    }
    for (const k of Object.keys(r) as (keyof typeof r)[]) expect(c[k] as number).toBeGreaterThan(r[k] as number);
  });
  it('éclôt très lentement, et se choisit au Cocon royal avec les autres', () => {
    expect(p.hatchTicks).toBeGreaterThanOrEqual(po.hatchTicks!);
    expect(SERPENT.couvaison + (ORGANS.cocon_royal.spawnTicks ?? 0)).toBeGreaterThanOrEqual(5 * 60 * TPS);
    expect(ORGANS.cocon_royal.spawns).toContain('serpent');
    expect(ORGANS.cocon_royal.stage).toBe(4);
  });
});

describe('déblocage : deux méga-bibittes différentes', () => {
  it('le compteur ignore les doublons et le serpent lui-même ; l événement part une seule fois', () => {
    const s = makeState(1000);
    expect(serpentDebloque(s)).toBe(false);
    expect(noterMega(s, 'reine')).toBe(false);
    expect(noterMega(s, 'reine')).toBe(false);
    expect(serpentDebloque(s)).toBe(false);
    expect(noterMega(s, 'behemoth')).toBe(true);
    expect(serpentDebloque(s)).toBe(true);
    expect(noterMega(s, 'leviathan')).toBe(false);
    expect(s.megasEclos).toEqual(['reine', 'behemoth', 'leviathan']);
  });
  it('la consigne Serpent est refusée tant que c est verrouillé, acceptée ensuite', () => {
    const s = monde();
    const o = cocon(s);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'serpent' }).ok).toBe(false);
    expect(o.hatch).toBeUndefined();
    s.megasEclos = ['reine', 'behemoth'];
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'serpent' }).ok).toBe(true);
    expect(o.hatch).toBe('serpent');
  });
  it('deux méga écloses au Cocon royal débloquent le serpent (compteur sauvegardé)', () => {
    const s = monde();
    const o = cocon(s);
    for (const t of ['behemoth', 'leviathan'] as const) {
      applyCommand(s, { type: 'consigne', id: o.id, hatch: t });
      o.cooldown = 0;
      ticOrgans(s);
      for (const c of [...s.creatures.values()]) s.creatures.delete(c.id);
    }
    expect(s.megasEclos).toEqual(['behemoth', 'leviathan']);
    expect(s.events.filter((e) => e.type === 'serpentPret')).toHaveLength(1);
    expect(deserialize(serialize(s)).megasEclos).toEqual(['behemoth', 'leviathan']);
  });
  it('un serpent forcé par une vieille sauvegarde ne naît pas tant que c est verrouillé', () => {
    const s = monde();
    const o = cocon(s);
    o.hatch = 'serpent';
    o.cooldown = 0;
    ticOrgans(s, 5);
    expect(s.creatures.size).toBe(0);
    expect(o.couve).toBeUndefined();
  });
});

describe('couvaison et éclosion', () => {
  it('commence par une très longue couvaison, puis éclôt au prix exact', () => {
    const s = monde();
    s.megasEclos = ['reine', 'behemoth'];
    const o = cocon(s);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'serpent', posture: 'siege' });
    o.cooldown = 0;
    const st0 = { ...s.stock };
    ticOrgans(s);
    expect(s.creatures.size).toBe(0);
    expect(o.couve).toBe(true);
    expect(o.cooldown).toBeGreaterThanOrEqual(SERPENT.couvaison);
    expect(s.stock).toEqual(st0);
    o.cooldown = 0;
    ticOrgans(s);
    const c = serpentDe(s) as Creature;
    expect(c).toBeDefined();
    expect(o.couve).toBeUndefined();
    const cost = CREATURES.serpent.cost!;
    for (const k of Object.keys(cost) as (keyof typeof cost)[]) expect(st0[k] - s.stock[k]).toBeCloseTo(cost[k] as number, 6);
    expect(s.events.filter((e) => e.type === 'megaEclot')).toEqual([expect.objectContaining({ creature: 'serpent' })]);
    expect(o.cooldown).toBeGreaterThanOrEqual(CREATURES.serpent.hatchTicks!);
  });
  it('rien ne naît sans la fortune, ni un second serpent', () => {
    const s = monde();
    s.megasEclos = ['reine', 'behemoth'];
    const o = cocon(s);
    applyCommand(s, { type: 'consigne', id: o.id, hatch: 'serpent' });
    o.couve = true; o.cooldown = 0;
    s.stock.neurogel = (CREATURES.serpent.cost!.neurogel as number) - 1;
    ticOrgans(s, 10);
    expect(s.creatures.size).toBe(0);
    s.stock.neurogel = 99999;
    ticOrgans(s);
    expect(s.creatures.size).toBe(1);
    o.couve = true; o.cooldown = 0;
    ticOrgans(s, 5);
    expect(s.creatures.size).toBe(1);
  });
});

describe('corps en anneaux', () => {
  it('garde sa longueur : les anneaux suivent la tête à distance fixe', () => {
    const s = combatEtat();
    const c = spawnCreature(s, 'serpent', 0, 0);
    runCombat(s, 400);
    const r = c.sp!.ring;
    expect(r).toHaveLength(2 * SERPENT.anneaux);
    let px = c.x, py = c.y;
    for (let i = 0; i < r.length; i += 2) {
      const d = Math.hypot(px - r[i], py - r[i + 1]);
      expect(d).toBeLessThanOrEqual(SERPENT.ecart + 1e-6);
      expect(d).toBeGreaterThan(SERPENT.ecart * 0.5);
      px = r[i]; py = r[i + 1];
    }
  });
  it('raccourcit avec la vie, sans passer sous le minimum', () => {
    expect(serpentAnneaux(1)).toBe(SERPENT.anneaux);
    expect(serpentAnneaux(0)).toBe(SERPENT.minAnneaux);
    expect(serpentAnneaux(0.5)).toBeLessThan(SERPENT.anneaux);
    expect(serpentAnneaux(0.5)).toBeGreaterThan(SERPENT.minAnneaux);
    let prev = 99;
    for (let k = 10; k >= 0; k--) { const n = serpentAnneaux(k / 10); expect(n).toBeLessThanOrEqual(prev); prev = n; }
  });
  it('ondule : son cap change sans cesse même sans cible', () => {
    const s = combatEtat();
    const c = spawnCreature(s, 'serpent', 0, 0);
    const caps = new Set<number>();
    for (let i = 0; i < 60; i++) { runCombat(s, 1); caps.add(+(c.sp!.ha).toFixed(5)); }
    expect(caps.size).toBeGreaterThan(30);
  });
});

describe('plongeon', () => {
  function duel(): { s: GameState; c: Creature; b: Outpost } {
    const s = combatEtat();
    const b = bastion(s, 40, 0);
    b.cooldown = 1e9;
    const c = spawnCreature(s, 'serpent', 20, 0);
    c.home = camp(s, 36, 8).id;
    c.sp = initSerpent(c, 0);
    c.maxHp = c.hp = 1e9;
    return { s, c, b };
  }
  it('plonge sur un bastion, le traverse en ligne, le blesse lourdement, puis se recharge', () => {
    const { s, c, b } = duel();
    let plonge = false, impact = false, fin = false;
    for (let i = 0; i < 12 * TPS && !fin; i++) {
      runCombat(s, 1);
      for (const e of s.events) { if (e.type === 'serpentPlonge') plonge = true; if (e.type === 'serpentImpact') impact = true; }
      s.events.length = 0;
      if (plonge && c.sp!.dive === 0) fin = true;
    }
    expect(plonge).toBe(true);
    expect(impact).toBe(true);
    expect(fin).toBe(true);
    expect(c.cooldown).toBeGreaterThan(SERPENT.recharge - 10);
    expect(c.x).toBeGreaterThan(b.x); // il est passé de l'autre côté
    expect(Math.abs(c.y)).toBeLessThan(3); // en ligne droite
    expect(b.hp).toBeLessThan(b.maxHp * 0.8);
    expect(b.hp).toBeGreaterThan(0);
  });
  it('ne replonge pas pendant la recharge', () => {
    const { s, c } = duel();
    let plongees = 0;
    for (let i = 0; i < 30 * TPS; i++) {
      runCombat(s, 1);
      for (const e of s.events) if (e.type === 'serpentPlonge') plongees++;
      s.events.length = 0;
    }
    expect(plongees).toBe(1);
    expect(c.cooldown).toBeGreaterThan(0);
  });
  it('chaque anneau frappe ce qui est sous le corps : un humain sur la trajectoire est fauché, pas un voisin éloigné', () => {
    const { s, c } = duel();
    const dessous = spawnHuman(s, 'titan', 30, 0);
    const loin = spawnHuman(s, 'titan', 30, 6);
    for (const h of [dessous, loin]) { h.hp = 1e6; h.maxHp = 1e6; h.ttl = 1e9; h.cooldown = 1e9; h.retarget = 1e9; h.target = null; }
    for (let i = 0; i < 10 * TPS; i++) runCombat(s, 1);
    expect(c.sp).toBeDefined();
    expect(1e6 - dessous.hp).toBeGreaterThan(300);
    expect(loin.hp).toBe(1e6);
  });
  it('un corps raccourci frappe avec moins d anneaux', () => {
    const jouer = (part: number): number => {
      const { s, c, b } = duel();
      c.maxHp = 1e9; c.hp = 1e9 * part;
      for (let i = 0; i < 12 * TPS; i++) runCombat(s, 1);
      return b.maxHp - b.hp;
    };
    expect(jouer(0.1)).toBeLessThan(jouer(1));
  });
  it('altitude : en croisière 1, au ras du sol en plein plongeon', () => {
    expect(serpentAlt({ ha: 0, dive: 0, len: 0, ring: [] })).toBe(1);
    expect(serpentAlt({ ha: 0, dive: 50, len: 100, ring: [] })).toBeLessThan(0.4);
    expect(serpentAlt({ ha: 0, dive: 99, len: 100, ring: [] })).toBeGreaterThan(0.9);
  });
  it('les bastions le visent : baliste lourde et canon', () => {
    const s = combatEtat();
    const b = bastion(s, 40, 0);
    b.cooldown = 0; b.baliste = true; b.baliCd = 1;
    const c = spawnCreature(s, 'serpent', 38, 0);
    c.cooldown = 1e9;
    const hp = c.hp;
    runCombat(s, 40);
    expect(c.hp).toBeLessThan(hp);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('aller-retour avec un serpent en vol et un autre en pleine plongée', () => {
    for (const plongee of [false, true]) {
      resetWorld();
      const s = combatEtat();
      bastion(s, 40, 0);
      const c = spawnCreature(s, 'serpent', 20, 0);
      c.home = camp(s, 36, 8).id;
      c.sp = initSerpent(c, 0);
      if (!plongee) c.cooldown = 1000;
      rebuildDerived(s);
      s.megasEclos = ['reine', 'behemoth'];
      runCombat(s, plongee ? 40 : 10);
      if (plongee) expect(c.sp!.dive).toBeGreaterThan(0);
      else expect(c.sp!.dive).toBe(0);
      const txt = serialize(s);
      const r = deserialize(txt);
      expect(serialize(r)).toBe(txt);
      const c2 = r.creatures.get(c.id) as Creature;
      expect(c2.sp).toEqual(c.sp);
      expect(r.megasEclos).toEqual(['reine', 'behemoth']);
      // la suite est identique des deux côtés
      runCombat(s, 300); runCombat(r, 300);
      expect(serialize(r)).toBe(serialize(s));
    }
  });
  it('une chaîne abîmée dans la sauvegarde est oubliée et se reforme', () => {
    const s = combatEtat();
    const c = spawnCreature(s, 'serpent', 20, 0);
    runCombat(s, 5);
    const txt = serialize(s).replace(/"ring":\[[^\]]*\]/, '"ring":[1,2]');
    const r = deserialize(txt);
    expect((r.creatures.get(c.id) as Creature).sp).toBeUndefined();
    runCombat(r, 3);
    expect((r.creatures.get(c.id) as Creature).sp!.ring).toHaveLength(2 * SERPENT.anneaux);
  });
  it('même graine, même serpent, même partie', () => {
    const jouer = (): string => {
      const s = combatEtat();
      s.rng = 7;
      bastion(s, 40, 0);
      camp(s, 36, 8);
      for (let i = 0; i < 5; i++) { const h = spawnHuman(s, 'soldat', 35 + i, i - 2); h.ttl = 1e9; }
      spawnCreature(s, 'serpent', 20, 0);
      runCombat(s, 1500);
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });
});

describe('haut fait Dragon des cieux', () => {
  it('se débloque quand un serpent est éclos (ou vit)', () => {
    const hf = HAUTS_FAITS.find((x) => x.id === 'dragon-des-cieux');
    expect(hf).toBeDefined();
    expect(hf!.nom).toBe('Dragon des cieux');
    const s = combatEtat();
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'dragon-des-cieux')).toBe(false);
    spawnCreature(s, 'serpent', 0, 0);
    s.megasEclos = ['reine', 'behemoth', 'serpent'];
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'dragon-des-cieux')).toBe(true);
  });
});

describe('interface, dessin et son', () => {
  function recorder(): { g: never; log: string[] } {
    const log: string[] = [];
    const g = new Proxy({}, {
      get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
      set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
    });
    return { g: g as never, log };
  }
  const etat = (n: number, dive = false, calm = false): EtatCreature => {
    const ring: number[] = [];
    for (let i = 1; i <= SERPENT.anneaux; i++) ring.push(10 - i, 10);
    return { serpent: { ring, n, alt: dive ? 0.3 : 1, dive, px: 0, dx: 0, dy: 0, calm } };
  };
  const dessin = (e: EtatCreature | undefined, t = 1.5): string[] => { const r = recorder(); drawCreature(r.g, 'serpent', 10, 10, 1, 0, t, CREATURES.serpent.color, e); return r.log; };

  it('se dessine avec ou sans état, et raccourcit avec le nombre d anneaux', () => {
    expect(dessin(undefined).length).toBeGreaterThan(50);
    const long = dessin(etat(13)).length, court = dessin(etat(5)).length;
    expect(court).toBeLessThan(long);
    expect(rayonCreature('serpent')).toBeGreaterThan(rayonCreature('portenuee') - 0.5);
  });
  it('la traînée de plongeon s ajoute, et le vent disparaît en Effets réduits', () => {
    const vol = dessin(etat(13)).length, plongee = dessin(etat(13, true)).length, calme = dessin(etat(13, true, true)).length;
    expect(plongee).toBeGreaterThan(vol);
    expect(calme).toBeLessThan(plongee);
  });
  it('les nageoires ondulent avec l horloge et restent figées à t = 0', () => {
    expect(dessin(etat(13), 1).join('|')).not.toBe(dessin(etat(13), 2).join('|'));
    expect(dessin(etat(13), 0).join('|')).toBe(dessin(etat(13), 0).join('|'));
  });
  it('la fiche du Cocon royal grise le Serpent tant qu il est verrouillé', () => {
    const s = monde();
    const o = cocon(s);
    const verrouille = consigneModel(o, 0, s)!.eclosion.find((e) => e.id === 'serpent')!;
    expect(verrouille.verrou).toBeDefined();
    s.megasEclos = ['reine', 'behemoth'];
    expect(consigneModel(o, 0, s)!.eclosion.find((e) => e.id === 'serpent')!.verrou).toBeUndefined();
  });
  it('le cri du serpent est mixé comme une alerte rare', () => {
    expect(ECHELLE_SFX.serpent).toBeGreaterThanOrEqual(1);
    expect(SONS_ALERTE).toContain('serpent');
  });
  it('la secousse du choc est coupée en Effets réduits', () => {
    const s = combatEtat();
    const r = new Juice();
    r.reduced = true;
    r.onEvent({ type: 'serpentImpact', x: 0, y: 0 }, s);
    expect((r as unknown as { shAmp: number }).shAmp).toBe(0);
  });
});
