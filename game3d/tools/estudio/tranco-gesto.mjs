// Sem gestos no fim roda todos, com arma da cintura e das costas, e sai com erro se algum passar de 48 graus num quadro.
// ARMA=machado escolhe a arma. PONTO=x,y,z (jogo, a partir da pessoa) troca o lugar do que se pega.
// Maior salto de junta entre quadros num gesto de vida, sem navegador: node tools/estudio/tranco-gesto.mjs m|f gesto [gesto...]
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { OSSOS } from './esqueleto.js'; export { gesto, GESTOS, CORTAR, LASCAR } from './gestos-vida.js';"), { THREE } = M;
const [corpo = 'm', ...pedidos] = process.argv.slice(2), g = await modelo(M, `assets/pessoa-${corpo}.glb`), todos = Object.keys(M.GESTOS).filter((n) => n !== 'sentar').concat('cortar', 'lascar');
let ruim = 0;
for (const arma of process.env.ARMA ? [process.env.ARMA] : pedidos.length ? ['facao'] : ['facao', 'machado', 'arco', 'lanca']) for (const nome of pedidos.length ? pedidos : todos) { if (/cortar|lascar/.test(nome) && arma !== 'facao') continue;
  const itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const q = new THREE.Object3D(); q.name = n; itens.add(q); }
  const P = new M.PersonMesh(new THREE.Scene()); P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
  const G = nome === 'cortar' ? M.CORTAR : nome === 'lascar' ? M.LASCAR : M.gesto(nome, arma), p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: arma }, L = [], antes = {};
  for (let i = -90; i < G.dura * 60 + 60; i++) {
    if (i === 0) p.attack = { t: 0, hit: true, zuniu: true, golpe: G, aim: 0, ponto: process.env.PONTO ? Object.fromEntries(process.env.PONTO.split(',').map((v, i) => ['xyz'[i], +v])) : { x: 40, y: 2, z: nome === 'oferecer' ? 36 : 4 }, segura: [] }; if (p.attack && (p.attack.t += 1 / 60) > G.dura) p.attack = null;
    P.update(p, 1 / 60); for (const n of M.OSSOS) { const q = P.passo.e.o[n].quaternion; if (antes[n] && i > -30) L.push([THREE.MathUtils.radToDeg(antes[n].angleTo(q)), n, (i / 60).toFixed(2)]); antes[n] = q.clone(); }
  }
  L.sort((a, b) => b[0] - a[0]); if (L[0][0] > 48) ruim++; console.log(L[0][0] > 48 ? 'FALHOU' : 'ok    ', arma, nome, 'dura', G.dura.toFixed(2), '·', L.slice(0, 5).map(([a, n, t]) => `${n} ${a.toFixed(0)}°@${t}`).join(' · '));
}
process.exitCode = ruim ? 1 : 0;
