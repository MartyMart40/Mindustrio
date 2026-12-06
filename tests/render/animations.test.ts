import { describe, expect, it } from 'vitest';
import { CREATURES, HUMANS } from '../../src/content/content';
import type { CreatureId, Fx, HumanId } from '../../src/sim/types';
import {
  Animations, DUREE_CHUTE, DUREE_ECLAIR, DUREE_MORSURE, DUREE_RECUL, FASES, SEUIL_ARRET,
  actionsAnimees, avancementChute, avancerHorloge, avancerPhase, cadenceVol, courbeEclair, courbeMorsure, courbeRecul,
  departHorloge, echelleChute, enMarche, fouleeHumain, imageDePhase, imageHumain, marcheAnimee, modeAnim, niveauAnimation,
  opaciteChute, recroquevillement, rotationChute, seRecroqueville, tempsImage, tombeEnMourant, vitesseLissee,
} from '../../src/render/animations';

const TYPES = Object.keys(HUMANS) as HumanId[];

describe('niveau d\'animation selon la qualité', () => {
  it('Basse : comportement d\'avant, aucune animation', () => {
    const n = niveauAnimation('basse', false, false);
    expect(n).toBe('ancien');
    expect(marcheAnimee(n)).toBe(false);
    expect(actionsAnimees(n)).toBe(false);
  });
  it('Moyenne : marche et ailes, sans les gestes ponctuels', () => {
    const n = niveauAnimation('moyenne', false, false);
    expect(marcheAnimee(n)).toBe(true);
    expect(actionsAnimees(n)).toBe(false);
  });
  it('Haute : tout', () => {
    const n = niveauAnimation('haute', false, false);
    expect(marcheAnimee(n) && actionsAnimees(n)).toBe(true);
  });
  it('Auto : Haute, ou Moyenne quand la résolution adaptative a baissé', () => {
    expect(niveauAnimation('auto', false, false)).toBe('complet');
    expect(niveauAnimation('auto', true, false)).toBe('marche');
    // une préférence explicite Haute ne se dégrade pas
    expect(niveauAnimation('haute', true, false)).toBe('complet');
  });
  it('Effets réduits : pose fixe, quelle que soit la qualité', () => {
    for (const q of ['auto', 'basse', 'moyenne', 'haute']) {
      const n = niveauAnimation(q, false, true);
      expect(n).toBe('fixe');
      expect(marcheAnimee(n) || actionsAnimees(n)).toBe(false);
    }
  });
});

describe('phase de marche selon la vitesse réelle', () => {
  it('la phase avance proportionnellement à la distance parcourue', () => {
    const f = fouleeHumain('soldat');
    const p1 = avancerPhase(0, 0.4, f), p2 = avancerPhase(0, 0.8, f);
    expect(p2).toBeCloseTo(2 * p1, 10);
    expect(avancerPhase(0, f, f)).toBeCloseTo(1, 10);
  });
  it('immobile : la phase ne bouge pas ; un téléport est ignoré', () => {
    expect(avancerPhase(0.3, 0, 0.8)).toBe(0.3);
    expect(avancerPhase(0.3, 5, 0.8)).toBe(0.3);
    expect(avancerPhase(0.3, 0.1, 0)).toBe(0.3);
  });
  it('un type rapide fait moins de cycles qu\'un lourd par tuile : les foulées vont du léger au pesant', () => {
    expect(fouleeHumain('mecha')).toBeGreaterThan(fouleeHumain('soldat'));
    expect(fouleeHumain('titan')).toBeGreaterThan(fouleeHumain('soldat'));
  });
  it('l\'image clé suit la phase, en boucle sur FASES images', () => {
    expect(FASES).toBe(4);
    expect(imageDePhase(0)).toBe(0);
    expect(imageDePhase(0.26)).toBe(1);
    expect(imageDePhase(0.51)).toBe(2);
    expect(imageDePhase(0.99)).toBe(3);
    expect(imageDePhase(1.01)).toBe(0);
    expect(imageDePhase(7.8)).toBe(3);
  });
  it('vitesse lissée : converge vers la vitesse réelle, et retombe à l\'arrêt', () => {
    let v = 0;
    for (let i = 0; i < 60; i++) v = vitesseLissee(v, 1.5 / 60, 1 / 60);
    expect(v).toBeCloseTo(1.5, 1);
    expect(enMarche(v)).toBe(true);
    for (let i = 0; i < 60; i++) v = vitesseLissee(v, 0, 1 / 60);
    expect(v).toBeLessThan(SEUIL_ARRET);
    expect(enMarche(v)).toBe(false);
  });
  it('vitesse lissée : pas de saut sur un temps nul ou un téléport', () => {
    expect(vitesseLissee(1, 0.5, 0)).toBe(1);
    expect(vitesseLissee(1, 9, 0.016)).toBe(1);
  });
  it('à l\'arrêt, un fantassin prend la pose immobile (image 0) ; en marche, l\'image de sa phase', () => {
    expect(imageHumain('soldat', 0.6, 0)).toBe(0);
    expect(imageHumain('soldat', 0.6, 1.5)).toBe(2);
    expect(imageHumain('mecha', 0.3, 0.02)).toBe(0);
  });
  it('les volants tournent même à l\'arrêt', () => {
    expect(imageHumain('drone', 0.6, 0)).toBe(2);
    expect(cadenceVol('drone')).toBeGreaterThan(0);
    expect(cadenceVol('croiseur')).toBeGreaterThan(0);
  });
  it('chaque type a un mode ; les volants n\'ont pas de foulée, les autres oui', () => {
    for (const t of TYPES) {
      const m = modeAnim(t);
      expect(['pied', 'pattes', 'roues', 'vol']).toContain(m);
      if (m === 'vol') { expect(fouleeHumain(t)).toBe(0); expect(cadenceVol(t)).toBeGreaterThan(0); }
      else expect(fouleeHumain(t)).toBeGreaterThan(0);
      expect(HUMANS[t].flying === true).toBe(m === 'vol');
    }
  });
  it('les quatre images clés d\'un type à pattes donnent des temps distincts, la première à t = 0', () => {
    for (const t of ['renifleur', 'marcheur', 'titan', 'mecha'] as HumanId[]) {
      const ts = [0, 1, 2, 3].map((k) => tempsImage(t, k));
      expect(ts[0]).toBe(0);
      expect(new Set(ts).size).toBe(4);
    }
  });
});

describe('horloge de pas des bibittes', () => {
  it('une rampante à l\'arrêt ne fait pas avancer ses pattes ; en course, proportionnellement à sa vitesse', () => {
    expect(avancerHorloge(1, 0.016, 0, 2.4, false)).toBe(1);
    const lent = avancerHorloge(1, 0.1, 1.2, 2.4, false) - 1, vite = avancerHorloge(1, 0.1, 2.4, 2.4, false) - 1;
    expect(vite).toBeCloseTo(0.1, 10);
    expect(lent).toBeCloseTo(0.05, 10);
  });
  it('plafonné à deux fois la cadence nominale', () => {
    expect(avancerHorloge(0, 0.1, 99, 2.4, false)).toBeCloseTo(0.2, 10);
  });
  it('une volante bat des ailes tout le temps', () => {
    expect(avancerHorloge(1, 0.016, 0, 4.4, true)).toBeCloseTo(1.016, 10);
  });
  it('un grand saut de temps (onglet en arrière-plan) n\'emballe pas l\'horloge', () => {
    expect(avancerHorloge(1, 5, 2, 2, true)).toBe(1);
  });
  it('le départ est décalé par unité et jamais nul', () => {
    const d = new Set<number>();
    for (let id = 1; id < 40; id++) { const h = departHorloge(id); expect(h).toBeGreaterThan(0); d.add(Math.round(h * 1000)); }
    expect(d.size).toBeGreaterThan(30);
  });
});

describe('chute, recul, éclair et morsure', () => {
  it('la chute dure 0,3 s : avancement de 0 à 1, rotation et affaissement croissants, opacité qui retombe', () => {
    expect(DUREE_CHUTE).toBeCloseTo(0.3, 10);
    expect(avancementChute(0)).toBe(0);
    expect(avancementChute(0.15)).toBeCloseTo(0.5, 10);
    expect(avancementChute(0.3)).toBe(1);
    expect(avancementChute(5)).toBe(1);
    expect(Math.abs(rotationChute(0.5, 1))).toBeGreaterThan(Math.abs(rotationChute(0.2, 1)));
    expect(rotationChute(1, -1)).toBeLessThan(0);
    expect(echelleChute(0)).toBe(1);
    expect(echelleChute(1)).toBeLessThan(0.75);
    expect(opaciteChute(0.3)).toBe(1);
    expect(opaciteChute(1)).toBe(0);
    expect(opaciteChute(0.75)).toBeCloseTo(0.5, 10);
  });
  it('la bibitte se recroqueville : écrasée en fin de course', () => {
    const a = recroquevillement(0), b = recroquevillement(1);
    expect(a.sx).toBe(1); expect(a.sy).toBe(1);
    expect(b.sx).toBeLessThan(0.7); expect(b.sy).toBeLessThan(0.85);
  });
  it('recul, éclair et morsure : nuls hors de leur fenêtre, positifs dedans, bornés à 1', () => {
    for (const [fn, d] of [[courbeRecul, DUREE_RECUL], [courbeEclair, DUREE_ECLAIR], [courbeMorsure, DUREE_MORSURE]] as const) {
      expect(fn(-1)).toBe(0);
      expect(fn(d)).toBe(0);
      expect(fn(d + 1)).toBe(0);
      let max = 0;
      for (let i = 1; i < 20; i++) { const v = fn(d * i / 20); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); max = Math.max(max, v); }
      expect(max).toBeGreaterThan(0.5);
    }
  });
  it('qui tombe en mourant : les fantassins et le chien, pas les machines, les volants ni les boss', () => {
    expect(tombeEnMourant('soldat')).toBe(true);
    expect(tombeEnMourant('renifleur')).toBe(true);
    for (const t of ['titan', 'marcheur', 'camion', 'drone', 'barge', 'mecha', 'croiseur'] as HumanId[]) expect(tombeEnMourant(t)).toBe(false);
  });
  it('qui se recroqueville : les rampantes, pas les volantes, kamikazes, nuées, fouisseuses ni géantes', () => {
    expect(seRecroqueville(CREATURES.rampant)).toBe(true);
    for (const t of ['libellule', 'bombe', 'moucheron', 'fouisseuse', 'behemoth'] as CreatureId[]) expect(seRecroqueville(CREATURES[t])).toBe(false);
  });
});

describe('lecture des effets de la simulation', () => {
  const humans = new Map([[1, { x: 10, y: 10, type: 'soldat' }], [2, { x: 12, y: 10, type: 'soldat' }]]);
  const bibittes = new Map([[7, { x: 5, y: 5, type: 'rampant' }]]);
  const fx = (kind: Fx['kind'], x1: number, y1: number, x2: number, y2: number, humain: boolean, id?: string): Fx => ({ kind, x1, y1, x2, y2, ttl: 6, humain, ...(id ? { id } : {}) });

  it('un tir retrouve son tireur par sa position et date son recul', () => {
    const A = new Animations();
    const f1 = A.fiche(1, 'soldat', true, 10, 10, 0, 0), f2 = A.fiche(2, 'soldat', true, 12, 10, 0, 0);
    A.observer([], 100, 1, 1, humans, bibittes);
    A.observer([fx('tir', 10.1, 10, 20, 10, true)], 101, 1.5, 2, humans, bibittes);
    expect(f1.tir).toBe(1.5);
    expect(f2.tir).toBeLessThan(0);
  });
  it('un effet déjà lu n\'est pas relu', () => {
    const A = new Animations();
    const f1 = A.fiche(1, 'soldat', true, 10, 10, 0, 0);
    const e = fx('tir', 10, 10, 20, 10, true);
    A.observer([], 100, 1, 1, humans, bibittes);
    A.observer([e], 101, 1.5, 2, humans, bibittes);
    A.observer([e], 102, 2.5, 3, humans, bibittes);
    expect(f1.tir).toBe(1.5);
  });
  it('une morsure date l\'avancée de la bibitte la plus proche, et ignore celles des défenses', () => {
    const A = new Animations();
    const b = A.fiche(7, 'rampant', false, 5, 5, 0, 0);
    A.observer([], 100, 1, 1, humans, bibittes);
    A.observer([fx('morsure', 9, 9, 10, 10, false)], 101, 2, 2, humans, bibittes);
    expect(b.mord).toBeLessThan(0);
    A.observer([fx('morsure', 5.05, 5, 6, 5, false)], 102, 3, 3, humans, bibittes);
    expect(b.mord).toBe(3);
  });
  it('une mort à l\'écran lance une chute à la dernière position dessinée, et libère la fiche', () => {
    const A = new Animations();
    const f = A.fiche(1, 'soldat', true, 10, 10, 1.2, 0);
    f.vu = 5; f.col = '#5fb0ff';
    A.observer([], 100, 1, 5, humans, bibittes);
    A.observer([fx('mort', 10, 10, 10.2, 10.1, true, 'soldat')], 101, 2, 6, humans, bibittes);
    expect(A.tenirChutes(2.1)).toBe(1);
    const c = A.chutes.find((x) => x.actif)!;
    expect(c.type).toBe('soldat');
    expect(c.ang).toBeCloseTo(1.2, 10);
    expect(c.humain).toBe(true);
    // la chute se termine après 0,3 s
    expect(A.tenirChutes(2.31)).toBe(0);
  });
  it('une mort hors écran (unité pas vue récemment) ou d\'une machine ne lance aucune chute', () => {
    const A = new Animations();
    const f = A.fiche(1, 'soldat', true, 10, 10, 0, 0);
    f.vu = 1;
    A.observer([], 100, 1, 50, humans, bibittes);
    A.observer([fx('mort', 10, 10, 10, 10, true, 'soldat')], 101, 2, 51, humans, bibittes);
    expect(A.tenirChutes(2.1)).toBe(0);
    const m = A.fiche(3, 'titan', true, 0, 0, 0, 0);
    m.vu = 50;
    A.observer([fx('mort', 0, 0, 0, 0, true, 'titan')], 102, 2, 51, humans, bibittes);
    expect(A.tenirChutes(2.1)).toBe(0);
  });
  it('un chargement de sauvegarde (saut de tic) n\'en rejoue pas les effets', () => {
    const A = new Animations();
    const f = A.fiche(1, 'soldat', true, 10, 10, 0, 0);
    A.observer([], 100, 1, 1, humans, bibittes);
    A.observer([fx('tir', 10, 10, 20, 10, true)], 5000, 2, 2, humans, bibittes);
    expect(f.tir).toBeLessThan(0);
  });
});
