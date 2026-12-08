import { describe, expect, it } from 'vitest';
import { GROUPES_DECOUVERTE, Journal, LIFE_MAX_MS, Router, TOAST_MAX_DESKTOP, estImportant, familleGroupe, messageLife } from '../../src/ui/messages';
import type { JournalInput, RouteCtx } from '../../src/ui/messages';
import { pastillesActives, surregimeVisible } from '../../src/ui/pile';

const ctx = (o: Partial<RouteCtx> = {}): RouteCtx => ({ phone: false, banner: false, visible: 0, live: () => false, mode: 'essentiels', ...o });
const entree = (o: Partial<JournalInput>): JournalInput => ({ text: 'x', level: 'info', kind: 'info', tick: 0, scope: '', ...o });

describe('durées en temps réel', () => {
  it('la durée ne dépend que de la longueur du texte, jamais de la vitesse du jeu', () => {
    expect(messageLife.length).toBe(1);
    expect(messageLife(40)).toBe(messageLife(40));
    expect(messageLife(500)).toBe(LIFE_MAX_MS);
  });
  it('le routeur ne lit que l’horloge réelle qu’on lui donne : un message tardif repart de zéro', () => {
    const r = new Router();
    expect(r.decide('info', 'palier', 0, ctx()).to).toBe('toast');
    // 3 s réelles plus tard (au-delà de l’écart minimal), même si le jeu a avancé de 12 s à x4
    expect(r.decide('info', 'adapt', 3000, ctx()).to).toBe('toast');
  });
});

describe('familles de groupes', () => {
  it('regroupe les groupes qui disent la même chose', () => {
    expect(familleGroupe('epuisefer')).toBe('epuise');
    expect(familleGroupe('epuisepierre')).toBe('epuise');
    expect(familleGroupe('meteo:debut')).toBe('meteo');
    expect(familleGroupe('objectif:Pose un nodule')).toBe('objectif');
    expect(familleGroupe('annule:pousse')).toBe('annule');
  });
  it('laisse les autres groupes tels quels', () => {
    expect(familleGroupe('conseil:bulle-1')).toBe('conseil:bulle-1');
    expect(familleGroupe('cerveau')).toBe('cerveau');
    expect(familleGroupe(undefined)).toBeUndefined();
  });
  it('deux épuisements différents se regroupent en une seule notification', () => {
    const r = new Router();
    const c = ctx({ mode: 'tous', live: (g) => g === 'epuise' });
    expect(r.decide('combat', 'epuisefer', 0, c).to).toBe('toast');
    const second = r.decide('combat', 'epuisepierre', 1000, c);
    expect(second).toEqual({ to: 'toast', merge: true, n: 2, firstAt: 0 });
  });
});

describe('plafond de notifications simultanées', () => {
  it('ordinateur : une info de plus va au journal quand le plafond est atteint', () => {
    const r = new Router();
    expect(r.decide('info', 'palier', 0, ctx({ visible: TOAST_MAX_DESKTOP })).to).toBe('journal');
    expect(r.decide('info', 'palier', 10000, ctx({ visible: TOAST_MAX_DESKTOP - 1 })).to).toBe('toast');
  });
  it('un message critique passe quand même', () => {
    const r = new Router();
    expect(r.decide('critique', 'cerveau', 0, ctx({ visible: TOAST_MAX_DESKTOP })).to).toBe('toast');
  });
});

describe('badge du Journal : seulement l’important', () => {
  it('critique et découverte sont importants, la routine non', () => {
    expect(estImportant({ level: 'critique', group: 'boss' })).toBe(true);
    expect(estImportant({ level: 'critique', group: 'bilan' })).toBe(true);
    for (const g of GROUPES_DECOUVERTE) expect(estImportant({ level: 'info', group: g })).toBe(true);
    expect(estImportant({ level: 'info', group: 'ichor:veine' })).toBe(true);
    expect(estImportant({ level: 'info', group: 'palier' })).toBe(false);
    expect(estImportant({ level: 'info', group: 'surregime' })).toBe(false);
    expect(estImportant({ level: 'combat', group: 'perte:epine' })).toBe(false);
    expect(estImportant({ level: 'info' })).toBe(false);
  });
  it('20 infos de routine à x4 : pastille à zéro, mais elles restent lisibles', () => {
    const j = new Journal();
    for (let i = 0; i < 20; i++) j.add(entree({ text: 'info ' + i, group: 'palier:' + i }), i * 1000);
    expect(j.unreadImportant()).toBe(0);
    expect(j.unread()).toBe(20);
    expect(j.hasRedImportant()).toBe(false);
  });
  it('un boss compte et rougit, une découverte compte en vert', () => {
    const j = new Journal();
    j.add(entree({ level: 'info', group: 'ichor', kind: 'good' }), 0);
    expect(j.unreadImportant()).toBe(1);
    expect(j.hasRedImportant()).toBe(false);
    j.add(entree({ level: 'critique', group: 'boss', kind: 'bad' }), 100000);
    expect(j.unreadImportant()).toBe(2);
    expect(j.hasRedImportant()).toBe(true);
    j.markRead();
    expect(j.unreadImportant()).toBe(0);
  });
});

describe('pile de gauche', () => {
  it('Surrégime se masque quand il est refusé, reste visible quand il demande ou informe', () => {
    expect(surregimeVisible('pret')).toBe(true);
    expect(surregimeVisible('actif')).toBe(true);
    expect(surregimeVisible('recupere')).toBe(true);
    expect(surregimeVisible('refus')).toBe(false);
    expect(surregimeVisible(undefined)).toBe(false);
  });
  it('ne compte que les pastilles qui demandent quelque chose', () => {
    expect(pastillesActives({ surregime: 'refus', adaptation: 0, soucis: 0, pulsion: false })).toBe(0);
    expect(pastillesActives({ surregime: 'pret', adaptation: 2, soucis: 3, pulsion: true })).toBe(4);
  });
});
