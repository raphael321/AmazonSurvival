// Doma, monta, cavalga e desce no jogo de verdade, com o relógio na mão: sem placa de vídeo também anda quadro a quadro.
// Uso: PLAYWRIGHT=<pasta com playwright> node tools/estudio/cavalga.mjs <pasta de saída> [cenas: doma monta anda curva salta arvore ladeira rio desce mordida ponte salva desmaia]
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
// o relógio: depois de aberto, um quadro só anda quando a prova manda, e só desenha quando ela quer foto
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let fila = null; window.requestAnimationFrame = (f) => { if (window.__mao && String(f).includes('render.calls')) { fila = f; return 0; } return raf(f); };
  window.__passa = (n, desenha) => { const g = __game; window.__rel ??= performance.now(); for (let i = 0; i < n; i++) { const pinta = desenha && i >= n - 3; if (!g.__r) g.__r = g.pos.render.bind(g.pos); g.pos.render = (...a) => { window.__arg = a; if (pinta) g.__r(...a); }; __rel += 1000 / 60; const f = fila; fila = null; f(__rel); window.__olho?.(); } }; });
const abre = async () => {
  const t = Date.now(); await p.goto(`http://127.0.0.1:${srv.address().port}/?corpo=${CORPO}`, { waitUntil: 'commit', timeout: 180000 });
  await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && __game.capyMesh.body && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 400000 });
  await p.evaluate(() => { const g = __game; window.__mao = true; g.dinos.enabled = false; for (const d of g.dinos.todos || []) d.body?.dispose(); g.dinos.todos = []; g.dinos.list = []; const s = document.getElementById('start'); if (s) s.hidden = true; g.qualidade.auto = false; g.tempoSettings.automatico = false; g.tempoSettings.relogio = false; g.tempo.pula('sol', 9.5); g.vida.v.fome = g.vida.v.sede = 100; });
  await p.waitForTimeout(600); await p.evaluate(() => __passa(20)); console.log('  abriu em', Math.round((Date.now() - t) / 1000), 's ·', await p.evaluate(() => __game.renderer.info.programs.length), 'programas');
};
const passa = (s) => p.evaluate((n) => __passa(n), Math.round(s * 60)), G = (f, a) => p.evaluate(f, a);
// foto de estúdio dentro do jogo: câmera posta à mão, parada, três desenhos seguidos (sem borrão nem tremor); com painel, a vista de quem joga
const foto = async (nome, cam = {}) => {
  const u = await G((c) => {
    const g = __game, A = () => { const a = [...__arg]; return a; };
    g.view.semRecorte = !c.painel; if (c.painel) __passa(3, true); else {
      __passa(1);
      const C = g.camera, P = g.capy, a = P.angle + (c.lado ?? 1.4), d = c.dist ?? 150, z = Math.max(P.z, -8) + (c.mira ?? 42), pos = [P.x - Math.cos(a) * d, z + (c.alto ?? 0.15) * d, P.y - Math.sin(a) * d], f = C.fov;
      const chao = g.world.groundZ(pos[0], pos[2]) + 14; if (pos[1] < chao) pos[1] = chao;
      C.position.set(...pos); C.lookAt(P.x, z, P.y); C.fov = 45; C.updateProjectionMatrix(); C.updateMatrixWorld(); for (let k = 0; k < 4; k++) g.__r(...A()); C.fov = f; C.updateProjectionMatrix();
    }
    const a = g.renderer.domElement, o = document.createElement('canvas'); o.width = innerWidth; o.height = innerHeight; const x = o.getContext('2d'); for (const q of c.painel ? [a, ...[...document.querySelectorAll('canvas')].filter((q) => q !== a && q.width >= innerWidth)] : [a]) x.drawImage(q, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', 0.9);
  }, cam);
  await writeFile(`${saida}/${nome}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
};
const aperta = async (k) => { await p.keyboard.down(k); await G(() => __passa(1)); await p.keyboard.up(k); await G(() => __passa(1)); };
const seg = (k) => p.keyboard.down(k), solta = (k) => p.keyboard.up(k);
const est = () => G(() => { const g = __game, c = g.capy, P = g.player, r = (v) => Math.round(v * 10) / 10; return { estado: g.montaria.estado, u: r(g.montaria.u), v: r(g.montaria.v), c: [r(c.x), r(c.y), r(c.z)], p: [r(P.x), r(P.y), r(P.z)], ang: r(c.angle), nada: !!c.swimming, pNada: !!P.swimming, hp: Math.round(P.hp), trust: c.trust, tamed: c.tamed, cs: c.state, dica: g.avisos.textos.join(' | ') }; });
// lugar: 'plano' limpo longe do acampamento; a capivara e o jogador vão para lá
const plano = (folga = 260, incl = 0.12) => G(([folga, incl]) => { const g = __game, W = g.world, F = g.campfire; for (let r = 300; r < 6000; r += 60) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = F.x + Math.cos(a) * r, y = F.y + Math.sin(a) * r; if ((r > 1500 || W.streamer.propsNear(x, y, 170).filter((q) => q.kind !== 'tree').length < 4) && W.field.H(x, y) > 12 && W.field.slope(x, y) < incl && W.isFree(x, y, 60) && [0, 1, 2, 3, 4, 5, 6, 7].every((j) => { const u = x + Math.cos(j * 0.785) * folga, v = y + Math.sin(j * 0.785) * folga; return W.field.H(u, v) > 8 && W.field.slope(u, v) < incl * 1.6; })) return [x, y]; } return null; }, [folga, incl]);
const poe = async (x, y, ang = 0, montado = false) => { await G(([x, y, ang, montado]) => { const g = __game, c = g.capy, P = g.player; g.montaria.larga(); Object.assign(c, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, vz: 0, angle: ang, swimming: false, grounded: true, state: 'idle', timer: 9, home: [x, y] }); Object.assign(P, { x: x - Math.sin(ang) * -70, y: y - Math.cos(ang) * 70, vx: 0, vy: 0, vz: 0, attack: null, salta: null, swimming: false }); P.z = g.world.groundZ(P.x, P.y); P.angle = ang; g.gameCam.yaw = ang; if (montado) { c.tamed = true; Object.assign(P, { x, y, z: c.z }); g.montaria.jaMontado(); } }, [x, y, ang, montado]); await p.waitForTimeout(700); await passa(0.6); };
// vigia: salto de posição e de pose entre quadros, com o jogador preso ao lombo
const vigia = () => G(() => { const g = __game, w = (window.__v = { bacia: 0, gira: 0, onde: '', giraOnde: '', fora: 0, n: 0 }); let a = null; const H = ['Hips', 'Spine2', 'Head', 'LeftUpLeg', 'RightUpLeg', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg'].map((n) => g.playerMesh.raiz.getObjectByName(n)); window.__olho = () => { const q = H.map((o) => o.quaternion.clone()), h = H[0].getWorldPosition(H[0].position.clone()), c = g.capy; if (a) { const d = h.distanceTo(a.h) * 60; if (d > w.bacia) { w.bacia = Math.round(d); w.onde = g.montaria.estado + '@' + w.n; } q.forEach((x, i) => { const t = (x.angleTo(a.q[i]) * 180) / Math.PI; if (t > w.gira) { w.gira = Math.round(t * 10) / 10; w.giraOnde = H[i].name + '@' + w.n + g.montaria.estado; } }); } a = { q, h }; w.n++; }; });
const viu = () => G(() => { window.__olho = null; return __v; });
const cenas = {
  async fica() { console.log('aberto'); await new Promise((r) => setTimeout(r, 6e6)); },
  async doma() {
    const l = await plano(); await poe(...l, 0.4); await G(() => { const g = __game; g.capy.tamed = false; g.capy.trust = 0; g.player.fruits = 3; }); await vigia();
    for (let i = 0; i < 3; i++) { await passa(1); console.log('  ', JSON.stringify(await est())); if (!i) await foto('doma-0', { lado: 1.6 }); await aperta('KeyE'); await passa(i ? 1.3 : 0.9); if (!i) { for (let k = 0; k < 4; k++) { await passa(0.35); await foto('doma-' + (k + 1), { lado: 1.6, dist: 150 }); } } await passa(3.5); }
    const e = await est(); ok(e.tamed && e.trust === 3, 'três camu-camus oferecidos com calma domam: ' + JSON.stringify(e)); console.log('  ', JSON.stringify(await viu())); await foto('doma-fim', { lado: 1.2 });
  },
  async monta() {
    const l = await plano(); await poe(...l, 0.4); await G(() => { __game.capy.tamed = true; }); await passa(1.5); console.log('  ', JSON.stringify(await est())); await G(() => { const g = __game; g.gameCam.yaw = Math.atan2(g.capy.y - g.player.y, g.capy.x - g.player.x); }); await passa(0.4); console.log('  ', (await est()).dica); await foto('monta-0', { lado: 0.9 }); await vigia(); await aperta('KeyE');
    for (let i = 1; i < 12; i++) { await passa(0.25); await foto('monta-' + i, { lado: 0.9, dist: 170 }); } const e = await est(); const w = await viu(); ok(e.estado === 'montado' && Math.hypot(e.c[0] - l[0], e.c[1] - l[1]) < 80 && w.gira < 40, 'montou sem sair do lugar: ' + JSON.stringify(e)); console.log('  ', JSON.stringify(w));
  },
  async anda() {
    const l = await plano(500); await poe(...l, 0.4, true); await vigia(); await seg('KeyW'); await passa(2); const t = await est(); await foto('anda-trote', { lado: 1.5 }); await seg('ShiftLeft'); await passa(2); const g = await est(); for (let i = 0; i < 4; i++) { await foto('anda-galope' + i, { lado: 1.5 }); await passa(0.02); } await foto('anda-costas', { lado: 0, dist: 230, alto: 0.3 }); await solta('ShiftLeft'); await solta('KeyW'); await passa(1.5); const f = await est(); await seg('KeyW'); await seg('ShiftLeft'); await passa(1.2); await foto('anda-tela', { painel: true }); await solta('KeyW'); await solta('ShiftLeft'); await passa(1);
    ok(t.v > 90 && g.v > 200 && f.v < 5, `trote ${t.v}, galope ${g.v}, parou ${f.v}`); console.log('  ', JSON.stringify(await viu()));
  },
  async curva() { const l = await plano(420); await poe(...l, 0, true); await vigia(); await seg('KeyW'); await passa(1); await seg('KeyD'); await passa(1.2); await foto('curva', { lado: Math.PI, dist: 200 }); await solta('KeyD'); await solta('KeyW'); await seg('KeyS'); await passa(1.6); await solta('KeyS'); await passa(1); ok(true, JSON.stringify(await viu()) + JSON.stringify(await est())); },
  async salta() { const l = await plano(420); await poe(...l, 0, true); await vigia(); await seg('KeyW'); await passa(1.2); await p.keyboard.down('Space'); await passa(0.02); await p.keyboard.up('Space'); let alto = 0; for (let i = 0; i < 9; i++) { await passa(0.05); const e = await est(); alto = Math.max(alto, e.c[2] - await G(([x, y]) => __game.world.groundZ(x, y), e.c)); if (i % 3 === 1) await foto('salta-' + i, { lado: 1.5 }); } await passa(0.8); await solta('KeyW'); ok(alto > 25, `saltou ${alto.toFixed(0)}`); console.log('  ', JSON.stringify(await viu())); },
  async arvore() {
    const q = await G(() => { const g = __game, W = g.world, F = g.campfire; let m = null; for (const t of W.streamer.propsNear(g.player.x, g.player.y, 1500)) if (t.kind === 'tree' && t.collider > 12 && W.isFree(t.x - 200, t.y, 40) && W.field.slope(t.x - 100, t.y) < 0.2) { m = [t.x, t.y, t.collider]; break; } return m; }); if (!q) return ok(false, 'sem árvore');
    await poe(q[0] - 190, q[1], 0, true); await seg('KeyW'); await seg('ShiftLeft'); await passa(1.6); const boca = await G(() => { const g = __game, b = g.capyMesh.boca(), c = g.capy; return { dentro: g.world.noTronco(b.x, b.y, c.z, 0), longe: Math.hypot(b.x - c.x, b.y - c.y) }; }); await foto('arvore', { lado: 1.5 }); const e = await est(), d = Math.hypot(e.c[0] - q[0], e.c[1] - q[1]) - q[2]; await solta('KeyW'); await solta('ShiftLeft'); ok(d > 14 && !boca.dentro, `tronco segura: distância ${d.toFixed(0)}, v ${e.v}, focinho ${boca.dentro ? 'DENTRO' : 'fora'} (a ${boca.longe.toFixed(0)} do meio)`);
  },
  async ladeira() {
    const q = await G(() => { const g = __game, W = g.world, F = g.campfire, H = (x, y) => W.field.H(x, y); for (let r = 300; r < 7000; r += 70) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = F.x + Math.cos(a) * r, y = F.y + Math.sin(a) * r, s = W.field.slope(x, y); if (H(x, y) < 20 || s < 0.35 || s > 0.6 || !W.isFree(x, y, 50)) continue; const gx = H(x + 20, y) - H(x - 20, y), gy = H(x, y + 20) - H(x, y - 20), b = Math.atan2(gy, gx); if (H(x + Math.cos(b) * 160, y + Math.sin(b) * 160) - H(x, y) > 45) return [x - Math.cos(b) * 30, y - Math.sin(b) * 30, b]; } return null; }); if (!q) return ok(false, 'sem ladeira');
    await poe(...q, true); await vigia(); await seg('KeyW'); await passa(1); await foto('ladeira-sobe', { lado: 1.5 }); await solta('KeyW'); await seg('KeyS'); await passa(2.2); await foto('ladeira-desce', { lado: 1.5 }); await solta('KeyS'); await passa(0.8); console.log('  ', JSON.stringify(await viu())); await aperta('KeyE'); await passa(0.7); await foto('ladeira-apeia', { lado: 1.5 }); await passa(1); ok((await est()).estado === null, 'desceu na ladeira');
  },
  async rio() {
    const q = await G(() => { const g = __game, W = g.world, F = g.campfire, H = (x, y) => W.field.H(x, y); for (let r = 200; r < 7000; r += 50) for (let k = 0; k < 40; k++) { const a = k * 0.157, x = F.x + Math.cos(a) * r, y = F.y + Math.sin(a) * r; if (H(x, y) < 3 || H(x, y) > 16 || !W.isFree(x, y, 40)) continue; for (let j = 0; j < 12; j++) { const b = j * 0.524, X = (d) => H(x + Math.cos(b) * d, y + Math.sin(b) * d); if (X(120) < -15 && X(230) < -52 && X(320) < -52 && X(400) < -52) return [x, y, b]; } } return null; }); if (!q) return ok(false, 'sem rio');
    await poe(...q, true); await vigia(); await seg('KeyW'); let nadou = 0; for (let i = 0; i < 10; i++) { await passa(0.4); const e = await est(); if (e.nada) nadou++; if (i === 2 || i === 9) await foto('rio-' + i, { lado: 1.4 }); if (i === 9) await foto('rio-tela', { painel: true }); } await solta('KeyW'); await passa(1); ok(nadou > 2, 'nada com gente em cima ' + JSON.stringify(await est())); console.log('  ', JSON.stringify(await viu())); await vigia();
    await aperta('KeyE'); await passa(0.3); await foto('rio-larga1', { lado: 1.4 }); await passa(1.2); await foto('rio-larga2', { lado: 1.4 }); const e = await est(); ok(e.estado === null && e.pNada, 'desceu nadando ' + JSON.stringify(e)); console.log('  ', JSON.stringify(await viu()));
  },
  async desce() { const l = await plano(); await poe(...l, 2, true); await seg('KeyW'); await passa(1); await vigia(); await solta('KeyW'); await aperta('KeyE'); for (let i = 0; i < 6; i++) { await passa(0.2); await foto('desce-' + i, { lado: 0.8, dist: 170 }); } await passa(0.8); await foto('desce-fim', { lado: 0.8, dist: 170 }); const e = await est(); ok(e.estado === null, JSON.stringify(e)); console.log('  ', JSON.stringify(await viu())); await seg('KeyW'); await passa(1); await solta('KeyW'); await foto('desce-anda', { lado: 0.8 }); },
  async mulher() { await G(() => { __game.params.corpo = 'f'; return __game.playerMesh.carrega('f'); }); await passa(1); ok(await G(() => __game.playerMesh.corpo === 'f' || __game.params.corpo === 'f'), 'trocou de corpo'); }, // as cenas seguintes são com ela
  async rumos() { // galope por seis rumos: na mata os troncos seguram um ou outro, mas ela tem de chegar ao galope cheio
    const l = await plano(), V = []; for (let k = 0; k < 6; k++) { await poe(...l, k * 1.047, true); await seg('KeyW'); await seg('ShiftLeft'); let m = 0; for (let i = 0; i < 5; i++) { await passa(0.4); m = Math.max(m, await G(() => Math.hypot(__game.capy.vx, __game.capy.vy))); } await solta('KeyW'); await solta('ShiftLeft'); V.push(Math.round(m)); } ok(V.filter((v) => v > 270).length >= 3, 'galope em seis rumos: ' + V.join(' '));
  },
  async mordida() { const l = await plano(); await poe(...l, 0, true); await vigia(); const a = await est(); await G(() => { const g = __game, f = g.dinos.update.bind(g.dinos); g.dinos.update = (dt, P, ev) => { ev.push({ type: 'mordida', dino: { sp: { bite: 18, nome: 'Onça' }, x: P.x + 40, y: P.y, home: [0, 0], setState() {} } }); g.dinos.update = f; }; }); await passa(0.5); const e = await est(); ok(e.hp < a.hp && e.estado === 'montado', `mordida tira vida e não derruba: ${a.hp} → ${e.hp}, ${e.estado}`); console.log('  ', JSON.stringify(await viu())); await G(() => { __game.player.hp = 100; }); },
  async ponte() {
    const q = await G(() => { const g = __game, B = g.world.bridges, F = g.campfire, r = new Map(); for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const b = B.forChunk(i, j); if (b) r.set(b.id, { x: b.x, y: b.y, dx: b.dx, dy: b.dy, l: b.length }); } return [...r.values()].sort((a, b) => Math.hypot(a.x - F.x, a.y - F.y) - Math.hypot(b.x - F.x, b.y - F.y))[0]; }); if (!q) return ok(false, 'sem ponte');
    const a = Math.atan2(q.dy, q.dx); await poe(q.x - q.dx * (q.l / 2 + 70), q.y - q.dy * (q.l / 2 + 70), a, true); await seg('KeyW'); const t = Math.ceil((q.l + 160) / 120); let caiu = 0; for (let i = 0; i < t * 2; i++) { await passa(0.5); const e = await est(); if (e.nada) caiu++; if (i === t) await foto('ponte', { lado: 1.4 }); } await solta('KeyW'); const e = await est(), u = (e.c[0] - q.x) * q.dx + (e.c[1] - q.y) * q.dy; ok(!caiu && u > q.l / 2 - 20, `atravessou a ponte: ${u.toFixed(0)} de ${(q.l / 2).toFixed(0)}, na água ${caiu}`);
  },
  async desmaia() { const l = await plano(); await poe(...l, 0, true); await G(() => { __game.player.hp = 1; __game.vida.v.sede = 0; }); await passa(6); const e = await est(); ok(e.estado === null && e.hp > 50, 'desmaio solta: ' + JSON.stringify(e)); await G(() => { __game.vida.v.sede = 100; }); await foto('desmaia', { lado: 1 }); },
  async salva() { const l = await plano(); await poe(...l, 1, true); await seg('KeyW'); await passa(0.6); await solta('KeyW'); await passa(1.4); const a = await est(); await G(() => __game.salvo.grava(true)); await G(() => { window.__mao = false; }); await abre(); const e = await est(); ok(e.estado === 'montado' && Math.hypot(e.c[0] - a.c[0], e.c[1] - a.c[1]) < 8, `volta no lombo: ${JSON.stringify(a.c)} → ${JSON.stringify(e)}`); await foto('salva', { lado: 1 }); },
};
try {
  if (dono) await abre(); const n0 = await G(() => __game.renderer.info.programs.length);
  for (const n of pedidas.length ? pedidas : Object.keys(cenas).filter((n) => n !== 'fica')) { console.log('—', n); try { await cenas[n](); } catch (e) { erros++; console.log('FALHOU', n, e.message.slice(0, 300)); } if (n === 'salva') continue; }
  const n1 = await G(() => __game.renderer.info.programs.length); ok(n1 <= n0 || pedidas.includes('salva') || !pedidas.length, `programas ${n0} → ${n1}`); console.log(erros ? erros + ' problema(s)' : 'tudo certo'); if (!dono) process.exit(erros ? 1 : 0);
} finally { if (dono) await b.close(); srv.close(); await rm(pasta, { recursive: true, force: true }); }
