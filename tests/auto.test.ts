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

// ------------------------------------------------------------ planRebrancher
import { HEALING } from '../src/content/content';
import { coupures, planRebrancher, vautLaPeine } from '../src/sim/auto';
import { damageSegment, planGrowth, rebuildDerived, startGrowth, tickTentacles } from '../src/sim/tentacles';

function marche(s: GameState, n: number): void { for (let i = 0; i < n; i++) { s.tick++; tickTentacles(s); } }
function pousse(s: GameState, from: { x: number; y: number }, to: { x: number; y: number }): void {
  expect(startGrowth(s, from, to).ok).toBe(true);
  for (let g = 0; s.growth.length > 0 && g < 5000; g++) marche(s, 1);
  expect(s.growth.length).toBe(0);
}
/** Un tronc relié vers le bas-droite, coupé en son milieu : renvoie les clés des deux morceaux. */
function reseauCoupe(len = 16, coupe = 5, avecOrgane = false): { s: GameState; haut: number[]; bas: number[]; brancheOrgane: { x: number; y: number } | null } {
  const s = createGame(7);
  s.stock.biomasse = 5000;
  s.waves.number = 5; s.waves.phase = 'calme';
  rebuildDerived(s);
  const b = s.brain;
  // chercher une direction dégagée
  const dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
  let ok = false;
  let pts: { x: number; y: number }[] = [];
  for (const d of dirs) {
    pts = Array.from({ length: len }, (_, i) => ({ x: b.x + d.dx * (2 + i), y: b.y + d.dy * (2 + i) }));
    const plan = planGrowth(s, { x: b.x, y: b.y }, pts[pts.length - 1]);
    if (plan.ok && plan.path.length === len) { ok = true; break; }
  }
  expect(ok).toBe(true);
  pousse(s, { x: b.x, y: b.y }, pts[pts.length - 1]);
  const kPts = pts.map((p) => tkey(p.x, p.y));
  let brancheOrgane: { x: number; y: number } | null = null;
  if (avecOrgane) {
    for (let i = coupe + 2; i < len; i++) {
      for (const o of [{ dx: 0, dy: 2 }, { dx: 0, dy: -2 }, { dx: 2, dy: 0 }, { dx: -2, dy: 0 }]) {
        const x = pts[i].x + o.dx, y = pts[i].y + o.dy;
        if (!brancheOrgane && canPlaceOrgan(s, 'epine', x, y, true).ok && canPlaceOrgan(s, 'epine', x, y).ok) brancheOrgane = { x, y };
      }
    }
    if (brancheOrgane) applyCommand(s, { type: 'organe', organ: 'epine', x: brancheOrgane.x, y: brancheOrgane.y });
  }
  HEALING.perSec = 0;
  damageSegment(s, kPts[coupe], 1e9);
  marche(s, 30);
  return { s, haut: kPts.slice(0, coupe), bas: kPts.slice(coupe + 1), brancheOrgane };
}
const connectes = (s: GameState): number => { let n = 0; for (const g of s.segments.values()) if (g.connected) n++; return n; };

describe('planRebrancher', () => {
  it('une branche coupée : un tentacule qui la reconnecte, sans modifier l’état', () => {
    const { s, bas } = reseauCoupe(16, 5);
    try {
      expect(bas.every((k) => !s.segments.get(k)!.connected)).toBe(true);
      const avant = serialize(s);
      const avantConn = connectes(s);
      const p = planRebrancher(s);
      expect(serialize(s)).toEqual(avant);
      expect(p.pousses.length).toBe(1);
      expect(p.raison).toBeNull();
      expect(p.pousses[0].plan.joinKind).toBe('reconnecte');
      expect(p.cout.biomasse).toBe(p.pousses[0].plan.cost);
      // on exécute : tout le tronc coupé revit
      pousse(s, p.pousses[0].from, p.pousses[0].to);
      expect(bas.every((k) => s.segments.get(k)!.connected)).toBe(true);
      expect(connectes(s)).toBeGreaterThan(avantConn);
      expect(coupures(s)).toEqual([]);
    } finally { HEALING.perSec = 4; }
  });

  it('déterministe : deux appels donnent le même plan', () => {
    const { s } = reseauCoupe(16, 5);
    try {
      expect(JSON.stringify(planRebrancher(s))).toBe(JSON.stringify(planRebrancher(s)));
    } finally { HEALING.perSec = 4; }
  });

  it('classe les branches par valeur (un organe vaut plusieurs segments)', () => {
    const s = createGame(7);
    const bx = s.brain.x, by = s.brain.y;
    const seg = (x: number, y: number, parent: number): number => { const k = tkey(bx + x, by + y); s.segments.set(k, { x: bx + x, y: by + y, parent, hp: 10, maxHp: 10, flowed: 0, level: 1, connected: false } as never); return k; };
    const k1 = seg(20, 0, -1), k2 = seg(21, 0, k1);
    const k3 = seg(-20, 0, -1), k4 = seg(-21, 0, k3), k5 = seg(-22, 0, k4);
    s.organs.set(99, { id: 99, type: 'epine', x: s.brain.x + 21, y: s.brain.y + 1, hp: 1, maxHp: 1, connected: false, cooldown: 0, building: 0 } as never);
    const c = coupures(s);
    expect(c.length).toBe(2);
    expect(c[0].segments).toEqual([k1, k2].sort((a, b) => a - b));
    expect(c[0].organes).toBe(1);
    expect(c[1].segments).toEqual([k3, k4, k5].sort((a, b) => a - b));
    expect(vautLaPeine(c[0], 6)).toBe(true);
    expect(vautLaPeine(c[1], 6)).toBe(false);
    expect(vautLaPeine(c[1], 3)).toBe(true);
  });

  it('un organe hors tapis n’est rattaché à aucune branche coupée (rebrancher ne le réveillerait pas)', () => {
    const s = createGame(7);
    const bx = s.brain.x, by = s.brain.y;
    for (let i = 0; i < 3; i++) s.segments.set(tkey(bx + 20 + i, by), { x: bx + 20 + i, y: by, parent: i ? tkey(bx + 19 + i, by) : -1, hp: 10, maxHp: 10, flowed: 0, level: 1, connected: false } as never);
    const organe = (id: number, x: number, y: number, building = 0): void => { s.organs.set(id, { id, type: 'epine', x: bx + x, y: by + y, hp: 1, maxHp: 1, connected: false, cooldown: 0, building } as never); };
    organe(90, 21, 1);        // dans le tapis du segment coupé : compté
    organe(91, 21, 12);       // à 12 cases de tout segment : hors tapis, pas compté
    organe(92, 22, 1, 30);    // en construction : pas compté
    const c = coupures(s);
    expect(c.length).toBe(1);
    expect(c[0].organes).toBe(1);
  });

  it('pas de biomasse : raison biomasse, aucune pousse ; trop loin : raison loin', () => {
    const { s } = reseauCoupe(16, 5);
    try {
      s.stock.biomasse = 0;
      const p = planRebrancher(s);
      expect(p.pousses).toEqual([]);
      expect(p.raison).toBe('biomasse');
      expect(p.besoin).toBeGreaterThan(0);
      s.stock.biomasse = 5000;
      // un morceau isolé très loin du réseau
      const far = createGame(7);
      far.stock.biomasse = 5000;
      for (let i = 0; i < 4; i++) far.segments.set(tkey(far.brain.x + 150 + i, far.brain.y), { x: far.brain.x + 150 + i, y: far.brain.y, parent: i ? tkey(far.brain.x + 149 + i, far.brain.y) : -1, hp: 10, maxHp: 10, flowed: 0, level: 1, connected: false } as never);
      const q = planRebrancher(far);
      expect(q.pousses).toEqual([]);
      expect(q.raison).toBe('loin');
    } finally { HEALING.perSec = 4; }
  });

  it('le budget limite le nombre de branches rebranchées (les plus précieuses d’abord)', () => {
    const s = createGame(7);
    s.stock.biomasse = 5000;
    rebuildDerived(s);
    const b = s.brain;
    // deux troncs coupés de longueurs différentes, de part et d’autre
    const ajoute = (k0: number, dir: number, n: number): void => {
      for (let i = 0; i < n; i++) s.segments.set(tkey(b.x + dir * (12 + i), b.y + k0), { x: b.x + dir * (12 + i), y: b.y + k0, parent: i ? tkey(b.x + dir * (11 + i), b.y + k0) : -1, hp: 10, maxHp: 10, flowed: 0, level: 1, connected: false } as never);
    };
    ajoute(8, 1, 4); ajoute(-8, -1, 9);
    const tout = planRebrancher(s);
    expect(tout.pousses.length).toBe(2);
    expect(tout.pousses[0].coupure.segments.length).toBe(9);
    s.stock.biomasse = Math.ceil(tout.pousses[0].plan.cost) + 1;
    const peu = planRebrancher(s);
    expect(peu.pousses.length).toBe(1);
    expect(peu.pousses[0].coupure.segments.length).toBe(9);
    expect((peu.cout.biomasse || 0)).toBeLessThanOrEqual(s.stock.biomasse);
  });
});
