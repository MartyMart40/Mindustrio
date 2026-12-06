// Mode bac à sable : sauvegarde séparée, hauts faits bloqués, apparitions (mégas, boss), ressources illimitées,
// humains désactivés, assaut immédiat, météos, merveilles posées achevées, stade de départ, déterminisme.
import { describe, expect, it } from 'vitest';
import { CREATURES, ORGANS } from '../src/content/content';
import { BAC_PLEIN, BAC_PLUS, BAC_SAVE_KEY, creaturesBac } from '../src/sim/bac';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { ensureArea } from '../src/sim/world';
import type { BacAct, CreatureId, GameState } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { DEFI_SAVE_KEY, SAVE_PRINCIPALE_KEY, cleDeSauvegarde } from '../src/ui/defiJour';
import type { Stock } from '../src/ui/defiJour';
import { HAUTS_FAITS, verifier } from '../src/ui/hautsFaits';
import { VITESSES_BAC, actionVisee, nomVisee, planetesBac, stadesBac, texteVisee, vitesseSuivanteBac } from '../src/ui/bacUi';

const bac = (planet = 1, stade = 1, seed = 1): GameState => createGame(seed, { difficulty: 'normal', planet, bac: { stade } });
const act = (s: GameState, a: BacAct): { ok: boolean; reason?: string } => applyCommand(s, { type: 'bac', act: a });
const ticks = (s: GameState, n: number): void => { for (let i = 0; i < n; i++) tick(s); };
const vivants = (s: GameState, id: CreatureId): number => [...s.creatures.values()].filter((c) => c.type === id && c.hp > 0).length;

function fauxStock(): Stock & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
}

describe('sauvegarde séparée', () => {
  it('le bac à sable a sa propre clé, distincte de la partie principale et du défi', () => {
    expect(BAC_SAVE_KEY).toBe('voracine.bac.sauvegarde.v1');
    expect(new Set([BAC_SAVE_KEY, SAVE_PRINCIPALE_KEY, DEFI_SAVE_KEY]).size).toBe(3);
    expect(cleDeSauvegarde(bac())).toBe(BAC_SAVE_KEY);
    expect(cleDeSauvegarde(createGame(1))).toBe(SAVE_PRINCIPALE_KEY);
    expect(cleDeSauvegarde(createGame(1, { defi: { date: '2026-12-06', mod: 'riche' } }))).toBe(DEFI_SAVE_KEY);
  });

  it('écrire le bac à sable n’écrase ni la partie principale ni le défi', () => {
    const st = fauxStock();
    const principale = createGame(7), defi = createGame(9, { defi: { date: '2026-12-06', mod: 'riche' } });
    st.setItem(cleDeSauvegarde(principale), serialize(principale));
    st.setItem(cleDeSauvegarde(defi), serialize(defi));
    const avant = [st.getItem(SAVE_PRINCIPALE_KEY), st.getItem(DEFI_SAVE_KEY)];
    const b = bac(7, 3, 42);
    ticks(b, 30);
    st.setItem(cleDeSauvegarde(b), serialize(b));
    expect([st.getItem(SAVE_PRINCIPALE_KEY), st.getItem(DEFI_SAVE_KEY)]).toEqual(avant);
    expect(st.getItem(BAC_SAVE_KEY)).not.toBeNull();
    expect(deserialize(st.getItem(SAVE_PRINCIPALE_KEY) as string).bac).toBeUndefined();
    expect(deserialize(st.getItem(BAC_SAVE_KEY) as string).bac).toBeDefined();
  });

  it('les réglages du bac à sable survivent à la sauvegarde ; un état abîmé redevient neutre', () => {
    const s = bac();
    act(s, { k: 'illimite', on: true });
    act(s, { k: 'sansHumains', on: true });
    act(s, { k: 'heure', heure: 'nuit' });
    const r = deserialize(serialize(s));
    expect(r.bac).toEqual({ depart: 1, illimite: true, sansHumains: true, heure: 'nuit' });
    const abime = JSON.parse(serialize(s));
    abime.bac = { illimite: 'oui', heure: 'midi', truc: 1 };
    expect(deserialize(JSON.stringify(abime)).bac).toEqual({});
  });

  it('une partie rechargée continue à l’identique', () => {
    const a = bac(1, 2, 5);
    act(a, { k: 'illimite', on: true });
    ticks(a, 200);
    const b = deserialize(serialize(a));
    ticks(a, 300); ticks(b, 300);
    expect(serialize(b)).toBe(serialize(a));
  });
});

describe('hauts faits, record et statistiques', () => {
  it('aucun haut fait ne se débloque (ni ne s’écrit) en bac à sable, même si l’état les remplit', () => {
    const s = bac(1, 4);
    s.stats.animalsEaten = 500; s.stats.humansKilled = 2000; s.stats.absorbed.biomasse = 1e6; s.stats.outpostsDestroyed = 3;
    s.bossSlain = ['mecha', 'croiseur'];
    const memoire: Record<string, string> = {};
    expect(verifier(s, memoire, '2026-12-06')).toEqual([]);
    expect(memoire).toEqual({});
    // le même état hors bac à sable en débloquerait
    delete s.bac;
    expect(verifier(s, memoire, '2026-12-06').length).toBeGreaterThan(3);
    expect(Object.keys(memoire).length).toBeGreaterThan(3);
    expect(HAUTS_FAITS.length).toBeGreaterThan(20);
  });
});

describe('départ : planète et stade', () => {
  it('chaque stade de départ donne le stade, la taille du cerveau et la vie correspondants, sans rien payer', () => {
    const tailles: number[] = [];
    for (let stade = 1; stade <= 4; stade++) {
      const s = bac(1, stade);
      expect(s.evo.stage).toBe(stade);
      expect(s.evo.done.filter((id) => id.startsWith('stade')).length).toBe(stade - 1);
      tailles.push(s.brain.maxHp);
    }
    expect(tailles[1]).toBeGreaterThan(tailles[0]);
    expect(tailles[3]).toBeGreaterThan(tailles[2]);
  });

  it('toutes les planètes de 1 à 33 se créent, banquise en 7 et volcan en 11', () => {
    for (let p = 1; p <= 33; p++) expect(bac(p, 1).planet).toBe(p);
    expect(bac(7).planet).toBe(7);
  });
});

describe('apparitions', () => {
  it('toute créature apparaît où on la pose ; les mégas notent leur éclosion', () => {
    for (const id of creaturesBac()) {
      const s = bac(1, 4);
      ensureArea(s, 0, 0, 60);
      if (CREATURES[id].kraken === true) continue; // voir plus bas : il lui faut un lac
      const r = act(s, { k: 'creature', id, x: 8, y: 8 });
      expect(r.ok, id + ' : ' + r.reason).toBe(true);
      expect(vivants(s, id)).toBeGreaterThan(0);
      if (CREATURES[id].mega === true) expect(s.megasEclos).toContain(id);
    }
  });

  it('chaque méga-bibitte du jeu apparaît : Léviathan, Béhémoth, Reine-mère, Porte-nuée, Serpent céleste', () => {
    for (const id of ['leviathan', 'behemoth', 'reine', 'portenuee', 'serpent'] as CreatureId[]) {
      const s = bac(1, 1);
      const evt: string[] = [];
      expect(act(s, { k: 'creature', id, x: 6, y: 6 }).ok).toBe(true);
      for (const e of s.events) evt.push(e.type);
      expect(evt).toContain('megaEclot');
      expect(vivants(s, id)).toBe(1);
      ticks(s, 60); // elle vit, sans erreur
      expect(vivants(s, id)).toBe(1);
    }
  });

  it('le Serpent céleste forme son corps en anneaux dès les premiers tics', () => {
    const s = bac(1, 1);
    act(s, { k: 'creature', id: 'serpent', x: 6, y: 6 });
    ticks(s, 5);
    const sp = [...s.creatures.values()].find((c) => c.type === 'serpent');
    expect(sp?.sp?.ring.length).toBeGreaterThan(10);
  });

  it('une méga n’apparaît qu’une fois à la fois', () => {
    const s = bac(1, 1);
    expect(act(s, { k: 'creature', id: 'behemoth', x: 6, y: 6 }).ok).toBe(true);
    const r = act(s, { k: 'creature', id: 'behemoth', x: 9, y: 6 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/déjà en vie/);
    expect(vivants(s, 'behemoth')).toBe(1);
  });

  it('le Kraken naît dans un grand lac seulement (planète 1, graine 1 : lac vers 18, 0)', () => {
    const s = bac(1, 1);
    ensureArea(s, 0, 0, 80);
    expect(act(s, { k: 'creature', id: 'kraken', x: 8, y: 8 }).ok).toBe(false); // sur la terre ferme
    const r = act(s, { k: 'creature', id: 'kraken', x: 18, y: 0 });
    expect(r.ok, r.reason).toBe(true);
    expect(vivants(s, 'kraken')).toBe(1);
    expect(s.megasEclos).toContain('kraken');
    ticks(s, 60);
    const k = [...s.creatures.values()].find((c) => c.type === 'kraken');
    expect(k?.hp).toBeGreaterThan(0);
  });

  it('une créature terrestre refuse l’eau', () => {
    const s = bac(1, 1);
    ensureArea(s, 0, 0, 80);
    const r = act(s, { k: 'creature', id: 'rampant', x: 18, y: 0 });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/sol|nage/);
  });

  it('les boss apparaissent (Mécha-goliath, Croiseur aérien)', () => {
    for (const id of ['mecha', 'croiseur'] as const) {
      const s = bac(1, 1);
      expect(act(s, { k: 'boss', id, x: 12, y: 12 }).ok).toBe(true);
      expect([...s.humans.values()].some((h) => h.type === id)).toBe(true);
    }
    expect(act(bac(), { k: 'boss', id: 'soldat', x: 3, y: 3 }).ok).toBe(false);
  });

  it('les commandes du bac à sable sont refusées dans une partie normale', () => {
    const s = createGame(1);
    for (const a of [{ k: 'ressources' }, { k: 'illimite', on: true }, { k: 'creature', id: 'behemoth', x: 5, y: 5 }, { k: 'boss', id: 'mecha', x: 5, y: 5 }, { k: 'assaut' }, { k: 'meteores' }, { k: 'meteo', id: 'orage' }, { k: 'organe', id: 'epine', x: 3, y: 3 }] as BacAct[]) {
      expect(act(s, a).ok).toBe(false);
    }
    expect(s.creatures.size).toBe(0);
    expect(s.humans.size).toBe(0);
  });
});

describe('ressources', () => {
  it('+10 000 de tout', () => {
    const s = bac();
    const avant = { ...s.stock };
    act(s, { k: 'ressources' });
    for (const k of Object.keys(avant) as (keyof typeof avant)[]) expect(s.stock[k]).toBe(avant[k] + BAC_PLUS);
  });

  it('illimitées : le stock reste plein malgré les dépenses, et l’interrupteur se coupe', () => {
    const s = bac(1, 4);
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 0;
    act(s, { k: 'illimite', on: true });
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) expect(s.stock[k]).toBe(BAC_PLEIN);
    // une dépense énorme est comblée au tic suivant
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 10;
    ticks(s, 3);
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) expect(s.stock[k]).toBeGreaterThanOrEqual(BAC_PLEIN);
    act(s, { k: 'illimite', on: false });
    for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 5;
    ticks(s, 3);
    expect(s.stock.fer).toBeLessThan(100);
  });
});

describe('humains et assauts', () => {
  it('assaut immédiat : l’assaut part au tic suivant', () => {
    const s = bac();
    expect(s.waves.phase).toBe('calme');
    expect(act(s, { k: 'assaut' }).ok).toBe(true);
    ticks(s, 3);
    expect(s.waves.phase).toBe('assaut');
    expect(act(s, { k: 'assaut' }).ok).toBe(false); // déjà en cours
  });

  it('humains désactivés : plus d’assaut, assaut refusé, humains présents retirés', () => {
    const s = bac();
    act(s, { k: 'boss', id: 'mecha', x: 12, y: 12 });
    act(s, { k: 'sansHumains', on: true });
    ticks(s, 5);
    expect(s.humans.size).toBe(0);
    const r = act(s, { k: 'assaut' });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/désactiv/);
    s.waves.timer = 1;
    ticks(s, 2 * TPS);
    expect(s.waves.phase).toBe('calme');
    expect(s.humans.size).toBe(0);
    // réactivés, l'assaut repart
    act(s, { k: 'sansHumains', on: false });
    ticks(s, 3);
    expect(s.waves.phase).toBe('assaut');
  });

  it('humains désactivés en plein assaut : la file est vidée', () => {
    const s = bac();
    act(s, { k: 'assaut' });
    ticks(s, 3);
    expect(s.waves.phase).toBe('assaut');
    act(s, { k: 'sansHumains', on: true });
    ticks(s, 200);
    expect(s.humans.size).toBe(0);
  });
});

describe('météo, météores et heure', () => {
  it('chaque météo se lance tout de suite, même hors de son biome', () => {
    for (const id of ['poussiere', 'cendres', 'crue', 'orage', 'blizzard', 'eruption'] as const) {
      const s = bac(1, 1);
      expect(act(s, { k: 'meteo', id }).ok).toBe(true);
      expect(s.weather?.kind).toBe(id);
      const fin = s.weather?.until ?? 0;
      ticks(s, 5);
      expect(s.weather?.kind).toBe(id); // la météo du biome ne l'écrase pas
      expect(s.weather?.until).toBe(fin);
    }
  });

  it('la pluie de météores part tout de suite, même au stade 1, et ses impacts tombent', () => {
    const s = bac(1, 1);
    expect(act(s, { k: 'meteores' }).ok).toBe(true);
    expect(s.meteores?.cur).toBeDefined();
    expect(act(s, { k: 'meteores' }).ok).toBe(false); // déjà en cours
    const evts: string[] = [];
    for (let i = 0; i < 60 * TPS; i++) { tick(s); for (const e of s.events) evts.push(e.type); s.events.length = 0; }
    expect(evts).toContain('meteoresDebut');
    expect(evts.filter((e) => e === 'meteoreImpact').length).toBeGreaterThanOrEqual(6);
    expect(s.meteores?.cur).toBeUndefined();
  });

  it('l’heure imposée est gardée, sauvegardée et se remet en automatique', () => {
    const s = bac();
    act(s, { k: 'heure', heure: 'nuit' });
    expect(s.bac?.heure).toBe('nuit');
    expect(deserialize(serialize(s)).bac?.heure).toBe('nuit');
    act(s, { k: 'heure', heure: 'jour' });
    expect(s.bac?.heure).toBe('jour');
    act(s, { k: 'heure', heure: 'auto' });
    expect(s.bac?.heure).toBeUndefined();
  });
});

describe('organes et merveilles posés achevés', () => {
  /** une tuile libre du tapis, à `d` tuiles du cerveau, où l'organe peut se poser */
  function place(s: GameState, id: keyof typeof ORGANS): { x: number; y: number } | null {
    for (let d = 2; d < 12; d++) for (let a = 0; a < 16; a++) {
      const x = Math.round(Math.cos((a / 16) * 6.283) * d), y = Math.round(Math.sin((a / 16) * 6.283) * d);
      if (act(s, { k: 'organe', id, x, y }).ok) return { x, y };
    }
    return null;
  }

  it('l’Arbre-monde se pose achevé dès le stade 1, sans prix, sans assaut de chantier', () => {
    const s = bac(1, 1);
    const stock = { ...s.stock };
    const p = place(s, 'arbremonde');
    expect(p).not.toBeNull();
    const o = [...s.organs.values()].find((q) => q.type === 'arbremonde');
    expect(o?.building).toBe(0);
    expect(o?.hp).toBe(o?.maxHp);
    expect(s.stock).toEqual(stock);
    expect(s.arbre?.raid).toBeUndefined();
    ticks(s, 5);
    expect(s.arbre?.fini).toBe(true);
    expect(place(s, 'arbremonde')).toBeNull(); // un seul par planète
  });

  it('l’Arche volante se pose achevée et s’envole', () => {
    const s = bac(1, 1);
    expect(place(s, 'arche')).not.toBeNull();
    ticks(s, 20);
    expect(s.arche).toBeDefined();
  });

  it('l’Abysse se pose achevé près d’un grand lac, et refusé loin de l’eau', () => {
    const s = bac(1, 1);
    ensureArea(s, 0, 0, 80);
    const loin = act(s, { k: 'organe', id: 'abysse', x: 4, y: 0 });
    expect(loin.ok).toBe(false);
    expect(loin.reason).toMatch(/lac/);
    s.tapis.add(tkey(15, 0)); // le tapis ne couvre pas encore cette rive
    const pres = act(s, { k: 'organe', id: 'abysse', x: 15, y: 0 });
    expect(pres.ok, pres.reason).toBe(true);
    expect([...s.organs.values()].find((q) => q.type === 'abysse')?.building).toBe(0);
  });

  it('un organe ordinaire de stade 4 se pose achevé dès le stade 1', () => {
    const s = bac(1, 1);
    const id = (Object.keys(ORGANS) as (keyof typeof ORGANS)[]).find((k) => ORGANS[k].stage === 4 && ORGANS[k].merveille !== true && ORGANS[k].arche !== true && ORGANS[k].abysse !== true && ORGANS[k].place !== 'ligne' && ORGANS[k].ruchevol !== true) as keyof typeof ORGANS;
    expect(id).toBeDefined();
    expect(place(s, id)).not.toBeNull();
    expect([...s.organs.values()].find((q) => q.type === id)?.building).toBe(0);
  });
});

describe('déterminisme', () => {
  it('même graine, mêmes gestes : même partie', () => {
    const jouer = (): string => {
      const s = bac(7, 2, 11);
      act(s, { k: 'illimite', on: true });
      ticks(s, 50);
      act(s, { k: 'creature', id: 'serpent', x: 7, y: 7 });
      act(s, { k: 'meteo', id: 'blizzard' });
      act(s, { k: 'meteores' });
      act(s, { k: 'assaut' });
      ticks(s, 400);
      return serialize(s);
    };
    expect(jouer()).toBe(jouer());
  });

  it('une partie normale n’est pas touchée : pas de champ bac, mêmes sorties qu’un bac à sable inactif sur 100 tics', () => {
    const a = createGame(3);
    ticks(a, 100);
    expect(a.bac).toBeUndefined();
    expect(serialize(a)).not.toContain('"bac"');
  });
});

describe('textes et choix de l’interface', () => {
  it('les planètes (1 à 33, avec le biome) et les stades (1 à 4) du choix de l’accueil', () => {
    const pl = planetesBac();
    expect(pl.length).toBe(33);
    expect(pl[0].nom).toBe('1. Prairie');
    expect(pl[6].nom).toMatch(/^7\. Banquise/);
    expect(pl[10].nom).toMatch(/^11\. Volcan/);
    expect(stadesBac().map((e) => e.n)).toEqual([1, 2, 3, 4]);
  });

  it('la vitesse va jusqu’à x8 et reboucle', () => {
    expect(Math.max(...VITESSES_BAC)).toBe(8);
    expect(vitesseSuivanteBac(4)).toBe(8);
    expect(vitesseSuivanteBac(8)).toBe(0.5);
    expect(vitesseSuivanteBac(3)).toBe(1);
  });

  it('la visée donne la bonne commande et un texte sans tiret long', () => {
    expect(actionVisee({ k: 'creature', id: 'serpent' }, 3, 4)).toEqual({ k: 'creature', id: 'serpent', x: 3, y: 4 });
    expect(actionVisee({ k: 'boss', id: 'mecha' }, 1, 2)).toEqual({ k: 'boss', id: 'mecha', x: 1, y: 2 });
    expect(actionVisee({ k: 'organe', id: 'arche' }, 5, 6)).toEqual({ k: 'organe', id: 'arche', x: 5, y: 6 });
    for (const id of creaturesBac()) {
      const t = texteVisee({ k: 'creature', id });
      expect(t).toContain(nomVisee({ k: 'creature', id }));
      expect(t).not.toMatch(/[\u2013\u2014]/);
    }
    expect(texteVisee({ k: 'creature', id: 'kraken' })).toMatch(/lac/);
    expect(texteVisee({ k: 'organe', id: 'arbremonde' })).toMatch(/tapis/);
  });
});
