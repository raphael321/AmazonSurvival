// As quedas no jogo de verdade, no navegador, com a política de segurança mais apertada que ainda deixa o motor rodar;
// depois fecha e reabre o jogo salvo. Sem placa é lento: 2 a 4 minutos. Uso: node tools/fisica/jogo.mjs <pasta das fotos> arvore|onca|custo [sem]
// Uma cena por processo; dá para rodar as duas ao mesmo tempo.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida, cena = 'arvore', sem] = process.argv.slice(2), { chromium } = createRequire(import.meta.url)('playwright');
const pasta = await mkdtemp(path.join(os.tmpdir(), 'fis-')), site = pasta + '/site'; execFileSync('node', ['tools/build-page.mjs', '--pasta', site], { cwd: raiz });
{ const { writeFileSync, readFileSync } = await import('node:fs'); writeFileSync(site + '/main.js', readFileSync(site + '/main.js', 'utf8').replace(/45e3/g, '6e5')); } // sem placa a abertura passa de 45 s
const CSP = process.env.CSP || "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:";
const srv = createServer(async (q, s) => { const u = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0]; try { const c = await readFile(site + path.normalize(u)); s.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(u)] || 'application/octet-stream'); s.setHeader('content-security-policy', CSP); s.end(c); } catch { s.statusCode = 404; s.end(); } }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const ctx = await chromium.launchPersistentContext(pasta + '/perfil', { headless: true, viewport: { width: 640, height: 360 }, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] }), p = ctx.pages()[0]; let erros = 0;
const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
p.on('pageerror', (e) => { erros++; console.log('erro:', e.stack.slice(0, 500)); }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|swiftshader/i.test(m.text()) && console.log('página:', m.text().slice(0, 250)));
const entra = async () => { const t = Date.now(); await p.goto(`http://127.0.0.1:${srv.address().port}/${sem ? '?fisica=0' : cena === 'onca' ? '?fisica=bichos' : ''}`, { timeout: 120000 }); await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 230000, polling: 500 }); console.log('  abriu em', Math.round((Date.now() - t) / 1000), 's'); await p.evaluate(() => { document.getElementById('start').hidden = true; __game.tempo.pula('sol', 11); }); };
// entre as fotos nada é desenhado: sem placa, desenhar é quase todo o tempo
const desenha = (v) => p.evaluate((v) => { const P = __game.pos; P.deVerdade ||= P.render; P.quadros = 0; P.render = v ? function (...a) { this.quadros++; return this.deVerdade(...a); } : () => {}; }, v);
const foto = async (n) => { await desenha(true); await p.waitForFunction(() => __game.pos.quadros > 3, null, { timeout: 120000 }); await p.screenshot({ path: `${saida}/${n}${sem ? '-antes' : ''}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 }); await desenha(false); };
const programas = () => p.evaluate(() => __game.renderer.info.programs.length);
// segura a câmera olhando um ponto e tira fotos a cada tanto de tempo de jogo
const filma = async (n, tempos) => { let i = 0; for (const t of tempos) { await p.waitForFunction((t) => __game.world.time - window.__t0 >= t, t, { timeout: 90000, polling: 30 }); await foto(`${n}-${i++}`); } };
const camera = (x, y, z, dist, a, alt) => p.evaluate(([x, y, z, d, a, alt]) => { const g = __game; g.gameCam.update = () => { g.camera.position.set(x + Math.cos(a) * d, z + alt, y + Math.sin(a) * d); g.camera.lookAt(x, z, y); g.gameCam.target.set(x, z, y); }; }, [x, y, z, dist, a, alt]);
try {
  await entra(); const p0 = await programas(); await p.evaluate(() => { window.__pr = new Set(__game.renderer.info.programs.map((q) => q.cacheKey)); }); ok(sem || await p.evaluate(() => !!__game.world.fisica), 'o motor ligou com a política de segurança apertada'); await p.waitForTimeout(1500);
  if (cena === 'custo') { // quanto pesa montar o chão da física em volta de uma queda, sem desenhar
    await desenha(false); await p.waitForTimeout(1500);
    // três árvores de verdade, uma depois da outra: que parte dos quadros lentos pesa. Vem antes de tudo: com o jogo frio, como para quem joga
    const L = await p.evaluate(async () => {
      const g = __game, F = g.world.fisica, P = g.player, lentos = []; let pilha = {};
      for (const n of ['novo', 'ladrilho', 'andaFila', 'passo', 'malha', 'tronco', 'solta', 'limpa']) { const u = F[n].bind(F); F[n] = (...a) => { const t = performance.now(), v = u(...a); pilha[n] = Math.round(((pilha[n] || 0) + performance.now() - t) * 10) / 10; return v; }; }
      const T = g.combat.aoTombar; g.combat.aoTombar = (...a) => { const t = performance.now(); T(...a); lentos.push(['aoTombar', Math.round(performance.now() - t)]); };
      const u = F.update.bind(F); F.update = (...a) => { u(...a); if (F.ms > 4) lentos.push([+F.ms.toFixed(1), F.coisas.map((C) => C.tipo + C.t.toFixed(2)).join(), pilha]); pilha = {}; };
      g.dinos.todos.forEach((d) => { d.x += 1e5; });
      const Q = g.world.streamer.propsNear(P.x, P.y, 1500).filter((q) => q.kind === 'tree' && ['angelim', 'matamata', 'ipe', 'embauba'].includes(q.sp.replace('2', '')) && g.world.field.A(q.x, q.y) > 15).slice(0, 3);
      for (const q of Q) { lentos.push(q.sp); const t = performance.now(); g.combat.fell(q, P); lentos.push(['fell', Math.round(performance.now() - t)]); await new Promise((r) => { const t0 = Date.now(), k = setInterval(() => { if (Date.now() - t0 > 40000 || (Date.now() - t0 > 3000 && !F.coisas.length && !g.combat.falling.length)) { clearInterval(k); r(); } }, 100); }); }
      return lentos;
    });
    for (const l of L) console.log('  ', JSON.stringify(l));
    const r = await p.evaluate(() => {
      const g = __game, F = g.world.fisica, P = g.player, S = [], pecas = [], ladr = [], filas = [];
      const mede = (n, k) => { const u = F[n].bind(F); F[n] = (...a) => { const t = performance.now(), antes = F.fixos.size, v = u(...a); if (F.fixos.size !== antes || n === 'ladrilho') (k === 'l' ? ladr : pecas).push([Math.round((performance.now() - t) * 10) / 10, n, a[0]?.model?.geometry?.index?.count / 3 || 0, a[0]?.model?.name || a[0]?.p?.sp || '']); return v; }; };
      mede('ladrilho', 'l'); mede('malha'); mede('tronco');
      for (let k = 0; k < 24; k++) { const a = k * 2.4, d = 120 * Math.sqrt(k), x = P.x + Math.cos(a) * d, y = P.y + Math.sin(a) * d; F.limpa(); F.novo(); F.ladrilho(Math.floor(x / 48 / 16), Math.floor(y / 48 / 16)); const f = []; while (F.fila?.length) { const t = performance.now(); F.andaFila(); f.push(Math.round((performance.now() - t) * 10) / 10); } filas.push(f); const t = performance.now(); F.mundo.step(); const t1 = performance.now(); F.mundo.step(); S.push([Math.round((t1 - t) * 10) / 10, Math.round((performance.now() - t1) * 10) / 10]); }
      F.limpa(); return { ladr: ladr.map((q) => q[0]), filas, passo: S, pecas: pecas.sort((a, b) => b[0] - a[0]).slice(0, 14), n: pecas.length };
    });
    console.log(JSON.stringify(r));
  }
  if (cena === 'arvore') {
  // a árvore mais perto do tamanho comum, com lugar para cair
  const q = await p.evaluate(() => { const g = __game, P = g.player; g.dinos.todos.forEach((d) => { d.x += 1e5; }); const L = g.world.streamer.propsNear(P.x, P.y, 1500).filter((q) => q.kind === 'tree' && ['angelim', 'matamata', 'ipe', 'embauba'].includes(q.sp.replace('2', '')) && g.world.field.H(q.x, q.y) > 15).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]; Object.assign(P, { x: L.x - 60, y: L.y, z: g.world.groundZ(L.x - 60, L.y), vx: 0, vy: 0, angle: 0 }); return { id: L.id, sp: L.sp, x: L.x, y: L.y, z: L.z }; });
  await camera(q.x + 260, q.y, q.z + 120, 640, 1.9, 230); await desenha(false); await p.waitForTimeout(3000);
  await p.evaluate((id) => { const g = __game, q = g.world.streamer.propsNear(g.player.x, g.player.y, 400).find((q) => q.id === id); window.__t0 = g.world.time; window.__ms = []; window.__som = []; { const T = g.som.toca.bind(g.som); g.som.toca = (n, ...a) => { __som.push([n, +(g.world.time - __t0).toFixed(2)]); return T(n, ...a); }; } const F = g.world.fisica; if (F) { const u = F.update.bind(F); F.update = (...a) => { u(...a); if (F.coisas.length) __ms.push(F.ms); }; } g.combat.fell(q, g.player); }, q.id);
  await filma('arvore', [0.3, 1.6, 2.6, 3.4, 4.6, 8]);
  await p.waitForFunction(() => !(__game.world.fisica?.coisas.length) && !__game.combat.falling.length, null, { timeout: 90000 }); await p.waitForTimeout(1500);
  const toras = await p.evaluate(() => __game.world.obras.filter((q) => q.item).map((q) => [q.sp, Math.round(q.x), Math.round(q.y), Math.round(q.z), Math.round(q.z - __game.world.field.H(q.x, q.y)), q.quat])); console.log('  ', q.sp, JSON.stringify(toras)); ok(toras.length > 0, `${toras.length} toras no chão`); await foto('toras');
  }
  { const L = (await p.evaluate(() => window.__som || [])).filter((q) => /rangido|tombo|baque/.test(q[0])), n = (k) => L.filter((q) => q[0] === k).length; if (cena === 'arvore') { console.log('   sons da queda', JSON.stringify(L)); ok(n('rangido') === 1 && n('tombo') === 1 && !n('baque'), 'a árvore range uma vez e bate uma vez, sem o baque antigo por cima'); } }
  if (cena === 'onca') {
  await p.evaluate(() => { __game.dinos.todos.forEach((d) => { d.x += 1e5; }); });
  await p.evaluate(() => { const g = __game, P = g.player; delete g.gameCam.update; g.coleta.larga('pedra', 4); g.coleta.larga('fibra', 4); }); await p.waitForTimeout(200);
  const O = await p.evaluate(() => { const g = __game, P = g.player, x = P.x + 70, y = P.y, d = g.dinos.spawn('onca', x, y); d.z = g.world.groundZ(x, y); d.a = 0.4; d.think = () => {}; window.__o = d; return [x, y, d.z]; });
  await camera(O[0], O[1], O[2] + 15, 120, 2.4, 120); await desenha(false); await p.waitForTimeout(2500); await p.evaluate(() => { const g = __game; __t0 = g.world.time; g.combat.hitAnimal(__o, 999, __o.x, __o.y, __o.z + 60); });
  await filma('onca', [0.1, 0.35, 0.6, 1.0, 3.5]);
  const c = await p.evaluate(() => { const g = __game; Object.assign(g.player, { x: __o.pelvis[0], y: __o.pelvis[1] - 60 }); const k = g.vida.carcaca(); return { corta: !!k, tombo: !!__o.tombo, resta: __o.carneResta }; }); ok(c.corta && (sem || c.tombo), 'a onça caiu e dá para cortar a carne ' + JSON.stringify(c));
  }
  if (cena !== 'custo') await foto('fim'); console.log('   programas da placa: abertura', p0, 'agora', await programas()); for (const t of await p.evaluate(() => __game.renderer.info.programs.filter((q) => !__pr.has(q.cacheKey)).map((q) => q.name + ' ' + q.cacheKey.replace(/\s+/g, ' ').slice(-400)))) console.log('   shader novo:', t);
  ok(await programas() === p0, 'nenhum shader novo depois da abertura');
  if (!sem && cena === 'arvore') { const m = await p.evaluate(() => { const t = [...__ms].sort((a, b) => a - b); return { quadros: t.length, mediana: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], max: t.at(-1) }; }); console.log('   custo da física por quadro, ms:', JSON.stringify(m)); }
  if (!sem && cena === 'arvore') {
    const antes = await p.evaluate(() => { __game.salvo.grava(true); return __game.world.obras.filter((q) => q.item).map((q) => q.m.elements.map((v) => Math.round(v * 10) / 10)); });
    await entra(); const depois = await p.evaluate(() => __game.world.obras.filter((q) => q.item).map((q) => q.m.elements.map((v) => Math.round(v * 10) / 10))), dif = Math.max(...depois.flatMap((m, i) => m.map((v, k) => Math.abs(v - antes[i][k]))));
    ok(depois.length === antes.length && dif < 1.5, `jogo reaberto: ${depois.length} coisas no chão, maior diferença ${(dif / 0.48).toFixed(1)} cm`);
  }
  console.log(erros ? erros + ' problema(s)' : 'tudo certo');
} finally { await ctx.close().catch(() => {}); srv.close(); await rm(pasta, { recursive: true, force: true }); }
