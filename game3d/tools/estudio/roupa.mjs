// Fotos da roupa de perto: node tools/estudio/roupa.mjs m|f saida/prefixo '[{"ang":0,"dist":110,"alt":40,"mira":30}]' [largura] [altura]
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import { raiz } from './cru.mjs';

const [corpo, saida, vistas, w = 640, h = 720] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))('playwright');
const js = (await build({ entryPoints: [path.join(raiz, 'tools/estudio/roupa.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0];
  try {
    if (u === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><script type="module" src="/e.js"></script>'); }
    else if (u === '/e.js') { s.setHeader('content-type', 'text/javascript'); s.end(js); }
    else s.end(await readFile(path.join(raiz, 'www', path.normalize(u))));
  } catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text().slice(0, 900)));
  p.on('pageerror', (e) => console.log('erro:', e.stack.slice(0, 600)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.waitForFunction(() => window.pronto);
  await p.evaluate((c) => window.abre(c), corpo);
  let i = 0;
  for (const v of JSON.parse(vistas)) await writeFile(`${saida}_${String(i++).padStart(2, '0')}.jpg`, Buffer.from((await p.evaluate(([v, w, h]) => window.foto(v, w, h), [v, +w, +h])).split(',')[1], 'base64'));
} finally { await b.close(); srv.close(); }
