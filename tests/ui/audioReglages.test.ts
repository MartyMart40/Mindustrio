import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** noeud factice : toute méthode renvoie un autre noeud factice, toute propriété est modifiable */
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

interface Etat { contextes: number; cibles: Array<{ param: unknown; v: number }> }

function installe(stockage: Record<string, string> = {}): Etat {
  const etat: Etat = { contextes: 0, cibles: [] };
  class FauxContexte {
    state = 'running';
    currentTime = 0;
    sampleRate = 44100;
    destination = faux();
    constructor() { etat.contextes++; }
    resume(): Promise<void> { return Promise.resolve(); }
    suspend(): Promise<void> { return Promise.resolve(); }
    addEventListener(): void { /* rien */ }
    createBuffer(c: number, n: number): unknown { return { length: n, numberOfChannels: c, duration: n / 44100, getChannelData: () => new Float32Array(n) }; }
    createGain(): unknown {
      return {
        gain: { value: 1, setTargetAtTime(this: unknown, v: number) { etat.cibles.push({ param: this, v }); }, setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
        connect() {}, disconnect() {},
      };
    }
    createDynamicsCompressor(): unknown { return { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 }, connect() {}, disconnect() {} }; }
    createWaveShaper(): unknown { return { curve: null, oversample: 'none', connect() {}, disconnect() {} }; }
  }
  const proto = FauxContexte.prototype as unknown as Record<string, unknown>;
  for (const m of ['createOscillator', 'createBiquadFilter', 'createBufferSource', 'createConvolver', 'createStereoPanner', 'createAnalyser', 'createDelay', 'createConstantSource']) proto[m] = () => faux();
  const win = {
    AudioContext: FauxContexte,
    localStorage: { getItem: (k: string) => stockage[k] ?? null, setItem: (k: string, v: string) => { stockage[k] = v; } },
    addEventListener() {},
    navigator: {},
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', {});
  return etat;
}

/** dernière cible demandée au gain maître */
function derniere(etat: Etat, s: unknown): number | undefined {
  const sortie = (s as AvecSortie).out.gain;
  return etat.cibles.filter((c) => c.param === sortie).at(-1)?.v;
}

type AvecSortie = { out: { gain: { value: number } } };

describe('son : réglages et contexte audio', () => {
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('ne crée aucun AudioContext avant un geste du joueur', async () => {
    const etat = installe();
    const { Sfx } = await import('../../src/ui/audio');
    const s = new Sfx();
    s.play('tir'); s.playMonde('explosion', 1, 1); s.setTension(0.5); s.setBiome('desert'); s.setMuted(false); s.setVolume(0.4);
    s.vider();
    expect(etat.contextes).toBe(0);
    s.unlock();
    expect(etat.contextes).toBe(1);
    s.unlock();
    expect(etat.contextes).toBe(1);
  });

  it('le volume général règle le gain maître et se garde', async () => {
    const st: Record<string, string> = {};
    const etat = installe(st);
    const { Sfx } = await import('../../src/ui/audio');
    const s = new Sfx();
    s.unlock();
    expect((s as unknown as AvecSortie).out.gain.value).toBeCloseTo(0.6 * 0.7, 6);
    s.setVolume(0.3);
    expect(derniere(etat, s)).toBeCloseTo(0.18, 6);
    expect(st['voracine.volume']).toBe('0.3');
    s.setVolume(0);
    expect(derniere(etat, s)).toBe(0);
    s.setVolume(5);
    expect(s.volume).toBe(1);
  });

  it('la coupure du son met le gain maître à zéro, se garde et se lève', async () => {
    const st: Record<string, string> = {};
    const etat = installe(st);
    const { Sfx } = await import('../../src/ui/audio');
    const s = new Sfx();
    s.unlock();
    s.setMuted(true);
    expect(s.muted).toBe(true);
    expect(derniere(etat, s)).toBe(0);
    expect(st['voracine.muet']).toBe('1');
    s.play('tir');
    expect(s.stats().demandes).toBe(0);
    s.setMuted(false);
    expect(derniere(etat, s)).toBeGreaterThan(0);
    expect(st['voracine.muet']).toBe('0');
    s.play('tir');
    expect(s.stats().demandes).toBe(1);
  });

  it('relit le muet et le volume enregistrés au démarrage', async () => {
    installe({ 'voracine.muet': '1', 'voracine.volume': '0.25' });
    const { Sfx } = await import('../../src/ui/audio');
    const s = new Sfx();
    expect(s.muted).toBe(true);
    expect(s.volume).toBe(0.25);
    s.unlock();
    expect((s as unknown as AvecSortie).out.gain.value).toBe(0);
  });
});
