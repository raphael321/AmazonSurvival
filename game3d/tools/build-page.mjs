// Com --pasta <dir>, sai uma pasta (index.html + main.js + assets/) em vez de um arquivo só: é o jeito de
// publicar quando a página passa de 16 MB. Uso: node tools/build-page.mjs --pasta <dir>
// Monta a versão "página única" do jogo (para publicar como Artifact ou hospedar sem servidor):
// código empacotado + modelos .glb embutidos em base64. Uso: npm run page -- <saída.html>
import { build } from 'esbuild';
import { cpSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
if (process.argv[2] === '--pasta') {
  const dir = process.argv[3];
  await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, outfile: dir + '/main.js' });
  cpSync('www/assets', dir + '/assets', { recursive: true });
  writeFileSync(dir + '/index.html', readFileSync('tools/page-template.html', 'utf8').replace('<!--GAME-->', '<script src="main.js"></script>'));
  console.log('pasta pronta em', dir);
  process.exit();
}
const out = process.argv[2] || 'dist/amazon-survival-3d.html';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const assets = {};
for (const f of readdirSync('www/assets').filter((f) => /\.(glb|wasm)$/.test(f))) assets['assets/' + f] = readFileSync('www/assets/' + f).toString('base64');
for (const f of readdirSync('www/assets/tex')) assets['assets/tex/' + f] = readFileSync('www/assets/tex/' + f).toString('base64'); // texturas (texturas.js)
for (const f of readdirSync('www/assets/icones')) assets['assets/icones/' + f] = readFileSync('www/assets/icones/' + f).toString('base64'); // ícones da mochila (bolsa.js)
const game = `<script>\nwindow.__EMBEDDED_ASSETS = ${JSON.stringify(assets)};\nwindow.__ASSET_BASE = "";\n${js}\n</script>`;
const html = readFileSync('tools/page-template.html', 'utf8').replace('<!--GAME-->', () => game); // função: o código tem '$' que o replace interpretaria
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(out, (html.length / 1024 / 1024).toFixed(2) + ' MB');
