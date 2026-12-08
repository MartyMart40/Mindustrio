// Vessie-sentinelle : organe de stade 3 à coût moyen-élevé, envol, dérive (portée limitée par le cordon), filaments qui ne visent que les volants
// humains (dégâts et ralentissement), repérage, chute quand on l'abat, plafond, entretien, déterminisme, sauvegarde, textes, rendu.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { CREATURES, HUMANS, ORGANS, ORGAN_ORDER, RUCHE, VESSIE } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { damageOrgan, placeOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, tick } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Human, HumanId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { planVessie, vessieCharge, vessieEnVol, vessiesEnVol } from '../src/sim/vessie';
import { barreVessie, conseilStadeVessie, conseilVessie, libelleVessie, lignesVessie } from '../src/ui/vessieUi';
import { ballottementVessie, hauteurVessie, pointFil, respirationVessie } from '../src/render/vessie';
import { organFacts } from '../src/ui/codex';
import { listeBestiaire } from '../src/ui/bestiaire';
import { makeState, resetWorld } from './_fauxMonde';

const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 5000; s.stock.chitine = 5000; s.stock.or = 5000; s.stock.biomasse = 20000;
  s.evo.stage = 3;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
/** vessie posée et achevée sur le tentacule, pas encore envolée */
function pose(s: GameState, x = 8, y = 0): Organ {
  expect(placeOrgan(s, 'vessie', x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}
function humain(s: GameState, type: HumanId, x: number, y: number): Human {
  const h = spawnHuman(s, type, x, y);
  h.ttl = 1e9; h.retarget = 1e9;
  return h;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
/** vessie envolée : l'envol dure VESSIE.lift tics */
function envolee(s: GameState, x = 8): Organ {
  const o = pose(s, x);
  run(s, VESSIE.lift + 3);
  expect(vessieEnVol(o)).not.toBeNull();
  return o;
}

beforeEach(() => resetWorld());

describe('contenu', () => {
  it('un organe de stade 3, coût moyen-élevé (moins que la Ruche flottante), greffé sur un tentacule, en nombre limité', () => {
    const d = ORGANS.vessie;
    expect(d.stage).toBe(3);
    expect(d.place).toBe('ligne');
    expect(d.vessie).toBe(true);
    const total = (c: Record<string, number | undefined>): number => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0);
    expect(total(d.cost)).toBeGreaterThan(total(ORGANS.lanceciel.cost) * 2);
    expect(total(d.cost)).toBeLessThan(total(ORGANS.ruchevol.cost));
    expect(d.cost).toEqual({ biomasse: 480, chitine: 180, methane: 60 });
    expect(ORGAN_ORDER).toContain('vessie');
    expect(VESSIE.cap).toBe(3);
    expect(VESSIE.range).toBeLessThan(RUCHE.range);
  });
  it('moins de dégâts que le Lance-ciel par seconde, mais elle ralentit', () => {
    const lc = (ORGANS.lanceciel.damage ?? 0) / ((ORGANS.lanceciel.cooldown ?? 1) / TPS);
    const ves = (VESSIE.damage * VESSIE.targets) / (VESSIE.strike / TPS);
    expect(ves).toBeLessThan(lc);
    expect(VESSIE.slow).toBeGreaterThan(0);
  });
  it('aucun tiret quadratin ni demi-cadratin dans les textes', () => {
    expect(TIRET.test(ORGANS.vessie.name + ORGANS.vessie.desc)).toBe(false);
    for (const [, v] of organFacts('vessie')) expect(TIRET.test(v)).toBe(false);
    expect(TIRET.test(conseilVessie())).toBe(false);
    expect(TIRET.test(conseilStadeVessie(3) ?? '')).toBe(false);
  });
});

describe('construction et envol', () => {
  it('coûte son prix, se pose sur un tentacule seulement et ne s\'élève qu\'une fois mûre', () => {
    const s = monde();
    expect(placeOrgan(s, 'vessie', 8, 5).ok).toBe(false);
    const avant = s.stock.biomasse, ch = s.stock.chitine, me = s.stock.methane;
    expect(placeOrgan(s, 'vessie', 8, 0).ok).toBe(true);
    expect(avant - s.stock.biomasse).toBe(480);
    expect(ch - s.stock.chitine).toBe(180);
    expect(me - s.stock.methane).toBe(60);
    const o = s.organs.get(s.organAt.get(tkey(8, 0)) as number) as Organ;
    expect(o.building).toBeGreaterThan(0);
    run(s, 5);
    expect(o.vessie).toBeUndefined();
  });
  it('refusée avant le stade 3', () => {
    const s = monde();
    s.evo.stage = 2;
    expect(placeOrgan(s, 'vessie', 8, 0).ok).toBe(false);
  });
  it('mûre, elle s\'élève progressivement puis devient mobile', () => {
    const s = monde();
    const o = pose(s);
    run(s, 10);
    expect(o.vessie).toBeDefined();
    expect(o.vessie!.z).toBeGreaterThan(0);
    expect(o.vessie!.z).toBeLessThan(1);
    expect(vessieEnVol(o)).toBeNull();
    expect(s.events.some((e) => e.type === 'vessieEnvol')).toBe(true);
    expect(planVessie(s, o.id, 12, 0).ok).toBe(false);
    run(s, VESSIE.lift);
    expect(vessieEnVol(o)).not.toBeNull();
    expect(vessiesEnVol(s).length).toBe(1);
    expect(hauteurVessie(1)).toBeGreaterThan(hauteurVessie(0.5));
  });
  it('au plus trois vessies', () => {
    const s = monde();
    pose(s, 4); pose(s, 6); pose(s, 8);
    const r = placeOrgan(s, 'vessie', 10, 0);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/au plus/);
  });
});

describe('déplacement', () => {
  it('dérive tout droit vers le point désigné, jusqu\'à l\'atteindre', () => {
    const s = monde();
    const o = envolee(s);
    const x0 = o.vessie!.x, y0 = o.vessie!.y;
    expect(applyCommand(s, { type: 'vessie', id: o.id, x: 8, y: 14 }).ok).toBe(true);
    expect(s.events.some((e) => e.type === 'vessieVol')).toBe(true);
    run(s, TPS);
    expect(o.vessie!.x).toBeCloseTo(x0, 5);
    expect(o.vessie!.y - y0).toBeCloseTo(VESSIE.speed, 1);
    run(s, Math.ceil((14.5 - y0) / VESSIE.speed * TPS) + 5);
    expect(o.vessie!.x).toBeCloseTo(8.5, 5);
    expect(o.vessie!.y).toBeCloseTo(14.5, 5);
    expect(o.vessie!.tx).toBeUndefined();
    expect(o.vessie!.max).toBeGreaterThan(13);
  });
  it('refuse un point trop loin de la colonie, et une commande sur autre chose qu\'une vessie prête', () => {
    const s = monde();
    const o = envolee(s);
    const loin = applyCommand(s, { type: 'vessie', id: o.id, x: 8, y: 40 });
    expect(loin.ok).toBe(false);
    expect(loin.reason).toMatch(/20 tuiles/);
    expect(applyCommand(s, { type: 'vessie', id: o.id, x: 8, y: 19 }).ok).toBe(true);
    expect(applyCommand(s, { type: 'vessie', id: 999, x: 1, y: 1 }).ok).toBe(false);
    const p = pose(s, 10);
    expect(applyCommand(s, { type: 'vessie', id: p.id, x: 10, y: 10 }).ok).toBe(false);
  });
  it('le cordon se rattache à l\'élément relié le plus proche', () => {
    const s = monde();
    const o = envolee(s);
    applyCommand(s, { type: 'vessie', id: o.id, x: 14, y: 12 });
    run(s, 14 * TPS);
    const v = o.vessie!;
    expect(s.segments.has(tkey(Math.floor(v.ax), Math.floor(v.ay)))).toBe(true);
  });
});

describe('rôle', () => {
  it('crache des filaments sur les volants seulement : dégâts et ralentissement, jamais sur ce qui marche', () => {
    const s = monde();
    const o = envolee(s);
    const v = o.vessie!;
    const drone = humain(s, 'drone', v.x + 3, v.y + 1);
    const barge = humain(s, 'drone', v.x - 4, v.y);
    const loin = humain(s, 'drone', v.x + 40, v.y);
    const sol = humain(s, 'soldat', v.x + 1, v.y + 1);
    for (const h of [drone, barge, loin, sol]) h.hp = h.maxHp = 1e6;
    run(s, VESSIE.strike * 3);
    expect(s.events.some((e) => e.type === 'vessieFil')).toBe(true);
    expect(drone.hp).toBeLessThan(1e6);
    expect(barge.hp).toBeLessThan(1e6);
    expect(drone.slow).toBeGreaterThan(0);
    expect(loin.hp).toBe(1e6);
    expect(loin.slow).toBeUndefined();
    expect(v.tg).not.toContain(sol.id); // le fantassin est abîmé par la colonie, pas par la vessie
    expect(sol.slow).toBeUndefined();
  });
  it('au plus deux cibles par salve, les plus proches', () => {
    const s = monde();
    const o = envolee(s);
    const v = o.vessie!;
    const hs = [2, 4, 6].map((d) => { const h = humain(s, 'drone', v.x + d, v.y); h.hp = h.maxHp = 1e6; return h; });
    run(s, 4);
    // la première salve part dès que le délai initial est écoulé
    run(s, VESSIE.strike + 4);
    expect(hs[0].hp).toBeLessThan(1e6);
    expect(hs[1].hp).toBeLessThan(1e6);
    expect(v.tg.length).toBeLessThanOrEqual(VESSIE.targets);
  });
  it('le ralentissement ralentit vraiment le volant', () => {
    const marche = (collee: boolean): number => {
      resetWorld();
      const s = monde();
      const o = envolee(s);
      const v = o.vessie!;
      const h = humain(s, 'drone', v.x + 8, v.y - 3);
      h.hp = h.maxHp = 1e6;
      h.cooldown = 1e9;
      if (!collee) v.cd = 1e9;
      const x0 = h.x, y0 = h.y;
      run(s, 3 * TPS);
      return Math.hypot(h.x - x0, h.y - y0);
    };
    const libre = marche(false), prise = marche(true);
    expect(prise).toBeLessThan(libre);
  });
  it('repère les humains dans un grand rayon : plus grand que la portée de ses filaments', () => {
    expect(VESSIE.sight).toBeGreaterThan(VESSIE.reach);
    expect(VESSIE.sight).toBeGreaterThanOrEqual(RUCHE.sight);
  });
  it('pèse une créature dans l\'entretien du cerveau une fois envolée', () => {
    const s = monde();
    expect(vessieCharge(s)).toBe(0);
    envolee(s);
    expect(vessieCharge(s)).toBe(VESSIE.upkeep);
  });
});

describe('danger', () => {
  it('abattue par les tireurs antiaériens, elle éclate, souffle ce qui marche dessous et sa souche disparaît', () => {
    const s = monde();
    const o = envolee(s);
    const v = o.vessie!;
    for (let i = 0; i < 6; i++) { const t = humain(s, 'soldat', v.x + 1 + i * 0.1, v.y + 2); t.hp = 1e6; t.cooldown = 1e6; }
    const sous = humain(s, 'incinerateur', v.x, v.y + 0.5);
    sous.hp = 1e6;
    v.hp = 1;
    run(s, 40);
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.events.some((e) => e.type === 'vessieChute')).toBe(true);
    expect(sous.hp).toBeLessThan(1e6);
    expect(s.scars.length).toBe(0);
  });
  it('les humains au corps à corps ne l\'abattent pas (elle est en l\'air)', () => {
    const s = monde();
    const o = envolee(s);
    const v = o.vessie!;
    const h = humain(s, 'sapeur', v.x, v.y + 0.2);
    h.hp = 1e6;
    run(s, 4 * TPS);
    expect(v.hp).toBe(VESSIE.hp * s.evo.mods.organHp);
    expect(HUMANS.sapeur.range).toBeLessThan(5);
  });
  it('sa souche détruite, elle éclate aussi', () => {
    const s = monde();
    const o = envolee(s);
    damageOrgan(s, o.id, 1e9);
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.events.some((e) => e.type === 'vessieChute')).toBe(true);
  });
});

describe('déterminisme et sauvegarde', () => {
  it('même état, même déroulé', () => {
    const faire = (): string => {
      resetWorld();
      const s = monde();
      const o = envolee(s);
      applyCommand(s, { type: 'vessie', id: o.id, x: 10, y: 16 });
      humain(s, 'drone', 9, 10).hp = 1e6;
      humain(s, 'drone', 12, 12).hp = 1e6;
      run(s, 15 * TPS);
      return JSON.stringify([o.vessie, [...s.humans.values()].map((h) => [h.hp, h.x, h.y, h.slow])]);
    };
    expect(faire()).toBe(faire());
  });
  it('aller-retour avec une vessie en déplacement et des filaments en cours, puis la suite est identique', () => {
    const s = monde();
    const o = envolee(s);
    applyCommand(s, { type: 'vessie', id: o.id, x: 10, y: 16 });
    const d = humain(s, 'drone', 10, 8); d.hp = d.maxHp = 1e6;
    run(s, 5 * TPS);
    const copie = deserialize(serialize(s));
    const o2 = copie.organs.get(o.id) as Organ;
    expect(o2.vessie).toEqual(o.vessie);
    expect(CREATURES.moucheron.sting).toBeDefined();
    for (let i = 0; i < 10 * TPS; i++) { tick(s); tick(copie); }
    expect(copie.organs.get(o.id)!.vessie).toEqual(s.organs.get(o.id)!.vessie);
  });
  it('une ancienne sauvegarde (sans vessie) se recharge', () => {
    const s = monde();
    const copie = deserialize(serialize(s));
    expect(copie.organs.size).toBe(s.organs.size);
  });
});

describe('interface, codex et rendu', () => {
  it('bouton Déplacer seulement une fois en l\'air, barre de visée et infobulle', () => {
    const s = monde();
    const o = pose(s);
    expect(libelleVessie(o)).toBeUndefined();
    run(s, VESSIE.lift + 3);
    expect(libelleVessie(o)).toBe('Déplacer');
    expect(barreVessie(s, o.id, null).ok).toBe(false);
    expect(barreVessie(s, o.id, { x: 8, y: 12 }).ok).toBe(true);
    const refus = barreVessie(s, o.id, { x: 8, y: 80 });
    expect(refus.ok).toBe(false);
    expect(refus.text).toMatch(/20 tuiles/);
    expect(lignesVessie(o).length).toBeGreaterThan(0);
    for (const l of lignesVessie(o)) expect(TIRET.test(l.t)).toBe(false);
    expect(conseilStadeVessie(2)).toBeNull();
    expect(conseilStadeVessie(3)).not.toBeNull();
  });
  it('animation : figée en Effets réduits, vivante sinon', () => {
    expect(ballottementVessie(1.3, true)).toBe(0);
    expect(Math.abs(ballottementVessie(1.3, false))).toBeGreaterThan(0);
    expect(respirationVessie(1, true)).toEqual({ sx: 1, sy: 1 });
    expect(respirationVessie(1, false).sx).not.toBe(1);
    expect(pointFil(2, 5, 3, true, 6)).toEqual(pointFil(2, 5, 8, true, 6));
    expect(pointFil(2, 5, 3, false, 6)).not.toEqual(pointFil(2, 5, 8, false, 6));
  });
  it('la fiche du Codex décrit le gonflage, les filaments, le repérage et la limite ; le Bestiaire la compte avec les volants', () => {
    const cles = organFacts('vessie').map(([k]) => k);
    for (const k of ['Gonflage', 'Cordon', 'Filaments', 'Repérage', 'Avec le Lance-ciel', 'Fragile', 'Limite']) expect(cles).toContain(k);
    const f = listeBestiaire().find((x) => x.cle === 'o:vessie');
    expect(f).toBeDefined();
    expect(f!.groupe).toBe('volants');
    expect(f!.milieu).toBe('ciel');
  });
});
