import * as THREE from 'three';
import { molha, afinaMaterial } from '../../src/real.js';
import { SKY } from '../../src/sky.js';
import { uMolhadoBicho } from '../../src/tempo-bicho.js';
import { SPECIES, Dino } from '../../src/dinos.js';
import '../../src/cavelife.js';
import { loadRigs, RigBody } from '../../src/rigs.js';
import { SP as CAPI } from '../../src/capivara3d.js';
import { loadGlb } from '../../src/assets.js';

/** Céu, horizonte e chão da mata num mapa de reflexo pequeno. */
function ambiente(renderer) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), p = g.attributes.position, c = [];
  const alto = new THREE.Color('#8fb4dd'), chao = new THREE.Color('#4a4a2c'), cor = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10;
    if (y > 0) cor.copy(SKY.horizon).lerp(alto, Math.sqrt(y)); else cor.copy(SKY.horizon).lerp(chao, Math.min(1, -y * 5));
    c.push(cor.r, cor.g, cor.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  s.add(new THREE.Mesh(g, m));
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.03).texture;
  pm.dispose(); g.dispose(); m.dispose();
  return t;
}

// Estúdio dos bichos: a mesma luz e o mesmo código do jogo, sem o mundo em volta. Serve para olhar
// forma e movimento de perto. Quem comanda é foto.mjs, pelo window.estudio.
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.05;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(r.domElement);
const cena = new THREE.Scene();
cena.background = new THREE.Color('#b9c4bd');
cena.environment = ambiente(r);
cena.add(new THREE.HemisphereLight('#c9dcec', '#8f8a55', 2.6));
const sol = new THREE.DirectionalLight('#ffedd0', 4);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 1;
cena.add(sol, sol.target);
const chao = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8b8468', roughness: 1 }));
chao.receiveShadow = true;
cena.add(chao);
const cam = new THREE.PerspectiveCamera(30, 1, 1, 9000);
const mundo = { floorAt: () => 0, groundZ: () => 0, groundAt: () => 0, field: { H: () => 50, slope: () => 0 } };
let rigs;

// o bote inteiro com a IA do jogo: corre, avisa, salta e pousa num chão liso. c.bote = { corre: s até o salto em que o alvo sai de lado, de: distância }
function investe(c) {
  const m = { ...mundo, streamer: null, cave: null }, d = new Dino('onca', -(c.bote.de ?? 330), 0, m), P = { x: 0, y: 0, z: 0, hp: 100 }; let t = 0, t0 = null;
  Object.assign(d, { a: 0, scale: 1, speed: 300, t: 1, id: 1, orbit: 1, home: [0, 0] }); d.setState('charge', 4); d.body = new RigBody(cena, rigs.onca, d.sp); d.body.quatro.fase = 0;
  while (t < 9) {
    if (d.state === 'arma') t0 ??= t; if (t0 !== null && t - t0 >= c.t) break;
    if (c.bote.foge && t0 !== null && t - t0 > 0.3) P.y += Math.min(230, (t - t0 - 0.3) * 900) / 60;
    d.update(1 / 60, m, P); d.bit = false; d.body.update(d, m, true, 1 / 60); t += 1 / 60;
  }
  d.alvoP = P; return d;
}

function bicho(kind) {
  const sp = kind === 'capivara' ? CAPI : SPECIES[kind];
  const d = { id: 1, kind, sp, x: 0, y: 0, z: 0, a: 0, speed: 0, t: 1, state: 'idle', timer: 1, rest: 0, rear: 0, jaw: 0, swim: 0, scale: 1, crouch: 0, jz: 0, vz: 0, dead: false, deadT: 0, proprioZ: kind === 'capivara' };
  d.body = sp.makeBody ? sp.makeBody(cena, rigs[sp.rig], d) : new RigBody(cena, rigs[kind === 'capivara' ? 'capivara' : sp.rig], sp);
  return d;
}

// peixe parado, no tamanho do código (fish.js)
function peixe(kind) {
  const o = rigs[kind].scene.clone();
  o.scale.setScalar(48);
  o.position.y = 20;
  o.traverse((m) => { if (m.isMesh) { afinaMaterial(m.material); m.castShadow = true; } });
  cena.add(o);
  return { sp: { length: 120 }, x: 0, y: 0, a: 0, speed: 0, body: { update() {}, dispose() { cena.remove(o); } } };
}

window.estudio = {
  async abre() {
    rigs = await loadRigs('');
    rigs.capivara = await loadGlb('', 'assets/bicho-capivara.glb');
    rigs.pirarucu = await loadGlb('', 'assets/bicho-pirarucu.glb');
    rigs.peixe = await loadGlb('', 'assets/bicho-peixe.glb');
    return Object.keys(rigs);
  },
  // que ponto do bicho está no pixel (px, py) da célula c, em frações do comprimento (para 'nu' em pelagem.js)
  pega(c, w, h, pontos) {
    const d = bicho(c.kind);
    window.estudio.folha([c], 1, w, h);
    for (let k = 0; k < 60 * (c.t ?? 1); k++) { d.t += 1 / 60; d.body.update(d, mundo, true, 1 / 60); }
    d.body.group.updateMatrixWorld(true);
    const m = []; d.body.root.traverse((o) => { if (o.isSkinnedMesh && !o.userData.pelo) m.push(o); });
    const D = new THREE.Matrix4().multiplyMatrices(rigs[d.sp.rig].scene.getObjectByName(m[0].skeleton.bones[0].name).matrixWorld, m[0].skeleton.boneInverses[0]);
    const rc = new THREE.Raycaster();
    const out = pontos.map(([x, y]) => {
      rc.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), cam);
      const i = rc.intersectObjects(m)[0];
      return i ? new THREE.Vector3().fromBufferAttribute(i.object.geometry.attributes.position, i.face.a).applyMatrix4(D).divideScalar(d.body.len).toArray().map((v) => +v.toFixed(3)) : null;
    });
    d.body.dispose();
    return out;
  },
  // folha de fotos: cada célula = { kind, az, el, zoom, alvo:[x,y,z] em comprimentos, d:{estado}, t }
  folha(celulas, col, w, h) {
    const lin = Math.ceil(celulas.length / col), tri = [];
    r.setPixelRatio(1);
    r.setSize(col * w, lin * h);
    r.setScissorTest(true);
    celulas.forEach((c, i) => {
      uMolhadoBicho.value = c.molhado || 0;
      molha(c.molhado || 0);
      const d = ['pirarucu', 'peixe'].includes(c.kind) ? peixe(c.kind) : c.bote ? investe(c) : bicho(c.kind), L = d.sp.length || (c.kind === 'morcego' ? 72 : 96);
      Object.assign(d, c.d);
      if (d.body.quatro && !c.bote) d.body.quatro.fase = 0; // quadros em ordem na folha
      const dt = 1 / 60, n = c.bote ? 0 : Math.round((c.t ?? 1) * 60);
      for (let k = 0; k < n; k++) {
        d.t += dt;
        d.x += Math.cos(d.a) * d.speed * dt;
        d.y += Math.sin(d.a) * d.speed * dt;
        if (d.dead) d.deadT += dt;
        d.body.update(d, mundo, true, dt);
      }
      const az = ((c.az ?? 35) * Math.PI) / 180, el = ((c.el ?? 12) * Math.PI) / 180, R = (L * 2.3) / (c.zoom || 1);
      const a = c.alvo || [0, 0, 0.18];
      const T = new THREE.Vector3(d.x + a[0] * L, a[2] * L + (d.body.alt || 0), d.y + a[1] * L);
      cam.position.set(T.x + Math.cos(az) * Math.cos(el) * R, T.y + Math.sin(el) * R, T.z + Math.sin(az) * Math.cos(el) * R);
      cam.aspect = w / h;
      cam.lookAt(T);
      cam.updateProjectionMatrix();
      sol.target.position.copy(T);
      sol.position.set(T.x + 500, T.y + 900, T.z + 350);
      const s = L * 1.2;
      Object.assign(sol.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 3000 });
      sol.shadow.camera.updateProjectionMatrix();
      const x = (i % col) * w, y = (lin - 1 - Math.floor(i / col)) * h;
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      r.render(cena, cam);
      tri.push(r.info.render.triangles);
      d.body.dispose();
    });
    return tri;
  },
};
