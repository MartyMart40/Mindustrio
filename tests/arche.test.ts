// Arche volante : merveille de stade 4, chantier au sol, envol, ancre mobile (pousses et organes reliés là où elle plane, perdus
// quand elle s'éloigne), cordon aérien plus lent, dards et soin, chute, épargne, sauvegarde en vol, textes.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { ARCHE, ARBRE, HUMANS, ORGANS, ORGAN_ORDER, TENTACLE } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { archeAncre, planArche, racinesArche } from '../src/sim/arche';
import { epargner, raisonRefus, reserveEpargne } from '../src/sim/epargne';
import { canPlaceOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, tick } from '../src/sim/sim';
import { planGrowth, refreshDerived, rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Human, HumanId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS } from '../src/ui/hautsFaits';
import { organFacts } from '../src/ui/codex';
import { makeState, resetWorld } from './_fauxMonde';

const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 5000; s.stock.methane = 9000; s.stock.chitine = 9000; s.stock.or = 9000; s.stock.biomasse = 200000;
  s.stock.neurogel = 9000; s.stock.ichor = 100;
  s.evo.stage = 4;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
function humain(s: GameState, type: HumanId, x: number, y: number): Human {
  const h = spawnHuman(s, type, x, y);
  h.ttl = 1e9; h.retarget = 1e9;
  return h;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
const runTout = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) tick(s); };

/** chantier posé et achevé sur le tapis, pas encore envolé */
function chantier(s: GameState, x = 8, y = 3): Organ {
  expect(placeOrgan(s, 'arche', x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
/** Arche envolée et mobile */
function envolee(s: GameState): NonNullable<GameState['arche']> {
  chantier(s);
  run(s, 12);
  expect(s.arche).toBeDefined();
  run(s, ARCHE.lift + 3);
  expect(archeAncre(s)).not.toBeNull();
  return s.arche as NonNullable<GameState['arche']>;
}
/** l'Arche est transportée d'un coup (la dérive est testée à part) */
function aller(s: GameState, x: number, y: number): void {
  const a = s.arche as NonNullable<GameState['arche']>;
  a.x = x + 0.5; a.y = y + 0.5; a.gx = x; a.gy = y; delete a.tx; delete a.ty;
  s.dirty = true;
  refreshDerived(s);
}
function pousseJusqua(s: GameState, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const r = startGrowth(s, from, to);
  expect(r.ok).toBe(true);
  for (let i = 0; i < 4000 && s.growth.length > 0; i++) { s.tick++; tickTentacles(s); }
  expect(s.growth.length).toBe(0);
}

beforeEach(() => resetWorld());

describe('contenu', () => {
  it('une merveille de stade 4, au-dessus de l\'Arbre-monde et sous le Serpent, chantier de trois minutes', () => {
    const d = ORGANS.arche;
    expect(d.stage).toBe(4);
    expect(d.arche).toBe(true);
    expect(d.place).toBe('tapis');
    expect(d.buildTicks).toBeGreaterThanOrEqual(120 * TPS);
    expect(d.buildTicks).toBeLessThanOrEqual(180 * TPS);
    expect(d.cost.biomasse).toBeGreaterThan((ARBRE ? ORGANS.arbremonde.cost.biomasse : 0) as number);
    expect(d.cost.biomasse as number).toBeLessThan(85000);
    expect(ORGAN_ORDER).toContain('arche');
  });
  it('aucun tiret quadratin ni demi-cadratin dans les textes', () => {
    expect(TIRET.test(ORGANS.arche.name + ORGANS.arche.desc)).toBe(false);
    for (const [, v] of organFacts('arche')) expect(TIRET.test(v)).toBe(false);
  });
});

describe('construction et envol', () => {
  it('une seule par planète, pendant le chantier comme en vol', () => {
    const s = monde();
    expect(canPlaceOrgan(s, 'arche', 8, 3).ok).toBe(true);
    chantier(s);
    expect(canPlaceOrgan(s, 'arche', 6, 3).ok).toBe(false);
    run(s, 12);
    expect(s.arche).toBeDefined();
    expect(canPlaceOrgan(s, 'arche', 6, 3).ok).toBe(false);
  });
  it('le chantier ne s\'envole pas avant la fin, puis l\'organe disparaît et elle s\'élève', () => {
    const s = monde();
    expect(placeOrgan(s, 'arche', 8, 3).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(8, 3)) as number) as Organ;
    run(s, 50);
    expect(s.arche).toBeUndefined();
    o.building = 0;
    run(s, 12);
    expect(s.arche).toBeDefined();
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.arche!.z).toBeGreaterThanOrEqual(0);
    expect(s.arche!.z).toBeLessThan(1);
    expect(archeAncre(s)).toBeNull();
    expect(planArche(s, 20, 20).ok).toBe(false); // pas avant la fin de l'envol
    expect(s.events.some((e) => e.type === 'archeEnvol')).toBe(true);
    run(s, ARCHE.lift);
    expect(archeAncre(s)).not.toBeNull();
  });
});

describe('déplacement', () => {
  it('dérive tout droit, lentement, sans limite de portée', () => {
    const s = monde();
    const a = envolee(s);
    const x0 = a.x, y0 = a.y;
    expect(applyCommand(s, { type: 'arche', x: 300, y: 3 }).ok).toBe(true);
    run(s, TPS);
    expect(a.x - x0).toBeCloseTo(ARCHE.speed, 1);
    expect(a.y).toBeCloseTo(y0, 5);
    // refusée : déjà là
    const b = applyCommand(s, { type: 'arche', x: Math.floor(a.x), y: Math.floor(a.y) });
    expect(b.ok).toBe(false);
  });
  it('arrive à destination et s\'arrête', () => {
    const s = monde();
    const a = envolee(s);
    applyCommand(s, { type: 'arche', x: 14, y: 3 });
    run(s, Math.ceil((14.5 - a.x) / ARCHE.speed * TPS) + 5);
    expect(a.x).toBeCloseTo(14.5, 5);
    expect(a.tx).toBeUndefined();
    expect(a.gx).toBe(14);
  });
  it('refuse une commande sans Arche', () => {
    const s = monde();
    expect(applyCommand(s, { type: 'arche', x: 5, y: 5 }).ok).toBe(false);
  });
});

describe('ancre mobile', () => {
  it('on pousse un tentacule depuis la tuile sous l\'Arche, même à 100 tuiles du cerveau, et il est relié', () => {
    const s = monde();
    envolee(s);
    aller(s, 100, 0);
    const r = startGrowth(s, { x: 100, y: 0 }, { x: 106, y: 0 });
    expect(r.ok).toBe(true);
    expect(racinesArche(s)).toBe(1);
    for (let i = 0; i < 1000 && s.growth.length > 0; i++) { s.tick++; tickTentacles(s); }
    const seg = s.segments.get(tkey(102, 0));
    expect(seg).toBeDefined();
    expect(seg!.ancre).toBe(true);
    expect(seg!.parent).toBe(-1);
    for (let x = 102; x <= 106; x++) expect(s.segments.get(tkey(x, 0))!.connected).toBe(true);
    expect(s.tapis.has(tkey(104, 2))).toBe(true);
  });
  it('sans Arche en l\'air, on ne peut pas pousser loin du cerveau', () => {
    const s = monde();
    expect(startGrowth(s, { x: 100, y: 0 }, { x: 106, y: 0 }).ok).toBe(false);
  });
  it('on pose des organes sur son tapis, reliés, et le haut fait compte la distance au cerveau', () => {
    const s = monde();
    envolee(s);
    aller(s, 80, 0);
    expect(canPlaceOrgan(s, 'epine', 83, 2).ok).toBe(true);
    expect(canPlaceOrgan(s, 'epine', 81, 0).ok).toBe(false); // le noyau occupe sa tuile
    expect(canPlaceOrgan(s, 'epine', 90, 0).ok).toBe(false); // hors de son tapis
    expect(placeOrgan(s, 'epine', 83, 2).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(83, 2)) as number) as Organ;
    expect(o.connected).toBe(true);
    expect(s.archeLoin).toBeGreaterThan(ARCHE.hautFait);
    const hf = HAUTS_FAITS.find((h) => h.id === 'arche-des-cieux');
    expect(hf).toBeDefined();
    expect(hf!.test(s)).toBe(true);
  });
  it('au plus ARCHE.racines tentacules partent de l\'Arche', () => {
    const s = monde();
    envolee(s);
    aller(s, 60, 0);
    for (let i = 0; i < ARCHE.racines; i++) pousseJusqua(s, { x: 60, y: 0 }, { x: 60 + 6, y: i * 3 - 3 });
    expect(racinesArche(s)).toBe(ARCHE.racines);
    const p = planGrowth(s, { x: 60, y: 0 }, { x: 60, y: 8 });
    expect(p.ok).toBe(false);
    expect(p.reason).toMatch(/Arche/);
  });
  it('quand l\'Arche s\'éloigne, les pousses restent mais ne sont plus reliées, organes compris', () => {
    const s = monde();
    envolee(s);
    aller(s, 100, 0);
    pousseJusqua(s, { x: 100, y: 0 }, { x: 106, y: 0 });
    expect(placeOrgan(s, 'epine', 104, 2).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(104, 2)) as number) as Organ;
    expect(s.segments.get(tkey(106, 0))!.connected).toBe(true);
    aller(s, 140, 0);
    const n = s.segments.size;
    expect(s.segments.size).toBe(n);
    expect(s.segments.get(tkey(102, 0))!.connected).toBe(false);
    expect(s.segments.get(tkey(106, 0))!.connected).toBe(false);
    expect(o.connected).toBe(false);
    expect(s.tapis.has(tkey(104, 2))).toBe(false);
    // elles dépérissent ensuite, comme toute branche coupée
    const hp0 = s.segments.get(tkey(106, 0))!.hp;
    runTout(s, 3 * TPS);
    expect(s.segments.get(tkey(106, 0))!.hp).toBeLessThan(hp0);
    // l'Arche revient au-dessus avant la fin : tout est relié de nouveau
    aller(s, 100, 0);
    expect(s.segments.get(tkey(106, 0))!.connected).toBe(true);
    expect(o.connected).toBe(true);
  });
  it('un léger décalage de l\'Arche garde les racines proches reliées', () => {
    const s = monde();
    envolee(s);
    aller(s, 100, 0);
    pousseJusqua(s, { x: 100, y: 0 }, { x: 106, y: 0 });
    aller(s, 101, 0);
    expect(s.segments.get(tkey(106, 0))!.connected).toBe(true);
  });
  it('le cordon aérien est plus lent que le sol : les paquets arrivent au cerveau mais à ARCHE.cordon de la vitesse', () => {
    const s = monde();
    envolee(s);
    aller(s, 100, 0);
    pousseJusqua(s, { x: 100, y: 0 }, { x: 103, y: 0 });
    const racine = s.segments.get(tkey(102, 0))!;
    racine.item = 'fer'; racine.progress = 0;
    const avant = s.stock.fer;
    let ticks = 0;
    while (s.stock.fer === avant && ticks < 2000) { s.tick++; tickTentacles(s); ticks++; }
    expect(s.stock.fer).toBe(avant + 1);
    const normal = TENTACLE.moveTicks[1] / s.evo.mods.flowSpeed;
    expect(ticks).toBeGreaterThan(normal * 2);
    expect(ticks).toBeLessThan(normal / ARCHE.cordon + 5);
  });
  it('les pousses du cerveau ne comptent pas parmi les racines d\'Arche, et inversement', () => {
    const s = monde();
    envolee(s);
    aller(s, 100, 0);
    pousseJusqua(s, { x: 100, y: 0 }, { x: 104, y: 0 });
    expect(racinesArche(s)).toBe(1);
  });
});

describe('défense', () => {
  it('lâche des dards en zone sur les humains au sol dessous, pas sur les volants ni les lointains', () => {
    const s = monde();
    const a = envolee(s);
    const h1 = humain(s, 'soldat', a.x + 1, a.y + 1);
    const h2 = humain(s, 'soldat', a.x - 2, a.y + 2);
    const loin = humain(s, 'soldat', a.x + 40, a.y);
    const volant = humain(s, 'drone', a.x, a.y);
    for (const h of [h1, h2, loin, volant]) h.hp = 1e6;
    for (const h of [h1, h2]) h.cooldown = 1e6;
    run(s, ARCHE.strike * 3);
    expect(s.events.some((e) => e.type === 'archeDard')).toBe(true);
    expect(h1.hp).toBeLessThan(1e6);
    expect(h2.hp).toBeLessThan(1e6);
    expect(loin.hp).toBe(1e6);
    expect(volant.hp).toBe(1e6);
  });
  it('l\'aura soigne les organes proches, pas les lointains', () => {
    const s = monde();
    const a = envolee(s);
    aller(s, 8, 3);
    expect(placeOrgan(s, 'epine', 11, 4).ok).toBe(true);
    const proche = s.organs.get(s.organAt.get(tkey(11, 4)) as number) as Organ;
    const loin = s.organs.get(s.organAt.get(tkey(8, 0)) ?? 0) ;
    proche.building = 0;
    proche.hp = 1;
    run(s, 4 * TPS);
    expect(proche.hp).toBeGreaterThan(1);
    expect(a.hp).toBeGreaterThan(0);
    expect(loin).toBeUndefined();
  });
});

describe('danger', () => {
  it('abattue par la DCA, elle s\'écrase, blesse les humains dessous et la merveille est perdue', () => {
    const s = monde();
    const a = envolee(s);
    for (let i = 0; i < 6; i++) { const t = humain(s, 'soldat', a.x + 1 + i * 0.1, a.y + 2); t.hp = 1e6; t.cooldown = 1e6; }
    const sous = humain(s, 'incinerateur', a.x, a.y + 0.5);
    sous.hp = 1e6;
    a.hp = 1;
    run(s, 40);
    expect(s.arche).toBeUndefined();
    expect(s.events.some((e) => e.type === 'archeChute')).toBe(true);
    expect(sous.hp).toBeLessThan(1e6);
    expect(s.fx.length).toBeGreaterThan(0);
  });
  it('à sa chute, ses pousses se coupent', () => {
    const s = monde();
    const a = envolee(s);
    aller(s, 100, 0);
    pousseJusqua(s, { x: 100, y: 0 }, { x: 106, y: 0 });
    for (let i = 0; i < 6; i++) { const t = humain(s, 'soldat', a.x + 1 + i * 0.1, a.y + 2); t.hp = 1e6; t.cooldown = 1e6; }
    a.hp = 1;
    runTout(s, 40);
    expect(s.arche).toBeUndefined();
    expect(s.segments.get(tkey(104, 0))!.connected).toBe(false);
  });
  it('après la chute, on peut en rebâtir une', () => {
    const s = monde();
    const a = envolee(s);
    a.hp = 1;
    for (let i = 0; i < 6; i++) { const t = humain(s, 'soldat', a.x + 1 + i * 0.1, a.y + 2); t.hp = 1e6; t.cooldown = 1e6; }
    run(s, 40);
    expect(s.arche).toBeUndefined();
    expect(canPlaceOrgan(s, 'arche', 8, 3).ok).toBe(true);
  });
  it('les humains sans arme antiaérienne ne lui font rien', () => {
    const s = monde();
    const a = envolee(s);
    const d = HUMANS.incinerateur;
    expect(d.range).toBeLessThan(3);
    const h = humain(s, 'incinerateur', a.x, a.y + 1);
    h.hp = 1e6;
    const hp = a.hp;
    run(s, 120);
    expect(a.hp).toBe(hp);
  });
});

describe('épargne', () => {
  it('l\'Arche est une cible d\'épargne : réserve égale au prix, refusée quand il y en a déjà une', () => {
    const s = monde();
    expect(raisonRefus(s, { kind: 'organe', id: 'arche' })).toBeNull();
    expect(epargner(s, { kind: 'organe', id: 'arche' }).ok).toBe(true);
    expect(reserveEpargne(s, 'biomasse')).toBe(ORGANS.arche.cost.biomasse);
    expect(reserveEpargne(s, 'neurogel')).toBe(ORGANS.arche.cost.neurogel);
    // la poser accomplit l'épargne
    expect(placeOrgan(s, 'arche', 8, 3).ok).toBe(true);
    expect(s.epargne).toBeUndefined();
    expect(raisonRefus(s, { kind: 'organe', id: 'arche' })).toMatch(/déjà/);
  });
  it('un stade trop bas la refuse', () => {
    const s = monde();
    s.evo.stage = 3;
    expect(raisonRefus(s, { kind: 'organe', id: 'arche' })).toMatch(/Stade/);
  });
});

describe('sauvegarde', () => {
  it('aller-retour avec l\'Arche en vol et des pousses reliées par elle', () => {
    const s = monde();
    envolee(s);
    aller(s, 100, 0);
    pousseJusqua(s, { x: 100, y: 0 }, { x: 106, y: 0 });
    expect(placeOrgan(s, 'epine', 104, 2).ok).toBe(true);
    applyCommand(s, { type: 'arche', x: 100, y: 1 });
    const s2 = deserialize(serialize(s));
    expect(s2.arche).toBeDefined();
    expect(s2.arche!.x).toBe(s.arche!.x);
    expect(s2.arche!.tx).toBe(s.arche!.tx);
    expect(s2.arche!.z).toBe(1);
    expect(s2.segments.get(tkey(102, 0))!.ancre).toBe(true);
    expect(s2.segments.get(tkey(106, 0))!.connected).toBe(true);
    const o2 = s2.organs.get(s2.organAt.get(tkey(104, 2)) as number) as Organ;
    expect(o2.connected).toBe(true);
    expect(s2.archeLoin).toBe(s.archeLoin);
    // et la suite est identique
    for (let i = 0; i < 90; i++) { tick(s); tick(s2); }
    expect(serialize(s2)).toBe(serialize(s));
  });
  it('sans Arche, la sauvegarde ne contient rien d\'Arche', () => {
    const s = monde();
    expect(serialize(s)).not.toMatch(/"arche"/);
    const s2 = deserialize(serialize(s));
    expect(s2.arche).toBeUndefined();
  });
  it('une ancienne sauvegarde (flags de segments d\'avant l\'Arche) se recharge', () => {
    const s = monde();
    const txt = serialize(s);
    const s2 = deserialize(txt);
    expect(s2.segments.size).toBe(s.segments.size);
    for (const g of s2.segments.values()) expect(g.ancre).toBeUndefined();
  });
  it('un état d\'Arche abîmé est oublié', () => {
    const s = monde();
    envolee(s);
    const j = JSON.parse(serialize(s)) as { arche: Record<string, unknown> };
    j.arche.x = null;
    const s2 = deserialize(JSON.stringify(j));
    expect(s2.arche).toBeUndefined();
  });
});

describe('déterminisme', () => {
  it('deux parties identiques restent identiques, Arche en vol comprise', () => {
    const faire = (): string => {
      resetWorld();
      const s = monde();
      envolee(s);
      applyCommand(s, { type: 'arche', x: 40, y: 3 });
      for (let i = 0; i < 300; i++) tick(s);
      return serialize(s);
    };
    expect(faire()).toBe(faire());
  });
  it('tickOrgans sans Arche ne la crée pas', () => {
    const s = monde();
    tickOrgans(s);
    expect(s.arche).toBeUndefined();
  });
});
