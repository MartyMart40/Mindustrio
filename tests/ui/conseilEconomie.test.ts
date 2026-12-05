/** Conseil d'économie (creux de 5 à 9 min) : quoi faire de la biomasse qui dort au stade 2. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/sim';
import { canPlaceOrgan } from '../../src/sim/organs';
import { planUsine } from '../../src/sim/auto';
import { ECO, economieAdvice, manqueStade } from '../../src/ui/economie';
import { bilanGeste, gesteDuGuide, texteGeste } from '../../src/ui/auto';
import type { GameState } from '../../src/sim/types';
import { NodeKind, tkey } from '../../src/sim/types';
import { nodeAt } from '../../src/sim/world';

/** Stade 2, tutoriel fini, tapis élargi, biomasse qui dort, ni or ni chitine. */
function partie(): GameState {
  const s = createGame(7);
  s.evo.stage = 2;
  s.waves.number = 2;
  s.waves.phase = 'calme';
  (s as { ui?: { done: string[] } }).ui = { done: ['assaut1', 'racine'] };
  for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
  s.stock.biomasse = 2000; s.stock.fer = 400; s.stock.or = 0; s.stock.chitine = 0;
  s.stock.minerai_fer = 0; s.stock.minerai_or = 0;
  return s;
}

describe('economieAdvice', () => {
  it('se tait sous la biomasse dormante, pendant un assaut et pendant le tutoriel', () => {
    const s = partie();
    s.stock.biomasse = ECO.dormante - 1;
    expect(economieAdvice(s)).toBeNull();
    s.stock.biomasse = 2000;
    s.waves.phase = 'assaut';
    expect(economieAdvice(s)).toBeNull();
    s.waves.phase = 'calme';
    (s as { ui?: { done: string[] } }).ui = { done: [] };
    expect(economieAdvice(s)).toBeNull();
  });

  it('demande des glandes quand la chitine manque, et Fais-le les pose près du cerveau', () => {
    const s = partie();
    expect(manqueStade(s)?.manque.chitine).toBe(600);
    const a = economieAdvice(s);
    expect(a?.id).toBe('eco-glande');
    expect(a?.poses).toBe(ECO.maxPoses);
    expect(a?.text).not.toMatch(/[\u2013\u2014]/);
    const g = gesteDuGuide(s, 'eco-glande');
    expect(g?.genre).toBe('usine');
    expect(g?.conseil).toBe('eco-glande');
    expect(g?.plan.poses.length).toBe(ECO.maxPoses);
    for (const p of g!.plan.poses) {
      expect(p.organ).toBe('glande');
      expect(canPlaceOrgan(s, 'glande', p.x, p.y).ok).toBe(true);
    }
    expect(texteGeste(g!).text).toMatch(/^3 glandes de synthèse près du cerveau/);
    expect(bilanGeste(g!, 2)).toBe('2 glandes de synthèse posées près du cerveau.');
  });

  it('passe aux digesteurs quand le minerai attend au stock', () => {
    const s = partie();
    s.stock.minerai_or = 400;
    const a = economieAdvice(s);
    expect(a?.id).toBe('eco-digesteur');
    expect(gesteDuGuide(s, 'eco-digesteur')?.plan.poses.every((p) => p.organ === 'digesteur')).toBe(true);
  });

  it('montre le gisement d’or quand la chitine est assurée', () => {
    const s = partie();
    s.stock.chitine = 600;
    const a = economieAdvice(s);
    expect(a?.id).toBe('eco-or');
    expect(a?.cible).toBe('or');
    expect(a?.text).toMatch(/relie un gisement d’or/);
    expect(gesteDuGuide(s, 'eco-or')).toBeNull();
  });
});

describe('surrégime', () => {
  it('proposé quand l’or arrive déjà mais manque encore', () => {
    const s = partie();
    s.stock.chitine = 600; s.stock.fer = 600; s.stock.or = 100;
    expect(economieAdvice(s)?.id).toBe('eco-or');
    expect(economieAdvice(s)?.text).toMatch(/relie un gisement d’or/);
    // assez de tuiles d'or absorbées par des tentacules reliés : l'or arrive, le surrégime l'accélère
    let n = 0;
    for (let r = 0; r < 140 && n < 14; r++) for (let dx = -r; dx <= r && n < 14; dx++) for (const dy of [-r, r]) {
      const x = s.brain.x + dx, y = s.brain.y + dy;
      if (n < 14 && nodeAt(s, x, y)?.kind === NodeKind.GisementOr && !s.segments.has(tkey(x, y))) {
        s.segments.set(tkey(x, y), { x, y, parent: -1, hp: 10, maxHp: 10, flowed: 0, level: 1, item: null, progress: 0, rooted: true, absorbTimer: 0, connected: true, organ: 0, rr: 0 });
        n++;
      }
    }
    expect(n).toBe(14);
    s.stock.biomasse = 1800 + 600;
    const a = economieAdvice(s);
    expect(a?.id).toBe('eco-surregime');
    expect(a?.text).toMatch(/attend 600 d’or : lance le Surrégime$/);
    // l'or arrive trop lentement (600 manquants à 50 par minute) : un autre gisement d'abord
    s.stock.biomasse = 2400;
    expect(economieAdvice(s, { parMin: { or: 50 } })?.text).toBe('L’or arrive au compte-gouttes (50 par minute) : relie un autre gisement d’or');
    expect(economieAdvice(s, { parMin: { or: 200 } })?.id).toBe('eco-surregime');
    s.stock.biomasse = 1800 + 599;
    expect(economieAdvice(s)?.id).not.toBe('eco-surregime');
  });
});

describe('offrande', () => {
  it('proposée quand la biomasse déborde et que rien d’autre ne la réclame', () => {
    const s = partie();
    s.stock.chitine = 600; s.stock.or = 700; s.stock.fer = 600;
    expect(economieAdvice(s)).toBeNull();
    s.stock.biomasse = 6000;
    const a = economieAdvice(s);
    expect(a?.id).toBe('eco-offrande');
    expect(a?.outil).toBe('evolution');
    expect(a?.text).toMatch(/niveau 1, pour 900$/);
  });
  it('se tait au stade 3 tant que le méthane n’a jamais été trouvé', () => {
    const s = partie();
    s.evo.stage = 3;
    s.stock.biomasse = 9000; s.stock.chitine = 5000;
    expect(economieAdvice(s)).toBeNull();
    s.stats.absorbed.methane = 10; s.stats.absorbed.ichor = 1; s.stock.or = 10;
    expect(economieAdvice(s)?.id).toBe('eco-offrande');
  });
  it('garde toujours de quoi passer le stade', () => {
    const s = partie();
    s.stock.chitine = 600; s.stock.or = 700; s.stock.fer = 600;
    s.stock.biomasse = ECO.deborde;
    expect(economieAdvice(s)).toBeNull();
  });
});

describe('planUsine', () => {
  it('est pur, respecte l’écart et le budget', () => {
    const s = partie();
    const avant = JSON.stringify(s.stock);
    const p = planUsine(s, 'glande', 3);
    expect(JSON.stringify(s.stock)).toBe(avant);
    for (let i = 0; i < p.poses.length; i++) for (let j = i + 1; j < p.poses.length; j++) {
      const a = p.poses[i], b = p.poses[j];
      expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(2);
    }
    s.stock.fer = 30;
    expect(planUsine(s, 'glande', 3).poses.length).toBe(1);
  });
});
