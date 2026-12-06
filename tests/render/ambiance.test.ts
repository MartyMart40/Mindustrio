import { describe, expect, it } from 'vitest';
import { AMBIANCE_MAX, detailAnime, detailFixe, eclatLucioles, eclatPapillons, forceVent, reglagesAmbiance, retenu } from '../../src/render/ambiance';
import { hash2 } from '../../src/render/terrain';
import {
  ARC_TICS, LUCIOLES_MAX, POLLEN_MAX, auroreDeLaNuit, brumeAube, etatAmbianceCiel, etoileFilante, forceArc, formeStyle, hash01,
  luciolesDuBiome, niveauAmbianceCiel, nouvelEtatCiel, phaseJour, pollenDuBiome, rayonsSoleil, reglagesAmbianceCiel,
} from '../../src/render/ambianceCielMath';
import type { EntreeCiel } from '../../src/render/ambianceCielMath';
import { PERIODE_JOUR, teinteCycle } from '../../src/render/cielMath';

const BIOMES = ['prairie', 'marais', 'steppe', 'massif', 'jungle', 'cendres', 'banquise'];

describe('reglagesAmbiance', () => {
  it('pleine densité en Haute avec effets complets', () => {
    const r = reglagesAmbiance('haute', 'complets', false, false, true);
    expect(r).toEqual({ anim: true, densite: 1, max: AMBIANCE_MAX, jourNuit: true });
  });
  it('coupe les animations en Effets réduits et en mouvement réduit', () => {
    for (const r of [reglagesAmbiance('haute', 'reduits', false, false, true), reglagesAmbiance('haute', 'complets', true, false, true)]) {
      expect(r.anim).toBe(false);
      expect(r.max).toBe(0);
      expect(r.densite).toBe(0);
    }
  });
  it('diminue la densité en Basse et en Moyenne', () => {
    const haute = reglagesAmbiance('haute', 'complets', false, false, true);
    const moy = reglagesAmbiance('moyenne', 'complets', false, true, true);
    const basse = reglagesAmbiance('basse', 'complets', false, true, true);
    expect(basse.densite).toBeLessThan(moy.densite);
    expect(moy.densite).toBeLessThan(haute.densite);
    expect(basse.max).toBeLessThan(moy.max);
  });
  it('en Auto, le mode simplifié réduit la densité', () => {
    expect(reglagesAmbiance('auto', 'complets', false, true, true).densite).toBeLessThan(reglagesAmbiance('auto', 'complets', false, false, true).densite);
  });
});

describe('retenu', () => {
  it('garde une part proportionnelle à la densité', () => {
    let n = 0;
    for (let i = 0; i < 2000; i++) if (retenu(hash2(i, 3, 96), 0.45)) n++;
    expect(n / 2000).toBeGreaterThan(0.4);
    expect(n / 2000).toBeLessThan(0.5);
    expect(retenu(0.99, 1)).toBe(true);
    expect(retenu(0, 0)).toBe(false);
  });
});

describe('vent et cycle', () => {
  it('le vent triple en pleine tempête de poussière', () => {
    expect(forceVent(false, 1)).toBe(1);
    expect(forceVent(true, 0)).toBe(1);
    expect(forceVent(true, 1)).toBe(3);
    expect(forceVent(true, 7)).toBe(3);
  });
  it('lucioles la nuit, papillons le jour', () => {
    expect(eclatLucioles(0)).toBe(0);
    expect(eclatLucioles(1)).toBe(1);
    expect(eclatPapillons(0)).toBe(1);
    expect(eclatPapillons(1)).toBe(0);
  });
});

describe('detailAnime', () => {
  const compte = (biome: string, terrain: number, rive = false): Record<string, number> => {
    const n: Record<string, number> = {};
    for (let i = 0; i < 6000; i++) {
      const k = detailAnime(biome, terrain, hash2(i, 5, 91), rive);
      if (k) n[k] = (n[k] ?? 0) + 1;
    }
    return n;
  };
  it('est déterministe', () => {
    for (const b of BIOMES) for (let i = 0; i < 50; i++) expect(detailAnime(b, 0, hash2(i, 1, 91), false)).toBe(detailAnime(b, 0, hash2(i, 1, 91), false));
  });
  it('lucioles seulement en prairie et en jungle', () => {
    expect(compte('prairie', 0).luciole).toBeGreaterThan(0);
    expect(compte('jungle', 0).luciole).toBeGreaterThan(0);
    for (const b of ['marais', 'steppe', 'massif', 'cendres']) expect(compte(b, 0).luciole).toBeUndefined();
  });
  it('bulles dans le marais, braises dans les cendres, poussière dans la steppe', () => {
    expect(compte('marais', 2).bulle).toBeGreaterThan(0);
    expect(compte('cendres', 0).braise).toBeGreaterThan(0);
    expect(compte('cendres', 0).fumee).toBeGreaterThan(0);
    expect(compte('steppe', 0).poussiere).toBeGreaterThan(0);
    expect(compte('prairie', 0).braise).toBeUndefined();
  });
  it('rides au bord de l\'eau plus fréquentes qu\'au large, jamais sur la roche', () => {
    expect(compte('prairie', 2, true).onde).toBeGreaterThan((compte('prairie', 2, false).onde ?? 0) * 3);
    for (const b of BIOMES) expect(compte(b, 1)).toEqual({});
  });
  it('la part de tuiles avec détail reste faible', () => {
    for (const b of BIOMES) {
      const total = Object.values(compte(b, 0)).reduce((a, c) => a + c, 0);
      expect(total / 6000).toBeLessThan(0.15);
    }
  });
  it('biome inconnu : comme la prairie', () => {
    expect(detailAnime('inconnu', 0, 0.001, false)).toBe(detailAnime('prairie', 0, 0.001, false));
  });
});

describe('detailFixe', () => {
  it('lichens et cailloux sur le massif seulement', () => {
    let l = 0, c = 0;
    for (let i = 0; i < 3000; i++) {
      const k = detailFixe('massif', 0, hash2(i, 2, 93));
      if (k === 'lichen') l++;
      if (k === 'caillou') c++;
    }
    expect(l).toBeGreaterThan(0);
    expect(c).toBeGreaterThan(0);
    expect(detailFixe('prairie', 0, 0.01)).toBeNull();
    expect(detailFixe('massif', 2, 0.01)).toBeNull();
  });
  it('nénuphars sur l\'eau du marais', () => {
    expect(detailFixe('marais', 2, 0.01)).toBe('nenuphar');
    expect(detailFixe('marais', 0, 0.01)).toBeNull();
  });
});


// ------------------------------------------------------------ ciel et air

const entree = (o: Partial<EntreeCiel> = {}): EntreeCiel => ({
  biome: 'prairie', planet: 1, tick: 0, nuit: 0, phase: 0, meteo: undefined, meteoForce: 0, fin: 0, contraste: false, ...o,
});

describe('niveau d\'ambiance du ciel par qualité', () => {
  it('Basse aucun, Moyenne niveau 1, Haute niveau 2', () => {
    expect(niveauAmbianceCiel('basse', false, 1)).toBe(0);
    expect(niveauAmbianceCiel('moyenne', true, 0.8)).toBe(1);
    expect(niveauAmbianceCiel('haute', false, 1)).toBe(2);
  });
  it('Auto suit le cran adaptatif', () => {
    expect(niveauAmbianceCiel('auto', false, 1)).toBe(2);
    expect(niveauAmbianceCiel('auto', true, 0.8)).toBe(1);
    expect(niveauAmbianceCiel('auto', true, 0.5)).toBe(0);
  });
  it('Moyenne : aurores, étoiles et brouillard léger seulement', () => {
    const r = reglagesAmbianceCiel(1, false, false);
    expect(r.aurore).toBe(true);
    expect(r.etoiles).toBeGreaterThan(0);
    expect(r.brouillard).toBe(1);
    expect(r.filantes || r.arc || r.rayons || r.pollen > 0 || r.lucioles > 0).toBe(false);
  });
  it('Haute : tout, avec plafonds de pollen et de lucioles', () => {
    const r = reglagesAmbianceCiel(2, false, false);
    expect(r.filantes && r.arc && r.rayons && r.aurore).toBe(true);
    expect(r.brouillard).toBe(2);
    expect(r.pollen).toBeLessThanOrEqual(POLLEN_MAX);
    expect(r.lucioles).toBeLessThanOrEqual(LUCIOLES_MAX);
    expect(r.lucioles).toBeLessThan(40);
  });
  it('Effets réduits : ni étoiles filantes, ni pollen, ni lucioles, aurores figées', () => {
    for (const r of [reglagesAmbianceCiel(2, true, false), reglagesAmbianceCiel(2, false, true)]) {
      expect(r.filantes).toBe(false);
      expect(r.pollen).toBe(0);
      expect(r.lucioles).toBe(0);
      expect(r.fige).toBe(true);
      expect(r.aurore).toBe(true);
    }
  });
  it('Basse : aucun effet', () => {
    const e = etatAmbianceCiel(reglagesAmbianceCiel(0, false, false), formeStyle('classique'), entree({ biome: 'banquise', nuit: 1, phase: 0.5 }), nouvelEtatCiel());
    expect(e.actif).toBe(false);
  });
});

describe('fenêtres du cycle', () => {
  it('le brouillard monte à l\'aube, culmine au lever du jour et se dissipe en une minute', () => {
    expect(brumeAube(0.5)).toBe(0);
    expect(brumeAube(0.8)).toBeGreaterThan(0.3);
    expect(brumeAube(0.866)).toBeGreaterThan(0.99);
    expect(brumeAube(0.866 + 900 / PERIODE_JOUR)).toBeLessThan(0.7);
    expect(brumeAube(0.866 + 1800 / PERIODE_JOUR + 0.001)).toBe(0);
    expect(brumeAube(0.3)).toBe(0);
  });
  it('l\'aube du modèle est bien celle du cycle : la nuit est tombée à 0 vers la phase 0,866', () => {
    expect(teinteCycle(Math.round(0.866 * PERIODE_JOUR)).nuit).toBeLessThan(0.02);
    expect(teinteCycle(Math.round(0.75 * PERIODE_JOUR)).nuit).toBeGreaterThan(0.3);
  });
  it('rayons de soleil seulement en fin de journée', () => {
    expect(rayonsSoleil(0)).toBe(0);
    expect(rayonsSoleil(0.1)).toBeGreaterThan(0.8);
    expect(rayonsSoleil(0.5)).toBe(0);
    expect(rayonsSoleil(0.9)).toBe(0);
  });
  it('phaseJour est périodique', () => {
    expect(phaseJour(PERIODE_JOUR * 3 + 100)).toBeCloseTo(100 / PERIODE_JOUR, 9);
  });
});

describe('aurores', () => {
  it('la banquise a son aurore chaque nuit, les autres biomes rarement', () => {
    for (let n = 0; n < 40; n++) expect(auroreDeLaNuit('banquise', n * PERIODE_JOUR, 7)).toBe(1);
    let avec = 0;
    for (let n = 0; n < 400; n++) if (auroreDeLaNuit('prairie', n * PERIODE_JOUR, 1) > 0) avec++;
    expect(avec).toBeGreaterThan(20);
    expect(avec).toBeLessThan(110);
  });
  it('une aurore de nuit claire seulement, pas de jour ni sous l\'orage', () => {
    const r = reglagesAmbianceCiel(2, false, false), s = formeStyle('classique');
    const sortie = nouvelEtatCiel();
    expect(etatAmbianceCiel(r, s, entree({ biome: 'banquise', nuit: 1, phase: 0.5 }), sortie).aurore).toBe(1);
    expect(etatAmbianceCiel(r, s, entree({ biome: 'banquise', nuit: 0, phase: 0 }), sortie).aurore).toBe(0);
    expect(etatAmbianceCiel(r, s, entree({ biome: 'banquise', nuit: 1, phase: 0.5, meteo: 'blizzard', meteoForce: 1 }), sortie).aurore).toBe(0);
  });
  it('Contraste élevé atténue', () => {
    const r = reglagesAmbianceCiel(2, false, false), s = formeStyle('classique');
    const a = etatAmbianceCiel(r, s, entree({ biome: 'banquise', nuit: 1, phase: 0.5, contraste: true }), nouvelEtatCiel()).aurore;
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(0.6);
  });
});

describe('étoiles filantes', () => {
  it('une par créneau de 40 s : 20 à 60 s d\'écart', () => {
    const f = { actif: false, age: 0, x: 0, y: 0, angle: 0 };
    const debuts: number[] = [];
    let avant = false;
    for (let t = 0; t < 4000; t += 0.05) {
      const a = etoileFilante(t, f).actif;
      if (a && !avant) debuts.push(t);
      avant = a;
    }
    expect(debuts.length).toBeGreaterThan(80);
    for (let i = 1; i < debuts.length; i++) {
      expect(debuts[i] - debuts[i - 1]).toBeGreaterThan(19.8);
      expect(debuts[i] - debuts[i - 1]).toBeLessThan(60.2);
    }
  });
  it('déterministe : même instant, même étoile', () => {
    const a = etoileFilante(1234.5, { actif: false, age: 0, x: 0, y: 0, angle: 0 });
    const b = etoileFilante(1234.5, { actif: false, age: 0, x: 0, y: 0, angle: 0 });
    expect(a).toEqual(b);
    expect(hash01(42)).toBe(hash01(42));
  });
  it('seulement en Haute, de nuit claire, hors Effets réduits', () => {
    const s = formeStyle('classique'), e = entree({ nuit: 1, phase: 0.5 });
    expect(etatAmbianceCiel(reglagesAmbianceCiel(2, false, false), s, e, nouvelEtatCiel()).filante).toBe(true);
    expect(etatAmbianceCiel(reglagesAmbianceCiel(1, false, false), s, e, nouvelEtatCiel()).filante).toBe(false);
    expect(etatAmbianceCiel(reglagesAmbianceCiel(2, true, false), s, e, nouvelEtatCiel()).filante).toBe(false);
    expect(etatAmbianceCiel(reglagesAmbianceCiel(2, false, false), s, entree({ nuit: 1, phase: 0.5, meteo: 'orage', meteoForce: 1 }), nouvelEtatCiel()).filante).toBe(false);
  });
});

describe('arc-en-ciel', () => {
  it('après une pluie de jour : monte, tient, se fane', () => {
    const fin = 1000;
    expect(forceArc(fin - 200, 'orage', fin, 0)).toBe(0);
    expect(forceArc(fin + 100, 'orage', fin, 0)).toBeGreaterThan(0.9);
    expect(forceArc(fin + 700, 'orage', fin, 0)).toBeGreaterThan(0.9);
    expect(forceArc(fin + ARC_TICS - 100, 'orage', fin, 0)).toBeLessThan(0.2);
    expect(forceArc(fin + ARC_TICS + 5, 'orage', fin, 0)).toBe(0);
  });
  it('seulement après une pluie, de jour', () => {
    expect(forceArc(1100, 'poussiere', 1000, 0)).toBe(0);
    expect(forceArc(1100, 'blizzard', 1000, 0)).toBe(0);
    expect(forceArc(1100, 'orage', 1000, 1)).toBe(0);
    expect(forceArc(1100, 'orage', 0, 0)).toBe(0);
    expect(forceArc(1100, 'crue', 1000, 0)).toBeGreaterThan(0.9);
  });
});

describe('pollen et lucioles par biome', () => {
  it('pollen en prairie seulement, lucioles près des lacs et forêts', () => {
    expect(BIOMES.filter(pollenDuBiome)).toEqual(['prairie']);
    expect(BIOMES.filter(luciolesDuBiome)).toEqual(['prairie', 'marais', 'massif', 'jungle']);
  });
  it('pollen le jour, lucioles la nuit', () => {
    const r = reglagesAmbianceCiel(2, false, false), s = formeStyle('classique'), o = nouvelEtatCiel();
    const jour = etatAmbianceCiel(r, s, entree({ nuit: 0, phase: 0 }), o);
    expect(jour.pollen).toBeGreaterThan(0.9);
    expect(jour.lucioles).toBe(0);
    const nuit = etatAmbianceCiel(r, s, entree({ nuit: 1, phase: 0.5 }), o);
    expect(nuit.pollen).toBe(0);
    expect(nuit.lucioles).toBeGreaterThan(0.9);
    expect(etatAmbianceCiel(r, s, entree({ biome: 'banquise', nuit: 1, phase: 0.5 }), o).lucioles).toBe(0);
    expect(etatAmbianceCiel(r, s, entree({ biome: 'steppe', nuit: 0, phase: 0 }), o).pollen).toBe(0);
  });
});

describe('styles', () => {
  it('Encre dessine en traits, Néon est plus vif', () => {
    expect(formeStyle('encre').trait).toBe(true);
    expect(formeStyle('classique').trait).toBe(false);
    expect(formeStyle('neon').vif).toBeGreaterThan(formeStyle('classique').vif);
  });
});
