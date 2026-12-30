// Fotos de quem monta a capivara: node tools/estudio/montado.mjs m|f saida.jpg '[{"nome","u",...,"tempos":[...]}]' '[{"ang","dist","alt","mira"}]' [largura] [altura]
// cena: { v: unidades/s, u: 1 (montado), sobe: s, desceEm: s, galope, giro, ladeira, nada, lado }. Aceita placa de vídeo por programa (CHROMIUM = outro navegador).
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import { raiz } from './cru.mjs';

const [corpo, saida, cenas, vistas, w = 330, h = 400] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))('playwright');
const js = (await build({ entryPoints: [path.join(raiz, 'tools/estudio/montado.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0];
  try {
    if (u === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><script type="module" src="/e.js"></script>'); }
    else if (u === '/e.js') { s.setHeader('content-type', 'text/javascript'); s.end(js); }
    else s.end(await readFile(path.join(raiz, 'www', path.normalize(u))));
  } catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width: 400, height: 400 } });
  p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text().slice(0, 900)));
  p.on('pageerror', (e) => console.log('erro:', e.stack.slice(0, 600)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.waitForFunction(() => window.pronto);
  await p.evaluate(async (c) => { await window.abre(c); await window.monta(); }, corpo);
  const img = await p.evaluate(([c, v, w, h]) => window.folha(c, v, w, h), [JSON.parse(cenas), JSON.parse(vistas), +w, +h]);
  await writeFile(saida, Buffer.from(img.split(',')[1], 'base64'));
} finally { await b.close(); srv.close(); }
