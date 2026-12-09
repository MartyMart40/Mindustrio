/** Fiche d'outil : rôles de chaque organe, chiffres tirés des données, texte jamais coupé, placement sans recouvrement. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { ORGANS, ORGAN_ORDER, STAGE_NAMES } from '../src/content/content';
import { TPS } from '../src/sim/types';
import { num } from '../src/ui/dom';
import { ASTUCE_LACHER, FICHE_COURTE_MAX, FICHE_PC_MAX_PX, chiffresCles, cibleTouchee, lieuDePose, ligneRole, manque, organesSansRole, retraitDroit, ROLE_ORGANE, texteVerrou } from '../src/ui/ficheOutil';

const tous = (): string[] => {
  const out: string[] = [];
  for (const id of ORGAN_ORDER) {
    out.push(ROLE_ORGANE[id], ligneRole(id, 'Défense'), lieuDePose(id), texteVerrou(id, 0));
    for (const [k, v] of chiffresCles(id)) out.push(k, v);
  }
  return out;
};

describe('fiche d’outil', () => {
  it('chaque organe a une ligne de rôle de 2 à 4 mots', () => {
    expect(organesSansRole()).toEqual([]);
    for (const id of ORGAN_ORDER) {
      const n = ROLE_ORGANE[id].trim().split(/\s+/).length;
      expect(n, id).toBeGreaterThanOrEqual(2);
      expect(n, id).toBeLessThanOrEqual(4);
    }
  });

  it('chaque organe a une fiche complète : description, pose, vie', () => {
    for (const id of ORGAN_ORDER) {
      const d = ORGANS[id];
      expect(d.desc.length, id).toBeGreaterThan(10);
      expect(lieuDePose(id).length, id).toBeGreaterThan(5);
      const cles = chiffresCles(id).map(([k]) => k);
      expect(cles, id).toContain('Vie');
      expect(cles, id).toContain('Pousse');
    }
  });

  it('les chiffres affichés viennent des données', () => {
    const ep = ORGANS.epine;
    const f = Object.fromEntries(chiffresCles('epine'));
    expect(f['Dégâts']).toBe(num(ep.damage!));
    expect(f['Cadence']).toContain(num(ep.cooldown! / TPS, 1));
    expect(f['Portée']).toContain(num(ep.range!, 1));
    expect(f['Vie']).toContain(num(ep.hp));
    expect(f['Touche']).toBe('le sol seulement');
    expect(cibleTouchee('aiguillon')).toBe('l’air seulement');
    expect(cibleTouchee('lanceciel')).toBe('l’air seulement');
    expect(cibleTouchee('bombarde')).toContain('bastions');
    expect(cibleTouchee('paroi')).toBeNull();
    expect(Object.fromEntries(chiffresCles('mycelium'))['Production']).toContain(num(ORGANS.mycelium.yield!));
    expect(Object.fromEntries(chiffresCles('digesteur'))['Débit']).toContain(num(ORGANS.digesteur.maxRate!));
    // la portée suit les évolutions
    expect(Object.fromEntries(chiffresCles('epine', 1.5))['Portée']).toContain(num(Math.round(ep.range! * 1.5 * 10) / 10, 1));
  });

  it('le lieu de pose suit le type de l’organe', () => {
    expect(lieuDePose('nodule')).toContain('tentacule');
    expect(lieuDePose('epine')).toContain('tapis');
    expect(lieuDePose('abysse')).toContain('lac');
    expect(lieuDePose('pont')).toContain('eau');
  });

  it('le stade requis et ce qui manque se calculent', () => {
    const verrouille = ORGAN_ORDER.find((o) => ORGANS[o].stage > 1)!;
    expect(texteVerrou(verrouille, 1)).toContain('stade ' + ORGANS[verrouille].stage);
    expect(texteVerrou(verrouille, 1)).toContain(STAGE_NAMES[ORGANS[verrouille].stage]);
    expect(texteVerrou(verrouille, ORGANS[verrouille].stage)).toBe('');
    expect(manque({ biomasse: 40, fer: 10 }, { biomasse: 100, fer: 4 })).toBe('6 fer');
    expect(manque({ biomasse: 40 }, { biomasse: 100 })).toBe('');
    expect(manque(null, {})).toBe('');
  });

  it('aucun texte coupé, aucun tiret long, apostrophes courbes', () => {
    for (const t of tous()) {
      expect(t, t).not.toMatch(/…|\.\.\./);
      expect(t, t).not.toMatch(/[—–]/);
      expect(t, t).not.toMatch(/[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/);
    }
    for (const id of ORGAN_ORDER) expect(ORGANS[id].desc, id).not.toMatch(/…|\.\.\./);
  });

  it('la fiche et les cartes n’ont ni troncature CSS ni ligne coupée', () => {
    const css: string = readFileSync('src/ui/style.css', 'utf8');
    const regles = css.split('}').filter((r) => /\.vx-fo\b|\.vx-oc-role/.test(r));
    expect(regles.length).toBeGreaterThan(5);
    for (const r of regles) expect(r).not.toMatch(/line-clamp|text-overflow/);
    const src: string = readFileSync('src/ui/hud.ts', 'utf8');
    expect(src).not.toMatch(/webkitLineClamp/);
  });

  it('la fiche s’arrête avant les boutons de vue et la barre rapide', () => {
    const colonne = { left: 320, right: 380, top: 400, bottom: 600 };
    expect(retraitDroit(450, 560, 384, [colonne])).toBe(384 - (320 - 6));
    expect(retraitDroit(100, 390, 384, [colonne])).toBe(0);
    expect(retraitDroit(610, 700, 384, [colonne])).toBe(0);
    expect(retraitDroit(450, 560, 384, [colonne, { left: 300, right: 340, top: 500, bottom: 540 }])).toBe(384 - 294);
  });

  it('le repli est mémorisé sous une clé voracine. et la fiche est annoncée', () => {
    const src: string = readFileSync('src/ui/ficheOutil.ts', 'utf8');
    expect(src).toMatch(/FICHE_OUTIL_KEY = 'voracine\./);
    expect(src).toMatch(/aria-live', 'polite'/);
    expect(src).toMatch(/FICHE_OUTIL_DETAILS_KEY = 'voracine\.ficheOutil\.details'/);
    expect(FICHE_COURTE_MAX).toBeLessThanOrEqual(0.22);
    expect(src).toMatch(/vx-fo-det/);
  });
});

describe('rappel pour lâcher l’outil', () => {
  it('dit les deux gestes de la souris, sans tiret ni apostrophe droite', () => {
    expect(ASTUCE_LACHER).toContain('Clic droit');
    expect(ASTUCE_LACHER).toContain('Échap');
    expect(ASTUCE_LACHER).not.toMatch(/[\u2014\u2013'-]/);
    expect(FICHE_PC_MAX_PX).toBeLessThanOrEqual(180);
  });
});
