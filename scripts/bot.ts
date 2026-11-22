// Joueur automatique simple, pour mesurer l'équilibrage : npx vite-node scripts/bot.ts [graine] [minutes]
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { nodeAt } from '../src/sim/world';
import { canPlaceOrgan } from '../src/sim/organs';
import { canEvolve } from '../src/sim/evolution';
import { planGrowth } from '../src/sim/tentacles';
import { NodeKind, TPS, tkey, tkeyX, tkeyY } from '../src/sim/types';
import type { GameState, OrganId } from '../src/sim/types';
import { EVOLUTIONS, ORGANS } from '../src/content/content';

const seed = Number(process.argv[2] ?? 1), minutes = Number(process.argv[3] ?? 30);
const s = createGame(seed);
const targeted = new Set<number>();

function findNode(s: GameState, kinds: NodeKind[], maxR: number) {
  let best: { x: number; y: number } | null = null, bd = Infinity;
  for (let y = -maxR; y <= maxR; y++) for (let x = -maxR; x <= maxR; x++) {
    const k = tkey(x, y);
    if (targeted.has(k) || s.segments.has(k)) continue;
    const n = nodeAt(s, x, y);
    if (!n || !kinds.includes(n.kind)) continue;
    // distance au réseau : approx par distance au segment le plus proche parmi un échantillon
    let d = x * x + y * y;
    for (const seg of s.segments.values()) { const dd = (seg.x - x) ** 2 + (seg.y - y) ** 2; if (dd < d) d = dd; }
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}
function nearestFrom(s: GameState, to: { x: number; y: number }) {
  let best = { x: 0, y: 0 }, bd = to.x * to.x + to.y * to.y;
  for (const seg of s.segments.values()) if (seg.connected) {
    const d = (seg.x - to.x) ** 2 + (seg.y - to.y) ** 2; if (d < bd) { bd = d; best = { x: seg.x, y: seg.y }; }
  }
  return best;
}
function grow(kinds: NodeKind[], r: number): boolean {
  const t = findNode(s, kinds, r); if (!t) return false;
  const from = nearestFrom(s, t);
  const p = planGrowth(s, from, t);
  if (!p.ok) return false;
  const r2 = applyCommand(s, { type: 'pousser', from, to: t });
  if (r2.ok) targeted.add(tkey(t.x, t.y));
  return r2.ok;
}
function placeOrganNear(type: OrganId): boolean {
  if (s.evo.stage < ORGANS[type].stage) return false;
  const a = s.waves.dir;
  let best: number | null = null, bs = -Infinity;
  for (const k of s.tapis) {
    const x = tkeyX(k), y = tkeyY(k);
    if (!canPlaceOrgan(s, type, x, y).ok) continue;
    const sc = (x * Math.cos(a) + y * Math.sin(a)) - Math.hypot(x, y) * 0.6;
    if (sc > bs) { bs = sc; best = k; }
  }
  if (best === null) return false;
  return applyCommand(s, { type: 'organe', organ: type, x: tkeyX(best), y: tkeyY(best) }).ok;
}
const count = (t: OrganId) => [...s.organs.values()].filter(o => o.type === t).length;

const total = minutes * 60 * TPS;
for (let i = 0; i < total && !s.gameOver; i++) {
  tick(s);
  if (i % 45 === 0) {
    for (const e of EVOLUTIONS) if (canEvolve(s, e.id).ok) { applyCommand(s, { type: 'evoluer', id: e.id }); break; }
    const def = count('epine');
    const wantDef = 2 + s.waves.number * 2;
    if (def < wantDef && s.stock.biomasse > 60) placeOrganNear('epine');
    if (s.evo.stage >= 3 && count('couveuse') < 3 && s.stock.biomasse > 200) placeOrganNear('couveuse');
    if (s.evo.stage >= 3 && count('cracheur') < s.waves.number / 3 && s.stock.methane > 20) placeOrganNear('cracheur');
    if (s.evo.stage >= 3 && count('aiguillon') < s.waves.number / 3) placeOrganNear('aiguillon');
    if (s.growth.length < 2 && s.stock.biomasse > 40) {
      const r = 20 + Math.floor(i / TPS / 60) * 6;
      if (s.stock.fer < 400) grow([NodeKind.GisementFer], r) || grow([NodeKind.Arbre], r);
      else grow([NodeKind.GisementOr, NodeKind.EventMethane, NodeKind.VeineIchor], r + 60) || grow([NodeKind.Arbre], r);
      if (s.stock.biomasse > 150) grow([NodeKind.Arbre], r);
    }
  }
  if (i % (60 * TPS) === 0) {
    const st = s.stock;
    console.log(`${String(i / TPS / 60).padStart(3)} min | stade ${s.evo.stage} | bio ${st.biomasse | 0} fer ${st.fer | 0} or ${st.or | 0} ch4 ${st.methane | 0} ichor ${st.ichor | 0} | seg ${s.segments.size} org ${s.organs.size} cre ${s.creatures.size} | assaut ${s.waves.number} ${s.waves.phase} alerte ${s.waves.alerte | 0} hum ${s.humans.size} | cerveau ${s.brain.hp | 0} | tués ${s.stats.humansKilled} mangés ${s.stats.animalsEaten}`);
  }
}
console.log(s.gameOver ? `DÉFAITE à ${(s.tick / TPS / 60).toFixed(1)} min, assaut ${s.waves.number}` : `survécu ${minutes} min, assaut ${s.waves.number}`);
