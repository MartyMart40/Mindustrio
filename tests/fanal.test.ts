// Fanal : organe de défense du stade 3 (lumière-leurre). La nuit seulement il s'allume et attire les humains dans un rayon ; touché fort il
// s'éteint et se recharge ; au plus deux ; les noctules chassent mieux autour de lui ; sauvegarde, déterminisme, textes, rendu.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { FANAL, ORGANS, ORGAN_ORDER } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { damageOrgan, placeOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import { fanalAllume, fanalProche, fanalRecharge, fanauxAllumes } from '../src/sim/fanal';
import type { Creature, GameState, Human, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { dessinerFanal } from '../src/render/fanalDessin';
import { drawOrgan, ORGAN_SHAPES } from '../src/render/shapes';
import { fixerStyle } from '../src/render/style';
import { organFacts } from '../src/ui/codex';
import { conseilFanal, conseilStadeFanal, lignesFanal } from '../src/ui/fanalUi';
import { makeState } from './_fauxMonde';

const NUIT = 7200;   // pleine nuit du cycle de 8 minutes
const JOUR = 0;      // plein jour
const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');

function etat(tick: number): GameState {
  const s = makeState(100000);
  s.tick = tick;
  s.evo.stage = 3;
  s.stock.chitine = 5000; s.stock.methane = 5000;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function organe(s: GameState, type: 'fanal' | 'poche', x: number, y: number, hp = 420): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp, maxHp: hp, connected: true, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function humain(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'soldat', x, y);
  h.hp = h.maxHp = 1e6; h.ttl = 1e9;
  return h;
}

describe('contenu', () => {
  it('organe de stade 3 posé sur le tapis, coût et solidité cohérents avec les autres, au plus deux', () => {
    const d = ORGANS.fanal;
    expect(d.stage).toBe(3);
    expect(d.place).toBe('tapis');
    expect(d.fanal).toBe(true);
    expect(FANAL.cap).toBe(2);
    expect(FANAL.rayon).toBeGreaterThanOrEqual(8);
    expect(FANAL.rayon).toBeLessThanOrEqual(10);
    expect(FANAL.calme).toBe(20 * TPS);
    expect(d.hp).toBeGreaterThan(ORGANS.lanceciel.hp);
    const prix = (c: Record<string, number | undefined>): number => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0);
    expect(prix(d.cost)).toBeGreaterThan(prix(ORGANS.perchoir.cost));
    expect(prix(d.cost)).toBeLessThan(prix(ORGANS.ruchevol.cost));
    expect(ORGAN_ORDER).toContain('fanal');
    expect(ORGAN_SHAPES.has('fanal')).toBe(true);
  });
  it('au plus deux fanaux', () => {
    const s = etat(JOUR);
    expect(placeOrgan(s, 'fanal', 5, 5).ok).toBe(true);
    expect(placeOrgan(s, 'fanal', 9, 5).ok).toBe(true);
    const r = placeOrgan(s, 'fanal', 13, 5);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.reason).toContain('2 fanaux');
    // le Bac à sable (pose achevée, sans prix) respecte aussi la limite
    expect(placeOrgan(s, 'fanal', 13, 5, true).ok).toBe(false);
  });
  it('refuse avant le stade 3', () => {
    const s = etat(JOUR); s.evo.stage = 2;
    expect(placeOrgan(s, 'fanal', 5, 5).ok).toBe(false);
  });
});

describe('le jour : inerte', () => {
  it('aucune lumière, aucune attraction', () => {
    const s = etat(JOUR);
    const f = organe(s, 'fanal', 10, 0);
    organe(s, 'poche', 6, 3, 1e6);
    const h = humain(s, 6, 6);
    run(s, 4 * TPS);
    expect(fanalAllume(s, f)).toBe(false);
    expect(fanauxAllumes(s)).toHaveLength(0);
    expect(h.target?.kind === 'organe' && h.target.id === f.id).toBe(false);
    expect(s.events.some((e) => e.type === 'fanalAllume')).toBe(false);
  });
});

describe('la nuit : il attire', () => {
  it('un humain à portée lâche sa cible pour le fanal, qu\'il vient frapper', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 1e6);
    const poche = organe(s, 'poche', 6, 8, 1e6);
    const h = humain(s, 6, 6);
    run(s, 2);
    expect(fanalAllume(s, f)).toBe(true);
    expect(s.events.some((e) => e.type === 'fanalAllume')).toBe(true);
    run(s, 2 * TPS);
    expect(h.target).toEqual({ kind: 'organe', id: f.id });
    expect(h.target?.kind === 'organe' && h.target.id === poche.id).toBe(false);
    const dist = (): number => Math.hypot(h.x - 10.5, h.y - 0.5);
    const d0 = dist();
    run(s, 4 * TPS);
    expect(dist()).toBeLessThan(d0);
    run(s, 8 * TPS);
    expect(f.hp).toBeLessThan(1e6); // il le frappe
  });
  it('hors du rayon, il ne se détourne pas ; le rayon est celui du contenu', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 1e6);
    const loin = humain(s, 10.5, FANAL.rayon + 3);
    run(s, 2 * TPS);
    expect(loin.target?.kind === 'organe' && loin.target.id === f.id).toBe(false);
    expect(fanalProche([f], 10.5, FANAL.rayon - 0.5 + 0.5)).toBe(f);
    expect(fanalProche([f], 10.5, FANAL.rayon + 1.5)).toBeNull();
  });
  it('la nuit imposée du Bac à sable allume aussi le fanal, même à midi', () => {
    const s = etat(JOUR);
    const f = organe(s, 'fanal', 10, 0);
    s.bac = { heure: 'nuit' } as GameState['bac'];
    run(s, 2);
    expect(fanalAllume(s, f)).toBe(true);
  });
  it('un fanal coupé du réseau ou en chantier ne brille pas', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0);
    f.connected = false;
    expect(fanalAllume(s, f)).toBe(false);
    f.connected = true; f.building = 30;
    expect(fanalAllume(s, f)).toBe(false);
  });
});

describe('recharge', () => {
  it('touché fort, il s\'éteint 20 secondes : plus d\'attraction ; puis il se rallume', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 1000);
    organe(s, 'poche', 10, 6, 1e6); // la cible naturelle de l'humain, bien plus près que le fanal
    const h = humain(s, 10.5, 5);
    run(s, 2);
    expect(fanalAllume(s, f)).toBe(true);
    run(s, TPS);
    expect(h.target?.kind === 'organe' && h.target.id === f.id).toBe(true);
    damageOrgan(s, f.id, 1000 * FANAL.seuil + 5);
    run(s, 1);
    expect(fanalAllume(s, f)).toBe(false);
    expect(fanalRecharge(s, f)).toBeGreaterThan(18);
    expect(s.events.some((e) => e.type === 'fanalEteint')).toBe(true);
    run(s, 2 * TPS);
    expect(h.target?.kind === 'organe' && h.target.id === f.id).toBe(false);
    run(s, 19 * TPS);
    expect(fanalAllume(s, f)).toBe(true);
    expect(fanalRecharge(s, f)).toBe(0);
  });
  it('de petites éraflures ne l\'éteignent pas', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 1000);
    run(s, 2);
    for (let i = 0; i < 6; i++) { damageOrgan(s, f.id, 1000 * FANAL.seuil * 0.4); run(s, 2 * TPS); }
    // 6 coups de 4,8 % espacés de 2 s : jamais 12 % dans la même fenêtre de 4 s
    expect(f.hp).toBeGreaterThan(0);
    expect(s.events.some((e) => e.type === 'fanalEteint')).toBe(false);
  });
  it('solide, mais il finit par crever', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 500);
    damageOrgan(s, f.id, 600);
    expect(s.organs.has(f.id)).toBe(false);
  });
});

describe('les noctules chassent mieux autour du fanal', () => {
  const perte = (fanalAllumeAuxNoctules: boolean): number => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 1e6);
    if (!fanalAllumeAuxNoctules) f.fanal = { pv: 1e6, depuis: 0, calme: 1e9, on: false };
    const h = humain(s, 10.6, 0.5); h.cooldown = 1e9;
    const c: Creature = spawnCreature(s, 'noctule', 10.9, 0.5);
    c.cooldown = 0;
    const hp0 = h.hp;
    run(s, 6 * TPS);
    return hp0 - h.hp;
  };
  it('dégâts accrus sur un humain dans le rayon d\'un fanal allumé', () => {
    const avec = perte(true), sans = perte(false);
    expect(sans).toBeGreaterThan(0);
    expect(avec).toBeGreaterThan(sans * 1.1);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('l\'état du fanal survit à une sauvegarde ; un état abîmé est oublié, il se rallume', () => {
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0, 1000);
    run(s, 2);
    damageOrgan(s, f.id, 200);
    run(s, 1);
    expect(f.fanal?.calme).toBeGreaterThan(s.tick);
    const e = deserialize(serialize(s));
    const k = e.organs.get(f.id) as Organ;
    expect(k.type).toBe('fanal');
    expect(k.fanal).toEqual(f.fanal);
    f.fanal = { pv: Number.NaN, depuis: 0, calme: 5, on: true };
    const g = deserialize(serialize(s));
    expect((g.organs.get(f.id) as Organ).fanal).toBeUndefined();
    const p = organe(s, 'poche', 14, 0);
    p.fanal = { pv: 1, depuis: 0, calme: 0, on: false };
    expect((deserialize(serialize(s)).organs.get(p.id) as Organ).fanal).toBeUndefined();
  });
  it('une nuit de fanal se rejoue à l\'identique, avant et après une sauvegarde', () => {
    const monte = (): GameState => {
      // un vrai tentacule : le tapis et la liaison des organes sont recalculés à la reprise de la sauvegarde
      const s = makeState(100000);
      s.tick = NUIT - 100; s.evo.stage = 3;
      s.stock.chitine = 5000; s.stock.methane = 5000;
      rebuildDerived(s);
      startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
      while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
      s.tick = NUIT - 100;
      expect(placeOrgan(s, 'fanal', 8, 1).ok).toBe(true);
      const f = s.organs.get(s.organAt.get(tkey(8, 1)) as number) as Organ;
      f.building = 0; f.hp = f.maxHp = 800;
      organe(s, 'poche', 6, 8, 800);
      humain(s, 6, 6); humain(s, 12, 9);
      spawnCreature(s, 'noctule', 9, 2);
      return s;
    };
    const resume = (s: GameState): string => JSON.stringify([...s.humans.values()].map((h) => [h.x.toFixed(4), h.y.toFixed(4), Math.round(h.hp)]).concat([...s.organs.values()].map((o) => [o.id, Math.round(o.hp)])));
    const a = monte(), b = monte();
    run(a, 12 * TPS); run(b, 6 * TPS);
    const b2 = deserialize(serialize(b));
    run(b2, 6 * TPS); run(b, 6 * TPS);
    expect(resume(b)).toBe(resume(b2));
    expect([...b.organs.values()].some((o) => o.fanal?.on === true)).toBe(true);
    expect(resume(a)).toBe(resume(b2));
  });
});

describe('textes et rendu', () => {
  afterEach(() => { fixerStyle('classique'); });
  it('aucun tiret long, apostrophes courbes, « tuiles »', () => {
    const textes = [ORGANS.fanal.name, ORGANS.fanal.desc, conseilFanal(), conseilStadeFanal(3) ?? '', ...organFacts('fanal').flat()];
    const s = etat(NUIT);
    const f = organe(s, 'fanal', 10, 0);
    for (const l of lignesFanal(s, f)) textes.push(l.t);
    f.fanal = { pv: 420, depuis: 0, calme: s.tick + 100, on: false };
    for (const l of lignesFanal(s, f)) textes.push(l.t);
    for (const t of textes) {
      expect(TIRET.test(t)).toBe(false);
      expect(/[a-zà-ÿ]'[a-zà-ÿ]/i.test(t)).toBe(false);
      expect(/\bcases?\b/i.test(t)).toBe(false);
    }
    expect(conseilStadeFanal(2)).toBeNull();
  });
  const recorder = (): { g: never; log: string[] } => {
    const log: string[] = [];
    const g = new Proxy({}, {
      get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); return { addColorStop: () => undefined }; },
      set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
    });
    return { g: g as never, log };
  };
  const dessin = (t: number, etat?: Parameters<typeof dessinerFanal>[6]): string => {
    const r = recorder(); dessinerFanal(r.g, 10, 10, 32, t, ORGANS.fanal.color, etat); return r.log.join('|');
  };
  it('pâle le jour, lueur différente la nuit, terne en recharge ; Effets réduits (t = 0) : image fixe', () => {
    const jour = dessin(0.5), nuit = dessin(0.5, { allume: 1 }), terne = dessin(0.5, { recharge: true });
    expect(nuit).not.toBe(jour);
    expect(terne).not.toBe(jour);
    expect(terne).not.toBe(nuit);
    expect(dessin(0.2, { allume: 1 })).not.toBe(dessin(0.9, { allume: 1 }));
    expect(dessin(0, { allume: 1 })).toBe(dessin(0, { allume: 1 }));
    expect(jour).toBe(dessin(0.5 + 3, undefined)); // le jour, rien ne bouge
  });
  it('trois styles distincts ; qualité Basse (sans detail) : sans halo ni reflet', () => {
    const noms = ['classique', 'neon', 'encre'] as const;
    const rendus = noms.map((n) => { fixerStyle(n); return dessin(0.4, { allume: 1 }); });
    expect(new Set(rendus).size).toBe(3);
    fixerStyle('classique');
    const plein = dessin(0.4, { allume: 1 }), bas = dessin(0.4, { allume: 1, detail: false });
    expect(bas.length).toBeLessThan(plein.length);
    expect(bas).not.toContain('createRadialGradient');
    expect(plein).toContain('createRadialGradient');
  });
  it('drawOrgan dessine le fanal (kick > 0 : allumé, < 0 : en recharge)', () => {
    const f = (k: number): string => { const r = recorder(); drawOrgan(r.g, 'fanal', 10, 10, 32, 0.3, ORGANS.fanal.color, k); return r.log.join('|'); };
    expect(f(1)).not.toBe(f(0));
    expect(f(-1)).not.toBe(f(0));
  });
});
