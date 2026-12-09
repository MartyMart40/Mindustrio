import { describe, expect, it } from 'vitest';
import {
  BUDGET_PER_MIN, CALME_MONTRES_MAX, FileAttente, FileCalme, GROUP_LEVEL, GROUP_WINDOW_MS, JOURNAL_MAX, Journal, LIFE_MAX_MS, LIFE_MIN_MS, MIN_GAP_MS, MIN_READ_MS, OBJECTIF_GAP_MS, QUEUE_MAX, QUEUE_TTL_MS, Router,
  TOAST_ABREGE_MAX, TOAST_MAX_ASSAUT, TOAST_TEXT_MAX, abregeToast, estPatient, peutAttendre, prioriteFile, reportableAuCalme, levelOf, messageLife, waveShort,
} from '../../src/ui/messages';
import type { RouteCtx } from '../../src/ui/messages';
import { PREFS, defaultPref } from '../../src/ui/confort';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));

const ctx = (o: Partial<RouteCtx> = {}): RouteCtx => ({ phone: true, banner: false, visible: 0, live: () => false, mode: 'essentiels', ...o });

describe('niveaux', () => {
  it('classe par groupe, avec suffixes', () => {
    expect(levelOf('cerveau', 'bad')).toBe('critique');
    expect(levelOf('cmd:Pas assez', 'bad')).toBe('geste');
    expect(levelOf('depart-refus:x', 'info')).toBe('geste');
    expect(levelOf('perte:epine', 'bad')).toBe('combat');
    expect(levelOf('epuisenoeud', 'info')).toBe('combat');
    expect(levelOf('coupe', 'bad')).toBe('combat');
    expect(levelOf('palier', 'good')).toBe('info');
    expect(levelOf('jonction', 'good')).toBe('geste');
    expect(levelOf('jonction-ok', 'good')).toBe('combat');
  });
  it('sans groupe : un refus est un geste, le reste une info', () => {
    expect(levelOf(undefined, 'bad')).toBe('geste');
    expect(levelOf(undefined, 'good')).toBe('info');
  });
  it('la table ne contient que les quatre niveaux', () => {
    for (const v of Object.values(GROUP_LEVEL)) expect(['critique', 'geste', 'combat', 'info']).toContain(v);
  });
});

describe('durée', () => {
  it('formule bornée', () => {
    expect(messageLife(0)).toBe(LIFE_MIN_MS);
    expect(messageLife(40)).toBe(3500 + 55 * 40);
    expect(messageLife(1000)).toBe(LIFE_MAX_MS);
  });
});

describe('budget et regroupement', () => {
  it('le 5e message info de la minute va au journal seul', () => {
    const r = new Router();
    let now = 0;
    for (let i = 0; i < BUDGET_PER_MIN; i++) {
      expect(r.decide('info', 'g' + i, now, ctx()).to).toBe('toast');
      now += MIN_GAP_MS + 100;
    }
    expect(r.decide('info', 'g9', now, ctx()).to).toBe('journal');
    // la minute suivante, le budget revient
    expect(r.decide('info', 'g10', 70000, ctx()).to).toBe('toast');
  });
  it('objectifs accomplis : une notification par fenêtre, le reste au journal', () => {
    const r = new Router();
    expect(r.decide('info', 'objectif:a', 0, ctx()).to).toBe('toast');
    expect(r.decide('info', 'objectif:b', MIN_GAP_MS + 100, ctx()).to).toBe('journal');
    expect(r.decide('info', 'objectif:c', OBJECTIF_GAP_MS - 100, ctx()).to).toBe('journal');
    expect(r.decide('info', 'objectif:d', OBJECTIF_GAP_MS + 100, ctx()).to).toBe('toast');
  });
  it('écart minimal entre deux infos', () => {
    const r = new Router();
    expect(r.decide('info', 'a', 0, ctx()).to).toBe('toast');
    expect(r.decide('info', 'b', 1000, ctx()).to).toBe('journal');
  });
  it('téléphone : une info attend si une notification ou la bannière est là', () => {
    expect(new Router().decide('info', 'a', 0, ctx({ visible: 1 })).to).toBe('journal');
    expect(new Router().decide('info', 'a', 0, ctx({ banner: true })).to).toBe('journal');
    expect(new Router().decide('info', 'a', 0, ctx({ phone: false, visible: 2 })).to).toBe('toast');
  });
  it('critique : toujours affiché, différé pendant la bannière sur téléphone', () => {
    const r = new Router();
    expect(r.decide('critique', 'cerveau', 0, ctx({ visible: 1 })).to).toBe('toast');
    expect(new Router().decide('critique', 'x', 0, ctx({ banner: true })).to).toBe('defer');
    expect(new Router().decide('critique', 'x', 0, ctx({ banner: true, phone: false })).to).toBe('toast');
  });
  it('combat : journal seul, sauf en mode Tous', () => {
    expect(new Router().decide('combat', 'coupe', 0, ctx()).to).toBe('journal');
    expect(new Router().decide('combat', 'coupe', 0, ctx({ mode: 'tous' })).to).toBe('toast');
  });
  it('même groupe encore affiché : mise à jour sur place avec compteur', () => {
    const r = new Router();
    expect(r.decide('critique', 'cerveau', 0, ctx()).to).toBe('toast');
    const m = r.decide('critique', 'cerveau', 5000, ctx({ live: () => true }));
    expect(m).toEqual({ to: 'toast', merge: true, n: 2, firstAt: 0 });
    // hors fenêtre ou disparu : nouvelle notification
    const n = r.decide('critique', 'cerveau', GROUP_WINDOW_MS + 6000, ctx({ live: () => true }));
    expect(n).toEqual({ to: 'toast', merge: false });
  });
});

describe('messages patients : conseils et hauts faits', () => {
  it('conseil et haut fait attendent au lieu d\'aller au journal, pendant la bannière', () => {
    expect(new Router().decide('info', 'conseil', 0, ctx({ banner: true })).to).toBe('defer');
    expect(new Router().decide('critique', 'haut-fait', 0, ctx({ banner: true })).to).toBe('defer');
  });
  it('un message tout juste affiché n\'est pas écrasé, puis il l\'est après la lecture minimale', () => {
    expect(new Router().decide('critique', 'haut-fait', 0, ctx({ visible: 1, youngestAge: 400 })).to).toBe('defer');
    expect(new Router().decide('info', 'conseil', 0, ctx({ visible: 1, youngestAge: MIN_READ_MS - 1 })).to).toBe('defer');
    expect(new Router().decide('info', 'conseil', 0, ctx({ visible: 1, youngestAge: MIN_READ_MS })).to).toBe('toast');
    expect(new Router().decide('critique', 'haut-fait', 0, ctx()).to).toBe('toast');
  });
  it('un message urgent passe toujours par-dessus', () => {
    expect(new Router().decide('critique', 'cerveau', 0, ctx({ visible: 1, youngestAge: 100 })).to).toBe('toast');
    expect(new Router().decide('critique', 'preavis', 0, ctx({ visible: 1, youngestAge: 100 })).to).toBe('toast');
  });
  it('un bilan ou une annonce de convoi attend aussi, sauf danger immédiat', () => {
    expect(new Router().decide('critique', 'bilan', 0, ctx({ visible: 1, youngestAge: 400 })).to).toBe('defer');
    expect(new Router().decide('critique', 'convoi:annonce', 0, ctx({ visible: 1, youngestAge: 400 })).to).toBe('defer');
    expect(new Router().decide('critique', 'boss', 0, ctx({ visible: 1, youngestAge: 400 })).to).toBe('toast');
    expect(new Router().decide('critique', 'debarque', 0, ctx({ visible: 1, youngestAge: 400 })).to).toBe('toast');
    expect(peutAttendre('critique', 'bilan')).toBe(true);
    expect(peutAttendre('info', 'palier')).toBe(false);
  });
  it('conseil hors budget et sans écart minimal', () => {
    const r = new Router();
    for (let i = 0; i < BUDGET_PER_MIN + 2; i++) expect(r.decide('info', 'conseil', i * 10, ctx()).to).toBe('toast');
  });
  it('deux conseils de suite ne fusionnent pas en un « x2 »', () => {
    const r = new Router();
    expect(r.decide('info', 'conseil', 0, ctx()).to).toBe('toast');
    expect(r.decide('info', 'conseil', 4000, ctx({ live: () => true })).to).toBe('toast');
  });
  it('ordinateur : inchangé, plusieurs notifications visibles', () => {
    expect(new Router().decide('info', 'conseil', 0, ctx({ phone: false, visible: 2, youngestAge: 10 })).to).toBe('toast');
  });
  it('reconnaît les groupes patients', () => {
    expect(estPatient('conseil')).toBe(true);
    expect(estPatient('haut-fait')).toBe(true);
    expect(estPatient('conseil:x')).toBe(true);
    expect(estPatient('cerveau')).toBe(false);
    expect(estPatient(undefined)).toBe(false);
    expect(prioriteFile('conseil')).toBeGreaterThan(prioriteFile('haut-fait'));
    expect(prioriteFile('cerveau')).toBeGreaterThan(prioriteFile('conseil'));
  });
});

describe('file d\'attente', () => {
  it('sert le plus prioritaire d\'abord, puis le plus ancien', () => {
    const f = new FileAttente<string>();
    f.push('haut', 'haut-fait', 1, 0);
    f.push('conseil A', 'conseil', 2, 100);
    f.push('conseil B', 'conseil', 2, 200);
    expect(f.take(300)).toBe('conseil A');
    expect(f.take(300)).toBe('conseil B');
    expect(f.take(300)).toBe('haut');
    expect(f.take(300)).toBeNull();
  });
  it('déborde sur le moins prioritaire et le plus ancien', () => {
    const f = new FileAttente<string>();
    f.push('h1', 'haut-fait', 1, 0);
    f.push('c1', 'conseil', 2, 10);
    f.push('c2', 'conseil', 2, 20);
    f.push('c3', 'conseil', 2, 30);
    expect(f.size()).toBe(QUEUE_MAX);
    const out: string[] = [];
    for (let m = f.take(40); m; m = f.take(40)) out.push(m);
    expect(out).toEqual(['c1', 'c2', 'c3']);
  });
  it('abandonne ce qui a trop attendu', () => {
    const f = new FileAttente<string>();
    f.push('vieux', 'conseil', 2, 0);
    f.push('frais', 'conseil', 2, QUEUE_TTL_MS);
    expect(f.take(QUEUE_TTL_MS + 1)).toBe('frais');
    expect(f.take(QUEUE_TTL_MS + 1)).toBeNull();
  });
  it('un groupe peut être retiré', () => {
    const f = new FileAttente<string>();
    f.push('a', 'cerveau', 3, 0);
    f.dropGroup('cerveau');
    expect(f.size()).toBe(0);
  });
});

describe('journal', () => {
  const inp = (text: string, group?: string, level: 'info' | 'combat' | 'critique' = 'info', scope = 'A1') => ({ text, level, kind: 'info' as const, group, tick: 100, scope });
  it('regroupe les pertes d\'un assaut avec un compteur', () => {
    const j = new Journal();
    for (let i = 0; i < 14; i++) j.add(inp('Tentacule coupé', 'coupe', 'combat'), i * 60000);
    expect(j.entries.length).toBe(1);
    expect(j.entries[0].n).toBe(14);
    j.add(inp('Tentacule coupé', 'coupe', 'combat', 'A2'), 900000);
    expect(j.entries.length).toBe(2);
  });
  it('info : regroupe dans la fenêtre, texte remplacé', () => {
    const j = new Journal();
    j.add(inp('Palier A', 'palier'), 0);
    j.add(inp('Palier B', 'palier'), 1000);
    expect(j.entries.length).toBe(1);
    expect(j.entries[0].text).toBe('Palier B');
    j.add(inp('Palier C', 'palier'), GROUP_WINDOW_MS + 5000);
    expect(j.entries.length).toBe(2);
  });
  it('plafond, non lus, pastille rouge, filtres', () => {
    const j = new Journal();
    for (let i = 0; i < JOURNAL_MAX + 20; i++) j.add(inp('m' + i, 'g' + i), i);
    expect(j.entries.length).toBe(JOURNAL_MAX);
    expect(j.entries[0].text).toBe('m' + (JOURNAL_MAX + 19));
    expect(j.unread()).toBe(JOURNAL_MAX);
    expect(j.hasRed()).toBe(false);
    j.add(inp('perte', 'perte:x', 'combat'), 999);
    expect(j.hasRed()).toBe(true);
    expect(j.filtered('pertes').length).toBe(1);
    expect(j.filtered('bonnes').length).toBe(JOURNAL_MAX - 1);
    j.markRead();
    expect(j.unread()).toBe(0);
  });
});

describe('textes', () => {
  it('bilan court', () => {
    expect(waveShort(21, { organs: 2, cuts: 14 })).toBe('Assaut 21 repoussé : 14 coupures, 2 organes perdus');
    expect(waveShort(3, { organs: 0, cuts: 0 })).toBe('Assaut 3 repoussé sans perte');
    expect(waveShort(3, { organs: 1, cuts: 1 })).toBe('Assaut 3 repoussé : 1 coupure, 1 organe perdu');
    expect(waveShort(21, { organs: 2, cuts: 14 }).length).toBeLessThanOrEqual(TOAST_TEXT_MAX);
  });
  it('préférences : libellés sans tiret long, défauts valides', () => {
    for (const p of PREFS) {
      expect(TIRET.test(p.label + p.choices.map((c) => c.label).join(''))).toBe(false);
      expect(p.choices.map((c) => c.value)).toContain(defaultPref(p.key, true));
      expect(p.choices.map((c) => c.value)).toContain(defaultPref(p.key, false));
    }
    expect(TIRET.test(waveShort(5, { organs: 1, cuts: 2 }))).toBe(false);
  });
});

describe('assaut : ce qui n’est pas urgent attend le calme', () => {
  const A = (o: Partial<RouteCtx> = {}): RouteCtx => ctx({ assaut: true, ...o });
  it('capture, adaptation, pulsion, stade, objectif, conseil et haut fait sont reportés', () => {
    for (const g of ['site-capture', 'adapt', 'pulsion', 'stade', 'palier', 'objectif:x', 'heritage']) expect(new Router().decide('info', g, 0, A()).to).toBe('calme');
    expect(new Router().decide('critique', 'conseil:adn', 0, A()).to).toBe('calme');
    expect(new Router().decide('critique', 'haut-fait', 0, A({ phone: false })).to).toBe('calme');
  });
  it('les messages critiques passent toujours', () => {
    for (const g of ['cerveau', 'boss', 'boss:annonce', 'preavis', 'debarque', 'poche', 'quota', 'bilan']) expect(new Router().decide('critique', g, 0, A()).to).toBe('toast');
    expect(new Router().decide('critique', 'cerveau', 0, A({ visible: 1, youngestAge: 50 })).to).toBe('toast');
  });
  it('le droit à l’erreur et le combat gardent leur route', () => {
    expect(new Router().decide('info', 'annule:pousse', 0, A()).to).toBe('toast');
    expect(new Router().decide('combat', 'coupe', 0, A()).to).toBe('journal');
    expect(new Router().decide('combat', 'coupe', 0, A({ mode: 'tous' })).to).toBe('toast');
  });
  it('hors assaut rien ne change', () => {
    expect(new Router().decide('info', 'site-capture', 0, ctx()).to).toBe('toast');
    expect(reportableAuCalme('critique', 'cerveau')).toBe(false);
    expect(reportableAuCalme('info', undefined)).toBe(true);
  });
  it('ordinateur : le plafond de l’assaut s’applique aux infos', () => {
    expect(TOAST_MAX_ASSAUT).toBe(2);
    expect(new Router().decide('info', 'ichor', 0, ctx({ phone: false, visible: 2, max: TOAST_MAX_ASSAUT })).to).toBe('journal');
    expect(new Router().decide('info', 'ichor', 0, ctx({ phone: false, visible: 1, max: TOAST_MAX_ASSAUT })).to).toBe('toast');
  });
});

describe('messages reportés au calme', () => {
  it('un seul par famille, le plus récent', () => {
    const f = new FileCalme<string>();
    f.push('Pulsion : faim', 'pulsion', 3, 0);
    f.push('La pulsion est passée', 'pulsion', 3, 5000);
    expect(f.size()).toBe(1);
    expect(f.vider(6000)).toEqual(['La pulsion est passée']);
    expect(f.size()).toBe(0);
  });
  it('au plus CALME_MONTRES_MAX, le plus prioritaire d’abord, les périmés jetés', () => {
    const f = new FileCalme<string>();
    f.push('haut fait', 'haut-fait', 1, 0);
    f.push('capture', 'site-capture', 3, 100);
    f.push('conseil', 'conseil:x', 2, 200);
    expect(CALME_MONTRES_MAX).toBe(2);
    expect(f.vider(1000)).toEqual(['capture', 'conseil']);
    f.push('vieux', 'a', 3, 0);
    expect(f.vider(10 * 60000)).toEqual([]);
  });
});

describe('texte abrégé', () => {
  it('un texte court reste tel quel', () => {
    expect(abregeToast('Assaut 4 repoussé sans perte')).toEqual({ court: 'Assaut 4 repoussé sans perte', abrege: false });
  });
  it('un texte long garde sa première phrase, sinon ses premiers mots, et reste sous la limite', () => {
    const long = 'Une Régie-antenne brouillera l’assaut 4 : antenne déployée, elle coupe le drapeau. Pose ton drapeau hors du cercle, puis frappe quand elle se replie, sinon tu perds tout.';
    const a = abregeToast(long);
    expect(a.abrege).toBe(true);
    expect(a.court).toBe('Une Régie-antenne brouillera l’assaut 4 : antenne déployée, elle coupe le drapeau.');
    const sans = abregeToast('mot '.repeat(80));
    expect(sans.court.length).toBeLessThanOrEqual(TOAST_ABREGE_MAX);
    expect(sans.court.endsWith('…')).toBe(true);
    expect(TIRET.test(a.court)).toBe(false);
  });
});
