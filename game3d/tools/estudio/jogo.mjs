// Abre o jogo de verdade, põe bichos perto do jogador, fotografa e mede o FPS.
// Uso: node tools/estudio/jogo.mjs <pasta de saída> [cena ...]   (cenas: onca capivara amazon caverna rio trovao pontos bichos fps)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { build } from 'esbuild';
const NIVEL = +(process.env.NIVEL ?? 4); // nível fixo de qualidade: 0 é o mais baixo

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
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.LIMITE ? [] : ['--disable-frame-rate-limit']), ...(process.env.LIMITE ? [] : ['--disable-gpu-vsync'])] });
try {
  const dpr = +(process.env.DPR || 1); // DPR=1.25 imita o Windows com a tela em 125%: mesmos pixels, outra conta na qualidade automática
  const p = await b.newPage({ viewport: { width: Math.round(1920 / dpr), height: Math.round(1080 / dpr) }, deviceScaleFactor: dpr });
  p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text()));
  p.on('pageerror', (e) => console.log('erro:', e.message));
  const t0 = Date.now();
  await p.goto(`http://127.0.0.1:${srv.address().port}/${process.env.BUSCA || ''}`, { timeout: 90000 });
  await p.waitForFunction(() => window.__game?.dinos.rigs && window.__game.capyMesh.body && window.__game.fish.big, null, { timeout: 60000 });
  await p.waitForFunction(() => !document.body.innerText.includes('Preparando a mata'), null, { timeout: 40000 });
  // a qualidade automática cai durante a abertura: resolução cheia e fixa, senão a foto sai borrada
  await p.evaluate((n) => { const q = __game.qualidade; q.auto = false; q.n = n; q.aplica(); }, NIVEL);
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
      if (process.env.FPS) console.log(n, JSON.stringify(await mede()));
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
    if (c === 'morcego') {
      // morcego voando reto no salão, de perto: rastro (com e sem temporal/desfoque) e pixel inválido
      await limpa();
      await p.evaluate(() => {
        const g = __game, h = g.cave.hall; g.player.x = h.x - h.r * 0.45; g.player.y = h.y; g.player.z = h.floor + 5;
        const d = g.dinos.spawn('morcego', h.x, h.y); window.__m = d; d.z = h.floor; d.home = [h.x, h.y]; d.a = 0; d.scale = 1; d.speed = 160;
        d.think = (dt) => { d.state = 'walk'; d.want = 160; d.a += dt * 2; }; // volta de 80 de raio, inteira no quadro
        g.gameCam.corpo = () => {};
        g.gameCam.update = () => { g.camera.position.set(h.x, h.floor + 200, h.y - 130); g.camera.lookAt(h.x, h.floor + 150, h.y + 80); g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y); };
      });
      await p.waitForTimeout(3000);
      for (const [nome, im] of [['tudo', {}], ['sem-desfoque', { desfoque: 0 }], ['sem-temporal', { desfoque: 0, temporal: false }]]) {
        await p.evaluate((im) => { Object.assign(__game.imagem, { temporal: true, desfoque: 0.5 }, im); }, im);
        await p.waitForTimeout(900); await foto('morcego-' + nome);
      }
      await p.evaluate(() => { Object.assign(__game.imagem, { temporal: true, desfoque: 0.5 }); });
      console.log('pixels inválidos em 40 quadros', JSON.stringify(await p.evaluate(async () => {
        const g = __game, r = g.pos.rt, W = r.width, H = r.height, w = 700, b = new Uint16Array(w * w * 4), L = []; let tot = 0, quadros = 0;
        for (let i = 0; i < 40; i++) { await new Promise((ok) => requestAnimationFrame(ok)); g.renderer.readRenderTargetPixels(r, (W - w) >> 1, (H - w) >> 1, w, w, b); let n = 0; for (let k = 0; k < b.length; k++) if ((k & 3) < 3 && (b[k] & 0x7c00) === 0x7c00) n++; tot += n; if (n) quadros++; }
        return { tot, quadros, lido: b[4 * 700 * 350 + 1] };
      })));
    }
    if (c === 'passada') {
      // onça andando no lugar em chão liso: quanto a sola (vértices da pata) passa do chão, em unidades
      await limpa();
      console.log('passada', JSON.stringify(await p.evaluate(() => {
        const g = __game, D = g.dinos, P = g.player, F = g.world.field, R = {};
        const v = P.x !== undefined && g.camera.position.clone(); let lugar = [P.x + 200, P.y], menor = 9;
        for (let i = 0; i < 300; i++) { const a = i * 2.4, r = 150 + i * 4, x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r, h = F.H(x, y); let s = 0; for (let b = 0; b < 6.2; b += 0.8) s = Math.max(s, Math.abs(g.world.groundZ(x + Math.cos(b) * 60, y + Math.sin(b) * 60) - g.world.groundZ(x, y))); if (h > 12 && s < menor) { menor = s; lugar = [x, y]; } }
        const [x, y] = lugar;
        for (const vel of [0, 40, 85, 120, 180, 250, 420]) {
          const d = D.spawn('onca', x, y); d.scale = 1; d.a = 0.7; d.z = g.world.groundZ(x, y); d.think = () => { d.state = vel ? 'walk' : 'idle'; d.want = vel; d.speed = vel; d.x = x; d.y = y; };
          for (let k = 0; k < 60; k++) { D.update(1 / 60, P, []); }
          const B = d.body, malha = []; B.root.traverse((o) => { if (o.isSkinnedMesh && !o.userData.pelo && o.geometry.attributes.position.count > 500) malha.push(o); });
          const pes = B.legs.map((l) => { const L = []; for (const o of malha) { const id = o.skeleton.bones.indexOf(l.chain[l.chain.length - 1]), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; for (let q = 0; q < si.count; q++) { let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(q, c) === id) w += sw.getComponent(q, c); if (w > 0.5) L.push([o, q]); } } return L.filter((_, i) => i % Math.ceil(L.length / 150) === 0); });
          const fundo = pes.map(() => []);
          for (let k = 0; k < 150; k++) {
            D.update(1 / 60, P, []); B.group.updateMatrixWorld(true); for (const o of malha) o.skeleton.update();
            pes.forEach((L, i) => { let m = 1e9; for (const [o, q] of L) { v.fromBufferAttribute(o.geometry.attributes.position, q); o.applyBoneTransform(q, v); v.applyMatrix4(o.matrixWorld); m = Math.min(m, v.y - g.world.groundZ(v.x, v.z)); } fundo[i].push(m); });
          }
          const q = (a, f) => +[...a].sort((s, t) => s - t)[Math.floor(a.length * f)].toFixed(1);
          R[vel] = { mais_fundo: fundo.map((a) => q(a, 0)), apoio: fundo.map((a) => q(a, 0.25)), mais_alto: fundo.map((a) => q(a, 0.99)), pe_mais_baixo: (() => { const m = fundo[0].map((_, k) => Math.min(...fundo.map((a) => a[k]))); return [q(m, 0), q(m, 0.5), q(m, 0.99)]; })() };
          d.dead = true; d.x = 1e6; d.deadT = 1e6;
        }
        return { desnivel: +menor.toFixed(1), frente: 0, ...R };
      })));
    }
    if (c === 'ronda') {
      // cada lugar parado (câmera de foto) e depois andando de verdade, com a câmera do jogo e o teclado
      await p.evaluate(() => { const G = __game.gameCam; window.__cam = [G.update, G.corpo]; });
      const onde = () => p.evaluate(() => [__game.player.x, __game.player.y]);
      for (const n of (process.env.PONTOS || 'inicio trilha campo cachoeira noite caverna').split(' ')) {
        if (n === 'caverna') await p.evaluate(() => { const g = __game, h = g.cave.hall; g.ponto(); Object.assign(g.player, { x: h.x - h.r * 0.4, y: h.y, z: h.floor + 5, vx: 0, vy: 0 }); });
        else if (n !== 'inicio') await p.evaluate((n) => { __game.ponto(n); }, n);
        await p.waitForTimeout(n === 'inicio' ? 1000 : 3500); await foto('ronda-' + n);
        const parado = await mede(4);
        await p.evaluate(() => { [__game.gameCam.update, __game.gameCam.corpo] = window.__cam; });
        const a = await onde(); await p.keyboard.down('w'); await p.waitForTimeout(600);
        const andando = await mede(5); await foto('ronda-' + n + '-andando'); await p.keyboard.up('w');
        const b = await onde();
        console.log(n, JSON.stringify({ parado, andando, andou_m: +(Math.hypot(b[0] - a[0], b[1] - a[1]) / 48).toFixed(1) }));
      }
    }
    if (c === 'engasgo') {
      // de onde vêm os quadros lentos: em cada quadro, o tempo de cada parte do código e o que subiu para a placa
      await p.evaluate(() => {
        const g = __game, gl = g.renderer.getContext(), E = (window.__E = { q: [], a: null, liga: false }), novo = () => ({ js: 0, partes: {}, gl: {}, bytes: 0, heap: 0 });
        E.a = novo();
        const cron = (o, m, nome) => { const f = o?.[m]; if (typeof f !== 'function') return; o[m] = function (...x) { const t = performance.now(), r = f.apply(this, x), d = performance.now() - t; E.a.partes[nome] = (E.a.partes[nome] || 0) + d; return r; }; };
        for (const [n, o] of Object.entries(g)) if (o && typeof o === 'object') { cron(o, 'update', n); if (n === 'pos' || n === 'renderer') cron(o, 'render', n + '.render'); }
        if (g.world?.streamer) for (const m of Object.getOwnPropertyNames(Object.getPrototypeOf(g.world.streamer))) if (m !== 'constructor' && !/Near|At$/.test(m)) cron(g.world.streamer, m, 'streamer.' + m);
        const tam = (x) => x.reduce((s, v) => s + (v?.byteLength || 0), 0);
        for (const m of ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D', 'compressedTexSubImage2D', 'compressedTexSubImage3D', 'texStorage2D', 'texStorage3D', 'generateMipmap', 'bufferData', 'bufferSubData', 'readPixels', 'finish', 'getError', 'getQueryParameter', 'clientWaitSync', 'getBufferSubData', 'checkFramebufferStatus', 'getUniformLocation', 'getActiveUniform']) {
          const f = gl[m]; if (!f) continue;
          gl[m] = function (...x) { const t = performance.now(), r = f.apply(gl, x), d = performance.now() - t, e = (E.a.gl[m] ||= [0, 0]); e[0]++; e[1] += d; E.a.bytes += tam(x); return r; };
        }
        const raf = window.requestAnimationFrame.bind(window); let ant = 0;
        window.requestAnimationFrame = (cb) => raf((n) => {
          const t = performance.now(), a = E.a; if (ant && E.liga) { a.dt = t - ant; a.x = g.player.x; a.y = g.player.y; a.heap = performance.memory?.usedJSHeapSize; a.t = t; E.q.push(a); }
          ant = t; E.a = novo(); const eu = E.a, P0 = new Set(g.renderer.info.programs.map((x) => x.id)); cb(n); eu.js = performance.now() - t;
          const nv = g.renderer.info.programs.filter((x) => !P0.has(x.id)); if (nv.length) eu.novos = nv.map((x) => x.name + ' ' + x.cacheKey.slice(-260).replace(/[\s,]+/g, ' ').slice(-160));
        });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) (E.longo ||= []).push([e.startTime, e.duration, e.blockingDuration]); }).observe({ type: 'long-animation-frame', buffered: false });
      });
      const conta = async (nome) => {
        const r = await p.evaluate(() => {
          const E = __E; E.liga = false; const q = E.q; E.q = []; const L = q.map((a) => a.dt).sort((x, y) => x - y), med = L[L.length >> 1], lim = Math.max(25, med * 2);
          const f1 = (v) => +v.toFixed(1), txt = (a, i) => ({ s: f1((a.t - q[0].t) / 1000), dt: f1(a.dt), js: f1(a.js), partes: Object.fromEntries(Object.entries(a.partes).filter(([, v]) => v > 1.5).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => [k, f1(v)])), gl: Object.fromEntries(Object.entries(a.gl).filter(([k, v]) => v[1] > 1 || /compile|link|texImage|texStorage/.test(k)).map(([k, v]) => [k, v[0] + 'x ' + f1(v[1])])), MB: f1(a.bytes / 1e6), heap: i ? f1((a.heap - q[i - 1].heap) / 1e6) : 0, novos: a.novos, xy: [Math.round(a.x), Math.round(a.y)] });
          return { quadros: q.length, mediana: f1(med), p99: f1(L[Math.floor(L.length * 0.99)]), max: f1(L.at(-1)), lentos: q.map((a, i) => [a, i]).filter(([a]) => a.dt > lim).map(([a, i]) => txt(a, i)), normal: txt(q[q.length >> 1], q.length >> 1) };
        });
        const { lentos, ...res } = r; console.log('##', nome, JSON.stringify(res)); for (const l of lentos.slice(0, 40)) console.log('  ', JSON.stringify(l));
      };
      await p.evaluate(() => { __E.liga = true; });
      await p.keyboard.down('w');
      for (let i = 0; i < 12; i++) { await p.waitForTimeout(3000); await p.evaluate((i) => { __game.gameCam.yaw += [0.5, -0.9, 0.6, 0.8, -0.4, 1.2][i % 6]; }, i); }
      await p.keyboard.up('w'); await conta('andando 36 s sem saltar');
      // rio acima até a queda, a nado: o trecho em que a frente de águas viu os piores quadros
      await p.evaluate(() => { const g = __game; g.player.x = 555; g.player.y = 1010; g.gameCam.yaw = Math.atan2(1401 - 1010, 1112 - 555); });
      await p.waitForTimeout(4000); await p.evaluate(() => { __E.liga = true; }); await p.keyboard.down('w'); await p.waitForTimeout(9000);
      await p.keyboard.up('w'); await conta('nadando até a cachoeira');
      await p.evaluate(() => { __game.ponto('cachoeira'); __E.liga = true; }); await p.waitForTimeout(3500); await conta('cachoeira, primeiros 3,5 s');
      await p.evaluate(() => { __E.liga = true; }); await p.waitForTimeout(8000); await conta('cachoeira, 8 s seguintes');
    }
    if (c === 'joga') {
      // do começo até a cachoeira só com teclado e câmera, sem saltar: desvia quando fica preso
      const onde = () => p.evaluate(() => ({ x: Math.round(__game.player.x), y: Math.round(__game.player.y), vida: __game.player.hp ?? null }));
      await p.evaluate(() => { window.__J = []; let a = performance.now(); (function r() { const b = performance.now(); __J.push(b - a); a = b; requestAnimationFrame(r); })(); });
      const alvos = [[555, 1010], [1000, 1330]], ini = await onde(); let ant = ini, preso = 0, desvio = 0, n = 0; const t0 = Date.now(); console.log('começo', JSON.stringify(ini));
      await p.keyboard.down('Shift'); await p.keyboard.down('w');
      while (alvos.length && Date.now() - t0 < 80000) {
        const [ax, ay] = alvos[0];
        await p.evaluate(([x, y, d]) => { __game.gameCam.yaw = Math.atan2(y - __game.player.y, x - __game.player.x) + d; }, [ax, ay, desvio]);
        await p.waitForTimeout(500); const o = await onde();
        if (Math.hypot(ax - o.x, ay - o.y) < 90) { console.log('chegou', JSON.stringify(o), ((Date.now() - t0) / 1000).toFixed(0) + ' s'); alvos.shift(); }
        if (Math.hypot(o.x - ant.x, o.y - ant.y) < 12) { preso++; desvio = (preso % 2 ? 1 : -1) * Math.min(1.6, 0.5 + 0.3 * preso); } else if (preso) { preso = Math.max(0, preso - 1); if (!preso) desvio = 0; }
        ant = o; if (n++ % 6 === 0) await foto(`joga-${String(n / 6 | 0).padStart(2, '0')}`);
      }
      await p.keyboard.up('w'); await p.keyboard.up('Shift'); await foto('joga-fim');
      const r = await p.evaluate(() => { const L = __J.slice(5).sort((a, b) => a - b); return { quadros: L.length, mediana: +L[L.length >> 1].toFixed(1), p99: +L[Math.floor(L.length * 0.99)].toFixed(1), acima50ms: L.filter((x) => x > 50).length, max: +L.at(-1).toFixed(0) }; });
      console.log('## joga', alvos.length ? 'NÃO chegou' : 'chegou à cachoeira', JSON.stringify(await onde()), JSON.stringify(r));
    }
    if (c === 'longo') {
      // jogo contínuo: anda sem parar entre os lugares conhecidos por MINUTOS e mostra onde o FPS estabiliza com a placa quente.
      // AUTO=1 deixa a qualidade automática ligada. Depois, com a placa ainda quente, desliga uma parte por vez (PARTES=1).
      const placa = () => new Promise((ok) => execFile('nvidia-smi', ['--query-gpu=temperature.gpu,clocks.gr,power.draw,utilization.gpu', '--format=csv,noheader,nounits'], { timeout: 8000 }, (e, s) => ok(e ? null : s.trim().split(',').map((v) => +(+v).toFixed(0)))));
      const TETO = +(process.env.TETO || 87); let quente = false;
      await p.evaluate(([a, n]) => { const q = __game.qualidade; q.auto = a; if (!a) { q.n = n; q.aplica(); } }, [!!process.env.AUTO, NIVEL]);
      // três relógios: o quadro inteiro, o tempo do código e o tempo da placa (consulta do WebGL). Sem os dois últimos não dá para saber quem segura
      console.log('relógio da placa', await p.evaluate(() => {
        if (__game.qualidade.inicio) __game.qualidade.aoMedir = (v) => __G.push(v); // o jogo já mede
        const g = __game, gl = g.renderer.getContext(), X = !g.qualidade.inicio && gl.getExtension('EXT_disjoint_timer_query_webgl2'), pend = []; window.__L = []; window.__G = []; window.__J = [];
        const base = g.pos.render.bind(g.pos); window.__PR = base;
        window.__pinta = base;
        g.pos.render = (...x) => {
          const q = X && pend.length < 8 ? gl.createQuery() : null; if (q) gl.beginQuery(X.TIME_ELAPSED_EXT, q);
          window.__pinta(...x); if (q) { gl.endQuery(X.TIME_ELAPSED_EXT); pend.push(q); }
          while (pend.length && gl.getQueryParameter(pend[0], gl.QUERY_RESULT_AVAILABLE)) { const o = pend.shift(); if (!gl.getParameter(X.GPU_DISJOINT_EXT)) __G.push(gl.getQueryParameter(o, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(o); }
        };
        const raf = window.requestAnimationFrame.bind(window); let a = performance.now();
        window.requestAnimationFrame = (cb) => raf((n) => { const t = performance.now(); if (cb.name === 'frame') { __L.push(t - a); a = t; } cb(n); if (cb.name === 'frame') __J.push(performance.now() - t); });
        return !!X || !!g.qualidade.rel;
      }));
      const zera = () => p.evaluate(() => { __L.length = __G.length = __J.length = 0; });
      const med1 = `(L) => { const s = [...L].sort((a, b) => a - b); return s.length ? +s[s.length >> 1].toFixed(2) : null; }`;
      const lugares = [[555, 1010], [1000, 1330], [470, 262], [-545, 700], [-352, 608]]; let k = 0, ant = [0, 0], preso = 0, desvio = 0, tx = 0;
      const t0 = Date.now(), fim = (+process.env.MINUTOS || 10) * 60000; let marca = t0, temps = [];
      await p.keyboard.down('Shift'); await p.keyboard.down('w');
      while (Date.now() - t0 < fim && !quente) {
        const [ax, ay] = lugares[k % lugares.length];
        const o = await p.evaluate(([x, y, d]) => { const P = __game.player; P.hp = 100; __game.gameCam.yaw = Math.atan2(y - P.y, x - P.x) + d; return [P.x, P.y]; }, [ax, ay, desvio]);
        if (Math.hypot(ax - o[0], ay - o[1]) < 90 || Date.now() - tx > 40000) { k++; tx = Date.now(); }
        if (Math.hypot(o[0] - ant[0], o[1] - ant[1]) < 12) { preso++; desvio = (preso % 2 ? 1 : -1) * Math.min(1.6, 0.5 + 0.3 * preso); } else if (preso) { preso--; if (!preso) desvio = 0; }
        ant = o; await p.waitForTimeout(500);
        if (Date.now() - marca > 30000) {
          marca = Date.now(); const g = await placa(); if (g && g[0] > TETO) quente = true; if (!g) { console.log('placa não responde'); break; }
          const m = await p.evaluate(() => { const M = (L) => { const s = L.splice(0).sort((a, b) => a - b); return s.length ? +s[s.length >> 1].toFixed(1) : null; }, placaMs = M(__G), codigoMs = M(__J), L = __L.splice(0).sort((a, b) => a - b), s = L.reduce((a, b) => a + b, 0), q = __game.qualidade; return { fps: Math.round(1000 * L.length / s), mediana: +L[L.length >> 1].toFixed(1), p99: +L[Math.floor(L.length * 0.99)].toFixed(1), placaMs, codigoMs, desenhos: __game.renderer.info.render.calls, nivel: q.n, res: __game.pos.w + 'x' + __game.pos.h }; });
          console.log('longo', ((Date.now() - t0) / 60000).toFixed(1) + ' min', JSON.stringify(m), 'placa °C, MHz, W, %:', g?.join(' '));
        }
      }
      await p.keyboard.up('w'); await p.keyboard.up('Shift');
      if (quente) console.log('PAROU: passou de ' + TETO + ' °C');
      if (process.env.PARTES && !quente) {
        const nomes = await p.evaluate(() => {
          const g = __game, E = [...g.world.pool.entries.entries()], peso = new Map();
          const grupo = (n) => 'mata ' + n.replace(/@.*/, '').replace(/^\w:/, '').replace(/[-_\d].*/, '');
          for (const [n, e] of E) { const gr = grupo(n), t = (e.geo.index?.count || e.geo.attributes.position.count) / 3 * (e.mesh?.userData.vistas || 0); peso.set(gr, (peso.get(gr) || 0) + t); }
          const some = (lista) => { const A = lista.map((m) => m && [m, m.layers.mask]).filter(Boolean); for (const [m] of A) m.layers.mask = 0; return () => { for (const [m, k] of A) m.layers.mask = k; }; };
          const PR = window.__PR, Q = g.qualidade, F = (window.__F = {
            sombra: () => { g.view.shadows = false; return () => { g.view.shadows = true; }; },
            'sombra toda': () => { g.renderer.shadowMap.enabled = false; for (const m of g.scene.children) if (m.isLight) m.castShadow = false; return () => { g.renderer.shadowMap.enabled = true; for (const m of g.scene.children) if (m.isDirectionalLight) m.castShadow = true; }; },
            espelho: () => { const v = g.water.reflexo; g.water.reflexo = 0; return () => { g.water.reflexo = v; }; },
            'água inteira': () => some([g.water.mesh]),
            feixes: () => { const v = g.pos.constructor && g.pos; const a = g.imagem.feixes; g.imagem.feixes = 0; return () => { g.imagem.feixes = a; }; },
            'oclusão e feixes': () => { window.__pinta = (s, c, o) => PR(s, c, { ...o, nivel: 0 }); return () => { window.__pinta = PR; }; },
            capim: () => some([g.grass.mesh]),
            céu: () => some([g.sky.mesh]),
            'detalhe 0,75': () => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Q), 'detalhe'); Object.defineProperty(Q, 'detalhe', { get: () => 0.75, configurable: true }); g.world.pool.detalhe = 0.75; return () => { delete Q.detalhe; g.world.pool.detalhe = 1; }; },
            'mata inteira': () => some(E.map(([, e]) => e.mesh)),
            'resolução 0,9': () => { Q.n = 3; Q.aplica(); return () => { Q.n = 4; Q.aplica(); }; },
            'resolução 0,8': () => { Q.n = 2; Q.aplica(); return () => { Q.n = 4; Q.aplica(); }; },
          });
          const pes = [...peso].sort((a, b) => b[1] - a[1]).slice(0, 7);
          for (const [gr] of pes) F[gr] = () => some(E.filter(([n]) => grupo(n) === gr).map(([, e]) => e.mesh));
          return { nomes: Object.keys(F), pes: pes.map(([n, t]) => n + ' ' + Math.round(t / 1000) + 'k') };
        });
        console.log('triângulos à vista', nomes.pes.join(', '));
        await p.evaluate(() => { __game.qualidade.auto = false; __game.qualidade.n = 4; __game.qualidade.aplica(); });
        const med = async () => { await p.waitForTimeout(500); await zera(); await p.waitForTimeout(1300); return p.evaluate(`[__L, __G, __J].map(${med1})`); };
        const meio = (v) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };
        for (const onde of (process.env.ONDE || 'cachoeira campo trilha').split(' ')) {
          await p.evaluate((n) => { __game.ponto(n); }, onde); await p.waitForTimeout(6000); const T = {}; let ref = await med(); const R0 = [ref];
          for (let volta = 0; volta < 3; volta++) for (const n of nomes.nomes) {
            await p.evaluate((n) => { window.__volta = __F[n](); }, n); const sem = await med(); await p.evaluate(() => { __volta(); }); const depois = await med();
            (T[n] ||= []).push([0, 1, 2].map((i) => (ref[i] + depois[i]) / 2 - sem[i])); ref = depois; R0.push(ref);
          }
          const L = Object.entries(T).map(([n, v]) => [n, ...[0, 1, 2].map((i) => meio(v.map((x) => x[i])))]);
          console.log('partes', onde, 'quadro, placa, código (ms):', [0, 1, 2].map((i) => meio(R0.map((x) => x[i])).toFixed(1)).join(' ')); for (const [n, a, b, c] of L.sort((a, b) => b[2] - a[2])) console.log('   ', n.padEnd(18), 'quadro', a.toFixed(1), ' placa', b.toFixed(1), ' código', c.toFixed(1));
          const g = await placa(); console.log('   placa °C, MHz, W, %:', g?.join(' '));
          if (g && g[0] > TETO) { console.log('PAROU: passou de ' + TETO + ' °C'); break; }
        }
        await p.evaluate(() => { __game.ponto(); });
      }
    }
    if (c === 'perfil') {
      // para onde vai o tempo do código, andando: amostra de 25 s do processador, por função
      await p.evaluate((n) => { const q = __game.qualidade; q.auto = false; q.n = n; q.aplica(); }, NIVEL);
      const cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
      await p.keyboard.down('Shift'); await p.keyboard.down('w'); await p.waitForTimeout(3000);
      await cdp.send('Profiler.start'); const q0 = await p.evaluate(() => __game.renderer.info.render.frame);
      const quadros = p.evaluate(async () => { let n = 0; const f = performance.now() + 25000; while (performance.now() < f) { await new Promise(requestAnimationFrame); n++; } return n; });
      for (let i = 0; i < 8; i++) { await p.waitForTimeout(3000); await p.evaluate((i) => { __game.player.hp = 100; __game.gameCam.yaw += [0.5, -0.9, 0.6, 0.8, -0.4, 1.2][i % 6]; }, i); }
      const n = await quadros, { profile } = await cdp.send('Profiler.stop'); await p.keyboard.up('w'); await p.keyboard.up('Shift');
      const N = new Map(profile.nodes.map((x) => [x.id, { ...x, eu: 0 }])); profile.samples.forEach((id, i) => { N.get(id).eu += profile.timeDeltas[i] / 1000; });
      const pai = new Map(); for (const x of N.values()) for (const k of x.children || []) pai.set(k, x.id);
      const proprio = new Map(), total = new Map(), nome = (x) => `${x.callFrame.functionName || '(anônima)'}:${x.callFrame.lineNumber + 1}`;
      for (const x of N.values()) { if (!x.eu) continue; proprio.set(nome(x), (proprio.get(nome(x)) || 0) + x.eu); const viu = new Set(); for (let y = x; y; y = N.get(pai.get(y.id))) { const m = nome(y); if (!viu.has(m)) { viu.add(m); total.set(m, (total.get(m) || 0) + x.eu); } } }
      const lista = (M, k) => [...M].sort((a, b) => b[1] - a[1]).slice(0, k).map(([m, v]) => `${(v / n).toFixed(2)} ${m}`).join('\n   ');
      console.log('perfil', n, 'quadros; ms por quadro\n  por função, só ela:\n   ' + lista(proprio, 28) + '\n  com o que ela chama:\n   ' + lista(total, 60));
    }
    if (c === 'fpspontos') {
      // quadros por segundo nos pontos fixos: câmera, hora e clima iguais em qualquer versão
      for (const n of ['trilha', 'rio', 'cachoeira', 'campo', 'noite']) { await p.evaluate((n) => { __game.ponto(n); }, n); await p.waitForTimeout(2500); console.log('fps', n, JSON.stringify(await mede(4))); }
      await p.evaluate(() => { __game.ponto(); });
    }
    if (c === 'pontes') {
      // entra em cada ponte pelas duas pontas e nas beiradas, só com teclado: sobe na hora certa? cai? prende?
      const L = await p.evaluate(() => { const B = __game.world.bridges, r = new Map(); for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const b = B.forChunk(i, j); if (b) r.set(b.id, { id: b.id, x: b.x, y: b.y, dx: b.dx, dy: b.dy, l: b.length, z: b.deckZ, m: B.halfWidth, H: [-1, 1].map((s) => Math.round(__game.world.field.H(b.x + s * b.dx * (b.length / 2 + 30), b.y + s * b.dy * (b.length / 2 + 30)))) }); } return [...r.values()].sort((a, b) => Math.hypot(a.x + 352, a.y - 608) - Math.hypot(b.x + 352, b.y - 608)).slice(0, 3); });
      console.log('pontes', L.length);
      for (const [n, b] of L.entries()) for (const s of [-1, 1]) for (const lado of (process.env.DESVIOS || '0 0.75 1.5').split(' ').map(Number)) {
        await limpa();
        await p.evaluate(([b, s, lado]) => {
          const g = __game, D = b.l / 2 + 110; g.dinos.update = () => {}; const px = -b.dy * lado * b.m, py = b.dx * lado * b.m;
          g.player.x = b.x + s * b.dx * D + px; g.player.y = b.y + s * b.dy * D + py; g.player.z = g.world.field.H(g.player.x, g.player.y) + 4; g.player.hp = 100; g.gameCam.yaw = Math.atan2(-s * b.dy, -s * b.dx);
        }, [b, s, lado]);
        await p.waitForTimeout(n || lado || s > 0 ? 700 : 5000);
        await p.evaluate(([b, s]) => { const g = __game, R = (window.__P = { liga: true, q: [] }); (function r() { if (!R.liga) return; const P = g.player; R.q.push([((P.x - b.x) * b.dx + (P.y - b.y) * b.dy) * s, P.z, g.world.field.H(P.x, P.y), -(P.x - b.x) * b.dy + (P.y - b.y) * b.dx]); requestAnimationFrame(r); })(); }, [b, s]);
        await p.keyboard.down('w'); await p.waitForTimeout(((b.l + 220) / 115) * 1000 + 600); await p.keyboard.up('w');
        const r = await p.evaluate(([b, rastro]) => { __P.liga = false; const q = __P.q; let sobe = 0, em = 0, cedo = 0; for (let i = 1; i < q.length; i++) { const d = q[i][1] - q[i - 1][1]; if (d > sobe) { sobe = d; em = q[i][0]; } if (Math.abs(q[i][0]) > b.l / 2 + 6 && q[i][1] - Math.max(0, q[i][2]) > 12) cedo++; } const meio = q.filter((v) => Math.abs(v[0]) < b.l / 2 - 20).map((v) => v[1]); return { passou: q.at(-1)[0] < -b.l / 2, fim: Math.round(q.at(-1)[0]), maiorSubida: +sobe.toFixed(1), aDaPonta: Math.round(em - b.l / 2), suspensoAntes: cedo, menorNoMeio: Math.round(Math.min(...meio)), ...(rastro ? { rastro: q.filter((_, i) => i % 14 === 0).map((v) => v.map(Math.round).join(' ')).join(' | ') } : {}) }; }, [b, !!process.env.RASTRO]);
        console.log('ponte', b.id, 'tabua', Math.round(b.z), 'margens', b.H.join('/'), 'lado', s, 'desvio', lado, JSON.stringify(r)); if (!lado && s < 0) await foto(`ponte-${n}`);
      }
    }
    if (c === 'capiponte') {
      // a capivara mansa segue o jogador pela ponte, entrando no meio e rente ao corrimão, e outra só anda ao lado da entrada
      const L = await p.evaluate(() => { const B = __game.world.bridges, r = new Map(); for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const b = B.forChunk(i, j); if (b) r.set(b.id, { id: b.id, x: b.x, y: b.y, dx: b.dx, dy: b.dy, l: b.length }); } return [...r.values()].sort((a, b) => Math.hypot(a.x + 352, a.y - 608) - Math.hypot(b.x + 352, b.y - 608)).slice(0, 3); });
      for (const b of L) for (const s of [-1, 1]) for (const [modo, v] of [['atravessa', 0], ['atravessa', 17], ['atravessa', -22], ['passa ao lado', 20]]) {
        await p.evaluate(([b, s, v, modo]) => {
          const g = __game, c = g.capy, P = g.player, em = (u, w) => [b.x + s * u * b.dx - w * b.dy, b.y + s * u * b.dy + w * b.dx]; g.dinos.update = () => {};
          // atravessa: o jogador espera do outro lado; passa ao lado: cruza a frente da cabeceira, de um lado para o outro
          const [ax, ay] = modo === 'atravessa' ? em(b.l / 2 + 80, v) : em(b.l / 2 + 15, 130), [bx, by] = modo === 'atravessa' ? em(-b.l / 2 - 90, 0) : em(b.l / 2 + 15, -190);
          P.x = bx; P.y = by; P.z = g.world.field.H(bx, by) + 4; P.vx = P.vy = 0; P.hp = 100; c.tamed = true; c.x = ax; c.y = ay; c.z = g.world.field.H(ax, ay) + 1; c.vx = c.vy = 0; c.state = 'follow';
        }, [b, s, v, modo]);
        await p.waitForTimeout(60);
        console.log('capi', b.id, s, modo, v, JSON.stringify(await p.evaluate(async ([b, s, modo]) => {
          const g = __game, c = g.capy; let salto = 0, extra = 0, nada = 0, sobe = 0, n = 0, a = [c.x, c.y, c.z], t0 = performance.now();
          while (performance.now() - t0 < 6500) { await new Promise(requestAnimationFrame); const d = Math.hypot(c.x - a[0], c.y - a[1]), k = Math.hypot(c.vx, c.vy) / 60; salto = Math.max(salto, d); extra = Math.max(extra, d - k * 2); sobe = Math.max(sobe, Math.abs(c.z - a[2])); if (c.swimming) nada++; n++; a = [c.x, c.y, c.z]; }
          const u = ((c.x - b.x) * b.dx + (c.y - b.y) * b.dy) * s; return { fim: Math.round(u), chegou: modo === 'atravessa' ? u < -b.l / 2 + 20 : Math.hypot(c.x - g.player.x, c.y - g.player.y) < 115, maiorSalto: +salto.toFixed(1), alemDoPasso: +extra.toFixed(1), maiorDegrau: +sobe.toFixed(1), nadou: +(nada / n).toFixed(2) };
        }, [b, s, modo])));
        if (process.env.LARGURA) console.log('  empurrão por raio (u: raio=para onde vai):', await p.evaluate(([b, s]) => { const g = __game, ph = g.world.physics, o = []; for (let u = 100; u >= -110; u -= 10) for (const r of [12, 14, 16, 20]) { const x = b.x + s * u * b.dx, y = b.y + s * u * b.dy, bod = ph.bodiesNear(x, y), z = ph.groundAt(x, y, g.capy.z > 5 ? 26 : 26, bod), e = { x, y, z, grounded: true }; ph.pushOut(e, r, 52, bod); const d = Math.hypot(e.x - x, e.y - y); if (d > 0.5) o.push(`${u}: ${r}=${(((e.x - b.x) * b.dx + (e.y - b.y) * b.dy) * s - u).toFixed(1)},${(-(e.x - b.x) * b.dy + (e.y - b.y) * b.dx).toFixed(1)} z${z.toFixed(0)}`); } return o.join(' | ') + ' || capi ' + [((g.capy.x - b.x) * b.dx + (g.capy.y - b.y) * b.dy) * s, -(g.capy.x - b.x) * b.dy + (g.capy.y - b.y) * b.dx, g.capy.z, g.capy.vx, g.capy.vy].map((v) => v.toFixed(1)).join(' ') + ' ' + g.capy.state; }, [b, s]));
      }
    }
    if (c === 'some') {
      // nada pode sumir nem trocar à vista: corre reto e gira, contando por quadro as peças carregadas e as desenhadas
      await p.evaluate(() => {
        const g = __game, W = g.world, U = W.pool, S = W.streamer, B = (window.__S = { q: [], liga: false }), u = W.update.bind(W);
        W.update = (dt, x, y) => {
          u(dt, x, y); if (!B.liga) return;
          // leva o jogador em linha reta, no passo de quem corre: aqui interessa o mapa, não o caminho
          if (B.anda) { g.player.x += Math.cos(0.75) * 230 * dt; g.player.y += Math.sin(0.75) * 230 * dt; }
          let n = 0, v = 0, falta = 0; for (const e of U.entries.values()) { n += e.n; if (e.mesh && e.name !== 'longe') v += e.mesh.userData.vistas || 0; }
          const ci = Math.floor(x / 1024), cj = Math.floor(y / 1024); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (!S.chunks.has((ci + i) + ',' + (cj + j))) falta++;
          B.q.push({ n, v, falta, yaw: g.gameCam.yaw, x: Math.round(x), y: Math.round(y), pes: g.player.z - W.groundAt(x, y, g.player.z + 40) });
        };
        g.player.x = -352; g.player.y = 608; g.gameCam.yaw = 0.75; g.player.noclip = true; // atravessa os troncos: aqui interessa o mapa, não o caminho
      });
      await p.waitForTimeout(6000); await p.evaluate(() => { __S.liga = __S.anda = true; });
      for (let i = 0; i < 36; i++) { await p.screenshot({ path: `${saida}/some-${String(i).padStart(2, '0')}.jpg`, quality: 80, type: 'jpeg' }); await p.waitForTimeout(400); if (i === 24) await p.evaluate(() => { window.__g = setInterval(() => { __game.gameCam.yaw += 0.05; }, 16); }); }
      await p.evaluate(() => clearInterval(window.__g));
      await p.evaluate(() => { __S.liga = false; });
      console.log('## some', JSON.stringify(await p.evaluate(() => {
        const q = __S.q, r = { quadros: q.length, faltaPerto: q.filter((a) => a.falta).length, quedaCarregadas: 0, quedaVistas: 0, onde: null, andou: Math.round(Math.hypot(q.at(-1).x - q[0].x, q.at(-1).y - q[0].y) / 48), pesNoAr: Math.max(...q.map((a) => a.pes)).toFixed(1), pesAfundam: Math.min(...q.map((a) => a.pes)).toFixed(1) };
        for (let i = 1; i < q.length; i++) { r.quedaCarregadas = Math.max(r.quedaCarregadas, 1 - q[i].n / q[i - 1].n); if (Math.abs(q[i].yaw - q[i - 1].yaw) < 0.002) { const d = 1 - q[i].v / q[i - 1].v; if (d > r.quedaVistas) { r.quedaVistas = d; r.onde = [i, q[i].x, q[i].y, q[i - 1].v, q[i].v]; } } }
        return r;
      })));
    }
    if (c === 'tira') {
      // tira de quadros: o bicho anda em terreno limpo e a câmera vai ao lado, na altura das patas
      await p.evaluate(() => { const g = __game; g.ponto('campo'); g.view.semRecorte = true; });
      await p.waitForTimeout(2500); await limpa();
      for (const [k, vel, dist] of [['onca', 85, 150], ['onca', 180, 150], ['onca', 420, 190], ['amazon', 55, 620]]) {
        await p.evaluate(([k, vel, dist]) => {
          const g = __game, D = g.dinos, W = g.world; for (const d of D.todos) d.body?.dispose(); D.todos = [];
          // reta mais plana e seca por perto
          let bom = null; for (let i = 0; i < 4000; i++) { const a = i * 2.4, r = 100 + i * 1.2, x = g.player.x + Math.cos(a) * r, y = g.player.y + Math.sin(a) * r, b = i * 0.7; let mi = 1e9, ma = -1e9, sujo = 0; for (let s = 0; s <= 700; s += 50) { const X = x + Math.cos(b) * s, Y = y + Math.sin(b) * s, h = W.groundZ(X, Y); mi = Math.min(mi, h); ma = Math.max(ma, h); for (const lado of [0, 110, 220]) sujo += W.streamer.propsNear(X - Math.sin(b) * lado, Y + Math.cos(b) * lado, 110).length; } if (mi < 8) continue; const nota = ma - mi + sujo * 60; if (!bom || nota < bom[0]) bom = [nota, x, y, b]; }
          const [, x, y, b] = bom, d = D.spawn(k, x, y); d.scale = 1; d.a = b; d.z = W.groundZ(x, y); let s = 0; window.__d = d;
          d.think = (dt) => { d.state = 'walk'; d.want = d.speed = vel; d.a = b; s += vel * dt; if (s > 700) { s = 0; d.x = x; d.y = y; } };
          d.okGround = () => true;
          g.grass && (g.grass.visible = false); if (g.grass?.mesh) g.grass.mesh.visible = false;
          g.gameCam.update = () => { const lx = -Math.sin(b), ly = Math.cos(b), h = W.groundZ(d.x, d.y), alto = k === 'amazon' ? 90 : 30; g.camera.position.set(d.x + lx * dist, Math.max(h + alto, W.groundZ(d.x + lx * dist, d.y + ly * dist) + 14), d.y + ly * dist); g.camera.lookAt(d.x, h + (k === 'amazon' ? 95 : 22), d.y); g.gameCam.target.set(d.x, h, d.y); };
        }, [k, vel, dist]);
        await p.waitForTimeout(1800);
        for (let i = 0; i < 6; i++) { await p.waitForTimeout(60); await foto(`tira-${k}-${vel}-${i}`); }
      }
    }
    if (c === 'patas') {
      // onças paradas em 40 lugares da mata, sempre os mesmos: altura do pé sobre o chão embaixo dele
      await limpa();
      console.log('patas', JSON.stringify(await p.evaluate(() => {
        const g = __game, D = g.dinos, P = g.player, F = g.world.field, H = [], incl = []; let n = 0;
        for (let i = 0; i < 400 && n < 40; i++) {
          const a = i * 2.4, r = 150 + i * 6, x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r, h = F.H(x, y), s = F.slope(x, y);
          if (h < 12 || s > 0.6) continue;
          const d = D.spawn('onca', x, y); d.scale = 1; d.a = i; d.z = g.world.groundZ(x, y); d.think = () => { d.state = 'idle'; d.want = 0; d.x = x; d.y = y; };
          for (let k = 0; k < 90; k++) D.update(1 / 30, P, []);
          if (d.body) { n++; incl.push(s); d.body.group.updateMatrixWorld(true);
            for (const l of d.body.legs) { const e = l.chain[l.chain.length - 1].matrixWorld.elements; H.push([l.front ? 1 : 0, e[13] - g.world.groundZ(e[12], e[14])]); } }
          d.dead = true; d.x = 1e6; d.deadT = 1e6;
        }
        // cada par (frente, trás) tem a sua altura de repouso do osso: o erro é o que foge dela
        const E = []; for (const f of [0, 1]) { const v = H.filter((q) => q[0] === f).map((q) => q[1]).sort((p, q) => p - q), m = v[v.length >> 1]; E.push(...v.map((q) => Math.abs(q - m))); }
        E.sort((p, q) => p - q); const cm = (q) => +(E[Math.floor(E.length * q)] / 0.48).toFixed(1);
        return { oncas: n, mediana_cm: cm(0.5), p90_cm: cm(0.9), max_cm: cm(0.999), inclinacao: +(incl.reduce((p, q) => p + q, 0) / n).toFixed(2) };
      })));
    }
    if (c === 'fuga') {
      // dois minutos de caverna cheia em segundos: ninguém pode sair do salão nem passar do teto
      console.log('fuga', JSON.stringify(await p.evaluate(() => {
        const g = __game, D = g.dinos, h = g.cave.hall, F = g.world.field, P = g.player, fora = [], ini = D.todos.filter((d) => d.sp.cave).map((d) => [d.kind, Math.round(d.x), Math.round(d.y), Math.round(d.z)]);
        let alto = -1e9, folga = 1e9;
        // primeiro com o jogador do lado de fora: bicho escondido também não pode sair do lugar
        let longe = 0; const m = g.cave.mouth; P.x = m.x + (m.x - h.x); P.y = m.y + (m.y - h.y); P.z = F.H(P.x, P.y);
        for (let i = 0; i < 3600; i++) { P.dead = false; D.update(1 / 30, P, []); for (const d of D.todos) if (d.sp.cave) longe = Math.max(longe, Math.hypot(d.x - h.x, d.y - h.y) / h.r); }
        P.x = h.x; P.y = h.y; P.z = h.floor + 5;
        for (let i = 0; i < 3600; i++) {
          const a = i / 200; P.x = h.x + Math.cos(a) * h.r * 0.4; P.y = h.y + Math.sin(a) * h.r * 0.4; P.dead = false;
          D.update(1 / 30, P, []);
          for (const d of D.todos) if (d.sp.cave && d.body) {
            const c = d.chest || [d.x, d.y, d.z], r = Math.hypot(d.x - h.x, d.y - h.y) / h.r, H = F.H(c[0], c[1]); folga = Math.min(folga, H - c[2]); alto = Math.max(alto, c[2] - h.floor);
            if ((r > 0.75 || c[2] > H - 20) && fora.length < 12 && !fora.some((o) => o[0] === d.kind + d.id)) fora.push([d.kind + d.id, d.state, i, Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), 'chao ' + Math.round(H), 'r ' + r.toFixed(2), 'teto ' + Math.round(d.body.th || 0), 'z ' + Math.round(d.z)]);
          }
        }
        // sai de novo: agora cada bicho tem a última pose guardada
        let depois = 0, quem = null; P.x = m.x + (m.x - h.x); P.y = m.y + (m.y - h.y); P.z = F.H(P.x, P.y);
        for (let i = 0; i < 9000; i++) { P.dead = false; D.update(1 / 30, P, []); for (const d of D.todos) if (d.sp.cave) { const r = Math.hypot(d.x - h.x, d.y - h.y) / h.r; if (r > depois) { depois = r; quem = [d.kind, Math.round(d.x), Math.round(d.y), Math.round(d.z)]; } } }
        return { saiuDepois: +depois.toFixed(2), quem, longeEscondido: +longe.toFixed(2), salao: [h.x, h.y, h.r, h.floor].map(Math.round), H: Math.round(F.H(h.x, h.y)), boca: [g.cave.mouth.x, g.cave.mouth.y].map(Math.round), ini, folga: Math.round(folga), alto: Math.round(alto), fora };
      })));
    }
    if (c === 'exposicao') {
      await p.evaluate(() => __game.ponto('campo')); await p.waitForTimeout(3000);
      console.log('exposicao', JSON.stringify(await p.evaluate(() => {
        const g = __game, R = g.renderer, meia = (h) => { const e = (h >> 10) & 31, m = h & 1023, s = h >> 15 ? -1 : 1; return s * (e ? (e === 31 ? NaN : 2 ** (e - 15) * (1 + m / 1024)) : 2 ** -14 * (m / 1024)); };
        const le = (t) => { const b = new Uint16Array(t.width * t.height * 4); R.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return b; };
        const q = (t) => { const b = le(t), L = []; for (let k = 0; k < b.length; k += 4 * Math.max(1, Math.floor(t.width * t.height / 40000))) L.push(0.2126 * meia(b[k]) + 0.7152 * meia(b[k + 1]) + 0.0722 * meia(b[k + 2])); L.sort((a, b) => a - b); return [0.05, 0.5, 0.95].map((f) => +L[Math.floor(L.length * f)].toFixed(4)); };
        const e = meia(le(g.pos.exp[0])[0]);
        return { log_media: +e.toFixed(3), media: +Math.exp(e).toFixed(4), cena: q(g.pos.rt), comNevoa: q(g.pos.luz), temporal: q(g.pos.hist[0]), curva: R.toneMapping, exp: R.toneMappingExposure, espaco: R.outputColorSpace, amostras: g.pos.rt.samples, meio: R.capabilities.isWebGL2 };
      })));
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
