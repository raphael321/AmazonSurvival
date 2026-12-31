// Fotos das lendas no estúdio, sem placa de vídeo, e a prova do passo (marcha). Uso: node tools/estudio/lendas.mjs saida.jpg '[{"quem":"mapinguari","az":20}]' [colunas] [largura] [altura]
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida, cel, col = 3, w = 520, h = 620] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))(process.env.PLAYWRIGHT ? 'playwright' : 'playwright-core');
const js = (await build({ entryPoints: [path.join(raiz, 'tools/estudio/lendas.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => { const u = q.url.split('?')[0]; try { if (u === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><script type="module" src="/e.js"></script>'); } else if (u === '/e.js') { s.setHeader('content-type', 'text/javascript'); s.end(js); } else s.end(await readFile(path.join(raiz, 'www', path.normalize(u)))); } catch { s.statusCode = 404; s.end(); } }).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage(); p.setDefaultTimeout(6e5);
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log('página:', m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('erro:', e.stack.slice(0, 600)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.estudio);
  if (saida === 'marcha') { // node tools/estudio/lendas.mjs marcha: nenhuma junta dá tranco e o pé no chão não escorrega
    for (const [q, vs, max] of [['mapinguari', [60, 80, 125], 18], ['curupira', [60, 170, 290], 34]]) for (const v of vs) { const m = await p.evaluate(([q, v]) => window.estudio.marcha(q, v), [q, v]), ok = m.foge < 0.01 && m.giro[0][1] < max; if (!ok) process.exitCode = 1; console.log(ok ? 'ok    ' : 'FALHOU', q, v, 'pé escorrega', m.foge.toFixed(2), '· graus por quadro:', m.giro.map(([n, x]) => `${n} ${x.toFixed(1)}`).join(', ')); }
  } else {
  const C = JSON.parse(cel.startsWith('[') ? cel : await readFile(cel, 'utf8'));
  const [u, n] = await p.evaluate(async ([c, a, l, t]) => { const n = await window.estudio.folha(c, a, l, t); return [document.querySelector('canvas').toDataURL('image/jpeg', 0.93), n]; }, [C, +col, +w, +h]);
  await writeFile(saida, Buffer.from(u.split(',')[1], 'base64')); console.log('triângulos:', n.join(' ')); }
} finally { await b.close(); srv.close(); }
