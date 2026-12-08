/** Textes affichés : apostrophes courbes, jamais droites, dans les chaînes du code source. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readdirSync, readFileSync, statSync } from 'node:fs';
// @ts-ignore pas de types Node dans ce projet
import { join } from 'node:path';

function fichiers(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...fichiers(p));
    else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
}

describe('apostrophes des textes', () => {
  it('aucune chaîne du code ne contient d’apostrophe droite entre deux lettres', () => {
    const fautes: string[] = [];
    const dq = /"(?:[^"\\\n]|\\.)*"/g;
    const echap = /'(?:[^'\\\n]|\\.)*\\'(?:[^'\\\n]|\\.)*'/g;
    const lettre = /[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/;
    for (const f of fichiers('src')) {
      readFileSync(f, 'utf8').split('\n').forEach((ligne: string, i: number) => {
        const t = ligne.trimStart();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        for (const m of ligne.match(dq) ?? []) if (lettre.test(m)) fautes.push(f + ':' + (i + 1) + ' ' + m);
        for (const m of ligne.match(echap) ?? []) fautes.push(f + ':' + (i + 1) + ' ' + m);
      });
    }
    expect(fautes).toEqual([]);
  });
});
