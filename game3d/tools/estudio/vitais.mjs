// Contas de fome, sede, cansaço e febre: node tools/estudio/vitais.mjs
import assert from 'node:assert/strict';
import { Vitais, EFEITOS } from '../../src/vitais.js';
import { ITENS } from '../../src/itens.js';

const roda = (v, s, a, dt = 1 / 60) => { let vida = 0; for (let t = 0; t < s; t += dt) vida += v.passa(dt, a); return vida; };
const minutos = (campo, a) => { const v = new Vitais(); v[campo] = 100; let t = 0; while (v[campo] > 0 && t < 7200) { v.passa(0.1, a); t += 0.1; } return t / 60; };
const f = minutos('fome', {}), s = minutos('sede', {}), d = minutos('descanso', {});
console.log(`parado, dura: fome ${f.toFixed(0)} min, sede ${s.toFixed(0)} min, descanso ${d.toFixed(0)} min`);
assert(f > 20 && f < 30 && s > 12 && s < 20 && d > 20 && d < 40);

let v = new Vitais(), t = 0;
while (v.podeCorrer) { v.passa(1 / 60, { corre: true }); t += 1 / 60; }
console.log(`corrida descansado: ${t.toFixed(1)} s`); assert(t > 14 && t < 22);
let r = 0; while (!v.podeCorrer) { v.passa(1 / 60, { parado: true }); r += 1 / 60; }
console.log(`volta a poder correr em ${r.toFixed(1)} s`); assert(r > 1 && r < 4);

// 60 e 144 quadros dão o mesmo
const [a, b] = [60, 144].map((hz) => { const x = new Vitais(); roda(x, 300, { corre: false, noite: 1 }, 1 / hz); return x; });
for (const k of ['fome', 'sede', 'descanso']) assert(Math.abs(a[k] - b[k]) < 0.02, k);

// água crua: poucos goles não adoecem, insistir adoece; fervida nunca
v = new Vitais(); v.toma('agua_barrenta'); v.toma('agua_barrenta'); roda(v, 60, {}); assert.equal(v.doente, 0);
for (let i = 0; i < 4; i++) v.toma('agua_barrenta'); roda(v, 120, {}); assert(v.febre > 30, 'febre ' + v.febre);
const antes = v.febre; v.toma('cha'); roda(v, 60, { senta: true, fogo: true }); console.log(`chá: febre de ${antes.toFixed(0)} para ${v.febre.toFixed(0)} em 1 min`); assert(v.febre < antes * 0.3);
v = new Vitais(); for (let i = 0; i < 30; i++) v.toma('agua_fervida'); assert.equal(v.germes, 0);

// sem nada, a vida cai; alimentado, volta
v = new Vitais(); v.fome = v.sede = 0; assert(roda(v, 10, {}) < -10); assert(roda(new Vitais(), 10, {}) > 8);
v = new Vitais(); v.volta(JSON.parse(JSON.stringify(a.guarda()))); assert.equal(v.fome, a.fome);
for (const id in EFEITOS) if (!/^(agua|cha)/.test(id) && !ITENS[id]) console.log('ainda sem cadastro em itens.js:', id);
console.log('ok');
