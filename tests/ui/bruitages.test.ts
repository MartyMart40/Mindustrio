import { describe, expect, it } from 'vitest';
import {
  AMPLITUDE, CATEGORIES, COUPURE_MAX, COUPURE_MIN, DIST_HORS_CHAMP, ENVOI_REVERB, LimiteurCategories, MAX_PAR_CATEGORIE, MAX_SONS,
  RICHESSE_MAX, SEUIL_FILTRE, Variateur, ZOOM_REF, attenuationMonde, attenuationZoom, canardAmbiance, categorieDe, distanceEstimee,
  ecouteDe, empreinte, estSonDeMonde, gainGroupe, regrouper, tirage, type Cadre, type Demande,
} from '../../src/ui/bruitages';
import { SONS_ALERTE, SONS_FREQUENTS } from '../../src/ui/mixage';
import { panneauOuvert, transitionPanneau } from '../../src/ui/sonsInterface';

describe('catégories des bruitages', () => {
  it('range chaque son connu, un inconnu va avec l\'ambiance', () => {
    expect(categorieDe('tir')).toBe('combat');
    expect(categorieDe('pousse')).toBe('colonie');
    expect(categorieDe('uiOuvre')).toBe('interface');
    expect(categorieDe('mega')).toBe('mega');
    expect(categorieDe('assaut')).toBe('alerte');
    expect(categorieDe('inconnu')).toBe('ambiant');
  });
  it('chaque catégorie a une limite de voix, une part de réverbération et une amplitude de variation', () => {
    for (const c of CATEGORIES) {
      expect(MAX_PAR_CATEGORIE[c]).toBeGreaterThanOrEqual(2);
      expect(MAX_PAR_CATEGORIE[c]).toBeLessThanOrEqual(MAX_SONS);
      expect(ENVOI_REVERB[c]).toBeGreaterThanOrEqual(0);
      expect(ENVOI_REVERB[c]).toBeLessThanOrEqual(0.35);
      for (const a of AMPLITUDE[c]) { expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(0.15); }
    }
    // l'interface reste presque sèche et presque fixe, les alertes ne varient pas
    expect(ENVOI_REVERB.interface).toBeLessThan(ENVOI_REVERB.mega);
    expect(AMPLITUDE.alerte).toEqual([0, 0, 0]);
    expect(AMPLITUDE.interface[0]).toBeLessThan(AMPLITUDE.combat[0]);
  });
  it('les sons de monde sont ceux du combat, des chocs, des voix et des mégas, jamais l\'interface ni les alertes', () => {
    for (const n of ['tir', 'tirHumain', 'mort', 'explosion', 'criRampant', 'rugissement', 'coupe']) expect(estSonDeMonde(n)).toBe(true);
    for (const n of ['ui', 'uiOuvre', 'refus', 'assaut', 'alerte', 'stade', 'pousse', 'absorbe']) expect(estSonDeMonde(n)).toBe(false);
    for (const n of SONS_ALERTE) if (categorieDe(n) === 'alerte') expect(estSonDeMonde(n)).toBe(false);
  });
  it('tout bruitage fréquent a une vraie catégorie (sauf le tonnerre, joué par l\'ambiance)', () => {
    for (const n of SONS_FREQUENTS) if (n !== 'tonnerre') expect(categorieDe(n), n).not.toBe('ambiant');
  });
});

describe('variation déterministe', () => {
  it('tirage et empreinte sont stables et bornés', () => {
    expect(tirage(1, 2)).toBe(tirage(1, 2));
    expect(tirage(1, 2)).not.toBe(tirage(1, 3));
    expect(empreinte('tir')).toBe(empreinte('tir'));
    expect(empreinte('tir')).not.toBe(empreinte('tri'));
    for (let i = 0; i < 500; i++) { const u = tirage(77, i); expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThan(1); }
  });
  it('deux variateurs de même graine donnent la même suite, une autre graine une autre suite', () => {
    const a = new Variateur(123), b = new Variateur(123), c = new Variateur(124);
    const sa = [], sb = [], sc = [];
    for (let i = 0; i < 40; i++) { sa.push(a.suivante('tir')); sb.push(b.suivante('tir')); sc.push(c.suivante('tir')); }
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
  });
  it('la suite d\'un son ne dépend pas des autres sons joués entre-temps', () => {
    const a = new Variateur(9), b = new Variateur(9);
    const seul = [a.suivante('mort'), a.suivante('mort'), a.suivante('mort')];
    b.suivante('tir'); const m1 = b.suivante('mort'); b.suivante('pousse'); b.suivante('tir'); const m2 = b.suivante('mort'); const m3 = b.suivante('mort');
    expect([m1, m2, m3]).toEqual(seul);
  });
  it('reste dans l\'amplitude de la catégorie et change vraiment d\'un déclenchement à l\'autre', () => {
    const v = new Variateur();
    const [ah, ad, av] = AMPLITUDE.combat;
    const hauteurs = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const x = v.suivante('tir');
      expect(Math.abs(x.hauteur - 1)).toBeLessThanOrEqual(ah + 1e-9);
      expect(Math.abs(x.duree - 1)).toBeLessThanOrEqual(ad + 1e-9);
      expect(Math.abs(x.volume - 1)).toBeLessThanOrEqual(av + 1e-9);
      for (const u of x.u) { expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThan(1); }
      hauteurs.add(x.hauteur);
    }
    expect(hauteurs.size).toBeGreaterThan(150);
  });
  it('jamais deux fois la même variante de suite', () => {
    const v = new Variateur(4242);
    let avant = -1;
    const vues = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const x = v.suivante('pousse').variante;
      expect([0, 1, 2]).toContain(x);
      expect(x).not.toBe(avant);
      avant = x; vues.add(x);
    }
    expect(vues.size).toBe(3);
  });
  it('une alerte ne varie pas, et reset repart du début', () => {
    const v = new Variateur(5);
    const x = v.suivante('assaut');
    expect(x.hauteur).toBe(1); expect(x.duree).toBe(1); expect(x.volume).toBe(1);
    const p1 = v.suivante('tir');
    v.reset();
    v.suivante('assaut');
    expect(v.suivante('tir')).toEqual(p1);
  });
});

describe('distance et zoom', () => {
  const cadre: Cadre = { x: 10, y: 20, w: 1000, h: 600, zoom: 20 };
  it('place un point du monde : centre, bords, hors champ, panoramique', () => {
    expect(ecouteDe(10, 20, cadre)).toEqual({ dist: 0, pan: 0 });
    const droite = ecouteDe(10 + 25, 20, cadre); // 25 tuiles x 20 px = 500 px : le bord droit
    expect(droite.dist).toBeCloseTo(1, 6);
    expect(droite.pan).toBeCloseTo(1, 6);
    const haut = ecouteDe(10, 20 - 15, cadre);
    expect(haut.dist).toBeCloseTo(1, 6);
    expect(haut.pan).toBeCloseTo(0, 6);
    const loin = ecouteDe(10 - 100, 20, cadre);
    expect(loin.dist).toBeGreaterThan(3);
    expect(loin.pan).toBe(-1);
    expect(ecouteDe(Number.NaN, 0, cadre).dist).toBe(DIST_HORS_CHAMP);
  });
  it('au centre et au zoom de référence : ni atténué ni filtré', () => {
    const a = attenuationMonde(0, ZOOM_REF);
    expect(a.gain).toBeCloseTo(1, 6);
    expect(a.coupure).toBeCloseTo(COUPURE_MAX, 3);
    expect(a.coupure).toBeGreaterThan(SEUIL_FILTRE);
  });
  it('plus loin : plus faible et plus sourd, sans jamais s\'éteindre', () => {
    let avant = attenuationMonde(0, ZOOM_REF);
    for (const d of [0.25, 0.5, 1, 1.5, 2, 3, 4]) {
      const a = attenuationMonde(d, ZOOM_REF);
      expect(a.gain).toBeLessThanOrEqual(avant.gain);
      expect(a.coupure).toBeLessThanOrEqual(avant.coupure);
      avant = a;
    }
    expect(attenuationMonde(1, ZOOM_REF).gain).toBeLessThan(0.75);
    expect(attenuationMonde(1, ZOOM_REF).coupure).toBeLessThan(SEUIL_FILTRE);
    expect(attenuationMonde(50, ZOOM_REF).gain).toBeGreaterThan(0.1);
    expect(attenuationMonde(50, ZOOM_REF).coupure).toBeGreaterThanOrEqual(COUPURE_MIN);
  });
  it('plus dézoomé : plus faible et plus sourd ; zoomer au-delà de la référence n\'amplifie pas', () => {
    let avant = attenuationZoom(44);
    for (const z of [30, 22, 16, 11, 8, 6]) {
      const a = attenuationZoom(z);
      expect(a.gain).toBeLessThanOrEqual(avant.gain);
      expect(a.coupure).toBeLessThanOrEqual(avant.coupure);
      avant = a;
    }
    expect(attenuationZoom(44).gain).toBe(1);
    expect(attenuationZoom(6).gain).toBeLessThan(0.8);
    expect(attenuationZoom(6).gain).toBeGreaterThan(0.5);
    expect(attenuationZoom(6).coupure).toBeLessThan(6000);
  });
  it('distance et zoom se cumulent, et les valeurs absurdes restent bornées', () => {
    expect(attenuationMonde(1, 8).gain).toBeLessThan(attenuationMonde(1, ZOOM_REF).gain);
    expect(attenuationMonde(1, 8).gain).toBeLessThan(attenuationMonde(0, 8).gain);
    for (const [d, z] of [[Number.NaN, 22], [1, Number.NaN], [-5, -5], [1e9, 1e-9], [0, 1e9]] as const) {
      const a = attenuationMonde(d, z);
      expect(a.gain).toBeGreaterThan(0); expect(a.gain).toBeLessThanOrEqual(1);
      expect(a.coupure).toBeGreaterThanOrEqual(COUPURE_MIN); expect(a.coupure).toBeLessThanOrEqual(COUPURE_MAX);
    }
  });
  it('estime la distance d\'un ancien appel : le panoramique, ou le hors champ si le volume est bas', () => {
    expect(distanceEstimee(1, 0)).toBe(0);
    expect(distanceEstimee(0.8, -0.6)).toBeCloseTo(0.6, 9);
    expect(distanceEstimee(0.22, 0)).toBe(DIST_HORS_CHAMP);
    expect(distanceEstimee(1, Number.NaN)).toBe(0);
  });
});

describe('regroupement des sons simultanés', () => {
  const d = (nom: string, vol = 1, pan = 0, dist: number | null = null): Demande => ({ nom, vol, pan, dist });
  it('dix tirs dans la même image donnent un seul tir, plus riche, à peine plus fort', () => {
    const g = regrouper(Array.from({ length: 10 }, () => d('tir')));
    expect(g).toHaveLength(1);
    expect(g[0].n).toBe(10);
    expect(g[0].richesse).toBe(RICHESSE_MAX);
    expect(g[0].vol).toBeGreaterThan(1);
    expect(g[0].vol).toBeLessThanOrEqual(1.5);
  });
  it('un son seul n\'est pas touché', () => {
    expect(regrouper([d('mort', 0.7, 0.3, 0.5)])).toEqual([{ nom: 'mort', vol: 0.7, pan: 0.3, dist: 0.5, n: 1, richesse: 1 }]);
  });
  it('garde un son par nom, dans l\'ordre de première apparition', () => {
    const g = regrouper([d('tir'), d('mort'), d('tir'), d('acide'), d('mort'), d('tir')]);
    expect(g.map((x) => x.nom)).toEqual(['tir', 'mort', 'acide']);
    expect(g.map((x) => x.n)).toEqual([3, 2, 1]);
    expect(g.map((x) => x.richesse)).toEqual([3, 2, 1]);
  });
  it('place le groupe au barycentre pondéré et à la distance du plus proche', () => {
    const g = regrouper([d('tir', 1, -1, 1.2), d('tir', 1, 1, 0.4), d('tir', 0.5, 1, null)])[0];
    expect(g.pan).toBeCloseTo((-1 + 1 + 0.5) / 2.5, 9);
    expect(g.dist).toBe(0.4);
  });
  it('ignore les demandes muettes et croît lentement avec le nombre', () => {
    expect(regrouper([d('tir', 0), d('tir', -1)])).toEqual([]);
    expect(gainGroupe(1)).toBe(1);
    expect(gainGroupe(2)).toBeGreaterThan(1);
    expect(gainGroupe(4)).toBeGreaterThan(gainGroupe(2));
    expect(gainGroupe(1000)).toBeLessThanOrEqual(1.45);
    // dix sons séparés feraient dix fois l'amplitude au pire : le groupe en reste très loin
    expect(gainGroupe(10)).toBeLessThan(2);
  });
});

describe('limiteur de voix par catégorie', () => {
  it('refuse au-delà de la limite de la catégorie, sans gêner les autres', () => {
    const l = new LimiteurCategories();
    for (let i = 0; i < MAX_PAR_CATEGORIE.combat; i++) expect(l.demander('combat', 0, 500)).toBe(true);
    expect(l.demander('combat', 10, 500)).toBe(false);
    expect(l.demander('interface', 10, 100)).toBe(true);
    expect(l.vivants('combat', 10)).toBe(MAX_PAR_CATEGORIE.combat);
  });
  it('libère la place quand les sons sont finis', () => {
    const l = new LimiteurCategories();
    for (let i = 0; i < MAX_PAR_CATEGORIE.choc; i++) l.demander('choc', i * 100, 500);
    expect(l.demander('choc', 400, 500)).toBe(false);
    expect(l.demander('choc', 500, 500)).toBe(true); // le premier vient de finir
    expect(l.vivants('choc', 10000)).toBe(0);
  });
  it('un son prioritaire passe toujours, mais il occupe sa place', () => {
    const l = new LimiteurCategories();
    for (let i = 0; i < MAX_PAR_CATEGORIE.alerte; i++) l.demander('alerte', 0, 1000);
    expect(l.demander('alerte', 1, 1000)).toBe(false);
    expect(l.demander('alerte', 1, 1000, true)).toBe(true);
    expect(l.vivants('alerte', 2)).toBe(MAX_PAR_CATEGORIE.alerte + 1);
  });
  it('plafonne aussi le total, toutes catégories', () => {
    const large = { interface: 9, colonie: 9, combat: 9, choc: 9, voix: 9, mega: 9, alerte: 9, ambiant: 9 };
    const l = new LimiteurCategories(large, 5);
    expect(l.demander('combat', 0, 100)).toBe(true);
    expect(l.demander('choc', 0, 100)).toBe(true);
    expect(l.demander('voix', 0, 100)).toBe(true);
    expect(l.demander('colonie', 0, 100)).toBe(true);
    expect(l.demander('mega', 0, 100)).toBe(true);
    expect(l.demander('interface', 0, 100)).toBe(false);
    expect(l.totalVivants(0)).toBe(5);
    expect(l.libre('interface', 100)).toBe(true);
    l.reset();
    expect(l.totalVivants(0)).toBe(0);
  });
  it('la somme des limites dépasse le plafond global : c\'est bien lui qui borne une scène chargée', () => {
    let somme = 0;
    for (const c of CATEGORIES) somme += MAX_PAR_CATEGORIE[c];
    expect(somme).toBeGreaterThan(MAX_SONS);
  });
});

describe('canard de l\'ambiance', () => {
  it('léger pendant les alertes, jamais sous 0,45, rien pour les sons courants', () => {
    for (const n of ['assaut', 'alerte', 'boss', 'mega']) {
      const c = canardAmbiance(n);
      expect(c.facteur).toBeLessThan(1);
      expect(c.facteur).toBeGreaterThanOrEqual(0.45);
      expect(c.duree).toBeGreaterThan(0);
      expect(c.duree).toBeLessThanOrEqual(3);
    }
    for (const n of SONS_FREQUENTS) expect(canardAmbiance(n).facteur).toBe(1);
    expect(canardAmbiance('inconnu')).toEqual({ facteur: 1, duree: 0 });
  });
});

describe('sons de panneau', () => {
  it('ouvrir et fermer sonnent, rester dans le même état non', () => {
    expect(transitionPanneau(false, true)).toBe('uiOuvre');
    expect(transitionPanneau(true, false)).toBe('uiFerme');
    expect(transitionPanneau(true, true)).toBeNull();
    expect(transitionPanneau(false, false)).toBeNull();
  });
  it('un panneau en train de se fermer compte comme fermé', () => {
    const cl = (l: string[]) => ({ contains: (c: string) => l.includes(c) });
    expect(panneauOuvert(cl(['vx-modal', 'vx-open']))).toBe(true);
    expect(panneauOuvert(cl(['vx-modal', 'vx-open', 'vx-closing']))).toBe(false);
    expect(panneauOuvert(cl(['vx-modal']))).toBe(false);
  });
});
