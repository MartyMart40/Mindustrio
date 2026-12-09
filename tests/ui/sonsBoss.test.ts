import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENEMENTS_SONORES, SIGNATURE_ARRIVEE, sonsBoss } from '../../src/ui/sonsBoss';
import { GAP_SFX } from '../../src/ui/audio';
import { categorieDe } from '../../src/ui/bruitages';
import { echelleSfx, SONS_ALERTE } from '../../src/ui/mixage';
import { AntiRafale, LimiteurParSon, maxParSon } from '../../src/ui/niveauxSfx';
import { jouerRecette } from '../../src/ui/bruitagesRecettes';
import type { Bruiteur } from '../../src/ui/bruitagesSynth';
import type { SimEvent } from '../../src/sim/types';

const NOUVEAUX = ['arriveRouleau', 'arriveGyro', 'arriveMoisson', 'arrivePhare', 'arrivePompe', 'arriveRegie', 'arrivePortique', 'portiqueBip', 'portiqueImpact', 'phareFaisceau'];

describe('aiguillage des sons de boss', () => {
  it('chaque boss d\'épreuve a sa propre signature d\'arrivée, toutes différentes', () => {
    const boss = ['rouleau', 'gyrodyne', 'moissonneuse', 'phare', 'pompe', 'regie', 'portique'] as const;
    const noms = boss.map((b) => sonsBoss({ type: 'bossArrive', boss: b, id: 1, x: 5, y: 5 }, 0, 0));
    for (const l of noms) expect(l).toHaveLength(1);
    expect(new Set(noms.map((l) => l[0].nom)).size).toBe(boss.length);
    for (const b of boss) expect(SIGNATURE_ARRIVEE[b]).toBeDefined();
  });
  it('les boss plus anciens n\'ont pas de signature (le grondement générique leur suffit)', () => {
    for (const b of ['mecha', 'croiseur', 'zeppelin'] as const) expect(sonsBoss({ type: 'bossArrive', boss: b, id: 1, x: 0, y: 0 }, 0, 0)).toEqual([]);
  });
  it('chaque moment clé joue le bon son', () => {
    const cas: Array<[SimEvent, string]> = [
      [{ type: 'rouleauSoupape', x: 1, y: 1 }, 'rouleauSifflet'],
      [{ type: 'portiqueMarque', x: 1, y: 1, n: 3 }, 'portiqueBip'],
      [{ type: 'portiqueLargue', x: 1, y: 1 }, 'portiqueImpact'],
      [{ type: 'phareTir', x: 1, y: 1, tx: 3, ty: 3 }, 'phareFaisceau'],
      [{ type: 'phareRallume', x: 1, y: 1 }, 'phareFaisceau'],
      [{ type: 'phareExtinction', x: 1, y: 1 }, 'phareExtinction'],
      [{ type: 'phareLanterne', x: 1, y: 1 }, 'phareLanterne'],
      [{ type: 'pompePlante', x: 1, y: 1 }, 'pompePlante'],
      [{ type: 'pompeAspire', x: 1, y: 1, tx: 2, ty: 2, pris: {} }, 'pompeAspire'],
      [{ type: 'pompeRend', x: 1, y: 1, rendu: {} }, 'pompeRend'],
      [{ type: 'regieRepli', x: 1, y: 1 }, 'regieRepli'],
      [{ type: 'regieAntenne', x: 1, y: 1 }, 'regieAntenne'],
      [{ type: 'moissonCoupe', x: 1, y: 1 }, 'moissonCoupe'],
      [{ type: 'moissonSurchauffe', x: 1, y: 1 }, 'moissonSurchauffe'],
      [{ type: 'gyroAlerte', x: 1, y: 1, tx: 2, ty: 2 }, 'gyroAlerte'],
      [{ type: 'gyroPasse', x: 1, y: 1 }, 'gyroRafale'],
    ];
    for (const [ev, nom] of cas) expect(sonsBoss(ev, 0, 0).map((s) => s.nom), ev.type).toEqual([nom]);
  });
  it('les événements sans son restent muets (rage, redéploiement, repart...)', () => {
    for (const ev of [{ type: 'gyroRage', x: 0, y: 0 }, { type: 'regieDeploie', x: 0, y: 0 }, { type: 'moissonVise', x: 0, y: 0, tx: 1, ty: 1 }, { type: 'bossPas', x: 0, y: 0 }] as SimEvent[]) expect(sonsBoss(ev, 0, 0)).toEqual([]);
  });
  it('hors de portée de la caméra, rien ne sonne ; la pompe s\'écoute à son tuyau (le cerveau)', () => {
    expect(sonsBoss({ type: 'portiqueLargue', x: 200, y: 0 }, 0, 0)).toEqual([]);
    expect(sonsBoss({ type: 'pompeAspire', x: 500, y: 0, tx: 5, ty: 0, pris: {} }, 0, 0)).toHaveLength(1);
    expect(sonsBoss({ type: 'pompeAspire', x: 0, y: 0, tx: 500, ty: 0, pris: {} }, 0, 0)).toEqual([]);
    expect(sonsBoss({ type: 'rouleauSoupape', x: NaN, y: 0 }, 0, 0)).toEqual([]);
  });
  it('tous les sons routés existent : intervalle, mixage discret, catégorie de monde et limite simultanée', () => {
    const noms = new Set<string>(NOUVEAUX);
    for (const t of EVENEMENTS_SONORES) {
      const l = sonsBoss({ type: t, x: 0, y: 0, tx: 0, ty: 0, n: 1, pris: {}, rendu: {} } as unknown as SimEvent, 0, 0);
      for (const s of l) { noms.add(s.nom); expect(s.vol).toBeGreaterThan(0.01); expect(s.vol).toBeLessThanOrEqual(1); }
    }
    for (const n of noms) {
      expect(GAP_SFX[n as keyof typeof GAP_SFX], n).toBeGreaterThan(0);
      expect(categorieDe(n), n).toBe('combat');
      expect(maxParSon(n), n).toBeLessThanOrEqual(2);
      expect(echelleSfx(n), n).toBeLessThan(1);
    }
    for (const n of NOUVEAUX) expect(SONS_ALERTE).not.toContain(n);
    // les signatures d'arrivée n'arrivent pas deux fois d'affilée et restent sous le grondement générique
    for (const n of NOUVEAUX.filter((x) => x.startsWith('arrive'))) { expect(GAP_SFX[n as keyof typeof GAP_SFX]).toBeGreaterThanOrEqual(GAP_SFX.alerte); expect(echelleSfx(n)).toBeLessThan(echelleSfx('boss')); }
  });
});

describe('anti-rafale des sons de boss', () => {
  it('une rafale de largages (un événement par point) ne donne que quelques impacts', () => {
    const l = new LimiteurParSon();
    let joues = 0;
    // 6 points de largage dans le même instant : l'intervalle minimal du nom en laisse passer un seul
    let dernier = -1e9;
    for (let i = 0; i < 6; i++) {
      const t = 1000 + i;
      if (t - dernier < GAP_SFX.portiqueImpact) continue;
      if (!l.libre('portiqueImpact', t)) continue;
      dernier = t; l.occuper('portiqueImpact', t + 600); joues++;
    }
    expect(joues).toBe(1);
  });
  it('le bip d\'avertissement ne se répète pas avant son intervalle', () => {
    const a = new AntiRafale((n) => ({ max: 99, fenetreMs: 1000, ecartMs: GAP_SFX[n as keyof typeof GAP_SFX] }));
    expect(a.permet('portiqueBip', 0)).toBe(true);
    expect(a.permet('portiqueBip', 500)).toBe(false);
    expect(a.permet('portiqueBip', GAP_SFX.portiqueBip)).toBe(true);
  });
});

describe('recettes : brèves, jamais en boucle', () => {
  it('chaque nouveau son se termine en moins de 1,2 s et pose des couches', () => {
    for (const n of NOUVEAUX) {
      let fin = 0, couches = 0;
      const b = {
        ton: (_t: unknown, _a: number, _b: number, d: number, _v: number, delay = 0) => { fin = Math.max(fin, d + delay); couches++; },
        bruit: (_k: unknown, _a: number, _b: number, d: number, _v: number, delay = 0) => { fin = Math.max(fin, d + delay); couches++; },
        craque: (_k: unknown, _a: number, _b: number, d: number, _v: number, delay = 0) => { fin = Math.max(fin, d + delay); couches++; },
        fm: (_a: number, _b: number, _r: number, _i: number, d: number, _v: number, delay = 0) => { fin = Math.max(fin, d + delay); couches++; },
      } as unknown as Bruiteur;
      jouerRecette(b, n, 1, { hauteur: 1, duree: 1, volume: 1, variante: 0, u: [0.5, 0.5, 0.5, 0.5] } as never, { chaine: 0, strid: 3300 });
      expect(couches, n).toBeGreaterThan(0);
      expect(fin, n).toBeLessThan(1.2);
    }
  });
});

/** noeud factice : toute méthode renvoie un autre noeud factice */
function faux(): unknown {
  const cible: Record<string, unknown> = { value: 0, length: 0, currentTime: 0 };
  return new Proxy(cible, {
    get(o, k: string) {
      if (k in o) return o[k];
      if (k === 'then') return undefined;
      if (k === 'getChannelData') return () => new Float32Array(4096);
      return () => faux();
    },
    set(o, k: string, v) { o[k] = v; return true; },
  });
}

describe('Sfx : jouer chaque son de boss', () => {
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { vi.unstubAllGlobals(); });
  function installe(st: Record<string, string>, erreurs: unknown[]): void {
    class Ctx {
      state = 'running'; currentTime = 0; sampleRate = 44100; destination = faux();
      resume(): Promise<void> { return Promise.resolve(); }
      suspend(): Promise<void> { return Promise.resolve(); }
      addEventListener(): void { /* rien */ }
      createBuffer(_c: number, n: number): unknown { return { length: n, duration: n / 44100, getChannelData: () => new Float32Array(n) }; }
      createGain(): unknown { return { gain: { value: 1, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
      createDynamicsCompressor(): unknown { return { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 }, connect() {}, disconnect() {} }; }
      createWaveShaper(): unknown { return { curve: null, oversample: 'none', connect() {}, disconnect() {} }; }
    }
    const proto = Ctx.prototype as unknown as Record<string, unknown>;
    for (const m of ['createOscillator', 'createBiquadFilter', 'createBufferSource', 'createConvolver', 'createStereoPanner', 'createAnalyser', 'createDelay', 'createConstantSource']) proto[m] = () => faux();
    vi.stubGlobal('window', { AudioContext: Ctx, localStorage: { getItem: (k: string) => st[k] ?? null, setItem: (k: string, v: string) => { st[k] = v; } }, addEventListener() {}, navigator: {} });
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('console', { ...console, error: (e: unknown) => erreurs.push(e) });
  }

  it('joue chaque nouveau son sans erreur, et rien en muet', async () => {
    const erreurs: unknown[] = [];
    installe({}, erreurs);
    const { Sfx } = await import('../../src/ui/audio');
    const s = new Sfx();
    s.unlock();
    for (const n of NOUVEAUX) s.play(n as never, 0.8);
    s.vider();
    expect(s.stats().demandes).toBe(NOUVEAUX.length);
    expect(s.stats().joues).toBeGreaterThan(0);
    s.setMuted(true);
    const avant = s.stats().demandes;
    for (const n of NOUVEAUX) s.play(n as never);
    expect(s.stats().demandes).toBe(avant);
    expect(erreurs).toEqual([]);
  });
});
