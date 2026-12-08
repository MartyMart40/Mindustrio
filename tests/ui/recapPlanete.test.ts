// Récapitulatif de planète : journal borné, frise, résumé en texte, record, et cadrage portrait de la carte galactique.
import { describe, expect, it } from 'vitest';
import {
  MAX_EVENEMENTS, MAX_RELEVES, PAS_INITIAL, RECAP_KEY, Suivi, assainir, bandePhoto, comparerRecord, construireRecap, courbe, court, ecrirePhoto,
  chiffresExtras, choisirMention, evenementDe, frise, graduationsTemps, idJournal, journalVide, lireJournal, lirePhoto, noter, plafond, relever, releveProche, resumeTexte, tempsCourt, tronquer,
} from '../../src/ui/recapPlanete';
import type { Evt, Releve } from '../../src/ui/recapPlanete';
import { cadrageInitial, estPortrait, limitesZoom, positionPlanete, rayonCarte, rayonPlanete, zoomEntier } from '../../src/ui/galaxie';

function faux(): { getItem(k: string): string | null; setItem(k: string, v: string): void; m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
}
const rel = (t: number, o: Partial<Releve> = {}): Releve => ({ sorte: 'principale', graine: 7, planete: 1, t, biomasse: t * 3, tues: Math.floor(t / 20), ...o });
const nom = (g: string, id: string): string => g + ':' + id;

describe('relevés : un toutes les 10 s de jeu, bornés en mémoire', () => {
  it('ne relève qu\'une fois par pas', () => {
    const j = journalVide('7:1');
    expect(relever(j, 0, 0, 0)).toBe(true);
    expect(relever(j, 4, 10, 0)).toBe(false);
    expect(relever(j, 9.9, 10, 0)).toBe(false);
    expect(relever(j, 10, 30, 1)).toBe(true);
    expect(j.pts).toEqual([0, 0, 0, 10, 30, 1]);
    expect(j.pas).toBe(PAS_INITIAL);
  });

  it('reste borné sur une très longue partie : un relevé sur deux, pas doublé, bouts gardés', () => {
    const j = journalVide('7:1');
    const fin = 20 * 3600; // vingt heures de jeu
    for (let t = 0; t <= fin; t += 5) relever(j, t, t * 2, t / 10);
    expect(j.pts.length / 3).toBeLessThanOrEqual(MAX_RELEVES + 1);
    expect(j.pts.length / 3).toBeGreaterThan(MAX_RELEVES / 2 - 2);
    expect(j.pas).toBeGreaterThan(PAS_INITIAL);
    expect(Math.log2(j.pas / PAS_INITIAL) % 1).toBe(0);
    expect(j.pts[0]).toBe(0);
    expect(fin - j.pts[j.pts.length - 3]).toBeLessThan(j.pas);
    for (let i = 3; i < j.pts.length; i += 3) expect(j.pts[i]).toBeGreaterThan(j.pts[i - 3]);
    expect(JSON.stringify(j).length).toBeLessThan(8000);
  });

  it('le relevé forcé (conquête, récapitulatif) passe toujours, sans doublon au même instant', () => {
    const j = journalVide('7:1');
    relever(j, 0, 0, 0);
    expect(relever(j, 3, 50, 2, true)).toBe(true);
    expect(relever(j, 3, 60, 3, true)).toBe(true);
    expect(j.pts).toEqual([0, 0, 0, 3, 60, 3]);
  });

  it('une partie rechargée plus tôt coupe la suite du journal', () => {
    const j = journalVide('7:1');
    for (let t = 0; t <= 100; t += 10) relever(j, t, t, 0);
    noter(j, { t: 30, k: 'assaut', n: 1 });
    noter(j, { t: 90, k: 'assaut', n: 2 });
    relever(j, 50, 999, 0);
    expect(j.pts[j.pts.length - 3]).toBe(50);
    expect(j.pts[j.pts.length - 2]).toBe(50); // le relevé existant de la seconde 50 reste
    expect(j.evts.map((e) => e.n)).toEqual([1]);
    tronquer(j, 5);
    expect(j.pts).toEqual([0, 0, 0]);
    expect(j.evts).toEqual([]);
  });

  it('refuse les instants invalides', () => {
    const j = journalVide('7:1');
    expect(relever(j, NaN, 1, 1)).toBe(false);
    expect(relever(j, -1, 1, 1)).toBe(false);
    expect(j.pts).toEqual([]);
  });
});

describe('événements marquants', () => {
  it('traduit les événements de la simulation, ignore le reste', () => {
    expect(evenementDe({ type: 'stade', stage: 3 } as { type: string }, 12, nom)).toEqual({ t: 12, k: 'stade', n: 3, nom: 'stade:3' });
    expect(evenementDe({ type: 'assautDebut', number: 4 } as { type: string }, 50, nom)).toEqual({ t: 50, k: 'assaut', n: 4 });
    expect(evenementDe({ type: 'bossArrive', boss: 'mecha' } as { type: string }, 60, nom)).toEqual({ t: 60, k: 'boss', nom: 'boss:mecha' });
    expect(evenementDe({ type: 'bossTombe', boss: 'mecha' } as { type: string }, 80, nom)).toEqual({ t: 80, k: 'boss', nom: 'boss:mecha', chute: true });
    expect(evenementDe({ type: 'megaEclot', creature: 'serpent' } as { type: string }, 90, nom)?.k).toBe('eclosion');
    expect(evenementDe({ type: 'meteoresDebut' }, 90, nom)?.k).toBe('meteores');
    expect(evenementDe({ type: 'bombeLave' }, 90, nom)?.k).toBe('eruption');
    expect(evenementDe({ type: 'meteo', kind: 'eruption', phase: 'debut' } as { type: string }, 90, nom)?.k).toBe('eruption');
    expect(evenementDe({ type: 'meteo', kind: 'orage', phase: 'debut' } as { type: string }, 90, nom)).toBeNull();
    expect(evenementDe({ type: 'bastionDetruit' }, 90, nom)?.k).toBe('bastion');
    expect(evenementDe({ type: 'coupe' }, 90, nom)).toBeNull();
  });

  it('les bombes de lave d\'une même éruption ne font qu\'une marque', () => {
    const j = journalVide('7:1');
    expect(noter(j, { t: 100, k: 'eruption' })).toBe(true);
    expect(noter(j, { t: 110, k: 'eruption' })).toBe(false);
    expect(noter(j, { t: 150, k: 'eruption' })).toBe(false);
    expect(noter(j, { t: 400, k: 'eruption' })).toBe(true);
    expect(j.evts.length).toBe(2);
  });

  it('pas de doublon exact, mais deux assauts distincts restent', () => {
    const j = journalVide('7:1');
    expect(noter(j, { t: 10, k: 'assaut', n: 1 })).toBe(true);
    expect(noter(j, { t: 10, k: 'assaut', n: 1 })).toBe(false);
    expect(noter(j, { t: 11, k: 'assaut', n: 2 })).toBe(true);
  });

  it('borné : les assauts cèdent la place, jamais les stades, boss ni éclosions', () => {
    const j = journalVide('7:1');
    noter(j, { t: 1, k: 'stade', n: 2, nom: 'Racine' });
    noter(j, { t: 2, k: 'boss', nom: 'Mécha-goliath', chute: true });
    noter(j, { t: 3, k: 'eclosion', nom: 'Titan' });
    for (let i = 1; i <= 600; i++) noter(j, { t: 10 + i * 100, k: 'assaut', n: i });
    expect(j.evts.length).toBe(MAX_EVENEMENTS);
    expect(j.evts.filter((e) => e.k !== 'assaut').length).toBe(3);
    expect(j.evts[j.evts.length - 1].n).toBe(600);
  });
});

describe('mémoire : à part de la sauvegarde, effacée au changement de planète', () => {
  it('le suivi écrit dans localStorage, relit au rechargement, repart de zéro sur une autre planète', () => {
    const st = faux();
    const s = new Suivi(st);
    for (let t = 0; t <= 60; t += 1) s.suivre(rel(t));
    s.evenement(rel(60), { t: 30, k: 'assaut', n: 1 });
    s.organesPerdus(rel(60), 2);
    s.hautsFaits(rel(60), ['Tenir bon', 'Tenir bon']);
    s.conquete(rel(61), { tics: 610, assauts: 1, avant: null });
    const lu = lireJournal('principale', st)!;
    expect(lu.id).toBe(idJournal(7, 1));
    expect(lu.pts.length / 3).toBe(8);
    expect(lu.organes).toBe(2);
    expect(lu.faits).toEqual(['Tenir bon']);
    expect(lu.conquete).toEqual({ tics: 610, assauts: 1, avant: null });

    // rechargement de la page : même planète, le journal continue
    const s2 = new Suivi(st);
    s2.suivre(rel(80));
    expect(s2.journal(rel(80)).pts.length / 3).toBe(9);
    expect(s2.journal(rel(80)).evts.length).toBe(1);

    // essaimage : journal et photo effacés, la planète 2 repart de zéro
    ecrirePhoto({ id: '7:1', url: 'data:image/jpeg;base64,AAAA' }, st);
    expect(lirePhoto('7:1', st)).toContain('data:image/jpeg');
    s2.effacer('principale');
    expect(lireJournal('principale', st)).toBeNull();
    expect(lirePhoto('7:1', st)).toBeNull();
    const j2 = s2.journal(rel(0, { planete: 2 }));
    expect(j2.id).toBe('7:2');
    expect(j2.pts).toEqual([]);
    expect(j2.organes).toBe(0);
  });

  it('une autre partie (autre graine) ne reprend pas le journal ; défi et bac ont le leur', () => {
    const st = faux();
    const s = new Suivi(st);
    s.suivre(rel(0)); s.suivre(rel(10));
    s.suivre(rel(0, { sorte: 'defi', graine: 99 }));
    expect(lireJournal('defi', st)!.id).toBe('99:1');
    expect(lireJournal('principale', st)!.pts.length).toBe(6);
    const s2 = new Suivi(st);
    expect(s2.journal(rel(0, { graine: 8 })).pts).toEqual([]);
    expect(lireJournal('principale', st)!.id).toBe('8:1');
    expect(lireJournal('defi', st)!.id).toBe('99:1');
  });

  it('une mémoire abîmée ou piégée est écartée ou rabotée', () => {
    const st = faux();
    st.setItem(RECAP_KEY, '{{{');
    expect(lireJournal('principale', st)).toBeNull();
    expect(assainir(null)).toBeNull();
    expect(assainir({ id: '' })).toBeNull();
    const gros = { id: '1:1', pas: 1, pts: Array.from({ length: 9000 }, (_, i) => i), evts: Array.from({ length: 900 }, (_, i) => ({ t: i, k: 'assaut', n: i })).concat([{ t: 1, k: 'nimporte', n: 1 }]), organes: -4, faits: [1, 'ok'] };
    const j = assainir(gros)!;
    expect(j.pas).toBe(PAS_INITIAL);
    expect(j.pts.length).toBeLessThanOrEqual(3 * MAX_RELEVES + 3);
    expect(j.evts.length).toBeLessThanOrEqual(MAX_EVENEMENTS);
    expect(j.evts.every((e) => e.k === 'assaut')).toBe(true);
    expect(j.organes).toBe(0);
    expect(j.faits).toEqual(['ok']);
    expect(lirePhoto('1:1', st)).toBeNull();
  });

  it('sans stockage, rien ne casse', () => {
    const s = new Suivi(null);
    s.suivre(rel(0)); s.conquete(rel(5), { tics: 50, assauts: 0 }); s.effacer('principale');
    expect(s.journal(rel(6)).pts).toEqual([]);
  });
});

describe('frise', () => {
  const evts: Evt[] = [
    { t: 60, k: 'stade', n: 2, nom: 'Racine' },
    { t: 100, k: 'assaut', n: 1 }, { t: 110, k: 'assaut', n: 2 }, { t: 120, k: 'assaut', n: 3 }, { t: 900, k: 'assaut', n: 4 },
    { t: 500, k: 'boss', nom: 'Mécha-goliath' }, { t: 800, k: 'boss', nom: 'Mécha-goliath', chute: true },
    { t: 700, k: 'eclosion', nom: 'Titan' },
  ];

  it('une ligne par genre présent, dans un ordre fixe', () => {
    const l = frise(evts, 1000, 500);
    expect(l.map((x) => x.k)).toEqual(['stade', 'assaut', 'boss', 'eclosion']);
    expect(l.map((x) => x.titre)).toEqual(['Stades', 'Assauts', 'Boss', 'Éclosions']);
    expect(frise([], 1000, 500)).toEqual([]);
  });

  it('place les marques sur l\'axe du temps et regroupe les voisines', () => {
    const a = frise(evts, 1000, 500).find((x) => x.k === 'assaut')!;
    expect(a.total).toBe(4);
    expect(a.marques.length).toBe(2);
    expect(a.marques[0].n).toBe(3);
    expect(a.marques[0].x).toBeCloseTo(55, 0);
    expect(a.marques[0].texte).toBe('1 min 40 à 2 min 00 : assauts 1 à 3');
    expect(a.marques[1]).toMatchObject({ n: 1, x: 450, texte: '15 min 00 : Assaut 4' });
    // plus de place : chaque assaut a sa marque
    expect(frise(evts, 1000, 5000).find((x) => x.k === 'assaut')!.marques.length).toBe(4);
  });

  it('boss : marque creuse à l\'arrivée, pleine à la chute', () => {
    const b = frise(evts, 1000, 500).find((x) => x.k === 'boss')!;
    expect(b.marques.map((m) => m.plein)).toEqual([false, true]);
    expect(b.marques[1].texte).toBe('13 min 20 : Mécha-goliath abattu');
  });

  it('aucune marque hors de l\'axe, même si la durée est trop courte', () => {
    for (const l of frise(evts, 300, 200)) for (const m of l.marques) { expect(m.x).toBeGreaterThanOrEqual(0); expect(m.x).toBeLessThanOrEqual(200); }
  });

  it('les marques d\'une ligne ne se chevauchent pas', () => {
    const lots: Evt[] = [];
    for (let i = 1; i <= 80; i++) lots.push({ t: i * 37, k: 'assaut', n: i });
    const m = frise(lots, 3000, 300, 14)[0].marques;
    expect(m.reduce((s, x) => s + x.n, 0)).toBe(80);
    for (let i = 1; i < m.length; i++) expect(m[i].x - m[i - 1].x).toBeGreaterThan(6);
  });
});

describe('courbes', () => {
  it('graduation ronde et étiquettes courtes', () => {
    expect(plafond(0)).toBe(1);
    expect(plafond(37)).toBe(50);
    expect(plafond(1200)).toBe(2000);
    expect(plafond(5000)).toBe(5000);
    expect(court(340)).toBe('340');
    expect(court(1500)).toBe('1,5 k');
    expect(court(20000)).toBe('20 k');
    expect(tempsCourt(600)).toBe('10 min');
    expect(tempsCourt(5400)).toBe('1 h 30');
  });

  it('les points tiennent dans le cadre, l\'ordonnée monte avec la valeur', () => {
    const pts = [0, 0, 0, 100, 400, 2, 200, 900, 7];
    const c = courbe(pts, 1, 200, 300, 100);
    expect(c.max).toBe(1000);
    expect(c.fin).toBe(900);
    expect(c.xy).toEqual([0, 100, 150, 60, 300, 10]);
    const k = courbe(pts, 2, 200, 300, 100);
    expect(k.max).toBe(10);
    expect(k.xy[5]).toBe(30);
    expect(courbe([], 1, 100, 300, 100)).toEqual({ xy: [], max: 1, fin: 0 });
  });

  it('graduations de temps : peu nombreuses, rondes, dans la durée', () => {
    const g = graduationsTemps(47 * 60, 5);
    expect(g.length).toBeGreaterThan(1);
    expect(g.length).toBeLessThanOrEqual(5);
    for (const t of g) { expect(t % 60).toBe(0); expect(t).toBeLessThan(47 * 60); }
    expect(graduationsTemps(30 * 3600, 5).length).toBeLessThanOrEqual(5);
  });

  it('relevé le plus proche d\'un instant', () => {
    const pts = [0, 0, 0, 100, 400, 2, 200, 900, 7];
    expect(releveProche(pts, 140)).toBe(3);
    expect(releveProche(pts, 1e9)).toBe(6);
    expect(releveProche([], 5)).toBe(-1);
  });
});

describe('record personnel', () => {
  const tps = 10;
  it('première conquête', () => {
    const c = comparerRecord(6000, null, { tics: 6000, assauts: 3, fois: 1 }, tps);
    expect(c.nouveau).toBe(true);
    expect(c.titre).toBe('Premier record');
    expect(c.detail).toContain('10 min 00 s');
  });
  it('record battu, égalé, manqué', () => {
    const avant = { tics: 9000, assauts: 5, fois: 2 };
    const mieux = comparerRecord(6000, avant, { tics: 6000, assauts: 3, fois: 3 }, tps);
    expect(mieux.nouveau).toBe(true);
    expect(mieux.detail).toContain('5 min 00 s de mieux');
    expect(mieux.detail).toContain('15 min 00 s');
    expect(comparerRecord(9000, avant, avant, tps).titre).toBe('Record égalé');
    const moins = comparerRecord(12000, avant, avant, tps);
    expect(moins.nouveau).toBe(false);
    expect(moins.titre).toBe('Record personnel : 15 min 00 s');
    expect(moins.detail).toContain('5 min 00 s de plus');
  });
  it('conquête d\'avant le journal : on se rabat sur le registre ; sans registre, on le dit', () => {
    expect(comparerRecord(6000, undefined, { tics: 6000, assauts: 3, fois: 1 }, tps).nouveau).toBe(true);
    expect(comparerRecord(8000, undefined, { tics: 6000, assauts: 3, fois: 2 }, tps).titre).toBe('Record personnel : 10 min 00 s');
    expect(comparerRecord(8000, undefined, undefined, tps).titre).toBe('Pas de record');
  });
});

describe('récapitulatif et résumé en texte', () => {
  const journal = journalVide('7:3');
  journal.organes = 4;
  journal.faits = ['Goliath à terre', 'Brèche'];
  journal.conquete = { tics: 25920, assauts: 12, avant: { tics: 30000, assauts: 14, fois: 1 } };
  noter(journal, { t: 100, k: 'eclosion', nom: 'Titan' });
  noter(journal, { t: 200, k: 'boss', nom: 'Mécha-goliath' });
  noter(journal, { t: 300, k: 'boss', nom: 'Mécha-goliath', chute: true });
  const r = construireRecap({ planete: 3, biome: 'Marais', tics: 27000, tps: 10, assauts: 13, tues: 1234, bastions: 3, bastionsTotal: 3, biomasse: 45678, journal, record: { tics: 25920, assauts: 12, fois: 2 } });

  it('les chiffres demandés, dans l\'ordre', () => {
    expect(r.titre).toBe('Planète 3 conquise');
    expect(r.chiffres.map((c) => c.k)).toEqual(['Durée', 'Assauts repoussés', 'Humains tués', 'Bastions conquis', 'Biomasse absorbée', 'Organes perdus', 'Mégas écloses', 'Boss abattus']);
    expect(r.chiffres.map((c) => c.v)).toEqual(['43 min 12 s', '13', '1 234', '3 / 3', '45 678', '4', '1', '1']);
    expect(r.duree).toBe(2592);
    expect(r.dureeTotale).toBe(2700);
    expect(r.record.nouveau).toBe(true);
  });

  it('le résumé tient en quelques lignes de texte brut, sans tiret long', () => {
    const t = resumeTexte(r);
    const l = t.split('\n');
    expect(l[0]).toBe('Voracine : planète 3 conquise (Marais)');
    expect(l).toContain('Durée : 43 min 12 s');
    expect(l).toContain('Humains tués : 1 234');
    expect(l).toContain('Hauts faits : Goliath à terre, Brèche');
    expect(l[l.length - 2]).toContain('Nouveau record');
    expect(l.length).toBe(12);
    expect(l[l.length - 1]).toContain('Mention : ');
    expect(/[–—]/.test(t)).toBe(false);
  });

  it('sans conquête notée (ancienne sauvegarde) : la durée est le temps de jeu, pas de ligne de hauts faits vide', () => {
    const r2 = construireRecap({ planete: 1, biome: '', tics: 6000, tps: 10, assauts: 2, tues: 0, bastions: 3, bastionsTotal: 3, biomasse: 10, journal: journalVide('1:1') });
    expect(r2.chiffres[0].v).toBe('10 min 00 s');
    expect(r2.record.titre).toBe('Pas de record');
    expect(resumeTexte(r2)).not.toContain('Hauts faits');
    expect(resumeTexte(r2).split('\n')[0]).toBe('Voracine : planète 1 conquise');
  });
});

describe('vignette de la photo', () => {
  it('garde une bande centrale au format paysage', () => {
    expect(bandePhoto(412, 860)).toEqual({ x: 0, y: 301, w: 412, h: 258 });
    expect(bandePhoto(1280, 800)).toEqual({ x: 0, y: 0, w: 1280, h: 800 });
    expect(bandePhoto(2000, 800)).toEqual({ x: 360, y: 0, w: 1280, h: 800 });
  });
});

describe('carte galactique : cadrage initial en portrait', () => {
  const nb = 33;
  it('en paysage, toute la galaxie comme avant', () => {
    expect(estPortrait(1280, 800)).toBe(false);
    expect(cadrageInitial(1280, 800, nb, 5)).toEqual({ x: 0, y: 0, z: zoomEntier(1280, 800, nb) });
  });

  it('en portrait (412 x 860), le zoom remplit la hauteur : les planètes sont nettement plus grandes', () => {
    expect(estPortrait(412, 860)).toBe(true);
    const z0 = zoomEntier(412, 860, nb);
    const v = cadrageInitial(412, 860, nb, 1);
    expect(v.z / z0).toBeGreaterThan(1.7);
    expect(v.z).toBeLessThanOrEqual(limitesZoom(412, 860, nb).max);
    // la carte tient encore en hauteur, entre le titre et la légende
    expect(rayonCarte(nb) * 0.94 * 2 * v.z).toBeLessThanOrEqual(860 - 120 + 0.5);
    // toutes les planètes font au moins 18 px de diamètre
    for (let n = 1; n <= nb; n++) expect(rayonPlanete(n) * 2 * v.z).toBeGreaterThan(18);
  });

  it('la colonie est à l\'écran, sans montrer de vide au-delà du bord de la carte', () => {
    const w = 412, h = 860, r = rayonCarte(nb);
    for (const n of [1, 2, 7, 14, 21, 28, 33]) {
      const v = cadrageInitial(w, h, nb, n);
      const p = positionPlanete(n);
      const sx = w / 2 + (p.x - v.x) * v.z, sy = h / 2 + (p.y - v.y) * v.z;
      expect(sx).toBeGreaterThan(20); expect(sx).toBeLessThan(w - 20);
      expect(sy).toBeGreaterThan(50); expect(sy).toBeLessThan(h - 50);
      expect(Math.abs(v.x) + (w - 16) / 2 / v.z).toBeLessThanOrEqual(r + 1e-6);
      expect(v.y).toBe(0);
    }
  });

  it('la route proche de la colonie se lit : la planète suivante est à l\'écran et bien séparée', () => {
    const w = 412, h = 860;
    for (const n of [1, 5, 12, 20]) {
      const v = cadrageInitial(w, h, nb, n);
      const a = positionPlanete(n), b = positionPlanete(n + 1);
      expect(Math.hypot(b.x - a.x, b.y - a.y) * v.z).toBeGreaterThan(55);
      const sx = w / 2 + (b.x - v.x) * v.z;
      expect(sx).toBeGreaterThan(0); expect(sx).toBeLessThan(w);
    }
  });
});

describe('nouveautés : frise, chiffres et mention', () => {
  const nom = (g: string, id: string): string => g + ':' + id;
  it('éclipse et fusées entrent dans la frise, la nuit des noctules est notée une fois', () => {
    expect(evenementDe({ type: 'eclipseDebut' }, 5, nom)).toEqual({ t: 5, k: 'eclipse' });
    expect(evenementDe({ type: 'fuseeTir' }, 6, nom)).toEqual({ t: 6, k: 'fusee' });
    expect(evenementDe({ type: 'fuseePop' }, 6, nom)).toBeNull();
    const j = journalVide('1:1');
    expect(noter(j, { t: 10, k: 'fusee' })).toBe(true);
    expect(noter(j, { t: 20, k: 'fusee' })).toBe(false);
    expect(noter(j, { t: 40, k: 'fusee' })).toBe(true);
    const st = new Suivi(null);
    const rel = { sorte: 'principale' as const, graine: 1, planete: 1, t: 50, biomasse: 0, tues: 0 };
    st.evenementUnique(rel, { t: 50, k: 'nuit' });
    st.evenementUnique(rel, { t: 900, k: 'nuit' });
    expect(st.journal(rel).evts.filter((e) => e.k === 'nuit').length).toBe(1);
    const l = frise([{ t: 10, k: 'eclipse' }, { t: 60, k: 'nuit' }, { t: 100, k: 'fusee' }], 200, 400);
    expect(l.map((x) => x.titre)).toEqual(['Éclipses', 'Noctules', 'Fusées']);
    expect(l[1].marques[0].texte).toContain('Première nuit des noctules');
  });
  it('un journal relu garde les nouveaux genres', () => {
    const j = journalVide('1:1');
    noter(j, { t: 10, k: 'eclipse' }); noter(j, { t: 30, k: 'nuit' });
    expect(assainir(JSON.parse(JSON.stringify(j)))?.evts.map((e) => e.k)).toEqual(['eclipse', 'nuit']);
  });
  it('une ligne de chiffres seulement si la valeur est non nulle', () => {
    expect(chiffresExtras(undefined)).toEqual([]);
    expect(chiffresExtras({ noctuleTues: 0, gazTues: 0 })).toEqual([]);
    expect(chiffresExtras({ noctuleTues: 1500, noctuleEclos: 12, vessieAbattus: 3, tireursEteints: 2, ralliementChutes: 4, gazTues: 9 })).toEqual([
      { k: 'Tués par les noctules', v: '1 500' }, { k: 'Noctules écloses', v: '12' }, { k: 'Volants abattus par les vessies', v: '3' },
      { k: 'Lance-filets éteints sous leur fusée', v: '2' }, { k: 'Chutes au drapeau', v: '4' }, { k: 'Tués par le gaz', v: '9' },
    ]);
    const r = construireRecap({ planete: 1, biome: '', tics: 6000, tps: 10, assauts: 2, tues: 0, bastions: 3, bastionsTotal: 3, biomasse: 10, journal: journalVide('1:1'), extras: { gazTues: 5 } });
    expect(r.chiffres.at(-1)).toEqual({ k: 'Tués par le gaz', v: '5' });
    expect(r.chiffres.length).toBe(9);
  });
  it('la mention est déterministe et suit le style de jeu', () => {
    expect(choisirMention({ noctuleTues: 25 }).titre).toBe('Seigneur de la nuit');
    expect(choisirMention({ noctuleTues: 25, gazTues: 300 }).titre).toBe('Chimiste du marais');
    expect(choisirMention({ ralliementChutes: 3 }).titre).toBe('Porte-drapeau');
    expect(choisirMention({ noctuleTues: 19 }, 50).titre).toBe('Jardinier discret');
    expect(choisirMention(undefined, 300).titre).toBe('Colon efficace');
    expect(choisirMention(undefined, 5000).titre).toBe('Moissonneur');
    const e = { noctuleTues: 30, vessieAbattus: 12 };
    expect(choisirMention(e, 10)).toEqual(choisirMention({ ...e }, 10));
    for (const m of [choisirMention({ noctuleTues: 40 }), choisirMention({ tireursEteints: 9 }), choisirMention(undefined, 0)]) expect(/[–—]/.test(m.titre + m.texte)).toBe(false);
  });
});
