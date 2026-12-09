/** Sites de la carte, paliers et pluriel des unités : logique d'interface sans DOM. */
import { describe, expect, it } from 'vitest';
import { PALIERS, HUMANS, SITES, SITE_RULES, BOONS } from '../../src/content/content';
import { createGame } from '../../src/sim/sim';
import { paliersStatus } from '../../src/sim/sites';
import { nearestOpenSite, siteLines, siteNear, siteProgress } from '../../src/render/sites';
import { pluriel } from '../../src/ui/dom';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

describe('sites de la carte', () => {
  it('la fiche d’une relique annonce son nom et son bienfait', () => {
    const s = createGame(3);
    const rel = (s.sites ?? []).find((q) => q.kind === 'relique');
    expect(rel).toBeDefined();
    const lines = siteLines(s, rel!);
    expect(lines[0].t).toBe(SITES.relique.name);
    expect(lines.some((l) => l.t.includes(BOONS[rel!.boon!].name))).toBe(true);
    expect(lines.some((l) => /relié/.test(l.t))).toBe(true);
  });

  it('progression et site le plus proche', () => {
    const s = createGame(3);
    const q = s.sites![0];
    q.progress = SITES[q.kind].captureTicks / 2;
    expect(siteProgress(q)).toBe(50);
    expect(siteLines(s, q).some((l) => l.t.includes('50 %'))).toBe(true);
    expect(siteNear(s, q.x + 0.5, q.y + 0.5, 1)).toBe(q);
    const n = nearestOpenSite(s, s.brain.x, s.brain.y);
    expect(n).not.toBeNull();
    q.done = true;
    expect(nearestOpenSite(s, s.brain.x, s.brain.y)).not.toBe(q);
  });

  it('la fiche d’un fossile génétique annonce l’ADN, et le repère de bord le distingue des autres sites', () => {
    const s = createGame(3);
    const f = (s.sites ?? []).find((q) => q.kind === 'fossile');
    expect(f).toBeDefined();
    const lines = siteLines(s, f!);
    expect(lines[0].t).toBe(SITES.fossile.name);
    expect(lines.some((l) => l.t.includes('+' + SITE_RULES.fossile.adn + ' ADN'))).toBe(true);
    expect(lines.some((l) => /relié/.test(l.t))).toBe(true);
    expect(nearestOpenSite(s, s.brain.x, s.brain.y, true)?.kind).toBe('fossile');
    expect(nearestOpenSite(s, s.brain.x, s.brain.y)?.kind).not.toBe('fossile');
    f!.done = true;
    expect(siteLines(s, f!).some((l) => /Vidé/.test(l.t))).toBe(true);
    for (const l of lines) expect(l.t).not.toMatch(NO_DASH);
  });

  it('aucun tiret long dans les fiches ni les paliers', () => {
    const s = createGame(5);
    for (const q of s.sites ?? []) for (const l of siteLines(s, q)) expect(l.t).not.toMatch(NO_DASH);
    for (const p of PALIERS) { expect(p.name).not.toMatch(NO_DASH); expect(p.desc).not.toMatch(NO_DASH); }
    expect(paliersStatus(s).length).toBe(PALIERS.length);
  });
});

describe('pluriel des unités', () => {
  it('seul le premier mot prend le s', () => {
    expect(pluriel(HUMANS.barge.name, 3)).toBe('Barges de débarquement');
    expect(pluriel(HUMANS.soldat.name, 2)).toBe('Soldats');
    expect(pluriel(HUMANS.soldat.name, 1)).toBe('Soldat');
    expect(pluriel('Éclaireur', 2)).toBe('Éclaireurs');
  });
});
