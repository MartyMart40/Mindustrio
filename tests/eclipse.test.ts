// Éclipse : événement céleste rare (une par planète au plus, dès la planète 3, moment tiré du hachage), annoncée 30 s avant, 60 s de nuit en
// plein jour (noctules, lumières humaines, fusées éclairantes), sauvegarde et nettoyage, Bac à sable, rendu (fonctions pures), textes, sons.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { ECLIPSE as E } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat } from '../src/sim/combat';
import { eclipseCompte, eclipseEnCours, forceEclipse, forcerEclipse, planEclipse, tickEclipse } from '../src/sim/eclipse';
import { nuitKraken } from '../src/sim/kraken';
import { estNuit, lumieres } from '../src/sim/noctule';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand } from '../src/sim/sim';
import type { Creature, GameState, Human, Organ, Outpost, SimEvent } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { avecEclipse } from '../src/render/cielMath';
import { dessinerEclipse, geometrieEclipse, rayonSoleil } from '../src/render/eclipseDessin';
import { STYLES } from '../src/render/style';
import { badgeEclipse, meteoBadge } from '../src/ui/regles';
import { CONSEIL_ECLIPSE, ECLIPSE_DEBUT_TEXTE, ECLIPSE_FIN_TEXTE, eclipseAnnonceJournal, eclipseAnnonceTexte } from '../src/ui/eclipseUi';
import { TOAST_TEXT_MAX } from '../src/ui/messages';
import { ECHELLE_SFX } from '../src/ui/mixage';
import { categorieDe } from '../src/ui/bruitages';
import { maxParSon } from '../src/ui/niveauxSfx';
import { makeState } from './_fauxMonde';

function etat(tick: number, planete = 3, seed = 7): GameState {
  const s = makeState(100000);
  s.tick = tick; s.planet = planete; s.seed = seed;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const evs = (s: GameState, type: SimEvent['type']): SimEvent[] => s.events.filter((e) => e.type === type);
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickEclipse(s); tickCombat(s); } };

describe('moment tiré du hachage', () => {
  it('est déterministe, propre à la graine et à la planète, en fin de journée d\'un des premiers cycles', () => {
    const a = planEclipse(42, 3), b = planEclipse(42, 3);
    expect(b).toEqual(a);
    expect(a.fin - a.debut).toBe(E.duree);
    const vus = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) for (const pl of [3, 4, 7]) {
      const p = planEclipse(seed, pl);
      vus.add(p.debut);
      expect(p.debut).toBeGreaterThan(E.annonce);
      expect(p.fin).toBeLessThanOrEqual(E.cycleMax * 8 * 60 * TPS + 60 * TPS);
      // plein jour du début de l'annonce à la fin : la nuit du cycle n'y est pour rien
      for (let t = p.debut - E.annonce; t <= p.fin; t += 15) expect(nuitKraken(t)).toBe(0);
    }
    expect(vus.size).toBeGreaterThan(40);
  });
  it('n\'appelle jamais Math.random ni le hasard de la partie', () => {
    const spy = vi.spyOn(Math, 'random');
    const s = etat(0);
    const rng = s.rng;
    run(s, 3000);
    expect(spy).not.toHaveBeenCalled();
    expect(s.rng).toBe(rng);
    spy.mockRestore();
  });
});

describe('déclenchement et durée', () => {
  it('aucun effet sur les planètes 1 et 2 : jamais d\'état, jamais d\'événement', () => {
    for (const pl of [1, 2]) {
      const s = etat(0, pl);
      const p = planEclipse(s.seed, pl);
      s.tick = p.debut - 5 * TPS;
      run(s, 90 * TPS);
      expect(s.eclipse).toBeUndefined();
      expect(s.events.filter((e) => e.type.startsWith('eclipse'))).toHaveLength(0);
      expect(estNuit(s)).toBe(false);
    }
  });
  it('planète 3 : annonce 30 s avant, début à l\'heure, fin 60 s plus tard', () => {
    const s = etat(0);
    const p = planEclipse(s.seed, 3);
    s.tick = p.debut - E.annonce - 5;
    run(s, 4);
    expect(s.eclipse).toBeDefined();
    expect(evs(s, 'eclipseAnnonce')).toHaveLength(0);
    run(s, 1 + 0);
    expect(evs(s, 'eclipseAnnonce')).toHaveLength(1);
    expect((evs(s, 'eclipseAnnonce')[0] as { n: number }).n).toBe(30);
    expect(eclipseCompte(s)?.etat).toBe('annonce');
    expect(eclipseEnCours(s)).toBe(false);
    run(s, E.annonce - 1);
    expect(eclipseEnCours(s)).toBe(false);
    run(s, 1);
    expect(s.tick).toBe(p.debut);
    expect(eclipseEnCours(s)).toBe(true);
    expect(evs(s, 'eclipseDebut')).toHaveLength(1);
    expect(eclipseCompte(s)?.etat).toBe('actif');
    run(s, E.duree - 1);
    expect(eclipseEnCours(s)).toBe(true);
    run(s, 1);
    expect(eclipseEnCours(s)).toBe(false);
    expect(evs(s, 'eclipseFin')).toHaveLength(1);
    expect(eclipseCompte(s)).toBeNull();
  });
  it('une seule par planète : rien de plus pendant des heures de jeu', () => {
    const s = etat(0);
    run(s, 40 * 60 * TPS);
    expect(evs(s, 'eclipseAnnonce')).toHaveLength(1);
    expect(evs(s, 'eclipseDebut')).toHaveLength(1);
    expect(evs(s, 'eclipseFin')).toHaveLength(1);
    expect(s.eclipse?.phase).toBe(3);
  });
  it('une partie déjà plus avancée que le moment tiré n\'a pas d\'éclipse en retard', () => {
    const s = etat(planEclipse(7, 3).fin + 100);
    run(s, 100);
    expect(s.eclipse?.phase).toBe(3);
    expect(evs(s, 'eclipseDebut')).toHaveLength(0);
    expect(estNuit(s)).toBe(false);
  });
  it('un nouveau tirage par planète : une planète 4 a la sienne', () => {
    const s = etat(0, 4);
    run(s, 25 * 60 * TPS);
    expect(evs(s, 'eclipseDebut')).toHaveLength(1);
  });
});

describe('effet nuit', () => {
  const p = planEclipse(7, 3);
  const MILIEU = p.debut + 20 * TPS;
  function perchoir(s: GameState, x: number, y: number): Organ {
    const o: Organ = { id: s.nextId++, type: 'perchoir', x, y, hp: 1e6, maxHp: 1e6, connected: true, cooldown: 1e9, building: 0 };
    s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
    return o;
  }
  const humain = (s: GameState, x: number, y: number): Human => { const h = spawnHuman(s, 'soldat', x, y); h.hp = h.maxHp = 1e6; h.ttl = 1e9; return h; };

  it('le jour est le jour avant et après, la nuit pendant', () => {
    const s = etat(MILIEU);
    s.eclipse = { debut: p.debut, fin: p.fin, phase: 2 };
    expect(nuitKraken(s.tick)).toBe(0);
    expect(estNuit(s)).toBe(true);
    s.tick = p.fin;
    expect(estNuit(s)).toBe(false);
    s.tick = p.debut - 1;
    expect(estNuit(s)).toBe(false);
  });
  it('les noctules se réveillent en plein jour et chassent, puis se rendorment', () => {
    const s = etat(p.debut - 10);
    s.eclipse = { debut: p.debut, fin: p.fin, phase: 1 };
    const o = perchoir(s, 10, 0);
    const c: Creature = spawnCreature(s, 'noctule', 10.4, 0.6);
    c.home = o.id; c.perche = true; c.hp = c.maxHp = 1e6;
    const h = humain(s, 16, 0); const hp = h.hp;
    run(s, 5);
    expect(c.perche).toBe(true);
    run(s, 15 + 6 * TPS);
    expect(c.perche).toBeUndefined();
    expect(h.hp).toBeLessThan(hp);
    s.tick = p.fin;
    run(s, 60 * TPS);
    expect(c.perche).toBe(true);
  });
  it('les humains allument leurs lumières pendant l\'éclipse seulement', () => {
    const s = etat(p.debut - 5);
    s.eclipse = { debut: p.debut, fin: p.fin, phase: 1 };
    const post = { id: s.nextId++, x: 5, y: 5, hp: 100, maxHp: 100, level: 1, cooldown: 0, kind: 'bastion' } as unknown as Outpost;
    s.outposts.set(post.id, post);
    expect(lumieres(s, [])).toHaveLength(0);
    s.tick = MILIEU;
    expect(lumieres(s, []).length).toBeGreaterThan(0);
    s.tick = p.fin + 1;
    expect(lumieres(s, [])).toHaveLength(0);
  });
  it('les lance-filets tirent leurs fusées éclairantes en plein jour d\'éclipse, pas avant', () => {
    const s = etat(p.debut - 40);
    s.eclipse = { debut: p.debut, fin: p.fin, phase: 1 };
    const t = spawnHuman(s, 'lancefilets', 10, 0); t.hp = t.maxHp = 1e6; t.ttl = 1e9;
    const c = spawnCreature(s, 'noctule', 17, 0); c.hp = c.maxHp = 1e6;
    run(s, 2);
    expect(s.fusees).toBeUndefined();
    s.tick = MILIEU;
    run(s, 1);
    expect(s.fusees?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('sauvegarde et nettoyage', () => {
  it('une sauvegarde en pleine éclipse se recharge à l\'identique', () => {
    const s = etat(0);
    const p = planEclipse(s.seed, 3);
    s.tick = p.debut + 10 * TPS;
    s.eclipse = { debut: p.debut, fin: p.fin, phase: 2 };
    const r = deserialize(serialize(s));
    expect(r).not.toBeNull();
    expect(r!.eclipse).toEqual(s.eclipse);
    expect(estNuit(r!)).toBe(true);
    // les deux continuent pareil
    run(s, E.duree); run(r!, E.duree);
    expect(r!.eclipse).toEqual(s.eclipse);
    expect(evs(r!, 'eclipseFin')).toHaveLength(1);
  });
  it('une ancienne sauvegarde n\'a pas d\'éclipse', () => {
    const r = deserialize(serialize(etat(0)));
    expect(r!.eclipse).toBeUndefined();
  });
  it('un état abîmé est oublié, comme une éclipse avant la planète 3', () => {
    for (const mauvais of [{ debut: NaN, fin: 5, phase: 1 }, { debut: 10, fin: 5, phase: 1 }, { debut: 1, fin: 5, phase: 9 }, 'x', null]) {
      const s = etat(100);
      (s as unknown as Record<string, unknown>).eclipse = mauvais;
      expect(deserialize(serialize(s))!.eclipse).toBeUndefined();
    }
    const s1 = etat(100, 1);
    s1.eclipse = { debut: 500, fin: 2000, phase: 0 };
    expect(deserialize(serialize(s1))!.eclipse).toBeUndefined();
  });
  it('une phase incohérente avec le tic se remet d\'aplomb', () => {
    const s = etat(300);
    s.eclipse = { debut: 200, fin: 2000, phase: 3 };
    expect(deserialize(serialize(s))!.eclipse?.phase).toBe(2);
  });
});

describe('Bac à sable', () => {
  it('le bouton déclenche une éclipse sur n\'importe quelle planète, une à la fois', () => {
    const s = etat(1000, 1);
    s.bac = { heure: 'jour' };
    expect(applyCommand(s, { type: 'bac', act: { k: 'eclipse' } }).ok).toBe(true);
    expect(s.eclipse).toEqual({ debut: 1000 + E.annonce, fin: 1000 + E.annonce + E.duree, phase: 1 });
    expect(evs(s, 'eclipseAnnonce')).toHaveLength(1);
    expect(forcerEclipse(s).ok).toBe(false);
    s.tick = 1000 + E.annonce;
    tickEclipse(s);
    expect(estNuit(s)).toBe(true);
    s.tick = 1000 + E.annonce + E.duree;
    tickEclipse(s);
    expect(estNuit(s)).toBe(false);
    expect(forcerEclipse(s).ok).toBe(true);
  });
  it('le Bac à sable de la planète 1 garde son éclipse à la sauvegarde', () => {
    const s = etat(1000, 1);
    s.bac = {};
    forcerEclipse(s);
    expect(deserialize(serialize(s))!.eclipse).toEqual(s.eclipse);
  });
});

describe('rendu', () => {
  it('la nuit affichée monte jusqu\'à la profondeur sans éclaircir une vraie nuit', () => {
    expect(avecEclipse(null, 1)).toBeNull();
    const jour = { nuit: 0, chaud: 0.4 };
    expect(avecEclipse(jour, 0)).toBe(jour);
    expect(avecEclipse(jour, 1)!.nuit).toBeCloseTo(E.profondeur);
    expect(avecEclipse(jour, 1)!.chaud).toBe(0);
    expect(avecEclipse({ nuit: 1, chaud: 0 }, 1)!.nuit).toBe(1);
  });
  it('la force visuelle suit l\'annonce, le fondu d\'entrée, le plein, le fondu de sortie', () => {
    const s = etat(0);
    const p = planEclipse(s.seed, 3);
    s.eclipse = { debut: p.debut, fin: p.fin, phase: 1 };
    s.tick = p.debut - E.approche - 1;
    expect(forceEclipse(s)).toEqual({ couv: 0, ombre: 0 });
    s.tick = p.debut - 3 * TPS;
    expect(forceEclipse(s).couv).toBeGreaterThan(0);
    expect(forceEclipse(s).ombre).toBe(0);
    s.tick = p.debut + E.fondu / 2;
    expect(forceEclipse(s).ombre).toBeGreaterThan(0);
    expect(forceEclipse(s).ombre).toBeLessThan(1);
    s.tick = p.debut + 20 * TPS;
    expect(forceEclipse(s)).toEqual({ couv: 1, ombre: 1 });
    s.tick = p.fin - E.fondu / 2;
    expect(forceEclipse(s).ombre).toBeLessThan(1);
    s.tick = p.fin + 3 * E.fondu;
    expect(forceEclipse(s)).toEqual({ couv: 0, ombre: 0 });
  });
  it('la lune glisse sur le soleil : rien caché au début, tout à la fin, jamais décroissant', () => {
    expect(geometrieEclipse(800, 600, 0).cache).toBe(0);
    expect(geometrieEclipse(800, 600, 1).cache).toBeGreaterThan(0.97);
    let prev = -1;
    for (let c = 0; c <= 1; c += 0.05) { const k = geometrieEclipse(800, 600, c).cache; expect(k).toBeGreaterThanOrEqual(prev - 1e-9); prev = k; }
    const g = geometrieEclipse(800, 600, 0.5);
    expect(g.sx + g.r).toBeLessThan(800);
    expect(g.sy - g.r).toBeGreaterThan(0);
    expect(rayonSoleil(100, 100)).toBeGreaterThanOrEqual(20);
  });

  /** Faux contexte 2D : compte les appels et garde les propriétés écrites. */
  function faux(): { g: CanvasRenderingContext2D; appels: Record<string, number>; props: Record<string, unknown> } {
    const appels: Record<string, number> = {}, props: Record<string, unknown> = {};
    const g = new Proxy({}, {
      get: (_t, k: string) => (k in props ? props[k] : (...a: unknown[]) => { appels[k] = (appels[k] ?? 0) + 1; return k === 'createRadialGradient' ? { addColorStop: () => undefined } : a; }),
      set: (_t, k: string, v) => { props[k] = v; if (k === 'shadowBlur' && (v as number) > 0) appels.lueur = (appels.lueur ?? 0) + 1; return true; },
    }) as unknown as CanvasRenderingContext2D;
    return { g, appels, props };
  }
  it('rien n\'est dessiné sans couverture', () => {
    const f = faux();
    dessinerEclipse(f.g, 800, 600, 0, 1, { style: 'classique', contraste: false, lowDetail: false, calm: false });
    expect(Object.keys(f.appels)).toHaveLength(0);
  });
  it('les trois styles se dessinent ; la qualité Basse n\'utilise ni dégradé ni lueur, les effets réduits ne dépendent pas du temps', () => {
    for (const style of STYLES) {
      const plein = faux();
      dessinerEclipse(plein.g, 800, 600, 1, 3, { style, contraste: false, lowDetail: false, calm: false });
      expect(plein.appels.arc).toBeGreaterThan(1);
      const bas = faux();
      dessinerEclipse(bas.g, 800, 600, 1, 3, { style, contraste: false, lowDetail: true, calm: false });
      expect(bas.appels.arc).toBeGreaterThan(1);
      expect(bas.appels.createRadialGradient ?? 0).toBe(0);
      expect(bas.appels.lueur ?? 0).toBe(0);
      expect((bas.appels.moveTo ?? 0)).toBeLessThanOrEqual(plein.appels.moveTo ?? 0 + 100);
      const a = faux(), b = faux();
      const o = { style, contraste: false, lowDetail: false, calm: true };
      dessinerEclipse(a.g, 800, 600, 1, 1, o);
      dessinerEclipse(b.g, 800, 600, 1, 99, o);
      expect(b.appels).toEqual(a.appels);
      expect(b.props).toEqual(a.props);
    }
  });
});

describe('interface', () => {
  it('le badge annonce puis compte, et rien sinon', () => {
    const s = etat(0);
    expect(badgeEclipse(s)).toBeNull();
    const p = planEclipse(s.seed, 3);
    s.tick = p.debut - E.annonce; tickEclipse(s);
    expect(badgeEclipse(s)).toMatchObject({ etat: 'annonce', kind: 'eclipse', text: 'Éclipse dans 30 s' });
    expect(meteoBadge(s)?.kind).toBe('eclipse');
    s.tick = p.debut; tickEclipse(s);
    expect(badgeEclipse(s)).toMatchObject({ etat: 'actif', text: 'Éclipse 60 s' });
    s.tick = p.fin; tickEclipse(s);
    expect(badgeEclipse(s)).toBeNull();
  });
  it('les textes sont courts, sans tiret long, avec des apostrophes courbes', () => {
    for (const t of [eclipseAnnonceTexte(), ECLIPSE_DEBUT_TEXTE, ECLIPSE_FIN_TEXTE]) expect(t.length).toBeLessThanOrEqual(TOAST_TEXT_MAX);
    for (const t of [eclipseAnnonceTexte(), eclipseAnnonceJournal(30), ECLIPSE_DEBUT_TEXTE, ECLIPSE_FIN_TEXTE, CONSEIL_ECLIPSE]) {
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toContain('\'');
    }
  });
  it('le bruitage est limité à une instance, rangé parmi les alertes, jamais amplifié', () => {
    expect(maxParSon('eclipse')).toBe(1);
    expect(categorieDe('eclipse')).toBe('alerte');
    expect(ECHELLE_SFX.eclipse).toBeLessThanOrEqual(1);
  });
});
