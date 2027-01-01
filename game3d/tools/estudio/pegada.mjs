// Fotos da mão no cabo: node tools/estudio/pegada.mjs saida.png [m|f] [armas] . PLAYWRIGHT = pasta com o node_modules do playwright
import { createServer } from 'node:http'; import { readFile, writeFile } from 'node:fs/promises'; import { createRequire } from 'node:module'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { build } from 'esbuild';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida, corpo = 'm', armas = 'espada,facao,machado,lanca,picareta,tocha'] = process.argv.slice(2);
const req = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js')); let chromium; try { ({ chromium } = req('playwright')); } catch { ({ chromium } = req('playwright-core')); }
const js = (await build({ entryPoints: [path.join(raiz, 'tools/estudio/pegada.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => { const u = q.url.split('?')[0]; try { if (u === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><body style="margin:0"><script type="module" src="/e.js"></script>'); } else if (u === '/e.js') { s.setHeader('content-type', 'text/javascript'); s.end(js); } else s.end(await readFile(path.join(raiz, 'www', path.normalize(u)))); } catch { s.statusCode = 404; s.end(); } }).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] }), L = armas.split(','), F = ['fora', 'frente', 'cima', 'tras'];
try {
  const p = await b.newPage({ viewport: { width: 420, height: 420 } }); p.on('pageerror', (e) => console.log('erro:', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.pronto); const im = [];
  for (const a of L) for (const f of F) { await p.evaluate(([c, a, f]) => window.foto(c, a, f), [corpo, a, f]); im.push((await p.screenshot()).toString('base64')); }
  await p.setViewportSize({ width: 420 * F.length, height: 420 * L.length }); await p.setContent(`<body style="margin:0;font-size:0">${im.map((i) => `<img src="data:image/png;base64,${i}">`).join('')}`); await writeFile(saida, await p.screenshot());
} finally { await b.close(); srv.close(); }
