/** Bilan de planète : pas de ligne absurde, médailles selon leurs règles, pas de tiret long. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { TPS } from '../../src/sim/types';
import { MEDAILLES, planetReport } from '../../src/ui/bilan';

const NO_DASH = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const texts = (b: ReturnType<typeof planetReport>): string[] => [b.titre, ...b.lignes.flatMap((l) => [l.k, l.v]), ...b.medailles];

describe('bilan de planète', () => {
  it('sur une partie neuve : aucune ligne absurde, pas de NaN, pas de médaille', () => {
    const b = planetReport(createGame(1));
    expect(b.titre).toMatch(/^Planète 1/);
    expect(b.lignes.some((l) => l.k === 'Durée')).toBe(true);
    for (const t of texts(b)) { expect(t).not.toMatch(/NaN|undefined|Infinity/); expect(t).not.toMatch(NO_DASH); }
    for (const l of b.lignes) if (l.n !== undefined) expect(Number.isFinite(l.n)).toBe(true);
    expect(b.lignes.some((l) => l.k === 'Humains tués')).toBe(false);
    expect(b.medailles).toEqual([]);
  });

  it('avec des statistiques fixées à la main', () => {
    const s = createGame(1);
    s.tick = 60 * 60 * TPS;
    s.waves.number = 13;
    s.evo.stage = 3;
    s.stats.humansKilled = 640;
    s.stats.animalsEaten = 12;
    s.stats.outpostsDestroyed = 4;
    s.stats.segmentsGrown = 2500;
    s.stats.absorbed.biomasse = 12000;
    const b = planetReport(s);
    const get = (k: string) => b.lignes.find((l) => l.k === k);
    expect(get('Humains tués')?.n).toBe(640);
    expect(get('Assauts repoussés')?.n).toBe(12);
    expect(get('Stade atteint')?.v).toBe('Ganglion');
    expect(get('Matière absorbée')?.n).toBe(12000);
    expect(get('Animaux dévorés')?.n).toBe(12);
    expect(b.medailles).toEqual(['Éclair', 'Carnassier']);
    for (const t of texts(b)) expect(t).not.toMatch(NO_DASH);
  });

  it('les médailles suivent leurs seuils', () => {
    const s = createGame(1);
    s.tick = MEDAILLES.eclairSecondes * TPS;
    expect(planetReport(s).medailles).not.toContain('Éclair');
    s.tick = MEDAILLES.eclairSecondes * TPS - TPS;
    expect(planetReport(s).medailles).toContain('Éclair');
    s.stats.humansKilled = MEDAILLES.carnassier;
    expect(planetReport(s).medailles).not.toContain('Carnassier');
    s.stats.humansKilled = MEDAILLES.carnassier + 1;
    expect(planetReport(s).medailles).toContain('Carnassier');
    s.stats.animalsEaten = MEDAILLES.glouton + 1;
    expect(planetReport(s).medailles).toContain('Glouton');
  });

  it('l’héritage emporté apparaît en une ligne courte, sans tiret long', () => {
    const s = createGame(1);
    s.evo.done.push('sucs_gastriques', 'metabolisme', 'regeneration');
    const l = planetReport(s).lignes.find((x) => x.k === 'Héritage emporté');
    expect(l?.v).toBe('Sucs gastriques, Métabolisme économe et 1 autre');
    expect(l?.v).not.toMatch(NO_DASH);
    expect(planetReport(createGame(1)).lignes.some((x) => x.k === 'Héritage emporté')).toBe(false);
  });
});
