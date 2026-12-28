// Os bichos travam ou flutuam no barranco do rio? Roda no Node, sem malha: só o pensamento, o passo e a altura.
// RAIZ=outra versão do game3d para comparar. uso: node tools/estudio/barranco-bichos.mjs
import { abre } from './cru.mjs';
const { THREE, World3D, Dino } = await abre("export { World3D } from './world3d.js'; export { Dino } from './dinos.js';");
let semente = 7; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const W = new World3D(new THREE.Scene(), {}), f = W.field, DT = 1 / 60;
// margens: terra logo acima de água, no trecho entre o início e a cachoeira
const beira = [];
for (let y = -2600; y <= 3000; y += 60) for (let x = -2600; x <= 3000; x += 60) {
  const h = f.H(x, y); if (h < 6 || h > 60) continue;
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (f.H(x + Math.cos(a) * 90, y + Math.sin(a) * 90) < -10) { beira.push([x, y, a]); break; } }
}
for (const kind of ['onca', 'amazon']) {
  let t = 0, preso = 0, maior = 0, flutua = 0, afunda = 0, casos = 0, ruins = [], nasce = 0;
  for (let n = 0; n < 150; n++) {
    const [x, y, a] = beira[Math.floor((n + 0.5) * beira.length / 150)], r = 150 + (n % 4) * 90;
    const d = new Dino(kind, x - Math.cos(a) * r, y - Math.sin(a) * r, W); d.hp = 1e9;
    if (!d.okGround(W, d.x, d.y)) { nasce++; continue; }
    casos++;
    // metade caça ou foge de quem está na beira; a outra passeia
    const P = n % 2 ? { x, y, z: f.H(x, y) } : { x: x + 9e3, y, z: 0 };
    let parado = 0, ant = [d.x, d.y], pior = 0;
    for (let i = 0; i < 60 * 40; i++) {
      d.update(DT, W, P); const g = Math.max(0, f.H(d.x, d.y));
      if (!(d.jz > 0)) { flutua = Math.max(flutua, d.z - g); afunda = Math.max(afunda, g - d.z); }
      t += DT;
      if (i % 60 === 59) { const v = Math.hypot(d.x - ant[0], d.y - ant[1]); ant = [d.x, d.y];
        const quer = !['idle', 'rest', 'eat', 'roar'].includes(d.state); if (quer && v < 6) { parado++; preso++; pior = Math.max(pior, parado); } else parado = 0; }
    }
    maior = Math.max(maior, pior); if (pior >= 6) ruins.push([Math.round(d.x), Math.round(d.y), pior, d.state]);
  }
  console.log(kind, `${casos} casos (${nasce} em lugar proibido) | querendo andar e parado ${(100 * preso / t).toFixed(1)}% do tempo, no máximo ${maior} s | flutua até ${(flutua / 0.48).toFixed(0)} cm, afunda até ${(afunda / 0.48).toFixed(0)} cm | 6 s ou mais: ${ruins.length}`, JSON.stringify(ruins.slice(0, 6)));
}
console.log('margens', beira.length, 'inclinação acima do limite dos bichos:', (100 * beira.filter(([x, y]) => f.slope(x, y) > 1.5).length / beira.length).toFixed(1) + '%');
