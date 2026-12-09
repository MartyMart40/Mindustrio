// Rouleau-forge : boss d'épreuve (calendrier, cycle blindé / soupape, écrasement, sauvegarde, déterminisme), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS, ORGANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS, tkey } from '../src/sim/types';
import type { GameState, Human, Organ } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { bossAnnonce, bossArrivee, bossBarre, bossChute, bossConseil, bossResume, preavisBoss } from '../src/ui/boss';

const R = BOSS.rouleau;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 1): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9; // aucun assaut ne vient troubler l'essai
  return s;
}
/** Un Rouleau-forge posé à `d` tuiles à l'est du cerveau, seul. */
function rouleau(s: GameState, d: number): Human {
  const h = spawnHuman(s, 'rouleau', s.brain.x + 0.5 + d, s.brain.y + 0.5);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  return h;
}
function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) tick(s); }

describe('Rouleau-forge : calendrier', () => {
  it('il vient à l’assaut 5 des planètes 1 et 2, et seulement là', () => {
    for (const p of [1, 2]) expect(bossOf(p, 5, 3, true), 'planète ' + p).toBe('rouleau');
    for (const p of [3, 4, 5, 8]) expect(bossOf(p, 5, 3, true), 'planète ' + p).toBeNull();
    for (const p of [1, 2]) for (let n = 1; n <= 80; n++) if (n !== 5) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).not.toBe('rouleau');
  });
  it('jamais deux boss sur des assauts qui se suivent au début, et l’assaut 5 n’est pas le boss d’un autre', () => {
    for (const p of [1, 2]) for (const n of [4, 6]) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).toBeNull();
  });
  it('c’est un boss, au sol, sans arme, dont la récompense est versée à sa chute', () => {
    expect(HUMANS.rouleau.boss).toBe(true);
    expect(HUMANS.rouleau.flying).toBe(false);
    expect(HUMANS.rouleau.damage).toBe(0);
    expect(BOSS.reward.rouleau.or).toBeGreaterThan(0);
    expect(BOSS.reward.rouleau.ichor ?? 0).toBe(0);
  });
});

describe('Rouleau-forge : cycle', () => {
  it('arrive blindé, avec ses minuteries, et annonce son arrivée', () => {
    const s = partie();
    const h = spawnHuman(s, 'rouleau', 60.5, 0.5);
    expect(h.cd3).toBe(0);
    expect(h.cd2).toBe(R.chauffe);
    expect(s.events.some((e) => e.type === 'bossArrive' && e.boss === 'rouleau')).toBe(true);
  });
  it('le cycle ne tourne pas loin du cerveau, puis alterne chauffe de 12 s et soupape de 5 s', () => {
    const s = partie();
    const loin = spawnHuman(s, 'rouleau', s.brain.x + 0.5 + R.cycleDist + 40, s.brain.y + 0.5);
    run(s, 3 * TPS);
    expect(loin.cd2).toBe(R.chauffe);
    s.humans.delete(loin.id);
    const h = rouleau(s, R.cycleDist - 3);
    const soupapes: number[] = [];
    for (let i = 0; i < 40 * TPS; i++) {
      tick(s);
      for (const e of s.events) if (e.type === 'rouleauSoupape') soupapes.push(i);
      s.events.length = 0;
      h.ttl = 1e9; h.hp = h.maxHp; h.hp0 = h.maxHp;
    }
    expect(soupapes.length).toBeGreaterThanOrEqual(2);
    expect(soupapes[1] - soupapes[0]).toBeGreaterThanOrEqual(R.chauffe + R.soupape - 3);
    expect(soupapes[1] - soupapes[0]).toBeLessThanOrEqual(R.chauffe + R.soupape + 3);
  });
  it('blindé il ne garde que 25 % des dégâts, soupape ouverte il en subit 150 %', () => {
    const s = partie();
    const h = rouleau(s, 14);
    h.ttl = 1e9;
    run(s, 2);
    const v0 = h.hp;
    h.hp -= 1000; // dégâts reçus pendant la chauffe
    run(s, 1);
    expect(v0 - h.hp).toBeGreaterThan(1000 * R.blinde - 40);
    expect(v0 - h.hp).toBeLessThan(1000 * R.blinde + 40);
    h.cd3 = 1; h.cd2 = R.soupape; h.hp = h.maxHp; h.hp0 = h.maxHp;
    run(s, 1);
    const v1 = h.hp;
    h.hp -= 1000;
    run(s, 1);
    expect(v1 - h.hp).toBeGreaterThan(1000 * R.ouvert - 60);
    expect(v1 - h.hp).toBeLessThan(1000 * R.ouvert + 60);
  });
  it('soupape ouverte il s’arrête et n’écrase rien ; en chauffe il écrase l’organe sous ses rouleaux', () => {
    const s = partie();
    const h = rouleau(s, 14);
    h.ttl = 1e9;
    const o: Organ = { id: s.nextId++, type: 'epine', x: Math.floor(h.x), y: Math.floor(h.y), hp: 120, maxHp: 120, connected: true, cooldown: 0, building: 0 };
    s.organs.set(o.id, o); s.organAt.set(tkey(o.x, o.y), o.id);
    h.cd3 = 1; h.cd2 = 3 * TPS;
    const x0 = h.x;
    run(s, 2 * TPS);
    expect(h.x).toBe(x0);
    expect(s.organs.get(o.id)?.hp).toBe(120);
    h.cd3 = 0; h.cd2 = R.chauffe; h.cdp = 1;
    run(s, 1);
    expect(s.organs.get(o.id)?.hp ?? 0).toBeLessThan(120);
    expect(ORGANS.epine.hp).toBe(120);
  });
  it('avance vers le cerveau pendant la chauffe', () => {
    const s = partie();
    const h = rouleau(s, 20);
    h.ttl = 1e9;
    const d0 = Math.hypot(h.x - s.brain.x - 0.5, h.y - s.brain.y - 0.5);
    run(s, 4 * TPS);
    expect(Math.hypot(h.x - s.brain.x - 0.5, h.y - s.brain.y - 0.5)).toBeLessThan(d0 - 1);
  });
});

describe('Rouleau-forge : sauvegarde et déterminisme', () => {
  it('sa phase et ses minuteries traversent une sauvegarde, qui se relit à l’identique', () => {
    const s = partie();
    const h = rouleau(s, R.cycleDist - 2);
    h.ttl = 1e9;
    run(s, 5 * TPS);
    const t = deserialize(serialize(s));
    const h2 = t.humans.get(h.id);
    expect(h2 && { cd2: h2.cd2, cd3: h2.cd3, cdp: h2.cdp, hp0: h2.hp0, x: h2.x }).toEqual({ cd2: h.cd2, cd3: h.cd3, cdp: h.cdp, hp0: h.hp0, x: h.x });
    expect(serialize(t)).toBe(serialize(s));
    run(s, 3 * TPS); run(t, 3 * TPS);
    expect(serialize(t)).toBe(serialize(s));
  });
  it('deux parties de même graine donnent le même état', () => {
    const play = (): string => { const s = partie(9); const h = rouleau(s, 22); h.ttl = 1e9; run(s, 30 * TPS); return serialize(s); };
    expect(play()).toBe(play());
  });
});

describe('Rouleau-forge : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    const textes = [bossAnnonce('rouleau', 5), bossResume('rouleau'), bossConseil('rouleau'), bossArrivee('rouleau'), bossChute('rouleau', BOSS.reward.rouleau), HUMANS.rouleau.name, HUMANS.rouleau.desc ?? ''];
    for (const t of textes) { expect(t.length).toBeGreaterThan(5); expect(t).not.toMatch(TIRET); }
    expect(bossAnnonce('rouleau', 5)).toContain('Épreuve');
    expect(bossConseil('rouleau')).toContain('soupape');
  });
  it('préavis trois assauts avant, une seule fois par planète', () => {
    expect(preavisBoss(1, 2, 1)).toBeNull();
    for (const n of [2, 3, 4]) expect(preavisBoss(1, 2, n)?.id).toBe('boss-preavis:rouleau:1');
    expect(preavisBoss(1, 2, 4)?.texte).toContain('Rouleau-forge');
    expect(preavisBoss(1, 2, 4)?.texte).not.toMatch(TIRET);
    expect(preavisBoss(3, 2, 4)?.id).toBe('boss-preavis:phare:3'); // (la planète 3 n'a plus de Rouleau : la Tour-phare s'annonce à sa place)
    expect(preavisBoss(9, 2, 4)?.id).toBe('boss-preavis:phare:9');
    expect(preavisBoss(1, 2, 8)?.id).toBe('boss-preavis:moissonneuse:1'); // (la Moissonneuse-trancheuse de l'assaut 11 s'annonce trois assauts avant)
  });
  it('la barre de vie indique la phase du cycle', () => {
    const s = partie();
    const h = rouleau(s, 14);
    expect(bossBarre(s)?.etat).toBe('blindé');
    h.cd3 = 1;
    expect(bossBarre(s)?.etat).toBe('soupape ouverte');
  });
});
