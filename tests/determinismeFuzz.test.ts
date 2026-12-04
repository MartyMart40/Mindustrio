// Fuzz de déterminisme : une partie continue et la même partie sauvegardée puis rechargée à intervalles
// réguliers doivent rester identiques, état entier compris, quel que soit le joueur (hasard ou bot).
// Verrouille : ordre de cicatrisation des coupures, mémoire de siège, phase de forteresse, etc.
import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';
import { spawnCreature, spawnHuman } from '../src/sim/combat';
import { swarmOptions } from '../src/sim/planet';
import type { GameState, HumanId, OrganId } from '../src/sim/types';
import { TPS } from '../src/sim/types';

function mk(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ORG: OrganId[] = ['digesteur', 'epine', 'paroi', 'couveuse', 'cracheur', 'aiguillon', 'glande', 'vortex', 'matrice', 'nodule', 'nid', 'mycelium', 'poche', 'spawner', 'bombarde'];
const HT: HumanId[] = ['soldat', 'incinerateur', 'marcheur', 'drone', 'titan', 'eclaireur', 'sapeur', 'artilleur', 'barge'];
const EVOS = ['stade2', 'stade3', 'stade4', 'sucs_gastriques', 'pousse_rapide', 'carapace'];

function topUp(s: GameState, cap: number, add: number): void {
  for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) if (s.stock[k] < cap) s.stock[k] += add;
}

/** Joueur au hasard : pousses, organes, retraits, évolutions, intrusions, tout ce qui peut couper ou assiéger. */
function chaos(s: GameState, r: () => number): void {
  topUp(s, 3000, 6);
  const segs = [...s.segments.values()].filter((g) => g.connected);
  const roll = r();
  if (roll < 0.25) {
    const a = r() * Math.PI * 2, d = 6 + r() * 70;
    const from = segs.length > 0 && r() < 0.85 ? segs[Math.floor(r() * segs.length)] : { x: 0, y: 0 };
    applyCommand(s, { type: 'pousser', from: { x: from.x, y: from.y }, to: { x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d) } });
  } else if (roll < 0.5 && segs.length > 0) {
    const g = segs[Math.floor(r() * segs.length)];
    applyCommand(s, { type: 'organe', organ: ORG[Math.floor(r() * ORG.length)], x: g.x + Math.floor(r() * 5) - 2, y: g.y + Math.floor(r() * 5) - 2 });
  } else if (roll < 0.53 && segs.length > 0) {
    const g = segs[Math.floor(r() * segs.length)];
    applyCommand(s, { type: 'retirer', x: g.x, y: g.y });
  } else if (roll < 0.58) applyCommand(s, { type: 'evoluer', id: EVOS[Math.floor(r() * EVOS.length)] });
  else if (roll < 0.62) {
    const ids = [...s.organs.values()].filter((o) => o.type === 'digesteur' || o.type === 'glande');
    if (ids.length) applyCommand(s, { type: 'regler', id: ids[Math.floor(r() * ids.length)].id, rate: r() * 3 });
  } else if (roll < 0.64) applyCommand(s, { type: 'surregime' });
  else if (roll < 0.70) { const a = r() * 6.28, d = 20 + r() * 50; spawnHuman(s, HT[Math.floor(r() * HT.length)], Math.cos(a) * d, Math.sin(a) * d); }
  else if (roll < 0.72) { const a = r() * 6.28, d = 5 + r() * 40; spawnCreature(s, (['rampant', 'broyeur', 'colosse'] as const)[Math.floor(r() * 3)], Math.cos(a) * d, Math.sin(a) * d); }
  else if (roll < 0.725) s.waves.timer = Math.min(s.waves.timer, 40);
  else if (roll < 0.727) { for (const o of s.outposts.values()) if (o.kind === 'bastion') o.hp = 0; }
}

/** Bot simple : étend le réseau en couronne, bâtit un noyau d'organes, évolue, élague et assiège. */
function bot(s: GameState, r: () => number): void {
  topUp(s, 1500, 4);
  const segs = [...s.segments.values()].filter((g) => g.connected);
  const n = Math.floor(s.tick / (TPS * 10));
  if (segs.length < 400 || r() < 0.1) {
    const from = segs.length > 0 ? segs[Math.floor(r() * segs.length)] : { x: 0, y: 0 };
    const a = r() * Math.PI * 2, d = 5 + (n % 40);
    applyCommand(s, { type: 'pousser', from: { x: from.x, y: from.y }, to: { x: from.x + Math.round(Math.cos(a) * d), y: from.y + Math.round(Math.sin(a) * d) } });
  }
  if (segs.length > 0 && r() < 0.35) {
    const g = segs[Math.floor(r() * segs.length)];
    applyCommand(s, { type: 'organe', organ: ORG[Math.floor(r() * 6)], x: g.x + (Math.floor(r() * 3) - 1), y: g.y + (Math.floor(r() * 3) - 1) });
  }
  if (r() < 0.12) applyCommand(s, { type: 'evoluer', id: EVOS[Math.min(EVOS.length - 1, Math.floor(n / 12))] });
  if (segs.length > 150 && r() < 0.06) { const g = segs[Math.floor(r() * segs.length)]; applyCommand(s, { type: 'retirer', x: g.x, y: g.y }); }
  if (r() < 0.02) { for (const o of s.outposts.values()) if (o.kind === 'bastion' && o.hp > 0) o.hp = Math.max(1, o.hp * 0.5); }
}

/** JSON canonique : l'ordre d'insertion des propriétés d'un objet n'est pas de l'état (seules les valeurs comptent). */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x !== null && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
}
const digest = (s: GameState): string => canon(JSON.parse(serialize(s)));

/** 20 minutes de jeu, rechargement toutes les 101 tics, comparaison de l'état entier tous les 202 tics. */
const MINUTES = 20;
function fuzz(seed: number, mode: 'hasard' | 'bot'): void {
  const A = createGame(seed, { difficulty: 'brutal' });
  let B = createGame(seed, { difficulty: 'brutal' });
  A.waves.timer = 900; B.waves.timer = 900;
  const ra = mk(seed * 7 + 1), rb = mk(seed * 7 + 1);
  const play = mode === 'bot' ? bot : chaos;
  const n = MINUTES * 60 * TPS;
  for (let i = 0; i < n && !A.gameOver; i++) {
    if (i > 0 && i % 101 === 0) B = deserialize(serialize(B));
    if (i % 10 === 0) {
      A.brain.hp = Math.max(A.brain.hp, A.brain.maxHp * 0.5); B.brain.hp = Math.max(B.brain.hp, B.brain.maxHp * 0.5);
      play(A, ra); play(B, rb);
    }
    if (i % 5000 === 4999) { A.conquered = true; B.conquered = true; }
    if (i % 6000 === 5999 && A.conquered) {
      for (const k of Object.keys(A.stock) as (keyof typeof A.stock)[]) { A.stock[k] = 5000; B.stock[k] = 5000; }
      const g = swarmOptions(A)[0];
      const r1 = applyCommand(A, { type: 'essaimer', gene: g }), r2 = applyCommand(B, { type: 'essaimer', gene: g });
      expect(r2.ok, `graine ${seed} (${mode}) essaimage tic ${i}`).toBe(r1.ok);
    }
    tick(A); tick(B); A.events.length = 0; B.events.length = 0;
    if (i % 202 === 0) {
      if (digest(A) !== digest(B)) {
        const da = JSON.parse(serialize(A)), db = JSON.parse(serialize(B));
        const keys = Object.keys(da).filter((k) => canon(da[k]) !== canon(db[k]));
        throw new Error(`graine ${seed} (${mode}) : divergence au tic ${i}, champs : ${keys.join(', ')}`);
      }
    }
  }
  expect(digest(B) === digest(A), `graine ${seed} (${mode}) : état final`).toBe(true);
}

describe(`fuzz de déterminisme (${MINUTES} min, continu contre rechargé)`, () => {
  for (let seed = 1; seed <= 12; seed++) {
    it(`graine ${seed} : ${seed % 3 === 0 ? 'bot' : 'joueur au hasard'}`, () => fuzz(seed, seed % 3 === 0 ? 'bot' : 'hasard'), 300000);
  }
});
