// Paredes invisíveis e coisas que se atravessa: abre o jogo, para o desenho e anda com o corpo de verdade pelo mapa.
// Com DESENHA=1 o jogo roda e desenha de verdade, e o teste ganha tecla(nome, baixo) e foto(arquivo).
// Uso: node tools/estudio/paredes.mjs <arquivo com o teste, que recebe g (o __game), THREE e R (ajudas)> [argumento]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), raiz = process.env.RAIZ ? path.resolve(process.env.RAIZ) : aqui;
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire(path.join(process.env.PLAYWRIGHT || aqui, 'x.js'))('playwright-core')); }
const js = (await build({ nodePaths: [path.join(aqui, 'node_modules')], stdin: { contents: "import * as THREE from 'three'; import './main.js'; import { bvhFor } from './physics3d.js'; import { Casa } from './casa.js'; Object.assign(window.__game, { THREE, bvhFor, Casa });", resolveDir: path.join(raiz, 'src') }, bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0];
  try { s.setHeader('content-type', u === '/' ? 'text/html' : u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); s.end(u === '/main.js' ? js : await readFile(path.join(raiz, 'www', u === '/' ? 'index.html' : path.normalize(u)))); } catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: process.env.DESENHA ? { width: 480, height: 300 } : { width: 320, height: 200 } });
  p.on('pageerror', (e) => console.log('erro:', e.message)); p.on('console', (m) => (m.type() === 'error' || m.text().startsWith('>')) && console.log(m.text().slice(0, 4000)));
  if (process.env.DESENHA) await p.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16); }); // sem placa de vídeo o relógio da tela para
  else await p.addInitScript(() => { window.requestAnimationFrame = () => 0; }); // nenhum quadro é desenhado: só as contas do corpo e do mundo
  await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'commit' });
  await p.waitForFunction(() => { const w = window.__game?.world; return w && w.pool.models && w.pool.especies && w.pool.flora.pedra_a; }, null, { timeout: 180000, polling: 200 });
  if (process.env.DESENHA) { await p.exposeFunction('tecla', (k, baixo) => (baixo ? p.keyboard.down(k) : p.keyboard.up(k))); await p.exposeFunction('foto', (n) => p.screenshot({ path: n })); }
  const teste = await readFile(process.argv[2], 'utf8');
  const r = await p.evaluate(`(async (g, THREE, arg) => { ${teste} })(__game, __game.THREE, ${JSON.stringify(process.argv[3] ?? null)})`);
  console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
} finally { await b.close(); srv.close(); }
