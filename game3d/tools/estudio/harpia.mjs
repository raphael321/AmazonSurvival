// Folha de poses da harpia, fora do jogo: node tools/estudio/harpia.mjs <saida.png>   (PLAYWRIGHT = pasta com playwright-core)
// Primeira fila: troca de malha (pousada, voo na mesma pose, as duas juntas). Depois: decolagem e pouso.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';
const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), { chromium } = createRequire(path.join(process.env.PLAYWRIGHT || aqui, 'x.js'))('playwright-core');
const cena = `
import * as THREE from 'three'; import { loadGlb } from './assets.js'; import { CorpoHarpia, DOBRA } from './harpia.js';
const L = 480, H = 420, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.3; r.shadowMap.enabled = true;
const S = new THREE.Scene(); S.background = new THREE.Color('#9db3b8'); S.add(new THREE.HemisphereLight('#c9dcec', '#7d7a66', 2.4)); const sol = new THREE.DirectionalLight('#ffedd0', 4); sol.position.set(-150, 260, 180); S.add(sol);
const galho = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 160, 12), new THREE.MeshStandardMaterial({ color: '#5b4a38' })); galho.rotation.z = Math.PI / 2; S.add(galho);
window.folha = async (quadros, cols) => {
  const C = new CorpoHarpia(await loadGlb('', 'assets/bicho-harpia-voo.glb'), await loadGlb('', 'assets/bicho-harpia-pousada.glb')); S.add(C.grupo);
  const lin = Math.ceil(quadros.length / cols); r.setSize(L * cols, H * lin); r.setScissorTest(true); const cam = new THREE.PerspectiveCamera(30, L / H, 5, 2000);
  quadros.forEach((q, i) => {
    C.grupo.rotation.set(-(q.arfa || 0), 0, 0); C.grupo.position.set(0, 0.35 * 48 + 4 + (q.y || 0) * 48, -0.03 * 48 + (q.z || 0) * 48);
    if (q.DOBRA) q.DOBRA.forEach((v, k) => { DOBRA[k] = v; });
    q.malha === 'pousada' ? C.poePousada(q) : C.poeVoo(q); if (q.malha === 'ambas') C.pousada.raiz.visible = true;
    galho.visible = !q.semGalho; const a = q.az ?? 0.9, d = q.d ?? 170, y = q.alto ?? 0.25; cam.position.set(Math.sin(a) * d, 20 + y * d, Math.cos(a) * d); cam.lookAt(0, 20 + (q.y || 0) * 48, (q.z || 0) * 48);
    const x = (i % cols) * L, yy = (lin - 1 - (i / cols | 0)) * H; r.setViewport(x, yy, L, H); r.setScissor(x, yy, L, H); r.render(S, cam);
  });
  return r.domElement.toDataURL('image/png');
};`;
const js = (await build({ stdin: { contents: cena, resolveDir: path.join(aqui, 'src') }, bundle: true, format: 'esm', write: false })).outputFiles[0].text;
const srv = createServer(async (q, s) => { try { if (q.url === '/') { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><link rel=icon href="data:,"><body style="margin:0"><script type=module src=/e.js></script>'); } else if (q.url === '/e.js') { s.setHeader('content-type', 'text/javascript'); s.end(js); } else s.end(await readFile(path.join(aqui, 'www', path.normalize(q.url)))); } catch { s.statusCode = 404; s.end(); } }).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const Q = [];
if (process.env.DOBRAS) for (const D of JSON.parse(process.env.DOBRAS)) for (const az of [0.9, 1.57, 2.4, 3.14]) Q.push({ DOBRA: D, dobra: 1, pousa: 1, az, alto: 0.35 });
else {
for (const az of [0.9, 2.4]) for (const m of [{ malha: 'pousada' }, { dobra: 1, pousa: 1 }, { malha: 'ambas', dobra: 1, pousa: 1 }, { dobra: 0.5, pousa: 1 }]) Q.push({ ...m, az });
for (const u of [0, 0.12, 0.25, 0.45, 0.7, 1.0, 1.4, 2]) Q.push({ pousa: 0.62 * (1 - Math.min(1, u / 1.05)), dobra: 1 - Math.min(1, u / 0.24), bate: 1, fase: 0.93 + u * 2.2, leque: 1, arfa: 0.5 * (1 - u / 2), y: u * 0.5, z: u * 0.8, d: 260, semGalho: u > 0 });
for (const f of [1.6, 1.1, 0.8, 0.5, 0.25, 0]) { const b = Math.min(1, Math.max(0, 1 - (f - 0.25) / 1.5)); Q.push({ pousa: b, leque: b, bate: f < 1.4 ? 0.85 : 0, fase: 0.3 - f * 2.4, arfa: 0.6 * Math.sin(Math.PI * b * 0.62) * (1 - 0.75 * Math.max(0, 1 - f / 0.35)), d: 260, semGalho: f > 0 }); }
Q.push({ malha: 'pousada', vira: 1.1 }, { malha: 'pousada', vira: -0.6, tomba: 0.35, agacha: 1 });
}
const nav = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await nav.newPage(); p.on('console', (m) => m.type() === 'error' && console.log(m.text())); p.on('pageerror', (e) => console.log('erro', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.folha, null, { timeout: 20000 });
  await writeFile(process.argv[2], Buffer.from((await p.evaluate(([q, c]) => folha(q, c), [Q, 4])).split(',')[1], 'base64')); console.log('ok', Q.length);
} finally { await nav.close(); srv.close(); }
