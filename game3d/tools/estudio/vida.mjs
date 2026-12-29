// Vive no jogo de verdade: bebe, come, assa, corta, pesca e descansa, com foto de cada momento.
// Uso: node tools/estudio/vida.mjs <pasta de saída> [cena ...]   (cenas: rio cuia fogo cha caca pesca ipe castanha come senta febre fps)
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
const js = (await build({ nodePaths: [path.join(aqui, 'node_modules')], stdin: { contents: "import './main.js'; import * as itens from './itens.js'; window.__game.itens = itens;", resolveDir: path.join(raiz, 'src') }, bundle: true, format: 'esm', write: false, logLevel: 'error' })).outputFiles[0].text;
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
  const p = await b.newPage({ viewport: { width: Math.round(1920 / dpr), height: Math.round(1080 / dpr) }, deviceScaleFactor: dpr }); let falhas = 0;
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
  console.log('abertura', JSON.stringify(await p.evaluate(() => window.__abertura || null)));
  await p.waitForTimeout(3500);
  const foto = async (nome) => { await p.screenshot({ path: `${saida}/${nome}.jpg`, quality: 90, type: 'jpeg' }); };
  const quer = (n) => !cenas.length || cenas.includes(n);
  const espera = (ms) => p.waitForTimeout(ms);
  await p.evaluate(() => { const g = __game; g.dinos.enabled = false; for (const d of g.dinos.todos) d.body?.dispose(); g.dinos.todos = []; g.tempoSettings.automatico = false; g.tempoSettings.relogio = false; g.tempo.pula('sol', 9.5); g.item = (id, n) => g.itens.recebe(id, n); });
  // põe a pessoa num lugar, virada para um ponto, com a câmera de lado
  const vai = (x, y, ax, ay, lado = 0, dist = 230, alto = 0.3) => p.evaluate(([x, y, ax, ay, lado, dist, alto]) => { const g = __game, q = g.player; Object.assign(q, { x, y, vx: 0, vy: 0, attack: null, z: g.world.groundAt ? g.world.groundAt(x, y, 1e3) : g.world.groundZ(x, y) }); q.angle = Math.atan2(ay - y, ax - x); g.gameCam.yaw = q.angle + lado; g.gameCam.pitch = alto; g.gameCam.dist = dist; g.gameCam.idle = 9; g.gameCam.dragging = false; g.vida.volta0 = null; }, [x, y, ax, ay, lado, dist, alto]);
  const estado = () => p.evaluate(() => { const g = __game, v = g.vida.v, q = g.player; return { fome: +v.fome.toFixed(1), sede: +v.sede.toFixed(1), febre: +v.febre.toFixed(1), germes: +v.germes.toFixed(2), vida: +q.hp.toFixed(0), ato: g.vida.ato?.nome || null, dica: g.avisos.textos.join(' | '), z: +q.z.toFixed(1), cuia: g.vida.cuia, bolsa: Object.fromEntries(g.itens.mochila.casas.filter(Boolean).map((c) => [c.id, c.n])) }; });
  const mede = (cond, texto) => { console.log(cond ? 'ok    ' : 'FALHOU', texto); if (!cond) falhas++; };
  // distância entre a mão (ou o que ela segura) e o alvo do gesto, na hora marcada
  const mao = (L = 'd') => p.evaluate((L) => { const g = __game, a = g.player.attack; if (!a?.ponto) return null; const m = g.playerMesh.maos.pega[L].getWorldPosition(g.camera.position.clone()); return +(Math.hypot(m.x - a.ponto.x, m.y - a.ponto.z, m.z - a.ponto.y) / 0.48).toFixed(1); }, L);
  const tecla = async (k) => { await p.keyboard.down(k); await espera(50); await p.keyboard.up(k); };
  const ate = (t, max = 9000) => p.waitForFunction((t) => __game.player.attack && __game.player.attack.t - (__game.player.attack.golpe.comeco || 0) >= t, t, { timeout: max }).catch(() => console.log('não chegou em', t));
  const fim = () => p.waitForFunction(() => !__game.vida.ocupado && !__game.player.attack, null, { timeout: 12000 }).catch(() => console.log('gesto não acabou'));
  // beira do rio: chão baixo com água logo à frente
  const beira = await p.evaluate(() => { const g = __game, H = (x, y) => g.world.field.H(x, y), P = g.campfire; let m = null; for (let r = 150; r < 4500 && !m; r += 40) for (let k = 0; k < 40; k++) { const a = k * 0.157, x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r, h = H(x, y); if (h < -10 || h > 6) continue; for (let j = 0; j < 12; j++) { const b = j * 0.524; if (H(x + Math.cos(b) * 25, y + Math.sin(b) * 25) < -4 && H(x + Math.cos(b) * 90, y + Math.sin(b) * 90) < -26 && !g.world.colliders(x, y).some((c) => Math.hypot(x - c.x, y - c.y) < c.collider + 20)) { m = { x, y, ax: x + Math.cos(b) * 60, ay: y + Math.sin(b) * 60, r }; break; } } if (m) break; } return m; });
  console.log('beira', JSON.stringify(beira));
  const F = await p.evaluate(() => ({ x: __game.campfire.x, y: __game.campfire.y }));
  const roda = async (nome, f) => { if (!quer(nome)) return; try { await f(); } catch (e) { falhas++; console.log('FALHOU', nome, e.message.split('\n')[0]); } };

  await roda('vara', async () => { // o que é a vara no chão ao lado do pé
    await vai(beira.x, beira.y, beira.ax, beira.ay); await tecla('Digit5'); await p.evaluate(() => { __game.gameCam.pitch = 0.5; }); await espera(2500); await foto('vara');
    console.log(await p.evaluate(() => { const g = __game, r = [], P = g.player; g.scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.visible) return; let q = o, v = true, nomes = []; while (q) { v &&= q.visible; nomes.push(q.name || q.type); q = q.parent; } if (!v) return; const m = o.getWorldPosition(g.camera.position.clone()); if (Math.hypot(m.x - P.x, m.z - P.y) < 110) r.push(nomes.slice(0, 4).join('<') + ' ' + [m.x - P.x, m.y, m.z - P.y].map(Math.round)); }); return r.join('\n') + '\nprops ' + g.world.streamer.propsNear(P.x, P.y, 120).map((q) => q.kind + '/' + q.sp + '/' + q.variant).join(' ') + ' lancas ' + g.combat.lancas.length; }));
  });
  await roda('arco', async () => { // com o arco escolhido os gestos também acontecem
    await p.evaluate(() => { const g = __game, K = g.vida.cozinha; for (const e of [...K.noFogo]) K.tira(e); g.vida.cuia.nivel = 0; g.item('carne_crua', 1); g.item('camucamu', 3); }); await tecla('Digit4');
    await vai(F.x + 75, F.y + 30, F.x, F.y); await espera(900); await tecla('KeyE'); await ate(1.0); await foto('arco-finca'); await fim(); await espera(300); await foto('arco-espeto');
    const d = await p.evaluate(() => { const g = __game, e = g.vida.cozinha.noFogo[0]; return e ? +Math.hypot(e.g.position.x - g.campfire.x, e.g.position.z - g.campfire.y).toFixed(1) : null; }); mede(d !== null && d < 42, `com o arco, espeto a ${d} do meio do fogo`);
    await p.evaluate(() => { __game.vida.v.fome = 40; }); await vai(F.x + 200, F.y + 60, F.x, F.y); await espera(600); await tecla('KeyQ'); await ate(0.9); await foto('arco-come'); await fim(); await tecla('Digit1');
  });
  await roda('revisao', async () => { // o que a revisão achou: nada se duplica nem se perde
    const r = await p.evaluate(async () => {
      const g = __game, v = g.vida, P = g.player, B = g.itens.mochila, R = {}, dorme = (ms) => new Promise((ok) => setTimeout(ok, ms)), K = v.cozinha;
      for (const e of [...K.noFogo]) K.tira(e); if (!B.conta('cuia')) g.item('cuia', 1); v.cuia = { onde: 'mao', nivel: 1, tipo: 'clara' }; v.malhaCuia.visible = false;
      K.poePanela({ ang: 0, F: g.campfire, nivel: 1, tipo: 'clara', casca: true }, v.malhaCuia.position); v.cuia = { onde: 'fogo', nivel: 0, tipo: 'clara' };
      v.usa('cuia'); R.cuiaNoFogo = !v.ocupado; const s = v.guarda(); R.salvo = s.cuia.nivel === 1 && s.assando.includes('casca_ipe'); K.tiraPanela(); v.cuia.onde = 'mao';
      g.item('carne_assada', 1); const n = B.conta('carne_assada'); v.v.fome = 40; v.come('carne_assada'); await dorme(500); P.attack = null; await dorme(150); R.mordida = B.conta('carne_assada') === n;
      v.come('carne_assada'); await dorme(6500); R.comeu = B.conta('carne_assada') === n - 1 && v.v.fome > 60;
      const reservas = K.reserva.carne.length; K.tira({ id: 'carne', g: K.reserva.carne[0] }); R.reserva = K.reserva.carne.length === reservas;
      v.faz('sentar', { aim: 0 }); await dorme(3200); R.sentou = v.sentado; v.dormindo = 0.7; const hora = P.hp = 50; P.attack = null; await dorme(1200); R.naoDormiu = P.hp < 60 && hora === 50;
      return R;
    });
    for (const k in r) mede(r[k], 'revisão: ' + k);
    await p.evaluate(() => { const v = __game.vida; v.v.fome = 40; __game.item('camucamu', 2); v.faz('sentar', { aim: 0 }); }); await espera(3200); await tecla('KeyQ'); await espera(2600); mede((await estado()).ato === 'petiscar' || (await estado()).fome > 41, 'sentado, Q levanta e come');
  });
  await roda('revisao2', async () => { // as outras correções, com o teclado
    const conta = (id) => p.evaluate((id) => __game.itens.mochila.conta(id), id), dica = () => p.evaluate(() => __game.avisos.textos.join(' | '));
    await vai(beira.x, beira.y, beira.ax, beira.ay); await p.evaluate(() => { const g = __game, P = g.player; g.vida.v.sede = 40; g.coleta.larga('pedra', 1, P.x + Math.cos(P.angle) * 20, P.y + Math.sin(P.angle) * 20); }); await espera(900);
    const n = await conta('pedra'); await tecla('KeyE'); await espera(700); mede(await conta('pedra') === n + 1 && !(await estado()).ato, 'com sede na beira, E pega a pedra do chão'); await fim(); await espera(500);
    await tecla('KeyE'); await espera(500); mede((await estado()).ato === 'beber', 'sem nada no chão, E bebe'); await fim();
    await vai(F.x + 200, F.y + 60, F.x, F.y); await p.evaluate(() => { __game.obras.escolhe('fogueira'); }); await espera(400); await tecla('KeyR'); await espera(500); const construindo = await p.evaluate(() => !!__game.obras.modo); mede(construindo && !(await estado()).ato, 'construindo, R não senta'); await p.evaluate(() => __game.obras.escolhe(null));
    const c = await conta('carne_crua'); await p.evaluate(() => { const g = __game; g.combat.aoAbater({ x: g.player.x, y: g.player.y, sp: { cave: true, carne: 5 } }); g.combat.aoAbater({ x: g.player.x, y: g.player.y, sp: { cave: true, carne: 0 } }); }); mede(await conta('carne_crua') === c + 5, 'bicho da caverna dá a carne na hora; morcego não dá');
    const r = await p.evaluate(async () => { // tirado do fogo no meio do gesto: um assado só
      const g = __game, v = g.vida, K = v.cozinha, B = g.itens.mochila, dorme = (ms) => new Promise((ok) => setTimeout(ok, ms)); for (const e of [...K.noFogo]) K.tira(e);
      Object.assign(g.player, { x: g.campfire.x + 61, y: g.campfire.y, z: g.world.groundZ(g.campfire.x + 61, g.campfire.y), vx: 0, vy: 0, attack: null }); await dorme(300);
      const e = K.finca('carne', 0, v.fogo, v.playerMesh.maos.coisas.carne); e.t = 25; const n = B.conta('carne_assada'), reserva = K.reserva.carne.length;
      v.tiraDoFogo(e); await dorme(500); const comecou = !!v.ocupado; K.tira(e); v.ganha(v.vira(e)); await dorme(4500); return [comecou, B.conta('carne_assada') - n, K.reserva.carne.length - reserva];
    });
    mede(r[0] && r[1] === 1 && r[2] === 1, 'retirada dupla do fogo não duplica ' + JSON.stringify(r));
    await vai(beira.x, beira.y, beira.ax, beira.ay); await tecla('Digit5'); await espera(600);
    const q = await p.evaluate(async () => { // peixe numa lança longe não impede a pesca, e chega à mochila quando ela volta
      const g = __game, P = g.vida.pesca, dorme = (ms) => new Promise((ok) => setTimeout(ok, ms)), l = { fim: false }; P.longe = { grande: false, lanca: l }; await dorme(300);
      const f = g.fish.fish.find((q) => q.alive && !q.big), a = P.j.mira(); Object.assign(f, { x: g.player.x + Math.cos(a) * 60, y: g.player.y + Math.sin(a) * 60, vel: 0 }); const livre = !!P.alvo(a), porque = [P.beira, !!P.na, P.quieto, g.player.z, g.player.swimming, a, g.player.angle, Math.hypot(f.x - g.player.x, f.y - g.player.y)], n = g.itens.mochila.conta('peixe_cru'); l.fim = true; await dorme(4500); return [livre, g.itens.mochila.conta('peixe_cru') - n, porque];
    });
    mede(q[0] && q[1] === 1, 'peixe na lança arremessada ' + JSON.stringify(q)); await tecla('Digit1');
    await vai(F.x + 200, F.y + 200, F.x + 400, F.y + 300); await p.evaluate(() => { const g = __game, P = g.player; P.hp = P.maxHp = 1e4; g.dinos.enabled = true; const m = g.dinos.spawn('onca', P.x + 80, P.y + 40); m.z = g.world.groundZ(m.x, m.y); g.combat.hitAnimal(m, 999, m.x, m.y, m.z + 60); }); await espera(2600);
    await p.evaluate(() => { const g = __game, P = g.player; const o = g.dinos.spawn('onca', P.x - 380, P.y); o.z = g.world.groundZ(o.x, o.y); o.angry = 20; }); let viu = ''; for (let i = 0; i < 20 && !/Onça-pintada (vai|vem|está)/.test(viu); i++) { await espera(150); viu = await dica(); } await foto('aviso-predador');
    mede(/Onça-pintada (vai|vem|está)/.test(viu), 'corpo no chão não esconde o aviso do predador: ' + viu); await p.evaluate(() => { const g = __game; g.dinos.enabled = false; g.player.maxHp = 100; g.player.hp = 100; for (const d of g.dinos.todos) d.body?.dispose(); g.dinos.todos = []; });
  });
  await roda('agua', async () => { // cor da água da cuia ao pé do fogo
    await vai(F.x + 120, F.y - 60, F.x, F.y, 0.5, 120, 0.7);
    for (const tipo of ['clara', 'cha']) { await p.evaluate((tipo) => { const g = __game, K = g.vida.cozinha, c = g.campfire, V = g.camera.position.clone(); K.tiraPanela(); K.poePanela({ ang: 0, F: g.vida.fogo, nivel: 1, tipo }, V.set(c.x + 28, g.world.groundZ(c.x + 28, c.y) + 5, c.y)); }, tipo); await espera(600); await foto('agua-' + tipo); }
    const q = await p.evaluate(() => { const g = __game, v = g.vida.cozinha.cuia.position.clone().project(g.camera); return [(v.x + 1) * 960, (1 - v.y) * 540].map(Math.round); }); console.log('cuia na tela', q.join(',')); await p.evaluate(() => __game.vida.cozinha.tiraPanela());
  });
  await roda('rio', async () => {
    await vai(beira.x, beira.y, beira.ax, beira.ay); await espera(1500); const a = await estado(); console.log(a.dica);
    // só um registro, quadro a quadro, sem julgar: distância da mão ao ponto da água em cada instante do gesto
    await p.evaluate(() => { const g = __game, L = (g.registroMao = []), v = g.camera.position.clone(), passo = () => { const a = g.player.attack; if (a?.ponto) { g.playerMesh.maos.pega.d.getWorldPosition(v); L.push([a.t - a.golpe.comeco, Math.hypot(v.x - a.ponto.x, v.y - a.ponto.z, v.z - a.ponto.y) / 0.48]); } if (L.length < 3000 && (a || !L.length)) requestAnimationFrame(passo); }; passo(); });
    await tecla('KeyE'); await ate(0.3); await foto('rio-1'); await ate(1.0); await foto('rio-2'); const d = await mao(); await ate(1.75); await foto('rio-3'); await ate(2.2); await foto('rio-4'); await fim();
    const b = await estado(); mede(b.sede > a.sede + 18, `beber: sede de ${a.sede} para ${b.sede}`); mede(d !== null && d < 8, `mão a ${d} cm da água`); console.log('registro da mão (s: cm)', await p.evaluate(() => { const L = __game.registroMao; return [0.6, 0.7, 0.8, 0.85, 0.9, 1, 1.1, 1.2, 1.28, 1.4, 1.5, 1.6].map((t) => { const q = L.find((q) => q[0] >= t); return t + ': ' + (q ? q[1].toFixed(1) : '-'); }).join('  '); }));
  });
  await roda('cuia', async () => {
    await vai(F.x + 120, F.y - 60, F.x + 66, F.y - 34); await espera(1200); console.log((await estado()).dica); await foto('cuia-0'); await tecla('KeyE'); await ate(1.05); await foto('cuia-1'); await ate(1.7); await foto('cuia-2'); await fim();
    mede((await estado()).cuia.onde === 'mao', 'cuia na mão');
    await vai(beira.x, beira.y, beira.ax, beira.ay); await espera(1500); await tecla('KeyR'); await ate(1.2); await foto('cuia-3'); await ate(1.8); await foto('cuia-4'); await fim(); mede((await estado()).cuia.nivel === 1, 'cuia cheia');
  });
  await roda('fogo', async () => {
    await p.evaluate(() => { __game.item('carne_crua', 2); __game.item('peixe_cru', 1); });
    for (let i = 0; i < 3; i++) { await vai(F.x + 75, F.y + 30, F.x, F.y); await espera(700); if (!i) console.log((await estado()).dica); await tecla('KeyE'); await ate(1.12); await foto(`fogo-${i}-finca`); await fim(); }
    await vai(F.x + 80, F.y + 60, F.x, F.y, 0.7, 170, 0.3); await espera(700); await foto('fogo-cru');
    mede(await p.evaluate(() => __game.vida.cozinha.noFogo.length) === 3, 'três espetos no fogo');
    await p.evaluate(() => { for (const e of __game.vida.cozinha.noFogo) e.t = 23; }); await espera(400); await foto('fogo-pronto');
    await tecla('KeyE'); await ate(1.25); await foto('fogo-tira'); await fim(); await p.evaluate(() => { for (const e of __game.vida.cozinha.noFogo) e.t = 62; }); await espera(300); await foto('fogo-queimado');
    const e = await estado(); mede((e.bolsa.carne_assada || 0) + (e.bolsa.peixe_assado || 0) === 1, 'assado na mochila ' + JSON.stringify(e.bolsa));
  });
  await roda('cha', async () => {
    await p.evaluate(() => { const g = __game; g.vida.cozinha.noFogo.slice().forEach((e) => g.vida.cozinha.tira(e)); for (const id of ['carne_crua', 'peixe_cru']) g.itens.mochila.tira(id, g.itens.mochila.conta(id)); if (!g.itens.mochila.conta('cuia')) g.item('cuia', 1); g.item('casca_ipe', 2); g.vida.v.febre = 60; g.vida.v.doente = 300; g.vida.cuia = { onde: 'mao', nivel: 1, tipo: 'barrenta' }; });
    await vai(F.x + 75, F.y + 30, F.x, F.y); await espera(700); console.log((await estado()).dica); await foto('cha-febre'); await tecla('KeyE'); await ate(1.1); await foto('cha-1'); await fim(); await foto('cha-2');
    await p.evaluate(() => { __game.vida.cozinha.panela.t = 23.5; }); await espera(1200); await foto('cha-3'); await tecla('KeyE'); await fim(); const a = await estado(); mede(a.cuia.tipo === 'cha', 'chá pronto'); await tecla('KeyQ'); await ate(1.4); await foto('cha-4'); await ate(2.3); await foto('cha-5'); await fim(); await espera(3000);
    const b = await estado(); mede(b.febre < a.febre - 2, `febre de ${a.febre} para ${b.febre}`);
  });
  await roda('caca', async () => {
    await vai(F.x + 200, F.y + 200, F.x + 400, F.y + 300); await espera(500);
    const d = await p.evaluate(() => { const g = __game, P = g.player; g.dinos.enabled = true; const d = g.dinos.spawn('onca', P.x + 80, P.y + 40); d.z = g.world.groundZ(d.x, d.y); g.combat.hitAnimal(d, 999, d.x, d.y, d.z + 60); return [d.x, d.y]; });
    await espera(2600); await vai(d[0] + 62, d[1] + 25, d[0], d[1]); await espera(400); console.log((await estado()).dica); console.log(await p.evaluate(() => { const g = __game, P = g.player, d = g.dinos.list.find((q) => q.dead); return JSON.stringify(d ? { dist: Math.round(Math.hypot(d.x - P.x, d.y - P.y)), pelvis: d.pelvis?.map((v) => Math.round(v)), boca: d.mouth?.map((v) => Math.round(v)), eu: [P.x, P.y, P.z].map(Math.round), z: Math.round(d.z), r: Math.round(d.bodyR), morto: d.deadT, carne: d.carneResta, ocupado: g.vida.ocupado, golpe: !!P.attack, chao: P.grounded, livre: g.vida.livre() } : 'nenhum morto'); })); await foto('caca-0');
    for (let i = 0; i < 4; i++) { await tecla('KeyE'); if (!i) { await ate(0.9); await foto('caca-1'); await ate(1.5); await foto('caca-2'); console.log('mão que puxa a', await mao('e'), 'cm'); await ate(2.45); await foto('caca-3'); await ate(2.8); await foto('caca-4'); } await fim(); }
    const e = await estado(); mede(e.bolsa.carne_crua >= 4, 'carne ' + JSON.stringify(e.bolsa)); await p.evaluate(() => { const g = __game; g.dinos.enabled = false; });
  });
  await roda('pesca', async () => {
    await vai(beira.x, beira.y, beira.ax, beira.ay); await tecla('Digit5'); await p.evaluate(() => { __game.gameCam.pitch = 0.5; });
    let ok = false; const t = Date.now(); while (Date.now() - t < 40000 && !(ok = await p.evaluate(() => { const g = __game; return !!g.vida.pesca.alvo(g.gameCam.yaw); }))) { await p.evaluate(([x, y]) => { const g = __game; g.gameCam.yaw = Math.atan2(y - g.player.y, x - g.player.x); }, [beira.ax, beira.ay]); await espera(250); }
    mede(ok, `peixe ao alcance em ${((Date.now() - t) / 1000).toFixed(0)} s`); await foto('pesca-0');
    const viu = await p.waitForFunction(() => /fisgar/.test(__game.avisos.textos.join()), null, { timeout: 15000 }).then(() => true, () => false); mede(viu && await p.evaluate(() => __game.fish.fish.every((f) => Number.isFinite(f.x + f.y + f.ang))), 'o aviso de fisgar aparece e nenhum peixe se perde');
    let pegou = false; for (let i = 0; i < 8 && !pegou; i++) { await p.waitForFunction(() => { const g = __game; return !g.player.attack && g.vida.pesca.alvo(g.gameCam.yaw); }, null, { timeout: 25000 }).catch(() => {}); await p.mouse.move(960, 500); await p.mouse.down(); await espera(30); await p.mouse.up(); await espera(170); await foto('pesca-1'); await espera(260); await foto('pesca-2'); pegou = await p.evaluate(() => !!__game.vida.pesca.na); console.log('tentativa', i + 1, pegou); if (!pegou) await fim(); }
    if (pegou) { await p.waitForFunction(() => __game.vida.ato?.nome === 'soltar', null, { timeout: 5000 }); await ate(0.9); await foto('pesca-3'); await ate(1.35); await foto('pesca-4'); await ate(1.8); await foto('pesca-5'); await fim(); }
    mede((await estado()).bolsa.peixe_cru >= 1, 'peixe na mochila'); await tecla('Digit1');
  });
  for (const [cena, teste, item] of [['ipe', "q.kind === 'tree' && q.sp === 'ipe'", 'casca_ipe'], ['castanha', "q.kind === 'deco' && q.variant === 1", 'castanha']]) await roda(cena, async () => {
    const q = await p.evaluate((t) => { const g = __game, f = new Function('q', 'return ' + t); const L = [...g.world.streamer.chunks.values()].flatMap((c) => c.props.list).filter(f).map((q) => ({ x: q.x, y: q.y, c: q.collider || 0, r: Math.round(Math.hypot(q.x - g.campfire.x, q.y - g.campfire.y)) })).sort((a, b) => a.r - b.r); return L[0] || null; }, teste);
    if (!q) return console.log(cena, 'nenhum por perto'); console.log(cena, 'a', (q.r / 48).toFixed(0), 'm da fogueira');
    await vai(q.x + q.c + 45, q.y + 5, q.x, q.y); await espera(3500); console.log((await estado()).dica); await tecla('KeyE'); await ate(1.0); await foto(cena + '-1'); await ate(1.7); await foto(cena + '-2'); await ate(2.1, 1500); await foto(cena + '-3'); await fim(); const e = await estado(); mede(e.bolsa[item] >= 1, item + ' ' + JSON.stringify(e.bolsa));
  });
  await roda('come', async () => {
    await p.evaluate(() => { __game.item('carne_assada', 1); __game.item('camucamu', 1); __game.vida.v.fome = 40; }); await vai(F.x + 160, F.y + 90, F.x, F.y, 2.3, 130, 0.12); await espera(700); const a = await estado(); await tecla('KeyQ'); await ate(0.6); await foto('come-1'); await ate(0.95); await foto('come-2'); await ate(1.7); await foto('come-3'); await ate(3.4); await foto('come-4'); await fim();
    const b = await estado(); mede(b.fome > a.fome + 28, `fome de ${a.fome} para ${b.fome}`); await p.evaluate(() => { __game.vida.v.fome = 80; __game.vida.v.sede = 60; }); await tecla('KeyQ'); await ate(0.85); await foto('come-5'); await fim();
  });
  await roda('senta', async () => {
    await p.evaluate(() => { __game.vida.v.descanso = 30; __game.tempo.pula('sol', 19.5); }); await vai(F.x + 95, F.y + 40, F.x, F.y); await espera(900); await tecla('KeyR'); await ate(0.7); await foto('senta-1'); await ate(2.5); await foto('senta-2'); const a = await p.evaluate(() => __game.vida.v.descanso); await espera(3000); const b = await p.evaluate(() => __game.vida.v.descanso); mede(b > a + 3, `descanso de ${a.toFixed(0)} para ${b.toFixed(0)}`); console.log((await estado()).dica);
    await tecla('KeyR'); await espera(4000); const h = await p.evaluate(() => __game.CLIMA.hora); mede(h < 7 && h > 6, 'acordou às ' + h.toFixed(1)); await foto('senta-3'); await p.keyboard.down('KeyW'); await espera(500); await foto('senta-4'); await espera(1500); await p.keyboard.up('KeyW'); await fim(); mede(!(await estado()).ato, 'levantou');
  });
  await roda('fps', async () => {
    for (const [n, x, y] of [['fogueira', F.x + 90, F.y + 40], ['rio', beira.x, beira.y]]) { await vai(x, y, F.x, F.y, 0, 250); await espera(2500); console.log('fps', n, JSON.stringify(await p.evaluate(async () => { const t = []; let a = performance.now(); const f = a + 5000; while (a < f) { await new Promise(requestAnimationFrame); t.push(performance.now() - a); a = performance.now(); } t.sort((x, y) => x - y); return { fps: Math.round((1000 * t.length) / t.reduce((x, y) => x + y, 0)), pior1: +t[Math.floor(t.length * 0.99)].toFixed(1) }; }))); }
  });
  console.log(falhas ? falhas + ' falha(s)' : 'tudo ok');
} finally { await b.close(); srv.close(); }
