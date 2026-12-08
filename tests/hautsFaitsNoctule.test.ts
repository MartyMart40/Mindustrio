// Hauts faits des noctules, des fusées éclairantes et des vessies : Chasse de nuit, Ombre mortelle, Aube au complet, Grande nichée,
// Dernière lueur, Pluie de filaments. Déclenchement et non-déclenchement, sauvegarde des compteurs, bac à sable, aucun effet sur le jeu.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { FUSEE as F, HAUTS_FAITS_NEUFS as NEUFS, VESSIE } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { nuitKraken } from '../src/sim/kraken';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Human, HumanId, Organ } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { vessieEnVol } from '../src/sim/vessie';
import { HAUTS_FAITS, iconeHautFait, verifier } from '../src/ui/hautsFaits';
import { makeState, resetWorld } from './_fauxMonde';

const fait = (id: string) => HAUTS_FAITS.find((f) => f.id === id)!;
const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');
const IDS = ['chasse-de-nuit', 'ombre-mortelle', 'aube-au-complet', 'grande-nichee', 'derniere-lueur', 'pluie-de-filaments'];
const NUIT = 7200;
const JOUR = 0;

function etat(tick: number, planete = 2): GameState {
  const s = makeState(100000);
  s.tick = tick;
  s.planet = planete;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function soldat(s: GameState, x: number, y: number, hp: number): Human {
  const h = spawnHuman(s, 'soldat', x, y);
  h.hp = h.maxHp = hp; h.ttl = 1e9; h.retarget = 1e9;
  return h;
}
function perchoir(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'perchoir', x, y, hp: 240, maxHp: 240, connected: true, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function noctule(s: GameState, x: number, y: number): Creature {
  const c = spawnCreature(s, 'noctule', x, y);
  c.hp = c.maxHp = 1e6;
  return c;
}

beforeEach(() => resetWorld());

describe('fiches', () => {
  it('chacun existe, a un nom, une description et une icône, sans tiret long ni apostrophe droite', () => {
    for (const id of IDS) {
      const f = fait(id);
      expect(f, id).toBeDefined();
      expect(f.nom.length).toBeGreaterThan(3);
      expect(f.description.length).toBeGreaterThan(10);
      expect(TIRET.test(f.nom + f.description)).toBe(false);
      expect(/'/.test(f.nom + f.description)).toBe(false);
      expect(/\bcases?\b/.test(f.description)).toBe(false);
      expect(iconeHautFait(id)).not.toBe('✦');
    }
  });
  it('aucun ne se déclenche sur une partie neuve, et le bac à sable ne compte pas', () => {
    const s = makeState(1000);
    for (const id of IDS) expect(fait(id).test(s), id).toBe(false);
    s.noctuleTues = 1e4; s.noctuleOmbre = 1e4; s.noctuleEclos = 1e4; s.tireursEteints = 1e4; s.vessieAbattus = 1e4; s.nuitsIntactes = 3;
    for (const id of IDS) expect(fait(id).test(s), id).toBe(true);
    s.bac = {} as never;
    const m: Record<string, string> = {};
    expect(verifier(s, m)).toEqual([]);
    expect(m).toEqual({});
  });
  it('les barres de progression suivent les compteurs', () => {
    const s = makeState(1000);
    s.noctuleTues = 40; s.noctuleOmbre = 5; s.noctuleEclos = 7; s.tireursEteints = 1; s.vessieAbattus = 9;
    expect(fait('chasse-de-nuit').progres!(s)).toEqual({ val: 40, max: NEUFS.noctuleTues });
    expect(fait('ombre-mortelle').progres!(s)).toEqual({ val: 5, max: NEUFS.noctuleOmbre });
    expect(fait('grande-nichee').progres!(s)).toEqual({ val: 7, max: NEUFS.noctuleEclos });
    expect(fait('derniere-lueur').progres!(s)).toEqual({ val: 1, max: NEUFS.tireursEteints });
    expect(fait('pluie-de-filaments').progres!(s)).toEqual({ val: 9, max: NEUFS.vessieAbattus });
  });
});

describe('Chasse de nuit et Ombre mortelle', () => {
  it('une noctule qui achève un humain isolé et dans l\'ombre compte pour les deux', () => {
    const s = etat(NUIT);
    perchoir(s, 10, 0);
    noctule(s, 14, 0);
    soldat(s, 16, 0, 1);
    run(s, 6 * 30);
    expect(s.noctuleTues).toBe(1);
    expect(s.noctuleOmbre).toBe(1);
    expect(fait('chasse-de-nuit').test(s)).toBe(false);
    s.noctuleTues = NEUFS.noctuleTues;
    expect(fait('chasse-de-nuit').test(s)).toBe(true);
    s.noctuleOmbre = NEUFS.noctuleOmbre - 1;
    expect(fait('ombre-mortelle').test(s)).toBe(false);
    s.noctuleOmbre = NEUFS.noctuleOmbre;
    expect(fait('ombre-mortelle').test(s)).toBe(true);
  });
  it('un humain tué au milieu des siens compte pour la chasse seulement', () => {
    const s = etat(NUIT);
    perchoir(s, 10, 0);
    noctule(s, 14, 0);
    soldat(s, 16, 0, 1);
    soldat(s, 17, 0.5, 1e9);
    run(s, 6 * 30);
    expect(s.noctuleTues).toBe(1);
    expect(s.noctuleOmbre).toBeUndefined();
  });
  it('un humain tué par autre chose qu\'une noctule ne compte pas', () => {
    const s = etat(NUIT);
    soldat(s, 16, 0, 1).hp = 0;
    run(s, 3);
    expect(s.noctuleTues).toBeUndefined();
    expect(s.noctuleOmbre).toBeUndefined();
  });
});

describe('Aube au complet : une nuit entière sans perdre une noctule', () => {
  /** dernier tic de nuit d'un cycle : le jour se lève au tic suivant */
  const aube = (() => { let t = 7200; while (nuitKraken(t + 1) >= 0.35) t++; return t; })();
  function nuit(n: number, perdre: boolean): GameState {
    const s = etat(aube - 3);
    perchoir(s, 10, 0);
    const cs = Array.from({ length: n }, (_, i) => noctule(s, 10 + i * 0.2, 0.5));
    run(s, 1);
    expect(s.nuitNoctules).toEqual({ perdue: false });
    if (perdre) cs[0].hp = 0;
    run(s, 6);
    return s;
  }
  it('assez de noctules au lever du jour, aucune perdue : la nuit compte, le suivi est effacé', () => {
    const s = nuit(NEUFS.nuitNoctules, false);
    expect(s.nuitsIntactes).toBe(1);
    expect(s.nuitNoctules).toBeUndefined();
    expect(fait('aube-au-complet').test(s)).toBe(true);
  });
  it('une noctule perdue pendant la nuit, ou pas assez de noctules : rien', () => {
    expect(nuit(NEUFS.nuitNoctules, true).nuitsIntactes).toBeUndefined();
    const peu = nuit(NEUFS.nuitNoctules - 1, false);
    expect(peu.nuitsIntactes).toBeUndefined();
    expect(fait('aube-au-complet').test(peu)).toBe(false);
  });
  it('de jour, aucun suivi ; la nuit se compte une seule fois', () => {
    const j = etat(JOUR);
    run(j, 5);
    expect(j.nuitNoctules).toBeUndefined();
    const s = nuit(NEUFS.nuitNoctules, false);
    run(s, 50);
    expect(s.nuitsIntactes).toBe(1);
  });
  it('le suivi de la nuit survit à la sauvegarde ; un suivi abîmé est oublié', () => {
    const s = etat(NUIT);
    run(s, 1);
    s.nuitNoctules!.perdue = true;
    expect(deserialize(serialize(s)).nuitNoctules).toEqual({ perdue: true });
    const abime = deserialize(serialize(s).replace('"perdue":true', '"perdue":3'));
    expect(abime.nuitNoctules).toBeUndefined();
  });
});

describe('Grande nichée : noctules écloses', () => {
  it('chaque éclosion au Perchoir compte, pas les noctules posées à la main', () => {
    const s = etat(JOUR);
    const o = perchoir(s, 3, 0); o.cooldown = 0;
    s.stock.biomasse = 100000; s.stock.chitine = 1000;
    spawnCreature(s, 'noctule', 1, 1);
    expect(s.noctuleEclos).toBeUndefined();
    for (let i = 0; i < 400; i++) { s.tick++; tickOrgans(s); o.cooldown = Math.min(o.cooldown, 0); }
    const n = [...s.creatures.values()].filter((c) => c.type === 'noctule' && c.home === o.id).length;
    expect(n).toBeGreaterThan(0);
    expect(s.noctuleEclos).toBe(n);
    s.noctuleEclos = NEUFS.noctuleEclos - 1;
    expect(fait('grande-nichee').test(s)).toBe(false);
    s.noctuleEclos = NEUFS.noctuleEclos;
    expect(fait('grande-nichee').test(s)).toBe(true);
  });
});

describe('Dernière lueur : lance-filets abattu sous une fusée', () => {
  function tireur(s: GameState, x: number): Human {
    const h = spawnHuman(s, 'lancefilets', x, 0);
    h.hp = h.maxHp = 1e6; h.ttl = 1e9; h.retarget = 1e9;
    return h;
  }
  it('abattu pendant que la fusée brûle : compte ; sans fusée, fusée éteinte ou lointaine : non', () => {
    const s = etat(NUIT);
    const h = tireur(s, 20);
    s.fusees = [{ x0: 20, y0: 0, x: 21, y: 0, t: F.montee + 5 }];
    h.hp = 0;
    run(s, 1);
    expect(s.tireursEteints).toBe(1);

    const t = etat(NUIT);
    tireur(t, 20).hp = 0;
    run(t, 1);
    expect(t.tireursEteints).toBeUndefined();

    const l = etat(NUIT);
    tireur(l, 20).hp = 0;
    l.fusees = [{ x0: 40, y0: 0, x: 40, y: 0, t: F.montee + 5 }];
    run(l, 1);
    expect(l.tireursEteints).toBeUndefined();

    const m = etat(NUIT);
    tireur(m, 20).hp = 0;
    m.fusees = [{ x0: 20, y0: 0, x: 20, y: 0, t: 3 }]; // encore en montée : n'éclaire pas
    run(m, 1);
    expect(m.tireursEteints).toBeUndefined();
  });
  it('un autre humain tombé sous la fusée ne compte pas ; trois tireurs : se déclenche', () => {
    const s = etat(NUIT);
    s.fusees = [{ x0: 20, y0: 0, x: 20, y: 0, t: F.montee + 5 }];
    soldat(s, 20, 0, 1).hp = 0;
    run(s, 1);
    expect(s.tireursEteints).toBeUndefined();
    s.tireursEteints = NEUFS.tireursEteints - 1;
    expect(fait('derniere-lueur').test(s)).toBe(false);
    s.tireursEteints = NEUFS.tireursEteints;
    expect(fait('derniere-lueur').test(s)).toBe(true);
  });
});

describe('Pluie de filaments : volants abattus par les vessies', () => {
  function monde(): GameState {
    const s = makeState(1000);
    s.stock.fer = 1000; s.stock.methane = 5000; s.stock.chitine = 5000; s.stock.or = 5000; s.stock.biomasse = 20000;
    s.evo.stage = 3;
    rebuildDerived(s);
    startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
    while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
    return s;
  }
  function envolee(s: GameState): Organ {
    expect(placeOrgan(s, 'vessie', 8, 0).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(8, 0)) as number) as Organ;
    o.building = 0;
    run(s, VESSIE.lift + 3);
    expect(vessieEnVol(o)).not.toBeNull();
    return o;
  }
  const humain = (s: GameState, type: HumanId, x: number, y: number, hp: number): Human => {
    const h = spawnHuman(s, type, x, y);
    h.ttl = 1e9; h.retarget = 1e9; h.hp = h.maxHp = hp;
    return h;
  };
  it('un drone achevé par les filaments compte ; un drone qui survit ou un soldat, non', () => {
    const s = monde();
    const v = envolee(s).vessie!;
    humain(s, 'drone', v.x + 3, v.y + 1, 1);
    humain(s, 'drone', v.x - 4, v.y, 1e7);
    humain(s, 'soldat', v.x + 1, v.y + 1, 1);
    run(s, VESSIE.strike * 3);
    expect(s.vessieAbattus).toBe(1);
    s.vessieAbattus = NEUFS.vessieAbattus - 1;
    expect(fait('pluie-de-filaments').test(s)).toBe(false);
    s.vessieAbattus = NEUFS.vessieAbattus;
    expect(fait('pluie-de-filaments').test(s)).toBe(true);
  });
});

describe('sauvegarde des compteurs', () => {
  it('ils survivent à la sauvegarde ; une ancienne sauvegarde n\'en a pas ; un compteur abîmé est oublié', () => {
    const cles = ['noctuleTues', 'noctuleOmbre', 'noctuleEclos', 'tireursEteints', 'vessieAbattus', 'nuitsIntactes'] as const;
    const s = makeState(1000);
    for (const k of cles) expect(s[k]).toBeUndefined();
    cles.forEach((k, i) => { s[k] = i + 2; });
    const r = deserialize(serialize(s));
    expect(cles.map((k) => r[k])).toEqual([2, 3, 4, 5, 6, 7]);
    const neuf = deserialize(serialize(makeState(1000)));
    for (const k of cles) expect(neuf[k]).toBeUndefined();
    const abime = deserialize(serialize(s).replace('"noctuleTues":2', '"noctuleTues":-3').replace('"vessieAbattus":6', '"vessieAbattus":null'));
    expect(abime.noctuleTues).toBeUndefined();
    expect(abime.vessieAbattus).toBeUndefined();
    expect(abime.noctuleOmbre).toBe(3);
  });
});
