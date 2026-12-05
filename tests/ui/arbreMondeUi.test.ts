/** Arbre-monde côté interface : fiche du codex, haut fait, son, dessin (chantier, achevé, ruine, Effets réduits, teinte). */
import { describe, expect, it } from 'vitest';
import { ORGANS } from '../../src/content/content';
import { drawArbreLoin, drawArbreMonde, drawArbreRuine } from '../../src/render/arbre';
import { drawCreature, drawOrgan, ORGAN_SHAPES, rayonCreature } from '../../src/render/shapes';
import { createGame } from '../../src/sim/sim';
import { organFacts } from '../../src/ui/codex';
import { HAUTS_FAITS } from '../../src/ui/hautsFaits';
import { ECHELLE_SFX, SONS_ALERTE, echelleSfx } from '../../src/ui/mixage';

function recorder(): { g: never; log: string[] } {
  const log: string[] = [];
  const g = new Proxy({}, {
    get: (_t, k: string) => (...a: unknown[]) => {
      if (k.startsWith('create')) return { addColorStop: (o: number, c: string) => { log.push('stop(' + o + ',' + c + ')'); } };
      log.push(k + '(' + a.map((v) => (typeof v === 'number' ? v.toFixed(2) : String(v))).join(',') + ')'); },
    set: (_t, k: string, v) => { log.push(k + '=' + String(v)); return true; },
  });
  return { g: g as never, log };
}
const arbre = (t: number, prog: number, pv = 1, col = '#c2457f'): string => { const r = recorder(); drawArbreMonde(r.g, 10, 10, 1, t, prog, pv, col); return r.log.join('|'); };
const ruine = (t: number): string => { const r = recorder(); drawArbreRuine(r.g, 10, 10, 1, t); return r.log.join('|'); };

describe('fiche de l\'Arbre-monde', () => {
  it('le codex détaille merveille, aura, spores, conquête et chute sans texte manquant', () => {
    const lignes = organFacts('arbremonde');
    const cles = lignes.map(([k]) => k);
    for (const k of ['Merveille', 'Aura', 'Spores', 'Conquête', 'Chute']) expect(cles).toContain(k);
    for (const [, v] of lignes) expect(v).not.toMatch(/undefined|NaN|\[object|null/);
    expect(lignes.find(([k]) => k === 'Merveille')![1]).toContain('2,5 min');
  });
  it('ni tiret quadratin ni demi-cadratin dans les textes', () => {
    const tout = organFacts('arbremonde').map(([k, v]) => k + v).join('') + ORGANS.arbremonde.desc + ORGANS.arbremonde.name;
    expect(tout).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('haut fait Arbre-monde dressé', () => {
  const hf = HAUTS_FAITS.find((f) => f.id === 'arbre-monde')!;
  it('existe, avec son nom, et ne se débloque qu\'à l\'achèvement', () => {
    expect(hf.nom).toBe('Arbre-monde dressé');
    const s = createGame(3);
    expect(hf.test(s)).toBe(false);
    s.arbre = { id: 1, fini: false, on: true, volee: 0, couv: [0, 0], acheves: 0, abattus: 0, spores: 0 };
    expect(hf.test(s)).toBe(false);
    s.arbre.acheves = 1;
    expect(hf.test(s)).toBe(true);
  });
});

describe('son de l\'Arbre-monde', () => {
  it('domine les bruitages et compte parmi les alertes', () => {
    expect(ECHELLE_SFX.arbre).toBeGreaterThanOrEqual(1);
    expect(echelleSfx('arbre')).toBeGreaterThanOrEqual(1);
    expect(SONS_ALERTE).toContain('arbre');
  });
});

describe('dessin de l\'Arbre-monde', () => {
  it('chantier, achevé et ruine sont distincts, et le dessin s\'étoffe avec la pousse', () => {
    const a = arbre(0, 0.3), b = arbre(0, 0.8), c = arbre(0, 1);
    expect(new Set([a, b, c]).size).toBe(3);
    expect(c.length).toBeGreaterThan(a.length);
    expect(ruine(0)).not.toBe(c);
    expect(ruine(0).length).toBeGreaterThan(50);
  });
  it('Effets réduits (t = 0) : rien ne pulse, mais avec t le dessin vit', () => {
    expect(arbre(0, 1)).toBe(arbre(0, 1));
    expect(arbre(0.4, 1)).not.toBe(arbre(1.7, 1));
    expect(ruine(0)).toBe(ruine(0));
  });
  it('la teinte de colonie colore la couronne', () => {
    expect(arbre(0, 1, 1, '#c2457f')).not.toBe(arbre(0, 1, 1, '#3fa86a'));
  });
  it('le marqueur lointain existe pour le chantier, l\'arbre et la ruine', () => {
    const f = (p: number, r: boolean): string => { const x = recorder(); drawArbreLoin(x.g, 5, 5, p, '#c2457f', r); return x.log.join('|'); };
    expect(new Set([f(0.3, false), f(1, false), f(1, true)]).size).toBe(3);
  });
  it('l\'organe a sa forme et la spore sa silhouette', () => {
    expect(ORGAN_SHAPES.has('arbremonde')).toBe(true);
    const r = recorder(); drawOrgan(r.g, 'arbremonde', 4, 4, 1, 0, '#c2457f');
    expect(r.log.length).toBeGreaterThan(0);
    const sp = recorder(); drawCreature(sp.g, 'spore', 4, 4, 1, 0.3, 1, '#ffe98a');
    expect(sp.log.length).toBeGreaterThan(0);
    expect(rayonCreature('spore')).toBeGreaterThan(0);
  });
});
