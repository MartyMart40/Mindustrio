import { describe, expect, it } from 'vitest';
import {
  BRAISES_MAX, BRINS_MAX, CAILLOUX_MAX, CENDRES_MAX, ETOILES_NETTES_MAX, GOUTTES_MAX, INSECTES_PAR_NUEE, LIBELLULES_MAX,
  NUEES_MAX, OISEAUX_MAX, RAPACES_MAX, VAPEURS_MAX,
  braiseEn, brinEn, cailloutEn, cendreEn, deriveVent, etatBiome, etoileNetteEn, goutteEn, insecteEn, libelluleEn,
  modPos, nappeEn, nouvelEtatBiome, oiseauEn, pulseChampi, rafaleFroideEn, rafaleVent, rapaceEn, rayonJungleEn, vapeurEn,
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
    for (const b of ['prairie', 'volcan', 'toxique']) {
      const s = etatBiome(entree(b, 0.5), 1, nouvelEtatBiome());
      expect(s.actif).toBe(false);
      expect(s.cielCendres + s.givre + s.brumeMarais + s.poussiere + s.libellules + s.brins + s.pluieCendres + s.brumeCrete + s.gouttes + s.champis).toBe(0);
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

describe('massif : intensités', () => {
  it('brume de crête permanente, bleutée la nuit ; rapaces seulement le jour ; étoiles nettes seulement la nuit', () => {
    const jour = etatBiome(entree('massif', 0), 1, nouvelEtatBiome());
    const nuit = etatBiome(entree('massif', 1), 1, nouvelEtatBiome());
    expect(jour.actif).toBe(true);
    expect(jour.brumeCrete).toBeGreaterThan(0.5);
    expect(jour.brumeBleue).toBe(0);
    expect(nuit.brumeBleue).toBeGreaterThan(0.9);
    expect(jour.rapaces).toBeGreaterThan(0.9);
    expect(nuit.rapaces).toBe(0);
    expect(jour.etoilesNettes).toBe(0);
    expect(nuit.etoilesNettes).toBeGreaterThan(0.9);
    expect(jour.eboulis).toBeGreaterThan(0.9);
    expect(jour.ventFroid).toBeGreaterThan(0.4);
  });

  it('un ciel couvert voile rapaces et étoiles', () => {
    expect(etatBiome(entree('massif', 0, { couvert: 1 }), 1, nouvelEtatBiome()).rapaces).toBeLessThan(0.5);
    expect(etatBiome(entree('massif', 1, { couvert: 1 }), 1, nouvelEtatBiome()).etoilesNettes).toBe(0);
  });

  it('qualité Moyenne = moitié, contraste élevé atténue, qualité nulle éteint', () => {
    const plein = etatBiome(entree('massif', 0), 1, nouvelEtatBiome()).brumeCrete;
    expect(etatBiome(entree('massif', 0), 0.5, nouvelEtatBiome()).brumeCrete).toBeCloseTo(plein * 0.5, 6);
    expect(etatBiome(entree('massif', 0, { contraste: true }), 1, nouvelEtatBiome()).brumeCrete).toBeLessThan(plein);
    expect(etatBiome(entree('massif', 0), 0, nouvelEtatBiome()).actif).toBe(false);
  });
});

describe('jungle : intensités', () => {
  it('le jour : rayons, insectes, oiseaux, vapeur et gouttes ; pas de champignons ni de lucioles en plus', () => {
    const s = etatBiome(entree('jungle', 0), 1, nouvelEtatBiome());
    expect(s.actif).toBe(true);
    expect(s.gouttes).toBeGreaterThan(0.4);
    expect(s.rayonsJungle).toBeGreaterThan(0.9);
    expect(s.insectes).toBeGreaterThan(0.9);
    expect(s.oiseaux).toBeGreaterThan(0.9);
    expect(s.vapeur).toBeGreaterThan(0.4);
    expect(s.champis).toBe(0);
    expect(s.luciolesPlus).toBe(0);
  });

  it('la nuit : plus de rayons ni d\'oiseaux, champignons et lucioles renforcées', () => {
    const s = etatBiome(entree('jungle', 1), 1, nouvelEtatBiome());
    expect(s.rayonsJungle).toBe(0);
    expect(s.oiseaux).toBe(0);
    expect(s.insectes).toBeLessThan(0.5);
    expect(s.champis).toBeGreaterThan(0.9);
    expect(s.luciolesPlus).toBeGreaterThan(0.9);
  });

  it('l\'orage épaissit les gouttes et masque les rayons', () => {
    const calme = etatBiome(entree('jungle', 0), 1, nouvelEtatBiome());
    const orage = etatBiome(entree('jungle', 0, { meteo: 'orage', meteoForce: 1, couvert: 1 }), 1, nouvelEtatBiome());
    expect(orage.gouttes).toBeGreaterThan(calme.gouttes);
    expect(orage.rayonsJungle).toBeLessThan(calme.rayonsJungle * 0.3);
  });

  it('qualité Moyenne = moitié, contraste élevé atténue, qualité nulle éteint', () => {
    const plein = etatBiome(entree('jungle', 1), 1, nouvelEtatBiome());
    const moitie = etatBiome(entree('jungle', 1), 0.5, nouvelEtatBiome());
    expect(moitie.champis).toBeCloseTo(plein.champis * 0.5, 6);
    expect(etatBiome(entree('jungle', 1, { contraste: true }), 1, nouvelEtatBiome()).champis).toBeLessThan(plein.champis);
    expect(etatBiome(entree('jungle', 0), 0, nouvelEtatBiome()).actif).toBe(false);
  });

  it('les champs de massif et de jungle restent à zéro ailleurs', () => {
    for (const b of ['cendres', 'banquise', 'marais', 'steppe']) {
      const s = etatBiome(entree(b, 0.5), 1, nouvelEtatBiome());
      expect(s.brumeCrete + s.rapaces + s.eboulis + s.ventFroid + s.etoilesNettes).toBe(0);
      expect(s.gouttes + s.rayonsJungle + s.insectes + s.oiseaux + s.vapeur + s.champis + s.luciolesPlus).toBe(0);
    }
  });
});

describe('massif : particules sans état', () => {
  const o = new Float32Array(4);

  it('un rapace tourne en cercles : il reste dans la partie haute et finit par repasser au même endroit', () => {
    for (let i = 0; i < RAPACES_MAX; i++) {
      for (let t = 0; t < 200; t += 3.1) {
        rapaceEn(i, t, 1000, 700, o);
        expect(o[0]).toBeGreaterThan(-100); expect(o[0]).toBeLessThan(1100);
        expect(o[1]).toBeGreaterThan(0); expect(o[1]).toBeLessThan(700 * 0.6);
        expect(Number.isFinite(o[2])).toBe(true);
        expect(o[3]).toBeGreaterThan(10);
      }
    }
    const a = new Float32Array(4), b = new Float32Array(4);
    rapaceEn(0, 10, 1000, 700, a);
    let dmin = 1e9;
    for (let t = 25; t < 120; t += 0.1) { rapaceEn(0, t, 1000, 700, b); dmin = Math.min(dmin, Math.hypot(b[0] - a[0], b[1] - a[1])); }
    expect(dmin).toBeLessThan(40);
  });

  it('un caillou ne roule que rarement et brièvement, vers le bas, puis disparaît', () => {
    let actif = 0, total = 0;
    for (let i = 0; i < CAILLOUX_MAX; i++) {
      let dyPrev = -1;
      for (let t = 0; t < 400; t += 0.1) {
        const rang = cailloutEn(i, t, o);
        total++;
        expect(rang).toBeGreaterThanOrEqual(0); expect(rang).toBeLessThan(1);
        expect(o[3]).toBeGreaterThanOrEqual(0); expect(o[3]).toBeLessThanOrEqual(1);
        if (o[3] > 0.01) { actif++; expect(o[1]).toBeGreaterThanOrEqual(dyPrev - 1e-6); dyPrev = o[1]; } else dyPrev = -1;
        expect(o[2]).toBeGreaterThanOrEqual(0);
      }
    }
    expect(actif).toBeGreaterThan(0);
    expect(actif / total).toBeLessThan(0.2);
  });

  it('les rafales froides restent dans l\'écran élargi et bouclent', () => {
    for (let i = 0; i < 4; i++) {
      for (const t of [0, 7, 300]) {
        rafaleFroideEn(i, t, 1000, 600, o);
        expect(o[0]).toBeGreaterThanOrEqual(-o[2]); expect(o[0]).toBeLessThan(1000);
        expect(o[1]).toBeGreaterThan(0); expect(o[1]).toBeLessThan(600 * 1.05);
      }
    }
  });

  it('les étoiles nettes restent dans le haut de l\'écran, avec un éclat borné', () => {
    for (let i = 0; i < ETOILES_NETTES_MAX; i++) {
      for (const t of [0, 13.3]) {
        etoileNetteEn(i, t, 1000, 600, o);
        expect(o[0]).toBeGreaterThanOrEqual(0); expect(o[0]).toBeLessThanOrEqual(1000);
        expect(o[1]).toBeGreaterThanOrEqual(0); expect(o[1]).toBeLessThanOrEqual(600 * 0.55);
        expect(o[2]).toBeGreaterThan(0.3); expect(o[2]).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('jungle : particules sans état', () => {
  const o = new Float32Array(4);

  it('une goutte tombe puis éclabousse sur place, et reste dans l\'écran', () => {
    let tombe = 0, splash = 0;
    for (let i = 0; i < GOUTTES_MAX; i++) {
      for (let t = 0; t < 30; t += 0.11) {
        goutteEn(i, t, 900, 600, o);
        expect(o[0]).toBeGreaterThanOrEqual(0); expect(o[0]).toBeLessThanOrEqual(900);
        expect(o[3]).toBeGreaterThanOrEqual(0); expect(o[3]).toBeLessThanOrEqual(1);
        if (o[2] < 0) tombe++; else { splash++; expect(o[2]).toBeLessThanOrEqual(1); expect(o[1]).toBeLessThanOrEqual(600); }
      }
    }
    expect(tombe).toBeGreaterThan(0);
    expect(splash).toBeGreaterThan(0);
  });

  it('une goutte qui tombe descend à chaque image', () => {
    const a = new Float32Array(4), b = new Float32Array(4);
    let verifs = 0;
    for (let i = 0; i < GOUTTES_MAX; i++) {
      for (let t = 0; t < 30; t += 0.01) {
        goutteEn(i, t, 900, 600, a); goutteEn(i, t + 0.01, 900, 600, b);
        if (a[2] < 0 && b[2] < 0 && a[0] === b[0]) { expect(b[1]).toBeGreaterThan(a[1]); verifs++; }
      }
    }
    expect(verifs).toBeGreaterThan(100);
  });

  it('les rayons sont bornés et respirent', () => {
    let min = 1, max = 0;
    for (let i = 0; i < 5; i++) {
      for (let t = 0; t < 200; t += 1.3) {
        rayonJungleEn(i, t, 1000, 600, o);
        expect(o[1]).toBeGreaterThan(20); expect(o[3]).toBeGreaterThan(400);
        expect(o[2]).toBeGreaterThanOrEqual(0); expect(o[2]).toBeLessThanOrEqual(1);
        min = Math.min(min, o[2]); max = Math.max(max, o[2]);
      }
    }
    expect(max - min).toBeGreaterThan(0.4);
  });

  it('une nuée reste groupée autour de son centre qui dérive', () => {
    for (let k = 0; k < NUEES_MAX; k++) {
      for (const t of [0, 17.7, 90]) {
        let sx = 0, sy = 0;
        for (let j = 0; j < INSECTES_PAR_NUEE; j++) { insecteEn(k, j, t, 1000, 600, o); sx += o[0]; sy += o[1]; }
        sx /= INSECTES_PAR_NUEE; sy /= INSECTES_PAR_NUEE;
        for (let j = 0; j < INSECTES_PAR_NUEE; j++) {
          insecteEn(k, j, t, 1000, 600, o);
          expect(Math.hypot(o[0] - sx, o[1] - sy)).toBeLessThan(80);
        }
      }
    }
  });

  it('un oiseau traverse parfois l\'écran dans un sens ou dans l\'autre, sans jamais reculer, puis disparaît', () => {
    let vol = 0, repos = 0, droite = 0, gauche = 0;
    for (let i = 0; i < OISEAUX_MAX; i++) {
      let prev: number | null = null;
      for (let t = 0; t < 400; t += 0.25) {
        oiseauEn(i, t, 1000, 600, o);
        if (o[0] < -500) { repos++; prev = null; continue; }
        vol++;
        expect(o[0]).toBeGreaterThanOrEqual(-60); expect(o[0]).toBeLessThanOrEqual(1060);
        expect(Math.abs(o[2])).toBeLessThanOrEqual(1);
        if (prev !== null) { if (o[3] > 0) { expect(o[0]).toBeGreaterThan(prev); droite++; } else { expect(o[0]).toBeLessThan(prev); gauche++; } }
        prev = o[0];
      }
    }
    expect(vol).toBeGreaterThan(0);
    expect(repos).toBeGreaterThan(vol * 2);
    expect(droite + gauche).toBeGreaterThan(0);
  });

  it('la vapeur monte en s\'élargissant et s\'efface aux extrémités de son cycle', () => {
    for (let i = 0; i < VAPEURS_MAX; i++) {
      for (let t = 0; t < 40; t += 0.5) {
        vapeurEn(i, t, 900, 600, o);
        expect(o[3]).toBeGreaterThanOrEqual(0); expect(o[3]).toBeLessThanOrEqual(1);
        expect(o[2]).toBeGreaterThanOrEqual(36); expect(o[2]).toBeLessThanOrEqual(106);
        expect(o[1]).toBeLessThan(600 * 1.03); expect(o[1]).toBeGreaterThan(600 * 0.4);
      }
    }
    const a = new Float32Array(4), b = new Float32Array(4);
    vapeurEn(0, 20, 900, 600, a); vapeurEn(0, 20.5, 900, 600, b);
    expect(b[1] < a[1] || a[3] < 0.2).toBe(true);
  });

  it('la pulsation des champignons est bornée 0..1 et varie', () => {
    let min = 1, max = 0;
    for (let i = 0; i < 16; i++) for (let t = 0; t < 60; t += 0.7) { const p = pulseChampi(i, t); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); min = Math.min(min, p); max = Math.max(max, p); }
    expect(max - min).toBeGreaterThan(0.8);
  });

  it('même instant, mêmes positions (déterminisme)', () => {
    const a = new Float32Array(4), b = new Float32Array(4);
    goutteEn(5, 7.7, 800, 600, a); goutteEn(5, 7.7, 800, 600, b);
    expect(Array.from(a)).toEqual(Array.from(b));
    rapaceEn(1, 33.3, 800, 600, a); rapaceEn(1, 33.3, 800, 600, b);
    expect(Array.from(a)).toEqual(Array.from(b));
  });
});
