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
const b = dono ? await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(PORTA ? ['--remote-debugging-port=' + PORTA] : [])] }) : await chromium.connectOverCDP('http://127.0.0.1:' + PORTA);
const ctx = dono ? await b.newContext({ viewport: { width: LARG, height: ALT } }) : b.contexts().find((c) => c.pages().some((q) => q.url().includes('127.0.0.1'))), p = dono ? await ctx.newPage() : ctx.pages().find((q) => q.url().includes('127.0.0.1'));
p.on('pageerror', (e) => { erros++; console.log('erro:', e.stack.slice(0, 500)); }); p.on('console', (m) => m.type() === 'error' && console.log('página:', m.text().slice(0, 900)));
// o relógio: depois de aberto, um quadro só anda quando a prova manda, e só desenha quando ela quer foto
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let fila = null; window.requestAnimationFrame = (f) => { if (window.__mao && String(f).includes('render.calls')) { fila = f; return 0; } return raf(f); };
  window.__passa = (n, desenha) => { const g = __game; window.__rel ??= performance.now(); for (let i = 0; i < n; i++) { const pinta = desenha && i >= n - 3; if (!g.__r) g.__r = g.pos.render.bind(g.pos); g.pos.render = (...a) => { window.__arg = a; if (pinta) g.__r(...a); }; __rel += 1000 / 60; const f = fila; fila = null; f(__rel); window.__olho?.(); } }; });
if (!dono) await p.setViewportSize({ width: LARG, height: ALT });
const G = (f, a) => p.evaluate(f, a), passa = (s) => G((n) => __passa(n), Math.round(s * 60));
const abre = async () => {
  const t = Date.now(); await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'commit', timeout: 180000 });
  await p.waitForFunction(() => window.__game?.salvo.pronto && !__game.chegando && __game.capyMesh.body && !document.body.innerText.includes('Preparando a mata'), null, { timeout: 900000 });
  await G(() => { const g = __game; window.__mao = true; g.dinos.enabled = false; for (const d of g.dinos.todos || []) d.body?.dispose(); g.dinos.todos = []; g.dinos.list = []; const s = document.getElementById('start'); if (s) s.hidden = true; g.qualidade.auto = false; g.tempoSettings.automatico = false; g.tempoSettings.relogio = false; g.tempo.pula('sol', 9.5); });
  await p.waitForTimeout(600); await passa(0.3); console.log('  abriu em', Math.round((Date.now() - t) / 1000), 's ·', await G(() => __game.renderer.info.programs.length), 'programas');
};
/** Foto com a câmera posta à mão: em volta de (x, y); painel: a vista de quem joga. */
const foto = async (nome, c = {}) => {
  const u = await G((c) => {
    const g = __game, A = () => [...__arg]; g.view.semRecorte = !c.painel;
    if (c.painel) __passa(3, true); else { __passa(1); const C = g.camera, d = c.dist ?? 300, a = c.lado ?? 0, z = g.world.groundZ(c.x, c.y) + (c.mira ?? 40), q = [c.x - Math.cos(a) * d, z + (c.alto ?? 0.25) * d, c.y - Math.sin(a) * d], F = C.fov; q[1] = Math.max(q[1], g.world.groundZ(q[0], q[2]) + 14); C.position.set(...q); C.lookAt(c.x, z, c.y); C.fov = c.fov ?? 45; C.updateProjectionMatrix(); C.updateMatrixWorld(); for (let k = 0; k < 4; k++) g.__r(...A()); C.fov = F; C.updateProjectionMatrix(); }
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
};
if (process.env.EXTRA) Object.assign(cenas, (await import(process.env.EXTRA)).default({ G, passa, foto, vai, limpa, clareira, ok, p }));
if (dono) await abre();
for (const c of pedidas.length ? pedidas : Object.keys(cenas).filter((k) => k !== 'fica')) { console.log('—', c); await cenas[c](); }
if (dono) { await b.close(); srv.close(); await rm(pasta, { recursive: true, force: true }); }
process.exit(erros ? 1 : 0);
