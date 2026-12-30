// Fogo no mato no jogo de verdade, com o relógio na mão (sem placa de vídeo também anda quadro a quadro).
// Uso: PLAYWRIGHT=<pasta com playwright> node tools/estudio/incendio-jogo.mjs <pasta de saída> [cenas]
// Com PORTA=9333 e a cena 'fica' o navegador fica aberto e as chamadas seguintes entram nele (abrir leva minutos sem placa).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [saida = '.', ...pedidas] = process.argv.slice(2), PORTA = process.env.PORTA;
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || raiz, 'x.js'))(process.env.PLAYWRIGHT ? 'playwright' : 'playwright-core');
const dono = !PORTA || pedidas[0] === 'fica', [LARG, ALT] = (process.env.TELA || '960x540').split('x').map(Number);
let erros = 0, srv, pasta; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok    ' : 'FALHOU', t); };
if (dono) {
  pasta = await mkdtemp(path.join(os.tmpdir(), 'incendio-')); const site = path.join(pasta, 'site'), MIME = { '.html': 'text/html', '.js': 'text/javascript' };
  execFileSync('node', ['tools/build-page.mjs', '--pasta', site], { cwd: raiz });
  srv = createServer(async (q, s) => { const u = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0]; try { let c = await readFile(path.join(site, path.normalize(u))); if (u === '/main.js') c = String(c).replaceAll('45e3', '6e5'); s.setHeader('content-type', MIME[path.extname(u)] || 'application/octet-stream'); s.setHeader('cache-control', 'no-store'); s.end(c); } catch { s.statusCode = 404; s.end(); } }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
}
const b = dono ? await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(PORTA ? ['--remote-debugging-port=' + PORTA] : [])] }) : await chromium.connectOverCDP('http://127.0.0.1:' + PORTA, { timeout: 3e5 });
const ctx = dono ? await b.newContext({ viewport: { width: LARG, height: ALT } }) : b.contexts().find((c) => c.pages().some((q) => q.url().includes('127.0.0.1'))), p = dono ? await ctx.newPage() : ctx.pages().find((q) => q.url().includes('127.0.0.1'));
p.on('pageerror', (e) => { erros++; console.log('erro:', e.stack.slice(0, 500)); }); p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text().slice(0, 900)));
// o relógio: depois de aberto, um quadro só anda quando a prova manda, e só desenha quando ela quer foto
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let fila = null; window.requestAnimationFrame = (f) => { if (window.__mao && String(f).includes('render.calls')) { fila = f; return 0; } return raf(f); };
  window.__passa = (n, desenha) => { const g = __game; window.__rel ??= performance.now(); for (let i = 0; i < n; i++) { const pinta = desenha && i >= n - 3; if (!g.__r) g.__r = g.pos.render.bind(g.pos); const R = g.renderer; R.__d ??= R.render; R.render = pinta ? R.__d : () => {}; /* o céu e os reflexos desenhados à toa enchem a fila da placa simulada */ g.pos.render = (...a) => { window.__arg = a; if (pinta) g.__r(...a); }; __rel += 1000 / 60; const f = fila; fila = null; f(__rel); R.render = R.__d; window.__olho?.(); } }; });
if (!dono) await p.setViewportSize({ width: LARG, height: ALT });
const G = (f, a) => p.evaluate(f, a), passa = (s) => G((n) => __passa(n), Math.round(s * 60));
const abre = async () => {
  const t = Date.now(); await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'commit', timeout: 180000 });
  await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && __game.capyMesh.body && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 900000 });
  await G(() => { const g = __game; window.__mao = true; g.dinos.enabled = false; for (const d of g.dinos.todos || []) d.body?.dispose(); g.dinos.todos = []; g.dinos.list = []; const s = document.getElementById('start'); if (s) s.hidden = true; g.qualidade.auto = false; g.tempoSettings.automatico = false; g.tempoSettings.relogio = false; g.tempo.pula('sol', 9.5); });
  await p.waitForTimeout(600); await passa(0.3); await G(() => { __game.incendio.progs = __game.renderer.info.programs.length; }); console.log('  abriu em', Math.round((Date.now() - t) / 1000), 's ·', await G(() => __game.renderer.info.programs.length), 'programas');
};
/** Foto com a câmera posta à mão: em volta de (x, y); painel: a vista de quem joga. */
const foto = async (nome, c = {}) => {
  const u = await G((c) => {
    const g = __game, A = () => [...__arg]; g.view.semRecorte = !c.painel;
    if (c.painel) __passa(3, true); else { __passa(1); const C = g.camera, d = c.dist ?? 300, a = c.lado ?? 0, z = g.world.groundZ(c.x, c.y) + (c.mira ?? 40), q = [c.x - Math.cos(a) * d, z + (c.alto ?? 0.25) * d, c.y - Math.sin(a) * d], F = C.fov; q[1] = Math.max(q[1], g.world.groundZ(q[0], q[2]) + 14); C.position.set(...q); C.lookAt(c.x, z, c.y); C.fov = c.fov ?? 45; C.updateProjectionMatrix(); C.updateMatrixWorld(); for (let k = 0; k < 3; k++) g.__r(...A()); C.fov = F; C.updateProjectionMatrix(); }
    const a = g.renderer.domElement, o = document.createElement('canvas'); o.width = innerWidth; o.height = innerHeight; const x = o.getContext('2d'); for (const q of c.painel ? [a, ...[...document.querySelectorAll('canvas')].filter((q) => q !== a && q.width >= innerWidth)] : [a]) x.drawImage(q, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', 0.92);
  }, c);
  await writeFile(`${saida}/${nome}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
};
/** Leva o jogador e espera a mata dali nascer. */
const vai = async (x, y, olha = 0) => { await G(([x, y, olha]) => { const g = __game, P = g.player; Object.assign(P, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, vz: 0, swimming: false, grounded: true, salta: null, attack: null, angle: olha, hp: P.maxHp }); g.gameCam.yaw = olha; }, [x, y, olha]); for (let i = 0; i < 60; i++) { await passa(0.25); if (i > 4 && await G(() => !__game.world.streamer.stats.queue && !__game.grass.tapete.fila && !__game.grass.folhas.tapete.fila)) break; } };
const limpa = (seca = 0.8, estado = 'sol', hora = 9.5) => G(([s, e, h]) => { const g = __game, I = g.incendio; I.volta({ seca: s }); g.tempo.pula(e, h); I.horaAntes = null; g.vida.v.fome = g.vida.v.sede = 95; }, [seca, estado, hora]);
/** Clareira de capim mais perto do acampamento, com folga em volta. */
const clareira = () => G(() => { const g = __game, W = g.world, F = g.campfire, S = g.incendio.sim; let m = null; for (let r = 700; r < 9000; r += 90) for (let k = 0; k < 40; k++) { const a = k * 0.157, x = F.x + Math.cos(a) * r, y = F.y + Math.sin(a) * r; let n = 0; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (S.solo(x + i * 48, y + j * 48).capim > 0.9) n++; n -= r / 400; if (!m || n > m[2]) m = [x, y, n]; } return m; });
const cenas = {
  async fica() { console.log('aberto'); await new Promise((r) => setTimeout(r, 2e7)); },
  // a tocha na mão de quem joga: apagada não faz nada, acende na fogueira, põe fogo no capim seco, não no molhado, e a água apaga
  async tocha() {
    const msg = () => G(() => (window.__avisos || []).splice(0)), clica = async () => { await G(() => { const g = __game; g.tocha.golpe(g.player.angle); }); await passa(1.3); };
    await G(() => { const v = __game.vida; if (!window.__avisos) { window.__avisos = []; const a = v.avisa.bind(v); v.avisa = (t, ...x) => { __avisos.push(t); return a(t, ...x); }; } });
    await limpa(0.85); await G(() => { const g = __game; g.mochila.poe('tocha', 2); g.inv.sel = g.player.weapon = 'tocha'; g.tocha.acesa = false; g.tocha.resta = 240; g.player.attack = null; });
    const [x, y] = await clareira(); await vai(x, y, 0); await msg(); await clica(); ok((await msg()).some((t) => t.includes('apagada')) && !await G(() => __game.incendio.aceso), 'tocha apagada não põe fogo e avisa');
    const F = await G(() => { const f = __game.obras.fogos[0]; return [f.x, f.y]; }); await vai(F[0] - 88, F[1], 0); await passa(0.3); ok(await G(() => __game.tocha.acao()?.texto?.includes('acender')), 'perto da fogueira aparece "acender a tocha"');
    await G(() => __game.tocha.acao().faz()); await passa(0.6); const baixo = await G(() => __game.tocha.onde.y - __game.player.z); ok(baixo < 30, `a ponta da tocha desce até ${(baixo / 48).toFixed(2)} m do chão`); await passa(1); ok(await G(() => __game.tocha.acesa && !!__game.incendio.tocha), 'acendeu na fogueira');
    await clica(); await passa(1); ok(!await G(() => __game.incendio.aceso), 'no terreiro da fogueira o mato não pega');
    await vai(x, y, 0); await clica(); ok(await G(() => __game.incendio.sim.acesas.size > 0), 'no capim seco pegou');
    await limpa(0.1, 'sol'); await msg(); await clica(); ok(!await G(() => __game.incendio.aceso) && (await msg()).some((t) => /verde|molhado/.test(t)), 'no capim verde não pega e avisa');
    await G(() => { const g = __game; g.inv.sel = g.player.weapon = 'facao'; }); await passa(3); const guardada = await G(() => __game.tocha.acesa); await G(() => { const g = __game; g.inv.sel = g.player.weapon = 'tocha'; }); await passa(1.5); ok(guardada && await G(() => __game.tocha.acesa && !!__game.incendio.tocha), 'trocar de arma por 3 s não apaga a tocha');
    ok(await G(() => { const g = __game, T = g.incendio.tocha, w = g.world; return w.fogoAfasta(T.x + 120, T.y, { x: T.x + 300, y: T.y }) && !w.fogoAfasta(T.x + 120, T.y, { x: T.x + 60, y: T.y }); }), 'a tocha segura quem teme fogo e deixa sair quem já está perto');
    await G(() => { __game.tempo.pula('chuva', 10); }); for (let i = 0; i < 40 && await G(() => __game.tocha.acesa); i++) await passa(1); ok(!await G(() => __game.tocha.acesa) && (await msg()).some((t) => t.includes('chuva')), 'a chuva apagou a tocha');
  },
  // quem está perto do fogo foge dele, sem culpar quem joga, e a onça larga a caça
  async bichos() {
    await limpa(0.85); const [x, y] = await clareira(); await vai(x - 900, y, 0);
    const r = await G(([x, y]) => {
      const g = __game, D = g.dinos, I = g.incendio; D.enabled = true; D.todos.length = 0; const nas = (k, a, r) => { for (let i = 0; i < 24; i++) { const A = a + i * 0.26, X = x + Math.cos(A) * r, Y = y + Math.sin(A) * r; if (g.world.isFree(X, Y, 40)) { const d = D.spawn(k, X, Y); d.z = g.world.groundZ(X, Y); return d; } } return null; };
      const L = [nas('onca', 0.4, 300), nas('paca', 2.2, 240), nas('cutia', 4, 260)].filter(Boolean); g.capy.x = x; g.capy.y = y + 250; g.capy.z = g.world.groundZ(x, y + 250); g.capy.trust = 2; window.__L = L; L[0].angry = 10;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) I.acende(x + (i - 4) * 32, y + (j - 4) * 32); const f = I.foco(x, y); return L.map((d) => [d.kind, Math.hypot(d.x - x, d.y - y)]).concat([['capivara', 250]]);
    }, [x, y]);
    await passa(6);
    const d = await G(([x, y]) => __L.map((d) => [d.kind, Math.hypot(d.x - x, d.y - y), d.angry || 0, d.dead ? 'morto' : d.state]).concat([['capivara', Math.hypot(__game.capy.x - x, __game.capy.y - y), 0, __game.capy.state, __game.capy.trust]]), [x, y]);
    r.forEach((a, i) => ok(d[i][1] > a[1] + 60 && !d[i][2] && d[i][3] !== 'morto', `${a[0]}: de ${(a[1] / 48).toFixed(1)} para ${(d[i][1] / 48).toFixed(1)} m do fogo em 6 s, ${d[i][3]}`)); ok(d.at(-1)[4] === 2, 'a capivara não perde a confiança');
    await G(() => { const g = __game; g.dinos.enabled = false; for (const d of g.dinos.todos) d.body?.dispose(); g.dinos.todos = []; g.dinos.list = []; });
  },
  // uma construção no meio do capim: o fogo passa em volta, avisa, e ela fica inteira; depois salva e volta
  async base() {
    await limpa(0.95); const [x, y] = await clareira();
    const n = await G(([x, y]) => { const g = __game, O = g.obras, z = g.world.groundZ(x, y); g.mochila.poe('madeira', 60); g.mochila.poe('corda', 9); O.escolhe('fundacao'); const A = O.alvo; A.casa = null; A.pode = true; A.ang = 0; A.m.makeScale(48, 48, 48).setPosition(x, z + 40, y); O.coloca(); O.escolhe(null); return O.casas.length; }, [x, y]); ok(n > 0, 'fundação no meio do capim');
    await vai(x - 620, y - 300, 0.4); await G(([x, y]) => { for (let i = -4; i <= 4; i++) __game.incendio.acende(x - 300, y + i * 32); __game.incendio.avisouBase = false; }, [x, y]);
    let perto = 1e9, max = 0; for (let i = 0; i < 45; i++) { await passa(2); const [d, m] = await G(([x, y]) => { const g = __game, O = g.obras; let d = 1e9; for (const c of g.incendio.sim.acesas.values()) if (O.ocupa(c.x, c.y, 0)) d = 0; else d = Math.min(d, Math.hypot(c.x - x, c.y - y)); return [d, g.incendio.sim.acesas.size]; }, [x, y]); perto = Math.min(perto, d); max = Math.max(max, m); if (!m) break; }
    const e = await G(() => { const g = __game, S = g.incendio.sim; return { pecas: g.obras.casas.at(-1).casa.pecas.length, queimadas: S.queimadas.size, aviso: g.incendio.avisouBase, vida: g.player.hp }; });
    ok(e.pecas === 1 && perto > 0, `fogo de até ${max} células passou a ${(perto / 48).toFixed(1)} m do meio da fundação, que segue inteira (${e.queimadas} células queimadas)`);
    const v = await G(() => { const g = __game, d = JSON.parse(JSON.stringify(g.incendio.guarda())), S = g.incendio.sim, n = new Set([...S.queimadas.keys(), ...S.acesas.keys()]).size, tam = JSON.stringify(d).length; g.incendio.volta(d); return [n, g.incendio.sim.queimadas.size, g.incendio.sim.acesas.size, tam]; }); const t = await G(() => { const g = __game, I = g.incendio, d = I.guarda(), a = d.relogio; I.volta(d); g.tempo.pula('sol', 21); return a; }); await passa(0.5); ok(await G((a) => Math.abs(__game.incendio.sim.relogio - a) < 0.3, t), 'abrir um jogo salvo noutra hora não envelhece o queimado'); ok(await G(([x, y]) => { for (let a = 0; a < 6.3; a += 0.1) if (__game.world.queimado(x + Math.cos(a) * 200, y + Math.sin(a) * 200)) return true; }, [x, y]), 'o queimado recusa colheita');
    await passa(0.3); await G(() => __game.incendio.volta({ seca: 0.5 })); await passa(0.3); ok(!await G(() => __game.incendio.chamas.visible), 'jogo novo carregado não herda chama na tela'); ok(Math.abs(v[0] - v[1]) <= 2 && !v[2], `salvar e voltar: ${v[0]} → ${v[1]} células queimadas, nada aceso (${v[3]} letras)`);
  },
  // o fogo queima quem entra nele e a chuva o apaga
  async chuva() {
    await limpa(0.9); const c = await clareira(), x = c[0] - 240, y = c[1] - 60; // ao lado da fundação que a cena da base deixa await vai(x, y, 0); await G(([x, y]) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) __game.incendio.acende(x + i * 32, y + j * 32); }, [x, y]);
    await passa(4); const h = await G(() => [__game.player.hp, __game.player.maxHp]); ok(h[0] < h[1] && h[0] > h[1] * 0.4, `parado no fogo por 4 s: vida ${h[0]} de ${h[1]}`);
    await vai(x - 500, y, 0); const a = await G(() => __game.incendio.sim.acesas.size); await G(() => __game.tempo.pula('chuva', 10)); let s = 0; for (; s < 60 && await G(() => __game.incendio.aceso); s++) await passa(1); ok(a > 5 && s < 30, `a chuva apagou ${a} células em ${s} s`);
    ok(await G(() => __game.renderer.info.programs.length === __game.incendio.progs), 'nenhum material novo depois da abertura');
  },
};
if (process.env.EXTRA) Object.assign(cenas, (await import(process.env.EXTRA)).default({ G, passa, foto, vai, limpa, clareira, ok, p }));
if (dono) await abre();
for (const c of pedidas.length ? pedidas : Object.keys(cenas).filter((k) => k !== 'fica')) { console.log('—', c); await cenas[c](); }
if (dono) { await b.close(); srv.close(); await rm(pasta, { recursive: true, force: true }); }
process.exit(erros ? 1 : 0);
