import { describe, expect, it } from 'vitest';
import { PREFS, defautPour, ecrireChoix, lireChoix, type ContexteSysteme } from '../src/ui/confort';
import {
  CLE_AMBIANCE, CLE_MUET, CLE_MUSIQUE, CLE_VOLUME, ecrireMuet, ecrireVolume, lireMuet, lireVolume, texteVolume, volumeValide,
} from '../src/ui/volumes';
import { appliquerEntrees, decoderProgression, encoderProgression, lireEntrees, type Stockage } from '../src/ui/progression';

class Faux implements Stockage {
  m = new Map<string, string>();
  get length(): number { return this.m.size; }
  key(i: number): string | null { return [...this.m.keys()][i] ?? null; }
  getItem(k: string): string | null { return this.m.get(k) ?? null; }
  setItem(k: string, v: string): void { this.m.set(k, v); }
  removeItem(k: string): void { this.m.delete(k); }
}
const Casse = { getItem: (): string | null => { throw new Error('bloqué'); }, setItem: (): void => { throw new Error('bloqué'); } };

const SOURIS: ContexteSysteme = { coarse: false, reduit: false, contraste: false };

describe('préférences de confort : table', () => {
  it('clés uniques, défauts valides, au moins deux choix', () => {
    const cles = PREFS.map((p) => p.key);
    expect(new Set(cles).size).toBe(cles.length);
    for (const p of PREFS) {
      expect(p.choices.length).toBeGreaterThanOrEqual(2);
      expect(p.choices.some((c) => c.value === p.defTouch)).toBe(true);
      expect(p.choices.some((c) => c.value === p.defMouse)).toBe(true);
      expect(new Set(p.choices.map((c) => c.value)).size).toBe(p.choices.length);
    }
  });
  it('pas de tiret quadratin ni demi-cadratin dans les libellés', () => {
    for (const p of PREFS) for (const t of [p.label, ...p.choices.map((c) => c.label)]) expect(t).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('préférences de confort : lecture et écriture', () => {
  it('écrit puis relit chaque choix de chaque préférence', () => {
    for (const p of PREFS) for (const c of p.choices) {
      const st = new Faux();
      expect(ecrireChoix(st, p.key, c.value)).toBe(true);
      expect(st.getItem('voracine.confort.' + p.key)).toBe(c.value);
      expect(lireChoix(st, p.key, SOURIS)).toBe(c.value);
    }
  });
  it('refuse une clé ou un choix inconnu sans rien écrire', () => {
    const st = new Faux();
    expect(ecrireChoix(st, 'inconnue', 'oui')).toBe(false);
    expect(ecrireChoix(st, 'couleurs', 'fluo')).toBe(false);
    expect(st.length).toBe(0);
  });
  it('une valeur abîmée dans le stockage redonne le défaut', () => {
    const st = new Faux();
    st.setItem('voracine.confort.couleurs', 'n’importe quoi');
    expect(lireChoix(st, 'couleurs', SOURIS)).toBe('normales');
  });
  it('un stockage qui lève ou absent : défaut, écriture refusée sans exception', () => {
    expect(lireChoix(Casse, 'effets', SOURIS)).toBe('complets');
    expect(lireChoix(null, 'effets', SOURIS)).toBe('complets');
    expect(ecrireChoix(Casse, 'effets', 'reduits')).toBe(false);
    expect(ecrireChoix(undefined, 'effets', 'reduits')).toBe(false);
  });
});

describe('préférences de confort : valeurs par défaut du système', () => {
  it('prefers-reduced-motion : effets réduits et sans secousses', () => {
    const ctx = { ...SOURIS, reduit: true };
    expect(defautPour('effets', ctx)).toBe('reduits');
    expect(defautPour('secousses', ctx)).toBe('non');
    expect(lireChoix(new Faux(), 'effets', ctx)).toBe('reduits');
  });
  it('prefers-contrast : couleurs en contraste élevé', () => {
    const ctx = { ...SOURIS, contraste: true };
    expect(defautPour('couleurs', ctx)).toBe('contraste');
    expect(lireChoix(new Faux(), 'couleurs', ctx)).toBe('contraste');
    expect(defautPour('couleurs', SOURIS)).toBe('normales');
  });
  it('le choix du joueur l’emporte sur le système, y compris pour revenir à Normales', () => {
    const st = new Faux();
    ecrireChoix(st, 'couleurs', 'normales');
    ecrireChoix(st, 'effets', 'complets');
    const ctx = { coarse: false, reduit: true, contraste: true };
    expect(lireChoix(st, 'couleurs', ctx)).toBe('normales');
    expect(lireChoix(st, 'effets', ctx)).toBe('complets');
  });
  it('au doigt et à la souris les défauts diffèrent là où la table le dit', () => {
    expect(defautPour('rapide', { ...SOURIS, coarse: true })).toBe('oui');
    expect(defautPour('rapide', SOURIS)).toBe('non');
  });
});

describe('réglages de son', () => {
  it('volumeValide borne et rejette ce qui n’est pas un nombre', () => {
    expect(volumeValide(0.5, 1)).toBe(0.5);
    expect(volumeValide(-3, 1)).toBe(0);
    expect(volumeValide(7, 0)).toBe(1);
    expect(volumeValide(NaN, 0.4)).toBe(0.4);
    expect(volumeValide('0,5', 0.4)).toBe(0.4);
    expect(volumeValide(undefined, 0.4)).toBe(0.4);
  });
  it('lit un volume : absent, vide ou illisible donne le défaut, zéro reste zéro', () => {
    const st = new Faux();
    expect(lireVolume(st, CLE_MUSIQUE, 0.6)).toBe(0.6);
    st.setItem(CLE_MUSIQUE, '');
    expect(lireVolume(st, CLE_MUSIQUE, 0.6)).toBe(0.6);
    st.setItem(CLE_MUSIQUE, 'abc');
    expect(lireVolume(st, CLE_MUSIQUE, 0.6)).toBe(0.6);
    st.setItem(CLE_MUSIQUE, '0');
    expect(lireVolume(st, CLE_MUSIQUE, 0.6)).toBe(0);
    st.setItem(CLE_MUSIQUE, '1.8');
    expect(lireVolume(st, CLE_MUSIQUE, 0.6)).toBe(1);
    expect(lireVolume(Casse, CLE_MUSIQUE, 0.6)).toBe(0.6);
    expect(lireVolume(null, CLE_MUSIQUE, 0.6)).toBe(0.6);
  });
  it('aller-retour des trois volumes et du muet', () => {
    const st = new Faux();
    expect(ecrireVolume(st, CLE_VOLUME, 0.25)).toBe(true);
    expect(ecrireVolume(st, CLE_MUSIQUE, 0)).toBe(true);
    expect(ecrireVolume(st, CLE_AMBIANCE, 0.9)).toBe(true);
    expect(lireVolume(st, CLE_VOLUME, 0.7)).toBe(0.25);
    expect(lireVolume(st, CLE_MUSIQUE, 0.6)).toBe(0);
    expect(lireVolume(st, CLE_AMBIANCE, 0.4)).toBe(0.9);
    expect(lireMuet(st)).toBe(false);
    expect(ecrireMuet(st, true)).toBe(true);
    expect(st.getItem(CLE_MUET)).toBe('1');
    expect(lireMuet(st)).toBe(true);
    ecrireMuet(st, false);
    expect(lireMuet(st)).toBe(false);
    expect(ecrireVolume(Casse, CLE_VOLUME, 0.5)).toBe(false);
    expect(ecrireMuet(Casse, true)).toBe(false);
  });
  it('texteVolume : pourcentage lu par le lecteur d’écran', () => {
    expect(texteVolume(0.25)).toBe('25 %');
    expect(texteVolume(2)).toBe('100 %');
  });
});

describe('réglages et « Copier ma progression »', () => {
  it('tous les réglages sont dans le texte et réapparaissent après import', () => {
    const src = new Faux();
    for (const p of PREFS) ecrireChoix(src, p.key, p.choices[p.choices.length - 1].value);
    ecrireVolume(src, CLE_VOLUME, 0.25); ecrireVolume(src, CLE_MUSIQUE, 0); ecrireVolume(src, CLE_AMBIANCE, 0.9); ecrireMuet(src, true);
    src.setItem('voracine.voirObjectifs', '0');
    src.setItem('voracine.voirAssaut', '1');
    src.setItem('voracine.vibre', '0');
    const texte = encoderProgression(lireEntrees(src));
    const r = decoderProgression(texte);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const dst = new Faux();
    dst.setItem('voracine.confort.couleurs', 'daltonisme'); // ancien réglage de l’autre appareil : remplacé
    expect(appliquerEntrees(dst, r.entrees)).toBeNull();
    for (const p of PREFS) expect(lireChoix(dst, p.key, SOURIS)).toBe(p.choices[p.choices.length - 1].value);
    expect(lireVolume(dst, CLE_VOLUME, 0.7)).toBe(0.25);
    expect(lireVolume(dst, CLE_MUSIQUE, 0.6)).toBe(0);
    expect(lireVolume(dst, CLE_AMBIANCE, 0.4)).toBe(0.9);
    expect(lireMuet(dst)).toBe(true);
    expect(dst.getItem('voracine.voirObjectifs')).toBe('0');
    expect(dst.getItem('voracine.voirAssaut')).toBe('1');
    expect(dst.getItem('voracine.vibre')).toBe('0');
  });
});
