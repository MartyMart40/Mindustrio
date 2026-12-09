/** Guide de combat des boss (hors Rouleau-forge) : une consigne par phase, forme courte de 45 caractères au plus, textes sans tiret ni verbe de pointage. */
import { describe, expect, it } from 'vitest';
import { BOSS } from '../../src/content/content';
import { spawnHuman } from '../../src/sim/combat';
import { placeOrgan } from '../../src/sim/organs';
import { createGame, tick } from '../../src/sim/sim';
import { startGrowth } from '../../src/sim/tentacles';
import { TPS, tkey } from '../../src/sim/types';
import type { GameState, HumanId, Organ } from '../../src/sim/types';
import { COURT_BOSS, COURT_MAX, conseilBoss, estConsigneCombat } from '../../src/ui/bossGuide';
import { ligneAssaut } from '../../src/ui/assautLigne';
import { num } from '../../src/ui/dom';

const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');
const POINTAGE = /\b(touche|touchez|toucher|clique|cliquez|cliquer|appuie)\b/i;
const OUTIL = { kind: 'tentacule' };

/** Assaut en cours, avec ou sans défense antiaérienne. */
function partie(dca: boolean): GameState {
  const s = createGame(4, { planet: 1 });
  s.evo.stage = 3;
  s.waves.number = 8; s.waves.phase = 'assaut';
  s.stock.biomasse = 3000; s.stock.fer = 400;
  if (dca) {
    for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) s.tapis.add(tkey(s.brain.x + x, s.brain.y + y));
    placeOrgan(s, 'aiguillon', s.brain.x + 6, s.brain.y);
    for (const o of s.organs.values()) { o.connected = true; o.building = 0; }
  }
  return s;
}
function boss(s: GameState, type: HumanId, set: Record<string, unknown> = {}): void {
  s.humans.clear();
  const h = spawnHuman(s, type, s.brain.x + 20, s.brain.y);
  Object.assign(h, set);
}
function texte(type: HumanId, set: Record<string, unknown>, dca = true): string {
  const s = partie(dca);
  boss(s, type, set);
  return conseilBoss(s)!.text;
}

/** Toutes les phases : [boss, id attendu, réglages du boss, défense antiaérienne]. */
const PHASES: [HumanId, string, Record<string, unknown>, boolean][] = [
  ['portique', 'boss-portique-charge', { cd3: 0 }, true],
  ['portique', 'boss-portique-largage', { cd3: 0, pts: [1, 2, 3, 4] }, true],
  ['portique', 'boss-portique-decharge', { cd3: 1 }, true],
  ['phare', 'boss-phare-faisceau', { cd3: 0 }, true],
  ['phare', 'boss-phare-fanal', { cd3: 0, goal: 1 }, true],
  ['phare', 'boss-phare-exposee', { cd3: 1 }, true],
  ['phare', 'boss-phare-brisee', { cd3: 0, nac: [0] }, true],
  ['regie', 'boss-regie-deployee', { cd3: 0 }, true],
  ['regie', 'boss-regie-repliee', { cd3: 1 }, true],
  ['regie', 'boss-regie-brisee', { cd3: 0, nac: [0] }, true],
  ['pompe', 'boss-pompe-route', { cd3: 0 }, true],
  ['pompe', 'boss-pompe-plantee', { cd3: 1 }, true],
  ['pompe', 'boss-pompe-pleine', { cd3: 2 }, true],
  ['excavatrice', 'boss-excavatrice-route', { cd3: 0 }, true],
  ['excavatrice', 'boss-excavatrice-creuse', { cd3: 1 }, true],
  ['excavatrice', 'boss-excavatrice-bourree', { cd3: 2 }, true],
  ['gyrodyne', 'boss-gyrodyne-sansdca', { cd3: 0 }, false],
  ['gyrodyne', 'boss-gyrodyne-vol', { cd3: 0 }, true],
  ['gyrodyne', 'boss-gyrodyne-passe', { cd3: 1 }, true],
  ['gyrodyne', 'boss-gyrodyne-plane', { cd3: 3 }, true],
  ['moissonneuse', 'boss-moissonneuse-tranche', { cd3: 0 }, true],
  ['moissonneuse', 'boss-moissonneuse-surchauffe', { cd3: 2 }, true],
  ['mecha', 'boss-mecha-canon', {}, true],
  ['croiseur', 'boss-croiseur-sansdca', {}, false],
  ['croiseur', 'boss-croiseur-vol', {}, true],
  ['zeppelin', 'boss-zeppelin-sansdca', {}, false],
  ['zeppelin', 'boss-zeppelin-nacelles', {}, true],
  ['zeppelin', 'boss-zeppelin-enveloppe', { nac: [0, 0] }, true],
];

describe('conseilBoss', () => {
  it('se tait sans boss, pour le Rouleau-forge (autre guide) et pendant le départ', () => {
    expect(conseilBoss(partie(true))).toBeNull();
    const s = partie(true);
    boss(s, 'rouleau', { cd3: 0 });
    expect(conseilBoss(s)).toBeNull();
    for (const t of ['portique', 'phare', 'regie', 'pompe', 'moissonneuse', 'excavatrice'] as HumanId[]) { boss(s, t, { cd3: 3 }); expect(conseilBoss(s), t).toBeNull(); }
    boss(s, 'gyrodyne', { cd3: 5 });
    expect(conseilBoss(s)).toBeNull();
  });
  it('donne la bonne consigne à chaque phase de chaque boss, sans tiret ni pointage', () => {
    for (const [type, id, set, dca] of PHASES) {
      const s = partie(dca);
      boss(s, type, set);
      const a = conseilBoss(s);
      expect(a?.id, type + ' ' + id).toBe(id);
      expect(estConsigneCombat(id)).toBe(true);
      const tout = a!.text + ' ' + a!.step(OUTIL, true) + ' ' + a!.step(OUTIL, false);
      expect(tout, id).not.toMatch(TIRET);
      expect(tout, id).not.toMatch(POINTAGE);
      expect(tout, id).not.toContain("'");
    }
  });
  it('chaque phase a une forme courte de 45 caractères au plus, sans orpheline dans la table', () => {
    const vus = new Set([...PHASES.map((p) => p[1]), 'boss-moissonneuse-seule']);
    for (const id of Object.keys(COURT_BOSS)) {
      expect(vus.has(id), id + ' sans test').toBe(true);
      expect(COURT_BOSS[id].length, id + ' : ' + COURT_BOSS[id]).toBeLessThanOrEqual(COURT_MAX);
      expect(COURT_BOSS[id]).not.toMatch(TIRET);
      expect(COURT_BOSS[id]).not.toMatch(POINTAGE);
      expect(COURT_BOSS[id]).not.toContain("'");
    }
    for (const id of vus) expect(COURT_BOSS[id], id).toBeTruthy();
    expect(COURT_MAX).toBe(45);
  });
  it('les consignes du brief', () => {
    expect(texte('portique', { cd3: 0 })).toContain('prépare tes défenses sur tous les côtés');
    expect(texte('portique', { cd3: 0 })).toContain('Blindé');
    expect(texte('portique', { cd3: 0, pts: [1, 2] })).toBe('Largage imminent : renforce sous les anneaux');
    expect(texte('portique', { cd3: 1 })).toContain('Portique vide : frappe maintenant');
    expect(texte('phare', { cd3: 0 })).toBe('Faisceau : protège les organes éclairés');
    expect(texte('phare', { cd3: 1 })).toContain('Lanterne exposée : frappe maintenant');
    expect(texte('pompe', { cd3: 1 })).toBe('Pompe plantée : abats-la pour tout récupérer');
    expect(texte('regie', { cd3: 0 })).toContain('Antenne déployée');
    expect(texte('regie', { cd3: 1 })).toContain('Antenne repliée');
  });
  it('les chiffres viennent de content.ts', () => {
    expect(texte('portique', { cd3: 0 })).toContain(Math.round(BOSS.portique.blinde * 100) + ' %');
    expect(texte('portique', { cd3: 1 })).toContain(Math.round(BOSS.portique.ouvert * 100) + ' %');
    expect(texte('phare', { cd3: 1 })).toContain(Math.round(BOSS.phare.ouvert * 100) + ' %');
    expect(texte('regie', { cd3: 1 })).toContain(Math.round(BOSS.regie.ouvert * 100) + ' %');
    expect(texte('moissonneuse', { cd3: 2 })).toContain(Math.round(BOSS.moissonneuse.ouvert * 100) + ' %');
    expect(texte('excavatrice', { cd3: 1 })).toContain(Math.round(BOSS.excavatrice.blinde * 100) + ' %');
    const creuse = partie(true);
    boss(creuse, 'excavatrice', { cd3: 1 });
    expect(conseilBoss(creuse)!.step(OUTIL, false)).toContain(num(BOSS.excavatrice.rayon) + ' tuiles');
    expect(conseilBoss(creuse)!.step(OUTIL, false)).toContain(Math.round(BOSS.excavatrice.creuse / TPS) + ' s');
    expect(texte('excavatrice', { cd3: 2 })).toContain(Math.round(BOSS.excavatrice.ouvert * 100) + ' %');
    const route = partie(true);
    boss(route, 'excavatrice', { cd3: 0 });
    expect(conseilBoss(route)!.step(OUTIL, false)).toContain(BOSS.excavatrice.proche + ' et ' + BOSS.excavatrice.portee + ' tuiles');
    expect(texte('mecha', {})).toContain(BOSS.mecha.cannonRange + ' tuiles');
    const s = partie(true);
    boss(s, 'gyrodyne', { cd3: 3 });
    expect(conseilBoss(s)!.step(OUTIL, false)).toContain(Math.round(BOSS.gyrodyne.stationne / TPS) + ' s');
  });
  it('la Moissonneuse dit de doubler la branche sans second chemin, avec ses coordonnées', () => {
    const s = createGame(4, { planet: 1 });
    s.waves.timer = 1e9; s.stock.biomasse = 5000;
    const bx = s.brain.x + 1, by = s.brain.y;
    for (const [a, b] of [[{ x: bx, y: by }, { x: bx + 14, y: by }], [{ x: bx + 14, y: by }, { x: bx + 14, y: by - 8 }]]) {
      expect(startGrowth(s, a, b).ok).toBe(true);
      for (let i = 0; i < 4000 && s.growth.length > 0; i++) tick(s);
    }
    for (const [x, y] of [[bx + 15, by - 8], [bx + 13, by - 8], [bx + 14, by - 4]]) {
      const o: Organ = { id: s.nextId++, type: 'epine', x, y, hp: 120, maxHp: 120, connected: true, cooldown: 0, building: 0 };
      s.organs.set(o.id, o); s.organAt.set(tkey(x, y), o.id);
    }
    s.waves.phase = 'assaut';
    boss(s, 'moissonneuse', { cd3: 0 });
    const a = conseilBoss(s);
    expect(a?.id).toBe('boss-moissonneuse-seule');
    expect(a?.step(OUTIL, false)).toMatch(/organes sans second chemin/);
    expect(a?.text).toContain('second tentacule');
    expect(a!.text + a!.step(OUTIL, false)).not.toMatch(TIRET);
  });
  it('la ligne d’assaut reprend la forme courte', () => {
    for (const [type, id, set, dca] of PHASES) {
      const s = partie(dca);
      boss(s, type, set);
      const l = ligneAssaut(s, conseilBoss(s), null);
      expect(l?.genre).toBe('boss');
      expect(l?.texte, id).toBe(COURT_BOSS[id]);
    }
  });
  it('le plus costaud des boss vivants décide', () => {
    const s = partie(true);
    boss(s, 'croiseur');
    const z = spawnHuman(s, 'zeppelin', s.brain.x + 30, s.brain.y);
    z.maxHp = 1e9; z.hp = 1e9;
    expect(conseilBoss(s)?.id).toMatch(/^boss-zeppelin/);
  });
});
