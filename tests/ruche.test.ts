// Ruche flottante : organe cher de stade 3, envol, dérive vers un point (portée limitée par le fil de soie), dards sur les humains,
// ralliement des frelons, chute quand on l'abat, plafond de deux, entretien, déterminisme, sauvegarde en plein déplacement, textes, rendu.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { HUMANS, ORGANS, ORGAN_ORDER, RUCHE } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { damageOrgan, placeOrgan, tickOrgans } from '../src/sim/organs';
import { ancrePlusProche, planRuche, rucheCharge, rucheEnVol } from '../src/sim/ruche';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, tick } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { GameState, Human, HumanId, Organ } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS } from '../src/ui/hautsFaits';
import { barreRuche, conseilRuche, libelleRuche, lignesRuche } from '../src/ui/rucheUi';
import { ballottement, hauteurEnvol, positionAbeille } from '../src/render/ruche';
import { organFacts } from '../src/ui/codex';
import { makeState, resetWorld } from './_fauxMonde';

const TIRET = new RegExp("[" + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + "]");

function monde(): GameState {
  const s = makeState(1000);
  s.stock.fer = 1000; s.stock.methane = 5000; s.stock.chitine = 5000; s.stock.or = 5000; s.stock.biomasse = 20000;
  s.evo.stage = 3;
  rebuildDerived(s);
  startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 });
  while (s.growth.length > 0) { s.tick++; tickTentacles(s); }
  return s;
}
/** ruche posée et achevée sur le tentacule, pas encore envolée */
function pose(s: GameState, x = 8, y = 0): Organ {
  expect(placeOrgan(s, 'ruchevol', x, y).ok).toBe(true);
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
/** ruche envolée : l'envol dure RUCHE.lift tics */
function envolee(s: GameState, x = 8): Organ {
  const o = pose(s, x);
  run(s, RUCHE.lift + 3);
  expect(rucheEnVol(o)).not.toBeNull();
  return o;
}

beforeEach(() => resetWorld());

describe('contenu', () => {
  it('un organe cher de stade 3, un peu au-dessus de l\'Aérodrome, greffé sur un tentacule', () => {
    const d = ORGANS.ruchevol;
    expect(d.stage).toBe(3);
    expect(d.place).toBe('ligne');
    expect(d.ruchevol).toBe(true);
    const total = (c: Record<string, number | undefined>): number => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0);
    expect(total(d.cost)).toBeGreaterThan(total(ORGANS.aerodrome.cost) * 0.9);
    expect(ORGAN_ORDER).toContain('ruchevol');
    expect(RUCHE.cap).toBeLessThanOrEqual(2);
    expect(RUCHE.range).toBe(25);
  });
  it('aucun tiret quadratin ni demi-cadratin dans les textes', () => {
    expect(TIRET.test(ORGANS.ruchevol.name + ORGANS.ruchevol.desc)).toBe(false);
    for (const [, v] of organFacts('ruchevol')) expect(TIRET.test(v)).toBe(false);
    expect(TIRET.test(conseilRuche())).toBe(false);
  });
});

describe('construction et envol', () => {
  it('se pose sur un tentacule, pas ailleurs, et ne s\'élève qu\'une fois mûre', () => {
    const s = monde();
    expect(placeOrgan(s, 'ruchevol', 8, 5).ok).toBe(false);
    expect(placeOrgan(s, 'ruchevol', 8, 0).ok).toBe(true);
    const o = s.organs.get(s.organAt.get(tkey(8, 0)) as number) as Organ;
    expect(o.building).toBeGreaterThan(0);
    run(s, 5);
    expect(o.ruche).toBeUndefined();
  });
  it('mûre, elle s\'élève progressivement puis devient mobile', () => {
    const s = monde();
    const o = pose(s);
    run(s, 10);
    expect(o.ruche).toBeDefined();
    expect(o.ruche!.z).toBeGreaterThan(0);
    expect(o.ruche!.z).toBeLessThan(1);
    expect(rucheEnVol(o)).toBeNull();
    expect(s.events.some((e) => e.type === 'rucheEnvol')).toBe(true);
    // on ne la mène pas avant la fin de l'envol
    expect(planRuche(s, o.id, 12, 0).ok).toBe(false);
    run(s, RUCHE.lift);
    expect(rucheEnVol(o)).not.toBeNull();
    expect(hauteurEnvol(1)).toBeGreaterThan(hauteurEnvol(0.5));
  });
  it('au plus deux ruches flottantes', () => {
    const s = monde();
    pose(s, 6); pose(s, 8);
    const r = placeOrgan(s, 'ruchevol', 10, 0);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/au plus/);
  });
});

describe('déplacement', () => {
  it('dérive tout droit vers le point désigné, lentement, jusqu\'à l\'atteindre', () => {
    const s = monde();
    const o = envolee(s);
    const x0 = o.ruche!.x, y0 = o.ruche!.y;
    expect(applyCommand(s, { type: 'ruche', id: o.id, x: 8, y: 14 }).ok).toBe(true);
    run(s, TPS);
    const r = o.ruche!;
    expect(r.x).toBeCloseTo(x0, 5);
    expect(r.y - y0).toBeCloseTo(RUCHE.speed, 1);
    run(s, Math.ceil((14.5 - y0) / RUCHE.speed * TPS) + 5);
    expect(o.ruche!.x).toBeCloseTo(8.5, 5);
    expect(o.ruche!.y).toBeCloseTo(14.5, 5);
    expect(o.ruche!.tx).toBeUndefined();
    // le haut fait compte la distance franchie depuis la souche
    expect(s.rucheLoin).toBeGreaterThan(13);
  });
  it('refuse un point trop loin du tentacule, de l\'organe ou du cerveau le plus proche', () => {
    const s = monde();
    const o = envolee(s);
    const loin = applyCommand(s, { type: 'ruche', id: o.id, x: 8, y: 60 });
    expect(loin.ok).toBe(false);
    expect(loin.reason).toMatch(/25 tuiles/);
    expect(applyCommand(s, { type: 'ruche', id: o.id, x: 8, y: 24 }).ok).toBe(true); // 24 tuiles du tentacule
    expect(ancrePlusProche(s, 8.5, 60.5).d).toBeGreaterThan(RUCHE.range);
  });
  it('refuse une commande sur autre chose qu\'une ruche prête', () => {
    const s = monde();
    expect(applyCommand(s, { type: 'ruche', id: 999, x: 1, y: 1 }).ok).toBe(false);
    const o = pose(s);
    expect(applyCommand(s, { type: 'ruche', id: o.id, x: 8, y: 10 }).ok).toBe(false);
  });
  it('le fil de soie se rattache à l\'élément relié le plus proche', () => {
    const s = monde();
    const o = envolee(s);
    applyCommand(s, { type: 'ruche', id: o.id, x: 14, y: 12 });
    run(s, 8 * TPS);
    const r = o.ruche!;
    // le fil s'attache à une tuile de tentacule relié, pas à un point du vide
    expect(s.segments.has(tkey(Math.floor(r.ax), Math.floor(r.ay)))).toBe(true);
    expect(r.ay).toBeLessThan(1);
  });
});

describe('rôle', () => {
  it('lâche des dards en zone sur les humains au sol dessous, pas sur les volants', () => {
    const s = monde();
    const o = envolee(s);
    const a = humain(s, 'soldat', o.ruche!.x + 1, o.ruche!.y + 1);
    const b = humain(s, 'soldat', o.ruche!.x + 1.5, o.ruche!.y + 1);
    const lointain = humain(s, 'soldat', o.ruche!.x + 30, o.ruche!.y);
    const volant = humain(s, 'drone', o.ruche!.x, o.ruche!.y);
    a.hp = b.hp = lointain.hp = 1e6; volant.hp = 1e6;
    run(s, RUCHE.strike * 3);
    expect(s.events.some((e) => e.type === 'rucheDard')).toBe(true);
    expect(a.hp).toBeLessThan(1e6);
    expect(b.hp).toBeLessThan(1e6);
    expect(lointain.hp).toBe(1e6);
    expect(volant.hp).toBe(1e6);
  });
  it('les frelons sans cible patrouillent autour d\'elle', () => {
    const s = monde();
    const o = envolee(s);
    applyCommand(s, { type: 'ruche', id: o.id, x: 8, y: 22 });
    run(s, 26 * TPS);
    const f = spawnCreature(s, 'frelon', 0, 0);
    f.home = undefined;
    run(s, 40 * TPS);
    expect(Math.hypot(f.x - o.ruche!.x, f.y - o.ruche!.y)).toBeLessThan(7);
  });
  it('pèse deux créatures dans l\'entretien du cerveau une fois envolée', () => {
    const s = monde();
    expect(rucheCharge(s)).toBe(0);
    envolee(s);
    expect(rucheCharge(s)).toBe(RUCHE.upkeep);
  });
});

describe('danger', () => {
  it('abattue par la DCA, elle tombe, s\'écrase sur les humains dessous et sa souche disparaît', () => {
    const s = monde();
    const o = envolee(s);
    const r = o.ruche!;
    const tireurs: Human[] = [];
    for (let i = 0; i < 6; i++) { const t = humain(s, 'soldat', r.x + 1 + i * 0.1, r.y + 2); t.hp = 1e6; t.cooldown = 1e6; tireurs.push(t); }
    const sous = humain(s, 'incinerateur', r.x, r.y + 0.5);
    sous.hp = 1e6;
    r.hp = 1;
    run(s, 40);
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.events.some((e) => e.type === 'rucheChute')).toBe(true);
    expect(s.fx.length).toBeGreaterThan(0);
    expect(sous.hp).toBeLessThan(1e6);
    // pas de cicatrice : un nid ne la refait pas gratuitement
    expect(s.scars.length).toBe(0);
  });
  it('retirée, ou sa souche détruite, elle s\'écrase aussi', () => {
    const s = monde();
    const o = envolee(s);
    damageOrgan(s, o.id, 1e9);
    expect(s.organs.has(o.id)).toBe(false);
    expect(s.events.some((e) => e.type === 'rucheChute')).toBe(true);
  });
});

describe('déterminisme et sauvegarde', () => {
  it('même état, même déroulé', () => {
    const faire = (): string => {
      resetWorld();
      const s = monde();
      const o = envolee(s);
      applyCommand(s, { type: 'ruche', id: o.id, x: 10, y: 20 });
      humain(s, 'soldat', 9, 12).hp = 1e6;
      run(s, 15 * TPS);
      return JSON.stringify([o.ruche, s.rucheLoin, [...s.humans.values()].map((h) => h.hp)]);
    };
    expect(faire()).toBe(faire());
  });
  it('aller-retour avec une ruche en déplacement, puis la suite est identique', () => {
    const s = monde();
    const o = envolee(s);
    applyCommand(s, { type: 'ruche', id: o.id, x: 10, y: 20 });
    run(s, 5 * TPS);
    const copie = deserialize(serialize(s));
    const o2 = copie.organs.get(o.id) as Organ;
    expect(o2.ruche).toEqual(o.ruche);
    expect(copie.rucheLoin).toBe(s.rucheLoin);
    for (let i = 0; i < 10 * TPS; i++) { tick(s); tick(copie); }
    expect(copie.organs.get(o.id)!.ruche).toEqual(s.organs.get(o.id)!.ruche);
  });
  it('une ancienne sauvegarde (sans ruche) se recharge', () => {
    const s = monde();
    const brut = JSON.parse(serialize(s));
    delete brut.rucheLoin;
    const copie = deserialize(JSON.stringify(brut));
    expect(copie.rucheLoin).toBeUndefined();
    expect(copie.organs.size).toBe(s.organs.size);
  });
});

describe('interface et rendu', () => {
  it('bouton Déplacer seulement une fois en l\'air, barre de visée et infobulle', () => {
    const s = monde();
    const o = pose(s);
    expect(libelleRuche(o)).toBeUndefined();
    run(s, RUCHE.lift + 3);
    expect(libelleRuche(o)).toBe('Déplacer');
    expect(barreRuche(s, o.id, null).ok).toBe(false);
    expect(barreRuche(s, o.id, { x: 8, y: 12 }).ok).toBe(true);
    const refus = barreRuche(s, o.id, { x: 8, y: 80 });
    expect(refus.ok).toBe(false);
    expect(refus.text).toMatch(/25 tuiles/);
    expect(lignesRuche(o).length).toBeGreaterThan(0);
    for (const l of lignesRuche(o)) expect(TIRET.test(l.t)).toBe(false);
    expect(TIRET.test(refus.text)).toBe(false);
  });
  it('haut fait « Ciel peuplé » au-delà de 20 tuiles de la souche', () => {
    const hf = HAUTS_FAITS.find((h) => h.id === 'ciel-peuple');
    expect(hf).toBeDefined();
    const s = monde();
    expect(hf!.test(s)).toBe(false);
    s.rucheLoin = 12; expect(hf!.test(s)).toBe(false);
    s.rucheLoin = 21; expect(hf!.test(s)).toBe(true);
  });
  it('animation : figée en Effets réduits, vivante sinon', () => {
    expect(ballottement(1.3, true)).toBe(0);
    expect(Math.abs(ballottement(1.3, false))).toBeGreaterThan(0);
    const a = positionAbeille(2, 5, true), b = positionAbeille(2, 9, true);
    expect(a).toEqual(b);
    expect(positionAbeille(2, 5, false)).not.toEqual(positionAbeille(2, 9, false));
  });
  it('la fiche du Codex décrit le fil de soie, les dards et la chute', () => {
    const cles = organFacts('ruchevol').map(([k]) => k);
    for (const k of ['Envol', 'Fil de soie', 'Dards', 'Ralliement', 'Fragile', 'Limite']) expect(cles).toContain(k);
  });
  it('les humains au corps à corps n\'abattent pas la ruche (elle est en l\'air)', () => {
    const s = monde();
    const o = envolee(s);
    const r = o.ruche!;
    const h = humain(s, 'sapeur', r.x, r.y + 0.2);
    h.hp = 1e6;
    run(s, 4 * TPS);
    expect(r.hp).toBe(RUCHE.hp * s.evo.mods.organHp);
    expect(HUMANS.sapeur.range).toBeLessThan(5);
  });
});
