import { describe, expect, it } from 'vitest';
import {
  appliquerEntrees, cleDuJeu, compresser, decoderProgression, decompresser, depuisBase64, encoderProgression, filtrerEntrees, lireEntrees, somme, versBase64,
  type Stockage,
} from '../src/ui/progression';
import { createGame, tick } from '../src/sim/sim';
import { serialize } from '../src/sim/save';

class FauxStockage implements Stockage {
  m = new Map<string, string>();
  limite = Infinity;
  get length(): number { return this.m.size; }
  key(i: number): string | null { return [...this.m.keys()][i] ?? null; }
  getItem(k: string): string | null { return this.m.get(k) ?? null; }
  setItem(k: string, v: string): void { if (this.m.size >= this.limite && !this.m.has(k)) throw new Error('quota'); this.m.set(k, v); }
  removeItem(k: string): void { this.m.delete(k); }
}

const octets = (t: string): Uint8Array => new TextEncoder().encode(t);

describe('compression LZW', () => {
  it('aller-retour sur des cas simples', () => {
    for (const t of ['', 'a', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'abababababababab', 'Voracine : é à ü 日本語 🪱', '{"a":1,"b":[1,2,3]}'.repeat(50)]) {
      const o = octets(t);
      expect(decompresser(compresser(o))).toEqual(o);
    }
  });
  it('aller-retour sur de l’aléatoire déterministe, y compris au-delà du dictionnaire plein', () => {
    let s = 12345;
    const o = new Uint8Array(400_000);
    for (let i = 0; i < o.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; o[i] = (s >>> 24) % 7 === 0 ? s >>> 24 : 65 + ((s >>> 28) & 3); }
    const c = compresser(o);
    expect(decompresser(c)).toEqual(o);
  });
  it('compresse vraiment une vraie sauvegarde', () => {
    const g = createGame(5, { difficulty: 'normal' });
    for (let i = 0; i < 300; i++) tick(g);
    const o = octets(serialize(g));
    const c = compresser(o);
    expect(c.length).toBeLessThan(o.length * 0.6);
    expect(decompresser(c)).toEqual(o);
  });
  it('refuse un flux incohérent ou trop gros sans exception', () => {
    expect(decompresser(Uint8Array.from([255, 255, 255, 255, 255]))).toBeNull();
    expect(decompresser(compresser(octets('x'.repeat(5000))), 100)).toBeNull();
  });
});

describe('base64', () => {
  it('aller-retour et refus des caractères étrangers', () => {
    const o = Uint8Array.from({ length: 300 }, (_, i) => i % 256);
    expect(depuisBase64(versBase64(o))).toEqual(o);
    expect(depuisBase64('ab$d')).toBeNull();
    expect(depuisBase64('abcde')).toBeNull();
  });
});

describe('clés et filtrage', () => {
  it('ne garde que les clés voracine.* dont la valeur est du texte', () => {
    expect(cleDuJeu('voracine.sauvegarde.v1')).toBe(true);
    expect(cleDuJeu('autre.chose')).toBe(false);
    expect(cleDuJeu('voracine.')).toBe(false);
    expect(cleDuJeu('voracine.' + 'x'.repeat(200))).toBe(false);
    expect(filtrerEntrees({ 'voracine.a': '1', 'voracine.b': 2, 'x.c': '3', 'voracine.d': null })).toEqual({ 'voracine.a': '1' });
    expect(filtrerEntrees(null)).toEqual({});
    expect(filtrerEntrees([1])).toEqual({});
  });
  it('lit le stockage en ignorant le reste', () => {
    const st = new FauxStockage();
    st.setItem('voracine.volume', '0.5'); st.setItem('ailleurs', 'non'); st.setItem('voracine.muet', '1');
    expect(lireEntrees(st)).toEqual({ 'voracine.muet': '1', 'voracine.volume': '0.5' });
  });
  it('un stockage qui lève ne casse rien', () => {
    const casse: Stockage = { length: 1, key: () => { throw new Error('x'); }, getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    expect(lireEntrees(casse)).toEqual({});
  });
});

describe('texte de progression', () => {
  const entrees = {
    'voracine.sauvegarde.v1': JSON.stringify({ a: [1, 2, 3], nom: 'Planète é' }).repeat(20),
    'voracine.hautsFaits': '{"x":1}',
    'voracine.muet': '1',
  };
  const sorted = Object.fromEntries(Object.entries(entrees).sort(([a], [b]) => (a < b ? -1 : 1)));
  const texte = encoderProgression(entrees);

  it('commence par l’en-tête de version et se décode à l’identique', () => {
    expect(texte.startsWith('VORACINE1.')).toBe(true);
    expect(texte.split('.')).toHaveLength(3);
    expect(decoderProgression(texte)).toEqual({ ok: true, entrees: sorted });
  });
  it('est stable : même progression, même texte', () => {
    expect(encoderProgression({ ...entrees })).toBe(texte);
  });
  it('encode sans les clés étrangères', () => {
    expect(encoderProgression({ ...entrees, 'autre.cle': 'secret' })).toBe(texte);
  });
  it('tolère espaces, retours à la ligne et guillemets autour', () => {
    const coupe = '"' + texte.replace(/(.{60})/g, '$1\n') + '"\n';
    expect(decoderProgression('  ' + coupe + '  ')).toEqual({ ok: true, entrees: sorted });
  });
  it('rejette le vide, le texte quelconque et le JSON nu', () => {
    for (const t of ['', '   ', 'bonjour', '{"v":1,"k":{}}', 'VORACINE1', 'VORACINE1..', 'VORACINE1.zzzzzzzz.AAAA', 'VORACINE1.00000000.@@@@']) {
      expect(decoderProgression(t).ok).toBe(false);
    }
    expect(decoderProgression(undefined as unknown as string).ok).toBe(false);
  });
  it('rejette une autre version', () => {
    const r = decoderProgression(texte.replace('VORACINE1', 'VORACINE2'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toContain('autre version');
  });
  it('rejette un texte tronqué', () => {
    for (const n of [10, 25, Math.floor(texte.length / 2), texte.length - 8, texte.length - 1]) expect(decoderProgression(texte.slice(0, n)).ok).toBe(false);
  });
  it('rejette un caractère modifié, où qu’il soit', () => {
    const [h, s, p] = texte.split('.');
    for (const i of [0, 3, Math.floor(p.length / 2), p.length - 6]) {
      const c = p[i] === 'A' ? 'B' : 'A';
      expect(decoderProgression([h, s, p.slice(0, i) + c + p.slice(i + 1)].join('.')).ok).toBe(false);
    }
    expect(decoderProgression([h, s.replace(/./, (m) => (m === '0' ? '1' : '0')), p].join('.')).ok).toBe(false);
  });
  it('rejette une charge bien formée mais fausse (somme juste, contenu invalide)', () => {
    const fabrique = (json: string): string => {
      const o = octets(json);
      return 'VORACINE1.' + somme(o) + '.' + versBase64(compresser(o));
    };
    for (const json of ['not json', '[]', 'null', '{"v":1}', '{"v":1,"k":[]}', '{"v":2,"k":{"voracine.a":"1"}}', '{"v":1,"k":{"autre":"1"}}', '{"v":1,"k":{"voracine.a":5}}', '{"v":1,"k":{}}']) {
      expect(decoderProgression(fabrique(json)).ok).toBe(false);
    }
    expect(decoderProgression(fabrique('{"v":1,"k":{"voracine.a":"1"}}')).ok).toBe(true);
  });
  it('rejette trop de clés', () => {
    const k: Record<string, string> = {};
    for (let i = 0; i < 300; i++) k['voracine.k' + i] = '1';
    const o = octets(JSON.stringify({ v: 1, k }));
    expect(decoderProgression('VORACINE1.' + somme(o) + '.' + versBase64(compresser(o))).ok).toBe(false);
  });
});

describe('écriture dans le stockage', () => {
  it('remplace tout le voracine.* et laisse le reste', () => {
    const st = new FauxStockage();
    st.setItem('voracine.ancien', 'a'); st.setItem('voracine.garde', 'vieux'); st.setItem('autre', 'z');
    expect(appliquerEntrees(st, { 'voracine.garde': 'neuf', 'voracine.nouveau': 'n' })).toBeNull();
    expect(Object.fromEntries(st.m)).toEqual({ 'voracine.garde': 'neuf', 'voracine.nouveau': 'n', autre: 'z' });
  });
  it('rétablit l’ancien état si le stockage refuse', () => {
    const st = new FauxStockage();
    st.setItem('voracine.a', '1'); st.setItem('voracine.b', '2'); st.setItem('autre', 'z');
    st.limite = 3;
    const r = appliquerEntrees(st, { 'voracine.a': 'X', 'voracine.c': 'C', 'voracine.d': 'D', 'voracine.e': 'E' });
    expect(r).toContain('Rien n’a été changé');
    expect(Object.fromEntries(st.m)).toEqual({ 'voracine.a': '1', 'voracine.b': '2', autre: 'z' });
  });
});
