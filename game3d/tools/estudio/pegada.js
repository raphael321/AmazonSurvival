// A mão fechada no cabo, de perto: pegada.mjs abre esta página. window.foto(corpo, arma, lado, extra)
import * as THREE from 'three';
import { PersonMesh } from '../../src/pessoa3d.js';
import { loadGlb } from '../../src/assets.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(420, 420); document.body.append(r.domElement);
const cena = new THREE.Scene(); cena.background = new THREE.Color('#8a938c'); cena.add(new THREE.HemisphereLight('#fff', '#667', 2)); const sol = new THREE.DirectionalLight('#fff', 2.5); sol.position.set(1, 2, 2); cena.add(sol);
const P = {}, cam = new THREE.PerspectiveCamera(24, 1, 0.5, 900), V = THREE.Vector3;
window.foto = async (corpo, arma, lado) => {
  if (!P[corpo]) { const p = (P[corpo] = new PersonMesh(cena)); p.pedido = corpo; p.monta(await loadGlb('', `assets/pessoa-${corpo}.glb`), await loadGlb('', 'assets/ferramentas.glb')); p.chao = () => 0; }
  for (const k in P) P[k].group.visible = k === corpo;
  const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, weapon: arma, grounded: true }; for (let i = 0; i < 90; i++) P[corpo].update(p, 1 / 60);
  P[corpo].group.updateMatrixWorld(true);
  const m = P[corpo].raiz.getObjectByName(arma === 'arco' ? 'LeftHandMiddle1' : 'RightHandMiddle1').getWorldPosition(new V()), f = new V(...{ fora: [0.2, 0.25, 1], frente: [1, 0.2, 0.5], cima: [0.4, 1, 0.35], tras: [-0.9, 0.3, 0.6] }[lado]); cam.position.copy(m).addScaledVector(f.normalize(), 48 * 0.75); cam.lookAt(m); r.render(cena, cam);
};
window.pronto = true;
