import * as THREE from 'three';
import { loadGlb } from './assets.js';
import { RigBody } from './rigs.js';
import { ouveTrovao } from './tempo-bicho.js';

// Corpo da capivara: o modelo com ossos segue a lógica da Capybara (game/src/entities/capybara.js) ou, montada, a de montaria.js.
export const SP = { length: 60, tinta: [0.42, 0.4, 0.37], walk: 38, run: 200, galopa: true, onda: 20, pasta: 1.1, pelo: { compr: 1.05, fio: 0.24, cai: 1.0 }, pele: { tam: 3.2, forca: 0.45, rugas: 0.45 } };
// A de hoje tem 1,25 m e o lombo a 64 cm: quem monta nela arrasta os pés. Esta tem o porte da capivara-gigante
// (Neochoerus, extinta, que viveu no Brasil até o fim do Pleistoceno): 1,7 m e o lombo a 86 cm. Um número só, para mudar tudo.
export const PORTE = 1.35;
const M = 48, { Vector3: V } = THREE;

// pontos da pele que servem de sela, em unidades do modelo antes do porte: [frente, lado (direita +)]
const PONTOS = { meio: [-1, 0], frente: [5, 0], tras: [-7, 0], nucaE: [12.5, -2.8], nucaD: [12.5, 2.8] };

export const estado = () => ({ sp: SP, id: 0, scale: PORTE, rest: 0, swim: 0, t: 0, timer: 0, proprioZ: true });

export class CapybaraMesh {
  constructor(scene, base = '') {
    // trovão assusta quem ainda é arisca; a domada só encolhe
    ouveTrovao(({ forca = 0.5 }) => { const c = this.c; if (c && !c.tamed && forca > 0.35) c.scare(c.x + Math.random() - 0.5, c.y + Math.random() - 0.5, 1.6); });
    this.d = estado();
    loadGlb(base, 'assets/bicho-capivara.glb').then((g) => this.monta(scene, g)).catch((e) => console.error('capivara não carregou', e));
  }
  monta(scene, g) { this.body = new RigBody(scene, g, SP); }

  update(c, world, dt) {
    this.c = c;
    if (!this.body) return;
    const d = this.d, nada = c.swimming ? 1 : 0, ar = !c.swimming && c.grounded === false;
    d.swim += (nada - d.swim) * (1 - Math.exp(-dt * 5));
    Object.assign(d, { x: c.x, y: c.y, z: c.z, a: c.angle, speed: Math.hypot(c.vx, c.vy), t: d.t + dt, state: c.graze > 0.5 ? 'eat' : 'idle', jz: ar ? 0.01 : 0, vz: ar ? c.vz : 0, olha: c.olha ?? null });
    this.body.update(d, world, true, dt);
  }

  /** Vértices da pele em volta de cada ponto da sela, achados uma vez na pose de descanso. */
  acha() {
    const B = this.body, k = B.scale, o = []; B.root.traverse((m) => { if (m.isSkinnedMesh && !m.userData.pelo && m.material.name !== 'olho') o.push(m); });
    const m = o[0], a = m.geometry.attributes.position, L = [], v = new V(), meio = (B.medidas.box.min.dot(B.fwd) + B.medidas.box.max.dot(B.fwd)) / 2, inv = new THREE.Matrix4().copy(B.root.matrixWorld).invert();
    // a pose do momento não serve de régua: os ossos voltam ao descanso só para esta conta
    const guarda = Object.values(B.bones).map((b) => [b, b.quaternion.clone()]); for (const [b] of guarda) b.quaternion.copy(b.userData.rest); B.root.updateMatrixWorld(true);
    for (let i = 0; i < a.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); L.push([v.dot(B.fwd) * k, v.dot(B.side) * k, (v.y - B.baseY) * k]); }
    for (const [b, q] of guarda) b.quaternion.copy(q); B.root.updateMatrixWorld(true);
    this.malha = m; this.pontos = {};
    { const F = Math.max(...L.map((p) => p[0])), alto = Math.max(...L.filter((p) => p[0] > F - 1.5).map((p) => p[2])); this.pontos.focinho = L.map((p, i) => [Math.abs(p[0] - F + 0.6) + Math.abs(p[1]) + 0.5 * Math.abs(p[2] - alto + 3.2), i]).sort((p, q) => p[0] - q[0]).slice(0, 4).map((p) => p[1]); }
    for (const [n, [f, l]] of Object.entries(PONTOS)) this.pontos[n] = L.map((p, i) => [Math.hypot(p[0] - f, p[1] - l) + (p[2] < 24 ? 99 : 0), i]).sort((p, q) => p[0] - q[0]).slice(0, 4).map((p) => p[1]);
  }
  /** Ponta do focinho, embaixo, nas medidas do jogo: onde a boca encontra a mão que oferece. */
  boca() { if (!this.body) return null; if (!this.pontos) this.acha(); const p = this.ponto('focinho').multiplyScalar(M); return { x: p.x, y: p.z, z: p.y }; }
  ponto(n) { const s = new V(), v = new V(), I = this.pontos[n]; for (const i of I) { this.malha.getVertexPosition(i, v); s.add(v.applyMatrix4(this.malha.matrixWorld)); } return s.multiplyScalar(1 / I.length / M); }

  /** Assento e nuca neste quadro, em metros no mundo. Chamar depois de update. */
  sela() {
    if (!this.body) return null;
    if (!this.pontos) this.acha();
    const p = this.ponto('meio'), e = this.ponto('nucaE'), d = this.ponto('nucaD'), frente = this.ponto('frente').sub(this.ponto('tras')).normalize();
    const g = this.body.group.matrixWorld.elements, esq = new V(-g[8], -g[9], -g[10]).normalize(), cima = new V().crossVectors(frente, esq).normalize(); // z do grupo aponta para a direita do bicho
    esq.crossVectors(cima, frente);
    return { assento: { p, frente, cima }, nuca: { Left: { p: e, n: cima.clone().addScaledVector(esq, 0.45).normalize() }, Right: { p: d, n: cima.clone().addScaledVector(esq, -0.45).normalize() } } };
  }
}
