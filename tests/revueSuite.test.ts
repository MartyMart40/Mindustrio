// Revue, suite : un essai par point corrigé (marques au sol des boss de loin, répit de la planète 1, préavis du Rouleau, compteur d'humains de la barre du boss,
// texte du Portique, largage au-delà de la foule).
import { describe, expect, it } from 'vitest';

import { BOSS, DIFFICULTIES, HUMANS, WAVES } from '../src/content/content';
import { spawnHuman } from '../src/sim/combat';
import { createGame, tick } from '../src/sim/sim';
import { TPS } from '../src/sim/types';
import type { GameState, Human, SimEvent } from '../src/sim/types';
import { MARQUE_BOSS_MARGE, marquesBossDansVue } from '../src/render/marquesBoss';
import { humainsRestantsHorsBoss, preavisBoss } from '../src/ui/boss';
import { portiqueAttaqueTexte, repitFinTexte } from '../src/ui/codex';
import { ROULEAU_GUIDE } from '../src/ui/rouleauGuide';
import { secondesAvantAssaut } from '../src/ui/neurogel';

const TIRET = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');

function seul(s: GameState, type: 'regie' | 'gyrodyne' | 'phare' | 'portique' | 'excavatrice' | 'pompe', x: number, y: number): Human {
  s.waves.timer = 1e9;
  const h = spawnHuman(s, type, x, y);
  for (const o of [...s.humans.values()]) if (o.id !== h.id) s.humans.delete(o.id);
  h.ttl = 1e9;
  return h;
}

describe('marques au sol des boss : elles touchent la vue même quand le boss est hors champ', () => {
  it('Régie : le cercle de brouillage atteint une vue centrée sur le cerveau, le boss étant à la lisière', () => {
    const s = createGame(4, { planet: 5 });
    const R = BOSS.regie.rayon;
    const h = seul(s, 'regie', 100, 100);
    h.cd3 = 0; h.cd2 = 1e6;
    // vue de 20 x 20 dont le bord le plus proche est à (R - 2) du boss : le cercle y entre, pas le boss
    const x1 = 100 - (R - 2), y1 = 100;
    expect(marquesBossDansVue(h, x1 - 20, y1 - 10, x1, y1 + 10)).toBe(true);
    expect(h.x > x1 + 4).toBe(true);
    // trop loin : rien
    expect(marquesBossDansVue(h, 100 - R - MARQUE_BOSS_MARGE - 30, 0, 100 - R - MARQUE_BOSS_MARGE - 10, 20)).toBe(false);
    // parti : rien
    h.cd3 = 3;
    expect(marquesBossDansVue(h, 90, 90, 110, 110)).toBe(false);
  });
  it('Gyrodyne : la ligne de passe annoncée traverse la vue, pas avant l’alerte', () => {
    const s = createGame(4, { planet: 5 });
    const h = seul(s, 'gyrodyne', 0, 0);
    h.bx = 0; h.by = 50; h.ba = 0; // passe vers l'est, le long de y = 50, sur BOSS.gyrodyne.longueur tuiles
    h.cd3 = 0;
    expect(marquesBossDansVue(h, 8, 40, 20, 60)).toBe(false);
    h.cd3 = 1;
    expect(marquesBossDansVue(h, 8, 40, 20, 60)).toBe(true);
    expect(marquesBossDansVue(h, 8, 0, 20, 10)).toBe(false);
    expect(marquesBossDansVue(h, BOSS.gyrodyne.longueur + 30, 40, BOSS.gyrodyne.longueur + 40, 60)).toBe(false);
    h.cd3 = 4;
    expect(marquesBossDansVue(h, 8, 40, 20, 60)).toBe(false);
  });
  it('Phare : le faisceau (de la lanterne à sa tache) et l’anneau de la lanterne exposée', () => {
    const s = createGame(4, { planet: 5 });
    const h = seul(s, 'phare', 0, 0);
    h.cd3 = 0; h.sx = 60; h.sy = 0;
    expect(marquesBossDansVue(h, 25, -5, 35, 5)).toBe(true);
    expect(marquesBossDansVue(h, 25, 30, 35, 40)).toBe(false);
  });
  it('Excavatrice : équerres de la racine visée, cercle de creusage, anneau de la roue bourrée', () => {
    const s = createGame(4, { planet: 5 });
    const E = BOSS.excavatrice;
    const h = seul(s, 'excavatrice', 0, 0);
    // en route sans cible : rien
    h.cd3 = 0; h.goal = 0;
    expect(marquesBossDansVue(h, -5, -5, 5, 5)).toBe(false);
    // racine visée à 40 tuiles à l'est : les équerres touchent une vue qui l'entoure, le boss étant loin hors champ
    h.goal = 1; h.bx = 40.5; h.by = 0.5;
    expect(marquesBossDansVue(h, 34, -6, 46, 6)).toBe(true);
    expect(h.x < 34 - 4).toBe(true);
    expect(marquesBossDansVue(h, 34, 30, 46, 40)).toBe(false);
    expect(marquesBossDansVue(h, 60, -6, 72, 6)).toBe(false);
    // la cible reste visée mais le boss part : rien
    h.cd3 = 3;
    expect(marquesBossDansVue(h, 34, -6, 46, 6)).toBe(false);
    // elle creuse : le cercle hachuré de `rayon` tuiles atteint une vue dont le bord est dans le cercle
    h.cd3 = 1; h.goal = 1;
    expect(marquesBossDansVue(h, E.rayon - 2, -5, E.rayon + 8, 5)).toBe(true);
    expect(marquesBossDansVue(h, E.rayon + MARQUE_BOSS_MARGE + 2, -5, E.rayon + MARQUE_BOSS_MARGE + 12, 5)).toBe(false);
    // roue bourrée : l'anneau rouge et les triangles autour d'elle
    h.cd3 = 2;
    expect(marquesBossDansVue(h, 6, -5, 14, 5)).toBe(true);
    expect(marquesBossDansVue(h, 40, -5, 50, 5)).toBe(false);
  });
  it('Pompe plantée : le tuyau jusqu’au cerveau touche la vue, la pompe étant hors champ ; en route ou partie, rien', () => {
    const s = createGame(4, { planet: 5 });
    const h = seul(s, 'pompe', 14, 0);
    h.cd3 = 1;
    // vue de 10 x 10 centrée sur le cerveau (0, 0) : la pompe est à 14 tuiles, le tuyau y entre
    expect(marquesBossDansVue(h, -5, -5, 5, 5, 0, 0)).toBe(true);
    expect(marquesBossDansVue(h, -5, 40, 5, 50, 0, 0)).toBe(false);
    // sans la position du cerveau, pas de marque
    expect(marquesBossDansVue(h, -5, -5, 5, 5)).toBe(false);
    h.cd3 = 0;
    expect(marquesBossDansVue(h, -5, -5, 5, 5, 0, 0)).toBe(false);
    h.cd3 = 3;
    expect(marquesBossDansVue(h, -5, -5, 5, 5, 0, 0)).toBe(false);
  });
  it('un humain ordinaire n’a jamais de marque de boss', () => {
    const s = createGame(4, { planet: 5 });
    const h = seul(s, 'regie', 0, 0);
    h.type = 'soldat';
    expect(marquesBossDansVue(h, -50, -50, 50, 50)).toBe(false);
  });
});

describe('répit de la planète 1 : l’estimation suit WAVES.foule.fin1.calm', () => {
  it('dès l’assaut 8, chaque répit à venir est multiplié par fin1.calm sur la planète 1, pas ailleurs', () => {
    const F = WAVES.foule.fin1;
    const diff = (DIFFICULTIES.normal).calm;
    const repit = (WAVES.calm / TPS) * diff;
    const mesure = (planet: number, depuis: number, n: number): number => {
      const s = createGame(3, { planet });
      s.difficulty = 'normal';
      s.waves.phase = 'calme'; s.waves.number = depuis; s.waves.timer = 0;
      return secondesAvantAssaut(s, n);
    };
    const p1 = mesure(1, F.depuis, F.depuis + 4), p2 = mesure(2, F.depuis, F.depuis + 4);
    expect(p2 - p1).toBeCloseTo(4 * repit * (1 - F.calm), 3);
    // avant l'assaut `depuis`, rien ne change
    expect(mesure(1, 2, 6)).toBeCloseTo(mesure(2, 2, 6), 6);
    // à cheval : seuls les répits qui suivent l'assaut 8 et plus sont raccourcis (7 -> 8 plein, 8 -> 9 et 9 -> 10 raccourcis)
    expect(mesure(2, F.depuis - 1, F.depuis + 2) - mesure(1, F.depuis - 1, F.depuis + 2)).toBeCloseTo(2 * repit * (1 - F.calm), 3);
  });
  it('le Codex annonce le répit raccourci avec les mêmes nombres', () => {
    const F = WAVES.foule.fin1;
    const t = repitFinTexte();
    expect(t).toContain('assaut ' + F.depuis);
    expect(t).toContain(Math.round(WAVES.calm * F.calm / TPS) + ' s');
    expect(TIRET.test(t)).toBe(false);
  });
});

describe('préavis du Rouleau : les parois seulement une fois débloquées', () => {
  const R = BOSS.rouleau;
  it('stade 1 : des épines seulement ; stade 2 et plus : épines et parois', () => {
    const planete = 1, numero = R.assaut - 1;
    const avant = preavisBoss(planete, 1, numero);
    expect(avant).not.toBeNull();
    expect(avant!.texte).toContain(ROULEAU_GUIDE.epines + ' épines');
    expect(avant!.texte).not.toContain('paroi');
    const apres = preavisBoss(planete, 2, numero);
    expect(apres!.texte).toContain(ROULEAU_GUIDE.epines + ' épines et ' + ROULEAU_GUIDE.parois + ' parois');
    expect(TIRET.test(avant!.texte + apres!.texte)).toBe(false);
  });
});

describe('barre du boss : le compteur ne compte que les autres humains', () => {
  function assaut(): GameState {
    const s = createGame(4, { planet: 4 });
    s.waves.phase = 'assaut'; s.waves.queue = [];
    for (const o of [...s.humans.values()]) s.humans.delete(o.id);
    return s;
  }
  it('le boss seul : zéro (la barre n’affiche rien)', () => {
    const s = assaut();
    spawnHuman(s, 'rouleau', s.brain.x + 30, s.brain.y);
    expect(humainsRestantsHorsBoss(s)).toBe(0);
  });
  it('un humain en plus du boss : un seul ; deux en file et un vivant : trois', () => {
    const s = assaut();
    spawnHuman(s, 'rouleau', s.brain.x + 30, s.brain.y);
    spawnHuman(s, 'soldat', s.brain.x + 31, s.brain.y);
    expect(humainsRestantsHorsBoss(s)).toBe(1);
    s.waves.queue = ['soldat', 'soldat', 'rouleau'];
    expect(humainsRestantsHorsBoss(s)).toBe(3);
  });
  it('l’Excavatrice-pilleuse est un boss : elle n’entre pas dans le compte des humains restants', () => {
    const s = assaut();
    spawnHuman(s, 'excavatrice', s.brain.x + 30, s.brain.y);
    expect(humainsRestantsHorsBoss(s)).toBe(0);
    s.waves.queue = ['soldat', 'excavatrice'];
    expect(humainsRestantsHorsBoss(s)).toBe(1);
  });
  it('hors assaut : zéro', () => {
    const s = assaut();
    spawnHuman(s, 'soldat', s.brain.x + 31, s.brain.y);
    s.waves.phase = 'calme';
    expect(humainsRestantsHorsBoss(s)).toBe(0);
  });
});

describe('Codex du Portique : il ronge la paroi qui lui barre la route', () => {
  it('le texte nomme la paroi et son rythme, sans tiret long', () => {
    const t = portiqueAttaqueTexte();
    expect(t).toContain('paroi');
    expect(t).toContain(BOSS.portique.murs + ' dégâts par seconde');
    expect(t).not.toBe('aucune arme : il ne blesse ni le cerveau, ni les organes ; ses escouades');
    expect(TIRET.test(t)).toBe(false);
    expect(HUMANS.portique.role).toBe('portique');
  });
});

describe('Portique : aucun événement de largage quand rien n’est largué', () => {
  function largage(foule: boolean): SimEvent[] {
    const s = createGame(4, { planet: 4 });
    const h = seul(s, 'portique', s.brain.x + 24, s.brain.y + 0.5);
    h.cd3 = 0; h.cd2 = BOSS.portique.marque; // à l'annonce : les points sont posés
    tick(s); s.events.length = 0;
    expect((h.pts ?? []).length).toBeGreaterThan(0);
    if (foule) for (let i = 0; i < BOSS.portique.foule + 5; i++) spawnHuman(s, 'soldat', s.brain.x + 30, s.brain.y + 30).ttl = 1e9;
    h.cd2 = 2;
    const ev: SimEvent[] = [];
    for (let i = 0; i < 4; i++) { tick(s); for (const e of s.events) ev.push(e); s.events.length = 0; }
    expect(h.cd3).toBe(1);
    return ev;
  }
  it('sous la foule maximale : un événement par point (son et impact)', () => {
    expect(largage(false).filter((e) => e.type === 'portiqueLargue').length).toBeGreaterThan(0);
  });
  it('au-delà : ni portiqueLargue ni debarquement, mais le portique se vide quand même', () => {
    const ev = largage(true);
    expect(ev.filter((e) => e.type === 'portiqueLargue').length).toBe(0);
    expect(ev.filter((e) => e.type === 'debarquement').length).toBe(0);
  });
});
