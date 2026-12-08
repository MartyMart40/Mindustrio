/** Panneau Production : solde par matière, diagnostic « pourquoi mon fer tombe à 0 ? », tri. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { analyserProd, bilanOrganes, debitSigne, infobulleBiomasse, nomPartie, pireLigne, soldeBiomasse, texteSolde } from '../../src/ui/bilanProd';
import { Meter } from '../../src/ui/stats';
import type { GameState, ItemId, Organ, OrganId } from '../../src/sim/types';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

let nid = 5000;
function put(s: GameState, type: OrganId, o: Partial<Organ> = {}): Organ {
  const org: Organ = { id: nid++, type, x: s.brain.x + 3 + nid, y: s.brain.y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0, ...o };
  s.organs.set(org.id, org);
  return org;
}
const mesure = (net: Partial<Record<ItemId, number>>, rate: Partial<Record<ItemId, number>> = {}) => ({
  net: (id: ItemId) => net[id] ?? 0,
  rate: (id: ItemId) => rate[id] ?? 0,
});

describe('débits à la française', () => {
  it('signe, virgule et unité par seconde', () => {
    expect(debitSigne(1.25)).toBe('+1,3/s');
    expect(debitSigne(-2.5)).toBe('-2,5/s');
    expect(debitSigne(0.01)).toBe('0/s');
  });
});

describe('glande qui avale le fer', () => {
  function monde(): GameState {
    const s = createGame(7);
    s.organs.clear();
    s.stock.fer = 0; s.stock.biomasse = 900; s.stock.chitine = 10;
    put(s, 'glande', { recipe: 0, actual: 1 });
    put(s, 'glande', { recipe: 0, actual: 1, idle: 'stock' });
    return s;
  }
  it('nomme la glande comme cause et dit pourquoi le fer est à 0', () => {
    const s = monde();
    const l = analyserProd(s, mesure({ fer: 0 }, { fer: 0.3 })).get('fer')!;
    expect(l.etat).toBe('sec');
    expect(l.alerte).toBe(true);
    expect(l.cause?.type).toBe('glande');
    expect(l.phrase).toMatch(/^Fer à 0 : 2 glandes de synthèse en consomment 2\/s/);
    expect(l.phrase).toMatch(/Baisse le débit de la glande/);
    expect(l.cause?.organId).toBeDefined();
    expect(NO_DASH.test(l.phrase + l.detail)).toBe(false);
  });
  it('met le fer en tête du tri et du verdict', () => {
    const s = monde();
    const m = analyserProd(s, mesure({ fer: 0, chitine: 1.5 }));
    expect(pireLigne(m)?.id).toBe('fer');
    expect(m.get('fer')!.ordre).toBeLessThan(m.get('or')!.ordre);
    expect(m.get('fer')!.ordre).toBeLessThan(m.get('chitine')!.ordre);
  });
  it('une baisse mesurée annonce le temps restant et le principal consommateur', () => {
    const s = monde();
    s.stock.fer = 60;
    const l = analyserProd(s, mesure({ fer: -2 }, { fer: 0.5 })).get('fer')!;
    expect(l.etat).toBe('baisse');
    expect(l.tenue).toBeCloseTo(30);
    expect(l.phrase).toMatch(/Fer baisse de 2\/s, à sec dans 30 s\. Principal consommateur : 2 glandes de synthèse \(-2\/s\)/);
    expect(l.detail).toMatch(/^à sec dans 30 s/);
  });
  it('une baisse très lente reste visible mais n’est pas une alerte', () => {
    const s = monde();
    s.stock.fer = 5000;
    const l = analyserProd(s, mesure({ fer: -2 })).get('fer')!;
    expect(l.etat).toBe('baisse');
    expect(l.alerte).toBe(false);
    expect(l.phrase).toBe('');
    expect(l.cause?.type).toBe('glande');
  });
  it('la biomasse compte aussi le métabolisme', () => {
    const s = monde();
    s.brain.upkeep = 0.5;
    const l = analyserProd(s, mesure({ biomasse: -2.5 })).get('biomasse')!;
    expect(l.consomme.map((p) => p.type)).toEqual(['glande', 'metabolisme']);
    expect(l.cause?.type).toBe('glande');
  });
  it('rien ne baisse : pas de verdict', () => {
    const s = createGame(7);
    s.organs.clear();
    expect(pireLigne(analyserProd(s, mesure({ fer: 1 })))).toBeNull();
  });
  it('le digesteur qui vide un minerai brut ne déclenche pas d’alerte', () => {
    const s = createGame(7);
    s.organs.clear();
    s.stock.minerai_fer = 0;
    put(s, 'digesteur', { recipe: 0, actual: 1 });
    const l = analyserProd(s, mesure({})).get('minerai_fer')!;
    expect(l.alerte).toBe(false);
    expect(pireLigne(analyserProd(s, mesure({})))).toBeNull();
  });
  it('à sec sans rien qui arrive : dit que des organes attendent', () => {
    const s = createGame(7);
    s.organs.clear();
    s.stock.methane = 0; s.stock.or = 50;
    put(s, 'glande', { recipe: 1, actual: 0, idle: 'stock' });
    const o = bilanOrganes(s);
    expect(o.arrets.get('glande')).toEqual(['manque de méthane']);
    const l = analyserProd(s, mesure({}), o).get('methane')!;
    expect(l.etat).toBe('sec');
    expect(l.phrase).toMatch(/plus rien n’arrive/);
  });
});

describe('noms et pluriels', () => {
  it('le pluriel porte sur le premier mot', () => {
    expect(nomPartie({ type: 'glande', n: 3, debit: 1 })).toBe('3 glandes de synthèse');
    expect(nomPartie({ type: 'glande', n: 1, debit: 1 })).toBe('1 glande de synthèse');
    expect(nomPartie({ type: 'metabolisme', n: 1, debit: 1 }, true)).toBe('le métabolisme');
  });
});

describe('Meter.net : variation réelle du stock', () => {
  it('mesure la baisse même sans revenu', () => {
    const s = createGame(3);
    const m = new Meter();
    for (let i = 0; i < 200; i++) { s.tick = i * 10; s.stock.fer = Math.max(0, 400 - i * 2); m.sample(s); }
    expect(m.net('fer', 30)).toBeLessThan(-1);
    expect(m.rate('fer', 30)).toBe(0);
  });
});

describe('solde de biomasse de la barre du haut', () => {
  function monde(): GameState {
    const s = createGame(9);
    s.organs.clear();
    s.brain.upkeep = 0.5;
    put(s, 'glande', { recipe: 0, actual: 1 });
    return s;
  }
  it('retranche les glandes : revenu positif mais solde négatif', () => {
    const s = monde();
    const b = soldeBiomasse(s, mesure({ biomasse: -1 }, { biomasse: 2 }));
    expect(b.revenu).toBe(2);
    expect(b.metabolisme).toBe(0.5);
    expect(b.glandes).toBeGreaterThan(0.5);
    expect(b.net).toBeCloseTo(2 - 0.5 - b.glandes, 5);
    expect(b.net).toBeLessThan(0);
    expect(texteSolde(b.net).startsWith('-')).toBe(true);
  });
  it('les constructions sont l’écart entre le solde réel et le calcul', () => {
    const s = monde();
    const sans = soldeBiomasse(s, mesure({ biomasse: 0 }, { biomasse: 0 }));
    const b = soldeBiomasse(s, mesure({ biomasse: -3 - sans.glandes - 0.5 }, { biomasse: 0 }));
    expect(b.constructions).toBeCloseTo(-3, 5);
    expect(infobulleBiomasse(b)).toContain('Constructions');
    expect(infobulleBiomasse(b)).toContain('la réserve baisse');
    expect(infobulleBiomasse(b)).not.toMatch(NO_DASH);
  });
  it('une glande à l’arrêt (réserve ou matière manquante) ne compte pas', () => {
    const s = monde(); s.organs.clear();
    put(s, 'glande', { recipe: 0, actual: 0, idle: 'reserve' });
    put(s, 'glande', { recipe: 0, actual: 0, idle: 'stock' });
    const b = soldeBiomasse(s, mesure({}, { biomasse: 1 }));
    expect(b.glandes).toBe(0);
    expect(b.net).toBeCloseTo(0.5, 5);
  });
  it('sans glande, le solde reste revenu moins métabolisme', () => {
    const s = monde(); s.organs.clear();
    const b = soldeBiomasse(s, mesure({}, { biomasse: 1.5 }));
    expect(b.glandes).toBe(0);
    expect(b.net).toBeCloseTo(1, 5);
    expect(texteSolde(b.net)).toBe('+1/s');
  });
});
