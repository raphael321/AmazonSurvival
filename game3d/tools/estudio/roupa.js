import * as THREE from 'three';
import { PersonMesh } from '../../src/pessoa3d.js';
import { climaUniforms } from '../../src/clima.js';

// Provador: a pessoa do jogo num fundo liso, para olhar a roupa de perto. Quem comanda é roupa.mjs.
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.shadowMap.enabled = true;
document.body.append(r.domElement);
const cena = new THREE.Scene(); cena.background = new THREE.Color('#77806f');
cena.add(new THREE.HemisphereLight('#c9dcec', '#6b6140', 1.6));
const sol = new THREE.DirectionalLight('#ffe6c0', 4.2); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.4;
Object.assign(sol.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 500 });
cena.add(sol, sol.target);
const chao = new THREE.Mesh(new THREE.CircleGeometry(200, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4c3a28', roughness: 0.95 })); chao.receiveShadow = true; cena.add(chao);
window.abre = async (corpo) => { const P = (window.P = new PersonMesh(cena, '')); P.chao = () => 0; await P.carrega(corpo); return true; };
// v: { ang, dist, alt, mira, veloc, quadros, molhado }
window.foto = (v, w, h) => {
  r.setSize(w, h); climaUniforms.uMolhado.value = v.molhado || 0;
  const p = (window.p ||= { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao' }); p.vx = v.veloc || 0; p.running = p.vx > 130;
  for (let i = 0; i < (v.quadros ?? 40); i++) { p.x += p.vx / 60; P.update(p, 1 / 60); }
  const cam = new THREE.PerspectiveCamera(32, w / h, 1, 1000), a = v.ang; cam.position.set(p.x + Math.cos(a) * v.dist, v.alt, Math.sin(a) * v.dist); cam.lookAt(p.x, v.mira, 0);
  sol.position.set(p.x + 90, 150, 110); sol.target.position.set(p.x, 40, 0); chao.position.x = p.x;
  r.render(cena, cam); return r.domElement.toDataURL('image/jpeg', 0.92);
};
window.R = r; window.SOL = (t) => { sol.position.set(t.x + 90, t.z + 150, t.y + 110); sol.target.position.set(t.x, t.z + 40, t.y); chao.position.set(t.x, 0, t.y); };
window.pronto = true;
