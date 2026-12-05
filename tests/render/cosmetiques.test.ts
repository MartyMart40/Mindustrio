import { describe, expect, it } from 'vitest';
import {
  DEF_FORMES, DEF_MOTIFS, FORMES, MOTIFS, cleCosmetiques, debloque, formeCourante, motifCourant, nomHautFait, normForme, normMotif, setCosmetiques, texteVerrou,
} from '../../src/render/cosmetiques';
import { styleTentacule } from '../../src/render/tentacules';
import { HAUTS_FAITS } from '../../src/ui/hautsFaits';
import { PREFS } from '../../src/ui/confort';

const tous = (): Record<string, string> => { const m: Record<string, string> = {}; for (const hf of HAUTS_FAITS) m[hf.id] = '2026-01-01'; return m; };

describe('cosmétiques : verrouillage', () => {
  it('liste cinq formes et cinq motifs, Classique en premier et sans haut fait', () => {
    expect(FORMES).toEqual(['classique', 'corail', 'oursin', 'meduse', 'nebuleuse']);
    expect(MOTIFS).toEqual(['classique', 'annele', 'epineux', 'dore', 'bio']);
    expect(DEF_FORMES.classique.hautFait).toBeUndefined();
    expect(DEF_MOTIFS.classique.hautFait).toBeUndefined();
  });

  it('chaque cosmétique non classique est lié à un haut fait existant', () => {
    const ids = new Set(HAUTS_FAITS.map((h) => h.id));
    for (const f of FORMES.slice(1)) { expect(ids.has(DEF_FORMES[f].hautFait || '')).toBe(true); expect(nomHautFait(DEF_FORMES[f].hautFait).length).toBeGreaterThan(2); }
    for (const m of MOTIFS.slice(1)) { expect(ids.has(DEF_MOTIFS[m].hautFait || '')).toBe(true); expect(nomHautFait(DEF_MOTIFS[m].hautFait).length).toBeGreaterThan(2); }
  });

  it('le Classique est toujours disponible, les autres selon la mémoire', () => {
    expect(debloque(DEF_FORMES.classique, {})).toBe(true);
    expect(debloque(DEF_FORMES.nebuleuse, {})).toBe(false);
    expect(debloque(DEF_FORMES.nebuleuse, { 'arbre-monde': '2026-01-01' })).toBe(true);
    expect(texteVerrou(DEF_FORMES.nebuleuse, {})).toBe('Débloqué par : Arbre-monde dressé');
    expect(texteVerrou(DEF_FORMES.nebuleuse, { 'arbre-monde': '2026-01-01' })).toBeNull();
    expect(texteVerrou(DEF_MOTIFS.classique, {})).toBeNull();
  });

  it('une préférence verrouillée ou inconnue retombe sur Classique', () => {
    expect(normForme('oursin', {})).toBe('classique');
    expect(normForme('oursin', { 'assaut-5': 'x' })).toBe('oursin');
    expect(normForme('nimporte', tous())).toBe('classique');
    expect(normForme(null, tous())).toBe('classique');
    expect(normMotif('bio', {})).toBe('classique');
    expect(normMotif('bio', { 'stade-cortex': 'x' })).toBe('bio');
    for (const f of FORMES) expect(normForme(f, tous())).toBe(f);
    for (const m of MOTIFS) expect(normMotif(m, tous())).toBe(m);
  });

  it('les préférences du Menu existent, avec Classique par défaut', () => {
    const f = PREFS.find((p) => p.key === 'cerveauForme'), m = PREFS.find((p) => p.key === 'tentaculeMotif');
    expect(f && f.choices.map((c) => c.value)).toEqual(FORMES);
    expect(m && m.choices.map((c) => c.value)).toEqual(MOTIFS);
    expect(f?.defTouch).toBe('classique'); expect(f?.defMouse).toBe('classique');
    expect(m?.defTouch).toBe('classique'); expect(m?.defMouse).toBe('classique');
  });
});

describe('cosmétiques : état et clés de cache', () => {
  it('setCosmetiques annonce un changement seulement quand il y en a un', () => {
    setCosmetiques('classique', 'classique');
    expect(setCosmetiques('classique', 'classique')).toBe(false);
    expect(setCosmetiques('corail', 'classique')).toBe(true);
    expect(formeCourante()).toBe('corail');
    expect(cleCosmetiques()).toBe('corail|classique');
    expect(setCosmetiques('corail', 'bio')).toBe(true);
    expect(motifCourant()).toBe('bio');
    expect(setCosmetiques('classique', 'classique')).toBe(true);
  });

  it('la clé de style des tentacules change avec le motif, et reste celle d\'origine en Classique', () => {
    const base = styleTentacule({ stade: 3, zoom: 20, lowDetail: false });
    expect(styleTentacule({ stade: 3, zoom: 20, lowDetail: false, motif: 'classique' }).cle).toBe(base.cle);
    expect(base.cle).toBe(3 * 16 + 8 + 2);
    const cles = new Set(MOTIFS.map((motif) => styleTentacule({ stade: 3, zoom: 20, lowDetail: false, motif }).cle));
    expect(cles.size).toBe(MOTIFS.length);
    // garde l'identité du stade et du détail dans les bits bas : le renderer compare cle >> 4 et cle & 8
    for (const motif of MOTIFS) {
      const s = styleTentacule({ stade: 3, zoom: 20, lowDetail: false, motif });
      expect(s.cle & 15).toBe(base.cle & 15);
    }
  });

  it('qualité réduite ou vue lointaine : pas de motif dessiné (Classique), mais la clé le retient', () => {
    expect(styleTentacule({ stade: 4, zoom: 30, lowDetail: true, motif: 'dore' }).motif).toBe('classique');
    expect(styleTentacule({ stade: 4, zoom: 5, lowDetail: false, motif: 'dore' }).motif).toBe('classique');
    expect(styleTentacule({ stade: 4, zoom: 30, lowDetail: false, motif: 'dore' }).motif).toBe('dore');
    expect(styleTentacule({ stade: 4, zoom: 5, lowDetail: false, motif: 'dore' }).cle).not.toBe(styleTentacule({ stade: 4, zoom: 5, lowDetail: false }).cle);
  });
});
