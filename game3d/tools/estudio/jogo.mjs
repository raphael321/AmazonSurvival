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
  await p.evaluate(() => { window.__ABRIU = new Set(__game.renderer.info.programs.map((x) => x.id)); });
  console.log('abertura', JSON.stringify(await p.evaluate(() => window.__abertura || null)));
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
    if (c === 'entra') { // entra na caverna andando, da mata até o salão, e mostra os piores quadros
      await limpa(); await p.evaluate(() => { const g = __game, c = g.cave, m = c.mouth, q = c.path[8], l = Math.hypot(q.x - m.x, q.y - m.y), x = m.x - (q.x - m.x) / l * 420, y = m.y - (q.y - m.y) / l * 420; Object.assign(g.player, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0 }); g.gameCam.yaw = Math.atan2(m.y - y, m.x - x); g.gameCam.dist = 200; });
      await p.keyboard.press('Shift'); // a primeira tecla liga o som, que não é da caverna
      await p.waitForTimeout(7000);
      await p.evaluate(() => { const g = __game, P = g.cave.path, S = (window.__E = { q: [], sh: g.renderer.info.programs.length, fim: false }); let k = 0, a = performance.now(); (function r() { const b = performance.now(), J = g.player; S.q.push([b - a, Math.round(J.x), Math.round(J.y), Math.round(J.z)]); a = b; while (k < P.length - 1 && Math.hypot(P[k].x - J.x, P[k].y - J.y) < 90) k++; g.gameCam.yaw = Math.atan2(P[k].y - J.y, P[k].x - J.x); if (!S.fim) requestAnimationFrame(r); })(); });
      await p.keyboard.down('Shift'); await p.keyboard.down('w'); await p.waitForFunction(() => Math.hypot(__game.player.x - __game.cave.hall.x, __game.player.y - __game.cave.hall.y) < 450, null, { timeout: 45000 }).catch(() => console.log('entra: não chegou ao salão')); await p.keyboard.up('w'); await p.keyboard.up('Shift');
      console.log('entra', JSON.stringify(await p.evaluate(() => { const S = __E, q = S.q.slice(5).map((x, i) => [...x, i]), L = q.map((x) => x[0]).sort((x, y) => x - y); S.fim = true; return { quadros: q.length, segundos: +(L.reduce((x, y) => x + y, 0) / 1000).toFixed(1), mediana: +L[L.length >> 1].toFixed(1), p99: +L[Math.floor(L.length * 0.99)].toFixed(1), piores: q.sort((x, y) => y[0] - x[0]).slice(0, 5).map((x) => [+x[0].toFixed(0), ...x.slice(1)]), shadersNovos: __game.renderer.info.programs.length - S.sh }; }))); await foto('entra');
    }
    if (c === 'desce') { // o passo no túnel (andando e correndo), a pedra da entrada por fora e o aviso com a picareta guardada
      await limpa(); await p.evaluate(() => { try { __game.mochila.poe('picareta', 1); } catch {} });
      for (const [n, l, f] of [['frente', 0, 420], ['lado', 520, 60], ['outro', -520, 60], ['tras', 60, -640]]) { await p.evaluate(([l, f]) => { const g = __game, c = g.cave, m = c.mouth, [fx, fy] = c.site.front, x = m.x + fy * l + fx * f, y = m.y - fx * l + fy * f; Object.assign(g.player, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, vz: 0 }); g.gameCam.yaw = Math.atan2(m.y - y, m.x - x); g.gameCam.dist = 240; }, [l, f]); await p.waitForTimeout(3500); await foto('pedra-' + n); }
      for (const corre of [0, 1]) for (const volta of [0, 1]) {
        await p.evaluate((v) => { const g = __game, P = g.cave.path, S = (window.__D = { fim: false }), i = v ? 24 : 10; let k = i; Object.assign(g.player, { x: P[i].x, y: P[i].y, z: P[i].floor + 4, vx: 0, vy: 0, vz: 0 }); g.gameCam.dist = 170; (function r() { const J = g.player; while (k > 2 && k < P.length - 1 && Math.hypot(P[k].x - J.x, P[k].y - J.y) < 90) k += v ? -1 : 1; g.gameCam.yaw = Math.atan2(P[k].y - J.y, P[k].x - J.x); if (!S.fim) requestAnimationFrame(r); })(); }, volta);
        if (corre) await p.keyboard.down('Shift'); await p.keyboard.down('w'); await p.waitForTimeout(900);
        const v = await p.evaluate(async () => { const J = __game.player, t = performance.now(); let d = 0, x = J.x, y = J.y, z0 = J.z; while (performance.now() - t < 2200) { await new Promise(requestAnimationFrame); d += Math.hypot(J.x - x, J.y - y); x = J.x; y = J.y; } __D.fim = true; return { velocidade: Math.round((d * 1000) / (performance.now() - t)), alturas: [Math.round(z0), Math.round(J.z)] }; });
        if (!volta) await foto('desce-' + (corre ? 'corre' : 'anda')); await p.keyboard.up('w'); if (corre) await p.keyboard.up('Shift'); console.log(corre ? 'correndo' : 'andando', volta ? 'subindo' : 'descendo', JSON.stringify(v));
      }
      await p.evaluate(() => { const g = __game, v = g.cave.minerios.veios[0], x = v.x + v.n[0] * 66, y = v.y + v.n[1] * 66; g.inv.sel = 'maos'; Object.assign(g.player, { x, y, z: v.chao + 3, vx: 0, vy: 0, vz: 0, angle: Math.atan2(v.y - y, v.x - x) }); g.gameCam.yaw = g.player.angle + 0.45; g.gameCam.dist = 95; });
      await p.waitForTimeout(1300); await foto('aviso'); console.log('aviso', await p.evaluate(() => __game.inv.id + ' | ' + JSON.stringify(__game.avisos?.textos)));
    }
    if (c === 'gruta') { // a caverna por dentro: túnel, salão, galerias, minério de perto; e a mineração com clique de verdade
      await limpa();
      const vai = (x, y, z, ax, ay, dist = 170, incl) => p.evaluate(([x, y, z, ax, ay, d, i]) => { const g = __game; Object.assign(g.player, { x, y, z: z + 3, vx: 0, vy: 0, vz: 0, attack: null, angle: Math.atan2(ay - y, ax - x) }); g.gameCam.yaw = Math.atan2(ay - y, ax - x); g.gameCam.dist = d; if (i !== undefined) g.gameCam.pitch = i; }, [x, y, z, ax, ay, dist, incl]);
      const L = await p.evaluate(() => { const c = __game.cave, G = c.gruta, h = c.hall, e = G.entra, em = (a, d) => [h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, h.floor], q = (p) => [p.x, p.y, p.floor];
        return { tunel: [q(c.path[14]), q(c.path[20])], entrada: [em(e, 390), em(e + 3.1, 200)], salao: [em(e + 1.7, 270), em(e + 4.6, 250)], pilar: [em(e + 3.6, 300), em(e + 0.6, 200)], ...Object.fromEntries(G.galerias.flatMap((g, i) => [['galeria' + i, [q(g.pts[6]), q(g.pts[10])]], ['camara' + i, [q(g.pts[g.pts.length - 2]), q(g.cam)]]])) }; });
      const B = await p.evaluate(() => { const c = __game.cave, m = c.mouth, q = c.path[8], l = Math.hypot(q.x - m.x, q.y - m.y), f = [(q.x - m.x) / l, (q.y - m.y) / l], em = (d) => { const x = m.x + f[0] * d, y = m.y + f[1] * d; return [x, y, d < 0 ? __game.world.groundZ(x, y) : c.gruta.chao(x, y, q.floor + 30) ?? q.floor]; }; return { fora: em(-330), beira: em(-110), dentro: em(120), olha: em(400) }; });
      for (const n of ['fora', 'beira', 'dentro']) { await vai(...B[n], B.olha[0], B.olha[1]); await p.waitForTimeout(1500); await foto('boca-' + n); }
      for (const [n, [a, b]] of Object.entries(L)) { await vai(...a, b[0], b[1]); await p.waitForTimeout(1300); await foto('gruta-' + n); if (['tunel', 'entrada', 'salao', 'camara1'].includes(n)) console.log(n, JSON.stringify(await mede(3))); }
      const V = await p.evaluate(() => __game.combat ? __game.cave.minerios.veios.map((v) => ({ tipo: v.tipo, x: v.x, y: v.y, z: v.chao, n: v.n })) : null), vistos = new Set();
      await p.evaluate(() => { const g = __game; if (g.mochila) { g.mochila.poe('picareta', 1); g.inv.sel = 'picareta'; } });
      for (const v of V || []) { if (vistos.has(v.tipo)) continue; vistos.add(v.tipo); const t = Math.atan2(v.n[1], v.n[0]) + 0.35; await vai(v.x + Math.cos(t) * 84, v.y + Math.sin(t) * 84, v.z, v.x, v.y, 95); await p.evaluate(() => { __game.gameCam.yaw += 0.45; }); await p.waitForTimeout(1200); await foto('minerio-' + v.tipo); console.log(v.tipo, JSON.stringify(await p.evaluate(() => __game.avisos?.textos))); }
      const v = V && V.find((q) => q.tipo === 'malaquita');
      if (v) { // bate até soltar um pedaço, fotografa a pancada e recolhe com E
        await vai(v.x + v.n[0] * 66, v.y + v.n[1] * 66, v.z, v.x, v.y, 120); await p.waitForTimeout(700);
        for (let k = 0; k < 2; k++) { await p.evaluate(() => { const g = __game; g.player.attack = { t: 0, hit: false, aim: g.player.angle }; g.player.attack.golpe = g.player.escolheGolpe(g.player, g.player.attack); }); await p.waitForFunction(() => __game.player.attack?.hit, null, { timeout: 5000 }); await foto('bate-' + k); await p.waitForFunction(() => !__game.player.attack, null, { timeout: 5000 }); }
        await p.waitForTimeout(900); await foto('solto'); const e = await p.evaluate(() => { const m = __game.cave.minerios.lista.find((q) => q.estado === 'chao'); if (m) { __game.player.x += (m.pos.x - __game.player.x) * 0.5; __game.player.y += (m.pos.z - __game.player.y) * 0.5; } return m && m.tipo; }); await p.keyboard.press('KeyE'); await p.waitForTimeout(900); await foto('recolhe');
        console.log('minerou', e, 'na mochila', JSON.stringify(await p.evaluate(() => __game.cave.minerios.lista.filter((q) => q.estado !== 'rocha').map((q) => q.tipo + ' ' + q.estado))));
      }
      console.log('fim', JSON.stringify(await p.evaluate(() => { const i = __game.renderer.info; return { geometrias: i.memory.geometries, texturas: i.memory.textures, shaders: i.programs.length }; })));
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
    if (c === 'cutia') {
      // a cutia na mata, de perto: farejando, comendo sentada, vigiando, correndo em série e abatida
      await p.evaluate(() => __game.ponto('onca')); await p.waitForTimeout(1500);
      await p.evaluate(() => {
        const g = __game; for (const d of g.dinos.list) if (!d.sp.cave) d.x = 1e5; g.capy.x += 1e4;
        const d = window.__c = g.dinos.spawn('cutia', 505, 236); d.a = 2.2; d.think = (dt) => { const e = window.__poe || {}, vai = (k, a) => { d[k] = (d[k] || 0) + (a - (d[k] || 0)) * Math.min(1, dt * 6); }; Object.assign(d, e); vai('fareja', e.state === 'fareja' ? 1 : 0); vai('senta', e.state === 'come' || e.state === 'vigia' ? 1 : 0); vai('maos', e.state === 'come' ? 1 : 0); }; d.scale = 1;
        g.gameCam.corpo = () => {};
        g.gameCam.update = () => { const [r, h] = window.__cam || [48, 14], b = 0.75; g.camera.position.set(d.x + Math.cos(b) * r, d.z + h, d.y + Math.sin(b) * r); g.camera.lookAt(d.x, d.z + 8, d.y); g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y); };
      });
      for (const [nome, est] of [['parada', { state: 'idle', want: 0 }], ['fareja', { state: 'fareja', want: 0 }], ['come', { state: 'come', want: 0 }], ['vigia', { state: 'vigia', want: 0 }]]) {
        await p.evaluate((e) => { window.__poe = { ...e, timer: 9 }; }, est); await p.waitForTimeout(2200); await foto('cutia-' + nome);
      }
      await p.evaluate(() => { window.__cam = [260, 60]; }); await p.waitForTimeout(700); await foto('cutia-longe');
      await p.evaluate(() => { window.__cam = [110, 34]; window.__poe = { state: 'walk', want: 27 }; }); await p.waitForTimeout(1200); for (let i = 0; i < 3; i++) await foto('cutia-anda' + i);
      await p.evaluate(() => { window.__poe = { state: 'flee', want: 330 }; }); await p.waitForTimeout(350); for (let i = 0; i < 3; i++) await foto('cutia-corre' + i);
      await p.evaluate(() => { window.__poe = {}; window.__cam = [60, 34]; Object.assign(__c, { x: 505, y: 236, a: 2.2, speed: 0 }); __c.damage(50); }); await p.waitForTimeout(2500); await foto('cutia-abatida');
      console.log('cutia', JSON.stringify(await mede()));
    }
    if (c === 'paca') {
      // a paca de perto na mata, de dia para ver a pele e de noite como ela vive; depois na beira do rio, nadando e mergulhando
      await p.evaluate(() => __game.ponto('onca')); await p.waitForTimeout(1500);
      await p.evaluate(() => {
        const g = __game; for (const d of g.dinos.list) if (!d.sp.cave) d.x = 1e5; g.capy.x += 1e4;
        const d = window.__c = g.dinos.spawn('paca', 505, 236); d.a = 2.2; d.scale = 1; d.think = (dt) => { const e = window.__poe || {}, vai = (k, a) => { d[k] = (d[k] || 0) + (a - (d[k] || 0)) * Math.min(1, dt * 5); }; Object.assign(d, e); vai('fareja', e.state === 'come' ? 1 : 0); vai('rest', e.state === 'rest' ? 1 : 0); vai('fundo', e.mergulha ? 1 : 0); };
        g.gameCam.corpo = () => {};
        g.gameCam.update = () => { const [r, h, b = 0.75] = window.__cam || [58, 16]; g.camera.position.set(d.x + Math.cos(b) * r, d.z + h, d.y + Math.sin(b) * r); g.camera.lookAt(d.x, d.z + 7, d.y); g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y); };
      });
      for (const [nome, est, cam] of [['parada', { state: 'idle', want: 0 }], ['cara', { state: 'idle', want: 0 }, [40, 14, 1.75]], ['costas', { state: 'idle', want: 0 }, [55, 34, -0.6]], ['come', { state: 'come', want: 0 }], ['deitada', { state: 'rest', want: 0 }]]) {
        await p.evaluate(([e, c]) => { window.__poe = { ...e, timer: 9 }; window.__cam = c; }, [est, cam || [58, 16]]); await p.waitForTimeout(2400); await foto('paca-' + nome);
      }
      await p.evaluate(() => { window.__cam = [100, 30]; window.__poe = { state: 'walk', want: 24 }; }); await p.waitForTimeout(1200); await foto('paca-anda'); await p.evaluate(() => { window.__poe = { state: 'flee', want: 265 }; }); await p.waitForTimeout(500); for (let i = 0; i < 2; i++) await foto('paca-corre' + i);
      await p.evaluate(() => { const g = __game, f = g.world.field; let m = null; for (let r = 100; r < 2600 && !m; r += 40) for (let a = 0; a < 6.28 && !m; a += 0.2) { const x = 505 + Math.cos(a) * r, y = 236 + Math.sin(a) * r; if ([0, 1, 2, 3].every((k) => f.H(x + Math.cos(k * 1.57) * 120, y + Math.sin(k * 1.57) * 120) < -40)) m = [x, y]; }
        Object.assign(__c, { x: m[0], y: m[1], z: 0, speed: 0, swim: 1 }); Object.assign(g.player, { x: m[0] + 300, y: m[1] }); window.__cam = [90, 30]; window.__poe = { state: 'walk', want: 30 }; }); await p.waitForTimeout(3500); await foto('paca-nada'); await p.evaluate(() => { window.__poe = { state: 'flee', want: 60, mergulha: true }; }); await p.waitForTimeout(1800); await foto('paca-mergulha');
      await p.evaluate(() => { window.__poe = {}; window.__cam = [70, 34]; Object.assign(__game.player, { x: 505 + 200, y: 236 }); Object.assign(__c, { x: 505, y: 236, a: 2.2, speed: 0, swim: 0, fundo: 0 }); __c.damage(50); }); await p.waitForTimeout(3500); await foto('paca-abatida');
      console.log('paca', JSON.stringify(await mede()));
    }
    if (c === 'acampa') {
      // de noite ao pé do fogo, com uma onça dando a volta; onde existe paliçada, mede sem ela, com ela e com ela só escondida
      await p.evaluate(() => {
        const g = __game, F = g.obras.fogos[0], P = g.player, W = g.world; g.ponto('noite'); g.ponto(); g.tempoSettings.relogio = g.tempoSettings.automatico = false; g.tempo.pula('sol', 22);
        const J = (window.__J = { liga: false, q: [], g: [], p: {} }); g.qualidade.aoMedir = (v) => J.liga && J.g.push(v);
        for (const k of ['noite', 'dinos', 'obras']) if (g[k]) { const f = g[k].update; g[k].update = function (...x) { const t = performance.now(), v = f.apply(this, x); if (J.liga) J.p[k] = (J.p[k] || 0) + performance.now() - t; return v; }; }
        { const w = g.renderer.shadowMap, f = w.render; w.render = function (...x) { const t = performance.now(), v = f.apply(this, x); if (J.liga) J.p.sombras = (J.p.sombras || 0) + performance.now() - t; return v; }; }
        Object.assign(P, { x: F.x + 62, y: F.y, z: W.groundZ(F.x + 62, F.y), vx: 0, vy: 0 });
        g.capy.x = F.x + 9000; g.dinos.todos = g.dinos.todos.filter((d) => (d.body?.dispose(), false)); g.dinos.spotFor = () => null;
        const d = window.__o = g.dinos.spawn('onca', F.x + 420, F.y); // a mesma volta em qualquer versão, para a placa desenhar o mesmo
        d.think = (dt) => { const a = Math.atan2(d.y - F.y, d.x - F.x) + 0.5, r = 330; d.state = 'walk'; d.timer = 9; d.steer(dt, Math.atan2(F.y + Math.sin(a) * r - d.y, F.x + Math.cos(a) * r - d.x), 90, W); };
        window.__cerca = []; window.__ergue = () => { const n = 7, M = 48, R = 1.5 / Math.tan(Math.PI / n) * M, T = Object.getPrototypeOf(g.scene.matrix).constructor;
          for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, x = F.x + Math.cos(a) * R, y = F.y + Math.sin(a) * R; __cerca.push(g.obras.poeMovel(i ? 'palicada' : 'portao', new T().makeRotationY(Math.PI / 2 - a).scale({ x: M, y: M, z: M }).setPosition(x, W.field.H(x, y), y), {}, true)); } };
        const upd = g.gameCam.update.bind(g.gameCam); window.__fora = 0;
        g.gameCam.update = (...x) => { P.hp = 100; if (F.lenha !== undefined) F.lenha = 1; if (!__fora) return upd(...x); g.camera.position.set(F.x - 430, F.z + 230, F.y + 330); g.camera.lookAt(F.x, F.z + 30, F.y); g.gameCam.target.set(P.x, P.z + 72, P.y); };
      });
      const r = {}, volta = async (nome) => { for (const fora of [0, 1]) {
        await p.evaluate((f) => { window.__fora = f; }, fora); await p.waitForTimeout(2500);
        const m = await p.evaluate(async (fora) => { const g = __game, y0 = g.gameCam.yaw, q = [], t0 = performance.now(), I = g.renderer.info; let a = t0; Object.assign(__J, { g: [], p: {}, liga: true });
          while (a - t0 < 7000) { await new Promise(requestAnimationFrame); const n = performance.now(); q.push(n - a); a = n; if (!fora) g.gameCam.yaw = y0 + (n - t0) / 7000 * 6.283; } __J.liga = false; g.gameCam.yaw = y0;
          I.autoReset = false; I.reset(); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); const mil = Math.round(I.render.triangles / 2000), des = Math.round(I.render.calls / 2); I.autoReset = true;
          const f = (v) => +v.toFixed(2), n = q.length, s = [...q].sort((x, y) => x - y); return { fps: Math.round(1000 * n / s.reduce((x, y) => x + y)), p99: f(s[Math.floor(n * 0.99)]), maior: f(s[n - 1]), placa: f(__J.g.reduce((x, y) => x + y, 0) / (__J.g.length || 1)), partes: Object.fromEntries(Object.entries(__J.p).map(([k, v]) => [k, f(v / n)])), mil_triangulos: mil, desenhos: des }; }, fora);
        r[nome + (fora ? ' de fora' : ' de dentro')] = m; console.log('acampa', nome, fora ? 'de fora' : 'de dentro', JSON.stringify(m)); await foto(`acampa-${nome}-${fora ? 'fora' : 'dentro'}`); } };
      await volta('sem cerca');
      if (await p.evaluate(() => !!__game.noite)) { await p.evaluate(() => { __ergue(); }); await p.waitForTimeout(1500); await volta('com cerca'); await volta('com cerca de novo');
        console.log('acampa abrigo', JSON.stringify(await p.evaluate(() => [__game.noite.abrigo?.tipo, __game.noite.cerco?.fechado]))); }
    }
    if (c === 'filme') {
      // paca e cutia em quadros seguidos: andando de lado, nadando, e de noite paradas e andando
      const { writeFile } = await import('node:fs/promises');
      await p.evaluate(() => __game.ponto('onca')); await p.waitForTimeout(1500);
      await p.evaluate(() => {
        const g = __game, W = g.world, f = W.field; for (const d of g.dinos.list) if (!d.sp.cave) d.x = 1e5; g.capy.x += 1e4; g.dinos.spotFor = () => null; g.gameCam.corpo = () => {};
        let m = null, agua = null; // corredor vazio e plano, com a câmera do lado direito
        for (let r = 60; r < 1500; r += 60) for (let a = 0; a < 6.28; a += 0.5) for (let h = 0; h < 6.28; h += 0.4) { const x = 505 + Math.cos(a) * r, y = 236 + Math.sin(a) * r; let nota = 0, z0 = W.groundZ(x, y);
          for (let t = 0; t <= 200 && nota > -3; t += 40) for (const l of [0, 40, 80]) { const X = x + Math.cos(h) * t - Math.sin(h) * l, Y = y + Math.sin(h) * t + Math.cos(h) * l, z = W.groundZ(X, Y); if (z < 6 || !W.isFree(X, Y, 26)) nota--; nota -= Math.abs(z - z0) / 200; } if (!m || nota > m.nota) m = { nota, x, y, h }; }
        for (let r = 100; r < 2600 && !agua; r += 40) for (let a = 0; a < 6.28 && !agua; a += 0.2) { const x = 505 + Math.cos(a) * r, y = 236 + Math.sin(a) * r; if ([0, 1, 2, 3, 4, 5, 6, 7].every((k) => f.H(x + Math.cos(k * 0.785) * 130, y + Math.sin(k * 0.785) * 130) < -40)) agua = { x, y, h: a + 1.57 }; }
        window.__L = { terra: m, agua }; let d = null;
        window.__monta = (kind, onde, est, hora) => { if (d) d.x = 1e5; const q = __L[onde], k = kind === 'cutia' ? 80 : 0, o = { x: q.x + Math.cos(q.h) * k, y: q.y + Math.sin(q.h) * k, h: q.h }; g.tempo.pula('sol', hora); d = g.dinos.spawn(kind, o.x, o.y); d.scale = 1; d.a = o.h; d.think = () => { d.a = o.h; Object.assign(d, est, { timer: 9 }); }; Object.assign(g.player, { x: o.x - Math.cos(o.h) * 260, y: o.y - Math.sin(o.h) * 260 }); g.pos.novo = true;
          const b = o.h + Math.PI / 2; g.gameCam.update = () => { g.camera.position.set(d.x + Math.cos(b) * 62, d.z + 18, d.y + Math.sin(b) * 62); g.camera.lookAt(d.x, d.z + (onde === 'agua' ? 1 : 8), d.y); g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y); }; };
        window.__filma = async (ms, n) => { const B = [], cv = g.renderer.domElement, t0 = performance.now(); while (B.length < n) { await new Promise(requestAnimationFrame); if (performance.now() - t0 >= B.length * ms) B.push(await createImageBitmap(cv, { resizeWidth: 960, resizeHeight: 540, resizeQuality: 'high' })); }
          const o = document.createElement('canvas'); o.width = 960; o.height = 540; const x = o.getContext('2d'); return B.map((i) => { x.drawImage(i, 0, 0); return o.toDataURL('image/jpeg', 0.92); }); };
      });
      for (const [nome, kind, onde, est, hora, ms, n] of [['anda', 'paca', 'terra', { state: 'walk', want: 24 }, 15, 75, 12], ['nada', 'paca', 'agua', { state: 'walk', want: 30 }, 15, 110, 9], ['noite', 'paca', 'terra', { state: 'walk', want: 24 }, 22, 90, 9], ['noite-cutia', 'cutia', 'terra', { state: 'idle', want: 0 }, 22, 200, 3], ['tarde-cutia', 'cutia', 'terra', { state: 'idle', want: 0 }, 18.2, 200, 3]]) {
        await p.evaluate((x) => __monta(...x), [kind, onde, est, hora]); await p.waitForTimeout(2600);
        for (const [i, u] of (await p.evaluate(([ms, n]) => __filma(ms, n), [ms, n])).entries()) await writeFile(`${saida}/${nome}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      }
      console.log('filme corredor', (await p.evaluate(() => __L.terra.nota)).toFixed(1));
    }
    if (c === 'cutia-foge') {
      // a cutia disparando, de lado e de perto, num corredor livre de plantas: quadros seguidos da arrancada e do galope
      await p.evaluate(() => __game.ponto('onca')); await p.waitForTimeout(1500);
      const F = await p.evaluate(async () => {
        const g = __game, W = g.world, P = g.player; for (const d of g.dinos.list) if (!d.sp.cave) d.x = 1e5; g.capy.x += 1e4;
        let melhor = null; // o corredor mais vazio e plano perto do ponto, com a câmera do lado direito dele
        for (let r = 100; r < 1500; r += 60) for (let a = 0; a < 6.28; a += 0.5) for (let h = 0; h < 6.28; h += 0.4) {
          const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; let nota = 0, z0 = W.groundZ(x, y);
          for (let t = 0; t <= 640 && nota > -3; t += 40) for (const l of [0, 40, 80]) { const X = x + Math.cos(h) * t - Math.sin(h) * l, Y = y + Math.sin(h) * t + Math.cos(h) * l, z = W.groundZ(X, Y); if (z < 6 || !W.isFree(X, Y, 26)) nota--; nota -= Math.abs(z - z0) / 200; if (!l) z0 = z; }
          if (!melhor || nota > melhor.nota) melhor = { nota, x, y, h };
        }
        const m = melhor; P.x = m.x - Math.cos(m.h) * 300; P.y = m.y - Math.sin(m.h) * 300; P.z = W.groundZ(P.x, P.y);
        const d = g.dinos.spawn('cutia', m.x, m.y); d.scale = 1; d.a = m.h; let foge = false; d.think = () => { d.a = m.h; d.state = foge ? 'flee' : 'idle'; d.want = foge ? 330 : 0; d.timer = 9; };
        g.gameCam.corpo = () => {}; const b = m.h + Math.PI / 2;
        g.gameCam.update = () => { g.camera.position.set(d.x + Math.cos(b) * 62, d.z + 16, d.y + Math.sin(b) * 62); g.camera.lookAt(d.x, d.z + 8, d.y); g.gameCam.target.set(P.x, P.z + 72, P.y); };
        await new Promise((ok) => setTimeout(ok, 5000));
        const B = [], cv = g.renderer.domElement; foge = true; const t0 = performance.now();
        while (performance.now() - t0 < 1500) { await new Promise(requestAnimationFrame); const t = performance.now() - t0; if (B.length < 90) B.push([Math.round(t), Math.round(d.speed), await createImageBitmap(cv, { resizeWidth: 960, resizeHeight: 540, resizeQuality: 'high' })]); }
        const o = document.createElement('canvas'); o.width = 960; o.height = 540; const x = o.getContext('2d'); return { nota: m.nota, F: B.map(([t, v, i]) => { x.drawImage(i, 0, 0); return [t, v, o.toDataURL('image/jpeg', 0.9)]; }) };
      });
      const { writeFile } = await import('node:fs/promises'); for (const [i, [, , u]] of F.F.entries()) await writeFile(`${saida}/foge-${String(i).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      console.log('cutia-foge corredor', F.nota.toFixed(1), F.F.map(([t, v]) => t + 'ms:' + v).join(' '));
    }
    if (c === 'trovao') {
      await limpa(); await perto(200);
      await poe('amazon', 500, 0, {}); await poe('onca', 350, 250, {});
      const est = () => p.evaluate(() => __game.dinos.todos.map((d) => [d.kind, d.state, Math.round(d.speed)]).concat([['capivara', __game.capy.state]]));
      await p.waitForTimeout(500); console.log('antes do trovão', JSON.stringify(await est()));
      await p.evaluate(() => __game.avisa?.('trovao', { dist: 300, forca: 0.9 }));
      await p.waitForTimeout(700); console.log('depois do trovão', JSON.stringify(await est())); await foto('trovao');
    }
    if (c === 'harpia') {
      // pousada vista do chão e de perto, decolagem, planeio e pouso; o tempo dela anda só quando a cena manda, para a foto sair no instante certo
      await limpa();
      const est = await p.evaluate(async () => {
        const g = __game, H = g.harpia, up = H.update.bind(H); for (let i = 0; i < 200 && H.estado === 'espera'; i++) await new Promise((r) => setTimeout(r, 50));
        const Q = (window.__H = { falta: 0, up, cam: { chao: 1, fov: 55 } }); H.update = (dt, ...a) => { const d = Math.min(dt, Q.falta); Q.falta -= d; H.eventos.length = 0; if (d > 0) up(d, ...a); };
        Q.volta = [g.gameCam.update, g.gameCam.corpo]; g.gameCam.corpo = () => {};
        g.gameCam.update = () => { const c = g.camera, P = H.P, k = Q.cam; if (k.chao) { const ax = P.x - g.player.x, ay = P.z - g.player.y, l = Math.hypot(ax, ay) || 1; c.position.set(g.player.x + ax / l * 40, g.player.z + 80, g.player.y + ay / l * 40); } else c.position.set(P.x + Math.sin(H.rumo + k.a) * k.d * 48, P.y + k.y * 48, P.z + Math.cos(H.rumo + k.a) * k.d * 48); c.fov = k.fov || 40; c.updateProjectionMatrix(); c.lookAt(P.x, P.y + 10, P.z); g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y); };
        g.view.semRecorte = true; const G = H.galho; return { estado: H.estado, sp: G?.arv.sp, folhas: G?.folhas, alto_m: +((H.P.y - g.player.z) / 48).toFixed(1), dist_m: +(Math.hypot(H.P.x - g.player.x, H.P.z - g.player.y) / 48).toFixed(1) };
      });
      console.log('harpia', JSON.stringify(est));
      const cam = (k) => p.evaluate((k) => { __H.cam = k; __game.pos.novo = true; }, k), anda = async (s) => { await p.evaluate((s) => { __H.falta = s; }, s); await p.waitForFunction(() => __H.falta <= 1e-6); await p.waitForTimeout(450); }, agora = () => p.evaluate(() => { const H = __game.harpia; return `${H.estado} ${H.rel.toFixed(2)} vel ${(H.V.length() / 48).toFixed(1)}`; });
      await cam({ chao: 1, fov: 55 }); await anda(0.5); await foto('harpia-chao'); await cam({ chao: 1, fov: 14 }); await p.waitForTimeout(500); await foto('harpia-chao-zoom');
      await cam({ a: 0.7, d: 4.2, y: 0.5 }); await p.waitForTimeout(500); await foto('harpia-galho');
      await cam({ a: 1.1, d: 6, y: 0.4 }); await p.evaluate(() => { __game.harpia.espera = -1; });
      for (const [i, s] of [0.28, 0.12, 0.12, 0.2, 0.3, 0.5].entries()) { await anda(s); await foto('harpia-sai' + i); console.log('sai', i, await agora()); }
      await anda(3); await cam({ a: 0.8, d: 7, y: 2 }); await anda(2); await foto('harpia-voa-cima'); console.log(await agora());
      await cam({ chao: 1, fov: 30 }); await anda(1.5); await foto('harpia-voa-chao');
      await p.evaluate(() => { __game.harpia.voltas = -1; }); await cam({ a: 1.0, d: 7, y: 0.6 });
      for (let i = 0; i < 160; i++) { await p.evaluate(() => { __H.falta = 0.3; }); await p.waitForFunction(() => __H.falta <= 1e-6); if ((await agora()).startsWith('pousa ')) break; }
      console.log('galho', await p.evaluate(() => { const H = __game.harpia, G = H.galho, r = H.curvaP.rumo, a = Math.atan2(G.pos.x - G.arv.x, G.pos.z - G.arv.y); __H.cam = { a: Math.atan2(Math.sin(a - r), Math.cos(a - r)) > 0 ? 0.9 : -0.9, d: 6, y: 0.5 }; return G.arv.sp + (G.seco ? ' seco' : ' com folhas'); }));
      const falta = await p.evaluate(() => __game.harpia.curvaP.T - __game.harpia.rel); console.log('pousa em', falta.toFixed(2)); let r = falta;
      for (const [i, q] of [1.6, 0.9, 0.45, 0.2, 0.02, -0.25, -0.5, -0.9].entries()) { if (r - q > 0) await anda(r - q); r = q; await foto('harpia-pousa' + i); console.log('pousa', i, await agora()); }
      // custo: a mesma vista com e sem ela, alternadas
      await cam({ a: 0.7, d: 4.2, y: 0.5 }); await p.evaluate(() => { const H = __game.harpia; H.update = (dt, ...a) => { H.espera = 99; H.rel = 0; if (!__H.some) __H.up(dt, ...a); H.corpo.grupo.visible = !__H.some; }; });
      const T = [[], []]; for (let v = 0; v < 8; v++) { await p.evaluate((x) => { __H.some = x; }, v % 2 === 1); await p.waitForTimeout(300); const m = await mede(1.5); T[v % 2].push(m.fps); }
      console.log('fps com ela', T[0].join(' '), '| sem ela', T[1].join(' '));
      await p.evaluate(() => { [__game.gameCam.update, __game.gameCam.corpo] = __H.volta; __game.harpia.update = __H.up; __game.view.semRecorte = false; });
    }
    if (c === 'harpia-provas') {
      // cada motivo para sair do galho, no jogo de verdade: trovão, árvore cortada, gente chegando; e chuva, noite, caverna e som
      await limpa(); await p.waitForFunction(() => __game.harpia.estado !== 'espera', null, { timeout: 15000 });
      await p.evaluate(() => { const H = __game.harpia, s = __game.som, toca = s.toca.bind(s); window.__S = []; s.toca = (n, ...r) => { if (String(n).startsWith('harpia')) __S.push(n + ' ' + (+r[0]).toFixed(2)); return toca(n, ...r); }; H.volta = () => { H.estado = 'espera'; H.prox = 0; H.galho = null; }; });
      const novo = async () => { await p.evaluate(() => __game.harpia.volta()); await p.waitForFunction(() => __game.harpia.estado === 'pousada' && __game.harpia.rel > 2.3, null, { timeout: 15000 }); await p.evaluate(() => { __game.harpia.espera = 60; }); };
      const saiu = (ms) => p.waitForFunction(() => ['decola', 'voa'].includes(__game.harpia.estado), null, { timeout: ms }).then(() => 'saiu', () => 'NÃO saiu');
      await novo(); console.log('parada, sem motivo:', await saiu(3000));
      await p.evaluate(() => __game.avisa('trovao', { dist: 300, forca: 0.9, x: __game.player.x + 300, y: __game.player.y })); console.log('trovão:', await saiu(3000));
      await novo(); await p.evaluate(() => { __game.world.cut.add(__game.harpia.galho.arv.id); __game.world.pool.dirty = true; }); console.log('árvore cortada:', await saiu(2000));
      await novo(); const v = await p.evaluate(() => { const g = __game, G = g.harpia.galho.pos; g.player.x = G.x + 180; g.player.y = G.z; g.player.z = g.world.groundZ(G.x + 180, G.z); return +(Math.hypot(G.x - g.player.x, G.y - g.player.z, G.z - g.player.y) / 48).toFixed(1); }); console.log('gente a', v, 'm:', await saiu(2500));
      console.log('sons pedidos', JSON.stringify(await p.evaluate(() => [__S, ['harpia_1', 'harpia_2'].map((n) => n + ' ' + !!__game.som.buf?.[n])])));
      await novo(); await p.evaluate(() => __game.tempo.pula('chuva', 14.75)); await p.waitForTimeout(3000);
      const ch = await p.evaluate(async () => { const H = __game.harpia; if (H.estado !== 'pousada') H.volta(); await new Promise((r) => setTimeout(r, 1500)); const a = H.espera, t = H.t; await new Promise((r) => setTimeout(r, 2000)); return { estado: H.estado, chuva: +(+__game.CLIMA.chuva).toFixed(2), gasto_por_s: +((a - H.espera) / (H.t - t)).toFixed(2) }; }); console.log('chuva', JSON.stringify(ch));
      const cam = () => p.evaluate(() => { const g = __game, H = g.harpia, u = g.gameCam.update; g.view.semRecorte = true; if (!g.gameCam.livreH) { g.gameCam.livreH = u; g.gameCam.update = () => { const c = g.camera; c.position.set(H.P.x + Math.sin(H.rumo + 0.7) * 260, H.P.y + 50, H.P.z + Math.cos(H.rumo + 0.7) * 260); c.fov = 42; c.updateProjectionMatrix(); c.lookAt(H.P.x, H.P.y + 6, H.P.z); }; } });
      await cam(); await p.waitForTimeout(1200); await foto('prova-chuva');
      await p.evaluate(() => __game.tempo.pula('sol', 22)); await p.waitForTimeout(1500); await foto('prova-noite'); console.log('noite: estado', await p.evaluate(() => __game.harpia.estado));
      await p.evaluate(() => { const g = __game, h = g.cave.hall; if (g.gameCam.livreH) g.gameCam.update = g.gameCam.livreH; g.player.x = h.x; g.player.y = h.y; g.player.z = h.floor + 5; }); await p.waitForTimeout(2500);
      console.log('na caverna: visível', await p.evaluate(() => __game.harpia.corpo.grupo.visible));
    }
    if (c === 'harpia-filme') {
      // filme quadro a quadro (24 por segundo) com o relógio do jogo inteiro na mão: decola, plana e pousa. Depois: ffmpeg -framerate 24 -i filme-%04d.jpg
      await limpa(); await p.waitForFunction(() => __game.harpia.estado !== 'espera', null, { timeout: 15000 });
      await p.evaluate(() => {
        const g = __game, H = g.harpia, raf = window.requestAnimationFrame.bind(window), Q = (window.__F = { t: performance.now(), fila: [], raf, pos: null });
        window.requestAnimationFrame = (cb) => { Q.fila.push(cb); return 0; };
        Q.passo = async () => { Q.t += 1000 / 24; const L = Q.fila; Q.fila = []; for (const f of L) f(Q.t); await new Promise(raf); };
        g.view.semRecorte = true; g.gameCam.corpo = () => {};
        g.gameCam.update = () => { const c = g.camera, P = H.P, k = Q.pos; if (k) c.position.set(...k); else c.position.set(P.x + Math.sin(H.rumo + 2.5) * 260, P.y + 85, P.z + Math.cos(H.rumo + 2.5) * 260); c.fov = 42; c.updateProjectionMatrix(); c.lookAt(P.x, P.y + 6, P.z); g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y); };
        // câmera parada perto do galho, do lado livre do tronco
        Q.mira = (G, rumo) => { const a = Math.atan2(G.pos.x - G.arv.x, G.pos.z - G.arv.y), s = Math.sin(a - rumo) > 0 ? 1 : -1, b = rumo + s * 0.75; Q.pos = [G.pos.x + Math.sin(b) * 330, G.pos.y + 50, G.pos.z + Math.cos(b) * 330]; };
        Q.mira(H.galho, H.rumo); H.espera = 0.7; H.prox = 9;
      });
      await p.waitForTimeout(300);
      let n = 0; const roda = async (ate, grava = true) => { for (let i = 0; i < 24 * 40; i++) { const e = await p.evaluate(async (a) => { await __F.passo(); return new Function('H', 'return ' + a)(__game.harpia); }, ate); if (grava) await foto('filme-' + String(n++).padStart(4, '0')); if (e) return; } };
      await roda("H.estado === 'decola' && H.rel > 3.2"); await roda("H.estado === 'voa' && H.rel > 4", false);
      await p.evaluate(() => { __F.pos = null; }); await roda('true', false); await p.evaluate(() => { __F.ate = __game.harpia.t + 3; }); await roda('H.t > __F.ate');
      await p.evaluate(() => { __game.harpia.voltas = -1; }); await roda("H.estado === 'pousa'", false); await p.evaluate(() => { const H = __game.harpia; __F.mira(H.galho, H.curvaP.rumo); });
      await roda("H.estado !== 'pousa' || H.curvaP.T - H.rel < 2.6", false); await roda("H.estado === 'pousada' && H.rel > 1.3"); console.log('quadros', n, await p.evaluate(() => __game.harpia.galho.arv.sp));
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
      await p.evaluate(() => { window.__J = []; let a = performance.now(); (function r() { const b = performance.now(); __J.push(b - a); a = b; if (!window.__paraQ) requestAnimationFrame(r); })(); });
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
    if (c === 'lanca') {
      // tecla 5; clique estoca; F ou botão direito arremessa: a vida do bicho cai? a lança crava e volta para a mão?
      const N = (o) => JSON.stringify(o), est = () => p.evaluate(() => ({ na_mao: __game.inv.id, lancas: __game.inv.lancas, noAr: __game.combat.lancas.map((l) => ({ presa: l.presa, bicho: !!l.bicho })), golpe: __game.player.attack?.golpe?.nome }));
      await p.evaluate(() => { __game.ponto('campo'); __game.ponto(); __game.tempoSettings.automatico = __game.tempoSettings.relogio = false; }); await p.waitForTimeout(3000); await limpa(); await perto(200);
      const vida = (id) => p.evaluate((id) => { const d = __game.dinos.todos.find((q) => q.id === id); return d ? { hp: d.hp, morto: !!d.dead, estado: d.state, d: Math.round(Math.hypot(d.x - __game.player.x, d.y - __game.player.y)) } : 'sumiu'; }, id);
      const mira = (id) => p.evaluate(async (id) => { // o centro da tela no corpo do bicho, como faria quem joga
        const g = __game, d = g.dinos.todos.find((q) => q.id === id); let X = 0, Y = 0;
        for (let k = 0; k < 60; k++) { await new Promise(requestAnimationFrame); const m = d.pelvis; if (!m) continue; const o = g.camera.position, v = [m[0] - o.x, m[2] - o.y, m[1] - o.z], e = g.camera.matrixWorldInverse.elements, em = (l) => e[l] * v[0] + e[l + 4] * v[1] + e[l + 8] * v[2], Z = -em(2); X = em(0) / Z; Y = em(1) / Z; g.gameCam.yaw += X * 0.3; g.gameCam.pitch -= Y * 0.3; }
        return [X, Y].map((q) => +q.toFixed(3)); }, id);
      await p.keyboard.press('5'); await p.waitForTimeout(700); console.log('lança na mão', N(await est()));
      await p.mouse.move(960, 540);
      for (const [kind, frente] of [['onca', 95], ['amazon', 130]]) {
        await limpa(); const id = await poe(kind, frente, 0, { fixo: 1, state: 'idle', want: 0, a: 0 }); await p.waitForTimeout(900); const antes = await vida(id);
        for (let k = 0; k < 2; k++) { await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up(); await p.waitForTimeout(300); await foto(`lanca-estoca-${kind}-${k}`); await p.waitForTimeout(1300); }
        console.log('estocada', kind, frente, N(antes), '->', N(await vida(id)), N(await est()));
      }
      for (const [kind, frente, modo] of [['onca', 330, 'F'], ['amazon', 420, 'direito'], ['onca', 600, 'F']]) {
        await limpa(); await p.evaluate(() => { __game.inv.lancas = 1; }); const id = await poe(kind, frente, 0, { fixo: 1, state: 'idle', want: 0, a: 0 }); await p.waitForTimeout(900);
        const antes = await vida(id), erro = await mira(id); if (modo === 'F') await p.keyboard.press('f'); else { await p.mouse.down({ button: 'right' }); await p.waitForTimeout(40); await p.mouse.up({ button: 'right' }); }
        const traj = []; for (let k = 0; k < 9; k++) { await p.waitForTimeout(170); if (k === 2 || k === 5) await foto(`lanca-voa-${kind}-${frente}-${k}`); traj.push(await p.evaluate((id) => { const l = __game.combat.lancas[0], d = __game.dinos.todos.find((q) => q.id === id); return l ? [Math.round(l.g.position.x - d.x), Math.round(l.g.position.z - d.y), Math.round(l.g.position.y - d.z), l.presa ? (l.bicho ? 'no bicho' : 'cravada') : 'voa'].join(' ') : '-'; }, id)); }
        console.log('arremesso', modo, kind, frente, 'mira fora do centro', N(erro), N(antes), '->', N(await vida(id)), N(await est()), '\n   lança em relação ao bicho:', traj.join(' | '));
      }
      // vai até a lança e recolhe
      await p.waitForTimeout(2500); const re = await p.evaluate(async () => { const g = __game, l = g.combat.lancas[0]; if (!l) return 'sem lança no chão'; g.player.x = l.g.position.x + 30; g.player.y = l.g.position.z; g.player.z = g.world.groundZ(g.player.x, g.player.y); await new Promise((k) => setTimeout(k, 1200)); return { lancas: g.inv.lancas, noChao: g.combat.lancas.length }; });
      console.log('recolher', N(re));
      // bicho solto, vindo para cima
      await limpa(); await p.evaluate(() => { __game.inv.lancas = 1; __game.player.hp = 100; }); const id = await poe('onca', 300, 0, {}); const h0 = await vida(id); let n = 0;
      for (let k = 0; k < 14; k++) { await p.evaluate((id) => { const g = __game, d = g.dinos.todos.find((q) => q.id === id); if (d) { const f = g.gameCam.basis().fwd, a0 = Math.atan2(f[1], f[0]), a1 = Math.atan2(d.y - g.player.y, d.x - g.player.x); window.__giro = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)); g.gameCam.yaw += window.__giro; } }, id); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up(); n++; await p.waitForTimeout(950); const v = await vida(id); if (v === 'sumiu' || v.morto) break; }
      console.log('onça solta', N(h0), '->', N(await vida(id)), 'cliques', n, 'vida do jogador', await p.evaluate(() => Math.round(__game.player.hp)));
    }
    if (c === 'som') {
      // não dá para ouvir daqui: mede o nível que sai do jogo em cada situação e se tudo carregou
      await p.mouse.click(960, 540); await p.waitForTimeout(3500);
      await p.evaluate(() => { const s = __game.som, A = (window.__an = s.ac.createAnalyser()); A.fftSize = 8192; s.geral.connect(A); });
      const nivel = (ms) => p.evaluate(async (ms) => { const A = __an, b = new Float32Array(A.fftSize); let pico = 0, soma = 0, n = 0, t0 = performance.now(); while (performance.now() - t0 < ms) { await new Promise((k) => setTimeout(k, 90)); A.getFloatTimeDomainData(b); for (const v of b) { const x = Math.abs(v); if (x > pico) pico = x; soma += v * v; n++; } } return { mediaDb: +(10 * Math.log10(soma / n + 1e-12)).toFixed(1), pico: +pico.toFixed(2) }; }, ms);
      console.log('som', await p.evaluate(() => __game.som.ac.state + ' carregados: ' + Object.keys(__game.som.buf).length + ' ' + Object.keys(__game.som.buf).join(' ')));
      for (const n of ['campo', 'cachoeira', 'trilha', 'noite']) { await p.evaluate((n) => { __game.ponto(n); }, n); await p.waitForTimeout(5000); console.log('som em', n, JSON.stringify(await nivel(2500))); }
      await p.evaluate(() => { __game.ponto('campo'); __game.ponto(); }); await p.waitForTimeout(4000); await limpa();
      console.log('parado', JSON.stringify(await nivel(1500))); await p.keyboard.down('w'); console.log('andando', JSON.stringify(await nivel(3000))); await p.keyboard.up('w');
      for (const n of ['1', '2', '5']) { await p.keyboard.press(n); await p.waitForTimeout(500); const m = nivel(1100); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up(); console.log('golpe da arma', n, JSON.stringify(await m)); }
      if (await p.evaluate(() => !!__game.som.buf.rosnado)) for (const [n, v] of [['rosnado', 0.75], ['carne', 0.7], ['vento', 0.34], ['madeira', 0.8]]) { await p.waitForTimeout(700); const m = nivel(700); await p.evaluate(([n, v]) => __game.som.toca(n, v), [n, v]); console.log('só o som', n, v, JSON.stringify(await m)); }
      const tr = nivel(9000).catch((e) => String(e).slice(0, 200)); await p.evaluate(() => { __game.tempo.pula('chuva', 14.75); __game.avisa('trovao', { dist: 300, forca: 0.9, x: __game.player.x + 300, y: __game.player.y }); }).catch((e) => console.log('aviso do trovão falhou:', String(e).slice(0, 300))); console.log('trovão', JSON.stringify(await tr));
    }
    if (c === 'sombra') {
      // peso do mapa de sombra do sol, trocando o tamanho na mesma página: tempo da placa por quadro e foto de cada um
      for (const n of (process.env.PONTOS || 'campo trilha cachoeira').split(' ')) {
        const R = {};
        for (let v = 0; v < 4; v++) for (const T of [2048, 3072]) {
          await p.evaluate(([n, T, v]) => { const g = __game; if (!v) g.ponto(n); g.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) { o.shadow.mapSize.set(T, T); o.shadow.map?.dispose(); o.shadow.map = null; } }); }, [n, T, v]);
          await p.waitForTimeout(v ? 1200 : T > 2048 ? 1200 : 9000);
          const m = await p.evaluate(async () => { const L = [], q = __game.qualidade; q.aoMedir = (x) => L.push(x); const t0 = performance.now(); let k = 0; while (performance.now() - t0 < 3000) { await new Promise(requestAnimationFrame); k++; } q.aoMedir = null; L.sort((a, b) => a - b); return [L[L.length >> 1], L.reduce((a, b) => a + b, 0) / L.length, k / 3]; });
          (R[T] ||= []).push(m); if (v === 3) await foto(`sombra-${n}-${T}`);
        }
        console.log('sombra', n, Object.entries(R).map(([T, l]) => T + ': placa ' + l.map((m) => m[1].toFixed(2)).join(' ') + ' ms, fps ' + l.map((m) => m[2].toFixed(0)).join(' ')).join(' | '));
      }
    }
    if (c === 'mata' || c === 'giro') {
      // mata fechada: os lugares com mais plantas rasteiras fora da trilha, e a própria trilha, com a câmera do jogo
      await p.evaluate(() => { const g = __game; g.ponto('trilha'); g.ponto(); });
      await p.waitForTimeout(6000);
      const lug = await p.evaluate(() => {
        const g = __game, F = g.world.field, P = []; for (const c of g.world.streamer.chunks.values()) if (c.lod < 2) for (const q of c.props.list || []) if (q.x !== undefined) P.push([q.x, q.y]);
        const x0 = g.player.x, y0 = g.player.y, L = [];
        for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const x = x0 + i * 90, y = y0 + j * 90; if (F.H(x, y) < 12 || F.slope(x, y) > 0.35 || F.trilha?.peso(x, y) > 0.01) continue; let n = 0; for (const [a, b] of P) if (Math.hypot(a - x, b - y) < 220) n++; L.push([Math.round(x), Math.round(y), n]); }
        L.sort((a, b) => b[2] - a[2]); const R = []; for (const l of L) if (R.length < 3 && R.every((r) => Math.hypot(r[0] - l[0], r[1] - l[1]) > 350)) R.push(l);
        const t = F.trilha, q = t.ramos[0].p; let m = q[0], md = 1e9; for (const e of q) { const d = Math.hypot(e.x - x0, e.y - y0); if (d < md) { md = d; m = e; } }
        return [['trilha', Math.round(m.x), Math.round(m.y), 0], ...R.map((r, i) => ['mata' + (i + 1), ...r])]; });
      console.log('lugares', JSON.stringify(lug));
      const vai = (x, y, yaw) => p.evaluate(([x, y, yaw]) => { const g = __game; Object.assign(g.player, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, hp: 100 }); g.gameCam.yaw = yaw; g.gameCam.pitch = 0.3; g.gameCam.dist = 270; g.gameCam.idle = 0; g.view.semRecorte = false; g.dinos.todos = g.dinos.todos.filter((d) => (d.body?.dispose(), false)); }, [x, y, yaw]);
      for (const [n, x, y] of lug) {
        if (c === 'mata') {
          const R = [];
          for (const yaw of [0.6, 2.7, 4.8]) {
            await vai(x, y, yaw); await p.waitForTimeout(2500); if (yaw === 0.6) await foto('mata-' + n);
            await p.evaluate(() => { window.__L = []; __game.qualidade.aoMedir = (v) => __L.push(v); });
            await p.keyboard.down('w'); await p.waitForTimeout(400); const m = await mede(5); await p.keyboard.up('w');
            const o = await p.evaluate(([x, y]) => { __game.qualidade.aoMedir = null; const L = __L.sort((a, b) => a - b); return [L[L.length >> 1] || 0, Math.hypot(__game.player.x - x, __game.player.y - y) / 48]; }, [x, y]);
            R.push(m.fps + ' fps, pior 1% ' + m.piorQuadro1pct_ms + ' ms, placa ' + o[0].toFixed(1) + ' ms, andou ' + o[1].toFixed(0) + ' m'); }
          console.log('mata', n, R.join(' | '));
        } else {
          // gira a 360 graus por segundo contados em quadros e guarda quadros seguidos, já com o antisserrilhado
          await vai(x, y, 0.6); await p.waitForTimeout(3000);
          const F = await p.evaluate(async () => {
            const g = __game, cv = g.renderer.domElement, B = []; const orig = g.gameCam.update; let k = 0; g.gameCam.update = function (dt, ...a) { if (k < 90) g.gameCam.yaw += 6 * Math.PI / 180; k++; return orig.call(this, dt, ...a); };
            while (k < 96) { await new Promise(requestAnimationFrame); if (k >= 20 && B.length < 12 || k >= 90) B.push([k, await createImageBitmap(cv, { resizeWidth: 960, resizeHeight: 540, resizeQuality: 'high' })]); }
            g.gameCam.update = orig; const o = document.createElement('canvas'); o.width = 960; o.height = 540; const c = o.getContext('2d'); return B.map(([k, b]) => { c.drawImage(b, 0, 0); return [k, o.toDataURL('image/jpeg', 0.9)]; }); });
          const { writeFile } = await import('node:fs/promises'); for (const [i, [k, u]] of F.entries()) await writeFile(`${saida}/giro-${n}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
          console.log('giro', n, F.map((q) => q[0]).join(' '));
        }
      }
    }
    if (c === 'travada') {
      // maior quadro na cachoeira e na caverna, na primeira visita e andando, e os shaders criados já com o jogo aberto.
      // TRACO=1 grava também o que o Chrome e o processo da placa faziam (traco.json na pasta de saída)
      console.log('memoria', JSON.stringify(await p.evaluate(() => { const i = __game.renderer.info; return { geometrias: i.memory.geometries, texturas: i.memory.textures, shaders: i.programs.length }; })));
      await p.evaluate(() => {
        const g = __game, gl = g.renderer.getContext(), T = (window.__T = { q: [], liga: false, a: null });
        const novo = () => ({ gl: 0, pior: [0, ''], vao: [0, ''], comp: 0, dentro: 0 }); T.a = novo(); let fimGL = 0, ult = '';
        const P = Object.getPrototypeOf(gl); for (const m of Object.getOwnPropertyNames(P)) { const d = Object.getOwnPropertyDescriptor(P, m); if (typeof d.value !== 'function' || m === 'constructor') continue; const f = d.value;
          gl[m] = function (...x) { const t = performance.now(), A = T.a; if (fimGL && t - fimGL > A.vao[0]) A.vao = [t - fimGL, ult + ' > ' + m]; const r = f.apply(gl, x), e = performance.now(), dt = e - t; A.gl += dt; if (dt > A.pior[0]) A.pior = [dt, m]; if (m === 'compileShader') A.comp++; fimGL = e; ult = m; return r; }; }
        const cron = (o, m, nome) => { const f = o?.[m]; if (typeof f !== 'function') return; o[m] = function (...x) { const t = performance.now(), r = f.apply(this, x); (T.a.partes ||= {})[nome] = (T.a.partes[nome] || 0) + performance.now() - t; return r; }; };
        for (const [n, o] of Object.entries(g)) if (o && typeof o === 'object') { cron(o, 'update', n); if (n === 'pos') cron(o, 'render', 'pos.render'); }
        cron(g.renderer.shadowMap, 'render', 'sombras');
        // quem estava sendo desenhado no mapa de sombra quando o shader nasceu
        let alvo = ''; const rbd = g.renderer.renderBufferDirect; // vale para toda malha, também as instanciadas que trocam o onBeforeShadow
        g.renderer.renderBufferDirect = function (cam, cena, geo, mt, o, gr) { alvo = [o, geo, mt]; return rbd.call(this, cam, cena, geo, mt, o, gr); };
        const quem = ([o, geo, mt]) => { const pais = []; for (let q = o; q; q = q.parent) pais.push(q.name || q.type); return [mt.type, 'instanciada ' + !!o.isInstancedMesh, 'pele ' + !!o.isSkinnedMesh, 'visível ' + o.visible, 'quantas ' + o.count, [o.material].flat().map((m) => m.type + ' ' + m.name + ' lado ' + m.side + ' mapa ' + !!m.map).join(), 'atributos ' + Object.keys(geo.attributes).join(' '), 'vértices ' + geo.attributes.position.count, 'dados ' + Object.keys(o.userData).join(' '), pais.join(' < ')].join(' | '); };
        const cs = gl.compileShader; gl.compileShader = function (...x) { T.a.sombraDe = alvo ? quem(alvo) : 'fora de desenho'; return cs.apply(gl, x); };
        const raf = window.requestAnimationFrame.bind(window); let ant = 0;
        window.requestAnimationFrame = (cb) => raf((n) => { const t = performance.now(), A = T.a; if (ant && T.liga) { A.dt = t - ant; A.t = t; A.onde = [g.player.x, g.player.y, g.player.z, g.player.hp].map((v) => Math.round(v)); A.heap = performance.memory?.usedJSHeapSize / 1e6; T.q.push(A); }
          ant = t; T.a = novo(); fimGL = 0; const eu = T.a, P0 = new Set(g.renderer.info.programs.map((x) => x.id)); if (T.liga) performance.mark('quadro'); cb(n); eu.js = performance.now() - t; const nv = g.renderer.info.programs.filter((x) => !P0.has(x.id)); if (nv.length) eu.novos = nv.map((x) => { const donos = new Set(); for (const o of g.renderer.info.programs) if (o === x) g.scene.traverse((m) => { for (const mt of [m.material, m.customDepthMaterial, m.customDistanceMaterial].flat()) if (mt && g.renderer.properties.get(mt).programs?.has(x.cacheKey)) donos.add(m.type + ' ' + (m.name || m.parent?.name || '?') + ' ' + mt.type + ' ' + mt.name); }); return { nome: x.name, tipo: x.type, donos: [...donos].slice(0, 4), uniformes: Object.keys(x.getUniforms().map).filter((k) => !/Matrix|^fog|Light|^opacity|cameraPosition/.test(k)).slice(0, 14).join(' '), chave: x.cacheKey.replace(/[\s,]+/g, ' ').slice(-190) }; }); });
      });
      const conta = async (nome) => { const r = await p.evaluate((nome) => { const T = __T; T.liga = false; const q = T.q; T.q = []; const f = (v) => +v.toFixed(1), z = q[0].t, L = q.map((a) => a.dt).sort((a, b) => a - b), dep = q.filter((a) => a.t - z > 200);
          return { quadros: q.length, mediana: f(L[L.length >> 1]), p99: f(L[Math.floor(L.length * 0.99)]), maior: f(Math.max(...dep.map((a) => a.dt))), chegada: f(Math.max(...q.filter((a) => a.t - z <= 200).map((a) => a.dt))), acima40: dep.filter((a) => a.dt > 40).length, compilou: q.reduce((s, a) => s + a.comp, 0),
            piores: q.map((a, i) => [a, i]).filter(([a]) => a.dt > (nome.includes('parado') ? 25 : 35) || a.comp).slice(0, 14).map(([a, i]) => ({ s: f((a.t - z) / 1000), onde: (i ? q[i - 1].onde + ' > ' : '') + a.onde, dt: f(a.dt), js: f(a.js), gl: f(a.gl), pior: [f(a.pior[0]), a.pior[1]], vao: [f(a.vao[0]), a.vao[1]], partes: Object.fromEntries(Object.entries(a.partes || {}).filter(([, v]) => v > 2).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => [k, f(v)])), comp: a.comp, sombraDe: a.sombraDe, novos: a.novos?.map((n) => n.tipo), heap: i ? f(a.heap - q[i - 1].heap) : 0 })) }; }, nome);
        const { piores, ...o } = r; console.log('##', nome, JSON.stringify(o)); for (const l of piores) console.log('  ', JSON.stringify(l)); };
      if (process.env.TRACO) await b.startTracing(p, { path: `${saida}/traco.json`, categories: ['gpu', 'gpu.angle', 'v8', 'devtools.timeline', 'blink.user_timing', 'disabled-by-default-v8.gc'] });
      const liga = () => p.evaluate(() => { __T.q = []; __T.liga = true; });
      const cav = () => p.evaluate(() => { const g = __game, h = g.cave.hall; g.ponto(); Object.assign(g.player, { x: h.x - h.r * 0.4, y: h.y, z: h.floor + 5, vx: 0, vy: 0 }); });
      const anda = async (s) => { await p.keyboard.down('w'); for (let i = 0; i < s; i++) { await p.waitForTimeout(1000); await p.evaluate((i) => { __game.gameCam.yaw += [0.6, -1.1, 0.9][i % 3]; }, i); } await p.keyboard.up('w'); };
      await liga(); await p.evaluate(() => { const g = __game; Object.assign(g.player, { x: g.campfire.x + 150, y: g.campfire.y }); }); await p.waitForTimeout(5000); await conta('fogueira');
      await liga(); await p.evaluate(() => { __game.ponto('cachoeira'); }); await p.waitForTimeout(25000); await conta('cachoeira parado');
      if (process.env.TRACO) await b.stopTracing();
      await p.evaluate(() => { __game.ponto(); Object.assign(__game.player, { x: 555, y: 1010 }); __game.gameCam.yaw = Math.atan2(1401 - 1010, 1112 - 555); }); await p.waitForTimeout(3000); await liga(); await p.keyboard.down('w'); await p.waitForTimeout(9000); await p.keyboard.up('w'); await conta('cachoeira nadando');
      await liga(); await cav(); await p.waitForTimeout(8000); await conta('caverna parado');
      await liga(); await anda(9); await conta('caverna andando');
      console.log('memoria', JSON.stringify(await p.evaluate(() => { const i = __game.renderer.info; return { geometrias: i.memory.geometries, texturas: i.memory.textures, shaders: i.programs.length }; })));
    }
    if (c === 'gesto') {
      // o que a primeira tecla e o primeiro trovão custam de verdade (maior quadro em volta de cada um) e o som que sai depois
      await p.evaluate(() => { window.__Q = []; let a = performance.now(); (function r() { const b = performance.now(); __Q.push(b - a); a = b; if (!window.__paraQ) requestAnimationFrame(r); })(); });
      const maior = async (faz, ms) => { await p.evaluate(() => { __Q.length = 0; }); const r = await faz(); await p.waitForTimeout(ms); return [await p.evaluate(() => +Math.max(...__Q).toFixed(0)), r]; };
      const est = () => p.evaluate(() => { const s = __game.som, v = __game.tempo.trovao; return 'som ' + (s.ac?.state || 'sem contexto') + ', trovão ' + (v.ctx?.state || 'sem contexto') + ', trovões prontos ' + !!v.sons + ', sons ' + Object.keys(s.buf).length; });
      // o Chrome sem janela libera o áudio sozinho; suspenso, fica como no navegador de quem joga antes do primeiro toque
      await p.evaluate(async () => { const s = __game.som, v = __game.tempo.trovao; for (const c of new Set([s.ac, v.ctx])) if (c) await c.suspend(); });
      console.log('antes', await est());
      console.log('sem tecla, maior quadro', (await maior(async () => {}, 2000))[0], 'ms');
      console.log('primeira tecla, maior quadro', (await maior(() => p.keyboard.press('Shift'), 2000))[0], 'ms |', await est());
      const tr = () => p.evaluate(() => { const t = performance.now(); __game.avisa('trovao', { dist: 300, forca: 0.9, x: __game.player.x + 300, y: __game.player.y }); return +(performance.now() - t).toFixed(1); });
      const [m, d] = await maior(tr, 1500); console.log('primeiro trovão', d, 'ms na chamada, maior quadro', m, 'ms'); console.log('segundo trovão', JSON.stringify(await maior(tr, 1500)));
      await p.waitForTimeout(8000);
      const niv = await p.evaluate(async () => { const s = __game.som, A = s.ac.createAnalyser(); A.fftSize = 8192; s.geral.connect(A); const b = new Float32Array(8192); let pico = 0, soma = 0, n = 0; const t0 = performance.now(); while (performance.now() - t0 < 2500) { await new Promise((k) => setTimeout(k, 90)); A.getFloatTimeDomainData(b); for (const v of b) { pico = Math.max(pico, Math.abs(v)); soma += v * v; n++; } } return { mediaDb: +(10 * Math.log10(soma / n + 1e-12)).toFixed(1), pico: +pico.toFixed(2) }; });
      console.log('nível depois da tecla', JSON.stringify(niv));
      await p.evaluate(() => { window.__paraQ = true; }); await p.waitForTimeout(300); // senão a cena seguinte contaria cada quadro duas vezes
    }
    if (c === 'bote') {
      // o ataque de verdade: a onça livre caçando o jogador parado (registro de cada salto) e um bote visto de lado, quadro a quadro
      await p.evaluate(() => { __game.ponto('campo'); __game.ponto(); __game.tempo.pula('sol', 14); }); await p.waitForTimeout(4000); await limpa();
      const R = await p.evaluate(async () => {
        const g = __game, out = [], D = g.dinos, dif = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), t0 = performance.now(); let d = null, e = '', s = null, ini = 0, x0 = g.player.x, y0 = g.player.y;
        while (performance.now() - t0 < 60000) {
          if (!d || d.dead || !D.todos.includes(d)) { const s = D.spotFor('onca', x0, y0, 350, 500); d = D.spawn('onca', s[0], s[1]); d.z = g.world.groundZ(d.x, d.y); }
          g.player.hp = 100; g.player.x = x0; g.player.y = y0;
          const a = d.a, x = d.x, y = d.y, dp = Math.hypot(g.player.x - x, g.player.y - y), er = Math.abs(dif(a, Math.atan2(g.player.y - y, g.player.x - x))); await new Promise(requestAnimationFrame);
          if (d.state !== e) { (window.__E2 ||= []).push([d.state, +((performance.now() - t0) / 1000).toFixed(1), Math.round(d.x - x0), Math.round(d.y - y0), Math.round(d.speed), +(d.medo || 0).toFixed(1), +(d.travado || 0).toFixed(1)].join(' ')); if (d.state === 'charge') ini = performance.now(); if (d.state === 'leap') s = [Math.round(er * 57), Math.round(dp), Math.round(performance.now() - ini)]; else if (e === 'leap' && s) { out.push(s.concat(Math.round(Math.hypot(g.player.x - d.x, g.player.y - d.y)))); s = null; } e = d.state; }
        }
        return out; });
      console.log('botes em 60 s [virado graus, distância, espera ms, cai a]:', JSON.stringify(R)); console.log('estados [s, dx, dy, velocidade, medo, travado]:', (await p.evaluate(() => __E2)).slice(0, 40).join(' | '));
      for (const [n, lado] of [['a', 1], ['b', -1]]) {
        await limpa();
        const F = await p.evaluate(async (lado) => {
          const g = __game, P = g.player, d = g.dinos.spawn('onca', P.x + 215, P.y), cv = g.renderer.domElement, B = []; d.z = g.world.groundZ(d.x, d.y); d.scale = 1; d.a = lado * Math.PI / 2; d.speed = 110; d.orbit = lado;
          const orig = g.gameCam.update, meio = [P.x + 110, P.y]; g.view.semRecorte = true;
          g.gameCam.update = () => { const z = g.world.groundZ(...meio); g.camera.position.set(meio[0] + 20, z + 85, meio[1] + 300); g.camera.lookAt(meio[0], z + 45, meio[1]); };
          d.setState('stalk', 0.9); let k = 0, t0 = performance.now(), ult = -99;
          while (performance.now() - t0 < 3600) { P.hp = 100; await new Promise(requestAnimationFrame); const t = performance.now() - t0; if (t > 750 && t - ult > 62 && B.length < 40) { ult = t; B.push([d.state + ' ' + Math.round(t) + ' v' + Math.round(d.speed) + ' h' + Math.round(d.jz || 0), await createImageBitmap(cv, { resizeWidth: 960, resizeHeight: 540, resizeQuality: 'high' })]); } }
          g.gameCam.update = orig; g.view.semRecorte = false; const o = document.createElement('canvas'); o.width = 640; o.height = 420; const c = o.getContext('2d'); c.font = '20px sans-serif'; c.fillStyle = '#fff';
          return B.map(([r, b]) => { c.drawImage(b, 160, 90, 640, 420, 0, 0, 640, 420); c.fillText(r, 8, 24); return o.toDataURL('image/jpeg', 0.9); }); }, lado);
        const { writeFile } = await import('node:fs/promises'); for (const [i, u] of F.entries()) await writeFile(`${saida}/bote-${n}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      }
    }
    if (c === 'paredao') {
      // o barranco do acampamento visto do rio (o rumo com mais parede) e andando na margem: placa, quadros e o maior quadro
      await p.evaluate(() => { const g = __game; g.ponto('campo'); g.ponto(); g.tempo.pula('sol', 14); }); await limpa();
      const [X, Y] = (process.env.LUGAR || '420 860').split(' ').map(Number);
      const vai = (x, y, yaw) => p.evaluate(([x, y, yaw]) => { const g = __game; Object.assign(g.player, { x, y, z: Math.max(0, g.world.groundZ(x, y)), vx: 0, vy: 0, hp: 100 }); g.gameCam.yaw = yaw; g.gameCam.pitch = 0.12; g.gameCam.idle = 0; }, [x, y, yaw]);
      await vai(X, Y, 0); await p.waitForTimeout(6000);
      for (let k = 0; k < 8; k++) { await vai(X, Y, k * Math.PI / 4); await p.waitForTimeout(1200); console.log('paredao rumo', k * 45, 'graus', JSON.stringify(await mede(2.5)), 'desenhos', await p.evaluate(() => __game.renderer.info.render.calls)); await foto('paredao-' + k * 45); }
      const M = await p.evaluate(([X, Y]) => { const F = __game.world.field, R = []; for (let x = X - 900; x <= X + 900; x += 40) for (let y = Y - 900; y <= Y + 900; y += 40) { const h = F.H(x, y); if (h < 25 || h > 60 || F.slope(x, y) > 0.7) continue; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (F.H(x + Math.cos(a) * 90, y + Math.sin(a) * 90) < -5) { R.push([x, y, a, Math.hypot(x - X, y - Y)]); break; } } } R.sort((a, b) => a[3] - b[3]); const o = []; for (const r of R) if (o.length < 4 && o.every((q) => Math.hypot(q[0] - r[0], q[1] - r[1]) > 300)) o.push(r); return o; }, [X, Y]);
      for (const [x, y, a] of M) for (const s of [1, -1]) {
        await vai(x, y, a + s * 1.35); await p.waitForTimeout(2500); await p.keyboard.down('Shift'); await p.keyboard.down('w'); await p.waitForTimeout(300);
        const r = await p.evaluate(async () => { const g = __game, q = [], x0 = g.player.x, y0 = g.player.y; let b = performance.now(); const t0 = b; while (b - t0 < 6000) { await new Promise(requestAnimationFrame); const n = performance.now(); q.push(n - b); b = n; } const i = q.indexOf(Math.max(...q)); const s = [...q].sort((a, b) => a - b); return { fps: Math.round(1000 * q.length / s.reduce((a, b) => a + b)), mediana: +s[s.length >> 1].toFixed(1), p99: +s[Math.floor(s.length * 0.99)].toFixed(1), maior: +q[i].toFixed(1), acima33: q.filter((v) => v > 33).length, andou_m: +(Math.hypot(g.player.x - x0, g.player.y - y0) / 48).toFixed(0) }; });
        await p.keyboard.up('w'); await p.keyboard.up('Shift'); console.log('margem', x, y, s, JSON.stringify(r)); await foto(`margem-${x}-${y}-${s}`); }
    }
    if (c === 'andando') {
      // anda com o teclado saindo sempre do mesmo ponto e rumo: quadros, e o JavaScript de cada quadro. BARRANCO=1 repete cada lugar com o barranco escondido
      await p.evaluate(() => { const raf = window.requestAnimationFrame.bind(window), J = (window.__J = { liga: false, q: [], js: [], g: [], p: {}, a: 0, n: 0 }); window.requestAnimationFrame = (cb) => raf((n) => { const t = performance.now(); if (J.liga && J.a && n !== J.n) J.q.push(t - J.a); if (n !== J.n) { J.a = t; J.n = n; } cb(n); if (J.liga) J.js.push(performance.now() - t); });
        for (const [k, o] of Object.entries(__game)) if (o && typeof o === 'object') for (const m of k === 'pos' ? ['render', 'update'] : ['update']) if (typeof o[m] === 'function') { const f = o[m]; o[m] = function (...x) { const t = performance.now(), v = f.apply(this, x); if (J.liga) J.p[k] = (J.p[k] || 0) + performance.now() - t; return v; }; }
        { const w = __game.renderer.shadowMap, f = w.render; w.render = function (...x) { const t = performance.now(), v = f.apply(this, x); if (J.liga) J.p.sombras = (J.p.sombras || 0) + performance.now() - t; return v; }; } __game.qualidade.aoMedir = (v) => J.liga && J.g.push(v);
        window.__some = false; setInterval(() => { __game.scene.traverse((o) => { if (/^barranco/.test(o.name)) o.layers[window.__some ? 'disableAll' : 'enable'](0); }); }, 200); __game.ponto('trilha'); __game.ponto(); __game.tempo.pula('sol', 14); });
      const L = [['trilha', -60, 120, 0.6], ['campo', 470, 262, 3.2], ['margem1', 520, 960, 2.3], ['margem2', 80, 760, 0.2], ['paredao', 420, 860, 3.9], ['cachoeira', 555, 1010, 0.6]], tot = {};
      for (const [n, x, y, yaw] of L) for (const some of process.env.BARRANCO ? [0, 1, 0, 1] : [0]) {
        await p.evaluate(([x, y, yaw, some]) => { const g = __game; window.__some = !!some; g.dinos.todos = g.dinos.todos.filter((d) => (d.body?.dispose(), false)); Object.assign(g.player, { x, y, z: Math.max(0, g.world.groundZ(x, y)), vx: 0, vy: 0, hp: 100 }); g.gameCam.yaw = yaw; g.gameCam.pitch = 0.25; g.gameCam.idle = 0; }, [x, y, yaw, some]);
        await p.waitForTimeout(2500); await p.keyboard.down('w'); await p.waitForTimeout(400); await p.evaluate(() => { __J.q = []; __J.js = []; __J.g = []; __J.p = {}; __J.liga = true; }); await p.waitForTimeout(6000);
        const r = await p.evaluate(([x, y]) => { __J.liga = false; const o = (l) => [...l].sort((a, b) => a - b), q = o(__J.q), j = o(__J.js), f = (v) => +v.toFixed(1), g = __game; let nb = 0, tri = 0; g.scene.traverse((m) => { if (/^barranco/.test(m.name) && m.visible && m.layers.mask) { nb++; tri += (m.geometry.index?.count || 0) / 3; } }); return { fps: Math.round(1000 * q.length / q.reduce((a, b) => a + b, 0)), mediana: f(q[q.length >> 1]), p99: f(q[Math.floor(q.length * 0.99)]), maior: f(q[q.length - 1]), jsMediana: f(j[j.length >> 1]), jsMedia: f(j.reduce((a, b) => a + b, 0) / q.length), js99: f(j[Math.floor(j.length * 0.99)]), placa: f(o(__J.g)[__J.g.length >> 1] || 0), partes: Object.entries(__J.p).map(([k, v]) => [k, +(v / q.length).toFixed(2)]).filter((e) => e[1] > 0.15).sort((a, b) => b[1] - a[1]).map((e) => e.join(' ')).join(', '), barrancos: nb, tri: Math.round(tri), andou_m: Math.round(Math.hypot(g.player.x - x, g.player.y - y) / 48) }; }, [x, y]);
        await p.keyboard.up('w'); console.log('andando', n, some ? 'SEM barranco' : '', JSON.stringify(r)); const k = some ? 'sem' : 'com'; (tot[k] ||= []).push(r); }
      for (const [k, v] of Object.entries(tot)) { const m = (c) => (v.reduce((s, r) => s + r[c], 0) / v.length).toFixed(1); console.log('MÉDIA', k, 'barranco: fps', m('fps'), 'mediana', m('mediana'), 'p99', m('p99'), 'js', m('jsMedia'), 'placa', m('placa'), 'maior', Math.max(...v.map((r) => r.maior))); }
    }
    if (c === 'troca') {
      // andando pela margem: dá para ver o barranco trocar de detalhe? Guarda os quadros em volta de cada troca e, no mesmo ponto e parado, compara os dois detalhes
      const { writeFile } = await import('node:fs/promises'), grava = (n, u) => writeFile(`${saida}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      await p.evaluate(() => { const g = __game, R = (window.__R = { k: 0, liga: false, anel: [], ev: [], M: new Map() }); g.ponto('trilha'); g.ponto(); g.tempo.pula('sol', 14);
        const o = document.createElement('canvas'); o.width = 1920; o.height = 1080; const c = o.getContext('2d'); window.__url = (b) => { c.drawImage(b, 0, 0, 1920, 1080); return o.toDataURL('image/jpeg', 0.93); };
        const w_ = (v) => v.tela[0] > 0 && v.tela[0] < 1920 && v.tela[1] > 0 && v.tela[1] < 1080, f = g.pos.render; window.__vigia = () => g.scene.traverse((m) => { if (m.name !== 'barranco' || !m.userData.faixas || R.M.has(m)) return; const h = m.onBeforeRender, F = m.userData.faixas; R.M.set(m, -1); m.onBeforeRender = function (r, s, cam, ...x) { h.call(this, r, s, cam, ...x); if (cam !== g.camera) return; const n = F.findIndex((q) => q[1] === m.geometry.drawRange.start && q[2] === m.geometry.drawRange.count), v = R.M.get(m); if (v >= 0 && n >= 0 && n !== v && R.liga) { const s = m.geometry.boundingSphere, w = s.center.clone().applyMatrix4(m.matrixWorld), d = w.distanceTo(g.camera.position) - s.radius; w.project(g.camera); R.ev.push({ k: R.k, de: v, para: n, d: Math.round(d), tela: [Math.round((w.x + 1) * 960), Math.round((1 - w.y) * 540)], frente: w.z < 1, m, x: g.player.x, y: g.player.y, yaw: g.gameCam.yaw, pitch: g.gameCam.pitch }); } if (n >= 0) R.M.set(m, n); }; });
        g.pos.render = function (...x) { R.k++; const v = f.apply(this, x); if (R.liga) { const e = { k: R.k, b: createImageBitmap(g.renderer.domElement) }; R.anel.push(e); while (R.anel.length > 14) { const q = R.anel.shift(); if (!q.usa) q.b.then((b) => b.close()); } for (const q of R.anel) if (R.ev.some((v) => v.ok && q.k >= v.k - 3 && q.k <= v.k + 6)) { if (!q.usa) { q.usa = true; (R.guarda ||= []).push(q); } } for (const v of R.ev) if (v.ok === undefined) v.ok = v.frente && R.ev.filter((q) => q.ok).length < 8 && w_(v); } return v; }; });
      const L = [['margem1', 520, 960, 2.3], ['margem2', 80, 760, 0.2], ['paredao', 420, 860, 3.9], ['cachoeira', 555, 1010, 0.6], ['campo', 470, 262, 3.2], ['volta1', 520, 960, 5.4], ['volta2', 80, 760, 3.3]].concat(await p.evaluate(() => { // pelo rio, de frente e de viés para o barranco, sem mato no meio
        const F = __game.world.field, R = []; for (let x = -700; x <= 1500; x += 50) for (let y = -300; y <= 1700; y += 50) { const h = F.H(x, y); if (h < 25 || h > 70 || F.slope(x, y) > 0.8) continue; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, c = Math.cos(a), s = Math.sin(a); let r = 110; while (r < 1200 && F.H(x + c * r, y + s * r) < -3) r += 20; if (r > 450) R.push([x + c * (r - 40), y + s * (r - 40), a + Math.PI, r]); } }
        R.sort((a, b) => b[3] - a[3]); const o = []; for (const q of R) if (o.length < 6 && o.every((z) => Math.hypot(z[0] - q[0], z[1] - q[1]) > 300)) o.push(q); return o.map((q, i) => ['rio' + i, Math.round(q[0]), Math.round(q[1]), +q[2].toFixed(2), Math.round(q[3])]); })).filter((l) => !process.env.LUGAR || process.env.LUGAR.split(' ').includes(l[0]));
      for (const [n, x, y, yaw] of L) {
        await p.evaluate(([x, y, yaw]) => { const g = __game; g.dinos.todos = g.dinos.todos.filter((d) => (d.body?.dispose(), false)); Object.assign(g.player, { x, y, z: Math.max(0, g.world.groundZ(x, y)), vx: 0, vy: 0, hp: 100 }); g.gameCam.yaw = yaw; g.gameCam.pitch = 0.25; g.gameCam.idle = 0; }, [x, y, yaw]); await p.waitForTimeout(3500);
        await p.evaluate(() => { __vigia(); }); await p.waitForTimeout(400); await p.evaluate(() => { __R.ev = []; __R.anel = []; __R.guarda = []; __R.liga = true; }); const t0 = Date.now(), k0 = await p.evaluate(() => __R.k); await p.keyboard.down('w'); await p.waitForTimeout(9000); await p.keyboard.up('w');
        const r = await p.evaluate(async () => { __R.liga = false; const Q = []; for (const q of __R.guarda) Q.push([q.k, __url(await q.b)]); return { k: __R.k, ev: __R.ev.map((v, i) => ({ ...v, m: undefined, i })), Q }; });
        await foto(`fim-${n}`); console.log('troca', n, x, y, yaw, 'fps com captura', Math.round((r.k - k0) / (Date.now() - t0) * 1000), 'trocas', r.ev.length, '|', r.ev.map((v) => `k${v.k} ${v.de}>${v.para} a ${v.d} u, tela ${v.tela}${v.ok ? ' GUARDADA' : ''}`).join(' ; '));
        for (const [k, u] of r.Q) await grava(`troca-${n}-${k}`, u);
        // parado no lugar da troca: detalhe fino, simples e fino de novo
        for (const v of r.ev.filter((v) => v.ok)) {
          await p.evaluate((v) => { const g = __game; Object.assign(g.player, { x: v.x, y: v.y, z: Math.max(0, g.world.groundZ(v.x, v.y)), vx: 0, vy: 0 }); g.gameCam.yaw = v.yaw; g.gameCam.pitch = v.pitch; g.gameCam.idle = 0; }, v); await p.waitForTimeout(2500);
          const U = await p.evaluate(async (v) => { const m = __R.ev[v.i].m, F = m.userData.faixas, a = Math.min(v.de, v.para), antes = F.map((q) => q[0]), quadro = () => new Promise(requestAnimationFrame), R = [], o = document.createElement('canvas'); o.width = 1920; o.height = 1080; const c = o.getContext('2d');
            // o mesmo instante desenhado de novo, sem o tempo andar: só o detalhe do barranco muda
            const g = __game, f = g.pos.render; let feito = false; const T = [];
            g.pos.render = function (s, cam, x) { const v = f.call(this, s, cam, x); if (feito) return v; feito = true; const y = { ...x, dt: 0 };
              for (const fino of [1, 0, 1]) { for (let i = 0; i < F.length - 1; i++) F[i][0] = i < a ? -1e9 : i === a ? (fino ? 1e9 : -1e9) : 1e9; for (let i = 0; i < 40; i++) f.call(this, s, cam, y); c.drawImage(g.renderer.domElement, 0, 0); R.push(o.toDataURL('image/jpeg', 0.95)); T.push(m.geometry.drawRange.count / 3); }
              m.layers.disable(0); for (let i = 0; i < 40; i++) f.call(this, s, cam, y); m.layers.enable(0); c.drawImage(g.renderer.domElement, 0, 0); R.push(o.toDataURL('image/jpeg', 0.95)); // controle: sem a malha
              return v; };
            while (!feito) await quadro(); g.pos.render = f;
            F.forEach((q, i) => { q[0] = antes[i]; }); return { R, T: T.join(' / ') + (m.parent ? '' : ' FORA DA CENA') + (m.visible ? '' : ' invisível') }; }, { i: v.i, de: v.de, para: v.para });
          console.log('parado', n, v.k, v.de + '>' + v.para, 'triângulos', U.T); for (const [i, u] of U.R.entries()) await grava(`parado-${n}-${v.k}-${v.de}${v.para}-${['fino', 'simples', 'fino2', 'sem'][i]}`, u);
        }
      }
    }
    if (c === 'corrida') {
      // a mesma corrida, com as teclas, em ritmos de quadros diferentes: a distância em 4 s tem de ser igual. RITMOS="60 144". Imagem pequena e simples, para a placa alcançar o ritmo
      await p.setViewportSize({ width: 960, height: 540 });
      await p.evaluate(() => { const g = __game, q = g.qualidade; q.auto = false; q.n = 0; q.aplica(); g.ponto('campo'); g.ponto(); g.tempo.pula('sol', 14);
        const raf = window.requestAnimationFrame.bind(window), X = (window.__X = { hz: 0, fila: [], prox: 0, depois: null }), ch = new MessageChannel(); let gira = false;
        const roda = () => { const t = performance.now(); if (t < X.prox) return ch.port2.postMessage(0); X.prox = Math.max(X.prox + 1000 / X.hz, t); const l = X.fila; X.fila = []; for (const f of l) f(t); X.depois?.(t); if (X.fila.length) ch.port2.postMessage(0); else gira = false; };
        ch.port1.onmessage = roda; window.requestAnimationFrame = (f) => { if (!X.hz) return raf(f); X.fila.push(f); if (!gira) { gira = true; X.prox = Math.max(X.prox, performance.now()); ch.port2.postMessage(0); } return 0; }; });
      await limpa(); await p.waitForTimeout(6000); if (process.env.SEMIMAGEM) await p.evaluate(() => { __game.pos.render = () => {}; }); // só a conta do jogo, para alcançar ritmos altos
      const corre = (hz, x, y, yaw, seg) => p.evaluate(async ([hz, x, y, yaw, seg]) => { const g = __game, P = g.player, X = __X, tecla = (k, c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { key: k, code: c, bubbles: true }));
        X.hz = hz; g.dinos.todos = g.dinos.todos.filter((d) => (d.body?.dispose(), false)); Object.assign(P, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, hp: 100 }); g.gameCam.yaw = yaw; g.gameCam.pitch = 0.25; g.gameCam.idle = 0;
        const L = []; let ini = 0, fim = 0, xf = 0, yf = 0; await new Promise((ok) => { let n = 0; X.depois = (t) => { n++; if (n < hz) { P.x = x; P.y = y; P.vx = P.vy = 0; g.gameCam.yaw = yaw; return; } if (!ini) { ini = t; L.push([t, P.x, P.y]); tecla('Shift', 'ShiftLeft', true); tecla('w', 'KeyW', true); return; } if (!fim) { L.push([t, P.x, P.y]); if (t - ini >= seg * 1000) { fim = t; xf = P.x; yf = P.y; tecla('w', 'KeyW', false); tecla('Shift', 'ShiftLeft', false); } } else if (t - fim > 800) { X.depois = null; ok(); } }; });
        const [a, b] = L.slice(-2), k = (ini + seg * 1000 - a[0]) / (b[0] - a[0]), ex = a[1] + (b[1] - a[1]) * k - x, ey = a[2] + (b[2] - a[2]) * k - y, q = L.slice(1).map((l, i) => l[0] - L[i][0]).sort((a, b) => a - b);
        return { dist: Math.hypot(ex, ey), lado: ex * -Math.sin(yaw) + ey * Math.cos(yaw), solta: Math.hypot(P.x - xf, P.y - yf), fps: 1000 * q.length / q.reduce((a, b) => a + b, 0), p99: q[Math.floor(q.length * 0.99)], maior: q[q.length - 1] }; }, [hz, x, y, yaw, seg]);
      const [X0, Y0] = await p.evaluate(() => [__game.player.x, __game.player.y]), S = [];
      for (const [x, y] of [[X0, Y0], [470, 262], [-60, 120]]) for (let k = 0; k < 8; k++) S.push([x, y, k * Math.PI / 4, await corre(60, x, y, k * Math.PI / 4, 4)]);
      S.sort((a, b) => b[3].dist - a[3].dist); console.log('corrida, rumos', S.map((s) => `${Math.round(s[0])},${Math.round(s[1])},${s[2].toFixed(1)}: ${s[3].dist.toFixed(0)} lado ${s[3].lado.toFixed(0)}`).join(' | '));
      for (const [x, y, yaw] of S.slice(0, 3)) { await corre(60, x, y, yaw, 1); await corre(60, x, y, yaw, 1); /* a câmera acaba de virar */ const R = {}; for (let v = 0; v < 4; v++) for (const hz of (process.env.RITMOS || '60 144').split(' ').map(Number)) (R[hz] ||= []).push(await corre(hz, x, y, yaw, 4));
        for (const [hz, l] of Object.entries(R)) console.log('corrida', Math.round(x), Math.round(y), yaw.toFixed(2), 'pedido', hz, '| fps', l.map((r) => r.fps.toFixed(1)).join(' '), '| p99', l.map((r) => r.p99.toFixed(1)).join(' '), 'maior', l.map((r) => r.maior.toFixed(0)).join(' '), '| distância', l.map((r) => r.dist.toFixed(1)).join(' '), '| de lado', l.map((r) => r.lado.toFixed(1)).join(' '), '| depois de soltar', l.map((r) => r.solta.toFixed(1)).join(' ')); }
    }
    if (c === 'morte') {
      // cada bicho é abatido parado e em movimento: depois de cair, alguma parte do corpo ainda se mexe? Filma a onça
      await p.evaluate(() => { const g = __game; g.ponto('campo'); g.ponto(); g.tempo.pula('sol', 14); }); await p.waitForTimeout(4000); await limpa();
      const tipos = await p.evaluate(() => Object.keys(__game.dinos.spawn('onca', 0, 0).constructor === Object ? {} : __game.dinos.rigs)); await limpa();
      const casos = (process.env.BICHOS || 'onca aranha cobra morcego').split(' '); console.log('moldes', tipos.join(' '));
      for (const tipo of casos) for (const modo of ['parado', 'andando']) {
        await limpa();
        const r = await p.evaluate(async ([tipo, modo]) => { const g = __game, P = g.player, D = g.dinos, quadro = () => new Promise(requestAnimationFrame);
          let d; try { d = D.spawn(tipo, 0, 0); } catch (e) { return 'não existe: ' + e.message; } if (!d?.sp || !D.rigs[d.sp.rig]) return 'sem molde';
          if (d.sp.cave) { const h = g.cave.hall; Object.assign(P, { x: h.x - h.r * 0.4, y: h.y, z: h.floor + 5, vx: 0, vy: 0 }); d.x = h.x; d.y = h.y; d.z = h.floor + 2; } else { g.ponto('campo'); g.ponto(); const [x, y] = [P.x + 190, P.y]; d.x = x; d.y = y; d.z = Math.max(0, g.world.groundZ(x, y)); } d.home = [d.x, d.y];
          const t0 = performance.now(); while (performance.now() - t0 < 2500) { P.hp = 100; if (modo === 'andando') { d.want = d.sp.run; } else { d.speed = 0; d.want = 0; } await quadro(); } if (modo === 'andando') d.speed = d.sp.run * 0.7;
          d.damage(1e6); const B = []; d.body.group.traverse((o) => B.push(o)); const n = d.body.group.position.constructor, q = d.body.group.quaternion.constructor, v = new n(), L = B.map(() => ({ a: null, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], fim: 0 })), T = performance.now(); let calmo = 0;
          while (performance.now() - T < 9000) { P.hp = 100; await quadro(); const t = (performance.now() - T) / 1000; B.forEach((o, i) => { o.getWorldPosition(v); const l = L[i], c = [v.x, v.y, v.z]; if (l.a && Math.hypot(c[0] - l.a[0], c[1] - l.a[1], c[2] - l.a[2]) > 0.02) l.fim = t; l.a = c; if (t > 3) c.forEach((w, k) => { l.min[k] = Math.min(l.min[k], w); l.max[k] = Math.max(l.max[k], w); }); }); }
          const S = B.map((o, i) => [o.name || o.type, Math.hypot(...[0, 1, 2].map((k) => L[i].max[k] - L[i].min[k])), L[i].fim]).sort((a, b) => b[1] - a[1]);
          return `visível ${d.body.group.visible}, ${B.length} partes | maior movimento de 3 s em diante: ${S.slice(0, 4).map((s) => s[0] + ' ' + s[1].toFixed(2)).join(', ')} u | última vez que algo se mexeu ${Math.max(...S.map((s) => s[2])).toFixed(1)} s`; }, [tipo, modo]);
        console.log('morte', tipo, modo, r);
      }
      // a onça morre no meio da corrida, de lado para a câmera
      await limpa(); const F = await p.evaluate(async () => { const g = __game, P = g.player, D = g.dinos, quadro = () => new Promise(requestAnimationFrame); g.ponto('campo'); g.ponto(); g.gameCam.yaw = 0; g.gameCam.pitch = 0.35; g.gameCam.idle = 0; const d = D.spawn('onca', P.x + 110, P.y - 30); d.z = g.world.groundZ(d.x, d.y); d.a = Math.PI / 2; for (let t = performance.now(); performance.now() - t < 1500;) { P.hp = 100; d.speed = 0; d.a = Math.PI / 2; await quadro(); } d.speed = 120; { const M = g.playerMesh.group || g.playerMesh; M.traverse((o) => o.layers?.disable(0)); } /* o jogador tapava a cabeça */ d.damage(1e6); const T = performance.now(), R = [];
        for (const s of [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1, 1.5, 2, 3, 4, 5, 6, 7, 8]) { while ((performance.now() - T) / 1000 < s) await quadro(); await quadro(); const b = await createImageBitmap(g.renderer.domElement), o = document.createElement('canvas'); o.width = 960; o.height = 540; o.getContext('2d').drawImage(b, 480, 270, 960, 540, 0, 0, 960, 540); R.push(o.toDataURL('image/jpeg', 0.9)); } return R; });
      const { writeFile } = await import('node:fs/promises'); for (const [i, u] of F.entries()) await writeFile(`${saida}/morte-${String(i).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
    }
    if (c === 'cerco') {
      // onças livres, nascidas onde o jogo as poria, caçando quem está em volta da cachoeira: entram na rocha? ficam presas?
      await p.evaluate(() => { const g = __game; g.ponto('cachoeira'); g.ponto(); g.tempo.pula('sol', 14); });
      console.log('chão nos pontos de teste', JSON.stringify(await p.evaluate(() => { const g = __game, F = g.world.field, d = g.dinos.spawn('onca', 0, 0), r = [[1108, 1428], [1060, 1380], [1084, 1500], [1156, 1308]].map(([x, y]) => [x, y, 'H ' + Math.round(F.H(x, y)), 'pode ' + d.okGround(g.world, x, y), 'rocha ' + !!g.world.naRocha?.(x, y)].join(' ')); g.dinos.todos = []; return r; })));
      const lug = await p.evaluate(() => { const g = __game, F = g.world.field, R = []; for (let k = 0; k < 24; k++) for (const r of [220, 330, 450]) { const a = k * Math.PI / 12, x = 1108 + Math.cos(a) * r, y = 1428 + Math.sin(a) * r; if (F.H(x, y) > 4 && F.slope(x, y) < 1 && !g.world.naRocha?.(x, y)) R.push([Math.round(x), Math.round(y)]); } return [0, 1, 2, 3].map((i) => R[Math.floor((i + 0.5) * R.length / 4)]); });
      for (const [x, y] of lug) {
        await limpa(); await p.evaluate(([x, y]) => { Object.assign(__game.player, { x, y, z: __game.world.groundZ(x, y), vx: 0, vy: 0 }); }, [x, y]); await p.waitForTimeout(3000);
        const r = await p.evaluate(async ([x, y, dentro]) => { const g = __game, P = g.player, D = g.dinos, L = [], t0 = performance.now(); for (let i = 0; i < 4; i++) { const s = D.spotFor('onca', x, y, 250, 600); if (s) { const d = D.spawn('onca', ...s); d.z = g.world.groundZ(...s); L.push({ d, dentro: 0, preso: 0, pior: 0, onde: '', ax: d.x, ay: d.y, at: 0, botes: 0, e: '', perto: 1e9 }); } }
          for (const [a, b] of dentro) { const d = D.spawn('onca', a, b); d.z = Math.max(0, g.world.groundZ(a, b)); L.push({ d, posta: a + ',' + b, dentro: 0, preso: 0, pior: 0, onde: '', ax: a, ay: b, botes: 0, e: '', perto: 1e9 }); }
          let ant = t0; while (performance.now() - t0 < 40000) { P.hp = 100; P.x = x; P.y = y; await new Promise(requestAnimationFrame); const t = performance.now(), dt = (t - ant) / 1000; ant = t;
            for (const o of L) { const d = o.d; if (g.world.naRocha?.(d.x, d.y)) o.dentro += dt; if (d.state === 'leap' && o.e !== 'leap') o.botes++; o.e = d.state; o.perto = Math.min(o.perto, Math.hypot(d.x - 1108, d.y - 1428)); if (Math.hypot(d.x - o.ax, d.y - o.ay) > 25 || d.state === 'rest') { o.ax = d.x; o.ay = d.y; o.preso = 0; } else { o.preso += dt; if (o.preso > o.pior) { o.pior = o.preso; o.onde = Math.round(d.x) + ',' + Math.round(d.y); } } } }
          return L.map((o) => `${o.posta ? 'POSTA DENTRO ' + o.posta + ' ' : ''}acabou ${g.world.naRocha?.(o.d.x, o.d.y) ? 'DENTRO' : 'fora'}, rocha ${o.dentro.toFixed(1)} s, parada até ${o.pior.toFixed(1)} s em ${o.onde}, ${o.botes} botes, chegou a ${Math.round(o.perto)} do pé`); }, [x, y, process.env.DENTRO ? [[[1425, 1707], [1195, 1412]], [[1243, 1340], [1108, 1428]], [[1084, 1500], [1482, 1585]], [[1156, 1308]]][lug.findIndex((q) => q[0] === x && q[1] === y)] : []]);
        console.log('cerco', x, y, r.join(' | ')); }
    }
    if (c === 'chave') {
      // chave completa do shader de sombra que nasce na caverna, a do mais parecido que já existia e onde diferem
      await p.evaluate(() => { const g = __game, R = g.renderer, ds = R.shadowMap.render; window.__D = new Map(); let o = null; const f = R.renderBufferDirect; R.renderBufferDirect = function (...x) { const n = R.info.programs.length, r = f.apply(this, x); const pr = R.properties.get(x[3]).currentProgram; if (pr && !__D.has(pr.id)) __D.set(pr.id, [x[4].name || x[4].parent?.name || x[4].type, 'instanciada ' + !!x[4].isInstancedMesh, 'cores ' + !!x[4].instanceColor, x[3].type, 'lado ' + x[3].side, 'corte ' + x[3].alphaTest, 'planos ' + (x[3].clippingPlanes?.length || 0), 'atributos ' + Object.keys(x[2].attributes).join(' ')].join(' | ')); return r; }; });
      for (const n of ['trilha', 'cachoeira', 'campo']) { await p.evaluate((n) => { __game.ponto(n); }, n); await p.waitForTimeout(4000); }
      await p.evaluate(() => { window.__P0 = new Set(__game.renderer.info.programs.map((x) => x.id)); const g = __game, h = g.cave.hall; g.ponto(); Object.assign(g.player, { x: h.x - h.r * 0.4, y: h.y, z: h.floor + 5, vx: 0, vy: 0 }); }); await p.waitForTimeout(8000);
      const r = await p.evaluate(() => { const L = __game.renderer.info.programs, novos = L.filter((x) => !__P0.has(x.id)), velhos = L.filter((x) => __P0.has(x.id)); return novos.map((n) => { const a = n.cacheKey.split(','), m = velhos.filter((v) => v.name === n.name).map((v) => { const b = v.cacheKey.split(','), dif = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) dif.push([i, a[i], b[i]]); return { v, dif }; }).sort((x, y) => x.dif.length - y.dif.length)[0]; return { nome: n.name, tipo: n.type, id: n.id, dono: __D.get(n.id), chave: n.cacheKey, parecido: m && { id: m.v.id, dono: __D.get(m.v.id), usos: m.v.usedTimes, chave: m.v.cacheKey, dif: m.dif } }; }); });
      const { writeFile } = await import('node:fs/promises'); await writeFile(`${saida}/chave.json`, JSON.stringify(r, null, 1)); console.log('shaders novos na caverna', r.length); for (const l of await p.evaluate(() => { const L = __game.renderer.info.programs, a = (L.filter((x) => !__P0.has(x.id))[0] || L.find((x) => x.type === 'MeshDepthMaterial' && x.cacheKey.includes(',3201,3,144384,')))?.cacheKey.split(','); return a ? L.filter((x) => /^depth|Depth/.test(x.cacheKey.slice(0, 5) + x.type)).map((v) => { const b = v.cacheKey.split(','), k = a.slice(0, 53).map((q, i) => q !== b[i] ? i + ':' + q + '>' + b[i] : 0).filter(Boolean); return `${v.id} ${v.type} ${__D.get(v.id)} | dif ${k.length} ${k.slice(0, 6).join(' ')} | fim ${v.cacheKey.split('srgb,').pop().replace(/\s+/g, ' ').slice(0, 160)}`; }) : []; })) console.log('SOMBRA', l); for (const n of r) console.log('NOVO', n.nome, n.tipo, n.dono, '| parecido:', n.parecido?.dono, '| diferenças:', JSON.stringify(n.parecido?.dif).slice(0, 1500));
    }
    if (c === 'esquiva') {
      // a onça livre caçando quem joga com o teclado: parado, andando, correndo reto, e saindo de lado 0,25 s depois do aviso
      await p.evaluate(() => { const g = __game; g.ponto('campo'); g.ponto(); g.tempo.pula('sol', 14); const s = g.som, f = s.toca; window.__S = []; const C = CanvasRenderingContext2D.prototype, ft = C.fillText; C.fillText = function (m, ...x) { if (/saltar/.test(m)) window.__dica = m; return ft.call(this, m, ...x); }; s.toca = function (n, ...x) { __S.push([performance.now(), n]); return f.call(this, n, ...x); }; }); await p.mouse.click(960, 540); await p.waitForTimeout(4000);
      const O = await p.evaluate(() => [__game.player.x, __game.player.y]);
      for (const modo of (process.env.MODOS || 'parado anda corre desvia-anda desvia-corre').split(' ')) {
        await limpa();
        const r = await p.evaluate(async ([modo, X, Y, T]) => {
          const g = __game, P = g.player, D = g.dinos, B = [], tecla = (k, c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { key: k, code: c, bubbles: true })); const W = (d) => tecla('w', 'KeyW', d), H = (d) => tecla('Shift', 'ShiftLeft', d);
          const volta = () => { P.x = X; P.y = Y; P.z = g.world.groundZ(X, Y); P.vx = P.vy = 0; };
          let d = null, e = '', b = null, foge = 0, t0 = performance.now(), cru = 0, n = 0; volta();
          while (performance.now() - t0 < T) {
            if (!d || !D.todos.includes(d) || d.dead) { const s = D.spotFor('onca', P.x, P.y, 350, 500); if (!s) { volta(); continue; } d = D.spawn('onca', s[0], s[1]); }
            const fugindo = modo.startsWith('desvia'), solto = modo === 'anda' || modo === 'corre';
            if (solto) { W(true); H(modo === 'corre'); if (Math.hypot(P.x - X, P.y - Y) > 700) g.gameCam.yaw = Math.atan2(Y - P.y, X - P.x); }
            await new Promise(requestAnimationFrame); const t = performance.now();
            if (d.state === 'arma') cru = Math.max(cru, d.crouch);
            if (d.state !== e) {
              if (d.state === 'arma') { b = { t, dist: Math.round(Math.hypot(P.x - d.x, P.y - d.y)), hp: 0, x: P.x, y: P.y }; cru = 0; foge = Math.atan2(P.y - d.y, P.x - d.x) + (n++ % 2 ? 1.57 : -1.57); }
              if (d.state === 'leap' && b) { b.aviso = Math.round(t - b.t); b.salta = Math.round(Math.hypot(P.x - d.x, P.y - d.y)); b.x1 = P.x; b.y1 = P.y; b.agacha = +cru.toFixed(2); }
              if (d.state === 'retreat' && b) { b.saltou = e === 'leap'; b.cai = Math.round(Math.hypot(P.x - d.x, P.y - d.y)); b.andou = Math.round(Math.hypot(P.x - b.x, P.y - b.y)); b.fim = t; b.rosnou = __S.some(([q, m]) => m === 'rosnado' && q > b.t - 60 && q < t); B.push(b); const w = b; b = null; }
              e = d.state; }
            const u = b || B[B.length - 1]; if (b) { b.q = (b.q || 0) + 1; if (window.__dica) b.dica = window.__dica; } window.__dica = '';
            if (P.hp < 100) { if (u && (b || t - u.fim < 150)) u.hp = Math.round(100 - P.hp); P.hp = 100; }
            if (fugindo) { if (b && t - b.t > 250) { g.gameCam.yaw = foge; W(true); H(modo === 'desvia-corre'); } else if (!b && u && t - u.fim > 300) { W(false); H(false); if (Math.hypot(P.x - X, P.y - Y) > 60) volta(); } }
            if (modo === 'parado' && t - (u?.fim || 0) > 300 && Math.hypot(P.x - X, P.y - Y) > 40) volta();
          }
          W(false); H(false); return B; }, [modo, O[0], O[1], +(process.env.T || 75) * 1000]);
        const q = (l) => l.sort((a, b) => a - b)[l.length >> 1], S = r.filter((b) => b.saltou);
        console.log('esquiva', modo, `${r.length} avisos, ${S.length} saltos, ${S.filter((b) => b.hp).length} acertos | aviso ${q(r.map((b) => b.aviso || 0))} ms, agacha ${q(S.map((b) => b.agacha))}, rosnou ${r.filter((b) => b.rosnou).length}, dica '${r.find((b) => b.dica)?.dica}', a ${q(S.map((b) => b.dist))} u, andou ${q(S.map((b) => b.andou))} u, cai a ${q(S.map((b) => b.cai))} u, dano ${q(S.filter((b) => b.hp).map((b) => b.hp))}`);
        console.log('    quadros por segundo no aviso', q(r.filter((b) => b.fim).map((b) => Math.round(1000 * b.q / (b.fim - b.t)))), '| avisos em ms', r.map((b) => b.aviso).join(' ')); console.log('   ', S.map((b) => [b.dist, b.andou, b.cai, b.hp].join('/')).join(' '));
      }
    }
    if (c === 'aviso' || c === 'sobe') {
      // filma de lado: o aviso e o salto; ou a onça presa na faixa do rio subindo o barranco
      await p.evaluate(() => { const g = __game; g.ponto('campo'); g.ponto(); g.tempo.pula('sol', 14); }); await p.waitForTimeout(4000); await limpa();
      const lug = c === 'aviso' ? [null] : await p.evaluate(() => { const g = __game, F = g.world.field, d = g.dinos.spawn('onca', 0, 0), R = []; for (let x = -500; x <= 1500; x += 24) for (let y = -300; y <= 1500; y += 24) { const h = F.H(x, y); if (h < -25 || h > 3) continue; let m = 0, a = 0; for (let k = 0; k < 16; k++) { const q = k * Math.PI / 8, z = F.H(x + Math.cos(q) * 70, y + Math.sin(q) * 70); if (z > m) { m = z; a = q; } } const cx = Math.cos(a), cy = Math.sin(a); if (m < 30 || [15, 25, 35, 45, 60].every((r) => d.okGround(g.world, x + cx * r, y + cy * r))) continue; let sai = 0; for (let k = 0; k < 16; k++) { const q = k * Math.PI / 8; if ([13, 29, 45].every((r) => d.okGround(g.world, x + Math.cos(q) * r, y + Math.sin(q) * r))) sai++; } R.push([x, y, a, Math.round(m), sai]); } g.dinos.todos = []; R.sort((a, b) => a[4] - b[4] || b[3] - a[3]); const o = []; for (const r of R) if (o.length < 4 && o.every((q) => Math.hypot(q[0] - r[0], q[1] - r[1]) > 200)) o.push(r); return o; });
      if (c === 'sobe') lug.push([1108, 1428, 0.785, 0, 0], [1060, 1380, 0.785, 0, 0]); // pé da cachoeira: a rocha é malha e a altura do campo ali é baixa
      if (c === 'sobe') console.log('lugares [x, y, rumo, altura, saídas]', JSON.stringify(lug));
      for (const [i, L] of lug.entries()) {
        await limpa(); if (L) { await p.evaluate(([x, y, a]) => { const g = __game; Object.assign(g.player, { x: x + Math.cos(a) * 330, y: y + Math.sin(a) * 330, vx: 0, vy: 0 }); g.player.z = Math.max(0, g.world.groundZ(g.player.x, g.player.y)); }, L); await p.waitForTimeout(5000); }
        const F = await p.evaluate(async ([L]) => {
          const g = __game, P = g.player, cv = g.renderer.domElement, B = [], orig = g.gameCam.update; g.view.semRecorte = true; const d = L ? g.dinos.spawn('onca', L[0], L[1]) : g.dinos.spawn('onca', P.x + 215, P.y); d.z = Math.max(0, g.world.groundZ(d.x, d.y)); d.scale = 1; if (L) d.a = L[2]; else { d.a = 1.57; d.speed = 110; d.orbit = 1; d.setState('stalk', 0.6); }
          const fora = L ? [Math.cos(L[2] + Math.PI * 0.72), Math.sin(L[2] + Math.PI * 0.72)] : [0, 1], c0 = L ? [L[0] + Math.cos(L[2]) * 40, L[1] + Math.sin(L[2]) * 40] : [P.x + 110, P.y];
          g.gameCam.update = () => { const z = Math.max(0, g.world.groundZ(...c0)), D = L ? 330 : 300; g.camera.position.set(c0[0] + fora[0] * D, L ? 110 : z + 85, c0[1] + fora[1] * D); g.camera.lookAt(c0[0], L ? 30 : z + 40, c0[1]); };
          const t0 = performance.now(), T = L ? 14000 : 3000; let ult = -99, ant = null, res = []; let dentro = 0, z0 = d.z, salto = 0, saiu = 0, longe = 0; const naR = (x, y) => !!g.world.naRocha?.(x, y);
          while (performance.now() - t0 < T && B.length < 48) { P.hp = 100; await new Promise(requestAnimationFrame); const t = performance.now() - t0; const sobe = d.escala > 0; if (naR(d.x, d.y)) dentro++; salto = Math.max(salto, d.z - z0); z0 = d.z; if (L) { longe = Math.max(longe, Math.hypot(d.x - L[0], d.y - L[1])); if (!saiu && longe > 90) saiu = t; } if (L && t % 1000 < 20) res.push(`${(t / 1000).toFixed(0)}s ${d.state} h${Math.round(d.z)} v${Math.round(d.speed)}${sobe ? ' escala' : ''}`);
            if ((L ? sobe || B.length && t - ant < 1200 : t > 500) && t - ult > (L ? 110 : 45)) { if (sobe) ant = t; ult = t; B.push([`${d.state} ${Math.round(t)} v${Math.round(d.speed)} h${Math.round(d.jz || 0)} z${Math.round(d.z)}`, await createImageBitmap(cv, { resizeWidth: 960, resizeHeight: 540, resizeQuality: 'high' })]); } }
          g.gameCam.update = orig; g.view.semRecorte = false; const o = document.createElement('canvas'); o.width = 640; o.height = 360; const x = o.getContext('2d'); x.font = '20px sans-serif'; x.fillStyle = '#fff';
          res.unshift(`sai do lugar em ${(saiu / 1000).toFixed(1)} s, afasta-se ${Math.round(longe)}, quadros dentro da rocha ${dentro}, maior degrau num quadro ${salto.toFixed(1)}`);
          return [res, Math.round(Math.hypot(d.x - (L?.[0] || 0), d.y - (L?.[1] || 0))), B.map(([r, b]) => { x.drawImage(b, 160, 90, 640, 360, 0, 0, 640, 360); x.fillText(r, 8, 24); return o.toDataURL('image/jpeg', 0.9); })]; }, [L]);
        console.log(c, i, 'andou', F[1], F[0].join(' | ')); const { writeFile } = await import('node:fs/promises'); for (const [k, u] of F[2].entries()) await writeFile(`${saida}/${c}-${i}-${String(k).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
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
  console.log('shaders na abertura', await p.evaluate(() => __ABRIU.size), 'nascidos depois', JSON.stringify(await p.evaluate(() => __game.renderer.info.programs.filter((x) => !__ABRIU.has(x.id)).map((x) => x.name + ' ' + x.type))));
} finally { await b.close(); srv.close(); }
