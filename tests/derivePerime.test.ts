// Dérivé périmé en fin de tic : une coupe tardive (combat) ne doit pas laisser tapis et connexion en retard,
// sinon commandes et interface voient autre chose qu'une sauvegarde rechargée (divergence du fuzz, graine 1).
import { expect, it } from 'vitest';
import { spawnHuman } from '../src/sim/combat';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/save';

it('après un tic qui coupe un tentacule, le dérivé est frais : même tapis et connexions qu après rechargement', () => {
  const s = createGame(1);
  for (const k of Object.keys(s.stock) as (keyof typeof s.stock)[]) s.stock[k] = 5000;
  for (let i = 0; i < 6; i++) applyCommand(s, { type: 'pousser', from: { x: 0, y: 0 }, to: { x: -4 + i * 2, y: 18 } });
  for (let i = 0; i < 1200; i++) { tick(s); s.events.length = 0; }
  const mid = [...s.segments.values()].filter((g) => g.connected);
  expect(mid.length).toBeGreaterThan(20);
  let cuts = 0;
  for (const g of mid.slice(5, 12)) { g.hp = 0.5; spawnHuman(s, 'soldat', g.x + 0.5, g.y + 0.5); }
  for (let i = 0; i < 600; i++) {
    tick(s);
    if (s.events.some((e) => e.type === 'coupe')) {
      cuts++;
      expect(s.dirty).toBe(false);
      const t = deserialize(serialize(s));
      expect([...s.tapis].sort()).toEqual([...t.tapis].sort());
      expect([...s.segments.values()].filter((g) => g.connected).length).toBe([...t.segments.values()].filter((g) => g.connected).length);
    }
    s.events.length = 0;
  }
  expect(cuts).toBeGreaterThan(0);
});
