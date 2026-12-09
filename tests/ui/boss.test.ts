import { describe, expect, it } from 'vitest';
import { BOSS, HUMANS } from '../../src/content/content';
import { createGame } from '../../src/sim/sim';
import { spawnHuman } from '../../src/sim/combat';
import type { GameState, HumanId } from '../../src/sim/types';
import { bossAnnonce, bossArrivee, bossBarre, bossChute, bossConseil, bossProchain, premierBoss, preavisBoss, estBossType, recompenseTexte } from '../../src/ui/boss';
import { HAUTS_FAITS } from '../../src/ui/hautsFaits';
import { estBoss, formeHumain, rayonHumain, reperDanger, demiLutin } from '../../src/render/humains';
import { MODES_COULEURS, couleurEnnemi, paletteCouleurs } from '../../src/render/couleurs';
import { FLASH_BOSS_DUREE, flashBossAlpha, sequenceFinale } from '../../src/render/moments';
import { echelleSfx } from '../../src/ui/mixage';

const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(): GameState { return createGame(5, {}); }

describe('barre de vie du boss', () => {
  it('absente sans boss, présente avec : nom, vie en pourcent, critique sous 25 %', () => {
    const s = partie();
    expect(bossBarre(s)).toBeNull();
    spawnHuman(s, 'soldat', 30.5, 0.5);
    expect(bossBarre(s)).toBeNull();
    const m = spawnHuman(s, 'mecha', 40.5, 0.5);
    let b = bossBarre(s)!;
    expect(b.nom).toBe('Mécha-goliath');
    expect(b.pct).toBe(100);
    expect(b.frac).toBe(1);
    expect(b.critique).toBe(false);
    expect(b.autres).toBe(0);
    m.hp = m.maxHp * 0.2;
    b = bossBarre(s)!;
    expect(b.pct).toBe(20);
    expect(b.critique).toBe(true);
    m.hp = 3;
    expect(bossBarre(s)!.pct).toBe(1);
  });
  it('avec deux boss, montre le plus costaud et compte l\'autre', () => {
    const s = partie();
    spawnHuman(s, 'croiseur', 40.5, 0.5);
    spawnHuman(s, 'mecha', 50.5, 0.5);
    const b = bossBarre(s)!;
    expect(b.type).toBe('mecha');
    expect(b.autres).toBe(1);
  });
  it('un boss mort n\'est plus affiché', () => {
    const s = partie();
    const m = spawnHuman(s, 'mecha', 40.5, 0.5);
    m.hp = 0;
    expect(bossBarre(s)).toBeNull();
  });
});

describe('annonce du prochain boss', () => {
  it('trouve l\'assaut de boss suivant, avant ou pendant l\'assaut', () => {
    const s = partie();
    s.waves.number = 3; s.waves.phase = 'calme';
    expect(bossProchain(s)).toEqual({ boss: 'rouleau', assaut: 5 });
    expect(bossProchain(s, false, true)).toEqual({ boss: 'croiseur', assaut: 20 });
    s.waves.number = 5; s.waves.phase = 'assaut';
    expect(bossProchain(s)).toEqual({ boss: 'moissonneuse', assaut: 11 });
    s.waves.phase = 'calme';
    s.waves.number = 10;
    expect(bossProchain(s)).toEqual({ boss: 'moissonneuse', assaut: 11 });
    s.waves.phase = 'assaut';
    expect(bossProchain(s)).toEqual({ boss: 'moissonneuse', assaut: 11 });
    s.waves.number = 11; s.waves.phase = 'assaut';
    expect(bossProchain(s)).toEqual({ boss: 'croiseur', assaut: 20 });
    s.waves.number = 13; s.waves.phase = 'assaut';
    expect(bossProchain(s)).toEqual({ boss: 'croiseur', assaut: 20 });
    s.planet = BOSS.croiseurPlanet;
    s.waves.number = 11;
    expect(bossProchain(s)).toEqual({ boss: 'excavatrice', assaut: 12 }); // (dès la planète 3 : l'Excavatrice-pilleuse)
    s.waves.number = 12;
    expect(bossProchain(s)).toEqual({ boss: 'croiseur', assaut: 15 });
  });
  it('le Mécha anticipé : au stade 4 il est le prochain boss (assaut 17 sur la planète 3), sauf s’il est déjà venu ; décidé à l’annonce, il y reste', () => {
    const s = partie(); s.planet = 3; // (planète 3 : l'Excavatrice-pilleuse tient l'assaut 12, le Croiseur le 15 : le premier assaut libre est le 17)
    s.evo.stage = 4; s.waves.number = 10; s.waves.phase = 'assaut';
    expect(bossProchain(s)).toEqual({ boss: 'excavatrice', assaut: 12 });
    s.waves.number = 15;
    expect(bossProchain(s)).toEqual({ boss: 'mecha', assaut: 17 });
    expect(bossProchain(s, true)).toEqual({ boss: 'croiseur', assaut: 20 });
    s.waves.mechaDone = true;
    expect(bossProchain(s)).toEqual({ boss: 'croiseur', assaut: 20 });
    // annoncé sans boss (stade 3 au tirage), le stade 4 venu ensuite ne change pas l'assaut annoncé
    const t = partie();
    t.waves.number = 13; t.waves.phase = 'calme'; t.waves.drawnFor = 13; t.waves.boss = null; t.evo.stage = 4;
    // (planète 1 : l'assaut 13 est décidé sans boss ; le stade 4 venu ensuite ne le change pas, le Mécha vient à l'assaut libre suivant)
    expect(bossProchain(t)).toEqual({ boss: 'mecha', assaut: 14 });
    expect(bossProchain(t, true)).toEqual({ boss: 'croiseur', assaut: 20 });
  });
  it('les textes sont en français, sans tiret long, et nomment le boss', () => {
    for (const id of ['mecha', 'croiseur'] as HumanId[]) {
      const textes = [bossAnnonce(id, 10), bossConseil(id), bossArrivee(id), bossChute(id, BOSS.reward[id as 'mecha']), HUMANS[id].name, HUMANS[id].desc ?? ''];
      for (const t of textes) { expect(t.length).toBeGreaterThan(5); expect(TIRET.test(t), t).toBe(false); }
      expect(bossAnnonce(id, 10)).toContain(HUMANS[id].name.split('-')[0].split(' ')[0]);
      expect(estBossType(id)).toBe(true);
    }
    expect(estBossType('titan')).toBe(false);
    expect(recompenseTexte({ or: 400, ichor: 40 })).toBe('400 or, 40 ichor');
  });
});

describe('haut fait et récompense', () => {
  it('deux hauts faits de boss, débloqués à la chute', () => {
    const s = partie();
    const mecha = HAUTS_FAITS.find((f) => f.id === 'boss-mecha')!, croiseur = HAUTS_FAITS.find((f) => f.id === 'boss-croiseur')!;
    expect(mecha.test(s)).toBe(false);
    expect(croiseur.test(s)).toBe(false);
    s.bossSlain = ['mecha'];
    expect(mecha.test(s)).toBe(true);
    expect(croiseur.test(s)).toBe(false);
    s.bossSlain.push('croiseur');
    expect(croiseur.test(s)).toBe(true);
  });
});

describe('silhouettes et couleurs des boss', () => {
  it('énormes, plus grands que le titan, avec leur propre forme et un repère de danger épais', () => {
    for (const id of ['mecha', 'croiseur'] as HumanId[]) {
      expect(estBoss(id)).toBe(true);
      expect(rayonHumain(id)).toBeGreaterThan(2 * rayonHumain('titan'));
      expect(demiLutin(id)).toBeGreaterThan(demiLutin('titan'));
      for (const m of MODES_COULEURS) expect(reperDanger(id, m)!.largeur).toBeGreaterThan(reperDanger('titan', m)!.largeur);
    }
    expect(formeHumain('mecha')).not.toBe(formeHumain('croiseur'));
    expect(estBoss('titan')).toBe(false);
  });
  it('une couleur par mode de couleurs, dont une jaune en daltonisme', () => {
    const base = { ennemis: { mecha: HUMANS.mecha.color, croiseur: HUMANS.croiseur.color } };
    for (const m of MODES_COULEURS) {
      const p = paletteCouleurs(m, base);
      for (const id of ['mecha', 'croiseur']) expect(couleurEnnemi(p, id, HUMANS[id as 'mecha'].color)).toMatch(/^#[0-9a-f]{6}$/i);
    }
    const d = paletteCouleurs('daltonisme', base);
    expect(d.ennemis.mecha).toBeDefined();
    expect(d.ennemis.croiseur).toBeDefined();
  });
});

describe('grands moments de la chute', () => {
  it('le flash monte vite puis retombe, plus sobre en Effets réduits', () => {
    expect(flashBossAlpha(-1, false)).toBe(0);
    expect(flashBossAlpha(FLASH_BOSS_DUREE + 0.1, false)).toBe(0);
    expect(flashBossAlpha(0.12, false)).toBeGreaterThan(0.9);
    expect(flashBossAlpha(1.2, false)).toBeLessThan(flashBossAlpha(0.4, false));
    for (let a = 0; a < 2; a += 0.05) expect(flashBossAlpha(a, true)).toBeLessThanOrEqual(0.35);
    expect(flashBossAlpha(FLASH_BOSS_DUREE * 0.7, true)).toBe(0);
  });
  it('la séquence finale enchaîne des explosions de plus en plus fortes puis la déflagration centrale', () => {
    const seq = sequenceFinale(3.2, false);
    expect(seq.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < seq.length; i++) expect(seq[i].delai).toBeGreaterThan(seq[i - 1].delai);
    for (let i = 1; i < seq.length - 1; i++) expect(seq[i].taille).toBeGreaterThanOrEqual(seq[i - 1].taille);
    const last = seq[seq.length - 1];
    expect(last.taille).toBe(1);
    expect(last.dx).toBe(0);
    for (const e of seq) expect(Math.hypot(e.dx, e.dy)).toBeLessThanOrEqual(3.2);
    // déterministe, et réduite à la seule déflagration en Effets réduits
    expect(sequenceFinale(3.2, false)).toEqual(seq);
    expect(sequenceFinale(3.2, true)).toHaveLength(1);
  });
});

describe('sons des boss', () => {
  it('l\'arrivée et la chute dominent, les pas et le canon restent sous les alertes', () => {
    expect(echelleSfx('boss')).toBeGreaterThan(1);
    expect(echelleSfx('bossChute')).toBeGreaterThan(1);
    expect(echelleSfx('bossPas')).toBeLessThanOrEqual(1);
    expect(echelleSfx('bossCanon')).toBeLessThanOrEqual(1);
  });
});

describe('préavis du premier boss', () => {
  it('le premier boss possible est le Mécha, à l’assaut qui suit le dixième', () => {
    expect(premierBoss(2)).toEqual({ boss: 'mecha', assaut: 11 });
    expect(premierBoss(1)).toEqual({ boss: 'mecha', assaut: 13 }); // (la Moissonneuse-trancheuse tient l'assaut 11 : le Mécha attend l'assaut 13)
    for (const p of [3, 4, 5, 7]) expect(premierBoss(p)).toEqual({ boss: 'mecha', assaut: 17 }); // (l'Excavatrice-pilleuse tient l'assaut 12, le Croiseur le 15 : le Mécha attend l'assaut 17)
  });
  it('préavis seulement dans les assauts qui précèdent le premier Mécha, et tant qu’il n’est pas venu', () => {
    expect(preavisBoss(5, 3, 7)?.id).toBe('boss-preavis:gyrodyne:5'); // (le préavis du Gyrodyne-faucheur, assaut 8)
    expect(preavisBoss(5, 3, 8)).not.toBeNull();
    expect(preavisBoss(5, 3, 11)?.id).toBe('boss-preavis:excavatrice:5'); // (le préavis de l'Excavatrice-pilleuse, assaut 12)
    expect(preavisBoss(5, 3, 12)).toBeNull();
    expect(preavisBoss(5, 3, 16)?.id).toBe('boss-preavis:5'); // (le Mécha, attendu à l'assaut 17)
    expect(preavisBoss(5, 3, 17)).toBeNull();
    expect(preavisBoss(3, 3, 12)).toBeNull();
    expect(preavisBoss(3, 4, 8, true)).toBeNull();
  });
  it('texte : attendre le stade 4 au stade 3, assaut 11 au stade 4, identifiant par planète', () => {
    const a = preavisBoss(3, 3, 14)!;
    expect(a.texte).toBe('Un Mécha-goliath viendra à l’assaut qui suivra ton arrivée au stade 4 : vise le stade 4 et garde des créatures en réserve.');
    expect(a.id).toBe('boss-preavis:3');
    expect(preavisBoss(3, 4, 14)!.texte).toBe('Un Mécha-goliath accompagnera l’assaut 17 : garde des créatures en réserve.');
    expect(preavisBoss(2, 3, 8)!.id).not.toBe(a.id);
    expect(a.texte).not.toMatch(TIRET);
    expect(a.texte).not.toContain('case');
  });
  it('l’indicateur d’assaut suivant signale le boss', () => {
    const s = partie(); s.planet = 3;
    s.waves.phase = 'calme';
    s.waves.number = 10;
    expect(bossProchain(s, false, true)).toEqual({ boss: 'croiseur', assaut: 15 });
    s.evo.stage = 4; s.waves.drawnFor = 10; s.waves.boss = null;
    expect(bossProchain(s)).toEqual({ boss: 'excavatrice', assaut: 12 });
    s.waves.number = 16; s.waves.drawnFor = 16;
    expect(bossProchain(s)).toEqual({ boss: 'mecha', assaut: 17 });
  });
});
