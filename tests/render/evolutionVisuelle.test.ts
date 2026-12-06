import { describe, expect, it } from 'vitest';
import {
  ACCENTS, SEUIL_ANCIEN, SEUIL_MUR, TAILLE_DETAIL, VARIANTES_MAX, accentGenes, cleEvolution, couronneGenes, evolutionCerveau,
  ouvertureOeil, palierBlessure, palierBlessureOrgane, palierMaturite, qualiteEvo, varianteOrgane, varianteVide,
} from '../../src/render/evolutionVisuelle';
import type { Accent, Maturite, PalierBlessure, VarianteOrgane } from '../../src/render/evolutionVisuelle';
import { cleLutin } from '../../src/render/sprites';

function v(q: 'basse' | 'moyenne' | 'haute', m: Maturite, b: PalierBlessure, a: Accent = 'aucun', d = 24): VarianteOrgane {
  return varianteOrgane(q, m, b, a, d, varianteVide());
}

describe('maturité des organes', () => {
  it('passe de jeune à mûr puis ancien selon l\'âge', () => {
    expect(palierMaturite(0)).toBe(0);
    expect(palierMaturite(SEUIL_MUR - 1)).toBe(0);
    expect(palierMaturite(SEUIL_MUR)).toBe(1);
    expect(palierMaturite(SEUIL_ANCIEN - 1)).toBe(1);
    expect(palierMaturite(SEUIL_ANCIEN)).toBe(2);
  });
  it('traite une date de pose inconnue (ancienne sauvegarde) comme un organe ancien', () => {
    expect(palierMaturite(undefined)).toBe(2);
    expect(palierMaturite(NaN)).toBe(2);
  });
  it('garde un organe posé dans le futur jeune', () => { expect(palierMaturite(-50)).toBe(0); });
});

describe('palier de blessure', () => {
  it('est nul au-dessus de 60 % de vie', () => {
    expect(palierBlessure(1)).toBe(0);
    expect(palierBlessure(0.6)).toBe(0);
  });
  it('monte à mesure que la vie baisse : fissures, fissures étendues, suintement', () => {
    expect(palierBlessure(0.59)).toBe(1);
    expect(palierBlessure(0.45)).toBe(1);
    expect(palierBlessure(0.44)).toBe(2);
    expect(palierBlessure(0.3)).toBe(2);
    expect(palierBlessure(0.29)).toBe(3);
    expect(palierBlessure(0)).toBe(3);
  });
  it('redescend avec la réparation, palier par palier', () => {
    const suite = [0.1, 0.35, 0.5, 0.7].map(palierBlessure);
    expect(suite).toEqual([3, 2, 1, 0]);
  });
  it('lit la vie d\'un organe et ignore une vie maximale invalide', () => {
    expect(palierBlessureOrgane(20, 100)).toBe(3);
    expect(palierBlessureOrgane(10, 0)).toBe(0);
    expect(palierBlessureOrgane(NaN, 100)).toBe(0);
  });
});

describe('choix par qualité', () => {
  it('lit la préférence et la dégradation automatique', () => {
    expect(qualiteEvo('basse', false)).toBe('basse');
    expect(qualiteEvo('moyenne', false)).toBe('moyenne');
    expect(qualiteEvo('haute', true)).toBe('haute');
    expect(qualiteEvo('auto', false)).toBe('haute');
    expect(qualiteEvo('auto', true)).toBe('moyenne');
  });
  it('Basse : ni détails ni blessures', () => {
    const x = v('basse', 2, 3, 'acide');
    expect(x).toMatchObject({ maturite: 0, blessure: 0, suinte: false, accent: 'aucun' });
    expect(cleEvolution(x)).toBe('');
  });
  it('Moyenne : maturité et blessures sans suintement', () => {
    const x = v('moyenne', 2, 3, 'glu');
    expect(x.maturite).toBe(2);
    expect(x.blessure).toBe(2);
    expect(x.suinte).toBe(false);
    expect(x.accent).toBe('glu');
  });
  it('Haute : tout, suintement compris', () => {
    const x = v('haute', 2, 3, 'acide');
    expect(x).toMatchObject({ maturite: 2, blessure: 3, suinte: true, accent: 'acide' });
    expect(v('haute', 1, 2).suinte).toBe(false);
  });
  it('petite taille : plus de maturité ni d\'accent, une seule blessure regroupée', () => {
    const p = TAILLE_DETAIL - 1;
    expect(v('haute', 2, 1, 'acide', p)).toMatchObject({ maturite: 0, blessure: 2, suinte: false, accent: 'aucun' });
    expect(v('haute', 2, 3, 'acide', p).blessure).toBe(2);
    expect(v('haute', 2, 0, 'acide', p).blessure).toBe(0);
  });
  it('un jeune organe n\'a pas encore d\'accent de gène', () => { expect(v('haute', 0, 0, 'acide').accent).toBe('aucun'); });
});

describe('clés de cache', () => {
  it('organe nu : suffixe vide, la clé d\'origine ne change pas', () => {
    expect(cleEvolution(v('haute', 0, 0))).toBe('');
    expect(cleLutin('epine', '#fff', 24, true, 'normales', 'magenta')).toBe('epine|#fff|24|D|normales|magenta');
  });
  it('deux variantes différentes ont deux clés différentes, une même variante la même clé', () => {
    const cles = new Set<string>();
    for (const m of [0, 1, 2] as Maturite[]) for (const b of [0, 1, 2, 3] as PalierBlessure[]) cles.add(cleEvolution(v('haute', m, b, 'acide')));
    // maturité 0 sans accent : (0,x) ne diffèrent que par la blessure ; au total 12 variantes distinctes
    expect(cles.size).toBe(12);
    expect(cleEvolution(v('haute', 1, 2, 'acide'))).toBe(cleEvolution(v('haute', 1, 2, 'acide')));
  });
  it('la clé du lutin tient compte de la variante, du style (teinte), de la taille et du mode', () => {
    const a = cleLutin('digesteur', '#a', 24, true, 'normales', 'magenta', v('haute', 2, 3));
    const b = cleLutin('digesteur', '#a', 24, true, 'normales', 'magenta', v('haute', 2, 2));
    const c = cleLutin('digesteur', '#a', 24, true, 'normales', 'magenta|neon', v('haute', 2, 3));
    const d = cleLutin('digesteur', '#a', 24, true, 'daltonisme', 'magenta', v('haute', 2, 3));
    const e = cleLutin('digesteur', '#a', 12, true, 'normales', 'magenta', v('haute', 2, 3));
    expect(new Set([a, b, c, d, e]).size).toBe(5);
  });
  it('le nombre de variantes par type reste borné', () => {
    const cles = new Set<string>();
    for (const q of ['basse', 'moyenne', 'haute'] as const) for (const m of [0, 1, 2] as Maturite[]) for (const b of [0, 1, 2, 3] as PalierBlessure[]) {
      for (const d of [6, 24]) cles.add(cleEvolution(v(q, m, b, 'chitine', d)));
    }
    // un accent est fixé par la colonie : 12 variantes de grande taille, 2 de petite, 1 nue
    expect(cles.size).toBeLessThanOrEqual(VARIANTES_MAX + 3);
  });
});

describe('gènes', () => {
  it('choisit l\'accent du gène coloré le plus récent, sinon aucun', () => {
    expect(accentGenes([])).toBe('aucun');
    expect(accentGenes(undefined)).toBe('aucun');
    expect(accentGenes(['g_pousse', 'g_flux'])).toBe('aucun');
    expect(accentGenes(['g_venin', 'g_pousse'])).toBe('acide');
    expect(accentGenes(['g_venin', 'g_carapace'])).toBe('chitine');
    for (const a of ['g_venin', 'g_carapace', 'g_ronces', 'g_spores', 'g_glu', 'g_gestation']) expect(ACCENTS).toContain(accentGenes([a]));
  });
  it('couronne : épines pour les gènes offensifs, cristaux pour les gènes de soutien, épines à égalité', () => {
    expect(couronneGenes([])).toBe('epines');
    expect(couronneGenes(['g_venin', 'g_fouet', 'g_cerveau'])).toBe('epines');
    expect(couronneGenes(['g_cerveau', 'g_flux', 'g_venin'])).toBe('cristaux');
    expect(couronneGenes(['g_cerveau', 'g_venin'])).toBe('epines');
  });
});

describe('évolution du cerveau', () => {
  it('stade 1 lisse : rien en plus', () => {
    const e = evolutionCerveau(1, 'haute', []);
    expect(e).toMatchObject({ relief: 0, couronne: 0, filaments: 0, yeux: 0 });
  });
  it('stade 2 : relief, pas de couronne ; stade 3 : couronne ; stade 4 : filaments et yeux', () => {
    const s2 = evolutionCerveau(2, 'haute', []), s3 = evolutionCerveau(3, 'haute', []), s4 = evolutionCerveau(4, 'haute', []);
    expect(s2.relief).toBeGreaterThan(0.4);
    expect(s2.couronne).toBe(0);
    expect(s3.couronne).toBe(1);
    expect(s3.filaments).toBe(0);
    expect(s3.yeux).toBe(0);
    expect(s4.filaments).toBe(1);
    expect(s4.yeux).toBe(1);
    expect(s4.relief).toBeGreaterThan(s3.relief);
    expect(s3.relief).toBeGreaterThan(s2.relief);
  });
  it('varie sans saut entre deux stades', () => {
    let prec = evolutionCerveau(1, 'haute', []);
    for (let s = 1.05; s <= 4.001; s += 0.05) {
      const e = evolutionCerveau(s, 'haute', []);
      for (const cle of ['relief', 'couronne', 'filaments', 'yeux'] as const) expect(Math.abs(e[cle] - prec[cle])).toBeLessThan(0.06);
      prec = e;
    }
  });
  it('Basse : seule la couronne reste', () => {
    const e = evolutionCerveau(4, 'basse', ['g_cerveau']);
    expect(e).toMatchObject({ relief: 0, filaments: 0, yeux: 0, couronne: 1, forme: 'cristaux' });
  });
  it('les yeux clignent sans animation : jamais, et avec : brièvement', () => {
    for (let t = 0; t < 20; t += 0.05) expect(ouvertureOeil(1, t, 0, false)).toBe(1);
    let fermes = 0, total = 0;
    for (let t = 0; t < 20; t += 0.02) { total++; if (ouvertureOeil(1, t, 1, true) < 0.99) fermes++; }
    expect(fermes).toBeGreaterThan(0);
    expect(fermes / total).toBeLessThan(0.15);
    expect(ouvertureOeil(0.5, 1, 0, true)).toBeLessThanOrEqual(0.5);
    expect(ouvertureOeil(0, 1, 0, true)).toBe(0);
  });
});
