import { describe, expect, it } from 'vitest';
import {
  DUREE_DOUILLE, DUREE_TOUCHE, VARIANTE_NEUTRE, avanceDouille, couleurDouille, couleurVariante, courbeTouche, echellePoussiere,
  ejecteDouilles, hash32, lancerDouille, opaciteDouille, reagitAuxCoups, reculTouche, suspensionCamion, varianteHumain,
} from '../../src/render/humainsVie';
import type { Douille } from '../../src/render/humainsVie';
import { Animations } from '../../src/render/animations';
import type { Fx } from '../../src/sim/types';

describe('variations individuelles', () => {
  it('est déterministe : même identifiant, même variante', () => {
    for (let id = 0; id < 50; id++) expect(varianteHumain(id, 'soldat')).toEqual(varianteHumain(id, 'soldat'));
  });
  it('reste dans les bornes et se répartit', () => {
    let casques = 0, sombres = 0, clairs = 0, min = 9, max = 0;
    for (let id = 1; id <= 2000; id++) {
      const v = varianteHumain(id, 'soldat');
      min = Math.min(min, v.echelle); max = Math.max(max, v.echelle);
      if (v.casque) casques++;
      if (v.teinte === 1) sombres++;
      if (v.teinte === 2) clairs++;
    }
    expect(min).toBeGreaterThanOrEqual(0.93 - 1e-9);
    expect(max).toBeLessThanOrEqual(1.07 + 1e-9);
    expect(casques).toBeGreaterThan(400); expect(casques).toBeLessThan(900);
    expect(sombres).toBeGreaterThan(300); expect(clairs).toBeGreaterThan(300);
  });
  it('ne varie pas pour les boss, le titan et les volants', () => {
    for (const t of ['mecha', 'croiseur', 'zeppelin', 'titan', 'drone', 'barge'] as const) expect(varianteHumain(77, t)).toBe(VARIANTE_NEUTRE);
  });
  it('le casque est réservé aux types qui ont une tête dessinée pour', () => {
    for (let id = 1; id < 300; id++) {
      expect(varianteHumain(id, 'camion').casque).toBe(false);
      expect(varianteHumain(id, 'artilleur').casque).toBe(false);
    }
  });
  it('hash32 est stable et bien mélangé', () => {
    expect(hash32(1)).toBe(hash32(1));
    expect(hash32(1)).not.toBe(hash32(2));
    expect(hash32(5)).toBeGreaterThanOrEqual(0);
  });
  it('couleurVariante : sombre, claire, inchangée, mémorisée, et laisse passer le non-hex', () => {
    expect(couleurVariante('#808080', 0)).toBe('#808080');
    expect(couleurVariante('#808080', 1)).toBe('#666666');
    expect(couleurVariante('#808080', 2)).toBe('#949494');
    expect(couleurVariante('#808080', 1)).toBe(couleurVariante('#808080', 1));
    expect(couleurVariante('rgb(1,2,3)', 1)).toBe('rgb(1,2,3)');
  });
});

describe('suspension du camion', () => {
  it('est immobile à l\'arrêt et bouge en roulant', () => {
    expect(suspensionCamion(3.3, 0)).toEqual({ dy: 0, rot: 0 });
    let amp = 0;
    for (let p = 0; p < 20; p += 0.1) amp = Math.max(amp, Math.abs(suspensionCamion(p, 0.6).dy));
    expect(amp).toBeGreaterThan(0.005);
    expect(amp).toBeLessThan(0.05);
  });
  it('est plus faible à basse vitesse', () => {
    let a = 0, b = 0;
    for (let p = 0; p < 20; p += 0.1) { a = Math.max(a, Math.abs(suspensionCamion(p, 0.1).dy)); b = Math.max(b, Math.abs(suspensionCamion(p, 0.6).dy)); }
    expect(a).toBeLessThan(b);
  });
});

describe('coup reçu', () => {
  it('courbe de 1 vers 0 puis nulle', () => {
    expect(courbeTouche(0)).toBe(1);
    expect(courbeTouche(DUREE_TOUCHE / 2)).toBeGreaterThan(0);
    expect(courbeTouche(DUREE_TOUCHE / 2)).toBeLessThan(1);
    expect(courbeTouche(DUREE_TOUCHE)).toBe(0);
    expect(courbeTouche(-1)).toBe(0);
    expect(courbeTouche(1e9)).toBe(0);
  });
  it('les boss et le titan ne clignotent pas', () => {
    expect(reagitAuxCoups('soldat')).toBe(true);
    expect(reagitAuxCoups('camion')).toBe(true);
    for (const t of ['mecha', 'croiseur', 'zeppelin', 'titan'] as const) expect(reagitAuxCoups(t)).toBe(false);
    expect(reculTouche('soldat', 1)).toBeGreaterThan(0);
    expect(reculTouche('soldat', 0)).toBe(0);
  });
});

describe('douilles', () => {
  const vide = (): Douille => ({ actif: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0, t0: 0 });
  it('seules les armes légères en éjectent', () => {
    expect(ejecteDouilles('soldat')).toBe(true);
    expect(ejecteDouilles('eclaireur')).toBe(true);
    expect(ejecteDouilles('mecha')).toBe(false);
    expect(ejecteDouilles('incinerateur')).toBe(false);
  });
  it('part sur le côté du cap, de façon déterministe', () => {
    const a = vide(), b = vide();
    lancerDouille(a, 5, 5, 0, 42, 1); lancerDouille(b, 5, 5, 0, 42, 1);
    expect(a).toEqual(b);
    expect(a.actif).toBe(true);
    // cap vers l'est : la douille part vers le sud (y croissant) plutôt que vers l'avant
    expect(Math.abs(a.vy)).toBeGreaterThan(Math.abs(a.vx));
    expect(a.x).toBeCloseTo(5.18, 6);
  });
  it('glisse puis s\'arrête, et s\'efface', () => {
    expect(avanceDouille(0)).toBe(0);
    expect(avanceDouille(0.1)).toBeLessThan(avanceDouille(0.5));
    expect(avanceDouille(5)).toBeCloseTo(0.2, 2);
    expect(opaciteDouille(0)).toBe(1);
    expect(opaciteDouille(DUREE_DOUILLE * 0.9)).toBeGreaterThan(0);
    expect(opaciteDouille(DUREE_DOUILLE * 0.9)).toBeLessThan(1);
    expect(opaciteDouille(DUREE_DOUILLE)).toBe(0);
  });
  it('couleur selon le style', () => {
    expect(new Set([couleurDouille('classique'), couleurDouille('neon'), couleurDouille('encre')]).size).toBe(3);
  });
  it('un tir humain observé éjecte une douille (réserve fixe)', () => {
    const A = new Animations();
    const humans = new Map([[1, { x: 10, y: 10, type: 'soldat' }]]);
    A.fiche(1, 'soldat', true, 10, 10, 0, 0);
    const fx = (): Fx => ({ kind: 'tir', x1: 10, y1: 10, x2: 14, y2: 10, ttl: 3, humain: true, id: 'soldat' });
    A.observer([], 5, 1, 1, humans, new Map());
    A.observer([fx()], 6, 1.1, 2, humans, new Map());
    expect(A.tenirDouilles(1.2)).toBe(1);
    expect(A.tenirDouilles(1.1 + DUREE_DOUILLE + 0.01)).toBe(0);
    for (let i = 0; i < 100; i++) A.observer([fx()], 7 + i, 2 + i * 0.1, 3 + i, humans, new Map());
    expect(A.douilles.length).toBe(40);
  });
  it('un tir d\'un type lourd ne donne pas de douille', () => {
    const A = new Animations();
    const humans = new Map([[2, { x: 10, y: 10, type: 'marcheur' }]]);
    A.fiche(2, 'marcheur', true, 10, 10, 0, 0);
    A.observer([], 5, 1, 1, humans, new Map());
    A.observer([{ kind: 'tir', x1: 10, y1: 10, x2: 14, y2: 10, ttl: 3, humain: true, id: 'marcheur' }], 6, 1.1, 2, humans, new Map());
    expect(A.tenirDouilles(1.2)).toBe(0);
  });
});

describe('poussière des machines', () => {
  it('le camion et les marcheurs géants en soulèvent, pas les fantassins', () => {
    expect(echellePoussiere('camion')).toBe(1);
    expect(echellePoussiere('mecha')).toBeGreaterThan(echellePoussiere('titan'));
    expect(echellePoussiere('titan')).toBeGreaterThan(echellePoussiere('marcheur'));
    expect(echellePoussiere('soldat')).toBe(0);
    expect(echellePoussiere('drone')).toBe(0);
  });
});
