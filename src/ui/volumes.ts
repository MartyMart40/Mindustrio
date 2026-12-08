/**
 * Lecture et écriture pures des réglages de son (volumes 0..1 et muet) : le stockage est passé en paramètre.
 * Clés localStorage : voracine.volume (bruitages), voracine.musique, voracine.ambiance, voracine.muet.
 */
export const CLE_MUET = 'voracine.muet';
export const CLE_VOLUME = 'voracine.volume';
export const CLE_MUSIQUE = 'voracine.musique';
export const CLE_AMBIANCE = 'voracine.ambiance';

type Lecture = Pick<Storage, 'getItem'> | null | undefined;
type Ecriture = Pick<Storage, 'setItem'> | null | undefined;

/** Ramène un volume dans 0..1 ; tout ce qui n’est pas un nombre donne `defaut`. */
export function volumeValide(v: unknown, defaut: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return defaut;
  return Math.max(0, Math.min(1, v));
}

/** Lit un volume enregistré. Absent, vide ou illisible : `defaut` (un texte vide n’est jamais lu comme 0). */
export function lireVolume(st: Lecture, cle: string, defaut: number): number {
  try {
    const raw = st ? st.getItem(cle) : null;
    if (raw === null || raw.trim() === '') return defaut;
    return volumeValide(Number(raw), defaut);
  } catch { return defaut; }
}

/** Écrit un volume. Renvoie faux si le stockage refuse. */
export function ecrireVolume(st: Ecriture, cle: string, v: number): boolean {
  try { if (!st) return false; st.setItem(cle, String(volumeValide(v, 0))); return true; } catch { return false; }
}

export function lireMuet(st: Lecture): boolean {
  try { return !!st && st.getItem(CLE_MUET) === '1'; } catch { return false; }
}

export function ecrireMuet(st: Ecriture, muet: boolean): boolean {
  try { if (!st) return false; st.setItem(CLE_MUET, muet ? '1' : '0'); return true; } catch { return false; }
}

/** Texte lu par un lecteur d’écran pour un curseur de volume. */
export const texteVolume = (v: number): string => Math.round(volumeValide(v, 0) * 100) + ' %';
