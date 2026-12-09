// Tour-phare : boss d'épreuve de la nuit et du Fanal (calendrier sans deux boss de suite, faisceau qui fragilise, lanterne exposée, fanal qui capte le faisceau,
// blindage, départ, sauvegarde, déterminisme, interface), sur le vrai monde.
import { describe, expect, it } from 'vitest';

import { BOSS, HUMANS, NOCTULE } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { lumieres } from '../src/sim/noctule';
import { phareAllume, phareExposee } from '../src/sim/phare';
import { deserialize, serialize } from '../src/sim/save';
import { createGame, tick } from '../src/sim/sim';
import { TPS, tkey } from '../src/sim/types';
import type { GameState, Human, Organ, SimEvent } from '../src/sim/types';
import { bossOf } from '../src/sim/waves';
import { bossAnnonce, bossArrivee, bossBarre, bossChute, bossConseil, bossConseilNuit, bossProchain, bossResume, preavisBoss } from '../src/ui/boss';

const P = BOSS.phare;
const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function partie(seed = 4, planet = 3): GameState {
  const s = createGame(seed, { planet });
  s.waves.timer = 1e9; // aucun assaut ne vient troubler l'essai
  s.stock.biomasse = 5000;
  return s;
}
function run(s: GameState, n: number, ev?: SimEvent[]): void {
  for (let i = 0; i < n; i++) {
    tick(s);
    if (ev !== undefined) for (const e of s.events) ev.push(e);
    s.events.length = 0;
  }
}
/** Un organe fini et relié, posé sur une tuile donnée. */
function organe(s: GameState, x: number, y: number, type: Organ['type'] = 'epine', hp = 400): Organ {
  const o: Organ = { id: s.nextId++, type, x, y, hp, maxHp: hp, connected: true, cooldown: 0, building: 0 };
  s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
  return o;
}
/** Une Tour-phare posée en (x, y), seule. */
function phare(s: GameState, x: number, y: number): Human {
  const h = spawnHuman(s, 'phare', x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}
/** Un coup de `d` dégâts sur la tour, comme le font les organes et les créatures (baisse de vie entre deux passages). */
function coup(h: Human, d: number): void { h.hp -= d; }

describe('Tour-phare : calendrier', () => {
  it('assaut 6 dès la planète 3, jamais sur les planètes 1 et 2', () => {
    expect(P.planeteMin).toBe(3);
    expect(P.assaut).toBe(6);
    for (const p of [3, 4, 5, 6, 7, 8]) expect(bossOf(p, 6, 3, true), 'planète ' + p).toBe('phare');
    for (const p of [1, 2]) expect(bossOf(p, 6, 3, true), 'planète ' + p).not.toBe('phare');
    for (const p of [3, 4, 5, 6, 7, 8]) for (let n = 1; n <= 80; n++) if (n !== 6) expect(bossOf(p, n, 3, true), 'P' + p + ' assaut ' + n).not.toBe('phare');
  });
  it('jamais deux boss de suite sur les planètes 3 à 8, quel que soit le stade où le Mécha anticipé se déclenche', () => {
    for (const p of [3, 4, 5, 6, 7, 8]) {
      // calendrier prévu d'avance (stade inconnu)
      for (let n = 1; n < 80; n++) expect(bossOf(p, n) !== null && bossOf(p, n + 1) !== null, 'P' + p + ' assauts ' + n + ' et ' + (n + 1)).toBe(false);
      // le stade 4 est atteint à l'assaut s0 : le Mécha vient au premier assaut libre, puis plus jamais d'anticipé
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
  it('le Gyrodyne garde l’assaut 8 et le Croiseur les assauts 15 et 20 : la tour les précède de deux assauts au moins', () => {
    for (const p of [3, 4, 5, 8]) {
      expect(bossOf(p, 8, 3, true)).toBe('gyrodyne');
      expect(bossOf(p, 15, 3, true)).toBe('croiseur');
      expect(bossOf(p, 20, 3, true)).toBe('croiseur');
      expect(bossOf(p, 7, 3, true)).toBeNull();
    }
    for (const p of [4, 5, 8]) expect(bossOf(p, 24, 3, true)).toBe('zeppelin');
  });
  it('le Mécha anticipé attend s’il tomberait à côté du Croiseur 15 ou 20', () => {
    expect(bossOf(3, 14, 4, false)).toBeNull();
    expect(bossOf(3, 16, 4, false)).toBeNull();
    expect(bossOf(3, 19, 4, false)).toBeNull();
    expect(bossOf(3, 21, 4, false)).toBeNull();
    expect(bossOf(3, 17, 4, false)).toBe('mecha');
    expect(bossOf(3, 11, 4, false)).toBeNull(); // à côté de l'Excavatrice-pilleuse de l'assaut 12
  });
  it('c’est un boss au sol sans arme à distance, dont la récompense est versée à sa chute', () => {
    expect(HUMANS.phare.boss).toBe(true);
    expect(HUMANS.phare.flying).toBe(false);
    expect(HUMANS.phare.damage).toBe(0);
    expect(BOSS.reward.phare.or).toBeGreaterThan(0);
  });
});

describe('Tour-phare : faisceau', () => {
  it('arrive avec sa lanterne, son faisceau allumé et son temps de combat', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 60, s.brain.y);
    expect(h.nac).toEqual([Math.round(h.maxHp * P.lanterne)]);
    expect(phareAllume(h)).toBe(true);
    expect(phareExposee(h)).toBe(false);
    expect(h.cdn).toBe(P.tenue);
  });
  it('les organes sous le faisceau sont fragilisés (lit), les autres non', () => {
    const s = partie();
    const bx = s.brain.x, by = s.brain.y;
    const proche = organe(s, bx + 14, by + 2);
    const loin = organe(s, bx + 14, by - 40);
    phare(s, bx + 20, by + 2);
    const ev: SimEvent[] = [];
    run(s, 8 * TPS, ev);
    expect(proche.lit).toBeDefined();
    expect(loin.lit).toBeUndefined();
    expect(ev.some((e) => e.type === 'phareTir')).toBe(true);
    // un organe éclairé encaisse davantage
    expect(BOSS.zeppelin.litMult).toBeGreaterThan(1);
  });
  it('le canon-lampe n’abat jamais un organe d’un coup et ne touche jamais au cerveau', () => {
    const s = partie();
    organe(s, s.brain.x + 14, s.brain.y + 2, 'epine', 400);
    const h = phare(s, s.brain.x + 20, s.brain.y + 2);
    const cerveau = s.brain.hp;
    for (let i = 0; i < 90 * TPS; i++) { tick(s); s.events.length = 0; h.hp = h.maxHp; h.hp0 = h.maxHp; h.ttl = 1e9; }
    expect(s.brain.hp).toBe(cerveau);
    expect(s.gameOver).toBeFalsy();
  });
  it('de nuit, son faisceau est une lumière pour les noctules (éblouies) ; de jour, aucune', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 30, s.brain.y);
    h.sx = s.brain.x + 28; h.sy = s.brain.y;
    s.bac = { heure: 'nuit' };
    const nuit = lumieres(s, [h]);
    expect(nuit.some((l) => l.x === h.sx && l.y === h.sy && l.r === NOCTULE.lumiere.phare)).toBe(true);
    s.bac = { heure: 'jour' };
    expect(lumieres(s, [h]).length).toBe(0);
    // lanterne brisée ou surchauffée : plus de lumière
    s.bac = { heure: 'nuit' };
    h.cd3 = 1;
    expect(lumieres(s, [h]).some((l) => l.x === h.sx)).toBe(false);
  });
  it('les humains dans la lumière frappent plus fort', () => {
    const degats = (avec: boolean): number => {
      const s = partie();
      const o = organe(s, s.brain.x + 30, s.brain.y, 'epine', 5000);
      const gardeCanon = P.canon;
      P.canon = 0; // seul l'effet de la lumière sur le soldat compte
      try {
        if (avec) {
          const h = phare(s, o.x - 3, o.y + 0.5);
          h.cd3 = 0; h.cd2 = 1e9; h.sx = o.x + 0.5; h.sy = o.y + 0.5; h.st = o.id; h.al = 1e9; h.cdn = 1e9;
        }
        const sol = spawnHuman(s, 'soldat', o.x + 0.5, o.y + 3.2);
        sol.ttl = 1e9;
        o.lit = avec ? undefined : 1e9; // dans les deux cas, l'organe encaisse x litMult (le faisceau le pose de lui-même)
        for (let i = 0; i < 100; i++) {
          tick(s); s.events.length = 0;
          if (avec) { const h = [...s.humans.values()].find((x) => x.type === 'phare'); if (h) { h.sx = o.x + 0.5; h.sy = o.y + 0.5; h.hp = h.maxHp; h.hp0 = h.maxHp; } }
          sol.hp = sol.maxHp; sol.target = null; sol.retarget = 0;
        }
        return 5000 - o.hp;
      } finally { P.canon = gardeCanon; }
    };
    const avec = degats(true), sans = degats(false);
    expect(sans).toBeGreaterThan(0);
    expect(avec / sans).toBeGreaterThan(P.bonus - 0.1);
    expect(avec / sans).toBeLessThan(P.bonus + 0.1);
  });
});

describe('Tour-phare : lanterne et blindage', () => {
  it('tant que la lanterne tient, la tour ne garde que la part « fuite » des coups', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 60, s.brain.y);
    const d = h.maxHp * 0.01;
    coup(h, d);
    tick(s); s.events.length = 0;
    const perdu = h.maxHp - h.hp;
    expect(perdu).toBeCloseTo(d * P.fuite, 3);
    // la lanterne a pris le reste, multiplié par « ferme » sous sa lentille
    const lan = Math.round(h.maxHp * P.lanterne) - (h.nac as number[])[0];
    expect(lan).toBeCloseTo(d * (1 - P.fuite) * P.ferme, 3);
  });
  it('surchauffée, la lanterne encaisse davantage ; le faisceau est éteint et la tour arrêtée', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 24, s.brain.y);
    // le cycle ne tourne qu'à moins de cycleDist tuiles du cerveau, et la surchauffe vient après `balayage` tics
    const ev: SimEvent[] = [];
    run(s, 1, ev);
    h.cd2 = 2;
    run(s, 4, ev);
    expect(ev.some((e) => e.type === 'phareExtinction')).toBe(true);
    expect(phareExposee(h)).toBe(true);
    expect(phareAllume(h)).toBe(false);
    const x0 = h.x;
    run(s, 3 * TPS);
    expect(h.x).toBe(x0); // arrêtée pendant la surchauffe
    expect(s.humans.get(h.id)?.cd3).toBe(1);
    const d = h.maxHp * 0.005;
    const avant = (h.nac as number[])[0];
    coup(h, d);
    tick(s); s.events.length = 0;
    expect(avant - (h.nac as number[])[0]).toBeCloseTo(d * (1 - P.fuite) * P.ouvert, 3);
    // la surchauffe passe, le faisceau se rallume
    const ev2: SimEvent[] = [];
    run(s, P.extinction + 5, ev2);
    expect(ev2.some((e) => e.type === 'phareRallume')).toBe(true);
    expect(phareAllume(h)).toBe(true);
  });
  it('lanterne brisée : plus de faisceau, plus de canon, et la tour encaisse tout', () => {
    const s = partie();
    organe(s, s.brain.x + 14, s.brain.y + 2);
    const h = phare(s, s.brain.x + 20, s.brain.y + 2);
    const ev: SimEvent[] = [];
    (h.nac as number[])[0] = 1;
    coup(h, h.maxHp * 0.01);
    run(s, 2, ev);
    expect(ev.some((e) => e.type === 'phareLanterne')).toBe(true);
    expect((h.nac as number[])[0]).toBe(0);
    expect(phareAllume(h)).toBe(false);
    const tirs0 = ev.filter((e) => e.type === 'phareTir').length;
    run(s, 10 * TPS, ev);
    expect(ev.filter((e) => e.type === 'phareTir').length).toBe(tirs0);
    // sans lanterne, un coup est encaissé en entier (au blindage près)
    const avant = h.hp;
    coup(h, 100);
    tick(s); s.events.length = 0;
    expect(avant - h.hp).toBeCloseTo(100, 3);
  });
  it('blindage : la tour ne perd jamais plus de « plafond » de sa vie par seconde, malgré un coup énorme', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 60, s.brain.y);
    (h.nac as number[])[0] = 0; // sans lanterne, tout va à la tour
    h.bq = 0;
    const avant = h.hp;
    for (let i = 0; i < 2 * TPS; i++) { coup(h, h.maxHp); tick(s); s.events.length = 0; if (h.hp <= 0) break; h.hp = Math.max(h.hp, 1); }
    // sur 2 s, au plus 2 secondes de flux (la réserve de départ comprise : banque)
    expect(avant - h.hp).toBeLessThanOrEqual(h.maxHp * P.plafond * (2 + P.banque) + 1);
  });
  it('elle ne cause pas de défaite à elle seule : le cerveau reste intact, même en dehors de tout combat', () => {
    const s = partie();
    for (let i = 0; i < 6; i++) organe(s, s.brain.x + 8 + i, s.brain.y + 2);
    const h = phare(s, s.brain.x + 22, s.brain.y + 4);
    const cerveau = s.brain.hp;
    for (let i = 0; i < 120 * TPS; i++) { tick(s); s.events.length = 0; h.hp = h.maxHp; h.hp0 = h.maxHp; h.ttl = 1e9; h.cdn = Math.max(h.cdn ?? 0, 100); }
    expect(s.brain.hp).toBe(cerveau);
    expect(s.gameOver).toBeFalsy();
  });
  it('si elle n’est pas abattue, elle repart d’elle-même après son temps de combat, sans butin', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 20, s.brain.y);
    h.cdn = 5;
    const ev: SimEvent[] = [];
    run(s, 120 * TPS, ev); // le départ est lent : cap droit jusqu’à sortir de la zone d’engagement
    expect(ev.some((e) => e.type === 'bossRepart' && e.boss === 'phare')).toBe(true);
    expect(s.humans.has(h.id)).toBe(false);
    expect(s.bossSlain ?? []).not.toContain('phare');
  });
  it('à sa chute, la récompense est versée et le haut fait enregistré', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 60, s.brain.y);
    const or0 = s.stock.or;
    (h.nac as number[])[0] = 0;
    h.hp = 0; h.hp0 = 0; // déjà abattue : rien à absorber
    const ev: SimEvent[] = [];
    run(s, 2, ev);
    expect(ev.some((e) => e.type === 'bossTombe' && e.boss === 'phare')).toBe(true);
    expect(s.bossSlain).toContain('phare');
    expect(s.stock.or).toBeGreaterThanOrEqual(or0 + (BOSS.reward.phare.or ?? 0));
  });
});

describe('Tour-phare : le Fanal', () => {
  /** Un fanal achevé et relié, posé à `dx` tuiles à l'est du cerveau. */
  function fanal(s: GameState, dx: number, dy = 0): Organ { return organe(s, s.brain.x + dx, s.brain.y + dy, 'fanal', 420); }
  it('la nuit, un fanal allumé capte le faisceau et arrête la tour près de lui', () => {
    const s = partie();
    s.bac = { heure: 'nuit' };
    const f = fanal(s, 40);
    const h = phare(s, s.brain.x + 62, s.brain.y);
    const ev: SimEvent[] = [];
    run(s, 40 * TPS, ev);
    expect(ev.some((e) => e.type === 'phareLeurre')).toBe(true);
    expect(h.goal).toBe(f.id);
    // arrêtée à `arret` tuiles du fanal, pas plus près
    const d = Math.hypot(f.x + 0.5 - h.x, f.y + 0.5 - h.y);
    expect(d).toBeLessThanOrEqual(P.arret + 0.5);
    expect(d).toBeGreaterThan(P.arret - 2);
    // le faisceau est sur le fanal
    expect(Math.hypot((h.sx as number) - (f.x + 0.5), (h.sy as number) - (f.y + 0.5))).toBeLessThan(1);
    expect(bossBarre(s)?.etat).toBe('faisceau capté par un fanal');
  });
  it('de jour, le fanal est inerte : la tour passe son chemin', () => {
    const s = partie();
    s.bac = { heure: 'jour' };
    fanal(s, 40);
    const h = phare(s, s.brain.x + 62, s.brain.y);
    const ev: SimEvent[] = [];
    run(s, 40 * TPS, ev);
    expect(ev.some((e) => e.type === 'phareLeurre')).toBe(false);
    expect(Math.hypot(h.x - s.brain.x, h.y - s.brain.y)).toBeLessThan(40);
  });
  it('capté, le faisceau ne fragilise plus les autres organes', () => {
    const s = partie();
    s.bac = { heure: 'nuit' };
    fanal(s, 40);
    const autre = organe(s, s.brain.x + 50, s.brain.y + 4);
    phare(s, s.brain.x + 58, s.brain.y);
    run(s, 25 * TPS);
    expect(autre.lit ?? 0).toBeLessThanOrEqual(s.tick); // la tache a pu l’effleurer en glissant vers le fanal, mais n’y revient plus
  });
});

describe('Tour-phare : sauvegarde et déterminisme', () => {
  it('sa lanterne, sa phase et sa tache de lumière traversent une sauvegarde, qui se relit à l’identique', () => {
    const s = partie();
    organe(s, s.brain.x + 14, s.brain.y + 2);
    const h = phare(s, s.brain.x + 24, s.brain.y + 3);
    coup(h, 500);
    run(s, 12 * TPS);
    const t = deserialize(serialize(s));
    const h2 = t.humans.get(h.id);
    const champs = (x: Human | undefined) => x && { cd2: x.cd2, cd3: x.cd3, cdn: x.cdn, cdp: x.cdp, al: x.al, st: x.st, goal: x.goal, sx: x.sx, sy: x.sy, bq: x.bq, hp0: x.hp0, nac: x.nac, x: x.x };
    expect(champs(h2)).toEqual(champs(h));
    const hum = (g: GameState): string => JSON.stringify([...g.humans.values()]);
    expect(hum(t)).toBe(hum(s));
  });
  it('une lanterne abîmée dans une sauvegarde est reconstituée', () => {
    const s = partie();
    const h = phare(s, s.brain.x + 60, s.brain.y);
    const brut = JSON.parse(serialize(s)) as { humans: { v: [number, { id: number; nac?: unknown; sx?: unknown }][] } };
    for (const [, x] of brut.humans.v) if (x.id === h.id) { x.nac = ['x']; x.sx = null; }
    const t = deserialize(JSON.stringify(brut));
    const h2 = t.humans.get(h.id) as Human;
    expect(h2.nac).toEqual([Math.round(h2.maxHp * P.lanterne)]);
    expect(Number.isFinite(h2.sx ?? NaN)).toBe(true);
  });
  it('deux parties de même graine donnent le même état', () => {
    const play = (): string => { const s = partie(9); s.bac = { heure: 'nuit' }; organe(s, s.brain.x + 12, s.brain.y + 3); organe(s, s.brain.x + 30, s.brain.y, 'fanal', 420); phare(s, s.brain.x + 44, s.brain.y + 3); run(s, 60 * TPS); return serialize(s); };
    expect(play()).toBe(play());
  });
});

describe('Tour-phare : interface', () => {
  it('textes français, sans tiret long, avec l’épreuve et le conseil', () => {
    const textes = [bossAnnonce('phare', 6), bossResume('phare'), bossConseil('phare'), bossArrivee('phare'), bossChute('phare', BOSS.reward.phare), HUMANS.phare.name, HUMANS.phare.desc ?? ''];
    for (const t of textes) { expect(t.length).toBeGreaterThan(5); expect(t).not.toMatch(TIRET); expect(t).not.toContain('case'); }
    expect(bossAnnonce('phare', 6)).toContain('Épreuve');
    expect(bossAnnonce('phare', 6)).toContain('Fanal');
    expect(bossConseil('phare')).toContain('lanterne');
    expect(bossConseil('phare')).toContain('tuiles');
  });
  it('préavis trois assauts avant, dès la planète 3 : il parle du Fanal, de la nuit et de la lanterne', () => {
    for (const n of [3, 4, 5]) expect(preavisBoss(3, 3, n)?.id, 'assaut ' + n).toBe('boss-preavis:phare:3');
    const t = preavisBoss(3, 3, 4)?.texte ?? '';
    expect(t).toContain('Tour-phare');
    expect(t).toContain('Fanal');
    expect(t).toContain('lanterne');
    expect(t).not.toMatch(TIRET);
    expect(preavisBoss(3, 2, 4)?.texte).toContain('stade 3');
    expect(preavisBoss(3, 3, 6)?.id).not.toBe('boss-preavis:phare:3');
    // le préavis déjà vu laisse la place à celui du Gyrodyne (assaut 8) à l'assaut 5
    expect(preavisBoss(3, 3, 5, true, (id) => id === 'boss-preavis:phare:3')?.id).toBe('boss-preavis:gyrodyne:3');
    expect(preavisBoss(3, 3, 7)?.id).toBe('boss-preavis:gyrodyne:3');
  });
  it('la barre de vie indique l’état du faisceau et la vie de la lanterne', () => {
    const s = partie();
    s.bac = { heure: 'jour' };
    const h = phare(s, s.brain.x + 60, s.brain.y);
    expect(bossBarre(s)?.etat).toBe('faisceau allumé');
    expect(bossBarre(s)?.nacelles).toEqual([1]);
    (h.nac as number[])[0] = Math.round(h.maxHp * P.lanterne) / 2;
    expect(bossBarre(s)?.nacelles[0]).toBeCloseTo(0.5, 2);
    h.cd3 = 1;
    expect(bossBarre(s)?.etat).toBe('lanterne exposée');
    (h.nac as number[])[0] = 0;
    expect(bossBarre(s)?.etat).toBe('lanterne brisée');
    h.cd3 = 3;
    expect(bossBarre(s)?.etat).toBe('repart');
  });
  it('le conseil de la nuit : pas de Fanal possible, pas de Fanal posé, ou prêt', () => {
    const s = partie();
    s.evo.stage = 2;
    expect(bossConseilNuit(s, 'phare')).toContain('stade 3');
    s.evo.stage = 3;
    s.bac = { heure: 'jour' };
    expect(bossConseilNuit(s, 'phare')).toContain('inerte');
    s.bac = { heure: 'nuit' };
    expect(bossConseilNuit(s, 'phare')).toContain('nuit');
    organe(s, s.brain.x + 10, s.brain.y, 'fanal', 420);
    expect(bossConseilNuit(s, 'phare')).toBeNull();
    expect(bossConseilNuit(s, 'rouleau')).toBeNull();
  });
  it('le prochain boss annoncé sur la planète 3 est la tour, puis le Gyrodyne', () => {
    const s = partie();
    s.waves.phase = 'calme'; s.waves.number = 1;
    expect(bossProchain(s)).toEqual({ boss: 'phare', assaut: 6 });
    expect(bossProchain(s, false, true)).toEqual({ boss: 'croiseur', assaut: 15 });
    s.waves.number = 7;
    expect(bossProchain(s)).toEqual({ boss: 'gyrodyne', assaut: 8 });
  });
});
