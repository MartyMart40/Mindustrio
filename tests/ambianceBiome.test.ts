import { describe, expect, it } from 'vitest';
import {
  BRAISES_MAX, BRINS_MAX, CENDRES_MAX, LIBELLULES_MAX, braiseEn, brinEn, cendreEn, deriveVent, etatBiome, libelluleEn,
  modPos, nappeEn, nouvelEtatBiome, rafaleVent,
} from '../src/render/ambianceBiomeMath';
import type { EntreeBiome } from '../src/render/ambianceBiomeMath';

const entree = (biome: string, nuit: number, extra: Partial<EntreeBiome> = {}): EntreeBiome =>
  ({ biome, nuit, couvert: 0, meteo: undefined, meteoForce: 0, contraste: false, ...extra });

describe('ambiances de biome : intensités', () => {
  it('Terres de cendres : ciel orangé plus fort le jour, pluie et braises la nuit comme le jour', () => {
    const jour = etatBiome(entree('cendres', 0), 1, nouvelEtatBiome());
    const nuit = etatBiome(entree('cendres', 1), 1, nouvelEtatBiome());
    expect(jour.cielCendres).toBeGreaterThan(nuit.cielCendres);
    expect(nuit.cielCendres).toBeGreaterThan(0.3);
    expect(jour.pluieCendres).toBeGreaterThan(0.5);
    expect(nuit.braises).toBeGreaterThan(jour.braises);
    expect(jour.actif).toBe(true);
  });

  it('la pluie de cendres de la météo l\'épaissit', () => {
    const calme = etatBiome(entree('cendres', 0), 1, nouvelEtatBiome()).pluieCendres;
    const pluie = etatBiome(entree('cendres', 0, { meteo: 'cendres', meteoForce: 1 }), 1, nouvelEtatBiome()).pluieCendres;
    expect(pluie).toBeGreaterThan(calme);
  });

  it('banquise : le givre monte la nuit et avec le blizzard, sans dépasser 1', () => {
    const jour = etatBiome(entree('banquise', 0), 1, nouvelEtatBiome()).givre;
    const nuit = etatBiome(entree('banquise', 1), 1, nouvelEtatBiome()).givre;
    const bliz = etatBiome(entree('banquise', 1, { meteo: 'blizzard', meteoForce: 1 }), 1, nouvelEtatBiome());
    expect(jour).toBeGreaterThan(0.2);
    expect(nuit).toBeGreaterThan(jour);
    expect(bliz.givre).toBe(1);
    expect(bliz.poudrerie).toBeGreaterThan(etatBiome(entree('banquise', 1), 1, nouvelEtatBiome()).poudrerie);
  });

  it('marais : brume permanente, libellules seulement le jour et sous un ciel dégagé', () => {
    const jour = etatBiome(entree('marais', 0), 1, nouvelEtatBiome());
    const nuit = etatBiome(entree('marais', 1), 1, nouvelEtatBiome());
    expect(jour.brumeMarais).toBeGreaterThan(0.4);
    expect(nuit.brumeMarais).toBeGreaterThan(jour.brumeMarais);
    expect(jour.libellules).toBeGreaterThan(0.9);
    expect(nuit.libellules).toBe(0);
    expect(etatBiome(entree('marais', 0, { couvert: 1 }), 1, nouvelEtatBiome()).libellules).toBe(0);
  });

  it('steppe : la tempête de poussière épaissit les nappes, les boules d\'herbe roulent le jour', () => {
    const calme = etatBiome(entree('steppe', 0), 1, nouvelEtatBiome());
    const tempete = etatBiome(entree('steppe', 0, { meteo: 'poussiere', meteoForce: 1 }), 1, nouvelEtatBiome());
    expect(tempete.poussiere).toBeGreaterThan(calme.poussiere);
    expect(calme.brins).toBeGreaterThan(0.9);
    expect(etatBiome(entree('steppe', 1), 1, nouvelEtatBiome()).brins).toBe(0);
  });

  it('les autres biomes n\'ont aucune ambiance de ce genre', () => {
    for (const b of ['prairie', 'massif', 'jungle', 'volcan', 'toxique']) {
      const s = etatBiome(entree(b, 0.5), 1, nouvelEtatBiome());
      expect(s.actif).toBe(false);
      expect(s.cielCendres + s.givre + s.brumeMarais + s.poussiere + s.libellules + s.brins + s.pluieCendres).toBe(0);
    }
  });

  it('la qualité et le contraste élevé atténuent', () => {
    const plein = etatBiome(entree('banquise', 1), 1, nouvelEtatBiome()).givre;
    expect(etatBiome(entree('banquise', 1), 0.5, nouvelEtatBiome()).givre).toBeCloseTo(plein * 0.5, 6);
    expect(etatBiome(entree('banquise', 1, { contraste: true }), 1, nouvelEtatBiome()).givre).toBeLessThan(plein);
  });

  it('étéint (qualité nulle) : aucune ambiance', () => {
    expect(etatBiome(entree('cendres', 0), 0, nouvelEtatBiome()).actif).toBe(false);
  });
});

describe('vent', () => {
  it('la rafale reste entre 0 et 1 et varie', () => {
    let min = 1, max = 0;
    for (let t = 0; t < 400; t += 0.5) { const r = rafaleVent(t); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); min = Math.min(min, r); max = Math.max(max, r); }
    expect(max - min).toBeGreaterThan(0.5);
  });

  it('la dérive est continue (pas de saut entre deux images)', () => {
    let prev = deriveVent(0, 100);
    for (let t = 0.016; t < 120; t += 0.016) {
      const d = deriveVent(t, 100);
      expect(Math.abs(d - prev)).toBeLessThan(100 * 0.016 * 1.1);
      prev = d;
    }
  });

  it('modPos reste dans [0, m[', () => {
    for (const a of [-250, -1, 0, 3, 99.9, 1e5]) { const r = modPos(a, 100); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(100); }
  });
});

describe('particules sans état', () => {
  const o = new Float32Array(4);

  it('mêmes entrées, mêmes positions (déterministe)', () => {
    const a = new Float32Array(4), b = new Float32Array(4);
    cendreEn(7, 12.3, 800, 600, a); cendreEn(7, 12.3, 800, 600, b);
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('les cendres restent dans l\'écran et descendent avec le temps', () => {
    for (let i = 0; i < CENDRES_MAX; i++) {
      for (const t of [0, 5.5, 80, 1234]) {
        cendreEn(i, t, 800, 600, o);
        expect(o[0]).toBeGreaterThanOrEqual(0); expect(o[0]).toBeLessThan(800);
        expect(o[1]).toBeGreaterThanOrEqual(0); expect(o[1]).toBeLessThan(600);
      }
    }
    // petite durée : la chute est vers le bas (y augmente sauf au rebouclage)
    const a = new Float32Array(4), b = new Float32Array(4);
    cendreEn(3, 10, 800, 600, a); cendreEn(3, 10.2, 800, 600, b);
    expect(b[1] > a[1] || a[1] > 590).toBe(true);
  });

  it('les braises montent et s\'éteignent aux extrémités de leur cycle', () => {
    let monte = 0;
    for (let i = 0; i < BRAISES_MAX; i++) {
      const a = new Float32Array(4), b = new Float32Array(4);
      braiseEn(i, 20, 800, 600, a); braiseEn(i, 20.1, 800, 600, b);
      if (b[1] < a[1]) monte++;
      expect(a[2]).toBeGreaterThanOrEqual(-1); expect(a[2]).toBeLessThanOrEqual(1);
    }
    expect(monte).toBeGreaterThanOrEqual(BRAISES_MAX - 2); // (une braise peut reboucler pile à cet instant)
  });

  it('une libellule reste à moins de 3,5 tuiles de son point d\'eau, avec un cap fini', () => {
    for (let i = 0; i < LIBELLULES_MAX; i++) {
      for (let t = 0; t < 120; t += 0.37) {
        libelluleEn(i, t, 10, -4, o);
        expect(Math.abs(o[0] - 10)).toBeLessThan(3.5);
        expect(Math.abs(o[1] + 4)).toBeLessThan(2.5);
        expect(Number.isFinite(o[2])).toBe(true);
      }
    }
  });

  it('une libellule fait des haltes : sa vitesse est parfois presque nulle, parfois grande', () => {
    const a = new Float32Array(4), b = new Float32Array(4);
    let lent = 0, vite = 0;
    for (let t = 0; t < 60; t += 0.05) {
      libelluleEn(2, t, 0, 0, a); libelluleEn(2, t + 0.05, 0, 0, b);
      const v = Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05;
      if (v < 0.8) lent++; else if (v > 3) vite++;
    }
    expect(lent).toBeGreaterThan(vite);
    expect(vite).toBeGreaterThan(0);
  });

  it('une boule d\'herbe traverse de gauche à droite puis attend hors de l\'écran', () => {
    let dehors = 0, dedans = 0;
    let prevX = -1e9;
    for (let i = 0; i < BRINS_MAX; i++) {
      prevX = -1e9;
      for (let t = 0; t < 200; t += 0.5) {
        brinEn(i, t, 1000, 700, o);
        if (o[0] < -100) { dehors++; prevX = -1e9; continue; }
        dedans++;
        expect(o[0]).toBeGreaterThanOrEqual(-60); expect(o[0]).toBeLessThan(1070);
        expect(o[2]).toBeGreaterThanOrEqual(0);
        if (prevX > -1e8) expect(o[0]).toBeGreaterThan(prevX);
        prevX = o[0];
      }
    }
    expect(dehors).toBeGreaterThan(0);
    expect(dedans).toBeGreaterThan(0);
  });

  it('les nappes sont plus larges que hautes, bornées à la bande demandée, et bouclent', () => {
    for (let i = 0; i < 6; i++) {
      for (const t of [0, 10, 500]) {
        nappeEn(i, t, 1000, 600, 30, 0.5, 300, o);
        expect(o[2]).toBeGreaterThan(o[3]);
        expect(o[0]).toBeGreaterThanOrEqual(-o[2]); expect(o[0]).toBeLessThan(1000);
        expect(o[1]).toBeGreaterThanOrEqual(600 * 0.5 - 6); expect(o[1]).toBeLessThanOrEqual(600 + 6);
      }
    }
  });
});
