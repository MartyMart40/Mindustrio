// Drapeau de ralliement : commande dans le vrai moteur, sauvegarde et chargement, ancienne sauvegarde sans drapeau.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { commandeToucher, conseilRalliement, ligneRalliement, messagePose, surDrapeau } from '../src/ui/ralliementUi';

describe('sauvegarde du drapeau', () => {
  it('une partie neuve n’a pas de drapeau', () => {
    expect(createGame(5).ralliement).toBeUndefined();
  });
  it('la commande pose, déplace et lève ; la sauvegarde le garde', () => {
    const s = createGame(5);
    expect(applyCommand(s, { type: 'ralliement', pt: { x: 12, y: -4 } }).ok).toBe(true);
    for (let i = 0; i < 30; i++) tick(s);
    const t = deserialize(serialize(s));
    expect(t.ralliement).toEqual({ x: 12, y: -4 });
    expect(applyCommand(t, { type: 'ralliement', pt: null }).ok).toBe(true);
    expect(deserialize(serialize(t)).ralliement).toBeUndefined();
  });
  it('un état ancien sans drapeau se charge ; un drapeau abîmé est levé', () => {
    const s = createGame(5);
    const raw = JSON.parse(serialize(s));
    delete raw.ralliement;
    expect(deserialize(JSON.stringify(raw)).ralliement).toBeUndefined();
    raw.ralliement = { x: 'a', y: 2 };
    expect(deserialize(JSON.stringify(raw)).ralliement).toBeUndefined();
    raw.ralliement = { x: 3, y: 4 };
    expect(deserialize(JSON.stringify(raw)).ralliement).toEqual({ x: 3, y: 4 });
  });
});

describe('interface du drapeau', () => {
  it('toucher la carte pose, retoucher le drapeau le lève', () => {
    const s = createGame(5);
    expect(commandeToucher(s, { x: 8, y: 9 }, 8.5, 9.5)).toEqual({ type: 'ralliement', pt: { x: 8, y: 9 } });
    applyCommand(s, { type: 'ralliement', pt: { x: 8, y: 9 } });
    expect(surDrapeau(s, 8.5, 8.6)).toBe(true);
    expect(surDrapeau(s, 14.5, 9.5)).toBe(false);
    expect(commandeToucher(s, { x: 8, y: 9 }, 8.5, 8.2)).toEqual({ type: 'ralliement', pt: null });
    expect(commandeToucher(s, { x: 20, y: 9 }, 20.5, 9.5)).toEqual({ type: 'ralliement', pt: { x: 20, y: 9 } });
    expect(ligneRalliement(s, 8.5, 9.5)).toBe('Lever le drapeau');
  });
  it('textes sans tiret et avec apostrophes courbes', () => {
    for (const t of [conseilRalliement(), messagePose(true), messagePose(false)]) { expect(t).not.toMatch(/[–—]/); expect(t).not.toContain("'"); }
  });
});
