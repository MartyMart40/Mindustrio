/**
 * Pointeurs fantômes : sur mobile, un pointerdown peut ne jamais recevoir son pointerup (appel entrant,
 * geste système, onglet caché). Le doigt resterait compté et le toucher suivant serait pris pour un
 * pincement. Logique pure, sans DOM.
 */

/** Un pointeur sans mouvement depuis plus longtemps est considéré perdu quand un nouveau toucher arrive, en ms. */
export const POINTER_STALE_MS = 4000;

/** Identifiants des pointeurs trop vieux (dernier mouvement ou appui) à retirer. */
export function stalePointerIds(pointers: ReadonlyMap<number, { t: number }>, now: number, maxAge: number = POINTER_STALE_MS): number[] {
  const out: number[] = [];
  for (const [id, p] of pointers) if (now - p.t > maxAge) out.push(id);
  return out;
}
