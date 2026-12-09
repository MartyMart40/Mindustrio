// Pompe-vampire : boss d'épreuve de l'économie (calendrier sans deux boss de suite dès la planète 4, plantation, aspiration plafonnée, jamais de famine,
// cuve pleine qui repart, cuve rendue à la chute, blindage, sauvegarde, déterminisme, interface), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { pompeAspirer, pompePlafondMatiere, pompePlanter, pompeRemplissage, pompeVolTotal } from '../src/sim/pompe';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState, Human, SimEvent } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { bossAnnonce, bossArrivee, bossBarre, bossChute, bossConseil, bossConseilStock, bossProchain, bossResume, preavisBoss } from '../src/ui/boss';

const P = BOSS.pompe;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 4): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9; // aucun assaut ne vient troubler l'essai
  s.stock.biomasse = 3000; s.stock.fer = 800; s.stock.chitine = 400;
  return s;
}
function run(s: GameState, n: number, ev?: SimEvent[]): void {
  for (let i = 0; i < n; i++) {
    tick(s);
    if (ev !== undefined) for (const e of s.events) ev.push(e);
    s.events.length = 0;
  }
}
/** Une Pompe-vampire posée en (x, y), seule. */
function pompe(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'pompe', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}
/** Une pompe déjà plantée près du cerveau (à 12 tuiles). */
function plantee(s: GameState): Human {
  const h = pompe(s, s.brain.x + 12, s.brain.y + 0.5);
  run(s, 2);
  return h;
}
function coup(h: Human, d: number): void { h.hp -= d; }
const MATIERES = ['biomasse', 'fer', 'chitine'] as const;

describe('Pompe-vampire : calendrier', () => {
  it('assaut 10 dès la planète 4, ordinaire avant', () => {
    expect(P.planeteMin).toBe(4);
    expect(P.assaut).toBe(10);
    for (const p of [4, 5, 6, 7, 8]) expect(bossOf(p, 10, 4, true), 'planète ' + p).toBe('pompe');
    for (const p of [1, 2, 3]) expect(bossOf(p, 10, 4, true), 'planète ' + p).toBeNull();
    for (const p of [4, 5, 6, 7, 8]) for (let n = 1; n <= 80; n++) if (n !== 10) expect(bossOf(p, n, 4, true), 'P' + p + ' assaut ' + n).not.toBe('pompe');
  });
  it('jamais deux boss de suite sur les planètes 4 à 8, quel que soit le stade où le Mécha anticipé se déclenche', () => {
    for (const p of [4, 5, 6, 7, 8]) {
      for (let n = 1; n < 80; n++) expect(bossOf(p, n) !== null && bossOf(p, n + 1) !== null, 'P' + p + ' assauts ' + n + ' et ' + (n + 1)).toBe(false);
      for (let s0 = 1; s0 <= 30; s0++) {
        let venu = false;
        let prec: string | null = null;
        for (let n = 1; n <= 60; n++) {
          const b = bossOf(p, n, n >= s0 ? 4 : 3, venu);
          if (b === 'mecha') venu = true;
          expect(prec !== null && b !== null, 'P' + p + ' stade 4 à l\'assaut ' + s0 + ' : assauts ' + (n - 1) + ' (' + prec + ') et ' + n + ' (' + b + ')').toBe(false);
          prec = b;
        }
      }
    }
  });
  it('la suite des boss des planètes 4 à 8 : Tour-phare 6, Gyrodyne 8, Pompe 10, Croiseur 15 et 20, Zeppelin 24', () => {
    for (const p of [4, 5, 8]) {
      const suite: [number, string][] = [[6, 'phare'], [8, 'gyrodyne'], [10, 'pompe'], [15, 'croiseur'], [20, 'croiseur'], [24, 'zeppelin']];
      for (const [n, b] of suite) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).toBe(b);
      for (const n of [5, 7, 9, 11, 13, 14]) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).toBeNull();
    }
  });
  it('le Mécha anticipé évite les assauts 9 et 11 et attend l’assaut 12 dès la planète 4', () => {
    expect(bossOf(4, 11, 4, false)).toBeNull();
    expect(bossOf(4, 12, 4, false)).toBe('excavatrice'); // l'Excavatrice-pilleuse tient l'assaut 12
    expect(bossOf(4, 17, 4, false)).toBe('mecha');
    expect(bossOf(3, 17, 4, false)).toBe('mecha');
  });
  it('c’est un boss au sol sans arme, dont la récompense est versée à sa chute, plafond de vol compris', () => {
    expect(HUMANS.pompe.boss).toBe(true);
    expect(HUMANS.pompe.flying).toBe(false);
    expect(HUMANS.pompe.damage).toBe(0);
    expect(BOSS.reward.pompe.or).toBeGreaterThan(0);
    expect(P.plafond).toBeLessThanOrEqual(0.25);
    expect(P.plancherBio).toBeGreaterThan(0);
    expect(P.matieres).toEqual(['biomasse', 'fer', 'chitine']);
  });
  it('l’escorte est réduite et l’assaut 10 de la Pompe n’est pas doublé', () => {
    expect(P.escorte).toBeLessThan(1);
  });
});

describe('Pompe-vampire : aspiration', () => {
  it('roule vers le cerveau, se plante à la distance voulue sans bouger puis mesure le stock', () => {
    const s = partie();
    const h = pompe(s, s.brain.x + 40, s.brain.y + 0.5);
    expect(h.cd3).toBe(0);
    expect(h.cuve).toBeUndefined();
    const ev: SimEvent[] = [];
    for (let i = 0; i < 90 * TPS && h.cd3 === 0; i++) run(s, 1, ev);
    expect(h.cd3).toBe(1);
    expect(ev.some((e) => e.type === 'pompePlante')).toBe(true);
    expect(Math.hypot(h.x - (s.brain.x + 0.5), h.y - (s.brain.y + 0.5))).toBeLessThanOrEqual(P.plante + 0.5);
    const x = h.x, y = h.y;
    run(s, 10 * TPS);
    expect(Math.hypot(h.x - x, h.y - y)).toBeLessThan(0.01);
    expect(h.cuve).toBeDefined();
  });
  it('aspire une fois par seconde du stock vers la cuve, et rien d’autre : or, méthane, neurogel, ichor intacts', () => {
    const s = partie();
    s.stock.or = 500; s.stock.methane = 300; s.stock.neurogel = 120; s.stock.ichor = 15;
    const h = plantee(s);
    const avant = { ...s.stock };
    const ev: SimEvent[] = [];
    run(s, 5 * TPS, ev);
    const asp = ev.filter((e) => e.type === 'pompeAspire');
    expect(asp.length).toBeGreaterThanOrEqual(4);
    expect(asp.length).toBeLessThanOrEqual(6);
    for (const m of MATIERES) expect(s.stock[m]).toBeLessThan(avant[m]);
    expect(s.stock.or).toBe(500); expect(s.stock.methane).toBe(300); expect(s.stock.neurogel).toBe(120); expect(s.stock.ichor).toBe(15);
    // ce qui sort du stock est dans la cuve, à l'unité près
    for (let i = 0; i < 3; i++) expect(avant[MATIERES[i]] - s.stock[MATIERES[i]]).toBeCloseTo((h.cuve as number[])[i], 6);
    expect(pompeRemplissage(h)).toBeGreaterThan(0);
  });
  it('le vol ne dépasse jamais le quart du stock de départ, ni le plafond absolu, même si elle aspire jusqu’au bout', () => {
    const s = partie();
    s.stock.biomasse = 20000; s.stock.fer = 12000; s.stock.chitine = 100;
    const dep = { ...s.stock };
    const h = plantee(s);
    run(s, (P.aspire / TPS + 20) * TPS);
    const c = h.cuve as number[];
    for (let i = 0; i < 3; i++) {
      const m = MATIERES[i];
      expect(c[i], m).toBeLessThanOrEqual(Math.min(dep[m] * P.plafond, P.plafondAbs) + 1e-6);
      expect(c[i], m).toBeLessThanOrEqual(dep[m] * 0.25 + 1e-6);
    }
    expect(c[0]).toBeCloseTo(P.plafondAbs, 3); // biomasse : plafond absolu atteint
    expect(c[1]).toBeCloseTo(P.plafondAbs, 3);
  });
  it('ne cause jamais de famine : la biomasse ne descend jamais sous le plancher, et un stock vide n’est pas touché', () => {
    const s = partie();
    s.stock.biomasse = 300; s.stock.fer = 0; s.stock.chitine = 0;
    const h = plantee(s);
    for (let i = 0; i < 100 * TPS; i++) {
      run(s, 1);
      s.stock.biomasse = Math.max(s.stock.biomasse, 0);
    }
    expect(s.stock.biomasse).toBeGreaterThanOrEqual(P.plancherBio - 1e-6 - 5); // (le métabolisme du cerveau grignote un peu, la pompe jamais sous le plancher)
    expect(s.stock.fer).toBe(0);
    expect(s.stock.chitine).toBe(0);
    expect((h.cuve as number[])[0]).toBeLessThanOrEqual(300 * P.plafond + 1e-6);
    // directement : stock en dessous du plancher, rien à prendre
    const t = partie();
    t.stock.biomasse = P.plancherBio - 10;
    const k = pompe(t, t.brain.x + 12, t.brain.y);
    pompePlanter(k, t.stock);
    const pris = pompeAspirer(k, t.stock);
    expect(pris.biomasse).toBeUndefined();
    expect(t.stock.biomasse).toBe(P.plancherBio - 10);
  });
  it('plafond par matière : un quart de la réserve de départ, au plus plafondAbs', () => {
    expect(pompePlafondMatiere(1000)).toBeCloseTo(250, 6);
    expect(pompePlafondMatiere(1e6)).toBe(P.plafondAbs);
    expect(pompePlafondMatiere(-5)).toBe(0);
  });
  it('un joueur qui a dépensé son stock avant la plantation perd moins', () => {
    const riche = partie(); riche.stock.biomasse = 3000; riche.stock.fer = 800; riche.stock.chitine = 400;
    const pauvre = partie(); pauvre.stock.biomasse = 400; pauvre.stock.fer = 100; pauvre.stock.chitine = 40;
    const hr = plantee(riche), hp = plantee(pauvre);
    run(riche, 30 * TPS); run(pauvre, 30 * TPS);
    expect(pompeVolTotal(hp)).toBeLessThan(pompeVolTotal(hr) / 3);
  });
});

describe('Pompe-vampire : cuve pleine, destruction, blindage', () => {
  it('cuve pleine : elle ferme ses vannes puis repart avec tout, sans butin', () => {
    const s = partie();
    const h = plantee(s);
    const ev: SimEvent[] = [];
    run(s, (P.aspire / TPS + 2) * TPS, ev);
    expect(ev.some((e) => e.type === 'pompePleine')).toBe(true);
    expect(h.cd3).toBeGreaterThanOrEqual(2);
    const orAvant = s.stock.or;
    run(s, (P.fermeture / TPS + 40) * TPS, ev);
    expect(ev.some((e) => e.type === 'bossRepart' && e.boss === 'pompe')).toBe(true);
    expect(s.humans.has(h.id)).toBe(false);
    expect(s.stock.or).toBe(orAvant);
    expect(ev.some((e) => e.type === 'bossTombe')).toBe(false);
    expect((s.bossSlain ?? []).includes('pompe')).toBe(false);
  });
  it('détruite en cours d’aspiration : la cuve éclate et rend sa part, plus le butin', () => {
    const s = partie();
    const h = plantee(s);
    run(s, 10 * TPS);
    const c = [...(h.cuve as number[])];
    expect(c[0]).toBeGreaterThan(0);
    const avant = { ...s.stock };
    const ev: SimEvent[] = [];
    h.hp = 1; h.hp0 = 1; h.bq = 1e9;
    h.hp = 0;
    run(s, 2, ev);
    expect(s.humans.has(h.id)).toBe(false);
    const rend = ev.find((e) => e.type === 'pompeRend');
    expect(rend).toBeDefined();
    for (let i = 0; i < 3; i++) {
      const m = MATIERES[i];
      const attendu = c[i] * P.rendu;
      if (rend !== undefined && rend.type === 'pompeRend') expect(rend.rendu[m] ?? 0).toBeCloseTo(attendu, 3);
      expect(s.stock[m]).toBeGreaterThan(avant[m] + attendu - 10); // (le métabolisme du cerveau grignote un peu de biomasse)
    }
    expect(s.stock.or).toBeGreaterThanOrEqual(avant.or + (BOSS.reward.pompe.or ?? 0) - 1);
    expect((s.bossSlain ?? []).includes('pompe')).toBe(true);
    expect(ev.some((e) => e.type === 'bossTombe' && e.boss === 'pompe')).toBe(true);
    // jamais plus que ce qu'elle avait pris : la perte nette est positive
    expect(P.rendu).toBeLessThan(1);
  });
  it('blindage : un déluge de dégâts ne la tue pas d’un coup, un combat dure au moins 1 / blindage secondes', () => {
    const s = partie();
    const h = plantee(s);
    for (let i = 0; i < 20 * TPS; i++) { coup(h, 100000); run(s, 1); }
    expect(h.hp).toBeGreaterThan(0);
    const perdu = 1 - h.hp / h.maxHp;
    expect(perdu).toBeLessThan((20 + P.banque + 1) * P.blindage + 0.02);
  });
  it('ne blesse jamais le cerveau, les organes ni les créatures', () => {
    const s = partie();
    const cerveau = s.brain.hp;
    const nb = s.organs.size;
    plantee(s);
    run(s, 60 * TPS);
    expect(s.brain.hp).toBeGreaterThanOrEqual(cerveau - 0.001);
    expect(s.organs.size).toBe(nb);
  });
});

describe('Pompe-vampire : sauvegarde et déterminisme', () => {
  it('sa cuve, sa phase et son blindage traversent une sauvegarde, qui se relit à l’identique', () => {
    const s = partie();
    const h = plantee(s);
    coup(h, 800);
    run(s, 12 * TPS);
    const t = deserialize(serialize(s));
    const h2 = t.humans.get(h.id);
    const champs = (x: Human | undefined) => x && { cd2: x.cd2, cd3: x.cd3, cdn: x.cdn, cdp: x.cdp, bq: x.bq, hp0: x.hp0, cuve: x.cuve, x: x.x };
    expect(champs(h2)).toEqual(champs(h));
    const hum = (g: GameState): string => JSON.stringify([...g.humans.values()]);
    expect(hum(t)).toBe(hum(s));
  });
  it('une cuve abîmée dans une sauvegarde est reconstituée (vide : elle ne prend plus rien)', () => {
    const s = partie();
    const h = plantee(s);
    const brut = JSON.parse(serialize(s)) as { humans: { v: [number, { id: number; cuve?: unknown; bq?: unknown }][] } };
    for (const [, x] of brut.humans.v) if (x.id === h.id) { x.cuve = ['x', 1]; x.bq = 'x'; }
    const t = deserialize(JSON.stringify(brut));
    const h2 = t.humans.get(h.id) as Human;
    expect(h2.cuve).toEqual([0, 0, 0, 0, 0, 0]);
    expect(Number.isFinite(h2.bq ?? NaN)).toBe(true);
    const stock = { ...t.stock };
    run(t, 5 * TPS);
    for (const m of MATIERES) expect(t.stock[m]).toBeGreaterThanOrEqual(stock[m] - 1e-6 - 40); // (aucune aspiration : seul le métabolisme pèse)
  });
  it('une partie rechargée en pleine aspiration continue exactement comme la partie continue', () => {
    const s = partie(7);
    plantee(s);
    run(s, 15 * TPS);
    const t = deserialize(serialize(s));
    run(s, 40 * TPS); run(t, 40 * TPS);
    expect(serialize(t)).toBe(serialize(s));
  });
  it('deux parties de même graine donnent le même état', () => {
    const play = (): string => { const s = partie(9); pompe(s, s.brain.x + 40, s.brain.y + 3); run(s, 90 * TPS); return serialize(s); };
    expect(play()).toBe(play());
  });
});

describe('Pompe-vampire : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    const textes = [bossAnnonce('pompe', 10), bossResume('pompe'), bossConseil('pompe'), bossArrivee('pompe'), bossChute('pompe', BOSS.reward.pompe), HUMANS.pompe.name, HUMANS.pompe.desc ?? ''];
    for (const t of textes) { expect(t.length).toBeGreaterThan(5); expect(t).not.toMatch(TIRET); expect(t).not.toContain('case'); }
    expect(bossAnnonce('pompe', 10)).toContain('Épreuve');
    expect(bossConseil('pompe')).toContain('cuve');
    expect(bossConseil('pompe')).toContain('tuiles');
  });
  it('préavis trois assauts avant, avec le conseil de défendre et de garder un revenu solide, une fois par planète', () => {
    const a = preavisBoss(4, 3, 8);
    expect(a).not.toBeNull();
    expect(a?.id).toBe('boss-preavis:pompe:4');
    expect(a?.texte).toContain('assaut 10');
    expect(a?.texte).toContain('défense');
    expect(a?.texte).toContain('revenu');
    expect(a?.texte).not.toMatch(TIRET);
    expect(preavisBoss(4, 3, 8, false, (id) => id === 'boss-preavis:pompe:4')?.id).not.toBe('boss-preavis:pompe:4');
    expect(preavisBoss(4, 3, 10)?.id).not.toBe('boss-preavis:pompe:4');
    expect(preavisBoss(3, 3, 8)?.id).not.toBe('boss-preavis:pompe:3');
  });
  it('la barre de boss montre la phase et la jauge de la cuve', () => {
    const s = partie();
    const h = plantee(s);
    let b = bossBarre(s);
    expect(b?.type).toBe('pompe');
    expect(b?.etat).toBe('aspire ton stock');
    expect(b?.cuve).toBeCloseTo(0, 1);
    run(s, 20 * TPS);
    b = bossBarre(s);
    expect((b?.cuve ?? 0)).toBeGreaterThan(0.1);
    expect(b?.cuve).toBeLessThanOrEqual(1);
    h.cd3 = 2;
    expect(bossBarre(s)?.etat).toBe('cuve pleine');
    const t = partie();
    const k = pompe(t, t.brain.x + 40, t.brain.y);
    expect(k.cd3).toBe(0);
    expect(bossBarre(t)?.etat).toBe('en route');
    expect(bossBarre(t)?.cuve).toBe(0);
  });
  it('le conseil sur le stock dit ce qu’on risque, et rassure quand il est vide', () => {
    const s = partie();
    const t = bossConseilStock(s, 'pompe');
    expect(t).not.toBeNull();
    expect(t).toContain('biomasse');
    expect(t).not.toMatch(TIRET);
    expect(bossConseilStock(s, 'phare')).toBeNull();
    s.stock.biomasse = 0; s.stock.fer = 0; s.stock.chitine = 0;
    expect(bossConseilStock(s, 'pompe')).toContain('presque vide');
  });
  it('le prochain boss annoncé sur la planète 4 passe par la Pompe', () => {
    const s = partie();
    s.waves.phase = 'calme'; s.waves.number = 9;
    expect(bossProchain(s, true)).toEqual({ boss: 'pompe', assaut: 10 });
  });
});
