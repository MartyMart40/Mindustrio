import { describe, expect, it } from 'vitest';
import {
  ATTAQUE_MIN, AntiRafale, COUPE_GRAVE_HZ, LimiteurParSon, MAX_PAR_SON, MAX_PAR_SON_DEFAUT, PLANCHER, REGLES_RAFALE, REGLE_RAFALE_DEFAUT, SEUIL_ECRETAGE,
  courbeEcretage, ecreteDoux, enveloppeSfx, maxParSon,
} from '../../src/ui/niveauxSfx';
import { ECHELLE_SFX, SONS_ALERTE, SONS_FREQUENTS, echelleSfx } from '../../src/ui/mixage';
import { categorieDe } from '../../src/ui/bruitages';

describe('enveloppe sans clic', () => {
  it('part et revient au plancher inaudible, jamais à zéro', () => {
    for (const [dur, vol, att] of [[0.03, 0.05, 0.004], [1, 0.3, 0.012], [2.4, 0.4, 0.1], [0.01, 1, 0.5]] as const) {
      const e = enveloppeSfx(dur, vol, att);
      expect(e.plancher).toBe(PLANCHER);
      expect(e.plancher).toBeGreaterThan(0);
      expect(e.plancher).toBeLessThan(0.0002);
      expect(e.pic).toBeGreaterThan(e.plancher);
    }
  });
  it('la montée dure au moins ATTAQUE_MIN et au plus 45 % du son', () => {
    expect(enveloppeSfx(1, 0.1, 0).attaque).toBe(ATTAQUE_MIN);
    expect(enveloppeSfx(1, 0.1, 0.0001).attaque).toBe(ATTAQUE_MIN);
    expect(enveloppeSfx(1, 0.1, 5).attaque).toBeCloseTo(0.45, 10);
    expect(enveloppeSfx(0.2, 0.1, 0.012).attaque).toBe(0.012);
  });
  it('tolère les valeurs absurdes sans produire de NaN', () => {
    const e = enveloppeSfx(NaN, NaN, NaN);
    expect(Number.isFinite(e.attaque) && Number.isFinite(e.pic)).toBe(true);
    expect(e.attaque).toBeGreaterThanOrEqual(ATTAQUE_MIN);
    expect(enveloppeSfx(-1, -1, -1).pic).toBeGreaterThan(0);
  });
});

describe('écrêtage doux de la sortie', () => {
  it('laisse intact le signal sous le seuil', () => {
    for (const x of [0, 0.1, -0.5, SEUIL_ECRETAGE, -SEUIL_ECRETAGE]) expect(ecreteDoux(x)).toBe(x);
  });
  it('ne dépasse jamais 1 en valeur absolue, même pour un empilement énorme', () => {
    for (const x of [0.81, 1, 1.5, 3, 10, -2, -50]) expect(Math.abs(ecreteDoux(x))).toBeLessThanOrEqual(1);
    expect(Math.abs(ecreteDoux(1.2))).toBeLessThan(1);
    expect(ecreteDoux(Infinity)).toBe(0);
    expect(ecreteDoux(NaN)).toBe(0);
  });
  it('est impaire, croissante et continue au seuil', () => {
    let prec = -Infinity;
    for (let x = -3; x <= 3; x += 0.01) {
      const y = ecreteDoux(x);
      expect(y).toBeGreaterThanOrEqual(prec - 1e-12);
      expect(ecreteDoux(-x)).toBeCloseTo(-y, 12);
      prec = y;
    }
    expect(ecreteDoux(SEUIL_ECRETAGE + 1e-6)).toBeCloseTo(SEUIL_ECRETAGE, 5);
  });
  it('la table du WaveShaper est impaire, centrée sur 0 et bornée', () => {
    const c = courbeEcretage();
    expect(c.length % 2).toBe(1);
    expect(c[(c.length - 1) / 2]).toBe(0);
    expect(c[0]).toBeCloseTo(-c[c.length - 1], 6);
    for (const v of c) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    expect(courbeEcretage(10).length % 2).toBe(1);
  });
});

describe('coupure des sous-graves', () => {
  it('reste sous la fondamentale audible des sons les plus graves', () => {
    expect(COUPE_GRAVE_HZ).toBeGreaterThanOrEqual(20);
    expect(COUPE_GRAVE_HZ).toBeLessThanOrEqual(35);
  });
});

describe('limite de sons simultanés par nom', () => {
  it('refuse un son long dont l\'instance précédente sonne encore, puis le laisse repartir à sa fin', () => {
    const l = new LimiteurParSon();
    expect(l.libre('mega', 0)).toBe(true);
    l.occuper('mega', 2300);
    expect(maxParSon('mega')).toBe(1);
    expect(l.libre('mega', 1000)).toBe(false);
    expect(l.vivants('mega', 1000)).toBe(1);
    expect(l.libre('mega', 2300)).toBe(true);
    expect(l.vivants('mega', 2300)).toBe(0);
  });
  it('autorise MAX_PAR_SON_DEFAUT instances d\'un son courant, pas une de plus', () => {
    const l = new LimiteurParSon();
    for (let i = 0; i < MAX_PAR_SON_DEFAUT; i++) { expect(l.libre('tir', 0)).toBe(true); l.occuper('tir', 500); }
    expect(l.libre('tir', 100)).toBe(false);
    expect(l.libre('tir', 600)).toBe(true);
  });
  it('compte chaque nom à part et se remet à zéro', () => {
    const l = new LimiteurParSon();
    l.occuper('boss', 6000);
    expect(l.libre('boss', 0)).toBe(false);
    expect(l.libre('bossChute', 0)).toBe(true);
    l.reset();
    expect(l.libre('boss', 0)).toBe(true);
  });
  it('accepte une limite personnalisée', () => {
    const l = new LimiteurParSon(() => 2);
    l.occuper('x', 10); l.occuper('x', 20);
    expect(l.libre('x', 5)).toBe(false);
    expect(l.libre('x', 15)).toBe(true);
  });
  it('les limites explicites sont des entiers de 1 à 3', () => {
    for (const v of Object.values(MAX_PAR_SON)) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(MAX_PAR_SON_DEFAUT); }
  });
});

describe('niveaux relatifs des familles', () => {
  it('chaque facteur du mixage reste dans une plage raisonnable (0,4 à 2,6)', () => {
    for (const k of Object.keys(ECHELLE_SFX)) {
      const v = echelleSfx(k);
      expect(v).toBeGreaterThanOrEqual(0.4);
      expect(v).toBeLessThanOrEqual(2.6);
    }
  });
  it('les sons d\'interface ne sont ni amplifiés ni couverts par un facteur de mixage', () => {
    for (const n of ['ui', 'uiOuvre', 'uiFerme', 'uiOutil', 'uiValide']) expect(echelleSfx(n)).toBe(1);
  });
  it('les mégas et les alertes ont un facteur au moins égal à celui des bruitages fréquents de leur famille', () => {
    const freq = Math.max(...SONS_FREQUENTS.filter((n) => categorieDe(n) === 'combat' || categorieDe(n) === 'voix').map(echelleSfx));
    for (const n of ['mega', 'serpent', 'boss', 'bossChute', 'arbre', 'alerte']) expect(echelleSfx(n)).toBeGreaterThanOrEqual(freq);
    for (const n of SONS_ALERTE) expect(echelleSfx(n)).toBeGreaterThanOrEqual(1);
  });
  it('la chute du boss ne dépasse plus celle des alertes les plus fortes (marge avant écrêtage)', () => {
    expect(echelleSfx('bossChute')).toBeLessThanOrEqual(echelleSfx('alerte'));
    expect(echelleSfx('boss')).toBeLessThanOrEqual(echelleSfx('alerte'));
  });
});

describe('anti-rafale des sons d’ambiance directs', () => {
  it('refuse un départ trop proche du précédent, puis l’accepte une fois l’écart passé', () => {
    const a = new AntiRafale();
    expect(a.permet('vapeur', 1000)).toBe(true);
    expect(a.permet('vapeur', 1000 + REGLES_RAFALE.vapeur.ecartMs - 1)).toBe(false);
    expect(a.permet('vapeur', 1000 + REGLES_RAFALE.vapeur.ecartMs)).toBe(true);
  });
  it('plafonne une rafale dans la fenêtre puis se libère quand elle glisse', () => {
    const r = REGLES_RAFALE.tonnerre;
    const a = new AntiRafale();
    let ok = 0;
    for (let t = 0; t < 2000; t += 100) if (a.permet('tonnerre', t)) ok++;
    expect(ok).toBe(r.max);
    expect(a.permet('tonnerre', 2100)).toBe(false);
    expect(a.permet('tonnerre', r.fenetreMs * 3)).toBe(true);
  });
  it('sur une longue simulation, jamais plus de max départs dans une fenêtre glissante', () => {
    const r = REGLES_RAFALE.eclatCristal;
    const a = new AntiRafale();
    const acceptes: number[] = [];
    for (let t = 0; t < 60000; t += 16) if (a.permet('eclatCristal', t)) acceptes.push(t);
    for (const t0 of acceptes) {
      expect(acceptes.filter((x) => x >= t0 && x < t0 + r.fenetreMs).length).toBeLessThanOrEqual(r.max);
    }
    expect(acceptes.length).toBeGreaterThan(10);
  });
  it('chaque nom a son propre compte et reset remet tout à zéro', () => {
    const a = new AntiRafale();
    expect(a.permet('vapeur', 0)).toBe(true);
    expect(a.permet('bombeLave', 0)).toBe(true);
    expect(a.permet('vapeur', 1)).toBe(false);
    a.reset();
    expect(a.permet('vapeur', 1)).toBe(true);
  });
  it('une horloge qui recule ne plante pas et ne bloque pas', () => {
    const a = new AntiRafale();
    expect(a.permet('vapeur', 5000)).toBe(true);
    expect(a.permet('vapeur', 100)).toBe(true);
  });
  it('les règles sont cohérentes', () => {
    for (const r of [...Object.values(REGLES_RAFALE), REGLE_RAFALE_DEFAUT]) {
      expect(r.max).toBeGreaterThanOrEqual(1);
      expect(r.ecartMs).toBeGreaterThan(0);
      expect(r.fenetreMs).toBeGreaterThanOrEqual(r.ecartMs);
    }
  });
});
