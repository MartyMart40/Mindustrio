/**
 * Garder sa progression en changeant d’appareil : toutes les clés localStorage « voracine.* » sont réunies dans un texte
 * compact (JSON, compression LZW, base64) précédé d’un en-tête de version et d’une somme de contrôle.
 * Tout ici est pur (le stockage est passé en paramètre) pour être testé sans navigateur.
 *
 * Format : VORACINE1.<somme sur 8 chiffres hexadécimaux>.<base64 de la charge compressée>
 * La somme (FNV-1a 32 bits) porte sur le JSON décompressé : elle attrape une copie tronquée ou abîmée, où que soit l’altération.
 */

export const PREFIXE_CLES = 'voracine.';
export const EN_TETE = 'VORACINE1';
export const VERSION_CHARGE = 1;
/** bornes qui évitent qu’un texte hostile ou énorme ne fige la page */
export const MAX_TEXTE = 40_000_000;
export const MAX_JSON = 32_000_000;
export const MAX_CLES = 200;
export const MAX_LONG_CLE = 120;

/** Stockage minimal (un sous-ensemble de Storage) pour passer un faux dans les tests. */
export interface Stockage {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export type Entrees = Record<string, string>;
export type Decodage = { ok: true; entrees: Entrees } | { ok: false; raison: string };

/** Une clé fait partie de la progression si elle est du jeu et d’une longueur raisonnable. */
export const cleDuJeu = (k: unknown): k is string => typeof k === 'string' && k.startsWith(PREFIXE_CLES) && k.length > PREFIXE_CLES.length && k.length <= MAX_LONG_CLE;

/** Garde seulement les clés du jeu, valeurs en texte, sans toucher à l’original. L’ordre est trié : même progression, même texte. */
export function filtrerEntrees(brut: unknown): Entrees {
  const out: Entrees = {};
  if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) return out;
  const o = brut as Record<string, unknown>;
  for (const k of Object.keys(o).sort()) if (cleDuJeu(k) && typeof o[k] === 'string') out[k] = o[k] as string;
  return out;
}

/** Les entrées « voracine.* » du stockage. Un stockage qui lève donne ce qu’on a pu lire. */
export function lireEntrees(st: Stockage): Entrees {
  const brut: Record<string, string> = {};
  try {
    for (let i = 0; i < st.length; i++) {
      const k = st.key(i);
      if (k === null || !cleDuJeu(k)) continue;
      const v = st.getItem(k);
      if (typeof v === 'string') brut[k] = v;
    }
  } catch { /* stockage indisponible : on garde le début */ }
  return filtrerEntrees(brut);
}

// ------------------------------------------------------------ somme de contrôle

export function somme(octets: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < octets.length; i++) { h ^= octets[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// ------------------------------------------------------------ compression LZW à largeur de code variable

const RAZ = 65536 - 256; // nombre de codes émis avant de repartir d’un dictionnaire vide (codes de 16 bits au plus)
const largeur = (k: number): number => 32 - Math.clz32(255 + k); // bits pour le plus grand code possible au k-ième code

export function compresser(src: Uint8Array): Uint8Array {
  const out: number[] = [];
  let acc = 0, nb = 0;
  const emettre = (code: number, w: number): void => {
    acc |= code << nb; nb += w; // w + nb reste sous 31 bits
    while (nb >= 8) { out.push(acc & 255); acc >>>= 8; nb -= 8; }
  };
  const dico = new Map<number, number>();
  let D = 256, k = 0, w = -1;
  for (let i = 0; i < src.length; i++) {
    const b = src[i];
    if (w < 0) { w = b; continue; }
    const cle = w * 256 + b;
    const t = dico.get(cle);
    if (t !== undefined) { w = t; continue; }
    emettre(w, largeur(k));
    dico.set(cle, D++); k++;
    if (k === RAZ) { dico.clear(); D = 256; k = 0; }
    w = b;
  }
  if (w >= 0) emettre(w, largeur(k));
  if (nb > 0) out.push(acc & 255);
  return Uint8Array.from(out);
}

/** Décompresse ; renvoie null si le flux est incohérent ou dépasse `max` octets. */
export function decompresser(src: Uint8Array, max = MAX_JSON): Uint8Array | null {
  let out = new Uint8Array(Math.min(Math.max(src.length * 4, 1024), max));
  let n = 0;
  const prefixe: number[] = [], suffixe: number[] = [], longueur: number[] = [], premier: number[] = [];
  const lon = (c: number): number => (c < 256 ? 1 : longueur[c - 256]);
  const prem = (c: number): number => (c < 256 ? c : premier[c - 256]);
  const ecrire = (c: number): boolean => {
    const l = lon(c);
    if (n + l > max) return false;
    if (n + l > out.length) { const g = new Uint8Array(Math.min(Math.max(out.length * 2, n + l), max)); g.set(out.subarray(0, n)); out = g; }
    let p = n + l - 1, x = c;
    while (x >= 256) { out[p--] = suffixe[x - 256]; x = prefixe[x - 256]; }
    out[p] = x;
    n += l;
    return true;
  };
  let D = 256, k = 0, prec = -1, acc = 0, nb = 0, pos = 0;
  for (;;) {
    const w = largeur(k);
    while (nb < w && pos < src.length) { acc |= src[pos++] << nb; nb += 8; }
    if (nb < w) break; // il ne reste que le bourrage de fin
    const code = acc & ((1 << w) - 1);
    acc >>>= w; nb -= w;
    if (prec < 0) {
      if (code > 255) return null;
      if (!ecrire(code)) return null;
    } else {
      if (code > D) return null;
      const f = prem(code < D ? code : prec);
      prefixe.push(prec); suffixe.push(f); longueur.push(lon(prec) + 1); premier.push(prem(prec));
      D++;
      if (!ecrire(code)) return null;
    }
    prec = code; k++;
    if (k === RAZ) { D = 256; k = 0; prec = -1; prefixe.length = 0; suffixe.length = 0; longueur.length = 0; premier.length = 0; }
  }
  return out.slice(0, n);
}

// ------------------------------------------------------------ base64

export function versBase64(o: Uint8Array): string {
  let s = '';
  for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000));
  return btoa(s);
}

export function depuisBase64(t: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t) || t.length % 4 === 1) return null;
  try {
    const s = atob(t);
    const o = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
    return o;
  } catch { return null; }
}

// ------------------------------------------------------------ encodage et décodage du texte de progression

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

/** Le texte à copier pour ces entrées (seules les clés du jeu sont gardées). */
export function encoderProgression(entrees: Entrees): string {
  const json = JSON.stringify({ v: VERSION_CHARGE, k: filtrerEntrees(entrees) });
  const octets = enc.encode(json);
  return EN_TETE + '.' + somme(octets) + '.' + versBase64(compresser(octets));
}

export const MESSAGE_ABIME = 'Ce texte n’est pas une progression valide. Colle le texte entier produit par « Copier ma progression », sans rien ajouter ni couper.';

/** Lit un texte de progression : en-tête, somme, JSON, forme des clés. Ne renvoie jamais d’exception. */
export function decoderProgression(texte: string): Decodage {
  const ko = (raison: string): Decodage => ({ ok: false, raison });
  try {
    if (typeof texte !== 'string') return ko(MESSAGE_ABIME);
    // le texte peut avoir été coupé en lignes, entouré de guillemets ou d’espaces
    const t = texte.replace(/[\s"'«»“”]/g, '');
    if (t.length === 0) return ko('Colle d’abord le texte de ta progression.');
    if (t.length > MAX_TEXTE) return ko('Ce texte est beaucoup trop long pour être une progression.');
    const parts = t.split('.');
    if (parts.length !== 3 || !parts[0].startsWith('VORACINE')) return ko(MESSAGE_ABIME);
    if (parts[0] !== EN_TETE) return ko('Ce texte vient d’une autre version de la sauvegarde (' + parts[0].slice(0, 12) + '). Ouvre le jeu à jour sur l’appareil d’origine et copie de nouveau.');
    if (!/^[0-9a-f]{8}$/.test(parts[1])) return ko(MESSAGE_ABIME);
    const comp = depuisBase64(parts[2]);
    if (!comp || comp.length === 0) return ko(MESSAGE_ABIME);
    const octets = decompresser(comp);
    if (!octets) return ko(MESSAGE_ABIME);
    if (somme(octets) !== parts[1]) return ko('Le texte est incomplet ou abîmé (la somme de contrôle ne correspond pas). Recopie-le en entier.');
    let obj: unknown;
    try { obj = JSON.parse(dec.decode(octets)); } catch { return ko(MESSAGE_ABIME); }
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return ko(MESSAGE_ABIME);
    const o = obj as { v?: unknown; k?: unknown };
    if (o.v !== VERSION_CHARGE) return ko('Ce texte vient d’une autre version de la sauvegarde. Ouvre le jeu à jour sur l’appareil d’origine et copie de nouveau.');
    if (typeof o.k !== 'object' || o.k === null || Array.isArray(o.k)) return ko(MESSAGE_ABIME);
    const brut = o.k as Record<string, unknown>;
    const cles = Object.keys(brut);
    if (cles.length > MAX_CLES) return ko(MESSAGE_ABIME);
    // une clé étrangère ou une valeur qui n’est pas du texte : le texte entier est refusé plutôt que trié en silence
    for (const c of cles) if (!cleDuJeu(c) || typeof brut[c] !== 'string') return ko(MESSAGE_ABIME);
    const entrees = filtrerEntrees(brut);
    if (Object.keys(entrees).length === 0) return ko('Ce texte ne contient aucune progression.');
    return { ok: true, entrees };
  } catch { return ko(MESSAGE_ABIME); }
}

// ------------------------------------------------------------ écriture dans le stockage

/**
 * Remplace toutes les clés « voracine.* » du stockage par `entrees`. Si une écriture échoue (stockage plein), l’ancien état
 * est rétabli et la raison est renvoyée : on ne reste jamais avec une progression à moitié importée.
 */
export function appliquerEntrees(st: Stockage, entrees: Entrees): string | null {
  const ancien = lireEntrees(st);
  const restaurer = (): void => {
    try {
      for (const k of Object.keys(lireEntrees(st))) if (!(k in ancien)) st.removeItem(k);
      for (const [k, v] of Object.entries(ancien)) st.setItem(k, v);
    } catch { /* au pire l’ancien état reste en partie */ }
  };
  try {
    for (const k of Object.keys(ancien)) if (!(k in entrees)) st.removeItem(k);
    for (const [k, v] of Object.entries(entrees)) st.setItem(k, v);
    return null;
  } catch {
    restaurer();
    return 'Le navigateur a refusé d’écrire la progression (stockage plein ou bloqué). Rien n’a été changé.';
  }
}

// ------------------------------------------------------------ garde d’écriture pendant l’import

let ecrituresGelees = false;
/** Pendant l’import puis le rechargement, la partie en mémoire ne doit plus réécrire par-dessus la progression importée. */
export function geler(): void { ecrituresGelees = true; }
/** Pour annuler un gel quand l’import a échoué avant d’écrire quoi que ce soit. */
export function degeler(): void { ecrituresGelees = false; }
export const gele = (): boolean => ecrituresGelees;
