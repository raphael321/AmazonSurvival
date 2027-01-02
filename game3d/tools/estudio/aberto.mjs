// O jogo de verdade aberto e parado, com o relógio na mão, para fotografar o rio e a canoa sem placa de vídeo.
// Uso: PORTA=9333 node tools/estudio/aberto.mjs . fica &   (abre, 3 a 5 minutos)   depois   PORTA=9333 node tools/estudio/aberto.mjs <saída> <cena.mjs> [argumentos]
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida = '.', ...pedidas] = process.argv.slice(2), CORPO = process.env.CORPO || 'm';
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))(process.env.PLAYWRIGHT ? 'playwright' : 'playwright-core');
const pasta = await mkdtemp(path.join(os.tmpdir(), 'cavalga-')), site = path.join(pasta, 'site'), [LARG, ALT] = (process.env.TELA || '960x540').split('x').map(Number);
execFileSync('node', ['tools/build-page.mjs', '--pasta', site], { cwd: raiz });
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0];
  try { let c = await readFile(path.join(site, path.normalize(u))); if (u === '/main.js') c = String(c).replaceAll('45e3', '6e5'); s.setHeader('content-type', MIME[path.extname(u)] || 'application/octet-stream'); s.setHeader('cache-control', 'no-store'); s.end(c); } catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok    ' : 'FALHOU', t); };
// abrir leva minutos sem placa: com PORTA o navegador fica aberto (cena 'fica') e as chamadas seguintes entram nele
const PORTA = process.env.PORTA, dono = !PORTA || pedidas[0] === 'fica';
const b = dono ? await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(PORTA ? ['--remote-debugging-port=' + PORTA] : [])] }) : await chromium.connectOverCDP('http://127.0.0.1:' + PORTA);
const ctx = dono ? await b.newContext({ viewport: { width: LARG, height: ALT } }) : b.contexts().find((c) => c.pages().some((q) => q.url().includes('127.0.0.1'))), p = dono ? await ctx.newPage() : ctx.pages().find((q) => q.url().includes('127.0.0.1'));
p.on('pageerror', (e) => { erros++; console.log('erro:', e.stack.slice(0, 400)); }); p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text().slice(0, 300)));
if (process.env.SALVO) await p.addInitScript((d) => { for (const k in d) localStorage.setItem(k, d[k]); }, JSON.parse(await readFile(process.env.SALVO, 'utf8'))); // SALVO=arquivo: abre com um jogo salvo
// o relógio: depois de aberto, um quadro só anda quando a prova manda, e só desenha quando ela quer foto
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let fila = null; window.requestAnimationFrame = (f) => { if (window.__mao && String(f).includes('render.calls')) { fila = f; return 0; } return raf(f); };
  window.__passa = (n, desenha) => { const g = __game; window.__rel ??= performance.now(); for (let i = 0; i < n; i++) { const pinta = desenha && i >= n - 3; if (!g.__r) g.__r = g.pos.render.bind(g.pos); g.pos.render = (...a) => { window.__arg = a; if (pinta) g.__r(...a); }; __rel += 1000 / 60; const f = fila; fila = null; f(__rel); window.__olho?.(); } }; });
const abre = async () => {
  const t = Date.now(); await p.goto(`http://127.0.0.1:${srv.address().port}/?corpo=${CORPO}`, { waitUntil: 'commit', timeout: 180000 });
  await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && __game.capyMesh.body && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 1500000 });
  await p.evaluate((vivo) => { const g = __game; window.__mao = true; if (vivo) { const s = document.getElementById('start'); if (s) s.hidden = true; g.qualidade.auto = false; return; } g.dinos.enabled = false; for (const d of g.dinos.todos || []) d.body?.dispose(); g.dinos.todos = []; g.dinos.list = []; const s = document.getElementById('start'); if (s) s.hidden = true; g.qualidade.auto = false; g.tempoSettings.automatico = false; g.tempoSettings.relogio = false; g.tempo.pula('sol', 9.5); g.vida.v.fome = g.vida.v.sede = 100; }, !!process.env.VIVO); // VIVO=1: partida normal, com bichos, relógio, clima e fome andando
  await p.waitForTimeout(600); await p.evaluate(() => __passa(20)); console.log('  abriu em', Math.round((Date.now() - t) / 1000), 's ·', await p.evaluate(() => __game.renderer.info.programs.length), 'programas');
};
const passa = (s) => p.evaluate((n) => __passa(n), Math.round(s * 60)), G = (f, a) => p.evaluate(f, a);
// câmera posta à mão (x, z, y do jogo em metros do mundo), parada, quatro desenhos seguidos; com painel, a vista de quem joga
const foto = async (nome, c = {}) => {
  const u = await G((c) => {
    const g = __game; g.view.semRecorte = !c.painel;
    if (c.painel) __passa(3, true); else {
      __passa(1); const C = g.camera, f = C.fov; C.position.set(...c.de); C.up.set(0, 1, 0); C.lookAt(...c.para); C.fov = c.fov ?? 45; C.updateProjectionMatrix(); C.updateMatrixWorld(); for (let k = 0; k < (c.vezes ?? 4); k++) g.__r(...__arg); C.fov = f; C.updateProjectionMatrix();
    }
    const a = g.renderer.domElement, o = document.createElement('canvas'); o.width = innerWidth; o.height = innerHeight; const x = o.getContext('2d'); for (const q of c.painel ? [a, ...[...document.querySelectorAll('canvas')].filter((q) => q !== a && q.width >= innerWidth)] : [a]) x.drawImage(q, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', 0.9);
  }, c);
  await writeFile(`${saida}/${nome}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
};
const aperta = async (k) => { await p.keyboard.down(k); await G(() => __passa(1)); await p.keyboard.up(k); await G(() => __passa(1)); };
const seg = (k) => p.keyboard.down(k), solta = (k) => p.keyboard.up(k);
try {
  if (dono) { await abre(); console.log('aberto'); if (pedidas[0] === 'fica') await new Promise((r) => setTimeout(r, 7e6)); }
  const cena = (await import(path.resolve(pedidas[0]))).default;
  await cena({ p, G, passa, foto, aperta, seg, solta, ok, saida, args: pedidas.slice(1) });
} finally { if (dono) { await b.close(); srv.close(); await rm(pasta, { recursive: true, force: true }); } }
if (erros) process.exitCode = 1;
if (!dono) process.exit();
