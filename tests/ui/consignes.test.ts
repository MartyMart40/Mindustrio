/** Consignes des couveuses et matrices : modèle de la fiche et commande envoyée. */
import { describe, expect, it } from 'vitest';
import { CREATURES, ORGANS, POSTURES, POSTURE_ORDER } from '../../src/content/content';
import { applyCommand, createGame } from '../../src/sim/sim';
import type { Organ } from '../../src/sim/types';
import { CONSIGNE_BTN_MIN, commandeConsigne, consigneModel, recoitConsigne } from '../../src/ui/consignes';

const NO_DASH = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const organ = (type: string, extra: Partial<Organ> = {}): Organ =>
  ({ id: 7, type, x: 1, y: 1, hp: 10, maxHp: 10, building: 0, connected: true, ...extra } as unknown as Organ);

describe('consignes (fiche)', () => {
  it('seuls les organes qui font éclore reçoivent une consigne', () => {
    expect(recoitConsigne('couveuse')).toBe(true);
    expect(recoitConsigne('epine')).toBe(false);
    expect(consigneModel(organ('epine'))).toBeNull();
  });

  it('modèle par défaut : éclosion par défaut et posture Chasse actives', () => {
    const o = organ('couveuse');
    const m = consigneModel(o)!;
    expect(m.eclosion.length).toBeGreaterThan(1);
    expect(m.eclosion.find((e) => e.actif)!.id).toBe(ORGANS.couveuse.spawn);
    expect(m.postures.map((p) => p.id)).toEqual(POSTURE_ORDER);
    expect(m.postures.find((p) => p.actif)!.id).toBe('chasse');
    expect(m.resume).toBe('Éclot : Rampant. Posture : Chasse.');
    expect(m.desc).toBe(POSTURES.chasse.desc);
  });

  it('suit l’éclosion et la posture de l’organe', () => {
    const m = consigneModel(organ('couveuse', { hatch: 'cracheuse', posture: 'siege' }))!;
    expect(m.eclosion.find((e) => e.actif)!.id).toBe('cracheuse');
    expect(m.postures.find((p) => p.actif)!.name).toBe('Assaut');
    expect(m.resume).toBe('Éclot : Cracheuse. Posture : Assaut.');
    expect(m.eclosion.find((e) => e.id === 'cracheuse')!.cout).toMatch(/biomasse/);
  });

  it('la commande ne porte que ce qu’on change', () => {
    expect(commandeConsigne(7, 'veilleur')).toEqual({ type: 'consigne', id: 7, hatch: 'veilleur' });
    expect(commandeConsigne(7, undefined, 'garde')).toEqual({ type: 'consigne', id: 7, posture: 'garde' });
  });

  it('la commande est acceptée par la simulation, et le modèle suit', () => {
    const s = createGame(1);
    const o = organ('couveuse');
    s.organs.set(o.id, o);
    expect(applyCommand(s, commandeConsigne(o.id, 'veilleur', 'escorte')).ok).toBe(true);
    const m = consigneModel(s.organs.get(o.id)!)!;
    expect(m.resume).toBe('Éclot : Veilleur. Posture : Patrouille des lignes.');
    // revenir aux valeurs par défaut efface le champ
    applyCommand(s, commandeConsigne(o.id, 'rampant', 'chasse'));
    expect(s.organs.get(o.id)!.hatch).toBeUndefined();
    expect(s.organs.get(o.id)!.posture).toBeUndefined();
  });

  it('cible tactile de 44 px au moins, textes sans tiret long', () => {
    expect(CONSIGNE_BTN_MIN).toBeGreaterThanOrEqual(44);
    const m = consigneModel(organ('couveuse'))!;
    for (const t of [m.resume, m.desc, ...m.eclosion.flatMap((e) => [e.name, e.cout]), ...m.postures.map((p) => p.name)]) expect(t).not.toMatch(NO_DASH);
    for (const id of Object.keys(CREATURES)) expect(CREATURES[id as keyof typeof CREATURES].name.length).toBeGreaterThan(0);
  });
});
