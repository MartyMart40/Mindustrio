/** Conseil de siège : cible, besoins dans l'ordre, textes, gestes « Fais-le » et planificateurs purs. */
import { describe, expect, it } from 'vitest';
import { SIEGE, distanceDeFeu, planCamp, planSiege, pointDuCamp, porteeBombarde } from '../../src/sim/auto';
import { serialize } from '../../src/sim/save';
import { createGame } from '../../src/sim/sim';
import type { GameState, Organ, OrganId, Segment } from '../../src/sim/types';
import { tkey } from '../../src/sim/types';
import { bilanGeste, gesteDuGuide, texteGeste } from '../../src/ui/auto';
import { OBJECTIFS_SIEGE, besoinSiege, cibleDeSiege, etatSiege, siegeAdvice } from '../../src/ui/conquete';
import { objectiveList } from '../../src/ui/objectives';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

let nextId = 9000;
function addOrgan(s: GameState, type: OrganId, x: number, y: number, connected = true): Organ {
  const o = { id: nextId++, type, x, y, hp: 100, maxHp: 100, connected, cooldown: 0, building: 0 } as Organ;
  s.organs.set(o.id, o);
  return o;
}
function addSegment(s: GameState, x: number, y: number, connected = true): void {
  const g = { x, y, parent: -1, hp: 10, maxHp: 10, flowed: 0, level: 1, item: null, progress: 0, rooted: false, organ: 0, connected } as unknown as Segment;
  s.segments.set(tkey(x, y), g);
}

/** Une partie au stade Cortex, premier bastion debout, calme. */
function partie(): GameState {
  const s = createGame(7);
  s.evo.stage = 4;
  s.waves.number = 6;
  s.waves.phase = 'calme';
  s.stock.biomasse = 5000;
  s.stock.chitine = 500;
  s.stock.or = 500;
  s.stock.fer = 500;
  s.stock.methane = 400;
  return s;
}
const bastion1 = (s: GameState) => cibleDeSiege(s)!;
/** Tuiles de tapis en anneau autour de la cible, entre r0 et r1. */
function tapisAutour(s: GameState, cx: number, cy: number, r0: number, r1: number): void {
  for (let y = Math.floor(cy - r1); y <= Math.ceil(cy + r1); y++) {
    for (let x = Math.floor(cx - r1); x <= Math.ceil(cx + r1); x++) {
      const r = Math.hypot(x - cx, y - cy);
      if (r >= r0 && r <= r1) s.tapis.add(tkey(x, y));
    }
  }
}

describe('cible de siège', () => {
  it('le bastion debout le plus proche du cerveau, jamais la forteresse sous bouclier', () => {
    const s = partie();
    const c = bastion1(s);
    expect(c.kind).toBe('bastion');
    expect(c.nom).toMatch(/^le bastion \d$/);
    expect(c.de).toMatch(/^du bastion \d$/);
    for (const o of s.outposts.values()) if (o.kind === 'bastion' && Math.abs(o.x - c.x) <= 3 && Math.abs(o.y - c.y) <= 3) o.hp = 0;
    const c2 = cibleDeSiege(s)!;
    expect(c2.index).not.toBe(c.index);
    expect(c2.dist).toBeGreaterThanOrEqual(c.dist);
  });

  it('une forteresse ouverte devient la cible quand il ne reste aucun bastion', () => {
    const s = partie();
    for (const o of s.outposts.values()) if (o.kind === 'bastion') o.hp = 0;
    for (const o of s.outposts.values()) if (o.kind === 'forteresse') o.shielded = false;
    const c = cibleDeSiege(s)!;
    expect(c.kind).toBe('forteresse');
    expect(c.nom).toBe('la forteresse');
    for (const o of s.outposts.values()) if (o.kind === 'forteresse') o.shielded = true;
    expect(cibleDeSiege(s)).toBeNull();
  });
});

describe('besoins du siège, dans l’ordre', () => {
  it('d’abord la route : le réseau est loin de la cible', () => {
    const s = partie();
    const b = besoinSiege(s)!;
    expect(b.id).toBe('siege-route');
    expect(b.etat.camp).toBe(false);
  });

  it('puis les épines, les bombardes, le méthane, les couveuses, puis le siège en cours', () => {
    const s = partie();
    const c = bastion1(s);
    // le réseau arrive au camp
    const p = pointDuCamp(s, c).to;
    addSegment(s, p.x, p.y);
    const vu = (): string => besoinSiege(s)!.id;
    expect(vu()).toBe('siege-epine');
    for (let i = 0; i < 3; i++) addOrgan(s, 'epine', p.x + i, p.y + 1);
    expect(vu()).toBe('siege-bombarde');
    expect(besoinSiege(s)!.n).toBe(SIEGE.veut.bastion.bombarde);
    // une bombarde trop loin de la cible ne compte pas
    addOrgan(s, 'bombarde', c.x + 40, c.y);
    expect(etatSiege(s, c).bombardes).toBe(0);
    for (let i = 0; i < 2; i++) addOrgan(s, 'bombarde', p.x + i, p.y - 1);
    s.stock.methane = 5;
    expect(vu()).toBe('siege-methane');
    s.stock.methane = 400;
    expect(vu()).toBe('siege-couveuse');
    for (let i = 0; i < 2; i++) addOrgan(s, 'couveuse', p.x - 1 - i, p.y);
    expect(vu()).toBe('siege-feu');
  });

  it('les organes coupés du réseau ne comptent pas', () => {
    const s = partie();
    const c = bastion1(s);
    const p = pointDuCamp(s, c).to;
    addSegment(s, p.x, p.y);
    for (let i = 0; i < 3; i++) addOrgan(s, 'epine', p.x + i, p.y + 1, false);
    expect(besoinSiege(s)!.id).toBe('siege-epine');
    expect(besoinSiege(s)!.n).toBe(SIEGE.veut.bastion.epine);
  });

  it('rien pendant un assaut ni après la défaite', () => {
    const s = partie();
    s.waves.phase = 'assaut';
    expect(besoinSiege(s)).toBeNull();
    expect(siegeAdvice(s)).toBeNull();
    const t = partie();
    t.gameOver = true as never;
    expect(besoinSiege(t)).toBeNull();
  });

  it('la forteresse demande un camp plus fourni qu’un bastion', () => {
    expect(SIEGE.veut.forteresse.bombarde).toBeGreaterThan(SIEGE.veut.bastion.bombarde);
    expect(SIEGE.veut.forteresse.epine).toBeGreaterThan(SIEGE.veut.bastion.epine);
  });
});

describe('textes du conseil de siège', () => {
  it('route : le point à viser et la distance restante, avec Voir et Fais-le', () => {
    const s = partie();
    const a = siegeAdvice(s)!;
    expect(a.id).toBe('siege-route');
    expect(a.cible).toBe('camp');
    expect(a.outil).toBe('tentacule');
    expect(a.text).toMatch(/^Mène un tentacule à 12 tuiles du bastion \d \(encore \d+ tuiles\)$/);
    expect(a.step({ kind: 'aucun' }, true)).toContain('Voir');
    expect(a.step({ kind: 'aucun' }, true)).toContain('Fais-le');
    expect(a.step({ kind: 'tentacule' }, true)).toContain('Touche');
    expect(a.step({ kind: 'tentacule' }, false)).toContain('Clique');
  });

  it('organes : le nombre, l’intervalle de distance et l’outil à prendre', () => {
    const s = partie();
    const c = bastion1(s);
    const p = pointDuCamp(s, c).to;
    addSegment(s, p.x, p.y);
    const e = siegeAdvice(s)!;
    expect(e.id).toBe('siege-epine');
    expect(e.outil).toBe('epine');
    expect(e.poses).toBe(3);
    expect(e.text).toContain('3 épines');
    for (let i = 0; i < 3; i++) addOrgan(s, 'epine', p.x + i, p.y + 1);
    const b = siegeAdvice(s)!;
    expect(b.id).toBe('siege-bombarde');
    expect(b.outil).toBe('bombarde');
    expect(b.text).toContain('2 bombardes');
    expect(b.text).toContain(String(Math.ceil(distanceDeFeu(c))));
    expect(b.text).toContain(String(Math.floor(porteeBombarde(s))));
    expect(b.step({ kind: 'organe', organ: 'bombarde' }, true)).toContain('Poser');
    expect(b.step({ kind: 'aucun' }, true)).toContain('Attaque');
  });

  it('aucun texte ne contient de tiret long', () => {
    const s = partie();
    const c = bastion1(s);
    const p = pointDuCamp(s, c).to;
    const textes: string[] = [];
    const noter = (): void => {
      const a = siegeAdvice(s);
      if (!a) return;
      textes.push(a.text);
      for (const tool of [{ kind: 'aucun' }, { kind: 'tentacule' }, { kind: 'organe', organ: 'bombarde' }, { kind: 'organe', organ: 'epine' }, { kind: 'organe', organ: 'couveuse' }]) {
        for (const touch of [true, false]) textes.push(a.step(tool, touch));
      }
    };
    noter();
    addSegment(s, p.x, p.y);
    noter();
    for (let i = 0; i < 3; i++) addOrgan(s, 'epine', p.x + i, p.y + 1);
    noter();
    for (let i = 0; i < 2; i++) addOrgan(s, 'bombarde', p.x + i, p.y - 1);
    s.stock.methane = 5;
    noter();
    s.stock.methane = 400;
    noter();
    for (let i = 0; i < 2; i++) addOrgan(s, 'couveuse', p.x - 1 - i, p.y);
    noter();
    expect(textes.length).toBeGreaterThan(20);
    for (const t of textes) expect(t).not.toMatch(NO_DASH);
  });

  it('le guide propose le siège pendant la conquête seulement', () => {
    expect(OBJECTIFS_SIEGE).toContain('bastion');
    const ids = objectiveList(createGame(7)).map((o) => o.id);
    for (const id of OBJECTIFS_SIEGE) expect(ids).toContain(id);
    const bastion = objectiveList(createGame(7)).find((o) => o.id === 'bastion')!;
    expect(bastion.text).not.toMatch(NO_DASH);
    expect(bastion.text).toContain('bombardes');
  });
});

describe('planCamp : le tentacule vers le camp', () => {
  it('trace un tentacule payable depuis le réseau jusqu’à 12 tuiles de la cible, sans modifier l’état', () => {
    const s = partie();
    const c = bastion1(s);
    const avant = serialize(s);
    const pc = planCamp(s, c)!;
    expect(pc).not.toBeNull();
    expect(pc.plan.ok).toBe(true);
    expect(pc.plan.path.length).toBeGreaterThan(0);
    expect(Math.hypot(pc.to.x - c.x, pc.to.y - c.y)).toBeGreaterThan(SIEGE.camp - 1.5);
    expect(Math.hypot(pc.to.x - c.x, pc.to.y - c.y)).toBeLessThan(SIEGE.camp + 1.5);
    expect(serialize(s)).toBe(avant);
  });

  it('null quand le réseau est déjà au camp', () => {
    const s = partie();
    const c = bastion1(s);
    const p = pointDuCamp(s, c).to;
    addSegment(s, p.x, p.y);
    expect(planCamp(s, c)).toBeNull();
  });

  it('plan non payable quand la biomasse manque (le geste est alors caché)', () => {
    const s = partie();
    s.stock.biomasse = 1;
    const c = bastion1(s);
    const pc = planCamp(s, c)!;
    expect(pc.plan.ok).toBe(false);
    expect(gesteDuGuide(s, 'siege-route')).toBeNull();
  });
});

describe('planSiege : organes autour de la cible', () => {
  function campEquipe(): { s: GameState; c: ReturnType<typeof bastion1> } {
    const s = partie();
    const c = bastion1(s);
    tapisAutour(s, c.x, c.y, 8, 22);
    return { s, c };
  }

  it('bombardes entre la distance de feu et leur portée, écartées, payables, sans modifier l’état', () => {
    const { s, c } = campEquipe();
    const avant = serialize(s);
    const plan = planSiege(s, c, 'bombarde', 3);
    expect(plan.poses.length).toBeGreaterThan(0);
    for (const p of plan.poses) {
      expect(p.organ).toBe('bombarde');
      const r = Math.hypot(p.x - c.x, p.y - c.y);
      expect(r).toBeGreaterThanOrEqual(distanceDeFeu(c));
      expect(r).toBeLessThanOrEqual(porteeBombarde(s));
    }
    for (let i = 0; i < plan.poses.length; i++) for (let j = i + 1; j < plan.poses.length; j++) {
      expect(Math.max(Math.abs(plan.poses[i].x - plan.poses[j].x), Math.abs(plan.poses[i].y - plan.poses[j].y))).toBeGreaterThanOrEqual(2);
    }
    expect(plan.cout.biomasse).toBe(120 * plan.poses.length);
    expect(serialize(s)).toBe(avant);
  });

  it('épines et couveuses hors de portée des canons', () => {
    const { s, c } = campEquipe();
    for (const organ of ['epine', 'couveuse'] as const) {
      const plan = planSiege(s, c, organ, 4);
      expect(plan.poses.length).toBeGreaterThan(0);
      for (const p of plan.poses) expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeGreaterThanOrEqual(distanceDeFeu(c));
    }
  });

  it('le résultat ne dépend pas de l’ordre du tapis', () => {
    const a = campEquipe();
    const b = campEquipe();
    const ks = [...b.s.tapis].reverse();
    b.s.tapis.clear();
    for (const k of ks) b.s.tapis.add(k);
    expect(planSiege(b.s, b.c, 'bombarde', 3)).toEqual(planSiege(a.s, a.c, 'bombarde', 3));
  });

  it('s’arrête quand la biomasse manque, rien hors du tapis', () => {
    const { s, c } = campEquipe();
    s.stock.biomasse = 130;
    expect(planSiege(s, c, 'bombarde', 3, { reserve: 0 }).poses.length).toBe(1);
    const t = partie();
    expect(planSiege(t, bastion1(t), 'bombarde', 3).poses.length).toBe(0);
    expect(planSiege(s, c, 'bombarde', 0).poses.length).toBe(0);
  });
});

describe('Fais-le pour le siège', () => {
  it('route : un geste « camp » avec le tentacule à pousser, texte et bilan lisibles', () => {
    const s = partie();
    const g = gesteDuGuide(s, 'siege-route')!;
    expect(g.genre).toBe('camp');
    expect(g.pousse!.plan.ok).toBe(true);
    const t = texteGeste(g);
    expect(t.action).toBe('Pousser');
    expect(t.text).toMatch(/^Tentacule vers le camp de siège du bastion \d : \d+ tuiles?, \d+ de biomasse$/);
    expect(bilanGeste(g, 1)).toBe('Tentacule lancé vers le camp de siège.');
    expect(t.text + bilanGeste(g, 1)).not.toMatch(NO_DASH);
  });

  it('un autre conseil que le besoin du moment ne donne pas de geste', () => {
    const s = partie();
    expect(gesteDuGuide(s, 'siege-bombarde')).toBeNull();
    expect(gesteDuGuide(s, 'siege-feu')).toBeNull();
    expect(gesteDuGuide(s, 'siege-methane')).toBeNull();
  });

  it('organes : un geste « siege » avec les poses du plan', () => {
    const s = partie();
    const c = bastion1(s);
    const p = pointDuCamp(s, c).to;
    addSegment(s, p.x, p.y);
    tapisAutour(s, c.x, c.y, 8, 22);
    const g = gesteDuGuide(s, 'siege-epine')!;
    expect(g.genre).toBe('siege');
    expect(g.organ).toBe('epine');
    expect(g.plan.poses.length).toBeGreaterThan(0);
    const t = texteGeste(g);
    expect(t.action).toBe('Poser');
    expect(t.text).toContain('au camp de siège du bastion');
    expect(bilanGeste(g, 2)).toBe('2 épines posées au camp de siège.');
    expect(bilanGeste(g, 0)).toBe('Rien n’a pu être posé.');
  });
});
