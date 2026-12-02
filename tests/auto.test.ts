/** Automatisation au doigt, partie sim : planificateurs purs (src/sim/auto.ts). */
import { describe, expect, it } from 'vitest';
import { createGame, applyCommand, tick } from '../src/sim/sim';
import { canPlaceOrgan } from '../src/sim/organs';
import { AUTO, planRemplacer, planRenfort } from '../src/sim/auto';
import { assaultRoute } from '../src/sim/path';
import { deserialize, serialize } from '../src/sim/save';
import type { GameState, OrganId } from '../src/sim/types';
import { tkey } from '../src/sim/types';

/** Partie de graine 7, tapis élargi à un grand carré autour du cerveau, assaut annoncé du côté 0. */
function partie(wave = 5, dir = 0): GameState {
  const s = createGame(7);
  s.waves.number = wave;
  s.waves.phase = 'calme';
  s.waves.dir = dir;
  for (let y = -40; y <= 40; y++) for (let x = -40; x <= 40; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
  return s;
}
/** Trouve des tuiles valides (hors cerveau, sol libre) pour y mettre des cicatrices. */
function tuiles(s: GameState, n: number, organ: OrganId = 'epine'): { x: number; y: number }[] {
  const r: { x: number; y: number }[] = [];
  for (let d = 4; r.length < n && d < 30; d++) {
    for (let i = 0; i < 3 && r.length < n; i++) {
      const x = s.brain.x + d, y = s.brain.y + i * 3;
      if (canPlaceOrgan(s, organ, x, y, true).ok && !r.some((p) => Math.abs(p.x - x) < 2 && Math.abs(p.y - y) < 2)) r.push({ x, y });
    }
  }
  return r;
}
function cicatrices(s: GameState, t: { x: number; y: number }[], type: OrganId = 'epine'): void {
  s.scars.length = 0;
  for (const p of t) s.scars.push({ type, x: p.x, y: p.y });
}

describe('canPlaceOrgan gratis', () => {
  it('accepte une tuile valide avec un stock vide, mais jamais hors du tapis', () => {
    const s = partie();
    for (const k of Object.keys(s.stock)) (s.stock as Record<string, number>)[k] = 0;
    const [t] = tuiles(s, 1);
    expect(canPlaceOrgan(s, 'epine', t.x, t.y).ok).toBe(false);
    expect(canPlaceOrgan(s, 'epine', t.x, t.y, true).ok).toBe(true);
    s.tapis.delete(tkey(t.x, t.y));
    expect(canPlaceOrgan(s, 'epine', t.x, t.y, true).ok).toBe(false);
  });
});

describe('planRemplacer', () => {
  it('va de la cicatrice la plus récente à la plus ancienne, et ignore celle hors tapis', () => {
    const s = partie();
    s.stock.biomasse = 1000;
    const t = tuiles(s, 4);
    cicatrices(s, t);
    s.tapis.delete(tkey(t[1].x, t[1].y));
    const p = planRemplacer(s);
    expect(p.poses.map((q) => [q.x, q.y])).toEqual([t[3], t[2], t[0]].map((q) => [q.x, q.y]));
    expect(p.valides).toBe(3);
  });

  it('plafonne selon le stock, la réserve et max', () => {
    const s = partie();
    const t = tuiles(s, 3);
    cicatrices(s, t);
    s.stock.biomasse = 60;
    const p = planRemplacer(s);
    expect(p.poses.length).toBe(2);
    expect(p.valides).toBe(3);
    s.stock.biomasse = 150;
    expect(planRemplacer(s, { reserve: 120 }).poses.length).toBe(1);
    s.stock.biomasse = 1000;
    expect(planRemplacer(s, { max: 1 }).poses.length).toBe(1);
    expect(planRemplacer(s).cout.biomasse).toBeGreaterThan(0);
  });

  it('une cicatrice trop chère est sautée sans bloquer les suivantes', () => {
    const s = partie();
    s.stock.biomasse = 500;
    s.stock.fer = 0;
    s.evo.stage = Math.max(s.evo.stage, 3);
    const t = tuiles(s, 3);
    s.scars.length = 0;
    s.scars.push({ type: 'epine', x: t[0].x, y: t[0].y }, { type: 'epine', x: t[1].x, y: t[1].y }, { type: 'aiguillon', x: t[2].x, y: t[2].y });
    const p = planRemplacer(s);
    expect(p.valides).toBeGreaterThanOrEqual(2);
    expect(p.poses.every((q) => q.organ === 'epine')).toBe(true);
    expect(p.poses.length).toBe(2);
  });
});

describe('planRenfort', () => {
  it('plan vide pour n = 0 et pour les organes qui ne tirent pas', () => {
    const s = partie();
    s.stock.biomasse = 1000;
    expect(planRenfort(s, 'epine', 0).poses.length).toBe(0);
    expect(planRenfort(s, 'nodule', 3).poses.length).toBe(0);
    expect(planRenfort(s, 'paroi', 3).poses.length).toBe(0);
  });

  it('pose des organes distincts, hors de la route, espacés et valides', () => {
    const s = partie();
    s.stock.biomasse = 1000;
    const route = assaultRoute(s);
    expect(route.length).toBeGreaterThan(1);
    const p = planRenfort(s, 'epine', 10);
    expect(p.poses.length).toBeGreaterThan(0);
    expect(p.poses.length).toBeLessThanOrEqual(Math.min(10, AUTO.maxParGeste));
    expect(p.valides).toBeGreaterThanOrEqual(p.poses.length);
    for (let i = 0; i < p.poses.length; i++) {
      const a = p.poses[i];
      expect(canPlaceOrgan(s, 'epine', a.x, a.y).ok).toBe(true);
      for (let j = i + 1; j < p.poses.length; j++) {
        const b = p.poses[j];
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(AUTO.ecart);
      }
    }
    expect(planRenfort(s, 'epine', 2).poses.length).toBeLessThanOrEqual(2);
  });
});

describe('pureté, déterminisme, sauvegarde', () => {
  it('les planificateurs ne modifient pas l’état et sont répétables', () => {
    const s = partie();
    s.stock.biomasse = 400;
    cicatrices(s, tuiles(s, 3));
    const avant = serialize(s);
    const a = planRemplacer(s), b = planRemplacer(s);
    const c = planRenfort(s, 'epine', 4), d = planRenfort(s, 'epine', 4);
    expect(serialize(s)).toBe(avant);
    expect(a).toEqual(b);
    expect(c).toEqual(d);
  });

  function jouer(tics = 600): { s: GameState; texte: string } {
    const s = partie();
    s.stock.biomasse = 400;
    cicatrices(s, tuiles(s, 3));
    const plan = planRemplacer(s);
    expect(plan.poses.length).toBeGreaterThan(0);
    for (const q of plan.poses) expect(applyCommand(s, { type: 'organe', organ: q.organ, x: q.x, y: q.y }).ok).toBe(true);
    for (let i = 0; i < tics; i++) tick(s);
    return { s, texte: serialize(s) };
  }
  it('deux parties de même graine donnent le même état après les mêmes poses', () => {
    expect(jouer().texte).toBe(jouer().texte);
  });

  it('la sauvegarde fait l’aller-retour après un plan appliqué', () => {
    // le tapis posé à la main n'est pas dans la sauvegarde : on vérifie la stabilité dès le premier rechargement
    const { texte } = jouer(0);
    const une = serialize(deserialize(texte));
    expect(serialize(deserialize(une))).toBe(une);
    expect(JSON.parse(une).organs.v.length).toBe(JSON.parse(texte).organs.v.length);
  });
});
