// Fotos das quedas quadro a quadro, num chão simples e sem a mata: serve para olhar o movimento, não o visual do jogo.
// Uso: node tools/fisica/ver.mjs <pasta de saída> [onca|cutia|paca|amazon|arvore|toras ...]   SEM=1 desenha a queda de antes
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida, ...cenas] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)('playwright');
const js = (await build({ entryPoints: [path.join(raiz, 'tools/fisica/ver.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => { const u = q.url.split('?')[0]; try { s.setHeader('content-type', u === '/' ? 'text/html' : u === '/v.js' ? 'text/javascript' : 'application/octet-stream'); s.end(u === '/' ? '<!DOCTYPE html><body style="margin:0;background:#89a"><script type=module src=v.js></script>' : u === '/v.js' ? js : await readFile(path.join(raiz, 'www', path.normalize(u)))); } catch { s.statusCode = 404; s.end(); } }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
try {
  await Promise.all(cenas.map(async (c) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 760 } }); p.on('pageerror', (e) => console.log('erro', c, e.stack)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.log(c, m.text().slice(0, 200)));
    await p.goto(`http://127.0.0.1:${srv.address().port}/?cena=${c}${process.env.SEM ? '&sem' : ''}${process.env.MAIS || ''}`); await p.waitForFunction(() => window.__pronto, null, { timeout: 90000 });
    await p.screenshot({ path: `${saida}/${c}${process.env.SEM ? '-antes' : ''}.jpg`, type: 'jpeg', quality: 85 }); console.log(c, await p.evaluate(() => window.__pronto));
  }));
} finally { await b.close(); srv.close(); }
