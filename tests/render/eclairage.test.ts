import { describe, expect, it } from 'vitest';
import {
  ALPHA_CONTRASTE, ALPHA_ECLAIRAGE, PRIORITE, TamponLumieres, eclairageActif, forceEclair, forceExplosion, forceLumiere,
  niveauEclairage, obscurite, reglagesEclairage, scintillement, scoreLumiere, visible,
} from '../../src/render/eclairageMath';

describe('niveau selon la qualité', () => {
  it('Basse : aucun éclairage (comportement actuel)', () => {
    expect(niveauEclairage('basse', true, 0.5)).toBe(0);
    expect(niveauEclairage('basse', false, 1)).toBe(0);
  });
  it('Moyenne : lumières principales, Haute : tout', () => {
    expect(niveauEclairage('moyenne', true, 0.8)).toBe(1);
    expect(niveauEclairage('haute', false, 1)).toBe(2);
  });
  it('Auto suit le cran adaptatif', () => {
    expect(niveauEclairage('auto', false, 1)).toBe(2);
    expect(niveauEclairage('auto', true, 0.8)).toBe(1);
    expect(niveauEclairage('auto', true, 0.5)).toBe(0);
  });
});

describe('réglages', () => {
  it('niveau 0 : rien, aucune obscurité, jamais actif', () => {
    const r = reglagesEclairage(0, false, false);
    expect(r.cap).toBe(0);
    expect(obscurite(1, r)).toBe(0);
    expect(eclairageActif(1, r)).toBe(false);
  });
  it('Moyenne : moins de lumières, couche plus petite, sans veines ni bibittes', () => {
    const m = reglagesEclairage(1, false, false), h = reglagesEclairage(2, false, false);
    expect(m.cap).toBeLessThan(h.cap);
    expect(m.echelle).toBeLessThan(h.echelle);
    expect(h.echelle).toBeLessThanOrEqual(0.5);
    expect(m.fines).toBe(false);
    expect(h.fines).toBe(true);
  });
  it('Effets réduits : pas de scintillement, nuit moins sombre', () => {
    const c = reglagesEclairage(2, true, false), n = reglagesEclairage(2, false, false);
    expect(c.scintille).toBe(false);
    expect(n.scintille).toBe(true);
    expect(c.alphaMax).toBeLessThan(n.alphaMax);
    expect(scintillement(3.3, 5, false)).toBe(1);
    expect(scintillement(3.3, 5, true)).not.toBe(1);
  });
  it('Contraste élevé : la nuit reste peu sombre', () => {
    const r = reglagesEclairage(2, false, true);
    expect(r.alphaMax).toBe(ALPHA_CONTRASTE);
    expect(ALPHA_CONTRASTE).toBeLessThan(ALPHA_ECLAIRAGE / 2);
  });
  it('rien de jour : inactif sous le seuil, obscurité nulle', () => {
    const r = reglagesEclairage(2, false, false);
    expect(eclairageActif(0, r)).toBe(false);
    expect(eclairageActif(0.05, r)).toBe(false);
    expect(eclairageActif(0.3, r)).toBe(true);
    expect(obscurite(0, r)).toBe(0);
    expect(obscurite(1, r)).toBe(r.alphaMax);
    expect(obscurite(2, r)).toBe(r.alphaMax);
  });
  it('la force des lumières monte avec la nuit', () => {
    expect(forceLumiere(0)).toBe(0);
    expect(forceLumiere(0.3)).toBeGreaterThan(0);
    expect(forceLumiere(1)).toBe(1);
  });
});

describe('choix des lumières', () => {
  it('écarte celles qui sont hors de l\'écran', () => {
    const t = new TamponLumieres();
    t.ajouter('organe', 50, 50, 20, 1);
    t.ajouter('organe', -100, 50, 20, 1);
    t.ajouter('organe', 500, 50, 20, 1);
    t.ajouter('organe', -15, 50, 20, 1);
    expect(t.choisir(200, 200, 10)).toBe(2);
    expect(visible({ x: -15, y: 50, rayon: 20 }, 200, 200)).toBe(true);
    expect(visible({ x: -25, y: 50, rayon: 20 }, 200, 200)).toBe(false);
  });
  it('plafonne le nombre et garde les plus prioritaires', () => {
    const t = new TamponLumieres();
    for (let i = 0; i < 10; i++) t.ajouter('veine', 100, 100, 10, 1);
    t.ajouter('cerveau', 5, 5, 10, 1);
    t.ajouter('eclair', 190, 190, 10, 1);
    expect(t.choisir(200, 200, 3)).toBe(3);
    const genres = t.liste.slice(0, 3).map((l) => l.genre);
    expect(genres[0]).toBe('eclair');
    expect(genres[1]).toBe('cerveau');
    expect(genres[2]).toBe('veine');
  });
  it('à priorité égale, la plus proche du centre passe d\'abord', () => {
    const t = new TamponLumieres();
    t.ajouter('organe', 10, 10, 30, 1, 0, 0, 1);
    t.ajouter('organe', 100, 100, 30, 1, 0, 0, 2);
    t.ajouter('organe', 160, 40, 30, 1, 0, 0, 3);
    t.choisir(200, 200, 2);
    expect(t.liste[0].graine).toBe(2);
    expect(t.n).toBe(2);
    expect(t.liste.slice(0, 2).some((l) => l.graine === 1)).toBe(false);
  });
  it('même sélection et même ordre que le tri complet, sans perdre ni dupliquer d\'objet du lot', () => {
    const genres = ['cerveau', 'organe', 'veine', 'bibitte', 'humain', 'eclair'] as const;
    let sd = 12345;
    const rnd = (): number => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let essai = 0; essai < 40; essai++) {
      const t = new TamponLumieres();
      const n = 5 + Math.floor(rnd() * 200), cap = 1 + Math.floor(rnd() * 80);
      for (let i = 0; i < n; i++) t.ajouter(genres[Math.floor(rnd() * genres.length)], Math.floor(rnd() * 12) * 20 - 20, Math.floor(rnd() * 12) * 20 - 20, 10 + rnd() * 30, 1, 0, 0, i);
      // référence : visibles dans l'ordre de compaction, tri stable décroissant, tronqué au plafond
      const copie = t.liste.slice(0, n).map((l) => ({ ...l }));
      const vis: typeof copie = [];
      const tmp = t.liste.slice(0, n);
      let m = 0;
      for (let i = 0; i < n; i++) if (visible(tmp[i], 200, 200)) { const x = tmp[m]; tmp[m] = tmp[i]; tmp[i] = x; m++; }
      for (let i = 0; i < m; i++) vis.push({ ...tmp[i] });
      const ref = vis.map((l, i) => ({ l, i, s: Math.fround(scoreLumiere(l, 200, 200)) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, cap).map((e) => e.l.graine);
      const avant = new Set(t.liste);
      const k = t.choisir(200, 200, cap);
      expect(k).toBe(Math.min(m, cap));
      expect(t.liste.slice(0, k).map((l) => l.graine)).toEqual(ref);
      expect(new Set(t.liste).size).toBe(avant.size);
      void copie;
    }
  });
  it('plafond nul ou tampon vide : aucune lumière', () => {
    const t = new TamponLumieres();
    expect(t.choisir(100, 100, 5)).toBe(0);
    t.ajouter('cerveau', 50, 50, 10, 1);
    expect(t.choisir(100, 100, 0)).toBe(0);
  });
  it('le tampon se réutilise sans croître', () => {
    const t = new TamponLumieres();
    for (let k = 0; k < 5; k++) { t.vider(); for (let i = 0; i < 40; i++) t.ajouter('organe', 50, 50, 10, 1); }
    expect(t.liste.length).toBe(40);
  });
  it('les dangers passent avant les organes et les veines', () => {
    expect(PRIORITE.humain).toBeGreaterThan(PRIORITE.organe);
    expect(PRIORITE.projecteur).toBeGreaterThan(PRIORITE.veine);
    expect(scoreLumiere({ genre: 'humain', x: 0, y: 0 }, 200, 200)).toBeGreaterThan(scoreLumiere({ genre: 'veine', x: 100, y: 100 }, 200, 200));
  });
});

describe('éclairs et explosions', () => {
  it('l\'éclair est vif puis retombe, nul hors de sa durée', () => {
    expect(forceEclair(-1)).toBe(0);
    expect(forceEclair(0)).toBe(1);
    expect(forceEclair(5)).toBeLessThan(1);
    expect(forceEclair(5)).toBeGreaterThan(0);
    expect(forceEclair(20)).toBe(0);
  });
  it('l\'explosion est bornée entre 0 et 1', () => {
    expect(forceExplosion(2)).toBe(1);
    expect(forceExplosion(-1)).toBe(0);
    expect(forceExplosion(0.4)).toBe(0.4);
  });
});
