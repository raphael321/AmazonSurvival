// Fotos dos bichos no estúdio. Uso: node tools/estudio/foto.mjs saida.png celulas.json [colunas] [largura] [altura]
// Precisa do playwright-core; se estiver fora do projeto, PLAYWRIGHT aponta para a pasta que tem o node_modules dele.
// Usa o Chrome instalado, com a placa de vídeo real.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [saida, celulas, col = 3, w = 520, h = 400] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))('playwright-core');
const js = (await build({ entryPoints: [path.join(raiz, 'tools/estudio/estudio.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0];
  try {
    if (u === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><script type="module" src="/e.js"></script>'); }
    else if (u === '/e.js') { s.setHeader('content-type', 'text/javascript'); s.end(js); }
    else s.end(await readFile(path.join(raiz, 'www', path.normalize(u))));
  } catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('página:', m.text()));
  p.on('pageerror', (e) => console.log('erro:', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.waitForFunction(() => window.estudio);
  await p.evaluate(() => window.estudio.abre());
  const cel = JSON.parse(await readFile(celulas, 'utf8'));
  if (process.env.PEGA) console.log(JSON.stringify(await p.evaluate(([c, l, t, q]) => window.estudio.pega(c, l, t, q), [cel[0], +w, +h, JSON.parse(process.env.PEGA)])));
  const [png, tri] = await p.evaluate(([c, a, l, t]) => {
    window.estudio.folha(c, a, l, t); // a primeira passada sobe texturas e compila
    const n = window.estudio.folha(c, a, l, t);
    return [document.querySelector('canvas').toDataURL('image/png'), n];
  }, [cel, +col, +w, +h]);
  await writeFile(saida, Buffer.from(png.split(',')[1], 'base64'));
  console.log('triângulos por célula:', tri.join(' '));
} finally { await b.close(); srv.close(); }
