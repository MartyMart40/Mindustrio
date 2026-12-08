// Drapeau propre d'une couveuse : vrai moteur, commande, sauvegarde, ancien état, destruction, fiche et textes.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { removeOrgan } from '../src/sim/organs';
import { commandeDrapeauGeneral, commandeDrapeauPropre, consigneModel } from '../src/ui/consignes';
import type { GameState, Organ } from '../src/sim/types';

function avecCouveuse(): { s: GameState; o: Organ } {
  const s = createGame(5);
  const o: Organ = { id: s.nextId++, type: 'couveuse', x: 4, y: 4, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o);
  return { s, o };
}

/** L'organe dans le JSON d'une sauvegarde (les tables y sont `{ __t: 'Map', v: [[id, objet]] }`). */
function brut(raw: { organs: { v: [number, Record<string, unknown>][] } }, id: number): Record<string, unknown> {
  return raw.organs.v.find((e) => e[0] === id)![1];
}

describe('sauvegarde du drapeau de couveuse', () => {
  it('commande, sauvegarde et chargement le gardent', () => {
    const { s, o } = avecCouveuse();
    expect(applyCommand(s, commandeDrapeauPropre(o.id, { x: 12, y: -4 })).ok).toBe(true);
    const t = deserialize(serialize(s));
    expect(t.organs.get(o.id)?.drapeau).toEqual({ x: 12, y: -4 });
    expect(applyCommand(t, commandeDrapeauGeneral(o.id)).ok).toBe(true);
    expect(deserialize(serialize(t)).organs.get(o.id)?.drapeau).toBeUndefined();
  });
  it('ancien état sans drapeau : se charge ; drapeau abîmé : retiré', () => {
    const { s, o } = avecCouveuse();
    const raw = JSON.parse(serialize(s));
    expect(deserialize(JSON.stringify(raw)).organs.get(o.id)?.drapeau).toBeUndefined();
    const e = brut(raw, o.id);
    e.drapeau = { x: 'a', y: 2 };
    expect(deserialize(JSON.stringify(raw)).organs.get(o.id)?.drapeau).toBeUndefined();
    e.drapeau = { x: 3, y: 4 };
    expect(deserialize(JSON.stringify(raw)).organs.get(o.id)?.drapeau).toEqual({ x: 3, y: 4 });
  });
  it('retirer la couveuse emporte son drapeau', () => {
    const { s, o } = avecCouveuse();
    applyCommand(s, commandeDrapeauPropre(o.id, { x: 1, y: 1 }));
    removeOrgan(s, o);
    expect(s.organs.has(o.id)).toBe(false);
    expect([...s.organs.values()].some((x) => x.drapeau !== undefined)).toBe(false);
  });
});

describe('fiche : Envoyer au drapeau', () => {
  it('le modèle dit quel drapeau est suivi, sans tiret', () => {
    const { s, o } = avecCouveuse();
    const m0 = consigneModel(o, 0, s);
    expect(m0?.drapeau.propre).toBe(false);
    expect(m0?.drapeau.poser).toBe('Poser son drapeau');
    applyCommand(s, commandeDrapeauPropre(o.id, { x: 1, y: 1 }));
    const m1 = consigneModel(o, 0, s);
    expect(m1?.drapeau.propre).toBe(true);
    expect(m1?.drapeau.poser).toBe('Déplacer son drapeau');
    for (const t of [m0?.drapeau.texte, m1?.drapeau.texte, m1?.drapeau.poser]) { expect(t).not.toMatch(/[–—]/); expect(t).not.toContain("'"); }
  });
});
