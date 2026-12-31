// (na caça miúda aceita até 20 cm, 35 no machado: antes passava de 80)
// A lâmina encosta no bicho na hora em que o jogo diz que encostou? Um corpo deitado (cápsula) do tamanho do bicho fica à distância certa do golpe,
// e mede-se, quadro a quadro, a folga entre a lâmina e ele. Uso: node tools/estudio/alcance.mjs [m|f] [--v: o golpe inteiro]
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export * from './golpes.js';"), { THREE, PersonMesh, GOLPES } = M, V = THREE.Vector3, U = 48, verbo = process.argv.includes('--v');
const LAMINA = { facao: [0.1, 0.57], espada: [0.1, 0.82], machado: [0.42, 0.62], tocha: [0.2, 0.5], lanca: [0.9, 1.38] }; // o trecho que corta (m)
const ALVOS = { onca: [0.54, 0.17, 0.32], paca: [0.17, 0.12, 0.42], cutia: [0.17, 0.09, 0.33] }; // altura do meio do corpo, grossura e o raio que o jogo usa para a distância (bodyR), em metros
let erros = 0;
/** Toca o golpe inteiro e devolve a folga (m) entre a lâmina e o corpo na hora do acerto, quando encosta, a menor, e a altura mais baixa da lâmina. */
function roda(P, arma, G, alto, r, raio) {
  const L = LAMINA[arma], p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: arma, attack: null }, dt = 1 / 60, linha = []; let em = 9, chega = null, min = 9, chao = 9;
  for (let i = 0; i < 60; i++) P.update(p, dt); p.attack = { t: 0, golpe: G };
  for (let t = 0; t < G.solta + 0.1; t += dt) { p.attack.t = t; P.update(p, dt); P.group.updateMatrixWorld(true); const o = P.armas[arma]; let m = 9, baixo = 9;
    for (let k = 0; k <= 12; k++) { const q = o.localToWorld(new V(0, L[0] + ((L[1] - L[0]) * k) / 12, 0)).divideScalar(U), dx = q.x - (G.longe + raio), dy = q.y - alto; m = Math.min(m, Math.hypot(dx, dy) - r); baixo = Math.min(baixo, q.y); }
    chao = Math.min(chao, baixo); linha.push(`${t.toFixed(2)}:${(m * 100).toFixed(0)}/${(baixo * 100).toFixed(0)}`); if (Math.abs(t - G.toca) <= dt / 2 + 1e-6) em = m; if (chega === null && m < 0.02 && t > G.toca * 0.6) chega = t; if (t > G.toca * 0.6) min = Math.min(min, m); }
  return { em, chega, min, chao, linha };
}
for (const corpo of process.argv.slice(2).filter((a) => /^[mf]$/.test(a)).concat(process.argv.some((a) => /^[mf]$/.test(a)) ? [] : ['m', 'f'])) {
  const g = await modelo(M, `assets/pessoa-${corpo}.glb`), P = new PersonMesh(new THREE.Scene()), itens = new THREE.Group(); for (const n of [...Object.keys(LAMINA), 'picareta', 'arco']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); } P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
  if (process.argv.includes('--calibra')) { for (const n of Object.keys(M.DESCE)) { const [arma, nome] = n.split(' '), G0 = GOLPES[arma].find((x) => x.nome === nome); console.log(corpo, n, Object.values(ALVOS).slice(0, 2).map(([alto, r, raio]) => { let m = [9]; for (let s = 0.4; s <= 2.2; s += 0.1) for (const h of [0, 0.3, 0.5, 0.7, 0.9]) { const R = roda(P, arma, M.golpeBaixo(G0, arma, alto, [s, h]), alto, r, raio), nota = Math.abs(R.em + 0.05) + Math.max(0, 0.03 - R.chao) * 4 + h * 0.03 + s * 0.02; if (nota < m[0]) m = [nota, `[${s.toFixed(1)}, ${h}]`, (R.em * 100).toFixed(0) + ' cm', 'chão ' + (R.chao * 100).toFixed(0)]; } return m.slice(1).join(' '); }).join(' | ')); } continue; }
  for (const arma of Object.keys(LAMINA)) for (const [quem, [alto, r, raio]] of Object.entries(ALVOS)) for (const G0 of GOLPES[arma]) {
    if (arma === 'lanca' && !/baixa/.test(G0.nome)) continue; if (arma === 'machado' && G0.arvore) continue;
    const G = M.golpeBaixo ? M.golpeBaixo(G0, arma, alto) : G0, R = roda(P, arma, G, alto, r, raio); const { em, chega, min, chao, linha } = R; 
    const tocou = arma === 'tocha' && chega !== null && chega <= G.toca; // a tocha encosta e segue descendo até o pé do mato
    const bom = (tocou || em < (quem === 'onca' ? 0.1 : arma === 'machado' ? 0.35 : 0.25)) && em > -0.3 && chao > -0.03; if (!bom) erros++; console.log(bom ? 'ok    ' : 'LONGE ', corpo, arma, quem, G.nome, `na hora do acerto (${G.toca.toFixed(2)} s) a lâmina está a ${(em * 100).toFixed(0)} cm; encosta em ${chega === null ? 'nunca' : chega.toFixed(2) + ' s'}; menor folga ${(min * 100).toFixed(0)} cm; ponta a ${(chao * 100).toFixed(0)} cm do chão`); if (verbo) console.log('   ', linha.slice(8).join(' '));
  }
}
console.log(erros ? erros + ' golpe(s) no ar' : 'tudo certo'); process.exitCode = erros ? 1 : 0;
