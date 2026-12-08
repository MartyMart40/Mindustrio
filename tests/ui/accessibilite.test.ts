/** Accessibilité de l'interface HTML : bouclage du focus, noms accessibles, annonces, contrastes, mouvement réduit. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { indexTab } from '../../src/ui/focus';
import { defaultPref } from '../../src/ui/confort';

const lire = (f: string): string => readFileSync(f, 'utf8');

describe('indexTab : Tab boucle dans la fenêtre', () => {
  it('avance et boucle au dernier élément', () => {
    expect(indexTab(0, 3, false)).toBe(1);
    expect(indexTab(2, 3, false)).toBe(0);
  });
  it('recule et boucle au premier élément', () => {
    expect(indexTab(2, 3, true)).toBe(1);
    expect(indexTab(0, 3, true)).toBe(2);
  });
  it('hors de la liste : premier au Tab, dernier au Maj+Tab', () => {
    expect(indexTab(-1, 4, false)).toBe(0);
    expect(indexTab(-1, 4, true)).toBe(3);
  });
  it('liste vide : rien', () => { expect(indexTab(-1, 0, false)).toBe(-1); });
});

describe('mouvement réduit', () => {
  it('prefers-reduced-motion propose Effets réduits et coupe les secousses par défaut', () => {
    expect(defaultPref('effets', false, true)).toBe('reduits');
    expect(defaultPref('secousses', true, true)).toBe('non');
  });
  it('sans la demande du système, les défauts ne changent pas', () => {
    expect(defaultPref('effets', false, false)).toBe('complets');
    expect(defaultPref('secousses', false, false)).toBe('oui');
  });
});

describe('noms accessibles et annonces du HUD', () => {
  const hud = lire('src/ui/hud.ts');
  it('les boutons à icône ou à texte ambigu ont un aria-label', () => {
    expect(hud).toContain("this.pauseBtn.setAttribute('aria-label', 'Pause')");
    expect(hud).toContain("this.freeBtn.setAttribute('aria-label', 'Vue libre')");
    expect(hud).toContain("this.undoEl.setAttribute('aria-label'");
    expect(hud).toContain("this.domBtn.setAttribute('aria-label'");
    expect(hud).toContain("b.setAttribute('aria-label', c.name)");
  });
  it('les curseurs et la zone de texte du Menu sont nommés', () => {
    expect(hud).toContain("range.setAttribute('aria-label', 'Volume : '");
    expect(hud).toContain("this.menuText.setAttribute('aria-label'");
    const reglage = lire('src/ui/reglage.ts');
    expect(reglage).toContain("'Réduire le débit'");
    expect(reglage).toContain("'Augmenter le débit'");
    expect(reglage).toContain("this.range.setAttribute('aria-label', 'Débit')");
  });
  it('la bannière d’assaut et les notifications sont annoncées poliment', () => {
    expect(hud).toMatch(/bannerEl\.setAttribute\('aria-live', 'polite'\)/);
    expect(hud).toMatch(/toasts\.setAttribute\('aria-live', 'polite'\)/);
    expect(hud).toMatch(/toasts\.setAttribute\('aria-relevant', 'additions'\)/);
  });
  it('les fenêtres reçoivent le rôle dialog et le focus est géré à l’ouverture et à la fermeture', () => {
    expect(hud).toContain('marquerDialogue(d)');
    expect(hud).toContain('this.garde.entrer(el, changement)');
    expect(hud).toContain('this.garde.sortir()');
    const focus = lire('src/ui/focus.ts');
    expect(focus).toContain("'aria-modal', 'true'");
  });
  it('un clic du clavier ne retire pas le focus du bouton', () => {
    expect(lire('src/ui/app.ts')).toContain('e.detail > 0');
  });
});

describe('contrastes du texte de l’interface (WCAG AA, 4,5:1)', () => {
  const css = lire('src/ui/style.css');
  const couleur = (nom: string): [number, number, number] => {
    const m = new RegExp('--' + nom + ':\\s*#([0-9a-f]{6})').exec(css);
    if (!m) throw new Error('variable absente : ' + nom);
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const lum = ([r, g, b]: [number, number, number]): number => {
    const f = (v: number): number => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a: [number, number, number], b: [number, number, number]): number => {
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  it('les trois encres restent lisibles sur les fonds de panneau et de carte', () => {
    for (const ink of ['ink', 'ink-dim', 'ink-faint']) {
      for (const fond of ['panel-solid', 'panel-2', 'bg']) {
        expect(ratio(couleur(ink), couleur(fond)), ink + ' sur ' + fond).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('le texte des éléments verrouillés n’est plus noyé par une opacité', () => {
    expect(css).not.toMatch(/\.vx-card-lock\s*\{\s*opacity/);
    expect(css).not.toMatch(/\.vx-hf-off\s*\{[^}]*opacity/);
    expect(css).toMatch(/\.vx-verrou-note\s*\{[^}]*color: var\(--ink-dim\)/);
  });
  it('un anneau de focus visible est défini', () => {
    expect(css).toContain('.vx-root :focus-visible');
  });
});
