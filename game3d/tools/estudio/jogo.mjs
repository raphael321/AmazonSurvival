// Abre o jogo de verdade, põe bichos perto do jogador, fotografa e mede o FPS.
// Uso: node tools/estudio/jogo.mjs <pasta de saída> [cena ...]   (cenas: onca capivara amazon caverna rio fps)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [saida, ...cenas] = process.argv.slice(2);
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))('playwright-core');
const js = (await build({ entryPoints: [path.join(raiz, 'src/main.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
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
  await p.goto(`http://127.0.0.1:${srv.address().port}/${process.env.BUSCA || ''}`);
  await p.waitForFunction(() => window.__game?.dinos.rigs && window.__game.capyMesh.body && window.__game.fish.big, null, { timeout: 40000 });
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
    if (c === 'fps') {
      for (const n of [0, 14]) {
        await limpa(); await perto(260);
        for (const [k, f, l] of [['onca', 200, 60], ['onca', 240, -90], ['amazon', 600, 100], ['amazon', 700, -260]]) await poe(k, f, l, { fixo: 1, state: 'idle', want: 0 });
        await p.evaluate((n) => { __game.qualidade.auto = false; __game.qualidade.n = 4; __game.qualidade.aplica(); }, n);
        await p.evaluate((n) => { window.__pelagem.camadas = n; }, n);
        await p.waitForTimeout(1500);
        console.log(n ? '2 onças + 2 Amazonssauros, com pelo:' : '2 onças + 2 Amazonssauros, sem pelo:', JSON.stringify(await mede()));
      }
      await limpa(); await p.waitForTimeout(800); console.log('sem animais por perto:', JSON.stringify(await mede()));
    }
  }
} finally { await b.close(); srv.close(); }
