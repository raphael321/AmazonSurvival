// Gera src/ajian-dados.js: trechos do Ajian Motion (https://github.com/Ajian-Motion/ajian-motion, licença MIT) já na
// postura do nosso esqueleto. Uso: node tools/ajian/extrai.mjs <clone do ajian-motion> <pasta dos gerados>
// Os gerados saem do motor deles (Python 3.10+, numpy, scipy), na pasta do clone:
//   para d em 0 45 90 135 180: python motion.py --preset balance/SaveLeft --set direction=$d --set peak=1.43 --set seed=7 --out <gerados>/cai$d.json
//   python motion.py --scene <este projeto>/game3d/tools/ajian/parado-cena.json --out <gerados>/parado.json
// Nada da personagem Ajian (licença não comercial) entra aqui: só giro de junta e altura da bacia.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { abre, raiz } from '../estudio/cru.mjs';

const [repo, gerados] = process.argv.slice(2), G = (n) => path.join(gerados, n + '.json'), R = (n) => path.join(repo, 'Motions/JSON', n + '.json');
const TRONCO = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'], TODOS = [...TRONCO, ...['Left', 'Right'].flatMap((L) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => L + n))];
// de e ate em segundos do movimento original; ar = até quando o corpo está no ar; raiz = o corpo sai do lugar
const TRECHOS = {
  ...Object.fromEntries([0, 45, 90, 135, 180].map((d) => ['cai' + d, { arq: G('cai' + d), de: 0.93, ate: 2.4, raiz: true }])), // empurrado para a frente, de lado e para trás
  freia: { arq: R('move/HardBrake'), de: 2.33, ate: 2.95 },
  arranca: { arq: R('move/StandingRush'), de: 0.35, ate: 1.0, ossos: TRONCO },
  pula: { arq: R('jump/Spring'), de: 1.05, ate: 2.0, ar: 0.47 },
  salta: { arq: R('cross/Creek'), de: 1.97, ate: 2.85, ar: 0.47 },
  agacha: { arq: R('balance/LowTurn'), de: 3.1, ate: 3.1 },
  parado: { arq: G('parado'), de: 0, ate: 14, hz: 8, ossos: TRONCO, raiz: true },
};
const M = await abre("export { le, PERNA, BACIA0 } from '../tools/ajian/le.js';"), rig = JSON.parse(await readFile(path.join(repo, 'rig.json')));
const { Vector3: V, MathUtils: U } = M.THREE, dist = (a, b) => new V(...rig.rest[a]).distanceTo(new V(...rig.rest[b])), quadril = { Left: new V(0.078, 0, 0.01), Right: new V(-0.078, 0, 0.01) }, c = [dist(69, 70), dist(70, 71)];
const saida = {};
for (const [nome, T] of Object.entries(TRECHOS)) {
  const Q = M.le(rig, JSON.parse(await readFile(T.arq))), hz = T.hz || 30, ossos = T.ossos || TODOS, n = Math.round((T.ate - T.de) * hz) + 1, antes = {}, B = [], caminho = [], toca = [];
  const em = (i) => Q[Math.min(Q.length - 1, Math.max(0, Math.round((T.de + i / hz) * 60)))], pe = (q, L) => q.p.clone().add(quadril[L].clone().applyQuaternion(q.D.Hips)).add(new V(0, -c[0], 0).applyQuaternion(q.D[L + 'UpLeg'])).add(new V(0, -c[1], 0).applyQuaternion(q.D[L + 'Leg']));
  for (let i = 0; i < n; i++) {
    const q = em(i), o = em(0).p;
    for (const k of ossos) { const g = q.D[k].clone(); if (antes[k] && antes[k].dot(g) < 0) g.set(-g.x, -g.y, -g.z, -g.w); antes[k] = g; B.push(...g.toArray().map((x) => Math.round(x * 32767))); }
    B.push(Math.round(((q.p.y - M.BACIA0) / M.PERNA) * 16384));
    if (T.raiz) {
      caminho.push([+((q.p.x - o.x) / M.PERNA).toFixed(4), +((q.p.z - o.z) / M.PERNA).toFixed(4)]);
      const s = U.clamp(Math.round((T.de + i / hz) * 60), 1, Q.length - 2); // no chão: baixo e quase parado
      toca.push(['Left', 'Right'].reduce((b, L, j) => { const a = pe(Q[s - 1], L), d = pe(Q[s + 1], L); return b | ((d.distanceTo(a) * 30 < 0.35 && pe(Q[s], L).y < 0.125 ? 1 : 0) << j); }, 0));
    }
  }
  saida[nome] = { hz, n, ...(T.ar && { ar: T.ar }), ...(T.ossos && { tronco: 1 }), ...(T.raiz && { caminho, toca }), b: Buffer.from(Int16Array.from(B).buffer).toString('base64') };
  console.log(nome, n, 'quadros', T.raiz ? 'contatos ' + toca.join('') + ' anda ' + caminho.at(-1) : '');
}
const txt = `// Gerado por tools/ajian/extrai.mjs: não editar à mão. Trechos do Ajian Motion 6.5, licença MIT (docs/10-creditos.md).\n/*! Ajian Motion\n${(await readFile(path.join(repo, 'LICENSE'), 'utf8')).trim()}\n*/\nexport const TRONCO = ${JSON.stringify(TRONCO)};\nexport const TODOS = ${JSON.stringify(TODOS)};\nexport const TRECHOS = {\n${Object.entries(saida).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n};\n`;
await writeFile(path.join(raiz, 'src/ajian-dados.js'), txt);
console.log((txt.length / 1024).toFixed(0), 'KB');
