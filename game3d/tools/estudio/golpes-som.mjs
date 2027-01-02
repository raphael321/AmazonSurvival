// Os sons dos golpes sem navegador: cabem no volume, não estalam no fim, se ouvem em caixa pequena, e as versões e as armas são diferentes entre si.
// Uso: node tools/estudio/golpes-som.mjs [pasta]  (com pasta, grava .wav para ouvir)
import { writeFileSync } from 'node:fs';
import { GOLPES_SOM } from '../../src/voz-golpes.js';
import { pancada } from '../../src/pancada.js';
const sr = 44100, FAIXAS = [40, 120, 250, 500, 1000, 2000, 4000, 9000]; let erros = 0, semente = 11; const ok = (v, t) => { if (!v) erros++; if (!v || process.env.V) console.log(v ? 'ok    ' : 'FALHOU', t); };
Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
function espectro(d) { // parte da energia em cada faixa, por filtros de segunda ordem
  const E = []; for (let k = 0; k + 1 < FAIXAS.length; k++) { const f = Math.sqrt(FAIXAS[k] * FAIXAS[k + 1]), Q = f / (FAIXAS[k + 1] - FAIXAS[k]), w = (6.283 * f) / sr, al = Math.sin(w) / (2 * Q), n = 1 + al, b = al / n, a1 = (-2 * Math.cos(w)) / n, a2 = (1 - al) / n; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, e = 0; for (const x of d) { const y = b * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; e += y * y; } E.push(e); }
  const s = E.reduce((a, b) => a + b); return E.map((e) => e / s);
}
const longe = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (Math.sqrt(x) - Math.sqrt(b[i])) ** 2, 0)), medio = {}; let ms = 0, amostras = 0;
for (const [n, [s, vezes, f]] of Object.entries(GOLPES_SOM)) {
  const V = [];
  for (let v = 0; v < vezes; v++) { const d = new Float32Array((s * sr) | 0), t0 = performance.now(); f(d, sr, 0.93 + (0.14 * v) / Math.max(1, vezes - 1)); ms += performance.now() - t0; amostras += d.length; V.push(d); if (process.argv[2]) grava(`${process.argv[2]}/${n}-${v + 1}.wav`, d); }
  const E = V.map(espectro), pico = Math.max(...V.map((d) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0))), fim = Math.max(...V.map((d) => Math.abs(d[d.length - 1]))), dc = Math.max(...V.map((d) => Math.abs(d.reduce((a, x) => a + x, 0) / d.length))), agudo = Math.min(...E.map((e) => e.slice(2).reduce((a, x) => a + x))), rms = Math.sqrt(V[0].reduce((a, x) => a + x * x, 0) / V[0].length);
  medio[n] = E[0].map((_, i) => E.reduce((a, e) => a + e[i], 0) / vezes);
  console.log(n.padEnd(18), 'pico', pico.toFixed(2), 'rms', rms.toFixed(3), '| 40-120-250-500-1k-2k-4k-9k:', medio[n].map((x) => String(Math.round(100 * x)).padStart(2)).join(' '));
  ok(V.every((d) => d.every(Number.isFinite)) && pico <= 0.95 && pico > 0.4 && fim < 0.02 && dc < 0.03, n + ': cabe no volume e termina sem estalo');
  ok(agudo > (/tombo|grande/.test(n) ? 0.12 : 0.25), n + ': se ouve em caixa pequena ' + agudo.toFixed(2));
  if (vezes > 1) { let igual = 0; for (let i = 1; i < vezes; i++) { let ab = 0, aa = 0, bb = 0; V[0].forEach((x, k) => { ab += x * V[i][k]; aa += x * x; bb += V[i][k] ** 2; }); igual = Math.max(igual, ab / Math.sqrt(aa * bb)); } ok(igual < 0.9, n + ': as versões diferem ' + igual.toFixed(2)); }
}
for (const g of ['carne', 'madeira']) { const L = Object.keys(medio).filter((n) => n.startsWith(g + '_')); let m = [9]; L.forEach((a, i) => L.slice(i + 1).forEach((b) => { const x = longe(medio[a], medio[b]); if (x < m[0]) m = [x, a, b]; })); console.log(`armas mais parecidas em ${g}: ${m[1]} e ${m[2]}, distância ${m[0].toFixed(2)}`); ok(m[0] > 0.08, g + ': dá para distinguir a arma'); }
console.log(`montar tudo: ${ms.toFixed(0)} ms nesta máquina, ${((amostras * 4) / 1e6).toFixed(1)} MB`);
const P = (a, o, f) => pancada(a, o, f); for (const o of ['carne', 'duro']) { ok(P('machado', o).para > P('facao', o).para && P('machado', o).tranco > P('facao', o).tranco, 'machado pesa mais que facão em ' + o); for (const a of ['facao', 'espada', 'machado', 'lanca', 'picareta', 'tocha']) { ok(P(a, o, true).para > P(a, o).para && P(a, o, true).para <= 0.12 && P(a, o, true).tranco <= 1, `${a} em ${o}: o golpe final pesa mais, sem travar`); } }
console.log(erros ? erros + ' falha(s)' : 'tudo certo'); process.exitCode = erros ? 1 : 0;
function grava(arq, d) { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); d.forEach((x, i) => b.writeInt16LE(Math.max(-1, Math.min(1, x)) * 32000, 44 + i * 2)); writeFileSync(arq, b); }
