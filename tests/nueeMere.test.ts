// Nuée-mère : fiche et coût, couvaison au Cocon royal, cycle croisière / largage, salves de bibittes, point faible (ventre ouvert),
// sauvegarde, déterminisme, interface, dessin, musique et haut fait.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, NUEEMERE, ORGANS } from '../src/content/content';
import { creaturesBac } from '../src/sim/bac';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { coutCible, organeCouveur } from '../src/sim/epargne';
import { nueeAspect, nueeFacteur, nueeMere, nueeOuverte } from '../src/sim/nueemere';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { Creature, GameState, Human, HumanId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import { drawCreature, rayonCreature } from '../src/render/shapes';
import type { EtatCreature } from '../src/render/shapes';
import { Juice } from '../src/render/juice';
import { fichePour, groupeCreature } from '../src/ui/bestiaire';
import { MEGAS, PROFILS_MEGA, fanfareMega, megasVivantes, motifMega } from '../src/ui/musiqueMegas';
import { annonceNueeMere, conseilNueeMere, pastilleNueeMere } from '../src/ui/nueeMereUi';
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
  s.brain.x = -200;
  for (let x = -2; x <= 80; x++) for (let y = -12; y <= 12; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
/** Humain posé, figé (il ne tire pas). */
function pose(s: GameState, type: HumanId, x: number, y: number, hp = 1e7): Human {
  const h = spawnHuman(s, type, x, y);
  h.x = x; h.y = y; h.hp = hp; h.maxHp = hp;
  h.ttl = 1e9; h.cooldown = 1e9;
  return h;
}
function nuee(s: GameState, x = 30, y = 0): Creature { return spawnCreature(s, 'nueemere', x, y); }
const petites = (s: GameState): Creature[] => [...s.creatures.values()].filter((c) => c.mother !== undefined);

beforeEach(() => resetWorld());

describe('fiche et coût', () => {
  it('méga volante, une seule en vie, 120000 PV, lente', () => {
    const d = CREATURES.nueemere;
    expect(d.name).toBe('Nuée-mère');
    expect(d.mega).toBe(true);
    expect(d.cap).toBe(1);
    expect(d.flying).toBe(true);
    expect(d.nueemere).toBe(true);
    expect(d.hp).toBe(120000);
    expect(d.hp).toBeGreaterThan(CREATURES.serpent.hp);
    expect(d.speed).toBeLessThan(1);
    expect(d.damage).toBe(0);
  });
  it('plus chère que le Serpent céleste, matière par matière, autour de 110000 de biomasse', () => {
    const c = CREATURES.nueemere.cost as Record<string, number>, sp = CREATURES.serpent.cost as Record<string, number>;
    expect(c.biomasse).toBe(110000);
    for (const m of ['biomasse', 'chitine', 'or', 'methane', 'neurogel', 'ichor']) expect(c[m], m).toBeGreaterThan(sp[m]);
  });
  it('éclot au Cocon royal (stade 4), cible d épargne comme les autres mégas', () => {
    expect(ORGANS.cocon_royal.spawns).toContain('nueemere');
    expect(organeCouveur('nueemere')?.id).toBe('cocon_royal');
    const s = monde();
    expect(coutCible(s, 'creature', 'nueemere')).toEqual(CREATURES.nueemere.cost);
    expect(applyCommand(s, { type: 'epargne', cible: { kind: 'creature', id: 'nueemere' } }).ok).toBe(true);
    expect(s.epargne?.id).toBe('nueemere');
  });
  it('apparaît dans le bac à sable, parmi les mégas', () => {
    const l = creaturesBac();
    expect(l).toContain('nueemere');
    expect(l.indexOf('nueemere')).toBeGreaterThan(l.indexOf('rampant'));
  });
  it('rayon de silhouette de la plus grande des méga volantes', () => {
    expect(rayonCreature('nueemere')).toBeGreaterThan(rayonCreature('serpent'));
  });
});

describe('couvaison et éclosion', () => {
  it('longue couvaison, puis éclosion au prix exact, annonce, une seule vivante', () => {
    const s = monde();
    const o = cocon(s);
    expect(applyCommand(s, { type: 'consigne', id: o.id, hatch: 'nueemere', posture: 'siege' }).ok).toBe(true);
    o.cooldown = 0;
    const avant = { ...s.stock };
    ticOrgans(s, 2);
    expect(o.couve).toBe(true);
    expect(o.cooldown).toBeGreaterThan(NUEEMERE.couvaison - 5);
    expect(s.creatures.size).toBe(0);
    expect(s.stock.or).toBe(avant.or);
    ticOrgans(s, NUEEMERE.couvaison + 5);
    expect(nueeMere(s)).toBeDefined();
    expect(avant.or - s.stock.or).toBe(CREATURES.nueemere.cost?.or);
    expect(avant.biomasse - s.stock.biomasse).toBe(CREATURES.nueemere.cost?.biomasse);
    expect(s.events.some((e) => e.type === 'megaEclot' && e.creature === 'nueemere')).toBe(true);
    expect(s.megasEclos).toContain('nueemere');
    expect(o.couve).toBeUndefined();
    ticOrgans(s, (CREATURES.nueemere.hatchTicks as number) + NUEEMERE.couvaison + 50);
    expect([...s.creatures.values()].filter((c) => c.type === 'nueemere')).toHaveLength(1);
  });
  it('couvaison totale plus longue que celle du Serpent', () => {
    expect(NUEEMERE.couvaison + (CREATURES.nueemere.hatchTicks as number)).toBeGreaterThan((CREATURES.serpent.hatchTicks as number) + 420 * TPS);
  });
});

describe('largages', () => {
  it('sans humain à portée, elle plane dos fermé et ne largue rien', () => {
    const s = combatEtat();
    const q = nuee(s);
    run(s, NUEEMERE.calme + NUEEMERE.largage + 20);
    expect(nueeOuverte(q)).toBe(false);
    expect(petites(s)).toHaveLength(0);
    expect(s.nueeLarguees).toBeUndefined();
  });
  it('devant des humains : croisière, puis ventre ouvert et salves de libellules irisées rattachées à elle', () => {
    const s = combatEtat();
    const q = nuee(s);
    pose(s, 'titan', 36, 0);
    run(s, NUEEMERE.calme - 2);
    expect(nueeOuverte(q)).toBe(false);
    expect(petites(s)).toHaveLength(0);
    run(s, 4);
    expect(nueeOuverte(q)).toBe(true);
    expect(s.events.some((e) => e.type === 'nueeOuvre')).toBe(true);
    run(s, 2);
    const p = petites(s);
    expect(p.length).toBeGreaterThanOrEqual(NUEEMERE.essaim);
    expect(p.every((c) => c.mother === q.id && c.type === 'irisee')).toBe(true);
    expect(s.events.some((e) => e.type === 'nueeSalve' && e.n === NUEEMERE.essaim)).toBe(true);
    expect(s.nueeLarguees).toBe(NUEEMERE.essaim);
    // le largage dure, puis le ventre se referme
    run(s, NUEEMERE.largage + 4);
    expect(nueeOuverte(q)).toBe(false);
  });
  it('un frelon de siège est largué à chaque troisième salve', () => {
    const s = combatEtat();
    const q = nuee(s);
    pose(s, 'titan', 36, 0);
    q.nm = { ph: 100000, ouv: true, ec: 0, salve: 0, pv: q.hp };
    for (let i = 0; i < 3; i++) { run(s, NUEEMERE.ecart); }
    const f = petites(s).filter((c) => c.type === 'frelon');
    expect(f.length).toBe(1);
    expect(q.nm.salve).toBeGreaterThanOrEqual(3);
  });
  it('au plus NUEEMERE.cap bibittes larguées en vie, et elles ne comptent pas dans le plafond de l Aérodrome', () => {
    const s = combatEtat();
    const q = nuee(s);
    pose(s, 'titan', 36, 0);
    q.nm = { ph: 100000, ouv: true, ec: 0, salve: 0, pv: q.hp };
    for (let i = 0; i < 40; i++) for (const c of petites(s)) { c.hp = c.maxHp; c.cooldown = 1e9; }
    run(s, 40 * NUEEMERE.ecart);
    const vivantes = petites(s).filter((c) => c.hp > 0).length;
    expect(vivantes).toBeLessThanOrEqual(NUEEMERE.cap);
    expect(vivantes).toBeGreaterThan(NUEEMERE.cap - NUEEMERE.essaim - 6);
  });
  it('elle plane vers les humains et reste à distance, sans les frapper elle-même', () => {
    const s = combatEtat();
    const q = nuee(s, 10, 0);
    const h = pose(s, 'titan', 45, 0);
    run(s, 60 * TPS);
    expect(q.x - 10).toBeLessThan(CREATURES.nueemere.speed * 60 + 1);
    expect(Math.hypot(q.x - h.x, q.y - h.y)).toBeGreaterThan(2);
  });
});

describe('point faible : le ventre ouvert', () => {
  it('ventre fermé la carapace absorbe, ventre ouvert les dégâts sont aggravés', () => {
    const mesure = (ouv: boolean): number => {
      resetWorld();
      const s = combatEtat();
      const q = nuee(s);
      pose(s, 'titan', 36, 0);
      run(s, 2);
      q.nm = { ph: 100000, ouv, ec: 100000, salve: 0, pv: q.hp };
      const avant = q.hp;
      q.hp -= 1000;
      run(s, 1);
      return avant - q.hp;
    };
    const ferme = mesure(false), ouvert = mesure(true);
    expect(ferme).toBeCloseTo(1000 * NUEEMERE.carapace, 5);
    expect(ouvert).toBeCloseTo(1000 * NUEEMERE.fragile, 5);
    expect(ouvert).toBeGreaterThan(2 * ferme);
  });
  it('le facteur et l aspect suivent la phase', () => {
    const s = combatEtat();
    const q = nuee(s);
    pose(s, 'titan', 36, 0);
    run(s, 2);
    expect(nueeFacteur(q)).toBe(NUEEMERE.carapace);
    expect(nueeAspect(q).ouvert).toBe(0);
    q.nm = { ph: NUEEMERE.largage / 2, ouv: true, ec: 5, salve: 1, pv: q.hp };
    expect(nueeFacteur(q)).toBe(NUEEMERE.fragile);
    expect(nueeAspect(q).ouvert).toBe(1);
    expect(nueeAspect(q).salve).toBeCloseTo(0.5, 5);
    q.nm.ph = NUEEMERE.largage - 3;
    expect(nueeAspect(q).ouvert).toBeLessThan(0.5);
  });
  it('les soins ne sont pas pris pour des dégâts', () => {
    const s = combatEtat();
    const q = nuee(s);
    pose(s, 'titan', 36, 0);
    run(s, 2);
    q.hp -= 5000; run(s, 1);
    const bas = q.hp;
    q.hp += 800; run(s, 1);
    expect(q.hp).toBeCloseTo(bas + 800, 5);
  });
});

describe('sauvegarde et déterminisme', () => {
  const scene = (): { s: GameState; q: Creature } => {
    resetWorld();
    const s = combatEtat();
    const q = nuee(s);
    for (let i = 0; i < 12; i++) pose(s, i % 4 === 0 ? 'marcheur' : 'soldat', 36 + (i % 6), -2 + Math.floor(i / 6), 400);
    return { s, q };
  };
  it('deux parties identiques donnent exactement la même suite', () => {
    const a = scene(), b = scene();
    run(a.s, NUEEMERE.calme + NUEEMERE.largage + 200);
    run(b.s, NUEEMERE.calme + NUEEMERE.largage + 200);
    a.s.events.length = 0; b.s.events.length = 0; a.s.fx.length = 0; b.s.fx.length = 0;
    expect(petites(a.s).length).toBeGreaterThan(0);
    expect(serialize(a.s)).toBe(serialize(b.s));
  });
  it('aller-retour en plein largage : la suite est identique', () => {
    const { s, q } = scene();
    run(s, NUEEMERE.calme + 40);
    expect(q.nm?.ouv).toBe(true);
    s.events.length = 0; s.fx.length = 0;
    const txt = serialize(deserialize(serialize(s)));
    const r = deserialize(txt), r2 = deserialize(txt);
    expect(serialize(r)).toBe(txt);
    expect((nueeMere(r) as Creature).nm).toEqual(q.nm);
    expect(r.nueeLarguees).toBe(s.nueeLarguees);
    run(r, 300); run(r2, 300);
    r.events.length = 0; r.fx.length = 0; r2.events.length = 0; r2.fx.length = 0;
    expect(serialize(r2)).toBe(serialize(r));
  });
  it('une ancienne sauvegarde (sans état ni compteur) se recharge et repart', () => {
    const { s } = scene();
    expect((nueeMere(s) as Creature).nm).toBeUndefined();
    const r = deserialize(serialize(s));
    expect(r.nueeLarguees).toBeUndefined();
    run(r, 20);
    expect((nueeMere(r) as Creature).nm).toBeDefined();
  });
  it('un état abîmé est oublié et se reforme', () => {
    const { s } = scene();
    run(s, 10);
    s.nueeLarguees = 3;
    const brut = JSON.stringify(JSON.parse(serialize(s)));
    const txt = brut.replace(/"ph":[0-9]+/, '"ph":null').replace('"nueeLarguees":3', '"nueeLarguees":-4');
    expect(txt).not.toBe(brut);
    const r = deserialize(txt);
    expect((nueeMere(r) as Creature).nm).toBeUndefined();
    expect(r.nueeLarguees).toBeUndefined();
    run(r, 5);
    expect((nueeMere(r) as Creature).nm).toBeDefined();
  });
});

describe('interface, haut fait, musique', () => {
  it('annonce, conseil et pastille de phase', () => {
    expect(annonceNueeMere()).toContain('Nuée-mère');
    expect(conseilNueeMere()).toContain('ventre');
    const s = combatEtat();
    expect(pastilleNueeMere(s)).toBeNull();
    const q = nuee(s);
    pose(s, 'titan', 36, 0);
    run(s, 2);
    expect(pastilleNueeMere(s)?.etat).toBe('ferme');
    q.nm = { ph: 50, ouv: true, ec: 5, salve: 1, pv: q.hp };
    const p = pastilleNueeMere(s);
    expect(p?.etat).toBe('ouvert');
    expect(p?.label).toContain('Ventre ouvert');
  });
  it('haut fait « Maîtresse des essaims »', () => {
    const f = HAUTS_FAITS.find((h) => h.id === 'maitresse-des-essaims');
    expect(f).toBeDefined();
    const s = combatEtat();
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'maitresse-des-essaims')).toBe(false);
    s.nueeLarguees = NUEEMERE.hautFait;
    expect(verifier(s, {}, '2026-01-01').some((x) => x.id === 'maitresse-des-essaims')).toBe(true);
  });
  it('thème de méga propre, au rang le plus haut après le Serpent', () => {
    expect(MEGAS).toContain('nueemere');
    expect(PROFILS_MEGA.nueemere.voix).toBe('nappe');
    expect(motifMega('nueemere', 60, 0).length).toBeGreaterThan(1);
    expect(fanfareMega('nueemere', 60).length).toBeGreaterThan(2);
    expect(megasVivantes(['reine', 'nueemere', 'serpent'])).toEqual(['serpent', 'nueemere', 'reine']);
  });
  it('fiche du Codex, rangée parmi les mégas', () => {
    expect(groupeCreature('nueemere')).toBe('megas');
    const f = fichePour('creature', 'nueemere');
    expect(f).toBeDefined();
  });
});

describe('dessin', () => {
  function recorder(): { g: CanvasRenderingContext2D; log: string[] } {
    const log: string[] = [];
    const g = new Proxy({}, {
      get: (_t, k: string) => (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
      set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
    });
    return { g: g as never, log };
  }
  const etat = (ouvert: number, calm = false, style: 'classique' | 'neon' | 'encre' = 'classique'): EtatCreature => ({ nuee: { ouvert, salve: 0.4, calm, style, alt: 1 } });
  const dessin = (e: EtatCreature | undefined, t = 1.5): string[] => { const r = recorder(); drawCreature(r.g, 'nueemere', 10, 10, 1, 0, t, CREATURES.nueemere.color, e); return r.log; };
  it('se dessine dans les trois styles, avec et sans état (icône du Codex)', () => {
    for (const st of ['classique', 'neon', 'encre'] as const) expect(dessin(etat(0.5, false, st)).length).toBeGreaterThan(50);
    expect(dessin(undefined).length).toBeGreaterThan(50);
  });
  it('le ventre ouvert se dessine autrement que le ventre fermé (point faible visible)', () => {
    const ferme = dessin(etat(0)).join('|'), ouvert = dessin(etat(1)).join('|');
    expect(ouvert).not.toBe(ferme);
    expect(ouvert).toContain('#ffb45c');
    expect(ferme).not.toContain('#ffb45c');
  });
  it('Effets réduits : l image ne dépend plus de l horloge', () => {
    expect(dessin(etat(1, true), 1).join('|')).toBe(dessin(etat(1, true), 9).join('|'));
    expect(dessin(etat(1, false), 1).join('|')).not.toBe(dessin(etat(1, false), 9).join('|'));
  });
  it('les effets de l ouverture et des salves, allégés en Effets réduits', () => {
    const compte = (reduit: boolean): number => {
      const s = combatEtat();
      const j = new Juice();
      j.reduced = reduit;
      j.onEvent({ type: 'nueeOuvre', x: 5, y: 5 }, s);
      j.onEvent({ type: 'nueeSalve', x: 5, y: 5, n: 4 }, s);
      return j.count();
    };
    expect(compte(false)).toBeGreaterThan(compte(true));
    expect(compte(true)).toBeGreaterThan(0);
  });
});
