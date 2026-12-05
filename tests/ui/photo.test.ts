/** Mode photo : cadrage de la colonie et texte du bandeau. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { bandeauLignes, boiteEnglobante, cadrer, margePour, nomFichier, tuilesColonie } from '../../src/ui/photo';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

describe('photo', () => {
  it('la boite englobante couvre les tuiles, bords compris', () => {
    const b = boiteEnglobante([{ x: 2, y: 3 }, { x: 10, y: -1 }])!;
    expect(b).toEqual({ minX: 2, minY: -1, maxX: 11, maxY: 4 });
  });

  it('le rayon du cerveau agrandit la boite, une liste vide donne null', () => {
    expect(boiteEnglobante([{ x: 0, y: 0, r: 2 }])).toEqual({ minX: -2, minY: -2, maxX: 3, maxY: 3 });
    expect(boiteEnglobante([])).toBeNull();
    expect(boiteEnglobante([{ x: NaN, y: 1 }])).toBeNull();
  });

  it('le cadrage centre la boite et la fait tenir, marge comprise', () => {
    const c = cadrer({ minX: 0, minY: 0, maxX: 20, maxY: 10 }, 400, 800, 5);
    expect(c.x).toBe(10); expect(c.y).toBe(5);
    expect(c.zoom).toBeCloseTo(400 / 30, 5);
    const large = cadrer({ minX: 0, minY: 0, maxX: 10, maxY: 20 }, 800, 400, 0);
    expect(large.zoom).toBeCloseTo(20, 5);
  });

  it('le zoom est borne', () => {
    expect(cadrer({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, 1000, 1000, 0).zoom).toBe(32);
    expect(cadrer({ minX: 0, minY: 0, maxX: 5000, maxY: 5000 }, 400, 400, 0).zoom).toBe(2);
  });

  it('la marge grandit avec la colonie', () => {
    expect(margePour({ minX: 0, minY: 0, maxX: 10, maxY: 10 })).toBe(4);
    expect(margePour({ minX: 0, minY: 0, maxX: 200, maxY: 10 })).toBe(16);
  });

  it('une partie neuve se cadre autour du cerveau', () => {
    const s = createGame(1, {});
    const b = boiteEnglobante(tuilesColonie(s))!;
    expect(b.minX).toBeLessThanOrEqual(s.brain.x);
    expect(b.maxX).toBeGreaterThan(s.brain.x);
    const c = cadrer(b, 390, 700, margePour(b));
    expect(c.zoom).toBeGreaterThanOrEqual(2);
  });

  it('bandeau et nom de fichier sans tiret long', () => {
    const l = bandeauLignes('Planète 2, Cendrière', 'Larve', '12 min 03 s');
    expect(l.titre).toBe('Voracine');
    expect(l.detail).toContain('Larve');
    expect(NO_DASH.test(l.titre + l.detail)).toBe(false);
    expect(nomFichier('Planète 2, Cendrière')).toBe('voracine-planete-2-cendriere.png');
    expect(nomFichier('')).toBe('voracine-colonie.png');
  });
});
