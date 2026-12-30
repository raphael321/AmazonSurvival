// Transforma peças da Fab (Megascans, .gltf) em peças do jogo, no lugar das espécies que já existem.
// Uso: cd tools/megascans && npm i && node converte.mjs <pasta com uma subpasta por peça>
// Sai: www/assets/megascans.glb, www/assets/tex/scan_ms_*.webp e src/megascans-meta.js. Peça sem pasta é pulada: fica a antiga.
// Tamanho, apoio e eixo vêm da peça antiga (flora.glb): colisão, coleta e posições no mapa continuam valendo.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url)), jogo = path.resolve(aqui, '../..');
const saida = process.env.SAIDA || jogo, entrada = path.resolve(process.argv[2] || '.');
const lista = JSON.parse(readFileSync(process.env.PECAS || path.join(aqui, 'pecas.json'), 'utf8'));
MeshoptSimplifier.useExperimentalFeatures = true;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const acha = (dir) => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) { const r = acha(p); if (r) return r; } else if (/\.gl(tf|b)$/i.test(f)) return p; } return null; };
const caixa = (P) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { a[i % 3] = Math.min(a[i % 3], P[i]); b[i % 3] = Math.max(b[i % 3], P[i]); } return [a, b]; };
// posição, normal, uv e índice de todas as primitivas do LOD 0, já no espaço do mundo
function junta(doc, soNome) {
  const P = [], N = [], U = [], I = []; let mat = null;
  const nos = doc.getRoot().listNodes().filter((n) => n.getMesh() && (!soNome || n.getName() === soNome) && !/lod[1-9]/i.test(n.getName() + n.getMesh().getName()));
  for (const n of nos) {
    const m = n.getWorldMatrix(), k = Math.cbrt(Math.abs(m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]))) || 1;
    for (const p of n.getMesh().listPrimitives()) {
      const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL'), c = p.getAttribute('TEXCOORD_0'), base = P.length / 3, v = [];
      if (!b || !c) throw new Error('peça sem normal ou uv: ' + n.getName());
      if (mat && p.getMaterial() !== mat) throw new Error('peça com mais de um material: separar antes');
      mat = p.getMaterial();
      for (let i = 0; i < a.getCount(); i++) {
        let [x, y, z] = a.getElement(i, v); P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        [x, y, z] = b.getElement(i, v); N.push((m[0] * x + m[4] * y + m[8] * z) / k, (m[1] * x + m[5] * y + m[9] * z) / k, (m[2] * x + m[6] * y + m[10] * z) / k);
        U.push(...c.getElement(i, []).slice(0, 2));
      }
      const ix = p.getIndices(); if (ix) for (const i of ix.getArray()) I.push(base + i); else for (let i = 0; i < a.getCount(); i++) I.push(base + i);
    }
  }
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), I: new Uint32Array(I), mat };
}
const giraY = (A, g) => { const c = Math.cos(g), s = Math.sin(g); for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2]; A[i] = c * x + s * z; A[i + 2] = c * z - s * x; } };
// ângulo do eixo mais longo visto de cima
const eixo = (P) => { let xx = 0, zz = 0, xz = 0, mx = 0, mz = 0; const n = P.length / 3; for (let i = 0; i < P.length; i += 3) { mx += P[i] / n; mz += P[i + 2] / n; } for (let i = 0; i < P.length; i += 3) { const x = P[i] - mx, z = P[i + 2] - mz; xx += x * x; zz += z * z; xz += x * z; } return 0.5 * Math.atan2(2 * xz, xx - zz); };

const antiga = await io.read(path.join(jogo, 'www/assets/flora.glb'));
const out = new Document(); out.createBuffer(); const cena = out.createScene(); const meta = {}, feitas = {};
for (const [sp, c] of Object.entries(lista)) {
  if (sp === '_') continue;
  const dir = path.join(entrada, c.pasta), arq = existsSync(dir) && acha(dir);
  if (!arq) { console.log(`${sp}: sem ${c.pasta}, fica a peça antiga`); continue; }
  const doc = await io.read(arq), g = junta(doc, c.no), velho = junta(antiga, sp + '__R'), tri0 = g.I.length / 3;
  // mesmo eixo e mesmo comprimento da antiga; centrada e com o pé na mesma altura
  giraY(g.P, eixo(g.P) - eixo(velho.P) + (c.gira || 0) * Math.PI / 180); giraY(g.N, eixo(junta(doc, c.no).P) - eixo(velho.P) + (c.gira || 0) * Math.PI / 180);
  const [a0, b0] = caixa(g.P), [a1, b1] = caixa(velho.P), k = Math.max(b1[0] - a1[0], b1[2] - a1[2]) / Math.max(b0[0] - a0[0], b0[2] - a0[2]);
  for (let i = 0; i < g.P.length; i += 3) { g.P[i] = (g.P[i] - (a0[0] + b0[0]) / 2) * k + (a1[0] + b1[0]) / 2; g.P[i + 1] = (g.P[i + 1] - a0[1]) * k + a1[1]; g.P[i + 2] = (g.P[i + 2] - (a0[2] + b0[2]) / 2) * k + (a1[2] + b1[2]) / 2; }
  // menos triângulos sem borrar a costura da textura: normal e uv contam no erro
  const at = new Float32Array(g.P.length / 3 * 5); for (let i = 0; i < g.P.length / 3; i++) at.set([g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2], g.U[i * 2], g.U[i * 2 + 1]], i * 5);
  const [ix, erro] = MeshoptSimplifier.simplifyWithAttributes(g.I, g.P, 3, at, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, c.tri * 3, 1, []);
  const nome = 'ms_' + c.pasta.replaceAll('-', '_'), matN = `scan_${nome}_R`;
  const T = (arr, tipo) => out.createAccessor().setType(tipo).setArray(arr).setBuffer(out.getRoot().listBuffers()[0]);
  const prim = out.createPrimitive().setIndices(T(ix, 'SCALAR')).setAttribute('POSITION', T(g.P, 'VEC3')).setAttribute('NORMAL', T(g.N, 'VEC3')).setAttribute('TEXCOORD_0', T(g.U, 'VEC2')).setMaterial(out.createMaterial(matN));
  cena.addChild(out.createNode(sp + '__R').setMesh(out.createMesh(sp + '__R').addPrimitive(prim)));
  if (!feitas[matN]) {
    feitas[matN] = true; const s = c.tex, m = g.mat, L = (t) => sharp(Buffer.from(t.getImage())).removeAlpha().resize(s, s, { kernel: 'lanczos3' });
    const cor = await L(m.getBaseColorTexture()).webp({ quality: 80, effort: 6 }).toBuffer();
    const nor = await L(m.getNormalTexture()).raw().toBuffer(), tr = m.getMetallicRoughnessTexture();
    const orm = tr ? await L(tr).raw().toBuffer() : null; let md = 0;
    for (let i = 0; i < s * s; i++) md += orm ? orm[i * 3 + 1] / 255 / s / s : 0;
    for (let i = 0; i < s * s; i++) nor[i * 3 + 2] = Math.round(255 * Math.min(1, Math.max(0.12, c.aspereza + (orm ? orm[i * 3 + 1] / 255 - md : 0))));
    const nr = await sharp(nor, { raw: { width: s, height: s, channels: 3 } }).webp({ quality: 78, effort: 6 }).toBuffer();
    writeFileSync(`${saida}/www/assets/tex/${matN}.webp`, cor); writeFileSync(`${saida}/www/assets/tex/${matN}_nr.webp`, nr);
    const { channels: ch } = await sharp(cor).stats(); meta[matN] = '#' + ch.slice(0, 3).map((q) => Math.round(q.mean).toString(16).padStart(2, '0')).join('');
    console.log(`${matN}: cor ${cor.length >> 10} KB, relevo ${nr.length >> 10} KB`);
  }
  const alt = (b0[1] - a0[1]) * k, altV = b1[1] - a1[1];
  console.log(`${sp}: ${tri0} -> ${ix.length / 3} triângulos, erro ${(erro * 100).toFixed(2)}%, escala ${k.toFixed(2)}, altura ${alt.toFixed(2)} m (antiga ${altV.toFixed(2)})`);
}
if (Object.keys(meta).length) {
  out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await out.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
  await io.write(`${saida}/www/assets/megascans.glb`, out);
  console.log('megascans.glb', statSync(`${saida}/www/assets/megascans.glb`).size >> 10, 'KB');
}
writeFileSync(`${saida}/src/megascans-meta.js`, `// Gerado por tools/megascans/converte.mjs: texturas das peças da Fab e a cor lisa enquanto a imagem não chega\nexport const MEGASCANS = ${JSON.stringify(meta)};\n`);
