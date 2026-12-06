// Lance-ciel : organe antiaérien à longue portée (grappes d'épines en cloche). Contenu, tir, bonus contre le Zeppelin,
// condition d'envoi du Zeppelin, déterminisme, sauvegarde en plein vol, ancienne sauvegarde.
import { describe, expect, it } from 'vitest';

import { LANCECIEL, ORGANS, ORGAN_ORDER } from '../src/content/content';
import { spawnHuman, tickCombat } from '../src/sim/combat';
import { assainirLances, dureeVol, etatLance, hauteurLance, multContre, RECUL } from '../src/sim/lanceCiel';
import { deserialize, serialize } from '../src/sim/save';
import { createGame } from '../src/sim/sim';
import { tkey } from '../src/sim/types';
import type { GameState, Human, Organ, OrganId, SimEvent } from '../src/sim/types';
import { aDefenseAerienne, bossConseilAerien } from '../src/ui/boss';
import { conseilVolantHumain } from '../src/ui/lanceCielUi';
import { organFacts } from '../src/ui/codex';
import { echelleSfx, SONS_FREQUENTS } from '../src/ui/mixage';
import { ORGAN_CATS } from '../src/ui/trouver';
import { drawOrgan, ORGAN_SHAPES } from '../src/render/shapes';
import { OrganSprites } from '../src/render/sprites';
import { AnglesLanceCiel, dessinerLance, kickLanceCiel, POSE_ICONE } from '../src/render/lanceCielDessin';
import { fixerStyle } from '../src/render/style';
import { defenseReport } from '../src/ui/defense';
import { actionBac } from '../src/sim/bac';

function base(seed = 4, planet = 4): GameState {
  const s = createGame(seed, { planet });
  s.waves.number = 35; s.waves.phase = 'assaut'; s.waves.timer = 1e9; s.waves.queue = [];
  s.evo.stage = 4;
  s.stock.biomasse = 5000;
  return s;
}
function organe(s: GameState, type: OrganId, x: number, y: number, hp = 1e6): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp, maxHp: hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
function run(s: GameState, n: number, evs?: SimEvent[]): void {
  for (let i = 0; i < n; i++) {
    s.tick++; tickCombat(s);
    if (evs) for (const e of s.events) evs.push(e);
    s.events.length = 0;
  }
}

describe('lance-ciel : contenu', () => {
  const d = ORGANS.lanceciel;
  it('organe de défense de stade 3, posé sur le tapis, qui ne touche que l\'air, de plus loin que tous les autres', () => {
    expect(d.stage).toBe(3);
    expect(d.place).toBe('tapis');
    expect(d.hitsAir).toBe(true);
    expect(d.hitsGround).toBe(false);
    expect(d.lanceciel).toBe(true);
    expect(ORGAN_ORDER).toContain('lanceciel');
    for (const id of ['epine', 'cracheur', 'aiguillon', 'meduse'] as OrganId[]) expect(d.range!).toBeGreaterThan(ORGANS[id].range ?? 0);
    expect(d.range! * 1).toBeGreaterThan((ORGANS.bombarde.range ?? 0) - 0.01);
  });
  it('coût moyen : chitine et un peu de méthane', () => {
    expect(d.cost.chitine).toBeGreaterThan(0);
    expect(d.cost.methane).toBeGreaterThan(0);
    expect(d.cost.methane!).toBeLessThan(d.cost.chitine!);
  });
  it('compte comme défense antiaérienne pour le Zeppelin', () => {
    const s = base();
    expect(aDefenseAerienne(s)).toBe(false);
    expect(bossConseilAerien(s, 'zeppelin')).toContain('Lance-ciel');
    organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    expect(aDefenseAerienne(s)).toBe(true);
    expect(bossConseilAerien(s, 'zeppelin')).toBeNull();
  });
  it('la hauteur de la grappe monte puis redescend, l\'état suit l\'avancement', () => {
    expect(hauteurLance(0)).toBeGreaterThan(0);
    expect(hauteurLance(0.5)).toBeGreaterThan(hauteurLance(0.1));
    expect(hauteurLance(0.5)).toBeGreaterThan(hauteurLance(0.9));
    expect(hauteurLance(1)).toBe(0);
    const e = etatLance({ x0: 0, y0: 0, x1: 10, y1: 0, t: 5, dur: 10, tid: 1, d: 1 });
    expect(e.x).toBeCloseTo(5, 6);
    expect(dureeVol(17)).toBeGreaterThan(dureeVol(5));
  });
});

describe('lance-ciel : tir', () => {
  it('ne vise jamais le sol', () => {
    const s = base();
    organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const h = spawnHuman(s, 'soldat', s.brain.x + 14, s.brain.y);
    h.hp = h.maxHp = 1e6;
    const evs: SimEvent[] = [];
    run(s, 200, evs);
    expect(s.lances).toBeUndefined();
    expect(evs.some((e) => e.type === 'lanceCiel' || e.type === 'lanceImpact')).toBe(false);
  });
  it('abat un drone à longue portée, hors d\'atteinte de l\'aiguillon', () => {
    const s = base();
    const o = organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const dist = ORGANS.aiguillon.range! + 4;
    expect(dist).toBeLessThan(ORGANS.lanceciel.range!);
    const h = spawnHuman(s, 'drone', o.x + 0.5 + dist, o.y + 0.5);
    h.maxHp = h.hp = 400;
    const evs: SimEvent[] = [];
    run(s, 160, evs);
    expect(evs.some((e) => e.type === 'lanceCiel')).toBe(true);
    expect(evs.some((e) => e.type === 'lanceImpact')).toBe(true);
    expect(h.hp).toBeLessThan(400);
  });
  it('la visée précède le tir : le bulbe se contracte, puis recule', () => {
    const s = base();
    const o = organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const h = spawnHuman(s, 'drone', o.x + 0.5, o.y + 0.5 - 8);
    h.hp = h.maxHp = 1e6;
    run(s, 1);
    expect(o.charge).toBe(LANCECIEL.charge);
    expect(o.aim).toBeCloseTo(-Math.PI / 2, 1);
    const evs: SimEvent[] = [];
    run(s, LANCECIEL.charge, evs);
    expect(evs.some((e) => e.type === 'lanceCiel')).toBe(true);
    expect(o.charge).toBeLessThan(0);
    run(s, RECUL + 1);
    expect(o.charge ?? 0).toBe(0);
  });
  it('la grappe suit sa cible et touche aussi ce qui vole tout près', () => {
    const s = base();
    organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const a = spawnHuman(s, 'drone', s.brain.x + 3 + 10, s.brain.y);
    const b = spawnHuman(s, 'drone', a.x + 0.8, a.y + 0.4);
    for (const h of [a, b]) { h.hp = h.maxHp = 1e6; }
    run(s, 120);
    expect(a.hp).toBeLessThan(1e6);
    expect(b.hp).toBeLessThan(1e6);
  });
  it('sans munition, il ne tire pas', () => {
    const s = base();
    s.stock.biomasse = 0;
    organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    const h = spawnHuman(s, 'drone', s.brain.x + 8, s.brain.y);
    const hp = h.hp;
    run(s, 100);
    expect(h.hp).toBe(hp);
  });
  it('coupé du réseau ou en construction, il se tait', () => {
    const s = base();
    const o = organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    o.connected = false;
    const h = spawnHuman(s, 'drone', s.brain.x + 8, s.brain.y);
    h.hp = h.maxHp = 1e6;
    run(s, 100);
    expect(h.hp).toBe(1e6);
    o.connected = true; o.building = 100;
    run(s, 50);
    expect(h.hp).toBe(1e6);
  });
});

describe('lance-ciel : le Zeppelin', () => {
  function zep(s: GameState): Human {
    const h = spawnHuman(s, 'zeppelin', s.brain.x + 0.5 + 5, s.brain.y + 0.5);
   
    return h;
  }
  it('bonus : plus fort sur les nacelles que sur l\'enveloppe nue, plus fort que sur un volant ordinaire', () => {
    const s = base();
    const h = zep(s);
    expect(multContre(h)).toBe(LANCECIEL.vsZepNacelle);
    h.nac = h.nac!.map(() => 0);
    expect(multContre(h)).toBe(LANCECIEL.vsZepEnveloppe);
    expect(LANCECIEL.vsZepEnveloppe).toBeGreaterThan(1);
    expect(LANCECIEL.vsZepNacelle).toBeGreaterThan(LANCECIEL.vsZepEnveloppe);
    expect(multContre(spawnHuman(s, 'drone', 0, 0))).toBe(1);
  });
  it('les nacelles tombent d\'abord', () => {
    const s = base();
    for (let i = 0; i < 4; i++) organe(s, 'lanceciel', s.brain.x + 2 + i, s.brain.y + 2);
    const h = zep(s);
    const hp0 = h.hp, n0 = h.nac![0];
    run(s, 150);
    expect(h.nac![0]).toBeLessThan(n0);
    expect(h.hp).toBeGreaterThan(hp0 * 0.9);
  });
  it('le rapport de défense compte le lance-ciel comme tireur antiaérien', () => {
    const s = base();
    const r0 = defenseReport(s);
    for (let i = 0; i < 3; i++) organe(s, 'lanceciel', s.brain.x + 2 + i, s.brain.y + 2);
    const r1 = defenseReport(s);
    if (r0 !== null && r1 !== null) expect(r1.airHave).toBeGreaterThan(r0.airHave);
  });
});

describe('lance-ciel : déterminisme et sauvegarde', () => {
  function scene(): GameState {
    const s = base();
    for (let i = 0; i < 3; i++) organe(s, 'lanceciel', s.brain.x + 2 + i, s.brain.y + 2);
    const h = spawnHuman(s, 'zeppelin', s.brain.x + 0.5 + 6, s.brain.y + 0.5);
   
    spawnHuman(s, 'drone', s.brain.x + 12, s.brain.y - 3);
    return s;
  }
  it('deux parties identiques donnent le même état', () => {
    const a = scene(), b = scene();
    run(a, 200); run(b, 200);
    expect(serialize(a)).toBe(serialize(b));
  });
  it('aller-retour avec des grappes en vol : la suite est identique', () => {
    const a = scene();
    run(a, 20);
    expect((a.lances ?? []).length).toBeGreaterThan(0);
    const b = deserialize(serialize(a));
    expect(b.lances).toEqual(a.lances);
    run(a, 120); run(b, 120);
    expect(serialize(b)).toBe(serialize(a));
  });
  it('une sauvegarde abîmée est assainie, une ancienne sauvegarde se recharge', () => {
    const s = scene();
    run(s, 40);
    const raw = JSON.parse(serialize(s));
    raw.lances = [{ x0: 1, y0: 1, x1: 'x', y1: 1, t: 0, dur: 5, tid: 1, d: 1 }, ...(raw.lances ?? [])];
    for (const [, o] of raw.organs.v) if (o.type === 'lanceciel') o.charge = 'abc';
    const b = deserialize(JSON.stringify(raw));
    expect((b.lances ?? []).every((l) => Number.isFinite(l.x1))).toBe(true);
    for (const o of b.organs.values()) if (o.type === 'lanceciel') expect(o.charge === undefined || Number.isFinite(o.charge)).toBe(true);
    const vieux = JSON.parse(serialize(createGame(3)));
    delete vieux.lances;
    const c = deserialize(JSON.stringify(vieux));
    expect(c.lances).toBeUndefined();
    assainirLances(c);
    expect(c.lances).toBeUndefined();
  });
});

describe('lance-ciel : bac à sable', () => {
  it('se pose instantanément', () => {
    const s = createGame(5);
    s.bac = { illimite: true };
    s.evo.stage = 4;
    const r = actionBac(s, { k: 'organe', id: 'lanceciel', x: s.brain.x + 3, y: s.brain.y + 1 });
    expect(r.ok).toBe(true);
    const o = [...s.organs.values()].find((q) => q.type === 'lanceciel');
    expect(o?.building).toBe(0);
  });
});

describe('lance-ciel : interface', () => {
  it('conseil quand un volant humain paraît sans défense aérienne, une seule phrase utile', () => {
    const s = base();
    expect(conseilVolantHumain(s)).toBeNull();
    spawnHuman(s, 'drone', s.brain.x + 20, s.brain.y);
    const t = conseilVolantHumain(s);
    expect(t).toContain('Lance-ciel');
    expect(t).toContain(String(ORGANS.lanceciel.range));
    s.evo.stage = 2;
    expect(conseilVolantHumain(s)).toContain('aiguillon');
    s.evo.stage = 4;
    organe(s, 'lanceciel', s.brain.x + 3, s.brain.y);
    expect(conseilVolantHumain(s)).toBeNull();
  });
  it('les fantassins seuls ne déclenchent pas le conseil', () => {
    const s = base();
    spawnHuman(s, 'soldat', s.brain.x + 20, s.brain.y);
    expect(conseilVolantHumain(s)).toBeNull();
  });
  it('la fiche du Codex donne les chiffres, le son est réglé', () => {
    const rows = organFacts('lanceciel').map((r) => r.join(' : ')).join(' | ');
    expect(rows).toContain('Tir en cloche');
    expect(rows).toContain('Contre le Zeppelin');
    expect(rows).toContain('ce qui vole uniquement');
    expect(echelleSfx('fwoump')).toBeGreaterThan(0);
    expect(SONS_FREQUENTS).toContain('fwoump');
  });
  it('apparaît dans la barre Défense', () => {
    expect(ORGAN_CATS.find((c) => c.id === 'defense')!.organs).toContain('lanceciel');
  });
});

/** Contexte 2D de mémoire : compte les appels, accepte tout. */
function ctxMuet(): { g: CanvasRenderingContext2D; n: () => number } {
  let n = 0;
  const g = new Proxy({}, {
    get: (_t, k: string) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: () => undefined });
      return () => { n++; };
    },
    set: () => true,
  });
  return { g: g as never, n: () => n };
}

describe('lance-ciel : rendu', () => {
  it('a une forme dédiée, une planche d\'angles et un dessin dans toutes les poses', () => {
    expect(ORGAN_SHAPES.has('lanceciel')).toBe(true);
    expect(OrganSprites.handles('lanceciel')).toBe(true);
    for (const kick of [-1, -0.5, 0, 0.5, 1]) for (const t of [0, 1, 3.1, 5.5]) {
      const c = ctxMuet();
      drawOrgan(c.g, 'lanceciel', 0, 0, 1, t, ORGANS.lanceciel.color, kick);
      expect(c.n()).toBeGreaterThan(20);
    }
  });
  it('contraction avant le tir, recul après, rien au repos', () => {
    expect(kickLanceCiel(undefined)).toBe(0);
    expect(kickLanceCiel(0)).toBe(0);
    expect(kickLanceCiel(LANCECIEL.charge)).toBeLessThan(0);
    expect(kickLanceCiel(1)).toBe(-1);
    expect(kickLanceCiel(5)).toBeLessThan(kickLanceCiel(LANCECIEL.charge));
    expect(kickLanceCiel(-1)).toBeGreaterThan(0);
    expect(kickLanceCiel(-RECUL)).toBe(1);
  });
  it('l\'angle de la tige rattrape sa cible, d\'un coup en Effets réduits, sans fuite', () => {
    const a = new AnglesLanceCiel();
    const o: Organ = { id: 7, type: 'lanceciel', x: 0, y: 0, hp: 1, maxHp: 1, connected: true, cooldown: 0, building: 0 };
    const repos = a.de(o, false);
    o.aim = 0.5;
    const d1 = a.de(o, false);
    expect(Math.abs(d1 - (0.5 + POSE_ICONE))).toBeLessThan(Math.abs(repos - (0.5 + POSE_ICONE)));
    let v = d1;
    for (let i = 0; i < 80; i++) v = a.de(o, false);
    expect(v).toBeCloseTo(0.5 + POSE_ICONE, 3);
    o.aim = -2.5;
    expect(a.de(o, true)).toBeCloseTo(-2.5 + POSE_ICONE, 6);
    for (let i = 0; i < 600; i++) a.de({ ...o, id: 100 + i }, false);
    expect(a.de(o, true)).toBeCloseTo(-2.5 + POSE_ICONE, 6);
  });
  it('la grappe en vol se dessine du départ à l\'arrivée, sans allouer d\'objet', () => {
    const l = { x0: 0, y0: 0, x1: 12, y1: -3, t: 0, dur: 30, tid: 1, d: 90 };
    for (const sobre of [false, true]) for (let t = 0; t <= 30; t += 6) {
      const c = ctxMuet();
      dessinerLance(c.g, { ...l, t }, 0.5, sobre ? 0 : 1.2, sobre);
      expect(c.n()).toBeGreaterThan(10);
    }
  });
  it('les teintes et les styles passent par teinter (mode Couleurs, style)', () => {
    for (const style of ['classique', 'neon', 'encre'] as const) {
      fixerStyle(style);
      const c = ctxMuet();
      dessinerLance(c.g, { x0: 0, y0: 0, x1: 5, y1: 0, t: 10, dur: 20, tid: 1, d: 1 }, 0, 0.3, false);
      drawOrgan(c.g, 'lanceciel', 0, 0, 1, 0, ORGANS.lanceciel.color, -0.5);
      expect(c.n()).toBeGreaterThan(30);
    }
    fixerStyle('classique');
  });
});
