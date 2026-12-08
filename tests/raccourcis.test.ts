/** Raccourcis clavier : la table documentée est la même que celle que le gestionnaire lit, sans conflit ni oubli. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { RACCOURCIS, TOOL_KEYS, TOUCHES_ACTIONS, TOUCHES_PANNEAUX, TOUCHES_VUE, directionCurseur, lignesAide } from '../src/ui/raccourcis';

const lire = (f: string): string => readFileSync('src/ui/' + f, 'utf8') as string;
const clavier = RACCOURCIS.filter((r) => r.touches.length > 0);
const documentees = new Set(clavier.flatMap((r) => r.touches));

describe('raccourcis clavier', () => {
  it('chaque touche gérée est documentée dans l’aide', () => {
    const gerees = [...Object.keys(TOUCHES_PANNEAUX), ...Object.keys(TOUCHES_ACTIONS), ...TOUCHES_VUE, ...TOOL_KEYS];
    for (const t of gerees) expect(documentees.has(t), 'touche non documentée : ' + t).toBe(true);
    expect(documentees.has('ctrl+z')).toBe(true);
  });

  it('chaque touche documentée est gérée', () => {
    const gerees = new Set([...Object.keys(TOUCHES_PANNEAUX), ...Object.keys(TOUCHES_ACTIONS), ...TOUCHES_VUE, ...TOOL_KEYS, 'ctrl+z']);
    for (const t of documentees) expect(gerees.has(t), 'touche documentée mais sans effet : ' + t).toBe(true);
  });

  it('aucune touche ne sert à deux raccourcis', () => {
    const vues = new Map<string, string>();
    for (const r of clavier) {
      for (const t of r.touches) {
        expect(vues.has(t), 'conflit sur ' + t + ' : ' + vues.get(t) + ' et ' + r.id).toBe(false);
        vues.set(t, r.id);
      }
    }
    // un panneau ne peut pas non plus partager sa lettre avec une action
    for (const t of Object.keys(TOUCHES_PANNEAUX)) expect(t in TOUCHES_ACTIONS, 'panneau et action sur ' + t).toBe(false);
    for (const t of TOUCHES_VUE) expect(t in TOUCHES_PANNEAUX || t in TOUCHES_ACTIONS, 'vue et autre sur ' + t).toBe(false);
  });

  it('le libellé affiché cite chaque lettre du raccourci', () => {
    for (const r of clavier) {
      for (const t of r.touches) {
        if (t.length === 1 && /[a-z?]/.test(t) && r.id !== 'vue') expect(r.affiche.toUpperCase().includes(t.toUpperCase()), r.id + ' : ' + t).toBe(true);
      }
    }
    const vue = RACCOURCIS.find((r) => r.id === 'vue');
    for (const t of ['z', 'q', 's', 'd', 'w', 'a']) expect(vue?.affiche.toUpperCase().includes(t.toUpperCase())).toBe(true);
  });

  it('l’aide du Menu et le codex lisent la même table', () => {
    expect(lignesAide().length).toBe(RACCOURCIS.length);
    expect(lire('hud.ts')).toContain('lignesAide()');
    expect(lire('codex.ts')).toContain('lignesAide()');
    for (const r of RACCOURCIS) { expect(r.aide.length).toBeGreaterThan(3); expect(r.affiche.length).toBeGreaterThan(0); }
  });

  it('les infobulles « (X) » des boutons annoncent une touche réellement gérée', () => {
    const src = lire('hud.ts');
    const lettres = [...src.matchAll(/ \(([A-Z])\)['`]/g)].map((m) => m[1].toLowerCase());
    expect(lettres.length).toBeGreaterThan(5);
    for (const l of lettres) expect(documentees.has(l), 'infobulle (' + l.toUpperCase() + ') sans raccourci').toBe(true);
    // et chaque panneau à bascule a bien son bouton annoncé
    for (const l of ['e', 'm', 'j', 'o', 'p', 'g', 'h', 'c', 'i', 'f']) expect(lettres.includes(l), 'pas d’infobulle pour ' + l.toUpperCase()).toBe(true);
  });

  it('la barre d’outils annonce R et V comme le gestionnaire les lit', () => {
    const src = lire('hud.ts');
    expect(src).toMatch(/kind: 'retirer' \}, 'R'/);
    expect(src).toMatch(/kind: 'ralliement' \}, 'V'/);
    expect(TOUCHES_ACTIONS.r).toBe('retirer');
    expect(TOUCHES_ACTIONS.v).toBe('ralliement');
  });

  it('le gestionnaire du jeu passe par la table, sans lettre écrite en dur', () => {
    const app = lire('app.ts');
    for (const l of ['e', 'm', 'j', 'i', 'o', 'p', 'g', 'h', 'f', 'v', 'r', 'c']) expect(app.includes("k === '" + l + "'"), 'lettre en dur : ' + l).toBe(false);
  });

  it('le curseur au clavier suit les touches de vue, par 1 tuile ou 5 avec Maj', () => {
    for (const t of TOUCHES_VUE) expect(directionCurseur(t), 'touche de vue sans direction : ' + t).not.toBeNull();
    expect(directionCurseur('ArrowUp')).toEqual({ dx: 0, dy: -1 });
    expect(directionCurseur('z')).toEqual({ dx: 0, dy: -1 });
    expect(directionCurseur('q', true)).toEqual({ dx: -5, dy: 0 });
    expect(directionCurseur('d')).toEqual({ dx: 1, dy: 0 });
    expect(directionCurseur('ArrowDown', true)).toEqual({ dx: 0, dy: 5 });
    expect(directionCurseur('e')).toBeNull();
    expect(TOUCHES_ACTIONS.k).toBe('curseur');
  });
});
