import { describe, expect, it } from 'vitest';
import {
  RUINES_MAX, ajouterRuine, angleVers, bouffeesFumee, capProjecteur, choixDebris, elementManquant, enFeu, fissures,
  forceProjecteur, genreFort, hache, impactSurFort, normAngle, phaseRuine, pivoter, plusProche, posDebris,
  projecteurActif, reglagesFort, stadeDegats,
} from '../../src/render/fortsMath';
import type { Ruine, StadeDegats } from '../../src/render/fortsMath';
import { teinteFort } from '../../src/render/forts';
import { MODES_COULEURS } from '../../src/render/couleurs';

describe('stade de dégâts', () => {
  it('suit la vie : intact, fissuré, abîmé, en feu, détruit', () => {
    expect(stadeDegats(100, 100)).toBe(0);
    expect(stadeDegats(76, 100)).toBe(0);
    expect(stadeDegats(75, 100)).toBe(1);
    expect(stadeDegats(51, 100)).toBe(1);
    expect(stadeDegats(50, 100)).toBe(2);
    expect(stadeDegats(30, 100)).toBe(2);
    expect(stadeDegats(29, 100)).toBe(3);
    expect(stadeDegats(1, 100)).toBe(3);
    expect(stadeDegats(0, 100)).toBe(4);
    expect(stadeDegats(5, 0)).toBe(4);
  });
  it('le feu ne prend que sous 30 % et tant que la construction vit', () => {
    expect(enFeu(29, 100)).toBe(true);
    expect(enFeu(30, 100)).toBe(false);
    expect(enFeu(0, 100)).toBe(false);
  });
  it('la fumée noire apparaît au stade 2 et s\'épaissit', () => {
    expect(bouffeesFumee(0)).toBe(0);
    expect(bouffeesFumee(1)).toBe(0);
    expect(bouffeesFumee(2)).toBeGreaterThan(0);
    expect(bouffeesFumee(3)).toBeGreaterThan(bouffeesFumee(2));
  });
  it('les fissures grandissent avec le stade sans changer les premières', () => {
    expect(fissures(7, 0)).toHaveLength(0);
    const a = fissures(7, 1), b = fissures(7, 3);
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThan(a.length);
    expect(b[0]).toEqual(a[0]);
  });
  it('une pièce perdue le reste aux stades suivants', () => {
    for (let i = 0; i < 40; i++) {
      for (let s = 0; s < 4; s++) {
        if (elementManquant(11, i, s as StadeDegats)) expect(elementManquant(11, i, (s + 1) as StadeDegats)).toBe(true);
      }
      expect(elementManquant(11, i, 0)).toBe(false);
    }
  });
});

describe('orientation des tourelles', () => {
  it('va vers la cible par le plus court chemin', () => {
    expect(pivoter(3.0, -3.0, 0.1, 1)).toBeGreaterThan(3.0);
    expect(pivoter(0, 1, 0.1, 1)).toBeCloseTo(0.1, 6);
    expect(pivoter(0, -1, 0.1, 1)).toBeCloseTo(-0.1, 6);
  });
  it('ne dépasse jamais la cible et ne bouge pas sans temps', () => {
    expect(pivoter(0, 0.05, 1, 5)).toBeCloseTo(0.05, 6);
    expect(pivoter(1, 2, 0, 5)).toBe(1);
    expect(normAngle(7)).toBeCloseTo(7 - 2 * Math.PI, 6);
  });
  it('angleVers pointe du tireur à la cible', () => {
    expect(angleVers(0, 0, 1, 0)).toBe(0);
    expect(angleVers(0, 0, 0, 2)).toBeCloseTo(Math.PI / 2, 6);
  });
  it('choisit la créature la plus proche dans la portée, en ignorant celles écartées', () => {
    const cs = [{ x: 5, y: 0, n: 'loin' }, { x: 2, y: 0, n: 'près' }, { x: 1, y: 0, n: 'enterrée' }];
    expect(plusProche(0, 0, 10, cs, (c) => c.n === 'enterrée')?.n).toBe('près');
    expect(plusProche(0, 0, 1.5, cs, (c) => c.n === 'enterrée')).toBeNull();
    expect(plusProche(0, 0, 10, [])).toBeNull();
  });
});

describe('débris et ruines', () => {
  it('les débris sont les mêmes pour un même identifiant et varient entre identifiants', () => {
    expect(choixDebris(5, 12)).toEqual(choixDebris(5, 12));
    expect(choixDebris(5, 12)).not.toEqual(choixDebris(6, 12));
    expect(choixDebris(5, 12)).toHaveLength(12);
  });
  it('le hachage reste dans [0, 1) et se répartit', () => {
    let min = 1, max = 0;
    for (let i = 0; i < 500; i++) {
      const h = hache(i, 3);
      min = Math.min(min, h); max = Math.max(max, h);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
    }
    expect(min).toBeLessThan(0.05);
    expect(max).toBeGreaterThan(0.95);
  });
  it('un débris est lancé, monte, puis retombe au sol', () => {
    const d = choixDebris(9, 1)[0];
    expect(posDebris(d, 0).h).toBe(0);
    expect(posDebris(d, 0.15).h).toBeGreaterThan(0);
    expect(posDebris(d, 1.5).h).toBe(0);
    expect(posDebris(d, 1.5).vivant).toBe(false);
  });
  it('l\'effondrement dure puis laisse la ruine', () => {
    expect(phaseRuine(0)).toEqual({ chute: 0, poussiere: 0, fini: false });
    expect(phaseRuine(0.45).chute).toBeCloseTo(0.5, 6);
    expect(phaseRuine(10).fini).toBe(true);
    expect(phaseRuine(10).poussiere).toBe(1);
  });
  it('les ruines gardées sont uniques et plafonnées', () => {
    const l: Ruine[] = [];
    ajouterRuine(l, { id: 1, genre: 'bastion', x: 0, y: 0, depuis: 0 });
    ajouterRuine(l, { id: 1, genre: 'bastion', x: 0, y: 0, depuis: 5 });
    expect(l).toHaveLength(1);
    for (let i = 2; i < RUINES_MAX + 10; i++) ajouterRuine(l, { id: i, genre: 'avant-poste', x: 0, y: 0, depuis: 0 });
    expect(l).toHaveLength(RUINES_MAX);
    expect(l[0].id).not.toBe(1);
  });
  it('un impact touche une construction dans son emprise', () => {
    expect(impactSurFort(10, 10, 1.5, 11, 10.5)).toBe(true);
    expect(impactSurFort(10, 10, 1.5, 14, 10)).toBe(false);
  });
});

describe('genre, réglages et projecteurs', () => {
  it('reconnaît les genres de construction', () => {
    expect(genreFort({ kind: 'forteresse' })).toBe('forteresse');
    expect(genreFort({ kind: 'bastion' })).toBe('bastion');
    expect(genreFort({ special: 'antenne' })).toBe('antenne');
    expect(genreFort({})).toBe('avant-poste');
  });
  it('Effets réduits, mouvement réduit et qualité Basse coupent le mouvement', () => {
    expect(reglagesFort(false, false, false)).toEqual({ anime: true, detail: true });
    expect(reglagesFort(true, false, false).anime).toBe(false);
    expect(reglagesFort(false, true, false).anime).toBe(false);
    const bas = reglagesFort(false, false, true);
    expect(bas.anime).toBe(false);
    expect(bas.detail).toBe(false);
  });
  it('les projecteurs ne brillent que la nuit et seulement animés', () => {
    expect(projecteurActif(0, true)).toBe(false);
    expect(projecteurActif(0.9, true)).toBe(true);
    expect(projecteurActif(0.9, false)).toBe(false);
    expect(forceProjecteur(0.2)).toBe(0);
    expect(forceProjecteur(1)).toBe(1);
    expect(capProjecteur(1, 3)).not.toBe(capProjecteur(1, 4));
  });
  it('chaque mode de couleurs donne des teintes complètes', () => {
    for (const m of MODES_COULEURS) {
      const t = teinteFort(m, '#f0a020', m === 'contraste' ? '#ffffff' : null);
      for (const v of Object.values(t)) expect(typeof v).toBe('string');
    }
    expect(teinteFort('normales', '#5fb0ff', null).tour).toBe('#3d6fd9');
  });
});
