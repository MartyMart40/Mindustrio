/** Conseil de neurogel du stade 3 : temps restant au rythme actuel, boss qui arrive avant, glandes à régler. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { placeOrgan } from '../../src/sim/organs';
import { NEUROGEL, conseilNeurogel, dureeMin, secondesAvantAssaut } from '../../src/ui/neurogel';
import { TPS, tkey } from '../../src/sim/types';
import type { GameState } from '../../src/sim/types';

/** Stade 3, tutoriel fini, calme, or et méthane en réserve, une glande posée (recette donnée, aucune si null). */
function partie(recette: number | null = 0): GameState {
  const s = createGame(7);
  s.evo.stage = 3;
  s.waves.number = 3;
  s.waves.phase = 'calme';
  s.waves.timer = 100 * TPS;
  (s as { ui?: { done: string[] } }).ui = { done: ['assaut1', 'racine'] };
  for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
  s.stock.biomasse = 5000; s.stock.fer = 400; s.stock.or = 300; s.stock.methane = 900; s.stock.neurogel = 0;
  if (recette !== null) {
    expect(placeOrgan(s, 'glande', s.brain.x + 3, s.brain.y + 3).ok).toBe(true);
    const o = [...s.organs.values()].find((x) => x.type === 'glande')!;
    o.connected = true; o.building = 0; o.recipe = recette;
    if (recette === 1) o.actual = 1;
  }
  return s;
}

describe('conseilNeurogel', () => {
  it('donne le temps restant au rythme actuel et renvoie vers la fiche d’une glande', () => {
    const s = partie(1);
    const a = conseilNeurogel(s);
    expect(a?.id).toBe('eco-neurogel');
    expect(a?.text).toBe('Neurogel : au rythme actuel, le stade 4 dans 25 min. Passe d’autres glandes sur le neurogel');
    // aucune glande de chitine à convertir : pas de lien vers une fiche
    expect(a?.voir).toBeUndefined();
    const b = partie(0);
    const g = [...b.organs.values()].find((x) => x.type === 'glande')!;
    const a2 = conseilNeurogel(b, { revenu: 1 });
    expect(a2?.voir).toEqual({ type: 'glande', id: g.id });
    expect(a2?.text).toContain('dans 25 min');
  });

  it('dit qu’aucune glande ne fabrique de neurogel', () => {
    const s = partie(0);
    // l'objectif « Produis du neurogel » parle d'abord tant qu'aucun neurogel n'a été fabriqué
    expect(conseilNeurogel(s)).toBeNull();
    s.stats.produced.neurogel = 5;
    const a = conseilNeurogel(s);
    expect(a?.text).toBe('Neurogel : aucune glande n’en fabrique, le stade 4 attend 1 500, et le Croiseur aérien arrive à l’assaut 20 (dans 50 min). Règle une glande sur le neurogel');
    expect(a?.step({ kind: 'tentacule' }, false)).toMatch(/recette neurogel/);
  });

  it('ne parle plus du Mécha : il ne vient qu’une fois le stade 4 atteint, donc jamais avant lui', () => {
    const s = partie(1);
    s.waves.number = 9;
    const a = conseilNeurogel(s);
    expect(a?.text).toBe('Neurogel : au rythme actuel, le stade 4 dans 25 min. Passe d’autres glandes sur le neurogel');
    expect(a?.text).not.toContain('Mécha');
  });

  it('annonce un autre boss (Croiseur) quand il arrive avant le stade 4', () => {
    const s = partie(1);
    s.waves.number = 19;
    const a = conseilNeurogel(s);
    expect(a?.text).toMatch(/^Neurogel : au rythme actuel, le stade 4 dans 25 min, mais le Croiseur aérien arrive avant, à l’assaut 20 \(dans \d+ min\)\. /);
    expect(secondesAvantAssaut(s, 20)).toBeGreaterThan(s.waves.timer / TPS);
  });

  it('se tait : verdict de Production, assaut, hors stade 3, neurogel suffisant, attente courte', () => {
    expect(conseilNeurogel(partie(1), { verdictNeurogel: true })).toBeNull();
    const s = partie(1);
    s.waves.phase = 'assaut';
    expect(conseilNeurogel(s)).toBeNull();
    const t = partie(1);
    t.evo.stage = 2;
    expect(conseilNeurogel(t)).toBeNull();
    const u = partie(1);
    u.stock.neurogel = 1500;
    expect(conseilNeurogel(u)).toBeNull();
    const v = partie(1);
    expect(conseilNeurogel(v, { revenu: 1500 / (NEUROGEL.attenteMin * 60 - 20) })).toBeNull();
  });

  it('se tait si l’or ou le méthane manque, ou si une autre matière retarde davantage', () => {
    const s = partie(1);
    s.stock.methane = 0;
    expect(conseilNeurogel(s)).toBeNull();
    const t = partie(1);
    t.stock.chitine = 0;
    expect(conseilNeurogel(t, { autres: { chitine: 0.1 } })).toBeNull();
  });

  it('n’emploie ni tiret long ni apostrophe droite, et formate la durée', () => {
    const a = conseilNeurogel(partie(1));
    expect(a?.text).not.toMatch(/[\u2013\u2014']/);
    expect(a?.step({ kind: 'tentacule' }, false)).not.toMatch(/[\u2013\u2014']/);
    expect(dureeMin(22 * 60)).toBe('22 min');
    expect(dureeMin(4000)).toBe('plus d’une heure');
  });
});
