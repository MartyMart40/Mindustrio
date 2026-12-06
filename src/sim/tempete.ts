/**
 * REINE DES TEMPÊTES : la méga-bibitte qui commande la météo. Elle plane lentement et une tempête locale la suit
 * (TEMPETE.rayon tuiles) : la pluie et le vent ralentissent les humains, ses éclairs sautent d'une unité à l'autre,
 * drones et barges perdent pied et tombent, les organes de défense du joueur pris dans la tempête tirent plus vite.
 * Sur ordre du joueur, son Cyclone balaie une ligne : il soulève les humains légers, les entraîne puis les projette.
 * Pendant la recharge du Cyclone (Creature.cooldown), elle encaisse moins bien.
 *
 * Météo globale : un orage en cours double ses éclairs, un blizzard les fait geler, sur le volcan ils sont rouges,
 * éclaboussent et enflamment.
 *
 * Déterministe sans toucher au tirage de la partie : les choix viennent d'un hachage du tic et des numéros d'unités.
 * Le combat (combat.ts) la déplace et appelle `tempeteTic` à chaque tic ; rien d'ici ne s'exécute sans Reine en vie.
 */
import { CREATURES, HUMANS, ORGANS, TEMPETE, biomeOf } from '../content/content';
import { hash2 } from './rng';
import type { CmdResult, Creature, GameState, Human, OrganId, TempeteEtat } from './types';
import { Terrain, TPS, tkey } from './types';
import { terrainAt } from './world';

/** La Reine des tempêtes vivante, ou undefined. */
export function reineTempete(state: GameState): Creature | undefined {
  for (const c of state.creatures.values()) if (c.hp > 0 && CREATURES[c.type].tempete === true) return c;
  return undefined;
}

/** Genre des éclairs selon le monde et la météo : 2 volcanique (rouge), 1 givré (blizzard en cours), 0 orage. */
export function genreEclair(state: GameState): number {
  if (biomeOf(state.planet ?? 1).id === 'volcan') return 2;
  const w = state.weather;
  return w !== undefined && state.tick < w.until && w.kind === 'blizzard' ? 1 : 0;
}

/** Multiplicateur de puissance des éclairs : doublé pendant un orage global. */
export function puissanceEclair(state: GameState): number {
  const w = state.weather;
  return w !== undefined && state.tick < w.until && w.kind === 'orage' ? TEMPETE.orage : 1;
}

/** Vrai tant que le Cyclone se recharge (ou tourne encore) : elle est plus vulnérable. */
export function tempeteFragile(c: Creature): boolean { return c.cooldown > 0; }

/** Secondes avant le prochain Cyclone (0 : prêt). */
export function rechargeCyclone(c: Creature): number { return Math.max(0, Math.ceil(c.cooldown / TPS)); }

/** Organes de défense dont la cadence monte dans la tempête (ceux qui tirent ou fouettent). */
let defensifs: Set<OrganId> | null = null;
function estDefensif(type: OrganId): boolean {
  if (defensifs === null) {
    defensifs = new Set<OrganId>();
    for (const k of Object.keys(ORGANS) as OrganId[]) {
      const d = ORGANS[k];
      if (d.spawn !== undefined) continue;
      if ((d.damage !== undefined && d.damage > 0 && d.range !== undefined) || d.lash !== undefined || d.lanceciel === true) defensifs.add(k);
    }
  }
  return defensifs.has(type);
}

/** Vrai si un organe de ce type profite de la tempête (sert à la fiche et au Codex). */
export function organeRecharge(type: OrganId): boolean { return estDefensif(type); }

function etat(c: Creature): TempeteEtat {
  let tp = c.tp;
  if (tp === undefined) tp = c.tp = { ecl: TEMPETE.eclair.ecart, pv: c.hp };
  return tp;
}

/** Un humain à pied peut-il se tenir sur cette tuile (sol, sans paroi) ? */
function praticable(state: GameState, x: number, y: number): boolean {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (terrainAt(state, tx, ty) !== Terrain.Sol) return false;
  const id = state.organAt.get(tkey(tx, ty));
  if (id === undefined) return true;
  const o = state.organs.get(id);
  return !(o !== undefined && ORGANS[o.type].blocks === true);
}

/** Déplace l'humain en (x, y) s'il peut s'y tenir (un volant va partout). Vrai s'il a bougé. */
function poser(state: GameState, h: Human, x: number, y: number): boolean {
  if (!HUMANS[h.type].flying && !praticable(state, x, y)) return false;
  h.x = x; h.y = y;
  return true;
}

/** Humains de la tempête encore debout, candidats aux éclairs (tampon réutilisé, vidé à la fin du tic). */
const cand: Human[] = [];

function foudroyer(state: GameState, h: Human, dmg: number, genre: number): void {
  const avant = h.hp;
  // le chasseur de colosses porte un harnais isolant : la foudre le blesse moins, il a le temps de tirer
  if (h.type === 'chasseur') dmg *= TEMPETE.resisteChasseur;
  h.hp -= dmg;
  if (genre === 1) h.gel = Math.max(h.gel ?? 0, TEMPETE.gel.tics);
  else if (genre === 2) h.brule = Math.max(h.brule ?? 0, TEMPETE.volcan.feu);
  if (avant > 0 && h.hp <= 0) state.foudroyes = (state.foudroyes ?? 0) + 1;
}

/** Un éclair et sa chaîne d'arcs sur les `n` candidats ; à défaut, sur un avant-poste de la tempête. Vrai s'il a frappé. */
function eclair(state: GameState, c: Creature, tp: TempeteEtat, n: number, mult: number, siegeMult: number): boolean {
  const E = TEMPETE.eclair;
  const genre = genreEclair(state);
  const arc = tp.arc ?? (tp.arc = { t: 0, n: 0, k: 0, p: [] });
  let dmg = E.degats * mult * puissanceEclair(state);
  if (n === 0) {
    // personne : l'éclair tombe sur la structure humaine la plus proche dans la tempête
    let best = (TEMPETE.rayon + 2) * (TEMPETE.rayon + 2), cible = null;
    for (const p of state.outposts.values()) {
      if (p.hp <= 0 || p.shielded) continue;
      const dx = p.x + 0.5 - c.x, dy = p.y + 0.5 - c.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; cible = p; }
    }
    if (cible === null) return false;
    cible.hp -= dmg * E.poste * (CREATURES[c.type].vsPost ?? 1) * siegeMult;
    arc.t = state.tick; arc.n = Math.floor(hash2(state.tick, c.id, 31) * 65536); arc.k = genre;
    arc.p.length = 0; arc.p.push(cible.x + 0.5, cible.y + 0.5);
    state.events.push({ type: 'tempeteEclair', x: cible.x + 0.5, y: cible.y + 0.5, genre, n: 1 });
    return true;
  }
  let i = Math.min(n - 1, Math.floor(hash2(state.tick, c.id, 17) * n));
  let cur: Human | undefined = cand[i];
  arc.t = state.tick; arc.n = Math.floor(hash2(state.tick, c.id, 31) * 65536); arc.k = genre;
  arc.p.length = 0;
  const x0 = cur.x, y0 = cur.y;
  let touches = 0;
  for (let k = 0; k <= E.chaine && cur !== undefined; k++) {
    foudroyer(state, cur, dmg, genre);
    arc.p.push(cur.x, cur.y);
    touches++;
    cand[i] = cand[--n];
    if (k === 0 && genre === 2) {
      // éclair volcanique : il éclabousse autour du premier impact
      const r2 = TEMPETE.volcan.rayon * TEMPETE.volcan.rayon;
      for (let j = 0; j < n; j++) {
        const o = cand[j];
        const dx = o.x - x0, dy = o.y - y0;
        if (dx * dx + dy * dy <= r2 && o.hp > 0) foudroyer(state, o, dmg * TEMPETE.volcan.part, genre);
      }
    }
    dmg *= E.perte;
    // saut vers l'unité la plus proche encore debout
    const cx = cur.x, cy = cur.y;
    let best = E.saut * E.saut;
    cur = undefined;
    for (let j = 0; j < n; j++) {
      const o = cand[j];
      if (o.hp <= 0) continue;
      const dx = o.x - cx, dy = o.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; cur = o; i = j; }
    }
  }
  state.events.push({ type: 'tempeteEclair', x: x0, y: y0, genre, n: touches });
  return true;
}

/** Le Cyclone avance d'un tic : il ronge ce qu'il recouvre, soulève les humains légers, puis les projette en se dissipant. */
function cyclone(state: GameState, tp: TempeteEtat, cy: NonNullable<TempeteEtat['cy']>, humans: Human[], mult: number): void {
  const C = TEMPETE.cyclone;
  const pas = C.vitesse / TPS;
  cy.x += cy.dx * pas; cy.y += cy.dy * pas;
  cy.t--;
  const fin = cy.t <= 0;
  const r2 = C.rayon * C.rayon;
  const cap = Math.atan2(cy.dy, cy.dx);
  for (let i = 0; i < humans.length; i++) {
    const h = humans[i];
    if (h.hp <= 0) continue;
    const dx = h.x - cy.x, dy = h.y - cy.y;
    if (dx * dx + dy * dy > r2) continue;
    const d = HUMANS[h.type];
    h.hp -= (C.dps * mult) / TPS;
    // les boss et les blindés lourds restent à terre ; un humain tenu par le Kraken lui reste
    if (d.boss === true || d.hp > C.leger || (h.pris !== undefined && h.pris > state.tick + 4)) continue;
    if (!fin) {
      const a = h.id * 2.399963 + state.tick * 0.35, r = 0.5 + (h.id % 5) * 0.4;
      poser(state, h, cy.x + Math.cos(a) * r, cy.y + Math.sin(a) * r);
      h.pris = state.tick + 3;
    } else {
      const a = cap + (hash2(h.id, state.tick, 5) - 0.5) * 2.4;
      for (let L = C.projection; L >= 1; L--) if (poser(state, h, cy.x + Math.cos(a) * L, cy.y + Math.sin(a) * L)) break;
      h.hp -= C.choc * mult;
      h.pris = state.tick + C.sonne;
    }
  }
  if (fin) {
    state.events.push({ type: 'tempeteCycloneFin', x: cy.x, y: cy.y });
    delete tp.cy;
  }
}

/**
 * Un tic de la Reine des tempêtes (appelé par le combat, avant son déplacement). `humans` : tous les humains du tic ;
 * `mult` : dégâts des créatures (évolutions) ; `siegeMult` : conquête accélérée de l'Arbre-monde.
 */
export function tempeteTic(state: GameState, c: Creature, humans: Human[], mult: number, siegeMult: number): void {
  const T = TEMPETE;
  const tp = etat(c);
  // plus vulnérable pendant la recharge du Cyclone : ce qu'elle a perdu depuis le tic précédent est aggravé
  if (c.cooldown > 0 && c.hp < tp.pv) c.hp -= (tp.pv - c.hp) * (T.cyclone.fragile - 1);
  tp.pv = c.hp;
  if (c.hp <= 0) return;
  // la tempête : pluie et vent ralentissent, les volants légers perdent pied
  const r2 = T.rayon * T.rayon;
  let n = 0;
  for (let i = 0; i < humans.length; i++) {
    const h = humans[i];
    if (h.hp <= 0) continue;
    const dx = h.x - c.x, dy = h.y - c.y;
    if (dx * dx + dy * dy > r2) continue;
    const d = HUMANS[h.type];
    if (d.boss !== true) {
      if ((h.slow ?? 0) < 3) h.slow = 3;
      if (d.flying) h.hp -= (h.maxHp * T.chute) / TPS;
    }
    if (h.hp > 0) cand[n++] = h;
  }
  if (--tp.ecl <= 0) tp.ecl = eclair(state, c, tp, n, mult, siegeMult) ? T.eclair.ecart : 10;
  cand.length = 0;
  // les organes de défense du joueur sont rechargés : deux tics de recharge de plus tous les cinq tics (cadence x1,4)
  if (state.tick % 5 < 2) {
    for (const o of state.organs.values()) {
      if (o.cooldown <= 0 || o.building !== 0) continue;
      const dx = o.x + 0.5 - c.x, dy = o.y + 0.5 - c.y;
      if (dx * dx + dy * dy > r2 || !estDefensif(o.type)) continue;
      o.cooldown--;
    }
  }
  if (tp.cy !== undefined) cyclone(state, tp, tp.cy, humans, mult);
}

/** Vérifie sans rien changer si le Cyclone peut partir vers la tuile (x, y). */
export function planCyclone(state: GameState, x: number, y: number): CmdResult {
  const c = reineTempete(state);
  if (c === undefined) return { ok: false, reason: 'Aucune Reine des tempêtes en vie.' };
  if (c.tp?.cy !== undefined) return { ok: false, reason: 'Un Cyclone balaie déjà le terrain.' };
  if (c.cooldown > 0) return { ok: false, reason: 'Le Cyclone se recharge : encore ' + rechargeCyclone(c) + ' s.' };
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, reason: 'Cible invalide.' };
  const d = Math.hypot(Math.floor(x) + 0.5 - c.x, Math.floor(y) + 0.5 - c.y);
  if (d < 1.5) return { ok: false, reason: 'Vise plus loin : le Cyclone part de la Reine dans cette direction.' };
  if (d > TEMPETE.cyclone.portee) return { ok: false, reason: 'Trop loin : vise à ' + TEMPETE.cyclone.portee + ' tuiles au plus de la Reine.' };
  return { ok: true };
}

/** Commande 'cyclone' : le tourbillon part de la Reine vers la tuile visée et balaie TEMPETE.cyclone.longueur tuiles. */
export function lancerCyclone(state: GameState, x: number, y: number): CmdResult {
  const p = planCyclone(state, x, y);
  if (!p.ok) return p;
  const c = reineTempete(state) as Creature;
  const C = TEMPETE.cyclone;
  const tx = Math.floor(x) + 0.5, ty = Math.floor(y) + 0.5;
  const d = Math.hypot(tx - c.x, ty - c.y) || 1;
  const tp = etat(c);
  tp.cy = { x: c.x, y: c.y, dx: (tx - c.x) / d, dy: (ty - c.y) / d, t: Math.round((C.longueur / C.vitesse) * TPS) };
  c.cooldown = C.recharge;
  state.events.push({ type: 'tempeteCyclone', x: c.x, y: c.y, tx: c.x + tp.cy.dx * C.longueur, ty: c.y + tp.cy.dy * C.longueur });
  return { ok: true };
}

/** Sauvegarde : vrai si l'état de la Reine est sain (sinon il est oublié et se reforme au tic suivant). */
export function tempeteSain(tp: TempeteEtat): boolean {
  if (tp === null || typeof tp !== 'object' || !Number.isFinite(tp.ecl) || !Number.isFinite(tp.pv)) return false;
  const cy = tp.cy;
  if (cy !== undefined && !(cy !== null && Number.isFinite(cy.x) && Number.isFinite(cy.y) && Number.isFinite(cy.dx) && Number.isFinite(cy.dy) && Number.isFinite(cy.t))) return false;
  const a = tp.arc;
  if (a !== undefined && !(a !== null && Number.isFinite(a.t) && Number.isFinite(a.n) && Number.isFinite(a.k) && Array.isArray(a.p) && a.p.length % 2 === 0 && a.p.length <= 64 && a.p.every((v) => Number.isFinite(v)))) return false;
  return true;
}
