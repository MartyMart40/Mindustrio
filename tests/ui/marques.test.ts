/** Emplacements marqués pour les organes d'usine demandés par le guide. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { canPlaceOrgan } from '../../src/sim/organs';
import { planUsine } from '../../src/sim/auto';
import { economieAdvice } from '../../src/ui/economie';
import { emplacements, marquesDuGuide, organeAMarquer, organeAttendu, premierEmplacement, texteCibles } from '../../src/ui/marques';
import type { GameState } from '../../src/sim/types';
import { tkey } from '../../src/sim/types';

function partie(): GameState {
  const s = createGame(7);
  s.evo.stage = 2;
  s.waves.number = 2;
  s.waves.phase = 'calme';
  (s as { ui?: { done: string[] } }).ui = { done: ['assaut1', 'racine'] };
  for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
  s.stock.biomasse = 2000; s.stock.fer = 400; s.stock.chitine = 0;
  return s;
}

describe('organeAttendu et organeAMarquer', () => {
  it('reconnaît les objectifs et les conseils d’économie d’organes d’usine', () => {
    expect(organeAttendu('glande')).toBe('glande');
    expect(organeAttendu('eco-glande')).toBe('glande');
    expect(organeAttendu('eco-digesteur')).toBe('digesteur');
    expect(organeAttendu('digesteur')).toBe('digesteur');
    expect(organeAttendu('epine')).toBeNull();
    expect(organeAttendu('eco-or')).toBeNull();
    expect(organeAttendu('def-renforcer')).toBeNull();
    expect(organeAttendu('')).toBeNull();
    expect(organeAttendu(undefined)).toBeNull();
  });

  it('ne marque que si l’outil en main est l’organe attendu', () => {
    expect(organeAMarquer('eco-glande', { kind: 'organe', organ: 'glande' })).toBe('glande');
    expect(organeAMarquer('eco-glande', { kind: 'organe', organ: 'digesteur' })).toBeNull();
    expect(organeAMarquer('eco-glande', { kind: 'tentacule' })).toBeNull();
    expect(organeAMarquer('glande', { kind: 'voir' })).toBeNull();
  });
});

describe('emplacements', () => {
  it('donne 3 tuiles valides, celles de planUsine, sans modifier l’état', () => {
    const s = partie();
    const avant = JSON.stringify([s.stock, s.organs.size, s.tapis.size]);
    const pts = emplacements(s, 'glande');
    expect(pts.length).toBe(3);
    const ref = planUsine(s, 'glande', 3).poses;
    expect(pts).toEqual(ref.map((p) => ({ x: p.x, y: p.y })));
    for (const p of pts) expect(canPlaceOrgan(s, 'glande', p.x, p.y, true).ok).toBe(true);
    expect(JSON.stringify([s.stock, s.organs.size, s.tapis.size])).toBe(avant);
  });

  it('les marque même quand le stock ne paie pas', () => {
    const s = partie();
    s.stock.biomasse = 0; s.stock.fer = 0;
    expect(emplacements(s, 'glande').length).toBe(3);
    expect(s.stock.biomasse).toBe(0);
  });

  it('est vide sans tapis libre', () => {
    const s = createGame(7);
    s.tapis.clear();
    expect(emplacements(s, 'digesteur')).toEqual([]);
  });
});

describe('marquesDuGuide', () => {
  it('marque quand le conseil attend la glande et qu’elle est en main', () => {
    const s = partie();
    const m = marquesDuGuide(s, 'eco-glande', { kind: 'organe', organ: 'glande' });
    expect(m?.organ).toBe('glande');
    expect(m?.pts.length).toBe(3);
  });

  it('se tait sans outil, avec un autre organe, pendant un assaut ou un geste en attente', () => {
    const s = partie();
    expect(marquesDuGuide(s, 'eco-glande', { kind: 'tentacule' })).toBeNull();
    expect(marquesDuGuide(s, 'eco-glande', { kind: 'organe', organ: 'epine' })).toBeNull();
    expect(marquesDuGuide(s, undefined, { kind: 'organe', organ: 'glande' })).toBeNull();
    expect(marquesDuGuide(s, 'eco-glande', { kind: 'organe', organ: 'glande' }, true)).toBeNull();
    s.waves.phase = 'assaut';
    expect(marquesDuGuide(s, 'eco-glande', { kind: 'organe', organ: 'glande' })).toBeNull();
  });

  it('se tait pour un organe sans conseil d’usine', () => {
    const s = partie();
    expect(marquesDuGuide(s, 'epine', { kind: 'organe', organ: 'epine' })).toBeNull();
    expect(marquesDuGuide(s, 'couveuse', { kind: 'organe', organ: 'glande' })).toBeNull();
  });
});

describe('premierEmplacement et textes', () => {
  it('Voir vise le premier emplacement', () => {
    const s = partie();
    expect(premierEmplacement(s, 'eco-digesteur')).toEqual(emplacements(s, 'digesteur')[0]);
    expect(premierEmplacement(s, 'epine')).toBeNull();
  });

  it('le conseil d’économie parle de cercles, avec la cible Voir', () => {
    const s = partie();
    const adv = economieAdvice(s);
    expect(adv?.id).toBe('eco-glande');
    expect(adv?.cible).toBe('usine');
    expect(adv?.step({ kind: 'organe', organ: 'glande' }, true)).toContain('Touche un des cercles près du cerveau');
    expect(adv?.step({ kind: 'organe', organ: 'glande' }, false)).toContain('Clique un des cercles');
  });

  it('retombe sur le tapis vivant quand il n’y a aucun cercle à montrer', () => {
    const s = createGame(7);
    s.tapis.clear();
    expect(texteCibles(s, 'glande', true)).toBe('Touche le tapis vivant près du cerveau');
  });
});
