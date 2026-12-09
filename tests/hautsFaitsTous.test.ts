// Revue de tous les hauts faits : pour chacun, un état minimal qui le débloque, un état juste en dessous du seuil qui ne le débloque pas,
// une fiche propre et une description liée aux constantes du contenu.
import { describe, expect, it } from 'vitest';

import {
  ARCHE, ESCADRILLE, biomeOf, HAUTS_FAITS_BASE as B, HAUTS_FAITS_NEUFS as N, KRAKEN, METEORES, NUEEMERE, RUCHE, TEMPETE,
} from '../src/content/content';
import { createGame } from '../src/sim/sim';
import type { Creature, CreatureId, GameState, Organ, OrganId, Segment } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import type { HautFait } from '../src/ui/hautsFaits';

const fait = (id: string): HautFait => HAUTS_FAITS.find((f) => f.id === id)!;
const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const MARAIS = [...Array(200).keys()].find((n) => n > 0 && biomeOf(n).id === 'toxique')!;
const neuf = (): GameState => createGame(1);

function organe(s: GameState, type: OrganId, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function creature(s: GameState, type: CreatureId, i: number): void {
  const c: Creature = { id: s.nextId++, type, x: 5 + i, y: 5, hp: 10, maxHp: 10, cooldown: 0, target: 0 };
  s.creatures.set(c.id, c);
}
function segments(s: GameState, n: number): void {
  s.segments.clear();
  for (let i = 0; i < n; i++) s.segments.set(i + 1000, { x: i, y: 0, parent: -1, hp: 1, maxHp: 1, flowed: 0, level: 1 } as Segment);
}
function organes(s: GameState, n: number): void {
  s.organs.clear();
  for (let i = 0; i < n; i++) organe(s, 'epine', 2 * i, 300);
}
function flotte(s: GameState, frelon: number, irisee: number, scarabee: number): void {
  for (let i = 0; i < frelon; i++) creature(s, 'frelon', i);
  for (let i = 0; i < irisee; i++) creature(s, 'irisee', i);
  for (let i = 0; i < scarabee; i++) creature(s, 'scarabee', i);
}
function drapeaux(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) organe(s, 'couveuse', 2 * i, 300).drapeau = { x: 2 * i, y: 302 };
}

/** Pour chaque haut fait : (état qui le débloque, état juste en dessous). Le reste de l'état est celui d'une partie neuve. */
const CAS: Record<string, { ok: (s: GameState) => void; sous: (s: GameState) => void }> = {
  'premier-arbre': { ok: (s) => { s.stats.absorbed.biomasse = 1; }, sous: () => {} },
  'premier-fer': { ok: (s) => { s.stats.absorbed.minerai_fer = 1; }, sous: () => {} },
  'premier-animal': { ok: (s) => { s.stats.animalsEaten = 1; }, sous: () => {} },
  'premiere-epine': { ok: (s) => { organe(s, 'epine', 3, 3); }, sous: (s) => { organe(s, 'glande', 3, 3); } },
  'stade-racine': { ok: (s) => { s.evo.stage = 2; }, sous: (s) => { s.evo.stage = 1; } },
  'mutation': { ok: (s) => { s.evo.levels.x = 1; }, sous: (s) => { s.evo.levels.x = 0; } },
  'biomasse-10000': { ok: (s) => { s.stats.absorbed.biomasse = B.biomasse; }, sous: (s) => { s.stats.absorbed.biomasse = B.biomasse - 1; } },
  'glandes-20': { ok: (s) => { for (let i = 0; i < B.glandes; i++) organe(s, 'glande', 2 * i, 300); }, sous: (s) => { for (let i = 0; i < B.glandes - 1; i++) organe(s, 'glande', 2 * i, 300); } },
  'animaux-50': { ok: (s) => { s.stats.animalsEaten = B.animaux; }, sous: (s) => { s.stats.animalsEaten = B.animaux - 1; } },
  'assaut-5': { ok: (s) => { s.waves.number = B.assautMoyen + 1; s.waves.phase = 'calme'; }, sous: (s) => { s.waves.number = B.assautMoyen + 1; s.waves.phase = 'assaut'; } },
  'assaut-10': { ok: (s) => { s.waves.number = B.assautGrand + 2; s.waves.phase = 'assaut'; }, sous: (s) => { s.waves.number = B.assautGrand + 1; s.waves.phase = 'assaut'; } },
  'boss-mecha': { ok: (s) => { s.bossSlain = ['mecha']; }, sous: (s) => { s.bossSlain = ['croiseur']; } },
  'boss-portique': { ok: (s) => { s.bossSlain = ['portique']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-excavatrice': { ok: (s) => { s.bossSlain = ['excavatrice']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-regie': { ok: (s) => { s.bossSlain = ['regie']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-pompe': { ok: (s) => { s.bossSlain = ['pompe']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-phare': { ok: (s) => { s.bossSlain = ['phare']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-moissonneuse': { ok: (s) => { s.bossSlain = ['moissonneuse']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-gyrodyne': { ok: (s) => { s.bossSlain = ['gyrodyne']; }, sous: (s) => { s.bossSlain = ['mecha', 'rouleau']; } },
  'boss-rouleau': { ok: (s) => { s.bossSlain = ['rouleau']; }, sous: (s) => { s.bossSlain = ['mecha', 'croiseur']; } },
  'boss-croiseur': { ok: (s) => { s.bossSlain = ['croiseur']; }, sous: (s) => { s.bossSlain = ['mecha']; } },
  'boss-zeppelin': { ok: (s) => { s.bossSlain = ['zeppelin']; }, sous: (s) => { s.bossSlain = ['mecha', 'croiseur']; } },
  'humains-500': { ok: (s) => { s.stats.humansKilled = B.humains; }, sous: (s) => { s.stats.humansKilled = B.humains - 1; } },
  'avant-poste': { ok: (s) => { s.stats.outpostsDestroyed = 1; }, sous: () => {} },
  'ganglion-vite': { ok: (s) => { s.evo.stage = 3; s.tick = B.ganglionMinutes * 60 * TPS - 1; }, sous: (s) => { s.evo.stage = 3; s.tick = B.ganglionMinutes * 60 * TPS; } },
  'stade-cortex': { ok: (s) => { s.evo.stage = 4; }, sous: (s) => { s.evo.stage = 3; } },
  'premier-bastion': { ok: (s) => { for (const p of s.outposts.values()) if (p.kind === 'bastion') { p.hp = 0; break; } }, sous: () => {} },
  'planete-conquise': { ok: (s) => { s.conquered = true; }, sous: () => {} },
  'segments-1000': { ok: (s) => segments(s, B.segments), sous: (s) => segments(s, B.segments - 1) },
  'organes-50': { ok: (s) => organes(s, B.organes), sous: (s) => organes(s, B.organes - 1) },
  'arbre-monde': { ok: (s) => { s.arbre = { acheves: 1 } as never; }, sous: (s) => { s.arbre = { acheves: 0 } as never; } },
  'pillard': { ok: (s) => { s.convoi = { next: -1, count: 1, pillages: 1 }; }, sous: (s) => { s.convoi = { next: -1, count: 1, pillages: 0 }; } },
  'chasseur-etoiles': { ok: (s) => { s.meteores!.relies = METEORES.hautFait; }, sous: (s) => { s.meteores!.relies = METEORES.hautFait - 1; } },
  'ciel-peuple': { ok: (s) => { s.rucheLoin = RUCHE.hautFait + 0.5; }, sous: (s) => { s.rucheLoin = RUCHE.hautFait; } },
  'arche-des-cieux': { ok: (s) => { s.archeLoin = ARCHE.hautFait + 0.5; }, sous: (s) => { s.archeLoin = ARCHE.hautFait; } },
  'dragon-des-cieux': { ok: (s) => { s.megasEclos = ['serpent']; }, sous: (s) => { s.megasEclos = ['kraken']; } },
  'seigneur-des-orages': { ok: (s) => { s.foudroyes = TEMPETE.hautFait; }, sous: (s) => { s.foudroyes = TEMPETE.hautFait - 1; } },
  'maitresse-des-essaims': { ok: (s) => { s.nueeLarguees = NUEEMERE.hautFait; }, sous: (s) => { s.nueeLarguees = NUEEMERE.hautFait - 1; } },
  'seigneur-des-abysses': { ok: (s) => { s.krakenNoyes = KRAKEN.hautFait; }, sous: (s) => { s.krakenNoyes = KRAKEN.hautFait - 1; } },
  'escadrille': {
    ok: (s) => flotte(s, ESCADRILLE.hautFait.frelon, ESCADRILLE.hautFait.irisee, ESCADRILLE.hautFait.scarabee),
    sous: (s) => flotte(s, ESCADRILLE.hautFait.frelon, ESCADRILLE.hautFait.irisee, ESCADRILLE.hautFait.scarabee - 1),
  },
  'sous-la-banniere': { ok: (s) => { s.ralliementChutes = 1; }, sous: () => {} },
  'un-drapeau-par-nid': { ok: (s) => drapeaux(s, N.couveuses), sous: (s) => { drapeaux(s, N.couveuses - 1); organe(s, 'couveuse', 50, 300); } },
  'seigneur-de-la-vase': { ok: (s) => { s.planet = MARAIS; s.conquered = true; }, sous: (s) => { s.planet = MARAIS; s.conquered = false; } },
  'respire-un-bon-coup': { ok: (s) => { s.gazTues = N.gaz; }, sous: (s) => { s.gazTues = N.gaz - 1; } },
  'infirmiere-des-nuees': { ok: (s) => { s.soinsCeleste = N.soins; }, sous: (s) => { s.soinsCeleste = N.soins - 1; } },
  'colere-du-ciel': { ok: (s) => { s.foudroyes = N.foudre; }, sous: (s) => { s.foudroyes = N.foudre - 1; } },
  'tir-au-pigeon': { ok: (s) => { s.lancesAbattus = N.lance; }, sous: (s) => { s.lancesAbattus = N.lance - 1; } },
  'zen-sous-les-balles': { ok: (s) => { s.ui = { assautsReplie: 1 }; }, sous: (s) => { s.ui = { assautsReplie: 0 }; } },
  'chasse-de-nuit': { ok: (s) => { s.noctuleTues = N.noctuleTues; }, sous: (s) => { s.noctuleTues = N.noctuleTues - 1; } },
  'ombre-mortelle': { ok: (s) => { s.noctuleOmbre = N.noctuleOmbre; }, sous: (s) => { s.noctuleOmbre = N.noctuleOmbre - 1; } },
  'aube-au-complet': { ok: (s) => { s.nuitsIntactes = 1; }, sous: (s) => { s.nuitsIntactes = 0; } },
  'grande-nichee': { ok: (s) => { s.noctuleEclos = N.noctuleEclos; }, sous: (s) => { s.noctuleEclos = N.noctuleEclos - 1; } },
  'derniere-lueur': { ok: (s) => { s.tireursEteints = N.tireursEteints; }, sous: (s) => { s.tireursEteints = N.tireursEteints - 1; } },
  'pluie-de-filaments': { ok: (s) => { s.vessieAbattus = N.vessieAbattus; }, sous: (s) => { s.vessieAbattus = N.vessieAbattus - 1; } },
  'piege-a-lumiere': { ok: (s) => { s.fanalTues = N.fanalTues; }, sous: (s) => { s.fanalTues = N.fanalTues - 1; } },
  'soleil-noir': { ok: (s) => { s.eclipseTues = N.eclipseTues; }, sous: (s) => { s.eclipseTues = N.eclipseTues - 1; } },
  'eclat-fatal': { ok: (s) => { s.cristalTues = N.cristalTues; }, sous: (s) => { s.cristalTues = N.cristalTues - 1; } },
  'fin-du-brouillage': { ok: (s) => { s.brouilleursAbattus = N.brouilleursAbattus; }, sous: (s) => { s.brouilleursAbattus = N.brouilleursAbattus - 1; } },
  'creatures-30': { ok: (s) => flotte(s, B.creatures, 0, 0), sous: (s) => flotte(s, B.creatures - 1, 0, 0) },
};

describe('hauts faits : déblocage et seuils', () => {
  it('chaque haut fait a son cas de test, et inversement', () => {
    expect(Object.keys(CAS).sort()).toEqual(HAUTS_FAITS.map((f) => f.id).sort());
  });
  it('une partie neuve ne débloque rien', () => {
    const s = neuf();
    for (const f of HAUTS_FAITS) expect(f.test(s), f.id).toBe(false);
  });
  for (const f of HAUTS_FAITS) {
    it(f.id + ' : se débloque au seuil, pas juste en dessous', () => {
      const a = neuf(); CAS[f.id].ok(a);
      expect(f.test(a), 'au seuil').toBe(true);
      const b = neuf(); CAS[f.id].sous(b);
      expect(f.test(b), 'sous le seuil').toBe(false);
      const m: Record<string, string> = {};
      expect(verifier(a, m, '2026-01-01').map((x) => x.id)).toContain(f.id);
      expect(verifier(a, m, '2026-01-02')).toEqual([]);
      expect(m[f.id]).toBe('2026-01-01');
    });
    it(f.id + ' : fiche propre, progression cohérente', () => {
      expect(f.nom.length).toBeGreaterThan(3);
      expect(TIRET.test(f.nom + f.description)).toBe(false);
      expect(/'/.test(f.nom + f.description)).toBe(false);
      expect(/\bcases?\b/i.test(f.description)).toBe(false);
      if (f.progres) {
        const b = neuf(); CAS[f.id].sous(b);
        const p = f.progres(b);
        expect(p.val).toBeLessThan(p.max);
        const a = neuf(); CAS[f.id].ok(a);
        expect(f.progres(a).val).toBe(f.progres(a).max);
      }
    });
  }
  it('le haut fait du marais ne se débloque que sur une planète Marais toxique', () => {
    const s = neuf(); s.planet = 1; s.conquered = true;
    expect(fait('seigneur-de-la-vase').test(s)).toBe(false);
  });
});

describe('hauts faits : descriptions liées aux seuils', () => {
  const d = (id: string): string => fait(id).description;
  it('les nombres du contenu apparaissent dans les textes', () => {
    expect(d('chasseur-etoiles')).toContain(String(METEORES.hautFait));
    expect(d('ciel-peuple')).toContain(String(RUCHE.hautFait));
    expect(d('arche-des-cieux')).toContain(String(ARCHE.hautFait));
    expect(d('seigneur-des-orages')).toContain(String(TEMPETE.hautFait));
    expect(d('maitresse-des-essaims')).toContain(String(NUEEMERE.hautFait));
    expect(d('seigneur-des-abysses')).toContain(String(KRAKEN.hautFait));
    expect(d('sous-la-banniere')).toContain(String(N.ralliementDistance));
    expect(d('un-drapeau-par-nid')).toContain(String(N.couveuses));
    expect(d('respire-un-bon-coup')).toContain(String(N.gaz));
    expect(d('infirmiere-des-nuees')).toContain(String(N.soins));
    expect(d('colere-du-ciel')).toContain(String(N.foudre));
    expect(d('tir-au-pigeon')).toContain(String(N.lance));
    expect(d('chasse-de-nuit')).toContain(String(N.noctuleTues));
    expect(d('ombre-mortelle')).toContain(String(N.noctuleOmbre));
    expect(d('aube-au-complet')).toContain(String(N.nuitNoctules));
    expect(d('grande-nichee')).toContain(String(N.noctuleEclos));
    expect(d('derniere-lueur')).toContain(String(N.tireursEteints));
    expect(d('pluie-de-filaments')).toContain(String(N.vessieAbattus));
    expect(d('piege-a-lumiere')).toContain(String(N.fanalTues));
    expect(d('soleil-noir')).toContain(String(N.eclipseTues));
    expect(d('eclat-fatal')).toContain(String(N.cristalTues));
    expect(d('fin-du-brouillage')).toContain(String(N.brouilleursAbattus));
    expect(d('glandes-20')).toContain(String(B.glandes));
    expect(d('animaux-50')).toContain(String(B.animaux));
    expect(d('assaut-5')).toContain(String(B.assautMoyen));
    expect(d('assaut-10')).toContain(String(B.assautGrand));
    expect(d('humains-500')).toContain(String(B.humains));
    expect(d('ganglion-vite')).toContain(String(B.ganglionMinutes));
    expect(d('segments-1000')).toContain(String(B.segments));
    expect(d('organes-50')).toContain(String(B.organes));
    expect(d('creatures-30')).toContain(String(B.creatures));
    const h = ESCADRILLE.hautFait;
    expect(d('escadrille')).toContain(h.frelon + ' frelons');
    expect(d('escadrille')).toContain(h.irisee + ' libellules');
    expect(d('escadrille')).toContain(h.scarabee + ' scarabées');
  });
});
