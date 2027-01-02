// A mão que se apoia na árvore ao passar: o braço vira do avesso? Sem navegador: node tools/estudio/apoio.mjs [m|f]
// Anda rente a dois troncos seguidos e vira o corpo no meio; mede o maior giro de junta num quadro.
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js';"), { THREE, PersonMesh } = M, V = THREE.Vector3, dt = 1 / 60, TETO = 32;
let ruim = 0;
for (const corpo of process.argv[2] ? [process.argv[2]] : ['m', 'f']) for (const rente of [24, 29, 34]) for (const vira of [0, 2, -2]) for (const vao of [70]) {
  const P = new PersonMesh(new THREE.Scene()), itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
  P.pedido = corpo; P.monta(await modelo(M, `assets/pessoa-${corpo}.glb`), { scene: itens }); P.chao = () => 0;
  const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, weapon: 'facao', grounded: true, moving: true, attack: null };
  const arv = [0, 1].map((i) => ({ x: 110 + i * vao, y: -rente, id: i })), E = P.esq || P.e, nomes = ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => 'Left' + n);
  const osso = nomes.map((n) => { let o; P.group.traverse((q) => { if (q.isBone && q.name.replace(/^mixamorig:?/, '') === n) o = q; }); return o; }); const longe = []; let toca = 0; let antes, max = 0, qual = '', pos = 0, usou = 0;
  for (let i = 0; i < 260; i++) {
    if (p.x > 105 && p.x < 190) p.angle += vira * dt;
    p.vx = Math.cos(p.angle) * 105; p.vy = Math.sin(p.angle) * 105; p.x += p.vx * dt; p.y += p.vy * dt; p.time = i * dt;
    const c = Math.cos(p.angle), s = Math.sin(p.angle), ox = p.x + s * 10, oy = p.y - c * 10;
    if (p.apoio) { const dx = p.apoio.ponto.x * 48 - ox, dy = p.apoio.ponto.z * 48 - oy; if (Math.hypot(dx, dy) > 30 || dx * c + dy * s < -9) p.apoio = null; }
    if (!p.apoio) for (const a of arv) { const dx = a.x - ox, dy = a.y - oy, d = Math.hypot(dx, dy); if (d - 9 < 27 && dx * c + dy * s > -4) { const n = new V(-dx / d, 0, -dy / d); p.apoio = { ponto: new V((a.x + n.x * 11) / 48, 64 / 48, (a.y + n.z * 11) / 48), normal: n, id: a.id }; usou++; break; } }
    P.update(p, dt);
    if (P.passo.contato.k > 0) { P.group.updateMatrixWorld(true); const m = P.raiz.getObjectByName('LeftHandMiddle1').getWorldPosition(new V()), d = Math.min(...arv.map((a) => Math.hypot(m.x - a.x, m.z - a.y))) - 11; longe.push((d / 48) * 100); if (P.passo.contato.k > 0.8 && d < 3) toca++; }
    const q = osso.map((o) => o.quaternion.clone()); if (antes && i > 20) q.forEach((x, k) => { const g = x.angleTo(antes[k]) * 57.3; if (g > max) { max = g; qual = nomes[k]; pos = i; } }); antes = q;
  }
  const ok = max < TETO; if (!ok) ruim++; console.log(ok ? 'ok  ' : 'RUIM', corpo, 'tronco a', rente, 'vira', vira, 'vão', vao, '| apoios', usou, '| maior giro', max.toFixed(0) + '°', qual, 'quadro', pos, '| quadros na casca', toca, '| entra no máximo', Math.max(0, -Math.min(0, ...longe)).toFixed(1), 'cm');
}
console.log(ruim ? `${ruim} fora do limite` : 'o braço não salta'); process.exit(ruim ? 1 : 0);
