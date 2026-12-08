import { describe, expect, it } from 'vitest';
import { CREATURES } from '../../src/content/content';
import { ECHELLE_SFX, PARTS_ESSAIM, PIC_ASSAUT, PIC_ESSAIM, SONS_ALERTE, SONS_FREQUENTS, echelleSfx } from '../../src/ui/mixage';
import { GAIN_BUS } from '../../src/ui/musique';
import { autoriseDepart } from '../../src/ui/sonVariation';
import {
  ECART_AILES_MS, ECART_RUGISSEMENT_MS, SANS_CRI_ECLOSION, changementNoctule, peutFroisser, volumeReveil, chanceStridulation, compterVisibles, courbeDensite, criEclosion, entreEnCombat,
  familleDe, gainsEssaim, hauteurStridulation, niveauGlobalEssaim, niveauRonron, peutRugir, type BibitteVue, type Cadre,
} from '../../src/ui/voixBibittesMath';

const CADRE: Cadre = { x0: 0, y0: 0, x1: 20, y1: 10 };
const vue = (type: keyof typeof CREATURES, x = 5, y = 5, enfouie = false): BibitteVue => ({ x, y, traits: CREATURES[type], poids: CREATURES[type].weight, enfouie });

describe('courbe densité vers gain', () => {
  it('nulle sans bibitte, croissante, jamais au-dessus de 1', () => {
    expect(courbeDensite(0, 14)).toBe(0);
    expect(courbeDensite(-3, 14)).toBe(0);
    expect(courbeDensite(Number.NaN, 14)).toBe(0);
    let prev = 0;
    for (const n of [1, 3, 8, 15, 30, 60, 200]) {
      const v = courbeDensite(n, 14);
      expect(v).toBeGreaterThan(prev);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
    expect(courbeDensite(1e6, 14)).toBeLessThanOrEqual(1);
  });
  it('douce : un volant isolé reste très discret, la saturation est lente', () => {
    expect(courbeDensite(1, 14)).toBeLessThan(0.1);
    expect(courbeDensite(14, 14)).toBeLessThan(0.7);
    expect(courbeDensite(40, 14) - courbeDensite(30, 14)).toBeLessThan(0.07);
  });
  it('plafonnée : tous les gains et paramètres restent bornés quelle que soit la foule', () => {
    const g = gainsEssaim({ volants: 1e6, rampants: 1e6, megas: 99 });
    for (const k of [g.bourdon, g.pattes, g.ronron]) { expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThanOrEqual(1); }
    expect(g.battement).toBeLessThanOrEqual(16);
    expect(g.ecart).toBeLessThanOrEqual(40);
    expect(niveauGlobalEssaim(g)).toBeLessThanOrEqual(1);
  });
  it('rien à l\'écran : silence complet', () => {
    const g = gainsEssaim({ volants: 0, rampants: 0, megas: 0 });
    expect([g.bourdon, g.pattes, g.ronron]).toEqual([0, 0, 0]);
    expect(niveauGlobalEssaim(g)).toBe(0);
  });
  it('plus de volants : bourdon plus fort, battement plus rapide, ailes plus désaccordées', () => {
    const a = gainsEssaim({ volants: 3, rampants: 0, megas: 0 });
    const b = gainsEssaim({ volants: 30, rampants: 0, megas: 0 });
    expect(b.bourdon).toBeGreaterThan(a.bourdon);
    expect(b.battement).toBeGreaterThan(a.battement);
    expect(b.ecart).toBeGreaterThan(a.ecart);
    expect(b.pattes).toBe(0);
  });
  it('ronron : seulement avec une méga, borné', () => {
    expect(niveauRonron(0)).toBe(0);
    expect(niveauRonron(1)).toBeGreaterThan(0.5);
    expect(niveauRonron(2)).toBeGreaterThan(niveauRonron(1));
    expect(niveauRonron(50)).toBeLessThanOrEqual(1);
  });
});

describe('décompte de ce qui est à l\'écran', () => {
  it('range par famille et ignore ce qui est hors cadre ou sous terre', () => {
    const v = compterVisibles([
      vue('libellule'), vue('guepe'), vue('spore'), vue('frelon'),
      vue('rampant'), vue('broyeur'), vue('fouisseuse'), vue('fouisseuse', 5, 5, true),
      vue('leviathan'), vue('behemoth'),
      vue('libellule', 99, 5), vue('rampant', 5, -4), vue('reine', 50, 50),
    ], CADRE);
    expect(Math.round(v.volants)).toBeGreaterThanOrEqual(3);
    expect(v.rampants).toBe(3);
    expect(v.megas).toBe(2);
  });
  it('un moucheron compte moins qu\'une libellule', () => {
    const m = compterVisibles(Array.from({ length: 10 }, () => vue('moucheron')), CADRE);
    const l = compterVisibles(Array.from({ length: 10 }, () => vue('libellule')), CADRE);
    expect(m.volants).toBeLessThan(l.volants);
    expect(m.volants).toBeGreaterThan(0);
  });
});

describe('sélection par famille', () => {
  it('les types du contenu sont rangés comme attendu', () => {
    for (const t of ['libellule', 'guepe', 'moucheron', 'frelon', 'spore'] as const) expect(familleDe(CREATURES[t])).toBe('volant');
    for (const t of ['leviathan', 'behemoth', 'reine', 'portenuee'] as const) expect(familleDe(CREATURES[t])).toBe('mega');
    for (const t of ['rampant', 'broyeur', 'colosse', 'cracheuse', 'veilleur', 'fouisseuse', 'bombe'] as const) expect(familleDe(CREATURES[t])).toBe('rampant');
    expect(familleDe(undefined)).toBe('rampant');
  });
  it('un cri d\'éclosion distinct par famille', () => {
    const cris = new Set([criEclosion('rampant'), criEclosion('volant'), criEclosion('mega')]);
    expect(cris.size).toBe(3);
    expect(criEclosion('mega')).toBe('mega');
  });
  it('les nuées et spores n\'ont pas de cri propre', () => {
    expect(SANS_CRI_ECLOSION).toContain('moucheron');
    expect(SANS_CRI_ECLOSION).toContain('spore');
  });
  it('la stridulation est plus aiguë pour les volants et absente pour les méga', () => {
    expect(hauteurStridulation('volant')!).toBeGreaterThan(hauteurStridulation('rampant')!);
    expect(hauteurStridulation('mega')).toBeNull();
  });
});

describe('rugissement des méga', () => {
  it('au plus une fois toutes les 20 s par méga', () => {
    expect(ECART_RUGISSEMENT_MS).toBe(20000);
    expect(peutRugir(1000, undefined)).toBe(true);
    expect(peutRugir(10000, 1000)).toBe(false);
    expect(peutRugir(20999, 1000)).toBe(false);
    expect(peutRugir(21000, 1000)).toBe(true);
  });
  it('seulement au passage de « sans cible » à « avec cible »', () => {
    expect(entreEnCombat(0, 12)).toBe(true);
    expect(entreEnCombat(12, 12)).toBe(false);
    expect(entreEnCombat(12, 0)).toBe(false);
    expect(entreEnCombat(0, 0)).toBe(false);
  });
});

describe('stridulation limitée', () => {
  it('la chance baisse quand les morts s\'enchaînent, avec un plancher', () => {
    expect(chanceStridulation(0)).toBe(1);
    expect(chanceStridulation(2)).toBeLessThan(1);
    expect(chanceStridulation(5)).toBeLessThan(chanceStridulation(2));
    expect(chanceStridulation(1000)).toBeGreaterThanOrEqual(0.15);
  });
  it('au plus 3 départs par fenêtre de 100 ms (limite de voix commune)', () => {
    const h: number[] = [];
    let ok = 0;
    for (let i = 0; i < 20; i++) if (autoriseDepart(h, 1000 + i)) ok++;
    expect(ok).toBe(3);
  });
});

describe('mixage des voix de bibittes', () => {
  it('les sons ponctuels sont rangés parmi les bruitages fréquents, jamais amplifiés', () => {
    for (const n of ['criRampant', 'criVolant', 'rugissement', 'stridule']) {
      expect(SONS_FREQUENTS).toContain(n);
      expect(ECHELLE_SFX[n]).toBeDefined();
      expect(echelleSfx(n)).toBeGreaterThan(0);
      expect(echelleSfx(n)).toBeLessThanOrEqual(1);
      expect(SONS_ALERTE).not.toContain(n);
    }
  });
  it('la couche essaim reste sous l\'alerte d\'assaut et sous la musique', () => {
    expect(PARTS_ESSAIM.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1);
    expect(PIC_ESSAIM).toBeLessThan(PIC_ASSAUT);
    expect(PIC_ESSAIM).toBeLessThanOrEqual(GAIN_BUS);
  });
});

describe('voix des noctules', () => {
  it('le réveil et l’éblouissement sont détectés une seule fois', () => {
    expect(changementNoctule({ perche: true, ebloui: false }, { perche: false, ebloui: false })).toBe('reveil');
    expect(changementNoctule({ perche: false, ebloui: false }, { perche: false, ebloui: true })).toBe('eblouie');
    expect(changementNoctule({ perche: false, ebloui: true }, { perche: false, ebloui: true })).toBeNull();
    expect(changementNoctule({ perche: true, ebloui: false }, { perche: true, ebloui: false })).toBeNull();
  });
  it('le cri de réveil croît avec l’essaim sans dépasser 1', () => {
    expect(volumeReveil(0)).toBe(0);
    expect(volumeReveil(1)).toBeLessThan(volumeReveil(6));
    expect(volumeReveil(14)).toBeLessThanOrEqual(1);
  });
  it('le froissement est espacé et demande une noctule éveillée', () => {
    expect(peutFroisser(10000, 0, 0)).toBe(false);
    expect(peutFroisser(1000, 0, 3)).toBe(false);
    expect(peutFroisser(ECART_AILES_MS, 0, 3)).toBe(true);
  });
  it('les sons de noctule sont mixés sous les alertes et limités par son', async () => {
    const { maxParSon } = await import('../../src/ui/niveauxSfx');
    for (const n of ['noctuleReveil', 'noctuleAiles', 'noctuleEbloui', 'noctuleEclot']) {
      expect(SONS_FREQUENTS).toContain(n);
      expect(echelleSfx(n)).toBeLessThanOrEqual(1);
      expect(maxParSon(n)).toBeLessThanOrEqual(2);
    }
  });
});
