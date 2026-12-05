// Orage : fréquence des éclairs, cibles, effet, annonce, déterminisme, sauvegarde.
import { describe, expect, it } from 'vitest';
import { BIOMES, FOUDRE, METEO, METEO_WARN } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { biomeRules } from '../src/sim/scale';
import { createGame, tick } from '../src/sim/sim';
import type { GameState, Organ, SimEvent } from '../src/sim/types';
import { TPS, tkey } from '../src/sim/types';
import { foudroie, tickWeather, weatherMult, weatherOn } from '../src/sim/weather';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

/** Avance seulement la météo jusqu'au début du prochain orage. */
function jusquAuDebut(s: GameState): void {
  let garde = 0;
  while (!weatherOn(s) && garde++ < 100000) { s.tick++; s.events.length = 0; tickWeather(s); }
}

/** Joue un épisode entier (météo seule) et renvoie les événements vus. */
function episode(s: GameState): SimEvent[] {
  const vus: SimEvent[] = [];
  jusquAuDebut(s);
  const fin = s.weather!.until;
  while (s.tick < fin) { s.tick++; s.events.length = 0; tickWeather(s); vus.push(...s.events); }
  return vus;
}

describe('orage : choix par biome et annonce', () => {
  it('la prairie, le massif et la jungle ont l\'orage, le marais garde la crue', () => {
    const meteo = (id: string): string | undefined => BIOMES.find((b) => b.id === id)?.regles?.meteo;
    expect(meteo('prairie')).toBe('orage');
    expect(meteo('massif')).toBe('orage');
    expect(meteo('jungle')).toBe('orage');
    expect(meteo('marais')).toBe('crue');
    expect(biomeRules(createGame(1)).meteo).toBe('orage');
  });
  it('est annoncé 20 s avant, sans tiret long, avec une vision un peu réduite', () => {
    const s = createGame(3);
    const vus: { t: number; e: SimEvent }[] = [];
    for (let i = 0; i < 10 * 60 * TPS; i++) {
      s.tick++; s.events.length = 0; tickWeather(s);
      for (const e of s.events) if (e.type === 'meteo') vus.push({ t: s.tick, e });
    }
    const ann = vus.find((x) => x.e.type === 'meteo' && x.e.phase === 'annonce');
    const deb = vus.find((x) => x.e.type === 'meteo' && x.e.phase === 'debut');
    expect(ann && deb).toBeTruthy();
    expect(deb!.t - ann!.t).toBe(METEO_WARN);
    expect(METEO.orage.name + METEO.orage.desc).not.toMatch(TIRET);
    expect(METEO.orage.effets.vision).toBeLessThan(1);
    expect(METEO.orage.effets.vision).toBeGreaterThan(0.7);
  });
  it('la vision baisse pendant l\'orage seulement', () => {
    const s = createGame(3);
    expect(weatherMult(s, 'vision')).toBe(1);
    jusquAuDebut(s);
    expect(weatherMult(s, 'vision')).toBe(METEO.orage.effets.vision);
  });
});

describe('orage : fréquence', () => {
  it('quelques éclairs par minute, jamais en dehors de l\'épisode', () => {
    const s = createGame(7);
    let eclairs = 0, tics = 0;
    for (let n = 0; n < 12; n++) {
      const k = episode(s).filter((e) => e.type === 'foudre').length;
      expect(k).toBeGreaterThanOrEqual(2);
      expect(k).toBeLessThanOrEqual(8);
      eclairs += k; tics += METEO.orage.duree;
    }
    const parMinute = eclairs / (tics / TPS / 60);
    expect(parMinute).toBeGreaterThan(3);
    expect(parMinute).toBeLessThan(9);
    for (let i = 0; i < 600; i++) {
      s.tick++; s.events.length = 0; tickWeather(s);
      if (!weatherOn(s)) expect(s.events.some((e) => e.type === 'foudre')).toBe(false);
    }
  });
  it('l\'écart entre deux éclairs respecte les bornes', () => {
    const s = createGame(9);
    jusquAuDebut(s);
    const temps: number[] = [];
    const fin = s.weather!.until;
    while (s.tick < fin) { s.tick++; s.events.length = 0; tickWeather(s); if (s.events.some((e) => e.type === 'foudre')) temps.push(s.tick); }
    expect(temps.length).toBeGreaterThan(2);
    for (let i = 1; i < temps.length; i++) {
      expect(temps[i] - temps[i - 1]).toBeGreaterThanOrEqual(FOUDRE.ecart[0]);
      expect(temps[i] - temps[i - 1]).toBeLessThanOrEqual(FOUDRE.ecart[1]);
    }
  });
});

/** Remplit la zone de frappe : un élément toutes les 2 tuiles, pour que tout éclair touche quelque chose. */
function quadrille(s: GameState, pose: (x: number, y: number) => void): void {
  const R = Math.ceil(FOUDRE.zone + 5);
  for (let x = -R; x <= R; x += 2) for (let y = -R; y <= R; y += 2) {
    if (Math.abs(x) <= 2 && Math.abs(y) <= 2) continue;
    pose(s.brain.x + x, s.brain.y + y);
  }
}
type Foudre = Extract<SimEvent, { type: 'foudre' }>;
const frappe = (s: GameState): Foudre => {
  s.weather = { kind: 'orage', until: s.tick + 1000, next: s.tick + 9000 };
  s.events.length = 0;
  foudroie(s, s.weather);
  return s.events.find((e) => e.type === 'foudre') as Foudre;
};

describe('orage : cibles et effet', () => {
  it('sur un terrain vide, l\'éclair tombe au sol sans rien blesser', () => {
    const s = createGame(1);
    const hp = s.brain.hp;
    const e = frappe(s);
    expect(e.cible).toBe('sol');
    expect(s.brain.hp).toBe(hp);
    expect(s.weather!.eclair).toMatchObject({ x: e.x, y: e.y, cible: 'sol', t: s.tick });
  });
  it('un humain passe avant tout et perd FOUDRE.humain pv', () => {
    const s = createGame(1);
    quadrille(s, (x, y) => { const h = spawnHuman(s, 'soldat', x, y); h.hp = h.maxHp = 100; });
    const o: Organ = { id: 9000, type: 'epine', x: s.brain.x + 4, y: s.brain.y + 4, hp: 50, maxHp: 50, connected: true, cooldown: 0, building: 0 };
    s.organs.set(o.id, o);
    expect(frappe(s).cible).toBe('humain');
    const blesses = [...s.humans.values()].filter((h) => h.hp < h.maxHp);
    expect(blesses.length).toBe(1);
    expect(blesses[0].hp).toBe(100 - FOUDRE.humain);
    expect(o.hp).toBe(50);
  });
  it('un bastion perd une part de sa vie, sauf sous bouclier', () => {
    const s = createGame(1);
    let id = 8000;
    quadrille(s, (x, y) => { s.outposts.set(++id, { id, x, y, hp: 1000, maxHp: 1000, cooldown: 0, spawnTimer: 0, level: 1, kind: 'bastion' }); });
    expect(frappe(s).cible).toBe('bastion');
    const perdus = [...s.outposts.values()].filter((p) => p.hp < 1000);
    expect(perdus.length).toBe(1);
    expect(perdus[0].hp).toBe(1000 * (1 - FOUDRE.poste));
    for (const p of s.outposts.values()) { p.hp = 1000; p.shielded = true; }
    frappe(s);
    expect([...s.outposts.values()].every((p) => p.hp === 1000)).toBe(true);
  });
  it('un organe est abîmé', () => {
    const s = createGame(1);
    let id = 7000;
    quadrille(s, (x, y) => { const o: Organ = { id: ++id, type: 'epine', x, y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0 }; s.organs.set(id, o); });
    expect(frappe(s).cible).toBe('organe');
    const abimes = [...s.organs.values()].filter((o) => o.hp < 100);
    expect(abimes.length).toBe(1);
    expect(abimes[0].hp).toBeCloseTo(100 - 100 * FOUDRE.organe, 5);
  });
  it('un tentacule est blessé, et coupé net une fois sur cinq environ', () => {
    let coupes = 0, blesses = 0;
    const N = 60;
    for (let i = 0; i < N; i++) {
      const s = createGame(100 + i);
      quadrille(s, (x, y) => {
        s.segments.set(tkey(x, y), { x, y, parent: -1, hp: 60, maxHp: 60, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
      });
      const avant = s.segments.size;
      expect(frappe(s).cible).toBe('segment');
      if (s.segments.size < avant) coupes++;
      else if ([...s.segments.values()].some((g) => g.hp < 60)) blesses++;
    }
    expect(coupes + blesses).toBe(N);
    expect(coupes / N).toBeGreaterThan(0.03);
    expect(coupes / N).toBeLessThan(0.45);
  });
});

describe('orage : déterminisme et sauvegarde', () => {
  it('deux parties identiques donnent les mêmes éclairs', () => {
    const run = (): string => {
      const s = createGame(21);
      const vus: string[] = [];
      for (let n = 0; n < 3; n++) for (const e of episode(s)) if (e.type === 'foudre') vus.push(`${e.x.toFixed(3)},${e.y.toFixed(3)},${e.cible}`);
      return vus.join('|') + s.rng;
    };
    expect(run()).toBe(run());
  });
  it('la partie complète reste déterministe avec un orage en cours', () => {
    const lance = (): string => {
      const s = createGame(5);
      jusquAuDebut(s);
      for (let i = 0; i < 600; i++) tick(s);
      return serialize(s);
    };
    expect(lance()).toBe(lance());
  });
  it('une sauvegarde en plein orage reprend le même fil d\'éclairs', () => {
    const s = createGame(13);
    jusquAuDebut(s);
    for (let i = 0; i < 200; i++) { s.tick++; s.events.length = 0; tickWeather(s); }
    const t = deserialize(serialize(s));
    expect(t.weather).toEqual(s.weather);
    const suite = (g: GameState): string[] => {
      const out: string[] = [];
      while (g.tick < g.weather!.until) {
        g.tick++; g.events.length = 0; tickWeather(g);
        for (const e of g.events) if (e.type === 'foudre') out.push(`${g.tick}:${e.x},${e.y},${e.cible}`);
      }
      return out;
    };
    const a = suite(s), b = suite(t);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
    expect(t.rng).toBe(s.rng);
  });
});
