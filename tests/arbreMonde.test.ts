// Arbre-monde : la merveille de stade 4 (coût colossal, chantier long et fragile, assaut spécial, aura, spores, conquête, chute).
import { describe, expect, it } from 'vitest';
import { ARBRE, BASE_MODS, BRAIN, CREATURES, HUMANS, ORGANS, ORGAN_ORDER, SITES } from '../src/content/content';
import { arbreActif, arbreBudget, arbreCapture, arbreChoc, arbreOrgane, arbreRabais, arbreSiege, tickArbre } from '../src/sim/arbre';
import { creatureLoad } from '../src/content/content';
import { damageOrgan, canPlaceOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { tickBrain } from '../src/sim/evolution';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { tickSites } from '../src/sim/sites';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { rebuildDerived } from '../src/sim/tentacles';
import type { GameState, Human, Organ, Outpost, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';

const PRIX_ARBRE = ORGANS.arbremonde.cost;
/** De quoi payer l'Arbre-monde, avec une marge, sans toucher à ce qui dépasse déjà. */
function bonusMatiere(s: GameState): void {
  for (const k of Object.keys(PRIX_ARBRE) as (keyof typeof PRIX_ARBRE)[]) s.stock[k] = Math.max(s.stock[k], (PRIX_ARBRE[k] as number) * 1.2 + 10);
}

/** Une planète réelle au stade 4, avec de quoi payer l'Arbre-monde, et sa tuile de pose. */
function monde(seed = 1): { s: GameState; x: number; y: number } {
  const s = createGame(seed);
  s.evo.stage = 4;
  rebuildDerived(s);
  bonusMatiere(s);
  let x = 0, y = 0, trouve = false;
  for (let r = 2; r <= 4 && !trouve; r++) {
    for (let dy = -r; dy <= r && !trouve; dy++) for (let dx = -r; dx <= r && !trouve; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (canPlaceOrgan(s, 'arbremonde', dx, dy).ok) { x = dx; y = dy; trouve = true; }
    }
  }
  expect(trouve).toBe(true);
  return { s, x, y };
}
/** Pose l'arbre et renvoie l'organe. */
function pose(s: GameState, x: number, y: number): Organ {
  const r = placeOrgan(s, 'arbremonde', x, y);
  expect(r.ok).toBe(true);
  return s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
}
/** Achève le chantier d'un coup (sans passer par 150 s de simulation) et laisse un tic de l'arbre. */
function acheve(s: GameState, o: Organ): void {
  o.building = 0; o.hp = o.maxHp;
  tickArbre(s);
}
const seg = (x: number, y: number, hp = 100): Segment => ({ x, y, parent: -1, hp, maxHp: 100, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
const humainPres = (s: GameState, o: Organ): Human => spawnHuman(s, 'soldat', o.x + 8.5, o.y + 0.5);
const avance = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickArbre(s); } };

describe('fiche et coût', () => {
  const d = ORGANS.arbremonde;
  it('merveille de stade 4, posée sur le tapis, dans la barre des organes', () => {
    expect(d.stage).toBe(4);
    expect(d.place).toBe('tapis');
    expect(d.merveille).toBe(true);
    expect(ORGAN_ORDER).toContain('arbremonde');
  });
  it('coûte bien plus que le Porte-nuée, matière par matière, et vise environ 45000 de biomasse', () => {
    const p = CREATURES.portenuee.cost!;
    for (const k of ['biomasse', 'chitine', 'or', 'methane', 'neurogel', 'ichor'] as const) expect(d.cost[k] as number).toBeGreaterThan(p[k] as number);
    expect(d.cost.biomasse as number).toBeGreaterThanOrEqual(40000);
    expect(d.cost.biomasse as number).toBeLessThanOrEqual(50000);
    expect(d.cost.fer as number).toBeGreaterThan(0);
  });
  it('un chantier de deux à trois minutes', () => {
    expect(d.buildTicks).toBeGreaterThanOrEqual(120 * TPS);
    expect(d.buildTicks).toBeLessThanOrEqual(180 * TPS);
  });
  it("aucun texte du jeu n'emploie de tiret quadratin ni demi-cadratin", () => {
    const txt = JSON.stringify([d, CREATURES.spore, ARBRE]);
    expect(txt).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('pose', () => {
  it('exige le stade 4 et le prix complet, et débite exactement le coût', () => {
    const { s, x, y } = monde();
    s.evo.stage = 3;
    expect(canPlaceOrgan(s, 'arbremonde', x, y).ok).toBe(false);
    s.evo.stage = 4;
    s.stock.biomasse = d0() - 1;
    expect(canPlaceOrgan(s, 'arbremonde', x, y).reason).toMatch(/insuffisantes/);
    s.stock.biomasse = d0() + 5;
    const avant = { ...s.stock };
    pose(s, x, y);
    for (const k of Object.keys(PRIX_ARBRE) as (keyof typeof PRIX_ARBRE)[]) expect(avant[k] - s.stock[k]).toBeCloseTo(PRIX_ARBRE[k] as number, 6);
  });
  it('un seul Arbre-monde à la fois par planète', () => {
    const { s, x, y } = monde();
    pose(s, x, y);
    s.stock.biomasse += 100000;
    bonusMatiere(s);
    let autre = false;
    for (let dy = -4; dy <= 4 && !autre; dy++) for (let dx = -4; dx <= 4 && !autre; dx++) {
      if (dx === x && dy === y) continue;
      const c = canPlaceOrgan(s, 'arbremonde', dx, dy);
      if (!c.ok && /seul/.test(c.reason ?? '')) autre = true;
    }
    expect(autre).toBe(true);
  });
  it("le chantier démarre à une part de la vie, l'assaut spécial est annoncé, et l'état naît à la pose", () => {
    const { s, x, y } = monde();
    expect(s.arbre).toBeUndefined();
    const o = pose(s, x, y);
    expect(o.building).toBe(ORGANS.arbremonde.buildTicks);
    expect(o.hp).toBeLessThanOrEqual(Math.round(o.maxHp * ARBRE.chantier.start) + 1);
    expect(s.arbre).toMatchObject({ id: o.id, fini: false, on: false });
    expect(s.events.some((e) => e.type === 'arbreAssaut')).toBe(true);
    expect(arbreActif(s)).toBe(false);
  });
});
const d0 = (): number => ORGANS.arbremonde.cost.biomasse as number;

describe('chantier', () => {
  it('la vie monte avec la pousse et le chantier finit par s achever (un événement, un compteur)', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    const hp0 = o.hp;
    for (let i = 0; i < 40 * TPS; i++) { s.tick++; tickOrgans(s); tickArbre(s); }
    expect(o.hp).toBeGreaterThan(hp0);
    expect(arbreActif(s)).toBe(false);
    for (let i = 0; i < 115 * TPS; i++) { s.tick++; tickOrgans(s); tickArbre(s); }
    expect(o.building).toBe(0);
    expect(o.hp).toBeCloseTo(o.maxHp, 0);
    expect(arbreActif(s)).toBe(true);
    expect(s.events.filter((e) => e.type === 'arbreAcheve')).toHaveLength(1);
    expect(s.arbre?.acheves).toBe(1);
    expect(arbreOrgane(s)).toBe(o);
  });
  it('un chantier blessé garde ses blessures', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    damageOrgan(s, o.id, 1000);
    const apres = o.hp;
    avance(s, 10);
    expect(o.hp).toBeGreaterThan(apres);
    expect(o.hp).toBeLessThan(apres + 20);
  });
});

describe('assaut spécial', () => {
  it('trois groupes marchent sur l arbre, en chasseurs, à partir du délai annoncé', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    s.waves.number = 12; s.waves.alerte = 400;
    expect(s.humans.size).toBe(0);
    for (let i = 0; i < ARBRE.assaut.delay - 2; i++) { s.tick++; tickArbre(s); }
    expect(s.humans.size).toBe(0);
    let max = 0;
    for (let i = 0; i < 130 * TPS; i++) { s.tick++; tickArbre(s); max = Math.max(max, s.humans.size); }
    expect(max).toBeGreaterThan(8);
    const tous = [...s.humans.values()];
    expect(tous.every((h) => h.hunt === o.id)).toBe(true);
    expect(s.arbre?.raid).toBeUndefined();
  });
  it('le budget croit avec le numéro d assaut et l alerte, et suit les parts des groupes', () => {
    const { s } = monde();
    s.waves.number = 5; s.waves.alerte = 0;
    const petit = arbreBudget(s, 2);
    s.waves.number = 25; s.waves.alerte = 900;
    expect(arbreBudget(s, 2)).toBeGreaterThan(petit * 1.8);
    expect(arbreBudget(s, 2)).toBeGreaterThan(arbreBudget(s, 0));
  });
  it('un humain à portée prend l arbre pour cible, avant le reste', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    o.building = 0;
    const h = humainPres(s, o);
    h.retarget = 1;
    // un segment tout contre lui : sans l arbre, il le viserait
    s.segments.set(tkey(Math.floor(h.x), Math.floor(h.y)), seg(Math.floor(h.x), Math.floor(h.y)));
    tickCombat(s);
    expect(h.target).toEqual({ kind: 'organe', id: o.id });
  });
  it('un humain lointain ne le vise pas', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    const h = spawnHuman(s, 'soldat', o.x + ARBRE.attire + 15, o.y);
    h.retarget = 1;
    tickCombat(s);
    expect(h.target?.kind === 'organe' && h.target.id === o.id).toBe(false);
  });
  it('sans Arbre-monde, rien ne change pour les humains', () => {
    const { s } = monde();
    const h = spawnHuman(s, 'soldat', 10, 0);
    h.retarget = 1;
    tickCombat(s);
    expect(s.arbre).toBeUndefined();
    expect(h.target?.kind === 'organe').toBe(false);
  });
});

describe('aura', () => {
  it('régénère organes et tentacules dans le rayon, pas au-delà', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    s.segments.clear();
    const dedans = seg(o.x + 10, o.y, 10), dehors = seg(o.x + ARBRE.radius + 4, o.y, 10);
    s.segments.set(tkey(dedans.x, dedans.y), dedans); s.segments.set(tkey(dehors.x, dehors.y), dehors);
    rebuildDerived(s);
    dedans.connected = true; dehors.connected = true;
    s.tick = TPS * 100;
    tickArbre(s);
    expect(dedans.hp).toBeCloseTo(10 + dedans.maxHp * ARBRE.regen.segment, 6);
    expect(dehors.hp).toBe(10);
  });
  it('rend des points de vie aux organes du rayon', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    expect(canPlaceOrgan(s, 'epine', o.x + 3, o.y + 3).ok || true).toBe(true);
    const e: Organ = { id: s.nextId++, type: 'epine', x: o.x + 6, y: o.y, hp: 10, maxHp: ORGANS.epine.hp, connected: true, cooldown: 0, building: 0 };
    s.organs.set(e.id, e); s.organAt.set(tkey(e.x, e.y), e.id);
    s.tick = TPS * 50;
    tickArbre(s);
    expect(e.hp).toBeCloseTo(10 + e.maxHp * ARBRE.regen.organe, 6);
  });
  it('n agit pas pendant le chantier', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    const e: Organ = { id: s.nextId++, type: 'epine', x: o.x + 6, y: o.y, hp: 10, maxHp: ORGANS.epine.hp, connected: true, cooldown: 0, building: 0 };
    s.organs.set(e.id, e); s.organAt.set(tkey(e.x, e.y), e.id);
    s.tick = TPS * 50;
    tickArbre(s);
    expect(e.hp).toBe(10);
  });
  it("réduit l'entretien de ce qu'elle couvre, jamais plus que ARBRE.upkeepCut", () => {
    const { s, x, y } = monde();
    for (let i = 1; i <= 30; i++) s.segments.set(tkey(i, 9), seg(i, 9));
    rebuildDerived(s);
    for (const g of s.segments.values()) g.connected = true;
    const o = pose(s, x, y);
    s.tick = TPS * 10;
    tickBrain(s);
    const sans = s.brain.upkeep as number;
    acheve(s, o);
    s.tick = TPS * 20;
    tickArbre(s);
    tickBrain(s);
    const avec = s.brain.upkeep as number;
    expect(arbreRabais(s)).toBeGreaterThan(0);
    expect(avec).toBeLessThan(sans);
    expect(avec).toBeGreaterThan(sans * (1 - ARBRE.upkeepCut) - 1);
  });
});

describe('volée de spores', () => {
  it('toutes les 30 s, quand un humain est proche : des spores gratuites et éphémères', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    humainPres(s, o);
    const stock = { ...s.stock };
    s.arbre!.volee = s.tick;
    avance(s, 1);
    const spores = [...s.creatures.values()].filter((c) => c.type === 'spore');
    expect(spores).toHaveLength(ARBRE.volee.n);
    expect(spores.every((c) => c.ttl === ARBRE.volee.ttl)).toBe(true);
    expect(s.stock).toEqual(stock);
    expect(creatureLoad(s)).toBe(0);
    expect(s.events.find((e) => e.type === 'arbreVolee')).toMatchObject({ n: ARBRE.volee.n });
    expect(s.arbre!.volee).toBe(s.tick + ARBRE.volee.every);
  });
  it('rien tant qu aucun humain n est à portée, puis la volée part dès qu il en vient un', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    s.arbre!.volee = s.tick;
    avance(s, 5 * TPS);
    expect([...s.creatures.values()].some((c) => c.type === 'spore')).toBe(false);
    spawnHuman(s, 'soldat', o.x + 10, o.y);
    avance(s, ARBRE.volee.retry + 1);
    expect([...s.creatures.values()].filter((c) => c.type === 'spore').length).toBeGreaterThan(0);
  });
  it('plafonne les spores vivantes et ne pond pas pendant le chantier', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    humainPres(s, o);
    s.arbre!.volee = s.tick;
    avance(s, 3);
    expect([...s.creatures.values()].some((c) => c.type === 'spore')).toBe(false);
    acheve(s, o);
    for (let k = 0; k < 10; k++) { s.arbre!.volee = s.tick; avance(s, 1); }
    expect([...s.creatures.values()].filter((c) => c.type === 'spore').length).toBeLessThanOrEqual(ARBRE.volee.cap);
  });
  it('une spore attaque les humains proches, puis s éteint à la fin de sa durée', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    const c = spawnCreature(s, 'spore', o.x + 5, o.y);
    c.ttl = 40;
    const h = spawnHuman(s, 'soldat', o.x + 7, o.y);
    h.hp = 100000; h.maxHp = 100000;
    const hp0 = h.hp;
    for (let i = 0; i < 38; i++) { s.tick++; tickCombat(s); }
    expect(h.hp).toBeLessThan(hp0);
    for (let i = 0; i < 6; i++) { s.tick++; tickCombat(s); }
    expect(s.creatures.has(c.id)).toBe(false);
  });
});

describe('conquête plus rapide', () => {
  it('capture des sites accélérée quand l arbre est actif', () => {
    const { s, x, y } = monde();
    expect(arbreCapture(s)).toBe(1);
    const o = pose(s, x, y);
    expect(arbreCapture(s)).toBe(1);
    acheve(s, o);
    expect(arbreCapture(s)).toBe(ARBRE.capture);
    const site = (s.sites ?? []).find((q) => q.kind === 'relique')!;
    s.segments.set(tkey(site.x + 1, site.y), seg(site.x + 1, site.y));
    rebuildDerived(s);
    s.segments.get(tkey(site.x + 1, site.y))!.connected = true;
    s.tick = TPS * 5;
    tickSites(s);
    expect(site.progress).toBeCloseTo(TPS * ARBRE.capture, 6);
    expect(SITES.relique.captureTicks).toBeGreaterThan(0);
  });
  it('les créatures font plus de dégâts aux structures humaines', () => {
    const mesure = (avecArbre: boolean): number => {
      const { s, x, y } = monde();
      if (avecArbre) acheve(s, pose(s, x, y));
      const p: Outpost = { id: s.nextId++, x: 8, y: 8, hp: 5000, maxHp: 5000, cooldown: 0, spawnTimer: 99999, level: 1, kind: 'avant-poste' };
      s.outposts.set(p.id, p);
      const c = spawnCreature(s, 'rampant', 8.5, 9.6);
      c.target = p.id;
      s.waves.timer = 999999;
      for (let i = 0; i < 40; i++) { s.tick++; tickCombat(s); }
      return 5000 - p.hp;
    };
    const sans = mesure(false), avec = mesure(true);
    expect(sans).toBeGreaterThan(0);
    expect(avec / sans).toBeGreaterThan(1.15);
    expect(avec / sans).toBeLessThan(1.5);
    const { s } = monde();
    expect(arbreSiege(s)).toBe(1);
  });
});

describe('chute', () => {
  it('un arbre achevé abattu laisse une ruine, blesse la colonie, coûte du stock et provoque un choc de 2 minutes', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    const e: Organ = { id: s.nextId++, type: 'epine', x: o.x + 6, y: o.y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0 };
    s.organs.set(e.id, e); s.organAt.set(tkey(e.x, e.y), e.id);
    const g = seg(o.x - 5, o.y, 100); s.segments.set(tkey(g.x, g.y), g);
    s.stock.biomasse = 10000;
    s.events.length = 0;
    damageOrgan(s, o.id, 1e9);
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.arbre?.ruine).toMatchObject({ x: o.x, y: o.y });
    expect(s.arbre).toMatchObject({ id: 0, on: false, abattus: 1 });
    expect(e.hp).toBeCloseTo(100 * (1 - ARBRE.choc.wound), 6);
    expect(g.hp).toBeCloseTo(100 * (1 - ARBRE.choc.wound), 6);
    expect(s.stock.biomasse).toBeCloseTo(10000 * (1 - ARBRE.choc.stock), 6);
    expect(s.events.find((q) => q.type === 'arbreAbattu')).toMatchObject({ fini: true });
    expect(arbreChoc(s)).toBe(1);
    expect(s.scars.some((c) => c.type === 'arbremonde')).toBe(false);
    expect(arbreActif(s)).toBe(false);
    expect(arbreSiege(s)).toBe(1);
  });
  it('le choc ralentit puis s efface : entretien, pousse et éclosions', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    for (let i = 1; i <= 20; i++) s.segments.set(tkey(i, 9), seg(i, 9));
    rebuildDerived(s);
    const base = 20 * BRAIN.upkeep.perSegment * s.evo.mods.upkeep;
    damageOrgan(s, o.id, 1e9);
    expect(s.organs.size).toBe(0);
    s.tick = TPS * 20;
    tickBrain(s);
    expect(s.brain.upkeep as number).toBeCloseTo(base * ARBRE.choc.upkeep, 9);
    s.tick = s.arbre!.choc! + TPS;
    s.tick -= s.tick % TPS;
    tickBrain(s);
    expect(arbreChoc(s)).toBe(0);
    expect(s.brain.upkeep as number).toBeCloseTo(base, 9);
  });
  it('un chantier abattu ne cause qu un demi-choc, sans blessure ni perte de stock', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    const e: Organ = { id: s.nextId++, type: 'epine', x: o.x + 6, y: o.y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0 };
    s.organs.set(e.id, e); s.organAt.set(tkey(e.x, e.y), e.id);
    s.stock.biomasse = 10000;
    damageOrgan(s, o.id, 1e9);
    expect(s.arbre?.ruine).toBeDefined();
    expect(e.hp).toBe(100);
    expect(s.stock.biomasse).toBe(10000);
    expect(arbreChoc(s)).toBe(0.5);
    expect(s.arbre!.choc! - s.tick).toBe(Math.round(ARBRE.choc.ticks / 2));
  });
  it('coupé du réseau, l arbre dépérit et tombe comme les autres organes', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    o.connected = false;
    o.hp = 1;
    for (let i = 0; i < TPS; i++) { s.tick++; tickOrgans(s); }
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.arbre?.ruine).toBeDefined();
    expect(s.arbre?.abattus).toBe(1);
  });
  it('démonté par le joueur : ni ruine ni choc', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    expect(applyCommand(s, { type: 'retirer', x: o.x, y: o.y }).ok).toBe(true);
    tickArbre(s);
    expect(s.arbre).toMatchObject({ id: 0, on: false });
    expect(s.arbre?.ruine).toBeUndefined();
    expect(arbreChoc(s)).toBe(0);
  });
  it('on peut le rebâtir après sa chute : la ruine s efface, le chantier recommence', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    damageOrgan(s, o.id, 1e9);
    bonusMatiere(s);
    s.stock.biomasse += d0();
    const c = canPlaceOrgan(s, 'arbremonde', x, y);
    expect(c.ok).toBe(true);
    const n = pose(s, x, y);
    expect(s.arbre?.ruine).toBeUndefined();
    expect(s.arbre).toMatchObject({ id: n.id, fini: false, abattus: 1 });
    acheve(s, n);
    expect(s.arbre?.acheves).toBe(2);
    expect(arbreActif(s)).toBe(true);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('aller-retour en plein chantier (assaut spécial en cours compris)', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    for (let i = 0; i < ARBRE.assaut.delay + 80; i++) tick(s);
    const avant = s.arbre!;
    expect(avant.raid).toBeDefined();
    const r = deserialize(serialize(s));
    expect(r.arbre).toEqual(avant);
    expect(r.organs.get(o.id)?.building).toBe(o.building);
    expect(serialize(r)).toBe(serialize(s));
  });
  it('aller-retour de l arbre achevé, puis de sa ruine', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    acheve(s, o);
    s.arbre!.volee = s.tick + 77;
    let r = deserialize(serialize(s));
    expect(r.arbre).toEqual(s.arbre);
    expect(arbreActif(r)).toBe(true);
    damageOrgan(s, o.id, 1e9);
    r = deserialize(serialize(s));
    expect(r.arbre).toEqual(s.arbre);
    expect(r.arbre?.ruine).toBeDefined();
    expect(arbreChoc(r)).toBe(1);
  });
  it('un état abîmé est oublié sans casser le chargement', () => {
    const { s } = monde();
    const brut = JSON.parse(serialize(s));
    brut.arbre = { id: 'x' };
    const r = deserialize(JSON.stringify(brut));
    expect(r.arbre).toBeUndefined();
  });
  it('reprendre une sauvegarde sans organe vivant coupe le lien de l arbre', () => {
    const { s, x, y } = monde();
    const o = pose(s, x, y);
    const brut = JSON.parse(serialize(s));
    brut.organs.v = brut.organs.v.filter((e: [number, { id: number }]) => e[0] !== o.id);
    const r = deserialize(JSON.stringify(brut));
    expect(r.arbre?.id).toBe(0);
  });
  it('une partie avancée avec chantier puis volées se rejoue à l identique', () => {
    const joue = (): string => {
      const { s, x, y } = monde(2);
      const o = pose(s, x, y);
      s.waves.timer = 1e9;
      for (let i = 0; i < 60 * TPS; i++) tick(s);
      o.building = 0;
      spawnHuman(s, 'soldat', o.x + 12, o.y);
      for (let i = 0; i < 70 * TPS; i++) tick(s);
      return serialize(s);
    };
    expect(joue()).toBe(joue());
  });
  it('une planète neuve ne porte aucune trace d Arbre-monde (le bot par défaut reste identique)', () => {
    const s = createGame(5);
    expect(s.arbre).toBeUndefined();
    expect(serialize(s)).not.toContain('"arbre"');
    for (let i = 0; i < 600; i++) tick(s);
    expect(s.arbre).toBeUndefined();
    expect(BASE_MODS.upkeep).toBe(1);
    expect(BRAIN.upkeep.perOrgan).toBeGreaterThan(0);
  });
  it('humains de l assaut : composition jamais vide', () => {
    expect(HUMANS.soldat.fromWave).toBeLessThanOrEqual(1);
  });
});
