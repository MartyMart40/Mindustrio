// Sauvegarde prise à n'importe quel moment d'un combat de boss (Rouleau, Gyrodyne, Moissonneuse, Phare, Pompe, Régie, Portique, Zeppelin, Excavatrice) :
// rechargée, elle doit rester identique à la partie qui continue (état entier) ; une sauvegarde abîmée reste jouable ; l'export VORACINE1 passe.
import { afterEach, describe, expect, it } from 'vitest';

import { BOSS, NODES } from '../src/content/content';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS, tkey } from '../src/sim/types';
import { nodeAt } from '../src/sim/world';
import type { GameState, Human } from '../src/sim/types';
import { SAVE_PRINCIPALE_KEY } from '../src/ui/defiJour';
import { decoderProgression, encoderProgression } from '../src/ui/progression';

const NOMS = ['rouleau', 'gyrodyne', 'moissonneuse', 'phare', 'pompe', 'regie', 'portique', 'zeppelin', 'excavatrice'] as const;
type Nom = (typeof NOMS)[number];

/** JSON canonique : l'ordre d'insertion des propriétés n'est pas de l'état. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x !== null && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
}
const empreinte = (s: GameState): string => canon(JSON.parse(serialize(s)));

afterEach(() => { for (const n of NOMS) (BOSS[n] as { force: number }).force = 0; });

/**
 * L'Excavatrice vise des racines qui récoltent entre `proche` et `portee` tuiles du cerveau, reliées à lui : on tire un tentacule droit (coudé) du cerveau jusqu'au gisement le
 * mieux garni de chaque quadrant (d'où qu'elle arrive, une racine est de son côté du cerveau). Les gisements sont riches et les segments blindés (l'escorte ne coupe rien) : la benne se remplit pendant tout le combat.
 */
function racinesAPiller(s: GameState): void {
  const bx = s.brain.x + 0.5, by = s.brain.y + 0.5, E = BOSS.excavatrice;
  const tous: { x: number; y: number; amount: number; q: number }[] = [];
  for (let y = s.brain.y - 61; y <= s.brain.y + 61; y++) for (let x = s.brain.x - 61; x <= s.brain.x + 61; x++) {
    const d = Math.hypot(x + 0.5 - bx, y + 0.5 - by), n = nodeAt(s, x, y);
    if (d >= E.proche + 4 && d <= E.portee - 4 && n !== null && n.amount > 3 && NODES[n.kind] !== undefined && E.matieres.includes(NODES[n.kind].item)) {
      tous.push({ x, y, amount: n.amount, q: (x >= s.brain.x ? 1 : 0) + (y >= s.brain.y ? 2 : 0) });
    }
  }
  tous.sort((a, b) => b.amount - a.amount || a.x - b.x || a.y - b.y);
  const choisis: typeof tous = [];
  for (const t of tous) if (!choisis.some((c) => c.q === t.q)) choisis.push(t);
  expect(choisis.length, 'racines posées pour l’Excavatrice').toBeGreaterThanOrEqual(2);
  for (const t of choisis) {
    // chemin : le long de x puis de y, de la tuile voisine du cerveau jusqu'au gisement
    const chemin: { x: number; y: number }[] = [];
    let x = s.brain.x + 1, y = s.brain.y;
    chemin.push({ x, y });
    while (x !== t.x) { x += Math.sign(t.x - x); chemin.push({ x, y }); }
    while (y !== t.y) { y += Math.sign(t.y - y); chemin.push({ x, y }); }
    chemin.forEach((c, i) => {
      if (s.segments.has(tkey(c.x, c.y))) return;
      const dernier = i === chemin.length - 1;
      s.segments.set(tkey(c.x, c.y), { x: c.x, y: c.y, parent: i === 0 ? -1 : tkey(chemin[i - 1].x, chemin[i - 1].y), hp: 1e7, maxHp: 1e7, flowed: 0, level: 1, item: null, progress: 0, rooted: dernier, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
    });
  }
  s.dirty = true;
}

/** Une partie réelle où le boss est forcé à l'assaut 30 (même mécanisme que --x-<boss> du bot) ; le cerveau est blindé pour que le combat dure. */
function partie(nom: Nom): GameState {
  for (const n of NOMS) (BOSS[n] as { force: number }).force = n === nom ? 30 : 0;
  const s = createGame(4, { planet: nom === 'excavatrice' ? 3 : 1 });
  if (nom === 'excavatrice') racinesAPiller(s);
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
  it('Excavatrice : phase inconnue, cible illisible, benne démesurée ou négative sont ramenées à des valeurs saines', () => {
    const s = partie('excavatrice');
    for (let i = 0; i < 4000 && !(lui(s, 'excavatrice')?.cd3 === 1 && (lui(s, 'excavatrice')?.drops ?? 0) > 2); i++) tick(s);
    const h0 = lui(s, 'excavatrice')!;
    expect(h0.cd3, 'elle creuse').toBe(1);
    const sain = serialize(s);
    const charge = (champ: string, v: unknown): Human => lui(deserialize(abimer(sain, 'excavatrice', champ, v)), 'excavatrice')!;
    expect(charge('cd3', 99).cd3).toBe(0);
    expect(charge('cd3', null).cd3).toBe(0);
    expect(charge('cd2', 1e12).cd2).toBeLessThanOrEqual(2 * Math.max(BOSS.excavatrice.creuse, BOSS.excavatrice.bourrage));
    expect(charge('goal', 7).goal).toBe(0);
    expect(charge('goal', undefined).goal).toBe(0);
    expect(charge('ba', 1e12).ba).toBe(BOSS.excavatrice.portee);
    expect(charge('ba', -7).ba).toBe(0);
    expect(charge('drops', -7).drops).toBe(0);
    expect(charge('bombs', null).bombs).toBe(0);
    expect(charge('cdn', 1e12).cdn).toBe(BOSS.excavatrice.tenue);
    expect(charge('cdp', undefined).cdp).toBe(BOSS.excavatrice.godet);
    expect(charge('cuve', [1e12, -5, 3, 0, 0]).cuve).toEqual([BOSS.excavatrice.benneMax, 0, 3, 0, 0]);
    expect(charge('cuve', 'abc').cuve).toEqual(BOSS.excavatrice.matieres.map(() => 0));
    expect(charge('cuve', [1, 2]).cuve).toEqual(BOSS.excavatrice.matieres.map(() => 0));
    // racine visée (phase en route) mais coordonnées perdues : elle en choisira une autre
    const route = JSON.parse(sain) as { humans: { v: [number, Record<string, unknown>][] } };
    const e = route.humans.v.find(([, x]) => x.type === 'excavatrice')![1];
    e.cd3 = 0; e.goal = 1; e.bx = null; e.by = null;
    const g = lui(deserialize(JSON.stringify(route)), 'excavatrice')!;
    expect(g.goal).toBe(0);
    for (const v of [g.bx, g.by]) expect(v === undefined || Number.isFinite(v)).toBe(true);
  }, 600000);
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
