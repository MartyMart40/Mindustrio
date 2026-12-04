/** Plans à coller, partie interface : carnet, textes, lecture de source. */
import { afterEach, describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { ORGANS } from '../../src/content/content';
import { createGame } from '../../src/sim/sim';
import { capturerPlan, PLANS } from '../../src/sim/plans';
import type { CollePlan, PlanItem } from '../../src/sim/plans';
import type { Organ } from '../../src/sim/types';
import { tkey } from '../../src/sim/types';
import {
  PLANS_KEY, ajouterPlan, bilanColle, ecrireCarnet, libelleColler, libelleCopier, lireCarnet,
  planCourant, planSuivant, resumePlan, texteColle, validerCarnet,
} from '../../src/ui/plans';
import type { Carnet } from '../../src/ui/plans';
import { NOUVEAUTES } from '../../src/ui/nouveautes';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');
const src = (p: string): string => readFileSync(p, 'utf8') as string;
const P = ORGANS.paroi.name.toLowerCase();
const VIDE: Carnet = { plans: [], courant: 0 };
const ep = (dx: number, dy: number): PlanItem => ({ organ: 'epine', dx, dy });
const plan1 = (): PlanItem[] => [ep(0, 0), ep(1, 0)];
const plan2 = (): PlanItem[] => [ep(0, 0), ep(2, 0)];
const plan3 = (): PlanItem[] => [ep(0, 0), ep(3, 0)];
const plan4 = (): PlanItem[] => [ep(0, 0), ep(0, 3)];

describe('validerCarnet', () => {
  it('null, texte, plans non tableau : carnet vide', () => {
    expect(validerCarnet(null)).toEqual(VIDE);
    expect(validerCarnet('x')).toEqual(VIDE);
    expect(validerCarnet({ plans: 5 })).toEqual(VIDE);
  });
  it('retire organe inconnu, décalage 9, non entier et doublon', () => {
    const c = validerCarnet({ plans: [[
      { organ: 'epine', dx: 0, dy: 0 }, { organ: 'zzz', dx: 1, dy: 0 }, { organ: 'epine', dx: 9, dy: 0 },
      { organ: 'epine', dx: 1.5, dy: 0 }, { organ: 'paroi', dx: 0, dy: 0 }, { organ: 'paroi', dx: 1, dy: 1, rate: 'x', posture: 'garde' },
    ]], courant: 0 });
    expect(c.plans[0]).toEqual([{ organ: 'epine', dx: 0, dy: 0 }, { organ: 'paroi', dx: 1, dy: 1, posture: 'garde' }]);
  });
  it('5 plans donnent 3, courant 7 ramené dans les bornes', () => {
    const c = validerCarnet({ plans: [plan1(), plan2(), plan3(), plan4(), plan1()], courant: 7 });
    expect(c.plans.length).toBe(PLANS.maxPlans);
    expect(c.courant).toBe(2);
    expect(validerCarnet({ plans: [[]], courant: 3 })).toEqual(VIDE);
  });
  it('un plan capturé repasse en JSON sans perte', () => {
    const s = createGame(7);
    const add = (type: Organ['type'], x: number, y: number, extra: Partial<Organ> = {}): Organ => {
      const o = { id: 8000 + x * 10 + y, type, x, y, hp: 1, maxHp: 1, connected: true, cooldown: 0, building: 0, ...extra } as Organ;
      s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id); return o;
    };
    const a = add('digesteur', s.brain.x + 15, s.brain.y + 15, { rate: 1.5, recipe: 1 });
    add('couveuse', s.brain.x + 17, s.brain.y + 15, { posture: 'garde', hatch: 'rampant' });
    const items = capturerPlan(s, a.id);
    expect(items.length).toBe(2);
    expect(validerCarnet({ plans: [JSON.parse(JSON.stringify(items))], courant: 0 }).plans[0]).toEqual(items);
  });
});

describe('ajouterPlan, planSuivant, planCourant', () => {
  it('met en tête, sans doublon, 3 au plus, sans modifier l’ancien', () => {
    const c0 = ajouterPlan(VIDE, plan1());
    const c1 = ajouterPlan(c0, plan2());
    expect(c1.plans).toEqual([plan2(), plan1()]);
    expect(c0.plans).toEqual([plan1()]);
    const c2 = ajouterPlan(c1, plan1());
    expect(c2.plans).toEqual([plan1(), plan2()]);
    const c3 = ajouterPlan(ajouterPlan(c2, plan3()), plan4());
    expect(c3.plans.length).toBe(3);
    expect(c3.plans[0]).toEqual(plan4());
    expect(c3.courant).toBe(0);
  });
  it('planSuivant boucle, planCourant vide donne null', () => {
    let c = ajouterPlan(ajouterPlan(VIDE, plan1()), plan2());
    expect(c.courant).toBe(0);
    c = planSuivant(c); expect(c.courant).toBe(1);
    c = planSuivant(c); expect(c.courant).toBe(0);
    expect(planCourant(c)).toEqual(plan2());
    expect(planCourant(VIDE)).toBeNull();
    expect(planSuivant(VIDE)).toEqual(VIDE);
  });
});

describe('lireCarnet, ecrireCarnet', () => {
  const g = globalThis as unknown as { window?: unknown };
  const avant = g.window;
  afterEach(() => { if (avant === undefined) delete g.window; else g.window = avant; });
  const faux = (): Record<string, string> => {
    const m: Record<string, string> = {};
    g.window = { localStorage: { getItem: (k: string) => (k in m ? m[k] : null), setItem: (k: string, v: string) => { m[k] = v; } } };
    return m;
  };
  it('aller-retour identique', () => {
    const m = faux();
    const c = ajouterPlan(ajouterPlan(VIDE, plan1()), plan2());
    ecrireCarnet(c);
    expect(m[PLANS_KEY]).toBeDefined();
    expect(lireCarnet()).toEqual(c);
  });
  it('un JSON cassé donne un carnet vide', () => {
    const m = faux();
    m[PLANS_KEY] = '{pas du json';
    expect(lireCarnet()).toEqual(VIDE);
  });
});

describe('textes', () => {
  const cp = (n: number, total: number, valides: number): CollePlan => ({
    poses: Array.from({ length: n }, (_, i) => ({ organ: 'epine' as const, x: i, y: 0 })),
    cout: { biomasse: 25 * n }, valides, refus: [], total,
  });
  const textes: string[] = [];
  const note = (t: string): string => { textes.push(t); return t; };

  it('resumePlan', () => {
    expect(note(resumePlan([ep(0, 0)]))).toBe('1 épine');
    expect(note(resumePlan([ep(0, 0), ep(1, 0), ep(2, 0), { organ: 'paroi', dx: 0, dy: 1 }]))).toBe('3 épines, 1 ' + P);
    const gros: PlanItem[] = [ep(0, 0), ep(1, 0), { organ: 'paroi', dx: 0, dy: 1 }, { organ: 'nid', dx: 2, dy: 2 }, { organ: 'couveuse', dx: 3, dy: 3 }, { organ: 'cracheur', dx: -3, dy: 3 }];
    expect(note(resumePlan(gros))).toMatch(/ et 2 autres$/);
    expect(note(resumePlan(gros.slice(0, 5)))).toMatch(/ et 1 autre$/);
  });
  it('libellés', () => {
    expect(note(libelleCopier(5))).toBe('Copier le groupe (5)');
    expect(libelleColler(VIDE)).toBe('');
    expect(note(libelleColler(ajouterPlan(VIDE, [ep(0, 0), ep(1, 0), { organ: 'paroi', dx: 0, dy: 1 }])))).toBe('Coller : 2 épines, 1 ' + P);
  });
  it('texteColle : les quatre cas', () => {
    const a = texteColle(null);
    expect(a).toMatchObject({ text: 'Plan en main : touche où le coller.', ok: false, action: 'Poser', cancel: 'Fini' });
    const b = texteColle(cp(5, 5, 5));
    expect(b.ok).toBe(true);
    expect(b.text).toBe('Coller 5 organes : 125 de biomasse');
    expect(texteColle(cp(1, 1, 1)).text).toBe('Coller 1 organe : 25 de biomasse');
    expect(texteColle(cp(5, 6, 6)).text).toBe('Coller 5 organes : 125 de biomasse (5 sur 6)');
    const d = texteColle(cp(0, 3, 0));
    expect(d).toMatchObject({ text: 'Rien ne tient ici : il faut du tapis libre.', ok: false });
    const e = texteColle(cp(0, 3, 2));
    expect(e).toMatchObject({ text: 'Pas assez de ressources pour ce plan.', ok: false });
    for (const t of [a, b, d, e]) note(t.text);
  });
  it('bilanColle : les quatre cas', () => {
    expect(note(bilanColle(5, 5))).toBe('5 organes collés.');
    expect(note(bilanColle(1, 1))).toBe('1 organe collé.');
    expect(note(bilanColle(4, 6))).toBe('4 organes collés sur 6.');
    expect(note(bilanColle(0, 6))).toBe('Rien n’a pu être posé.');
  });
  it('aucun tiret long dans les textes, les nouveautés 14 ni les sources du lot 1', () => {
    expect(textes.length).toBeGreaterThan(8);
    for (const t of textes) expect(t).not.toMatch(NO_DASH);
    const n14 = NOUVEAUTES.find((n) => n.version === 16);
    expect(JSON.stringify(n14 ?? {})).not.toMatch(NO_DASH);
    expect(src('src/sim/plans.ts')).not.toMatch(NO_DASH);
    expect(src('src/ui/plans.ts')).not.toMatch(NO_DASH);
  });
});

describe('nouveautés et sources (lot 2)', () => {
  it('la version 16 ou plus est en tête, 16 reste, 6 entrées au plus', () => {
    expect(NOUVEAUTES[0].version).toBeGreaterThanOrEqual(16);
    expect(NOUVEAUTES.some((n) => n.version === 16)).toBe(true);
    expect(NOUVEAUTES.length).toBeLessThanOrEqual(6);
  });
  it('lecture de source', () => {
    const fiche = src('src/ui/fiche.ts');
    expect(fiche).toContain('Le même');
    expect(fiche).toContain('Autre plan');
    expect(src('src/render/renderer.ts')).toContain('colle');
    expect(src('src/sim/save.ts')).not.toContain('plans');
  });
});
