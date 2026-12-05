import { describe, expect, it } from 'vitest';
import {
  FPS_FOND, PERIODE_CERVEAU, T_FIXE, avanceeTentacule, battement, creerDecor, doitAnimer, instantDessin, xBibitte,
} from '../../src/ui/ecranTitre';
import {
  CHRONO, CHRONO_REDUIT, TAP_DELAI, apresTap, chrono, contamination, etape, opaciteArrivee,
} from '../../src/ui/sequenceMonde';

describe('fond de l\'écran titre', () => {
  it('le battement reste entre 0 et 1 et se répète à chaque période', () => {
    for (let t = 0; t < 20; t += 0.07) {
      const b = battement(t);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
      expect(battement(t + PERIODE_CERVEAU)).toBeCloseTo(b, 6);
    }
    expect(battement(0.12 * PERIODE_CERVEAU)).toBeGreaterThan(0.9);
  });

  it('l\'animation s\'arrête en effets réduits, onglet caché ou écran quitté', () => {
    expect(doitAnimer(false, true, false)).toBe(true);
    expect(doitAnimer(true, true, false)).toBe(false);
    expect(doitAnimer(false, false, false)).toBe(false);
    expect(doitAnimer(false, true, true)).toBe(false);
  });

  it('en mode réduit, l\'image est toujours la même', () => {
    expect(instantDessin(0, true)).toBe(T_FIXE);
    expect(instantDessin(123, true)).toBe(T_FIXE);
    expect(instantDessin(12.5, false)).toBe(12.5);
  });

  it('les tentacules restent à une distance raisonnable du centre', () => {
    for (let i = 0; i < 8; i++) for (let t = 0; t < 120; t += 3) {
      const a = avanceeTentacule(t, i);
      expect(a).toBeGreaterThan(0.05);
      expect(a).toBeLessThan(0.75);
    }
  });

  it('le décor est déterministe et plus léger sur petit écran', () => {
    const a = creerDecor(412, 860, false), b = creerDecor(412, 860, false);
    expect(a).toEqual(b);
    expect(creerDecor(1280, 720, false).spores.length).toBeGreaterThan(a.spores.length);
    expect(creerDecor(1280, 720, true).spores.length).toBe(a.spores.length);
    expect(a.bibittes.length).toBe(5);
  });

  it('les bibittes traversent l\'écran et reviennent', () => {
    const b = creerDecor(412, 860, false).bibittes[0];
    for (let t = 0; t < 400; t += 5) {
      const x = xBibitte(b, t);
      expect(x).toBeGreaterThanOrEqual(-0.15);
      expect(x).toBeLessThan(1.15);
    }
  });

  it('la cadence visée est modeste', () => { expect(FPS_FOND).toBeLessThanOrEqual(30); });
});

describe('séquence de passage d\'une planète à l\'autre', () => {
  it('dure entre 3 et 5 secondes, étapes dans l\'ordre', () => {
    expect(CHRONO.fin).toBeGreaterThanOrEqual(3);
    expect(CHRONO.fin).toBeLessThanOrEqual(5);
    expect(CHRONO.mid).toBeLessThan(CHRONO.arrivee);
    expect(CHRONO.arrivee).toBeLessThan(CHRONO.iris);
    expect(CHRONO.iris).toBeLessThan(CHRONO.fin);
    expect(chrono(false)).toBe(CHRONO);
    expect(chrono(true)).toBe(CHRONO_REDUIT);
    expect(CHRONO_REDUIT.fin).toBeLessThan(CHRONO.fin);
  });

  it('les étapes se suivent : adieu, voyage, arrivée, fin', () => {
    expect(etape(0, CHRONO)).toBe('adieu');
    expect(etape(CHRONO.mid, CHRONO)).toBe('voyage');
    expect(etape(CHRONO.arrivee, CHRONO)).toBe('arrivee');
    expect(etape(CHRONO.fin, CHRONO)).toBe('fin');
  });

  it('la planète quittée se couvre de magenta, puis reste couverte', () => {
    expect(contamination(0, false)).toBe(0);
    expect(contamination(2, false)).toBe(1);
    let prev = 0;
    for (let t = 0; t < 2; t += 0.05) { const k = contamination(t, false); expect(k).toBeGreaterThanOrEqual(prev); prev = k; }
    expect(contamination(0, true)).toBe(1);
    // le monde ne change qu'une fois la planète entièrement couverte
    expect(contamination(CHRONO.mid, false)).toBe(1);
  });

  it('un toucher trop tôt est ignoré, sinon il saute à l\'arrivée puis à l\'ouverture', () => {
    expect(apresTap(0.1, CHRONO)).toBeNull();
    expect(apresTap(TAP_DELAI, CHRONO)).toBe(CHRONO.arrivee);
    expect(apresTap(1, CHRONO)).toBe(CHRONO.arrivee);
    expect(apresTap(CHRONO.arrivee + 0.1, CHRONO)).toBe(CHRONO.iris);
    expect(apresTap(CHRONO.iris + 0.1, CHRONO)).toBeNull();
  });

  it('le saut dépasse toujours l\'étape du changement de monde', () => {
    const nt = apresTap(1, CHRONO);
    expect(nt).not.toBeNull();
    expect(nt!).toBeGreaterThan(CHRONO.mid);
  });

  it('le texte d\'arrivée apparaît puis s\'efface à l\'ouverture', () => {
    expect(opaciteArrivee(CHRONO.arrivee - 0.1, CHRONO)).toBe(0);
    expect(opaciteArrivee(CHRONO.arrivee + 0.6, CHRONO)).toBeCloseTo(1, 5);
    expect(opaciteArrivee(CHRONO.iris + 0.5, CHRONO)).toBe(0);
  });
});
