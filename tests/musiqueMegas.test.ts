import { describe, expect, it } from 'vitest';
import {
  ANNONCE_S, MEGAS, PROFILS_MEGA, RETOMBEE_S, arpegeStyle, avanceMeteores, avanceNiveau, choixCouches, coupImpact, etatMeteoresInitial, etincellesRetombee,
  fanfareMega, forceCristal, frequenceTension, megaDeLaMesure, megasVivantes, motifMega, niveauMegas, niveauxMeteores, notesCristal, notesDeLaMesure,
  profilStyleMusique, tensionAnnonce, type EntreeCouches, type MegaId,
} from '../src/ui/musiqueMegas';

const RACINE = 38;
const base = (o: Partial<EntreeCouches> = {}): EntreeCouches => ({ megas: [], meteores: etatMeteoresInitial(), style: 'classique', biome: 'prairie', nuit: 0, couvert: 0, mesure: 0, ...o });

describe('mégas : choix de la couche', () => {
  it('ne garde que les mégas, sans doublon, dans l\'ordre de priorité', () => {
    expect(megasVivantes(['libellule', 'kraken', 'serpent', 'kraken', 'guepe'])).toEqual(['serpent', 'kraken']);
    expect(megasVivantes([])).toEqual([]);
    expect(megasVivantes(['reine', 'portenuee', 'leviathan', 'behemoth'])).toEqual(['behemoth', 'leviathan', 'reine', 'portenuee']);
  });
  it('fait tourner les thèmes par blocs de 2 mesures', () => {
    const v: MegaId[] = ['serpent', 'kraken'];
    expect(megaDeLaMesure(v, 0)).toBe('serpent');
    expect(megaDeLaMesure(v, 1)).toBe('serpent');
    expect(megaDeLaMesure(v, 2)).toBe('kraken');
    expect(megaDeLaMesure(v, 4)).toBe('serpent');
    expect(megaDeLaMesure([], 3)).toBeNull();
    expect(megaDeLaMesure(['kraken'], Number.NaN)).toBe('kraken');
  });
  it('niveau nul sans méga, baissé par le thème de boss', () => {
    expect(niveauMegas(0)).toBe(0);
    expect(niveauMegas(1)).toBeGreaterThan(0);
    expect(niveauMegas(1, 1)).toBeLessThan(niveauMegas(1, 0));
    expect(niveauMegas(1, 1)).toBeGreaterThan(0);
  });
  it('avanceNiveau monte et descend sans dépasser', () => {
    expect(avanceNiveau(0, 1, 1.5, 3, 5)).toBeCloseTo(0.5);
    expect(avanceNiveau(0.9, 1, 10, 3, 5)).toBe(1);
    expect(avanceNiveau(0.5, 0, 1, 3, 5)).toBeCloseTo(0.3);
    expect(avanceNiveau(Number.NaN, 0.5, 1, 3, 5)).toBeGreaterThanOrEqual(0);
  });
});

describe('mégas : motifs et fanfares', () => {
  it('chaque méga a un motif de 2 à 4 notes, une mesure sur deux', () => {
    for (const m of MEGAS) {
      const n = motifMega(m, RACINE, 0);
      expect(n.length).toBeGreaterThanOrEqual(2);
      expect(n.length).toBeLessThanOrEqual(4);
      expect(motifMega(m, RACINE, 1)).toEqual([]);
      for (const x of n) { expect(x.t).toBeGreaterThanOrEqual(0); expect(x.t).toBeLessThan(4); expect(x.vel).toBeLessThanOrEqual(1); expect(x.voix).toBe(PROFILS_MEGA[m].voix); }
    }
  });
  it('timbres propres : cuivres (Béhémoth), nappe (Serpent), grondement (Kraken)', () => {
    expect(PROFILS_MEGA.behemoth.voix).toBe('cuivre');
    expect(PROFILS_MEGA.serpent.voix).toBe('nappe');
    expect(PROFILS_MEGA.kraken.voix).toBe('grondement');
    const motifs = new Set(MEGAS.map((m) => JSON.stringify(motifMega(m, RACINE, 0).map((n) => [n.t, n.midi]))));
    expect(motifs.size).toBe(MEGAS.length);
  });
  it('le Béhémoth est grave, le Serpent aérien', () => {
    const grave = Math.max(...motifMega('behemoth', RACINE, 0).map((n) => n.midi));
    const haut = Math.min(...motifMega('serpent', RACINE, 0).map((n) => n.midi));
    expect(grave).toBeLessThan(RACINE + 12);
    expect(haut).toBeGreaterThan(RACINE + 10);
  });
  it('fanfare brève, dans la voix de la méga', () => {
    for (const m of MEGAS) {
      const f = fanfareMega(m, RACINE);
      expect(f.length).toBeGreaterThanOrEqual(3);
      const fin = Math.max(...f.map((n) => n.t + n.dur));
      expect(fin).toBeLessThanOrEqual(5);
      expect(f.every((n) => n.voix === PROFILS_MEGA[m].voix)).toBe(true);
    }
  });
});

describe('pluie de météores', () => {
  it('tension : 0 au début de l\'annonce, 1 à la fin, croissante', () => {
    expect(tensionAnnonce(ANNONCE_S)).toBe(0);
    expect(tensionAnnonce(0)).toBe(1);
    let prec = -1;
    for (let r = ANNONCE_S; r >= 0; r -= 1) { const t = tensionAnnonce(r); expect(t).toBeGreaterThanOrEqual(prec); prec = t; }
    expect(tensionAnnonce(-5)).toBe(1);
    expect(tensionAnnonce(999)).toBe(0);
  });
  it('machine : annonce, pluie, retombée de 14 s, puis rien', () => {
    let e = etatMeteoresInitial();
    e = avanceMeteores(e, { phase: 'annonce', avantDebut: 10 }, 1);
    expect(e.phase).toBe('annonce');
    expect(e.tension).toBeCloseTo(0.5);
    e = avanceMeteores(e, { phase: 'pluie', avantDebut: 0 }, 1);
    expect(e.phase).toBe('pluie');
    e = avanceMeteores(e, { phase: null, avantDebut: 0 }, 1);
    expect(e.phase).toBe('retombee');
    expect(e.reste).toBe(RETOMBEE_S);
    e = avanceMeteores(e, { phase: null, avantDebut: 0 }, 6);
    expect(e.phase).toBe('retombee');
    e = avanceMeteores(e, { phase: null, avantDebut: 0 }, 9);
    expect(e.phase).toBe('aucune');
  });
  it('une annonce sans pluie derrière ne laisse pas de retombée', () => {
    let e = avanceMeteores(etatMeteoresInitial(), { phase: 'annonce', avantDebut: 5 }, 1);
    e = avanceMeteores(e, { phase: null, avantDebut: 0 }, 1);
    expect(e.phase).toBe('aucune');
  });
  it('niveaux par phase : impacts seulement pendant la pluie, scintillement seulement en retombée', () => {
    expect(niveauxMeteores(etatMeteoresInitial())).toEqual({ tension: 0, impacts: false, scintille: 0 });
    expect(niveauxMeteores({ phase: 'annonce', tension: 0.7, reste: 0 }).impacts).toBe(false);
    expect(niveauxMeteores({ phase: 'pluie', tension: 1, reste: 0 }).impacts).toBe(true);
    const r = niveauxMeteores({ phase: 'retombee', tension: 0, reste: RETOMBEE_S });
    expect(r.scintille).toBe(1);
    expect(r.impacts).toBe(false);
    expect(niveauxMeteores({ phase: 'retombee', tension: 0, reste: 0.1 }).scintille).toBeLessThan(0.1);
  });
  it('le drone monte avec la tension', () => {
    expect(frequenceTension(RACINE, 1)).toBeGreaterThan(frequenceTension(RACINE, 0) * 1.9);
  });
  it('impact : plus fort près de la caméra, jamais muet ni au-dessus de 1', () => {
    const p = coupImpact(0), l = coupImpact(500);
    expect(p.vel).toBeGreaterThan(l.vel);
    expect(l.vel).toBeGreaterThan(0.2);
    expect(coupImpact(0, 3).vel).toBeLessThanOrEqual(1);
    expect(coupImpact(Number.NaN).vel).toBeGreaterThan(0);
  });
  it('étincelles de la retombée : de plus en plus rares, aiguës, dans la mesure', () => {
    const debut = etincellesRetombee(RACINE, 0, 0), fin = etincellesRetombee(RACINE, 0, 1);
    expect(debut.length).toBeGreaterThan(fin.length);
    expect(fin.length).toBeGreaterThanOrEqual(1);
    for (const n of debut) { expect(n.t).toBeGreaterThanOrEqual(0); expect(n.t).toBeLessThan(4); expect(n.midi).toBeGreaterThan(RACINE + 20); expect(n.voix).toBe('etincelle'); }
    expect(fin[0].vel).toBeLessThan(debut[0].vel);
  });
});

describe('styles visuels', () => {
  it('profils distincts : Néon en dents de scie avec arpège, Encre en sinus et triangle sobre, Classique inchangé', () => {
    const c = profilStyleMusique('classique'), n = profilStyleMusique('neon'), e = profilStyleMusique('encre');
    expect(c.nappeBiome).toBeNull();
    expect(c.melodieBiome).toBeNull();
    expect(c.arpege).toBe(false);
    expect(c.echo).toBe(1);
    expect(n.nappeBiome).toBe('sawtooth');
    expect(n.arpege).toBe(true);
    expect(n.brillance).toBeGreaterThan(1);
    expect(e.nappeBiome).toBe('triangle');
    expect(e.melodieBiome).toBe('sine');
    expect(e.arpege).toBe(false);
    expect(e.echo).toBeLessThan(1);
    expect(e.niveau).toBeLessThanOrEqual(1);
    expect(['sine', 'triangle']).toContain(e.cuivre);
  });
  it('valeur inconnue : Classique', () => {
    expect(profilStyleMusique('bizarre').id).toBe('classique');
    expect(profilStyleMusique(undefined).id).toBe('classique');
  });
  it('arpège : seulement en Néon, 8 croches dans la mesure', () => {
    expect(arpegeStyle('classique', RACINE, 0)).toEqual([]);
    expect(arpegeStyle('encre', RACINE, 0)).toEqual([]);
    const a = arpegeStyle('neon', RACINE, 0), b = arpegeStyle('neon', RACINE, 1);
    expect(a.length).toBe(8);
    expect(a.every((n) => n.t >= 0 && n.t < 4)).toBe(true);
    expect(JSON.stringify(a.map((n) => n.midi))).not.toBe(JSON.stringify(b.map((n) => n.midi)));
  });
});

describe('nuit sous les aurores', () => {
  it('nappe cristalline : banquise, de nuit, ciel dégagé seulement', () => {
    expect(forceCristal('prairie', 1, 0)).toBe(0);
    expect(forceCristal('banquise', 0, 0)).toBe(0);
    expect(forceCristal('banquise', 0.5, 0)).toBe(0);
    expect(forceCristal('banquise', 1, 0)).toBe(1);
    expect(forceCristal('banquise', 1, 1)).toBe(0);
    expect(forceCristal('banquise', 0.8, 0)).toBeGreaterThan(0);
    expect(forceCristal('banquise', 0.8, 0)).toBeLessThan(1);
  });
  it('notes hautes et longues, une mesure sur deux', () => {
    const n = notesCristal(RACINE, 0);
    expect(n.length).toBe(2);
    expect(notesCristal(RACINE, 1)).toEqual([]);
    expect(n.every((x) => x.midi > RACINE + 20 && x.vel < 1 && x.voix === 'cristal')).toBe(true);
  });
});

describe('choix des couches', () => {
  it('rien en jeu calme, style Classique, hors banquise', () => {
    const c = choixCouches(base());
    expect(c).toEqual({ mega: null, meteores: 'aucune', arpege: false, cristal: 0 });
    expect(notesDeLaMesure(base(), RACINE)).toEqual([]);
  });
  it('une méga vivante ajoute son motif', () => {
    const n = notesDeLaMesure(base({ megas: ['serpent'] }), RACINE);
    expect(n.length).toBeGreaterThanOrEqual(2);
    expect(n.every((x) => x.voix === 'nappe')).toBe(true);
  });
  it('banquise de nuit : cristal ; Néon : arpège ; retombée : étincelles ; toutes triées par le temps', () => {
    const e = base({ megas: ['kraken'], style: 'neon', biome: 'banquise', nuit: 1, meteores: { phase: 'retombee', tension: 0, reste: 7 } });
    const c = choixCouches(e);
    expect(c.cristal).toBe(1);
    expect(c.arpege).toBe(true);
    const n = notesDeLaMesure(e, RACINE);
    const voix = new Set(n.map((x) => x.voix));
    for (const v of ['grondement', 'arpege', 'cristal', 'etincelle']) expect(voix.has(v as never)).toBe(true);
    for (let i = 1; i < n.length; i++) expect(n[i].t).toBeGreaterThanOrEqual(n[i - 1].t);
  });
  it('annonce et pluie ne planifient aucune note (drone et impacts viennent des événements)', () => {
    expect(notesDeLaMesure(base({ meteores: { phase: 'annonce', tension: 0.5, reste: 0 } }), RACINE)).toEqual([]);
    expect(notesDeLaMesure(base({ meteores: { phase: 'pluie', tension: 1, reste: 0 } }), RACINE)).toEqual([]);
  });
  it('le style Encre ne change pas les notes planifiées des mégas, seulement les timbres', () => {
    const a = notesDeLaMesure(base({ megas: ['behemoth'], style: 'classique' }), RACINE);
    const b = notesDeLaMesure(base({ megas: ['behemoth'], style: 'encre' }), RACINE);
    expect(b).toEqual(a);
  });
});
