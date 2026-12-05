/**
 * Index des segments de tentacule pour le rendu : rangés par morceau de CHUNK x CHUNK tuiles,
 * avec les données dérivées du réseau (enfant principal, signature par morceau, segments coupés,
 * segments poussés par un nodule).
 *
 * Quand l'index change-t-il ?
 *  - Mise à jour partielle (cas courant : une pousse avance, un nodule rétracte un bout) : la taille
 *    de la Map ou le compteur state.stats.segmentsGrown a bougé. Le nombre de segments retirés s'en
 *    déduit ; ils sont cherchés d'abord parmi les bouts de nodule et les segments coupés, sinon en
 *    relisant la Map pour chaque segment rangé. Les segments créés sont en fin de Map (ordre
 *    d'insertion). Seuls ceux-là sont rangés ou retirés.
 *  - Reconstruction complète :
 *    - la Map des segments a changé d'identité (chargement, nouvelle partie, nouvelle planète) ;
 *    - le rayon du cerveau a changé (il entre dans la signature des textures) ;
 *    - un segment retiré avait des enfants (coupure : ses descendants changent d'état), ou un
 *      segment créé retrouve des enfants orphelins (ils sont rebranchés) ;
 *    - les comptes ne tombent pas juste (prudence) ;
 *    - un segment visible a changé de grosseur, d'état relié ou de parent sans toucher à la taille
 *      (le rendu le signale par changed(), à l'image suivante) ;
 *    - au plus tard toutes les FULL_EVERY images, par prudence (segments hors de la vue).
 * L'appartenance aux morceaux est toujours exacte à l'image près : les objets Segment rangés ici
 * sont ceux de l'état, lus en direct (points de vie, paquet, ventouse) à chaque image.
 */
import { CHUNK, tkey, tkeyX, tkeyY } from '../sim/types';
import type { GameState, Segment } from '../sim/types';

/** clé de morceau (même codage que les caches du renderer) */
export const segChunkKey = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);

/** filet de sécurité : reconstruction complète au moins toutes les FULL_EVERY images */
const FULL_EVERY = 600;
const NB = [1, 0, -1, 0, 0, 1, 0, -1];
/** grosseur et état relié d'un segment, en un nombre */
const stateOf = (s: Segment): number => (s.level << 1) | (s.connected ? 1 : 0);

/**
 * Segments d'un morceau, dans l'ordre d'insertion de l'état : clés, objets, part de chacun dans la
 * signature (0 s'il n'était pas relié quand il a été rangé), rang d'insertion, état (grosseur et
 * relié) et parent au moment où il a été rangé (voir SegIndex.changed).
 */
export interface SegBucket { keys: number[]; segs: Segment[]; hs: number[]; seq: number[]; st: number[]; pa: number[] }

export class SegIndex {
  /** morceau -> segments qui y sont posés */
  readonly buckets = new Map<number, SegBucket>();
  /** segment -> son enfant « principal » (le premier inséré de même grosseur et même état) : les chaînes se dessinent d'un trait */
  readonly primary = new Map<number, number>();
  /** signature des segments reliés par morceau (voisins compris au bord) : invalide les textures */
  readonly sigs = new Map<number, number>();
  /** segments coupés du cerveau */
  cutKeys: number[] = [];
  cutSegs: Segment[] = [];
  /** segments poussés par un nodule (ensemble remplacé, jamais modifié, quand l'un d'eux disparaît) */
  auto = new Set<number>();
  /** incrémenté à chaque changement de l'index */
  version = 0;
  /** reconstructions complètes depuis le début (mesures) */
  fullBuilds = 0;
  private ref: Map<number, Segment> | null = null;
  private size = -1;
  private grown = -1;
  private br = -1;
  private sig0 = 1;
  private seqNext = 0;
  private last = -1000;
  private dirty = false;

  /** Vide l'index (changement de partie). */
  reset(): void {
    this.buckets.clear(); this.primary.clear(); this.sigs.clear();
    this.cutKeys = []; this.cutSegs = []; this.auto = new Set();
    this.ref = null; this.size = -1; this.grown = -1; this.br = -1; this.last = -1000; this.dirty = false;
  }

  /**
   * Vrai si le segment i du morceau b a changé de grosseur, d'état relié ou de parent depuis qu'il
   * a été rangé : le rendu le vérifie pour chaque segment visible, à chaque image, et demande alors
   * une reconstruction complète (prise en compte à l'image suivante).
   */
  changed(b: SegBucket, i: number): boolean {
    const s = b.segs[i];
    if (b.st[i] === stateOf(s) && b.pa[i] === s.parent) return false;
    this.dirty = true;
    return true;
  }

  /** À appeler avant toute lecture, avec le numéro de l'image en cours. Vrai si l'index vient de changer. */
  sync(state: GameState, br: number, frame: number): boolean {
    const segs = state.segments;
    const grown = state.stats ? state.stats.segmentsGrown | 0 : 0;
    const same = segs === this.ref && br === this.br && frame - this.last < FULL_EVERY && !this.dirty;
    if (same && segs.size === this.size && grown === this.grown) return false;
    if (!same || !this.update(segs, grown)) {
      this.ref = segs; this.br = br; this.last = frame; this.dirty = false;
      this.rebuild(segs, br);
      this.fullBuilds++;
    }
    this.size = segs.size; this.grown = grown;
    this.version++;
    return true;
  }

  /** Mise à jour partielle ; faux si elle ne suffit pas (il faut alors tout reprendre). */
  private update(segs: Map<number, Segment>, grown: number): boolean {
    const added = grown - this.grown;
    const nDel = this.size + added - segs.size;
    if (added < 0 || nDel < 0) return false;
    // 1. segments retirés : d'abord parmi les suspects habituels (bouts de nodule rétractés,
    //    segments coupés qui dépérissent), sinon en relisant la Map pour chaque segment rangé
    const gone: Segment[] = [], goneK: number[] = [], goneH: number[] = [];
    const take = (k: number, obj: Segment | null): void => {
      const s0 = obj ?? null;
      const x = s0 ? s0.x : tkeyX(k), y = s0 ? s0.y : tkeyY(k);
      const b = this.buckets.get(segChunkKey(Math.floor(x / CHUNK), Math.floor(y / CHUNK)));
      if (!b) return;
      const i = b.keys.indexOf(k);
      if (i < 0 || (obj && b.segs[i] !== obj)) return;
      gone.push(b.segs[i]); goneK.push(k); goneH.push(b.hs[i]);
      b.keys.splice(i, 1); b.segs.splice(i, 1); b.hs.splice(i, 1); b.seq.splice(i, 1); b.st.splice(i, 1); b.pa.splice(i, 1);
    };
    if (nDel > 0) {
      for (const k of this.auto) { if (gone.length >= nDel) break; if (!segs.has(k)) take(k, null); }
      for (let i = 0; i < this.cutKeys.length && gone.length < nDel; i++) if (segs.get(this.cutKeys[i]) !== this.cutSegs[i]) take(this.cutKeys[i], this.cutSegs[i]);
      if (gone.length < nDel) {
        for (const b of this.buckets.values()) {
          const ks = b.keys, ss = b.segs, hs = b.hs, qs = b.seq, st = b.st, pa = b.pa;
          let w = 0;
          for (let i = 0; i < ks.length; i++) {
            if (segs.get(ks[i]) === ss[i]) {
              if (w !== i) { ks[w] = ks[i]; ss[w] = ss[i]; hs[w] = hs[i]; qs[w] = qs[i]; st[w] = st[i]; pa[w] = pa[i]; }
              w++;
            } else { gone.push(ss[i]); goneK.push(ks[i]); goneH.push(hs[i]); }
          }
          if (w !== ks.length) { ks.length = w; ss.length = w; hs.length = w; qs.length = w; st.length = w; pa.length = w; }
        }
      }
      if (gone.length !== nDel) return false;
    }
    for (let j = 0; j < gone.length; j++) {
      const k = goneK[j], s = gone[j];
      // un segment qui avait des enfants : coupure, ses descendants changent d'état
      for (let d = 0; d < 8; d += 2) { const c = segs.get(tkey(s.x + NB[d], s.y + NB[d + 1])); if (c && c.parent === k) return false; }
      if (goneH[j]) this.addSig(s, -goneH[j]);
      if (this.auto.has(k)) { this.auto = new Set(this.auto); this.auto.delete(k); }
      this.primary.delete(k);
      if (s.parent !== -1 && this.primary.get(s.parent) === k) this.repick(segs, s.parent);
    }
    if (gone.length && this.cutKeys.length) {
      const ck: number[] = [], cs: Segment[] = [];
      for (let i = 0; i < this.cutKeys.length; i++) if (segs.get(this.cutKeys[i]) === this.cutSegs[i]) { ck.push(this.cutKeys[i]); cs.push(this.cutSegs[i]); }
      this.cutKeys = ck; this.cutSegs = cs;
    }
    // 2. segments créés : les `added` derniers de la Map (ordre d'insertion)
    if (added > 0) {
      const base = segs.size - added;
      let n = 0;
      for (const [k, s] of segs) {
        if (n++ < base) continue;
        // il retrouve des enfants orphelins : ils vont être rebranchés
        for (let d = 0; d < 8; d += 2) { const c = segs.get(tkey(s.x + NB[d], s.y + NB[d + 1])); if (c && c.parent === k) return false; }
        this.add(segs, k, s);
      }
    }
    for (const [ck, b] of this.buckets) if (!b.keys.length) this.buckets.delete(ck);
    return true;
  }

  /** Nouvel enfant principal du segment p (son ancien vient de disparaître) : le premier inséré qui convient. */
  private repick(segs: Map<number, Segment>, pk: number): void {
    const p = segs.get(pk);
    this.primary.delete(pk);
    if (!p) return;
    let best = -1, bestSeq = Infinity;
    for (let d = 0; d < 8; d += 2) {
      const ck = tkey(p.x + NB[d], p.y + NB[d + 1]);
      const c = segs.get(ck);
      if (!c || c.parent !== pk || c.level !== p.level || c.connected !== p.connected || c.aerien === true || p.aerien === true) continue;
      const b = this.buckets.get(segChunkKey(Math.floor(c.x / CHUNK), Math.floor(c.y / CHUNK)));
      if (!b) continue;
      const i = b.segs.indexOf(c);
      if (i >= 0 && b.seq[i] < bestSeq) { bestSeq = b.seq[i]; best = ck; }
    }
    if (best !== -1) this.primary.set(pk, best);
  }

  /** Ajoute h à la signature du morceau du segment (et de ses voisins s'il est au bord). */
  private addSig(s: Segment, h: number): void {
    const sigs = this.sigs;
    const ccx = Math.floor(s.x / CHUNK), ccy = Math.floor(s.y / CHUNK);
    const ck = segChunkKey(ccx, ccy);
    const lx = s.x - ccx * CHUNK, ly = s.y - ccy * CHUNK;
    sigs.set(ck, ((sigs.get(ck) ?? 0) + h) >>> 0);
    const ex = lx <= 1 ? -1 : lx >= CHUNK - 2 ? 1 : 0, ey = ly <= 1 ? -1 : ly >= CHUNK - 2 ? 1 : 0;
    if (ex) { const c2 = ck + ex * 8192; sigs.set(c2, ((sigs.get(c2) ?? 0) + h) >>> 0); }
    if (ey) { const c2 = ck + ey; sigs.set(c2, ((sigs.get(c2) ?? 0) + h) >>> 0); }
    if (ex && ey) { const c2 = ck + ex * 8192 + ey; sigs.set(c2, ((sigs.get(c2) ?? 0) + h) >>> 0); }
  }

  /** Range un segment : morceau, enfant principal de son parent, signature, listes. */
  private add(segs: Map<number, Segment>, k: number, s: Segment): void {
    const primary = this.primary;
    if (s.parent !== -1) {
      const par = segs.get(s.parent);
      // (les lianes aériennes ne sont jamais dans une chaîne de texture : elles se dessinent à part, voir pontAerien.ts)
      if (par && par.level === s.level && par.connected === s.connected && !primary.has(s.parent) && s.aerien !== true && par.aerien !== true) primary.set(s.parent, k);
    }
    const ck = segChunkKey(Math.floor(s.x / CHUNK), Math.floor(s.y / CHUNK));
    let b = this.buckets.get(ck);
    if (!b) { b = { keys: [], segs: [], hs: [], seq: [], st: [], pa: [] }; this.buckets.set(ck, b); }
    let h = 0;
    if (s.aerien === true) { /* ni signature de texture, ni segment coupé gris : la liane est dessinée à chaque image */ }
    else if (s.connected) {
      // part du segment dans la signature : le cache des textures suit le réseau
      h = (((Math.imul((k | 0) ^ (k >>> 16), 2654435761) >>> 0) + s.level * 977 + (s.parent & 0xffff) * 7 + this.sig0) >>> 0) || 1;
      this.addSig(s, h);
    } else { this.cutKeys.push(k); this.cutSegs.push(s); }
    b.keys.push(k); b.segs.push(s); b.hs.push(h); b.seq.push(this.seqNext++); b.st.push(stateOf(s)); b.pa.push(s.parent);
    if ((s as { auto?: boolean }).auto) this.auto.add(k);
  }

  private rebuild(segs: Map<number, Segment>, br: number): void {
    this.buckets.clear();
    this.primary.clear(); this.sigs.clear();
    // listes neuves : l'ancien ensemble `auto` sert à repérer les segments rétractés (bouffées)
    this.cutKeys = []; this.cutSegs = []; this.auto = new Set();
    this.sig0 = Math.round(br * 1000) + 1;
    this.seqNext = 0;
    for (const [k, s] of segs) this.add(segs, k, s);
  }
}
