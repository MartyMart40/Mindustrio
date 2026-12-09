// Sauvegarde prise à n'importe quel moment d'un combat de boss (Rouleau, Gyrodyne, Moissonneuse, Phare, Pompe, Régie, Portique, Zeppelin) :
// rechargée, elle doit rester identique à la partie qui continue (état entier) ; une sauvegarde abîmée reste jouable ; l'export VORACINE1 passe.
import { afterEach, describe, expect, it } from 'vitest';

import { BOSS } from '../src/content/content';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState, Human } from '../src/sim/types';
import { SAVE_PRINCIPALE_KEY } from '../src/ui/defiJour';
import { decoderProgression, encoderProgression } from '../src/ui/progression';

const NOMS = ['rouleau', 'gyrodyne', 'moissonneuse', 'phare', 'pompe', 'regie', 'portique', 'zeppelin'] as const;
type Nom = (typeof NOMS)[number];

/** JSON canonique : l'ordre d'insertion des propriétés n'est pas de l'état. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x !== null && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
}
const empreinte = (s: GameState): string => canon(JSON.parse(serialize(s)));

afterEach(() => { for (const n of NOMS) (BOSS[n] as { force: number }).force = 0; });

/** Une partie réelle où le boss est forcé à l'assaut 30 (même mécanisme que --x-<boss> du bot) ; le cerveau est blindé pour que le combat dure. */
function partie(nom: Nom): GameState {
  for (const n of NOMS) (BOSS[n] as { force: number }).force = n === nom ? 30 : 0;
  const s = createGame(4, { planet: 1 });
  s.waves.number = 30; s.waves.phase = 'calme'; s.waves.timer = 2;
  s.brain.maxHp = 1e7; s.brain.hp = 1e7;
  s.stock.biomasse = 900; s.stock.fer = 400; s.stock.chitine = 300;
  return s;
}
const lui = (s: GameState, nom: Nom): Human | undefined => [...s.humans.values()].find((h) => h.type === nom);
/** Signature des moments clés : phase, largages, points annoncés, nacelles, cuve (la phase du Zeppelin est un compte à rebours : exclue). */
function signature(h: Human, nom: Nom): string {
  return [nom === 'zeppelin' ? '' : h.cd3, h.drops, h.pts?.length, h.nac?.join('/'), h.cuve === undefined ? '' : 'c'].join(',');
}

const SUITE = 150; // tics joués en parallèle après chaque rechargement
const MAX_POINTS = 22;

/** Les tics à tester : arrivée, chaque changement de phase ou de moment clé (juste avant, juste après), puis un point tous les 700 tics. */
function pointsDeControle(nom: Nom): number[] {
  const s = partie(nom);
  const cand = new Set<number>();
  let arrivee = -1, derniere = '';
  for (let i = 0; i < 700 * TPS; i++) {
    tick(s);
    const h = lui(s, nom);
    if (h === undefined) { if (arrivee >= 0) break; continue; }
    if (arrivee < 0) { arrivee = i; cand.add(i); cand.add(i + 1); cand.add(i + 20); }
    const k = signature(h, nom);
    if (k !== derniere) { if (derniere !== '') { cand.add(i - 1); cand.add(i); cand.add(i + 1); } derniere = k; }
    if (arrivee >= 0 && (i - arrivee) % 700 === 350) cand.add(i);
  }
  expect(arrivee, nom + ' arrive').toBeGreaterThanOrEqual(0);
  const tous = [...cand].filter((t) => t >= 0).sort((a, b) => a - b);
  if (tous.length <= MAX_POINTS) return tous;
  // trop de points : on garde l'arrivée, puis un échantillon réparti (les paires juste avant / juste après restent voisines)
  const out = new Set<number>(tous.slice(0, 3));
  for (let k = 0; k < MAX_POINTS - 3; k++) out.add(tous[3 + Math.floor((k * (tous.length - 3)) / (MAX_POINTS - 3))]);
  return [...out].sort((a, b) => a - b);
}

describe('sauvegarde en plein combat de boss : rechargée, la partie reste identique', () => {
  for (const nom of NOMS) {
    it(nom, () => {
      const points = pointsDeControle(nom);
      expect(points.length).toBeGreaterThan(3);
      // partie de référence : on y prend le texte sauvegardé à chaque point, et l'empreinte SUITE tics plus loin
      const s = partie(nom);
      const prises: { t: number; texte: string; avant: string }[] = [];
      const apres = new Map<number, string>();
      const attendus = new Set<number>();
      for (const t of points) { attendus.add(t + SUITE / 2); attendus.add(t + SUITE); }
      const fin = points[points.length - 1] + SUITE;
      for (let i = 0; i <= fin; i++) {
        tick(s);
        if (points.includes(i)) prises.push({ t: i, texte: serialize(s), avant: empreinte(s) });
        if (attendus.has(i)) apres.set(i, empreinte(s));
      }
      for (const p of prises) {
        const b = deserialize(p.texte);
        expect(empreinte(b), nom + ' rechargé au tic ' + p.t).toBe(p.avant);
        for (let k = 1; k <= SUITE; k++) {
          tick(b);
          if (k === SUITE / 2 || k === SUITE) expect(empreinte(b) === apres.get(p.t + k), nom + ' : écart ' + k + ' tics après un rechargement au tic ' + p.t).toBe(true);
        }
      }
    }, 600000);
  }
});

/** Remplace une valeur du boss dans le JSON d'une sauvegarde. */
function abimer(texte: string, nom: Nom, champ: string, valeur: unknown): string {
  const o = JSON.parse(texte) as { humans: { v: [number, Record<string, unknown>][] } };
  const e = o.humans.v.find(([, h]) => h.type === nom);
  if (e === undefined) throw new Error('boss absent');
  if (valeur === undefined) delete e[1][champ]; else e[1][champ] = valeur;
  return JSON.stringify(o);
}

describe('sauvegarde abîmée en plein combat de boss : jouable, sans exception', () => {
  for (const nom of NOMS) {
    it(nom, () => {
      const s = partie(nom);
      let arrive = -1;
      for (let i = 0; i < 700 * TPS && arrive < 0; i++) { tick(s); if (lui(s, nom) !== undefined) arrive = i; }
      expect(arrive, nom + ' arrive').toBeGreaterThanOrEqual(0);
      // deux moments du combat : au début (portique : points de largage annoncés) puis plus loin (pompe : plantée avec sa cuve)
      for (const attente of [400, 500]) {
        for (let i = 0; i < attente; i++) tick(s);
        const boss = lui(s, nom);
        expect(boss, nom + ' toujours là').toBeDefined();
        const sain = serialize(s);
        const brut = boss as unknown as Record<string, unknown>;
        const champs = Object.keys(boss!).filter((k) => typeof brut[k] === 'number' || Array.isArray(brut[k]));
        const variantes: unknown[] = [undefined, null, -7, 1e12, 'abc', [null]];
        for (const champ of champs) for (const v of variantes) {
          const quoi = nom + ' : ' + champ + ' = ' + JSON.stringify(v);
          let g: GameState;
          try { g = deserialize(abimer(sain, nom, champ, v)); } catch (e) { throw new Error(quoi + ' fait lever le chargement : ' + String(e)); }
          for (let i = 0; i < 40; i++) {
            try { tick(g); } catch (e) { throw new Error(quoi + ' fait lever la partie au tic ' + i + ' : ' + String(e)); }
          }
          const h = lui(g, nom);
          if (h === undefined) continue; // écarté (position ou vie abîmée) ou reparti : permis
          for (const [k, val] of Object.entries(h)) {
            const nums = Array.isArray(val) ? val : typeof val === 'number' ? [val] : [];
            for (const n of nums) expect(Number.isFinite(n), quoi + ' laisse ' + k + ' non fini').toBe(true);
          }
          expect(h.hp >= 0 && h.hp <= h.maxHp, quoi + ' : vie hors bornes').toBe(true);
        }
      }
    }, 600000);
  }
  it('un boss dont plusieurs champs sont abîmés à la fois reste jouable', () => {
    for (const nom of NOMS) {
      const s = partie(nom);
      for (let i = 0; i < 4000 && lui(s, nom) === undefined; i++) tick(s);
      for (let i = 0; i < 600; i++) tick(s);
      const o = JSON.parse(serialize(s)) as { humans: { v: [number, Record<string, unknown>][] } };
      const h = o.humans.v.find(([, e]) => e.type === nom)![1];
      for (const k of Object.keys(h)) if (k !== 'id' && k !== 'type' && k !== 'x' && k !== 'y' && k !== 'hp' && k !== 'maxHp') h[k] = k.length % 2 === 0 ? null : -1e12;
      const g = deserialize(JSON.stringify(o));
      for (let i = 0; i < 300; i++) tick(g);
      const r = lui(g, nom);
      if (r !== undefined) for (const [k, val] of Object.entries(r)) for (const n of Array.isArray(val) ? val : typeof val === 'number' ? [val] : []) expect(Number.isFinite(n), nom + ' : ' + k).toBe(true);
    }
  }, 600000);
});

describe('export et import VORACINE1 avec un boss en vie', () => {
  it('la sauvegarde d\'un combat de boss traverse l\'export, la somme de contrôle et le rechargement', () => {
    for (const nom of NOMS) {
      const s = partie(nom);
      for (let i = 0; i < 4000 && lui(s, nom) === undefined; i++) tick(s);
      for (let i = 0; i < 200; i++) tick(s);
      expect(lui(s, nom), nom).toBeDefined();
      const texte = serialize(s);
      const export_ = encoderProgression({ [SAVE_PRINCIPALE_KEY]: texte });
      expect(export_.startsWith('VORACINE1.')).toBe(true);
      const d = decoderProgression(export_);
      expect(d.ok, nom).toBe(true);
      if (!d.ok) continue;
      expect(d.entrees[SAVE_PRINCIPALE_KEY]).toBe(texte);
      const b = deserialize(d.entrees[SAVE_PRINCIPALE_KEY]);
      expect(empreinte(b)).toBe(empreinte(s));
      for (let i = 0; i < 90; i++) { tick(s); tick(b); }
      expect(empreinte(b), nom).toBe(empreinte(s));
    }
  }, 600000);
});
