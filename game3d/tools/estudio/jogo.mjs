// Abre o jogo de verdade, põe bichos perto do jogador, fotografa e mede o FPS.
// Uso: node tools/estudio/jogo.mjs <pasta de saída> [cena ...]   (cenas: onca capivara amazon caverna rio trovao pontos bichos fps)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const raiz = process.env.RAIZ ? path.resolve(process.env.RAIZ) : aqui; // RAIZ = outra versão do game3d, para o "antes"
const [saida, ...cenas] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || aqui, 'x.js'))('playwright-core');
const js = (await build({ nodePaths: [path.join(aqui, 'node_modules')], stdin: { contents: "import './main.js'; import { avisaClima } from './clima.js'; window.__game.avisa = avisaClima;", resolveDir: path.join(raiz, 'src') }, bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0];
  try {
    s.setHeader('content-type', MIME[path.extname(u === '/' ? '.html' : u)] || (u === '/' ? 'text/html' : 'application/octet-stream'));
    s.end(u === '/main.js' ? js : await readFile(path.join(raiz, 'www', u === '/' ? 'index.html' : path.normalize(u))));
  } catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
// sem trava de 60: o número mostra a folga que sobra na placa
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text()));
  p.on('pageerror', (e) => console.log('erro:', e.message));
  const t0 = Date.now();
  await p.goto(`http://127.0.0.1:${srv.address().port}/${process.env.BUSCA || ''}`, { timeout: 90000 });
  await p.waitForFunction(() => window.__game?.dinos.rigs && window.__game.capyMesh.body && window.__game.fish.big, null, { timeout: 60000 });
  await p.waitForFunction(() => !document.body.innerText.includes('Preparando a mata'), null, { timeout: 40000 });
  // a qualidade automática cai durante a abertura: resolução cheia e fixa, senão a foto sai borrada
  await p.evaluate(() => { const q = __game.qualidade; q.auto = false; q.n = 4; q.aplica(); });
  console.log('abriu em', ((Date.now() - t0) / 1000).toFixed(1), 's');
  console.log('placa:', await p.evaluate(() => { const g = __game.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  await p.waitForTimeout(3500);
  const foto = async (nome) => { await p.screenshot({ path: `${saida}/${nome}.jpg`, quality: 90, type: 'jpeg' }); };
  // bicho parado ou andando, à frente e ao lado do jogador, no estado pedido
  const poe = (kind, frente, lado, est) => p.evaluate(([kind, f, l, est]) => {
    const g = __game, { fwd, right } = g.gameCam.basis(), P = g.player;
    const d = g.dinos.spawn(kind, P.x + fwd[0] * f + right[0] * l, P.y + fwd[1] * f + right[1] * l);
    d.home = [d.x, d.y];
    d.z = g.cave.ready && d.sp.cave ? g.cave.hall.floor : g.world.groundZ(d.x, d.y);
    d.a = Math.atan2(right[1], right[0]) + (est.a || 0);
    if (est.fixo) { const x = d.x, y = d.y; d.think = () => { Object.assign(d, est); if (!est.speed) { d.x = x; d.y = y; } }; }
    return d.id;
  }, [kind, frente, lado, est]);
  const mede = (s = 4) => p.evaluate(async (s) => {
    const t = []; let a = performance.now(); const fim = a + s * 1000;
    while (a < fim) { const n = await new Promise(requestAnimationFrame); t.push(performance.now() - a); a = performance.now(); }
    t.sort((x, y) => x - y);
    return { fps: +(1000 * t.length / t.reduce((x, y) => x + y, 0)).toFixed(0), piorQuadro1pct_ms: +t[Math.floor(t.length * 0.99)].toFixed(1), nivel: __game.qualidade.n };
  }, s);
  const limpa = () => p.evaluate(() => { const D = __game.dinos; for (const d of D.todos) d.body?.dispose(); D.todos = []; });
  const perto = (dist, yaw = 0) => p.evaluate(([d, y]) => { __game.gameCam.dist = d; __game.gameCam.yaw += y; }, [dist, yaw]);
  for (const c of cenas) {
    await p.evaluate(() => __game.ponto?.()); // solta a câmera presa pela cena anterior
    if (c === 'onca') { await limpa(); await perto(200); await poe('onca', 190, 60, { fixo: 1, state: 'idle', want: 0, a: 2.2 }); await p.waitForTimeout(1200); await foto('onca'); }
    if (c === 'amazon') { await limpa(); await perto(260); await poe('amazon', 620, 60, { fixo: 1, state: 'idle', want: 0, a: 0.4 }); await poe('amazon', 900, -420, { fixo: 1, state: 'eat', want: 0, a: 0.2 }); await p.waitForTimeout(1200); await foto('amazon'); }
    if (c === 'capivara') { await limpa(); await perto(190); await p.evaluate(() => { const g = __game, { fwd, right } = g.gameCam.basis(); g.capy.x = g.player.x + fwd[0] * 120 + right[0] * 45; g.capy.y = g.player.y + fwd[1] * 120 + right[1] * 45; g.capy.angle = Math.atan2(right[1], right[0]) + 2.4; g.capy.state = 'idle'; g.capy.timer = 9; }); await p.waitForTimeout(1200); await foto('capivara'); }
    if (c === 'caverna') {
      await limpa();
      await p.evaluate(() => { const g = __game, h = g.cave.hall; g.player.x = h.x; g.player.y = h.y; g.player.z = h.floor + 5; g.gameCam.dist = 220; });
      await p.waitForTimeout(1200);
      await poe('aranha', 170, 55, { fixo: 1, state: 'roar', timer: 1, want: 0, a: 2.4 });
      await poe('aranha', 260, -110, { fixo: 1, state: 'idle', want: 0, a: 0.6 });
      await poe('cobra', 230, 190, { fixo: 1, state: 'idle', want: 0, a: 2.8 });
      await poe('morcego', 230, -40, { fixo: 1, state: 'walk', want: 0, a: 2.0 });
      await poe('morcego', 330, 90, { fixo: 1, state: 'walk', want: 0, a: 1.2 });
      await p.waitForTimeout(2500); await foto('caverna'); console.log('caverna', JSON.stringify(await mede()));
    }
    if (c === 'rio') {
      await limpa();
      const ok = await p.evaluate(() => {
        const g = __game, f = g.fish.fish.find((f) => f.big && f.alive); if (!f) return false;
        // da margem mais próxima, olhando o peixe subir para respirar
        let m = null;
        for (let r = 60; r < 1500 && !m; r += 20) for (let k = 0; k < 24 && !m; k++) { const x = f.x + Math.cos(k * 0.262) * r, y = f.y + Math.sin(k * 0.262) * r; if (g.world.field.H(x, y) > 6) m = [x, y]; }
        if (!m) return false;
        g.player.x = m[0]; g.player.y = m[1]; g.player.z = g.world.groundZ(m[0], m[1]); g.gameCam.dist = 160;
        const dx = f.x - m[0], dy = f.y - m[1], q = Math.hypot(dx, dy);
        for (let i = 0; i < 24; i++) { const { fwd } = g.gameCam.basis(); if (fwd[0] * dx / q + fwd[1] * dy / q > 0.96) break; g.gameCam.yaw += 0.2618; g.gameCam.update?.length === 0 && g.gameCam.update(); }
        f.x = m[0] + dx / q * 210 - dy / q * 90; f.y = m[1] + dy / q * 210 + dx / q * 90; f.ang = Math.atan2(dy, dx) + 1.4; f.ar = 4.6; f.puxou = false;
        return { margem: m, H: g.world.field.H(f.x, f.y) };
      });
      console.log('rio', JSON.stringify(ok));
      for (let i = 0; i < 4; i++) { await p.waitForTimeout(700); await foto('rio' + i); }
    }
    if (c === 'pontos') for (const n of (process.env.PONTOS || 'onca retrato rio').split(' ')) {
      await p.evaluate((n) => __game.ponto(n), n); await p.waitForTimeout(+process.env.ESPERA || 2500); await foto('ponto-' + n);
      if (process.env.SERIE) for (const s of process.env.SERIE.split(' ')) { await p.waitForTimeout(s * 1000); await foto(`serie-${n}-mais${s}s`); }
      console.log(n, 'qualidade; peixes perto, leve, pirarucu =', JSON.stringify(await p.evaluate(() => { const f = __game.fish; return [__game.qualidade.n, f.small.count, f.leve?.count, f.big.count]; })));
    }
    if (c === 'bichos') {
      // no ponto fixo da onça, os outros bichos no mesmo lugar (o grande, mais ao fundo)
      await p.evaluate(() => __game.ponto('onca')); await p.waitForTimeout(1500);
      for (const [k, x, y, a] of [['capivara', 505, 236, 2.6], ['amazon', 860, 480, 2.9]]) {
        await p.evaluate(([k, x, y, a]) => {
          const g = __game;
          for (const d of g.dinos.list) if (!d.sp.cave) d.x = 1e5;
          if (k === 'capivara') { Object.assign(g.capy, { x, y, angle: a, state: 'idle', timer: 99, vx: 0, vy: 0 }); return; }
          g.capy.x += 1e4;
          const d = g.dinos.spawn(k, x, y); d.a = a; d.want = 0; d.state = 'idle'; d.think = () => {};
        }, [k, x, y, a]);
        await p.waitForTimeout(1800); await foto('bicho-' + k);
      }
    }
    if (c === 'trovao') {
      await limpa(); await perto(200);
      await poe('amazon', 500, 0, {}); await poe('onca', 350, 250, {});
      const est = () => p.evaluate(() => __game.dinos.todos.map((d) => [d.kind, d.state, Math.round(d.speed)]).concat([['capivara', __game.capy.state]]));
      await p.waitForTimeout(500); console.log('antes do trovão', JSON.stringify(await est()));
      await p.evaluate(() => __game.avisa?.('trovao', { dist: 300, forca: 0.9 }));
      await p.waitForTimeout(700); console.log('depois do trovão', JSON.stringify(await est())); await foto('trovao');
    }
    if (c === 'fps') {
      // alterna as três situações: se outro programa disputa a placa, ele pesa igual em todas
      await limpa(); await perto(260);
      await p.evaluate(() => { __game.qualidade.auto = false; __game.qualidade.n = 4; __game.qualidade.aplica(); });
      const bando = [['onca', 200, 60], ['onca', 240, -90], ['amazon', 600, 100], ['amazon', 700, -260]];
      await p.evaluate(() => { const D = __game.dinos, u = D.update.bind(D); window.__cpu = []; D.update = (...a) => { const t = performance.now(); u(...a); window.__cpu.push(performance.now() - t); }; });
      const cpu = {};
      const casos = { 'sem animais': [0, 0], 'com 4, sem pelo': [1, 0], 'com 4, com pelo': [1, 14] }, ms = {};
      for (let v = 0; v < 4; v++) for (const [nome, [tem, n]] of Object.entries(casos)) {
        await limpa();
        if (tem) for (const [k, f, l] of bando) await poe(k, f, l, { fixo: 1, state: 'idle', want: 0 });
        await p.evaluate((n) => { window.__pelagem.camadas = n; }, n);
        await p.waitForTimeout(900); await p.evaluate(() => { window.__cpu = []; });
        (ms[nome] ||= []).push(...await p.evaluate(async () => { const t = []; let a = performance.now(); const fim = a + 2000; while (a < fim) { const b = await new Promise((r) => requestAnimationFrame(() => r(performance.now()))); t.push(b - a); a = b; } return t; }));
        (cpu[nome] ||= []).push(...await p.evaluate(() => window.__cpu));
      }
      for (const [nome, t] of Object.entries(ms)) { t.sort((x, y) => x - y); const q = (f) => +t[Math.floor(t.length * f)].toFixed(1); console.log(nome, JSON.stringify({ mediana_ms: q(0.5), p95_ms: q(0.95), p99_ms: q(0.99), fps_mediano: Math.round(1000 / q(0.5)), logica_e_ossos_ms: +(cpu[nome].reduce((a, b) => a + b, 0) / cpu[nome].length).toFixed(2) })); }
    }
  }
} finally { await b.close(); srv.close(); }
