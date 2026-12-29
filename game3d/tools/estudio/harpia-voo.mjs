// Prova do voo da harpia sem navegador: node tools/estudio/harpia-voo.mjs [minutos] [semente]
// Põe árvores numa mata plana, roda a lógica a 60 Hz e mede salto de posição e de direção, tronco atravessado e pousos.
import { abre, modelo } from './cru.mjs';
const M = await abre("export { Harpia, CorpoHarpia } from './harpia.js'; export { copas } from './copas.js'; export { galhosSecos } from './galho-seco.js';"), { THREE, Harpia, CorpoHarpia } = M;
const MIN = +(process.argv[2] || 10); let sem = +(process.argv[3] || 1);
const R = () => ((sem = Math.imul(sem ^ (sem >>> 15), 2246822507) + 0x6d2b79f5 | 0), ((sem ^ (sem >>> 13)) >>> 0) / 4294967296); Math.random = R;
const partes = M.copas(), especies = {}, entries = new Map(), sps = Object.keys(partes).filter((n) => n.endsWith('__T')).map((n) => n.slice(0, -3)).filter((s) => partes[s + '__F'] && s !== 'embauba');
for (const n in partes) { const g = partes[n].geometry; g.computeBoundingBox(); entries.set('f:' + n, { geo: g }); const e = (especies[n.split('__')[0]] ||= { h: 0 }); e.h = Math.max(e.h, g.boundingBox.max.y); }
const lista = [];
for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) if (R() < 0.6) { const x = (i + R()) * 340, y = (j + R()) * 340; if (Math.hypot(x, y) < 250) continue; const sp = sps[(R() * sps.length) | 0], s = 0.8 + R() * 0.38, m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), new THREE.Vector3(48 * s, 48 * s, 48 * s)); lista.push({ id: lista.length, kind: 'tree', sp, x, y, z: 0, s, collider: 28 * s, parts: [['f:' + sp + '__T', m], ['f:' + sp + '__F', m]] }); }
for (const n in partes) { const b = partes[n].geometry.boundingBox, e = especies[n.split('__')[0]]; e.r = Math.max(e.r || 0, b.max.x, b.max.z); }
const pool = { entries, define: (n, o) => entries.set(n, o) }; M.galhosSecos(pool); for (const p of lista) pool.enfeita(p, p.parts[0][1], p.parts);
console.log('árvores', lista.length, 'com galho seco', lista.filter((p) => p.seco).length, [...entries].filter(([n]) => n.endsWith('seco')).map(([n]) => n.slice(2, -6) + ' ' + lista.find((p) => p.sp === n.slice(2, -6) && p.seco)?.seco.pouso[1].toFixed(1)).join(', '));
const world = { cut: new Set(), streamer: { chunks: new Map([[0, { props: { list: lista } }]]) }, pool: { especies, entries, compoe() {} }, field: { H: () => 10 } };
const h = Object.create(Harpia.prototype); Object.assign(h, { world, pronta: true, estado: 'espera', t: 0, rel: 0, P: new THREE.Vector3(), V: new THREE.Vector3(), rumo: 0, inclina: 0, arfa: 0, fase: 0, pose: { bate: 0, pousa: 0, dobra: 1, leque: 0, vira: 0, ergue: 0, tomba: 0, agacha: 0 }, especies: new Map(), eventos: [] });
h.corpo = new CorpoHarpia(await modelo(M, 'assets/bicho-harpia-voo.glb'), await modelo(M, 'assets/bicho-harpia-pousada.glb'));
const jog = { x: 0, y: 0, z: 10, vx: 0, vy: 0 }, dt = 1 / 60, T = {}, ant = {}, pior = { salto: 0, vira: 0, rumo: 0, arfa: 0, inclina: 0 }, onde = {}; let pousos = 0, tronco = 0, n = 0, ch = [], ini = 0, alt = [], voando = 0;
const ossos = Object.values(h.corpo.voo.ossos); let q0 = null, junta = 0, juntaEm = '';
for (let t = 0; t < MIN * 60; t += dt) {
  const est = h.estado; h.update(dt, jog, true, 0); if (h.estado === 'espera') continue; n++;
  T[h.estado] = (T[h.estado] || 0) + dt; if (h.estado !== est) { ch.push(t.toFixed(1) + ' ' + h.estado); if (h.estado === 'fecha') pousos++; }
  if (ant.P) { const d = h.P.distanceTo(ant.P) / 48 / dt; if (ant.v !== undefined && Math.abs(d - ant.v) > pior.salto) { pior.salto = Math.abs(d - ant.v); onde.salto = est + '>' + h.estado; } ant.v = d;
    for (const k of ['rumo', 'arfa', 'inclina']) { const g = Math.abs(Math.atan2(Math.sin(h[k] - ant[k]), Math.cos(h[k] - ant[k]))) / dt * 57.3; if (g > pior[k]) { pior[k] = g; onde[k] = est + '>' + h.estado; } } }
  ant.P = h.P.clone(); for (const k of ['rumo', 'arfa', 'inclina']) ant[k] = h[k];
  if (h.corpo.voo.raiz.visible) { const q = ossos.map((b) => b.quaternion.clone()); if (q0) q.forEach((x, i) => { const g = x.angleTo(q0[i]) / dt * 57.3; if (g > junta) { junta = g; juntaEm = ossos[i].name + ' ' + est + '>' + h.estado + ' rel ' + h.rel.toFixed(2); } }); q0 = q; } else q0 = null;
  if (h.estado !== 'pousada') for (const a of lista) if (a !== h.galho?.arv && h.P.y < a.z + h.alturaDe(a) * 0.7 && Math.hypot(h.P.x - a.x, h.P.z - a.y) < 20) { tronco++; break; }
}
console.log('pousos', pousos, 'tempo por estado', Object.fromEntries(Object.entries(T).map(([k, v]) => [k, +v.toFixed(0)])));
console.log('mudança de velocidade entre quadros (m/s):', pior.salto.toFixed(2), onde.salto, '| graus/s:', ['rumo', 'arfa', 'inclina'].map((k) => k + ' ' + pior[k].toFixed(0) + ' ' + onde[k]).join(', '));
console.log('junta mais rápida (graus/s)', junta.toFixed(0), juntaEm, '| quadros dentro de tronco', tronco, 'de', n); console.log(ch.slice(0, 16).join(' | '));
