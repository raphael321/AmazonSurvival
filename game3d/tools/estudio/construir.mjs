// Joga a coleta e a construção com teclado e mouse de verdade, fotografa e mede o FPS com e sem a casa.
// Uso: PLAYWRIGHT=<pasta com playwright-core> node tools/estudio/construir.mjs <pasta de saída> [cenas]
// cenas: coleta mochila obra casa fps salvo
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [saida, ...pedidas] = process.argv.slice(2), cenas = pedidas.length ? pedidas : ['coleta', 'mochila', 'obra', 'casa', 'fps', 'salvo'];
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))('playwright-core');
const js = (await build({ entryPoints: [path.join(raiz, 'src/main.js')], bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
const srv = createServer(async (q, s) => {
  const u = q.url.split('?')[0];
  try { s.setHeader('content-type', u === '/' ? 'text/html' : u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); s.end(u === '/main.js' ? js : await readFile(path.join(raiz, 'www', u === '/' ? 'index.html' : path.normalize(u)))); }
  catch { s.statusCode = 404; s.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('console', (m) => m.type() === 'error' && (erros++, console.log('página:', m.text().slice(0, 900))));
  p.on('pageerror', (e) => { erros++; console.log('erro:', e.stack.slice(0, 500)); });
  const entra = async () => {
    const t = Date.now();
    await p.goto(`http://127.0.0.1:${srv.address().port}/`, { timeout: 90000 });
    await p.waitForFunction(() => window.__game?.dinos.rigs && __game.salvo.pronto && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 60000 });
    await p.evaluate(() => { const g = __game, q = g.qualidade; q.auto = false; q.n = 4; q.aplica(); g.dinos.enabled = false; g.capy.x += 6000; g.capy.think = () => {}; }); await p.mouse.move(960, 540);
    console.log('abriu em', ((Date.now() - t) / 1000).toFixed(1), 's'); await p.waitForTimeout(1500);
  };
  await entra();
  const foto = (n) => p.screenshot({ path: `${saida}/${n}.jpg`, quality: 90, type: 'jpeg' });
  const tecla = async (k, ms = 60) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); await p.waitForTimeout(80); };
  const mede = (s = 4) => p.evaluate(async (s) => { const t = []; let a = performance.now(); const fim = a + s * 1000; while (a < fim) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - a); a = n; } t.sort((x, y) => x - y); return { fps: Math.round(1000 * t.length / t.reduce((x, y) => x + y, 0)), pior1pct_ms: +t[Math.floor(t.length * 0.99)].toFixed(1), pior_ms: +t.at(-1).toFixed(1) }; }, s);
  const conta = (id) => p.evaluate((id) => __game.mochila.conta(id), id);

  if (cenas.includes('coleta')) {
    const achou = await p.evaluate(() => { const g = __game, P = g.player, r = []; for (const [sp, k] of [['galho', 'catar'], ['pedrinha', 'catar'], ['ubim', 'planta']]) { const q = g.world.streamer.propsNear(P.x, P.y, 1800).filter((q) => q.kind === k && q.sp.startsWith(sp)).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]; r.push(q ? [sp, q.x, q.y] : [sp]); } return r; });
    for (const [sp, x, y] of achou) {
      if (x === undefined) { ok(false, 'nada de ' + sp + ' a 37 m'); continue; }
      await p.evaluate(([x, y]) => { const g = __game, P = g.player, a = g.gameCam.yaw; P.x = x - Math.cos(a) * 45; P.y = y - Math.sin(a) * 45; P.z = g.world.groundZ(P.x, P.y); }, [x, y]);
      await p.waitForTimeout(900); await foto('coleta_' + sp); console.log('avisos:', await p.evaluate(() => __game.avisos.textos.join(' | ')));
      const soma = () => p.evaluate(() => __game.mochila.casas.reduce((s, c) => s + (c ? c.n : 0), 0)), n = await soma();
      await tecla('KeyE'); await p.waitForTimeout(500); ok((await soma()) > n, `E perto de ${sp}: ${n} → ${await soma()} itens`);
      await foto('coleta_' + sp + '_depois');
    }
  }
  if (cenas.includes('mochila')) {
    await p.evaluate(() => { const m = __game.mochila; for (const [i, n] of [['madeira', 60], ['pedra', 20], ['fibra', 30], ['corda', 12], ['palha', 40], ['ferro', 4], ['carne_crua', 2], ['castanha', 6]]) m.poe(i, n); });
    await tecla('Tab'); await p.waitForTimeout(400); await foto('tela_mochila'); ok(await p.evaluate(() => __game.bolsa.aberta), 'Tab abre a mochila');
    const x = await p.evaluate(() => __game.player.x); await tecla('KeyW', 400); ok(Math.abs((await p.evaluate(() => __game.player.x)) - x) < 1, 'com a tela aberta o personagem não anda');
    await tecla('KeyC'); await p.waitForTimeout(300); await foto('tela_fabricar');
    const c = await conta('corda'); await p.click('.bolsa .peca:has-text("Corda")'); await p.click('.bolsa .faz'); await p.waitForTimeout(3500); ok((await conta('corda')) > c, `fabrica corda: ${c} → ${await conta('corda')}`);
    await tecla('KeyB'); await p.waitForTimeout(300); await foto('tela_construir'); await tecla('Escape'); ok(!(await p.evaluate(() => __game.bolsa.aberta)), 'Esc fecha');
  }
  // lugar plano perto, sem árvore
  const lugar = () => p.evaluate(() => {
    const g = __game, P = g.player, W = g.world, F = W.field;
    for (let r = 200; r < 4000; r += 120) for (let a = 0; a < 6.28; a += 0.35) {
      const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; let lo = 1e9, hi = -1e9;
      for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const h = F.H(x + i * 45, y + j * 45); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (lo < 10 || hi - lo > 70) continue;
      const L = W.streamer.propsNear(x, y, 420).filter((q) => (q.kind === 'tree' || q.kind === 'cliff' || (q.phys && q.kind !== 'catar')) && Math.hypot(q.x - x, q.y - y) < 300);
      if (L.some((q) => q.kind !== 'tree') || L.length > 5) continue;
      for (const q of L) W.cut.add(q.id); W.pool.dirty = true; // como se tivesse derrubado
      P.x = x + 240; P.y = y; P.z = W.groundZ(P.x, P.y); g.gameCam.yaw = Math.PI; g.gameCam.pitch = 0.42; g.gameCam.dist = 260; return [x, y, hi - lo];
    }
    return null;
  });
  if (cenas.includes('obra')) {
    console.log('de 400 pontos em volta, onde cabe a fundação:', JSON.stringify(await p.evaluate(() => { const g = __game, O = g.obras, P = g.player, r = {}; for (let i = 0; i < 400; i++) { const A = { m: O.alvo.m.clone(), pode: true, motivo: null }, x = P.x + (Math.random() - 0.5) * 2600, y = P.y + (Math.random() - 0.5) * 2600; if (g.world.field.H(x, y) < 3) { r.agua = (r.agua || 0) + 1; continue; } A.m.makeScale(48, 48, 48).setPosition(x, g.world.field.H(x, y), y); O.assentavel(A, true); const k = A.pode ? 'cabe' : A.motivo; r[k] = (r[k] || 0) + 1; } return r; })));
    const L = await lugar(); ok(L, 'achou terreno plano ' + JSON.stringify(L)); await p.waitForTimeout(1500);
    await p.evaluate(() => { const m = __game.mochila; m.casas.fill(null); for (const [i, n] of [['madeira', 300], ['pedra', 40], ['fibra', 40], ['corda', 80], ['palha', 160], ['facao', 1]]) m.poe(i, n); __game.obras.escolhe('fundacao'); });
    await p.waitForTimeout(400); await foto('obra_fantasma'); console.log('motivo', await p.evaluate(() => __game.obras.alvo.motivo));
    const m0 = await conta('madeira'); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(900);
    ok((await conta('madeira')) === m0 - 10 && (await p.evaluate(() => __game.obras.casas.length)) === 1, 'o clique põe a fundação e gasta 10 de madeira'); await foto('obra_fundacao');
    await p.evaluate(() => __game.obras.escolhe('parede')); await p.waitForTimeout(400); await foto('obra_parede_fantasma'); ok(await p.evaluate(() => __game.obras.alvo.pode), 'a parede acha encaixe na fundação');
    await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(900); ok((await p.evaluate(() => __game.obras.casas[0]?.casa.pecas.length)) === 2, 'a parede fica');
    await p.evaluate(() => __game.obras.escolhe(null)); const m1 = await conta('madeira');
    await p.keyboard.down('KeyX'); await p.waitForTimeout(1000); await p.keyboard.up('KeyX'); await p.waitForTimeout(300); await foto('obra_desmonta'); ok((await conta('madeira')) > m1, `X desmonta e devolve: ${m1} → ${await conta('madeira')}`);
  }
  if (cenas.includes('casa') || cenas.includes('fps')) {
    await p.evaluate(() => { const O = __game.obras; O.escolhe(null); for (const q of [...__game.world.obras]) O.esconde(q); O.casas.length = 0; O.moveis.length = 0; });
    const L = await lugar();
    const deFora = () => p.evaluate(([x, y]) => { const g = __game, P = g.player; P.x = x + 330; P.y = y - 180; P.z = g.world.groundZ(P.x, P.y); g.gameCam.yaw = P.angle = Math.atan2(180, -330); g.gameCam.idle = -99; g.gameCam.pitch = 0.12; g.gameCam.dist = 230; }, L);
    await deFora(); await p.waitForTimeout(2500);
    const antes = cenas.includes('fps') && await mede();
    // casa de 2 x 2 módulos pelas mesmas regras do jogo
    const n = await p.evaluate(([x, y]) => {
      const g = __game, O = g.obras, W = g.world; let hi = -1e9; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) hi = Math.max(hi, W.field.H(x + i * 45, y + j * 45));
      const Casa = window.__Casa, c = { x: x - 72, y: y - 72, z: Math.max(hi + 19, 36), ang: 0, r: 400, casa: null };
      return { x: c.x, y: c.y, z: c.z };
    }, L);
    await p.evaluate(async ([n]) => {
      const g = __game, O = g.obras, m = g.mochila, P = g.player, yaw = 0; m.casas.fill(null);
      // a primeira fundação vem do modo de construir; as outras peças saem de procura(), como na mira
      const e = O.alvo; O.modo = 'fundacao'; m.poe('madeira', 300); m.poe('corda', 60); e.casa = null; e.pode = true; e.ang = 0; e.m.makeScale(48, 48, 48).setPosition(n.x, n.z, n.y); O.coloca();
      const c = O.casas[0], poe = (t, x, y, z) => { m.casas.fill(null); for (const i of ['madeira', 'madeira', 'palha', 'corda', 'pedra', 'fibra']) m.poe(i, 100); O.modo = t; const v = c.casa.procura(t, x, y, z, 2.4); if (!v) return console.log('sem vaga', t, x, y, z); e.casa = c; e.vaga = v; e.pode = true; e.m.copy(O.matrizDe(c, t, v, c.casa.natural(t, v))); O.coloca(); };
      for (const [x, z] of [[3, 0], [0, 3], [3, 3]]) poe('fundacao', x, 0, z);
      for (const z of [0, 3]) { poe(z ? 'parede_janela' : 'parede', -1.5, 1.4, z); poe(z ? 'parede' : 'parede_porta', 4.5, 1.4, z); }
      for (const x of [0, 3]) { poe('parede_janela', x, 1.4, -1.5); poe('parede', x, 1.4, 4.5); }
      poe('porta', 4.5, 1, 0); poe('escada', 4.9, 0, 0);
      for (const x of [0, 3]) for (const z of [0, 3]) poe('telhado', x, 3.4, z);
      for (const x of [-1.5, 4.5]) for (const z of [0, 3]) poe('empena', x, 3.4, z);
      O.escolhe(null);
      const M = 48, chao = (t, x, z, a) => { const q = e.m.clone().makeRotationY(a); q.scale({ x: M, y: M, z: M }); q.setPosition(c.x + x * M, c.z, c.y + z * M); O.poeMovel(t, q); };
      chao('bau', 0, -1, 0); chao('bancada', 0, 3.9, Math.PI); chao('rede', 2.6, 3.4, 0);
      P.x = c.x + 72 + 330; P.y = c.y + 72 - 180; P.z = g.world.groundZ(P.x, P.y); g.gameCam.yaw = Math.atan2(c.y + 72 - P.y, c.x + 72 - P.x); g.gameCam.pitch = 0.12; g.gameCam.dist = 230;
      window.__pecas = c.casa.pecas.map((p) => p.tipo).join(' ');
    }, [n]);
    console.log('peças:', await p.evaluate(() => window.__pecas));
    await p.waitForTimeout(2500);
    if (cenas.includes('casa')) {
      await foto('casa_fora');
      const olha = async (nome, lx, lz, yaw, pitch, dist) => { await p.evaluate(([lx, lz, yaw, pitch, dist]) => { const g = __game, c = g.obras.casas[0], P = g.player; P.x = c.x + lx * 48; P.y = c.y + lz * 48; P.z = c.z + 1; g.gameCam.yaw = yaw; g.gameCam.pitch = pitch; g.gameCam.dist = dist; }, [lx, lz, yaw, pitch, dist]); await p.waitForTimeout(900); await foto(nome); };
      await olha('casa_dentro', 2.2, 0.4, 2.3, 0.15, 220); ok(Math.abs(await p.evaluate(() => __game.player.z - __game.obras.casas[0].z)) < 4, 'fica em pé no assoalho');
      await p.evaluate(() => { __game.gameCam.yaw = Math.PI; }); await tecla('KeyW', 1500); const lx = await p.evaluate(() => (__game.player.x - __game.obras.casas[0].x) / 48); ok(lx > -1.5, 'não atravessa a parede: x = ' + lx.toFixed(2));
      await olha('casa_porta', 3.6, 0, 0, 0.12, 200); await tecla('KeyE'); await p.waitForTimeout(900); await foto('casa_porta_aberta'); ok(await p.evaluate(() => __game.world.obras.find((q) => q.tipo === 'porta').peca.aberta), 'E abre a porta');
      await p.evaluate(() => { __game.gameCam.yaw = 0; }); await tecla('KeyW', 2600); const s = await p.evaluate(() => { const g = __game, c = g.obras.casas[0], P = g.player; return [(P.x - c.x) / 48, (P.z - c.z) / 48, (P.z - g.world.groundZ(P.x, P.y)) / 48].map((v) => +v.toFixed(2)); }); ok(s[0] > 5.5 && s[1] < -0.3, 'sai pela porta e desce a escada ' + s); await foto('casa_escada');
      await p.evaluate(() => { const g = __game, c = g.obras.casas[0], P = g.player; P.x = c.x + 7.4 * 48; P.y = c.y; P.z = g.world.groundZ(P.x, P.y); g.gameCam.yaw = P.angle = Math.PI; g.gameCam.idle = -9; }); await p.waitForTimeout(300);
      const anda = tecla('KeyW', 2300), rota = []; for (let i = 0; i < 8; i++) { rota.push(await p.evaluate(() => { const g = __game, c = g.obras.casas[0], P = g.player; return [(P.x - c.x) / 48, (P.y - c.y) / 48, (P.z - c.z) / 48].map((v) => +v.toFixed(1)).join(' '); })); await p.waitForTimeout(260); } await anda; console.log('rota da subida', rota.join(' | ')); ok((await p.evaluate(() => __game.player.z - __game.obras.casas[0].z)) > -6, 'sobe a escada de volta'); await foto('casa_volta');
    }
    if (cenas.includes('fps')) {
      await deFora(); await p.waitForTimeout(1500);
      console.log('sem a casa', JSON.stringify(antes), '· com a casa', JSON.stringify(await mede()));
    }
  }
  if (cenas.includes('chuva')) {
    await p.evaluate(() => { const g = __game, c = g.obras.casas[0], P = g.player; g.tempo.pula('chuva', 14); P.x = c.x + 2 * 48; P.y = c.y + 0.6 * 48; P.z = c.z + 1; g.gameCam.yaw = 0.5; g.gameCam.pitch = 0.1; g.gameCam.dist = 200; });
    await p.waitForTimeout(3000); await foto('chuva_dentro'); console.log('chuva', await p.evaluate(() => __game.CLIMA.chuva.toFixed(2)), 'coberto', await p.evaluate(() => { const o = __game.camera.position; return __game.world.coberto(o.x, o.z, o.y); }));
    await p.evaluate(() => { const g = __game, c = g.obras.casas[0], P = g.player; P.x = c.x + 72 + 330; P.y = c.y + 72 - 180; P.z = g.world.groundZ(P.x, P.y); g.gameCam.yaw = Math.atan2(c.y + 72 - P.y, c.x + 72 - P.x); g.gameCam.dist = 230; }); await p.waitForTimeout(1500); await foto('chuva_fora');
  }
  if (cenas.includes('arvore')) { // derruba uma árvore com o machado, junta as toras e faz uma fogueira
    await p.evaluate(() => { const g = __game, P = g.player; g.mochila.casas.fill(null); for (const [i, n] of [['machado', 1], ['madeira', 20], ['pedra', 20]]) g.mochila.poe(i, n); g.inv.sel = 'machado'; const q = g.world.streamer.propsNear(P.x, P.y, 1500).filter((q) => q.kind === 'tree' && q.collider > 9 && !g.world.cut.has(q.id)).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]; window.__arv = q; P.x = q.x - q.collider - 26; P.y = q.y; P.z = g.world.groundZ(P.x, P.y); P.angle = 0; g.gameCam.yaw = 0; g.gameCam.pitch = 0.3; g.gameCam.dist = 260; });
    await p.waitForTimeout(700);
    for (let i = 0; i < 26 && !(await p.evaluate(() => __game.world.cut.has(__arv.id))); i++) { await p.mouse.down(); await p.waitForTimeout(50); await p.mouse.up(); await p.waitForTimeout(850); }
    ok(await p.evaluate(() => __game.world.cut.has(__arv.id)), 'o machado derruba a árvore'); await p.waitForTimeout(3600);
    const t = await p.evaluate(() => __game.world.obras.filter((q) => q.item).length); ok(t > 0, `ficam ${t} toras e ${await p.evaluate(() => __game.coleta.tocos.length)} toco`); await foto('arvore_toras');
    await p.evaluate(() => { const g = __game, q = g.world.obras.find((q) => q.item), P = g.player; P.x = q.x - 45; P.y = q.y; P.z = g.world.groundZ(P.x, P.y); }); await p.waitForTimeout(400);
    const n = await conta('madeira'); await tecla('KeyE'); await p.waitForTimeout(300); ok((await conta('madeira')) > n, `E pega a tora: ${n} → ${await conta('madeira')}`);
    await p.evaluate(() => { const g = __game; g.gameCam.pitch = 0.5; g.obras.escolhe('fogueira'); }); await p.waitForTimeout(300); console.log('fogueira:', await p.evaluate(() => __game.obras.alvo.motivo));
    for (let i = 0; i < 8 && !(await p.evaluate(() => __game.obras.alvo.pode)); i++) { await p.evaluate(() => { __game.gameCam.yaw += 0.8; }); await p.waitForTimeout(250); }
    await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.evaluate(() => __game.obras.escolhe(null)); await p.waitForTimeout(2500); ok((await p.evaluate(() => __game.obras.fogos.length)) === 2, 'a fogueira nova acende'); await foto('arvore_fogueira');
  }
  if (cenas.includes('salvo')) {
    const antes = await p.evaluate(() => { __game.salvo.grava(); return [__game.obras.casas[0]?.casa.pecas.length, __game.obras.moveis.length, __game.mochila.conta('madeira')]; });
    await entra(); const d = await p.evaluate(() => [__game.obras.casas[0]?.casa.pecas.length, __game.obras.moveis.length, __game.mochila.conta('madeira')]);
    ok(JSON.stringify(antes) === JSON.stringify(d), `recarregar a página devolve tudo: ${antes} → ${d}`);
  }
  console.log(erros ? `${erros} problema(s)` : 'tudo certo');
} finally { await b.close(); srv.close(); }
