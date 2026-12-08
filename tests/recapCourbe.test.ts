// Logique pure du récapitulatif : relevés, sous-échantillonnage borné, texte alternatif de la courbe.
import { describe, expect, it } from 'vitest';
import { MAX_RELEVES, PAS_INITIAL, compterAssauts, journalVide, maxReleves, relever, resumeCourbeTexte } from '../src/ui/recapPlanete';
import type { Evt } from '../src/ui/recapPlanete';

const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');

describe('relevés', () => {
  it('un relevé par pas de 10 s, pas avant', () => {
    const j = journalVide('1:1');
    expect(relever(j, 0, 5, 0)).toBe(true);
    expect(relever(j, 4, 6, 0)).toBe(false);
    expect(relever(j, PAS_INITIAL, 9, 1)).toBe(true);
    expect(j.pts).toEqual([0, 5, 0, 10, 9, 1]);
  });
  it('reste borné et double le pas quand il est plein, en gardant le début', () => {
    const j = journalVide('1:1');
    let t = 0;
    for (let i = 0; i < MAX_RELEVES * 6; i++) { relever(j, t, t, 0); t += 10; }
    expect(j.pts.length / 3).toBeLessThanOrEqual(MAX_RELEVES);
    expect(j.pas).toBeGreaterThan(PAS_INITIAL);
    expect(j.pts[0]).toBe(0);
    for (let i = 3; i < j.pts.length; i += 3) expect(j.pts[i]).toBeGreaterThan(j.pts[i - 3]);
  });
});

describe('texte alternatif', () => {
  const evts: Evt[] = [{ t: 50, k: 'assaut', n: 1 }, { t: 90, k: 'assaut', n: 2 }, { t: 100, k: 'nuit' }];
  const pts = [0, 10, 0, 10, 300, 1, 20, 120, 2];
  it('compte les assauts et le maximum', () => {
    expect(compterAssauts(evts)).toBe(2);
    expect(maxReleves(pts, 1)).toBe(300);
  });
  it('résume maximum, fin et assauts', () => {
    const t = resumeCourbeTexte('Biomasse absorbée', pts, evts);
    expect(t).toBe('Biomasse absorbée au fil du temps : maximum 300, 120 à la fin, 2 assauts.');
    expect(TIRET.test(t)).toBe(false);
  });
  it('singulier et partie trop courte', () => {
    expect(resumeCourbeTexte('B', pts, [evts[0]])).toContain('1 assaut.');
    expect(resumeCourbeTexte('B', [0, 1, 0], [])).toBe('B : pas assez de relevés.');
  });
});
