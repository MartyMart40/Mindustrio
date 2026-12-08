import { describe, expect, it } from 'vitest';
import { MSG_ANNULE, MSG_COPIE, MSG_PARTAGE, MSG_ZONE, choisirMoyen, partagerTexte } from '../src/ui/partage';
import { construireRecap, journalVide, resumeTexte } from '../src/ui/recapPlanete';
import { texteDePartage } from '../src/sim/defi';

/** demi-cadratin et cadratin, construits par code pour ne pas écrire ces caractères */
const LONGS = String.fromCharCode(0x2013, 0x2014);
const refus = (nom: string) => () => Promise.reject(Object.assign(new Error('x'), { name: nom }));

describe('choix du moyen de partage', () => {
  it('privilégie la feuille de partage, puis le presse-papiers, puis la zone de texte', () => {
    expect(choisirMoyen({ partage: true, presse: true })).toBe('partage');
    expect(choisirMoyen({ partage: false, presse: true })).toBe('presse-papiers');
    expect(choisirMoyen({ partage: false, presse: false })).toBe('zone');
  });
});

describe('partagerTexte', () => {
  it('partage via la feuille système', async () => {
    const vus: string[] = [];
    const r = await partagerTexte('T', 'abc', { partager: (d) => { vus.push(d.text); return Promise.resolve(); } });
    expect(r).toEqual({ issue: 'partage', message: MSG_PARTAGE });
    expect(vus).toEqual(['abc']);
  });
  it('annulation par le joueur : message clair, aucune copie forcée', async () => {
    let copie = false;
    const r = await partagerTexte('T', 'abc', { partager: refus('AbortError'), ecrire: () => { copie = true; return Promise.resolve(); } });
    expect(r).toEqual({ issue: 'annule', message: MSG_ANNULE });
    expect(copie).toBe(false);
  });
  it('feuille refusée : repli sur le presse-papiers', async () => {
    const r = await partagerTexte('T', 'abc', { partager: refus('NotAllowedError'), ecrire: () => Promise.resolve() });
    expect(r).toEqual({ issue: 'copie', message: MSG_COPIE });
  });
  it('sans feuille : presse-papiers', async () => {
    expect((await partagerTexte('T', 'abc', { ecrire: () => Promise.resolve() })).issue).toBe('copie');
  });
  it('presse-papiers refusé : ancienne méthode, puis zone de texte', async () => {
    const ecrire = refus('NotAllowedError');
    expect((await partagerTexte('T', 'abc', { ecrire, copierAncien: () => true })).issue).toBe('copie');
    expect(await partagerTexte('T', 'abc', { ecrire, copierAncien: () => false })).toEqual({ issue: 'zone', message: MSG_ZONE });
    expect((await partagerTexte('T', 'abc', { ecrire, copierAncien: () => { throw new Error('x'); } })).issue).toBe('zone');
  });
  it('rien de disponible : zone de texte', async () => {
    expect((await partagerTexte('T', 'abc', {})).issue).toBe('zone');
  });
  it('les messages sont en français correct, sans tiret long', () => {
    for (const m of [MSG_PARTAGE, MSG_COPIE, MSG_ANNULE, MSG_ZONE]) expect(m).not.toMatch(new RegExp("[" + LONGS + "]|undefined"));
  });
});

describe('textes partagés', () => {
  const recap = construireRecap({
    planete: 3, biome: 'Marais', tics: 36000, tps: 20, assauts: 12, tues: 1234, bastions: 4, bastionsTotal: 5, biomasse: 1234567,
    journal: journalVide('x'), record: undefined,
  });
  it('récap : nombres à la française, pas de undefined ni de tiret long, longueur raisonnable', () => {
    const t = resumeTexte(recap);
    expect(t).toContain('Voracine : planète 3 conquise (Marais)');
    expect(t).toContain('Biomasse absorbée : 1 234 567');
    expect(t).not.toMatch(new RegExp("undefined|NaN|[" + LONGS + "]"));
    expect(t.length).toBeLessThan(900);
  });
  it('défi : espaces de milliers, sans tiret long', () => {
    const t = texteDePartage('2026-12-06', 'Terre riche', 48210);
    expect(t).toBe('Voracine, défi du 2026-12-06 (Terre riche) : 48 210 points');
    expect(t).not.toMatch(new RegExp("[" + LONGS + "]"));
  });
});
