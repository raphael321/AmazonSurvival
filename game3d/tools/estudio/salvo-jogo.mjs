// Prova do jogo salvo no jogo de verdade: fecha o navegador inteiro, troca a versão da página, limpa o navegador.
// Uso: PLAYWRIGHT=<pasta com playwright> node tools/estudio/salvo-jogo.mjs <pasta de saída> [casa] [gruta]
// Sem placa de vídeo cada abertura leva mais de um minuto: rode as duas cenas em processos separados.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida = '.', ...pedidas] = process.argv.slice(2), cenas = pedidas.length ? pedidas : ['casa', 'gruta'];
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))(process.env.PLAYWRIGHT ? 'playwright' : 'playwright-core');
const pasta = await mkdtemp(path.join(os.tmpdir(), 'salvo-')), perfil = path.join(pasta, 'perfil'), site = path.join(pasta, 'site');
execFileSync('node', ['tools/build-page.mjs', '--pasta', site], { cwd: raiz });
let versao = 1; const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0];
  try { let c = await readFile(path.join(site, path.normalize(u))); if (u === '/main.js') c = `/* versão ${versao} */ window.__versao = ${versao};\n` + c; s.setHeader('content-type', MIME[path.extname(u)] || 'application/octet-stream'); s.setHeader('cache-control', 'no-store'); s.end(c); }
  catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
let nuvem = null, ctx, p; // nuvem: o banco da conta, fora do navegador
async function abre(comConta = false) {
  ctx = await chromium.launchPersistentContext(perfil, { headless: true, viewport: { width: 640, height: 360 }, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => { erros++; console.log('erro:', e.stack.slice(0, 400)); });
  p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text().slice(0, 300)));
  if (comConta) {
    await ctx.exposeFunction('__leNuvem', () => nuvem); await ctx.exposeFunction('__gravaNuvem', (d) => { nuvem = d; });
    await p.addInitScript(() => { window.claude = { use: async (n) => n === 'user' ? { id: async () => 'eu' } : n === 'db' ? { doc: () => ({ set: (d) => window.__gravaNuvem(d), onSnapshot: async (f) => { const manda = async () => { const d = await window.__leNuvem(); f({ exists: !!d, data: () => d, metadata: { fromCache: false } }); }; window.__chegou = manda; manda(); } }) } : null }; });
  }
  await entra();
}
async function entra() {
  const t = Date.now(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 170000 });
  await p.evaluate(() => { __game.dinos.enabled = false; }); console.log('  abriu em', Math.round((Date.now() - t) / 1000), 's'); await p.waitForTimeout(1500);
}
const estado = () => p.evaluate(() => { const g = __game, P = g.player; return { x: Math.round(P.x), y: Math.round(P.y), z: Math.round(P.z), vida: Math.round(P.hp), arma: g.inv.sel, madeira: g.mochila.conta('madeira'), lanca: g.mochila.conta('lanca'), pecas: g.obras.casas[0]?.casa.pecas.length || 0, domada: g.capy.tamed, estado: g.CLIMA.estado, hora: Math.floor(g.CLIMA.hora), gruta: !!P.subsolo }; });
const igual = (a, b, t, sem = []) => { const dif = Object.keys(a).filter((k) => !sem.includes(k) && (typeof a[k] === 'number' ? Math.abs(a[k] - b[k]) > ({ vida: 12, z: 4, x: 2, y: 2 }[k] || 0) : a[k] !== b[k])); ok(!dif.length, t + (dif.length ? ` · diferente: ${dif.map((k) => `${k} ${a[k]} → ${b[k]}`).join(', ')}` : '')); };
try {
  if (cenas.includes('casa')) {
  await abre();
  // uma fundação longe do começo e o jogador em cima dela
  const pos = await p.evaluate(() => {
    const g = __game, W = g.world, O = g.obras, P = g.player; let q;
    for (let r = 2500; r < 8000 && !q; r += 200) for (let a = 0; a < 6.28 && !q; a += 0.5) { const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r, h = W.field.H(x, y); if (h > 20 && W.field.slope(x, y) < 0.15 && W.isFree(x, y, 60)) q = [x, y, h]; }
    g.mochila.poe('madeira', 60); g.mochila.poe('corda', 5); O.escolhe('fundacao'); const A = O.alvo; A.casa = null; A.pode = true; A.ang = 0; A.m.makeScale(48, 48, 48).setPosition(q[0], q[2] + 60, q[1]); O.coloca(); O.escolhe(null);
    P.x = q[0]; P.y = q[1]; P.z = q[2] + 61; P.hp = 40; g.inv.sel = 'machado'; g.capy.tamed = true; g.capy.trust = 3; g.tempo.pula('chuva', 20); return q;
  });
  await p.waitForFunction(() => __game.player.grounded && Math.abs(__game.player.vz) < 1, null, { timeout: 60000 }); await p.waitForTimeout(4000); const a = await estado(); console.log('  ', JSON.stringify(a)); ok(a.pecas === 1 && a.z > pos[2] + 50, 'em pé na fundação'); await p.screenshot({ path: saida + '/salvo-antes.png' });
  await ctx.close(); versao = 2; await abre(true); ok(await p.evaluate(() => __versao) === 2, 'página em versão nova'); igual(a, await estado(), 'fechar o navegador e abrir uma versão nova devolve tudo'); await p.screenshot({ path: saida + '/salvo-depois.png' });
  await ctx.close(); await rm(perfil, { recursive: true, force: true }); nuvem = null;
  }
  if (cenas.includes('gruta')) {
  await abre(true);
  // dentro da caverna, com a lança arremessada; depois o navegador é apagado
  await p.evaluate(() => { const g = __game, h = g.cave.hall, P = g.player; Object.assign(P, { x: h.x, y: h.y, z: h.floor + 5, vx: 0, vy: 0 }); });
  await p.waitForTimeout(3000); const c = await estado(); ok(c.gruta, 'dentro da caverna'); await p.evaluate(() => __game.salvo.grava(true)); await p.waitForTimeout(500); ok(!!nuvem, `gravou na conta: ${nuvem?.jogo.length} letras`);
  await ctx.close(); await rm(perfil, { recursive: true, force: true }); await abre(true); const J = JSON.parse(nuvem.jogo).jogador; console.log('   caverna: antes', c.x, c.y, '· salvo', J.x, J.y); Object.assign(c, { x: Math.round(J.x), y: Math.round(J.y), z: Math.round(J.z) }); igual(c, await estado(), 'navegador apagado: tudo volta da conta, dentro da caverna');
  // outro aparelho grava mais novo
  const d = JSON.parse(nuvem.jogo); d.quando = Date.now() + 5000; d.sessao = 'outro'; d.mochila = [['madeira', 77]]; nuvem = { jogo: JSON.stringify(d) };
  await p.evaluate(() => { document.getElementById('start').hidden = true; window.__chegou(); }); await p.waitForSelector('.salvo-pergunta'); await p.screenshot({ path: saida + '/salvo-pergunta.png' });
  await p.click('.salvo-pergunta button'); await p.waitForTimeout(1500);
  await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 170000 }); ok((await estado()).madeira === 77, 'escolher o outro carrega o outro');
  }
  console.log(erros ? erros + ' problema(s)' : 'tudo certo');
} finally { await ctx?.close().catch(() => {}); srv.close(); await rm(pasta, { recursive: true, force: true }); }
