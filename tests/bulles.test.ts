// Bulles de découverte : une seule fois par joueur, file d'attente, écart de 20 s, exclusions (tutoriel, récap, cinématique), détection en lecture seule.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { spawnCreature, spawnHuman } from '../src/sim/combat';
import { BULLES, BULLES_KEY, BULLE_ATTENTE_MAX_MS, BULLE_ECART_MS, BULLE_FILE_MAX, BULLE_LECTURE_MIN_MS, Bulles, bloquee, contexteBulle, nouveautesVues } from '../src/ui/bulles';
import type { BulleId, ContexteBulle, StockageBulles } from '../src/ui/bulles';
import { makeState } from './_fauxMonde';

const LIBRE: ContexteBulle = { tutoriel: false, recap: false, cinematique: false, panneau: false };
const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');

function faux(): StockageBulles & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
}

/** Montre la bulle suivante et la confirme à l'écran au même instant. */
function montrer(b: Bulles, now: number, ctx: ContexteBulle = LIBRE): BulleId | null {
  const d = b.suivante(now, ctx);
  if (d === null) return null;
  b.confirmer(now);
  return d.id;
}

describe('bulles de découverte : file et mémoire', () => {
  it('une nouveauté ne s’affiche qu’une seule fois, même signalée à répétition', () => {
    const b = new Bulles(faux());
    b.signaler('brouilleur'); b.signaler('brouilleur');
    expect(b.enAttente()).toEqual(['brouilleur']);
    expect(montrer(b, 0)).toBe('brouilleur');
    b.signaler('brouilleur');
    expect(b.enAttente()).toEqual([]);
    expect(montrer(b, 1e6)).toBeNull();
  });

  it('la mémoire est par joueur : une nouvelle instance sur le même stockage ne remontre rien', () => {
    const st = faux();
    const a = new Bulles(st);
    a.signaler('fanal');
    expect(montrer(a, 0)).toBe('fanal');
    expect(JSON.parse(st.m.get(BULLES_KEY) ?? '[]')).toEqual(['fanal']);
    const b = new Bulles(st);
    b.signaler('fanal');
    expect(b.enAttente()).toEqual([]);
    b.signaler('nuage');
    expect(b.enAttente()).toEqual(['nuage']);
  });

  it('au plus une bulle toutes les 20 s, les autres attendent dans l’ordre', () => {
    const b = new Bulles(faux());
    b.signaler('eclipse'); b.signaler('noctules'); b.signaler('cristaux');
    expect(montrer(b, 1000)).toBe('eclipse');
    expect(b.suivante(1000 + BULLE_ECART_MS - 1, LIBRE)).toBeNull();
    expect(montrer(b, 1000 + BULLE_ECART_MS)).toBe('noctules');
    expect(b.suivante(1000 + BULLE_ECART_MS + 5, LIBRE)).toBeNull();
    expect(b.enAttente()).toEqual(['cristaux']);
    expect(montrer(b, 1000 + 2 * BULLE_ECART_MS)).toBe('cristaux');
  });

  it('l’écart se compte depuis l’affichage réel, pas depuis l’envoi', () => {
    const b = new Bulles(faux());
    b.signaler('eclipse'); b.signaler('noctules');
    expect(b.suivante(0, LIBRE)?.id).toBe('eclipse');
    b.confirmer(12000);                       // la notification a attendu en file jusqu'à 12 s
    expect(b.suivante(20000, LIBRE)).toBeNull();
    expect(b.suivante(12000 + BULLE_ECART_MS, LIBRE)?.id).toBe('noctules');
  });

  it('une bulle perdue en route n’est pas notée vue : elle est rendue et reviendra', () => {
    const st = faux();
    const b = new Bulles(st);
    b.signaler('nuage'); b.signaler('fanal');
    expect(b.suivante(0, LIBRE)?.id).toBe('nuage');
    expect(b.enCours()).toBe('nuage');
    expect(b.suivante(BULLE_ATTENTE_MAX_MS - 1, LIBRE)).toBeNull();   // encore en route : rien d'autre
    expect(b.a('nuage')).toBe(false);
    expect(st.m.has(BULLES_KEY)).toBe(false);
    expect(b.suivante(BULLE_ATTENTE_MAX_MS, LIBRE)?.id).toBe('nuage'); // rendue, reprise en tête de file
    b.confirmer(BULLE_ATTENTE_MAX_MS + 10);
    expect(b.a('nuage')).toBe(true);
  });

  it('une bulle chassée de l’écran avant d’être lue revient ; lue assez longtemps, elle ne revient pas', () => {
    const st = faux();
    const b = new Bulles(st);
    b.signaler('eclipse'); b.signaler('fanal');
    b.suivante(0, LIBRE); b.confirmer(0);
    expect(b.enLecture()).toBe('eclipse');
    b.surveiller(1000, true);
    expect(b.enLecture()).toBe('eclipse');
    b.surveiller(2000, false);                     // un message pressant l'a chassée au bout de 2 s
    expect(b.a('eclipse')).toBe(false);
    expect(b.enAttente()).toEqual(['eclipse', 'fanal']);
    expect(JSON.parse(st.m.get(BULLES_KEY) ?? '[]')).toEqual([]);
    expect(b.suivante(BULLE_ECART_MS - 1, LIBRE)).toBeNull();
    expect(montrer(b, BULLE_ECART_MS)).toBe('eclipse');
    b.surveiller(BULLE_ECART_MS + BULLE_LECTURE_MIN_MS, true);
    expect(b.enLecture()).toBeNull();
    b.surveiller(BULLE_ECART_MS + BULLE_LECTURE_MIN_MS + 1, false);   // partie après la lecture : définitivement vue
    expect(b.a('eclipse')).toBe(true);
  });

  it('un toucher sur « Codex » vaut lecture : la bulle ne revient pas même si elle disparaît aussitôt', () => {
    const b = new Bulles(faux());
    b.signaler('fanal');
    b.suivante(0, LIBRE); b.confirmer(0);
    b.lue();
    b.surveiller(500, false);
    expect(b.a('fanal')).toBe(true);
    expect(b.enAttente()).toEqual([]);
  });

  it('la file est bornée', () => {
    const b = new Bulles(faux());
    for (const id of Object.keys(BULLES) as BulleId[]) b.signaler(id);
    expect(b.enAttente().length).toBeLessThanOrEqual(BULLE_FILE_MAX);
  });

  it('les exclusions retiennent la bulle sans la perdre ni la marquer vue', () => {
    const b = new Bulles(faux());
    b.signaler('lanceflammes');
    for (const k of ['tutoriel', 'recap', 'cinematique', 'panneau'] as const) {
      const ctx = { ...LIBRE, [k]: true };
      expect(bloquee(ctx)).toBe(true);
      expect(b.suivante(0, ctx)).toBeNull();
    }
    expect(b.enAttente()).toEqual(['lanceflammes']);
    expect(b.enCours()).toBeNull();
    expect(b.a('lanceflammes')).toBe(false);
    expect(montrer(b, 0)).toBe('lanceflammes');
  });

  it('« revoir les conseils » efface la mémoire et la file', () => {
    const st = faux();
    const b = new Bulles(st);
    b.signaler('nuage'); montrer(b, 0); b.signaler('fanal');
    b.reinitialiser();
    expect(b.a('nuage')).toBe(false);
    expect(b.enAttente()).toEqual([]);
    expect(st.m.has(BULLES_KEY)).toBe(false);
    b.signaler('nuage');
    expect(montrer(b, 0)).toBe('nuage');
  });

  it('une mémoire illisible ou un stockage absent ne casse rien', () => {
    const st = faux(); st.m.set(BULLES_KEY, '{pas du json');
    expect(() => new Bulles(st)).not.toThrow();
    const b = new Bulles(null);
    b.signaler('fanal');
    expect(montrer(b, 0)).toBe('fanal');
  });

  it('textes : une ou deux phrases, tutoiement, apostrophes courbes, pas de tiret long, « tuiles »', () => {
    for (const d of Object.values(BULLES)) {
      expect(d.texte).not.toMatch(TIRET);
      expect(d.texte).not.toMatch(/[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/);
      expect(d.texte).not.toMatch(/\bcases?\b/i);
      expect((d.texte.match(/[.!?](?=\s|$)/g) ?? []).length).toBeLessThanOrEqual(2);
      expect(d.cible).toMatch(/^\[data-(bestiaire|organ|cx)="/);
    }
  });
});

describe('bulles de découverte : détection en lecture seule', () => {
  const partout = (): boolean => true;

  it('brouilleur et lance-flammes seulement s’ils sont en vue', () => {
    const s = makeState();
    spawnHuman(s, 'brouilleur', 5, 5);
    spawnHuman(s, 'lanceflammes', 50, 50);
    expect(nouveautesVues(s, (x) => x < 10)).toEqual(['brouilleur']);
    expect(nouveautesVues(s, partout).sort()).toEqual(['brouilleur', 'lanceflammes']);
  });

  it('fusée éclairante, éclipse annoncée', () => {
    const s = makeState();
    expect(nouveautesVues(s, partout)).toEqual([]);
    s.fusees = [{ x0: 0, y0: 0, x: 3, y: 3, t: 0 }];
    s.eclipse = { debut: 600, fin: 1200, phase: 1 };
    expect(nouveautesVues(s, partout).sort()).toEqual(['eclipse', 'fusee']);
    s.eclipse.phase = 3;
    expect(nouveautesVues(s, partout)).toEqual(['fusee']);
  });

  it('noctules : seulement la nuit', () => {
    const s = makeState();
    spawnCreature(s, 'noctule', 2, 2);
    s.bac = { heure: 'jour' };
    expect(nouveautesVues(s, partout)).toEqual([]);
    s.bac = { heure: 'nuit' };
    expect(nouveautesVues(s, partout)).toEqual(['noctules']);
  });

  it('ne modifie pas l’état', () => {
    const s = makeState();
    spawnHuman(s, 'brouilleur', 5, 5);
    spawnCreature(s, 'noctule', 2, 2);
    s.bac = { heure: 'nuit' };
    const avant = JSON.stringify([s.humans.size, s.creatures.size, s.tick, s.rng, s.events.length, s.ui ?? null]);
    nouveautesVues(s, partout);
    expect(JSON.stringify([s.humans.size, s.creatures.size, s.tick, s.rng, s.events.length, s.ui ?? null])).toBe(avant);
  });

  it('le tutoriel du stade 1 bloque ; plus après la planète 1 ni au stade 2', () => {
    const s = makeState();
    const o = { recap: false, cinematique: false, panneau: false };
    expect(contexteBulle(s, o).tutoriel).toBe(true);
    s.planet = 13;
    expect(contexteBulle(s, o).tutoriel).toBe(false);
    s.planet = 1; s.evo.stage = 2;
    expect(contexteBulle(s, o).tutoriel).toBe(false);
    s.gameOver = true;
    expect(contexteBulle(s, o).recap).toBe(true);
  });
});
