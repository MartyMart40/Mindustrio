import { describe, expect, it } from 'vitest';
import { ECHELLE_SFX, SONS_ALERTE, SONS_FREQUENTS, echelleSfx } from '../../src/ui/mixage';
import { GAIN_BUS, GAIN_STADE } from '../../src/ui/musique';
import { GAIN_COUCHE, niveauCouche } from '../../src/ui/musiqueAssaut';
import { gainsMeteo } from '../../src/ui/ambianceMath';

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
