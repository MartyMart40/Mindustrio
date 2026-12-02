import { it } from 'vitest';
import { applyCommand, createGame, tick } from '../src/sim/sim';
import { swarmOptions } from '../src/sim/planet';
import { deserialize, serialize } from '../src/sim/save';
it('dbg', () => {
  const s = createGame(8);
  for (let i = 0; i < 300; i++) tick(s);
  s.conquered = true; s.stock.ichor = 100;
  applyCommand(s, { type: 'essaimer', gene: swarmOptions(s)[0] });
  const t = deserialize(serialize(s));
  for (let i = 0; i < 3000; i++) {
    tick(s); tick(t);
    const a = serialize(s), b = serialize(t);
    if (a !== b) { let k = 0; while (a[k] === b[k]) k++; console.log('tick', i, a.slice(k - 200, k + 100), '\n---\n', b.slice(k - 200, k + 100)); break; }
  }
});
