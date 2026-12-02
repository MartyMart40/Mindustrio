/** Voies d'évolution : paires, états, raison d'une option fermée, textes. */
import { describe, expect, it } from 'vitest';
import { EVOLUTIONS } from '../../src/content/content';
import { createGame } from '../../src/sim/sim';
import { VOIE_IDS, raisonExclue, voiesStatiques, voiesVue } from '../../src/ui/voies';

const NO_DASH = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('voies d’évolution (panneau)', () => {
  it('six voies en trois paires, une par stade', () => {
    const v = voiesVue(createGame(1));
    expect(v.map((g) => g.voie)).toEqual(['stade2', 'stade3', 'stade4']);
    expect(v.every((g) => g.options.length === 2)).toBe(true);
    expect(VOIE_IDS.size).toBe(6);
    const noms = v.flatMap((g) => g.options.map((o) => o.id.replace('voie_', '')));
    expect(noms.sort()).toEqual(['bastion', 'essaim', 'mycose', 'predateur', 'ronces', 'symbiose']);
  });

  it('au départ tout est libre, sans raison', () => {
    for (const g of voiesVue(createGame(1))) {
      expect(g.choisie).toBeUndefined();
      for (const o of g.options) { expect(o.etat).toBe('libre'); expect(o.raison).toBeUndefined(); }
    }
  });

  it('une voie prise ferme l’autre, avec la raison « Incompatible avec : X. »', () => {
    const s = createGame(1);
    s.evo.done.push('voie_ronces');
    const g = voiesVue(s).find((x) => x.voie === 'stade2')!;
    expect(g.choisie).toBe('Ronces');
    expect(g.options.find((o) => o.id === 'voie_ronces')!.etat).toBe('prise');
    const m = g.options.find((o) => o.id === 'voie_mycose')!;
    expect(m.etat).toBe('exclue');
    expect(m.raison).toBe('Incompatible avec : Ronces.');
    expect(raisonExclue(s, 'voie_mycose')).toBe('Incompatible avec : Ronces.');
    expect(g.note).toMatch(/Ronces/);
    // les autres paires ne bougent pas
    expect(voiesVue(s).find((x) => x.voie === 'stade3')!.options.every((o) => o.etat === 'libre')).toBe(true);
  });

  it('la structure statique donne les mêmes paires et un titre lisible', () => {
    const st = voiesStatiques();
    expect(st.map((g) => g.ids.length)).toEqual([2, 2, 2]);
    expect(st[0].titre).toBe('Stade Racine : Ronces ou Mycose');
    for (const g of st) for (const id of g.ids) expect(EVOLUTIONS.some((e) => e.id === id && e.voie === g.voie)).toBe(true);
  });

  it('aucun tiret long dans les titres, notes et raisons', () => {
    const s = createGame(1);
    s.evo.done.push('voie_essaim');
    for (const g of voiesVue(s)) for (const t of [g.titre, g.note, ...g.options.flatMap((o) => [o.name, o.desc, o.raison ?? ''])]) expect(t).not.toMatch(NO_DASH);
  });
});
