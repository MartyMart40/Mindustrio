import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const read = (f: string): string => readFileSync(new URL('../../src/ui/' + f, import.meta.url), 'utf8');

/** Corps de la première règle @media (max-height: 520px) and (min-width: 600px) qui contient `marque`. */
function blocPaysage(css: string, marque: string): string {
  const tete = '@media (max-height: 520px) and (min-width: 600px) {';
  let i = css.indexOf(tete);
  while (i >= 0) {
    const fin = css.indexOf('\n}\n', i);
    const corps = css.slice(i, fin);
    if (corps.includes(marque)) return corps;
    i = css.indexOf(tete, i + 1);
  }
  return '';
}

describe('recette paysage : grand téléphone couché (860 et 915 px de large)', () => {
  const css = read('style.css');
  it('le bandeau d\'outil ne garde ni le centrage ni la largeur maximale de base (il glissait sous la colonne d\'outils au-delà de 900 px)', () => {
    const b = blocPaysage(css, '.vx-mode { left: calc(134px');
    expect(b).toMatch(/\.vx-mode \{ left: calc\(134px[^}]*transform: none; max-width: none;/);
  });
  it('la ligne des pastilles passe à la ligne et l\'objectif garde 220 px au moins', () => {
    const b = blocPaysage(css, '.vx-side, .vx-side:has(.vx-unfolded)');
    expect(b).toMatch(/\.vx-side, \.vx-side:has\(\.vx-unfolded\) \{[^}]*flex-wrap: wrap;/);
    expect(b).toMatch(/\.vx-side > \.vx-obj[^}]*min-width: min\(220px, 100%\)/);
  });
  it('portrait : le message de la ligne d\'outil ne recouvre plus la colonne de carte', () => {
    expect(css).not.toContain('.vx-say { right: calc(6px + var(--sar)); }');
  });
  it('aucun tiret long dans les fichiers touchés', () => {
    for (const f of ['style.css', 'hud.ts']) expect(TIRET.test(read(f))).toBe(false);
  });
});
