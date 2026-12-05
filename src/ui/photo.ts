/** Mode photo : cadrage de la colonie, texte du bandeau, dessin du bandeau et partage de l'image. */
import type { GameState } from '../sim/types';
import { teinter } from '../render/teintes';

export interface Boite { minX: number; minY: number; maxX: number; maxY: number }
export interface Cadre { x: number; y: number; zoom: number }

/** Zoom le plus lointain autorisé pour une photo (plus bas que celui du jeu, pour les grandes colonies). */
export const PHOTO_ZOOM_MIN = 2;
export const PHOTO_ZOOM_MAX = 32;

/** Boîte englobante (en tuiles, bords compris) d'une liste de tuiles, chacune de largeur 1. Null si la liste est vide. */
export function boiteEnglobante(tuiles: Iterable<{ x: number; y: number; r?: number }>): Boite | null {
  let b: Boite | null = null;
  for (const t of tuiles) {
    if (!Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;
    const r = t.r && t.r > 0 ? t.r : 0;
    const x0 = t.x - r, y0 = t.y - r, x1 = t.x + r + 1, y1 = t.y + r + 1;
    if (!b) b = { minX: x0, minY: y0, maxX: x1, maxY: y1 };
    else {
      if (x0 < b.minX) b.minX = x0;
      if (y0 < b.minY) b.minY = y0;
      if (x1 > b.maxX) b.maxX = x1;
      if (y1 > b.maxY) b.maxY = y1;
    }
  }
  return b;
}

/**
 * Centre et zoom (pixels par tuile) pour que la boîte, agrandie de `marge` tuiles de chaque côté,
 * tienne dans une vue de w x h pixels. Le zoom est borné ; la boîte reste centrée.
 */
export function cadrer(boite: Boite, w: number, h: number, marge: number, zoomMin = PHOTO_ZOOM_MIN, zoomMax = PHOTO_ZOOM_MAX): Cadre {
  const largeur = Math.max(1, boite.maxX - boite.minX + 2 * marge);
  const hauteur = Math.max(1, boite.maxY - boite.minY + 2 * marge);
  const zoom = Math.max(zoomMin, Math.min(zoomMax, Math.min(Math.max(1, w) / largeur, Math.max(1, h) / hauteur)));
  return { x: (boite.minX + boite.maxX) / 2, y: (boite.minY + boite.maxY) / 2, zoom };
}

/** Tuiles de la colonie : cerveau (avec son rayon), organes et segments. */
export function tuilesColonie(state: GameState): { x: number; y: number; r?: number }[] {
  const out: { x: number; y: number; r?: number }[] = [{ x: state.brain.x, y: state.brain.y, r: state.brain.r || 1 }];
  for (const o of state.organs.values()) out.push(o);
  for (const s of state.segments.values()) out.push(s);
  return out;
}

/** Marge autour de la colonie : au moins 4 tuiles, plus pour une grande colonie. */
export function margePour(boite: Boite): number {
  return Math.max(4, Math.round(Math.max(boite.maxX - boite.minX, boite.maxY - boite.minY) * 0.08));
}

/** Les deux lignes du bandeau. */
export function bandeauLignes(planete: string, stade: string, duree: string, date?: string): { titre: string; detail: string } {
  return { titre: 'Voracine', detail: planete + ' · Stade ' + stade + ' · ' + duree + (date ? ' · ' + date : '') };
}

/** Nom du fichier image, sans caractères gênants. */
export function nomFichier(planete: string): string {
  const base = planete.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return 'voracine-' + (base || 'colonie') + '.png';
}

/** Copie du canvas avec un bandeau en bas : nom du jeu, planète, stade, temps de jeu. */
export function composer(source: HTMLCanvasElement, lignes: { titre: string; detail: string }): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width; out.height = source.height;
  const g = out.getContext('2d')!;
  g.drawImage(source, 0, 0);
  const u = Math.max(10, Math.round(Math.min(out.width, out.height) / 34));
  const bh = Math.round(u * 3.4);
  g.fillStyle = 'rgba(8,10,16,0.78)';
  g.fillRect(0, out.height - bh, out.width, bh);
  g.fillStyle = teinter('#7a2a5a');
  g.fillRect(0, out.height - bh, out.width, Math.max(2, Math.round(u / 8)));
  g.textBaseline = 'alphabetic';
  g.fillStyle = teinter('#ffe2f2');
  g.font = '700 ' + Math.round(u * 1.2) + 'px system-ui, sans-serif';
  g.fillText(lignes.titre, u, out.height - bh + Math.round(u * 1.5));
  g.fillStyle = '#cfd6e4';
  g.font = Math.round(u * 0.85) + 'px system-ui, sans-serif';
  g.fillText(lignes.detail, u, out.height - bh + Math.round(u * 2.7), out.width - 2 * u);
  return out;
}

function enBlob(c: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((ok) => { try { c.toBlob((b) => ok(b), 'image/png'); } catch { ok(null); } });
}

/** Propose l'image : partage avec fichier si le navigateur le permet, sinon téléchargement. Renvoie un message pour le joueur. */
type Enregistreur = { save(r: { filename: string; data: Blob }): Promise<{ status: string }> };
let enregistreur: Promise<Enregistreur | null> | null = null;

/** Dans la visionneuse d'Artifact, un lien de téléchargement ne fait rien : on passe par sa capacité downloads. */
export function preparerEnregistreur(): Promise<Enregistreur | null> {
  if (!enregistreur) {
    const cl = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
    enregistreur = cl && typeof cl.use === 'function'
      ? cl.use('downloads').then((d) => (d as Enregistreur | null) ?? null, () => null)
      : Promise.resolve(null);
  }
  return enregistreur;
}

export async function proposer(c: HTMLCanvasElement, nom: string): Promise<string> {
  const blob = await enBlob(c);
  if (!blob) return 'Photo impossible dans ce navigateur.';
  const dl = await preparerEnregistreur();
  if (dl) {
    try {
      const r = await dl.save({ filename: nom, data: blob });
      return r.status === 'delivered' ? 'Photo envoyée.' : 'Photo enregistrée : ' + nom + '.';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'declined') return 'Photo non enregistrée.';
      if (code === 'rate_limited') return 'Une demande est déjà ouverte, réessaie dans un instant.';
      if (code === 'host_unavailable') return 'Cette appli ne peut pas enregistrer de fichier : ouvre le jeu dans un navigateur.';
      /* sinon : repli sur le partage ou le lien */
    }
  }
  const file = new File([blob], nom, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
      await nav.share({ files: [file], title: 'Voracine', text: 'Ma colonie dans Voracine' });
      return 'Photo partagée.';
    }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return 'Partage annulé.';
    /* sinon : repli sur le téléchargement */
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nom; a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'Photo téléchargée : ' + nom + '.';
}
