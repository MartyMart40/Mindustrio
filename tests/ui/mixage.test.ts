import { describe, expect, it } from 'vitest';
import { ECHELLE_SFX, PARTS_TONNERRE, PIC_ASSAUT, PIC_TONNERRE, SONS_ALERTE, SONS_FREQUENTS, echelleSfx } from '../../src/ui/mixage';
import { GAIN_BUS, GAIN_STADE } from '../../src/ui/musique';
import { GAIN_COUCHE, niveauCouche } from '../../src/ui/musiqueAssaut';
import { delaiTonnerre, gainsMeteo, niveauTonnerre } from '../../src/ui/ambianceMath';

describe('mixage des bruitages', () => {
  it('un nom inconnu vaut 1 et les facteurs restent bornés', () => {
    expect(echelleSfx('inconnu')).toBe(1);
    for (const k of Object.keys(ECHELLE_SFX)) {
      const v = echelleSfx(k);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThanOrEqual(4);
    }
  });
  it('les bruitages fréquents ne sont jamais amplifiés', () => {
    for (const n of SONS_FREQUENTS) expect(echelleSfx(n)).toBeLessThanOrEqual(1);
  });
  it('les alertes ne sont jamais atténuées', () => {
    for (const n of SONS_ALERTE) expect(echelleSfx(n)).toBeGreaterThanOrEqual(1);
  });
});

describe('niveaux de la musique et de l\'ambiance', () => {
  it('la musique reste bien sous le plafond des bruitages', () => {
    expect(GAIN_BUS).toBeGreaterThan(0);
    expect(GAIN_BUS).toBeLessThanOrEqual(0.1);
  });
  it('aucune voix de stade ne dépasse la basse de la partition', () => {
    for (const v of Object.values(GAIN_STADE)) expect(v).toBeLessThanOrEqual(0.32);
  });
  it('la couche d\'assaut reste audible mais plafonnée', () => {
    expect(GAIN_COUCHE).toBeGreaterThan(0.3);
    expect(GAIN_COUCHE).toBeLessThanOrEqual(1);
    expect(niveauCouche(1, 1)).toBe(GAIN_COUCHE);
  });
  it('la pluie n\'est pas plus forte que le vent', () => {
    expect(gainsMeteo('crue', 1).pluie).toBeLessThanOrEqual(gainsMeteo('poussiere', 1).vent);
  });
});

describe('tonnerre de l\'orage', () => {
  it('reste sous l\'alerte d\'assaut en niveau, même tout près et au curseur maximal', () => {
    const pic = PIC_TONNERRE * echelleSfx('tonnerre') * niveauTonnerre(0);
    expect(pic).toBeLessThan(PIC_ASSAUT * echelleSfx('assaut'));
    expect(pic).toBeLessThan(PIC_ASSAUT * 0.9);
    expect(PARTS_TONNERRE.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1);
  });
  it('compte parmi les bruitages fréquents : jamais amplifié', () => {
    expect(SONS_FREQUENTS).toContain('tonnerre');
    expect(echelleSfx('tonnerre')).toBeLessThanOrEqual(1);
    expect(echelleSfx('tonnerre')).toBeGreaterThan(0);
  });
  it('la pluie d\'orage reste sous le vent de la tempête', () => {
    expect(gainsMeteo('orage', 1).pluie).toBeLessThanOrEqual(gainsMeteo('poussiere', 1).vent);
    expect(gainsMeteo('orage', 1).pluie).toBeGreaterThan(gainsMeteo('crue', 1).pluie);
    expect(gainsMeteo('orage', 0)).toEqual({ vent: 0, sable: 0, grondement: 0, pluie: 0 });
  });
});

describe('délai et niveau du tonnerre selon la distance', () => {
  it('le délai croît avec la distance, borné', () => {
    expect(delaiTonnerre(0)).toBeGreaterThan(0);
    expect(delaiTonnerre(5)).toBeLessThan(delaiTonnerre(20));
    expect(delaiTonnerre(20)).toBeLessThan(delaiTonnerre(40));
    expect(delaiTonnerre(1e6)).toBe(3.5);
    expect(delaiTonnerre(Number.NaN)).toBe(3.5);
  });
  it('le niveau baisse avec la distance mais ne tombe jamais à zéro', () => {
    expect(niveauTonnerre(0)).toBe(1);
    expect(niveauTonnerre(10)).toBeGreaterThan(niveauTonnerre(30));
    expect(niveauTonnerre(1e6)).toBe(0.25);
    expect(niveauTonnerre(Number.NaN)).toBe(0.25);
  });
});
