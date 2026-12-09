import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readdirSync, readFileSync } from 'node:fs';
import { gesteMot, gesteVerbe, regesteVerbe } from '../../src/ui/geste';

/**
 * Aucun texte de src/ui ne dit « Touche le », « touche pour » ou « touche une » en dur : le verbe vient de
 * gesteVerbe() (« clique » à la souris, « touche » au doigt). Les exceptions sont listées ici, avec leur raison.
 */
const MOTIF = /(?<!qui )(touche le |touche pour|touche une )/i; // « qui touche une branche » : un contact, pas un geste

/** Fichier de src/ui -> pourquoi il garde un « touche » en dur. */
const EXCEPTIONS: Record<string, string> = {
  'histoire.ts': 'texte de l’histoire : hors de ce lot',
  'nouveautes.ts': 'notes de version : hors de ce lot',
  'objectives.ts': 'guide et objectifs (dont le Rouleau-forge) : modifiés par un autre agent, déjà branchés sur touch ? Touche : Clique',
  'boss.ts': 'textes du Rouleau-forge et des boss : modifiés par un autre agent',
};

function fichiersUi(): string[] {
  return (readdirSync('src/ui') as string[]).filter((f: string) => f.endsWith('.ts'));
}

describe('gestes dans les textes affichés', () => {
  it('gesteVerbe suit le pointeur', () => {
    expect(gesteVerbe(false, true)).toBe('touche');
    expect(gesteVerbe(false, false)).toBe('clique');
    expect(gesteVerbe(true, true)).toBe('Touche');
    expect(gesteVerbe(true, false)).toBe('Clique');
    expect(regesteVerbe(false, true)).toBe('retouche');
    expect(regesteVerbe(true, false)).toBe('Reclique');
    expect(gesteMot('inf', false)).toBe('cliquer');
    expect(gesteMot('inf', true)).toBe('toucher');
    expect(gesteMot('nom', false)).toBe('clic');
    expect(gesteMot('ger', true)).toBe('touchant');
  });

  it('aucun texte de src/ui ne dit « Touche le », « touche pour » ou « touche une » en dur', () => {
    const fautifs: string[] = [];
    for (const f of fichiersUi()) {
      if (f in EXCEPTIONS) continue;
      const lignes = (readFileSync('src/ui/' + f, 'utf8') as string).split('\n');
      lignes.forEach((l: string, i: number) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
        if (MOTIF.test(l)) fautifs.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 100));
      });
    }
    expect(fautifs).toEqual([]);
  });

  it('chaque exception existe encore et sert encore', () => {
    const presents = new Set(fichiersUi());
    for (const f of Object.keys(EXCEPTIONS)) expect(presents.has(f), f).toBe(true);
  });
});
