// Confere os avisos no lugar das coisas sem abrir o 3D nem usar a placa: a tela é uma foto do jogo.
// Uso: PLAYWRIGHT=<pasta com playwright-core> node tools/estudio/avisos.mjs <foto 16:9 do jogo> <saída.png>
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const [foto, saida] = process.argv.slice(2);
const { chromium } = createRequire(process.env.PLAYWRIGHT + '/x.js')('playwright-core');
const js = (await build({ stdin: { contents: "import { Avisos } from './avisos.js'; window.Avisos = Avisos;", resolveDir: new URL('../../src', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') }, bundle: true, format: 'iife', write: false })).outputFiles[0].text;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu'] });
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.25 });
  await p.setContent(`<body style="margin:0;background:url(data:image/jpeg;base64,${readFileSync(foto).toString('base64')}) 0/cover"><canvas id=c width=1600 height=900 style="width:1280px;height:720px;display:block">`);
  await p.addScriptTag({ content: js });
  const r = await p.evaluate(() => {
    const x = document.getElementById('c').getContext('2d'), A = new Avisos(), onde = [], R = {}; x.setTransform(1.25, 0, 0, 1.25, 0, 0);
    const orig = x.drawImage.bind(x); x.drawImage = (f, a, b, w, h) => { onde.push([a, b, w, h, x.globalAlpha]); orig(f, a, b, w, h); };
    const corpo = [600, 680, 340, 600], tela = (a, b, c) => [a, b, c >= 0]; // aqui o "mundo" já é a tela
    const quadros = (L, n) => { for (let i = 0; i < n; i++) { onde.length = 0; x.clearRect(0, 0, 1280, 720); A.limpa(); for (const a of L) A.poe(...a); A.desenha(x, 1280, 720, 1 / 60, 1.25, tela, corpo); } return onde.map((o) => [...o]); };
    const fora = (o) => o[0] >= corpo[1] - 1 || o[0] + o[2] <= corpo[0] + 1;
    R.surge = quadros([['E — colher ubim (palha)', { x: 900, y: 420, z: 0 }]], 1)[0][4];
    const um = quadros([['E — colher ubim (palha)', { x: 900, y: 420, z: 0 }]], 20)[0]; R.lugar = [um[0] + um[2] / 2, um[1] + um[3] / 2, um[4]];
    R.some = quadros([], 20).length;
    R.corpo = quadros([['E — pegar pedras', { x: 650, y: 450, z: 0 }]], 30).every(fora);
    const canto = quadros([['E — abrir o baú', { x: 5000, y: -900, z: 0 }]], 30).pop(); R.canto = canto[0] >= 0 && canto[0] + canto[2] <= 1280 && canto[1] >= 100;
    quadros([], 20); const d = quadros([['E — pegar galho', { x: 300, y: 300, z: 0 }], ['Espaço — subir', { x: 310, y: 305, z: 0 }]], 30); R.dois = Math.abs(d[0][1] - d[1][1]) >= 29;
    quadros([], 20); const t = performance.now(); quadros([['E — colher ubim (palha)', { x: 960, y: 430, z: 0 }], ['Espaço — subir', { x: 640, y: 420, z: 0 }], ['Clique — cortar', { x: 240, y: 300, z: 0 }], ['Onça — carnívoro, fique longe.']], 200); R.ms = (performance.now() - t) / 200;
    return R;
  });
  ok(r.surge < 0.3, 'surge aos poucos'); ok(Math.abs(r.lugar[0] - 900) < 1 && Math.abs(r.lugar[1] - 420) < 1 && r.lugar[2] === 1, 'fica no lugar da planta'); ok(r.some === 0, 'some quando se afasta');
  ok(r.corpo, 'não cobre o personagem'); ok(r.canto, 'fora da vista, encosta na borda'); ok(r.dois, 'dois avisos juntos não se cobrem'); ok(r.ms < 1, `custa ${r.ms.toFixed(3)} ms por quadro`);
  await p.screenshot({ path: saida });
} finally { await b.close(); }
console.log(erros ? erros + ' problema(s)' : 'tudo certo');
