import * as THREE from 'three';

// O que a pancada deixa: lascas de madeira, casca, sangue ou terra que voam e caem, e o talho claro no tronco.
// Tudo em duas malhas instanciadas, com tamanho fixo: nada nasce durante o jogo.

const N = 160, TALHOS = 40, G = 620;
const COR = { madeira: ['#b88f5a', '#a47a48', '#5a4632'], casca: ['#4a3a2a', '#5e4b36'], carne: ['#4d0d0a', '#5f120d'], terra: ['#4b3826', '#5d4630'], pedra: ['#8d877a', '#6f6a60'], hematita: ['#5a2a22', '#4a4446'], cassiterita: ['#3a2a20', '#241a14'], malaquita: ['#2f8a63', '#1f6a4a'], ouro: ['#e0d8c8', '#d9a83a'], ametista: ['#8a62b8', '#5f3f8a'], folha: ['#3c5522', '#566f2c', '#6d7a34'] };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

function talho() { // corte em cunha: lenho claro no fundo, casca levantada nas bordas
  const g = new THREE.SphereGeometry(1, 14, 8), p = g.attributes.position, cor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), borda = Math.min(1, Math.hypot(x, y));
    p.setXYZ(i, x * (1 + 0.1 * Math.sin(y * 9)), y * (1 - 0.35 * x * x), z);
    const k = borda > 0.82 ? 0.3 : 1 - 0.45 * (1 - borda); // fundo na sombra
    cor.set([0.62 * k, 0.43 * k, 0.23 * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3)); g.computeVertexNormals();
  return g;
}

export class Impactos {
  constructor(scene, world) {
    this.world = world; this.i = 0; this.j = 0; this.vivas = 0;
    const lasca = new THREE.BoxGeometry(1, 0.28, 0.5); lasca.attributes.position.setX(0, 0.9); lasca.attributes.position.setX(5, -0.2);
    this.mesh = new THREE.InstancedMesh(lasca, new THREE.MeshStandardMaterial({ roughness: 0.85 }), N);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3);
    this.cortes = new THREE.InstancedMesh(talho(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), TALHOS);
    for (const m of [this.mesh, this.cortes]) { m.frustumCulled = false; m.receiveShadow = true; for (let i = 0; i < m.count; i++) m.setMatrixAt(i, _m.makeScale(0, 0, 0)); scene.add(m); }
    this.mesh.visible = this.cortes.visible = false;
    this.p = Array.from({ length: N }, () => ({ t: 9, vida: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), eixo: new THREE.Vector3(), w: 0, a: 0, s: 1, parada: false }));
  }

  /** ponto e normal em coordenadas three; dir: para onde a lâmina ia. */
  solta(tipo, ponto, normal, dir, quantas = 12, forca = 1) {
    for (let k = 0; k < quantas; k++) {
      const i = this.i++ % N, q = this.p[i], R = () => Math.random() - 0.5, carne = tipo === 'carne';
      q.t = 0; q.vida = (carne ? 0.9 : 5) + Math.random() * 2; q.parada = false; q.gota = carne;
      q.p.copy(ponto).add(_v.set(R(), R(), R()).multiplyScalar(4));
      q.v.copy(normal).multiplyScalar(70 + 130 * Math.random()).addScaledVector(dir, 60 * Math.random()).add(_v.set(R() * 130, 40 + 110 * Math.random(), R() * 130)).multiplyScalar(forca);
      q.eixo.set(R(), R(), R()).normalize(); q.w = 8 + 22 * Math.random(); q.a = Math.random() * 6;
      q.s = carne ? 0.5 + 0.7 * Math.random() : 0.9 + 2.3 * Math.random() ** 2;
      const L = COR[tipo]; this.mesh.setColorAt(i, _c.set(L[(Math.random() * L.length) | 0]).multiplyScalar(0.8 + 0.4 * Math.random()));
    }
    this.mesh.instanceColor.needsUpdate = true; this.mesh.visible = true;
  }

  marca(ponto, normal, dir, tam = 1) {
    const i = this.j++ % TALHOS;
    const x = _v.copy(dir).addScaledVector(normal, -dir.dot(normal)); // o talho acompanha o fio
    if (x.lengthSq() < 0.05) x.set(0, 1, 0).cross(normal);
    x.normalize();
    _m.makeBasis(x, new THREE.Vector3().crossVectors(normal, x), normal); _q.setFromRotationMatrix(_m);
    this.cortes.setMatrixAt(i, _m.compose(ponto.clone().addScaledVector(normal, -0.35), _q, _s.set(4.6 * tam, 1.15 * tam, 0.9)));
    this.cortes.instanceMatrix.needsUpdate = true; this.cortes.visible = true;
  }

  update(dt) {
    if (!this.mesh.visible) return;
    let vivas = 0;
    for (let i = 0; i < N; i++) {
      const q = this.p[i];
      if (q.t > q.vida) { if (!q.fora) { q.fora = true; this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); } continue; }
      q.fora = false; vivas++; q.t += dt;
      if (!q.parada) {
        q.v.y -= G * dt; q.v.multiplyScalar(1 - 0.9 * dt); q.p.addScaledVector(q.v, dt); q.a += q.w * dt;
        const h = this.gruta ? this.world.floorAt(q.p.x, q.p.z, q.p.y - 40) : this.world.groundZ(q.p.x, q.p.z); // lá embaixo o chão é o da caverna
        if (q.p.y < h + 0.3) { q.p.y = h + 0.3; if (q.gota || Math.abs(q.v.y) < 60) q.parada = true; q.v.y *= -0.25; q.v.x *= 0.45; q.v.z *= 0.45; q.w *= 0.4; }
      }
      const some = Math.min(1, (q.vida - q.t) * 3);
      _q.setFromAxisAngle(q.eixo, q.a);
      if (q.gota) _q.copy(_q2.setFromUnitVectors(Z, _s.copy(q.v).add(Z).normalize()));
      this.mesh.setMatrixAt(i, _m.compose(q.p, _q, _s.setScalar(q.s * some)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!vivas) this.mesh.visible = false;
  }
}
