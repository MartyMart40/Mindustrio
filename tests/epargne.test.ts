// Objectif d'épargne : réserve égale au prix de la cible, respectée par l'automatisme facultatif, dépenses vitales libres,
// achèvement (pose ou éclosion), annulation, sauvegarde, déterminisme, pastille et avertissement.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { BRAIN, CREATURES, GLAND_RESERVE, MEGA_RESERVE, ORGANS } from '../src/content/content';
import { planUsine } from '../src/sim/auto';
import { coutCible, epargneLaisse, epargneVise, raisonRefus, reserveEpargne, tickEpargne, vueEpargne } from '../src/sim/epargne';
import { tickBrain } from '../src/sim/evolution';
import { placeOrgan, tickOrgans } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import { rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';
import type { CibleEpargne, GameState, Organ } from '../src/sim/types';
import { NodeKind, TPS, tkey } from '../src/sim/types';
import { consigneModel } from '../src/ui/consignes';
import {
  avertissementEpargne, cibleCreature, cibleOrgane, dureeCourte, noterStock, nonPayable, pourcent, rythme, tempsRestant, texteEpargne, texteEstimation,
} from '../src/ui/epargneUi';
import type { Echantillon } from '../src/ui/epargneUi';
import { makeState, resetWorld, setNode } from './_fauxMonde';

const ARBRE: CibleEpargne = { kind: 'organe', id: 'arbremonde' };
const SERPENT: CibleEpargne = { kind: 'creature', id: 'serpent' };
const BEHEMOTH: CibleEpargne = { kind: 'creature', id: 'behemoth' };
const LEVIATHAN: CibleEpargne = { kind: 'creature', id: 'leviathan' };

beforeEach(() => resetWorld());

function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickTentacles(s); tickOrgans(s); } }
/** Stade 4, tentacule de (0,0) à (14,0), stock rempli de tout sauf de biomasse (réglée par le test). */
function monde(bio = 5000, stage = 4): GameState {
  const s = makeState(bio);
  s.evo.stage = stage;
  for (const k of ['fer', 'or', 'methane', 'chitine', 'neurogel', 'ichor'] as const) s.stock[k] = 100000;
  rebuildDerived(s);
  expect(startGrowth(s, { x: 0, y: 0 }, { x: 14, y: 0 }).ok).toBe(true);
  while (s.growth.length > 0) run(s, 1);
  return s;
}
const epargner = (s: GameState, c: CibleEpargne | null): void => { expect(applyCommand(s, { type: 'epargne', cible: c }).ok).toBe(true); };
function poser(s: GameState, type: 'cocon_royal' | 'glande' | 'couveuse' | 'nodule', x: number, y: number): Organ {
  expect(placeOrgan(s, type, x, y).ok).toBe(true);
  const o = s.organs.get(s.organAt.get(tkey(x, y)) as number) as Organ;
  o.building = 0;
  return o;
}

describe('réserve', () => {
  it('vaut zéro sans épargne, puis le prix de la cible matière par matière', () => {
    const s = monde();
    expect(reserveEpargne(s, 'biomasse')).toBe(0);
    expect(epargneLaisse(s, { biomasse: 1e9 })).toBe(true);
    epargner(s, ARBRE);
    expect(reserveEpargne(s, 'biomasse')).toBe(ORGANS.arbremonde.cost.biomasse);
    expect(reserveEpargne(s, 'fer')).toBe(ORGANS.arbremonde.cost.fer);
    expect(reserveEpargne(s, 'minerai_fer')).toBe(0);
    expect(coutCible(s, 'organe', 'arbremonde')).toEqual(ORGANS.arbremonde.cost);
  });
  it('pour une méga-bibitte : son prix d’éclosion, avec Essaim (hatchCost)', () => {
    const s = monde();
    s.evo.mods.hatchCost = 0.5;
    epargner(s, SERPENT);
    expect(reserveEpargne(s, 'biomasse')).toBe((CREATURES.serpent.cost!.biomasse as number) * 0.5);
    expect(epargneVise(s, 'serpent')).toBe(true);
    expect(epargneVise(s, 'behemoth')).toBe(false);
  });
  it('une seule cible à la fois : la seconde remplace la première', () => {
    const s = monde();
    epargner(s, ARBRE);
    epargner(s, SERPENT);
    expect(s.epargne).toMatchObject({ kind: 'creature', id: 'serpent' });
    expect(reserveEpargne(s, 'fer')).toBe(0);
  });
});

describe('refus', () => {
  it('stade insuffisant, créature ordinaire, cible inconnue', () => {
    const s = monde(5000, 3);
    expect(raisonRefus(s, ARBRE)).toMatch(/Stade 4/);
    expect(applyCommand(s, { type: 'epargne', cible: ARBRE }).ok).toBe(false);
    s.evo.stage = 4;
    expect(raisonRefus(s, { kind: 'creature', id: 'rampant' })).toMatch(/méga/);
    expect(raisonRefus(s, { kind: 'organe', id: 'nimporte' as never })).toMatch(/n’existe pas/);
    expect(s.epargne).toBeUndefined();
  });
  it('une méga déjà en vie ou un Abysse déjà posé ne s’épargnent pas', () => {
    const s = monde();
    s.creatures.set(99, { id: 99, type: 'behemoth', x: 0, y: 0, hp: 10, maxHp: 10, cooldown: 0, target: 0 });
    expect(raisonRefus(s, BEHEMOTH)).toMatch(/déjà/);
    s.organs.set(98, { id: 98, type: 'abysse', x: 3, y: 3, hp: 1, maxHp: 1, connected: true, cooldown: 0, building: 0 });
    expect(raisonRefus(s, { kind: 'organe', id: 'abysse' })).toMatch(/déjà/);
  });
});

describe('dépenses facultatives : elles respectent la réserve', () => {
  function glandeEtat(): GameState {
    const s = makeState(5000);
    s.evo.stage = 4;
    s.stock.fer = 200;
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    poser(s, 'glande', 6, 2);
    s.stock.fer = 50; s.stock.biomasse = GLAND_RESERVE + 20;
    return s;
  }
  it('sans épargne la glande travaille ; avec, elle laisse le fer et la biomasse réservés', () => {
    const libre = glandeEtat();
    run(libre, 5 * TPS);
    expect(libre.stock.chitine).toBeGreaterThan(0);
    const s = glandeEtat();
    epargner(s, ARBRE);
    s.stock.biomasse = GLAND_RESERVE + 20; // (l'épargne ne change pas le stock)
    run(s, 5 * TPS);
    expect(s.stock.chitine).toBe(0);
    expect(s.stock.fer).toBe(50);
    expect([...s.organs.values()].find((o) => o.type === 'glande')?.idle).toBe('reserve');
    // une fois la cible abandonnée, elle reprend
    epargner(s, null);
    run(s, 5 * TPS);
    expect(s.stock.chitine).toBeGreaterThan(0);
  });
  it('seul l’excédent au-dessus de la réserve est dépensable par la glande', () => {
    const s = glandeEtat();
    epargner(s, ARBRE);
    s.stock.fer = (ORGANS.arbremonde.cost.fer as number) + 3;
    s.stock.biomasse = (ORGANS.arbremonde.cost.biomasse as number) + GLAND_RESERVE + 100;
    run(s, 10 * TPS);
    expect(s.stock.chitine).toBe(3);
    expect(s.stock.fer).toBe(ORGANS.arbremonde.cost.fer);
  });

  function noduleEtat(bio: number): GameState {
    const s = makeState(bio);
    s.evo.stage = 4;
    s.evo.mods.sector = 2; // secteur élargi : le gisement est à plus de 16 de biomasse de pousse
    rebuildDerived(s);
    expect(startGrowth(s, { x: 0, y: 0 }, { x: 10, y: 0 }).ok).toBe(true);
    while (s.growth.length > 0) run(s, 1);
    poser(s, 'nodule', 8, 0);
    for (const [x, y] of [[8, 12], [3, 12]]) setNode(x, y, NodeKind.Arbre, 50);
    return s;
  }
  const auto = (s: GameState): boolean => [...s.segments.values()].some((g) => g.auto);
  it('le nodule ne lance plus de gros saut tant que le stock est sous la réserve, puis pousse avec l’excédent', () => {
    const temoin = noduleEtat(2000);
    run(temoin, 20 * TPS);
    expect(auto(temoin) || temoin.growth.length > 0).toBe(true);

    const s = noduleEtat(2000);
    epargner(s, ARBRE);
    run(s, 20 * TPS);
    expect(auto(s)).toBe(false);
    expect(s.growth.length).toBe(0);

    s.stock.biomasse = (ORGANS.arbremonde.cost.biomasse as number) + 2000; // 2000 d'excédent
    run(s, 20 * TPS);
    expect(auto(s) || s.growth.length > 0).toBe(true);
    expect(s.stock.biomasse).toBeGreaterThan((ORGANS.arbremonde.cost.biomasse as number) - 1); // la réserve reste intacte
  });

  it('le geste « Fais-le » d’usine ne puise pas dans la réserve', () => {
    const s = monde(5000);
    expect(planUsine(s, 'glande', 2).poses.length).toBeGreaterThan(0);
    epargner(s, ARBRE);
    expect(planUsine(s, 'glande', 2).poses.length).toBe(0);
    s.stock.biomasse = (ORGANS.arbremonde.cost.biomasse as number) + 500;
    expect(planUsine(s, 'glande', 2).poses.length).toBeGreaterThan(0);
  });

  function coconEtat(bio: number, cible: CibleEpargne | null): { s: GameState; o: Organ } {
    const s = monde(Math.max(bio, 5000));
    for (const k of ['fer', 'or', 'methane', 'chitine', 'neurogel', 'ichor'] as const) s.stock[k] = 100000;
    const o = poser(s, 'cocon_royal', 5, 2);
    s.stock.biomasse = bio;
    if (cible) epargner(s, cible);
    return { s, o };
  }
  const creatureVivante = (s: GameState, t: string): boolean => [...s.creatures.values()].some((c) => c.type === t);
  it('une méga-bibitte concurrente attend ; la cible puise dans sa réserve, sans la réserve de ponte', () => {
    // épargne pour le Serpent : le Léviathan (18000) ne doit pas écorner les 85000 réservés
    const { s, o } = coconEtat(100000, SERPENT);
    const avant = s.stock.biomasse;
    o.cooldown = 0;
    tickOrgans(s);
    expect(creatureVivante(s, 'leviathan')).toBe(false);
    expect(s.stock.biomasse).toBe(avant);

    // épargne annulée : il éclot
    epargner(s, null);
    o.cooldown = 0;
    tickOrgans(s);
    expect(creatureVivante(s, 'leviathan')).toBe(true);

    // épargne pour le Léviathan lui-même : le stock exact du prix suffit, sans MEGA_RESERVE
    const t = coconEtat(0, LEVIATHAN);
    t.s.stock.biomasse = CREATURES.leviathan.cost!.biomasse as number;
    expect(t.s.stock.biomasse - (CREATURES.leviathan.cost!.biomasse as number)).toBeLessThan(MEGA_RESERVE);
    t.o.cooldown = 0;
    tickOrgans(t.s);
    expect(creatureVivante(t.s, 'leviathan')).toBe(true);
    expect(t.s.stock.biomasse).toBe(0);
    expect(t.s.epargne).toBeUndefined(); // atteinte : l'épargne s'arrête toute seule
    expect(t.s.events).toContainEqual({ type: 'epargneFinie', kind: 'creature', id: 'leviathan', atteinte: true });
  });
  it('une ponte ordinaire de couveuse n’est pas bloquée (c’est la défense)', () => {
    const s = monde(20000);
    const o = poser(s, 'couveuse', 5, 2);
    epargner(s, ARBRE);
    o.cooldown = 0;
    tickOrgans(s);
    expect(s.creatures.size).toBeGreaterThan(0);
  });
});

describe('dépenses vitales et gestes à la main : jamais bloqués', () => {
  it('l’entretien du cerveau continue, même sous la réserve', () => {
    const s = monde(3000);
    epargner(s, ARBRE);
    const avant = s.stock.biomasse;
    s.tick = TPS;
    tickBrain(s);
    expect(s.stock.biomasse).toBeLessThan(avant);
    expect(BRAIN.upkeep.perSegment).toBeGreaterThan(0);
  });
  it('le joueur peut poser et pousser à la main sous la réserve, et l’interface prévient', () => {
    const s = monde(3000);
    epargner(s, ARBRE);
    const pose = { type: 'organe', organ: 'epine', x: 8, y: 2 } as const;
    expect(avertissementEpargne(s, pose)).toMatch(/entame ton épargne pour Arbre-monde/);
    expect(applyCommand(s, pose).ok).toBe(true);
    const pousse = { type: 'pousser', from: { x: 14, y: 0 }, to: { x: 18, y: 0 } } as const;
    expect(avertissementEpargne(s, pousse)).toMatch(/entame/);
    expect(applyCommand(s, pousse).ok).toBe(true);
    // poser la cible elle-même n'avertit pas ; sans épargne, aucun avertissement
    expect(avertissementEpargne(s, { type: 'organe', organ: 'arbremonde', x: 8, y: 4 })).toBeNull();
    epargner(s, null);
    expect(avertissementEpargne(s, pose)).toBeNull();
  });
  it('pas d’avertissement quand il reste de quoi payer la réserve', () => {
    const s = monde((ORGANS.arbremonde.cost.biomasse as number) + 5000);
    epargner(s, ARBRE);
    expect(avertissementEpargne(s, { type: 'organe', organ: 'epine', x: 8, y: 2 })).toBeNull();
  });
});

describe('achèvement, annulation', () => {
  it('annonce « réunie » une seule fois, puis la pose de la cible arrête l’épargne', () => {
    const s = monde(1000);
    for (const k of ['fer', 'or', 'methane', 'chitine', 'neurogel', 'ichor'] as const) s.stock[k] = ORGANS.arbremonde.cost[k] as number;
    epargner(s, ARBRE);
    expect(vueEpargne(s)).toMatchObject({ reunie: false, nom: 'Arbre-monde' });
    const reunies = (): number => s.events.filter((e) => e.type === 'epargneReunie').length;
    s.events.length = 0;
    s.tick = 10 * TPS;
    tickEpargne(s);
    expect(reunies()).toBe(0);
    // la biomasse arrive : la minuterie d'une seconde annonce « réunie »
    s.stock.biomasse = ORGANS.arbremonde.cost.biomasse as number;
    expect(vueEpargne(s)).toMatchObject({ reunie: true, part: 1 });
    s.tick = 10 * TPS + 1;
    tickEpargne(s);
    expect(reunies()).toBe(0); // pas à la seconde pleine : rien
    s.tick = 11 * TPS;
    tickEpargne(s);
    expect(reunies()).toBe(1);
    expect(s.epargne?.reunie).toBe(true);
    for (let t = 12; t < 20; t++) { s.tick = t * TPS; tickEpargne(s); }
    expect(reunies()).toBe(1);
    // on pose la cible : l'épargne s'arrête toute seule
    s.events.length = 0;
    let ok = false;
    for (let dy = -6; dy <= 6 && !ok; dy++) for (let dx = 2; dx <= 12 && !ok; dx++) if (placeOrgan(s, 'arbremonde', dx, dy).ok) ok = true;
    expect(ok).toBe(true);
    expect(s.epargne).toBeUndefined();
    expect(s.events).toContainEqual({ type: 'epargneFinie', kind: 'organe', id: 'arbremonde', atteinte: true });
  });
  it('l’annulation rend le stock libre et le dit', () => {
    const s = monde(3000);
    epargner(s, ARBRE);
    s.events.length = 0;
    expect(applyCommand(s, { type: 'epargne', cible: null }).ok).toBe(true);
    expect(s.epargne).toBeUndefined();
    expect(reserveEpargne(s, 'biomasse')).toBe(0);
    expect(s.events).toContainEqual({ type: 'epargneFinie', kind: 'organe', id: 'arbremonde', atteinte: false });
    expect(applyCommand(s, { type: 'epargne', cible: null }).ok).toBe(false);
  });
  it('une cible devenue impossible met fin à l’épargne (Arbre-monde déjà dressé)', () => {
    const s = monde(3000);
    epargner(s, ARBRE);
    s.arbre = { id: 5, fini: false, on: false, volee: 0, couv: [0, 0], acheves: 0, abattus: 0, spores: 0 };
    s.tick = 4 * TPS;
    tickEpargne(s);
    expect(s.epargne).toBeUndefined();
  });
  it('lancer une méga-bibitte règle la consigne d’une couveuse capable, et garde l’épargne jusqu’à la naissance', () => {
    const s = monde(100000);
    const o = poser(s, 'cocon_royal', 5, 2);
    epargner(s, BEHEMOTH);
    expect(applyCommand(s, { type: 'epargneLancer' }).ok).toBe(true);
    expect(o.hatch).toBe('behemoth');
    expect(s.epargne?.lance).toBe(true);
    // un organe ne se lance pas d'ici : au joueur de le poser
    epargner(s, ARBRE);
    expect(applyCommand(s, { type: 'epargneLancer' }).ok).toBe(false);
  });
  it('sans couveur relié, « Lancer » dit quoi faire', () => {
    const s = monde(100000);
    epargner(s, BEHEMOTH);
    expect(applyCommand(s, { type: 'epargneLancer' })).toMatchObject({ ok: false });
    expect(applyCommand(s, { type: 'epargneLancer' }).reason).toMatch(/Cocon royal/);
  });
});

describe('sauvegarde et déterminisme', () => {
  it('l’épargne survit à la sauvegarde ; une ancienne sauvegarde sans épargne se recharge', () => {
    const s = monde(3000);
    epargner(s, SERPENT);
    const t = deserialize(serialize(s));
    expect(t.epargne).toMatchObject({ kind: 'creature', id: 'serpent', reunie: false });
    expect(reserveEpargne(t, 'biomasse')).toBe(CREATURES.serpent.cost!.biomasse);
    epargner(s, null);
    const raw = JSON.parse(serialize(s));
    expect('epargne' in raw).toBe(false);
    expect(deserialize(JSON.stringify(raw)).epargne).toBeUndefined();
  });
  it('un état abîmé ou une cible disparue est oublié', () => {
    const s = monde(3000);
    epargner(s, ARBRE);
    const raw = JSON.parse(serialize(s));
    raw.epargne = { kind: 'organe', id: 'inconnu', depuis: 0, reunie: false };
    expect(deserialize(JSON.stringify(raw)).epargne).toBeUndefined();
    raw.epargne = { kind: 'creature', id: 5 };
    expect(deserialize(JSON.stringify(raw)).epargne).toBeUndefined();
  });
  it('rien d’aléatoire dans la simulation de l’épargne', () => {
    const src = readFileSync('src/sim/epargne.ts', 'utf8');
    expect(src).not.toMatch(/Math\.random|Date\.now|process\.env/);
    expect(src).not.toMatch(/[–—]/);
  });
  it('deux parties identiques avec épargne restent identiques', () => {
    const faire = (): string => {
      const s = monde(4000);
      poser(s, 'nodule', 8, 0);
      epargner(s, ARBRE);
      run(s, 400);
      return serialize(s);
    };
    expect(faire()).toBe(faire());
  });
});

describe('interface : pastille, estimation, fiche', () => {
  it('texte de la pastille et pourcentage (jamais 100 % avant d’être réuni)', () => {
    const s = monde(CREATURES.serpent.cost!.biomasse as number * 0.345);
    for (const k of ['chitine', 'or', 'methane', 'neurogel', 'ichor'] as const) s.stock[k] = CREATURES.serpent.cost![k] as number;
    epargner(s, SERPENT);
    const v = vueEpargne(s)!;
    expect(texteEpargne(v)).toBe('Épargne : Serpent céleste 34 %');
    expect(v.lignes.map((l) => l.item)).toContain('biomasse');
    s.stock.biomasse = (CREATURES.serpent.cost!.biomasse as number) - 1;
    expect(pourcent(vueEpargne(s)!)).toBe(99);
    s.stock.biomasse = CREATURES.serpent.cost!.biomasse as number;
    expect(texteEpargne(vueEpargne(s)!)).toBe('Épargne réunie : Serpent céleste');
  });
  it('temps restant au rythme mesuré, matière la plus lente', () => {
    const s = monde(1000);
    for (const k of ['fer', 'or', 'methane', 'chitine', 'neurogel', 'ichor'] as const) s.stock[k] = ORGANS.arbremonde.cost[k] as number;
    epargner(s, ARBRE);
    const hist: Echantillon[] = [];
    for (let t = 0; t <= 60; t++) { s.tick = t * TPS; s.stock.biomasse = 1000 + 10 * t; noterStock(hist, s, ['biomasse']); }
    expect(rythme(hist, 'biomasse')).toBeCloseTo(10, 6);
    const v = vueEpargne(s)!;
    const r = tempsRestant(v, hist);
    expect(r.limite).toBe('biomasse');
    expect(r.secondes).toBeCloseTo(((ORGANS.arbremonde.cost.biomasse as number) - 1600) / 10, 3);
    expect(texteEstimation(v, hist)).toMatch(/^Reste environ (\d+ min|\d+ h \d+) au rythme actuel/);
    // une matière qui ne monte pas : pas d'estimation, mais une explication
    for (let t = 61; t <= 200; t++) { s.tick = t * TPS; s.stock.biomasse = 1600; noterStock(hist, s, ['biomasse']); }
    expect(tempsRestant(v, hist).secondes).toBeNull();
    expect(texteEstimation(v, hist)).toMatch(/ne monte pas/);
    // trop peu de recul : pas encore d'estimation
    expect(texteEstimation(v, [])).toMatch(/quelques secondes/);
    expect(dureeCourte(30)).toBe('moins d’une minute');
    expect(dureeCourte(125 * 60)).toBe('2 h 05');
  });
  it('« Épargner » se propose pour un organe très cher non payable, et pour une méga-bibitte choisie sur la fiche du couveur', () => {
    const s = monde(3000);
    expect(cibleOrgane('arbremonde')).toEqual(ARBRE);
    expect(cibleOrgane('epine')).toBeNull();
    expect(cibleCreature('serpent')).toEqual(SERPENT);
    expect(cibleCreature('rampant')).toBeNull();
    expect(nonPayable(s, 'arbremonde')).toBe(true);
    expect(nonPayable(s, 'epine')).toBe(false);
    const o = poser(s, 'cocon_royal', 5, 2);
    const m1 = consigneModel(o, 0, s)!;
    expect(m1.epargne).toMatchObject({ nom: 'Léviathan ailé', actif: false });
    epargner(s, LEVIATHAN);
    expect(consigneModel(o, 0, s)!.epargne).toMatchObject({ actif: true });
    // sans état de jeu, ou Serpent encore verrouillé : pas de bouton
    expect(consigneModel(o, 0)!.epargne).toBeUndefined();
    o.hatch = 'serpent';
    epargner(s, null);
    expect(consigneModel(o, 0, s)!.epargne).toMatchObject({ nom: 'Serpent céleste' });
  });
});
