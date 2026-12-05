import { describe, expect, it } from 'vitest';
import { AMBIANCE_MAX, detailAnime, detailFixe, eclatLucioles, eclatPapillons, forceVent, reglagesAmbiance, retenu } from '../../src/render/ambiance';
import { hash2 } from '../../src/render/terrain';

const BIOMES = ['prairie', 'marais', 'steppe', 'massif', 'jungle', 'cendres', 'banquise'];

describe('reglagesAmbiance', () => {
  it('pleine densité en Haute avec effets complets', () => {
    const r = reglagesAmbiance('haute', 'complets', false, false, true);
    expect(r).toEqual({ anim: true, densite: 1, max: AMBIANCE_MAX, jourNuit: true });
  });
  it('coupe les animations en Effets réduits et en mouvement réduit', () => {
    for (const r of [reglagesAmbiance('haute', 'reduits', false, false, true), reglagesAmbiance('haute', 'complets', true, false, true)]) {
      expect(r.anim).toBe(false);
      expect(r.max).toBe(0);
      expect(r.densite).toBe(0);
    }
  });
  it('diminue la densité en Basse et en Moyenne', () => {
    const haute = reglagesAmbiance('haute', 'complets', false, false, true);
    const moy = reglagesAmbiance('moyenne', 'complets', false, true, true);
    const basse = reglagesAmbiance('basse', 'complets', false, true, true);
    expect(basse.densite).toBeLessThan(moy.densite);
    expect(moy.densite).toBeLessThan(haute.densite);
    expect(basse.max).toBeLessThan(moy.max);
  });
  it('en Auto, le mode simplifié réduit la densité', () => {
    expect(reglagesAmbiance('auto', 'complets', false, true, true).densite).toBeLessThan(reglagesAmbiance('auto', 'complets', false, false, true).densite);
  });
});

describe('retenu', () => {
  it('garde une part proportionnelle à la densité', () => {
    let n = 0;
    for (let i = 0; i < 2000; i++) if (retenu(hash2(i, 3, 96), 0.45)) n++;
    expect(n / 2000).toBeGreaterThan(0.4);
    expect(n / 2000).toBeLessThan(0.5);
    expect(retenu(0.99, 1)).toBe(true);
    expect(retenu(0, 0)).toBe(false);
  });
});

describe('vent et cycle', () => {
  it('le vent triple en pleine tempête de poussière', () => {
    expect(forceVent(false, 1)).toBe(1);
    expect(forceVent(true, 0)).toBe(1);
    expect(forceVent(true, 1)).toBe(3);
    expect(forceVent(true, 7)).toBe(3);
  });
  it('lucioles la nuit, papillons le jour', () => {
    expect(eclatLucioles(0)).toBe(0);
    expect(eclatLucioles(1)).toBe(1);
    expect(eclatPapillons(0)).toBe(1);
    expect(eclatPapillons(1)).toBe(0);
  });
});

describe('detailAnime', () => {
  const compte = (biome: string, terrain: number, rive = false): Record<string, number> => {
    const n: Record<string, number> = {};
    for (let i = 0; i < 6000; i++) {
      const k = detailAnime(biome, terrain, hash2(i, 5, 91), rive);
      if (k) n[k] = (n[k] ?? 0) + 1;
    }
    return n;
  };
  it('est déterministe', () => {
    for (const b of BIOMES) for (let i = 0; i < 50; i++) expect(detailAnime(b, 0, hash2(i, 1, 91), false)).toBe(detailAnime(b, 0, hash2(i, 1, 91), false));
  });
  it('lucioles seulement en prairie et en jungle', () => {
    expect(compte('prairie', 0).luciole).toBeGreaterThan(0);
    expect(compte('jungle', 0).luciole).toBeGreaterThan(0);
    for (const b of ['marais', 'steppe', 'massif', 'cendres']) expect(compte(b, 0).luciole).toBeUndefined();
  });
  it('bulles dans le marais, braises dans les cendres, poussière dans la steppe', () => {
    expect(compte('marais', 2).bulle).toBeGreaterThan(0);
    expect(compte('cendres', 0).braise).toBeGreaterThan(0);
    expect(compte('cendres', 0).fumee).toBeGreaterThan(0);
    expect(compte('steppe', 0).poussiere).toBeGreaterThan(0);
    expect(compte('prairie', 0).braise).toBeUndefined();
  });
  it('rides au bord de l\'eau plus fréquentes qu\'au large, jamais sur la roche', () => {
    expect(compte('prairie', 2, true).onde).toBeGreaterThan((compte('prairie', 2, false).onde ?? 0) * 3);
    for (const b of BIOMES) expect(compte(b, 1)).toEqual({});
  });
  it('la part de tuiles avec détail reste faible', () => {
    for (const b of BIOMES) {
      const total = Object.values(compte(b, 0)).reduce((a, c) => a + c, 0);
      expect(total / 6000).toBeLessThan(0.15);
    }
  });
  it('biome inconnu : comme la prairie', () => {
    expect(detailAnime('inconnu', 0, 0.001, false)).toBe(detailAnime('prairie', 0, 0.001, false));
  });
});

describe('detailFixe', () => {
  it('lichens et cailloux sur le massif seulement', () => {
    let l = 0, c = 0;
    for (let i = 0; i < 3000; i++) {
      const k = detailFixe('massif', 0, hash2(i, 2, 93));
      if (k === 'lichen') l++;
      if (k === 'caillou') c++;
    }
    expect(l).toBeGreaterThan(0);
    expect(c).toBeGreaterThan(0);
    expect(detailFixe('prairie', 0, 0.01)).toBeNull();
    expect(detailFixe('massif', 2, 0.01)).toBeNull();
  });
  it('nénuphars sur l\'eau du marais', () => {
    expect(detailFixe('marais', 2, 0.01)).toBe('nenuphar');
    expect(detailFixe('marais', 0, 0.01)).toBeNull();
  });
});
