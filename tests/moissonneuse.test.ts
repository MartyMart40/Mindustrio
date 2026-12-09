// Moissonneuse-trancheuse : boss d'épreuve du réseau (calendrier, branches fragiles, coupes plafonnées, surchauffe, blindage, départ, réparation, sauvegarde,
// déterminisme, interface), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { branchesFragiles, damageSegment, startGrowth } from '../src/sim/tentacles';
import { TPS, tkey } from '../src/sim/types';
import type { GameState, Human, Organ, SimEvent } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { bossAnnonce, bossArrivee, bossBarre, bossChute, bossConseil, bossConseilReseau, bossProchain, bossResume, branchesFragilesIndice, preavisBoss } from '../src/ui/boss';

const M = BOSS.moissonneuse;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 1): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9; // aucun assaut ne vient troubler l'essai
  s.stock.biomasse = 5000;
  return s;
}
function run(s: GameState, n: number, ev?: SimEvent[]): void {
  for (let i = 0; i < n; i++) {
    tick(s);
    if (ev !== undefined) for (const e of s.events) ev.push(e);
    s.events.length = 0;
  }
}
/** Pousse un tentacule du cerveau (ou d'un segment) vers un point et attend la fin de la pousse. */
function pousse(s: GameState, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const r = startGrowth(s, from, to);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  for (let i = 0; i < 4000 && s.growth.length > 0; i++) tick(s);
  expect(s.growth.length).toBe(0);
}
/** Un organe fini et relié, posé sur une tuile donnée. */
function organe(s: GameState, x: number, y: number): Organ {
  const o: Organ = { id: s.nextId++, type: 'epine', x, y, hp: 120, maxHp: 120, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
/** Un réseau en T : tronc vers l'est du cerveau, puis un bras qui monte, avec deux organes au bout. */
function reseau(s: GameState): { tronc: { x: number; y: number }; bout: { x: number; y: number } } {
  const bx = s.brain.x + 1, by = s.brain.y;
  pousse(s, { x: bx, y: by }, { x: bx + 14, y: by });
  pousse(s, { x: bx + 14, y: by }, { x: bx + 14, y: by - 8 });
  const bout = { x: bx + 14, y: by - 8 };
  organe(s, bout.x + 1, bout.y); organe(s, bout.x - 1, bout.y); organe(s, bx + 14, by - 4);
  return { tronc: { x: bx + 7, y: by }, bout };
}
/** Une Moissonneuse posée à `d` tuiles du point donné, seule. */
function moisson(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'moissonneuse', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}

describe('Moissonneuse-trancheuse : calendrier', () => {
  it('assaut 11 de la planète 1, assaut 13 de la planète 2, jamais ailleurs', () => {
    expect(M.assauts).toEqual({ 1: 11, 2: 13 });
    for (const [p, n] of [[1, 11], [2, 13]]) expect(bossOf(p, n, 3, true), 'planète ' + p).toBe('moissonneuse');
    for (const p of [1, 2, 3, 4, 5, 8]) for (let n = 1; n <= 80; n++) if (M.assauts[p] !== n) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).not.toBe('moissonneuse');
  });
  it('jamais deux boss de suite sur les planètes 1 et 2, au stade 3 comme au stade 4 (le Mécha anticipé une fois venu)', () => {
    for (const p of [1, 2]) for (const stade of [3, 4]) {
      for (let n = 1; n < 40; n++) {
        const a = bossOf(p, n, stade, true), b = bossOf(p, n + 1, stade, true);
        expect(a !== null && b !== null, 'P' + p + ' stade ' + stade + ' assauts ' + n + ' et ' + (n + 1) + ' : ' + a + ', ' + b).toBe(false);
      }
      // le Mécha anticipé (pas encore venu) ne tombe jamais à côté d'un boss prévu d'avance
      for (let n = 11; n < 40; n++) if (bossOf(p, n, stade, false) === 'mecha' && n % 10 !== 0) {
        expect(bossOf(p, n - 1), 'P' + p + ' avant ' + n).not.toBe('moissonneuse');
        expect(bossOf(p, n + 1), 'P' + p + ' après ' + n).not.toBe('moissonneuse');
      }
    }
  });
  it('ne prend pas la place du Rouleau (5), du Gyrodyne (8), du Croiseur (15 dès la planète 3, 20) ni du Mécha', () => {
    expect(bossOf(1, 5, 3, true)).toBe('rouleau');
    expect(bossOf(2, 8, 3, true)).toBe('gyrodyne');
    expect(bossOf(3, 15, 3, true)).toBe('croiseur');
    for (const p of [1, 2]) expect(bossOf(p, 20, 3, true)).toBe('croiseur');
    // le Mécha anticipé attend s'il tomberait juste avant ou après elle
    expect(bossOf(1, 12, 4, false)).toBeNull();
    expect(bossOf(1, 13, 4, false)).toBe('mecha');
    expect(bossOf(2, 11, 4, false)).toBe('mecha');
    expect(bossOf(2, 12, 4, false)).toBeNull();
    expect(bossOf(2, 14, 4, false)).toBeNull();
    expect(bossOf(2, 15, 4, false)).toBe('mecha');
  });
  it('c’est un boss, au sol, sans arme, dont la récompense est versée à sa chute', () => {
    expect(HUMANS.moissonneuse.boss).toBe(true);
    expect(HUMANS.moissonneuse.flying).toBe(false);
    expect(HUMANS.moissonneuse.damage).toBe(0);
    expect(BOSS.reward.moissonneuse.or).toBeGreaterThan(0);
  });
});

describe('Moissonneuse-trancheuse : branches fragiles', () => {
  it('le bras unique qui nourrit des organes est la branche la plus grave', () => {
    const s = partie();
    const { bout } = reseau(s);
    const f = branchesFragiles(s, null, 5, M.distMin);
    expect(f.length).toBeGreaterThan(0);
    expect(f[0].organes).toBeGreaterThanOrEqual(3);
    expect(f[0].redondante).toBe(false);
    expect(f[0].segments).toBeGreaterThan(5);
    // un segment du bout porte moins d'organes que le haut du tronc
    const fin = branchesFragiles(s, null, 999, 0).find((b) => b.x === bout.x && b.y === bout.y);
    expect(fin === undefined || fin.organes <= f[0].organes).toBe(true);
  });
  it('un second tentacule qui touche la branche la rend redondante', () => {
    const s = partie();
    const { bout } = reseau(s);
    const avant = branchesFragiles(s, null, 5, M.distMin, 99);
    expect(avant.filter((b) => !b.redondante).length).toBe(avant.length);
    // une boucle : un second tentacule du cerveau qui rejoint le bout du bras par l'autre côté
    pousse(s, { x: s.brain.x + 1, y: s.brain.y }, { x: s.brain.x + 1, y: s.brain.y - 8 });
    pousse(s, { x: s.brain.x + 1, y: s.brain.y - 8 }, { x: bout.x - 1, y: bout.y });
    const apres = branchesFragiles(s, null, 999, 0, 99);
    expect(apres.length).toBeGreaterThan(0);
    const redond = apres.filter((b) => b.redondante);
    // la coupe d'une branche redondante ne prive effectivement presque personne de lien
    for (const r of redond) {
      const t = deserialize(serialize(s));
      const n0 = [...t.segments.values()].filter((x) => x.connected).length;
      damageSegment(t, r.key, 1e9);
      run(t, 3);
      expect(n0 - [...t.segments.values()].filter((x) => x.connected).length).toBeLessThan(4);
    }
  });
  it('déterministe : même état, même liste', () => {
    const a = partie(); reseau(a);
    const b = partie(); reseau(b);
    expect(JSON.stringify(branchesFragiles(a, { x: 30, y: 4 }, 20, M.distMin))).toBe(JSON.stringify(branchesFragiles(b, { x: 30, y: 4 }, 20, M.distMin)));
  });
});

describe('Moissonneuse-trancheuse : coupes', () => {
  it('arrive en chasse, avec ses minuteries et son temps de combat', () => {
    const s = partie();
    const h = spawnHuman(s, 'moissonneuse', 70.5, 0.5);
    expect(h.cd3).toBe(0);
    expect(h.cdn).toBe(M.tenue);
    expect(h.goal).toBe(-1);
    expect(s.events.some((e) => e.type === 'bossArrive' && e.boss === 'moissonneuse')).toBe(true);
  });
  it('vise une branche, la tranche, et ne touche ni au cerveau ni aux organes', () => {
    const s = partie();
    reseau(s);
    const organes = [...s.organs.values()].map((o) => o.hp);
    const cerveau = s.brain.hp;
    const n0 = s.segments.size;
    const h = moisson(s, s.brain.x + 22, s.brain.y + 4);
    const ev: SimEvent[] = [];
    run(s, 40 * TPS, ev);
    expect(ev.some((e) => e.type === 'moissonVise')).toBe(true);
    const coupes = ev.filter((e) => e.type === 'moissonCoupe').length;
    expect(coupes).toBeGreaterThanOrEqual(1);
    expect(s.brain.hp).toBe(cerveau);
    expect(s.organs.size).toBe(organes.length); // aucun organe détruit
    expect(s.segments.size).toBeLessThan(n0 + 1);
    expect(h.drops).toBeGreaterThanOrEqual(1);
  });
  it('au plus coupesMinute coupes par minute, et une surchauffe de la scie après chaque série', () => {
    const s = partie();
    // un grand réseau : beaucoup de branches à trancher
    const bx = s.brain.x + 1, by = s.brain.y;
    pousse(s, { x: bx, y: by }, { x: bx + 14, y: by });
    for (let k = 3; k <= 12; k += 3) { pousse(s, { x: bx + k, y: by }, { x: bx + k, y: by - 7 }); organe(s, bx + k + 1, by - 7); pousse(s, { x: bx + k, y: by }, { x: bx + k, y: by + 7 }); organe(s, bx + k + 1, by + 7); }
    const h = moisson(s, s.brain.x + 16, s.brain.y);
    const ev: SimEvent[] = [];
    let vues = 0;
    for (let i = 0; i < 59 * TPS; i++) { tick(s); for (const e of s.events) ev.push(e); s.events.length = 0; h.hp = h.maxHp; h.hp0 = h.maxHp; if (h.cd3 === 2) vues++; }
    const coupes = ev.filter((e) => e.type === 'moissonCoupe').length;
    expect(coupes).toBeLessThanOrEqual(M.coupesMinute);
    expect(coupes).toBeGreaterThanOrEqual(M.serie);
    expect(ev.some((e) => e.type === 'moissonSurchauffe')).toBe(true);
    expect(vues).toBeGreaterThan(0);
  });
  it('à la surchauffe elle est immobile et subit ouvert fois les dégâts', () => {
    const s = partie();
    const h = moisson(s, s.brain.x + 30, s.brain.y + 5);
    run(s, 2);
    h.cd3 = 2; h.cd2 = 5 * TPS;
    const x0 = h.x, y0 = h.y;
    const v0 = h.hp;
    h.hp -= 100;
    run(s, 1);
    expect(v0 - h.hp).toBeCloseTo(100 * M.ouvert, 0);
    run(s, 2 * TPS);
    expect(Math.hypot(h.x - x0, h.y - y0)).toBeLessThan(0.5);
    // la surchauffe finie, elle repart en chasse
    h.cd2 = 1;
    run(s, 3);
    expect(h.cd3).toBe(0);
  });
  it('hors surchauffe, un coup isolé passe en entier', () => {
    const s = partie();
    const h = moisson(s, s.brain.x + 30, s.brain.y + 5);
    run(s, 2);
    const v0 = h.hp;
    h.hp -= 100;
    run(s, 1);
    expect(v0 - h.hp).toBeGreaterThan(95);
    expect(v0 - h.hp).toBeLessThan(105);
  });
});

describe('Moissonneuse-trancheuse : blindage', () => {
  it('un feu soutenu ne lui fait pas perdre plus de plafond * vie max par seconde', () => {
    const s = partie();
    const h = moisson(s, s.brain.x + 40, s.brain.y);
    run(s, 2);
    const v0 = h.hp;
    for (let i = 0; i < 10 * TPS; i++) { h.hp -= 600; tick(s); s.events.length = 0; h.cd3 = 0; }
    const perdu = v0 - h.hp;
    expect(perdu).toBeLessThan(h.maxHp * M.plafond * (10 + M.banque) + 5);
    expect(perdu).toBeGreaterThan(h.maxHp * M.plafond * 9);
  });
});

describe('Moissonneuse-trancheuse : départ et chute', () => {
  it('au bout de BOSS.moissonneuse.tenue tics près du cerveau elle repart, sans butin ni défaite', () => {
    const s = partie();
    const h = moisson(s, s.brain.x + 20, s.brain.y);
    const or0 = s.stock.or ?? 0;
    let repart = -1;
    for (let i = 0; i < M.tenue + 40 * TPS && s.humans.has(h.id); i++) {
      tick(s);
      for (const e of s.events) if (e.type === 'bossRepart' && repart < 0) repart = i;
      s.events.length = 0;
      h.hp = h.maxHp; h.hp0 = h.maxHp; h.ttl = 1e9;
    }
    expect(repart).toBeGreaterThan(M.tenue - 3 * TPS);
    expect(repart).toBeLessThan(M.tenue + 3 * TPS);
    expect(s.humans.has(h.id)).toBe(false);
    expect(s.gameOver).toBeFalsy();
    expect((s.bossSlain ?? []).includes('moissonneuse')).toBe(false);
    expect(s.stock.or ?? 0).toBe(or0);
  });
  it('abattue, elle verse sa récompense et compte dans les boss terrassés', () => {
    const s = partie();
    const h = moisson(s, s.brain.x + 20, s.brain.y);
    h.hp = 0; h.hp0 = 0;
    run(s, 2);
    expect((s.bossSlain ?? []).includes('moissonneuse')).toBe(true);
    expect(s.humans.has(h.id)).toBe(false);
  });
  it('elle ne cause pas de défaite à elle seule : le cerveau reste intact pendant un long combat', () => {
    const s = partie();
    reseau(s);
    const h = moisson(s, s.brain.x + 22, s.brain.y + 4);
    const cerveau = s.brain.hp;
    for (let i = 0; i < 100 * TPS; i++) { tick(s); s.events.length = 0; h.hp = h.maxHp; h.hp0 = h.maxHp; h.ttl = 1e9; }
    expect(s.brain.hp).toBe(cerveau);
    expect(s.gameOver).toBeFalsy();
  });
});

describe('Moissonneuse-trancheuse : réparation', () => {
  it('une branche coupée n’est pas perdue : la cicatrisation la rebranche quand la Moissonneuse est partie', () => {
    const s = partie();
    const { tronc } = reseau(s);
    const avant = [...s.segments.values()].filter((x) => x.connected).length;
    // coupe nette du tronc par la scie
    const h = moisson(s, s.brain.x + 40, s.brain.y);
    h.hp = 0; h.hp0 = 0;
    run(s, 2);
    s.waves.timer = 1e9;
    const k = tkey(tronc.x, tronc.y);
    const sg = s.segments.get(k);
    expect(sg).toBeDefined();
    // on coupe à la main, comme la scie : tout l'aval devient orphelin
    s.segments.get(k)!.hp = 0;
    const orphelins0 = [...s.segments.values()].filter((x) => !x.connected).length;
    expect(orphelins0).toBe(0);
    run(s, 1);
    // (le segment coupé reste un segment : on le retire pour de bon)
    s.segments.delete(k);
    s.dirty = true;
    run(s, 2);
    run(s, 40 * TPS);
    const apres = [...s.segments.values()].filter((x) => x.connected).length;
    expect(apres).toBeGreaterThan(avant - 12);
  });
});

describe('Moissonneuse-trancheuse : sauvegarde et déterminisme', () => {
  it('sa phase et ses minuteries traversent une sauvegarde, qui se relit à l’identique', () => {
    const s = partie();
    reseau(s);
    const h = moisson(s, s.brain.x + 22, s.brain.y + 4);
    run(s, 12 * TPS);
    const t = deserialize(serialize(s));
    const h2 = t.humans.get(h.id);
    const champs = (x: Human | undefined) => x && { cd2: x.cd2, cd3: x.cd3, cdn: x.cdn, cdp: x.cdp, goal: x.goal, drops: x.drops, bombs: x.bombs, sx: x.sx, sy: x.sy, st: x.st, bq: x.bq, x: x.x };
    expect(champs(h2)).toEqual(champs(h));
    expect(serialize(t)).toBe(serialize(s));
    run(s, 4 * TPS); run(t, 4 * TPS);
    expect(serialize(t)).toBe(serialize(s));
  });
  it('deux parties de même graine donnent le même état', () => {
    const play = (): string => { const s = partie(9); reseau(s); moisson(s, s.brain.x + 24, s.brain.y + 3); run(s, 40 * TPS); return serialize(s); };
    expect(play()).toBe(play());
  });
});

describe('Moissonneuse-trancheuse : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    const textes = [bossAnnonce('moissonneuse', 11), bossResume('moissonneuse'), bossConseil('moissonneuse'), bossArrivee('moissonneuse'), bossChute('moissonneuse', BOSS.reward.moissonneuse), HUMANS.moissonneuse.name, HUMANS.moissonneuse.desc ?? ''];
    for (const t of textes) { expect(t.length).toBeGreaterThan(5); expect(t).not.toMatch(TIRET); expect(t).not.toContain('case'); }
    expect(bossAnnonce('moissonneuse', 11)).toContain('Épreuve');
    expect(bossAnnonce('moissonneuse', 11)).toContain('boucle ton réseau');
    expect(bossConseil('moissonneuse')).toContain('second tentacule');
  });
  it('préavis trois assauts avant qui dit « boucle ton réseau », planètes 1 et 2', () => {
    for (const n of [8, 9, 10]) expect(preavisBoss(1, 3, n)?.id, 'P1 ' + n).toBe('boss-preavis:moissonneuse:1');
    for (const n of [10, 11, 12]) expect(preavisBoss(2, 3, n)?.id, 'P2 ' + n).toBe('boss-preavis:moissonneuse:2');
    expect(preavisBoss(1, 3, 10)?.texte).toContain('boucle ton réseau');
    expect(preavisBoss(1, 3, 10)?.texte).toContain('orange');
    expect(preavisBoss(1, 3, 10)?.texte).not.toMatch(TIRET);
    expect(preavisBoss(1, 3, 11)?.id).not.toBe('boss-preavis:moissonneuse:1');
    expect(preavisBoss(3, 3, 10)?.id ?? '').not.toContain('moissonneuse');
  });
  it('la barre de vie indique l’état de la scie', () => {
    const s = partie();
    const h = moisson(s, s.brain.x + 30, s.brain.y);
    expect(bossBarre(s)?.etat).toBe('cherche une branche');
    h.goal = tkey(3, 3);
    expect(bossBarre(s)?.etat).toBe('vise une branche');
    h.cd3 = 2;
    expect(bossBarre(s)?.etat).toBe('scie surchauffée');
    h.cd3 = 3;
    expect(bossBarre(s)?.etat).toBe('repart');
  });
  it('le conseil du réseau ne vient que si une branche à trois organes n’a aucun second chemin', () => {
    const s = partie();
    expect(bossConseilReseau(s, 'moissonneuse')).toBeNull();
    reseau(s);
    expect(bossConseilReseau(s, 'moissonneuse')).toContain('second chemin');
    expect(bossConseilReseau(s, 'rouleau')).toBeNull();
  });
  it('l’indice des branches fragiles n’existe que pendant le préavis', () => {
    const s = partie();
    reseau(s);
    s.waves.phase = 'calme'; s.waves.number = 3;
    expect(branchesFragilesIndice(s)).toEqual([]);
    s.waves.number = 9; s.waves.drawnFor = 9;
    expect(bossProchain(s)?.boss).toBe('moissonneuse');
    expect(branchesFragilesIndice(s).length).toBeGreaterThan(0);
  });
});
