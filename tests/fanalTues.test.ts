// Fanal : compteur déterministe des humains tombés près d'un fanal allumé, haut fait « Piège à lumière », ligne du récapitulatif de planète
// et mention. Le compteur ne change rien au déroulement ; il survit à la sauvegarde.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/world', async () => await import('./_fauxMonde'));

import { FANAL, HAUTS_FAITS_NEUFS as NEUFS } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import type { GameState, Human, Organ } from '../src/sim/types';
import { tkey } from '../src/sim/types';
import { HAUTS_FAITS, iconeHautFait } from '../src/ui/hautsFaits';
import { chiffresExtras, choisirMention } from '../src/ui/recapPlanete';
import { makeState, resetWorld } from './_fauxMonde';

const NUIT = 7200;
const JOUR = 0;
const TIRET = new RegExp('[' + String.fromCharCode(0x2014) + String.fromCharCode(0x2013) + ']');
const fait = HAUTS_FAITS.find((f) => f.id === 'piege-a-lumiere')!;

function etat(tick: number): GameState {
  const s = makeState(100000);
  s.tick = tick;
  s.evo.stage = 3;
  for (let x = -6; x <= 60; x++) for (let y = -14; y <= 14; y++) s.tapis.add(tkey(x, y));
  return s;
}
const run = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) { s.tick++; tickCombat(s); } };
function fanal(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'fanal', x, y, hp: 1e6, maxHp: 1e6, connected: true, cooldown: 1e9, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function humain(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'soldat', x, y);
  h.hp = h.maxHp = 1e6; h.ttl = 1e9;
  return h;
}
/** Tue l'humain d'un coup net, puis laisse passer un tic. */
function tue(s: GameState, h: Human): void { h.hp = 0; run(s, 1); }

beforeEach(() => resetWorld());

describe('compteur des humains tombés près d\'un fanal allumé', () => {
  it('absent au départ ; compte un humain tombé à portée d\'un fanal allumé la nuit', () => {
    const s = etat(NUIT);
    expect(s.fanalTues).toBeUndefined();
    fanal(s, 10, 0);
    const h = humain(s, 12, 2);
    run(s, 2);
    tue(s, h);
    expect(s.fanalTues).toBe(1);
    expect(s.stats.humansKilled).toBe(1);
  });
  it('rien le jour (fanal inerte), rien hors de portée, rien sans fanal', () => {
    const jour = etat(JOUR);
    fanal(jour, 10, 0);
    const hj = humain(jour, 12, 2);
    run(jour, 2); tue(jour, hj);
    expect(jour.fanalTues).toBeUndefined();

    const loin = etat(NUIT);
    fanal(loin, 10, 0);
    const hl = humain(loin, 10 + FANAL.rayon + 6, 0);
    run(loin, 2); hl.x = 10 + FANAL.rayon + 6; hl.y = 0; tue(loin, hl);
    expect(loin.fanalTues).toBeUndefined();

    const sans = etat(NUIT);
    const hs = humain(sans, 12, 2);
    run(sans, 2); tue(sans, hs);
    expect(sans.fanalTues).toBeUndefined();
    expect(sans.stats.humansKilled).toBe(1);
  });
  it('un fanal éteint (en recharge) ne compte pas', () => {
    const s = etat(NUIT);
    const f = fanal(s, 10, 0);
    f.fanal = { pv: f.hp, depuis: s.tick, calme: s.tick + 1e6, on: false };
    const h = humain(s, 12, 2);
    run(s, 2); tue(s, h);
    expect(s.fanalTues).toBeUndefined();
  });
  it('déterministe : deux parties identiques donnent le même compteur', () => {
    const jouer = (): number | undefined => {
      const s = etat(NUIT);
      fanal(s, 10, 0);
      const hs = [humain(s, 12, 2), humain(s, 9, -3), humain(s, 11, 4)];
      run(s, 2);
      for (const h of hs) h.hp = 0;
      run(s, 1);
      return s.fanalTues;
    };
    expect(jouer()).toBe(3);
    expect(jouer()).toBe(3);
  });
  it('survit à la sauvegarde ; un compteur abîmé est oublié', () => {
    const s = makeState(1000);
    s.fanalTues = 7;
    expect(deserialize(serialize(s)).fanalTues).toBe(7);
    expect(deserialize(serialize(makeState(1000))).fanalTues).toBeUndefined();
    expect(deserialize(serialize(s).replace('"fanalTues":7', '"fanalTues":-1')).fanalTues).toBeUndefined();
  });
});

describe('haut fait « Piège à lumière »', () => {
  it('fiche propre, icône à lui, progression, seuil', () => {
    expect(fait).toBeDefined();
    expect(NEUFS.fanalTues).toBeGreaterThan(0);
    expect(TIRET.test(fait.nom + fait.description)).toBe(false);
    expect(/'/.test(fait.nom + fait.description)).toBe(false);
    expect(/\bcases?\b/.test(fait.description)).toBe(false);
    expect(iconeHautFait(fait.id)).not.toBe('✦');
    const s = makeState(1000);
    expect(fait.test(s)).toBe(false);
    s.fanalTues = 12;
    expect(fait.progres!(s)).toEqual({ val: 12, max: NEUFS.fanalTues });
    expect(fait.test(s)).toBe(false);
    s.fanalTues = NEUFS.fanalTues;
    expect(fait.test(s)).toBe(true);
  });
});

describe('récapitulatif de planète', () => {
  it('ligne seulement si le compteur n\'est pas nul', () => {
    expect(chiffresExtras({ fanalTues: 0 })).toEqual([]);
    expect(chiffresExtras({ fanalTues: 1234 })).toEqual([{ k: 'Tués près d’un fanal allumé', v: '1 234' }]);
  });
  it('mention « Gardien du phare » pour une grosse récolte, sans tiret long', () => {
    expect(choisirMention({ fanalTues: 24 }).titre).not.toBe('Gardien du phare');
    const m = choisirMention({ fanalTues: 25 });
    expect(m.titre).toBe('Gardien du phare');
    expect(TIRET.test(m.titre + m.texte)).toBe(false);
  });
});
