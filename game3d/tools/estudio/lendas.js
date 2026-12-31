import * as THREE from 'three';
import { SKY } from '../../src/sky.js';
import { climaUniforms } from '../../src/clima.js';
import { windUniforms } from '../../src/wind.js';
import { fazGrao } from '../../src/fogueira.js';
import { fazLenda } from '../../src/lendas-corpo.js';

// Estúdio das lendas: a mesma pele, o mesmo pelo e o mesmo movimento do jogo, sem o mundo. Quem comanda é lendas.mjs.
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.7; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(r.domElement);
const cena = new THREE.Scene(), fundo = new THREE.Color('#8f9a8c'); cena.background = fundo;
{ const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), p = g.attributes.position, c = [], cor = new THREE.Color(), alto = new THREE.Color('#8fb4dd'), chao = new THREE.Color('#4a4a2c');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; if (y > 0) cor.copy(SKY.horizon).lerp(alto, Math.sqrt(y)); else cor.copy(SKY.horizon).lerp(chao, Math.min(1, -y * 5)); c.push(cor.r, cor.g, cor.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  cena.environment = new THREE.PMREMGenerator(r).fromScene(s, 0.03).texture; }
const hemi = new THREE.HemisphereLight('#c9dcec', '#6f6a45', 1.7), sol = new THREE.DirectionalLight('#ffedd0', 3.6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 1;
const chao = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5b5238', roughness: 1 })); chao.receiveShadow = true;
cena.add(hemi, sol, sol.target, chao);
const cam = new THREE.PerspectiveCamera(30, 1, 1, 9000), mundo = { floorAt: () => 0, groundZ: () => 0, groundAt: () => 0, field: { H: () => 50, A: () => 50, slope: () => 0 } };

const grao = { value: fazGrao() }; cam.layers.enable(2);
window.estudio = {
  /** Anda seis segundos e mede, quadro a quadro, o giro mais brusco de cada junta (graus) e quanto o pé apoiado escorrega. */
  async marcha(quem, veloc) {
    const L = await fazLenda(quem, cena, '', grao), d = { x: 0, y: 0, z: 0, a: 0, speed: veloc, t: 0, estado: 'parado' }, antes = {}, giro = {}, pe = {}; let foge = 0;
    for (let i = 0; i < 360; i++) {
      d.t += 1 / 60; d.x += veloc / 60; L.update(d, mundo, 1 / 60); if (i < 60) continue;
      for (const n in L.b) { const q = L.b[n].quaternion; if (antes[n]) giro[n] = Math.max(giro[n] || 0, antes[n].angleTo(q) * 57.3); antes[n] = q.clone(); }
      for (const o of L.pes) { if (o.u === 1 && pe[o.s]?.u === 1) foge = Math.max(foge, Math.hypot(o.p.x - pe[o.s].x, o.p.z - pe[o.s].z)); pe[o.s] = { x: o.p.x, z: o.p.z, u: o.u }; }
    }
    L.dispose(); return { foge, giro: Object.entries(giro).sort((a, b) => b[1] - a[1]).slice(0, 5) };
  },
  /** celulas: { quem, az, el, dist, alvo: [x, lado, alto], t, d: {estado}, noite } */
  async folha(celulas, col, w, h) {
    const lin = Math.ceil(celulas.length / col); r.setSize(col * w, lin * h); r.setScissorTest(true); const nota = [];
    for (const [i, c] of celulas.entries()) {
      const N = c.noite || 0; climaUniforms.uNoite.value = N; hemi.intensity = 1.7 * (1 - 0.93 * N); sol.intensity = 3.6 * (1 - 0.93 * N); cena.environmentIntensity = 1 - 0.93 * N; fundo.set('#8f9a8c').multiplyScalar(1 - 0.96 * N);
      const L = await fazLenda(c.quem, cena, '', grao), d = { x: 0, y: 0, z: 0, a: 0, speed: 0, t: 1, estado: 'parado', ...c.d }, n = Math.round((c.t ?? 0.6) * 60);
      for (let k = 0; k < n; k++) { d.t += 1 / 60; windUniforms.uTime.value += 1 / 60; d.a += (c.curva || 0) / 60; d.x += Math.cos(d.a) * d.speed / 60; d.y += Math.sin(d.a) * d.speed / 60; L.update(d, mundo, 1 / 60); }
      cena.updateMatrixWorld(true);
      const az = (c.az ?? 35) * Math.PI / 180, el = (c.el ?? 8) * Math.PI / 180, R = c.dist ?? 330, a = c.alvo || [0, 0, 62], T = new THREE.Vector3(d.x + a[0], a[2], d.y - a[1]);
      cam.position.set(T.x + Math.cos(az) * Math.cos(el) * R, T.y + Math.sin(el) * R, T.z + Math.sin(az) * Math.cos(el) * R); cam.fov = c.fov ?? 30; cam.aspect = w / h; cam.lookAt(T); cam.updateProjectionMatrix();
      sol.target.position.copy(T); const s = c.sol || [500, 900, 350]; sol.position.set(T.x + s[0], T.y + s[1], T.z + s[2]); Object.assign(sol.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 3000 }); sol.shadow.camera.updateProjectionMatrix();
      const x = (i % col) * w, y = (lin - 1 - Math.floor(i / col)) * h; r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.render(cena, cam); r.render(cena, cam); nota.push(r.info.render.triangles); L.dispose();
    }
    return nota;
  },
};
