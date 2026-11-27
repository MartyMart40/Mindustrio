/**
 * Index des segments de tentacule pour le rendu : rangés par morceau de CHUNK x CHUNK tuiles,
 * avec les données dérivées du réseau (enfant principal, signature par morceau, segments coupés,
 * segments poussés par un nodule).
 *
 * Quand l'index est-il reconstruit (balayage complet de state.segments) ?
 *  - la Map des segments a changé d'identité (chargement, nouvelle partie, nouvelle planète) ;
 *  - sa taille a changé (segment créé, coupé, rétracté, mort) ;
 *  - le compteur state.stats.segmentsGrown a avancé (un segment créé dans la même image où un
 *    autre a disparu laisse la taille inchangée) ;
 *  - le rayon du cerveau a changé (il entre dans la signature des textures) ;
 *  - au plus tard toutes les FULL_EVERY images : la grosseur, l'état relié ou le parent d'un
 *    segment changent sans toucher à la taille, on les rattrape ainsi.
 * Cas courant traité sans tout reprendre : des segments seulement créés (taille et compteur de
 * pousses avancent d'autant) sont en fin de Map, on ne range que ceux-là.
 * Entre deux reconstructions, l'appartenance aux morceaux reste exacte (aucun segment créé ni
 * retiré) : les objets Segment rangés ici sont ceux de l'état, lus en direct (points de vie,
 * paquet, ventouse) à chaque image.
 */
import { CHUNK } from '../sim/types';
import type { GameState, Segment } from '../sim/types';

/** clé de morceau (même codage que les caches du renderer) */
export const segChunkKey = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);

const FULL_EVERY = 20;

/** Segments d'un morceau : clés et objets, dans l'ordre d'insertion de l'état. */
export interface SegBucket { keys: number[]; segs: Segment[] }

export class SegIndex {
  /** morceau -> segments qui y sont posés */
  readonly buckets = new Map<number, SegBucket>();
  /** segment -> son enfant « principal » (même grosseur, même état) : les chaînes se dessinent d'un trait */
  readonly primary = new Map<number, number>();
  /** signature des segments reliés par morceau (voisins compris au bord) : invalide les textures */
  readonly sigs = new Map<number, number>();
  /** segments coupés du cerveau, au dernier balayage */
  cutKeys: number[] = [];
  cutSegs: Segment[] = [];
  /** segments poussés par un nodule, au dernier balayage (nouvel ensemble à chaque balayage) */
  auto = new Set<number>();
  /** incrémenté à chaque reconstruction */
  version = 0;
  private ref: Map<number, Segment> | null = null;
  private size = -1;
  private grown = -1;
  private br = -1;
  private frame = 0;
  private last = -1000;

  /** Vide l'index (changement de partie). */
  reset(): void {
    this.buckets.clear(); this.primary.clear(); this.sigs.clear();
    this.cutKeys = []; this.cutSegs = []; this.auto = new Set();
    this.ref = null; this.size = -1; this.grown = -1; this.br = -1; this.last = -1000;
  }

  /** À appeler avant toute lecture, avec le numéro de l'image en cours. Vrai si l'index vient d'être mis à jour. */
  sync(state: GameState, br: number, frame: number): boolean {
    this.frame = frame;
    const segs = state.segments;
    const grown = state.stats ? state.stats.segmentsGrown | 0 : 0;
    const fresh = this.frame - this.last < FULL_EVERY;
    if (segs === this.ref && segs.size === this.size && grown === this.grown && br === this.br && fresh) return false;
    if (segs === this.ref && br === this.br && fresh && segs.size > this.size && grown - this.grown === segs.size - this.size) {
      // seulement des segments créés (cas courant : une pousse avance) : ils sont en fin de Map
      // (ordre d'insertion), on les ajoute sans tout reprendre
      const skip = this.size;
      this.size = segs.size; this.grown = grown;
      const sig0 = Math.round(br * 1000) + 1;
      let n = 0;
      for (const [k, s] of segs) { if (n++ < skip) continue; this.add(segs, k, s, sig0); }
      this.version++;
      return true;
    }
    this.ref = segs; this.size = segs.size; this.grown = grown; this.br = br; this.last = this.frame;
    this.rebuild(segs, br);
    this.version++;
    return true;
  }

  /** Range un segment : morceau, enfant principal de son parent, signature, listes. */
  private add(segs: Map<number, Segment>, k: number, s: Segment, sig0: number): void {
    const primary = this.primary, sigs = this.sigs;
    if (s.parent !== -1) {
      const par = segs.get(s.parent);
      if (par && par.level === s.level && par.connected === s.connected && !primary.has(s.parent)) primary.set(s.parent, k);
    }
    const ccx = Math.floor(s.x / CHUNK), ccy = Math.floor(s.y / CHUNK);
    const ck = segChunkKey(ccx, ccy);
    let b = this.buckets.get(ck);
    if (!b) { b = { keys: [], segs: [] }; this.buckets.set(ck, b); }
    b.keys.push(k); b.segs.push(s);
    if (s.connected) {
      // signature du morceau (et de ses voisins si le segment est au bord) : le cache suit le réseau
      const lx = s.x - ccx * CHUNK, ly = s.y - ccy * CHUNK;
      const h = ((Math.imul((k | 0) ^ (k >>> 16), 2654435761) >>> 0) + s.level * 977 + (s.parent & 0xffff) * 7 + sig0) >>> 0;
      sigs.set(ck, ((sigs.get(ck) ?? 0) + h) >>> 0);
      const ex = lx <= 1 ? -1 : lx >= CHUNK - 2 ? 1 : 0, ey = ly <= 1 ? -1 : ly >= CHUNK - 2 ? 1 : 0;
      if (ex) { const c2 = ck + ex * 8192; sigs.set(c2, ((sigs.get(c2) ?? 0) + h) >>> 0); }
      if (ey) { const c2 = ck + ey; sigs.set(c2, ((sigs.get(c2) ?? 0) + h) >>> 0); }
      if (ex && ey) { const c2 = ck + ex * 8192 + ey; sigs.set(c2, ((sigs.get(c2) ?? 0) + h) >>> 0); }
    } else { this.cutKeys.push(k); this.cutSegs.push(s); }
    if ((s as { auto?: boolean }).auto) this.auto.add(k);
  }

  private rebuild(segs: Map<number, Segment>, br: number): void {
    const buckets = this.buckets;
    for (const b of buckets.values()) { b.keys.length = 0; b.segs.length = 0; }
    this.primary.clear(); this.sigs.clear();
    // listes neuves : l'ancien ensemble `auto` sert à repérer les segments rétractés (bouffées)
    this.cutKeys = []; this.cutSegs = []; this.auto = new Set();
    const sig0 = Math.round(br * 1000) + 1;
    for (const [k, s] of segs) this.add(segs, k, s, sig0);
    // morceaux vidés : on les oublie
    for (const [ck, b] of buckets) if (!b.keys.length) buckets.delete(ck);
  }
}
