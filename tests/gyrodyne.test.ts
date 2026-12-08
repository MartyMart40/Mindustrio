// Gyrodyne-faucheur : boss d'épreuve volant (calendrier, cycle, passes, départ sans butin, sauvegarde, déterminisme), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS, ORGANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS, tkey } from '../src/sim/types';
import type { GameState, Human, Organ } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { aDefenseAerienne, bossAnnonce, bossArrivee, bossBarre, bossChute, bossConseil, bossConseilAerien, bossResume, preavisBoss } from '../src/ui/boss';

const G = BOSS.gyrodyne;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 2): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9; // aucun assaut ne vient troubler l'essai
  return s;
}
/** Un Gyrodyne posé à `d` tuiles à l'est du cerveau, seul. */
function gyro(s: GameState, d: number): Human {
  const h = spawnHuman(s, 'gyrodyne', s.brain.x + 0.5 + d, s.brain.y + 0.5);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}
function run(s: GameState, n: number): void { for (let i = 0; i < n; i++) tick(s); }

describe('Gyrodyne-faucheur : calendrier', () => {
  it('il vient à l’assaut 8 des planètes 2 et plus, jamais sur la planète 1', () => {
    for (const p of [2, 3, 4, 5, 8]) expect(bossOf(p, 8, 3, true), 'planète ' + p).toBe('gyrodyne');
    expect(bossOf(1, 8, 3, true)).toBeNull();
    for (const p of [2, 3, 5]) for (let n = 1; n <= 80; n++) if (n !== 8) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).not.toBe('gyrodyne');
  });
  it('aucun autre boss à 7, 8 ou 9, et le Rouleau reste à 5 sur les planètes 1 et 2', () => {
    for (const p of [1, 2, 3, 4, 5, 8]) for (const n of [7, 9]) expect(bossOf(p, n, 4, false), 'P' + p + ' assaut ' + n).toBeNull();
    for (const p of [2, 3, 4, 8]) expect(bossOf(p, 8, 4, false)).toBe('gyrodyne');
    for (const p of [1, 2]) expect(bossOf(p, 5, 3, true)).toBe('rouleau');
  });
  it('c’est un boss volant, sans arme directe, dont la récompense est versée à sa chute', () => {
    expect(HUMANS.gyrodyne.boss).toBe(true);
    expect(HUMANS.gyrodyne.flying).toBe(true);
    expect(HUMANS.gyrodyne.damage).toBe(0);
    expect(BOSS.reward.gyrodyne.or).toBeGreaterThan(0);
  });
});

describe('Gyrodyne-faucheur : cycle', () => {
  it('arrive à l’approche, avec sa première ligne de passe et son temps de combat', () => {
    const s = partie();
    const h = spawnHuman(s, 'gyrodyne', 70.5, 0.5);
    expect(h.cd3).toBe(0);
    expect(h.cdn).toBe(G.tenue);
    expect(h.ba).toBeDefined();
    expect(s.events.some((e) => e.type === 'bossArrive' && e.boss === 'gyrodyne')).toBe(true);
  });
  it('enchaîne alerte, passe, stationnaire, retrait puis une autre ligne', () => {
    const s = partie();
    const h = gyro(s, 20);
    const vus: number[] = [];
    const alertes: { x: number; y: number; tx: number; ty: number }[] = [];
    for (let i = 0; i < 60 * TPS; i++) {
      tick(s);
      for (const e of s.events) if (e.type === 'gyroAlerte') alertes.push(e);
      s.events.length = 0;
      h.hp = h.maxHp; h.ttl = 1e9;
      if (vus[vus.length - 1] !== h.cd3) vus.push(h.cd3 as number);
    }
    expect(vus.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 0]);
    expect(alertes.length).toBeGreaterThanOrEqual(2);
    expect(Math.hypot(alertes[0].tx - alertes[0].x, alertes[0].ty - alertes[0].y)).toBeCloseTo(G.longueur, 1);
    // une ligne différente à chaque passe
    expect(Math.abs(alertes[1].x - alertes[0].x) + Math.abs(alertes[1].y - alertes[0].y)).toBeGreaterThan(1);
  });
  it('en passe, il fauche l’organe sous sa trajectoire ; seules les défenses antiaériennes le touchent', () => {
    const s = partie();
    const h = gyro(s, 20);
    // la passe prévue : un organe posé sur la ligne
    const px = (h.bx as number) + Math.cos(h.ba as number) * G.longueur * 0.6, py = (h.by as number) + Math.sin(h.ba as number) * G.longueur * 0.6;
    const o: Organ = { id: s.nextId++, type: 'epine', x: Math.floor(px), y: Math.floor(py), hp: 120, maxHp: 120, connected: true, cooldown: 0, building: 0 };
    s.organs.set(o.id, o); s.organAt.set(tkey(o.x, o.y), o.id);
    h.cd3 = 2; h.cd2 = Math.ceil(G.longueur / (G.passeV / TPS)); h.cdp = 0; h.x = h.bx as number; h.y = h.by as number;
    run(s, 8 * TPS);
    expect(s.organs.get(o.id)?.hp ?? 0).toBeLessThan(120);
    expect(ORGANS.epine.hp).toBe(120);
  });
  it('sous 30 % de vie, son cycle raccourcit (la phase de stationnaire dure moins)', () => {
    const s = partie();
    const h = gyro(s, 8);
    h.cd3 = 2; h.cd2 = 1; h.hp = h.maxHp * 0.2; h.hp0 = h.hp;
    run(s, 2);
    expect(h.cd3).toBe(3);
    expect(h.cd2).toBeLessThanOrEqual(Math.round(G.stationne * G.vite));
    expect(s.events.some((e) => e.type === 'gyroRage')).toBe(true);
  });
});

describe('Gyrodyne-faucheur : blindage composite', () => {
  it('un coup isolé passe dans la limite de la réserve, le surplus d’une rafale énorme est dissipé', () => {
    const s = partie();
    const h = gyro(s, 14);
    run(s, 2);
    const v0 = h.hp, reserve = h.maxHp * G.plafond * G.banque;
    h.hp -= 90; // une grappe de lance-ciel
    run(s, 1);
    expect(v0 - h.hp).toBeGreaterThan(80);
    h.hp -= h.maxHp; // dégâts écrasants en un seul tic
    run(s, 1);
    expect(v0 - h.hp).toBeLessThan(reserve + 90 + h.maxHp * G.plafond);
    expect(h.hp).toBeGreaterThan(h.maxHp * (1 - G.plafond * (G.banque + 1)) - 100);
  });
  it('un feu soutenu ne le fait pas perdre plus de plafond * vie max par seconde', () => {
    const s = partie();
    const h = gyro(s, 14);
    run(s, 2);
    const v0 = h.hp;
    for (let i = 0; i < 10 * TPS; i++) { h.hp -= 400; tick(s); }
    const perdu = v0 - h.hp;
    expect(perdu).toBeLessThan(h.maxHp * G.plafond * (10 + G.banque) + 5);
    expect(perdu).toBeGreaterThan(h.maxHp * G.plafond * 9);
  });
});

describe('Gyrodyne-faucheur : départ sans défense antiaérienne', () => {
  it('au bout de BOSS.gyrodyne.tenue tics près du cerveau il repart, sans butin ni défaite', () => {
    const s = partie();
    const h = gyro(s, 24);
    const or0 = s.stock.or ?? 0;
    let repart = -1;
    for (let i = 0; i < G.tenue + 40 * TPS && s.humans.has(h.id); i++) {
      tick(s);
      for (const e of s.events) if (e.type === 'bossRepart' && repart < 0) repart = i;
      s.events.length = 0;
      h.hp = h.maxHp; // aucune défense : il ne subit rien (on le garde entier pour isoler le départ)
      h.ttl = 1e9;
    }
    expect(repart).toBeGreaterThan(G.tenue - 3 * TPS);
    expect(repart).toBeLessThan(G.tenue + 3 * TPS);
    expect(s.humans.has(h.id)).toBe(false);
    expect(s.gameOver).toBeFalsy();
    expect((s.bossSlain ?? []).includes('gyrodyne')).toBe(false);
    expect(s.stock.or ?? 0).toBe(or0);
  });
  it('abattu, il verse sa récompense et compte dans les boss terrassés', () => {
    const s = partie();
    const h = gyro(s, 10);
    h.hp = 0; h.hp0 = 0;
    run(s, 2);
    expect((s.bossSlain ?? []).includes('gyrodyne')).toBe(true);
    expect(s.humans.has(h.id)).toBe(false);
  });
});

describe('Gyrodyne-faucheur : sauvegarde et déterminisme', () => {
  it('sa phase et ses minuteries traversent une sauvegarde, qui se relit à l’identique', () => {
    const s = partie();
    const h = gyro(s, 20);
    run(s, 9 * TPS);
    const t = deserialize(serialize(s));
    const h2 = t.humans.get(h.id);
    expect(h2 && { cd2: h2.cd2, cd3: h2.cd3, cdn: h2.cdn, cdp: h2.cdp, drops: h2.drops, bx: h2.bx, ba: h2.ba, x: h2.x }).toEqual({ cd2: h.cd2, cd3: h.cd3, cdn: h.cdn, cdp: h.cdp, drops: h.drops, bx: h.bx, ba: h.ba, x: h.x });
    expect(serialize(t)).toBe(serialize(s));
    run(s, 4 * TPS); run(t, 4 * TPS);
    expect(serialize(t)).toBe(serialize(s));
  });
  it('deux parties de même graine donnent le même état', () => {
    const play = (): string => { const s = partie(9); gyro(s, 22); run(s, 40 * TPS); return serialize(s); };
    expect(play()).toBe(play());
  });
});

describe('Gyrodyne-faucheur : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    const textes = [bossAnnonce('gyrodyne', 8), bossResume('gyrodyne'), bossConseil('gyrodyne'), bossArrivee('gyrodyne'), bossChute('gyrodyne', BOSS.reward.gyrodyne), HUMANS.gyrodyne.name, HUMANS.gyrodyne.desc ?? ''];
    for (const t of textes) { expect(t.length).toBeGreaterThan(5); expect(t).not.toMatch(TIRET); }
    expect(bossAnnonce('gyrodyne', 8)).toContain('Épreuve');
    expect(bossConseil('gyrodyne')).toContain('ligne rouge');
  });
  it('préavis trois assauts avant, qui conseille aiguillons et lance-ciel, planètes 2 et plus', () => {
    for (const n of [5, 6, 7]) expect(preavisBoss(2, 2, n)?.id).toBe('boss-preavis:gyrodyne:2');
    expect(preavisBoss(2, 2, 4)?.id).toBe('boss-preavis:rouleau:2');
    expect(preavisBoss(2, 2, 7)?.texte).toContain('aiguillons');
    expect(preavisBoss(2, 3, 7)?.texte).toContain('lance-ciel');
    expect(preavisBoss(2, 2, 7)?.texte).not.toMatch(TIRET);
    expect(preavisBoss(1, 2, 7)).toBeNull();
  });
  it('conseil de défense antiaérienne seulement s’il n’y en a aucune', () => {
    const s = partie();
    expect(aDefenseAerienne(s)).toBe(false);
    expect(bossConseilAerien(s, 'gyrodyne')).toContain('aiguillons');
    const o: Organ = { id: s.nextId++, type: 'aiguillon', x: s.brain.x + 2, y: s.brain.y, hp: 140, maxHp: 140, connected: true, cooldown: 0, building: 0 };
    s.organs.set(o.id, o); s.organAt.set(tkey(o.x, o.y), o.id);
    expect(bossConseilAerien(s, 'gyrodyne')).toBeNull();
  });
  it('la barre de vie indique la phase', () => {
    const s = partie();
    const h = gyro(s, 14);
    expect(bossBarre(s)?.etat).toBe('approche');
    h.cd3 = 1;
    expect(bossBarre(s)?.etat).toBe('passe annoncée');
  });
});
