/** Retrouver ses organes : inventaire, ordre de visite, textes. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { COMFORT_MIN, COMFORT_TOUCH_MIN, COMFORT_ZOOM, comfortZoom, decisionZoomConfort, focusText, inventory, nextOrgan, orderedOrgans, problemText, souciSuivant, soucis, soucisTexte } from '../../src/ui/trouver';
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
  it('zoom de confort : ne perd jamais la cible de Voir ou du conseil', () => {
    const libre = { l: 0, t: 60, r: 412, b: 780 };
    const vue = (zoom: number) => ({ cx: 100, cy: 100, zoom, w: 412, h: 860 });
    // vue assez proche : rien à faire
    expect(decisionZoomConfort(vue(COMFORT_MIN), null, libre)).toBeNull();
    // pas de cible : le zoom habituel, centré
    expect(decisionZoomConfort(vue(10), null, libre)).toEqual({ zoom: COMFORT_ZOOM, ancre: null });
    // cible à l'écran et vue déjà utile au toucher : on ne rezoome pas (le dézoom de Voir est gardé)
    expect(decisionZoomConfort(vue(COMFORT_TOUCH_MIN), { x: 105, y: 102 }, libre)).toBeNull();
    expect(decisionZoomConfort(vue(15), { x: 100, y: 100 }, libre)).toBeNull();
    // cible à l'écran, vue trop petite : on monte au seuil du toucher en gardant la cible en place
    const d = decisionZoomConfort(vue(8), { x: 104, y: 103 }, libre)!;
    expect(d.zoom).toBe(COMFORT_TOUCH_MIN);
    expect(d.ancre).toEqual({ x: 104, y: 103 });
    // cible hors de l'écran : comportement habituel
    expect(decisionZoomConfort(vue(15), { x: 160, y: 100 }, libre)).toEqual({ zoom: COMFORT_ZOOM, ancre: null });
    // cible sous la barre d'outils (hors zone libre)
    expect(decisionZoomConfort(vue(15), { x: 100, y: 100 + 400 / 15 }, libre)).toEqual({ zoom: COMFORT_ZOOM, ancre: null });
  });
});

describe('soucis', () => {
  it('aucun organe : rien', () => {
    const s = createGame(5);
    s.organs.clear();
    const r = soucis(s);
    expect(r.total).toBe(0);
    expect(r.ids).toEqual([]);
    expect(soucisTexte(r)).toBe('');
    expect(souciSuivant(r, 0)).toBe(0);
  });
  it('coupé et blessé compte une fois ; la croissance est ignorée', () => {
    const s = createGame(5);
    s.organs.clear();
    put(s, 'epine', 3, 0, { connected: false, hp: 10 });
    put(s, 'epine', 4, 0, { connected: false, building: 40 });
    const r = soucis(s);
    expect(r).toMatchObject({ total: 1, cut: 1, dry: 0, hurt: 0 });
  });
  it('ordre : coupés, à sec, blessés, le plus proche d’abord', () => {
    const s = createGame(5);
    s.organs.clear();
    for (const k of Object.keys(s.stock)) (s.stock as unknown as Record<string, number>)[k] = 0;
    const blesse = put(s, 'nodule', 2, 0, { hp: 10 });
    const sec = put(s, 'cracheur', 5, 0);
    const coupeLoin = put(s, 'nodule', 9, 0, { connected: false });
    const coupePres = put(s, 'nodule', 7, 0, { connected: false });
    const r = soucis(s);
    expect(r.ids).toEqual([coupePres.id, coupeLoin.id, sec.id, blesse.id]);
    expect(r).toMatchObject({ total: 4, cut: 2, dry: 1, hurt: 1 });
  });
  it('textes et suivant', () => {
    expect(soucisTexte({ total: 1, cut: 0, dry: 0, hurt: 1, ids: [4] })).toBe('1 souci : 1 blessé');
    const t = soucisTexte({ total: 3, cut: 2, dry: 1, hurt: 0, ids: [1, 2, 3] });
    expect(t).toBe('3 soucis : 2 coupés, 1 à sec');
    expect(t).not.toMatch(NO_DASH);
    const r = { total: 3, cut: 2, dry: 1, hurt: 0, ids: [7, 8, 9] };
    expect(souciSuivant(r, 0)).toBe(7);
    expect(souciSuivant(r, 7)).toBe(8);
    expect(souciSuivant(r, 9)).toBe(7);
    expect(souciSuivant(r, 55)).toBe(7);
  });
});
