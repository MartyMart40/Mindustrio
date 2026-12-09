import { describe, expect, it } from 'vitest';
import { HALO_ALPHA, HALO_MIN, HALO_PLEIN, HaloAssaut, intensiteHalo, partsBords, poidsHumain } from '../../src/render/haloAssaut';
import { reperDanger, reperDangerMemo } from '../../src/render/humains';
import type { Human } from '../../src/sim/types';

function humain(id: number, x: number, y: number, extra: Partial<Human> = {}): Human {
  return { id, type: 'soldat', x, y, hp: 10, maxHp: 10, cooldown: 0, retarget: 1, target: null, ...extra };
}

/** Faux contexte 2D : note les rectangles remplis et l'opacité au moment du remplissage. */
function fauxContexte() {
  const rects: { x: number; y: number; w: number; h: number; a: number }[] = [];
  const traits: number[] = [];
  const g = {
    globalAlpha: 1, fillStyle: null as unknown, strokeStyle: null as unknown, lineWidth: 1, lineCap: '', lineJoin: '',
    beginPath() { /* rien */ }, moveTo() { /* rien */ }, lineTo() { /* rien */ },
    stroke() { traits.push(this.globalAlpha); },
    createLinearGradient: () => ({ addColorStop: () => { /* rien */ } }),
    fillRect(x: number, y: number, w: number, h: number) { rects.push({ x, y, w, h, a: this.globalAlpha }); },
  };
  return { g: g as unknown as CanvasRenderingContext2D, rects, traits };
}

const cam = { x: 0, y: 0, zoom: 20, w: 400, h: 800 };

describe('halo d\'assaut : intensité', () => {
  it('rien sous le seuil, plein à la foule maximale, croissant entre les deux', () => {
    expect(intensiteHalo(0)).toBe(0);
    expect(intensiteHalo(HALO_MIN)).toBe(0);
    expect(intensiteHalo(HALO_PLEIN)).toBe(1);
    expect(intensiteHalo(HALO_PLEIN * 3)).toBe(1);
    let prev = 0;
    for (let n = HALO_MIN + 1; n <= HALO_PLEIN; n += 7) { const v = intensiteHalo(n); expect(v).toBeGreaterThan(prev); prev = v; }
  });
  it('les convois ne comptent pas, un boss pèse plus qu\'un soldat', () => {
    expect(poidsHumain(humain(1, 0, 0))).toBe(1);
    expect(poidsHumain(humain(2, 0, 0, { conv: 3 }))).toBe(0);
    expect(poidsHumain(humain(3, 0, 0, { type: 'mecha' }))).toBeGreaterThan(1);
  });
});

describe('halo d\'assaut : bords', () => {
  it('une masse à l\'est éclaire le bord droit seulement', () => {
    const p = partsBords(1, 0);
    expect(p[1]).toBe(1);
    expect(p[0]).toBe(0);
    expect(p[2]).toBe(0);
    expect(p[3]).toBe(0);
  });
  it('une masse en diagonale éclaire deux bords, une masse tout autour un peu de chaque côté', () => {
    const d = partsBords(0.7, -0.7);
    expect(d[1]).toBeGreaterThan(0.6); expect(d[2]).toBeGreaterThan(0.6); expect(d[0]).toBeLessThan(0.05); expect(d[3]).toBeLessThan(0.05);
    const c = partsBords(0, 0);
    for (const v of c) expect(v).toBeGreaterThan(0);
  });
});

describe('halo d\'assaut : dessin', () => {
  it('rien du tout avec peu d\'humains, ou si la foule est dans le champ', () => {
    const h = new HaloAssaut();
    const f = fauxContexte();
    const peu = new Map<number, Human>();
    for (let i = 0; i < 5; i++) peu.set(i, humain(i, 60, 0));
    h.dessiner(f.g, peu, cam, '#ff6b4a', 1, true);
    expect(f.rects.length).toBe(0);
    const dedans = new Map<number, Human>();
    for (let i = 0; i < 200; i++) dedans.set(i, humain(i, (i % 10) - 5, (i % 7) - 3));
    h.dessiner(f.g, dedans, cam, '#ff6b4a', 2, true);
    expect(f.rects.length).toBe(0);
  });
  it('une grosse masse hors champ à l\'est allume le bord droit, jamais plus que l\'opacité maximale', () => {
    const h = new HaloAssaut();
    const f = fauxContexte();
    const foule = new Map<number, Human>();
    for (let i = 0; i < 240; i++) foule.set(i, humain(i, 40 + (i % 5), (i % 9) - 4));
    for (let t = 0; t < 40; t++) h.dessiner(f.g, foule, cam, '#ff6b4a', 1 + t * 0.1, true);
    const dernier = f.rects.slice(-4);
    expect(dernier.length).toBeGreaterThan(0);
    for (const r of dernier) expect(r.a).toBeLessThanOrEqual(HALO_ALPHA + 1e-9);
    const droit = f.rects.filter((r) => r.x > 0);
    expect(droit.length).toBeGreaterThan(0);
    expect(f.rects.filter((r) => r.x === 0 && r.w < cam.w).length).toBe(0); // pas de bord gauche
  });
  it('des chevrons de forme accompagnent la lueur (lisibles sans la couleur), sans dépasser l\'opacité 1, et sans rien quand la foule est dans le champ', () => {
    const h = new HaloAssaut();
    const f = fauxContexte();
    const foule = new Map<number, Human>();
    for (let i = 0; i < 240; i++) foule.set(i, humain(i, 40 + (i % 5), (i % 9) - 4));
    for (let t = 0; t < 40; t++) h.dessiner(f.g, foule, cam, '#e8407c', 1 + t * 0.1, true);
    expect(f.traits.length).toBeGreaterThan(0);
    for (const a of f.traits) { expect(a).toBeGreaterThan(0); expect(a).toBeLessThanOrEqual(1); }
    const vide = fauxContexte();
    new HaloAssaut().dessiner(vide.g, new Map(), cam, '#e8407c', 1, true);
    expect(vide.traits.length).toBe(0);
  });
});

describe('repères de danger mémorisés', () => {
  it('même contenu que reperDanger, même objet à chaque appel', () => {
    for (const mode of ['normales', 'daltonisme', 'contraste'] as const) {
      for (const t of ['soldat', 'incinerateur', 'titan', 'mecha', 'lancefilets'] as const) {
        expect(reperDangerMemo(t, mode)).toEqual(reperDanger(t, mode));
        expect(reperDangerMemo(t, mode)).toBe(reperDangerMemo(t, mode));
      }
    }
  });
});
