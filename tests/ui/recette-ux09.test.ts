import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const read = (f: string): string => readFileSync(new URL('../../src/ui/' + f, import.meta.url), 'utf8');

describe('recette ux-09 : défauts trouvés en jouant une partie neuve au doigt', () => {
  it("portrait : l'encart Pour commencer se pose sous le bandeau et la barre d'objectifs", () => {
    const css = read('style.css');
    const bloc = css.slice(css.indexOf('@media (max-width: 560px) {\n  .vx-toolbar { width: calc(100% - 12px'));
    const fin = bloc.indexOf('\n}\n');
    expect(bloc.slice(0, fin)).toMatch(/\.vx-intro \{ top: 208px; transform: translateX\(-50%\); \}/);
  });
  it("le guide reste affiché après le tutoriel quand la bascule Objectifs est cachée (petit écran)", () => {
    const hud = read('hud.ts');
    expect(hud).toMatch(/toggleHidden/);
    expect(hud).toMatch(/\(tutorialActive\(state\) \|\| (premiere \|\| )?(nouvelle \|\| )?toggleHidden( \|\| !!this\.advice)?\) && !state\.gameOver/);
  });
  it("« Voir » du second nodule vise le gisement de fer atteint, pas le plus proche du cerveau", () => {
    const app = read('app.ts');
    expect(app).toMatch(/ob\.id === 'nodule-fer' \? \[\.\.\.game\.segments\.values\(\)\]\.filter\(\(g\) => g\.connected\)/);
  });
  it("l'attente de l'animal renvoie vers le fer au lieu de laisser le joueur sans piste", () => {
    expect(read('objectives.ts')).toMatch(/Ça viendra tout seul\. En attendant, pousse un tentacule vers le fer/);
  });
  it("avec un outil en main, l'étiquette En pause quitte le centre (elle avalait les touchers visant une tuile)", () => {
    const css = read('style.css');
    expect(css).toMatch(/\.vx-tooling \.vx-paused \{ top: auto; bottom: 128px;/);
    expect(css).toMatch(/@media \(max-height: 520px\) \{ \.vx-tooling \.vx-paused \{ bottom: 66px; \} \}/);
  });
  it('aucun tiret long dans les fichiers touchés', () => {
    for (const f of ['style.css', 'hud.ts', 'app.ts', 'objectives.ts']) expect(TIRET.test(read(f))).toBe(false);
  });
});
