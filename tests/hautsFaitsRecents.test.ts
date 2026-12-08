// Hauts faits récents : drapeau de ralliement, marais toxique, méduse céleste, Reine des tempêtes, lance-ciel, interface repliée.
// Chaque haut fait : déclenchement et non-déclenchement ; les compteurs sont sauvegardés, une ancienne sauvegarde se charge, le bac à sable ne compte pas.
import { describe, expect, it } from 'vitest';

import { HAUTS_FAITS_NEUFS as NEUFS, TOXIQUE } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { drapeauProche, setDrapeauCouveuse, setRalliement } from '../src/sim/ralliement';
import { deserialize, serialize } from '../src/sim/save';
import { createGame } from '../src/sim/sim';
import { tickToxique } from '../src/sim/toxique';
import { bullesDuMorceau, ensureArea } from '../src/sim/world';
import type { BulleGaz } from '../src/sim/world';
import type { GameState, Organ, OrganId, Outpost } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { HAUTS_FAITS, iconeHautFait, verifier } from '../src/ui/hautsFaits';
import { suiviAssautVide, suivreAssautReplie } from '../src/ui/replie';

const fait = (id: string) => HAUTS_FAITS.find((f) => f.id === id)!;
const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const IDS = ['sous-la-banniere', 'un-drapeau-par-nid', 'seigneur-de-la-vase', 'respire-un-bon-coup', 'infirmiere-des-nuees', 'colere-du-ciel', 'tir-au-pigeon', 'zen-sous-les-balles'];

function organe(s: GameState, type: OrganId, x: number, y: number, hp = 1e6): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp, maxHp: hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } }

describe('hauts faits récents : fiches', () => {
  it('chacun existe, a un nom, une description et une icône, sans tiret long ni apostrophe droite', () => {
    for (const id of IDS) {
      const f = fait(id);
      expect(f, id).toBeDefined();
      expect(f.nom.length).toBeGreaterThan(3);
      expect(f.description.length).toBeGreaterThan(10);
      expect(TIRET.test(f.nom + f.description)).toBe(false);
      expect(/'/.test(f.nom + f.description)).toBe(false);
      expect(iconeHautFait(id)).not.toBe('✦');
    }
  });
  it('aucun ne se déclenche sur une partie neuve, et le bac à sable ne compte pas', () => {
    const s = createGame(1);
    for (const id of IDS) expect(fait(id).test(s), id).toBe(false);
    s.ralliementChutes = 5; s.gazTues = 500; s.soinsCeleste = 1e6; s.foudroyes = 1e4; s.lancesAbattus = 1e4;
    s.bac = {} as never;
    const m: Record<string, string> = {};
    expect(verifier(s, m)).toEqual([]);
    expect(m).toEqual({});
  });
});

describe('Sous la bannière : bastion ou forteresse tombé sous un drapeau', () => {
  function bastion(s: GameState, kind: 'bastion' | 'forteresse' | undefined): Outpost {
    const p: Outpost = { id: s.nextId++, x: 100, y: 100, hp: 0, maxHp: 100, cooldown: 1e9, spawnTimer: 1e9, level: 1, reserve: 0 };
    if (kind) p.kind = kind;
    s.outposts.set(p.id, p);
    return p;
  }
  it('se déclenche pour un bastion et une forteresse, drapeau général posé à moins de 10 tuiles', () => {
    for (const kind of ['bastion', 'forteresse'] as const) {
      const s = createGame(1);
      s.outposts.clear();
      setRalliement(s, { x: 100 + NEUFS.ralliementDistance - 2, y: 100 });
      bastion(s, kind);
      run(s, 1);
      expect(s.ralliementChutes, kind).toBe(1);
      expect(fait('sous-la-banniere').test(s)).toBe(true);
    }
  });
  it('un drapeau de couveuse compte aussi', () => {
    const s = createGame(1);
    s.outposts.clear();
    const c = organe(s, 'couveuse', 3, 3);
    expect(setDrapeauCouveuse(s, c.id, { x: 100, y: 105 }).ok).toBe(true);
    bastion(s, 'bastion');
    run(s, 1);
    expect(s.ralliementChutes).toBe(1);
  });
  it('ne se déclenche pas : drapeau trop loin, aucun drapeau, simple avant-poste', () => {
    const loin = createGame(1);
    loin.outposts.clear();
    setRalliement(loin, { x: 100 + NEUFS.ralliementDistance + 2, y: 100 });
    bastion(loin, 'bastion');
    run(loin, 1);
    expect(loin.ralliementChutes).toBeUndefined();
    expect(drapeauProche(loin, 100.5, 100.5)).toBe(false);

    const sans = createGame(1);
    sans.outposts.clear();
    bastion(sans, 'forteresse');
    run(sans, 1);
    expect(sans.ralliementChutes).toBeUndefined();

    const petit = createGame(1);
    petit.outposts.clear();
    setRalliement(petit, { x: 100, y: 100 });
    bastion(petit, undefined);
    run(petit, 1);
    expect(petit.ralliementChutes).toBeUndefined();
    expect(fait('sous-la-banniere').test(petit)).toBe(false);
  });
});

describe('Un drapeau par nid : trois drapeaux de couveuse en même temps', () => {
  it('se déclenche à trois, pas à deux, et progresse', () => {
    const s = createGame(1);
    const cs = [0, 1, 2].map((i) => organe(s, 'couveuse', 5 + i * 3, 5));
    setDrapeauCouveuse(s, cs[0].id, { x: 20, y: 5 }); setDrapeauCouveuse(s, cs[1].id, { x: 21, y: 5 });
    expect(fait('un-drapeau-par-nid').test(s)).toBe(false);
    expect(fait('un-drapeau-par-nid').progres!(s)).toEqual({ val: 2, max: NEUFS.couveuses });
    setDrapeauCouveuse(s, cs[2].id, { x: 22, y: 5 });
    expect(fait('un-drapeau-par-nid').test(s)).toBe(true);
    setDrapeauCouveuse(s, cs[2].id, null);
    expect(fait('un-drapeau-par-nid').test(s)).toBe(false);
  });
  it('le drapeau général ne compte pas', () => {
    const s = createGame(1);
    setRalliement(s, { x: 3, y: 3 });
    expect(fait('un-drapeau-par-nid').test(s)).toBe(false);
  });
});

describe('Marais toxique', () => {
  const PLANETE = 13, SEED = 3;
  function bulle(): BulleGaz {
    const out: BulleGaz[] = [];
    for (let cy = -4; cy < 4; cy++) for (let cx = -4; cx < 4; cx++) for (const b of bullesDuMorceau(SEED, PLANETE, cx, cy)) out.push(b);
    return out.find((e) => Math.hypot(e.x, e.y) < 60) ?? out[0];
  }
  function ticNuage(b: BulleGaz): number {
    const G = TOXIQUE.gaz;
    let t = b.periode * (G.ecart + 1) - b.decalage + 10;
    while (t % G.ecart !== 0 || (t + b.decalage) % b.periode !== 10) t += b.periode;
    return t;
  }
  it('Seigneur de la vase : planète toxique conquise seulement', () => {
    const s = createGame(SEED, { planet: PLANETE });
    expect(fait('seigneur-de-la-vase').test(s)).toBe(false);
    s.conquered = true;
    expect(fait('seigneur-de-la-vase').test(s)).toBe(true);
    const prairie = createGame(1);
    prairie.conquered = true;
    expect(fait('seigneur-de-la-vase').test(prairie)).toBe(false);
  });
  it('Respire un bon coup : seul le gaz qui achève un humain est compté', () => {
    const b = bulle();
    const s = createGame(SEED, { planet: PLANETE });
    ensureArea(s, b.x, b.y, 12);
    const mourant = spawnHuman(s, 'soldat', b.x + 1.5, b.y + 0.5);
    mourant.hp = TOXIQUE.gaz.humain; // achevé par la première pulsation
    const solide = spawnHuman(s, 'soldat', b.x + 1.5, b.y - 0.5);
    const volant = spawnHuman(s, 'drone', b.x + 0.5, b.y + 1.5);
    volant.hp = 1;
    s.tick = ticNuage(b);
    tickToxique(s);
    expect(s.gazTues).toBe(1);
    expect(solide.hp).toBeGreaterThan(0);
    tickToxique(s); // déjà mort : pas recompté
    expect(s.gazTues).toBe(1);
    expect(volant.hp).toBe(1);
    expect(fait('respire-un-bon-coup').test(s)).toBe(false);
    s.gazTues = NEUFS.gaz;
    expect(fait('respire-un-bon-coup').test(s)).toBe(true);
    expect(fait('respire-un-bon-coup').progres!(s)).toEqual({ val: NEUFS.gaz, max: NEUFS.gaz });
  });
  it('hors nuage, rien n\'est compté', () => {
    const b = bulle();
    const s = createGame(SEED, { planet: PLANETE });
    ensureArea(s, b.x, b.y, 12);
    const h = spawnHuman(s, 'soldat', b.x + 1.5, b.y + 0.5);
    h.hp = 1;
    s.tick = ticNuage(b) + 1; // entre deux pulsations
    tickToxique(s);
    expect(s.gazTues).toBeUndefined();
  });
});

describe('Infirmière des nuées : points de vie rendus par la méduse céleste', () => {
  it('compte les points réellement rendus (organes et créatures), jamais l\'excédent', () => {
    const s = createGame(1);
    const c = spawnCreature(s, 'meduseceleste', 10, 0);
    c.cel = { x: 10, y: 0, soin: 1, para: 1e9 };
    const o = organe(s, 'couveuse', 12, 0, 400); o.hp = 395;
    const amie = spawnCreature(s, 'rampant', 9, 1); amie.hp = amie.maxHp - 3;
    run(s, 1);
    expect(s.soinsCeleste).toBe(5 + 3);
    expect(o.hp).toBe(400);
    expect(fait('infirmiere-des-nuees').test(s)).toBe(false);
  });
  it('rien à soigner : rien de compté ; seuil atteint : se déclenche', () => {
    const s = createGame(1);
    const c = spawnCreature(s, 'meduseceleste', 10, 0);
    c.cel = { x: 10, y: 0, soin: 1, para: 1e9 };
    organe(s, 'couveuse', 12, 0, 400);
    run(s, 1);
    expect(s.soinsCeleste).toBeUndefined();
    s.soinsCeleste = NEUFS.soins - 1;
    expect(fait('infirmiere-des-nuees').test(s)).toBe(false);
    s.soinsCeleste = NEUFS.soins;
    expect(fait('infirmiere-des-nuees').test(s)).toBe(true);
  });
});

describe('Colère du ciel : 300 humains foudroyés', () => {
  it('seuil 300, au-dessus du seuil de Seigneur des orages', () => {
    const s = createGame(1);
    expect(NEUFS.foudre).toBe(300);
    s.foudroyes = 299;
    expect(fait('colere-du-ciel').test(s)).toBe(false);
    expect(fait('seigneur-des-orages').test(s)).toBe(true);
    s.foudroyes = 300;
    expect(fait('colere-du-ciel').test(s)).toBe(true);
    expect(fait('colere-du-ciel').progres!(s)).toEqual({ val: 300, max: 300 });
  });
});

describe('Tir au pigeon : volants abattus par les Lance-ciel', () => {
  function scene(): GameState {
    const s = createGame(4, { planet: 4 });
    s.waves.number = 35; s.waves.phase = 'assaut'; s.waves.timer = 1e9; s.waves.queue = [];
    s.evo.stage = 4; s.stock.biomasse = 5000; s.stock.chitine = 5000; s.stock.methane = 5000;
    return s;
  }
  it('un drone achevé par une grappe compte une fois', () => {
    const s = scene();
    const o = organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const h = spawnHuman(s, 'drone', o.x + 0.5 + 8, o.y + 0.5);
    h.hp = h.maxHp = 1;
    run(s, 200);
    expect(s.lancesAbattus).toBe(1);
    expect(fait('tir-au-pigeon').test(s)).toBe(false);
    s.lancesAbattus = NEUFS.lance;
    expect(fait('tir-au-pigeon').test(s)).toBe(true);
  });
  it('un volant qui survit, ou un humain au sol, ne compte pas', () => {
    const s = scene();
    const o = organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const h = spawnHuman(s, 'drone', o.x + 0.5 + 8, o.y + 0.5);
    h.hp = h.maxHp = 1e7;
    const sol = spawnHuman(s, 'soldat', o.x + 0.5 + 8, o.y + 2.5);
    sol.hp = sol.maxHp = 1;
    run(s, 200);
    expect(s.lancesAbattus).toBeUndefined();
  });
});

describe('Zen sous les balles : assaut traversé interface repliée', () => {
  it('se déclenche seulement si l\'interface reste repliée du début à la fin de l\'assaut', () => {
    const su = suiviAssautVide();
    expect(suivreAssautReplie(su, 'calme', true, false)).toBe(false);
    expect(suivreAssautReplie(su, 'assaut', true, false)).toBe(false);
    expect(suivreAssautReplie(su, 'assaut', true, false)).toBe(false);
    expect(suivreAssautReplie(su, 'calme', true, false)).toBe(true);
    expect(suivreAssautReplie(su, 'calme', true, false)).toBe(false); // une seule fois
  });
  it('ne se déclenche pas : interface dépliée un instant, dépliée au début, assaut perdu, assaut déjà en cours au chargement', () => {
    const a = suiviAssautVide();
    suivreAssautReplie(a, 'calme', true, false);
    suivreAssautReplie(a, 'assaut', true, false);
    suivreAssautReplie(a, 'assaut', false, false);
    suivreAssautReplie(a, 'assaut', true, false);
    expect(suivreAssautReplie(a, 'calme', true, false)).toBe(false);

    const b = suiviAssautVide();
    suivreAssautReplie(b, 'calme', false, false);
    suivreAssautReplie(b, 'assaut', false, false);
    expect(suivreAssautReplie(b, 'calme', false, false)).toBe(false);

    const c = suiviAssautVide();
    suivreAssautReplie(c, 'calme', true, false);
    suivreAssautReplie(c, 'assaut', true, false);
    expect(suivreAssautReplie(c, 'calme', true, true)).toBe(false);

    const d = suiviAssautVide();
    suivreAssautReplie(d, 'assaut', true, false); // chargé en plein assaut
    expect(suivreAssautReplie(d, 'calme', true, false)).toBe(false);
  });
  it('le haut fait lit le compteur de la mémoire de l\'interface, qui survit à la sauvegarde', () => {
    const s = createGame(1);
    expect(fait('zen-sous-les-balles').test(s)).toBe(false);
    s.ui = { assautsReplie: 1 };
    expect(fait('zen-sous-les-balles').test(s)).toBe(true);
    s.ui = { assautsReplie: 'x' };
    expect(fait('zen-sous-les-balles').test(s)).toBe(false);
    const t = createGame(1);
    t.ui = { assautsReplie: 2 };
    expect(fait('zen-sous-les-balles').test(deserialize(serialize(t)))).toBe(true);
  });
});

describe('sauvegarde des compteurs', () => {
  it('ils survivent à la sauvegarde ; une ancienne sauvegarde n\'en a pas ; un compteur abîmé est oublié', () => {
    const s = createGame(1);
    expect(s.ralliementChutes).toBeUndefined();
    s.ralliementChutes = 2; s.gazTues = 7; s.soinsCeleste = 123.5; s.lancesAbattus = 4;
    const r = deserialize(serialize(s));
    expect([r.ralliementChutes, r.gazTues, r.soinsCeleste, r.lancesAbattus]).toEqual([2, 7, 123.5, 4]);
    const neuf = deserialize(serialize(createGame(1)));
    for (const k of ['ralliementChutes', 'gazTues', 'soinsCeleste', 'lancesAbattus'] as const) expect(neuf[k]).toBeUndefined();
    const txt = serialize(s).replace('"gazTues":7', '"gazTues":-3').replace('"soinsCeleste":123.5', '"soinsCeleste":null');
    const abime = deserialize(txt);
    expect(abime.gazTues).toBeUndefined();
    expect(abime.soinsCeleste).toBeUndefined();
    expect(abime.ralliementChutes).toBe(2);
  });
});
