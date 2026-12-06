// Pluie de météores : minuterie, annonce, impacts (dégâts en zone), fragments célestes (nœuds de ressource, absorption,
// disparition), escouades humaines, haut fait, sauvegarde en pleine pluie, déterminisme, rendu (fonctions pures) et textes.
// Sur le vrai monde (sans simulacre).
import { describe, expect, it } from 'vitest';

import { HUMANS, METEORES, NODES } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { estFragment, tickMeteores } from '../src/sim/meteores';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { NodeKind, TPS, Terrain, tkey } from '../src/sim/types';
import type { GameState, ImpactMeteore, Organ, Outpost, Segment, SimEvent } from '../src/sim/types';
import { defenseAdvice } from '../src/ui/defense';
import { HAUTS_FAITS } from '../src/ui/hautsFaits';
import {
  CONSEIL_METEORES, fragmentAConseiller, fragmentRelieTexte, impactTexte, matiereTexte, meteoresAnnonceJournal, meteoresAnnonceTexte, meteoresFinTexte,
} from '../src/ui/meteores';
import { badgePluie, meteoBadge } from '../src/ui/regles';
import { Traces } from '../src/render/traces';
import {
  DUREE_FLASH, ageFlash, cibleVoir, couleurDanger, couleurFragment, dessinerMeteores, fragmentLePlusProche, opaciteFragment, pluieVisible,
  positionMeteore, progresChute, progresOmbre,
} from '../src/render/meteores';
import { nodeAt, terrainAt } from '../src/sim/world';

/** Partie réelle au stade 2, en plein répit (l'assaut est loin), prête à annoncer une pluie tout de suite. */
function partie(seed = 3): GameState {
  const s = createGame(seed, { planet: 1 });
  s.evo.stage = METEORES.fromStage;
  s.waves.phase = 'calme';
  s.waves.timer = 1_000_000;
  s.meteores = { next: 0, count: 0, relies: 0, voles: 0, frags: [] };
  return s;
}
const evs = (s: GameState, type: SimEvent['type']): SimEvent[] => s.events.filter((e) => e.type === type);
function step(s: GameState, n: number): void { for (let i = 0; i < n; i++) { tick(s); if (s.waves.timer < 100000) s.waves.timer = 1_000_000; } }
function until(s: GameState, ok: () => boolean, max: number): boolean {
  for (let i = 0; i < max; i++) { if (ok()) return true; step(s, 1); }
  return ok();
}
/** Amène la partie jusqu'à la pluie en cours. */
function jusquALaPluie(s: GameState): void { expect(until(s, () => s.meteores?.cur?.phase === 'pluie', 40 * TPS)).toBe(true); }
/** Amène la partie jusqu'à la fin de la pluie. */
function jusquALaFin(s: GameState): void { expect(until(s, () => s.meteores?.cur === undefined && (s.meteores?.count ?? 0) > 0, 80 * TPS)).toBe(true); }
/** Une tuile de sol libre à `d` tuiles à l'est du cerveau (ou plus loin), pour y faire tomber un impact. */
function solPres(s: GameState, d: number): { x: number; y: number } {
  for (let k = 0; k < 80; k++) {
    for (const dy of [0, 2, -2, 4, -4]) {
      const x = s.brain.x + d + k, y = s.brain.y + dy;
      if (terrainAt(s, x, y) === Terrain.Sol && nodeAt(s, x, y) === null) return { x, y };
    }
  }
  throw new Error('pas de sol');
}
function addPost(s: GameState, x: number, y: number, kind: Outpost['kind'] = 'bastion'): Outpost {
  const id = s.nextId++;
  const o: Outpost = { id, x, y, hp: 900, maxHp: 900, cooldown: 0, spawnTimer: 99999, level: 1, kind };
  s.outposts.set(id, o);
  return o;
}
function addSeg(s: GameState, x: number, y: number): Segment {
  const seg: Segment = { x, y, parent: -1, hp: 400, maxHp: 400, flowed: 0, level: 1, item: null, progress: 0, rooted: false, absorbTimer: 0, connected: true, organ: 0, rr: 0 };
  s.segments.set(tkey(x, y), seg);
  return seg;
}

describe('annonce', () => {
  it('rien avant le stade 2, ni pendant un assaut, ni pendant un convoi', () => {
    const a = partie(); a.evo.stage = 1;
    step(a, 3 * TPS);
    expect(a.meteores?.cur).toBeUndefined();
    const b = partie(); b.waves.phase = 'assaut'; b.waves.queue = ['soldat']; b.waves.spawnTimer = 1e9;
    step(b, 3 * TPS);
    expect(b.meteores?.cur).toBeUndefined();
    expect(evs(b, 'meteoresAnnonce')).toHaveLength(0);
    const c = partie();
    c.convoi = { next: 1e9, count: 1, pillages: 0, cur: { id: 1, phase: 'annonce', departAt: 1e9, route: [{ x: 0, y: 0 }, { x: 5, y: 5 }], to: 0, from: 0, trucks: 2, escort: 2, side: 'nord', killed: 0, arrived: 0, loot: {} } };
    step(c, 3 * TPS);
    expect(c.meteores?.cur).toBeUndefined();
  });

  it('pas d\'annonce si le prochain assaut est trop proche', () => {
    const s = partie();
    for (let i = 0; i < 3 * TPS; i++) { tick(s); s.waves.timer = 40 * TPS; }
    expect(s.meteores?.cur).toBeUndefined();
  });

  it('le convoi ne s\'annonce pas pendant la pluie', () => {
    const s = partie();
    s.convoi = { next: 1e9, count: 0, pillages: 0 };
    expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
    s.convoi.next = 0;
    step(s, 3 * TPS);
    expect(s.convoi?.cur).toBeUndefined();
    jusquALaFin(s);
    step(s, 3 * TPS);
    expect(s.convoi?.cur).toBeDefined();
  });

  it('au stade 2, la minuterie est tirée une fois : 12 à 20 minutes', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = createGame(seed, { planet: 1 });
      s.evo.stage = 2;
      tickMeteores(s);
      const d = (s.meteores?.next ?? 0) - s.tick;
      expect(d).toBeGreaterThanOrEqual(12 * 60 * TPS);
      expect(d).toBeLessThanOrEqual(20 * 60 * TPS);
    }
  });

  it('annonce 20 s avant : 6 à 10 impacts sur du sol, au moins un près de la colonie, la plupart plus loin', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = partie(seed);
      expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
      const cur = s.meteores!.cur!;
      expect(cur.phase).toBe('annonce');
      expect(cur.startAt - s.tick).toBeLessThanOrEqual(METEORES.announce);
      expect(cur.startAt - s.tick).toBeGreaterThan(METEORES.announce - 2 * TPS);
      expect(cur.impacts.length).toBeGreaterThanOrEqual(METEORES.n.min);
      expect(cur.impacts.length).toBeLessThanOrEqual(METEORES.n.max);
      const near = cur.impacts.filter((i) => i.near);
      expect(near.length).toBeGreaterThanOrEqual(1);
      expect(cur.impacts.filter((i) => !i.near).length).toBeGreaterThan(near.length);
      for (const im of cur.impacts) {
        expect(terrainAt(s, im.x, im.y)).toBe(Terrain.Sol);
        expect(im.at).toBeGreaterThanOrEqual(cur.startAt);
        expect(im.at).toBeLessThanOrEqual(cur.startAt + METEORES.duree);
        const d = Math.hypot(im.x - s.brain.x - 0.5, im.y - s.brain.y - 0.5);
        if (im.near) expect(d).toBeLessThanOrEqual(METEORES.proche.max + 1.5);
        else expect(d).toBeGreaterThanOrEqual(METEORES.loin.min - 1.5);
      }
      const ev = evs(s, 'meteoresAnnonce')[0] as Extract<SimEvent, { type: 'meteoresAnnonce' }>;
      expect(ev.n).toBe(cur.impacts.length);
    }
  });

  it('les impacts tombent pendant 30 s, puis la prochaine pluie est tirée 12 à 20 minutes plus loin', () => {
    const s = partie();
    jusquALaPluie(s);
    const t0 = s.tick;
    jusquALaFin(s);
    expect(s.tick - t0).toBeLessThan(METEORES.duree + 5 * TPS);
    expect(evs(s, 'meteoresDebut')).toHaveLength(1);
    expect(evs(s, 'meteoresFin')).toHaveLength(1);
    const d = s.meteores!.next - s.tick;
    expect(d).toBeGreaterThanOrEqual(12 * 60 * TPS);
    expect(d).toBeLessThanOrEqual(20 * 60 * TPS);
  });
});

describe('impact', () => {
  it('blesse en zone organes, tentacules, humains et bastions, pas ce qui est loin', () => {
    const s = partie();
    expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
    const cur = s.meteores!.cur!;
    const im = cur.impacts[0];
    const tx = Math.floor(im.x), ty = Math.floor(im.y);
    until(s, () => s.tick >= im.at - 1, 60 * TPS); // tout est posé juste avant l'impact
    const seg = addSeg(s, tx + 1, ty);
    const loin = addSeg(s, tx + 12, ty);
    const org: Organ = { id: s.nextId++, type: 'epine', x: tx, y: ty + 1, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0 };
    s.organs.set(org.id, org); s.organAt.set(tkey(org.x, org.y), org.id);
    const h = spawnHuman(s, 'soldat', im.x, im.y);
    h.x = im.x; h.y = im.y; h.hp = 1000; h.maxHp = 1000;
    const post = addPost(s, tx, ty - 1);
    until(s, () => im.done, 40 * TPS);
    expect(im.done).toBe(true);
    const ev = evs(s, 'meteoreImpact')[0] as Extract<SimEvent, { type: 'meteoreImpact' }>;
    expect(ev.x).toBe(im.x);
    expect(ev.segments).toBeGreaterThanOrEqual(1);
    expect(ev.organes).toBeGreaterThanOrEqual(1);
    expect(ev.humains).toBeGreaterThanOrEqual(1);
    expect(ev.postes).toBeGreaterThanOrEqual(1);
    expect(seg.hp).toBeLessThan(400);
    expect(s.organs.get(org.id)?.hp ?? 0).toBeLessThan(100);
    expect(h.hp).toBeLessThan(1000);
    expect(post.hp).toBeLessThan(900);
    expect(loin.hp).toBe(400);
  });

  it('chaque impact laisse un fragment céleste : un nœud de ressource de la tuile, avec sa quantité', () => {
    const s = partie();
    jusquALaPluie(s);
    jusquALaFin(s);
    const m = s.meteores!;
    expect(m.frags.length).toBeGreaterThanOrEqual(METEORES.n.min - 1);
    const kinds = new Set<number>();
    for (const f of m.frags) {
      expect(estFragment(f.kind)).toBe(true);
      kinds.add(f.kind);
      const n = nodeAt(s, f.x, f.y);
      expect(n).not.toBeNull();
      expect(n!.kind).toBe(f.kind);
      expect(n!.amount).toBeGreaterThan(0);
      expect(f.expire - f.born).toBe(METEORES.vie);
      expect(['ichor', 'neurogel', 'or']).toContain(NODES[f.kind].item);
    }
    expect(m.frags.length).toBe(evs(s, 'meteoreImpact').length);
  });

  it('un fragment disparaît au bout de 3 minutes', () => {
    const s = partie();
    jusquALaPluie(s);
    jusquALaFin(s);
    const f = s.meteores!.frags[0];
    // personne ne vient le chercher : on retire les sites humains
    s.outposts.clear();
    until(s, () => s.tick >= f.expire - 2, 200 * TPS);
    expect(s.meteores!.frags.some((x) => x.id === f.id)).toBe(true);
    step(s, 20);
    expect(s.meteores!.frags.some((x) => x.id === f.id)).toBe(false);
    expect(nodeAt(s, f.x, f.y)).toBeNull();
  });
});

describe('tentacule', () => {
  it('un tentacule posé sur un fragment l\'absorbe comme un gisement : la matière rare arrive au stock, le relié est compté', () => {
    const s = partie();
    expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
    const im = s.meteores!.cur!.impacts[0];
    // l'impact tombe sur du sol sans rien : on le déplace tout près du cerveau pour y relier un tentacule à la main
    const p = solPres(s, 5);
    im.x = p.x + 0.5; im.y = p.y + 0.5;
    jusquALaPluie(s);
    until(s, () => im.done, 40 * TPS);
    const f = s.meteores!.frags.find((x) => Math.abs(x.x - p.x) <= 2 && Math.abs(x.y - p.y) <= 2)!;
    expect(f).toBeDefined();
    s.outposts.clear();
    s.stock.biomasse = 5000;
    const matiere = NODES[f.kind].item;
    const avant = s.stock[matiere];
    const r = applyCommand(s, { type: 'pousser', from: { x: s.brain.x, y: s.brain.y }, to: { x: f.x, y: f.y } });
    expect(r.ok).toBe(true);
    expect(until(s, () => s.stock[matiere] > avant, 90 * TPS)).toBe(true);
    expect(s.meteores!.relies).toBe(1);
    expect(f.rel).toBe(true);
    const ev = evs(s, 'fragmentRelie')[0] as Extract<SimEvent, { type: 'fragmentRelie' }>;
    expect(ev.kind).toBe(f.kind);
    expect(ev.total).toBe(1);
  });
});

describe('escouades humaines', () => {
  it('un bastion proche envoie une petite escouade après un délai ; arrivée, le fragment disparaît', () => {
    const s = partie();
    expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
    const im = s.meteores!.cur!.impacts[0];
    const p = solPres(s, 14);
    im.x = p.x + 0.5; im.y = p.y + 0.5;
    s.outposts.clear();
    // un bastion sur du sol, à une trentaine de tuiles
    const bp = solPres(s, 38);
    addPost(s, bp.x, bp.y);
    jusquALaPluie(s);
    until(s, () => im.done, 40 * TPS);
    const f = s.meteores!.frags.find((x) => Math.abs(x.x - p.x) <= 2 && Math.abs(x.y - p.y) <= 2)!;
    expect(f).toBeDefined();
    // pas avant le délai
    step(s, METEORES.delaiEscouade - 40);
    expect([...s.humans.values()].filter((h) => h.frag === f.id)).toHaveLength(0);
    expect(until(s, () => [...s.humans.values()].some((h) => h.frag === f.id), 3 * TPS)).toBe(true);
    const squad = [...s.humans.values()].filter((h) => h.frag === f.id);
    expect(squad.length).toBeGreaterThanOrEqual(METEORES.soldats.min);
    expect(squad.length).toBeLessThanOrEqual(METEORES.soldats.max);
    for (const h of squad) expect(HUMANS[h.type].flying).toBeFalsy();
    for (const h of squad) { h.x = p.x + 0.5; h.y = p.y + 0.5; }
    step(s, 3);
    expect(s.meteores!.frags.some((x) => x.id === f.id)).toBe(false);
    expect(nodeAt(s, f.x, f.y)).toBeNull();
    expect(s.meteores!.voles).toBe(1);
    expect(evs(s, 'fragmentPris').length).toBe(1);
    step(s, 3);
    expect([...s.humans.values()].filter((h) => h.frag === f.id)).toHaveLength(0); // les autres de l'escouade rentrent
  });

  it('pas plus de deux escouades à la fois, et aucune sans site humain à portée', () => {
    const s = partie();
    jusquALaPluie(s);
    jusquALaFin(s);
    s.outposts.clear();
    step(s, METEORES.delaiEscouade + 3 * TPS);
    expect([...s.humans.values()].filter((h) => h.frag !== undefined)).toHaveLength(0);
    const b = partie(4);
    jusquALaPluie(b);
    jusquALaFin(b);
    for (const f of b.meteores!.frags) { f.born = b.tick - METEORES.delaiEscouade; }
    addPost(b, Math.round(b.brain.x), Math.round(b.brain.y) + 6, 'bastion');
    step(b, 12);
    const ids = new Set([...b.humans.values()].filter((h) => h.frag !== undefined).map((h) => h.frag));
    expect(ids.size).toBeLessThanOrEqual(METEORES.maxEscouades);
  });
});

describe('assaut', () => {
  it('une escouade rentre quand un assaut commence', () => {
    const s = partie();
    jusquALaPluie(s);
    jusquALaFin(s);
    const f = s.meteores!.frags[0];
    const h = spawnHuman(s, 'soldat', s.brain.x + 20, s.brain.y);
    h.frag = f.id; h.dest = { x: f.x + 0.5, y: f.y + 0.5 };
    s.waves.phase = 'assaut'; s.waves.queue = ['soldat']; s.waves.spawnTimer = 1e9;
    step(s, TPS + 2);
    expect(s.humans.has(h.id)).toBe(false);
  });
});

describe('haut fait', () => {
  it('Chasseur d\'étoiles : relier 5 fragments', () => {
    const hf = HAUTS_FAITS.find((h) => h.id === 'chasseur-etoiles')!;
    expect(hf).toBeDefined();
    const s = partie();
    expect(hf.test(s)).toBe(false);
    s.meteores!.relies = 4;
    expect(hf.test(s)).toBe(false);
    s.meteores!.relies = 5;
    expect(hf.test(s)).toBe(true);
    delete s.meteores;
    expect(hf.test(s)).toBe(false);
  });
});

describe('sauvegarde', () => {
  it('aller-retour en pleine pluie : même état, même suite, fragments inscrits dans le monde', () => {
    const a = partie();
    jusquALaPluie(a);
    until(a, () => a.meteores!.cur!.impacts.filter((i) => i.done).length >= 3, 40 * TPS);
    expect(a.meteores!.frags.length).toBeGreaterThanOrEqual(3);
    const texte = serialize(a);
    const b = deserialize(texte);
    expect(serialize(b)).toBe(texte);
    expect(b.meteores!.frags).toEqual(a.meteores!.frags);
    expect(b.meteores!.cur).toEqual(a.meteores!.cur);
    for (const f of b.meteores!.frags) {
      const n = nodeAt(b, f.x, f.y);
      expect(n?.kind).toBe(f.kind);
      expect(n?.amount).toBe(nodeAt(a, f.x, f.y)?.amount);
    }
    for (let i = 0; i < 70 * TPS; i++) { tick(a); tick(b); a.waves.timer = b.waves.timer = 1_000_000; }
    expect(serialize(b)).toBe(serialize(a));
    expect(evs(b, 'meteoresFin').length).toBe(evs(a, 'meteoresFin').length);
  });

  it('une ancienne sauvegarde sans pluie se recharge et la minuterie repart', () => {
    const a = partie();
    const raw = JSON.parse(serialize(a));
    delete raw.meteores;
    const b = deserialize(JSON.stringify(raw));
    expect(b.meteores).toBeUndefined();
    b.evo.stage = 2;
    tickMeteores(b);
    expect(b.meteores!.next).toBeGreaterThan(b.tick);
  });
});

describe('déterminisme', () => {
  it('deux parties de même graine ont les mêmes impacts, fragments et escouades', () => {
    const run = (): string => {
      const s = partie(9);
      addPost(s, Math.round(s.brain.x) + 25, Math.round(s.brain.y));
      const evts: string[] = [];
      for (let i = 0; i < 120 * TPS; i++) {
        tick(s); s.waves.timer = 1_000_000;
        for (const e of s.events) if (e.type.startsWith('meteore') || e.type.startsWith('fragment')) evts.push(s.tick + JSON.stringify(e));
        s.events.length = 0;
      }
      return evts.join('|') + JSON.stringify(s.meteores) + serialize(s).length;
    };
    expect(run()).toBe(run());
  });
});

describe('rendu (fonctions pures)', () => {
  const im: ImpactMeteore = { x: 10.5, y: 20.5, at: 1000, near: false, done: false, ang: -1.2 };
  it('l\'ombre apparaît 2 s avant l\'impact et grossit jusqu\'à lui', () => {
    expect(progresOmbre(im, 1000 - METEORES.ombre - 1)).toBeNull();
    expect(progresOmbre(im, 1000 - METEORES.ombre)).toBeCloseTo(0, 5);
    expect(progresOmbre(im, 1000 - METEORES.ombre / 2)).toBeCloseTo(0.5, 5);
    expect(progresOmbre(im, 1000)).toBeCloseTo(1, 5);
    expect(progresOmbre(im, 1001)).toBeNull();
  });
  it('la chute, le flash et la position du météore', () => {
    expect(progresChute(im, 1000 - METEORES.chute - 1)).toBeNull();
    expect(progresChute(im, 1000)).toBeCloseTo(1, 5);
    expect(ageFlash(im, 999)).toBeNull();
    expect(ageFlash(im, 1000)).toBe(0);
    expect(ageFlash(im, 1000 + DUREE_FLASH)).toBeNull();
    const haut = positionMeteore(im, 0), bas = positionMeteore(im, 1);
    expect(bas.x).toBeCloseTo(im.x, 5); expect(bas.y).toBeCloseTo(im.y, 5);
    expect(haut.y).toBeLessThan(im.y - 10); // il vient du ciel
  });
  it('couleurs : un danger et un fragment lisibles dans chaque mode', () => {
    expect(couleurDanger('normales')).not.toBe(couleurDanger('contraste'));
    expect(couleurDanger('daltonisme')).toBe('#ffffff');
    expect(couleurFragment(NodeKind.FragmentOr, 'normales')).toBe(NODES[NodeKind.FragmentOr].color);
    expect(couleurFragment(NodeKind.FragmentOr, 'daltonisme')).toBe('#ffffff');
  });
  it('le fragment clignote à la fin de sa vie (sauf en Effets réduits : fondu)', () => {
    const f = { id: 1, x: 0, y: 0, kind: NodeKind.FragmentOr, born: 0, expire: 5400 };
    expect(opaciteFragment(f, 100, false)).toBe(1);
    expect(opaciteFragment(f, 5400 - 10 * TPS, true)).toBeGreaterThan(0.3);
    expect(opaciteFragment(f, 5400 - 10 * TPS, true)).toBeLessThan(1);
    expect(opaciteFragment(f, 5400, false)).toBe(0);
  });
  it('cibleVoir : le fragment le plus proche, sinon l\'impact à venir le plus proche de la colonie', () => {
    const s = partie();
    expect(cibleVoir(s)).toBeNull();
    expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
    const cible = cibleVoir(s)!;
    const near = s.meteores!.cur!.impacts.filter((i) => i.near)[0];
    expect(cible).toEqual({ x: near.x, y: near.y });
    s.meteores!.frags.push({ id: 1, x: 100, y: 100, kind: NodeKind.FragmentOr, born: 0, expire: 9999 }, { id: 2, x: 7, y: 8, kind: NodeKind.FragmentIchor, born: 0, expire: 9999 });
    expect(cibleVoir(s)).toEqual({ x: 7.5, y: 8.5 });
    expect(fragmentLePlusProche(s, 90, 90)!.id).toBe(1);
    expect(pluieVisible(s)).toBe(true);
  });
  it('dessine sans erreur, avec ou sans Effets réduits, en pleine pluie', () => {
    const noop = (): unknown => undefined;
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true }) as unknown as CanvasRenderingContext2D;
    const s = partie();
    jusquALaPluie(s);
    for (let i = 0; i < 20 * TPS; i++) {
      step(s, 1);
      if (i % 5 === 0) for (const o of [{ calme: false, lowDetail: false, mode: 'normales' }, { calme: true, lowDetail: true, mode: 'daltonisme' }]) dessinerMeteores(ctx, s, -200, -200, 200, 200, i / 30, 20, o);
    }
  });
  it('un impact laisse un cratère durable dans les traces de bataille', () => {
    const t = new Traces();
    t.depuisEvenement({ type: 'meteoreImpact', x: 3, y: 4, organes: 0, segments: 0, humains: 0, postes: 0 });
    const c = t.liste.find((x) => x.kind === 'crater')!;
    expect(c).toBeDefined();
    expect(c.dur).toBeGreaterThan(100);
  });
});

describe('interface', () => {
  it('badge : annonce, puis pluie en cours, puis rien', () => {
    const s = partie();
    expect(badgePluie(s)).toBeNull();
    expect(until(s, () => s.meteores?.cur !== undefined, 3 * TPS)).toBe(true);
    const a = meteoBadge(s)!;
    expect(a.etat).toBe('annonce');
    expect(a.text).toMatch(/^Météores dans \d+ s$/);
    jusquALaPluie(s);
    const b = meteoBadge(s)!;
    expect(b.etat).toBe('actif');
    expect(b.text).toMatch(/^Météores \d+ s$/);
    jusquALaFin(s);
    expect(meteoBadge(s)).toBeNull();
  });

  it('le conseil « Relie un fragment céleste avant les humains » passe devant les autres tant qu\'un fragment est libre', () => {
    const s = partie();
    expect(fragmentAConseiller(s)).toBeNull();
    jusquALaPluie(s);
    jusquALaFin(s);
    s.outposts.clear();
    const adv = defenseAdvice(s, { net: 1 })!;
    expect(adv.id).toBe('def-fragment');
    expect(adv.cible).toBe('fragment');
    expect(adv.text).toBe('Relie un fragment céleste avant les humains');
    for (const f of s.meteores!.frags) f.rel = true;
    expect(defenseAdvice(s, { net: 1 })?.id).not.toBe('def-fragment');
  });

  it('textes : annonce, journal, matière, bilan', () => {
    expect(meteoresAnnonceTexte()).toBe('Une pluie de météores approche');
    expect(meteoresAnnonceJournal(8)).toContain('8 météores');
    expect(CONSEIL_METEORES).toContain('fragment céleste');
    expect(matiereTexte(NodeKind.FragmentIchor)).toBe('ichor');
    expect(fragmentRelieTexte(NodeKind.FragmentOr, 2)).toContain('2 fragments reliés');
    expect(impactTexte({ type: 'meteoreImpact', x: 0, y: 0, organes: 0, segments: 0, humains: 0, postes: 0 })).toBeNull();
    expect(impactTexte({ type: 'meteoreImpact', x: 0, y: 0, organes: 2, segments: 1, humains: 0, postes: 0 })).toContain('2 organes touchés');
    expect(meteoresFinTexte({ type: 'meteoresFin', relies: 0, pris: 0, restants: 0 })).toBe('La pluie de météores est finie.');
    for (const t of [meteoresAnnonceJournal(7), CONSEIL_METEORES, meteoresFinTexte({ type: 'meteoresFin', relies: 0, pris: 0, restants: 3 })]) expect(t).not.toMatch(/[\u2013\u2014]/);
  });
});
