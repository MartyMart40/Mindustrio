/**
 * Typographie française des nombres dans les textes affichés : virgule décimale (jamais de point),
 * milliers séparés par une espace, aucune valeur non finie (NaN, Infinity, undefined) à l’écran.
 */
import { describe, expect, it } from 'vitest';
import * as CONTENT from '../src/content/content';
import { ORGANS } from '../src/content/content';
import { fmt, fmtDuration, fmtExact, fmtTime, neg, num } from '../src/ui/dom';
import { fmtK } from '../src/ui/widgets';
import { minutesEclipse, organFacts, vitesseTexte } from '../src/ui/codex';
import { debitSigne, infobulleBiomasse, texteSolde } from '../src/ui/bilanProd';
import { chiffresExtras, choisirMention, comparerRecord, court, construireRecap, journalVide, resumeTexte } from '../src/ui/recapPlanete';
import { dureeTexte } from '../src/ui/galaxie';
import { regleLignes } from '../src/ui/regles';
import { speedLabel } from '../src/ui/rythme';
import type { OrganId } from '../src/sim/types';

/** Point décimal entre deux chiffres, hors codes de couleur et numéros de version. */
const POINT_DECIMAL = /\d\.\d/;
const NON_FINI = /NaN|Infinity|undefined|\bnull\b|\[object/;

function verifier(texte: string, ou: string, fautes: string[]): void {
  if (POINT_DECIMAL.test(texte)) fautes.push(ou + ' : point décimal dans « ' + texte.slice(0, 120) + ' »');
  if (NON_FINI.test(texte)) fautes.push(ou + ' : valeur non finie dans « ' + texte.slice(0, 120) + ' »');
  if (/\d%/.test(texte)) fautes.push(ou + ' : « % » collé au nombre dans « ' + texte.slice(0, 120) + ' »');
  if (/\d,\d+,\d/.test(texte)) fautes.push(ou + ' : deux virgules dans un nombre « ' + texte.slice(0, 120) + ' »');
}

function chaines(v: unknown, chemin: string, vu: Set<object>, sortie: [string, string][]): void {
  if (typeof v === 'string') { sortie.push([chemin, v]); return; }
  if (!v || typeof v !== 'object' || vu.has(v as object)) return;
  vu.add(v as object);
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) chaines(x, chemin + '.' + k, vu, sortie);
}

const VALEURS = [0, -0, 0.04, 0.05, 0.1 + 0.2, 1, 1.5, 1.25, 2.5, 12.345, 999, 1000, 2500, 24460, 99999, 100000, 1234567, 1e9, 1e21, -1.5, -0.001, NaN, Infinity, -Infinity];

describe('fonctions de formatage', () => {
  it('num : virgule décimale, milliers par espace, jamais de valeur non finie', () => {
    expect(num(1.5)).toBe('1,5');
    expect(num(0.05)).toBe('0,05');
    expect(num(12, 1)).toBe('12');
    expect(num(2500)).toBe('2 500');
    expect(num(-0.4, 1)).toBe('-0,4');
    expect(num(NaN)).toBe('0');
    expect(num(Infinity)).toBe('0');
    for (const v of VALEURS) {
      for (const d of [0, 1, 2, 3]) {
        const t = num(v, d);
        expect(t, 'num(' + v + ', ' + d + ')').toMatch(/^-?\d+( \d{3})*(,\d+)?$/);
      }
    }
  });

  it('fmt, fmtK, fmtExact, fmtTime, fmtDuration, dureeTexte, court, neg : jamais de point ni de valeur non finie', () => {
    const fautes: string[] = [];
    for (const v of VALEURS) {
      const sorties: [string, string][] = [
        ['fmt', fmt(v)], ['fmtK', fmtK(v)], ['fmtExact', fmtExact(v)], ['fmtTime', fmtTime(v)],
        ['fmtDuration', fmtDuration(v)], ['dureeTexte', dureeTexte(v)], ['court', court(v)], ['neg', neg(v)],
        ['debitSigne', debitSigne(v)], ['texteSolde', texteSolde(v)], ['vitesseTexte', vitesseTexte(v)], ['speedLabel', speedLabel(v)],
      ];
      for (const [nom, t] of sorties) verifier(t, nom + '(' + v + ')', fautes);
    }
    expect(fautes).toEqual([]);
  });

  it('milliers : 2 500, 12 345, puis « k » au-delà de 100 000', () => {
    expect(fmt(2500)).toBe('2 500');
    expect(fmt(12345)).toBe('12 345');
    expect(fmt(123456)).toBe('123 k');
    expect(fmtExact(1234567)).toBe('1 234 567');
    expect(fmtK(1500000)).toBe('1,5 M');
    expect(court(1500)).toBe('1,5 k');
  });

  it('durées : « 1,5 s » et temps m:ss', () => {
    expect(fmtTime(75)).toBe('1:15');
    expect(fmtDuration(3725)).toBe('1 h 2 min 05 s');
    expect(debitSigne(1.5)).toBe('+1,5/s');
    expect(texteSolde(-0.8)).toBe('-0,8/s');
  });
});

describe('textes générés', () => {
  it('Codex : la fiche chiffrée de chaque organe, avec ou sans évolutions de portée', () => {
    const fautes: string[] = [];
    for (const id of Object.keys(ORGANS) as OrganId[]) {
      for (const reach of [1, 1.25, 1.3333]) {
        for (const [k, v] of organFacts(id, reach)) verifier(k + ' ' + v, 'organFacts(' + id + ', ' + reach + ')', fautes);
      }
    }
    expect(fautes).toEqual([]);
    expect(vitesseTexte(1.5)).toBe('1,5 tuile par seconde');
    expect(minutesEclipse()).not.toMatch(POINT_DECIMAL);
  });

  it('Contenu : noms et descriptions sans point décimal ni valeur non finie', () => {
    const toutes: [string, string][] = [];
    chaines(CONTENT, 'content', new Set(), toutes);
    expect(toutes.length).toBeGreaterThan(200);
    const fautes: string[] = [];
    for (const [chemin, t] of toutes) {
      if (/^#[0-9a-fA-F]{3,8}$/.test(t) || /^[\d,. ]+$/.test(t) || /rgba?\(|gradient|^\d+\.\d+\.\d+$/.test(t)) continue;
      verifier(t, chemin, fautes);
    }
    expect(fautes).toEqual([]);
  });

  it('Règles de biome : facteurs décimaux à la française', () => {
    const lignes = regleLignes({ fauna: 1.5, regrow: 2.5, ichor: 1.25, resonance: true } as never);
    const fautes: string[] = [];
    for (const l of lignes) verifier(l, 'regleLignes', fautes);
    expect(fautes).toEqual([]);
    expect(lignes.join(' ')).toContain('1,5 fois');
  });

  it('Production : infobulle de biomasse avec des débits décimaux ou aberrants', () => {
    const fautes: string[] = [];
    for (const v of [0, 0.04, 1.25, -2.75, 1234.5, NaN, Infinity]) {
      verifier(infobulleBiomasse({ revenu: v, metabolisme: v, glandes: v, constructions: -v, net: v }), 'infobulleBiomasse(' + v + ')', fautes);
    }
    expect(fautes).toEqual([]);
  });

  it('Récapitulatif : chiffres, record et résumé texte', () => {
    const fautes: string[] = [];
    for (const v of [0, 7.5, 1234567.8, NaN, Infinity]) {
      const j = journalVide('1:1');
      const r = construireRecap({
        planete: 3, biome: 'Marais', tics: 60 * 3725.5, tps: 60, assauts: v, tues: v, bastions: 2, bastionsTotal: 4, biomasse: v,
        journal: j, record: { tics: 60 * 1800.5, assauts: 3, fois: 2 },
        extras: { noctuleTues: v, gazTues: 1234.5, fanalTues: 30 },
      });
      verifier(resumeTexte(r), 'resumeTexte(' + v + ')', fautes);
      for (const c of chiffresExtras({ noctuleTues: v, vessieAbattus: 2500.7 })) verifier(c.k + ' ' + c.v, 'chiffresExtras', fautes);
      const m = choisirMention({ noctuleTues: v }, v);
      verifier(m.titre + ' ' + m.texte, 'choisirMention', fautes);
      const c = comparerRecord(60 * 100.5, { tics: 60 * 90.25, assauts: 1, fois: 1 }, undefined, 60);
      verifier(c.titre + ' ' + c.detail, 'comparerRecord', fautes);
    }
    expect(fautes).toEqual([]);
  });
});

describe('sources : plus de point décimal fabriqué à la main', () => {
  it('aucun .replace(\'.\', \',\') fabriqué à la main dans src/ui : tout passe par num()', async () => {
    // @ts-ignore pas de types Node dans ce projet
    const { readdirSync, readFileSync } = await import('node:fs');
    const fautes: string[] = [];
    for (const n of readdirSync('src/ui') as string[]) {
      if (!n.endsWith('.ts')) continue;
      (readFileSync('src/ui/' + n, 'utf8') as string).split('\n').forEach((l, i) => {
        const t = l.trimStart();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        if (/\.replace\((\/\\\.\/g?|'\.'|"\."), ?(',')\)/.test(l)) fautes.push('src/ui/' + n + ':' + (i + 1));
      });
    }
    expect(fautes).toEqual([]);
  });
});
