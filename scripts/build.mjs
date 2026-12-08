// Assemble le jeu en un seul fichier HTML autonome : dist/voracine.html
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
const out = await build({
  entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife',
  target: 'es2022', charset: 'utf8', legalComments: 'none', write: false, outdir: 'dist', loader: { '.css': 'css' },
});
let js = '', css = '';
for (const f of out.outputFiles) {
  if (f.path.endsWith('.js')) js = f.text;
  if (f.path.endsWith('.css')) css = f.text;
}
const fonts = (readFileSync('index.html', 'utf8').match(/<link[^>]+fonts\.googleapis\.com[^>]*>/g) || []).join('\n');
// metas, icône et manifeste : repris tels quels de index.html (viewport, theme-color, safe-area, installation)
const head = (readFileSync('index.html', 'utf8').match(/<(meta|link)\b(?![^>]*fonts\.g)[^>]*>/g) || []).filter((t) => !/rel="preconnect"/.test(t)).join('\n');
const html = `<!doctype html>
<html lang="fr"><head>
${head}
<title>Voracine</title>
${fonts}
<style>${css}</style>
<div id="app"></div>
<script>${js.replace(/<\/script/g, '<\\/script')}</script>
</html>
`;
writeFileSync('dist/voracine.html', html);
console.log('dist/voracine.html', (html.length / 1024).toFixed(0) + ' Ko');
