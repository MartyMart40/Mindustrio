/** Guide de défense (recette ux-10) : estimation, conseils, préavis, objectifs, correctifs d'interface. */
import { describe, expect, it } from 'vitest';
// @ts-ignore pas de types Node dans ce projet
import { readFileSync } from 'node:fs';
import { createGame } from '../../src/sim/sim';
import { canPlaceOrgan } from '../../src/sim/organs';
import type { GameState, Organ, OrganId, Segment } from '../../src/sim/types';
import { tkey } from '../../src/sim/types';
import { DEFENSE, defenseAdvice, defenseReport, organKill, warning } from '../../src/ui/defense';
import { currentIndex, evaluate, markDone, nextStep, objectiveList, unguardedNodule } from '../../src/ui/objectives';
import { NOUVEAUTES } from '../../src/ui/nouveautes';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');
const css = readFileSync('src/ui/style.css', 'utf8') as string;
const hudSrc = readFileSync('src/ui/hud.ts', 'utf8') as string;

let nextId = 9000;
function addOrgan(s: GameState, type: OrganId, x: number, y: number, extra: Partial<Organ> = {}): Organ {
  const o = { id: nextId++, type, x, y, hp: 100, maxHp: 100, connected: true, cooldown: 0, building: 0, ...extra } as Organ;
  s.organs.set(o.id, o);
  return o;
}
function game(wave: number, dir = 0): GameState {
  const s = createGame(7);
  s.waves.number = wave;
  s.waves.phase = 'calme';
  s.waves.dir = dir;
  s.stock.biomasse = 500;
  return s;
}

describe('estimation de la défense', () => {
  it('une épine abat de la vie d’humains selon sa portée et son rythme', () => {
    const s = game(3);
    const k = organKill('epine', s);
    expect(k).toBeGreaterThan(40);
    expect(k).toBeLessThan(400);
    expect(organKill('aiguillon', s)).toBeGreaterThan(0);
    expect(organKill('bombarde', s)).toBe(0);
    expect(organKill('nodule', s)).toBe(0);
  });

  it('sans défense, il manque des épines ; en les posant du côté annoncé, le manque baisse puis disparaît', () => {
    const s = game(5, 0);
    const r0 = defenseReport(s)!;
    expect(r0.epinesShort).toBeGreaterThan(0);
    for (let i = 0; i < r0.epinesShort; i++) addOrgan(s, 'epine', 12 + i, i);
    const r1 = defenseReport(s)!;
    expect(r1.epinesShort).toBe(0);
    expect(r1.groundHave).toBeGreaterThanOrEqual(r1.groundNeed);
  });

  it('des épines du côté opposé ne comptent pas, des épines serrées contre le cerveau comptent', () => {
    const s = game(5, 0);
    const r0 = defenseReport(s)!;
    for (let i = 0; i < 20; i++) addOrgan(s, 'epine', -30 - i, 0);
    expect(defenseReport(s)!.epinesShort).toBe(r0.epinesShort);
    const t = game(5, 0);
    for (let i = 0; i < 20; i++) addOrgan(t, 'epine', -(DEFENSE.nearBrain - 1), i % 3);
    expect(defenseReport(t)!.epinesShort).toBe(0);
  });

  it('un organe coupé du réseau ou en croissance ne compte pas', () => {
    const s = game(5, 0);
    const r0 = defenseReport(s)!;
    for (let i = 0; i < 10; i++) addOrgan(s, 'epine', 12, i, { connected: i % 2 === 0, building: i % 2 === 0 ? 30 : 0 });
    expect(defenseReport(s)!.epinesShort).toBe(r0.epinesShort);
  });

  it('une couveuse compte comme de la défense au sol', () => {
    const s = game(5, 0);
    const r0 = defenseReport(s)!;
    addOrgan(s, 'couveuse', 10, 0);
    expect(defenseReport(s)!.groundHave).toBeGreaterThan(r0.groundHave);
  });
});

describe('conseils de défense', () => {
  const ctx = { net: 3 };

  it('aucun conseil avant le premier assaut ni pendant un assaut', () => {
    const s = game(1);
    expect(defenseAdvice(s, ctx)).toBeNull();
    const t = game(5);
    t.waves.phase = 'assaut';
    expect(defenseAdvice(t, ctx)).toBeNull();
  });

  it('défense trop faible : renforcer le côté annoncé avec le bouton Sur la route', () => {
    const s = game(5, 0);
    const a = defenseAdvice(s, ctx)!;
    expect(a.id).toBe('def-renforcer');
    expect(a.cible).toBe('route');
    expect(a.outil).toBe('epine');
    expect(a.text).toMatch(/^Assaut 5 par l.?est : il manque \d+ épines?$/);
    expect(a.step({ kind: 'aucun' }, true)).toMatch(/Défense.*Épine.*Sur la route/);
    expect(a.step({ kind: 'organe', organ: 'epine' }, true)).toMatch(/Sur la route.*Poser/);
    expect(a.step({ kind: 'organe', organ: 'epine' }, false)).toMatch(/clique/);
  });

  it('défense suffisante et revenu correct : plus de conseil', () => {
    const s = game(5, 0);
    for (let i = 0; i < 40; i++) addOrgan(s, 'epine', 12 + (i % 5), Math.floor(i / 5));
    addOrgan(s, 'nodule', 3, 3); addOrgan(s, 'nodule', 3, -3);
    expect(defenseAdvice(s, ctx)).toBeNull();
  });

  /** une branche coupée de n segments en ligne, liés par parenté, à partir de (x0, 20) */
  function branche(s: GameState, n: number, x0 = 20, y = 20): void {
    for (let i = 0; i < n; i++) s.segments.set(tkey(x0 + i, y), { x: x0 + i, y, parent: i ? tkey(x0 + i - 1, y) : -1, hp: 10, maxHp: 10, flowed: 0, level: 1, connected: false } as unknown as Segment);
  }

  it('une branche coupée : rebrancher passe avant tout', () => {
    const s = game(5, 0);
    branche(s, DEFENSE.cutMin);
    const a = defenseAdvice(s, ctx)!;
    expect(a.id).toBe('def-rebrancher');
    expect(a.cible).toBe('coupure');
    expect(a.step({ kind: 'aucun' }, true)).toMatch(/Trop loin|branche grise/);
  });

  it('quelques segments isolés sans organe ne valent pas un conseil', () => {
    const s = game(5, 0);
    // des bouts de un ou deux segments, sans organe, éparpillés
    branche(s, 1, 20, 20); branche(s, 2, 30, 25); branche(s, 1, 25, 30); branche(s, 1, -20, -20);
    expect(defenseAdvice(s, ctx)?.id).not.toBe('def-rebrancher');
    // une branche qui porte un organe inactif vaut la peine, même courte
    const t = game(5, 0);
    branche(t, 2, 20, 20);
    addOrgan(t, 'epine', 21, 21, { connected: false });
    expect(defenseAdvice(t, ctx)?.id).toBe('def-rebrancher');
  });

  it('ne compte comme inactifs que les organes que rebrancher réveillerait', () => {
    const s = game(5, 0);
    branche(s, DEFENSE.cutMin, 20, 20);
    addOrgan(s, 'epine', 21, 21, { connected: false });                  // dans le tapis de la branche coupée : réveillé par le Fais-le
    addOrgan(s, 'epine', 22, 40, { connected: false });                  // hors tapis, aucun segment ne le porte : rebrancher n'y change rien
    addOrgan(s, 'epine', 22, 19, { connected: false, building: 40 });    // en construction : pas coupé
    const a = defenseAdvice(s, ctx)!;
    expect(a.id).toBe('def-rebrancher');
    expect(a.text).toBe('Rebranche ce qui a été coupé (1 organe inactif)');
    // sans aucun organe réveillable, le conseil ne parle pas d'organes
    const t = game(5, 0);
    branche(t, DEFENSE.cutMin, 20, 20);
    addOrgan(t, 'epine', 22, 40, { connected: false });
    expect(defenseAdvice(t, ctx)!.text).toBe('Rebranche ce qui a été coupé');
  });

  it('rebrancher impossible : le conseil le dit en clair', () => {
    const s = game(5, 0);
    branche(s, 5, 150, 150);
    expect(defenseAdvice(s, ctx)!.step({ kind: 'aucun' }, true)).toMatch(/Trop loin/);
    const t = game(5, 0);
    branche(t, 5, 20, 20);
    t.stock.biomasse = 0;
    expect(defenseAdvice(t, ctx)!.step({ kind: 'aucun' }, true)).toMatch(/Pas assez de biomasse/);
  });

  it('des organes détruits : les remplacer pendant le répit, seulement si on peut les reposer', () => {
    const s = game(5, 0);
    let spot: { x: number; y: number } | null = null;
    for (let y = -12; y <= 12 && !spot; y++) for (let x = -12; x <= 12 && !spot; x++) if (canPlaceOrgan(s, 'epine', x, y).ok) spot = { x, y };
    expect(spot).not.toBeNull();
    s.scars.push({ type: 'epine', x: spot!.x, y: spot!.y } as never);
    const a = defenseAdvice(s, ctx)!;
    expect(a.id).toBe('def-remplacer');
    expect(a.text).toMatch(/Remplace 1 organe détruit/);
    expect(a.outil).toBe('epine');
    // une tache impossible à reposer ne bloque pas le conseil suivant
    const t = game(5, 0);
    t.scars.push({ type: 'nodule', x: 500, y: 500 } as never);
    expect(defenseAdvice(t, ctx)!.id).toBe('def-renforcer');
  });

  it('revenu bas : relever le revenu (second nodule), en priorité si le stock est à sec', () => {
    const s = game(5, 0);
    for (let i = 0; i < 40; i++) addOrgan(s, 'epine', 12 + (i % 5), Math.floor(i / 5));
    addOrgan(s, 'nodule', 3, 3);
    const a = defenseAdvice(s, { net: -0.3 })!;
    expect(a.id).toBe('def-revenu');
    expect(a.text).toMatch(/revenu est de -0,3 par seconde/);
    expect(a.step({ kind: 'aucun' }, true)).toMatch(/nodule sur un bosquet encore plein/);
    // à sec : le revenu passe avant le renforcement
    const t = game(5, 0);
    t.stock.biomasse = 10;
    expect(defenseAdvice(t, { net: -0.3 })!.id).toBe('def-revenu');
    expect(defenseAdvice(t, { net: 3 })!.id).toBe('def-renforcer');
  });

  it('le conseil de revenu ne clignote pas : il tient jusqu’à un revenu nettement remonté', () => {
    const s = game(5, 0);
    for (let i = 0; i < 40; i++) addOrgan(s, 'epine', 12 + (i % 5), Math.floor(i / 5));
    addOrgan(s, 'nodule', 3, 3);
    expect(defenseAdvice(s, { net: 0.6 })).toBeNull();
    expect(defenseAdvice(s, { net: 0.6, wasLow: true })!.id).toBe('def-revenu');
    expect(defenseAdvice(s, { net: 1.5, wasLow: true })).toBeNull();
  });

  it('des nodules sans arbre : le revenu bas renvoie vers un nouveau bosquet', () => {
    const s = game(5, 0);
    for (let i = 0; i < 40; i++) addOrgan(s, 'epine', 12 + (i % 5), Math.floor(i / 5));
    addOrgan(s, 'nodule', 3, 3); addOrgan(s, 'nodule', 3, -3);
    const a = defenseAdvice(s, { net: -0.1, empty: 2 })!;
    expect(a.id).toBe('def-revenu');
    expect(a.cible).toBe('bosquet');
    expect(a.outil).toBe('tentacule');
    expect(a.text).toMatch(/^Tes nodules n’ont plus d’arbres : revenu de -0,1 par seconde$/);
    expect(a.step({ kind: 'aucun' }, true)).toMatch(/bosquet encore plein/);
    expect(defenseAdvice(s, { net: -0.1, empty: 1 })!.text).toMatch(/^Ton nodule n’a plus/);
  });

  it('textes courts, sans tiret long', () => {
    for (const net of [3, -1]) for (const sc of [0, 1]) {
      const t = game(6, 1); void sc;
      const a = defenseAdvice(t, { net });
      if (!a) continue;
      expect(NO_DASH.test(a.text)).toBe(false);
      expect(a.text.length).toBeLessThan(80);
      for (const tool of [{ kind: 'aucun' }, { kind: 'tentacule' }, { kind: 'organe', organ: 'epine' }, { kind: 'organe', organ: 'nodule' }]) {
        for (const touch of [true, false]) {
          const st = a.step(tool, touch);
          expect(NO_DASH.test(st)).toBe(false);
          expect(st.length).toBeLessThan(130);
        }
      }
    }
  });
});

describe('rappel avant l’assaut', () => {
  it('dit ce qu’il manque, puis rassure quand la défense tient', () => {
    const s = game(4, 0);
    const w0 = warning(s);
    expect(w0.short).toBe(true);
    expect(w0.text).toMatch(/^Assaut 4 par .* : il manque \d+ épines?\.$/);
    for (let i = 0; i < 40; i++) addOrgan(s, 'epine', 12 + (i % 5), Math.floor(i / 5));
    const w1 = warning(s);
    expect(w1.short).toBe(false);
    expect(w1.text).toMatch(/La défense de ce côté tient\.$/);
    expect(NO_DASH.test(w0.text + w1.text)).toBe(false);
    expect(w0.text.length).toBeLessThan(60);
  });
});

describe('objectifs de défense', () => {
  it('deux étapes de défense suivent le premier assaut, avant la jonction', () => {
    const s = createGame(7);
    const ids = objectiveList(s).map((o) => o.id);
    const a = ids.indexOf('assaut1');
    expect(ids.indexOf('def-epines')).toBe(a + 1);
    expect(ids.indexOf('def-ligne')).toBe(a + 2);
    expect(ids.indexOf('jonction')).toBeGreaterThan(a + 2);
    const e = objectiveList(s).find((o) => o.id === 'def-epines')!;
    expect(e.cible).toBe('route');
    expect(e.outil).toBe('epine');
    expect(e.text).toMatch(/Sur la route/);
  });

  it('trois épines accomplissent « Pose trois épines » ; un nodule sans garde bloque « Protège le début »', () => {
    const s = createGame(7);
    for (let i = 0; i < 3; i++) addOrgan(s, 'epine', 40 + i, 40);
    addOrgan(s, 'nodule', 5, 5);
    markDone(s, 'assaut1');
    const r = evaluate(s);
    expect(r.done[r.list.findIndex((o) => o.id === 'def-epines')]).toBe(true);
    expect(r.done[r.list.findIndex((o) => o.id === 'def-ligne')]).toBe(false);
    expect(unguardedNodule(s)).toEqual({ x: 5, y: 5 });
    addOrgan(s, 'epine', 8, 6);
    expect(unguardedNodule(s)).toBeNull();
    expect(evaluate(s).done[r.list.findIndex((o) => o.id === 'def-ligne')]).toBe(true);
  });

  it('leurs gestes suivent l’outil en main et restent courts', () => {
    const s = createGame(7);
    for (const id of ['def-epines', 'def-ligne']) {
      const o = objectiveList(s).find((x) => x.id === id)!;
      for (const tool of [{ kind: 'aucun' }, { kind: 'organe', organ: 'epine' }]) for (const touch of [true, false]) {
        const t = nextStep(o, s, tool, touch)!;
        expect(t, id).toBeTruthy();
        expect(t.length, id).toBeLessThan(130);
        expect(NO_DASH.test(t), id).toBe(false);
      }
      expect(NO_DASH.test(o.text)).toBe(false);
    }
    const e = objectiveList(s).find((x) => x.id === 'def-epines')!;
    expect(nextStep(e, s, { kind: 'aucun' }, true)).toMatch(/Défense.*Épine/);
    expect(nextStep(e, s, { kind: 'organe', organ: 'epine' }, true)).toMatch(/Sur la route.*Encore 3/);
  });

  it('la jonction n’est jamais l’objectif courant : le guide passe au digesteur', () => {
    const s = createGame(7);
    for (const id of ['arbre', 'nodule', 'nodule-travaille', 'animal', 'fer', 'nodule-fer', 'epine', 'racine', 'assaut1', 'def-epines', 'def-ligne']) markDone(s, id);
    const r = evaluate(s);
    const cur = r.list[currentIndex(r.list, r.done)];
    expect(r.done[r.list.findIndex((o) => o.id === 'jonction')]).toBe(false);
    expect(cur.id).toBe('digesteur');
  });

  it('un objectif facultatif ne bloque pas la suite', () => {
    const s = createGame(7);
    const r0 = evaluate(s);
    const first = r0.list[r0.done.indexOf(false)];
    expect(first.id).toBe('arbre');
    // l'animal ne passe pas, mais le joueur atteint le fer : l'animal est tenu pour accompli
    markDone(s, 'arbre'); markDone(s, 'nodule'); markDone(s, 'nodule-travaille');
    s.stats.absorbed.minerai_fer = 5;
    const r = evaluate(s);
    expect(r.done[r.list.findIndex((o) => o.id === 'animal')]).toBe(true);
    expect(r.done[r.list.findIndex((o) => o.id === 'fer')]).toBe(true);
  });
});

describe('interface plus claire (recette ux-10)', () => {
  it('les notifications et la bannière ne volent aucun toucher destiné à la carte', () => {
    expect(css).toMatch(/\.vx-toast, \.vx-toast-go \{ pointer-events: none/);
    expect(css).toMatch(/\.vx-toast-link \{ pointer-events: auto/);
    expect(css).toMatch(/\.vx-banner\.vx-clickable\.vx-show \{ pointer-events: none/);
    expect(css).toMatch(/\.vx-banner \.vx-banner-see \{ pointer-events: auto/);
  });

  it('l’étiquette En pause vit dans la colonne des messages, pas au centre de la carte', () => {
    expect(hudSrc).toMatch(/h\('button', 'vx-paused', 'En pause, ' \+ \(isCoarse\(\) \? 'touche' : 'clique'\) \+ ' pour reprendre', this\.msgs\)/);
    expect(css).toMatch(/\.vx-msgs \.vx-paused[^{]*\{ position: static/);
  });

  it('la barre d’outil dit « Coût », « par tuile », « Départ : automatique » et « Racines N sur M »', () => {
    expect(hudSrc).toContain("'Coût'");
    expect(hudSrc).toContain("'par tuile'");
    expect(hudSrc).toContain("'automatique'");
    expect(hudSrc).toContain("' sur '");
    expect(hudSrc).not.toContain("'Rac. '");
    expect(hudSrc).not.toContain("'vx-only-phone', 'Route'");
  });

  it('le geste du conseil de défense s’affiche même quand l’objet conseil est recalculé (comparaison par id)', () => {
    expect(hudSrc).toContain('ob.id === this.advice.id');
    expect(hudSrc).toContain('this.advice.step(tl, touch)');
  });

  it('la pastille Objectifs se range pendant un assaut hors tutoriel', () => {
    expect(hudSrc).toContain("setClass(this.root, 'vx-attacking', attack && !tutorialActive(state))");
    expect(css).toMatch(/\.vx-attacking \.vx-side > \.vx-obj \{ display: none !important/);
  });

  it('le texte de l’objectif n’est plus coupé à deux lignes en portrait', () => {
    expect(css).toMatch(/\.vx-obj \.vx-obj-line, \.vx-obj\.vx-has-step \.vx-obj-line \{ display: block; -webkit-line-clamp: unset/);
    expect(css).toMatch(/\.vx-toast-short \.vx-toast-text \{ display: -webkit-box; -webkit-line-clamp: 3/);
  });

  it('l’intro ne parle de molette qu’avec une souris', () => {
    expect(hudSrc).toMatch(/isCoarse\(\) \? ' pour déplacer la vue, pince deux doigts pour zoomer\.' : ' pour déplacer la vue, molette pour zoomer\.'/);
  });

  it('la fiche d’un nodule vide explique la rétractation, et le message groupé existe', () => {
    const app = readFileSync('src/ui/app.ts', 'utf8') as string;
    expect(app).toContain('Secteur vide : il ne rapporte plus rien');
    expect(app).toContain('Plus d’arbre ni de gisement : il rétracte ses branches.');
    expect(app).toContain("'nodule-vide'");
    expect(NO_DASH.test(app.match(/Secteur vide : il ne rapporte[\s\S]{0,200}/)![0])).toBe(false);
  });

  it('le journal des nouveautés reste borné et bien formé', () => {
    expect(NOUVEAUTES.length).toBeLessThanOrEqual(6);
    expect(NOUVEAUTES[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(NO_DASH.test(JSON.stringify(NOUVEAUTES[0]))).toBe(false);
  });
});
