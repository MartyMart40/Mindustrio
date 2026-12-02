/** Retrouver ses organes : inventaire, ordre de visite, textes. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { COMFORT_MIN, COMFORT_ZOOM, comfortZoom, focusText, inventory, nextOrgan, orderedOrgans, problemText } from '../../src/ui/trouver';
import type { GameState, Organ, OrganId } from '../../src/sim/types';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

let nid = 1000;
function put(s: GameState, type: OrganId, dx: number, dy: number, o: Partial<Organ> = {}): Organ {
  const org: Organ = { id: nid++, type, x: s.brain.x + dx, y: s.brain.y + dy, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0, ...o };
  s.organs.set(org.id, org);
  return org;
}

describe('inventaire des organes', () => {
  it('compte par type et signale coupés, blessés et en croissance', () => {
    const s = createGame(5);
    s.organs.clear();
    put(s, 'epine', 3, 0); put(s, 'epine', 4, 0, { connected: false }); put(s, 'epine', 5, 0, { hp: 30 }); put(s, 'epine', 6, 0, { building: 50 });
    put(s, 'nodule', 7, 0);
    const inv = inventory(s);
    const e = inv.find((r) => r.type === 'epine')!;
    expect(e).toMatchObject({ count: 4, cut: 1, hurt: 1, building: 1, dry: 0 });
    expect(inv.find((r) => r.type === 'nodule')!.count).toBe(1);
    // catégories dans l'ordre de la barre : Récolte avant Défense
    expect(inv.findIndex((r) => r.type === 'nodule')).toBeLessThan(inv.findIndex((r) => r.type === 'epine'));
  });

  it('une défense sans munition est à sec', () => {
    const s = createGame(5);
    s.organs.clear();
    put(s, 'cracheur', 3, 0);
    for (const k of Object.keys(s.stock)) (s.stock as unknown as Record<string, number>)[k] = 0;
    expect(inventory(s)[0].dry).toBe(1);
    for (const k of Object.keys(s.stock)) (s.stock as unknown as Record<string, number>)[k] = 100000;
    expect(inventory(s)[0].dry).toBe(0);
  });

  it('les comptes égalent un comptage direct', () => {
    const s = createGame(5);
    s.organs.clear();
    for (let i = 0; i < 7; i++) put(s, i % 2 ? 'epine' : 'nid', 3 + i, 1);
    const direct: Record<string, number> = {};
    for (const o of s.organs.values()) direct[o.type] = (direct[o.type] || 0) + 1;
    for (const r of inventory(s)) expect(r.count).toBe(direct[r.type]);
  });
});

describe('ordre de visite', () => {
  it('les problèmes d’abord, puis du plus proche du cerveau au plus loin, puis boucle', () => {
    const s = createGame(5);
    s.organs.clear();
    const near = put(s, 'epine', 2, 0), mid = put(s, 'epine', 6, 0), far = put(s, 'epine', 12, 0, { connected: false });
    const ids = orderedOrgans(s, 'epine');
    expect(ids).toEqual([far.id, near.id, mid.id]);
    expect(nextOrgan(s, 'epine', 0)).toBe(far.id);
    expect(nextOrgan(s, 'epine', far.id)).toBe(near.id);
    expect(nextOrgan(s, 'epine', mid.id)).toBe(far.id);
    expect(nextOrgan(s, 'nid', 0)).toBe(0);
  });
});

describe('textes et zoom de confort', () => {
  it('résumé des problèmes, sans tiret long', () => {
    expect(problemText({ cut: 2, dry: 1, hurt: 0 })).toBe('2 coupés, 1 à sec');
    expect(problemText({ cut: 1, dry: 0, hurt: 1 })).toBe('1 coupé, 1 blessé');
    expect(problemText({ cut: 0, dry: 0, hurt: 0 })).toBe('');
    expect(focusText('Cracheur d’acide', 6)).toBe('Montre : Cracheur d’acide (6)');
    for (const t of [problemText({ cut: 2, dry: 1, hurt: 3 }), focusText('Épine', 94)]) expect(t).not.toMatch(NO_DASH);
  });
  it('le zoom de confort ne joue que sous le seuil', () => {
    expect(comfortZoom(12)).toBe(COMFORT_ZOOM);
    expect(comfortZoom(COMFORT_MIN)).toBeNull();
    expect(comfortZoom(30)).toBeNull();
  });
});
