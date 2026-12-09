import { describe, expect, it } from 'vitest';
import {
  CHRONO_VOYAGE, CHRONO_VOYAGE_REDUIT, GALAXIE_KEY, NB_PLANETES, SPIRALE, angleSpirale, apresTapVoyage, biomePlanete, bornerVue, bossPlanete,
  chronoVoyage, dureeTexte, ecrireRecords, etatPlanete, fichePlanete, fonduFinal, jouerVoyage, limitesZoom, lireRecords, marqueDepart, nombrePlanetes,
  noterConquete, opaciteCarte, parurePlanete, planeteSous, pointRoute, positionPlanete, progresComete, progresZoom, rayonCarte, rayonPlanete,
  texteRecord, vueVoyage, zoomEntier, zoomerAutour,
} from '../../src/ui/galaxie';
import type { Records, Stockage, Vue } from '../../src/ui/galaxie';
import { BOSS, biomeOf } from '../../src/content/content';
import { TAP_DELAI } from '../../src/ui/sequenceMonde';
import { ACCORD_NAPPE, niveauNappe } from '../../src/ui/nappeSpatiale';
import { PARTS_COMETE, PARTS_NAPPE, PIC_ASSAUT, PIC_COMETE, PIC_ESSAIM, PIC_IMPACT, PIC_NAPPE } from '../../src/ui/mixage';

const faux = (): Stockage & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
};

describe('carte galactique : disposition en spirale', () => {
  it('33 planètes, toutes distinctes, sans chevauchement', () => {
    expect(NB_PLANETES).toBe(33);
    for (let a = 1; a <= NB_PLANETES; a++) {
      const pa = positionPlanete(a);
      for (let b = a + 1; b <= NB_PLANETES; b++) {
        const pb = positionPlanete(b);
        const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
        expect(d, 'planètes ' + a + ' et ' + b).toBeGreaterThan(rayonPlanete(a) + rayonPlanete(b) + 0.12);
      }
    }
  });

  it('la route s\'éloigne du centre et tourne toujours dans le même sens', () => {
    let rPrec = 0, aPrec = -Infinity;
    for (let n = 1; n <= NB_PLANETES; n++) {
      const p = positionPlanete(n);
      const r = Math.hypot(p.x, p.y / 0.94);
      expect(r).toBeGreaterThan(rPrec);
      expect(angleSpirale(n)).toBeGreaterThan(aPrec);
      rPrec = r; aPrec = angleSpirale(n);
    }
    // près de deux tours complets : c'est bien une spirale, pas un arc
    expect(angleSpirale(NB_PLANETES) - angleSpirale(1)).toBeGreaterThan(Math.PI * 3.5);
  });

  it('le pas entre deux planètes voisines est régulier', () => {
    for (let n = 1; n < NB_PLANETES; n++) {
      const a = positionPlanete(n), b = positionPlanete(n + 1);
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      expect(d).toBeGreaterThan(SPIRALE.pas * 0.8);
      expect(d).toBeLessThan(SPIRALE.pas * 1.1);
    }
  });

  it('la route passe par les planètes et reste continue entre elles', () => {
    for (let n = 1; n < NB_PLANETES; n++) {
      const a = positionPlanete(n), q = pointRoute(n);
      expect(q.x).toBeCloseTo(a.x, 9); expect(q.y).toBeCloseTo(a.y, 9);
      let prec = a;
      for (let k = 1; k <= 10; k++) {
        const p = pointRoute(n + k / 10);
        expect(Math.hypot(p.x - prec.x, p.y - prec.y)).toBeLessThan(0.2);
        prec = p;
      }
    }
  });

  it('écrit dans l\'objet fourni, sans en créer', () => {
    const o = { x: 0, y: 0 };
    expect(positionPlanete(5, o)).toBe(o);
    expect(pointRoute(5.5, o)).toBe(o);
  });

  it('la carte s\'allonge si la colonie dépasse la planète 33', () => {
    expect(nombrePlanetes(1)).toBe(33);
    expect(nombrePlanetes(32)).toBe(33);
    expect(nombrePlanetes(33)).toBe(34);
    expect(nombrePlanetes(50)).toBe(51);
    expect(rayonCarte(51)).toBeGreaterThan(rayonCarte(33));
  });
});

describe('carte galactique : biome et boss par planète', () => {
  it('le biome suit celui du jeu (banquise n % 7, volcan n % 11, marais toxique n % 13)', () => {
    for (let n = 1; n <= NB_PLANETES; n++) expect(biomePlanete(n)).toBe(biomeOf(n).id);
    for (const n of [7, 14, 21, 28]) expect(biomePlanete(n)).toBe('banquise');
    for (const n of [11, 22, 33]) expect(biomePlanete(n)).toBe('volcan');
    for (const n of [13, 26]) expect(biomePlanete(n)).toBe('toxique');
    for (const n of [17, 34]) expect(biomePlanete(n)).toBe('cristal');
    expect(biomePlanete(1)).toBe('prairie');
    expect(biomePlanete(2)).toBe('marais');
    expect(biomePlanete(3)).toBe('steppe');
    expect(biomePlanete(6)).toBe('cendres');
  });

  it('les dix biomes sont tous sur la carte', () => {
    const vus = new Set<string>();
    for (let n = 1; n <= NB_PLANETES; n++) vus.add(biomePlanete(n));
    expect(vus.size).toBe(10);
  });

  it('boss attendus : Mécha dès l\'assaut 11 (stade 4) partout, Croiseur plus tôt dès la planète 3, Zeppelin dès la planète 4', () => {
    const p1 = bossPlanete(1);
    expect(p1.map((b) => b.id)).toEqual(['rouleau', 'moissonneuse', 'mecha', 'croiseur']);
    expect(p1[0].assaut).toBe(5);
    expect(bossPlanete(2)[0].id).toBe('rouleau');
    expect(bossPlanete(3).some((b) => b.id === 'rouleau')).toBe(false);
    expect(bossPlanete(2).find((b) => b.id === 'mecha')?.assaut).toBe(11); // (planète 1 : la Moissonneuse-trancheuse tient l'assaut 11, le Mécha attend l'assaut 13)
    expect(p1[0].assaut).toBe(5);
    expect(p1[1].assaut).toBe(11);
    expect(p1[2].assaut).toBe(13);
    expect(p1[2].stade).toBe(4);
    expect(p1[3].assaut).toBe(20);
    expect(p1[2].nom).toBe('Mécha-goliath');
    const p3 = bossPlanete(BOSS.croiseurPlanet);
    expect(p3.find((b) => b.id === 'croiseur')?.assaut).toBe(15);
    expect(p3.some((b) => b.id === 'zeppelin')).toBe(false);
    for (let n = BOSS.zeppelinPlanet; n <= NB_PLANETES; n++) {
      const z = bossPlanete(n).find((b) => b.id === 'zeppelin');
      expect(z?.assaut, 'planète ' + n).toBe(35);
    }
  });

  it('parure : lune pour le Croiseur précoce, anneau pour le Zeppelin', () => {
    expect(parurePlanete(1)).toEqual({ lune: false, anneau: false });
    expect(parurePlanete(2)).toEqual({ lune: false, anneau: false });
    expect(parurePlanete(3)).toEqual({ lune: true, anneau: false });
    expect(parurePlanete(4)).toEqual({ lune: true, anneau: true });
    for (let n = 1; n <= NB_PLANETES; n++) {
      const p = parurePlanete(n), b = bossPlanete(n);
      expect(p.anneau).toBe(b.some((x) => x.id === 'zeppelin'));
      expect(p.lune).toBe((b.find((x) => x.id === 'croiseur')?.assaut ?? 99) <= 15);
    }
  });
});

describe('carte galactique : état des planètes', () => {
  it('conquise avant, actuelle, voilée après', () => {
    expect(etatPlanete(1, 1)).toBe('actuelle');
    expect(etatPlanete(2, 1)).toBe('voilee');
    expect(etatPlanete(33, 1)).toBe('voilee');
    expect(etatPlanete(4, 5)).toBe('conquise');
    expect(etatPlanete(5, 5)).toBe('actuelle');
    expect(etatPlanete(6, 5)).toBe('voilee');
    let c = 0, a = 0, v = 0;
    for (let n = 1; n <= NB_PLANETES; n++) { const e = etatPlanete(n, 12); if (e === 'conquise') c++; else if (e === 'actuelle') a++; else v++; }
    expect([c, a, v]).toEqual([11, 1, 21]);
  });
});

describe('carte galactique : records par planète', () => {
  it('premier temps, puis seulement s\'il est meilleur ; le nombre de conquêtes monte toujours', () => {
    const r: Records = {};
    expect(noterConquete(r, 3, 60000, 12)).toBe(true);
    expect(r['3']).toEqual({ tics: 60000, assauts: 12, fois: 1 });
    expect(noterConquete(r, 3, 70000, 15)).toBe(false);
    expect(r['3']).toEqual({ tics: 60000, assauts: 12, fois: 2 });
    expect(noterConquete(r, 3, 50000, 9)).toBe(true);
    expect(r['3']).toEqual({ tics: 50000, assauts: 9, fois: 3 });
    expect(noterConquete(r, 0, 100, 1)).toBe(false);
    expect(noterConquete(r, 4, 0, 1)).toBe(false);
    expect(Object.keys(r)).toEqual(['3']);
  });

  it('lecture et écriture, mémoire abîmée ignorée', () => {
    const st = faux();
    expect(lireRecords(st)).toEqual({});
    const r: Records = {};
    noterConquete(r, 1, 31000, 7);
    noterConquete(r, 7, 90000, 22);
    ecrireRecords(r, st);
    expect(st.m.has(GALAXIE_KEY)).toBe(true);
    expect(lireRecords(st)).toEqual(r);
    st.m.set(GALAXIE_KEY, '{"1":{"tics":-4},"x":{"tics":10},"2":{"tics":500},"3":"non"}');
    expect(lireRecords(st)).toEqual({ '2': { tics: 500, assauts: 0, fois: 1 } });
    st.m.set(GALAXIE_KEY, 'pas du json');
    expect(lireRecords(st)).toEqual({});
    expect(lireRecords(null)).toEqual({});
    ecrireRecords(r, null);
  });

  it('texte du record', () => {
    expect(dureeTexte(0)).toBe('0 min 00 s');
    expect(dureeTexte(2592)).toBe('43 min 12 s');
    expect(dureeTexte(3900)).toBe('1 h 05 min');
    expect(texteRecord(undefined, 20)).toBeNull();
    expect(texteRecord({ tics: 2592 * 20, assauts: 9, fois: 1 }, 20)).toBe('Conquise en 43 min 12 s, après 9 assauts.');
    expect(texteRecord({ tics: 600, assauts: 1, fois: 3 }, 20)).toBe('Conquise en 0 min 30 s, après 1 assaut (3 conquêtes).');
  });

  it('la fiche réunit biome, règle, météo, boss, état et record', () => {
    const records: Records = { '7': { tics: 40 * 60 * 20, assauts: 11, fois: 1 } };
    const c = { actuelle: 8, records, tps: 20, ticsActuels: 20 * 125 };
    const f7 = fichePlanete(7, c);
    expect(f7.titre).toBe('Planète 7 : Banquise');
    expect(f7.etat).toBe('conquise');
    expect(f7.regle).toBe('Grand froid');
    expect(f7.meteo).toBe('Blizzard');
    expect(f7.lignes.length).toBeGreaterThan(0);
    expect(f7.lignes.some((l) => l.startsWith('Météo'))).toBe(false);
    expect(f7.boss.join(' ')).toContain('Zeppelin-forteresse');
    expect(f7.record).toBe('Conquise en 40 min 00 s, après 11 assauts.');
    const f8 = fichePlanete(8, c);
    expect(f8.etat).toBe('actuelle');
    expect(f8.etatTexte).toContain('2 min 05 s');
    expect(f8.record).toBeNull();
    expect(fichePlanete(8, { ...c, conquiseActuelle: true }).etatTexte).toContain('essaimer');
    const f9 = fichePlanete(9, c);
    expect(f9.etat).toBe('voilee');
    expect(f9.etatTexte).toContain('Prochaine');
    const f11 = fichePlanete(11, c);
    expect(f11.biome).toBe('Volcan');
    expect(f11.meteo).toBe('Éruption');
    expect(f11.etatTexte).toContain('3 essaimages');
    const f1 = fichePlanete(1, { actuelle: 1, records: {}, tps: 20 });
    expect(f1.boss).toEqual(['Rouleau-forge (assaut 5)', 'Moissonneuse-trancheuse (assaut 11)', 'Mécha-goliath (dès l’assaut 13, une fois le stade 4 atteint)', 'Croiseur aérien (assaut 20)']);
    // aucun tiret long dans les textes montrés
    for (let n = 1; n <= NB_PLANETES; n++) {
      const f = fichePlanete(n, c);
      const tout = [f.titre, f.etatTexte, f.desc, f.regle, f.meteo, f.meteoDesc, ...f.lignes, ...f.boss, f.record ?? ''].join(' ');
      expect(new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']').test(tout)).toBe(false);
      expect(f.desc.length).toBeGreaterThan(10);
    }
  });
});

describe('carte galactique : caméra', () => {
  it('le zoom entier montre toute la spirale, en portrait comme en paysage', () => {
    for (const [w, h] of [[412, 860], [1280, 800], [860, 412]]) {
      const z = zoomEntier(w, h, NB_PLANETES);
      for (let n = 1; n <= NB_PLANETES; n++) {
        const p = positionPlanete(n);
        const x = w / 2 + p.x * z, y = h / 2 + p.y * z, r = rayonPlanete(n) * z;
        expect(x - r).toBeGreaterThanOrEqual(0); expect(x + r).toBeLessThanOrEqual(w);
        expect(y - r).toBeGreaterThanOrEqual(0); expect(y + r).toBeLessThanOrEqual(h);
      }
    }
  });

  it('zoomer autour d\'un point garde ce point sous le doigt, dans les limites', () => {
    const w = 412, h = 860;
    const v: Vue = { x: 0.4, y: -0.3, z: zoomEntier(w, h, 33) * 1.5 };
    const px = 300, py = 500;
    const wx = v.x + (px - w / 2) / v.z, wy = v.y + (py - h / 2) / v.z;
    zoomerAutour(v, 1.4, px, py, w, h, 33);
    expect(v.x + (px - w / 2) / v.z).toBeCloseTo(wx, 6);
    expect(v.y + (py - h / 2) / v.z).toBeCloseTo(wy, 6);
    const l = limitesZoom(w, h, 33);
    for (let i = 0; i < 30; i++) zoomerAutour(v, 2, px, py, w, h, 33);
    expect(v.z).toBeCloseTo(l.max, 6);
    for (let i = 0; i < 30; i++) zoomerAutour(v, 0.5, px, py, w, h, 33);
    expect(v.z).toBeCloseTo(l.min, 6);
    expect(l.max).toBeGreaterThan(l.min * 3);
    const loin: Vue = { x: 99, y: -99, z: 1 };
    bornerVue(loin, w, h, 33);
    expect(Math.abs(loin.x)).toBeLessThanOrEqual(rayonCarte(33));
    expect(Math.abs(loin.y)).toBeLessThanOrEqual(rayonCarte(33));
    expect(loin.z).toBe(l.min);
  });

  it('toucher une planète la trouve, toucher le vide ne trouve rien', () => {
    const w = 412, h = 860;
    const v: Vue = { x: 0, y: 0, z: zoomEntier(w, h, 33) };
    for (let n = 1; n <= NB_PLANETES; n++) {
      const p = positionPlanete(n);
      expect(planeteSous(v, w / 2 + p.x * v.z, h / 2 + p.y * v.z, w, h, 33)).toBe(n);
    }
    expect(planeteSous(v, 3, 3, w, h, 33)).toBe(0);
    // entre deux planètes : la plus proche gagne
    const a = positionPlanete(10), b = positionPlanete(11);
    const mx = w / 2 + (a.x * 0.6 + b.x * 0.4) * v.z, my = h / 2 + (a.y * 0.6 + b.y * 0.4) * v.z;
    expect(planeteSous(v, mx, my, w, h, 33)).toBe(10);
  });
});

describe('carte galactique : voyage de la comète', () => {
  it('dure de 4 à 6 s, plus court en Effets réduits, étapes dans l\'ordre', () => {
    expect(CHRONO_VOYAGE.fin).toBeGreaterThanOrEqual(4);
    expect(CHRONO_VOYAGE.fin).toBeLessThanOrEqual(6);
    expect(CHRONO_VOYAGE_REDUIT.fin).toBeLessThan(CHRONO_VOYAGE.fin);
    for (const c of [CHRONO_VOYAGE, CHRONO_VOYAGE_REDUIT]) {
      expect(c.mid).toBeGreaterThan(TAP_DELAI);
      expect(c.depart).toBeGreaterThan(c.mid);
      expect(c.arrivee).toBeGreaterThan(c.depart);
      expect(c.zoom).toBeGreaterThan(c.arrivee);
      expect(c.fin).toBeGreaterThan(c.zoom);
    }
    expect(chronoVoyage(false)).toBe(CHRONO_VOYAGE);
    expect(chronoVoyage(true)).toBe(CHRONO_VOYAGE_REDUIT);
  });

  it('suit l\'option Cinématique d\'arrivée', () => {
    expect(jouerVoyage('oui')).toBe(true);
    expect(jouerVoyage('')).toBe(true);
    expect(jouerVoyage('non')).toBe(false);
  });

  it('un toucher saute à l\'arrivée puis au fondu, jamais avant le délai ni en arrière', () => {
    const c = CHRONO_VOYAGE;
    expect(apresTapVoyage(0.1, c)).toBeNull();
    expect(apresTapVoyage(TAP_DELAI + 0.01, c)).toBe(c.arrivee);
    expect(apresTapVoyage(2, c)).toBe(c.arrivee);
    expect(apresTapVoyage(c.arrivee + 0.2, c)).toBe(c.zoom);
    expect(apresTapVoyage(c.zoom + 0.1, c)).toBeNull();
    // le saut passe toujours après le changement de monde
    expect(c.arrivee).toBeGreaterThan(c.mid);
  });

  it('la comète part de la planète conquise et arrive à la suivante, sans jamais reculer', () => {
    const c = CHRONO_VOYAGE;
    expect(progresComete(0, c)).toBe(0);
    expect(progresComete(c.depart, c)).toBe(0);
    expect(progresComete(c.arrivee, c)).toBe(1);
    expect(progresComete(c.fin, c)).toBe(1);
    let prec = 0;
    for (let t = 0; t <= c.fin; t += 0.05) { const p = progresComete(t, c); expect(p).toBeGreaterThanOrEqual(prec); prec = p; }
    // la carte couvre le jeu avant le changement de monde
    expect(opaciteCarte(c.mid, c)).toBe(1);
    expect(opaciteCarte(0, c)).toBe(0);
    expect(fonduFinal(c.zoom, c)).toBe(0);
    expect(fonduFinal(c.fin, c)).toBe(1);
    expect(marqueDepart(c.depart, c, false)).toBe(1);
    expect(marqueDepart(0, c, true)).toBe(1);
  });

  it('la caméra cadre les deux planètes, puis plonge vers l\'arrivée ; rien ne bouge en Effets réduits', () => {
    const c = CHRONO_VOYAGE, w = 412, h = 860;
    const v: Vue = { x: 0, y: 0, z: 1 };
    for (const de of [1, 6, 10, 32]) {
      const a = positionPlanete(de), b = positionPlanete(de + 1);
      vueVoyage(c.depart, c, de, w, h, false, v);
      for (const p of [a, b]) {
        const x = w / 2 + (p.x - v.x) * v.z, y = h / 2 + (p.y - v.y) * v.z;
        expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(w);
        expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(h);
      }
      const z0 = v.z;
      vueVoyage(c.fin, c, de, w, h, false, v);
      expect(v.x).toBeCloseTo(b.x, 6); expect(v.y).toBeCloseTo(b.y, 6);
      // la planète d'arrivée emplit l'écran
      expect(rayonPlanete(de + 1) * v.z).toBeGreaterThan(Math.hypot(w, h) / 2);
      expect(v.z).toBeGreaterThan(z0 * 5);
      const r1: Vue = { x: 0, y: 0, z: 1 }, r2: Vue = { x: 0, y: 0, z: 1 };
      vueVoyage(0.2, CHRONO_VOYAGE_REDUIT, de, w, h, true, r1);
      vueVoyage(2.5, CHRONO_VOYAGE_REDUIT, de, w, h, true, r2);
      expect(r2).toEqual(r1);
    }
    expect(progresZoom(c.arrivee, c, false)).toBe(0);
    expect(progresZoom(c.fin, c, false)).toBe(1);
    expect(progresZoom(c.fin, c, true)).toBe(0);
  });
});

describe('carte galactique : son', () => {
  it('la nappe reste douce, sous l\'essaim et l\'assaut ; nulle en muet', () => {
    expect(PIC_NAPPE).toBeLessThan(PIC_ESSAIM);
    expect(PIC_NAPPE).toBeLessThan(PIC_ASSAUT);
    expect(niveauNappe(0.4, false)).toBeCloseTo(PIC_NAPPE, 9);
    expect(niveauNappe(1, false)).toBeCloseTo(PIC_NAPPE, 9);
    expect(niveauNappe(0.2, false)).toBeCloseTo(PIC_NAPPE / 2, 9);
    expect(niveauNappe(0.4, true)).toBe(0);
    expect(niveauNappe(0, false)).toBe(0);
    expect(PARTS_NAPPE.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1.0001);
    expect(ACCORD_NAPPE.length).toBeGreaterThanOrEqual(3);
  });

  it('le souffle de la comète passe sous l\'impact de la chute et sous l\'alerte d\'assaut', () => {
    expect(PIC_COMETE).toBeLessThan(PIC_IMPACT);
    expect(PIC_COMETE).toBeLessThan(PIC_ASSAUT);
    expect(PARTS_COMETE.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1.0001);
  });
});
