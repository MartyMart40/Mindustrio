// Essai d'endurance : le bot joue 3 heures de jeu sur 3 graines (et 3 planètes), en vérifiant
// les invariants de l'état tout du long (--check : stock fini et positif, réseau en arbre sans
// cycle ni segment relié orphelin, aucune valeur NaN). Échoue à la moindre exception.
//   node scripts/endurance.mjs [minutes]
import { spawn } from 'node:child_process';

const minutes = process.argv[2] ?? '180';
const runs = [
  ['1', '--planete=1', '--difficulte=paisible'],
  ['2', '--planete=2', '--difficulte=normal'],
  ['3', '--planete=3', '--difficulte=paisible'],
];
let failed = 0, left = runs.length;
for (const [seed, ...opts] of runs) {
  const child = spawn('npx', ['vite-node', 'scripts/bot.ts', seed, minutes, '--check', '--quiet', ...opts], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => {
    const lines = out.trim().split('\n');
    console.log(`graine ${seed} ${opts.join(' ')} : ${code === 0 ? 'OK' : 'ÉCHEC'}\n  ${lines.slice(code === 0 ? -1 : -12).join('\n  ')}`);
    if (code !== 0) failed++;
    if (--left === 0) process.exit(failed === 0 ? 0 : 1);
  });
}
