/** Droit à l'erreur dans l'interface : textes, barre de retrait, message d'événement, aiguillage hors budget. */
import { describe, expect, it } from 'vitest';
import { ORGANS } from '../../src/content/content';
import {
  PART_RENDUE_PCT, boutonAnnuler, compteARebours, ligneFiche, messageAnnule, renduCourt, retraitFrais, retraitPart, retraitPousse, secondesEntieres,
} from '../../src/ui/annulation';
import { GROUPE_ANNULE, GROUP_LEVEL, Router, TOAST_TEXT_MAX, levelOf } from '../../src/ui/messages';
import { removalText } from '../../src/ui/pose';
import type { Retrait } from '../../src/ui/pose';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('textes du droit à l’erreur', () => {
  it('le bouton dit le montant rendu', () => {
    expect(boutonAnnuler({ biomasse: 18 })).toBe('Annuler la pousse (rend 18)');
    expect(boutonAnnuler({ biomasse: 17.6 })).toBe('Annuler la pousse (rend 18)');
    expect(renduCourt({ biomasse: 10, fer: 5 })).toBe('10 biomasse et 5 fer');
  });
  it('compte à rebours : secondes entières, jamais 0 tant que c’est annulable', () => {
    expect(secondesEntieres(14.2)).toBe(15);
    expect(secondesEntieres(0.01)).toBe(1);
    expect(compteARebours(20)).toBe('20 s');
  });
  it('retrait : organe frais, part habituelle, pousse jeune', () => {
    expect(retraitFrais('Épine', 14)).toBe('Retirer : Épine, rend 100 % (reste 14 s)');
    expect(retraitPart('Épine')).toBe('Retirer : Épine, rend ' + PART_RENDUE_PCT + ' %');
    expect(PART_RENDUE_PCT).toBe(50);
    expect(retraitPousse({ biomasse: 18 }, 9.5)).toBe('Annuler la pousse : rend 18 (reste 10 s)');
  });
  it('la barre de retrait suit le Retrait', () => {
    const base: Retrait = { kind: 'organe', name: 'Épine', segments: 0, organs: 0 };
    expect(removalText(base).text).toBe('Retirer : Épine');
    expect(removalText({ ...base, annul: { genre: 'frais', secondes: 12, rendu: {} } }).text).toBe('Retirer : Épine, rend 100 % (reste 12 s)');
    expect(removalText({ ...base, annul: { genre: 'part', secondes: 0, rendu: {} } }).text).toBe('Retirer : Épine, rend 50 %');
    const seg: Retrait = { kind: 'segments', name: '', segments: 4, organs: 0, annul: { genre: 'pousse', secondes: 7, rendu: { biomasse: 18 } } };
    const b = removalText(seg);
    expect(b).toMatchObject({ action: 'Annuler la pousse', ok: true, cancel: 'Garder' });
    expect(b.text).toBe('Annuler la pousse : rend 18 (reste 7 s)');
    expect(removalText({ ...seg, annul: undefined }).text).toBe('Retirer 4 segments');
  });
  it('ligne de la fiche', () => { expect(ligneFiche(13.4)).toBe('Annulable encore 14 s'); });
  it('message de l’événement annule', () => {
    expect(messageAnnule({ kind: 'pousse', rendu: { biomasse: 18 } })).toBe('Pousse annulée : +18 biomasse');
    expect(messageAnnule({ kind: 'organe', rendu: { biomasse: 25, fer: 5 } })).toBe('Organe retiré : +25 biomasse, +5 fer');
    expect(messageAnnule({ kind: 'segments', rendu: { biomasse: 6 } })).toBe('Pousse récente retirée : +6 biomasse');
  });
  it('tous les textes tiennent en 60 caractères et sans tiret long, pour chaque organe', () => {
    const textes = [boutonAnnuler({ biomasse: 99 }), retraitPousse({ biomasse: 99 }, 20), ligneFiche(20), messageAnnule({ kind: 'pousse', rendu: { biomasse: 99 } })];
    for (const def of Object.values(ORGANS)) {
      textes.push(retraitFrais(def.name, 20), retraitPart(def.name), messageAnnule({ kind: 'organe', rendu: def.cost }));
    }
    for (const t of textes) {
      expect(t).not.toMatch(TIRET);
      expect(t.length).toBeLessThanOrEqual(TOAST_TEXT_MAX + 20);
    }
    for (const def of Object.values(ORGANS)) expect(messageAnnule({ kind: 'organe', rendu: def.cost }).length).toBeLessThanOrEqual(TOAST_TEXT_MAX);
  });
});

describe('aiguillage du message annule', () => {
  const ctx = (o: object = {}): { phone: boolean; banner: boolean; visible: number; live: () => boolean; mode: string } =>
    ({ phone: true, banner: false, visible: 1, live: () => false, mode: 'essentiels', ...o });
  it('niveau info, au journal et en notification', () => {
    expect(GROUP_LEVEL[GROUPE_ANNULE]).toBe('info');
    expect(levelOf(GROUPE_ANNULE, 'info')).toBe('info');
  });
  it('affiché même quand le budget et l’écart minimal sont épuisés', () => {
    const r = new Router();
    for (let i = 0; i < 4; i++) r.decide('info', 'g' + i, 1000 + i * 3000, ctx({ visible: 0 }));
    expect(r.decide('info', 'g9', 14000, ctx({ visible: 0 })).to).toBe('journal');
    expect(r.decide('info', GROUPE_ANNULE, 14001, ctx()).to).toBe('toast');
  });
  it('ne compte pas dans le budget des autres infos', () => {
    const r = new Router();
    for (let i = 0; i < 6; i++) r.decide('info', GROUPE_ANNULE + i, 1000, ctx({ visible: 0, live: () => false }));
    for (let i = 0; i < 6; i++) r.decide('info', GROUPE_ANNULE, 2000 + i, ctx({ visible: 0 }));
    expect(r.decide('info', 'autre', 5000, ctx({ visible: 0 })).to).toBe('toast');
  });
  it('les groupes par genre ont le niveau info et passent hors budget', () => {
    for (const k of ['pousse', 'organe', 'segments']) expect(levelOf(GROUPE_ANNULE + ':' + k, 'info')).toBe('info');
    const r = new Router();
    for (let i = 0; i < 4; i++) r.decide('info', 'g' + i, 1000 + i * 3000, ctx({ visible: 0 }));
    expect(r.decide('info', GROUPE_ANNULE + ':organe', 14001, ctx()).to).toBe('toast');
  });
  it('un second Annuler regroupe sur place, pendant une bannière il va au journal', () => {
    const r = new Router();
    expect(r.decide('info', GROUPE_ANNULE, 1000, ctx()).to).toBe('toast');
    const m = r.decide('info', GROUPE_ANNULE, 3000, ctx({ live: () => true }));
    expect(m).toMatchObject({ to: 'toast', merge: true, n: 2 });
    expect(new Router().decide('info', GROUPE_ANNULE, 1000, ctx({ banner: true })).to).toBe('journal');
  });
});

import { RETRAIT_ANNULE_S, boutonAnnulerRetrait, retraitDirect } from '../../src/ui/annulation';
describe('retrait direct', () => {
  it('seul un organe seul part tout de suite', () => {
    expect(retraitDirect({ kind: 'organe', segments: 0 })).toBe(true);
    expect(retraitDirect({ kind: 'segments', segments: 3 })).toBe(false);
    expect(retraitDirect({ kind: 'organe', segments: 0, annul: { genre: 'pousse' } })).toBe(false);
    expect(RETRAIT_ANNULE_S).toBe(5);
    expect(boutonAnnulerRetrait('Épine')).toBe('Annuler le retrait : Épine');
  });
});
