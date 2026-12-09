import { describe, expect, it } from 'vitest';
import { HUMANS } from '../../src/content/content';
import type { HumanId } from '../../src/sim/types';
import {
  balancementMarche, contourLointain, demiLutin, estBoss, estDangereux, estRiposte, formeHumain, lutinServi, phaseHumain,
  poseMarche, rayonHalo, rayonHumain, rayonLointain, reperDanger,
} from '../../src/render/humains';
import { MODES_COULEURS } from '../../src/render/couleurs';

const TYPES = Object.keys(HUMANS) as HumanId[];
const PLEIN = { calm: false, reduced: false, lowDetail: false };

describe('silhouettes des humains', () => {
  it('chaque type a sa propre forme', () => {
    const formes = new Set(TYPES.map(formeHumain));
    expect(formes.size).toBe(TYPES.length);
  });
  it('les gabarits suivent la menace : titan plus grand que marcheur, plus grand que soldat', () => {
    expect(rayonHumain('titan')).toBeGreaterThan(rayonHumain('marcheur'));
    expect(rayonHumain('marcheur')).toBeGreaterThan(rayonHumain('soldat'));
    expect(rayonHumain('eclaireur')).toBeLessThan(rayonHumain('soldat'));
  });
  it('le lutin contient le halo et la vue éloignée a un contour par type', () => {
    for (const t of TYPES) {
      expect(demiLutin(t)).toBeGreaterThan(0.7);
      expect(rayonHalo(t)).toBeGreaterThan(rayonHumain(t));
      expect(rayonLointain(t)).toBeGreaterThan(0);
      const c = contourLointain(t);
      expect(c.length).toBeGreaterThanOrEqual(8);
      expect(c.length % 2).toBe(0);
    }
    const contours = new Set(TYPES.map((t) => contourLointain(t).join()));
    expect(contours.size).toBe(TYPES.length);
  });
  it('la silhouette éloignée d\'un boss garde la taille de son corps (ni le double, ni la moitié)', () => {
    for (const t of TYPES.filter(estBoss)) {
      const c = contourLointain(t);
      let ext = 0;
      for (let k = 0; k < c.length; k += 2) ext = Math.max(ext, Math.hypot(c[k], c[k + 1]));
      const taille = ext * rayonLointain(t);
      expect(taille, t).toBeLessThanOrEqual(demiLutin(t) * 1.15);
      expect(taille, t).toBeGreaterThanOrEqual(demiLutin(t) * 0.55);
    }
  });
  it('les lutins servent entre 6 et 96 pixels par tuile', () => {
    expect(lutinServi(5)).toBe(false);
    expect(lutinServi(30)).toBe(true);
    expect(lutinServi(120)).toBe(false);
  });
});

describe('repère de danger', () => {
  it('seuls les boss, le titan, l\'artilleur, l\'incinérateur et le lance-flammes sont marqués, dans tous les modes', () => {
    const dangereux = TYPES.filter(estDangereux).sort();
    expect(dangereux).toEqual(['artilleur', 'croiseur', 'excavatrice', 'gyrodyne', 'incinerateur', 'lanceflammes', 'mecha', 'moissonneuse', 'phare', 'pompe', 'portique', 'regie', 'rouleau', 'titan', 'zeppelin']);
    for (const m of MODES_COULEURS) {
      for (const t of TYPES) {
        const r = reperDanger(t, m);
        if (estDangereux(t)) { expect(r).not.toBeNull(); expect(r!.alpha).toBeGreaterThan(0); expect(r!.largeur).toBeGreaterThan(0); }
        else if (estRiposte(t)) { expect(r).not.toBeNull(); expect(r!.alpha).toBeGreaterThan(0); }
        else expect(r).toBeNull();
      }
    }
  });
  it('la riposte (lance-filets, renifleur, chasseur) a son propre repère, plus discret que celui du titan', () => {
    expect(TYPES.filter(estRiposte).sort()).toEqual(['chasseur', 'lancefilets', 'renifleur']);
    for (const m of MODES_COULEURS) expect(reperDanger('lancefilets', m)!.largeur).toBeLessThan(reperDanger('titan', m)!.largeur);
    expect(new Set(MODES_COULEURS.map((m) => reperDanger('renifleur', m)!.couleur)).size).toBe(3);
  });
  it('la couleur du repère change avec le mode et reste discrète en Normales', () => {
    const n = reperDanger('titan', 'normales')!, d = reperDanger('titan', 'daltonisme')!, c = reperDanger('titan', 'contraste')!;
    expect(new Set([n.couleur, d.couleur, c.couleur]).size).toBe(3);
    expect(n.alpha).toBeLessThan(1);
    expect(c.largeur).toBeGreaterThan(n.largeur);
  });
  it('le titan a un repère plus épais que l\'artilleur', () => {
    expect(reperDanger('titan', 'normales')!.largeur).toBeGreaterThan(reperDanger('artilleur', 'normales')!.largeur);
  });
});

describe('balancement de marche', () => {
  it('est coupé en Effets réduits et en prefers-reduced-motion', () => {
    for (const t of TYPES) {
      for (const r of [{ ...PLEIN, calm: true }, { ...PLEIN, reduced: true }]) {
        expect(balancementMarche(t, r)).toEqual({ rot: 0, bob: 0, freq: 0 });
      }
      const b = balancementMarche(t, PLEIN);
      expect(b.rot + b.bob).toBeGreaterThan(0);
      expect(b.freq).toBeGreaterThan(0);
    }
  });
  it('est simplifié en qualité Basse : plus faible, sans rebond', () => {
    for (const t of TYPES) {
      const p = balancementMarche(t, PLEIN), b = balancementMarche(t, { ...PLEIN, lowDetail: true });
      expect(b.bob).toBe(0);
      expect(b.rot).toBeLessThanOrEqual(p.rot);
    }
  });
  it('les lourds bougent moins que les coureurs', () => {
    expect(balancementMarche('titan', PLEIN).rot).toBeLessThan(balancementMarche('eclaireur', PLEIN).rot);
    expect(balancementMarche('marcheur', PLEIN).rot).toBeLessThan(balancementMarche('soldat', PLEIN).rot);
  });
  it('la pose reste dans l\'amplitude et est nulle à l\'arrêt', () => {
    const b = balancementMarche('soldat', PLEIN);
    for (let t = 0; t < 5; t += 0.1) {
      const p = poseMarche(b, t, 1.3, true);
      expect(Math.abs(p.rot)).toBeLessThanOrEqual(b.rot + 1e-9);
      expect(p.dy).toBeLessThanOrEqual(0);
      expect(p.dy).toBeGreaterThanOrEqual(-b.bob - 1e-9);
      expect(poseMarche(b, t, 1.3, false)).toEqual({ rot: 0, dy: 0 });
    }
    expect(poseMarche({ rot: 0, bob: 0, freq: 0 }, 2, 0, true)).toEqual({ rot: 0, dy: 0 });
  });
  it('la phase est stable, bornée et varie d\'une unité à l\'autre', () => {
    expect(phaseHumain(42)).toBe(phaseHumain(42));
    const s = new Set<number>();
    for (let i = 1; i < 30; i++) { const p = phaseHumain(i); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThan(Math.PI * 2); s.add(p); }
    expect(s.size).toBeGreaterThan(25);
  });
});
