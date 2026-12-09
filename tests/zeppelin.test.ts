// Zeppelin-forteresse : contenu, calendrier, nacelles, tapis de bombes, parachutistes, projecteur, chute, sauvegarde, déterminisme,
// interface (barre, conseils, haut fait), musique et moteurs. Sur le vrai monde (sans simulacre) : tickCombat est appelé directement.
import { describe, expect, it } from 'vitest';

import { BOSS, CREATURES, HUMANS, ORGANS, humanHitsAir } from '../src/content/content';
import { spawnCreature, spawnHuman, tickCombat, zeppelinCapacite, zeppelinNacelles } from '../src/sim/combat';
import { damageOrgan } from '../src/sim/organs';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { NodeKind, TPS, tkey } from '../src/sim/types';
import type { GameState, Human, Organ, OrganId, SimEvent } from '../src/sim/types';
import { bossOf, previewWave, ZEPPELIN_STADE } from '../src/sim/waves';
import { bossBac } from '../src/sim/bac';
import { posChute } from '../src/sim/zeppelin';
import { aDefenseAerienne, bossAnnonce, bossArrivee, bossBarre, bossConseil, bossConseilAerien, bossProchain, bossResume } from '../src/ui/boss';
import { HAUTS_FAITS } from '../src/ui/hautsFaits';
import { cuivresBoss, marcheBoss } from '../src/ui/musiqueBiome';
import { hauteurMoteurs, niveauMoteurs, PLEIN_MOTEURS, PORTEE_MOTEURS } from '../src/ui/moteursZeppelin';
import { nodeAt, getChunk } from '../src/sim/world';

/** Une partie réelle, assaut en cours, sans humain. */
function base(seed = 4, planet = 4): GameState {
  const s = createGame(seed, { planet });
  s.waves.mechaDone = true; // le Mécha est déjà passé : il ne prend pas la place du Zeppelin
  s.waves.number = 24;
  s.waves.phase = 'assaut';
  s.waves.timer = 1e9;
  s.waves.queue = [];
  s.evo.stage = 4;
  return s;
}
function organe(s: GameState, type: OrganId, x: number, y: number, hp = 1e6): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp, maxHp: hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
/** Zeppelin juste au-dessus du cerveau. */
function zep(s: GameState): Human {
  return spawnHuman(s, 'zeppelin', s.brain.x + 0.5 + 5, s.brain.y + 0.5);
}
function run(s: GameState, n: number, evs?: SimEvent[]): void {
  for (let i = 0; i < n; i++) {
    s.tick++; tickCombat(s);
    if (evs) for (const e of s.events) evs.push(e);
    s.events.length = 0;
  }
}

describe('zeppelin : contenu', () => {
  it('un boss volant, énorme, que seules les armes aériennes touchent', () => {
    const d = HUMANS.zeppelin;
    expect(d.boss).toBe(true);
    expect(d.flying).toBe(true);
    expect(d.hp).toBeGreaterThan(HUMANS.croiseur.hp);
    expect(d.speed).toBeLessThan(HUMANS.croiseur.speed);
    expect(d.cost).toBe(0);
    expect(humanHitsAir(d)).toBe(false);
    expect(BOSS.reward.zeppelin.fer).toBeGreaterThan(0);
    expect(bossBac()).toContain('zeppelin');
  });
});

describe('zeppelin : calendrier', () => {
  it('rien ne change sur les planètes 1 à 3 (ni pour le bot par défaut)', () => {
    for (const planet of [1, 2, 3]) {
      for (let n = 1; n <= 120; n++) expect(bossOf(planet, n, 4, true), 'P' + planet + ' assaut ' + n).not.toBe('zeppelin');
    }
    expect(bossOf(3, 35, 4, true)).toBe('croiseur');
    expect(bossOf(3, 24, 4, true)).toBeNull();
    expect(bossOf(1, 20, 4, true)).toBe('croiseur');
    expect(bossOf(1, 10, 4, true)).toBeNull();
  });
  it('dès la planète 4 il vient aux assauts 24, 44, 64, entre deux Croiseurs', () => {
    expect(BOSS.zeppelinPlanet).toBe(4);
    for (const n of [24, 44, 64, 84]) expect(bossOf(4, n, 4, true), 'assaut ' + n).toBe('zeppelin');
    for (const n of [15, 20, 35, 40, 55, 60, 80]) expect(bossOf(4, n, 4, true), 'assaut ' + n).toBe('croiseur');
    expect(bossOf(4, 15, 4, true)).toBe('croiseur');
    expect(bossOf(5, 30, 4, true)).toBe('mecha');
  });
  it('avant le stade des défenses aériennes, le Croiseur le remplace', () => {
    expect(ZEPPELIN_STADE).toBeGreaterThanOrEqual(ORGANS.aiguillon.stage);
    expect(bossOf(4, 24, ZEPPELIN_STADE - 1)).toBeNull();
    expect(bossOf(4, 24, ZEPPELIN_STADE)).toBe('zeppelin');
    // sans stade (annonce lointaine) : le calendrier de base
    expect(bossOf(4, 24)).toBe('zeppelin');
  });
  it('l\'assaut forcé (bot) fait venir le Zeppelin à n\'importe quelle planète', () => {
    BOSS.zeppelin.force = 12;
    try {
      expect(bossOf(1, 12, 1)).toBe('zeppelin');
      expect(bossOf(1, 14, 1)).toBeNull();
    } finally { BOSS.zeppelin.force = 0; }
  });
  it('l\'aperçu, la file et l\'annonce le nomment', () => {
    const s = base();
    s.waves.phase = 'calme'; s.waves.number = 24; s.waves.timer = 3 * TPS;
    expect(bossProchain(s)).toEqual({ boss: 'zeppelin', assaut: 24 });
    const annonces: string[] = [];
    for (let i = 0; i < 2 * TPS && annonces.length === 0; i++) {
      tick(s);
      for (const e of s.events) if (e.type === 'assautAnnonce' && e.boss !== undefined) annonces.push(e.boss);
    }
    expect(annonces).toEqual(['zeppelin']);
    expect(previewWave(s).zeppelin).toBe(1);
    expect(bossAnnonce('zeppelin', 24)).toContain('Zeppelin');
    expect(bossResume('zeppelin')).toContain('Zeppelin');
    expect(bossConseil('zeppelin')).toContain('nacelles');
    expect(bossArrivee('zeppelin')).toContain('Zeppelin');
  });
  it('en fin d\'assaut 24 le Zeppelin sort de la file, avec ses nacelles', () => {
    const s = base();
    s.waves.phase = 'calme'; s.waves.timer = 1;
    let arrive = false;
    // étape 3 : la file de l'assaut 24 compte plus de 150 humains (une foule de légers, sortie en une minute environ) : sans défense le cerveau
    // tomberait avant que le Zeppelin, qui ferme la marche, ne sorte ; on le garde donc en vie pendant que la file se vide
    for (let i = 0; i < 300 * TPS && !arrive; i++) {
      s.brain.hp = s.brain.maxHp;
      tick(s);
      for (const e of s.events) if (e.type === 'bossArrive' && e.boss === 'zeppelin') arrive = true;
      s.events.length = 0;
    }
    expect(arrive).toBe(true);
    const h = [...s.humans.values()].find((x) => x.type === 'zeppelin') as Human;
    expect(h.nac?.length).toBe(2); // à l'assaut 24 : deux nacelles (trois dès le 30)
    expect(h.maxHp).toBeGreaterThanOrEqual(HUMANS.zeppelin.hp);
  });
});

describe('zeppelin : nacelles et enveloppe', () => {
  it('nombre de nacelles selon l\'assaut : 2, 3 puis 4', () => {
    const n = (w: number): number => { const s = base(); s.waves.number = w; return zep(s).nac!.length; };
    expect(n(20)).toBe(2);
    expect(n(BOSS.zeppelin.nacelles3)).toBe(3);
    expect(n(BOSS.zeppelin.nacelles4)).toBe(4);
  });
  it('tant qu\'une nacelle vit, l\'enveloppe ne subit que la fuite ; les nacelles tombent une à une', () => {
    const s = base();
    s.waves.number = BOSS.zeppelin.nacelles3; // trois nacelles
    const h = zep(s);
    const hp0 = h.hp;
    const nacHp = h.nac![0];
    h.hp -= 1000;
    run(s, 1);
    expect(hp0 - h.hp).toBeCloseTo(1000 * BOSS.zeppelin.fuite, 3);
    expect(h.nac![0]).toBeCloseTo(nacHp - 1000 * (1 - BOSS.zeppelin.fuite), 3);
    // un gros coup achève la première nacelle et entame la deuxième
    h.hp -= nacHp * 1.2;
    const evs: SimEvent[] = [];
    run(s, 1, evs);
    expect(h.nac![0]).toBe(0);
    expect(h.nac![1]).toBeLessThan(nacHp);
    expect(evs.some((e) => e.type === 'zepNacelle' && e.i === 0)).toBe(true);
    expect(zeppelinNacelles(h)).toBe(2);
  });
  it('chaque nacelle détruite retire une capacité ; toutes tombées, l\'enveloppe est à nu', () => {
    const s = base();
    s.waves.number = BOSS.zeppelin.nacelles4;
    const h = zep(s);
    for (let c = 0; c < 4; c++) expect(zeppelinCapacite(h, c)).toBe(true);
    h.nac![2] = 0;
    expect(zeppelinCapacite(h, 2)).toBe(false);
    expect(zeppelinCapacite(h, 0)).toBe(true);
    // avec deux nacelles, chacune porte deux capacités
    const t = base();
    t.waves.number = 10;
    const g = zep(t);
    g.nac![0] = 0;
    expect([0, 1, 2, 3].map((c) => zeppelinCapacite(g, c))).toEqual([false, true, false, true]);
    g.nac![1] = 0;
    run(t, 1);
    const hp = g.hp;
    g.hp -= 500;
    run(t, 1);
    expect(hp - g.hp).toBeCloseTo(500, 3);
  });
  it('seul l\'air le touche : un aiguillon le blesse, une épine non', () => {
    const s = base();
    const h = zep(s);
    h.x = s.brain.x + 0.5 + 4; h.y = s.brain.y + 0.5;
    organe(s, 'aiguillon', s.brain.x + 3, s.brain.y);
    organe(s, 'epine', s.brain.x + 4, s.brain.y + 2);
    s.stock.biomasse = 1000;
    const nac0 = h.nac![0];
    run(s, 40);
    expect(h.nac![0]).toBeLessThan(nac0);
    // sans aiguillon : rien ne bouge
    const t = base();
    const g = zep(t);
    g.x = t.brain.x + 0.5 + 4; g.y = t.brain.y + 0.5;
    organe(t, 'epine', t.brain.x + 4, t.brain.y + 2);
    organe(t, 'cracheur', t.brain.x + 2, t.brain.y + 2);
    t.stock.biomasse = 1000;
    const n0 = g.nac![0], hp0 = g.hp;
    run(t, 120);
    expect(g.nac![0]).toBe(n0);
    expect(g.hp).toBe(hp0);
  });
  it('les créatures volantes qui touchent l\'air le blessent', () => {
    const s = base();
    const h = zep(s);
    h.x = s.brain.x + 0.5 + 4; h.y = s.brain.y + 0.5;
    const c = spawnCreature(s, 'libellule', h.x, h.y);
    expect(CREATURES.libellule.hitsAir).toBe(true);
    const n0 = h.nac![0];
    run(s, 90);
    expect(h.nac![0]).toBeLessThan(n0);
  });
});

describe('zeppelin : bombes, parachutistes, projecteur, canons', () => {
  it('le tapis de bombes est annoncé 1,5 s avant, puis tombe en ligne', () => {
    const s = base();
    const h = zep(s);
    h.cd3 = 1; h.cd2 = 1e6; h.cdn = 1e6; h.cdp = 1e6;
    const evs: SimEvent[] = [];
    run(s, 3, evs);
    const al = evs.find((e) => e.type === 'zepAlerte') as Extract<SimEvent, { type: 'zepAlerte' }>;
    expect(al).toBeDefined();
    expect(al.n).toBe(BOSS.zeppelin.bombs);
    expect(h.bombs).toBe(BOSS.zeppelin.bombs);
    // un organe posé sous la ligne (pour le test) la subira
    const px = al.x + Math.cos(al.a) * BOSS.zeppelin.bombGap * 5, py = al.y + Math.sin(al.a) * BOSS.zeppelin.bombGap * 5;
    const o = organe(s, 'paroi', Math.floor(px), Math.floor(py), 1e6);
    // pendant l'alerte : aucune bombe
    run(s, BOSS.zeppelin.alert - 6, evs);
    expect(evs.filter((e) => e.type === 'bossBombe').length).toBe(0);
    expect(o.hp).toBe(1e6);
    run(s, 14 * BOSS.zeppelin.bombTics + 40, evs);
    expect(evs.filter((e) => e.type === 'bossBombe').length).toBe(BOSS.zeppelin.bombs);
    expect(o.hp).toBeLessThan(1e6);
    expect(h.bombs).toBe(0);
  });
  it('sans la nacelle de bombes, plus de tapis', () => {
    const s = base();
    s.waves.number = BOSS.zeppelin.nacelles4;
    const h = zep(s);
    h.nac![0] = 0; h.cd3 = 1; h.cd2 = 1e6; h.cdn = 1e6; h.cdp = 1e6;
    h.hp0 = h.hp;
    const evs: SimEvent[] = [];
    run(s, 200, evs);
    expect(evs.some((e) => e.type === 'zepAlerte')).toBe(false);
  });
  it('les parachutistes atterrissent près du cerveau après une descente où ils ne font rien', () => {
    const s = base();
    const h = zep(s);
    h.cd2 = 1; h.cd3 = 1e6; h.cdn = 1e6; h.cdp = 1e6;
    const evs: SimEvent[] = [];
    run(s, 3, evs);
    expect(evs.some((e) => e.type === 'zepParachutes')).toBe(true);
    const para = [...s.humans.values()].filter((x) => x.par !== undefined);
    expect(para.length).toBe(BOSS.zeppelin.dropN);
    const pos = para.map((p) => [p.x, p.y]);
    for (const p of para) expect(Math.hypot(p.x - (s.brain.x + 0.5), p.y - (s.brain.y + 0.5))).toBeLessThan(BOSS.zeppelin.dropMax2 + 3);
    run(s, BOSS.zeppelin.descent - 8);
    // (le fouet du cerveau peut en abattre : on ne suit que les vivants)
    const vivants = para.filter((p) => p.hp > 0);
    expect(vivants.length).toBeGreaterThan(0);
    expect(vivants.every((p) => p.par !== undefined)).toBe(true);
    for (const p of vivants) expect([p.x, p.y]).toEqual(pos[para.indexOf(p)]);
    run(s, 20);
    expect(para.filter((p) => s.humans.has(p.id)).every((p) => p.par === undefined)).toBe(true);
  });
  it('le projecteur éclaire des organes, qui encaissent davantage', () => {
    const s = base();
    const h = zep(s);
    h.cd3 = 1e6; h.cd2 = 1e6; h.cdn = 1e6;
    const o = organe(s, 'paroi', s.brain.x + 3, s.brain.y + 1, 100000);
    run(s, 8 * TPS);
    expect(o.lit).toBeDefined();
    const avant = o.hp;
    damageOrgan(s, o.id, 100);
    expect(avant - o.hp).toBeCloseTo(100 * BOSS.zeppelin.litMult, 3);
    // l'éclairage s'éteint
    o.lit = s.tick - 1;
    const b = o.hp;
    damageOrgan(s, o.id, 100);
    expect(b - o.hp).toBe(100);
    expect(o.lit).toBeUndefined();
  });
  it('les canons des nacelles tirent sur l\'organe le plus proche', () => {
    const s = base();
    const h = zep(s);
    h.cd3 = 1e6; h.cd2 = 1e6; h.cdp = 1e6; h.cdn = 1;
    const o = organe(s, 'paroi', s.brain.x + 3, s.brain.y + 1, 100000);
    const evs: SimEvent[] = [];
    run(s, 4, evs);
    expect(evs.some((e) => e.type === 'bossCanon')).toBe(true);
    expect(o.hp).toBeLessThan(100000);
  });
});

describe('zeppelin : mort et chute', () => {
  function tue(s: GameState): Human {
    const h = zep(s);
    h.nac = [0, 0, 0];
    h.hp0 = h.hp;
    h.hp = 0;
    return h;
  }
  it('il s\'embrase et tombe en diagonale ; le butin est versé ; il ne reste plus d\'humain', () => {
    const s = base();
    const h = tue(s);
    const evs: SimEvent[] = [];
    const or0 = s.stock.or;
    run(s, 1, evs);
    expect(s.humans.has(h.id)).toBe(false);
    expect(evs.some((e) => e.type === 'bossTombe' && e.boss === 'zeppelin')).toBe(true);
    expect(evs.some((e) => e.type === 'zepChute')).toBe(true);
    expect(s.bossSlain).toEqual(['zeppelin']);
    expect(s.stock.or - or0).toBe(BOSS.reward.zeppelin.or);
    const c = s.chutesZep![0];
    expect(c.x1).not.toBe(c.x0);
    expect(c.y1).toBeGreaterThan(c.y0);
    // la courbe est monotone et finit à l'impact
    let px = -Infinity;
    for (let k = 0; k <= 10; k++) { const [, y] = posChute(c, c.t0 + (c.dur * k) / 10); expect(y).toBeGreaterThanOrEqual(px); px = y; }
    expect(posChute(c, c.t0 + c.dur)[2]).toBe(1);
  });
  it('à l\'impact : grand choc, débris de fer récoltables, la chute disparaît', () => {
    const s = base();
    tue(s);
    run(s, 1);
    const c = s.chutesZep![0];
    const evs: SimEvent[] = [];
    run(s, BOSS.zeppelin.fall - 5, evs);
    expect(evs.some((e) => e.type === 'zepImpact')).toBe(false);
    expect(s.chutesZep).toBeDefined();
    run(s, 10, evs);
    const imp = evs.find((e) => e.type === 'zepImpact') as Extract<SimEvent, { type: 'zepImpact' }>;
    expect(imp).toBeDefined();
    expect(imp.x).toBeCloseTo(c.x1, 5);
    expect(s.chutesZep).toBeUndefined();
    let fer = 0;
    for (let y = Math.floor(c.y1) - 8; y <= Math.floor(c.y1) + 8; y++) for (let x = Math.floor(c.x1) - 8; x <= Math.floor(c.x1) + 8; x++) {
      const n = nodeAt(s, x, y);
      if (n !== null && n.kind === NodeKind.GisementFer && n.amount === BOSS.zeppelin.debrisAmount) fer++;
    }
    expect(fer).toBeGreaterThanOrEqual(Math.floor(BOSS.zeppelin.debris / 2));
    expect(getChunk(s, Math.floor(c.x1) >> 5, Math.floor(c.y1) >> 5)).toBeDefined();
  });
});

describe('zeppelin : sauvegarde et déterminisme', () => {
  it('une partie en plein bombardement se sauvegarde et se relit à l\'identique', () => {
    const s = base();
    const h = zep(s);
    h.cd3 = 1; h.cd2 = 1e6; h.cdp = 1;
    organe(s, 'aiguillon', s.brain.x + 3, s.brain.y);
    for (let i = 0; i < 60; i++) tick(s);
    expect(h.bombs).toBeGreaterThan(0);
    const t = deserialize(serialize(s));
    expect(serialize(t)).toBe(serialize(s));
    const h2 = t.humans.get(h.id) as Human;
    expect({ bombs: h2.bombs, al: h2.al, bx: h2.bx, nac: h2.nac, hp0: h2.hp0, sx: h2.sx }).toEqual({ bombs: h.bombs, al: h.al, bx: h.bx, nac: h.nac, hp0: h.hp0, sx: h.sx });
    // la passe continue de la même façon après le rechargement (le reste du monde, lui, n'est pas comparé : voir le test témoin)
    const evS: SimEvent[] = [], evT: SimEvent[] = [];
    s.events.length = 0; t.events.length = 0;
    for (let i = 0; i < 40; i++) { tick(s); tick(t); for (const e of s.events) evS.push(e); for (const e of t.events) evT.push(e); s.events.length = 0; t.events.length = 0; }
    const bombes = (l: SimEvent[]): string => JSON.stringify(l.filter((e) => e.type === 'bossBombe'));
    expect(bombes(evT)).toBe(bombes(evS));
    expect(evS.filter((e) => e.type === 'bossBombe').length).toBeGreaterThan(5);
    expect(t.humans.get(h.id)?.bombs).toBe(h.bombs);
  });
  it('une partie pendant la chute de l\'épave se relit à l\'identique, et l\'épave s\'écrase après le rechargement', () => {
    const s = base();
    const h = zep(s);
    h.nac = [0, 0, 0]; h.hp0 = h.hp; h.hp = 0;
    tick(s);
    for (let i = 0; i < 60; i++) tick(s);
    expect(s.chutesZep?.length).toBe(1);
    const t = deserialize(serialize(s));
    expect(t.chutesZep).toEqual(s.chutesZep);
    expect(serialize(t)).toBe(serialize(s));
    const evs: SimEvent[] = [], evS: SimEvent[] = [];
    s.events.length = 0; t.events.length = 0;
    for (let i = 0; i < BOSS.zeppelin.fall; i++) { tick(s); tick(t); for (const e of t.events) evs.push(e); for (const e of s.events) evS.push(e); s.events.length = 0; t.events.length = 0; }
    const impact = (l: SimEvent[]): string => JSON.stringify(l.filter((e) => e.type === 'zepImpact'));
    expect(impact(evs)).not.toBe('[]');
    expect(impact(evs)).toBe(impact(evS));
    expect(t.chutesZep).toBeUndefined();
    expect(s.chutesZep).toBeUndefined();
  });
  it('les anciennes sauvegardes (sans épave) et les états abîmés se relisent', () => {
    const s = base();
    const raw = JSON.parse(serialize(s));
    expect('chutesZep' in raw).toBe(false);
    const t = deserialize(JSON.stringify(raw));
    expect(t.chutesZep).toBeUndefined();
    // une épave abîmée est oubliée, des nacelles abîmées aussi
    const h = zep(s);
    s.chutesZep = [{ x0: 1, y0: 1, x1: NaN, y1: 2, t0: 0, dur: 10, ang: 1, a0: 0 }];
    const u = JSON.parse(serialize(s));
    for (const [, v] of u.humans.entries ? u.humans.entries() : []) void v;
    const r = deserialize(serialize(s));
    expect(r.chutesZep).toBeUndefined();
    expect(r.humans.get(h.id)?.nac?.length).toBe(h.nac!.length);
    // un Zeppelin sans nacelles (état ancien ou abîmé) vit sans lever d'erreur
    const g = zep(r);
    delete g.nac; delete g.hp0;
    expect(() => run(r, 200)).not.toThrow();
  });
  it('déterminisme : deux parties de même graine avec un Zeppelin donnent le même état', () => {
    const play = (): string => {
      const s = base(9);
      const h = zep(s);
      h.cd3 = 10; h.cd2 = 10; h.cdp = 1;
      organe(s, 'aiguillon', s.brain.x + 3, s.brain.y);
      s.stock.biomasse = 5000;
      for (let i = 0; i < 40 * TPS; i++) tick(s);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});

describe('zeppelin : interface', () => {
  it('la barre de boss montre les nacelles', () => {
    const s = base();
    const h = zep(s);
    let b = bossBarre(s)!;
    expect(b.type).toBe('zeppelin');
    expect(b.nacelles.length).toBe(h.nac!.length);
    for (const v of b.nacelles) expect(v).toBeCloseTo(1, 5);
    h.nac![0] = 0;
    h.nac![1] = h.nac![1] / 2;
    b = bossBarre(s)!;
    expect(b.nacelles[0]).toBe(0);
    expect(b.nacelles[1]).toBeCloseTo(0.5, 5);
    // les autres boss n'en ont pas
    const t = base();
    spawnHuman(t, 'croiseur', 30, 0);
    expect(bossBarre(t)!.nacelles).toEqual([]);
  });
  it('sans moyen de toucher l\'air, un conseil clair : Aérodrome ou organes antiaériens', () => {
    const s = base();
    expect(aDefenseAerienne(s)).toBe(false);
    const c = bossConseilAerien(s, 'zeppelin')!;
    expect(c).toContain('Aérodrome');
    expect(c).toContain('antiaériens');
    organe(s, 'aiguillon', s.brain.x + 3, s.brain.y);
    expect(bossConseilAerien(s, 'zeppelin')).toBeNull();
    // une libellule irisée (qui touche l'air) suffit aussi
    const t = base();
    spawnCreature(t, 'irisee', 3, 3);
    expect(aDefenseAerienne(t)).toBe(true);
    expect(bossConseilAerien(t, 'zeppelin')).toBeNull();
    // et rien pour le Mécha
    expect(bossConseilAerien(base(), 'mecha')).toBeNull();
  });
  it('un haut fait pour avoir abattu un Zeppelin', () => {
    const f = HAUTS_FAITS.find((x) => x.id === 'boss-zeppelin')!;
    expect(f).toBeDefined();
    const s = base();
    expect(f.test(s)).toBe(false);
    s.bossSlain = ['croiseur'];
    expect(f.test(s)).toBe(false);
    s.bossSlain = ['croiseur', 'zeppelin'];
    expect(f.test(s)).toBe(true);
  });
});

describe('zeppelin : musique et moteurs', () => {
  it('un motif de boss propre, dans la mesure, qui laisse la marche inchangée', () => {
    for (let m = 0; m < 4; m++) {
      const z = cuivresBoss(40, m, 'zeppelin');
      expect(z).not.toEqual(cuivresBoss(40, m));
      for (const n of z) expect(n.t + n.dur).toBeLessThanOrEqual(4 + 1e-9);
      const c = marcheBoss(m, 'zeppelin');
      expect(c).not.toEqual(marcheBoss(m));
      for (const k of c) expect(k.t + k.dur).toBeLessThanOrEqual(4 + 1e-9);
      expect(marcheBoss(m, 'marche')).toEqual(marcheBoss(m));
    }
  });
  it('les moteurs s\'amplifient à l\'approche', () => {
    expect(niveauMoteurs(null)).toBe(0);
    expect(niveauMoteurs(PORTEE_MOTEURS + 5)).toBe(0);
    expect(niveauMoteurs(PLEIN_MOTEURS - 1)).toBe(1);
    let prec = 0;
    for (let d = PORTEE_MOTEURS; d >= PLEIN_MOTEURS; d -= 3) { const n = niveauMoteurs(d); expect(n).toBeGreaterThanOrEqual(prec); prec = n; }
    expect(hauteurMoteurs(1)).toBeGreaterThan(hauteurMoteurs(0));
    expect(niveauMoteurs(Number.NaN)).toBe(0);
  });
});
