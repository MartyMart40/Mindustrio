// Finitions du Menu : « Revoir les conseils », Échap dans la zone de sauvegarde, Espace sur un bouton de fenêtre.
import { describe, expect, it } from 'vitest';
import { BULLES_KEY, Bulles } from '../src/ui/bulles';
import type { StockageBulles } from '../src/ui/bulles';
import { CONSEILS_KEYS, CONSEILS_REVUS, INTRO_KEY, reinitialiserConseils } from '../src/ui/conseils';
import { echapDansChamp, espaceActiveBouton } from '../src/ui/focus';
import { DIRECT_VU_KEY } from '../src/ui/tactile';

function faux(): StockageBulles & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
}

describe('Revoir les conseils', () => {
  it('efface les bulles et les conseils vus une fois, pas la progression', () => {
    const st = faux();
    st.m.set(BULLES_KEY, '["brouilleur"]');
    st.m.set(DIRECT_VU_KEY, '1');
    st.m.set(INTRO_KEY, '1');
    for (const k of ['voracine.hautsFaits', 'voracine.sauvegarde.v1', 'voracine.defi.historique.v1', 'voracine.galaxie.v1']) st.m.set(k, 'x');
    const b = new Bulles(st);
    expect(b.a('brouilleur')).toBe(true);
    reinitialiserConseils(b, st);
    expect(b.a('brouilleur')).toBe(false);
    expect(st.m.has(BULLES_KEY)).toBe(false);
    for (const k of CONSEILS_KEYS) expect(st.m.has(k)).toBe(false);
    expect(Array.from(st.m.keys()).sort()).toEqual(['voracine.defi.historique.v1', 'voracine.galaxie.v1', 'voracine.hautsFaits', 'voracine.sauvegarde.v1']);
    expect(new Bulles(st).a('brouilleur')).toBe(false);
  });

  it('une bulle déjà vue peut se représenter après la réinitialisation', () => {
    const st = faux();
    const b = new Bulles(st);
    b.signaler('fanal');
    b.suivante(0, { tutoriel: false, recap: false, cinematique: false, panneau: false });
    b.confirmer(0);
    reinitialiserConseils(b, st);
    b.signaler('fanal');
    expect(b.enAttente()).toEqual(['fanal']);
  });

  it('sans stockage, ne plante pas ; la confirmation est le texte demandé', () => {
    reinitialiserConseils(new Bulles(null), null);
    expect(CONSEILS_REVUS).toBe('Les conseils réapparaîtront.');
  });

});

describe('Espace dans une fenêtre', () => {
  it('active le bouton focalisé quand une fenêtre est ouverte', () => {
    expect(espaceActiveBouton(true, { tagName: 'BUTTON' })).toBe(true);
  });
  it('la pause reste pour : aucune fenêtre, focus hors bouton, pas de cible', () => {
    expect(espaceActiveBouton(false, { tagName: 'BUTTON' })).toBe(false);
    expect(espaceActiveBouton(true, { tagName: 'DIV' })).toBe(false);
    expect(espaceActiveBouton(true, { tagName: 'BODY' })).toBe(false);
    expect(espaceActiveBouton(true, null)).toBe(false);
  });
});


describe('Échap dans la zone de texte du Menu', () => {
  it('Échap dans un champ de texte retire le focus et ferme la fenêtre', () => {
    expect(echapDansChamp('Escape', { tagName: 'TEXTAREA' })).toBe(true);
    expect(echapDansChamp('Escape', { tagName: 'INPUT' })).toBe(true);
  });
  it('autre touche ou autre élément : rien de spécial', () => {
    expect(echapDansChamp('a', { tagName: 'TEXTAREA' })).toBe(false);
    expect(echapDansChamp('Escape', { tagName: 'BUTTON' })).toBe(false);
    expect(echapDansChamp('Escape', null)).toBe(false);
  });
});
