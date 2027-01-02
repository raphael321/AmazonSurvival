// As vozes das lendas sem navegador: node tools/estudio/lendas-voz.mjs [pasta]  (com pasta, grava .wav)
import { writeFileSync } from 'node:fs';
import * as V from '../../src/voz-lendas.js';
const sr = 44100, L = { assobio: [3.1, V.assobia], berro: [3, V.berra], chamado: [5.6, V.chama], bufo: [0.65, V.bufa], passada: [0.45, V.pisa], chiado: [5, V.chia] }; let erros = 0;
for (const [n, [s, f]] of Object.entries(L)) {
  const d = new Float32Array((s * sr) | 0); f(d, sr); let pico = 0, e = 0, z = 0; for (let i = 0; i < d.length; i++) { pico = Math.max(pico, Math.abs(d[i])); e += d[i] ** 2; if (i && d[i] * d[i - 1] < 0) z++; } const fim = Math.abs(d[d.length - 1]);
  const ok = Number.isFinite(e) && pico > 0.3 && pico < 1.6 && fim < 0.12; if (!ok) erros++; console.log(ok ? 'ok    ' : 'FALHOU', n, 'pico', pico.toFixed(2), 'rms', Math.sqrt(e / d.length).toFixed(3), 'cruzamentos/s', Math.round(z / s), 'fim', fim.toFixed(3));
  if (process.argv[2]) { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); for (let i = 0; i < d.length; i++) b.writeInt16LE(Math.max(-1, Math.min(1, d[i])) * 32000, 44 + i * 2); writeFileSync(`${process.argv[2]}/${n}.wav`, b); }
}
process.exitCode = erros ? 1 : 0;
