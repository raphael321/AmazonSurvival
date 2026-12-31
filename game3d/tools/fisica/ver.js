import * as THREE from 'three';
import { Fisica } from '../../src/fisica.js';
import { RigBody } from '../../src/rigs.js';
import { loadGlb, loadFlora, toFloat } from '../../src/assets.js';
import { SPECIES, Dinos } from '../../src/dinos.js';
import { Combat } from '../../src/combat.js';
import { Coleta } from '../../src/coleta.js';
const P = new URLSearchParams(location.search), cena = P.get('cena'), sem = P.has('sem'), rampa = +(P.get('rampa') || 0.08), DT = 1 / 60;
let s = +(P.get('semente') || 5); Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const H = (x, y) => 60 + x * rampa + Math.sin(x * 0.02) * 3 + Math.sin(y * 0.017) * 3;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#9fb0b4'); scene.add(new THREE.HemisphereLight('#dfe9f2', '#6d6248', 2));
const sol = new THREE.DirectionalLight('#fff0d8', 3); sol.position.set(300, 700, 250); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(R.domElement);
const W = { field: { H, slope: () => 0.1, trilha: null }, cut: new Set(), obras: [], time: 0, groundZ: H, groundAt: H, floorAt: H, streamer: { propsNear: () => [] }, physics: { bodiesNear: () => [] }, pool: { entries: new Map(), partsOf: (q, o) => { for (const n of ['T', 'F']) if (W.pool.entries.has(q.sp + n)) o.push([q.sp + n, q.m]); } } };
const chao = new THREE.PlaneGeometry(4000, 4000, 160, 160).rotateX(-Math.PI / 2), a = chao.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, H(a.getX(i), a.getZ(i))); chao.computeVertexNormals();
const c = document.createElement('canvas'); c.width = c.height = 64; const x2 = c.getContext('2d'); x2.fillStyle = '#6f6248'; x2.fillRect(0, 0, 64, 64); x2.strokeStyle = '#5b503a'; x2.strokeRect(0, 0, 64, 64); const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = 1000; tx.repeat.set(4000 / 48, 4000 / 48);
const ch = new THREE.Mesh(chao, new THREE.MeshStandardMaterial({ map: tx, roughness: 1 })); ch.receiveShadow = true; scene.add(ch, sol, sol.target);
if (!sem) W.fisica = Object.assign(await Fisica.abre(W, { scene }), { bichos: true });
const cam = new THREE.PerspectiveCamera(32, 1, 1, 9000), longe = { x: 1e6, y: 1e6, z: 0 };
const COL = 6, LIN = 2, w = innerWidth / COL, h = innerHeight / LIN; R.setScissorTest(true);
function foto(i, alvo, dist, de = 0.6, alt = 0.35) {
  cam.aspect = w / h; cam.updateProjectionMatrix(); cam.position.set(alvo.x + Math.cos(de) * dist, alvo.y + alt * dist, alvo.z + Math.sin(de) * dist); cam.lookAt(alvo);
  Object.assign(sol.shadow.camera, { left: -dist / 2, right: dist / 2, top: dist / 2, bottom: -dist / 2, far: 3000 }); sol.shadow.camera.updateProjectionMatrix(); sol.target.position.copy(alvo); sol.position.copy(alvo).add(new THREE.Vector3(300, 700, 250));
  const x = (i % COL) * w, y = innerHeight - h * (1 + Math.floor(i / COL)); R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); R.render(scene, cam);
}
if (SPECIES[cena]) {
  const arq = { onca: 'bicho-onca', cutia: 'bicho-cutia', paca: 'bicho-paca', amazon: 'bicho-amazonssauro' }[cena], g = await loadGlb('', `assets/${arq}.glb`), sp = SPECIES[cena], D = new Dinos(scene, { ...W, cut: W.cut }); D.world = W;
  let i = 0; for (const [vel, de] of [[0, 1.57], [1, 2.6]]) { // em cima: parado, golpe de lado; embaixo: correndo
    const d = D.spawn(cena, 0, 0); d.scale = 1; d.a = 0.3; d.think = () => {}; d.z = H(0, 0); d.okGround = () => true; const b = new RigBody(scene, g, sp), passo = () => { d.deadT = d.dead ? (d.deadT || 0) + DT : 0; if (!d.dead) { d.t += DT; d.speed = vel * sp.run; d.x += Math.cos(d.a) * d.speed * DT; d.y += Math.sin(d.a) * d.speed * DT; d.z = H(d.x, d.y); } else if (sem) d.speed = Math.max(0, d.speed - 380 * DT), d.x += Math.cos(d.a) * d.speed * DT, d.y += Math.sin(d.a) * d.speed * DT; b.update(d, W, true, DT); W.fisica?.update(DT, longe); if (d.tombo && !d.tombo.fora) b.pontos(d); };
    for (let k = 0; k < 60; k++) passo();
    d.dead = true; d.deadT = 0; d.state = 'dead'; d.golpe = { x: Math.cos(d.a + de), y: Math.sin(d.a + de), forca: Math.min(1.7, 60 / sp.length + 0.5) };
    let t = 0; for (const ate of [0.05, 0.25, 0.45, 0.75, 1.3, 5]) { while (t < ate) { passo(); t += DT; } foto(i++, new THREE.Vector3(d.x, H(d.x, d.y) + sp.length * 0.12, d.y), sp.length * (sp.length > 300 ? 1.9 : 2.3)); }
    b.group.visible = false; window.__fim = d.tombo?.t;
  }
} else {
  const F = await loadFlora(''), mat = { T: new THREE.MeshStandardMaterial({ color: '#7a6249' }), F: new THREE.MeshStandardMaterial({ color: '#50692f', side: 2 }) }, nome = P.get('sp') || 'angelim';
  for (const n of ['T', 'F']) W.pool.entries.set(nome + n, { geo: F[`${nome}__${n}`].geometry, mat: mat[n] });
  const { scene: o } = await loadGlb('', 'assets/obras.glb'); o.updateMatrixWorld(true); o.traverse((m) => { if (m.isMesh && ['tora', 'pedrinha', 'trouxa'].includes(m.name)) W.pool.entries.set('o:' + m.name, { geo: toFloat(m.geometry, m.matrixWorld), mat: new THREE.MeshStandardMaterial({ color: '#8a6c4a' }) }); });
  const D = { list: [] }, C = new Combat(scene, W, D, { id: 'machado' }), K = new Coleta(W, { aviso() {}, som() {}, impactos: C.impactos, gesto() {} }), J = { x: -60, y: 0, z: H(-60, 0), angle: 0 }; K.quem = J; K.toco = () => {}; C.aoTombar = (q, r, s) => K.tombou(q, r, 7, s);
  const q = { id: 't', kind: 'tree', sp: nome, x: 0, y: 0, z: H(0, 0), s: 1, rot: 0, collider: 27, m: new THREE.Matrix4().makeScale(48, 48, 48).setPosition(0, H(0, 0), 0) };
  if (cena === 'arvore') C.fell(q, J); else for (const id of ['madeira', 'pedra', 'fibra']) K.larga(id, 3);
  const paradas = []; let t = 0, i = 0; for (const ate of cena === 'arvore' ? [0.6, 1.2, 1.8, 2.2, 2.6, 3, 3.6, 4.4, 5.2, 6.2, 8, 12] : [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.8, 1, 1.3, 2, 4]) {
    while (t < ate) { C.moveProjeteis = () => {}; W.fisica?.update(DT, J); C.update(DT, null); t += DT; }
    if (!W.fisica || i > 5) for (const p of W.obras) if (p.parts === null || (!p.solta && p.item)) { if (!p.ver) { p.ver = new THREE.Mesh(W.pool.entries.get('o:' + p.sp).geo, W.pool.entries.get('o:' + p.sp).mat); p.ver.matrixAutoUpdate = false; p.ver.castShadow = true; scene.add(p.ver); } p.ver.matrix.copy(p.m); p.ver.matrixWorldNeedsUpdate = true; }
    if (P.has('log')) console.warn(t.toFixed(2), C.falling.map((f) => f.t.toFixed(2) + ' ' + f.solto?.parou + ' ' + new THREE.Vector3().setFromMatrixColumn(f.solto?.matriz || f.meshes[0].matrix, 1).toArray().map((v) => v.toFixed(2)))); foto(i++, cena === 'arvore' ? new THREE.Vector3(330, H(330, 0) + (160), 0) : new THREE.Vector3(-10, H(0, 0) + 20, 0), cena === 'arvore' ? 2300 : 330, 1.4, cena === 'arvore' ? 0.3 : 0.4);
  }
  window.__fim = C.falling.length + ' ' + W.obras.map((p) => [p.x, p.y, p.z - H(p.x, p.y)].map(Math.round)).join(' | ') + W.obras.map((p) => p.sp + (p.solta ? ' solta' : ' parada')).join();
}
window.__pronto = 'ok ' + window.__fim;
