import { describe, expect, it } from 'vitest';
import { PREFS, defaultPref } from '../../src/ui/confort';
import {
  BORDURE_PX, PEINTURE_MAX, RAPIDE_N, RAPIDE_PX, boutonAnnulerLot, boutonsRapides, colonneRepliee, coutLot, defilementBord, lireRecents, lotPeinture,
  messageLot, noterRecent, peignable, peintureArmable, rapideVisible, tuilesEntre,
} from '../../src/ui/rapide';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

describe('barre rapide', () => {
  it('la colonne de vue se replie sous la barre rapide, et reste ouverte quand on la déplie', () => {
    expect(colonneRepliee(false, true, false)).toBe(true);
    expect(colonneRepliee(false, false, false)).toBe(false);
    expect(colonneRepliee(true, false, false)).toBe(true);
    expect(colonneRepliee(false, true, true)).toBe(false);
    expect(colonneRepliee(true, true, true)).toBe(false);
  });
  it('visible si la préférence le permet et la pose est directe', () => {
    expect(rapideVisible('oui', 'direct')).toBe(true);
    expect(rapideVisible('non', 'direct')).toBe(false);
    expect(rapideVisible('oui', 'confirmer')).toBe(false);
  });
  it('la préférence est active par défaut au doigt, 44 px de côté, 4 boutons', () => {
    expect(PREFS.some((p) => p.key === 'rapide')).toBe(true);
    expect(defaultPref('rapide', true)).toBe('oui');
    expect(RAPIDE_PX).toBeGreaterThanOrEqual(44);
    expect(RAPIDE_N).toBe(4);
  });
  it('noterRecent met en tête sans doublon et plafonne', () => {
    expect(noterRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(noterRecent(['a', 'b', 'c', 'd'], 'e')).toEqual(['e', 'a', 'b', 'c']);
  });
  it('boutonsRapides complète par les défauts et saute les invalides', () => {
    expect(boutonsRapides([], () => true)).toEqual(['tentacule', 'epine', 'nodule', 'paroi']);
    expect(boutonsRapides(['paroi'], () => true)).toEqual(['paroi', 'tentacule', 'epine', 'nodule']);
    expect(boutonsRapides(['vortex', 'epine'], (c) => c !== 'vortex')).toEqual(['epine', 'tentacule', 'nodule', 'paroi']);
  });
  it('lireRecents résiste aux données abîmées', () => {
    expect(lireRecents(null)).toEqual([]);
    expect(lireRecents('{pas du json')).toEqual([]);
    expect(lireRecents('{"a":1}')).toEqual([]);
    expect(lireRecents('["epine",3,"paroi"]')).toEqual(['epine', 'paroi']);
  });
});

describe('peinture en série', () => {
  it('seuls paroi, épine et organes en ligne se peignent, au doigt direct', () => {
    expect(peignable('paroi')).toBe(true);
    expect(peignable('epine')).toBe(true);
    expect(peignable('nodule')).toBe(true);
    expect(peignable('digesteur')).toBe(false);
    expect(peintureArmable(true, 'direct', 'epine')).toBe(true);
    expect(peintureArmable(true, 'confirmer', 'epine')).toBe(false);
    expect(peintureArmable(false, 'direct', 'epine')).toBe(false);
    expect(peintureArmable(true, 'direct', null)).toBe(false);
  });
  it('tuilesEntre trace une ligne continue, départ exclu', () => {
    expect(tuilesEntre({ x: 0, y: 0 }, { x: 3, y: 0 })).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }]);
    expect(tuilesEntre({ x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([]);
    const d = tuilesEntre({ x: 0, y: 0 }, { x: 3, y: 2 });
    expect(d[d.length - 1]).toEqual({ x: 3, y: 2 });
    for (let i = 1; i < d.length; i++) expect(Math.max(Math.abs(d[i].x - d[i - 1].x), Math.abs(d[i].y - d[i - 1].y))).toBe(1);
  });
  it('lotPeinture ne garde que les tuiles valides et respecte le maximum du geste', () => {
    const chemin = tuilesEntre({ x: 0, y: 0 }, { x: 20, y: 0 });
    expect(lotPeinture(chemin, () => true, 0).length).toBe(PEINTURE_MAX);
    expect(lotPeinture(chemin, () => true, 5).length).toBe(PEINTURE_MAX - 5);
    expect(lotPeinture(chemin, () => true, PEINTURE_MAX)).toEqual([]);
    expect(lotPeinture(chemin, (p) => p.x % 2 === 0, 0).map((p) => p.x)).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
  });
  it('coutLot multiplie, messageLot groupe en un seul texte sans tiret long', () => {
    expect(coutLot({ biomasse: 10, fer: 6 }, 3)).toEqual({ biomasse: 30, fer: 18 });
    expect(messageLot('Paroi osseuse', 3, { biomasse: 10, fer: 6 })).toBe('Paroi osseuse x 3 : 30 de biomasse et 18 de fer.');
    expect(messageLot('Épine', 1, { biomasse: 25 })).toBe('Épine : 25 de biomasse.');
    expect(messageLot('Épine', PEINTURE_MAX, { biomasse: 25 })).toContain('maximum');
    expect(messageLot('Épine', 0, { biomasse: 25 })).toBe('Rien de valide le long du trajet.');
    for (const t of [messageLot('Épine', 8, { biomasse: 25 }), boutonAnnulerLot('Épine', 8)]) expect(t).not.toMatch(TIRET);
    expect(boutonAnnulerLot('Épine', 1)).toBe('Annuler : Épine (rend tout)');
  });
});

describe('défilement en bordure', () => {
  const zone = { l: 0, t: 0, r: 400, b: 800 };
  it('rien au centre, vitesse maximale au bord, signe selon le côté', () => {
    expect(defilementBord(200, 400, zone)).toEqual({ dx: 0, dy: 0 });
    expect(defilementBord(0, 400, zone).dx).toBeLessThan(0);
    expect(defilementBord(400, 400, zone).dx).toBeGreaterThan(0);
    expect(defilementBord(200, 0, zone).dy).toBeLessThan(0);
    expect(defilementBord(200, 800, zone).dy).toBeGreaterThan(0);
  });
  it('proportionnel à l’enfoncement dans la marge', () => {
    const mi = defilementBord(BORDURE_PX / 2, 400, zone).dx, bord = defilementBord(0, 400, zone).dx;
    expect(Math.abs(mi)).toBeCloseTo(Math.abs(bord) / 2);
  });
  it('une zone trop étroite ne défile pas', () => {
    expect(defilementBord(0, 0, { l: 0, t: 0, r: 60, b: 60 })).toEqual({ dx: 0, dy: 0 });
  });
});
