import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import * as content from '../../src/content/content';
import { organFacts } from '../../src/ui/codex';
import type { OrganId } from '../../src/sim/types';

/** Les chaînes affichées utilisent l'apostrophe courbe ; la droite ne délimite que du code. */
function textes(v: unknown, out: string[] = [], vus = new Set<unknown>()): string[] {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && !vus.has(v)) {
    vus.add(v);
    for (const x of Object.values(v as Record<string, unknown>)) textes(x, out, vus);
  }
  return out;
}

/** Contenu des chaînes d'un fichier source : '...', "..." et `...`, hors commentaires. */
function litteraux(src: string): string[] {
  const res: string[] = [];
  let i = 0;
  while (i < src.length) {
    if (src.startsWith('//', i)) { const j = src.indexOf('\n', i); i = j < 0 ? src.length : j; continue; }
    if (src.startsWith('/*', i)) { const j = src.indexOf('*/', i); i = j < 0 ? src.length : j + 2; continue; }
    const c = src[i];
    if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      res.push(src.slice(i + 1, j));
      i = j + 1;
      continue;
    }
    i++;
  }
  return res;
}

describe('Codex : apostrophes courbes', () => {
  it('aucun texte du contenu (noms, descriptions, conseils) n\'affiche d\'apostrophe droite', () => {
    const mauvais = textes(content).filter((t) => t.includes('\''));
    expect(mauvais).toEqual([]);
  });

  it('les lignes chiffrées de chaque organe n\'ont pas d\'apostrophe droite', () => {
    for (const id of Object.keys(content.ORGANS) as OrganId[]) {
      for (const [k, v] of organFacts(id)) {
        expect(k + ' ' + v, id).not.toContain('\'');
      }
    }
  });

  it('les chaînes des fichiers de textes du Codex n\'ont pas d\'apostrophe droite', () => {
    for (const f of ['src/ui/codex.ts', 'src/ui/regles.ts', 'src/ui/voies.ts', 'src/ui/bestiaire.ts', 'src/content/content.ts']) {
      const src = readFileSync(f, 'utf8');
      const fautes = litteraux(src).filter((t) => t.includes('\'') && !/^[\w.#:\-[\]="' ]*$/.test(t) || /\\'/.test(t));
      expect(fautes, f).toEqual([]);
    }
  });
});
