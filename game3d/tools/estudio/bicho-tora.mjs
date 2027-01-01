// Bichos passeando e correndo na mata: não atravessam tora caída, não dão pulo ao esbarrar e não ficam andando no lugar.
// Uso: node tools/estudio/bicho-tora.mjs [onca cutia amazon paca]
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, MEIO_TRONCO } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { MEIO_TRONCO } from './flora.js'; import './cavelife.js';");
let semente = 9; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const W = new World3D(new THREE.Scene(), {}), DT = 1 / 60; let ruim = 0;
const enche = (x, y) => { for (let i = 0; i < 400; i++) { W.streamer.update(x, y); if (!W.streamer.stats.queue) break; } for (const p of W.streamer.propsNear(x, y, 1500)) if (MEIO_TRONCO[p.sp]) p.phys = {}; }; // no jogo quem põe o corpo é a física
const quem = process.argv.slice(2); if (!quem.length) quem.push('onca', 'cutia', 'paca', 'amazon');
// toras num raio, com um bicho de cada lado mandado atravessar
const toras = []; for (let k = 0; toras.length < 6 && k < 60; k++) { const x = 3000 + (k % 8) * 1300, y = -6000 + (k >> 3) * 1300; W.streamer.clear(); enche(x, y); const p = W.streamer.propsNear(x, y, 900).find((q) => q.phys && MEIO_TRONCO[q.sp]); if (p) toras.push(p); }
console.log(toras.length, 'toras');
for (const kind of quem) {
  let dentro = 0, quadros = 0, parado = 0, pulo = 0, passou = 0, n = 0;
  for (const p of toras) for (const lado of [1, -1]) {
    W.streamer.clear(); enche(p.x, p.y); const D = new Dinos(new THREE.Scene(), W); D.spotFor = () => null; if (!D.list) D.list = [];
    const c = Math.cos(p.rot), s = -Math.sin(p.rot), x = p.x - s * 330 * lado, y = p.y + c * 330 * lado, fx = p.x + s * 330 * lado, fy = p.y - c * 330 * lado;
    const d = D.spawn(kind, x, y); if (!d.okGround(W, x, y) || !d.okGround(W, fx, fy)) continue; n++; let foi = false;
    const P = { x: p.x + 2300, y: p.y, z: W.field.H(p.x + 2300, p.y), hp: 100, dead: false };
    for (let i = 0; i < 12 * 60 && !foi; i++) {
      d.home = d.target = [fx, fy]; if (d.state !== 'walk') d.setState('walk', 20); d.medo = 0; const ax = d.x, ay = d.y;
      D.update(DT, P, []); const e = Math.hypot(d.x - ax, d.y - ay); pulo = Math.max(pulo, e); quadros++; if (d.speed > 30 && e < 0.1) parado++;
      const u = (d.x - p.x) * c + (d.y - p.y) * s, v = Math.abs((d.x - p.x) * -s + (d.y - p.y) * c); if (Math.abs(u) < MEIO_TRONCO[p.sp] * p.s && v < 8 * p.s) dentro++;
      if (Math.hypot(d.x - fx, d.y - fy) < 90) foi = true;
    }
    if (foi) passou++;
  }
  const ok = (kind === 'amazon' || dentro < quadros * 0.002) && pulo < 14 && parado < quadros * 0.03; if (!ok) ruim++;
  console.log(ok ? 'ok  ' : 'NÃO ', kind.padEnd(7), `${n} travessias: ${passou} chegaram do outro lado; ${(dentro / 60).toFixed(1)} s dentro da tora, ${(parado / 60).toFixed(1)} s andando no lugar, maior passo num quadro ${(pulo / 48 * 100).toFixed(0)} cm`);
}
process.exit(ruim ? 1 : 0);
