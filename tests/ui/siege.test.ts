/** Textes du siège : garnison, phase, surrégime. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { OVERDRIVE } from '../../src/content/content';
import { PHASE_NOMS, etatSurregime, garnison, phaseForteresse } from '../../src/ui/siege';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

describe('siege', () => {
  it('la garnison affiche reste / max, pleine si la réserve est absente', () => {
    const s = createGame(1, {});
    const b = [...s.outposts.values()].find((o) => o.kind === 'bastion')!;
    const g = garnison(s, b)!;
    expect(g.texte).toBe('Garnison ' + g.max + ' / ' + g.max);
    b.reserve = 34;
    expect(garnison(s, b)!.texte).toBe('Garnison 34 / ' + g.max);
    b.reserve = 0;
    expect(garnison(s, b)!.reste).toBe(0);
  });

  it('la phase n’existe que pour la forteresse ouverte', () => {
    const s = createGame(1, {});
    const f = [...s.outposts.values()].find((o) => o.kind === 'forteresse')!;
    f.shielded = true;
    expect(phaseForteresse(f)).toBeNull();
    f.shielded = false;
    f.hp = f.maxHp;
    expect(phaseForteresse(f)).toBe(1);
    f.hp = f.maxHp * 0.1;
    expect(phaseForteresse(f)).toBe(3);
  });

  it('le surrégime donne une raison de refus lisible, puis devient prêt', () => {
    const s = createGame(1, {});
    expect(etatSurregime(s)).toBeNull();
    s.evo.stage = OVERDRIVE.stage;
    s.stock.biomasse = 10;
    const e = etatSurregime(s)!;
    expect(e.etat).toBe('refus');
    expect(e.raison).toContain(String(OVERDRIVE.cost));
    s.stock.biomasse = OVERDRIVE.cost + 5;
    expect(etatSurregime(s)!.etat).toBe('pret');
    s.brain.overdrive = { until: s.tick + 100, ready: s.tick + 400 };
    expect(etatSurregime(s)!.etat).toBe('actif');
    s.brain.overdrive = { until: s.tick - 1, ready: s.tick + 400 };
    expect(etatSurregime(s)!.etat).toBe('recupere');
  });

  it('aucun tiret long dans les textes', () => {
    const s = createGame(1, {});
    s.evo.stage = OVERDRIVE.stage;
    const t = [...Object.values(PHASE_NOMS), etatSurregime(s)!.raison, etatSurregime(s)!.court];
    for (const x of t) expect(x).not.toMatch(NO_DASH);
  });
});
