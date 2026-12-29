import * as THREE from 'three';

// Tapete de coisas miúdas presas ao mundo (capim, folhas caídas, brotos), em blocos de células.
// Cada bloco é uma malha instanciada própria: o que está atrás da câmera não é desenhado, e dentro do
// bloco só há peças de verdade (célula de água ou praia não ocupa lugar). Bloco longe volta para o monte.
// `niveis`: [distância, início, quantidade] no índice da peça; bloco afastado usa a peça com menos triângulos.
export class Tapete {
  constructor(scene, { geo, mat, cel, porCel, raioMax, lado = 4, niveis = null }) {
    Object.assign(this, { geo, mat, cel, porCel, lado, niveis });
    this.mesh = new THREE.Group();
    this.mesh.userData.semReflexo = true; // miúdo demais para o espelho d'água
    scene.add(this.mesh);
    this.max = Math.ceil(Math.PI * (raioMax / (cel * lado) + 1.5) ** 2);
    this.livres = [];
    this.reset();
  }

  reset() {
    if (this.blocos) for (const b of this.blocos.values()) this.solta(b);
    this.blocos = new Map(); // "bi,bj" -> bloco
    this.fila = 0;
  }

  solta(b) { b.mesh.visible = false; this.livres.push(b.mesh); }

  bloco(bi, bj) {
    let m = this.livres.pop();
    if (!m) {
      const g = new THREE.InstancedBufferGeometry(), n = this.porCel * this.lado * this.lado;
      g.setAttribute('position', this.geo.attributes.position);
      if (this.geo.attributes.uv) g.setAttribute('uv', this.geo.attributes.uv);
      g.setIndex(this.geo.index);
      for (const k of ['aA', 'aB']) { // aA: x, y, z, giro · aB: tamanho e mais 3
        const at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
        at.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(k, at);
      }
      g.boundingSphere = new THREE.Sphere();
      m = new THREE.Mesh(g, this.mat);
      m.receiveShadow = true;
      this.mesh.add(m);
    }
    m.geometry.instanceCount = 0;
    m.visible = false;
    return { mesh: m, n: 0, feitas: new Set(), y0: 1e9, y1: -1e9, x: (bi + 0.5) * this.lado * this.cel, z: (bj + 0.5) * this.lado * this.cel };
  }

  /** Encolhe a zero o que está onde fora(x, z) diz, sem refazer o bloco: nada pisca. */
  apaga(x, z, r, fora) {
    const meia = this.lado * this.cel / 2 + r;
    for (const b of this.blocos.values()) {
      if (Math.abs(b.x - x) > meia || Math.abs(b.z - z) > meia) continue;
      const { aA, aB } = b.mesh.geometry.attributes; let mudou = false;
      for (let o = 0; o < b.n * 4; o += 4) if (aB.array[o] && fora(aA.array[o], aA.array[o + 2])) { aB.array[o] = 0; mudou = true; }
      if (mudou) { aB.addUpdateRange(0, b.n * 4); aB.needsUpdate = true; }
    }
  }

  // preenche(ci, cj, põe) chama põe(x, y, z, giro, tamanho, p, q, r) para cada peça
  update(px, py, raio, budgetMs, preenche) {
    const C = this.cel, L = this.lado, R = raio + C, lim = Math.ceil(R / C), c0 = Math.floor(px / C), c1 = Math.floor(py / C);
    const meia = L * C / 2;
    for (const [k, b] of this.blocos) {
      const dx = Math.max(0, Math.abs(b.x - px) - meia), dz = Math.max(0, Math.abs(b.z - py) - meia);
      const d = Math.hypot(dx, dz);
      if (d > R + C) { this.solta(b); this.blocos.delete(k); continue; }
      if (this.niveis) { let q = this.niveis[0]; for (const n of this.niveis) if (d >= n[0]) q = n; b.mesh.geometry.setDrawRange(q[1], q[2]); }
    }
    const want = [];
    for (let j = c1 - lim; j <= c1 + lim; j++)
      for (let i = c0 - lim; i <= c0 + lim; i++) {
        const d = Math.hypot((i + 0.5) * C - px, (j + 0.5) * C - py);
        if (d >= R) continue;
        const b = this.blocos.get(Math.floor(i / L) + ',' + Math.floor(j / L));
        if (!b || !b.feitas.has(i + ',' + j)) want.push([i, j, d]);
      }
    this.fila = want.length;
    if (!want.length) return;
    want.sort((a, b) => a[2] - b[2]);
    const t0 = performance.now(), cap = this.porCel * L * L * 4;
    for (const [i, j] of want) {
      if (performance.now() - t0 > budgetMs) break;
      const bi = Math.floor(i / L), bj = Math.floor(j / L), k = bi + ',' + bj;
      let b = this.blocos.get(k);
      if (!b) this.blocos.set(k, (b = this.bloco(bi, bj)));
      const g = b.mesh.geometry, aA = g.attributes.aA, aB = g.attributes.aB, A = aA.array, B = aB.array, ini = b.n * 4, fim = Math.min(cap, ini + this.porCel * 4);
      let o = ini;
      preenche(i, j, (x, y, z, giro, tam, p, q, r) => {
        if (o >= fim) return;
        A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = giro;
        B[o] = tam; B[o + 1] = p; B[o + 2] = q; B[o + 3] = r;
        if (y < b.y0) b.y0 = y;
        if (y > b.y1) b.y1 = y;
        o += 4;
      });
      b.feitas.add(i + ',' + j);
      if (o === ini) continue;
      b.n = o / 4;
      for (const at of [aA, aB]) { at.addUpdateRange(ini, o - ini); at.needsUpdate = true; }
      g.instanceCount = b.n;
      g.boundingSphere.center.set(b.x, (b.y0 + b.y1) / 2, b.z);
      g.boundingSphere.radius = Math.hypot(meia * 1.42, (b.y1 - b.y0) / 2) + 70; // folga: capim alto e folha ao vento
      b.mesh.visible = true;
    }
  }
}
