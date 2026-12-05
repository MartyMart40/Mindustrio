/** Aperçu d'un geste en attente : boîte englobante et cadrage de la caméra. */
import { describe, expect, it } from 'vitest';
import type { GrowthPlan } from '../../src/sim/types';
import type { Geste } from '../../src/ui/auto';
import { apercuDuGeste, boiteApercu, boiteCadrable, boiteVisible, cadrerApercu } from '../../src/ui/apercu';
import { ZOOM_MAX, ZOOM_MIN } from '../../src/render/camera';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');
const plan = (path: { x: number; y: number }[]): GrowthPlan => ({ ok: true, path, cost: path.length * 2 } as unknown as GrowthPlan);
const zone = { l: 0, t: 60, r: 400, b: 700 };

describe('aperçu du geste', () => {
  it('reprend les poses et les tracés du geste', () => {
    const g: Geste = {
      genre: 'rebrancher', plan: { poses: [{ organ: 'epine', x: 3, y: 4 }], cout: {}, valides: 1 },
      rebranche: { pousses: [{ from: { x: 0, y: 0 }, to: { x: 5, y: 0 }, plan: plan([{ x: 1, y: 0 }]), coupure: {} as never }], cout: {}, coupures: 1, raison: null, besoin: 0 },
    };
    const a = apercuDuGeste(g);
    expect(a.organes).toEqual([{ organ: 'epine', x: 3, y: 4, ok: true }]);
    expect(a.traces).toHaveLength(1);
  });

  it('la boîte englobante couvre départs, tracés et organes, bords compris', () => {
    const b = boiteApercu({
      traces: [{ plan: plan([{ x: 2, y: 1 }, { x: 6, y: 1 }]), from: { x: 1, y: 1 }, to: { x: 6, y: 1 } }],
      organes: [{ organ: 'epine', x: 3, y: 5, ok: true }],
    })!;
    expect(b).toEqual({ minX: 1, minY: 1, maxX: 7, maxY: 6 });
  });

  it('un aperçu vide n a pas de boîte', () => {
    expect(boiteApercu({ traces: [], organes: [] })).toBeNull();
  });

  it('ne bouge pas la vue quand l aperçu est déjà visible', () => {
    const boite = { minX: 9, minY: 9, maxX: 12, maxY: 12 };
    const vue = { x: 10, y: 10, zoom: 22 };
    expect(boiteVisible(boite, vue, 400, 760, zone)).toBe(true);
    expect(cadrerApercu(boite, vue, 400, 760, zone)).toBeNull();
  });

  it('dézoome et recentre quand l aperçu sort de la zone libre', () => {
    const boite = { minX: 0, minY: 0, maxX: 40, maxY: 20 };
    const vue = { x: 10, y: 10, zoom: 22 };
    const c = cadrerApercu(boite, vue, 400, 760, zone)!;
    expect(c.zoom).toBeLessThan(22);
    expect(boiteVisible(boite, c, 400, 760, zone)).toBe(true);
  });

  it('ne dépasse jamais les bornes de zoom et ne zoome pas plus près que la vue', () => {
    const grande = { minX: 0, minY: 0, maxX: 5000, maxY: 5000 };
    expect(cadrerApercu(grande, { x: 0, y: 0, zoom: 22 }, 400, 760, zone)!.zoom).toBe(ZOOM_MIN);
    const petite = { minX: 300, minY: 300, maxX: 301, maxY: 301 };
    const c = cadrerApercu(petite, { x: 0, y: 0, zoom: 10 }, 400, 760, zone)!;
    expect(c.zoom).toBe(10);
    expect(c.zoom).toBeLessThanOrEqual(ZOOM_MAX);
  });

  it('quand tout ne tient pas au zoom minimal, on cadre les premiers éléments', () => {
    const a = {
      traces: [
        { plan: plan([{ x: 1, y: 0 }]), from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
        { plan: plan([{ x: 301, y: 0 }]), from: { x: 300, y: 0 }, to: { x: 301, y: 0 } },
        { plan: plan([{ x: 3, y: 1 }]), from: { x: 2, y: 1 }, to: { x: 3, y: 1 } },
      ],
      organes: [],
    };
    expect(boiteApercu(a)!.maxX).toBe(302);
    const b = boiteCadrable(a, zone)!;
    expect(b).toEqual({ minX: 0, minY: 0, maxX: 4, maxY: 2 });
    expect(boiteCadrable({ traces: [], organes: [] }, zone)).toBeNull();
  });

  it('pas de tiret long dans les textes', () => {
    expect(NO_DASH.test(String(boiteApercu))).toBe(false);
  });
});
