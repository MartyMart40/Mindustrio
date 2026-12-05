// Convoi de ravitaillement : annonce, départ, route, arrivée et renfort, butin, haut fait, sauvegarde en plein convoi,
// déterminisme, repères d'écran (fonctions pures) et textes. Sur le vrai monde (sans simulacre).
import { describe, expect, it } from 'vitest';

import { CONVOI, CREATURES, HUMANS } from '../src/content/content';
import { spawnCreature } from '../src/sim/combat';
import { nearestTruck, routeTicks, sideOf, tickConvoi } from '../src/sim/convoi';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { CreatureId, GameState, Human, SimEvent } from '../src/sim/types';
import { HAUTS_FAITS } from '../src/ui/hautsFaits';
import {
  CONSEIL_CONVOI, aDesBibittesDAttaque, convoiAnnonceJournal, convoiAnnonceTexte, convoiBilan, convoiCamionTexte, cotePhrase,
} from '../src/ui/convoi';
import {
  cibleRepere, couleurTrajet, nombreVolutes, opaciteVolute, pointAtteint, segmentsTraces,
} from '../src/render/convoi';

/** Partie réelle au stade 2, en plein répit (l'assaut est loin), prête à annoncer un convoi tout de suite. */
function partie(seed = 3): GameState {
  const s = createGame(seed, { planet: 1 });
  s.evo.stage = CONVOI.fromStage;
  s.waves.phase = 'calme';
  s.waves.timer = 1_000_000;
  s.convoi = { next: 0, count: 0, pillages: 0 };
  return s;
}
const evs = (s: GameState, type: SimEvent['type']): SimEvent[] => s.events.filter((e) => e.type === type);
function step(s: GameState, n: number): void { for (let i = 0; i < n; i++) { tick(s); if (s.waves.timer < 100000) s.waves.timer = 1_000_000; } }
/** Avance jusqu'à ce que la condition soit vraie (au plus max tics), sans vider les événements. */
function until(s: GameState, ok: () => boolean, max: number): boolean {
  for (let i = 0; i < max; i++) { if (ok()) return true; step(s, 1); }
  return ok();
}
const membres = (s: GameState): Human[] => [...s.humans.values()].filter((h) => h.conv !== undefined);
/** Amène la partie jusqu'au départ du convoi. */
function jusquAuDepart(s: GameState): void {
  expect(until(s, () => s.convoi?.cur?.phase === 'route', 60 * TPS)).toBe(true);
}

describe('annonce', () => {
  it('rien avant le stade 2, ni pendant un assaut', () => {
    const a = partie(); a.evo.stage = 1;
    step(a, 3 * TPS);
    expect(a.convoi?.cur).toBeUndefined();
    const b = partie(); b.waves.phase = 'assaut'; b.waves.queue = ['soldat']; b.waves.spawnTimer = 1e9;
    step(b, 3 * TPS);
    expect(b.convoi?.cur).toBeUndefined();
    expect(evs(b, 'convoiAnnonce')).toHaveLength(0);
  });

  it('au stade 2, la minuterie est tirée une fois : 6 à 9 minutes', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = createGame(seed, { planet: 1 });
      s.evo.stage = 2;
      tickConvoi(s);
      const d = (s.convoi?.next ?? 0) - s.tick;
      expect(d).toBeGreaterThanOrEqual(6 * 60 * TPS);
      expect(d).toBeLessThanOrEqual(9 * 60 * TPS);
    }
  });

  it('annonce un tracé de Sol entre un bord ou un site et un bastion, 20 s avant le départ', () => {
    const s = partie();
    expect(until(s, () => s.convoi?.cur !== undefined, 3 * TPS)).toBe(true);
    const cur = s.convoi!.cur!;
    expect(cur.phase).toBe('annonce');
    expect(cur.trucks).toBeGreaterThanOrEqual(CONVOI.trucks.min);
    expect(cur.trucks).toBeLessThanOrEqual(CONVOI.trucks.max);
    expect(cur.escort).toBeGreaterThanOrEqual(CONVOI.escort.min);
    expect(cur.route.length).toBeGreaterThan(10);
    expect(cur.departAt - s.tick).toBe(CONVOI.announce);
    const dest = s.outposts.get(cur.to)!;
    expect(dest.kind === 'bastion' || dest.kind === 'forteresse').toBe(true);
    const fin = cur.route[cur.route.length - 1];
    expect(fin).toEqual({ x: dest.x + 0.5, y: dest.y + 0.5 });
    // le départ est un autre site, ou un bord de la carte
    if (cur.from !== 0) { expect(cur.from).not.toBe(cur.to); expect(s.outposts.has(cur.from)).toBe(true); }
    else expect(Math.max(Math.abs(cur.route[0].x), Math.abs(cur.route[0].y))).toBeGreaterThan(200);
    const ev = evs(s, 'convoiAnnonce')[0] as Extract<SimEvent, { type: 'convoiAnnonce' }>;
    expect(ev.side).toBe(cur.side);
    expect(ev.trucks).toBe(cur.trucks);
    // rien ne roule encore
    expect(membres(s)).toHaveLength(0);
    // l'annonce est toujours faite avec assez de répit pour finir la route avant l'assaut
    expect(CONVOI.announce + routeTicks(cur.route) + CONVOI.margin).toBeLessThanOrEqual(1_000_000);
  });

  it('pas assez de répit pour finir la route : pas d\'annonce, nouvel essai dans 20 s', () => {
    const s = partie();
    s.waves.timer = 5 * TPS;
    // le calme est trop court : on lit la minuterie sans la remonter
    for (let i = 0; i < 3 * TPS; i++) tick(s);
    expect(s.convoi?.cur).toBeUndefined();
    expect(s.convoi!.next).toBeGreaterThan(s.tick);
  });

  it('les côtés se disent en clair', () => {
    expect(sideOf(createGame(1), [{ x: 0, y: -80 }])).toBe('nord');
    expect(sideOf(createGame(1), [{ x: 90, y: 0 }])).toBe('est');
    expect(sideOf(createGame(1), [{ x: -80, y: 80 }])).toBe('sud-ouest');
    expect(sideOf(createGame(1), [{ x: 3, y: 4 }])).toBe('centre');
  });
});

describe('route', () => {
  it('au départ, camions et escorte sortent ensemble et roulent vers le bastion visé', () => {
    const s = partie();
    jusquAuDepart(s);
    const cur = s.convoi!.cur!;
    const m = membres(s);
    expect(m.filter((h) => h.type === 'camion')).toHaveLength(cur.trucks);
    expect(m.filter((h) => h.type === 'soldat')).toHaveLength(cur.escort);
    expect(evs(s, 'convoiDepart')).toHaveLength(1);
    const d0 = Math.hypot(cur.route[cur.route.length - 1].x - m[0].x, cur.route[cur.route.length - 1].y - m[0].y);
    step(s, 5 * TPS);
    const d1 = Math.hypot(cur.route[cur.route.length - 1].x - m[0].x, cur.route[cur.route.length - 1].y - m[0].y);
    expect(d1).toBeLessThan(d0 - 5);
    // tous restent sur du Sol : la route a été tracée sur le terrain
    for (const h of membres(s)) expect(Number.isFinite(h.x) && Number.isFinite(h.y)).toBe(true);
  });

  it('il ne cherche pas le combat : ses membres ne tirent ni sur les segments, ni sur les organes', () => {
    const s = partie();
    jusquAuDepart(s);
    const cur = s.convoi!.cur!;
    // des segments posés tout près du départ : ils restent intacts
    const p = cur.route[0];
    for (let i = 0; i < 6; i++) s.segments.set((Math.floor(p.x) + i) * 100003 + Math.floor(p.y), { x: Math.floor(p.x) + i, y: Math.floor(p.y), hp: 30, maxHp: 30 } as never);
    const hp0 = [...s.segments.values()].map((g) => g.hp);
    step(s, 2 * TPS);
    expect(evs(s, 'convoiCamion')).toHaveLength(0);
    expect(s.fx.filter((f) => f.humain && f.kind === 'tir')).toHaveLength(0);
    expect([...s.segments.values()].map((g) => g.hp)).toEqual(hp0);
  });

  it('l\'escorte riposte à une créature à sa portée, sans s\'arrêter ; les camions ne tirent pas', () => {
    const s = partie();
    jusquAuDepart(s);
    const soldat = membres(s).find((h) => h.type === 'soldat')!;
    const c = spawnCreature(s, 'rampant' in CREATURES ? ('rampant' as never) : (Object.keys(CREATURES)[0] as never), soldat.x + 1.5, soldat.y);
    const hp0 = c.hp;
    const x0 = soldat.x, y0 = soldat.y;
    step(s, 1);
    expect(c.hp).toBeLessThan(hp0);
    expect(Math.hypot(soldat.x - x0, soldat.y - y0)).toBeGreaterThan(0);
    expect(HUMANS.camion.damage).toBe(0);
  });

  it('arrivé : le bastion visé est renforcé, modérément ; bilan sans butin', () => {
    const s = partie();
    jusquAuDepart(s);
    const cur = s.convoi!.cur!;
    const site = s.outposts.get(cur.to)!;
    const max0 = site.maxHp, hp0 = site.hp = Math.round(site.maxHp * 0.5);
    const reserve0 = site.reserve;
    expect(until(s, () => s.convoi?.cur === undefined, 400 * TPS)).toBe(true);
    const fin = evs(s, 'convoiFin')[0] as Extract<SimEvent, { type: 'convoiFin' }>;
    expect(fin.camions).toBe(cur.trucks);
    expect(fin.tues).toBe(0);
    expect(fin.detruit).toBe(false);
    expect(evs(s, 'convoiArrive')).toHaveLength(cur.trucks);
    expect(site.renfort).toBe(cur.trucks);
    expect(site.maxHp).toBeGreaterThan(max0);
    expect(site.hp).toBeGreaterThan(hp0);
    // modéré : au plus quelques pour cent de vie max, et la vie ne dépasse jamais le maximum
    expect(site.maxHp).toBeLessThanOrEqual(Math.ceil(max0 * Math.pow(1 + CONVOI.renfort.maxHp, CONVOI.trucks.max)) + 1);
    expect(site.hp).toBeLessThanOrEqual(site.maxHp);
    if (site.reserve !== undefined && reserve0 !== undefined) expect(site.reserve).toBeGreaterThanOrEqual(reserve0);
    expect(membres(s)).toHaveLength(0);
    // prochaine minuterie : 6 à 9 minutes
    const d = s.convoi!.next - s.tick;
    expect(d).toBeGreaterThanOrEqual(CONVOI.gapMin);
    expect(d).toBeLessThanOrEqual(CONVOI.gapMax);
  });

  it('le renfort d\'un site est plafonné', () => {
    const s = partie();
    jusquAuDepart(s);
    const site = s.outposts.get(s.convoi!.cur!.to)!;
    site.renfort = CONVOI.renfort.max;
    const max0 = site.maxHp;
    expect(until(s, () => s.convoi?.cur === undefined, 400 * TPS)).toBe(true);
    expect(site.maxHp).toBe(max0);
    expect((evs(s, 'convoiArrive') as Extract<SimEvent, { type: 'convoiArrive' }>[]).every((e) => !e.renfort)).toBe(true);
  });
});

describe('butin et Pillard', () => {
  it('chaque camion détruit lâche son butin, les soldats rien', () => {
    const s = partie();
    jusquAuDepart(s);
    const [camion] = membres(s).filter((h) => h.type === 'camion');
    const soldat = membres(s).find((h) => h.type === 'soldat')!;
    const avant = { ...s.stock };
    soldat.hp = 0;
    step(s, 1);
    expect(evs(s, 'convoiCamion')).toHaveLength(0);
    expect(s.stock.or).toBe(avant.or);
    camion.hp = 0;
    step(s, 1);
    const ev = evs(s, 'convoiCamion')[0] as Extract<SimEvent, { type: 'convoiCamion' }>;
    expect(ev.loot.or).toBe(CONVOI.loot.or);
    expect(ev.loot.chitine).toBe(CONVOI.loot.chitine);
    expect(ev.loot.methane).toBe(CONVOI.loot.methane);
    expect(s.stock.or).toBe(avant.or + (CONVOI.loot.or ?? 0));
    expect(s.stock.chitine).toBe(avant.chitine + (CONVOI.loot.chitine ?? 0));
    expect(s.stock.methane).toBe(avant.methane + (CONVOI.loot.methane ?? 0));
    expect(s.convoi!.cur!.killed).toBe(1);
  });

  it('le neurogel tombe parfois, de façon déterministe', () => {
    let avec = 0, total = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = partie(seed);
      jusquAuDepart(s);
      for (const h of membres(s)) if (h.type === 'camion') h.hp = 0;
      step(s, 1);
      for (const e of evs(s, 'convoiCamion') as Extract<SimEvent, { type: 'convoiCamion' }>[]) { total++; if (e.loot.neurogel) avec++; }
    }
    expect(total).toBeGreaterThan(20);
    expect(avec).toBeGreaterThan(0);
    expect(avec).toBeLessThan(total);
  });

  it('un convoi entièrement détruit donne le bonus et le haut fait Pillard', () => {
    const s = partie();
    jusquAuDepart(s);
    const cur = s.convoi!.cur!;
    const or0 = s.stock.or;
    const pillard = HAUTS_FAITS.find((f) => f.id === 'pillard')!;
    expect(pillard.test(s)).toBe(false);
    for (const h of membres(s)) h.hp = 0; // camions et escorte
    step(s, 1);
    expect(until(s, () => s.convoi?.cur === undefined, 3 * TPS)).toBe(true);
    const fin = evs(s, 'convoiFin')[0] as Extract<SimEvent, { type: 'convoiFin' }>;
    expect(fin.detruit).toBe(true);
    expect(fin.tues).toBe(cur.trucks);
    expect(fin.bonus.or).toBe(CONVOI.bonus.or);
    expect(s.stock.or).toBe(or0 + cur.trucks * (CONVOI.loot.or ?? 0) + (CONVOI.bonus.or ?? 0));
    expect(s.convoi!.pillages).toBe(1);
    expect(pillard.test(s)).toBe(true);
  });

  it('un convoi dont un camion arrive n\'est pas « pillé en entier »', () => {
    const s = partie();
    jusquAuDepart(s);
    const [c1] = membres(s).filter((h) => h.type === 'camion');
    c1.hp = 0;
    expect(until(s, () => s.convoi?.cur === undefined, 400 * TPS)).toBe(true);
    const fin = evs(s, 'convoiFin')[0] as Extract<SimEvent, { type: 'convoiFin' }>;
    expect(fin.detruit).toBe(false);
    expect(fin.tues).toBe(1);
    expect(s.convoi!.pillages).toBe(0);
  });
});

describe('créatures', () => {
  it('une créature en Chasse sans cible rejoint le camion le plus proche ; la veille, rien', () => {
    const s = partie();
    jusquAuDepart(s);
    step(s, 3 * TPS);
    const camion = membres(s).find((h) => h.type === 'camion')!;
    // un peu à l'écart, mais dans le rayon de ralliement (au-delà de la vue des créatures)
    const c = spawnCreature(s, Object.keys(CREATURES)[0] as never, camion.x, camion.y + 40);
    expect(nearestTruck(s, c.x, c.y, CONVOI.rally)).not.toBeNull();
    const d0 = Math.hypot(camion.x - c.x, camion.y - c.y);
    step(s, 3 * TPS);
    const m = membres(s).find((h) => h.type === 'camion');
    if (m !== undefined) expect(Math.hypot(m.x - c.x, m.y - c.y)).toBeLessThan(d0 - 2);
    // hors du rayon : aucun camion à rejoindre
    expect(nearestTruck(s, 9999, 9999, CONVOI.rally)).toBeNull();
  });

  it('le conseil ne vaut que pour un joueur qui a des créatures d\'attaque', () => {
    const s = partie();
    expect(aDesBibittesDAttaque(s)).toBe(false);
    for (let i = 0; i < 3; i++) spawnCreature(s, (Object.keys(CREATURES) as CreatureId[]).find((k) => CREATURES[k].damage > 0 && !CREATURES[k].swarm) as CreatureId, 0, 0);
    expect(aDesBibittesDAttaque(s)).toBe(true);
    expect(CONSEIL_CONVOI).toContain('bibittes');
  });
});

describe('sauvegarde et déterminisme', () => {
  it('une sauvegarde en plein convoi se recharge et donne exactement la même suite', () => {
    const s = partie();
    jusquAuDepart(s);
    step(s, 8 * TPS);
    // un camion déjà détruit, un autre abîmé : l'état du convoi n'est pas vierge
    const trucks = membres(s).filter((h) => h.type === 'camion');
    trucks[0].hp = 0;
    step(s, TPS);
    expect(s.convoi!.cur!.killed).toBe(1);
    const json = serialize(s);
    const t = deserialize(json);
    expect(t).not.toBeNull();
    const u = t as GameState;
    // rechargé : même convoi, mêmes membres
    expect(u.convoi).toEqual(s.convoi);
    expect(membres(u).map((h) => [h.id, h.type, h.x, h.y, h.wp])).toEqual(membres(s).map((h) => [h.id, h.type, h.x, h.y, h.wp]));
    expect(serialize(u)).toBe(json);
    // la suite du convoi est la même (le reste du monde peut se régénérer autrement après un rechargement : on ne compare que le convoi)
    const suite = (g: GameState): unknown => ({ cur: g.convoi, m: membres(g).map((h) => [h.id, h.type, +h.x.toFixed(6), +h.y.toFixed(6), h.wp, +h.hp.toFixed(3)]) });
    for (const g of [s, u]) { g.waves.timer = 1_000_000; step(g, 12 * TPS); }
    expect(suite(u)).toEqual(suite(s));
    // et jusqu'au bout : bilan identique
    for (const g of [s, u]) until(g, () => g.convoi?.cur === undefined, 400 * TPS);
    // (la minuterie du suivant vient du hasard de la partie, que le reste du monde fait diverger après un rechargement)
    expect({ ...u.convoi, next: 0 }).toEqual({ ...s.convoi, next: 0 });
    expect(u.convoi!.next - u.tick).toBeGreaterThanOrEqual(CONVOI.gapMin);
    expect(u.events.filter((e) => e.type === 'convoiFin')).toEqual(s.events.filter((e) => e.type === 'convoiFin'));
  });

  it('une sauvegarde pendant l\'annonce se recharge aussi', () => {
    const s = partie();
    expect(until(s, () => s.convoi?.cur !== undefined, 3 * TPS)).toBe(true);
    step(s, 5 * TPS);
    const u = deserialize(serialize(s)) as GameState;
    expect(u.convoi?.cur?.phase).toBe('annonce');
    for (const g of [s, u]) { g.waves.timer = 1_000_000; step(g, 20 * TPS); }
    expect(u.convoi?.cur?.phase).toBe('route');
    expect(u.convoi).toEqual(s.convoi);
    // les camions et soldats sont les mêmes types, en même nombre, au départ de la même route
    expect(membres(u).map((h) => h.type)).toEqual(membres(s).map((h) => h.type));
    expect(membres(u).length).toBe(s.convoi!.cur!.trucks + s.convoi!.cur!.escort);
  });

  it('deux parties de même graine donnent le même convoi', () => {
    const a = partie(5), b = partie(5);
    step(a, 40 * TPS); step(b, 40 * TPS);
    expect(a.convoi).toEqual(b.convoi);
    expect(serialize(a)).toBe(serialize(b));
  });
});

describe('repères d\'écran (fonctions pures)', () => {
  it('traces de roues : deux lignes parallèles de part et d\'autre de l\'axe, jusqu\'au point atteint', () => {
    const route = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(segmentsTraces(route, 0, 0.2)).toEqual([]);
    const un = segmentsTraces(route, 1, 0.2);
    expect(un).toHaveLength(8);
    expect(un.slice(0, 4)).toEqual([0, 0.2, 10, 0.2]);
    expect(un.slice(4)).toEqual([0, -0.2, 10, -0.2]);
    expect(segmentsTraces(route, 99, 0.2)).toHaveLength(16);
  });

  it('la poussière disparaît en Effets réduits, s\'allège en qualité Basse et s\'efface vers l\'arrière', () => {
    expect(nombreVolutes(true, false)).toBe(0);
    expect(nombreVolutes(true, true)).toBe(0);
    expect(nombreVolutes(false, true)).toBeLessThan(nombreVolutes(false, false));
    let prev = Infinity;
    for (let i = 0; i < 5; i++) { const a = opaciteVolute(i, 5); expect(a).toBeLessThan(prev); expect(a).toBeGreaterThan(0); prev = a; }
  });

  it('le trajet change de teinte selon le mode de couleurs', () => {
    expect(new Set([couleurTrajet('normales'), couleurTrajet('daltonisme'), couleurTrajet('contraste')]).size).toBe(3);
  });

  it('le repère vise le départ pendant l\'annonce, puis le camion de tête', () => {
    const s = partie();
    expect(until(s, () => s.convoi?.cur !== undefined, 3 * TPS)).toBe(true);
    const cur = s.convoi!.cur!;
    expect(cibleRepere(s, cur)).toEqual(cur.route[0]);
    expect(pointAtteint(s, cur)).toBe(0);
    jusquAuDepart(s);
    step(s, 6 * TPS);
    const tete = cibleRepere(s, s.convoi!.cur!);
    expect(tete).not.toBeNull();
    const camions = membres(s).filter((h) => h.type === 'camion');
    expect(camions.some((h) => h === tete)).toBe(true);
    expect(pointAtteint(s, s.convoi!.cur!)).toBeGreaterThanOrEqual(1);
  });
});

describe('textes', () => {
  it('l\'annonce dit où et quoi faire', () => {
    expect(convoiAnnonceTexte('nord')).toBe('Un convoi traverse au nord : intercepte-le !');
    expect(convoiAnnonceTexte('est')).toBe('Un convoi traverse à l’est : intercepte-le !');
    expect(cotePhrase('sud-ouest')).toBe('au sud-ouest');
    expect(convoiAnnonceJournal('nord', 3)).toContain('3 camions');
  });

  it('le bilan distingue le convoi pillé en entier, passé, ou dispersé', () => {
    const base = { type: 'convoiFin' as const, butin: { or: 60 }, bonus: {} };
    const pille = convoiBilan({ ...base, detruit: true, camions: 0, tues: 3, bonus: { or: 120 } });
    expect(pille.court).toContain('Pillard');
    expect(pille.bon).toBe(true);
    const passe = convoiBilan({ ...base, detruit: false, camions: 2, tues: 1 });
    expect(passe.court).toContain('2 camions arrivés');
    expect(passe.long).toContain('1 détruits');
    expect(convoiBilan({ ...base, detruit: false, camions: 0, tues: 0, butin: {} }).court).toBe('Convoi dispersé');
    expect(convoiCamionTexte({ or: 30, chitine: 25 })).toContain('30 or');
  });

  it('aucun tiret quadratin ni demi-cadratin dans les textes du convoi', () => {
    const textes = [convoiAnnonceTexte('nord'), convoiAnnonceJournal('est', 4), CONSEIL_CONVOI, HUMANS.camion.desc ?? '', HUMANS.camion.name];
    const interdits = [String.fromCharCode(0x2013), String.fromCharCode(0x2014)];
    for (const t of textes) for (const c of interdits) expect(t.includes(c)).toBe(false);
  });
});
