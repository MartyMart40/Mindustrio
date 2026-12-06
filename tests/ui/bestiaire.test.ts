/** Bestiaire illustré : regroupement, registre des rencontres, silhouettes, liste complète, portraits. */
import { afterEach, describe, expect, it } from 'vitest';
import { CREATURES, HUMANS, ORGANS } from '../../src/content/content';
import {
  BESTIAIRE_KEY, GROUPES, MERVEILLES, Registre, fichePour, groupeCreature, groupeHumain, groupesBestiaire, listeBestiaire,
  nomVignette, observerRencontres,
} from '../../src/ui/bestiaire';
import type { StockageBestiaire } from '../../src/ui/bestiaire';
import { contextePrefs, dessinerFond, dessinerSujet, portraits, TAILLE_FICHE, TAILLE_VIGNETTE } from '../../src/ui/portraits';
import { paletteCouleurs } from '../../src/render/couleurs';
import type { CtxPortrait } from '../../src/ui/portraits';
import type { Style } from '../../src/render/style';

function faux(init: Record<string, string> = {}): StockageBestiaire & { m: Record<string, string>; ecritures: number } {
  const o = { m: { ...init }, ecritures: 0, getItem(k: string) { return k in o.m ? o.m[k] : null; }, setItem(k: string, v: string) { o.m[k] = v; o.ecritures++; } };
  return o;
}

function enregistreur(): { g: never; log: string[] } {
  const log: string[] = [];
  const g = new Proxy({}, {
    get: (_t, k: string) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: () => undefined });
      return (...a: unknown[]) => { log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join(',') + ')'); };
    },
    set: () => true,
  });
  return { g: g as never, log };
}

const ctx = (style: Style = 'classique', fige = false, t = 0.4): CtxPortrait => ({ ...TAILLE_FICHE, t, fige, style, mode: 'normales', pal: paletteCouleurs('normales', undefined, style), dpr: 1 });

describe('regroupement du bestiaire', () => {
  it('range chaque unité dans un seul groupe, dans l’ordre prévu', () => {
    expect(GROUPES.map((g) => g.id)).toEqual(['bibittes', 'volants', 'megas', 'humains', 'vehicules', 'boss', 'merveilles']);
    expect(groupeCreature('rampant')).toBe('bibittes');
    expect(groupeCreature('fouisseuse')).toBe('bibittes');
    expect(groupeCreature('libellule')).toBe('volants');
    expect(groupeCreature('scarabee')).toBe('volants');
    expect(groupeCreature('serpent')).toBe('megas');
    expect(groupeCreature('kraken')).toBe('megas');
    expect(groupeHumain('soldat')).toBe('humains');
    expect(groupeHumain('marcheur')).toBe('vehicules');
    expect(groupeHumain('camion')).toBe('vehicules');
    expect(groupeHumain('mecha')).toBe('boss');
    expect(groupeHumain('croiseur')).toBe('boss');
    const gr = groupesBestiaire();
    expect(gr.map((g) => g.groupe.id)).toEqual(GROUPES.map((g) => g.id));
    const cles = gr.flatMap((g) => g.fiches.map((f) => f.cle));
    expect(new Set(cles).size).toBe(cles.length);
    for (const g of gr) for (const f of g.fiches) expect(f.groupe).toBe(g.groupe.id);
  });

  it('les merveilles sont les trois organes du stade 4, le Kraken vit dans l’eau, les volants dans le ciel', () => {
    expect(MERVEILLES).toEqual(['arbremonde', 'arche', 'abysse']);
    expect(fichePour('creature', 'kraken').milieu).toBe('eau');
    expect(fichePour('creature', 'libellule').milieu).toBe('ciel');
    expect(fichePour('creature', 'rampant').milieu).toBe('herbe');
    expect(fichePour('humain', 'croiseur').milieu).toBe('ciel');
    expect(fichePour('humain', 'soldat').milieu).toBe('herbe');
    expect(fichePour('organe', 'arche').milieu).toBe('ciel');
  });
});

describe('liste complète, sans oubli', () => {
  const liste = listeBestiaire();
  it('toute créature de CREATURES a une fiche et un portrait qui dessine', () => {
    for (const id of Object.keys(CREATURES)) {
      const f = liste.find((x) => x.cle === 'c:' + id);
      expect(f, id).toBeTruthy();
      const r = enregistreur();
      dessinerFond(r.g, f!.milieu, ctx());
      dessinerSujet(r.g, f!, ctx());
      expect(r.log.length, id).toBeGreaterThan(5);
    }
  });
  it('tout humain de HUMANS a une fiche et un portrait qui dessine (Classique, Néon, Encre, figé)', () => {
    for (const id of Object.keys(HUMANS)) {
      const f = liste.find((x) => x.cle === 'h:' + id);
      expect(f, id).toBeTruthy();
      for (const s of ['classique', 'neon', 'encre'] as Style[]) for (const fige of [false, true]) {
        const r = enregistreur();
        dessinerSujet(r.g, f!, ctx(s, fige));
        expect(r.log.length, id + s).toBeGreaterThan(3);
      }
    }
  });
  it('les merveilles ont leur portrait, et chaque organe peut en recevoir un', () => {
    for (const id of MERVEILLES) expect(liste.some((x) => x.cle === 'o:' + id)).toBe(true);
    for (const id of Object.keys(ORGANS)) {
      const r = enregistreur();
      dessinerSujet(r.g, fichePour('organe', id), ctx());
      expect(r.log.length, id).toBeGreaterThan(2);
    }
  });
  it('le décor existe pour chaque milieu et chaque style', () => {
    for (const m of ['herbe', 'ciel', 'eau', 'tapis'] as const) for (const s of ['classique', 'neon', 'encre'] as Style[]) {
      const r = enregistreur();
      dessinerFond(r.g, m, ctx(s));
      expect(r.log.length, m + s).toBeGreaterThan(3);
    }
  });
  it('Effets réduits : l’horloge ne change plus le dessin', () => {
    for (const id of ['rampant', 'libellule', 'serpent']) {
      const a = enregistreur(), b = enregistreur();
      dessinerSujet(a.g, fichePour('creature', id), ctx('classique', true, 0.3));
      dessinerSujet(b.g, fichePour('creature', id), ctx('classique', true, 5.1));
      expect(a.log.join('|')).toBe(b.log.join('|'));
    }
  });
});

describe('registre des rencontres', () => {
  it('démarre vide, note une rencontre une seule fois et l’écrit dans voracine.bestiaire.v1', () => {
    expect(BESTIAIRE_KEY).toBe('voracine.bestiaire.v1');
    const st = faux();
    const r = new Registre(st);
    expect(r.taille).toBe(0);
    expect(r.noter('c:rampant')).toBe(true);
    expect(r.noter('c:rampant')).toBe(false);
    expect(st.ecritures).toBe(1);
    expect(r.a('c:rampant')).toBe(true);
    expect(r.a('h:soldat')).toBe(false);
    expect(new Registre(st).a('c:rampant')).toBe(true);
  });
  it('ignore les clés inconnues et un stockage illisible', () => {
    const r = new Registre(faux());
    expect(r.noter('c:dragon')).toBe(false);
    expect(new Registre(faux({ [BESTIAIRE_KEY]: '{pas du json' })).taille).toBe(0);
    expect(new Registre(faux({ [BESTIAIRE_KEY]: JSON.stringify({ v: 1, vus: ['h:soldat', 'x:y', 4] }) })).liste()).toEqual(['h:soldat']);
    expect(new Registre(null).noter('c:rampant')).toBe(true);
  });
  it('observerRencontres : seulement ce qui est vivant et à l’écran, une écriture pour tout le lot', () => {
    const st = faux();
    const r = new Registre(st);
    const etat = {
      creatures: new Map([[1, { type: 'rampant', x: 10, y: 10, hp: 5 }], [2, { type: 'libellule', x: 500, y: 500, hp: 5 }]]),
      humans: new Map([[3, { type: 'soldat', x: 12, y: 8, hp: 5 }], [4, { type: 'drone', x: 11, y: 11, hp: 0 }]]),
      organs: new Map([[5, { type: 'arche', x: 9, y: 9 }], [6, { type: 'epine', x: 9, y: 9 }]]),
    };
    const neufs = observerRencontres(etat, { x0: 0, y0: 0, x1: 30, y1: 20 }, r);
    expect(neufs.sort()).toEqual(['c:rampant', 'h:soldat', 'o:arche']);
    expect(st.ecritures).toBe(1);
    expect(observerRencontres(etat, { x0: 0, y0: 0, x1: 30, y1: 20 }, r)).toEqual([]);
    expect(st.ecritures).toBe(1);
    // la libellule apparaît quand la vue la couvre
    expect(observerRencontres(etat, { x0: 480, y0: 480, x1: 520, y1: 520 }, r)).toEqual(['c:libellule']);
  });
});

describe('silhouettes et portraits', () => {
  afterEach(() => { portraits.tout(); });

  it('la vignette montre « ??? » tant que l’unité n’a pas été rencontrée', () => {
    const f = fichePour('creature', 'serpent');
    expect(nomVignette(f, false)).toBe('???');
    expect(nomVignette(f, true)).toBe('Serpent céleste');
  });

  it('chaque portrait a un texte alternatif (le nom), masqué tant que l’unité est inconnue, et se retire sans fuite', () => {
    const creer = (): unknown => {
      const attrs: Record<string, string> = {};
      return { style: {}, className: '', width: 40, height: 30, isConnected: true, setAttribute: (k: string, v: string) => { attrs[k] = v; }, getAttribute: (k: string) => attrs[k], addEventListener: () => undefined, getContext: () => null };
    };
    const g = globalThis as unknown as { document?: unknown };
    const avant = g.document;
    g.document = { createElement: creer };
    try {
      const a = portraits.creer(fichePour('humain', 'mecha'), { ...TAILLE_FICHE, anime: true });
      expect(a.getAttribute('role')).toBe('img');
      expect(a.getAttribute('aria-label')).toContain('Mécha-goliath');
      const b = portraits.creer(fichePour('creature', 'kraken'), { ...TAILLE_VIGNETTE, anime: false, rencontre: () => false });
      expect(b.getAttribute('aria-label')).not.toContain('Kraken');
      expect(portraits.total).toBe(2);
      portraits.retirer(a); portraits.retirer(b);
      expect(portraits.total).toBe(0);
      expect(portraits.tourne).toBe(false);
    } finally { g.document = avant; }
  });

  it('contextePrefs lit les réglages sans fenêtre', () => {
    const c = contextePrefs(120, 90, 0);
    expect(c.w).toBe(120);
    expect(c.style).toBe('classique');
    expect(c.dpr).toBe(1);
  });
});
