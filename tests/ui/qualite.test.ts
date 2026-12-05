import { describe, expect, it } from 'vitest';
import { QUALITY, fxSettings, normFx, normQuality, plafondDensite, qualitySettings } from '../../src/ui/qualite';
import { PREFS, defaultPref } from '../../src/ui/confort';

describe('qualité graphique', () => {
  it('Auto suit le cran adaptatif', () => {
    expect(qualitySettings('auto', 0)).toEqual({ resolution: 1, lowDetail: false, auto: true });
    expect(qualitySettings('auto', 1)).toEqual({ resolution: 1, lowDetail: true, auto: true });
    expect(qualitySettings('auto', 4)).toEqual({ resolution: 0.5, lowDetail: true, auto: true });
  });
  it('Auto borne le cran', () => {
    expect(qualitySettings('auto', 99).resolution).toBe(QUALITY[QUALITY.length - 1]);
    expect(qualitySettings('auto', -3).resolution).toBe(1);
    expect(qualitySettings('auto', Number.NaN).lowDetail).toBe(false);
  });
  it('Haute est fixe et pleine', () => {
    for (const q of [0, 2, 4]) expect(qualitySettings('haute', q)).toEqual({ resolution: 1, lowDetail: false, auto: false });
  });
  it('Moyenne et Basse sont fixes et simplifiées', () => {
    expect(qualitySettings('moyenne', 0)).toEqual({ resolution: 0.8, lowDetail: true, auto: false });
    expect(qualitySettings('basse', 0)).toEqual({ resolution: 0.5, lowDetail: true, auto: false });
  });
  it('une valeur inconnue retombe sur Auto', () => {
    expect(normQuality('zzz')).toBe('auto');
    expect(qualitySettings('zzz', 0).auto).toBe(true);
  });
});

describe('effets', () => {
  it('Complets garde tout', () => {
    expect(fxSettings('complets', 'auto')).toEqual({ particleLevel: 0, haze: true, calm: false });
  });
  it('Réduits coupe la brume et calme les animations', () => {
    expect(fxSettings('reduits', 'auto')).toEqual({ particleLevel: 1, haze: false, calm: true });
  });
  it('Basse allège les particules', () => {
    expect(fxSettings('complets', 'basse').particleLevel).toBe(1);
    expect(fxSettings('reduits', 'basse').particleLevel).toBe(2);
  });
  it('valeur inconnue : Complets', () => { expect(normFx('x')).toBe('complets'); });
});

describe('préférences', () => {
  it('qualité et effets existent, par défaut Auto et Complets', () => {
    expect(PREFS.some((p) => p.key === 'qualite')).toBe(true);
    expect(PREFS.some((p) => p.key === 'effets')).toBe(true);
    expect(defaultPref('qualite', true)).toBe('auto');
    expect(defaultPref('effets', false)).toBe('complets');
  });
});

describe('plafond de densité de pixels', () => {
  it('Haute est plafonnée à 1,75, les autres à 2', () => {
    expect(plafondDensite('haute')).toBe(1.75);
    for (const q of ['auto', 'moyenne', 'basse', 'zzz']) expect(plafondDensite(q)).toBe(2);
  });
});
