import { describe, expect, it } from 'vitest';
import { conseilStade3, ligneMethane } from '../../src/ui/methane';
import { makeState } from '../_fauxMonde';
import { methaneBudget } from '../../src/sim/evolution';
import { NOUVEAUTES } from '../../src/ui/nouveautes';

const NO_DASH = /[–—]/;

describe('texte du coût réel en méthane', () => {
  it('stade 4 : 700 directs + 3000 via le neurogel, avec le manque', () => {
    const l = ligneMethane({ direct: 700, viaGel: 3000, besoin: 3700, stock: 0, manque: 3700 });
    expect(l).not.toBeNull();
    expect(l!.texte).toContain('environ');
    expect(l!.texte.replace(/ /g, '')).toContain('3700 (700 directs + 3000 via le neurogel)');
    expect(l!.texte.replace(/ /g, '')).toContain('Il te manque 3700.');
    expect(l!.conseil).toBe('Ouvre plus d’évents de méthane ou coupe une glande de neurogel.');
  });
  it('sans neurogel manquant : pas de mention du neurogel', () => {
    const l = ligneMethane({ direct: 700, viaGel: 0, besoin: 700, stock: 100, manque: 600 });
    expect(l!.texte).toBe('Méthane : il en faut 700. Il te manque 600.');
  });
  it('sans méthane direct : seulement le neurogel', () => {
    const l = ligneMethane({ direct: 0, viaGel: 300, besoin: 300, stock: 100, manque: 200 });
    expect(l!.texte).toBe('Méthane : il en faut environ 300 via le neurogel. Il te manque 200.');
  });
  it('rien si manque = 0 ou pas de besoin', () => {
    expect(ligneMethane({ direct: 700, viaGel: 0, besoin: 700, stock: 900, manque: 0 })).toBeNull();
    expect(ligneMethane({ direct: 0, viaGel: 0, besoin: 0, stock: 0, manque: 0 })).toBeNull();
    expect(conseilStade3({ direct: 0, viaGel: 0, besoin: 0, stock: 0, manque: 0 })).toBeNull();
  });
  it('conseil du stade 3 et textes sans tiret long', () => {
    const b = { direct: 700, viaGel: 3000, besoin: 3700, stock: 0, manque: 3700 };
    const c = conseilStade3(b)!;
    expect(c).toContain('Cortex');
    expect(c).not.toMatch(NO_DASH);
    const l = ligneMethane(b)!;
    expect(l.texte + l.conseil).not.toMatch(NO_DASH);
  });
  it('branché sur le vrai budget du sim', () => {
    const s = makeState(100000);
    s.stock.neurogel = 0; s.stock.methane = 0;
    const l = ligneMethane(methaneBudget(s, 'stade4'));
    expect(l!.texte.replace(/ /g, '')).toContain('3700');
  });
  it('journal : entrée v19 présente', () => {
    const n = NOUVEAUTES.find((x) => x.version === 19);
    expect(n).toBeDefined();
    expect(n!.titre).toBe('Coût réel du stade 4');
  });
});
